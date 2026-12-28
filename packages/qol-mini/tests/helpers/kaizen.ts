import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

export async function localKaizen(root: string): Promise<void> {
  const dir = join(root, ".claude/skills/kaizen");
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, "SKILL.md"), "# Kaizen\n");
}
