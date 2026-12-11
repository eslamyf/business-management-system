/**
 * Egyptian Accounting Standards (EAS) Chart of Accounts Template
 * Hierarchical numbering:
 *   1xxx - Assets (الأصول)
 *   2xxx - Liabilities (الالتزامات)
 *   3xxx - Equity (حقوق الملكية)
 *   4xxx - Revenues (الإيرادات)
 *   5xxx - Expenses & COGS (المصروفات وتكلفة المبيعات)
 */
const EGYPTIAN_COA_TEMPLATE = [
  // ===================== 1. ASSETS (الأصول) =====================
  { code: "1", parentCode: null, level: 1, type: "ASSET", isPostable: false, nameAr: "الأصول", nameEn: "Assets" },

  { code: "11", parentCode: "1", level: 2, type: "ASSET", isPostable: false, nameAr: "الأصول المتداولة", nameEn: "Current Assets" },
  { code: "1101", parentCode: "11", level: 3, type: "ASSET", isPostable: false, nameAr: "النقدية بالخزينة والبنوك", nameEn: "Cash and Banks" },
  { code: "110101", parentCode: "1101", level: 4, type: "ASSET", isPostable: true, nameAr: "الخزينة الرئيسية (جنيه مصري)", nameEn: "Main Cash Safe (EGP)", systemRole: "cashMain", subledgerType: "CASH" },
  { code: "110102", parentCode: "1101", level: 4, type: "ASSET", isPostable: true, nameAr: "البنك الرئيسي (جنيه مصري)", nameEn: "Main Bank Account (EGP)", systemRole: "bankMain", subledgerType: "BANK" },
  { code: "110103", parentCode: "1101", level: 4, type: "ASSET", isPostable: true, nameAr: "المحافظ الإلكترونية و InstaPay", nameEn: "E-Wallets & InstaPay", subledgerType: "BANK" },
  { code: "110104", parentCode: "1101", level: 4, type: "ASSET", isPostable: true, nameAr: "عهد وسلف الموظفين", nameEn: "Employee Petty Cash & Advances", subledgerType: "EMPLOYEE" },

  { code: "1102", parentCode: "11", level: 3, type: "ASSET", isPostable: false, nameAr: "العملاء وأوراق القبض", nameEn: "Receivables & Notes Receivable" },
  { code: "110201", parentCode: "1102", level: 4, type: "ASSET", isPostable: true, nameAr: "العملاء (ذمم مدينة)", nameEn: "Accounts Receivable", systemRole: "arControl", subledgerType: "CUSTOMER" },
  { code: "110202", parentCode: "1102", level: 4, type: "ASSET", isPostable: true, nameAr: "أوراق قبض - شيكات تحت التحصيل", nameEn: "Notes Receivable - Checks Under Collection", systemRole: "checksUnderCollection" },
  { code: "110203", parentCode: "1102", level: 4, type: "ASSET", isPostable: true, nameAr: "محتجز ضمان أعمال (حسن التنفيذ)", nameEn: "Contract Retention Receivable", systemRole: "retentionReceivable", subledgerType: "PROJECT" },
  { code: "110204", parentCode: "1102", level: 4, type: "ASSET", isPostable: true, nameAr: "دفعات مقدمة للموردين", nameEn: "Supplier Advances", systemRole: "supplierAdvances", subledgerType: "SUPPLIER" },

  { code: "1103", parentCode: "11", level: 3, type: "ASSET", isPostable: false, nameAr: "المخزون", nameEn: "Inventory" },
  { code: "110301", parentCode: "1103", level: 4, type: "ASSET", isPostable: true, nameAr: "مخزون البضاعة الجاهزة", nameEn: "Merchandise Inventory", systemRole: "inventory" },
  { code: "110302", parentCode: "1103", level: 4, type: "ASSET", isPostable: true, nameAr: "اعتمادات مستندية وبضاعة بالطريق", nameEn: "Letters of Credit & Goods in Transit" },

  { code: "1104", parentCode: "11", level: 3, type: "ASSET", isPostable: false, nameAr: "أرصدة ضريبية مدينة وحسابات وسيطة", nameEn: "Tax Receivables & Clearing Accounts" },
  { code: "110401", parentCode: "1104", level: 4, type: "ASSET", isPostable: true, nameAr: "ضريبة القيمة المضافة - مدخلات (14%)", nameEn: "VAT Input Tax (14%)", systemRole: "vatInput" },
  { code: "110402", parentCode: "1104", level: 4, type: "ASSET", isPostable: true, nameAr: "ضريبة الخصم والإضافة (مدينة)", nameEn: "Withholding Tax Receivable", systemRole: "withholdingTaxReceivable" },
  { code: "110403", parentCode: "1104", level: 4, type: "ASSET", isPostable: true, nameAr: "حساب وسيط بين الفروع", nameEn: "Inter-Branch Clearing Account", systemRole: "interBranchClearing" },

  { code: "12", parentCode: "1", level: 2, type: "ASSET", isPostable: false, nameAr: "الأصول غير المتداولة (الثابتة)", nameEn: "Non-Current (Fixed) Assets" },
  { code: "1201", parentCode: "12", level: 3, type: "ASSET", isPostable: false, nameAr: "الأصول الثابتة بالتكلفة", nameEn: "Fixed Assets at Cost" },
  { code: "120101", parentCode: "1201", level: 4, type: "ASSET", isPostable: true, nameAr: "الأراضي والمباني", nameEn: "Land & Buildings", subledgerType: "FIXED_ASSET" },
  { code: "120102", parentCode: "1201", level: 4, type: "ASSET", isPostable: true, nameAr: "الآلات والمعدات", nameEn: "Machinery & Equipment", subledgerType: "FIXED_ASSET" },
  { code: "120103", parentCode: "1201", level: 4, type: "ASSET", isPostable: true, nameAr: "السيارات ووسائل النقل", nameEn: "Vehicles", subledgerType: "FIXED_ASSET" },
  { code: "120104", parentCode: "1201", level: 4, type: "ASSET", isPostable: true, nameAr: "الأثاث والأجهزة المكتبية والحاسبات", nameEn: "Furniture, Computers & Office Equipment", subledgerType: "FIXED_ASSET" },
  { code: "1202", parentCode: "12", level: 3, type: "ASSET", isPostable: false, nameAr: "مجمع الإهلاك", nameEn: "Accumulated Depreciation" },
  { code: "120201", parentCode: "1202", level: 4, type: "ASSET", normalBalance: "CREDIT", isPostable: true, nameAr: "مجمع إهلاك الأصول الثابتة", nameEn: "Accumulated Depreciation - General", systemRole: "accumulatedDepreciation" },

  // ===================== 2. LIABILITIES (الالتزامات) =====================
  { code: "2", parentCode: null, level: 1, type: "LIABILITY", isPostable: false, nameAr: "الالتزامات", nameEn: "Liabilities" },

  { code: "21", parentCode: "2", level: 2, type: "LIABILITY", isPostable: false, nameAr: "الالتزامات المتداولة", nameEn: "Current Liabilities" },
  { code: "2101", parentCode: "21", level: 3, type: "LIABILITY", isPostable: false, nameAr: "الموردون وأوراق الدفع", nameEn: "Payables & Notes Payable" },
  { code: "210101", parentCode: "2101", level: 4, type: "LIABILITY", isPostable: true, nameAr: "الموردون (ذمم دائنة)", nameEn: "Accounts Payable", systemRole: "apControl", subledgerType: "SUPPLIER" },
  { code: "210102", parentCode: "2101", level: 4, type: "LIABILITY", isPostable: true, nameAr: "أوراق دفع - شيكات مستحقة الدفع", nameEn: "Notes Payable - Issued Checks", systemRole: "checksPayable" },
  { code: "210103", parentCode: "2101", level: 4, type: "LIABILITY", isPostable: true, nameAr: "دفعات مقدمة من العملاء", nameEn: "Customer Advances", systemRole: "customerAdvances", subledgerType: "CUSTOMER" },

  { code: "2102", parentCode: "21", level: 3, type: "LIABILITY", isPostable: false, nameAr: "مصلحة الضرائب المصرية (التزامات ضريبية)", nameEn: "Egyptian Tax Authority Payables" },
  { code: "210201", parentCode: "2102", level: 4, type: "LIABILITY", isPostable: true, nameAr: "ضريبة القيمة المضافة - مخرجات (14%)", nameEn: "VAT Output Tax (14%)", systemRole: "vatOutput" },
  { code: "210202", parentCode: "2102", level: 4, type: "LIABILITY", isPostable: true, nameAr: "ضريبة الجدول المستحقة", nameEn: "Schedule Tax Payable", systemRole: "scheduleTaxPayable" },
  { code: "210203", parentCode: "2102", level: 4, type: "LIABILITY", isPostable: true, nameAr: "ضريبة الخصم والإضافة المستحقة (نموذج 41)", nameEn: "Withholding Tax Payable (Form 41)", systemRole: "withholdingTaxPayable" },
  { code: "210204", parentCode: "2102", level: 4, type: "LIABILITY", isPostable: true, nameAr: "ضريبة كسب العمل المستحقة", nameEn: "Payroll Income Tax Payable", systemRole: "payrollIncomeTaxPayable" },
  { code: "210205", parentCode: "2102", level: 4, type: "LIABILITY", isPostable: true, nameAr: "ضريبة الدمغة المستحقة", nameEn: "Stamp Duty Payable", systemRole: "stampDutyPayable" },

  { code: "2103", parentCode: "21", level: 3, type: "LIABILITY", isPostable: false, nameAr: "مستحقات الموظفين والتأمينات الاجتماعية", nameEn: "Payroll & Social Insurance Liabilities" },
  { code: "210301", parentCode: "2103", level: 4, type: "LIABILITY", isPostable: true, nameAr: "رواتب وأجور مستحقة", nameEn: "Salaries Payable", systemRole: "salariesPayable", subledgerType: "EMPLOYEE" },
  { code: "210302", parentCode: "2103", level: 4, type: "LIABILITY", isPostable: true, nameAr: "الهيئة القومية للتأمين الاجتماعي (قانون 148)", nameEn: "Egyptian Social Insurance Payable", systemRole: "socialInsurancePayable" },

  { code: "22", parentCode: "2", level: 2, type: "LIABILITY", isPostable: false, nameAr: "الالتزامات غير المتداولة", nameEn: "Non-Current Liabilities" },
  { code: "220101", parentCode: "22", level: 3, type: "LIABILITY", isPostable: true, nameAr: "قروض بنكية طويلة الأجل", nameEn: "Long-Term Bank Loans" },

  // ===================== 3. EQUITY (حقوق الملكية) =====================
  { code: "3", parentCode: null, level: 1, type: "EQUITY", isPostable: false, nameAr: "حقوق الملكية", nameEn: "Equity" },
  { code: "3101", parentCode: "3", level: 2, type: "EQUITY", isPostable: true, nameAr: "رأس المال المدفوع", nameEn: "Paid-in Capital" },
  { code: "3102", parentCode: "3", level: 2, type: "EQUITY", isPostable: true, nameAr: "الاحتياطي القانوني", nameEn: "Legal Reserve" },
  { code: "3103", parentCode: "3", level: 2, type: "EQUITY", isPostable: true, nameAr: "الأرباح المحتجزة / المرحلة", nameEn: "Retained Earnings", systemRole: "retainedEarnings" },
  { code: "3104", parentCode: "3", level: 2, type: "EQUITY", isPostable: true, nameAr: "جاري الشركاء / المسحوبات", nameEn: "Partners Current Account" },

  // ===================== 4. REVENUES (الإيرادات) =====================
  { code: "4", parentCode: null, level: 1, type: "REVENUE", isPostable: false, nameAr: "الإيرادات", nameEn: "Revenues" },
  { code: "41", parentCode: "4", level: 2, type: "REVENUE", isPostable: false, nameAr: "إيرادات النشاط الرئيسي", nameEn: "Operating Revenues" },
  { code: "4101", parentCode: "41", level: 3, type: "REVENUE", isPostable: true, nameAr: "إيرادات المبيعات", nameEn: "Sales Revenue", systemRole: "salesRevenue" },
  { code: "4102", parentCode: "41", level: 3, type: "REVENUE", isPostable: true, nameAr: "إيرادات الخدمات", nameEn: "Service Revenue", systemRole: "serviceRevenue" },
  { code: "4103", parentCode: "41", level: 3, type: "REVENUE", isPostable: true, nameAr: "إيرادات المشروعات والمقاولات", nameEn: "Projects & Contracting Revenue", systemRole: "contractingRevenue" },
  { code: "4104", parentCode: "41", level: 3, type: "REVENUE", normalBalance: "DEBIT", isPostable: true, nameAr: "مردودات ومسموحات المبيعات", nameEn: "Sales Returns & Allowances", systemRole: "salesReturns" },
  { code: "4105", parentCode: "41", level: 3, type: "REVENUE", normalBalance: "DEBIT", isPostable: true, nameAr: "خصم مسموح به", nameEn: "Sales Discount Allowed", systemRole: "salesDiscount" },
  { code: "42", parentCode: "4", level: 2, type: "REVENUE", isPostable: false, nameAr: "إيرادات أخرى", nameEn: "Other Income" },
  { code: "4201", parentCode: "42", level: 3, type: "REVENUE", isPostable: true, nameAr: "خصم مكتسب من الموردين", nameEn: "Purchase Discount Earned", systemRole: "purchaseDiscount" },
  { code: "4202", parentCode: "42", level: 3, type: "REVENUE", isPostable: true, nameAr: "أرباح وخسائر فروق تقييم العملة", nameEn: "Foreign Exchange Gain/Loss", systemRole: "fxGainLoss" },

  // ===================== 5. EXPENSES & COGS (المصروفات والتكاليف) =====================
  { code: "5", parentCode: null, level: 1, type: "EXPENSE", isPostable: false, nameAr: "المصروفات وتكلفة النشاط", nameEn: "Expenses & Cost of Sales" },
  { code: "51", parentCode: "5", level: 2, type: "EXPENSE", isPostable: false, nameAr: "تكلفة البضاعة المباعة", nameEn: "Cost of Goods Sold (COGS)" },
  { code: "5101", parentCode: "51", level: 3, type: "EXPENSE", isPostable: true, nameAr: "تكلفة البضاعة المباعة", nameEn: "Cost of Goods Sold", systemRole: "cogs" },
  { code: "5102", parentCode: "51", level: 3, type: "EXPENSE", isPostable: true, nameAr: "فروق وتسويات الجرد", nameEn: "Inventory Adjustments", systemRole: "inventoryAdjustment" },

  { code: "52", parentCode: "5", level: 2, type: "EXPENSE", isPostable: false, nameAr: "المصروفات العمومية والإدارية والتشغيلية", nameEn: "General, Admin & Operating Expenses" },
  { code: "5201", parentCode: "52", level: 3, type: "EXPENSE", isPostable: true, nameAr: "مصروف الرواتب والأجور", nameEn: "Salaries & Wages Expense", systemRole: "salariesExpense" },
  { code: "5202", parentCode: "52", level: 3, type: "EXPENSE", isPostable: true, nameAr: "حصة صاحب العمل في التأمينات الاجتماعية", nameEn: "Employer Social Insurance Expense", systemRole: "employerSocialInsuranceExpense" },
  { code: "5203", parentCode: "52", level: 3, type: "EXPENSE", isPostable: true, nameAr: "مصروف الإيجار", nameEn: "Rent Expense" },
  { code: "5204", parentCode: "52", level: 3, type: "EXPENSE", isPostable: true, nameAr: "الكهرباء والمياه والاتصالات", nameEn: "Utilities & Telecom Expense" },
  { code: "5205", parentCode: "52", level: 3, type: "EXPENSE", isPostable: true, nameAr: "مصروفات النقل والشحن", nameEn: "Transportation & Shipping Expense" },
  { code: "5206", parentCode: "52", level: 3, type: "EXPENSE", isPostable: true, nameAr: "مصروفات الدعاية والتسويق", nameEn: "Marketing & Advertising Expense" },
  { code: "5207", parentCode: "52", level: 3, type: "EXPENSE", isPostable: true, nameAr: "مصروفات الصيانة والتشغيل", nameEn: "Maintenance & Repairs Expense" },
  { code: "5208", parentCode: "52", level: 3, type: "EXPENSE", isPostable: true, nameAr: "مصروف إهلاك الأصول الثابتة", nameEn: "Depreciation Expense", systemRole: "depreciationExpense" },
  { code: "5209", parentCode: "52", level: 3, type: "EXPENSE", isPostable: true, nameAr: "مصروفات بنكية ورسوم نقاط البيع (POS)", nameEn: "Bank Charges & POS Fees" },
  { code: "5210", parentCode: "52", level: 3, type: "EXPENSE", isPostable: true, nameAr: "مصروفات عمومية متنوعة", nameEn: "Miscellaneous General Expenses" },
];

