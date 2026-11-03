import fs from "node:fs/promises";
import { Workbook, SpreadsheetFile } from "@oai/artifact-tool";

const outDir = "/Users/arieldemi/dev/grubz/tmp/grubz-unit-economics";
const workbook = Workbook.create();
const dashboard = workbook.worksheets.add("Dashboard");
const assumptions = workbook.worksheets.add("Assumptions");
const unit = workbook.worksheets.add("Unit Economics");
const products = workbook.worksheets.add("Product Economics");
const sensitivity = workbook.worksheets.add("Sensitivity");

const sheets = [dashboard, assumptions, unit, products, sensitivity];
for (const s of sheets) {
  s.showGridLines = false;
  s.getRange("A1:Z120").format.font = { name: "Arial", size: 10, color: "#111827" };
}

const title = (sheet, range, text, subtitle) => {
  sheet.mergeCells(range);
  sheet.getRange(range.split(":")[0]).values = [[text]];
  sheet.getRange(range).format = { font: { name: "Arial", size: 18, bold: true, color: "#111827" }, rowHeight: 30 };
  if (subtitle) {
    const row = Number(range.match(/\d+/)[0]) + 1;
    sheet.mergeCells(`A${row}:H${row}`);
    sheet.getRange(`A${row}`).values = [[subtitle]];
    sheet.getRange(`A${row}:H${row}`).format = { font: { name: "Arial", size: 10, color: "#6B7280" }, wrapText: true, rowHeight: 28 };
  }
};
const section = (sheet, range, text) => {
  sheet.getRange(range).merge();
  sheet.getRange(range.split(":")[0]).values = [[text]];
  sheet.getRange(range).format = { fill: "#E5E7EB", font: { name: "Arial", bold: true, color: "#111827" }, borders: { preset: "outside", style: "thin", color: "#D1D5DB" }, rowHeight: 22 };
};
const header = (sheet, range) => {
  sheet.getRange(range).format = { fill: "#F3F4F6", font: { name: "Arial", bold: true, color: "#111827" }, borders: { preset: "all", style: "thin", color: "#D1D5DB" }, wrapText: true };
};
const body = (sheet, range) => sheet.getRange(range).format.borders = { preset: "all", style: "thin", color: "#E5E7EB" };
const inputFmt = (sheet, range) => {
  sheet.getRange(range).format = { fill: "#FFF7D6", font: { name: "Arial", color: "#1D4ED8" }, borders: { preset: "all", style: "thin", color: "#D1D5DB" } };
};

