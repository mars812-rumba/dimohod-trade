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
const { homeProduct, homeProductSlugs } = load("./homeProducts.ts", () => urls);
const product = media => ({ name: "Название из каталога", slug: "family", extra_attributes: { media } });
const image = { url: "/media/main.png", role: "general", scope: "family" };

test("showcase preserves catalog names and family URLs without fixing a diameter", () => {
  assert.deepEqual(homeProduct(product([image])), { name: "Название из каталога", href: "/product/family", image });
  const pipe = { ...image, scope: "variant", lengths_mm: [1000] };
  assert.equal(homeProduct(product([pipe])).href, "/product/family?length=1000");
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
  assert.doesNotMatch(block, /₽|В корзину|<button/);
});

test("mobile showcase uses viewport-height space and one large swipeable card without changing desktop", () => {
  const css = readFileSync(new URL("../components/HomeProductShowcase.module.css", import.meta.url), "utf8");
  const mobile = css.slice(css.indexOf("@media (max-width: 600px)"));
  assert.match(css, /grid-template-columns: repeat\(6, minmax\(0, 1fr\)\)/);
  assert.match(css, /overflow-x: auto/);
  assert.match(mobile, /min-height: calc\(100svh - 72px\)/);
  assert.match(mobile, /flex-basis: 100%/);
  assert.match(mobile, /\.photo[^}]*aspect-ratio: auto/);
  assert.doesNotMatch(mobile, /overflow-y: auto|position: fixed|100vw/);
});
