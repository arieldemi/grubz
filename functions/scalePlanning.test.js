const test = require("node:test");
const assert = require("node:assert/strict");
const model = require("../public/console/scale-planning.js");

test("egg input drives dry and prepared feed requirements", () => {
  const result = model.scenario(model.DEFAULTS, 1);
  assert.equal(result.totalEggsPerBatchG, 50);
  assert.equal(result.batchDryFeedKg, 500);
  assert.equal(result.dryFeedKg, 4000);
  assert.equal(result.preparedFeedKg, 12000);
});

test("total eggs per batch is derived from breeding unit count", () => {
  const result = model.scenario(model.DEFAULTS, 2);
  assert.equal(result.totalEggsPerBatchG, 100);
  assert.equal(result.batchDryFeedKg, 1000);
  assert.equal(result.dryFeedKg, 8000);
});

test("biological rates drive wet and dried larvae output", () => {
  const result = model.scenario(model.DEFAULTS, 1);
  assert.equal(result.wetLarvaeKg, 972);
  assert.equal(result.driedLarvaeKg, 972 * 0.30 * 0.97 * 0.98);
});

test("enabled processed products allocate dried larvae without double counting", () => {
  const assumptions = {
    ...model.DEFAULTS,
    proteinMealEnabled:1,
    proteinMealAllocationPercent:40,
    proteinMealYieldPercent:65,
    insectOilEnabled:1,
    insectOilAllocationPercent:20,
    insectOilYieldPercent:25,
  };
  const result = model.scenario(assumptions,1);
  assert.ok(Math.abs(result.allocation.unprocessed-0.4)<1e-12);
  assert.equal(result.proteinMealInputKg,result.driedLarvaeCapacityKg*0.4);
  assert.equal(result.insectOilInputKg,result.driedLarvaeCapacityKg*0.2);
  assert.equal(result.proteinMealCapacityKg,result.proteinMealInputKg*0.65);
  assert.equal(result.insectOilCapacityKg,result.insectOilInputKg*0.25);
  assert.equal(result.unprocessedDriedLarvaeCapacityKg+result.proteinMealInputKg+result.insectOilInputKg,result.driedLarvaeCapacityKg);
  assert.equal(result.revenue,result.driedLarvaeRevenue+result.proteinMealRevenue+result.insectOilRevenue+result.frassRevenue);
});

test("processed-product allocations are normalized when requested shares exceed 100 percent", () => {
  const result = model.scenario({ ...model.DEFAULTS, proteinMealEnabled:1, proteinMealAllocationPercent:80, insectOilEnabled:1, insectOilAllocationPercent:70 },1);
  assert.equal(result.allocation.normalized,true);
  assert.ok(Math.abs(result.allocation.proteinMeal+result.allocation.insectOil-1)<1e-12);
  assert.ok(result.allocation.unprocessed<1e-12);
});

test("product start months gate Protein Meal and Insect Oil in the forecast", () => {
  const assumptions = { ...model.DEFAULTS, proteinMealEnabled:1, proteinMealAllocationPercent:30, proteinMealStartMonth:10, insectOilEnabled:1, insectOilAllocationPercent:20, insectOilStartMonth:15 };
  const scenario = model.scenario(assumptions,1);
  const forecast = model.financialGrowthForecast(scenario,assumptions,20);
  assert.equal(forecast[8].proteinMealSoldKg,0);
  assert.ok(forecast[9].proteinMealSoldKg>0);
  assert.equal(forecast[13].insectOilSoldKg,0);
  assert.ok(forecast[14].insectOilSoldKg>0);
  assert.ok(forecast[8].availableDriedLarvaeKg>forecast[9].availableDriedLarvaeKg);
});

test("Dried larvae and Frass can be excluded from sales independently", () => {
  const assumptions = { ...model.DEFAULTS, driedLarvaeEnabled:0, frassEnabled:0 };
  const scenario = model.scenario(assumptions,2);
  const forecast = model.investorPlanTimeline(scenario,assumptions).financialForecast.slice(0,12);

  assert.equal(scenario.driedLarvaeKg,0);
  assert.equal(scenario.driedLarvaeRevenue,0);
  assert.equal(scenario.frassSoldKg,0);
  assert.equal(scenario.frassRevenue,0);
  assert.ok(scenario.frassKg>0);
  assert.ok(forecast.every(month=>month.driedLarvaeSoldKg===0&&month.frassSoldKg===0));
  assert.ok(forecast.every(month=>month.retailRevenue===0&&month.frassRevenue===0));
});