// Assumptions
title(assumptions, "A1:D1", "GRUBZ unit economics assumptions", "Editable cells are blue on pale yellow. Defaults come from the operating model in the GRUBZ codebase; replace them with current actuals when available.");
section(assumptions, "A4:D4", "Production and sales assumptions");
assumptions.getRange("A5:D5").values = [["Driver", "Value", "Unit", "Basis / note"]];
header(assumptions, "A5:D5");
const assumptionRows = [
  ["Prepared feedstock capacity",1000,"kg wet mix / period","Dry material plus added water entering the rearing trays"],
  ["Dry feedstock cost",0.35,"€ / dry kg","Purchase cost of dry material before adding water"],
  ["Dried larvae yield",0.22,"% of prepared feedstock","Dried larvae kg divided by prepared wet-feed kg"],
  ["Capacity utilization",0.80,"%","Operating model default"],
  ["Average larvae selling price",7.50,"€ / output kg net","Operating model default; use realized blended price"],
  ["Frass yield",0.15,"% of prepared feedstock","Frass kg divided by prepared wet-feed kg; keep moisture basis consistent"],
  ["Frass selling price",0.45,"€ / frass kg net","Operating model default"],
  ["Frass handling",0.08,"€ / frass kg","Operating model default"],
  ["Other by-product revenue",0,"€ / period","Operating model default"],
  ["Packaging",0.55,"€ / larvae kg","Operating model default"],
  ["Variable labor",0.80,"€ / larvae kg","Operating model default"],
  ["Utilities",0.35,"€ / larvae kg","Operating model default"],
  ["Logistics",0.30,"€ / larvae kg","Operating model default"],
  ["Other variable cost",0.10,"€ / larvae kg","Operating model default"],
  ["Payment and sales fees",0.03,"% of larvae + frass revenue","Operating model default"],
  ["Fixed overhead",700,"€ / period","Operating model default"],
  ["Depreciation",150,"€ / period","Operating model default"],
  ["Interest",0,"€ / period","Operating model default"],
  ["Income tax",0.22,"% of positive pre-tax profit","Operating model default"],
  ["Initial investment",12000,"€","Operating model default"],
  ["VAT",0.24,"%","Greek standard-rate placeholder; confirm product treatment"],
  ["Orders per period",75,"orders","Planning assumption for order economics"],
  ["Average items per order",1.25,"items / order","Planning assumption"],
  ["Shipping subsidy per order",0,"€ / order","Enter merchant-funded delivery cost"],
  ["Pick and pack per order",1.20,"€ / order","Planning assumption"],
  ["Customer acquisition cost",6,"€ / new customer","Planning assumption"],
  ["New-customer share",0.60,"% of orders","Planning assumption"],
  ["Refund / spoilage rate",0.01,"% of net sales","Planning assumption"],
  ["Water added per dry feedstock",2,"kg water / dry kg","Example: 2 means 1 kg dry material plus 2 kg water"],
  ["Water cost",0,"€ / kg water","Use zero when water cost is immaterial"],
];
assumptions.getRange(`A6:D${5+assumptionRows.length}`).values = assumptionRows;
body(assumptions, `A6:D${5+assumptionRows.length}`);
inputFmt(assumptions, `B6:B${5+assumptionRows.length}`);
assumptions.getRange("B7").format.numberFormat = "€0.00";
assumptions.getRange("B8:B9").format.numberFormat = "0.0%";
assumptions.getRange("B10:B10").format.numberFormat = "€0.00";
assumptions.getRange("B11:B11").format.numberFormat = "0.0%";
assumptions.getRange("B12:B21").format.numberFormat = "€0.00";
assumptions.getRange("B20:B20").format.numberFormat = "0.0%";
assumptions.getRange("B22:B23").format.numberFormat = "€#,##0";
assumptions.getRange("B24:B24").format.numberFormat = "0.0%";
assumptions.getRange("B25:B25").format.numberFormat = "€#,##0";
assumptions.getRange("B26:B26").format.numberFormat = "0.0%";
assumptions.getRange("B27:B27").format.numberFormat = "0";
assumptions.getRange("B28:B28").format.numberFormat = "0.00";
assumptions.getRange("B29:B31").format.numberFormat = "€0.00";
assumptions.getRange("B32:B33").format.numberFormat = "0.0%";
assumptions.getRange("B34:B34").format.numberFormat = "0.00";
assumptions.getRange("B35:B35").format.numberFormat = "€0.000";
assumptions.freezePanes.freezeRows(5);
assumptions.getRange("A1:A35").format.columnWidth = 31;
assumptions.getRange("B1:B35").format.columnWidth = 16;
assumptions.getRange("C1:C35").format.columnWidth = 25;
assumptions.getRange("D1:D35").format.columnWidth = 48;

