//! Three-way updates, sorted by relative path. Invalid UTF-8 is binary.
use crate::content::{decode, encode, hash, text};
use serde_json::{Value, json};
use std::{collections::BTreeSet, io};

fn classify(lock: &Value, disk: &Value, theirs: &Value) -> &'static str {
    if disk.is_null() {
        return "missing";
    }
    if theirs.is_null() {
        return if lock.is_null() { "extra" } else { "removed" };
    }
    if disk == lock { "same" } else { "drift" }
}

fn merge(mode: &str, base: &str, ours: &str, theirs: &str) -> Value {
    match mode {
        "ours" => return json!({"text":ours,"conflict":false}),
        "theirs" => return json!({"text":theirs,"conflict":false}),
        _ => {}
    }
    let mut options = diffy::MergeOptions::new();
    options.set_conflict_style(diffy::ConflictStyle::Merge);
    match options.merge(base, ours, theirs) {
        Ok(result) => json!({"text":result,"conflict":false}),
        Err(_) if mode == "rej" => json!({"text":ours,"conflict":true,"rej":theirs}),
        Err(result) => {
            let marked = result
                .split_inclusive('\n')
                .map(|line| match line {
                    "<<<<<<< ours\n" => "<<<<<<< local\n",
                    ">>>>>>> theirs\n" => ">>>>>>> qol-mini update\n",
                    _ => line,
                })
                .collect::<String>();
            json!({"text":marked,"conflict":true})
        }
    }
}

fn digest(rel: &str, entry: &Value) -> io::Result<Value> {
    if entry.is_null() {
        return Ok(Value::Null);
    }
    let mode = entry["mode"]
        .as_u64()
        .ok_or_else(|| io::Error::other("missing file mode"))?;
    Ok(Value::String(hash(
        &decode(&entry["bytes"])?,
        Some((rel, mode)),
    )?))
}

fn file<'a>(input: &'a Value, key: &str, rel: &str) -> &'a Value {
    input[key].get(rel).unwrap_or(&Value::Null)
}

fn drift(rel: &str, input: &Value, mode: &str) -> io::Result<Value> {
    let disk = decode(&file(input, "disk", rel)["bytes"])?;
    let target = file(input, "theirs", rel);
    let theirs = decode(&target["bytes"])?;
    let base = input["base"]
        .get(rel)
        .map(|v| decode(&v["bytes"]))
        .transpose()?
        .unwrap_or_default();
    if mode == "theirs" {
        return Ok(json!({"rel":rel,"kind":"write","entry":target}));
    }
    if !text(&disk) || !text(&theirs) || !text(&base) {
        return Ok(json!({"rel":rel,"kind":"keep","reason":"binary drift"}));
    }
    let result = merge(
        mode,
        &String::from_utf8_lossy(&base),
        &String::from_utf8_lossy(&disk),
        &String::from_utf8_lossy(&theirs),
    );
    let kind = if result.get("conflict") == Some(&Value::Bool(true)) {
        "conflict"
    } else {
        "merge"
    };
    let bytes = encode(
        result
            .get("text")
            .and_then(Value::as_str)
            .unwrap_or_default()
            .as_bytes(),
    );
    let mut action = json!({"rel":rel,"kind":kind,"entry":{"bytes":bytes,"mode":target["mode"]}});
    if let (Some(rej), Some(map)) = (
        result.get("rej").and_then(Value::as_str),
        action.as_object_mut(),
    ) {
        map.insert("rej".into(), Value::String(encode(rej.as_bytes())));
    }
    Ok(action)
}

fn action(input: &Value, rel: &str, mode: &str) -> io::Result<Value> {
    let lock = file(input, "lockFiles", rel);
    let entry = file(input, "theirs", rel);
    let disk = digest(rel, file(input, "disk", rel))?;
    let theirs = digest(rel, entry)?;
    if !disk.is_null()
        && input["skip"]
            .as_array()
            .is_some_and(|list| list.iter().any(|s| s == rel))
    {
        return Ok(json!({"rel":rel,"kind":"keep","reason":"skipIfExists"}));
    }
    Ok(match classify(lock, &disk, &theirs) {
        "extra" => json!({"rel":rel,"kind":"keep","reason":"not managed"}),
        "removed" if &disk == lock => json!({"rel":rel,"kind":"delete"}),
        "removed" => json!({"rel":rel,"kind":"keep","reason":"local edits"}),
        "drift" => return drift(rel, input, mode),
        _ if disk == theirs => json!({"rel":rel,"kind":"keep"}),
        _ => json!({"rel":rel,"kind":"write","entry":entry}),
    })
}

pub(super) fn run(input: &Value) -> io::Result<Value> {
    let mode = input["mode"].as_str().unwrap_or("inline");
    if input["job"] == "classify" {
        return Ok(json!(classify(
            &input["lock"],
            &input["disk"],
            &input["theirs"]
        )));
    }
    if input["job"] == "merge" {
        let value = |key: &str| input[key].as_str().unwrap_or_default();
        return Ok(merge(mode, value("base"), value("ours"), value("theirs")));
    }
    let mut names = BTreeSet::new();
    for key in ["base", "disk", "theirs"] {
        let map = input[key]
            .as_object()
            .ok_or_else(|| io::Error::other("missing update tree"))?;
        names.extend(map.keys());
    }
    names
        .into_iter()
        .map(|rel| action(input, rel, mode))
        .collect::<io::Result<Vec<_>>>()
        .map(Value::Array)
}