test("prepared feed drives frass volume, sales, and handling cost", () => {
  const result = model.scenario(model.DEFAULTS, 1);
  assert.equal(result.frassKg, 1800);
  assert.equal(result.frassSoldKg, 1764);
  assert.equal(result.frassRevenue, 4410);
  assert.equal(result.frassHandlingCost, 144);
  assert.equal(result.revenue, result.driedLarvaeRevenue + result.frassRevenue);
});

test("scale plan uses primary-product costing for larvae and direct by-product costing for frass", () => {
  const result = model.scenario(model.DEFAULTS, 1);
  assert.ok(result.driedLarvaeProductionCostPerKg > 0);
  assert.equal(result.grossDriedLarvaeProductionCostPerKg, result.driedLarvaeProductionCostBeforeByproductCredit / result.driedLarvaeCapacityKg);
  assert.ok(result.frassProductionCostPerKg > 0);
  assert.equal(result.driedLarvaeCostAllocationPercent, 1);
  assert.equal(result.frassCostAllocationPercent, 0);
  assert.equal(result.frassProductionCost, result.frassHandlingCost);
  assert.equal(result.frassProductionCostPerKg, model.DEFAULTS.frassHandlingCostPerKg);
  assert.equal(result.frassByproductCredit, result.frassProductionValue - result.frassProductionCost);
  assert.equal(result.driedLarvaeProductionCost, result.driedLarvaeProductionCostBeforeByproductCredit - result.frassByproductCredit);
  assert.ok(Math.abs(result.driedLarvaeProductionCostPerKg * result.driedLarvaeCapacityKg - result.driedLarvaeProductionCost) < 1e-9);
  assert.ok(Math.abs(result.frassProductionCostPerKg * result.frassKg - result.frassProductionCost) < 1e-9);
});

test("cash and fully loaded dried-larvae costs remain separate", () => {
  const result = model.scenario(model.DEFAULTS, 1);
  const expectedCashCost = result.feedCost + result.payroll + result.containerOpex
    + result.feedingRoomOpex + result.waterCost + result.electricityCost;
  assert.equal(result.cashDriedLarvaeProductionCost, expectedCashCost);
  assert.equal(result.cashDriedLarvaeProductionCostPerKg, expectedCashCost / result.driedLarvaeCapacityKg);
  assert.ok(result.grossDriedLarvaeProductionCostPerKg > result.cashDriedLarvaeProductionCostPerKg);
});

test("all stated production FTE are included in payroll and runway", () => {
  const assumptions = { ...model.DEFAULTS, minimumProductionFte: 2, minimumOperatorsPerShift:1, productionDaysPerMonth:20, shiftHours:8, absenceCoveragePercent:0, monthlyCostPerAddedFte: 1800, operatingRunwayMonths: 3 };
  const result = model.scenario(assumptions, 1);
  assert.equal(result.fte, 2);
  assert.equal(result.payroll, 3600);
  assert.equal(result.payrollReserve, 10800);
});

test("owner salary is separate from production payroll and funded in the runway", () => {
  const assumptions = { ...model.DEFAULTS, ownerSalaryMonthly: 2500, operatingRunwayMonths: 4 };
  const base = model.scenario({ ...assumptions, ownerSalaryMonthly: 0 }, 1);
  const result = model.scenario(assumptions, 1);
  assert.equal(result.ownerSalary, 2500);
  assert.equal(result.ownerSalaryReserve, 10000);
  assert.equal(result.payroll, base.payroll);
  assert.equal(result.monthlyCosts, base.monthlyCosts + 2500);
  assert.equal(result.ebitda, base.ebitda - 2500);
  assert.equal(result.subtotal, base.subtotal + 10000);
});

test("administrative overhead is the sum of its explicit assumptions", () => {
  const assumptions = {
    ...model.DEFAULTS,
    accountingBookkeepingMonthly: 10,
    legalProfessionalFeesMonthly: 20,
    softwareSubscriptionsMonthly: 30,
    telephoneInternetMonthly: 40,
    bankingAdminFeesMonthly: 50,
    officeSuppliesMonthly: 60,
    otherAdministrationMonthly: 70,
    operatingRunwayMonths: 3,
  };
  const result = model.scenario(assumptions, 1);
  assert.equal(result.overhead, 280);
  assert.equal(result.overheadReserve, 840);
});

