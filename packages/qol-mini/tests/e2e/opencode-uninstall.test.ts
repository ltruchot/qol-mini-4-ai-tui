import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "vite-plus/test";
import { kit, openDir } from "../helpers/kit.ts";
import { cleanup, tmpDir } from "../helpers/tmp.ts";

test("project install leaves commands alone", async () => {
  const target = await tmpDir();
  const dir = join(openDir(target), "commands");
  await mkdir(dir, { recursive: true });
  const file = join(dir, "kaizen.md");
  await writeFile(
    file,
    `---
description: Review this session's friction, update the TODO handoff, release /compact
---

Load the kaizen skill with the skill tool and follow it in full. $ARGUMENTS
`,
  );
  expect((await kit(target, ["install"])).out).not.toContain("removed       commands/kaizen.md");
  expect(existsSync(file)).toBe(true);
  await writeFile(file, "custom");
  await kit(target, ["install", "--replace"]);
  await kit(target, ["uninstall"]);
  expect(await readFile(file, "utf8")).toBe("custom");
  await cleanup(target);
});

test("uninstall removes the opencode files, empties the dirs, leaves cli.json alone", async () => {
  const target = await tmpDir();
  const dir = openDir(target);
  await kit(target, ["install", "--tab-state"]);
  const out = await kit(target, ["uninstall"]);
  expect(out.out).toContain("removed       plugins/qol-mini/tui.js");
  expect(out.out).not.toContain("commands/kaizen.md");
  expect(existsSync(join(dir, "plugins"))).toBe(false);
  expect(existsSync(join(dir, "commands"))).toBe(false);
  expect(existsSync(join(dir, "cli.json"))).toBe(false);

  const again = await kit(target, ["uninstall"]);
  expect(again.out).toContain("Nothing of ours left");
  expect(again.out).toContain("Nothing changed");
  await cleanup(target);
});
