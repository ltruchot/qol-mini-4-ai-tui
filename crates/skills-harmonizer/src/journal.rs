//! One project writer. Keep originals until the final lock rename succeeds.
#![expect(clippy::disallowed_methods, reason = "boundary: project write journal")]
use crate::disk;
use serde_json::Value;
use std::{
    fs,
    io::{self, Write},
    path::{Path, PathBuf},
};
use tempfile::{NamedTempFile, TempDir};

pub(super) fn path(root: &Path, rel: &str) -> io::Result<PathBuf> {
    let mut result = root.to_owned();
    for part in rel.split('/') {
        if matches!(part, "" | "." | "..")
            || part.eq_ignore_ascii_case(".git")
            || part.contains(['\\', ':'])
        {
            return Err(io::Error::other(format!("unsafe path: {rel}")));
        }
        if disk::info(&result)?.is_some_and(|s| !s.is_dir()) {
            return Err(io::Error::other(format!("unsafe parent: {rel}")));
        }
        result.push(part);
    }
    Ok(result)
}

pub(super) fn put(file: &Path, bytes: &[u8], mode: u32) -> io::Result<()> {
    let dir = file
        .parent()
        .ok_or_else(|| io::Error::other("missing parent"))?;
    let mut tmp = NamedTempFile::new_in(dir)?;
    tmp.write_all(bytes)?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        tmp.as_file()
            .set_permissions(fs::Permissions::from_mode(mode & 0o777))?;
    }
    #[cfg(windows)]
    let _ = mode;
    tmp.persist(file).map_err(|e| e.error)?;
    Ok(())
}

pub(super) fn mode(file: &Path) -> io::Result<u32> {
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        Ok(file.metadata()?.permissions().mode() & 0o777)
    }
    #[cfg(windows)]
    file.metadata().map(|_| 0o644)
}

enum Undo {
    Move(PathBuf, PathBuf),
    Remove(PathBuf),
    Empty(PathBuf),
}

pub(super) struct Journal {
    pub(super) tmp: TempDir,
    undo: Vec<Undo>,
}

impl Journal {
    pub(super) fn parents(&mut self, file: &Path) -> io::Result<()> {
        let Some(dir) = file.parent() else {
            return Ok(());
        };
        if disk::info(dir)?.is_none() {
            self.parents(dir)?;
            fs::create_dir(dir)?;
            self.undo.push(Undo::Empty(dir.into()));
        }
        Ok(())
    }

    pub(super) fn move_to(&mut self, from: &Path, to: &Path) -> io::Result<()> {
        if disk::info(to)?.is_some() {
            return Err(io::Error::other(format!("occupied: {}", to.display())));
        }
        self.parents(to)?;
        fs::rename(from, to)?;
        self.undo.push(Undo::Move(to.into(), from.into()));
        Ok(())
    }

    pub(super) fn stash(&mut self, file: &Path) -> io::Result<()> {
        let backup = self.tmp.path().join(self.undo.len().to_string());
        self.move_to(file, &backup)
    }

    pub(super) fn write(&mut self, file: &Path, bytes: &[u8], permissions: u32) -> io::Result<()> {
        let stat = disk::info(file)?;
        if stat.as_ref().is_some_and(|s| !s.is_file()) {
            return Err(io::Error::other(format!(
                "expected regular file: {}",
                file.display()
            )));
        }
        if stat.is_some() && fs::read(file)? == bytes && mode(file)? == permissions {
            return Ok(());
        }
        if stat.is_some() {
            let backup = self.tmp.path().join(self.undo.len().to_string());
            fs::copy(file, &backup)?;
            self.undo.push(Undo::Move(backup, file.into()));
        } else {
            self.parents(file)?;
            self.undo.push(Undo::Remove(file.into()));
        }
        put(file, bytes, permissions)
    }

    pub(super) fn created(&mut self, file: &Path) {
        self.undo.push(Undo::Remove(file.into()));
    }

    fn rollback(&mut self) -> io::Result<()> {
        while let Some(step) = self.undo.pop() {
            match step {
                Undo::Move(from, to) => fs::rename(from, to)?,
                Undo::Empty(dir) => fs::remove_dir(dir)?,
                Undo::Remove(file) => remove(&file)?,
            }
        }
        Ok(())
    }
}

fn remove(file: &Path) -> io::Result<()> {
    #[cfg(windows)]
    use std::os::windows::fs::FileTypeExt;
    if let Some(stat) = disk::info(file)? {
        #[cfg(windows)]
        if stat.file_type().is_symlink_dir() {
            return fs::remove_dir(file);
        }
        #[cfg(unix)]
        let _ = stat;
        fs::remove_file(file)?;
    }
    Ok(())
}

pub(super) fn field<'a>(input: &'a Value, key: &str) -> io::Result<&'a str> {
    input[key]
        .as_str()
        .ok_or_else(|| io::Error::other(format!("missing {key}")))
}

pub(super) fn json(
    log: &mut Journal,
    file: &Path,
    value: &Value,
    permissions: u32,
) -> io::Result<()> {
    let mut bytes = serde_json::to_vec_pretty(value)?;
    bytes.push(b'\n');
    log.write(file, &bytes, permissions)
}

pub(super) fn check_lock(file: &Path, expected: &Value) -> io::Result<()> {
    let current = match disk::info(file)? {
        None => serde_json::json!({"version":1,"skills":{}}),
        Some(stat) if stat.is_file() => serde_json::from_slice::<Value>(&fs::read(file)?)?,
        Some(_) => return Err(io::Error::other("unsafe lock path")),
    };
    if current != *expected {
        return Err(io::Error::other("lock changed; retry the command"));
    }
    Ok(())
}

pub(super) fn run(
    root: &Path,
    work: impl FnOnce(&mut Journal) -> io::Result<Value>,
) -> io::Result<Value> {
    fs::create_dir_all(root)?;
    let marker = root.join(".qol-mini-writing");
    let handle = fs::File::create_new(&marker)?;
    let result = execute(root, work);
    drop(handle);
    fs::remove_file(marker)?;
    result
}

fn execute(root: &Path, work: impl FnOnce(&mut Journal) -> io::Result<Value>) -> io::Result<Value> {
    let mut log = Journal {
        tmp: tempfile::Builder::new()
            .prefix(".qm-rollback-")
            .tempdir_in(root)?,
        undo: Vec::new(),
    };
    match work(&mut log) {
        Ok(value) => Ok(value),
        Err(error) => {
            if let Err(failure) = log.rollback() {
                let saved = log.tmp.keep();
                return Err(io::Error::other(format!(
                    "{error}; rollback failed: {failure}; retained {}",
                    saved.display()
                )));
            }
            Err(error)
        }
    }
}
