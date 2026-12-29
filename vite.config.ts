import { defineConfig } from "vite-plus";
import { lint } from "./lint/index.ts";

// Fixtures are test data, skills are shipped prose, opencode is shipped plugin
// code for another runtime: never format, never lint
const fixtures = [
  "packages/qol-mini/tests/fixtures/**",
  "packages/qol-mini/skills/**",
  "packages/qol-mini/opencode/**",
  ".opencode/plugins/qol-mini/**",
  ".agents/skills/{kaizen,qa-pr,vp}/**",
  ".claude/skills/{kaizen,qa-pr,vp}/**",
];

export default defineConfig({
  staged: {
    "*": "vp check --fix",
  },
  // Markdown is prose and tables written by hand: never reflowed
  fmt: { ignorePatterns: [...fixtures, "**/*.md"] },
  lint,
  run: {
    cache: true,
    tasks: {
      // Uncached: under the task cache tsgolint fails to spawn with EBUSY
      check: { command: "vp check", cache: false },
      // The Rust chain. Uncached for the same reason: cargo-deny fails to spawn
      rust: { command: "cargo xtask check", cache: false },
      // Style law: every source and test file under 50 lines
      lines: { command: "node scripts/lines.ts", cache: false },
      // The gates, built for WASI and copied into the package
      wasm: { command: "node scripts/wasm.ts", cache: false },
      native: { command: "node scripts/native.ts", cache: false },
      // Publish safety: pnpm pack must resolve catalog: and keep bin
      packcheck: { command: "node scripts/packcheck.ts", cache: false },
    },
  },
});
