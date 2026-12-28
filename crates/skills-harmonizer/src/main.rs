//! Native project skill job. The launcher passes one JSON request on stdin.
#![cfg_attr(all(coverage_nightly, test), feature(coverage_attribute))]
#![expect(
    clippy::disallowed_methods,
    reason = "boundary: job arguments and streams"
)]

use serde_json::Value;
use std::{io, path::PathBuf, process::ExitCode};

mod consumers;
mod content;
mod disk;
mod gsd;
mod harmony;
mod journal;
mod kaizen;
mod layout;
mod lsp;
mod managed;
mod plan;
mod portability;
mod restore;
mod rules;
mod transaction;
mod tree;
mod update;

fn run() -> io::Result<Value> {
    let root = std::env::args_os()
        .nth(1)
        .map(PathBuf::from)
        .ok_or_else(|| io::Error::other("missing project"))?;
    let request: Value = serde_json::from_reader(io::stdin().lock())?;
    match request.get("job").and_then(Value::as_str) {
        Some("gsd") => return gsd::inventory(&root),
        Some("lsp") => return lsp::run(&root, &request),
        Some("portability") => return portability::check(&root, &request),
        Some("rulesState" | "bridge" | "mergeRules" | "detect" | "check" | "rules") => {
            return rules::run(&root, &request);
        }
        Some("render" | "tokens" | "text") => return content::render(&request),
        Some("update" | "merge" | "classify") => return update::run(&request),
        _ => {}
    }
    let root = std::path::absolute(root)?;
    disk::guard(&root)?;
    match request.get("job").and_then(Value::as_str) {
        Some("kaizenCommand") => kaizen::inspect(&root),
        Some("harmonize") => harmony::run(&root, &request),
        Some("previewUndo" | "restore") => restore::run(&root, &request),
        Some("save" | "delete") => managed::run(&root, &request),
        Some("snapshot" | "restoreBackup") => tree::backup(&root, &request),
        Some("plan") => plan::run(&root, &request),
        Some("edit") => plan::edit(&root, &request),
        Some("apply") => transaction::apply(&root, &request),
        Some("verify" | "undo") => transaction::restore(&root, &request),
        Some("probe") => transaction::probe(&root),
        Some("list") => Ok(serde_json::json!(plan::names(&root)?.0)),
        Some("lookup") => disk::lookup(&root, &request),
        Some(_) => Err(io::Error::other("unknown skill job")),
        None => Err(io::Error::other("missing job")),
    }
}

fn main() -> ExitCode {
    let (result, code) = match run() {
        Ok(value) => (value, ExitCode::SUCCESS),
        Err(error) => (Value::String(error.to_string()), ExitCode::FAILURE),
    };
    if serde_json::to_writer(io::stdout().lock(), &result).is_err() {
        return ExitCode::FAILURE;
    }
    code
}
