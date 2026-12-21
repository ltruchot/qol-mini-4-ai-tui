import { rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { execa } from "execa";
import { expect, test } from "vite-plus/test";
import { harm, repo } from "../helpers/harmony.ts";
import { cleanup } from "../helpers/tmp.ts";

test("check reports clone gaps without disclosing local values or staging files", async () => {
  const root = await repo({
    "AGENTS.md": "rules",
    ".gitignore": ".opencode/opencode.json\n.claude/settings.local.json\n",
    ".opencode/opencode.json": JSON.stringify({ directory: "/Users/example/fixture" }),
    ".claude/settings.local.json": "{}",
    ".claude/skills/demo/SKILL.md": "demo",
  });
  await rm(join(root, ".git"), { recursive: true });
  const git = async (...args: string[]): Promise<string> =>
    (await execa("git", args, { cwd: root })).stdout;
  await git("init", "-q");
  expect((await harm(root, [".", "--only", "skills"])).code).toBe(0);
  const before = await harm(root, ["check", "--json"]);
  expect(before.out).toContain(".opencode/opencode.json: ignored by Git");
  expect(before.out).toContain("machine-specific");
  expect(before.out).toContain(".agents/skills/demo: untracked");
  expect(before.out).toContain(".claude/skills/demo: untracked");
  expect(before.out).not.toContain("example/fixture");
  expect(before.out).not.toContain("settings.local.json");
  expect(await git("ls-files")).toBe("");
  await writeFile(join(root, ".opencode/opencode.json"), "{}");
  await writeFile(join(root, ".gitignore"), ".claude/settings.local.json\n");
  await git("add", ".");
  expect((await harm(root, ["check"])).out).toContain("uncommitted change");
  await git("-c", "user.name=test", "-c", "user.email=test", "commit", "-qm", "fixture");
  expect(JSON.parse((await harm(root, ["check", "--json"])).out)).toMatchObject({ warnings: [] });
  await cleanup(root);
});
