import { buildEntry } from "../core/lock/entry.ts";
import type { LockEntry } from "../core/schema/lock.ts";
import type { Answers, FileMap } from "../core/types.ts";
import { VERSION } from "../version.ts";
import { BANK_PATH, type Found, SOURCE } from "./banks.ts";

// Lock entry for a freshly rendered skill
export function entryFor(found: Found, rendered: FileMap, answers: Answers): LockEntry {
  const { bank, skill, pin } = found;
  return buildEntry({
    source: pin?.repository ?? SOURCE,
    sourceType: pin === undefined ? "local" : "github",
    ref: pin?.sha ?? VERSION,
    sha: pin?.sha ?? bank.resolved.sha,
    skillPath: pin?.directory ?? `${BANK_PATH}/${skill.name}`,
    path: `.claude/skills/${skill.name}`,
    template: skill.files,
    rendered,
    manifest: skill.manifest,
    answers,
  });
}
