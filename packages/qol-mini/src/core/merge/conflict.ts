import type { ConflictMode } from "../schema/conflict.ts";
import { skillJob } from "../../io/skill-job.ts";

export type Resolution = { text: string; conflict: boolean; rej?: string };

// Resolve drifted text per conflict mode
export function resolveText(
  mode: ConflictMode,
  base: string | undefined,
  ours: string,
  theirs: string,
): Resolution {
  return skillJob(".", "merge", { mode, base, ours, theirs });
}

export const REJ_SUFFIX = ".qm-rej";
