#![cfg(test)]
#![cfg(unix)]
//! Exercise the native protocol against a private PATH and synthetic user records.
#![expect(
    clippy::disallowed_methods,
    reason = "boundary: isolated process fixtures"
)]
use serde_json::{Value, json};
use std::{
    fs,
    io::Write,
    os::unix::fs::PermissionsExt,
    path::Path,
    process::{Command, Stdio},
};
use tempfile::tempdir;

fn audit(root: &Path, probe: bool, exit: i32) -> Value {
    request(root, &json!({"job":"lsp","user":true,"probe":probe}), exit)
}

fn request(root: &Path, payload: &Value, exit: i32) -> Value {
    let mut child = Command::new(env!("CARGO_BIN_EXE_skills-harmonizer"))
        .arg(root)
        .env("CLAUDE_CONFIG_DIR", root)
        .env("XDG_CONFIG_HOME", root)
        .env("PATH", root)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .spawn()
        .unwrap();
    writeln!(child.stdin.take().unwrap(), "{payload}").unwrap();
    let out = child.wait_with_output().unwrap();
    assert_eq!(out.status.code(), Some(exit));
    serde_json::from_slice(&out.stdout).unwrap()
}

#[test]
fn selected_servers_use_only_matching_project_registrations() {
    let tmp = tempdir().unwrap();
    let root = tmp.path().canonicalize().unwrap();
    settings(&root);
    let key = "demo@claude-plugins-official";
    let registry = root.join("plugins/installed_plugins.json");
    fs::create_dir(root.join(".claude")).unwrap();
    fs::write(
        root.join(".claude/settings.json"),
        json!({"enabledPlugins":{key:true}}).to_string(),
    )
    .unwrap();
    fs::write(
        root.join("opencode.json"),
        r#"{"lsp":{"rust":{"command":["mise","exec","--","rust-analyzer"]}}}"#,
    )
    .unwrap();
    let query = json!({"job":"lsp","user":true,"languages":"rust,typescript","probe":true});
    for (project, state) in [
        (root.join("other"), "unregistered"),
        (root.clone(), "enabled"),
    ] {
        fs::write(
            &registry,
            json!({"plugins":{key:[{"scope":"project","projectPath":project}]}}).to_string(),
        )
        .unwrap();
        let report = request(&root, &query, 0);
        assert_eq!(report["rows"].as_array().unwrap().len(), 2);
        assert_eq!(report["rows"][0]["claude"], state);
        assert_eq!(report["rows"][1]["opencode"], "declared");
        assert_eq!(report["code"], 1);
    }
    request(&root, &json!({"job":"lsp","languages":"typo"}), 1);
}

fn fixture(root: &Path, name: &str, body: &str) {
    let file = root.join(name);
    fs::write(&file, format!("#!/bin/sh\n{body}")).unwrap();
    fs::set_permissions(file, fs::Permissions::from_mode(0o755)).unwrap();
}

#[test]
fn failed_go_probe_reports_toolchain_context_without_installing() {
    let tmp = tempdir().unwrap();
    let root = tmp.path();
    let request_go = json!({"job":"lsp","languages":"go","probe":true});
    fs::write(root.join("go.mod"), "module example.invalid/test").unwrap();
    fs::write(root.join("mise.toml"), "[tools]\n").unwrap();
    fixture(root, "gopls", "exit 1");
    fixture(
        root,
        "mise",
        r#"
test "$MISE_AUTO_INSTALL" = false && test "$MISE_NO_HOOKS" = 1 || exit 1
case "$*" in
  'current go') echo 1.25.0 ;;
  'which gopls') exit 1 ;;
  *) : > unexpected; exit 1 ;;
