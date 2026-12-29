import { join } from "node:path";
import { readConfig } from "../io/config-file.ts";
import { SETTINGS } from "./project.ts";
import { stdinIsConsole } from "../io/console.ts";
import { print } from "../io/ui.ts";
import { applyOpen } from "../opencode/apply.ts";
import { openIdle, planOpen } from "../opencode/plan.ts";
import { apply } from "./apply.ts";
import { hints, SKILL_SCOPE } from "./hints.ts";
import { checkTargets } from "./targets.ts";
import { interview } from "./interview.ts";
import { asks, parse } from "./parse.ts";
import { payloads } from "./payloads.ts";
import { offerKaizen } from "./project-kaizen.ts";
import { sameSettings } from "./diff.ts";
import { idle, plan } from "./plan.ts";
import { printClash, printOptout } from "./report.ts";
import { settingsFor } from "./settings.ts";
import { installedState, type Settings } from "./state.ts";

export async function runInstall(argv: string[], root: string): Promise<number> {
  print(SKILL_SCOPE);
  const target = checkTargets(root);
  const installed = installedState(target);
  const asking = asks(argv, stdinIsConsole());
  const chosen = asking ? await interview(installed) : parse(argv, installed);
  const before = readConfig(join(root, ".claude", SETTINGS)) as Settings;
  const wanted = await payloads(chosen);
  const merged = settingsFor(chosen, target, process.execPath, before);
  const p = plan(chosen, target, wanted, !sameSettings(merged, before));
  const o = await planOpen(root);
  const blocks = [
    ...(p.clash.length > 0 ? [{ target, files: p.clash }] : []),
    ...(o.d.clash.length > 0 ? [{ target: o.target, files: o.d.clash }] : []),
  ];
  if (blocks.length > 0 && !argv.includes("--replace")) {
    printClash(blocks);
    return 1;
  }
  if (idle(p) && openIdle(o)) {
    print([`Already installed in ${target} and ${o.target}. Nothing changed.`]);
    printOptout();
  } else {
    apply(p, target, wanted, merged);
    const open = applyOpen(o);
    hints(chosen, before, merged, p.settings, open);
  }
  if (asking && chosen.kaizen) await offerKaizen(root);
  return 0;
}
