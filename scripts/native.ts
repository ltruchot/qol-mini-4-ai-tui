import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { rustEnv } from "./rust-env.ts";

const root = join(import.meta.dirname, "..");
const dir = join(root, "packages", "qol-mini", "native");
const windows = process.platform === "win32";
const target =
  process.platform === "linux" && process.arch === "x64" ? "x86_64-unknown-linux-musl" : "";
const options = target === "" ? [] : ["--target", target];
execFileSync("cargo", ["build", "--release", "--locked", "-p", "skills-harmonizer", ...options], {
  cwd: root,
  env: rustEnv(root),
  stdio: "inherit",
});
mkdirSync(dir, { recursive: true });
const ext = windows ? ".exe" : "";
copyFileSync(
  join(root, "target", target, "release", `skills-harmonizer${ext}`),
  join(dir, `${process.platform}-${process.arch}${ext}`),
);
