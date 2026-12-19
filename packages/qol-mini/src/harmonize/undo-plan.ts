import type { Artifact, UndoOp } from "../core/schema/harmony.ts";

export type Action = "delete" | "restore" | "edited" | "orphan";
export type Step = { rel: string; art: Artifact; action: Action };
export type UndoPlan = { ops: UndoOp[]; steps: Step[] };
