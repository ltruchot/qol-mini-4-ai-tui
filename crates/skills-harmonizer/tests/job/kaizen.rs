use super::{A, content::entry, job, json, tempdir};

#[test]
fn command_and_skill_roll_back_together() {
    let tmp = tempdir().unwrap();
    let root = tmp.path();
    let command = root.join(".opencode/commands/kaizen.md");
    let skill = root.join(A).join("kaizen");
    let local = json!({"version":1,"secrets":{}});
    let mut input = json!({"job":"save","name":"kaizen","lock":{"version":1,"skills":{}},
        "local":local,"previous":null,"entry":{"path":".claude/skills/kaizen","sourceType":"local"},
        "files":{"SKILL.md":entry(b"first")}});
    job(root, &input, false);
    assert!(!command.exists() && !skill.exists());
    input["previous"] = local;
    input["lock"] = job(root, &input, true)["lock"].clone();
    assert_eq!(
        input.pointer("/lock/skills/kaizen/kaizenCommand"),
        Some(&json!(true))
    );
    assert_eq!(job(root, &json!({"job":"kaizenCommand"}), true), "matching");
    input["job"] = json!("delete");
    input["previous"] = json!(null);
    job(root, &input, false);
    assert!(command.is_file() && skill.is_dir());
    input["previous"] = input["local"].clone();
    job(root, &input, true);
    assert!(!command.exists() && !skill.exists());
}
