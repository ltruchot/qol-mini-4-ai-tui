use super::{fs, job, json, tempdir};

#[test]
fn installer_names_are_reserved_across_runtimes() {
    let tmp = tempdir().unwrap();
    let root = tmp.path();
    let request = json!({"job":"gsd"});
    let empty = json!({"names":[],"warnings":[]});
    assert_eq!(job(root, &request, true), empty);
    for side in [".claude", ".opencode"] {
        let dir = root.join(side);
        fs::create_dir(&dir).unwrap();
        let file = dir.join("gsd-file-manifest.json");
        for invalid in ["{", "{}"] {
            fs::write(&file, invalid).unwrap();
            job(root, &request, false);
        }
        let data = json!({"version":"1","files":{
            "agent\\a.md":"hash","commands/b.md":"hash","agents/a.txt":"",
            "gsd-core/VERSION":"","README.md":""
        }});
        fs::write(file, data.to_string()).unwrap();
        let result = job(root, &request, true);
        assert_eq!(result["names"], json!(["agents/a.md", "commands/b.md"]));
        assert_eq!(result["warnings"] == json!([]), side == ".opencode");
    }
}
