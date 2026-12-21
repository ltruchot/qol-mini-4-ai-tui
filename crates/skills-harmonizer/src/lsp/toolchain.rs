//! Optional, read-only context for a Go probe. Never install or change versions.
use super::executable;
use std::{
    path::{Path, PathBuf},
    process::{Command, Stdio},
};

pub(super) fn configured(root: &Path) -> bool {
    ["mise.toml", ".mise.toml"]
        .iter()
        .any(|name| root.join(name).is_file())
        && ["go.work", "go.mod"]
            .iter()
            .any(|name| root.join(name).is_file())
}

fn query(root: &Path, args: [&str; 2]) -> Option<String> {
    let output = Command::new("mise")
        .args(args)
        .current_dir(root)
        .env("MISE_AUTO_INSTALL", "false")
        .env("MISE_NO_HOOKS", "1")
        .stdin(Stdio::null())
        .stderr(Stdio::null())
        .output()
        .ok()?;
    if !output.status.success() {
        return None;
    }
    let value = String::from_utf8(output.stdout).ok()?;
    let text = value.trim();
    (!text.is_empty() && !text.contains(['\n', '\r'])).then(|| text.to_owned())
}

pub(super) fn which(root: &Path) -> Option<PathBuf> {
    let path = PathBuf::from(query(root, ["which", "gopls"])?);
    (path.is_absolute() && executable(&path)).then_some(path)
}

pub(super) fn hint(root: &Path) -> Option<String> {
    let version = query(root, ["current", "go"])?;
    if version.len() > 32 || !version.bytes().all(|b| b.is_ascii_digit() || b == b'.') {
        return None;
    }
    let evidence = if which(root).is_some() {
        "gopls resolved but the probe failed"
    } else {
        "mise which gopls did not resolve an executable"
    };
    Some(format!(
        "mise: Go {version}; {evidence}. Check compatibility and consider pinning go:golang.org/x/tools/gopls separately in mise.toml."
    ))
}