test("dryer quantity is sized from availability-adjusted consecutive-month capacity", () => {
  const result = model.scenario({ ...model.DEFAULTS, dryerHoursMonth:100, dryerCleaningMaintenanceHoursMonth:10, dryerAvailabilityPercent:90, consecutiveMonthThroughputPercent:95 }, 2);
  assert.equal(result.dryerMonthlyCapacityKg, 100 * 90 * 0.90 * 0.95);
  assert.equal(result.dryers, Math.ceil(result.wetLarvaeKg / result.dryerMonthlyCapacityKg));
});

test("feeding rooms preserve operating headroom instead of running at nameplate", () => {
  const result = model.scenario({ ...model.DEFAULTS, feedingRoomPreparedFeedCapacityKgMonth:15000, feedingRoomTargetUtilization:85, consecutiveMonthThroughputPercent:95 }, 2);
  assert.equal(result.feedingRooms, Math.ceil(result.preparedFeedKg / (15000 * 0.85 * 0.95)));
});

test("shift coverage includes absence relief", () => {
  const result = model.scenario({ ...model.DEFAULTS, minimumOperatorsPerShift:2, productionShiftsPerDay:1, productionDaysPerMonth:22, shiftHours:8, absenceCoveragePercent:10, productiveHoursPerFte:140 }, 1);
  assert.equal(result.shiftCoverageFte, 3);
  assert.ok(result.fte >= result.shiftCoverageFte);
});

test("production cost per kg excludes marketing and sales-channel expenses", () => {
  const base = model.scenario({ ...model.DEFAULTS, marketingMonthlyBudget: 0, marketingRevenuePercent: 0 }, 1);
  const marketed = model.scenario({ ...model.DEFAULTS, marketingMonthlyBudget: 900, marketingRevenuePercent: 12, retailChannelFeePercent: 9, retailPackagingCostPerKg: 2 }, 1);
  assert.equal(marketed.driedLarvaeProductionCostPerKg, base.driedLarvaeProductionCostPerKg);
  assert.equal(marketed.frassProductionCostPerKg, base.frassProductionCostPerKg);
});

test("production-cost reporting is independent of dried-larvae sale price", () => {
  const lowPrice = model.productionCostScenario({ ...model.DEFAULTS, investment:170000, driedLarvaePricePerKg:5 });
  const highPrice = model.productionCostScenario({ ...model.DEFAULTS, investment:170000, driedLarvaePricePerKg:20 });

  assert.equal(lowPrice.containers, highPrice.containers);
  assert.equal(lowPrice.grossDriedLarvaeProductionCostPerKg, highPrice.grossDriedLarvaeProductionCostPerKg);
});

test("raising sale price increases profit without changing production configuration", () => {
  const lowPrice = model.scenario({ ...model.DEFAULTS, driedLarvaePricePerKg:4.94 },1);
  const highPrice = model.scenario({ ...model.DEFAULTS, driedLarvaePricePerKg:6 },1);

  assert.equal(lowPrice.containers, highPrice.containers);
  assert.equal(lowPrice.totalFunding, highPrice.totalFunding);
  assert.ok(highPrice.netProfit > lowPrice.netProfit);
  assert.ok(highPrice.receivablesReserve > lowPrice.receivablesReserve);
});

test("excess frass credit is shown separately instead of creating a negative larvae cost", () => {
  const result = model.scenario({ ...model.DEFAULTS, frassSalePricePerKg: 10 }, 1);
  assert.equal(result.driedLarvaeProductionCost, 0);
  assert.equal(result.driedLarvaeProductionCostPerKg, 0);
  assert.ok(result.excessFrassByproductContribution > 0);
  assert.ok(result.excessFrassContributionPerDriedKg > 0);
});

test("affordability never exceeds the available investment", () => {
  const result = model.calculate({ ...model.DEFAULTS, investment: 200000 });
  assert.ok((result.affordable.fundingRequired||0) <= result.budget);
  assert.ok(result.next.fundingRequired > result.budget);
  assert.equal(result.unallocated, result.budget - (result.affordable.fundingRequired||0));
});

test("planned scale remains explicit when current investment funds fewer setups", () => {
  const result = model.calculate({ ...model.DEFAULTS, investment:200000, plannedProductionSetups:2 });
  assert.equal(result.planned.containers,2);
  assert.ok(result.affordable.containers < result.planned.containers);
  assert.equal(result.fundingGapToPlan,Math.max(0,Math.ceil(result.planned.fundingRequired)-result.budget));
});

