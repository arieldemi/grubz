const test = require("node:test");
const assert = require("node:assert/strict");
const model = require("../public/console/scale-planning.js");
const sheets = require("../public/console/scale-planning-sheets.js");
const { buildScalePlanningChartRequests, tableRange } = require("./scalePlanningSheetCharts.js");

test("finds a bounded table by its first header", () => {
  assert.deepEqual(tableRange([["Title"],[],["Month","Revenue"],[1,10],[2,20],[],["Next"]], "Month"), { start:2, end:5 });
});

test("builds eight native charts and updates existing charts without deleting them", () => {
  const snapshot = sheets.buildSnapshot(model, model.DEFAULTS, null);
  const metadata = Object.keys(snapshot.sheets).map((title, index) => ({ properties:{ title, sheetId:index + 1 }, charts:index === 0 ? [{ chartId:99, spec:{ title:"Monthly operating economics" } }] : [] }));
  const requests = buildScalePlanningChartRequests(metadata, snapshot.sheets);
  assert.equal(requests.filter(request => request.deleteEmbeddedObject).length, 0);
  assert.equal(requests.filter(request => request.addChart).length, 7);
  assert.equal(requests.filter(request => request.updateChartSpec).length, 1);
  assert.equal(requests.filter(request => request.updateEmbeddedObjectPosition).length, 1);
  assert.equal(requests[0].updateChartSpec.chartId, 99);
  const salesCharts = requests.filter(request => request.addChart?.chart?.spec?.basicChart?.domains?.[0]?.domain?.sourceRange?.sources?.[0]?.sheetId === 4);
  assert.equal(salesCharts.length, 2);
  for (const request of requests.filter(request => request.addChart)) {
    assert.equal(request.addChart.chart.position.overlayPosition.anchorCell.sheetId, 1);
    assert.equal(request.addChart.chart.position.overlayPosition.anchorCell.columnIndex || 0, 0);
  }
  assert.equal(requests.find(request => request.updateEmbeddedObjectPosition).updateEmbeddedObjectPosition.newPosition.overlayPosition.anchorCell.sheetId, 1);
  const specs = requests.map(request => request.addChart?.chart?.spec || request.updateChartSpec?.spec);
  const barCharts = specs.filter(spec => spec?.basicChart?.chartType === "BAR");
  assert.ok(barCharts.length > 0);
  for (const spec of barCharts) {
    assert.ok(spec.basicChart.series.every(series => series.targetAxis === "BOTTOM_AXIS"));
  }
});
