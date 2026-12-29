import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { print } from "../io/ui.ts";
import { row } from "../kit/report.ts";
import { openIdle, type OpenPlan } from "./plan.ts";

export function applyOpen(p: OpenPlan): { plugin: boolean } | null {
  if (openIdle(p)) return null;
  print([`Installing into ${p.target}`]);
  for (const relative of [...p.d.create, ...p.d.clash].toSorted()) {
    mkdirSync(dirname(join(p.target, relative)), { recursive: true });
    writeFileSync(join(p.target, relative), p.wanted.get(relative) ?? "");
    row(p.d.clash.includes(relative) ? "replaced" : "created", relative);
  }
  for (const relative of p.d.same) row("unchanged", relative);
  return { plugin: true };
}
