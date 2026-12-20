const Branch = require("../models/Branch");
const Company = require("../models/Company");
const Customer = require("../models/Customer");
const Product = require("../models/Product");
const PostingProfile = require("../models/PostingProfile");
const DocumentSequence = require("../models/DocumentSequence");
const SalesInvoice = require("../models/SalesInvoice");
const AppError = require("../errors/AppError");
const postingService = require("./postingService");
const inventoryService = require("./inventoryService");
const { logAudit } = require("./auditService");
const { tafqeetEGP, tafqeetEGPEn } = require("../utils/tafqeet");
const {
  mulDecimals,
  addDecimals,
  subDecimals,
  toMinorUnits,
  fromMinorUnits,
  roundDecimalString,
} = require("../utils/decimal");

const DOC_PREFIX_MAP = {
  QUOTATION: "QT",
  SALES_ORDER: "SO",
  DELIVERY_NOTE: "DN",
  TAX_INVOICE: "INV",
  SERVICE_INVOICE: "SINV",
  POS_RECEIPT: "POS",
  CREDIT_NOTE: "CN",
  DEBIT_NOTE: "DBN",
};

/**
 * Line-by-line Egyptian tax & discount calculation (exact BigInt decimals).
 */
function calculateSalesLines(rawLines, defaultVatRate = 14) {
  let subtotalUnits = 0n;
  let discountUnits = 0n;
  let taxableUnits = 0n;
  let vatUnits = 0n;
  let scheduleTaxUnits = 0n;
  let grandTotalUnits = 0n;

  const computed = rawLines.map((line, idx) => {
    const qty = Number(line.quantity);
    const bonusQty = Number(line.bonusQuantity || 0);
    if (!Number.isFinite(qty) || qty <= 0) {
      throw new AppError(`Line ${idx + 1}: Quantity must be greater than zero`, 400, "INVALID_QUANTITY");
    }

    const unitPriceStr = roundDecimalString(line.unitPrice ?? 0, 2);
    const grossStr = mulDecimals(qty, unitPriceStr, 2);

    const discountRate = Number(line.discountRate || 0);
    const discountAmountStr =
      line.discountAmount !== undefined && Number(line.discountAmount) > 0
        ? roundDecimalString(line.discountAmount, 2)
        : discountRate > 0
          ? mulDecimals(grossStr, discountRate / 100, 2)
          : "0.00";

    const taxableStr = subDecimals(grossStr, discountAmountStr, 2);
    const vatRate = line.vatRate !== undefined ? Number(line.vatRate) : defaultVatRate;
    const vatAmountStr = vatRate > 0 ? mulDecimals(taxableStr, vatRate / 100, 2) : "0.00";
    const scheduleTaxStr = roundDecimalString(line.scheduleTaxAmount || 0, 2);
    const lineTotalStr = addDecimals([taxableStr, vatAmountStr, scheduleTaxStr], 2);

    subtotalUnits += toMinorUnits(grossStr, 2);
    discountUnits += toMinorUnits(discountAmountStr, 2);
    taxableUnits += toMinorUnits(taxableStr, 2);
    vatUnits += toMinorUnits(vatAmountStr, 2);
    scheduleTaxUnits += toMinorUnits(scheduleTaxStr, 2);
    grandTotalUnits += toMinorUnits(lineTotalStr, 2);

    return {
      lineNo: idx + 1,
      productId: line.productId || null,
      itemCode: line.itemCode || "",
      etaItemCode: line.etaItemCode || "",
      description: line.description || "",
      unitCode: (line.unitCode || "EA").toUpperCase(),
      unitNameAr: line.unitNameAr || "قطعة",
      quantity: qty,
      bonusQuantity: bonusQty,
      unitPrice: unitPriceStr,
      discountRate,
      discountAmount: discountAmountStr,
      grossAmount: grossStr,
      taxableAmount: taxableStr,
      vatRate,
      vatAmount: vatAmountStr,
      scheduleTaxAmount: scheduleTaxStr,
      lineTotal: lineTotalStr,
      unitCost: "0.00",
      cogsAmount: "0.00",
    };
  });

  return {
    lines: computed,
    subtotal: fromMinorUnits(subtotalUnits, 2),
    discountTotal: fromMinorUnits(discountUnits, 2),
    taxableTotal: fromMinorUnits(taxableUnits, 2),
    vatTotal: fromMinorUnits(vatUnits, 2),
    scheduleTaxTotal: fromMinorUnits(scheduleTaxUnits, 2),
    grandTotal: fromMinorUnits(grandTotalUnits, 2),
  };
}

