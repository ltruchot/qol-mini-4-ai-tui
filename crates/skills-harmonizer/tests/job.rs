#![cfg(test)]
//! Launch the actual job against isolated project trees, including malformed requests.
#![expect(
    clippy::disallowed_methods,
    reason = "boundary: integration fixture and native binary"
)]

use serde_json::{Value, json};
use std::{
    fs,
    io::Write,
    path::Path,
    process::{Command, Stdio},
};
use tempfile::tempdir;

#[path = "job/content.rs"]
mod content;
#[path = "job/gsd.rs"]
mod gsd;
#[path = "job/harmony.rs"]
mod harmony;
#[path = "job/kaizen.rs"]
mod kaizen;
#[path = "job/managed.rs"]
mod managed;
#[path = "job/portability.rs"]
mod portability;

const A: &str = ".agents/skills";
const C: &str = ".claude/skills";

#[test]
fn incomplete_layouts_do_not_overwrite_unrelated_entries() {
    let tmp = tempdir().unwrap();
    let root = tmp.path();
    fs::create_dir_all(root.join(A).join("empty")).unwrap();
    fs::create_dir_all(root.join(C).join("occupied")).unwrap();
    put(root, A, "occupied", "skill");
    fs::write(root.join(A).join("file"), "file").unwrap();
    fs::write(root.join(C).join("other"), "file").unwrap();
    let result = plan(root);
    assert_eq!(result["conflicts"].as_array().unwrap().len(), 3);
    assert_eq!(result["intents"], json!([]));
    let absent = json!({"path":".claude/skills/x","to":".agents/skills/x","from":"agents"});
    assert_eq!(
        job(root, &json!({"job":"verify","ops":[absent]}), true),
        false
    );
    job(root, &json!({"job":"undo","ops":[absent]}), true);
    job(
        root,
        &json!({"job":"undo","ops":[{"path":".claude/skills/x","to":".agents/skills/x","from":"bad"}]}),
        false,
    );
    put(root, C, "private", "x");
    put(root, A, "private", "x");
    let private = job(
        root,
        &json!({"job":"plan","secrets":{"private":["TOKEN"]}}),
        true,
    );
    assert_eq!(private["conflicts"].as_array().unwrap().len(), 4);
}

#[test]
fn new_git_exclusion_invalidates_a_pending_move() {
    let tmp = tempdir().unwrap();
    let root = tmp.path();
    assert!(
        Command::new("git")
            .current_dir(root)
            .args(["init", "-q"])
            .status()
            .unwrap()
            .success()
    );
    put(root, C, "local", "x");
    let before = plan(root);
    fs::write(root.join(".gitignore"), "**/assets/bytes\n").unwrap();
    job(root, &json!({"job":"apply","ops":before["intents"]}), false);
    assert!(!root.join(A).exists());
    fs::write(root.join(".git/config"), "[invalid").unwrap();
    job(root, &json!({"job":"plan"}), false);
}

fn job(root: &Path, request: &Value, success: bool) -> Value {
    let mut child = Command::new(env!("CARGO_BIN_EXE_skills-harmonizer"))
        .arg(root)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .spawn()
        .unwrap();
    child
        .stdin
        .take()
        .unwrap()
        .write_all(request.to_string().as_bytes())
        .unwrap();
    let output = child.wait_with_output().unwrap();
    let result: Value = serde_json::from_slice(&output.stdout).unwrap();
    assert_eq!(output.status.success(), success, "{request}: {result}");
    result
}

fn put(root: &Path, dir: &str, name: &str, text: &str) {
    let path = root.join(dir).join(name);
    fs::create_dir_all(path.join("assets/empty")).unwrap();
    fs::write(path.join("SKILL.md"), text).unwrap();
    fs::write(path.join("assets/bytes"), [0, 255, 42]).unwrap();
}

fn plan(root: &Path) -> Value {
    job(root, &json!({"job":"plan"}), true)
}

