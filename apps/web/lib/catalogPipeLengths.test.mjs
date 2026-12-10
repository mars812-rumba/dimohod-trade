import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const source = readFileSync(new URL("catalogPipeLengths.ts", import.meta.url), "utf8");
const code = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText.replace(/^import .*;\n/gmu, "").replace(/\bexport\s+/gu, "");
const load = fetchProducts => new Function("getProducts", "productDiameterValue", `${code};return catalogPipeLengthCards;`)(fetchProducts, item => `${item.diameter_mm}:${item.outer_diameter_mm ?? ""}`);
const pipe = (length = 1000, changes = {}) => ({
  id: "family", slug: "pipe", category: { slug: "sendvich-truby" }, product_kind: "труба",
  diameter_mm: 115, outer_diameter_mm: 215, length_mm: length, material: "нержавеющая сталь",
  steel_grade: "AISI 304", wall_thickness_mm: "0.80", contour: "сэндвич", insulation_mm: 50,
  attributes: { outer_material: "нержавеющая сталь", outer_steel_grade: "AISI 430", outer_wall_thickness_mm: "0.5" },
  selected_sku: `SKU-${length}`, selected_sku_id: `id-${length}`, primary_image: { url: `/${length}.jpg` }, price_rub: String(length),
  ...changes,
});

test("three length cards retain diameter, steel, thickness, outer casing and exact SKU photos/prices", async () => {
  const requests = [];
  const expand = load(async options => {
    requests.push(options);
    return { items: [pipe(Number(options.length))] };
  });
  const cards = await expand([pipe()]);
  assert.deepEqual(cards.map(item => item.length_mm), [1000, 500, 250]);
  assert.deepEqual(cards.map(item => item.selected_sku), ["SKU-1000", "SKU-500", "SKU-250"]);
  assert.equal(cards[1].primary_image.url, "/500.jpg");
  assert.equal(cards[2].price_rub, "250");
  assert.equal(requests.length, 2);
  for (const options of requests) {
    assert.equal(options.diameter, "115:215");
    assert.equal(options.steelGrade, "AISI 304");
    assert.equal(options.material, "stainless");
    assert.equal(options.outerMaterial, "stainless");
    assert.equal(options.wallThickness, "0.80");
    assert.equal(options.outerSteelGrade, "AISI 430");
    assert.equal(options.outerWallThickness, "0.5");
  }
});

test("missing, unavailable or different executions are never replaced with an unrelated SKU", async () => {
  for (const changes of [{ diameter_mm: 120 }, { steel_grade: "AISI 430" }, { wall_thickness_mm: "0.5" }, { material: "оцинковка" }, { outer_diameter_mm: 220 }, { selected_sku: null }, { attributes: { outer_steel_grade: "AISI 304" } }]) {
    const expand = load(async options => ({ items: [pipe(Number(options.length), changes)] }));
    assert.deepEqual((await expand([pipe()])).map(item => item.length_mm), [1000]);
  }
  assert.deepEqual((await load(async () => { throw Error("offline"); })([pipe()])).map(item => item.length_mm), [1000]);
});

test("non-pipe products are unchanged and automatic grouping is scoped to the two categories", async () => {
  const other = pipe(1000, { product_kind: "отвод" });
  assert.deepEqual(await load(() => { throw Error("must not fetch"); })([other]), [other]);
  const view = readFileSync(new URL("../components/CatalogCategoryView.tsx", import.meta.url), "utf8");
  assert.match(view, /!seoPage && \["odnokonturnye-truby", "sendvich-truby"\].includes\(category.slug\)/);
  assert.match(view, /!query.length \|\| allLengthsRequested/);
  assert.match(view, /displayProducts = showPipeLengths \? await catalogPipeLengthCards\(productResponse.items\) : productResponse.items/);
  assert.match(view, /showLength=\{showPipeLengths\}/);
  assert.match(view, /innerCombinations.length\s*&& innerThickness\s*&& !innerCombinations.some/);
  const card = readFileSync(new URL("../components/CatalogProductCard.tsx", import.meta.url), "utf8");
  assert.match(card, /showLength \? "Открыть" : executionCountLabel\(product.sku_count\)/);
  assert.match(card, /catalogSpecs\(product, showLength \? 7 : 5\)/);
});
