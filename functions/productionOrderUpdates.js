"use strict";

const MODES = new Set(["off", "dry_run", "live"]);
const TERMINAL_FULFILLMENT = new Set(["shipped", "delivered", "cancelled", "canceled", "returned"]);
const ELIGIBLE_PAYMENT = new Set(["paid", "cash_on_delivery_pending"]);

function normalized(value) {
  return String(value || "").trim().toLowerCase();
}

function dateFromValue(value) {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value.toDate === "function") return dateFromValue(value.toDate());
  if (typeof value === "object" && Number.isFinite(Number(value._seconds ?? value.seconds))) {
    return new Date(Number(value._seconds ?? value.seconds) * 1000);
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function clampInteger(value, fallback, minimum, maximum) {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? Math.min(maximum, Math.max(minimum, parsed)) : fallback;
}

function sanitizeProductionUpdateSettings(input = {}) {
  const mode = normalized(input.mode);
  return {
    mode: MODES.has(mode) ? mode : "off",
    initialDelayBusinessDays: clampInteger(input.initialDelayBusinessDays, 3, 1, 30),
    repeatEveryDays: clampInteger(input.repeatEveryDays, 4, 1, 30),
    urgentAfterDays: clampInteger(input.urgentAfterDays, 7, 1, 90),
    maxPerRun: clampInteger(input.maxPerRun, 50, 1, 200),
  };
}

function addBusinessDays(value, count) {
  const date = new Date(value.getTime());
  let remaining = Math.max(0, count);
  while (remaining > 0) {
    date.setUTCDate(date.getUTCDate() + 1);
    const day = date.getUTCDay();
    if (day !== 0 && day !== 6) remaining -= 1;
  }
  return date;
}

function addDays(value, count) {
  return new Date(value.getTime() + count * 24 * 60 * 60 * 1000);
}

function orderStartDate(order = {}) {
  return dateFromValue(order.paidAt || order.paymentCompletedAt || order.createdAt);
}

function productionUpdateDecision(order = {}, settingsInput = {}, nowInput = new Date()) {
  const settings = sanitizeProductionUpdateSettings(settingsInput);
  const now = dateFromValue(nowInput) || new Date();
  const paymentStatus = normalized(order.paymentStatus);
  const fulfillmentStatus = normalized(order.fulfillmentStatus);
  const orderStatus = normalized(order.status);

  if (settings.mode === "off") return { eligible: false, reason: "feature_off" };
  if (!ELIGIBLE_PAYMENT.has(paymentStatus)) return { eligible: false, reason: "payment_not_eligible" };
  if (TERMINAL_FULFILLMENT.has(fulfillmentStatus) || ["cancelled", "canceled", "refunded"].includes(orderStatus)) {
    return { eligible: false, reason: "order_complete" };
  }

  const startedAt = orderStartDate(order);
  if (!startedAt) return { eligible: false, reason: "missing_order_date" };

  const lastUpdateAt = dateFromValue(order.productionUpdateLastSentAt);
  const dueAt = lastUpdateAt
    ? addDays(lastUpdateAt, settings.repeatEveryDays)
    : addBusinessDays(startedAt, settings.initialDelayBusinessDays);
  if (dueAt.getTime() > now.getTime()) {
    return { eligible: false, reason: "not_due", dueAt };
  }

  const ageDays = Math.max(0, Math.floor((now.getTime() - startedAt.getTime()) / (24 * 60 * 60 * 1000)));
  const nextUpdateAt = addDays(now, settings.repeatEveryDays);
  return {
    eligible: true,
    reason: lastUpdateAt ? "repeat_update_due" : "initial_update_due",
    dueAt,
    nextUpdateAt,
    ageDays,
    urgent: ageDays >= settings.urgentAfterDays,
    sequence: Math.max(1, Number(order.productionUpdateSendCount || 0) + 1),
  };
}

module.exports = {
  addBusinessDays,
  dateFromValue,
  productionUpdateDecision,
  sanitizeProductionUpdateSettings,
};
