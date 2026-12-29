import { expect, test } from "vite-plus/test";
import { parses, patched, reverted } from "../../src/kit/vscode-patch.ts";

const JSONC = '// mine\n{\n  "editor.fontSize": 14, // big\n}\n';
const PAIR = '"terminal.integrated.tabs.title": "${sequence}"';

test("the key is inserted textually, comments and trailing commas survive", () => {
  const out = patched(JSONC) ?? "";
  expect(out).toBe(`// mine\n{\n  ${PAIR},\n  "editor.fontSize": 14, // big\n}\n`);
  expect(parses(out)).toBe(true);
  expect(reverted(out)).toBe(JSONC);
  expect(patched("")).toBe(`{\n  ${PAIR}\n}\n`);
  expect(patched("nothing here")).toBeNull();
  expect(patched('{ "terminal.integrated.tabs.title": "x" }')).toBe(`{ ${PAIR} }`);
});
