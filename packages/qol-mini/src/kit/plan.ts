import { existsSync } from "node:fs";
import { join } from "node:path";
import { type Diff, diff } from "./diff.ts";
import { SOUNDS } from "./files.ts";
import type { Chosen } from "./options.ts";

export type Plan = Diff & {
  sounds: string[];
  settings: boolean;
};

// Nothing is written before the plan is settled: a refusing run writes nothing.
export function plan(
  chosen: Chosen,
  target: string,
  wanted: Map<string, Buffer>,
  changed: boolean,
): Plan {
  const d = diff(target, wanted);
  return {
    ...d,
    sounds: chosen.sounds ? SOUNDS.filter((n) => !existsSync(join(target, "sounds", n))) : [],
    settings: changed,
  };
}

export const idle = (p: Plan): boolean =>
  [p.create, p.clash, p.sounds].every((l) => l.length === 0) && !p.settings;
