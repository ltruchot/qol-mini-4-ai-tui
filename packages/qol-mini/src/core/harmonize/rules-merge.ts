import { skillJob } from "../../io/skill-job.ts";

export type Merged = { text: string; note: string };

export function mergeRules(claude: string, agents: string): Merged | null {
  return skillJob(".", "mergeRules", { claude, agents });
}
