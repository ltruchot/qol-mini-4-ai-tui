import { readlink } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "vite-plus/test";
import { repo } from "../helpers/harmony.ts";
import { cleanup } from "../helpers/tmp.ts";
import { vitals } from "../helpers/vitals.ts";

test("sK02 links shared skills and counts each physical skill once", async () => {
  const dir = await repo({
    ".agents/skills/demo/SKILL.md": "---\nname: demo\ndescription: Use for a demo.\n---\n# Demo\n",
  });
  const args = ["skills", dir, "--repo-only"];
  expect((await vitals(args)).out).toContain("[warn] SK02");
  const run = await vitals([...args, "--fix"], { XDG_CACHE_HOME: join(dir, ".cache") });
  expect(run.out).toContain("run: qol-mini harmonize --only skills");
  expect(run.code).toBe(0);
  expect(await readlink(join(dir, ".claude/skills/demo"))).toBe(
    join("..", "..", ".agents", "skills", "demo"),
  );
  expect(run.out).not.toContain("[warn] SK02");
  expect(run.out).toContain("[pass] SK13 .: 1 skill:");
  expect(run.out).not.toContain("[warn] SK03");
  await cleanup(dir);
});
