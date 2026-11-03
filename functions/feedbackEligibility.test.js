"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  FEEDBACK_DELIVERY_MINIMUM_AGE_DAYS,
  feedbackDeliveryAgeEligibility,
} = require("./feedbackEligibility");

const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = Date.parse("2026-10-23T12:00:00.000Z");

test("feedback eligibility requires delivery at least three days ago", () => {
  assert.equal(FEEDBACK_DELIVERY_MINIMUM_AGE_DAYS, 3);
  assert.equal(feedbackDeliveryAgeEligibility({ deliveredAt: new Date(NOW - 3 * DAY_MS).toISOString() }, NOW).eligible, true);
  assert.equal(feedbackDeliveryAgeEligibility({ deliveredAt: new Date(NOW - 3 * DAY_MS + 1).toISOString() }, NOW).reason, "too_recent");
});

test("feedback eligibility rejects a delivered order without a delivery timestamp", () => {
  assert.equal(feedbackDeliveryAgeEligibility({}, NOW).reason, "missing_delivered_at");
});

test("feedback eligibility accepts Firestore timestamp values", () => {
  const deliveredAt = { toMillis: () => NOW - 4 * DAY_MS };
  assert.equal(feedbackDeliveryAgeEligibility({ deliveredAt }, NOW).eligible, true);
});
