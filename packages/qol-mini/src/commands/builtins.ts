import type { Manifest } from "../core/schema/manifest.ts";
import type { Answers } from "../core/types.ts";
import { VERSION } from "../version.ts";

// The kit version a skill pins in the `qol-mini` commands it runs
const PIN = "QOL_MINI_VERSION";

// Placeholders the kit computes: never prompted, never taken from the lock,
// except the pin under check: `recorded` holds the version the copy was
// rendered with, and a kit upgrade alone changes no installed copy. A skill
// copy in a project is committed: its release runs the CLI at the pin.
export function builtinAnswers(manifest: Manifest, recorded: Answers = {}): Answers {
  const pin = recorded[PIN] ?? VERSION;
  const values: Answers = {
    [PIN]: pin,
    RELEASE_COMMAND: "npm --prefix .claude/qol-mini run release",
  };
  const declared = manifest.placeholders.filter((p) => Object.hasOwn(values, p.name));
  return Object.fromEntries(declared.map((p) => [p.name, values[p.name] ?? ""]));
}
