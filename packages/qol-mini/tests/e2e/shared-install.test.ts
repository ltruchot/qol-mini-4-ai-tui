import { existsSync } from "node:fs";
import { readlink, unlink } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "vite-plus/test";
import { cli, project } from "../helpers/cli.ts";
import { harm } from "../helpers/harmony.ts";
import { cleanup } from "../helpers/tmp.ts";

test("install, repair, update and remove operate on one project tree", async () => {
  const dir = await project("bank-v1");
  const env = { QOL_MINI_ANSWER_PROJECT_NAME: "Acme", XDG_CACHE_HOME: join(dir, ".cache") };
  const alias = join(dir, ".claude/skills/hello");
  const source = join(dir, ".agents/skills/hello");
  expect((await cli(dir, ["install", "hello"], env)).code).toBe(0);
  expect(await readlink(alias)).toBe(join("..", "..", ".agents", "skills", "hello"));
  expect(existsSync(join(alias, "SKILL.md"))).toBe(true);
  expect(existsSync(join(source, "SKILL.md"))).toBe(true);
  await unlink(alias);
  expect((await cli(dir, ["check", "--frozen"], env)).code).toBe(2);
  expect((await harm(dir, ["."])).code).toBe(0);
  expect((await cli(dir, ["update"], env)).code).toBe(0);
  expect(await readlink(alias)).toBe(join("..", "..", ".agents", "skills", "hello"));
  expect((await cli(dir, ["check", "--frozen"], env)).code).toBe(0);
  expect((await cli(dir, ["remove", "hello"], env)).code).toBe(0);
  expect(existsSync(source)).toBe(false);
  await expect(readlink(alias)).rejects.toMatchObject({ code: "ENOENT" });
  expect((await harm(dir, ["undo"])).code).toBe(0);
  await cleanup(dir);
});
