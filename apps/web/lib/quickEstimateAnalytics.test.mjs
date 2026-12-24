import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const source = "homepage-quick-estimate";
const key = "dimohod:quick-estimate-funnel:v2:" + source;

function compile(code, jsx = false) {
  return ts.transpileModule(code, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: jsx ? ts.JsxEmit.ReactJSX : undefined },
  }).outputText.replace(/^import .*;\n/gmu, "").replace(/\bexport\s+/gu, "");
}

function setup({ consent = "accepted", ready = true, brokenStorage = false, ssr = false } = {}) {
  const calls = [];
  const stored = new Map();
  const window = {
    location: { pathname: "/", search: "?contact=private" },
    localStorage: { getItem: () => consent },
    sessionStorage: {
      getItem(key) { if (brokenStorage) throw Error("denied"); return stored.get(key) ?? null; },
      setItem(key, value) { if (brokenStorage) throw Error("denied"); stored.set(key, value); },
      removeItem(key) { if (brokenStorage) throw Error("denied"); stored.delete(key); },
    },
  };
  const ym = (...args) => calls.push(args);
  if (ready) window.ym = ym;
  let now = 10000000;
  const context = vm.createContext({ ...(ssr ? {} : { window }), Date: { now: () => now } });
  vm.runInContext(compile([read("metrika.ts"), read("quickEstimateAnalytics.ts")].join("\n"))
    + "\nglobalThis.api={trackQuickEstimateFunnel,resetQuickEstimateFunnel,flushMetrikaGoals}", context);
  return { ...context.api, context, calls, stored, window, ym, advance: value => { now += value; } };
}

test("quick funnel records start, saved contact and visible result in their real order", () => {
  const app = setup();
  for (const stage of ["start", "contact", "result"]) assert.equal(app.trackQuickEstimateFunnel(stage, { source }), true);
  assert.deepEqual(app.calls.map(call => call.slice(0, 3)), [
    [112091795, "reachGoal", "quick_estimate_start_v2"],
    [112091795, "reachGoal", "quick_estimate_contact_saved_v2"],
    [112091795, "reachGoal", "quick_estimate_result_shown_v2"],
  ]);
});

test("direct or restored results do not synthesize a start or a contact", () => {
  const app = setup();
  app.trackQuickEstimateFunnel("result", { source });
  assert.deepEqual(app.calls.map(call => call[2]), ["quick_estimate_result_shown_v2"]);
});

test("repeat renders, reloads and SPA navigation deduplicate per source", () => {
  const app = setup();
  app.trackQuickEstimateFunnel("start", { source });
  app.window.location.pathname = "/solutions/banya";
  delete app.window.__dimohodQuickEstimateProgress;
  assert.equal(app.trackQuickEstimateFunnel("start", { source }), false);
  assert.equal(app.trackQuickEstimateFunnel("start", { source: "chimney-quick-estimate" }), true);
  assert.equal(app.calls.length, 2);
});

test("quick tracking does not consume the legacy or full configurator stages", () => {
  const app = setup();
  app.stored.set("dimohod:solutions-funnel:v1", JSON.stringify({ at: 10000000, stages: ["start", "result"] }));
  assert.equal(app.trackQuickEstimateFunnel("start", { source }), true);
  app.resetQuickEstimateFunnel(source);
  assert.equal(app.stored.has("dimohod:solutions-funnel:v1"), true);
});

test("restart resets only the requested quick source, and timeout allows a new event", () => {
  const app = setup();
  app.trackQuickEstimateFunnel("start", { source });
  app.trackQuickEstimateFunnel("start", { source: "other" });
  app.resetQuickEstimateFunnel(source);
  assert.equal(app.trackQuickEstimateFunnel("start", { source }), true);
  assert.equal(app.trackQuickEstimateFunnel("start", { source: "other" }), false);
  app.advance(30 * 60 * 1000);
  assert.equal(app.trackQuickEstimateFunnel("start", { source }), true);
});

test("SSR and declined analytics neither emit nor consume an event", () => {
  for (const options of [{ ssr: true }, { consent: "declined" }]) {
    const app = setup(options);
    assert.equal(app.trackQuickEstimateFunnel("start", { source }), false);
    app.resetQuickEstimateFunnel(source);
    assert.equal(app.calls.length, 0);
    assert.equal(app.stored.size, 0);
  }
});

test("counter loading preserves queue order and does not duplicate events", () => {
  const app = setup({ ready: false });
  for (const stage of ["start", "contact", "result", "result"]) app.trackQuickEstimateFunnel(stage, { source });
  app.window.ym = app.ym;
  app.flushMetrikaGoals();
  app.flushMetrikaGoals();
  assert.deepEqual(app.calls.map(call => call[2]), ["quick_estimate_start_v2", "quick_estimate_contact_saved_v2", "quick_estimate_result_shown_v2"]);
});

