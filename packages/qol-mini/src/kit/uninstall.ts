import { existsSync, rmdirSync, rmSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { readConfig } from "../io/config-file.ts";
import { checkTargets } from "./targets.ts";
import { SETTINGS } from "./project.ts";
import { print } from "../io/ui.ts";
import { cleanConfig } from "./clean-config.ts";
import { uninstallOpen } from "../opencode/uninstall.ts";
import { BUNDLES } from "./files.ts";
import { row } from "./report.ts";
import { settingsWithout } from "./settings-without.ts";
import { ownedEditable } from "./uninstall-owned.ts";

const DIRS = ["hooks", "sounds"];

function removeFiles(target: string): string[] {
  const present = (r: string): boolean => existsSync(join(target, r));
  const owned = ownedEditable(target);
  const removed = [...Object.keys(BUNDLES), "package.json", ...owned].filter(present);
  for (const relative of removed) unlinkSync(join(target, relative));
  if (present("state")) {
    rmSync(join(target, "state"), { recursive: true, force: true });
    removed.push("state/");
  }
  for (const dir of DIRS) {
    try {
      rmdirSync(join(target, dir));
    } catch {
      // not empty, or not there
    }
  }
  return removed;
}

export function runUninstall(root: string): number {
  const target = checkTargets(root);
  if (readConfig(join(target, "package.json"))["name"] !== "qol-mini-runtime") {
    print(["Nothing of ours left. Nothing changed."]);
    return 0;
  }
  const cleaned = cleanConfig(join(root, ".claude"), SETTINGS, settingsWithout);
  const open = uninstallOpen(root);
  const removed = removeFiles(target);
  for (const relative of removed) row("removed", relative);
  if (removed.length > 0 || cleaned || open) print(["Done. Project hooks and plugin removed."]);
  return 0;
}
