import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { expect, test, vi } from "vite-plus/test";

type Handler = (e: { data: { sessionID: string } }) => void;
type Wire = (data: object, active: () => string, play: () => void, env: object) => () => void;
const source = pathToFileURL(join(import.meta.dirname, "../../opencode/audio.js")).href;

test("one window plays once after the parent resumes and children finish", async () => {
  const { wireAudio } = (await import(source)) as { wireAudio: Wire };
  vi.useFakeTimers();
  const hooks = new Map<string, Handler>();
  const play = vi.fn<() => void>();
  let running = true;
  const session = {
    message: { list: (): object[] => [{ type: "user", id: "prompt" }] },
    get: (id: string): object => (id === "child" ? { parentID: "main" } : {}),
    family: (): string[] => ["main", "child"],
    status: (id: string): string => (id === "child" && running ? "running" : "idle"),
  };
  const on = (key: string, handler: Handler): void => {
    hooks.set(key, handler);
  };
  const stop = wireAudio({ on, session }, () => "main", play, {});
  const fire = (key: string): void =>
    hooks.get(`session.execution.${key}`)?.({ data: { sessionID: "main" } });
  const step = (): void => {
    fire("started");
    fire("succeeded");
  };
  step();
  await vi.advanceTimersByTimeAsync(2000);
  running = false;
  step();
  vi.advanceTimersByTime(200);
  step();
  expect(play).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1000);
  fire("succeeded");
  await vi.advanceTimersByTimeAsync(1000);
  step();
  await vi.advanceTimersByTimeAsync(2000);
  step();
  stop();
  await vi.runAllTimersAsync();
  vi.useRealTimers();
  expect(play).toHaveBeenCalledExactlyOnceWith("done", "", "main-done-prompt");
});
