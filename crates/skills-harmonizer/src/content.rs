//! Byte-preserving transfer and single-pass template rendering.
use base64::{Engine as _, engine::general_purpose::STANDARD};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::{fmt::Write, io};

pub(super) fn decode(value: &Value) -> io::Result<Vec<u8>> {
    STANDARD
        .decode(
            value
                .as_str()
                .ok_or_else(|| io::Error::other("expected base64"))?,
        )
        .map_err(io::Error::other)
}

pub(super) fn encode(bytes: &[u8]) -> String {
    STANDARD.encode(bytes)
}

pub(super) fn text(bytes: &[u8]) -> bool {
    !bytes.iter().take(8000).any(|b| *b == 0) && std::str::from_utf8(bytes).is_ok()
}

pub(super) fn hash(bytes: &[u8], entry: Option<(&str, u64)>) -> io::Result<String> {
    let normalized;
    let body = if bytes.iter().take(8000).any(|b| *b == 0) {
        bytes
    } else {
        let source = String::from_utf8_lossy(bytes);
        normalized = source
            .strip_prefix('\u{feff}')
            .unwrap_or(&source)
            .replace("\r\n", "\n")
            .replace('\r', "\n");
        normalized.as_bytes()
    };
    let mut sha = Sha256::new();
    if let Some((rel, mode)) = entry {
        sha.update(format!("{rel}\0{mode:o}\0{}\0", body.len()));
    }
    sha.update(body);
    let mut result = String::with_capacity(64);
    for b in sha.finalize() {
        write!(result, "{b:02x}").map_err(io::Error::other)?;
    }
    Ok(result)
}

fn token(s: &str) -> Option<&str> {
    let len = s
        .bytes()
        .take_while(|c| c.is_ascii_uppercase() || c.is_ascii_digit() || *c == b'_')
        .count();
    let (name, rest) = s.split_at(len);
    (name.starts_with(|c: char| c.is_ascii_uppercase()) && rest.starts_with("}}")).then_some(name)
}

fn substitute(source: &str, input: &Value, seen: &mut Vec<String>) -> String {
    let mut out = String::with_capacity(source.len());
    let mut rest = source;
    while let Some((before, tail)) = rest.split_once("{{") {
        out.push_str(before);
        let Some(name) = token(tail) else {
            out.push('{');
            rest = rest.split_at(before.len().saturating_add(1)).1;
            continue;
        };
        if input["job"] == "tokens" && !seen.iter().any(|s| s == name) {
            seen.push(name.into());
        }
        let declared = input["declared"]
            .as_array()
            .is_some_and(|ids| ids.iter().any(|id| id == name));
        if let Some(answer) = input["answers"]
            .get(name)
            .and_then(Value::as_str)
            .filter(|_| declared)
        {
            out.push_str(answer);
        } else {
            out.push_str("{{");
            out.push_str(name);
            out.push_str("}}");
        }
        rest = tail.split_at(name.len().saturating_add(2)).1;
    }
    out.push_str(rest);
    out
}

pub(super) fn render(input: &Value) -> io::Result<Value> {
    let mut seen = Vec::new();
    if let Some(source) = input["text"].as_str() {
        let result = substitute(source, input, &mut seen);
        return Ok(if input["job"] == "tokens" {
            json!(seen)
        } else {
            Value::String(result)
        });
    }
    let mut files = Vec::new();
    for (rel, entry) in input["files"]
        .as_object()
        .ok_or_else(|| io::Error::other("missing files"))?
    {
        if rel == "qol-mini.yaml" {
            continue;
        }
        let bytes = decode(&entry["bytes"])?;
        if !text(&bytes) {
            files.push(json!({"rel":rel}));
            continue;
        }
        let rendered = substitute(
            std::str::from_utf8(&bytes).map_err(io::Error::other)?,
            input,
            &mut seen,
        );
        if rendered.as_bytes() == bytes {
            files.push(json!({"rel":rel}));
        } else {
            files.push(json!({"rel":rel,"bytes":encode(rendered.as_bytes())}));
        }
    }
    Ok(Value::Array(files))
}
