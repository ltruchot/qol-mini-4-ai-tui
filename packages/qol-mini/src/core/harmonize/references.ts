import { posix } from "node:path";
import { fences } from "./fence.ts";

// Keep path components, URLs, other scopes and filename suffixes intact.
const NAME = /(?<![\p{L}\p{N}_.:/\\~-])((?:\.\.?\/)*)CLAUDE\.md(?![\p{L}\p{N}_/\\-]|\.\w)/gu;

export function references(path: string, text: string): string {
  const markdown = /\.mdx?$/iu.test(path);
  const dir = posix.dirname(path);
  const fenced = fences();
  return text.replaceAll(/[^\r\n]+/gu, (line) => {
    if (markdown && fenced(line) && !/^\s*CLAUDE\.md(?:\s{2,}|$)/u.test(line)) return line;
    if (!markdown && !/^\s*(?:#|\/\/|;|\/\*|\* |-- )/u.test(line)) return line;
    return line.replaceAll(NAME, (match: string, prefix: string, index: number) => {
      if (prefix !== "" && posix.join(dir, prefix, "CLAUDE.md") !== "CLAUDE.md") return match;
      if (prefix === "" && dir !== "." && line[index - 1] === "(" && line[index - 2] === "]")
        return match;
      return `${prefix}AGENTS.md`;
    });
  });
}
