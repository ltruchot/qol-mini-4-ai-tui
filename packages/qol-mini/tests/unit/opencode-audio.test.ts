import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { expect, test, vi } from "vite-plus/test";

type Event = { data: { sessionID: string; reason?: string; form?: { sessionID: string } } };
type Wire = (data: object, active: () => string, play: (s: string) => void, env: object) => void;
const source = pathToFileURL(join(import.meta.dirname, "../../opencode/audio.js")).href;

test("only the visible parent rings; idle, subagents and duplicate bursts stay silent", async () => {
  const { wireAudio } = (await import(source)) as { wireAudio: Wire };
  const hooks = new Map<string, (event: Event) => void>();
  vi.useFakeTimers();
  const data = {
    on: (key: string, handler: (event: Event) => void): void => {
      hooks.set(key, handler);
    },
    session: {
      message: { list: (): object[] => [] },
      family: (): string[] => [],
      status: (): string => "idle",
      get: (id: string): object => (id === "child" ? { parentID: "main" } : {}),
    },
  };
  let active = "child";
  const played: string[] = [];
  const play = (name: string): void => {
    played.push(name);
  };
  wireAudio(data, () => active, play, {});
  const fire = (key: string, reason = "auto"): void =>
    hooks.get(key)?.({ data: { sessionID: "main", reason, form: { sessionID: "main" } } });
  fire("session.execution.succeeded");
  hooks.get("session.execution.succeeded")?.({ data: { sessionID: "child" } });
  active = "main";
  fire("session.compaction.ended");
  fire("session.idle");
  expect(played).toStrictEqual([]);
  fire("session.execution.succeeded");
  fire("session.execution.succeeded");
  vi.advanceTimersByTime(900);
  fire("permission.asked");
  fire("form.created");
  expect(played).toStrictEqual(["done"]);
  await vi.runAllTimersAsync();
  expect(played).toStrictEqual(["done", "needs-you"]);
  fire("session.compaction.ended", "manual");
  vi.useRealTimers();
  expect(played.at(-1)).toBe("done");
});
