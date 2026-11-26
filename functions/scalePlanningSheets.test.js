const test = require("node:test");
const assert = require("node:assert/strict");
const model = require("../public/console/scale-planning.js");
const sheets = require("../public/console/scale-planning-sheets.js");

test("Google Sheets snapshot contains every Scale Planning console tab", () => {
  const snapshot = sheets.buildSnapshot(model, model.DEFAULTS, null);
  assert.deepEqual(Object.keys(snapshot.sheets), [
    "Overview", "Assumptions", "Investment", "Sales", "Capacity",
    "Workforce & Costs", "Site & Utilities", "Roadmap & Readiness", "Scale Ladder", "Scenarios",
  ]);
  for (const rows of Object.values(snapshot.sheets)) {
    assert.ok(rows.length > 4);
    assert.ok(rows.length <= 500);
    assert.ok(rows.every(row => Array.isArray(row) && row.length <= 26));
  }
});

test("Scenarios snapshot contains editable drivers and reconciled 5-year cash schedules", () => {
  const overrides = model.recommendedScenarioCases(model.DEFAULTS);
  overrides.conservative.frassSalesUtilization = 20;
  const snapshot = sheets.buildSnapshot(model, { ...model.DEFAULTS, scenarioCases:overrides }, null);
  const rows = snapshot.sheets.Scenarios;
  const driver = rows.find(row => row[0] === "Frass sell-through");
  const funding = rows.find(row => row[0] === "Required capital €");
  const monthlyHeader = rows.findIndex(row => row[0] === "Month");

  assert.equal(driver[2],20);
  assert.equal(driver[3],model.DEFAULTS.frassSalesUtilization);
  assert.equal(funding.length,4);
  assert.equal(rows.slice(monthlyHeader+1).length,60);
  assert.ok(rows.slice(monthlyHeader+1).every(row => row.length === 14));
  assert.ok(rows.slice(monthlyHeader+1,monthlyHeader+5).every(row => row[2] === 0 && row[3] === 0));
});

test("Scale Ladder matches the model and never reports negative saleable output", () => {
  const values = { ...model.DEFAULTS, investment:248305 };
  const snapshot = sheets.buildSnapshot(model, values, null);
  const rows = snapshot.sheets["Scale Ladder"].slice(5);
  const result = model.calculate(values);

  assert.equal(rows.length, 20);
  assert.ok(rows.every(row => row[3] >= 0 && row[4] >= 0));
  for (const units of [1,2,3,5,10,20,50,100]) {
    const row = rows.find(item => item[0] === units);
    const expected = model.scenario(values, units);
    assert.equal(row[17], model.cashTimelineForOperation(values,expected).requiredCapital);
    assert.equal(row[22], expected.ebitda);
    assert.ok(row[24]);
    assert.ok(row[25] >= 0);
  }
  for(const row of rows) assert.equal(row[19],row[18]>0?"Additional funding required":row[0]?"Affordable":"No operation");
});

test("sales snapshot includes catalogue products and historical months", () => {
  const snapshot = sheets.buildSnapshot(model, model.DEFAULTS, {
    catalogProducts:[{ id:"happy-chicken-3kg", name:"Happy Chicken 3KG", amount:1590, weightGrams:3000 }],
    months:[{ label:"July", orders:4, weightKg:12, revenueCents:6360 }],
  });
  const salesText = snapshot.sheets.Sales.flat().join(" | ");
  assert.match(salesText, /Live GRUBZ product catalogue/);
  assert.match(salesText, /Happy Chicken 3KG/);
  assert.match(salesText, /Historical sales/);
  assert.match(salesText, /July/);
});

test("assumptions snapshot exposes the ramp period in months", () => {
  const snapshot = sheets.buildSnapshot(model, model.DEFAULTS, null);
  const ramp = snapshot.sheets.Assumptions.find(row => row[4] === "rampUpMonths");
  assert.deepEqual(ramp?.slice(1,4), ["Commissioning ramp period", model.DEFAULTS.rampUpMonths, "months"]);
});

test("sheet snapshot writes available investment as whole euros", () => {
  const snapshot = sheets.buildSnapshot(model, { ...model.DEFAULTS, investment: 248305.13312 }, null);
  assert.equal(snapshot.sheets.Assumptions.find(row => row[4] === "investment")?.[2], 248305);
});

