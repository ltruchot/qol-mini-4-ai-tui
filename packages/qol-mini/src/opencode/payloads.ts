import { readFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { packageRoot } from "../io/bank-dir.ts";
import { PLUGIN_FILES } from "./files.ts";

// The files this install owns in the OpenCode config dir, as relative path ->
// exact bytes. The plugin ships as-is: OpenCode loads it, nothing is built.
export async function openPayloads(): Promise<Map<string, Buffer>> {
  const source = join(packageRoot(), "opencode");
  const files = new Map<string, Buffer>();
  for (const relative of PLUGIN_FILES)
    files.set(relative, await readFile(join(source, basename(relative))));
  return files;
}
