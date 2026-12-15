import { print } from "../io/ui.ts";
import type { Report } from "../vitals/report.ts";

// A gate can report a content issue without selecting sections to move.
export function reviewHint(reports: Report[]): void {
  for (const { findings } of reports) {
    for (const { scope, verdict, probe } of findings) {
      if (scope !== "repository" || verdict !== "warn") continue;
      if (!["AM05", "AM17", "AM18", "AM19"].includes(probe)) continue;
      print([
        "Review rule content with agents-md-review. To preview moving selected sections:",
        "example: qol-mini harmonize ./project --extract 2-4 --reflow --dry-run",
      ]);
      return;
    }
  }
}
