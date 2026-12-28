import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { LOCAL_FILE } from "../core/schema/local.ts";
import { projectDir } from "./project-dir.ts";
import { requireProject } from "./require-project.ts";

export const LOCK_FILE = "qol-mini.lock.json";
export const CLAUDE_DIR = ".claude";
export const SKILLS_DIR = "skills";

export type Paths = {
  root: string;
  claude: string;
  skills: string;
  lock: string;
  local: string;
  claudeGitignore: string;
};

// Walk up until .git, else cwd
export function findRoot(cwd: string): string {
  let dir = cwd;
  for (;;) {
    if (existsSync(join(dir, ".git"))) return dir;
    const parent = dirname(dir);
    if (parent === dir) return cwd;
    dir = parent;
  }
}

export function paths(root: string): Paths {
  requireProject(root);
  const claude = join(root, CLAUDE_DIR);
  return {
    root,
    claude,
    skills: join(claude, SKILLS_DIR),
    lock: join(claude, LOCK_FILE),
    local: join(claude, LOCAL_FILE),
    claudeGitignore: join(claude, ".gitignore"),
  };
}

export function skillDir(p: Paths, name: string): string {
  return projectDir(p.root, name);
}