// Unit economics build
title(unit, "A1:D1", "Production unit economics", "One operating period. All calculations are linked to the Assumptions tab.");
section(unit, "A4:D4", "Volume and yield");
unit.getRange("A5:D5").values = [["Metric","Formula result","Unit","Interpretation"]]; header(unit,"A5:D5");
const unitLabels = [
  ["Prepared feedstock processed", "=Assumptions!B6*Assumptions!B9", "kg wet mix", "Prepared-feed capacity × utilization"],
  ["Sellable dried larvae", "=B6*Assumptions!B8", "kg", "Processed feedstock × yield"],
  ["Full-capacity dried larvae", "=Assumptions!B6*Assumptions!B8", "kg", "Output at 100% utilization"],
  ["Unused output capacity", "=B8-B7", "kg", "Full-capacity output less sellable output"],
  ["Frass output", "=B6*Assumptions!B11", "kg", "Processed feedstock × frass yield"],
];
unit.getRange("A6:A10").values = unitLabels.map(r=>[r[0]]); unit.getRange("B6:B10").formulas = unitLabels.map(r=>[r[1]]); unit.getRange("C6:D10").values = unitLabels.map(r=>[r[2],r[3]]); body(unit,"A6:D10");
section(unit,"A12:D12","Revenue and variable costs");
unit.getRange("A13:D13").values = [["Metric","Formula result","Unit","Interpretation"]]; header(unit,"A13:D13");
const econ = [
  ["Larvae revenue","=B7*Assumptions!B10","€","Sellable kg × average net selling price"],
  ["Frass revenue","=B10*Assumptions!B12","€","Frass kg × net selling price"],
  ["Other by-product revenue","=Assumptions!B14","€","Direct assumption"],
  ["Total revenue","=SUM(B14:B16)","€","Larvae + by-products"],
  ["Feedstock and water cost","=IF(1+Assumptions!B34=0,0,B6/(1+Assumptions!B34)*Assumptions!B7+B6*Assumptions!B34/(1+Assumptions!B34)*Assumptions!B35)","€","Dry material used × dry cost plus added water × water cost"],
  ["Larvae conversion costs","=B7*SUM(Assumptions!B15:B19)","€","Packaging, labor, utilities, logistics and other"],
  ["Frass handling cost","=B10*Assumptions!B13","€","Frass output × handling rate"],
  ["Payment and sales fees","=(B14+B15)*Assumptions!B20","€","Fee-bearing revenue × fee rate"],
  ["Total variable costs","=SUM(B18:B21)","€","Total direct and volume-driven costs"],
  ["Contribution","=B17-B22","€","Revenue less variable costs"],
  ["Contribution margin","=IF(B17=0,0,B23/B17)","%","Contribution ÷ revenue"],
  ["EBITDA","=B23-Assumptions!B21","€","Contribution less fixed overhead"],
  ["EBIT","=B25-Assumptions!B22","€","EBITDA less depreciation"],
  ["Pre-tax profit","=B26-Assumptions!B23","€","EBIT less interest"],
  ["Tax","=MAX(0,B27)*Assumptions!B24","€","Tax on positive pre-tax profit"],
  ["Net profit","=B27-B28","€","Pre-tax profit less tax"],
  ["Operating cash flow","=B29+Assumptions!B22","€","Net profit plus depreciation"],
];
unit.getRange("A14:A30").values=econ.map(r=>[r[0]]); unit.getRange("B14:B30").formulas=econ.map(r=>[r[1]]); unit.getRange("C14:D30").values=econ.map(r=>[r[2],r[3]]); body(unit,"A14:D30");
section(unit,"A32:D32","Per-unit profitability and break-even");
unit.getRange("A33:D33").values=[["Metric","Formula result","Unit","Interpretation"]]; header(unit,"A33:D33");
const kp = [
  ["Variable cost per larvae kg","=IF(B7=0,0,B22/B7)","€ / kg","All variable cost divided by dried larvae output"],
  ["Full cost per larvae kg","=IF(B7=0,0,(B22+Assumptions!B21+Assumptions!B22+Assumptions!B23)/B7)","€ / kg","Variable + fixed + depreciation + interest"],
  ["Contribution per larvae kg","=Assumptions!B10*(1-Assumptions!B20)-SUM(Assumptions!B15:B19)-IF(B7=0,0,B18/B7)","€ / kg","Larvae price net of fees and direct costs"],
  ["Break-even larvae volume","=IF(B36<=0,0,MAX(0,Assumptions!B21+Assumptions!B22+Assumptions!B23-B15-B16)/B36)","kg","Volume required to cover recurring costs"],
  ["Break-even larvae revenue","=B37*Assumptions!B10","€","Break-even kg × average price"],
  ["Cash break-even volume","=IF(B36<=0,0,MAX(0,Assumptions!B21+Assumptions!B23-B15-B16)/B36)","kg","Excludes depreciation"],
  ["Margin of safety","=B7-B37","kg","Current output less accounting break-even"],
  ["Margin of safety","=IF(B7=0,0,B40/B7)","%","Margin of safety ÷ current output"],
  ["Break-even utilization","=IF(B8=0,0,B37/B8)","%","Break-even volume ÷ full-capacity output"],
  ["ROI per period","=IF(Assumptions!B25=0,0,B29/Assumptions!B25)","%","Net profit ÷ initial investment"],
  ["Payback periods","=IF(B30<=0,0,Assumptions!B25/B30)","periods","Initial investment ÷ operating cash flow"],
];
unit.getRange("A34:A44").values=kp.map(r=>[r[0]]); unit.getRange("B34:B44").formulas=kp.map(r=>[r[1]]); unit.getRange("C34:D44").values=kp.map(r=>[r[2],r[3]]); body(unit,"A34:D44");
unit.getRange("B6:B10").format.numberFormat="0.0"; unit.getRange("B14:B23").format.numberFormat="€#,##0.00"; unit.getRange("B24").format.numberFormat="0.0%"; unit.getRange("B25:B30").format.numberFormat="€#,##0.00"; unit.getRange("B34:B40").format.numberFormat="€#,##0.00"; unit.getRange("B37:B40").format.numberFormat="0.0"; unit.getRange("B41:B43").format.numberFormat="0.0%"; unit.getRange("B44").format.numberFormat="0.0";
unit.freezePanes.freezeRows(5); unit.getRange("A1:A50").format.columnWidth=32; unit.getRange("B1:B50").format.columnWidth=18; unit.getRange("C1:C50").format.columnWidth=14; unit.getRange("D1:D50").format.columnWidth=49;

