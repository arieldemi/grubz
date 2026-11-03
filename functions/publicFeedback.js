function feedbackTimeMillis(value) {
  if (!value) return 0;
  if (typeof value.toMillis === "function") return value.toMillis();
  const seconds = Number(value._seconds ?? value.seconds ?? 0);
  return seconds ? seconds * 1000 : Number(new Date(value)) || 0;
}

function publicFeedbackRows(rows = [], limit = 6) {
  return (Array.isArray(rows) ? rows : [])
    .filter(row => row?.publishConsent === true && row.status === "submitted" && row.testOnly !== true && Number(row.rating || 0) >= 1)
    .sort((a, b) => feedbackTimeMillis(b.publishConsentAt || b.submittedAt) - feedbackTimeMillis(a.publishConsentAt || a.submittedAt))
    .slice(0, limit)
    .map(row => ({
      firstName: String(row.customerName || "").trim().split(/\s+/)[0].slice(0, 60),
      rating: Math.max(1, Math.min(5, Math.round(Number(row.rating || 0)))),
      comment: String(row.comment || "").trim().slice(0, 1000),
      language: row.language === "el" ? "el" : "en",
    }));
}

module.exports = { publicFeedbackRows };
