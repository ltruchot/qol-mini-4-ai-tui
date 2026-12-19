import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "vite-plus/test";
import { harm, repo } from "../helpers/harmony.ts";
import { cleanup } from "../helpers/tmp.ts";

test("adapt combines reference repairs and extraction into one reversible plan", async () => {
  const skill = ".claude/skills/example/SKILL.md";
  const changes = [
    { path: "AGENTS.md", find: "Details", replace: "## Details" },
    { path: "README.md", find: "AGENTS.md link", replace: "AGENTS.md rules" },
    { path: skill, find: "when_to_use", replace: "description" },
  ];
  const dir = await repo({
    "CLAUDE.md": "# A\nDetails\nInfo",
    "README.md": "CLAUDE.md link",
    [skill]: "when_to_use: Example",
    "plan.json": JSON.stringify(changes),
  });
  const args = [".", "--adapt", "plan.json", "--extract", "1"];
  const read = (file: string): Promise<string> => readFile(join(dir, file), "utf8");
  expect((await harm(dir, [...args, "--dry-run"])).code).toBe(0);
  expect(await read(skill)).toBe("when_to_use: Example");
  expect((await harm(dir, args)).code).toBe(0);
  expect(await read("AGENTS.reference.md")).toBe("## Details\nInfo");
  expect(await read("README.md")).toBe("AGENTS.md rules");
  expect(await read(skill)).toBe("description: Example");
  expect((await harm(dir, ["undo"])).code).toBe(0);
  expect(await read("README.md")).toBe("CLAUDE.md link");
  expect(await read(skill)).toBe("when_to_use: Example");
  await cleanup(dir);
});

test("adapt refuses ambiguous and stale plans before moving files", async () => {
  const changes = [{ path: "AGENTS.md", find: "word", replace: "rule" }];
  const dir = await repo({ "CLAUDE.md": "word word", "plan.json": JSON.stringify(changes) });
  expect((await harm(dir, [".", "--adapt", "plan.json"])).code).toBe(1);
  expect(await readFile(join(dir, "CLAUDE.md"), "utf8")).toBe("word word");
  await cleanup(dir);
});
