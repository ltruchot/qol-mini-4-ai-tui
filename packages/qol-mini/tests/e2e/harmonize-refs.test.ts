import { chmod, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { execa } from "execa";
import { expect, test } from "vite-plus/test";
import { harm, repo } from "../helpers/harmony.ts";
import { cleanup } from "../helpers/tmp.ts";

test("pure rewrites root references, checks new ones and undoes without losing edits", async () => {
  const script = "# See CLAUDE.md\ncat CLAUDE.md\n";
  const dir = await repo({
    "CLAUDE.md": "Rules in CLAUDE.md\n",
    "docs/start.md": "[read](../CLAUDE.md#rules)\r\n",
    "child/CLAUDE.md": "local",
    "child/read.md": "CLAUDE.md",
    run: script,
  });
  const run = join(dir, "run");
  await chmod(run, 0o755);
  const mode = (await stat(run)).mode;
  await execa("git", ["init", "-q"], { cwd: dir });
  await execa("git", ["add", "."], { cwd: dir });
  const dry = await harm(dir, ["run", ".", "--dry-run", "--json"]);
  expect(dry.out).toContain("docs/start.md");
  expect(dry.out).not.toContain("Rules in");
  expect(await readFile(run, "utf8")).toBe(script);
  expect((await harm(dir, ["run"])).code).toBe(0);
  expect(await readFile(join(dir, "AGENTS.md"), "utf8")).toBe("Rules in AGENTS.md\n");
  expect(await readFile(join(dir, "docs/start.md"), "utf8")).toBe("[read](../AGENTS.md#rules)\r\n");
  expect(await readFile(join(dir, "child/read.md"), "utf8")).toBe("CLAUDE.md");
  expect(await readFile(run, "utf8")).toBe("# See AGENTS.md\ncat CLAUDE.md\n");
  expect((await stat(run)).mode).toBe(mode);
  expect((await harm(dir, ["."])).out).toContain("nothing to do");
  await writeFile(run, `${script}# local\n`);
  expect((await harm(dir, ["check"])).code).toBe(1);
  expect((await harm(dir, ["undo"])).code).toBe(1);
  expect(await readFile(run, "utf8")).toContain("# local");
  expect((await harm(dir, ["undo", "--replace"])).code).toBe(0);
  expect(await readFile(run, "utf8")).toBe(script);
  expect(await readFile(join(dir, "CLAUDE.md"), "utf8")).toBe("Rules in CLAUDE.md\n");
  await cleanup(dir);
});
