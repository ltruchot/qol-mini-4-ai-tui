import { KitError } from "../core/errors.ts";

// Bound the decoded response, including chunked and compressed bodies.
export async function download(url: string, limit: number): Promise<Buffer> {
  const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(20_000) });
  if (!response.ok || response.body === null) throw new KitError(`${url}: HTTP ${response.status}`);
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const chunk = await reader.read();
    if (chunk.done) return Buffer.concat(chunks);
    const value: unknown = chunk.value;
    if (!(value instanceof Uint8Array)) throw new KitError("expected bytes from GitHub");
    size += value.length;
    if (size > limit) {
      await reader.cancel();
      throw new KitError(`${url}: download exceeds ${limit} bytes`);
    }
    chunks.push(value);
  }
}

export async function githubJson(url: string, limit = 1_048_576): Promise<unknown> {
  return JSON.parse((await download(url, limit)).toString("utf8"));
}
