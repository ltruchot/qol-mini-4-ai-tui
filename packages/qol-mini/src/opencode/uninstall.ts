import { existsSync, rmdirSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { row } from "../kit/report.ts";
import { DIRS, PLUGIN_FILES } from "./files.ts";

export function uninstallOpen(root: string): boolean {
  const target = join(root, ".opencode");
  const removed = PLUGIN_FILES.filter((r) => existsSync(join(target, r)));
  for (const relative of removed) {
    unlinkSync(join(target, relative));
    row("removed", relative);
  }
  for (const dir of DIRS) {
    try {
      rmdirSync(join(target, dir));
    } catch {
      // not empty, or not there
    }
  }
  return removed.length > 0;
}
