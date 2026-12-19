//! Check literal project skill paths in build inputs before moving any tree.
#![expect(
    clippy::disallowed_methods,
    reason = "boundary: bounded reads of project tooling"
)]
use crate::{
    disk,
    layout::{ALIAS, SOURCE},
    tree,
};
use std::{
    fs,
    io::{self, Read},
    path::Path,
};

const LIMIT: u64 = 2 * 1024 * 1024;
const DIRS: &[&str] = &[
    ".github/workflows",
    ".claude/hooks",
    ".husky",
    ".vite-hooks",
    "scripts",
    "gates",
];

fn config(name: &str) -> bool {
    matches!(
        name,
        "package.json"
            | "Makefile"
            | "GNUmakefile"
            | "makefile"
            | "Justfile"
            | "justfile"
            | ".prettierignore"
            | ".eslintignore"
            | ".stylelintignore"
            | ".markdownlintignore"
            | "biome.json"
            | "biome.jsonc"
            | "dprint.json"
            | "dprint.jsonc"
            | "pnpm-workspace.yaml"
    ) || [
        "eslint.config.",
        "prettier.config.",
        "stylelint.config.",
        "vite.config.",
        "lefthook.",
        ".lefthook.",
        ".prettierrc",
        ".eslintrc",
        ".stylelintrc",
        ".oxlint",
        ".oxfmt",
        ".markdownlint",
        "lint-staged.config.",
        ".lintstagedrc",
        "Taskfile.",
    ]
    .iter()
    .any(|prefix| name.starts_with(prefix))
}

fn active(line: &str) -> bool {
    let s = line.trim_start();
    !s.starts_with(['#', ';'])
        && !s.starts_with("//")
        && !s.starts_with("/*")
        && !s.starts_with("* ")
}

fn stale(line: &str, text: &str) -> bool {
    line.match_indices(ALIAS).any(|(pos, _)| {
        let (prefix, tail) = line.split_at(pos);
        if prefix.ends_with("~/") || prefix.ends_with("$HOME/") {
            return false;
        }
        let suffix = tail.strip_prefix(ALIAS).unwrap_or_default();
        let token = suffix.split(delimiter).next().unwrap_or_default();
        if !token.is_empty() && !token.starts_with('/') {
            return false;
        }
        let target = format!("{SOURCE}{token}");
        let scope = if token.ends_with("/**") { text } else { line };
        !scope.match_indices(&target).any(|(start, _)| {
            scope
                .get(start.saturating_add(target.len())..)
                .and_then(|s| s.chars().next())
                .is_none_or(delimiter)
        })
    })
}

fn delimiter(c: char) -> bool {
    c.is_whitespace() || "\"'`,;)}]".contains(c)
}

fn inspect(root: &Path, rel: &str, conflicts: &mut Vec<String>) -> io::Result<()> {
    let file = root.join(rel);
    let meta = file.symlink_metadata()?;
    if !meta.is_file() {
        return Ok(());
    }
    let mut bytes = Vec::new();
    fs::File::open(file)?
        .take(LIMIT + 1)
        .read_to_end(&mut bytes)?;
    if u64::try_from(bytes.len()).unwrap_or(u64::MAX) > LIMIT {
        return Err(io::Error::other(format!("{rel}: tooling file too large")));
    }
    let raw = String::from_utf8_lossy(&bytes)
        .replace("\\\\", "/")
        .replace('\\', "/");
    if !raw.contains(ALIAS) {
        return Ok(());
    }
    let text = raw
        .lines()
        .filter(|l| active(l))
        .collect::<Vec<_>>()
        .join("\n");
    for (index, line) in raw.lines().enumerate() {
        if active(line) && stale(line, &text) {
            conflicts.push(format!("{rel}:{}: review {ALIAS} path; target {SOURCE} for project tools and exclude only managed skills from formatters",index.saturating_add(1)));
        }
    }
    Ok(())
}

pub(super) fn scan(root: &Path) -> io::Result<Vec<String>> {
    let mut conflicts = Vec::new();
    for name in tree::children(root)?.into_iter().filter(|s| config(s)) {
        inspect(root, &name, &mut conflicts)?;
    }
    for dir in DIRS {
        let path = root.join(dir);
        if !disk::info(&path)?.is_some_and(|s| s.is_dir())
            || path.canonicalize()? != root.canonicalize()?.join(dir)
        {
            continue;
        }
        for name in tree::children(&path)? {
            inspect(root, &format!("{dir}/{name}"), &mut conflicts)?;
        }
    }
    Ok(conflicts)
}
