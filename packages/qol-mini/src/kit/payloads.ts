import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { packageRoot } from "../io/bank-dir.ts";
import { fail } from "../io/ui.ts";
import { BUNDLES, KAIZEN, PLAY, STATUSLINE, TAB } from "./files.ts";
import type { Chosen } from "./options.ts";
import { VERSION } from "../version.ts";

async function bundle(relative: string): Promise<Buffer> {
  const file = join(packageRoot(), "dist", BUNDLES[relative] ?? "");
  try {
    return await readFile(file);
  } catch {
    return fail(`${file} is missing: build the package first (vp run -r build)`);
  }
}

// The files this install owns, as relative path -> exact bytes. The sounds
// are absent: they are created when missing and never rewritten.
export async function payloads(chosen: Chosen): Promise<Map<string, Buffer>> {
  const files = new Map<string, Buffer>();
  const scripts = { release: "node hooks/precompact-kaizen.mjs --release --npm" };
  files.set(
    "package.json",
    Buffer.from(
      `${JSON.stringify({ name: "qol-mini-runtime", private: true, version: VERSION, scripts }, null, 2)}\n`,
    ),
  );
  if (chosen.statusline) files.set(STATUSLINE, await bundle(STATUSLINE));
  if (chosen.tabs) files.set(TAB, await bundle(TAB));
  if (chosen.sounds) files.set(PLAY, await bundle(PLAY));
  if (chosen.kaizen) files.set(KAIZEN, await bundle(KAIZEN));
  return files;
}
