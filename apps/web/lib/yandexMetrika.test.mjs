import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const component = readFileSync(new URL("../components/YandexMetrika.tsx", import.meta.url), "utf8");
const metrika = readFileSync(new URL("metrika.ts", import.meta.url), "utf8");
const estimateDialog = readFileSync(new URL("../components/EstimateLeadDialog.tsx", import.meta.url), "utf8");
const leadForm = readFileSync(new URL("../components/LeadForm.tsx", import.meta.url), "utf8");
const quickEstimate = readFileSync(new URL("../components/HomeQuickEstimate.tsx", import.meta.url), "utf8");
const styles = readFileSync(new URL("../components/YandexMetrika.module.css", import.meta.url), "utf8");
const layout = readFileSync(new URL("../app/layout.tsx", import.meta.url), "utf8");
const cookiePolicy = readFileSync(new URL("../app/cookie-policy/page.tsx", import.meta.url), "utf8");
const privacyPolicy = readFileSync(new URL("../app/privacy/page.tsx", import.meta.url), "utf8");

test("Yandex Metrika loads immediately unless analytics were previously declined", () => {
  assert.match(metrika, /YANDEX_METRIKA_COUNTER_ID = 112091795/);
  assert.match(component, /consent === "loading" \|\| consent === "declined"/);
  assert.match(metrika, /!== "declined"/);
  assert.match(metrika, /dimohod_analytics_consent_v1/);
  assert.match(component, /Отключить аналитику/);
  assert.match(component, /Понятно/);
  assert.match(component, /__dimohodMetrikaCounter\?\.destruct\?\.\(\)/);
  assert.match(component, /pathname\.startsWith\("\/admin"\)/);
  assert.doesNotMatch(component, /<noscript/);
});

test("business goals use reachGoal at the confirmed conversion points", () => {
  assert.match(metrika, /lead_submitted/);
  assert.match(metrika, /quick_estimate_contact_sent/);
  assert.match(metrika, /deep_measurement_form_sent/);
  assert.match(metrika, /phone_click/);
  assert.match(metrika, /"reachGoal"/);
  assert.match(estimateDialog, /if \(!response\.ok \|\| payload\?\.status !== "accepted"\) throw/);
  assert.match(estimateDialog, /reachMetrikaGoal\(METRIKA_GOALS\.leadSubmitted/);
  assert.match(estimateDialog, /reachMetrikaGoal\(metrikaGoal/);
  assert.match(leadForm, /if \(!response\.ok\) throw/);
  assert.match(leadForm, /reachMetrikaGoal\(METRIKA_GOALS\.leadSubmitted/);
  const contactForm = readFileSync(new URL("../components/QuickEstimateContactForm.tsx", import.meta.url), "utf8");
  const pricePanel = readFileSync(new URL("../components/QuickEstimatePricePanel.tsx", import.meta.url), "utf8");
  assert.match(quickEstimate, /<QuickEstimatePricePanel/);
  assert.match(pricePanel, /<QuickEstimateContactForm/);
  assert.match(contactForm, /reachMetrikaGoal\(METRIKA_GOALS\.quickEstimateContactSent/);
  assert.match(component, /a\[href\^=\"tel:\"\]/);
});

test("the requested counter options are preserved", () => {
  for (const option of [
    /ssr: true/,
    /webvisor: true/,
    /clickmap: true/,
    /ecommerce: "dataLayer"/,
    /accurateTrackBounce: true/,
    /trackLinks: true/,
  ]) {
    assert.match(component, option);
  }
  assert.match(component, /mc\.yandex\.ru\/metrika\/tag\.js/);
  assert.match(component, /new Counter\(\{/);
  assert.match(component, /__dimohodMetrikaCounter = counter/);
  assert.match(component, /handler\.apply\(counter, args\)/);
  assert.match(component, /document\.head\.appendChild\(script\)/);
  assert.match(component, /__dimohodMetrikaInitialized/);
  assert.doesNotMatch(component, /tag\.js\?id=/);
});

test("the counter is global, accessible and disclosed", () => {
  assert.match(layout, /<YandexMetrika \/>/);
  assert.match(component, /aria-labelledby="analytics-consent-title"/);
  assert.match(styles, /\.actions button:focus-visible/);
  assert.match(styles, /@media \(max-width: 720px\)/);
  assert.match(cookiePolicy, /счётчик\s*№ 112091795/);
  assert.match(privacyPolicy, /счётчик\s*№ 112091795/);
});
