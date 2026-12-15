import { readFile } from "node:fs/promises";
import { hashBytes } from "../core/hash/file.ts";
import type { Artifact, Harmony, UndoOp } from "../core/schema/harmony.ts";
import { exists } from "../io/fs.ts";
import { rootJoin } from "./write.ts";
import { KitError } from "../core/errors.ts";
import { current } from "./apply-edit.ts";
import { loadSlot } from "./backup.ts";

// `edited`: changed since the run, left in place. `orphan`: replaced with no
// backup slot, left in place.
export type Action = "delete" | "restore" | "edited" | "orphan";
export type Step = { rel: string; art: Artifact; action: Action };
export type UndoPlan = { ops: UndoOp[]; steps: Step[] };

// What undo does, in order, read from disk with nothing written. A generated
// file edited since the run stays unless `replace`.
export async function planUndo(
  root: string,
  harmony: Harmony,
  replace: boolean,
): Promise<UndoPlan> {
  const steps: Step[] = [];
  for (const [rel, art] of Object.entries(harmony.artifacts).toReversed())
    steps.push({ rel, art, action: await actionOf(rootJoin(root, rel), art, replace) });
  const ops = harmony.ops.toReversed();
  const checked = new Map<string, string>();
  for (const op of ops) {
    if (op.op !== "edit") continue;
    const hash = checked.get(op.path) ?? (await current(root, op.path)).hash;
    if (!replace && hash !== op.hash)
      throw new KitError(`${op.path}: edited since harmonization; undo refused without --replace`);
    if (op.slot !== undefined) checked.set(op.path, hashBytes(await loadSlot(root, op.slot)));
  }
  return { ops, steps };
}

async function actionOf(file: string, art: Artifact, replace: boolean): Promise<Action> {
  const edited = (await exists(file)) && hashBytes(await readFile(file)) !== art.hash;
  if (edited && !replace) return "edited";
  if (art.created) return "delete";
  return art.slot === undefined ? "orphan" : "restore";
}
