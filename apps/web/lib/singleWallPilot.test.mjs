import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");

test("diameter 100 defaults to the table execution without overriding an explicit SKU, length or other diameter", () => {
  const page = read("../app/product/[slug]/page.tsx");
  const source = page.slice(page.indexOf("function selectSku("), page.indexOf("function diameterLabel("));
  const code = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const select = new Function("productSkus", "productDiameterValue", `${code};return selectSku;`)(product => product.skus, sku => `${sku.diameter_mm}:`);
  const galvanized = { id: "galv", article: "galv", slug: "galv", diameter_mm: 100, length_mm: 1000 };
  const standard = { id: "standard", article: "standard", slug: "standard", diameter_mm: 100, outer_diameter_mm: null, length_mm: 1000, steel_grade: "AISI 304", wall_thickness_mm: "0.80", material: "нержавеющая сталь" };
  const short = { ...standard, id: "short", article: "short", slug: "short", length_mm: 150 };
  const other = { ...galvanized, id: "other", article: "other", slug: "other", diameter_mm: 115 };
  const thin = { ...standard, id: "thin", article: "thin", slug: "thin", wall_thickness_mm: "0.50" };
  const product = { slug: "odnostennyi-truba", skus: [galvanized, other, short, thin, standard] };
  assert.equal(select(product, undefined, "100:").id, "standard");
  assert.equal(select(product, "galv", "100:").id, "galv");
  assert.equal(select(product, "thin", "100:").id, "thin");
  assert.equal(select(product, undefined, "100:", 150).id, "short");
  assert.equal(select(product, undefined, "115:").id, "other");
  assert.equal(select({ ...product, slug: "other-family" }, undefined, "100:").id, "galv");
  assert.equal(select({ ...product, skus: [galvanized] }, undefined, "100:").id, "galv");
});

test("the single-wall category has a purchase-focused heading and scoped diameter label", () => {
  const category = read("../components/CatalogCategoryView.tsx");
  assert.match(category, /category.slug === "odnokonturnye-truby" \? "Купить одноконтурные трубы для дымохода" : category.name/);
  assert.match(category, /Одноконтурные \(одностенные\).*диаметру, длине, марке и толщине стали/);
  assert.match(category, /как разгонный участок дымохода от отопительного прибора до утеплённой части системы/);
  assert.match(category, /Для замены существующей трубы проверьте диаметр и посадку соединения/);
  assert.match(category, /diameterLabel=\{showSingleWallContent \? "Диаметр, мм" : undefined\}/);
  assert.match(read("../components/CatalogVariantFilters.tsx"), /diameterLabel = "Диаметр d\/D"/);
});

test("only the diameter-100 single-wall pilot relabels inferred links; rule messages and links remain", () => {
  const product = read("../components/ProductExperience.tsx");
  assert.match(product, /singleWallComparison = product.slug === "odnostennyi-truba" && diameterMm === 100/);
  assert.match(product, /singleWallComparison \? "Изделия для сравнения" : "Совместимые изделия"/);
  assert.match(product, /Совпадение диаметра не подтверждает совместимость/);
  assert.match(product, /compatibilityMessages.map/);
  assert.match(product, /<CompatibleProductFamilyCard/);
  assert.match(product, /comparisonOnly=\{singleWallComparison\}/);
  assert.match(product, /purpose = comparisonOnly \? null : compatiblePurpose\(selected\)/);
});

test("the visible commercial product heading follows the active SKU and is limited to single-wall diameter 100", () => {
  const source = read("../components/ProductExperience.tsx");
  const heading = source.slice(source.indexOf("function productHeading("), source.indexOf("function photoFromValue("));
  const code = ts.transpileModule(heading, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const render = new Function("skuSeoText", `${code};return productHeading;`)(sku => sku?.attributes?.sku_seo?.h1 ?? null);
  const product = { slug: "odnostennyi-truba", name: "Одноконтурная труба" };
  const sku = { diameter_mm: 100, outer_diameter_mm: null };
  assert.equal(render(product, sku), "Купить одноконтурную трубу для дымохода Ø100 мм");
  assert.equal(render(product, { ...sku, diameter_mm: 115 }), "Одноконтурная труба 115 мм");
  assert.equal(render({ ...product, slug: "another-family" }, sku), "Одноконтурная труба 100 мм");
  assert.equal(render(product, null), "Одноконтурная труба");
  assert.equal(render(product, { ...sku, outer_diameter_mm: 200 }), "Одноконтурная труба 100/200 мм");
  assert.equal((source.match(/<h1\b/g) ?? []).length, 1);
  assert.equal((read("../components/CatalogCategoryView.tsx").match(/<h1\b/g) ?? []).length, 1);
});

test("one contextual link is added inside the existing roof article's initial section", () => {
  const articles = read("guideArticles.ts");
  const anchor = "[Одноконтурная труба для дымохода](/catalog/odnokonturnye-truby)";
  assert.equal(articles.split(anchor).length - 1, 1);
  const roof = articles.slice(articles.indexOf('slug: "dymohod-cherez-krovlyu"'), articles.indexOf('slug: "komplekt-dymohoda-dlya-pechi"'));
  assert.ok(roof.includes(anchor));
});
