import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const code = ts.transpileModule(readFileSync(new URL("./productImageBounds.ts", import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const exports = {};
new Function("exports", code)(exports);
const { productImageBounds } = exports;
const image = () => ({ width: 100, height: 100, data: new Uint8ClampedArray(40000).fill(255) });
function pixel(source, horizontal, vertical, color) {
  source.data.set(color, (vertical * source.width + horizontal) * 4);
}

test("blank white and transparent images retain the ordinary image fallback", () => {
  assert.equal(productImageBounds(image()), null);
  assert.equal(productImageBounds({ width: 100, height: 100, data: new Uint8ClampedArray(40000) }), null);
});

test("framing trims only empty margins and keeps a safety border around the whole object", () => {
  const source = image();
  pixel(source, 20, 10, [60, 60, 60, 255]);
  pixel(source, 80, 90, [60, 60, 60, 255]);
  assert.deepEqual(productImageBounds(source), { x: 15, y: 5, width: 71, height: 91 });
});

test("transparent background colors are ignored, but handles and bases remain inside the frame", () => {
  const source = image();
  pixel(source, 0, 0, [0, 0, 0, 0]);
  pixel(source, 2, 40, [70, 70, 70, 255]);
  pixel(source, 96, 95, [70, 70, 70, 255]);
  const bounds = productImageBounds(source);
  assert.equal(bounds.x, 0);
  assert.ok(bounds.y < 40);
  assert.equal(bounds.width, 100);
  assert.equal(bounds.y + bounds.height, 100);
});
