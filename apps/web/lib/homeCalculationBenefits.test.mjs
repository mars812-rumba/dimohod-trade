import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { renderHomepage } from "./homePageTestHarness.mjs";

const appRoot = fileURLToPath(new URL("../", import.meta.url));
const html = await renderHomepage();
const pageSource = readFileSync(new URL("../app/page.tsx", import.meta.url), "utf8");
const mockupSource = readFileSync(new URL("../components/PhoneMockup3D.tsx", import.meta.url), "utf8");

test("homepage offers one live estimate and one explanation instead of the phone and product demos", () => {
  assert.equal((html.match(/id="quick-estimate"/g) ?? []).length, 1);
  assert.equal((html.match(/id="estimate-explanation-title"/g) ?? []).length, 1);
  assert.match(html, /Принятые размеры и допущения указаны рядом с результатом/);
  assert.match(html, /Монтаж рассчитывается отдельно/);
  assert.doesNotMatch(pageSource, /<PhoneMockup3D|<ProductGalleryPreview|<CompatibleProductsCarousel|featuredProductCard/);
  assert.doesNotMatch(html, /Фрагмент карточки товара|Узнайте ориентировочную стоимость|Индивидуальная монтажная схема под ваш замер/);
});

test("removing the homepage phone demo preserves its reusable component and WebP assets", () => {
  for (const fileName of ["screen-1.webp", "screen-2.webp", "screen-3.webp", "screen-4.webp"]) {
    assert.ok(existsSync(`${appRoot}public/images/home/phone-mockup/${fileName}`));
    assert.ok(mockupSource.includes(fileName));
  }
  assert.doesNotMatch(html, /phone-mockup\/screen-/);
  assert.match(html, /data-quick-source="homepage-quick-estimate"/);
});

test("mobile route examples stack without a carousel and keep both exact catalog destinations", () => {
  const css = readFileSync(new URL("../components/HomeReadyKitRoutes.module.css", import.meta.url), "utf8");
  const mobile = css.slice(css.indexOf("@media (max-width: 720px)"));
  assert.match(mobile, /\.routes\s*\{[^}]*grid-template-columns: minmax\(0, 1fr\)/);
  for (const slug of ["roof-4-d115", "wall-3-d115"]) {
    assert.equal((html.match(new RegExp(`href="/komplekty/${slug}"`, "g")) ?? []).length, 2);
  }
  assert.match(html, /3 м вверх по фасаду, Ø115 мм/);
  assert.match(html, /Все комплекты и диаметры/);
});
