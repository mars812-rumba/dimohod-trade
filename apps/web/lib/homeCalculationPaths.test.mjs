import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { renderHomepage, renderHero } from "./homePageTestHarness.mjs";

const page = readFileSync(new URL("../app/page.tsx", import.meta.url), "utf8");
const header = readFileSync(new URL("../components/SiteHeader.tsx", import.meta.url), "utf8");

const choicePage = readFileSync(new URL("../app/raschet/page.tsx", import.meta.url), "utf8");
const quickPage = readFileSync(new URL("../app/bystryy-raschet/page.tsx", import.meta.url), "utf8");

test("homepage preserves the hero then embeds the shared quick estimate before routes and works", async () => {
  const html = await renderHomepage();
  const positions = [html.indexOf('<h1'), html.indexOf('id="quick-estimate"'), html.indexOf('id="home-routes"'), html.indexOf('id="works-title"')];
  assert.ok(positions.every(index => index >= 0));
  assert.deepEqual(positions, [...positions].sort((a, b) => a - b));
  assert.equal((html.match(/<h1\b/g) ?? []).length, 1);
  assert.equal((page.match(/<HomeQuickEstimate\b/g) ?? []).length, 1);
  assert.match(quickPage, /<HomeQuickEstimate\b/);
  assert.match(html, /data-quick-source="homepage-quick-estimate"/);
  assert.doesNotMatch(page, /<PhoneMockup3D|<HomeGuidedShowcase|Начать расчёт/);
});

test("one explanation separates the preliminary goods price from specialist review", async () => {
  const html = await renderHomepage();
  assert.equal((html.match(/id="estimate-explanation-title"/g) ?? []).length, 1);
  assert.match(html, /Быстрый расчёт показывает состав и стоимость изделий по вашим ответам/);
  assert.match(html, /Монтаж рассчитывается отдельно/);
  assert.match(html, /Перед заказом специалист уточнит модель печи, размеры и условия прохода дымохода/);
  assert.doesNotMatch(page, /styles\.(?:positioningSection|safetySection|trustSection)/);
  assert.match(html, /href="\/configurator"/);
  assert.match(html, /href="\/zamery"/);
});

test("hero scrolls to the embedded estimate while global navigation retains format choice", async () => {
  const html = await renderHomepage();
  assert.match(html, /href="#quick-estimate"/);
  assert.match(html, /Рассчитать комплект/);
  assert.match(renderHero(), /href="\/bystryy-raschet"/);
  assert.match(renderHero({ calculationHref: "#quick-estimate" }), /href="#quick-estimate"/);
  assert.match(header, /header-configurator" href="\/raschet">\s*Расчёт/);
});


test("format choice routes to standalone quick and deep flows", () => {
  assert.match(choicePage, /href="\/bystryy-raschet"/);
  assert.match(choicePage, /href="\/zamery\?edit=1"/);
  assert.doesNotMatch(choicePage, /±30%/);
  assert.match(choicePage, /Перед заказом менеджер проверит состав и итоговую стоимость/);
  assert.match(quickPage, /<HomeQuickEstimate/);
  assert.match(quickPage, /href="\/raschet"/);
});

test("quick estimate is first in DOM order and has the primary cost action", () => {
  assert.ok(choicePage.indexOf('className={styles.quickChoice}') < choicePage.indexOf('className={styles.exactChoice}'));
  assert.match(choicePage, /className=\{styles\.primaryAction\} href="\/bystryy-raschet">\s*Рассчитать стоимость/);
  assert.match(choicePage, /className=\{styles\.secondaryAction\} href="\/zamery\?edit=1"/);
  assert.match(choicePage, /Быстрый расчёт стоимости/);
  assert.match(choicePage, /Результат после указания номера телефона/);
  assert.doesNotMatch(choicePage, /Прикинуть бюджет|перенесём автоматически/);
});
