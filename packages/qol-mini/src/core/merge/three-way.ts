import { resolveText } from "./conflict.ts";

export type MergeResult = { text: string; conflict: boolean };

// base = old render, ours = disk, theirs = new render
export function mergeThreeWay(base: string, ours: string, theirs: string): MergeResult {
  return resolveText("inline", base, ours, theirs);
}

// All three markers must be present, a doc quoting one marker is not a conflict
export function hasConflictMarkers(text: string): boolean {
  return /^<{7} /m.test(text) && /^={7}$/m.test(text) && /^>{7} /m.test(text);
}
