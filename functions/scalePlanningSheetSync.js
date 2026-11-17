"use strict";

function buildConsoleSyncRows(fields = [], values = {}) {
  return [["key", "value"], ...fields.map(key => [key, values[key] ?? ""])];
}

function buildScalePlanningSheetWriteData({
  tabTitles = [],
  snapshotSheets = null,
  consoleRows = [],
  syncedAt = "",
  actor = "GRUBZ console",
} = {}) {
  const data = snapshotSheets
    ? tabTitles.map(title => ({
      range: `'${String(title).replaceAll("'", "''")}'!A1`,
      majorDimension: "ROWS",
      values: snapshotSheets[title],
    }))
    : [];

  data.push({
    range: `'Console Sync'!A4:B${consoleRows.length + 3}`,
    majorDimension: "ROWS",
    values: consoleRows,
  });
  data.push({
    range: "'Console Sync'!D10:E11",
    majorDimension: "ROWS",
    values: [["Last automatic sync", syncedAt], ["Synced by", actor || "GRUBZ console"]],
  });
  return data;
}

module.exports = { buildConsoleSyncRows, buildScalePlanningSheetWriteData };
