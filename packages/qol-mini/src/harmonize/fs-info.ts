import { exists } from "../io/fs.ts";
import { lstat, readdir, readFile } from "node:fs/promises";
import type { FileKind } from "../core/harmonize/rules.ts";

// Small fs questions the detector asks. A broken symlink is a symlink:
// lstat never follows, so a dangling CLAUDE.md still reads as one.
export async function kind(file: string): Promise<FileKind> {
  try {
    return (await lstat(file)).isSymbolicLink() ? "symlink" : "file";
  } catch {
    return "absent";
  }
}

export async function mds(dir: string, group: string, reserved: string[]): Promise<string[]> {
  if (!(await exists(dir))) return [];
  return (await readdir(dir))
    .filter((n) => n.endsWith(".md") && !reserved.includes(`${group}/${n}`))
    .toSorted();
}

export async function dirs(dir: string): Promise<string[]> {
  if (!(await exists(dir))) return [];
  return (await readdir(dir, { withFileTypes: true }))
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .toSorted();
}

// Hook event names from a settings file, empty on a parse error
export async function hookEvents(file: string): Promise<string[]> {
  if (!(await exists(file))) return [];
  try {
    const hooks =
      (JSON.parse(await readFile(file, "utf8")) as { hooks?: Record<string, unknown> }).hooks ?? {};
    return Object.keys(hooks);
  } catch {
    return [];
  }
}
