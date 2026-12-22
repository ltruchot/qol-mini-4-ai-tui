// WSL: keep device initialization and native diagnostics outside the TUI.
import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { claudeDir, configured, oncePerEvent, optedOut } from "./shared.js";
import { inOrca, onPath, playerFor } from "./players.js";

// Only WAV bytes cross the pipe. No path or session text enters the command.
const script = `
$ErrorActionPreference = 'Stop'
$wav = New-Object IO.MemoryStream
[Console]::OpenStandardInput().CopyTo($wav)
$wav.Position = 0
$player = New-Object System.Media.SoundPlayer
$player.Stream = $wav
$player.Load()
$player.PlaySync()`;

export function playWindows(bytes) {
  return new Promise((resolve) => {
    const child = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], {
      detached: true,
      windowsHide: true,
      stdio: ["pipe", "ignore", "ignore"],
      timeout: 5000,
      killSignal: "SIGKILL",
    });
    child.on("error", () => resolve(false));
    child.on("close", (code) => resolve(code === 0));
    child.stdin.on("error", () => {});
    child.stdin.end(bytes);
    child.unref();
  });
}

async function notify(name, dir, key) {
  if (!configured().sounds || optedOut(dir, "sounds")) return;
  const base = process.env.XDG_CONFIG_HOME || join(homedir(), ".config");
  const { attention } = JSON.parse(await readFile(join(base, "opencode", "cli.json"), "utf8"));
  const sounds = join(claudeDir(), "sounds");
  if (attention?.sound !== false || attention.sounds?.done !== join(sounds, "done.wav")) return;
  const volume = attention.volume ?? 1;
  if (!(volume > 0)) return;
  const file = join(sounds, `${name}.wav`);
  const bytes = await readFile(file);
  if (key && !oncePerEvent(`audio-${key}`)) return;
  if (!(process.platform === "linux" && process.env.WSL_INTEROP && onPath("powershell.exe"))) {
    const [program, ...args] = playerFor(file, process.platform, volume) ?? [];
    if (!program) return;
    return new Promise((resolve) => {
      const child = spawn(program, args, {
        stdio: "ignore", detached: true, windowsHide: true, timeout: 5000, killSignal: "SIGKILL",
      });
      child.on("error", () => resolve(false));
      child.on("close", (code) => resolve(code === 0));
      child.unref();
    });
  }
  // The kit writes canonical 16-bit PCM. Leave custom WAV encodings intact.
  if (volume < 1 && bytes.toString("ascii", 36, 40) === "data" &&
      bytes.readUInt16LE(20) === 1 && bytes.readUInt16LE(34) === 16) {
    for (let i = 44; i + 1 < bytes.length; i += 2)
      bytes.writeInt16LE(Math.trunc(bytes.readInt16LE(i) * volume), i);
  }
  await playWindows(bytes);
}

// A parent can finish and resume several times in one turn. Check children
// at success and again after the data feed settles, before starting a player.
function hasRunningChild(sessions, id) {
  return sessions.family(id).some((child) =>
    child !== id && sessions.get(child)?.parentID === id && sessions.status(child) === "running"
  );
}

// A single user message may drive many executions. Use only its ID, never text.
function turn(sessions, id) {
  let latest;
  for (const message of sessions.message.list(id)) {
    if (message.type !== "user") continue;
    if (!latest || message.time.created >= latest.time.created) latest = message;
  }
  return latest?.id;
}

export function wireAudio(data, active, play = notify, env = process.env) {
  if (inOrca(env)) return;
  let playing;
  let pending;
  let timer;
  let scheduled;
  const completed = new Map();
  const seen = new Set();
  let disposed = false;
  const visible = (id) => !disposed && id && id === active();
  const ring = async (id, name, key) => {
    if (!visible(id) || (key && seen.has(key))) return;
    const session = data.session.get(id);
    if (!session || session.parentID) return;
    if (playing) {
      if (playing !== name) pending = { id, name, key };
      return;
    }
    if (key) {
      seen.add(key);
      if (seen.size > 128) seen.delete(seen.values().next().value);
    }
    playing = name;
    try {
      await play(name, session.location?.directory ?? "", key);
    } catch {
      // Missing audio or interop must never break the event loop.
    } finally {
      playing = undefined;
      const next = pending;
      pending = undefined;
      if (next) void ring(next.id, next.name, next.key);
    }
  };
  const cancel = (id) => {
    if (scheduled === id) clearTimeout(timer);
    if (pending?.id === id) pending = undefined;
  };
  const finish = (id, eventID) => {
    if (!visible(id) || data.session.get(id)?.parentID) return;
    const prompt = turn(data.session, id);
    if (completed.has(id) && completed.get(id) === prompt) return;
    scheduled = id;
    clearTimeout(timer);
    if (hasRunningChild(data.session, id)) return;
    timer = setTimeout(() => {
      if (!visible(id) || data.session.status(id) === "running" || hasRunningChild(data.session, id)) return;
      if (turn(data.session, id) !== prompt) return;
      completed.set(id, prompt);
      if (completed.size > 128) completed.delete(completed.keys().next().value);
      void ring(id, "done", `${id}-done-${prompt ?? eventID}`);
    }, 800);
  };
  const ask = (id, key) => {
    if (!visible(id)) return;
    cancel(id);
    void ring(id, "needs-you", key);
  };
  const off = [
    data.on("session.execution.started", ({ data: { sessionID } }) => {
      cancel(sessionID);
      if (!completed.get(sessionID)) completed.delete(sessionID);
    }),
    data.on("session.execution.succeeded", (e) => finish(e.data.sessionID, e.id)),
    data.on("session.execution.interrupted", (e) => cancel(e.data.sessionID)),
    data.on("session.execution.failed", (e) => cancel(e.data.sessionID)),
    data.on("session.compaction.ended", (e) => {
      if (e.data.reason === "manual") void ring(e.data.sessionID, "done", e.id);
    }),
    data.on("permission.asked", (e) => ask(e.data.sessionID, e.data.id ?? e.id)),
    data.on("form.created", (e) => ask(e.data.form.sessionID, e.data.form.id ?? e.id)),
  ];
  return () => {
    disposed = true;
    clearTimeout(timer);
    for (const unsubscribe of off) unsubscribe?.();
  };
}
