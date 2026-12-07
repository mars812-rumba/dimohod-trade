import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const code = ts.transpileModule(readFileSync(new URL("./homeRouteKits.ts", import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText;
const exports = {};
new Function("exports", code)(exports);
const { homeRouteKits } = exports;

test("home selects the exact two catalog variants and retains their live price, image and URL data", () => {
  const kits = [
    { route: "roof", height_m: 4, diameter_mm: 120, slug: "other-diameter" },
    { route: "roof", height_m: 6, diameter_mm: 115, slug: "other-height" },
    { route: "roof", height_m: 4, diameter_mm: 115, slug: "roof-4-115", total_rub: "12345.67", image_path: "/roof.webp" },
    { route: "wall", height_m: 3, diameter_mm: 115, slug: "wall-3-115", total_rub: "23456.78", image_path: "/wall.webp" },
  ];
  const selected = homeRouteKits(kits);
  assert.equal(selected[0].kit, kits[2]);
  assert.equal(selected[1].kit, kits[3]);
  assert.equal(selected[1].size, "3 м вверх по фасаду, Ø115 мм");
  kits[2].total_rub = "13000.12";
  assert.equal(homeRouteKits(kits)[0].kit.total_rub, "13000.12");
});

test("missing variants do not silently advertise a different diameter or height", () => {
  const selected = homeRouteKits([{ route: "wall", height_m: 6, diameter_mm: 150 }]);
  assert.equal(selected[0].kit, null);
  assert.equal(selected[1].kit, null);
  assert.deepEqual(homeRouteKits([]), selected);
});
