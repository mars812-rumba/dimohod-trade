"use client";

import { useEffect, useRef, useState } from "react";
import { IconPhone as Phone } from "@tabler/icons-react";
import { maxContactUrl } from "@/lib/contactLinks";
import type { ChimneyEstimate } from "@/lib/chimneyEstimate";
import { copyQuickEstimateText, quickEstimateMaxMessage } from "@/lib/quickEstimateMax";
import { requestQuickEstimateCallback, type QuickEstimateLead } from "@/lib/quickEstimateLead";
import styles from "./HomeQuickEstimate.module.css";

export function QuickEstimateManagerActions({ estimate, lead, api, disabled, contactFormId, contactOpened, onRequestContact, onCallbackRequested }: {
  estimate: ChimneyEstimate | null;
  lead: QuickEstimateLead | null;
  api: string;
  disabled: boolean;
  contactFormId: string;
  contactOpened: boolean;
  onRequestContact: () => void;
  onCallbackRequested: (lead: QuickEstimateLead) => void;
}) {
  const request = useRef<AbortController | null>(null);
  const copyAttempt = useRef(0);
  const maxText = quickEstimateMaxMessage(estimate, lead);
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "error">("idle");
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  useEffect(() => {
    copyAttempt.current += 1;
    setCopyStatus("idle");
    return () => { copyAttempt.current += 1; };
  }, [maxText]);
  useEffect(() => {
    setStatus("idle");
    return () => { request.current?.abort(); request.current = null; };
  }, [lead?.id]);

  async function copyForMax() {
    if (!maxText) return;
    const attempt = ++copyAttempt.current;
    const copied = await copyQuickEstimateText(maxText);
    if (attempt === copyAttempt.current) setCopyStatus(copied ? "copied" : "error");
  }

  async function inviteManager() {
    if (disabled || request.current || status === "sent") return;
    if (!lead) { onRequestContact(); return; }
    const controller = new AbortController();
    request.current = controller;
    setStatus("sending");
    try {
      await requestQuickEstimateCallback(api, lead, controller.signal);
      if (controller.signal.aborted) return;
      if (!lead.callbackRequested) onCallbackRequested({ ...lead, callbackRequested: true });
      setStatus("sent");
    } catch {
      if (!controller.signal.aborted) setStatus("error");
    } finally {
      if (request.current === controller) request.current = null;
    }
  }

  return <div className={styles.managerActions}>
    <p className={styles.managerPrompt}>Остались вопросы по комплектации или цене?</p>
    <div className={styles.managerActionsGrid}>
      <button className={styles.offerButton} type="button" onClick={inviteManager}
        aria-controls={!lead ? contactFormId : undefined} aria-expanded={!lead ? contactOpened : undefined}
        disabled={disabled || status === "sending" || status === "sent"} aria-busy={status === "sending"}>
        <Phone aria-hidden size={20} />{status === "sending" ? "Отправляем запрос…" : status === "sent" ? "Запрос отправлен" : "Связаться со специалистом"}
      </button>
      <a className={styles.managerMax} href={maxContactUrl} target="_blank" rel="noopener noreferrer"
        onClick={() => { void copyForMax(); }}
        aria-label="Написать в MAX (откроется в новой вкладке)">
        <img src={`${api}/brand/max-52.webp`} width={26} height={26} alt="" />Написать в MAX
      </a>
    </div>
    {status === "sent" ? <p className={styles.managerFeedback} role="status">Запрос на связь сохранён. Менеджер свяжется с вами по указанному номеру. Расчёт уже в заявке.</p> : null}
    {status === "error" ? <p className={styles.managerFeedback} role="alert">Не удалось отправить запрос менеджеру. Попробуйте ещё раз или напишите в MAX.</p> : null}
    {copyStatus === "copied" ? <p className={styles.managerFeedback} role="status">{lead ? estimate ? "Номер расчёта и сумма скопированы." : "Номер расчёта скопирован." : "Состав и сумма скопированы."} Вставьте текст в сообщение MAX и отправьте менеджеру.</p>
      : copyStatus === "error" ? <div className={styles.maxCopyFallback}>
        <p className={styles.managerFeedback} role="alert">Не удалось скопировать расчёт. Скопируйте текст ниже и вставьте в чат MAX.</p>
        <label>Текст расчёта для MAX<textarea readOnly value={maxText} onFocus={event => event.currentTarget.select()} /></label>
      </div>
      : <p className={styles.offerTerms}>{!estimate ? "Расчёт ещё готовится. Чат MAX можно открыть уже сейчас."
        : lead ? "Откроем чат с менеджером в MAX и скопируем номер расчёта с суммой. В чате нажмите «Вставить» и отправьте сообщение."
        : "Откроем чат с менеджером в MAX и скопируем состав и сумму расчёта. В чате нажмите «Вставить» и отправьте сообщение."}</p>}
  </div>;
}
