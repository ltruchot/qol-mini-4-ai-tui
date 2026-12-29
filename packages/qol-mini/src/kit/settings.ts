import { join } from "node:path";
import { STATUSLINE } from "./files.ts";
import { type Chosen, DEFAULTS } from "./options.ts";
import { type Hooks, withoutOurs } from "./ours.ts";
import { ownsTabs, type Settings } from "./state.ts";
import { wire } from "./wire.ts";

export const TITLE_OFF = "CLAUDE_CODE_DISABLE_TERMINAL_TITLE";

export function put(data: Settings, key: string, value: Record<string, unknown>): void {
  if (Object.keys(value).length > 0) data[key] = value;
  else Reflect.deleteProperty(data, key);
}

function statusCommand(chosen: Chosen, target: string, node: string): string {
  const limits = (["warn", "alert"] as const)
    .filter((name) => chosen[name] !== DEFAULTS[name])
    .map((name) => ` --${name} ${chosen[name]}`);
  return `"${node}" "${join(target, STATUSLINE)}"${limits.join("")}`;
}

export function settingsFor(
  chosen: Chosen,
  target: string,
  node: string,
  current: Settings,
): Settings {
  const data = structuredClone(current);
  const env = { ...(data["env"] as Record<string, unknown> | undefined) };
  if (chosen.tabs) env[TITLE_OFF] ??= "1";
  else if (env[TITLE_OFF] === "1" && ownsTabs(data)) Reflect.deleteProperty(env, TITLE_OFF);
  put(data, "env", env);
  const own = JSON.stringify(data["statusLine"] ?? {})
    .replaceAll(String.raw`\\`, "/")
    .includes("/.claude/qol-mini/statusline-context.mjs");
  if (chosen.statusline && (own || data["statusLine"] === undefined))
    data["statusLine"] = {
      type: "command",
      command: statusCommand(chosen, target, node),
      padding: 0,
    };
  else if (own) Reflect.deleteProperty(data, "statusLine");
  const hooks = withoutOurs((data["hooks"] ?? {}) as Hooks);
  put(data, "hooks", wire(chosen, target, node, hooks));
  return data;
}
