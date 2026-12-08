import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
import { renderHomepage } from "./homePageTestHarness.mjs";

function load(name, require = () => { throw Error("Unexpected dependency"); }) {
  const code = ts.transpileModule(readFileSync(new URL(name, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  new Function("exports", "require", code)(exports, require);
  return exports;
}
const urls = load("./productUrls.ts");
const api = load("./api.ts");
const { homeProduct, homeProductDetails, homeProductSlugs } = load("./homeProducts.ts", id => id === "./api" ? api : urls);
const sku = { id: "variant-id", article: "SKU-115", diameter_mm: 115, outer_diameter_mm: 215,
  length_mm: 1000, angle_deg: null, attributes: {} };
const product = media => ({ name: "Название из каталога", slug: "family", extra_attributes: { media }, skus: [sku], compact_skus: [] });
const image = { url: "/media/main.png", role: "general", scope: "family" };

test("showcase ties its photograph, details and URL to the same actual SKU", () => {
  assert.deepEqual(homeProduct(product([image])), { name: "Название из каталога",
    href: "/product/family-d115-215?sku=SKU-115&length=1000", image, details: "Ø115/215 мм · L 1000 мм", skuArticle: "SKU-115" });
  const pipe = { ...image, scope: "variant", lengths_mm: [1000] };
  assert.equal(homeProduct(product([pipe])).image, pipe);
  assert.equal(homeProduct(product([{ ...pipe, lengths_mm: [500] }])), null);
});

test("showcase uses the general photograph and never borrows a SKU/diameter photo", () => {
  const original = product([
    { ...image, role: "top" }, { ...image, sku_specific: true },
    { ...image, diameter_specific: true }, { ...image, diameter_keys: ["115:200"] },
    { ...image, scope: "sku" }, image,
  ]);
  const before = structuredClone(original);
  assert.equal(homeProduct(original).image, image);
  assert.deepEqual(original, before);
  assert.equal(homeProduct(null), null);
  assert.equal(homeProduct(product([])), null);
  assert.equal(homeProduct(product([{ ...image, scope: "sku" }])), null);
});

test("the selected SKU's own main photograph takes precedence over family media", () => {
  const own = { url: "/media/sku.png", role: "general", scope: "sku" };
  const source = product([image]);
  source.skus = [{ ...sku, attributes: { sku_media: [own] } }];
  assert.equal(homeProduct(source).image, own);
  assert.equal(homeProduct({ ...source, skus: [] }), null);
});

test("captions omit missing fields and parameters already present in the title", () => {
  assert.equal(homeProductDetails("Тройник 90°", { ...sku, length_mm: null, angle_deg: 90 }), "Ø115/215 мм");
  assert.equal(homeProductDetails("Тройник", { ...sku, length_mm: null, angle_deg: 90 }), "Ø115/215 мм · 90°");
  assert.equal(homeProductDetails("Труба Ø115/215, L=1000", sku), "");
  assert.equal(homeProductDetails("Труба 115/215 мм, 1000 мм", sku), "");
  const fitting = { ...sku, diameter_mm: null, outer_diameter_mm: null, length_mm: null };
  assert.equal(homeProductDetails("Деталь", fitting), "");
  assert.equal(homeProductDetails("Шибер", { ...fitting, diameter_mm: 115 }), "Ø115 мм");
  const roof = { ...fitting, attributes: { diameter_range: "100–125 мм", max_roof_angle_deg: 45 } };
  assert.equal(homeProductDetails("УПК до 45°", roof), "Ø100–125 мм");
  assert.equal(homeProductDetails("УПК", roof), "Ø100–125 мм · Скат до 45°");
  assert.equal(homeProductDetails("Стакан", { ...fitting, attributes: { diameter_range: "100–200 мм", base_size: "500×500 мм" } }), "Ø100–200 мм · 500×500 мм");
});

test("homepage server HTML has six ordinary product links immediately after works", async () => {
  const html = await renderHomepage();
  const start = html.indexOf('aria-labelledby="home-products-title"');
  const block = html.slice(start, html.indexOf("</section>", start));
  assert.ok(html.indexOf('aria-labelledby="works-title"') < start);
  assert.ok(start < html.indexOf('aria-labelledby="estimate-explanation-title"'));
  assert.match(block, /Детали дымохода по отдельности/);
  assert.match(block, /href="\/catalog"/);
  assert.equal((block.match(/href="\/product\//g) || []).length, 6);
  assert.deepEqual([...block.matchAll(/href="\/product\/([^"]+)"/g)].map(match => match[1]), [...homeProductSlugs]);
  assert.equal((block.match(/Ø115 мм/g) || []).length, 6);
  assert.equal((block.match(/data-sku=/g) || []).length, 6);
  assert.doesNotMatch(block, /₽|В корзину|<button/);
});

test("mobile showcase uses compact 80% cards with a next-slide peek without changing desktop", () => {
  const css = readFileSync(new URL("../components/HomeProductShowcase.module.css", import.meta.url), "utf8");
  const mobile = css.slice(css.indexOf("@media (max-width: 600px)"));
  assert.match(css, /grid-template-columns: repeat\(6, minmax\(0, 1fr\)\)/);
  assert.match(css, /overflow-x: auto/);
  assert.match(mobile, /flex-basis: 80%/);
  assert.match(mobile, /\.photo[^}]*aspect-ratio: 1/);
  assert.doesNotMatch(mobile, /overflow-y: auto|position: fixed|100vw|100svh|min-height/);
});
