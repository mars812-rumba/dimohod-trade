import assert from "node:assert/strict";
import test from "node:test";
import { roofGuideImage } from "./roofGuideMedia.ts";

const family = media => ({ extra_attributes: { media } });
const general = { url: "/media/current-general.webp", role: "general", scope: "family" };
const top = { url: "/media/current-top.webp", role: "top", scope: "family" };

test("roof guide follows current catalogue media and prefers the clamp's top view", () => {
  assert.equal(roofGuideImage(family([top, general])), general);
  assert.equal(roofGuideImage(family([general, top]), true), top);
  const changed = { ...general, url: "/media/replaced-general.webp?v=2" };
  assert.equal(roofGuideImage(family([changed])).url, changed.url);
});

test("a missing top view falls back to the real general image", () => {
  assert.equal(roofGuideImage(family([general]), true), general);
});

test("an explanatory family illustration never silently selects variant-specific media", () => {
  const variants = [
    { ...top, scope: "sku" },
    { ...top, scope: "variant" },
    { ...top, sku_specific: true },
    { ...top, diameter_specific: true },
  ];
  assert.equal(roofGuideImage(family([...variants, general]), true), general);
  assert.equal(roofGuideImage(family(variants), true), null);
});

test("missing or malformed catalogue media leaves the text/link available without a fake image", () => {
  for (const product of [null, { extra_attributes: {} }, family(null), family([null, {}, { url: 5 }, { url: "" }])]) {
    assert.equal(roofGuideImage(product, true), null);
  }
});