test("blocked, corrupt, future or unknown stored progress does not break tracking", () => {
  for (const value of ["{bad", "null", '"text"', JSON.stringify({ at: 10000001, stages: ["start"] }), JSON.stringify({ at: 10000000, stages: ["constructor", "__proto__", null] })]) {
    const app = setup();
    app.stored.set(key, value);
    assert.equal(app.trackQuickEstimateFunnel("start", { source }), true);
    assert.equal(app.trackQuickEstimateFunnel("start", { source }), false);
  }
  const blocked = setup({ brokenStorage: true });
  assert.equal(blocked.trackQuickEstimateFunnel("start", { source }), true);
  assert.equal(blocked.trackQuickEstimateFunnel("start", { source }), false);
});

test("only whitelisted non-contact parameters are sent to analytics", () => {
  const app = setup();
  app.trackQuickEstimateFunnel("start", { source, first_field: "objectType", contact: "private-phone", email: "private-email", callbackToken: "secret" });
  const params = JSON.parse(JSON.stringify(app.calls[0][3]));
  assert.deepEqual(params, { source, path: "/", first_field: "objectType" });
  assert.doesNotMatch(JSON.stringify([...app.stored.values(), app.calls]), /private-phone|private-email|secret|\?contact/);
});

function formSetup({ status = 201, payload = { status: "accepted", id: "a".repeat(32), callback_token: "b".repeat(43) }, consent = "accepted", disabled = false } = {}) {
  const app = setup({ consent });
  const requests = [];
  const element = (type, props) => ({ type, props });
  Object.assign(app.context, {
    _jsx: element, _jsxs: element,
    useId: () => "error-id",
    useRef: current => ({ current }),
    useState: initial => [initial, () => {}],
    useEffect: effect => { effect(); },
    styles: {}, PhoneContactFields: "fields", PersonalDataConsent: "consent", ArrowRight: "arrow",
    FormData: class extends Map { constructor(values) { super(Object.entries(values)); } },
    chimneyEstimateLeadPayload: () => ({}),
    fetch: async (...args) => { requests.push(args); return { ok: status < 400, json: async () => payload }; },
  });
  vm.runInContext(compile(read("quickEstimateLead.ts")), app.context);
  vm.runInContext(compile(read("../components/QuickEstimateContactForm.tsx"), true), app.context);
  const form = app.context.QuickEstimateContactForm({ estimate: {}, source, apiBaseUrl: "", disabled, onSubmitted: () => app.trackQuickEstimateFunnel("result", { source }) });
  const submit = fields => form.props.onSubmit({ preventDefault() {}, currentTarget: { contact: "+79991234567", contact_method: "phone", personal_data_consent: "true", ...fields } });
  return { ...app, requests, submit };
}

test("accepted form saves the contact before revealing the result, preserving business goals", async () => {
  const app = formSetup();
  app.trackQuickEstimateFunnel("start", { source });
  await app.submit();
  assert.equal(app.requests.length, 1);
  assert.deepEqual(app.calls.map(call => call[2]), ["quick_estimate_start_v2", "lead_submitted", "quick_estimate_contact_sent", "quick_estimate_contact_saved_v2", "quick_estimate_result_shown_v2"]);
});

test("failed, unaccepted or incomplete receipts do not emit contact or result", async () => {
  for (const options of [{ status: 500 }, { payload: { status: "queued" } }, { payload: { status: "accepted", id: "a".repeat(32) } }]) {
    const app = formSetup(options);
    await app.submit();
    assert.equal(app.calls.length, 0);
  }
});

test("invalid phone, missing personal-data consent or disabled form cannot count a contact", async () => {
  for (const fields of [{ contact: "bad" }, { personal_data_consent: "false" }]) {
    const app = formSetup();
    await app.submit(fields);
    assert.equal(app.requests.length, 0);
    assert.equal(app.calls.length, 0);
  }
  const disabled = formSetup({ disabled: true });
  await disabled.submit();
  assert.equal(disabled.requests.length, 0);
});

test("analytics opt-out does not block saving and revealing the estimate", async () => {
  const app = formSetup({ consent: "declined" });
  await app.submit();
  assert.equal(app.requests.length, 1);
  assert.equal(app.calls.length, 0);
});

test("component keeps start on user actions and result behind saved contact and successful matching", () => {
  const quick = read("../components/HomeQuickEstimate.tsx");
  assert.match(quick, /trackQuickEstimateStart\("objectType"\)/);
  assert.match(quick, /trackQuickEstimateStart\("equipmentStatus"\)/);
  assert.match(quick, /trackQuickEstimateStart\("equipmentType"\)/);
  assert.match(quick, /trackQuickEstimateStart\("outlet"\)/);
  assert.match(quick, /step === 4 && lead && matchStatus === "ready" && estimate\?\.lines\.length && calculation && !calculation\.errors\.length/);
  assert.match(quick, /resetQuickEstimateFunnel\(leadSource\)/);
  assert.doesNotMatch(read("../components/ChimneyConfigurator.tsx"), /trackQuickEstimateFunnel/);
  assert.doesNotMatch(read("../components/EstimateCallbackRequest.tsx"), /trackQuickEstimateFunnel/);
});
