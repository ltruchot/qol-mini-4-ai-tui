import { z } from "zod";
import { KitError } from "../errors.ts";

export function substitute(text: string, find: string, replacement: string, path: string): string {
  const at = text.indexOf(find);
  if (at === -1 || at !== text.lastIndexOf(find))
    throw new KitError(`--adapt: expected one match in ${path}`);
  return text.slice(0, at) + replacement + text.slice(at + find.length);
}

const handoff = z.strictObject({
  path: z.literal("TODO.md"),
  find: z.null(),
  replace: z.string().min(1),
});
export const changes = z
  .array(
    z.union([
      handoff,
      z.strictObject({
        path: z
          .string()
          .regex(/^(?:AGENTS\.md|README\.md|\.(?:agents|claude)\/skills\/[a-z0-9-]+\/SKILL\.md)$/u),
        find: z.string().min(1),
        replace: z.string(),
      }),
    ]),
  )
  .min(1);
