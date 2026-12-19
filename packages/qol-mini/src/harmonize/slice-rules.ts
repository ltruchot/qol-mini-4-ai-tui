import type { RuleMode, Side } from "../core/schema/harmony.ts";
import type { RulesState } from "../core/harmonize/rules.ts";
import type { Merged } from "../core/harmonize/rules-merge.ts";
import type { Intent } from "./plan-types.ts";
import { skillJob } from "../io/skill-job.ts";

export function planRules(
  state: RulesState,
  mode: RuleMode,
  replace: boolean,
  from: Side,
  merged: Merged | null = null,
): { intents: Intent[]; conflict: string | null } {
  return skillJob(".", "rules", { state, mode, replace, from, merged });
}
