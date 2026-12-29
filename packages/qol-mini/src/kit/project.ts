import { existsSync, lstatSync, realpathSync } from "node:fs";
import { join, resolve } from "node:path";
import { findRoot } from "../io/paths.ts";
import { requireProject } from "../io/require-project.ts";
import { fail } from "../io/ui.ts";

export const SETTINGS = "settings.local.json";

export function projectArgs(args: string[]): { root: string; flags: string[] } {
  const flags = [...args];
  const i = flags.indexOf("--project");
  if (i !== -1 && ((flags[i + 1] ?? "") === "" || flags[i + 1]?.startsWith("-") === true))
    fail("--project needs a directory");
  const dir = i === -1 ? findRoot(process.cwd()) : resolve(flags.splice(i, 2)[1] ?? ".");
  requireProject(dir);
  if (!existsSync(dir)) fail(`Project not found: ${dir}`);
  const root = realpathSync(dir);
  return { root, flags };
}

export function guard(root: string, names: string[]): void {
  for (const name of names) {
    let file = root;
    for (const part of name.split("/")) {
      file = join(file, part);
      if (lstatSync(file, { throwIfNoEntry: false })?.isSymbolicLink() === true)
        fail(`Refusing a symbolic link: ${file}`);
    }
  }
}
