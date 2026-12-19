//! Batch transitions. Stage links before moving directories and keep duplicates
//! until every new link has been installed.
#![cfg_attr(
    test,
    expect(
        clippy::disallowed_methods,
        reason = "boundary: reversible filesystem changes"
    )
)]

use crate::{
    disk,
    journal::{self, Journal},
    layout::{ALIAS, Entry, Pair, SOURCE},
    plan, tree,
};
use serde_json::{Value, json};
use std::{collections::BTreeSet, fs, io, path::Path};
use tempfile::TempDir;

pub(super) fn probe(root: &Path) -> io::Result<Value> {
    disk::git_links(root)?;
    let tmp = TempDir::new_in(root)?;
    disk::link("..", &tmp.path().join("link"))?;
    Ok(Value::Null)
}

pub(super) fn batch<'a>(root: &Path, request: &'a Value) -> io::Result<Vec<(Pair, &'a Value)>> {
    let ops = request["ops"]
        .as_array()
        .ok_or_else(|| io::Error::other("missing operations"))?;
    let mut seen = BTreeSet::new();
    let mut result = Vec::new();
    for op in ops {
        let name = op["path"]
            .as_str()
            .and_then(|path| path.strip_prefix(".claude/skills/"))
            .ok_or_else(|| io::Error::other("invalid skill path"))?;
        let pair = Pair::new(root, name)?;
        if !seen.insert(name)
            || op["to"] != format!("{SOURCE}/{name}")
            || !matches!(
                op["from"].as_str(),
                Some("agents" | "claude" | "both" | "reverse")
            )
        {
            return Err(io::Error::other("invalid share operation"));
        }
        result.push((pair, op));
    }
    Ok(result)
}

fn install(
    pair: &Pair,
    op: &Value,
    log: &mut Journal,
    publish: &impl Fn(&Path, &Path) -> io::Result<()>,
) -> io::Result<()> {
    let staged = log.tmp.path().join(".link");
    disk::link(&pair.target(SOURCE), &staged)?;
    log.parents(&pair.alias)?;
    if op["from"] == "reverse" {
        log.stash(&pair.source)?;
    }
    if op["from"] == "both" {
        log.stash(&pair.alias)?;
    } else if op["from"] != "agents" {
        log.move_to(&pair.alias, &pair.source)?;
    }
    publish(&staged, &pair.alias)?;
    log.created(&pair.alias);
    Ok(())
}

fn revert(pair: &Pair, op: &Value, log: &mut Journal) -> io::Result<()> {
    log.stash(&pair.alias)?;
    match op["from"].as_str() {
        Some("agents") => Ok(()),
        Some("both") => log.move_to(
            &log.tmp.path().join(format!("copy-{}", pair.name)),
            &pair.alias,
        ),
        _ => {
            log.move_to(&pair.source, &pair.alias)?;
            if op["from"] == "reverse" {
                disk::link(&pair.target(ALIAS), &pair.source)?;
                log.created(&pair.source);
            }
            Ok(())
        }
    }
}

pub(super) fn apply(root: &Path, request: &Value) -> io::Result<Value> {
    journal::run(root, |log| share(root, request, log))
}

pub(super) fn share(root: &Path, request: &Value, log: &mut Journal) -> io::Result<Value> {
    commit(root, request, log, |from, to| fs::rename(from, to))
}

fn commit(
    root: &Path,
    request: &Value,
    log: &mut Journal,
    publish: impl Fn(&Path, &Path) -> io::Result<()>,
) -> io::Result<Value> {
    let ops = batch(root, request)?;
    if ops.is_empty() {
        return Ok(json!([]));
    }
    disk::git_links(root)?;
    if let Some(reason) = crate::consumers::scan(root)?.into_iter().next() {
        return Err(io::Error::other(reason));
    }
    let private = plan::ignored(root)?;
    for (pair, op) in &ops {
        if private.contains(&pair.name) || plan::change(pair)?.as_ref() != Some(*op) {
            return Err(io::Error::other(format!(
                "{}: changed during harmonization",
                pair.name
            )));
        }
    }
    for (pair, op) in &ops {
        install(pair, op, log, &publish)?;
    }
    Ok(records(&ops))
}

