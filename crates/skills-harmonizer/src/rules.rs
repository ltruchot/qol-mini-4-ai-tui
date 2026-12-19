//! Rule layout, one-way imports, transition planning and read-only checks.
#![expect(
    clippy::disallowed_methods,
    reason = "boundary: read rules and tracked artifacts"
)]
use crate::{disk, harmony::regular_hash, journal::path};
use serde_json::{Value, json};
use std::{fs, io, path::Path};

const A: &str = "AGENTS.md";
const C: &str = "CLAUDE.md";

fn imports(line: &str, name: &str) -> bool {
    line.match_indices('@').any(|(pos, _)| {
        let (before, tail) = line.split_at(pos);
        let after = tail.strip_prefix('@').unwrap_or(tail);
        let target = after.strip_prefix("./").unwrap_or(after);
        before
            .chars()
            .next_back()
            .is_none_or(|c| c.is_whitespace() || c == '(')
            && target.strip_prefix(name).is_some_and(|s| {
                s.chars()
                    .next()
                    .is_none_or(|c| c.is_whitespace() || ".,;:)".contains(c))
            })
    })
}

fn inline(host: &str, guest: &str, host_name: &str, guest_name: &str) -> Option<Value> {
    let mut lines = host.split('\n');
    let mut out = Vec::new();
    let found = lines.by_ref().find(|line| {
        if imports(line, guest_name) {
            return true;
        }
        out.push(*line);
        false
    })?;
    if out.last().is_some_and(|s| !s.trim().is_empty()) {
        out.push("");
    }
    out.push(guest.trim_end());
    out.extend(lines.filter(|line| !imports(line, guest_name)));
    let text = format!("{}\n", out.join("\n").trim_end());
    let note = format!("{host_name}: \"{}\" replaced by {guest_name}", found.trim());
    Some(json!({"text":text,"note":note}))
}

fn merge(claude: &str, agents: &str) -> Value {
    inline(claude, agents, C, A)
        .xor(inline(agents, claude, A, C))
        .unwrap_or(Value::Null)
}

fn state(input: &Value) -> &'static str {
    match (input["claude"].as_str(), input["agents"].as_str()) {
        (Some("absent"), Some("absent")) => "none",
        (Some("absent"), Some("file")) => "pure",
        (Some("file"), Some("absent")) => "claude-only",
        (Some("file"), Some("file")) if input["bridge"] == true => "bridge",
        (Some("file"), Some("file")) => "diverged",
        (Some("symlink"), Some("file")) if input["claudeTarget"] == A => "amp",
        (Some("file"), Some("symlink")) if input["agentsTarget"] == C => "legacy",
        _ => "broken",
    }
}

fn read(file: &Path) -> io::Result<(&'static str, String)> {
    let Some(stat) = disk::info(file)? else {
        return Ok(("absent", String::new()));
    };
    if stat.is_symlink() {
        return Ok((
            "symlink",
            fs::read_link(file)?.to_string_lossy().into_owned(),
        ));
    }
    if !stat.is_file() {
        return Err(io::Error::other("expected regular rules file"));
    }
    Ok(("file", fs::read_to_string(file)?))
}

fn detect(root: &Path) -> io::Result<Value> {
    let (a, agents) = read(&root.join(A))?;
    let (c, claude) = read(&root.join(C))?;
    let layout = state(
        &json!({"agents":a,"claude":c,"agentsTarget":agents,"claudeTarget":claude,"bridge":claude.trim()=="@AGENTS.md"}),
    );
    let merged = if layout == "diverged" {
        merge(&claude, &agents)
    } else {
        Value::Null
    };
    Ok(json!({"state":layout,"merged":merged}))
}

fn reached(layout: &str, mode: &str) -> bool {
    layout == mode || (layout == "amp" && mode == "symlink")
}

fn moves(input: &Value) -> Result<Vec<Value>, &'static str> {
    let layout = input["state"].as_str().unwrap_or_default();
    let mode = input["mode"].as_str().unwrap_or_default();
    if layout == "none" || reached(layout, mode) {
        return Ok(Vec::new());
    }
    let mv = json!({"op":"mv","path":C,"to":A});
    let ca = json!({"op":"unlink","path":C});
    let ag = json!({"op":"unlink","path":A});
    let mut intents = match layout {
        "pure" => Vec::new(),
        "claude-only" => vec![mv],
        "bridge" | "amp" => vec![ca],
        "legacy" => vec![ag, mv],
        "diverged" if input["replace"] == true && input["from"] == "opencode" => vec![ca],
        "diverged" if input["replace"] == true => vec![ag, mv],
        "diverged" if !input["merged"].is_null() => vec![
            json!({"op":"write","path":A,"content":input.pointer("/merged/text")}),
            ca,
        ],
        "diverged" => {
            return Err(
                "rules: CLAUDE.md and AGENTS.md both exist and differ; re-run with --replace: --from claude keeps CLAUDE.md, --from opencode keeps AGENTS.md",
            );
        }
        _ => return Err("rules: unexpected symlink layout, fix it by hand"),
    };
    match mode {
        "bridge" => intents.push(json!({"op":"write","path":C})),
        "symlink" => intents.push(json!({"op":"symlink","path":C,"to":A})),
        _ => {}
    }
    Ok(intents)
}

fn status(root: &Path, rel: &str, art: &Value) -> io::Result<&'static str> {
    let Some(hash) = regular_hash(&path(root, rel)?)? else {
        return Ok("missing");
    };
    if art["hash"] != hash {
        return Ok("drift");
    }
    for (source, expected) in art["sources"].as_object().into_iter().flatten() {
        if regular_hash(&path(root, source)?)?.as_deref() != expected.as_str() {
            return Ok("update");
        }
    }
    Ok("ok")
}

fn check(root: &Path, input: &Value) -> io::Result<Value> {
    let layout = input["state"].as_str().unwrap_or_default();
    let moved = input["ops"]
        .as_array()
        .is_some_and(|ops| ops.iter().any(|op| op["op"] != "share"));
    let ok = reached(layout, input["rules"].as_str().unwrap_or_default())
        || (layout == "none" && !moved);
    let mut rows = vec![json!({"path":"rules","status":if ok{"ok"}else{"drift"}})];
    for (rel, art) in input["artifacts"].as_object().into_iter().flatten() {
        let result = status(root, rel, art)?;
        let kind = art["kind"].as_str().unwrap_or_default();
        let label = if result == "missing" {
            rel.clone()
        } else {
            format!("{rel} ({kind})")
        };
        rows.push(json!({"path":label,"status":result}));
    }
    Ok(Value::Array(rows))
}

pub(super) fn run(root: &Path, input: &Value) -> io::Result<Value> {
    match input["job"].as_str() {
        Some("rulesState") => Ok(json!(state(input))),
        Some("bridge") => Ok(json!(
            input["content"].as_str().unwrap_or_default().trim() == "@AGENTS.md"
        )),
        Some("mergeRules") => Ok(merge(
            input["claude"].as_str().unwrap_or_default(),
            input["agents"].as_str().unwrap_or_default(),
        )),
        Some("detect") => detect(root),
        Some("check") => check(root, input),
        _ => Ok(match moves(input) {
            Ok(intents) => json!({"intents":intents,"conflict":null}),
            Err(message) => json!({"intents":[],"conflict":message}),
        }),
    }
}
