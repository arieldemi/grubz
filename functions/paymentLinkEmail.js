"use strict";

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatAmount(amount, currency, language) {
  return new Intl.NumberFormat(language === "el" ? "el-GR" : "en-GB", {
    style: "currency",
    currency: String(currency || "eur").toUpperCase(),
  }).format(Math.max(0, Number(amount || 0)) / 100);
}

function emailHtml({ greeting, eyebrow, introduction, orderLabel, orderNumber, totalLabel, total, buttonLabel, checkoutUrl, closing }) {
  return `
<div style="margin:0;padding:0;font-family:Arial,Helvetica,sans-serif;color:#27272a;font-size:15px;line-height:1.4;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:620px;border-collapse:collapse;">
    <tr><td style="padding:0 0 12px;">
      <div style="margin:0 0 7px;font-size:16px;font-weight:700;color:#292524;">${greeting}</div>
      <div style="margin:0 0 3px;font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#9a3412;">${eyebrow}</div>
      <div style="margin:0;font-size:15px;color:#3f3f46;">${introduction}</div>
    </td></tr>
    <tr><td style="padding:0;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #fed7aa;border-radius:10px;background:#ffffff;border-collapse:separate;">
        <tr><td style="padding:15px 16px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 12px;border-collapse:collapse;font-size:14px;">
            <tr><td style="padding:4px 0;color:#52525b;">${orderLabel}</td><td align="right" style="padding:4px 0;font-weight:700;color:#27272a;">${orderNumber}</td></tr>
            <tr><td style="padding:7px 0 3px;border-top:1px solid #e4e4e7;font-weight:700;color:#27272a;">${totalLabel}</td><td align="right" style="padding:7px 0 3px;border-top:1px solid #e4e4e7;font-size:16px;font-weight:700;color:#c2410c;">${total}</td></tr>
          </table>
          <a href="${checkoutUrl}" style="display:inline-block;padding:10px 15px;border-radius:7px;background:#c2410c;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;line-height:1.2;">${buttonLabel}</a>
        </td></tr>
      </table>
      <div style="margin:12px 0 0;color:#52525b;font-size:14px;">${closing}</div>
    </td></tr>
  </table>
</div>`;
}

function buildPaymentLinkEmail(order = {}, checkoutUrl = "", language = "en") {
  const greek = language === "el";
  const orderNumber = String(order.orderNumber || order.internalOrderId || order.id || "").trim();
  const customerName = String(order.customer?.name || order.customerName || "").trim();
  const amount = Number(order.amountDueOnline || order.amountDue || order.amountTotal || 0);
  const total = formatAmount(amount, order.currency || "eur", language);
  const safeUrl = escapeHtml(checkoutUrl);
  const safeOrderNumber = escapeHtml(orderNumber);
  const safeName = escapeHtml(customerName);

  if (greek) {
    const greeting = customerName ? `Γεια σας ${customerName},` : "Γεια σας,";
    return {
      language: "el",
      subject: `Σύνδεσμος πληρωμής για την παραγγελία ${orderNumber}`,
      text: `${greeting}\n\nΜπορείτε να ολοκληρώσετε με ασφάλεια την πληρωμή της παραγγελίας ${orderNumber} (${total}) μέσω Stripe στον παρακάτω σύνδεσμο:\n\n${checkoutUrl}\n\nΜόλις ολοκληρωθεί η πληρωμή, θα προχωρήσουμε στην επεξεργασία της παραγγελίας σας.`,
      html: emailHtml({
        greeting: safeName ? `Γεια σας ${safeName},` : "Γεια σας,",
        eyebrow: "Πληρωμή παραγγελίας",
        introduction: "Ο ασφαλής σύνδεσμος πληρωμής μέσω Stripe είναι έτοιμος.",
        orderLabel: "Παραγγελία",
        orderNumber: safeOrderNumber,
        totalLabel: "Πληρωμή τώρα",
        total: escapeHtml(total),
        buttonLabel: `Πληρωμή ${escapeHtml(total)}`,
        checkoutUrl: safeUrl,
        closing: "Μόλις ολοκληρωθεί η πληρωμή, θα προχωρήσουμε στην επεξεργασία της παραγγελίας σας.",
      }),
    };
  }

  const greeting = customerName ? `Hello ${customerName},` : "Hello,";
  return {
    language: "en",
    subject: `Payment link for order ${orderNumber}`,
    text: `${greeting}\n\nYou can securely complete payment for order ${orderNumber} (${total}) through Stripe using the link below:\n\n${checkoutUrl}\n\nOnce payment is complete, we will begin processing your order.`,
    html: emailHtml({
      greeting: safeName ? `Hello ${safeName},` : "Hello,",
      eyebrow: "Order payment",
      introduction: "Your secure Stripe payment link is ready.",
      orderLabel: "Order",
      orderNumber: safeOrderNumber,
      totalLabel: "Pay now",
      total: escapeHtml(total),
      buttonLabel: `Pay ${escapeHtml(total)}`,
      checkoutUrl: safeUrl,
      closing: "Once payment is complete, we will begin processing your order.",
    }),
  };
}

module.exports = { buildPaymentLinkEmail };
