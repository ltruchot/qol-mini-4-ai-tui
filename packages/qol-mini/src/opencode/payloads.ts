import { readFile } from "node:fs/promises";
import { lstatSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { packageRoot } from "../io/bank-dir.ts";
import { KAIZEN_COMMAND, PLUGIN_FILES } from "./files.ts";

// Remove only an exact kit command. A custom command belongs to its author.
const KAIZEN_MD = `---
description: Review this session's friction, update the TODO handoff, release /compact
---

Load the kaizen skill with the skill tool and follow it in full. $ARGUMENTS
`;

export function staleCommand(target: string): string[] {
  const file = join(target, KAIZEN_COMMAND);
  return lstatSync(file, { throwIfNoEntry: false })?.isFile() === true &&
    readFileSync(file, "utf8") === KAIZEN_MD
    ? [KAIZEN_COMMAND]
    : [];
}

// The files this install owns in the OpenCode config dir, as relative path ->
// exact bytes. The plugin ships as-is: OpenCode loads it, nothing is built.
export async function openPayloads(): Promise<Map<string, Buffer>> {
  const source = join(packageRoot(), "opencode");
  const files = new Map<string, Buffer>();
  for (const relative of PLUGIN_FILES)
    files.set(relative, await readFile(join(source, basename(relative))));
  return files;
}
