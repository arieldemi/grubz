const test = require("node:test");
const assert = require("node:assert/strict");
const { publicFeedbackRows } = require("./publicFeedback");

test("public feedback includes only consented submitted production records", () => {
  const rows = publicFeedbackRows([
    { publishConsent:true, status:"submitted", rating:5, customerName:"Maria Example", customerEmail:"private@example.com", orderNumber:"GR-123", comment:"Excellent" },
    { publishConsent:false, status:"submitted", rating:5, customerName:"No consent" },
    { publishConsent:true, status:"pending", rating:5, customerName:"Not submitted" },
    { publishConsent:true, status:"submitted", rating:5, customerName:"Test", testOnly:true },
  ]);
  assert.deepEqual(rows, [{ firstName:"Maria", rating:5, comment:"Excellent", language:"en" }]);
  assert.equal("customerEmail" in rows[0], false);
  assert.equal("orderNumber" in rows[0], false);
});

test("public feedback clamps ratings, text, and result count", () => {
  const rows = publicFeedbackRows(Array.from({ length:8 }, (_, index) => ({
    publishConsent:true,
    status:"submitted",
    rating:9,
    customerName:`Customer${index} Surname`,
    comment:"x".repeat(1200),
    language:"el",
    submittedAt:{ seconds:index },
  })));
  assert.equal(rows.length, 6);
  assert.equal(rows[0].firstName, "Customer7");
  assert.equal(rows[0].rating, 5);
  assert.equal(rows[0].comment.length, 1000);
  assert.equal(rows[0].language, "el");
});
