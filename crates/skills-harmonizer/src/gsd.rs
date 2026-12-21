//! Reserve installer-owned agent and command names in both directions.
#![expect(clippy::disallowed_methods, reason = "boundary: read GSD manifests")]
use crate::disk;
use serde_json::{Value, json};
use std::{collections::BTreeSet, fs, io, path::Path};

fn manifest(root: &Path, side: &str, names: &mut BTreeSet<String>) -> io::Result<Option<String>> {
    let rel = format!("{side}/gsd-file-manifest.json");
    let file = root.join(&rel);
    let Some(info) = disk::info(&file)? else {
        return Ok(None);
    };
    let invalid = || io::Error::other(format!("{rel}: invalid GSD manifest"));
    if !info.is_file() {
        return Err(invalid());
    }
    let data: Value = serde_json::from_slice(&fs::read(file)?).map_err(|_| invalid())?;
    for path in data
        .get("files")
        .and_then(Value::as_object)
        .ok_or_else(invalid)?
        .keys()
    {
        let normalized = path.replace('\\', "/");
        if let Some((dir, name)) = normalized.split_once('/')
            && matches!(dir, "agents" | "agent" | "commands" | "command")
            && Path::new(name)
                .extension()
                .is_some_and(|ext| ext.eq_ignore_ascii_case("md"))
        {
            names.insert(format!("{}s/{name}", dir.trim_end_matches('s')));
        }
    }
    Ok(Some(
        data.get("version")
            .and_then(Value::as_str)
            .unwrap_or("unknown")
            .to_owned(),
    ))
}

pub(crate) fn inventory(root: &Path) -> io::Result<Value> {
    let mut names = BTreeSet::new();
    let cc = manifest(root, ".claude", &mut names)?;
    let oc = manifest(root, ".opencode", &mut names)?;
    let mut warnings = Vec::new();
    if cc != oc {
        let left = cc.as_deref().unwrap_or("no manifest");
        let right = oc.as_deref().unwrap_or("no manifest");
        warnings.push(format!(
            "GSD: Claude Code {left}, OpenCode {right}. Run the GSD installer locally for both runtimes at the same version, then rerun harmonize check."
        ));
    }
    Ok(json!({"names":names,"warnings":warnings}))
}
