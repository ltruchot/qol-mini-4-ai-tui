import { readFile } from "node:fs/promises";
import { propose } from "../packages/qol-mini/src/catalog/propose.ts";
import { Catalog } from "../packages/qol-mini/src/catalog/schema.ts";
import { writeJson } from "../packages/qol-mini/src/io/json.ts";

const path = "catalog.json";
const catalog = Catalog.parse(JSON.parse(await readFile(path, "utf8")));
const skills = [];
let changed = false;
for (const pin of catalog.skills) {
  const next = await propose(pin);
  skills.push(next);
  if (next.sha === pin.sha) continue;
  changed = true;
  console.log(
    `- ${pin.name}: https://github.com/${pin.repository}/compare/${pin.sha}...${next.sha}`,
  );
}
if (changed && process.argv.includes("--write"))
  await writeJson(path, { ...catalog, revision: catalog.revision + 1, skills });
