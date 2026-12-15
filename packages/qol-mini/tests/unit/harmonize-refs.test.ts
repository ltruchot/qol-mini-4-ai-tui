import { expect, test } from "vite-plus/test";
import { references } from "../../src/core/harmonize/references.ts";

test("only root references change, not other scopes or recorded commands", () => {
  const kept = [
    "https://example.org/CLAUDE.md ~/.claude/CLAUDE.md .claude/CLAUDE.md",
    "nested/CLAUDE.md ./CLAUDE.md [local](CLAUDE.md) CLAUDE.md.bak",
    "```sh",
    "cat CLAUDE.md",
    "```",
  ].join("\n");
  expect(references("docs/usage.md", kept)).toBe(kept);
  expect(references("docs/usage.md", "See `CLAUDE.md`, [rules](../CLAUDE.md).")).toBe(
    "See `AGENTS.md`, [rules](../AGENTS.md).",
  );
});
