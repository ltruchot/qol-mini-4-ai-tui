//! Publish a managed tree, local secrets and the lock in one journal.
#![expect(
    clippy::disallowed_methods,
    reason = "boundary: managed skill publication"
)]
use crate::{
    content::decode,
    disk,
    journal::{self, Journal, field, path},
    layout::{Entry, Pair, SOURCE},
    tree,
};
use serde_json::{Value, json};
use std::{
    fs, io,
    path::{Path, PathBuf},
};

const LOCAL: &str = "qol-mini.local.json";

fn destination(root: &Path, input: &Value, log: &mut Journal) -> io::Result<PathBuf> {
    let name = field(input, "name")?;
    let pair = Pair::new(root, name)?;
    if input["global"] == true {
        return path(root, &format!("skills/{name}"));
    }
    let (a, c) = disk::managed(&pair)?;
    let secret = private(input);
    let delete = input["job"] == "delete";
    if !delete && secret && (a != Entry::Absent || c == Entry::Link) {
        return Err(io::Error::other(
            "refusing to write secrets into a shared skill",
        ));
    }
    if c == Entry::Directory || secret {
        return Ok(pair.alias);
    }
    if delete && c == Entry::Link {
        log.stash(&pair.alias)?;
    }
    if !delete && c == Entry::Absent {
        disk::git_links(root)?;
        log.parents(&pair.alias)?;
        disk::link(&pair.target(SOURCE), &pair.alias)?;
        log.created(&pair.alias);
    }
    Ok(pair.source)
}

fn write_entry(dir: &Path, rel: &str, entry: &Value) -> io::Result<()> {
    let file = path(dir, rel)?;
    let mode = match entry["mode"].as_u64() {
        Some(0o755) => 0o755,
        Some(0o644) => 0o644,
        _ => return Err(io::Error::other("invalid skill file mode")),
    };
    fs::create_dir_all(
        file.parent()
            .ok_or_else(|| io::Error::other("missing parent"))?,
    )?;
    journal::put(&file, &decode(&entry["bytes"])?, mode)
}

fn mutate(dir: &Path, input: &Value) -> io::Result<Value> {
    let mut conflicts = Vec::new();
    let mut changed = 0_u64;
    for action in input["actions"].as_array().into_iter().flatten() {
        let rel = field(action, "rel")?;
        let kind = field(action, "kind")?;
        if kind == "keep" {
            continue;
        }
        changed = changed.saturating_add(1);
        if kind == "delete" {
            fs::remove_file(path(dir, rel)?)?;
            continue;
        }
        write_entry(dir, rel, &action["entry"])?;
        if kind == "conflict" {
            conflicts.push(rel);
        }
        if let Some(rej) = action.get("rej") {
            write_entry(
                dir,
                &format!("{rel}.qm-rej"),
                &json!({"bytes":rej,"mode":0o644}),
            )?;
        }
    }
    Ok(json!({"conflicts":conflicts,"changed":changed}))
}

fn publish(dir: &Path, input: &Value, log: &mut Journal) -> io::Result<Value> {
    let present = disk::info(dir)?.is_some();
    if present {
        tree::fingerprint(dir)?;
    }
    verify_disk(dir, input, present)?;
    if present && let Some(cache) = input["backup"].as_str() {
        tree::copy_verified(dir, Path::new(cache))?;
    }
    if input["job"] == "delete" {
        if present {
            log.stash(dir)?;
        }
        return Ok(Value::Null);
    }
    let staged = log.tmp.path().join("work");
    let result = if let Some(files) = input["files"].as_object() {
        fs::create_dir(&staged)?;
        for (rel, entry) in files {
            write_entry(&staged, rel, entry)?;
        }
        json!({"changed":files.len(),"conflicts":[]})
    } else {
        tree::duplicate(dir, &staged)?;
        mutate(&staged, input)?
    };
    if !staged.join("SKILL.md").is_file() {
        return Err(io::Error::other("missing SKILL.md"));
    }
    if present {
        log.stash(dir)?;
    }
    log.move_to(&staged, dir)?;
    Ok(result)
}

fn verify_disk(dir: &Path, input: &Value, present: bool) -> io::Result<()> {
    if input["job"] == "delete" {
        return Ok(());
    }
    let expected = input["disk"].as_object();
    if present != expected.is_some() {
        return Err(io::Error::other("skill presence changed since preview"));
    }
    if let Some(files) = expected
        && count_files(dir)? != files.len()
    {
        return Err(io::Error::other("skill file set changed since preview"));
    }
    for (rel, entry) in expected.into_iter().flatten() {
        let file = path(dir, rel)?;
        let executable = journal::mode(&file)? & 0o111 != 0;
        if fs::read(file)? != decode(&entry["bytes"])? || executable != (entry["mode"] == 0o755) {
            return Err(io::Error::other(format!("{rel}: changed since preview")));
        }
    }
    Ok(())
}

