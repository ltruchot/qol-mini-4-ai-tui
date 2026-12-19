import { readdir } from "node:fs/promises";
import { exists } from "./fs.ts";
import type { Paths } from "./paths.ts";
import { skillJob } from "./skill-job.ts";

export function installedDirs(p: Paths): Promise<string[]> {
  return p.global ? listDirs(p.skills) : Promise.resolve(skillJob(p.root, "list"));
}

// Direct child dirs (symlinks included), sorted
export async function listDirs(dir: string): Promise<string[]> {
  if (!(await exists(dir))) return [];
  const entries = await readdir(dir, { withFileTypes: true });
  return entries
    .filter((e) => e.isDirectory() || e.isSymbolicLink())
    .map((e) => e.name)
    .toSorted();
}