test("a lower planned setup count can be simulated without reducing available investment", () => {
  const higher = model.calculate({ ...model.DEFAULTS, investment: 1000000, plannedProductionSetups: 4 });
  const lower = model.calculate({ ...model.DEFAULTS, investment: 1000000, plannedProductionSetups: 1 });
  assert.equal(higher.planned.containers, 4);
  assert.equal(lower.planned.containers, 1);
  assert.equal(lower.budget, higher.budget);
  assert.ok(lower.planned.fundingRequired < higher.planned.fundingRequired);
});

test("investment ladder includes 1 through 10 and 20 through 100", () => {
  const result=model.calculate(model.DEFAULTS);
  assert.deepEqual(result.ladder.map(item=>item.containers),model.INVESTMENT_LADDER_STEPS);
  assert.deepEqual(result.ladder.map(item=>item.containers),[1,2,3,4,5,6,7,8,9,10,20,30,40,50,60,70,80,90,100]);
});

test("selecting a ladder step produces the matching available investment", () => {
  const investment=model.investmentForLadderStep({ ...model.DEFAULTS,investment:999999 },20);
  const selected=model.calculate({ ...model.DEFAULTS,investment,plannedProductionSetups:20 });
  assert.equal(selected.budget,investment);
  assert.equal(investment,Math.ceil(selected.planned.fundingRequired));
});

test("retained-profit growth accumulates monthly contributions and funds later scale", () => {
  const assumptions={ ...model.DEFAULTS,plannedProductionSetups:2,retainedProfitGrowthEnabled:1,retainedProfitGrowthPercent:40,retainedProfitDeploymentMonth:36 };
  const plan=model.retainedProfitGrowthPlan(assumptions);
  const forecast=model.investorPlanTimeline(model.calculate(assumptions).planned,assumptions).financialForecast;
  const expectedContributions=forecast.map(item=>Math.max(0,item.netProfit)*0.4);
  assert.equal(plan.deploymentMonth,36);
  assert.deepEqual(plan.monthlyContributions,expectedContributions);
  assert.equal(plan.accumulatedAtDeployment,expectedContributions.slice(0,36).reduce((sum,value)=>sum+value,0));
  assert.equal(plan.averageMonthlyContribution,plan.accumulatedAtDeployment/36);
  assert.equal(plan.timeline[0].monthlyContribution,Math.max(0,forecast[0].netProfit)*0.4);
  assert.ok(plan.expandedUnits>=plan.baseUnits);
  assert.equal(plan.balanceAfterDeployment,plan.accumulatedAtDeployment-plan.expansionFundingUsed);
  assert.equal(plan.timeline.length,60);
});

test("enabled retained-profit growth expands the master five-year forecast", () => {
  const assumptions={ ...model.DEFAULTS,plannedProductionSetups:1,retainedProfitGrowthEnabled:1,retainedProfitGrowthPercent:100,retainedProfitDeploymentMonth:36,driedLarvaePricePerKg:20,frassSalePricePerKg:5 };
  const timeline=model.integratedScalePlanTimeline(assumptions);

  assert.ok(timeline.growthPlan.expandedUnits>timeline.growthPlan.baseUnits);
  assert.equal(timeline.financialForecast[35].productionUnits,timeline.growthPlan.baseUnits);
  assert.equal(timeline.financialForecast[36].productionUnits,timeline.growthPlan.expandedUnits);
  assert.ok(timeline.financialForecast[36].revenue>timeline.financialForecast[35].revenue);
  assert.match(timeline.financialForecast[36].phase,/Self-funded expansion/);
  assert.ok(timeline.financialForecast.some(month=>month.growthReserve>0));
  assert.ok(timeline.financialForecast.every(month=>month.retainedCash===month.retainedCashBeforeGrowthReserve-month.growthReserve));
});

test("disabled retained-profit growth leaves the master forecast at its original scale", () => {
  const assumptions={ ...model.DEFAULTS,plannedProductionSetups:1,retainedProfitGrowthEnabled:0,retainedProfitGrowthPercent:100,retainedProfitDeploymentMonth:12,driedLarvaePricePerKg:20 };
  const timeline=model.integratedScalePlanTimeline(assumptions);

  assert.equal(timeline.growthPlan.addedUnits,0);
  assert.ok(timeline.financialForecast.every(month=>!month.growthPhase));
});

