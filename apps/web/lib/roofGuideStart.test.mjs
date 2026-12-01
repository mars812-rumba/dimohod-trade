import assert from "node:assert/strict";
import test from "node:test";
import { roofGuideStartParts, roofGuideStartLines } from "./roofGuideStart.ts";

const lineFor = part => ({
  article: part.article, product_slug: part.productSlug,
  diameter_mm: part.diameter_mm, outer_diameter_mm: part.outer_diameter_mm,
  length_mm: part.length_mm, sku_id: 'current-id', primary_image: { url: '/media/current.webp' },
});

test("stove start preserves the owner's order from bare pipe to sandwich", () => {
  assert.deepEqual(roofGuideStartParts.map(part => part.productSlug), [
    'odnostennyi-truba', 'odnostennyi-shiber-povorotnyi', 'sendvich-zaglushka-opornaya', 'sendvich-truba',
  ]);
  assert.equal(roofGuideStartParts[0].length_mm,1000);
  assert.equal(roofGuideStartParts[3].outer_diameter_mm,220);
});

test("stove start follows exact catalogue identities even when specification order changes", () => {
  const lines=roofGuideStartParts.map(lineFor).reverse();
  for(const part of roofGuideStartLines(lines)) {
    assert.equal(part.line.article,part.article);
    assert.equal(part.line.primary_image.url,'/media/current.webp');
  }
});

test("a similar diameter or another pipe length never replaces the specified article", () => {
  const part=roofGuideStartParts[0];
  for(const wrong of [
    { ...lineFor(part), article:'another-article' },
    { ...lineFor(part), product_slug:'another-family' },
    { ...lineFor(part), length_mm:500 },
    { ...lineFor(part), diameter_mm:115 },
  ]) assert.equal(roofGuideStartLines([wrong])[0].line,null);
});

test("missing kit data retains the explanations without fabricating a SKU or a photo", () => {
  const parts=roofGuideStartLines([]);
  assert.equal(parts.length,4);
  assert.ok(parts.every(part=>part.description && part.line===null));
});
