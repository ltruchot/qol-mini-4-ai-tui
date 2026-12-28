use super::{A, C, Value, content::entry, fs, job, json, tempdir};

fn request() -> Value {
    let local = json!({"version":1,"secrets":{}});
    json!({"job":"save","name":"x","lock":{"version":1,"skills":{}},
        "local":local,"previous":local,"entry":{"path":".claude/skills/x","secrets":[]},
        "files":{"SKILL.md":entry(b"first"),"old":entry(b"remove")}})
}

#[test]
fn backup_failure_preserves_the_skill_and_lock() {
    let tmp = tempdir().unwrap();
    let root = tmp.path();
    let mut input = request();
    input["lock"] = job(root, &input, true)["lock"].clone();
    input["job"] = json!("delete");
    let dir = root.join(A).join("x");
    let cache = root.join("cache");
    fs::create_dir(&cache).unwrap();
    input["backup"] = json!(cache.join("x"));
    fs::write(cache.join("x"), "occupied").unwrap();
    job(root, &input, false);
    assert!(root.join(C).join("x").is_symlink());
    assert_eq!(fs::read(dir.join("SKILL.md")).unwrap(), b"first");
    fs::remove_file(cache.join("x")).unwrap();
    let snapshot = json!({"job":"snapshot","backup":cache.join("x")});
    job(&dir, &snapshot, true);
    job(
        &dir,
        &json!({"job":"snapshot","backup":dir.join("nested")}),
        false,
    );
    fs::write(dir.join("SKILL.md"), "second").unwrap();
    job(root, &input, true);
    assert_eq!(fs::read(cache.join("x/SKILL.md")).unwrap(), b"second");
    job(
        &dir,
        &json!({"job":"restoreBackup","backup":cache.join("x")}),
        true,
    );
    assert_eq!(fs::read(dir.join("SKILL.md")).unwrap(), b"second");
    job(
        &dir,
        &json!({"job":"restoreBackup","backup":cache.join("absent")}),
        false,
    );
}

#[test]
fn guarded_update_rejects_changes_after_preview() {
    let tmp = tempdir().unwrap();
    let root = tmp.path();
    let mut input = request();
    input["lock"] = job(root, &input, true)["lock"].clone();
    job(root, &input, false);
    input["disk"] = input["files"].clone();
    input["entry"]["secrets"] = json!(["TOKEN"]);
    job(root, &input, false);
    input["entry"]["secrets"] = json!([]);
    input["entry"]["path"] = json!("../x");
    job(root, &input, false);
    input["entry"]["path"] = json!(".claude/skills/x");
    let dir = root.join(A).join("x");
    fs::create_dir(dir.join("notes")).unwrap();
    fs::write(dir.join("notes/local"), "private").unwrap();
    job(root, &input, false);
    assert_eq!(fs::read(dir.join("notes/local")).unwrap(), b"private");
    fs::remove_file(dir.join("notes/local")).unwrap();
    input["disk"]["old"]["mode"] = json!(493);
    job(root, &input, false);
    input["disk"]["old"]["mode"] = json!(420);
    input["files"] = Value::Null;
    input["actions"] = json!([{"rel":"old","kind":"write","entry":entry(b"new")}]);
    job(root, &input, true);
    assert_eq!(fs::read(dir.join("old")).unwrap(), b"new");
}

#[test]
fn delete_only_forgets_the_matching_share() {
    let tmp = tempdir().unwrap();
    let root = tmp.path();
    let mut input = request();
    input["job"] = json!("delete");
    input["lock"]["skills"] = json!({"x":{}});
    input["lock"]["harmonize"] = json!({"ops":[{"op":"share","path":".claude/skills/x"},{"op":"share","path":".claude/skills/y"},{"op":"edit","path":"README.md"}]});
    fs::create_dir(root.join(".claude")).unwrap();
    fs::write(
        root.join(".claude/qol-mini.lock.json"),
        input["lock"].to_string(),
    )
    .unwrap();
    fs::write(root.join(".claude/.gitignore"), "skills/x/\n").unwrap();
    let result = job(root, &input, true);
    assert_eq!(result["harmonize"]["ops"].as_array().unwrap().len(), 2);
}

#[test]
fn publish_update_and_remove_are_lock_coupled() {
    let tmp = tempdir().unwrap();
    let root = tmp.path();
    let mut input = request();
    let saved = job(root, &input, true);
    assert!(root.join(C).join("x").is_symlink());
    job(root, &input, false);
    input["lock"] = saved["lock"].clone();
    input["disk"] = input["files"].clone();
    input["files"] = Value::Null;
    input["actions"] = json!([{"rel":"old","kind":"delete"},{"rel":"SKILL.md","kind":"conflict","entry":entry(b"new"),"rej":entry(b"reject")["bytes"]},{"rel":"kept","kind":"keep"}]);
    let skill = root.join(A).join("x");
    fs::write(skill.join("SKILL.md"), "concurrent").unwrap();
    job(root, &input, false);
    assert_eq!(fs::read(skill.join("SKILL.md")).unwrap(), b"concurrent");
    fs::write(skill.join("SKILL.md"), "first").unwrap();
    let result = job(root, &input, true);
    assert_eq!(result["conflicts"], json!(["SKILL.md"]));
    assert_eq!(fs::read(skill.join("SKILL.md.qm-rej")).unwrap(), b"reject");
    assert!(!skill.join("old").exists());
    input["job"] = json!("delete");
    assert_eq!(job(root, &input, true)["skills"], json!({}));
    assert!(!skill.exists());
    assert!(!root.join(C).join("x").is_symlink());
}

#[test]
fn private_renders_and_refusal_of_global_layout() {
    let tmp = tempdir().unwrap();
    let root = tmp.path();
    let mut input = request();
    input["entry"]["secrets"] = json!(["TOKEN"]);
    input["local"]["secrets"] = json!({"x":{"TOKEN":"private"}});
    let saved = job(root, &input, true);
    assert!(root.join(C).join("x/SKILL.md").is_file());
    assert!(!root.join(A).exists());
    let ignore = root.join(".claude/.gitignore");
    assert!(fs::read_to_string(&ignore).unwrap().contains("skills/x/"));
    input["lock"] = saved["lock"].clone();
    input["disk"] = input["files"].clone();
    input["previous"] = input["local"].clone();
    job(root, &input, true);
    input["job"] = json!("delete");
    input["local"]["secrets"] = json!({});
    job(root, &input, true);
    assert!(!fs::read_to_string(ignore).unwrap().contains("skills/x/"));
    let mut global = request();
    global["global"] = json!(true);
    job(root, &global, false);
    assert!(!root.join("skills").exists());
}

#[test]
fn malformed_trees_and_concurrent_local_changes_roll_back() {
    let tmp = tempdir().unwrap();
    let root = tmp.path();
    for bad in [
        "../escape",
        "a\\b",
        "x:y",
        ".git/config",
        "/absolute",
        "./file",
        "not-a-skill",
    ] {
        let mut input = request();
        input["files"] = json!({(bad):entry(b"bad")});
        job(root, &input, false);
        assert!(!root.join(".claude").exists());
    }
    let mut input = request();
    input["previous"] = Value::Null;
    job(root, &input, false);
    assert!(!root.join(".agents").exists());
    assert!(!root.join(".claude").exists());
    let mut invalid = request();
    invalid["files"]["SKILL.md"]["mode"] = json!(7777);
    job(root, &invalid, false);
    invalid["job"] = json!("delete");
    job(root, &invalid, false);
}
