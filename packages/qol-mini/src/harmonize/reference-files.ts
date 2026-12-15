import { lstat, readFile, readdir, realpath } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { exists } from "../io/fs.ts";
import { KitError } from "../core/errors.ts";
import { references } from "../core/harmonize/references.ts";
import { edit } from "./apply-edit.ts";
import type { Intent } from "./plan-types.ts";

// Git filters tracked files for the literal first. Without an index, limit
// discovery to root Markdown files rather than walking an unbounded tree.
async function candidates(root: string): Promise<string[]> {
  const run = spawnSync("git", ["-C", root, "grep", "-IlzF", "-e", "CLAUDE.md", "--", "."], {
    encoding: "utf8",
    maxBuffer: 8 * 1024 * 1024,
  });
  if (run.status === 0 || run.status === 1) return run.stdout.split("\0").filter(Boolean);
  if (run.error !== undefined && !("code" in run.error && run.error.code === "ENOENT"))
    throw new KitError(run.error.message);
  return (await readdir(root)).filter((name) => /\.mdx?$/iu.test(name));
}

export async function referenceEdits(root: string): Promise<Intent[]> {
  const edits: Intent[] = [];
  const base = await realpath(root);
  for (const path of await candidates(root)) {
    if (
      /^(?:AGENTS|CLAUDE)\.md$/u.test(path) ||
      /(?:^|\/)(?:\.|node_modules\/|vendor\/|dist\/|CLAUDE\.md$)/u.test(path)
    )
      continue;
    const file = join(base, path);
    if (await scoped(base, dirname(file))) continue;
    const info = await lstat(file);
    if (!info.isFile() || info.size > 4_194_304 || (await realpath(file)) !== file) continue;
    const bytes = await readFile(file);
    const text = bytes.toString("utf8");
    if (text.includes("\0") || !Buffer.from(text).equals(bytes)) continue;
    const next = references(path, text);
    if (next !== text) edits.push(edit(path, text, next));
  }
  return edits;
}

async function scoped(root: string, dir: string): Promise<boolean> {
  for (let here = dir; here !== root; here = dirname(here))
    if (await exists(join(here, "CLAUDE.md"))) return true;
  return false;
}
