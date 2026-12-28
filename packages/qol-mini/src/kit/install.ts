import { join } from "node:path";
import { readConfig } from "../io/config-file.ts";
import { configDir } from "../io/config-dir.ts";
import { stdinIsConsole } from "../io/console.ts";
import { print } from "../io/ui.ts";
import { applyOpen } from "../opencode/apply.ts";
import { openIdle, planOpen } from "../opencode/plan.ts";
import { apply } from "./apply.ts";
import { hints } from "./hints.ts";
import { interview } from "./interview.ts";
import { asks, parse } from "./parse.ts";
import { payloads } from "./payloads.ts";
import { sameSettings } from "./diff.ts";
import { idle, plan } from "./plan.ts";
import { printClash, printOptout } from "./report.ts";
import { settingsFor } from "./settings.ts";
import { installedState, type Settings } from "./state.ts";

export async function runInstall(argv: string[]): Promise<number> {
  print([
    "Skills are project-only. qol-mini never installs, scans, or tracks global skills.",
    "Existing global copies stay in place and may take precedence. For project Kaizen: qol-mini skills install kaizen .",
  ]);
  const target = configDir();
  const installed = installedState(target);
  const asking = asks(argv, stdinIsConsole());
  const chosen = asking ? await interview(installed) : parse(argv, installed);
  const before = readConfig(join(target, "settings.json")) as Settings;
  const wanted = await payloads(chosen);
  const merged = settingsFor(chosen, target, process.execPath, before);
  const p = plan(chosen, target, wanted, !sameSettings(merged, before));
  const o = await planOpen(chosen, target);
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
    return 0;
  }
  apply(p, target, wanted, merged);
  const open = applyOpen(o);
  hints(chosen, before, merged, p.settings, p.stale.length > 0, open);
  return 0;
}
