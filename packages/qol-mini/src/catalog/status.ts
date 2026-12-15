import { SHA40 } from "../core/schema/sha.ts";
import { hashTree } from "../core/hash/tree.ts";
import { stableJson } from "../core/lock/sort.ts";
import type { LockEntry } from "../core/schema/lock.ts";
import type { Status } from "../core/status/buckets.ts";
import { computeStatus } from "../core/status/compute.ts";
import type { FileMap } from "../core/types.ts";
import type { Pin } from "./schema.ts";

export function externalStatus(
  pin: Pin | undefined,
  entry: LockEntry,
  disk: FileMap | null,
  frozen: boolean,
): Status[] {
  const statuses: Status[] = computeStatus({ entry, disk }).filter((s) => s !== "ok");
  if (
    disk !== null &&
    !statuses.includes("drift") &&
    stableJson(hashTree(disk).files) !== stableJson(entry.files)
  )
    statuses.push("tamper");
  if (
    entry.sourceType !== "github" ||
    !SHA40.test(entry.sha) ||
    entry.ref !== entry.sha ||
    entry.templateHash !== entry.renderedHash
  )
    statuses.push("tamper");
  else if (pin === undefined) statuses.push("unverified");
  else if (pin.repository !== entry.source || pin.directory !== entry.skillPath)
    statuses.push("wrong-ref");
  else if (pin.sha === entry.sha) {
    if (entry.templateHash !== pin.tree) statuses.push("tamper");
  } else if (pin.history?.[entry.sha] !== entry.templateHash) statuses.push("unverified");
  else if (!frozen) statuses.push("update");
  return statuses.length === 0 ? ["ok"] : statuses;
}
