import { z } from "zod";
import { SHA40 } from "../core/schema/sha.ts";
import { githubJson } from "./http.ts";
import type { Pin } from "./schema.ts";

const commits = z.array(z.object({ sha: z.string().regex(SHA40) }));

export async function upstream(pin: Pin, until?: Date): Promise<string> {
  const query = new URLSearchParams({ path: pin.directory, per_page: "1" });
  if (until !== undefined) query.set("until", until.toISOString());
  const url = `https://api.github.com/repos/${pin.repository}/commits?${query.toString()}`;
  const rows = commits.parse(await githubJson(url));
  return rows[0]?.sha ?? pin.sha;
}
