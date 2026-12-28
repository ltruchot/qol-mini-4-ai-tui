import { mkdir, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "vite-plus/test";
import { projectKaizen } from "../../opencode/project.js";
import { localKaizen } from "../helpers/kaizen.ts";
import { hook } from "../helpers/kit.ts";
import { cleanup, tmpDir } from "../helpers/tmp.ts";

test("kaizen follows a shared project link and rejects a personal link", async () => {
  const home = await tmpDir();
  const root = join(home, "repo");
  const skills = join(root, ".claude/skills");
  await mkdir(skills, { recursive: true });
  await localKaizen(home);
  await symlink(join(home, ".claude/skills/kaizen"), join(skills, "kaizen"), "dir");
  expect(projectKaizen(root)).toBe(false);
  const other = join(home, "other");
  await mkdir(join(other, ".claude/skills"), { recursive: true });
  await mkdir(join(other, ".agents/skills/kaizen"), { recursive: true });
  await writeFile(join(other, ".agents/skills/kaizen/SKILL.md"), "# Kaizen");
  await symlink("../../.agents/skills/kaizen", join(other, ".claude/skills/kaizen"), "dir");
  expect(projectKaizen(other)).toBe(true);
  await cleanup(home);
});

test("a personal kaizen cannot block compaction or trigger a reminder", async () => {
  const home = await tmpDir();
  await localKaizen(home);
  const dir = join(home, "repo");
  await mkdir(join(dir, ".git"), { recursive: true });
  await writeFile(join(dir, "TODO.md"), "handoff");
  const env = { HOME: home, USERPROFILE: home };
  const data = JSON.stringify({ cwd: dir, trigger: "manual" });
  expect((await hook("precompact-kaizen", [], data, { env })).code).toBe(0);
  const reminder = await hook("precompact-kaizen", ["--after-compact"], data, { env });
  expect(reminder.out).toBe("");
  expect(projectKaizen(dir)).toBe(false);
  await localKaizen(dir);
  const nested = join(dir, "nested");
  await mkdir(nested);
  expect(projectKaizen(nested)).toBe(true);
  await writeFile(join(nested, ".git"), "gitdir: worktree");
  expect(projectKaizen(nested)).toBe(false);
  await cleanup(home);
});
