import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { expect, test, vi } from "vite-plus/test";
import { inOrca } from "../../opencode/players.js";

type Wire = (data: object, active: () => string, play: () => void, env: object) => void;
const source = pathToFileURL(join(import.meta.dirname, "../../opencode/audio.js")).href;

test("orca owns audio; another terminal can use the same installation", async () => {
  const { wireAudio } = (await import(source)) as { wireAudio: Wire };
  const on = vi.fn<(name: string, handler: unknown) => void>();
  const play = vi.fn<() => void>();
  const pane = { ORCA_AGENT_PANE: "1", ORCA_PANE_KEY: "test" };
  for (const env of [pane, { TERM_PROGRAM: "Orca" }]) {
    expect(inOrca(env)).toBe(true);
    wireAudio({ on }, () => "main", play, env);
  }
  expect(on).not.toHaveBeenCalled();
  const editor = { ...pane, TERM_PROGRAM: "vscode" };
  expect(inOrca(editor)).toBe(false);
  wireAudio({ on }, () => "main", play, editor);
  expect(on.mock.calls.map(([name]) => name)).toContain("session.execution.succeeded");
});