pub(super) fn records(ops: &[(Pair, &Value)]) -> Value {
    let recorded: Vec<_> = ops
        .iter()
        .map(|(_, op)| {
            let mut record =
                json!({"op":"share","path":op["path"],"to":op["to"],"from":op["from"]});
            if let (Some(hash), Some(map)) = (op.get("before"), record.as_object_mut()) {
                map.insert("hash".to_owned(), hash.clone());
            }
            record
        })
        .collect();
    Value::Array(recorded)
}

pub(super) fn verify(pair: &Pair, op: &Value) -> io::Result<bool> {
    let entries = disk::entries(pair)?;
    if entries == (Entry::Absent, Entry::Absent) {
        return Ok(false);
    }
    if entries != (Entry::Directory, Entry::Link)
        || (op["from"] == "both" && op["hash"] != tree::fingerprint(&pair.source)?)
    {
        return Err(io::Error::other(format!(
            "{}: skill changed; refusing to undo",
            pair.name
        )));
    }
    Ok(true)
}

pub(super) fn restore(root: &Path, request: &Value) -> io::Result<Value> {
    let mut live = Vec::new();
    for (pair, op) in batch(root, request)? {
        if verify(&pair, op)? {
            live.push((pair, op));
        }
    }
    if request["job"] == "verify" {
        return Ok(json!(!live.is_empty()));
    }
    if live.is_empty() {
        return Ok(Value::Null);
    }
    journal::run(root, |log| reverse(&live, log))
}

pub(super) fn reverse(live: &[(Pair, &Value)], log: &mut Journal) -> io::Result<Value> {
    for (pair, op) in live {
        if op["from"] == "both" {
            tree::duplicate(
                &pair.source,
                &log.tmp.path().join(format!("copy-{}", pair.name)),
            )?;
        }
    }
    for (pair, op) in live {
        revert(pair, op, log)?;
    }
    Ok(Value::Null)
}

#[cfg(test)]
#[cfg_attr(coverage_nightly, coverage(off))]
mod tests {
    use super::*;

    #[test]
    fn failed_publication_restores_the_entire_batch() {
        for origin in ["agents", "reverse", "claude", "both"] {
            check_failure(origin);
        }
    }

    fn fail_second(from: &Path, to: &Path) -> io::Result<()> {
        if to.ends_with("b") {
            return Err(io::Error::other("injected"));
        }
        fs::rename(from, to)
    }

    fn fixture(root: &Path, origin: &str) {
        for dir in [SOURCE, ALIAS] {
            fs::create_dir_all(root.join(dir).join("a")).unwrap();
            fs::write(root.join(dir).join("a/SKILL.md"), "a").unwrap();
        }
        for dir in [SOURCE, ALIAS]
            .into_iter()
            .filter(|dir| origin == "both" || (*dir == SOURCE) == (origin == "agents"))
        {
            fs::create_dir(root.join(dir).join("b")).unwrap();
            fs::write(root.join(dir).join("b/SKILL.md"), "b").unwrap();
        }
        if origin == "reverse" {
            disk::link("../../.claude/skills/b", &root.join(SOURCE).join("b")).unwrap();
        }
    }

    fn check_failure(origin: &str) {
        let tmp = tempfile::tempdir().unwrap();
        let root = tmp.path();
        fixture(root, origin);
        let first = plan::run(root, &Value::Null).unwrap();
        assert_eq!(first["intents"][1]["from"], origin);
        let request = json!({"ops":first["intents"]});
        let result = journal::run(root, |log| commit(root, &request, log, fail_second));
        assert_eq!(result.unwrap_err().to_string(), "injected");
        assert_eq!(plan::run(root, &Value::Null).unwrap(), first);
    }
}
