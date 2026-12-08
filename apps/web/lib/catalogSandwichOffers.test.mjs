import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const offers = read("../components/CatalogSandwichOffers.tsx");
const category = read("../components/CatalogCategoryView.tsx");

test("pilot uses actual filtered offers and exact selected variant URLs, not fixed prices", () => {
  assert.match(offers, /getSandwichOffers\(selected, selection\)/);
  assert.match(offers, /ordered\.includes\(d\)/);
  assert.match(offers, /\.slice\(0, 6\)/);
  assert.doesNotMatch(offers, /Promise\.all|getProducts\(/);
  assert.match(offers, /productSelectionPath\(item\.slug, item, item\.selected_sku\)/);
  assert.match(offers, /format\(Number\(item\.price_rub\)\)/);
  assert.match(offers, /Number\.isFinite/);
  assert.match(offers, /\.catch\(\(\) => null\)/);
  assert.doesNotMatch(offers, /use client|useEffect|В наличии|лучшее|популярные|хит продаж/i);
});

test("table labels both contours and distinguishes unit price from the kit", () => {
  for (const label of ["Внутренняя труба", "Наружная труба", "Цена за штуку", "не за комплект дымохода"])
    assert.ok(offers.includes(label));
  assert.match(offers, /scope="col"/);
  assert.match(offers, /scope="row"/);
  assert.match(offers, /tabIndex=\{0\}/);
  assert.match(offers, /href="\/#send-materials"/);
  assert.match(read("../app/page.tsx"), /id="send-materials"/);
});

test("pilot stays on the base sandwich category, retaining filters and existing cards", () => {
  assert.match(category, /category\.slug === "sendvich-truby" && !hasQuery && !seoPage/);
  assert.match(category, /showSandwichContent \? \(\s*<CatalogSandwichOffers/);
  assert.match(category, /<CatalogVariantFilters/);
  assert.match(category, /<CatalogProductCard/);
  assert.match(category, /"sandwich-filters" : undefined/);
  assert.ok(category.indexOf("<CatalogSandwichOffers") < category.indexOf("<CatalogVariantFilters"));
  assert.match(category, /!showSandwichContent \? <div className="catalog-result-count"/);
});

test("examples use the approved 304 inside / 430 0.5 outside selection, not first facet values", () => {
  const selection = category.match(/<CatalogSandwichOffers[\s\S]*?selection=\{\{([\s\S]*?)\}\}/)?.[1];
  assert.ok(selection);
  assert.match(selection, /steelGrade: "AISI 304"/);
  assert.match(selection, /outerSteelGrade: "AISI 430"/);
  assert.match(selection, /outerWallThickness: "0\.5"/);
  assert.doesNotMatch(selection, /preferred|wallThickness:/);
  assert.match(category, /defaultOuterPipe = category\.slug === "sendvich-truby" \? "stainless\|AISI 430\|0\.5" : undefined/);
  assert.match(category, /selectedOrFirst\(appliedOuterPipe \?\? defaultOuterPipe, availableFilters\.outer_pipes\)/);
  assert.match(category, /selectedFilter\(query\.inner_thickness, availableFilters\.wall_thicknesses\)/);
});
