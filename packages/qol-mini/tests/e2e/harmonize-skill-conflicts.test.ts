import { existsSync } from "node:fs";
import { readlink, symlink } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "vite-plus/test";
import { harm, repo } from "../helpers/harmony.ts";
import { cleanup } from "../helpers/tmp.ts";

test("different scripts block all writes even under --replace", async () => {
  const dir = await repo({
    "CLAUDE.md": "rules",
    ".claude/skills/a/SKILL.md": "a",
    ".agents/skills/a/SKILL.md": "a",
    ".claude/skills/a/scripts/run": "one",
    ".agents/skills/a/scripts/run": "two",
  });
  const run = await harm(dir, [".", "--replace"]);
  expect(run.code).toBe(1);
  expect(run.out).toContain("different skill trees");
  expect(existsSync(join(dir, "AGENTS.md"))).toBe(false);
  expect((await harm(dir, [".", "--only", "rules"])).code).toBe(0);
  expect((await harm(dir, ["check"])).code).toBe(2);
  await cleanup(dir);
});

test("skills alone handle a reverse link and refuse an unrelated target", async () => {
  const dir = await repo({ ".claude/skills/a/SKILL.md": "a", ".agents/skills/.keep": "" });
  const source = join(dir, ".agents/skills/a");
  await symlink("../../.claude/skills/a", source, "dir");
  expect((await harm(dir, [".", "--only", "skills"])).code).toBe(0);
  expect((await harm(dir, ["check"])).code).toBe(0);
  expect((await harm(dir, ["undo"])).code).toBe(0);
  expect(await readlink(source)).toBe(join("..", "..", ".claude", "skills", "a"));
  await symlink("../../unknown", join(dir, ".claude/skills/b"), "dir");
  expect((await harm(dir, ["."])).code).toBe(1);
  expect(await readlink(source)).toBe(join("..", "..", ".claude", "skills", "a"));
  await cleanup(dir);
});
