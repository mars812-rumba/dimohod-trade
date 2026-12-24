import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const layout = readFileSync(new URL("../app/layout.tsx", import.meta.url), "utf8");

test("the public layout does not load Callibri phone substitution", () => {
  assert.doesNotMatch(layout, /callibri-script|callibri\.ru/i);
  assert.match(layout, /<SiteHeader\s*\/>/);
  assert.match(layout, /<SiteFooter\s*\/>/);
  assert.match(layout, /<YandexMetrika\s*\/>/);
});
