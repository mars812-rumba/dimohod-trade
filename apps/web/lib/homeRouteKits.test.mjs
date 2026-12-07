import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

function load(name, require = () => { throw Error("Unexpected dependency"); }) {
  const code = ts.transpileModule(readFileSync(new URL(name, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  new Function("exports", "require", code)(exports, require);
  return exports;
}
const groups = load("./readyKitGroups.ts");
const { homeRouteKits } = load("./homeRouteKits.ts", () => groups);

test("home exposes all twelve published catalog variants grouped by route, height and diameter", () => {
  const kits = [["roof", 4], ["roof", 6], ["wall", 3], ["wall", 6]].flatMap(([route, height_m]) =>
    [115, 120, 150].map(diameter_mm => ({ route, height_m, diameter_mm, slug: `${route}-${height_m}-${diameter_mm}`,
      total_rub: `${height_m * diameter_mm}.67`, image_path: `/${route}-${height_m}-${diameter_mm}.webp`, lines: [] })));
  const original = structuredClone(kits);
  const sections = homeRouteKits([...kits].reverse());
  assert.deepEqual(sections.map(s => s.route), ["roof", "wall"]);
  assert.deepEqual(sections.flatMap(s => s.groups.map(g => g.key)), ["roof-4", "roof-6", "wall-3", "wall-6"]);
  for (const group of sections.flatMap(s => s.groups)) {
    assert.deepEqual(group.variants.map(v => v.diameter_mm), [115, 120, 150]);
    for (const variant of group.variants) {
      const source = kits.find(k => k.slug === variant.slug);
      assert.equal(variant.total_rub, source.total_rub);
      assert.equal(variant.image_path, source.image_path);
    }
  }
  assert.deepEqual(kits, original);
  kits[0].total_rub = "13000.12";
  assert.equal(homeRouteKits(kits)[0].groups[0].variants[0].total_rub, "13000.12");
});

test("home never invents missing groups, diameters or prices", () => {
  assert.deepEqual(homeRouteKits([]), []);
  const sections = homeRouteKits([{ route: "wall", height_m: 6, diameter_mm: 150, slug: "only-published-variant", total_rub: null, lines: [] }]);
  assert.equal(sections.length, 1);
  assert.equal(sections[0].route, "wall");
  assert.equal(sections[0].groups.length, 1);
  assert.equal(sections[0].groups[0].height_m, 6);
  assert.deepEqual(sections[0].groups[0].variants.map(v => v.diameter_mm), [150]);
  assert.equal(sections[0].groups[0].variants[0].total_rub, null);
});
