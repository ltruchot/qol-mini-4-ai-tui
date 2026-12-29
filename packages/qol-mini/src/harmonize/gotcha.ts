import { join } from "node:path";
import { exists } from "../io/fs.ts";

export async function ruleGotchas(root: string): Promise<string[]> {
  const file = join(root, "CLAUDE.local.md");
  return (await exists(file)) ? [file] : [];
}
