import type { CAC } from "cac";
import pc from "picocolors";
import { KitError } from "../core/errors.ts";
import { storeDir } from "../harmonize/backup.ts";
import { undoLines, stepLine } from "../harmonize/undo-lines.ts";
import { skillJob } from "../io/skill-job.ts";
import { intro, outro, print, warn } from "../io/ui.ts";
import { confirmOrYes } from "../io/prompts/confirm.ts";
import { hContext, type HOpts } from "./harmonize-ctx.ts";

// Put the repo back where it was: the recorded moves replay backwards, the
// generated files restore from their slots or disappear, the lock keeps its
// skills section. --dry-run lists the steps and writes nothing.
export async function runUndo(project: string | undefined, opts: HOpts): Promise<number> {
  if (opts.only !== undefined || opts.probe === true)
    throw new KitError("undo restores the whole plan");
  intro("qol-mini harmonize undo");
  const ctx = await hContext(opts, project);
  const harmony = ctx.lock.harmonize;
  if (harmony === undefined) {
    outro("nothing to undo");
    return 0;
  }
  const input = { cache: storeDir(ctx.root), lock: ctx.lock, replace: opts.replace === true };
  const p = skillJob(ctx.root, "previewUndo", input);
  for (const line of undoLines(p)) print([line]);
  if (ctx.dryRun) {
    outro("dry run, nothing written");
    return 0;
  }
  if (!(await confirmOrYes(`undo the harmonization of ${ctx.root}?`, ctx.yes))) {
    outro("nothing written");
    return 0;
  }
  skillJob(ctx.root, "restore", { ...input, plan: p });
  for (const s of p.steps) if (s.action === "edited" || s.action === "orphan") warn(stepLine(s));
  const kept = p.steps.some((s) => s.action === "edited");
  outro(
    kept
      ? pc.yellow("edited files kept, undo --replace takes them back")
      : pc.green(`restored ${ctx.root}`),
  );
  return 0;
}

export function register(cli: CAC): void {
  cli.command("undo [project]", "Restore the repo to before the harmonization").action(runUndo);
}
