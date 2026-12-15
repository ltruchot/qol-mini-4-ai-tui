import { lstat, readFile, realpath, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { KitError } from "../core/errors.ts";
import { hashBytes } from "../core/hash/file.ts";
import type { UndoOp } from "../core/schema/harmony.ts";
import type { Slots } from "./apply-intents.ts";
import { saveSlot } from "./backup.ts";
import type { Intent } from "./plan-types.ts";
import { put } from "./write.ts";

export const edit = (path: string, text: string, content: string): Intent => ({
  op: "edit",
  path,
  before: hashBytes(Buffer.from(text)),
  content,
});

export async function current(root: string, path: string): Promise<{ hash: string; mode: number }> {
  const base = await realpath(root);
  const file = join(base, path);
  if (path.split(/[\\/]/u).includes("..") || (await realpath(file)) !== file)
    throw new KitError(`unsafe edit path: ${path}`);
  const info = await lstat(file);
  if (!info.isFile()) throw new KitError(`not a regular file: ${path}`);
  return { hash: hashBytes(await readFile(file)), mode: info.mode & 0o777 };
}

export async function applyEdit(root: string, intent: Intent, slots: Slots): Promise<UndoOp> {
  const { path, before, content } = intent;
  const file = join(root, path);
  const bytes = Buffer.from(content ?? "");
  const hash = hashBytes(bytes);
  if (before === undefined) {
    await writeFile(file, bytes, { flag: "wx" });
    return { op: "edit", path, hash };
  }
  const original = await current(root, path);
  if (original.hash !== before) throw new KitError(`changed during harmonization: ${path}`);
  slots.next += 1;
  await saveSlot(root, slots.next, file);
  await put(file, bytes, original.mode);
  return { op: "edit", path, slot: slots.next, hash, mode: original.mode };
}
