//! Commit a mixed rules, generated files and skills plan under one journal.
#![expect(
    clippy::disallowed_methods,
    reason = "boundary: rules, backup slots and lock"
)]
use crate::{
    content::{decode, hash},
    disk,
    journal::{self, Journal, field, path},
    transaction,
};
use serde_json::{Map, Value, json};
use std::{
    fs, io,
    path::{Path, PathBuf},
};

struct State {
    cache: PathBuf,
    slot: u64,
    warnings: Vec<String>,
    ops: Vec<Value>,
    artifacts: Map<String, Value>,
}

impl State {
    fn new(input: &Value) -> io::Result<Self> {
        let prev = input["lock"].get("harmonize").unwrap_or(&Value::Null);
        let artifacts = prev["artifacts"].as_object().cloned().unwrap_or_default();
        let ops = prev["ops"].as_array().cloned().unwrap_or_default();
        let slot = artifacts
            .values()
            .chain(&ops)
            .filter_map(|v| v.get("slot")?.as_u64())
            .max()
            .unwrap_or_default();
        Ok(Self {
            cache: field(input, "cache")?.into(),
            slot,
            warnings: Vec::new(),
            ops,
            artifacts,
        })
    }

    fn backup(&mut self, file: &Path) -> io::Result<Option<u64>> {
        let Some(stat) = disk::info(file)? else {
            return Ok(None);
        };
        if !stat.is_file() {
            return Err(io::Error::other("expected regular file for backup"));
        }
        self.slot = self
            .slot
            .checked_add(1)
            .ok_or_else(|| io::Error::other("slot overflow"))?;
        fs::create_dir_all(&self.cache)?;
        let dir = path(&self.cache, &format!("{}/bytes", self.slot))?;
        fs::create_dir_all(
            dir.parent()
                .ok_or_else(|| io::Error::other("invalid cache"))?,
        )?;
        journal::put(&dir, &fs::read(file)?, 0o600)?;
        Ok(Some(self.slot))
    }

    fn write(&mut self, log: &mut Journal, file: &Path, intent: &Value) -> io::Result<Value> {
        let rel = field(intent, "path")?;
        let edit = intent["op"] == "edit";
        let bytes = intent["content"]
            .as_str()
            .unwrap_or("@AGENTS.md\n")
            .as_bytes();
        let mut record = json!({"op":if edit{"edit"}else{"write"},"path":rel});
        let permissions = if edit {
            edit_mode(file, intent)?
        } else {
            0o644
        };
        if edit {
            set(&mut record, "hash", json!(hash(bytes, None)?))?;
        }
        if let Some(slot) = self.backup(file)? {
            set(&mut record, "slot", json!(slot))?;
            set(&mut record, "mode", json!(journal::mode(file)?))?;
        }
        log.write(file, bytes, permissions)?;
        Ok(record)
    }

    fn intent(&mut self, root: &Path, log: &mut Journal, i: &Value) -> io::Result<()> {
        let rel = field(i, "path")?;
        let file = path(root, rel)?;
        let record = match field(i, "op")? {
            "mv" => {
                log.move_to(&file, &path(root, field(i, "to")?)?)?;
                i.clone()
            }
            "unlink" => self.unlink(log, &file, rel)?,
            "symlink" => self.link(log, &file, i)?,
            "edit" | "write" => self.write(log, &file, i)?,
            _ => return Err(io::Error::other("unknown intent")),
        };
        self.ops.push(record);
        Ok(())
    }

    fn unlink(&mut self, log: &mut Journal, file: &Path, rel: &str) -> io::Result<Value> {
        let record = if file.symlink_metadata()?.is_symlink() {
            json!({"op":"rmsym","path":rel,"to":fs::read_link(file)?})
        } else {
            json!({"op":"unlink","path":rel,"slot":self.backup(file)?,"mode":journal::mode(file)?})
        };
        log.stash(file)?;
        Ok(record)
    }

    fn link(&mut self, log: &mut Journal, file: &Path, i: &Value) -> io::Result<Value> {
        #[cfg(unix)]
        use std::os::unix::fs::symlink as create;
        #[cfg(windows)]
        use std::os::windows::fs::symlink_file as create;
        if disk::info(file)?.is_some() {
            return Err(io::Error::other("occupied rules link"));
        }
        if create("AGENTS.md", file).is_ok() {
            log.created(file);
            return Ok(i.clone());
        }
        self.warnings
            .push("symlink refused: wrote the @AGENTS.md bridge instead".into());
        self.write(log, file, i)
    }

    fn artifact(&mut self, root: &Path, log: &mut Journal, item: &Value) -> io::Result<()> {
        let rel = field(item, "rel")?;
        let file = path(root, rel)?;
        let bytes = decode(&item["bytes"])?;
        if let Some(expected) = item.get("before")
            && regular_hash(&file)?.as_deref() != expected.as_str()
        {
            return Err(io::Error::other(format!(
                "changed during harmonization: {rel}"
            )));
        }
        let previous = self.artifacts.get(rel);
        let created = previous
            .and_then(|v| v["created"].as_bool())
            .unwrap_or(disk::info(&file)?.is_none());
        let slot = match previous {
            None => self.backup(&file)?,
            Some(old) => old["slot"].as_u64(),
        };
        let mut art = json!({"kind":item["kind"],"created":created,"hash":hash(&bytes,None)?,"sources":item["sources"],"mine":item["mine"]});
        if let Some(id) = slot {
            set(&mut art, "slot", json!(id))?;
        }
        log.write(&file, &bytes, 0o644)?;
        self.artifacts.insert(rel.into(), art);
        Ok(())
    }

