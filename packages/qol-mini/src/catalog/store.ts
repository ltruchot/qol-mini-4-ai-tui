import { readFile } from "node:fs/promises";
import { join } from "node:path";
import bootstrap from "../../../../catalog.json" with { type: "json" };
import { KitError } from "../core/errors.ts";
import { stableJson } from "../core/lock/sort.ts";
import { cacheRoot } from "../io/cache.ts";
import { readJson, writeJson } from "../io/json.ts";
import { githubJson } from "./http.ts";
import { Catalog } from "./schema.ts";
import { readBank } from "../core/bank/index.ts";
import { bankDir } from "../io/bank-dir.ts";

const URL = "https://raw.githubusercontent.com/ltruchot/qol-mini-4-ai-tui/main/catalog.json";
const cached = (root: string, create = false): string =>
  join(cacheRoot(root, create), "catalog.json");
const shipped = Catalog.parse(bootstrap);

export async function catalog(root: string): Promise<Catalog> {
  const file = process.env["QOL_MINI_CATALOG"] ?? "";
  if (file !== "") return Catalog.parse(JSON.parse(await readFile(file, "utf8")));
  if ((process.env["QOL_MINI_BANK"] ?? "") !== "") return { ...shipped, skills: [] };
  const local = await readJson(cached(root), Catalog, () => shipped);
  return local.revision > shipped.revision ? local : shipped;
}

export async function sync(root: string, dryRun: boolean): Promise<Catalog> {
  if (["QOL_MINI_CATALOG", "QOL_MINI_BANK"].some((key) => (process.env[key] ?? "") !== ""))
    throw new KitError("catalog sync requires the default catalog and bank");
  const current = await catalog(root);
  const next = Catalog.parse(await githubJson(URL));
  const native = new Set((await readBank(bankDir())).map((skill) => skill.name));
  if (next.skills.some((pin) => native.has(pin.name)))
    throw new KitError("catalog shadows native skills");
  if (
    next.revision < current.revision ||
    (next.revision === current.revision && stableJson(next) !== stableJson(current))
  )
    throw new KitError("catalog revision must increase");
  if (!dryRun) await writeJson(cached(root, true), next);
  return next;
}
