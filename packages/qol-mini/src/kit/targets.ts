import { join, dirname } from "node:path";
import { existsSync, readFileSync } from "node:fs";
import { writeFileAtomic } from "../io/atomic.ts";
import { PLUGIN_FILES } from "../opencode/files.ts";
import { BUNDLES, SOUNDS } from "./files.ts";
import { guard, SETTINGS } from "./project.ts";

export function checkTargets(root: string): string {
  const files = [
    ...Object.keys(BUNDLES),
    ...SOUNDS.map((s) => `sounds/${s}`),
    "package.json",
    "state",
  ];
  guard(root, [
    `.claude/${SETTINGS}`,
    ".claude/.gitignore",
    ...files.map((f) => `.claude/qol-mini/${f}`),
    ...PLUGIN_FILES.map((f) => `.opencode/${f}`),
  ]);
  return join(root, ".claude", "qol-mini");
}

export function ignoreRuntime(target: string): void {
  const file = join(dirname(target), ".gitignore");
  const text = existsSync(file) ? readFileSync(file, "utf8") : "";
  const rules = ["/qol-mini/", "/settings.local.json", "/settings.local.json.bak-*"];
  const missing = rules.filter((rule) => !text.split(/\r?\n/u).includes(rule));
  if (missing.length > 0) writeFileAtomic(file, `${text.trimEnd()}\n${missing.join("\n")}\n`);
}
