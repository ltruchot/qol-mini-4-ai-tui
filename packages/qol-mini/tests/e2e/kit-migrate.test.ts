import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "vite-plus/test";
import { kit, settings } from "../helpers/kit.ts";
import { cleanup, tmpDir } from "../helpers/tmp.ts";

test("keep project hooks, permissions, status line and shared settings", async () => {
  const target = await tmpDir();
  const dir = join(target, ".claude");
  await mkdir(dir);
  const mine = { type: "command", command: "node", args: ["hooks/tab-state.mjs"] };
  const before = {
    permissions: { allow: ["Read"] },
    statusLine: { type: "command", command: "my-status" },
    hooks: { Stop: [{ hooks: [mine] }] },
  };
  await writeFile(join(dir, "settings.json"), "{}");
  await writeFile(join(dir, "settings.local.json"), JSON.stringify(before));
  const run = await kit(target, ["install", "--replace"]);
  expect(run.code).toBe(0);
  expect(run.out).toContain("backup        settings.local.json.bak-");
  expect((await settings(target)).statusLine?.command).toBe("my-status");
  expect((await kit(target, ["uninstall"])).out).toContain("cleaned       settings.local.json");
  expect(await settings(target)).toStrictEqual(before);
  expect(await readFile(join(dir, "settings.json"), "utf8")).toBe("{}");
  expect((await kit(target, ["uninstall"])).out).toContain("Nothing changed");
  await cleanup(target);
});
