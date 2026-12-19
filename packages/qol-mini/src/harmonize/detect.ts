import { skillJob } from "../io/skill-job.ts";
import type { RulesState } from "../core/harmonize/rules.ts";
import type { Merged } from "../core/harmonize/rules-merge.ts";
import { exists } from "../io/fs.ts";
import { ruleGotchas } from "./gotcha.ts";
import { hookEvents } from "./fs-info.ts";
import type { Layout } from "./layout.ts";
import { markers, type Markers } from "./markers.ts";

export type Detect = {
  state: RulesState;
  // Diverged files where one imports the other: the single AGENTS.md
  merged: Merged | null;
  markers: Markers;
  cursorrules: boolean;
  gotchas: string[];
  hooks: string[];
};

// Everything a plan needs to know about the repo before reading any content
export async function detect(lay: Layout, root: string): Promise<Detect> {
  const { state, merged } = skillJob(root, "detect");
  return {
    state,
    merged,
    markers: await markers(lay, state),
    cursorrules: await exists(`${root}/.cursorrules`),
    gotchas: await ruleGotchas(root),
    hooks: [
      ...(await hookEvents(lay.settings)),
      ...(await hookEvents(lay.settingsLocal)),
    ].toSorted(),
  };
}
