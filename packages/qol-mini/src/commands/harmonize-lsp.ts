import { KitError } from "../core/errors.ts";
import { selector } from "../harmonize/plan-only.ts";
import type { Slice } from "../harmonize/plan-types.ts";
import { skillJob } from "../io/skill-job.ts";
import { print } from "../io/ui.ts";
import { hRoot, type HOpts } from "./harmonize-ctx.ts";

export type Inventory = { lsp?: unknown[]; lspError?: string };

// An isolated inventory needs neither a project lock nor a conversion plan.
export function auditLsp(
  opts: HOpts,
  only: Slice[] | undefined,
  project?: string,
): Inventory | number {
  const alone = only?.length === 1 && only[0] === "lsp";
  if (!alone && opts.languages !== undefined) throw new KitError("--languages requires --only lsp");
  if (opts.probe === true && (!alone || opts.dryRun === true))
    throw new KitError("--probe requires --only lsp without --dry-run");
  if (!selector(only)("lsp")) return {};
  try {
    const report = skillJob(hRoot(opts, project), "lsp", {
      user: opts.userLsp === true,
      probe: opts.probe === true,
      languages: opts.languages,
    });
    if (opts.json !== true) print(report.lines);
    if (!alone) return { lsp: report.rows };
    if (opts.json === true)
      print([JSON.stringify({ lsp: report.rows, written: false, exit: report.code })]);
    return report.code;
  } catch (error) {
    if (alone || !(error instanceof KitError)) throw error;
    const lspError = "LSP inventory unavailable; run harmonize --only lsp for details";
    if (opts.json !== true) print([lspError]);
    return { lspError };
  }
}
