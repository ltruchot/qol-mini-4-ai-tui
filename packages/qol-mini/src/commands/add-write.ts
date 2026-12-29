import { splitAnswers } from "../core/answers/split.ts";
import type { Answers, FileMap } from "../core/types.ts";
import { writeSkill } from "../io/write-skill.ts";
import { files } from "../io/job-files.ts";
import { putTemplate } from "../io/template-cache.ts";
import { entryFor } from "./add-entry.ts";
import type { Found } from "./banks.ts";
import type { Ctx } from "./context.ts";

// Backup, atomic write, lock entry, secrets, gitignore for secret skills
export async function installFiles(
  ctx: Ctx,
  found: Found,
  rendered: FileMap,
  answers: Answers,
  disk: FileMap | null,
): Promise<void> {
  const { skill } = found;
  const secret = splitAnswers(skill.manifest, answers).secret;
  await putTemplate(ctx.p.root, skill.templateHash, skill.files);
  writeSkill(ctx, skill.name, entryFor(found, rendered, answers), secret, {
    files: files(rendered),
    disk: disk === null ? null : files(disk),
  });
}
