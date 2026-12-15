import { skillFromFiles, type Skill } from "../core/bank/skill.ts";
import { KitError } from "../core/errors.ts";
import type { FileMap } from "../core/types.ts";
import type { Pin } from "./schema.ts";

export function validated(pin: Pin, files: FileMap): Skill {
  for (const [path, { bytes }] of files) {
    const text = bytes.toString("utf8");
    if (bytes.includes(0) || !Buffer.from(text).equals(bytes) || /!\s*`/u.test(text))
      throw new KitError(`${path}: expected plain UTF-8 documents without command injection`);
  }
  if ((files.get(pin.notice)?.bytes.toString("utf8").trim() ?? "") === "")
    throw new KitError(`${pin.name}: missing license`);
  const skill = skillFromFiles(pin.name, pin.directory, files);
  const { data } = skill.frontmatter;
  if (
    data["name"] !== pin.name ||
    typeof data["description"] !== "string" ||
    Object.keys(data).some(
      (key) => !["name", "description", "license", "metadata", "compatibility"].includes(key),
    )
  )
    throw new KitError(`${pin.name}: unexpected skill metadata`);
  return skill;
}
