import assert from "node:assert/strict";
import test from "node:test";
import { quickEstimateContact, isQuickEstimateLead, requestQuickEstimateCallback } from "./quickEstimateLead.ts";

test("phone, MAX and WhatsApp accept only phone numbers", () => {
  for (const method of ["phone", "max", "whatsapp"]) {
    assert.deepEqual(quickEstimateContact(" +7 (999) 123-45-67 ", method), { method, value: "+7 (999) 123-45-67" });
    for (const value of ["", "-------", "123", "@test_user", "test_user", "https://t.me/test_user", "a@b.com", "https://example.com/79991234567", "1234567890123456"]) {
      assert.equal(quickEstimateContact(value, method), null);
    }
  }
  for (const method of ["telegram", "email", "unknown", null]) assert.equal(quickEstimateContact("+79991234567", method), null);
});

test("manager action uses the saved lead capability without sending another quote or phone number", async t => {
  const lead = { id: "a".repeat(32), callbackToken: "b".repeat(43) };
  const controller = new AbortController();
  const fetch = t.mock.method(globalThis, "fetch", async () => new Response(JSON.stringify({ id: lead.id, status: "callback_requested" })));
  await requestQuickEstimateCallback("/shop", lead, controller.signal);
  const [url, options] = fetch.mock.calls[0].arguments;
  assert.equal(url, `/shop/api/v1/leads/${lead.id}/callback`);
  assert.equal(options.method, "POST");
  assert.equal(options.headers["X-Lead-Callback-Token"], lead.callbackToken);
  assert.equal(options.body, undefined);
  assert.equal(options.signal, controller.signal);
  assert.equal(options.cache, "no-store");
});

test("a failed or unrelated callback response never reports success", async t => {
  const lead = { id: "a".repeat(32), callbackToken: "b".repeat(43) };
  const responses = [new Response("{}", { status: 500 }), new Response("Bad gateway", { status: 502 }),
    new Response(JSON.stringify({ id: "c".repeat(32), status: "callback_requested" })),
    new Response(JSON.stringify({ id: lead.id, status: "accepted" }))];
  t.mock.method(globalThis, "fetch", async () => responses.shift());
  for (let i = 0; i < 4; i++) await assert.rejects(requestQuickEstimateCallback("", lead), /Не удалось отправить запрос менеджеру/);
});

test("only a complete saved receipt can restore the result and callback action", () => {
  const receipt = { id: "a".repeat(32), callbackToken: "b".repeat(43), callbackRequested: false,
    customer: { name: "", contactMethod: "max", contact: "+79991234567" } };
  for (const contactMethod of ["phone", "max", "whatsapp"]) assert.equal(isQuickEstimateLead({ ...receipt, customer: { ...receipt.customer, contactMethod } }), true);
  assert.equal(isQuickEstimateLead({ ...receipt, customer: { name: "", contactMethod: "telegram", contact: "@test_user" } }), false);
  for (const changes of [{ id: "" }, { callbackToken: "" }, { customer: null },
    { customer: { name: "", contactMethod: "phone", contact: "@test_user" } }, { callbackRequested: undefined }]) {
    assert.equal(isQuickEstimateLead({ ...receipt, ...changes }), false);
  }
});
