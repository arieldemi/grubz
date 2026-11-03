const test = require("node:test");
const assert = require("node:assert/strict");
const { parseChatImageUpload } = require("./chatImages");

test("accepts supported chat image signatures", () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1]);
  const result = parseChatImageUpload(`data:image/png;base64,${png.toString("base64")}`);
  assert.equal(result.contentType, "image/png");
  assert.equal(result.extension, "png");
});

test("rejects a mismatched chat image signature", () => {
  assert.throws(
    () => parseChatImageUpload(`data:image/jpeg;base64,${Buffer.from("not-a-jpeg").toString("base64")}`),
    /does not match/,
  );
});

test("rejects unsupported chat image formats", () => {
  assert.throws(() => parseChatImageUpload("data:image/gif;base64,R0lGODlh"), /PNG, JPG, or WebP/);
});
