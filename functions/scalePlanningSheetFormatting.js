"use strict";

function rowIndex(rows, firstCell) {
  return rows.findIndex(row => String(row?.[0] ?? "") === firstCell);
}

function rgb(red, green, blue) {
  return { red, green, blue };
}

function buildScalePlanningFormatRequests(spreadsheetSheets = [], snapshotSheets = {}) {
  const baselineRequests = [];
  const headerFirstCells = new Set(["Metric","Component","Term","Breeder units","Month","Priority","Calculation","Cost","Area","Item","Stage","Case","Funding reconciliation","Editable drivers","Group","Monthly metric"]);
  for (const [title,sheetRows] of Object.entries(snapshotSheets)) {
    const metadata = spreadsheetSheets.find(sheet => sheet.properties?.title === title);
    const targetSheetId = metadata?.properties?.sheetId;
    if (targetSheetId == null || !sheetRows.length) continue;
    const usedColumns = Math.max(1,...sheetRows.map(row => row?.length || 0));
    const usedRange = { sheetId:targetSheetId,startRowIndex:0,endRowIndex:sheetRows.length,startColumnIndex:0,endColumnIndex:usedColumns };
    baselineRequests.push(
      { updateSheetProperties:{ properties:{ sheetId:targetSheetId,gridProperties:{ hideGridlines:true,frozenRowCount:Math.min(5,sheetRows.length) } },fields:"gridProperties.hideGridlines,gridProperties.frozenRowCount" } },
      { repeatCell:{ range:usedRange,cell:{ userEnteredFormat:{ backgroundColorStyle:{ rgbColor:rgb(1,1,1) },textFormat:{ bold:false,fontFamily:"Arial",fontSize:10,foregroundColorStyle:{ rgbColor:rgb(0.09,0.09,0.12) } },horizontalAlignment:"LEFT",verticalAlignment:"MIDDLE",wrapStrategy:"OVERFLOW_CELL" } },fields:"userEnteredFormat(backgroundColorStyle,textFormat,horizontalAlignment,verticalAlignment,wrapStrategy)" } },
      { repeatCell:{ range:{ ...usedRange,endRowIndex:1 },cell:{ userEnteredFormat:{ textFormat:{ bold:true,fontFamily:"Arial",fontSize:14,foregroundColorStyle:{ rgbColor:rgb(0.26,0.13,0.07) } } } },fields:"userEnteredFormat.textFormat" } },
      { updateDimensionProperties:{ range:{ sheetId:targetSheetId,dimension:"COLUMNS",startIndex:0,endIndex:1 },properties:{ pixelSize:title === "Scale Ladder" ? 150 : 250 },fields:"pixelSize" } },
      { updateDimensionProperties:{ range:{ sheetId:targetSheetId,dimension:"COLUMNS",startIndex:1,endIndex:usedColumns },properties:{ pixelSize:title === "Scale Ladder" ? 135 : 165 },fields:"pixelSize" } },
    );
    sheetRows.forEach((row,index) => {
      const populated=(row||[]).filter(value => value !== "" && value != null);
      if (index > 1 && populated.length === 1) baselineRequests.push({ repeatCell:{ range:{ sheetId:targetSheetId,startRowIndex:index,endRowIndex:index+1,startColumnIndex:0,endColumnIndex:usedColumns },cell:{ userEnteredFormat:{ backgroundColorStyle:{ rgbColor:rgb(0.95,0.87,0.72) },textFormat:{ bold:true,fontFamily:"Arial",fontSize:11,foregroundColorStyle:{ rgbColor:rgb(0.26,0.13,0.07) } } } },fields:"userEnteredFormat(backgroundColorStyle,textFormat)" } });
      if (populated.length > 1 && (index === 4 || headerFirstCells.has(String(row[0] ?? "")))) baselineRequests.push({ repeatCell:{ range:{ sheetId:targetSheetId,startRowIndex:index,endRowIndex:index+1,startColumnIndex:0,endColumnIndex:Math.max(1,row.length) },cell:{ userEnteredFormat:{ backgroundColorStyle:{ rgbColor:rgb(0.15,0.15,0.16) },textFormat:{ bold:true,fontFamily:"Arial",fontSize:10,foregroundColorStyle:{ rgbColor:rgb(1,1,1) } },horizontalAlignment:"CENTER",verticalAlignment:"MIDDLE",wrapStrategy:"WRAP" } },fields:"userEnteredFormat(backgroundColorStyle,textFormat,horizontalAlignment,verticalAlignment,wrapStrategy)" } });
    });
  }
  const overview = spreadsheetSheets.find(sheet => sheet.properties?.title === "Overview");
  const sheetId = overview?.properties?.sheetId;
  const rows = snapshotSheets.Overview || [];
  const sectionRow = rowIndex(rows, "Headline economics");
  const headerRow = rowIndex(rows, "Metric");
  const nextSectionRow = rowIndex(rows, "Planned configuration");
  if (sheetId == null || sectionRow < 0 || headerRow < 0 || nextSectionRow <= headerRow + 1) return [];

  const range = (startRowIndex, endRowIndex, startColumnIndex = 0, endColumnIndex = 4) => ({
    sheetId, startRowIndex, endRowIndex, startColumnIndex, endColumnIndex,
  });
  const border = { style:"SOLID", colorStyle:{ rgbColor:rgb(0.86,0.82,0.76) } };

  const requests = [
    { updateSheetProperties:{ properties:{ sheetId, gridProperties:{ frozenRowCount:headerRow + 1 } }, fields:"gridProperties.frozenRowCount" } },
    { updateDimensionProperties:{ range:{ sheetId, dimension:"COLUMNS", startIndex:0, endIndex:1 }, properties:{ pixelSize:250 }, fields:"pixelSize" } },
    { updateDimensionProperties:{ range:{ sheetId, dimension:"COLUMNS", startIndex:1, endIndex:2 }, properties:{ pixelSize:140 }, fields:"pixelSize" } },
    { updateDimensionProperties:{ range:{ sheetId, dimension:"COLUMNS", startIndex:2, endIndex:3 }, properties:{ pixelSize:130 }, fields:"pixelSize" } },
    { updateDimensionProperties:{ range:{ sheetId, dimension:"COLUMNS", startIndex:3, endIndex:4 }, properties:{ pixelSize:300 }, fields:"pixelSize" } },
    { updateDimensionProperties:{ range:{ sheetId, dimension:"ROWS", startIndex:headerRow + 1, endIndex:nextSectionRow - 1 }, properties:{ pixelSize:34 }, fields:"pixelSize" } },
    { repeatCell:{ range:range(0,1), cell:{ userEnteredFormat:{ backgroundColorStyle:{ rgbColor:rgb(0.98,0.93,0.84) }, textFormat:{ bold:true, fontSize:16, foregroundColorStyle:{ rgbColor:rgb(0.26,0.13,0.07) } }, verticalAlignment:"MIDDLE" } }, fields:"userEnteredFormat(backgroundColorStyle,textFormat,verticalAlignment)" } },
    { repeatCell:{ range:range(sectionRow,sectionRow + 1), cell:{ userEnteredFormat:{ backgroundColorStyle:{ rgbColor:rgb(0.95,0.87,0.72) }, textFormat:{ bold:true, fontSize:13, foregroundColorStyle:{ rgbColor:rgb(0.26,0.13,0.07) } } } }, fields:"userEnteredFormat(backgroundColorStyle,textFormat)" } },
    { repeatCell:{ range:range(headerRow,headerRow + 1), cell:{ userEnteredFormat:{ backgroundColorStyle:{ rgbColor:rgb(0.34,0.18,0.10) }, textFormat:{ bold:true, foregroundColorStyle:{ rgbColor:rgb(1,1,1) } }, horizontalAlignment:"LEFT", verticalAlignment:"MIDDLE" } }, fields:"userEnteredFormat(backgroundColorStyle,textFormat,horizontalAlignment,verticalAlignment)" } },
    { repeatCell:{ range:range(headerRow + 1,nextSectionRow - 1), cell:{ userEnteredFormat:{ backgroundColorStyle:{ rgbColor:rgb(1,0.98,0.94) }, borders:{ top:border, bottom:border, left:border, right:border }, verticalAlignment:"MIDDLE", wrapStrategy:"WRAP" } }, fields:"userEnteredFormat(backgroundColorStyle,borders,verticalAlignment,wrapStrategy)" } },
    { repeatCell:{ range:range(headerRow + 1,nextSectionRow - 1,0,1), cell:{ userEnteredFormat:{ textFormat:{ bold:true, fontSize:11, foregroundColorStyle:{ rgbColor:rgb(0.24,0.24,0.27) } } } }, fields:"userEnteredFormat.textFormat" } },
    { repeatCell:{ range:range(headerRow + 1,nextSectionRow - 1,1,2), cell:{ userEnteredFormat:{ textFormat:{ bold:true, fontSize:14, foregroundColorStyle:{ rgbColor:rgb(0.34,0.18,0.10) } }, horizontalAlignment:"RIGHT", numberFormat:{ type:"NUMBER", pattern:"#,##0.00" } } }, fields:"userEnteredFormat(textFormat,horizontalAlignment,numberFormat)" } },
  ];
  const scenarios = spreadsheetSheets.find(sheet => sheet.properties?.title === "Scenarios");
  const scenarioSheetId = scenarios?.properties?.sheetId;
  const scenarioRows = snapshotSheets.Scenarios || [];
  const summaryHeader = rowIndex(scenarioRows,"Case");
  const fundingHeader = rowIndex(scenarioRows,"Funding reconciliation");
  const driverHeader = rowIndex(scenarioRows,"Editable drivers");
  const monthlyHeader = rowIndex(scenarioRows,"Month");
  if (scenarioSheetId != null && summaryHeader >= 0 && driverHeader > summaryHeader && monthlyHeader > driverHeader) {
    const scenarioRange = (startRowIndex,endRowIndex,startColumnIndex=0,endColumnIndex=14) => ({ sheetId:scenarioSheetId,startRowIndex,endRowIndex,startColumnIndex,endColumnIndex });
    const headerFormat = { backgroundColorStyle:{ rgbColor:rgb(0.15,0.15,0.16) }, textFormat:{ bold:true, foregroundColorStyle:{ rgbColor:rgb(1,1,1) } }, verticalAlignment:"MIDDLE", wrapStrategy:"WRAP" };
    requests.push(
      { updateSheetProperties:{ properties:{ sheetId:scenarioSheetId, gridProperties:{ frozenRowCount:summaryHeader+1, hideGridlines:true } }, fields:"gridProperties.frozenRowCount,gridProperties.hideGridlines" } },
      { updateDimensionProperties:{ range:{ sheetId:scenarioSheetId,dimension:"COLUMNS",startIndex:0,endIndex:1 }, properties:{ pixelSize:190 }, fields:"pixelSize" } },
      { updateDimensionProperties:{ range:{ sheetId:scenarioSheetId,dimension:"COLUMNS",startIndex:1,endIndex:14 }, properties:{ pixelSize:135 }, fields:"pixelSize" } },
      { repeatCell:{ range:scenarioRange(0,1), cell:{ userEnteredFormat:{ textFormat:{ bold:true,fontSize:16 }, verticalAlignment:"MIDDLE" } }, fields:"userEnteredFormat(textFormat,verticalAlignment)" } },
      { repeatCell:{ range:scenarioRange(summaryHeader,summaryHeader+1,0,10), cell:{ userEnteredFormat:headerFormat }, fields:"userEnteredFormat(backgroundColorStyle,textFormat,verticalAlignment,wrapStrategy)" } },
      { repeatCell:{ range:scenarioRange(fundingHeader,fundingHeader+1,0,4), cell:{ userEnteredFormat:headerFormat }, fields:"userEnteredFormat(backgroundColorStyle,textFormat,verticalAlignment,wrapStrategy)" } },
      { repeatCell:{ range:scenarioRange(driverHeader,driverHeader+1,0,5), cell:{ userEnteredFormat:headerFormat }, fields:"userEnteredFormat(backgroundColorStyle,textFormat,verticalAlignment,wrapStrategy)" } },
      { repeatCell:{ range:scenarioRange(summaryHeader+1,summaryHeader+4,3,7), cell:{ userEnteredFormat:{ numberFormat:{ type:"CURRENCY",pattern:"€#,##0.00" } } }, fields:"userEnteredFormat.numberFormat" } },
      { repeatCell:{ range:scenarioRange(summaryHeader+1,summaryHeader+4,8,10), cell:{ userEnteredFormat:{ numberFormat:{ type:"CURRENCY",pattern:"€#,##0.00" } } }, fields:"userEnteredFormat.numberFormat" } },
      { repeatCell:{ range:scenarioRange(fundingHeader+1,fundingHeader+9,1,4), cell:{ userEnteredFormat:{ numberFormat:{ type:"CURRENCY",pattern:"€#,##0.00" } } }, fields:"userEnteredFormat.numberFormat" } },
      { repeatCell:{ range:scenarioRange(monthlyHeader+1,scenarioRows.length,2,14), cell:{ userEnteredFormat:{ numberFormat:{ type:"CURRENCY",pattern:"€#,##0.00" } } }, fields:"userEnteredFormat.numberFormat" } },
    );
  }
  return [...baselineRequests,...requests];
}

module.exports = { buildScalePlanningFormatRequests };