fn count_files(dir: &Path) -> io::Result<usize> {
    let mut count = 0_usize;
    for name in tree::children(dir)? {
        let file = dir.join(name);
        let stat = file.symlink_metadata()?;
        if stat.is_symlink() {
            return Err(io::Error::other("symlink in skill"));
        }
        let n = if stat.is_dir() {
            count_files(&file)?
        } else {
            1
        };
        count = count.saturating_add(n);
    }
    Ok(count)
}

fn ignore(base: &Path, input: &Value, log: &mut Journal) -> io::Result<()> {
    let deleting = input["job"] == "delete";
    if !deleting && !private(input) {
        return Ok(());
    }
    let file = path(base, ".gitignore")?;
    let current = match disk::info(&file)? {
        None => String::new(),
        Some(s) if s.is_file() => fs::read_to_string(&file)?,
        Some(_) => return Err(io::Error::other("unsafe .gitignore")),
    };
    let rule = format!("skills/{}/", field(input, "name")?);
    let mut lines = current.lines().collect::<Vec<_>>();
    if deleting {
        if !lines.contains(&rule.as_str()) {
            return Ok(());
        }
        lines.retain(|line| *line != rule);
    } else {
        if !lines.contains(&LOCAL) {
            lines.push(LOCAL);
        }
        if !lines.contains(&rule.as_str()) {
            lines.push(&rule);
        }
    }
    let mut next = lines.join("\n");
    if !lines.is_empty() {
        next.push('\n');
    }
    log.write(&file, next.as_bytes(), 0o644)
}

fn private(input: &Value) -> bool {
    input["entry"]
        .get("secrets")
        .and_then(Value::as_array)
        .is_some_and(|s| !s.is_empty())
}

fn next_lock(input: &Value) -> io::Result<Value> {
    let name = field(input, "name")?;
    let mut lock = input["lock"].clone();
    let skills = lock
        .get_mut("skills")
        .and_then(Value::as_object_mut)
        .ok_or_else(|| io::Error::other("invalid lock"))?;
    let rel = format!(".claude/skills/{name}");
    if input["job"] == "delete" {
        if skills.remove(name).is_none() {
            return Err(io::Error::other("unmanaged skill"));
        }
        if let Some(ops) = lock
            .pointer_mut("/harmonize/ops")
            .and_then(Value::as_array_mut)
        {
            ops.retain(|op| op["op"] != "share" || op["path"] != rel);
        }
    } else {
        if input["entry"].get("path") != Some(&Value::String(rel)) {
            return Err(io::Error::other("invalid entry path"));
        }
        skills.insert(name.into(), input["entry"].clone());
    }
    Ok(lock)
}

fn check_local(file: &Path, input: &Value) -> io::Result<()> {
    let current = match disk::info(file)? {
        Some(s) if s.is_file() => serde_json::from_slice::<Value>(&fs::read(file)?)?,
        None => json!({"version":1,"secrets":{}}),
        Some(_) => return Err(io::Error::other("unsafe local settings")),
    };
    if current != input["previous"] {
        return Err(io::Error::other("local settings changed"));
    }
    Ok(())
}

pub(super) fn run(root: &Path, input: &Value) -> io::Result<Value> {
    journal::run(root, |log| {
        let base = if input["global"] == true {
            root.to_owned()
        } else {
            root.join(".claude")
        };
        let lock = path(&base, "qol-mini.lock.json")?;
        journal::check_lock(&lock, &input["lock"])?;
        let next = next_lock(input)?;
        let dir = destination(root, input, log)?;
        ignore(&base, input, log)?;
        let mut result = publish(&dir, input, log)?;
        let local = path(&base, LOCAL)?;
        check_local(&local, input)?;
        let secrets = input["local"]
            .get("secrets")
            .and_then(Value::as_object)
            .is_some_and(|s| !s.is_empty());
        if secrets || disk::info(&local)?.is_some() {
            journal::json(log, &local, &input["local"], 0o600)?;
        }
        journal::check_lock(&lock, &input["lock"])?;
        journal::json(log, &lock, &next, 0o644)?;
        if let Some(map) = result.as_object_mut() {
            map.insert("lock".into(), next);
            return Ok(result);
        }
        Ok(next)
    })
}
