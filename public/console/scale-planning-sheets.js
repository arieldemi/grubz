(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.GrubzScalePlanningSheets = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const section = (title) => [[title]];
  const table = (headers, rows) => [headers, ...rows];
  const metricRows = items => items.map(([metric,value,unit="",note=""]) => [metric,value,unit,note]);
  const gap = () => [[]];
  const yesNo = value => value ? "Yes" : "No";

  function buildSnapshot(model, raw = {}, retailActuals = null) {
    const values = { ...model.DEFAULTS, ...raw };
    values.investment = Math.round(Math.max(0, Number(values.investment) || 0));
    const result = model.calculate(values);
    const scenario = result.planned;
    const costScenario = model.productionCostScenario(values);
    const bottlenecks = model.analyzeBottlenecks({ ...result, affordable:scenario });
    const investor = model.integratedScalePlanTimeline(values);
    const profitGrowth = investor.growthPlan;
    const forecast = investor.financialForecast || [];
    const cash = scenario.cashAnalysis || model.scenarioCaseAnalysis(values,{});
    const generatedAt = new Date().toISOString();

    const overview = [
      ["GRUBZ Scale Planning · Overview"], ["Last automatic sync",generatedAt], ...gap(),
      ...section("Headline economics"), ...table(["Metric","Value","Unit","Context"], metricRows([
        ["Planned production setups",scenario.containers,"setups"],["Affordable production setups",result.affordable.containers,"setups"],
        ["Dried larvae production cost",costScenario.grossDriedLarvaeProductionCostPerKg,"EUR / kg",`Production configuration · ${costScenario.containers} setup${costScenario.containers === 1 ? "" : "s"}`],
        ["Frass production cost",scenario.frassProductionCostPerKg,"EUR / kg"],
        ["Total revenue",scenario.revenue,"EUR / month"], ["Estimated EBITDA",scenario.ebitda,"EUR / month"],
        ["Monthly net profit",scenario.netProfit,"EUR / month"], ["Annual net ROI",scenario.annualNetRoi,"%"],
      ])), ...gap(), ...section("Product portfolio"), ...table(["Product","Status","Sold output","Unit","Revenue / month","Allocation / launch"],[
        ["Dried larvae",Number(values.driedLarvaeEnabled)>0?"Included":"Excluded",Number(values.driedLarvaeEnabled)>0?scenario.driedLarvaeKg:0,"kg / month",Number(values.driedLarvaeEnabled)>0?scenario.driedLarvaeRevenue:0,Number(values.driedLarvaeEnabled)>0?`${scenario.allocation.unprocessed*100}% of dried output`:"Enable in Product assumptions"],
        ["Protein Meal",Number(values.proteinMealEnabled)>0?"Included":"Excluded",Number(values.proteinMealEnabled)>0?scenario.proteinMealSoldKg:0,"kg / month",Number(values.proteinMealEnabled)>0?scenario.proteinMealRevenue:0,Number(values.proteinMealEnabled)>0?`${scenario.allocation.proteinMeal*100}% · starts month ${values.proteinMealStartMonth}`:"Enable in Product assumptions"],
        ["Insect Oil",Number(values.insectOilEnabled)>0?"Included":"Excluded",Number(values.insectOilEnabled)>0?scenario.insectOilSoldKg:0,"kg / month",Number(values.insectOilEnabled)>0?scenario.insectOilRevenue:0,Number(values.insectOilEnabled)>0?`${scenario.allocation.insectOil*100}% · starts month ${values.insectOilStartMonth}`:"Enable in Product assumptions"],
        ["Frass",Number(values.frassEnabled)>0?"Included":"Excluded",Number(values.frassEnabled)>0?scenario.frassSoldKg:0,"kg / month",Number(values.frassEnabled)>0?scenario.frassRevenue:0,Number(values.frassEnabled)>0?"By-product":"Physical by-product remains; sales excluded"],
      ]), ...gap(), ...section("Planned configuration"), ...table(["Metric","Value","Unit"], metricRows([
        ["Breeder units",scenario.containers,"units"], ["Feeding / grow-out rooms",scenario.feedingRooms,"rooms"],
        ["Larvae trays",scenario.traysRequired,"trays"], ["Rack bays",scenario.racksRequired,"racks"],
        ["Sifters",scenario.sifters,"units"], ["Dryers",scenario.dryers,"units"], ["Production FTE",scenario.fte,"FTE"],
        ["Wet-larvae capacity",scenario.wetLarvaeKg,"kg / month"], ["Dried larvae sold",scenario.driedLarvaeKg,"kg / month"],
        ["Frass produced",scenario.frassKg,"kg / month"], ["Facility area",scenario.facilityAreaM2,"m²"],
      ])), ...gap(), ...section("Primary constraint"),
      ["Constraint",bottlenecks.primary.name],["Utilization",bottlenecks.primary.utilization,"%"],["Headroom",bottlenecks.primary.headroom,bottlenecks.primary.headroomLabel || ""],["Detail",bottlenecks.primary.why || bottlenecks.primary.detail],["First resolution",bottlenecks.primary.resolutions?.[0] || ""],
      ...gap(), ...section("Monthly operating economics"), ...table(["Monthly metric","EUR / month"],[["Revenue",scenario.revenue],["EBITDA",scenario.ebitda],["Net profit",scenario.netProfit]]),
    ];

    const assumptions = [["GRUBZ Scale Planning · Assumptions"],["Last automatic sync",generatedAt],[],["Group","Driver","Value","Unit","Model key"]];
    const fieldGroup = new Map();
    for (const group of model.GROUPS) for (const [key,label,unit] of group.fields) fieldGroup.set(key,[group.title,label,unit]);
    assumptions.push(["Investment","Available investment",values.investment,"EUR","investment"],["Investment","Investment structure",values.investmentType,"","investmentType"]);
    for (const group of model.GROUPS) for (const [key,label,unit] of group.fields) assumptions.push([group.title,label,values[key],unit,key]);

    const investmentRows = [
      ["Breeding, sifting and drying equipment",`${scenario.containers} breeders · ${scenario.sifters} sifters · ${scenario.dryers} dryers`,scenario.coreEquipmentCapex-scenario.feedingSystemCapex],
      ["Feeding system","Room climate + feed preparation",scenario.feedingSystemCapex],
      ["Production support","Trays, racks, bins, tools and spares",scenario.productionSupportCapex],
      ["Facility fit-out",`${scenario.facilityAreaM2} m²`,scenario.fitOutCapex], ["Compliance","Permits, HACCP and validation",scenario.complianceCapex],
      ["Pre-opening operating cash",`${cash.setupMonths} setup and commissioning months`,cash.setupOperatingCash],
      ["Initial inventory",`${scenario.inventoryMonths} months`,cash.initialInventory],
      ["Ramp losses and collection timing",`${values.receivableDays} customer payment days`,cash.rampAndReceivablesExposure],
      ["Peak cash need","Lowest closing-cash balance",cash.peakCashNeed],
      ["Contingency",`${values.contingency}% of physical setup`,cash.contingencyReserve],
      ["Minimum cash buffer","Editable assumption",cash.minimumCashBuffer],
      ["Required capital","Cash low point plus reserves",cash.requiredCapital],
    ];
    const investment = [["GRUBZ Scale Planning · Investment plan"],["Last automatic sync",generatedAt],[],
      ...section("Investment summary"),...table(["Metric","Value","Unit"],metricRows([["Investment",result.budget,"EUR"],["Planned production setups",scenario.containers,"setups"],["Affordable production setups",result.affordable.containers,"setups"],["Planned required capital",scenario.fundingRequired,"EUR"],["Funding gap to plan",result.fundingGapToPlan,"EUR"],["Unallocated after planned funding",result.plannedUnallocated,"EUR"]])),...gap(),
      ...section("Selected investment structure"),["Structure",investor.label],["Summary",investor.summary],
      ...table(["Term","Value"],investor.terms || []),...gap(),...section("Funding requirement"),...table(["Component","Basis","EUR"],investmentRows),...gap(),
      ...section("Production setup scenarios"),...table(["Breeder units","Dryers","FTE","Dried larvae kg / month","Frass kg / month","EBITDA / month","Funding required","Affordable"],result.ladder.map(item=>[item.containers,item.dryers,item.fte,item.driedLarvaeCapacityKg,item.frassKg,item.ebitda,item.fundingRequired,yesNo(item.fundingRequired<=result.budget)])),...gap(),
      ...section("Investor return"),...table(["Metric","Value"],[["Principal",investor.principal],["Ramp payment / month",investor.monthlyRamp],["Steady payment / month",investor.monthlySteady],["Target return",investor.targetReturn],["Contractual months",investor.contractualMonths],["Payback months",investor.paybackMonths]]),...gap(),
      ...section("Growth funded by retained profits"),...table(["Metric","Value","Unit"],metricRows([["Enabled",profitGrowth.enabled?1:0,"1=yes"],["Monthly net profit reserved",profitGrowth.growthPercent,"%"],["Average monthly reserve through deployment",profitGrowth.averageMonthlyContribution,"EUR / month"],["Deployment month",profitGrowth.deploymentMonth,"month"],["Accumulated at deployment",profitGrowth.accumulatedAtDeployment,"EUR"],["Starting breeding units",profitGrowth.baseUnits,"units"],["Breeding units after deployment",profitGrowth.expandedUnits,"units"],["Expansion funding deployed",profitGrowth.expansionFundingUsed,"EUR"],["Growth fund remaining",profitGrowth.balanceAfterDeployment,"EUR"]])),...gap(),...table(["Month","Forecast net profit","Profit reserved","Accumulated growth fund"],profitGrowth.timeline.map(item=>[item.month,item.monthlyNetProfit,item.monthlyContribution,item.contributed])),
    ];

    const sales = [["GRUBZ Scale Planning · Sales plan"],["Last automatic sync",generatedAt],[],
      ...section("5-year financial growth forecast"),...table(["Month","Phase","Dried demand kg","Frass demand kg","Unprocessed dried sold kg","Protein Meal sold kg","Insect Oil sold kg","Frass sold kg","Unprocessed revenue","Protein Meal revenue","Insect Oil revenue","Frass revenue","Revenue","Expenses","EBITDA","Net profit","Investor payment","Growth reserve","Retained cash"],forecast.slice(0,model.PLAN_HORIZON_MONTHS).map(item=>[item.month,item.phase,item.driedLarvaeDemandKg,item.frassDemandKg,item.driedLarvaeSoldKg,item.proteinMealSoldKg,item.insectOilSoldKg,item.frassSoldKg,item.retailRevenue,item.proteinMealRevenue,item.insectOilRevenue,item.frassRevenue,item.revenue,item.expenses,item.ebitda,item.netProfit,item.investorPayment,item.growthReserve||0,item.retainedCash])),
      ...gap(),...section("Commercial requirements"),...table(["Metric","Value","Unit"],metricRows([
        ["Dried larvae included",values.driedLarvaeEnabled,"1=yes"],["Dried-larvae starting demand",values.driedLarvaeStartingMonthlyDemandKg,"kg / month"],["Frass included",values.frassEnabled,"1=yes"],["Frass starting demand",values.frassStartingMonthlyDemandKg,"kg / month"],
        ["Demand growth",values.retailMonthlyGrowthPercent,"% / month"],["Dried-larvae sale price",values.driedLarvaePricePerKg,"EUR / kg"],["Frass sale price",values.frassSalePricePerKg,"EUR / kg"],
        ["Protein Meal included",values.proteinMealEnabled,"1=yes"],["Protein Meal allocation",scenario.allocation.proteinMeal*100,"% dried larvae"],["Protein Meal start",values.proteinMealStartMonth,"month"],["Protein Meal capacity",scenario.proteinMealCapacityKg,"kg / month"],
        ["Insect Oil included",values.insectOilEnabled,"1=yes"],["Insect Oil allocation",scenario.allocation.insectOil*100,"% dried larvae"],["Insect Oil start",values.insectOilStartMonth,"month"],["Insect Oil capacity",scenario.insectOilCapacityKg,"kg / month"],
        ["Unprocessed dried-larvae capacity",scenario.unprocessedDriedLarvaeCapacityKg,"kg / month"],["Total dried-larvae capacity",scenario.driedLarvaeCapacityKg,"kg / month"],["Frass capacity",scenario.frassKg,"kg / month"],
      ])),
    ];
    if (retailActuals?.catalogProducts?.length) {
      sales.push(...gap(),...section("Live GRUBZ product catalogue"),["Product","Type","Dried larvae kg","Frass kg","Live price EUR","Price / kg contents"]);
      for (const product of retailActuals.catalogProducts) {
        const components=model.productComponents(product); const kg=(components.driedLarvaeGrams+components.frassGrams)/1000; const price=Number(product.price||0);
        sales.push([String(product.name||product.id||"Product"),components.driedLarvaeGrams&&components.frassGrams?"Bundle":components.frassGrams?"Frass":"Dried larvae",components.driedLarvaeGrams/1000,components.frassGrams/1000,price,kg?price/kg:0]);
      }
    }
    if (retailActuals?.months?.length) sales.push(...gap(),...section("Historical sales · July to November"),...table(["Month","Orders","Weight kg","Revenue EUR"],retailActuals.months.map(item=>[item.label,item.orders,item.weightKg,Number(item.revenueCents||0)/100])));

    const capacity = [["GRUBZ Scale Planning · Production capacity"],["Last automatic sync",generatedAt],[],
      ...section("Capacity outputs"),...table(["Metric","Value","Unit"],metricRows([
        ["Egg capacity per breeder",values.eggsPerBatchG,"g / batch"],["Total eggs per batch",scenario.totalEggsPerBatchG,"g"],["Dry feedstock per batch",scenario.batchDryFeedKg,"kg"],
        ["Prepared feed",scenario.preparedFeedKg,"kg / month"],["Wet larvae",scenario.wetLarvaeKg,"kg / month"],["Dried larvae capacity",scenario.driedLarvaeCapacityKg,"kg / month"],
        ["Dried larvae sold",scenario.driedLarvaeKg,"kg / month"],["Frass produced",scenario.frassKg,"kg / month"],["Frass sold",scenario.frassSoldKg,"kg / month"],
        ["Post-harvest yield",scenario.postHarvestYield*100,"%"],["Consecutive-month throughput factor",scenario.consecutiveMonthFactor*100,"%"],
        ["Dryers required",scenario.dryers,"units"],["Dryer nameplate capacity",scenario.dryers*scenario.dryerNameplateMonthlyCapacityKg,"wet kg / month"],
        ["Dryer effective capacity",scenario.dryers*scenario.dryerMonthlyCapacityKg+scenario.backupDryingCapacityKg,"wet kg / month"],["Dryer operating hours",scenario.dryerOperatingHours,"equipment-hours / month"],
        ["Feeding rooms required",scenario.feedingRooms,"rooms"],["Feeding-room effective capacity",scenario.feedingRooms*scenario.feedingRoomEffectiveCapacityKg,"prepared kg / month"],
        ["Sifters required",scenario.sifters,"units"],["Sifter planned capacity",scenario.sifters*scenario.sifterPlannedCapacityKg,"kg / month"],
      ])),...gap(),...section("Bottleneck analysis"),...table(["Priority","Resource","Utilization %","Headroom","Unit","Detail","First resolution"],(bottlenecks.resources||[]).map((item,index)=>[index+1,item.name,item.utilization,item.headroom,item.headroomLabel,item.why||item.detail,item.resolutions?.[0]||""])),
      ...gap(),...section("Capacity calculation"),...table(["Calculation","Result","Unit"],[["Total eggs per batch",scenario.totalEggsPerBatchG,"g"],["Dry feedstock per batch",scenario.batchDryFeedKg,"kg"],["Prepared feed per month",scenario.preparedFeedKg,"kg"],["Wet-larvae capacity",scenario.wetLarvaeKg,"kg"],["Dried output sold",scenario.driedLarvaeKg,"kg"],["Frass produced",scenario.frassKg,"kg"],["Frass sold",scenario.frassSoldKg,"kg"]]),
    ];

    const workforce = [["GRUBZ Scale Planning · Workforce & costs"],["Last automatic sync",generatedAt],[],
      ...section("Workforce"),...table(["Metric","Value","Unit"],metricRows([["Production FTE",scenario.fte,"FTE"],["Shift-coverage FTE required",scenario.shiftCoverageFte,"FTE"],["Scheduled covered shift-hours",scenario.scheduledShiftHours*(1+values.absenceCoveragePercent/100),"staff-hours / month"],["Loaded monthly cost per production FTE",values.monthlyCostPerAddedFte,"EUR / FTE / month"],["Owner salary",scenario.ownerSalary,"EUR / month"],["Feed handled per FTE",values.preparedFeedPerStaffHourKg*values.productiveHoursPerFte,"kg / month"],["Prepared feed",scenario.preparedFeedKg,"kg / month"],["Production payroll",scenario.payroll,"EUR / month"]])),
      ...gap(),...section("Monthly recurring costs"),...table(["Cost","EUR / month"],[["Dry feedstock",scenario.feedCost],["Frass handling and processing",scenario.frassHandlingCost],["Packaging and fulfilment",scenario.retailPackagingCost],["Payment / channel fees",scenario.retailChannelFees],["Marketing",scenario.marketingCost],["Production payroll",scenario.payroll],["Owner salary",scenario.ownerSalary],["Breeding-system operation",scenario.containerOpex],["Feeding-room climate",scenario.feedingRoomOpex],["Facility rent",scenario.facilityRent],["Drying electricity",scenario.electricityCost],["Process water",scenario.waterCost],["Maintenance reserve",scenario.maintenanceReserve],["Insurance",values.insuranceMonthly],["Lab testing and QA",values.labTestingMonthly],["Waste disposal and pest control",values.wasteDisposalMonthly],["Administrative overhead",scenario.overhead],["Total monthly cost",scenario.monthlyCosts]]),
    ];

    const support = [["Larvae trays",scenario.traysRequired,values.trayCostEach,scenario.trayCapex],["Rack bays",scenario.racksRequired,values.rackCostEach,scenario.rackCapex],["Feed bins",scenario.feedBinsRequired,values.feedBinCostEach,scenario.feedBinsRequired*values.feedBinCostEach],["Harvest bins",scenario.harvestBinsRequired,values.harvestBinCostEach,scenario.harvestBinsRequired*values.harvestBinCostEach],["Platform scales",values.platformScalesQty,values.platformScaleCostEach,values.platformScalesQty*values.platformScaleCostEach],["Wash stations",values.washStationsQty,values.washStationCostEach,values.washStationsQty*values.washStationCostEach],["Worktables",values.worktablesQty,values.worktableCostEach,values.worktablesQty*values.worktableCostEach],["Pallet jacks",values.palletJacksQty,values.palletJackCostEach,values.palletJacksQty*values.palletJackCostEach],["Startup tools / PPE",1,values.startupToolsPpeAllowance,values.startupToolsPpeAllowance],["Critical spares",values.criticalSparesPctCoreEquipment,"% core equipment",scenario.criticalSparesCapex]];
    const site = [["GRUBZ Scale Planning · Site & utilities"],["Last automatic sync",generatedAt],[],
      ...section("Facility requirement"),...table(["Area","m²"],[["Breeder colony",scenario.containers?values.breederRoomAreaM2:0],["Incubation and nursery",scenario.containers?values.incubationNurseryAreaM2:0],["Feed preparation",scenario.containers?values.feedPreparationAreaM2:0],["Feeding / grow-out",scenario.feedingGrowOutAreaM2],["Harvesting, drying and sifting",scenario.containers?values.sharedProcessingAreaM2:0],["Storage and dispatch",scenario.containers?values.storageAreaM2:0],["Total footprint",scenario.facilityAreaM2]]),
      ...gap(),...section("Utilities and reliability"),...table(["Metric","Value","Unit"],metricRows([["Fit-out capex",scenario.fitOutCapex,"EUR"],["Monthly rent",scenario.facilityRent,"EUR / month"],["Drying process electricity",scenario.dryingProcessKwh,"kWh / month"],["Dryer runtime electricity",scenario.dryerRuntimeKwh,"kWh / month"],["Feeding-room electricity",scenario.feedingRoomElectricityKwh,"kWh / month"],["Total production electricity",scenario.electricityKwh,"kWh / month"],["Electricity cost",scenario.electricityCost,"EUR / month"],["Process water",scenario.waterCost,"EUR / month"],["Maintenance reserve",scenario.maintenanceReserve,"EUR / month"],["Insurance, QA and waste",scenario.reliabilityCosts,"EUR / month"]])),
      ...gap(),...section("Trays, shelving and production support"),...table(["Item","Quantity","Unit cost / basis","Capex EUR"],support),["Total production-support capex","","",scenario.productionSupportCapex],
    ];

    const timeline=[["0. Freeze design basis","Confirm demand, product specification, mass balance, site criteria and investment gate."],[`1. Permits and approvals · ${values.permitsLeadWeeks} weeks`,"Food/feed registration, planning use, environmental, fire, wastewater, HACCP and insurer review."],[`2. Equipment procurement · ${values.equipmentLeadWeeks} weeks`,"Supplier due diligence, acceptance criteria, spares, warranty and delivery terms."],[`3. Site fit-out · ${values.fitOutWeeks} weeks`,"Power, ventilation, drainage, washable finishes, zoning, storage and fire protection."],[`4. Commissioning · ${values.commissioningWeeks} weeks`,"Calibration, trials, cleaning validation, traceability and operator training."],[`5. Ramp-up · ${values.rampUpMonths} months`,"Increase batches under controlled quality limits and track yield, downtime, energy, labor and rejects."]];
    const checks=[["Commercial","Demand evidence covers planned saleable output at net realized prices."],["Biology","Pilot data proves hatch, survival, yield and cycle time across consecutive batches."],["Feedstock","Supplier specifications, contamination limits, backup supply and delivered cost are documented."],["Equipment","Vendor quote includes utilities, throughput basis, installation, spares, warranty and tests."],["Site","Power, ventilation, drainage, hygiene zoning, wastewater, fire and expansion are confirmed."],["Quality & compliance","HACCP, lab panel, traceability, recall, pest control and waste routes are owned and budgeted."],["People","Operating owner, staffing plan, training and maintenance competence are ready."],["Finance","Downside case, working capital, tax/VAT, insurance, contingency and milestones are approved."]];
    const risks=[["Biological underperformance","Use conservative yields, quarantine inputs and keep breeder redundancy."],["Dryer bottleneck or downtime","Validate throughput and moisture; hold critical spares and a backup plan."],["Demand shortfall","Secure staged demand and track realized net price separately from capacity."],["Feedstock variability","Approve suppliers and monitor moisture, contaminants and seasonal composition."],["Energy and heat rejection","Meter kWh/kg and verify peak load, ventilation and summer conditions."],["Regulatory delay","Map authorities, submissions, labelling and claims before ordering equipment."],["Cash conversion","Model deposits, supplier milestones, VAT, inventory, receivables and ramp losses."],["Single-person dependency","Document SOPs, maintenance, quality decisions and emergency response."]];
    const roadmap = [["GRUBZ Scale Planning · Roadmap & readiness"],["Last automatic sync",generatedAt],[],...section("Headline readiness"),...table(["Metric","Value","Unit"],metricRows([["Critical path",scenario.criticalPathWeeks,"weeks"],["Ramp-up",values.rampUpMonths,"months"],["Average ramp output",values.rampUpOutputPercent,"%"],["Ramp EBITDA",scenario.rampEbitda,"EUR / month"]])),...gap(),...section("Implementation sequence"),...table(["Stage","Detail"],timeline),...gap(),...section("Investment-gate checklist"),...table(["Area","Evidence required"],checks),...gap(),...section("Operational risks"),...table(["Risk","Mitigation"],risks)];

    const scaleLadderHeaders = [
      "Breeder units","Prepared feed kg/mo","Wet larvae kg/mo","Dried sold kg/mo","Frass sold kg/mo",
      "Feeding rooms","Trays","Dryers","Sifters","Production FTE","Facility m²","Equipment capex €",
      "Fit-out capex €","Compliance €","Working capital €","Runway reserves €","Contingency €",
      "Funding required €","Funding gap €","Funding status","Revenue / mo €","Costs / mo €",
      "EBITDA / mo €","Net profit / mo €","Primary bottleneck / headroom","Utilization %",
    ];
    const scaleLadderScenarios = [0,...model.INVESTMENT_LADDER_STEPS].map(units => {
      const operation=model.scenario(values,units);
      if(!units) return { ...operation,fundingRequired:0 };
      return { ...operation,fundingRequired:model.cashTimelineForOperation(values,operation).requiredCapital };
    });
    const scaleLadderRows = scaleLadderScenarios.map(item => {
      const fundingGap = Math.max(0, item.fundingRequired - values.investment);
      const runwayReserves = item.payrollReserve + item.ownerSalaryReserve + item.containerReserve + item.feedingRoomReserve + item.overheadReserve + item.marketingReserve;
      const itemBottlenecks = item.containers
        ? model.analyzeBottlenecks({ ...result, affordable:item })
        : { primary:{ name:"No operation", utilization:0, headroom:0, headroomLabel:"" } };
      const primary = itemBottlenecks.primary;
      const bottleneck = item.containers
        ? `${primary.name} · ${Math.round(primary.headroom).toLocaleString()} kg ${primary.headroomLabel || "headroom"}`
        : "No operation";
      return [
        item.containers,item.preparedFeedKg,item.wetLarvaeKg,Math.max(0,item.driedLarvaeKg),Math.max(0,item.frassSoldKg),
        item.feedingRooms,item.traysRequired,item.dryers,item.sifters,item.fte,item.facilityAreaM2,item.equipmentCapex,
        item.fitOutCapex,item.complianceCapex,item.workingCapital,runwayReserves,item.contingencyAmount,
        item.fundingRequired,fundingGap,item.containers ? (fundingGap ? "Additional funding required" : "Affordable") : "No operation",
        item.revenue,item.monthlyCosts,item.ebitda,item.netProfit,bottleneck,primary.utilization,
      ];
    });
    const scaleLadder = [
      ["GRUBZ Scale Planning · Scale Ladder"],
      ["Last automatic sync",generatedAt],
      ["Model basis","Generated from the same keyed assumptions and calculation model as the console; no positional row formulas."],
      [],
      scaleLadderHeaders,
      ...scaleLadderRows,
    ];

    const recommendedCases = model.recommendedScenarioCases(values);
    const savedCases = raw.scenarioCases && typeof raw.scenarioCases === "object" ? raw.scenarioCases : {};
    const caseDefinitions = [
      ["Conservative",{ ...recommendedCases.conservative, ...(savedCases.conservative || {}) }],
      ["Base",{}],
      ["Upside",{ ...recommendedCases.upside, ...(savedCases.upside || {}) }],
    ];
    const caseAnalyses = caseDefinitions.map(([label,drivers]) => [label,drivers,model.scenarioCaseAnalysis(values,drivers)]);
    const scenarios = [
      ["GRUBZ Scale Planning · Scenarios"],
      ["Last automatic sync",generatedAt],
      ["Model basis","Base follows the main assumptions. Conservative and Upside use explicit saved overrides."],
      [],
      ["Case","Breeder units","First production month","Monthly revenue €","Monthly EBITDA €","Steady cash flow €","Cash low point €","Low-point month","Required capital €","Funding gap €"],
      ...caseAnalyses.map(([label,,analysis]) => [label,analysis.setups,analysis.firstProductionMonth,analysis.steadyRevenue,analysis.steadyEbitda,analysis.steadyOperatingCashFlow,analysis.cashLowPoint,analysis.cashLowMonth,analysis.requiredCapital,Math.max(0,analysis.requiredCapital-values.investment)]),
      [],
      ["Funding reconciliation","Conservative","Base","Upside"],
      ["Physical setup and commissioning €",...caseAnalyses.map(([, ,analysis])=>analysis.physicalSetupCost)],
      ["Pre-opening operating cash €",...caseAnalyses.map(([, ,analysis])=>analysis.setupOperatingCash)],
      ["Initial inventory €",...caseAnalyses.map(([, ,analysis])=>analysis.initialInventory)],
      ["Ramp losses and collection timing €",...caseAnalyses.map(([, ,analysis])=>analysis.rampAndReceivablesExposure)],
      ["Peak cash need before reserve €",...caseAnalyses.map(([, ,analysis])=>analysis.peakCashNeed)],
      ["Contingency on physical setup €",...caseAnalyses.map(([, ,analysis])=>analysis.contingencyReserve)],
      ["Minimum cash buffer €",...caseAnalyses.map(([, ,analysis])=>analysis.minimumCashBuffer)],
      ["Required capital €",...caseAnalyses.map(([, ,analysis])=>analysis.requiredCapital)],
      [],
      ["Editable drivers","Unit","Conservative","Base","Upside"],
      ...model.SCENARIO_CASE_DRIVERS.map(([key,label,unit]) => [label,unit,caseAnalyses[0][1][key],values[key],caseAnalyses[2][1][key]]),
      [],
      ["Month","Phase","Conservative sales €","Conservative collections €","Conservative net cash €","Conservative closing cash €","Base sales €","Base collections €","Base net cash €","Base closing cash €","Upside sales €","Upside collections €","Upside net cash €","Upside closing cash €"],
      ...Array.from({ length:model.PLAN_HORIZON_MONTHS }, (_,index) => {
        const downside=caseAnalyses[0][2].schedule[index], base=caseAnalyses[1][2].schedule[index], upside=caseAnalyses[2][2].schedule[index];
        return [index+1,base.phase,downside.revenue,downside.collections,downside.netCashFlow,downside.cumulativeCash,base.revenue,base.collections,base.netCashFlow,base.cumulativeCash,upside.revenue,upside.collections,upside.netCashFlow,upside.cumulativeCash];
      }),
    ];

    return { generatedAt, sheets:{ Overview:overview, Assumptions:assumptions, Investment:investment, Sales:sales, Capacity:capacity, "Workforce & Costs":workforce, "Site & Utilities":site, "Roadmap & Readiness":roadmap, "Scale Ladder":scaleLadder, Scenarios:scenarios } };
  }

  return { buildSnapshot };
});
