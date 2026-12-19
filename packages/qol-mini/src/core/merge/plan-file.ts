import type { FileEntry } from "../types.ts";

export type ActionKind = "write" | "merge" | "conflict" | "delete" | "keep";
export type PlanAction = {
  rel: string;
  kind: ActionKind;
  entry?: FileEntry | undefined;
  rej?: Buffer | undefined;
  reason?: string | undefined;
};
