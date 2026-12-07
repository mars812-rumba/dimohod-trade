import assert from "node:assert/strict";
import test from "node:test";
import { catalogTerminationHelp, catalogTerminationImage } from "./catalogTerminationHelp.ts";

test("the two termination categories explain their own distinct product families", () => {
  const sandwich = catalogTerminationHelp("sendvich-ogolovki-i-deflektory");
  const single = catalogTerminationHelp("ogolovki-i-deflektory");
  assert.deepEqual(sandwich.products.map(item => item.slug), [
    "sendvich-ogolovok-konus", "sendvich-ogolovok-zont-konus", "sendvich-ogolovok-deflektor-konus",
  ]);
  assert.deepEqual(single.products.map(item => item.slug), [
    "odnostennyi-ogolovok-zont", "odnostennyi-ogolovok-deflektor",
  ]);
});

test("termination help does not override unrelated category descriptions", () => {
  for (const slug of ["sendvich-truby", "odnokonturnye-truby", "otvody", "", "toString"]) {
    assert.equal(catalogTerminationHelp(slug), null);
  }
});

test("family comparisons omit missing and variant-specific images", () => {
  const image = { url: "/media/head.webp", scope: "family" };
  assert.equal(catalogTerminationImage({ primary_image: image }), image);
  assert.equal(catalogTerminationImage({ primary_image: { url: "/media/legacy.png" } }).url, "/media/legacy.png");
  assert.equal(catalogTerminationImage({ primary_image: null }), null);
  for (const variant of [{ scope: "variant" }, { scope: "sku" }, { sku_specific: true }, { diameter_specific: true }]) {
    assert.equal(catalogTerminationImage({ primary_image: { ...image, ...variant } }), null);
  }
});
