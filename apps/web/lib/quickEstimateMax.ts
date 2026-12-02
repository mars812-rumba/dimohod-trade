import type { ChimneyEstimate } from "./chimneyEstimate";
import type { QuickEstimateLead } from "./quickEstimateLead";

/** Copy only quote content. Contact details and access tokens stay on the site. */
export function quickEstimateMaxMessage(estimate: ChimneyEstimate | null, lead: Pick<QuickEstimateLead, "id"> | null): string {
  const rub = (value: number) => new Intl.NumberFormat("ru-RU", {
    style: "currency", currency: "RUB", maximumFractionDigits: 2,
  }).format(value);
  const savedId = lead && /^[a-f0-9]{32}$/.test(lead.id) ? lead.id : null;
  const lines = ["Здравствуйте! Хочу обсудить расчёт дымохода.", ...(savedId ? [`Номер расчёта: ${savedId}`] : [])];
  if (!estimate) return savedId ? lines.join("\n") : "";
  const discounted = !estimate.unpricedLineCount && estimate.discountEnabled
    && typeof estimate.discountPercent === "number" && estimate.discountPercent > 0
    && typeof estimate.totalAfterDiscountRub === "number" && Number.isFinite(estimate.totalAfterDiscountRub);
  const total = discounted ? estimate.totalAfterDiscountRub! : estimate.knownSubtotalRub;
  const price = estimate.unpricedLineCount ? "Стоимость позиций с известной ценой"
    : discounted ? `Стоимость комплекта со скидкой ${estimate.discountPercent}%` : "Стоимость комплекта";
  lines.push(`${price}: ${rub(total)}.`, "Расчёт предварительный. Монтаж и доставка не включены.");
  if (estimate.unpricedLineCount) lines.push(`Без цены: ${estimate.unpricedLineCount} поз. Полную стоимость нужно уточнить.`);
  if (!savedId) {
    lines.push("", ...estimate.measurements.map(item => `${item.label}: ${item.value}`), "", "Состав комплекта:",
      ...estimate.lines.map(line => `${line.skuName || line.label}${line.article ? ` (${line.article})` : ""} — ${line.quantity} шт.`));
  }
  return lines.join("\n");
}

function legacyCopy(text: string): boolean {
  if (typeof document === "undefined") return false;
  const active = document.activeElement;
  const field = document.createElement("textarea");
  field.value = text;
  field.readOnly = true;
  field.style.cssText = "position:fixed;left:0;top:0;opacity:0;font-size:16px;pointer-events:none";
  document.body.appendChild(field);
  try {
    field.focus({ preventScroll: true });
    field.select();
    return document.execCommand("copy");
  } catch { return false; }
  finally {
    field.remove();
    if (active instanceof HTMLElement) active.focus({ preventScroll: true });
  }
}

export async function copyQuickEstimateText(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* Older browsers or denied permissions can still allow a user-initiated copy. */ }
  return legacyCopy(text);
}
