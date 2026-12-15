import type { CAC } from "cac";
import { managedNames } from "../core/lock/managed.ts";
import { writeLocal } from "../io/local.ts";
import { writeLock } from "../io/lock.ts";
import { outro } from "../io/ui.ts";
import { loadBank } from "./banks.ts";
import { type GlobalOpts, loadContext } from "./context.ts";
import { cmdIntro } from "./intro.ts";
import { addedSince, lintHint } from "./lint-hint.ts";
import { pickSkills, splitArgs } from "./targets.ts";
import { installOne } from "./install-one.ts";

export async function runInstall(args: string[], opts: GlobalOpts): Promise<void> {
  cmdIntro("install");
  const { names, project } = splitArgs(args);
  const ctx = await loadContext(opts, project);
  const bank = await loadBank();
  const before = managedNames(ctx.lock);
  for (const name of await pickSkills(ctx, bank, names)) {
    const entry = ctx.lock.skills[name];
    await installOne(ctx, bank, name);
    if (ctx.dryRun || ctx.lock.skills[name] === entry) continue;
    await writeLock(ctx.p, ctx.lock);
    await writeLocal(ctx.p, ctx.local);
  }
  await lintHint(ctx, addedSince(ctx, before));
  outro(`done: ${ctx.p.skills}`);
}

export function register(cli: CAC): void {
  cli
    .command("install [...args]", "Install skills into a project: names, then a project path")
    .option("--replace", "Take the kit's version of every file edited locally")
    .option("--conflict <mode>", "An edited file on update: inline (default), rej, ours, theirs")
    .option("--global", "Install into the Claude Code config dir, for every project")
    .example("qol-mini skills install qa-pr ./my-project")
    .example("qol-mini skills install --replace /path/to/my-project")
    .action(runInstall);
}
