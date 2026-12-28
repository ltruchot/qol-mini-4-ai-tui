//! Project command paired with the managed Kaizen skill.
#![expect(clippy::disallowed_methods, reason = "boundary: project slash command")]
use crate::{
    disk,
    journal::{Journal, path},
};
use serde_json::{Value, json};
use std::{fs, io, path::Path};

const FILE: &str = ".opencode/commands/kaizen.md";
const COMMAND: &str = "---\ndescription: Review this session, update TODO.md, and release /compact\n---\n\n\
Load the project's kaizen skill with the skill tool and follow it in full. \
If unavailable, read .claude/skills/kaizen/SKILL.md in this repository and follow it. $ARGUMENTS\n";

fn state(root: &Path) -> io::Result<&'static str> {
    let file = path(root, FILE)?;
    match disk::info(&file)? {
        Some(s) if s.is_file() && fs::read(file)? == COMMAND.as_bytes() => Ok("matching"),
        Some(_) => Ok("custom"),
        None if disk::info(&path(root, ".opencode/command/kaizen.md")?)?.is_some() => Ok("custom"),
        None => Ok("missing"),
    }
}

pub(super) fn inspect(root: &Path) -> io::Result<Value> {
    Ok(json!(state(root)?))
}

// Keep existing commands, including identical files that the kit never installed.
pub(super) fn sync(
    root: &Path,
    input: &Value,
    next: &mut Value,
    log: &mut Journal,
) -> io::Result<()> {
    if input["name"] != "kaizen" {
        return Ok(());
    }
    let owned = input
        .pointer("/lock/skills/kaizen/kaizenCommand")
        .and_then(Value::as_bool)
        == Some(true);
    let current = state(root)?;
    let file = path(root, FILE)?;
    if input["job"] == "delete" {
        if owned && current == "matching" {
            log.stash(&file)?;
        }
    } else if input.pointer("/entry/sourceType").and_then(Value::as_str) == Some("local") {
        if current == "missing" {
            log.write(&file, COMMAND.as_bytes(), 0o644)?;
        }
        if owned || current == "missing" {
            let entry = next
                .pointer_mut("/skills/kaizen")
                .and_then(Value::as_object_mut)
                .ok_or_else(|| io::Error::other("missing kaizen entry"))?;
            entry.insert("kaizenCommand".into(), json!(true));
        }
    }
    Ok(())
}
