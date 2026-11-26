"use strict";

function rowIndex(rows, firstCell) {
  return rows.findIndex(row => String(row?.[0] ?? "") === firstCell);
}

function tableRange(rows, headerLabel) {
  const start = rowIndex(rows, headerLabel);
  if (start < 0) return null;
  let end = start + 1;
  while (end < rows.length && String(rows[end]?.[0] ?? "") !== "") end += 1;
  return { start, end };
}

function source(sheetId, startRowIndex, endRowIndex, startColumnIndex, endColumnIndex) {
  return { sheetId, startRowIndex, endRowIndex, startColumnIndex, endColumnIndex };
}

function basicChart({ sheetId, positionSheetId = sheetId, title, subtitle, chartType, rows, domainColumn, seriesColumns, anchorRow = 0, anchorColumn = 0, axisTitle = "", colors = [] }) {
  const valueAxis = chartType === "BAR" ? "BOTTOM_AXIS" : "LEFT_AXIS";
  return {
    addChart: {
      chart: {
        spec: {
          title,
          subtitle,
          fontName: "Arial",
          titleTextFormat: { bold:true, fontSize:16 },
          subtitleTextFormat: { fontSize:10, foregroundColorStyle:{ rgbColor:{ red:0.38, green:0.38, blue:0.38 } } },
          backgroundColorStyle: { rgbColor:{ red:1, green:1, blue:1 } },
          basicChart: {
            chartType,
            legendPosition: seriesColumns.length > 1 ? "BOTTOM_LEGEND" : "NO_LEGEND",
            headerCount: 1,
            axis: [
              { position:"BOTTOM_AXIS", ...(chartType === "BAR" ? { title:axisTitle } : {}) },
              { position:"LEFT_AXIS", ...(chartType === "BAR" ? {} : { title:axisTitle }) },
            ],
            domains: [{ domain:{ sourceRange:{ sources:[source(sheetId, rows.start, rows.end, domainColumn, domainColumn + 1)] } } }],
            series: seriesColumns.map((column, index) => ({
              series:{ sourceRange:{ sources:[source(sheetId, rows.start, rows.end, column, column + 1)] } },
              targetAxis:valueAxis,
              colorStyle:{ rgbColor:colors[index] || { red:0.67, green:0.14, blue:0.08 } },
              ...(chartType === "LINE" ? { pointStyle:{ shape:"CIRCLE", size:4 } } : {}),
            })),
            ...(chartType === "LINE" ? { lineSmoothing:true } : {}),
          },
        },
        position:{ overlayPosition:{ anchorCell:{ sheetId:positionSheetId, rowIndex:anchorRow, columnIndex:anchorColumn }, widthPixels:1040, heightPixels:440 } },
      },
    },
  };
}

function buildScalePlanningChartRequests(spreadsheetSheets = [], snapshotSheets = {}) {
  const byTitle = new Map(spreadsheetSheets.map(sheet => [sheet.properties?.title, sheet]));
  const chartsByTitle = new Map();
  for (const sheet of spreadsheetSheets) {
    for (const chart of sheet.charts || []) if (chart.chartId != null && chart.spec?.title) chartsByTitle.set(chart.spec.title, chart);
  }
  const requests = [];
  const overviewSheetId = byTitle.get("Overview")?.properties?.sheetId;

  const add = (title, header, options) => {
    const sheet = byTitle.get(title);
    const sheetId = sheet?.properties?.sheetId;
    const rows = tableRange(snapshotSheets[title] || [], header);
    if (sheetId == null || !rows || rows.end - rows.start < 2) return;
    const request = basicChart({ sheetId, positionSheetId:overviewSheetId ?? sheetId, rows, ...options });
    const existing = chartsByTitle.get(options.title);
    if (existing) {
      requests.push({ updateChartSpec:{ chartId:existing.chartId, spec:request.addChart.chart.spec } });
      requests.push({ updateEmbeddedObjectPosition:{ objectId:existing.chartId, newPosition:request.addChart.chart.position, fields:"*" } });
    }
    else requests.push(request);
  };

  add("Overview", "Monthly metric", { title:"Monthly operating economics", subtitle:"Revenue, EBITDA and net profit at the affordable configuration", chartType:"COLUMN", domainColumn:0, seriesColumns:[1], axisTitle:"EUR / month", anchorRow:48, anchorColumn:0 });
  add("Investment", "Breeder units", { title:"Funding required by production setup", subtitle:"Scenario ladder from the current Scale Planning model", chartType:"COLUMN", domainColumn:0, seriesColumns:[6], axisTitle:"EUR", anchorRow:72, anchorColumn:0 });
  add("Investment", "Breeder units", { title:"Monthly EBITDA by production setup", subtitle:"Operating earnings before interest, tax, depreciation and amortization", chartType:"LINE", domainColumn:0, seriesColumns:[5], axisTitle:"EUR / month", anchorRow:96, anchorColumn:0, colors:[{ red:0.11, green:0.47, blue:0.31 }] });
  add("Sales", "Month", { title:"5-year financial forecast", subtitle:"Revenue, expenses, EBITDA and net profit", chartType:"LINE", domainColumn:0, seriesColumns:[12,13,14,15], axisTitle:"EUR / month", anchorRow:120, anchorColumn:0, colors:[{ red:0.67, green:0.14, blue:0.08 },{ red:0.42, green:0.42, blue:0.42 },{ red:0.11, green:0.47, blue:0.31 },{ red:0.18, green:0.36, blue:0.65 }] });
  add("Sales", "Month", { title:"5-year sales volume", subtitle:"Unprocessed larvae, Protein Meal, Insect Oil and frass sold", chartType:"LINE", domainColumn:0, seriesColumns:[4,5,6,7], axisTitle:"kg / month", anchorRow:144, anchorColumn:0, colors:[{ red:0.67, green:0.14, blue:0.08 },{ red:0.58, green:0.20, blue:0.92 },{ red:0.92, green:0.35, blue:0.05 },{ red:0.75, green:0.55, blue:0.12 }] });
  add("Capacity", "Priority", { title:"Capacity utilization by resource", subtitle:"Highest utilization indicates the next operating constraint", chartType:"BAR", domainColumn:1, seriesColumns:[2], axisTitle:"Utilization %", anchorRow:168, anchorColumn:0 });
  add("Workforce & Costs", "Cost", { title:"Monthly recurring cost structure", subtitle:"Operating cost by category", chartType:"BAR", domainColumn:0, seriesColumns:[1], axisTitle:"EUR / month", anchorRow:192, anchorColumn:0 });
  add("Site & Utilities", "Area", { title:"Facility area requirement", subtitle:"Space allocation for the affordable configuration", chartType:"BAR", domainColumn:0, seriesColumns:[1], axisTitle:"m²", anchorRow:216, anchorColumn:0 });
  return requests;
}

module.exports = { buildScalePlanningChartRequests, tableRange };
