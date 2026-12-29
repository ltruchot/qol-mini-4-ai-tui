import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { print } from "../io/ui.ts";
import type { Plan } from "./plan.ts";
import { row } from "./report.ts";
import { saveSettings } from "./save-settings.ts";
import { generateSounds } from "./sounds.ts";
import type { Settings } from "./state.ts";
import { SETTINGS } from "./project.ts";
import { ignoreRuntime } from "./targets.ts";

// Write the plan: missing files are created, differing ones are replaced (the
// caller refused earlier without --replace).
export function apply(
  p: Plan,
  target: string,
  wanted: Map<string, Buffer>,
  merged: Settings,
): void {
  print([`Installing into ${target}`]);
  mkdirSync(target, { recursive: true });
  ignoreRuntime(target);
  for (const relative of [...p.create, ...p.clash].toSorted()) {
    mkdirSync(dirname(join(target, relative)), { recursive: true });
    writeFileSync(join(target, relative), wanted.get(relative) ?? "");
    row(p.create.includes(relative) ? "created" : "replaced", relative);
  }
  for (const relative of p.same) row("unchanged", relative);
  if (p.sounds.length > 0)
    for (const name of generateSounds(join(target, "sounds"))) row("created", `sounds/${name}`);
  if (p.settings) {
    const copy = saveSettings(target, merged);
    if (copy !== null) row("backup", copy.slice(dirname(target).length + 1));
    row("updated", SETTINGS);
  } else row("unchanged", SETTINGS);
}
