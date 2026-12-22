import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { expect, test, vi } from "vite-plus/test";

type Handler = (e: { id: string; data: { sessionID: string } }) => void;
type Wire = (data: object, active: () => string, play: () => void, env: object) => void;
const source = pathToFileURL(join(import.meta.dirname, "../../opencode/audio.js")).href;

test("success bursts settle once and another user message gets its own sound", async () => {
  const { wireAudio } = (await import(source)) as { wireAudio: Wire };
  const hooks = new Map<string, Handler>();
  const played = vi.fn<() => void>();
  const messages = [{ type: "user", id: "first", time: { created: 1 } }];
  const session = {
    message: { list: (): object[] => messages },
    get: (): object => ({}),
    family: (): string[] => [],
    status: (): string => "idle",
  };
  const on = (key: string, handler: Handler): void => {
    hooks.set(key, handler);
  };
  wireAudio({ on, session }, () => "main", played, {});
  const end = (id: string): void =>
    hooks.get("session.execution.succeeded")?.({ id, data: { sessionID: "main" } });
  vi.useFakeTimers();
  try {
    end("a");
    await vi.advanceTimersByTimeAsync(600);
    end("b");
    await vi.advanceTimersByTimeAsync(600);
    expect(played).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(250);
    expect(played).toHaveBeenCalledTimes(1);
    end("c");
    await vi.advanceTimersByTimeAsync(5000);
    expect(played).toHaveBeenCalledTimes(1);
    messages.unshift({ type: "user", id: "second", time: { created: 2 } });
    end("d");
    await vi.advanceTimersByTimeAsync(900);
    expect(played).toHaveBeenCalledTimes(2);
  } finally {
    vi.useRealTimers();
  }
});
