"use client";

import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import { IconArrowRight as ArrowRight } from "@tabler/icons-react";
import { chimneyEstimateLeadPayload, type ChimneyEstimate } from "@/lib/chimneyEstimate";
import { METRIKA_GOALS, reachMetrikaGoal } from "@/lib/metrika";
import { isQuickEstimateLead, quickEstimateContact, type QuickEstimateLead } from "@/lib/quickEstimateLead";
import { PersonalDataConsent } from "./PersonalDataConsent";
import { PhoneContactFields } from "./PhoneContactFields";
import styles from "./HomeQuickEstimate.module.css";

export function QuickEstimateContactForm({ estimate, source, apiBaseUrl, disabled, onSubmitted, offerId, requestReview = false, submitLabel }: {
  submitLabel?: string;
  offerId?: string;
  requestReview?: boolean;
  estimate: ChimneyEstimate;
  source: string;
  apiBaseUrl: string;
  disabled: boolean;
  onSubmitted: (lead: QuickEstimateLead) => void;
}) {
  const errorId = useId();
  const mounted = useRef(true);
  const sending = useRef(false);
  const [status, setStatus] = useState<"idle" | "sending" | "error">("idle");
  const [message, setMessage] = useState("");
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || sending.current) return;
    const data = new FormData(event.currentTarget);
    const contact = quickEstimateContact(String(data.get("contact") ?? ""), data.get("contact_method"));
    if (!contact) {
      setStatus("error");
      setMessage("Проверьте номер телефона для выбранного способа связи.");
      return;
    }
    if (data.get("personal_data_consent") !== "true") return;
    sending.current = true;
    setStatus("sending");
    setMessage("");
    try {
      data.set("contact", contact.value);
      data.set("contact_method", contact.method);
      data.set("source", source);
      data.set("intent", requestReview ? "quick_estimate_review" : "estimate_access");
      data.set("estimate_json", JSON.stringify(chimneyEstimateLeadPayload(estimate, window.location.href)));
      const url = offerId ? `${apiBaseUrl}/api/v1/quick-estimate-offers/${offerId}/reserve` : `${apiBaseUrl}/api/v1/leads`;
      const response = await fetch(url, { method: "POST", body: data });
      const payload = await response.json().catch(() => null);
      const lead = {
        id: payload?.id,
        callbackToken: payload?.callback_token,
        callbackRequested: Boolean(offerId || requestReview),
        priceLock: payload?.price_lock,
        customer: { name: "", contactMethod: contact.method, contact: contact.value },
      };
      if (!response.ok || payload?.status !== "accepted" || !isQuickEstimateLead(lead)) {
        throw new Error(typeof payload?.detail === "string" ? payload.detail : "Не удалось сохранить контакт. Попробуйте ещё раз.");
      }
      if (!mounted.current) return;
      const details = { source, path: window.location.pathname };
      reachMetrikaGoal(METRIKA_GOALS.leadSubmitted, details);
      reachMetrikaGoal(METRIKA_GOALS.quickEstimateContactSent, details);
      onSubmitted(lead);
    } catch (error) {
      if (!mounted.current) return;
      setMessage(error instanceof Error ? error.message : "Не удалось сохранить контакт.");
      setStatus("error");
    } finally {
      sending.current = false;
    }
  }

  return <form className={styles.leadGate} onSubmit={submit} aria-busy={status === "sending"}>
    <PhoneContactFields describedBy={status === "error" ? errorId : undefined} disabled={status === "sending"} />
    <label aria-hidden="true" className="estimate-lead-honeypot">
      Сайт<input autoComplete="off" name="website" tabIndex={-1} />
    </label>
    <PersonalDataConsent />
    {status === "error" ? <p className={styles.formError} id={errorId} role="alert">{message}</p> : null}
    <button className={styles.gateButton} disabled={disabled || status === "sending"} type="submit">
      {status === "sending" ? "Сохраняем заявку…" : submitLabel ?? (offerId ? "Закрепить цену со скидкой" : requestReview ? "Отправить расчёт менеджеру" : "Сохранить расчёт")}<ArrowRight aria-hidden size={18} />
    </button>
    <small>{offerId ? submitLabel ? "Используем сохранённую заявку. Срок закрепления цены не изменится." : "Сохраним цену со скидкой на 24 часа для этого состава. Менеджер свяжется с вами для оформления заказа." : requestReview ? "Менеджер свяжется с вами, проверит комплект и поможет оформить заказ." : "Контакт и расчёт сохранятся. Для обсуждения заказа нажмите «Связаться со специалистом»."}</small>
  </form>;
}
