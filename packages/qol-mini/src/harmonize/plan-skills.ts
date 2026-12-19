import { readLock } from "../io/lock.ts";
import { paths } from "../io/paths.ts";
import { skillJob } from "../io/skill-job.ts";
import type { Intent } from "./plan-types.ts";

export async function planSkills(
  root: string,
  intents: Intent[],
  conflicts: string[],
  notes: string[],
): Promise<void> {
  const { skills } = await readLock(paths(root));
  const result = skillJob(root, "plan", {
    secrets: Object.fromEntries(
      Object.entries(skills).map(([name, entry]) => [name, entry.secrets]),
    ),
    editing: intents.map((i) => i.path),
  });
  intents.push(...result.intents);
  notes.push(...result.notes);
  conflicts.push(...result.conflicts);
}