test("a newer browser selection is not reset by a stale asynchronous load", () => {
  assert.equal(model.shouldKeepLocalAssumptions({ clientUpdatedAt: 200 }, { clientUpdatedAt: 100 }), true);
  assert.equal(model.shouldKeepLocalAssumptions({ clientUpdatedAt: 100 }, { clientUpdatedAt: 200 }), false);
  assert.equal(model.shouldKeepLocalAssumptions({ clientUpdatedAt: 100 }, { clientUpdatedAt: 200 }, true), true);
});

test("available investment is normalized to whole euros", () => {
  const result = model.calculate({ ...model.DEFAULTS, investment: 248305.13312 });
  assert.equal(result.budget, 248305);
});

test("funding a scenario at its next whole euro removes the sub-euro shortfall", () => {
  const initial = model.calculate({ ...model.DEFAULTS, investment: 200000 });
  const fundedInvestment = Math.ceil(initial.next.fundingRequired);
  const funded = model.calculate({ ...model.DEFAULTS, investment: fundedInvestment });
  assert.ok(funded.affordable.containers >= initial.next.containers);
  assert.equal(Math.max(0, Math.ceil(initial.next.fundingRequired) - funded.budget), 0);
});

test("bottleneck analysis identifies the most utilized production resource", () => {
  const assumptions = {
    ...model.DEFAULTS,
    feedingRoomPreparedFeedCapacityKgMonth: 40000,
  };
  const target=model.scenario(assumptions,6);
  const investment=Math.ceil(model.cashTimelineForOperation(assumptions,target).requiredCapital);
  const result = model.calculate({ ...assumptions,investment });
  const analysis = model.analyzeBottlenecks(result);
  assert.equal(analysis.primary.name, "Feed-handling workforce");
  assert.equal(analysis.primary.utilization, 96);
  assert.equal(analysis.primary.headroom, 3000);
  assert.match(analysis.primary.resolutions[0], /Add one production FTE/);
  assert.match(analysis.primary.resolutions[1], /170 kg\/staff-hour/);
  assert.deepEqual(analysis.primary.action, {
    key: "minimumProductionFte",
    value: 6,
    label: "Add 1 production FTE",
  });
});

test("bottleneck analysis identifies funding when no setup is affordable", () => {
  const result = model.calculate({ ...model.DEFAULTS, investment: 1 });
  const analysis = model.analyzeBottlenecks(result);
  assert.equal(analysis.primary.name, "Available investment");
  assert.ok(result.gapToNext > 0);
  assert.equal(analysis.primary.action.key, "investment");
  assert.equal(analysis.primary.action.value, Math.ceil(result.next.fundingRequired));
  assert.ok(Array.isArray(analysis.expansion.resolutions));
  assert.equal(analysis.expansion.action.key, "investment");
});

test("selected investment structure changes investor payments and retained cash", () => {
  const scenario = model.scenario({ ...model.DEFAULTS, batchesPerMonth: 12 }, 1);
  const equity = model.investorPlanTimeline(scenario, { ...model.DEFAULTS, investmentType: "equity" });
  const loan = model.investorPlanTimeline(scenario, { ...model.DEFAULTS, investmentType: "loan" });
  const revenueShare = model.investorPlanTimeline(scenario, { ...model.DEFAULTS, investmentType: "revenueShare" });
  assert.notEqual(equity.financialForecast[0].investorPayment, loan.financialForecast[0].investorPayment);
  assert.notEqual(loan.financialForecast[0].investorPayment, revenueShare.financialForecast[0].investorPayment);
  for (const plan of [equity, loan, revenueShare]) {
    const month = plan.financialForecast[0];
    assert.equal(month.retainedCash, month.netProfit + month.depreciation - month.investorPayment);
  }
});

test("term-loan terms drive forecast interest and after-financing profit", () => {
  const scenario = model.scenario({ ...model.DEFAULTS, debtFundingPercent: 0 }, 1);
  const equity = model.investorPlanTimeline(scenario, { ...model.DEFAULTS, investmentType: "equity" });
  const loan = model.investorPlanTimeline(scenario, { ...model.DEFAULTS, investmentType: "loan", investmentLoanInterestRate: 8 });
  assert.equal(equity.financialForecast[0].financingInterest, 0);
  assert.ok(loan.financialForecast[0].financingInterest > 0);
  assert.ok(loan.financialForecast[0].netProfit < equity.financialForecast[0].netProfit);
});

