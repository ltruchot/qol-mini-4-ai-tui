import { join } from "node:path";
import { writeFile } from "node:fs/promises";
import { digests } from "../../src/catalog/files.ts";
import type { Pin } from "../../src/catalog/schema.ts";
import { hashTree } from "../../src/core/hash/tree.ts";
import { MODE_FILE, type FileMap } from "../../src/core/types.ts";
import { cli, project, type Run } from "./cli.ts";

type Sample = { pin: Pin; files: FileMap; text: string };

export function sample(version: string): Sample {
  const text = `---\nname: style\ndescription: A style guide\n---\n${version} {{NAME}}\n`;
  const files: FileMap = new Map([
    ["SKILL.md", { mode: MODE_FILE, bytes: Buffer.from(text) }],
    ["LICENSE", { mode: MODE_FILE, bytes: Buffer.from("MIT license") }],
  ]);
  const pin: Pin = {
    name: "style",
    repository: "example/skills",
    directory: "docs/style",
    notice: "LICENSE",
    license: "MIT",
    sha: version.repeat(40),
    files: digests(files),
    tree: hashTree(files).tree,
  };
  return { pin, files, text };
}

type Fixture = {
  dir: string;
  run: (...args: string[]) => Promise<Run>;
  approve: (pin: Pin) => Promise<void>;
  initial: Sample;
  next: Sample;
};
export async function fixture(): Promise<Fixture> {
  const dir = await project("bank-v1");
  const file = join(dir, "catalog.json");
  const env = { QOL_MINI_CATALOG: file, XDG_CACHE_HOME: join(dir, ".cache") };
  const run = (...args: string[]): Promise<Run> => cli(dir, args, env);
  const approve = (pin: Pin): Promise<void> =>
    writeFile(file, JSON.stringify({ version: 1, revision: 1, skills: [pin] }));
  const initial = sample("a");
  const next = sample("b");
  next.pin.history = { [initial.pin.sha]: initial.pin.tree };
  await approve(initial.pin);
  return { dir, run, approve, initial, next };
}
