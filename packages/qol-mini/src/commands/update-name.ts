import { VERSION } from "../version.ts";
import { fail, info } from "../io/ui.ts";
import { collectAnswers } from "./add-prompts.ts";
import { knownAnswers } from "./answers-known.ts";
import { type Bank, findSkill } from "./banks.ts";
import type { Ctx } from "./context.ts";
import { TOOL } from "./intro.ts";
import { baseSkill } from "./update-base.ts";
import { applyUpdate } from "./update-one.ts";
import { external } from "./external.ts";
import { planCommand } from "./kaizen-command.ts";

// Update one managed skill and persist lock + secrets
export async function updateName(ctx: Ctx, bank: Bank, name: string): Promise<void> {
  const entry = ctx.lock.skills[name];
  if (entry === undefined) fail(`${name} is not installed, use ${TOOL} skills install`);
  const pin = bank.pins.get(name);
  if (pin !== undefined) {
    await external(ctx, bank, pin);
    return;
  }
  if (entry.sourceType === "github") fail(`${name}: no longer approved`);
  const found = findSkill(bank, name);
  if (found === undefined) fail(`${name}: no longer shipped, remove it or keep as is`);
  const command = planCommand(ctx, name);
  const version = entry.answers["QOL_MINI_VERSION"];
  const same = found.skill.templateHash === entry.templateHash;
  const refresh = version !== undefined && version !== VERSION;
  if (same && !ctx.replace && !command && !refresh) {
    info(`${name}: up to date`);
    return;
  }
  const base = same ? found.skill : await baseSkill(ctx.p.root, found, entry);
  const known = knownAnswers(ctx, name, entry);
  const answers =
    same && !ctx.replace && !refresh
      ? known
      : await collectAnswers(found.skill.manifest, known, ctx.yes);
  await applyUpdate(ctx, { found, entry, base, answers }, command);
}
