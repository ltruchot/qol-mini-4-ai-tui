import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { rustEnv } from "./rust-env.ts";

const root = join(import.meta.dirname, "..");
const dir = join(root, "packages", "qol-mini", "native");
const windows = process.platform === "win32";
const apple = process.argv.includes("--darwin-arm64");
if (apple && process.platform !== "darwin") throw new Error("macOS SDK required");
const linux = process.platform === "linux" && process.arch === "x64";
const host = linux ? "x86_64-unknown-linux-musl" : "";
const target = apple ? "aarch64-apple-darwin" : host;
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
  join(dir, `${process.platform}-${apple ? "arm64" : process.arch}${ext}`),
);
