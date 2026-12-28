import { confirm, isCancel } from "@clack/prompts";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { runInstall } from "../commands/install.ts";
import { findRoot } from "../io/paths.ts";

// Only offer a project write when the checkout can be identified and named.
export async function offerKaizen(): Promise<void> {
  const root = findRoot(process.cwd());
  if (!existsSync(join(root, ".git"))) return;
  const answer = await confirm({
    message: `Install or update the project /kaizen skill and OpenCode command in ${root}?`,
    initialValue: true,
  });
  if (!isCancel(answer) && answer) await runInstall(["kaizen", root], { yes: true });
}
