const Customer = require("../models/Customer");
const Supplier = require("../models/Supplier");
const Employee = require("../models/Employee");
const Product = require("../models/Product");
const JournalEntry = require("../models/JournalEntry");
const Voucher = require("../models/Voucher");
const Check = require("../models/Check");
const SalesInvoice = require("../models/SalesInvoice");
const PurchaseDocument = require("../models/PurchaseDocument");
const Project = require("../models/Project");
const ProgressBilling = require("../models/ProgressBilling");
const CrmLead = require("../models/CrmLead");
const DocumentTemplate = require("../models/DocumentTemplate");
const AppError = require("../errors/AppError");
const { resolveCompanyId } = require("./orgController");
const taxEngineService = require("../services/taxEngineService");
const postingService = require("../services/postingService");

// Short-TTL in-memory cache for ERP KPIs so repeated visits respond in <5ms
const KPI_CACHE_TTL_MS = process.env.NODE_ENV === "test" ? 0 : 30_000;
const kpiCache = new Map();

async function getErpDashboardKpis(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const cacheKey = String(companyId);
    const cached = kpiCache.get(cacheKey);
    if (KPI_CACHE_TTL_MS > 0 && cached && Date.now() < cached.expiresAt) {
      req.serverTiming?.record("cache", 0.1, "KPI Memory Cache Hit");
      res.set("Cache-Control", "private, max-age=15, stale-while-revalidate=60");
      return res.json(cached.data);
    }

    const in7Days = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const runDb = (fn) => (req.serverTiming ? req.serverTiming.measure("db", fn, "MongoDB KPIs") : fn());

    const [
      customersCount,
      suppliersCount,
      employeesCount,
      journalsCount,
      paymentVouchersCount,
      receiptVouchersCount,
      salesInvoicesCount,
      purchaseBillsCount,
      projectsCount,
      uncollectedBillingsCount,
      etaPendingCount,
      checksDueSoon,
      lowStockCount,
      openLeadsCount,
      vatReturn,
      trialBalance,
    ] = await runDb(() =>
      Promise.all([
        Customer.countDocuments(),
        Supplier.countDocuments({ companyId }),
        Employee.countDocuments({ companyId, isActive: true }),
        JournalEntry.countDocuments({ companyId }),
        Voucher.countDocuments({ companyId, voucherType: "PAYMENT" }),
        Voucher.countDocuments({ companyId, voucherType: "RECEIPT" }),
        SalesInvoice.countDocuments({ companyId, documentType: { $in: ["TAX_INVOICE", "SERVICE_INVOICE", "POS_RECEIPT"] } }),
        PurchaseDocument.countDocuments({ companyId, documentType: "SUPPLIER_INVOICE" }),
        Project.countDocuments({ companyId }),
        ProgressBilling.countDocuments({ companyId, status: "POSTED" }),
        SalesInvoice.countDocuments({
          companyId,
          documentType: { $in: ["TAX_INVOICE", "SERVICE_INVOICE", "CREDIT_NOTE", "DEBIT_NOTE"] },
          etaStatus: { $in: ["NOT_SUBMITTED", "INVALID", "REJECTED"] },
        }),
        Check.find({
          companyId,
          dueDate: { $lte: in7Days },
          status: { $in: ["UNDER_COLLECTION", "DEPOSITED", "ISSUED"] },
        })
          .select("amountBase")
          .lean(),
        Product.countDocuments({ $expr: { $lte: ["$stock", "$minStock"] } }),
        CrmLead.countDocuments({ companyId, stage: { $nin: ["WON", "LOST"] } }),
        taxEngineService.getVatReturnReport({ companyId }),
        postingService.getTrialBalance({ companyId }),
      ])
    );

    const checksDueSoonTotal = checksDueSoon.reduce(
      (sum, c) => sum + Number(c.amountBase?.toString?.() || c.amountBase || 0),
      0
    );

    const payload = {
      counts: {
        customers: customersCount,
        suppliers: suppliersCount,
        employees: employeesCount,
        journals: journalsCount,
        paymentVouchers: paymentVouchersCount,
        receiptVouchers: receiptVouchersCount,
        salesInvoices: salesInvoicesCount,
        purchaseBills: purchaseBillsCount,
        projects: projectsCount,
        uncollectedBillings: uncollectedBillingsCount,
        lowStockProducts: lowStockCount,
        openLeads: openLeadsCount,
      },
      egyptianAlerts: {
        etaPendingOrRejected: etaPendingCount,
        checksDueWithin7DaysCount: checksDueSoon.length,
        checksDueWithin7DaysTotal: Math.round(checksDueSoonTotal * 100) / 100,
        vatNetPayable: vatReturn.netVatPayable,
        whtPayable: vatReturn.withholdingTaxPayable,
        trialBalanceBalanced: trialBalance.totals.isBalanced,
      },
    };

    if (KPI_CACHE_TTL_MS > 0) {
      kpiCache.set(cacheKey, { data: payload, expiresAt: Date.now() + KPI_CACHE_TTL_MS });
    }

    res.set("Cache-Control", "private, max-age=15, stale-while-revalidate=60");
    return res.json(payload);
  } catch (error) {
    next(error);
  }
}

