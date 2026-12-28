import { skillJob } from "../io/skill-job.ts";
import { info, warn } from "../io/ui.ts";
import type { Ctx } from "./context.ts";

// Only an absent command needs a write. The native job rechecks before writing.
export function planCommand(ctx: Ctx, name: string, removing = false): boolean {
  if (name !== "kaizen") return false;
  const state = skillJob(ctx.p.root, "kaizenCommand");
  const owned = ctx.lock.skills[name]?.kaizenCommand === true;
  if (state === "custom" || (state === "matching" && !owned))
    warn("Keeping the existing OpenCode /kaizen command");
  const change = removing ? owned && state === "matching" : state === "missing";
  if (change) info(`${removing ? "-" : "+"} .opencode/commands/kaizen.md`);
  return change;
}
