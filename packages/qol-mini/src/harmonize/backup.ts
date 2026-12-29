import { join } from "node:path";
import { cacheRoot } from "../io/cache.ts";

// One backup store per project: slots hold the bytes each
// written file had before a run, numbered the way the lock references them.
export function storeDir(root: string, create = false): string {
  return join(cacheRoot(root, create), "harmony");
}
