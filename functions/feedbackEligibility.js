"use strict";

const FEEDBACK_DELIVERY_MINIMUM_AGE_DAYS = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

function timestampMillis(value) {
  if (!value) return 0;
  if (typeof value.toMillis === "function") return Number(value.toMillis()) || 0;
  if (value._seconds != null) return Number(value._seconds || 0) * 1000;
  if (value.seconds != null) return Number(value.seconds || 0) * 1000;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function feedbackDeliveryAgeEligibility(order = {}, currentTime = Date.now()) {
  const deliveredAtMs = timestampMillis(order.deliveredAt);
  if (!deliveredAtMs) return { eligible: false, reason: "missing_delivered_at" };
  const minimumAgeMs = FEEDBACK_DELIVERY_MINIMUM_AGE_DAYS * DAY_MS;
  if (Number(currentTime) - deliveredAtMs < minimumAgeMs) {
    return { eligible: false, reason: "too_recent", deliveredAtMs };
  }
  return { eligible: true, reason: "eligible", deliveredAtMs };
}

module.exports = {
  FEEDBACK_DELIVERY_MINIMUM_AGE_DAYS,
  feedbackDeliveryAgeEligibility,
};
