import type { FileEntry, FileMap } from "../core/types.ts";
import type { PlanAction } from "../core/merge/plan-file.ts";

type WireFile = { bytes: string; mode: number };
export type WireAction = Omit<PlanAction, "entry" | "rej"> & { entry?: WireFile; rej?: string };

function wire(entry: FileEntry): WireFile {
  return { bytes: entry.bytes.toString("base64"), mode: entry.mode };
}

export function wireAction({ entry, rej, ...rest }: PlanAction): WireAction {
  return {
    ...rest,
    ...(entry && { entry: wire(entry) }),
    ...(rej && { rej: rej.toString("base64") }),
  };
}

export function files(input: FileMap): Record<string, WireFile> {
  return Object.fromEntries([...input].map(([rel, entry]) => [rel, wire(entry)]));
}

export function action({ entry, rej, ...rest }: WireAction): PlanAction {
  return {
    ...rest,
    ...(entry && { entry: { bytes: Buffer.from(entry.bytes, "base64"), mode: entry.mode } }),
    ...(rej !== undefined && { rej: Buffer.from(rej, "base64") }),
  };
}
