import { existsSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vite-plus/test";
import { harm, repo } from "../helpers/harmony.ts";
import { cleanup } from "../helpers/tmp.ts";

test("lSP inventory is advisory by default and absent from unrelated slices", async () => {
  const root = await repo({ "CLAUDE.md": "rules" });
  for (const flags of [["--dry-run"], ["--only", "rules,lsp"], ["check"]]) {
    const result = await harm(root, [...flags, "--json"]);
    expect(result.code).toBe(0);
    expect(JSON.parse(result.out)).toHaveProperty("lsp.0.language", "typescript");
  }
  const other = await harm(root, ["--only", "skills", "--json"]);
  expect(JSON.parse(other.out)).not.toHaveProperty("lsp");
  expect((await harm(root, ["--probe"])).code).not.toBe(0);
  expect((await harm(root, ["undo", "--only", "lsp"])).code).not.toBe(0);
  await cleanup(root);
});

test("lSP alone skips project planning, lock and writes", async () => {
  const root = await repo({ "CLAUDE.md": "rules", ".claude/qol-mini.lock.json": "{" });
  for (const flags of [[], ["check"]]) {
    const result = await harm(root, [...flags, "--only", "lsp", "--json"]);
    expect(result.code).toBe(0);
    expect(JSON.parse(result.out)).toMatchObject({ written: false, exit: 0 });
  }
  expect(existsSync(join(root, "AGENTS.md"))).toBe(false);
  await cleanup(root);
});

test("invalid user settings do not block a repository plan", async () => {
  const root = await repo({ ".home/settings.json": "{", "CLAUDE.md": "rules" });
  const result = await harm(root, ["--dry-run", "--json", "--user-lsp"]);
  expect(result.code).toBe(0);
  expect(JSON.parse(result.out)).toHaveProperty("lspError");
  expect((await harm(root, ["--only", "lsp"])).code).toBe(0);
  expect((await harm(root, ["--only", "lsp", "--user-lsp"])).code).not.toBe(0);
  await cleanup(root);
});
