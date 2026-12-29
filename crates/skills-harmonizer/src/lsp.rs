//! Global LSP inventory. Only an explicit probe starts trusted PATH programs.
#![expect(
    clippy::disallowed_methods,
    reason = "boundary: global LSP settings and PATH"
)]
use serde_json::{Value, json};
use std::{
    env, fs, io,
    path::{Path, PathBuf},
};
mod probe;
mod toolchain;

struct Server {
    id: &'static str,
    bin: &'static str,
    file: &'static str,
    sample: &'static str,
}

const SERVERS: &[Server] = &[
    Server {
        id: "typescript",
        bin: "typescript-language-server",
        file: "bad.ts",
        sample: "const x: number = ;",
    },
    Server {
        id: "go",
        bin: "gopls",
        file: "bad.go",
        sample: "package main\nfunc main( {",
    },
    Server {
        id: "rust",
        bin: "rust-analyzer",
        file: "bad.rs",
        sample: "fn main( {",
    },
    Server {
        id: "python",
        bin: "pyright-langserver",
        file: "bad.py",
        sample: "def broken(:",
    },
    Server {
        id: "css",
        bin: "vscode-css-language-server",
        file: "bad.css",
        sample: "a { color: ; }",
    },
    Server {
        id: "html",
        bin: "vscode-html-language-server",
        file: "bad.html",
        sample: "<div><style>a { color: ; }</style></div>",
    },
    Server {
        id: "json",
        bin: "vscode-json-language-server",
        file: "bad.json",
        sample: "{\"x\":}",
    },
    Server {
        id: "yaml",
        bin: "yaml-language-server",
        file: "bad.yaml",
        sample: "x: [}",
    },
];

fn read(path: &Path) -> io::Result<Value> {
    match fs::read(path) {
        Ok(bytes) => serde_json::from_slice(&bytes)
            .map_err(|_| io::Error::other("invalid LSP configuration or manifest JSON")),
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(Value::Null),
        Err(e) => Err(e),
    }
}

struct Config {
    root: PathBuf,
    project: Value,
    local: Value,
    settings: Value,
    installed: Value,
    market: Value,
    open: Value,
}

fn declarations(dir: Option<&Path>, root: &Path) -> io::Result<Value> {
    let mut open = Value::Null;
    for folder in dir.into_iter().chain([root, &root.join(".opencode")]) {
        if folder.join("opencode.jsonc").try_exists()? {
            return Ok(json!("jsonc"));
        }
        let next = read(&folder.join("opencode.json"))?;
        let Some(lsp) = next.get("lsp") else { continue };
        if let (Some(base), Some(overlay)) = (
            open.get_mut("lsp").and_then(Value::as_object_mut),
            lsp.as_object(),
        ) {
            base.extend(overlay.clone());
        } else {
            open = next;
        }
    }
    Ok(open)
}

impl Config {
    fn load(root: &Path, user: bool) -> io::Result<Self> {
        let root = root.canonicalize()?;
        if !user {
            return Ok(Self {
                project: read(&root.join(".claude/settings.json"))?,
                local: read(&root.join(".claude/settings.local.json"))?,
                open: declarations(None, &root)?,
                settings: Value::Null,
                market: Value::Null,
                installed: Value::Null,
                root,
            });
        }
        let home = env::home_dir().ok_or_else(|| io::Error::other("missing home"))?;
        let claude =
            env::var_os("CLAUDE_CONFIG_DIR").map_or_else(|| home.join(".claude"), PathBuf::from);
        let dir = env::var_os("XDG_CONFIG_HOME")
            .map_or_else(|| home.join(".config"), PathBuf::from)
            .join("opencode");
        let open = declarations(Some(&dir), &root)?;
        Ok(Self {
            project: read(&root.join(".claude/settings.json"))?,
            local: read(&root.join(".claude/settings.local.json"))?,
            root,
            settings: read(&claude.join("settings.json"))?,
            installed: read(&claude.join("plugins/installed_plugins.json"))?,
            market: read(&claude.join(
                "plugins/marketplaces/claude-plugins-official/.claude-plugin/marketplace.json",
            ))?,
            open,
        })
    }

    fn claude(&self, bin: &str) -> &'static str {
        let plugins = self.market.get("plugins").and_then(Value::as_array);
        let Some(plugin) = plugins.into_iter().flatten().find(|p| {
            p["lspServers"]
                .as_object()
                .is_some_and(|o| o.values().any(|v| v["command"] == bin))
        }) else {
            return "unknown";
        };
        let key = format!(
            "{}@claude-plugins-official",
            plugin["name"].as_str().unwrap_or_default()
        );
        let installed = self
            .installed
            .pointer(&format!("/plugins/{key}"))
            .unwrap_or(&Value::Null)
            .as_array()
            .is_some_and(|a| a.iter().any(|v| self.applies(v)));
        match (
            installed,
            [&self.local, &self.project, &self.settings]
                .iter()
                .find_map(|s| {
                    s.pointer(&format!("/enabledPlugins/{key}"))
                        .and_then(Value::as_bool)
                }),
        ) {
            (_, Some(false)) => "disabled",
            (true, Some(true)) => "enabled",
            (false, Some(true)) => "unregistered",
            (true, None) => "registered",
            _ => "absent",
        }
    }

    fn applies(&self, record: &Value) -> bool {
        record.get("scope").and_then(Value::as_str) == Some("user")
            || (matches!(
                record.get("scope").and_then(Value::as_str),
                Some("local" | "project")
            ) && record
                .get("projectPath")
                .and_then(Value::as_str)
                .map(Path::new)
                == Some(self.root.as_path()))
    }

    fn opencode(&self, server: &Server) -> &'static str {
        if self.open == "jsonc" {
            return "unknown-jsonc";
        }
        let lsp = self.open.get("lsp").unwrap_or(&Value::Null);
        match lsp {
            Value::Null => "unset",
            Value::Bool(false) => "disabled",
            Value::Bool(true) => "requested",
            Value::Object(entries) if entries.values().any(|v| declares(v, server.bin)) => {
                "declared"
            }
            Value::Object(_)
                if [server.id, server.bin]
                    .iter()
                    .any(|k| lsp.get(*k).is_some_and(|v| v["disabled"] == true)) =>
            {
                "disabled"
            }
            Value::Object(_) => "unspecified",
            Value::Number(_) | Value::String(_) | Value::Array(_) => "invalid",
        }
    }
}

