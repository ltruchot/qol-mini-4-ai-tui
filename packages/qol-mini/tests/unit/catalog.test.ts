import { expect, test } from "vite-plus/test";
import { Pin } from "../../src/catalog/schema.ts";
import { propose } from "../../src/catalog/propose.ts";
import { sample } from "../helpers/catalog.ts";
import { serve, stub } from "../helpers/catalog-fetch.ts";

test("catalog rejects moving refs, unsafe paths and executable content", () => {
  const { pin } = sample("a");
  expect(Pin.safeParse({ ...pin, sha: "main" }).success).toBe(false);
  for (const name of [
    "../notes.md",
    String.raw`a\b.md`,
    "con.txt",
    "script.js",
    "skill.md",
    ".git/config.md",
  ]) {
    const files = { ...pin.files, [name]: pin.tree };
    expect(Pin.safeParse({ ...pin, files }).success).toBe(false);
  }
});

test("the proposal uses a 72-hour cutoff, preserves the old pin and refuses license changes", async () => {
  const { pin } = sample("a");
  const next = sample("b");
  const urls: string[] = [];
  stub((url) => {
    urls.push(url);
    if (url.includes("/commits?")) return Response.json([{ sha: next.pin.sha }]);
    if (url.includes("/compare/")) return Response.json({ status: "ahead" });
    if (url.includes("/trees/")) {
      const tree = [...next.files.keys()].map((file) => ({
        path: `${pin.directory}/${file}`,
        mode: "100644",
      }));
      return Response.json({ truncated: false, tree });
    }
    return serve(next.files)(url);
  });
  const now = Date.parse("2026-01-05T00:00:00Z");
  expect(await propose(pin, now)).toStrictEqual({ ...next.pin, history: { [pin.sha]: pin.tree } });
  expect(new URL(urls[0] ?? "").searchParams.get("until")).toBe("2026-01-02T00:00:00.000Z");
  next.files.delete("LICENSE");
  await expect(propose(pin, now)).rejects.toThrow("license changed");
});
