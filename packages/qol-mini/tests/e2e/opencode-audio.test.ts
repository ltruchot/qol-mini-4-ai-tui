import { chmod, writeFile } from "node:fs/promises";
import { delimiter, join } from "node:path";
import { pathToFileURL } from "node:url";
import { execa } from "execa";
import { expect, test } from "vite-plus/test";
import { DEFAULTS } from "../../src/kit/options.ts";
import { cliFor } from "../../src/opencode/cli-settings.ts";
import { cleanup, tmpDir } from "../helpers/tmp.ts";

test("the WSL route keeps the WAV mapping and notifications but bypasses TUI audio", () => {
  const user = { attention: { notifications: true, volume: 0.4 } };
  const merged = cliFor(DEFAULTS, "/c", user, "linux");
  expect(merged["attention"]).toMatchObject({
    sound: false,
    notifications: true,
    volume: 0.4,
    sounds: { done: join("/c", "sounds", "done.wav") },
  });
});

test.skipIf(process.platform === "win32")(
  "a failing player cannot write to the terminal",
  async () => {
    const dir = await tmpDir();
    const player = join(dir, "powershell.exe");
    const source = pathToFileURL(join(import.meta.dirname, "../../opencode/audio.js")).href;
    try {
      await writeFile(player, "#!/bin/sh\necho noise\necho ALSA >&2\nexit 1\n");
      await chmod(player, 0o755);
      const result = await execa("node", ["--input-type=module"], {
        input: `import {playWindows} from ${JSON.stringify(source)};
        if(await playWindows(Buffer.from("data"))) process.exitCode = 1`,
        env: { PATH: `${dir}${delimiter}${process.env["PATH"] ?? ""}` },
      });
      expect(result.stdout).toBe("");
      expect(result.stderr).toBe("");
    } finally {
      await cleanup(dir);
    }
  },
);
