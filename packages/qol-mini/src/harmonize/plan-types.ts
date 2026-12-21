import type { ArtifactKind, Side, RuleMode } from "../core/schema/harmony.ts";
import type { RulesState } from "../core/harmonize/rules.ts";

// `write` creates the bridge or merged rules. `edit` changes a user file
// with the expected hash, or creates one exclusively when `before` is absent.
export type Intent = {
  op: "mv" | "unlink" | "symlink" | "write" | "edit" | "share";
  from?: string;
  before?: string;
  path: string;
  to?: string;
  content?: string;
};

// `before` pins the target, `mine` the owned keys, `sources` the inputs.
export type Planned = {
  before: string | null;
  kind: ArtifactKind;
  file: string;
  rel: string;
  bytes: Buffer;
  sources: Record<string, string>;
  mine: string[];
};

export type Plan = {
  from: Side;
  rulesMode: RuleMode;
  state: RulesState;
  intents: Intent[];
  files: Planned[];
  warnings: string[];
  notes: string[];
  conflicts: string[];
};

export const SLICES = ["rules", "perm", "mcp", "commands", "agents", "skills", "lsp"] as const;
export type Slice = (typeof SLICES)[number];

// `auto` detects the source again; omitting `only` selects every slice.
export type PlanOpts = {
  adapt?: string;
  reflow?: boolean;
  references?: boolean;
  extract?: string;
  from?: Side | "auto" | undefined;
  rules?: RuleMode | undefined;
  replace: boolean;
  only?: Slice[] | undefined;
};
