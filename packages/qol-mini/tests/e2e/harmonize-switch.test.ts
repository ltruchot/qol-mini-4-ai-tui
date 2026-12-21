import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "vite-plus/test";
import { harm, put, repo } from "../helpers/harmony.ts";
import { cleanup } from "../helpers/tmp.ts";

const bad = "---\ndescription: task: details\n---\nBody\n";
const settings = JSON.stringify({ permissions: { allow: ["Bash(git:*)"] } });

test("check detects new permissions and reports invalid project YAML before any write", async () => {
  const dir = await repo({ "CLAUDE.md": "rules" });
  expect((await harm(dir, ["."])).code).toBe(0);
  await put(dir, { ".claude/settings.json": settings });
  expect((await harm(dir, ["check"])).code).toBe(1);
  await put(dir, { ".claude/commands/a.md": bad, ".claude/agents/b.md": bad });
  for (const flags of [["check"], [".", "--dry-run"], ["."]]) {
    const run = await harm(dir, [...flags, "--json"]);
    expect(run.code).not.toBe(0);
    expect(JSON.parse(run.out)).toMatchObject({
      conflicts: [expect.stringContaining("a.md:2:"), expect.stringContaining("b.md:2:")],
    });
  }
  expect((await harm(dir, [".", "--only", "perm"])).code).toBe(0);
  expect(await readFile(join(dir, "opencode.json"), "utf8")).toContain("git *");
  await cleanup(dir);
});

test("the GSD manifests protect both conversion directions even with --replace", async () => {
  const dir = await repo({
    "CLAUDE.md": "rules",
    ".claude/gsd-file-manifest.json": '{"version":"2","files":{"agents/a.md":"hash"}}',
    ".opencode/gsd-file-manifest.json": '{"version":"1","files":{"commands/b.md":"hash"}}',
    ".claude/agents/a.md": bad,
    ".opencode/commands/b.md": bad,
    ".claude/commands/b.md": "project",
    ".opencode/agents/a.md": "project",
  });
  for (const side of ["claude", "opencode"]) {
    const run = await harm(dir, [".", "--replace", "--from", side]);
    expect(run.code).toBe(0);
    expect(run.out).toContain("GSD: Claude Code 2, OpenCode 1");
    expect(await readFile(join(dir, ".claude/agents/a.md"), "utf8")).toBe(bad);
    expect(await readFile(join(dir, ".opencode/commands/b.md"), "utf8")).toBe(bad);
  }
  await cleanup(dir);
});
