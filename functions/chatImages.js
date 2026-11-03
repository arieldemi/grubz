const CHAT_IMAGE_MAX_BYTES = 5 * 1024 * 1024;

function parseChatImageUpload(dataUrl = "") {
  const value = String(dataUrl || "");
  const match = value.match(/^data:(image\/(?:png|jpe?g|webp));base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match) throw new Error("Upload a PNG, JPG, or WebP image");
  const contentType = match[1].toLowerCase() === "image/jpg" ? "image/jpeg" : match[1].toLowerCase();
  const buffer = Buffer.from(match[2].replace(/\s/g, ""), "base64");
  if (!buffer.length) throw new Error("Image file is empty");
  if (buffer.length > CHAT_IMAGE_MAX_BYTES) throw new Error("Image must be 5 MB or smaller");

  const validSignature = contentType === "image/jpeg"
    ? buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff
    : contentType === "image/png"
      ? buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
      : buffer.subarray(0, 4).toString("ascii") === "RIFF" && buffer.subarray(8, 12).toString("ascii") === "WEBP";
  if (!validSignature) throw new Error("Image data does not match its file type");

  return {
    buffer,
    contentType,
    extension: contentType === "image/jpeg" ? "jpg" : contentType.split("/")[1],
  };
}

module.exports = { CHAT_IMAGE_MAX_BYTES, parseChatImageUpload };
