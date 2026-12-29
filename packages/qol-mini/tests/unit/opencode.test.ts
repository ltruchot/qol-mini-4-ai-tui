import { existsSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vite-plus/test";
import { kit, openDir } from "../helpers/kit.ts";
import { cleanup, tmpDir } from "../helpers/tmp.ts";

test("installation and removal leave both user config roots untouched", async () => {
  const repo = await tmpDir();
  for (const action of ["install", "uninstall"]) {
    expect((await kit(repo, [action])).code).toBe(0);
    expect(existsSync(join(repo, "user"))).toBe(false);
    expect(existsSync(join(repo, "xdg"))).toBe(false);
    expect(existsSync(join(openDir(repo), "cli.json"))).toBe(false);
    expect(existsSync(join(openDir(repo), "plugins/qol-mini/tui.js"))).toBe(action === "install");
  }
  await cleanup(repo);
});
