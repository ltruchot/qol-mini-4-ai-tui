use super::{C, Path, Value, fs, job, json, plan, put, tempdir};

#[test]
fn detection_merging_and_verification_agree() {
    let tmp = tempdir().unwrap();
    let root = tmp.path();
    let detect = || job(root, &json!({"job":"detect"}), true);
    assert_eq!(detect()["state"], "none");
    fs::write(root.join("CLAUDE.md"), "body").unwrap();
    assert_eq!(detect()["state"], "claude-only");
    fs::write(root.join("AGENTS.md"), "intro\nFollow @CLAUDE.md.\ntail\n").unwrap();
    let layout = detect();
    assert_eq!(layout["merged"]["text"], "intro\n\nbody\ntail\n");
    let moves = job(
        root,
        &json!({"job":"rules","state":"diverged","mode":"bridge","merged":layout["merged"]}),
        true,
    );
    let mut input = request(root);
    input["intents"] = moves["intents"].clone();
    job(root, &input, true);
    assert_eq!(detect()["state"], "bridge");
    job(root, &undo(root, false), true);
    assert_eq!(detect(), layout);
    let cyclic = json!({"job":"mergeRules","claude":"(@AGENTS.md)","agents":"@./CLAUDE.md"});
    assert_eq!(job(root, &cyclic, true), Value::Null);
    let invalid =
        json!({"job":"mergeRules","claude":concat!("x","@AGENTS.md"),"agents":"@CLAUDE.mdx"});
    assert_eq!(job(root, &invalid, true), Value::Null);
    assert_eq!(
        job(root, &json!({"job":"bridge","content":"@AGENTS.md"}), true),
        true
    );
}

#[test]
fn every_layout_has_a_stable_transition() {
    let tmp = tempdir().unwrap();
    for (state, mode, count) in [
        ("none", "pure", 0),
        ("pure", "bridge", 1),
        ("bridge", "pure", 1),
        ("legacy", "pure", 2),
        ("amp", "symlink", 0),
        ("claude-only", "symlink", 2),
        ("diverged", "pure", 2),
    ] {
        let input = json!({"job":"rules","state":state,"mode":mode,"replace":true,"from":"claude"});
        assert_eq!(
            job(tmp.path(), &input, true)["intents"]
                .as_array()
                .unwrap()
                .len(),
            count
        );
    }
    for state in ["broken", "diverged"] {
        assert!(
            job(
                tmp.path(),
                &json!({"job":"rules","state":state,"mode":"pure"}),
                true
            )["conflict"]
                .is_string()
        );
    }
    let layout = json!({"job":"rulesState","claude":"symlink","agents":"file","claudeTarget":"../AGENTS.md"});
    assert_eq!(job(tmp.path(), &layout, true), "broken");
}

#[test]
fn checks_compare_sources_and_outputs_without_writing() {
    let tmp = tempdir().unwrap();
    let root = tmp.path();
    let abc = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
    let input = json!({"job":"check","state":"none","rules":"pure","ops":[{"op":"share"}],"artifacts":{
        "out":{"kind":"permission","hash":abc,"sources":{"src":abc}}}});
    let status = || job(root, &input, true)[1]["status"].clone();
    assert_eq!(status(), "missing");
    fs::write(root.join("out"), "edited").unwrap();
    assert_eq!(status(), "drift");
    fs::write(root.join("out"), "abc").unwrap();
    assert_eq!(status(), "update");
    fs::write(root.join("src"), "abc").unwrap();
    assert_eq!(status(), "ok");
    let moved = json!({"job":"check","state":"none","rules":"pure","ops":[{"op":"mv"}]});
    assert_eq!(job(root, &moved, true)[0]["status"], "drift");
}

#[test]
fn refuses_occupied_or_nonregular_destinations() {
    let tmp = tempdir().unwrap();
    let root = tmp.path();
    fs::create_dir(root.join("dir")).unwrap();
    fs::write(root.join("file"), "original").unwrap();
    for op in [
        json!({"op":"mv","path":"dir","to":"file"}),
        json!({"op":"write","path":"dir"}),
        json!({"op":"edit","path":"dir"}),
        json!({"op":"symlink","path":"dir"}),
        json!({"op":"edit","path":"file/nested"}),
    ] {
        let mut input = request(root);
        input["intents"] = json!([op]);
        job(root, &input, false);
        assert_eq!(fs::read(root.join("file")).unwrap(), b"original");
    }
    fs::create_dir_all(root.join(".claude/qol-mini.lock.json")).unwrap();
    job(root, &request(root), false);
}

