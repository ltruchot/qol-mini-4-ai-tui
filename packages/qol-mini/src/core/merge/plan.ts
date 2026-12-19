import type { ConflictMode } from "../schema/conflict.ts";
import type { FileMap } from "../types.ts";
import type { PlanAction } from "./plan-file.ts";
import { files, action } from "../../io/job-files.ts";
import { skillJob } from "../../io/skill-job.ts";

export type PlanInput = {
  base: FileMap;
  theirs: FileMap;
  disk: FileMap;
  lockFiles: Record<string, string>;
  skip: string[];
  mode: ConflictMode;
};

// One action per path in base ∪ theirs ∪ disk, sorted
export function buildPlan(input: PlanInput): PlanAction[] {
  const { base, theirs, disk, ...options } = input;
  return skillJob(".", "update", {
    ...options,
    base: files(base),
    theirs: files(theirs),
    disk: files(disk),
  }).map(action);
}

export function summarize(plan: PlanAction[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const a of plan) out[a.kind] = (out[a.kind] ?? 0) + 1;
  return out;
}
