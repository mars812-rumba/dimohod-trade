import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const styles = new Proxy({}, { get: (_, key) => String(key) });
const Link = ({ children, ...props }) => React.createElement("a", props, children);
function load(path, dependencies = {}) {
  const compiled = ts.transpileModule(read(path), { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React,
  } }).outputText;
  const exports = {};
  const require = name => {
    if (name.endsWith(".module.css")) return { default: styles };
    if (name === "next/link") return { default: Link };
    if (name in dependencies) return dependencies[name];
    throw new Error(`Unexpected dependency: ${name}`);
  };
  new Function("require", "exports", "React", compiled)(require, exports, React);
  return exports;
}

const { groupReadyKits } = load("./readyKitGroups.ts");

test("batch API serializes every selection in one uncached HTTP request", async context => {
  const { getSandwichOffers } = load("./api.ts");
  const calls = [];
  const payload = { items: [], total: 0, limit: 2, offset: 0 };
  context.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push({ url: new URL(url), options });
    return { ok: true, json: async () => payload };
  });
  assert.equal(await getSandwichOffers(["115:215", "150:250"], {
    length: "1000", material: "stainless", steelGrade: "AISI 304",
    outerMaterial: "stainless", outerSteelGrade: "AISI 430", outerWallThickness: "0.5",
  }), payload);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url.pathname, "/api/v1/products/sandwich-offers");
  assert.deepEqual(calls[0].url.searchParams.getAll("diameter"), ["115:215", "150:250"]);
  assert.equal(calls[0].url.searchParams.get("length_mm"), "1000");
  assert.equal(calls[0].url.searchParams.get("material"), "stainless");
  assert.equal(calls[0].url.searchParams.get("steel_grade"), "AISI 304");
  assert.equal(calls[0].url.searchParams.get("outer_material"), "stainless");
  assert.equal(calls[0].url.searchParams.get("outer_steel_grade"), "AISI 430");
  assert.equal(calls[0].url.searchParams.get("outer_wall_thickness_mm"), "0.5");
  assert.equal(calls[0].url.searchParams.has("wall_thickness_mm"), false);
  assert.equal(calls[0].options.cache, "no-store");
  context.mock.method(globalThis, "fetch", async () => ({ ok: false }));
  await assert.rejects(getSandwichOffers(["115:215"], {}), /Failed to load sandwich offers/);
});

function offersComponent(getSandwichOffers) {
  return load("../components/CatalogSandwichOffers.tsx", {
    "@/lib/api": { getSandwichOffers },
    "@/lib/productLabels": { steelWithThicknessLabel: (steel, thickness) => `${steel} ${thickness}` },
    "@/lib/productUrls": { productSelectionPath: (slug, item, sku) => `/product/${slug}?sku=${sku}` },
  }).CatalogSandwichOffers;
}

test("sandwich offers load once in priority order, keep SKU price and readable mobile labels", async () => {
  const calls = [];
  const Component = offersComponent(async (diameters, selection) => {
    calls.push({ diameters, selection });
    return { items: diameters.map((diameter, index) => ({
      slug: "pipe", selected_sku: `variant-${index}`, selected_sku_id: `id-${index}`,
      diameter_mm: Number(diameter.split(":")[0]), outer_diameter_mm: Number(diameter.split(":")[1]),
      length_mm: 1000, steel_grade: "AISI 304", wall_thickness_mm: index ? "0.8" : "0.5",
      attributes: { outer_steel_grade: "AISI 430", outer_wall_thickness_mm: "0.5" },
      price_rub: index ? null : "1234.56",
    })) };
  });
  const selection = { length: "1000", steelGrade: "AISI 304", outerSteelGrade: "AISI 430", outerWallThickness: "0.5" };
  const html = renderToStaticMarkup(await Component({
    diameters: ["120:220", "150:250", "115:215", "115:215"], selection,
  }));
  assert.deepEqual(calls, [{ diameters: ["115:215", "150:250", "120:220"], selection }]);
  assert.ok(html.indexOf("115/215") < html.indexOf("150/250"));
  assert.ok(html.indexOf("150/250") < html.indexOf("120/220"));
  assert.ok(html.includes('href="/product/pipe?sku=variant-0"'));
  assert.ok(html.includes(new Intl.NumberFormat("ru-RU", {
    style: "currency", currency: "RUB", maximumFractionDigits: 2,
  }).format(1234.56)));
  assert.match(html, /По запросу/);
  assert.match(html, /class="mobileLabel" aria-hidden="true">Цена за штуку/);
  assert.doesNotMatch(html, /прокрутить вправо/);
  assert.match(html, /AISI 304 0\.5/);
  assert.match(html, /AISI 304 0\.8/);
  assert.match(html, /AISI 430 0\.5/);
});

test("sandwich API failure and empty diameter list preserve the fallback and filters link", async () => {
  let calls = 0;
  const Component = offersComponent(async () => { calls++; throw new Error("offline"); });
  for (const diameters of [[], ["115:215"]]) {
    const html = renderToStaticMarkup(await Component({ diameters, selection: {} }));
    assert.match(html, /Примеры исполнений сейчас недоступны/);
    assert.match(html, /href="#sandwich-filters"/);
    assert.doesNotMatch(html, /<table/);
  }
  assert.equal(calls, 1);
});

function kitsComponent(getReadyKits, groups) {
  return load("../components/BanyaReadyKits.tsx", {
    "@/lib/readyKits": { getReadyKits },
    "@/lib/readyKitGroups": { groupReadyKits },
    "./ReadyKitGroupCard": { ReadyKitGroupCard: ({ group }) => {
      groups.push(group);
      return React.createElement("article", { "data-kit-group": group.key }, group.name);
    } },
  }).BanyaReadyKits;
}

test("banya shows only two published groups with original prices and no invented variants", async () => {
  const kits = [["roof", 4, 115], ["roof", 6, 115], ["wall", 3, 150]].map(([route, height_m, diameter_mm]) => ({
    route, height_m, diameter_mm, slug: `${route}-${height_m}-${diameter_mm}`,
    name: "Комплект", image_path: "/kit.webp", total_rub: "12345.67", lines: [],
  }));
  const groups = [];
  const Component = kitsComponent(async () => kits, groups);
  const html = renderToStaticMarkup(await Component());
  assert.deepEqual(groups.map(group => group.key), ["roof-4", "wall-3"]);
  assert.deepEqual(groups.map(group => group.variants.map(variant => variant.diameter_mm)), [[115], [150]]);
  assert.equal(groups[1].variants[0].total_rub, "12345.67");
  assert.match(html, /без монтажа и доставки/);
  assert.match(html, /проверяются отдельно/);
  const landing = read("../components/BanyaScenarioLanding.tsx");
  assert.ok(landing.indexOf("<BanyaReadyKits") < landing.indexOf("<HomeQuickEstimate"));
  assert.match(landing, /href="#banya-ready-kits">Посмотреть составы и цены/);
  assert.match(landing, /id="help-with-selection"/);
});

test("banya keeps kit catalog and calculation accessible when price API is unavailable", async () => {
  const groups = [];
  const Component = kitsComponent(async () => { throw new Error("offline"); }, groups);
  const html = renderToStaticMarkup(await Component());
  assert.deepEqual(groups, []);
  assert.match(html, /Цены сейчас недоступны/);
  assert.match(html, /href="\/komplekty"/);
  assert.match(html, /href="#quick-estimate"/);
});
