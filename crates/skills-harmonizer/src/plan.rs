//! Collect a sorted project snapshot. A conflict blocks every write.
#![expect(
    clippy::disallowed_methods,
    reason = "boundary: inventory and ignored paths"
)]

use crate::{
    disk,
    layout::{ALIAS, Change, Entry, Pair, SOURCE, transition, valid},
    tree,
};
use serde_json::{Value, json};
use std::{collections::BTreeSet, io, path::Path, process::Command};

pub(super) fn names(root: &Path) -> io::Result<(BTreeSet<String>, Vec<String>)> {
    let mut ids = BTreeSet::new();
    let mut notes = Vec::new();
    for dir in [
        ALIAS,
        SOURCE,
        ".opencode/skills",
        ".opencode/skill",
        ".vibe/skills",
        ".gemini/skills",
    ] {
        let base = root.join(dir);
        if !disk::info(&base)?.is_some_and(|s| s.is_dir())
            || base.canonicalize()? != root.canonicalize()?.join(dir)
        {
            continue;
        }
        let (shared, other): (Vec<_>, Vec<_>) = tree::children(&base)?
            .into_iter()
            .partition(|name| matches!(dir, ALIAS | SOURCE) && valid(name));
        ids.extend(shared);
        notes.extend(
            other
                .iter()
                .map(|name| format!("review client-specific or nonstandard skill: {dir}/{name}")),
        );
    }
    Ok((ids, notes))
}

pub(super) fn ignored(root: &Path) -> io::Result<BTreeSet<String>> {
    let result = Command::new("git")
        .current_dir(root)
        .env("LC_ALL", "C")
        .args([
            "ls-files",
            "-oi",
            "--exclude-standard",
            "-z",
            "--",
            ALIAS,
            SOURCE,
        ])
        .output()?;
    if !result.status.success() && !result.stderr.starts_with(b"fatal: not a git repository") {
        return Err(io::Error::other(
            String::from_utf8_lossy(&result.stderr).into_owned(),
        ));
    }
    Ok(String::from_utf8_lossy(&result.stdout)
        .split('\0')
        .filter_map(|path| path.split('/').nth(2).map(str::to_owned))
        .collect())
}

fn skill(dir: &Path, kind: Entry) -> io::Result<bool> {
    Ok(kind == Entry::Directory && disk::info(&dir.join("SKILL.md"))?.is_some_and(|s| s.is_file()))
}

pub(super) fn change(pair: &Pair) -> io::Result<Option<Value>> {
    let (a, c) = disk::entries(pair)?;
    let source = skill(&pair.source, a)?;
    let alias = skill(&pair.alias, c)?;
    if !source
        && !alias
        && !matches!(a, Entry::Link | Entry::Occupied)
        && !matches!(c, Entry::Link | Entry::Occupied)
    {
        return Ok(None);
    }
    let classify = |kind, has_skill: bool| {
        if kind == Entry::Directory && !has_skill {
            Entry::Occupied
        } else {
            kind
        }
    };
    let Some(action) =
        transition(classify(a, source), classify(c, alias)).map_err(io::Error::other)?
    else {
        return Ok(None);
    };
    let id = &pair.name;
    let mut intent = json!({"op":"share","path":format!("{ALIAS}/{id}"),"to":format!("{SOURCE}/{id}"),"from":action.origin()});
    if alias {
        let hash = tree::fingerprint(&pair.alias)?;
        if action == Change::Compare && hash != tree::fingerprint(&pair.source)? {
            return Err(io::Error::other("different skill trees; reconcile them"));
        }
        if action == Change::Compare
            && let Some(map) = intent.as_object_mut()
        {
            map.insert("before".to_owned(), Value::String(hash));
        }
    }
    Ok(Some(intent))
}

fn contains(list: &Value, value: &str) -> bool {
    list.as_array()
        .is_some_and(|items| items.iter().any(|v| v == value))
}

pub(super) fn edit(root: &Path, request: &Value) -> io::Result<Value> {
    let file = request["requested"].as_str().unwrap_or_default();
    let Some(name) = file.split('/').nth(2) else {
        return Ok(Value::String(file.into()));
    };
    if contains(&request["managed"], name) {
        return Err(io::Error::other(format!("--adapt: managed skill {name}")));
    }
    let pair = Pair::new(root, name)?;
    let (a, c) = disk::entries(&pair)?;
    transition(a, c).map_err(io::Error::other)?;
    if c == Entry::Link {
        return Ok(Value::String(format!("{SOURCE}/{name}/SKILL.md")));
    }
    if a == Entry::Link {
        return Ok(Value::String(format!("{ALIAS}/{name}/SKILL.md")));
    }
    Ok(Value::String(file.into()))
}

pub(super) fn run(root: &Path, input: &Value) -> io::Result<Value> {
    let (names, mut notes) = names(root)?;
    let private = ignored(root)?;
    let mut conflicts = Vec::new();
    let mut intents = Vec::new();
    for name in names {
        let pair = Pair::new(root, &name)?;
        let intent = match change(&pair) {
            Err(e) => {
                conflicts.push(format!("{name}: {e}"));
                continue;
            }
            Ok(None) => continue,
            Ok(Some(i)) => i,
        };
        let local = private.contains(&name)
            || input["secrets"]
                .get(&name)
                .and_then(Value::as_array)
                .is_some_and(|keys| !keys.is_empty());
        if intent.get("from").is_some_and(|s| s == "both")
            && (local
                || [SOURCE, ALIAS]
                    .iter()
                    .any(|base| contains(&input["editing"], &format!("{base}/{name}/SKILL.md"))))
        {
            conflicts.push(format!(
                "{name}: resolve private or edited copies before deduplication"
            ));
        } else if local {
            notes.push(format!("private skill kept in place: {name}"));
        } else {
            intents.push(intent);
        }
    }
    if !intents.is_empty() || disk::info(&root.join(SOURCE))?.is_some() {
        conflicts.extend(crate::consumers::scan(root)?);
    }
    Ok(json!({"intents":intents,"notes":notes,"conflicts":conflicts}))
}
