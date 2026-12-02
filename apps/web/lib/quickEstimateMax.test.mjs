import assert from "node:assert/strict";
import test from "node:test";
import { quickEstimateMaxMessage, copyQuickEstimateText } from "./quickEstimateMax.ts";

const estimate = {
  knownSubtotalRub: 50000, unpricedLineCount: 0,
  measurements: [{ label: "Маршрут", value: "Через стену" }],
  lines: [{ label: "Труба", skuName: "Труба Ø120 мм", article: "PIPE-120", quantity: 3 }],
};
const rub = value => new Intl.NumberFormat("ru-RU", { style: "currency", currency: "RUB", maximumFractionDigits: 2 }).format(value);

test("a saved quote copies its real searchable ID and displayed total without contact details or access capabilities", () => {
  const lead = { id: "a".repeat(32), callbackToken: "CALLBACK_SECRET", priceLock: { offer_id: "OFFER_SECRET" },
    customer: { name: "Private customer", contact: "+79991234567" } };
  const text = quickEstimateMaxMessage({ ...estimate, customer: lead.customer, sourceUrl: "https://example.com/#token=MANAGER_SECRET" }, lead);
  assert.ok(text.includes(`Номер расчёта: ${lead.id}`));
  assert.ok(text.includes(rub(50000)));
  assert.doesNotMatch(text, /SECRET|79991234567|Private customer|example\.com/);
  assert.doesNotMatch(text, /Состав комплекта/);
});

test("an unsaved quote shares its actual composition instead of inventing an order number", () => {
  const text = quickEstimateMaxMessage(estimate, null);
  assert.ok(text.includes("Маршрут: Через стену"));
  assert.ok(text.includes("Труба Ø120 мм (PIPE-120) — 3 шт."));
  assert.ok(text.includes(rub(50000)));
  assert.doesNotMatch(text, /Номер|№|Заказ/);
});

test("copied pricing follows the visible discount and distinguishes a partial price", () => {
  const discounted = { ...estimate, discountEnabled: true, discountPercent: 3, totalAfterDiscountRub: 48500 };
  assert.ok(quickEstimateMaxMessage(discounted, null).includes(`со скидкой 3%: ${rub(48500)}`));
  const expired = quickEstimateMaxMessage({ ...discounted, discountEnabled: false }, null);
  assert.ok(expired.includes(rub(50000)));assert.doesNotMatch(expired, /скидк/);
  const partial = quickEstimateMaxMessage({ ...discounted, unpricedLineCount: 2 }, null);
  assert.ok(partial.includes("Стоимость позиций с известной ценой"));
  assert.ok(partial.includes("Без цены: 2 поз."));assert.doesNotMatch(partial, /скидк/);
});

test("a pending price copies only an existing ID and never a temporary zero total", () => {
  assert.equal(quickEstimateMaxMessage(null, null), "");
  assert.equal(quickEstimateMaxMessage(null, { id: "a".repeat(32) }), `Здравствуйте! Хочу обсудить расчёт дымохода.\nНомер расчёта: ${"a".repeat(32)}`);
});

test("copy reports success only after the clipboard accepts the text", async t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  t.after(() => { if (original) Object.defineProperty(globalThis, "navigator", original); else delete globalThis.navigator; });
  let written = "";
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: { clipboard: { writeText: async text => { written = text; } } } });
  assert.equal(await copyQuickEstimateText("Расчёт 123"), true);
  assert.equal(written, "Расчёт 123");
  navigator.clipboard.writeText = async () => { throw new Error("denied"); };
  assert.equal(await copyQuickEstimateText("Расчёт 123"), false);
});
