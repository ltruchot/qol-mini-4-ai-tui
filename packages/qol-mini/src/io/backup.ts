import { join } from "node:path";
import { skillJob } from "./skill-job.ts";
import { cacheRoot } from "./cache.ts";
import { exists } from "./fs.ts";
import { type Paths, skillDir } from "./paths.ts";

// One private backup per skill in this checkout.
export function backupPath(p: Paths, name: string): string {
  return join(cacheRoot(p.root), "backup", name);
}

export function hasBackup(p: Paths, name: string): Promise<boolean> {
  return exists(backupPath(p, name));
}

// Copy the current skill dir to its backup slot, no-op when absent
export function snapshot(p: Paths, name: string): void {
  cacheRoot(p.root, true);
  skillJob(skillDir(p, name), "snapshot", { backup: backupPath(p, name) });
}

// Put the backup back in place through the same swap as every other write
export function restoreBackup(p: Paths, name: string): void {
  skillJob(skillDir(p, name), "restoreBackup", { backup: backupPath(p, name) });
}
