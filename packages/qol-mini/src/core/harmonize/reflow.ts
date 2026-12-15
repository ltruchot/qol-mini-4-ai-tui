import { fences } from "./fence.ts";

// Only split top-level bullets. Leave fenced examples and inline code intact.
export function reflow(text: string): string {
  const nl = text.includes("\r\n") ? "\r\n" : "\n";
  const fenced = fences();
  return text.replaceAll(/[^\r\n]+/gu, (line) => {
    if (fenced(line)) return line;
    if (line.length <= 400 || !line.startsWith("- ") || line.includes("``")) return line;
    const spans = line.split("`");
    if (spans.length % 2 === 0) return line;
    return spans
      .map((span, index) =>
        index % 2 === 1 ? span : span.replaceAll(/([.!?](?:\*\*)?) (?=\p{Lu}|$)/gu, `$1${nl}- `),
      )
      .join("`");
  });
}
