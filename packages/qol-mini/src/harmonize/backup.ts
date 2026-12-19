import { createHash } from "node:crypto";
import { join } from "node:path";
import { cacheRoot } from "../io/cache.ts";

// One backup store per project, outside the repo: slots hold the bytes each
// written file had before a run, numbered the way the lock references them.
export function storeDir(root: string): string {
  const id = createHash("sha256").update(root).digest("hex").slice(0, 16);
  return join(cacheRoot(), "harmony", id);
}
