import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { renderHomepage } from "./homePageTestHarness.mjs";

test("production appears between the hero and calculator without changing the hero calculation target", async () => {
  const html = await renderHomepage();
  const positions = [html.indexOf("<h1"), html.indexOf('id="home-production"'), html.indexOf('id="quick-estimate"')];
  assert.ok(positions.every(position => position >= 0));
  assert.deepEqual(positions, [...positions].sort((first, second) => first - second));
  assert.match(html.slice(0, positions[1]), /href="#quick-estimate"/);
  const block = html.slice(positions[1], html.indexOf("</section>", positions[1]));
  assert.match(block, /Делаем дымоходы в Санкт-Петербурге с 2014 года/);
  assert.match(block, /В нашем цехе раскраиваем листовую нержавеющую сталь/);
  assert.match(block, /свариваем продольные швы труб лазером/);
  assert.match(block, /Возьмите фотографии печи или план дома — поможем подобрать комплект/);
  assert.match(block, /до 12 лет/);
  assert.match(block, /Срок зависит от марки стали и толщины металла/);
  assert.match(block, /Точные условия указаны в документах на заказ/);
  assert.match(block, /Гарантия на монтаж нашей бригадой — <span[^>]*>3 года/);
  assert.match(block, /href="\/about"[^>]*>Посмотреть производство →/);
  assert.match(block, /href="\/warranty"[^>]*>Условия гарантии →/);
});

test("production reuses the actual about photograph with factual alt and mobile reading order", async () => {
  const html = await renderHomepage();
  const start = html.indexOf('id="home-production"');
  const block = html.slice(start, html.indexOf("</section>", start));
  assert.match(block, /src="\/images\/about\/production-hero.webp"/);
  assert.match(block, /alt="Сотрудник Дымоход Трейд у станка лазерного раскроя в петербургском цехе"/);
  assert.ok(block.indexOf("<h2") < block.indexOf("<figure"));
  assert.ok(block.indexOf("<figure") < block.indexOf("В нашем цехе"));
  const css = readFileSync(new URL("../components/HomeProduction.module.css", import.meta.url), "utf8");
  assert.match(css, /grid-row: 1 \/ span 2/);
  assert.match(css, /@media \(max-width: 760px\)[\s\S]*flex-direction: column/);
  assert.match(css, /white-space: nowrap/);
  assert.doesNotMatch(css, /100svh|100vh|(?:^|[;{])\s*height:\s*\d+px/);
});
