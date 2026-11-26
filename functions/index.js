// functions/index.js

const { onRequest } = require("firebase-functions/v2/https");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { beforeUserCreated, HttpsError } = require("firebase-functions/v2/identity");
const { defineSecret } = require("firebase-functions/params");
const logger = require("firebase-functions/logger");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore, Timestamp, FieldValue, FieldPath } = require("firebase-admin/firestore");
const { getAuth: getAdminAuth } = require("firebase-admin/auth");
const { getStorage } = require("firebase-admin/storage");
const { randomUUID, createHash, timingSafeEqual } = require("crypto");
const Stripe = require("stripe");
const { sanitizePilot, pilotMetrics, productSalesBeforeDiscountCents } = require("./collaborationPilot");
const OpenAI = require("openai");
const cors = require("cors");
const nodemailer = require("nodemailer");
const { GoogleAuth } = require("google-auth-library");
const archiver = require("archiver");
const { brandBoxNowLabelPdf, composeA4BoxNowLabels, prepareA4BoxNowLabelPdf } = require("./boxNowLabelPdf");
const { verifyBoxNowWebhookPayload } = require("./boxNowWebhookSignature");
const { normalizeBoxNowFinderLocker } = require("./boxNowDestinations");
const { boxNowFulfillmentForEvent, shouldRetryBoxNowFulfillmentEmail } = require("./boxNowFulfillment");
const { normalizeOrderLanguage, resolveOrderLanguage } = require("./orderLanguage");
const { isVisibleOrderEmailHistoryRecord } = require("./emailHistory");
const { emailMarkdownToPlainText, emailMarkdownToHtml } = require("./emailFormatting");
const { formatOrderShippingDate } = require("./orderEmailTemplateVars");
const { createAcsClient, acsOutput, acsValueRows, acsTableRows, extractPdf } = require("./acsClient");
const { acsFulfillmentForTracking, isTerminalAcsTracking, normalizeAcsTrackingSummary } = require("./acsFulfillment");
const {
  acsTrackingUrl: acsTrackingUrlForVoucher,
  missingTrackingPlaceholders,
  orderTrackingDetails,
  shouldRetryAcsFulfillmentEmail,
} = require("./orderTracking");
const { validateShipping } = require("./shippingValidation");
const { manualOrderDiscount } = require("./manualOrderPricing");
const { buildProductMeta, injectProductMeta } = require("./productPage");
const { sanitizePeriod, sanitizeEntry, aggregateEntries } = require("./profitData");
const { summarizeShopSales } = require("./profitShopSales");
const { fetchNomaCredentialInfo, fetchNomaExpenseInvoice, fetchNomaExpenses, fetchNomaInventorySummary, fetchNomaProductionSummary } = require("./nomaFlowClient");
const { encryptNomaCredential, decryptNomaCredential } = require("./nomaCredentialVault");
const { dateKey, nextOccurrence, sanitizeMarketingEvent, dueReminder } = require("./marketingCalendar");
const { expenseView, isoDate: expenseIsoDate, parseInvoiceDataUrl, sanitizeExpense } = require("./grubzExpenses");
const { publishMetaPost } = require("./metaPublishing");
const { FEEDBACK_DELIVERY_MINIMUM_AGE_DAYS, feedbackDeliveryAgeEligibility } = require("./feedbackEligibility");
const { parseChatImageUpload } = require("./chatImages");
const { productionUpdateDecision, sanitizeProductionUpdateSettings } = require("./productionOrderUpdates");
const { publicFeedbackRows } = require("./publicFeedback");
const { buildPaymentLinkEmail } = require("./paymentLinkEmail");

// ----- Secrets -----
const STRIPE_SECRET_KEY = defineSecret("STRIPE_SECRET_KEY");
const STRIPE_WEBHOOK_SECRET = defineSecret("STRIPE_WEBHOOK_SECRET");
const STRIPE_SECRET_KEY_TEST = defineSecret("STRIPE_SECRET_KEY_TEST");
const STRIPE_WEBHOOK_SECRET_TEST = defineSecret("STRIPE_WEBHOOK_SECRET_TEST");
const STRIPE_SECRET_KEY_LIVE = defineSecret("STRIPE_SECRET_KEY_LIVE");
const STRIPE_WEBHOOK_SECRET_LIVE = defineSecret("STRIPE_WEBHOOK_SECRET_LIVE");
const STRIPE_SECRETS = [
  STRIPE_SECRET_KEY,
  STRIPE_SECRET_KEY_TEST,
  STRIPE_SECRET_KEY_LIVE,
  STRIPE_WEBHOOK_SECRET,
  STRIPE_WEBHOOK_SECRET_TEST,
  STRIPE_WEBHOOK_SECRET_LIVE,
];
const BOXNOW_CLIENT_ID = defineSecret("BOXNOW_CLIENT_ID");
const BOXNOW_CLIENT_SECRET = defineSecret("BOXNOW_CLIENT_SECRET");
const BOXNOW_PARTNER_ID = defineSecret("BOXNOW_PARTNER_ID");
const SMTP_USER = defineSecret("SMTP_USER");
const SMTP_PASS = defineSecret("SMTP_PASS");
const ORDER_NOTIFICATION_EMAIL = defineSecret("ORDER_NOTIFICATION_EMAIL");
const ORDER_NOTIFICATION_FROM = defineSecret("ORDER_NOTIFICATION_FROM");
const TELEGRAM_BOT_TOKEN = defineSecret("TELEGRAM_BOT_TOKEN");
const TELEGRAM_CHAT_ID = defineSecret("TELEGRAM_CHAT_ID");
const SOCIAL_AGENT_WEBHOOK_SECRET = defineSecret("SOCIAL_AGENT_WEBHOOK_SECRET");
const META_PAGE_ACCESS_TOKEN = defineSecret("META_PAGE_ACCESS_TOKEN");
const META_FACEBOOK_PAGE_ID = defineSecret("META_FACEBOOK_PAGE_ID");
const META_INSTAGRAM_ACCOUNT_ID = defineSecret("META_INSTAGRAM_ACCOUNT_ID");
const OPENAI_API_KEY = defineSecret("OPENAI_API_KEY");
const ACS_COMPANY_ID = defineSecret("ACS_COMPANY_ID");
const ACS_COMPANY_PASSWORD = defineSecret("ACS_COMPANY_PASSWORD");
const ACS_USER_ID = defineSecret("ACS_USER_ID");
const ACS_USER_PASSWORD = defineSecret("ACS_USER_PASSWORD");
const ACS_BILLING_CODE = defineSecret("ACS_BILLING_CODE");
const ACS_API_KEY = defineSecret("ACS_API_KEY");
const GOOGLE_MAPS_API_KEY = defineSecret("GOOGLE_MAPS_API_KEY");
const NOMA_INTEGRATION_KEY = defineSecret("NOMA_INTEGRATION_KEY");
const NOMA_INTEGRATION_KEYS = defineSecret("NOMA_INTEGRATION_KEYS");
const NOMA_CREDENTIAL_ENCRYPTION_KEY = defineSecret("NOMA_CREDENTIAL_ENCRYPTION_KEY");
function nomaApiBaseUrl() {
  const configured = String(process.env.NOMA_API_BASE_URL || "").trim();
  if (configured) return configured;
  const emulator = process.env.FUNCTIONS_EMULATOR === "true" || !!process.env.FIREBASE_EMULATOR_HUB;
  return emulator ? "http://127.0.0.1:5517" : "";
}
const ACS_SECRETS = [ACS_COMPANY_ID, ACS_COMPANY_PASSWORD, ACS_USER_ID, ACS_USER_PASSWORD, ACS_BILLING_CODE, ACS_API_KEY];
const ACS_ORIGIN_POSTAL_CODE = "57500";
const { acsBillableWeightKg, acsPriceCents } = require("./acsPricing");
const BOXNOW_API_BASE_URL = "https://api-production.boxnow.gr";
const BOXNOW_ENVIRONMENTS = {
  stage: {
    label: "Stage",
    apiBaseUrl: "https://api-stage.boxnow.gr",
    locationBaseUrl: "https://locationapi-stage.boxnow.gr/api/v1",
  },
  production: {
    label: "Production",
    apiBaseUrl: "https://api-production.boxnow.gr",
    locationBaseUrl: "https://locationapi-production.boxnow.gr/api/v1",
  },
};
const BOXNOW_STAGE_TEST_DESTINATION_LOCATION_ID = "9";
const BOXNOW_CONFIGURED_FEE_ENDPOINT = "";
const BOXNOW_FALLBACK_FEE_CENTS = 0;
const BOXNOW_PARCEL_SIZES = [
  { code: "1", label: "Small", amount: 230, heightCm: 8, widthCm: 45, lengthCm: 60, capacityKg: 0 },
  { code: "2", label: "Medium", amount: 230, heightCm: 17, widthCm: 45, lengthCm: 60, capacityKg: 10 },
  { code: "3", label: "Large", amount: 400, heightCm: 36, widthCm: 45, lengthCm: 60, capacityKg: 20 },
];
const ONE_KG_FLEXIBLE_BAG_PARCEL = { heightCm: 16 / 3, widthCm: 30, lengthCm: 28 };
const BOXNOW_FLATTENED_BAGS_PER_COMPARTMENT = 10;
const BOXNOW_MIN_FLATTENED_BAG_COMPARTMENT_HEIGHT_CM = 17;
const {
  BOXNOW_MEDIUM_CAPACITY_KG,
  DEFAULT_BOXNOW_ISLAND_POSTAL_PREFIXES,
  boxNowBaseFeeCents,
  boxNowLockerIsIsland,
  boxNowParcelWeightsGrams,
} = require("./boxNowPacking");
const HAPPY_CHICKEN_PACKED_PARCELS = {
  "happy-chicken-1kg": ONE_KG_FLEXIBLE_BAG_PARCEL,
  "happy-chicken-2kg": { heightCm: 14, widthCm: 24, lengthCm: 41 },
  "happy-chicken-3kg": { heightCm: 16, widthCm: 30, lengthCm: 28 },
};
const SHIPPING_SETTINGS_DOC = "settings/shipping";
const STRIPE_SETTINGS_DOC = "settings/stripe";
const ORDER_EMAIL_SETTINGS_DOC = "settings/orderEmails";
const BOXNOW_SETTINGS_DOC = "settings/boxnow";
const ACS_SETTINGS_DOC = "settings/acs";
const SOCIAL_AGENT_SETTINGS_DOC = "settings/socialAgent";
const CHATBOT_SETTINGS_DOC = "settings/chatbot";
const MARKETING_SETTINGS_DOC = "settings/marketing";
const NOMA_FLOW_SETTINGS_DOC = "settings/nomaFlow";
const SCALE_PLANNING_SETTINGS_DOC = "settings/scalePlanning";
const SCALE_PLANNING_SPREADSHEET_ID = "1wZF7YFrHcoVM87OrA5PeH9Rn47jZC2tm8wkSmgf65zU";
const SCALE_PLANNING_SPREADSHEET_URL = `https://docs.google.com/spreadsheets/d/${SCALE_PLANNING_SPREADSHEET_ID}/edit`;
const SCALE_PLANNING_FIELDS = [
  "investment", "plannedProductionSetups", "retainedProfitGrowthEnabled", "retainedProfitGrowthPercent", "retainedProfitDeploymentMonth", "eggsPerBatchG", "batchesPerMonth", "dryFeedPerGramEggsKg", "waterLitersPer25Kg",
  "theoreticalWetLarvaePerGramEggsKg", "hatchSuccess", "survivalToHarvest", "driedRecovery",
  "salesUtilization", "driedLarvaeEnabled", "driedLarvaePricePerKg", "frassEnabled", "frassYieldPreparedFeed", "frassSalesUtilization",
  "proteinMealEnabled", "proteinMealAllocationPercent", "proteinMealYieldPercent", "proteinMealPricePerKg", "proteinMealStartMonth",
  "insectOilEnabled", "insectOilAllocationPercent", "insectOilYieldPercent", "insectOilPricePerKg", "insectOilStartMonth",
  "frassSalePricePerKg", "frassHandlingCostPerKg", "feedstockCostPerKg", "containerCapex",
  "containerOpexMonthly", "dryerCapex", "dryerInstallation", "dryerWetThroughputKgHour",
  "dryerHoursMonth", "dryerAvailabilityPercent", "dryerCleaningMaintenanceHoursMonth", "dryerBackupCapacityKgMonth", "dryerPowerKw",
  "sifterCapex", "sifterThroughputKgHour", "sifterHoursMonth", "sifterTargetUtilization",
  "feedingRoomPreparedFeedCapacityKgMonth", "feedingRoomTargetUtilization", "consecutiveMonthThroughputPercent", "postHarvestRejectPercent",
  "preparedFeedPerTrayCycleKg", "trayCyclesPerMonth", "traysPerRack", "feedBinsPerFeedingRoom",
  "harvestBinsPerFeedingRoom", "trayCostEach", "rackCostEach",
  "feedBinCostEach", "harvestBinCostEach",
  "platformScalesQty", "platformScaleCostEach", "washStationsQty", "washStationCostEach",
  "worktablesQty", "worktableCostEach", "palletJacksQty", "palletJackCostEach",
  "startupToolsPpeAllowance", "criticalSparesPctCoreEquipment",
  "preparedFeedPerStaffHourKg", "productiveHoursPerFte",
  "minimumProductionFte", "minimumOperatorsPerShift", "productionShiftsPerDay", "productionDaysPerMonth", "shiftHours", "absenceCoveragePercent",
  "monthlyCostPerAddedFte", "ownerSalaryMonthly", "accountingBookkeepingMonthly", "legalProfessionalFeesMonthly",
  "softwareSubscriptionsMonthly", "telephoneInternetMonthly", "bankingAdminFeesMonthly", "officeSuppliesMonthly", "otherAdministrationMonthly",
  "marketingMonthlyBudget", "marketingRevenuePercent", "operatingRunwayMonths", "workingCapitalMonths",
  "contingency", "depreciationYears", "debtFundingPercent", "annualInterestRate", "incomeTaxRate", "article5cIncomeExemption",
  "facilityAreaPerUnitM2", "breederRoomAreaM2", "incubationNurseryAreaM2", "feedPreparationAreaM2",
  "feedingRoomClimateCapexPerUnit", "feedPreparationEquipmentCapex", "feedingRoomOpexPerUnitMonthly",
  "sharedProcessingAreaM2", "storageAreaM2", "rentPerM2Monthly",
  "fitOutCapexPerM2", "powerKwhPerDryKg", "feedingRoomEnergyKwhMonth", "electricityCostPerKwh", "processWaterLitersPerKgFeed",
  "waterCostPerM3", "maintenancePctEquipmentAnnual", "insuranceMonthly", "labTestingMonthly",
  "wasteDisposalMonthly", "complianceCapex", "permitsLeadWeeks", "equipmentLeadWeeks", "fitOutWeeks",
  "commissioningWeeks", "rampUpMonths", "rampUpOutputPercent", "safetyStockDays", "supplierLeadDays", "receivableDays",
  "equipmentDepositPercent", "equipmentPreDeliveryPercent", "preOpeningOperatingCostPercent", "minimumCashBuffer",
  "retailPackSizeG", "retailPricePerProduct", "retailPackagingCostPerProduct", "retailChannelFeePercent",
  "retailPackagingCostPerKg", "retailReturnRatePercent", "retailStartingMonthlyOrders",
  "driedLarvaeStartingMonthlyDemandKg", "frassStartingMonthlyDemandKg", "retailMonthlyGrowthPercent",
  "operationalRampMonths",
  "equityOwnershipPercent", "equityDistributionPercent", "equityExitYear", "equityExitEbitdaMultiple",
  "investmentLoanTermYears", "investmentLoanInterestRate", "revenueSharePercent", "revenueShareCapMultiple",
];
const SCALE_PLANNING_SCENARIO_FIELDS = [
  "eggsPerBatchG","batchesPerMonth","driedRecovery","frassSalePricePerKg","frassSalesUtilization",
  "driedLarvaePricePerKg","salesUtilization","operationalRampMonths","feedstockCostPerKg",
  "minimumProductionFte","monthlyCostPerAddedFte",
];
function sanitizeScalePlanningSettings(input = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Invalid scale-planning settings");
  const settings = {};
  for (const key of SCALE_PLANNING_FIELDS) {
    if (input[key] == null) continue;
    const value = Number(input[key]);
    const minimum = key === "retailMonthlyGrowthPercent" ? -99 : 0;
    if (!Number.isFinite(value) || value < minimum) throw new Error(`Invalid scale-planning value: ${key}`);
    settings[key] = value;
  }
  const investmentType = String(input.investmentType || "").trim();
  if (["equity","loan","revenueShare"].includes(investmentType)) settings.investmentType = investmentType;
  const clientUpdatedAt = Number(input.clientUpdatedAt);
  if (Number.isFinite(clientUpdatedAt) && clientUpdatedAt >= 0) settings.clientUpdatedAt = clientUpdatedAt;
  if (input.scenarioCases && typeof input.scenarioCases === "object" && !Array.isArray(input.scenarioCases)) {
    settings.scenarioCases = {};
    for (const caseName of ["conservative","upside"]) {
      const source = input.scenarioCases[caseName];
      if (!source || typeof source !== "object" || Array.isArray(source)) continue;
      settings.scenarioCases[caseName] = {};
      for (const key of SCALE_PLANNING_SCENARIO_FIELDS) {
        if (source[key] == null) continue;
        const value = Number(source[key]);
        if (!Number.isFinite(value) || value < 0) throw new Error(`Invalid scale-planning scenario value: ${caseName}.${key}`);
        settings.scenarioCases[caseName][key] = value;
      }
    }
  }
  return settings;
}
async function getScalePlanningSettings() {
  const snap = await db.doc(SCALE_PLANNING_SETTINGS_DOC).get();
  return snap.exists ? sanitizeScalePlanningSettings(snap.data() || {}) : null;
}

const SCALE_PLANNING_SHEET_TABS = ["Overview","Assumptions","Investment","Sales","Capacity","Workforce & Costs","Site & Utilities","Roadmap & Readiness","Scale Ladder","Scenarios"];
const { buildScalePlanningChartRequests } = require("./scalePlanningSheetCharts");
const { buildScalePlanningFormatRequests } = require("./scalePlanningSheetFormatting");
const { buildConsoleSyncRows, buildScalePlanningSheetWriteData } = require("./scalePlanningSheetSync");

function sanitizeScalePlanningSheetSnapshot(snapshot) {
  if (!snapshot || typeof snapshot !== "object" || !snapshot.sheets || typeof snapshot.sheets !== "object") return null;
  const sheets = {};
  for (const title of SCALE_PLANNING_SHEET_TABS) {
    const source = snapshot.sheets[title];
    if (!Array.isArray(source)) continue;
    sheets[title] = source.slice(0,500).map(row => (Array.isArray(row) ? row : [row]).slice(0,26).map(value => {
      if (value == null || typeof value === "boolean" || typeof value === "number") return value ?? "";
      return String(value).slice(0,5000);
    }));
  }
  return Object.keys(sheets).length === SCALE_PLANNING_SHEET_TABS.length ? sheets : null;
}

async function syncScalePlanningToGoogleSheet(input = {}, actor = "", snapshot = null) {
  const values = sanitizeScalePlanningSettings(input);
  const snapshotSheets = sanitizeScalePlanningSheetSnapshot(snapshot);
  const consoleRows = buildConsoleSyncRows(SCALE_PLANNING_FIELDS, values);
  const auth = new GoogleAuth({ scopes:["https://www.googleapis.com/auth/spreadsheets"] });
  const client = await auth.getClient();
  const tokenResult = await client.getAccessToken();
  const accessToken = typeof tokenResult === "string" ? tokenResult : tokenResult?.token;
  if (!accessToken) throw new Error("Google Sheets access token could not be created");
  const syncedAt = new Date().toISOString();
  if (snapshotSheets) {
    const structureResponse = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${SCALE_PLANNING_SPREADSHEET_ID}?fields=sheets.properties(sheetId,title)`, {
      headers:{ Authorization:`Bearer ${accessToken}` },
    });
    const structure = await structureResponse.json().catch(() => ({}));
    if (!structureResponse.ok) throw Object.assign(new Error(structure?.error?.message || `Google Sheets structure read failed (${structureResponse.status})`), { status:502, details:structure?.error || null });
    const existingTitles = new Set((structure.sheets || []).map(sheet => sheet.properties?.title));
    const missingTitles = SCALE_PLANNING_SHEET_TABS.filter(title => !existingTitles.has(title));
    if (missingTitles.length) {
      const addResponse = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${SCALE_PLANNING_SPREADSHEET_ID}:batchUpdate`, {
        method:"POST", headers:{ Authorization:`Bearer ${accessToken}`, "Content-Type":"application/json" },
        body:JSON.stringify({ requests:missingTitles.map(title => ({ addSheet:{ properties:{ title, gridProperties:{ rowCount:500, columnCount:26, hideGridlines:true } } } })) }),
      });
      const addResult = await addResponse.json().catch(() => ({}));
      if (!addResponse.ok) throw Object.assign(new Error(addResult?.error?.message || `Google Sheets tab creation failed (${addResponse.status})`), { status:502, details:addResult?.error || null });
    }
    const clearResponse = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${SCALE_PLANNING_SPREADSHEET_ID}/values:batchClear`, {
      method:"POST", headers:{ Authorization:`Bearer ${accessToken}`, "Content-Type":"application/json" },
      body:JSON.stringify({ ranges:[
        ...SCALE_PLANNING_SHEET_TABS.map(title => `'${title.replaceAll("'","''")}'!A1:Z500`),
        "'Console Sync'!A4:B500",
      ] }),
    });
    const clearResult = await clearResponse.json().catch(() => ({}));
    if (!clearResponse.ok) throw Object.assign(new Error(clearResult?.error?.message || `Google Sheets clear failed (${clearResponse.status})`), { status:502, details:clearResult?.error || null });
  }
  const data = buildScalePlanningSheetWriteData({
    tabTitles: SCALE_PLANNING_SHEET_TABS,
    snapshotSheets,
    consoleRows,
    syncedAt,
    actor,
  });
  const response = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${SCALE_PLANNING_SPREADSHEET_ID}/values:batchUpdate`, {
    method:"POST",
    headers:{ Authorization:`Bearer ${accessToken}`, "Content-Type":"application/json" },
    body:JSON.stringify({
      valueInputOption:"USER_ENTERED",
      data,
    }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = result?.error?.message || `Google Sheets sync failed (${response.status})`;
    throw Object.assign(new Error(message), { status:502, details:result?.error || null });
  }
  let updatedCharts = 0;
  if (snapshotSheets) {
    const metadataResponse = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${SCALE_PLANNING_SPREADSHEET_ID}?fields=sheets(properties(sheetId,title),charts(chartId,spec(title)))`, {
      headers:{ Authorization:`Bearer ${accessToken}` },
    });
    const metadata = await metadataResponse.json().catch(() => ({}));
    if (!metadataResponse.ok) throw Object.assign(new Error(metadata?.error?.message || `Google Sheets metadata failed (${metadataResponse.status})`), { status:502, details:metadata?.error || null });
    const requests = [
      ...buildScalePlanningFormatRequests(metadata.sheets || [], snapshotSheets),
      ...buildScalePlanningChartRequests(metadata.sheets || [], snapshotSheets),
    ];
    if (requests.length) {
      const chartResponse = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${SCALE_PLANNING_SPREADSHEET_ID}:batchUpdate`, {
        method:"POST",
        headers:{ Authorization:`Bearer ${accessToken}`, "Content-Type":"application/json" },
        body:JSON.stringify({ requests }),
      });
      const chartResult = await chartResponse.json().catch(() => ({}));
      if (!chartResponse.ok) throw Object.assign(new Error(chartResult?.error?.message || `Google Sheets chart sync failed (${chartResponse.status})`), { status:502, details:chartResult?.error || null });
      updatedCharts = requests.filter(request => request.addChart || request.updateChartSpec).length;
    }
  }
  return { ok:true, spreadsheetUrl:SCALE_PLANNING_SPREADSHEET_URL, syncedAt, updatedCells:Number(result.totalUpdatedCells || 0), updatedCharts };
}
async function isNomaFlowEnabled() {
  const snapshot = await db.doc(NOMA_FLOW_SETTINGS_DOC).get();
  return snapshot.exists && snapshot.data()?.enabled === true;
}
const COUPONS_COLLECTION = "coupons";
const EMAIL_RESERVATIONS_COLLECTION = "emailReservations";
const SOCIAL_OPPORTUNITIES_COLLECTION = "socialOpportunities";
const SOCIAL_GROUPS_COLLECTION = "socialGroups";
const SOCIAL_POSTS_COLLECTION = "socialPosts";
const COLLABORATIONS_COLLECTION = "collaborations";
const CHAT_CONVERSATIONS_COLLECTION = "chatConversations";
const MARKETING_LEADS_COLLECTION = "marketingLeads";
const ABANDONED_CARTS_COLLECTION = "abandonedCarts";
const NEWSLETTER_SUBSCRIBERS_COLLECTION = "newsletterSubscribers";
const NEWSLETTER_SENDS_COLLECTION = "newsletterSends";
const NEWSLETTER_IDEAS_COLLECTION = "newsletterIdeas";
const MARKETING_CALENDAR_COLLECTION = "marketingCalendarEvents";
const MARKETING_CALENDAR_REMINDERS_COLLECTION = "marketingCalendarReminders";
const MARKETING_CALENDAR_IMAGES_COLLECTION = "marketingCalendarImages";
const ORDER_FEEDBACK_COLLECTION = "orderFeedback";
const PROFIT_PERIODS_COLLECTION = "profitPeriods";
const PROFIT_ENTRIES_COLLECTION = "profitEntries";
const GRUBZ_EXPENSES_COLLECTION = "grubzExpenses";
const FEEDBACK_CUSTOMERS_COLLECTION = "feedbackCustomers";
const SCHEDULED_ORDER_EMAILS_COLLECTION = "scheduledOrderEmails";
const FEEDBACK_LINK_LIFETIME_DAYS = 30;
const FEEDBACK_COUPON_LIFETIME_DAYS = 90;
const GRUBZ_SIGNATURE_IMAGE_URL = "https://grubz.gr/images/grubz-email-signature.png";
const GRUBZ_SOCIAL_LINKS = {
  instagram: "https://www.instagram.com/grubz.gr/",
  facebook: "https://www.facebook.com/profile.php?id=61592265444268",
  tiktok: "https://www.tiktok.com/@grubz.gr",
};
const GRUBZ_INFO_EMAIL = "info@grubz.gr";
const GRUBZ_URL = "https://grubz.gr";
const BULK_CUSTOMER_EMAIL_TEST_MODE = false;
function grubzEmailSignatureHtml(language = "en") {
  const teamName = normalizeOrderLanguage(language) === "el" ? "Ομάδα GRUBZ" : "GRUBZ Team";
  return `
<div>
  <table cellpadding="0" width="600" style="border-collapse:collapse;font-size:11.8px;">
    <tr>
      <td style="margin:0.1px;padding:0;">
        <table cellpadding="0" style="border-collapse:collapse;">
          <tr>
            <td style="margin:0.1px;padding:0 15px 0 0;" valign="middle">
              <table cellpadding="0" style="border-collapse:collapse;">
                <tr>
                  <td style="font:15.2px/18.1px Arial, Helvetica, sans-serif; color:#6a3d23; font-weight: bold;">
                    <span>${teamName}</span>
                  </td>
                </tr>
              </table>
            </td>
            <td valign="top" style="background-color: #000; margin:0.1px;padding:0 1px 0 0;"></td>
            <td valign="middle" style="margin:0.1px;padding:0 15px 0 0;">
              <a href="https://grubz.gr" target="_blank">
                <img src="${GRUBZ_SIGNATURE_IMAGE_URL}" width="170" style="display:block;min-width:100px;" alt="GRUBZ">
              </a>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
  <table cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin-top:10px;">
    <tr>
      <td style="padding-right:8px;"><a href="${GRUBZ_SOCIAL_LINKS.instagram}" target="_blank" title="Instagram"><img src="${GRUBZ_URL}/images/social-instagram.png" width="24" height="24" alt="Instagram" style="display:block;border:0;width:24px;height:24px;"></a></td>
      <td style="padding-right:8px;"><a href="${GRUBZ_SOCIAL_LINKS.facebook}" target="_blank" title="Facebook"><img src="${GRUBZ_URL}/images/social-facebook.png" width="24" height="24" alt="Facebook" style="display:block;border:0;width:24px;height:24px;"></a></td>
      <td><a href="${GRUBZ_SOCIAL_LINKS.tiktok}" target="_blank" title="TikTok"><img src="${GRUBZ_URL}/images/social-tiktok.png" width="24" height="24" alt="TikTok" style="display:block;border:0;width:24px;height:24px;"></a></td>
    </tr>
  </table>
  <div>
    <table style="width:500px;color:#000001;line-height:1;font-size:14.1px;border-collapse:collapse;" cellpadding="0" width="500">
      <tr>
        <td style="padding:10px 0 0 0;margin:0.1px;min-width:24px;" width="24" height="24" align="center"></td>
        <td style="font-family:Arial, Helvetica, sans-serif;font-size:14.1px;padding:10px 0 0 0;margin:0.1px;"></td>
      </tr>
    </table>
    <table width="500" cellspacing="0" cellpadding="0" border="0">
      <tr>
        <td style="margin:0.1px;line-height:1px;font-size:1px;height:1px;">&nbsp;</td>
      </tr>
    </table>
  </div>
  <table cellpadding="0" style="border-collapse:collapse;">
    <tr>
      <td style="margin:0.1px;display:block;padding:15px 0 0 0;"></td>
    </tr>
    <tr>
      <td style="margin:0.1px;border-top:1px solid #eeeeee;padding-top:5px;font-size:10px;font-family:Arial;"></td>
    </tr>
  </table>
</div>`;
}

function grubzEmailSignatureText(language = "en") {
  const teamName = normalizeOrderLanguage(language) === "el" ? "Ομάδα GRUBZ" : "GRUBZ Team";
  return `${teamName}\n${GRUBZ_URL}\nInstagram: ${GRUBZ_SOCIAL_LINKS.instagram}\nFacebook: ${GRUBZ_SOCIAL_LINKS.facebook}\nTikTok: ${GRUBZ_SOCIAL_LINKS.tiktok}`;
}
const ORDER_FULFILLMENT_EMAIL_TEMPLATES = [
  {
    enabled: true,
    templateContext: "customer",
    fulfillmentStatus: "google_review_request",
    subject: "Would you share your GRUBZ experience?",
    body: "{greeting}\n\nThank you for choosing GRUBZ. If you have a moment, we’d really appreciate an honest review of your experience on Google. Your feedback helps us improve and helps other customers know what to expect.\n\nLeave a Google review: https://g.page/r/CbeTe9ArrzrDEAE/review\n\nThank you for your time and support.",
    translations: {
      el: {
        subject: "Θα μοιραστείς την εμπειρία σου με τη GRUBZ;",
        body: "{greeting}\n\nΣε ευχαριστούμε που επέλεξες τη GRUBZ. Αν έχεις λίγο χρόνο, θα εκτιμούσαμε πολύ μια ειλικρινή αξιολόγηση της εμπειρίας σου στο Google. Η γνώμη σου μάς βοηθά να βελτιωνόμαστε και βοηθά άλλους πελάτες να γνωρίζουν τι να περιμένουν.\n\nΆφησε μια αξιολόγηση στο Google: https://g.page/r/CbeTe9ArrzrDEAE/review\n\nΣε ευχαριστούμε για τον χρόνο και την υποστήριξή σου.",
      },
    },
  },
  {
    enabled: true,
    templateContext: "customer",
    fulfillmentStatus: "high_demand_delay",
    subject: "An update on your GRUBZ order",
    body: "{greeting}\n\nWe’re writing to let you know that your GRUBZ order is taking a little longer than expected due to high demand.\n\nWe’re working hard to prepare it as soon as possible and will let you know as soon as it ships. We’re sorry for the delay and truly appreciate your patience and understanding.",
    translations: {
      el: {
        subject: "Ενημέρωση για την παραγγελία σου GRUBZ",
        body: "{greeting}\n\nΘα θέλαμε να σε ενημερώσουμε ότι η προετοιμασία της παραγγελίας σου GRUBZ θα διαρκέσει λίγο περισσότερο από το αναμενόμενο λόγω αυξημένης ζήτησης.\n\nΕργαζόμαστε εντατικά για να την ετοιμάσουμε το συντομότερο δυνατό και θα σε ενημερώσουμε μόλις αποσταλεί. Ζητούμε συγγνώμη για την καθυστέρηση και σε ευχαριστούμε θερμά για την υπομονή και την κατανόησή σου.",
      },
    },
  },
  {
    enabled: true,
    fulfillmentStatus: "new",
    subject: "We received your GRUBZ order {orderNumber}",
    body: "{greeting}\n\nWe received your GRUBZ order {orderNumber} and it is now in our queue.\n\nTotal: {total}",
    translations: {
      el: {
        subject: "Λάβαμε την παραγγελία GRUBZ {orderNumber}",
        body: "{greeting}\n\nΛάβαμε την παραγγελία σου {orderNumber} και είναι πλέον στη σειρά μας.\n\nΣύνολο: {total}",
      },
    },
  },
  {
    enabled: true,
    fulfillmentStatus: "processing",
    subject: "Your GRUBZ order {orderNumber} is being prepared",
    body: "{greeting}\n\nYour GRUBZ order {orderNumber} is now being prepared.\n\nWe will update you again when it is packed.",
    translations: {
      el: {
        subject: "Η παραγγελία GRUBZ {orderNumber} ετοιμάζεται",
        body: "{greeting}\n\nΗ παραγγελία σου {orderNumber} ετοιμάζεται.\n\nΘα σε ενημερώσουμε ξανά όταν συσκευαστεί.",
      },
    },
  },
  {
    enabled: true,
    fulfillmentStatus: "shipping_scheduled",
    subject: "Your GRUBZ order {orderNumber} will ship on {shippingDate}",
    body: "{greeting}\n\nGood news - your GRUBZ order {orderNumber} is scheduled to ship on {shippingDate}.\n\nWe’ll send you another email with tracking details as soon as it is on its way.",
    translations: {
      el: {
        subject: "Η παραγγελία GRUBZ {orderNumber} θα αποσταλεί στις {shippingDate}",
        body: "{greeting}\n\nΚαλά νέα - η παραγγελία σου GRUBZ {orderNumber} έχει προγραμματιστεί να αποσταλεί στις {shippingDate}.\n\nΘα σου στείλουμε νέο email με τα στοιχεία παρακολούθησης μόλις ξεκινήσει η αποστολή της.",
      },
    },
  },
  {
    enabled: true,
    fulfillmentStatus: "delayed",
    subject: "An update on your GRUBZ order {orderNumber}",
    body: "{greeting}\n\nWe’re writing to let you know that your GRUBZ order {orderNumber} is taking a little longer than expected due to high demand.\n\nWe’re working hard to prepare it as soon as possible and will let you know as soon as it ships. We’re sorry for the delay and truly appreciate your patience and understanding.",
    translations: {
      el: {
        subject: "Ενημέρωση για την παραγγελία GRUBZ {orderNumber}",
        body: "{greeting}\n\nΘα θέλαμε να σε ενημερώσουμε ότι η προετοιμασία της παραγγελίας σου GRUBZ {orderNumber} θα διαρκέσει λίγο περισσότερο από το αναμενόμενο λόγω αυξημένης ζήτησης.\n\nΕργαζόμαστε εντατικά για να την ετοιμάσουμε το συντομότερο δυνατό και θα σε ενημερώσουμε μόλις αποσταλεί. Ζητούμε συγγνώμη για την καθυστέρηση και σε ευχαριστούμε θερμά για την υπομονή και την κατανόησή σου.",
      },
    },
  },
  {
    enabled: true,
    templateContext: "order",
    fulfillmentStatus: "production_waiting",
    subject: "An update on your GRUBZ order {orderNumber}",
    body: "{greeting}\n\nYour order is still active and waiting for production. Because our production follows a biological cycle, completion times can sometimes vary and we cannot confirm a shipping date yet.\n\nWe’re sorry for the wait. We will update you again by {nextUpdateDate}, even if there is no change. As soon as your order ships, we will send the tracking details immediately.\n\nIf you prefer not to wait, reply to this email and we will help you with cancellation options.",
    translations: {
      el: {
        subject: "Ενημέρωση για την παραγγελία σου GRUBZ {orderNumber}",
        body: "{greeting}\n\nΗ παραγγελία σου παραμένει ενεργή και βρίσκεται σε αναμονή παραγωγής. Επειδή η παραγωγή μας βασίζεται σε βιολογικό κύκλο, ο χρόνος ολοκλήρωσης μπορεί μερικές φορές να διαφέρει και δεν μπορούμε ακόμη να επιβεβαιώσουμε την ημερομηνία αποστολής.\n\nΛυπούμαστε για την αναμονή. Θα σε ενημερώσουμε ξανά έως τις {nextUpdateDate}, ακόμη κι αν δεν υπάρχει κάποια αλλαγή. Μόλις η παραγγελία αποσταλεί, θα λάβεις αμέσως τα στοιχεία παρακολούθησης.\n\nΑν δεν επιθυμείς να περιμένεις, απάντησε σε αυτό το email και θα σε εξυπηρετήσουμε σχετικά με τις επιλογές ακύρωσης.",
      },
    },
  },
  {
    enabled: true,
    fulfillmentStatus: "packed",
    subject: "Your GRUBZ order {orderNumber} is packed",
    body: "{greeting}\n\nYour GRUBZ order {orderNumber} has been packed and is almost ready to ship.",
    translations: {
      el: {
        subject: "Η παραγγελία GRUBZ {orderNumber} συσκευάστηκε",
        body: "{greeting}\n\nΗ παραγγελία σου {orderNumber} έχει συσκευαστεί και είναι σχεδόν έτοιμη για αποστολή.",
      },
    },
  },
  {
    enabled: true,
    fulfillmentStatus: "shipped",
    subject: "Your GRUBZ order {orderNumber} has shipped",
    body: "{greeting}\n\nYour GRUBZ order {orderNumber} has shipped.\n\nTracking number: {trackingNumber}\nTracking link: {trackingUrl}",
    translations: {
      el: {
        subject: "Η παραγγελία GRUBZ {orderNumber} στάλθηκε",
        body: "{greeting}\n\nΗ παραγγελία σου {orderNumber} έχει σταλεί.\n\nΑριθμός αποστολής: {trackingNumber}\nΣύνδεσμος παρακολούθησης: {trackingUrl}",
      },
    },
  },
  {
    enabled: true,
    fulfillmentStatus: "delivered",
    subject: "Your GRUBZ order {orderNumber} was delivered",
    body: "{greeting}\n\nYour GRUBZ order {orderNumber} has been delivered.\n\nThank you for choosing GRUBZ.",
    translations: {
      el: {
        subject: "Η παραγγελία GRUBZ {orderNumber} παραδόθηκε",
        body: "{greeting}\n\nΗ παραγγελία σου {orderNumber} παραδόθηκε.\n\nΣε ευχαριστούμε που επέλεξες GRUBZ.",
      },
    },
  },
  {
    enabled: true,
    fulfillmentStatus: "cancelled",
    subject: "Your GRUBZ order {orderNumber} was cancelled",
    body: "{greeting}\n\nYour GRUBZ order {orderNumber} has been cancelled.\n\nIf you have any questions, reply to this email.",
    translations: {
      el: {
        subject: "Η παραγγελία GRUBZ {orderNumber} ακυρώθηκε",
        body: "{greeting}\n\nΗ παραγγελία σου {orderNumber} ακυρώθηκε.\n\nΑν έχεις ερωτήσεις, απάντησε σε αυτό το email.",
      },
    },
  },
	{
	  enabled: true,
	  templateContext: "order",
	  fulfillmentStatus: "expired",
	  subject: "Your BOX NOW parcel for order {orderNumber} expired",
	  body: "{greeting}\n\nThe collection period for your GRUBZ order {orderNumber} at the BOX NOW locker has expired. BOX NOW will return the parcel to us.\n\nWe will review the order and contact you about the next steps. If you have any questions, reply to this email.\n\nTrack your parcel: {trackingUrl}",
	  translations: {
	    el: {
	      subject: "Έληξε η προθεσμία παραλαβής του δέματος BOX NOW για την παραγγελία {orderNumber}",
	      body: "{greeting}\n\nΗ προθεσμία παραλαβής της παραγγελίας σου GRUBZ {orderNumber} από τη θυρίδα BOX NOW έληξε. Η BOX NOW θα επιστρέψει το δέμα σε εμάς.\n\nΘα ελέγξουμε την παραγγελία και θα επικοινωνήσουμε μαζί σου για τα επόμενα βήματα. Αν έχεις ερωτήσεις, απάντησε σε αυτό το email.\n\nΠαρακολούθηση δέματος: {trackingUrl}",
	    },
	  },
	},
	{
	  enabled: true,
	  templateContext: "order",
	  fulfillmentStatus: "returned",
	  subject: "Your BOX NOW parcel for order {orderNumber} was returned",
	  body: "{greeting}\n\nBOX NOW has returned the parcel for your GRUBZ order {orderNumber} to us.\n\nWe will review the order and contact you about the next steps. If you have any questions, reply to this email.\n\nTrack your parcel: {trackingUrl}",
	  translations: {
	    el: {
	      subject: "Το δέμα BOX NOW για την παραγγελία {orderNumber} επιστράφηκε",
	      body: "{greeting}\n\nΗ BOX NOW επέστρεψε σε εμάς το δέμα της παραγγελίας σου GRUBZ {orderNumber}.\n\nΘα ελέγξουμε την παραγγελία και θα επικοινωνήσουμε μαζί σου για τα επόμενα βήματα. Αν έχεις ερωτήσεις, απάντησε σε αυτό το email.\n\nΠαρακολούθηση δέματος: {trackingUrl}",
	    },
	  },
	},
  {
    enabled: true,
    templateContext: "feedback",
    fulfillmentStatus: "feedback_request",
    subject: "How was your GRUBZ order {orderNumber}?",
    body: "{greeting}\n\nWe hope you are enjoying your GRUBZ order {orderNumber}.\n\nShare your feedback using your personal link below. After you submit the form, we will email you a unique 10% discount code for your next order.\n\n{feedback_url}\n\nThe link can be used once and expires after 30 days.",
    translations: {
      el: {
        subject: "Πώς σου φάνηκε η παραγγελία GRUBZ {orderNumber};",
        body: "{greeting}\n\nΕλπίζουμε να απολαμβάνεις την παραγγελία σου GRUBZ {orderNumber}.\n\nΜοιράσου τη γνώμη σου μέσω του προσωπικού συνδέσμου παρακάτω. Μετά την υποβολή, θα σου στείλουμε με email έναν μοναδικό κωδικό έκπτωσης 10% για την επόμενη παραγγελία σου.\n\n{feedback_url}\n\nΟ σύνδεσμος χρησιμοποιείται μία φορά και λήγει σε 30 ημέρες.",
      },
    },
  },
  {
    enabled: true,
    templateContext: "order",
    fulfillmentStatus: "locker_arrival",
    subject: "Your GRUBZ parcel is ready for pickup",
    body: "{greeting}\n\nYour GRUBZ order {orderNumber} has arrived at the BOX NOW locker:\n\n{boxNowLocker}\n\nYou can collect it now using the PIN sent by BOX NOW.\n\nTrack your parcel: {trackingUrl}",
    translations: {
      el: {
        subject: "Το δέμα GRUBZ είναι έτοιμο για παραλαβή",
        body: "{greeting}\n\nΗ παραγγελία σου GRUBZ {orderNumber} έφτασε στη θυρίδα BOX NOW:\n\n{boxNowLocker}\n\nΜπορείς να την παραλάβεις τώρα χρησιμοποιώντας το PIN που έστειλε η BOX NOW.\n\nΠαρακολούθηση δέματος: {trackingUrl}",
      },
    },
  },
  {
    enabled: true,
    templateContext: "order",
    fulfillmentStatus: "locker_reminder",
    subject: "Your GRUBZ parcel is waiting at the BOX NOW locker",
    body: "{greeting}\n\nYour GRUBZ order {orderNumber} is waiting for collection at the BOX NOW locker:\n\n{boxNowLocker}\n\nPlease collect it soon to avoid it being returned.\n\nTrack your parcel: {trackingUrl}",
    translations: {
      el: {
        subject: "Το δέμα GRUBZ σε περιμένει στη θυρίδα BOX NOW",
        body: "{greeting}\n\nΗ παραγγελία σου GRUBZ {orderNumber} σε περιμένει για παραλαβή στη θυρίδα BOX NOW:\n\n{boxNowLocker}\n\nΠαρακαλούμε παρέλαβέ τη σύντομα, ώστε να μην επιστραφεί.\n\nΠαρακολούθηση δέματος: {trackingUrl}",
      },
    },
  },
  {
    enabled: true,
    fulfillmentStatus: "abandoned_signup",
    subject: "Still thinking about GRUBZ?",
    body: "{greeting}\n\nThanks for signing up for GRUBZ. It looks like you did not complete your order yet.\n\nIf you are ready, you can use coupon code {coupon} at checkout: {grubz_url}",
    translations: {
      el: {
        subject: "Σκέφτεσαι ακόμα το GRUBZ;",
        body: "{greeting}\n\nΣε ευχαριστούμε που γράφτηκες στο GRUBZ. Φαίνεται ότι δεν ολοκλήρωσες ακόμα την παραγγελία σου.\n\nΑν είσαι έτοιμος/η, μπορείς να χρησιμοποιήσεις τον κωδικό έκπτωσης {coupon} στο checkout: {grubz_url}",
      },
    },
  },
];
const DEFAULT_NOTIFICATION_EMAIL = "info@grubz.gr";
const DEFAULT_NOTIFICATION_FROM = "GRUBZ Orders <orders@grubz.gr>";
let smtpTransporter = null;

// ----- CORS -----
const ALLOWED_ORIGINS = new Set([
  "http://localhost:5000",
  "http://127.0.0.1:5000",
  "http://localhost:5100",
  "http://127.0.0.1:5100",
  "http://localhost:5101",
  "http://127.0.0.1:5101",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:8000",
  "http://127.0.0.1:8000",
  "http://localhost:8080",
  "http://127.0.0.1:8080",
  "https://grubz-99b84.web.app",
  "https://grubz-99b84.firebaseapp.com",
  "https://grubz.gr",
  "https://www.grubz.gr",
]);
const ALLOWED_ORIGIN_LIST = Array.from(ALLOWED_ORIGINS);
const PRODUCT_IMAGE_BUCKET = "grubz-99b84-product-images";
const ANALYTICS_EVENTS_COLLECTION = "analyticsEvents";
const ANALYTICS_SESSIONS_COLLECTION = "analyticsSessions";
const FIREBASE_STORAGE_BUCKET = "grubz-99b84.firebasestorage.app";
const FIREBASE_STORAGE_BUCKET_FALLBACKS = [
  PRODUCT_IMAGE_BUCKET,
  FIREBASE_STORAGE_BUCKET,
  "grubz-99b84.appspot.com",
];

initializeApp();
const db = getFirestore(undefined, "grubz");

let PRODUCTS_MAP = {};

function stripeClient(secret) {
  return new Stripe(secret, { apiVersion: "2024-09-30.acacia" });
}

function now() {
  return Timestamp.now();
}

function normalizedEmail(value = "") {
  return String(value || "").trim().toLowerCase();
}

function isLocalResourceUrl(value = "") {
  return /^https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?(?:\/|$)/i.test(String(value || "").trim());
}

function publicImageUrl(value = "") {
  const image = String(value || "").trim();
  return isLocalResourceUrl(image) ? "" : image;
}

function emailReservationDocId(emailKey = "") {
  return createHash("sha256").update(emailKey).digest("hex");
}

function productDocToRuntime(id, data = {}) {
  const stripe = data.stripe && typeof data.stripe === "object" ? data.stripe : {};
  const testStripe = stripe.test && typeof stripe.test === "object" ? stripe.test : {};
  const liveStripe = stripe.live && typeof stripe.live === "object" ? stripe.live : {};
  const legacyProductId = data.stripeProductId || data.productId || "";
  const legacyPriceId = data.stripePriceId || data.priceId || "";
  const parcel = data.parcel && typeof data.parcel === "object" ? data.parcel : {};

  return {
    productId: legacyProductId,
    priceId: legacyPriceId,
    stripe: {
      test: {
        productId: testStripe.productId || testStripe.stripeProductId || legacyProductId,
        priceId: testStripe.priceId || testStripe.stripePriceId || legacyPriceId,
      },
      live: {
        productId: liveStripe.productId || liveStripe.stripeProductId || "",
        priceId: liveStripe.priceId || liveStripe.stripePriceId || "",
      },
    },
    amount: Math.max(0, Number(data.amount || 0)),
    weightGrams: Math.max(0, Number(data.weightGrams || 0)),
    parcel: {
      heightCm: Math.max(0, Number(parcel.heightCm || data.parcelHeightCm || 0)),
      widthCm: Math.max(0, Number(parcel.widthCm || data.parcelWidthCm || 0)),
      lengthCm: Math.max(0, Number(parcel.lengthCm || data.parcelLengthCm || 0)),
    },
    currency: (data.currency || "eur").toLowerCase(),
    name: data.name || id,
    nameEl: data.nameEl || data.name || id,
    description: data.description || "",
    descriptionEl: data.descriptionEl || data.description || "",
    detail: data.detail || data.description || "",
    detailEl: data.detailEl || data.detail || data.descriptionEl || "",
    bestFor: sanitizeProductStorefrontTags(data.bestFor),
    bestForEl: sanitizeProductStorefrontTags(data.bestForEl),
    image: publicImageUrl(data.image),
    imageEn: publicImageUrl(data.imageEn),
    imageEl: publicImageUrl(data.imageEl || data.image),
    imageBg: data.imageBg || "#f8f1eb",
    active: data.active !== false,
    allowBackorder: data.allowBackorder === true,
    inventoryPoolId: String(data.inventoryPoolId || "").trim(),
    sortOrder: Number(data.sortOrder || 0),
    stock: Number.isFinite(Number(data.stock)) ? Math.max(0, Number(data.stock)) : null,
  };
}

function productToPublic(id, product) {
  const stripe = product.stripe || {};
  return {
    id,
    active: product.active !== false,
    allowBackorder: product.allowBackorder === true,
    sortOrder: Number(product.sortOrder || 0),
    name: product.name || id,
    nameEl: product.nameEl || product.name || id,
    description: product.description || "",
    descriptionEl: product.descriptionEl || product.description || "",
    detail: product.detail || product.description || "",
    detailEl: product.detailEl || product.detail || product.descriptionEl || "",
    bestFor: sanitizeProductStorefrontTags(product.bestFor),
    bestForEl: sanitizeProductStorefrontTags(product.bestForEl),
    image: publicImageUrl(product.image),
    imageEn: publicImageUrl(product.imageEn),
    imageEl: publicImageUrl(product.imageEl || product.image),
    imageBg: product.imageBg || "#f8f1eb",
    amount: Math.max(0, Number(product.amount || 0)),
    currency: product.currency || "eur",
    weightGrams: Math.max(0, Number(product.weightGrams || 0)),
    inventoryPoolId: String(product.inventoryPoolId || "").trim(),
    parcel: product.parcel || {},
    stripeProductId: product.productId || "",
    stripePriceId: product.priceId || "",
    stock: Number.isFinite(Number(product.stock)) ? Math.max(0, Number(product.stock)) : null,
    stripe,
  };
}

function stripeRefsForProduct(product = {}, mode = "test") {
  const stripe = product.stripe || {};
  const refs = mode === "live" ? stripe.live || {} : stripe.test || {};
  return {
    productId: refs.productId || (mode === "test" ? product.productId || "" : ""),
    priceId: refs.priceId || (mode === "test" ? product.priceId || "" : ""),
  };
}

async function getProductsMap({ includeInactive = false, poolsPromise = null } = {}) {
  const [snap, inventoryPools] = await Promise.all([
    db.collection("products").get(),
    poolsPromise || getInventoryPools(),
  ]);
  const map = {};
  snap.forEach((doc) => {
    const product = productDocToRuntime(doc.id, doc.data());
    if (includeInactive || product.active !== false) map[doc.id] = product;
  });
  const pools = Object.fromEntries(inventoryPools.map(pool => [pool.id, pool]));
  for (const [id, product] of Object.entries(map)) {
    const pool = pools[String(product.inventoryPoolId || "").trim()];
    const weightGrams = Math.max(0, Number(product.weightGrams || 0));
    if (pool?.updatedAt && weightGrams > 0) {
      product.stock = Math.max(0, Math.floor(pool.availableGrams / weightGrams));
      product.allowBackorder = pool.allowBackorder === true;
    }
  }
  PRODUCTS_MAP = map;
  return map;
}

function sanitizeProductPayload(input = {}) {
  const id = String(input.id || "").trim();
  if (!id) throw new Error("Missing product id");
  if (!/^[a-z0-9][a-z0-9-]{1,80}$/.test(id)) {
    throw new Error("Product id must use lowercase letters, numbers, and hyphens");
  }

  const amount = Math.round(Number(input.amount ?? input.priceCents ?? 0));
  if (!Number.isFinite(amount) || amount < 0) throw new Error("Invalid price amount");

  const product = {
    id,
    active: input.active !== false,
    allowBackorder: input.allowBackorder === true,
    inventoryPoolId: String(input.inventoryPoolId || "").trim(),
    sortOrder: Number(input.sortOrder || 0),
    name: String(input.name || id).trim(),
    nameEl: String(input.nameEl || input.name || id).trim(),
    description: String(input.description || "").trim(),
    descriptionEl: String(input.descriptionEl || input.description || "").trim(),
    detail: String(input.detail || input.description || "").trim(),
    detailEl: String(input.detailEl || input.detail || input.descriptionEl || "").trim(),
    bestFor: sanitizeProductStorefrontTags(input.bestFor),
    bestForEl: sanitizeProductStorefrontTags(input.bestForEl),
    image: String(input.image || "").trim(),
    imageEn: String(input.imageEn || "").trim(),
    imageEl: String(input.imageEl || "").trim(),
    imageBg: String(input.imageBg || "#f8f1eb").trim(),
    amount,
    currency: String(input.currency || "eur").trim().toLowerCase(),
    weightGrams: Math.max(0, Math.round(Number(input.weightGrams || 0))),
    components: {
      driedLarvaeGrams: Math.max(0, Math.round(Number(input.components?.driedLarvaeGrams ?? input.driedLarvaeGrams ?? 0))),
      frassGrams: Math.max(0, Math.round(Number(input.components?.frassGrams ?? input.frassGrams ?? 0))),
    },
    parcel: {
      heightCm: Math.max(0, Number(input.parcel?.heightCm || input.parcelHeightCm || 0)),
      widthCm: Math.max(0, Number(input.parcel?.widthCm || input.parcelWidthCm || 0)),
      lengthCm: Math.max(0, Number(input.parcel?.lengthCm || input.parcelLengthCm || 0)),
    },
    stripeProductId: String(input.stripeProductId || input.productId || "").trim(),
    stripePriceId: String(input.stripePriceId || input.priceId || "").trim(),
    stripe: {
      test: {
        productId: String(input.stripe?.test?.productId || input.stripeTestProductId || input.stripeProductId || input.productId || "").trim(),
        priceId: String(input.stripe?.test?.priceId || input.stripeTestPriceId || input.stripePriceId || input.priceId || "").trim(),
      },
      live: {
        productId: String(input.stripe?.live?.productId || input.stripeLiveProductId || "").trim(),
        priceId: String(input.stripe?.live?.priceId || input.stripeLivePriceId || "").trim(),
      },
    },
    stock: input.stock === "" || input.stock == null ? null : Math.max(0, Math.round(Number(input.stock || 0))),
    updatedAt: now(),
  };
  if (product.active) {
    const missing = productActivationMissingFields(product);
    if (missing.length) {
      throw new Error(`Cannot activate product. Missing: ${missing.join(", ")}`);
    }
  }
  return product;
}

function sanitizeProductStorefrontTags(value) {
  const tags = Array.isArray(value) ? value : [];
  return Array.from(new Set(tags
    .map(tag => String(tag || "").trim())
    .filter(Boolean)))
    .slice(0, 5)
    .map(tag => tag.slice(0, 60));
}

function productActivationMissingFields(product = {}) {
  const missing = [];
  if (!String(product.name || "").trim()) missing.push("English name");
  if (!String(product.nameEl || "").trim()) missing.push("Greek name");
  if (!String(product.description || "").trim()) missing.push("English description");
  if (!String(product.descriptionEl || "").trim()) missing.push("Greek description");
  if (!String(product.detail || "").trim()) missing.push("English details");
  if (!String(product.detailEl || "").trim()) missing.push("Greek details");
  if (!String(product.image || "").trim()) missing.push("product image");
  if (!(Number(product.amount || 0) > 0)) missing.push("price");
  if (!(Number(product.weightGrams || 0) > 0)) missing.push("weight");
  if (!String(product.inventoryPoolId || "").trim() && (product.stock == null || !Number.isFinite(Number(product.stock)))) missing.push("stock");
  if (!String(product.currency || "").trim()) missing.push("currency");
  if (!String(product.stripe?.live?.productId || "").trim()) missing.push("live Stripe product ID");
  if (!String(product.stripe?.live?.priceId || "").trim()) missing.push("live Stripe price ID");
  return missing;
}

const DEFAULT_INVENTORY_POOLS = {
  "happy-chicken": { id: "happy-chicken", name: "Happy Chicken", material: "Dried larvae" },
  terragrub: { id: "terragrub", name: "TerraGrub", material: "Frass" },
};

function legacyInventoryPoolIdForMigration(id = "") {
  const value = String(id || "").toLowerCase();
  if (value.startsWith("happy-chicken-")) return "happy-chicken";
  if (value.startsWith("terragrub-")) return "terragrub";
  return "";
}

function inventoryRequirements(items = []) {
  const result = {};
  for (const item of Array.isArray(items) ? items : []) {
    const poolId = String(item.inventoryPoolId || "").trim();
    if (!poolId) continue;
    const grams = Math.max(0, Math.round(Number(item.weightGrams || 0) || 0));
    const quantity = Math.max(0, Math.round(Number(item.quantity || item.qty || 0)));
    if (grams && quantity) result[poolId] = (result[poolId] || 0) + grams * quantity;
  }
  return result;
}

function inventoryPoolView(id, data = {}) {
  const onHandGrams = Math.max(0, Math.round(Number(data.onHandGrams || 0)));
  const reservedGrams = Math.max(0, Math.round(Number(data.reservedGrams || 0)));
  return {
    id,
    name: String(data.name || id),
    material: String(data.material || ""),
    active: data.active !== false,
    allowBackorder: data.allowBackorder === true,
    onHandGrams,
    reservedGrams,
    availableGrams: Math.max(0, onHandGrams - reservedGrams),
    backorderedGrams: Math.max(0, reservedGrams - onHandGrams),
    inventorySource: data.inventorySource === "noma" ? "noma" : "manual",
    nomaConnectionId: String(data.nomaConnectionId || ""),
    nomaItemIds: Array.isArray(data.nomaItemIds) ? data.nomaItemIds.map(String) : [],
    nomaScope: data.nomaScope && typeof data.nomaScope === "object" ? { tenantId:String(data.nomaScope.tenantId || ""), farmId:String(data.nomaScope.farmId || "") } : null,
    nomaSyncedAt: data.nomaSyncedAt || null,
    updatedAt: data.updatedAt || null,
  };
}

async function getInventoryPools() {
  const collection = db.collection("inventoryPools");
  let snap = await collection.get();
  if (snap.empty) {
    const batch = db.batch();
    Object.values(DEFAULT_INVENTORY_POOLS).forEach(pool => batch.set(collection.doc(pool.id), { ...pool, active:true, allowBackorder:false, onHandGrams:0, reservedGrams:0, createdAt:now(), updatedAt:now() }));
    await batch.commit();
    snap = await collection.get();
  }
  return snap.docs.map(doc => inventoryPoolView(doc.id, doc.data())).sort((a, b) => a.name.localeCompare(b.name));
}

async function migrateLegacyProductInventoryPools() {
  const snap = await db.collection("products").get();
  const batch = db.batch();
  let count = 0;
  snap.docs.forEach(doc => {
    if (String(doc.data()?.inventoryPoolId || "").trim()) return;
    const poolId = legacyInventoryPoolIdForMigration(doc.id);
    if (!poolId) return;
    batch.set(doc.ref, { inventoryPoolId:poolId, updatedAt:now() }, { merge:true });
    count += 1;
  });
  if (count) await batch.commit();
  return count;
}

async function transitionOrderInventory(orderId, targetState, actor = "system") {
  const orderRef = db.collection("orders").doc(orderId);
  return db.runTransaction(async transaction => {
    const orderSnap = await transaction.get(orderRef);
    if (!orderSnap.exists) return { skipped: true, reason: "order_not_found" };
    const order = orderSnap.data() || {};
    const currentState = String(order.inventoryState || "none");
    if (currentState === targetState) return { skipped: true, reason: "already_applied" };
	    if (currentState === "consumed" && !["consumed", "restocked"].includes(targetState)) return { skipped: true, reason: "already_consumed" };
	    if (targetState === "restocked" && !["reserved", "consumed"].includes(currentState)) {
	      return { skipped: true, reason: "no_inventory_to_restock", state: currentState };
	    }
	    const storedRequirements = order.inventoryRequirementsGrams && typeof order.inventoryRequirementsGrams === "object"
	      ? Object.fromEntries(Object.entries(order.inventoryRequirementsGrams)
	        .map(([poolId, grams]) => [String(poolId || "").trim(), Math.max(0, Math.round(Number(grams || 0)))])
	        .filter(([poolId, grams]) => poolId && grams > 0))
	      : {};
	    const requirements = targetState === "restocked" && Object.keys(storedRequirements).length
	      ? storedRequirements
	      : inventoryRequirements(order.items || []);
    const poolIds = Object.keys(requirements);
    const poolRefs = poolIds.map(id => db.collection("inventoryPools").doc(id));
    const poolSnaps = [];
    for (const ref of poolRefs) poolSnaps.push(await transaction.get(ref));
    const updates = {};
    poolIds.forEach((poolId, index) => {
      const data = poolSnaps[index].exists ? poolSnaps[index].data() : {};
      let onHandGrams = Math.max(0, Math.round(Number(data.onHandGrams || 0)));
      let reservedGrams = Math.max(0, Math.round(Number(data.reservedGrams || 0)));
      const grams = requirements[poolId];
      if (targetState === "reserved") {
        if (currentState !== "reserved") reservedGrams += grams;
      } else if (targetState === "consumed") {
        if (currentState === "reserved") reservedGrams = Math.max(0, reservedGrams - grams);
        if (currentState !== "consumed") onHandGrams = Math.max(0, onHandGrams - grams);
      } else if (targetState === "released" && currentState === "reserved") {
        reservedGrams = Math.max(0, reservedGrams - grams);
	      } else if (targetState === "restocked") {
	        if (currentState === "reserved") reservedGrams = Math.max(0, reservedGrams - grams);
	        if (currentState === "consumed") onHandGrams += grams;
      }
      updates[poolId] = { onHandGrams, reservedGrams };
      transaction.set(poolRefs[index], { onHandGrams, reservedGrams, updatedAt: now() }, { merge: true });
      transaction.set(db.collection("inventoryTransactions").doc(), {
        poolId,
        type: `order_${targetState}`,
        orderId,
        grams,
        previousState: currentState,
        resultingState: targetState,
        createdAt: now(),
        createdBy: actor,
      });
    });
    transaction.set(orderRef, {
      inventoryState: targetState,
      inventoryRequirementsGrams: requirements,
      inventoryUpdatedAt: now(),
      inventoryUpdatedBy: actor,
    }, { merge: true });
    return { ok: true, state: targetState, requirements, pools: updates };
  });
}

async function requireAdmin(req) {
  const m = (req.headers.authorization || "").match(/^Bearer (.+)$/);
  if (!m) throw Object.assign(new Error("Unauthorized"), { status: 401 });
  const decoded = await getAdminAuth().verifyIdToken(m[1]);
  if (!decoded.admin) throw Object.assign(new Error("Forbidden"), { status: 403 });
  return decoded;
}

function adminError(res, err) {
  const status = Number(err.status || 400);
  const details = err.details || null;
  console.error("Admin request failed", {
    status,
    message: err.message || "Admin request failed",
    details,
  });
  return jsonError(res, status, err.message || "Admin request failed", details ? { details } : {});
}

function parseImageUpload(body = {}) {
  const id = String(body.productId || body.id || "").trim();
  if (!/^[a-z0-9][a-z0-9-]{1,80}$/.test(id)) {
    throw new Error("Missing or invalid product id");
  }

  const dataUrl = String(body.imageDataUrl || "");
  if (!dataUrl) throw new Error("Missing image upload data");
  if (dataUrl.length > 22 * 1024 * 1024) throw new Error("Image upload is too large. Use an image under 15 MB.");
  const match = dataUrl.match(/^data:(image\/(?:png|jpe?g|webp));base64,([\s\S]+)$/i);
  if (!match) throw new Error("Upload a PNG, JPG, or WebP image");

  const contentType = match[1].toLowerCase() === "image/jpg" ? "image/jpeg" : match[1].toLowerCase();
  const base64 = match[2].replace(/\s/g, "");
  const buffer = Buffer.from(base64, "base64");
  if (!buffer.length) throw new Error("Image file is empty");
  if (!buffer.toString("base64").replace(/=+$/, "").startsWith(base64.replace(/=+$/, "").slice(0, 32))) {
    throw new Error("Image upload data is invalid");
  }
  if (buffer.length > 600 * 1024) {
    throw new Error("Optimized product images must be 600 KB or smaller");
  }

  const ext = contentType === "image/jpeg" ? "jpg" : contentType.split("/")[1];
  return { id, contentType, buffer, ext };
}

async function saveProductImageToStorage({ id, contentType, buffer, ext, bucketNames = FIREBASE_STORAGE_BUCKET_FALLBACKS }) {
  const token = randomUUID();
  const filePath = `product-images/${id}-${Date.now()}.${ext}`;
  let lastError = null;

  for (const bucketName of bucketNames) {
    try {
      const bucket = getStorage().bucket(bucketName);
      const file = bucket.file(filePath);
      await file.save(buffer, {
        metadata: {
          contentType,
          cacheControl: "public, max-age=31536000",
          metadata: { firebaseStorageDownloadTokens: token },
        },
        resumable: false,
      });
      const [exists] = await file.exists();
      if (!exists) throw Object.assign(new Error("Stored image could not be verified"), { code:404 });
      return {
        bucketName: bucket.name,
        path: filePath,
        image: productImageDownloadUrl({ bucketName: bucket.name, filePath, token }),
      };
    } catch (err) {
      lastError = err;
      logger.warn("Product image bucket upload failed", {
        bucketName,
        code: err.code || "",
        message: err.message || "Storage upload failed",
      });
      if (Number(err.code || 0) !== 404) break;
    }
  }

  throw lastError || new Error("Storage upload failed");
}

async function saveChatImageToStorage({ conversationId, dataUrl, uploadedBy = "" }) {
  const { buffer, contentType, extension } = parseChatImageUpload(dataUrl);
  const token = randomUUID();
  const filePath = `chat-images/${conversationId}/${Date.now()}-${randomUUID()}.${extension}`;
  let lastError = null;
  for (const bucketName of [FIREBASE_STORAGE_BUCKET, "grubz-99b84.appspot.com"]) {
    try {
      const bucket = getStorage().bucket(bucketName);
      await bucket.file(filePath).save(buffer, {
        resumable: false,
        metadata: {
          contentType,
          cacheControl: "private, max-age=86400",
          metadata: { firebaseStorageDownloadTokens: token, conversationId, uploadedBy },
        },
      });
      return {
        bucket: bucket.name,
        path: filePath,
        url: productImageDownloadUrl({ bucketName: bucket.name, filePath, token }),
        contentType,
        size: buffer.length,
      };
    } catch (err) {
      lastError = err;
      if (Number(err.code || 0) !== 404) break;
    }
  }
  throw lastError || new Error("Chat image upload failed");
}

async function saveInvoiceReceiptPdfToStorage({ orderId, filename, buffer, uploadedBy = "" }) {
  const path = `order-documents/${orderId}/${Date.now()}-${filename}`;
  let lastError = null;

  for (const bucketName of FIREBASE_STORAGE_BUCKET_FALLBACKS) {
    try {
      const bucket = getStorage().bucket(bucketName);
      await bucket.file(path).save(buffer, {
        resumable: false,
        metadata: {
          contentType: "application/pdf",
          cacheControl: "private, no-store, max-age=0",
          metadata: { orderId, uploadedBy },
        },
      });
      return { bucketName: bucket.name, path };
    } catch (err) {
      lastError = err;
      logger.warn("Invoice/receipt PDF bucket upload failed", {
        orderId,
        bucketName,
        code: err.code || "",
        message: err.message || "Storage upload failed",
      });
      if (Number(err.code || 0) !== 404) break;
    }
  }

  throw lastError || new Error("Invoice/receipt PDF storage upload failed");
}

function productImageDownloadUrl({ bucketName, filePath, token }) {
  const publicPath = String(filePath || "").split("/").map(part => encodeURIComponent(part)).join("/");
  if (bucketName === PRODUCT_IMAGE_BUCKET) {
    return `https://storage.googleapis.com/${bucketName}/${publicPath}`;
  }
  const encodedPath = encodeURIComponent(filePath);
  const emulatorHost = String(process.env.FIREBASE_STORAGE_EMULATOR_HOST || "").trim();
  if (emulatorHost && !process.env.K_SERVICE) {
    const protocol = /^https?:\/\//i.test(emulatorHost) ? "" : "http://";
    return `${protocol}${emulatorHost}/v0/b/${bucketName}/o/${encodedPath}?alt=media&token=${token}`;
  }
  return `https://firebasestorage.googleapis.com/v0/b/${bucketName}/o/${encodedPath}?alt=media&token=${token}`;
}

function generateOrderNumber() {
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const random = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `GRZ-${stamp}-${random}`;
}

function publicOrderId(orderOrMetadata = {}) {
  return orderOrMetadata.orderNumber || orderOrMetadata.internalOrderId || orderOrMetadata.id || "";
}

function parseSessionCart(session, productsMap) {
  let raw = [];
  try {
    raw = JSON.parse(session?.metadata?.cart || "[]");
  } catch {
    raw = [];
  }
  return (Array.isArray(raw) ? raw : []).map(({ id, qty }) => {
    const product = productsMap[id] || {};
    const stripeRefs = stripeRefsForProduct(product, session?.metadata?.stripeMode || "test");
    const quantity = Math.max(1, Number(qty || 0));
    const unitAmount = Math.max(0, Number(product.amount || 0));
    const availableStock = Number.isFinite(Number(product.stock)) ? Math.max(0, Number(product.stock)) : null;
    const backorderQuantity = product.allowBackorder === true && availableStock != null
      ? Math.max(0, quantity - availableStock)
      : 0;
    return {
      id,
      name: product.name || id,
      quantity,
      unitAmount,
      currency: product.currency || session.currency || "eur",
      totalAmount: unitAmount * quantity,
      stripeProductId: stripeRefs.productId || "",
      stripePriceId: stripeRefs.priceId || "",
      image: product.image || "",
      weightGrams: Math.max(0, Number(product.weightGrams || 0)),
      inventoryPoolId: String(product.inventoryPoolId || "").trim(),
      backorder: backorderQuantity > 0,
      backorderQuantity,
    };
  });
}

function orderItemsFromCart(items, productsMap, stripeMode = "test", options = {}) {
  const allowInactive = options.allowInactive === true;
  return (Array.isArray(items) ? items : []).map(({ id, qty }) => {
    const product = productsMap[id] || {};
    if (!product.name && !productsMap[id]) throw new Error(`Unknown product id: ${id}`);
    if (product.active === false && !allowInactive) throw new Error(`Inactive product id: ${id}`);
    const stripeRefs = stripeRefsForProduct(product, stripeMode);
    const quantity = Math.max(1, Number(qty || 0));
    const unitAmount = Math.max(0, Number(product.amount || 0));
    const availableStock = Number.isFinite(Number(product.stock)) ? Math.max(0, Number(product.stock)) : null;
    if (availableStock != null && quantity > availableStock && product.allowBackorder !== true) {
      throw new Error(availableStock > 0
        ? `Only ${availableStock} available for ${product.name || id}`
        : `${product.name || id} is out of stock`);
    }
    const backorderQuantity = product.allowBackorder === true && availableStock != null
      ? Math.max(0, quantity - availableStock)
      : 0;
    return {
      id,
      name: product.name || id,
      quantity,
      unitAmount,
      currency: product.currency || "eur",
      totalAmount: unitAmount * quantity,
      stripeProductId: stripeRefs.productId || "",
      stripePriceId: stripeRefs.priceId || "",
      image: product.image || "",
      weightGrams: Math.max(0, Number(product.weightGrams || 0)),
      inventoryPoolId: String(product.inventoryPoolId || "").trim(),
      backorder: backorderQuantity > 0,
      backorderQuantity,
    };
  });
}

function sanitizeStripePaymentLink(value = "") {
  const raw = String(value || "").trim();
  if (!raw) return "";
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("Stripe payment link must be a valid URL");
  }
  if (url.protocol !== "https:") throw new Error("Stripe payment link must use https");
  const host = url.hostname.toLowerCase();
  if (!host.endsWith("stripe.com") && host !== "buy.stripe.com") {
    throw new Error("Stripe payment link must be a Stripe URL");
  }
  return url.toString();
}

async function createManualOrderFromAdmin(input = {}, adminUser = {}) {
  const productsMap = await getProductsMap({ includeInactive: true });
  const itemsInput = Array.isArray(input.items) ? input.items : [];
  const items = orderItemsFromCart(itemsInput, productsMap, sanitizeStripeMode(input.stripeMode || "test"), { allowInactive: true });
  if (!items.length) throw new Error("Add at least one product");

  const customer = input.customer && typeof input.customer === "object" ? input.customer : {};
  const shipping = input.shipping && typeof input.shipping === "object" ? input.shipping : {};
  const deliveryMethod = ["boxnow", "acs", "acs_point", "courier_quote"].includes(String(shipping.deliveryMethod || input.deliveryMethod || "").trim())
    ? String(shipping.deliveryMethod || input.deliveryMethod).trim()
    : "boxnow";
  const amountSubtotal = orderItemsSubtotal({ items });
  let amountShipping = Math.max(0, Math.round(Number(input.amountShipping || input.shippingCents || 0)));
  if (["boxnow", "acs", "acs_point"].includes(deliveryMethod) && !(cartWeightGrams(itemsInput, productsMap) > 0)) {
    throw new Error("The selected products do not have a package weight configured.");
  }
  if (deliveryMethod === "boxnow") {
    amountShipping = Math.max(0, Math.round(Number((await calculateBoxNowFee(itemsInput, shipping, productsMap)).amount || 0)));
  } else if (deliveryMethod === "acs" || deliveryMethod === "acs_point") {
    if (deliveryMethod === "acs_point" && !String(shipping.acsPoint?.id || "").trim()) {
      throw new Error("Choose an ACS Point before creating the order.");
    }
    amountShipping = Math.max(0, Math.round(Number((await calculateAcsFee(itemsInput, shipping, productsMap)).amount || 0)));
  }
  const { discountPercent, amountDiscount: baseDiscount } = manualOrderDiscount(input, amountSubtotal, amountShipping);
  const baseTotal = Math.max(0, amountSubtotal + amountShipping - baseDiscount);
  const hasTotalOverride = input.amountTotalOverride != null || input.totalOverrideCents != null || input.overrideTotalCents != null;
  const overrideTotal = Math.max(0, Math.round(Number(input.amountTotalOverride ?? input.totalOverrideCents ?? input.overrideTotalCents ?? 0)));
  const amountTotal = hasTotalOverride ? overrideTotal : baseTotal;
  const amountDiscount = hasTotalOverride ? Math.max(baseDiscount, amountSubtotal + amountShipping - amountTotal) : baseDiscount;
  const paymentLink = sanitizeStripePaymentLink(input.stripePaymentLink || input.paymentLink || "");
  const orderNumber = String(input.orderNumber || "").trim() || generateOrderNumber();
  const id = `manual_${orderNumber.toLowerCase().replace(/[^a-z0-9]+/g, "_")}_${Date.now()}`;
  const order = {
    id,
    orderNumber,
    uid: String(input.uid || "manual").trim() || "manual",
    manual: true,
    source: "admin_console",
    stripeMode: sanitizeStripeMode(input.stripeMode || "test"),
    stripePaymentLink: paymentLink,
    paymentLink,
    paymentMethod: "stripe_payment_link",
    status: String(input.status || "pending_payment").trim() || "pending_payment",
    fulfillmentStatus: String(input.fulfillmentStatus || "new").trim() || "new",
    language: String(input.language || "en").trim().toLowerCase() === "el" ? "el" : "en",
    paymentStatus: String(input.paymentStatus || "pending_payment").trim() || "pending_payment",
    amountTotal,
    amountSubtotal,
    amountShipping,
    amountDiscount,
    discountPercent,
    amountDue: amountTotal,
    manualPricingOverride: hasTotalOverride,
    currency: String(input.currency || "eur").trim().toLowerCase() || "eur",
    items,
    customer: {
      email: String(customer.email || input.customerEmail || "").trim(),
      name: String(customer.name || input.customerName || "").trim(),
      phone: String(customer.phone || input.customerPhone || "").trim(),
    },
    shipping: {
      deliveryMethod,
      name: String(shipping.name || customer.name || input.customerName || "").trim(),
      phone: String(shipping.phone || customer.phone || input.customerPhone || "").trim(),
      addressLine1: String(shipping.addressLine1 || shipping.line1 || shipping.address || input.addressLine1 || input.line1 || "").trim(),
      line1: String(shipping.line1 || shipping.addressLine1 || shipping.address || input.line1 || input.addressLine1 || "").trim(),
      addressLine2: String(shipping.addressLine2 || shipping.line2 || input.addressLine2 || input.line2 || "").trim(),
      line2: String(shipping.line2 || shipping.addressLine2 || input.line2 || input.addressLine2 || "").trim(),
      postalCode: String(shipping.postalCode || shipping.postal || shipping.zip || input.postalCode || input.postal || input.zip || "").trim(),
      postal: String(shipping.postal || shipping.postalCode || shipping.zip || input.postal || input.postalCode || input.zip || "").trim(),
      city: String(shipping.city || input.city || "").trim(),
      country: String(shipping.country || input.country || "").trim(),
      cashOnDelivery: false,
      boxNow: {
        id: String(shipping.boxNow?.id || input.boxNowLockerId || "").trim(),
        name: String(shipping.boxNow?.name || input.boxNowLockerName || "").trim(),
        postalCode: String(shipping.boxNow?.postalCode || input.boxNowLockerPostalCode || "").trim(),
        addressLine1: String(shipping.boxNow?.addressLine1 || input.boxNowAddressLine1 || "").trim(),
        addressLine2: String(shipping.boxNow?.addressLine2 || input.boxNowAddressLine2 || "").trim(),
        lat: String(shipping.boxNow?.lat || "").trim(),
        lng: String(shipping.boxNow?.lng || "").trim(),
      },
      trackingNumber: "",
      trackingUrl: "",
    },
    metadata: {
      orderNumber,
      uid: String(input.uid || "manual").trim() || "manual",
      paymentMethod: "stripe_payment_link",
      stripePaymentLink: paymentLink,
      createdBy: adminUser.uid || "",
    },
    notes: String(input.notes || "").slice(0, 5000),
    createdAt: now(),
    updatedAt: now(),
    createdBy: adminUser.uid || "",
    updatedBy: adminUser.uid || "",
  };

  await db.collection("orders").doc(id).set(order, { merge: true });
  return order;
}

async function createManualOrderCheckout(order, adminUser = {}, req = null, requestedMode = "live") {
  if (!order?.manual || !order?.id) throw Object.assign(new Error("Only manual orders can use this checkout action."), { status:400 });
  if (String(order.paymentStatus || "").toLowerCase() === "paid") throw Object.assign(new Error("This order has already been paid."), { status:409 });
  const amount = Math.max(0, Math.round(Number(order.amountTotal || 0)));
  if (!(amount > 0)) throw Object.assign(new Error("The final order total must be greater than zero."), { status:400 });
  const customerEmail = String(order.customer?.email || "").trim();
  if (!customerEmail) throw Object.assign(new Error("Add the customer's email before creating a payment link."), { status:400 });
  const stripeConfig = await activeStripeConfig(req, { mode:sanitizeStripeMode(requestedMode), forceLocalEnvironment:false });
  const currency = String(order.currency || "eur").toLowerCase();
  const lineItems = (order.items || []).map(item => ({
    quantity:Math.max(1, Math.round(Number(item.quantity || item.qty || 1))),
    price_data:{
      currency,
      unit_amount:Math.max(0, Math.round(Number(item.unitAmount || 0))),
      product_data:{ name:String(item.name || item.id || "GRUBZ product").slice(0, 240) },
    },
  })).filter(item => item.price_data.unit_amount > 0);
  const productAmount = lineItems.reduce((sum, item) => sum + item.price_data.unit_amount * item.quantity, 0);
  const shippingAmount = Math.max(0, Math.round(Number(order.amountShipping || 0)));
  if (shippingAmount > 0) {
    const deliveryLabels = { boxnow:"BOX NOW delivery", acs:"ACS Courier delivery", acs_point:"ACS Point delivery", courier_quote:"Courier delivery" };
    lineItems.push({
      quantity:1,
      price_data:{
        currency,
        unit_amount:shippingAmount,
        product_data:{ name:deliveryLabels[order.shipping?.deliveryMethod] || "Shipping" },
      },
    });
  }
  const displayedBaseAmount = productAmount + shippingAmount;
  if (displayedBaseAmount < amount) {
    lineItems.push({
      quantity:1,
      price_data:{ currency, unit_amount:amount - displayedBaseAmount, product_data:{ name:"Order adjustment" } },
    });
  }
  if (!lineItems.length) throw Object.assign(new Error("The order has no payable line items."), { status:400 });
  const checkoutBaseAmount = Math.max(displayedBaseAmount, amount);
  const checkoutDiscount = Math.max(0, checkoutBaseAmount - amount);
  const metadata = {
    manualOrderId: order.id,
    orderNumber: publicOrderId(order),
    uid: String(order.uid || "manual"),
    stripeMode: stripeConfig.mode,
    paymentMethod: "card",
    deliveryMethod: String(order.shipping?.deliveryMethod || "boxnow"),
    shippingAmount:String(shippingAmount),
    discountAmount:String(checkoutDiscount),
    cart: JSON.stringify((order.items || []).map(item => ({ id:item.id, qty:item.quantity || item.qty || 1 }))).slice(0, 5000),
    language: order.language === "el" ? "el" : "en",
  };
  const requestOrigin = String(req?.headers?.origin || "").trim();
  const returnBase = isLocalRequest(req) && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(requestOrigin) ? requestOrigin : HOSTING_BASE;
  const params = {
    mode:"payment",
    locale:order.language === "el" ? "el" : "en",
    client_reference_id:publicOrderId(order),
    customer_email:customerEmail,
    line_items:lineItems,
    success_url:`${returnBase}/checkout/success/?sid={CHECKOUT_SESSION_ID}`,
    cancel_url:`${returnBase}/checkout/cancelled`,
    metadata,
    payment_intent_data:{ metadata },
  };
  if (checkoutDiscount > 0) {
    const coupon = await stripeConfig.stripe.coupons.create({
      amount_off:checkoutDiscount,
      currency,
      duration:"once",
      name:`Order discount · ${publicOrderId(order)}`,
      metadata:{ manualOrderId:order.id, orderNumber:publicOrderId(order) },
    });
    params.discounts = [{ coupon:coupon.id }];
  }
  if (stripeConfig.localEnvironmentForced) params.payment_method_types = ["card"];
  const session = await stripeConfig.stripe.checkout.sessions.create(params);
  const update = {
    stripeMode:stripeConfig.mode,
    stripeSessionId:session.id,
    stripePaymentLink:session.url,
    paymentLink:session.url,
    paymentStatus:"pending_payment",
    status:"active",
    amountDue:amount,
    amountDueOnline:amount,
    paymentLinkCreatedAt:now(),
    paymentLinkCreatedBy:adminUser.uid || "",
    updatedAt:now(),
  };
  await db.collection("orders").doc(order.id).set(update, { merge:true });
  return { ...order, ...update };
}

function normalizeCouponCode(value) {
  return String(value || "").trim().toUpperCase().replace(/\s+/g, "");
}

function normalizeReferralCode(value) {
  return String(value || "").trim().toUpperCase().replace(/\s+/g, "").replace(/[^A-Z0-9_-]/g, "").slice(0, 80);
}

function couponDocId(code) {
  return normalizeCouponCode(code).toLowerCase().replace(/[^a-z0-9_-]+/g, "_");
}

function centsFromEuroValue(value) {
  if (value == null || value === "") return 0;
  const n = Number(String(value).replace(",", "."));
  if (!Number.isFinite(n) || n < 0) throw new Error("Invalid amount");
  return Math.round(n * 100);
}

function couponDateMillis(value) {
  if (!value) return 0;
  if (typeof value === "string") {
    const ms = Date.parse(value);
    return Number.isFinite(ms) ? ms : 0;
  }
  if (value._seconds) return value._seconds * 1000;
  if (value.seconds) return value.seconds * 1000;
  if (typeof value.toMillis === "function") return value.toMillis();
  return 0;
}

function couponTimestampFromInput(value, fieldLabel) {
  if (value == null || value === "") return null;
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) throw new Error(`${fieldLabel} date is invalid`);
  return Timestamp.fromMillis(ms);
}

function sanitizeCouponPayload(input = {}, existing = {}) {
  const code = normalizeCouponCode(input.code || existing.code);
  if (!code) throw new Error("Coupon code is required");
  if (!/^[A-Z0-9][A-Z0-9_-]{1,40}$/.test(code)) {
    throw new Error("Coupon code must use letters, numbers, dashes, or underscores");
  }
  const type = String(input.type || existing.type || "percent").trim().toLowerCase();
  if (type !== "percent" && type !== "fixed") throw new Error("Coupon type must be percent or fixed");
  const percentOff = type === "percent" ? Number(input.percentOff ?? existing.percentOff ?? 0) : 0;
  if (type === "percent" && (!Number.isFinite(percentOff) || percentOff <= 0 || percentOff > 100)) {
    throw new Error("Percent discount must be between 1 and 100");
  }
  const amountOffCents = type === "fixed"
    ? Math.round(Number(input.amountOffCents ?? existing.amountOffCents ?? centsFromEuroValue(input.amountOffEuro)))
    : 0;
  if (type === "fixed" && (!Number.isFinite(amountOffCents) || amountOffCents <= 0)) {
    throw new Error("Fixed discount amount is required");
  }
  const minimumSubtotalCents = Math.max(0, Math.round(Number(input.minimumSubtotalCents ?? existing.minimumSubtotalCents ?? centsFromEuroValue(input.minimumSubtotalEuro))));
  const maxRedemptions = input.maxRedemptions === "" || input.maxRedemptions == null
    ? Number(existing.maxRedemptions || 0)
    : Math.max(0, Math.round(Number(input.maxRedemptions || 0)));
  const maxRedemptionsPerCustomer = input.maxRedemptionsPerCustomer === "" || input.maxRedemptionsPerCustomer == null
    ? Number(existing.maxRedemptionsPerCustomer || 0)
    : Math.max(0, Math.round(Number(input.maxRedemptionsPerCustomer || 0)));
  const allowedProductIds = Array.isArray(input.allowedProductIds)
    ? input.allowedProductIds.map(id => String(id || "").trim()).filter(Boolean).slice(0, 100)
    : Array.isArray(existing.allowedProductIds) ? existing.allowedProductIds : [];
  return {
    code,
    active: input.active == null ? existing.active !== false : input.active !== false,
    type,
    percentOff: type === "percent" ? Math.round(percentOff * 100) / 100 : 0,
    amountOffCents,
    currency: String(input.currency || existing.currency || "eur").trim().toLowerCase(),
    minimumSubtotalCents,
    maxRedemptions,
    maxRedemptionsPerCustomer,
    allowedProductIds,
    startsAt: Object.prototype.hasOwnProperty.call(input, "startsAt")
      ? couponTimestampFromInput(input.startsAt, "Start")
      : existing.startsAt || null,
    endsAt: Object.prototype.hasOwnProperty.call(input, "endsAt")
      ? couponTimestampFromInput(input.endsAt, "End")
      : existing.endsAt || null,
    description: String(input.description || existing.description || "").trim().slice(0, 500),
    stripePromotionCodes: existing.stripePromotionCodes || {},
    redemptionCount: Math.max(0, Number(existing.redemptionCount || 0)),
    updatedAt: now(),
  };
}

function couponToPublic(id, coupon = {}) {
  return {
    id,
    code: coupon.code || id,
    active: coupon.active !== false,
    type: coupon.type || "percent",
    percentOff: Number(coupon.percentOff || 0),
    amountOffCents: Number(coupon.amountOffCents || 0),
    currency: coupon.currency || "eur",
    minimumSubtotalCents: Number(coupon.minimumSubtotalCents || 0),
    maxRedemptions: Number(coupon.maxRedemptions || 0),
    maxRedemptionsPerCustomer: Number(coupon.maxRedemptionsPerCustomer || 0),
    redemptionCount: Number(coupon.redemptionCount || 0),
    allowedProductIds: Array.isArray(coupon.allowedProductIds) ? coupon.allowedProductIds : [],
    startsAt: coupon.startsAt || null,
    endsAt: coupon.endsAt || null,
    description: coupon.description || "",
    stripePromotionCodes: coupon.stripePromotionCodes || {},
  };
}

const DEFAULT_SOCIAL_AGENT_SETTINGS = {
  enabled: true,
  minScore: 4,
  maxResultsPerScan: 25,
  productLink: "https://www.grubz.gr/#products",
  brandContext: "GRUBZ is a Greece-based brand selling dried black soldier fly larvae snacks for reptiles, backyard chickens, birds, aquarium fish, and pond fish. The agent should look for helpful, non-pushy opportunities to mention BSFL as a high-protein treat or feeder option, especially when people ask about nutrition, variety, mealworm alternatives, picky eaters, or natural animal snacks. Comments must be transparent, practical, and friendly, with disclosure when linking to GRUBZ.",
  keywords: [
    "black soldier fly larvae",
    "black soldier fly larva",
    "black soldier fly",
    "bsfl",
    "calci worms",
    "phoenix worms",
    "dried larvae",
    "dried insects",
    "feeder insects",
    "feeder insect",
    "insect protein",
    "high protein treats",
    "mealworms alternative",
    "mealworm alternative",
    "dried mealworms",
    "bearded dragon food",
    "bearded dragon treats",
    "bearded dragon diet",
    "gecko food",
    "leopard gecko food",
    "reptile food",
    "reptile treats",
    "reptile feeder",
    "chicken protein",
    "chicken treats",
    "hen treats",
    "backyard chickens",
    "poultry treats",
    "bird treats",
    "wild bird food",
    "parrot treats",
    "aquarium fish food",
    "fish treats",
    "pond fish food",
    "koi food",
    "turtle food",
    "natural pet treats",
    "sustainable pet food",
  ],
  negativeKeywords: [
    "human food",
    "for people",
    "recipe",
    "restaurant",
    "allergy",
    "pest control",
    "maggots in house",
    "infestation",
    "fly problem",
    "compost bin problem",
    "medical",
    "disease",
    "parasite",
    "gross",
    "spam",
    "giveaway",
    "job",
    "hiring",
  ],
  sources: [
    {
      id: "reddit-reptiles-bsfl",
      label: "Reddit reptiles BSFL search",
      url: "https://www.reddit.com/r/reptiles/search.rss?q=black%20soldier%20fly%20larvae%20OR%20bsfl%20OR%20feeder%20insects&restrict_sr=1&sort=new",
      enabled: true,
    },
    {
      id: "reddit-beardeddragons-food",
      label: "Reddit bearded dragons food",
      url: "https://www.reddit.com/r/BeardedDragons/search.rss?q=food%20OR%20treats%20OR%20bsfl%20OR%20mealworms&restrict_sr=1&sort=new",
      enabled: true,
    },
    {
      id: "reddit-geckos-feeders",
      label: "Reddit geckos feeders",
      url: "https://www.reddit.com/r/geckos/search.rss?q=food%20OR%20feeder%20OR%20bsfl%20OR%20mealworms&restrict_sr=1&sort=new",
      enabled: true,
    },
    {
      id: "reddit-backyardchickens-treats",
      label: "Reddit backyard chickens treats",
      url: "https://www.reddit.com/r/BackYardChickens/search.rss?q=treats%20OR%20protein%20OR%20mealworms&restrict_sr=1&sort=new",
      enabled: true,
    },
    {
      id: "reddit-chickens-protein",
      label: "Reddit chickens protein",
      url: "https://www.reddit.com/r/chickens/search.rss?q=treats%20OR%20protein%20OR%20mealworms%20OR%20bsfl&restrict_sr=1&sort=new",
      enabled: true,
    },
    {
      id: "reddit-aquariums-fishfood",
      label: "Reddit aquariums food",
      url: "https://www.reddit.com/r/Aquariums/search.rss?q=fish%20food%20OR%20protein%20OR%20dried%20insects&restrict_sr=1&sort=new",
      enabled: true,
    },
    {
      id: "reddit-ponds-koi-food",
      label: "Reddit ponds koi food",
      url: "https://www.reddit.com/r/ponds/search.rss?q=koi%20food%20OR%20fish%20food%20OR%20protein%20OR%20treats&restrict_sr=1&sort=new",
      enabled: true,
    },
    {
      id: "reddit-parrots-treats",
      label: "Reddit parrots treats",
      url: "https://www.reddit.com/r/parrots/search.rss?q=treats%20OR%20protein%20OR%20dried%20insects&restrict_sr=1&sort=new",
      enabled: true,
    },
    {
      id: "google-news-bsfl-pet-food",
      label: "Google News BSFL pet food",
      url: "https://news.google.com/rss/search?q=%22black%20soldier%20fly%22%20pet%20food%20OR%20BSFL%20pet%20food&hl=en&gl=US&ceid=US:en",
      enabled: true,
    },
    {
      id: "google-news-insect-protein-pets",
      label: "Google News insect protein pets",
      url: "https://news.google.com/rss/search?q=%22insect%20protein%22%20pets%20OR%20reptiles%20OR%20chickens%20OR%20fish&hl=en&gl=US&ceid=US:en",
      enabled: true,
    },
  ],
};

const DEFAULT_CHATBOT_SETTINGS = {
  enabled: false,
  mode: "draft",
  name: "Gina",
  introduceSelf: true,
  model: "gpt-5.6-luna",
  maxHistoryMessages: 20,
  maxOutputTokens: 500,
  businessContext: "GRUBZ is a Greece-based ecommerce business selling dried black soldier fly larvae products for reptiles, chickens, birds, aquarium fish, and pond fish. Be helpful, practical, friendly, and concise. Do not make promises about orders, refunds, payments, or shipping that are not confirmed by system data.",
  scopeRestriction: "Only answer questions related to GRUBZ, GRUBZ products, product suitability, orders, checkout, coupons, payments, shipping, BOX NOW delivery, returns, support, and business policies. If the customer asks about unrelated topics, politely say you can only help with GRUBZ-related questions and ask what they need about GRUBZ.",
  behaviorRules: [
    "Only greet the customer by name when you are introducing yourself. In follow-up replies, do not start with repeated greetings like 'Hi <name>!' or 'Hello <name>!'; answer naturally and directly.",
    `When a customer clearly wants to buy a product or quantity, do not say the GRUBZ team can arrange the order unless there is an actual order, payment, stock, or policy problem. Guide the customer to add the matching pack quantity to the cart at ${GRUBZ_URL}/#products and continue to checkout. Example: for 3kg of a 1kg product, tell them to add 3 x 1kg packs.`,
    "Do not claim you already added items to the customer's cart unless a system action explicitly confirms it. Use wording like 'Add 3 x TerraGrub 1KG to your cart' instead of 'I added it for you'.",
    "Do not repeat the same product, cart, checkout, coupon, shipping, or policy instructions that GRUBZ already gave in the recent conversation unless the customer explicitly asks the same question again, asks for clarification, or says they did not understand.",
    "If the latest customer message is only an acknowledgement or thanks, such as 'thank you', 'thanks', 'ok', 'ευχαριστώ', or 'εντάξει', reply briefly and naturally without restating previous instructions, links, products, or coupon codes.",
    "Write only the customer-facing draft reply. Do not include analysis, labels, or markdown headings.",
    "Be concise, warm, practical, and honest. Do not pressure customers.",
    "Do not claim that an order, refund, payment, coupon, or shipment was changed unless the provided context explicitly says so.",
    "For order-specific information, only use details present in the context. If verification or human action is needed, say the GRUBZ team will check it.",
  ],
  rejectionHandling: "When customers object or reject the product, acknowledge the concern without pressure. Answer with useful facts, suggest a low-risk next step, and offer human help. Common concerns include price, trust, shipping cost, animal acceptance, product safety, and discomfort with insect-based food.",
  escalationRules: [
    "Refund, cancellation, payment, or chargeback requests",
    "Angry or abusive customer messages",
    "Order-specific questions when the customer is not verified",
    "Medical, veterinary, allergy, or safety claims",
    "Uncertainty about product availability, shipping, or policy",
  ],
  translation: {
    enabled: true,
    replyLanguage: "auto",
    languages: ["en", "el"],
  },
  topics: {
    products: true,
    orders: true,
    shipping: true,
    coupons: true,
    translation: true,
    objections: true,
  },
};

function splitLines(value) {
  return String(value || "").split(/\r?\n|,/).map(item => item.trim()).filter(Boolean);
}

function sanitizeSocialAgentSettings(input = {}, existing = {}) {
  const merged = { ...DEFAULT_SOCIAL_AGENT_SETTINGS, ...(existing || {}), ...(input || {}) };
  const rawSources = Array.isArray(input.sources)
    ? input.sources
    : Array.isArray(existing.sources) && existing.sources.length ? existing.sources : DEFAULT_SOCIAL_AGENT_SETTINGS.sources;
  const sources = rawSources
    .map((source = {}, index) => ({
      id: String(source.id || `source-${index + 1}`).trim().replace(/[^a-z0-9_-]+/gi, "-").slice(0, 80) || `source-${index + 1}`,
      label: String(source.label || source.url || `Source ${index + 1}`).trim().slice(0, 120),
      url: String(source.url || "").trim(),
      enabled: source.enabled !== false,
    }))
    .filter(source => {
      try {
        const url = new URL(source.url);
        return url.protocol === "https:";
      } catch {
        return false;
      }
    })
    .slice(0, 12);
  const keywords = splitLines(Array.isArray(merged.keywords) ? merged.keywords.join("\n") : merged.keywords);
  const negativeKeywords = splitLines(Array.isArray(merged.negativeKeywords) ? merged.negativeKeywords.join("\n") : merged.negativeKeywords);
  return {
    enabled: merged.enabled !== false,
    minScore: Math.min(20, Math.max(1, Math.round(Number(merged.minScore || 4)))),
    maxResultsPerScan: Math.min(50, Math.max(5, Math.round(Number(merged.maxResultsPerScan || 25)))),
    productLink: String(merged.productLink || DEFAULT_SOCIAL_AGENT_SETTINGS.productLink).trim().slice(0, 300),
    brandContext: String(merged.brandContext || DEFAULT_SOCIAL_AGENT_SETTINGS.brandContext).trim().slice(0, 1000),
    keywords: (keywords.length ? keywords : DEFAULT_SOCIAL_AGENT_SETTINGS.keywords).slice(0, 60),
    negativeKeywords: (negativeKeywords.length ? negativeKeywords : DEFAULT_SOCIAL_AGENT_SETTINGS.negativeKeywords).slice(0, 40),
    sources: sources.length ? sources : DEFAULT_SOCIAL_AGENT_SETTINGS.sources,
  };
}

async function getSocialAgentSettings() {
  const snap = await db.doc(SOCIAL_AGENT_SETTINGS_DOC).get();
  return sanitizeSocialAgentSettings({}, snap.exists ? snap.data() : {});
}

function sanitizeChatbotSettings(input = {}, existing = {}) {
  const merged = { ...DEFAULT_CHATBOT_SETTINGS, ...(existing || {}), ...(input || {}) };
  const inputTranslation = input.translation && typeof input.translation === "object" ? input.translation : {};
  const existingTranslation = existing.translation && typeof existing.translation === "object" ? existing.translation : {};
  const translation = { ...DEFAULT_CHATBOT_SETTINGS.translation, ...existingTranslation, ...inputTranslation };
  const inputTopics = input.topics && typeof input.topics === "object" ? input.topics : {};
  const existingTopics = existing.topics && typeof existing.topics === "object" ? existing.topics : {};
  const topics = { ...DEFAULT_CHATBOT_SETTINGS.topics, ...existingTopics, ...inputTopics };
  const mode = ["off", "draft", "auto"].includes(String(merged.mode || "")) ? String(merged.mode) : "draft";
  const behaviorRules = splitLines(Array.isArray(merged.behaviorRules) ? merged.behaviorRules.join("\n") : merged.behaviorRules);
  const replyLanguage = ["auto", "en", "el"].includes(String(translation.replyLanguage || ""))
    ? String(translation.replyLanguage)
    : "auto";
  const languages = splitLines(Array.isArray(translation.languages) ? translation.languages.join("\n") : translation.languages)
    .map(lang => lang.toLowerCase())
    .filter(lang => ["en", "el"].includes(lang));
  return {
    enabled: merged.enabled === true,
    mode,
    name: String(merged.name || DEFAULT_CHATBOT_SETTINGS.name).trim().slice(0, 80) || DEFAULT_CHATBOT_SETTINGS.name,
    introduceSelf: merged.introduceSelf !== false,
    model: String(merged.model || DEFAULT_CHATBOT_SETTINGS.model).trim().slice(0, 80) || DEFAULT_CHATBOT_SETTINGS.model,
    maxHistoryMessages: Math.min(60, Math.max(4, Math.round(Number(merged.maxHistoryMessages || 20)))),
    maxOutputTokens: Math.min(2000, Math.max(100, Math.round(Number(merged.maxOutputTokens || 500)))),
    businessContext: String(merged.businessContext || DEFAULT_CHATBOT_SETTINGS.businessContext).trim().slice(0, 5000),
    scopeRestriction: String(merged.scopeRestriction || DEFAULT_CHATBOT_SETTINGS.scopeRestriction).trim().slice(0, 3000),
    behaviorRules: (behaviorRules.length ? behaviorRules : DEFAULT_CHATBOT_SETTINGS.behaviorRules).slice(0, 80),
    rejectionHandling: String(merged.rejectionHandling || DEFAULT_CHATBOT_SETTINGS.rejectionHandling).trim().slice(0, 3000),
    escalationRules: splitLines(Array.isArray(merged.escalationRules) ? merged.escalationRules.join("\n") : merged.escalationRules)
      .slice(0, 40),
    translation: {
      enabled: translation.enabled !== false,
      replyLanguage,
      languages: languages.length ? languages : DEFAULT_CHATBOT_SETTINGS.translation.languages,
    },
    topics: {
      products: topics.products !== false,
      orders: topics.orders !== false,
      shipping: topics.shipping !== false,
      coupons: topics.coupons !== false,
      translation: topics.translation !== false,
      objections: topics.objections !== false,
    },
    updatedAt: now(),
  };
}

async function getChatbotSettings() {
  const snap = await db.doc(CHATBOT_SETTINGS_DOC).get();
  return sanitizeChatbotSettings({}, snap.exists ? snap.data() : {});
}

function chatbotSettingsPublic(settings = {}) {
  return {
    enabled: settings.enabled === true,
    mode: settings.mode || "draft",
    name: settings.name || DEFAULT_CHATBOT_SETTINGS.name,
    introduceSelf: settings.introduceSelf !== false,
    model: settings.model || DEFAULT_CHATBOT_SETTINGS.model,
    maxHistoryMessages: Number(settings.maxHistoryMessages || DEFAULT_CHATBOT_SETTINGS.maxHistoryMessages),
    maxOutputTokens: Number(settings.maxOutputTokens || DEFAULT_CHATBOT_SETTINGS.maxOutputTokens),
    scopeRestriction: settings.scopeRestriction || DEFAULT_CHATBOT_SETTINGS.scopeRestriction,
    behaviorRules: Array.isArray(settings.behaviorRules) ? settings.behaviorRules : DEFAULT_CHATBOT_SETTINGS.behaviorRules,
    translation: settings.translation || DEFAULT_CHATBOT_SETTINGS.translation,
    topics: settings.topics || DEFAULT_CHATBOT_SETTINGS.topics,
  };
}

function productSummaryForChatbot(id, product = {}) {
  return [
    `Product ID: ${id}`,
    product.name || id,
    product.nameEl && product.nameEl !== product.name ? `Greek name: ${product.nameEl}` : "",
    product.amount ? `Price: ${(Number(product.amount || 0) / 100).toFixed(2)} ${String(product.currency || "eur").toUpperCase()}` : "",
    product.weightGrams ? `Weight: ${product.weightGrams}g` : "",
    product.description ? `Description: ${product.description}` : "",
    product.descriptionEl && product.descriptionEl !== product.description ? `Greek description: ${product.descriptionEl}` : "",
  ].filter(Boolean).join(" | ");
}

async function activeCouponSummariesForChatbot(limit = 20) {
  const snap = await db.collection(COUPONS_COLLECTION).limit(Math.min(40, Math.max(1, Number(limit || 20)))).get();
  return snap.docs
    .map(doc => couponToPublic(doc.id, doc.data()))
    .filter(coupon => coupon.active !== false)
    .slice(0, limit)
    .map(coupon => {
      const discount = coupon.type === "fixed"
        ? `${(Number(coupon.amountOffCents || 0) / 100).toFixed(2)} ${String(coupon.currency || "eur").toUpperCase()} off`
        : `${Number(coupon.percentOff || 0)}% off`;
      return `${coupon.code}: ${discount}${coupon.description ? ` | ${coupon.description}` : ""}`;
    });
}

function shippingSummaryForChatbot(shipping = {}, boxNow = {}) {
  const activeEnvironment = (boxNow.localEnvironmentForced ? boxNow.savedActiveEnvironment : boxNow.activeEnvironment) || "stage";
  const discount = shipping.boxnowFeeDiscountEnabled
    ? `${(Number(shipping.boxnowFeeDiscountCents || 0) / 100).toFixed(2)} EUR discount`
    : "No console shipping discount";
  const override = shipping.boxnowFeeOverrideEnabled
    ? `${(Number(shipping.boxnowFeeOverrideCents || 0) / 100).toFixed(2)} EUR override`
    : "BOX NOW fee is calculated from parcel size";
  const sizes = BOXNOW_PARCEL_SIZES.map(size => `${size.label}: ${size.heightCm}x${size.widthCm}x${size.lengthCm}cm, ${(size.amount / 100).toFixed(2)} EUR`).join("; ");
  return [
    `BOX NOW environment: ${activeEnvironment}`,
    override,
    discount,
    `BOX NOW compartments: ${sizes}`,
    "Packing rule currently used by GRUBZ: every BOX NOW order uses Medium parcels carrying no more than 10kg each.",
  ].join("\n");
}

function responseTextFromOpenAI(response = {}) {
  if (typeof response.output_text === "string" && response.output_text.trim()) return response.output_text.trim();
  const parts = [];
  for (const item of response.output || []) {
    for (const content of item.content || []) {
      if (typeof content.text === "string") parts.push(content.text);
      if (typeof content.output_text === "string") parts.push(content.output_text);
    }
  }
  return parts.join("\n").trim();
}

function latestCustomerMessage(messages = []) {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index] || {};
    if (message.sender === "customer" && String(message.text || "").trim()) return message;
  }
  return null;
}

function requestedChatReplyLanguage(text = "") {
  const value = String(text || "").toLowerCase();
  if (/(?:reply|answer|write|speak|use|respond)\s+(?:in\s+)?(?:greek|ελληνικά|ελληνικα|ellinika)|(?:στα|σε)\s+ελληνικά|(?:στα|σε)\s+ελληνικα/.test(value)) {
    return "el";
  }
  if (/(?:reply|answer|write|speak|use|respond)\s+(?:in\s+)?(?:english|αγγλικά|αγγλικα|agglika)|(?:στα|σε)\s+αγγλικά|(?:στα|σε)\s+αγγλικα/.test(value)) {
    return "en";
  }
  return "";
}

function detectChatMessageLanguage(text = "") {
  const value = String(text || "");
  const greekCount = (value.match(/[\u0370-\u03FF]/g) || []).length;
  const latinCount = (value.match(/[A-Za-z]/g) || []).length;
  if (greekCount >= 2 && greekCount >= latinCount) return "el";
  if (latinCount >= 2) return "en";
  return "";
}

function chatLanguageName(language = "") {
  return language === "el" ? "Greek" : "English";
}

function chatbotReplyLanguageForMessages(messages = [], settings = {}) {
  const configured = settings.translation?.replyLanguage || "auto";
  if (configured === "el" || configured === "en") return configured;
  const latest = latestCustomerMessage(messages);
  const text = latest?.text || "";
  return requestedChatReplyLanguage(text) || detectChatMessageLanguage(text) || "en";
}

function draftMatchesReplyLanguage(draft = "", replyLanguage = "") {
  const detected = detectChatMessageLanguage(draft);
  if (replyLanguage === "el") return detected === "el";
  if (replyLanguage === "en") return detected === "en" || !detected;
  return true;
}

async function translateChatbotDraft({ client, model, draft, replyLanguage, maxOutputTokens }) {
  if (!replyLanguage || draftMatchesReplyLanguage(draft, replyLanguage)) return draft;
  const response = await client.responses.create({
    model,
    instructions: [
      `Translate the customer support draft to ${chatLanguageName(replyLanguage)}.`,
      "Keep the same meaning, tone, product names, prices, quantities, URLs, and line breaks.",
      "Return only the translated customer-facing reply. Do not add labels, notes, markdown headings, or explanations.",
    ].join("\n"),
    input: draft,
    max_output_tokens: maxOutputTokens,
    store: false,
  });
  return sanitizeChatText(responseTextFromOpenAI(response), 5000) || draft;
}

async function buildChatbotDraftInput({ conversation = {}, messages = [], settings = {}, shipping = {}, boxNow = {}, replyLanguage = "" }) {
  const topics = settings.topics || {};
  const lines = [];
  const customer = conversation.customer || {};
  lines.push(`Customer: ${customer.name || "Unknown"} ${customer.email ? `<${customer.email}>` : ""}`.trim());
  if (customer.uid) lines.push(`Customer UID: ${customer.uid}`);
  if (customer.guestId && !customer.uid) lines.push(`Guest ID: ${customer.guestId}`);

  if (topics.products !== false) {
    const productsMap = await getProductsMap();
    const products = Object.entries(productsMap)
      .sort((a, b) => Number(a[1].sortOrder || 0) - Number(b[1].sortOrder || 0))
      .slice(0, 30)
      .map(([id, product]) => `- ${productSummaryForChatbot(id, product)}`);
    lines.push(`Products:\n${products.length ? products.join("\n") : "No active products loaded."}`);
  }

  if (topics.coupons !== false) {
    const coupons = await activeCouponSummariesForChatbot(20);
    lines.push(`Active coupons:\n${coupons.length ? coupons.map(item => `- ${item}`).join("\n") : "No active coupons loaded."}`);
  }

  if (topics.shipping !== false) {
    lines.push(`Shipping:\n${shippingSummaryForChatbot(shipping, boxNow)}`);
  }

  if (replyLanguage) {
    lines.push(`Required reply language: ${chatLanguageName(replyLanguage)} (${replyLanguage}).`);
  }

  const history = messages.slice(-settings.maxHistoryMessages).map(message => {
    const role = message.sender === "admin" ? "GRUBZ" : "Customer";
    return `${role}: ${message.text || ""}`;
  });
  lines.push(`Recent conversation:\n${history.join("\n")}`);
  return lines.join("\n\n");
}

function chatbotDraftInstructions(settings = {}, options = {}) {
  const translation = settings.translation || {};
  const topics = settings.topics || {};
  const replyLanguage = options.replyLanguage || "";
  return [
    "You are drafting a customer support chat reply for GRUBZ. The reply will be reviewed by a human admin before sending.",
    `Your chatbot name is ${settings.name || DEFAULT_CHATBOT_SETTINGS.name}.`,
    settings.introduceSelf !== false
      ? `When it feels natural, introduce yourself by name as ${settings.name || DEFAULT_CHATBOT_SETTINGS.name}, especially in the first reply of a conversation. Keep the introduction short.`
      : "Do not introduce yourself by name unless the customer asks who they are speaking with.",
    `Scope restriction controlled by console:\n${settings.scopeRestriction || DEFAULT_CHATBOT_SETTINGS.scopeRestriction}`,
    `Behavior rules controlled by console:\n${(settings.behaviorRules || DEFAULT_CHATBOT_SETTINGS.behaviorRules).map(rule => `- ${rule}`).join("\n")}`,
    replyLanguage ? `Required reply language for this draft: ${chatLanguageName(replyLanguage)}. This is mandatory. Do not answer in another language unless the customer's latest message explicitly asks for a different language.` : "",
    topics.translation !== false && translation.enabled !== false
      ? `Translation: ${translation.replyLanguage === "el" ? "reply in Greek" : translation.replyLanguage === "en" ? "reply in English" : "when set to auto, the required reply language is detected from the customer's latest message before drafting"}. If the customer explicitly asks to use a specific language, follow that requested language instead. Greek and English are supported.`
      : "Translation is disabled; reply in the same language as the latest customer message when possible.",
    `Business knowledge controlled by console:\n${settings.businessContext || DEFAULT_CHATBOT_SETTINGS.businessContext}`,
    topics.objections !== false
      ? `Rejection handling controlled by console:\n${settings.rejectionHandling || DEFAULT_CHATBOT_SETTINGS.rejectionHandling}`
      : "",
    `Escalate instead of solving directly when any of these apply:\n${(settings.escalationRules || DEFAULT_CHATBOT_SETTINGS.escalationRules).map(rule => `- ${rule}`).join("\n")}`,
  ].filter(Boolean).join("\n\n");
}

function decodeXml(value = "") {
  return String(value || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function firstXml(block = "", tag = "") {
  const match = block.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, "i"));
  return decodeXml(match?.[1] || "");
}

function firstXmlLink(block = "") {
  const atom = block.match(/<link[^>]+href=["']([^"']+)["'][^>]*>/i);
  if (atom?.[1]) return decodeXml(atom[1]);
  return firstXml(block, "link");
}

function parseFeedItems(xml = "", source = {}) {
  const blocks = [...String(xml || "").matchAll(/<(item|entry)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/gi)]
    .map(match => match[2])
    .slice(0, 40);
  return blocks.map(block => {
    const title = firstXml(block, "title");
    const url = firstXmlLink(block);
    const summary = firstXml(block, "description") || firstXml(block, "summary") || firstXml(block, "content");
    const publishedAt = firstXml(block, "pubDate") || firstXml(block, "updated") || firstXml(block, "published");
    return {
      sourceId: source.id || "",
      sourceLabel: source.label || source.url || "",
      title,
      url,
      summary,
      publishedAt,
    };
  }).filter(item => item.title && item.url);
}

const COLLABORATION_STATUSES = new Set(["lead", "contacted", "negotiating", "trial_sent", "active", "paused", "ended"]);
const COLLABORATION_TYPES = new Set(["free_product", "discount_code", "paid_post", "ambassador", "testimonial", "case_study", "other"]);
const COLLABORATION_CATEGORIES = new Set(["farm", "homestead", "reptile_keeper", "chicken_owner", "facebook_group_admin", "pet_shop", "breeder", "aquarium", "creator", "other"]);

function collaborationLines(value = "", max = 30) {
  return String(value || "").split(/\r?\n/).map(item => item.trim()).filter(Boolean).slice(0, max);
}

function sanitizeSocialLinks(input = {}) {
  const links = input && typeof input === "object" ? input : {};
  return {
    instagram: String(links.instagram || "").trim().slice(0, 300),
    facebook: String(links.facebook || "").trim().slice(0, 300),
    tiktok: String(links.tiktok || "").trim().slice(0, 300),
    youtube: String(links.youtube || "").trim().slice(0, 300),
    website: String(links.website || "").trim().slice(0, 300),
  };
}

function sanitizeCollaborationInput(input = {}, existing = {}) {
  const merged = { ...(existing || {}), ...(input || {}) };
  const status = COLLABORATION_STATUSES.has(String(merged.status || "")) ? String(merged.status) : "lead";
  const type = COLLABORATION_TYPES.has(String(merged.type || "")) ? String(merged.type) : "discount_code";
  const category = COLLABORATION_CATEGORIES.has(String(merged.category || "")) ? String(merged.category) : "creator";
  const score = Math.min(100, Math.max(0, Math.round(Number(merged.score || 0))));
  return {
    name: String(merged.name || "").trim().slice(0, 180),
    contactName: String(merged.contactName || "").trim().slice(0, 180),
    email: normalizedEmail(merged.email || ""),
    phone: String(merged.phone || "").trim().slice(0, 80),
    customerKey: String(merged.customerKey || "").trim().slice(0, 180),
    orderId: String(merged.orderId || "").trim().slice(0, 180),
    facebookGroupId: String(merged.facebookGroupId || "").trim().slice(0, 180),
    category,
    status,
    type,
    score,
    referralCode: normalizeReferralCode(merged.referralCode || merged.referral || ""),
    socialLinks: sanitizeSocialLinks(merged.socialLinks || {}),
    audienceNotes: String(merged.audienceNotes || "").trim().slice(0, 3000),
    offer: {
      products: String(merged.offer?.products || merged.offerProducts || "").trim().slice(0, 1000),
      quantity: String(merged.offer?.quantity || merged.offerQuantity || "").trim().slice(0, 200),
      shippingCovered: merged.offer?.shippingCovered === true || merged.shippingCovered === true,
      commission: String(merged.offer?.commission || merged.offerCommission || "").trim().slice(0, 200),
      couponCode: String(merged.offer?.couponCode || merged.couponCode || "").trim().toUpperCase().slice(0, 80),
      details: String(merged.offer?.details || merged.offerDetails || "").trim().slice(0, 3000),
    },
    commitments: collaborationLines(Array.isArray(merged.commitments) ? merged.commitments.join("\n") : merged.commitments, 30),
    contentLinks: collaborationLines(Array.isArray(merged.contentLinks) ? merged.contentLinks.join("\n") : merged.contentLinks, 50),
    notes: String(merged.notes || "").trim().slice(0, 5000),
    nextFollowUp: String(merged.nextFollowUp || "").trim().slice(0, 40),
    pilot: sanitizePilot(merged.pilot || {}, existing.pilot || {}),
    startedAt: merged.startedAt || existing.startedAt || now(),
  };
}

function publicCollaboration(id, data = {}) {
  return {
    id,
    name: data.name || "",
    contactName: data.contactName || "",
    email: data.email || "",
    phone: data.phone || "",
    customerKey: data.customerKey || "",
    orderId: data.orderId || "",
    facebookGroupId: data.facebookGroupId || "",
    category: data.category || "creator",
    status: data.status || "lead",
    type: data.type || "discount_code",
    score: Number(data.score || 0),
    referralCode: normalizeReferralCode(data.referralCode || data.referral || ""),
    socialLinks: sanitizeSocialLinks(data.socialLinks || {}),
    audienceNotes: data.audienceNotes || "",
    offer: data.offer || {},
    commitments: Array.isArray(data.commitments) ? data.commitments : [],
    contentLinks: Array.isArray(data.contentLinks) ? data.contentLinks : [],
    notes: data.notes || "",
    nextFollowUp: data.nextFollowUp || "",
    pilot: sanitizePilot(data.pilot || {}),
    startedAt: data.startedAt || null,
    createdAt: data.createdAt || null,
    updatedAt: data.updatedAt || null,
    updatedBy: data.updatedBy || "",
    metrics: data.metrics || null,
  };
}

function couponCodeForOrder(order = {}) {
  return normalizeCouponCode(
    order.couponCode ||
    order.coupon ||
    order.metadata?.couponCode ||
    order.metadata?.coupon ||
    order.paymentIntent?.metadata?.couponCode ||
    ""
  );
}

function referralCodeForOrder(order = {}) {
  return normalizeReferralCode(
    order.referralCode ||
    order.referral ||
    order.metadata?.referralCode ||
    order.paymentIntent?.metadata?.referralCode ||
    ""
  );
}

function collaborationOrderKey(order = {}, index = 0) {
  return String(order.id || order.orderNumber || order.stripeSessionId || order.stripePaymentIntentId || `order_${index}`);
}

function collaborationMetricsForAttribution({ couponCode = "", referralCode = "" } = {}, orders = []) {
  const coupon = normalizeCouponCode(couponCode || "");
  const referral = normalizeReferralCode(referralCode || "");
  const matchedById = new Map();
  if (coupon) {
    for (let index = 0; index < orders.length; index += 1) {
      const order = orders[index];
      if (couponCodeForOrder(order) === coupon) matchedById.set(collaborationOrderKey(order, index), order);
    }
  }
  if (referral) {
    for (let index = 0; index < orders.length; index += 1) {
      const order = orders[index];
      if (referralCodeForOrder(order) === referral) matchedById.set(collaborationOrderKey(order, index), order);
    }
  }
  const matchedOrders = Array.from(matchedById.values());
  const matchedCustomerKeys = new Set(matchedOrders.map(customerKeyForOrder).filter(Boolean));
  const earliestOrderByCustomer = new Map();
  for (const order of orders) {
    const customerKey = customerKeyForOrder(order);
    if (!customerKey || !matchedCustomerKeys.has(customerKey)) continue;
    const createdMs = millisFromTimestamp(order.createdAt);
    const current = earliestOrderByCustomer.get(customerKey);
    if (!current || createdMs < current.createdMs) earliestOrderByCustomer.set(customerKey, { createdMs, order });
  }
  const matchedOrderKeys = new Set(matchedOrders.map((order, index) => collaborationOrderKey(order, index)));
  const newCustomerCount = [...earliestOrderByCustomer.values()].filter(item => (
    matchedOrderKeys.has(collaborationOrderKey(item.order))
  )).length;
  const currency = matchedOrders.find(order => order.currency)?.currency || "eur";
  const totals = matchedOrders.reduce((acc, order) => {
    const pricing = orderPricing(order);
    acc.revenueCents += productSalesBeforeDiscountCents(pricing);
    acc.discountCents += Number(order.amountDiscount || pricing.discount || 0);
    acc.subtotalCents += Number(pricing.subtotal || order.amountSubtotal || 0);
    const createdMs = millisFromTimestamp(order.createdAt);
    if (createdMs > acc.lastOrderAtMs) {
      acc.lastOrderAtMs = createdMs;
      acc.lastOrderAt = order.createdAt || null;
    }
    return acc;
  }, { revenueCents: 0, discountCents: 0, subtotalCents: 0, lastOrderAtMs: 0, lastOrderAt: null });
  const couponOrders = coupon ? matchedOrders.filter(order => couponCodeForOrder(order) === coupon).length : 0;
  const referralOrders = referral ? matchedOrders.filter(order => referralCodeForOrder(order) === referral).length : 0;
  return {
    couponCode: coupon,
    referralCode: referral,
    orderCount: matchedOrders.length,
    couponOrderCount: couponOrders,
    referralOrderCount: referralOrders,
    customerCount: matchedCustomerKeys.size,
    newCustomerCount,
    revenueCents: totals.revenueCents,
    discountCents: totals.discountCents,
    subtotalCents: totals.subtotalCents,
    currency,
    lastOrderAt: totals.lastOrderAt,
    recentOrders: matchedOrders.slice(0, 8).map(order => ({
      ...publicOrderSummary(order),
      couponCode: couponCodeForOrder(order),
      referralCode: referralCodeForOrder(order),
      attributionSource: referral && referralCodeForOrder(order) === referral ? "referral" : "coupon",
      productSalesCents: productSalesBeforeDiscountCents(orderPricing(order)),
      discountCents: Number(order.amountDiscount || orderPricing(order).discount || 0),
      customerEmail: order.customer?.email || "",
      customerName: order.customer?.name || "",
    })),
  };
}

function collaborationMetrics(collaboration = {}, orders = []) {
  return pilotMetrics(collaborationMetricsForAttribution({
    couponCode: collaboration.offer?.couponCode || "",
    referralCode: collaboration.referralCode || "",
  }, orders), collaboration.pilot || {});
}

function collaborationMetricsForCode(couponCode = "", orders = []) {
  return collaborationMetricsForAttribution({ couponCode }, orders);
}

async function collaborationMetricsMap(collaborations = []) {
  const keys = collaborations
    .map(item => {
      const coupon = normalizeCouponCode(item.offer?.couponCode || "");
      const referral = normalizeReferralCode(item.referralCode || "");
      return coupon || referral ? `${coupon}::${referral}` : "";
    })
    .filter(Boolean);
  if (!keys.length) return new Map();
  const snap = await db.collection("orders").orderBy("createdAt", "desc").limit(1000).get();
  const orders = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  const metrics = new Map();
  for (const key of keys) {
    const [couponCode, referralCode] = key.split("::");
    const collaboration = collaborations.find(item => (
      normalizeCouponCode(item.offer?.couponCode || "") === couponCode &&
      normalizeReferralCode(item.referralCode || "") === referralCode
    ));
    metrics.set(key, collaborationMetrics(collaboration || {}, orders));
  }
  return metrics;
}

function collaborationPrompt(collaboration = {}) {
  const social = collaboration.socialLinks || {};
  return [
    `Collaboration: ${collaboration.name || "Unnamed lead"}`,
    collaboration.contactName ? `Contact: ${collaboration.contactName}` : "",
    collaboration.category ? `Category: ${collaboration.category}` : "",
    collaboration.type ? `Collaboration type: ${collaboration.type}` : "",
    collaboration.status ? `Status: ${collaboration.status}` : "",
    collaboration.score ? `Lead score: ${collaboration.score}/100` : "",
    collaboration.email ? `Email: ${collaboration.email}` : "",
    social.instagram ? `Instagram: ${social.instagram}` : "",
    social.facebook ? `Facebook: ${social.facebook}` : "",
    social.tiktok ? `TikTok: ${social.tiktok}` : "",
    social.youtube ? `YouTube: ${social.youtube}` : "",
    collaboration.audienceNotes ? `Audience notes: ${collaboration.audienceNotes}` : "",
    collaboration.offer?.products ? `Products offered: ${collaboration.offer.products}` : "",
    collaboration.offer?.quantity ? `Quantity: ${collaboration.offer.quantity}` : "",
    collaboration.offer?.couponCode ? `Coupon code: ${collaboration.offer.couponCode}` : "",
    collaboration.referralCode ? `Referral code: ${collaboration.referralCode}` : "",
    collaboration.referralCode ? `Referral link: https://grubz.gr/?ref=${encodeURIComponent(collaboration.referralCode)}#products` : "",
    collaboration.offer?.commission ? `Commission: ${collaboration.offer.commission}` : "",
    collaboration.offer?.shippingCovered ? "Shipping covered: yes" : "Shipping covered: no",
    collaboration.offer?.details ? `Offer details: ${collaboration.offer.details}` : "",
    collaboration.commitments?.length ? `Content commitments:\n${collaboration.commitments.map(item => `- ${item}`).join("\n")}` : "",
    collaboration.notes ? `Internal notes: ${collaboration.notes}` : "",
  ].filter(Boolean).join("\n");
}

async function generateCollaborationOutreach({ client, model, collaboration = {}, language = "auto", channel = "dm" }) {
  const targetLanguage = language === "el" ? "Greek" : language === "en" ? "English" : "the most natural language for the lead";
  const response = await client.responses.create({
    model,
    instructions: [
      "Draft a concise GRUBZ collaboration outreach message for a human admin to review before sending.",
      `Write in ${targetLanguage}.`,
      `Channel: ${channel}.`,
      "The message should be warm, specific, practical, and not pushy.",
      "Make the collaboration offer clear, including product, content expectation, coupon or commission when provided.",
      "Do not invent audience metrics, follower counts, order history, payments, or commitments that are not in the context.",
      "Return only the message text.",
    ].join("\n"),
    input: collaborationPrompt(collaboration),
    max_output_tokens: 700,
    store: false,
  });
  return sanitizeChatText(responseTextFromOpenAI(response), 5000);
}

function socialOpportunityId(url = "") {
  return createHash("sha256").update(String(url || "")).digest("hex").slice(0, 40);
}

function scoreSocialItem(item = {}, settings = {}) {
  const text = `${item.title || ""} ${item.summary || ""}`.toLowerCase();
  const matchedKeywords = [];
  for (const keyword of settings.keywords || []) {
    const key = String(keyword || "").toLowerCase();
    if (key && text.includes(key)) matchedKeywords.push(keyword);
  }
  const negativeMatches = [];
  for (const keyword of settings.negativeKeywords || []) {
    const key = String(keyword || "").toLowerCase();
    if (key && text.includes(key)) negativeMatches.push(keyword);
  }
  let score = matchedKeywords.length * 2 - negativeMatches.length * 4;
  if (/\b(question|help|advice|recommend|protein|treat|feed|food|diet)\b/i.test(text)) score += 2;
  if (/\b(bsf|bsfl|black soldier fly|larvae|insect protein)\b/i.test(text)) score += 3;
  if (/\b(reptile|bearded dragon|gecko|chicken|hen|fish|aquarium|pond)\b/i.test(text)) score += 2;
  return { score: Math.max(0, score), matchedKeywords, negativeMatches };
}

function socialAudience(item = {}) {
  const text = `${item.title || ""} ${item.summary || ""}`.toLowerCase();
  if (/\b(chicken|hen|backyard)\b/.test(text)) return "chicken keepers";
  if (/\b(fish|aquarium|pond)\b/.test(text)) return "fish keepers";
  if (/\b(gecko|bearded dragon|reptile|lizard)\b/.test(text)) return "reptile keepers";
  return "pet owners";
}

function draftSocialComment(item = {}, settings = {}, score = {}) {
  const audience = socialAudience(item);
  const matched = (score.matchedKeywords || []).slice(0, 3).join(", ");
  return [
    `Useful thread for ${audience}. One angle worth considering is dried black soldier fly larvae: they are a high-protein snack and can be a handy alternative to the usual dried insects when used as part of a balanced diet.`,
    `Full disclosure: I am with GRUBZ, we pack dried BSFL snacks in Greece. This looked relevant because of ${matched || "the feeding topic"}.`,
    `Product info: ${settings.productLink || DEFAULT_SOCIAL_AGENT_SETTINGS.productLink}`,
  ].join("\n\n");
}

function publicSocialOpportunity(id, data = {}) {
  return {
    id,
    sourceId: data.sourceId || "",
    sourceLabel: data.sourceLabel || "",
    title: data.title || "",
    url: data.url || "",
    summary: data.summary || "",
    publishedAt: data.publishedAt || "",
    score: Number(data.score || 0),
    matchedKeywords: Array.isArray(data.matchedKeywords) ? data.matchedKeywords : [],
    status: data.status || "new",
    draftComment: data.draftComment || "",
    notes: data.notes || "",
    createdAt: data.createdAt || null,
    updatedAt: data.updatedAt || null,
    scannedAt: data.scannedAt || null,
  };
}

function sanitizeChatText(value = "", max = 3000) {
  return String(value || "").trim().replace(/\s+\n/g, "\n").slice(0, max);
}

function publicChatConversation(id, data = {}) {
  const customer = data.customer && typeof data.customer === "object" ? data.customer : {};
  return {
    id,
    status: data.status || "open",
    customer: {
      name: customer.name || "",
      email: customer.email || data.email || "",
      uid: customer.uid || data.uid || "",
      guestId: customer.guestId || data.guestId || "",
    },
    lastMessageText: data.lastMessageText || "",
    lastMessageAt: data.lastMessageAt || null,
    unreadAdmin: Number(data.unreadAdmin || 0),
    unreadCustomer: Number(data.unreadCustomer || 0),
    createdAt: data.createdAt || null,
    updatedAt: data.updatedAt || null,
  };
}

function chatImageStorageRef(image = {}) {
  if (image.bucket && image.path) return { bucket:image.bucket, path:image.path };
  try {
    const url = new URL(String(image.url || ""));
    const match = url.pathname.match(/^\/v0\/b\/([^/]+)\/o\/(.+)$/);
    if (!match) return null;
    const bucket = decodeURIComponent(match[1]);
    const path = decodeURIComponent(match[2]);
    if (![FIREBASE_STORAGE_BUCKET, "grubz-99b84.appspot.com"].includes(bucket) || !path.startsWith("chat-images/")) return null;
    return { bucket, path };
  } catch {
    return null;
  }
}

function publicChatMessage(id, data = {}) {
	const imageRef = chatImageStorageRef(data.image || {});
  return {
    id,
    conversationId: data.conversationId || "",
    sender: data.sender || "customer",
    senderName: data.senderName || "",
    text: data.text || "",
    image: data.image && typeof data.image === "object" ? {
      url: data.image.url || "",
      contentType: data.image.contentType || "",
      size: Number(data.image.size || 0),
      available: Boolean(imageRef),
    } : null,
    createdAt: data.createdAt || null,
    createdBy: data.createdBy || "",
  };
}

function buildCustomerChatNotification(conversationId, messageId, customer = {}, text = "") {
  const customerLabel = customer.name || customer.email || "Storefront visitor";
  const subject = `[GRUBZ] New storefront message from ${customerLabel}`;
  const consoleUrl = `${GRUBZ_URL}/console/#messages`;
  const plainText = [
    "New storefront chat message",
    "",
    `From: ${customerLabel}`,
    customer.email ? `Email: ${customer.email}` : "",
    "",
    text,
    "",
    `Open Messages: ${consoleUrl}`,
  ].filter(line => line !== "").join("\n");
  const html = `
    <h2>New storefront chat message</h2>
    <p><strong>From:</strong> ${escapeHtml(customerLabel)}${customer.email ? `<br><strong>Email:</strong> ${escapeHtml(customer.email)}` : ""}</p>
    <blockquote style="margin:16px 0;padding:12px 16px;border-left:4px solid #aa2315;background:#fafafa;white-space:pre-wrap;">${escapeHtml(text)}</blockquote>
    <p><a href="${escapeHtml(consoleUrl)}" style="color:#aa2315;font-weight:700;">Open Messages</a></p>
  `;
  return { subject, text: plainText, html, conversationId, messageId };
}

async function sendCustomerChatNotificationOnce(conversationId, messageId, customer = {}, text = "") {
  const notificationRef = db.collection("chatNotifications").doc(`customer_${messageId}`);
  const notificationSnap = await notificationRef.get();
  if (notificationSnap.exists && notificationSnap.data()?.status === "sent") {
    return { skipped: true, reason: "already_sent" };
  }
  await notificationRef.set({
    type: "customer_chat_message",
    conversationId,
    messageId,
    status: "sending",
    createdAt: notificationSnap.exists ? notificationSnap.data()?.createdAt || now() : now(),
    lastAttemptAt: now(),
  }, { merge: true });
  try {
    const to = await systemNotificationRecipientEmail();
    const from = secretValue(ORDER_NOTIFICATION_FROM, defaultNotificationFrom());
    const message = buildCustomerChatNotification(conversationId, messageId, customer, text);
    const result = await sendEmail({ to, from, subject: message.subject, text: message.text, html: message.html });
    await notificationRef.set({
      status: result.skipped ? "skipped" : "sent",
      result,
      updatedAt: now(),
      sentAt: result.skipped ? null : now(),
    }, { merge: true });
    return result;
  } catch (err) {
    await notificationRef.set({ status: "failed", error: err.message || "Chat notification failed", updatedAt: now() }, { merge: true });
    throw err;
  }
}

function marketingSessionId(value = "") {
  return String(value || "").trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 120);
}

function marketingCartItems(items = []) {
  return (Array.isArray(items) ? items : [])
    .slice(0, 30)
    .map(item => ({
      id: String(item.id || item.productId || "").trim().slice(0, 120),
      qty: Math.max(1, Math.min(999, Math.round(Number(item.qty || item.quantity || 1)))),
      name: String(item.name || "").trim().slice(0, 180),
      amount: Math.max(0, Math.round(Number(item.amount || item.unitAmount || 0))),
    }))
    .filter(item => item.id);
}

function marketingDocId(...parts) {
  const key = parts.map(part => String(part || "").trim().toLowerCase()).filter(Boolean).join("|") || randomUUID();
  return createHash("sha256").update(key).digest("hex").slice(0, 40);
}

function publicMarketingRecord(id, data = {}) {
  return {
    id,
    email: data.email || "",
    name: data.name || "",
    phone: data.phone || "",
    source: data.source || "",
    couponCode: data.couponCode || "",
    status: data.status || "",
    cartItems: Array.isArray(data.cartItems) ? data.cartItems : [],
    cartValueCents: Number(data.cartValueCents || 0),
    notes: data.notes || "",
    language: data.language || "",
    createdAt: data.createdAt || null,
    updatedAt: data.updatedAt || null,
    lastCartAt: data.lastCartAt || null,
    contactedAt: data.contactedAt || null,
    recoveredAt: data.recoveredAt || null,
    dismissedAt: data.dismissedAt || null,
  };
}

function chatCustomerFromRequest(body = {}, authUser = null) {
  const customer = body.customer && typeof body.customer === "object" ? body.customer : {};
  return {
    uid: authUser?.uid || "",
    email: authUser?.email || sanitizeChatText(customer.email || body.email || "", 240),
    name: sanitizeChatText(customer.name || body.name || authUser?.name || authUser?.email || "", 180),
    guestId: sanitizeChatText(body.guestId || customer.guestId || "", 160),
  };
}

function mergeChatCustomer(existing = {}, incoming = {}) {
  return {
    uid: incoming.uid || existing.uid || "",
    email: incoming.email || existing.email || "",
    name: incoming.name || existing.name || "",
    guestId: incoming.guestId || existing.guestId || "",
  };
}

function normalizedChatEmail(value = "") {
  const email = normalizedEmail(value);
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : "";
}

function canAccessChatConversation(conversation = {}, customer = {}) {
  if (customer.uid && (conversation.customer?.uid || conversation.uid) === customer.uid) return true;
  if (customer.guestId && (conversation.customer?.guestId || conversation.guestId) === customer.guestId) return true;
  const customerEmail = normalizedChatEmail(customer.email);
  const conversationEmail = normalizedChatEmail(conversation.customerEmailNormalized || conversation.customer?.email || conversation.email);
  if (customerEmail && conversationEmail && customerEmail === conversationEmail) return true;
  return false;
}

async function existingChatConversationForCustomer(customer = {}) {
  const collection = db.collection(CHAT_CONVERSATIONS_COLLECTION);
  if (customer.uid) {
    const uidSnap = await collection.where("customer.uid", "==", customer.uid).limit(20).get();
    if (!uidSnap.empty) return uidSnap.docs.sort((a, b) => millisFromTimestamp(b.data()?.lastMessageAt) - millisFromTimestamp(a.data()?.lastMessageAt))[0];
  }
  const email = normalizedChatEmail(customer.email);
  if (!email) return null;
  const normalizedSnap = await collection.where("customerEmailNormalized", "==", email).limit(20).get();
  if (!normalizedSnap.empty) return normalizedSnap.docs.sort((a, b) => millisFromTimestamp(b.data()?.lastMessageAt) - millisFromTimestamp(a.data()?.lastMessageAt))[0];

  // Older conversations predate customerEmailNormalized. This fallback lets the
  // next message adopt the most recent legacy thread instead of creating another.
  const legacySnap = await collection.limit(500).get();
  const matches = legacySnap.docs.filter(doc => normalizedChatEmail(doc.data()?.customer?.email || doc.data()?.email) === email);
  return matches.sort((a, b) => millisFromTimestamp(b.data()?.lastMessageAt) - millisFromTimestamp(a.data()?.lastMessageAt))[0] || null;
}

function newChatConversationRef(customer = {}) {
  const identity = customer.uid
    ? `uid:${customer.uid}`
    : normalizedChatEmail(customer.email) ? `email:${normalizedChatEmail(customer.email)}` : "";
  if (!identity) return db.collection(CHAT_CONVERSATIONS_COLLECTION).doc();
  const id = `customer-${createHash("sha256").update(identity).digest("hex").slice(0, 32)}`;
  return db.collection(CHAT_CONVERSATIONS_COLLECTION).doc(id);
}

async function chatMessagesForConversation(conversationId, limit = 100, options = {}) {
  const max = Math.min(200, Math.max(1, Number(limit || 100)));
  const ref = db.collection(CHAT_CONVERSATIONS_COLLECTION).doc(conversationId)
    .collection("messages");
  if (options.latest === true) {
    const snap = await ref
      .orderBy("createdAt", "desc")
      .limit(max)
      .get();
    return snap.docs
      .map(doc => publicChatMessage(doc.id, doc.data()))
      .reverse();
  }
  const snap = await ref
    .orderBy("createdAt", "asc")
    .limit(max)
    .get();
  return snap.docs.map(doc => publicChatMessage(doc.id, doc.data()));
}

async function sendChatImage(res, conversationId, messageId) {
  const messageSnap = await db.collection(CHAT_CONVERSATIONS_COLLECTION).doc(conversationId)
    .collection("messages").doc(messageId).get();
  if (!messageSnap.exists) return jsonError(res, 404, "Image not found");
  const image = messageSnap.data()?.image || {};
  const imageRef = chatImageStorageRef(image);
  if (!imageRef) return jsonError(res, 404, "Image not found");
  const bucketNames = [imageRef.bucket, FIREBASE_STORAGE_BUCKET, "grubz-99b84.appspot.com"]
    .filter((bucketName, index, values) => bucketName && values.indexOf(bucketName) === index);
  let lastError = null;
  for (const bucketName of bucketNames) {
    try {
      const [buffer] = await getStorage().bucket(bucketName).file(imageRef.path).download();
      res.set("Content-Type", image.contentType || "application/octet-stream");
      res.set("Cache-Control", "private, max-age=3600");
      res.set("X-Content-Type-Options", "nosniff");
      return res.status(200).send(buffer);
    } catch (err) {
      lastError = err;
      if (Number(err.code || 0) !== 404) throw err;
    }
  }
  logger.warn("Chat image object is missing", { conversationId, messageId, path:imageRef.path, buckets:bucketNames, error:lastError?.message || "Not found" });
  return jsonError(res, 404, "Image is no longer available");
}

async function scanSocialAgent(settings = {}, adminUser = {}) {
  if (settings.enabled === false) throw Object.assign(new Error("Marketing is disabled"), { status: 400 });
  const sources = (settings.sources || []).filter(source => source.enabled !== false);
  const opportunities = [];
  const errors = [];
  for (const source of sources) {
    try {
      const response = await fetch(source.url, {
        headers: {
          "Accept": "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.5",
          "User-Agent": "GRUBZSocialAgent/1.0 (+https://www.grubz.gr)",
        },
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const xml = (await response.text()).slice(0, 1_000_000);
      for (const item of parseFeedItems(xml, source)) {
        const scored = scoreSocialItem(item, settings);
        if (scored.score < settings.minScore) continue;
        const id = socialOpportunityId(item.url);
        opportunities.push({
          id,
          ...item,
          score: scored.score,
          matchedKeywords: scored.matchedKeywords,
          negativeMatches: scored.negativeMatches,
          draftComment: draftSocialComment(item, settings, scored),
          status: "new",
          scannedAt: now(),
          updatedAt: now(),
          updatedBy: adminUser.uid || "",
        });
      }
    } catch (err) {
      errors.push({ sourceId: source.id, label: source.label, error: err.message || "Scan failed" });
    }
  }
  opportunities.sort((a, b) => b.score - a.score);
  const selected = opportunities.slice(0, settings.maxResultsPerScan);
  const batch = db.batch();
  for (const opportunity of selected) {
    const ref = db.collection(SOCIAL_OPPORTUNITIES_COLLECTION).doc(opportunity.id);
    const snap = await ref.get();
    batch.set(ref, {
      ...opportunity,
      createdAt: snap.exists ? snap.data()?.createdAt || now() : now(),
      status: snap.exists ? snap.data()?.status || opportunity.status : opportunity.status,
      notes: snap.exists ? snap.data()?.notes || "" : "",
    }, { merge: true });
  }
  if (selected.length) await batch.commit();
  return { opportunities: selected.map(item => publicSocialOpportunity(item.id, item)), errors };
}

async function importManualSocialItems(items = [], settings = {}, adminUser = {}) {
  const prepared = (Array.isArray(items) ? items : [])
    .map((item = {}, index) => {
      const title = String(item.title || `Facebook group post ${index + 1}`).trim().slice(0, 240);
      const summary = String(item.summary || item.text || "").trim().slice(0, 5000);
      const url = String(item.url || "").trim();
      if (!summary && !url) return null;
      const sourceLabel = String(item.sourceLabel || "Facebook group manual intake").trim().slice(0, 120);
      const base = {
        sourceId: "facebook-manual",
        sourceLabel,
        title,
        url: url || `manual:facebook:${createHash("sha256").update(`${title}:${summary}`).digest("hex").slice(0, 24)}`,
        summary,
        publishedAt: String(item.publishedAt || "").trim().slice(0, 120),
      };
      const scored = scoreSocialItem(base, settings);
      return {
        id: socialOpportunityId(`${base.url}:${base.title}:${base.summary}`),
        ...base,
        score: scored.score,
        matchedKeywords: scored.matchedKeywords,
        negativeMatches: scored.negativeMatches,
        draftComment: draftSocialComment(base, settings, scored),
        status: "new",
        scannedAt: now(),
        updatedAt: now(),
        updatedBy: adminUser.uid || "",
      };
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score)
    .slice(0, settings.maxResultsPerScan || 25);
  const batch = db.batch();
  for (const opportunity of prepared) {
    const ref = db.collection(SOCIAL_OPPORTUNITIES_COLLECTION).doc(opportunity.id);
    const snap = await ref.get();
    batch.set(ref, {
      ...opportunity,
      createdAt: snap.exists ? snap.data()?.createdAt || now() : now(),
      status: snap.exists ? snap.data()?.status || opportunity.status : opportunity.status,
      notes: snap.exists ? snap.data()?.notes || "" : "",
    }, { merge: true });
  }
  if (prepared.length) await batch.commit();
  return prepared.map(item => publicSocialOpportunity(item.id, item));
}

function socialWebhookItems(body = {}) {
  const rawItems = Array.isArray(body.items)
    ? body.items
    : Array.isArray(body.posts)
      ? body.posts
      : Array.isArray(body.comments)
        ? body.comments
        : [body];
  return rawItems.map((item = {}, index) => ({
    title: item.title || item.postTitle || item.groupName || `Social post ${index + 1}`,
    summary: item.summary || item.text || item.body || item.content || item.comment || item.message || "",
    url: item.url || item.link || item.permalink || item.postUrl || "",
    sourceLabel: item.sourceLabel || item.source || item.groupName || "Social webhook",
    publishedAt: item.publishedAt || item.createdAt || item.date || "",
  })).filter(item => item.summary || item.url);
}

function couponEligibleSubtotalCents(coupon, orderItems) {
  const allowed = new Set(Array.isArray(coupon.allowedProductIds) ? coupon.allowedProductIds : []);
  return (Array.isArray(orderItems) ? orderItems : []).reduce((sum, item = {}) => {
    if (allowed.size && !allowed.has(item.id)) return sum;
    return sum + Math.max(0, Number(item.totalAmount || 0));
  }, 0);
}

async function customerCouponUsage(couponCode, uid = "", email = "") {
  if (!uid && !email) return 0;
  let query = db.collection("couponRedemptions").where("couponCode", "==", couponCode).limit(1000);
  const snap = await query.get();
  let count = 0;
  snap.forEach(doc => {
    const data = doc.data() || {};
    if ((uid && data.uid === uid) || (email && String(data.customerEmail || "").toLowerCase() === String(email).toLowerCase())) {
      count += 1;
    }
  });
  return count;
}

async function evaluateCoupon({ code, items, productsMap, uid = "", email = "", nowMs = Date.now(), stripeMode = "" }) {
  const normalized = normalizeCouponCode(code);
  if (!normalized) throw new Error("Missing coupon code");
  const snap = await db.collection(COUPONS_COLLECTION).doc(couponDocId(normalized)).get();
  if (!snap.exists) throw new Error("Invalid coupon");
  const coupon = { id: snap.id, ...snap.data() };
  if (coupon.active === false) throw new Error("Invalid coupon");
  const startsAt = couponDateMillis(coupon.startsAt);
  const endsAt = couponDateMillis(coupon.endsAt);
  if (startsAt && nowMs < startsAt) throw new Error("Conditions not met");
  if (endsAt && nowMs > endsAt) throw new Error("Conditions not met");
  if (coupon.maxRedemptions && Number(coupon.redemptionCount || 0) >= Number(coupon.maxRedemptions)) {
    throw new Error("Conditions not met");
  }
  const assignedEmail = normalizedEmail(coupon.assignedEmail || "");
  if (assignedEmail && assignedEmail !== normalizedEmail(email || "")) {
    throw new Error("This coupon belongs to a different customer");
  }
  const effectiveStripeMode = sanitizeStripeMode(stripeMode || (await getStripeSettings()).mode || "test");
  const orderItems = orderItemsFromCart(items, productsMap, effectiveStripeMode);
  const eligibleSubtotal = couponEligibleSubtotalCents(coupon, orderItems);
  if (eligibleSubtotal <= 0) throw new Error("Conditions not met");
  if (coupon.minimumSubtotalCents && eligibleSubtotal < Number(coupon.minimumSubtotalCents)) {
    throw new Error("Conditions not met");
  }
  if (coupon.maxRedemptionsPerCustomer) {
    const usage = await customerCouponUsage(coupon.code, uid, email);
    if (usage >= Number(coupon.maxRedemptionsPerCustomer)) throw new Error("Conditions not met");
  }
  let discountCents = 0;
  if (coupon.type === "percent") {
    discountCents = Math.round((eligibleSubtotal * Number(coupon.percentOff || 0)) / 100);
  } else {
    discountCents = Number(coupon.amountOffCents || 0);
  }
  discountCents = Math.max(0, Math.min(Math.round(discountCents), eligibleSubtotal));
  return { coupon, orderItems, eligibleSubtotal, discountCents };
}

async function calculateCouponDiscountCents(couponCode, items, productsMap, context = {}) {
  if (!couponCode) return { discountCents: 0, coupon: null };
  const result = await evaluateCoupon({
    code: couponCode,
    items,
    productsMap,
    uid: context.uid || "",
    email: context.email || "",
    stripeMode: context.stripeMode || "",
  });
  return { discountCents: result.discountCents, coupon: result.coupon };
}

function stripeCouponSyncSignature(coupon, mode, appliesToProducts = []) {
  const payload = JSON.stringify({
    mode,
    type: coupon.type || "percent",
    percentOff: Number(coupon.percentOff || 0),
    amountOffCents: Number(coupon.amountOffCents || 0),
    currency: coupon.currency || "eur",
    appliesToProducts: [...appliesToProducts].sort(),
  });
  return createHash("sha256").update(payload).digest("hex");
}

async function ensureStripePromotionCodeForCoupon(coupon, mode, orderItems = [], stripeConfigOverride = null) {
  const stripeConfig = stripeConfigOverride || await activeStripeConfig();
  if (stripeConfig.mode !== mode) throw new Error("Stripe mode changed while applying coupon");
  const docId = coupon.id || couponDocId(coupon.code);
  const allowed = new Set(Array.isArray(coupon.allowedProductIds) ? coupon.allowedProductIds : []);
  const appliesToProducts = [...new Set((Array.isArray(orderItems) ? orderItems : [])
    .filter(item => !allowed.size || allowed.has(item.id))
    .map(item => String(item.stripeProductId || "").trim())
    .filter(Boolean))];
  const signature = stripeCouponSyncSignature(coupon, mode, appliesToProducts);
  const rememberPromotion = async (promo) => {
    await db.collection(COUPONS_COLLECTION).doc(docId).set({
      stripePromotionCodes: {
        [mode]: {
          couponId: promo.coupon?.id || promo.coupon || "",
          promotionCodeId: promo.id,
          signature,
          syncedAt: now(),
        },
      },
      updatedAt: now(),
    }, { merge: true });
    return promo.id;
  };
  const existing = coupon.stripePromotionCodes?.[mode];
  if (existing?.promotionCodeId && existing.signature === signature) {
    try {
      const promo = await stripeConfig.stripe.promotionCodes.retrieve(existing.promotionCodeId);
      if (promo && promo.active !== false) return promo.id;
    } catch {
      // Recreate below.
    }
  }
  const existingPromos = await stripeConfig.stripe.promotionCodes.list({
    code: coupon.code,
    active: true,
    limit: 10,
  });
  const reusablePromo = existingPromos.data.find(promo => (
    promo.metadata?.grubzCouponCode === coupon.code && promo.metadata?.grubzCouponSignature === signature
  ));
  if (reusablePromo) return rememberPromotion(reusablePromo);
  const couponParams = coupon.type === "percent"
    ? { percent_off: Number(coupon.percentOff || 0), duration: "once" }
    : { amount_off: Number(coupon.amountOffCents || 0), currency: coupon.currency || "eur", duration: "once" };
  if (appliesToProducts.length) {
    couponParams.applies_to = { products: appliesToProducts };
  }
  const stripeCoupon = await stripeConfig.stripe.coupons.create({
    ...couponParams,
    name: `GRUBZ ${coupon.code}`,
    metadata: { grubzCouponCode: coupon.code, grubzCouponId: docId, grubzCouponSignature: signature },
  });
  const promoCode = existingPromos.data.some(item => String(item.code || "").toUpperCase() === coupon.code)
    ? `${coupon.code}-${Date.now().toString(36).toUpperCase()}`
    : coupon.code;
  try {
    const promo = await stripeConfig.stripe.promotionCodes.create({
      coupon: stripeCoupon.id,
      code: promoCode,
      active: coupon.active !== false,
      ...(Number(coupon.maxRedemptions || 0) > 0 ? { max_redemptions: Number(coupon.maxRedemptions) } : {}),
      metadata: { grubzCouponCode: coupon.code, grubzCouponId: docId, grubzCouponSignature: signature },
    });
    return rememberPromotion(promo);
  } catch (err) {
    const promos = await stripeConfig.stripe.promotionCodes.list({ code: coupon.code, active: true, limit: 10 });
    const promo = promos.data.find(item => (
      item.metadata?.grubzCouponCode === coupon.code && item.metadata?.grubzCouponSignature === signature
    ));
    if (promo) return rememberPromotion(promo);
    throw err;
  }
}

async function recordCouponRedemption({ coupon, order, discountCents }) {
  if (!coupon?.code || !order?.id || !discountCents) return;
  const redemptionId = `${couponDocId(coupon.code)}_${order.id}`;
  const redemptionRef = db.collection("couponRedemptions").doc(redemptionId);
  const existing = await redemptionRef.get();
  if (existing.exists) return;
  await redemptionRef.set({
    couponCode: coupon.code,
    couponId: coupon.id || couponDocId(coupon.code),
    orderId: order.id,
    orderNumber: publicOrderId(order),
    uid: order.uid || "",
    customerEmail: order.customer?.email || "",
    discountCents,
    currency: order.currency || coupon.currency || "eur",
    createdAt: now(),
  }, { merge: true });
  await db.collection(COUPONS_COLLECTION).doc(coupon.id || couponDocId(coupon.code)).set({
    redemptionCount: FieldValue.increment(1),
    updatedAt: now(),
  }, { merge: true });
}

function normalizeOrderAttribution(input = {}) {
  const source = analyticsSafeString(input.source || "Direct / unknown", 120) || "Direct / unknown";
  return {
    source,
    medium: analyticsSafeString(input.medium || "", 120),
    campaign: analyticsSafeString(input.campaign || "", 180),
    content: analyticsSafeString(input.content || "", 180),
    term: analyticsSafeString(input.term || "", 180),
    clickId: analyticsSafeString(input.clickId || "", 300),
    landingPage: analyticsSafeString(input.landingPage || "", 500),
    referrer: analyticsSafeString(input.referrer || "", 500),
    sessionId: analyticsSafeString(input.sessionId || "", 160),
  };
}

function orderAttributionFromMetadata(metadata = {}) {
  return normalizeOrderAttribution({
    source: metadata.attributionSource,
    medium: metadata.attributionMedium,
    campaign: metadata.attributionCampaign,
    content: metadata.attributionContent,
    term: metadata.attributionTerm,
    clickId: metadata.attributionClickId,
    landingPage: metadata.attributionLandingPage,
    referrer: metadata.attributionReferrer,
    sessionId: metadata.attributionSessionId,
  });
}

async function createCashOnDeliveryOrder({ uid, email, items, shipping, couponCode, referralCode = "", attribution = {}, productsMap, stripeMode = "", language = "en", boxNowConfig = null }) {
  const effectiveStripeMode = sanitizeStripeMode(stripeMode || (await getStripeSettings()).mode || "test");
  const orderLanguage = String(language || "en").trim().toLowerCase() === "el" ? "el" : "en";
  const orderReferralCode = normalizeReferralCode(referralCode || shipping?.referralCode || "");
  const orderItems = orderItemsFromCart(items, productsMap, effectiveStripeMode);
  const amountSubtotal = orderItemsSubtotal({ items: orderItems });
  const boxNowFee = await calculateBoxNowFee(items, shipping, productsMap, boxNowConfig);
  const amountShipping = Number(boxNowFee.amount || 0);
  const couponResult = await calculateCouponDiscountCents(couponCode, items, productsMap, {
    uid,
    email,
    stripeMode: effectiveStripeMode,
  });
  const discountAmount = couponResult.discountCents;
  const amountTotal = Math.max(0, amountSubtotal + amountShipping - discountAmount);
  const boxNow = shipping?.boxNow || {};
  const orderNumber = generateOrderNumber();
  const id = `cod_${orderNumber.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`;
  const order = {
    id,
    orderNumber,
    uid: uid || "guest",
    stripeMode: effectiveStripeMode,
    stripeSessionId: "",
    stripePaymentIntentId: "",
    paymentMethod: "cash_on_delivery",
    status: "pending_payment",
    fulfillmentStatus: "new",
    language: orderLanguage,
    paymentStatus: "cash_on_delivery_pending",
    amountTotal,
    amountSubtotal,
    amountShipping,
    amountDiscount: discountAmount,
    amountDue: amountTotal,
    currency: "eur",
    items: orderItems,
    customer: {
      email: email || "",
      name: shipping?.name || "",
      phone: shipping?.phone || "",
    },
    shipping: {
      deliveryMethod: shipping?.deliveryMethod || "boxnow",
      name: shipping?.name || "",
      phone: shipping?.phone || "",
      line1: String(shipping?.line1 || shipping?.addressLine1 || "").trim(),
      addressLine1: String(shipping?.addressLine1 || shipping?.line1 || "").trim(),
      line2: String(shipping?.line2 || shipping?.addressLine2 || "").trim(),
      addressLine2: String(shipping?.addressLine2 || shipping?.line2 || "").trim(),
      city: String(shipping?.city || "").trim(),
      region: String(shipping?.region || "").trim(),
      postal: String(shipping?.postal || shipping?.postalCode || "").trim(),
      postalCode: String(shipping?.postalCode || shipping?.postal || "").trim(),
      country: String(shipping?.country || "Greece").trim() || "Greece",
      cashOnDelivery: true,
      boxNow: {
        id: boxNow.id || "",
        name: boxNow.name || "",
        postalCode: boxNow.postalCode || "",
        addressLine1: boxNow.addressLine1 || "",
        addressLine2: boxNow.addressLine2 || "",
        lat: boxNow.lat || "",
        lng: boxNow.lng || "",
      },
      trackingNumber: "",
      trackingUrl: "",
    },
    boxnowFee: {
      amount: amountShipping,
      stripeAmount: 0,
      currency: boxNowFee.currency || "eur",
      source: boxNowFee.source || "",
      weightGrams: Number(boxNowFee.weightGrams || 0),
      parcelSize: boxNowFee.parcel?.code || "",
      parcelLabel: boxNowFee.parcel?.label || "",
      parcelCount: Number(boxNowFee.parcel?.count || 0),
      requiredHeightCm: Number(boxNowFee.parcel?.requiredHeightCm || 0),
      environment: boxNowFee.environment || "",
      apiBaseUrl: boxNowFee.apiBaseUrl || "",
    },
    couponCode: couponResult.coupon?.code || "",
    couponId: couponResult.coupon?.id || "",
    referralCode: orderReferralCode,
    attribution: normalizeOrderAttribution(attribution),
    metadata: {
      orderNumber,
      uid: uid || "guest",
      paymentMethod: "cash_on_delivery",
      cashOnDelivery: "true",
      couponCode: couponResult.coupon?.code || "",
      referralCode: orderReferralCode,
      language: orderLanguage,
    },
    createdAt: now(),
    updatedAt: now(),
  };

  await db.collection("orders").doc(id).set(order, { merge: true });
  await transitionOrderInventory(id, "reserved", "cash_on_delivery_order");
  await recordCouponRedemption({ coupon: couponResult.coupon, order, discountCents: discountAmount });
  return order;
}

async function createCourierQuoteOrder({ uid, email, items, shipping, couponCode, referralCode = "", attribution = {}, productsMap, language = "en" }) {
  const addressLine1 = String(shipping?.line1 || shipping?.addressLine1 || "").trim();
  const city = String(shipping?.city || "").trim();
  if (!addressLine1 || !city) throw new Error("Street address and city are required for courier delivery");

  const stripeMode = sanitizeStripeMode((await getStripeSettings()).mode || "test");
  const orderItems = orderItemsFromCart(items, productsMap, stripeMode);
  const amountSubtotal = orderItemsSubtotal({ items: orderItems });
  const couponResult = await calculateCouponDiscountCents(couponCode, items, productsMap, {
    uid,
    email,
    stripeMode,
  });
  const amountDiscount = couponResult.discountCents;
  const productsTotal = Math.max(0, amountSubtotal - amountDiscount);
  const orderNumber = generateOrderNumber();
  const id = `courier_quote_${orderNumber.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`;
  const orderLanguage = String(language || "en").trim().toLowerCase() === "el" ? "el" : "en";
  const orderReferralCode = normalizeReferralCode(referralCode || "");
  const order = {
    id,
    orderNumber,
    uid,
    source: "storefront_courier_quote",
    stripeMode,
    stripeSessionId: "",
    stripePaymentIntentId: "",
    paymentMethod: "payment_link_after_shipping_quote",
    status: "awaiting_shipping_quote",
    fulfillmentStatus: "new",
    language: orderLanguage,
    paymentStatus: "awaiting_shipping_quote",
    amountSubtotal,
    amountShipping: 0,
    amountDiscount,
    amountTotal: productsTotal,
    amountDue: productsTotal,
    shippingQuotePending: true,
    currency: "eur",
    items: orderItems,
    customer: {
      email: email || "",
      name: String(shipping?.name || "").trim(),
      phone: String(shipping?.phone || "").trim(),
    },
    shipping: {
      deliveryMethod: "courier_quote",
      name: String(shipping?.name || "").trim(),
      phone: String(shipping?.phone || "").trim(),
      line1: addressLine1,
      addressLine1,
      line2: String(shipping?.line2 || shipping?.addressLine2 || "").trim(),
      addressLine2: String(shipping?.line2 || shipping?.addressLine2 || "").trim(),
      city,
      region: String(shipping?.region || "").trim(),
      postal: String(shipping?.postal || shipping?.postalCode || "").trim(),
      postalCode: String(shipping?.postal || shipping?.postalCode || "").trim(),
      country: String(shipping?.country || "Greece").trim() || "Greece",
      cashOnDelivery: false,
      trackingNumber: "",
      trackingUrl: "",
    },
    couponCode: couponResult.coupon?.code || "",
    couponId: couponResult.coupon?.id || "",
    referralCode: orderReferralCode,
    attribution: normalizeOrderAttribution(attribution),
    metadata: {
      orderNumber,
      uid,
      paymentMethod: "payment_link_after_shipping_quote",
      deliveryMethod: "courier_quote",
      couponCode: couponResult.coupon?.code || "",
      referralCode: orderReferralCode,
      language: orderLanguage,
    },
    createdAt: now(),
    updatedAt: now(),
  };

  await db.collection("orders").doc(id).set(order);
  return order;
}

function courierQuotePaymentMode(value = "") {
  const mode = String(value || "").trim().toLowerCase();
  if (!['prepaid', 'pay_on_delivery'].includes(mode)) {
    throw Object.assign(new Error('Choose whether shipping is prepaid or paid on delivery.'), { status: 400 });
  }
  return mode;
}

function isCourierQuoteOrder(order = {}) {
  return (
    order.shipping?.deliveryMethod === 'courier_quote' ||
    order.source === 'storefront_courier_quote' ||
    order.shippingQuotePending === true ||
    Boolean(order.shippingQuote?.checkoutUrl || order.shippingQuote?.courier || order.shippingQuote?.status)
  );
}

async function sendCourierQuoteEmail(order, checkoutUrl, options = {}) {
  const customerEmail = String(options.recipientOverride || order.customer?.email || "").trim();
  if (!customerEmail) throw Object.assign(new Error('This order has no customer email address.'), { status: 400 });
  const quote = order.shippingQuote || {};
  const language = order.language === 'el' ? 'el' : 'en';
  const productTotal = Math.max(0, Number(order.amountSubtotal || 0) - Number(order.amountDiscount || 0));
  const shippingAmount = Math.max(0, Number(order.amountShipping || 0));
  const onlineAmount = Math.max(0, Number(order.amountDueOnline || productTotal));
  const dueOnDelivery = Math.max(0, Number(order.amountDueOnDelivery || 0));
  const boxNowCheckoutUrl = quote.boxNowAvailableInArea ? String(quote.boxNowCheckoutUrl || '').trim() : '';
  let boxNowShippingAmount = Math.max(0, Number(quote.boxNowEstimatedShippingAmount || 0));
  if (boxNowCheckoutUrl && !Object.prototype.hasOwnProperty.call(quote, 'boxNowEstimatedShippingAmount')) {
    try {
      const productsMap = await getProductsMap({ includeInactive: true });
      const items = (order.items || []).map(item => ({ id: item.id, qty: item.quantity || item.qty || 1 }));
      const fee = await calculateBoxNowFee(items, order.shipping || {}, productsMap);
      boxNowShippingAmount = Math.max(0, Number(fee.amount || 0));
    } catch (err) {
      logger.warn('BOX NOW quote email price could not be calculated', { orderId: order.id, message: err.message || 'Calculation failed' });
    }
  }
  const boxNowOnlineAmount = productTotal + boxNowShippingAmount;
  const additionalInformation = String(quote.additionalInformation || '').trim();
  const additionalInformationLines = additionalInformation ? additionalInformation.split(/\r?\n/).slice(0, 40) : [];
  const money = amount => formatMoney(amount, order.currency || 'eur');
  const paymentExplanation = quote.paymentMode === 'pay_on_delivery'
    ? (language === 'el'
      ? `Θα πληρώσεις τώρα ${money(onlineAmount)} για τα προϊόντα. Τα μεταφορικά ${money(dueOnDelivery)} θα πληρωθούν στην courier κατά την παράδοση.`
      : `Pay ${money(onlineAmount)} now for the products. The ${money(dueOnDelivery)} shipping charge is payable to the courier on delivery.`)
    : (language === 'el'
      ? `Θα πληρώσεις τώρα ${money(onlineAmount)} για τα προϊόντα και τα μεταφορικά. Δεν οφείλεται ποσό κατά την παράδοση.`
      : `Pay ${money(onlineAmount)} now for the products and shipping. Nothing is due on delivery.`);
  const baseSubject = language === 'el'
    ? `Η προσφορά μεταφορικών για την παραγγελία ${publicOrderId(order)} είναι έτοιμη`
    : `Your shipping quote for order ${publicOrderId(order)} is ready`;
  const subject = options.testOnly ? `[TEST] ${baseSubject}` : baseSubject;
  const lines = language === 'el'
    ? [
      `Γεια σου ${order.customer?.name || ''},`, '',
      ...(additionalInformationLines.length ? [...additionalInformationLines, ''] : []),
      `Η προσφορά μεταφορικών για την παραγγελία ${publicOrderId(order)} είναι έτοιμη.`,
      ...(boxNowCheckoutUrl ? ['Υπάρχει θυρίδα BOX NOW στην περιοχή σου.', `Προϊόντα: ${money(productTotal)}`, `Μεταφορικά BOX NOW: ${money(boxNowShippingAmount)}`, `Πληρωμή τώρα: ${money(boxNowOnlineAmount)}`, `Επίλεξε θυρίδα BOX NOW: ${boxNowCheckoutUrl}`, ''] : []),
      ...(boxNowCheckoutUrl ? ['Εναλλακτική αποστολή με courier:'] : []),
      `Courier: ${quote.courier}`,
      quote.estimatedDelivery ? `Εκτιμώμενη παράδοση: ${quote.estimatedDelivery}` : '',
      `Προϊόντα: ${money(productTotal)}`, `Μεταφορικά: ${money(shippingAmount)}`, paymentExplanation,
      '', `Έγκριση και ασφαλής πληρωμή με courier: ${checkoutUrl}`, '',
      'Η παραγγελία θα προχωρήσει μόνο αφού ολοκληρωθεί η ηλεκτρονική πληρωμή των προϊόντων.',
    ]
    : [
      `Hello ${order.customer?.name || ''},`, '',
      ...(additionalInformationLines.length ? [...additionalInformationLines, ''] : []),
      `The shipping quote for order ${publicOrderId(order)} is ready.`,
      ...(boxNowCheckoutUrl ? ['There is a BOXNOW locker in your area.', `Products: ${money(productTotal)}`, `BOX NOW delivery: ${money(boxNowShippingAmount)}`, `Pay now: ${money(boxNowOnlineAmount)}`, `Choose a BOX NOW locker: ${boxNowCheckoutUrl}`, ''] : []),
      ...(boxNowCheckoutUrl ? ['Alternative courier delivery:'] : []),
      `Courier: ${quote.courier}`,
      quote.estimatedDelivery ? `Estimated delivery: ${quote.estimatedDelivery}` : '',
      `Products: ${money(productTotal)}`, `Shipping: ${money(shippingAmount)}`, paymentExplanation,
      '', `Approve and pay securely by courier: ${checkoutUrl}`, '',
      'The order will proceed only after the online product payment is completed.',
    ];
  const text = lines.filter(line => line !== '').join('\n');
  const greeting = language === 'el' ? `Γεια σου ${order.customer?.name || ''},` : `Hello ${order.customer?.name || ''},`;
  const readyText = language === 'el'
    ? `Η προσφορά μεταφορικών για την παραγγελία ${publicOrderId(order)} είναι έτοιμη.`
    : `The shipping quote for order ${publicOrderId(order)} is ready.`;
  const customNoteHtml = additionalInformationLines.length
    ? `<div style="margin:12px 0 16px;padding:13px 15px;border-left:4px solid #d04211;background:#fff7ed;border-radius:6px;color:#3f2a20;">${additionalInformationLines.map(line => line ? `<div style="margin:0 0 5px;line-height:1.4;">${escapeHtml(line)}</div>` : '<div style="height:5px;line-height:5px;">&nbsp;</div>').join('')}</div>`
    : '';
  const boxNowCardHtml = boxNowCheckoutUrl ? `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 12px;border:1px solid #ddd0ff;border-radius:10px;background:#faf8ff;border-collapse:separate;">
      <tr><td style="padding:15px 16px;">
        <div style="margin:0 0 3px;font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#6d28d9;">BOX NOW</div>
        <div style="margin:0 0 9px;font-size:15px;font-weight:700;color:#2d174f;">${language === 'el' ? 'Υπάρχει θυρίδα στην περιοχή σου' : 'A locker is available in your area'}</div>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 11px;border-collapse:collapse;font-size:14px;">
          <tr><td style="padding:4px 0;color:#5b5563;">${language === 'el' ? 'Προϊόντα' : 'Products'}</td><td align="right" style="padding:4px 0;font-weight:700;color:#2d174f;">${money(productTotal)}</td></tr>
          <tr><td style="padding:4px 0;color:#5b5563;">${language === 'el' ? 'Μεταφορικά BOX NOW' : 'BOX NOW delivery'}</td><td align="right" style="padding:4px 0;font-weight:700;color:#2d174f;">${money(boxNowShippingAmount)}</td></tr>
          <tr><td style="padding:7px 0 3px;border-top:1px solid #ddd0ff;font-weight:700;color:#2d174f;">${language === 'el' ? 'Πληρωμή τώρα' : 'Pay now'}</td><td align="right" style="padding:7px 0 3px;border-top:1px solid #ddd0ff;font-size:16px;font-weight:700;color:#6d28d9;">${money(boxNowOnlineAmount)}</td></tr>
        </table>
        <a href="${escapeHtml(boxNowCheckoutUrl)}" style="display:inline-block;padding:10px 15px;border-radius:7px;background:#6d28d9;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;line-height:1.2;">${language === 'el' ? `Επιλογή θυρίδας & πληρωμή ${money(boxNowOnlineAmount)}` : `Choose locker & pay ${money(boxNowOnlineAmount)}`}</a>
      </td></tr>
    </table>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 12px;border-collapse:collapse;"><tr><td style="border-top:1px solid #e4e4e7;font-size:1px;line-height:1px;">&nbsp;</td><td width="52" align="center" style="color:#71717a;font-size:12px;line-height:1;">${language === 'el' ? 'ή' : 'or'}</td><td style="border-top:1px solid #e4e4e7;font-size:1px;line-height:1px;">&nbsp;</td></tr></table>` : '';
  const courierTitle = language === 'el' ? 'Αποστολή με courier' : 'Courier delivery';
  const productsLabel = language === 'el' ? 'Προϊόντα' : 'Products';
  const shippingLabel = language === 'el' ? 'Μεταφορικά' : 'Shipping';
  const payNowLabel = language === 'el' ? 'Πληρωμή τώρα' : 'Pay now';
  const courierButtonLabel = language === 'el' ? `Έγκριση & πληρωμή ${money(onlineAmount)}` : `Approve & pay ${money(onlineAmount)}`;
  const finalNote = language === 'el'
    ? 'Η παραγγελία θα προχωρήσει αφού ολοκληρωθεί η ηλεκτρονική πληρωμή των προϊόντων.'
    : 'The order will proceed after the online product payment is completed.';
  const html = `
<div style="margin:0;padding:0;font-family:Arial,Helvetica,sans-serif;color:#27272a;font-size:15px;line-height:1.4;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:620px;border-collapse:collapse;">
    <tr><td style="padding:0 0 12px;">
      <div style="margin:0 0 7px;font-size:16px;font-weight:700;color:#292524;">${escapeHtml(greeting)}</div>
      ${customNoteHtml}
      <div style="margin:0 0 3px;font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#9a3412;">${language === 'el' ? 'Προσφορά μεταφορικών' : 'Shipping quote'}</div>
      <div style="margin:0;font-size:15px;color:#3f3f46;">${escapeHtml(readyText)}</div>
    </td></tr>
    <tr><td style="padding:0;">
      ${boxNowCardHtml}
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #fed7aa;border-radius:10px;background:#ffffff;border-collapse:separate;">
        <tr><td style="padding:15px 16px;">
          <div style="margin:0 0 9px;font-size:15px;font-weight:700;color:#7c2d12;">${courierTitle}</div>
          <div style="margin:0 0 3px;color:#52525b;"><strong style="color:#27272a;">Courier:</strong> ${escapeHtml(quote.courier || '')}</div>
          ${quote.estimatedDelivery ? `<div style="margin:0 0 10px;color:#52525b;"><strong style="color:#27272a;">${language === 'el' ? 'Εκτιμώμενη παράδοση' : 'Estimated delivery'}:</strong> ${escapeHtml(quote.estimatedDelivery)}</div>` : '<div style="height:7px;line-height:7px;">&nbsp;</div>'}
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 10px;border-collapse:collapse;font-size:14px;">
            <tr><td style="padding:4px 0;color:#52525b;">${productsLabel}</td><td align="right" style="padding:4px 0;font-weight:700;">${money(productTotal)}</td></tr>
            <tr><td style="padding:4px 0;color:#52525b;">${shippingLabel}</td><td align="right" style="padding:4px 0;font-weight:700;">${money(shippingAmount)}</td></tr>
            <tr><td style="padding:7px 0 3px;border-top:1px solid #e4e4e7;font-weight:700;">${payNowLabel}</td><td align="right" style="padding:7px 0 3px;border-top:1px solid #e4e4e7;font-size:16px;font-weight:700;color:#c2410c;">${money(onlineAmount)}</td></tr>
          </table>
          <div style="margin:0 0 11px;font-size:13px;line-height:1.4;color:#52525b;">${escapeHtml(paymentExplanation)}</div>
          <a href="${escapeHtml(checkoutUrl)}" style="display:inline-block;padding:10px 15px;border-radius:7px;background:#d04211;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;line-height:1.2;">${escapeHtml(courierButtonLabel)}</a>
        </td></tr>
      </table>
    </td></tr>
    <tr><td style="padding:11px 2px 0;font-size:12px;line-height:1.4;color:#71717a;">${finalNote}</td></tr>
  </table>
</div>`;
  return sendEmail({
    to: customerEmail,
    bcc: options.testOnly ? '' : GRUBZ_INFO_EMAIL,
    from: secretValue(ORDER_NOTIFICATION_FROM, defaultNotificationFrom()),
    subject,
    text,
    html,
    language,
  });
}

async function sendCourierQuoteTestEmail(order) {
  if (!isCourierQuoteOrder(order)) {
    throw Object.assign(new Error('Only courier quote orders can be tested here.'), { status: 400 });
  }
  const activeCheckoutUrl = sanitizeStripePaymentLink(
    order.shippingQuote?.checkoutUrl || order.stripePaymentLink || order.paymentLink || ''
  );
  if (!activeCheckoutUrl) {
    throw Object.assign(new Error('Create the customer checkout first, then send a test of its active payment link.'), { status: 409 });
  }
  if (order.stripeMode !== 'live' || !String(order.shippingQuote?.checkoutSessionId || '').startsWith('cs_live_')) {
    throw Object.assign(new Error('The saved checkout is not a live Stripe checkout. Create a new live checkout first.'), { status: 409 });
  }
  return sendCourierQuoteEmail(order, activeCheckoutUrl, {
    recipientOverride: GRUBZ_INFO_EMAIL,
    testOnly: true,
  });
}

async function createCourierQuoteCheckout(order, input = {}, adminUser = {}, req = null) {
  if (!isCourierQuoteOrder(order)) {
    throw Object.assign(new Error('Only courier quote orders can be finalized here.'), { status: 400 });
  }
  if (String(order.paymentStatus || '').toLowerCase() === 'paid') {
    throw Object.assign(new Error('This order has already been paid.'), { status: 409 });
  }
  const courier = String(input.courier || '').trim();
  if (!['ACS Courier', 'Γενική Ταχυδρομική'].includes(courier)) {
    throw Object.assign(new Error('Choose ACS Courier or Γενική Ταχυδρομική.'), { status: 400 });
  }
  const shippingAmount = Math.max(0, Math.round(Number(input.shippingAmountCents || 0)));
  if (!Number.isFinite(shippingAmount)) throw Object.assign(new Error('Enter a valid shipping cost.'), { status: 400 });
  const paymentMode = courierQuotePaymentMode(input.shippingPaymentMode);
  const productTotal = Math.max(0, Number(order.amountSubtotal || 0) - Number(order.amountDiscount || 0));
  if (productTotal <= 0) throw Object.assign(new Error('The product total must be greater than zero.'), { status: 400 });
  const onlineAmount = productTotal + (paymentMode === 'prepaid' ? shippingAmount : 0);
  const dueOnDelivery = paymentMode === 'pay_on_delivery' ? shippingAmount : 0;
  // Localhost must never create a live Stripe checkout, even when the saved
  // storefront setting is live. Deployed requests continue to honor that setting.
  const stripeConfig = await activeStripeConfig(req);
  const previousCheckoutSessionId = String(order.shippingQuote?.checkoutSessionId || '').trim();
  const previousBoxNowCheckoutSessionId = String(order.shippingQuote?.boxNowCheckoutSessionId || '').trim();
  const replacingUnpaidTestQuoteWithLive = (
    stripeConfig.mode === 'live' &&
    order.stripeMode === 'test' &&
    previousCheckoutSessionId.startsWith('cs_test_') &&
    String(order.paymentStatus || '').toLowerCase() !== 'paid'
  );
  if (order.stripeMode && order.stripeMode !== stripeConfig.mode && !replacingUnpaidTestQuoteWithLive) {
    throw Object.assign(new Error(`This order was created in Stripe ${order.stripeMode} mode, but the console is using ${stripeConfig.mode} mode.`), { status: 409 });
  }
  const productsMap = await getProductsMap({ includeInactive: true });
  const cart = (order.items || []).map(item => ({ id: item.id, qty: item.quantity || item.qty || 1 }));
  const checkoutItems = orderItemsFromCart(cart, productsMap, stripeConfig.mode, { allowInactive: true });
  const lineItems = checkoutItems.map(item => {
    if (item.stripePriceId) return { price: item.stripePriceId, quantity: item.quantity };
    if (stripeConfig.mode === 'live') {
      throw Object.assign(new Error(`Missing live Stripe price for ${item.name || item.id}.`), { status: 400 });
    }
    return {
      quantity: item.quantity,
      price_data: {
        currency: item.currency || order.currency || 'eur',
        unit_amount: item.unitAmount,
        product_data: { name: item.name || item.id },
      },
    };
  });
  if (paymentMode === 'prepaid' && shippingAmount > 0) {
    lineItems.push({
      quantity: 1,
      price_data: {
        currency: order.currency || 'eur',
        unit_amount: shippingAmount,
        product_data: { name: `${courier} delivery` },
      },
    });
  }
  let promotionCodeId = null;
  if (Number(order.amountDiscount || 0) > 0) {
    const couponId = String(order.couponId || '').trim() || couponDocId(order.couponCode || '');
    const couponSnap = couponId ? await db.collection(COUPONS_COLLECTION).doc(couponId).get() : null;
    if (!couponSnap?.exists) {
      throw Object.assign(new Error('The order discount exists, but its Stripe coupon could not be found.'), { status: 409 });
    }
    const coupon = { id: couponSnap.id, ...couponSnap.data() };
    promotionCodeId = await ensureStripePromotionCodeForCoupon(coupon, stripeConfig.mode, checkoutItems, stripeConfig);
  }
  let boxNowEstimatedShippingAmount = 0;
  if (input.boxNowAvailableInArea === true) {
    const estimatedBoxNowFee = await calculateBoxNowFee(cart, order.shipping || {}, productsMap);
    boxNowEstimatedShippingAmount = Math.max(0, Number(estimatedBoxNowFee.amount || 0));
  }
  const metadata = {
    orderNumber: publicOrderId(order),
    courierQuoteOrderId: order.id,
    // The emailed checkout link is the approval credential; do not require the
    // customer to still be signed in when returning from Stripe.
    uid: 'guest',
    stripeMode: stripeConfig.mode,
    paymentMethod: paymentMode === 'prepaid' ? 'card' : 'online_product_shipping_cod',
    deliveryMethod: 'courier_quote',
    shippingPaymentMode: paymentMode,
    courier,
    shippingAmount: String(shippingAmount),
    amountDueOnDelivery: String(dueOnDelivery),
    cart: JSON.stringify((order.items || []).map(item => ({ id: item.id, qty: item.quantity || item.qty || 1 }))).slice(0, 5000),
    language: order.language === 'el' ? 'el' : 'en',
  };
  const requestOrigin = String(req?.headers?.origin || '').trim();
  const returnBase = isLocalRequest(req) && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(requestOrigin)
    ? requestOrigin
    : HOSTING_BASE;
  const checkoutParams = {
    mode: 'payment',
    locale: order.language === 'el' ? 'el' : 'en',
    client_reference_id: publicOrderId(order),
    customer_email: String(order.customer?.email || '').trim() || undefined,
    line_items: lineItems,
    success_url: `${returnBase}/checkout/success/?sid={CHECKOUT_SESSION_ID}`,
    cancel_url: `${returnBase}/checkout/cancelled`,
    metadata,
    payment_intent_data: { metadata },
  };
  if (stripeConfig.localEnvironmentForced) {
    checkoutParams.payment_method_types = ['card'];
    checkoutParams.custom_text = { submit: { message: 'Stripe test mode: use a Stripe test card. Real cards and wallets will be declined.' } };
  }
  if (promotionCodeId) checkoutParams.discounts = [{ promotion_code: promotionCodeId }];
  const session = await stripeConfig.stripe.checkout.sessions.create(checkoutParams);
  const expectedLiveSession = stripeConfig.mode === 'live';
  const sessionPrefixMatchesMode = expectedLiveSession
    ? String(session.id || '').startsWith('cs_live_')
    : String(session.id || '').startsWith('cs_test_');
  if (session.livemode !== expectedLiveSession || !sessionPrefixMatchesMode) {
    throw Object.assign(new Error(`Stripe returned an unexpected ${session.livemode ? 'live' : 'test'} checkout. No email was sent.`), { status: 502 });
  }
  const checkoutOnlineAmount = Math.max(0, Number(session.amount_total ?? onlineAmount));
  const boxNowChoiceToken = input.boxNowAvailableInArea === true ? randomUUID() : '';
  const boxNowChoiceTokenHash = boxNowChoiceToken ? createHash('sha256').update(boxNowChoiceToken).digest('hex') : '';
  const boxNowCheckoutUrl = boxNowChoiceToken
    ? `${HOSTING_BASE}/boxnow-quote.html?order=${encodeURIComponent(order.id)}&token=${encodeURIComponent(boxNowChoiceToken)}`
    : '';
  const quote = {
    status: 'checkout_created',
    courier,
    estimatedDelivery: String(input.estimatedDelivery || '').trim().slice(0, 240),
    boxNowAvailableInArea: input.boxNowAvailableInArea === true,
    boxNowEstimatedShippingAmount,
    boxNowEstimatedOnlineAmount: productTotal + boxNowEstimatedShippingAmount,
    additionalInformation: String(input.additionalInformation || '').trim().slice(0, 2000),
    boxNowCheckoutUrl,
    boxNowChoiceTokenHash,
    paymentMode,
    shippingAmount,
    productAmount: productTotal,
    onlineAmount: checkoutOnlineAmount,
    amountDueOnDelivery: dueOnDelivery,
    checkoutSessionId: session.id,
    checkoutUrl: session.url,
    checkoutCreatedAt: now(),
    checkoutCreatedBy: adminUser.uid || '',
  };
  const updatedOrder = {
    ...order,
    status: 'active',
    paymentStatus: 'pending_payment',
    paymentMethod: metadata.paymentMethod,
    stripeMode: stripeConfig.mode,
    stripeSessionId: session.id,
    stripePaymentLink: session.url,
    paymentLink: session.url,
    shippingQuotePending: false,
    shippingQuote: quote,
    amountShipping: shippingAmount,
    amountTotal: productTotal + shippingAmount,
    amountDue: checkoutOnlineAmount,
    amountDueOnline: checkoutOnlineAmount,
    amountDueOnDelivery: dueOnDelivery,
    shipping: {
      ...(order.shipping || {}),
      courier,
      cashOnDelivery: paymentMode === 'pay_on_delivery',
      shippingPaymentMode: paymentMode,
    },
    updatedAt: now(),
    updatedBy: adminUser.uid || '',
  };
  await db.collection('orders').doc(order.id).set(updatedOrder, { merge: true });
  for (const previousSessionId of new Set([previousCheckoutSessionId, previousBoxNowCheckoutSessionId].filter(Boolean))) {
    if (previousSessionId === session.id) continue;
    try {
      await stripeConfig.stripe.checkout.sessions.expire(previousSessionId);
    } catch (err) {
      logger.info('Previous courier quote checkout could not be expired', {
        orderId: order.id,
        checkoutSessionId: previousSessionId,
        message: err.message || 'Expire failed',
      });
    }
  }
  return { order: updatedOrder };
}

function validCourierQuoteBoxNowToken(order, token = '') {
  const saved = String(order.shippingQuote?.boxNowChoiceTokenHash || '').trim();
  const supplied = createHash('sha256').update(String(token || '')).digest('hex');
  if (!saved || saved.length !== supplied.length) return false;
  return timingSafeEqual(Buffer.from(saved), Buffer.from(supplied));
}

function publicCourierQuoteBoxNowData(order) {
  return {
    orderNumber: publicOrderId(order),
    language: order.language === 'el' ? 'el' : 'en',
    currency: order.currency || 'eur',
    items: (order.items || []).map(item => ({ id: item.id, name: item.name, quantity: Number(item.quantity || item.qty || 1), totalAmount: Number(item.totalAmount || 0) })),
    amountSubtotal: Number(order.amountSubtotal || 0),
    amountDiscount: Number(order.amountDiscount || 0),
    customer: { name: order.customer?.name || '', email: order.customer?.email || '' },
    shipping: {
      name: order.shipping?.name || order.customer?.name || '',
      phone: order.shipping?.phone || order.customer?.phone || '',
      addressLine1: order.shipping?.addressLine1 || order.shipping?.line1 || '',
      addressLine2: order.shipping?.addressLine2 || order.shipping?.line2 || '',
      city: order.shipping?.city || '',
      region: order.shipping?.region || '',
      postalCode: order.shipping?.postalCode || order.shipping?.postal || '',
      country: order.shipping?.country || 'Greece',
    },
  };
}

async function createCourierQuoteBoxNowCheckout(order, locker, req = null) {
  if (String(order.paymentStatus || '').toLowerCase() === 'paid') throw Object.assign(new Error('This order has already been paid.'), { status: 409 });
  const lockerId = String(locker?.id || '').trim();
  if (!lockerId) throw Object.assign(new Error('Choose a BOX NOW locker first.'), { status: 400 });
  // Keep local purchase tests isolated from Stripe live mode.
  const stripeConfig = await activeStripeConfig(req);
  const productsMap = await getProductsMap({ includeInactive: true });
  const items = (order.items || []).map(item => ({ id: item.id, qty: item.quantity || item.qty || 1 }));
  const checkoutItems = orderItemsFromCart(items, productsMap, stripeConfig.mode, { allowInactive: true });
  const lineItems = checkoutItems.map(item => {
    if (item.stripePriceId) return { price: item.stripePriceId, quantity: item.quantity };
    if (stripeConfig.mode === 'live') throw new Error(`Missing live Stripe price for ${item.name || item.id}.`);
    return {
      quantity: item.quantity,
      price_data: {
        currency: item.currency || order.currency || 'eur',
        unit_amount: item.unitAmount,
        product_data: { name: item.name || item.id },
      },
    };
  });
  const shipping = {
    ...(order.shipping || {}), deliveryMethod: 'boxnow', cashOnDelivery: false,
    boxNow: {
      id: lockerId, name: String(locker?.name || '').trim(), postalCode: String(locker?.postalCode || '').trim(),
      addressLine1: String(locker?.addressLine1 || '').trim(), addressLine2: String(locker?.addressLine2 || '').trim(),
      lat: String(locker?.lat || '').trim(), lng: String(locker?.lng || '').trim(),
    },
  };
  const boxNowSettings = await getEffectiveBoxNowSettings(req, { includeSecrets: true, forceLocalEnvironment: false });
  const boxNowConfig = boxNowEnvConfig(boxNowSettings, boxNowSettings.activeEnvironment);
  const boxNowFee = await calculateBoxNowFee(items, shipping, productsMap, boxNowConfig);
  if (boxNowFee.amount > 0) lineItems.push({ quantity: 1, price_data: { currency: boxNowFee.currency || order.currency || 'eur', unit_amount: boxNowFee.amount, product_data: { name: 'BOX NOW delivery' } } });
  let promotionCodeId = null;
  if (Number(order.amountDiscount || 0) > 0) {
    const couponId = String(order.couponId || '').trim() || couponDocId(order.couponCode || '');
    const couponSnap = couponId ? await db.collection(COUPONS_COLLECTION).doc(couponId).get() : null;
    if (!couponSnap?.exists) throw Object.assign(new Error('The order discount could not be applied.'), { status: 409 });
    promotionCodeId = await ensureStripePromotionCodeForCoupon({ id: couponSnap.id, ...couponSnap.data() }, stripeConfig.mode, checkoutItems, stripeConfig);
  }
  const metadata = {
    orderNumber: publicOrderId(order), courierQuoteOrderId: order.id, uid: order.uid || 'guest', stripeMode: stripeConfig.mode, paymentMethod: 'card',
    deliveryMethod: 'boxnow', shippingPaymentMode: 'prepaid', shippingAmount: String(boxNowFee.amount || 0), amountDueOnDelivery: '0',
    cart: JSON.stringify(items).slice(0, 5000), language: order.language === 'el' ? 'el' : 'en',
    shippingName: String(shipping.name || '').slice(0, 500), shippingPhone: String(shipping.phone || '').slice(0, 500),
    shippingAddressLine1: String(shipping.addressLine1 || shipping.line1 || '').slice(0, 500), shippingAddressLine2: String(shipping.addressLine2 || shipping.line2 || '').slice(0, 500),
    shippingCity: String(shipping.city || '').slice(0, 500), shippingRegion: String(shipping.region || '').slice(0, 500),
    shippingPostalCode: String(shipping.postalCode || shipping.postal || '').slice(0, 500), shippingCountry: String(shipping.country || 'Greece').slice(0, 500),
    boxnowLockerId: shipping.boxNow.id, boxnowLockerName: shipping.boxNow.name, boxnowLockerPostalCode: shipping.boxNow.postalCode,
    boxnowLockerAddressLine1: shipping.boxNow.addressLine1, boxnowLockerAddressLine2: shipping.boxNow.addressLine2,
    boxnowLockerLat: shipping.boxNow.lat, boxnowLockerLng: shipping.boxNow.lng, boxnowFeeAmount: String(boxNowFee.amount || 0),
    boxnowFeeCurrency: boxNowFee.currency || 'eur', boxnowFeeSource: boxNowFee.source || '', boxnowWeightGrams: String(boxNowFee.weightGrams || 0),
    boxnowParcelSize: String(boxNowFee.parcel?.code || ''), boxnowParcelLabel: String(boxNowFee.parcel?.label || ''),
    boxnowParcelCount: String(boxNowFee.parcel?.count || 0), boxnowRequiredHeightCm: String(boxNowFee.parcel?.requiredHeightCm || 0),
    boxnowEnvironment: boxNowFee.environment || boxNowConfig.environment || '', boxnowApiBaseUrl: boxNowFee.apiBaseUrl || boxNowConfig.apiBaseUrl || '',
    couponCode: order.couponCode || '', couponId: order.couponId || '', couponDiscountCents: String(order.amountDiscount || 0), referralCode: order.referralCode || '',
  };
  const requestOrigin = String(req?.headers?.origin || '').trim();
  const returnBase = isLocalRequest(req) && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(requestOrigin)
    ? requestOrigin
    : HOSTING_BASE;
  let cancelUrl = order.shippingQuote.boxNowCheckoutUrl;
  if (returnBase !== HOSTING_BASE) {
    try {
      const savedCancelUrl = new URL(cancelUrl);
      cancelUrl = `${returnBase}${savedCancelUrl.pathname}${savedCancelUrl.search}`;
    } catch {
      cancelUrl = `${returnBase}/boxnow-quote.html`;
    }
  }
  const params = {
    mode: 'payment', locale: order.language === 'el' ? 'el' : 'en', client_reference_id: publicOrderId(order),
    customer_email: String(order.customer?.email || '').trim() || undefined, line_items: lineItems,
    success_url: `${returnBase}/checkout/success/?sid={CHECKOUT_SESSION_ID}`, cancel_url: cancelUrl,
    metadata, payment_intent_data: { metadata },
  };
  if (stripeConfig.localEnvironmentForced) {
    params.payment_method_types = ['card'];
    params.custom_text = { submit: { message: 'Stripe test mode: use a Stripe test card. Real cards and wallets will be declined.' } };
  }
  if (promotionCodeId) params.discounts = [{ promotion_code: promotionCodeId }];
  const session = await stripeConfig.stripe.checkout.sessions.create(params);
  const expectedLiveSession = stripeConfig.mode === 'live';
  const sessionPrefixMatchesMode = expectedLiveSession
    ? String(session.id || '').startsWith('cs_live_')
    : String(session.id || '').startsWith('cs_test_');
  if (session.livemode !== expectedLiveSession || !sessionPrefixMatchesMode) {
    throw Object.assign(new Error(`Stripe returned an unexpected ${session.livemode ? 'live' : 'test'} checkout.`), { status: 502 });
  }
  const previousBoxNowSessionId = String(order.shippingQuote?.boxNowCheckoutSessionId || '').trim();
  const shippingQuote = {
    ...(order.shippingQuote || {}),
    boxNowCheckoutSessionId: session.id,
    boxNowStripeUrl: session.url,
    boxNowLocker: shipping.boxNow,
    boxNowCheckoutCreatedAt: now(),
  };
  await db.collection('orders').doc(order.id).set({
    shippingQuote,
    updatedAt: now(),
  }, { merge: true });
  if (previousBoxNowSessionId && previousBoxNowSessionId !== session.id) {
    try { await stripeConfig.stripe.checkout.sessions.expire(previousBoxNowSessionId); }
    catch (err) { logger.info('Previous BOX NOW checkout could not be expired after replacement', { orderId: order.id, checkoutSessionId: previousBoxNowSessionId, message: err.message || 'Expire failed' }); }
  }
  return session.url;
}

async function sendCourierQuoteCustomerEmail(order, adminUser = {}) {
  if (!isCourierQuoteOrder(order)) {
    throw Object.assign(new Error('Only courier quote orders can be sent here.'), { status: 400 });
  }
  const checkoutUrl = sanitizeStripePaymentLink(
    order.shippingQuote?.checkoutUrl || order.stripePaymentLink || order.paymentLink || ''
  );
  if (!checkoutUrl) {
    throw Object.assign(new Error('Create the live customer checkout first.'), { status: 409 });
  }
  if (order.stripeMode !== 'live' || !String(order.shippingQuote?.checkoutSessionId || '').startsWith('cs_live_')) {
    throw Object.assign(new Error('The saved checkout is not a live Stripe checkout. Create a new live checkout first.'), { status: 409 });
  }
  try {
    const email = await sendCourierQuoteEmail(order, checkoutUrl);
    const shippingQuote = {
      ...(order.shippingQuote || {}),
      status: 'sent',
      sentAt: now(),
      sentBy: adminUser.uid || '',
      email,
    };
    await db.collection('orders').doc(order.id).set({ shippingQuote, updatedAt: now() }, { merge: true });
    return { order: { ...order, shippingQuote }, email };
  } catch (err) {
    await db.collection('orders').doc(order.id).set({
      shippingQuote: { ...(order.shippingQuote || {}), email: { failed: true, error: String(err.message || 'Email failed').slice(0, 500) } },
      updatedAt: now(),
    }, { merge: true });
    throw err;
  }
}

async function stripePaymentLinkEmailPreview(order) {
  if (String(order.paymentStatus || "").toLowerCase() === "paid") {
    throw Object.assign(new Error("This order has already been paid."), { status: 409 });
  }
  const checkoutUrl = sanitizeStripePaymentLink(order.stripePaymentLink || order.paymentLink || "");
  if (!checkoutUrl) {
    throw Object.assign(new Error("This order does not have a valid Stripe payment link."), { status: 409 });
  }
  if (order.stripeMode !== "live" || !String(order.stripeSessionId || "").startsWith("cs_live_")) {
    throw Object.assign(new Error("Only a live Stripe checkout can be emailed to a customer. Create a live link first."), { status: 409 });
  }
  const customerEmail = await resolveOrderCustomerEmail(order);
  if (!customerEmail) {
    throw Object.assign(new Error("This order has no customer email address."), { status: 400 });
  }

  const language = resolveOrderLanguage(order);
  return {
    customerEmail,
    checkoutUrl,
    message: buildPaymentLinkEmail(order, checkoutUrl, language),
  };
}

async function sendStripePaymentLinkEmail(order, adminUser = {}, options = {}) {
  const preview = await stripePaymentLinkEmailPreview(order);
  const testOnly = options.testOnly === true;
  const recipient = testOnly ? GRUBZ_INFO_EMAIL : preview.customerEmail;

  const orderId = order.id || publicOrderId(order);
  const notificationType = testOnly ? "order_payment_link_test" : "order_payment_link";
  const notificationRef = db.collection("orderNotifications").doc(`${notificationType}_${orderStatusDocKey(orderId)}_${Date.now()}`);
  await notificationRef.set({
    type: notificationType,
    orderId,
    orderNumber: publicOrderId(order),
    customerEmail: preview.customerEmail,
    recipientEmail: recipient,
    bccEmail: testOnly ? "" : GRUBZ_INFO_EMAIL,
    checkoutSessionId: order.stripeSessionId,
    testOnly,
    status: "sending",
    createdAt: now(),
    createdBy: adminUser.uid || "",
  });

  try {
    const from = secretValue(ORDER_NOTIFICATION_FROM, defaultNotificationFrom());
    const result = await sendEmail({
      to: recipient,
      from,
      bcc: testOnly ? undefined : GRUBZ_INFO_EMAIL,
      ...preview.message,
    });
    await notificationRef.set({
      status: result.skipped ? "skipped" : "sent",
      subject: preview.message.subject,
      result,
      updatedAt: now(),
      sentAt: result.skipped ? null : now(),
    }, { merge: true });
    if (!result.skipped && !testOnly) {
      await db.collection("orders").doc(orderId).set({
        paymentLinkEmailSentAt: now(),
        paymentLinkEmailSentBy: adminUser.uid || "",
        paymentLinkEmailSendCount: FieldValue.increment(1),
        updatedAt: now(),
      }, { merge: true });
    }
    return { ...result, recipient, testOnly };
  } catch (err) {
    await notificationRef.set({
      status: "failed",
      error: String(err.message || "Email failed").slice(0, 500),
      updatedAt: now(),
    }, { merge: true });
    throw err;
  }
}

async function upsertOrderFromSession(session) {
  const productsMap = await getProductsMap({ includeInactive: true });
  const id = session.id;
  const items = parseSessionCart(session, productsMap);
  const metadata = session.metadata || {};
  const manualOrderId = String(metadata.manualOrderId || "").trim();
  if (manualOrderId) {
    const orderRef = db.collection("orders").doc(manualOrderId);
    const snap = await orderRef.get();
    if (!snap.exists) throw new Error(`Manual order ${manualOrderId} was not found`);
    const existing = { id:snap.id, ...snap.data() };
    const paid = session.payment_status === "paid";
    const update = {
      stripeSessionId:paid ? session.id : (existing.stripeSessionId || session.id),
      stripePaymentIntentId:typeof session.payment_intent === "string" ? session.payment_intent : "",
      paymentMethod:"card",
      status:paid ? "active" : (existing.status || "active"),
      paymentStatus:paid ? "paid" : (session.payment_status || "pending_payment"),
      productPaymentStatus:paid ? "paid" : (session.payment_status || "pending_payment"),
      amountPaidOnline:paid ? Number(session.amount_total || 0) : Number(existing.amountPaidOnline || 0),
      amountDue:paid ? 0 : Number(existing.amountDue || existing.amountTotal || 0),
      amountDueOnline:paid ? 0 : Number(existing.amountDueOnline || existing.amountTotal || 0),
      fulfillmentStatus:paid ? "processing" : (existing.fulfillmentStatus || "new"),
      updatedAt:now(),
    };
    await orderRef.set(update, { merge:true });
    const order = { ...existing, ...update, id:manualOrderId };
    if (paid) await transitionOrderInventory(manualOrderId, "reserved", "stripe_payment");
    return order;
  }
  const courierQuoteOrderId = String(metadata.courierQuoteOrderId || '').trim();
  if (courierQuoteOrderId) {
    const orderRef = db.collection('orders').doc(courierQuoteOrderId);
    const snap = await orderRef.get();
    if (!snap.exists) throw new Error(`Courier quote order ${courierQuoteOrderId} was not found`);
    const existing = { id: snap.id, ...snap.data() };
    const paid = session.payment_status === 'paid';
    const selectedDeliveryMethod = metadata.deliveryMethod === 'boxnow' ? 'boxnow' : 'courier_quote';
    const canonicalDeliveryMethod = paid ? selectedDeliveryMethod : (existing.shipping?.deliveryMethod || 'courier_quote');
    const shippingAmount = paid ? Math.max(0, Number(metadata.shippingAmount || 0)) : Math.max(0, Number(existing.amountShipping || 0));
    const dueOnDelivery = paid ? Math.max(0, Number(metadata.amountDueOnDelivery || 0)) : Math.max(0, Number(existing.amountDueOnDelivery || 0));
    const selectedBoxNowLocker = paid && selectedDeliveryMethod === 'boxnow' ? {
      id: metadata.boxnowLockerId || '',
      name: metadata.boxnowLockerName || '',
      postalCode: metadata.boxnowLockerPostalCode || '',
      addressLine1: metadata.boxnowLockerAddressLine1 || '',
      addressLine2: metadata.boxnowLockerAddressLine2 || '',
      lat: metadata.boxnowLockerLat || '',
      lng: metadata.boxnowLockerLng || '',
    } : null;
    const update = {
      stripeSessionId: paid ? session.id : (existing.stripeSessionId || ''),
      stripePaymentLink: paid ? (session.url || existing.stripePaymentLink || existing.paymentLink || '') : (existing.stripePaymentLink || existing.paymentLink || ''),
      paymentLink: paid ? (session.url || existing.paymentLink || existing.stripePaymentLink || '') : (existing.paymentLink || existing.stripePaymentLink || ''),
      stripePaymentIntentId: typeof session.payment_intent === 'string' ? session.payment_intent : '',
      paymentMethod: metadata.paymentMethod || existing.paymentMethod || 'card',
      status: paid ? 'active' : (session.status || 'active'),
      paymentStatus: paid ? 'paid' : (session.payment_status || 'pending_payment'),
      productPaymentStatus: paid ? 'paid' : (session.payment_status || 'pending_payment'),
      amountPaidOnline: paid ? Number(session.amount_total || 0) : 0,
      amountTotal: paid ? Number(session.amount_total || 0) + dueOnDelivery : Number(existing.amountTotal || 0),
      amountDueOnline: paid ? Number(session.amount_total || 0) : Number(existing.amountDueOnline || 0),
      amountDue: paid ? dueOnDelivery : Number(existing.amountDue || existing.amountDueOnline || 0),
      amountDueOnDelivery: dueOnDelivery,
      amountShipping: shippingAmount,
      fulfillmentStatus: paid ? 'processing' : (existing.fulfillmentStatus || 'new'),
      shipping: {
        ...(existing.shipping || {}),
        deliveryMethod: canonicalDeliveryMethod,
        courier: paid && selectedDeliveryMethod === 'courier_quote' ? (metadata.courier || existing.shipping?.courier || '') : (existing.shipping?.courier || ''),
        cashOnDelivery: paid ? metadata.shippingPaymentMode === 'pay_on_delivery' : existing.shipping?.cashOnDelivery === true,
        shippingPaymentMode: paid ? (metadata.shippingPaymentMode || 'prepaid') : (existing.shipping?.shippingPaymentMode || 'prepaid'),
        ...(selectedBoxNowLocker ? { boxNow: selectedBoxNowLocker } : {}),
      },
      shippingQuote: {
        ...(existing.shippingQuote || {}),
        status: paid ? 'accepted' : (existing.shippingQuote?.status || 'sent'),
        acceptedAt: paid ? now() : (existing.shippingQuote?.acceptedAt || null),
        selectedDeliveryMethod: paid ? selectedDeliveryMethod : (existing.shippingQuote?.selectedDeliveryMethod || ''),
        ...(paid && selectedBoxNowLocker ? { boxNowLocker: selectedBoxNowLocker } : {}),
      },
      ...(paid && selectedDeliveryMethod === 'boxnow' ? {
        boxnowFee: {
          amount: shippingAmount,
          currency: metadata.boxnowFeeCurrency || existing.currency || 'eur',
          source: metadata.boxnowFeeSource || '',
          weightGrams: Number(metadata.boxnowWeightGrams || 0),
          parcelSize: metadata.boxnowParcelSize || '',
          parcelLabel: metadata.boxnowParcelLabel || '',
          parcelCount: Number(metadata.boxnowParcelCount || 0),
          requiredHeightCm: Number(metadata.boxnowRequiredHeightCm || 0),
          environment: metadata.boxnowEnvironment || '',
          apiBaseUrl: metadata.boxnowApiBaseUrl || '',
        },
      } : {}),
      updatedAt: now(),
    };
    await orderRef.set(update, { merge: true });
    if (paid && selectedDeliveryMethod === 'courier_quote' && existing.shipping?.boxNow) {
      await orderRef.update({ 'shipping.boxNow': FieldValue.delete() });
      delete update.shipping.boxNow;
    }
    const order = { ...existing, ...update, id: courierQuoteOrderId };
    if (paid) {
      await transitionOrderInventory(courierQuoteOrderId, 'reserved', 'stripe_payment');
      if (order.couponCode && Number(order.amountDiscount || 0) > 0 && !existing.couponRedeemedAt) {
        const couponSnap = await db.collection(COUPONS_COLLECTION).doc(couponDocId(order.couponCode)).get();
        if (couponSnap.exists) {
          await recordCouponRedemption({ coupon: { id: couponSnap.id, ...couponSnap.data() }, order, discountCents: order.amountDiscount });
          await orderRef.set({ couponRedeemedAt: now() }, { merge: true });
        }
      }
    }
    return order;
  }
  const orderNumber = publicOrderId(metadata) || generateOrderNumber();
  const metadataShippingAmount = Number(["acs", "acs_point"].includes(metadata.deliveryMethod) ? metadata.acsFeeAmount : metadata.boxnowFeeAmount || 0);
  const stripeShippingAmount = Number(session.total_details?.amount_shipping || 0);
  const amountShipping = stripeShippingAmount > 0 ? stripeShippingAmount : metadataShippingAmount;
  const amountSubtotal = orderItemsSubtotal({ items }) || Math.max(0, Number(session.amount_subtotal || 0) - amountShipping);
  const order = {
    id,
    orderNumber,
    uid: metadata.uid || "guest",
    stripeMode: metadata.stripeMode || "",
    stripeSessionId: id,
    stripePaymentIntentId: typeof session.payment_intent === "string" ? session.payment_intent : "",
    paymentMethod: metadata.paymentMethod || "card",
    status: session.payment_status === "paid" ? "paid" : (session.status || "open"),
    fulfillmentStatus: "new",
    language: String(metadata.language || "en").trim().toLowerCase() === "el" ? "el" : "en",
    paymentStatus: session.payment_status || "",
    amountTotal: Number(session.amount_total || 0),
    amountSubtotal,
    amountShipping,
    currency: session.currency || "eur",
    items,
    customer: {
      email: session.customer_details?.email || session.customer_email || "",
      name: session.customer_details?.name || metadata.shippingName || "",
      phone: session.customer_details?.phone || metadata.shippingPhone || "",
    },
    shipping: {
      deliveryMethod: metadata.deliveryMethod || "boxnow",
      name: metadata.shippingName || session.customer_details?.name || "",
      phone: metadata.shippingPhone || session.customer_details?.phone || "",
      line1: metadata.shippingAddressLine1 || "",
      addressLine1: metadata.shippingAddressLine1 || "",
      line2: metadata.shippingAddressLine2 || "",
      addressLine2: metadata.shippingAddressLine2 || "",
      city: metadata.shippingCity || "",
      region: metadata.shippingRegion || "",
      postal: metadata.shippingPostalCode || "",
      postalCode: metadata.shippingPostalCode || "",
      country: metadata.shippingCountry || "Greece",
      cashOnDelivery: metadata.cashOnDelivery === "true",
      boxNow: {
        id: metadata.boxnowLockerId || "",
        name: metadata.boxnowLockerName || "",
        postalCode: metadata.boxnowLockerPostalCode || "",
        addressLine1: metadata.boxnowLockerAddressLine1 || "",
        addressLine2: metadata.boxnowLockerAddressLine2 || "",
        lat: metadata.boxnowLockerLat || "",
        lng: metadata.boxnowLockerLng || "",
      },
      acsPoint: metadata.acsPointId ? {
        id: metadata.acsPointId, name: metadata.acsPointName || "", street: metadata.acsPointStreet || "",
        postalCode: metadata.acsPointPostalCode || "", city: metadata.acsPointCity || "", type: metadata.acsPointType || "",
        station: metadata.acsPointStation || "", branch: metadata.acsPointBranch || "",
      } : null,
      trackingNumber: "",
      trackingUrl: "",
    },
    boxnowFee: {
      amount: Number(metadata.boxnowFeeAmount || 0),
      stripeAmount: amountShipping,
      currency: metadata.boxnowFeeCurrency || "eur",
      source: metadata.boxnowFeeSource || "",
      weightGrams: Number(metadata.boxnowWeightGrams || 0),
      parcelSize: metadata.boxnowParcelSize || "",
      parcelLabel: metadata.boxnowParcelLabel || "",
      parcelCount: Number(metadata.boxnowParcelCount || 0),
      requiredHeightCm: Number(metadata.boxnowRequiredHeightCm || 0),
      environment: metadata.boxnowEnvironment || "",
      apiBaseUrl: metadata.boxnowApiBaseUrl || "",
    },
	...(["acs", "acs_point"].includes(metadata.deliveryMethod) ? { acsFee: {
      amount: Number(metadata.acsFeeAmount || 0), currency: metadata.acsFeeCurrency || "eur",
      source: metadata.acsFeeSource || "acs_test_api", environment: metadata.acsEnvironment || "test", weightGrams: Number(metadata.acsWeightGrams || 0),
      billableWeightKg: Number(metadata.acsBillableWeightKg || 0), pickupDate: metadata.acsPickupDate || "",
      originStation: metadata.acsOriginStation || "", destinationStation: metadata.acsDestinationStation || "",
      destinationArea: metadata.acsDestinationArea || "",
    } } : {}),
    couponCode: metadata.couponCode || "",
    couponId: metadata.couponId || "",
    referralCode: normalizeReferralCode(metadata.referralCode || ""),
    attribution: orderAttributionFromMetadata(metadata),
    amountDiscount: Number(session.total_details?.amount_discount || metadata.couponDiscountCents || 0),
    metadata,
    createdAt: session.created ? Timestamp.fromMillis(session.created * 1000) : now(),
    updatedAt: now(),
  };

  await db.collection("orders").doc(id).set(order, { merge: true });
  if (order.paymentStatus === "paid") await transitionOrderInventory(id, "reserved", "stripe_payment");
  if (order.couponCode && order.amountDiscount > 0) {
    const couponSnap = await db.collection(COUPONS_COLLECTION).doc(couponDocId(order.couponCode)).get();
    if (couponSnap.exists) {
      await recordCouponRedemption({ coupon: { id: couponSnap.id, ...couponSnap.data() }, order, discountCents: order.amountDiscount });
    }
  }
  return order;
}

async function expireOtherCourierQuoteCheckouts(order, paidSession) {
  if (!order?.shippingQuote || !paidSession?.id || paidSession.payment_status !== 'paid') return;
  const stripe = stripeClient(stripeSecretForMode(paidSession.livemode === true ? 'live' : 'test'));
  const alternatives = new Set([
    String(order.shippingQuote.checkoutSessionId || '').trim(),
    String(order.shippingQuote.boxNowCheckoutSessionId || '').trim(),
  ].filter(id => id && id !== paidSession.id));
  for (const sessionId of alternatives) {
    try {
      await stripe.checkout.sessions.expire(sessionId);
    } catch (err) {
      logger.info('Unused courier quote checkout could not be expired after payment', {
        orderId: order.id,
        paidSessionId: paidSession.id,
        checkoutSessionId: sessionId,
        message: err.message || 'Expire failed',
      });
    }
  }
}

async function upsertOrderFromPaymentIntent(intent) {
  const productsMap = await getProductsMap({ includeInactive: true });
  const metadata = intent.metadata || {};
  const sessionLike = { metadata, currency: intent.currency || "eur" };
  const items = parseSessionCart(sessionLike, productsMap);
  const id = metadata.stripeSessionId || intent.id;
  const orderNumber = publicOrderId(metadata) || generateOrderNumber();
	const amountShipping = Number(["acs", "acs_point"].includes(metadata.deliveryMethod) ? metadata.acsFeeAmount : metadata.boxnowFeeAmount || 0);
  const amountSubtotal = orderItemsSubtotal({ items }) || Math.max(0, Number(intent.amount || 0) - amountShipping);
  const order = {
    id,
    orderNumber,
    uid: metadata.uid || "guest",
    stripeMode: metadata.stripeMode || "",
    stripeSessionId: metadata.stripeSessionId || "",
    stripePaymentIntentId: intent.id,
    paymentMethod: metadata.paymentMethod || "card",
    status: "payment_failed",
    fulfillmentStatus: "new",
    language: String(metadata.language || "en").trim().toLowerCase() === "el" ? "el" : "en",
    paymentStatus: "failed",
    amountTotal: Number(intent.amount || 0),
    amountSubtotal,
    amountShipping,
    currency: intent.currency || "eur",
    items,
    customer: {
      email: intent.receipt_email || metadata.customerEmail || "",
      name: metadata.shippingName || "",
      phone: metadata.shippingPhone || "",
    },
    shipping: {
      deliveryMethod: metadata.deliveryMethod || "boxnow",
      name: metadata.shippingName || "",
      phone: metadata.shippingPhone || "",
      line1: metadata.shippingAddressLine1 || "",
      addressLine1: metadata.shippingAddressLine1 || "",
      line2: metadata.shippingAddressLine2 || "",
      addressLine2: metadata.shippingAddressLine2 || "",
      city: metadata.shippingCity || "",
      region: metadata.shippingRegion || "",
      postal: metadata.shippingPostalCode || "",
      postalCode: metadata.shippingPostalCode || "",
      country: metadata.shippingCountry || "Greece",
      cashOnDelivery: metadata.cashOnDelivery === "true",
      boxNow: {
        id: metadata.boxnowLockerId || "",
        name: metadata.boxnowLockerName || "",
        postalCode: metadata.boxnowLockerPostalCode || "",
        addressLine1: metadata.boxnowLockerAddressLine1 || "",
        addressLine2: metadata.boxnowLockerAddressLine2 || "",
        lat: metadata.boxnowLockerLat || "",
        lng: metadata.boxnowLockerLng || "",
      },
      acsPoint: metadata.acsPointId ? {
        id: metadata.acsPointId, name: metadata.acsPointName || "", street: metadata.acsPointStreet || "",
        postalCode: metadata.acsPointPostalCode || "", city: metadata.acsPointCity || "", type: metadata.acsPointType || "",
        station: metadata.acsPointStation || "", branch: metadata.acsPointBranch || "",
      } : null,
      trackingNumber: "",
      trackingUrl: "",
    },
    boxnowFee: {
      amount: amountShipping,
      stripeAmount: amountShipping,
      currency: metadata.boxnowFeeCurrency || "eur",
      source: metadata.boxnowFeeSource || "",
      weightGrams: Number(metadata.boxnowWeightGrams || 0),
      parcelSize: metadata.boxnowParcelSize || "",
      parcelLabel: metadata.boxnowParcelLabel || "",
      parcelCount: Number(metadata.boxnowParcelCount || 0),
      requiredHeightCm: Number(metadata.boxnowRequiredHeightCm || 0),
      environment: metadata.boxnowEnvironment || "",
      apiBaseUrl: metadata.boxnowApiBaseUrl || "",
    },
	...(["acs", "acs_point"].includes(metadata.deliveryMethod) ? { acsFee: {
      amount: Number(metadata.acsFeeAmount || 0), currency: metadata.acsFeeCurrency || "eur",
      source: metadata.acsFeeSource || "acs_test_api", environment: metadata.acsEnvironment || "test", weightGrams: Number(metadata.acsWeightGrams || 0),
      billableWeightKg: Number(metadata.acsBillableWeightKg || 0), pickupDate: metadata.acsPickupDate || "",
      originStation: metadata.acsOriginStation || "", destinationStation: metadata.acsDestinationStation || "",
      destinationArea: metadata.acsDestinationArea || "",
    } } : {}),
    couponCode: metadata.couponCode || "",
    couponId: metadata.couponId || "",
    referralCode: normalizeReferralCode(metadata.referralCode || ""),
    attribution: orderAttributionFromMetadata(metadata),
    metadata,
    createdAt: intent.created ? Timestamp.fromMillis(intent.created * 1000) : now(),
    updatedAt: now(),
  };

  await db.collection("orders").doc(id).set(order, { merge: true });
  return order;
}

function formatMoney(amount, currency = "eur") {
  const value = Number(amount || 0) / 100;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: String(currency || "eur").toUpperCase(),
  }).format(value);
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function notificationTitle(type) {
  if (type === "cash_on_delivery_order") return "Cash on delivery order";
  if (type === "courier_quote_order") return "Courier shipping quote requested";
  return type === "purchase_failed" ? "Purchase failed" : "Purchase complete";
}

function orderLines(order) {
  const items = Array.isArray(order.items) ? order.items : [];
  if (!items.length) return ["No cart items were available on this event."];
  return items.map((item) => {
    const total = formatMoney(item.totalAmount, item.currency || order.currency);
    return `${item.quantity} x ${item.name || item.id} - ${total}`;
  });
}

function orderItemsSubtotal(order = {}) {
  const items = Array.isArray(order.items) ? order.items : [];
  return items.reduce((sum, item = {}) => {
    const totalAmount = Number(item.totalAmount);
    if (Number.isFinite(totalAmount) && totalAmount > 0) return sum + totalAmount;
    const unitAmount = Number(item.unitAmount || 0);
    const quantity = Math.max(1, Number(item.quantity || 1));
    return sum + (unitAmount * quantity);
  }, 0);
}

function orderPricing(order = {}) {
  const itemSubtotal = orderItemsSubtotal(order);
  const storedSubtotal = Number(order.amountSubtotal || 0);
  const shipping = Number(order.amountShipping || order.acsFee?.amount || order.boxnowFee?.amount || 0);
  const storedTotal = Number(order.amountTotal || 0);
  const subtotal = itemSubtotal > 0 ? itemSubtotal : (
    storedSubtotal > 0 && !(shipping > 0 && storedSubtotal === storedTotal)
      ? storedSubtotal
      : Math.max(0, storedTotal - shipping)
  );
  const total = storedTotal > 0 ? storedTotal : subtotal + shipping;
  const discount = Math.max(0, subtotal + shipping - total);
  return { subtotal, shipping, discount, total };
}

function millisFromTimestamp(value) {
  if (!value) return 0;
  if (typeof value.toMillis === "function") return value.toMillis();
  if (value._seconds) return Number(value._seconds || 0) * 1000;
  if (value.seconds) return Number(value.seconds || 0) * 1000;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function analyticsDayKey(value = new Date()) {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 10);
}

function analyticsSafeString(value = "", max = 240) {
  return String(value || "").trim().slice(0, max);
}

function sanitizeAnalyticsEvent(input = {}) {
  const event = analyticsSafeString(input.event || input.name || "", 80)
    .toLowerCase()
    .replace(/[^a-z0-9_:-]/g, "_");
  if (!event) throw Object.assign(new Error("Missing analytics event"), { status: 400 });
  const sessionId = analyticsSafeString(input.sessionId || "", 120).replace(/[^a-zA-Z0-9_-]/g, "");
  if (!sessionId) throw Object.assign(new Error("Missing analytics session"), { status: 400 });
  const props = input.props && typeof input.props === "object" ? input.props : {};
  const cleanProps = {};
  for (const [key, value] of Object.entries(props).slice(0, 30)) {
    const cleanKey = analyticsSafeString(key, 60).replace(/[^a-zA-Z0-9_-]/g, "_");
    if (!cleanKey) continue;
    if (typeof value === "number" || typeof value === "boolean") {
      cleanProps[cleanKey] = value;
    } else if (value == null) {
      cleanProps[cleanKey] = "";
    } else {
      cleanProps[cleanKey] = analyticsSafeString(value, 300);
    }
  }
  return {
    event,
    sessionId,
    page: analyticsSafeString(input.page || "/", 180),
    path: analyticsSafeString(input.path || "", 180),
    referrer: analyticsSafeString(input.referrer || "", 300),
    attribution: {
      source: analyticsSafeString(input.attribution?.source || "", 120),
      medium: analyticsSafeString(input.attribution?.medium || "", 120),
      campaign: analyticsSafeString(input.attribution?.campaign || "", 180),
      content: analyticsSafeString(input.attribution?.content || "", 180),
      term: analyticsSafeString(input.attribution?.term || "", 180),
      clickId: analyticsSafeString(input.attribution?.clickId || "", 300),
      landingPage: analyticsSafeString(input.attribution?.landingPage || "", 300),
    },
    language: analyticsSafeString(input.language || "", 20),
    device: analyticsSafeString(input.device || "", 40),
    props: cleanProps,
  };
}

function addAnalyticsBreakdown(map, key, count = 1) {
  const label = analyticsSafeString(key || "Unknown", 160) || "Unknown";
  map.set(label, (map.get(label) || 0) + Number(count || 0));
}

function analyticsMapRows(map, limit = 12) {
  return [...map.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => Number(b.count || 0) - Number(a.count || 0) || a.label.localeCompare(b.label))
    .slice(0, limit);
}

function customerKeyForOrder(order = {}) {
  const uid = String(order.uid || "").trim();
  if (uid && uid !== "guest") return `uid:${uid}`;
  const email = String(order.customer?.email || "").trim().toLowerCase();
  return email ? `email:${email}` : "";
}

function publicOrderSummary(order = {}) {
  return {
    id: order.id || "",
    orderNumber: publicOrderId(order),
    status: order.status || "",
    fulfillmentStatus: order.fulfillmentStatus || "",
    amountTotal: Number(order.amountTotal || 0),
    currency: order.currency || "eur",
    createdAt: order.createdAt || null,
  };
}

function publicOrderMapLocation(order = {}) {
  const shipping = order.shipping && typeof order.shipping === "object" ? order.shipping : {};
  const method = String(shipping.deliveryMethod || "").trim().toLowerCase();
  const pickup = method === "boxnow"
    ? (shipping.boxNow && typeof shipping.boxNow === "object" ? shipping.boxNow : {})
    : method === "acs_point"
      ? (shipping.acsPoint && typeof shipping.acsPoint === "object" ? shipping.acsPoint : {})
      : {};
  const rawLat = pickup.lat ?? shipping.lat;
  const rawLng = pickup.lng ?? pickup.lon ?? shipping.lng ?? shipping.lon;
  const lat = Number(rawLat);
  const lng = Number(rawLng);
  const hasCoordinates = String(rawLat ?? "").trim() !== "" && String(rawLng ?? "").trim() !== "" &&
    Number.isFinite(lat) && Number.isFinite(lng) && lat >= 34 && lat <= 42.5 && lng >= 19 && lng <= 30;
  const postalCode = String(pickup.postalCode || shipping.postalCode || shipping.postal || shipping.zip || "").trim().slice(0, 20);
  const city = String(pickup.city || pickup.area || shipping.city || shipping.region || "").trim().slice(0, 120);
  const country = String(pickup.country || shipping.country || "Greece").trim().slice(0, 80) || "Greece";
  const pickupName = String(pickup.name || "").trim().slice(0, 180);
  const locality = postalCode || city ? [postalCode, city, country].filter(Boolean).join(", ") : "";
  if (!hasCoordinates && !locality) return null;
  return {
    deliveryMethod: method || "courier",
    label: pickupName || [postalCode, city].filter(Boolean).join(" ") || country,
    locality,
    lat: hasCoordinates ? lat : null,
    lng: hasCoordinates ? lng : null,
    createdAt: order.createdAt || null,
  };
}

function mergeCustomerOrder(customer, order = {}) {
  const customerInfo = order.customer || {};
  const shipping = order.shipping || {};
  const email = String(customerInfo.email || "").trim();
  const name = String(customerInfo.name || "").trim();
  const phone = String(customerInfo.phone || shipping.phone || "").trim();
  const createdAtMs = millisFromTimestamp(order.createdAt);
  const total = Number(order.amountTotal || 0);
  const status = String(order.status || "").trim().toLowerCase();
  const paymentStatus = String(order.paymentStatus || "").trim().toLowerCase();
  const paidStatuses = new Set(["paid", "complete", "succeeded"]);
  const isPaid = paymentStatus
    ? paidStatuses.has(paymentStatus)
    : paidStatuses.has(status);

  if (email && !customer.email) customer.email = email;
  if (name && !customer.name) customer.name = name;
  if (phone && !customer.phone) customer.phone = phone;
  if (shipping && Object.keys(shipping).length && (!customer.shipping || createdAtMs >= customer.lastOrderAtMs)) {
    const existingShipping = customer.shipping && typeof customer.shipping === "object" ? customer.shipping : {};
    const existingBoxNow = existingShipping.boxNow && typeof existingShipping.boxNow === "object" ? existingShipping.boxNow : {};
    const orderBoxNow = shipping.boxNow && typeof shipping.boxNow === "object" ? shipping.boxNow : {};
    const savedShippingValue = (...keys) => {
      for (const key of keys) {
        if (String(existingShipping[key] || "").trim()) return existingShipping[key];
      }
      for (const key of keys) {
        if (String(shipping[key] || "").trim()) return shipping[key];
      }
      return "";
    };
    customer.shipping = {
      ...existingShipping,
      ...shipping,
      addressLine1: savedShippingValue("addressLine1", "line1", "address"),
      line1: savedShippingValue("line1", "addressLine1", "address"),
      addressLine2: savedShippingValue("addressLine2", "line2"),
      line2: savedShippingValue("line2", "addressLine2"),
      postalCode: savedShippingValue("postalCode", "postal", "zip"),
      postal: savedShippingValue("postal", "postalCode", "zip"),
      city: savedShippingValue("city"),
      region: savedShippingValue("region"),
      country: savedShippingValue("country"),
      boxNow: {
        ...existingBoxNow,
        ...orderBoxNow,
      },
    };
  }
  customer.orderCount += 1;
  if (isPaid) {
    customer.totalSpent += total;
  }
  if (createdAtMs > customer.lastOrderAtMs) {
    customer.lastOrderAtMs = createdAtMs;
    customer.lastOrderAt = order.createdAt || null;
  }
  customer.recentOrders.push(publicOrderSummary(order));
}

function publicCustomerFromDoc(doc) {
  const data = doc.data() || {};
  return {
    key: `uid:${doc.id}`,
    uid: doc.id,
    alternateUids: [],
    email: data.email || data.emailLower || "",
    name: data.name || data.displayName || "",
    phone: data.phone || "",
    shipping: data.shipping && typeof data.shipping === "object"
      ? normalizeCustomerShipping(data.shipping)
      : null,
    notes: data.notes || "",
    tags: Array.isArray(data.tags) ? data.tags : [],
    creatorCollaborator: data.creatorCollaborator === true,
    collaborationId: data.collaborationId || "",
    createdAt: data.createdAt || null,
    updatedAt: data.updatedAt || null,
    orderCount: 0,
    totalSpent: 0,
    currency: "eur",
    lastOrderAt: null,
    lastOrderAtMs: 0,
    recentOrders: [],
  };
}

function mergeCustomerProfile(target, source = {}) {
  if (!target || !source || target === source) return target;
  const sourceUid = String(source.uid || "").trim();
  if (sourceUid && sourceUid !== target.uid) {
    const alternateUids = new Set(Array.isArray(target.alternateUids) ? target.alternateUids : []);
    alternateUids.add(sourceUid);
    target.alternateUids = Array.from(alternateUids);
  }
  if (!target.email && source.email) target.email = source.email;
  if (!target.name && source.name) target.name = source.name;
  if (!target.phone && source.phone) target.phone = source.phone;
  if (!target.shipping && source.shipping) target.shipping = source.shipping;
  if (!target.notes && source.notes) target.notes = source.notes;
  target.creatorCollaborator = target.creatorCollaborator === true || source.creatorCollaborator === true;
  if (!target.collaborationId && source.collaborationId) target.collaborationId = source.collaborationId;
  const tags = new Set([
    ...(Array.isArray(target.tags) ? target.tags : []),
    ...(Array.isArray(source.tags) ? source.tags : []),
  ].filter(Boolean));
  target.tags = Array.from(tags);
  if (!target.createdAt || (source.createdAt && millisFromTimestamp(source.createdAt) < millisFromTimestamp(target.createdAt))) {
    target.createdAt = source.createdAt;
  }
  if (!target.updatedAt || (source.updatedAt && millisFromTimestamp(source.updatedAt) > millisFromTimestamp(target.updatedAt))) {
    target.updatedAt = source.updatedAt;
  }
  return target;
}

function validEmailAddress(value = "") {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || "").trim());
}

function textToBasicHtml(text = "") {
  return escapeHtml(text)
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n")
    .map(line => line || " ")
    .join("<br>\n");
}

function customerEmailTemplateValue(value = "", customer = {}, context = {}) {
  const language = String(context.language || "en").trim().toLowerCase() === "el" ? "el" : "en";
  const placeholders = sanitizeEmailPlaceholderSettings(context.placeholders || {});
  const customerName = String(customer.name || "").trim();
  const greetingTemplate = customerName ? placeholders.greeting[language] : placeholders.greetingNoName[language];
  const replacements = {
    greeting: greetingTemplate.replace(/\{customerName\}/g, customerName),
    customerName,
    customerEmail: customer.email || "",
    customerPhone: customer.phone || "",
    coupon: context.coupon || "",
    grubz_url: GRUBZ_URL,
    feedback_url: context.feedbackUrl || `${GRUBZ_URL}/feedback/`,
    unsubscribe_url: context.unsubscribeUrl || "",
  };
  return String(value || "").replace(/\{(greeting|customerName|customerEmail|customerPhone|coupon|grubz_url|feedback_url|unsubscribe_url)\}/g, (_, key) => replacements[key] || "");
}

function customerEmailTemplateHtml(value = "", customer = {}, context = {}) {
  const language = String(context.language || "en").trim().toLowerCase() === "el" ? "el" : "en";
  const placeholders = sanitizeEmailPlaceholderSettings(context.placeholders || {});
  const customerName = String(customer.name || "").trim();
  const greetingTemplate = customerName ? placeholders.greeting[language] : placeholders.greetingNoName[language];
  const replacements = {
    greeting: greetingTemplate.replace(/\{customerName\}/g, customerName),
    customerName,
    customerEmail: customer.email || "",
    customerPhone: customer.phone || "",
    coupon: context.coupon || "",
    grubz_url: GRUBZ_URL,
    feedback_url: context.feedbackUrl || `${GRUBZ_URL}/feedback/`,
    unsubscribe_url: context.unsubscribeUrl || "",
  };
  const html = String(value || "").replace(/\{(greeting|customerName|customerEmail|customerPhone|coupon|grubz_url|feedback_url|unsubscribe_url)\}/g, (_, key) => {
    const escaped = escapeHtml(replacements[key] || "");
    return (key === "coupon" || key === "orderNumber") && escaped ? `<strong>${escaped}</strong>` : escaped;
  });
  return html
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n")
    .map(line => line || " ")
    .join("<br>\n");
}

function sanitizeNewsletterHtml(value = "") {
  const allowed = new Set(["p", "div", "br", "hr", "h1", "h2", "h3", "strong", "b", "em", "i", "u", "ul", "ol", "li", "a", "blockquote"]);
  const styles = {
    p: "margin:0 0 14px;line-height:1.6",
    h1: "margin:0 0 18px;font-size:28px;line-height:1.2;font-weight:800;color:#18181b",
    h2: "margin:22px 0 10px;font-size:22px;line-height:1.25;font-weight:800;color:#18181b",
    h3: "margin:18px 0 8px;font-size:18px;line-height:1.3;font-weight:700;color:#18181b",
    ul: "margin:0 0 16px;padding-left:24px",
    ol: "margin:0 0 16px;padding-left:24px",
    li: "margin:0 0 7px;line-height:1.55",
    blockquote: "margin:16px 0;padding:10px 14px;border-left:3px solid #d4d4d8;color:#52525b",
    a: "color:#256643;text-decoration:underline",
    hr: "border:0;border-top:1px solid #e4e4e7;margin:20px 0",
  };
  const withoutActiveContent = String(value || "")
    .slice(0, 30000)
    .replace(/<!--([\s\S]*?)-->/g, "")
    .replace(/<(script|style|iframe|object|embed|svg|math)[^>]*>[\s\S]*?<\/\1\s*>/gi, "");
  return withoutActiveContent.replace(/<\/?([a-z0-9]+)([^>]*)>/gi, (tag, rawName, rawAttributes) => {
    const rawTagName = rawName.toLowerCase();
    const name = rawTagName === "div" ? "p" : rawTagName;
    if (!allowed.has(rawTagName)) return "";
    if (/^<\//.test(tag)) return name === "br" || name === "hr" ? "" : `</${name}>`;
    if (name === "br") return "<br>";
    if (name === "hr") return `<hr style="${styles.hr}">`;
    let attributes = styles[name] ? ` style="${styles[name]}"` : "";
    if (name === "a") {
      const hrefMatch = rawAttributes.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      const href = String(hrefMatch?.[1] || hrefMatch?.[2] || hrefMatch?.[3] || "").trim();
      if (/^(https?:\/\/|mailto:|\{(?:grubz_url|unsubscribe_url)\})/i.test(href)) {
        attributes += ` href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer"`;
      }
    }
    return `<${name}${attributes}>`;
  });
}

function customerNewsletterHtml(value = "", customer = {}, context = {}) {
  const sanitized = sanitizeNewsletterHtml(value);
  const language = String(context.language || "en").trim().toLowerCase() === "el" ? "el" : "en";
  const placeholders = sanitizeEmailPlaceholderSettings(context.placeholders || {});
  const customerName = String(customer.name || "").trim();
  const greetingTemplate = customerName ? placeholders.greeting[language] : placeholders.greetingNoName[language];
  const replacements = {
    greeting: greetingTemplate.replace(/\{customerName\}/g, customerName),
    customerName,
    customerEmail: customer.email || "",
    customerPhone: customer.phone || "",
    coupon: context.coupon || "",
    grubz_url: GRUBZ_URL,
    feedback_url: context.feedbackUrl || `${GRUBZ_URL}/feedback/`,
    unsubscribe_url: context.unsubscribeUrl || "",
  };
  return sanitized.replace(/\{(greeting|customerName|customerEmail|customerPhone|coupon|grubz_url|feedback_url|unsubscribe_url)\}/g, (_, key) => {
    const escaped = escapeHtml(replacements[key] || "");
    return key === "coupon" && escaped ? `<strong>${escaped}</strong>` : escaped;
  });
}

function containsCouponPlaceholder(value = "") {
  return /\{\s*coupon\s*\}/i.test(String(value || ""));
}

function containsOrderOnlyPlaceholder(value = "") {
  return /\{\s*(orderNumber|status|previousStatus|fulfillmentStatus|previousFulfillmentStatus|trackingNumber|trackingUrl|shippingDate|total|boxNowLocker|orderDetails)\s*\}/i.test(String(value || ""));
}

async function sendBulkCustomerEmail({ adminUser, recipients, subject, body, coupon, language, testOnly = false }) {
  const cleanSubject = String(subject || "").trim().slice(0, 180);
  const cleanBody = String(body || "").trim().slice(0, 12000);
  const couponCode = normalizeCouponCode(coupon || "").slice(0, 80);
  const emailLanguage = String(language || "en").trim().toLowerCase() === "el" ? "el" : "en";
  if (!cleanSubject) throw Object.assign(new Error("Enter an email subject."), { status: 400 });
  if (!cleanBody) throw Object.assign(new Error("Enter an email message."), { status: 400 });
  if (containsCouponPlaceholder(cleanBody) && !couponCode) {
    throw Object.assign(new Error("Select a coupon or remove the {coupon} placeholder before sending."), { status: 400 });
  }
  if (containsOrderOnlyPlaceholder(`${cleanSubject}\n${cleanBody}`)) {
    throw Object.assign(new Error("Customer emails cannot use order placeholders. Choose a customer template or remove order placeholders."), { status: 400 });
  }
  if (!Array.isArray(recipients) || !recipients.length) {
    throw Object.assign(new Error("Choose at least one customer with an email address."), { status: 400 });
  }

  const uniqueRecipients = [];
  const seen = new Set();
  for (const item of recipients) {
    const email = normalizedEmail(item?.email || "");
    if (!email || seen.has(email) || !validEmailAddress(email)) continue;
    seen.add(email);
    uniqueRecipients.push({
      email,
      name: String(item?.name || "").trim().slice(0, 180),
      phone: String(item?.phone || "").trim().slice(0, 80),
      key: String(item?.key || "").trim().slice(0, 240),
      uid: String(item?.uid || "").trim().slice(0, 128),
    });
  }

  if (!uniqueRecipients.length) {
    throw Object.assign(new Error("Choose at least one customer with a valid email address."), { status: 400 });
  }
  if (uniqueRecipients.length > 250) {
    throw Object.assign(new Error("Send to 250 customers or fewer at once."), { status: 400 });
  }

  const batchRef = db.collection("bulkCustomerEmails").doc();
  const from = secretValue(ORDER_NOTIFICATION_FROM, defaultNotificationFrom());
  const emailSettings = await getOrderEmailSettings();
  const deliveryTestMode = testOnly === true || BULK_CUSTOMER_EMAIL_TEST_MODE;
  const deliveryRecipients = deliveryTestMode ? uniqueRecipients.slice(0, 1) : uniqueRecipients;
  await batchRef.set({
    subject: cleanSubject,
    coupon: couponCode,
    language: emailLanguage,
    recipientCount: deliveryRecipients.length,
    recipients: deliveryRecipients.map(({ email, name, key, uid }) => ({ email, name, key, uid })),
    testOnly: deliveryTestMode,
    status: "sending",
    createdAt: now(),
    createdBy: adminUser.uid || "",
    createdByEmail: adminUser.email || "",
  });

  const results = [];
  let monitoringBccSent = false;
  for (const recipient of deliveryRecipients) {
    try {
      const context = { coupon: couponCode, language: emailLanguage, placeholders: emailSettings.placeholders };
      const personalizedSubject = customerEmailTemplateValue(cleanSubject, recipient, context);
      const personalizedText = customerEmailTemplateValue(cleanBody, recipient, context);
      const personalizedHtml = customerEmailTemplateHtml(cleanBody, recipient, context);
      const testModeSubject = deliveryTestMode
        ? `[TEST for ${recipient.email}] ${personalizedSubject}`
        : personalizedSubject;
      const to = deliveryTestMode ? GRUBZ_INFO_EMAIL : recipient.email;
      const bcc = !deliveryTestMode && !monitoringBccSent ? GRUBZ_INFO_EMAIL : undefined;
      const result = await sendEmail({
        to,
        from,
        bcc,
        language: emailLanguage,
        subject: testModeSubject,
        text: personalizedText,
        html: personalizedHtml,
      });
      if (result.skipped) throw new Error(result.reason || "Email skipped");
      if (bcc) monitoringBccSent = true;
      results.push({
        email: recipient.email,
        deliveredTo: to,
        monitoringBcc: Boolean(bcc),
        testMode: deliveryTestMode,
        ok: !result.skipped,
        skipped: Boolean(result.skipped),
        reason: result.reason || "",
        messageId: result.messageId || "",
      });
    } catch (err) {
      results.push({
        email: recipient.email,
        ok: false,
        error: err.message || "Email failed",
      });
    }
  }

  const sent = results.filter(item => item.ok).length;
  const skipped = results.filter(item => item.skipped).length;
  const failed = results.length - sent - skipped;
  await batchRef.set({
    status: failed ? "partial" : skipped && !sent ? "skipped" : "sent",
    sent,
    skipped,
    failed,
    results,
    updatedAt: now(),
    sentAt: sent ? now() : null,
  }, { merge: true });

  return { ok: failed === 0, id: batchRef.id, sent, skipped, failed, results };
}

function newsletterSubscriberId(email = "") {
  return createHash("sha256").update(normalizedEmail(email)).digest("hex");
}

function newsletterPublicBaseUrl(req = null) {
  const origin = String(req?.get?.("origin") || "").trim().replace(/\/+$/, "");
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) return origin;
  const forwardedHost = String(req?.get?.("x-forwarded-host") || req?.get?.("host") || "").split(",")[0].trim();
  if (/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(forwardedHost)) {
    const protocol = String(req?.get?.("x-forwarded-proto") || "http").split(",")[0].trim() === "https" ? "https" : "http";
    return `${protocol}://${forwardedHost}`;
  }
  return GRUBZ_URL;
}

function newsletterUnsubscribeUrl(token = "", publicBaseUrl = GRUBZ_URL) {
  return `${String(publicBaseUrl || GRUBZ_URL).replace(/\/+$/, "")}/api/newsletter?action=unsubscribe&token=${encodeURIComponent(String(token || ""))}`;
}

function newsletterFromAddress() {
  const configured = secretValue(ORDER_NOTIFICATION_FROM, defaultNotificationFrom());
  const address = emailAddressFromHeader(configured) || secretValue(SMTP_USER) || GRUBZ_INFO_EMAIL;
  return `GRUBZ Newsletter <${address}>`;
}

function publicNewsletterSubscriber(doc) {
  const data = doc.data ? doc.data() : doc;
  return {
    id: doc.id || "",
    email: normalizedEmail(data.email || ""),
    name: String(data.name || ""),
    language: String(data.language || "en") === "el" ? "el" : "en",
    status: data.status === "subscribed" ? "subscribed" : "unsubscribed",
    source: String(data.source || ""),
    subscribedAt: data.subscribedAt || null,
    unsubscribedAt: data.unsubscribedAt || null,
    updatedAt: data.updatedAt || null,
  };
}

async function newsletterImageAttachment(rawImageUrl = "") {
  const dataMatch = String(rawImageUrl || "").match(/^data:(image\/(?:png|jpe?g|webp));base64,([a-z0-9+/=]+)$/i);
  if (dataMatch) {
    return {
      content: Buffer.from(dataMatch[2], "base64"),
      contentType: dataMatch[1].toLowerCase() === "image/jpg" ? "image/jpeg" : dataMatch[1].toLowerCase(),
    };
  }
  if (!/^https:\/\//i.test(String(rawImageUrl || ""))) return null;
  const parsedUrl = new URL(String(rawImageUrl));
  let storageBucket = "";
  let storagePath = "";
  if (parsedUrl.hostname === "storage.googleapis.com") {
    const parts = parsedUrl.pathname.split("/").filter(Boolean).map(decodeURIComponent);
    storageBucket = parts.shift() || "";
    storagePath = parts.join("/");
  } else if (parsedUrl.hostname === "firebasestorage.googleapis.com") {
    const match = parsedUrl.pathname.match(/^\/v0\/b\/([^/]+)\/o\/(.+)$/);
    if (match) {
      storageBucket = decodeURIComponent(match[1]);
      storagePath = decodeURIComponent(match[2]);
    }
  }
  if (storageBucket && storagePath) {
    const file = getStorage().bucket(storageBucket).file(storagePath);
    const [[metadata], [content]] = await Promise.all([file.getMetadata(), file.download()]);
    const contentType = String(metadata.contentType || "").toLowerCase();
    if (!/^image\/(?:png|jpeg|jpg|webp)$/.test(contentType)) throw new Error("Newsletter image is not a supported image.");
    if (!content.length) throw new Error("Newsletter image is empty.");
    if (content.length > 5 * 1024 * 1024) throw new Error("Newsletter image must be smaller than 5 MB.");
    return { content, contentType: contentType === "image/jpg" ? "image/jpeg" : contentType };
  }
  const response = await fetch(String(rawImageUrl), {
    redirect: "follow",
    signal: AbortSignal.timeout(15000),
    headers: { "user-agent": "GRUBZ Newsletter Image/1.0" },
  });
  if (!response.ok) throw new Error(`Newsletter image could not be downloaded (${response.status}).`);
  const contentType = String(response.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (!/^image\/(?:png|jpeg|jpg|webp)$/.test(contentType)) throw new Error("Newsletter image URL did not return a supported image.");
  const content = Buffer.from(await response.arrayBuffer());
  if (!content.length) throw new Error("Newsletter image is empty.");
  if (content.length > 5 * 1024 * 1024) throw new Error("Newsletter image must be smaller than 5 MB.");
  return { content, contentType: contentType === "image/jpg" ? "image/jpeg" : contentType };
}

async function sendNewsletter({ adminUser, subject, body, bodyHtml = "", coupon = "", language = "en", backgroundColor = "#ffffff", testOnly = false, confirmDuplicate = false, publicBaseUrl = GRUBZ_URL, image = {} }) {
  const cleanSubject = String(subject || "").trim().slice(0, 180);
  const cleanBody = String(body || "").trim().slice(0, 12000);
  const cleanBodyHtml = bodyHtml ? sanitizeNewsletterHtml(bodyHtml) : "";
  const couponCode = normalizeCouponCode(coupon || "").slice(0, 80);
  const emailLanguage = String(language || "en").toLowerCase() === "el" ? "el" : "en";
  const cleanBackgroundColor = /^#[0-9a-f]{6}$/i.test(String(backgroundColor || "").trim()) ? String(backgroundColor).trim().toLowerCase() : "#ffffff";
  const rawImageUrl = String(image.url || "").trim();
  const hasRemoteImage = /^https:\/\//i.test(rawImageUrl);
  const hasInlineImage = /^data:image\/(?:png|jpe?g|webp);base64,/i.test(rawImageUrl);
  const imageUrl = hasRemoteImage ? rawImageUrl.slice(0, 2000) : (hasInlineImage ? "inline:image" : "");
  const imageAlt = String(image.alt || "GRUBZ").trim().slice(0, 300) || "GRUBZ";
  const imageLink = /^https:\/\//i.test(String(image.link || "").trim()) ? String(image.link || "").trim().slice(0, 2000) : "";
  if (!cleanSubject || !cleanBody) {
    throw Object.assign(new Error("Enter a newsletter subject and message."), { status: 400 });
  }
  if (containsOrderOnlyPlaceholder(`${cleanSubject}\n${cleanBody}`)) {
    throw Object.assign(new Error("Newsletter templates cannot use order placeholders."), { status: 400 });
  }
  if (containsCouponPlaceholder(`${cleanSubject}\n${cleanBody}`) && !couponCode) {
    throw Object.assign(new Error("Select a coupon or remove the {coupon} placeholder before sending."), { status: 400 });
  }
  const contentHash = createHash("sha256")
    .update(JSON.stringify({ subject: cleanSubject, body: cleanBody, bodyHtml: cleanBodyHtml, coupon: couponCode, language: emailLanguage, backgroundColor: cleanBackgroundColor, imageUrl, imageAlt, imageLink }))
    .digest("hex");

  let recipients = [];
  if (testOnly) {
    recipients = [{
      id: "test",
      email: GRUBZ_INFO_EMAIL,
      name: "GRUBZ",
      language: emailLanguage,
      unsubscribeToken: "test",
    }];
  } else {
    const snap = await db.collection(NEWSLETTER_SUBSCRIBERS_COLLECTION)
      .where("status", "==", "subscribed")
      .limit(500)
      .get();
    recipients = snap.docs
      .map(doc => ({ id: doc.id, ...doc.data() }))
      .filter(item => validEmailAddress(item.email) && String(item.language || "en") === emailLanguage);
  }
  if (!recipients.length) {
    throw Object.assign(new Error(`No subscribed ${emailLanguage === "el" ? "Greek" : "English"} recipients found.`), { status: 400 });
  }

  if (!testOnly && !confirmDuplicate) {
    const recipientEmails = new Set(recipients.map(item => normalizedEmail(item.email)));
    const previousSnap = await db.collection(NEWSLETTER_SENDS_COLLECTION).orderBy("createdAt", "desc").limit(100).get();
    const duplicateRecipients = new Map();
    for (const doc of previousSnap.docs) {
      const previous = doc.data() || {};
      if (previous.testOnly) continue;
      const sameNewsletter = previous.contentHash
        ? previous.contentHash === contentHash
        : String(previous.subject || "").trim().toLowerCase() === cleanSubject.toLowerCase() && String(previous.language || "en") === emailLanguage;
      if (!sameNewsletter) continue;
      for (const result of Array.isArray(previous.results) ? previous.results : []) {
        const email = normalizedEmail(result.email || result.deliveredTo || "");
        if (result.ok && recipientEmails.has(email) && !duplicateRecipients.has(email)) {
          duplicateRecipients.set(email, previous.sentAt || previous.updatedAt || previous.createdAt || null);
        }
      }
    }
    if (duplicateRecipients.size) {
      throw Object.assign(new Error(`This newsletter was already sent to ${duplicateRecipients.size} selected subscriber${duplicateRecipients.size === 1 ? "" : "s"}.`), {
        status: 409,
        details: {
          code: "duplicate_newsletter_recipients",
          count: duplicateRecipients.size,
          recipients: [...duplicateRecipients.entries()].slice(0, 50).map(([email, sentAt]) => ({ email, sentAt })),
        },
      });
    }
  }

  const embeddedImage = imageUrl ? await newsletterImageAttachment(rawImageUrl) : null;

  const sendRef = db.collection(NEWSLETTER_SENDS_COLLECTION).doc();
  const from = newsletterFromAddress();
  let emailSettings;
  try {
    emailSettings = await getOrderEmailSettings();
  } catch (err) {
    if (!testOnly) throw err;
    logger.warn("Newsletter test is using default email placeholders because settings could not be loaded", { error: err.message || "settings_unavailable" });
    emailSettings = defaultOrderEmailSettings();
  }
  let historyAvailable = true;
  try {
    await sendRef.set({
    subject: cleanSubject,
    bodyText: cleanBody,
    bodyHtml: cleanBodyHtml,
    contentHash,
    language: emailLanguage,
    coupon: couponCode,
    backgroundColor: cleanBackgroundColor,
    recipientCount: recipients.length,
    testOnly,
    status: "sending",
    createdAt: now(),
    createdBy: adminUser.uid || "",
    createdByEmail: adminUser.email || "",
    image: imageUrl ? { url: hasInlineImage ? "inline:image" : imageUrl, alt: imageAlt, link: imageLink } : null,
    });
  } catch (err) {
    if (!testOnly) throw err;
    historyAvailable = false;
    logger.warn("Newsletter test history could not be started; continuing with email delivery", { error: err.message || "history_unavailable" });
  }

  const results = [];
  let archiveBccSent = false;
  for (const recipient of recipients) {
    try {
      const unsubscribeUrl = testOnly
        ? `${String(publicBaseUrl || GRUBZ_URL).replace(/\/+$/, "")}/?newsletter=unsubscribed#newsletter`
        : newsletterUnsubscribeUrl(recipient.unsubscribeToken, publicBaseUrl);
      const context = {
        language: emailLanguage,
        coupon: couponCode,
        placeholders: emailSettings.placeholders,
        unsubscribeUrl,
      };
      const personalizedSubject = customerEmailTemplateValue(cleanSubject, recipient, context);
      const imageText = embeddedImage && imageLink ? `\n\n${imageAlt}: ${imageLink}` : "";
      const personalizedText = `${customerEmailTemplateValue(cleanBody, recipient, context)}${imageText}\n\n${emailLanguage === "el" ? "Διαγραφή από το newsletter" : "Unsubscribe from this newsletter"}: ${unsubscribeUrl}`;
      let bodyHtml = cleanBodyHtml
        ? customerNewsletterHtml(cleanBodyHtml, recipient, context)
        : customerEmailTemplateHtml(cleanBody, recipient, context);
      if (embeddedImage) {
        const img = `<img src="cid:newsletter-image" alt="${escapeHtml(imageAlt)}" width="600" style="display:block;width:100%;max-width:600px;height:auto;margin:20px 0;border:0;border-radius:14px;">`;
        const imageHtml = imageLink ? `<a href="${escapeHtml(imageLink)}" style="display:block;text-decoration:none;">${img}</a>` : img;
        bodyHtml = `${imageHtml}${bodyHtml}`;
      }
      const footerLabel = emailLanguage === "el" ? "Διαγραφή από το newsletter" : "Unsubscribe from this newsletter";
      const emailContents = `${bodyHtml}<br><br><hr style="border:0;border-top:1px solid #e4e4e7"><p style="font-size:12px;color:#71717a"><a href="${escapeHtml(unsubscribeUrl)}">${footerLabel}</a></p>`;
      const personalizedHtml = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;background-color:${cleanBackgroundColor};"><tr><td align="center" style="padding:28px 16px;background-color:${cleanBackgroundColor};"><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;"><tr><td style="font-family:Arial,sans-serif;color:#18181b;">${emailContents}</td></tr></table></td></tr></table>`;
      const result = await sendEmail({
        to: recipient.email,
        from,
        bcc: !testOnly && !archiveBccSent ? GRUBZ_INFO_EMAIL : "",
        language: emailLanguage,
        subject: testOnly ? `[NEWSLETTER TEST] ${personalizedSubject}` : personalizedSubject,
        text: personalizedText,
        html: personalizedHtml,
        attachments: embeddedImage ? [{
          filename: `newsletter.${embeddedImage.contentType === "image/jpeg" ? "jpg" : embeddedImage.contentType.split("/")[1]}`,
          content: embeddedImage.content,
          contentType: embeddedImage.contentType,
          cid: "newsletter-image",
        }] : undefined,
      });
      if (result.skipped) throw new Error(result.reason || "Email skipped");
      archiveBccSent = true;
      results.push({ email: recipient.email, ok: true, messageId: result.messageId || "" });
    } catch (err) {
      logger.error("Newsletter email delivery failed", {
        recipient: recipient.email,
        code: err.code || "",
        command: err.command || "",
        responseCode: err.responseCode || null,
        response: err.response || "",
        error: err.message || "Email delivery failed",
      });
      results.push({ email: recipient.email, ok: false, error: err.message || "Email failed" });
    }
  }
  const sent = results.filter(item => item.ok).length;
  const failed = results.length - sent;
  if (historyAvailable) {
    try {
      await sendRef.set({
        status: failed ? "partial" : "sent",
        sent,
        failed,
        results,
        updatedAt: now(),
        sentAt: sent ? now() : null,
      }, { merge: true });
    } catch (err) {
      if (!testOnly) throw err;
      logger.warn("Newsletter test was delivered but its history could not be updated", { error: err.message || "history_unavailable" });
    }
  }
  return { ok: failed === 0, id: historyAvailable ? sendRef.id : "", sent, failed, results, recipientCount: recipients.length, testOnly };
}

function boxNowLines(order) {
  const shipping = order.shipping || {};
  const boxNow = shipping.boxNow || {};
  const fee = order.boxnowFee || {};
  const feeAmount = Number(fee.amount || 0);
  return [
    `Delivery method: ${shipping.deliveryMethod || "boxnow"}`,
    `Cash on delivery: ${shipping.cashOnDelivery ? "Yes" : "No"}`,
    `Recipient name: ${shipping.name || "-"}`,
    `Recipient phone: ${shipping.phone || "-"}`,
    `Locker ID: ${boxNow.id || "-"}`,
    `Locker name: ${boxNow.name || "-"}`,
    `Address line 1: ${boxNow.addressLine1 || "-"}`,
    `Address line 2: ${boxNow.addressLine2 || "-"}`,
    `Postal code: ${boxNow.postalCode || "-"}`,
    `Latitude: ${boxNow.lat || "-"}`,
    `Longitude: ${boxNow.lng || "-"}`,
    `BOX NOW fee: ${feeAmount ? formatMoney(feeAmount, fee.currency || order.currency) : "-"}`,
    `Parcel size: ${fee.parcelLabel || fee.parcelSize || "-"}`,
    `Parcel count: ${fee.parcelCount || "-"}`,
    `Fee source: ${fee.source || "-"}`,
    `Shipment weight: ${fee.weightGrams ? `${fee.weightGrams}g` : "-"}`,
  ];
}

function boxNowHtml(order) {
  return boxNowLines(order)
    .map((line) => {
      const [label, ...rest] = line.split(": ");
      return `<strong>${escapeHtml(label)}:</strong> ${escapeHtml(rest.join(": ") || "-")}`;
    })
    .join("<br>\n");
}

function orderDetailsLines(order = {}) {
  const pricing = orderPricing(order);
  const pricingLines = [
    `Subtotal: ${formatMoney(pricing.subtotal, order.currency)}`,
    `Shipping: ${formatMoney(pricing.shipping, order.currency)}`,
  ];
  if (pricing.discount > 0) {
    pricingLines.push(`Discount: -${formatMoney(pricing.discount, order.currency)}`);
  }
  pricingLines.push(`Total: ${formatMoney(pricing.total, order.currency)}`);

  return [
    "Products",
    ...orderLines(order),
    "",
    "Pricing",
    ...pricingLines,
  ];
}

function orderDetailsText(order = {}) {
  return orderDetailsLines(order).join("\n");
}

function buildOrderNotification(type, order, event) {
  const title = notificationTitle(type);
  const orderNumber = publicOrderId(order);
  const subject = `[GRUBZ] ${title}: ${orderNumber}`;
  const customer = order.customer || {};
  const itemLines = orderLines(order);
  const lockerLines = boxNowLines(order);
  const shipping = order.shipping || {};
  const courierQuote = shipping.deliveryMethod === "courier_quote";
  const deliveryLines = courierQuote ? [
    [shipping.addressLine1 || shipping.line1, shipping.addressLine2 || shipping.line2].filter(Boolean).join(", ") || "-",
    [shipping.postalCode || shipping.postal, shipping.city, shipping.region].filter(Boolean).join(", ") || "-",
    shipping.country || "Greece",
  ] : lockerLines;
  const total = formatMoney(order.amountTotal, order.currency);
  const text = [
    title,
    "",
    `Order: ${orderNumber}`,
    `Status: ${order.status || ""}`,
    `Payment status: ${order.paymentStatus || ""}`,
    `Payment method: ${order.paymentMethod || "card"}`,
    `${courierQuote ? "Products total before shipping" : "Total"}: ${total}`,
    "",
    "Customer",
    `Name: ${customer.name || "-"}`,
    `Email: ${customer.email || "-"}`,
    `Phone: ${customer.phone || "-"}`,
    "",
    courierQuote ? "Courier delivery address" : "BOX NOW locker",
    ...deliveryLines,
    "",
    "Items",
    ...itemLines,
    "",
    `Stripe session: ${order.stripeSessionId || "-"}`,
    `Stripe payment intent: ${order.stripePaymentIntentId || "-"}`,
    `Stripe event: ${event?.id || "-"} (${event?.type || "-"})`,
  ].join("\n");

  const htmlItems = itemLines.map((line) => `<li>${escapeHtml(line)}</li>`).join("");
  const html = `
    <h2>${escapeHtml(title)}</h2>
    <p><strong>Order:</strong> ${escapeHtml(orderNumber)}</p>
    <p><strong>Status:</strong> ${escapeHtml(order.status || "")}<br>
    <strong>Payment status:</strong> ${escapeHtml(order.paymentStatus || "")}<br>
    <strong>Payment method:</strong> ${escapeHtml(order.paymentMethod || "card")}<br>
    <strong>${courierQuote ? "Products total before shipping" : "Total"}:</strong> ${escapeHtml(total)}</p>
    <h3>Customer</h3>
    <p>${escapeHtml(customer.name || "-")}<br>
    ${escapeHtml(customer.email || "-")}<br>
    ${escapeHtml(customer.phone || "-")}</p>
    <h3>${courierQuote ? "Courier delivery address" : "BOX NOW locker"}</h3>
    <p>${deliveryLines.map(line => escapeHtml(line)).join("<br>\n")}</p>
    <h3>Items</h3>
    <ul>${htmlItems}</ul>
    <p><strong>Stripe session:</strong> ${escapeHtml(order.stripeSessionId || "-")}<br>
    <strong>Stripe payment intent:</strong> ${escapeHtml(order.stripePaymentIntentId || "-")}<br>
    <strong>Stripe event:</strong> ${escapeHtml(event?.id || "-")} (${escapeHtml(event?.type || "-")})</p>
  `;

  return { subject, text, html };
}

function buildCustomerSuccessNotification(order) {
  const customer = order.customer || {};
  const itemLines = orderLines(order);
  const total = formatMoney(order.amountTotal, order.currency);
  const orderNumber = publicOrderId(order);
  const subject = `GRUBZ order confirmed: ${orderNumber}`;
  const greeting = customer.name ? `Hi ${customer.name},` : "Hi,";
  const isShippingOnlyCod = order.paymentMethod === 'online_product_shipping_cod' || order.shipping?.shippingPaymentMode === 'pay_on_delivery';
  const isCod = !isShippingOnlyCod && (order.paymentMethod === "cash_on_delivery" || order.shipping?.cashOnDelivery === true);
  const intro = isShippingOnlyCod
    ? "Thanks for your order. Your product payment was successful and we are preparing your GRUBZ delivery."
    : isCod
    ? "Thanks for your order. We received it as cash on delivery and are preparing your GRUBZ delivery."
    : "Thanks for your order. Your payment was successful and we are preparing your GRUBZ delivery.";
  const amountLine = isShippingOnlyCod
    ? `Paid online: ${formatMoney(order.amountPaidOnline, order.currency)}\nShipping due to courier: ${formatMoney(order.amountDueOnDelivery, order.currency)}`
    : isCod ? `Amount due on delivery: ${total}` : `Total: ${total}`;
  const deliveryTitle = order.shipping?.deliveryMethod === 'courier_quote' ? 'Courier delivery' : 'BOX NOW locker';
  const courierDeliveryLines = [
    order.shipping?.courier ? `Courier: ${order.shipping.courier}` : '',
    [order.shipping?.addressLine1 || order.shipping?.line1, order.shipping?.addressLine2 || order.shipping?.line2].filter(Boolean).join(', '),
    [order.shipping?.postalCode || order.shipping?.postal, order.shipping?.city, order.shipping?.country].filter(Boolean).join(', '),
  ].filter(Boolean);
  const deliveryLines = deliveryTitle === 'Courier delivery' ? courierDeliveryLines : boxNowLines(order);
  const deliveryHtml = deliveryTitle === 'Courier delivery'
    ? courierDeliveryLines.map(line => escapeHtml(line)).join('<br>')
    : boxNowHtml(order);
  const text = [
    greeting,
    "",
    intro,
    "",
    `Order: ${orderNumber}`,
    amountLine,
    "",
    deliveryTitle,
    ...deliveryLines,
    "",
    "Items",
    ...itemLines,
    "",
    "We will contact you if anything else is needed.",
  ].join("\n");
  const htmlItems = itemLines.map((line) => `<li>${escapeHtml(line)}</li>`).join("");
  const html = `
    <p>${escapeHtml(greeting)}</p>
    <p>${escapeHtml(intro)}</p>
    <p><strong>Order:</strong> ${escapeHtml(orderNumber)}<br>
    ${isShippingOnlyCod
      ? `<strong>Paid online:</strong> ${escapeHtml(formatMoney(order.amountPaidOnline, order.currency))}<br><strong>Shipping due to courier:</strong> ${escapeHtml(formatMoney(order.amountDueOnDelivery, order.currency))}`
      : `<strong>${isCod ? "Amount due on delivery" : "Total"}:</strong> ${escapeHtml(total)}`}</p>
    <h3>${escapeHtml(deliveryTitle)}</h3>
    <p>${deliveryHtml}</p>
    <h3>Items</h3>
    <ul>${htmlItems}</ul>
    <p>We will contact you if anything else is needed.</p>
  `;
  return { subject, text, html, language: resolveOrderLanguage(order) };
}

function buildUserSignupNotification(user = {}) {
  const uid = user.uid || "-";
  const email = user.email || "-";
  const displayName = user.displayName || "-";
  const phoneNumber = user.phoneNumber || "-";
  const providers = Array.isArray(user.providerData)
    ? user.providerData.map(provider => provider.providerId).filter(Boolean).join(", ")
    : "";
  const createdAt = new Date().toISOString();
  const subject = `[GRUBZ] New user signup: ${email}`;
  const text = [
    "New GRUBZ user signup",
    "",
    `UID: ${uid}`,
    `Email: ${email}`,
    `Name: ${displayName}`,
    `Phone: ${phoneNumber}`,
    `Provider: ${providers || "-"}`,
    `Created: ${createdAt}`,
  ].join("\n");
  const html = `
    <h2>New GRUBZ user signup</h2>
    <p><strong>UID:</strong> ${escapeHtml(uid)}<br>
    <strong>Email:</strong> ${escapeHtml(email)}<br>
    <strong>Name:</strong> ${escapeHtml(displayName)}<br>
    <strong>Phone:</strong> ${escapeHtml(phoneNumber)}<br>
    <strong>Provider:</strong> ${escapeHtml(providers || "-")}<br>
    <strong>Created:</strong> ${escapeHtml(createdAt)}</p>
  `;
  return { subject, text, html };
}

function normalizeOrderStatus(value) {
  return String(value || "").trim().toLowerCase();
}

function orderStatusDocKey(value) {
  return normalizeOrderStatus(value).replace(/[^a-z0-9_-]+/g, "_").replace(/^_+|_+$/g, "") || "unknown";
}

function defaultOrderEmailSettings() {
  return sanitizeOrderEmailSettingsInternal({ templates: ORDER_FULFILLMENT_EMAIL_TEMPLATES }, { includeDefaults: false });
}

const DEFAULT_EMAIL_PLACEHOLDERS = {
  greeting: {
    en: "Hi {customerName},",
    el: "Γεια σου {customerName},",
  },
  greetingNoName: {
    en: "Hi,",
    el: "Γεια σου,",
  },
};

function sanitizeEmailPlaceholderSettings(input = {}, existing = {}) {
  const source = {
    ...DEFAULT_EMAIL_PLACEHOLDERS,
    ...(existing || {}),
    ...(input || {}),
  };
  const sanitizeEntry = (key, lang) => String(source[key]?.[lang] || DEFAULT_EMAIL_PLACEHOLDERS[key][lang] || "")
    .trim()
    .slice(0, 240);
  return {
    greeting: {
      en: sanitizeEntry("greeting", "en"),
      el: sanitizeEntry("greeting", "el"),
    },
    greetingNoName: {
      en: sanitizeEntry("greetingNoName", "en"),
      el: sanitizeEntry("greetingNoName", "el"),
    },
  };
}

function emailTemplateContext(template = {}) {
  const raw = String(template.templateContext || template.context || template.emailContext || "").trim().toLowerCase();
  if (raw === "customer" || raw === "order" || raw === "newsletter" || raw === "feedback") return raw;
  const status = normalizeOrderStatus(template.fulfillmentStatus || template.status || "");
  return status === "abandoned_signup" ? "customer" : "order";
}

function sanitizeOrderEmailSettings(input = {}) {
  return sanitizeOrderEmailSettingsInternal(input, { includeDefaults: true });
}

function sanitizeOrderEmailSettingsInternal(input = {}, { includeDefaults = true } = {}) {
  const templates = Array.isArray(input.templates) ? input.templates : [];
  const placeholders = sanitizeEmailPlaceholderSettings(input.placeholders || {});
  const notificationRecipientEmail = normalizedEmail(input.notificationRecipientEmail || input.receiptRecipientEmail || "");
  if (notificationRecipientEmail && !validEmailAddress(notificationRecipientEmail)) {
    throw new Error("Enter a valid system notification recipient email address");
  }
  const sanitized = templates
    .map((template = {}) => {
        const fulfillmentStatus = String(template.fulfillmentStatus || template.status || "").trim();
        const fulfillmentKey = normalizeOrderStatus(fulfillmentStatus);
        const templateContext = emailTemplateContext(template);
        const translations = {};
        const inputTranslations = template.translations && typeof template.translations === "object" ? template.translations : {};
        for (const lang of ["el"]) {
          const entry = inputTranslations[lang] && typeof inputTranslations[lang] === "object" ? inputTranslations[lang] : {};
          const subject = String(entry.subject || "").trim().slice(0, 180);
          const body = String(entry.body || "").trim().slice(0, 5000);
          if (subject && body) translations[lang] = { subject, body };
        }
        return {
          enabled: template.enabled !== false,
          templateContext,
          context: templateContext,
          fulfillmentStatus,
          fulfillmentKey,
          status: fulfillmentStatus,
          statusKey: fulfillmentKey,
          subject: String(template.subject || "").trim().slice(0, 180),
          body: String(template.body || "").trim().slice(0, 5000),
          translations,
        };
      })
    .filter(template => template.fulfillmentStatus && template.fulfillmentKey && template.subject && template.body);

  const merged = includeDefaults ? [...sanitized] : sanitized;
  if (includeDefaults) {
    for (const template of defaultOrderEmailSettings().templates) {
      const existing = merged.find(item => item.fulfillmentKey === template.fulfillmentKey && item.templateContext === template.templateContext);
      if (!existing) {
        merged.push(template);
      } else {
        existing.translations = { ...(template.translations || {}), ...(existing.translations || {}) };
      }
    }
  }

  return {
    notificationRecipientEmail,
    receiptRecipientEmail: notificationRecipientEmail,
    placeholders,
    templates: merged.slice(0, 50),
    productionUpdates: sanitizeProductionUpdateSettings(input.productionUpdates || {}),
    updatedAt: now(),
  };
}

async function getOrderEmailSettings() {
  const snap = await db.doc(ORDER_EMAIL_SETTINGS_DOC).get();
  if (!snap.exists) return defaultOrderEmailSettings();
  return sanitizeOrderEmailSettings(snap.data() || {});
}

function orderStatusTemplateVars(order = {}, previousStatus = "", previousFulfillmentStatus = previousStatus, placeholdersInput = {}) {
  const customer = order.customer || {};
  const shipping = order.shipping || {};
  const boxNow = shipping.boxNow || {};
  const language = String(order.language || order.locale || "en").trim().toLowerCase() === "el" ? "el" : "en";
  const placeholders = sanitizeEmailPlaceholderSettings(placeholdersInput || {});
  const customerName = String(customer.name || "").trim();
  const greetingTemplate = customerName ? placeholders.greeting[language] : placeholders.greetingNoName[language];
  const boxNowTracking = boxNowTrackingEntries(order.boxNowShipment?.parcelIds || shipping.trackingNumbers || []);
  const fallbackTracking = orderTrackingDetails(order);
  const trackingNumbers = boxNowTracking.length
    ? boxNowTracking.map(item => item.parcelId)
    : [fallbackTracking.trackingNumber].filter(Boolean);
  const trackingUrls = boxNowTracking.length
    ? boxNowTracking.map(item => item.trackingUrl)
    : [fallbackTracking.trackingUrl].filter(Boolean);
  return {
    orderNumber: publicOrderId(order),
    greeting: greetingTemplate.replace(/\{customerName\}/g, customerName),
    customerName,
    customerEmail: customer.email || "",
    customerPhone: customer.phone || "",
    status: order.status || "",
    previousStatus,
    fulfillmentStatus: order.fulfillmentStatus || "",
    previousFulfillmentStatus,
    trackingNumber: trackingNumbers.join(", "),
    trackingUrl: trackingUrls.join("\n"),
    shippingDate: formatOrderShippingDate(order.shippingDate || order.estimatedShippingDate || shipping.shippingDate, language),
    nextUpdateDate: formatOrderShippingDate(order.productionNextUpdateAt, language),
    total: formatMoney(order.amountTotal, order.currency),
    coupon: order.couponCode || order.metadata?.couponCode || "",
    grubz_url: GRUBZ_URL,
    feedback_url: String(order.feedbackUrl || order.feedback_url || "").trim(),
    boxNowLocker: boxNow.name || boxNow.id || "",
    orderDetails: orderDetailsText(order),
  };
}

function renderOrderTemplate(value, vars) {
  return String(value || "").replace(/\{([a-zA-Z0-9_]+)\}/g, (_match, key) => {
    return vars[key] == null ? "" : String(vars[key]);
  });
}

function removeTrailingGrubzSignoff(value) {
  return String(value || "").replace(/(?:\r?\n\s*){1,2}GRUBZ\s*$/i, "").trimEnd();
}

function plainTextToHtml(text) {
  return escapeHtml(text).replace(/\n/g, "<br>\n");
}

function renderOrderTemplateHtml(value, vars) {
  const html = String(value || "").replace(/\{([a-zA-Z0-9_]+)\}/g, (_match, key) => {
    const replacement = vars[key] == null ? "" : String(vars[key]);
    const escaped = escapeHtml(replacement);
    if (key === "feedback_url" && /^https?:\/\//i.test(replacement)) {
      return `<a href="${escaped}" style="color:#92400e;font-weight:700;">${escaped}</a>`;
    }
    return key === "coupon" && escaped ? `<strong>${escaped}</strong>` : escaped;
  });
  return html.replace(/\n/g, "<br>\n");
}

function templateContentForLanguage(template = {}, language = "en") {
	const lang = normalizeOrderLanguage(language);
  const translated = lang !== "en" ? template.translations?.[lang] : null;
  return {
    subject: String(translated?.subject || template.subject || "").replace(/\s*—\s*/g, " - "),
    body: String(translated?.body || template.body || "").replace(/\s*—\s*/g, " - "),
  };
}

function buildOrderStatusEmail(template, order, previousStatus, previousFulfillmentStatus = previousStatus, settings = {}) {
  const vars = orderStatusTemplateVars(order, previousStatus, previousFulfillmentStatus, settings.placeholders);
	const language = resolveOrderLanguage(order);
	const content = templateContentForLanguage(template, language);
  const subject = renderOrderTemplate(content.subject, vars);
  const body = removeTrailingGrubzSignoff(content.body);
  const text = renderOrderTemplate(body, vars);
  return { subject, text, html: renderOrderTemplateHtml(body, vars), language };
}

function sampleOrderForStatusTemplate(fulfillmentStatus, language = "en") {
  return {
    id: "test-order",
    orderNumber: "GRZ-TEST-123456",
    status: "paid",
    fulfillmentStatus: fulfillmentStatus || "processing",
    language: String(language || "en").trim().toLowerCase() === "el" ? "el" : "en",
    amountTotal: 4250,
    amountSubtotal: 3750,
    amountShipping: 500,
    currency: "eur",
    productionNextUpdateAt: "2026-11-07T10:00:00Z",
    customer: {
      name: "GRUBZ Test Customer",
      email: DEFAULT_NOTIFICATION_EMAIL,
      phone: "+30 210 000 0000",
    },
    shipping: {
      trackingNumber: "TEST123456",
      trackingUrl: "https://www.grubz.gr/#products",
      boxNow: {
        id: "BOXNOW-TEST",
        name: "BOX NOW Test Locker",
      },
    },
    boxnowFee: {
      amount: 500,
      currency: "eur",
      source: "boxnow-parcel-size",
      parcelLabel: "Medium",
      parcelCount: 1,
      weightGrams: 1200,
    },
    items: [
      {
        id: "happy-chicken-1kg",
        name: "Happy Chicken 1kg",
        quantity: 1,
        totalAmount: 2500,
        currency: "eur",
      },
      {
        id: "grubz-500g",
        name: "GRUBZ 500g",
        quantity: 1,
        totalAmount: 1250,
        currency: "eur",
      },
    ],
    stripeSessionId: "cs_test_123456",
    stripePaymentIntentId: "pi_test_123456",
  };
}

async function sendOrderStatusTestEmail(template, adminUser = {}, language = "en", placeholdersInput = null) {
  const sanitized = sanitizeOrderEmailSettings({ templates: [template] }).templates[0];
  if (!sanitized) throw new Error("Enter a valid email template before sending a test.");
  const emailLanguage = String(language || "en").trim().toLowerCase() === "el" ? "el" : "en";
  const from = secretValue(ORDER_NOTIFICATION_FROM, defaultNotificationFrom());
  const savedSettings = await getOrderEmailSettings();
  const settings = {
    ...savedSettings,
    placeholders: placeholdersInput
      ? sanitizeEmailPlaceholderSettings(placeholdersInput, savedSettings.placeholders)
      : savedSettings.placeholders,
  };
  const message = buildOrderStatusEmail(
    sanitized,
    sampleOrderForStatusTemplate(sanitized.fulfillmentStatus, emailLanguage),
    "paid",
    "previous_fulfillment",
    settings
  );
  const result = await sendEmail({
    to: await systemNotificationRecipientEmail(),
    from,
    subject: `[TEST] ${message.subject}`,
    text: message.text,
    html: message.html,
  });
  await db.collection("orderNotifications").doc(`order_fulfillment_test_${orderStatusDocKey(sanitized.fulfillmentStatus)}_${Date.now()}`).set({
    type: "order_fulfillment_test",
    status: result.skipped ? "skipped" : "sent",
    templateFulfillmentStatus: sanitized.fulfillmentStatus,
    language: emailLanguage,
    recipient: DEFAULT_NOTIFICATION_EMAIL,
    result,
    createdAt: now(),
    createdBy: adminUser.uid || "",
  });
  return result;
}

function alreadyExistsError(err) {
  return err?.code === 6 || err?.code === "already-exists" || /already exists/i.test(err?.message || "");
}

function defaultNotificationFrom() {
  const smtpUser = secretValue(SMTP_USER);
  return smtpUser ? `GRUBZ Orders <${smtpUser}>` : DEFAULT_NOTIFICATION_FROM;
}

function emailAddressFromHeader(value) {
  const header = String(value || "").trim();
  const match = header.match(/<([^>]+)>/);
  return String(match ? match[1] : header).trim().toLowerCase();
}

function isInfoGrubzSender(from) {
  return emailAddressFromHeader(from) === GRUBZ_INFO_EMAIL;
}

function appendGrubzSignatureToHtml(html, language = "en") {
  const body = String(html || "");
  if (!body.trim() || body.includes(GRUBZ_SIGNATURE_IMAGE_URL)) return body;
  return `${body}\n${grubzEmailSignatureHtml(language)}`;
}

function appendGrubzSignatureToText(text, language = "en") {
  const body = String(text || "");
  if (!body.trim() || /(?:^|\n)(?:GRUBZ Team|Ομάδα GRUBZ)(?:\n|$)/.test(body)) return body;
  return `${body}\n\n${grubzEmailSignatureText(language)}`;
}

async function sendEmail({ to, from, bcc, subject, text, html, attachments, language = "en" }) {
  const user = secretValue(SMTP_USER);
  const pass = secretValue(SMTP_PASS);
  if (!user || !pass) {
    logger.warn("Order email notification skipped: SMTP_USER or SMTP_PASS is not configured");
    return { skipped: true, reason: "missing_smtp_credentials" };
  }

  if (!smtpTransporter) {
    smtpTransporter = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      auth: { user, pass },
    });
  }

  const shouldAppendGrubzSignature = isInfoGrubzSender(from) || emailAddressFromHeader(user) === GRUBZ_INFO_EMAIL;
  const formattedHtml = emailMarkdownToHtml(html);
  const formattedText = emailMarkdownToPlainText(text);
  const formattedSubject = emailMarkdownToPlainText(subject);
  const signedHtml = shouldAppendGrubzSignature ? appendGrubzSignatureToHtml(formattedHtml, language) : formattedHtml;
  const signedText = shouldAppendGrubzSignature ? appendGrubzSignatureToText(formattedText, language) : formattedText;

  logger.info("Sending email", {
    to,
    bcc: bcc || "",
    from,
    subject: formattedSubject,
  });
  const info = await smtpTransporter.sendMail({
    from,
    to,
    bcc,
    subject: formattedSubject,
    text: signedText,
    html: signedHtml,
    attachments,
  });
  return {
    messageId: info.messageId || "",
    accepted: info.accepted || [],
    rejected: info.rejected || [],
  };
}

function createZipBuffer(files = []) {
  return new Promise((resolve, reject) => {
    const archive = archiver("zip", { zlib: { level: 9 } });
    const chunks = [];
    archive.on("data", chunk => chunks.push(Buffer.from(chunk)));
    archive.on("warning", err => {
      if (err.code !== "ENOENT") reject(err);
    });
    archive.on("error", reject);
    archive.on("end", () => resolve(Buffer.concat(chunks)));
    files.forEach(file => archive.append(file.content, { name: file.filename }));
    archive.finalize().catch(reject);
  });
}

async function sendOrderNotificationOnce(type, order, event, recipientOverride = "") {
  const orderId = order.id || order.stripeSessionId || order.stripePaymentIntentId || event?.id;
  const orderNumber = publicOrderId(order);
  const dedupeId =
    type === "purchase_failed" && order.stripePaymentIntentId
      ? order.stripePaymentIntentId
      : order.stripeSessionId || orderId;
  const notificationRef = db.collection("orderNotifications").doc(`${type}_${dedupeId}`);
  const notificationSnap = await notificationRef.get();
  if (notificationSnap.exists && notificationSnap.data()?.status === "sent") {
    logger.info("Order email notification already sent", { orderId, type });
    return { skipped: true, reason: "already_sent" };
  }

  await notificationRef.set({
      type,
      orderId,
      orderNumber,
      stripeSessionId: order.stripeSessionId || "",
      stripePaymentIntentId: order.stripePaymentIntentId || "",
      eventId: event?.id || "",
      eventType: event?.type || "",
      status: "sending",
      createdAt: notificationSnap.exists ? notificationSnap.data()?.createdAt || now() : now(),
      lastAttemptAt: now(),
    }, { merge: true });

  try {
    const to = String(recipientOverride || "").trim() || await systemNotificationRecipientEmail();
    const from = secretValue(ORDER_NOTIFICATION_FROM, defaultNotificationFrom());
    const message = buildOrderNotification(type, order, event);
    const result = await sendEmail({ to, from, ...message });
    await notificationRef.set({
      status: result.skipped ? "skipped" : "sent",
      subject: message.subject || "",
      bodyText: message.text || "",
      bodyHtml: message.html || "",
      result,
      updatedAt: now(),
      sentAt: result.skipped ? null : now(),
    }, { merge: true });
    return result;
  } catch (err) {
    await notificationRef.set({
      status: "failed",
      error: err.message || "Email failed",
      updatedAt: now(),
    }, { merge: true });
    throw err;
  }
}

function telegramOrderMessage(order = {}) {
  const pricing = orderPricing(order);
  const currency = String(order.currency || "eur").toUpperCase();
  const total = (Math.max(0, Number(pricing.total || order.amountTotal || 0)) / 100).toLocaleString("en-IE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const paymentMethod = order.paymentMethod === "cash_on_delivery" ? "Cash on delivery" : "Paid online";
  const customer = String(order.customer?.name || order.customer?.email || "Customer").trim();
  const orderItems = Array.isArray(order.items) ? order.items : [];
  const items = orderItems
    .slice(0, 6)
    .map(item => `${Math.max(1, Number(item.qty || item.quantity || 1))}× ${String(item.name || item.id || "Item").trim()}`)
    .join("\n");
  const extraItems = Math.max(0, orderItems.length - 6);

  return [
    "💰 New GRUBZ order",
    `${publicOrderId(order)} · ${currency} ${total}`,
    paymentMethod,
    customer,
    items,
    extraItems ? `+ ${extraItems} more item${extraItems === 1 ? "" : "s"}` : "",
    `${HOSTING_BASE}/console/`,
  ].filter(Boolean).join("\n");
}

async function sendTelegramMessage(text) {
  const token = secretValue(TELEGRAM_BOT_TOKEN);
  const chatId = secretValue(TELEGRAM_CHAT_ID);
  if (!token || !chatId) {
    logger.warn("Telegram notification skipped: credentials are not configured");
    return { skipped: true, reason: "missing_telegram_credentials" };
  }

  const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      disable_web_page_preview: true,
    }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || result.ok !== true) {
    throw new Error(`Telegram send failed (${response.status}): ${result.description || "Unknown error"}`);
  }
  return { sent: true, messageId: result.result?.message_id || null };
}

async function sendTelegramOrderNotificationOnce(order = {}, event = {}) {
  if (!secretValue(TELEGRAM_BOT_TOKEN) || !secretValue(TELEGRAM_CHAT_ID)) {
    logger.warn("Telegram order notification skipped: credentials are not configured");
    return { skipped: true, reason: "missing_telegram_credentials" };
  }

  const orderId = order.id || order.stripeSessionId || event.id;
  const dedupeId = order.stripeSessionId || orderId;
  const notificationRef = db.collection("orderNotifications").doc(`telegram_order_${orderStatusDocKey(dedupeId)}`);
  const notificationSnap = await notificationRef.get();
  if (notificationSnap.exists && ["sending", "sent"].includes(notificationSnap.data()?.status)) {
    logger.info("Telegram order notification already handled", { orderId });
    return { skipped: true, reason: "already_handled" };
  }

  await notificationRef.set({
    type: "telegram_order_complete",
    orderId,
    orderNumber: publicOrderId(order),
    eventId: event.id || "",
    eventType: event.type || "",
    status: "sending",
    createdAt: notificationSnap.exists ? notificationSnap.data()?.createdAt || now() : now(),
    lastAttemptAt: now(),
  }, { merge: true });

  try {
    const result = await sendTelegramMessage(telegramOrderMessage(order));
    await notificationRef.set({
      status: "sent",
      telegramMessageId: result.messageId || null,
      sentAt: now(),
      updatedAt: now(),
    }, { merge: true });
    return result;
  } catch (err) {
    await notificationRef.set({
      status: "failed",
      error: String(err.message || "Telegram send failed").slice(0, 500),
      updatedAt: now(),
    }, { merge: true });
    throw err;
  }
}

async function notifyTelegramOrderSafely(order, event) {
  try {
    return await sendTelegramOrderNotificationOnce(order, event);
  } catch (err) {
    logger.error("Telegram order notification failed", {
      orderId: order?.id || "",
      eventId: event?.id || "",
      message: err.message || "Telegram send failed",
    });
    return { failed: true, error: err.message || "Telegram send failed" };
  }
}

async function sendCustomerSuccessEmailOnce(order, event) {
  const customerEmail = String(order.customer?.email || "").trim();
  if (!customerEmail) {
    logger.warn("Customer success email skipped: order has no customer email", { orderId: order.id });
    return { skipped: true, reason: "missing_customer_email" };
  }

  const orderId = order.id || order.stripeSessionId || event?.id;
  const orderNumber = publicOrderId(order);
  const dedupeId = order.stripeSessionId || orderId;
  const notificationRef = db.collection("orderNotifications").doc(`customer_purchase_complete_${dedupeId}`);
  const notificationSnap = await notificationRef.get();
  if (notificationSnap.exists && notificationSnap.data()?.status === "sent") {
    logger.info("Customer success email already sent", { orderId });
    return { skipped: true, reason: "already_sent" };
  }

  await notificationRef.set({
    type: "customer_purchase_complete",
    orderId,
    orderNumber,
    stripeSessionId: order.stripeSessionId || "",
    stripePaymentIntentId: order.stripePaymentIntentId || "",
    eventId: event?.id || "",
    eventType: event?.type || "",
    customerEmail,
    status: "sending",
    createdAt: notificationSnap.exists ? notificationSnap.data()?.createdAt || now() : now(),
    lastAttemptAt: now(),
  }, { merge: true });

  try {
    const from = secretValue(ORDER_NOTIFICATION_FROM, defaultNotificationFrom());
    const message = buildCustomerSuccessNotification(order);
    const result = await sendEmail({ to: customerEmail, from, ...message });
    await notificationRef.set({
      status: result.skipped ? "skipped" : "sent",
      subject: message.subject || "",
      bodyText: message.text || "",
      bodyHtml: message.html || "",
      result,
      updatedAt: now(),
      sentAt: result.skipped ? null : now(),
    }, { merge: true });
    return result;
  } catch (err) {
    await notificationRef.set({
      status: "failed",
      error: err.message || "Email failed",
      updatedAt: now(),
    }, { merge: true });
    throw err;
  }
}

async function resolveOrderCustomerEmail(order = {}) {
  const directEmail = normalizedEmail(
    order.customer?.email ||
    order.customerEmail ||
    order.email ||
    order.receiptEmail ||
    order.shipping?.email ||
    ""
  );
  if (directEmail) return directEmail;

  const uid = String(order.uid || order.customer?.uid || "").trim();
  if (uid && uid !== "guest" && !uid.includes("/")) {
    const snap = await db.collection("users").doc(uid).get();
    if (snap.exists) {
      const user = snap.data() || {};
      const userEmail = normalizedEmail(user.email || user.emailLower || "");
      if (userEmail) return userEmail;
    }
  }

  return "";
}

async function sendOrderStatusEmailOnce(order, previousFulfillmentStatus = "") {
  const fulfillmentKey = normalizeOrderStatus(order.fulfillmentStatus);
  const previousFulfillmentKey = normalizeOrderStatus(previousFulfillmentStatus);
  if (!fulfillmentKey || fulfillmentKey === previousFulfillmentKey) {
    return { skipped: true, reason: "fulfillment_unchanged" };
  }

  const customerEmail = await resolveOrderCustomerEmail(order);
  if (!customerEmail) {
    return { skipped: true, reason: "missing_customer_email" };
  }
  const recipientEmail = customerEmail;
  const bccEmail = GRUBZ_INFO_EMAIL;

  const settings = await getOrderEmailSettings();
  const template = settings.templates.find(item => item.enabled !== false && item.templateContext !== "customer" && item.fulfillmentKey === fulfillmentKey);
  if (!template) {
    return { skipped: true, reason: "missing_template" };
  }
	const content = templateContentForLanguage(template, resolveOrderLanguage(order));
	const tracking = orderStatusTemplateVars(order, order.status || "", previousFulfillmentStatus, settings.placeholders);
	const missingTracking = missingTrackingPlaceholders(`${content.subject}\n${content.body}`, tracking);
	if (missingTracking.length) {
	  throw Object.assign(new Error(`Cannot send fulfillment email without ${missingTracking.join(" and ")}.`), { status: 400 });
	}
  if (/\{\s*shippingDate\s*\}/i.test(`${content.subject}\n${content.body}`) && !tracking.shippingDate) {
    throw Object.assign(new Error("Cannot send fulfillment email without an upcoming shipping date."), { status: 400 });
  }
  const orderCouponCode = normalizeCouponCode(order.couponCode || order.coupon || order.metadata?.couponCode || order.metadata?.coupon || "");
  if (containsCouponPlaceholder(content.body) && !orderCouponCode) {
    throw Object.assign(new Error("This fulfillment template uses {coupon}, but the order has no coupon code. Remove the placeholder before sending."), { status: 400 });
  }

  const orderId = order.id || publicOrderId(order);
  const orderNumber = publicOrderId(order);
  const notificationRef = db.collection("orderNotifications").doc(`order_fulfillment_${orderId}_${orderStatusDocKey(fulfillmentKey)}_${Date.now()}`);
  const notificationSnap = await notificationRef.get();

  await notificationRef.set({
    type: "order_fulfillment",
    orderId,
    orderNumber,
    customerEmail,
    recipientEmail,
    bccEmail,
    previousFulfillmentStatus,
    status: "sending",
    orderStatus: order.status || "",
    fulfillmentStatus: order.fulfillmentStatus || "",
    createdAt: notificationSnap.exists ? notificationSnap.data()?.createdAt || now() : now(),
    lastAttemptAt: now(),
  }, { merge: true });

  try {
    const from = secretValue(ORDER_NOTIFICATION_FROM, defaultNotificationFrom());
    const message = buildOrderStatusEmail(template, order, order.status || "", previousFulfillmentStatus, settings);
    const result = await sendEmail({ to: recipientEmail, from, bcc: bccEmail, ...message });
    await notificationRef.set({
      status: result.skipped ? "skipped" : "sent",
      subject: message.subject || "",
      bodyText: message.text || "",
      bodyHtml: message.html || "",
      result,
      updatedAt: now(),
      sentAt: result.skipped ? null : now(),
    }, { merge: true });
    return result;
  } catch (err) {
    await notificationRef.set({
      status: "failed",
      error: err.message || "Email failed",
      updatedAt: now(),
    }, { merge: true });
    throw err;
  }
}

async function sendBoxNowFulfillmentEmailOnce(order, previousFulfillmentStatus = "", eventId = "") {
  const fulfillmentKey = normalizeOrderStatus(order.fulfillmentStatus);
  const orderId = String(order.id || publicOrderId(order) || "").trim();
  if (!orderId || !["shipped", "delivered"].includes(fulfillmentKey)) {
    return { skipped: true, reason: "unsupported_boxnow_fulfillment" };
  }

  const notificationRef = db.collection("orderNotifications").doc(
    `boxnow_fulfillment_${orderStatusDocKey(orderId)}_${orderStatusDocKey(fulfillmentKey)}`
  );
  const claim = await db.runTransaction(async transaction => {
    const existing = await transaction.get(notificationRef);
    const existingData = existing.exists ? existing.data() || {} : {};
    if (existing.exists && !shouldRetryBoxNowFulfillmentEmail(existingData.status)) {
      return { claimed: false, previousFulfillmentStatus };
    }
    const originalPreviousFulfillmentStatus = String(
      existingData.previousFulfillmentStatus || previousFulfillmentStatus || ""
    );
    transaction.set(notificationRef, {
      type: "boxnow_fulfillment_automatic",
      orderId,
      orderNumber: publicOrderId(order),
      fulfillmentStatus: fulfillmentKey,
      previousFulfillmentStatus: originalPreviousFulfillmentStatus,
      language: resolveOrderLanguage(order),
      webhookEventId: eventId,
      status: "sending",
      error: FieldValue.delete(),
      createdAt: existing.exists ? existingData.createdAt || now() : now(),
      lastAttemptAt: now(),
      updatedAt: now(),
    }, { merge: true });
    return { claimed: true, previousFulfillmentStatus: originalPreviousFulfillmentStatus };
  });
  if (!claim.claimed) return { skipped: true, reason: "boxnow_fulfillment_email_already_processed" };

  try {
    const result = await sendOrderStatusEmailOnce(order, claim.previousFulfillmentStatus);
    await notificationRef.set({
      status: result?.skipped ? "skipped" : "sent",
      result: result || {},
      sentAt: result?.skipped ? null : now(),
      error: FieldValue.delete(),
      updatedAt: now(),
    }, { merge: true });
    return result;
  } catch (err) {
    await notificationRef.set({
      status: "failed",
      error: err.message || "Email failed",
      updatedAt: now(),
    }, { merge: true });
    throw err;
  }
}

async function sendAcsFulfillmentEmailOnce(order, previousFulfillmentStatus = "", eventId = "") {
  const fulfillmentKey = normalizeOrderStatus(order.fulfillmentStatus);
  const orderId = String(order.id || publicOrderId(order) || "").trim();
  if (!orderId || !["shipped", "delivered"].includes(fulfillmentKey)) {
    return { skipped: true, reason: "unsupported_acs_fulfillment" };
  }
  const notificationRef = db.collection("orderNotifications").doc(
    `acs_fulfillment_${orderStatusDocKey(orderId)}_${orderStatusDocKey(fulfillmentKey)}`
  );
  const claim = await db.runTransaction(async transaction => {
    const existing = await transaction.get(notificationRef);
    const existingData = existing.exists ? existing.data() || {} : {};
    if (existing.exists && !shouldRetryAcsFulfillmentEmail(existingData.status)) {
      return { claimed: false, previousFulfillmentStatus };
    }
    const originalPreviousFulfillmentStatus = String(
      existingData.previousFulfillmentStatus || previousFulfillmentStatus || ""
    );
    transaction.set(notificationRef, {
      type: "acs_fulfillment_automatic",
      orderId,
      orderNumber: publicOrderId(order),
      fulfillmentStatus: fulfillmentKey,
      previousFulfillmentStatus: originalPreviousFulfillmentStatus,
      language: resolveOrderLanguage(order),
      trackingEventId: eventId,
      status: "sending",
      error: FieldValue.delete(),
      createdAt: existing.exists ? existingData.createdAt || now() : now(),
      lastAttemptAt: now(),
      updatedAt: now(),
    }, { merge: true });
    return { claimed: true, previousFulfillmentStatus: originalPreviousFulfillmentStatus };
  });
  if (!claim.claimed) return { skipped: true, reason: "acs_fulfillment_email_already_processed" };
  try {
    const result = await sendOrderStatusEmailOnce(order, claim.previousFulfillmentStatus);
    await notificationRef.set({
      status: result?.skipped ? "skipped" : "sent",
      result: result || {},
      sentAt: result?.skipped ? null : now(),
      error: FieldValue.delete(),
      updatedAt: now(),
    }, { merge: true });
    return result;
  } catch (err) {
    await notificationRef.set({ status: "failed", error: err.message || "Email failed", updatedAt: now() }, { merge: true });
    throw err;
  }
}

function feedbackCustomerKey(email = "") {
  return createHash("sha256").update(normalizedEmail(email)).digest("hex");
}

async function systemNotificationRecipientEmail() {
  const settings = await getOrderEmailSettings();
  const configured = normalizedEmail(settings.notificationRecipientEmail || settings.receiptRecipientEmail || "");
  return validEmailAddress(configured) ? configured : DEFAULT_NOTIFICATION_EMAIL;
}

function feedbackCouponCode() {
  return `THANKS10-${randomUUID().replace(/-/g, "").slice(0, 10).toUpperCase()}`;
}

function feedbackThankYouMessage(feedback = {}, couponCode = "") {
  const greek = feedback.language === "el";
  const testOnly = feedback.testOnly === true;
  const expiry = couponDateMillis(feedback.couponEndsAt);
  const expiryText = expiry
    ? new Intl.DateTimeFormat(greek ? "el-GR" : "en-GB", { dateStyle: "long", timeZone: "Europe/Athens" }).format(new Date(expiry))
    : "";
  const shopUrl = `${GRUBZ_URL}/?coupon=${encodeURIComponent(couponCode)}#products`;
  const subjectBase = greek ? "Ευχαριστούμε για την αξιολόγησή σου – έκπτωση 10%" : "Thank you for your feedback – your 10% discount";
  const subject = testOnly ? `[TEST] ${subjectBase}` : subjectBase;
  const baseText = greek
    ? `Σε ευχαριστούμε για την αξιολόγησή σου.\n\nΟ μοναδικός κωδικός έκπτωσης 10% για την επόμενη παραγγελία σου είναι: ${couponCode}\n\nΟ κωδικός μπορεί να χρησιμοποιηθεί μία φορά${expiryText ? ` έως ${expiryText}` : ""} και συνδέεται με αυτή τη διεύθυνση email.\n\nΑγορές: ${shopUrl}`
    : `Thank you for your feedback.\n\nYour unique 10% discount code for your next order is: ${couponCode}\n\nThe code can be used once${expiryText ? ` until ${expiryText}` : ""} and is linked to this email address.\n\nShop: ${shopUrl}`;
  const testNote = greek
    ? "\n\nΔΟΚΙΜΗ: Ο κωδικός λειτουργεί μόνο για το info@grubz.gr. Σε Stripe live mode η κάρτα θα χρεωθεί κανονικά."
    : "\n\nTEST: This code works only for info@grubz.gr. In Stripe live mode, the card will be charged normally.";
  const text = `${baseText}${testOnly ? testNote : ""}`;
  const html = textToBasicHtml(text)
    .replace(escapeHtml(couponCode), `<strong style="font-size:18px;letter-spacing:0.04em;">${escapeHtml(couponCode)}</strong>`)
    .replace(escapeHtml(shopUrl), `<a href="${escapeHtml(shopUrl)}" style="font-weight:700;color:#c2410c;">${greek ? "Αγόρασε προϊόντα GRUBZ" : "Shop GRUBZ products"}</a>`);
  return { subject, text, html, language: greek ? "el" : "en" };
}

function googleReviewThankYouMessage(reward = {}, couponCode = "") {
  const greek = String(reward.language || "").toLowerCase() === "el";
  const expiry = couponDateMillis(reward.couponEndsAt);
  const expiryText = expiry
    ? new Intl.DateTimeFormat(greek ? "el-GR" : "en-GB", { dateStyle: "long", timeZone: "Europe/Athens" }).format(new Date(expiry))
    : "";
  const shopUrl = `${GRUBZ_URL}/?coupon=${encodeURIComponent(couponCode)}#products`;
  const subject = greek
    ? "Ευχαριστούμε για την κριτική σου στο Google – έκπτωση 10%"
    : "Thank you for your Google review – your 10% discount";
  const text = greek
    ? `Σε ευχαριστούμε που μοιράστηκες την εμπειρία σου στο Google.\n\nΟ μοναδικός κωδικός έκπτωσης 10% για την επόμενη παραγγελία σου είναι: ${couponCode}\n\nΟ κωδικός μπορεί να χρησιμοποιηθεί μία φορά${expiryText ? ` έως ${expiryText}` : ""} και συνδέεται με αυτή τη διεύθυνση email.\n\nΑγορές: ${shopUrl}`
    : `Thank you for sharing your experience on Google.\n\nYour unique 10% discount code for your next order is: ${couponCode}\n\nThe code can be used once${expiryText ? ` until ${expiryText}` : ""} and is linked to this email address.\n\nShop: ${shopUrl}`;
  const html = textToBasicHtml(text)
    .replace(escapeHtml(couponCode), `<strong style="font-size:18px;letter-spacing:0.04em;">${escapeHtml(couponCode)}</strong>`)
    .replace(escapeHtml(shopUrl), `<a href="${escapeHtml(shopUrl)}" style="font-weight:700;color:#c2410c;">${greek ? "Αγόρασε προϊόντα GRUBZ" : "Shop GRUBZ products"}</a>`);
  return { subject, text, html, language: greek ? "el" : "en" };
}

async function sendGoogleReviewRewards({ adminUser, orderIds = [] }) {
  const ids = [...new Set((Array.isArray(orderIds) ? orderIds : []).map(id => String(id || "").trim()).filter(Boolean))];
  if (!ids.length) throw Object.assign(new Error("Select at least one order marked Added Google Review."), { status: 400 });
  if (ids.length > 250) throw Object.assign(new Error("Send rewards for 250 orders or fewer at once."), { status: 400 });
  const snapshots = await db.getAll(...ids.map(id => db.collection("orders").doc(id)));
  const recipients = new Map();
  for (const snap of snapshots) {
    if (!snap.exists) continue;
    const order = snap.data() || {};
    if (order.googleReviewAdded !== true) continue;
    const email = normalizedEmail(order.customer?.email || order.customerEmail || order.email || "");
    if (!validEmailAddress(email)) continue;
    const recipient = recipients.get(email) || { email, name: String(order.customer?.name || order.customerName || "").trim(), language: resolveOrderLanguage(order), orderRefs: [], orderIds: [] };
    recipient.orderRefs.push(snap.ref);
    recipient.orderIds.push(snap.id);
    recipients.set(email, recipient);
  }
  if (!recipients.size) throw Object.assign(new Error("The selected marked orders have no valid customer email addresses."), { status: 400 });

  const from = secretValue(ORDER_NOTIFICATION_FROM, defaultNotificationFrom());
  const results = [];
  for (const recipient of recipients.values()) {
    const rewardRef = db.collection("googleReviewRewards").doc(feedbackCustomerKey(recipient.email));
    let emailDelivered = false;
    try {
      const claim = await db.runTransaction(async transaction => {
        const rewardSnap = await transaction.get(rewardRef);
        const existing = rewardSnap.exists ? rewardSnap.data() || {} : {};
        if (["sending", "sent", "delivery_unconfirmed"].includes(existing.status)) {
          return { claimed: false, couponCode: existing.couponCode || "", sentAt: existing.sentAt || existing.updatedAt || now() };
        }
        const couponCode = existing.couponCode || feedbackCouponCode();
        const couponEndsAt = existing.couponEndsAt || Timestamp.fromMillis(Date.now() + FEEDBACK_COUPON_LIFETIME_DAYS * 86400000);
        if (!existing.couponCode) {
          transaction.create(db.collection(COUPONS_COLLECTION).doc(couponDocId(couponCode)), {
            code: couponCode, active: true, type: "percent", percentOff: 10, amountOffCents: 0,
            currency: "eur", minimumSubtotalCents: 0, maxRedemptions: 1, maxRedemptionsPerCustomer: 1,
            redemptionCount: 0, allowedProductIds: [], startsAt: now(), endsAt: couponEndsAt,
            assignedEmail: recipient.email, source: "google_review_reward",
            description: "10% Google review thank-you reward", createdAt: now(), updatedAt: now(),
          });
        }
        transaction.set(rewardRef, {
          email: recipient.email, customerName: recipient.name, language: recipient.language,
          couponCode, couponEndsAt, orderIds: recipient.orderIds, status: "sending",
          createdAt: existing.createdAt || now(), lastAttemptAt: now(), updatedAt: now(),
          createdBy: existing.createdBy || adminUser.uid || "", error: FieldValue.delete(),
        }, { merge: true });
        return { claimed: true, couponCode, couponEndsAt };
      });
      if (!claim.claimed) {
        if (claim.couponCode) {
          const skippedBatch = db.batch();
          for (const orderRef of recipient.orderRefs) {
            skippedBatch.set(orderRef, { googleReviewRewardCouponCode: claim.couponCode, googleReviewRewardSentAt: claim.sentAt, updatedAt: now() }, { merge: true });
          }
          await skippedBatch.commit();
        }
        results.push({ email: recipient.email, status: "skipped", reason: "already_rewarded" });
        continue;
      }
      const message = googleReviewThankYouMessage({ language: recipient.language, couponEndsAt: claim.couponEndsAt }, claim.couponCode);
      const emailResult = await sendEmail({ to: recipient.email, from, ...message });
      if (emailResult.skipped) throw new Error(emailResult.reason || "Email skipped");
      emailDelivered = true;
      await rewardRef.set({ status: "sent", sentAt: now(), sentBy: adminUser.uid || "", emailResult, updatedAt: now() }, { merge: true });
      const batch = db.batch();
      for (const orderRef of recipient.orderRefs) {
        batch.set(orderRef, { googleReviewRewardCouponCode: claim.couponCode, googleReviewRewardSentAt: now(), googleReviewRewardSentBy: adminUser.uid || "", updatedAt: now() }, { merge: true });
      }
      await batch.commit();
      results.push({ email: recipient.email, status: "sent", couponCode: claim.couponCode });
    } catch (err) {
      await rewardRef.set({ status: emailDelivered ? "delivery_unconfirmed" : "failed", error: err.message || "Email failed", updatedAt: now() }, { merge: true }).catch(() => {});
      results.push({ email: recipient.email, status: "failed", error: err.message || "Email failed" });
    }
  }
  return {
    ok: true,
    sent: results.filter(result => result.status === "sent").length,
    skipped: results.filter(result => result.status === "skipped").length,
    failed: results.filter(result => result.status === "failed").length,
    results,
  };
}

function ensureFeedbackIncentiveMessage(message = {}, language = "en") {
  if (/10\s*%/.test(`${message.subject || ""}\n${message.text || ""}`)) return message;
  const greek = language === "el";
  const note = greek
    ? "Μετά την υποβολή, θα λάβεις με email έναν μοναδικό κωδικό έκπτωσης 10% για την επόμενη παραγγελία σου. Ο σύνδεσμος λήγει σε 30 ημέρες."
    : "After submitting, you will receive a unique 10% discount code by email for your next order. This link expires in 30 days.";
  return {
    ...message,
    text: `${message.text || ""}\n\n${note}`,
    html: `${message.html || textToBasicHtml(message.text || "")}<p>${escapeHtml(note)}</p>`,
  };
}

async function sendFeedbackThankYouEmail(feedbackRef, feedback, couponCode) {
  const recipientEmail = feedback.testOnly ? GRUBZ_INFO_EMAIL : feedback.customerEmail;
  const message = feedbackThankYouMessage(feedback, couponCode);
  try {
    const result = await sendEmail({
      to: recipientEmail,
      from: secretValue(ORDER_NOTIFICATION_FROM, defaultNotificationFrom()),
      ...message,
    });
    await feedbackRef.set({
      thankYouEmailStatus: result.skipped ? "skipped" : "sent",
      thankYouEmailSentAt: result.skipped ? null : now(),
      thankYouEmailResult: result,
      updatedAt: now(),
    }, { merge: true });
    return result;
  } catch (err) {
    await feedbackRef.set({ thankYouEmailStatus: "failed", thankYouEmailError: err.message || "Email failed", updatedAt: now() }, { merge: true });
    throw err;
  }
}

async function sendFeedbackAdminNotification(feedbackRef, feedback = {}, type = "feedback_submitted") {
  const isConsent = type === "publication_consent_granted";
  const consoleUrl = `${GRUBZ_URL}/console/feedback/`;
  const rating = Math.max(0, Math.min(5, Number(feedback.rating || 0)));
  const customer = String(feedback.customerName || "Customer").trim() || "Customer";
  const orderNumber = String(feedback.orderNumber || "").trim();
  const comment = String(feedback.comment || "").trim();
  const subject = isConsent
    ? `Feedback publication consent granted${orderNumber ? ` – ${orderNumber}` : ""}`
    : `New GRUBZ customer feedback${rating ? ` – ${rating}/5` : ""}${orderNumber ? ` – ${orderNumber}` : ""}`;
  const lines = isConsent
    ? [`${customer} granted permission to publish their GRUBZ feedback.`, orderNumber ? `Order: ${orderNumber}` : "", "The customer's first name may be shown. Their email and order details must remain private.", `Review feedback: ${consoleUrl}`]
    : [`${customer} submitted new GRUBZ feedback.`, orderNumber ? `Order: ${orderNumber}` : "", rating ? `Rating: ${rating}/5` : "", comment ? `Comment: ${comment}` : "Comment: No written comment.", `Publication permission: ${feedback.publishConsent === true ? "Granted" : "Not granted"}`, `Review feedback: ${consoleUrl}`];
  const text = lines.filter(Boolean).join("\n\n");
  const result = await sendEmail({
    to: GRUBZ_INFO_EMAIL,
    from: secretValue(ORDER_NOTIFICATION_FROM, defaultNotificationFrom()),
    subject,
    text,
    html: textToBasicHtml(text).replace(escapeHtml(consoleUrl), `<a href="${escapeHtml(consoleUrl)}">Open Feedback</a>`),
  });
  await feedbackRef.set({
    [`${isConsent ? "publicationConsent" : "feedback"}AdminNotificationStatus`]: result.skipped ? "skipped" : "sent",
    [`${isConsent ? "publicationConsent" : "feedback"}AdminNotificationSentAt`]: result.skipped ? null : now(),
    updatedAt: now(),
  }, { merge: true });
  return result;
}

async function sendOrderFeedbackEmail(order, adminUser = {}, options = {}) {
  if (normalizeOrderStatus(order.fulfillmentStatus) !== "delivered") {
    throw Object.assign(new Error("Customer feedback is only available after the order has been delivered."), { status: 400 });
  }
  const customerEmail = await resolveOrderCustomerEmail(order);
  if (!customerEmail) {
    throw Object.assign(new Error("This order has no customer email address."), { status: 400 });
  }
  const settings = await getOrderEmailSettings();
  const template = settings.templates.find(item =>
    item.enabled !== false &&
    item.templateContext === "feedback" &&
    item.fulfillmentKey === "feedback_request"
  );
  if (!template) {
    throw Object.assign(new Error("The feedback request email template is missing or disabled."), { status: 400 });
  }
  const orderId = order.id || publicOrderId(order);
  const testOnly = options.testOnly === true;
  const recipientEmail = testOnly ? GRUBZ_INFO_EMAIL : customerEmail;
  const bccEmail = !testOnly && options.includeMonitoringBcc !== false ? GRUBZ_INFO_EMAIL : "";
  const feedbackToken = randomUUID();
  const feedbackRef = db.collection(ORDER_FEEDBACK_COLLECTION).doc(createHash("sha256").update(feedbackToken).digest("hex"));
  const customerKey = feedbackCustomerKey(customerEmail);
  if (!testOnly) {
    const priorFeedback = await db.collection(ORDER_FEEDBACK_COLLECTION).where("customerEmail", "==", customerEmail).limit(20).get();
    if (priorFeedback.docs.some(doc => ["pending", "submitted"].includes(String(doc.data()?.status || "")) && doc.data()?.testOnly !== true)) {
      return { skipped: true, reason: "customer_already_invited" };
    }
    const claimRef = db.collection(FEEDBACK_CUSTOMERS_COLLECTION).doc(customerKey);
    const claimed = await db.runTransaction(async transaction => {
      const claim = await transaction.get(claimRef);
      if (claim.exists && ["pending", "submitted"].includes(String(claim.data()?.status || ""))) return false;
      transaction.set(claimRef, { customerEmail, feedbackId: feedbackRef.id, orderId, status: "pending", createdAt: now(), updatedAt: now() });
      return true;
    });
    if (!claimed) return { skipped: true, reason: "customer_already_invited" };
  }
  const feedbackBaseUrl = String(options.feedbackBaseUrl || GRUBZ_URL).replace(/\/$/, "");
  const feedbackUrl = `${feedbackBaseUrl}/feedback/?token=${encodeURIComponent(feedbackToken)}`;
  await feedbackRef.set({
    orderId,
    orderNumber: publicOrderId(order),
    customerName: String(order.customer?.name || order.shipping?.name || "").trim().slice(0, 180),
    customerEmail,
    recipientEmail,
    customerKey,
    testOnly,
    language: String(order.language || order.locale || "en").toLowerCase() === "el" ? "el" : "en",
    status: "pending",
    createdAt: now(),
    expiresAt: Timestamp.fromMillis(Date.now() + FEEDBACK_LINK_LIFETIME_DAYS * 24 * 60 * 60 * 1000),
    createdBy: adminUser.uid || "",
  });
  const notificationRef = db.collection("orderNotifications").doc(`order_feedback_${orderStatusDocKey(orderId)}_${Date.now()}`);
  await notificationRef.set({
    type: testOnly ? "order_feedback_request_test" : "order_feedback_request",
    orderId,
    orderNumber: publicOrderId(order),
    customerEmail,
    recipientEmail,
    bccEmail,
    testOnly,
    status: "sending",
    createdAt: now(),
    createdBy: adminUser.uid || "",
  });
  try {
    const from = secretValue(ORDER_NOTIFICATION_FROM, defaultNotificationFrom());
    const language = String(order.language || order.locale || "en").toLowerCase() === "el" ? "el" : "en";
    const message = ensureFeedbackIncentiveMessage(
      buildOrderStatusEmail(template, { ...order, feedbackUrl }, order.status || "", order.fulfillmentStatus || "", settings),
      language
    );
    const result = await sendEmail({
      to: recipientEmail,
      ...(bccEmail ? { bcc: bccEmail } : {}),
      from,
      ...message,
    });
    await notificationRef.set({
      status: result.skipped ? "skipped" : "sent",
      subject: message.subject || "",
      result,
      updatedAt: now(),
      sentAt: result.skipped ? null : now(),
    }, { merge: true });
    if (result.skipped && !testOnly) {
      await db.collection(FEEDBACK_CUSTOMERS_COLLECTION).doc(customerKey).delete().catch(() => {});
      await feedbackRef.set({ status: "delivery_failed", updatedAt: now() }, { merge: true });
    }
    if (!result.skipped && !testOnly) {
      await db.collection("orders").doc(orderId).set({
        feedbackEmailSentAt: now(),
        feedbackEmailSentBy: adminUser.uid || "",
        feedbackEmailSendCount: FieldValue.increment(1),
        updatedAt: now(),
      }, { merge: true });
    }
    return { ...result, ...(testOnly ? { feedbackUrl } : {}) };
  } catch (err) {
    if (!testOnly) {
      await db.collection(FEEDBACK_CUSTOMERS_COLLECTION).doc(customerKey).delete().catch(() => {});
    }
    await notificationRef.set({
      status: "failed",
      error: err.message || "Email failed",
      updatedAt: now(),
    }, { merge: true });
    throw err;
  }
}

async function sendOrderLockerReminderEmail(order, adminUser = {}) {
  const customerEmail = await resolveOrderCustomerEmail(order);
  if (!customerEmail) {
    throw Object.assign(new Error("This order has no customer email address."), { status: 400 });
  }
  const locker = order.shipping?.boxNow || order.boxNow || {};
  if (!String(locker.name || locker.id || "").trim()) {
    throw Object.assign(new Error("This order has no BOX NOW locker information."), { status: 400 });
  }
  const settings = await getOrderEmailSettings();
  const template = settings.templates.find(item =>
    item.enabled !== false &&
    item.templateContext === "order" &&
    item.fulfillmentKey === "locker_reminder"
  );
  if (!template) {
    throw Object.assign(new Error("The BOX NOW locker reminder template is missing or disabled."), { status: 400 });
  }
  const orderId = order.id || publicOrderId(order);
  const notificationRef = db.collection("orderNotifications").doc(`order_locker_reminder_${orderStatusDocKey(orderId)}_${Date.now()}`);
  await notificationRef.set({
    type: "order_locker_reminder",
    orderId,
    orderNumber: publicOrderId(order),
    customerEmail,
    recipientEmail: customerEmail,
    bccEmail: GRUBZ_INFO_EMAIL,
    status: "sending",
    createdAt: now(),
    createdBy: adminUser.uid || "",
  });
  try {
    const from = secretValue(ORDER_NOTIFICATION_FROM, defaultNotificationFrom());
    const reminderOrder = {
      ...order,
      shipping: {
        ...(order.shipping || {}),
        boxNow: order.shipping?.boxNow || order.boxNow || {},
      },
    };
    const message = buildOrderStatusEmail(template, reminderOrder, order.status || "", order.fulfillmentStatus || "", settings);
    const result = await sendEmail({ to: customerEmail, from, bcc: GRUBZ_INFO_EMAIL, ...message });
    await notificationRef.set({
      status: result.skipped ? "skipped" : "sent",
      subject: message.subject || "",
      result,
      updatedAt: now(),
      sentAt: result.skipped ? null : now(),
    }, { merge: true });
    if (!result.skipped) {
      await db.collection("orders").doc(orderId).set({
        lockerReminderEmailSentAt: now(),
        lockerReminderEmailSentBy: adminUser.uid || "",
        lockerReminderEmailSendCount: FieldValue.increment(1),
        updatedAt: now(),
      }, { merge: true });
    }
    return result;
  } catch (err) {
    await notificationRef.set({
      status: "failed",
      error: err.message || "Email failed",
      updatedAt: now(),
    }, { merge: true });
    throw err;
  }
}

async function sendOrderDelayEmail(order, adminUser = {}, languageInput = "") {
  const language = normalizeOrderLanguage(languageInput || resolveOrderLanguage(order));
  const delayOrder = { ...order, language, locale: language, fulfillmentStatus: "delayed" };
  const previousFulfillmentStatus = normalizeOrderStatus(order.fulfillmentStatus) === "delayed"
    ? "manual_delay_notice"
    : order.fulfillmentStatus || "";
  const result = await sendOrderStatusEmailOnce(delayOrder, previousFulfillmentStatus);
  if (!result.skipped) {
    const orderId = order.id || publicOrderId(order);
    await db.collection("orders").doc(orderId).set({
      delayEmailSentAt: now(),
      delayEmailSentBy: adminUser.uid || "",
      delayEmailSendCount: FieldValue.increment(1),
      updatedAt: now(),
    }, { merge: true });
  }
  return result;
}

async function sendOrderShippingDateEmail(order, adminUser = {}, shippingDateInput = "") {
  const rawShippingDate = String(shippingDateInput || "").trim();
  let shippingDate = order.shippingDate || order.estimatedShippingDate || order.shipping?.shippingDate || null;
  if (rawShippingDate) {
    const parsed = new Date(`${rawShippingDate}T12:00:00`);
    if (Number.isNaN(parsed.getTime())) throw Object.assign(new Error("Enter a valid upcoming shipping date."), { status: 400 });
    shippingDate = Timestamp.fromDate(parsed);
  }
  if (!formatOrderShippingDate(shippingDate, resolveOrderLanguage(order))) {
    throw Object.assign(new Error("Add the upcoming shipping date before sending this email."), { status: 400 });
  }
  const shippingDateOrder = { ...order, shippingDate, fulfillmentStatus: "shipping_scheduled" };
  const previousFulfillmentStatus = normalizeOrderStatus(order.fulfillmentStatus) === "shipping_scheduled"
    ? "manual_shipping_date_notice"
    : order.fulfillmentStatus || "";
  const result = await sendOrderStatusEmailOnce(shippingDateOrder, previousFulfillmentStatus);
  if (!result.skipped) {
    const orderId = order.id || publicOrderId(order);
    await db.collection("orders").doc(orderId).set({
      shippingDate,
      shippingDateEmailSentAt: now(),
      shippingDateEmailSentBy: adminUser.uid || "",
      shippingDateEmailSendCount: FieldValue.increment(1),
      updatedAt: now(),
    }, { merge: true });
  }
  return result;
}

async function sendOrderCommunicationTestEmail(order, type, adminUser = {}, options = {}) {
  const templateStatus = {
    locker_reminder: "locker_reminder",
    delay: "delayed",
    shipping_date: "shipping_scheduled",
  }[type];
  if (!templateStatus) throw Object.assign(new Error("Unknown communication email type."), { status: 400 });
  const language = normalizeOrderLanguage(options.language || resolveOrderLanguage(order));
  let testOrder = { ...order, language, locale: language, fulfillmentStatus: templateStatus };
  if (type === "locker_reminder") {
    const locker = order.shipping?.boxNow || order.boxNow || {};
    if (!String(locker.name || locker.id || "").trim()) {
      throw Object.assign(new Error("This order has no BOX NOW locker information."), { status: 400 });
    }
  }
  if (type === "shipping_date") {
    const rawShippingDate = String(options.shippingDate || "").trim();
    const parsed = rawShippingDate ? new Date(`${rawShippingDate}T12:00:00`) : null;
    const shippingDate = parsed && !Number.isNaN(parsed.getTime())
      ? Timestamp.fromDate(parsed)
      : order.shippingDate || order.estimatedShippingDate || order.shipping?.shippingDate || null;
    if (!formatOrderShippingDate(shippingDate, language)) {
      throw Object.assign(new Error("Add the upcoming shipping date before sending this test."), { status: 400 });
    }
    testOrder = { ...testOrder, shippingDate };
  }
  const settings = await getOrderEmailSettings();
  const template = settings.templates.find(item =>
    item.enabled !== false && item.templateContext === "order" && item.fulfillmentKey === templateStatus
  );
  if (!template) throw Object.assign(new Error("This communication template is missing or disabled."), { status: 400 });
  const message = buildOrderStatusEmail(template, testOrder, order.status || "", order.fulfillmentStatus || "", settings);
  const result = await sendEmail({
    to: await systemNotificationRecipientEmail(),
    from: secretValue(ORDER_NOTIFICATION_FROM, defaultNotificationFrom()),
    subject: `[TEST] ${message.subject}`,
    text: message.text,
    html: message.html,
  });
  await db.collection("orderNotifications").doc(`order_communication_test_${orderStatusDocKey(order.id || publicOrderId(order))}_${Date.now()}`).set({
    type: "order_communication_test",
    emailType: type,
    orderId: order.id || publicOrderId(order),
    orderNumber: publicOrderId(order),
    recipientEmail: GRUBZ_INFO_EMAIL,
    subject: message.subject,
    status: result.skipped ? "skipped" : "sent",
    createdAt: now(),
    createdBy: adminUser.uid || "",
    result,
  });
  return result;
}

async function sendBoxNowLockerArrivalEmail(order, parcelId = "") {
  const customerEmail = await resolveOrderCustomerEmail(order);
  if (!customerEmail) return { skipped: true, reason: "missing_customer_email" };
  const settings = await getOrderEmailSettings();
  const template = settings.templates.find(item =>
    item.enabled !== false && item.templateContext === "order" && item.fulfillmentKey === "locker_arrival"
  );
  if (!template) return { skipped: true, reason: "missing_template" };

  const orderId = order.id || publicOrderId(order);
  const notificationRef = db.collection("orderNotifications").doc(
    `order_boxnow_locker_arrival_${orderStatusDocKey(orderId)}_${orderStatusDocKey(parcelId || "parcel")}`
  );
  const existing = await notificationRef.get();
  if (existing.exists && ["sending", "sent"].includes(String(existing.data()?.status || ""))) {
    return { skipped: true, reason: "already_sent" };
  }
  await notificationRef.set({
    type: "order_boxnow_locker_arrival",
    orderId,
    orderNumber: publicOrderId(order),
    parcelId,
    customerEmail,
    recipientEmail: customerEmail,
    bccEmail: GRUBZ_INFO_EMAIL,
    status: "sending",
    createdAt: existing.exists ? existing.data()?.createdAt || now() : now(),
    lastAttemptAt: now(),
    createdBy: "boxnow_webhook",
  }, { merge: true });

  try {
    const message = buildOrderStatusEmail(template, order, order.status || "", order.fulfillmentStatus || "", settings);
    const result = await sendEmail({
      to: customerEmail,
      from: secretValue(ORDER_NOTIFICATION_FROM, defaultNotificationFrom()),
      bcc: GRUBZ_INFO_EMAIL,
      ...message,
    });
    await notificationRef.set({
      status: result.skipped ? "skipped" : "sent",
      subject: message.subject || "",
      result,
      sentAt: result.skipped ? null : now(),
      updatedAt: now(),
    }, { merge: true });
    return result;
  } catch (err) {
    await notificationRef.set({ status: "failed", error: err.message || "Email failed", updatedAt: now() }, { merge: true });
    throw err;
  }
}

async function sendBoxNowExceptionEmailOnce(order, fulfillmentStatus, parcelId = "") {
	const fulfillmentKey = normalizeOrderStatus(fulfillmentStatus);
	if (!["expired", "returned"].includes(fulfillmentKey)) {
	  return { skipped: true, reason: "unsupported_boxnow_exception" };
	}
	const customerEmail = await resolveOrderCustomerEmail(order);
	if (!customerEmail) return { skipped: true, reason: "missing_customer_email" };
	const settings = await getOrderEmailSettings();
	const template = settings.templates.find(item =>
	  item.enabled !== false && item.templateContext === "order" && item.fulfillmentKey === fulfillmentKey
	);
	if (!template) return { skipped: true, reason: "missing_template" };

	const orderId = order.id || publicOrderId(order);
	const notificationRef = db.collection("orderNotifications").doc(
	  `order_boxnow_${fulfillmentKey}_${orderStatusDocKey(orderId)}_${orderStatusDocKey(parcelId || "parcel")}`
	);
	const existing = await notificationRef.get();
	if (existing.exists && ["sending", "sent"].includes(String(existing.data()?.status || ""))) {
	  return { skipped: true, reason: "already_sent" };
	}
	await notificationRef.set({
	  type: `order_boxnow_${fulfillmentKey}`,
	  orderId,
	  orderNumber: publicOrderId(order),
	  parcelId,
	  customerEmail,
	  recipientEmail: customerEmail,
	  bccEmail: GRUBZ_INFO_EMAIL,
	  fulfillmentStatus: fulfillmentKey,
	  status: "sending",
	  createdAt: existing.exists ? existing.data()?.createdAt || now() : now(),
	  lastAttemptAt: now(),
	  createdBy: "boxnow_webhook",
	}, { merge: true });

	try {
	  const exceptionOrder = { ...order, fulfillmentStatus: fulfillmentKey };
	  const message = buildOrderStatusEmail(template, exceptionOrder, order.status || "", order.fulfillmentStatus || "", settings);
	  const result = await sendEmail({
	    to: customerEmail,
	    from: secretValue(ORDER_NOTIFICATION_FROM, defaultNotificationFrom()),
	    bcc: GRUBZ_INFO_EMAIL,
	    ...message,
	  });
	  await notificationRef.set({
	    status: result.skipped ? "skipped" : "sent",
	    subject: message.subject || "",
	    bodyText: message.text || "",
	    bodyHtml: message.html || "",
	    result,
	    sentAt: result.skipped ? null : now(),
	    updatedAt: now(),
	  }, { merge: true });
	  return result;
	} catch (err) {
	  await notificationRef.set({ status: "failed", error: err.message || "Email failed", updatedAt: now() }, { merge: true });
	  throw err;
	}
}

async function scheduleAutomaticBoxNowLockerReminder(order, eventRecord = {}) {
  const orderId = order.id || publicOrderId(order);
  const parcelId = String(eventRecord.parcelId || "").trim();
  const ref = db.collection(SCHEDULED_ORDER_EMAILS_COLLECTION).doc(
    `boxnow_locker_reminder_${orderStatusDocKey(orderId)}_${orderStatusDocKey(parcelId || "parcel")}`
  );
  const existing = await ref.get();
  if (existing.exists && ["pending", "sending", "sent"].includes(String(existing.data()?.status || ""))) {
    return { skipped: true, reason: "already_scheduled", id: ref.id };
  }
  const eventMs = millisFromTimestamp(eventRecord.eventTime) || Date.now();
  const sendAt = new Date(Math.max(Date.now() + 5 * 60 * 1000, eventMs + 18 * 60 * 60 * 1000));
  await ref.set({
    orderId,
    orderNumber: publicOrderId(order),
    parcelId,
    type: "locker_reminder",
    automaticBoxNow: true,
    status: "pending",
    scheduledAt: Timestamp.fromDate(sendAt),
    createdAt: existing.exists ? existing.data()?.createdAt || now() : now(),
    updatedAt: now(),
    createdBy: "boxnow_webhook",
  }, { merge: true });
  return { id: ref.id, scheduledAt: Timestamp.fromDate(sendAt) };
}

async function cancelAutomaticBoxNowLockerReminder(orderId, parcelId, event = "") {
  const ref = db.collection(SCHEDULED_ORDER_EMAILS_COLLECTION).doc(
    `boxnow_locker_reminder_${orderStatusDocKey(orderId)}_${orderStatusDocKey(parcelId || "parcel")}`
  );
  const snap = await ref.get();
  if (!snap.exists || snap.data()?.status !== "pending") return { skipped: true };
  await ref.set({ status: "cancelled", cancelReason: event || "parcel_no_longer_waiting", cancelledAt: now(), updatedAt: now() }, { merge: true });
  return { cancelled: true };
}

async function scheduleOrderEmail(order, type, sendAtInput, adminUser = {}, previousFulfillmentStatus = "", languageInput = "") {
  const allowedTypes = new Set(["fulfillment", "feedback", "locker_reminder", "delay", "shipping_date"]);
  if (!allowedTypes.has(type)) throw Object.assign(new Error("Unknown scheduled email type."), { status: 400 });
  const sendAt = new Date(String(sendAtInput || ""));
  if (Number.isNaN(sendAt.getTime()) || sendAt.getTime() <= Date.now()) {
    throw Object.assign(new Error("Choose a future date and time."), { status: 400 });
  }
  if (sendAt.getTime() > Date.now() + 366 * 24 * 60 * 60 * 1000) {
    throw Object.assign(new Error("Emails can be scheduled up to one year ahead."), { status: 400 });
  }
  const ref = db.collection(SCHEDULED_ORDER_EMAILS_COLLECTION).doc();
  await ref.set({
    orderId: order.id || publicOrderId(order),
    orderNumber: publicOrderId(order),
    type,
    previousFulfillmentStatus: String(previousFulfillmentStatus || ""),
    fulfillmentStatus: String(order.fulfillmentStatus || ""),
    language: normalizeOrderLanguage(languageInput || resolveOrderLanguage(order)),
    status: "pending",
    scheduledAt: Timestamp.fromDate(sendAt),
    createdAt: now(),
    createdBy: adminUser.uid || "",
  });
  return { id: ref.id, scheduledAt: Timestamp.fromDate(sendAt), type };
}

async function sendProductionWaitingUpdateOnce(order, decision, settings) {
  const customerEmail = await resolveOrderCustomerEmail(order);
  if (!customerEmail) return { skipped: true, reason: "missing_customer_email" };
  const template = settings.templates.find(item =>
    item.enabled !== false && item.templateContext === "order" && item.fulfillmentKey === "production_waiting"
  );
  if (!template) return { skipped: true, reason: "missing_template" };

  const orderId = order.id || publicOrderId(order);
  const notificationRef = db.collection("orderNotifications").doc(
    `order_production_waiting_${orderStatusDocKey(orderId)}_${decision.sequence}`
  );
  const claimed = await db.runTransaction(async transaction => {
    const existing = await transaction.get(notificationRef);
    const existingStatus = String(existing.data()?.status || "");
    if (existing.exists && ["sending", "sent"].includes(existingStatus)) return false;
    transaction.set(notificationRef, {
      type: "order_production_waiting",
      orderId,
      orderNumber: publicOrderId(order),
      sequence: decision.sequence,
      recipientEmail: customerEmail,
      status: "sending",
      createdAt: existing.exists ? existing.data()?.createdAt || now() : now(),
      lastAttemptAt: now(),
      updatedAt: now(),
    }, { merge: true });
    return true;
  });
  if (!claimed) return { skipped: true, reason: "already_processed" };

  try {
    const messageOrder = {
      ...order,
      fulfillmentStatus: "production_waiting",
      productionNextUpdateAt: Timestamp.fromDate(decision.nextUpdateAt),
    };
    const message = buildOrderStatusEmail(template, messageOrder, order.status || "", order.fulfillmentStatus || "", settings);
    const result = await sendEmail({
      to: customerEmail,
      from: secretValue(ORDER_NOTIFICATION_FROM, defaultNotificationFrom()),
      bcc: GRUBZ_INFO_EMAIL,
      ...message,
    });
    const sent = !result.skipped;
    await notificationRef.set({
      status: sent ? "sent" : "skipped",
      subject: message.subject || "",
      result,
      sentAt: sent ? now() : null,
      updatedAt: now(),
    }, { merge: true });
    if (sent) {
      await db.collection("orders").doc(orderId).set({
        productionUpdateLastSentAt: now(),
        productionUpdateNextAt: Timestamp.fromDate(decision.nextUpdateAt),
        productionUpdateSendCount: FieldValue.increment(1),
        updatedAt: now(),
      }, { merge: true });
    }
    return result;
  } catch (err) {
    await notificationRef.set({ status: "failed", error: err.message || "Email failed", updatedAt: now() }, { merge: true });
    throw err;
  }
}

async function productionUpdatePreview(policyInput = {}, referenceDate = new Date()) {
  const policy = sanitizeProductionUpdateSettings(policyInput);
  const orderSnap = await db.collection("orders").orderBy("createdAt", "desc").limit(500).get();
  const due = orderSnap.docs
    .map(doc => {
      const order = { id: doc.id, ...doc.data() };
      return { order, decision: productionUpdateDecision(order, { ...policy, mode: "dry_run" }, referenceDate) };
    })
    .filter(item => item.decision.eligible)
    .slice(0, policy.maxPerRun);
  return {
    policy,
    scanned: orderSnap.size,
    due: due.map(item => ({
      orderId: item.order.id,
      orderNumber: publicOrderId(item.order),
      customerEmail: normalizedEmail(item.order.customer?.email || item.order.customerEmail || ""),
      sequence: item.decision.sequence,
      ageDays: item.decision.ageDays,
      urgent: item.decision.urgent,
      nextUpdateAt: item.decision.nextUpdateAt.toISOString(),
    })),
    items: due,
  };
}

exports.processProductionOrderUpdates = onSchedule(
  {
    region: "europe-west1",
    schedule: "every day 10:00",
    timeZone: "Europe/Athens",
    secrets: [SMTP_USER, SMTP_PASS, ORDER_NOTIFICATION_FROM],
  },
  async () => {
    const emailSettings = await getOrderEmailSettings();
    const policy = sanitizeProductionUpdateSettings(emailSettings.productionUpdates || {});
    if (policy.mode === "off") {
      logger.info("Production order updates are off");
      return;
    }

    const preview = await productionUpdatePreview(policy, new Date());
    const due = preview.items;

    logger.info("Production order update scan", {
      mode: policy.mode,
      scanned: preview.scanned,
      due: due.length,
      orders: due.map(item => ({
        orderId: item.order.id,
        orderNumber: publicOrderId(item.order),
        sequence: item.decision.sequence,
        ageDays: item.decision.ageDays,
        urgent: item.decision.urgent,
        nextUpdateAt: item.decision.nextUpdateAt.toISOString(),
      })),
    });
    if (policy.mode === "dry_run") return;

    for (const item of due) {
      try {
        await sendProductionWaitingUpdateOnce(item.order, item.decision, emailSettings);
        if (item.decision.urgent) {
          const alertRef = db.collection("adminAlerts").doc(`production_wait_${orderStatusDocKey(item.order.id)}`);
          const alertSnap = await alertRef.get();
          await alertRef.set({
            type: "production_wait",
            status: "open",
            severity: "high",
            orderId: item.order.id,
            orderNumber: publicOrderId(item.order),
            ageDays: item.decision.ageDays,
            message: "Paid order is still waiting for production.",
            createdAt: alertSnap.exists ? alertSnap.data()?.createdAt || now() : now(),
            updatedAt: now(),
          }, { merge: true });
        }
      } catch (err) {
        logger.error("Production waiting update failed", { orderId: item.order.id, error: err.message || "Email failed" });
      }
    }
  }
);

exports.sendScheduledOrderEmails = onSchedule(
  {
    region: "europe-west1",
    schedule: "every 5 minutes",
    timeZone: "Europe/Athens",
    secrets: [SMTP_USER, SMTP_PASS, ORDER_NOTIFICATION_FROM],
  },
  async () => {
    const snap = await db.collection(SCHEDULED_ORDER_EMAILS_COLLECTION)
      .where("status", "==", "pending")
      .limit(500)
      .get();
    const dueJobs = snap.docs
      .filter(doc => doc.data().scheduledAt?.toMillis?.() <= Date.now())
      .sort((a, b) => a.data().scheduledAt.toMillis() - b.data().scheduledAt.toMillis())
      .slice(0, 50);
    for (const jobDoc of dueJobs) {
      const claimed = await db.runTransaction(async transaction => {
        const current = await transaction.get(jobDoc.ref);
        if (!current.exists || current.data().status !== "pending") return false;
        transaction.update(jobDoc.ref, { status: "sending", startedAt: now(), updatedAt: now() });
        return true;
      });
      if (!claimed) continue;
      const job = jobDoc.data();
      try {
        const orderSnap = await db.collection("orders").doc(job.orderId).get();
        if (!orderSnap.exists) throw new Error("Order not found");
        const order = { id: orderSnap.id, ...orderSnap.data() };
        if (job.type === "locker_reminder" && job.automaticBoxNow === true) {
          const parcelKey = orderStatusDocKey(job.parcelId || "unknown");
          const latestEvent = normalizeOrderStatus(order.boxNowShipment?.parcelEvents?.[parcelKey]?.event).replace(/[_\s]+/g, "-");
          const review = order.boxNowNotificationReview || {};
	          const approved = ["approved", "automatic"].includes(String(review.status || "")) && String(review.parcelId || "") === String(job.parcelId || "");
          if (latestEvent !== "final-destination" || !approved) {
            const cancelReason = latestEvent !== "final-destination" ? `parcel_event_${latestEvent || "unknown"}` : "approval_missing";
            await jobDoc.ref.set({ status: "cancelled", cancelReason, cancelledAt: now(), updatedAt: now() }, { merge: true });
            continue;
          }
        }
        let result;
        if (job.type === "feedback") result = await sendOrderFeedbackEmail(order, { uid: job.createdBy || "scheduler" });
        else if (job.type === "locker_reminder") result = await sendOrderLockerReminderEmail(order, { uid: job.createdBy || "scheduler" });
        else if (job.type === "delay") result = await sendOrderDelayEmail(order, { uid: job.createdBy || "scheduler" }, job.language || "");
        else if (job.type === "shipping_date") result = await sendOrderShippingDateEmail(order, { uid: job.createdBy || "scheduler" });
        else result = await sendOrderStatusEmailOnce(order, job.previousFulfillmentStatus || "");
        await jobDoc.ref.set({ status: result?.skipped ? "skipped" : "sent", result: result || {}, sentAt: now(), updatedAt: now() }, { merge: true });
      } catch (err) {
        logger.error("Scheduled order email failed", { jobId: jobDoc.id, orderId: job.orderId, error: err.message });
        await jobDoc.ref.set({ status: "failed", error: err.message || "Email failed", updatedAt: now() }, { merge: true });
      }
    }
  }
);

exports.orderFeedback = onRequest(
  {
    region: "europe-west1",
    invoker: "public",
    secrets: [SMTP_USER, SMTP_PASS, ORDER_NOTIFICATION_FROM],
    cors: ALLOWED_ORIGIN_LIST,
  },
  async (req, res) => {
    try {
      if (req.method === "OPTIONS") return res.status(204).end();
      const token = String(req.query.token || req.body?.token || "").trim();
      if (!token) return jsonError(res, 400, "Missing feedback link.");
      const ref = db.collection(ORDER_FEEDBACK_COLLECTION).doc(createHash("sha256").update(token).digest("hex"));
      const snap = await ref.get();
      if (!snap.exists) return jsonError(res, 404, "This feedback link is invalid.");
      const feedback = snap.data() || {};
      if (req.method === "GET") {
        const expired = feedback.status !== "submitted" && couponDateMillis(feedback.expiresAt) > 0 && couponDateMillis(feedback.expiresAt) < Date.now();
        if (expired) return jsonError(res, 410, "This feedback link has expired.");
        return res.json({
          ok: true,
          orderNumber: feedback.orderNumber || "",
          customerName: feedback.customerName || "",
          language: feedback.language || "en",
          submitted: feedback.status === "submitted",
        });
      }
      if (req.method !== "POST") return jsonError(res, 405, "Use GET or POST.");
      const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
      const rating = Math.round(Number(body.rating || 0));
      if (rating < 1 || rating > 5) return jsonError(res, 400, "Choose a rating from 1 to 5.");
      const comment = String(body.comment || "").trim().slice(0, 2000);
      const publishConsent = body.publishConsent === true;
      const couponCode = feedbackCouponCode();
      const couponEndsAt = Timestamp.fromMillis(Date.now() + FEEDBACK_COUPON_LIFETIME_DAYS * 24 * 60 * 60 * 1000);
      const couponRef = db.collection(COUPONS_COLLECTION).doc(couponDocId(couponCode));
      const committedFeedback = await db.runTransaction(async transaction => {
        const currentSnap = await transaction.get(ref);
        if (!currentSnap.exists) throw Object.assign(new Error("This feedback link is invalid."), { status: 404 });
        const current = currentSnap.data() || {};
        if (current.status === "submitted") throw Object.assign(new Error("Feedback has already been submitted."), { status: 409 });
        if (couponDateMillis(current.expiresAt) > 0 && couponDateMillis(current.expiresAt) < Date.now()) {
          throw Object.assign(new Error("This feedback link has expired."), { status: 410 });
        }
        const coupon = {
          code: couponCode,
          active: true,
          type: "percent",
          percentOff: 10,
          amountOffCents: 0,
          currency: "eur",
          minimumSubtotalCents: 0,
          maxRedemptions: 1,
          maxRedemptionsPerCustomer: 1,
          redemptionCount: 0,
          allowedProductIds: [],
          startsAt: now(),
          endsAt: couponEndsAt,
          assignedEmail: current.testOnly === true ? GRUBZ_INFO_EMAIL : normalizedEmail(current.customerEmail || ""),
          testOnly: current.testOnly === true,
          source: "feedback_reward",
          feedbackId: ref.id,
          description: current.testOnly ? "TEST feedback reward (info@grubz.gr only)" : "10% feedback thank-you reward",
          createdAt: now(),
          updatedAt: now(),
        };
        transaction.create(couponRef, coupon);
        transaction.set(ref, {
          rating,
          comment,
          publishConsent,
          publishConsentAt: publishConsent ? now() : null,
          publishConsentVersion: "2026-10-18",
          status: "submitted",
          couponCode,
          couponEndsAt,
          couponId: couponRef.id,
          thankYouEmailStatus: "pending",
          submittedAt: now(),
          updatedAt: now(),
        }, { merge: true });
        if (!current.testOnly && current.customerKey) {
          transaction.set(db.collection(FEEDBACK_CUSTOMERS_COLLECTION).doc(current.customerKey), {
            status: "submitted", feedbackId: ref.id, couponCode, submittedAt: now(), updatedAt: now(),
          }, { merge: true });
        }
        return { ...current, couponEndsAt };
      });
      if (feedback.orderId && committedFeedback.testOnly !== true) {
        await db.collection("orders").doc(feedback.orderId).set({
          customerFeedback: {
            rating,
            comment,
            publishConsent,
            publishConsentAt: publishConsent ? now() : null,
            submittedAt: now(),
          },
          updatedAt: now(),
        }, { merge: true });
      }
      let thankYouEmail = { skipped: true, reason: "not_attempted" };
      try {
        thankYouEmail = await sendFeedbackThankYouEmail(ref, committedFeedback, couponCode);
      } catch (emailError) {
        logger.error("Feedback thank-you email failed", { feedbackId: ref.id, error: emailError.message || "Email failed" });
        thankYouEmail = { failed: true, error: emailError.message || "Email failed" };
      }
      if (committedFeedback.testOnly !== true) {
        try {
          await sendFeedbackAdminNotification(ref, { ...committedFeedback, rating, comment, publishConsent }, "feedback_submitted");
        } catch (notificationError) {
          logger.error("Feedback admin notification failed", { feedbackId: ref.id, error: notificationError.message || "Email failed" });
          await ref.set({ feedbackAdminNotificationStatus: "failed", feedbackAdminNotificationError: notificationError.message || "Email failed", updatedAt: now() }, { merge: true }).catch(() => {});
        }
      }
      return res.json({ ok: true, thankYouEmailSent: !thankYouEmail.skipped && !thankYouEmail.failed });
    } catch (err) {
      logger.error("Order feedback failed", { error: err.message || "Order feedback failed" });
      return jsonError(res, Number(err.status || 400), err.message || "Feedback could not be saved.");
    }
  }
);

exports.publicFeedback = onRequest(
  {
    region: "europe-west1",
    invoker: "public",
    cors: ALLOWED_ORIGIN_LIST,
  },
  async (req, res) => {
    try {
      if (req.method === "OPTIONS") return res.status(204).end();
      if (req.method !== "GET") return jsonError(res, 405, "Use GET.");
      const snap = await db.collection(ORDER_FEEDBACK_COLLECTION)
        .where("publishConsent", "==", true)
        .limit(100)
        .get();
      const feedback = publicFeedbackRows(snap.docs.map(doc => doc.data() || {}));
      res.set("Cache-Control", "public, max-age=300, s-maxage=300");
      return res.json({ ok:true, feedback });
    } catch (err) {
      logger.error("Public feedback failed", { error:err.message || "Feedback could not load" });
      return jsonError(res, 500, "Feedback could not load.");
    }
  }
);

async function feedbackBulkEligibility() {
  const [ordersSnap, claimsSnap, feedbackSnap] = await Promise.all([
    db.collection("orders").orderBy("createdAt", "desc").limit(1000).get(),
    db.collection(FEEDBACK_CUSTOMERS_COLLECTION).limit(1000).get(),
    db.collection(ORDER_FEEDBACK_COLLECTION).orderBy("createdAt", "desc").limit(1000).get(),
  ]);
  const claimed = new Map(claimsSnap.docs.map(doc => [doc.id, doc.data() || {}]));
  for (const doc of feedbackSnap.docs) {
    const row = doc.data() || {};
    if (row.testOnly === true) continue;
    const email = normalizedEmail(row.customerEmail || "");
    if (!email) continue;
    const key = feedbackCustomerKey(email);
    const existing = claimed.get(key);
    if (!existing || row.status === "submitted") claimed.set(key, { status: row.status || "pending", feedbackId: doc.id });
  }
  const customers = new Map();
  const counts = { deliveredOrders: 0, eligible: 0, deliveredTooRecently: 0, missingDeliveredAt: 0, alreadyInvited: 0, alreadySubmitted: 0, missingEmail: 0, duplicateCustomers: 0 };
  for (const doc of ordersSnap.docs) {
    const order = { id: doc.id, ...doc.data() };
    if (normalizeOrderStatus(order.fulfillmentStatus) !== "delivered" || String(order.status || "").toLowerCase() === "cancelled") continue;
    counts.deliveredOrders += 1;
    const deliveryAge = feedbackDeliveryAgeEligibility(order);
    if (!deliveryAge.eligible) {
      if (deliveryAge.reason === "missing_delivered_at") counts.missingDeliveredAt += 1;
      else counts.deliveredTooRecently += 1;
      continue;
    }
    const email = await resolveOrderCustomerEmail(order);
    if (!email || !validEmailAddress(email)) { counts.missingEmail += 1; continue; }
    const key = feedbackCustomerKey(email);
    if (customers.has(key)) { counts.duplicateCustomers += 1; continue; }
    const claim = claimed.get(key);
    if (claim?.status === "submitted") { counts.alreadySubmitted += 1; continue; }
    if (claim?.status === "pending") { counts.alreadyInvited += 1; continue; }
    customers.set(key, order);
  }
  counts.eligible = customers.size;
  return { counts, orders: [...customers.values()] };
}

async function sendBulkFeedbackRequests(adminUser, { testOnly = false, feedbackBaseUrl = GRUBZ_URL } = {}) {
  const eligibility = await feedbackBulkEligibility();
  let selectedOrders = eligibility.orders.slice(0, 250);
  if (testOnly) {
    const snap = await db.collection("orders").orderBy("createdAt", "desc").limit(250).get();
    selectedOrders = [];
    for (const doc of snap.docs) {
      const order = { id: doc.id, ...doc.data() };
      if (normalizeOrderStatus(order.fulfillmentStatus) !== "delivered" || String(order.status || "").toLowerCase() === "cancelled") continue;
      const email = await resolveOrderCustomerEmail(order);
      if (email && validEmailAddress(email)) { selectedOrders = [order]; break; }
    }
  }
  if (!selectedOrders.length) throw Object.assign(new Error(`No customers with orders delivered at least ${FEEDBACK_DELIVERY_MINIMUM_AGE_DAYS} days ago were eligible.`), { status: 400 });
  const results = [];
  let monitoringBccSent = false;
  for (const order of selectedOrders) {
    try {
      const result = await sendOrderFeedbackEmail(order, adminUser, {
        testOnly,
        feedbackBaseUrl,
        includeMonitoringBcc: !testOnly && !monitoringBccSent,
      });
      if (!testOnly && !result.skipped && !monitoringBccSent) monitoringBccSent = true;
      results.push({ orderId: order.id, email: await resolveOrderCustomerEmail(order), ok: !result.skipped, ...result });
    } catch (err) {
      results.push({ orderId: order.id, email: await resolveOrderCustomerEmail(order), ok: false, error: err.message || "Email failed" });
    }
  }
  return {
    testOnly,
    attempted: results.length,
    sent: results.filter(item => item.ok).length,
    skipped: results.filter(item => item.skipped).length,
    failed: results.filter(item => !item.ok && !item.skipped).length,
    remainingEligible: testOnly ? eligibility.counts.eligible : Math.max(0, eligibility.counts.eligible - selectedOrders.length),
    results,
  };
}

exports.adminFeedback = onRequest(
  { region: "europe-west1", invoker: "public", secrets: [SMTP_USER, SMTP_PASS, ORDER_NOTIFICATION_FROM], cors: ALLOWED_ORIGIN_LIST },
  async (req, res) => {
    try {
      if (req.method === "OPTIONS") return res.status(204).end();
      const adminUser = await requireAdmin(req);
      if (req.method === "GET") {
        const snap = await db.collection(ORDER_FEEDBACK_COLLECTION).orderBy("createdAt", "desc").limit(500).get();
        const feedback = snap.docs.map(doc => {
          const row = doc.data() || {};
          return {
            id: doc.id,
            orderId: row.orderId || "",
            orderNumber: row.orderNumber || "",
            customerName: row.customerName || "",
            customerEmail: row.customerEmail || "",
            language: row.language || "en",
            testOnly: row.testOnly === true,
            status: row.status || "pending",
            rating: Number(row.rating || 0),
            comment: row.comment || "",
            publishConsent: row.publishConsent === true,
            publishConsentAt: row.publishConsentAt || null,
            publishConsentVersion: row.publishConsentVersion || "",
            publicationConsentEmailStatus: row.publicationConsentEmailStatus || "",
            publicationConsentEmailSentAt: row.publicationConsentEmailSentAt || null,
            reviewed: row.reviewed === true,
            internalNote: row.internalNote || "",
            createdAt: row.createdAt || null,
            submittedAt: row.submittedAt || null,
            couponCode: row.couponCode || "",
            couponEndsAt: row.couponEndsAt || null,
            thankYouEmailStatus: row.thankYouEmailStatus || "",
            reviewedAt: row.reviewedAt || null,
            reviewedBy: row.reviewedBy || "",
          };
        });
        const productionFeedback = feedback.filter(row => row.testOnly !== true);
        const submitted = productionFeedback.filter(row => row.status === "submitted" && row.rating > 0);
        const distribution = [1, 2, 3, 4, 5].map(rating => ({
          rating,
          count: submitted.filter(row => row.rating === rating).length,
        }));
        const average = submitted.length
          ? submitted.reduce((sum, row) => sum + row.rating, 0) / submitted.length
          : 0;
        return res.json({
          ok: true,
          feedback,
          summary: {
            requests: productionFeedback.length,
            responses: submitted.length,
            awaitingReview: submitted.filter(row => !row.reviewed).length,
            averageRating: Number(average.toFixed(2)),
            responseRate: productionFeedback.length ? Number(((submitted.length / productionFeedback.length) * 100).toFixed(1)) : 0,
            distribution,
          },
        });
      }
      if (req.method === "POST") {
        const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
        const action = String(body.action || "").trim();
        if (action === "previewBulk") {
          const eligibility = await feedbackBulkEligibility();
          return res.json({ ok: true, counts: eligibility.counts, sample: eligibility.orders.slice(0, 10).map(order => ({
            orderId: order.id, orderNumber: publicOrderId(order), customerName: order.customer?.name || order.shipping?.name || "", customerEmail: order.customer?.email || "",
          })) });
        }
        if (action === "sendBulk") return res.json({ ok: true, ...(await sendBulkFeedbackRequests(adminUser)) });
        if (action === "sendBulkTest") {
          const origin = String(req.headers.origin || "").trim();
          const feedbackBaseUrl = isLocalRequest(req) && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin) ? origin : GRUBZ_URL;
          return res.json({ ok: true, ...(await sendBulkFeedbackRequests(adminUser, { testOnly: true, feedbackBaseUrl })) });
        }
        if (action === "retryThankYouEmail") {
          const id = String(body.id || "").trim();
          if (!id || id.includes("/")) return jsonError(res, 400, "Missing feedback ID.");
          const feedbackRef = db.collection(ORDER_FEEDBACK_COLLECTION).doc(id);
          const feedbackSnap = await feedbackRef.get();
          if (!feedbackSnap.exists) return jsonError(res, 404, "Feedback not found.");
          const row = feedbackSnap.data() || {};
          if (row.status !== "submitted" || !row.couponCode) return jsonError(res, 400, "This feedback has no reward email to retry.");
          const result = await sendFeedbackThankYouEmail(feedbackRef, row, row.couponCode);
          return res.json({ ok: true, result });
        }
        if (action === "sendPublicationConsentEmail" || action === "sendPublicationConsentTestEmail") {
          const testOnly = action === "sendPublicationConsentTestEmail";
          const id = String(body.id || "").trim();
          if (!id || id.includes("/")) return jsonError(res, 400, "Missing feedback ID.");
          const feedbackRef = db.collection(ORDER_FEEDBACK_COLLECTION).doc(id);
          const feedbackSnap = await feedbackRef.get();
          if (!feedbackSnap.exists) return jsonError(res, 404, "Feedback not found.");
          const row = feedbackSnap.data() || {};
          if (row.status !== "submitted") return jsonError(res, 400, "Feedback has not been submitted yet.");
          if (!testOnly && row.publishConsent === true) return jsonError(res, 400, "Publication consent has already been granted.");
          if (!testOnly && (row.publicationConsentEmailSentAt || row.publicationConsentEmailStatus === "sent")) {
            return jsonError(res, 409, "A publication-consent email has already been sent for this feedback.");
          }
          const recipientEmail = testOnly ? GRUBZ_INFO_EMAIL : normalizedEmail(row.customerEmail || "");
          if (!recipientEmail) return jsonError(res, 400, "This feedback has no customer email address.");
          const consentToken = randomUUID();
          const consentTokenHash = createHash("sha256").update(consentToken).digest("hex");
          const consentExpiresAt = Timestamp.fromMillis(Date.now() + 30 * 24 * 60 * 60 * 1000);
          const consentRecordId = testOnly ? randomUUID() : id;
          const consentUrl = `${GRUBZ_URL}/feedback/consent/?id=${encodeURIComponent(consentRecordId)}&token=${encodeURIComponent(consentToken)}${testOnly ? "&test=1" : ""}`;
          const greek = normalizeOrderLanguage(row.language) === "el";
          const customerName = String(row.customerName || "").trim();
          const greeting = customerName ? (greek ? `Γεια σου ${customerName},` : `Hi ${customerName},`) : (greek ? "Γεια σου," : "Hello,");
          const subjectBase = greek ? "Μπορούμε να δημοσιεύσουμε την αξιολόγησή σου;" : "May we publish your GRUBZ feedback?";
          const subject = testOnly ? `[TEST] ${subjectBase}` : subjectBase;
          const text = greek
            ? `${greeting}\n\nΣε ευχαριστούμε για την αξιολόγησή σου. Θα θέλαμε την άδειά σου για να τη δημοσιεύσουμε στα κανάλια της GRUBZ. Μπορεί να εμφανιστεί μόνο το μικρό σου όνομα· το email και τα στοιχεία της παραγγελίας σου δεν θα δημοσιευτούν.\n\nΔώσε τη συγκατάθεσή σου εδώ: ${consentUrl}\n\nΟ σύνδεσμος λήγει σε 30 ημέρες. Αν δεν θέλεις να δώσεις άδεια, δεν χρειάζεται να κάνεις τίποτα.`
            : `${greeting}\n\nThank you for your feedback. We would like your permission to publish it on GRUBZ channels. Only your first name may be shown; your email and order details will not be published.\n\nGive your consent here: ${consentUrl}\n\nThis link expires in 30 days. If you do not wish to grant permission, you do not need to do anything.`;
          const html = `<p>${escapeHtml(greeting)}</p><p>${greek ? "Σε ευχαριστούμε για την αξιολόγησή σου. Θα θέλαμε την άδειά σου για να τη δημοσιεύσουμε στα κανάλια της GRUBZ. Μπορεί να εμφανιστεί μόνο το μικρό σου όνομα· το email και τα στοιχεία της παραγγελίας σου δεν θα δημοσιευτούν." : "Thank you for your feedback. We would like your permission to publish it on GRUBZ channels. Only your first name may be shown; your email and order details will not be published."}</p><p><a href="${escapeHtml(consentUrl)}" style="display:inline-block;padding:12px 18px;border-radius:10px;background:#18181b;color:#fff;text-decoration:none;font-weight:700">${greek ? "Δώσε συγκατάθεση" : "Give consent"}</a></p><p>${greek ? "Ο σύνδεσμος λήγει σε 30 ημέρες. Αν δεν θέλεις να δώσεις άδεια, δεν χρειάζεται να κάνεις τίποτα." : "This link expires in 30 days. If you do not wish to grant permission, you do not need to do anything."}</p>`;
          const result = await sendEmail({ to: recipientEmail, from: secretValue(ORDER_NOTIFICATION_FROM, defaultNotificationFrom()), subject, text, html });
          const consentUpdate = {
            publicationConsentTokenHash: consentTokenHash,
            publicationConsentExpiresAt: consentExpiresAt,
            publicationConsentEmailStatus: result.skipped ? "skipped" : "sent",
            publicationConsentEmailSentAt: result.skipped ? null : now(),
            publicationConsentEmailSentBy: adminUser.uid || "",
            updatedAt: now(),
          };
          if (testOnly) {
            await db.collection("feedbackPublicationConsentTests").doc(consentRecordId).set({ ...consentUpdate, sourceFeedbackId: id, customerName: row.customerName || "", customerEmail: GRUBZ_INFO_EMAIL, language: row.language || "en", status: "pending", testOnly: true, createdAt: now() });
          } else {
            await feedbackRef.set(consentUpdate, { merge: true });
          }
          return res.json({ ok: true, result });
        }
        return jsonError(res, 400, "Unknown feedback action.");
      }
      if (req.method === "PATCH") {
        const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
        const id = String(body.id || "").trim();
        if (!id || id.includes("/")) return jsonError(res, 400, "Missing feedback ID.");
        const ref = db.collection(ORDER_FEEDBACK_COLLECTION).doc(id);
        const snap = await ref.get();
        if (!snap.exists) return jsonError(res, 404, "Feedback not found.");
        const existing = snap.data() || {};
        const reviewed = body.reviewed === true;
        const update = {
          reviewed,
          internalNote: String(body.internalNote || "").trim().slice(0, 2000),
          reviewedAt: reviewed ? now() : null,
          reviewedBy: reviewed ? adminUser.uid || "" : "",
          updatedAt: now(),
        };
        await ref.set(update, { merge: true });
        if (existing.orderId && existing.testOnly !== true) {
          await db.collection("orders").doc(existing.orderId).update({
            "customerFeedback.reviewed": reviewed,
            "customerFeedback.internalNote": update.internalNote,
            "customerFeedback.reviewedAt": update.reviewedAt,
            updatedAt: now(),
          });
        }
        return res.json({ ok: true });
      }
      if (req.method === "DELETE") {
        const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
        const id = String(req.query.id || body.id || "").trim();
        if (!id || id.includes("/")) return jsonError(res, 400, "Missing feedback ID.");
        const ref = db.collection(ORDER_FEEDBACK_COLLECTION).doc(id);
        const snap = await ref.get();
        if (!snap.exists) return jsonError(res, 404, "Feedback not found.");
        const existing = snap.data() || {};
        await ref.delete();
        if (existing.testOnly === true && existing.couponId) {
          await db.collection(COUPONS_COLLECTION).doc(existing.couponId).delete().catch(() => {});
        }
        if (existing.testOnly !== true && existing.customerKey && existing.status !== "submitted") {
          await db.collection(FEEDBACK_CUSTOMERS_COLLECTION).doc(existing.customerKey).delete().catch(() => {});
        }
        if (existing.status === "submitted" && existing.orderId && existing.testOnly !== true) {
          const orderRef = db.collection("orders").doc(existing.orderId);
          const orderSnap = await orderRef.get();
          if (orderSnap.exists) {
            const storedFeedback = orderSnap.data()?.customerFeedback || {};
            const storedSubmittedAt = millisFromTimestamp(storedFeedback.submittedAt);
            const deletedSubmittedAt = millisFromTimestamp(existing.submittedAt);
            if (!storedSubmittedAt || !deletedSubmittedAt || storedSubmittedAt === deletedSubmittedAt) {
              await orderRef.set({ customerFeedback: FieldValue.delete(), updatedAt: now() }, { merge: true });
            }
          }
        }
        logger.info("Admin deleted customer feedback", { feedbackId: id, orderId: existing.orderId || "", adminUid: adminUser.uid || "" });
        return res.json({ ok: true });
      }
      return jsonError(res, 405, "Use GET, POST, PATCH, or DELETE.");
    } catch (err) {
      return adminError(res, err);
    }
  }
);

exports.feedbackPublicationConsent = onRequest(
  { region: "europe-west1", invoker: "public", secrets: [SMTP_USER, SMTP_PASS, ORDER_NOTIFICATION_FROM], cors: ALLOWED_ORIGIN_LIST },
  async (req, res) => {
    try {
      if (req.method === "OPTIONS") return res.status(204).end();
      const id = String(req.query.id || req.body?.id || "").trim();
      const token = String(req.query.token || req.body?.token || "").trim();
      const testOnly = String(req.query.test || req.body?.test || "") === "1";
      if (!id || id.includes("/") || !token) return jsonError(res, 400, "Invalid consent link.");
      const ref = db.collection(testOnly ? "feedbackPublicationConsentTests" : ORDER_FEEDBACK_COLLECTION).doc(id);
      const snap = await ref.get();
      if (!snap.exists) return jsonError(res, 404, "Invalid consent link.");
      const row = snap.data() || {};
      const suppliedHash = createHash("sha256").update(token).digest("hex");
      const validToken = row.publicationConsentTokenHash && safeTimingEqual(suppliedHash, row.publicationConsentTokenHash);
      if (!validToken) return jsonError(res, 404, "Invalid consent link.");
      if (row.publishConsent === true) return res.json({ ok: true, granted: true, language: row.language || "en" });
      if (couponDateMillis(row.publicationConsentExpiresAt) < Date.now()) return jsonError(res, 410, "This consent link has expired.");
      if (req.method === "GET") return res.json({ ok: true, granted: false, language: row.language || "en", customerName: row.customerName || "" });
      if (req.method !== "POST") return jsonError(res, 405, "Use GET or POST.");
      if (req.body?.publishConsent !== true) return jsonError(res, 400, "Please confirm publication permission.");
      const consentAt = now();
      await ref.set({ publishConsent: true, publishConsentAt: consentAt, publishConsentVersion: "2026-10-18", publicationConsentTokenHash: FieldValue.delete(), publicationConsentCompletedAt: consentAt, updatedAt: consentAt }, { merge: true });
      if (row.orderId && row.testOnly !== true && !testOnly) {
        await db.collection("orders").doc(row.orderId).set({ "customerFeedback.publishConsent": true, "customerFeedback.publishConsentAt": consentAt, updatedAt: consentAt }, { merge: true });
      }
      if (!testOnly && row.testOnly !== true) {
        try {
          await sendFeedbackAdminNotification(ref, row, "publication_consent_granted");
        } catch (notificationError) {
          logger.error("Publication consent admin notification failed", { feedbackId: id, error: notificationError.message || "Email failed" });
          await ref.set({ publicationConsentAdminNotificationStatus: "failed", publicationConsentAdminNotificationError: notificationError.message || "Email failed", updatedAt: now() }, { merge: true }).catch(() => {});
        }
      }
      return res.json({ ok: true, granted: true, language: row.language || "en" });
    } catch (err) {
      logger.error("Feedback publication consent failed", { error: err.message || "Consent failed" });
      return jsonError(res, Number(err.status || 400), err.message || "Consent could not be saved.");
    }
  }
);

async function sendUserSignupNotification(user = {}) {
  const uid = user.uid || user.email || randomUUID();
  const notificationRef = db.collection("userNotifications").doc(`signup_${uid}`);
  const notificationSnap = await notificationRef.get();
  if (notificationSnap.exists && notificationSnap.data()?.status === "sent") {
    logger.info("Signup email notification already sent", { uid: user.uid || "" });
    return { skipped: true, reason: "already_sent" };
  }

  await notificationRef.set({
    type: "user_signup",
    uid: user.uid || "",
    email: user.email || "",
    status: "sending",
    createdAt: notificationSnap.exists ? notificationSnap.data()?.createdAt || now() : now(),
    lastAttemptAt: now(),
  }, { merge: true });

  try {
    const to = await systemNotificationRecipientEmail();
    const from = secretValue(ORDER_NOTIFICATION_FROM, defaultNotificationFrom());
    const message = buildUserSignupNotification(user);
    const result = await sendEmail({ to, from, ...message });
    await notificationRef.set({
      status: result.skipped ? "skipped" : "sent",
      result,
      updatedAt: now(),
      sentAt: result.skipped ? null : now(),
    }, { merge: true });
    return result;
  } catch (err) {
    await notificationRef.set({
      status: "failed",
      error: err.message || "Signup email failed",
      updatedAt: now(),
    }, { merge: true });
    throw err;
  }
}

const corsMw = cors({
  origin: (origin, cb) => {
    if (!origin || ALLOWED_ORIGINS.has(origin)) return cb(null, true);
    cb(new Error("Not allowed by CORS"));
  },
  credentials: true,
});

// Where to return users after checkout:
const HOSTING_BASE = "https://www.grubz.gr";

function allowOrigin(origin) {
  return (
    !origin ||
    /^https?:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin) ||
    origin === "https://grubz.gr" ||
    origin === "https://www.grubz.gr"
  );
}

function isLocalHostValue(value = "") {
  return /(^|\/\/|\s)(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(String(value || ""));
}

function isLocalRequest(req) {
  return [
    req.headers.origin,
    req.headers.referer,
    req.headers.host,
    req.headers["x-forwarded-host"],
    req.headers["x-original-host"],
  ].some(isLocalHostValue);
}

exports.verifyCheckout = onRequest(
  { region: "europe-west1", invoker: "public", secrets: STRIPE_SECRETS },
  async (req, res) => {
    // CORS (simple & preflight)
    const origin = req.headers.origin || "";
    if (allowOrigin(origin)) {
      res.set("Access-Control-Allow-Origin", origin || "*");
      res.set("Vary", "Origin");
      res.set("Access-Control-Allow-Headers", "authorization, content-type");
      res.set("Access-Control-Allow-Methods", "GET, OPTIONS");
    }
    if (req.method === "OPTIONS") return res.status(204).end();
    if (req.method !== "GET") return res.status(405).send("Use GET");

    try {
      const uid = await uidFromAuthHeader(req);
      const sid = String(req.query.sid || "").trim();
      if (!sid) return res.status(400).json({ error: "Missing sid" });

      // Stripe Checkout session IDs identify their environment. The success
      // page is always hosted on production, including checkouts created by a
      // local storefront, so request origin cannot safely select the key here.
      const stripeMode = sid.startsWith("cs_test_") ? "test" : "live";
      const stripeSecret = stripeSecretForMode(stripeMode);
      if (!stripeSecret) throw new Error(`Stripe ${stripeMode} secret is not configured`);
      const stripe = stripeClient(stripeSecret);
      const session = await stripe.checkout.sessions.retrieve(sid);

      if (session?.metadata?.uid && session.metadata.uid !== "guest" && !uid) {
        return res.status(401).json({ error: "Unauthorized" });
      }

      if (session?.metadata?.uid && session.metadata.uid !== "guest" && session.metadata.uid !== uid) {
        return res.status(403).json({ error: "Forbidden" });
      }

      const paid =
        session?.status === "complete" && session?.payment_status === "paid";

      const order = paid ? await upsertOrderFromSession(session) : null;
      if (paid && order) await expireOtherCourierQuoteCheckouts(order, session);

      return res.json({
        paid,
        orderNumber: order?.orderNumber || session?.metadata?.orderNumber || "",
        amount_total: session?.amount_total || null,
        currency: session?.currency || null,
        items: (order?.items || []).map((item) => ({
          id: String(item?.id || item?.productId || "").trim(),
          quantity: Math.max(1, Number(item?.quantity || item?.qty || 1)),
        })).filter((item) => item.id),
        inventoryState: order?.inventoryState || (paid ? "reserved" : "none"),
      });
    } catch (e) {
      console.error("verifyCheckout error:", e);
      return res.status(400).json({ error: e.message || "Verify failed" });
    }
  }
);

exports.userBootstrap = beforeUserCreated(
  {
    region: "europe-west1",
    secrets: [
      SMTP_USER,
      SMTP_PASS,
      ORDER_NOTIFICATION_EMAIL,
      ORDER_NOTIFICATION_FROM,
    ],
  },
  async (event) => {
    const user = event.data || {};
    const { uid, email } = user;
    const emailKey = normalizedEmail(email);
    if (emailKey) {
      try {
        const existingUser = await getAdminAuth().getUserByEmail(emailKey);
        if (existingUser?.uid && existingUser.uid !== uid) {
          logger.warn("Duplicate signup blocked", {
            attemptedUid: uid || "",
            existingUid: existingUser.uid,
            email: emailKey,
          });
          throw new HttpsError("already-exists", "That email is already registered.");
        }
      } catch (err) {
        if (err instanceof HttpsError) throw err;
        if (err?.code !== "auth/user-not-found") {
          logger.error("Duplicate signup check failed", {
            uid: uid || "",
            email: emailKey,
            error: err.message || "Duplicate signup check failed",
          });
          throw new HttpsError("internal", "Could not verify this email address. Please try again.");
        }
      }
    }
    if (emailKey) {
      const reservationRef = db.collection(EMAIL_RESERVATIONS_COLLECTION).doc(emailReservationDocId(emailKey));
      try {
        await db.runTransaction(async (transaction) => {
          const reservationSnap = await transaction.get(reservationRef);
          const reservedUid = reservationSnap.exists ? reservationSnap.data()?.uid || "" : "";
          if (reservedUid && reservedUid !== uid) {
            throw new HttpsError("already-exists", "That email is already registered.");
          }
          transaction.set(reservationRef, {
            email: emailKey,
            uid: uid || "",
            createdAt: reservationSnap.exists ? reservationSnap.data()?.createdAt || now() : now(),
            updatedAt: now(),
          }, { merge: true });
        });
      } catch (err) {
        if (err instanceof HttpsError) {
          logger.warn("Duplicate signup blocked by email reservation", {
            attemptedUid: uid || "",
            email: emailKey,
          });
          throw err;
        }
        logger.error("Email reservation failed", {
          uid: uid || "",
          email: emailKey,
          error: err.message || "Email reservation failed",
        });
        throw new HttpsError("internal", "Could not reserve this email address. Please try again.");
      }
    }
    try {
      await db.doc(`users/${uid}`).set(
        { email: email || null, emailLower: emailKey || null, createdAt: Timestamp.now(), shipping: null },
        { merge: true }
      );
    } catch (err) {
      console.error("userBootstrap failed", err);
    }

    try {
      await sendUserSignupNotification(user);
    } catch (err) {
      logger.error("Signup email notification failed", {
        uid: uid || "",
        email: email || "",
        error: err.message || "Signup email failed",
      });
    }
    return;
  }
);

async function uidFromBearer(req) {
  const decoded = await authUserFromBearer(req);
  return decoded?.uid || null;
}

async function authUserFromBearer(req) {
  const m = (req.headers.authorization || "").match(/^Bearer (.+)$/);
  if (!m) return null;
  try {
    return await getAdminAuth().verifyIdToken(m[1]);
  } catch {
    return null;
  }
}

function jsonError(res, code, message, extra = {}) {
  return res.status(code).json({ error: message, ...extra });
}

function secretValue(secret, fallback = "") {
  try {
    return secret.value() || fallback;
  } catch {
    return fallback;
  }
}

function sanitizeStripeMode(mode) {
  const value = String(mode || "test").trim().toLowerCase();
  if (value !== "test" && value !== "live") throw new Error("Stripe mode must be test or live");
  return value;
}

function sanitizeStripeSettings(input = {}) {
  return {
    mode: sanitizeStripeMode(input.mode || input.stripeMode || "test"),
    updatedAt: now(),
  };
}

async function getStripeSettings() {
  const snap = await db.doc(STRIPE_SETTINGS_DOC).get();
  if (!snap.exists) return { mode: "test" };
  const data = snap.data() || {};
  return { mode: data.mode === "live" ? "live" : "test" };
}

async function effectiveStripeSettings(req = null, options = {}) {
  const settings = await getStripeSettings();
  if (options.forceLocalEnvironment !== false && req && isLocalRequest(req)) {
    return {
      ...settings,
      savedMode: settings.mode,
      mode: "test",
      localEnvironmentForced: true,
    };
  }
  return {
    ...settings,
    savedMode: settings.mode,
    localEnvironmentForced: false,
  };
}

function stripeSecretForMode(mode) {
  if (mode === "live") {
    return secretValue(STRIPE_SECRET_KEY_LIVE);
  }
  return secretValue(STRIPE_SECRET_KEY_TEST, secretValue(STRIPE_SECRET_KEY));
}

function stripeWebhookSecretForMode(mode) {
  if (mode === "live") {
    return secretValue(STRIPE_WEBHOOK_SECRET_LIVE);
  }
  return secretValue(STRIPE_WEBHOOK_SECRET_TEST, secretValue(STRIPE_WEBHOOK_SECRET));
}

async function activeStripeConfig(req = null, options = {}) {
  const settings = await effectiveStripeSettings(req, options);
  const mode = settings.localEnvironmentForced
    ? "test"
    : (options.mode ? sanitizeStripeMode(options.mode) : settings.mode);
  const secret = stripeSecretForMode(mode);
  if (!secret) throw new Error(`Stripe ${mode} secret is not configured`);
  return {
    mode,
    savedMode: settings.savedMode,
    localEnvironmentForced: settings.localEnvironmentForced === true,
    secret,
    stripe: stripeClient(secret),
  };
}

function normalizeBoxNowBase() {
  return BOXNOW_API_BASE_URL.replace(/\/+$/, "");
}

function sanitizeBoxNowEnvironment(value) {
  const env = String(value || "stage").trim().toLowerCase();
  if (env === "live") return "production";
  if (!BOXNOW_ENVIRONMENTS[env]) throw new Error("BOX NOW environment must be stage or production");
  return env;
}

function maskedSecret(value) {
  const s = String(value || "");
  if (!s) return "";
  if (s.length <= 8) return "********";
  return `${s.slice(0, 4)}...${s.slice(-4)}`;
}

function defaultBoxNowSettings() {
  return {
    activeEnvironment: "stage",
    webhookEnvironment: "stage",
    stage: {
      clientId: "",
      clientSecret: "",
      partnerId: "",
      webhookSecret: "",
      originLocationId: "",
      originContactName: "GRUBZ",
      originContactEmail: GRUBZ_INFO_EMAIL,
      originContactNumber: "",
    },
    production: {
      clientId: secretValue(BOXNOW_CLIENT_ID),
      clientSecret: secretValue(BOXNOW_CLIENT_SECRET),
      partnerId: secretValue(BOXNOW_PARTNER_ID),
      webhookSecret: "",
      originLocationId: "",
      originContactName: "GRUBZ",
      originContactEmail: GRUBZ_INFO_EMAIL,
      originContactNumber: "",
    },
  };
}

function sanitizeBoxNowEnvConfig(input = {}, existing = {}) {
  const clear = input.clear === true;
  const keepOrValue = (key, max = 2000) => {
    if (clear) return "";
    if (Object.prototype.hasOwnProperty.call(input, key)) {
      return String(input[key] || "").trim().slice(0, max);
    }
    return String(existing[key] || "").trim().slice(0, max);
  };
  return {
    clientId: keepOrValue("clientId"),
    clientSecret: keepOrValue("clientSecret", 4000),
    partnerId: keepOrValue("partnerId"),
    webhookSecret: keepOrValue("webhookSecret", 4000),
    originLocationId: keepOrValue("originLocationId"),
    originContactName: keepOrValue("originContactName") || "GRUBZ",
    originContactEmail: keepOrValue("originContactEmail") || GRUBZ_INFO_EMAIL,
    originContactNumber: keepOrValue("originContactNumber"),
  };
}

function publicBoxNowSettings(settings = {}) {
  const envs = {};
  for (const env of Object.keys(BOXNOW_ENVIRONMENTS)) {
    const config = settings[env] || {};
    envs[env] = {
      clientIdSet: Boolean(config.clientId),
      clientIdMasked: maskedSecret(config.clientId),
      clientSecretSet: Boolean(config.clientSecret),
      clientSecretMasked: maskedSecret(config.clientSecret),
      partnerIdSet: Boolean(config.partnerId),
      partnerIdMasked: maskedSecret(config.partnerId),
      webhookSecretSet: Boolean(config.webhookSecret),
      webhookSecretMasked: maskedSecret(config.webhookSecret),
      originLocationId: config.originLocationId || "",
      originContactName: config.originContactName || "GRUBZ",
      originContactEmail: config.originContactEmail || GRUBZ_INFO_EMAIL,
      originContactNumber: config.originContactNumber || "",
      apiBaseUrl: BOXNOW_ENVIRONMENTS[env].apiBaseUrl,
      locationBaseUrl: BOXNOW_ENVIRONMENTS[env].locationBaseUrl,
    };
  }
  return {
    activeEnvironment: sanitizeBoxNowEnvironment(settings.activeEnvironment || "stage"),
    webhookEnvironment: sanitizeBoxNowEnvironment(settings.webhookEnvironment || "stage"),
    environments: envs,
  };
}

function forceBoxNowStageForLocal(settings = {}, req = null) {
  if (!req || !isLocalRequest(req)) {
    return {
      ...settings,
      localEnvironmentForced: false,
      savedActiveEnvironment: settings.activeEnvironment || "stage",
    };
  }
  return {
    ...settings,
    activeEnvironment: "stage",
    savedActiveEnvironment: settings.activeEnvironment || "stage",
    localEnvironmentForced: true,
  };
}

async function getBoxNowSettings({ includeSecrets = false } = {}) {
  const defaults = defaultBoxNowSettings();
  const snap = await db.doc(BOXNOW_SETTINGS_DOC).get();
  const stored = snap.exists ? snap.data() || {} : {};
  const settings = {
    activeEnvironment: sanitizeBoxNowEnvironment(stored.activeEnvironment || defaults.activeEnvironment),
    webhookEnvironment: sanitizeBoxNowEnvironment(stored.webhookEnvironment || defaults.webhookEnvironment),
    stage: sanitizeBoxNowEnvConfig(stored.stage || {}, defaults.stage),
    production: sanitizeBoxNowEnvConfig(stored.production || {}, defaults.production),
  };
  return includeSecrets ? settings : publicBoxNowSettings(settings);
}

async function getEffectiveBoxNowSettings(req = null, options = {}) {
  const settings = await getBoxNowSettings(options);
  if (options.forceLocalEnvironment === false) {
    return {
      ...settings,
      localEnvironmentForced: false,
      savedActiveEnvironment: settings.activeEnvironment || "stage",
    };
  }
  return forceBoxNowStageForLocal(settings, req);
}

async function saveBoxNowSettings(input = {}, adminUser = {}) {
  const existing = await getBoxNowSettings({ includeSecrets: true });
  const activeEnvironment = sanitizeBoxNowEnvironment(input.activeEnvironment || existing.activeEnvironment);
  const webhookEnvironment = sanitizeBoxNowEnvironment(input.webhookEnvironment || existing.webhookEnvironment || "stage");
  const settings = {
    activeEnvironment,
    webhookEnvironment,
    stage: sanitizeBoxNowEnvConfig(input.stage || {}, existing.stage),
    production: sanitizeBoxNowEnvConfig(input.production || {}, existing.production),
    updatedAt: now(),
    updatedBy: adminUser.uid || "",
  };
  await db.doc(BOXNOW_SETTINGS_DOC).set(settings, { merge: true });
  return publicBoxNowSettings(settings);
}

function boxNowEnvConfig(settings, env) {
  const environment = settings.localEnvironmentForced === true
    ? "stage"
    : sanitizeBoxNowEnvironment(env || settings.activeEnvironment);
  const config = settings[environment] || {};
  const info = BOXNOW_ENVIRONMENTS[environment];
  return { environment, ...info, ...config };
}

function parseBoxNowResponseBody(text, contentType = "") {
  if (contentType.includes("application/json")) {
    try {
      return text ? JSON.parse(text) : null;
    } catch {
      return { raw: text };
    }
  }
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return { raw: text };
  }
}

async function boxNowApiRequest(config, path, options = {}) {
  const baseUrl = options.locationApi ? config.locationBaseUrl : config.apiBaseUrl;
  const base = String(baseUrl || "").replace(/\/+$/, "");
  const url = path.startsWith("http") ? path : `${base}${path.startsWith("/") ? "" : "/"}${path}`;
  const headers = { ...(options.headers || {}) };
  if (options.token) headers.authorization = `Bearer ${options.token}`;
  const resp = await fetch(url, {
    method: options.method || "GET",
    headers,
    body: options.body,
  });
  const contentType = resp.headers.get("content-type") || "";
  if (options.raw) {
    const buffer = Buffer.from(await resp.arrayBuffer());
    return { ok: resp.ok, status: resp.status, contentType, buffer };
  }
  const text = await resp.text();
  return {
    ok: resp.ok,
    status: resp.status,
    contentType,
    data: parseBoxNowResponseBody(text, contentType),
  };
}

function boxNowDeliveryErrorMessage(response) {
  const code = String(response?.data?.code || "").trim();
  if (code === "P405" || code === "C404") {
    return "BOX NOW delivery request failed (400/P405): Invalid phone number. BOX NOW requires the sender and recipient phone numbers in full international format, for example +30 69 1234 5678.";
  }
  if (code === "P411") {
    return "BOX NOW delivery request failed (400/P411): This BOX NOW account is not eligible for Cash-on-delivery. Select Prepaid as the BOX NOW shipping type, or ask BOX NOW to enable COD for these API credentials.";
  }
  return `BOX NOW delivery request failed (${response.status}): ${JSON.stringify(response.data || {})}`;
}

async function getBoxNowAccessToken(config) {
  if (!config.clientId || !config.clientSecret) {
    throw new Error(`BOX NOW ${config.environment} client ID/secret are not configured`);
  }
  const authBodies = [
    {
      label: "client_credentials_with_grant_type",
      grant_type: "client_credentials",
      client_id: config.clientId,
      client_secret: config.clientSecret,
    },
  ];
  const failures = [];

  for (const body of authBodies) {
    const { label, ...requestBody } = body;
    const response = await boxNowApiRequest(config, "/api/v1/auth-sessions", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify(requestBody),
    });
    if (!response.ok) {
      failures.push({ label, status: response.status, data: response.data || {} });
      continue;
    }
    const token =
      response.data?.access_token ||
      response.data?.accessToken ||
      response.data?.token ||
      response.data?.data?.access_token ||
      response.data?.data?.accessToken ||
      response.data?.data?.token;
    if (token) {
      return {
        token,
        tokenType: response.data?.token_type || response.data?.tokenType || "Bearer",
        expiresIn: Number(response.data?.expires_in || response.data?.expiresIn || 0),
      };
    }
    failures.push({
      label,
      status: response.status,
      data: { error: "Auth response did not include an access token", response: response.data },
    });
  }

  throw new Error(
    `BOX NOW auth failed for ${config.environment} at ${config.apiBaseUrl} ` +
    `${JSON.stringify(failures)}`
  );
}

function compactBoxNowResult(result) {
  if (!result) return result;
  const compact = {
    ok: result.ok,
    status: result.status,
    contentType: result.contentType || "",
  };
  if (result.data != null) compact.data = result.data;
  if (result.layout) compact.layout = result.layout;
  if (result.buffer) {
    compact.size = result.buffer.length;
    compact.base64 = result.buffer.toString("base64");
  }
  return compact;
}

function boxNowTrackingUrl(parcelId = "") {
  const id = String(parcelId || "").trim();
  return id ? `https://track.boxnow.gr/en?track=${encodeURIComponent(id)}` : "";
}

function boxNowTrackingEntries(parcelIds = []) {
  return [...new Set((Array.isArray(parcelIds) ? parcelIds : [])
    .map(value => String(value || "").trim()).filter(Boolean))]
    .map(parcelId => ({ parcelId, trackingUrl: boxNowTrackingUrl(parcelId) }));
}

function normalizeBoxNowPhone(value = "") {
  const raw = String(value || "").trim();
  if (!raw) return "";
  let compact = raw.replace(/[()\s.-]+/g, "");
  if (compact.startsWith("00")) compact = `+${compact.slice(2)}`;
  compact = compact.replace(/(?!^\+)[^\d]/g, "");
  if (compact.startsWith("+")) return `+${compact.slice(1).replace(/\D/g, "")}`;
  const digits = compact.replace(/\D/g, "");
  if (/^30\d{10}$/.test(digits)) return `+${digits}`;
  if (/^\d{10}$/.test(digits)) return `+30${digits}`;
  return digits ? `+${digits}` : raw;
}

function boxNowParcelItemsForOrder(order, productsMap = PRODUCTS_MAP, compartmentSizeOverride = null) {
  const cartItems = (Array.isArray(order.items) ? order.items : []).map(item => ({
    id: item.id,
    qty: Math.max(1, Number(item.quantity || item.qty || 1)),
  }));
  const parcel = calculateBoxNowParcel(cartItems, productsMap);
  const parcelSizes = Array.isArray(parcel.parcels) && parcel.parcels.length ? parcel.parcels : [parcel];
  const requestedCompartmentSize = Number(compartmentSizeOverride);
  const hasCompartmentOverride = [2, 3].includes(requestedCompartmentSize);
  const subtotal = Math.max(0, Number(order.amountSubtotal || orderItemsSubtotal(order)));
  const valuePerParcel = parcelSizes.length ? subtotal / parcelSizes.length / 100 : 0;
  const totalWeightGrams = Number(parcel.weightGrams || order.boxnowFee?.weightGrams || 0);
  const parcelWeights = boxNowParcelWeightsGrams(totalWeightGrams, parcelSizes.length);
  return parcelSizes.map((size, index) => {
    const calculatedCompartmentSize = Number(size.code || parcel.code || 2);
    const compartmentSize = hasCompartmentOverride ? requestedCompartmentSize : calculatedCompartmentSize;
    return {
      id: `${publicOrderId(order)}-${index + 1}`,
      name: `${publicOrderId(order)} parcel ${index + 1}`,
      value: valuePerParcel.toFixed(2),
      weight: parcelWeights[index] || 1,
      // GRUBZ does not use Small compartments, even if stale data calculates size 1.
      compartmentSize: compartmentSize === 3 ? 3 : 2,
    };
  });
}

function boxNowDestinationEmailFromOrder(order = {}) {
  return normalizedEmail(
    order.shipping?.email ||
    order.customer?.email ||
    order.customerEmail ||
    order.email ||
    order.receiptEmail ||
    ""
  );
}

async function resolveBoxNowDestinationEmail(order = {}) {
  const orderEmail = boxNowDestinationEmailFromOrder(order);
  if (orderEmail) return orderEmail;

  const uid = String(order.uid || order.customer?.uid || "").trim();
  if (uid && uid !== "guest" && !uid.includes("/")) {
    const userSnap = await db.collection("users").doc(uid).get();
    if (userSnap.exists) {
      const user = userSnap.data() || {};
      const userEmail = normalizedEmail(user.email || user.emailLower || "");
      if (userEmail) return userEmail;
    }
  }

  return GRUBZ_INFO_EMAIL;
}

function buildBoxNowDeliveryRequest(order, config, productsMap = PRODUCTS_MAP, options = {}) {
  const orderNumber = publicOrderId(order);
  const shipping = order.shipping || {};
  const boxNow = shipping.boxNow || {};
  if (!orderNumber) throw new Error("Order is missing an order number");
  if (!boxNow.id) throw new Error("Order is missing a BOX NOW locker ID");
  if (!config.originLocationId) throw new Error(`Set the ${config.environment} BOX NOW origin location ID first`);
  if (!config.originContactNumber) throw new Error(`Set the ${config.environment} BOX NOW origin contact phone first`);

  const customer = order.customer || {};
  const originPhone = normalizeBoxNowPhone(config.originContactNumber);
  const destinationPhone = normalizeBoxNowPhone(shipping.phone || customer.phone || "");
  const destinationEmail = normalizedEmail(options.destinationEmail || boxNowDestinationEmailFromOrder(order) || GRUBZ_INFO_EMAIL);
  if (!destinationPhone) throw new Error("Order is missing the recipient phone number");

  const requestedPaymentMode = String(options.paymentMode || "").trim().toLowerCase();
  const isCod = requestedPaymentMode
    ? requestedPaymentMode === "cod"
    : order.paymentMethod === "cash_on_delivery" || shipping.cashOnDelivery === true;
  const totalCents = Math.max(0, Number(order.amountDue || order.amountTotal || 0));
  const amountToBeCollectedCents = isCod
    ? Math.max(0, Number.isFinite(Number(options.amountToBeCollectedCents))
      ? Number(options.amountToBeCollectedCents)
      : totalCents)
    : 0;
  const destinationLocationId = config.environment === "stage"
    ? BOXNOW_STAGE_TEST_DESTINATION_LOCATION_ID
    : String(boxNow.id);
  const stageDestinationOverride = config.environment === "stage"
    ? { requestedLocationId: String(boxNow.id), stageTestLocationId: destinationLocationId }
    : null;
  return {
    orderNumber,
    invoiceValue: (Math.max(0, Number(order.amountSubtotal || 0)) / 100).toFixed(2),
    paymentMode: isCod ? "cod" : "prepaid",
    amountToBeCollected: isCod ? (amountToBeCollectedCents / 100).toFixed(2) : "0.00",
    origin: {
      contactNumber: originPhone,
      contactEmail: config.originContactEmail || GRUBZ_INFO_EMAIL,
      contactName: config.originContactName || "GRUBZ",
      locationId: String(config.originLocationId),
    },
    destination: {
      contactNumber: destinationPhone,
      contactEmail: destinationEmail,
      contactName: customer.name || shipping.name || "GRUBZ Customer",
      locationId: destinationLocationId,
      ...(stageDestinationOverride ? { stageDestinationOverride } : {}),
    },
    items: boxNowParcelItemsForOrder(order, productsMap, options.compartmentSize),
  };
}

async function createBoxNowDeliveryForOrder(orderId, options = {}, adminUser = {}) {
  const orderRef = db.collection("orders").doc(orderId);
  const orderSnap = await orderRef.get();
  if (!orderSnap.exists) throw new Error("Order not found");
  const order = { id: orderSnap.id, ...orderSnap.data() };
  if (order.boxNowShipment?.deliveryRequestId && !options.force) {
    throw new Error("This order already has a BOX NOW delivery request");
  }

  const settings = await getEffectiveBoxNowSettings(options.req || null, {
    includeSecrets: true,
    forceLocalEnvironment: false,
  });
  const orderEnvironment = order.boxnowFee?.environment || order.boxNowFee?.environment || "";
  const config = boxNowEnvConfig(settings, options.environment || orderEnvironment || settings.activeEnvironment);
  const productsMap = await getProductsMap({ includeInactive: true });
  const destinationEmail = await resolveBoxNowDestinationEmail(order);
  const payload = buildBoxNowDeliveryRequest(order, config, productsMap, {
    paymentMode: options.paymentMode || "",
    compartmentSize: options.compartmentSize,
    amountToBeCollectedCents: options.amountToBeCollectedCents,
    destinationEmail,
  });
  const { token } = await getBoxNowAccessToken(config);
  const response = await boxNowApiRequest(config, "/api/v1/delivery-requests", {
    method: "POST",
    token,
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    console.error("BOX NOW delivery request rejected", {
      orderId,
      environment: config.environment,
      status: response.status,
      response: response.data || {},
      request: payload,
    });
    const err = new Error(boxNowDeliveryErrorMessage(response));
    err.details = { status: response.status, response: response.data || {}, request: payload };
    throw err;
  }

  const parcels = Array.isArray(response.data?.parcels) ? response.data.parcels : [];
  const parcelIds = parcels.map(parcel => String(parcel.id || parcel.parcelId || "")).filter(Boolean);
  const deliveryRequestId = String(response.data?.id || response.data?.deliveryRequestId || publicOrderId(order));
  const deliveryRequestIds = [
    response.data?.id,
    response.data?.deliveryRequestId,
    response.data?.deliveryRequest?.id,
    response.data?.data?.id,
    response.data?.data?.deliveryRequestId,
    publicOrderId(order),
  ].map(value => String(value || "").trim()).filter(Boolean);
  const firstParcelId = parcelIds[0] || "";
  const trackingUrl = boxNowTrackingUrl(firstParcelId);
  const tracking = boxNowTrackingEntries(parcelIds);
  const update = {
    boxNowShipment: {
      environment: config.environment,
      deliveryRequestId,
      deliveryRequestIds,
      parcelIds,
      tracking,
      status: "new",
      paymentMode: payload.paymentMode,
      amountToBeCollected: payload.amountToBeCollected,
      request: payload,
      response: response.data || {},
      createdAt: now(),
      createdBy: adminUser.uid || "",
    },
    shipping: {
      ...(order.shipping || {}),
      trackingNumber: firstParcelId || order.shipping?.trackingNumber || "",
      trackingUrl: trackingUrl || order.shipping?.trackingUrl || "",
      trackingNumbers: tracking.map(item => item.parcelId),
      trackingUrls: tracking.map(item => item.trackingUrl),
    },
    updatedAt: now(),
    updatedBy: adminUser.uid || "",
  };
  await orderRef.set(update, { merge: true });
  return { orderId, environment: config.environment, request: payload, response: response.data, parcelIds, deliveryRequestId };
}

function normalizeCartItems(items, productsMap = PRODUCTS_MAP) {
  return (Array.isArray(items) ? items : []).map(({ id, qty }) => {
    const p = productsMap[id];
    if (!p) throw new Error(`Unknown product id: ${id}`);
    return { id, qty: Math.max(1, Math.round(Number(qty || 0))), product: p };
  });
}

function cartWeightGrams(items, productsMap = PRODUCTS_MAP) {
  return normalizeCartItems(items, productsMap).reduce((sum, item) => {
    return sum + (Number(item.product.weightGrams || 0) * item.qty);
  }, 0);
}

function flattenedBagCapacityKg(parcel = {}) {
  const configuredCapacity = Number(parcel.capacityKg);
  if (Number.isFinite(configuredCapacity) && configuredCapacity > 0) return configuredCapacity;
  const fitsOneKgBag =
    Number(parcel.heightCm || 0) >= BOXNOW_MIN_FLATTENED_BAG_COMPARTMENT_HEIGHT_CM &&
    Number(parcel.widthCm || 0) >= ONE_KG_FLEXIBLE_BAG_PARCEL.widthCm &&
    Number(parcel.lengthCm || 0) >= ONE_KG_FLEXIBLE_BAG_PARCEL.lengthCm;
  return fitsOneKgBag ? BOXNOW_FLATTENED_BAGS_PER_COMPARTMENT : 0;
}

function flattenedBagRequiredHeightCm(weightGrams = 0) {
  const kgUnits = Math.ceil(Math.max(0, Number(weightGrams || 0)) / 1000);
  const compartments = Math.ceil(kgUnits / BOXNOW_FLATTENED_BAGS_PER_COMPARTMENT);
  return compartments * BOXNOW_MIN_FLATTENED_BAG_COMPARTMENT_HEIGHT_CM;
}

function boxNowParcelSizesWithPrices(shippingSettings = {}) {
  const prices = shippingSettings.boxnowParcelPrices && typeof shippingSettings.boxnowParcelPrices === "object"
    ? shippingSettings.boxnowParcelPrices
    : {};
  return BOXNOW_PARCEL_SIZES.map(parcel => {
    const customAmount = prices[parcel.code] ?? prices[String(parcel.label || "").toLowerCase()];
    const amount = Math.max(0, Math.round(Number(customAmount ?? parcel.amount)));
    return { ...parcel, amount: Number.isFinite(amount) ? amount : parcel.amount };
  });
}

function cheapestParcelCombinationForWeight(weightGrams = 0, parcelSizes = BOXNOW_PARCEL_SIZES) {
  const kgUnits = Math.max(1, Math.ceil(Math.max(0, Number(weightGrams || 0)) / 1000));
  const maxParcels = kgUnits;
  let best = null;

  for (let small = 0; small <= maxParcels; small += 1) {
    for (let medium = 0; medium <= maxParcels; medium += 1) {
      for (let large = 0; large <= maxParcels; large += 1) {
        const parcels = [
          ...Array.from({ length: small }, () => parcelSizes[0]),
          ...Array.from({ length: medium }, () => parcelSizes[1]),
          ...Array.from({ length: large }, () => parcelSizes[2]),
        ];
        if (!parcels.length) continue;
        const capacityKg = parcels.reduce((sum, parcel) => sum + flattenedBagCapacityKg(parcel), 0);
        if (capacityKg < kgUnits) continue;
        const amount = parcels.reduce((sum, parcel) => sum + parcel.amount, 0);
        const count = parcels.length;
        const capacityHeightCm = parcels.reduce((sum, parcel) => sum + parcel.heightCm, 0);
        if (
          best &&
          (count > best.count ||
            (count === best.count && amount > best.amount) ||
            (count === best.count && amount === best.amount && capacityKg >= best.capacityKg))
        ) {
          continue;
        }
        best = { parcels, amount, count, capacityKg, capacityHeightCm };
      }
    }
  }

  return best?.parcels || [parcelSizes[parcelSizes.length - 1]];
}

function expandParcelItems(items, productsMap = PRODUCTS_MAP) {
  return normalizeCartItems(items, productsMap).flatMap(({ id, qty, product }) => {
    const dimensions = productParcelDimensions(product, id);
    return Array.from({ length: qty }, () => ({
      id,
      heightCm: dimensions.heightCm,
      widthCm: dimensions.widthCm,
      lengthCm: dimensions.lengthCm,
    }));
  });
}

function packingOrientationsForParcel(item, parcel) {
  const dimensions = [
    Number(item.heightCm || 0),
    Number(item.widthCm || 0),
    Number(item.lengthCm || 0),
  ].filter(Boolean);
  const orientations = [];
  const seen = new Set();
  for (let verticalIndex = 0; verticalIndex < dimensions.length; verticalIndex += 1) {
    const verticalCm = dimensions[verticalIndex];
    const base = dimensions.filter((_, index) => index !== verticalIndex);
    const variants = [
      { widthCm: base[0], lengthCm: base[1] },
      { widthCm: base[1], lengthCm: base[0] },
    ];
    for (const variant of variants) {
      const key = `${verticalCm}:${variant.widthCm}:${variant.lengthCm}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (
        verticalCm <= Number(parcel.heightCm || 0) &&
        variant.widthCm <= Number(parcel.widthCm || 0) &&
        variant.lengthCm <= Number(parcel.lengthCm || 0)
      ) {
        orientations.push({ verticalCm, widthCm: variant.widthCm, lengthCm: variant.lengthCm });
      }
    }
  }
  return orientations.sort((a, b) => a.verticalCm - b.verticalCm);
}

function packageFitsParcel(item, parcel) {
  return packingOrientationsForParcel(item, parcel).length > 0;
}

function rectsFitInBase(rects, widthCm, lengthCm) {
  if (!rects.length) return true;
  const ordered = [...rects].sort((a, b) => (b.widthCm * b.lengthCm) - (a.widthCm * a.lengthCm));
  function place(index, spaces) {
    if (index >= ordered.length) return true;
    const rect = ordered[index];
    const variants = [
      { widthCm: rect.widthCm, lengthCm: rect.lengthCm },
      { widthCm: rect.lengthCm, lengthCm: rect.widthCm },
    ];
    for (let spaceIndex = 0; spaceIndex < spaces.length; spaceIndex += 1) {
      const space = spaces[spaceIndex];
      for (const variant of variants) {
        if (variant.widthCm > space.widthCm || variant.lengthCm > space.lengthCm) continue;
        const nextSpaces = [
          ...spaces.slice(0, spaceIndex),
          ...spaces.slice(spaceIndex + 1),
          {
            x: space.x + variant.widthCm,
            y: space.y,
            widthCm: space.widthCm - variant.widthCm,
            lengthCm: variant.lengthCm,
          },
          {
            x: space.x,
            y: space.y + variant.lengthCm,
            widthCm: space.widthCm,
            lengthCm: space.lengthCm - variant.lengthCm,
          },
        ].filter(spaceItem => spaceItem.widthCm > 0 && spaceItem.lengthCm > 0);
        if (place(index + 1, nextSpaces)) return true;
      }
    }
    return false;
  }
  return place(0, [{ x: 0, y: 0, widthCm, lengthCm }]);
}

function itemsFitSingleLayerInParcel(items, parcel) {
  const orientedItems = [];
  function choose(index) {
    if (index >= items.length) {
      return rectsFitInBase(orientedItems, Number(parcel.widthCm || 0), Number(parcel.lengthCm || 0));
    }
    for (const orientation of packingOrientationsForParcel(items[index], parcel)) {
      orientedItems.push({ widthCm: orientation.widthCm, lengthCm: orientation.lengthCm });
      if (choose(index + 1)) return true;
      orientedItems.pop();
    }
    return false;
  }
  return choose(0);
}

function itemsFitStackedInParcel(items, parcel) {
  const chosen = [];
  function choose(index) {
    if (index >= items.length) {
      const totalHeight = chosen.reduce((sum, item) => sum + item.verticalCm, 0);
      const maxWidth = chosen.reduce((max, item) => Math.max(max, item.widthCm), 0);
      const maxLength = chosen.reduce((max, item) => Math.max(max, item.lengthCm), 0);
      return totalHeight <= Number(parcel.heightCm || 0) &&
        ((maxWidth <= Number(parcel.widthCm || 0) && maxLength <= Number(parcel.lengthCm || 0)) ||
          (maxLength <= Number(parcel.widthCm || 0) && maxWidth <= Number(parcel.lengthCm || 0)));
    }
    for (const orientation of packingOrientationsForParcel(items[index], parcel)) {
      chosen.push(orientation);
      if (choose(index + 1)) return true;
      chosen.pop();
    }
    return false;
  }
  return choose(0);
}

function itemsFitInParcel(items, parcel) {
  return itemsFitSingleLayerInParcel(items, parcel) || itemsFitStackedInParcel(items, parcel);
}

function canPackItemsInParcels(items, parcels) {
  const available = parcels.map(parcel => ({ ...parcel, items: [] }));
  const orderedItems = [...items].sort((a, b) => {
    const aVolume = Number(a.heightCm || 0) * Number(a.widthCm || 0) * Number(a.lengthCm || 0);
    const bVolume = Number(b.heightCm || 0) * Number(b.widthCm || 0) * Number(b.lengthCm || 0);
    return bVolume - aVolume;
  });
  if (orderedItems.some(item => !available.some(parcel => packageFitsParcel(item, parcel)))) {
    return false;
  }
  function place(index) {
    if (index >= orderedItems.length) return true;
    const item = orderedItems[index];
    const seen = new Set();
    for (let i = 0; i < available.length; i += 1) {
      const parcel = available[i];
      const key = `${parcel.code}:${parcel.items.length}:${parcel.items.map(placed => placed.id || "").join("|")}`;
      if (seen.has(key)) continue;
      seen.add(key);
      parcel.items.push(item);
      if (itemsFitInParcel(parcel.items, parcel) && place(index + 1)) return true;
      parcel.items.pop();
    }
    return false;
  }
  return place(0);
}

function parcelCombinationLabel(parcels) {
  const counts = parcels.reduce((acc, parcel) => {
    acc[parcel.label] = (acc[parcel.label] || 0) + 1;
    return acc;
  }, {});
  return ["Small", "Medium", "Large"]
    .filter(label => counts[label])
    .map(label => counts[label] > 1 ? `${counts[label]}x ${label}` : label)
    .join(" + ");
}

function cheapestParcelCombination(items) {
  if (!items.length) return [];
  const maxParcels = Math.max(1, items.length);
  let best = null;

  for (let small = 0; small <= maxParcels; small += 1) {
    for (let medium = 0; medium <= maxParcels; medium += 1) {
      for (let large = 0; large <= maxParcels; large += 1) {
        const parcels = [
          ...Array.from({ length: small }, () => BOXNOW_PARCEL_SIZES[0]),
          ...Array.from({ length: medium }, () => BOXNOW_PARCEL_SIZES[1]),
          ...Array.from({ length: large }, () => BOXNOW_PARCEL_SIZES[2]),
        ];
        if (!parcels.length) continue;
        const capacity = parcels.reduce((sum, parcel) => sum + parcel.heightCm, 0);
        const amount = parcels.reduce((sum, parcel) => sum + parcel.amount, 0);
        const count = parcels.length;
        if (
          best &&
          (count > best.count ||
            (count === best.count && amount > best.amount) ||
            (count === best.count && amount === best.amount && capacity >= best.capacity))
        ) {
          continue;
        }
        if (!canPackItemsInParcels(items, parcels)) continue;
        best = { parcels, amount, count, capacity };
      }
    }
  }

  return best?.parcels || [BOXNOW_PARCEL_SIZES[BOXNOW_PARCEL_SIZES.length - 1]];
}

function calculateBoxNowParcel(items, productsMap = PRODUCTS_MAP, parcelSizes = BOXNOW_PARCEL_SIZES) {
  const weightGrams = cartWeightGrams(items, productsMap);
  const kgUnits = Math.max(1, Math.ceil(Math.max(0, weightGrams) / 1000));
  const mediumParcel = parcelSizes.find(parcel => String(parcel.code) === "2") || parcelSizes[1];
  const mediumParcelCount = Math.max(1, Math.ceil(kgUnits / BOXNOW_MEDIUM_CAPACITY_KG));
  const parcels = Array.from(
    { length: mediumParcelCount },
    () => ({ ...mediumParcel, capacityKg: BOXNOW_MEDIUM_CAPACITY_KG })
  );
  const largestParcel = parcels.reduce((largest, parcel) => {
    return parcel.heightCm > largest.heightCm ? parcel : largest;
  }, parcels[0] || parcelSizes[parcelSizes.length - 1]);
  const amount = parcels.reduce((sum, parcel) => sum + parcel.amount, 0);
  const capacityHeightCm = parcels.reduce((sum, parcel) => sum + parcel.heightCm, 0);
  const capacityKg = parcels.reduce((sum, parcel) => sum + flattenedBagCapacityKg(parcel), 0);

  return {
    code: largestParcel.code,
    label: parcelCombinationLabel(parcels) || largestParcel.label,
    amount,
    weightGrams,
    kgUnits,
    capacityKg,
    heightCm: largestParcel.heightCm,
    widthCm: largestParcel.widthCm,
    lengthCm: largestParcel.lengthCm,
    count: parcels.length,
    capacityHeightCm,
    parcels: parcels.map(parcel => ({
      code: parcel.code,
      label: parcel.label,
      amount: parcel.amount,
      heightCm: parcel.heightCm,
      widthCm: parcel.widthCm,
      lengthCm: parcel.lengthCm,
    })),
    requiredHeightCm: Math.ceil((
      parcels.length * BOXNOW_MIN_FLATTENED_BAG_COMPARTMENT_HEIGHT_CM
    ) * 10) / 10,
    maxItemWidthCm: ONE_KG_FLEXIBLE_BAG_PARCEL.widthCm,
    maxItemLengthCm: ONE_KG_FLEXIBLE_BAG_PARCEL.lengthCm,
    oversized: capacityKg < kgUnits,
  };
}

function parseFeeCents(value) {
  if (value == null) return null;
  if (typeof value === "number" && Number.isFinite(value)) return Math.max(0, Math.round(value * 100));
  if (typeof value === "string") {
    const n = Number(value.replace(",", "."));
    return Number.isFinite(n) ? Math.max(0, Math.round(n * 100)) : null;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const parsed = parseFeeCents(item);
      if (parsed != null) return parsed;
    }
    return null;
  }
  if (typeof value === "object") {
    const directKeys = [
      "fee",
      "price",
      "amount",
      "cost",
      "total",
      "deliveryFee",
      "shippingFee",
      "grossAmount",
      "totalAmount",
    ];
    for (const key of directKeys) {
      const parsed = parseFeeCents(value[key]);
      if (parsed != null) return parsed;
    }
    for (const key of ["data", "result", "rate", "rates", "pricing", "prices"]) {
      const parsed = parseFeeCents(value[key]);
      if (parsed != null) return parsed;
    }
  }
  return null;
}

async function boxNowRequest(path, options = {}) {
  const base = normalizeBoxNowBase();
  const url = path.startsWith("http") ? path : `${base}${path.startsWith("/") ? "" : "/"}${path}`;
  const resp = await fetch(url, options);
  const text = await resp.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }
  return { ok: resp.ok, status: resp.status, data };
}

async function getBoxNowToken() {
  const clientId = secretValue(BOXNOW_CLIENT_ID);
  const clientSecret = secretValue(BOXNOW_CLIENT_SECRET);
  if (!clientId || !clientSecret) return null;

  const bodies = [
    { client_id: clientId, client_secret: clientSecret },
    { clientId, clientSecret },
    { grant_type: "client_credentials", client_id: clientId, client_secret: clientSecret },
  ];
  const paths = ["/api/v1/auth-sessions", "/api/v1/oauth/token", "/oauth/token"];

  for (const path of paths) {
    for (const body of bodies) {
      const r = await boxNowRequest(path, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!r.ok) continue;
      const token =
        r.data?.access_token ||
        r.data?.accessToken ||
        r.data?.token ||
        r.data?.jwt ||
        r.data?.data?.access_token ||
        r.data?.data?.accessToken ||
        r.data?.data?.token;
      if (token) return token;
    }
  }

  return null;
}

async function calculateBoxNowFee(items, shipping, productsMap = PRODUCTS_MAP, boxNowConfig = null) {
  const weightGrams = cartWeightGrams(items, productsMap);
  const environment = boxNowConfig?.environment || "";
  const apiBaseUrl = boxNowConfig?.apiBaseUrl || "";
  const shippingSettings = await getShippingSettings();
  const parcelSizes = boxNowParcelSizesWithPrices(shippingSettings);
  const parcel = calculateBoxNowParcel(items, productsMap, parcelSizes);
  const baseAmount = boxNowBaseFeeCents(parcel.amount, parcel.count, shippingSettings);
  const discountCents = shippingSettings.boxnowFeeDiscountEnabled
    ? Math.min(baseAmount, shippingSettings.boxnowFeeDiscountCents)
    : 0;
  const island = boxNowLockerIsIsland(shipping, shippingSettings);
  const billedParcels = Array.isArray(parcel.parcels) && parcel.parcels.length ? parcel.parcels : [parcel];
  const islandSurchargeCents = island && shippingSettings.boxnowIslandSurchargeEnabled
    ? billedParcels.reduce((sum, billedParcel) => sum + Math.max(0, Math.round(Number(shippingSettings.boxnowIslandSurchargePrices?.[billedParcel.code] || 0))), 0)
    : 0;
  const codSurchargeCents = shipping?.cashOnDelivery === true && shippingSettings.boxnowCodSurchargeEnabled
    ? Math.max(0, Math.round(Number(shippingSettings.boxnowCodSurchargeCents || 0)))
    : 0;

  return {
    amount: Math.max(0, baseAmount - discountCents + islandSurchargeCents + codSurchargeCents),
    baseAmount,
    discountCents,
    island,
    islandSurchargeCents,
    codSurchargeCents,
    currency: "eur",
    source: shippingSettings.boxnowFeeOverrideEnabled ? "admin-override" : "admin-parcel-prices",
    discountSource: discountCents > 0 ? "admin-discount" : "",
    weightGrams,
    parcel,
    environment,
    apiBaseUrl,
  };
}

function sanitizeShippingSettings(input = {}) {
  const overrideEnabled = input.boxnowFeeOverrideEnabled === true;
  const rawCents = input.boxnowFeeOverrideCents ?? input.boxnowFeeOverrideAmountCents ?? null;
  const amount = rawCents === "" || rawCents == null ? 0 : Math.round(Number(rawCents));
  if (!Number.isFinite(amount) || amount < 0) throw new Error("Invalid BOX NOW override amount");
  const discountEnabled = input.boxnowFeeDiscountEnabled === true;
  const rawDiscountCents = input.boxnowFeeDiscountCents ?? input.boxnowFeeDiscountAmountCents ?? null;
  const discountAmount = rawDiscountCents === "" || rawDiscountCents == null ? 0 : Math.round(Number(rawDiscountCents));
  if (!Number.isFinite(discountAmount) || discountAmount < 0) throw new Error("Invalid BOX NOW discount amount");
  const inputPrices = input.boxnowParcelPrices && typeof input.boxnowParcelPrices === "object" ? input.boxnowParcelPrices : {};
  const boxnowParcelPrices = {};
  for (const parcel of BOXNOW_PARCEL_SIZES) {
    const raw = inputPrices[parcel.code] ?? inputPrices[String(parcel.label || "").toLowerCase()] ?? parcel.amount;
    const cents = Math.max(0, Math.round(Number(raw)));
    if (!Number.isFinite(cents)) throw new Error(`Invalid BOX NOW ${parcel.label} price`);
    boxnowParcelPrices[parcel.code] = cents;
  }
  const inputIslandPrices = input.boxnowIslandSurchargePrices && typeof input.boxnowIslandSurchargePrices === "object" ? input.boxnowIslandSurchargePrices : {};
  const boxnowIslandSurchargePrices = {};
  for (const parcel of BOXNOW_PARCEL_SIZES) {
    const cents = Math.max(0, Math.round(Number(inputIslandPrices[parcel.code] ?? (parcel.code === "3" ? 198 : 124))));
    if (!Number.isFinite(cents)) throw new Error(`Invalid BOX NOW ${parcel.label} island surcharge`);
    boxnowIslandSurchargePrices[parcel.code] = cents;
  }
  const codSurchargeCents = Math.max(0, Math.round(Number(input.boxnowCodSurchargeCents ?? 124)));
  if (!Number.isFinite(codSurchargeCents)) throw new Error("Invalid BOX NOW COD surcharge");
  return {
    boxnowFeeOverrideEnabled: overrideEnabled,
    boxnowFeeOverrideCents: amount,
    boxnowFeeDiscountEnabled: discountEnabled,
    boxnowFeeDiscountCents: discountAmount,
    boxnowParcelPrices,
    boxnowIslandSurchargeEnabled: input.boxnowIslandSurchargeEnabled !== false,
    boxnowIslandSurchargePrices,
    boxnowIslandPostalPrefixes: Array.isArray(input.boxnowIslandPostalPrefixes)
      ? input.boxnowIslandPostalPrefixes.map(value => String(value).replace(/\D/g, "")).filter(Boolean)
      : DEFAULT_BOXNOW_ISLAND_POSTAL_PREFIXES,
    boxnowCodSurchargeEnabled: input.boxnowCodSurchargeEnabled !== false,
    boxnowCodSurchargeCents: codSurchargeCents,
    updatedAt: now(),
  };
}

async function getShippingSettings() {
  const snap = await db.doc(SHIPPING_SETTINGS_DOC).get();
  if (!snap.exists) {
    return {
      boxnowFeeOverrideEnabled: false,
      boxnowFeeOverrideCents: 0,
      boxnowFeeDiscountEnabled: false,
      boxnowFeeDiscountCents: 0,
      boxnowParcelPrices: Object.fromEntries(BOXNOW_PARCEL_SIZES.map(parcel => [parcel.code, parcel.amount])),
      boxnowIslandSurchargeEnabled: true,
      boxnowIslandSurchargePrices: { "1": 124, "2": 124, "3": 198 },
      boxnowIslandPostalPrefixes: DEFAULT_BOXNOW_ISLAND_POSTAL_PREFIXES,
      boxnowCodSurchargeEnabled: true,
      boxnowCodSurchargeCents: 124,
    };
  }
  const data = snap.data() || {};
  const savedPrices = data.boxnowParcelPrices && typeof data.boxnowParcelPrices === "object" ? data.boxnowParcelPrices : {};
  return {
    boxnowFeeOverrideEnabled: data.boxnowFeeOverrideEnabled === true,
    boxnowFeeOverrideCents: Math.max(0, Math.round(Number(data.boxnowFeeOverrideCents || 0))),
    boxnowFeeDiscountEnabled: data.boxnowFeeDiscountEnabled === true,
    boxnowFeeDiscountCents: Math.max(0, Math.round(Number(data.boxnowFeeDiscountCents || 0))),
    boxnowParcelPrices: Object.fromEntries(BOXNOW_PARCEL_SIZES.map(parcel => {
      const amount = Math.max(0, Math.round(Number(savedPrices[parcel.code] ?? savedPrices[String(parcel.label || "").toLowerCase()] ?? parcel.amount)));
      return [parcel.code, Number.isFinite(amount) ? amount : parcel.amount];
    })),
    boxnowIslandSurchargeEnabled: data.boxnowIslandSurchargeEnabled !== false,
    boxnowIslandSurchargePrices: Object.fromEntries(BOXNOW_PARCEL_SIZES.map(parcel => [parcel.code, Math.max(0, Math.round(Number(data.boxnowIslandSurchargePrices?.[parcel.code] ?? (parcel.code === "3" ? 198 : 124))))])),
    boxnowIslandPostalPrefixes: Array.isArray(data.boxnowIslandPostalPrefixes) ? data.boxnowIslandPostalPrefixes : DEFAULT_BOXNOW_ISLAND_POSTAL_PREFIXES,
    boxnowCodSurchargeEnabled: data.boxnowCodSurchargeEnabled !== false,
    boxnowCodSurchargeCents: Math.max(0, Math.round(Number(data.boxnowCodSurchargeCents ?? 124))),
  };
}

const DEFAULT_MARKETING_SETTINGS = {
  firstOrderOffer: {
    enabled: true,
    couponCode: "WELCOME10",
  },
};

function sanitizeMarketingSettings(input = {}, existing = {}) {
  const firstOrderInput = input.firstOrderOffer && typeof input.firstOrderOffer === "object" ? input.firstOrderOffer : {};
  const existingFirstOrder = existing.firstOrderOffer && typeof existing.firstOrderOffer === "object" ? existing.firstOrderOffer : {};
  const firstOrderOffer = {
    ...DEFAULT_MARKETING_SETTINGS.firstOrderOffer,
    ...existingFirstOrder,
    ...firstOrderInput,
  };
  return {
    firstOrderOffer: {
      enabled: firstOrderOffer.enabled !== false,
      couponCode: normalizeCouponCode(firstOrderOffer.couponCode || DEFAULT_MARKETING_SETTINGS.firstOrderOffer.couponCode).slice(0, 80),
    },
    updatedAt: now(),
  };
}

async function getMarketingSettings() {
  const snap = await db.doc(MARKETING_SETTINGS_DOC).get();
  const existing = snap.exists ? snap.data() : {};
  return sanitizeMarketingSettings(existing, DEFAULT_MARKETING_SETTINGS);
}

exports.getBoxNowFee = onRequest(
  {
    region: "europe-west1",
    invoker: "public",
    secrets: [
      BOXNOW_CLIENT_ID,
      BOXNOW_CLIENT_SECRET,
      BOXNOW_PARTNER_ID,
      SMTP_USER,
      SMTP_PASS,
      ORDER_NOTIFICATION_FROM,
    ],
    cors: ALLOWED_ORIGIN_LIST,
  },
  async (req, res) => {
    try {
      if (req.method === "OPTIONS") return res.status(204).end();
      if (req.method !== "POST") return jsonError(res, 405, "Use POST");

      const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
      const items = Array.isArray(body.items) ? body.items : [];
      const shipping = body.shipping && typeof body.shipping === "object" ? body.shipping : null;

      if (!items.length) return jsonError(res, 400, "No items");
      if (!shipping?.boxNow?.id) return jsonError(res, 400, "Missing BOX NOW locker");

      const productsMap = await getProductsMap();
      const boxNowSettings = await getEffectiveBoxNowSettings(req, { includeSecrets: true, forceLocalEnvironment: false });
      const boxNowConfig = boxNowEnvConfig(boxNowSettings, boxNowSettings.activeEnvironment);
      const fee = await calculateBoxNowFee(items, shipping, productsMap, boxNowConfig);
      return res.json({ ok: true, ...fee });
    } catch (e) {
      logger.error("getBoxNowFee failed", e);
      return jsonError(res, 400, e.message || "BOX NOW fee unavailable");
    }
  }
);

exports.getShippingSettings = onRequest(
  {
    region: "europe-west1",
    invoker: "public",
    cors: ALLOWED_ORIGIN_LIST,
  },
  async (req, res) => {
    try {
      if (req.method === "OPTIONS") return res.status(204).end();
      if (req.method !== "GET") return jsonError(res, 405, "Use GET");

      const shipping = await getShippingSettings();
      const marketing = await getMarketingSettings();
      return res.json({
        ok: true,
        shipping: {
          boxnowFeeOverrideEnabled: shipping.boxnowFeeOverrideEnabled === true,
          boxnowFeeOverrideCents: Math.max(0, Number(shipping.boxnowFeeOverrideCents || 0)),
          boxnowFeeDiscountEnabled: shipping.boxnowFeeDiscountEnabled === true,
          boxnowFeeDiscountCents: Math.max(0, Number(shipping.boxnowFeeDiscountCents || 0)),
          boxnowParcelPrices: shipping.boxnowParcelPrices || {},
          boxnowIslandSurchargeEnabled: shipping.boxnowIslandSurchargeEnabled !== false,
          boxnowIslandSurchargePrices: shipping.boxnowIslandSurchargePrices || {},
          boxnowIslandPostalPrefixes: Array.isArray(shipping.boxnowIslandPostalPrefixes) ? shipping.boxnowIslandPostalPrefixes : [],
          boxnowCodSurchargeEnabled: shipping.boxnowCodSurchargeEnabled !== false,
          boxnowCodSurchargeCents: Math.max(0, Number(shipping.boxnowCodSurchargeCents || 0)),
        },
        marketing: {
          firstOrderOffer: {
            enabled: marketing.firstOrderOffer?.enabled !== false,
            couponCode: marketing.firstOrderOffer?.couponCode || "",
          },
        },
      });
    } catch (e) {
      logger.error("getShippingSettings failed", e);
      return jsonError(res, 400, e.message || "Shipping settings unavailable");
    }
  }
);

// ===== Courier quote BOX NOW alternative =====
exports.courierQuoteBoxNowCheckout = onRequest(
  {
    region: 'europe-west1',
    invoker: 'public',
    secrets: [...STRIPE_SECRETS, BOXNOW_CLIENT_ID, BOXNOW_CLIENT_SECRET, BOXNOW_PARTNER_ID],
    cors: ALLOWED_ORIGIN_LIST,
  },
  async (req, res) => {
    try {
      if (req.method === 'OPTIONS') return res.status(204).end();
      if (!['GET', 'POST'].includes(req.method)) return res.status(405).json({ error: 'Use GET or POST' });
      const input = req.method === 'GET' ? req.query : (typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {}));
      const orderId = String(input.order || input.orderId || '').trim();
      const token = String(input.token || '').trim();
      if (!orderId || !token) return res.status(400).json({ error: 'This BOX NOW checkout link is incomplete.' });
      const snap = await db.collection('orders').doc(orderId).get();
      if (!snap.exists) return res.status(404).json({ error: 'This shipping quote was not found.' });
      const order = { id: snap.id, ...snap.data() };
      if (!order.shippingQuote?.boxNowAvailableInArea || !validCourierQuoteBoxNowToken(order, token)) {
        return res.status(403).json({ error: 'This BOX NOW checkout link is invalid or has been replaced.' });
      }
      if (String(order.paymentStatus || '').toLowerCase() === 'paid') {
        return res.status(409).json({ error: 'This order has already been paid.' });
      }
      if (req.method === 'GET') {
        const productsMap = await getProductsMap({ includeInactive: true });
        const items = (order.items || []).map(item => ({ id: item.id, qty: item.quantity || item.qty || 1 }));
        const fee = await calculateBoxNowFee(items, order.shipping || {}, productsMap);
        return res.json({
          ok: true,
          quote: {
            ...publicCourierQuoteBoxNowData(order),
            boxNow: { fee: Number(fee.amount || 0), parcelSize: String(fee.parcel?.code || '2') },
          },
        });
      }
      const url = await createCourierQuoteBoxNowCheckout(order, input.locker || {}, req);
      return res.json({ ok: true, url });
    } catch (err) {
      logger.error('courierQuoteBoxNowCheckout failed', err);
      return res.status(Number(err.status || 400)).json({ error: err.message || 'BOX NOW checkout failed.' });
    }
  }
);

// ===== Create Checkout Session =====
exports.createCheckoutSession = onRequest(
  {
    region: "europe-west1",
    invoker: "public",
    secrets: [
      ...STRIPE_SECRETS,
      BOXNOW_CLIENT_ID,
      BOXNOW_CLIENT_SECRET,
      BOXNOW_PARTNER_ID,
      SMTP_USER,
      SMTP_PASS,
      ORDER_NOTIFICATION_EMAIL,
      ORDER_NOTIFICATION_FROM,
      TELEGRAM_BOT_TOKEN,
      TELEGRAM_CHAT_ID,
      ...ACS_SECRETS,
    ],
    cors: ALLOWED_ORIGIN_LIST,
  },
  async (req, res) => {
    try {
      if (req.method === "OPTIONS") return res.status(204).end();
      if (req.method !== "POST") return res.status(405).json({ error: "Use POST" });

      const authUser = await authUserFromBearer(req);
      const uid = authUser?.uid || null; // may be null for card checkout (guest allowed)

      const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
      const items = Array.isArray(body.items) ? body.items : [];
      const couponCode = normalizeCouponCode(body.couponCode || body.code || "");
      const referralCode = normalizeReferralCode(body.referralCode || body.referral || "");
      const attribution = normalizeOrderAttribution(body.attribution && typeof body.attribution === "object" ? body.attribution : {});
      const language = String(body.language || "").trim().toLowerCase() === "el" ? "el" : "en";
      const shipping = body.shipping && typeof body.shipping === "object" ? body.shipping : null;
      const deliveryMethod = String(shipping?.deliveryMethod || "boxnow").trim();
      const boxNow = shipping && shipping.boxNow && typeof shipping.boxNow === "object" ? shipping.boxNow : null;
      const cashOnDelivery = shipping?.cashOnDelivery === true;

      if (!items.length) return res.status(400).json({ error: "No items" });
      const shippingError = validateShipping(shipping);
      if (shippingError) return res.status(400).json({ error: shippingError });
      if (!["boxnow", "acs", "acs_point"].includes(deliveryMethod)) {
        return res.status(400).json({ error: "Unsupported delivery method" });
      }
      if (uid) {
        await persistCustomerShipping(uid, shipping, { email: authUser?.email || "" });
      }
      const isAcsDelivery = deliveryMethod === "acs" || deliveryMethod === "acs_point";
      if (deliveryMethod === "acs_point" && !String(shipping?.acsPoint?.id || "").trim()) {
        return res.status(400).json({ error: "Choose an ACS Point" });
      }
      if (!isAcsDelivery && !String(boxNow?.id || "").trim()) {
        return res.status(400).json({ error: "Missing BOX NOW locker" });
      }
      const productsMap = await getProductsMap();
      const boxNowSettings = isAcsDelivery ? null : await getEffectiveBoxNowSettings(req, { includeSecrets: true, forceLocalEnvironment: false });
      const boxNowConfig = isAcsDelivery ? null : boxNowEnvConfig(boxNowSettings, boxNowSettings.activeEnvironment);

      if (cashOnDelivery) {
        if (!uid) return res.status(401).json({ error: "Sign in is required for cash on delivery" });
  const stripeConfig = await activeStripeConfig(req);
        const order = await createCashOnDeliveryOrder({
          uid,
          email: authUser?.email || "",
          items,
          shipping: { ...shipping, cashOnDelivery: true },
          couponCode,
          referralCode,
          attribution,
          productsMap,
          stripeMode: stripeConfig.mode,
          language,
          boxNowConfig,
        });
        await notifyTelegramOrderSafely(order, { id: order.id, type: "cash_on_delivery" });
        await sendOrderNotificationOnce("cash_on_delivery_order", order, { id: order.id, type: "cash_on_delivery" });
        await sendCustomerSuccessEmailOnce(order, { id: order.id, type: "cash_on_delivery" });
        return res.status(200).json({
          ok: true,
          cashOnDelivery: true,
          orderNumber: order.orderNumber,
          url: `/checkout/success/?cod=1&order=${encodeURIComponent(order.orderNumber)}`,
        });
      }

      const stripeConfig = await activeStripeConfig(req);

      const line_items = items.map(({ id, qty }) => {
        const p = productsMap[id];
        if (!p) throw new Error(`Unknown product id: ${id}`);
        if (p.active === false) throw new Error(`Inactive product id: ${id}`);
        const quantity = Math.max(1, Number(qty || 0));
        const availableStock = Number.isFinite(Number(p.stock)) ? Math.max(0, Number(p.stock)) : null;
        if (availableStock != null && quantity > availableStock && p.allowBackorder !== true) {
          throw new Error(availableStock > 0
            ? `Only ${availableStock} available for ${p.name || id}`
            : `${p.name || id} is out of stock`);
        }
        const stripeRefs = stripeRefsForProduct(p, stripeConfig.mode);
        if (stripeRefs.priceId) return { price: stripeRefs.priceId, quantity };
        if (stripeConfig.mode === "live") {
          throw new Error(`Missing live Stripe price for ${p.name || id}. Add a production price ID in the console.`);
        }
        return {
          quantity,
          price_data: {
            currency: p.currency || "eur",
            unit_amount: Number(p.amount),
            product_data: { name: p.name || id },
          },
        };
      });

      const deliveryFee = isAcsDelivery
        ? await calculateAcsFee(items, shipping, productsMap)
        : await calculateBoxNowFee(items, shipping, productsMap, boxNowConfig);
      if (deliveryFee.amount > 0) {
        line_items.push({
          quantity: 1,
          price_data: {
            currency: deliveryFee.currency || "eur",
            unit_amount: deliveryFee.amount,
            product_data: { name: isAcsDelivery ? "ACS Courier delivery" : "BOX NOW delivery" },
          },
        });
      }

      const stripe = stripeConfig.stripe;
      const orderNumber = generateOrderNumber();
      const couponResult = couponCode
        ? await evaluateCoupon({
          code: couponCode,
          items,
          productsMap,
          uid: uid || "",
          email: authUser?.email || "",
          stripeMode: stripeConfig.mode,
        })
        : null;
      const promotionCodeId = couponResult
        ? await ensureStripePromotionCodeForCoupon(couponResult.coupon, stripeConfig.mode, couponResult.orderItems, stripeConfig)
        : null;
      const checkoutMetadata = {
        orderNumber,
        uid: uid || "guest",
        stripeMode: stripeConfig.mode,
        paymentMethod: "card",
        cart: JSON.stringify(items).slice(0, 5000),
        deliveryMethod: shipping?.deliveryMethod || "boxnow",
        shippingName: String(shipping?.name || "").slice(0, 500),
        shippingPhone: String(shipping?.phone || "").slice(0, 500),
        shippingAddressLine1: String(shipping?.addressLine1 || shipping?.line1 || "").slice(0, 500),
        shippingAddressLine2: String(shipping?.addressLine2 || shipping?.line2 || "").slice(0, 500),
        shippingCity: String(shipping?.city || "").slice(0, 500),
        shippingRegion: String(shipping?.region || "").slice(0, 500),
        shippingPostalCode: String(shipping?.postalCode || shipping?.postal || "").slice(0, 500),
        shippingCountry: String(shipping?.country || "Greece").slice(0, 500),
        cashOnDelivery: shipping?.cashOnDelivery === true ? "true" : "false",
        boxnowLockerId: String(boxNow?.id || "").slice(0, 500),
        boxnowLockerName: String(boxNow?.name || "").slice(0, 500),
        boxnowLockerPostalCode: String(boxNow?.postalCode || "").slice(0, 500),
        boxnowLockerAddressLine1: String(boxNow?.addressLine1 || "").slice(0, 500),
        boxnowLockerAddressLine2: String(boxNow?.addressLine2 || "").slice(0, 500),
        boxnowLockerLat: String(boxNow?.lat || "").slice(0, 500),
        boxnowLockerLng: String(boxNow?.lng || "").slice(0, 500),
        boxnowFeeAmount: String(isAcsDelivery ? 0 : deliveryFee.amount || 0).slice(0, 500),
        boxnowFeeCurrency: String(isAcsDelivery ? "eur" : deliveryFee.currency || "eur").slice(0, 500),
        boxnowFeeSource: String(isAcsDelivery ? "" : deliveryFee.source || "").slice(0, 500),
        boxnowWeightGrams: String(isAcsDelivery ? 0 : deliveryFee.weightGrams || 0).slice(0, 500),
        boxnowParcelSize: String(isAcsDelivery ? "" : deliveryFee.parcel?.code || "").slice(0, 500),
        boxnowParcelLabel: String(isAcsDelivery ? "" : deliveryFee.parcel?.label || "").slice(0, 500),
        boxnowParcelCount: String(isAcsDelivery ? 0 : deliveryFee.parcel?.count || 0).slice(0, 500),
        boxnowRequiredHeightCm: String(isAcsDelivery ? 0 : deliveryFee.parcel?.requiredHeightCm || 0).slice(0, 500),
        boxnowEnvironment: String(isAcsDelivery ? "" : deliveryFee.environment || boxNowConfig?.environment || "").slice(0, 500),
        boxnowApiBaseUrl: String(isAcsDelivery ? "" : deliveryFee.apiBaseUrl || boxNowConfig?.apiBaseUrl || "").slice(0, 500),
        acsFeeAmount: String(isAcsDelivery ? deliveryFee.amount : 0),
        acsFeeCurrency: String(isAcsDelivery ? deliveryFee.currency : "eur"),
        acsFeeSource: String(isAcsDelivery ? deliveryFee.source : ""),
        acsEnvironment: String(isAcsDelivery ? deliveryFee.environment : ""),
        acsWeightGrams: String(isAcsDelivery ? deliveryFee.weightGrams : 0),
        acsBillableWeightKg: String(isAcsDelivery ? deliveryFee.billableWeightKg : 0),
        acsOriginStation: String(isAcsDelivery ? deliveryFee.origin.station : ""),
        acsDestinationStation: String(isAcsDelivery ? deliveryFee.destination.station : ""),
        acsDestinationArea: String(isAcsDelivery ? deliveryFee.destination.area : "").slice(0, 500),
        acsPickupDate: String(isAcsDelivery ? deliveryFee.pickupDate : ""),
        acsPointId: String(deliveryFee.point?.id || ""),
        acsPointName: String(deliveryFee.point?.name || "").slice(0, 500),
        acsPointStreet: String(deliveryFee.point?.street || "").slice(0, 500),
        acsPointPostalCode: String(deliveryFee.point?.postalCode || ""),
        acsPointCity: String(deliveryFee.point?.city || "").slice(0, 500),
        acsPointType: String(deliveryFee.point?.type || "").slice(0, 500),
        acsPointStation: String(deliveryFee.point?.station || ""),
        acsPointBranch: String(deliveryFee.point?.branch || ""),
        couponCode: couponResult?.coupon?.code || "",
        couponId: couponResult?.coupon?.id || "",
        couponDiscountCents: String(couponResult?.discountCents || 0).slice(0, 500),
        referralCode,
        attributionSource: attribution.source,
        attributionMedium: attribution.medium,
        attributionCampaign: attribution.campaign,
        attributionContent: attribution.content,
        attributionTerm: attribution.term,
        attributionClickId: attribution.clickId,
        attributionLandingPage: attribution.landingPage,
        attributionReferrer: attribution.referrer,
        attributionSessionId: attribution.sessionId,
        language,
      };

      // Stripe permits at most 50 metadata keys. Keep only the metadata for
      // the selected carrier; sending empty fields for both BOX NOW and ACS
      // pushed ACS checkouts over that limit.
      const carrierMetadataPrefixToRemove = isAcsDelivery ? "boxnow" : "acs";
      for (const key of Object.keys(checkoutMetadata)) {
        if (key.toLowerCase().startsWith(carrierMetadataPrefixToRemove)) {
          delete checkoutMetadata[key];
        }
      }

      const requestOrigin = String(req.headers.origin || "").trim();
      const returnBase = isLocalRequest(req) && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(requestOrigin)
        ? requestOrigin
        : HOSTING_BASE;
      const params = {
        mode: "payment",
        locale: language,
        client_reference_id: orderNumber,
        line_items,
        automatic_tax: { enabled: false },
        success_url: `${returnBase}/checkout/success/?sid={CHECKOUT_SESSION_ID}`,
        cancel_url: `${returnBase}/?checkout=review`,
        metadata: checkoutMetadata,
        payment_intent_data: { metadata: checkoutMetadata },
      };
      if (stripeConfig.localEnvironmentForced) {
        params.payment_method_types = ["card"];
        params.custom_text = { submit: { message: "Stripe test mode: use a Stripe test card. Real cards and wallets will be declined." } };
      }

      if (promotionCodeId) {
        params.discounts = [{ promotion_code: promotionCodeId }];
      }

      const session = await stripe.checkout.sessions.create(params);
      return res.status(200).json({ url: session.url });
    } catch (err) {
      console.error("createCheckoutSession error:", err);
      return res.status(400).json({ error: err.message || "Stripe error" });
    }
  }
);

// ===== Stripe Webhook =====
exports.stripeWebhook = onRequest(
  {
    region: "europe-west1",
    invoker: "public",
    secrets: [
      ...STRIPE_SECRETS,
      SMTP_USER,
      SMTP_PASS,
      ORDER_NOTIFICATION_EMAIL,
      ORDER_NOTIFICATION_FROM,
      TELEGRAM_BOT_TOKEN,
      TELEGRAM_CHAT_ID,
    ],
  },
  async (req, res) => {
    const sig = req.headers["stripe-signature"];
    if (!sig) return res.status(400).send("Missing webhook signature");

    let event;
    try {
      const active = await effectiveStripeSettings(req);
      const modes = active.mode === "live" ? ["live", "test"] : ["test", "live"];
      let lastError = null;
      for (const mode of modes) {
        const secret = stripeSecretForMode(mode);
        const whSecret = stripeWebhookSecretForMode(mode);
        if (!secret || !whSecret) continue;
        try {
          const stripe = stripeClient(secret);
          event = stripe.webhooks.constructEvent(req.rawBody, sig, whSecret);
          break;
        } catch (err) {
          lastError = err;
        }
      }
      if (!event) throw lastError || new Error("Missing webhook secret");
    } catch (e) {
      return res.status(400).send(`Webhook signature verification failed: ${e.message}`);
    }

    try {
      switch (event.type) {
        case "checkout.session.completed": {
          const session = event.data.object;
          const order = await upsertOrderFromSession(session);
          if (session.payment_status === "paid") await expireOtherCourierQuoteCheckouts(order, session);
          if (session.payment_status === "paid") await notifyTelegramOrderSafely(order, event);
          await sendOrderNotificationOnce("purchase_complete", order, event);
          await sendCustomerSuccessEmailOnce(order, event);
          break;
        }
        case "checkout.session.async_payment_succeeded": {
          const session = event.data.object;
          const order = await upsertOrderFromSession(session);
          await expireOtherCourierQuoteCheckouts(order, session);
          await notifyTelegramOrderSafely(order, event);
          await sendOrderNotificationOnce("purchase_complete", order, event);
          await sendCustomerSuccessEmailOnce(order, event);
          break;
        }
        case "checkout.session.async_payment_failed": {
          const session = event.data.object;
          const order = await upsertOrderFromSession(session);
          order.status = "payment_failed";
          order.paymentStatus = "failed";
          await db.collection("orders").doc(order.id).set({
            status: order.status,
            paymentStatus: order.paymentStatus,
            updatedAt: now(),
          }, { merge: true });
          await sendOrderNotificationOnce("purchase_failed", order, event);
          break;
        }
        case "payment_intent.payment_failed": {
          const intent = event.data.object;
          const order = await upsertOrderFromPaymentIntent(intent);
          await sendOrderNotificationOnce("purchase_failed", order, event);
          break;
        }
        default:
          break;
      }
      return res.status(200).send("[ok]");
    } catch (err) {
      logger.error("Webhook handler error", err);
      return res.status(500).send("Webhook handler error");
    }
  }
);

// ===== Public products (Firestore-backed, seeded from legacy catalog) =====
exports.getProducts = onRequest(
  {
    region: "europe-west1",
    invoker: "public",
    cors: ALLOWED_ORIGIN_LIST,
  },
  async (req, res) => {
    try {
      if (req.method === "OPTIONS") return res.status(204).end();
      if (req.method !== "GET") return jsonError(res, 405, "Use GET");
      const productsMap = await getProductsMap();
      const products = Object.entries(productsMap)
        .map(([id, product]) => productToPublic(id, product))
        .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0) || a.name.localeCompare(b.name));
      res.set("Cache-Control", "public, max-age=30, s-maxage=60, stale-while-revalidate=300");
      return res.json({ products });
    } catch (e) {
      logger.error("getProducts failed", e);
      return jsonError(res, 500, "products_unavailable");
    }
  }
);

let storefrontShellCache = { html: "", expiresAt: 0 };

async function getStorefrontShell() {
  const now = Date.now();
  if (storefrontShellCache.html && storefrontShellCache.expiresAt > now) {
    return storefrontShellCache.html;
  }
  const response = await fetch("https://www.grubz.gr/", {
    headers: { "User-Agent": "GRUBZ product-page renderer" },
  });
  if (!response.ok) throw new Error(`Storefront shell request failed (${response.status})`);
  const html = await response.text();
  if (!/<\/head>/i.test(html)) throw new Error("Storefront shell is missing </head>");
  storefrontShellCache = { html, expiresAt: now + 5 * 60 * 1000 };
  return html;
}

// Server-render product metadata so Meta's crawler can ingest catalog items
// from the Pixel data source while customers still receive the normal SPA.
exports.productPage = onRequest(
  { region: "europe-west1", invoker: "public" },
  async (req, res) => {
    try {
      if (req.method !== "GET" && req.method !== "HEAD") return jsonError(res, 405, "Use GET");
      const requestUrl = String(req.originalUrl || req.url || req.path || "");
      const match = requestUrl.match(/\/products\/([^/?#]+)\/?/);
      const productId = match ? decodeURIComponent(match[1]) : "";
      const language = requestUrl.match(/^\/(en|el)\/products\//)?.[1] || "";
      if (!productId) return jsonError(res, 404, "Product not found");

      const productsMap = await getProductsMap();
      const product = productsMap[productId];
      if (!product || product.active === false) return jsonError(res, 404, "Product not found");

      const shell = await getStorefrontShell();
      const meta = buildProductMeta(productId, product, "https://www.grubz.gr", language);
      const html = injectProductMeta(shell, meta);
      res.set("Content-Type", "text/html; charset=utf-8");
      res.set("Cache-Control", "public, max-age=60, s-maxage=300, stale-while-revalidate=3600");
      return req.method === "HEAD" ? res.status(200).end() : res.status(200).send(html);
    } catch (error) {
      logger.error("productPage failed", error);
      return jsonError(res, 500, "product_page_unavailable");
    }
  }
);

// ===== Admin console APIs =====
exports.adminProducts = onRequest(
  {
    region: "europe-west1",
    invoker: "public",
    secrets: STRIPE_SECRETS,
    cors: ALLOWED_ORIGIN_LIST,
  },
  async (req, res) => {
    try {
      if (req.method === "OPTIONS") return res.status(204).end();
      const adminUser = await requireAdmin(req);

      if (req.method === "GET") {
        const poolsPromise = getInventoryPools();
        const historyPromise = db.collection("inventoryTransactions").orderBy("createdAt", "desc").limit(50).get();
        const [productsMap, inventoryPools, inventoryHistorySnap] = await Promise.all([
          getProductsMap({ includeInactive: true, poolsPromise }),
          poolsPromise,
          historyPromise,
        ]);
        const products = Object.entries(productsMap)
          .map(([id, product]) => productToPublic(id, product))
          .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0) || a.name.localeCompare(b.name));
        const inventoryHistory = inventoryHistorySnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        return res.json({ products, inventoryPools, inventoryHistory });
      }

      if (req.method === "POST") {
        const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
        if (String(body.action || "").trim() === "saveInventoryPool") {
          const input = body.pool && typeof body.pool === "object" ? body.pool : {};
          const id = String(input.id || "").trim().toLowerCase();
          if (!/^[a-z0-9][a-z0-9-]{1,80}$/.test(id)) return jsonError(res, 400, "Pool ID must use lowercase letters, numbers, and hyphens");
          const name = String(input.name || "").trim().slice(0, 120);
          if (!name) return jsonError(res, 400, "Pool name is required");
          const poolRef = db.collection("inventoryPools").doc(id);
          const existing = await poolRef.get();
          await poolRef.set({
            id,
            name,
            material: String(input.material || "").trim().slice(0, 240),
            active: input.active !== false,
            allowBackorder: input.allowBackorder === true,
            onHandGrams: existing.exists ? Math.max(0, Number(existing.data().onHandGrams || 0)) : 0,
            reservedGrams: existing.exists ? Math.max(0, Number(existing.data().reservedGrams || 0)) : 0,
            createdAt: existing.exists ? existing.data().createdAt || now() : now(),
            updatedAt: now(),
            updatedBy: adminUser.uid,
          }, { merge:true });
          return res.json({ ok:true, pool:inventoryPoolView(id, (await poolRef.get()).data()) });
        }
        if (String(body.action || "").trim() === "adjustInventory") {
          const poolId = String(body.poolId || "").trim();
          const poolCheck = await db.collection("inventoryPools").doc(poolId).get();
          if (!poolCheck.exists) return jsonError(res, 400, "Unknown inventory pool");
          if (poolCheck.data()?.inventorySource === "noma" && await isNomaFlowEnabled()) return jsonError(res, 409, "Physical stock is managed by NOMA Flow. Sync the linked inventory instead of entering a manual adjustment.");
          const deltaGrams = Math.round(Number(body.deltaGrams || 0));
          if (!Number.isFinite(deltaGrams) || !deltaGrams) return jsonError(res, 400, "Enter a non-zero stock adjustment");
          const reason = String(body.reason || "Manual adjustment").trim().slice(0, 500);
          const poolRef = db.collection("inventoryPools").doc(poolId);
          const transactionRef = db.collection("inventoryTransactions").doc();
          let result;
          await db.runTransaction(async transaction => {
            const snap = await transaction.get(poolRef);
            const current = inventoryPoolView(poolId, snap.exists ? snap.data() : {});
            const onHandGrams = Math.max(0, current.onHandGrams + deltaGrams);
            const appliedDeltaGrams = onHandGrams - current.onHandGrams;
            transaction.set(poolRef, { onHandGrams, reservedGrams: current.reservedGrams, updatedAt: now(), updatedBy: adminUser.uid }, { merge: true });
            transaction.set(transactionRef, { poolId, type: "manual_adjustment", deltaGrams: appliedDeltaGrams, reason, createdAt: now(), createdBy: adminUser.uid });
            result = inventoryPoolView(poolId, { onHandGrams, reservedGrams: current.reservedGrams, updatedAt: now() });
          });
          return res.json({ ok: true, pool: result });
        }
        const product = sanitizeProductPayload(body.product || body);
        if (product.inventoryPoolId) {
          const poolSnap = await db.collection("inventoryPools").doc(product.inventoryPoolId).get();
          if (!poolSnap.exists) return jsonError(res, 400, "Selected inventory pool does not exist");
        }
        const ref = db.collection("products").doc(product.id);
        const existing = await ref.get();
        await ref.set(
          {
            ...product,
            createdAt: existing.exists ? existing.data().createdAt || now() : now(),
            updatedBy: adminUser.uid,
          },
          { merge: true }
        );

        const stripeConfig = await activeStripeConfig(req, { forceLocalEnvironment: false });
        const activeStripeRefs = stripeRefsForProduct(product, stripeConfig.mode);
        if (activeStripeRefs.productId && product.stock != null) {
          try {
            await stripeConfig.stripe.products.update(activeStripeRefs.productId, {
              metadata: { stock: String(product.stock) },
            });
          } catch (err) {
            logger.warn("Failed to sync product stock to Stripe", err);
          }
        }

        return res.json({ ok: true, product });
      }

      if (req.method === "DELETE") {
        const id = String(req.query.id || "").trim();
        if (!id) return jsonError(res, 400, "Missing product id");
        await db.collection("products").doc(id).delete();
        return res.json({ ok: true });
      }

      return jsonError(res, 405, "Use GET, POST, or DELETE");
    } catch (err) {
      return adminError(res, err);
    }
  }
);

exports.adminProductImage = onRequest(
  {
    region: "europe-west1",
    invoker: "public",
    cors: ALLOWED_ORIGIN_LIST,
  },
  async (req, res) => {
    let step = "start";
    try {
      if (req.method === "OPTIONS") return res.status(204).end();
      if (req.method !== "POST") return jsonError(res, 405, "Use POST");
      step = "auth";
      const adminUser = await requireAdmin(req);
      step = "parse_body";
      const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
      const imageLanguage = String(body.imageLanguage || "").trim().toLowerCase() === "el" ? "el" : "en";
      step = "parse_image";
      const { id, contentType, buffer, ext } = parseImageUpload(body);

      step = "storage_upload";
      const upload = await saveProductImageToStorage({ id, contentType, buffer, ext });
      step = "firestore_update";
      const imageField = imageLanguage === "el" ? "imageEl" : "imageEn";
      await db.collection("products").doc(id).set({
        [imageField]: upload.image,
        ...(imageLanguage === "el" ? { image: upload.image } : {}),
        updatedAt: now(),
        updatedBy: adminUser.uid,
      }, { merge: true });

      return res.json({ ok: true, image: upload.image, imageLanguage, path: upload.path, bucket: upload.bucketName });
    } catch (err) {
      logger.error("adminProductImage failed", {
        step,
        message: err.message || "Product image upload failed",
        code: err.code || "",
      });
      const status = Number(err.status || 400);
      return jsonError(res, status, `${step}_failed: ${err.message || "Product image upload failed"}`);
    }
  }
);

exports.adminNewsletterImage = onRequest(
  {
    region: "europe-west1",
    invoker: "public",
    cors: ALLOWED_ORIGIN_LIST,
  },
  async (req, res) => {
    try {
      if (req.method === "OPTIONS") return res.status(204).end();
      if (req.method !== "POST") return jsonError(res, 405, "Use POST");
      await requireAdmin(req);
      const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
      const upload = parseImageUpload({ ...body, id: `newsletter-${Date.now()}` });
      const runningInEmulator = process.env.FUNCTIONS_EMULATOR === "true" || Boolean(
        String(process.env.FIREBASE_STORAGE_EMULATOR_HOST || process.env.STORAGE_EMULATOR_HOST || "").trim()
      );
      if (runningInEmulator && !process.env.K_SERVICE) {
        return res.json({
          ok: true,
          image: `data:${upload.contentType};base64,${upload.buffer.toString("base64")}`,
          inline: true,
        });
      }
      const stored = await saveProductImageToStorage(upload);
      return res.json({ ok: true, image: stored.image, path: stored.path, bucket: stored.bucketName });
    } catch (err) {
      logger.error("adminNewsletterImage failed", { message: err.message || "Newsletter image upload failed" });
      return adminError(res, err);
    }
  }
);

exports.adminCoupons = onRequest(
  {
    region: "europe-west1",
    invoker: "public",
    cors: ALLOWED_ORIGIN_LIST,
  },
  async (req, res) => {
    try {
      if (req.method === "OPTIONS") return res.status(204).end();
      const adminUser = await requireAdmin(req);

      if (req.method === "GET") {
        const snap = await db.collection(COUPONS_COLLECTION).orderBy("code").limit(250).get();
        const coupons = snap.docs.map(doc => couponToPublic(doc.id, doc.data()));
        return res.json({ coupons });
      }

      if (req.method === "POST" || req.method === "PATCH") {
        const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
        const input = body.coupon || body;
        const previousId = String(body.id || input.id || "").trim();
        const previousSnap = previousId ? await db.collection(COUPONS_COLLECTION).doc(previousId).get() : null;
        const existing = previousSnap?.exists ? previousSnap.data() : {};
        const coupon = sanitizeCouponPayload(input, existing);
        const id = couponDocId(coupon.code);
        const ref = db.collection(COUPONS_COLLECTION).doc(id);
        const currentSnap = await ref.get();
        await ref.set({
          ...coupon,
          createdAt: currentSnap.exists ? currentSnap.data().createdAt || existing.createdAt || now() : existing.createdAt || now(),
          updatedBy: adminUser.uid,
        }, { merge: true });
        if (previousId && previousId !== id) {
          await db.collection(COUPONS_COLLECTION).doc(previousId).delete();
        }
        return res.json({ ok: true, coupon: couponToPublic(id, coupon) });
      }

      if (req.method === "DELETE") {
        const id = String(req.query.id || "").trim();
        if (!id) return jsonError(res, 400, "Missing coupon id");
        await db.collection(COUPONS_COLLECTION).doc(id).delete();
        return res.json({ ok: true });
      }

      return jsonError(res, 405, "Use GET, POST, PATCH, or DELETE");
    } catch (err) {
      return adminError(res, err);
    }
  }
);

exports.adminOrders = onRequest(
  {
    region: "europe-west1",
    invoker: "public",
    secrets: [
      ...STRIPE_SECRETS,
      SMTP_USER,
      SMTP_PASS,
      ORDER_NOTIFICATION_FROM,
      ...ACS_SECRETS,
    ],
    cors: ALLOWED_ORIGIN_LIST,
  },
  async (req, res) => {
    try {
      if (req.method === "OPTIONS") return res.status(204).end();
      const adminUser = await requireAdmin(req);

      if (req.method === "GET") {
        const orderId = String(req.query.id || "").trim();
        if (orderId) {
          const orderSnap = await db.collection("orders").doc(orderId).get();
          if (!orderSnap.exists) return jsonError(res, 404, "Order not found");
          return res.json({ order: { id: orderSnap.id, ...orderSnap.data() } });
        }
        const limit = Math.min(200, Math.max(1, Number(req.query.limit || 50)));
        let query = db.collection("orders")
          .orderBy("createdAt", "desc")
          .orderBy(FieldPath.documentId(), "desc");
        if (String(req.query.view || "").trim() === "list") {
          query = query.select(
            "orderNumber", "createdAt", "updatedAt", "uid", "customer", "shipping",
            "amountTotal", "amountSubtotal", "amountShipping", "amountDiscount", "currency",
            "status", "paymentStatus", "paymentMethod", "fulfillmentStatus", "inventoryState",
            "items", "notes", "manual", "couponCode", "coupon", "metadata", "attribution", "referralCode",
            "shippingDate", "estimatedShippingDate",
            "shippingDateEmailSentAt", "shippingDateEmailSentBy", "shippingDateEmailSendCount",
            "delayEmailSentAt", "delayEmailSentBy", "delayEmailSendCount",
            "lockerReminderEmailSentAt", "lockerReminderEmailSentBy", "lockerReminderEmailSendCount",
            "feedbackEmailSentAt", "feedbackEmailSentBy", "feedbackEmailSendCount", "deliveredAt",
            "googleReviewAdded", "googleReviewAddedAt", "googleReviewAddedBy",
            "googleReviewRewardCouponCode", "googleReviewRewardSentAt", "googleReviewRewardSentBy",
            "boxnowFee", "boxNowNotificationReview", "boxNowExceptionAction",
	            "boxNowShipment.deliveryRequestId", "boxNowShipment.parcelIds", "boxNowShipment.lastEvent", "boxNowShipment.status",
	            "acsShipment.voucherNo",
            "invoiceReceiptIssued", "invoiceReceiptIssuedAt", "aadeInvoiceReceiptId", "invoiceReceiptPdf"
          );
        }
        const cursorMs = Number(req.query.cursorMs || 0);
        const cursorId = String(req.query.cursorId || "").trim();
        if (cursorMs > 0 && cursorId) {
          query = query.startAfter(Timestamp.fromMillis(cursorMs), cursorId);
        }
        const snap = await query.limit(limit + 1).get();
        const pageDocs = snap.docs.slice(0, limit);
        const hasMore = snap.docs.length > limit;
        const lastDoc = pageDocs[pageDocs.length - 1];
        const lastCreatedAt = lastDoc?.get("createdAt");
        const nextCursor = hasMore && lastDoc && typeof lastCreatedAt?.toMillis === "function"
          ? { ms: lastCreatedAt.toMillis(), id: lastDoc.id }
          : null;
        const isListView = String(req.query.view || "").trim() === "list";
        const orders = pageDocs.map((doc) => ({ id: doc.id, ...doc.data(), ...(isListView ? { _listSummary: true } : {}) }));
        return res.json({ orders, nextCursor });
      }

      if (req.method === "PATCH" || req.method === "POST") {
        const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
        if (req.method === "POST" && String(body.action || "").trim() === "sendSelectedReceipts") {
          const orderIds = [...new Set((Array.isArray(body.ids) ? body.ids : [])
            .map(value => String(value || "").trim())
            .filter(Boolean))];
          if (!orderIds.length) return jsonError(res, 400, "Select at least one order.");
          if (orderIds.length > 50) return jsonError(res, 400, "Send receipts for no more than 50 orders at once.");

          const emailSettings = await getOrderEmailSettings();
          const recipient = normalizedEmail(emailSettings.notificationRecipientEmail || emailSettings.receiptRecipientEmail || "");
          if (!recipient || !validEmailAddress(recipient)) {
            return jsonError(res, 400, "Set a valid system notification recipient email address in Settings > Notifications first.");
          }

          const snapshots = await db.getAll(...orderIds.map(id => db.collection("orders").doc(id)));
          const receiptFiles = [];
          const includedOrders = [];
          const skippedOrders = [];
          let attachmentBytes = 0;
          const maxAttachmentBytes = 15 * 1024 * 1024;

          for (const snapshot of snapshots) {
            if (!snapshot.exists) {
              skippedOrders.push(snapshot.id);
              continue;
            }
            const order = { id: snapshot.id, ...snapshot.data() };
            const document = order.invoiceReceiptPdf || {};
            if (!document.path) {
              skippedOrders.push(publicOrderId(order));
              continue;
            }
            const [content] = await getStorage()
              .bucket(document.bucket || PRODUCT_IMAGE_BUCKET)
              .file(document.path)
              .download();
            if (attachmentBytes + content.length > maxAttachmentBytes) {
              return jsonError(res, 400, "The selected receipt PDFs exceed the 15 MB email attachment limit. Send fewer orders at a time.");
            }
            attachmentBytes += content.length;
            const orderLabel = publicOrderId(order);
            const safeOrderLabel = orderLabel.replace(/[^a-z0-9._-]+/gi, "-").replace(/^-+|-+$/g, "") || snapshot.id;
            const originalFilename = String(document.filename || "receipt.pdf");
            const safeFilename = originalFilename.replace(/[^a-z0-9._-]+/gi, "-").replace(/^-+|-+$/g, "") || "receipt.pdf";
            receiptFiles.push({
              filename: `${safeOrderLabel}-${safeFilename}`,
              content,
            });
            includedOrders.push(orderLabel);
          }

          if (!receiptFiles.length) {
            return jsonError(res, 400, "None of the selected orders has an attached invoice/receipt PDF.");
          }

          const zipContent = await createZipBuffer(receiptFiles);
          const zipDate = new Date().toISOString().slice(0, 10);
          const attachments = [{
            filename: `grubz-receipts-${zipDate}.zip`,
            content: zipContent,
            contentType: "application/zip",
          }];

          const receiptSummaryText = [
            `Attached ${includedOrders.length} invoice/receipt PDF${includedOrders.length === 1 ? "" : "s"}.`,
            "",
            ...includedOrders.map(orderNumber => `- ${orderNumber}`),
            ...(skippedOrders.length ? ["", `Skipped without an attached PDF: ${skippedOrders.join(", ")}`] : []),
          ].join("\n");
          const receiptSummaryHtml = [
            `<p>Attached ${includedOrders.length} invoice/receipt PDF${includedOrders.length === 1 ? "" : "s"}.</p>`,
            `<ul>${includedOrders.map(orderNumber => `<li>${escapeHtml(orderNumber)}</li>`).join("")}</ul>`,
            ...(skippedOrders.length
              ? [`<p><strong>Skipped without an attached PDF:</strong> ${skippedOrders.map(escapeHtml).join(", ")}</p>`]
              : []),
          ].join("\n");
          const sent = await sendEmail({
            to: recipient,
            from: secretValue(ORDER_NOTIFICATION_FROM, defaultNotificationFrom()),
            subject: `GRUBZ receipts — ${includedOrders.length} order${includedOrders.length === 1 ? "" : "s"}`,
            text: receiptSummaryText,
            html: receiptSummaryHtml,
            attachments,
          });
          if (sent.skipped) return jsonError(res, 503, "SMTP credentials are not configured.");
          logger.info("Admin emailed selected invoice/receipt PDFs", {
            recipient,
            orderIds,
            includedOrders,
            skippedOrders,
            attachmentBytes,
            adminUid: adminUser.uid,
          });
          return res.json({ ok: true, recipient, sent: includedOrders.length, includedOrders, skippedOrders });
        }
        if (req.method === "POST" && String(body.action || "").trim() === "calculateManualOrderShipping") {
          const input = body.order && typeof body.order === "object" ? body.order : body;
          const items = Array.isArray(input.items) ? input.items : [];
          if (!items.length) return jsonError(res, 400, "Add at least one product");
          const shipping = input.shipping && typeof input.shipping === "object" ? input.shipping : {};
          const deliveryMethod = String(shipping.deliveryMethod || input.deliveryMethod || "boxnow").trim();
          const productsMap = await getProductsMap({ includeInactive: true });
          const weightGrams = cartWeightGrams(items, productsMap);
          if (!(weightGrams > 0)) return jsonError(res, 400, "The selected products do not have a package weight configured.");
          if (deliveryMethod === "boxnow") {
            const quote = await calculateBoxNowFee(items, shipping, productsMap);
            return res.json({ ok: true, deliveryMethod, weightGrams, quote });
          }
          if (deliveryMethod === "acs") {
            const quote = await calculateAcsFee(items, shipping, productsMap);
            return res.json({ ok: true, deliveryMethod, weightGrams, quote });
          }
          if (deliveryMethod === "acs_point") {
            if (!String(shipping.acsPoint?.id || "").trim()) {
              return jsonError(res, 400, "Choose an ACS Point before calculating its shipping price.");
            }
            const quote = await calculateAcsFee(items, shipping, productsMap);
            return res.json({ ok: true, deliveryMethod, weightGrams, quote });
          }
          return res.json({ ok: true, deliveryMethod, weightGrams, quoteRequired: true });
        }
        if (req.method === "POST" && String(body.action || "").trim() === "createManualOrder") {
          let order = await createManualOrderFromAdmin(body.order || body, adminUser);
          if (body.generatePaymentLink === true) order = await createManualOrderCheckout(order, adminUser, req, "live");
          return res.json({ ok: true, order });
        }

        const id = String(body.id || "").trim();
        if (!id) return jsonError(res, 400, "Missing order id");

        const orderRef = db.collection("orders").doc(id);
        const existingSnap = await orderRef.get();
        if (!existingSnap.exists) return jsonError(res, 404, "Order not found");
        const existingOrder = existingSnap.exists ? { id, ...existingSnap.data() } : { id };
        if (String(body.action || "").trim() === "createManualOrderCheckout") {
          const order = await createManualOrderCheckout(existingOrder, adminUser, req, body.stripeMode || "live");
          return res.json({ ok:true, checkoutUrl:order.paymentLink, order });
        }
        if (String(body.action || "").trim() === "sendCourierQuoteTestEmail") {
          const email = await sendCourierQuoteTestEmail(existingOrder, body);
          return res.json({ ok: true, email, recipient: GRUBZ_INFO_EMAIL });
        }
        if (String(body.action || "").trim() === "createCourierQuoteCheckout") {
          const result = await createCourierQuoteCheckout(existingOrder, body, adminUser, req);
          return res.json({ ok: true, checkoutUrl: result.order.paymentLink, order: result.order });
        }
        if (String(body.action || "").trim() === "sendCourierQuoteCustomerEmail") {
          const result = await sendCourierQuoteCustomerEmail(existingOrder, adminUser);
          return res.json({ ok: true, order: result.order, email: result.email });
        }
        if (String(body.action || "").trim() === "sendStripePaymentLinkEmail") {
          const paymentLinkEmail = await sendStripePaymentLinkEmail(existingOrder, adminUser, { testOnly: body.testOnly === true });
          return res.json({ ok: true, paymentLinkEmail });
        }
        if (String(body.action || "").trim() === "previewStripePaymentLinkEmail") {
          const preview = await stripePaymentLinkEmailPreview(existingOrder);
          return res.json({ ok: true, preview });
        }
        if (String(body.action || "").trim() === "sendFeedbackRequest") {
          const feedbackEmail = await sendOrderFeedbackEmail(existingOrder, adminUser);
          return res.json({ ok: true, feedbackEmail });
        }
        if (String(body.action || "").trim() === "sendFeedbackRequestTest") {
          const origin = String(req.headers.origin || "").trim();
          const feedbackBaseUrl = isLocalRequest(req) && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin) ? origin : GRUBZ_URL;
          const feedbackEmail = await sendOrderFeedbackEmail(existingOrder, adminUser, { testOnly: true, feedbackBaseUrl });
          return res.json({ ok: true, feedbackEmail });
        }
        if (String(body.action || "").trim() === "sendCommunicationTest") {
          const emailType = String(body.emailType || "").trim();
          if (emailType === "feedback") {
            const origin = String(req.headers.origin || "").trim();
            const feedbackBaseUrl = isLocalRequest(req) && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin) ? origin : GRUBZ_URL;
            const testEmail = await sendOrderFeedbackEmail(existingOrder, adminUser, { testOnly: true, feedbackBaseUrl });
            return res.json({ ok: true, testEmail });
          }
          const testEmail = await sendOrderCommunicationTestEmail(existingOrder, emailType, adminUser, {
            language: body.language || "",
            shippingDate: body.shippingDate || "",
          });
          return res.json({ ok: true, testEmail });
        }
        if (String(body.action || "").trim() === "sendLockerReminder") {
          const lockerReminderEmail = await sendOrderLockerReminderEmail(existingOrder, adminUser);
          return res.json({ ok: true, lockerReminderEmail });
        }
        if (String(body.action || "").trim() === "sendDelayEmail") {
          const delayEmail = await sendOrderDelayEmail(existingOrder, adminUser, body.language || "");
          return res.json({ ok: true, delayEmail });
        }
        if (String(body.action || "").trim() === "sendShippingDateEmail") {
          const shippingDateEmail = await sendOrderShippingDateEmail(existingOrder, adminUser, body.shippingDate || "");
          return res.json({ ok: true, shippingDateEmail });
        }
        if (String(body.action || "").trim() === "approveBoxNowLockerNotifications") {
          const review = existingOrder.boxNowNotificationReview || {};
          if (review.status !== "pending") return jsonError(res, 409, "This BOX NOW notification recommendation is no longer pending.");
          const parcelId = String(review.parcelId || "").trim();
          const parcelKey = orderStatusDocKey(parcelId || "unknown");
          const latestEvent = normalizeOrderStatus(existingOrder.boxNowShipment?.parcelEvents?.[parcelKey]?.event).replace(/[_\s]+/g, "-");
          if (latestEvent !== "final-destination") return jsonError(res, 409, "This parcel is no longer waiting at the locker.");
          const arrivalEmail = await sendBoxNowLockerArrivalEmail(existingOrder, parcelId);
          const reminder = await scheduleAutomaticBoxNowLockerReminder(existingOrder, {
            parcelId,
            eventTime: review.eventTime || existingOrder.boxNowShipment?.parcelEvents?.[parcelKey]?.eventTime || "",
          });
          await orderRef.set({
            boxNowNotificationReview: {
              ...review,
              status: "approved",
              approvedAt: now(),
              approvedBy: adminUser.uid || "",
              arrivalEmail,
              reminder,
            },
            updatedAt: now(),
          }, { merge: true });
          return res.json({ ok: true, arrivalEmail, reminder });
        }
        if (String(body.action || "").trim() === "dismissBoxNowLockerNotifications") {
          const review = existingOrder.boxNowNotificationReview || {};
          if (review.status !== "pending") return jsonError(res, 409, "This BOX NOW notification recommendation is no longer pending.");
          await orderRef.set({
            boxNowNotificationReview: { ...review, status: "dismissed", dismissedAt: now(), dismissedBy: adminUser.uid || "" },
            updatedAt: now(),
          }, { merge: true });
          return res.json({ ok: true });
        }
	    if (String(body.action || "").trim() === "resolveBoxNowExceptionAction") {
	      const action = existingOrder.boxNowExceptionAction || {};
	      if (!action.key) return jsonError(res, 404, "This order has no BOX NOW exception action.");
	      if (action.status === "resolved") return jsonError(res, 409, "This BOX NOW exception action is already resolved.");
	      const resolution = normalizeOrderStatus(body.resolution || "");
	      if (!["resend", "restock", "write_off"].includes(resolution)) {
	        return jsonError(res, 400, "Choose Resend, Restock after inspection, or Write off/damaged.");
	      }
	      const inventory = resolution === "restock"
	        ? await transitionOrderInventory(id, "restocked", adminUser.uid || "admin")
	        : { skipped: true, reason: resolution === "resend" ? "parcel_will_be_resent" : "inventory_written_off" };
	      const resolvedAction = {
	        ...action,
	        status: "resolved",
	        resolution,
	        inventory,
	        resolvedAt: now(),
	        resolvedBy: adminUser.uid || "",
	      };
	      await orderRef.set({ boxNowExceptionAction: resolvedAction, updatedAt: now() }, { merge: true });
	      if (action.alertId) {
	        await db.collection("adminAlerts").doc(String(action.alertId)).set({
	          status: "resolved",
	          resolution,
	          inventory,
	          resolvedAt: now(),
	          resolvedBy: adminUser.uid || "",
	          updatedAt: now(),
	        }, { merge: true });
	      }
	      return res.json({ ok: true, action: resolvedAction });
	    }
        if (String(body.action || "").trim() === "scheduleEmail") {
          let orderForSchedule = existingOrder;
          if (String(body.emailType || "").trim() === "shipping_date") {
            const rawShippingDate = String(body.shippingDate || "").trim();
            const parsed = rawShippingDate ? new Date(`${rawShippingDate}T12:00:00`) : null;
            if (!parsed || Number.isNaN(parsed.getTime())) return jsonError(res, 400, "Add a valid upcoming shipping date before scheduling this email.");
            const shippingDate = Timestamp.fromDate(parsed);
            await orderRef.set({ shippingDate, updatedAt: now(), updatedBy: adminUser.uid }, { merge: true });
            orderForSchedule = { ...existingOrder, shippingDate };
          }
          const scheduledEmail = await scheduleOrderEmail(
            orderForSchedule,
            String(body.emailType || "").trim(),
            body.sendAt,
            adminUser,
            body.previousFulfillmentStatus || "",
            body.language || ""
          );
          return res.json({ ok: true, scheduledEmail });
        }
	        if (String(body.action || "").trim() === "uploadInvoiceReceiptPdf") {
	          const dataUrl = String(body.pdfDataUrl || "");
	          if (dataUrl.length > 14 * 1024 * 1024) return jsonError(res, 400, "PDF is too large. Use a file up to 10 MB.");
	          const match = dataUrl.match(/^data:application\/pdf;base64,([a-z0-9+/=\s]+)$/i);
	          if (!match) return jsonError(res, 400, "Upload a PDF file.");
	          const buffer = Buffer.from(match[1].replace(/\s/g, ""), "base64");
	          if (!buffer.length || buffer.length > 10 * 1024 * 1024) return jsonError(res, 400, "PDF must be between 1 byte and 10 MB.");
	          if (buffer.subarray(0, 5).toString("ascii") !== "%PDF-") return jsonError(res, 400, "The uploaded file is not a valid PDF.");
	          const originalName = String(body.filename || "invoice-receipt.pdf").trim().slice(0, 180) || "invoice-receipt.pdf";
	          const safeName = originalName.replace(/[^a-z0-9._-]+/gi, "-").replace(/^-+|-+$/g, "") || "invoice-receipt.pdf";
	          const storedPdf = await saveInvoiceReceiptPdfToStorage({
	            orderId: id,
	            filename: safeName.toLowerCase().endsWith(".pdf") ? safeName : `${safeName}.pdf`,
	            buffer,
	            uploadedBy: adminUser.uid || "",
	          });
	          const path = storedPdf.path;
	          const document = {
	            bucket: storedPdf.bucketName,
	            path,
	            filename: originalName.toLowerCase().endsWith(".pdf") ? originalName : `${originalName}.pdf`,
	            size: buffer.length,
	            uploadedAt: now(),
	            uploadedBy: adminUser.uid || "",
	          };
	          await orderRef.set({ invoiceReceiptPdf: document, updatedAt: now(), updatedBy: adminUser.uid }, { merge: true });
	          const previous = existingOrder.invoiceReceiptPdf || {};
	          if (previous.path && previous.path !== path) {
	            getStorage().bucket(previous.bucket || FIREBASE_STORAGE_BUCKET).file(previous.path).delete({ ignoreNotFound: true })
	              .catch(err => logger.warn("Old invoice/receipt PDF cleanup failed", { orderId: id, message: err.message || "Delete failed" }));
	          }
	          logger.info("Admin uploaded invoice/receipt PDF", { orderId: id, path, size: buffer.length, adminUid: adminUser.uid });
	          return res.json({ ok: true, document });
	        }
	        if (String(body.action || "").trim() === "downloadInvoiceReceiptPdf") {
	          const document = existingOrder.invoiceReceiptPdf || {};
	          if (!document.path) return jsonError(res, 404, "No invoice/receipt PDF is attached to this order.");
	          const [buffer] = await getStorage().bucket(document.bucket || FIREBASE_STORAGE_BUCKET).file(document.path).download();
	          return res.json({
	            ok: true,
	            filename: document.filename || `${publicOrderId(existingOrder)}-invoice-receipt.pdf`,
	            contentType: "application/pdf",
	            base64: buffer.toString("base64"),
	          });
	        }
        const previousFulfillmentStatus = String(existingOrder.fulfillmentStatus || "");
	        const allowed = {};
	        if (body.status != null) {
	          const orderStatus = String(body.status).trim().toLowerCase();
	          if (!["active", "completed", "cancelled"].includes(orderStatus)) {
	            return jsonError(res, 400, "Order status must be Active, Completed, or Cancelled.");
	          }
	          allowed.status = orderStatus;
	        }
	        if (body.paymentStatus != null) allowed.paymentStatus = String(body.paymentStatus).trim();
	        if (body.fulfillmentStatus != null) allowed.fulfillmentStatus = String(body.fulfillmentStatus).trim();
	        if (normalizeOrderStatus(allowed.fulfillmentStatus) === "delivered") allowed.status = "completed";
	        if (body.invoiceReceiptIssued != null) {
	          allowed.invoiceReceiptIssued = body.invoiceReceiptIssued === true;
	          allowed.invoiceReceiptIssuedAt = body.invoiceReceiptIssued === true
	            ? (existingOrder.invoiceReceiptIssued === true && existingOrder.invoiceReceiptIssuedAt
	              ? existingOrder.invoiceReceiptIssuedAt
	              : now())
	            : null;
	        }
	        if (body.aadeInvoiceReceiptId != null) {
	          allowed.aadeInvoiceReceiptId = String(body.aadeInvoiceReceiptId || "").trim().slice(0, 240);
	        }
        if (body.googleReviewAdded != null) {
          allowed.googleReviewAdded = body.googleReviewAdded === true;
          if (allowed.googleReviewAdded && existingOrder.googleReviewAdded !== true) {
            allowed.googleReviewAddedAt = now();
            allowed.googleReviewAddedBy = adminUser.uid || "";
          } else if (!allowed.googleReviewAdded) {
            allowed.googleReviewAddedAt = null;
            allowed.googleReviewAddedBy = null;
          }
        }
        if (Object.prototype.hasOwnProperty.call(body, "deliveredAt")) {
          if (!body.deliveredAt) {
            allowed.deliveredAt = null;
          } else {
            const deliveredDate = new Date(`${String(body.deliveredAt).trim()}T12:00:00`);
            if (Number.isNaN(deliveredDate.getTime())) return jsonError(res, 400, "Invalid delivered date.");
            allowed.deliveredAt = Timestamp.fromDate(deliveredDate);
          }
        }
        if (Object.prototype.hasOwnProperty.call(body, "shippingDate")) {
          if (!body.shippingDate) {
            allowed.shippingDate = null;
          } else {
            const shippingDate = new Date(`${String(body.shippingDate).trim()}T12:00:00`);
            if (Number.isNaN(shippingDate.getTime())) return jsonError(res, 400, "Invalid shipping date.");
            allowed.shippingDate = Timestamp.fromDate(shippingDate);
          }
        }
        if (body.notes != null) allowed.notes = String(body.notes).slice(0, 5000);
        if (Object.prototype.hasOwnProperty.call(body, "boxNowPaymentMode")) {
          const paymentMode = String(body.boxNowPaymentMode || "").trim();
          allowed.boxNowPaymentMode = ["prepaid", "cod"].includes(paymentMode) ? paymentMode : null;
        }
        if (Object.prototype.hasOwnProperty.call(body, "boxNowCompartmentSize")) {
          const compartmentSize = Number(body.boxNowCompartmentSize || 0);
          allowed.boxNowCompartmentSize = [2, 3].includes(compartmentSize) ? compartmentSize : null;
        }
        if (Object.prototype.hasOwnProperty.call(body, "boxNowCodAmountCents")) {
          allowed.boxNowCodAmountCents = Math.max(0, Math.round(Number(body.boxNowCodAmountCents || 0)));
        }
        if (body.stripePaymentLink != null || body.paymentLink != null) {
          const paymentLink = sanitizeStripePaymentLink(body.stripePaymentLink || body.paymentLink || "");
          allowed.stripePaymentLink = paymentLink;
          allowed.paymentLink = paymentLink;
          allowed.metadata = {
            ...(existingOrder.metadata || {}),
            stripePaymentLink: paymentLink,
          };
        }
        if (body.shipping && typeof body.shipping === "object") {
          allowed.shipping = body.shipping;
        }
        if (Object.prototype.hasOwnProperty.call(body, "items")) {
          if (normalizeOrderStatus(existingOrder.fulfillmentStatus || "new") !== "new") {
            return jsonError(res, 400, "Products can only be edited while fulfillment is New.");
          }
          if (existingOrder.boxNowShipment?.deliveryRequestId) {
            return jsonError(res, 400, "Products cannot be edited after BOX NOW delivery has been created.");
          }
          const productsMap = await getProductsMap({ includeInactive: true });
          const nextItems = orderItemsFromCart(Array.isArray(body.items) ? body.items : [], productsMap, existingOrder.stripeMode || "test", { allowInactive: true });
          if (!nextItems.length) return jsonError(res, 400, "Add at least one product.");
          const amountSubtotal = orderItemsSubtotal({ items: nextItems });
          const amountShipping = Math.max(0, Number(existingOrder.amountShipping || existingOrder.acsFee?.amount || existingOrder.boxnowFee?.amount || 0));
          const existingPricing = orderPricing(existingOrder);
          const amountDiscount = Math.max(0, Number(existingOrder.amountDiscount || existingPricing.discount || 0));
          const amountTotal = Math.max(0, amountSubtotal + amountShipping - amountDiscount);
          allowed.items = nextItems;
          allowed.amountSubtotal = amountSubtotal;
          allowed.amountShipping = amountShipping;
          allowed.amountDiscount = amountDiscount;
          allowed.amountTotal = amountTotal;
          allowed.amountDue = amountTotal;
          allowed.manualPricingOverride = false;
        }
        if (body.trackingNumber != null || body.trackingUrl != null) {
          const acsVoucherNo = String(existingOrder.acsShipment?.voucherNo || "").trim();
          allowed.shipping = {
            ...(allowed.shipping || {}),
            trackingNumber: String(body.trackingNumber || acsVoucherNo || "").trim(),
            trackingUrl: String(body.trackingUrl || (acsVoucherNo ? acsTrackingUrlForVoucher(acsVoucherNo) : "")).trim(),
          };
        }
        allowed.updatedAt = now();
        allowed.updatedBy = adminUser.uid;

        const fulfillmentWillChange = (
          allowed.fulfillmentStatus != null &&
          normalizeOrderStatus(allowed.fulfillmentStatus) !== normalizeOrderStatus(previousFulfillmentStatus)
        );
        if (
          fulfillmentWillChange &&
          normalizeOrderStatus(allowed.fulfillmentStatus) === "delivered" &&
          !allowed.deliveredAt &&
          !existingOrder.deliveredAt
        ) {
          allowed.deliveredAt = now();
        }
        if (fulfillmentWillChange && body.sendFulfillmentEmail === true) {
          const fulfillmentKey = normalizeOrderStatus(allowed.fulfillmentStatus);
          const settings = await getOrderEmailSettings();
          const template = settings.templates.find(item => item.enabled !== false && item.templateContext !== "customer" && item.fulfillmentKey === fulfillmentKey);
          const content = template ? templateContentForLanguage(template, existingOrder.language || existingOrder.locale || "en") : null;
          const orderCouponCode = normalizeCouponCode(existingOrder.couponCode || existingOrder.coupon || existingOrder.metadata?.couponCode || existingOrder.metadata?.coupon || "");
          if (content && containsCouponPlaceholder(content.body) && !orderCouponCode) {
            return jsonError(res, 400, "This fulfillment template uses {coupon}, but the order has no coupon code. Remove the placeholder before sending.");
          }
          if (content && /\{\s*shippingDate\s*\}/i.test(`${content.subject}\n${content.body}`)) {
            const candidateShippingDate = allowed.shippingDate || existingOrder.shippingDate || existingOrder.estimatedShippingDate || existingOrder.shipping?.shippingDate;
            if (!formatOrderShippingDate(candidateShippingDate, existingOrder.language || existingOrder.locale || "en")) {
              return jsonError(res, 400, "Add the upcoming shipping date before sending this fulfillment email.");
            }
          }
        }

        const inventoryNeedsRereservation = Array.isArray(allowed.items) && String(existingOrder.inventoryState || "") === "reserved";
        if (inventoryNeedsRereservation) await transitionOrderInventory(id, "released", adminUser.uid);
        await orderRef.set(allowed, { merge: true });

        let inventoryUpdate = { skipped: true, reason: "no_inventory_transition" };
        const nextFulfillment = normalizeOrderStatus(allowed.fulfillmentStatus ?? existingOrder.fulfillmentStatus ?? "new");
        const nextOrderStatus = String(allowed.status ?? existingOrder.status ?? "").trim().toLowerCase();
        if (nextOrderStatus === "cancelled" || nextFulfillment === "cancelled") {
          inventoryUpdate = await transitionOrderInventory(id, "released", adminUser.uid);
        } else if (["packed", "shipped", "delivered"].includes(nextFulfillment)) {
          inventoryUpdate = await transitionOrderInventory(id, "consumed", adminUser.uid);
        } else if (
          ["paid", "cash_on_delivery_pending"].includes(String(allowed.paymentStatus ?? existingOrder.paymentStatus ?? "").trim().toLowerCase()) &&
          (String(existingOrder.inventoryState || "none") === "none" || inventoryNeedsRereservation)
        ) {
          inventoryUpdate = await transitionOrderInventory(id, "reserved", adminUser.uid);
        }

        let statusEmail = { skipped: true, reason: "fulfillment_not_updated" };
        if (fulfillmentWillChange) {
          if (body.sendFulfillmentEmail === true) {
            const mergedShipping = {
              ...(existingOrder.shipping || {}),
              ...(allowed.shipping || {}),
            };
            const updatedOrder = {
              ...existingOrder,
              ...allowed,
              id,
              shipping: mergedShipping,
            };
            try {
              statusEmail = await sendOrderStatusEmailOnce(updatedOrder, previousFulfillmentStatus);
            } catch (err) {
              logger.error("Order fulfillment email failed", {
                orderId: id,
                fulfillmentStatus: allowed.fulfillmentStatus,
                error: err.message || "Email failed",
              });
              statusEmail = { failed: true, error: err.message || "Email failed" };
            }
          } else {
            statusEmail = { skipped: true, reason: "email_not_requested" };
          }
        }

        return res.json({ ok: true, statusEmail, inventoryUpdate });
      }

      if (req.method === "DELETE") {
        const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
        const requestedIds = Array.isArray(body.ids) ? body.ids : [];
        const ids = [...new Set(requestedIds.map(value => String(value || "").trim()).filter(Boolean))];
        if (ids.length) {
          if (ids.length > 500) return jsonError(res, 400, "Delete at most 500 orders at a time");
          const refs = ids.map(id => db.collection("orders").doc(id));
          const snapshots = await db.getAll(...refs);
          for (const snap of snapshots.filter(item => item.exists)) {
            if (String(snap.data()?.inventoryState || "") === "reserved") {
              await transitionOrderInventory(snap.id, "released", adminUser.uid);
            }
          }
          const existingRefs = snapshots.filter(snap => snap.exists).map(snap => snap.ref);
          for (let offset = 0; offset < existingRefs.length; offset += 450) {
            const batch = db.batch();
            existingRefs.slice(offset, offset + 450).forEach(ref => batch.delete(ref));
            await batch.commit();
          }
	          await Promise.allSettled(snapshots.filter(snap => snap.exists && snap.data()?.invoiceReceiptPdf?.path).map(snap => {
	            const document = snap.data().invoiceReceiptPdf;
	            return getStorage().bucket(document.bucket || FIREBASE_STORAGE_BUCKET).file(document.path).delete({ ignoreNotFound: true });
	          }));
          const deletedIds = existingRefs.map(ref => ref.id);
          logger.info("Admin bulk deleted orders", {
            requested: ids.length,
            deleted: deletedIds.length,
            orderIds: deletedIds,
            adminUid: adminUser.uid,
            adminEmail: adminUser.email || "",
          });
          return res.json({ ok: true, requested: ids.length, deleted: deletedIds.length, deletedIds });
        }
        const id = String(req.query.id || body.id || "").trim();
        if (!id) return jsonError(res, 400, "Missing order id or ids");
        const orderRef = db.collection("orders").doc(id);
        const snap = await orderRef.get();
        if (!snap.exists) return jsonError(res, 404, "Order not found");
        if (String(snap.data()?.inventoryState || "") === "reserved") {
          await transitionOrderInventory(id, "released", adminUser.uid);
        }
        await orderRef.delete();
	        const attachedDocument = snap.data()?.invoiceReceiptPdf || {};
	        if (attachedDocument.path) {
	          await getStorage().bucket(attachedDocument.bucket || FIREBASE_STORAGE_BUCKET).file(attachedDocument.path).delete({ ignoreNotFound: true })
	            .catch(err => logger.warn("Deleted order PDF cleanup failed", { orderId: id, message: err.message || "Delete failed" }));
	        }
        logger.info("Admin deleted order", {
          orderId: id,
          adminUid: adminUser.uid,
          adminEmail: adminUser.email || "",
        });
        return res.json({ ok: true });
      }

      return jsonError(res, 405, "Use GET, POST, PATCH, or DELETE");
    } catch (err) {
      return adminError(res, err);
    }
  }
);

exports.contact = onRequest(
  {
    region: "europe-west1",
    invoker: "public",
    cors: ALLOWED_ORIGIN_LIST,
    secrets: [SMTP_USER, SMTP_PASS, ORDER_NOTIFICATION_FROM],
  },
  async (req, res) => {
    try {
      if (req.method === "OPTIONS") return res.status(204).end();
      if (req.method !== "POST") return jsonError(res, 405, "Use POST to send a message.");
      const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
      if (String(body.website || "").trim()) return res.json({ ok: true });
      const name = String(body.name || "").trim().slice(0, 180);
      const email = normalizedEmail(body.email || "");
      const message = String(body.message || "").trim().slice(0, 5000);
      const language = String(body.language || "en").toLowerCase() === "el" ? "el" : "en";
      if (!name) return jsonError(res, 400, "Enter your name.");
      if (!validEmailAddress(email)) return jsonError(res, 400, "Enter a valid email address.");
      if (message.length < 10) return jsonError(res, 400, "Enter a message of at least 10 characters.");
      const subject = `GRUBZ website contact: ${name}`;
      const text = [
        `Name: ${name}`,
        `Email: ${email}`,
        `Language: ${language}`,
        "",
        message,
      ].join("\n");
      const html = `
        <h2>GRUBZ website contact</h2>
        <p><strong>Name:</strong> ${escapeHtml(name)}<br>
        <strong>Email:</strong> <a href="mailto:${escapeHtml(email)}">${escapeHtml(email)}</a><br>
        <strong>Language:</strong> ${escapeHtml(language)}</p>
        <p style="white-space:pre-wrap">${escapeHtml(message)}</p>
      `;
      const result = await sendEmail({
        to: await systemNotificationRecipientEmail(),
        from: secretValue(ORDER_NOTIFICATION_FROM, defaultNotificationFrom()),
        subject,
        text,
        html,
      });
      if (result.skipped) throw Object.assign(new Error(result.reason || "Email delivery is unavailable."), { status: 503 });
      return res.json({ ok: true });
    } catch (err) {
      logger.error("Contact form failed", { error: err.message || "Contact form failed" });
      return jsonError(res, Number(err.status || 400), err.message || "Message could not be sent.");
    }
  }
);

exports.newsletter = onRequest(
  {
    region: "europe-west1",
    invoker: "public",
    cors: ALLOWED_ORIGIN_LIST,
  },
  async (req, res) => {
    try {
      if (req.method === "OPTIONS") return res.status(204).end();
      if (req.method === "GET" && String(req.query.action || "") === "unsubscribe") {
        const publicBaseUrl = newsletterPublicBaseUrl(req);
        const token = String(req.query.token || "").trim();
        if (!token) return res.redirect(302, `${publicBaseUrl}/?newsletter=invalid#newsletter`);
        const snap = await db.collection(NEWSLETTER_SUBSCRIBERS_COLLECTION)
          .where("unsubscribeToken", "==", token)
          .limit(1)
          .get();
        if (snap.empty) return res.redirect(302, `${publicBaseUrl}/?newsletter=invalid#newsletter`);
        await snap.docs[0].ref.set({
          status: "unsubscribed",
          unsubscribedAt: now(),
          updatedAt: now(),
        }, { merge: true });
        return res.redirect(302, `${publicBaseUrl}/?newsletter=unsubscribed#newsletter`);
      }
      if (req.method !== "POST") return jsonError(res, 405, "Use POST to subscribe.");
      const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
      const action = String(body.action || "subscribe").trim().toLowerCase();
      const email = normalizedEmail(body.email || "");
      if (!validEmailAddress(email)) return jsonError(res, 400, "Enter a valid email address.");
      const ref = db.collection(NEWSLETTER_SUBSCRIBERS_COLLECTION).doc(newsletterSubscriberId(email));
      const existingSnap = await ref.get();
      const existing = existingSnap.exists ? existingSnap.data() : {};
      if (action === "unsubscribe") {
        await ref.set({
          email,
          status: "unsubscribed",
          unsubscribedAt: now(),
          updatedAt: now(),
        }, { merge: true });
        return res.json({ ok: true, status: "unsubscribed" });
      }
      const language = String(body.language || "en").toLowerCase() === "el" ? "el" : "en";
      await ref.set({
        email,
        emailLower: email,
        name: String(body.name || "").trim().slice(0, 180),
        language,
        status: "subscribed",
        source: String(body.source || "storefront_footer").trim().slice(0, 120),
        consentText: String(body.consentText || "").trim().slice(0, 500),
        consentVersion: "2026-07-27",
        unsubscribeToken: existing.unsubscribeToken || randomUUID(),
        subscribedAt: now(),
        unsubscribedAt: null,
        createdAt: existing.createdAt || now(),
        updatedAt: now(),
      }, { merge: true });
      return res.json({ ok: true, status: "subscribed" });
    } catch (err) {
      logger.error("Newsletter request failed", { error: err.message || "Newsletter request failed" });
      return jsonError(res, Number(err.status || 400), err.message || "Newsletter request failed");
    }
  }
);

exports.adminNewsletter = onRequest(
  {
    region: "europe-west1",
    invoker: "public",
    cors: ALLOWED_ORIGIN_LIST,
    timeoutSeconds: 540,
    secrets: [SMTP_USER, SMTP_PASS, ORDER_NOTIFICATION_FROM, OPENAI_API_KEY],
  },
  async (req, res) => {
    try {
      if (req.method === "OPTIONS") return res.status(204).end();
      const adminUser = await requireAdmin(req);
      if (req.method === "GET") {
        const limit = Math.min(500, Math.max(1, Number(req.query.limit || 500)));
        const snap = await db.collection(NEWSLETTER_SUBSCRIBERS_COLLECTION).limit(limit).get();
        const subscribers = snap.docs
          .map(publicNewsletterSubscriber)
          .sort((a, b) => millisFromTimestamp(b.subscribedAt) - millisFromTimestamp(a.subscribedAt));
        const ideasSnap = await db.collection(NEWSLETTER_IDEAS_COLLECTION).limit(50).get();
        const ideas = ideasSnap.docs
          .map(doc => ({ id: doc.id, ...(doc.data() || {}) }))
          .sort((a, b) => millisFromTimestamp(b.createdAt) - millisFromTimestamp(a.createdAt))
          .slice(0, 20);
        return res.json({ subscribers, ideas });
      }
      if (req.method === "POST") {
        const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
        if (body.action === "send" || body.action === "test") {
          const result = await sendNewsletter({
            adminUser,
            subject: body.subject,
            body: body.body,
            bodyHtml: body.bodyHtml,
            coupon: body.coupon,
            language: body.language,
            backgroundColor: body.backgroundColor,
            testOnly: body.action === "test",
            confirmDuplicate: body.confirmDuplicate === true,
            publicBaseUrl: newsletterPublicBaseUrl(req),
            image: body.image || {},
          });
          return res.json(result);
        }
        if (body.action === "generateIdeas") {
          const apiKey = String(OPENAI_API_KEY.value() || "").trim();
          if (!apiKey) return jsonError(res, 503, "OpenAI is not configured.");
          const language = body.language === "el" ? "el" : "en";
          const focus = String(body.focus || "").trim().slice(0, 500);
          const [productsMap, recentSends] = await Promise.all([
            getProductsMap(),
            db.collection(NEWSLETTER_SENDS_COLLECTION).orderBy("createdAt", "desc").limit(12).get(),
          ]);
          const products = Object.values(productsMap).map(product => ({
            name: language === "el" ? (product.nameEl || product.name) : product.name,
            description: language === "el" ? (product.descriptionEl || product.description) : product.description,
            price: Number.isFinite(Number(product.amount)) ? `${(Number(product.amount) / 100).toFixed(2)} EUR` : "",
          }));
          const recentSubjects = recentSends.docs
            .map(doc => String((doc.data() || {}).subject || "").trim())
            .filter(Boolean);
          const client = new OpenAI({ apiKey });
          const response = await client.responses.create({
            model: DEFAULT_CHATBOT_SETTINGS.model,
            instructions: [
              "You are the newsletter ideas agent for GRUBZ, a Greek ecommerce brand selling dried black soldier fly larvae and frass products.",
              `Write in ${language === "el" ? "Greek" : "English"}.`,
              "Return only valid JSON: an array of exactly 4 objects with keys title, subject, body, and reason.",
              "Each idea must be distinct, genuinely useful, accurate, warm, concise, and ready to edit as an email.",
              "Start body with {greeting}. Include {grubz_url} naturally as the call-to-action URL. Do not add an unsubscribe footer; the system adds it.",
              "Do not invent discounts, research claims, product facts, availability, prices, or guarantees. Use only the supplied product facts.",
              "Avoid repeating recent newsletter subjects. Do not use markdown code fences.",
            ].join("\n"),
            input: JSON.stringify({ focus: focus || "Choose timely, helpful topics for GRUBZ customers.", products, recentSubjects }),
            max_output_tokens: 2400,
            store: false,
          });
          let raw = responseTextFromOpenAI(response).trim();
          raw = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
          let generated;
          try {
            generated = JSON.parse(raw);
          } catch (error) {
            logger.error("Newsletter ideas JSON parse failed", { error: error.message, raw: raw.slice(0, 1000) });
            return jsonError(res, 502, "The ideas agent returned an invalid response. Please try again.");
          }
          if (!Array.isArray(generated)) return jsonError(res, 502, "The ideas agent returned an invalid response. Please try again.");
          const ideas = [];
          for (const item of generated.slice(0, 6)) {
            const idea = {
              title: String(item.title || "").trim().slice(0, 180),
              subject: String(item.subject || "").trim().slice(0, 180),
              body: String(item.body || "").trim().slice(0, 12000),
              reason: String(item.reason || "").trim().slice(0, 500),
            };
            if (!idea.title || !idea.subject || !idea.body) continue;
            const ref = db.collection(NEWSLETTER_IDEAS_COLLECTION).doc();
            const stored = { ...idea, language, focus, status: "available", createdAt: now(), createdBy: adminUser.uid || "" };
            await ref.set(stored);
            ideas.push({ id: ref.id, ...stored });
          }
          if (!ideas.length) return jsonError(res, 502, "The ideas agent did not produce usable ideas. Please try again.");
          return res.json({ ok: true, ideas, model: response.model || DEFAULT_CHATBOT_SETTINGS.model });
        }
        if (body.action === "useIdea") {
          const id = String(body.id || "").trim();
          if (!id) return jsonError(res, 400, "Missing newsletter idea.");
          await db.collection(NEWSLETTER_IDEAS_COLLECTION).doc(id).set({
            status: "used",
            usedAt: now(),
            usedBy: adminUser.uid || "",
          }, { merge: true });
          return res.json({ ok: true });
        }
        if (body.action === "translateIdea") {
          const apiKey = String(OPENAI_API_KEY.value() || "").trim();
          if (!apiKey) return jsonError(res, 503, "OpenAI is not configured.");
          const id = String(body.id || "").trim();
          if (!id) return jsonError(res, 400, "Missing newsletter idea.");
          const sourceSnap = await db.collection(NEWSLETTER_IDEAS_COLLECTION).doc(id).get();
          if (!sourceSnap.exists) return jsonError(res, 404, "Newsletter idea not found.");
          const source = sourceSnap.data() || {};
          if (source.language === "el") return jsonError(res, 400, "This newsletter idea is already in Greek.");
          const client = new OpenAI({ apiKey });
          const response = await client.responses.create({
            model: DEFAULT_CHATBOT_SETTINGS.model,
            instructions: [
              "Translate this GRUBZ newsletter idea into natural, polished Greek.",
              "Return only valid JSON with keys title, subject, body, and reason.",
              "Preserve every placeholder exactly, including {greeting}, {customerName}, {customerEmail}, {grubz_url}, and {unsubscribe_url}.",
              "Preserve meaning, tone, paragraph structure, product names, URLs, quantities, and facts. Do not add claims or offers.",
              "Do not use markdown code fences.",
            ].join("\n"),
            input: JSON.stringify({ title: source.title || "", subject: source.subject || "", body: source.body || "", reason: source.reason || "" }),
            max_output_tokens: 1800,
            store: false,
          });
          let raw = responseTextFromOpenAI(response).trim();
          raw = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
          let translated;
          try {
            translated = JSON.parse(raw);
          } catch (error) {
            logger.error("Newsletter idea translation JSON parse failed", { error: error.message, raw: raw.slice(0, 1000) });
            return jsonError(res, 502, "The ideas agent returned an invalid translation. Please try again.");
          }
          const idea = {
            title: String(translated.title || "").trim().slice(0, 180),
            subject: String(translated.subject || "").trim().slice(0, 180),
            body: String(translated.body || "").trim().slice(0, 12000),
            reason: String(translated.reason || "").trim().slice(0, 500),
          };
          if (!idea.title || !idea.subject || !idea.body) return jsonError(res, 502, "The ideas agent returned an incomplete translation. Please try again.");
          const ref = db.collection(NEWSLETTER_IDEAS_COLLECTION).doc();
          const stored = {
            ...idea,
            language: "el",
            focus: source.focus || "",
            sourceIdeaId: id,
            status: "available",
            createdAt: now(),
            createdBy: adminUser.uid || "",
          };
          await ref.set(stored);
          await sourceSnap.ref.set({ greekIdeaId: ref.id, updatedAt: now() }, { merge: true });
          return res.json({ ok: true, idea: { id: ref.id, ...stored }, model: response.model || DEFAULT_CHATBOT_SETTINGS.model });
        }
        return jsonError(res, 400, "Unknown newsletter action.");
      }
      if (req.method === "PATCH") {
        const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
        const id = String(body.id || "").trim();
        if (!/^[a-f0-9]{64}$/.test(id)) return jsonError(res, 400, "Invalid subscriber.");
        if (body.status !== "unsubscribed") return jsonError(res, 400, "Subscribers must opt in again from the storefront.");
        const status = "unsubscribed";
        await db.collection(NEWSLETTER_SUBSCRIBERS_COLLECTION).doc(id).set({
          status,
          unsubscribedAt: now(),
          updatedAt: now(),
          updatedBy: adminUser.uid || "",
        }, { merge: true });
        return res.json({ ok: true, status });
      }
      return jsonError(res, 405, "Use GET, POST, or PATCH.");
    } catch (err) {
      return adminError(res, err);
    }
  }
);

function emailHistoryTime(record = {}) {
  return record.sentAt || record.updatedAt || record.scheduledAt || record.createdAt || null;
}

function emailHistoryMillis(record = {}) {
  return millisFromTimestamp(emailHistoryTime(record));
}

exports.adminEmailHistory = onRequest(
  {
    region: "europe-west1",
    invoker: "public",
    cors: ALLOWED_ORIGIN_LIST,
  },
  async (req, res) => {
    try {
      if (req.method === "OPTIONS") return res.status(204).end();
      await requireAdmin(req);
      if (req.method !== "GET") return jsonError(res, 405, "Use GET.");
      const limit = Math.min(1000, Math.max(1, Number(req.query.limit || 500)));
      const [orderSnap, bulkSnap, newsletterSnap, scheduledSnap] = await Promise.all([
        db.collection("orderNotifications").orderBy("createdAt", "desc").limit(limit).get(),
        db.collection("bulkCustomerEmails").orderBy("createdAt", "desc").limit(100).get(),
        db.collection(NEWSLETTER_SENDS_COLLECTION).orderBy("createdAt", "desc").limit(100).get(),
        db.collection(SCHEDULED_ORDER_EMAILS_COLLECTION).orderBy("createdAt", "desc").limit(100).get(),
      ]);
      const rows = [];
      for (const doc of orderSnap.docs) {
        const item = doc.data() || {};
        // BOX NOW's idempotency claim is an internal audit record. The actual
        // order_fulfillment notification below is the single customer email.
        if (!isVisibleOrderEmailHistoryRecord(item)) continue;
        const recipient = normalizedEmail(item.recipientEmail || item.customerEmail || item.result?.accepted?.[0] || "");
        if (!recipient) continue;
        rows.push({
          id: doc.id,
          source: "order",
          type: item.type || "order_email",
          subject: item.subject || "",
          bodyText: item.bodyText || item.text || "",
          bodyHtml: item.bodyHtml || item.html || "",
          recipient,
          orderId: item.orderId || "",
          orderNumber: item.orderNumber || "",
          status: item.status || "unknown",
          messageId: item.result?.messageId || "",
          sentAt: emailHistoryTime(item),
        });
      }
      const expandBatch = (snap, source, fallbackType) => {
        for (const doc of snap.docs) {
          const item = doc.data() || {};
          const results = Array.isArray(item.results) ? item.results : [];
          for (const result of results) {
            rows.push({
              id: `${doc.id}:${normalizedEmail(result.email || result.deliveredTo || "")}`,
              sendId: doc.id,
              source,
              type: fallbackType,
              subject: item.subject || "",
              bodyText: item.bodyText || item.text || item.body || "",
              bodyHtml: item.bodyHtml || item.html || "",
              recipient: normalizedEmail(result.email || result.deliveredTo || ""),
              orderId: "",
              orderNumber: "",
              status: result.ok ? "sent" : result.skipped ? "skipped" : "failed",
              messageId: result.messageId || "",
              error: result.error || result.reason || "",
              sentAt: item.sentAt || item.updatedAt || item.createdAt || null,
            });
          }
        }
      };
      expandBatch(bulkSnap, "bulk", "customer_email");
      expandBatch(newsletterSnap, "newsletter", "newsletter");
      for (const doc of scheduledSnap.docs) {
        const item = doc.data() || {};
        if (item.status === "sent") continue;
        rows.push({
          id: doc.id,
          source: "scheduled",
          type: item.type || "scheduled_email",
          subject: "",
          bodyText: item.bodyText || item.text || item.body || "",
          bodyHtml: item.bodyHtml || item.html || "",
          recipient: "",
          orderId: item.orderId || "",
          orderNumber: item.orderNumber || "",
          status: item.status,
          messageId: "",
          error: item.error || "",
          scheduledAt: item.scheduledAt || null,
          sentAt: item.scheduledAt || item.createdAt || null,
        });
      }
      const reconstructableRows = rows.filter(row => !row.bodyText && !row.bodyHtml && row.type === "customer_purchase_complete" && row.orderId);
      const orderCache = new Map();
      for (const row of reconstructableRows) {
        if (!orderCache.has(row.orderId)) {
          const orderSnap = await db.collection("orders").doc(row.orderId).get();
          orderCache.set(row.orderId, orderSnap.exists ? { id: orderSnap.id, ...orderSnap.data() } : null);
        }
        const order = orderCache.get(row.orderId);
        if (!order) continue;
        const message = buildCustomerSuccessNotification(order);
        row.bodyText = message.text || "";
        row.bodyHtml = message.html || "";
        row.bodyReconstructed = true;
      }
      rows.sort((a, b) => emailHistoryMillis(b) - emailHistoryMillis(a));
      return res.json({ emails: rows.slice(0, limit) });
    } catch (err) {
      return adminError(res, err);
    }
  }
);

async function deleteQueryDocuments(query) {
  const snap = await query.get();
  if (snap.empty) return 0;
  for (let offset = 0; offset < snap.docs.length; offset += 400) {
    const batch = db.batch();
    snap.docs.slice(offset, offset + 400).forEach(doc => batch.delete(doc.ref));
    await batch.commit();
  }
  return snap.size;
}

async function scrubCustomerFromBatchEmailHistory(collectionName, email) {
  if (!email) return 0;
  const snap = await db.collection(collectionName).orderBy("createdAt", "desc").limit(500).get();
  let changed = 0;
  for (const doc of snap.docs) {
    const data = doc.data() || {};
    const results = Array.isArray(data.results) ? data.results : [];
    const recipients = Array.isArray(data.recipients) ? data.recipients : [];
    const nextResults = results.filter(item => normalizedEmail(item?.email || item?.deliveredTo || "") !== email);
    const nextRecipients = recipients.filter(item => normalizedEmail(item?.email || item || "") !== email);
    if (nextResults.length === results.length && nextRecipients.length === recipients.length) continue;
    const update = { updatedAt: now() };
    if (Array.isArray(data.results)) update.results = nextResults;
    if (Array.isArray(data.recipients)) update.recipients = nextRecipients;
    await doc.ref.set(update, { merge: true });
    changed += 1;
  }
  return changed;
}

async function deleteCustomerCompletely({ uid, email, adminUser }) {
  if (!uid || uid === "guest" || uid.includes("/")) throw Object.assign(new Error("Choose a registered customer."), { status: 400 });
  if (uid === adminUser.uid) throw Object.assign(new Error("You cannot delete your own administrator account."), { status: 400 });
  const emailKey = normalizedEmail(email || "");
  const userRef = db.collection("users").doc(uid);
  const userSnap = await userRef.get();
  const storedUser = userSnap.exists ? userSnap.data() || {} : {};
  const resolvedEmail = emailKey || normalizedEmail(storedUser.email || storedUser.emailLower || "");

  const orderDocs = new Map();
  const uidOrders = await db.collection("orders").where("uid", "==", uid).get();
  uidOrders.docs.forEach(doc => orderDocs.set(doc.id, doc));
  if (resolvedEmail) {
    const emailOrders = await db.collection("orders").where("customer.email", "==", resolvedEmail).get();
    emailOrders.docs.forEach(doc => orderDocs.set(doc.id, doc));
  }

  const anonymizedAt = now();
  const orderIds = [];
  for (const doc of orderDocs.values()) {
    const order = doc.data() || {};
    const shipping = order.shipping && typeof order.shipping === "object" ? order.shipping : {};
    const metadata = order.metadata && typeof order.metadata === "object" ? order.metadata : {};
    await doc.ref.set({
      uid: "",
      customer: { uid: "", email: "", name: "Deleted customer", phone: "" },
      shipping: {
        ...shipping,
        name: "",
        phone: "",
        email: "",
        addressLine1: "",
        line1: "",
        addressLine2: "",
        line2: "",
        city: "",
        region: "",
        postal: "",
        postalCode: "",
      },
      metadata: {
        ...metadata,
        uid: "deleted",
        shippingName: "",
        shippingPhone: "",
      },
      customerDeleted: true,
      customerDeletedAt: anonymizedAt,
      customerDeletedBy: adminUser.uid,
      updatedAt: anonymizedAt,
    }, { merge: true });
    orderIds.push(doc.id);
  }

  let deletedRelatedRecords = 0;
  if (resolvedEmail) {
    const emailQueries = [
      db.collection(MARKETING_LEADS_COLLECTION).where("email", "==", resolvedEmail),
      db.collection(ABANDONED_CARTS_COLLECTION).where("email", "==", resolvedEmail),
      db.collection(ORDER_FEEDBACK_COLLECTION).where("customerEmail", "==", resolvedEmail),
      db.collection("orderNotifications").where("recipientEmail", "==", resolvedEmail),
      db.collection("orderNotifications").where("customerEmail", "==", resolvedEmail),
    ];
    for (const query of emailQueries) deletedRelatedRecords += await deleteQueryDocuments(query);
    await Promise.all([
      db.collection(NEWSLETTER_SUBSCRIBERS_COLLECTION).doc(newsletterSubscriberId(resolvedEmail)).delete(),
      db.collection(EMAIL_RESERVATIONS_COLLECTION).doc(emailReservationDocId(resolvedEmail)).delete(),
    ]);
    deletedRelatedRecords += await scrubCustomerFromBatchEmailHistory("bulkCustomerEmails", resolvedEmail);
    deletedRelatedRecords += await scrubCustomerFromBatchEmailHistory(NEWSLETTER_SENDS_COLLECTION, resolvedEmail);
  }
  for (const orderId of orderIds) {
    deletedRelatedRecords += await deleteQueryDocuments(db.collection("orderNotifications").where("orderId", "==", orderId));
    deletedRelatedRecords += await deleteQueryDocuments(db.collection(SCHEDULED_ORDER_EMAILS_COLLECTION).where("orderId", "==", orderId));
  }

  const collaborationId = String(storedUser.collaborationId || "").trim();
  if (collaborationId && !collaborationId.includes("/")) {
    const collaborationRef = db.collection(COLLABORATIONS_COLLECTION).doc(collaborationId);
    const collaborationSnap = await collaborationRef.get();
    if (collaborationSnap.exists && collaborationSnap.data()?.customerKey === `uid:${uid}`) {
      await collaborationRef.set({ customerKey: "", updatedAt: now(), updatedBy: adminUser.uid }, { merge: true });
    }
  }

  await userRef.delete();
  try {
    await getAdminAuth().deleteUser(uid);
  } catch (err) {
    if (err?.code !== "auth/user-not-found") throw err;
  }
  logger.info("Customer fully deleted", {
    uid,
    email: resolvedEmail,
    anonymizedOrders: orderIds.length,
    deletedRelatedRecords,
    deletedBy: adminUser.uid,
  });
  return { ok: true, uid, anonymizedOrders: orderIds.length, deletedRelatedRecords };
}

exports.adminCustomers = onRequest(
  {
    region: "europe-west1",
    invoker: "public",
    cors: ALLOWED_ORIGIN_LIST,
    secrets: [
      SMTP_USER,
      SMTP_PASS,
      ORDER_NOTIFICATION_FROM,
      GOOGLE_MAPS_API_KEY,
    ],
  },
  async (req, res) => {
    try {
      if (req.method === "OPTIONS") return res.status(204).end();
      const adminUser = await requireAdmin(req);

      if (req.method === "DELETE") {
        const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
        if (String(body.confirm || "").trim() !== "DELETE") return jsonError(res, 400, "Type DELETE to confirm customer deletion.");
        const result = await deleteCustomerCompletely({
          uid: String(body.uid || "").trim(),
          email: body.email || "",
          adminUser,
        });
        return res.json(result);
      }

      if (req.method === "GET") {
        const limit = Math.min(500, Math.max(1, Number(req.query.limit || 250)));
        const orderLimit = Math.min(1000, Math.max(limit, Number(req.query.orderLimit || 500)));
        const customersByKey = new Map();
        const customersByEmail = new Map();
        const mapLocations = [];

        const usersSnap = await db.collection("users").limit(limit).get();
        for (const doc of usersSnap.docs) {
          const customer = publicCustomerFromDoc(doc);
          const emailKey = normalizedEmail(customer.email);
          const existingByEmail = emailKey ? customersByEmail.get(emailKey) : null;
          if (existingByEmail) {
            mergeCustomerProfile(existingByEmail, customer);
            customersByKey.set(customer.key, existingByEmail);
          } else {
            customersByKey.set(customer.key, customer);
            if (emailKey) customersByEmail.set(emailKey, customer);
          }
        }

        const ordersSnap = await db.collection("orders").orderBy("createdAt", "desc").limit(orderLimit).get();
        for (const doc of ordersSnap.docs) {
          const order = { id: doc.id, ...doc.data() };
          const mapLocation = publicOrderMapLocation(order);
          if (mapLocation) mapLocations.push(mapLocation);
          const orderKey = customerKeyForOrder(order);
          if (!orderKey) continue;
          const email = String(order.customer?.email || "").trim().toLowerCase();
          const existingByEmail = email ? customersByEmail.get(email) : null;
          const customer = existingByEmail || customersByKey.get(orderKey) || {
            key: orderKey,
            uid: orderKey.startsWith("uid:") ? orderKey.slice(4) : "",
            email,
            name: "",
            phone: "",
            shipping: null,
            notes: "",
            tags: [],
            creatorCollaborator: false,
            collaborationId: "",
            createdAt: null,
            updatedAt: null,
            orderCount: 0,
            totalSpent: 0,
            currency: order.currency || "eur",
            lastOrderAt: null,
            lastOrderAtMs: 0,
            recentOrders: [],
          };
          mergeCustomerOrder(customer, order);
          customer.recentOrders.sort((a, b) => millisFromTimestamp(b.createdAt) - millisFromTimestamp(a.createdAt));
          customer.recentOrders = customer.recentOrders.slice(0, 8);
          customersByKey.set(customer.key, customer);
          if (customer.email) customersByEmail.set(String(customer.email).toLowerCase(), customer);
        }

        const seenCustomers = new Set();
        const customers = [...customersByKey.values()]
          .filter(customer => {
            if (seenCustomers.has(customer)) return false;
            seenCustomers.add(customer);
            return true;
          })
          .map(customer => {
            const { lastOrderAtMs, ...publicCustomer } = customer;
            return publicCustomer;
          })
          .sort((a, b) => {
            const lastOrderDiff = millisFromTimestamp(b.lastOrderAt) - millisFromTimestamp(a.lastOrderAt);
            if (lastOrderDiff) return lastOrderDiff;
            return String(a.email || a.name || a.uid).localeCompare(String(b.email || b.name || b.uid));
          });

        return res.json({ customers, mapLocations, googleMapsApiKey: GOOGLE_MAPS_API_KEY.value() });
      }

      if (req.method === "PATCH" || req.method === "POST") {
        const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
        if (req.method === "POST" && body.action === "sendEmail") {
          const result = await sendBulkCustomerEmail({
            adminUser,
            recipients: body.recipients || [],
            subject: body.subject,
            body: body.body,
            coupon: body.coupon || body.couponCode || "",
            language: body.language || "",
          });
          return res.json(result);
        }
        if (req.method === "POST" && body.action === "sendTestEmail") {
          const result = await sendBulkCustomerEmail({
            adminUser,
            recipients: body.recipients || [],
            subject: body.subject,
            body: body.body,
            coupon: body.coupon || body.couponCode || "",
            language: body.language || "",
            testOnly: true,
          });
          return res.json(result);
        }
        if (req.method === "POST" && body.action === "sendGoogleReviewRewards") {
          return res.json(await sendGoogleReviewRewards({ adminUser, orderIds: body.orderIds || [] }));
        }

	        const uid = String(body.uid || "").trim();
	        if (!uid || uid === "guest") return jsonError(res, 400, "Choose a registered customer.");
	        const name = body.name == null ? null : String(body.name || "").trim().slice(0, 180);
	        const email = body.email == null ? null : normalizedEmail(body.email || "");
	        const phone = body.phone == null ? null : String(body.phone || "").trim().slice(0, 80);
	        const notes = body.notes == null ? null : String(body.notes).slice(0, 5000);
	        const tags = Array.isArray(body.tags)
	          ? body.tags.map(tag => String(tag || "").trim()).filter(Boolean).slice(0, 20)
	          : null;
	        const shippingInput = body.shipping && typeof body.shipping === "object" ? body.shipping : null;
	        const nextCollaborationId = body.collaborationId != null ? String(body.collaborationId || "").trim() : null;
	        if (nextCollaborationId && nextCollaborationId.includes("/")) return jsonError(res, 400, "Invalid collaboration id");
	        const existingUserSnap = await db.collection("users").doc(uid).get();
	        const existingUser = existingUserSnap.exists ? existingUserSnap.data() : {};
	        const update = {
	          createdAt: existingUser.createdAt || now(),
	          updatedAt: now(),
	          updatedBy: adminUser.uid,
	        };
	        if (name != null) {
	          update.name = name;
	          update.displayName = name;
	        }
	        if (email != null) {
	          update.email = email;
	          update.emailLower = email;
	        }
	        if (phone != null) update.phone = phone;
	        if (shippingInput) {
	          const existingShipping = existingUser.shipping && typeof existingUser.shipping === "object" ? existingUser.shipping : {};
	          const existingBoxNow = existingShipping.boxNow && typeof existingShipping.boxNow === "object" ? existingShipping.boxNow : {};
	          const boxNow = shippingInput.boxNow && typeof shippingInput.boxNow === "object" ? shippingInput.boxNow : {};
	          update.shipping = {
	            ...existingShipping,
		            deliveryMethod: String(shippingInput.deliveryMethod || existingShipping.deliveryMethod || "boxnow").trim() || "boxnow",
		            name: String(shippingInput.name || "").trim().slice(0, 180),
		            phone: String(shippingInput.phone || "").trim().slice(0, 80),
		            addressLine1: String(shippingInput.addressLine1 || shippingInput.address || "").trim().slice(0, 240),
		            addressLine2: String(shippingInput.addressLine2 || "").trim().slice(0, 240),
		            postalCode: String(shippingInput.postalCode || shippingInput.zip || "").trim().slice(0, 40),
		            city: String(shippingInput.city || "").trim().slice(0, 120),
		            country: String(shippingInput.country || "").trim().slice(0, 120),
		            boxNow: {
	              ...existingBoxNow,
	              id: String(boxNow.id || "").trim().slice(0, 120),
	              name: String(boxNow.name || "").trim().slice(0, 180),
	              addressLine1: String(boxNow.addressLine1 || "").trim().slice(0, 240),
	              addressLine2: String(boxNow.addressLine2 || "").trim().slice(0, 240),
	              postalCode: String(boxNow.postalCode || "").trim().slice(0, 40),
	              lat: String(boxNow.lat || "").trim().slice(0, 80),
	              lng: String(boxNow.lng || "").trim().slice(0, 80),
	            },
	          };
	        }
	        if (notes != null) update.notes = notes;
	        if (tags) update.tags = tags;
	        if (body.creatorCollaborator != null) update.creatorCollaborator = body.creatorCollaborator === true;
	        if (nextCollaborationId != null) update.collaborationId = nextCollaborationId;
	        const previousCollaborationId = existingUser.collaborationId || "";
        await db.collection("users").doc(uid).set(update, { merge: true });
        if (previousCollaborationId && previousCollaborationId !== nextCollaborationId) {
          const previousRef = db.collection(COLLABORATIONS_COLLECTION).doc(previousCollaborationId);
          const previousSnap = await previousRef.get();
          if (previousSnap.exists && previousSnap.data()?.customerKey === `uid:${uid}`) {
            await previousRef.set({
              customerKey: "",
              updatedAt: now(),
              updatedBy: adminUser.uid,
            }, { merge: true });
          }
        }
        if (update.creatorCollaborator === true && nextCollaborationId) {
          await db.collection(COLLABORATIONS_COLLECTION).doc(nextCollaborationId).set({
            customerKey: `uid:${uid}`,
            updatedAt: now(),
            updatedBy: adminUser.uid,
          }, { merge: true });
        }
        return res.json({ ok: true });
      }

      return jsonError(res, 405, "Use GET, PATCH, POST, or DELETE");
    } catch (err) {
      return adminError(res, err);
    }
  }
);

exports.chat = onRequest(
  {
    region: "europe-west1",
    invoker: "public",
    cors: ALLOWED_ORIGIN_LIST,
    secrets: [SMTP_USER, SMTP_PASS, ORDER_NOTIFICATION_EMAIL, ORDER_NOTIFICATION_FROM],
  },
  async (req, res) => {
    try {
      if (req.method === "OPTIONS") return res.status(204).end();
      const authUser = await authUserFromBearer(req);

      if (req.method === "GET") {
        const conversationId = String(req.query.conversationId || "").trim();
        const guestId = String(req.query.guestId || "").trim();
        if (!conversationId) return jsonError(res, 400, "Missing conversation ID");
        const customer = chatCustomerFromRequest({ guestId, email:req.query.email }, authUser);
        let ref = db.collection(CHAT_CONVERSATIONS_COLLECTION).doc(conversationId);
        let snap = await ref.get();
        if (!snap.exists) {
          const replacement = await existingChatConversationForCustomer(customer);
          if (!replacement) return jsonError(res, 404, "Conversation not found");
          ref = replacement.ref;
          snap = replacement;
        }
        if (!canAccessChatConversation(snap.data() || {}, customer)) return jsonError(res, 403, "Forbidden");
        const imageMessageId = String(req.query.imageMessageId || "").trim();
        if (imageMessageId) return await sendChatImage(res, ref.id, imageMessageId);
        await ref.set({ unreadCustomer: 0, customerLastReadAt: now(), updatedAt: now() }, { merge: true });
        const updatedSnap = await ref.get();
        const messages = await chatMessagesForConversation(conversationId);
        return res.json({ conversation: publicChatConversation(updatedSnap.id, updatedSnap.data()), messages });
      }

      if (req.method === "POST") {
        const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
        const text = sanitizeChatText(body.message || body.text || "");
        const imageDataUrl = String(body.imageDataUrl || "");
        if (!text && !imageDataUrl) return jsonError(res, 400, "Message or image is required");
        const customer = chatCustomerFromRequest(body, authUser);
        if (!customer.uid && !customer.guestId) return jsonError(res, 400, "Missing guest ID");
        const requestedId = String(body.conversationId || "").trim();
        const requestedRef = requestedId ? db.collection(CHAT_CONVERSATIONS_COLLECTION).doc(requestedId) : null;
        const requestedSnap = requestedRef ? await requestedRef.get() : null;
        if (requestedSnap?.exists && !canAccessChatConversation(requestedSnap.data() || {}, customer)) {
          return jsonError(res, 403, "Forbidden");
        }
        const existingSnap = await existingChatConversationForCustomer(customer);
        const ref = existingSnap?.ref || (requestedSnap?.exists ? requestedRef : newChatConversationRef(customer));
        const snap = existingSnap || (requestedSnap?.exists ? requestedSnap : await ref.get());
        const image = imageDataUrl ? await saveChatImageToStorage({
          conversationId: ref.id,
          dataUrl: imageDataUrl,
          uploadedBy: customer.uid || customer.guestId,
        }) : null;
        const messageRef = ref.collection("messages").doc();
        const mergedCustomer = mergeChatCustomer(snap.exists ? snap.data()?.customer || {} : {}, customer);
        const conversation = {
          status: snap.exists ? snap.data()?.status || "open" : "open",
          customer: mergedCustomer,
          customerEmailNormalized: normalizedChatEmail(mergedCustomer.email),
          lastMessageText: text || "📷 Image",
          lastMessageAt: now(),
          unreadAdmin: FieldValue.increment(1),
          unreadCustomer: snap.exists ? snap.data()?.unreadCustomer || 0 : 0,
          createdAt: snap.exists ? snap.data()?.createdAt || now() : now(),
          updatedAt: now(),
        };
        await ref.set(conversation, { merge: true });
        await messageRef.set({
          conversationId: ref.id,
          sender: "customer",
          senderName: mergedCustomer.name || mergedCustomer.email || "Customer",
          text,
          image,
          createdAt: now(),
          createdBy: customer.uid || customer.guestId,
        });
        await sendCustomerChatNotificationOnce(ref.id, messageRef.id, mergedCustomer, text || "Image attached").catch(err => {
          logger.error("Customer chat email notification failed", { conversationId: ref.id, messageId: messageRef.id, error: err.message || "Email failed" });
        });
        const updatedSnap = await ref.get();
        const messages = await chatMessagesForConversation(ref.id);
        return res.json({ ok: true, conversation: publicChatConversation(ref.id, updatedSnap.data()), messages });
      }

      return jsonError(res, 405, "Use GET or POST");
    } catch (err) {
      logger.error("Chat request failed", { error: err.message || "Chat failed" });
      return jsonError(res, Number(err.status || 400), err.message || "Chat failed");
    }
  }
);

exports.adminChat = onRequest(
  {
    region: "europe-west1",
    invoker: "public",
    cors: ALLOWED_ORIGIN_LIST,
    secrets: [SMTP_USER, SMTP_PASS, ORDER_NOTIFICATION_FROM],
  },
  async (req, res) => {
    try {
      if (req.method === "OPTIONS") return res.status(204).end();
      const adminUser = await requireAdmin(req);

      if (req.method === "GET") {
	        const imageMessageId = String(req.query.imageMessageId || "").trim();
	        const imageConversationId = String(req.query.conversationId || "").trim();
	        if (imageMessageId) {
	          if (!imageConversationId) return jsonError(res, 400, "Missing conversation ID");
	          const imageConversation = await db.collection(CHAT_CONVERSATIONS_COLLECTION).doc(imageConversationId).get();
	          if (!imageConversation.exists) return jsonError(res, 404, "Conversation not found");
	          return await sendChatImage(res, imageConversationId, imageMessageId);
	        }
        const limit = Math.min(500, Math.max(1, Number(req.query.limit || 50)));
        let snap;
        try {
          snap = await db.collection(CHAT_CONVERSATIONS_COLLECTION)
            .orderBy("lastMessageAt", "desc")
            .limit(limit)
            .get();
        } catch {
          snap = await db.collection(CHAT_CONVERSATIONS_COLLECTION).limit(limit).get();
        }
        const conversations = snap.docs.map(doc => publicChatConversation(doc.id, doc.data()));
        const selectedId = String(req.query.conversationId || "").trim();
        let messages = [];
        if (selectedId) {
          messages = await chatMessagesForConversation(selectedId, 200);
          await db.collection(CHAT_CONVERSATIONS_COLLECTION).doc(selectedId).set({
            unreadAdmin: 0,
            adminLastReadAt: now(),
            updatedAt: now(),
          }, { merge: true });
        }
        return res.json({
          conversations: conversations.sort((a, b) => {
            const aSeconds = a.lastMessageAt?._seconds || a.lastMessageAt?.seconds || 0;
            const bSeconds = b.lastMessageAt?._seconds || b.lastMessageAt?.seconds || 0;
            return bSeconds - aSeconds;
          }),
          messages,
        });
      }

      if (req.method === "POST" || req.method === "PATCH") {
        const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
        if (String(body.action || "").trim() === "markAllRead") {
          const snap = await db.collection(CHAT_CONVERSATIONS_COLLECTION)
            .where("unreadAdmin", ">", 0)
            .limit(500)
            .get();
          const batch = db.batch();
          snap.docs.forEach(doc => {
            batch.set(doc.ref, {
              unreadAdmin: 0,
              adminLastReadAt: now(),
              updatedAt: now(),
              updatedBy: adminUser.uid,
            }, { merge: true });
          });
          if (!snap.empty) await batch.commit();
          return res.json({ ok: true, updated: snap.size });
        }

        if (String(body.action || "").trim() === "mergeDuplicateConversations") {
          const requestedEmail = normalizedChatEmail(body.email);
          const allSnap = await db.collection(CHAT_CONVERSATIONS_COLLECTION).limit(500).get();
          const groups = new Map();
          allSnap.docs.forEach(doc => {
            const data = doc.data() || {};
            const email = normalizedChatEmail(data.customerEmailNormalized || data.customer?.email || data.email);
            const uid = String(data.customer?.uid || data.uid || "").trim();
            const key = uid ? `uid:${uid}` : email ? `email:${email}` : "";
            if (!key || (requestedEmail && email !== requestedEmail)) return;
            if (!groups.has(key)) groups.set(key, []);
            groups.get(key).push(doc);
          });

          let mergedGroups = 0;
          let removedThreads = 0;
          let copiedMessages = 0;
          for (const docs of groups.values()) {
            if (docs.length < 2) continue;
            docs.sort((a, b) => millisFromTimestamp(b.data()?.lastMessageAt) - millisFromTimestamp(a.data()?.lastMessageAt));
            const primary = docs[0];
            const duplicates = docs.slice(1);
            let oldestCreatedAt = primary.data()?.createdAt || primary.data()?.lastMessageAt || now();
            let unreadAdmin = Math.max(0, Number(primary.data()?.unreadAdmin || 0));
            let unreadCustomer = Math.max(0, Number(primary.data()?.unreadCustomer || 0));
            let mergedCustomer = primary.data()?.customer || {};

            for (const duplicate of duplicates) {
              const duplicateData = duplicate.data() || {};
              if (millisFromTimestamp(duplicateData.createdAt) < millisFromTimestamp(oldestCreatedAt)) oldestCreatedAt = duplicateData.createdAt;
              unreadAdmin += Math.max(0, Number(duplicateData.unreadAdmin || 0));
              unreadCustomer += Math.max(0, Number(duplicateData.unreadCustomer || 0));
              mergedCustomer = mergeChatCustomer(mergedCustomer, duplicateData.customer || {});
              const messagesSnap = await duplicate.ref.collection("messages").get();
              for (let offset = 0; offset < messagesSnap.docs.length; offset += 200) {
                const batch = db.batch();
                messagesSnap.docs.slice(offset, offset + 200).forEach(message => {
                  const mergedMessageId = `merged-${createHash("sha256").update(`${duplicate.id}:${message.id}`).digest("hex").slice(0, 32)}`;
                  batch.set(primary.ref.collection("messages").doc(mergedMessageId), {
                    ...message.data(),
                    conversationId: primary.id,
                    mergedFromConversationId: duplicate.id,
                  }, { merge:true });
                  batch.delete(message.ref);
                });
                await batch.commit();
              }
              copiedMessages += messagesSnap.size;
              await duplicate.ref.delete();
              removedThreads += 1;
            }
            await primary.ref.set({
              customer: mergedCustomer,
              customerEmailNormalized: normalizedChatEmail(mergedCustomer.email),
              createdAt: oldestCreatedAt,
              unreadAdmin,
              unreadCustomer,
              updatedAt: now(),
              updatedBy: adminUser.uid,
            }, { merge:true });
            mergedGroups += 1;
          }
          logger.info("Admin merged duplicate chat conversations", { requestedEmail, mergedGroups, removedThreads, copiedMessages, adminUid:adminUser.uid || "" });
          return res.json({ ok:true, mergedGroups, removedThreads, copiedMessages });
        }

        const conversationId = String(body.conversationId || body.id || "").trim();
        if (!conversationId) return jsonError(res, 400, "Missing conversation ID");
        const ref = db.collection(CHAT_CONVERSATIONS_COLLECTION).doc(conversationId);
        const snap = await ref.get();
        if (!snap.exists) return jsonError(res, 404, "Conversation not found");

	      if (["notifyCustomer", "previewCustomerNotification"].includes(String(body.action || "").trim())) {
	        const conversation = publicChatConversation(conversationId, snap.data());
	        const recipient = String(conversation.customer?.email || "").trim().toLowerCase();
	        if (!recipient || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
	          return jsonError(res, 400, "This chat has no valid customer email address");
	        }
	        const language = body.language === "el" ? "el" : "en";
	        const subject = language === "el" ? "Έχεις ένα νέο μήνυμα από τη GRUBZ" : "You have a new message from GRUBZ";
	        const chatUrl = `${GRUBZ_URL}/${language}/#chat`;
	        const customerName = String(conversation.customer?.name || "").trim();
	        const greeting = language === "el" ? (customerName ? `Γεια σου ${customerName},` : "Γεια σου,") : (customerName ? `Hi ${customerName},` : "Hi,");
	        const messageText = language === "el" ? "Έχεις ένα νέο μήνυμα από την ομάδα της GRUBZ. Επισκέψου την ιστοσελίδα μας και άνοιξε τη συνομιλία για να το διαβάσεις και να απαντήσεις." : "You have a new message from the GRUBZ team. Visit our website and open the chat to read it and reply.";
	        const buttonText = language === "el" ? "Άνοιγμα συνομιλίας" : "Open chat";
	        const defaultBody = `${greeting}\n\n${messageText}`;
	        const bodyText = body.body == null ? defaultBody : String(body.body || "").trim().slice(0, 5000);
	        if (!bodyText) return jsonError(res, 400, "Email body is required");
	        const text = `${bodyText}\n\n${chatUrl}`;
	        const html = `<div style="white-space:pre-wrap;">${escapeHtml(bodyText)}</div><p><a href="${escapeHtml(chatUrl)}" style="display:inline-block;padding:12px 18px;border-radius:6px;background:#aa2315;color:#fff;text-decoration:none;font-weight:700;">${escapeHtml(buttonText)}</a></p>`;
	        if (String(body.action || "").trim() === "previewCustomerNotification") {
	          const from = secretValue(ORDER_NOTIFICATION_FROM, defaultNotificationFrom());
	          const formattedHtml = emailMarkdownToHtml(html);
	          const previewHtml = isInfoGrubzSender(from) || isInfoGrubzSender(secretValue(SMTP_USER)) ? appendGrubzSignatureToHtml(formattedHtml, language) : formattedHtml;
	          return res.json({ ok:true, recipient, subject:emailMarkdownToPlainText(subject), bodyText, html:previewHtml, text:appendGrubzSignatureToText(emailMarkdownToPlainText(text), language), language });
	        }
	        const notificationRef = db.collection("chatNotifications").doc();
	        await notificationRef.set({
	          type: "admin_chat_customer_notification",
	          conversationId,
	          recipient,
	          subject,
	          language,
	          status: "sending",
	          createdAt: now(),
	          createdBy: adminUser.uid,
	        });
	        try {
	          const result = await sendEmail({
	            to: recipient,
	            from: secretValue(ORDER_NOTIFICATION_FROM, defaultNotificationFrom()),
	            subject,
	            text,
	            html,
	            language,
	          });
	          await notificationRef.set({ status:result.skipped ? "skipped" : "sent", result, sentAt:result.skipped ? null : now(), updatedAt:now() }, { merge:true });
	          if (result.skipped) return jsonError(res, 503, "Email service is not configured");
	          return res.json({ ok:true, recipient });
	        } catch (err) {
	          await notificationRef.set({ status:"failed", error:String(err.message || "Email failed").slice(0, 1000), updatedAt:now() }, { merge:true });
	          throw err;
	        }
	      }

        const status = body.status == null ? "" : String(body.status || "").trim();
        const text = sanitizeChatText(body.message || body.text || "");
        const imageDataUrl = String(body.imageDataUrl || "");
        const update = {
          unreadAdmin: 0,
          adminLastReadAt: now(),
          updatedAt: now(),
          updatedBy: adminUser.uid,
        };
        if (status) update.status = ["open", "closed"].includes(status) ? status : "open";
        if (text || imageDataUrl) {
          const image = imageDataUrl ? await saveChatImageToStorage({
            conversationId,
            dataUrl: imageDataUrl,
            uploadedBy: adminUser.uid,
          }) : null;
          const messageRef = ref.collection("messages").doc();
          await messageRef.set({
            conversationId,
            sender: "admin",
            senderName: "GRUBZ",
            text,
            image,
            createdAt: now(),
            createdBy: adminUser.uid,
          });
          update.lastMessageText = text || "📷 Image";
          update.lastMessageAt = now();
          update.unreadCustomer = FieldValue.increment(1);
        }
        await ref.set(update, { merge: true });
        const updatedSnap = await ref.get();
        const messages = await chatMessagesForConversation(conversationId, 200);
        return res.json({ ok: true, conversation: publicChatConversation(conversationId, updatedSnap.data()), messages });
      }

      if (req.method === "DELETE") {
        const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
        const conversationId = String(req.query.conversationId || body.conversationId || body.id || "").trim();
        if (!conversationId || conversationId.includes("/")) return jsonError(res, 400, "Missing conversation ID");
        const ref = db.collection(CHAT_CONVERSATIONS_COLLECTION).doc(conversationId);
        const snap = await ref.get();
        if (!snap.exists) return jsonError(res, 404, "Conversation not found");

        let deletedMessages = 0;
        while (true) {
          const messagesSnap = await ref.collection("messages").limit(400).get();
          if (messagesSnap.empty) break;
          const batch = db.batch();
          messagesSnap.docs.forEach(message => batch.delete(message.ref));
          await batch.commit();
          deletedMessages += messagesSnap.size;
        }
        await ref.delete();
        const imageDeletionResults = await Promise.allSettled(FIREBASE_STORAGE_BUCKET_FALLBACKS.map(bucketName =>
          getStorage().bucket(bucketName).deleteFiles({
            prefix: `chat-images/${conversationId}/`,
            force: true,
          })
        ));
        imageDeletionResults.forEach((result, index) => {
          if (result.status === "rejected") {
            logger.warn("Chat images could not be deleted", {
              conversationId,
              bucket: FIREBASE_STORAGE_BUCKET_FALLBACKS[index],
              error: result.reason?.message || "Storage delete failed",
            });
          }
        });
        logger.info("Admin deleted chat conversation", {
          conversationId,
          deletedMessages,
          adminUid: adminUser.uid || "",
        });
        return res.json({ ok: true, conversationId, deletedMessages });
      }

      return jsonError(res, 405, "Use GET, POST, PATCH, or DELETE");
    } catch (err) {
      return adminError(res, err);
    }
  }
);

exports.adminChatbotDraft = onRequest(
  {
    region: "europe-west1",
    invoker: "public",
    secrets: [OPENAI_API_KEY],
    cors: ALLOWED_ORIGIN_LIST,
  },
  async (req, res) => {
    try {
      if (req.method === "OPTIONS") return res.status(204).end();
      await requireAdmin(req);
      if (req.method !== "POST") return jsonError(res, 405, "Use POST");

      const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
      const conversationId = String(body.conversationId || body.id || "").trim();
      if (!conversationId) return jsonError(res, 400, "Missing conversation ID");

      const apiKey = String(OPENAI_API_KEY.value() || "").trim();
      if (!apiKey) return jsonError(res, 400, "missing_openai_api_key");

      const settings = await getChatbotSettings();
      if (settings.enabled !== true || settings.mode === "off") {
        return jsonError(res, 400, "Chatbot is disabled in settings");
      }

      const ref = db.collection(CHAT_CONVERSATIONS_COLLECTION).doc(conversationId);
      const snap = await ref.get();
      if (!snap.exists) return jsonError(res, 404, "Conversation not found");

      const messages = await chatMessagesForConversation(conversationId, settings.maxHistoryMessages, { latest: true });
      if (!messages.some(message => message.sender === "customer" && String(message.text || "").trim())) {
        return jsonError(res, 400, "No customer message found to answer");
      }

      const shipping = await getShippingSettings();
      const boxNow = await getEffectiveBoxNowSettings(req, { forceLocalEnvironment: false });
      const replyLanguage = chatbotReplyLanguageForMessages(messages, settings);
      const input = await buildChatbotDraftInput({
        conversation: publicChatConversation(conversationId, snap.data()),
        messages,
        settings,
        shipping,
        boxNow,
        replyLanguage,
      });

      const client = new OpenAI({ apiKey });
      const model = settings.model || DEFAULT_CHATBOT_SETTINGS.model;
      const response = await client.responses.create({
        model,
        instructions: chatbotDraftInstructions(settings, { replyLanguage }),
        input,
        max_output_tokens: settings.maxOutputTokens,
        store: false,
      });
      const rawDraft = sanitizeChatText(responseTextFromOpenAI(response), 5000);
      const draft = await translateChatbotDraft({
        client,
        model,
        draft: rawDraft,
        replyLanguage,
        maxOutputTokens: settings.maxOutputTokens,
      });
      if (!draft) return jsonError(res, 502, "OpenAI returned an empty draft");

      return res.json({
        ok: true,
        draft,
        replyLanguage,
        configuredReplyLanguage: settings.translation?.replyLanguage || "auto",
        model: response.model || model,
        responseId: response.id || "",
        usage: response.usage || null,
        settings: chatbotSettingsPublic(settings),
      });
    } catch (err) {
      logger.error("Chatbot draft failed", { error: err.message || "Chatbot draft failed" });
      return adminError(res, err);
    }
  }
);

exports.adminSocialAgent = onRequest(
  {
    region: "europe-west1",
    invoker: "public",
    cors: ALLOWED_ORIGIN_LIST,
    secrets: [META_PAGE_ACCESS_TOKEN, META_FACEBOOK_PAGE_ID, META_INSTAGRAM_ACCOUNT_ID],
  },
  async (req, res) => {
    try {
      if (req.method === "OPTIONS") return res.status(204).end();
      const adminUser = await requireAdmin(req);

      if (req.method === "GET") {
        const settings = await getSocialAgentSettings();
        const limit = Math.min(100, Math.max(1, Number(req.query.limit || 50)));
        const [snap, groupsSnap, postsSnap] = await Promise.all([
          db.collection(SOCIAL_OPPORTUNITIES_COLLECTION).orderBy("scannedAt", "desc").limit(limit).get(),
          db.collection(SOCIAL_GROUPS_COLLECTION).orderBy("name").limit(500).get(),
          db.collection(SOCIAL_POSTS_COLLECTION).orderBy("updatedAt", "desc").limit(500).get(),
        ]);
        const opportunities = snap.docs.map(doc => publicSocialOpportunity(doc.id, doc.data()));
        const groups = groupsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        const posts = postsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        return res.json({
          settings, opportunities, groups, posts,
          publishing: {
            facebook: Boolean(secretValue(META_PAGE_ACCESS_TOKEN) && secretValue(META_FACEBOOK_PAGE_ID)),
            instagram: Boolean(secretValue(META_PAGE_ACCESS_TOKEN) && secretValue(META_INSTAGRAM_ACCOUNT_ID)),
          },
        });
      }

      if (req.method === "PATCH") {
        const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
        const previous = await getSocialAgentSettings();
        const settings = sanitizeSocialAgentSettings(body.settings || body, previous);
        await db.doc(SOCIAL_AGENT_SETTINGS_DOC).set({
          ...settings,
          updatedAt: now(),
          updatedBy: adminUser.uid,
        }, { merge: true });
        return res.json({ ok: true, settings });
      }

      if (req.method === "POST") {
        const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
        const action = String(body.action || "scan").trim();
        if (action === "scan") {
          const settings = await getSocialAgentSettings();
          const result = await scanSocialAgent(settings, adminUser);
          const snap = await db.collection(SOCIAL_OPPORTUNITIES_COLLECTION)
            .orderBy("scannedAt", "desc")
            .limit(50)
            .get();
          const opportunities = snap.docs.map(doc => publicSocialOpportunity(doc.id, doc.data()));
          return res.json({ ok: true, settings, opportunities, scan: result });
        }
        if (action === "importManual") {
          const settings = await getSocialAgentSettings();
          const imported = await importManualSocialItems(body.items || [], settings, adminUser);
          const snap = await db.collection(SOCIAL_OPPORTUNITIES_COLLECTION)
            .orderBy("scannedAt", "desc")
            .limit(50)
            .get();
          const opportunities = snap.docs.map(doc => publicSocialOpportunity(doc.id, doc.data()));
          return res.json({ ok: true, settings, opportunities, imported });
        }
        if (action === "updateOpportunity") {
          const id = String(body.id || "").trim();
          if (!id) return jsonError(res, 400, "Missing opportunity id");
          const status = String(body.status || "new").trim();
          const allowedStatuses = new Set(["new", "approved", "posted", "skipped"]);
          if (!allowedStatuses.has(status)) return jsonError(res, 400, "Invalid status");
          const update = {
            status,
            notes: String(body.notes || "").slice(0, 2000),
            updatedAt: now(),
            updatedBy: adminUser.uid,
          };
          await db.collection(SOCIAL_OPPORTUNITIES_COLLECTION).doc(id).set(update, { merge: true });
          return res.json({ ok: true });
        }
        if (action === "saveGroup") {
          const group = body.group || {};
          const name = String(group.name || "").trim().slice(0, 180);
          const url = String(group.url || "").trim().slice(0, 2000);
          if (!name || !/^https:\/\/(www\.)?facebook\.com\//i.test(url)) return jsonError(res, 400, "Enter a Facebook group name and URL");
          const id = String(group.id || "").trim() || db.collection(SOCIAL_GROUPS_COLLECTION).doc().id;
          const record = {
            name,
            url,
            audience: String(group.audience || "").trim().slice(0, 500),
            imageUrl: String(group.imageUrl || "").trim().slice(0, 700000),
            products: Array.isArray(group.products) ? group.products.filter(value => ["happy-chicken", "terragrub"].includes(value)) : [],
            active: group.active !== false,
            notes: String(group.notes || "").trim().slice(0, 2000),
            updatedAt: new Date().toISOString(),
            updatedBy: adminUser.uid,
          };
          await db.collection(SOCIAL_GROUPS_COLLECTION).doc(id).set(record, { merge: true });
          return res.json({ ok: true, group: { id, ...record } });
        }
        if (action === "deleteGroup") {
          const id = String(body.id || "").trim();
          if (!id) return jsonError(res, 400, "Missing group id");
          await db.collection(SOCIAL_GROUPS_COLLECTION).doc(id).delete();
          return res.json({ ok: true });
        }
        if (action === "bulkUpdateGroups") {
          const ids = [...new Set((Array.isArray(body.ids) ? body.ids : []).map(value => String(value || "").trim()).filter(value => value && !value.includes("/")))].slice(0, 500);
          if (!ids.length) return jsonError(res, 400, "Select at least one group");
          if (typeof body.active !== "boolean") return jsonError(res, 400, "Missing group status");
          const batch = db.batch();
          for (const id of ids) batch.set(db.collection(SOCIAL_GROUPS_COLLECTION).doc(id), { active: body.active, updatedAt: new Date().toISOString(), updatedBy: adminUser.uid }, { merge: true });
          await batch.commit();
          return res.json({ ok: true, updated: ids.length, active: body.active });
        }
        if (action === "savePost") {
          const post = body.post || {};
          const title = String(post.title || "").trim().slice(0, 180);
          const content = String(post.content || "").trim().slice(0, 10000);
          const platform = ["facebook", "instagram"].includes(post.platform) ? post.platform : "facebook";
          const product = ["happy-chicken", "terragrub"].includes(post.product) ? post.product : "happy-chicken";
          if (!title || !content) return jsonError(res, 400, "Post title and content are required");
          const id = String(post.id || "").trim() || db.collection(SOCIAL_POSTS_COLLECTION).doc().id;
          const record = {
            title,
            content,
            platform,
            product,
            language: ["el", "en"].includes(post.language) ? post.language : "el",
            status: ["draft", "ready", "posted"].includes(post.status) ? post.status : "draft",
            destinationGroupIds: platform === "facebook" && Array.isArray(post.destinationGroupIds) ? post.destinationGroupIds.map(String).slice(0, 500) : [],
            campaign: String(post.campaign || "").trim().replace(/[^a-zA-Z0-9_-]+/g, "-").slice(0, 100),
            imageUrl: String(post.imageUrl || "").trim().slice(0, 2000),
            notes: String(post.notes || "").trim().slice(0, 2000),
            postedDestinations: Array.isArray(post.postedDestinations) ? post.postedDestinations.slice(0, 1000) : [],
            updatedAt: new Date().toISOString(),
            updatedBy: adminUser.uid,
          };
          await db.collection(SOCIAL_POSTS_COLLECTION).doc(id).set(record, { merge: true });
          return res.json({ ok: true, post: { id, ...record } });
        }
        if (action === "publishPost") {
          const id = String(body.id || "").trim();
          if (!id || id.includes("/")) return jsonError(res, 400, "Missing post id");
          const postRef = db.collection(SOCIAL_POSTS_COLLECTION).doc(id);
          const postSnap = await postRef.get();
          if (!postSnap.exists) return jsonError(res, 404, "Social post not found");
          const post = { id, ...postSnap.data() };
          if (post.status === "posted" && !body.republish) return jsonError(res, 409, "This post is already marked as posted");
          try {
            const published = await publishMetaPost({
              post,
              accessToken: secretValue(META_PAGE_ACCESS_TOKEN),
              pageId: secretValue(META_FACEBOOK_PAGE_ID),
              instagramAccountId: secretValue(META_INSTAGRAM_ACCOUNT_ID),
              version: process.env.META_GRAPH_API_VERSION || "v24.0",
            });
            const stamp = new Date().toISOString();
            const historyItem = { destinationId: published.postId, postedAt: stamp, platform: published.platform, permalink: published.permalink || "" };
            const update = {
              status: "posted", publishedAt: stamp, publishedBy: adminUser.uid,
              metaPostId: published.postId, permalink: published.permalink || "",
              postedDestinations: [...(Array.isArray(post.postedDestinations) ? post.postedDestinations : []), historyItem].slice(-1000),
              lastPublishError: "", updatedAt: stamp, updatedBy: adminUser.uid,
            };
            await postRef.set(update, { merge: true });
            return res.json({ ok: true, published, post: { ...post, ...update } });
          } catch (err) {
            const message = String(err.message || "Meta publishing failed").slice(0, 500);
            await postRef.set({ lastPublishError: message, lastPublishAttemptAt: new Date().toISOString(), updatedBy: adminUser.uid }, { merge: true });
            throw err;
          }
        }
        if (action === "deletePost") {
          const id = String(body.id || "").trim();
          if (!id) return jsonError(res, 400, "Missing post id");
          await db.collection(SOCIAL_POSTS_COLLECTION).doc(id).delete();
          return res.json({ ok: true });
        }
        return jsonError(res, 400, "Unknown Marketing action");
      }

      return jsonError(res, 405, "Use GET, PATCH, or POST");
    } catch (err) {
      return adminError(res, err);
    }
  }
);

exports.socialAgentWebhook = onRequest(
  {
    region: "europe-west1",
    invoker: "public",
    secrets: [SOCIAL_AGENT_WEBHOOK_SECRET],
    cors: true,
  },
  async (req, res) => {
    try {
      if (req.method === "OPTIONS") return res.status(204).end();
      if (req.method !== "POST") return jsonError(res, 405, "Use POST");
      const expectedSecret = secretValue(SOCIAL_AGENT_WEBHOOK_SECRET, "");
      if (!expectedSecret) return jsonError(res, 503, "Marketing webhook secret is not configured");

      const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
      const bearer = String(req.headers.authorization || "").match(/^Bearer\s+(.+)$/i)?.[1] || "";
      const providedSecret = String(req.headers["x-grubz-social-secret"] || bearer || body.secret || "").trim();
      if (!safeStringEqual(providedSecret, expectedSecret)) {
        return jsonError(res, 401, "Invalid webhook secret");
      }

      const items = socialWebhookItems(body);
      if (!items.length) return jsonError(res, 400, "No social posts found in webhook payload");

      const settings = await getSocialAgentSettings();
      const imported = await importManualSocialItems(items, settings, { uid: "social-agent-webhook" });
      return res.json({ ok: true, importedCount: imported.length, imported });
    } catch (err) {
      logger.error("Marketing webhook failed", { error: err.message || "Webhook failed" });
      return jsonError(res, Number(err.status || 400), err.message || "Marketing webhook failed");
    }
  }
);

exports.adminCollaborations = onRequest(
  {
    region: "europe-west1",
    invoker: "public",
    cors: ALLOWED_ORIGIN_LIST,
    secrets: [OPENAI_API_KEY],
  },
  async (req, res) => {
    try {
      if (req.method === "OPTIONS") return res.status(204).end();
      const adminUser = await requireAdmin(req);

      if (req.method === "GET") {
        const limit = Math.min(200, Math.max(1, Number(req.query.limit || 100)));
        const snap = await db.collection(COLLABORATIONS_COLLECTION)
          .orderBy("updatedAt", "desc")
          .limit(limit)
          .get();
        const collaborations = snap.docs.map(doc => publicCollaboration(doc.id, doc.data()));
        const metricsByCode = await collaborationMetricsMap(collaborations);
        for (const collaboration of collaborations) {
          const code = normalizeCouponCode(collaboration.offer?.couponCode || "");
          const referral = normalizeReferralCode(collaboration.referralCode || "");
          const key = `${code}::${referral}`;
          collaboration.metrics = code || referral
            ? metricsByCode.get(key) || collaborationMetrics(collaboration, [])
            : null;
        }
        return res.json({ collaborations });
      }

      if (req.method === "DELETE") {
        const id = String(req.query.id || "").trim();
        if (!id) return jsonError(res, 400, "Missing collaboration id");
        await db.collection(COLLABORATIONS_COLLECTION).doc(id).delete();
        return res.json({ ok: true });
      }

      if (req.method === "POST" || req.method === "PATCH") {
        const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
        const action = String(body.action || "save").trim();

        if (action === "generateOutreach") {
          const apiKey = String(OPENAI_API_KEY.value() || "").trim();
          if (!apiKey) return jsonError(res, 400, "missing_openai_api_key");
          const id = String(body.id || "").trim();
          let collaboration = null;
          if (id) {
            const snap = await db.collection(COLLABORATIONS_COLLECTION).doc(id).get();
            if (!snap.exists) return jsonError(res, 404, "Collaboration not found");
            collaboration = publicCollaboration(snap.id, snap.data());
          } else {
            collaboration = sanitizeCollaborationInput(body.collaboration || body);
          }
          const settings = await getChatbotSettings();
          const model = String(body.model || settings.model || DEFAULT_CHATBOT_SETTINGS.model);
          const client = new OpenAI({ apiKey });
          const draft = await generateCollaborationOutreach({
            client,
            model,
            collaboration,
            language: String(body.language || "auto"),
            channel: String(body.channel || "dm"),
          });
          if (!draft) return jsonError(res, 502, "OpenAI returned an empty outreach draft");
          return res.json({ ok: true, draft, model });
        }

        if (action === "delete") {
          const id = String(body.id || "").trim();
          if (!id) return jsonError(res, 400, "Missing collaboration id");
          await db.collection(COLLABORATIONS_COLLECTION).doc(id).delete();
          return res.json({ ok: true });
        }

        const id = String(body.id || body.collaboration?.id || "").trim();
        const ref = id
          ? db.collection(COLLABORATIONS_COLLECTION).doc(id)
          : db.collection(COLLABORATIONS_COLLECTION).doc();
        const existingSnap = await ref.get();
        const existing = existingSnap.exists ? existingSnap.data() : {};
        const sanitized = sanitizeCollaborationInput(body.collaboration || body, existing);
        if (!sanitized.name) return jsonError(res, 400, "Enter a collaboration name");
        const update = {
          ...sanitized,
          createdAt: existing.createdAt || now(),
          updatedAt: now(),
          updatedBy: adminUser.uid,
        };
        await ref.set(update, { merge: true });
        const updatedSnap = await ref.get();
        const collaboration = publicCollaboration(ref.id, updatedSnap.data());
        const code = normalizeCouponCode(collaboration.offer?.couponCode || "");
        const referral = normalizeReferralCode(collaboration.referralCode || "");
        if (code || referral) {
          const metricsByCode = await collaborationMetricsMap([collaboration]);
          collaboration.metrics = metricsByCode.get(`${code}::${referral}`) || collaborationMetrics(collaboration, []);
        }
        return res.json({ ok: true, collaboration });
      }

      return jsonError(res, 405, "Use GET, POST, PATCH, or DELETE");
    } catch (err) {
      logger.error("Collaborations admin failed", { error: err.message || "Collaborations failed" });
      return adminError(res, err);
    }
  }
);

exports.adminProfitData = onRequest(
  {
    region: "europe-west1",
    invoker: "public",
    cors: ALLOWED_ORIGIN_LIST,
  },
  async (req, res) => {
    try {
      if (req.method === "OPTIONS") return res.status(204).end();
      const adminUser = await requireAdmin(req);
      const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});

      if (req.method === "GET") {
        const periodSnap = await db.collection(PROFIT_PERIODS_COLLECTION).orderBy("startDate", "desc").limit(100).get();
        const periods = periodSnap.docs.map(doc => ({ id:doc.id, ...doc.data() }));
        const periodId = String(req.query.periodId || "").trim();
        let entries = [];
        let shopSales = null;
        if (periodId) {
          const entrySnap = await db.collection(PROFIT_ENTRIES_COLLECTION).where("periodId", "==", periodId).limit(1000).get();
          entries = entrySnap.docs.map(doc => ({ id:doc.id, ...doc.data() }))
            .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")) || String(b.createdAt?.toMillis?.() || 0).localeCompare(String(a.createdAt?.toMillis?.() || 0)));
          const period = periods.find(item => item.id === periodId);
          if (period) {
            const start = Timestamp.fromDate(new Date(`${period.startDate}T00:00:00.000Z`));
            const endDate = new Date(`${period.endDate}T00:00:00.000Z`);
            endDate.setUTCDate(endDate.getUTCDate() + 1);
            const orderSnap = await db.collection("orders")
              .where("createdAt", ">=", start)
              .where("createdAt", "<", Timestamp.fromDate(endDate))
              .orderBy("createdAt", "asc")
              .limit(5000)
              .get();
            const summary = summarizeShopSales(orderSnap.docs.map(doc => ({ id:doc.id, ...doc.data() })), {
              vatPercent:0,
              includeCod:false,
            });
            entries = entries.filter(entry => entry.source !== "eshop_sync" && entry.source !== "eshop_live");
            if (summary.orderCount > 0) {
              entries.push({
                id:`eshop_live_${periodId}`, type:"sale", periodId, date:period.endDate,
                soldKg:summary.soldKg, productRevenue:summary.productRevenue,
                frassSoldKg:summary.frassSoldKg, frassRevenue:summary.frassRevenue,
                byproductRevenue:summary.otherRevenue, salesFees:0, source:"eshop_live", virtual:true,
                description:`Live e-shop sales: ${summary.orderCount} included order(s), ${summary.skippedOrderCount} excluded`,
              });
            }
            shopSales = { live:true, vatPercent:0, includeCod:false, summary };
          }
        }
        return res.json({
          periods,
          entries,
          aggregate:aggregateEntries(entries),
          shopSales,
          integrations:{
            googleSheets:{
              configured:Boolean(String(process.env.GOOGLE_SHEETS_OAUTH_CLIENT_ID || "").trim()),
              clientId:String(process.env.GOOGLE_SHEETS_OAUTH_CLIENT_ID || "").trim(),
            },
          },
        });
      }

      if (req.method === "POST" || req.method === "PATCH") {
        const action = String(body.action || "").trim();
        if (action === "savePeriod") {
          const id = String(body.id || "").trim();
          const ref = id ? db.collection(PROFIT_PERIODS_COLLECTION).doc(id) : db.collection(PROFIT_PERIODS_COLLECTION).doc();
          const previous = id ? await ref.get() : null;
          const period = sanitizePeriod(body.period || body, previous?.exists ? previous.data() : {});
          await ref.set({
            ...period,
            createdAt:previous?.exists ? previous.data().createdAt || now() : now(),
            updatedAt:now(),
            updatedBy:adminUser.uid,
          }, { merge:true });
          return res.json({ ok:true, period:{ id:ref.id, ...period } });
        }
        if (action === "saveEntry") {
          const periodId = String(body.periodId || "").trim();
          if (!periodId) return jsonError(res, 400, "Choose a measurement period");
          const periodRef = db.collection(PROFIT_PERIODS_COLLECTION).doc(periodId);
          const periodSnap = await periodRef.get();
          if (!periodSnap.exists) return jsonError(res, 404, "Measurement period not found");
          if (periodSnap.data().status === "closed") return jsonError(res, 409, "Reopen the period before adding records");
          const id = String(body.id || "").trim();
          const ref = id ? db.collection(PROFIT_ENTRIES_COLLECTION).doc(id) : db.collection(PROFIT_ENTRIES_COLLECTION).doc();
          const entry = sanitizeEntry(body.entry || body);
          await ref.set({ ...entry, periodId, updatedAt:now(), updatedBy:adminUser.uid, ...(!id ? { createdAt:now(), createdBy:adminUser.uid } : {}) }, { merge:true });
          await periodRef.set({ updatedAt:now(), updatedBy:adminUser.uid }, { merge:true });
          return res.json({ ok:true, entry:{ id:ref.id, periodId, ...entry } });
        }
        if (action === "syncEshopSales") {
          const periodId = String(body.periodId || "").trim();
          if (!periodId) return jsonError(res, 400, "Choose an operating period");
          const periodRef = db.collection(PROFIT_PERIODS_COLLECTION).doc(periodId);
          const periodSnap = await periodRef.get();
          if (!periodSnap.exists) return jsonError(res, 404, "Operating period not found");
          if (periodSnap.data().status === "closed") return jsonError(res, 409, "Reopen the period before syncing e-shop sales");
          const period = periodSnap.data();
          const start = Timestamp.fromDate(new Date(`${period.startDate}T00:00:00.000Z`));
          const endDate = new Date(`${period.endDate}T00:00:00.000Z`);
          endDate.setUTCDate(endDate.getUTCDate() + 1);
          const orderSnap = await db.collection("orders")
            .where("createdAt", ">=", start)
            .where("createdAt", "<", Timestamp.fromDate(endDate))
            .orderBy("createdAt", "asc")
            .limit(5000)
            .get();
          const summary = summarizeShopSales(orderSnap.docs.map(doc => ({ id:doc.id, ...doc.data() })), {
            vatPercent:body.vatPercent,
            includeCod:body.includeCod === true,
          });
          const ref = db.collection(PROFIT_ENTRIES_COLLECTION).doc(`eshop_${periodId}`);
          const entry = {
            type:"sale", periodId, date:period.endDate,
            soldKg:summary.soldKg, productRevenue:summary.productRevenue,
            frassSoldKg:summary.frassSoldKg, frassRevenue:summary.frassRevenue,
            byproductRevenue:summary.otherRevenue, salesFees:0,
            source:"eshop_sync",
            description:`E-shop sync: ${summary.orderCount} included order(s), ${summary.skippedOrderCount} excluded`,
            eshopSync:{ vatPercent:Math.max(0, Number(body.vatPercent || 0)), includeCod:body.includeCod === true, orderCount:summary.orderCount, skippedOrderCount:summary.skippedOrderCount },
            updatedAt:now(), updatedBy:adminUser.uid,
          };
          await ref.set(entry, { merge:true });
          await periodRef.set({ updatedAt:now(), updatedBy:adminUser.uid }, { merge:true });
          return res.json({ ok:true, summary, entry:{ id:ref.id, ...entry } });
        }
        return jsonError(res, 400, "Unknown profit-data action");
      }

      if (req.method === "DELETE") {
        const kind = String(req.query.kind || "entry");
        const id = String(req.query.id || "").trim();
        if (!id) return jsonError(res, 400, "Missing record id");
        if (kind === "entry") {
          await db.collection(PROFIT_ENTRIES_COLLECTION).doc(id).delete();
          return res.json({ ok:true });
        }
        if (kind === "period") {
          let deletedEntries = 0;
          while (true) {
            const entriesSnap = await db.collection(PROFIT_ENTRIES_COLLECTION).where("periodId", "==", id).limit(400).get();
            if (entriesSnap.empty) break;
            const entryBatch = db.batch();
            entriesSnap.docs.forEach(doc => entryBatch.delete(doc.ref));
            await entryBatch.commit();
            deletedEntries += entriesSnap.size;
          }
          await db.collection(PROFIT_PERIODS_COLLECTION).doc(id).delete();
          return res.json({ ok:true, deletedEntries });
        }
        return jsonError(res, 400, "Unknown record kind");
      }
      return jsonError(res, 405, "Use GET, POST, PATCH, or DELETE");
    } catch (err) {
      return adminError(res, err);
    }
  }
);

exports.adminSettings = onRequest(
  {
    region: "europe-west1",
    invoker: "public",
    secrets: [
      BOXNOW_CLIENT_ID,
      BOXNOW_CLIENT_SECRET,
      BOXNOW_PARTNER_ID,
      SMTP_USER,
      SMTP_PASS,
      ORDER_NOTIFICATION_FROM,
      TELEGRAM_BOT_TOKEN,
      TELEGRAM_CHAT_ID,
      ...ACS_SECRETS,
    ],
    cors: ALLOWED_ORIGIN_LIST,
  },
  async (req, res) => {
    try {
      if (req.method === "OPTIONS") return res.status(204).end();
      const adminUser = await requireAdmin(req);

      if (req.method === "GET") {
        const shipping = await getShippingSettings();
        const stripe = await effectiveStripeSettings(req, { forceLocalEnvironment: false });
        const orderEmails = await getOrderEmailSettings();
        const boxNow = await getEffectiveBoxNowSettings(req, { forceLocalEnvironment: false });
        const acs = await getAcsSettings();
        const chatbot = await getChatbotSettings();
        const marketing = await getMarketingSettings();
        const scalePlanning = await getScalePlanningSettings();
        return res.json({ shipping, stripe, orderEmails, boxNow, acs, chatbot, marketing, scalePlanning, scalePlanningSpreadsheetUrl:SCALE_PLANNING_SPREADSHEET_URL });
      }

      if (req.method === "PATCH" || req.method === "POST") {
        const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
        if (body.action === "sendOrderStatusTestEmail") {
          const result = await sendOrderStatusTestEmail(body.template || {}, adminUser, body.language || "", body.placeholders || body.orderEmails?.placeholders || null);
          return res.json({ ok: true, result });
        }
        if (body.action === "syncScalePlanningGoogleSheet") {
          const currentScalePlanning = await getScalePlanningSettings();
          if (!currentScalePlanning) return jsonError(res, 400, "Save Scale Planning assumptions before syncing");
          const googleSheetSync = await syncScalePlanningToGoogleSheet(currentScalePlanning, adminUser.email || adminUser.uid, body.scalePlanningSheetSnapshot);
          return res.json({ ok:true, googleSheetSync });
        }
        if (body.action === "previewProductionUpdates") {
          const preview = await productionUpdatePreview(body.productionUpdates || {}, new Date());
          return res.json({
            ok: true,
            policy: preview.policy,
            scanned: preview.scanned,
            due: preview.due,
          });
        }
        if (body.action === "saveProductionUpdateSettings") {
          const productionUpdates = sanitizeProductionUpdateSettings(body.productionUpdates || {});
          await db.doc(ORDER_EMAIL_SETTINGS_DOC).set({
            productionUpdates,
            updatedAt: now(),
            updatedBy: adminUser.uid,
          }, { merge: true });
          return res.json({ ok: true, productionUpdates });
        }
        if (body.action === "sendTelegramOrderTest") {
          const result = await sendTelegramMessage([
            "🔔 GRUBZ order sound test",
            "Your Telegram order alerts are working.",
            `Sent by ${adminUser.email || adminUser.uid}`,
          ].join("\n"));
          if (result.skipped) return jsonError(res, 503, "Telegram credentials are not configured");
          return res.json({ ok: true, result });
        }

        let shipping = null;
        let stripe = null;
        let orderEmails = null;
        let boxNow = null;
        let acs = null;
        let chatbot = null;
        let marketing = null;
        let scalePlanning = null;
        let googleSheetSync = null;

        if (
          body.shipping ||
          body.boxnowFeeOverrideEnabled != null ||
          body.boxnowFeeOverrideCents != null ||
          body.boxnowFeeDiscountEnabled != null ||
          body.boxnowFeeDiscountCents != null ||
          body.boxnowParcelPrices != null ||
          body.boxnowIslandSurchargeEnabled != null ||
          body.boxnowIslandSurchargePrices != null ||
          body.boxnowCodSurchargeEnabled != null ||
          body.boxnowCodSurchargeCents != null
        ) {
          shipping = sanitizeShippingSettings(body.shipping || body);
          await db.doc(SHIPPING_SETTINGS_DOC).set(
            {
              ...shipping,
              updatedBy: adminUser.uid,
            },
            { merge: true }
          );
        }

        if (body.stripe || body.stripeMode != null) {
          stripe = sanitizeStripeSettings(body.stripe || body);
          await db.doc(STRIPE_SETTINGS_DOC).set(
            {
              ...stripe,
              updatedBy: adminUser.uid,
            },
            { merge: true }
          );
        }

        if (body.orderEmails || Array.isArray(body.orderEmailTemplates)) {
          orderEmails = sanitizeOrderEmailSettings(body.orderEmails || { templates: body.orderEmailTemplates });
          await db.doc(ORDER_EMAIL_SETTINGS_DOC).set(
            {
              ...orderEmails,
              updatedBy: adminUser.uid,
            },
            { merge: true }
          );
        }

        if (body.boxNow) {
          boxNow = await saveBoxNowSettings(body.boxNow, adminUser);
        }

        if (body.acs) {
          acs = await saveAcsSettings(body.acs, adminUser);
        }

        if (body.chatbot) {
          const previous = await getChatbotSettings();
          chatbot = sanitizeChatbotSettings(body.chatbot, previous);
          await db.doc(CHATBOT_SETTINGS_DOC).set(
            {
              ...chatbot,
              updatedBy: adminUser.uid,
            },
            { merge: true }
          );
        }

        if (body.marketing) {
          const previous = await getMarketingSettings();
          marketing = sanitizeMarketingSettings(body.marketing, previous);
          await db.doc(MARKETING_SETTINGS_DOC).set(
            {
              ...marketing,
              updatedBy: adminUser.uid,
            },
            { merge: true }
          );
        }

        if (body.scalePlanning) {
          const incomingScalePlanning = sanitizeScalePlanningSettings(body.scalePlanning);
          const settingsRef = db.doc(SCALE_PLANNING_SETTINGS_DOC);
          let staleScalePlanningWrite = false;
          await db.runTransaction(async transaction => {
            const currentSnapshot = await transaction.get(settingsRef);
            const currentScalePlanning = currentSnapshot.exists ? sanitizeScalePlanningSettings(currentSnapshot.data() || {}) : null;
            const currentRevision = Number(currentScalePlanning?.clientUpdatedAt || 0);
            const incomingRevision = Number(incomingScalePlanning.clientUpdatedAt || 0);
            if (currentScalePlanning && currentRevision > incomingRevision) {
              staleScalePlanningWrite = true;
              scalePlanning = currentScalePlanning;
              return;
            }
            scalePlanning = incomingScalePlanning;
            transaction.set(settingsRef, {
              ...incomingScalePlanning,
              updatedAt: now(),
              updatedBy: adminUser.uid,
            });
          });
          if (!staleScalePlanningWrite) {
            try {
              googleSheetSync = await syncScalePlanningToGoogleSheet(scalePlanning, adminUser.email || adminUser.uid, body.scalePlanningSheetSnapshot);
            } catch (syncError) {
              logger.error("Scale Planning Google Sheet sync failed", syncError);
              googleSheetSync = { ok:false, error:syncError.message || "Google Sheet sync failed", spreadsheetUrl:SCALE_PLANNING_SPREADSHEET_URL };
            }
          } else {
            googleSheetSync = { ok:false, error:"A newer Scale Planning revision was already saved; the stale request was ignored.", spreadsheetUrl:SCALE_PLANNING_SPREADSHEET_URL };
          }
        }

        if (!shipping) shipping = await getShippingSettings();
        if (!stripe) stripe = await effectiveStripeSettings(req, { forceLocalEnvironment: false });
        if (!orderEmails) orderEmails = await getOrderEmailSettings();
        if (!boxNow) boxNow = await getEffectiveBoxNowSettings(req, { forceLocalEnvironment: false });
        if (!acs) acs = await getAcsSettings();
        if (!chatbot) chatbot = await getChatbotSettings();
        if (!marketing) marketing = await getMarketingSettings();
        if (!scalePlanning) scalePlanning = await getScalePlanningSettings();
        return res.json({ ok: true, shipping, stripe, orderEmails, boxNow, acs, chatbot, marketing, scalePlanning, googleSheetSync, scalePlanningSpreadsheetUrl:SCALE_PLANNING_SPREADSHEET_URL });
      }

      return jsonError(res, 405, "Use GET or PATCH");
    } catch (err) {
      return adminError(res, err);
    }
  }
);

function sanitizeAcsEnvironment(value) {
  const environment = String(value || "test").trim().toLowerCase();
  if (environment === "live") return "production";
  if (!["test", "production"].includes(environment)) throw new Error("ACS environment must be test or production");
  return environment;
}

function defaultAcsSettings() {
  return {
    activeEnvironment: "test",
    test: {
      companyId: secretValue(ACS_COMPANY_ID), companyPassword: secretValue(ACS_COMPANY_PASSWORD),
      userId: secretValue(ACS_USER_ID), userPassword: secretValue(ACS_USER_PASSWORD),
      billingCode: secretValue(ACS_BILLING_CODE), apiKey: secretValue(ACS_API_KEY),
    },
    production: { companyId: "", companyPassword: "", userId: "", userPassword: "", billingCode: "", apiKey: "" },
  };
}

function sanitizeAcsEnvConfig(input = {}, existing = {}) {
  const keepOrValue = (key, max = 4000) => Object.prototype.hasOwnProperty.call(input, key)
    ? String(input[key] || "").trim().slice(0, max)
    : String(existing[key] || "").trim().slice(0, max);
  return {
    companyId: keepOrValue("companyId"), companyPassword: keepOrValue("companyPassword"),
    userId: keepOrValue("userId"), userPassword: keepOrValue("userPassword"),
    billingCode: keepOrValue("billingCode"), apiKey: keepOrValue("apiKey"),
  };
}

function publicAcsSettings(settings = {}) {
  const environments = {};
  for (const environment of ["test", "production"]) {
    const config = settings[environment] || {};
    environments[environment] = Object.fromEntries(
      ["companyId", "companyPassword", "userId", "userPassword", "billingCode", "apiKey"].flatMap(key => [
        [`${key}Set`, Boolean(config[key])], [`${key}Masked`, maskedSecret(config[key])],
      ])
    );
  }
  return { activeEnvironment: sanitizeAcsEnvironment(settings.activeEnvironment), environments };
}

async function getAcsSettings({ includeSecrets = false } = {}) {
  const defaults = defaultAcsSettings();
  const snapshot = await db.doc(ACS_SETTINGS_DOC).get();
  const stored = snapshot.exists ? snapshot.data() || {} : {};
  const settings = {
    activeEnvironment: sanitizeAcsEnvironment(stored.activeEnvironment || defaults.activeEnvironment),
    test: sanitizeAcsEnvConfig(stored.test || {}, defaults.test),
    production: sanitizeAcsEnvConfig(stored.production || {}, defaults.production),
  };
  return includeSecrets ? settings : publicAcsSettings(settings);
}

async function saveAcsSettings(input = {}, adminUser = {}) {
  const existing = await getAcsSettings({ includeSecrets: true });
  const settings = {
    activeEnvironment: sanitizeAcsEnvironment(input.activeEnvironment || existing.activeEnvironment),
    test: sanitizeAcsEnvConfig(input.test || {}, existing.test),
    production: sanitizeAcsEnvConfig(input.production || {}, existing.production),
    updatedAt: now(), updatedBy: adminUser.uid || "",
  };
  await db.doc(ACS_SETTINGS_DOC).set(settings, { merge: true });
  acsPointsCache.clear();
  return publicAcsSettings(settings);
}

async function acsSecretConfig() {
  const settings = await getAcsSettings({ includeSecrets: true });
  const environment = sanitizeAcsEnvironment(settings.activeEnvironment);
  return { environment, ...settings[environment] };
}

function athensDate(value = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Athens", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(value);
}

function nextAcsPickupDate(value = new Date()) {
  let candidate = new Date(value);
  for (let attempts = 0; attempts < 7; attempts += 1) {
    const weekday = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Athens", weekday: "short" }).format(candidate);
    if (weekday !== "Sun") return athensDate(candidate);
    candidate = new Date(candidate.getTime() + 24 * 60 * 60 * 1000);
  }
  return athensDate(candidate);
}

const acsStationCache = new Map();
const acsPointsCache = new Map();

function publicAcsPoint(row = {}) {
  return {
    id: String(row.id || ""), type: String(row.type || ""), name: String(row.name || row.title || ""),
    lat: Number(row.lat), lng: Number(row.lon), street: String(row.street || ""), area: String(row.area || ""),
    city: String(row.city || ""), postalCode: String(row.sa_zipcode || ""), notes: String(row.notes || "").slice(0, 1000),
    is24h: Number(row.is_24h || 0) === 1, saturday: String(row.saturday || ""), weekdays: String(row.weekdays || ""),
    station: String(row.Acs_Station_Destination || ""), branch: String(row.Acs_Station_Branch_Destination || ""),
    codSupported: Number(row.Acs_Smartpoint_COD_Supported || 0) === 1, country: String(row.Country_Code || "GR"),
  };
}

async function getAcsPoints() {
  const config = await acsSecretConfig();
  const cached = acsPointsCache.get(config.environment);
  if (cached?.expiresAt > Date.now() && cached.points.length) return cached.points;
  const response = await createAcsClient(config).getStationsForPlugin({ locale: null });
  const rows = acsOutput(response).ACSTableOutput?.Table_Data1;
  const points = (Array.isArray(rows) ? rows : [])
    .filter(row => row?.type !== "branch" || String(row.Acs_Station_Branch_Destination) === "1")
    .map(publicAcsPoint).filter(point => point.id && point.station && point.branch && Number.isFinite(point.lat) && Number.isFinite(point.lng));
  acsPointsCache.set(config.environment, { expiresAt: Date.now() + 60 * 60 * 1000, points });
  return points;
}
async function acsStationForPostalCode(client, postalCode) {
  const zip = String(postalCode || "").replace(/\s/g, "");
  if (!/^\d{5}$/.test(zip)) throw Object.assign(new Error("Enter a valid five-digit Greek postal code."), { status: 400 });
  const cached = acsStationCache.get(zip);
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  const response = await client.findStationByZipCode({ Zip_Code: zip, language: "EN", Country: "GR" });
  const row = acsTableRows(response)[0] || {};
  const station = String(row["ACS Station"] || row.Station_ID || row.ACS_SHOP_STATION_ID || "").trim();
  if (!station) throw Object.assign(new Error(`ACS does not serve postal code ${zip}.`), { status: 400 });
  const value = {
    postalCode: zip,
    station,
    branch: String(row.ACS_Branch_ID || row.Branch_ID || "").trim(),
    area: String(row["PostalCode Description"] || row.Description || row.Area || "").trim(),
  };
  acsStationCache.set(zip, { value, expiresAt: Date.now() + 6 * 60 * 60 * 1000 });
  return value;
}

async function calculateAcsPriceForWeight(weightKgInput, shipping) {
  const country = String(shipping?.country || "Greece").trim().toUpperCase();
  if (!["GREECE", "GR", "ΕΛΛΑΔΑ"].includes(country)) {
    throw Object.assign(new Error("ACS online checkout currently supports delivery within Greece only."), { status: 400 });
  }
  const config = await acsSecretConfig();
  const client = createAcsClient(config);
  const selectedPointId = String(shipping?.acsPoint?.id || "").trim();
  const [origin, postalDestination, points] = await Promise.all([
    acsStationForPostalCode(client, ACS_ORIGIN_POSTAL_CODE),
    selectedPointId ? Promise.resolve(null) : acsStationForPostalCode(client, shipping?.postalCode || shipping?.postal),
    selectedPointId ? getAcsPoints() : Promise.resolve([]),
  ]);
  const selectedPoint = selectedPointId ? points.find(point => point.id === selectedPointId) : null;
  if (selectedPointId && !selectedPoint) throw Object.assign(new Error("Choose a valid ACS Point."), { status: 400 });
  const destination = selectedPoint ? { station: selectedPoint.station, branch: selectedPoint.branch, area: selectedPoint.city || selectedPoint.area } : postalDestination;
  const weightKg = acsBillableWeightKg(weightKgInput);
  const weightGrams = Math.round(Number(weightKgInput) * 1000);
  const pickupDate = nextAcsPickupDate();
  const response = await client.priceCalculation({
    Billing_Code: config.billingCode,
    Billing_Category: 2,
    Acs_Station_Origin: origin.station,
    Acs_Station_Destination: destination.station,
    Weight: weightKg,
    Pickup_Date: pickupDate,
    // The destination station/branch identifies an ACS SmartPoint. ACS rejects
    // SmartPoint destinations when an additional delivery product is supplied.
    Acs_Delivery_Products: null,
    Charge_Type: 2,
    Delivery_Zone: null,
    Insurance_Ammount: null,
    Dimension_X_In_Cm: null,
    Dimension_Y_In_Cm: null,
    Dimension_Z_In_Cm: null,
    Language: "EN",
  });
  const value = acsValueRows(response)[0] || {};
  const net = Number(value.Total_Ammount);
  const vat = Number(value.Total_Vat_Ammount);
  return {
    amount: acsPriceCents(net, vat),
    currency: "eur",
    source: `acs_${config.environment}_api`,
    environment: config.environment,
    netAmount: net,
    vatAmount: vat,
    basicAmount: Number(value.Basic_Ammount || 0),
    extraServiceAmount: Number(value.Extra_Service_Ammount || 0),
    weightGrams,
    billableWeightKg: weightKg,
    pickupDate,
    origin,
    destination,
    point: selectedPoint,
  };
}

async function calculateAcsFee(items, shipping, productsMap) {
  const weightGrams = cartWeightGrams(items, productsMap);
  return calculateAcsPriceForWeight(weightGrams / 1000, shipping);
}

exports.getAcsPoints = onRequest(
  { region: "europe-west1", invoker: "public", secrets: [...ACS_SECRETS, GOOGLE_MAPS_API_KEY], cors: ALLOWED_ORIGIN_LIST },
  async (req, res) => {
    try {
      if (req.method === "OPTIONS") return res.status(204).end();
      if (req.method !== "GET") return jsonError(res, 405, "Use GET");
      return res.json({ ok: true, googleMapsApiKey: GOOGLE_MAPS_API_KEY.value(), points: await getAcsPoints() });
    } catch (err) {
      logger.warn("getAcsPoints failed", { error: err.message || "ACS points failed" });
      return jsonError(res, Number(err.status || 502), err.message || "ACS points failed");
    }
  }
);

exports.getAcsQuote = onRequest(
  { region: "europe-west1", invoker: "public", secrets: ACS_SECRETS, cors: ALLOWED_ORIGIN_LIST },
  async (req, res) => {
    try {
      if (req.method === "OPTIONS") return res.status(204).end();
      if (req.method !== "POST") return jsonError(res, 405, "Use POST");
      const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
      const items = Array.isArray(body.items) ? body.items : [];
      if (!items.length) return jsonError(res, 400, "No items");
      if (!body.shipping || typeof body.shipping !== "object") return jsonError(res, 400, "Missing shipping");
      const postalCode = String(body.shipping.postalCode || body.shipping.postal || "").replace(/\s/g, "");
      if (!/^\d{5}$/.test(postalCode)) return jsonError(res, 400, "Enter a valid five-digit Greek postal code.");
      const productsMap = await getProductsMap();
      const quote = await calculateAcsFee(items, { ...body.shipping, postal: postalCode, postalCode }, productsMap);
      return res.json({ ok: true, quote });
    } catch (err) {
      logger.warn("getAcsQuote failed", { error: err.message || "ACS quote failed", status: Number(err.status || 400) });
      return jsonError(res, Number(err.status || 400), err.message || "ACS quote failed");
    }
  }
);

function acsAddressParts(order = {}, overrides = {}) {
  const shipping = order.shipping || {};
  const raw = String(overrides.address || shipping.addressLine1 || shipping.line1 || "").trim();
  const explicitNumber = String(overrides.addressNumber || "").trim();
  const match = explicitNumber ? null : raw.match(/^(.*?)[,\s]+(\d+[A-Za-zΑ-Ωα-ω]?)$/u);
  return {
    address: String(overrides.address || (match ? match[1] : raw)).trim(),
    number: explicitNumber || (match ? match[2] : ""),
    zipcode: String(overrides.zipcode || shipping.postalCode || shipping.postal || "").replace(/\s/g, "").trim(),
    region: String(overrides.region || shipping.region || shipping.city || "").trim(),
  };
}

function acsTrackingUrl(voucherNo) {
  return acsTrackingUrlForVoucher(voucherNo);
}

function acsVoucherParameters(order = {}, body = {}, config = {}) {
  const shipping = order.shipping || {};
  const point = shipping.acsPoint && typeof shipping.acsPoint === "object" ? shipping.acsPoint : null;
  const customer = order.customer || {};
  const address = acsAddressParts(order, body);
  const recipientName = String(body.recipientName || shipping.name || customer.name || "").trim();
  const phone = String(body.phone || shipping.phone || customer.phone || "").replace(/[^\d+]/g, "").trim();
  if (!recipientName) throw Object.assign(new Error("ACS recipient name is required."), { status: 400 });
  if (!address.address || !address.number || !address.zipcode || !address.region) {
    throw Object.assign(new Error("ACS requires street, street number, postal code, and region. Check the order address or provide overrides."), { status: 400 });
  }
  if (!phone) throw Object.assign(new Error("ACS recipient phone is required."), { status: 400 });
  const pickupDate = String(body.pickupDate || nextAcsPickupDate()).trim();
  const weight = Math.max(0.5, Number(body.weight || order.acsFee?.billableWeightKg || order.shippingWeightKg || 0.5));
  const codAmount = body.codAmount == null || body.codAmount === "" ? null : Math.max(0, Number(body.codAmount));
  if (point && codAmount > 0) {
    throw Object.assign(new Error("ACS Point vouchers cannot be combined with cash on delivery."), { status: 400 });
  }
  const products = codAmount > 0 ? "COD" : null;
  return {
    Pickup_Date: pickupDate,
    Sender: "GRUBZ",
    Recipient_Name: recipientName,
    Recipient_Address: address.address,
    Recipient_Address_Number: address.number,
    Recipient_Zipcode: address.zipcode,
    Recipient_Region: address.region,
    Recipient_Phone: phone,
    Recipient_Cell_Phone: phone,
    Recipient_Floor: String(body.floor || shipping.floor || "").trim() || null,
    Recipient_Company_Name: null,
    Recipient_Country: "GR",
	    Acs_Station_Destination: point?.station || null,
	    Acs_Station_Branch_Destination: point?.branch ? Number(point.branch) : 1,
    Billing_Code: config.billingCode,
    Charge_Type: 2,
    Cost_Center_Code: null,
    Item_Quantity: Math.max(1, Math.min(99, Math.round(Number(body.itemQuantity || 1)))),
    Weight: weight,
    Dimension_X_In_Cm: null,
    Dimension_Y_in_Cm: null,
    Dimension_Z_in_Cm: null,
    Cod_Ammount: codAmount,
    Cod_Payment_Way: codAmount > 0 ? 0 : null,
    Acs_Delivery_Products: point ? null : products,
    Insurance_Ammount: null,
    Delivery_Notes: String(body.deliveryNotes || `GRUBZ order ${publicOrderId(order)}`).trim().slice(0, 250) || null,
    Appointment_Until_Time: null,
    Recipient_Email: String(body.email || customer.email || "").trim() || null,
    Reference_Key1: publicOrderId(order),
    Reference_Key2: order.id || null,
    With_Return_Voucher: 0,
    Content_Type_ID: null,
    Language: "EN",
  };
}

async function adminAcsAction(body = {}, adminUser = {}) {
  const action = String(body.action || "").trim();
  const config = await acsSecretConfig();
  const client = createAcsClient(config);
  if (action === "testCredentials") {
    const pickupDate = String(body.pickupDate || athensDate()).trim();
    const response = await client.getPickupLists({ Language: "EN", Pickup_Date: pickupDate });
    return { ok: true, action, environment: config.environment, pickupDate, pickupLists: acsTableRows(response) };
  }
  if (action === "calculatePrice") {
    const address = body.address && typeof body.address === "object" ? body.address : {};
    const postalCode = String(address.postalCode || address.postal || "").replace(/\s/g, "");
    const street = String(address.street || address.addressLine1 || "").trim();
    const city = String(address.city || "").trim();
    if (!street || !city) throw Object.assign(new Error("Enter the destination street and city."), { status: 400 });
    if (!/^\d{5}$/.test(postalCode)) throw Object.assign(new Error("Enter a valid five-digit Greek postal code."), { status: 400 });
    const quote = await calculateAcsPriceForWeight(body.weightKg, {
      ...address,
      postal: postalCode,
      postalCode,
      country: address.country || "Greece",
    });
    return { ok: true, action, quote: { ...quote, address: { street, city, postalCode, country: address.country || "Greece" } } };
  }
  if (action === "createVoucher") {
    const orderId = String(body.orderId || "").trim();
    if (!orderId) throw Object.assign(new Error("Missing order ID"), { status: 400 });
    const orderRef = db.collection("orders").doc(orderId);
    const snapshot = await orderRef.get();
    if (!snapshot.exists) throw Object.assign(new Error("Order not found"), { status: 404 });
    const order = { id: snapshot.id, ...snapshot.data() };
    if (order.acsShipment?.voucherNo && body.force !== true) {
      throw Object.assign(new Error("This order already has an ACS voucher. Pass force only after verifying the existing voucher."), { status: 409 });
    }
    const productsMap = await getProductsMap({ includeInactive: true });
    const calculatedWeightKg = cartWeightGrams(
      (order.items || []).map(item => ({ id: item.id, qty: item.qty || item.quantity || 1 })),
      productsMap
    ) / 1000;
    const weight = Number(order.acsFee?.billableWeightKg || order.shippingWeightKg || calculatedWeightKg || 0.5);
    const parameters = acsVoucherParameters(order, { ...body, weight }, config);
    const response = await client.createVoucher(parameters);
    const value = acsValueRows(response)[0] || {};
    const voucherNo = String(value.Voucher_No || "").trim();
    if (!voucherNo) throw new Error("ACS created no voucher number.");
    const acsShipment = {
      environment: config.environment, voucherNo, returnVoucherNo: String(value.Voucher_No_Return || "").trim() || null,
      pickupDate: parameters.Pickup_Date, weight: parameters.Weight, itemQuantity: parameters.Item_Quantity,
      trackingActive: true,
      createdAt: now(), createdBy: adminUser.uid || "",
    };
    await orderRef.set({ acsShipment, shipping: { ...(order.shipping || {}), courier: "ACS Courier", trackingNumber: voucherNo, trackingUrl: acsTrackingUrl(voucherNo) }, updatedAt: now() }, { merge: true });
    return { ok: true, action, environment: config.environment, acsShipment };
  }
  if (action === "printVoucher") {
    const voucherNo = String(body.voucherNo || "").trim();
    if (!voucherNo) throw Object.assign(new Error("Enter an ACS voucher number"), { status: 400 });
    const printType = Number(body.printType || 2) === 1 ? 1 : 2;
    const response = await client.printVoucher({ Voucher_No: voucherNo, Language: "EN", Print_Type: printType, Start_Position: Math.max(1, Math.min(3, Number(body.startPosition || 1))) });
    return { ok: true, action, environment: config.environment, voucherNo, pdf: extractPdf(response) };
  }
  if (action === "issuePickupList") {
    if (body.confirm !== true) throw Object.assign(new Error("Explicit confirmation is required because an ACS pickup list finalizes the day's printed vouchers."), { status: 400 });
    const pickupDate = String(body.pickupDate || athensDate()).trim();
    const response = await client.issuePickupList({ Language: "EN", Pickup_Date: pickupDate, MyData: 1 });
    const value = acsValueRows(response)[0] || {};
    return { ok: true, action, environment: config.environment, pickupDate, pickupListNo: String(value.PickupList_No || "").trim(), unprintedFound: Number(value.Unprinted_Found || 0), unprintedVouchers: acsTableRows(response) };
  }
  if (action === "printPickupList") {
    const pickupListNo = String(body.pickupListNo || "").trim();
    const pickupDate = String(body.pickupDate || "").trim();
    if (!pickupListNo || !pickupDate) throw Object.assign(new Error("Pickup-list number and pickup date are required"), { status: 400 });
    const response = await client.printPickupList({ Language: "EN", Mass_Number: pickupListNo, Pickup_Date: pickupDate });
    return { ok: true, action, environment: config.environment, pickupListNo, pickupDate, pdf: extractPdf(response) };
  }
  throw Object.assign(new Error("Unknown ACS action"), { status: 400 });
}

exports.adminAcs = onRequest(
  { region: "europe-west1", invoker: "public", secrets: ACS_SECRETS, cors: ALLOWED_ORIGIN_LIST },
  async (req, res) => {
    try {
      if (req.method === "OPTIONS") return res.status(204).end();
      if (req.method !== "POST") return jsonError(res, 405, "Use POST");
      const adminUser = await requireAdmin(req);
      const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
      return res.json(await adminAcsAction(body, adminUser));
    } catch (err) {
      return adminError(res, err);
    }
  }
);

function acsTrackingEventId(voucherNo, summary = {}) {
  const fingerprint = JSON.stringify([
    summary.shipmentStatus,
    summary.deliveryFlag,
    summary.returnedFlag,
    summary.deliveryDate,
    summary.deliveryInfo,
    summary.nonDeliveryReasonCode,
  ]);
  return `${orderStatusDocKey(voucherNo)}_${createHash("sha256").update(fingerprint).digest("hex").slice(0, 20)}`;
}

async function migrateAcsTrackingOrders(environment) {
  const settingsRef = db.doc(ACS_SETTINGS_DOC);
  const settingsSnap = await settingsRef.get();
  const migrationKey = `trackingMigrationCompleted_${environment}`;
  if (settingsSnap.data()?.[migrationKey] === true) return;
  const snapshots = await db.collection("orders").where("acsShipment.environment", "==", environment).get();
  let batch = db.batch();
  let writes = 0;
  for (const snapshot of snapshots.docs) {
    const order = snapshot.data() || {};
    if (!order.acsShipment?.voucherNo || order.acsShipment.trackingActive != null) continue;
    const terminal = normalizeOrderStatus(order.fulfillmentStatus) === "delivered" ||
      String(order.status || "").trim().toLowerCase() === "cancelled";
    batch.set(snapshot.ref, { acsShipment: { trackingActive: !terminal } }, { merge: true });
    writes += 1;
    if (writes % 450 === 0) {
      await batch.commit();
      batch = db.batch();
    }
  }
  if (writes % 450 !== 0) await batch.commit();
  await settingsRef.set({ [migrationKey]: true, updatedAt: now() }, { merge: true });
}

async function pollAcsTrackingOrder(snapshot, client, config) {
  const order = { id: snapshot.id, ...snapshot.data() };
  const voucherNo = String(order.acsShipment?.voucherNo || "").trim();
  if (!voucherNo) return { skipped: true, reason: "missing_voucher" };
  const response = await client.trackingSummary({ Language: "EN", Voucher_No: voucherNo });
  const row = acsTableRows(response)[0];
  if (!row) return { skipped: true, reason: "tracking_not_available" };
  const summary = normalizeAcsTrackingSummary(row);
  const eventId = acsTrackingEventId(voucherNo, summary);
  const previousEventId = String(order.acsShipment?.lastTrackingEventId || "");
  const automaticFulfillment = acsFulfillmentForTracking(summary);
  const previousFulfillmentStatus = normalizeOrderStatus(order.fulfillmentStatus || "new");
  const fulfillmentRank = { new: 0, processing: 1, packed: 2, shipped: 3, delivered: 4 };
  const shouldAdvanceFulfillment = automaticFulfillment &&
    String(order.status || "").trim().toLowerCase() !== "cancelled" &&
    Number(fulfillmentRank[automaticFulfillment] ?? -1) > Number(fulfillmentRank[previousFulfillmentStatus] ?? -1);
  const terminal = isTerminalAcsTracking(summary);
  const eventRecord = { eventId, ...summary, polledAt: now() };
  const eventHistory = previousEventId === eventId
    ? (Array.isArray(order.acsShipment?.eventHistory) ? order.acsShipment.eventHistory : [])
    : (Array.isArray(order.acsShipment?.eventHistory) ? order.acsShipment.eventHistory : [])
      .filter(item => String(item?.eventId || "") !== eventId)
      .concat(eventRecord)
      .slice(-100);
  const orderUpdate = {
    acsShipment: {
      trackingActive: !terminal,
      lastTrackingEventId: eventId,
      lastTrackingAt: now(),
      trackingSummary: summary,
      eventHistory,
      trackingTerminal: terminal,
    },
    updatedAt: now(),
  };
  orderUpdate.shipping = {
    courier: "ACS Courier",
    trackingNumber: voucherNo,
    trackingUrl: acsTrackingUrl(voucherNo),
  };
  if (shouldAdvanceFulfillment) {
    orderUpdate.fulfillmentStatus = automaticFulfillment;
    orderUpdate.fulfillmentAutomaticallyBy = "acs_tracking";
  }
  if (shouldAdvanceFulfillment && automaticFulfillment === "delivered") {
    const deliveredDate = summary.deliveryDate ? new Date(summary.deliveryDate) : null;
    orderUpdate.status = "completed";
    orderUpdate.deliveredAt = deliveredDate && !Number.isNaN(deliveredDate.getTime())
      ? Timestamp.fromDate(deliveredDate)
      : now();
    orderUpdate.deliveredAutomaticallyBy = "acs_tracking";
  }
  await snapshot.ref.set(orderUpdate, { merge: true });
  if (shouldAdvanceFulfillment && ["packed", "shipped", "delivered"].includes(automaticFulfillment)) {
    await transitionOrderInventory(snapshot.id, "consumed", "acs_tracking");
  }
  if (config.environment === "production" && shouldAdvanceFulfillment) {
    const updatedOrder = {
      ...order,
      ...orderUpdate,
      fulfillmentStatus: automaticFulfillment,
      acsShipment: { ...(order.acsShipment || {}), ...(orderUpdate.acsShipment || {}) },
      shipping: { ...(order.shipping || {}), ...(orderUpdate.shipping || {}) },
    };
    try {
      await sendAcsFulfillmentEmailOnce(updatedOrder, previousFulfillmentStatus, eventId);
    } catch (emailError) {
      logger.error("Automatic ACS fulfillment email failed", {
        orderId: snapshot.id,
        fulfillmentStatus: automaticFulfillment,
        trackingEventId: eventId,
        error: emailError.message || "Email failed",
      });
    }
  }
  return { eventId, fulfillmentStatus: automaticFulfillment, advanced: Boolean(shouldAdvanceFulfillment), terminal };
}

exports.pollAcsTracking = onSchedule(
  {
    region: "europe-west1",
    schedule: "every 10 minutes",
    timeZone: "Europe/Athens",
    secrets: [...ACS_SECRETS, SMTP_USER, SMTP_PASS, ORDER_NOTIFICATION_FROM],
    timeoutSeconds: 540,
  },
  async () => {
    const settings = await getAcsSettings({ includeSecrets: true });
    const configs = ["test", "production"]
      .map(environment => ({ environment, ...settings[environment] }))
      .filter(config => ["companyId", "companyPassword", "userId", "userPassword", "billingCode", "apiKey"]
        .every(key => String(config[key] || "").trim()));
    for (const config of configs) {
      const results = { environment: config.environment, checked: 0, updated: 0, failed: 0 };
      try {
        await migrateAcsTrackingOrders(config.environment);
        const client = createAcsClient(config);
        const snapshots = await db.collection("orders")
          .where("acsShipment.environment", "==", config.environment)
          .where("acsShipment.trackingActive", "==", true)
          .limit(100)
          .get();
        results.checked = snapshots.size;
        for (const snapshot of snapshots.docs) {
          try {
            const result = await pollAcsTrackingOrder(snapshot, client, config);
            if (!result.skipped) results.updated += 1;
          } catch (err) {
            results.failed += 1;
            logger.error("ACS tracking poll failed for order", {
              environment: config.environment,
              orderId: snapshot.id,
              voucherNo: String(snapshot.data()?.acsShipment?.voucherNo || ""),
              error: err.message || "ACS tracking failed",
            });
          }
        }
      } catch (err) {
        results.failed += 1;
        logger.error("ACS tracking poll failed for environment", { environment: config.environment, error: err.message || "ACS tracking failed" });
      }
      await db.collection("acsTrackingHealth").doc(config.environment).set({ ...results, lastRunAt: now() }, { merge: true });
      logger.info("ACS tracking poll completed", results);
    }
  }
);

async function adminBoxNowAction(body = {}, adminUser = {}, req = null) {
  const action = String(body.action || "").trim();
  const settings = await getEffectiveBoxNowSettings(req, { includeSecrets: true, forceLocalEnvironment: false });
  const config = boxNowEnvConfig(settings, body.environment || settings.activeEnvironment);
  const safeEnvironment = config.environment;

  if (action === "fetchBulkOrderLabels") {
    const orderIds = [...new Set((Array.isArray(body.orderIds) ? body.orderIds : [])
      .map(value => String(value || "").trim()).filter(Boolean))];
    if (!orderIds.length) throw new Error("Select at least one order");
    if (orderIds.length > 50) throw new Error("Select no more than 50 orders at a time");

    const snapshots = await Promise.all(orderIds.map(id => db.collection("orders").doc(id).get()));
    const missing = snapshots.filter(snapshot => !snapshot.exists).map(snapshot => snapshot.id);
    if (missing.length) throw new Error(`Orders not found: ${missing.join(", ")}`);
    const ordersToPrint = snapshots.map(snapshot => ({ id: snapshot.id, ...snapshot.data() }));
    const tokenPromises = new Map();
    const brandedLabels = await Promise.all(ordersToPrint.map(async order => {
      const shipment = order.boxNowShipment || {};
      const environment = sanitizeBoxNowEnvironment(shipment.environment || settings.activeEnvironment);
      const orderConfig = boxNowEnvConfig(settings, environment);
      if (!tokenPromises.has(environment)) tokenPromises.set(environment, getBoxNowAccessToken(orderConfig));
      const { token } = await tokenPromises.get(environment);
      const requestIds = [
        shipment.deliveryRequestId,
        ...(Array.isArray(shipment.deliveryRequestIds) ? shipment.deliveryRequestIds : []),
        order.orderNumber,
      ].map(value => String(value || "").trim()).filter(Boolean);
      const parcelId = Array.isArray(shipment.parcelIds) ? String(shipment.parcelIds[0] || "").trim() : "";
      if (!requestIds.length && !parcelId) throw new Error(`${order.orderNumber || order.id} has no BOX NOW shipment`);

      let response = null;
      for (const id of requestIds) {
        response = await boxNowApiRequest(orderConfig, `/api/v1/delivery-requests/${encodeURIComponent(id)}/label.pdf`, {
          raw: true,
          token,
          headers: { accept: "application/pdf" },
        });
        if (response.ok) break;
      }
      if ((!response || !response.ok) && parcelId) {
        response = await boxNowApiRequest(orderConfig, `/api/v1/parcels/${encodeURIComponent(parcelId)}/label.pdf`, {
          raw: true,
          token,
          headers: { accept: "application/pdf" },
        });
      }
      if (!response?.ok || !response.buffer) {
        throw new Error(`BOX NOW label unavailable for ${order.orderNumber || order.id} (${response?.status || "unknown"})`);
      }
      return brandBoxNowLabelPdf(response.buffer);
    }));

    const combined = await composeA4BoxNowLabels(brandedLabels, { labelWidthCm: 9 });
    return {
      ok: true,
      action,
      result: compactBoxNowResult({ ok: true, status: 200, contentType: "application/pdf", buffer: combined.buffer }),
      layout: combined.layout,
      orderNumbers: ordersToPrint.map(order => order.orderNumber || order.id),
    };
  }

  if (action === "createOrderDelivery") {
    const orderId = String(body.orderId || "").trim();
    if (!orderId) throw new Error("Missing order ID");
    // Order vouchers must follow the server-side active environment. The console
    // loads orders before settings, so a freshly opened page can briefly retain
    // its client-side "stage" default and must not be allowed to override live.
    const orderConfig = boxNowEnvConfig(settings, settings.activeEnvironment);
    return {
      ok: true,
      action,
      environment: orderConfig.environment,
      result: await createBoxNowDeliveryForOrder(orderId, {
        environment: orderConfig.environment,
        force: body.force === true,
        paymentMode: body.paymentMode || "",
        compartmentSize: body.compartmentSize,
        amountToBeCollectedCents: body.amountToBeCollectedCents,
        req,
      }, adminUser),
    };
  }

  if (action === "buildOrderDeliveryPayload") {
    const orderId = String(body.orderId || "").trim();
    if (!orderId) throw new Error("Missing order ID");
    const snap = await db.collection("orders").doc(orderId).get();
    if (!snap.exists) throw new Error("Order not found");
    const order = { id: snap.id, ...snap.data() };
    const productsMap = await getProductsMap({ includeInactive: true });
    const destinationEmail = await resolveBoxNowDestinationEmail(order);
    const orderConfig = boxNowEnvConfig(settings, settings.activeEnvironment);
    return {
      ok: true,
      action,
      environment: orderConfig.environment,
      result: buildBoxNowDeliveryRequest(order, orderConfig, productsMap, {
        paymentMode: body.paymentMode || "",
        compartmentSize: body.compartmentSize,
        amountToBeCollectedCents: body.amountToBeCollectedCents,
        destinationEmail,
      }),
    };
  }

  if (action === "verifyWebhookSample") {
    const payload = body.payload && typeof body.payload === "object" ? body.payload : {};
    const verified = verifyBoxNowWebhookPayload(JSON.stringify(payload), payload, config.webhookSecret);
    return { ok: true, action, environment: safeEnvironment, result: verified };
  }

  if (action === "createStagingTestDelivery") {
    const stageConfig = boxNowEnvConfig(settings, "stage");
    const productsMap = await getProductsMap();
    const testProductId = Object.keys(productsMap).find(id => productsMap[id]?.active !== false);
    if (!testProductId) throw new Error("Create or activate at least one product before generating a staging test parcel");
    if (!stageConfig.originContactNumber) throw new Error("Set the staging BOX NOW origin phone before generating a test parcel");

    const testOrder = await createManualOrderFromAdmin({
      orderNumber: `BOXNOW-TEST-${Date.now()}`,
      customer: {
        name: "GRUBZ BOX NOW Test",
        email: stageConfig.originContactEmail || GRUBZ_INFO_EMAIL,
        phone: stageConfig.originContactNumber,
      },
      shipping: {
        deliveryMethod: "boxnow",
        name: "GRUBZ BOX NOW Test",
        phone: stageConfig.originContactNumber,
        boxNow: {
          id: BOXNOW_STAGE_TEST_DESTINATION_LOCATION_ID,
          name: "BOX NOW staging test locker",
        },
      },
      items: [{ id: testProductId, qty: 1 }],
      amountTotalOverride: 0,
      status: "test",
      paymentStatus: "test",
      notes: "Automatically generated BOX NOW staging webhook test order. Do not fulfill.",
    }, adminUser);

    let shipment;
    try {
      shipment = await createBoxNowDeliveryForOrder(testOrder.id, {
        environment: "stage",
        paymentMode: "prepaid",
        compartmentSize: 2,
        amountToBeCollectedCents: 0,
        req,
      }, adminUser);
    } catch (err) {
      await db.collection("orders").doc(testOrder.id).set({
        boxNowTestCreationError: err.message || "Staging delivery creation failed",
        updatedAt: now(),
      }, { merge: true });
      throw err;
    }

    const parcelId = String(shipment.parcelIds?.[0] || "").trim();
    let voucher = null;
    let voucherError = "";
    if (parcelId) {
      const { token: stageToken } = await getBoxNowAccessToken(stageConfig);
      const labelResponse = await boxNowApiRequest(
        stageConfig,
        `/api/v1/parcels/${encodeURIComponent(parcelId)}/label.pdf`,
        { raw: true, token: stageToken, headers: { accept: "application/pdf" } }
      );
      if (labelResponse.ok) {
        const prepared = await prepareA4BoxNowLabelPdf(labelResponse.buffer);
        labelResponse.buffer = prepared.buffer;
        labelResponse.contentType = "application/pdf";
        voucher = compactBoxNowResult(labelResponse);
      }
      else voucherError = `Voucher could not be downloaded (${labelResponse.status})`;
    } else {
      voucherError = "BOX NOW created the delivery request without returning a parcel ID";
    }

    return {
      ok: true,
      action,
      environment: "stage",
      activeEnvironmentUnchanged: settings.activeEnvironment,
      order: {
        id: testOrder.id,
        orderNumber: testOrder.orderNumber,
        productId: testProductId,
      },
      shipment,
      parcelId,
      voucher,
      voucherError,
    };
  }

  if (action === "webhookStatus") {
    const webhookUrl = `${GRUBZ_URL}/api/boxnow/webhook/${safeEnvironment}`;
    const healthSnap = await db.collection("boxNowWebhookHealth").doc(safeEnvironment).get();
    const health = healthSnap.exists ? healthSnap.data() : null;
    const [attemptsSnap, verifiedSnap] = await Promise.all([
      db.collection("boxNowWebhookAttempts").doc(safeEnvironment).collection("attempts")
        .orderBy("receivedAt", "desc").limit(50).get(),
      db.collection("boxNowWebhookEvents").orderBy("receivedAt", "desc").limit(50).get(),
    ]);
    const attempts = attemptsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    const recordedEventIds = new Set(attempts.map(item => String(item.eventId || "")).filter(Boolean));
    const legacyVerifiedAttempts = verifiedSnap.docs
      .map(doc => ({ id: doc.id, ...(doc.data() || {}) }))
      .filter(item => String(item.parsed?.environment || "") === safeEnvironment && !recordedEventIds.has(item.id))
      .map(item => ({
        id: `event_${item.id}`,
        receivedAt: item.receivedAt || null,
        method: "POST",
        httpStatus: 200,
        outcome: "verified",
        verificationReason: "verified",
        eventId: item.id,
        event: item.parsed?.event || "",
        orderNumber: item.parsed?.orderNumber || "",
        parcelId: item.parsed?.parcelId || "",
        historical: true,
      }));
    const webhookAttempts = [...attempts, ...legacyVerifiedAttempts]
      .sort((a, b) => millisFromTimestamp(b.receivedAt) - millisFromTimestamp(a.receivedAt))
      .slice(0, 50);
    return {
      ok: true,
      action,
      environment: safeEnvironment,
      webhookUrl,
      webhookSecretConfigured: Boolean(config.webhookSecret),
      registrationManagedBy: "BOX NOW",
      lastVerifiedEvent: health ? {
        eventId: health.eventId || "",
        event: health.event || "",
        orderNumber: health.orderNumber || "",
        parcelId: health.parcelId || "",
        eventTime: health.eventTime || "",
        receivedAt: health.receivedAt || null,
      } : null,
      webhookAttempts,
      attemptRetentionStarted: attempts.length ? attempts[attempts.length - 1].receivedAt || null : null,
    };
  }

  const tokenInfo = await getBoxNowAccessToken(config);
  const token = tokenInfo.token;

  if (action === "testAuth") {
    return {
      ok: true,
      action,
      environment: safeEnvironment,
      result: {
        tokenType: tokenInfo.tokenType,
        expiresIn: tokenInfo.expiresIn,
        tokenMasked: maskedSecret(token),
        clientIdMasked: maskedSecret(config.clientId),
        partnerIdMasked: maskedSecret(config.partnerId),
        partnerIdSet: Boolean(config.partnerId),
        apiBaseUrl: config.apiBaseUrl,
      },
    };
  }

  if (action === "listOrigins") {
    const response = await boxNowApiRequest(config, "/origins", {
      locationApi: true,
      token,
      headers: { accept: "application/json" },
    });
    return { ok: response.ok, action, environment: safeEnvironment, result: compactBoxNowResult(response) };
  }

  if (action === "listDestinations") {
    const params = new URLSearchParams();
    if (body.latlng) params.set("latlng", String(body.latlng).trim());
    if (body.radius) params.set("radius", String(body.radius).trim());
    if (body.requiredSize) params.set("requiredSize", String(body.requiredSize).trim());
    if (body.locationType) params.set("locationType", String(body.locationType).trim());
    const path = `/destinations${params.toString() ? `?${params}` : ""}`;
    const response = await boxNowApiRequest(config, path, {
      locationApi: true,
      token,
      headers: { accept: "application/json" },
    });
    return { ok: response.ok, action, environment: safeEnvironment, result: compactBoxNowResult(response) };
  }

  if (action === "findDestinationById") {
    const lockerId = String(body.lockerId || "").trim();
    if (!lockerId) throw new Error("Enter a BOX NOW locker ID");
    const response = await fetch("https://boxlockersloadfiles.blob.core.windows.net/lockersallsizes/allgr.json", {
      headers: { accept: "application/json" },
    });
    if (!response.ok) throw new Error(`BOX NOW Locker Finder lookup failed (${response.status})`);
    const finderData = await response.json();
    const locker = normalizeBoxNowFinderLocker(finderData?.[lockerId]);
    if (!locker) {
      return {
        ok: true,
        action,
        environment: safeEnvironment,
        found: false,
        locker: null,
        message: `BOX NOW locker ${lockerId} was not found in the official Locker Finder`,
      };
    }
    return { ok: true, action, environment: safeEnvironment, found: true, source: "boxnow-locker-finder", locker };
  }

  if (action === "checkAddressDelivery") {
    const response = await boxNowApiRequest(config, "/api/v2/delivery-requests:checkAddressDelivery", {
      method: "POST",
      token,
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify(body.payload || {}),
    });
    return { ok: response.ok, action, environment: safeEnvironment, result: compactBoxNowResult(response) };
  }

  if (action === "fetchParcelLabel" || action === "fetchOrderLabel") {
    const type = String(body.type || "pdf").trim().toLowerCase() === "zpl" ? "zpl" : "pdf";
    const parcelId = String(body.parcelId || "").trim();
    const parcelIds = [...new Set([
      ...(Array.isArray(body.parcelIds) ? body.parcelIds : []),
      parcelId,
    ].map(value => String(value || "").trim()).filter(Boolean))];
    const orderCandidates = [
      body.deliveryRequestId,
      body.orderNumber,
      ...(Array.isArray(body.deliveryRequestIds) ? body.deliveryRequestIds : []),
    ].map(value => String(value || "").trim()).filter(Boolean);
    if (action === "fetchParcelLabel" && type === "pdf" && parcelIds.length > 1) {
      const labelResponses = await Promise.all(parcelIds.map(id => boxNowApiRequest(
        config,
        `/api/v1/parcels/${encodeURIComponent(id)}/label.pdf`,
        { raw: true, token, headers: { accept: "application/pdf" } }
      )));
      const failedIndex = labelResponses.findIndex(response => !response?.ok || !response.buffer);
      if (failedIndex >= 0) {
        const failed = labelResponses[failedIndex];
        throw new Error(`BOX NOW label unavailable for parcel ${parcelIds[failedIndex]} (${failed?.status || "unknown"})`);
      }
      const brandedLabels = await Promise.all(labelResponses.map(response => brandBoxNowLabelPdf(response.buffer)));
      const combined = await composeA4BoxNowLabels(brandedLabels, { labelWidthCm: 9 });
      return {
        ok: true,
        action,
        environment: safeEnvironment,
        labelId: parcelIds.join(","),
        labelIds: parcelIds,
        source: "parcels",
        result: compactBoxNowResult({
          ok: true,
          status: 200,
          contentType: "application/pdf",
          buffer: combined.buffer,
          layout: combined.layout,
        }),
      };
    }
    if (action === "fetchParcelLabel" && type === "pdf" && orderCandidates.length) {
      for (const id of orderCandidates) {
        const completeLabel = await boxNowApiRequest(
          config,
          `/api/v1/delivery-requests/${encodeURIComponent(id)}/label.pdf`,
          { raw: true, token, headers: { accept: "application/pdf" } }
        );
        if (!completeLabel.ok || !completeLabel.buffer) continue;
        const prepared = await prepareA4BoxNowLabelPdf(completeLabel.buffer);
        completeLabel.buffer = prepared.buffer;
        completeLabel.contentType = "application/pdf";
        completeLabel.layout = prepared.layout;
        return {
          ok: true,
          action,
          environment: safeEnvironment,
          labelId: id,
          source: "delivery-request",
          result: compactBoxNowResult(completeLabel),
        };
      }
    }
    const ids = action === "fetchOrderLabel" ? orderCandidates : [parcelId || String(body.orderNumber || "").trim()].filter(Boolean);
    if (!ids.length) throw new Error(action === "fetchOrderLabel" ? "Enter an order number" : "Enter a parcel ID");
    let response = null;
    let labelId = "";
    for (const id of ids) {
      const path = action === "fetchOrderLabel"
        ? `/api/v1/delivery-requests/${encodeURIComponent(id)}/label.${type}`
        : `/api/v1/parcels/${encodeURIComponent(id)}/label.${type}`;
      response = await boxNowApiRequest(config, path, {
        raw: true,
        token,
        headers: { accept: type === "pdf" ? "application/pdf" : "text/plain" },
      });
      labelId = id;
      if (response.ok) break;
    }
    let source = action === "fetchOrderLabel" ? "order" : "parcel";
    if (action === "fetchOrderLabel" && response && !response.ok && response.status === 404 && parcelId) {
      response = await boxNowApiRequest(config, `/api/v1/parcels/${encodeURIComponent(parcelId)}/label.${type}`, {
        raw: true,
        token,
        headers: { accept: type === "pdf" ? "application/pdf" : "text/plain" },
      });
      labelId = parcelId;
      source = "parcel-fallback";
    }
    if (type === "pdf" && response?.ok && response.buffer) {
      const prepared = await prepareA4BoxNowLabelPdf(response.buffer);
      response.buffer = prepared.buffer;
      response.contentType = "application/pdf";
      response.layout = prepared.layout;
    }
    return { ok: response.ok, action, environment: safeEnvironment, labelId, source, result: compactBoxNowResult(response) };
  }

  if (action === "cancelParcel") {
    const parcelId = String(body.parcelId || "").trim();
    if (!parcelId) throw new Error("Enter a parcel ID");
    const response = await boxNowApiRequest(config, `/api/v1/parcels/${encodeURIComponent(parcelId)}:cancel`, {
      method: "POST",
      token,
      headers: { accept: "application/json" },
    });
    return { ok: response.ok, action, environment: safeEnvironment, result: compactBoxNowResult(response) };
  }

  throw new Error("Unknown BOX NOW action");
}

exports.adminBoxNow = onRequest(
  {
    region: "europe-west1",
    invoker: "public",
    secrets: [
      BOXNOW_CLIENT_ID,
      BOXNOW_CLIENT_SECRET,
      BOXNOW_PARTNER_ID,
    ],
    cors: ALLOWED_ORIGIN_LIST,
  },
  async (req, res) => {
    try {
      if (req.method === "OPTIONS") return res.status(204).end();
      if (req.method !== "POST") return jsonError(res, 405, "Use POST");
      const adminUser = await requireAdmin(req);
      const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
      const result = await adminBoxNowAction(body, adminUser, req);
      return res.json(result);
    } catch (err) {
      return adminError(res, err);
    }
  }
);

exports.marketingEvents = onRequest(
  { region: "europe-west1", invoker: "public", cors: ALLOWED_ORIGIN_LIST },
  async (req, res) => {
    try {
      if (req.method === "OPTIONS") return res.status(204).end();
      if (req.method !== "POST") return jsonError(res, 405, "Use POST");
      const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
      const action = String(body.action || "").trim();
      const email = normalizedEmail(body.email || body.customer?.email || "");
      const sessionId = marketingSessionId(body.sessionId || "");
      const createdAt = now();
      const common = {
        email,
        name: String(body.name || body.customer?.name || "").trim().slice(0, 180),
        phone: String(body.phone || body.customer?.phone || "").trim().slice(0, 80),
        source: String(body.source || action || "website").trim().slice(0, 80),
        language: String(body.language || "").trim().slice(0, 20),
        sessionId,
        userAgent: String(req.get("user-agent") || "").slice(0, 500),
        referrer: String(body.referrer || req.get("referer") || "").slice(0, 500),
        updatedAt: createdAt,
      };

      if (action === "first_order_offer") {
        if (!email) return jsonError(res, 400, "Enter a valid email address");
        const marketing = await getMarketingSettings();
        const couponCode = normalizeCouponCode(body.couponCode || marketing.firstOrderOffer?.couponCode || "WELCOME10");
        const id = marketingDocId("lead", email);
        const ref = db.collection(MARKETING_LEADS_COLLECTION).doc(id);
        const snap = await ref.get();
        await ref.set({
          ...common,
          couponCode,
          status: snap.exists ? (snap.data()?.status || "captured") : "captured",
          createdAt: snap.exists ? (snap.data()?.createdAt || createdAt) : createdAt,
        }, { merge: true });
        return res.json({ ok: true, lead: publicMarketingRecord(id, { ...(snap.data() || {}), ...common, couponCode, status: "captured" }) });
      }

      if (action === "abandoned_cart" || action === "checkout_started" || action === "cart_cleared") {
        const cartItems = marketingCartItems(body.items || body.cartItems || []);
        if (!email && !sessionId) return jsonError(res, 400, "Missing cart identity");
        const id = marketingDocId("cart", email || sessionId);
        const ref = db.collection(ABANDONED_CARTS_COLLECTION).doc(id);
        const snap = await ref.get();
        const status = action === "checkout_started"
          ? "checkout_started"
          : action === "cart_cleared"
            ? "cleared"
            : "active";
        await ref.set({
          ...common,
          status,
          cartItems,
          cartValueCents: Math.max(0, Math.round(Number(body.cartValueCents || body.cartValue || 0))),
          couponCode: normalizeCouponCode(body.couponCode || ""),
          createdAt: snap.exists ? (snap.data()?.createdAt || createdAt) : createdAt,
          lastCartAt: createdAt,
        }, { merge: true });
        return res.json({ ok: true, cart: publicMarketingRecord(id, { ...(snap.data() || {}), ...common, status, cartItems }) });
      }

      return jsonError(res, 400, "Unknown marketing action");
    } catch (err) {
      logger.warn("marketingEvents failed", err);
      return jsonError(res, err.status || 400, err.message || "Marketing event failed");
    }
  }
);

const MARKETING_CALENDAR_STARTERS = [
  { title:"New Year's Day", titleEl:"Πρωτοχρονιά", monthDay:"01-01", categories:["holiday"], audiences:["general"], objective:"community", relevance:"medium", description:"A warm new-year message focused on fresh routines and caring well for animals and gardens." },
  { title:"World Wetlands Day", titleEl:"Παγκόσμια Ημέρα Υγροτόπων", monthDay:"02-02", categories:["sustainability", "fish"], audiences:["fish", "general"], objective:"education", relevance:"medium", description:"Connect biodiversity, water habitats, and responsible care without forcing a product promotion." },
  { title:"World Wildlife Day", titleEl:"Παγκόσμια Ημέρα Άγριας Ζωής", monthDay:"03-03", categories:["animal", "sustainability"], audiences:["general", "reptiles", "birds"], objective:"education", relevance:"high", description:"Celebrate wildlife and responsible animal care with a conservation-first message." },
  { title:"International Day of Forests", titleEl:"Διεθνής Ημέρα Δασών", monthDay:"03-21", categories:["sustainability", "garden"], audiences:["gardeners", "general"], objective:"awareness", relevance:"medium", description:"Use the lower-footprint insect nutrition and circular-growing story carefully." },
  { title:"Orthodox Easter", titleEl:"Ορθόδοξο Πάσχα", recurrence:"orthodox_easter_offset", easterOffsetDays:0, categories:["holiday", "culture"], audiences:["general", "chickens"], objective:"community", relevance:"high", description:"A Greece-relevant seasonal message; avoid treating eggs or chicks as novelty gifts." },
  { title:"Earth Day", titleEl:"Ημέρα της Γης", monthDay:"04-22", categories:["sustainability", "garden"], audiences:["general", "gardeners"], objective:"education", relevance:"high", description:"Explain insect protein or frass through concrete circular-economy context; avoid unsupported environmental figures." },
  { title:"World Bee Day", titleEl:"Παγκόσμια Ημέρα Μέλισσας", monthDay:"05-20", categories:["animal", "garden", "sustainability"], audiences:["gardeners", "general"], objective:"education", relevance:"medium", description:"Pollinator-friendly gardening education; GRUBZ can remain a supporting brand presence." },
  { title:"World Environment Day", titleEl:"Παγκόσμια Ημέρα Περιβάλλοντος", monthDay:"06-05", categories:["sustainability"], audiences:["general", "retailers"], objective:"awareness", relevance:"high", description:"Talk about practical sustainability and Greece-made insect nutrition without unverified comparisons." },
  { title:"World Snake Day", titleEl:"Παγκόσμια Ημέρα Φιδιού", monthDay:"07-16", categories:["reptile", "animal"], audiences:["reptiles"], objective:"education", relevance:"medium", description:"A reptile appreciation and responsible-care post; do not imply dried larvae suit every snake species." },
  { title:"World Lizard Day", titleEl:"Παγκόσμια Ημέρα Σαύρας", monthDay:"08-14", categories:["reptile", "animal"], audiences:["reptiles"], objective:"engagement", relevance:"high", description:"Invite keepers to share their reptiles and discuss species-appropriate feeding variety." },
  { title:"World Animal Day", titleEl:"Παγκόσμια Ημέρα Ζώων", monthDay:"10-04", categories:["animal"], audiences:["general", "chickens", "reptiles", "birds", "fish"], objective:"community", relevance:"high", description:"Celebrate everyday animal care across the GRUBZ community." },
  { title:"World Egg Day", titleEl:"Παγκόσμια Ημέρα Αυγού", date:"2026-10-09", recurrence:"one_time", categories:["chicken", "food"], audiences:["chickens"], objective:"engagement", relevance:"high", description:"Celebrate flock routines and egg collecting without claiming increased egg production." },
  { title:"World Food Day", titleEl:"Παγκόσμια Ημέρα Διατροφής", monthDay:"10-16", categories:["food", "sustainability"], audiences:["general", "retailers"], objective:"education", relevance:"high", description:"Discuss resilient food systems and insect nutrition in a factual, accessible way." },
  { title:"Saint Demetrius name day", titleEl:"Εορτή Αγίου Δημητρίου", monthDay:"10-26", categories:["name_day", "culture"], audiences:["general"], objective:"community", relevance:"medium", description:"A friendly Greek name-day greeting for Dimitris and Dimitra; keep the brand mention light." },
  { title:"Ohi Day", titleEl:"Επέτειος του Όχι", monthDay:"10-28", categories:["holiday", "culture"], audiences:["general"], objective:"community", relevance:"high", sourceLabel:"Gov.gr official holidays", sourceUrl:"https://www.gov.gr/el/sdg/work-and-retirement/terms-and-conditions-of-employment/general/official-holidays", description:"A respectful Greek national-day message. Keep commercial promotion separate and subdued." },
  { title:"Halloween", titleEl:"Halloween", monthDay:"10-31", categories:["culture", "seasonal"], audiences:["general", "reptiles"], objective:"engagement", relevance:"experimental", description:"A playful visual opportunity for reptiles, insects, and nocturnal animals; avoid presenting it as a Greek holiday." },
  { title:"World Vegan Day", titleEl:"Παγκόσμια Ημέρα Αυστηρής Χορτοφαγίας", monthDay:"11-01", categories:["food", "sustainability", "garden"], audiences:["gardeners", "general"], objective:"education", relevance:"experimental", description:"Use only for plant-growing or frass education. Do not market animal feed products as vegan." },
  { title:"Archangels name day", titleEl:"Εορτή Ταξιαρχών", monthDay:"11-08", categories:["name_day", "culture"], audiences:["general"], objective:"community", relevance:"medium", sourceLabel:"Greek name-day calendar", sourceUrl:"https://www.behindthename.com/namedays/country/greece", description:"Name-day greeting for Michalis, Angelos, Angeliki, Gabriel, Raphael, Stamatis, and related names." },
  { title:"Athens Polytechnic anniversary", titleEl:"Επέτειος Πολυτεχνείου", monthDay:"11-17", categories:["culture"], audiences:["general"], objective:"community", relevance:"medium", description:"A respectful remembrance post only; do not attach a discount or sales push." },
  { title:"Saint Catherine name day", titleEl:"Εορτή Αγίας Αικατερίνης", monthDay:"11-25", categories:["name_day", "culture"], audiences:["general"], objective:"community", relevance:"medium", sourceLabel:"Greek name-day calendar", sourceUrl:"https://www.behindthename.com/namedays/country/greece", description:"Name-day greeting for Katerina, Aikaterini, and related names." },
  { title:"Black Friday", titleEl:"Black Friday", date:"2026-11-27", recurrence:"one_time", categories:["seasonal"], audiences:["general", "retailers"], objective:"sales", relevance:"high", description:"Commercial campaign opportunity. Confirm inventory, margin, offer terms, and fulfilment capacity before drafting any discount." },
  { title:"Saint Andrew name day", titleEl:"Εορτή Αγίου Ανδρέα", monthDay:"11-30", categories:["name_day", "culture"], audiences:["general"], objective:"community", relevance:"medium", sourceLabel:"Greek name-day calendar", sourceUrl:"https://www.behindthename.com/namedays/country/greece", description:"Name-day greeting for Andreas, Andriani, and related names." },
  { title:"Cyber Monday", titleEl:"Cyber Monday", date:"2026-11-30", recurrence:"one_time", categories:["seasonal"], audiences:["general"], objective:"sales", relevance:"medium", description:"Online-sales follow-up opportunity. Use only if a distinct, profitable offer and adequate stock are confirmed." },
  { title:"World Soil Day", titleEl:"Παγκόσμια Ημέρα Εδάφους", monthDay:"12-05", categories:["garden", "sustainability"], audiences:["gardeners"], objective:"education", relevance:"high", description:"A natural fit for Terragrub, soil care, composting, and practical growing education." },
  { title:"Saint Nicholas name day", titleEl:"Εορτή Αγίου Νικολάου", monthDay:"12-06", categories:["name_day", "culture"], audiences:["general"], objective:"community", relevance:"medium", sourceLabel:"Greek name-day calendar", sourceUrl:"https://www.behindthename.com/namedays/country/greece", description:"Name-day greeting for Nikos, Nikolaos, Nikoleta, and related names." },
  { title:"Saint Spyridon name day", titleEl:"Εορτή Αγίου Σπυρίδωνος", monthDay:"12-12", categories:["name_day", "culture"], audiences:["general"], objective:"community", relevance:"medium", sourceLabel:"Greek name-day calendar", sourceUrl:"https://www.behindthename.com/namedays/country/greece", description:"Name-day greeting for Spyros, Spyridon, and related names." },
  { title:"Christmas Day", titleEl:"Χριστούγεννα", monthDay:"12-25", categories:["holiday", "culture"], audiences:["general"], objective:"community", relevance:"high", description:"A warm seasonal greeting, optionally paired with responsible gifting and order deadlines." },
  { title:"Christmas name days", titleEl:"Εορτή Χρήστου και Χριστίνας", monthDay:"12-25", categories:["name_day", "culture"], audiences:["general"], objective:"community", relevance:"medium", sourceLabel:"Greek name-day calendar", sourceUrl:"https://www.behindthename.com/namedays/country/greece", description:"Name-day greeting for Christos, Christina, Chrysa, and related names." },
];

async function ensureMarketingCalendarStarters(adminUser = {}) {
  const snap = await db.collection(MARKETING_CALENDAR_COLLECTION).limit(500).get();
  const existingIds = new Set(snap.docs.map(doc => doc.id));
  const batch = db.batch(); let created = 0;
  for (const starter of MARKETING_CALENDAR_STARTERS) {
    const id = marketingDocId("calendar", starter.title);
    if (existingIds.has(id)) continue;
    const event = sanitizeMarketingEvent({ recurrence:"annual_fixed", reminderDays:[10, 2], enabled:true, sourceLabel:"GRUBZ verified starter calendar", lastVerified:dateKey(new Date()), ...starter });
    batch.set(db.collection(MARKETING_CALENDAR_COLLECTION).doc(id), { ...event, createdAt:now(), updatedAt:now(), createdBy:adminUser.uid || "calendar-bootstrap", updatedBy:adminUser.uid || "calendar-bootstrap" });
    created += 1;
  }
  if (created) await batch.commit();
  return created;
}

function publicMarketingCalendarEvent(id, data = {}) {
  const occurrence = nextOccurrence(data, new Date());
  return { id, ...data, nextOccurrence: occurrence ? dateKey(occurrence) : "" };
}

function marketingCalendarFallbackDraft(event = {}) {
  const audience = (event.audiences || []).join(", ") || "the GRUBZ community";
  return {
    angle: event.description || `Use ${event.title} as a useful, authentic conversation with ${audience}.`,
    socialCaption: `${event.title} is coming up. Share a practical, warm message that puts animal or plant care first and introduces GRUBZ only where it fits naturally.`,
    storyText: `${event.title} — how will you mark the day?`, newsletterSubject:`${event.title}: a timely idea from GRUBZ`,
    cta:"Discover GRUBZ", visualDirection:"Use a real animal, garden, or GRUBZ product photo that directly matches the occasion.",
  };
}

function marketingCalendarEmail(event, reminder) {
  const draft = { ...marketingCalendarFallbackDraft(event), ...(event.draft || {}) };
  const label = reminder.leadDays === 2 ? "Final reminder" : "Planning reminder";
  const consoleUrl = `${GRUBZ_URL}/console/#marketing`;
  const subject = `[GRUBZ Calendar] ${reminder.leadDays} days: ${event.title}`;
  const text = `${label}: ${event.title}\nEvent date: ${reminder.occurrenceKey}\nRelevance: ${event.relevance || "medium"}\nAudience: ${(event.audiences || []).join(", ") || "general"}\nObjective: ${event.objective || "engagement"}\n\nANGLE\n${draft.angle}\n\nSOCIAL CAPTION\n${draft.socialCaption}\n\nSTORY\n${draft.storyText}\n\nNEWSLETTER SUBJECT\n${draft.newsletterSubject}\n\nCTA\n${draft.cta}\n\nVISUAL\n${draft.visualDirection}\n\nReview in The Calendar: ${consoleUrl}`;
  const html = `<div style="font:15px/1.55 Arial,sans-serif;color:#27272a;max-width:680px"><p style="color:#a12b1f;font-weight:700">${escapeHtml(label)}</p><h1 style="font-size:24px">${escapeHtml(event.title)}</h1><p><strong>Event date:</strong> ${escapeHtml(reminder.occurrenceKey)}<br><strong>Relevance:</strong> ${escapeHtml(event.relevance || "medium")}<br><strong>Audience:</strong> ${escapeHtml((event.audiences || []).join(", ") || "general")}<br><strong>Objective:</strong> ${escapeHtml(event.objective || "engagement")}</p><h2 style="font-size:17px">Angle</h2><p>${escapeHtml(draft.angle)}</p><h2 style="font-size:17px">Social caption</h2><p style="white-space:pre-wrap">${escapeHtml(draft.socialCaption)}</p><h2 style="font-size:17px">Story text</h2><p>${escapeHtml(draft.storyText)}</p><h2 style="font-size:17px">Newsletter subject</h2><p>${escapeHtml(draft.newsletterSubject)}</p><h2 style="font-size:17px">CTA</h2><p>${escapeHtml(draft.cta)}</p><h2 style="font-size:17px">Visual direction</h2><p>${escapeHtml(draft.visualDirection)}</p><p><a href="${consoleUrl}" style="color:#a12b1f;font-weight:700">Review in The Calendar</a></p></div>`;
  return { subject, text, html };
}

async function sendMarketingCalendarReminder(event, reminder) {
  return sendEmail({ to:await systemNotificationRecipientEmail(), from:newsletterFromAddress(), ...marketingCalendarEmail(event, reminder), language:"en" });
}

exports.adminMarketingCalendar = onRequest(
  { region:"europe-west1", invoker:"public", cors:ALLOWED_ORIGIN_LIST, timeoutSeconds:300, secrets:[OPENAI_API_KEY, SMTP_USER, SMTP_PASS, ORDER_NOTIFICATION_FROM, META_PAGE_ACCESS_TOKEN, META_FACEBOOK_PAGE_ID, META_INSTAGRAM_ACCOUNT_ID] },
  async (req, res) => {
    try {
      if (req.method === "OPTIONS") return res.status(204).end();
      const adminUser = await requireAdmin(req);
      if (req.method === "GET") {
        const bootstrapped = await ensureMarketingCalendarStarters(adminUser);
        const [eventsSnap, remindersSnap] = await Promise.all([
          db.collection(MARKETING_CALENDAR_COLLECTION).limit(500).get(),
          db.collection(MARKETING_CALENDAR_REMINDERS_COLLECTION).orderBy("createdAt", "desc").limit(100).get(),
        ]);
        const events = eventsSnap.docs.map(doc => publicMarketingCalendarEvent(doc.id, doc.data())).sort((a, b) => String(a.nextOccurrence).localeCompare(String(b.nextOccurrence)) || a.title.localeCompare(b.title));
        return res.json({ events, reminders:remindersSnap.docs.map(doc => ({ id:doc.id, ...doc.data() })), bootstrapped });
      }
      const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
      const action = String(body.action || "save");
      if (action === "seed") {
        const created = await ensureMarketingCalendarStarters(adminUser);
        return res.json({ ok:true, created });
      }
      if (action === "delete") {
        const id = String(body.id || "").trim(); if (!id) return jsonError(res, 400, "Missing calendar event id.");
        await db.collection(MARKETING_CALENDAR_COLLECTION).doc(id).delete(); return res.json({ ok:true });
      }
      if (action === "generateDraft") {
        const input = sanitizeMarketingEvent(body.event || {}); const apiKey = String(OPENAI_API_KEY.value() || "").trim();
        if (!apiKey) return jsonError(res, 503, "OpenAI is not configured.");
        const client = new OpenAI({ apiKey });
        const response = await client.responses.create({ model:DEFAULT_CHATBOT_SETTINGS.model, store:false, max_output_tokens:1400,
          instructions:"Create a concise, accurate bilingual GRUBZ marketing draft for a calendar event. GRUBZ is a Greek ecommerce brand selling dried Black Soldier Fly larvae products for reptiles, birds, fish, and chickens, plus frass for plants. Return only valid JSON with keys angle, angleEn, socialCaption, socialCaptionEn, storyText, storyTextEn, newsletterSubject, newsletterSubjectEn, cta, ctaEn, visualDirection, visualDirectionEn. Fields without the En suffix must be natural Greek; every En field must be a faithful, natural English translation. The English visualDirectionEn must work as a standalone AI image prompt. Do not invent discounts, scientific claims, prices, availability, or guarantees. Never imply a product is suitable for every species. Keep the promotion useful and non-forced.", input:JSON.stringify(input) });
        const raw = responseTextFromOpenAI(response).trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
        let draft; try { draft = JSON.parse(raw); } catch { return jsonError(res, 502, "The draft generator returned an invalid response."); }
        return res.json({ ok:true, draft:sanitizeMarketingEvent({ ...input, draft }).draft });
      }
      if (action === "generateImage") {
        const input = sanitizeMarketingEvent(body.event || {});
        const apiKey = String(OPENAI_API_KEY.value() || "").trim();
        if (!apiKey) return jsonError(res, 503, "OpenAI image generation is not configured.");
        const requestedPrompt = String(body.prompt || input.draft?.visualDirectionEn || "").trim().slice(0, 4000);
        if (!requestedPrompt) return jsonError(res, 400, "Describe the image you want to create.");
        const client = new OpenAI({ apiKey });
        const prompt = [
          "Create a polished square social-media image for GRUBZ, a Greek ecommerce brand for dried Black Soldier Fly larvae products and insect frass.",
          `Calendar occasion: ${input.title}${input.titleEl ? ` / ${input.titleEl}` : ""}.`,
          `Creative direction: ${requestedPrompt}`,
          input.draft?.socialCaption ? `Post context: ${input.draft.socialCaption.slice(0, 1200)}` : "",
          "Use a natural, credible commercial-photography style. Keep animal and plant depictions anatomically realistic. Do not add text, logos, prices, discounts, packaging claims, or watermarks unless explicitly requested in the creative direction.",
        ].filter(Boolean).join("\n");
        const generated = await client.images.generate({
          model:"gpt-image-1.5", prompt, size:"1024x1024", quality:"medium", output_format:"jpeg", output_compression:85, n:1,
        });
        const base64 = String(generated.data?.[0]?.b64_json || "");
        if (!base64) return jsonError(res, 502, "The image generator returned no image.");
        const buffer = Buffer.from(base64, "base64");
        if (!buffer.length) return jsonError(res, 502, "The generated image was empty.");
        const stored = await saveProductImageToStorage({
          id:`calendar-ai-${Date.now()}`, contentType:"image/jpeg", buffer, ext:"jpg",
          bucketNames:[FIREBASE_STORAGE_BUCKET, "grubz-99b84.appspot.com"],
        });
        const publicToken = randomUUID();
        await db.collection(MARKETING_CALENDAR_IMAGES_COLLECTION).doc(publicToken).set({
          bucketName:stored.bucketName, path:stored.path, contentType:"image/jpeg", createdAt:now(), createdBy:adminUser.uid,
        });
        return res.json({ ok:true, image:`${GRUBZ_URL}/api/marketingImage?token=${encodeURIComponent(publicToken)}`, path:stored.path, prompt:requestedPrompt, generatedAt:new Date().toISOString() });
      }
      if (action === "test") {
        const input = sanitizeMarketingEvent(body.event || {}); const occurrence = nextOccurrence(input, new Date()) || new Date();
        const result = await sendMarketingCalendarReminder(input, { leadDays:2, occurrence, occurrenceKey:dateKey(occurrence) }); return res.json({ ok:true, result });
      }
      if (action === "publish") {
        const id = String(body.id || "").trim();
        if (!id || id.includes("/")) return jsonError(res, 400, "Save the calendar event before publishing.");
        const ref = db.collection(MARKETING_CALENDAR_COLLECTION).doc(id);
        const snap = await ref.get();
        if (!snap.exists) return jsonError(res, 404, "Calendar event not found.");
        const event = { id, ...snap.data() };
        const publishLanguage = body.language === "en" ? "en" : "el";
        const caption = String(publishLanguage === "en" ? event.draft?.socialCaptionEn : event.draft?.socialCaption || "").trim();
        const imageUrl = String(event.imageUrl || "").trim();
        if (!caption) return jsonError(res, 400, "Add and save a social caption before publishing.");
        if (!/^https:\/\//i.test(imageUrl)) return jsonError(res, 400, "Upload and save a public image before publishing.");
        const requested = [...new Set((Array.isArray(body.platforms) ? body.platforms : ["facebook", "instagram"])
          .map(String).filter(platform => ["facebook", "instagram"].includes(platform)))];
        if (!requested.length) return jsonError(res, 400, "Choose Facebook, Instagram, or both.");
        const results = [];
        for (const platform of requested) {
          try {
            const published = await publishMetaPost({
              post: { platform, content:caption, imageUrl },
              accessToken:secretValue(META_PAGE_ACCESS_TOKEN),
              pageId:secretValue(META_FACEBOOK_PAGE_ID),
              instagramAccountId:secretValue(META_INSTAGRAM_ACCOUNT_ID),
              version:process.env.META_GRAPH_API_VERSION || "v24.0",
            });
            results.push({ platform, language:publishLanguage, ok:true, postId:published.postId, permalink:published.permalink || "", publishedAt:new Date().toISOString() });
          } catch (err) {
            results.push({ platform, language:publishLanguage, ok:false, error:String(err.message || "Meta publishing failed").slice(0, 500), attemptedAt:new Date().toISOString() });
          }
        }
        const history = [...(Array.isArray(event.publicationHistory) ? event.publicationHistory : []), ...results].slice(-100);
        await ref.set({ publishLanguage, publicationHistory:history, lastPublicationResults:results, updatedAt:now(), updatedBy:adminUser.uid }, { merge:true });
        return res.status(results.every(result => result.ok) ? 200 : 207).json({ ok:results.every(result => result.ok), results, event:publicMarketingCalendarEvent(id, { ...event, publishLanguage, publicationHistory:history, lastPublicationResults:results }) });
      }
      const id = String(body.id || "").trim() || db.collection(MARKETING_CALENDAR_COLLECTION).doc().id; const ref = db.collection(MARKETING_CALENDAR_COLLECTION).doc(id); const previousSnap = await ref.get();
      const event = sanitizeMarketingEvent(body.event || body, previousSnap.exists ? previousSnap.data() : {});
      await ref.set({ ...event, createdAt:previousSnap.exists ? previousSnap.data().createdAt || now() : now(), updatedAt:now(), createdBy:previousSnap.exists ? previousSnap.data().createdBy || adminUser.uid : adminUser.uid, updatedBy:adminUser.uid }, { merge:true });
      return res.json({ ok:true, event:publicMarketingCalendarEvent(id, event) });
    } catch (err) { return adminError(res, err); }
  }
);

exports.marketingImage = onRequest(
  { region:"europe-west1", invoker:"public", cors:true },
  async (req, res) => {
    try {
      if (req.method === "OPTIONS") return res.status(204).end();
      if (req.method !== "GET") return jsonError(res, 405, "Use GET");
      const token = String(req.query.token || "").trim();
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(token)) return jsonError(res, 404, "Image not found");
      const snap = await db.collection(MARKETING_CALENDAR_IMAGES_COLLECTION).doc(token).get();
      const image = snap.exists ? snap.data() : null;
      if (!image?.bucketName || !image?.path) return jsonError(res, 404, "Image not found");
      const [buffer] = await getStorage().bucket(image.bucketName).file(image.path).download();
      res.set("Content-Type", image.contentType || "image/jpeg");
      res.set("Cache-Control", "public, max-age=31536000, immutable");
      return res.status(200).send(buffer);
    } catch (err) {
      logger.warn("marketingImage failed", { message:err.message || "Image delivery failed" });
      return jsonError(res, Number(err.code) === 404 ? 404 : 500, "Image not found");
    }
  }
);

exports.sendMarketingCalendarReminders = onSchedule(
  { region:"europe-west1", schedule:"0 9 * * *", timeZone:"Europe/Athens", secrets:[SMTP_USER, SMTP_PASS, ORDER_NOTIFICATION_FROM] },
  async () => {
    const today = new Date(); const snap = await db.collection(MARKETING_CALENDAR_COLLECTION).where("enabled", "==", true).limit(500).get();
    const notificationRecipient = await systemNotificationRecipientEmail();
    for (const eventDoc of snap.docs) {
      const event = { id:eventDoc.id, ...eventDoc.data() }; const reminder = dueReminder(event, today); if (!reminder) continue;
      const reminderId = `${eventDoc.id}_${reminder.occurrenceKey}_${reminder.leadDays}`; const reminderRef = db.collection(MARKETING_CALENDAR_REMINDERS_COLLECTION).doc(reminderId);
      const claimed = await db.runTransaction(async transaction => { const current = await transaction.get(reminderRef); if (current.exists && ["sending", "sent"].includes(current.data()?.status)) return false; transaction.set(reminderRef, { eventId:eventDoc.id, eventTitle:event.title, occurrenceDate:reminder.occurrenceKey, leadDays:reminder.leadDays, recipient:notificationRecipient, status:"sending", createdAt:current.exists ? current.data().createdAt || now() : now(), updatedAt:now() }, { merge:true }); return true; });
      if (!claimed) continue;
      try { const result = await sendMarketingCalendarReminder(event, reminder); await reminderRef.set({ status:result?.skipped ? "skipped" : "sent", result, sentAt:now(), updatedAt:now() }, { merge:true }); }
      catch (err) { logger.error("Marketing calendar reminder failed", { eventId:eventDoc.id, error:err.message }); await reminderRef.set({ status:"failed", error:String(err.message || "Email failed").slice(0, 1000), updatedAt:now() }, { merge:true }); }
    }
  }
);

exports.adminAbandonedCarts = onRequest(
  {
    region: "europe-west1",
    invoker: "public",
    cors: ALLOWED_ORIGIN_LIST,
  },
  async (req, res) => {
    try {
      if (req.method === "OPTIONS") return res.status(204).end();
      const adminUser = await requireAdmin(req);

      if (req.method === "GET") {
        const limit = Math.min(250, Math.max(1, Number(req.query.limit || 100)));
        const status = String(req.query.status || "").trim().toLowerCase();
        const snap = await db.collection(ABANDONED_CARTS_COLLECTION).orderBy("lastCartAt", "desc").limit(limit).get();
        const carts = snap.docs
          .map(doc => publicMarketingRecord(doc.id, doc.data()))
          .filter(cart => !status || status === "all" || cart.status === status);
        return res.json({ carts });
      }

      if (req.method === "PATCH") {
        const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
        const id = String(body.id || "").trim();
        if (!id) return jsonError(res, 400, "Missing abandoned cart id");
        const allowedStatuses = new Set(["active", "checkout_started", "cleared", "contacted", "recovered", "dismissed"]);
        const status = String(body.status || "").trim().toLowerCase();
        if (status && !allowedStatuses.has(status)) return jsonError(res, 400, "Invalid abandoned cart status");
        const notes = String(body.notes || "").trim().slice(0, 2000);
        const update = {
          updatedAt: now(),
          updatedBy: adminUser.uid,
        };
        if (status) {
          update.status = status;
          if (status === "contacted") update.contactedAt = now();
          if (status === "recovered") update.recoveredAt = now();
          if (status === "dismissed") update.dismissedAt = now();
        }
        if (body.notes != null) update.notes = notes;
        await db.collection(ABANDONED_CARTS_COLLECTION).doc(id).set(update, { merge: true });
        const snap = await db.collection(ABANDONED_CARTS_COLLECTION).doc(id).get();
        return res.json({ ok: true, cart: publicMarketingRecord(snap.id, snap.data() || {}) });
      }

      return jsonError(res, 405, "Use GET or PATCH");
    } catch (err) {
      logger.error("adminAbandonedCarts failed", { error: err.message || "Abandoned carts failed" });
      return adminError(res, err);
    }
  }
);

exports.trackEvent = onRequest(
  { region: "europe-west1", invoker: "public", cors: ALLOWED_ORIGIN_LIST },
  async (req, res) => {
    try {
      if (req.method === "OPTIONS") return res.status(204).end();
      if (req.method !== "POST") return jsonError(res, 405, "Use POST");
      const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
      const event = sanitizeAnalyticsEvent(body);
      const createdAt = now();
      const day = analyticsDayKey(new Date());
      const userAgent = analyticsSafeString(req.get("user-agent") || "", 500);
      await db.collection(ANALYTICS_EVENTS_COLLECTION).add({
        ...event,
        day,
        createdAt,
        userAgent,
      });
      const sessionRef = db.collection(ANALYTICS_SESSIONS_COLLECTION).doc(event.sessionId);
      await db.runTransaction(async tx => {
        const sessionDoc = await tx.get(sessionRef);
        tx.set(sessionRef, {
          sessionId: event.sessionId,
          firstSeenAt: sessionDoc.exists ? (sessionDoc.data()?.firstSeenAt || createdAt) : createdAt,
          lastSeenAt: createdAt,
          lastEvent: event.event,
          lastPage: event.page,
          language: event.language,
          device: event.device,
          referrer: event.referrer,
          attribution: event.attribution,
          eventCount: FieldValue.increment(1),
        }, { merge: true });
      });
      return res.json({ ok: true });
    } catch (err) {
      logger.warn("trackEvent failed", err);
      return jsonError(res, err.status || 400, err.message || "Analytics event failed");
    }
  }
);

async function saveGrubzExpenseInvoice(expenseId, invoice, uploadedBy) {
  const path = `expense-invoices/${expenseId}/${Date.now()}-${randomUUID()}`;
  let lastError = null;
  for (const bucketName of FIREBASE_STORAGE_BUCKET_FALLBACKS) {
    try {
      const bucket = getStorage().bucket(bucketName);
      await bucket.file(path).save(invoice.buffer, { resumable:false, metadata:{ contentType:invoice.contentType, cacheControl:"private, no-store, max-age=0", metadata:{ originalName:invoice.fileName, expenseId, uploadedBy } } });
      return { bucketName:bucket.name, path, fileName:invoice.fileName, contentType:invoice.contentType, size:invoice.buffer.length };
    } catch (err) {
      lastError = err;
      if (Number(err.code || 0) !== 404) break;
    }
  }
  throw lastError || new Error("Invoice storage failed");
}

async function deleteGrubzExpenseInvoice(invoice) {
  if (!invoice?.path || !invoice?.bucketName) return;
  await getStorage().bucket(invoice.bucketName).file(invoice.path).delete({ ignoreNotFound:true });
}

exports.adminGrubzExpenses = onRequest(
  { region:"europe-west1", invoker:"public", cors:ALLOWED_ORIGIN_LIST },
  async (req, res) => {
    res.set("Cache-Control", "no-store");
    try {
      if (req.method === "OPTIONS") return res.status(204).end();
      if (!["GET", "POST", "PATCH", "DELETE"].includes(req.method)) return jsonError(res, 405, "Use GET, POST, PATCH, or DELETE");
      const admin = await requireAdmin(req);
      const collection = db.collection(GRUBZ_EXPENSES_COLLECTION);
      if (req.method === "GET" && req.query.invoice) {
        const snap = await collection.doc(String(req.query.invoice)).get();
        const invoice = snap.exists ? snap.data()?.invoice : null;
        if (!invoice?.path || !invoice?.bucketName) return jsonError(res, 404, "Invoice not found");
        const [buffer] = await getStorage().bucket(invoice.bucketName).file(invoice.path).download();
        return res.json({ ok:true, invoice:{ fileName:invoice.fileName, contentType:invoice.contentType, dataBase64:buffer.toString("base64") } });
      }
      if (req.method === "GET") {
        const startDate = req.query.startDate ? expenseIsoDate(req.query.startDate, "startDate") : "";
        const endDate = req.query.endDate ? expenseIsoDate(req.query.endDate, "endDate") : "";
        if (startDate && endDate && startDate > endDate) return jsonError(res, 400, "startDate must not be after endDate");
        const snapshot = await collection.get();
        const expenses = snapshot.docs.map(doc => expenseView(doc.id, doc.data())).filter(item => (!startDate || item.date >= startDate) && (!endDate || item.date <= endDate)).sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
        return res.json({ ok:true, expenses, totals:{ amount:expenses.reduce((sum, item) => sum + item.amount, 0), currency:"EUR" } });
      }
      const id = String(req.query.id || req.body?.id || "").trim();
      if (req.method === "DELETE") {
        if (!id) return jsonError(res, 400, "Expense ID is required");
        const ref = collection.doc(id);
        const snap = await ref.get();
        if (!snap.exists) return jsonError(res, 404, "Expense not found");
        await deleteGrubzExpenseInvoice(snap.data()?.invoice);
        await ref.delete();
        return res.json({ ok:true, deleted:id });
      }
      const ref = id ? collection.doc(id) : collection.doc();
      const previous = await ref.get();
      if (req.method === "PATCH" && !previous.exists) return jsonError(res, 404, "Expense not found");
      const expense = sanitizeExpense(req.body?.expense || req.body || {});
      let invoice = previous.data()?.invoice || null;
      if (req.body?.invoiceDataUrl) {
        const parsed = parseInvoiceDataUrl(req.body.invoiceDataUrl, req.body.invoiceFileName);
        const nextInvoice = await saveGrubzExpenseInvoice(ref.id, parsed, admin.uid);
        await deleteGrubzExpenseInvoice(invoice).catch(err => logger.warn("Old GRUBZ expense invoice cleanup failed", { expenseId:ref.id, message:err.message }));
        invoice = nextInvoice;
      }
      if (req.body?.removeInvoice === true && invoice) {
        await deleteGrubzExpenseInvoice(invoice);
        invoice = null;
      }
      const timestamp = now();
      await ref.set({ ...expense, invoice, source:"grubz", createdAt:previous.data()?.createdAt || timestamp, createdBy:previous.data()?.createdBy || admin.uid, updatedAt:timestamp, updatedBy:admin.uid }, { merge:true });
      return res.status(req.method === "POST" ? 201 : 200).json({ ok:true, expense:expenseView(ref.id, (await ref.get()).data()) });
    } catch (err) {
      logger.error("GRUBZ expense request failed", { status:Number(err.status || 500), message:err.message });
      return jsonError(res, Number(err.status || 500), err.message || "Expense request failed");
    }
  }
);

exports.adminNomaProduction = onRequest(
  {
    region: "europe-west1",
    invoker: "public",
    cors: ALLOWED_ORIGIN_LIST,
    secrets: [NOMA_INTEGRATION_KEY, NOMA_INTEGRATION_KEYS, NOMA_CREDENTIAL_ENCRYPTION_KEY],
  },
  async (req, res) => {
    res.set("Cache-Control", "no-store");
    try {
      if (req.method === "OPTIONS") return res.status(204).end();
      if (!["GET", "POST", "DELETE"].includes(req.method)) return jsonError(res, 405, "Use GET, POST, or DELETE");
      const admin = await requireAdmin(req);
      let scopes = {};
      let keys = {};
      try { scopes = JSON.parse(process.env.NOMA_INTEGRATION_SCOPES || "{}"); } catch { throw Object.assign(new Error("NOMA_INTEGRATION_SCOPES is invalid"), { status:503, code:"not_configured" }); }
      try { keys = JSON.parse(secretValue(NOMA_INTEGRATION_KEYS, "{}")); } catch { throw Object.assign(new Error("NOMA_INTEGRATION_KEYS is invalid"), { status:503, code:"not_configured" }); }
      if (!Object.keys(scopes).length && secretValue(NOMA_INTEGRATION_KEY)) {
        scopes.primary = { tenantId:process.env.NOMA_TENANT_ID || "", farmId:process.env.NOMA_FARM_ID || "", label:"Primary" };
        keys.primary = secretValue(NOMA_INTEGRATION_KEY);
      }
      const settingsRef = db.doc(NOMA_FLOW_SETTINGS_DOC);
      const settingsSnap = await settingsRef.get();
      const integrationEnabled = settingsSnap.exists && settingsSnap.data()?.enabled === true;
      const savedConnections = settingsSnap.exists && settingsSnap.data()?.connections && typeof settingsSnap.data().connections === "object"
        ? settingsSnap.data().connections
        : {};
      const encryptedCredentials = settingsSnap.exists && settingsSnap.data()?.encryptedCredentials && typeof settingsSnap.data().encryptedCredentials === "object"
        ? settingsSnap.data().encryptedCredentials
        : {};
      const encryptionSecret = secretValue(NOMA_CREDENTIAL_ENCRYPTION_KEY);
      if (encryptionSecret) {
        Object.entries(encryptedCredentials).forEach(([id, encrypted]) => {
          keys[id] = decryptNomaCredential(encrypted, encryptionSecret);
        });
      }
      scopes = { ...scopes, ...savedConnections };
      const normalizeConnection = (id, scope) => ({
        id,
        label:String(scope?.label || id).trim(),
        tenantId:String(scope?.tenantId || "").trim(),
        farmId:String(scope?.farmId || "").trim(),
        configured:!!keys[id],
      });
      const validConnectionId = id => /^[a-z0-9][a-z0-9_-]{1,49}$/.test(id);
      if (req.method === "POST") {
        const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
        if (body.action === "setEnabled") {
          const enabled = body.enabled === true;
          await settingsRef.set({ enabled, updatedAt:now(), updatedBy:admin.uid }, { merge:true });
          return res.json({ ok:true, enabled });
        }
        if (!integrationEnabled) return jsonError(res, 409, "NOMA Flow integration is disabled");
        if (body.action === "syncInventoryPool" || body.action === "unlinkInventoryPool") {
          const poolId = String(body.poolId || "").trim();
          if (!poolId) return jsonError(res, 400, "Inventory pool is required");
          const poolRef = db.collection("inventoryPools").doc(poolId);
          const poolSnap = await poolRef.get();
          if (!poolSnap.exists) return jsonError(res, 404, "Inventory pool not found");
          if (body.action === "unlinkInventoryPool") {
            await poolRef.set({
              inventorySource:"manual",
              nomaConnectionId:FieldValue.delete(), nomaItemIds:FieldValue.delete(), nomaScope:FieldValue.delete(), nomaSyncedAt:FieldValue.delete(),
              updatedAt:now(), updatedBy:admin.uid,
            }, { merge:true });
            return res.json({ ok:true, pool:inventoryPoolView(poolId, (await poolRef.get()).data()) });
          }
          const connectionId = String(body.connectionId || "").trim();
          const connectionScope = scopes[connectionId];
          if (!connectionScope || !keys[connectionId]) return jsonError(res, 400, "Select a configured NOMA connection");
          const itemIds = Array.from(new Set(Array.isArray(body.itemIds) ? body.itemIds.map(value => String(value || "").trim()).filter(Boolean) : []));
          if (!itemIds.length || itemIds.length > 100) return jsonError(res, 400, "Select one or more NOMA inventory items");
          const inventory = await fetchNomaInventorySummary({
            baseUrl:nomaApiBaseUrl(), apiKey:keys[connectionId], timeoutMs:Number(process.env.NOMA_REQUEST_TIMEOUT_MS || 8000), retries:Number(process.env.NOMA_REQUEST_RETRIES || 2),
          });
          if (inventory.scope.tenantId !== String(connectionScope.tenantId) || inventory.scope.farmId !== String(connectionScope.farmId)) {
            return jsonError(res, 502, "NOMA inventory scope does not match the configured connection");
          }
          const selected = inventory.items.filter(item => itemIds.includes(item.id));
          if (selected.length !== itemIds.length) return jsonError(res, 400, "One or more selected NOMA inventory items no longer exist");
          if (selected.some(item => item.active === false)) return jsonError(res, 400, "Inactive NOMA inventory items cannot feed GRUBZ bulk inventory");
          if (selected.some(item => String(item.unit).trim().toLowerCase() !== "kg")) return jsonError(res, 400, "Bulk inventory can only sync NOMA items measured in kilograms");
          if (selected.some(item => !["Finished Product", "By-product"].includes(String(item.category)))) return jsonError(res, 400, "Only finished products and by-products can feed GRUBZ bulk inventory");
          const onHandGrams = Math.max(0, Math.round(selected.reduce((sum, item) => sum + Number(item.stock || 0), 0) * 1000));
          const previous = inventoryPoolView(poolId, poolSnap.data());
          const syncedAt = now();
          const transactionRef = db.collection("inventoryTransactions").doc();
          const batch = db.batch();
          batch.set(poolRef, {
            onHandGrams, inventorySource:"noma", nomaConnectionId:connectionId, nomaItemIds:itemIds,
            nomaScope:inventory.scope, nomaSyncedAt:syncedAt, updatedAt:syncedAt, updatedBy:admin.uid,
          }, { merge:true });
          batch.set(transactionRef, { poolId, type:"noma_sync", deltaGrams:onHandGrams - previous.onHandGrams, previousOnHandGrams:previous.onHandGrams, onHandGrams, connectionId, itemIds, createdAt:syncedAt, createdBy:admin.uid });
          await batch.commit();
          return res.json({ ok:true, pool:inventoryPoolView(poolId, (await poolRef.get()).data()), sourceItems:selected });
        }
        if (body.action === "saveCredential") {
          const apiKey = String(body.apiKey || "").trim();
          const metadata = await fetchNomaCredentialInfo({
            baseUrl:nomaApiBaseUrl(),
            apiKey,
            timeoutMs:Number(process.env.NOMA_REQUEST_TIMEOUT_MS || 8000),
            retries:Number(process.env.NOMA_REQUEST_RETRIES || 2),
          });
          if (!metadata.allowedScopes.includes("production:read")) return jsonError(res, 403, "NOMA credential does not include production:read");
          const suggestedId = String(metadata.clientId || "").trim().toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "");
          const id = String(body.connectionId || suggestedId || `noma-${createHash("sha256").update(apiKey).digest("hex").slice(0, 12)}`).trim().toLowerCase();
          if (!validConnectionId(id)) return jsonError(res, 400, "Invalid connection ID");
          const encrypted = encryptNomaCredential(apiKey, encryptionSecret);
          const connection = {
            label:String(body.label || metadata.name || id).trim().slice(0, 100),
            tenantId:String(metadata.scope.tenantId),
            farmId:String(metadata.scope.farmId),
          };
          await settingsRef.set({ credentialStoreInitialized:true }, { merge:true });
          await settingsRef.update({
            [`connections.${id}`]:connection,
            [`encryptedCredentials.${id}`]:encrypted,
            credentialUpdatedAt:now(),
            credentialUpdatedBy:admin.uid,
          });
          const persistedSnap = await settingsRef.get();
          const persisted = persistedSnap.data() || {};
          const persistedConnection = persisted.connections?.[id];
          if (!persistedConnection || !persisted.encryptedCredentials?.[id] ||
              persistedConnection.tenantId !== connection.tenantId || persistedConnection.farmId !== connection.farmId) {
            throw Object.assign(new Error("NOMA connection could not be verified after saving"), { status:500, code:"persistence_failed" });
          }
          return res.json({ ok:true, persisted:true, connection:{ id, ...connection, configured:true }, allowedScopes:metadata.allowedScopes, expiresAt:metadata.expiresAt || null });
        }
        if (body.action !== "saveConnection") return jsonError(res, 400, "Unsupported action");
        const input = body.connection || {};
        const id = String(input.id || "").trim().toLowerCase();
        const connection = normalizeConnection(id, input);
        if (!validConnectionId(id)) return jsonError(res, 400, "Connection ID must be 2-50 lowercase letters, numbers, underscores, or hyphens");
        if (!connection.tenantId || !connection.farmId) return jsonError(res, 400, "Tenant ID and farm ID are required");
        if (connection.label.length > 100 || connection.tenantId.length > 200 || connection.farmId.length > 200) return jsonError(res, 400, "Connection fields are too long");
        await settingsRef.set({ connectionStoreInitialized:true }, { merge:true });
        await settingsRef.update({
          [`connections.${id}`]:{ label:connection.label, tenantId:connection.tenantId, farmId:connection.farmId },
          updatedAt:now(),
          updatedBy:admin.uid,
        });
        return res.json({ ok:true, connection });
      }
      if (req.method === "DELETE") {
        if (!integrationEnabled) return jsonError(res, 409, "NOMA Flow integration is disabled");
        const id = String(req.query.connection || "").trim().toLowerCase();
        if (!validConnectionId(id)) return jsonError(res, 400, "Invalid connection ID");
        if (!Object.prototype.hasOwnProperty.call(savedConnections, id)) return jsonError(res, 400, "Only connections saved in Settings can be removed here");
        await settingsRef.update({
          [`connections.${id}`]:FieldValue.delete(),
          [`encryptedCredentials.${id}`]:FieldValue.delete(),
          updatedAt:now(),
          updatedBy:admin.uid,
        });
        return res.json({ ok:true, removed:id });
      }
      const connections = Object.entries(scopes).map(([id, scope]) => ({ id, label:String(scope?.label || id), tenantId:String(scope?.tenantId || ""), farmId:String(scope?.farmId || ""), configured:!!keys[id] })).filter(item => item.tenantId && item.farmId);
      if (req.query.action === "connections") return res.json({
        ok:true,
        connections,
        config:{
          enabled:integrationEnabled,
          baseUrl:nomaApiBaseUrl() || "Not configured",
          timeoutMs:Number(process.env.NOMA_REQUEST_TIMEOUT_MS || 8000),
          retries:Number(process.env.NOMA_REQUEST_RETRIES || 2),
          credentialStorageReady:!!encryptionSecret,
        },
      });
      if (!integrationEnabled) return jsonError(res, 409, "NOMA Flow integration is disabled");
      const connectionId = String(req.query.connection || connections[0]?.id || "").trim();
      const connection = connections.find(item => item.id === connectionId);
      if (!connection) return jsonError(res, 400, "Unknown NOMA connection");
      if (!keys[connectionId]) return jsonError(res, 503, "NOMA connection credential is not configured");
      if (req.query.action === "expenseInvoice") {
        const invoice = await fetchNomaExpenseInvoice({
          baseUrl:nomaApiBaseUrl(), apiKey:keys[connectionId], expenseId:String(req.query.expenseId || "").trim(),
          timeoutMs:Number(process.env.NOMA_REQUEST_TIMEOUT_MS || 8000),
        });
        return res.json({ ok:true, invoice });
      }
      if (req.query.action === "expenses") {
        const expenses = await fetchNomaExpenses({
          baseUrl:nomaApiBaseUrl(), apiKey:keys[connectionId], startDate:String(req.query.startDate || "").trim(), endDate:String(req.query.endDate || "").trim(),
          timeoutMs:Number(process.env.NOMA_REQUEST_TIMEOUT_MS || 8000), retries:Number(process.env.NOMA_REQUEST_RETRIES || 2),
        });
        if (expenses.scope.tenantId !== connection.tenantId || expenses.scope.farmId !== connection.farmId) return jsonError(res, 502, "NOMA expenses scope does not match the configured connection");
        return res.json({ ok:true, connection:{ id:connection.id, label:connection.label }, expenses });
      }
      if (req.query.action === "inventory") {
        const inventory = await fetchNomaInventorySummary({
          baseUrl:nomaApiBaseUrl(), apiKey:keys[connectionId], timeoutMs:Number(process.env.NOMA_REQUEST_TIMEOUT_MS || 8000), retries:Number(process.env.NOMA_REQUEST_RETRIES || 2),
        });
        if (inventory.scope.tenantId !== connection.tenantId || inventory.scope.farmId !== connection.farmId) return jsonError(res, 502, "NOMA inventory scope does not match the configured connection");
        return res.json({ ok:true, connection:{ id:connection.id, label:connection.label }, inventory });
      }
      const startDate = String(req.query.startDate || "").trim();
      const endDate = String(req.query.endDate || "").trim();
      const updatedSince = String(req.query.updatedSince || "").trim() || undefined;
      const summary = await fetchNomaProductionSummary({
        baseUrl:nomaApiBaseUrl(),
        apiKey: keys[connectionId],
        expectedScope: connection,
        startDate,
        endDate,
        updatedSince,
        timeoutMs: Number(process.env.NOMA_REQUEST_TIMEOUT_MS || 8000),
        retries: Number(process.env.NOMA_REQUEST_RETRIES || 2),
      });
      return res.json({ ok:true, connected:true, connection:{ id:connection.id, label:connection.label }, summary });
    } catch (err) {
      const status = Number(err.status || 502);
      logger.error("NOMA production request failed", {
        status,
        code: err.code || "noma_integration_error",
        message: err.message || "NOMA production request failed",
      });
      return jsonError(res, status, err.message || "NOMA production request failed", {
        code: err.code || "noma_integration_error",
      });
    }
  }
);

exports.adminAnalytics = onRequest(
  { region: "europe-west1", invoker: "public", cors: ALLOWED_ORIGIN_LIST },
  async (req, res) => {
    try {
      if (req.method === "OPTIONS") return res.status(204).end();
      await requireAdmin(req);
      const range = String(req.query.range || "30").trim();
      const days = range === "all" ? 3650 : Math.min(365, Math.max(1, Number(range || 30)));
      const cutoff = new Date();
      cutoff.setHours(0, 0, 0, 0);
      cutoff.setDate(cutoff.getDate() - days + 1);
      const snap = await db.collection(ANALYTICS_EVENTS_COLLECTION)
        .where("createdAt", ">=", Timestamp.fromDate(cutoff))
        .orderBy("createdAt", "desc")
        .limit(2000)
        .get();
      const events = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      const sessions = new Set();
      const eventMap = new Map();
      const pageMap = new Map();
      const referrerMap = new Map();
      const trafficSourceMap = new Map();
      const campaignMap = new Map();
      const deviceMap = new Map();
      const productMap = new Map();
      const dailyMap = new Map();
      const durationMap = new Map();
      const sessionMap = new Map();
      const funnelKeys = [
        "page_view",
        "section_view",
        "product_view",
        "add_to_cart",
        "cart_open",
        "checkout_start",
        "address_saved",
        "review_open",
        "boxnow_locker_selected",
        "checkout_submit",
        "checkout_success",
        "chat_open",
        "chat_message_sent",
      ];
      const funnel = Object.fromEntries(funnelKeys.map(key => [key, { events: 0, sessions: new Set() }]));
      const orderedEvents = [...events].sort((a, b) => millisFromTimestamp(a.createdAt) - millisFromTimestamp(b.createdAt));
      for (const event of orderedEvents) {
        sessions.add(event.sessionId);
        addAnalyticsBreakdown(eventMap, event.event);
        addAnalyticsBreakdown(pageMap, event.page || event.path || "/");
        if (event.device) addAnalyticsBreakdown(deviceMap, event.device);
        if (event.props?.productId || event.props?.productName) {
          addAnalyticsBreakdown(productMap, event.props.productName || event.props.productId);
        }
        const day = event.day || analyticsDayKey(millisFromTimestamp(event.createdAt));
        const dayRow = dailyMap.get(day) || { day, events: 0, sessions: new Set() };
        dayRow.events += 1;
        dayRow.sessions.add(event.sessionId);
        dailyMap.set(day, dayRow);
        if (!funnel[event.event]) funnel[event.event] = { events: 0, sessions: new Set() };
        funnel[event.event].events += 1;
        funnel[event.event].sessions.add(event.sessionId);
        const createdMs = millisFromTimestamp(event.createdAt);
        const sessionId = String(event.sessionId || "");
        if (sessionId) {
          const session = sessionMap.get(sessionId) || {
            sessionId,
            firstSeenAt: event.createdAt || null,
            lastSeenAt: event.createdAt || null,
            firstMs: createdMs,
            lastMs: createdMs,
            eventCount: 0,
            device: event.device || "",
            language: event.language || "",
            referrer: event.referrer || "",
            attribution: event.attribution || {},
            firstPage: event.page || event.path || "",
            lastPage: event.page || event.path || "",
            lastEvent: event.event,
            timeline: [],
            reached: new Set(),
          };
          session.eventCount += 1;
          if (!session.firstMs || (createdMs && createdMs < session.firstMs)) {
            session.firstMs = createdMs;
            session.firstSeenAt = event.createdAt || session.firstSeenAt;
            session.firstPage = event.page || event.path || session.firstPage;
          }
          if (createdMs >= session.lastMs) {
            session.lastMs = createdMs;
            session.lastSeenAt = event.createdAt || session.lastSeenAt;
            session.lastPage = event.page || event.path || session.lastPage;
            session.lastEvent = event.event;
          }
          session.device = session.device || event.device || "";
          session.language = session.language || event.language || "";
          session.referrer = session.referrer || event.referrer || "";
          if (!session.attribution?.source && event.attribution?.source) session.attribution = event.attribution;
          session.reached.add(event.event);
          if (session.timeline.length < 24 && event.event !== "engagement_time") {
            session.timeline.push({
              event: event.event,
              page: event.page || "",
              createdAt: event.createdAt || null,
              props: event.props || {},
            });
          }
          sessionMap.set(sessionId, session);
        }
        if (event.event === "engagement_time") {
          const durationMs = Math.max(0, Math.min(15 * 60 * 1000, Number(event.props?.durationMs || 0)));
          if (durationMs > 0) {
            const label = analyticsSafeString(event.props?.section || event.page || event.path || "Unknown", 160) || "Unknown";
            const row = durationMap.get(label) || { label, count: 0, totalMs: 0 };
            row.count += 1;
            row.totalMs += durationMs;
            durationMap.set(label, row);
          }
        }
      }
      for (const session of sessionMap.values()) {
        addAnalyticsBreakdown(referrerMap, session.referrer || "Direct / unknown");
        addAnalyticsBreakdown(trafficSourceMap, session.attribution?.source || session.referrer || "Direct / unknown");
        if (session.attribution?.campaign) addAnalyticsBreakdown(campaignMap, session.attribution.campaign);
      }
      const primaryFunnel = ["page_view", "product_view", "add_to_cart", "cart_open", "checkout_start", "review_open", "checkout_submit", "checkout_success"];
      const funnelRows = primaryFunnel.map(event => ({
        event,
        events: funnel[event]?.events || 0,
        sessions: funnel[event]?.sessions.size || 0,
      }));
      const dropoffs = funnelRows.slice(0, -1).map((row, index) => {
        const next = funnelRows[index + 1];
        const from = Number(row.sessions || 0);
        const to = Math.min(from, Number(next.sessions || 0));
        return {
          from: row.event,
          to: next.event,
          sessions: from,
          continued: to,
          dropped: Math.max(0, from - to),
          conversion: from ? Math.round((to / from) * 1000) / 10 : 0,
        };
      });
      const sessionRows = [...sessionMap.values()]
        .map(session => {
          const reached = primaryFunnel.filter(step => session.reached.has(step));
          const dropOffStep = reached.length ? reached[reached.length - 1] : session.lastEvent;
          return {
            sessionId: session.sessionId.slice(0, 10),
            firstSeenAt: session.firstSeenAt,
            lastSeenAt: session.lastSeenAt,
            durationMs: Math.max(0, (session.lastMs || 0) - (session.firstMs || 0)),
            eventCount: session.eventCount,
            device: session.device,
            language: session.language,
            referrer: session.referrer,
            firstPage: session.firstPage,
            lastPage: session.lastPage,
            lastEvent: session.lastEvent,
            dropOffStep,
            timeline: session.timeline,
          };
        })
        .sort((a, b) => millisFromTimestamp(b.lastSeenAt) - millisFromTimestamp(a.lastSeenAt))
        .slice(0, 30);
      const gameEvents = orderedEvents.filter(event => String(event.event || "").startsWith("happy_chicken_run_"));
      const gameEventMap = new Map();
      const gameCollisionMap = new Map();
      const gameControlMap = new Map();
      const gameDailyMap = new Map();
      const gameSessions = new Set();
      const gameRuns = new Set();
      const completedRuns = [];
      const gameFunnelKeys = [
        "happy_chicken_run_viewed",
        "happy_chicken_run_started",
        "happy_chicken_run_game_over",
        "happy_chicken_run_replay_clicked",
        "happy_chicken_run_shop_clicked",
      ];
      const gameFunnel = Object.fromEntries(gameFunnelKeys.map(key => [key, { events: 0, sessions: new Set() }]));
      for (const event of gameEvents) {
        const props = event.props || {};
        addAnalyticsBreakdown(gameEventMap, event.event);
        gameSessions.add(event.sessionId);
        if (props.run_id) gameRuns.add(props.run_id);
        if (gameFunnel[event.event]) {
          gameFunnel[event.event].events += 1;
          gameFunnel[event.event].sessions.add(event.sessionId);
        }
        const day = event.day || analyticsDayKey(millisFromTimestamp(event.createdAt));
        const dayRow = gameDailyMap.get(day) || { day, events: 0, sessions: new Set(), starts: 0, completions: 0 };
        dayRow.events += 1;
        dayRow.sessions.add(event.sessionId);
        if (["happy_chicken_run_started", "happy_chicken_run_restarted"].includes(event.event)) dayRow.starts += 1;
        if (event.event === "happy_chicken_run_game_over") {
          dayRow.completions += 1;
          completedRuns.push(props);
          addAnalyticsBreakdown(gameCollisionMap, props.collision_type || "unknown");
          try {
            const controls = JSON.parse(props.controls || "{}");
            for (const [control, count] of Object.entries(controls)) addAnalyticsBreakdown(gameControlMap, control, count);
          } catch (_) {}
        }
        gameDailyMap.set(day, dayRow);
      }
      const gameTotal = key => gameEvents.filter(event => event.event === key).length;
      const gameSum = key => completedRuns.reduce((sum, run) => sum + Number(run[key] || 0), 0);
      const gameAverage = key => completedRuns.length ? Math.round((gameSum(key) / completedRuns.length) * 10) / 10 : 0;
      const gameStarts = gameTotal("happy_chicken_run_started") + gameTotal("happy_chicken_run_restarted");
      const gameAnalytics = {
        eventCount: gameEvents.length,
        sessionCount: gameSessions.size,
        runCount: gameRuns.size || gameStarts,
        starts: gameStarts,
        completions: completedRuns.length,
        completionRate: gameStarts ? Math.round((completedRuns.length / gameStarts) * 1000) / 10 : 0,
        replays: gameTotal("happy_chicken_run_replay_clicked"),
        abandoned: gameTotal("happy_chicken_run_abandoned"),
        personalBests: gameTotal("happy_chicken_run_personal_best"),
        shopClicks: gameTotal("happy_chicken_run_shop_clicked"),
        avgScore: gameAverage("score"),
        highScore: completedRuns.reduce((max, run) => Math.max(max, Number(run.score || 0)), 0),
        avgSurvivalSeconds: gameAverage("survival_time"),
        avgTreats: gameAverage("treats_collected"),
        totalTreats: gameSum("treats_collected"),
        avgJumps: gameAverage("jumps"),
        avgDucks: gameAverage("ducks"),
        avgObstaclesPassed: gameAverage("obstacles_passed"),
        avgPauses: gameAverage("pauses"),
        funnel: gameFunnelKeys.map(event => ({ event, events: gameFunnel[event].events, sessions: gameFunnel[event].sessions.size })),
        events: analyticsMapRows(gameEventMap, 30),
        collisions: analyticsMapRows(gameCollisionMap, 12),
        controls: analyticsMapRows(gameControlMap, 12),
        daily: [...gameDailyMap.values()].map(row => ({ day: row.day, events: row.events, sessions: row.sessions.size, starts: row.starts, completions: row.completions })).sort((a, b) => a.day.localeCompare(b.day)),
        recent: [...gameEvents].reverse().slice(0, 20).map(event => ({ event: event.event, sessionId: String(event.sessionId || "").slice(0, 10), createdAt: event.createdAt || null, props: event.props || {} })),
      };
      return res.json({
        ok: true,
        range,
        eventCount: events.length,
        sessionCount: sessions.size,
        events: analyticsMapRows(eventMap, 16),
        pages: analyticsMapRows(pageMap, 16),
        referrers: analyticsMapRows(referrerMap, 12),
        trafficSources: analyticsMapRows(trafficSourceMap, 12),
        campaigns: analyticsMapRows(campaignMap, 12),
        devices: analyticsMapRows(deviceMap, 8),
        products: analyticsMapRows(productMap, 12),
        timeSpent: [...durationMap.values()]
          .map(row => ({ label: row.label, count: row.count, totalMs: row.totalMs, avgMs: row.count ? Math.round(row.totalMs / row.count) : 0 }))
          .sort((a, b) => Number(b.totalMs || 0) - Number(a.totalMs || 0))
          .slice(0, 12),
        dropoffs,
        sessions: sessionRows,
        funnel: Object.entries(funnel).map(([event, row]) => ({ event, events: row.events, sessions: row.sessions.size })),
        daily: [...dailyMap.values()]
          .map(row => ({ day: row.day, events: row.events, sessions: row.sessions.size }))
          .sort((a, b) => a.day.localeCompare(b.day)),
        recent: events.slice(0, 40).map(event => ({
          id: event.id,
          event: event.event,
          page: event.page || "",
          sessionId: String(event.sessionId || "").slice(0, 10),
          createdAt: event.createdAt || null,
          props: event.props || {},
        })),
        game: gameAnalytics,
      });
    } catch (err) {
      return adminError(res, err);
    }
  }
);

function safeTimingEqual(a, b) {
  const left = Buffer.from(String(a || ""), "hex");
  const right = Buffer.from(String(b || ""), "hex");
  return left.length === right.length && left.length > 0 && timingSafeEqual(left, right);
}

function safeStringEqual(a, b) {
  const left = Buffer.from(String(a || ""));
  const right = Buffer.from(String(b || ""));
  return left.length === right.length && left.length > 0 && timingSafeEqual(left, right);
}

function boxNowTrackingUpdateFromEvent(payload = {}, environment = "") {
  const data = payload.data || {};
  const parcelId = String(data.parcelId || data.parcelID || payload.subject || "").trim();
  const event = String(data.event || "").trim();
  const orderNumber = String(data.orderNumber || data.referenceNumber || "").trim();
  return {
    orderNumber,
    parcelId,
    event,
    parcelState: data.parcelState || "",
    parcelReferenceNumber: data.parcelReferenceNumber || "",
    parcelName: data.parcelName || "",
    customer: data.customer || null,
    eventLocation: data.eventLocation || null,
    eventTime: data.time || payload.time || "",
    environment,
  };
}

async function recordBoxNowWebhookAttempt(attemptRef, data = {}) {
  if (!attemptRef) return;
  try {
    await attemptRef.set({
      ...data,
      updatedAt: now(),
    }, { merge: true });
  } catch (err) {
    logger.error("BOX NOW webhook attempt audit failed", { error: err.message || "Audit write failed" });
  }
}

const boxNowWebhookOptions = {
    region: "europe-west1",
    invoker: "public",
    secrets: [
      BOXNOW_CLIENT_ID,
      BOXNOW_CLIENT_SECRET,
      BOXNOW_PARTNER_ID,
      SMTP_USER,
      SMTP_PASS,
      ORDER_NOTIFICATION_FROM,
    ],
  };

function boxNowWebhookHandler(fixedEnvironment) {
  return async (req, res) => {
    let attemptRef = null;
    let environment = sanitizeBoxNowEnvironment(fixedEnvironment);
    try {
      const settings = await getEffectiveBoxNowSettings(req, { includeSecrets: true });
      attemptRef = db.collection("boxNowWebhookAttempts").doc(environment).collection("attempts").doc();
      await recordBoxNowWebhookAttempt(attemptRef, {
        receivedAt: now(),
        environment,
        method: String(req.method || "").slice(0, 12),
        contentType: String(req.get("content-type") || "").slice(0, 160),
        userAgent: String(req.get("user-agent") || "").slice(0, 500),
        sourceIp: String(req.get("x-forwarded-for") || req.ip || "").split(",")[0].trim().slice(0, 100),
        outcome: "received",
      });
      if (req.method !== "POST") {
        await recordBoxNowWebhookAttempt(attemptRef, { outcome: "method_not_allowed", httpStatus: 405 });
        return res.status(405).send("Use POST");
      }
      const payload = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
      const rawBody = req.rawBody || JSON.stringify(payload);
      const config = boxNowEnvConfig(settings, environment);
      const verification = verifyBoxNowWebhookPayload(rawBody, payload, config.webhookSecret);
      if (!verification.verified) {
        logger.warn("BOX NOW webhook rejected", {
          environment,
          reason: verification.reason || "unverified",
        });
        const rejectionStatus = verification.skipped ? 503 : 400;
        await recordBoxNowWebhookAttempt(attemptRef, {
          outcome: "rejected",
          httpStatus: rejectionStatus,
          verificationReason: verification.reason || "unverified",
        });
        return res.status(rejectionStatus).send(
          verification.skipped ? "BOX NOW webhook secret is not configured" : "Invalid BOX NOW webhook signature"
        );
      }

      logger.info("BOX NOW webhook payload received", {
        environment: config.environment,
        payload,
      });

      const update = boxNowTrackingUpdateFromEvent(payload, config.environment);
      const eventId = String(payload.id || `${update.parcelId}_${update.event}_${update.eventTime}`).replace(/[\/#?[\]]+/g, "_");
      if (!update.event) {
        await recordBoxNowWebhookAttempt(attemptRef, {
          outcome: "rejected",
          httpStatus: 400,
          verificationReason: "missing_event",
          eventId,
          orderNumber: update.orderNumber,
          parcelId: update.parcelId,
        });
        return res.status(400).send("Missing BOX NOW data.event");
      }
      await recordBoxNowWebhookAttempt(attemptRef, {
        outcome: "verified",
        httpStatus: 200,
        verificationReason: "verified",
        eventId,
        event: update.event,
        orderNumber: update.orderNumber,
        parcelId: update.parcelId,
        eventTime: update.eventTime,
      });
      await db.collection("boxNowWebhookEvents").doc(eventId || String(Date.now())).set({
        payload,
        verification,
        parsed: update,
        receivedAt: now(),
      }, { merge: true });
      await db.collection("boxNowWebhookHealth").doc(config.environment).set({
        eventId,
        event: update.event,
        orderNumber: update.orderNumber,
        parcelId: update.parcelId,
        eventTime: update.eventTime,
        receivedAt: now(),
      }, { merge: true });

      if (update.orderNumber) {
        const snap = await db.collection("orders").where("orderNumber", "==", update.orderNumber).limit(1).get();
        if (!snap.empty) {
          const orderRef = snap.docs[0].ref;
          const order = snap.docs[0].data() || {};
          const parcelKey = orderStatusDocKey(update.parcelId || "unknown");
          const parcelEvents = {
            ...(order.boxNowShipment?.parcelEvents || {}),
          };
          const previousParcelEvent = parcelEvents[parcelKey] || {};
          const incomingEventMs = millisFromTimestamp(update.eventTime);
          const previousEventMs = millisFromTimestamp(previousParcelEvent.eventTime);
          if (previousEventMs && incomingEventMs && incomingEventMs < previousEventMs) {
            await recordBoxNowWebhookAttempt(attemptRef, { outcome: "stale_ignored", httpStatus: 200 });
            return res.status(200).send("[ok: stale event ignored]");
          }
          const normalizedEvent = normalizeOrderStatus(update.event).replace(/[_\s]+/g, "-");
	      const boxNowExceptionStatus = ["expired", "expired-return"].includes(normalizedEvent)
	        ? "expired"
	        : normalizedEvent === "returned" ? "returned" : "";
          const eventRecord = {
            parcelId: update.parcelId,
            event: normalizedEvent,
            parcelState: update.parcelState || "",
            eventTime: update.eventTime || "",
            eventLocation: update.eventLocation || null,
            webhookEventId: eventId,
          };
          parcelEvents[parcelKey] = eventRecord;
          const eventHistory = (Array.isArray(order.boxNowShipment?.eventHistory)
            ? order.boxNowShipment.eventHistory
            : Object.values(order.boxNowShipment?.parcelEvents || {}))
            .filter(item => item && String(item.webhookEventId || "") !== eventId)
            .concat(eventRecord)
            .sort((a, b) => millisFromTimestamp(a.eventTime) - millisFromTimestamp(b.eventTime))
            .slice(-100);
          const expectedParcelIds = (Array.isArray(order.boxNowShipment?.parcelIds) ? order.boxNowShipment.parcelIds : [])
            .map(value => String(value || "").trim())
            .filter(Boolean);
          const trackedParcelIds = [...new Set([...expectedParcelIds, update.parcelId]
            .map(value => String(value || "").trim()).filter(Boolean))];
          const tracking = boxNowTrackingEntries(trackedParcelIds);
          const deliveredParcelIds = Object.values(parcelEvents)
            .filter(item => normalizeOrderStatus(item.event).replace(/[_\s]+/g, "-") === "delivered")
            .map(item => String(item.parcelId || "").trim())
            .filter(Boolean);
          const allParcelsDelivered = normalizedEvent === "delivered" && (
            expectedParcelIds.length <= 1 ||
            expectedParcelIds.every(parcelId => deliveredParcelIds.includes(parcelId))
          );
          const automaticFulfillment = boxNowFulfillmentForEvent(normalizedEvent, {
            allParcelsDelivered,
            parcelState: update.parcelState,
          });
          const previousFulfillmentStatus = normalizeOrderStatus(order.fulfillmentStatus || "new");
          const fulfillmentRank = { new: 0, processing: 1, packed: 2, shipped: 3, delivered: 4 };
          const shouldAdvanceFulfillment = (
            automaticFulfillment &&
            String(order.status || "").trim().toLowerCase() !== "cancelled" &&
            Number(fulfillmentRank[automaticFulfillment] ?? -1) > Number(fulfillmentRank[previousFulfillmentStatus] ?? -1)
          );
          const deliveredEventDate = update.eventTime ? new Date(update.eventTime) : null;
          const orderUpdate = {
            boxNowShipment: {
              lastEvent: update.event,
              lastParcelState: update.parcelState,
              lastParcelId: update.parcelId,
              lastEventAt: update.eventTime,
              lastWebhookAt: now(),
              environment: config.environment,
              tracking,
              parcelEvents,
              eventHistory,
              deliveredParcelIds,
            },
            shipping: {
              trackingNumber: tracking[0]?.parcelId || update.parcelId,
              trackingUrl: tracking[0]?.trackingUrl || boxNowTrackingUrl(update.parcelId),
              trackingNumbers: tracking.map(item => item.parcelId),
              trackingUrls: tracking.map(item => item.trackingUrl),
            },
            boxNowWebhookEventIds: FieldValue.arrayUnion(eventId),
            updatedAt: now(),
          };
          if (shouldAdvanceFulfillment) {
            orderUpdate.fulfillmentStatus = automaticFulfillment;
            orderUpdate.fulfillmentAutomaticallyBy = "boxnow_webhook";
          }
          if (shouldAdvanceFulfillment && automaticFulfillment === "delivered") {
            orderUpdate.status = "completed";
            orderUpdate.deliveredAt = deliveredEventDate && !Number.isNaN(deliveredEventDate.getTime())
              ? Timestamp.fromDate(deliveredEventDate)
              : now();
            orderUpdate.deliveredAutomaticallyBy = "boxnow_webhook";
          }
	      if (boxNowExceptionStatus) {
	        const actionKey = `boxnow_exception_${orderStatusDocKey(update.parcelId || "parcel")}`;
	        const currentAction = order.boxNowExceptionAction || {};
	        const sameAction = String(currentAction.key || "") === actionKey;
	        const sameExceptionType = sameAction && currentAction.type === boxNowExceptionStatus;
	        const exceptionEventMs = millisFromTimestamp(update.eventTime);
	        orderUpdate.fulfillmentStatus = boxNowExceptionStatus;
	        orderUpdate.boxNowExceptionAt = exceptionEventMs ? Timestamp.fromMillis(exceptionEventMs) : now();
	        orderUpdate.boxNowExceptionEvent = normalizedEvent;
	        orderUpdate.boxNowExceptionParcelId = update.parcelId;
	        orderUpdate.boxNowExceptionAction = {
	          ...(sameAction ? currentAction : {}),
	          key: actionKey,
	          status: sameExceptionType ? String(currentAction.status || "open") : "open",
	          type: boxNowExceptionStatus,
	          parcelId: update.parcelId,
	          event: normalizedEvent,
	          message: boxNowExceptionStatus === "expired"
	            ? "Review the expired BOX NOW parcel and choose whether to resend it, restock it after inspection, or write it off."
	            : "Inspect the returned BOX NOW parcel and choose whether to resend it, restock it, or write it off.",
	          createdAt: sameAction ? currentAction.createdAt || now() : now(),
	          createdBy: "boxnow_webhook",
	        };
	      }
          if (config.environment === "production") {
            const currentReview = order.boxNowNotificationReview || {};
	            if (normalizedEvent === "final-destination") {
              const eventMs = millisFromTimestamp(update.eventTime) || Date.now();
              orderUpdate.boxNowNotificationReview = {
	                ...(String(currentReview.parcelId || "") === update.parcelId ? currentReview : {}),
	                status: "automatic",
                parcelId: update.parcelId,
                event: normalizedEvent,
                eventTime: update.eventTime || "",
                webhookEventId: eventId,
                proposedReminderAt: Timestamp.fromMillis(eventMs + 18 * 60 * 60 * 1000),
	                createdAt: currentReview.createdAt || now(),
	                automatic: true,
	                automaticStartedAt: now(),
              };
	            } else if (
	              normalizedEvent !== "final-destination" &&
	              ["pending", "automatic", "approved"].includes(String(currentReview.status || "")) &&
	              String(currentReview.parcelId || "") === update.parcelId
	            ) {
              orderUpdate.boxNowNotificationReview = {
                ...currentReview,
                status: "cancelled",
	                cancelReason: `newer_event_${normalizedEvent || "unknown"}`,
                cancelledAt: now(),
              };
            }
          }
          await orderRef.set(orderUpdate, { merge: true });
          if (shouldAdvanceFulfillment && ["packed", "shipped", "delivered"].includes(automaticFulfillment)) {
            await transitionOrderInventory(orderRef.id, "consumed", "boxnow_webhook");
          }
	      if (boxNowExceptionStatus && config.environment === "production") {
	        const inventory = { skipped: true, reason: "awaiting_admin_decision" };
	        const exceptionOrder = {
	          ...order,
	          ...orderUpdate,
	          id: orderRef.id,
	          fulfillmentStatus: boxNowExceptionStatus,
	          shipping: { ...(order.shipping || {}), ...(orderUpdate.shipping || {}) },
	          boxNowShipment: { ...(order.boxNowShipment || {}), ...(orderUpdate.boxNowShipment || {}) },
	        };
	        let customerEmailResult;
	        try {
	          customerEmailResult = await sendBoxNowExceptionEmailOnce(exceptionOrder, boxNowExceptionStatus, update.parcelId);
	        } catch (emailError) {
	          customerEmailResult = { failed: true, error: emailError.message || "Email failed" };
	          logger.error("Automatic BOX NOW exception email failed", {
	            orderId: orderRef.id,
	            parcelId: update.parcelId,
	            fulfillmentStatus: boxNowExceptionStatus,
	            error: emailError.message || "Email failed",
	          });
	        }
	        const alertId = `boxnow_exception_${orderStatusDocKey(orderRef.id)}_${orderStatusDocKey(update.parcelId || "parcel")}`;
	        const alertRef = db.collection("adminAlerts").doc(alertId);
	        const alertSnap = await alertRef.get();
	        await alertRef.set({
	          type: "boxnow_exception",
	          status: alertSnap.exists && alertSnap.data()?.fulfillmentStatus === boxNowExceptionStatus
	            ? String(alertSnap.data()?.status || "open")
	            : "open",
	          severity: "high",
	          orderId: orderRef.id,
	          orderNumber: publicOrderId(exceptionOrder),
	          parcelId: update.parcelId,
	          event: normalizedEvent,
	          fulfillmentStatus: boxNowExceptionStatus,
	          message: orderUpdate.boxNowExceptionAction?.message || "Review this BOX NOW exception.",
	          inventory,
	          customerEmail: customerEmailResult,
	          createdAt: alertSnap.exists ? alertSnap.data()?.createdAt || now() : now(),
	          updatedAt: now(),
	        }, { merge: true });
	        await orderRef.set({
	          boxNowExceptionAction: {
	            ...(orderUpdate.boxNowExceptionAction || {}),
	            inventory,
	            customerEmail: customerEmailResult,
	            alertId,
	            updatedAt: now(),
	          },
	          updatedAt: now(),
	        }, { merge: true });
	      }

          if (config.environment === "production" && automaticFulfillment) {
            const updatedOrder = {
              ...order,
              ...orderUpdate,
              id: orderRef.id,
              fulfillmentStatus: shouldAdvanceFulfillment ? automaticFulfillment : order.fulfillmentStatus,
              shipping: {
                ...(order.shipping || {}),
                ...(orderUpdate.shipping || {}),
              },
              boxNowShipment: {
                ...(order.boxNowShipment || {}),
                ...(orderUpdate.boxNowShipment || {}),
              },
            };
            try {
              await sendBoxNowFulfillmentEmailOnce(updatedOrder, previousFulfillmentStatus, eventId);
            } catch (emailError) {
              logger.error("Automatic BOX NOW fulfillment email failed", {
                orderId: orderRef.id,
                fulfillmentStatus: automaticFulfillment,
                webhookEventId: eventId,
                error: emailError.message || "Email failed",
              });
            }
          }

          if (config.environment === "production") {
            try {
	              if (normalizedEvent === "final-destination") {
	                const automaticOrder = {
	                  ...order,
	                  ...orderUpdate,
	                  id: orderRef.id,
	                  shipping: { ...(order.shipping || {}), ...(orderUpdate.shipping || {}) },
	                  boxNowShipment: { ...(order.boxNowShipment || {}), ...(orderUpdate.boxNowShipment || {}) },
	                };
	                const arrivalEmail = await sendBoxNowLockerArrivalEmail(automaticOrder, update.parcelId);
	                const reminder = await scheduleAutomaticBoxNowLockerReminder(automaticOrder, {
	                  parcelId: update.parcelId,
	                  eventTime: update.eventTime || "",
	                });
	                await orderRef.set({
	                  boxNowNotificationReview: {
	                    ...(orderUpdate.boxNowNotificationReview || {}),
	                    status: "approved",
	                    automatic: true,
	                    approvedAt: now(),
	                    approvedBy: "boxnow_webhook",
	                    arrivalEmail,
	                    reminder,
	                  },
	                  updatedAt: now(),
	                }, { merge: true });
	              } else {
                await cancelAutomaticBoxNowLockerReminder(orderRef.id, update.parcelId, normalizedEvent);
              }
            } catch (automationError) {
	              if (normalizedEvent === "final-destination") {
	                await orderRef.set({
	                  boxNowNotificationReview: {
	                    ...(orderUpdate.boxNowNotificationReview || {}),
	                    status: "automatic_failed",
	                    automatic: true,
	                    error: automationError.message || "Notification automation failed",
	                    failedAt: now(),
	                  },
	                  updatedAt: now(),
	                }, { merge: true }).catch(() => {});
	              }
              logger.error("BOX NOW customer notification automation failed", {
                orderId: orderRef.id,
                parcelId: update.parcelId,
                event: normalizedEvent,
                error: automationError.message || "Notification automation failed",
              });
            }
          }
        }
      }

      return res.status(200).send("[ok]");
    } catch (err) {
      logger.error("BOX NOW webhook failed", err);
      await recordBoxNowWebhookAttempt(attemptRef, {
        environment,
        outcome: "handler_error",
        httpStatus: 500,
        error: String(err.message || "Webhook failed").slice(0, 500),
      });
      return res.status(500).send("BOX NOW webhook failed");
    }
  };
}

// Keep the original registered URL pinned to production so an admin setting can
// never accidentally break live callbacks. New registrations should use the
// explicit environment URLs below.
exports.boxNowWebhook = onRequest(boxNowWebhookOptions, boxNowWebhookHandler("production"));
exports.boxNowWebhookStage = onRequest(boxNowWebhookOptions, boxNowWebhookHandler("stage"));
exports.boxNowWebhookProduction = onRequest(boxNowWebhookOptions, boxNowWebhookHandler("production"));

// ===== Public stock (from Firestore product stock) =====
exports.getStock = onRequest(
  {
    region: "europe-west1",
    invoker: "public",
    cors: ALLOWED_ORIGIN_LIST,
  },
  async (req, res) => {
    try {
      const result = {};
      const productsMap = await getProductsMap();

      for (const [clientId, product] of Object.entries(productsMap)) {
        result[clientId] = Math.max(0, Number(product.stock || 0));
      }

      res.status(200).json(result);
    } catch (e) {
      logger.error("getStock failed", e);
      res.status(500).json({ error: "stock_unavailable" });
    }
  }
);

// ===== Validate coupon =====
exports.validateCoupon = onRequest(
  {
    region: "europe-west1",
    invoker: "public",
    cors: ALLOWED_ORIGIN_LIST,
  },
  async (req, res) => {
    try {
      if (req.method === "OPTIONS") return res.status(204).end();
      if (req.method !== "POST") return jsonError(res, 405, "Use POST");

      const { code, items } =
        typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});

      const couponCode = String(code || "").trim();
      if (!couponCode) return jsonError(res, 400, "Missing coupon code");

      const cartItems = Array.isArray(items) ? items : [];
      if (!cartItems.length) return jsonError(res, 400, "No items");
      const productsMap = await getProductsMap();
      const authUser = await authUserFromBearer(req);
      const stripeSettings = await effectiveStripeSettings(req);
      const result = await evaluateCoupon({
        code: couponCode,
        items: cartItems,
        productsMap,
        uid: authUser?.uid || "",
        email: authUser?.email || "",
        stripeMode: stripeSettings.mode,
      });

      return res.json({
        ok: true,
        code: result.coupon.code,
        discount: Number((result.discountCents / 100).toFixed(2)),
        discountCents: result.discountCents,
        type: result.coupon.type,
        percentOff: Number(result.coupon.percentOff || 0),
        amountOffCents: Number(result.coupon.amountOffCents || 0),
      });
    } catch (e) {
      logger.error("validateCoupon failed", e);
      return jsonError(res, 400, e.message || "Coupon validation failed");
    }
  }
);

// --- Helpers
async function uidFromAuthHeader(req) {
  const h = req.headers.authorization || "";
  const m = h.match(/^Bearer (.+)$/);
  if (!m) return null;
  try {
    const decoded = await getAdminAuth().verifyIdToken(m[1]);
    return decoded.uid || null;
  } catch (e) {
    logger.warn("verifyIdToken failed", e);
    return null;
  }
}

function normalizeCustomerShipping(input = {}, existing = {}) {
  const source = input && typeof input === "object" ? input : {};
  const previous = existing && typeof existing === "object" ? existing : {};
  const line1 = String(source.addressLine1 || source.line1 || source.address || "").trim();
  const line2 = String(source.addressLine2 || source.line2 || "").trim();
  const postal = String(source.postalCode || source.postal || source.zip || "").trim();
  const sourceBoxNow = source.boxNow && typeof source.boxNow === "object" ? source.boxNow : null;
  const previousBoxNow = previous.boxNow && typeof previous.boxNow === "object" ? previous.boxNow : {};
  return {
    ...previous,
    ...source,
    name: String(source.name || "").trim(),
    phone: String(source.phone || "").trim(),
    line1,
    addressLine1: line1,
    line2,
    addressLine2: line2,
    postal,
    postalCode: postal,
    city: String(source.city || "").trim(),
    region: String(source.region || "").trim(),
    country: String(source.country || "Greece").trim() || "Greece",
    ...(sourceBoxNow ? { boxNow: { ...previousBoxNow, ...sourceBoxNow } } : {}),
  };
}

async function persistCustomerShipping(uid, shippingInput = {}, profile = {}) {
  if (!uid || uid === "guest") return null;
  const ref = db.doc(`users/${uid}`);
  const snap = await ref.get();
  const existing = snap.exists ? snap.data() || {} : {};
  const shipping = normalizeCustomerShipping(shippingInput, existing.shipping);
  const update = {
    shipping,
    name: shipping.name || existing.name || existing.displayName || "",
    displayName: shipping.name || existing.displayName || existing.name || "",
    phone: shipping.phone || existing.phone || "",
    updatedAt: now(),
  };
  const email = normalizedEmail(profile.email || existing.email || existing.emailLower || "");
  if (email) {
    update.email = email;
    update.emailLower = email;
  }
  if (!existing.createdAt) update.createdAt = now();
  await ref.set(update, { merge: true });
  return shipping;
}

const CUSTOMER_SESSION_COOKIE = "grubz_customer_session";
const CUSTOMER_SESSION_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;

function requestCookies(req) {
  return Object.fromEntries(String(req.headers.cookie || "")
    .split(";")
    .map(part => part.trim())
    .filter(Boolean)
    .map(part => {
      const separator = part.indexOf("=");
      return separator < 0 ? [part, ""] : [part.slice(0, separator), part.slice(separator + 1)];
    }));
}

function customerSessionCookie(value, maxAgeSeconds) {
  return `${CUSTOMER_SESSION_COOKIE}=${value}; Max-Age=${maxAgeSeconds}; Path=/; Domain=grubz.gr; HttpOnly; Secure; SameSite=Lax`;
}

// Durable customer session fallback for browsers that fail to restore Firebase's
// IndexedDB/localStorage auth state. The cookie never exposes credentials to JS.
exports.customerSession = onRequest(
  { region: "europe-west1", invoker: "public", cors: ALLOWED_ORIGIN_LIST },
  async (req, res) => {
    try {
      res.set("Cache-Control", "private, no-store, max-age=0");
      if (req.method === "OPTIONS") return res.status(204).end();

      if (req.method === "POST") {
        const match = String(req.headers.authorization || "").match(/^Bearer\s+(.+)$/i);
        if (!match) return jsonError(res, 401, "Unauthorized");
        const decoded = await getAdminAuth().verifyIdToken(match[1], true);
        const sessionCookie = await getAdminAuth().createSessionCookie(match[1], { expiresIn: CUSTOMER_SESSION_MAX_AGE_MS });
        res.setHeader("Set-Cookie", customerSessionCookie(sessionCookie, Math.floor(CUSTOMER_SESSION_MAX_AGE_MS / 1000)));
        return res.json({ ok: true, uid: decoded.uid, email: decoded.email || "" });
      }

      if (req.method === "GET") {
        const sessionCookie = requestCookies(req)[CUSTOMER_SESSION_COOKIE] || "";
        if (!sessionCookie) return jsonError(res, 401, "No active session");
        const decoded = await getAdminAuth().verifySessionCookie(sessionCookie, true);
        const customToken = await getAdminAuth().createCustomToken(decoded.uid);
        return res.json({ ok: true, customToken });
      }

      if (req.method === "DELETE") {
        res.setHeader("Set-Cookie", customerSessionCookie("", 0));
        return res.json({ ok: true });
      }

      return jsonError(res, 405, "Use GET, POST, or DELETE");
    } catch (e) {
      logger.warn("customerSession failed", e);
      if (req.method === "DELETE") {
        res.setHeader("Set-Cookie", customerSessionCookie("", 0));
        return res.json({ ok: true });
      }
      return jsonError(res, 401, "Session unavailable");
    }
  },
);

// --- GET /getProfile
exports.getProfile = onRequest({ region: "europe-west1", invoker: "public" }, (req, res) =>
  corsMw(req, res, async () => {
    if (req.method === "OPTIONS") return res.status(204).end();
    const uid = await uidFromAuthHeader(req);
    if (!uid) return res.status(401).json({ error: "Unauthorized" });

    res.set("Cache-Control", "private, no-store, max-age=0");
    const snap = await db.doc(`users/${uid}`).get();
    const data = snap.exists ? snap.data() : {};
    return res.json({
      email: data.email || null,
      shipping: data.shipping && typeof data.shipping === "object"
        ? normalizeCustomerShipping(data.shipping)
        : null,
    });
  })
);

// --- POST /saveShipping
exports.saveShipping = onRequest({ region: "europe-west1", invoker: "public" }, (req, res) =>
  corsMw(req, res, async () => {
    if (req.method === "OPTIONS") return res.status(204).end();
    if (req.method !== "POST") return res.status(405).send("Use POST");

    const uid = await uidFromAuthHeader(req);
    if (!uid) return res.status(401).json({ error: "Unauthorized" });

    const shippingInput = (req.body && req.body.shipping) || null;
    const err = validateShipping(shippingInput);
    if (err) return res.status(400).json({ error: err });

    const shipping = await persistCustomerShipping(uid, shippingInput);
    return res.json({ ok: true, shipping });
  })
);