async function listLeads(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const items = await CrmLead.find({ companyId }).sort({ createdAt: -1 });
    res.json(items);
  } catch (error) {
    next(error);
  }
}

async function createLead(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const lead = await CrmLead.create({
      ...req.body,
      companyId,
      createdBy: req.user._id,
    });
    res.status(201).json(lead);
  } catch (error) {
    next(error);
  }
}

async function updateLeadStage(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const lead = await CrmLead.findOne({ _id: req.params.id, companyId });
    if (!lead) throw new AppError("Lead not found", 404, "LEAD_NOT_FOUND");

    if (req.body.stage) lead.stage = req.body.stage;
    if (req.body.nextTaskNote !== undefined) lead.nextTaskNote = req.body.nextTaskNote;

    // Optional: auto-convert WON lead into Customer
    if (req.body.convertToCustomer && !lead.convertedCustomerId) {
      const email = lead.email || `lead-${Date.now()}@nexora.eg`;
      const existing = await Customer.findOne({ email });
      const customer =
        existing ||
        (await Customer.create({
          name: lead.contactName,
          email,
          phone: lead.phone || "",
          status: "Active",
          createdBy: req.user._id,
        }));
      lead.stage = "WON";
      lead.convertedCustomerId = customer._id;
    }

    await lead.save();
    res.json(lead);
  } catch (error) {
    next(error);
  }
}

async function listTemplates(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const existing = await DocumentTemplate.find({ companyId }).sort({ docType: 1 });
    if (existing.length >= 5) {
      return res.json(existing);
    }
    const defaults = [
      { docType: "TAX_INVOICE", nameAr: "قالب الفاتورة الضريبية المصرية" },
      { docType: "PAYMENT_VOUCHER", nameAr: "قالب سند الصرف" },
      { docType: "RECEIPT_VOUCHER", nameAr: "قالب سند القبض" },
      { docType: "QUOTATION", nameAr: "قالب عرض السعر" },
      { docType: "PAYSLIP", nameAr: "قالب قسيمة المرتب" },
    ];
    await Promise.all(
      defaults.map((d) =>
        DocumentTemplate.findOneAndUpdate(
          { companyId, docType: d.docType },
          { $setOnInsert: { ...d, companyId } },
          { upsert: true }
        )
      )
    );
    const items = await DocumentTemplate.find({ companyId }).sort({ docType: 1 });
    return res.json(items);
  } catch (error) {
    return next(error);
  }
}

async function updateTemplate(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const updated = await DocumentTemplate.findOneAndUpdate(
      { companyId, docType: req.params.docType },
      { ...req.body, companyId, updatedBy: req.user._id },
      { upsert: true, new: true }
    );
    res.json(updated);
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getErpDashboardKpis,
  listLeads,
  createLead,
  updateLeadStage,
  listTemplates,
  updateTemplate,
};
