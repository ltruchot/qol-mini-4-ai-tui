import { splitAnswers } from "../core/answers/split.ts";
import { writeSkill } from "../io/write-skill.ts";
import { wireAction, files } from "../io/job-files.ts";
import { skillDir } from "../io/paths.ts";
import { confirmOrYes } from "../io/prompts/confirm.ts";
import { putTemplate } from "../io/template-cache.ts";
import { info, print, success, warn } from "../io/ui.ts";
import { entryFor } from "./add-entry.ts";
import { knownAnswers } from "./answers-known.ts";
import type { Ctx } from "./context.ts";
import { previewPlan } from "./preview.ts";
import { planUpdate, type UpdateInput } from "./update-plan.ts";

export async function applyUpdate(ctx: Ctx, input: UpdateInput, command = false): Promise<boolean> {
  const { found, entry, answers } = input;
  const { skill } = found;
  const name = skill.name;
  const planned = await planUpdate(
    ctx,
    skill,
    entry,
    input.base,
    knownAnswers(ctx, name, entry),
    answers,
  );
  if (planned.idle && !command) info(`${name}: nothing to write`);
  else {
    print(previewPlan(planned.plan, planned.disk));
    if (ctx.dryRun) {
      info(`${name}: dry run, nothing written`);
      return false;
    }
    if (!(await confirmOrYes(`Apply to ${skillDir(ctx.p, name)}?`, ctx.yes))) return false;
  }
  if (ctx.dryRun) return false;
  const secret = splitAnswers(skill.manifest, answers).secret;
  await putTemplate(ctx.p.root, skill.templateHash, skill.files);
  const applied = writeSkill(ctx, name, entryFor(found, planned.theirs, answers), secret, {
    actions: planned.plan.map(wireAction),
    disk: files(planned.disk),
  });
  if (applied.conflicts.length > 0)
    warn(`${name}: resolve conflicts in ${applied.conflicts.join(", ")}`);
  else success(`${name}: ${applied.changed + Number(command)} file(s) written`);
  return true;
}
