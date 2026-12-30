import { existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "vite-plus/test";
import { harm, repo } from "../helpers/harmony.ts";
import { cleanup } from "../helpers/tmp.ts";

test("a preview before the project never writes to the project or cwd", async () => {
  const cwd = await repo({ "CLAUDE.md": "cwd" });
  const project = await repo({ ".claude/skills/demo/SKILL.md": "demo" });
  const result = await harm(cwd, ["--json", "--dry-run", project]);
  expect(result.code).toBe(0);
  expect(JSON.parse(result.out)).toMatchObject({ written: false, intents: [{ op: "share" }] });
  expect((await harm(cwd, ["--dry-run=true", project])).code).not.toBe(0);
  for (const dir of [cwd, project]) {
    expect(existsSync(join(dir, ".claude/qol-mini.lock.json"))).toBe(false);
    expect(existsSync(join(dir, "AGENTS.md"))).toBe(false);
    expect(existsSync(join(dir, ".agents"))).toBe(false);
    await cleanup(dir);
  }
});

test("a stale staged glob blocks sharing and fails check after migration", async () => {
  const project = await repo({ ".claude/skills/demo/SKILL.md": "demo" });
  const hook = join(project, "lefthook.yml");
  const stale = 'glob: ".claude/skills/**/*.md"';
  await writeFile(hook, stale);
  const blocked = await harm(project, ["--only", "skills"]);
  expect(blocked.code).not.toBe(0);
  expect(blocked.out).toContain("lefthook.yml:1");
  const check = await harm(project, ["check", "--json"]);
  expect(check.code).toBe(2);
  expect(JSON.parse(check.out)).toMatchObject({ harmonized: false, exit: 2 });
  expect(existsSync(join(project, ".agents"))).toBe(false);
  await writeFile(hook, 'glob: ".agents/skills/**/*.md"');
  expect((await harm(project, ["--only", "skills"])).code).toBe(0);
  await writeFile(hook, stale);
  expect((await harm(project, ["check"])).code).not.toBe(0);
  await cleanup(project);
});
