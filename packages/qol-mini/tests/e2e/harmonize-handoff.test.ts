import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "vite-plus/test";
import { exists } from "../../src/io/fs.ts";
import { harm, repo, put } from "../helpers/harmony.ts";
import { cleanup } from "../helpers/tmp.ts";

test("a handoff is created exclusively, reversible and never replaces existing notes", async () => {
  const plan = [
    { path: "AGENTS.md", find: "# Rules", replace: "# Rules\nRead TODO.md" },
    { path: "TODO.md", find: null, replace: "# TODO\n" },
  ];
  const dir = await repo({ "AGENTS.md": "# Rules", "plan.json": JSON.stringify(plan) });
  const args = [".", "--adapt", "plan.json"];
  const todo = join(dir, "TODO.md");
  expect((await harm(dir, args)).code).toBe(0);
  expect(await readFile(todo, "utf8")).toBe("# TODO\n");
  expect((await harm(dir, ["undo"])).code).toBe(0);
  expect(await exists(todo)).toBe(false);
  await put(dir, { "TODO.md": "My notes" });
  expect((await harm(dir, args)).code).toBe(1);
  expect(await readFile(todo, "utf8")).toBe("My notes");
  expect(await readFile(join(dir, "AGENTS.md"), "utf8")).toBe("# Rules");
  await cleanup(dir);
});
