//! One short-lived stdio session per fixture. Never use a command from config.
use super::Server;
use serde_json::{Value, json};
use std::{
    fs,
    io::{self, BufRead, BufReader, Read, Write},
    path::Path,
    process::{Command, Stdio},
    sync::mpsc,
    thread,
    time::Duration,
};

fn receive(reader: &mut impl BufRead) -> io::Result<Value> {
    let mut length = None;
    let mut headers = reader.by_ref().take(8192);
    loop {
        let mut line = String::new();
        if headers.read_line(&mut line)? == 0 {
            return Err(io::Error::other("closed stream"));
        }
        if line == "\r\n" {
            break;
        }
        if let Some((key, value)) = line.split_once(':')
            && key.eq_ignore_ascii_case("Content-Length")
        {
            length = value.trim().parse::<usize>().ok();
        }
    }
    let size = length
        .filter(|n| *n <= 4_194_304)
        .ok_or_else(|| io::Error::other("invalid frame"))?;
    let mut bytes = vec![0; size];
    reader.read_exact(&mut bytes)?;
    Ok(serde_json::from_slice(&bytes)?)
}

fn send(out: &mut impl Write, msg: &Value) -> io::Result<()> {
    let data = msg.to_string();
    write!(out, "Content-Length: {}\r\n\r\n{data}", data.len())?;
    out.flush()
}

fn uri(dir: &Path) -> String {
    let mut url = String::from("file://");
    let path = dir.to_string_lossy().replace('\\', "/");
    if !path.starts_with('/') {
        url.push('/');
    }
    for b in path.bytes() {
        if b.is_ascii_alphanumeric() || b"/:._~-".contains(&b) {
            url.push(char::from(b));
        } else {
            use std::fmt::Write as _;
            let _ = write!(url, "%{b:02X}");
        }
    }
    url
}

fn reply(m: &Value, out: &mut impl Write) -> io::Result<()> {
    let result = if m.get("method").and_then(Value::as_str) == Some("workspace/configuration") {
        Value::Array(vec![
            Value::Null;
            m.pointer("/params/items")
                .and_then(Value::as_array)
                .map_or(0, Vec::len)
        ])
    } else {
        Value::Null
    };
    send(
        out,
        &json!({"jsonrpc":"2.0","id":m.get("id"),"result":result}),
    )
}

fn diagnostic(m: &Value, url: &str) -> bool {
    m.get("method").and_then(Value::as_str) == Some("textDocument/publishDiagnostics")
        && m.pointer("/params/uri").and_then(Value::as_str) == Some(url)
        && m.pointer("/params/diagnostics")
            .and_then(Value::as_array)
            .is_some_and(|ds| {
                ds.iter().any(|d| {
                    d["message"].is_string()
                        && d["range"].is_object()
                        && (d["severity"].is_null() || d["severity"] == 1)
                })
            })
}

fn session(
    (server, root): (&Server, &str),
    mut input: impl BufRead,
    mut out: impl Write,
    ready: &mpsc::Sender<&str>,
) -> io::Result<()> {
    let url = format!("{root}/{}", server.file);
    send(
        &mut out,
        &json!({"jsonrpc":"2.0","id":1,"method":"initialize","params":{
        "processId":null,"rootUri":root,"capabilities":{"textDocument":{"publishDiagnostics":{}}},
        "workspaceFolders":[{"uri":root,"name":"fixture"}]}}),
    )?;
    let mut opened = false;
    loop {
        let m = receive(&mut input)?;
        let init = m.get("id").and_then(Value::as_u64) == Some(1);
        if m.get("method").is_some() && m.get("id").is_some() {
            reply(&m, &mut out)?;
        } else if !opened
            && init
            && m.pointer("/result/capabilities")
                .is_some_and(Value::is_object)
        {
            let _ = ready.send("initialized");
            send(
                &mut out,
                &json!({"jsonrpc":"2.0","method":"initialized","params":{}}),
            )?;
            send(
                &mut out,
                &json!({"jsonrpc":"2.0","method":"textDocument/didOpen","params":{
                "textDocument":{"uri":url,"version":1,"languageId":server.id,"text":server.sample}}}),
            )?;
            opened = true;
        } else if opened && diagnostic(&m, &url) {
            return Ok(());
        } else if init && m.get("error").is_some() {
            return Err(io::Error::other("initialize failed"));
        }
    }
}

