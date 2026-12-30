import { skillJob } from "../io/skill-job.ts";
import type { Harmony } from "../core/schema/harmony.ts";
import type { Status } from "../core/status/buckets.ts";
import { exitCode, type ExitCode } from "../core/status/exit-code.ts";
import type { Plan } from "./plan-types.ts";

export type Row = { path: string; status: Status };

export function checkHarmony(
  root: string,
  harmony: Harmony | undefined,
  preview: Plan,
): { rows: Row[]; worst: ExitCode } {
  const rows: Row[] =
    harmony === undefined ? [] : skillJob(root, "check", { ...harmony, state: preview.state });
  const pending = [
    ...preview.intents.map((intent) => intent.path),
    ...preview.files.map((file) => file.rel),
  ];
  for (const path of new Set(pending)) {
    const row = rows.find((item) => item.path === path);
    if (row === undefined) rows.push({ path, status: "update" });
    else if (row.status === "ok") row.status = "update";
  }
  for (const path of preview.conflicts) rows.push({ path, status: "conflict" });
  return { rows, worst: exitCode(rows.map((r) => r.status)) };
}
