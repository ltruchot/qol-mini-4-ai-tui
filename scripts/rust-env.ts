import { homedir } from "node:os";
import { join } from "node:path";

// Keep absolute source paths out of panic locations in distributed binaries.
export function rustEnv(root: string): NodeJS.ProcessEnv {
  const env = process.env;
  const sep = "\u001F";
  const flags = env.CARGO_ENCODED_RUSTFLAGS ?? env.RUSTFLAGS?.trim().replaceAll(/\s+/gu, sep);
  const cargo = env.CARGO_HOME ?? join(homedir(), ".cargo");
  const args = [
    `--remap-path-prefix=${homedir()}=/home`,
    `--remap-path-prefix=${cargo}=/cargo`,
    `--remap-path-prefix=${root}=/src`,
  ];
  if (flags !== undefined && flags !== "") args.unshift(flags);
  return { ...env, CARGO_ENCODED_RUSTFLAGS: args.join(sep) };
}
