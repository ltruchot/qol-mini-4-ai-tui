use super::{Value, job, json, tempdir};
use base64::{Engine as _, engine::general_purpose::STANDARD};

pub(super) fn entry(bytes: &[u8]) -> Value {
    json!({"bytes":STANDARD.encode(bytes),"mode":420})
}

#[test]
fn rendering_is_single_pass_and_binary_safe() {
    let tmp = tempdir().unwrap();
    let root = tmp.path();
    let input = json!({"job":"render","answers":{"A":"{{B}}","B":"done","C":"no"},"declared":["A","B"],
        "files":{"qol-mini.yaml":entry(b"version: 1"),"a":entry(b"{{A}} {{B}} {{C}} {{bad}}"),
        "b":entry(b"\0{{A}}"),"c":entry(b"\xff{{A}}"),"d":entry(b"literal")}});
    let rendered = job(root, &input, true);
    assert_eq!(
        rendered,
        json!([{"rel":"a","bytes":STANDARD.encode(b"{{B}} done {{C}} {{bad}}")},{"rel":"b"},{"rel":"c"},{"rel":"d"}])
    );
    let tokens = json!({"job":"tokens","text":"{{A}}{{a}}{{A}}{{B_1}}{{1}}{{X!}} {{"});
    assert_eq!(job(root, &tokens, true), json!(["A", "B_1"]));
    assert_eq!(
        job(root, &json!({"job":"text","text":"{{A}}"}), true),
        "{{A}}"
    );
    job(
        root,
        &json!({"job":"render","files":{"x":{"bytes":"?"}}}),
        false,
    );
}

#[test]
fn updates_classify_and_merge_in_stable_order() {
    let tmp = tempdir().unwrap();
    let root = tmp.path();
    let base = entry(b"a\nb\nc\n");
    let disk = entry(b"ours\nb\nc\n");
    let target = entry(b"a\nb\ntheirs\n");
    let mut input = json!({"job":"update","base":{"merge":base,"gone":base},
        "disk":{"merge":disk,"binary":entry(b"\0"),"extra":base,"removed":disk,"skip":disk},
        "theirs":{"merge":target,"binary":base,"new":base,"skip":target},
        "lockFiles":{"removed":"other"},"skip":["skip"]});
    let result = job(root, &input, true);
    assert_eq!(result[0]["reason"], "binary drift");
    assert_eq!(result[1]["reason"], "not managed");
    assert_eq!(result[2]["kind"], "keep");
    assert_eq!(result[3]["entry"], entry(b"ours\nb\ntheirs\n"));
    assert_eq!(result[4]["kind"], "write");
    assert_eq!(result[5]["reason"], "local edits");
    assert_eq!(result[6]["reason"], "skipIfExists");
    input["mode"] = json!("theirs");
    assert_eq!(job(root, &input, true)[0]["kind"], "write");
    input["mode"] = json!("rej");
    input["theirs"]["merge"] = entry(b"x\n");
    assert_eq!(job(root, &input, true)[3]["rej"], STANDARD.encode(b"x\n"));
}

#[test]
fn merge_policy_and_lock_comparisons() {
    let tmp = tempdir().unwrap();
    for (mode, expected) in [
        ("ours", "x"),
        ("theirs", "y"),
        ("inline", "<<<<<<< local"),
        ("rej", "x"),
    ] {
        let input = json!({"job":"merge","mode":mode,"base":"a\n","ours":"x\n","theirs":"y\n"});
        let result = job(tmp.path(), &input, true);
        assert!(result["text"].as_str().unwrap().starts_with(expected));
        assert_eq!(result["conflict"], matches!(mode, "inline" | "rej"));
    }
    let same = json!({"job":"classify","lock":"h","disk":"h","theirs":"t"});
    assert_eq!(job(tmp.path(), &same, true), "same");
}
