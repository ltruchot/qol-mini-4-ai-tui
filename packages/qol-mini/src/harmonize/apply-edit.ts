import { lstat, readFile, realpath } from "node:fs/promises";
import { join } from "node:path";
import { KitError } from "../core/errors.ts";
import { hashBytes } from "../core/hash/file.ts";
import type { Intent } from "./plan-types.ts";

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
