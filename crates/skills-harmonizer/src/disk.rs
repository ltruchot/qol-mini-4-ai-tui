//! Boundary for the two project roots. Never follow a caller-supplied link.
#![expect(
    clippy::disallowed_methods,
    reason = "boundary: directory links and Git settings"
)]

use crate::layout::{ALIAS, Entry, Pair, SOURCE};
use serde_json::{Value, json};
use std::{fs, io, path::Path, process::Command};

pub(super) fn info(path: &Path) -> io::Result<Option<fs::Metadata>> {
    match path.symlink_metadata() {
        Ok(stat) => Ok(Some(stat)),
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e),
    }
}

pub(super) fn guard(root: &Path) -> io::Result<()> {
    for dir in [".claude", ".agents", ALIAS, SOURCE] {
        if info(&root.join(dir))?.is_some_and(|s| !s.is_dir()) {
            return Err(io::Error::other(format!(
                "expected a real directory: {dir}"
            )));
        }
    }
    Ok(())
}

fn entry(dir: &Path, expected: &str) -> io::Result<Entry> {
    let Some(stat) = info(dir)? else {
        return Ok(Entry::Absent);
    };
    if stat.is_dir() {
        return Ok(Entry::Directory);
    }
    if stat.is_symlink() && fs::read_link(dir)? == Path::new(expected) {
        return Ok(Entry::Link);
    }
    Ok(Entry::Occupied)
}

pub(super) fn entries(pair: &Pair) -> io::Result<(Entry, Entry)> {
    Ok((
        entry(&pair.source, &pair.target(ALIAS))?,
        entry(&pair.alias, &pair.target(SOURCE))?,
    ))
}

pub(super) fn git_links(root: &Path) -> io::Result<()> {
    let config = Command::new("git")
        .current_dir(root)
        .args(["config", "--bool", "core.symlinks"])
        .output()?;
    if config.stdout.starts_with(b"false") {
        return Err(io::Error::other(
            "shared skills require Git core.symlinks=true",
        ));
    }
    Ok(())
}

pub(super) fn link(target: &str, path: &Path) -> io::Result<()> {
    #[cfg(unix)]
    use std::os::unix::fs::symlink as create;
    #[cfg(windows)]
    use std::os::windows::fs::symlink_dir as create;
    // Windows resolves a relative reparse target with native separators.
    #[cfg(windows)]
    let target = target.replace('/', "\\");
    create(target, path).map_err(|e| io::Error::other(format!("enable directory symlinks: {e}")))
}

pub(super) fn managed(pair: &Pair) -> io::Result<(Entry, Entry)> {
    let (a, c) = entries(pair)?;
    if matches!(a, Entry::Occupied | Entry::Link)
        || c == Entry::Occupied
        || (a == Entry::Directory && c == Entry::Directory)
    {
        return Err(io::Error::other(format!(
            "{}: conflicting skill paths; run qol-mini harmonize",
            pair.name
        )));
    }
    Ok((a, c))
}

pub(super) fn lookup(root: &Path, input: &Value) -> io::Result<Value> {
    let pair = Pair::new(root, input["name"].as_str().unwrap_or_default())?;
    let (a, c) = managed(&pair)?;
    let shared = a == Entry::Directory || c == Entry::Link;
    let dir = if shared { &pair.source } else { &pair.alias };
    Ok(json!({"dir":dir,"missing":shared && c!=Entry::Link}))
}
