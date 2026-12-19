import { skillJob } from "../../io/skill-job.ts";
// Which of the four AGENTS.md/CLAUDE.md layouts a repo holds. Symlink targets
// name the other file: `amp` links CLAUDE.md -> AGENTS.md, `legacy` the reverse.
export type FileKind = "absent" | "file" | "symlink";
export type RulesState =
  | "none"
  | "pure" // AGENTS.md alone
  | "claude-only" // CLAUDE.md alone
  | "bridge" // AGENTS.md + CLAUDE.md holding only `@AGENTS.md`
  | "amp" // AGENTS.md + CLAUDE.md -> AGENTS.md
  | "legacy" // CLAUDE.md + AGENTS.md -> CLAUDE.md
  | "diverged" // two real files with different content
  | "broken"; // a symlink to elsewhere, or a loop

export type RulesInfo = {
  claude: FileKind;
  claudeTarget?: string | undefined;
  bridge: boolean;
  agents: FileKind;
  agentsTarget?: string | undefined;
};

export function rulesState(info: RulesInfo): RulesState {
  return skillJob(".", "rulesState", info);
}

// CLAUDE.md that only imports AGENTS.md: the `bridge` rules mode
export function isBridge(content: string): boolean {
  return skillJob(".", "bridge", { content });
}
