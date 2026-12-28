import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { SOUNDS } from "./files.ts";
import { row } from "./report.ts";
import { TONES } from "./sounds.ts";

export function ownedEditable(target: string): string[] {
  const sounds = SOUNDS.map((n): [string, Buffer | undefined] => [`sounds/${n}`, TONES[n]]);
  const present = sounds.filter(([r]) => existsSync(join(target, r)));
  const ours = present
    .filter(([r, b]) => b !== undefined && readFileSync(join(target, r)).equals(b))
    .map(([r]) => r);
  for (const [r] of present) if (!ours.includes(r)) row("kept, edited", r);
  return ours;
}
