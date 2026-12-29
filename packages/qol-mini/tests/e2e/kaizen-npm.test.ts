import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { execa } from "execa";
import { expect, test } from "vite-plus/test";
import { cli } from "../helpers/cli.ts";
import { hook, kit } from "../helpers/kit.ts";
import { cleanup, tmpDir } from "../helpers/tmp.ts";

test("offline npm releases only the intended session inside a pnpm project", async () => {
  const root = await tmpDir("local kaizen ");
  const runtime = join(root, ".claude/qol-mini");
  const cwd = join(root, "sub folder");
  await mkdir(cwd);
  const devEngines = { packageManager: { name: "pnpm", onFail: "error" } };
  await writeFile(join(root, "package.json"), JSON.stringify({ devEngines }));
  await writeFile(join(root, "pnpm-workspace.yaml"), "minimumReleaseAge: 999999\n");
  expect((await kit(root, ["install", "--defaults"])).code).toBe(0);
  expect((await cli(root, ["install", "kaizen"])).code).toBe(0);
  const script = join(runtime, "hooks/precompact-kaizen.mjs");
  const gate = (dir: string): ReturnType<typeof hook> =>
    hook(script, [], JSON.stringify({ trigger: "manual", cwd: dir }));
  expect((await gate(cwd)).code).toBe(2);
  const run = await execa("npm", ["--prefix", runtime, "run", "release"], {
    cwd,
    env: { npm_config_offline: "true", npm_config_cache: join(root, "empty-cache") },
  });
  const token = (await hook(script, ["--token"], "", { cwd })).out.trim();
  expect(run.stdout).toContain(token);
  expect(existsSync(token)).toBe(true);
  expect((await gate(root)).code).toBe(2);
  expect((await gate(cwd)).code).toBe(0);
  expect((await gate(cwd)).code).toBe(2);
  await cleanup(root);
});
