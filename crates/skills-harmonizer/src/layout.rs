//! Pure layout transitions. Paths come only from validated directory names.
use std::io;
use std::path::{Path, PathBuf};

pub(super) const ALIAS: &str = ".claude/skills";
pub(super) const SOURCE: &str = ".agents/skills";

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub(super) enum Entry {
    Absent,
    Directory,
    Link,
    Occupied,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub(super) enum Change {
    Link,
    Move,
    Reverse,
    Compare,
}

impl Change {
    pub(super) const fn origin(self) -> &'static str {
        match self {
            Self::Link => "agents",
            Self::Move => "claude",
            Self::Reverse => "reverse",
            Self::Compare => "both",
        }
    }
}

pub(super) const fn transition(
    source: Entry,
    alias: Entry,
) -> Result<Option<Change>, &'static str> {
    use Entry::{Absent, Directory, Link, Occupied};
    match (source, alias) {
        (Directory, Link) | (Absent, Absent) => Ok(None),
        (Directory, Absent) => Ok(Some(Change::Link)),
        (Absent, Directory) => Ok(Some(Change::Move)),
        (Link, Directory) => Ok(Some(Change::Reverse)),
        (Directory, Directory) => Ok(Some(Change::Compare)),
        (Link | Occupied, _) | (_, Link | Occupied) => Err("unsafe, broken or occupied skill path"),
    }
}

pub(super) fn valid(name: &str) -> bool {
    (1..=64).contains(&name.len())
        && name.split('-').all(|word| {
            !word.is_empty()
                && word
                    .bytes()
                    .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit())
        })
}

#[derive(Debug)]
pub(super) struct Pair {
    pub(super) name: String,
    pub(super) source: PathBuf,
    pub(super) alias: PathBuf,
}

impl Pair {
    pub(super) fn new(root: &Path, name: &str) -> io::Result<Self> {
        if !valid(name) {
            return Err(io::Error::other(format!("invalid skill name: {name}")));
        }
        Ok(Self {
            name: name.into(),
            source: root.join(SOURCE).join(name),
            alias: root.join(ALIAS).join(name),
        })
    }

    pub(super) fn target(&self, root: &str) -> String {
        format!("../../{root}/{}", self.name)
    }
}

#[cfg(test)]
#[cfg_attr(coverage_nightly, coverage(off))]
mod tests {
    use super::*;
    use proptest::prelude::*;

    proptest! {
        #[test]
        fn valid_names_never_escape(name in "[a-z0-9]+(-[a-z0-9]+){0,3}") {
            let root = Path::new("project");
            let pair = Pair::new(root,&name);
            prop_assert_eq!(pair.is_ok(),name.len()<=64);
            if let Ok(p) = pair {
                prop_assert_eq!(p.alias, root.join(ALIAS).join(&name));
                prop_assert_eq!(p.source, root.join(SOURCE).join(&name));
            }
        }
    }

    #[test]
    fn occupied_paths_never_produce_a_move() {
        for kind in [
            Entry::Absent,
            Entry::Directory,
            Entry::Link,
            Entry::Occupied,
        ] {
            assert!(transition(kind, Entry::Occupied).is_err());
            assert!(transition(Entry::Occupied, kind).is_err());
        }
        for invalid in ["", "a--b", "A", "../x", "x/y", "-x", "x-", "x\\y"] {
            assert!(!valid(invalid));
        }
    }
}
