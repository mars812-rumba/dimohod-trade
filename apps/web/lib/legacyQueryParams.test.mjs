import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import test from "node:test";
import { NextRequest } from "next/server.js";
import ts from "typescript";

const require = createRequire(import.meta.url);
async function load(relative) {
  const source = await readFile(new URL(relative, import.meta.url), "utf8");
  const code = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
  } }).outputText;
  const exports = {};
  new Function("require", "exports", code)(require, exports);
  return exports;
}
const { middleware, config } = await load("../middleware.ts");

test("legacy q redirects only the homepage, preserving tracking and other query values", async () => {
  const response = await middleware(new NextRequest("https://dimohod-trade.pro/?q=old&q=second&utm_source=yandex&yclid=123&from=quick-estimate"));
  assert.equal(response.status, 301);
  const target = new URL(response.headers.get("location"));
  assert.equal(target.origin, "https://dimohod-trade.pro");
  assert.equal(target.pathname, "/");
  assert.equal(target.searchParams.has("q"), false);
  assert.equal(target.searchParams.get("utm_source"), "yandex");
  assert.equal(target.searchParams.get("yclid"), "123");
  assert.equal(target.searchParams.get("from"), "quick-estimate");
});

test("empty q and HEAD normalize once; clean home and non-read methods pass through", async () => {
  const response = await middleware(new NextRequest("https://dimohod-trade.pro/?q=", { method: "HEAD" }));
  assert.equal(response.status, 301);
  const clean = await middleware(new NextRequest(response.headers.get("location")));
  assert.equal(clean.headers.get("x-middleware-next"), "1");
  for (const method of ["POST", "PUT"]) {
    const result = await middleware(new NextRequest("https://dimohod-trade.pro/?q=keep", { method }));
    assert.equal(result.headers.get("location"), null);
    assert.equal(result.headers.get("x-middleware-next"), "1");
  }
});

test("base-path homepage keeps its prefix and remaining parameters", async () => {
  const response = await middleware(new NextRequest("https://example.test/shop/?q=old&utm_campaign=sale", {
    nextConfig: { basePath: "/shop" },
  }));
  assert.equal(response.status, 301);
  const target = new URL(response.headers.get("location"));
  assert.equal(target.pathname.replace(/\/$/, ""), "/shop");
  assert.equal(target.searchParams.has("q"), false);
  assert.equal(target.searchParams.get("utm_campaign"), "sale");
});

test("real q search routes remain outside home normalization and admin protection remains", async () => {
  assert.ok(config.matcher.includes("/"));
  assert.ok(!config.matcher.some(pattern => pattern.startsWith("/api")));
  const admin = await middleware(new NextRequest("https://dimohod-trade.pro/admin/customers?q=search"));
  assert.equal(new URL(admin.headers.get("location")).pathname, "/admin/login");
  const authorized = await middleware(new NextRequest("https://dimohod-trade.pro/admin/customers?q=search", {
    headers: { cookie: "dimohod_admin_session=existing-session" },
  }));
  assert.equal(authorized.headers.get("location"), null);
  assert.equal(authorized.headers.get("x-middleware-next"), "1");
});

test("product return marker and exact SKU stay intact through middleware", async t => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async url => { calls.push(new URL(url)); return new Response("{}", { status: 200 }); });
  const request = new NextRequest("https://dimohod-trade.pro/product/odnostennyi-truba-d120?from=quick-estimate&sku=actual&q=keep");
  const original = request.url;
  const response = await middleware(request);
  assert.equal(response.headers.get("location"), null);
  assert.equal(response.headers.get("x-middleware-next"), "1");
  assert.equal(request.url, original);
  assert.equal(calls[0].searchParams.get("sku"), "actual");
});

test("scenario cleanup is restricted to the configurator and q/from are not globally ignored", async () => {
  const { GET } = await load("../app/robots.txt/route.ts");
  const response = GET();
  assert.equal(response.status, 200);
  const lines = (await response.text()).split("\n");
  const scenarioRules = lines.filter(line => line.startsWith("Clean-param:") && line.includes("scenario"));
  assert.equal(scenarioRules.length, 1);
  assert.equal(scenarioRules[0].trim().split(/\s+/).at(-1), `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/configurator`);
  const global = lines.filter(line => /^Clean-param: \S+$/.test(line)).flatMap(line => line.slice(13).split("&"));
  for (const key of ["q", "from", "scenario", "sku"]) assert.ok(!global.includes(key));
});
