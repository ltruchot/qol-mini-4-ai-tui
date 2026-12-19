import type { CAC } from "cac";
import { KitError } from "../core/errors.ts";

// Run a subcommand namespace: `qol-mini <name> <command>`. The binary keeps
// argv[1] as its default command name, the namespace word at argv[2] goes.
export async function runNamespace(cli: CAC, argv: string[]): Promise<number> {
  // CAC registers camelCase boolean names with its argument parser. A dashed
  // flag followed by a path can otherwise consume the project as its value.
  const args = argv.slice(3);
  const end = args.indexOf("--");
  const normalized = args.map((arg, index) => {
    if (end !== -1 && index >= end) return arg;
    if (arg.startsWith("--dry-run=") || arg.startsWith("--dryRun="))
      throw new KitError("--dry-run takes no value");
    if (arg === "--dry-run") return "--dryRun";
    return arg === "--repo-only" ? "--repoOnly" : arg;
  });
  cli.parse([...argv.slice(0, 2), ...normalized], { run: false });
  if (normalized.includes("--dryRun") && cli.options["dryRun"] !== true)
    throw new KitError("ambiguous --dry-run; refusing to write");
  if (cli.matchedCommand === undefined && cli.options["help"] !== true) cli.outputHelp();
  const result: unknown = await cli.runMatchedCommand();
  return typeof result === "number" ? result : 0;
}