#[test]
fn tooling_conflicts_block_stale_plans_and_reappear_after_migration() {
    let tmp = tempdir().unwrap();
    let root = tmp.path();
    put(root, C, "demo", "local");
    let request = json!({"job":"apply","ops":plan(root)["intents"]});
    let make = root.join("Makefile");
    fs::write(&make, "# .claude/skills\nlint: ; lint .claude/skills\n").unwrap();
    fs::create_dir(root.join("scripts")).unwrap();
    fs::write(root.join("scripts/check"), r"lint .claude\skills\demo").unwrap();
    let blocked = plan(root);
    assert_eq!(blocked, plan(root));
    let conflicts = blocked["conflicts"].as_array().unwrap();
    assert_eq!(conflicts.len(), 2);
    assert!(conflicts[0].as_str().unwrap().starts_with("Makefile:2:"));
    job(root, &request, false);
    assert!(!root.join(A).exists());
    fs::write(
        &make,
        "lint: ; lint .agents/skills ~/.claude/skills $HOME/.claude/skills",
    )
    .unwrap();
    fs::write(root.join("scripts/check"), "lint .claude/skills-extra").unwrap();
    fs::write(
        root.join(".prettierignore"),
        ".claude/skills/demo/**\n.agents/skills/demo/**",
    )
    .unwrap();
    assert_eq!(plan(root)["conflicts"], json!([]));
    job(root, &request, true);
    fs::write(&make, "lint .claude/skills .agents/skills/demo").unwrap();
    assert_eq!(plan(root)["conflicts"].as_array().unwrap().len(), 1);
}

#[test]
fn sorted_plan_is_idempotent_and_reversible() {
    let tmp = tempdir().unwrap();
    let root = tmp.path();
    for (dir, id) in [(A, "z"), (C, "b"), (A, "a"), (C, "a")] {
        put(root, dir, id, "x");
    }
    let first = plan(root);
    assert_eq!(first, plan(root));
    assert_eq!(first["intents"][0]["from"], "both");
    assert_eq!(first["intents"][1]["from"], "claude");
    assert_eq!(first["intents"][2]["from"], "agents");
    job(root, &json!({"job":"probe"}), true);
    let ops = job(root, &json!({"job":"apply","ops":first["intents"]}), true);
    assert_eq!(plan(root)["intents"], json!([]));
    assert_eq!(
        job(root, &json!({"job":"list"}), true),
        json!(["a", "b", "z"])
    );
    for name in ["a", "b", "z"] {
        assert_eq!(
            fs::read_link(root.join(C).join(name)).unwrap(),
            Path::new(&format!("../../{A}/{name}"))
        );
    }
    let undo = json!({"job":"undo","ops":ops});
    job(root, &json!({"job":"verify","ops":ops}), true);
    put(root, A, "a", "edited");
    job(root, &undo, false);
    assert!(root.join(C).join("a").is_symlink());
    put(root, A, "a", "x");
    job(root, &undo, true);
    assert_eq!(first, plan(root));
    assert!(root.join(C).join("a/assets/empty").is_dir());
}

#[test]
fn private_skills_and_edited_duplicates_are_never_silently_removed() {
    let tmp = tempdir().unwrap();
    let root = tmp.path();
    put(root, C, "local", "x");
    put(root, A, "dup", "x");
    put(root, C, "dup", "x");
    put(root, ".vibe/skills", "other", "x");
    let result = job(
        root,
        &json!({"job":"plan","secrets":{"local":["TOKEN"]},"editing":[".agents/skills/dup/SKILL.md"]}),
        true,
    );
    assert_eq!(result["intents"], json!([]));
    assert_eq!(result["notes"].as_array().unwrap().len(), 2);
    assert_eq!(result["conflicts"].as_array().unwrap().len(), 1);
    fs::write(root.join(C).join("dup/assets/bytes"), "different").unwrap();
    assert!(
        plan(root)["conflicts"][0]
            .as_str()
            .unwrap()
            .contains("different skill trees")
    );
    job(root, &json!({"job":"lookup","name":"dup"}), false);
}

#[test]
fn git_exclusions_and_symlink_policy_are_observed() {
    let tmp = tempdir().unwrap();
    let root = tmp.path();
    let git = |args: &[&str]| {
        assert!(
            Command::new("git")
                .current_dir(root)
                .args(args)
                .status()
                .unwrap()
                .success()
        );
    };
    git(&["init", "-q"]);
    git(&["config", "core.symlinks", "false"]);
    put(root, C, "local", "x");
    fs::write(root.join(".gitignore"), "**/assets/bytes\n").unwrap();
    assert_eq!(plan(root)["intents"], json!([]));
    job(root, &json!({"job":"probe"}), false);
    assert!(!root.join(A).exists());
}

