import { ccToOcAgent } from "../core/harmonize/fm-agent.ts";
import { guardsOf } from "../core/harmonize/perm-guards.ts";
import { ocToCcAgent } from "../core/harmonize/fm-agent-oc.ts";
import type { Ctx } from "./plan-parts.ts";
import type { Planned } from "./plan-types.ts";
import { ccToOcCommand, ocToCcCommand } from "./slice-commands.ts";
import { convertMds } from "./slice-md.ts";
import type { Convert } from "./slice-one.ts";
import { readJson } from "./read.ts";

export type MdsOut = {
  planned: Planned[];
  warnings: string[];
  notes: string[];
  conflicts: string[];
};
type Kind = "command" | "agent";

// Commands and agents of the source of truth, one guarded file per source
export async function convertBoth({ from, lay, det, prev, replace, on }: Ctx): Promise<MdsOut> {
  const read = await readJson(lay.settings);
  const guards = guardsOf(read.state === "ok" ? read.data : undefined);
  const toOcAgent: Convert = (data, stem) => ccToOcAgent(data, stem, guards);
  const pair: [Kind, string, string, string[], Convert][] =
    from === "opencode"
      ? [
          ["command", lay.ocCommands, lay.ccCommands, det.markers.oc.commands, ocToCcCommand],
          ["agent", lay.ocAgents, lay.ccAgents, det.markers.oc.agents, ocToCcAgent],
        ]
      : [
          ["command", lay.ccCommands, lay.ocCommands, det.markers.cc.commands, ccToOcCommand],
          ["agent", lay.ccAgents, lay.ocAgents, det.markers.cc.agents, toOcAgent],
        ];
  const done = await Promise.all(
    pair
      .filter(([kind]) => on(kind === "agent" ? "agents" : "commands"))
      .map(([kind, source, target, files, convert]) =>
        convertMds(kind, source, target, files, lay.root, prev, replace, convert),
      ),
  );
  return {
    planned: done.flatMap((d) => d.planned),
    conflicts: done.flatMap((d) => d.conflicts),
    warnings: done.flatMap((d) => d.warnings),
    notes: done.flatMap((d) => d.notes),
  };
}
