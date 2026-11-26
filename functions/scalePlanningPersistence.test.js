const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const model = require("../public/console/scale-planning.js");

test("backend persists every numeric Scale Planning assumption", () => {
  const source = fs.readFileSync(path.join(__dirname, "index.js"), "utf8");
  const declaration = source.match(/const SCALE_PLANNING_FIELDS = \[([\s\S]*?)\n\];/);
  assert.ok(declaration, "SCALE_PLANNING_FIELDS declaration should exist");
  const persistedFields = new Set([...declaration[1].matchAll(/"([^"]+)"/g)].map(match => match[1]));
  const numericAssumptions = Object.keys(model.DEFAULTS).filter(key => key !== "investmentType");
  assert.deepEqual(numericAssumptions.filter(key => !persistedFields.has(key)), []);
});

test("every Scale Planning assumption has exactly one editable control", () => {
  const formFields = model.GROUPS.flatMap(group => group.fields.map(field => field[0]));
  const standaloneFields = ["investment","investmentType"];
  const editableFields = [...standaloneFields,...formFields];

  assert.equal(new Set(editableFields).size,editableFields.length);
  assert.deepEqual(Object.keys(model.DEFAULTS).filter(key=>!editableFields.includes(key)),[]);
  assert.deepEqual(editableFields.filter(key=>!Object.prototype.hasOwnProperty.call(model.DEFAULTS,key)),[]);
});

test("save confirmation detects any missing or changed assumption", () => {
  const sent = { ...model.DEFAULTS,proteinMealEnabled:1,proteinMealAllocationPercent:25,insectOilEnabled:1,insectOilAllocationPercent:20,driedLarvaeEnabled:0,frassEnabled:0,retainedProfitGrowthPercent:42 };
  assert.deepEqual(model.assumptionPersistenceIssues(sent,{ ...sent }),[]);

  const missing = { ...sent };
  delete missing.proteinMealStartMonth;
  assert.deepEqual(model.assumptionPersistenceIssues(sent,missing),["proteinMealStartMonth"]);

  assert.deepEqual(model.assumptionPersistenceIssues(sent,{ ...sent,retainedProfitGrowthPercent:50 }),["retainedProfitGrowthPercent"]);
});
