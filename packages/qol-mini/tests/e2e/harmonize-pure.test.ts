import { exists } from "../../src/io/fs.ts";
import { join } from "node:path";
import { stripVTControlCharacters } from "node:util";
import { expect, test } from "vite-plus/test";
import { harm, repo } from "../helpers/harmony.ts";
import { cleanup } from "../helpers/tmp.ts";

const FILES = { "CLAUDE.md": "# Rules\n", ".claude/settings.json": "{}" };

test("dry run writes nothing", async () => {
  const dir = await repo(FILES);
  const run = await harm(dir, [".", "--dry-run"]);
  expect(run.code).toBe(0);
  expect(run.out).toContain("mv CLAUDE.md -> AGENTS.md");
  expect(await exists(join(dir, "AGENTS.md"))).toBe(false);
  expect(await exists(join(dir, "opencode.json"))).toBe(false);
  await cleanup(dir);
});

test("a pure repo stays put, a repo with no rules file says so", async () => {
  const pure = await repo({ "AGENTS.md": "# Rules\n" });
  const run = await harm(pure, ["."]);
  expect(run.code).toBe(0);
  expect(run.out).toContain("nothing to do");
  expect((await harm(pure, ["check"])).code).toBe(0);
  expect(await exists(join(pure, ".claude/qol-mini.lock.json"))).toBe(false);
  await cleanup(pure);
  const lock = '{"version":1,"skills":{}}';
  const empty = await repo({ ".claude/qol-mini.lock.json": lock });
  const note = await harm(empty, ["."]);
  expect(note.code).toBe(0);
  expect(note.out).toContain("rules: no rules file, nothing renamed");
  const check = await harm(empty, ["check", "--json"]);
  expect(check.code).toBe(0);
  expect(JSON.parse(check.out)).toMatchObject({ harmonized: true, rows: [], exit: 0 });
  await cleanup(empty);
});

test("check reports pending rules without a lock", async () => {
  const dir = await repo({ "CLAUDE.md": "# R\n" });
  const run = await harm(dir, ["check"]);
  expect(run.code).toBe(1);
  expect(run.out).toContain("not harmonized");
  expect(stripVTControlCharacters(run.out)).toContain("CLAUDE.md: update available");
  await cleanup(dir);
});
