import { print } from "../io/ui.ts";
import type { Chosen } from "./options.ts";
import { printOptout } from "./report.ts";
import { TITLE_OFF } from "./settings.ts";
import type { Settings } from "./state.ts";

const titleOff = (data: Settings): unknown => (data["env"] as Settings | undefined)?.[TITLE_OFF];

export const SKILL_SCOPE = [
  "Skills are project-only. qol-mini never installs, scans, or tracks global skills.",
  "Project hooks and plugin only. For project Kaizen: qol-mini skills install kaizen .",
];

// The OpenCode plugin loads at service start: it is named when its files moved.
export function hints(
  chosen: Chosen,
  before: Settings,
  merged: Settings,
  settingsChanged: boolean,
  open: { plugin: boolean } | null,
): void {
  print([""]);
  if (chosen.tabs && titleOff(merged) !== titleOff(before))
    print(["Tab marker: run `qol-mini vscode`, then start a new session."]);
  if (open !== null && open.plugin)
    print([
      "OpenCode: optional terminal preferences: attention.sound=false, terminal.title=false. No user settings changed.",
    ]);
  printOptout();
  print(["Make any repo run under both agents: `qol-mini harmonize scan <dir>` lists them."]);
  print([settingsChanged ? "Done. Running sessions pick up hooks and the status line." : "Done."]);
}
