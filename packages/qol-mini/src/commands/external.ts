import { verified } from "../catalog/files.ts";
import type { Pin } from "../catalog/schema.ts";
import { validated } from "../catalog/validate.ts";
import { externalStatus } from "../catalog/status.ts";
import { readSkillDisk } from "../io/skill-disk.ts";
import { fail, info } from "../io/ui.ts";
import { addOne } from "./add-one.ts";
import type { Bank } from "./banks.ts";
import type { Ctx } from "./context.ts";

// Never switch the source of a managed name or merge two vendor revisions.
export async function external(ctx: Ctx, bank: Bank, pin: Pin): Promise<void> {
  const { name, repository, sha, license, directory } = pin;
  const entry = ctx.lock.skills[name];
  if (entry !== undefined) {
    if (
      entry.sourceType !== "github" ||
      entry.source !== repository ||
      entry.skillPath !== directory
    )
      fail(`${name}: different source, remove before switching`);
    const disk = await readSkillDisk(ctx.p, name);
    if (!ctx.replace) {
      const status = externalStatus(pin, entry, disk, false);
      if (status.includes("unverified") || status.includes("tamper"))
        fail(`${name}: unverified lock, sync the catalog before updating`);
      if (status.includes("drift")) fail(`${name}: local edits, use --replace`);
      if (disk !== null && entry.sha === sha) {
        info(`${name}: up to date`);
        return;
      }
    }
  }
  info(`${name}: ${repository}@${sha} (${license})`);
  const skill = validated(pin, await verified(ctx.p.root, pin));
  await addOne(ctx, { bank, pin, skill });
}
