(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.GrubzScalePlanning = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const STORAGE_KEY = "grubz_scale_planning_v1";
  const TAB_KEY = "grubz_scale_planning_tab";
  const DEFAULTS = {
    investment: 200000,
    plannedProductionSetups: 2,
    investmentType: "equity",
    equityOwnershipPercent: 20,
    equityDistributionPercent: 50,
    equityExitYear: 7,
    equityExitEbitdaMultiple: 5,
    investmentLoanTermYears: 5,
    investmentLoanInterestRate: 8,
    revenueSharePercent: 8,
    revenueShareCapMultiple: 1.5,
    eggsPerBatchG: 50,
    batchesPerMonth: 8,
    dryFeedPerGramEggsKg: 10,
    waterLitersPer25Kg: 50,
    theoreticalWetLarvaePerGramEggsKg: 3,
    hatchSuccess: 90,
    survivalToHarvest: 90,
    driedRecovery: 30,
    salesUtilization: 100,
    driedLarvaePricePerKg: 5,
    retailPackSizeG: 3000,
    retailPricePerProduct: 15.90,
    retailPackagingCostPerProduct: 0.45,
    retailPackagingCostPerKg: 0.15,
    retailChannelFeePercent: 3,
    retailReturnRatePercent: 2,
    retailStartingMonthlyOrders: 500,
    driedLarvaeStartingMonthlyDemandKg: 100,
    frassStartingMonthlyDemandKg: 500,
    retailMonthlyGrowthPercent: 8,
    operationalRampMonths: 12,
    frassYieldPreparedFeed: 15,
    frassSalesUtilization: 100,
    frassSalePricePerKg: 2.5,
    frassHandlingCostPerKg: 0.08,
    feedstockCostPerKg: 0.25,
    containerCapex: 7000,
    containerOpexMonthly: 500,
    dryerCapex: 35000,
    dryerInstallation: 6000,
    dryerWetThroughputKgHour: 100,
    dryerHoursMonth: 100,
    dryerAvailabilityPercent: 90,
    dryerCleaningMaintenanceHoursMonth: 10,
    dryerBackupCapacityKgMonth: 0,
    dryerPowerKw: 20,
    sifterCapex: 2000,
    sifterThroughputKgHour: 250,
    sifterHoursMonth: 80,
    sifterTargetUtilization: 80,
    feedingRoomPreparedFeedCapacityKgMonth: 15000,
    feedingRoomTargetUtilization: 85,
    consecutiveMonthThroughputPercent: 95,
    postHarvestRejectPercent: 3,
    preparedFeedPerTrayCycleKg: 25,
    trayCyclesPerMonth: 4,
    traysPerRack: 15,
    feedBinsPerFeedingRoom: 4,
    harvestBinsPerFeedingRoom: 4,
    trayCostEach: 6,
    rackCostEach: 250,
    feedBinCostEach: 80,
    harvestBinCostEach: 60,
    platformScalesQty: 2,
    platformScaleCostEach: 250,
    washStationsQty: 1,
    washStationCostEach: 1500,
    worktablesQty: 2,
    worktableCostEach: 350,
    palletJacksQty: 1,
    palletJackCostEach: 500,
    startupToolsPpeAllowance: 2500,
    criticalSparesPctCoreEquipment: 3,
    preparedFeedPerStaffHourKg: 150,
    productiveHoursPerFte: 100,
    minimumProductionFte: 1,
    minimumOperatorsPerShift: 2,
    productionShiftsPerDay: 1,
    productionDaysPerMonth: 22,
    shiftHours: 8,
    absenceCoveragePercent: 10,
    monthlyCostPerAddedFte: 1500,
    fixedOverheadMonthly: 1000,
    marketingMonthlyBudget: 0,
    marketingRevenuePercent: 0,
    operatingRunwayMonths: 3,
    workingCapitalMonths: 1,
    contingency: 10,
    depreciationYears: 7,
    debtFundingPercent: 0,
    annualInterestRate: 6,
    incomeTaxRate: 22,
    article5cIncomeExemption: 50,
    facilityAreaPerUnitM2: 35,
    breederRoomAreaM2: 20,
    incubationNurseryAreaM2: 12,
    feedPreparationAreaM2: 20,
    feedingRoomClimateCapexPerUnit: 4000,
    feedPreparationEquipmentCapex: 5000,
    feedingRoomOpexPerUnitMonthly: 350,
    sharedProcessingAreaM2: 45,
    storageAreaM2: 25,
    rentPerM2Monthly: 8,
    fitOutCapexPerM2: 180,
    powerKwhPerDryKg: 1.8,
    feedingRoomEnergyKwhMonth: 500,
    electricityCostPerKwh: 0.22,
    processWaterLitersPerKgFeed: 0,
    waterCostPerM3: 2,
    maintenancePctEquipmentAnnual: 4,
    insuranceMonthly: 250,
    labTestingMonthly: 300,
    wasteDisposalMonthly: 150,
    complianceCapex: 7500,
    permitsLeadWeeks: 8,
    equipmentLeadWeeks: 12,
    fitOutWeeks: 6,
    commissioningWeeks: 3,
    rampUpMonths: 4,
    rampUpOutputPercent: 70,
    safetyStockDays: 21,
    supplierLeadDays: 14,
    receivableDays: 30,
    equipmentDepositPercent: 30,
    equipmentPreDeliveryPercent: 50,
    preOpeningOperatingCostPercent: 50,
    minimumCashBuffer: 0,
  };

  const GROUPS = [
    { title:"Biology & feed", icon:"biology-feed.png", iconClass:"bg-amber-50 ring-amber-100", fields:[
      ["eggsPerBatchG","Egg capacity per breeding unit","g / unit / batch"], ["batchesPerMonth","Batches per month","batches / month"],
      ["dryFeedPerGramEggsKg","Dry feedstock per gram eggs","dry kg / g eggs"], ["waterLitersPer25Kg","Water added per 25 kg dry feed","litres"],
      ["theoreticalWetLarvaePerGramEggsKg","Wet-larvae yield per gram eggs","kg / g eggs"], ["hatchSuccess","Hatch success","%"],
      ["survivalToHarvest","Survival to harvest","%"], ["driedRecovery","Dried recovery from wet larvae","%"],
    ]},
    { title:"Sales & co-products", icon:"sales-coproducts.png", iconClass:"bg-emerald-50 ring-emerald-100", fields:[
      ["salesUtilization","Dried-larvae sales utilization","%"],["driedLarvaePricePerKg","Dried-larvae sale price","€ / kg"],
      ["retailPackSizeG","Reference retail pack size","g / product"],["retailPricePerProduct","Reference retail price","€ / product"],
      ["retailPackagingCostPerProduct","Reference packaging cost","€ / product"],["retailStartingMonthlyOrders","Starting retail orders","orders / month"],
      ["retailPackagingCostPerKg","Packaging and fulfilment","€ / kg sold"],["retailChannelFeePercent","Payment / channel fees","% of sales"],
      ["retailReturnRatePercent","Returns, refunds and losses","% of fulfilled kg"],["driedLarvaeStartingMonthlyDemandKg","Starting dried-larvae demand","kg / month"],
      ["frassStartingMonthlyDemandKg","Starting frass demand","kg / month"],["retailMonthlyGrowthPercent","Expected monthly demand growth","% / month"],["operationalRampMonths","Forecast ramp to full sales & output","months"],
      ["frassYieldPreparedFeed","Frass yield from prepared feed","%"],["frassSalesUtilization","Frass sales utilization","%"],
      ["frassSalePricePerKg","Frass sale price","€ / kg"],["frassHandlingCostPerKg","Frass handling cost","€ / kg produced"],
      ["feedstockCostPerKg","Dry feedstock cost","€ / kg"],
    ]},
    { title:"Equipment & facilities", icon:"equipment-facilities.png", iconClass:"bg-cyan-50 ring-cyan-100", fields:[
      ["containerCapex","Breeding unit capex","€ / unit"],["containerOpexMonthly","Breeding unit operating cost","€ / month"],
      ["dryerCapex","Dryer equipment capex","€ / dryer"],["dryerInstallation","Dryer installation","€ / dryer"],
      ["dryerWetThroughputKgHour","Dryer wet throughput","kg / hour"],["dryerHoursMonth","Dryer operating hours","hours / month"],
      ["dryerAvailabilityPercent","Dryer mechanical availability","%"],["dryerCleaningMaintenanceHoursMonth","Dryer cleaning and maintenance","hours / month"],
      ["dryerBackupCapacityKgMonth","External / backup drying capacity","wet kg / month"],["dryerPowerKw","Dryer electrical load","kW while running"],
      ["sifterCapex","Sifter equipment capex","€ / sifter"],["sifterThroughputKgHour","Sifter rated throughput","kg / hour"],
      ["sifterHoursMonth","Sifter available operating time","hours / month"],["sifterTargetUtilization","Maximum planned sifter utilization","%"],
    ]},
    { title:"Trays, shelving & production support", icon:"equipment-facilities.png", iconClass:"bg-orange-50 ring-orange-100", fields:[
      ["feedingRoomPreparedFeedCapacityKgMonth","Prepared-feed capacity per feeding room","kg / month"],["feedingRoomTargetUtilization","Maximum planned feeding-room utilization","%"],
      ["consecutiveMonthThroughputPercent","Consecutive-month throughput factor","%"],["postHarvestRejectPercent","Post-harvest rejects and process losses","%"],
      ["preparedFeedPerTrayCycleKg","Prepared feed per tray cycle","kg / tray"],
      ["trayCyclesPerMonth","Tray cycles per month","cycles / month"],["traysPerRack","Trays per rack bay","trays / rack"],
      ["trayCostEach","Tray purchase cost","€ / tray"],["rackCostEach","Food-safe rack cost","€ / rack"],
      ["feedBinsPerFeedingRoom","Feed bins per feeding room","bins / room"],["feedBinCostEach","Feed bin cost","€ / bin"],
      ["harvestBinsPerFeedingRoom","Harvest / transfer bins per feeding room","bins / room"],["harvestBinCostEach","Harvest bin cost","€ / bin"],
      ["platformScalesQty","Platform scales","units"],["platformScaleCostEach","Platform scale cost","€ / unit"],
      ["washStationsQty","Wash and sanitation stations","units"],["washStationCostEach","Wash station cost","€ / unit"],
      ["worktablesQty","Food-safe worktables","units"],["worktableCostEach","Worktable cost","€ / unit"],
      ["palletJacksQty","Pallet jacks / handling aids","units"],["palletJackCostEach","Pallet jack cost","€ / unit"],
      ["startupToolsPpeAllowance","Startup tools, PPE and cleaning kit","€"],["criticalSparesPctCoreEquipment","Critical spares allowance","% of core equipment"],
    ]},
    { title:"Workforce & funding", icon:"workforce-funding.png", iconClass:"bg-violet-50 ring-violet-100", fields:[
      ["plannedProductionSetups","Planned production setups","breeding units"],
      ["minimumProductionFte","Funded production FTE","minimum FTE"],["monthlyCostPerAddedFte","Loaded cost per production FTE","€ / FTE / month"],
      ["productiveHoursPerFte","Productive hours per FTE","hours / month"],["preparedFeedPerStaffHourKg","Prepared feed handled","kg / staff-hour"],
      ["minimumOperatorsPerShift","Minimum operators per production shift","operators"],["productionShiftsPerDay","Production shifts per day","shifts / day"],
      ["productionDaysPerMonth","Production days per month","days / month"],["shiftHours","Hours per shift","hours"],
      ["absenceCoveragePercent","Leave and absence coverage","%"],
      ["fixedOverheadMonthly","Fixed overhead","€ / month"],["operatingRunwayMonths","Operating runway funded","months"],
      ["marketingMonthlyBudget","Fixed marketing budget","€ / month"],["marketingRevenuePercent","Variable marketing spend","% of revenue"],
      ["workingCapitalMonths","Feed working capital","months"],["contingency","Deployment contingency","%"],
    ]},
    { title:"Finance & investment return", icon:"workforce-funding.png", iconClass:"bg-emerald-50 ring-emerald-100", fields:[
      ["depreciationYears","Equipment, fit-out and compliance depreciation life","years"],
      ["debtFundingPercent","Share of required funding financed with debt","%"],
      ["annualInterestRate","Annual interest rate on debt","%"],
      ["incomeTaxRate","Income tax rate","%"],
      ["article5cIncomeExemption","Article 5C qualifying-income exemption","%"],
      ["equityOwnershipPercent","Equity offered to investor","%"],
      ["equityDistributionPercent","Share of available cash distributed","%"],
      ["equityExitYear","Illustrative equity exit","years"],
      ["equityExitEbitdaMultiple","Exit valuation multiple","× annual EBITDA"],
      ["investmentLoanTermYears","Investor loan term","years"],
      ["investmentLoanInterestRate","Investor loan interest rate","% / year"],
      ["revenueSharePercent","Investor revenue share","% of revenue"],
      ["revenueShareCapMultiple","Revenue-share repayment cap","× investment"],
    ]},
    { title:"Facility & utilities", icon:"equipment-facilities.png", iconClass:"bg-sky-50 ring-sky-100", fields:[
      ["facilityAreaPerUnitM2","Feeding / grow-out room per setup","m² / setup"],["breederRoomAreaM2","Breeder colony room","m²"],
      ["incubationNurseryAreaM2","Egg incubation and nursery","m²"],["feedPreparationAreaM2","Feed preparation and hydration","m²"],
      ["feedingRoomClimateCapexPerUnit","Feeding-room climate and ventilation","€ / setup"],["feedPreparationEquipmentCapex","Feed preparation equipment","€"],
      ["feedingRoomOpexPerUnitMonthly","Feeding-room climate operating cost","€ / setup / month"],["sharedProcessingAreaM2","Shared harvesting and drying area","m²"],
      ["storageAreaM2","Storage and dispatch area","m²"],["rentPerM2Monthly","Facility rent","€ / m² / month"],
      ["fitOutCapexPerM2","Fit-out capex","€ / m²"],["powerKwhPerDryKg","Drying electricity intensity","kWh / dried kg"],
      ["feedingRoomEnergyKwhMonth","Feeding-room electricity","kWh / room / month"],
      ["electricityCostPerKwh","Electricity price","€ / kWh"],["processWaterLitersPerKgFeed","Additional process water","litres / prepared kg"],
      ["waterCostPerM3","Water and treatment cost","€ / m³"],
    ]},
    { title:"Reliability, compliance & ramp-up", icon:"workforce-funding.png", iconClass:"bg-rose-50 ring-rose-100", fields:[
      ["maintenancePctEquipmentAnnual","Annual maintenance reserve","% of equipment capex"],["insuranceMonthly","Insurance","€ / month"],
      ["labTestingMonthly","Lab testing and QA","€ / month"],["wasteDisposalMonthly","Waste disposal and pest control","€ / month"],
      ["complianceCapex","Permits, HACCP and commissioning documentation","€"],["permitsLeadWeeks","Permit and approval lead time","weeks"],
      ["equipmentLeadWeeks","Equipment procurement lead time","weeks"],["fitOutWeeks","Site fit-out duration","weeks"],
      ["commissioningWeeks","Commissioning and validation","weeks"],["rampUpMonths","Commissioning ramp period","months"],
      ["rampUpOutputPercent","Average output during ramp-up","%"],["safetyStockDays","Feed and packaging safety stock","days"],
      ["supplierLeadDays","Critical supplier lead time","days"],["receivableDays","Customer payment / receivable days","days"],
      ["equipmentDepositPercent","Equipment deposit at order","%"],["equipmentPreDeliveryPercent","Equipment payment before delivery","%"],
      ["preOpeningOperatingCostPercent","Pre-opening operating-cost level","% of steady fixed costs"],["minimumCashBuffer","Minimum cash buffer","€"],
    ]},
  ];

  const n = value => Number.isFinite(Number(value)) ? Number(value) : 0;
  const positive = value => Math.max(0, n(value));
  const wholeEuro = value => Math.round(positive(value));
  const rate = value => Math.min(100, positive(value)) / 100;
  const ceil = value => Math.max(0, Math.ceil(value));
  function productComponents(product = {}) {
    const explicitDried = positive(product.components?.driedLarvaeGrams ?? product.driedLarvaeGrams);
    const explicitFrass = positive(product.components?.frassGrams ?? product.frassGrams);
    if (explicitDried || explicitFrass) return { driedLarvaeGrams:explicitDried, frassGrams:explicitFrass, source:"catalogue" };
    const text=`${product.id||""} ${product.name||""}`.toLowerCase();
    const driedMatch=text.match(/happy\s*chicken[^0-9]*(\d+(?:[.,]\d+)?)\s*kg/);
    const frassMatch=text.match(/(?:terragrub|frass)[^0-9]*(\d+(?:[.,]\d+)?)\s*kg/);
    if (/bundle/.test(text) && (driedMatch || frassMatch)) return { driedLarvaeGrams:driedMatch?Number(driedMatch[1].replace(",","."))*1000:0, frassGrams:frassMatch?Number(frassMatch[1].replace(",","."))*1000:0, source:"name fallback" };
    if (/grubz-bundle-1/.test(text)) return { driedLarvaeGrams:3000, frassGrams:4000, source:"known bundle fallback" };
    const weight=positive(product.weightGrams);
    return /(terragrub|frass)/.test(text) ? { driedLarvaeGrams:0, frassGrams:weight, source:"category fallback" } : { driedLarvaeGrams:weight, frassGrams:0, source:"category fallback" };
  }

  function scenario(raw, setups) {
    const a = { ...DEFAULTS, ...raw };
    const containers = Math.max(0, Math.floor(setups));
    const totalEggsPerBatchG = containers * positive(a.eggsPerBatchG);
    const batchDryFeedKg = totalEggsPerBatchG * positive(a.dryFeedPerGramEggsKg);
    const dryFeedKg = batchDryFeedKg * positive(a.batchesPerMonth);
    const preparedFeedKg = dryFeedKg * (1 + positive(a.waterLitersPer25Kg) / 25);
    const wetLarvaeKg = totalEggsPerBatchG * positive(a.batchesPerMonth)
      * positive(a.theoreticalWetLarvaePerGramEggsKg) * rate(a.hatchSuccess) * rate(a.survivalToHarvest);
    const postHarvestYield = 1-rate(a.postHarvestRejectPercent);
    const driedLarvaeBeforeRejectsKg = wetLarvaeKg * rate(a.driedRecovery);
    const driedLarvaeCapacityKg = driedLarvaeBeforeRejectsKg * postHarvestYield;
    const retailProductCapacity = positive(a.retailPackSizeG) ? Math.floor(driedLarvaeCapacityKg * 1000 / positive(a.retailPackSizeG)) : 0;
    const retailUnitsOrdered = Math.floor(retailProductCapacity * rate(a.salesUtilization));
    const driedLarvaeKg = driedLarvaeCapacityKg * rate(a.salesUtilization) * (1-rate(a.retailReturnRatePercent));
    const retailUnitsSold = positive(a.retailPackSizeG) ? Math.floor(driedLarvaeKg*1000/positive(a.retailPackSizeG)) : 0;
    const frassKg = preparedFeedKg * rate(a.frassYieldPreparedFeed);
    const frassSoldKg = frassKg * rate(a.frassSalesUtilization) * (1-rate(a.retailReturnRatePercent));
    const consecutiveMonthFactor = rate(a.consecutiveMonthThroughputPercent);
    const dryerProductiveHoursMonth = Math.max(0,positive(a.dryerHoursMonth)-positive(a.dryerCleaningMaintenanceHoursMonth));
    const dryerNameplateMonthlyCapacityKg = positive(a.dryerWetThroughputKgHour) * positive(a.dryerHoursMonth);
    const dryerMonthlyCapacityKg = positive(a.dryerWetThroughputKgHour) * dryerProductiveHoursMonth * rate(a.dryerAvailabilityPercent) * consecutiveMonthFactor;
    const backupDryingCapacityKg = containers ? positive(a.dryerBackupCapacityKgMonth) : 0;
    const dryers = containers ? Math.max(1, ceil(Math.max(0,wetLarvaeKg-backupDryingCapacityKg) / dryerMonthlyCapacityKg)) : 0;
    const dryerOperatingHours = positive(a.dryerWetThroughputKgHour) ? Math.max(0,wetLarvaeKg-backupDryingCapacityKg)/positive(a.dryerWetThroughputKgHour) : 0;
    const sifterLoadKg = wetLarvaeKg + frassKg;
    const sifterRatedMonthlyCapacityKg = positive(a.sifterThroughputKgHour) * positive(a.sifterHoursMonth);
    const sifterPlannedCapacityKg = sifterRatedMonthlyCapacityKg * rate(a.sifterTargetUtilization);
    const sifters = containers && sifterPlannedCapacityKg ? Math.max(1, ceil(sifterLoadKg / sifterPlannedCapacityKg)) : 0;
    const feedingRoomNameplateCapacity = positive(a.feedingRoomPreparedFeedCapacityKgMonth);
    const feedingRoomCapacity = feedingRoomNameplateCapacity * rate(a.feedingRoomTargetUtilization) * consecutiveMonthFactor;
    const trayMonthlyCapacity = positive(a.preparedFeedPerTrayCycleKg) * positive(a.trayCyclesPerMonth);
    const feedingRooms = containers && feedingRoomCapacity ? Math.max(1, ceil(preparedFeedKg / feedingRoomCapacity)) : 0;
    const traysRequired = containers && trayMonthlyCapacity ? ceil(preparedFeedKg / trayMonthlyCapacity) : 0;
    const racksRequired = traysRequired && positive(a.traysPerRack) ? ceil(traysRequired / positive(a.traysPerRack)) : 0;
    const feedBinsRequired = feedingRooms * positive(a.feedBinsPerFeedingRoom);
    const harvestBinsRequired = feedingRooms * positive(a.harvestBinsPerFeedingRoom);
    const feedPerFte = positive(a.preparedFeedPerStaffHourKg) * positive(a.productiveHoursPerFte);
    const scheduledShiftHours = positive(a.minimumOperatorsPerShift) * positive(a.productionShiftsPerDay) * positive(a.productionDaysPerMonth) * positive(a.shiftHours);
    const shiftCoverageFte = positive(a.productiveHoursPerFte) ? ceil(scheduledShiftHours * (1+rate(a.absenceCoveragePercent)) / positive(a.productiveHoursPerFte)) : 0;
    const fte = containers ? Math.max(1, ceil(a.minimumProductionFte), shiftCoverageFte, ceil(preparedFeedKg / feedPerFte)) : 0;
    const addedFte = Math.max(0, fte - 1);
    const feedingSystemCapex = feedingRooms * positive(a.feedingRoomClimateCapexPerUnit) + (containers ? positive(a.feedPreparationEquipmentCapex) : 0);
    const coreEquipmentCapex = containers * positive(a.containerCapex) + feedingSystemCapex + dryers * (positive(a.dryerCapex) + positive(a.dryerInstallation)) + sifters * positive(a.sifterCapex);
    const trayCapex = traysRequired * positive(a.trayCostEach);
    const rackCapex = racksRequired * positive(a.rackCostEach);
    const binCapex = feedBinsRequired * positive(a.feedBinCostEach) + harvestBinsRequired * positive(a.harvestBinCostEach);
    const sharedSupportCapex = containers ? positive(a.platformScalesQty) * positive(a.platformScaleCostEach) + positive(a.washStationsQty) * positive(a.washStationCostEach) + positive(a.worktablesQty) * positive(a.worktableCostEach) + positive(a.palletJacksQty) * positive(a.palletJackCostEach) + positive(a.startupToolsPpeAllowance) : 0;
    const criticalSparesCapex = coreEquipmentCapex * rate(a.criticalSparesPctCoreEquipment);
    const productionSupportCapex = trayCapex + rackCapex + binCapex + sharedSupportCapex + criticalSparesCapex;
    const equipmentCapex = coreEquipmentCapex + productionSupportCapex;
    const feedingGrowOutAreaM2 = feedingRooms * positive(a.facilityAreaPerUnitM2);
    const sharedBiologyAreaM2 = containers ? positive(a.breederRoomAreaM2) + positive(a.incubationNurseryAreaM2) + positive(a.feedPreparationAreaM2) : 0;
    const facilityAreaM2 = containers ? feedingGrowOutAreaM2 + sharedBiologyAreaM2 + positive(a.sharedProcessingAreaM2) + positive(a.storageAreaM2) : 0;
    const fitOutCapex = facilityAreaM2 * positive(a.fitOutCapexPerM2);
    const complianceCapex = containers ? positive(a.complianceCapex) : 0;
    const payrollReserve = fte * positive(a.monthlyCostPerAddedFte) * positive(a.operatingRunwayMonths);
    const containerReserve = containers * positive(a.containerOpexMonthly) * positive(a.operatingRunwayMonths);
    const feedingRoomReserve = feedingRooms * positive(a.feedingRoomOpexPerUnitMonthly) * positive(a.operatingRunwayMonths);
    const overheadReserve = containers ? positive(a.fixedOverheadMonthly) * positive(a.operatingRunwayMonths) : 0;
    const marketingReserve = containers ? positive(a.marketingMonthlyBudget) * positive(a.operatingRunwayMonths) : 0;
    const inventoryMonths = Math.max(positive(a.workingCapitalMonths), positive(a.safetyStockDays) / 30);
    const workingCapital = dryFeedKg * positive(a.feedstockCostPerKg) * inventoryMonths;
    const receivablesReserve = revenueEstimate(driedLarvaeKg, frassSoldKg, a) * positive(a.receivableDays) / 30;
    // Receivables are sales-driven cash-flow exposure, not production assets.
    // Keep them visible without letting price changes resize the operation.
    const subtotal = equipmentCapex + fitOutCapex + complianceCapex + payrollReserve + containerReserve + feedingRoomReserve + overheadReserve + marketingReserve + workingCapital;
    const contingencyAmount = subtotal * rate(a.contingency);
    const totalFunding = subtotal + contingencyAmount;
    const totalCapitalExposure = totalFunding + receivablesReserve;
    const driedLarvaeRevenue = driedLarvaeKg * positive(a.driedLarvaePricePerKg);
    const frassRevenue = frassSoldKg * positive(a.frassSalePricePerKg);
    const revenue = driedLarvaeRevenue + frassRevenue;
    const feedCost = dryFeedKg * positive(a.feedstockCostPerKg);
    const frassHandlingCost = frassKg * positive(a.frassHandlingCostPerKg);
    const payroll = fte * positive(a.monthlyCostPerAddedFte);
    const containerOpex = containers * positive(a.containerOpexMonthly);
    const feedingRoomOpex = feedingRooms * positive(a.feedingRoomOpexPerUnitMonthly);
    const overhead = containers ? positive(a.fixedOverheadMonthly) : 0;
    const facilityRent = facilityAreaM2 * positive(a.rentPerM2Monthly);
    const dryingProcessKwh = driedLarvaeBeforeRejectsKg * positive(a.powerKwhPerDryKg);
    const dryerRuntimeKwh = dryerOperatingHours * positive(a.dryerPowerKw);
    const feedingRoomElectricityKwh = feedingRooms * positive(a.feedingRoomEnergyKwhMonth);
    const electricityKwh = dryingProcessKwh + dryerRuntimeKwh + feedingRoomElectricityKwh;
    const electricityCost = electricityKwh * positive(a.electricityCostPerKwh);
    const processWaterM3 = preparedFeedKg * positive(a.processWaterLitersPerKgFeed) / 1000;
    const waterCost = processWaterM3 * positive(a.waterCostPerM3);
    const maintenanceReserve = equipmentCapex * rate(a.maintenancePctEquipmentAnnual) / 12;
    const reliabilityCosts = containers ? positive(a.insuranceMonthly) + positive(a.labTestingMonthly) + positive(a.wasteDisposalMonthly) : 0;
    const retailPackagingCost = (driedLarvaeKg+frassSoldKg) * positive(a.retailPackagingCostPerKg);
    const retailChannelFees = revenue * rate(a.retailChannelFeePercent);
    const marketingFixedCost = containers ? positive(a.marketingMonthlyBudget) : 0;
    const marketingVariableCost = revenue * rate(a.marketingRevenuePercent);
    const marketingCost = marketingFixedCost + marketingVariableCost;
    const monthlyCosts = feedCost + frassHandlingCost + retailPackagingCost + retailChannelFees + marketingCost + payroll + containerOpex + feedingRoomOpex + overhead + facilityRent + electricityCost + waterCost + maintenanceReserve + reliabilityCosts;
    const ebitda = revenue - monthlyCosts;
    const depreciableInvestment = equipmentCapex + fitOutCapex + complianceCapex;
    const monthlyDepreciation = positive(a.depreciationYears) ? depreciableInvestment / (positive(a.depreciationYears) * 12) : 0;
    // Treat frass as a residual by-product: it carries only its direct handling
    // and processing cost. Credit its net realizable production value against the
    // joint process before calculating the primary dried-larvae cost. Sales,
    // marketing, financing and tax are deliberately excluded.
    const sharedProductionCosts = feedCost + payroll + containerOpex + feedingRoomOpex + overhead + facilityRent + waterCost + maintenanceReserve + reliabilityCosts + monthlyDepreciation;
    const cashDriedLarvaeProductionCost = feedCost + payroll + containerOpex + feedingRoomOpex + waterCost + electricityCost;
    const cashDriedLarvaeProductionCostPerKg = driedLarvaeCapacityKg ? cashDriedLarvaeProductionCost / driedLarvaeCapacityKg : 0;
    const driedLarvaeProductionValue = driedLarvaeCapacityKg * positive(a.driedLarvaePricePerKg);
    const frassProductionValue = frassKg * positive(a.frassSalePricePerKg);
    const driedLarvaeCostAllocationPercent = driedLarvaeCapacityKg ? 1 : 0;
    const frassCostAllocationPercent = 0;
    const frassProductionCost = frassHandlingCost;
    const frassByproductCredit = Math.max(0, frassProductionValue - frassProductionCost);
    const driedLarvaeProductionCostBeforeByproductCredit = sharedProductionCosts + electricityCost;
    const excessFrassByproductContribution = Math.max(0, frassByproductCredit - driedLarvaeProductionCostBeforeByproductCredit);
    const driedLarvaeProductionCost = Math.max(0, driedLarvaeProductionCostBeforeByproductCredit - frassByproductCredit);
    const driedLarvaeProductionCostPerKg = driedLarvaeCapacityKg ? driedLarvaeProductionCost / driedLarvaeCapacityKg : 0;
    const grossDriedLarvaeProductionCostPerKg = driedLarvaeCapacityKg ? driedLarvaeProductionCostBeforeByproductCredit / driedLarvaeCapacityKg : 0;
    const frassProductionCostPerKg = frassKg ? frassProductionCost / frassKg : 0;
    const excessFrassContributionPerDriedKg = driedLarvaeCapacityKg ? excessFrassByproductContribution / driedLarvaeCapacityKg : 0;
    const debtAmount = totalFunding * rate(a.debtFundingPercent);
    const monthlyInterest = debtAmount * rate(a.annualInterestRate) / 12;
    const profitBeforeTax = ebitda - monthlyDepreciation - monthlyInterest;
    const taxableProfitAfter5c = Math.max(0, profitBeforeTax) * (1 - rate(a.article5cIncomeExemption));
    const article5cTaxBenefit = Math.max(0, profitBeforeTax) * rate(a.article5cIncomeExemption) * rate(a.incomeTaxRate);
    const incomeTax = taxableProfitAfter5c * rate(a.incomeTaxRate);
    const netProfit = profitBeforeTax - incomeTax;
    const annualNetRoi = totalFunding ? netProfit * 12 / totalFunding * 100 : 0;
    const criticalPathWeeks = Math.max(positive(a.permitsLeadWeeks), positive(a.equipmentLeadWeeks), positive(a.fitOutWeeks)) + positive(a.commissioningWeeks);
    const rampRevenue = revenue * rate(a.rampUpOutputPercent);
    const rampEbitda = rampRevenue - monthlyCosts;
    return { containers, feedingRooms, traysRequired, racksRequired, feedBinsRequired, harvestBinsRequired, sifters, sifterLoadKg, sifterRatedMonthlyCapacityKg, sifterPlannedCapacityKg, totalEggsPerBatchG, batchDryFeedKg, dryFeedKg, preparedFeedKg, wetLarvaeKg, postHarvestYield, driedLarvaeBeforeRejectsKg, driedLarvaeCapacityKg, retailProductCapacity, retailUnitsOrdered, retailUnitsSold, driedLarvaeKg, frassKg, frassSoldKg, consecutiveMonthFactor, dryerProductiveHoursMonth, dryerNameplateMonthlyCapacityKg, dryerMonthlyCapacityKg, backupDryingCapacityKg, dryerOperatingHours, dryers, feedingRoomNameplateCapacity, feedingRoomEffectiveCapacityKg:feedingRoomCapacity, scheduledShiftHours, shiftCoverageFte, fte, addedFte, feedingSystemCapex, coreEquipmentCapex, trayCapex, rackCapex, binCapex, sharedSupportCapex, criticalSparesCapex, productionSupportCapex, equipmentCapex, feedingGrowOutAreaM2, sharedBiologyAreaM2, facilityAreaM2, fitOutCapex, complianceCapex, payrollReserve, containerReserve, feedingRoomReserve, overheadReserve, marketingReserve, inventoryMonths, workingCapital, receivablesReserve, subtotal, contingencyAmount, totalFunding, totalCapitalExposure, driedLarvaeRevenue, frassRevenue, revenue, feedCost, frassHandlingCost, retailPackagingCost, retailChannelFees, marketingFixedCost, marketingVariableCost, marketingCost, payroll, containerOpex, feedingRoomOpex, overhead, facilityRent, dryingProcessKwh, dryerRuntimeKwh, feedingRoomElectricityKwh, electricityKwh, electricityCost, processWaterM3, waterCost, maintenanceReserve, reliabilityCosts, monthlyCosts, ebitda, depreciableInvestment, monthlyDepreciation, cashDriedLarvaeProductionCost, cashDriedLarvaeProductionCostPerKg, sharedProductionCosts, driedLarvaeProductionValue, frassProductionValue, driedLarvaeCostAllocationPercent, frassCostAllocationPercent, frassByproductCredit, excessFrassByproductContribution, driedLarvaeProductionCostBeforeByproductCredit, driedLarvaeProductionCost, frassProductionCost, grossDriedLarvaeProductionCostPerKg, driedLarvaeProductionCostPerKg, frassProductionCostPerKg, excessFrassContributionPerDriedKg, debtAmount, monthlyInterest, profitBeforeTax, taxableProfitAfter5c, article5cTaxBenefit, incomeTax, netProfit, annualNetRoi, criticalPathWeeks, rampRevenue, rampEbitda, paybackMonths:ebitda > 0 ? totalFunding / ebitda : null };
  }

  function revenueEstimate(driedLarvaeKg, frassSoldKg, assumptions) {
    return driedLarvaeKg * positive(assumptions.driedLarvaePricePerKg) + frassSoldKg * positive(assumptions.frassSalePricePerKg);
  }

  function cashTimelineForOperation(raw, operation, months = 24) {
    const assumptions = { ...DEFAULTS, ...raw };
    const rampMonths = Math.max(1,Math.round(positive(assumptions.operationalRampMonths)));
    const setupMonths = Math.max(1,Math.ceil(operation.criticalPathWeeks/(52/12)));
    const firstProductionMonth = setupMonths+1;
    const collectionLagMonths = Math.max(0,Math.ceil(positive(assumptions.receivableDays)/30));
    const committed = operation.marketingFixedCost+operation.payroll+operation.containerOpex+operation.feedingRoomOpex+operation.overhead+operation.facilityRent+operation.maintenanceReserve+operation.reliabilityCosts;
    const variable = operation.feedCost+operation.frassHandlingCost+operation.retailPackagingCost+operation.retailChannelFees+operation.marketingVariableCost+operation.electricityCost+operation.waterCost;
    const nonFeedVariable = Math.max(0,variable-operation.feedCost);
    const physicalSetupCost = operation.equipmentCapex+operation.fitOutCapex+operation.complianceCapex;
    const initialInventory = operation.workingCapital;
    const equipmentDeposit = operation.equipmentCapex*rate(assumptions.equipmentDepositPercent);
    const equipmentPreDelivery = operation.equipmentCapex*rate(assumptions.equipmentPreDeliveryPercent);
    const equipmentCommissioning = Math.max(0,operation.equipmentCapex-equipmentDeposit-equipmentPreDelivery);
    const preOpeningMonthlyCash = committed*rate(assumptions.preOpeningOperatingCostPercent);
    let cumulativeCash=0,cashLowPoint=0,cashLowMonth=0;
    const schedule=[];
    for(let index=0;index<Math.max(1,Math.floor(months));index+=1){
      const month=index+1,productionMonth=Math.max(0,month-setupMonths);
      const phase=productionMonth?(productionMonth<=rampMonths?"Ramp-up":"Steady operations"):(month===setupMonths?"Commissioning":"Setup");
      const ramp=productionMonth?Math.min(1,productionMonth/rampMonths):0;
      const revenue=operation.revenue*ramp,expenses=productionMonth?committed+variable*ramp:preOpeningMonthlyCash;
      const ebitda=revenue-expenses,cashTax=Math.max(0,ebitda)*rate(assumptions.incomeTaxRate)*(1-rate(assumptions.article5cIncomeExemption));
      const collections=collectionLagMonths===0?revenue:(index>=collectionLagMonths?schedule[index-collectionLagMonths].revenue:0);
      const accountsReceivable=schedule.reduce((sum,item)=>sum+item.revenue-item.collections,0)+revenue-collections;
      const operatingCashExpenses=productionMonth?committed+nonFeedVariable*ramp+operation.feedCost*ramp:preOpeningMonthlyCash;
      const inventoryPurchase=month===setupMonths?initialInventory:0;
      let capex=0;
      if(month===1)capex+=equipmentDeposit;
      if(month===Math.max(1,setupMonths-1))capex+=equipmentPreDelivery;
      if(month===setupMonths)capex+=equipmentCommissioning+operation.complianceCapex;
      if(month<=setupMonths)capex+=operation.fitOutCapex/setupMonths;
      const operatingCashFlow=collections-operatingCashExpenses-cashTax,netCashFlow=operatingCashFlow-capex-inventoryPurchase;
      cumulativeCash+=netCashFlow;
      if(cumulativeCash<cashLowPoint){cashLowPoint=cumulativeCash;cashLowMonth=month;}
      schedule.push({month,phase,productionMonth,ramp,revenue,collections,accountsReceivable,expenses,ebitda,cashTax,operatingCashExpenses,capex,inventoryPurchase,inventoryBalance:productionMonth||month===setupMonths?initialInventory:0,operatingCashFlow,netCashFlow,cumulativeCash});
    }
    const peakCashNeed=Math.max(0,-cashLowPoint),setupOperatingCash=preOpeningMonthlyCash*setupMonths;
    const rampAndReceivablesExposure=Math.max(0,peakCashNeed-physicalSetupCost-initialInventory-setupOperatingCash);
    const contingencyReserve=physicalSetupCost*rate(assumptions.contingency),minimumCashBuffer=positive(assumptions.minimumCashBuffer);
    const requiredCapital=peakCashNeed+contingencyReserve+minimumCashBuffer;
    return {assumptions,operation,schedule,setupMonths,firstProductionMonth,collectionLagMonths,physicalSetupCost,initialInventory,setupOperatingCash,rampAndReceivablesExposure,contingencyReserve,minimumCashBuffer,peakCashNeed,upfront:physicalSetupCost+initialInventory,cashLowPoint,cashLowMonth,requiredCapital,steadyRevenue:operation.revenue,steadyEbitda:operation.ebitda,steadyOperatingCashFlow:schedule[schedule.length-1].operatingCashFlow};
  }

  function calculate(raw = {}) {
    const assumptions = { ...DEFAULTS, ...raw };
    const budget = wholeEuro(assumptions.investment);
    let affordable = scenario(assumptions, 0);
    const ladder = [];
    for (let setups = 1; setups <= 100; setups += 1) {
      const baseItem = scenario(assumptions, setups);
      const cashAnalysis = cashTimelineForOperation(assumptions,baseItem);
      const item = { ...baseItem, fundingRequired:cashAnalysis.requiredCapital, cashAnalysis };
      if (setups <= 10) ladder.push(item);
      if (item.fundingRequired <= budget) affordable = item;
    }
    const nextBase = scenario(assumptions, affordable.containers + 1);
    const nextCashAnalysis = cashTimelineForOperation(assumptions,nextBase);
    const next = { ...nextBase, fundingRequired:nextCashAnalysis.requiredCapital, cashAnalysis:nextCashAnalysis };
    const plannedSetups=Math.max(1,Math.floor(positive(assumptions.plannedProductionSetups))||1);
    const plannedBase=scenario(assumptions,plannedSetups);
    const plannedCashAnalysis=cashTimelineForOperation(assumptions,plannedBase);
    const planned={ ...plannedBase,fundingRequired:plannedCashAnalysis.requiredCapital,cashAnalysis:plannedCashAnalysis };
    return { assumptions, budget, affordable, next, planned, ladder, unallocated:Math.max(0,budget-(affordable.fundingRequired||0)), plannedUnallocated:Math.max(0,budget-planned.fundingRequired), fundingGapToPlan:Math.max(0,Math.ceil(planned.fundingRequired)-budget), gapToNext:Math.max(0,Math.ceil(next.fundingRequired)-budget) };
  }

  function productionCostScenario(raw = {}) {
    const assumptions = { ...DEFAULTS, ...raw };
    const result = calculate(assumptions);
    return scenario(assumptions, result.planned.containers);
  }

  const SCENARIO_CASE_DRIVERS = [
    ["eggsPerBatchG","Egg output per breeder","g / batch"],
    ["batchesPerMonth","Successful cycles","cycles / month"],
    ["driedRecovery","Production yield","% dried recovery"],
    ["frassSalePricePerKg","Frass price","EUR / kg"],
    ["frassSalesUtilization","Frass sell-through","%"],
    ["driedLarvaePricePerKg","Dried-larvae price","EUR / kg"],
    ["salesUtilization","Dried-larvae sell-through","%"],
    ["operationalRampMonths","Ramp duration","months"],
    ["feedstockCostPerKg","Feed cost","EUR / kg"],
    ["minimumProductionFte","Minimum staffing","FTE"],
    ["monthlyCostPerAddedFte","Loaded staffing cost","EUR / FTE / month"],
  ];

  function recommendedScenarioCases(raw = {}) {
    const a = { ...DEFAULTS, ...raw };
    const bounded = (value,minimum=0,maximum=Infinity) => Math.min(maximum,Math.max(minimum,value));
    return {
      conservative:{
        eggsPerBatchG:bounded(a.eggsPerBatchG*0.8), batchesPerMonth:Math.max(1,Math.floor(a.batchesPerMonth*0.75)),
        driedRecovery:bounded(a.driedRecovery*0.85,0,100), frassSalePricePerKg:bounded(a.frassSalePricePerKg*0.75),
        frassSalesUtilization:bounded(Math.min(a.frassSalesUtilization*0.5,35),0,100), driedLarvaePricePerKg:bounded(a.driedLarvaePricePerKg*0.9),
        salesUtilization:bounded(a.salesUtilization*0.75,0,100), operationalRampMonths:Math.max(1,Math.ceil(a.operationalRampMonths*1.5)),
        feedstockCostPerKg:bounded(a.feedstockCostPerKg*1.15), minimumProductionFte:Math.max(1,Math.ceil(a.minimumProductionFte)),
        monthlyCostPerAddedFte:bounded(a.monthlyCostPerAddedFte*1.1),
      },
      upside:{
        eggsPerBatchG:bounded(a.eggsPerBatchG*1.1), batchesPerMonth:Math.max(1,Math.ceil(a.batchesPerMonth*1.1)),
        driedRecovery:bounded(a.driedRecovery*1.08,0,100), frassSalePricePerKg:bounded(a.frassSalePricePerKg*1.1),
        frassSalesUtilization:bounded(a.frassSalesUtilization*1.1,0,100), driedLarvaePricePerKg:bounded(a.driedLarvaePricePerKg*1.08),
        salesUtilization:bounded(a.salesUtilization*1.08,0,100), operationalRampMonths:Math.max(1,Math.floor(a.operationalRampMonths*0.75)),
        feedstockCostPerKg:bounded(a.feedstockCostPerKg*0.95), minimumProductionFte:Math.max(1,Math.floor(a.minimumProductionFte)),
        monthlyCostPerAddedFte:bounded(a.monthlyCostPerAddedFte),
      },
    };
  }

  function scenarioCaseAnalysis(raw = {}, overrides = {}, months = 24) {
    const base = { ...DEFAULTS, ...raw };
    const assumptions = { ...base, ...overrides };
    const baseResult = calculate(base);
    const setups = baseResult.planned.containers;
    const operation = scenario(assumptions,setups);
    return { ...cashTimelineForOperation(assumptions,operation,months), assumptions, setups, operation };
  }

  function investmentReturnTimeline(s,a) {
    const fundingRequired=positive(s.fundingRequired||cashTimelineForOperation(a,s).requiredCapital);
    const rampMonths = Math.max(0, positive(a.rampUpMonths));
    const rampProfitBeforeTax = s.rampEbitda - s.monthlyDepreciation - s.monthlyInterest;
    const rampTaxableProfit = Math.max(0,rampProfitBeforeTax) * (1-rate(a.article5cIncomeExemption));
    const rampIncomeTax = rampTaxableProfit * rate(a.incomeTaxRate);
    const rampCashReturn = rampProfitBeforeTax - rampIncomeTax + s.monthlyDepreciation;
    const steadyCashReturn = s.netProfit + s.monthlyDepreciation;
    const rampContribution = rampCashReturn * rampMonths;
    let paybackMonths = null;
    if (fundingRequired <= 0) paybackMonths = 0;
    else if (rampCashReturn > 0 && rampContribution >= fundingRequired) paybackMonths = fundingRequired / rampCashReturn;
    else if (steadyCashReturn > 0) paybackMonths = rampMonths + Math.max(0,fundingRequired-rampContribution) / steadyCashReturn;
    const horizonYears = Math.max(5,Math.min(15,Math.ceil((paybackMonths == null ? 48 : paybackMonths) / 12) + 1));
    const horizonMonths = horizonYears * 12;
    const cumulativeAt = month => -fundingRequired + rampCashReturn * Math.min(month,rampMonths) + steadyCashReturn * Math.max(0,month-rampMonths);
    const points = Array.from({ length:horizonMonths+1 },(_,month)=>({ month, value:cumulativeAt(month) }));
    return { rampMonths, rampCashReturn, steadyCashReturn, paybackMonths, horizonYears, horizonMonths, points, cumulativeAt };
  }

  function financialGrowthForecast(s,a,months=24) {
    const netSaleRate=1-rate(a.retailReturnRatePercent);
    const growthRate=Math.max(-0.99,n(a.retailMonthlyGrowthPercent)/100);
    const committedMonthlyCosts=s.facilityRent+s.overhead+s.reliabilityCosts+positive(a.marketingMonthlyBudget);
    const rampableMonthlyCosts=s.payroll+s.containerOpex+s.feedingRoomOpex+s.maintenanceReserve;
    const rampMonths=Math.max(1,Math.round(positive(a.operationalRampMonths)));
    const setupMonths=Math.max(1,Math.ceil(s.criticalPathWeeks/(52/12)));
    const preOpeningMonthlyExpenses=(committedMonthlyCosts+rampableMonthlyCosts)*rate(a.preOpeningOperatingCostPercent);
    return Array.from({length:Math.max(1,Math.round(months))},(_,index)=>{
      // Ramp commercial demand from its starting level to the selected plan's
      // full saleable output by the selected forecast-ramp month, then hold it.
      // The growth assumption controls the curve's shape within that duration.
      const productionMonth=Math.max(0,index+1-setupMonths);
      const phase=productionMonth?(productionMonth<=rampMonths?"Ramp-up":"Steady operations"):(index+1===setupMonths?"Commissioning":"Setup");
      const demandRampIndex=Math.min(Math.max(0,productionMonth-1),rampMonths-1);
      const demandRampEnd=rampMonths-1;
      const compoundedProgressDenominator=Math.pow(1+growthRate,demandRampEnd)-1;
      const demandProgress=demandRampEnd===0 ? 1 : compoundedProgressDenominator
        ? (Math.pow(1+growthRate,demandRampIndex)-1)/compoundedProgressDenominator
        : demandRampIndex/demandRampEnd;
      const driedLarvaeStartingDemandKg=positive(a.driedLarvaeStartingMonthlyDemandKg);
      const frassStartingDemandKg=positive(a.frassStartingMonthlyDemandKg);
      const driedLarvaeTargetDemandKg=Math.max(driedLarvaeStartingDemandKg,s.driedLarvaeCapacityKg*rate(a.salesUtilization));
      const frassTargetDemandKg=Math.max(frassStartingDemandKg,s.frassKg*rate(a.frassSalesUtilization));
      const driedLarvaeDemandKg=productionMonth?driedLarvaeStartingDemandKg+(driedLarvaeTargetDemandKg-driedLarvaeStartingDemandKg)*demandProgress:0;
      const frassDemandKg=productionMonth?frassStartingDemandKg+(frassTargetDemandKg-frassStartingDemandKg)*demandProgress:0;
      const operationalRamp=productionMonth?Math.min(1,productionMonth/rampMonths):0;
      const availableDriedLarvaeKg=s.driedLarvaeCapacityKg*operationalRamp;
      const availableFrassKg=s.frassKg*operationalRamp;
      const driedLarvaeFulfilledKg=Math.min(driedLarvaeDemandKg,availableDriedLarvaeKg*rate(a.salesUtilization));
      const frassFulfilledKg=Math.min(frassDemandKg,availableFrassKg*rate(a.frassSalesUtilization));
      const driedLarvaeSoldKg=driedLarvaeFulfilledKg*netSaleRate;
      const frassSoldKg=frassFulfilledKg*netSaleRate;
      const driedUtilization=s.driedLarvaeCapacityKg?driedLarvaeFulfilledKg/(s.driedLarvaeCapacityKg*rate(a.salesUtilization)||1):0;
      const frassUtilization=s.frassKg?frassFulfilledKg/(s.frassKg*rate(a.frassSalesUtilization)||1):0;
      const utilization=Math.max(driedUtilization,frassUtilization);
      let retailRevenue=driedLarvaeSoldKg*positive(a.driedLarvaePricePerKg);
      let frassRevenue=frassSoldKg*positive(a.frassSalePricePerKg);
      let revenue=retailRevenue+frassRevenue;
      let expenses=productionMonth?committedMonthlyCosts+rampableMonthlyCosts*operationalRamp+s.feedCost*utilization+s.frassHandlingCost*utilization+(driedLarvaeSoldKg+frassSoldKg)*positive(a.retailPackagingCostPerKg)+revenue*(rate(a.retailChannelFeePercent)+rate(a.marketingRevenuePercent))+s.electricityCost*utilization+s.waterCost*utilization:preOpeningMonthlyExpenses;
      let ebitda=revenue-expenses;
      // Financing is applied by investorPlanTimeline so the selected structure is
      // the single source of truth for interest and investor cash outflows.
      let profitBeforeTax=ebitda-(productionMonth?s.monthlyDepreciation:0);
      let taxableProfit=Math.max(0,profitBeforeTax)*(1-rate(a.article5cIncomeExemption));
      let tax=taxableProfit*rate(a.incomeTaxRate);
      let netProfit=profitBeforeTax-tax;
      return {month:index+1,phase,productionMonth,driedLarvaeDemandKg,frassDemandKg,availableDriedLarvaeKg,availableFrassKg,driedLarvaeFulfilledKg,frassFulfilledKg,driedLarvaeSoldKg,frassSoldKg,operationalRamp,retailRevenue,frassRevenue,revenue,expenses,ebitda,profitBeforeTax,taxableProfit,tax,netProfit,availableCash:Math.max(0,netProfit+(productionMonth?s.monthlyDepreciation:0)),driedLarvaeShortfallKg:Math.max(0,driedLarvaeDemandKg-driedLarvaeFulfilledKg),frassShortfallKg:Math.max(0,frassDemandKg-frassFulfilledKg)};
    });
  }

  function investorPlanTimeline(s,a) {
    const format = value => new Intl.NumberFormat(undefined,{maximumFractionDigits:1}).format(positive(value));
    const type = ["equity","loan","revenueShare"].includes(a.investmentType) ? a.investmentType : "equity";
    const principal = positive(s.fundingRequired||cashTimelineForOperation(a,s).requiredCapital);
    const rampMonths = Math.max(1,Math.round(positive(a.operationalRampMonths)));
    let label, summary, terms, monthlyRamp = 0, monthlySteady = 0, contractualMonths = null, targetReturn = null;
    const cashFlows = [];
    let investorExitValue=0;
    if (type === "loan") contractualMonths=Math.max(1,Math.round(positive(a.investmentLoanTermYears)*12));
    else if (type === "equity") contractualMonths=Math.max(1,Math.round(positive(a.equityExitYear)*12));
    const financialMonths=Math.max(360,contractualMonths||0);
    const financialForecast=financialGrowthForecast(s,a,financialMonths);
    const financingInterest = Array(financialForecast.length).fill(0);
    if (type === "loan") {
      label = "Term loan";
      const monthlyRate = rate(a.investmentLoanInterestRate)/12;
      const payment = principal ? (monthlyRate ? principal*monthlyRate/(1-Math.pow(1+monthlyRate,-contractualMonths)) : principal/contractualMonths) : 0;
      monthlyRamp = monthlySteady = payment;
      targetReturn = payment*contractualMonths;
      summary = `The investor lends the required capital and receives fixed monthly principal-and-interest payments for ${format(a.investmentLoanTermYears)} years.`;
      terms = [["Capital advanced",principal],["Annual interest",`${format(a.investmentLoanInterestRate)}%`],["Term",`${format(a.investmentLoanTermYears)} years`],["Monthly payment",payment],["Total contractual repayment",targetReturn]];
      let balance=principal;
      for (let month=1; month<=contractualMonths; month+=1) {
        const interest=balance*monthlyRate;
        const principalPaid=Math.min(balance,Math.max(0,payment-interest));
        financingInterest[month-1]=interest;
        cashFlows.push(payment);
        balance=Math.max(0,balance-principalPaid);
      }
    } else if (type === "revenueShare") {
      label = "Revenue-share financing";
      targetReturn = principal*positive(a.revenueShareCapMultiple);
      monthlyRamp = financialForecast[0].revenue*rate(a.revenueSharePercent);
      monthlySteady = s.revenue*rate(a.revenueSharePercent);
      summary = `The investor receives ${format(a.revenueSharePercent)}% of monthly revenue until total payments reach ${format(a.revenueShareCapMultiple)}× the original investment.`;
      terms = [["Capital advanced",principal],["Revenue share",`${format(a.revenueSharePercent)}%`],["Repayment cap",targetReturn],["Ramp payment / month",monthlyRamp],["Steady payment / month",monthlySteady]];
      let paid=0;
      for (let month=1; month<=financialForecast.length && paid<targetReturn; month+=1) { const due=financialForecast[month-1].revenue*rate(a.revenueSharePercent); const payment=Math.min(due,Math.max(0,targetReturn-paid)); cashFlows.push(payment); paid+=payment; }
      contractualMonths = cashFlows.length;
    } else {
      label = "Equity investment";
      const ownership = rate(a.equityOwnershipPercent), distribution = rate(a.equityDistributionPercent);
      monthlyRamp = financialForecast[0].availableCash*distribution*ownership;
      monthlySteady = Math.max(0,s.netProfit+s.monthlyDepreciation)*distribution*ownership;
      const exitMonth=financialForecast[contractualMonths-1];
      const exitBusinessValue = Math.max(0,exitMonth.ebitda*12*positive(a.equityExitEbitdaMultiple));
      investorExitValue = exitBusinessValue*ownership;
      summary = `The investor receives ${format(a.equityOwnershipPercent)}% ownership, participates in cash distributions, and is shown an illustrative exit in year ${format(a.equityExitYear)}.`;
      terms = [["Capital invested",principal],["Ownership offered",`${format(a.equityOwnershipPercent)}%`],["Cash distributed by company",`${format(a.equityDistributionPercent)}%`],["Illustrative exit",`Year ${format(a.equityExitYear)}`],["Exit valuation",`${format(a.equityExitEbitdaMultiple)}× annual EBITDA`],["Investor exit value",investorExitValue]];
      for (let month=1; month<=contractualMonths; month+=1) cashFlows.push(financialForecast[month-1].availableCash*distribution*ownership+(month===contractualMonths?investorExitValue:0));
      targetReturn = cashFlows.reduce((sum,value)=>sum+value,0);
    }
    financialForecast.forEach((item,index)=>{
      item.financingInterest=financingInterest[index]||0;
      const depreciation=item.productionMonth?s.monthlyDepreciation:0;
      item.depreciation=depreciation;
      item.profitBeforeTax=item.ebitda-depreciation-item.financingInterest;
      item.taxableProfit=Math.max(0,item.profitBeforeTax)*(1-rate(a.article5cIncomeExemption));
      item.tax=item.taxableProfit*rate(a.incomeTaxRate);
      item.netProfit=item.profitBeforeTax-item.tax;
      item.cashBeforeInvestorPayment=item.netProfit+depreciation;
      item.availableCash=Math.max(0,item.cashBeforeInvestorPayment);
      item.investorPayment=cashFlows[index]||0;
      item.investorPaymentCoverage=item.investorPayment>0?item.availableCash/item.investorPayment:null;
      item.retainedCash=item.cashBeforeInvestorPayment-item.investorPayment;
    });
    let cumulative=-principal, paybackMonths=null;
    const points=[{month:0,value:cumulative}];
    cashFlows.forEach((flow,index)=>{ const before=cumulative; cumulative+=flow; const month=index+1; if (paybackMonths==null && cumulative>=0) paybackMonths=flow>0 ? month-1+(-before/flow) : month; points.push({month,value:cumulative}); });
    const horizonYears=Math.max(5,Math.min(30,Math.ceil(Math.max(contractualMonths || 0,paybackMonths || 0)/12)+1));
    const horizonMonths=horizonYears*12;
    while (points.length<=horizonMonths) points.push({month:points.length,value:cumulative});
    return { type,label,summary,terms,principal,monthlyRamp,monthlySteady,targetReturn,contractualMonths,paybackMonths,horizonYears,horizonMonths,points:points.slice(0,horizonMonths+1),cashFlows,financialForecast:financialForecast.slice(0,24) };
  }

  function analyzeBottlenecks(result) {
    const { assumptions:a, affordable:s } = result;
    if (!s.containers) {
      return {
        primary:{
          name:"Available investment",
          utilization:100,
          headroom:0,
          detail:`€${Math.round(result.gapToNext).toLocaleString()} additional funding is required for the first breeding unit.`,
          action:{ key:"investment", value:Math.ceil(result.next.fundingRequired), label:`Set investment to €${Math.ceil(result.next.fundingRequired).toLocaleString()}` },
        },
        resources:[],
        expansion:{
          name:"Available investment",
          constrained:true,
          detail:`The first breeding unit requires €${Math.round(result.gapToNext).toLocaleString()} more.`,
          resolutions:[
            `Add at least €${Math.ceil(result.gapToNext).toLocaleString()} to fund the first breeding unit.`,
            "Reduce capex, runway, working capital, or contingency only if the operational risk remains acceptable.",
          ],
          action:{ key:"investment", value:Math.ceil(result.next.fundingRequired), label:`Fund first breeding unit at €${Math.ceil(result.next.fundingRequired).toLocaleString()}` },
        },
      };
    }
    const dryerCapacity = s.dryers * s.dryerMonthlyCapacityKg + s.backupDryingCapacityKg;
    const sifterPlannedCapacity = s.sifters * s.sifterPlannedCapacityKg;
    const feedingRoomCapacity = s.feedingRooms * s.feedingRoomEffectiveCapacityKg;
    const workforceCapacity = s.fte * positive(a.preparedFeedPerStaffHourKg) * positive(a.productiveHoursPerFte);
    const staffedHoursCapacity = s.fte * positive(a.productiveHoursPerFte);
    const requiredCoveredShiftHours = s.scheduledShiftHours * (1+rate(a.absenceCoveragePercent));
    const targetUtilization = 0.85;
    const dryerHoursAtTarget = s.dryers && positive(a.dryerWetThroughputKgHour)
      ? Math.max(0,s.wetLarvaeKg-s.backupDryingCapacityKg) / (s.dryers * positive(a.dryerWetThroughputKgHour) * rate(a.dryerAvailabilityPercent) * s.consecutiveMonthFactor * targetUtilization) + positive(a.dryerCleaningMaintenanceHoursMonth) : 0;
    const feedRateAtTarget = s.fte && positive(a.productiveHoursPerFte)
      ? s.preparedFeedKg / (s.fte * positive(a.productiveHoursPerFte) * targetUtilization) : 0;
    const workforceHoursAtTarget = s.fte && positive(a.preparedFeedPerStaffHourKg)
      ? s.preparedFeedKg / (s.fte * positive(a.preparedFeedPerStaffHourKg) * targetUtilization) : 0;
    const resources = [
      {
        key:"sifter",
        name:"Sifter capacity",
        utilization:sifterPlannedCapacity > 0 ? s.sifterLoadKg / sifterPlannedCapacity * 100 : 100,
        headroom:Math.max(0, sifterPlannedCapacity - s.sifterLoadKg),
        headroomLabel:"sifting load",
        detail:`${s.sifters} sifter${s.sifters === 1 ? "" : "s"} × ${positive(a.sifterThroughputKgHour).toLocaleString()} kg/hour × ${positive(a.sifterHoursMonth).toLocaleString()} hours/month; planned maximum ${positive(a.sifterTargetUtilization).toLocaleString()}%`,
        why:`The combined wet-larvae and frass separation load is ${Math.round(s.sifterLoadKg).toLocaleString()} kg/month. Sifter quantity is automatically increased so planned utilization does not exceed ${positive(a.sifterTargetUtilization).toLocaleString()}%.`,
        resolutions:[
          `Add a sifter before utilization exceeds the ${positive(a.sifterTargetUtilization).toLocaleString()}% planning limit.`,
          "Increase operating hours only after confirming cleaning, changeover, maintenance, and staffing time.",
          "Validate supplier throughput using the actual moisture, particle size, screen, and separation-quality requirement.",
        ],
        action:null,
      },
      {
        key:"feedingRooms",
        name:"Feeding-room grow-out capacity",
        utilization:feedingRoomCapacity > 0 ? s.preparedFeedKg / feedingRoomCapacity * 100 : 100,
        headroom:Math.max(0, feedingRoomCapacity - s.preparedFeedKg),
        headroomLabel:"prepared feed",
        detail:`${s.feedingRooms} room${s.feedingRooms === 1 ? "" : "s"} × ${positive(a.feedingRoomPreparedFeedCapacityKgMonth).toLocaleString()} kg nameplate × ${positive(a.feedingRoomTargetUtilization).toLocaleString()}% planning ceiling × ${positive(a.consecutiveMonthThroughputPercent).toLocaleString()}% consecutive-month factor`,
        why:`Egg output creates ${Math.round(s.preparedFeedKg).toLocaleString()} kg/month of prepared feed demand. Effective room capacity includes operating headroom and repeatable-month performance.`,
        resolutions:[
          "Add feeding-room capacity before increasing breeder egg output.",
          "Increase safe tray density or tray turns only after validating survival, temperature, humidity, and labor effects.",
          "Reduce egg batches until grow-out space, racks, trays, ventilation, and handling capacity are commissioned.",
        ],
        action:null,
      },
      {
        key:"dryer",
        name:"Dryer throughput",
        utilization:dryerCapacity > 0 ? s.wetLarvaeKg / dryerCapacity * 100 : 100,
        headroom:Math.max(0, dryerCapacity - s.wetLarvaeKg),
        headroomLabel:"wet larvae",
        detail:`${s.dryers} dryer${s.dryers === 1 ? "" : "s"} × ${positive(a.dryerWetThroughputKgHour).toLocaleString()} kg/hour × ${s.dryerProductiveHoursMonth.toLocaleString()} productive hours × ${positive(a.dryerAvailabilityPercent).toLocaleString()}% availability`,
        why:`The dryer must process ${Math.round(s.wetLarvaeKg).toLocaleString()} kg of wet larvae against ${Math.round(dryerCapacity).toLocaleString()} kg of availability-adjusted capacity, including ${Math.round(s.backupDryingCapacityKg).toLocaleString()} kg backup capacity.`,
        resolutions:[
          `Run the existing dryer about ${Math.ceil(dryerHoursAtTarget).toLocaleString()} hours/month to restore 15% operating headroom.`,
          `Add one dryer to gain ${Math.round(s.dryerMonthlyCapacityKg).toLocaleString()} kg/month of wet-input capacity.`,
          "Increase hourly throughput through larger equipment, shorter loading cycles, or better moisture removal before drying.",
        ],
        action:{ key:"dryerHoursMonth", value:Math.ceil(dryerHoursAtTarget), label:`Set dryer time to ${Math.ceil(dryerHoursAtTarget).toLocaleString()} hours/month` },
      },
      {
        key:"workforce",
        name:"Feed-handling workforce",
        utilization:workforceCapacity > 0 ? s.preparedFeedKg / workforceCapacity * 100 : 100,
        headroom:Math.max(0, workforceCapacity - s.preparedFeedKg),
        headroomLabel:"prepared feed",
        detail:`${s.fte} FTE × ${positive(a.productiveHoursPerFte).toLocaleString()} hours × ${positive(a.preparedFeedPerStaffHourKg).toLocaleString()} kg/hour`,
        why:`The team must handle ${Math.round(s.preparedFeedKg).toLocaleString()} kg of prepared feed against ${Math.round(workforceCapacity).toLocaleString()} kg of monthly handling capacity.`,
        resolutions:[
          `Add one production FTE, providing about ${Math.round(positive(a.preparedFeedPerStaffHourKg) * positive(a.productiveHoursPerFte)).toLocaleString()} kg/month of additional handling capacity.`,
          `Raise handling productivity from ${positive(a.preparedFeedPerStaffHourKg).toLocaleString()} to about ${Math.ceil(feedRateAtTarget).toLocaleString()} kg/staff-hour to restore 15% headroom.`,
          `Increase productive time from ${positive(a.productiveHoursPerFte).toLocaleString()} to about ${Math.ceil(workforceHoursAtTarget).toLocaleString()} hours/FTE/month, or automate mixing, dosing, loading, and tray movement.`,
        ],
        action:{ key:"minimumProductionFte", value:s.fte + 1, label:"Add 1 production FTE" },
      },
      {
        key:"shiftCoverage",
        name:"Shift and absence coverage",
        utilization:staffedHoursCapacity > 0 ? requiredCoveredShiftHours / staffedHoursCapacity * 100 : 100,
        headroom:Math.max(0,staffedHoursCapacity-requiredCoveredShiftHours),
        headroomLabel:"staff-hours",
        detail:`${s.fte} FTE × ${positive(a.productiveHoursPerFte).toLocaleString()} productive hours; ${positive(a.minimumOperatorsPerShift).toLocaleString()} operators × ${positive(a.productionShiftsPerDay).toLocaleString()} shift/day × ${positive(a.productionDaysPerMonth).toLocaleString()} days × ${positive(a.shiftHours).toLocaleString()} hours plus ${positive(a.absenceCoveragePercent).toLocaleString()}% cover`,
        why:"Staffing must cover every scheduled production shift as well as leave and absence without relying on a single operator.",
        resolutions:[
          "Cross-train at least one relief operator for drying, feeding, hygiene and quality checks.",
          "Add FTE or reduce scheduled shifts if covered shift-hours exceed funded productive hours.",
          "Document call-out, weekend, maintenance and emergency coverage in the operating roster.",
        ],
        action:{ key:"minimumProductionFte", value:s.fte + 1, label:"Add 1 production FTE" },
      },
    ].sort((left,right) => right.utilization - left.utilization);
    return {
      primary:resources[0],
      resources,
      expansion:{
        name:result.gapToNext > 0 ? "Available investment" : "No funding constraint",
        constrained:result.gapToNext > 0,
        detail:result.gapToNext > 0 ? `The next breeding unit requires €${Math.round(result.gapToNext).toLocaleString()} more.` : "The current investment can fund another breeding unit.",
        resolutions:result.gapToNext > 0 ? [
          `Add at least €${Math.ceil(result.gapToNext).toLocaleString()} to fund the next breeding unit under the current assumptions.`,
          "Reduce equipment capex, funded runway, working capital, or contingency only if the operational risk remains acceptable.",
          "Improve utilization or yield in the current setup before adding another breeding unit.",
        ] : ["No funding action is required for the next breeding unit."],
        action:result.gapToNext > 0 ? { key:"investment", value:Math.ceil(result.next.fundingRequired), label:`Fund next breeding unit at €${Math.ceil(result.next.fundingRequired).toLocaleString()}` } : null,
      },
    };
  }

  function mount() {
    if (typeof document === "undefined") return;
    const form = document.getElementById("scaleAssumptionsForm");
    if (!form || form.dataset.ready) return;
    form.dataset.ready = "true";
    const money = new Intl.NumberFormat(undefined,{style:"currency",currency:"EUR",maximumFractionDigits:0});
    const unitMoney = new Intl.NumberFormat(undefined,{style:"currency",currency:"EUR",minimumFractionDigits:2,maximumFractionDigits:2});
    const number = new Intl.NumberFormat(undefined,{maximumFractionDigits:1});
    const escape = value => String(value).replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
    const fmtMoney = value => money.format(n(value));
    const fmtUnitMoney = value => unitMoney.format(n(value));
    const fmtKg = value => `${number.format(n(value))} kg`;
    const read = () => { try { const stored={ ...DEFAULTS, ...JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") }; stored.investment=wholeEuro(stored.investment); return stored; } catch (_) { return { ...DEFAULTS }; } };
    let values = read();
    let retailActuals = window.grubzScalePlanningRetailActuals || null;
    let saveTimer = null;
    let saveRevision = 0;
    let locallyEditedSinceLoadStarted = false;
    let salesOutputMode = "revenue";
    const SCENARIO_STORAGE_KEY = "grubz-scale-planning-scenario-cases";
    let selectedScenarioCase = "base";
    let scenarioOverrides = (() => { try { return JSON.parse(localStorage.getItem(SCENARIO_STORAGE_KEY) || "{}"); } catch (_) { return {}; } })();
    const googleSheetSnapshot = () => window.GrubzScalePlanningSheets?.buildSnapshot(window.GrubzScalePlanning, { ...values, scenarioCases:scenarioOverrides }, retailActuals) || null;

    const status = (message, ok = true) => {
      const element = document.getElementById("scalePlanningStatus");
      if (!element) return;
      element.className = `text-sm ${ok ? "text-zinc-500" : "text-red-700"}`;
      element.textContent = message;
    };
    const saveToFirebase = async () => {
      if (typeof window.grubzScalePlanningApi !== "function" || !window.grubzAdminReady) {
        status("Saved in this browser; waiting for Firebase connection.");
        return;
      }
      const revision = ++saveRevision;
      status("Saving to Firebase…");
      try {
        const data = await window.grubzScalePlanningApi({ method:"PATCH", body:JSON.stringify({ scalePlanning:{ ...values, scenarioCases:scenarioOverrides }, scalePlanningSheetSnapshot:googleSheetSnapshot() }) });
        if (revision === saveRevision) status(data.googleSheetSync?.ok === false ? `Saved to Firebase, but Google Sheet sync failed: ${data.googleSheetSync.error}` : "Saved to Firebase and synced to Google Sheets.", data.googleSheetSync?.ok !== false);
      } catch (error) {
        if (revision === saveRevision) status(`Saved in this browser, but Firebase sync failed: ${error.message || "Unknown error"}`, false);
      }
    };
    const scheduleFirebaseSave = () => {
      clearTimeout(saveTimer);
      status("Saving changes…");
      saveTimer = setTimeout(saveToFirebase, 650);
    };
    const syncGoogleSheetNow = async () => window.grubzScalePlanningApi({ method:"POST", body:JSON.stringify({ action:"syncScalePlanningGoogleSheet", scalePlanningSheetSnapshot:googleSheetSnapshot() }) });
    const loadFromFirebase = async () => {
      if (typeof window.grubzScalePlanningApi !== "function" || !window.grubzAdminReady) return;
      status("Loading assumptions from Firebase…");
      try {
        const data = await window.grubzScalePlanningApi();
        if (data.scalePlanning && typeof data.scalePlanning === "object") {
          if (locallyEditedSinceLoadStarted) {
            status("Kept newer browser changes; syncing them to Firebase.");
            scheduleFirebaseSave();
            return;
          }
          values = { ...DEFAULTS, ...data.scalePlanning };
          scenarioOverrides = data.scalePlanning.scenarioCases && typeof data.scalePlanning.scenarioCases === "object" ? data.scalePlanning.scenarioCases : scenarioOverrides;
          localStorage.setItem(SCENARIO_STORAGE_KEY,JSON.stringify(scenarioOverrides));
          values.investment = wholeEuro(values.investment);
          syncInputs();
          render();
          if (retailActuals) applyRetailActuals(retailActuals);
          status("Loaded from Firebase; syncing Google Sheets…");
          await syncGoogleSheetNow();
          status("Loaded from Firebase and synced to Google Sheets.");
        } else {
          await saveToFirebase();
        }
      } catch (error) {
        status(`Using assumptions saved in this browser; Firebase load failed: ${error.message || "Unknown error"}`, false);
      }
    };

    const card = (label,value,hint="",tone="") => {
      const tones = {
        revenue:{ color:"#16a34a", background:"#f0fdf4" },
        ebitda:{ color:"#2563eb", background:"#eff6ff" },
        profit:{ color:"#7c3aed", background:"#f5f3ff" },
      };
      const selected = tones[tone];
      const panelStyle = selected ? ` style="border-color:${selected.color};border-left-width:4px;background:${selected.background}"` : "";
      const valueStyle = selected ? ` style="color:${selected.color}"` : "";
      return `<div class="panel p-4"${panelStyle}><div class="text-xs font-bold uppercase tracking-wide text-zinc-500">${escape(label)}</div><div class="mt-1 text-2xl font-extrabold"${valueStyle}>${escape(value)}</div>${hint ? `<div class="mt-1 text-xs text-zinc-500">${escape(hint)}</div>` : ""}</div>`;
    };
    const productCostCard = (label,value,hint,product,imageUrl) => `<div class="panel flex min-h-36 items-center gap-4 overflow-hidden p-4"><img src="${escape(imageUrl)}" alt="${escape(product)}" class="h-28 w-28 shrink-0 rounded-xl bg-white object-contain p-1"><div class="min-w-0"><div class="text-xs font-bold uppercase tracking-wide text-zinc-500">${escape(label)}</div><div class="mt-1 text-sm font-extrabold text-zinc-700">${escape(product)}</div><div class="mt-1 text-2xl font-extrabold">${escape(value)}</div><div class="mt-1 text-xs text-zinc-500">${escape(hint)}</div></div></div>`;
    const line = (label,value,strong=false) => `<div class="flex items-center justify-between gap-4 px-4 py-2.5 ${strong ? "bg-zinc-50 font-extrabold" : ""}"><span>${escape(label)}</span><span class="tabular-nums text-right">${escape(value)}</span></div>`;
    const formulaLine = (label,formula,result) => `<div class="rounded-lg border border-zinc-200 p-3"><div class="font-bold">${escape(label)}</div><div class="mt-1 text-xs text-zinc-500">${escape(formula)}</div><div class="mt-1 text-lg font-extrabold">${escape(result)}</div></div>`;

    async function downloadScenarioPdf(setups) {
      const JsPdf = window.jspdf?.jsPDF;
      if (!JsPdf) throw new Error("PDF generator is not available. Refresh the page and try again.");
      const s = scenario(values, setups);
      const reportCashPlan = cashTimelineForOperation(values, s);
      const reportResult = calculate(values);
      const reportBottlenecks = analyzeBottlenecks({ ...reportResult, affordable:s });
      const reportReturnTimeline = investorPlanTimeline(s,values);
      s.fundingRequired = reportCashPlan.requiredCapital;
      s.totalFunding = reportCashPlan.requiredCapital;
      const doc = new JsPdf({ unit:"mm", format:"a4" });
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const left = 16;
      const right = 16;
      const valueX = 128;
      const brand = { brown:[15,23,42], amber:[37,99,235], cream:[239,246,255], green:[13,148,136], ink:[15,23,42], muted:[100,116,139], line:[203,213,225] };
      let logo = null;
      try {
        const response = await fetch("/images/grubz-icon-80.png");
        if (response.ok) {
          const blob = await response.blob();
          logo = await new Promise((resolve,reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = reject;
            reader.readAsDataURL(blob);
          });
        }
      } catch (_) { /* The report remains usable if the logo cannot be loaded. */ }
      let y = 50;
      const continuationHeader = () => {
        doc.setFillColor(...brand.brown);
        doc.rect(0, 0, pageWidth, 12, "F");
        doc.setFont("helvetica", "bold");
        doc.setFontSize(8);
        doc.setTextColor(255,255,255);
        doc.text("GRUBZ", left, 7.5);
        doc.setFont("helvetica", "normal");
        doc.text("INVESTOR SCALE PLANNING REPORT", pageWidth - right, 7.5, { align:"right" });
        y = 20;
      };
      const ensureSpace = height => {
        if (y + height <= pageHeight - 20) return;
        doc.addPage();
        continuationHeader();
      };
      const section = title => {
        ensureSpace(14);
        y += 3;
        doc.setFillColor(...brand.cream);
        doc.rect(left, y - 5, pageWidth - left - right, 9, "F");
        doc.setFillColor(...brand.amber);
        doc.rect(left, y - 5, 2, 9, "F");
        doc.setFont("helvetica", "bold");
        doc.setFontSize(11);
        doc.setTextColor(...brand.brown);
        doc.text(title, left + 5, y + 1);
        y += 9;
      };
      let rowIndex = 0;
      const row = (label,value) => {
        doc.setFontSize(9);
        const labelLines = doc.splitTextToSize(String(label), valueX - left - 8);
        const valueLines = doc.splitTextToSize(String(value), pageWidth - valueX - right);
        const rowHeight = Math.max(6, Math.max(labelLines.length, valueLines.length) * 4.5 + 1.5);
        ensureSpace(rowHeight);
        if (rowIndex++ % 2) {
          doc.setFillColor(250,250,250);
          doc.rect(left, y - 4, pageWidth - left - right, rowHeight, "F");
        }
        doc.setFont("helvetica", "normal");
        doc.setTextColor(...brand.muted);
        doc.text(labelLines, left, y);
        doc.setFont("helvetica", "bold");
        doc.setTextColor(...brand.ink);
        doc.text(valueLines, valueX, y, { align:"left" });
        y += rowHeight;
      };
      const chartTitle = (title,subtitle="") => {
        doc.setFont("helvetica", "bold");
        doc.setFontSize(10);
        doc.setTextColor(...brand.ink);
        doc.text(title, left, y);
        if (subtitle) {
          doc.setFont("helvetica", "normal");
          doc.setFontSize(7);
          doc.setTextColor(...brand.muted);
          doc.text(subtitle, pageWidth - right, y, { align:"right" });
        }
        y += 6;
      };
      const barChart = (title,items,formatter=fmtMoney) => {
        const height = 13 + items.length * 10;
        ensureSpace(height);
        chartTitle(title);
        const max = Math.max(1, ...items.map(item => Math.abs(item.value)));
        const labelWidth = 48;
        const chartWidth = pageWidth - left - right - labelWidth - 30;
        items.forEach((item,index) => {
          const rowY = y + index * 10;
          doc.setFont("helvetica", "normal");
          doc.setFontSize(7.5);
          doc.setTextColor(...brand.muted);
          doc.text(item.label, left, rowY + 4);
          doc.setFillColor(244,244,245);
          doc.roundedRect(left + labelWidth, rowY, chartWidth, 5, 1.5, 1.5, "F");
          const width = Math.max(1, chartWidth * Math.abs(item.value) / max);
          doc.setFillColor(...(item.color || brand.amber));
          doc.roundedRect(left + labelWidth, rowY, width, 5, 1.5, 1.5, "F");
          doc.setFont("helvetica", "bold");
          doc.setTextColor(...brand.ink);
          doc.text(formatter(item.value), pageWidth - right, rowY + 4, { align:"right" });
        });
        y += items.length * 10 + 5;
      };
      const stackedBar = (title,items,total) => {
        const legendRows = Math.ceil(items.length / 2);
        ensureSpace(25 + legendRows * 7);
        chartTitle(title, `${fmtMoney(total)} total funding`);
        const x = left;
        const width = pageWidth - left - right;
        let offset = 0;
        items.forEach(item => {
          const segment = total > 0 ? width * item.value / total : 0;
          if (segment > 0) {
            doc.setFillColor(...item.color);
            doc.rect(x + offset, y, segment, 10, "F");
            offset += segment;
          }
        });
        y += 16;
        items.forEach((item,index) => {
          const col = index % 2;
          const rowNo = Math.floor(index / 2);
          const itemX = left + col * ((pageWidth - left - right) / 2);
          const itemY = y + rowNo * 7;
          doc.setFillColor(...item.color);
          doc.rect(itemX, itemY - 3, 3, 3, "F");
          doc.setFont("helvetica", "normal");
          doc.setFontSize(7);
          doc.setTextColor(...brand.muted);
          doc.text(`${item.label}  ${fmtMoney(item.value)}  (${total ? number.format(item.value / total * 100) : 0}%)`, itemX + 5, itemY);
        });
        y += legendRows * 7 + 6;
      };
      const productionFlow = () => {
        ensureSpace(44);
        chartTitle("Production and revenue engine", "Monthly capacity at selected scale");
        const boxes = [
          ["EGGS",`${number.format(s.totalEggsPerBatchG * values.batchesPerMonth)} g`],
          ["PREPARED FEED",fmtKg(s.preparedFeedKg)],
          ["WET LARVAE",fmtKg(s.wetLarvaeKg)],
          ["DRIED SOLD",fmtKg(s.driedLarvaeKg)],
          ["REVENUE",fmtMoney(s.revenue)],
        ];
        const gap = 4;
        const boxWidth = (pageWidth - left - right - gap * 4) / 5;
        boxes.forEach(([label,value],index) => {
          const x = left + index * (boxWidth + gap);
          doc.setFillColor(...(index === boxes.length - 1 ? [236,253,245] : brand.cream));
          doc.setDrawColor(...(index === boxes.length - 1 ? brand.green : brand.amber));
          doc.roundedRect(x, y, boxWidth, 23, 2, 2, "FD");
          doc.setFont("helvetica", "bold");
          doc.setFontSize(6);
          doc.setTextColor(...brand.muted);
          doc.text(label, x + boxWidth / 2, y + 7, { align:"center" });
          doc.setFontSize(8.5);
          doc.setTextColor(...brand.ink);
          doc.text(doc.splitTextToSize(value, boxWidth - 4), x + boxWidth / 2, y + 15, { align:"center" });
          if (index < boxes.length - 1) {
            doc.setDrawColor(...brand.muted);
            doc.line(x + boxWidth + 1, y + 11.5, x + boxWidth + gap - 1, y + 11.5);
          }
        });
        y += 30;
      };
      const overviewSchematicChart = () => {
        ensureSpace(118);
        chartTitle("Scale plan overview schematic", "Biology, infrastructure, operations and investor returns");
        const gap = 5;
        const nodeWidth = (pageWidth - left - right - gap * 3) / 4;
        const nodeHeight = 34;
        const rows = [
          [
            { title:"BIOLOGICAL INPUTS", lines:[`${number.format(s.totalEggsPerBatchG)} g eggs / batch`,`${fmtKg(s.preparedFeedKg)} prepared feed`], color:[37,99,235] },
            { title:"BREEDING + INCUBATION", lines:[`${s.containers} breeder units`,`${number.format(s.sharedBiologyAreaM2)} m² shared biology`], color:[8,145,178] },
            { title:"FEEDING + GROW-OUT", lines:[`${s.feedingRooms} rooms · ${s.traysRequired} trays`,`${fmtKg(s.wetLarvaeKg)} wet harvest`], color:[79,70,229] },
            { title:"SALEABLE OUTPUTS", lines:[`${fmtKg(s.driedLarvaeKg)} dried larvae`,`${fmtKg(s.frassSoldKg)} frass sold`], color:[13,148,136] },
          ],
          [
            { title:"PROCESS EQUIPMENT", lines:[`${s.sifters} sifters · ${s.dryers} dryers`,`${number.format(s.sifterLoadKg)} kg sifter load`], color:[2,132,199] },
            { title:"SITE + UTILITIES", lines:[`${number.format(s.facilityAreaM2)} m² facility`,`${fmtMoney(s.facilityRent)} rent / month`], color:[100,116,139] },
            { title:"PEOPLE + SUPPORT", lines:[`${s.fte} FTE · ${s.racksRequired} rack bays`,`${fmtMoney(s.productionSupportCapex)} support capex`], color:[124,58,237] },
            { title:"INVESTOR ECONOMICS", lines:[`${fmtMoney(s.revenue)} revenue / month`,`${fmtMoney(s.netProfit)} net · ${number.format(s.annualNetRoi)}% ROI`], color:[13,148,136] },
          ],
        ];
        const baseY = y;
        rows.forEach((nodes,rowNo) => nodes.forEach((node,index) => {
          const x = left + index * (nodeWidth + gap);
          const nodeY = baseY + rowNo * (nodeHeight + 12);
          doc.setFillColor(248,250,252);
          doc.setDrawColor(...node.color);
          doc.roundedRect(x,nodeY,nodeWidth,nodeHeight,2,2,"FD");
          doc.setFillColor(...node.color);
          doc.rect(x,nodeY,2,nodeHeight,"F");
          doc.setFont("helvetica","bold");
          doc.setFontSize(6.2);
          doc.setTextColor(...node.color);
          doc.text(node.title,x+5,nodeY+7);
          doc.setFont("helvetica","normal");
          doc.setFontSize(7.3);
          doc.setTextColor(...brand.ink);
          node.lines.forEach((lineText,lineIndex)=>doc.text(doc.splitTextToSize(lineText,nodeWidth-9),x+5,nodeY+16+lineIndex*7));
          if (rowNo === 0 && index < nodes.length-1) {
            doc.setDrawColor(...brand.muted);
            doc.line(x+nodeWidth+1,nodeY+nodeHeight/2,x+nodeWidth+gap-1,nodeY+nodeHeight/2);
          }
        }));
        const constraintY = baseY + 2 * (nodeHeight + 12);
        doc.setFillColor(...brand.cream);
        doc.setDrawColor(...brand.amber);
        doc.roundedRect(left,constraintY,pageWidth-left-right,16,2,2,"FD");
        doc.setFont("helvetica","bold");
        doc.setFontSize(7);
        doc.setTextColor(...brand.amber);
        doc.text(`PRIMARY CONSTRAINT: ${String(reportBottlenecks.primary.name).toUpperCase()}`,left+5,constraintY+6);
        doc.setFont("helvetica","normal");
        doc.setTextColor(...brand.ink);
        doc.text(doc.splitTextToSize(reportBottlenecks.primary.why || reportBottlenecks.primary.detail || "Review required",pageWidth-left-right-10),left+5,constraintY+12);
        y = constraintY + 23;
      };
      const investmentReturnChart = () => {
        const timeline = reportReturnTimeline;
        ensureSpace(88);
        chartTitle(`${timeline.label} return timeline`, "Cumulative investor receipts less original capital");
        const plotX = left + 22;
        const plotY = y + 5;
        const plotWidth = pageWidth - left - right - 25;
        const plotHeight = 52;
        const scaleValues = timeline.points.map(point=>point.value);
        const minValue = Math.min(-1,...scaleValues);
        const maxValue = Math.max(1,...scaleValues);
        const valueRange = Math.max(1,maxValue-minValue);
        const xAt = month => plotX + month/timeline.horizonMonths*plotWidth;
        const yAt = value => plotY + (maxValue-value)/valueRange*plotHeight;
        doc.setFillColor(248,250,252);
        doc.setDrawColor(...brand.line);
        doc.roundedRect(plotX,plotY,plotWidth,plotHeight,2,2,"FD");
        for (let year=0; year<=timeline.horizonYears; year+=1) {
          const x = xAt(year*12);
          doc.setDrawColor(226,232,240);
          doc.line(x,plotY,x,plotY+plotHeight);
          doc.setFont("helvetica","normal");
          doc.setFontSize(6);
          doc.setTextColor(...brand.muted);
          doc.text(`Y${year}`,x,plotY+plotHeight+5,{align:"center"});
        }
        const zeroY = yAt(0);
        doc.setDrawColor(...brand.ink);
        doc.setLineWidth(0.5);
        doc.line(plotX,zeroY,plotX+plotWidth,zeroY);
        doc.setFont("helvetica","normal");
        doc.setFontSize(6);
        doc.setTextColor(...brand.muted);
        doc.text(fmtMoney(minValue),plotX-2,plotY+plotHeight,{align:"right"});
        doc.text(fmtMoney(maxValue),plotX-2,plotY+2,{align:"right"});
        doc.setDrawColor(...brand.amber);
        doc.setLineWidth(1.2);
        timeline.points.slice(1).forEach((point,index) => {
          const prior = timeline.points[index];
          doc.line(xAt(prior.month),yAt(prior.value),xAt(point.month),yAt(point.value));
        });
        if (timeline.paybackMonths != null && timeline.paybackMonths <= timeline.horizonMonths) {
          const paybackX = xAt(timeline.paybackMonths);
          doc.setDrawColor(...brand.green);
          doc.setLineDashPattern([1.5,1.5],0);
          doc.line(paybackX,plotY,paybackX,plotY+plotHeight);
          doc.setLineDashPattern([],0);
          doc.setFillColor(...brand.green);
          doc.circle(paybackX,zeroY,1.8,"F");
          doc.setFont("helvetica","bold");
          doc.setFontSize(6.5);
          doc.setTextColor(...brand.green);
          doc.text(`Break-even ${number.format(timeline.paybackMonths)} months`,paybackX>plotX+plotWidth*0.72?paybackX-3:paybackX+3,zeroY-3,{align:paybackX>plotX+plotWidth*0.72?"right":"left"});
        }
        doc.setFont("helvetica","normal");
        doc.setFontSize(6.5);
        doc.setTextColor(...brand.muted);
        doc.text(`Investor capital ${fmtMoney(timeline.principal)}  |  Ramp receipt ${fmtMoney(timeline.monthlyRamp)}/month  |  Steady receipt ${fmtMoney(timeline.monthlySteady)}/month`,left,plotY+plotHeight+12);
        y = plotY + plotHeight + 18;
      };
      doc.setFillColor(...brand.brown);
      doc.rect(0, 0, pageWidth, 40, "F");
      doc.setFillColor(...brand.amber);
      doc.rect(0, 40, pageWidth, 2, "F");
      if (logo) doc.addImage(logo, "PNG", left, 10, 20, 20);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(20);
      doc.setTextColor(255,255,255);
      doc.text("GRUBZ", logo ? left + 25 : left, 17);
      doc.setFontSize(13);
      doc.text("INVESTOR SCALE PLANNING REPORT", logo ? left + 25 : left, 24);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(245,245,244);
      doc.text(`Scale-planning report · Generated ${new Date().toLocaleString()}`, logo ? left + 25 : left, 30);

      const kpis = [["FUNDING REQUIRED",fmtMoney(s.totalFunding)],["INVESTMENT STRUCTURE",reportReturnTimeline.label.toUpperCase()],["EXPECTED RECEIPTS",fmtMoney(reportReturnTimeline.targetReturn)],["INVESTOR BREAK-EVEN",reportReturnTimeline.paybackMonths == null ? "Not reached" : `${number.format(reportReturnTimeline.paybackMonths)} months`]];
      const cardGap = 3;
      const cardWidth = (pageWidth - left - right - cardGap * 3) / 4;
      kpis.forEach(([label,value],index) => {
        const x = left + index * (cardWidth + cardGap);
        doc.setFillColor(255,255,255);
        doc.setDrawColor(...brand.line);
        doc.roundedRect(x, y, cardWidth, 20, 2, 2, "FD");
        doc.setFont("helvetica", "bold");
        doc.setFontSize(6.5);
        doc.setTextColor(...brand.muted);
        doc.text(label, x + 3, y + 6);
        doc.setFontSize(10);
        doc.setTextColor(...(index === 1 && s.netProfit >= 0 ? brand.green : brand.brown));
        doc.text(doc.splitTextToSize(value, cardWidth - 6), x + 3, y + 13);
      });
      y += 25;

      ensureSpace(28);
      doc.setFillColor(...brand.cream);
      doc.setDrawColor(...brand.amber);
      doc.roundedRect(left, y, pageWidth - left - right, 22, 2, 2, "FD");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      doc.setTextColor(...brand.brown);
      doc.text("INVESTMENT CASE", left + 5, y + 7);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(...brand.ink);
      doc.text(doc.splitTextToSize(`${setups} breeding unit${setups === 1 ? "" : "s"} provide ${fmtKg(s.driedLarvaeCapacityKg)} of dried-larvae production capacity and ${fmtKg(s.frassKg)} of frass production per month. At the modeled assumptions, the operation generates ${fmtMoney(s.ebitda)} monthly EBITDA and ${fmtMoney(s.netProfit)} monthly net profit after depreciation, financing, Article 5C benefit and tax.`, pageWidth - left - right - 10), left + 5, y + 13);
      y += 28;

      section("Investor snapshot");
      row("Selected operating scale", `${setups} breeding units · ${s.feedingRooms} feeding rooms · ${s.dryers} dryers · ${s.sifters} sifters`);
      row("Annualized revenue", fmtMoney(s.revenue * 12));
      row("Annualized EBITDA", fmtMoney(s.ebitda * 12));
      row("Annualized net profit", fmtMoney(s.netProfit * 12));
      row("Annual net ROI", `${number.format(s.annualNetRoi)}%`);
      row("Article 5C modeled tax benefit", `${fmtMoney(s.article5cTaxBenefit)} / month`);
      row("Dried-larvae capacity", `${fmtKg(s.driedLarvaeCapacityKg)} / month`);
      row("Frass production", `${fmtKg(s.frassKg)} / month`);
      row("Dried-larvae production cost", `${fmtUnitMoney(s.grossDriedLarvaeProductionCostPerKg)} / kg · before frass revenue`);
      row("Net joint cost after frass credit", `${fmtUnitMoney(s.driedLarvaeProductionCostPerKg)} / kg dried larvae`);
      row("Frass production cost", `${fmtUnitMoney(s.frassProductionCostPerKg)} / kg · by-product direct cost`);
      row("Excess frass contribution", `${fmtUnitMoney(s.excessFrassContributionPerDriedKg)} / kg dried larvae`);
      row("Modeled dried-larvae sales", `${fmtKg(s.driedLarvaeKg)} / month · ${number.format(values.salesUtilization)}% utilization`);
      row("Modeled frass sales", `${fmtKg(s.frassSoldKg)} / month · ${number.format(values.frassSalesUtilization)}% utilization`);

      stackedBar("Use of funds",[
        { label:"Equipment", value:s.equipmentCapex, color:brand.brown },
        { label:"Facility fit-out", value:s.fitOutCapex, color:brand.amber },
        { label:"Compliance", value:s.complianceCapex, color:[14,165,233] },
        { label:"Operating reserves", value:s.payrollReserve+s.containerReserve+s.feedingRoomReserve+s.overheadReserve+s.marketingReserve, color:[139,92,246] },
        { label:"Working capital", value:s.workingCapital, color:brand.green },
        { label:"Contingency", value:s.contingencyAmount, color:[244,63,94] },
      ],s.totalFunding);
      investmentReturnChart();
      barChart("Monthly earnings bridge",[
        { label:"Revenue", value:s.revenue, color:brand.green },
        { label:"Operating cost", value:s.monthlyCosts, color:[244,63,94] },
        { label:"EBITDA", value:s.ebitda, color:brand.amber },
        { label:"Net profit", value:s.netProfit, color:brand.brown },
      ]);
      productionFlow();
      overviewSchematicChart();

      section("Scenario summary");
      row("Breeding units", setups);
      row("Required funding", fmtMoney(s.totalFunding));
      row("Available investment", fmtMoney(values.investment));
      row("Funding headroom", fmtMoney(Math.max(0, values.investment - s.totalFunding)));

      section("Production capacity per month");
      row("Eggs per batch", `${number.format(s.totalEggsPerBatchG)} g`);
      row("Batches", number.format(values.batchesPerMonth));
      row("Dry feedstock", fmtKg(s.dryFeedKg));
      row("Prepared feed", fmtKg(s.preparedFeedKg));
      row("Wet larvae", fmtKg(s.wetLarvaeKg));
      row("Dried-larvae production capacity", fmtKg(s.driedLarvaeCapacityKg));
      row("Dried larvae sold", fmtKg(s.driedLarvaeKg));
      row("Frass produced", fmtKg(s.frassKg));
      row("Frass sold", fmtKg(s.frassSoldKg));

      section("Equipment and workforce");
      row("Complete production setups", s.containers);
      row("Feeding / grow-out rooms", `${s.containers} · ${number.format(s.feedingGrowOutAreaM2)} m² total`);
      row("Breeder + incubation + feed-preparation area", `${number.format(s.sharedBiologyAreaM2)} m² shared`);
      row("Sifters", `${s.sifters} · ${number.format(values.sifterThroughputKgHour)} kg/hour · ${number.format(values.sifterHoursMonth)} hours/month · ${number.format(values.sifterTargetUtilization)}% max planned utilization`);
      row("Monthly sifter load", fmtKg(s.sifterLoadKg));
      row("Dryers", `${s.dryers} · ${fmtKg(s.dryerMonthlyCapacityKg)} wet capacity per dryer/month`);
      row("Feeding rooms", `${number.format(s.feedingRooms)} rooms derived from ${fmtKg(s.preparedFeedKg)} prepared feed`);
      row("Larvae trays", `${number.format(s.traysRequired)} trays derived from feed load and tray turns`);
      row("Rack shelving", `${number.format(s.racksRequired)} rack bays derived from tray count`);
      row("Production-support equipment", fmtMoney(s.productionSupportCapex));
      row("Feeding-system climate and feed-prep equipment", fmtMoney(s.feedingSystemCapex));
      row("Production FTE", s.fte);
      row("Added FTE funded", s.addedFte);

      section("Funding requirement");
      row("Core equipment capex", fmtMoney(s.coreEquipmentCapex));
      row("Trays, shelving, bins, support equipment and spares", fmtMoney(s.productionSupportCapex));
      row("Added-FTE runway", fmtMoney(s.payrollReserve));
      row("Breeding-unit operating runway", fmtMoney(s.containerReserve));
      row("Feeding-room operating runway", fmtMoney(s.feedingRoomReserve));
      row("Fixed-overhead runway", fmtMoney(s.overheadReserve));
      row("Marketing runway", fmtMoney(s.marketingReserve));
      row("Feed working capital", fmtMoney(s.workingCapital));
      row("Receivables exposure (separate)", fmtMoney(s.receivablesReserve));
      row("Subtotal", fmtMoney(s.subtotal));
      row(`Contingency (${number.format(values.contingency)}%)`, fmtMoney(s.contingencyAmount));
      row("Deployment funding required", fmtMoney(s.totalFunding));
      row("Total capital exposure incl. receivables", fmtMoney(s.totalCapitalExposure));

      section("Monthly operating result");
      row("Dried-larvae revenue", fmtMoney(s.driedLarvaeRevenue));
      row("Frass revenue", fmtMoney(s.frassRevenue));
      row("Total revenue", fmtMoney(s.revenue));
      row("Marketing expense", `-${fmtMoney(s.marketingCost)}`);
      row("Dry feedstock", `-${fmtMoney(s.feedCost)}`);
      row("Frass handling", `-${fmtMoney(s.frassHandlingCost)}`);
      row("Added payroll", `-${fmtMoney(s.payroll)}`);
      row("Breeding-unit operating cost", `-${fmtMoney(s.containerOpex)}`);
      row("Feeding-room climate and ventilation", `-${fmtMoney(s.feedingRoomOpex)}`);
      row("Fixed overhead", `-${fmtMoney(s.overhead)}`);
      row("Total monthly cost", fmtMoney(s.monthlyCosts));
      row("Estimated EBITDA", fmtMoney(s.ebitda));
      row("Depreciation", `-${fmtMoney(s.monthlyDepreciation)}`);
      row("Interest", `-${fmtMoney(s.monthlyInterest)}`);
      row("Profit before tax", fmtMoney(s.profitBeforeTax));
      row(`Article 5C exempt income (${number.format(values.article5cIncomeExemption)}%)`, fmtMoney(Math.max(0, s.profitBeforeTax) - s.taxableProfitAfter5c));
      row("Article 5C tax benefit", fmtMoney(s.article5cTaxBenefit));
      row("Taxable profit after Article 5C", fmtMoney(s.taxableProfitAfter5c));
      row(`Income tax (${number.format(values.incomeTaxRate)}%)`, `-${fmtMoney(s.incomeTax)}`);
      row("Net profit", fmtMoney(s.netProfit));
      row("Annual net ROI", `${number.format(s.annualNetRoi)}%`);
      row("Estimated payback", s.paybackMonths == null ? "No payback" : `${number.format(s.paybackMonths)} months`);

      section("Facility plan");
      row("Breeder colony room", `${number.format(s.containers ? values.breederRoomAreaM2 : 0)} m²`);
      row("Incubation and nursery", `${number.format(s.containers ? values.incubationNurseryAreaM2 : 0)} m²`);
      row("Feed preparation and hydration", `${number.format(s.containers ? values.feedPreparationAreaM2 : 0)} m²`);
      row("Feeding / grow-out rooms", `${number.format(s.feedingGrowOutAreaM2)} m²`);
      row("Harvesting, drying and sifting", `${number.format(s.containers ? values.sharedProcessingAreaM2 : 0)} m²`);
      row("Storage and dispatch", `${number.format(s.containers ? values.storageAreaM2 : 0)} m²`);
      row("Total planned footprint", `${number.format(s.facilityAreaM2)} m²`);
      row("Monthly rent", fmtMoney(s.facilityRent));

      section("Utilities and reliability");
      row("Drying electricity", `${number.format(s.driedLarvaeKg * values.powerKwhPerDryKg)} kWh · ${fmtMoney(s.electricityCost)}`);
      row("Additional process water", `${number.format(s.processWaterM3)} m³ · ${fmtMoney(s.waterCost)}`);
      row("Maintenance reserve", fmtMoney(s.maintenanceReserve));
      row("Insurance", fmtMoney(s.containers ? values.insuranceMonthly : 0));
      row("Lab testing / QA", fmtMoney(s.containers ? values.labTestingMonthly : 0));
      row("Waste and pest control", fmtMoney(s.containers ? values.wasteDisposalMonthly : 0));

      section("Trays, shelving and production support");
      row("Larvae trays", `${number.format(s.traysRequired)} · ${fmtMoney(s.trayCapex)}`);
      row("Food-safe rack shelving", `${number.format(s.racksRequired)} · ${fmtMoney(s.rackCapex)}`);
      row("Feed bins", `${number.format(s.feedBinsRequired)} · ${fmtMoney(s.feedBinsRequired * values.feedBinCostEach)}`);
      row("Harvest / transfer bins", `${number.format(s.harvestBinsRequired)} · ${fmtMoney(s.harvestBinsRequired * values.harvestBinCostEach)}`);
      row("Shared support equipment", fmtMoney(s.sharedSupportCapex));
      row("Critical spares", fmtMoney(s.criticalSparesCapex));
      row("Total production-support capex", fmtMoney(s.productionSupportCapex));

      const result = reportResult;
      const bottlenecks = reportBottlenecks;
      section("Bottleneck analysis");
      row("Primary constraint", bottlenecks.primary.name);
      row("Primary constraint detail", bottlenecks.primary.detail || bottlenecks.primary.why || "Review required");
      bottlenecks.resources.forEach(resource => {
        row(resource.name, `${number.format(resource.utilization)}% utilized · ${fmtKg(resource.headroom)} ${resource.headroomLabel || "headroom"}`);
        (resource.resolutions || []).forEach((resolution,index) => row(`${resource.name} action ${index + 1}`, resolution));
      });
      row("Expansion constraint", `${bottlenecks.expansion.name} · ${bottlenecks.expansion.detail}`);

      section("Scenario comparison");
      barChart("Funding required by scale",result.ladder.slice(0,6).map(item => ({
        label:`${item.containers} unit${item.containers === 1 ? "" : "s"}`,
        value:item.totalFunding,
        color:item.totalFunding <= result.budget ? brand.green : brand.amber,
      })));
      barChart("Monthly net profit by scale",result.ladder.slice(0,6).map(item => ({
        label:`${item.containers} unit${item.containers === 1 ? "" : "s"}`,
        value:item.netProfit,
        color:item.netProfit >= 0 ? brand.green : [244,63,94],
      })));
      result.ladder.forEach(item => row(
        `${item.containers} breeding unit${item.containers === 1 ? "" : "s"}`,
        `${item.dryers} dryers · ${item.sifters} sifters · ${item.fte} FTE · ${fmtKg(item.wetLarvaeKg)} wet larvae/month · ${fmtMoney(item.ebitda)} EBITDA · ${fmtMoney(item.netProfit)} net profit · ${fmtMoney(item.totalFunding)} funding${item.totalFunding <= result.budget ? " · affordable" : ""}`
      ));

      section("Implementation roadmap");
      row("0. Freeze design basis", "Confirm demand, product specification, mass balance, site criteria and investment gate.");
      row(`1. Permits and approvals · ${values.permitsLeadWeeks} weeks`, "Food/feed registration, planning use, environmental, fire, wastewater, HACCP and insurer review.");
      row(`2. Equipment procurement · ${values.equipmentLeadWeeks} weeks`, "Supplier due diligence, acceptance criteria, spares, warranty, payment milestones and delivery terms.");
      row(`3. Site fit-out · ${values.fitOutWeeks} weeks`, "Power, ventilation, drainage, washable finishes, zoning, storage, welfare and fire protection.");
      row(`4. Commissioning · ${values.commissioningWeeks} weeks`, "Calibration, trials, cleaning validation, traceability and operator training.");
      row(`5. Ramp-up · ${values.rampUpMonths} months`, `Increase batches under controlled limits; average planned output ${number.format(values.rampUpOutputPercent)}%.`);

      section("Investment-gate readiness");
      [
        ["Commercial","Demand evidence covers most planned saleable output at realistic net prices."],
        ["Biology","Pilot data proves hatch, survival, yield and cycle time across consecutive batches."],
        ["Feedstock","Specifications, contamination limits, backup supply, storage life and delivered cost are documented."],
        ["Equipment","Quotes cover utilities, throughput basis, installation, spares, warranty and acceptance tests."],
        ["Site","Power, ventilation, drainage, hygiene zoning, wastewater, fire and expansion capacity are confirmed."],
        ["Quality and compliance","HACCP, sampling, traceability, recall, pest control and waste routes have owners and budgets."],
        ["People","Operating ownership, staffing, training, shift coverage and maintenance competence are ready."],
        ["Finance","Downside case, working capital, tax/VAT, insurance, contingency and funding milestones are approved."],
      ].forEach(([area,detail]) => row(`[ ] ${area}`, detail));

      section("Operational risk register");
      [
        ["Biological underperformance","Use conservative yields, quarantine inputs, batch-release limits and breeder redundancy."],
        ["Dryer bottleneck or downtime","Validate wet-input capacity and moisture target; hold spares and a backup drying plan."],
        ["Demand shortfall","Secure staged demand and separate physical capacity from sales utilization."],
        ["Feedstock variability","Approve suppliers and incoming specifications; monitor moisture and contaminants."],
        ["Energy and heat rejection","Verify peak electrical load, ventilation and summer operating conditions."],
        ["Regulatory delay","Map authorities, submissions, labelling and allowed claims before long-lead orders."],
        ["Cash conversion","Model deposits, supplier milestones, VAT, inventory, receivables and ramp losses."],
        ["Single-person dependency","Document SOPs, maintenance, quality decisions and emergency response; cross-train staff."],
      ].forEach(([risk,control]) => row(risk, control));

      section("Assumptions");
      GROUPS.forEach(group => group.fields.forEach(([key,label,unit]) => row(`${group.title} · ${label}`, `${number.format(values[key])} ${unit}`)));
      ensureSpace(15);
      y += 3;
      doc.setFillColor(...brand.cream);
      doc.rect(left, y - 4, pageWidth - left - right, 12, "F");
      doc.setFont("helvetica", "italic");
      doc.setFontSize(7.5);
      doc.setTextColor(...brand.muted);
      doc.text(doc.splitTextToSize("Planning estimate based on the assumptions shown above. Validate prices, capacity, staffing, and operating conditions before committing capital.", pageWidth - left - right - 8), left + 4, y + 1);

      const pageCount = doc.internal.getNumberOfPages();
      for (let page = 1; page <= pageCount; page += 1) {
        doc.setPage(page);
        doc.setDrawColor(...brand.line);
        doc.line(left, pageHeight - 13, pageWidth - right, pageHeight - 13);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(7);
        doc.setTextColor(...brand.muted);
        doc.text("GRUBZ · Scale Planning · Confidential planning estimate", left, pageHeight - 8);
        doc.text(`Page ${page} of ${pageCount}`, pageWidth - right, pageHeight - 8, { align:"right" });
      }
      doc.save(`grubz-investor-scale-plan-${setups}-breeding-units.pdf`);
    }

    const assumptionInput = (key,unit) => {
      const currency = /^€\s*(.*)$/.exec(unit);
      const minimum = key === "retailMonthlyGrowthPercent" ? -99 : 0;
      if (!currency) return `<div class="mt-1 flex"><input class="input" style="border-radius:0" name="${key}" type="number" min="${minimum}" step="any"><span class="inline-flex min-w-fit items-center border border-l-0 border-zinc-300 bg-zinc-50 px-2 text-xs text-zinc-500">${escape(unit)}</span></div>`;
      const qualifier = currency[1].trim();
      return `<div class="mt-1 flex"><span class="inline-flex items-center border border-r-0 border-zinc-300 bg-zinc-50 px-3 font-bold text-zinc-700">€</span><input class="input" style="border-radius:0" name="${key}" type="number" min="0" step="any">${qualifier ? `<span class="inline-flex min-w-fit items-center border border-l-0 border-zinc-300 bg-zinc-50 px-2 text-xs text-zinc-500">${escape(qualifier)}</span>` : ""}</div>`;
    };
    form.innerHTML = GROUPS.map(group => `<fieldset class="panel overflow-hidden"><legend class="sr-only">${escape(group.title)}</legend><div class="flex items-center gap-3 border-b border-zinc-200 bg-zinc-50 px-4 py-3"><span class="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl p-1 ring-2 ${escape(group.iconClass)}"><img src="/images/console/scale-planning/${escape(group.icon)}" width="192" height="192" alt="" class="h-full w-full object-contain"></span><span class="font-extrabold">${escape(group.title)}</span></div><div class="grid gap-3 p-4 sm:grid-cols-2">${group.fields.map(([key,label,unit]) => `<label><span class="label">${escape(label)}</span>${assumptionInput(key,unit)}</label>`).join("")}</div></fieldset>`).join("");
    const investmentInput = document.getElementById("scaleInvestmentInput");
    const investmentTypeInput = document.getElementById("scaleInvestmentType");
    const syncInputs = () => { investmentInput.value = wholeEuro(values.investment); investmentTypeInput.value = values.investmentType || "equity"; Object.entries(values).forEach(([key,value]) => { if (form.elements[key]) form.elements[key].value = value; }); };
    const applyRetailActuals = actuals => {
      if (!actuals) return;
      retailActuals = actuals;
      // Live catalogue and order data provide comparison context only. Never
      // copy them into assumptions: asynchronous refreshes would overwrite
      // values the user has just entered.
      render();
      if (window.grubzAdminReady) syncGoogleSheetNow().catch(error => status(`Console loaded, but Google Sheet sync failed: ${error.message || "Unknown error"}`, false));
    };
    window.addEventListener("grubz:scale-planning-retail-actuals",event=>applyRetailActuals(event.detail));

    function renderScenarioCases() {
      const recommended = recommendedScenarioCases(values);
      const definitions = {
        conservative:{ label:"Conservative", tone:"border-amber-300", drivers:{ ...recommended.conservative, ...(scenarioOverrides.conservative || {}) } },
        base:{ label:"Base", tone:"border-blue-300", drivers:{} },
        upside:{ label:"Upside", tone:"border-emerald-300", drivers:{ ...recommended.upside, ...(scenarioOverrides.upside || {}) } },
      };
      const cases = Object.fromEntries(Object.entries(definitions).map(([key,item]) => [key,{ ...item, analysis:scenarioCaseAnalysis(values,item.drivers) }]));
      const cards = document.getElementById("scaleScenarioCaseCards");
      if (!cards) return;
      cards.innerHTML = Object.entries(cases).map(([key,item]) => {
        const a=item.analysis; const shortfall=Math.max(0,a.requiredCapital-wholeEuro(values.investment));
        return `<article class="panel border-t-4 ${item.tone} p-4"><div class="flex items-center justify-between gap-2"><h4 class="text-lg font-extrabold">${item.label}</h4><span class="rounded-full bg-zinc-100 px-2 py-1 text-xs font-bold">${a.setups} unit${a.setups===1?"":"s"}</span></div><div class="mt-4 grid grid-cols-2 gap-3 text-sm"><div><div class="text-zinc-500">Monthly revenue</div><div class="font-extrabold tabular-nums">${fmtMoney(a.steadyRevenue)}</div></div><div><div class="text-zinc-500">Monthly EBITDA</div><div class="font-extrabold tabular-nums ${a.steadyEbitda>=0?"text-emerald-700":"text-red-700"}">${fmtMoney(a.steadyEbitda)}</div></div><div><div class="text-zinc-500">Operating cash flow</div><div class="font-extrabold tabular-nums">${fmtMoney(a.steadyOperatingCashFlow)}</div></div><div><div class="text-zinc-500">Cash low point</div><div class="font-extrabold tabular-nums">${fmtMoney(a.cashLowPoint)}</div></div></div><div class="mt-4 border-t pt-3"><div class="text-xs font-bold uppercase tracking-wide text-zinc-500">Required capital</div><div class="text-2xl font-extrabold tabular-nums">${fmtMoney(a.requiredCapital)}</div><div class="mt-1 text-xs ${shortfall?"text-red-700":"text-emerald-700"}">${shortfall?`${fmtMoney(shortfall)} above available investment`:"Within available investment"}</div></div></article>`;
      }).join("");
      const chart=document.getElementById("scaleScenarioCashChart");
      const all=[...Object.values(cases).flatMap(item=>item.analysis.schedule.map(month=>month.cumulativeCash)),0];
      const min=Math.min(...all),max=Math.max(...all),range=Math.max(1,max-min); const x=i=>70+i/23*920; const y=v=>35+(max-v)/range*240;
      const colors={conservative:"#d97706",base:"#2563eb",upside:"#059669"};
      chart.innerHTML=`<svg viewBox="0 0 1050 330" class="min-w-[760px] w-full" role="img" aria-label="Cumulative cash comparison over 24 months"><rect width="1050" height="330" fill="#fff"/><line x1="70" y1="${y(0)}" x2="990" y2="${y(0)}" stroke="#334155"/><text x="60" y="${y(0)+4}" text-anchor="end" font-size="10" fill="#64748b">€0</text>${Object.entries(cases).map(([key,item])=>`<polyline points="${item.analysis.schedule.map((m,i)=>`${x(i)},${y(m.cumulativeCash)}`).join(" ")}" fill="none" stroke="${colors[key]}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`).join("")}${[0,5,11,17,23].map(i=>`<text x="${x(i)}" y="300" text-anchor="middle" font-size="10" fill="#64748b">M${i+1}</text>`).join("")}<g transform="translate(320 320)">${Object.entries(cases).map(([key,item],i)=>`<g transform="translate(${i*155} 0)"><line x1="0" y1="-4" x2="24" y2="-4" stroke="${colors[key]}" stroke-width="4"/><text x="30" y="0" font-size="10" font-weight="700" fill="#334155">${item.label}</text></g>`).join("")}</g></svg>`;
      document.querySelectorAll("[data-scenario-case]").forEach(button=>{ const active=button.dataset.scenarioCase===selectedScenarioCase; button.classList.toggle("btn",active); button.classList.toggle("btn-soft",!active); });
      const selected=cases[selectedScenarioCase];
      const editor=document.getElementById("scaleScenarioDriverEditor");
      editor.innerHTML=SCENARIO_CASE_DRIVERS.map(([key,label,unit])=>{ const value=selectedScenarioCase==="base"?values[key]:selected.drivers[key]; return `<label><span class="label">${label}</span><input class="input mt-1" type="number" min="0" step="any" value="${value}" data-scenario-driver="${key}" ${selectedScenarioCase==="base"?"disabled":""}><span class="mt-1 block text-xs text-zinc-500">${unit}${selectedScenarioCase==="base"?" · edit in Assumptions":""}</span></label>`; }).join("");
      document.getElementById("scaleScenarioMonthlyForecast").innerHTML=`<div class="border-b bg-amber-50 px-4 py-3 text-sm text-amber-950">Month 1 is the start of setup. Commercial production begins in month ${selected.analysis.firstProductionMonth}; collections follow ${number.format(selected.analysis.assumptions.receivableDays)}-day customer terms.</div><table class="w-full min-w-[1180px] text-sm"><thead class="bg-zinc-50"><tr><th class="p-3 text-left">Month</th><th class="p-3 text-left">Phase</th><th class="p-3 text-right">Ramp</th><th class="p-3 text-right">Sales</th><th class="p-3 text-right">Collections</th><th class="p-3 text-right">Receivables</th><th class="p-3 text-right">Inventory</th><th class="p-3 text-right">Cash operating costs</th><th class="p-3 text-right">Setup capex</th><th class="p-3 text-right">Net cash flow</th><th class="p-3 text-right">Closing cash</th></tr></thead><tbody>${selected.analysis.schedule.map(m=>`<tr class="border-t"><td class="p-3">${m.month}</td><td class="p-3">${m.phase}</td><td class="p-3 text-right">${number.format(m.ramp*100)}%</td><td class="p-3 text-right">${fmtMoney(m.revenue)}</td><td class="p-3 text-right">${fmtMoney(m.collections)}</td><td class="p-3 text-right">${fmtMoney(m.accountsReceivable)}</td><td class="p-3 text-right">${fmtMoney(m.inventoryBalance)}</td><td class="p-3 text-right">${fmtMoney(m.operatingCashExpenses)}</td><td class="p-3 text-right">${fmtMoney(m.capex)}</td><td class="p-3 text-right font-bold">${fmtMoney(m.netCashFlow)}</td><td class="p-3 text-right font-bold">${fmtMoney(m.cumulativeCash)}</td></tr>`).join("")}</tbody></table>`;
      document.getElementById("scaleScenarioFundingDetail").innerHTML=[line("Physical setup and commissioning",fmtMoney(selected.analysis.physicalSetupCost)),line(`Pre-opening operating cash · ${selected.analysis.setupMonths} months`,fmtMoney(selected.analysis.setupOperatingCash)),line("Initial inventory",fmtMoney(selected.analysis.initialInventory)),line("Ramp losses and collection timing",fmtMoney(selected.analysis.rampAndReceivablesExposure)),line("Peak cash need before reserve",fmtMoney(selected.analysis.peakCashNeed),true),line(`Contingency on physical setup (${number.format(values.contingency)}%)`,fmtMoney(selected.analysis.contingencyReserve)),line("Minimum cash buffer",fmtMoney(selected.analysis.minimumCashBuffer)),line("Required capital",fmtMoney(selected.analysis.requiredCapital),true),line("Available investment",fmtMoney(wholeEuro(values.investment))),line("Funding gap",fmtMoney(Math.max(0,selected.analysis.requiredCapital-wholeEuro(values.investment))),true)].join("");
    }

    function render() {
      const r = calculate(values); const s = { ...r.planned, totalFunding:r.planned.fundingRequired || r.planned.totalFunding }; const bottlenecks = analyzeBottlenecks({ ...r,affordable:s });
      const fundingRequired = positive(s.fundingRequired);
      const cashPlan = s.cashAnalysis;
      const unitCostScenario = productionCostScenario(values);
      const unitCostBasis = `Production configuration · ${unitCostScenario.containers} setup${unitCostScenario.containers === 1 ? "" : "s"}`;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(values));
      const banner = document.getElementById("scaleDecisionBanner");
      banner.className = `rounded-lg border p-4 ${r.fundingGapToPlan ? "border-amber-200 bg-amber-50 text-amber-950" : "border-emerald-200 bg-emerald-50 text-emerald-950"}`;
      banner.innerHTML = `<div class="font-extrabold">Planned operation · ${s.containers} production setup${s.containers === 1 ? "" : "s"}</div><p class="mt-1 text-sm">${fmtMoney(fundingRequired)} required through setup, commissioning, the commercial ramp, customer collections, and contingency.${r.fundingGapToPlan ? ` Current investment leaves a ${fmtMoney(r.fundingGapToPlan)} funding gap; ${r.affordable.containers} setup${r.affordable.containers===1?" is":"s are"} currently affordable.` : " The planned operation is fully funded."}</p>`;
      document.getElementById("scaleOverviewKpis").innerHTML = [card("Total revenue",fmtMoney(s.revenue),"Estimated monthly revenue at the selected production scale","revenue"),card("Estimated EBITDA",fmtMoney(s.ebitda),"Monthly earnings before interest, tax, depreciation and amortization","ebitda"),card("Net profit",fmtMoney(s.netProfit),"Estimated monthly profit after depreciation, interest and tax","profit")].join("");
      document.getElementById("scaleOverviewCostKpis").innerHTML = [productCostCard("Dried larvae production cost",`${fmtUnitMoney(unitCostScenario.grossDriedLarvaeProductionCostPerKg)} / kg`,`${unitCostBasis} · gross manufacturing cost before frass revenue`,"Happy Chicken","/images/products/happy-chicken-3kg.jpg"),productCostCard("Frass production cost",`${fmtUnitMoney(unitCostScenario.frassProductionCostPerKg)} / kg`,`${unitCostBasis} · direct handling cost`,"TerraGrub","/images/products/terragrub-3kg.jpg")].join("");
      const fullyLoadedSupportCost = Math.max(0, unitCostScenario.driedLarvaeProductionCostBeforeByproductCredit - unitCostScenario.cashDriedLarvaeProductionCost);
      document.getElementById("scaleDriedCostBreakdown").innerHTML = [line("Cash production cost",`${fmtUnitMoney(unitCostScenario.cashDriedLarvaeProductionCostPerKg)} / kg`,true),line("Feedstock",fmtMoney(unitCostScenario.feedCost)),line("Added production payroll",fmtMoney(unitCostScenario.payroll)),line("Breeding-system operation",fmtMoney(unitCostScenario.containerOpex)),line("Feeding-room operation",fmtMoney(unitCostScenario.feedingRoomOpex)),line("Drying electricity",fmtMoney(unitCostScenario.electricityCost)),line("Process water",fmtMoney(unitCostScenario.waterCost)),line("Fully loaded support costs",fmtMoney(fullyLoadedSupportCost)),line("Rent, overhead, maintenance, QA, insurance, waste and depreciation","Included above"),line("Fully loaded production cost",`${fmtUnitMoney(unitCostScenario.grossDriedLarvaeProductionCostPerKg)} / kg`,true)].join("");
      const optimizationSetups = Math.max(1, unitCostScenario.containers);
      const credibleAssumptions = { ...values, driedRecovery:Math.max(positive(values.driedRecovery),40), hatchSuccess:Math.max(positive(values.hatchSuccess),95), survivalToHarvest:Math.max(positive(values.survivalToHarvest),95), theoreticalWetLarvaePerGramEggsKg:Math.max(positive(values.theoreticalWetLarvaePerGramEggsKg),3.5), batchesPerMonth:Math.max(positive(values.batchesPerMonth),12), feedstockCostPerKg:Math.min(positive(values.feedstockCostPerKg),0.10), preparedFeedPerStaffHourKg:Math.max(positive(values.preparedFeedPerStaffHourKg),400), productiveHoursPerFte:Math.max(positive(values.productiveHoursPerFte),140), rentPerM2Monthly:Math.min(positive(values.rentPerM2Monthly),6), containerOpexMonthly:Math.min(positive(values.containerOpexMonthly),350), feedingRoomOpexPerUnitMonthly:Math.min(positive(values.feedingRoomOpexPerUnitMonthly),250), powerKwhPerDryKg:Math.min(positive(values.powerKwhPerDryKg),1.2), electricityCostPerKwh:Math.min(positive(values.electricityCostPerKwh),0.18), maintenancePctEquipmentAnnual:Math.min(positive(values.maintenancePctEquipmentAnnual),3), depreciationYears:Math.max(positive(values.depreciationYears),10) };
      const stretchAssumptions = { ...credibleAssumptions, driedRecovery:Math.max(positive(values.driedRecovery),45), hatchSuccess:Math.max(positive(values.hatchSuccess),97), survivalToHarvest:Math.max(positive(values.survivalToHarvest),97), theoreticalWetLarvaePerGramEggsKg:Math.max(positive(values.theoreticalWetLarvaePerGramEggsKg),4), feedstockCostPerKg:Math.min(positive(values.feedstockCostPerKg),0.05), preparedFeedPerStaffHourKg:Math.max(positive(values.preparedFeedPerStaffHourKg),500), productiveHoursPerFte:Math.max(positive(values.productiveHoursPerFte),150), rentPerM2Monthly:Math.min(positive(values.rentPerM2Monthly),5), containerOpexMonthly:Math.min(positive(values.containerOpexMonthly),300), feedingRoomOpexPerUnitMonthly:Math.min(positive(values.feedingRoomOpexPerUnitMonthly),200), fixedOverheadMonthly:Math.min(positive(values.fixedOverheadMonthly),750), powerKwhPerDryKg:Math.min(positive(values.powerKwhPerDryKg),1.1), electricityCostPerKwh:Math.min(positive(values.electricityCostPerKwh),0.16), maintenancePctEquipmentAnnual:Math.min(positive(values.maintenancePctEquipmentAnnual),2.5), insuranceMonthly:Math.min(positive(values.insuranceMonthly),200), labTestingMonthly:Math.min(positive(values.labTestingMonthly),200), wasteDisposalMonthly:Math.min(positive(values.wasteDisposalMonthly),100), depreciationYears:Math.max(positive(values.depreciationYears),12) };
      let minimumTargetScenario = null;
      for (let setups=optimizationSetups; setups<=100; setups+=1) { const candidate=scenario(stretchAssumptions,setups); if (candidate.grossDriedLarvaeProductionCostPerKg<=2.5) { minimumTargetScenario=candidate; break; } }
      const optimizationRows = [["Current plan",unitCostScenario,"Saved assumptions"],["Small-scale benchmark",null,"Your proven target"],["Credible efficiency case",scenario(credibleAssumptions,optimizationSetups),"Requires validation trials"],["Stretch · current scale",scenario(stretchAssumptions,optimizationSetups),"Aggressive target assumptions"],...(minimumTargetScenario ? [[`Stretch · ${minimumTargetScenario.containers} setups`,minimumTargetScenario,`${fmtMoney(minimumTargetScenario.totalFunding)} required funding · first modeled scale below €2.50/kg`]] : [])];
      document.getElementById("scaleCostOptimization").innerHTML = `<table class="w-full min-w-[560px] text-sm"><thead class="bg-zinc-50"><tr><th class="p-3 text-left">Scenario</th><th class="p-3 text-right">Cash / kg</th><th class="p-3 text-right">Fully loaded / kg</th><th class="p-3 text-left">Status</th></tr></thead><tbody>${optimizationRows.map(([label,item,statusText])=>{ const fullyLoaded=item?item.grossDriedLarvaeProductionCostPerKg:2.5; const meetsTarget=fullyLoaded<=2.5; return `<tr class="border-t"><td class="p-3 font-bold">${escape(label)}</td><td class="p-3 text-right tabular-nums">${item?escape(fmtUnitMoney(item.cashDriedLarvaeProductionCostPerKg)):"—"}</td><td class="p-3 text-right font-extrabold tabular-nums ${meetsTarget?"text-emerald-700":"text-amber-700"}">${escape(fmtUnitMoney(fullyLoaded))}</td><td class="p-3 text-xs text-zinc-500">${escape(statusText)}${item&&!meetsTarget?` · ${escape(fmtUnitMoney(fullyLoaded-2.5))}/kg above target`:""}</td></tr>`;}).join("")}</tbody></table>`;
      const primary = bottlenecks.primary;
      const schematicNode = ({ x,y,w,h,fill,stroke,title,lines,accent="" }) => `<g><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="${fill}" stroke="${stroke}" stroke-width="2"/><rect x="${x}" y="${y}" width="7" height="${h}" rx="3.5" fill="${accent || stroke}"/><text x="${x+20}" y="${y+26}" font-size="15" font-weight="800" fill="#18181b">${escape(title)}</text>${lines.map((item,index)=>`<text x="${x+20}" y="${y+50+index*19}" font-size="12" fill="${index === 0 ? "#3f3f46" : "#71717a"}"${index === 0 ? ' font-weight="700"' : ""}>${escape(item)}</text>`).join("")}</g>`;
      const schematicArrow = (x1,y1,x2,y2,label="") => `<g><path d="M ${x1} ${y1} L ${x2} ${y2}" fill="none" stroke="#a1a1aa" stroke-width="2.5" marker-end="url(#scaleArrow)"/>${label ? `<text x="${(x1+x2)/2}" y="${(y1+y2)/2-7}" text-anchor="middle" font-size="11" font-weight="700" fill="#71717a">${escape(label)}</text>` : ""}</g>`;
      const bottleneckText = bottlenecks.resources.length ? `${number.format(primary.utilization)}% utilized · ${fmtKg(primary.headroom)} headroom` : primary.detail;
      document.getElementById("scaleOverviewSchematic").innerHTML = `<svg viewBox="0 0 1200 710" class="min-w-[980px] w-full" role="img" aria-labelledby="scaleSchematicTitle scaleSchematicDescription"><title id="scaleSchematicTitle">Dynamic GRUBZ scale plan</title><desc id="scaleSchematicDescription">A live schematic showing investment, biological inputs, breeder and incubation rooms, feeding and grow-out rooms, drying, outputs, facility, workforce, utilities, economics and the primary bottleneck.</desc><defs><marker id="scaleArrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="#a1a1aa"/></marker><filter id="scaleShadow" x="-10%" y="-10%" width="120%" height="130%"><feDropShadow dx="0" dy="2" stdDeviation="3" flood-color="#18181b" flood-opacity="0.08"/></filter></defs><g filter="url(#scaleShadow)">${schematicNode({x:25,y:25,w:250,h:105,fill:"#faf5ff",stroke:"#a78bfa",accent:"#7c3aed",title:"Investment envelope",lines:[`${fmtMoney(r.budget)} available`,`${fmtMoney(s.totalFunding)} required`,`${fmtMoney(r.gapToNext)} gap to next setup`]})}${schematicNode({x:25,y:195,w:250,h:125,fill:"#fffbeb",stroke:"#fbbf24",accent:"#d97706",title:"Biological & feed inputs",lines:[`${number.format(s.totalEggsPerBatchG)} g eggs / batch`,`${number.format(values.batchesPerMonth)} batches / month`,`${fmtKg(s.dryFeedKg)} dry feed`,`${fmtKg(s.preparedFeedKg)} hydrated feed`]})}${schematicNode({x:340,y:180,w:245,h:150,fill:"#ecfeff",stroke:"#22d3ee",accent:"#0891b2",title:"Breeding & incubation",lines:[`${number.format(values.breederRoomAreaM2)} m² breeder colony room`,`${number.format(values.incubationNurseryAreaM2)} m² incubation / nursery`,`${number.format(s.totalEggsPerBatchG)} g eggs / batch`,`Hatch success ${number.format(values.hatchSuccess)}%`,`Controlled breeder and egg environment`]})}${schematicNode({x:650,y:180,w:245,h:150,fill:"#ecfeff",stroke:"#22d3ee",accent:"#0891b2",title:"Feeding rooms & grow-out",lines:[`${s.containers} feeding / grow-out room${s.containers===1?"":"s"}`,`${number.format(s.feedingGrowOutAreaM2)} m² grow-out area`,`${number.format(s.containers*values.traysPerUnit)} trays · ${number.format(s.containers*values.racksPerUnit)} racks`,`${fmtKg(s.preparedFeedKg)} prepared feed / month`,`${fmtKg(s.wetLarvaeKg)} wet harvest / month`]})}${schematicNode({x:960,y:105,w:215,h:125,fill:"#ecfdf5",stroke:"#34d399",accent:"#059669",title:"Harvest & dried larvae",lines:[`${s.dryers} dryer${s.dryers===1?"":"s"} · ${number.format(values.dryerWetThroughputKgHour)} kg/h`,`${fmtKg(s.driedLarvaeKg)} sold / month`,`${number.format(values.driedRecovery)}% recovery`,`${fmtMoney(s.driedLarvaeRevenue)} revenue`]})}${schematicNode({x:960,y:275,w:215,h:125,fill:"#ecfdf5",stroke:"#34d399",accent:"#059669",title:"Frass co-product",lines:[`${fmtKg(s.frassKg)} produced`,`${fmtKg(s.frassSoldKg)} sold`,`${fmtMoney(values.frassSalePricePerKg)} / kg`,`${fmtMoney(s.frassRevenue)} revenue`]})}${schematicNode({x:25,y:430,w:250,h:135,fill:"#faf5ff",stroke:"#a78bfa",accent:"#7c3aed",title:"Site & utilities",lines:[`${number.format(s.facilityAreaM2)} m² total facility`,`${number.format(s.sharedBiologyAreaM2)} m² shared biology / feed prep`,`${fmtMoney(s.facilityRent)} rent / month`,`${fmtMoney(s.fitOutCapex)} fit-out`,`${fmtMoney(s.feedingRoomOpex)} feeding-room climate / month`]})}${schematicNode({x:340,y:430,w:245,h:135,fill:"#faf5ff",stroke:"#a78bfa",accent:"#7c3aed",title:"People & support equipment",lines:[`${s.fte} production FTE · ${s.addedFte} added`,`${fmtMoney(s.payroll)} added payroll / month`,`${fmtMoney(s.productionSupportCapex)} trays / racks / bins / tools`,`${fmtMoney(s.feedingSystemCapex)} feed-prep + room climate capex`,`Handling capacity ${fmtKg(s.fte*values.preparedFeedPerStaffHourKg*values.productiveHoursPerFte)}`]})}${schematicNode({x:650,y:430,w:245,h:135,fill:"#f0fdf4",stroke:"#4ade80",accent:"#16a34a",title:"Monthly economics",lines:[`${fmtMoney(s.revenue)} revenue`,`${fmtMoney(s.monthlyCosts)} operating cost`,`${fmtMoney(s.ebitda)} EBITDA`,`${fmtMoney(s.netProfit)} net profit`,`${number.format(s.annualNetRoi)}% annual net ROI`]})}${schematicNode({x:960,y:445,w:215,h:105,fill:"#fff7ed",stroke:"#fb923c",accent:"#ea580c",title:"Delivery timeline",lines:[`${number.format(s.criticalPathWeeks)} week critical path`,`${number.format(values.rampUpMonths)} month ramp-up`,`${number.format(values.rampUpOutputPercent)}% average ramp output`]})}${schematicNode({x:340,y:620,w:555,h:70,fill:"#fffbeb",stroke:"#f59e0b",accent:"#d97706",title:`Primary constraint · ${primary.name}`,lines:[bottleneckText]})}${schematicArrow(275,78,340,215,"funds")}${schematicArrow(275,255,340,255,"eggs")}${schematicArrow(585,255,650,255,"young larvae")}${schematicArrow(895,225,960,170,"harvest")}${schematicArrow(895,285,960,335,"residue")}${schematicArrow(462,330,462,430,"biology team")}${schematicArrow(772,330,772,430,"grow-out labor")}${schematicArrow(275,497,340,497,"site support")}${schematicArrow(585,497,650,497,"operations")}${schematicArrow(895,497,960,497,"delivery")}${schematicArrow(772,565,772,620,"constraint")}</g></svg>`;
      document.getElementById("scaleOverviewSchematic").querySelectorAll("text").forEach(textNode => {
        if (/feeding \/ grow-out room/.test(textNode.textContent)) textNode.textContent = `${s.feedingRooms} feeding / grow-out room${s.feedingRooms === 1 ? "" : "s"}`;
        if (/ trays · .* racks$/.test(textNode.textContent)) textNode.textContent = `${number.format(s.traysRequired)} trays · ${number.format(s.racksRequired)} racks`;
        if (/Shared sifter/.test(textNode.textContent)) textNode.textContent = `${s.sifters} sifter${s.sifters === 1 ? "" : "s"} · ${number.format(s.sifterLoadKg)} kg/month load`;
      });
      const primaryElement = document.getElementById("scalePrimaryBottleneck");
      primaryElement.className = "rounded-lg border border-amber-300 bg-amber-50 p-4 text-amber-950";
      const actionButton = action => action ? `<button class="btn mt-3" type="button" data-scale-resolve="${escape(action.key)}" data-scale-value="${escape(action.value)}">${escape(action.label)}</button>` : "";
      primaryElement.innerHTML = `<div class="text-xs font-bold uppercase tracking-wide">Primary production bottleneck</div><div class="mt-1 text-xl font-extrabold">${escape(primary.name)}</div><p class="mt-1 text-sm">${escape(primary.why || primary.detail)}${bottlenecks.resources.length ? ` ${number.format(primary.utilization)}% is utilized, leaving ${fmtKg(primary.headroom)} of ${escape(primary.headroomLabel)} capacity.` : ""}</p>${primary.resolutions?.[0] ? `<p class="mt-2 text-sm font-bold">First resolution: ${escape(primary.resolutions[0])}</p>` : ""}${actionButton(primary.action)}`;
      document.getElementById("scaleConfiguration").innerHTML = [line("Breeder units",s.containers),line("Egg production",`${number.format(s.totalEggsPerBatchG*values.batchesPerMonth)} g / month`),line("Feeding / grow-out rooms",s.feedingRooms),line("Larvae trays",s.traysRequired),line("Rack bays",s.racksRequired),line("Breeder colony room",s.containers ? "1 shared" : 0),line("Incubation / nursery",s.containers ? "1 shared" : 0),line("Feed-preparation area",s.containers ? "1 shared" : 0),line("Sifters",s.sifters),line("Sifter load",fmtKg(s.sifterLoadKg)),line("Dryers",s.dryers),line("Total production FTE",s.fte),line("Added FTE funded",s.addedFte),line("Wet-larvae capacity",fmtKg(s.wetLarvaeKg),true),line("Dried-larvae output sold",fmtKg(s.driedLarvaeKg),true),line("Frass produced",fmtKg(s.frassKg),true)].join("");
      document.getElementById("scaleFinancialSummary").innerHTML = [line(`Dried larvae production cost${s.containers ? "" : " (indicative first setup)"}`,`${fmtUnitMoney(unitCostScenario.grossDriedLarvaeProductionCostPerKg)} / kg`),line(`Frass production cost${s.containers ? "" : " (indicative first setup)"}`,`${fmtUnitMoney(unitCostScenario.frassProductionCostPerKg)} / kg`),line("Net joint cost after frass credit",`${fmtUnitMoney(unitCostScenario.driedLarvaeProductionCostPerKg)} / kg dried larvae`),line("Excess frass contribution",`${fmtUnitMoney(unitCostScenario.excessFrassContributionPerDriedKg)} / kg dried larvae`),line("Retail product revenue",fmtMoney(s.driedLarvaeRevenue)),line("Frass revenue",fmtMoney(s.frassRevenue)),line("Total revenue",fmtMoney(s.revenue),true),line("Feedstock",`(${fmtMoney(s.feedCost)})`),line("Retail packaging and fulfilment",`(${fmtMoney(s.retailPackagingCost)})`),line("Payment / channel fees",`(${fmtMoney(s.retailChannelFees)})`),line("Marketing",`(${fmtMoney(s.marketingCost)})`),line("Frass handling",`(${fmtMoney(s.frassHandlingCost)})`),line("Added payroll",`(${fmtMoney(s.payroll)})`),line("Breeding-system operating cost",`(${fmtMoney(s.containerOpex)})`),line("Feeding-room climate and ventilation",`(${fmtMoney(s.feedingRoomOpex)})`),line("Facility rent",`(${fmtMoney(s.facilityRent)})`),line("Energy, water & maintenance",`(${fmtMoney(s.electricityCost+s.waterCost+s.maintenanceReserve)})`),line("Insurance, QA & waste",`(${fmtMoney(s.reliabilityCosts)})`),line("Fixed overhead",`(${fmtMoney(s.overhead)})`),line("Estimated EBITDA",fmtMoney(s.ebitda),true),line("Depreciation",`(${fmtMoney(s.monthlyDepreciation)})`),line("Interest",`(${fmtMoney(s.monthlyInterest)})`),line("Profit before tax",fmtMoney(s.profitBeforeTax)),line(`Article 5C exempt income (${number.format(values.article5cIncomeExemption)}%)`,fmtMoney(Math.max(0,s.profitBeforeTax)-s.taxableProfitAfter5c)),line("Article 5C tax benefit",fmtMoney(s.article5cTaxBenefit)),line("Taxable profit after Article 5C",fmtMoney(s.taxableProfitAfter5c)),line(`Income tax (${number.format(values.incomeTaxRate)}%)`,`(${fmtMoney(s.incomeTax)})`),line("Net profit",fmtMoney(s.netProfit),true),line("Annual net ROI",`${number.format(s.annualNetRoi)}%`,true),line("EBITDA payback",s.paybackMonths == null ? "No payback" : `${number.format(s.paybackMonths)} months`,true)].join("");
      const returnTimeline = investorPlanTimeline(s,values);
      const termValue = value => typeof value === "number" ? fmtMoney(value) : value;
      const equityEditor = returnTimeline.type === "equity" ? `<div class="border-b border-emerald-200 bg-emerald-50 p-4"><h4 class="font-extrabold text-emerald-950">Edit equity investment assumptions</h4><div class="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><label><span class="label">Equity offered</span><div class="mt-1 flex"><input class="input" style="border-radius:0" data-scale-investment-assumption="equityOwnershipPercent" type="number" min="0" max="100" step="0.1" value="${escape(values.equityOwnershipPercent)}"><span class="inline-flex items-center border border-l-0 border-zinc-300 bg-white px-3 text-xs">%</span></div></label><label><span class="label">Cash distributed</span><div class="mt-1 flex"><input class="input" style="border-radius:0" data-scale-investment-assumption="equityDistributionPercent" type="number" min="0" max="100" step="0.1" value="${escape(values.equityDistributionPercent)}"><span class="inline-flex items-center border border-l-0 border-zinc-300 bg-white px-3 text-xs">%</span></div></label><label><span class="label">Illustrative exit</span><div class="mt-1 flex"><input class="input" style="border-radius:0" data-scale-investment-assumption="equityExitYear" type="number" min="1" step="0.5" value="${escape(values.equityExitYear)}"><span class="inline-flex items-center border border-l-0 border-zinc-300 bg-white px-3 text-xs">years</span></div></label><label><span class="label">Exit valuation</span><div class="mt-1 flex"><input class="input" style="border-radius:0" data-scale-investment-assumption="equityExitEbitdaMultiple" type="number" min="0" step="0.1" value="${escape(values.equityExitEbitdaMultiple)}"><span class="inline-flex items-center border border-l-0 border-zinc-300 bg-white px-3 text-xs">× EBITDA</span></div></label></div></div>` : "";
      document.getElementById("scaleInvestmentTermsPlan").innerHTML = `<div class="border-b border-zinc-200 bg-zinc-50 px-4 py-3"><h3 class="font-extrabold">${escape(returnTimeline.label)} plan</h3><p class="mt-1 text-xs text-zinc-500">${escape(returnTimeline.summary)}</p></div>${equityEditor}<div class="grid gap-x-6 sm:grid-cols-2">${returnTimeline.terms.map(([label,value])=>`<div class="flex items-center justify-between gap-4 border-b px-4 py-3 text-sm"><span class="text-zinc-600">${escape(label)}</span><strong class="text-right tabular-nums">${escape(termValue(value))}</strong></div>`).join("")}</div><p class="p-4 text-xs text-zinc-500">Illustrative planning terms only. Legal rights, security, seniority, voting, dilution, default remedies, and tax treatment require formal agreements and professional advice.</p>`;
      document.getElementById("scaleInvestmentKpis").innerHTML = [card("Investment",fmtMoney(r.budget)),card("Planned required capital",fmtMoney(fundingRequired)),card("Funding gap to plan",fmtMoney(r.fundingGapToPlan)),card("Affordable setups",r.affordable.containers),card("Structure",returnTimeline.label),card("Investor capital",fmtMoney(returnTimeline.principal)),card("Expected total receipts",fmtMoney(returnTimeline.targetReturn)),card("Investor break-even",returnTimeline.paybackMonths == null ? "Not reached" : `${number.format(returnTimeline.paybackMonths)} months`)].join("");
      const returnPlot = { x:105, y:55, width:940, height:265 };
      const returnValues = returnTimeline.points.map(point=>point.value);
      const returnMin = Math.min(-1,...returnValues);
      const returnMax = Math.max(1,...returnValues);
      const returnRange = Math.max(1,returnMax-returnMin);
      const returnX = month => returnPlot.x + month/returnTimeline.horizonMonths*returnPlot.width;
      const returnY = value => returnPlot.y + (returnMax-value)/returnRange*returnPlot.height;
      const returnPolyline = returnTimeline.points.map(point=>`${returnX(point.month)},${returnY(point.value)}`).join(" ");
      const returnYearTicks = Array.from({ length:returnTimeline.horizonYears+1 },(_,year)=>year);
      const returnPaybackX = returnTimeline.paybackMonths == null ? null : returnX(Math.min(returnTimeline.horizonMonths,returnTimeline.paybackMonths));
      const returnTimelineMarkup = `<svg viewBox="0 0 1120 410" class="min-w-[900px] w-full" role="img" aria-labelledby="returnTimelineTitle returnTimelineDesc"><title id="returnTimelineTitle">${escape(returnTimeline.label)} return timeline</title><desc id="returnTimelineDesc">Cumulative investor receipts less the original capital invested. Hover over a point to see its month and value.</desc><rect width="1120" height="410" fill="#fff"/><text x="25" y="25" font-size="16" font-weight="800" fill="#0f172a">${escape(returnTimeline.label)} · cumulative investor return</text><text x="25" y="43" font-size="11" fill="#64748b">Investor receipts less original capital. Hover over a dot to see its value.</text>${[-1,-0.5,0,0.5,1].map(position=>{ const value=returnMin+(position+1)/2*returnRange; const lineY=returnY(value); return `<g><line x1="${returnPlot.x}" y1="${lineY}" x2="${returnPlot.x+returnPlot.width}" y2="${lineY}" stroke="#e2e8f0"/><text x="${returnPlot.x-10}" y="${lineY+4}" text-anchor="end" font-size="10" fill="#64748b">${escape(fmtMoney(value))}</text></g>`; }).join("")}${returnYearTicks.map(year=>{ const x=returnX(year*12); return `<g><line x1="${x}" y1="${returnPlot.y}" x2="${x}" y2="${returnPlot.y+returnPlot.height}" stroke="#f1f5f9"/><text x="${x}" y="${returnPlot.y+returnPlot.height+20}" text-anchor="middle" font-size="10" fill="#64748b">Year ${year}</text></g>`; }).join("")}<line x1="${returnPlot.x}" y1="${returnY(0)}" x2="${returnPlot.x+returnPlot.width}" y2="${returnY(0)}" stroke="#0f172a" stroke-width="2"/><polygon points="${returnPlot.x},${returnY(0)} ${returnPolyline} ${returnPlot.x+returnPlot.width},${returnY(0)}" fill="#dbeafe" opacity="0.55"/><polyline points="${returnPolyline}" fill="none" stroke="#2563eb" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>${returnTimeline.points.map(point=>`<circle cx="${returnX(point.month)}" cy="${returnY(point.value)}" r="5" fill="#2563eb" stroke="#fff" stroke-width="2" style="cursor:help"><title>Month ${point.month} · Cumulative investor return: ${escape(fmtMoney(point.value))}</title></circle>`).join("")}${returnPaybackX == null ? "" : `<line x1="${returnPaybackX}" y1="${returnPlot.y}" x2="${returnPaybackX}" y2="${returnPlot.y+returnPlot.height}" stroke="#0d9488" stroke-width="3" stroke-dasharray="7 5"/><circle cx="${returnPaybackX}" cy="${returnY(0)}" r="7" fill="#0d9488" style="cursor:help"><title>Investor break-even: ${number.format(returnTimeline.paybackMonths)} months</title></circle><text x="${Math.min(returnPlot.x+returnPlot.width-10,returnPaybackX+10)}" y="${returnY(0)-12}" font-size="11" font-weight="800" fill="#0f766e">Investor break-even ${number.format(returnTimeline.paybackMonths)} months</text>`}<g transform="translate(25 365)"><text x="0" y="0" font-size="11" font-weight="800" fill="#0f172a">Investor capital ${escape(fmtMoney(returnTimeline.principal))}</text><text x="270" y="0" font-size="11" font-weight="800" fill="#0f172a">Ramp receipt ${escape(fmtMoney(returnTimeline.monthlyRamp))}/month</text><text x="540" y="0" font-size="11" font-weight="800" fill="#0f172a">Steady receipt ${escape(fmtMoney(returnTimeline.monthlySteady))}/month</text><text x="810" y="0" font-size="11" font-weight="800" fill="#0f172a">${returnTimeline.paybackMonths == null ? "No modeled investor payback" : `${number.format(returnTimeline.paybackMonths)} month investor payback`}</text></g></svg>`;
      document.getElementById("scaleInvestmentReturnTimeline").innerHTML = returnTimelineMarkup;
      const overviewReturnTimeline = document.getElementById("scaleOverviewReturnTimeline");
      if (overviewReturnTimeline) overviewReturnTimeline.innerHTML = returnTimelineMarkup.replaceAll("returnTimelineTitle","overviewReturnTimelineTitle").replaceAll("returnTimelineDesc","overviewReturnTimelineDesc");
      const netSaleRate = 1-rate(values.retailReturnRatePercent);
      const variableRevenueRate = rate(values.retailChannelFeePercent)+rate(values.marketingRevenuePercent);
      const driedContributionPerKg = netSaleRate*(positive(values.driedLarvaePricePerKg)*(1-variableRevenueRate)-positive(values.retailPackagingCostPerKg));
      const frassContributionPerKg = netSaleRate*(positive(values.frassSalePricePerKg)*(1-variableRevenueRate)-positive(values.retailPackagingCostPerKg));
      const nonRetailCosts = Math.max(0,s.monthlyCosts-s.retailPackagingCost-s.retailChannelFees-s.marketingVariableCost);
      const startingDriedDemand=positive(values.driedLarvaeStartingMonthlyDemandKg);
      const startingFrassDemand=positive(values.frassStartingMonthlyDemandKg);
      const startingMixContribution=startingDriedDemand*driedContributionPerKg+startingFrassDemand*frassContributionPerKg;
      const breakEvenMix = extra => {
        if (startingMixContribution<=0) return null;
        const scale=Math.max(0,nonRetailCosts+extra)/startingMixContribution;
        return {driedKg:startingDriedDemand*scale,frassKg:startingFrassDemand*scale};
      };
      const operationsBreakEven=breakEvenMix(0);
      const investorBreakEven=breakEvenMix(returnTimeline.monthlySteady);
      const rampMonths=Math.max(1,Math.round(positive(values.operationalRampMonths)));
      const setupMonths=Math.max(1,Math.ceil(s.criticalPathWeeks/(52/12)));
      const forecast = returnTimeline.financialForecast;
      const yearDriedLarvaeKg = forecast.slice(0,12).reduce((sum,item)=>sum+item.driedLarvaeSoldKg,0);
      const yearFrassKg = forecast.slice(0,12).reduce((sum,item)=>sum+item.frassSoldKg,0);
      const yearRevenue = forecast.slice(0,12).reduce((sum,item)=>sum+item.retailRevenue,0);
      const firstCapacityMonth = forecast.find(item=>item.driedLarvaeShortfallKg>0||item.frassShortfallKg>0)?.month || null;
      document.getElementById("scaleSalesKpis").innerHTML = [card("Dried larvae production cost",`${fmtUnitMoney(unitCostScenario.grossDriedLarvaeProductionCostPerKg)} / kg`,`${unitCostBasis} · gross manufacturing cost before frass revenue`),card("Frass production cost",`${fmtUnitMoney(unitCostScenario.frassProductionCostPerKg)} / kg`,`${unitCostBasis} · direct by-product cost`),card("Production capacity",`${fmtKg(s.driedLarvaeCapacityKg)} dried larvae`,`${fmtKg(s.frassKg)} frass / month`),card("Combined break-even",operationsBreakEven?`${fmtKg(operationsBreakEven.driedKg)} dried larvae`:"Unavailable",operationsBreakEven?`${fmtKg(operationsBreakEven.frassKg)} frass / month · current demand mix`:"Sales contribution is not positive"),card("Year 1 sold output",`${fmtKg(yearDriedLarvaeKg)} dried larvae`,`${fmtKg(yearFrassKg)} frass · ${fmtMoney(yearRevenue+forecast.slice(0,12).reduce((sum,item)=>sum+item.frassRevenue,0))} revenue`),card("Operational ramp",`${rampMonths} months`,firstCapacityMonth?`Demand exceeds an output capacity from month ${firstCapacityMonth}`:"Demand stays within both output capacities")].join("");
      document.getElementById("scaleSalesRequirements").innerHTML = [line("Dried-larvae production capacity",`${fmtKg(s.driedLarvaeCapacityKg)} / month`,true),line("Frass production capacity",`${fmtKg(s.frassKg)} / month`,true),line("Starting dried-larvae demand",`${fmtKg(startingDriedDemand)} / month`),line("Starting frass demand",`${fmtKg(startingFrassDemand)} / month`),line("Dried-larvae contribution",`${fmtMoney(driedContributionPerKg)} / fulfilled kg`),line("Frass contribution",`${fmtMoney(frassContributionPerKg)} / fulfilled kg`),line("Combined break-even mix",operationsBreakEven?`${fmtKg(operationsBreakEven.driedKg)} dried larvae + ${fmtKg(operationsBreakEven.frassKg)} frass / month`:"Sales contribution is not positive",true),line(`Break-even mix + ${returnTimeline.label}`,investorBreakEven?`${fmtKg(investorBreakEven.driedKg)} dried larvae + ${fmtKg(investorBreakEven.frassKg)} frass / month`:"Sales contribution is not positive",true)].join("");
      document.getElementById("scaleSalesForecast").innerHTML = `<div class="border-b bg-amber-50 px-4 py-3 text-sm text-amber-950">Month 1 starts setup. Commercial production begins in month ${setupMonths+1}, followed by the ${rampMonths}-month operating ramp.</div><table class="w-full min-w-[1820px] text-sm"><thead class="bg-zinc-50"><tr><th class="p-3 text-left">Month</th><th class="p-3 text-left">Phase</th><th class="p-3 text-right">Ramp</th><th class="p-3 text-right">Dried demand</th><th class="p-3 text-right">Dried available</th><th class="p-3 text-right">Dried sold</th><th class="p-3 text-right">Dried unmet</th><th class="p-3 text-right">Frass demand</th><th class="p-3 text-right">Frass available</th><th class="p-3 text-right">Frass sold</th><th class="p-3 text-right">Frass unmet</th><th class="p-3 text-right">Revenue</th><th class="p-3 text-right">Expenses</th><th class="p-3 text-right">EBITDA</th><th class="p-3 text-right">Financing interest</th><th class="p-3 text-right">Net profit</th><th class="p-3 text-right">Investor payment</th><th class="p-3 text-right">Cash retained</th></tr></thead><tbody>${forecast.map(item=>`<tr class="border-t"><td class="p-3">Month ${item.month}</td><td class="p-3">${item.phase}</td><td class="p-3 text-right">${number.format(item.operationalRamp*100)}%</td><td class="p-3 text-right">${fmtKg(item.driedLarvaeDemandKg)}</td><td class="p-3 text-right">${fmtKg(item.availableDriedLarvaeKg)}</td><td class="p-3 text-right font-bold">${fmtKg(item.driedLarvaeSoldKg)}</td><td class="p-3 text-right ${item.driedLarvaeShortfallKg?"font-bold text-red-700":"text-zinc-500"}">${fmtKg(item.driedLarvaeShortfallKg)}</td><td class="p-3 text-right">${fmtKg(item.frassDemandKg)}</td><td class="p-3 text-right">${fmtKg(item.availableFrassKg)}</td><td class="p-3 text-right font-bold">${fmtKg(item.frassSoldKg)}</td><td class="p-3 text-right ${item.frassShortfallKg?"font-bold text-red-700":"text-zinc-500"}">${fmtKg(item.frassShortfallKg)}</td><td class="p-3 text-right font-bold">${fmtMoney(item.revenue)}</td><td class="p-3 text-right">${fmtMoney(item.expenses)}</td><td class="p-3 text-right font-bold ${item.ebitda>=0?"text-emerald-700":"text-red-700"}">${fmtMoney(item.ebitda)}</td><td class="p-3 text-right">${fmtMoney(item.financingInterest)}</td><td class="p-3 text-right font-bold ${item.netProfit>=0?"text-violet-700":"text-red-700"}">${fmtMoney(item.netProfit)}</td><td class="p-3 text-right font-bold text-amber-700">${fmtMoney(item.investorPayment)}</td><td class="p-3 text-right font-bold ${item.retainedCash>=0?"text-cyan-700":"text-red-700"}">${fmtMoney(item.retainedCash)}</td></tr>`).join("")}</tbody></table>`;
      const growthPlot={x:90,y:55,width:920,height:260};
      const growthSeries=[{key:"revenue",label:"Revenue",color:"#16a34a"},{key:"expenses",label:"Expenses",color:"#dc2626"},{key:"ebitda",label:"EBITDA",color:"#2563eb"},{key:"netProfit",label:"Net profit after interest",color:"#7c3aed"},{key:"investorPayment",label:"Investor payment",color:"#d97706"},{key:"retainedCash",label:"Cash retained",color:"#0891b2"}];
      const growthValues=[s.ebitda,...forecast.flatMap(item=>growthSeries.map(series=>item[series.key]))];
      const growthMin=Math.min(0,...growthValues),growthMax=Math.max(1,...growthValues),growthRange=Math.max(1,growthMax-growthMin);
      const growthX=index=>growthPlot.x+(index/(forecast.length-1))*growthPlot.width;
      const growthY=value=>growthPlot.y+(growthMax-value)/growthRange*growthPlot.height;
      const growthTicks=Array.from({length:5},(_,index)=>growthMin+(growthRange*index/4));
      const planEbitdaY=growthY(s.ebitda);
      const planEbitdaMonth=forecast.find(item=>Math.abs(item.ebitda-s.ebitda)<0.01)?.month||null;
      const growthChart=`<svg viewBox="0 0 1120 400" class="min-w-[1100px] w-full" role="img" aria-labelledby="salesGrowthTitle salesGrowthDesc"><title id="salesGrowthTitle">Retail financial growth timeline</title><desc id="salesGrowthDesc">Twenty-four-month forecast of revenue, phased expenses, EBITDA, net profit after financing interest, investor payments and cash retained. Hover over a point to see its value.</desc><rect width="1120" height="400" fill="#fff"/><text x="25" y="25" font-size="16" font-weight="800" fill="#0f172a">Financial growth driven by predicted product sales · 24 months</text><text x="25" y="43" font-size="11" fill="#64748b">${escape(returnTimeline.label)} terms drive interest, investor payments and retained cash; hover over a dot to see its value.</text>${growthTicks.map(value=>`<g><line x1="${growthPlot.x}" y1="${growthY(value)}" x2="${growthPlot.x+growthPlot.width}" y2="${growthY(value)}" stroke="#e2e8f0"/><text x="${growthPlot.x-10}" y="${growthY(value)+4}" text-anchor="end" font-size="10" fill="#64748b">${escape(fmtMoney(value))}</text></g>`).join("")}${forecast.map((item,index)=>`<g><line x1="${growthX(index)}" y1="${growthPlot.y}" x2="${growthX(index)}" y2="${growthPlot.y+growthPlot.height}" stroke="#f8fafc"/><text x="${growthX(index)}" y="${growthPlot.y+growthPlot.height+20}" text-anchor="middle" font-size="8" fill="#64748b">M${item.month}</text></g>`).join("")}<line x1="${growthPlot.x}" y1="${growthY(0)}" x2="${growthPlot.x+growthPlot.width}" y2="${growthY(0)}" stroke="#334155" stroke-width="1.5"/><line x1="${growthPlot.x}" y1="${planEbitdaY}" x2="${growthPlot.x+growthPlot.width}" y2="${planEbitdaY}" stroke="#0f172a" stroke-width="2" stroke-dasharray="8 5"/><text x="${growthPlot.x+growthPlot.width-4}" y="${planEbitdaY-7}" text-anchor="end" font-size="10" font-weight="800" fill="#0f172a">Current plan EBITDA ${escape(fmtMoney(s.ebitda))}${planEbitdaMonth?` · reached M${planEbitdaMonth}`:" · not reached in 24 months"}</text>${growthSeries.map(series=>`<polyline points="${forecast.map((item,index)=>`${growthX(index)},${growthY(item[series.key])}`).join(" ")}" fill="none" stroke="${series.color}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>${forecast.map((item,index)=>`<circle cx="${growthX(index)}" cy="${growthY(item[series.key])}" r="5" fill="${series.color}" stroke="#fff" stroke-width="1.5" style="cursor:help"><title>Month ${item.month} · ${series.label}: ${escape(fmtMoney(item[series.key]))}</title></circle>`).join("")}`).join("")}<g transform="translate(30 365)">${growthSeries.map((series,index)=>`<g transform="translate(${index*180} 0)"><line x1="0" y1="0" x2="24" y2="0" stroke="${series.color}" stroke-width="4"/><text x="30" y="4" font-size="9" font-weight="800" fill="#334155">${series.label}</text></g>`).join("")}</g></svg>`;
      document.getElementById("scaleSalesGrowthChart").innerHTML=growthChart;
      const outputPlot={x:90,y:55,width:920,height:260};
      const outputSeries=[{key:"availableDriedLarvaeKg",label:"Dried larvae available",color:"#2563eb",dash:"8 5"},{key:"driedLarvaeSoldKg",label:"Dried larvae sold",color:"#0f766e",dash:""},{key:"availableFrassKg",label:"Frass available",color:"#a16207",dash:"8 5"},{key:"frassSoldKg",label:"Frass sold",color:"#65a30d",dash:""}];
      const outputRevenueSeries=[{key:"retailRevenue",label:"Dried-larvae revenue",color:"#7c3aed"},{key:"frassRevenue",label:"Frass revenue",color:"#dc2626"}];
      const showingRevenue=salesOutputMode==="revenue";
      const activeOutputSeries=showingRevenue?outputRevenueSeries:outputSeries;
      const outputMax=Math.max(1,...forecast.flatMap(item=>activeOutputSeries.map(series=>item[series.key])));
      const outputX=index=>outputPlot.x+(index/(forecast.length-1))*outputPlot.width;
      const outputY=value=>outputPlot.y+(outputMax-value)/outputMax*outputPlot.height;
      const outputTicks=Array.from({length:5},(_,index)=>outputMax*index/4);
      const outputValue=value=>showingRevenue?fmtMoney(value):fmtKg(value);
      const outputChart=`<svg viewBox="0 0 1120 400" class="min-w-[1100px] w-full" role="img" aria-labelledby="salesOutputTitle salesOutputDesc"><title id="salesOutputTitle">Dried larvae and frass ${showingRevenue?"revenue":"sold output"} timeline</title><desc id="salesOutputDesc">Twenty-four-month forecast with a twelve-month operating ramp, showing ${showingRevenue?"separate dried-larvae and frass revenue":"available and sold kilograms of dried larvae and frass"}. Hover over a point to see its value.</desc><rect width="1120" height="400" fill="#fff"/><text x="25" y="25" font-size="16" font-weight="800" fill="#0f172a">Dried larvae and frass · ${showingRevenue?"revenue":"sold output"} · 24 months</text><text x="25" y="43" font-size="11" fill="#64748b">12-month ramp · ${showingRevenue?"Revenue is separated by output and follows predicted sales.":"Dashed lines show available physical output; solid lines show forecast sold output."} Hover over a dot to see its value.</text>${outputTicks.map(value=>`<g><line x1="${outputPlot.x}" y1="${outputY(value)}" x2="${outputPlot.x+outputPlot.width}" y2="${outputY(value)}" stroke="#e2e8f0"/><text x="${outputPlot.x-10}" y="${outputY(value)+4}" text-anchor="end" font-size="10" fill="#64748b">${escape(outputValue(value))}</text></g>`).join("")}${forecast.map((item,index)=>`<g><line x1="${outputX(index)}" y1="${outputPlot.y}" x2="${outputX(index)}" y2="${outputPlot.y+outputPlot.height}" stroke="#f8fafc"/><text x="${outputX(index)}" y="${outputPlot.y+outputPlot.height+20}" text-anchor="middle" font-size="8" fill="#64748b">M${item.month}</text></g>`).join("")}${activeOutputSeries.map(series=>`<polyline points="${forecast.map((item,index)=>`${outputX(index)},${outputY(item[series.key])}`).join(" ")}" fill="none" stroke="${series.color}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"${series.dash?` stroke-dasharray="${series.dash}"`:""}/>${forecast.map((item,index)=>`<circle cx="${outputX(index)}" cy="${outputY(item[series.key])}" r="5" fill="${series.color}" stroke="#fff" stroke-width="1.5" style="cursor:help"><title>Month ${item.month} · ${series.label}: ${escape(outputValue(item[series.key]))}</title></circle>`).join("")}`).join("")}<g transform="translate(${showingRevenue?300:45} 365)">${activeOutputSeries.map((series,index)=>`<g transform="translate(${index*(showingRevenue?300:255)} 0)"><line x1="0" y1="0" x2="24" y2="0" stroke="${series.color}" stroke-width="4"${series.dash?` stroke-dasharray="${series.dash}"`:""}/><text x="30" y="4" font-size="10" font-weight="800" fill="#334155">${series.label}</text></g>`).join("")}</g></svg>`;
      document.getElementById("scaleSalesOutputChart").innerHTML=outputChart;
      const outputToggle=document.getElementById("scaleSalesOutputToggle");
      outputToggle.textContent=showingRevenue?"Show sold output":"Show revenue";
      outputToggle.setAttribute("aria-pressed",String(showingRevenue));
      const actualStatus=document.getElementById("scaleSalesActualsStatus");
      const actualMonths=document.getElementById("scaleSalesActualMonths");
      const actualProducts=document.getElementById("scaleSalesProductMix");
      if (retailActuals?.catalogProducts?.length) {
        actualStatus.className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-950";
        actualStatus.innerHTML=`<strong>Using ${number.format(retailActuals.catalogProducts.length)} live GRUBZ catalogue products and the current ${escape(returnTimeline.label.toLowerCase())} plan.</strong> SKU prices and weights come from Products; production capacity, expenses, EBITDA, net profit and investor payments come from the active Scale Planning configuration.${retailActuals.year?` July–November ${retailActuals.year} sales remain visible only as a historical comparison.`:""}`;
        actualMonths.innerHTML=retailActuals.year?`<table class="w-full min-w-[500px] text-sm"><thead class="bg-zinc-50"><tr><th class="p-3 text-left">Month</th><th class="p-3 text-right">Product weight sold</th><th class="p-3 text-right">Item revenue</th></tr></thead><tbody>${retailActuals.months.map(month=>`<tr class="border-t"><td class="p-3">${escape(month.label)}</td><td class="p-3 text-right">${fmtKg(month.weightKg)}</td><td class="p-3 text-right font-bold">${fmtMoney(month.revenueCents/100)}</td></tr>`).join("")}</tbody></table>`:"<p class=\"p-4 text-zinc-500\">No July–November sales period was found. This does not affect the catalogue-based plan.</p>";
        const catalogRows=retailActuals.catalogProducts.map(product=>{
          const name=String(product.name||product.id||"Product"); const components=productComponents(product); const category=components.driedLarvaeGrams&&components.frassGrams?"Bundle":components.frassGrams?"Frass":"Dried larvae";
          const price=positive(product.amount)/100;
          const contentKg=(components.driedLarvaeGrams+components.frassGrams)/1000;
          return {name,category,price,pricePerKg:contentKg?price/contentKg:0,components};
        });
        actualProducts.innerHTML=`<table class="w-full min-w-[760px] text-sm"><thead class="bg-zinc-50"><tr><th class="p-3 text-left">Real product</th><th class="p-3 text-left">Type</th><th class="p-3 text-right">Dried larvae</th><th class="p-3 text-right">Frass</th><th class="p-3 text-right">Live price</th><th class="p-3 text-right">Price / kg of contents</th></tr></thead><tbody>${catalogRows.map(row=>`<tr class="border-t"><td class="p-3 font-bold">${escape(row.name)}</td><td class="p-3 text-zinc-500">${row.category}</td><td class="p-3 text-right">${fmtKg(row.components.driedLarvaeGrams/1000)}</td><td class="p-3 text-right">${fmtKg(row.components.frassGrams/1000)}</td><td class="p-3 text-right">${fmtMoney(row.price)}</td><td class="p-3 text-right font-bold">${fmtMoney(row.pricePerKg)}</td></tr>`).join("")}</tbody></table>`;
      } else {
        actualMonths.innerHTML="<p class=\"p-4 text-zinc-500\">Waiting for authenticated order history.</p>";
        actualProducts.innerHTML="<p class=\"p-4 text-zinc-500\">Waiting for the live product catalogue.</p>";
      }
      const investmentRows = [["Breeding, sifting and drying equipment",`${s.containers} breeder units · ${s.sifters} sifters · ${s.dryers} dryers`,s.coreEquipmentCapex-s.feedingSystemCapex],["Feeding-room climate + feed-preparation equipment","Dedicated feeding-system component",s.feedingSystemCapex],["Trays, shelving, bins, support equipment and spares","Quantity-driven schedule",s.productionSupportCapex],["Facility fit-out",`${number.format(s.facilityAreaM2)} m² × ${fmtMoney(values.fitOutCapexPerM2)}`,s.fitOutCapex],["Permits, HACCP and validation","One-time allowance",s.complianceCapex],["Pre-opening operating cash",`${cashPlan.setupMonths} setup and commissioning months`,cashPlan.setupOperatingCash],["Initial inventory",`${number.format(s.inventoryMonths)} months`,cashPlan.initialInventory],["Ramp losses and collection timing",`${number.format(values.receivableDays)} customer payment days`,cashPlan.rampAndReceivablesExposure],["Peak cash need","Lowest closing-cash balance",cashPlan.peakCashNeed],["Contingency",`${number.format(values.contingency)}% of physical setup`,cashPlan.contingencyReserve],["Minimum cash buffer","Editable assumption",cashPlan.minimumCashBuffer],["Required capital","Cash low point plus reserves",cashPlan.requiredCapital]];
      document.getElementById("scaleInvestmentTable").innerHTML = investmentRows.map((row,index)=>`<tr class="border-t ${index === investmentRows.length-1 ? "bg-zinc-50 font-extrabold" : ""}"><td class="p-3">${escape(row[0])}</td><td class="p-3 text-right text-zinc-500">${escape(row[1])}</td><td class="p-3 text-right tabular-nums">${escape(fmtMoney(row[2]))}</td></tr>`).join("");
      const affordableScenarios = r.ladder.filter(item => item.fundingRequired <= r.budget);
      const bestAffordableEbitda = affordableScenarios.length ? Math.max(...affordableScenarios.map(item => item.ebitda)) : null;
      document.getElementById("scaleScenarioLadder").innerHTML = `<table class="w-full min-w-[880px] text-sm"><thead><tr class="bg-zinc-50"><th class="p-2 text-left">Breeding units</th><th class="p-2 text-right">Dryers</th><th class="p-2 text-right">FTE</th><th class="p-2 text-right">Wet larvae / month</th><th class="p-2 text-right">Frass / month</th><th class="p-2 text-right">Monthly EBITDA</th><th class="p-2 text-right">Funding required</th><th class="p-2 text-right">Status / action</th></tr></thead><tbody>${r.ladder.map(item=>{ const requiredInvestment=Math.ceil(item.fundingRequired); const affordable=requiredInvestment<=r.budget; const best=affordable && item.ebitda===bestAffordableEbitda; const gap=Math.max(0,requiredInvestment-r.budget); return `<tr class="border-t ${best ? "bg-amber-50" : ""}"><td class="p-2">${item.containers}</td><td class="p-2 text-right">${item.dryers}</td><td class="p-2 text-right">${item.fte}</td><td class="p-2 text-right">${escape(fmtKg(item.wetLarvaeKg))}</td><td class="p-2 text-right">${escape(fmtKg(item.frassKg))}</td><td class="p-2 text-right font-extrabold tabular-nums ${item.ebitda >= 0 ? "text-emerald-700" : "text-red-700"}">${escape(fmtMoney(item.ebitda))}${best ? `<span class="ml-2 inline-flex bg-amber-200 px-2 py-0.5 text-xs font-extrabold uppercase tracking-wide text-amber-950">Best</span>` : ""}</td><td class="p-2 text-right">${escape(fmtMoney(item.fundingRequired))}</td><td class="p-2 text-right">${affordable ? `<span class="inline-flex items-center justify-end gap-2"><span class="font-bold text-emerald-700">Affordable</span><button class="btn-soft whitespace-nowrap" type="button" data-scale-pdf="${item.containers}">Download PDF</button></span>` : `<button class="btn-soft whitespace-nowrap text-red-700" type="button" data-scale-resolve="investment" data-scale-value="${requiredInvestment}" data-scale-planned-setups="${item.containers}" title="Increase investment by ${escape(fmtMoney(gap))} and select the ${item.containers}-unit plan">Fund ${item.containers} breeding unit${item.containers === 1 ? "" : "s"} (+${escape(fmtMoney(gap))})</button>`}</td></tr>`; }).join("")}</tbody></table>`;
      document.getElementById("scaleCapacityKpis").innerHTML = [card("Egg capacity / breeder unit",`${number.format(values.eggsPerBatchG)} g / batch`),card("Total eggs / batch",`${number.format(s.totalEggsPerBatchG)} g`),card("Prepared feed / month",fmtKg(s.preparedFeedKg)),card("Wet larvae / month",fmtKg(s.wetLarvaeKg)),card("Dried larvae capacity",fmtKg(s.driedLarvaeCapacityKg),`${number.format(values.postHarvestRejectPercent)}% post-harvest losses`),card("Dryers required",s.dryers,`${number.format(values.dryerAvailabilityPercent)}% availability`),card("Effective drying capacity",fmtKg(s.dryers*s.dryerMonthlyCapacityKg+s.backupDryingCapacityKg),`${number.format(s.dryerOperatingHours)} equipment-hours/month`),card("Feeding rooms",s.feedingRooms,`${number.format(values.feedingRoomTargetUtilization)}% planning ceiling`),card("Effective room capacity",fmtKg(s.feedingRooms*s.feedingRoomEffectiveCapacityKg),`${number.format(values.consecutiveMonthThroughputPercent)}% consecutive-month factor`),card("Production FTE",s.fte,`${s.shiftCoverageFte} required for shift cover`),card("Sifters required",s.sifters,`${number.format(s.sifterLoadKg)} kg/month separation load`),card("Sifter planned capacity",fmtKg(s.sifters*s.sifterPlannedCapacityKg),`${number.format(values.sifterTargetUtilization)}% maximum planned utilization`)].join("");
      const resolutionItems = items => (Array.isArray(items) ? items : []).map(item=>`<li>${escape(item)}</li>`).join("");
      const bottleneckCard = (resource,index) => `<section class="p-4 ${index === 0 ? "bg-amber-50" : ""}"><div class="flex flex-wrap items-start justify-between gap-2"><div><div class="font-extrabold">${index === 0 ? "Primary: " : ""}${escape(resource.name)}</div><div class="mt-1 text-xs text-zinc-500">${escape(resource.detail)}</div></div><div class="font-extrabold tabular-nums">${number.format(resource.utilization)}% utilized</div></div><p class="mt-2">${escape(resource.why)}</p><p class="mt-1 text-zinc-600">Remaining headroom: <strong>${escape(fmtKg(resource.headroom))} ${escape(resource.headroomLabel)}</strong></p><div class="mt-3 font-bold">Ways to resolve it</div><ul class="mt-1 list-disc space-y-1 pl-5 text-zinc-700">${resolutionItems(resource.resolutions)}</ul>${actionButton(resource.action)}</section>`;
      const expansionCard = `<section class="p-4"><div class="font-extrabold">Expansion constraint: ${escape(bottlenecks.expansion.name)}</div><p class="mt-1">${escape(bottlenecks.expansion.detail)}</p><ul class="mt-2 list-disc space-y-1 pl-5 text-zinc-700">${resolutionItems(bottlenecks.expansion.resolutions)}</ul>${actionButton(bottlenecks.expansion.action)}</section>`;
      const commercialCard = `<section class="p-4"><div class="font-extrabold">Commercial constraints</div><p class="mt-1 text-zinc-600">Dried-larvae sales utilization is ${number.format(values.salesUtilization)}%; frass sales utilization is ${number.format(values.frassSalesUtilization)}%. These limit sold output and revenue, but do not limit physical production.</p></section>`;
      document.getElementById("scaleBottleneckAnalysis").innerHTML = bottlenecks.resources.length ? `${bottlenecks.resources.map(bottleneckCard).join("")}${expansionCard}${commercialCard}` : expansionCard;
      document.getElementById("scaleCapacityFormula").innerHTML = [formulaLine("Total eggs per batch",`${s.containers} breeding units × ${values.eggsPerBatchG} g/unit`,`${number.format(s.totalEggsPerBatchG)} g`),formulaLine("Dry feedstock per batch",`${number.format(s.totalEggsPerBatchG)} g total eggs × ${values.dryFeedPerGramEggsKg} kg/g`,fmtKg(s.batchDryFeedKg)),formulaLine("Prepared feed per month",`${values.batchesPerMonth} batches × ${number.format(s.batchDryFeedKg)} kg × water factor ${number.format(1+values.waterLitersPer25Kg/25)}`,fmtKg(s.preparedFeedKg)),formulaLine("Wet-larvae capacity",`${number.format(s.totalEggsPerBatchG)} g eggs × ${values.batchesPerMonth} batches × ${values.theoreticalWetLarvaePerGramEggsKg} kg/g × ${values.hatchSuccess}% × ${values.survivalToHarvest}%`,fmtKg(s.wetLarvaeKg)),formulaLine("Effective dryer capacity",`${s.dryers} dryers × ${number.format(s.dryerMonthlyCapacityKg)} kg availability-adjusted capacity + ${number.format(s.backupDryingCapacityKg)} kg backup`,fmtKg(s.dryers*s.dryerMonthlyCapacityKg+s.backupDryingCapacityKg)),formulaLine("Dried output sold",`${number.format(s.wetLarvaeKg)} kg wet × ${values.driedRecovery}% recovery × ${number.format(100-values.postHarvestRejectPercent)}% accepted × ${values.salesUtilization}% sold`,fmtKg(s.driedLarvaeKg)),formulaLine("Frass produced",`${number.format(s.preparedFeedKg)} kg prepared feed × ${values.frassYieldPreparedFeed}% yield`,fmtKg(s.frassKg)),formulaLine("Frass sold",`${number.format(s.frassKg)} kg frass × ${values.frassSalesUtilization}% sold`,fmtKg(s.frassSoldKg))].join("");
      document.getElementById("scaleWorkforceKpis").innerHTML = [card("Production FTE",s.fte),card("Shift-coverage minimum",s.shiftCoverageFte,`${number.format(values.absenceCoveragePercent)}% absence cover`),card("Added FTE",s.addedFte),card("Feed per FTE",fmtKg(values.preparedFeedPerStaffHourKg*values.productiveHoursPerFte)),card("Monthly recurring cost",fmtMoney(s.monthlyCosts))].join("");
      document.getElementById("scaleRecurringCosts").innerHTML = [line("Dry feedstock",fmtMoney(s.feedCost)),line("Frass handling and processing",fmtMoney(s.frassHandlingCost)),line("Packaging and fulfilment",fmtMoney(s.retailPackagingCost)),line("Payment / channel fees",fmtMoney(s.retailChannelFees)),line(`Marketing (${fmtMoney(s.marketingFixedCost)} fixed + ${number.format(values.marketingRevenuePercent)}% of revenue)`,fmtMoney(s.marketingCost)),line(`Production payroll (${s.fte} FTE; loaded cost)`,fmtMoney(s.payroll)),line("Breeding-system operating cost",fmtMoney(s.containerOpex)),line("Feeding-room climate and ventilation",fmtMoney(s.feedingRoomOpex)),line("Facility rent",fmtMoney(s.facilityRent)),line("Drying electricity",fmtMoney(s.electricityCost)),line("Process water / treatment",fmtMoney(s.waterCost)),line("Maintenance reserve",fmtMoney(s.maintenanceReserve)),line("Insurance",fmtMoney(values.insuranceMonthly)),line("Lab testing and QA",fmtMoney(values.labTestingMonthly)),line("Waste disposal and pest control",fmtMoney(values.wasteDisposalMonthly)),line("Fixed overhead (management and other overhead must be included here)",fmtMoney(s.overhead)),line("Total monthly cost",fmtMoney(s.monthlyCosts),true)].join("");
      document.getElementById("scaleStaffingFormula").innerHTML = formulaLine("Feed-handling FTE",`${number.format(s.preparedFeedKg)} kg prepared feed ÷ (${values.preparedFeedPerStaffHourKg} kg/hour × ${values.productiveHoursPerFte} hours/FTE)`,`${Math.ceil(s.preparedFeedKg/(values.preparedFeedPerStaffHourKg*values.productiveHoursPerFte))} FTE`)+formulaLine("Shift-coverage FTE",`${values.minimumOperatorsPerShift} operators × ${values.productionShiftsPerDay} shift/day × ${values.productionDaysPerMonth} days × ${values.shiftHours} hours × ${number.format(100+values.absenceCoveragePercent)}% cover ÷ ${values.productiveHoursPerFte} hours/FTE`,`${s.shiftCoverageFte} FTE`)+formulaLine("Funded production FTE","Maximum of handling, shift coverage and minimum staffing",`${s.fte} FTE`)+formulaLine("Production payroll",`${s.fte} FTE × ${fmtMoney(values.monthlyCostPerAddedFte)} loaded cost`,`${fmtMoney(s.payroll)} / month`);
      document.getElementById("scaleSiteKpis").innerHTML = [card("Facility area",`${number.format(s.facilityAreaM2)} m²`),card("Fit-out capex",fmtMoney(s.fitOutCapex)),card("Monthly occupancy",fmtMoney(s.facilityRent)),card("Utilities + maintenance",fmtMoney(s.electricityCost+s.waterCost+s.maintenanceReserve))].join("");
      document.getElementById("scaleFacilityPlan").innerHTML = [line("Breeder colony room",`${number.format(s.containers ? values.breederRoomAreaM2 : 0)} m²`),line("Incubation and nursery",`${number.format(s.containers ? values.incubationNurseryAreaM2 : 0)} m²`),line("Feed preparation and hydration",`${number.format(s.containers ? values.feedPreparationAreaM2 : 0)} m²`),line("Feeding / grow-out rooms",`${number.format(s.feedingGrowOutAreaM2)} m²`),line("Harvesting, drying and sifting",`${number.format(s.containers ? values.sharedProcessingAreaM2 : 0)} m²`),line("Storage and dispatch",`${number.format(s.containers ? values.storageAreaM2 : 0)} m²`),line("Total planned footprint",`${number.format(s.facilityAreaM2)} m²`,true),line("Fit-out allowance",fmtMoney(s.fitOutCapex)),line("Monthly rent",fmtMoney(s.facilityRent),true)].join("");
      document.getElementById("scaleUtilityPlan").innerHTML = [line("Drying-process electricity",`${number.format(s.dryingProcessKwh)} kWh`),line("Dryer runtime electricity",`${number.format(s.dryerRuntimeKwh)} kWh`),line("Feeding-room electricity",`${number.format(s.feedingRoomElectricityKwh)} kWh`),line("Total electricity",`${number.format(s.electricityKwh)} kWh · ${fmtMoney(s.electricityCost)}`,true),line("Additional process water",`${number.format(s.processWaterM3)} m³ · ${fmtMoney(s.waterCost)}`),line("Maintenance reserve",fmtMoney(s.maintenanceReserve)),line("Insurance",fmtMoney(s.containers ? values.insuranceMonthly : 0)),line("Lab testing / QA",fmtMoney(s.containers ? values.labTestingMonthly : 0)),line("Waste and pest control",fmtMoney(s.containers ? values.wasteDisposalMonthly : 0)),line("Total utilities & reliability",fmtMoney(s.electricityCost+s.waterCost+s.maintenanceReserve+s.reliabilityCosts),true)].join("");
      const supportRows = [
        ["Larvae trays",s.traysRequired,fmtMoney(values.trayCostEach),s.trayCapex],
        ["Food-safe rack shelving",s.racksRequired,fmtMoney(values.rackCostEach),s.rackCapex],
        ["Feed bins",s.feedBinsRequired,fmtMoney(values.feedBinCostEach),s.feedBinsRequired*values.feedBinCostEach],
        ["Harvest / transfer bins",s.harvestBinsRequired,fmtMoney(values.harvestBinCostEach),s.harvestBinsRequired*values.harvestBinCostEach],
        ["Platform scales",s.containers ? values.platformScalesQty : 0,fmtMoney(values.platformScaleCostEach),s.containers ? values.platformScalesQty*values.platformScaleCostEach : 0],
        ["Wash and sanitation stations",s.containers ? values.washStationsQty : 0,fmtMoney(values.washStationCostEach),s.containers ? values.washStationsQty*values.washStationCostEach : 0],
        ["Food-safe worktables",s.containers ? values.worktablesQty : 0,fmtMoney(values.worktableCostEach),s.containers ? values.worktablesQty*values.worktableCostEach : 0],
        ["Pallet jacks / handling aids",s.containers ? values.palletJacksQty : 0,fmtMoney(values.palletJackCostEach),s.containers ? values.palletJacksQty*values.palletJackCostEach : 0],
        ["Startup tools, PPE and cleaning kit",s.containers ? 1 : 0,"Allowance",s.containers ? values.startupToolsPpeAllowance : 0],
        ["Critical spares",`${number.format(values.criticalSparesPctCoreEquipment)}%`,"Core equipment",s.criticalSparesCapex],
      ];
      document.getElementById("scaleSupportEquipment").innerHTML = `${supportRows.map(row=>`<tr class="border-t"><td class="p-3">${escape(row[0])}</td><td class="p-3 text-right tabular-nums">${escape(row[1])}</td><td class="p-3 text-right text-zinc-500">${escape(row[2])}</td><td class="p-3 text-right font-bold tabular-nums">${escape(fmtMoney(row[3]))}</td></tr>`).join("")}<tr class="border-t bg-zinc-50 font-extrabold"><td class="p-3" colspan="3">Total production-support capex</td><td class="p-3 text-right tabular-nums">${escape(fmtMoney(s.productionSupportCapex))}</td></tr>`;
      document.getElementById("scaleRoadmapKpis").innerHTML = [card("Critical path",`${number.format(s.criticalPathWeeks)} weeks`),card("Ramp-up",`${number.format(values.rampUpMonths)} months`),card("Ramp output",`${number.format(values.rampUpOutputPercent)}%`),card("Ramp EBITDA",fmtMoney(s.rampEbitda),"Average month during ramp-up")].join("");
      const timeline = [["0. Freeze design basis","Confirm demand, product specification, mass balance, site criteria and investment gate."],[`1. Permits and approvals · ${values.permitsLeadWeeks} weeks`,"Food/feed registration, planning use, environmental, fire, wastewater, HACCP and insurer review."],[`2. Equipment procurement · ${values.equipmentLeadWeeks} weeks`,"Supplier due diligence, FAT criteria, spares, warranty, payment milestones and delivery terms."],[`3. Site fit-out · ${values.fitOutWeeks} weeks`,"Power, ventilation, drainage, washable finishes, zoning, storage, welfare and fire protection."],[`4. Commissioning · ${values.commissioningWeeks} weeks`,"SAT, calibration, dry and wet trials, cleaning validation, traceability and operator training."],[`5. Ramp-up · ${values.rampUpMonths} months`,"Increase batches under controlled quality limits; track yield, downtime, energy, labor and rejects weekly."]];
      document.getElementById("scaleRoadmapTimeline").innerHTML = timeline.map(([title,detail])=>`<div class="p-4"><div class="font-extrabold">${escape(title)}</div><p class="mt-1 text-zinc-600">${escape(detail)}</p></div>`).join("");
      const checks = [["Commercial","Signed demand evidence covers at least 60–70% of planned saleable output at net realized prices."],["Biology","Pilot data proves hatch, survival, yield and cycle time across multiple consecutive batches."],["Feedstock","Supplier specifications, contamination limits, backup supply, storage life and delivered cost are documented."],["Equipment","Vendor quote includes utilities, throughput basis, moisture target, installation, spares, warranty and acceptance tests."],["Site","Power, ventilation, drainage, hygiene zoning, wastewater, fire and expansion capacity are confirmed in writing."],["Quality & compliance","HACCP, sampling plan, lab panel, traceability, recall, pest control and waste routes have owners and budgets."],["People","Named operating owner, staffing plan, training matrix, shift coverage and maintenance competence are ready."],["Finance","Downside case, working capital, tax/VAT, insurance, contingency and funding milestones are approved."]];
      document.getElementById("scaleReadinessChecklist").innerHTML = checks.map(([area,detail])=>`<div class="p-4"><div class="font-extrabold">□ ${escape(area)}</div><p class="mt-1 text-zinc-600">${escape(detail)}</p></div>`).join("");
      const risks = [["Biological underperformance","Use conservative percentile yields, quarantine inputs, define batch-release limits and keep breeder redundancy."],["Dryer bottleneck or downtime","Validate wet-input basis and target moisture; hold critical spares and a toll-drying or backup plan."],["Demand shortfall","Secure off-take or staged demand, track realized net price, and separate production capacity from sales utilization."],["Feedstock variability","Approve suppliers and incoming specifications; monitor moisture, contaminants and seasonal composition."],["Energy and heat rejection","Meter kWh/kg, verify peak electrical load and ventilation, and test summer operating conditions."],["Regulatory delay","Map authorities, submissions, labelling and allowed claims before ordering long-lead equipment."],["Cash conversion","Model deposits, supplier milestones, VAT, inventory days, receivables and ramp losses—not only equipment capex."],["Single-person dependency","Document SOPs, preventive maintenance, quality decisions and emergency response; cross-train operators."]];
      document.getElementById("scaleRiskRegister").innerHTML = risks.map(([title,detail])=>`<div class="rounded-lg border border-zinc-200 p-3"><div class="font-extrabold">${escape(title)}</div><p class="mt-1 text-sm text-zinc-600">${escape(detail)}</p></div>`).join("");
      renderScenarioCases();
    }

    const SCALE_TAB_ROUTES = {
      overview:"overview",
      assumptions:"assumptions",
      investment:"investment",
      sales:"sales",
      capacity:"capacity",
      workforce:"workforce",
      site:"site",
      scenarios:"scenarios",
      roadmap:"roadmap",
    };
    const scaleTabFromPath = () => {
      const route = location.pathname.replace(/^\/console\/scale-planning\/?/, "").replace(/\/$/, "");
      return Object.entries(SCALE_TAB_ROUTES).find(([,path]) => path === route)?.[0] || "";
    };
    function showTab(name, options = {}) {
      const selected = Object.prototype.hasOwnProperty.call(SCALE_TAB_ROUTES, name) ? name : "overview";
      document.querySelectorAll("[data-scale-tab]").forEach(button => { const active=button.dataset.scaleTab===selected; button.classList.toggle("btn",active); button.classList.toggle("btn-soft",!active); button.setAttribute("aria-selected",String(active)); });
      document.querySelectorAll("[data-scale-panel]").forEach(panel=>panel.classList.toggle("hidden",panel.dataset.scalePanel!==selected));
      localStorage.setItem(TAB_KEY,selected);
      if (options.updateUrl !== false) {
        const nextPath = `/console/scale-planning/${SCALE_TAB_ROUTES[selected]}/`;
        if (location.pathname !== nextPath) {
          const method = options.replaceUrl ? "replaceState" : "pushState";
          history[method]({ consoleSection:"scalePlanning", scalePlanningTab:selected }, "", nextPath);
        }
      }
    }
    form.addEventListener("input", event => { if (!event.target.name) return; locallyEditedSinceLoadStarted=true; values[event.target.name]=n(event.target.value); render(); scheduleFirebaseSave(); });
    investmentInput.addEventListener("input",()=>{ locallyEditedSinceLoadStarted=true; values.investment=wholeEuro(investmentInput.value); investmentInput.value=values.investment; render(); scheduleFirebaseSave(); });
    investmentTypeInput.addEventListener("change",()=>{ locallyEditedSinceLoadStarted=true; values.investmentType=investmentTypeInput.value; render(); scheduleFirebaseSave(); });
    document.getElementById("scaleSalesOutputToggle")?.addEventListener("click",()=>{ salesOutputMode=salesOutputMode==="sold"?"revenue":"sold"; render(); });
    document.getElementById("scalePlanningSection")?.addEventListener("input",event=>{
      const key=event.target.dataset.scenarioDriver;
      if(!key || selectedScenarioCase==="base") return;
      scenarioOverrides[selectedScenarioCase]={ ...(scenarioOverrides[selectedScenarioCase]||{}), [key]:Math.max(0,n(event.target.value)) };
      localStorage.setItem(SCENARIO_STORAGE_KEY,JSON.stringify(scenarioOverrides));
      renderScenarioCases();
      scheduleFirebaseSave();
    });
    document.getElementById("scalePlanningSection")?.addEventListener("click",event=>{
      const caseButton=event.target.closest("[data-scenario-case]");
      if(caseButton){ selectedScenarioCase=caseButton.dataset.scenarioCase; renderScenarioCases(); return; }
      if(event.target.closest("#scaleScenarioReset")){ scenarioOverrides={}; localStorage.removeItem(SCENARIO_STORAGE_KEY); renderScenarioCases(); scheduleFirebaseSave(); status("Scenario cases reset to recommended values."); }
    });
    document.getElementById("scaleInvestmentTermsPlan")?.addEventListener("change",event=>{ const key=event.target.dataset.scaleInvestmentAssumption; if(!key||!["equityOwnershipPercent","equityDistributionPercent","equityExitYear","equityExitEbitdaMultiple"].includes(key)) return; locallyEditedSinceLoadStarted=true; const maximum=["equityOwnershipPercent","equityDistributionPercent"].includes(key)?100:Infinity; values[key]=Math.min(maximum,Math.max(0,n(event.target.value))); if(form.elements[key]) form.elements[key].value=values[key]; render(); scheduleFirebaseSave(); });
    document.querySelectorAll("[data-scale-tab]").forEach(button=>button.addEventListener("click",()=>showTab(button.dataset.scaleTab)));
    document.getElementById("tabScalePlanning")?.addEventListener("click", () => showTab(localStorage.getItem(TAB_KEY) || "overview"));
    window.addEventListener("popstate", () => {
      if (!location.pathname.startsWith("/console/scale-planning")) return;
      showTab(scaleTabFromPath() || "overview", { updateUrl:false });
    });
    document.getElementById("scalePlanningSection")?.addEventListener("click", async event => {
      const pdfButton = event.target.closest("[data-scale-pdf]");
      if (pdfButton) {
        const originalLabel = pdfButton.textContent;
        pdfButton.disabled = true;
        pdfButton.textContent = "Preparing PDF…";
        try {
          await downloadScenarioPdf(Math.max(1, Math.floor(n(pdfButton.dataset.scalePdf))));
          status("Scenario PDF downloaded.");
        } catch (error) {
          status(error.message || "Scenario PDF could not be generated.", false);
        } finally {
          pdfButton.disabled = false;
          pdfButton.textContent = originalLabel;
        }
        return;
      }
      const button = event.target.closest("[data-scale-resolve]");
      if (!button) return;
      const key = button.dataset.scaleResolve;
      const value = n(button.dataset.scaleValue);
      if (!Object.prototype.hasOwnProperty.call(DEFAULTS, key) || value < 0) return;
      values[key] = value;
      const plannedSetups = n(button.dataset.scalePlannedSetups);
      if (plannedSetups > 0) values.plannedProductionSetups = Math.floor(plannedSetups);
      locallyEditedSinceLoadStarted = true;
      syncInputs();
      render();
      scheduleFirebaseSave();
    });
    document.getElementById("scalePlanningReset")?.addEventListener("click",()=>{ if(!confirm("Reset every scale-planning assumption to its default value?")) return; locallyEditedSinceLoadStarted=true; values={...DEFAULTS}; syncInputs(); render(); scheduleFirebaseSave(); });
    document.getElementById("scalePlanningExportPdf")?.addEventListener("click", async event => {
      const button = event.currentTarget;
      const originalMarkup = button.innerHTML;
      button.disabled = true;
      button.textContent = "Preparing PDF…";
      try {
        await downloadScenarioPdf(calculate(values).planned.containers);
        status("Complete GRUBZ Scale Planning PDF downloaded.");
      } catch (error) {
        status(error.message || "Scale Planning PDF could not be generated.", false);
      } finally {
        button.disabled = false;
        button.innerHTML = originalMarkup;
      }
    });
    document.getElementById("scalePlanningExport")?.addEventListener("click",()=>{ const blob=new Blob([JSON.stringify({exportedAt:new Date().toISOString(),assumptions:values,results:calculate(values)},null,2)],{type:"application/json"}); const url=URL.createObjectURL(blob); const link=document.createElement("a"); link.href=url; link.download="grubz-scale-plan.json"; link.click(); URL.revokeObjectURL(url); });
    document.getElementById("scalePlanningSyncSheets")?.addEventListener("click", async event => {
      const button = event.currentTarget;
      const originalMarkup = button.innerHTML;
      const originalClassName = button.className;
      button.disabled = true;
      button.setAttribute("aria-busy","true");
      button.classList.remove("w-12","p-0");
      button.classList.add("w-auto","gap-2","px-4");
      button.innerHTML = `<svg class="h-6 w-6 animate-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9" opacity="0.25"/><path d="M21 12a9 9 0 0 0-9-9" stroke-linecap="round"/></svg><span class="font-bold">Syncing…</span>`;
      status("Syncing Google Sheet…");
      try {
        await syncGoogleSheetNow();
        status("Google Sheet synced.");
      } catch (error) {
        status(error.message || "Google Sheet sync failed.", false);
      } finally {
        button.disabled = false;
        button.removeAttribute("aria-busy");
        button.className = originalClassName;
        button.innerHTML = originalMarkup;
      }
    });
    syncInputs(); showTab(scaleTabFromPath() || localStorage.getItem(TAB_KEY) || "overview", { updateUrl:false }); render();
    if (window.grubzScalePlanningRetailActuals) applyRetailActuals(window.grubzScalePlanningRetailActuals);
    status("Saved in this browser; waiting for Firebase connection.");
    if (window.grubzAdminReady) loadFromFirebase();
    else window.addEventListener("grubz:admin-ready", loadFromFirebase, { once:true });
  }

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded",mount);
    else mount();
  }
  return { DEFAULTS, GROUPS, SCENARIO_CASE_DRIVERS, productComponents, scenario, cashTimelineForOperation, calculate, productionCostScenario, recommendedScenarioCases, scenarioCaseAnalysis, investmentReturnTimeline, financialGrowthForecast, investorPlanTimeline, analyzeBottlenecks, mount };
});
