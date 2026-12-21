import { join } from "node:path";
import type { Artifact, ArtifactKind } from "../core/schema/harmony.ts";
import { readText } from "./read.ts";
import { convertOne, type Convert } from "./slice-one.ts";
import type { MdsOut } from "./plan-mds.ts";
import { rel } from "./layout.ts";
import { YAMLParseError } from "yaml";

// Convert every `.md` of a source dir through `convert`, guard each target,
// and report what was skipped and why. Same shape for commands and agents.
export async function convertMds(
  kind: ArtifactKind,
  sourceDir: string,
  targetDir: string,
  files: string[],
  root: string,
  prev: Record<string, Artifact>,
  replace: boolean,
  convert: Convert,
): Promise<MdsOut> {
  const out: MdsOut = { planned: [], warnings: [], notes: [], conflicts: [] };
  for (const name of files) {
    const text = await readText(join(sourceDir, name));
    if (text === null) continue;
    let one;
    try {
      one = await convertOne(kind, sourceDir, targetDir, name, text, root, prev, replace, convert);
    } catch (error) {
      if (!(error instanceof YAMLParseError)) throw error;
      const source = rel({ root }, join(sourceDir, name));
      const line = (error.linePos?.[0]?.line ?? 1) + 1;
      out.conflicts.push(
        `${source}:${line}: invalid YAML frontmatter (${error.code}); check indentation and quote values containing ": "`,
      );
      continue;
    }
    out.planned.push(...one.planned);
    out.warnings.push(...one.warnings);
    out.notes.push(...one.notes);
  }
  return out;
}
