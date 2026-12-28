import { existsSync } from "node:fs";
import { mkdir, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "vite-plus/test";
import { cli, project } from "../helpers/cli.ts";
import { cleanup } from "../helpers/tmp.ts";

test("global requests fail without falling back to the current project", async () => {
  const root = await project("bank-v1");
  for (const command of ["list", "install", "update", "remove", "check", "outdated"]) {
    const result = await cli(root, [command, "--global"]);
    expect(result.code).toBe(1);
    expect(result.out).toContain("project-only");
    expect((await cli(root, [command, "--help"])).out).not.toContain("--global");
  }
  expect(existsSync(join(root, ".claude"))).toBe(false);
  expect(existsSync(join(root, ".home"))).toBe(false);
  await cleanup(root);
});

test("a personal namesake never enters project reports", async () => {
  const root = await project("bank-v1");
  const personal = join(root, ".home/skills/hello");
  await mkdir(personal, { recursive: true });
  await writeFile(join(personal, "SKILL.md"), "private");
  const env = { QOL_MINI_ANSWER_PROJECT_NAME: "Acme" };
  expect((await cli(root, ["install", "hello", "-y"], env)).code).toBe(0);
  const check = await cli(root, ["check", "--frozen"]);
  expect(check.code).toBe(0);
  expect(check.out).not.toContain("shadows");
  expect((await cli(root, ["list", join(root, ".home")])).code).toBe(1);
  const config = { CLAUDE_CONFIG_DIR: join(root, ".claude") };
  expect((await cli(root, ["list"], config)).code).toBe(1);
  const alias = join(root, "alias");
  await symlink(root, alias, "junction");
  const linked = { CLAUDE_CONFIG_DIR: join(alias, ".claude") };
  expect((await cli(root, ["list"], linked)).code).toBe(1);
  expect((await cli(root, ["list"], { HOME: root, USERPROFILE: root })).code).toBe(1);
  await cleanup(root);
});
