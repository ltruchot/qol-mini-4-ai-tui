import { createHash } from "node:crypto";
import {
  mkdirSync,
  readdirSync,
  realpathSync,
  unlinkSync,
  writeFileSync,
  lstatSync,
} from "node:fs";
import { basename, join, resolve } from "node:path";
import { runtimeDir } from "../../../opencode/project.js";

const TOKENS = /^kaizen-.*\.done$/;

export function stateDir(cwd: string): string {
  return join(runtimeDir(cwd), "state");
}

function real(dir: string): string {
  try {
    return realpathSync(dir);
  } catch {
    return resolve(dir);
  }
}

export function tokenFor(cwd: string): string {
  const path = real(cwd);
  const slug = basename(path).replaceAll(/[^A-Za-z0-9._-]/g, "-");
  const digest = createHash("sha1").update(path).digest("hex").slice(0, 8);
  return join(stateDir(cwd), `kaizen-${slug === "" ? "root" : slug}-${digest}.done`);
}

export function sweepStale(now: number, cwd: string): void {
  for (const name of readdirSync(stateDir(cwd)).filter((n) => TOKENS.test(n))) {
    const file = join(stateDir(cwd), name);
    if (now - lstatSync(file).mtimeMs > 7 * 24 * 3600 * 1000) unlinkSync(file);
  }
}

export const RELEASED = "Kaizen recorded. Verify the token path for this session.";

export function release(cwd: string): string {
  const token = tokenFor(cwd);
  mkdirSync(stateDir(cwd), { recursive: true });
  if (lstatSync(token, { throwIfNoEntry: false })?.isFile() === true) unlinkSync(token);
  writeFileSync(token, "", { flag: "wx", mode: 0o600 });
  return token;
}