/**
 * Create a Sales Document (Quotation, Sales Order, Tax Invoice, Service Invoice, POS Receipt, Credit/Debit Note).
 * Automatically handles inventory deduction/restoration, COGS, and balanced GL posting for financial documents.
 */
async function createSalesDocument(payload, user = null, context = {}) {
  const {
    companyId,
    branchId,
    warehouseId = null,
    documentType = "TAX_INVOICE",
    invoiceDate = new Date(),
    dueDate = null,
    source = "MANUAL",
    paymentType = "CREDIT",
    customerId = null,
    customerName = "",
    customerType = "B2C",
    customerTaxNumber = "",
    customerNationalId = "",
    customerAddress = "",
    salesRepName = "",
    cashierName = "",
    shiftId = null,
    ecommerceOrderRef = "",
    sourceDocumentId = null,
    originalInvoiceId = null,
    currency = "EGP",
    exchangeRate = 1,
    lines = [],
    notes = "",
  } = payload;

  if (!SalesInvoice.DOCUMENT_TYPES.includes(documentType)) {
    throw new AppError("Invalid sales document type", 400, "INVALID_DOC_TYPE");
  }

  const [company, branch, profile] = await Promise.all([
    Company.findById(companyId).lean(),
    Branch.findOne({ _id: branchId, companyId }).lean(),
    PostingProfile.findOne({ companyId }).lean(),
  ]);

  if (!company) throw new AppError("Company not found", 404, "COMPANY_NOT_FOUND");
  if (!branch) throw new AppError("Branch not found", 404, "BRANCH_NOT_FOUND");

  let customer = null;
  if (customerId) {
    customer = await Customer.findById(customerId).lean();
    if (!customer) throw new AppError("Customer not found", 404, "CUSTOMER_NOT_FOUND");
    if (customer.isSuspended) {
      throw new AppError("This customer account is suspended", 400, "CUSTOMER_SUSPENDED");
    }
  }

  // Enrich product lines
  const enrichedRawLines = [];
  for (const line of lines) {
    let prod = null;
    if (line.productId) {
      prod = await Product.findById(line.productId).lean();
      if (!prod) throw new AppError("Product not found in invoice line", 404, "PRODUCT_NOT_FOUND");
    }
    enrichedRawLines.push({
      ...line,
      itemCode: line.itemCode || prod?.sku || "",
      etaItemCode: line.etaItemCode || prod?.etaItemCode || "",
      description: line.description || prod?.name || "بند مبيعات",
      unitCode: line.unitCode || prod?.unitCode || "EA",
      unitNameAr: line.unitNameAr || prod?.unitNameAr || "قطعة",
      unitPrice: line.unitPrice ?? prod?.price ?? 0,
      vatRate: line.vatRate !== undefined ? line.vatRate : prod?.taxable === false ? 0 : prod?.vatRate ?? 14,
    });
  }

  const calc = calculateSalesLines(enrichedRawLines, 14);
  const grandTotalBase =
    Number(exchangeRate) === 1
      ? calc.grandTotal
      : mulDecimals(calc.grandTotal, exchangeRate, 2);

  // Enforce credit limit if credit sale
  const isFinancialInvoice = [
    "TAX_INVOICE",
    "SERVICE_INVOICE",
    "POS_RECEIPT",
    "DEBIT_NOTE",
  ].includes(documentType);
  const isCreditNote = documentType === "CREDIT_NOTE";

  if (isFinancialInvoice && paymentType === "CREDIT" && customer?.creditLimit > 0) {
    if (Number(grandTotalBase) > Number(customer.creditLimit)) {
      throw new AppError(
        `Invoice total (${grandTotalBase}) exceeds customer credit limit (${customer.creditLimit})`,
        400,
        "CREDIT_LIMIT_EXCEEDED"
      );
    }
  }

  // Resolve warehouse for stock-affecting documents
  const affectsStock = ["TAX_INVOICE", "POS_RECEIPT", "CREDIT_NOTE"].includes(documentType);
  let resolvedWarehouseId = warehouseId;
  if (affectsStock && !resolvedWarehouseId) {
    const defaultWh = await inventoryService.ensureDefaultWarehouse(companyId, branchId);
    resolvedWarehouseId = defaultWh._id;
  }

  // Process stock movements and compute COGS
  let totalCogsUnits = 0n;
  if (affectsStock) {
    for (const line of calc.lines) {
      if (!line.productId) continue;
      const totalStockQty = Number(line.quantity) + Number(line.bonusQuantity || 0);
      if (isCreditNote) {
        // Restore returned stock to warehouse
        const prod = await Product.findById(line.productId).lean();
        const unitCostStr = roundDecimalString(prod?.averageCost || prod?.purchasePrice || 0, 2);
        await inventoryService.receiveStock({
          companyId,
          warehouseId: resolvedWarehouseId,
          productId: line.productId,
          quantity: totalStockQty,
          unitCost: unitCostStr,
          reason: `مرتجع مبيعات (إشعار دائن)`,
          user,
        });
        const cogsStr = mulDecimals(totalStockQty, unitCostStr, 2);
        line.unitCost = unitCostStr;
        line.cogsAmount = cogsStr;
        totalCogsUnits += toMinorUnits(cogsStr, 2);
      } else {
        // Deduct sold + bonus stock from warehouse
        const issued = await inventoryService.issueStock({
          companyId,
          warehouseId: resolvedWarehouseId,
          productId: line.productId,
          quantity: totalStockQty,
          allowNegativeStock: Boolean(company.allowNegativeStock),
          reason: `صرف مبيعات (${documentType})`,
          user,
        });
        line.unitCost = issued.unitCost;
        line.cogsAmount = issued.cogsAmount;
        totalCogsUnits += toMinorUnits(issued.cogsAmount, 2);
      }
    }
  }

  const totalCogsStr = fromMinorUnits(totalCogsUnits, 2);
  const docPrefix = DOC_PREFIX_MAP[documentType];
  const invoiceNumber = await DocumentSequence.nextNumber({
    companyId,
    branchCode: branch.code,
    docType: docPrefix,
    fiscalYear: new Date(invoiceDate).getUTCFullYear(),
    prefix: docPrefix,
  });

  const isPaidImmediately = paymentType !== "CREDIT" && (isFinancialInvoice || isCreditNote);
  const status =
    documentType === "QUOTATION" || documentType === "SALES_ORDER" || documentType === "DELIVERY_NOTE"
      ? "DRAFT"
      : isPaidImmediately
        ? "PAID"
        : "POSTED";

  // Generate balanced double-entry journal(s) via PostingService
  let journalEntry = null;
  let cogsJournalEntry = null;

  if (isFinancialInvoice || isCreditNote) {
    if (!profile) {
      throw new AppError("Posting Profile is not configured for this company", 400, "MISSING_POSTING_PROFILE");
    }

    const settlementAccountId =
      paymentType === "CREDIT"
        ? profile.arControl
        : paymentType === "CASH"
          ? profile.cashMain
          : profile.bankMain;

    const revenueAccountId =
      documentType === "SERVICE_INVOICE"
        ? profile.serviceRevenue || profile.salesRevenue
        : isCreditNote
          ? profile.salesReturns || profile.salesRevenue
          : profile.salesRevenue;

    const jLines = [];
    if (isCreditNote) {
      // Debit Sales Returns (taxable), Debit VAT Output (vat), Credit AR/Cash (grandTotal)
      jLines.push({
        accountId: revenueAccountId,
        debit: calc.taxableTotal,
        credit: "0.00",
        description: `إشعار دائن / مرتجع ${invoiceNumber}`,
      });
      if (toMinorUnits(calc.vatTotal, 2) > 0n) {
        jLines.push({
          accountId: profile.vatOutput,
          debit: calc.vatTotal,
          credit: "0.00",
          description: `عكس ض.ق.م ${invoiceNumber}`,
        });
      }
      if (toMinorUnits(calc.scheduleTaxTotal, 2) > 0n && profile.scheduleTaxPayable) {
        jLines.push({
          accountId: profile.scheduleTaxPayable,
          debit: calc.scheduleTaxTotal,
          credit: "0.00",
          description: `عكس ضريبة جدول ${invoiceNumber}`,
        });
      }
      jLines.push({
        accountId: settlementAccountId,
        partyType: customer ? "CUSTOMER" : "NONE",
        partyId: customer?._id || null,
        partyName: customer?.name || customerName,
        debit: "0.00",
        credit: calc.grandTotal,
        description: `إشعار دائن ${invoiceNumber}`,
      });
    } else {
      // Sales Invoice / Service Invoice / POS / Debit Note:
      // Debit AR/Cash (grandTotal) + Debit Sales Discount (if > 0)
      // Credit Sales Revenue (subtotal) + Credit VAT Output (if > 0) + Credit Schedule Tax (if > 0)
      jLines.push({
        accountId: settlementAccountId,
        partyType: customer ? "CUSTOMER" : "NONE",
        partyId: customer?._id || null,
        partyName: customer?.name || customerName,
        debit: calc.grandTotal,
        credit: "0.00",
        description: `فاتورة ${invoiceNumber}`,
      });
      if (toMinorUnits(calc.discountTotal, 2) > 0n && profile.salesDiscount) {
        jLines.push({
          accountId: profile.salesDiscount,
          debit: calc.discountTotal,
          credit: "0.00",
          description: `خصم مسموح به ${invoiceNumber}`,
        });
      }
      jLines.push({
        accountId: revenueAccountId,
        debit: "0.00",
        credit: toMinorUnits(calc.discountTotal, 2) > 0n && profile.salesDiscount ? calc.subtotal : calc.taxableTotal,
        description: `إيراد فاتورة ${invoiceNumber}`,
      });
      if (toMinorUnits(calc.vatTotal, 2) > 0n) {
        jLines.push({
          accountId: profile.vatOutput,
          debit: "0.00",
          credit: calc.vatTotal,
          description: `ضريبة القيمة المضافة ${invoiceNumber}`,
        });
      }
      if (toMinorUnits(calc.scheduleTaxTotal, 2) > 0n && profile.scheduleTaxPayable) {
        jLines.push({
          accountId: profile.scheduleTaxPayable,
          debit: "0.00",
          credit: calc.scheduleTaxTotal,
          description: `ضريبة الجدول ${invoiceNumber}`,
        });
      }
    }

    journalEntry = await postingService.createAndPostJournal(
      {
        companyId,
        branchId,
        entryDate: invoiceDate,
        entryType: isCreditNote ? "AUTO_SALE_RETURN" : "AUTO_SALE",
        description: `${invoiceNumber} - ${customer?.name || customerName}`,
        currency,
        exchangeRate,
        referenceType: documentType,
        referenceNumber: invoiceNumber,
        lines: jLines,
      },
      user,
      context
    );

    // Automated COGS Journal (Debit COGS / Credit Inventory, or reversed for Credit Note)
    if (totalCogsUnits > 0n && profile.cogs && profile.inventory) {
      const cogsLines = isCreditNote
        ? [
            { accountId: profile.inventory, debit: totalCogsStr, credit: "0.00", description: `استرداد مخزون ${invoiceNumber}` },
            { accountId: profile.cogs, debit: "0.00", credit: totalCogsStr, description: `عكس تكلفة بضاعة ${invoiceNumber}` },
          ]
        : [
            { accountId: profile.cogs, debit: totalCogsStr, credit: "0.00", description: `تكلفة البضاعة المباعة ${invoiceNumber}` },
            { accountId: profile.inventory, debit: "0.00", credit: totalCogsStr, description: `صرف مخزون ${invoiceNumber}` },
          ];

      cogsJournalEntry = await postingService.createAndPostJournal(
        {
          companyId,
          branchId,
          entryDate: invoiceDate,
          entryType: isCreditNote ? "AUTO_SALE_RETURN" : "AUTO_SALE",
          description: `قيد تكلفة البضاعة للفاتورة ${invoiceNumber}`,
          currency: company.baseCurrency || "EGP",
          exchangeRate: 1,
          referenceType: `${documentType}_COGS`,
          referenceNumber: invoiceNumber,
          lines: cogsLines,
        },
        user,
        context
      );
    }
  }

  const doc = await SalesInvoice.create({
    companyId,
    branchId,
    warehouseId: resolvedWarehouseId,
    documentType,
    invoiceNumber,
    invoiceDate: new Date(invoiceDate),
    dueDate: dueDate ? new Date(dueDate) : new Date(invoiceDate),
    source,
    paymentType,
    customerId: customer?._id || null,
    customerName: customer?.name || customerName || "عميل نقدي",
    customerType: customer?.customerType || customerType,
    customerTaxNumber: customer?.taxRegistrationNumber || customerTaxNumber,
    customerNationalId: customer?.nationalId || customerNationalId,
    customerAddress: customer?.address || customerAddress,
    salesRepName: salesRepName || customer?.salesRepName || "",
    cashierName: cashierName || user?.name || "",
    shiftId: shiftId || null,
    ecommerceOrderRef,
    sourceDocumentId,
    originalInvoiceId,
    currency: String(currency).toUpperCase(),
    exchangeRate,
    lines: calc.lines,
    subtotal: calc.subtotal,
    discountTotal: calc.discountTotal,
    taxableTotal: calc.taxableTotal,
    vatTotal: calc.vatTotal,
    scheduleTaxTotal: calc.scheduleTaxTotal,
    grandTotal: calc.grandTotal,
    grandTotalBase,
    paidAmount: isPaidImmediately ? calc.grandTotal : "0.00",
    balanceDue: isPaidImmediately ? "0.00" : calc.grandTotal,
    totalCogs: totalCogsStr,
    amountInWordsAr: tafqeetEGP(grandTotalBase),
    amountInWordsEn: tafqeetEGPEn(grandTotalBase),
    notes,
    status,
    journalEntryId: journalEntry?._id || null,
    cogsJournalEntryId: cogsJournalEntry?._id || null,
    createdBy: user?._id || user?.id || null,
    createdByName: user?.name || "System",
  });

  await logAudit({
    companyId,
    branchId,
    user,
    action: `SALES_${documentType}_CREATED`,
    entityType: "SalesInvoice",
    entityId: doc._id,
    entityNumber: doc.invoiceNumber,
    after: {
      documentType: doc.documentType,
      grandTotal: doc.grandTotal,
      vatTotal: doc.vatTotal,
      totalCogs: doc.totalCogs,
      journalEntryId: journalEntry ? String(journalEntry._id) : null,
      cogsJournalEntryId: cogsJournalEntry ? String(cogsJournalEntry._id) : null,
    },
    ipAddress: context.ipAddress || "",
  });

  return doc;
}

