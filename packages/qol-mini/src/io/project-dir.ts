import type { LockFile } from "../core/schema/lock.ts";
import { skillJob } from "./skill-job.ts";

export function editPath(root: string, requested: string, lock: LockFile): string {
  return skillJob(root, "edit", { requested, managed: Object.keys(lock.skills) });
}

export function missingAlias(root: string, name: string): boolean {
  return skillJob(root, "lookup", { name }).missing;
}

export function projectDir(root: string, name: string): string {
  return skillJob(root, "lookup", { name }).dir;
}
