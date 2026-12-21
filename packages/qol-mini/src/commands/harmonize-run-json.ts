import { apply } from "../harmonize/apply.ts";
import { ignoredBy, kept } from "../harmonize/gitignored.ts";
import { idle, jsonOf } from "../harmonize/report.ts";
import type { Plan } from "../harmonize/plan-types.ts";
import { print } from "../io/ui.ts";
import type { HCtx } from "./harmonize-ctx.ts";
import type { Inventory } from "./harmonize-lsp.ts";

// Machine output: the same run, the plan printed as JSON once it is applied
export function runJson(ctx: HCtx, p: Plan, inventory: Inventory): number {
  const written = p.conflicts.length === 0 && !ctx.dryRun && !idle(p);
  const done = written ? apply(ctx.root, p, ctx.lock) : { warnings: [] };
  const earlier = Object.keys(ctx.lock.harmonize?.artifacts ?? {});
  const ignored = ignoredBy(ctx.root, kept(p, earlier));
  const warnings = [...p.warnings, ...done.warnings, ...ignored];
  print([JSON.stringify({ ...jsonOf(p), ...inventory, warnings, written })]);
  return p.conflicts.length > 0 ? 1 : 0;
}
