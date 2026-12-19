import { skillJob } from "../../io/skill-job.ts";

export type FileClass = "same" | "drift" | "missing" | "extra" | "removed";

// lock = hash at install, disk = now, theirs = upstream render
export function classifyFile(lock?: string, disk?: string, theirs?: string): FileClass {
  return skillJob(".", "classify", { lock, disk, theirs });
}