esac"#,
    );
    let report = request(root, &request_go, 0);
    assert_eq!(report["code"], 1);
    assert!(
        report["rows"][0]["findings"]
            .to_string()
            .contains("Go 1.25.0")
    );
    assert!(report["lines"].to_string().contains("pinning"));
    assert!(!root.join("unexpected").exists());
    assert_eq!(
        fs::read_to_string(root.join("mise.toml")).unwrap(),
        "[tools]\n"
    );
    fixture(root, "mise", "echo invalid-output");
    assert!(
        !request(root, &request_go, 0)
            .to_string()
            .contains("invalid-output")
    );
}

#[test]
fn global_inventory_is_read_only_and_probe_requires_live_diagnostics() {
    let tmp = tempdir().unwrap();
    let root = tmp.path();
    assert_eq!(audit(root, false, 0)["rows"][0]["opencode"], "unset");
    fixture(root, "rust-analyzer", "exit 1");
    fixture(root, "gopls", "exit 1");
    fixture(
        root,
        "typescript-language-server",
        r#"
test "$1" = "--stdio" || exit 1
frame() { printf 'Content-Length: %d\r\n\r\n%s' "${#1}" "$1"; }
frame '{"jsonrpc":"2.0","id":1,"result":{"capabilities":{}}}'
while read -r header length; do
 read -r blank
 body=$(/bin/dd bs=1 count="${length%?}" 2>/dev/null)
 case "$body" in
 *didOpen*) url=${body#*\"uri\":\"}
 frame '{"method":"textDocument/publishDiagnostics","params":{"uri":"'"${url%%\"*}"'","diagnostics":[{"range":{},"message":"syntax"}]}}'; exit;;
 esac
done
"#,
    );
    assert_eq!(audit(root, false, 0)["rows"][0]["probe"], "untested");
    let report = audit(root, true, 0);
    assert_eq!(report["code"], 1);
    assert_eq!(report["rows"][1]["probe"], "failed");
    assert_eq!(report["rows"][2]["probe"], "failed");
    assert_eq!(report["rows"][0]["probe"], "diagnostic");
}

fn settings(root: &Path) {
    let market = root.join("plugins/marketplaces/claude-plugins-official/.claude-plugin");
    fs::create_dir_all(&market).unwrap();
    fs::create_dir(root.join("opencode")).unwrap();
    let file = root.join("opencode/opencode.json");
    fs::write(
        &file,
        r#"{"lsp":{"typescript":{"disabled":true},"custom":{"command":["gopls","private"]}}}"#,
    )
    .unwrap();
    fs::write(market.join("marketplace.json"),r#"{"plugins":[{"name":"demo","lspServers":{"ts":{"command":"typescript-language-server"}}}]}"#).unwrap();
    let key = "demo@claude-plugins-official";
    fs::write(
        root.join("plugins/installed_plugins.json"),
        json!({"plugins":{key:[{"scope":"user"}]}}).to_string(),
    )
    .unwrap();
    fs::write(
        root.join("settings.json"),
        json!({"enabledPlugins":{key:true}}).to_string(),
    )
    .unwrap();
}

#[test]
fn declarations_do_not_execute_commands_or_print_settings() {
    let tmp = tempdir().unwrap();
    let root = tmp.path();
    settings(root);
    let file = root.join("opencode/opencode.json");
    let report = audit(root, true, 0);
    assert_eq!(report["code"], 1);
    assert!(!report.to_string().contains("private"));
    assert_eq!(report["rows"][0]["claude"], "enabled");
    assert_eq!(report["rows"][0]["opencode"], "disabled");
    assert_eq!(report["rows"][1]["opencode"], "declared");
    assert_eq!(report["rows"][2]["opencode"], "unspecified");
    for (flag, status) in [(true, "requested"), (false, "disabled")] {
        fs::write(&file, json!({"lsp":flag}).to_string()).unwrap();
        assert_eq!(audit(root, false, 0)["rows"][0]["opencode"], status);
    }
    fs::write(file, "{").unwrap();
    audit(root, false, 1);
    fs::write(root.join("opencode/opencode.jsonc"), "{}").unwrap();
    assert_eq!(
        audit(root, false, 0)["rows"][0]["opencode"],
        "unknown-jsonc"
    );
}
