//! Report shared inputs that a clean checkout cannot reproduce.
#![expect(
    clippy::disallowed_methods,
    reason = "boundary: Git index and shared agent files"
)]
use crate::{disk, journal};
use serde_json::{Value, json};
use std::{collections::BTreeSet, fs, io, path::Path, process::Command};

const INPUTS: &[&str] = &[
    "AGENTS.md",
    "CLAUDE.md",
    ".claude/CLAUDE.md",
    ".claude/settings.json",
    ".claude/qol-mini.lock.json",
    ".mcp.json",
    "opencode.json",
    "opencode.jsonc",
    ".opencode/opencode.json",
    ".opencode/opencode.jsonc",
    "mise.toml",
    ".mise.toml",
];

fn inputs(harmony: &Value) -> BTreeSet<String> {
    let mut paths = INPUTS
        .iter()
        .map(|s| (*s).to_string())
        .collect::<BTreeSet<_>>();
    for op in harmony
        .get("ops")
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
    {
        if op["op"] != "share" {
            continue;
        }
        if let Some(name) = op["path"]
            .as_str()
            .and_then(|s| s.strip_prefix(".claude/skills/"))
            .filter(|n| crate::layout::valid(n))
        {
            paths.insert(format!(".claude/skills/{name}"));
            paths.insert(format!(".agents/skills/{name}"));
        }
    }
    for (name, artifact) in harmony
        .get("artifacts")
        .and_then(Value::as_object)
        .into_iter()
        .flatten()
    {
        paths.insert(name.clone());
        if let Some(sources) = artifact["sources"].as_object() {
            paths.extend(sources.keys().cloned());
        }
    }
    paths
}

fn local(root: &Path, rel: &str) -> io::Result<bool> {
    let file = journal::path(root, rel)?;
    let Some(meta) = disk::info(&file)? else {
        return Ok(false);
    };
    if meta.is_symlink() {
        let target = fs::read_link(&file)?;
        return Ok(target.is_absolute() || !file.canonicalize().is_ok_and(|p| p.starts_with(root)));
    }
    if !meta.is_file() || meta.len() > 2_097_152 {
        return Ok(false);
    }
    let bytes = fs::read(file)?;
    let text = String::from_utf8_lossy(&bytes)
        .replace('\\', "/")
        .replace("//", "/");
    Ok(["/home/", "/Users/"]
        .iter()
        .any(|prefix| text.contains(prefix)))
}

fn problem(row: &str) -> &'static str {
    match row.get(..2) {
        Some("!!") => "ignored by Git; review secrets and share a portable configuration",
        Some("??") => "untracked; review before adding to Git",
        _ => "uncommitted change; a clean checkout may differ",
    }
}

fn status(root: &Path, paths: &BTreeSet<String>) -> io::Result<BTreeSet<String>> {
    let result = Command::new("git")
        .current_dir(root)
        .env("GIT_OPTIONAL_LOCKS", "0")
        .args([
            "--literal-pathspecs",
            "status",
            "--porcelain=v1",
            "-z",
            "--no-renames",
            "--ignored=matching",
            "--untracked-files=all",
            "--",
        ])
        .args(paths)
        .output()?;
    let mut warnings = BTreeSet::new();
    if !result.status.success() {
        warnings
            .insert("Git status unavailable; check shared agent files in a clean clone".to_owned());
        return Ok(warnings);
    }
    for row in String::from_utf8_lossy(&result.stdout)
        .split('\0')
        .filter(|s| !s.is_empty())
    {
        let Some(rel) = row.get(3..) else { continue };
        let problem = problem(row);
        let shown = paths
            .iter()
            .find(|p| {
                rel.strip_prefix(p.as_str())
                    .is_some_and(|s| s.starts_with('/'))
            })
            .map_or(rel, String::as_str);
        warnings.insert(format!("{}: {problem}", shown.escape_default()));
    }
    Ok(warnings)
}

pub(super) fn check(root: &Path, input: &Value) -> io::Result<Value> {
    let root = root.canonicalize()?;
    let mut paths = inputs(input);
    paths.retain(|p| journal::path(&root, p).is_ok() && !p.ends_with(".local.json"));
    let mut warnings = status(&root, &paths)?;
    for rel in INPUTS {
        if paths.contains(*rel) && local(&root, rel)? {
            warnings.insert(format!(
                "{rel}: check machine-specific paths or an external link before sharing"
            ));
        }
    }
    Ok(json!(warnings))
}
