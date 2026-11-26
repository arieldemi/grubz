"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { buildPaymentLinkEmail } = require("./paymentLinkEmail");

const order = {
  id: "order-1",
  orderNumber: "GRZ-5071",
  customer: { name: "Maria" },
  amountDue: 2400,
  currency: "eur",
};

test("buildPaymentLinkEmail creates a Greek Stripe payment email", () => {
  const result = buildPaymentLinkEmail(order, "https://checkout.stripe.com/c/pay/cs_live_123", "el");
  assert.equal(result.language, "el");
  assert.match(result.subject, /GRZ-5071/);
  assert.match(result.text, /24,00\s*€/);
  assert.match(result.html, /Πληρωμή παραγγελίας/);
  assert.match(result.html, /font-family:Arial,Helvetica,sans-serif/);
  assert.match(result.html, /border:1px solid #fed7aa/);
  assert.match(result.html, /background:#c2410c/);
  assert.match(result.html, /https:\/\/checkout\.stripe\.com\/c\/pay\/cs_live_123/);
});

test("buildPaymentLinkEmail creates an English Stripe payment email", () => {
  const result = buildPaymentLinkEmail(order, "https://checkout.stripe.com/c/pay/cs_live_123", "en");
  assert.equal(result.language, "en");
  assert.equal(result.subject, "Payment link for order GRZ-5071");
  assert.match(result.text, /€24\.00/);
  assert.match(result.html, />Pay €24\.00</);
});
