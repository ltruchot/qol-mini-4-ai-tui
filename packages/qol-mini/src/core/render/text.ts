import type { Answers } from "../types.ts";
import { skillJob } from "../../io/skill-job.ts";

// Replace declared tokens only, leave others verbatim
export function renderText(text: string, answers: Answers, declared: Set<string>): string {
  return skillJob(".", "text", { text, answers, declared: [...declared] });
}