// Product-level economics
title(products,"A1:K1","Product and order economics","Public catalog prices are shown gross. Cost and contribution calculations remove VAT and use editable operational assumptions.");
products.getRange("A4:K4").values=[["Product","Weight kg","Gross price","Net price ex VAT","Net revenue / kg","Allocated production cost","Packaging + logistics","Payment fee","Contribution / unit","Contribution margin","Source / status"]]; header(products,"A4:K4");
const productData = [
  ["Happy Chicken 3KG",3,15.90,"Current public catalog"],
  ["Happy Chicken 6KG",6,28.90,"Current public catalog"],
  ["Happy Chicken 10KG",10,46.90,"Current public catalog"],
  ["TerraGrub 3KG",3,8.90,"Current public catalog"],
  ["TerraGrub 10KG",10,18.90,"Current public catalog"],
  ["GRUBZ Bundle: HC 3KG + TerraGrub 4KG",7,24.90,"Current public catalog; mixed-product cost is approximate"],
];
products.getRange("A5:C10").values=productData.map(r=>r.slice(0,3)); products.getRange("K5:K10").values=productData.map(r=>[r[3]]);
for(let r=5;r<=10;r++){
  products.getRange(`D${r}`).formulas=[[`=C${r}/(1+Assumptions!B26)`]];
  products.getRange(`E${r}`).formulas=[[`=D${r}/B${r}`]];
  if(r<=7){
    products.getRange(`F${r}`).formulas=[[`=B${r}*('Unit Economics'!B35-Assumptions!B15-Assumptions!B18)`]];
    products.getRange(`G${r}`).formulas=[[`=B${r}*(Assumptions!B15+Assumptions!B18)`]];
  } else if(r<=9){
    products.getRange(`F${r}`).formulas=[[`=B${r}*IF('Unit Economics'!B10=0,0,('Unit Economics'!B18+'Unit Economics'!B20+Assumptions!B21+Assumptions!B22)/'Unit Economics'!B10)`]];
    products.getRange(`G${r}`).formulas=[[`=B${r}*Assumptions!B13`]];
  } else {
    products.getRange(`F${r}`).formulas=[[`=3*('Unit Economics'!B35-Assumptions!B15-Assumptions!B18)+4*IF('Unit Economics'!B10=0,0,('Unit Economics'!B18+'Unit Economics'!B20+Assumptions!B21+Assumptions!B22)/'Unit Economics'!B10)`]];
    products.getRange(`G${r}`).formulas=[[`=3*(Assumptions!B15+Assumptions!B18)+4*Assumptions!B13`]];
  }
  products.getRange(`H${r}`).formulas=[[`=D${r}*Assumptions!B20`]];
  products.getRange(`I${r}`).formulas=[[`=D${r}-F${r}-G${r}-H${r}`]];
  products.getRange(`J${r}`).formulas=[[`=IF(D${r}=0,0,I${r}/D${r})`]];
}
body(products,"A5:K10"); inputFmt(products,"B5:C10");
products.getRange("C5:I10").format.numberFormat="€0.00"; products.getRange("B5:B10").format.numberFormat="0.0"; products.getRange("J5:J10").format.numberFormat="0.0%";
section(products,"A13:F13","Blended order economics");
products.getRange("A14:F14").values=[["Metric","Formula result","Unit","Metric","Formula result","Unit"]]; header(products,"A14:F14");
products.getRange("A15:A22").values=[["Average gross order value"],["Average net order revenue"],["Payment fee"],["Shipping subsidy"],["Pick and pack"],["Refund / spoilage allowance"],["CAC per order"],["Order contribution before product COGS"]];
products.getRange("B15:B22").formulas=[["=SUMPRODUCT(C5:C10,Assumptions!B28/6)"],["=B15/(1+Assumptions!B26)"],["=B16*Assumptions!B20"],["=Assumptions!B29"],["=Assumptions!B30"],["=B16*Assumptions!B33"],["=Assumptions!B31*Assumptions!B32"],["=B16-SUM(B17:B21)"]];
products.getRange("C15:C22").values=Array.from({length:8},()=>["€ / order"]);
products.getRange("D15:D20").values=[["Orders per period"],["Net order revenue per period"],["Order-level variable costs"],["Order contribution before product COGS"],["Contribution per acquired customer"],["Minimum orders to cover fixed overhead"]];
products.getRange("E15:E20").formulas=[["=Assumptions!B27"],["=B16*E15"],["=SUM(B17:B21)*E15"],["=B22*E15"],["=B22-Assumptions!B31"],["=IF(B22<=0,0,Assumptions!B21/B22)"]];
products.getRange("F15:F20").values=[["orders"],["€ / period"],["€ / period"],["€ / period"],["€ / customer"],["orders"]]; body(products,"A15:F22");
products.getRange("B15:B22").format.numberFormat="€#,##0.00"; products.getRange("E16:E19").format.numberFormat="€#,##0.00"; products.getRange("E15:E15").format.numberFormat="0"; products.getRange("E20:E20").format.numberFormat="0.0";
products.freezePanes.freezeRows(4);
const widths=[34,12,14,34,22,22,19,14,18,17,44]; widths.forEach((w,i)=>products.getRangeByIndexes(0,i,25,1).format.columnWidth=w);

