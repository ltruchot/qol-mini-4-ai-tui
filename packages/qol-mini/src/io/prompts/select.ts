import { isCancel, multiselect } from "@clack/prompts";
import { cancelled } from "./confirm.ts";

export function defaults(names: string[], initial: string[]): string[] {
  return [...new Set([...initial, "kaizen"])].filter((n) => names.includes(n));
}

export async function selectSkills(names: string[], initial: string[] = []): Promise<string[]> {
  const value = await multiselect({
    message: "Pick skills",
    options: names.map((n) => ({ value: n, label: n })),
    initialValues: defaults(names, initial),
    required: true,
  });
  if (isCancel(value)) cancelled();
  return value;
}
