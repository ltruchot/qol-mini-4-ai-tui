import { existsSync } from "node:fs";
import { join } from "node:path";
import { execa } from "execa";
import { expect, test } from "vite-plus/test";
import { harm, repo } from "../helpers/harmony.ts";
import { cleanup } from "../helpers/tmp.ts";

test("a local support file keeps its entire skill private", async () => {
  const dir = await repo({
    ".gitignore": ".claude/skills/a/token",
    ".claude/skills/a/SKILL.md": "a",
    ".claude/skills/a/token": "private",
    ".claude/skills/b/SKILL.md": "b",
  });
  await execa("git", ["init", "-q"], { cwd: dir });
  const run = await harm(dir, ["."]);
  expect(run.code).toBe(0);
  expect(run.out).toContain("private skill kept in place: a");
  expect(existsSync(join(dir, ".agents/skills/a"))).toBe(false);
  expect(existsSync(join(dir, ".agents/skills/b/SKILL.md"))).toBe(true);
  await cleanup(dir);
});
