"use strict";

function boxNowDestinationList(payload) {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.destinations)) return payload.destinations;
  if (Array.isArray(payload?.data?.destinations)) return payload.data.destinations;
  return [];
}

function findBoxNowDestinationById(payload, lockerId) {
  const wantedId = String(lockerId || "").trim();
  if (!wantedId) return null;
  return boxNowDestinationList(payload).find(destination =>
    String(destination?.id ?? destination?.locationId ?? "").trim() === wantedId
  ) || null;
}

function normalizeBoxNowFinderLocker(locker) {
  if (!locker || typeof locker !== "object") return null;
  const id = String(locker.id ?? "").trim();
  if (!id) return null;
  const addressParts = String(locker.address || "").split(",").map(part => part.trim()).filter(Boolean);
  const postalCode = /^\d{5}$/.test(addressParts.at(-1) || "") ? addressParts.pop() : "";
  const addressLine2 = addressParts.length > 1 ? addressParts.pop() : "";
  return {
    id,
    name: String(locker.title || locker.name || "").trim(),
    addressLine1: addressParts.join(", "),
    addressLine2,
    postalCode,
    lat: String(locker.lat ?? "").trim(),
    lng: String(locker.lng ?? "").trim(),
    probability: Number.isFinite(Number(locker.probability)) ? Number(locker.probability) : null,
  };
}

module.exports = { boxNowDestinationList, findBoxNowDestinationById, normalizeBoxNowFinderLocker };
