import { z } from "zod";
import { SkillName } from "../core/schema/lock.ts";
import { SHA40, SHA256 } from "../core/schema/sha.ts";

const segment = /^[a-z0-9_][a-z0-9_.-]*$/iu;
const device = /^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/iu;
function portable(part: string): boolean {
  return segment.test(part) && !device.test(part) && !part.endsWith(".") && part !== "__proto__";
}
const relative = z
  .string()
  .max(200)
  .refine((path) => path.split("/").every(portable));
export const documentPath = relative.refine(
  (path) => /\.(?:md|txt)$/iu.test(path) || path === "LICENSE",
);
export const Pin = z
  .strictObject({
    name: SkillName,
    repository: relative.refine((path) => path.split("/").length === 2),
    directory: relative,
    sha: z.string().regex(SHA40),
    history: z.record(z.string().regex(SHA40), z.string().regex(SHA256)).optional(),
    license: z.enum(["MIT", "Apache-2.0", "BSD-2-Clause", "BSD-3-Clause", "ISC"]),
    notice: documentPath,
    tree: z.string().regex(SHA256),
    files: z.record(documentPath, z.string().regex(SHA256)),
  })
  .refine(({ files, notice }) => {
    const keys = Object.keys(files);
    return (
      keys.length <= 100 &&
      Object.hasOwn(files, "SKILL.md") &&
      notice !== "SKILL.md" &&
      Object.hasOwn(files, notice) &&
      new Set(keys.map((k) => k.toLowerCase())).size === keys.length
    );
  }, "expected SKILL.md, license and unique portable paths");
export const Catalog = z
  .strictObject({
    version: z.literal(1),
    revision: z.number().int().positive(),
    skills: z.array(Pin).max(500),
  })
  .refine(
    ({ skills }) => new Set(skills.map((pin) => pin.name)).size === skills.length,
    "duplicate catalog name",
  );
export type Pin = z.infer<typeof Pin>;
export type Catalog = z.infer<typeof Catalog>;
