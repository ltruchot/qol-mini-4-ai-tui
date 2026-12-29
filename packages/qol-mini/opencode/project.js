import { existsSync, lstatSync, realpathSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, isAbsolute, join, relative, sep } from "node:path";

// Both agents can reach the Claude entry, including a link into .agents.
// Stop at the nearest checkout, including a worktree's .git file.
export function runtimeDir(cwd) {
    if (!cwd) throw new Error("Missing session directory");
    const start = existsSync(cwd) ? realpathSync(cwd) : cwd;
    let root = start;
    const home = existsSync(homedir()) ? realpathSync(homedir()) : homedir();
    while (root !== home && dirname(root) !== root) {
      if (existsSync(join(root, ".git")) || existsSync(join(root, ".claude/qol-mini/package.json"))) break;
      const parent = dirname(root);
      if (parent === home || dirname(parent) === parent) {
        root = start;
        break;
      }
      root = parent;
    }
    if (root === home || dirname(root) === root) throw new Error("Expected a project");
    const config = process.env.CLAUDE_CONFIG_DIR;
    if (config && existsSync(config) && relative(realpathSync(config), join(root, ".claude")) === "") throw new Error("User configuration is out of scope");
    const dir = join(root, ".claude/qol-mini");
    for (const f of [join(root, ".claude"), dir, join(dir, "state")])
      if (lstatSync(f, {throwIfNoEntry:false})?.isSymbolicLink()) throw new Error("Expected a project directory");
    return dir;
}

export function projectKaizen(cwd) {
  try {
    const root = dirname(dirname(runtimeDir(cwd)));
    const file = realpathSync(join(root, ".claude/skills/kaizen/SKILL.md"));
    const path = relative(root, file);
    return !isAbsolute(path) && path.split(sep)[0] !== ".." && statSync(file).isFile();
  } catch {
    return false;
  }
}