test("marketing expenses reduce EBITDA and are funded in the operating runway", () => {
  const base = model.scenario({ ...model.DEFAULTS, marketingMonthlyBudget: 0, marketingRevenuePercent: 0 }, 1);
  const marketed = model.scenario({ ...model.DEFAULTS, marketingMonthlyBudget: 500, marketingRevenuePercent: 10 }, 1);
  assert.equal(marketed.marketingFixedCost, 500);
  assert.equal(marketed.marketingVariableCost, marketed.revenue * 0.10);
  assert.equal(marketed.marketingCost, 500 + marketed.revenue * 0.10);
  assert.equal(marketed.ebitda, base.ebitda - marketed.marketingCost);
  assert.equal(marketed.marketingReserve, 500 * model.DEFAULTS.operatingRunwayMonths);
});

test("marketing expenses flow through the 5-year sales forecast", () => {
  const assumptions = { ...model.DEFAULTS, marketingMonthlyBudget: 500, marketingRevenuePercent: 10 };
  const scenario = model.scenario(assumptions, 1);
  const setupMonths=Math.ceil(scenario.criticalPathWeeks/(52/12));
  const withMarketing = model.investorPlanTimeline(scenario, { ...assumptions, investmentType: "equity" }).financialForecast[setupMonths];
  const withoutMarketingAssumptions = { ...assumptions, marketingMonthlyBudget: 0, marketingRevenuePercent: 0 };
  const withoutMarketingScenario = model.scenario(withoutMarketingAssumptions, 1);
  const withoutMarketing = model.investorPlanTimeline(withoutMarketingScenario, { ...withoutMarketingAssumptions, investmentType: "equity" }).financialForecast[setupMonths];
  assert.equal(withMarketing.revenue, withoutMarketing.revenue);
  assert.ok(Math.abs((withMarketing.expenses - withoutMarketing.expenses) - (500 + withMarketing.revenue * 0.10)) < 1e-9);
});

test("sales forecast uses the selected ramp duration while keeping a 5-year default horizon", () => {
  const assumptions = { ...model.DEFAULTS, operationalRampMonths: 24 };
  const scenario = model.scenario(assumptions, 1);
  const forecast = model.financialGrowthForecast(scenario, assumptions);
  const setupMonths=Math.ceil(scenario.criticalPathWeeks/(52/12));
  assert.equal(forecast.length, 60);
  assert.ok(forecast.slice(0,setupMonths).every(item=>item.phase!=="Ramp-up"&&item.revenue===0&&item.operationalRamp===0));
  assert.equal(forecast[setupMonths].operationalRamp,1/24);
  assert.equal(forecast[23].operationalRamp,(24-setupMonths)/24);
  assert.ok(forecast[setupMonths].driedLarvaeDemandKg < forecast[23].driedLarvaeDemandKg);
  assert.ok(forecast[setupMonths].revenue < forecast[23].revenue);
});

test("scenario cases expose monthly revenue, EBITDA, operating cash and required capital", () => {
  const cases = model.recommendedScenarioCases(model.DEFAULTS);
  const downside = model.scenarioCaseAnalysis(model.DEFAULTS,cases.conservative);
  const base = model.scenarioCaseAnalysis(model.DEFAULTS,{});
  const upside = model.scenarioCaseAnalysis(model.DEFAULTS,cases.upside);

  for (const item of [downside,base,upside]) {
    assert.equal(item.schedule.length,60);
    assert.ok(item.schedule.every(month => Number.isFinite(month.revenue) && Number.isFinite(month.collections) && Number.isFinite(month.netCashFlow)));
    assert.ok(item.requiredCapital >= 0);
    assert.ok(item.cashLowPoint <= 0);
    assert.ok(item.setupMonths >= 1);
    assert.ok(item.schedule.slice(0,item.setupMonths).every(month => month.revenue === 0 && month.collections === 0));
    assert.equal(item.schedule[item.setupMonths].phase,"Ramp-up");
    assert.equal(item.schedule[item.setupMonths].collections,0);
    assert.equal(item.schedule[item.setupMonths+item.collectionLagMonths].collections,item.schedule[item.setupMonths].revenue);
    assert.ok(Math.abs(item.schedule.reduce((sum,month)=>sum+month.capex,0)-item.physicalSetupCost)<1e-9);
    assert.ok(item.schedule.slice(item.setupMonths).every(month => month.capex === 0));
    assert.ok(Math.abs(item.requiredCapital-(item.peakCashNeed+item.contingencyReserve+item.minimumCashBuffer))<1e-9);
  }
  assert.ok(downside.steadyRevenue < base.steadyRevenue);
  assert.ok(upside.steadyRevenue > base.steadyRevenue);
  assert.ok(downside.requiredCapital > upside.requiredCapital);
});
