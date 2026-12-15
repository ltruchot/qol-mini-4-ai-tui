import { onTestFinished, vi } from "vite-plus/test";
import type { FileMap } from "../../src/core/types.ts";

type Serve = (url: string) => Response;
export function serve(files: FileMap): Serve {
  return (url: string): Response => {
    const file = files.get(url.split("/").at(-1) ?? "");
    if (file === undefined) throw new Error(`unexpected fetch: ${url}`);
    return new Response(file.bytes.toString("utf8"));
  };
}
export function stub(handler: Serve): void {
  onTestFinished(() => {
    vi.unstubAllGlobals();
  });
  vi.stubGlobal("fetch", handler);
}
