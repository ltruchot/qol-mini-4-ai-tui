import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { KitError } from "../core/errors.ts";
import { packageRoot } from "./bank-dir.ts";
import type { Results } from "./job-results.ts";

const ext = process.platform === "win32" ? ".exe" : "";
const binary = `${process.platform}-${process.arch}${ext}`;

export function skillJob<K extends keyof Results>(
  root: string,
  job: K,
  input: object = {},
): Results[K] {
  const file = join(packageRoot(), "native", binary);
  const run = spawnSync(file, [root], {
    input: JSON.stringify({ ...input, job }),
    encoding: "utf8",
    maxBuffer: 128 * 1024 * 1024,
    windowsHide: true,
  });
  if (run.error) throw new KitError(`${run.error.message}; from a clone run vp run native`);
  if (run.status !== 0)
    throw new KitError(run.stdout === "" ? run.stderr : String(JSON.parse(run.stdout)));
  return JSON.parse(run.stdout) as Results[K];
}