test("assumptions snapshot contains every Console Sync setting exactly once", () => {
  const snapshot = sheets.buildSnapshot(model, model.DEFAULTS, null);
  const keys = snapshot.sheets.Assumptions.slice(4).map(row => row[4]).filter(Boolean);
  const expected = ["investment", "investmentType", ...model.GROUPS.flatMap(group => group.fields.map(field => field[0]))];

  assert.deepEqual(keys, expected);
  assert.equal(new Set(keys).size, keys.length);
  for (const key of Object.keys(model.DEFAULTS)) assert.ok(keys.includes(key), `Missing Assumptions key: ${key}`);
});

test("investment summary lives on Investment rather than Overview", () => {
  const snapshot = sheets.buildSnapshot(model, model.DEFAULTS, null);
  const overviewLabels = snapshot.sheets.Overview.map(row => row[0]);
  const investmentLabels = snapshot.sheets.Investment.map(row => row[0]);
  for (const label of ["Investment", "Planned required capital", "Funding gap to plan", "Unallocated after planned funding"]) {
    assert.ok(!overviewLabels.includes(label));
    assert.ok(investmentLabels.includes(label));
  }
});

test("Overview production-cost KPI does not change with sale price", () => {
  const low = sheets.buildSnapshot(model, { ...model.DEFAULTS, investment:170000, driedLarvaePricePerKg:5 }, null);
  const high = sheets.buildSnapshot(model, { ...model.DEFAULTS, investment:170000, driedLarvaePricePerKg:20 }, null);
  const metric = snapshot => snapshot.sheets.Overview.find(row => row[0] === "Dried larvae production cost");

  assert.equal(metric(low)?.[1], metric(high)?.[1]);
  assert.equal(metric(low)?.[3], metric(high)?.[3]);
});

test("Overview includes Protein Meal and Insect Oil portfolio results", () => {
  const values = { ...model.DEFAULTS, proteinMealEnabled:1, proteinMealAllocationPercent:25, insectOilEnabled:1, insectOilAllocationPercent:20, proteinMealStartMonth:7, insectOilStartMonth:10 };
  const snapshot = sheets.buildSnapshot(model, values, null);
  const rows = snapshot.sheets.Overview;
  const proteinMeal = rows.find(row => row[0] === "Protein Meal");
  const insectOil = rows.find(row => row[0] === "Insect Oil");

  assert.equal(proteinMeal?.[1],"Included");
  assert.ok(proteinMeal?.[2] > 0);
  assert.match(proteinMeal?.[5],/starts month 7/);
  assert.equal(insectOil?.[1],"Included");
  assert.ok(insectOil?.[2] > 0);
  assert.match(insectOil?.[5],/starts month 10/);
});

test("Overview marks excluded Dried larvae and Frass products", () => {
  const snapshot = sheets.buildSnapshot(model,{ ...model.DEFAULTS,driedLarvaeEnabled:0,frassEnabled:0 },null);
  const dried = snapshot.sheets.Overview.find(row=>row[0]==="Dried larvae");
  const frass = snapshot.sheets.Overview.find(row=>row[0]==="Frass");

  assert.equal(dried?.[1],"Excluded");
  assert.equal(dried?.[2],0);
  assert.equal(frass?.[1],"Excluded");
  assert.equal(frass?.[2],0);
});

test("monthly recurring-cost display reconciles exactly to the model total", () => {
  const snapshot = sheets.buildSnapshot(model, model.DEFAULTS, null);
  const rows = snapshot.sheets["Workforce & Costs"];
  const start = rows.findIndex(row => row[0] === "Monthly recurring costs");
  const total = rows.findIndex((row, index) => index > start && row[0] === "Total monthly cost");
  const displayed = rows.slice(start + 2, total).reduce((sum, row) => sum + Number(row[1] || 0), 0);
  assert.equal(displayed, rows[total][1]);
  assert.ok(rows.some(row => row[0] === "Packaging and fulfilment"));
  assert.ok(rows.some(row => row[0] === "Payment / channel fees"));
  assert.ok(rows.some(row => row[0] === "Production payroll"));
});
