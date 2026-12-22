import { accessSync, constants } from "node:fs";
import { delimiter, extname, join } from "node:path";

// Player, arguments before the file. Ordered by how likely they are to exist.
const POSIX = [
  ["paplay", []], // PulseAudio, incl. WSLg
  ["pw-play", []], // PipeWire
  ["aplay", ["-q"]], // ALSA, WAV only
  ["ffplay", ["-nodisp", "-autoexit", "-loglevel", "quiet"]],
  ["mpv", ["--really-quiet", "--no-video"]],
  ["play", ["-q"]], // sox
];
const RAW_ONLY = new Set(["aplay"]); // cannot decode compressed formats
const RAW = new Set([".wav", ".ogg", ".flac"]);

export function onPath(name) {
  for (const dir of (process.env["PATH"] ?? "").split(delimiter)) {
    try {
      accessSync(join(dir, name), constants.X_OK);
      return true;
    } catch {
      // next directory
    }
  }
  return false;
}

// The command that plays `sound` on this platform, or null when none exists
export function playerFor(sound, platform = process.platform, volume = 1) {
  if (platform === "win32") {
    const quoted = sound.replaceAll("'", "''"); // a ' in the path ends the string
    const script = `(New-Object Media.SoundPlayer '${quoted}').PlaySync()`;
    return ["powershell", "-NoProfile", "-Command", script];
  }
  if (platform === "darwin") return volume === 1 ? ["afplay", sound] : ["afplay", "-v", String(volume), sound];
  const compressed = !RAW.has(extname(sound).toLowerCase());
  for (const [player, args] of POSIX) {
    if (compressed && RAW_ONLY.has(player)) continue;
    if (!onPath(player)) continue;
    if (volume !== 1 && player === "paplay") return [player, `--volume=${Math.round(volume * 65536)}`, sound];
    if (volume !== 1 && player === "pw-play") return [player, `--volume=${volume}`, sound];
    return [player, ...args, sound];
  }
  return null;
}

// Decide per terminal. The same installation can serve Orca and an editor.
export function inOrca(env = process.env) {
  if (env.TERM_PROGRAM) return env.TERM_PROGRAM.toLowerCase() === "orca";
  return Boolean(env.ORCA_AGENT_PANE && env.ORCA_PANE_KEY);
}