fn declares(entry: &Value, bin: &str) -> bool {
    let Some(command) = entry.get("command").and_then(Value::as_array) else {
        return false;
    };
    let args = command.iter().filter_map(Value::as_str).collect::<Vec<_>>();
    entry.get("disabled").and_then(Value::as_bool) != Some(true)
        && matches!(args.as_slice(), [name,..] if *name==bin || args==["mise","exec","--",bin])
        && args.len() == command.len()
}

fn executable(path: &Path) -> bool {
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        path.metadata()
            .is_ok_and(|m| m.is_file() && m.permissions().mode() & 0o111 != 0)
    }
    #[cfg(not(unix))]
    path.is_file()
}

fn inspect(server: &'static Server, config: &Config, live: bool) -> Value {
    let paths = env::var_os("PATH").unwrap_or_default();
    let mut binary = env::split_paths(&paths)
        .filter(|p| p.is_absolute())
        .map(|p| p.join(format!("{}{}", server.bin, env::consts::EXE_SUFFIX)))
        .find(|p| executable(p));
    let mut findings = Vec::new();
    let managed = live && server.id == "go" && toolchain::configured(&config.root);
    if managed && let Some(path) = toolchain::which(&config.root) {
        binary = Some(path);
    }
    let status = match binary {
        None => "missing",
        Some(path) if live => probe::run(server, &path),
        Some(_) => "untested",
    };
    let claude = config.claude(server.bin);
    let opencode = config.opencode(server);
    if claude == "enabled" && matches!(opencode, "unset" | "unspecified") {
        findings
            .push("Claude plugin enabled; review the missing OpenCode LSP declaration".to_owned());
    }
    if live
        && status != "diagnostic"
        && (status != "missing" || claude == "enabled" || opencode == "declared")
    {
        findings.push(format!(
            "{}: {status}; check the server executable and toolchain",
            server.bin
        ));
        if managed && let Some(hint) = toolchain::hint(&config.root) {
            findings.push(hint);
        }
    }
    json!({"language":server.id,"server":server.bin,"claude":claude,
        "opencode":opencode,"probe":status,"findings":findings})
}

fn selected(input: &Value) -> io::Result<Vec<&'static Server>> {
    let Some(raw) = input.get("languages") else {
        return Ok(SERVERS.iter().collect());
    };
    let ids = raw
        .as_str()
        .ok_or_else(|| io::Error::other("expected comma-separated languages"))?
        .split(',')
        .map(str::trim)
        .collect::<Vec<_>>();
    if ids.iter().any(|id| !SERVERS.iter().any(|s| s.id == *id)) {
        return Err(io::Error::other(
            "expected languages: typescript,go,rust,python,css,html,json,yaml",
        ));
    }
    Ok(SERVERS.iter().filter(|s| ids.contains(&s.id)).collect())
}

pub(super) fn run(root: &Path, input: &Value) -> io::Result<Value> {
    let servers = selected(input)?;
    let config = Config::load(root, input["user"] == true)?;
    let live = input["probe"] == true;
    let rows = servers
        .into_iter()
        .map(|s| inspect(s, &config, live))
        .collect::<Vec<_>>();
    let lines = render(&rows);
    let failed = live
        && rows.iter().any(|r| {
            r["probe"] != "diagnostic"
                && (input.get("languages").is_some()
                    || r["probe"] != "missing"
                    || r["claude"] == "enabled"
                    || r["opencode"] == "declared")
        });
    Ok(json!({"code":i32::from(failed),"lines":lines,"rows":rows}))
}

fn render(rows: &[Value]) -> Vec<String> {
    let mut lines = vec![
        "LSP: declarations and PATH. Test servers with harmonize --only lsp --probe.".to_owned(),
        format!(
            "{:<12} {:<16} {:<16} {:<18} SERVER",
            "LANGUAGE", "CLAUDE", "OPENCODE", "PROBE"
        ),
    ];
    for r in rows {
        let field = |k: &str| r[k].as_str().unwrap_or_default();
        lines.push(format!(
            "{:<12} {:<16} {:<16} {:<18} {}",
            field("language"),
            field("claude"),
            field("opencode"),
            field("probe"),
            field("server")
        ));
        let findings = r
            .get("findings")
            .and_then(Value::as_array)
            .into_iter()
            .flatten();
        lines.extend(
            findings
                .filter_map(Value::as_str)
                .map(|finding| format!("  warning: {}: {finding}", field("language"))),
        );
    }
    lines
}
