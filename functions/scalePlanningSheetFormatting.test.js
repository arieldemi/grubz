const test = require("node:test");
const assert = require("node:assert/strict");
const model = require("../public/console/scale-planning.js");
const sheets = require("../public/console/scale-planning-sheets.js");
const { buildScalePlanningFormatRequests } = require("./scalePlanningSheetFormatting.js");

test("makes Overview headline KPIs visually prominent", () => {
  const snapshot = sheets.buildSnapshot(model, model.DEFAULTS, null);
  const metadata = Object.keys(snapshot.sheets).map((title, index) => ({ properties:{ title, sheetId:index + 1 } }));
  const requests = buildScalePlanningFormatRequests(metadata, snapshot.sheets);

  assert.ok(requests.some(request => request.updateSheetProperties?.properties?.gridProperties?.frozenRowCount === 5));
  assert.ok(requests.some(request => request.repeatCell?.cell?.userEnteredFormat?.textFormat?.fontSize === 14));
  const scenarioSheetId = metadata.find(sheet => sheet.properties.title === "Scenarios").properties.sheetId;
  assert.ok(new Set(requests.map(request => request.repeatCell?.range?.sheetId).filter(Boolean)).size >= Object.keys(snapshot.sheets).length);
  assert.ok(requests.some(request => request.repeatCell?.range?.sheetId === scenarioSheetId));
});

test("headline KPIs omit net joint cost after frass credit", () => {
  const snapshot = sheets.buildSnapshot(model, model.DEFAULTS, null);
  const headline = snapshot.sheets.Overview.slice(
    snapshot.sheets.Overview.findIndex(row => row[0] === "Metric") + 1,
    snapshot.sheets.Overview.findIndex(row => row[0] === "Affordable configuration") - 1,
  );
  assert.ok(!headline.some(row => row[0] === "Net joint dried-larvae cost"));
});
