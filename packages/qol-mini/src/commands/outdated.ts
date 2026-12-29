import type { CAC } from "cac";
import { upstream } from "../catalog/upstream.ts";
import { managedNames } from "../core/lock/managed.ts";
import { report, type Row } from "./outdated-rows.ts";
import { findSkill, loadBank } from "./banks.ts";
import { loadContext, type ProjectOpts } from "./context.ts";

type Options = ProjectOpts & { upstream?: boolean };

async function outdated(projects: string[], opts: Options): Promise<number> {
  const rows: Row[] = [];
  const latest = new Map<string, string>();
  for (const project of projects.length > 0 ? projects : [undefined]) {
    const ctx = await loadContext(opts, project);
    const bank = await loadBank(ctx.p.root);
    for (const name of managedNames(ctx.lock)) {
      const entry = ctx.lock.skills[name];
      if (entry === undefined) continue;
      const pin = bank.pins.get(name);
      const remote = entry.sourceType === "github";
      const installed = remote ? entry.sha : entry.templateHash;
      const approved = (remote ? pin?.sha : findSkill(bank, name)?.skill.templateHash) ?? null;
      const row: Row = { project: ctx.p.root, name, installed, approved };
      if (opts.upstream === true && pin !== undefined) {
        const head = latest.get(name) ?? (await upstream(pin));
        latest.set(name, head);
        row.upstream = head;
      }
      if (installed !== approved || (row.upstream !== undefined && row.upstream !== approved))
        rows.push(row);
    }
  }
  return report(rows, opts.json === true);
}

export function register(cli: CAC): void {
  cli
    .command("outdated [...projects]", "Compare managed revisions with approvals")
    .option("--upstream", "Also query GitHub for the latest path commit")
    .action(outdated);
}
