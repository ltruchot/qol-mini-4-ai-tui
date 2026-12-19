import type { ArtifactKind } from "../core/schema/harmony.ts";
import { hashBytes } from "../core/hash/file.ts";
import { rel } from "./layout.ts";
import type { Planned } from "./plan-types.ts";

// One converted markdown file, its source pinned by hash
export function plannedFile(
  kind: ArtifactKind,
  root: string,
  file: string,
  bytes: Buffer,
  source: string,
  text: string,
  current: string | null,
): Planned {
  return {
    before: current === null ? null : hashBytes(Buffer.from(current)),
    kind,
    file,
    rel: rel({ root }, file),
    bytes,
    sources: { [source]: hashBytes(Buffer.from(text)) },
    mine: [],
  };
}