// Sensitivity
title(sensitivity,"A1:G1","Net profit sensitivity","Price change across columns and utilization change down rows. The center cell is the operating-model base case.");
sensitivity.getRange("A4:G4").values=[["Utilization / price","-20%","-10%","Base","+10%","+20%","Utilization"]]; header(sensitivity,"A4:G4");
const utilDeltas=[-0.20,-0.10,0,0.10,0.20]; const priceDeltas=[-0.20,-0.10,0,0.10,0.20];
for(let i=0;i<5;i++){
  const r=5+i;
  sensitivity.getRange(`A${r}`).values=[[`${Math.round(utilDeltas[i]*100)} pts`]];
  sensitivity.getRange(`G${r}`).formulas=[[`=MAX(0,MIN(1,Assumptions!B9+${utilDeltas[i]}))`]];
  for(let j=0;j<5;j++){
    const c=String.fromCharCode(66+j);
    const utilRef=`$G${r}`;
    const price=`Assumptions!$B$10*(1+${priceDeltas[j]})`;
    const processed=`Assumptions!$B$6*${utilRef}`;
    const larvae=`(${processed})*Assumptions!$B$8`;
    const frass=`(${processed})*Assumptions!$B$11`;
    const revenue=`(${larvae})*(${price})+(${frass})*Assumptions!$B$12+Assumptions!$B$14`;
    const feedstockCost=`IF(1+Assumptions!$B$34=0,0,(${processed})/(1+Assumptions!$B$34)*Assumptions!$B$7+(${processed})*Assumptions!$B$34/(1+Assumptions!$B$34)*Assumptions!$B$35)`;
    const variable=`(${feedstockCost})+(${larvae})*SUM(Assumptions!$B$15:$B$19)+(${frass})*Assumptions!$B$13+(((${larvae})*(${price}))+(${frass})*Assumptions!$B$12)*Assumptions!$B$20`;
    const pretax=`(${revenue})-(${variable})-Assumptions!$B$21-Assumptions!$B$22-Assumptions!$B$23`;
    sensitivity.getRange(`${c}${r}`).formulas=[[`=(${pretax})-MAX(0,(${pretax}))*Assumptions!$B$24`]];
  }
}
body(sensitivity,"A5:G9"); sensitivity.getRange("B5:F9").format.numberFormat="€#,##0"; sensitivity.getRange("G5:G9").format.numberFormat="0%";
sensitivity.getRange("B5:F9").conditionalFormats.add("colorScale",{colors:["#FCA5A5","#FEF3C7","#86EFAC"],thresholds:["min",{type:"percentile",value:50},"max"]});
section(sensitivity,"A12:D12","Key thresholds"); sensitivity.getRange("A13:D13").values=[["Metric","Result","Unit","Meaning"]]; header(sensitivity,"A13:D13");
sensitivity.getRange("A14:A17").values=[["Break-even price / larvae kg"],["Break-even utilization"],["Net profit at -10% price"],["Net profit at -10 pts utilization"]];
sensitivity.getRange("B14:B17").formulas=[["=IF('Unit Economics'!B7=0,0,(Assumptions!B21+Assumptions!B22+Assumptions!B23+'Unit Economics'!B22-'Unit Economics'!B15-'Unit Economics'!B16)/('Unit Economics'!B7*(1-Assumptions!B20)))"],["='Unit Economics'!B42"],["=C7"],["=D6"]];
sensitivity.getRange("C14:C17").values=[["€ / kg"],["%"],["€ / period"],["€ / period"]]; sensitivity.getRange("D14:D17").values=[["Approximate price required for pre-tax break-even"],["Accounting break-even output as share of capacity"],["Center utilization, 10% lower price"],["Base price, 10 percentage points lower utilization"]]; body(sensitivity,"A14:D17");
sensitivity.getRange("B14").format.numberFormat="€0.00"; sensitivity.getRange("B15").format.numberFormat="0.0%"; sensitivity.getRange("B16:B17").format.numberFormat="€#,##0";
sensitivity.getRange("A1:A20").format.columnWidth=29; sensitivity.getRange("B1:F20").format.columnWidth=15; sensitivity.getRange("G1:G20").format.columnWidth=15; sensitivity.getRange("D1:D20").format.columnWidth=45;

