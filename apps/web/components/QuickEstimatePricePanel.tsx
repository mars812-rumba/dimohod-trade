"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { IconArrowRight as ArrowRight, IconClock as Clock, IconLock as Lock, IconCheck as Check } from "@tabler/icons-react";
import type { ChimneyEstimate } from "@/lib/chimneyEstimate";
import type { QuickEstimateLead } from "@/lib/quickEstimateLead";
import { formatOfferRub, offerCountdown, offerDate, offerState } from "@/lib/quickEstimateOffer";
import type { useQuickEstimateOffer } from "./useQuickEstimateOffer";
import { QuickEstimateContactForm } from "./QuickEstimateContactForm";
import { QuickEstimateManagerActions } from "./QuickEstimateManagerActions";
import styles from "./HomeQuickEstimate.module.css";

export function QuickEstimatePricePanel({ estimate, pricing, lead, source, api, catalogLoading, onSubmitted }: {
  estimate: ChimneyEstimate;
  pricing: ReturnType<typeof useQuickEstimateOffer>;
  lead: QuickEstimateLead | null;
  catalogLoading: boolean;
  source: string;
  api: string;
  onSubmitted: (lead: QuickEstimateLead) => void;
}) {
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  const form = useRef<HTMLDivElement>(null);
  const [opened, setOpened] = useState(false);
  const [dock, setDock] = useState(false);
  const { offer, serverNow } = pricing;
  const state = offer ? offerState(offer, serverNow) : null;
  const active = state === "active";
  const locked = state === "locked";
  const discountVisible = active || locked;
  const countdown = offer ? offerCountdown(offer.expires_at, serverNow) : "10:00";
  const checking = pricing.loading || catalogLoading;
  const total = discountVisible && offer ? offer.total_rub : estimate.knownSubtotalRub;
  const label = active ? "Закрепить цену со скидкой" : "Обсудить расчёт с менеджером";

  useEffect(() => {
    if (!panel.current || !active) { setDock(false); return; }
    const node = panel.current;
    const section = node.closest("section");
    if (!section) return;
    let sectionVisible = false, panelVisible = false;
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.target === section) sectionVisible = entry.isIntersecting;
        if (entry.target === node) panelVisible = entry.isIntersecting;
      }
      setDock(sectionVisible && !panelVisible);
    });
    observer.observe(section);
    observer.observe(node);
    return () => observer.disconnect();
  }, [active]);

  function openContact() {
    setOpened(true);
    window.requestAnimationFrame(() => {
      form.current?.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
      form.current?.querySelector<HTMLInputElement>('input[name="contact"]')?.focus({ preventScroll: true });
    });
  }

  return <>
    <div ref={panel} className={styles.offerPanel} aria-labelledby={`${id}-title`}>
      <div className={styles.offerHeading}>
        <h4 id={`${id}-title`}>{estimate.unpricedLineCount ? "Стоимость позиций с известной ценой" : "Стоимость комплекта"}</h4>
        {discountVisible ? <span className={styles.offerBadge}>Скидка 3%</span> : null}
      </div>
      {discountVisible && offer ? <p className={styles.offerOriginal}>Без скидки <s>{formatOfferRub(offer.subtotal_rub)}</s></p> : null}
      <strong className={styles.offerTotal}>{catalogLoading ? "Считаем…" : formatOfferRub(total)}</strong>
      {!catalogLoading && estimate.unpricedLineCount > 0 ? <p className={styles.offerUnpriced} role="status">Без цены: {estimate.unpricedLineCount} поз. Менеджер уточнит полную стоимость. Скидка на весь комплект пока не рассчитана.</p> : null}
      {discountVisible && offer ? <p className={styles.offerSavings}>Экономия — {formatOfferRub(offer.discount_rub)}</p> : null}
      <p className={styles.offerScope}>{estimate.lines.length} позиций · {estimate.totalUnits} изделий. Только комплект изделий, без монтажа и доставки.</p>
      {active ? <>
        <div className={styles.offerTimer}>
          <span><Clock aria-hidden size={22} />До окончания предложения</span>
          <time aria-label={`Осталось ${countdown}`} dateTime={`PT${Math.max(0, Math.ceil((Date.parse(offer!.expires_at) - serverNow) / 1000))}S`}>{countdown}</time>
        </div>
        <button aria-controls={`${id}-form`} aria-expanded={opened} className={styles.offerButton} onClick={openContact} type="button"><Lock aria-hidden size={20} />{label}<ArrowRight aria-hidden size={20} /></button>
        <p className={styles.offerTerms}>Оставьте номер телефона в течение 10 минут. Сохраним цену со скидкой на 24 часа для этого состава. Менеджер свяжется с вами для оформления заказа.</p>
      </> : locked && offer?.price_lock ? <div className={styles.offerConfirmation} role="status">
        <Check aria-hidden size={24} /><div><strong>Цена со скидкой закреплена</strong><p>До {offerDate(offer.price_lock.valid_until)}. Заявка сохранена. Менеджер свяжется с вами для оформления заказа.</p></div>
      </div> : <>
        {checking ? <p className={styles.offerTerms} role="status">Проверяем цены комплекта…</p> : null}
        {state === "expired" || state === "hold_expired" ? <p className={styles.offerTerms} role="status">{state === "expired" ? "Время предложения истекло. Расчёт доступен по обычной цене." : "Срок закрепления цены истёк. Актуальную стоимость подтвердит менеджер."}</p> : null}
        {pricing.error ? <div className={styles.offerTerms} role="status"><p>{pricing.error}</p><button className={styles.offerRetry} onClick={pricing.retry} type="button">Повторить проверку цены</button></div> : null}
        {lead?.callbackRequested ? <p className={styles.offerTerms} role="status">Заявка сохранена. Менеджер свяжется с вами по указанному номеру.</p> : null}
      </>}
      <QuickEstimateManagerActions estimate={checking ? null : estimate} lead={lead} api={api} disabled={checking && !lead}
        contactFormId={`${id}-form`} contactOpened={opened}
        onRequestContact={openContact} onCallbackRequested={onSubmitted} />
    </div>
    {opened && (active || !lead) ? <div ref={form} id={`${id}-form`} className={styles.offerForm}>
      <h4>{active ? "Закрепить цену на 24 часа" : "Связаться со специалистом"}</h4>
      <p>{locked ? "Укажите номер, на который закрепили цену. Используем сохранённую заявку для связи с менеджером." : active ? "Укажите, куда менеджеру позвонить или написать. Имя не требуется." : "Укажите номер телефона. Менеджер проверит комплект и уточнит стоимость."}</p>
      <QuickEstimateContactForm estimate={estimate} source={source} apiBaseUrl={api} disabled={false}
        offerId={active || locked ? offer?.id : undefined} requestReview={!active && !locked}
        submitLabel={locked ? "Связаться со специалистом" : undefined} onSubmitted={receipt => {
          if (receipt.priceLock) pricing.reserved(receipt.priceLock);
          setOpened(false);
          onSubmitted(receipt);
          window.requestAnimationFrame(() => panel.current?.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" }));
        }} />
    </div> : null}
    {dock && active && !opened ? createPortal(<div className={styles.offerDock} aria-label="Цена комплекта со скидкой">
      <div><strong>{formatOfferRub(total)}</strong><span>−3% · <Clock aria-hidden size={14} />{countdown}</span></div>
      <button onClick={openContact} type="button">Закрепить цену<ArrowRight aria-hidden size={18} /></button>
    </div>, document.body) : null}
  </>;
}
