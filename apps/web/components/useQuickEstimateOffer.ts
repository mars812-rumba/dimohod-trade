"use client";

import { useEffect, useRef, useState } from "react";
import { chimneyEstimateLeadPayload, type ChimneyEstimate } from "@/lib/chimneyEstimate";
import { canOfferDiscount, quickOfferCapabilityId, quickOfferIdentity, type QuickPriceOffer } from "@/lib/quickEstimateOffer";

const STORAGE_PREFIX = "dimohod-trade:quick-price-offer:v1:";

export function useQuickEstimateOffer(estimate: ChimneyEstimate | null, ready: boolean, api: string) {
  const identity = estimate ? quickOfferIdentity(estimate) : "";
  const eligible = Boolean(estimate && canOfferDiscount(estimate));
  const [snapshot, setSnapshot] = useState<{ identity: string; offer: QuickPriceOffer; received: number } | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const currentEstimate = useRef(estimate);
  currentEstimate.current = estimate;

  useEffect(() => {
    if (!identity || !eligible || !ready || !currentEstimate.current) return;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    async function load() {
      try {
        const key = STORAGE_PREFIX + identity;
        // Keep only an anonymous capability in localStorage, never a phone number.
        let id = window.localStorage.getItem(key);
        if (!id || !/^[a-f0-9]{32}$/.test(id)) {
          id = quickOfferCapabilityId();
          window.localStorage.setItem(key, id);
        }
        const response = await fetch(`${api}/api/v1/quick-estimate-offers`, {
          method: "POST", signal: controller.signal, cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ offerId: id, estimate: chimneyEstimateLeadPayload(currentEstimate.current!, window.location.href) }),
        });
        const payload = await response.json().catch(() => null);
        if (!response.ok || !payload?.id || !payload?.estimate || !Number.isFinite(Date.parse(payload.server_now))) {
          throw new Error(typeof payload?.detail === "string" ? payload.detail : "Не удалось подтвердить цену. Попробуйте ещё раз.");
        }
        if (!controller.signal.aborted) {
          setSnapshot({ identity, offer: payload, received: performance.now() });
          setElapsed(0);
        }
      } catch (err) {
        if (!controller.signal.aborted) setError(err instanceof DOMException && ["SecurityError", "QuotaExceededError"].includes(err.name)
          ? "Браузер не позволяет сохранить срок предложения. Можно отправить расчёт менеджеру."
          : err instanceof Error ? err.message : "Не удалось подтвердить цену.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [identity, eligible, ready, api, attempt]);

  useEffect(() => {
    if (!snapshot) return;
    const tick = () => setElapsed(Math.max(0, performance.now() - snapshot.received));
    const timer = window.setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", tick); };
  }, [snapshot]);

  const offer = snapshot?.identity === identity && eligible ? snapshot.offer : null;
  const serverNow = offer ? Date.parse(offer.server_now) + elapsed : 0;
  return {
    offer, serverNow, error, loading, eligible,
    retry: () => setAttempt(value => value + 1),
    reserved: (priceLock: NonNullable<QuickPriceOffer["price_lock"]>) => setSnapshot(current => current && ({
      ...current, offer: { ...current.offer, price_lock: priceLock },
    })),
  };
}
