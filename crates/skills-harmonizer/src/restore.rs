//! Verify the complete undo plan before starting the reverse journal.
#![expect(
    clippy::disallowed_methods,
    reason = "boundary: restore recorded operations and backup slots"
)]
use crate::{
    content::hash,
    disk,
    harmony::regular_hash,
    journal::{self, Journal, field, path},
    transaction,
};
use serde_json::{Map, Value, json};
use std::{collections::BTreeMap, fs, io, path::Path};

fn slot(cache: &Path, id: u64) -> io::Result<Vec<u8>> {
    let file = path(cache, &format!("{id}/bytes"))?;
    if !file.symlink_metadata()?.is_file() {
        return Err(io::Error::other("unsafe backup"));
    }
    fs::read(file)
}

fn share(root: &Path, op: &Value, log: Option<&mut Journal>) -> io::Result<()> {
    let request = json!({"ops":[op]});
    let (pair, record) = transaction::batch(root, &request)?
        .pop()
        .ok_or_else(|| io::Error::other("missing share"))?;
    if transaction::verify(&pair, record)?
        && let Some(journal) = log
    {
        transaction::reverse(&[(pair, record)], journal)?;
    }
    Ok(())
}

fn verify(root: &Path, cache: &Path, ops: &[Value], replace: bool) -> io::Result<()> {
    let mut checked = BTreeMap::new();
    let mut aliases = BTreeMap::new();
    for op in ops {
        let rel = field(op, "path")?;
        if op["op"] == "share" {
            share(root, op, None)?;
            aliases.insert(
                format!("{rel}/SKILL.md"),
                format!("{}/SKILL.md", field(op, "to")?),
            );
            continue;
        }
        if op["op"] != "edit" {
            continue;
        }
        let file = path(root, aliases.get(rel).map_or(rel, String::as_str))?;
        let current = if let Some(digest) = checked.get(rel) {
            Some(String::clone(digest))
        } else {
            regular_hash(&file)?
        };
        if !replace && current.as_deref() != op["hash"].as_str() {
            return Err(io::Error::other(format!(
                "{rel}: edited since harmonization; undo refused without --replace"
            )));
        }
        if let Some(id) = op["slot"].as_u64() {
            checked.insert(rel, hash(&slot(cache, id)?, None)?);
        }
    }
    Ok(())
}

fn step(root: &Path, rel: &str, art: &Value, replace: bool) -> io::Result<Value> {
    let edited = regular_hash(&path(root, rel)?)?.is_some_and(|s| art["hash"] != s);
    let action = if edited && !replace {
        "edited"
    } else if art["created"] == true {
        "delete"
    } else if art["slot"].is_u64() {
        "restore"
    } else {
        "orphan"
    };
    Ok(json!({"rel":rel,"art":art,"action":action}))
}

fn preview(root: &Path, input: &Value, cache: &Path) -> io::Result<Value> {
    let h = input
        .pointer("/lock/harmonize")
        .ok_or_else(|| io::Error::other("missing harmony"))?;
    let replace = input["replace"] == true;
    let ops = h["ops"]
        .as_array()
        .ok_or_else(|| io::Error::other("missing ops"))?
        .iter()
        .rev()
        .cloned()
        .collect::<Vec<_>>();
    verify(root, cache, &ops, replace)?;
    let arts = h["artifacts"]
        .as_object()
        .ok_or_else(|| io::Error::other("missing artifacts"))?;
    let steps = arts
        .iter()
        .rev()
        .map(|(rel, art)| step(root, rel, art, replace))
        .collect::<io::Result<Vec<_>>>()?;
    Ok(json!({"ops":ops,"steps":steps}))
}

fn file_link(file: &Path, target: &str, log: &mut Journal) -> io::Result<()> {
    #[cfg(unix)]
    use std::os::unix::fs::symlink as create;
    #[cfg(windows)]
    use std::os::windows::fs::symlink_file as create;
    if !matches!(target, "AGENTS.md" | "CLAUDE.md") {
        return Err(io::Error::other("unsafe rules link"));
    }
    create(target, file)?;
    log.created(file);
    Ok(())
}

