import type { ChimneyEstimate } from "./chimneyEstimate";

/** HTTP previews lack randomUUID; keep the same 128-bit random capability there. */
export function quickOfferCapabilityId(random: Crypto = globalThis.crypto): string {
  if (typeof random.randomUUID === "function") return random.randomUUID().replaceAll("-", "");
  return Array.from(random.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, "0")).join("");
}

export type QuickPriceLock = {
  offer_id: string;
  reserved_at: string;
  valid_until: string;
  discount_percent: number;
  subtotal_rub: number;
  discount_rub: number;
  total_rub: number;
};
export type QuickPriceOffer = {
  id: string;
  server_now: string;
  expires_at: string;
  discount_percent: number;
  subtotal_rub: number;
  discount_rub: number;
  total_rub: number;
  price_lock: QuickPriceLock | null;
  estimate: {
    known_subtotal_rub: number;
    lines: Array<{ key: string; unit_price_rub: number; line_total_rub: number; sku_name: string | null; article: string | null }>;
  };
};
export function quickOfferIdentity(estimate: ChimneyEstimate): string {
  return JSON.stringify([estimate.profileName, estimate.measurements,
    estimate.lines.map(line => [line.key, line.skuId, line.quantity])]);
}
export function canOfferDiscount(estimate: ChimneyEstimate): boolean {
  return estimate.lines.length > 0 && !estimate.calculationErrors.length && !estimate.unpricedLineCount
    && estimate.lines.every(line => line.skuId && line.unitPriceRub !== null && line.unitPriceRub > 0 && line.matchStatus !== "missing");
}
export function offerState(offer: QuickPriceOffer, serverNow: number): "active" | "expired" | "locked" | "hold_expired" {
  if (offer.price_lock) return serverNow < Date.parse(offer.price_lock.valid_until) ? "locked" : "hold_expired";
  return serverNow < Date.parse(offer.expires_at) ? "active" : "expired";
}
export function offerCountdown(deadline: string, serverNow: number): string {
  const seconds = Math.max(0, Math.ceil((Date.parse(deadline) - serverNow) / 1000));
  return `${Math.floor(seconds / 60).toString().padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`;
}
export function formatOfferRub(value: number): string {
  return new Intl.NumberFormat("ru-RU", { style: "currency", currency: "RUB", maximumFractionDigits: 2 }).format(value);
}
export function offerDate(value: string): string {
  return `${new Intl.DateTimeFormat("ru-RU", { timeZone: "Europe/Moscow", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }).format(new Date(value))} МСК`;
}
export function offerEstimate(base: ChimneyEstimate, offer: QuickPriceOffer | null, serverNow: number): ChimneyEstimate {
  if (!offer || !["active", "locked"].includes(offerState(offer, serverNow))) return base;
  const prices = new Map(offer.estimate.lines.map(line => [line.key, line]));
  return {
    ...base,
    lines: base.lines.map(line => {
      const price = prices.get(line.key);
      return price ? { ...line, unitPriceRub: price.unit_price_rub, lineTotalRub: price.line_total_rub,
        skuName: price.sku_name ?? line.skuName, article: price.article ?? line.article } : line;
    }),
    knownSubtotalRub: offer.subtotal_rub,
    discountEnabled: true, discountPercent: offer.discount_percent,
    discountAmountRub: offer.discount_rub, totalAfterDiscountRub: offer.total_rub,
  };
}
