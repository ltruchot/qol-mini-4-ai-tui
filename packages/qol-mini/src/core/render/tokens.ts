import { skillJob } from "../../io/skill-job.ts";

// All {{NAME}} tokens present in text
export function scanTokens(text: string): Set<string> {
  return new Set(skillJob(".", "tokens", { text }));
}
