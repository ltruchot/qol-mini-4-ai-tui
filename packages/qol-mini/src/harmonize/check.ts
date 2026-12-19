import { skillJob } from "../io/skill-job.ts";
import type { Harmony } from "../core/schema/harmony.ts";
import type { Status } from "../core/status/buckets.ts";
import { exitCode, type ExitCode } from "../core/status/exit-code.ts";
import { detect } from "./detect.ts";
import { layout } from "./layout.ts";
import { planEdits } from "./plan-edits.ts";
import type { Intent } from "./plan-types.ts";
import { planSkills } from "./plan-skills.ts";

export type Row = { path: string; status: Status };
export async function checkHarmony(
  root: string,
  harmony: Harmony,
): Promise<{ rows: Row[]; worst: ExitCode }> {
  const lay = await layout(root);
  const det = await detect(lay, root);
  const rows = skillJob(root, "check", { ...harmony, state: det.state });
  const edits: Intent[] = [];
  if (det.state === "pure" && harmony.rules === "pure" && harmony.references === true)
    await planEdits(root, true, edits, {}, [], true);
  for (const { path } of edits) rows.push({ path: `${path} (references)`, status: "update" });
  const skills: Intent[] = [];
  const conflicts: string[] = [];
  await planSkills(root, skills, conflicts, []);
  for (const { path } of skills) rows.push({ path, status: "update" });
  for (const path of conflicts) rows.push({ path, status: "drift" });
  return { rows, worst: exitCode(rows.map((r) => r.status)) };
}
