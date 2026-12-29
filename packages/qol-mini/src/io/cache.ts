import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { guard } from "../kit/project.ts";

// Reads and previews must not create a directory.
export function cacheRoot(root: string, create = false): string {
  const rel = ".claude/.qol-mini-cache";
  guard(root, [
    rel,
    `${rel}/.gitignore`,
    `${rel}/templates`,
    `${rel}/backup`,
    `${rel}/harmony`,
    `${rel}/catalog.json`,
  ]);
  const dir = join(root, rel);
  if (create) {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    const ignore = join(dir, ".gitignore");
    if (!existsSync(ignore)) writeFileSync(ignore, "*\n", { flag: "wx" });
  }
  return dir;
}
