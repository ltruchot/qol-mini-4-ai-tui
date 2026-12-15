import { z } from "zod";
import { KitError } from "../core/errors.ts";
import { hashTree } from "../core/hash/tree.ts";
import { digests, documents } from "./files.ts";
import { githubJson } from "./http.ts";
import { Pin } from "./schema.ts";
import { upstream } from "./upstream.ts";
import { validated } from "./validate.ts";

const Tree = z.object({
  truncated: z.literal(false),
  tree: z.array(z.object({ path: z.string(), mode: z.string() })),
});
const ahead = z.object({ status: z.literal("ahead") });
const cooldown = 72 * 60 * 60 * 1000;

// Only the maintainer job reads a moving branch. Never install its candidates.
export async function propose(pin: Pin, now = Date.now()): Promise<Pin> {
  const sha = await upstream(pin, new Date(now - cooldown));
  if (sha === pin.sha) return pin;
  const api = `https://api.github.com/repos/${pin.repository}`;
  ahead.parse(await githubJson(`${api}/compare/${pin.sha}...${sha}?per_page=1`));
  const { tree } = Tree.parse(await githubJson(`${api}/git/trees/${sha}?recursive=1`, 8_388_608));
  const prefix = `${pin.directory}/`;
  const paths: string[] = [];
  for (const item of tree) {
    if (!item.path.startsWith(prefix) || item.mode === "040000") continue;
    if (item.mode !== "100644") throw new KitError(`unsupported file mode: ${item.path}`);
    paths.push(item.path.slice(prefix.length));
  }
  const files = await documents({ ...pin, sha }, paths);
  const hashes = digests(files);
  if (hashes[pin.notice] !== pin.files[pin.notice])
    throw new KitError(`license changed: ${pin.name}`);
  const next = Pin.parse({
    ...pin,
    sha,
    tree: hashTree(files).tree,
    files: hashes,
    history: { ...pin.history, [pin.sha]: pin.tree },
  });
  validated(next, files);
  return next;
}
