import { existsSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { KitError } from "../core/errors.ts";
import { configDir } from "./config-dir.ts";
import { opencodeDir } from "../opencode/config-dir.ts";

const real = (dir: string): string => (existsSync(dir) ? realpathSync(dir) : resolve(dir));
const inside = (parent: string, dir: string): boolean => {
  const rel = relative(parent, dir);
  return !isAbsolute(rel) && rel.split(sep)[0] !== "..";
};

// An explicit path or a fallback to cwd can name the home directory.
export function requireProject(root: string): void {
  const dir = real(root);
  const home = real(homedir());
  const scopes = [
    configDir(),
    opencodeDir(),
    join(home, ".claude"),
    join(home, ".agents"),
    join(home, ".opencode"),
  ].flatMap((base) => [resolve(base), real(base)]);
  if (
    dir === dirname(dir) ||
    relative(home, dir) === "" ||
    scopes.some((base) => inside(base, dir) || inside(base, resolve(root)))
  )
    throw new KitError(
      "Skills are project-only. Choose a project outside user configuration directories.",
    );
  for (const name of [
    ".claude",
    ".agents",
    ".opencode",
    ".claude/skills",
    ".agents/skills",
    ".opencode/skills",
    ".opencode/skill",
  ]) {
    const target = resolve(root, name);
    const dest = real(join(dir, name));
    const shared = scopes.some(
      (base) => relative(base, target) === "" || relative(base, dest) === "",
    );
    if (!inside(dir, dest) || shared)
      throw new KitError(`Expected a project-local directory: ${target}`);
  }
}
