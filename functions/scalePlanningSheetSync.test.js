const test = require("node:test");
const assert = require("node:assert/strict");
const { buildConsoleSyncRows, buildScalePlanningSheetWriteData } = require("./scalePlanningSheetSync");

test("full workbook sync also refreshes the Console Sync key/value table", () => {
  const consoleRows = buildConsoleSyncRows(["investment", "batchesPerMonth"], {
    investment: 200000,
    batchesPerMonth: 8,
  });
  const data = buildScalePlanningSheetWriteData({
    tabTitles: ["Overview", "Assumptions"],
    snapshotSheets: { Overview: [["Overview"]], Assumptions: [["Assumptions"]] },
    consoleRows,
    syncedAt: "2026-11-09T16:00:00.000Z",
    actor: "info@grubz.gr",
  });

  assert.deepEqual(data.map(item => item.range), [
    "'Overview'!A1",
    "'Assumptions'!A1",
    "'Console Sync'!A4:B6",
    "'Console Sync'!D10:E11",
  ]);
  assert.deepEqual(data[2].values, [
    ["key", "value"],
    ["investment", 200000],
    ["batchesPerMonth", 8],
  ]);
});

test("fallback sync still writes Console Sync values and metadata", () => {
  const consoleRows = buildConsoleSyncRows(["investmentType"], { investmentType: "equity" });
  const data = buildScalePlanningSheetWriteData({ consoleRows, syncedAt: "now", actor: "" });

  assert.equal(data.length, 2);
  assert.equal(data[0].range, "'Console Sync'!A4:B5");
  assert.deepEqual(data[1].values, [["Last automatic sync", "now"], ["Synced by", "GRUBZ console"]]);
});
