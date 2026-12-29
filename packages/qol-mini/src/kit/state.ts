import { join } from "node:path";
import { readConfig } from "../io/config-file.ts";
import { type Chosen, DEFAULTS } from "./options.ts";
import { SETTINGS } from "./project.ts";

export type Settings = Record<string, unknown>;

export const ownsTabs = (data: Settings): boolean =>
  JSON.stringify(data["hooks"] ?? {})
    .replaceAll(String.raw`\\`, "/")
    .includes("/.claude/qol-mini/hooks/tab-state.mjs");

// settings.json as an object; a missing or empty file is {}
export const readSettings = (target: string): Settings => readConfig(join(target, "..", SETTINGS));

const limit = (command: string, name: string, fallback: number): number =>
  Number(new RegExp(`--${name} (\\d+)`).exec(command)?.[1] ?? fallback) || fallback;

// What settings.json says is installed: options overlay this, so an update
// reproduces the setup in place. With nothing of ours there, the defaults.
export function installedState(target: string): Chosen {
  let data: Settings;
  try {
    data = readSettings(target);
  } catch {
    return { ...DEFAULTS };
  }
  const line = (data["statusLine"] ?? {}) as { command?: string };
  const command = line.command ?? "";
  const ours = JSON.stringify(data["hooks"] ?? {}).replaceAll(String.raw`\\`, "/");
  const found = {
    statusline: command.replaceAll("\\", "/").includes("/.claude/qol-mini/statusline-context."),
    sounds: ours.includes("/.claude/qol-mini/sounds/play."),
    tabs: ours.includes("/.claude/qol-mini/hooks/tab-state."),
    kaizen: ours.includes("/.claude/qol-mini/hooks/precompact-kaizen."),
  };
  if (!Object.values(found).includes(true)) return { ...DEFAULTS };
  const warn = limit(command, "warn", DEFAULTS.warn);
  return { ...found, warn, alert: limit(command, "alert", DEFAULTS.alert) };
}
