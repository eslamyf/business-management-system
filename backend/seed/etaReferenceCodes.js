/**
 * Verified Egyptian Tax Authority (ETA) e-Invoice / e-Receipt SDK Reference Codes
 * Source: https://sdk.invoicing.eta.gov.eg (verified 2026-12-10)
 */

const ETA_ENVIRONMENTS = {
  PREPROD: {
    identityUrl: "https://id.preprod.eta.gov.eg/connect/token",
    apiBaseUrl: "https://api.preprod.invoicing.eta.gov.eg",
    portalBaseUrl: "https://preprod.invoicing.eta.gov.eg",
  },
  PRODUCTION: {
    identityUrl: "https://id.eta.gov.eg/connect/token",
    apiBaseUrl: "https://api.invoicing.eta.gov.eg",
    portalBaseUrl: "https://invoicing.eta.gov.eg",
  },
};

const ETA_UNIT_CODES = [
  { code: "EA", nameAr: "قطعة / وحدة", nameEn: "Each / Unit" },
  { code: "KGM", nameAr: "كيلوجرام", nameEn: "Kilogram" },
  { code: "MTR", nameAr: "متر", nameEn: "Meter" },
  { code: "LTR", nameAr: "لتر", nameEn: "Liter" },
  { code: "BOX", nameAr: "صندوق / كرتونة", nameEn: "Box" },
  { code: "HUR", nameAr: "ساعة", nameEn: "Hour" },
  { code: "DAY", nameAr: "يوم", nameEn: "Day" },
  { code: "MON", nameAr: "شهر", nameEn: "Month" },
];

const DEFAULT_EGYPTIAN_TAX_CONFIGS = [
  {
    code: "VAT_14",
    nameAr: "ضريبة القيمة المضافة القياسية (14%)",
    nameEn: "Standard VAT (14%)",
    category: "VAT",
    etaTaxType: "T1",
    etaSubType: "V009",
    calcMode: "PERCENTAGE",
    rate: 14,
    minThreshold: 0,
    isDefaultSales: true,
    isDefaultPurchase: true,
  },
  {
    code: "VAT_0_EXPORT",
    nameAr: "ضريبة القيمة المضافة - تصدير (0%)",
    nameEn: "Export VAT (0%)",
    category: "VAT",
    etaTaxType: "T1",
    etaSubType: "V001",
    calcMode: "PERCENTAGE",
    rate: 0,
    minThreshold: 0,
  },
  {
    code: "VAT_EXEMPT",
    nameAr: "معفى من ضريبة القيمة المضافة",
    nameEn: "VAT Exempt",
    category: "VAT",
    etaTaxType: "T1",
    etaSubType: "V002",
    calcMode: "PERCENTAGE",
    rate: 0,
    minThreshold: 0,
  },
  {
    code: "TABLE_TAX_PCT",
    nameAr: "ضريبة الجدول النسبية",
    nameEn: "Table Tax (Percentage)",
    category: "SCHEDULE_TAX",
    etaTaxType: "T2",
    etaSubType: "Tbl01",
    calcMode: "PERCENTAGE",
    rate: 5,
    minThreshold: 0,
  },
  {
    code: "WHT_CONTRACTING_1",
    nameAr: "خصم وإضافة - مقاولات وتوريدات (1%)",
    nameEn: "Withholding Tax - Contracting & Supplies (1%)",
    category: "WITHHOLDING_TAX",
    etaTaxType: "T4",
    etaSubType: "W001",
    calcMode: "PERCENTAGE",
    rate: 1,
    minThreshold: 300,
  },
  {
    code: "WHT_SERVICES_3",
    nameAr: "خصم وإضافة - خدمات (3%)",
    nameEn: "Withholding Tax - Services (3%)",
    category: "WITHHOLDING_TAX",
    etaTaxType: "T4",
    etaSubType: "W004",
    calcMode: "PERCENTAGE",
    rate: 3,
    minThreshold: 300,
  },
  {
    code: "WHT_PROF_5",
    nameAr: "خصم وإضافة - مهن حرة واستشارات (5%)",
    nameEn: "Withholding Tax - Professional Fees (5%)",
    category: "WITHHOLDING_TAX",
    etaTaxType: "T4",
    etaSubType: "W010",
    calcMode: "PERCENTAGE",
    rate: 5,
    minThreshold: 300,
  },
  {
    code: "STAMP_DUTY_PCT",
    nameAr: "ضريبة الدمغة النسبية",
    nameEn: "Stamp Duty (Percentage)",
    category: "STAMP_DUTY",
    etaTaxType: "T5",
    etaSubType: "ST01",
    calcMode: "PERCENTAGE",
    rate: 0.4,
    minThreshold: 0,
  },
];

module.exports = {
  ETA_ENVIRONMENTS,
  ETA_UNIT_CODES,
  DEFAULT_EGYPTIAN_TAX_CONFIGS,
};
