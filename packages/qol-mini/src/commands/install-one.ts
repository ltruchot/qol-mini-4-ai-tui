import { isManaged } from "../core/lock/managed.ts";
import { exists } from "../io/fs.ts";
import { skillDir } from "../io/paths.ts";
import { fail } from "../io/ui.ts";
import { addOne } from "./add-one.ts";
import { type Bank, bankNames, findSkill } from "./banks.ts";
import type { Ctx } from "./context.ts";
import { external } from "./external.ts";
import { updateName } from "./update-name.ts";

export async function installOne(ctx: Ctx, bank: Bank, name: string): Promise<void> {
  const pin = bank.pins.get(name);
  if (pin !== undefined) return external(ctx, bank, pin);
  if (ctx.lock.skills[name]?.sourceType === "github") fail(`${name}: no longer approved`);
  const found = findSkill(bank, name);
  if (found === undefined) fail(`unknown skill: ${name}, shipped: ${bankNames(bank).join(", ")}`);
  const merge = isManaged(ctx.lock, name) && (await exists(skillDir(ctx.p, name)));
  return merge ? updateName(ctx, bank, name) : addOne(ctx, found);
}
