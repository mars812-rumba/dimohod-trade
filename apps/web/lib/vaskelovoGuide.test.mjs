import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { guideArticleBySlug, vaskelovoPhotos } from "./guideArticles.ts";
import { vaskelovoCost as cost } from "./vaskelovoGuide.ts";

test("the Vaskelovo proposal separates the goods subtotal from the overall total", () => {
  assert.equal(cost.stoveBeforeDiscount + cost.chimneyBeforeDiscount - cost.goodsDiscount, cost.goodsAfterDiscount);
  assert.equal(cost.goodsAfterDiscount + cost.installation + cost.wallProtection + cost.supplies + cost.delivery, cost.total);
  assert.equal(cost.total, 141279);
  assert.equal(cost.proposalDate, "2026-12-02");
});

test("Vaskelovo keeps all six supplied photos and uses the exterior for its cover", () => {
  const article = guideArticleBySlug["dymohod-po-fasadu-vaskelovo"];
  assert.equal(vaskelovoPhotos.length, 6);
  assert.equal(article.image, vaskelovoPhotos[3].src);
  assert.equal(article.cardImage.src, article.image);
  const displayed = [{ src: article.image }, ...article.introImages, ...article.sections.flatMap(section => section.images ?? [])];
  assert.equal(new Set(displayed.map(image => image.src)).size, displayed.length, "the cover must not repeat in the article body");
  assert.deepEqual(new Set(displayed.map(image => image.src)), new Set(vaskelovoPhotos.map(image => image.src)));
  for (const photo of displayed) {
    const bytes = readFileSync(new URL(`../public${photo.src}`, import.meta.url));
    assert.equal(bytes.toString("ascii", 8, 12), "WEBP");
    assert.ok(bytes.length < 300000);
  }
});

test("the object case and the existing route comparison link to each other", () => {
  const article = guideArticleBySlug["dymohod-po-fasadu-vaskelovo"];
  const comparison = guideArticleBySlug["dymohod-cherez-stenu"];
  assert.equal(comparison.layout, "route-comparison");
  assert.ok(comparison.sections.find(section => section.id === "lampovo"));
  assert.ok(comparison.sections.some(section => section.links?.some(link => link.href === `/guides/${article.slug}`)));
  assert.ok(article.sections.some(section => section.links?.some(link => link.href === `/guides/${comparison.slug}`)));
});

test("the height diagram draws its ten-degree limit at ten degrees", () => {
  const svg = readFileSync(new URL("../public/images/guides/chimney-height-ridge.svg", import.meta.url), "utf8");
  const line = svg.match(/id="ten-degree-line" d="M([\d.]+) ([\d.]+) L([\d.]+) ([\d.]+)"/);
  assert.ok(line, "the limit must be a measurable line, not just a label");
  const [, x1, y1, x2, y2] = line.map(Number);
  const degrees = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI;
  assert.ok(Math.abs(degrees - 10) < 0.001, `actual angle: ${degrees}`);
});

test("the new height guidance identifies its exact normative requirement and current amendment", () => {
  const article = guideArticleBySlug["dymohod-po-fasadu-vaskelovo"];
  assert.ok(article.sections.some(section => section.id === "chimney-height"));
  assert.ok(article.sources.some(source => new URL(source.href).pathname === "/rntd/paragraph/358391"));
  assert.ok(article.sources.some(source => new URL(source.href).hostname === "protect.gost.ru"));
});
