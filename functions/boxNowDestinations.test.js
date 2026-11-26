"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { boxNowDestinationList, findBoxNowDestinationById, normalizeBoxNowFinderLocker } = require("./boxNowDestinations");

test("reads the BOX NOW destinations response", () => {
  const destinations = [{ id: "123", name: "Athens" }];
  assert.deepEqual(boxNowDestinationList({ data: destinations }), destinations);
});

test("finds a BOX NOW locker by exact ID", () => {
  const response = { data: [{ id: 123, name: "Athens" }, { id: "456", name: "Piraeus" }] };
  assert.deepEqual(findBoxNowDestinationById(response, " 123 "), { id: 123, name: "Athens" });
  assert.equal(findBoxNowDestinationById(response, "12"), null);
});

test("supports nested destinations and locationId", () => {
  const locker = { locationId: "ABC-9", name: "Locker" };
  assert.equal(findBoxNowDestinationById({ data: { destinations: [locker] } }, "ABC-9"), locker);
});

test("normalizes a locker from BOX NOW's official Locker Finder dataset", () => {
  assert.deepEqual(normalizeBoxNowFinderLocker({
    id: "7838",
    lat: "38.24563710460151",
    lng: "22.09139025215115",
    address: "Κορίνθου 16, Αίγιο, 25100",
    title: "BOX NOW Αρτοποιείο Κουτρόπουλος - Αίγιο",
    probability: 1,
  }), {
    id: "7838",
    name: "BOX NOW Αρτοποιείο Κουτρόπουλος - Αίγιο",
    addressLine1: "Κορίνθου 16",
    addressLine2: "Αίγιο",
    postalCode: "25100",
    lat: "38.24563710460151",
    lng: "22.09139025215115",
    probability: 1,
  });
});