// Dashboard
title(dashboard,"A1:H1","GRUBZ unit economics", "Editable assumptions drive production, product, order, break-even, and sensitivity economics. Currency is EUR.");
section(dashboard,"A4:D4","Headline economics");
dashboard.getRange("A5:D5").values=[["Metric","Current model","Unit","Decision signal"]]; header(dashboard,"A5:D5");
const dash=[
 ["Sellable dried larvae","='Unit Economics'!B7","kg / period","Current utilized output"],
 ["Total revenue","='Unit Economics'!B17","€ / period","Includes frass and other by-products"],
 ["Contribution margin","='Unit Economics'!B24","%","Revenue after variable costs"],
 ["EBITDA","='Unit Economics'!B25","€ / period","Operating earnings before D&A"],
 ["Net profit","='Unit Economics'!B29","€ / period","After interest and modeled tax"],
 ["Full cost per larvae kg","='Unit Economics'!B35","€ / kg","All recurring costs allocated to larvae volume"],
 ["Break-even larvae volume","='Unit Economics'!B37","kg / period","Accounting break-even"],
 ["Break-even utilization","='Unit Economics'!B42","%","Capacity required to break even"],
 ["ROI per period","='Unit Economics'!B43","%","Net profit ÷ initial investment"],
 ["Payback periods","='Unit Economics'!B44","periods","Initial investment ÷ operating cash flow"],
];
dashboard.getRange("A6:A15").values=dash.map(r=>[r[0]]); dashboard.getRange("B6:B15").formulas=dash.map(r=>[r[1]]); dashboard.getRange("C6:D15").values=dash.map(r=>[r[2],r[3]]); body(dashboard,"A6:D15");
dashboard.getRange("B6").format.numberFormat="0.0"; dashboard.getRange("B7").format.numberFormat="€#,##0"; dashboard.getRange("B8").format.numberFormat="0.0%"; dashboard.getRange("B9:B12").format.numberFormat="€#,##0.00"; dashboard.getRange("B13:B14").format.numberFormat="0.0%"; dashboard.getRange("B15").format.numberFormat="0.0";
section(dashboard,"F4:H4","Model status");
dashboard.getRange("F5:H5").values=[["Check","Status","Comment"]]; header(dashboard,"F5:H5");
dashboard.getRange("F6:F10").values=[["Positive contribution / kg"],["Accounting break-even feasible"],["Positive net profit"],["Capacity headroom"],["Inputs status"]];
dashboard.getRange("G6:G10").formulas=[["=IF('Unit Economics'!B36>0,\"PASS\",\"REVIEW\")"],["=IF('Unit Economics'!B42<=1,\"PASS\",\"REVIEW\")"],["=IF('Unit Economics'!B29>0,\"PASS\",\"REVIEW\")"],["=IF('Unit Economics'!B41>0,\"PASS\",\"REVIEW\")"],["=\"PLACEHOLDER INPUTS\""]];
dashboard.getRange("H6:H10").values=[["Selling price covers variable production economics"],["Break-even volume fits modeled capacity"],["After-tax result is positive"],["Output is above break-even"],["Replace code defaults and planning assumptions with actuals"]]; body(dashboard,"F6:H10");
dashboard.getRange("G6:G9").conditionalFormats.add("containsText",{text:"PASS",format:{fill:"#DCFCE7",font:{color:"#166534",bold:true}}}); dashboard.getRange("G6:G10").conditionalFormats.add("containsText",{text:"REVIEW",format:{fill:"#FEE2E2",font:{color:"#991B1B",bold:true}}});
section(dashboard,"F12:H12","Interpretation notes"); dashboard.mergeCells("F13:H16"); dashboard.getRange("F13").values=[["The production build follows the current GRUBZ calculator logic. Public catalog prices are analyzed separately because they are gross consumer prices, while the production model uses a blended net €/kg assumption. Frass is treated as a joint product and can materially lower break-even volume. Order economics includes CAC, refunds, fulfillment, and merchant-funded shipping as editable placeholders."]]; dashboard.getRange("F13:H16").format={wrapText:true,verticalAlignment:"top",fill:"#F9FAFB",borders:{preset:"outside",style:"thin",color:"#D1D5DB"}};
dashboard.freezePanes.freezeRows(5); dashboard.getRange("A1:A20").format.columnWidth=31; dashboard.getRange("B1:B20").format.columnWidth=18; dashboard.getRange("C1:C20").format.columnWidth=16; dashboard.getRange("D1:D20").format.columnWidth=43; dashboard.getRange("E1:E20").format.columnWidth=3; dashboard.getRange("F1:F20").format.columnWidth=27; dashboard.getRange("G1:G20").format.columnWidth=21; dashboard.getRange("H1:H20").format.columnWidth=43;

for (const s of sheets) s.getUsedRange().format.verticalAlignment = "center";
workbook.recalculate();
await fs.mkdir(outDir,{recursive:true});
for (const [name,range,file] of [["Dashboard","A1:H16","dashboard.png"],["Assumptions","A1:D35","assumptions.png"],["Product Economics","A1:K22","products.png"],["Sensitivity","A1:G17","sensitivity.png"]]) {
  const png=await workbook.render({sheetName:name,range,scale:1,format:"png"});
  await fs.writeFile(`${outDir}/${file}`,new Uint8Array(await png.arrayBuffer()));
}
const inspect=await workbook.inspect({kind:"formula",sheetId:"Dashboard",range:"A1:H20",maxChars:6000,options:{maxResults:100}});
await fs.writeFile(`${outDir}/formula-inspect.txt`,inspect.ndjson||String(inspect));
const output=await SpreadsheetFile.exportXlsx(workbook);
await output.save(`${outDir}/GRUBZ-unit-economics.xlsx`);
console.log(JSON.stringify({output:`${outDir}/GRUBZ-unit-economics.xlsx`,sheets:sheets.map(s=>s.name)}));
