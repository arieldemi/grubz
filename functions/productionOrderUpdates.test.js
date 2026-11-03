"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  addBusinessDays,
  productionUpdateDecision,
  sanitizeProductionUpdateSettings,
} = require("./productionOrderUpdates");

test("production updates are disabled by default", () => {
  const decision = productionUpdateDecision({
    paymentStatus: "paid",
    fulfillmentStatus: "processing",
    createdAt: "2026-10-01T09:00:00Z",
  }, {}, "2026-10-10T09:00:00Z");
  assert.deepEqual(decision, { eligible: false, reason: "feature_off" });
});

test("initial update becomes due after three business days", () => {
  assert.equal(addBusinessDays(new Date("2026-11-06T09:00:00Z"), 3).toISOString(), "2026-11-11T09:00:00.000Z");
  const settings = { mode: "dry_run", initialDelayBusinessDays: 3, repeatEveryDays: 4 };
  assert.equal(productionUpdateDecision({
    paymentStatus: "paid",
    fulfillmentStatus: "processing",
    paidAt: "2026-11-06T09:00:00Z",
  }, settings, "2026-11-11T08:59:59Z").eligible, false);
  assert.equal(productionUpdateDecision({
    paymentStatus: "paid",
    fulfillmentStatus: "processing",
    paidAt: "2026-11-06T09:00:00Z",
  }, settings, "2026-11-11T09:00:00Z").eligible, true);
});

test("repeat updates use the last successful send and provide the next communication date", () => {
  const decision = productionUpdateDecision({
    paymentStatus: "paid",
    fulfillmentStatus: "new",
    paidAt: "2026-10-01T09:00:00Z",
    productionUpdateLastSentAt: "2026-10-10T09:00:00Z",
    productionUpdateSendCount: 2,
  }, { mode: "live", repeatEveryDays: 4, urgentAfterDays: 7 }, "2026-10-14T09:00:00Z");
  assert.equal(decision.eligible, true);
  assert.equal(decision.reason, "repeat_update_due");
  assert.equal(decision.sequence, 3);
  assert.equal(decision.urgent, true);
  assert.equal(decision.nextUpdateAt.toISOString(), "2026-10-18T09:00:00.000Z");
});

test("shipped, cancelled, unpaid, and future-due orders are suppressed", () => {
  const base = { mode: "dry_run", initialDelayBusinessDays: 3 };
  const order = { paymentStatus: "paid", fulfillmentStatus: "processing", createdAt: "2026-10-01T09:00:00Z" };
  assert.equal(productionUpdateDecision({ ...order, fulfillmentStatus: "shipped" }, base, "2026-10-20T09:00:00Z").reason, "order_complete");
  assert.equal(productionUpdateDecision({ ...order, status: "cancelled" }, base, "2026-10-20T09:00:00Z").reason, "order_complete");
  assert.equal(productionUpdateDecision({ ...order, paymentStatus: "pending" }, base, "2026-10-20T09:00:00Z").reason, "payment_not_eligible");
  assert.equal(productionUpdateDecision(order, base, "2026-10-02T09:00:00Z").reason, "not_due");
});

test("settings are bounded and unknown modes remain off", () => {
  assert.deepEqual(sanitizeProductionUpdateSettings({
    mode: "unexpected",
    initialDelayBusinessDays: 0,
    repeatEveryDays: 100,
    urgentAfterDays: "8",
    maxPerRun: 999,
  }), {
    mode: "off",
    initialDelayBusinessDays: 1,
    repeatEveryDays: 30,
    urgentAfterDays: 8,
    maxPerRun: 200,
  });
});
