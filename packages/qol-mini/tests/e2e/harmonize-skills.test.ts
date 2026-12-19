import { existsSync } from "node:fs";
import { lstat, readFile, readlink, unlink } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "vite-plus/test";
import { harm, repo } from "../helpers/harmony.ts";
import { cleanup } from "../helpers/tmp.ts";

test("the default run shares both roots, deduplicates, repairs and undoes", async () => {
  const dir = await repo({
    "CLAUDE.md": "rules",
    ".claude/skills/a/SKILL.md": "a",
    ".agents/skills/b/SKILL.md": "b",
    ".agents/skills/c/SKILL.md": "c",
    ".claude/skills/c/SKILL.md": "c",
    "pkg/.claude/skills/d/SKILL.md": "d",
  });
  const alias = (name: string): string => join(dir, ".claude/skills", name);
  expect((await harm(dir, [".", "--dry-run"])).out).toContain("share (both)");
  expect(existsSync(alias("b"))).toBe(false);
  expect((await harm(dir, ["."])).code).toBe(0);
  for (const name of ["a", "b", "c"]) {
    expect(await readlink(alias(name))).toBe(join("..", "..", ".agents", "skills", name));
    expect(await readFile(join(alias(name), "SKILL.md"), "utf8")).toBe(name);
  }
  expect((await harm(dir, ["."])).out).toContain("already harmonized");
  expect((await harm(dir, ["check"])).code).toBe(0);
  await unlink(alias("a"));
  expect((await harm(dir, ["check"])).code).toBe(1);
  expect((await harm(dir, ["."])).code).toBe(0);
  expect((await harm(dir, ["undo"])).code).toBe(0);
  expect((await lstat(alias("a"))).isDirectory()).toBe(true);
  expect(existsSync(alias("b"))).toBe(false);
  expect((await lstat(alias("c"))).isDirectory()).toBe(true);
  expect(existsSync(join(dir, "pkg/.claude/skills/d/SKILL.md"))).toBe(true);
  await cleanup(dir);
});
