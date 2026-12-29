import { join } from "node:path";
import type { FileMap } from "../core/types.ts";
import { cacheRoot } from "./cache.ts";
import { exists, readTree, writeTree } from "./fs.ts";

// Raw templates by template hash, base for 3-way merges
export function templatePath(root: string, hash: string, create = false): string {
  return join(cacheRoot(root, create), "templates", hash);
}

export async function putTemplate(root: string, hash: string, files: FileMap): Promise<void> {
  const dir = templatePath(root, hash, true);
  if (!(await exists(dir))) await writeTree(dir, files);
}

export async function getTemplate(root: string, hash: string): Promise<FileMap | null> {
  const dir = templatePath(root, hash);
  return (await exists(dir)) ? readTree(dir) : null;
}
