import { join } from "node:path";
import { guard } from "./project.ts";
import { one } from "./vscode-one.ts";

export function runVscode(argv: string[], root: string): number {
  const file = ".vscode/settings.json";
  guard(root, [file]);
  one(join(root, file), {
    dryRun: argv.includes("--dry-run"),
    force: argv.includes("--force"),
    revert: argv.includes("--revert"),
  });
  return 0;
}
