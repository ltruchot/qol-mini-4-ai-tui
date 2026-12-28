import { existsSync, realpathSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, isAbsolute, join, relative, sep } from "node:path";

// Both agents can reach the Claude entry, including a link into .agents.
// Stop at the nearest checkout, including a worktree's .git file.
export function projectKaizen(cwd) {
  if (!cwd) return false;
  try {
    const start = realpathSync(cwd);
    let root = start;
    const home = realpathSync(homedir());
    while (root !== home && dirname(root) !== root) {
      if (existsSync(join(root, ".git"))) break;
      const parent = dirname(root);
      if (parent === home || dirname(parent) === parent) {
        root = start;
        break;
      }
      root = parent;
    }
    if (root === home || dirname(root) === root) return false;
    const config = process.env.CLAUDE_CONFIG_DIR;
    if (config && existsSync(config) && relative(realpathSync(config), join(root, ".claude")) === "") return false;
    const file = realpathSync(join(root, ".claude/skills/kaizen/SKILL.md"));
    const path = relative(root, file);
    return !isAbsolute(path) && path.split(sep)[0] !== ".." && statSync(file).isFile();
  } catch {
    return false;
  }
}