fn launch(server: &'static Server, path: &Path) -> io::Result<&'static str> {
    let temp = tempfile::tempdir()?;
    let dir = temp.path();
    fs::write(dir.join(server.file), server.sample)?;
    if server.id == "go" {
        fs::write(dir.join("go.mod"), "module example.invalid/test\n")?;
    }
    let mut cmd = Command::new(path);
    if !matches!(server.id, "go" | "rust") {
        cmd.arg("--stdio");
    }
    let mut child = cmd
        .current_dir(dir)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()?;
    let root = uri(dir);
    let (tx, rx) = mpsc::channel();
    if let (Some(input), Some(output)) = (child.stdout.take(), child.stdin.take()) {
        thread::spawn(move || {
            let result = session((server, &root), BufReader::new(input), output, &tx);
            let _ = tx.send(result.map_or("failed", |()| "diagnostic"));
        });
    } else {
        drop(tx);
    }
    let timeout = Duration::from_secs(8);
    let status = match rx.recv_timeout(timeout) {
        Ok("initialized") => rx.recv_timeout(timeout).unwrap_or("no-diagnostic"),
        Ok(result) => result,
        Err(_) => "timeout",
    };
    drop(child.kill());
    child.wait()?;
    Ok(status)
}

pub(super) fn run(server: &'static Server, path: &Path) -> &'static str {
    launch(server, path).unwrap_or("launch-error")
}

#[cfg(test)]
#[cfg_attr(coverage_nightly, coverage(off))]
mod tests {
    use super::*;
    use crate::lsp::SERVERS;

    #[test]
    fn rejects_large_broken_and_incomplete_frames() {
        for data in [
            "",
            "X: 2\r\n\r\n{}",
            "Content-Length: 4194305\r\n\r\n",
            "Content-Length: 5\r\n\r\n{}",
            "Content-Length: 1\r\n\r\n!",
        ] {
            assert!(receive(&mut data.as_bytes()).is_err());
        }
        assert_eq!(uri(Path::new("/a b#")), "file:///a%20b%23");
    }

    #[test]
    fn only_a_diagnostic_for_the_open_fixture_counts() {
        let server = SERVERS.first().unwrap();
        let root = "file:///test";
        let url = format!("{root}/{}", server.file);
        let mut bytes = Vec::new();
        let (tx, rx) = mpsc::channel();
        let msg = json!({"method":"textDocument/publishDiagnostics","params":{"uri":url,"diagnostics":[{"message":"bad","range":{},"severity":1}]}});
        assert!(!diagnostic(&msg, "file:///other"));
        for m in [
            &msg,
            &json!({"id":1,"result":{"capabilities":{}}}),
            &json!({"id":2,"method":"workspace/configuration","params":{"items":[{}]}}),
            &json!({"id":3,"method":"client/registerCapability"}),
        ] {
            send(&mut bytes, m).unwrap();
        }
        assert!(session((server, root), bytes.as_slice(), Vec::new(), &tx).is_err());
        assert_eq!(rx.recv().unwrap(), "initialized");
        send(&mut bytes, &msg).unwrap();
        let mut out = Vec::new();
        session((server, root), bytes.as_slice(), &mut out, &tx).unwrap();
        let mut reader = out.as_slice();
        for method in ["initialize", "initialized", "textDocument/didOpen"] {
            assert_eq!(receive(&mut reader).unwrap()["method"], method);
        }
        assert_eq!(receive(&mut reader).unwrap()["result"], json!([null]));
    }
}
