//! Strict, sorted comparisons, including hidden files and empty directories.
#![expect(clippy::disallowed_methods, reason = "boundary: skill tree traversal")]

use crate::{
    disk,
    journal::{self, field},
};
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::{fs, io, path::Path};

pub(super) fn children(dir: &Path) -> io::Result<Vec<String>> {
    let mut names = fs::read_dir(dir)?
        .map(|entry| {
            entry?
                .file_name()
                .into_string()
                .map_err(|_| io::Error::other("non-UTF-8 path"))
        })
        .collect::<io::Result<Vec<_>>>()?;
    names.sort_unstable();
    Ok(names)
}

#[cfg(unix)]
fn mode(info: &fs::Metadata) -> u32 {
    use std::os::unix::fs::PermissionsExt;
    info.permissions().mode()
}

#[cfg(windows)]
fn mode(info: &fs::Metadata) -> u32 {
    u32::from(info.permissions().readonly())
}

fn hash_file(path: &Path, hash: &mut Sha256) -> io::Result<()> {
    use io::Read;
    let mut file = fs::File::open(path)?;
    let mut buffer = vec![0; 65536];
    loop {
        let size = file.read(&mut buffer)?;
        if size == 0 {
            return Ok(());
        }
        hash.update(buffer.split_at(size).0);
    }
}

fn digest(path: &Path, depth: u8) -> io::Result<Sha256> {
    let info = path.symlink_metadata()?;
    let mut hash = Sha256::new();
    hash.update(mode(&info).to_le_bytes());
    if info.is_file() {
        hash.update(b"file");
        hash_file(path, &mut hash)?;
    } else if info.is_dir() {
        hash.update(b"dir");
        let next = depth
            .checked_sub(1)
            .ok_or_else(|| io::Error::other("skill tree too deep"))?;
        for name in children(path)? {
            hash.update(name.as_bytes());
            hash.update([0]);
            hash.update(digest(&path.join(name), next)?.finalize());
        }
    } else {
        return Err(io::Error::other(format!(
            "unsafe skill entry: {}",
            path.display()
        )));
    }
    Ok(hash)
}

pub(super) fn fingerprint(path: &Path) -> io::Result<String> {
    use std::fmt::Write;
    let mut hex = String::with_capacity(64);
    for byte in digest(path, 64)?.finalize() {
        write!(hex, "{byte:02x}").map_err(io::Error::other)?;
    }
    Ok(hex)
}

pub(super) fn duplicate(source: &Path, target: &Path) -> io::Result<()> {
    fs::create_dir(target)?;
    for name in children(source)? {
        let file = source.join(&name);
        let to = target.join(name);
        let info = file.symlink_metadata()?;
        if info.is_dir() {
            duplicate(&file, &to)?;
        } else if info.is_file() {
            fs::copy(file, to)?;
        } else {
            return Err(io::Error::other("skill changed during copy"));
        }
    }
    fs::set_permissions(target, source.metadata()?.permissions())
}

pub(super) fn copy_verified(source: &Path, target: &Path) -> io::Result<()> {
    let parent = target
        .parent()
        .ok_or_else(|| io::Error::other("missing backup parent"))?;
    let expected = fingerprint(source)?;
    if !source.symlink_metadata()?.is_dir() {
        return Err(io::Error::other("expected skill directory"));
    }
    journal::run(parent, |log| {
        let origin = source.canonicalize()?;
        if parent.canonicalize()?.starts_with(&origin)
            || (target.exists() && origin.starts_with(target.canonicalize()?))
        {
            return Err(io::Error::other("overlapping backup paths"));
        }
        let staged = log.tmp.path().join("copy");
        duplicate(source, &staged)?;
        if fingerprint(&staged)? != expected || fingerprint(source)? != expected {
            return Err(io::Error::other("changed during backup"));
        }
        match disk::info(target)? {
            Some(stat) if stat.is_dir() => log.stash(target)?,
            Some(_) => return Err(io::Error::other("unsafe backup destination")),
            None => {}
        }
        log.move_to(&staged, target)?;
        Ok(Value::Null)
    })?;
    Ok(())
}

pub(super) fn backup(root: &Path, input: &Value) -> io::Result<Value> {
    let backup = Path::new(field(input, "backup")?);
    if input["job"] == "restoreBackup" {
        if disk::info(backup)?.is_none() {
            return Err(io::Error::other("no backup"));
        }
        copy_verified(backup, root)?;
    } else if disk::info(root)?.is_some() {
        copy_verified(root, backup)?;
    }
    Ok(Value::Null)
}