fn request(root: &Path) -> Value {
    json!({"job":"harmonize","lock":{"version":1,"skills":{}},"cache":root.join("backup"),
        "rules":"pure","from":"claude","intents":[],"files":[]})
}

fn undo(root: &Path, replace: bool) -> Value {
    let bytes = fs::read(root.join(".claude/qol-mini.lock.json")).unwrap();
    let lock: Value = serde_json::from_slice(&bytes).unwrap();
    let mut input =
        json!({"job":"previewUndo","cache":root.join("backup"),"lock":lock,"replace":replace});
    input["plan"] = job(root, &input, true);
    input["job"] = json!("restore");
    input
}

#[test]
fn mixed_jobs_preserve_files_and_reject_a_stale_undo() {
    let tmp = tempdir().unwrap();
    let root = tmp.path();
    put(root, C, "x", "x");
    fs::write(root.join("CLAUDE.md"), "original").unwrap();
    fs::write(root.join("existing"), "old").unwrap();
    let mut input = request(root);
    input["intents"] = json!([{"op":"mv","path":"CLAUDE.md","to":"AGENTS.md"},
        {"op":"edit","path":"TODO.md","content":"new"},plan(root)["intents"][0]]);
    input["files"] = json!([{"rel":"existing","bytes":"e30=","kind":"permission","mine":[],"sources":{}},
        {"rel":"generated","bytes":"e30=","kind":"permission","mine":[],"sources":{}}]);
    job(root, &input, true);
    let restore = undo(root, false);
    fs::write(root.join("existing"), "edited").unwrap();
    job(root, &restore, false);
    job(root, &undo(root, false), true);
    assert_eq!(fs::read(root.join("existing")).unwrap(), b"edited");
    assert!(!root.join("generated").exists());
    assert!(!root.join("TODO.md").exists());
    assert!(!root.join(C).join("x").is_symlink());
    assert_eq!(fs::read(root.join("CLAUDE.md")).unwrap(), b"original");
    job(root, &undo(root, true), true);
    assert_eq!(fs::read(root.join("existing")).unwrap(), b"old");
}

#[test]
fn rule_edits_back_up_modes_and_bytes() {
    let tmp = tempdir().unwrap();
    let root = tmp.path();
    fs::write(root.join("CLAUDE.md"), "local").unwrap();
    fs::write(root.join("AGENTS.md"), "abc").unwrap();
    let mut input = request(root);
    input["intents"] = json!([{"op":"unlink","path":"CLAUDE.md"},
        {"op":"edit","path":"AGENTS.md","before":"wrong","content":"new"}]);
    job(root, &input, false);
    assert_eq!(fs::read(root.join("CLAUDE.md")).unwrap(), b"local");
    input["intents"][1]["before"] =
        json!("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    job(root, &input, true);
    let restore = undo(root, false);
    fs::write(root.join("AGENTS.md"), "edited").unwrap();
    job(root, &restore, false);
    job(root, &undo(root, true), true);
    assert_eq!(fs::read(root.join("AGENTS.md")).unwrap(), b"abc");
    assert_eq!(fs::read(root.join("CLAUDE.md")).unwrap(), b"local");
}

#[cfg(unix)]
#[test]
fn reverse_rules_link_round_trip() {
    let tmp = tempdir().unwrap();
    let root = tmp.path();
    fs::write(root.join("CLAUDE.md"), "local").unwrap();
    std::os::unix::fs::symlink("CLAUDE.md", root.join("AGENTS.md")).unwrap();
    let mut input = request(root);
    input["intents"] = json!([{"op":"unlink","path":"AGENTS.md"},{"op":"mv","path":"CLAUDE.md","to":"AGENTS.md"},{"op":"symlink","path":"CLAUDE.md","to":"AGENTS.md"}]);
    job(root, &input, true);
    job(root, &undo(root, false), true);
    assert_eq!(
        fs::read_link(root.join("AGENTS.md")).unwrap(),
        Path::new("CLAUDE.md")
    );
}
