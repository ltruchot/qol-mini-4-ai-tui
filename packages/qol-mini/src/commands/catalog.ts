import type { CAC } from "cac";
import { catalog, sync } from "../catalog/store.ts";
import { fail, print } from "../io/ui.ts";
import { scope } from "./scope.ts";
import type { ProjectOpts } from "./context.ts";

async function runCatalog(action: string | undefined, opts: ProjectOpts): Promise<void> {
  if (action !== undefined && action !== "sync") fail("expected: skills catalog [sync]");
  const root = scope(opts).root;
  const result = action === "sync" ? await sync(root, opts.dryRun === true) : await catalog(root);
  if (opts.json === true) print([JSON.stringify(result, null, 2)]);
  else
    print([
      `catalog revision ${result.revision}${opts.dryRun === true ? " (dry run)" : ""}`,
      ...result.skills.map((s) => `${s.name}: ${s.repository}@${s.sha} ${s.license}`),
    ]);
}

export function register(cli: CAC): void {
  cli
    .command("catalog [action]", "Show the approved catalog; sync refreshes its cache")
    .action(runCatalog);
}
