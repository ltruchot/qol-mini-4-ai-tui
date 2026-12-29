import { expect, test } from "vite-plus/test";
import { join } from "node:path";
import { readFile } from "node:fs/promises";
import { cli } from "../helpers/cli.ts";
import { sample } from "../helpers/catalog.ts";
import { stub } from "../helpers/catalog-fetch.ts";
import { cleanup, tmpDir } from "../helpers/tmp.ts";
import { exists } from "../../src/io/fs.ts";

test("sync previews and stores a newer catalog, refusing rollback and same-revision changes", async () => {
  const dir = await tmpDir();
  const env = { XDG_CACHE_HOME: dir, QOL_MINI_CATALOG: "" };
  const cache = join(dir, ".claude/.qol-mini-cache/catalog.json");
  const data = { version: 1, revision: 999, skills: [sample("a").pin] };
  stub(() => Response.json(data));
  const args = ["catalog", "sync"];
  expect((await cli(dir, [...args, "--dry-run"], env)).code).toBe(0);
  expect(await exists(cache)).toBe(false);
  expect((await cli(dir, args, env)).code).toBe(0);
  const before = await readFile(cache, "utf8");
  expect((await cli(dir, ["list", "--json"], env)).out).toContain("github:example/skills");
  data.skills = [sample("b").pin];
  expect((await cli(dir, args, env)).code).toBe(1);
  data.revision -= 1;
  expect((await cli(dir, args, env)).code).toBe(1);
  expect(await readFile(cache, "utf8")).toBe(before);
  await cleanup(dir);
});
