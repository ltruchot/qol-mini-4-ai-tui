import type { CAC } from "cac";
import { managedNames } from "../core/lock/managed.ts";
import { fail, info, outro } from "../io/ui.ts";
import { loadBank } from "./banks.ts";
import { type ProjectOpts, loadContext } from "./context.ts";
import { cmdIntro } from "./intro.ts";
import { splitArgs } from "./targets.ts";
import { updateName } from "./update-name.ts";

// Named skills, else every managed one; local edits are merged
export async function runUpdate(
  args: string[],
  opts: ProjectOpts & { fleet?: boolean },
): Promise<void> {
  cmdIntro("update");
  const fleet = opts.fleet === true;
  if (fleet && (args.length === 0 || args.some((a) => splitArgs([a]).project === undefined)))
    fail("--fleet needs explicit project paths");
  const { names, project } = splitArgs(fleet ? [] : args);
  for (const target of fleet ? args : [project]) {
    const ctx = await loadContext(opts, target);
    const bank = await loadBank(ctx.p.root);
    if (fleet) info(ctx.p.root);
    for (const name of names.length > 0 ? names : managedNames(ctx.lock)) {
      await updateName(ctx, bank, name);
    }
  }
  outro("done");
}

export function register(cli: CAC): void {
  cli
    .command("update [...args]", "Merge the kit's changes into installed skills")
    .option("--replace", "Take the kit's version of every file edited locally")
    .option("--conflict <mode>", "An edited file on update: inline (default), rej, ours, theirs")
    .option("--fleet", "Update managed skills in each explicit project path")
    .example("qol-mini skills update ./my-project")
    .example("qol-mini skills update qa-pr --dry-run")
    .action(runUpdate);
}
