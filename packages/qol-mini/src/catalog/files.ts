import { KitError } from "../core/errors.ts";
import { sha256 } from "../core/hash/file.ts";
import { hashTree } from "../core/hash/tree.ts";
import { type FileMap, MODE_FILE } from "../core/types.ts";
import { getTemplate } from "../io/template-cache.ts";
import { download } from "./http.ts";
import { documentPath, type Pin } from "./schema.ts";

export async function documents(pin: Pin, paths: string[]): Promise<FileMap> {
  const files: FileMap = new Map();
  const base = `https://raw.githubusercontent.com/${pin.repository}/${pin.sha}/${pin.directory}`;
  let remaining = 8 * 1024 * 1024;
  if (paths.length > 100) throw new KitError("catalog: too many files");
  for (const path of paths) {
    const bytes = await download(
      `${base}/${documentPath.parse(path)}`,
      Math.min(remaining, 1_048_576),
    );
    remaining -= bytes.length;
    files.set(path, { mode: MODE_FILE, bytes });
  }
  return files;
}

export function digests(files: FileMap): Record<string, string> {
  return Object.fromEntries([...files].map(([path, file]) => [path, sha256([file.bytes])]));
}

export async function verified(root: string, pin: Pin): Promise<FileMap> {
  const files =
    (await getTemplate(root, pin.tree)) ?? (await documents(pin, Object.keys(pin.files)));
  const hashes = digests(files);
  if (
    hashTree(files).tree !== pin.tree ||
    files.size !== Object.keys(pin.files).length ||
    Object.keys(pin.files).some((path) => hashes[path] !== pin.files[path])
  )
    throw new KitError(`${pin.name}: integrity mismatch for ${pin.sha}`);
  return files;
}
