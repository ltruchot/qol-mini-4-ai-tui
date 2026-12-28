import { hashTree } from "../core/hash/tree.ts";
import { renderTree } from "../core/render/tree.ts";
import type { LockEntry } from "../core/schema/lock.ts";
import type { Status } from "../core/status/buckets.ts";
import { computeStatus } from "../core/status/compute.ts";
import { readSkillDisk } from "../io/skill-disk.ts";
import { knownAnswers } from "./answers-known.ts";
import { builtinAnswers } from "./builtins.ts";
import { type Bank, findSkill } from "./banks.ts";
import type { Ctx } from "./context.ts";
import { externalStatus } from "../catalog/status.ts";
import { missingAlias } from "../io/project-dir.ts";
import { skillJob } from "../io/skill-job.ts";

export async function checkOne(
  ctx: Ctx,
  bank: Bank,
  name: string,
  entry: LockEntry,
  frozen: boolean,
): Promise<Status[]> {
  if (missingAlias(ctx.p.root, name)) return ["missing"];
  const pin = bank.pins.get(name);
  if (entry.sourceType === "github" || pin !== undefined)
    return externalStatus(pin, entry, await readSkillDisk(ctx.p, name), frozen);
  const skill = findSkill(bank, name)?.skill;
  let frozenRenderedHash: string | undefined;
  if (frozen && skill !== undefined && skill.templateHash === entry.templateHash) {
    const answers = {
      ...knownAnswers(ctx, name, entry),
      ...builtinAnswers(skill.manifest, entry.answers),
    };
    frozenRenderedHash = hashTree(renderTree(skill.files, skill.manifest, answers)).tree;
  }
  const statuses = computeStatus({
    entry,
    disk: await readSkillDisk(ctx.p, name),
    bankTemplateHash: skill?.templateHash,
    frozenRenderedHash,
  });
  if (frozen && frozenRenderedHash === undefined) statuses.push("unverified");
  if (name === "kaizen" && entry.sourceType === "local") {
    const command = skillJob(ctx.p.root, "kaizenCommand");
    if (command === "missing") statuses.push(entry.kaizenCommand ? "missing" : "update");
    if (command === "custom" && entry.kaizenCommand) statuses.push("drift");
  }
  return statuses.filter((s, _i, all) => s !== "ok" || all.length === 1);
}
