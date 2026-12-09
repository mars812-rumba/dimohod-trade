import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const source = readFileSync(new URL("clarity.ts", import.meta.url), "utf8");
const code = ts.transpileModule(source, { compilerOptions: {
  target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext,
} }).outputText.replace(/\bexport\s+/gu, "");

function fixture() {
  const scripts = new Map();
  const browser = {};
  const document = {
    getElementById: id => scripts.get(id),
    createElement: () => ({
      events: {},
      addEventListener(event, callback) { this.events[event] = callback; },
      remove() { scripts.delete(this.id); },
    }),
    head: { appendChild: script => scripts.set(script.id, script) },
  };
  const tracking = new Function("window", "document", `${code}; return setClarityTracking;`)(browser, document);
  return { scripts, browser, tracking };
}

test("Clarity stays unloaded until explicitly enabled and queues the analytics-only consent", () => {
  const { scripts, browser, tracking } = fixture();
  tracking(false);
  assert.equal(scripts.size, 0);
  assert.equal(browser.clarity, undefined);
  tracking(true);
  assert.equal(scripts.size, 1);
  const script = [...scripts.values()][0];
  assert.equal(script.src, "https://www.clarity.ms/tag/zqh8ootto4");
  assert.equal(script.async, true);
  assert.deepEqual(browser.clarity.q, [["consentv2", { analytics_Storage: "granted", ad_Storage: "denied" }]]);
  tracking(true);
  assert.equal(browser.clarity.q.length, 1);
  assert.equal(scripts.size, 1);
});

test("disabling stops recording, including when the tag is still loading; reenabling does not duplicate it", () => {
  const { scripts, browser, tracking } = fixture();
  tracking(true);
  tracking(false);
  assert.deepEqual(browser.clarity.q.slice(-2), [
    ["consentv2", { analytics_Storage: "denied", ad_Storage: "denied" }], ["stop"],
  ]);
  const count = browser.clarity.q.length;
  tracking(false);
  assert.equal(browser.clarity.q.length, count);
  tracking(true);
  assert.equal(scripts.size, 1);
  assert.deepEqual(browser.clarity.q.slice(-1), [["start"]]);
});

test("a failed tag load can be retried and SSR is a no-op", () => {
  const { scripts, tracking } = fixture();
  tracking(true);
  [...scripts.values()][0].events.error();
  assert.equal(scripts.size, 0);
  tracking(true);
  assert.equal(scripts.size, 1);
  new Function("window", "document", `${code}; setClarityTracking(true);`)(undefined, undefined);
});

test("the shared analytics banner gates Clarity, excludes admin routes and discloses recording", () => {
  const component = readFileSync(new URL("../components/YandexMetrika.tsx", import.meta.url), "utf8");
  assert.match(component, /setClarityTracking\(consent === "accepted" && !pathname.startsWith\("\/admin"\)\)/);
  assert.match(component, /useEffect\(\(\) => \(\) => setClarityTracking\(false\), \[\]\)/);
  assert.match(component, /Microsoft Clarity/);
  for (const path of ["cookie-policy", "privacy"]) {
    assert.match(readFileSync(new URL(`../app/${path}/page.tsx`, import.meta.url), "utf8"), /Microsoft Clarity/);
  }
  assert.match(readFileSync(new URL("../components/PhoneContactFields.tsx", import.meta.url), "utf8"), /data-clarity-mask="true"/);
});