/**
 * Convert Quotation -> Sales Order or Sales Order / Quotation -> Tax Invoice.
 */
async function convertSalesDocument(sourceId, targetType = "TAX_INVOICE", overrides = {}, user = null, context = {}) {
  const sourceDoc = await SalesInvoice.findById(sourceId);
  if (!sourceDoc) throw new AppError("Source document not found", 404, "DOCUMENT_NOT_FOUND");
  if (!["QUOTATION", "SALES_ORDER"].includes(sourceDoc.documentType)) {
    throw new AppError("Only quotations and sales orders can be converted", 400, "CANNOT_CONVERT");
  }

  const converted = await createSalesDocument(
    {
      companyId: sourceDoc.companyId,
      branchId: sourceDoc.branchId,
      warehouseId: overrides.warehouseId || sourceDoc.warehouseId,
      documentType: targetType,
      invoiceDate: overrides.invoiceDate || new Date(),
      paymentType: overrides.paymentType || sourceDoc.paymentType,
      customerId: sourceDoc.customerId,
      customerName: sourceDoc.customerName,
      customerType: sourceDoc.customerType,
      customerTaxNumber: sourceDoc.customerTaxNumber,
      customerNationalId: sourceDoc.customerNationalId,
      customerAddress: sourceDoc.customerAddress,
      salesRepName: sourceDoc.salesRepName,
      currency: sourceDoc.currency,
      exchangeRate: sourceDoc.exchangeRate,
      sourceDocumentId: sourceDoc._id,
      lines: sourceDoc.lines.map((l) => ({
        productId: l.productId,
        itemCode: l.itemCode,
        etaItemCode: l.etaItemCode,
        description: l.description,
        unitCode: l.unitCode,
        unitNameAr: l.unitNameAr,
        quantity: l.quantity,
        bonusQuantity: l.bonusQuantity,
        unitPrice: l.unitPrice,
        discountRate: l.discountRate,
        vatRate: l.vatRate,
      })),
      notes: overrides.notes || sourceDoc.notes,
    },
    user,
    context
  );

  sourceDoc.status = "CONVERTED";
  await sourceDoc.save();

  return converted;
}

module.exports = {
  calculateSalesLines,
  createSalesDocument,
  convertSalesDocument,
};
