import { KitError } from "../errors.ts";
import { fences } from "./fence.ts";

export const REFERENCE = "AGENTS.reference.md";

function selection(spec: string, count: number): Set<number> {
  const selected = new Set<number>();
  for (const range of spec.split(",")) {
    const [start = 0, end = start] = range.split("-").map(Number);
    if (!/^\d+(?:-\d+)?$/u.test(range) || start < 1 || end < start || end > count)
      throw new KitError(`--extract ${range}: expected H2 positions between 1 and ${count}`);
    for (let n = start; n <= end; n += 1) selected.add(n);
  }
  return selected;
}

// Keep the preamble and unselected sections verbatim. Ignore fenced examples.
export function extract(text: string, spec: string, notes: string[]): [string, string] {
  const parts: string[] = [""];
  const fenced = fences();
  for (const line of text.split(/(?<=\n)/u)) {
    if (!fenced(line) && /^##\s+\S/u.test(line)) parts.push("");
    parts[parts.length - 1] += line;
  }
  if (fenced("")) throw new KitError("--extract: unclosed code fence");
  const selected = selection(spec, parts.length - 1);
  const nl = text.includes("\r\n") ? "\r\n" : "\n";
  let moved = "";
  const kept = parts.map((part, index) => {
    if (!selected.has(index)) return part;
    const heading = part.split(/\r?\n/u)[0]?.slice(3) ?? "";
    notes.push(`move ${index}: ${heading} -> ${REFERENCE}`);
    moved += part;
    return `## ${heading}${nl}${nl}[${REFERENCE}](${REFERENCE})${nl}${nl}`;
  });
  return [kept.join(""), moved];
}
