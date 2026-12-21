use super::{Command, fs, job, json, tempdir};

#[test]
fn clone_warnings_cover_shared_sources_and_keep_local_values_private() {
    let tmp = tempdir().unwrap();
    let root = tmp.path();
    let run = |args: &[&str]| {
        assert!(
            Command::new("git")
                .current_dir(root)
                .args(args)
                .status()
                .unwrap()
                .success()
        );
    };
    run(&["init", "-q"]);
    setup(root);
    check(root);
    run(&["add", "--", "mise.toml"]);
    assert!(
        job(root, &json!({"job":"portability"}), true)
            .to_string()
            .contains("mise.toml: uncommitted")
    );
}

fn setup(root: &std::path::Path) {
    for dir in [
        ".claude/skills",
        ".agents/skills/demo",
        ".opencode",
        ".claude/commands",
    ] {
        fs::create_dir_all(root.join(dir)).unwrap();
    }
    fs::write(root.join(".gitignore"), ".opencode/opencode.json\n").unwrap();
    for file in [
        ".agents/skills/demo/SKILL.md",
        ".claude/commands/run.md",
        "mise.toml",
        ".claude/settings.local.json",
    ] {
        fs::write(root.join(file), "").unwrap();
    }
    fs::write(
        root.join(".opencode/opencode.json"),
        r#"{"path":"C:\\Users\\example\\private"}"#,
    )
    .unwrap();
}

fn check(root: &std::path::Path) {
    let request = json!({"job":"portability",
        "ops":[{"op":"edit"},{"op":"share","path":".claude/skills/demo"}],
        "artifacts":{".opencode/commands/run.md":{"sources":{".claude/commands/run.md":"x"}}}
    });
    let report = job(root, &request, true).to_string();
    for item in [
        "ignored by Git",
        "machine-specific",
        ".agents/skills/demo: untracked",
        "mise.toml: untracked",
        ".claude/commands/run.md",
    ] {
        assert!(report.contains(item), "{report}");
    }
    assert!(!report.contains("private") && !report.contains("settings.local"));
}

#[cfg(unix)]
#[test]
fn a_relative_link_must_resolve_inside_the_checkout() {
    use std::os::unix::fs::symlink;
    let tmp = tempdir().unwrap();
    let root = tmp.path();
    fs::write(root.join("AGENTS.md"), "rules").unwrap();
    let link = root.join("CLAUDE.md");
    let request = json!({"job":"portability"});
    symlink("AGENTS.md", &link).unwrap();
    assert!(
        !job(root, &request, true)
            .to_string()
            .contains("external link")
    );
    fs::remove_file(&link).unwrap();
    symlink("missing", &link).unwrap();
    assert!(
        job(root, &request, true)
            .to_string()
            .contains("external link")
    );
}