#[test]
fn lookup_reports_the_physical_path_and_missing_link() {
    let tmp = tempdir().unwrap();
    let root = tmp.path();
    let lookup = json!({"job":"lookup","name":"x"});
    assert_eq!(
        job(root, &lookup, true)["dir"],
        json!(root.join(C).join("x"))
    );
    put(root, A, "x", "x");
    assert_eq!(job(root, &lookup, true)["missing"], true);
    assert_eq!(
        job(root, &lookup, true)["dir"],
        json!(root.join(A).join("x"))
    );
}

#[test]
fn rejects_traversal_bad_roots_and_forged_or_stale_operations() {
    let tmp = tempdir().unwrap();
    let root = tmp.path();
    put(root, C, "x", "x");
    let op = plan(root)["intents"][0].clone();
    for request in [
        json!({}),
        json!({"job":"bad","name":"x"}),
        json!({"job":"lookup","name":"../escape"}),
        json!({"job":"apply"}),
        json!({"job":"apply","ops":[{}]}),
        json!({"job":"apply","ops":[op,op]}),
        json!({"job":"undo","ops":[{"path":".claude/skills/x","to":"../x","from":"agents"}]}),
        json!({"job":"verify","ops":[op]}),
    ] {
        job(root, &request, false);
    }
    put(root, A, "x", "x");
    job(root, &json!({"job":"apply","ops":[op]}), false);
    fs::remove_dir_all(root.join(".agents")).unwrap();
    fs::write(root.join(".agents"), "blocked").unwrap();
    job(root, &json!({"job":"plan"}), false);
}

#[cfg(unix)]
#[test]
fn reverse_links_and_adaptation_follow_only_the_validated_pair() {
    use std::os::unix::fs::symlink;
    let tmp = tempdir().unwrap();
    let root = tmp.path();
    put(root, C, "x", "x");
    let file = ".claude/skills/x/SKILL.md";
    let edit = json!({"job":"edit","requested":file});
    assert_eq!(job(root, &edit, true), file);
    job(
        root,
        &json!({"job":"edit","requested":file,"managed":["x"]}),
        false,
    );
    assert_eq!(
        job(root, &json!({"job":"edit","requested":"README.md"}), true),
        "README.md"
    );
    fs::create_dir_all(root.join(A)).unwrap();
    symlink("../../.claude/skills/x", root.join(A).join("x")).unwrap();
    let first = plan(root);
    let ops = job(root, &json!({"job":"apply","ops":first["intents"]}), true);
    assert_eq!(job(root, &edit, true), ".agents/skills/x/SKILL.md");
    job(root, &json!({"job":"undo","ops":ops}), true);
    assert_eq!(plan(root), first);
    symlink("missing", root.join(C).join("x/link")).unwrap();
    assert_ne!(plan(root)["conflicts"], json!([]));
    symlink("../other", root.join(C).join("y")).unwrap();
    job(root, &json!({"job":"lookup","name":"y"}), false);
}

proptest::proptest! {
    #![proptest_config(proptest::test_runner::Config::with_cases(16))]
    #[test]
    fn creation_order_does_not_affect_round_trip(layout in proptest::collection::vec(1_u8..4,1..8)) {
        let left=tempdir().unwrap();
        let right=tempdir().unwrap();
        for (index,bits) in layout.iter().enumerate() {
            for (dir,mask) in [(A,1),(C,2)] {
                if bits & mask != 0 {put(left.path(),dir,&format!("s{index}"),"x");}
            }
        }
        for (index,bits) in layout.iter().enumerate().rev() {
            for (dir,mask) in [(C,2),(A,1)] {
                if bits & mask != 0 {put(right.path(),dir,&format!("s{index}"),"x");}
            }
        }
        let root=left.path();
        let before=plan(root);
        assert_eq!(before,plan(right.path()));
        let ops=job(root,&json!({"job":"apply","ops":before["intents"]}),true);
        assert_eq!(plan(root)["intents"],json!([]));
        job(root,&json!({"job":"undo","ops":ops}),true);
        assert_eq!(plan(root),before);
    }
}
