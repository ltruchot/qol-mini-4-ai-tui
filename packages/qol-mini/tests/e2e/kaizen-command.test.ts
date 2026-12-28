import { existsSync } from "node:fs";
import { readFile, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "vite-plus/test";
import { defaults } from "../../src/io/prompts/select.ts";
import { cli } from "../helpers/cli.ts";
import { harm, repo } from "../helpers/harmony.ts";
import { cleanup } from "../helpers/tmp.ts";

const file = ".opencode/commands/kaizen.md";

test("the picker includes Kaizen once when available", () => {
  expect(defaults(["kaizen", "vp"], ["vp"])).toStrictEqual(["vp", "kaizen"]);
  expect(defaults(["kaizen"], ["kaizen"])).toStrictEqual(["kaizen"]);
  expect(defaults(["vp"], [])).toStrictEqual([]);
});

test("install, repair and remove the local command without a reverse conversion", async () => {
  const dir = await repo({ "AGENTS.md": "# Rules\n" });
  const command = join(dir, file);
  const run = (...args: string[]): ReturnType<typeof cli> =>
    cli(dir, args, { XDG_CACHE_HOME: join(dir, ".cache") });
  expect((await run("install", "kaizen", "--dry-run")).out).toContain(file);
  expect(existsSync(command)).toBe(false);
  expect((await run("install", "kaizen")).code).toBe(0);
  expect(await readFile(command, "utf8")).toContain("$ARGUMENTS");
  expect((await harm(dir, [".", "--from", "opencode", "--only", "commands"])).code).toBe(0);
  expect(existsSync(join(dir, ".claude/commands/kaizen.md"))).toBe(false);
  await unlink(command);
  expect((await run("check", "--frozen")).code).toBe(2);
  expect((await run("install", "kaizen")).code).toBe(0);
  expect((await run("check", "--frozen")).code).toBe(0);
  expect((await run("remove", "kaizen")).code).toBe(0);
  expect(existsSync(command)).toBe(false);
  await cleanup(dir);
});

test("custom commands survive replacement and removal", async () => {
  const dir = await repo({ [file]: "mine" });
  const env = { XDG_CACHE_HOME: join(dir, ".cache") };
  expect((await cli(dir, ["install", "kaizen", "--replace"], env)).code).toBe(0);
  expect(await readFile(join(dir, file), "utf8")).toBe("mine");
  await unlink(join(dir, file));
  expect((await cli(dir, ["update", "kaizen"], env)).code).toBe(0);
  await writeFile(join(dir, file), "edited");
  expect((await cli(dir, ["check", "--frozen"], env)).code).toBe(2);
  expect((await cli(dir, ["remove", "kaizen"], env)).code).toBe(0);
  expect(await readFile(join(dir, file), "utf8")).toBe("edited");
  await cleanup(dir);
});
