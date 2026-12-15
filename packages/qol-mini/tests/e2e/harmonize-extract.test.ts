import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "vite-plus/test";
import { exists } from "../../src/io/fs.ts";
import { harm, repo } from "../helpers/harmony.ts";
import { cleanup } from "../helpers/tmp.ts";

test("explicit extraction keeps safety rules and code, refuses collisions and reverses", async () => {
  const example = "## Details\n```\n## Example\n```\n";
  const bullets = `- ${"Keep ".repeat(85)}this. Never touch \`A. B\`.\n`;
  const rules = `# Project\n${example}## Safety\n${bullets}## Links\nRead more.\n`;
  const dir = await repo({ "AGENTS.md": rules, "README.md": "Read CLAUDE.md" });
  const args = ["run", ".", "--extract", "1,3", "--reflow"];
  const file = join(dir, "AGENTS.md");
  const ref = join(dir, "AGENTS.reference.md");
  expect((await harm(dir, [...args, "--dry-run"])).out).toContain("move 3: Links");
  expect(await exists(ref)).toBe(false);
  expect((await harm(dir, args)).code).toBe(0);
  expect(await readFile(ref, "utf8")).toBe(`${example}## Links\nRead more.\n`);
  expect(await readFile(file, "utf8")).toContain("this.\n- Never touch `A. B`.");
  expect((await harm(dir, args)).code).toBe(1);
  expect((await harm(dir, ["undo"])).code).toBe(0);
  expect(await readFile(file, "utf8")).toBe(rules);
  expect(await exists(ref)).toBe(false);
  await cleanup(dir);
});

test("an already pure repo can opt in, other modes and slices leave references alone", async () => {
  const dir = await repo({ "AGENTS.md": "# Rules\n", "README.md": "See CLAUDE.md" });
  for (const flags of [["--only", "perm"], ["--rules", "bridge", "--dry-run"], []])
    expect((await harm(dir, [".", ...flags])).out).not.toContain("edit README.md");
  expect((await harm(dir, [".", "--references"])).code).toBe(0);
  expect(await readFile(join(dir, "README.md"), "utf8")).toBe("See AGENTS.md");
  await cleanup(dir);
});
