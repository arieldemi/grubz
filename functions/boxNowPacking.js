const BOXNOW_MEDIUM_CAPACITY_KG = 10;

// BOX NOW's widget does not document a dedicated island flag. Prefer one when
// supplied, then fall back to the Greek island postcode districts served with
// an island surcharge. The prefix list remains configurable in shipping settings.
const DEFAULT_BOXNOW_ISLAND_POSTAL_PREFIXES = [
  "180", "189", "23053", "280", "281", "282", "283", "290", "291", "310", "311",
  "34007", "37002", "37003", "490", "491", "63075", "64004", "68002", "700", "701", "702", "703", "704", "710", "711", "712",
  "713", "714", "715", "716", "720", "721", "722", "723", "724", "73001", "800",
  "801", "802", "811", "812", "813", "814", "815", "821", "822", "823",
  "831", "832", "833", "834", "841", "842", "843", "844", "845", "846",
  "847", "848", "851", "852", "853", "854", "855", "856", "857", "859",
];

function boxNowLockerIsIsland(shipping = {}, settings = {}) {
  const locker = shipping.boxNow && typeof shipping.boxNow === "object" ? shipping.boxNow : {};
  const explicit = locker.isIsland ?? locker.island ?? shipping.boxNowIsland;
  if (explicit === true || explicit === 1 || String(explicit).toLowerCase() === "true" || String(explicit).toLowerCase() === "yes") return true;
  const postal = String(locker.postalCode || shipping.postalCode || shipping.postal || "").replace(/\D/g, "");
  const configured = Array.isArray(settings.boxnowIslandPostalPrefixes)
    ? settings.boxnowIslandPostalPrefixes
    : DEFAULT_BOXNOW_ISLAND_POSTAL_PREFIXES;
  return configured.some(prefix => postal.startsWith(String(prefix || "").replace(/\D/g, "")));
}

function boxNowBaseFeeCents(parcelAmount, parcelCount, settings = {}) {
  if (settings.boxnowFeeOverrideEnabled === true) {
    const perParcelAmount = Math.max(0, Math.round(Number(settings.boxnowFeeOverrideCents || 0)));
    return perParcelAmount * Math.max(1, Math.round(Number(parcelCount || 0)));
  }
  return Math.max(0, Math.round(Number(parcelAmount || 0)));
}

function boxNowParcelWeightsGrams(totalWeightGrams, parcelCount) {
  const total = Math.max(0, Math.round(Number(totalWeightGrams || 0)));
  const count = Math.max(0, Math.round(Number(parcelCount || 0)));
  const weights = [];
  let remainingWeight = total;
  for (let index = 0; index < count; index += 1) {
    const weight = index === count - 1
      ? remainingWeight
      : Math.min(BOXNOW_MEDIUM_CAPACITY_KG * 1000, remainingWeight);
    weights.push(Math.max(1, weight));
    remainingWeight = Math.max(0, remainingWeight - weight);
  }
  return weights;
}

module.exports = {
  BOXNOW_MEDIUM_CAPACITY_KG,
  DEFAULT_BOXNOW_ISLAND_POSTAL_PREFIXES,
  boxNowBaseFeeCents,
  boxNowLockerIsIsland,
  boxNowParcelWeightsGrams,
};
