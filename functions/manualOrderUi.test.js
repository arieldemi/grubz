"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const consoleSource = fs.readFileSync(path.join(__dirname, "..", "public", "console", "index.html"), "utf8");

test("New Order automatically recalculates shipping after a BOX NOW locker is selected", () => {
  assert.match(consoleSource, /activeBoxNowPickerTarget === "manual"\) refreshManualShippingIfReady\(\)/);
  assert.match(consoleSource, /lookupMessage\.textContent = "Locker found and added\.";\s*await calculateManualOrderShipping\(\)/);
});

test("New Order invalidates and recalculates shipping when its cart changes", () => {
  assert.match(consoleSource, /function refreshManualShippingIfReady\(\)/);
  assert.match(consoleSource, /manualOrderItems\.push[\s\S]{0,220}refreshManualShippingIfReady\(\)/);
  assert.match(consoleSource, /manualOrderItems\.splice[\s\S]{0,220}refreshManualShippingIfReady\(\)/);
  assert.match(consoleSource, /manualOrderItems\[index\][\s\S]{0,500}refreshManualShippingIfReady\(\)/);
});

test("Order Details emails only a saved live Stripe payment link", () => {
  assert.match(consoleSource, /id="emailOrderPaymentLinkBtn"/);
  assert.match(consoleSource, /id="paymentLinkEmailPreviewModal"/);
  assert.match(consoleSource, /action:"previewStripePaymentLinkEmail"/);
  assert.match(consoleSource, /action:"sendStripePaymentLinkEmail"/);
  assert.match(consoleSource, /id="testPaymentLinkEmailBtn"[^>]*>Test Email</);
  assert.match(consoleSource, /testOnly \? "Sending test email to info@grubz\.gr/);
  assert.match(consoleSource, /o\.stripeMode === "live"/);
  assert.match(consoleSource, /startsWith\("cs_live_"\)/);
});
