import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { KitError } from "../core/errors.ts";
import { extract, REFERENCE } from "../core/harmonize/extract.ts";
import { references } from "../core/harmonize/references.ts";
import { reflow } from "../core/harmonize/reflow.ts";
import { edit } from "./apply-edit.ts";
import { adapt } from "./adapt.ts";
import { kind } from "./fs-info.ts";
import type { Intent, PlanOpts } from "./plan-types.ts";
import { referenceEdits } from "./reference-files.ts";

export async function planEdits(
  root: string,
  pure: boolean,
  intents: Intent[],
  opts: Partial<PlanOpts>,
  notes: string[],
  refs: boolean,
): Promise<void> {
  const spec = opts.extract;
  const explicit = spec !== undefined || opts.references === true || opts.reflow === true;
  if (!explicit && !refs && opts.adapt === undefined) return;
  if (!pure) {
    if (explicit || opts.adapt !== undefined)
      throw new KitError("editing rules needs pure mode and a rules file");
    return;
  }
  const path = "AGENTS.md";
  const source = intents.some((i) => i.op === "mv") ? "CLAUDE.md" : path;
  const merged = intents.find((i) => i.op === "write" && i.path === path);
  const text = merged?.content ?? (await readFile(join(root, source), "utf8"));
  let content = references(path, text);
  const edits = await referenceEdits(root);
  if (opts.adapt !== undefined) content = await adapt(root, opts.adapt, content, edits);
  if (spec !== undefined) {
    if ((await kind(join(root, REFERENCE))) !== "absent")
      throw new KitError(`--extract: ${REFERENCE} already exists`);
    const [kept, moved] = extract(content, spec, notes);
    intents.push({ op: "edit", path: REFERENCE, content: moved });
    content = kept;
  }
  if (opts.reflow === true) content = reflow(content);
  if (content !== text) intents.push(edit(path, text, content));
  intents.push(...edits);
}