fn replay(root: &Path, cache: &Path, op: &Value, log: &mut Journal) -> io::Result<()> {
    let rel = field(op, "path")?;
    let file = path(root, rel)?;
    if op["op"] == "share" {
        return share(root, op, Some(log));
    }
    if op["op"] == "mv" {
        if rel != "CLAUDE.md" || op["to"] != "AGENTS.md" {
            return Err(io::Error::other("unsafe rules move"));
        }
        return log.move_to(&root.join("AGENTS.md"), &file);
    }
    if op["op"] == "rmsym" {
        return file_link(&file, field(op, "to")?, log);
    }
    if let Some(id) = op["slot"].as_u64() {
        let mode = op["mode"]
            .as_u64()
            .and_then(|v| u32::try_from(v).ok())
            .unwrap_or(0o644);
        log.write(&file, &slot(cache, id)?, mode)?;
    } else if op["op"] != "unlink" {
        discard(&file, log)?;
    }
    Ok(())
}

fn discard(file: &Path, log: &mut Journal) -> io::Result<()> {
    if let Some(stat) = disk::info(file)? {
        if stat.is_dir() {
            return Err(io::Error::other("refusing to delete directory"));
        }
        log.stash(file)?;
    }
    Ok(())
}

fn artifacts(
    root: &Path,
    cache: &Path,
    plan: &Value,
    log: &mut Journal,
) -> io::Result<Map<String, Value>> {
    let mut kept = Map::new();
    for item in plan["steps"].as_array().into_iter().flatten() {
        let rel = field(item, "rel")?;
        let file = path(root, rel)?;
        match field(item, "action")? {
            "delete" => discard(&file, log)?,
            "restore" => {
                let id = item
                    .pointer("/art/slot")
                    .and_then(Value::as_u64)
                    .ok_or_else(|| io::Error::other("missing slot"))?;
                log.write(&file, &slot(cache, id)?, 0o644)?;
            }
            _ => {
                kept.insert(rel.into(), item["art"].clone());
            }
        }
    }
    Ok(kept)
}

fn finish(lock: &mut Value, kept: Map<String, Value>) -> io::Result<()> {
    if kept.is_empty() {
        lock.as_object_mut()
            .ok_or_else(|| io::Error::other("invalid lock"))?
            .remove("harmonize");
    } else {
        let h = lock
            .get_mut("harmonize")
            .and_then(Value::as_object_mut)
            .ok_or_else(|| io::Error::other("invalid harmony"))?;
        h.insert("ops".into(), json!([]));
        h.insert("artifacts".into(), Value::Object(kept));
    }
    Ok(())
}

pub(super) fn run(root: &Path, input: &Value) -> io::Result<Value> {
    let cache = Path::new(field(input, "cache")?);
    let plan = preview(root, input, cache)?;
    if input["job"] == "previewUndo" {
        return Ok(plan);
    }
    if input["plan"] != plan {
        return Err(io::Error::other("undo plan changed"));
    }
    let file = path(root, ".claude/qol-mini.lock.json")?;
    let mut lock = input["lock"].clone();
    journal::run(root, |log| {
        journal::check_lock(&file, &lock)?;
        for op in plan
            .get("ops")
            .and_then(Value::as_array)
            .into_iter()
            .flatten()
        {
            replay(root, cache, op, log)?;
        }
        let kept = artifacts(root, cache, &plan, log)?;
        finish(&mut lock, kept)?;
        journal::check_lock(&file, &input["lock"])?;
        journal::json(log, &file, &lock, 0o644)?;
        Ok(Value::Null)
    })?;
    if lock.get("harmonize").is_none() {
        clear(cache, &plan)?;
    }
    Ok(Value::Null)
}

fn clear(cache: &Path, plan: &Value) -> io::Result<()> {
    let ops = plan["ops"].as_array().into_iter().flatten();
    let arts = plan["steps"]
        .as_array()
        .into_iter()
        .flatten()
        .map(|v| &v["art"]);
    for id in ops.chain(arts).filter_map(|v| v.get("slot")?.as_u64()) {
        let file = path(cache, &format!("{id}/bytes"))?;
        if file.is_file() {
            fs::remove_file(file)?;
        }
        let _empty = fs::remove_dir(cache.join(id.to_string()));
    }
    let _empty = fs::remove_dir(cache);
    Ok(())
}
