import { files } from "../../io/job-files.ts";
import { skillJob } from "../../io/skill-job.ts";
import { declaredNames, type Manifest } from "../schema/manifest.ts";
import type { Answers, FileMap } from "../types.ts";

// Template files → rendered files, manifest dropped, binaries untouched
export function renderTree(template: FileMap, manifest: Manifest, answers: Answers): FileMap {
  const declared = [...declaredNames(manifest)];
  const out: FileMap = new Map();
  for (const { rel, bytes } of skillJob(".", "render", {
    files: files(template),
    declared,
    answers,
  })) {
    const entry = template.get(rel);
    if (!entry) throw new Error(`unknown rendered file: ${rel}`);
    out.set(
      rel,
      bytes === undefined ? entry : { bytes: Buffer.from(bytes, "base64"), mode: entry.mode },
    );
  }
  return out;
}
