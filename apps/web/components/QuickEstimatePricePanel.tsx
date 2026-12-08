"use client";

import type { ChimneyEstimate } from "@/lib/chimneyEstimate";
import { formatOfferRub } from "@/lib/quickEstimateOffer";
import type { QuickEstimateLead } from "@/lib/quickEstimateLead";
import { QuickEstimateManagerActions } from "./QuickEstimateManagerActions";
import styles from "./HomeQuickEstimate.module.css";

export function QuickEstimatePricePanel({ estimate, lead, api, catalogLoading, onSubmitted }: {
  estimate: ChimneyEstimate;
  lead: QuickEstimateLead;
  catalogLoading: boolean;
  api: string;
  onSubmitted: (lead: QuickEstimateLead) => void;
}) {
  return <div className={styles.offerPanel}>
    <div className={styles.offerHeading}>
      <h4>{estimate.unpricedLineCount ? "Стоимость позиций с известной ценой" : "Стоимость комплекта"}</h4>
    </div>
    <strong className={styles.offerTotal}>{catalogLoading ? "Считаем…" : formatOfferRub(estimate.knownSubtotalRub)}</strong>
    {!catalogLoading && estimate.unpricedLineCount > 0 ? <p className={styles.offerUnpriced} role="status">Без цены: {estimate.unpricedLineCount} поз. Менеджер уточнит полную стоимость.</p> : null}
    <p className={styles.offerScope}>{estimate.lines.length} позиций · {estimate.totalUnits} изделий. Только комплект изделий, без монтажа и доставки.</p>
    <p className={styles.offerTerms} role="status">Заявка сохранена. Менеджер свяжется с вами по указанному номеру.</p>
    <QuickEstimateManagerActions estimate={catalogLoading ? null : estimate} lead={lead} api={api} disabled={false}
      contactFormId="" contactOpened={false} onRequestContact={() => {}} onCallbackRequested={onSubmitted} />
  </div>;
}
