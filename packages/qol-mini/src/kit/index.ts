import { print } from "../io/ui.ts";
import { runInstall } from "./install.ts";
import { USAGE } from "./report.ts";
import { runUninstall } from "./uninstall.ts";
import { runVscode } from "./vscode.ts";
import { projectArgs } from "./project.ts";

const HELP = new Set(["-h", "--help", "help"]);

export function runKit(argv: string[]): Promise<number> | number | null {
  const [command, ...rest] = argv;
  if (command === undefined || HELP.has(command) || rest.some((arg) => HELP.has(arg))) {
    print(USAGE);
    return 0;
  }
  const { root, flags } = projectArgs(rest);
  if (command === "install") return runInstall(flags, root);
  if (command === "uninstall" && flags.length === 0) return runUninstall(root);
  if (command === "vscode") return runVscode(flags, root);
  return null;
}