    fn shares(&mut self, root: &Path, log: &mut Journal, ops: &[&Value]) -> io::Result<()> {
        let additions = transaction::share(root, &json!({"ops":ops}), log)?;
        let known = self
            .ops
            .iter()
            .filter(|v| v.get("op").is_some_and(|s| s == "share"))
            .filter_map(|v| v.get("path")?.as_str().map(str::to_owned))
            .collect::<std::collections::BTreeSet<_>>();
        self.ops.extend(
            additions
                .as_array()
                .into_iter()
                .flatten()
                .filter(|item| !known.contains(item["path"].as_str().unwrap_or_default()))
                .cloned(),
        );
        Ok(())
    }
}

fn edit_mode(file: &Path, intent: &Value) -> io::Result<u32> {
    let before = regular_hash(file)?;
    if before.as_deref() != intent["before"].as_str() {
        return Err(io::Error::other(format!(
            "changed during harmonization: {}",
            field(intent, "path")?
        )));
    }
    if before.is_some() {
        journal::mode(file)
    } else {
        Ok(0o644)
    }
}

pub(super) fn regular_hash(file: &Path) -> io::Result<Option<String>> {
    match disk::info(file)? {
        None => Ok(None),
        Some(stat) if stat.is_file() => hash(&fs::read(file)?, None).map(Some),
        _ => Err(io::Error::other("unsafe edit path")),
    }
}

fn set(value: &mut Value, key: &str, field: Value) -> io::Result<()> {
    value
        .as_object_mut()
        .ok_or_else(|| io::Error::other("expected object"))?
        .insert(key.into(), field);
    Ok(())
}

pub(super) fn run(root: &Path, input: &Value) -> io::Result<Value> {
    journal::run(root, |log| apply(root, input, log, journal::json))
}

fn apply(
    root: &Path,
    input: &Value,
    log: &mut Journal,
    save: impl FnOnce(&mut Journal, &Path, &Value, u32) -> io::Result<()>,
) -> io::Result<Value> {
    let file = path(root, ".claude/qol-mini.lock.json")?;
    let mut lock = input["lock"].clone();
    journal::check_lock(&file, &lock)?;
    let mut state = State::new(input)?;
    let mut shares = Vec::new();
    let mut references = lock
        .get("harmonize")
        .and_then(|h| h.get("references"))
        .and_then(Value::as_bool)
        .unwrap_or_default();
    for i in input["intents"].as_array().into_iter().flatten() {
        if i["op"] == "share" {
            shares.push(i);
            continue;
        }
        references |= input["rules"] == "pure";
        state.intent(root, log, i)?;
    }
    for item in input["files"].as_array().into_iter().flatten() {
        state.artifact(root, log, item)?;
    }
    state.shares(root, log, &shares)?;
    let harmony = json!({"version":1,"from":input["from"],"rules":input["rules"],"references":references,"artifacts":state.artifacts,"ops":state.ops});
    journal::check_lock(&file, &lock)?;
    set(&mut lock, "harmonize", harmony.clone())?;
    save(log, &file, &lock, 0o644)?;
    Ok(json!({"harmony":harmony,"warnings":state.warnings}))
}

#[cfg(test)]
#[cfg_attr(coverage_nightly, coverage(off))]
mod tests {
    use super::*;

    #[test]
    fn last_write_failure_restores_moves_files_links_and_lock() {
        let tmp = tempfile::tempdir().unwrap();
        let root = tmp.path();
        fs::create_dir_all(root.join(".claude/skills/x")).unwrap();
        fs::write(root.join(".claude/skills/x/SKILL.md"), "body").unwrap();
        fs::write(root.join("CLAUDE.md"), "rules").unwrap();
        fs::write(root.join("opencode.json"), "original").unwrap();
        let lock = root.join(".claude/qol-mini.lock.json");
        let raw = r#"{"version":1,"skills":{}}"#;
        fs::write(&lock, raw).unwrap();
        let request = json!({"cache":root.join("cache"),"lock":{"version":1,"skills":{}},"rules":"pure","from":"claude",
            "intents":[{"op":"mv","path":"CLAUDE.md","to":"AGENTS.md"},
            {"op":"edit","path":"TODO.md","content":"new"},
            {"op":"share","path":".claude/skills/x","to":".agents/skills/x","from":"claude"}],
            "files":[{"rel":"opencode.json","bytes":"e30=","kind":"permission","sources":{},"mine":[]} ]});
        let result = journal::run(root, |log| apply(root, &request, log, fail_after_lock));
        assert_eq!(
            result.unwrap_err().to_string(),
            "injected final write failure"
        );
        assert_eq!(fs::read_to_string(lock).unwrap(), raw);
        assert_eq!(
            fs::read_to_string(root.join("opencode.json")).unwrap(),
            "original"
        );
        assert_eq!(fs::read_to_string(root.join("CLAUDE.md")).unwrap(), "rules");
        assert_eq!(
            fs::read_to_string(root.join(".claude/skills/x/SKILL.md")).unwrap(),
            "body"
        );
        assert!(!root.join(".claude/skills/x").is_symlink());
        for name in [".agents", "AGENTS.md", "TODO.md", ".qol-mini-writing"] {
            assert!(!root.join(name).exists());
        }
    }

    fn fail_after_lock(log: &mut Journal, file: &Path, value: &Value, mode: u32) -> io::Result<()> {
        journal::json(log, file, value, mode)?;
        Err(io::Error::other("injected final write failure"))
    }
}