const DEFAULT_CURRENCIES = [
  { code: "EGP", nameAr: "جنيه مصري", nameEn: "Egyptian Pound", symbol: "ج.م", subUnitAr: "قرش", subUnitEn: "Piaster", isBase: true, exchangeRate: 1 },
  { code: "USD", nameAr: "دولار أمريكي", nameEn: "US Dollar", symbol: "$", subUnitAr: "سنت", subUnitEn: "Cent", isBase: false, exchangeRate: 49.5 },
  { code: "EUR", nameAr: "يورو", nameEn: "Euro", symbol: "€", subUnitAr: "سنت", subUnitEn: "Cent", isBase: false, exchangeRate: 53.0 },
  { code: "SAR", nameAr: "ريال سعودي", nameEn: "Saudi Riyal", symbol: "ر.س", subUnitAr: "هللة", subUnitEn: "Halala", isBase: false, exchangeRate: 13.2 },
  { code: "AED", nameAr: "درهم إماراتي", nameEn: "UAE Dirham", symbol: "د.إ", subUnitAr: "فلس", subUnitEn: "Fils", isBase: false, exchangeRate: 13.48 },
];

const DEFAULT_ROLES = [
  { code: "general_manager", nameAr: "مدير عام", nameEn: "General Manager", permissions: ["*"], isSystem: true },
  {
    code: "accountant",
    nameAr: "محاسب",
    nameEn: "Accountant",
    permissions: [
      "org.companies.view",
      "org.branches.view",
      "org.audit.view",
      "accounting.*",
      "treasury.*",
      "sales.view",
      "purchases.view",
      "assets.*",
    ],
    isSystem: true,
  },
  {
    code: "cashier",
    nameAr: "أمين صندوق",
    nameEn: "Cashier",
    permissions: [
      "org.companies.view",
      "org.branches.view",
      "treasury.vouchers.view",
      "treasury.vouchers.create",
      "treasury.checks.manage",
      "sales.view",
    ],
    isSystem: true,
  },
  {
    code: "sales_rep",
    nameAr: "مندوب مبيعات",
    nameEn: "Sales Representative",
    permissions: ["org.companies.view", "org.branches.view", "sales.view", "sales.manage", "crm.*"],
    isSystem: true,
  },
  {
    code: "purchasing_officer",
    nameAr: "مسؤول مشتريات",
    nameEn: "Purchasing Officer",
    permissions: ["org.companies.view", "org.branches.view", "purchases.*", "inventory.view"],
    isSystem: true,
  },
  {
    code: "warehouse_keeper",
    nameAr: "أمين مخزن",
    nameEn: "Warehouse Keeper",
    permissions: ["org.companies.view", "org.branches.view", "inventory.*"],
    isSystem: true,
  },
  {
    code: "hr_officer",
    nameAr: "موارد بشرية",
    nameEn: "HR Officer",
    permissions: ["org.companies.view", "org.branches.view", "hr.*"],
    isSystem: true,
  },
  {
    code: "auditor",
    nameAr: "مراجع (قراءة فقط)",
    nameEn: "Auditor (Read-Only)",
    permissions: [
      "org.companies.view",
      "org.branches.view",
      "org.audit.view",
      "accounting.coa.view",
      "accounting.journals.view",
      "accounting.fiscal.view",
      "accounting.reports.view",
      "accounting.integrity.run",
      "treasury.vouchers.view",
      "sales.view",
      "purchases.view",
      "inventory.view",
      "hr.view",
      "assets.view",
      "projects.view",
      "crm.view",
    ],
    isSystem: true,
  },
];

module.exports = {
  EGYPTIAN_COA_TEMPLATE,
  DEFAULT_CURRENCIES,
  DEFAULT_ROLES,
};
