import type { Ctx } from "../commands/context.ts";
import type { LockEntry } from "../core/schema/lock.ts";
import type { Answers } from "../core/types.ts";
import { withSecrets } from "./local.ts";
import { skillJob } from "./skill-job.ts";
import { backupPath } from "./backup.ts";

export function writeSkill(
  ctx: Ctx,
  name: string,
  entry: LockEntry,
  secret: Answers,
  payload: object,
): { changed: number; conflicts: string[] } {
  const local = withSecrets(ctx.local, name, secret);
  const result = skillJob(ctx.p.root, "save", {
    ...payload,
    backup: backupPath(ctx.p, name),
    global: ctx.p.global,
    name,
    entry,
    lock: ctx.lock,
    local,
    previous: ctx.local,
  });
  ctx.lock = result.lock;
  ctx.local = local;
  return result;
}

export function removeSkill(ctx: Ctx, name: string): void {
  const local = withSecrets(ctx.local, name, {});
  ctx.lock = skillJob(ctx.p.root, "delete", {
    backup: backupPath(ctx.p, name),
    global: ctx.p.global,
    name,
    lock: ctx.lock,
    local,
    previous: ctx.local,
  });
  ctx.local = local;
}
