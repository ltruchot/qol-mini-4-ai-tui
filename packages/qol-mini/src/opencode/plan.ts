import { join } from "node:path";
import { diff, type Diff } from "../kit/diff.ts";
import { openPayloads } from "./payloads.ts";

export type OpenPlan = { target: string; d: Diff; wanted: Map<string, Buffer> };

export async function planOpen(root: string): Promise<OpenPlan> {
  const target = join(root, ".opencode");
  const wanted = await openPayloads();
  return { target, d: diff(target, wanted), wanted };
}

export function openIdle(p: OpenPlan): boolean {
  return p.d.create.length === 0 && p.d.clash.length === 0;
}
