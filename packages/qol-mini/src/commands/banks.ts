import { readBank } from "../core/bank/index.ts";
import type { Skill } from "../core/bank/skill.ts";
import { bankDir } from "../io/bank-dir.ts";
import { fetchLocal, type Resolved } from "../io/source-local.ts";
import { catalog } from "../catalog/store.ts";
import type { Pin } from "../catalog/schema.ts";
import { KitError } from "../core/errors.ts";

export const SOURCE = "qol-mini";
export const BANK_PATH = "skills";

export type Bank = { resolved: Resolved; skills: Skill[]; pins: Map<string, Pin> };
export type Found = { bank: Bank; skill: Skill; pin?: Pin };

// Only metadata for third-party skills: listing and checking stay offline.
export async function loadBank(root: string): Promise<Bank> {
  const resolved = await fetchLocal(bankDir());
  const skills = await readBank(resolved.dir);
  const pins = new Map((await catalog(root)).skills.map((pin) => [pin.name, pin]));
  for (const skill of skills)
    if (pins.has(skill.name)) throw new KitError(`catalog shadows native skill: ${skill.name}`);
  return { resolved, skills, pins };
}

export function findSkill(bank: Bank, name: string): Found | undefined {
  const skill = bank.skills.find((s) => s.name === name);
  return skill === undefined ? undefined : { bank, skill };
}

export function bankNames(bank: Bank): string[] {
  return [...bank.skills.map((s) => s.name), ...bank.pins.keys()].toSorted();
}
