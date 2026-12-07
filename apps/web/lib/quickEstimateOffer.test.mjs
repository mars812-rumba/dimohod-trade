import assert from "node:assert/strict";
import test from "node:test";
import { canOfferDiscount, offerState, offerCountdown, offerEstimate, quickOfferIdentity, quickOfferCapabilityId } from "./quickEstimateOffer.ts";

test("anonymous offer IDs retain 128 random bits with and without secure-context randomUUID", () => {
  assert.equal(quickOfferCapabilityId({ randomUUID: () => "01234567-89ab-cdef-0123-456789abcdef" }), "0123456789abcdef0123456789abcdef");
  let bytesRequested = 0;
  const id = quickOfferCapabilityId({ getRandomValues(bytes) {
    bytesRequested = bytes.length;
    bytes.forEach((_, i) => { bytes[i] = i * 17; });
    return bytes;
  } });
  assert.equal(bytesRequested, 16);
  assert.equal(id, "00112233445566778899aabbccddeeff");
});

const now = Date.parse("2026-11-30T10:00:00Z");
const base = { profileName: "Быстрый расчёт", measurements: [{ label: "Объект", value: "Дом" }],
  lines: [{ key: "pipe", skuId: "test-sku", quantity: 2, unitPriceRub: 1, lineTotalRub: 2, matchStatus: "exact" }],
  unpricedLineCount: 0, calculationErrors: [], knownSubtotalRub: 2 };
const offer = { id: "a".repeat(32), server_now: new Date(now).toISOString(), expires_at: new Date(now + 600_000).toISOString(),
  subtotal_rub: 50000, discount_rub: 1500, total_rub: 48500, discount_percent: 3, price_lock: null,
  estimate: { lines: [{key:"pipe", unit_price_rub:25000, line_total_rub:50000}], known_subtotal_rub:50000 } };

test("only a complete priced BOM qualifies for the discount", () => {
  assert.equal(canOfferDiscount(base), true);
  for (const change of [{unpricedLineCount:1}, {calculationErrors:["Missing measurements"]}, {lines:[]},
    {lines:[{...base.lines[0],skuId:null}]}, {lines:[{...base.lines[0],unitPriceRub:null}]},
    {lines:[{...base.lines[0],matchStatus:"missing"}]}]) assert.equal(canOfferDiscount({...base,...change}), false);
});

test("the same composition retains its identity when prices and browser timestamps change", () => {
  assert.equal(quickOfferIdentity(base), quickOfferIdentity({...base, generatedAt:new Date(), knownSubtotalRub:999,
    lines:[{...base.lines[0],unitPriceRub:999,lineTotalRub:1998}]}));
  assert.notEqual(quickOfferIdentity(base), quickOfferIdentity({...base,lines:[{...base.lines[0],quantity:3}]}));
});

test("ten minute deadline and twenty-four hour hold expire at their exact boundaries", () => {
  assert.equal(offerCountdown(offer.expires_at,now),"10:00");
  assert.equal(offerCountdown(offer.expires_at,now+1001),"09:59");
  assert.equal(offerCountdown(offer.expires_at,now+600_000),"00:00");
  assert.equal(offerCountdown(offer.expires_at,now+900_000),"00:00");
  assert.equal(offerState(offer,now+599_999),"active");
  assert.equal(offerState(offer,now+600_000),"expired");
  const locked={...offer,price_lock:{valid_until:new Date(now+86400_000).toISOString()}};
  assert.equal(offerState(locked,now+600_000),"locked");
  assert.equal(offerState(locked,now+86400_000),"hold_expired");
});

test("BOM, total, and PDF data use the same server snapshot while an offer is valid", () => {
  const priced=offerEstimate(base,offer,now);
  assert.equal(priced.knownSubtotalRub,50000);
  assert.equal(priced.lines[0].lineTotalRub,50000);
  assert.equal(priced.lines[0].unitPriceRub,25000);
  assert.equal(priced.totalAfterDiscountRub,48500);
  assert.equal(priced.discountAmountRub,1500);
  assert.equal(base.knownSubtotalRub,2);
  assert.equal(offerEstimate(base,offer,now+600_000),base);
});
