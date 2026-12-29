import type { CAC } from "cac";
import { managedNames } from "../core/lock/managed.ts";
import { info, outro } from "../io/ui.ts";
import { loadBank } from "./banks.ts";
import { type ProjectOpts, loadContext } from "./context.ts";
import { cmdIntro } from "./intro.ts";
import { addedSince, lintHint } from "./lint-hint.ts";
import { pickSkills, splitArgs } from "./targets.ts";
import { installOne } from "./install-one.ts";

export async function runInstall(args: string[], opts: ProjectOpts): Promise<void> {
  cmdIntro("install");
  const { names, project } = splitArgs(args);
  const ctx = await loadContext(opts, project);
  if (!ctx.json) info(`Skills are project-only. Target: ${ctx.p.root}`);
  const bank = await loadBank(ctx.p.root);
  const before = managedNames(ctx.lock);
  for (const name of await pickSkills(ctx, bank, names)) {
    await installOne(ctx, bank, name);
  }
  await lintHint(ctx, addedSince(ctx, before));
  outro(`done: ${ctx.p.skills}`);
}

export function register(cli: CAC): void {
  cli
    .command("install [...args]", "Install skills into a project: names, then a project path")
    .option("--replace", "Take the kit's version of every file edited locally")
    .option("--conflict <mode>", "An edited file on update: inline (default), rej, ours, theirs")
    .example("qol-mini skills install qa-pr ./my-project")
    .example("qol-mini skills install --replace /path/to/my-project")
    .action(runInstall);
}
