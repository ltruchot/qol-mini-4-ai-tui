import type { CAC } from "cac";
import pc from "picocolors";
import { checkHarmony } from "../harmonize/check.ts";
import { plan } from "../harmonize/plan.ts";
import { STATUS_LABEL, type Status } from "../core/status/buckets.ts";
import { intro, outro, print } from "../io/ui.ts";
import { hContext, type HOpts } from "./harmonize-ctx.ts";
import { auditLsp } from "./harmonize-lsp.ts";
import { optsOf } from "./harmonize-opts.ts";
import { skillJob } from "../io/skill-job.ts";

const paint = (s: Status): string =>
  s === "ok" ? pc.green(STATUS_LABEL[s]) : pc.red(STATUS_LABEL[s]);

// Exit 0 in sync, 1 pending conversion, 2 conflict or drift.
export async function runCheck(project: string | undefined, opts: HOpts): Promise<number> {
  const inventory = auditLsp(opts, optsOf(opts).only, project);
  if (typeof inventory === "number") return inventory;
  const ctx = await hContext(opts, project);
  const preview = await plan(ctx.root, optsOf(opts), ctx.lock.harmonize);
  const { conflicts } = preview;
  const warnings = skillJob(ctx.root, "portability", ctx.lock.harmonize ?? {});
  warnings.push(...preview.warnings);
  if (!ctx.json) for (const warning of warnings) print([`warning: ${warning}`]);
  const { rows, worst } = checkHarmony(ctx.root, ctx.lock.harmonize, preview);
  const harmonized = ctx.lock.harmonize !== undefined || worst === 0;
  if (ctx.json) {
    print([JSON.stringify({ harmonized, rows, exit: worst, warnings, conflicts, ...inventory })]);
    return worst;
  }
  intro("qol-mini harmonize check");
  for (const row of rows) print([`${row.path}: ${paint(row.status)}`]);
  if (!harmonized && worst === 1) outro(pc.red("not harmonized: run qol-mini harmonize"));
  else outro(worst === 0 ? pc.green("layout in sync") : pc.red(`exit ${worst}`));
  return worst;
}

export function register(cli: CAC): void {
  cli.command("check [project]", "Report harmonization status, exit code for CI").action(runCheck);
}
