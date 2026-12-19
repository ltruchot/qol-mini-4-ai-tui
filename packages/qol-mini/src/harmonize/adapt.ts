import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { changes, substitute } from "../core/harmonize/adapt.ts";
import { KitError } from "../core/errors.ts";
import { readLock } from "../io/lock.ts";
import { paths } from "../io/paths.ts";
import { editPath } from "../io/project-dir.ts";
import { current, edit } from "./apply-edit.ts";
import { kind } from "./fs-info.ts";
import type { Intent } from "./plan-types.ts";

export async function adapt(
  root: string,
  file: string,
  rules: string,
  edits: Intent[],
): Promise<string> {
  const lock = await readLock(paths(root));
  let result = rules;
  const plan = changes.parse(JSON.parse(await readFile(file, "utf8")));
  const handoff = plan.filter((c) => c.path === "TODO.md");
  if (
    handoff.length > 1 ||
    (handoff.length === 1 && (await kind(join(root, "TODO.md"))) !== "absent")
  )
    throw new KitError("--adapt: TODO.md already exists or requested twice");
  for (const { path: requested, find, replace } of plan) {
    const path = editPath(root, requested, lock);
    if (find === null) {
      edits.push({ op: "edit", path, content: replace });
      continue;
    }
    if (path === "AGENTS.md") {
      result = substitute(result, find, replace, path);
      continue;
    }
    let intent = edits.find((i) => i.path === path);
    if (intent === undefined) {
      await current(root, path);
      const bytes = await readFile(join(root, path));
      const text = bytes.toString("utf8");
      if (!Buffer.from(text).equals(bytes)) throw new KitError(`--adapt: invalid UTF-8 in ${path}`);
      intent = edit(path, text, text);
      edits.push(intent);
    }
    intent.content = substitute(intent.content ?? "", find, replace, path);
  }
  return result;
}
