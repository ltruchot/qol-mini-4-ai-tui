import { print } from "../io/ui.ts";

export type Row = {
  project: string;
  name: string;
  installed: string;
  approved: string | null;
  upstream?: string;
};

export function report(rows: Row[], json: boolean): number {
  if (json) print([JSON.stringify(rows, null, 2)]);
  else
    for (const row of rows) {
      const head = row.upstream === undefined ? "" : ` (upstream ${row.upstream})`;
      print([
        `${row.project} ${row.name}: ${row.installed} -> ${row.approved ?? "unavailable"}${head}`,
      ]);
    }
  return rows.some((row) => row.installed !== row.approved) ? 1 : 0;
}
