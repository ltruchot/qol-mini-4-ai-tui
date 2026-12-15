import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test, vi } from "vite-plus/test";
import { exists } from "../../src/io/fs.ts";
import { fixture } from "../helpers/catalog.ts";
import { serve, stub } from "../helpers/catalog-fetch.ts";
import { cleanup } from "../helpers/tmp.ts";

test("fleet previews do not write, and each approved revision downloads once", async () => {
  const { dir, run, approve, initial, next } = await fixture();
  const projects = [join(dir, "one"), join(dir, "two")];
  const fetcher = vi.fn<ReturnType<typeof serve>>(serve(initial.files));
  stub(fetcher);
  for (const path of projects) expect((await run("install", "style", path)).code).toBe(0);
  expect(fetcher).toHaveBeenCalledTimes(2);
  await approve(next.pin);
  const update = ["update", "--fleet", ...projects];
  fetcher.mockImplementation(serve(next.files));
  expect((await run(...update, "--dry-run")).code).toBe(0);
  expect((await run("outdated", ...projects)).code).toBe(1);
  fetcher.mockClear();
  expect((await run(...update)).code).toBe(0);
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect((await run("outdated", ...projects)).code).toBe(0);
  for (const path of projects) {
    const file = join(path, ".claude/skills/style/SKILL.md");
    expect(await readFile(file, "utf8")).toBe(next.text);
  }
  await cleanup(dir);
});

test("tampered bytes never reach the project or cache", async () => {
  const { dir, run, next } = await fixture();
  stub(serve(next.files));
  expect((await run("install", "style")).out).toContain("integrity mismatch");
  expect(await exists(join(dir, ".claude"))).toBe(false);
  expect(await exists(join(dir, ".cache"))).toBe(false);
  await cleanup(dir);
});
