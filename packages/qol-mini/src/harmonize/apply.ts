import type { LockFile } from "../core/schema/lock.ts";
import { skillJob } from "../io/skill-job.ts";
import { storeDir } from "./backup.ts";
import type { Plan } from "./plan-types.ts";

export function apply(root: string, p: Plan, lock: LockFile): { warnings: string[] } {
  return skillJob(root, "harmonize", {
    cache: storeDir(root, true),
    lock,
    from: p.from,
    rules: p.rulesMode,
    intents: p.intents,
    files: p.files.map(({ rel, bytes, kind, sources, mine, before }) => ({
      before,
      rel,
      bytes: bytes.toString("base64"),
      kind,
      sources,
      mine,
    })),
  });
}
