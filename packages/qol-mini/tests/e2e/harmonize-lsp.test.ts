import { join } from "node:path";
import { expect, test } from "vite-plus/test";
import { main } from "../../src/app.ts";
import { capture } from "../helpers/capture.ts";
import { repo } from "../helpers/harmony.ts";
import { cleanup } from "../helpers/tmp.ts";

test("global LSP declarations are separate from binary availability", async () => {
  const name = "typescript-lsp";
  const key = `${name}@claude-plugins-official`;
  const registry = "plugins/marketplaces/claude-plugins-official/.claude-plugin";
  const plugin = { name, lspServers: { typescript: { command: "typescript-language-server" } } };
  const root = await repo({
    "settings.json": JSON.stringify({ enabledPlugins: { [key]: true } }),
    "plugins/installed_plugins.json": JSON.stringify({ plugins: { [key]: [{ scope: "user" }] } }),
    [`${registry}/marketplace.json`]: JSON.stringify({ plugins: [plugin] }),
    "opencode/opencode.json": JSON.stringify({ lsp: { gopls: { disabled: true } } }),
  });
  const env = { CLAUDE_CONFIG_DIR: root, XDG_CONFIG_HOME: root, PATH: join(root, "empty") };
  const run = (...args: string[]): Promise<{ value: number; out: string }> =>
    capture(env, () => main(["node", "qol-mini", "harmonize", root, "--only", "lsp", ...args]));
  expect((await run("--json")).out).not.toContain('"claude":"enabled"');
  const result = await run("--json", "--user-lsp");
  expect(result.value).toBe(0);
  expect(JSON.parse(result.out)).toMatchObject({
    written: false,
    exit: 0,
    lsp: {
      0: {
        language: "typescript",
        server: "typescript-language-server",
        claude: "enabled",
        opencode: "unspecified",
        probe: "missing",
      },
    },
  });
  expect(result.out).toContain('"opencode":"disabled"');
  expect((await run("--probe", "--user-lsp")).value).toBe(1);
  expect((await run("--languages", "rust", "--probe")).value).toBe(1);
  expect((await run("--languages", "typo")).value).not.toBe(0);
  expect((await run("--probe", "--dry-run")).value).not.toBe(0);
  expect((await run("--fix")).value).not.toBe(0);
  await cleanup(root);
});
