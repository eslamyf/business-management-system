const Account = require("../models/Account");
const Branch = require("../models/Branch");
const Supplier = require("../models/Supplier");
const Product = require("../models/Product");
const PostingProfile = require("../models/PostingProfile");
const DocumentSequence = require("../models/DocumentSequence");
const PurchaseDocument = require("../models/PurchaseDocument");
const LetterOfCredit = require("../models/LetterOfCredit");
const AppError = require("../errors/AppError");
const postingService = require("./postingService");
const inventoryService = require("./inventoryService");
const { logAudit } = require("./auditService");
const { tafqeetEGP, tafqeetEGPEn } = require("../utils/tafqeet");
const {
  mulDecimals,
  addDecimals,
  subDecimals,
  divDecimals,
  toMinorUnits,
  fromMinorUnits,
  roundDecimalString,
} = require("../utils/decimal");

const PREFIX_MAP = {
  PR: "PR",
  PO: "PO",
  GRN: "GRN",
  SUPPLIER_INVOICE: "PINV",
  PURCHASE_RETURN: "PRET",
};

/**
 * Evaluate 3-Way Match (PO <-> GRN <-> Supplier Invoice).
 */
async function evaluateThreeWayMatch({ purchaseOrderId, grnId, lines }) {
  if (!purchaseOrderId && !grnId) {
    return { status: "NOT_APPLICABLE", notes: "" };
  }

  const [po, grn] = await Promise.all([
    purchaseOrderId ? PurchaseDocument.findById(purchaseOrderId).lean() : null,
    grnId ? PurchaseDocument.findById(grnId).lean() : null,
  ]);

  const discrepancies = [];
  const invQtyTotal = lines.reduce((s, l) => s + Number(l.quantity || 0), 0);

  if (po) {
    const poQtyTotal = (po.lines || []).reduce((s, l) => s + Number(l.quantity || 0), 0);
    if (invQtyTotal > poQtyTotal) {
      discrepancies.push(`الكمية المفوترة (${invQtyTotal}) أكبر من كمية أمر الشراء (${poQtyTotal})`);
    }
  }
  if (grn) {
    const grnQtyTotal = (grn.lines || []).reduce((s, l) => s + Number(l.quantity || 0), 0);
    if (invQtyTotal !== grnQtyTotal) {
      discrepancies.push(`الكمية المفوترة (${invQtyTotal}) لا تطابق الكمية المستلمة في GRN (${grnQtyTotal})`);
    }
  }

  return discrepancies.length === 0
    ? { status: "MATCHED", notes: "مطابقة ثلاثية ناجحة (PO ↔ GRN ↔ الفاتورة)" }
    : { status: "MISMATCHED", notes: discrepancies.join(" | ") };
}

/**
 * Create Purchase Document (PR, PO, GRN, SUPPLIER_INVOICE, PURCHASE_RETURN)
 * with Landed Cost allocation, 3-Way Match, Stock Receipt, and balanced GL posting (VAT Input + WHT Form 41).
 */
async function createPurchaseDocument(payload, user = null, context = {}) {
  const {
    companyId,
    branchId,
    warehouseId = null,
    documentType = "SUPPLIER_INVOICE",
    documentDate = new Date(),
    dueDate = null,
    supplierId = null,
    supplierName = "",
    supplierTaxNumber = "",
    supplierInvoiceRef = "",
    purchaseOrderId = null,
    grnId = null,
    currency = "EGP",
    exchangeRate = 1,
    paymentType = "CREDIT",
    lines = [],
    landedCosts = [],
    whtMinThreshold = 300,
    notes = "",
  } = payload;

  if (!PurchaseDocument.PURCHASE_DOC_TYPES.includes(documentType)) {
    throw new AppError("Invalid purchase document type", 400, "INVALID_DOC_TYPE");
  }

  const [branch, profile] = await Promise.all([
    Branch.findOne({ _id: branchId, companyId }).lean(),
    PostingProfile.findOne({ companyId }).lean(),
  ]);
  if (!branch) throw new AppError("Branch not found", 404, "BRANCH_NOT_FOUND");

  let supplier = null;
  if (supplierId) {
    supplier = await Supplier.findById(supplierId).lean();
    if (!supplier) throw new AppError("Supplier not found", 404, "SUPPLIER_NOT_FOUND");
  }

  // 1. Compute subtotal & landed cost total
  let subtotalUnits = 0n;
  const rawComputed = [];
  for (let i = 0; i < lines.length; i += 1) {
    const l = lines[i];
    const qty = Number(l.quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      throw new AppError(`Line ${i + 1}: Quantity must be positive`, 400, "INVALID_QUANTITY");
    }
    let prod = null;
    if (l.productId) {
      prod = await Product.findById(l.productId).lean();
    }
    const unitCostStr = roundDecimalString(l.unitCost ?? prod?.purchasePrice ?? 0, 2);
    const grossStr = mulDecimals(qty, unitCostStr, 2);
    subtotalUnits += toMinorUnits(grossStr, 2);
    rawComputed.push({
      lineNo: i + 1,
      productId: l.productId || null,
      expenseAccountId: l.expenseAccountId || null,
      description: l.description || prod?.name || "بند مشتريات",
      quantity: qty,
      unitCost: unitCostStr,
      grossAmount: grossStr,
      vatRate: l.vatRate !== undefined ? Number(l.vatRate) : 14,
      whtRate: l.whtRate !== undefined ? Number(l.whtRate) : supplier?.defaultWhtRate ?? 0,
    });
  }

  let landedTotalUnits = 0n;
  const normalizedLanded = (landedCosts || []).map((lc) => {
    const amtStr = roundDecimalString(lc.amount || 0, 2);
    landedTotalUnits += toMinorUnits(amtStr, 2);
    return {
      type: lc.type || "SHIPPING",
      description: lc.description || "",
      amount: amtStr,
    };
  });

  const subtotalStr = fromMinorUnits(subtotalUnits, 2);
  const landedTotalStr = fromMinorUnits(landedTotalUnits, 2);

  // 2. Proportionally allocate landed costs & compute VAT Input + WHT (Form 41)
  let vatTotalUnits = 0n;
  let whtTotalUnits = 0n;
  let allocatedRunningUnits = 0n;
  const applyWht = Number(subtotalStr) >= Number(whtMinThreshold);

  const computedLines = rawComputed.map((l, idx) => {
    let allocatedStr = "0.00";
    if (landedTotalUnits > 0n && subtotalUnits > 0n) {
      if (idx === rawComputed.length - 1) {
        allocatedStr = fromMinorUnits(landedTotalUnits - allocatedRunningUnits, 2);
      } else {
        const share = divDecimals(l.grossAmount, subtotalStr, 6);
        allocatedStr = mulDecimals(landedTotalStr, share, 2);
        allocatedRunningUnits += toMinorUnits(allocatedStr, 2);
      }
    }

    const totalLineCapitalized = addDecimals([l.grossAmount, allocatedStr], 2);
    const effectiveUnitCost = divDecimals(totalLineCapitalized, l.quantity, 2);
    const vatAmount = l.vatRate > 0 ? mulDecimals(l.grossAmount, l.vatRate / 100, 2) : "0.00";
    const whtAmount = applyWht && l.whtRate > 0 ? mulDecimals(l.grossAmount, l.whtRate / 100, 2) : "0.00";
    const lineTotal = subDecimals(addDecimals([l.grossAmount, vatAmount], 2), whtAmount, 2);

    vatTotalUnits += toMinorUnits(vatAmount, 2);
    whtTotalUnits += toMinorUnits(whtAmount, 2);

    return {
      ...l,
      landedCostAllocated: allocatedStr,
      effectiveUnitCost,
      vatAmount,
      whtAmount,
      lineTotal,
    };
  });

  const vatInputTotal = fromMinorUnits(vatTotalUnits, 2);
  const whtTotal = fromMinorUnits(whtTotalUnits, 2);
  const netPayableToSupplier = subDecimals(addDecimals([subtotalStr, vatInputTotal], 2), whtTotal, 2);
  const totalCostCapitalized = addDecimals([subtotalStr, landedTotalStr], 2);

  // 3. Three-Way Match check for SUPPLIER_INVOICE
  const matchResult =
    documentType === "SUPPLIER_INVOICE"
      ? await evaluateThreeWayMatch({ purchaseOrderId, grnId, lines: computedLines })
      : { status: "NOT_APPLICABLE", notes: "" };

  // 4. Stock Receipt (on GRN, or direct SUPPLIER_INVOICE without prior GRN)
  const shouldReceiveStock =
    documentType === "GRN" || (documentType === "SUPPLIER_INVOICE" && !grnId);

  let resolvedWarehouseId = warehouseId;
  if (shouldReceiveStock && !resolvedWarehouseId) {
    const defWh = await inventoryService.ensureDefaultWarehouse(companyId, branchId);
    resolvedWarehouseId = defWh._id;
  }

  if (shouldReceiveStock) {
    for (const line of computedLines) {
      if (!line.productId) continue;
      await inventoryService.receiveStock({
        companyId,
        warehouseId: resolvedWarehouseId,
        productId: line.productId,
        quantity: line.quantity,
        unitCost: line.effectiveUnitCost,
        reason: `استلام مشتريات (${documentType})`,
        user,
      });
    }
  }

  // 5. Gapless document number
  const docPrefix = PREFIX_MAP[documentType];
  const documentNumber = await DocumentSequence.nextNumber({
    companyId,
    branchCode: branch.code,
    docType: docPrefix,
    fiscalYear: new Date(documentDate).getUTCFullYear(),
    prefix: docPrefix,
  });

  // 6. Automated Balanced Double-Entry Journal for SUPPLIER_INVOICE / PURCHASE_RETURN
  let journalEntry = null;
  if (documentType === "SUPPLIER_INVOICE" || documentType === "PURCHASE_RETURN") {
    if (!profile) {
      throw new AppError("Posting Profile not configured", 400, "MISSING_POSTING_PROFILE");
    }

    const isReturn = documentType === "PURCHASE_RETURN";
    const settlementAccId =
      paymentType === "CASH"
        ? profile.cashMain
        : paymentType === "BANK_TRANSFER"
          ? profile.bankMain
          : profile.apControl;

    const jLines = [];
    // Debit Inventory (or Expense) per line
    for (const line of computedLines) {
      const lineCap = addDecimals([line.grossAmount, line.landedCostAllocated], 2);
      const targetAcc = line.expenseAccountId || profile.inventory;
      jLines.push({
        accountId: targetAcc,
        debit: isReturn ? "0.00" : lineCap,
        credit: isReturn ? lineCap : "0.00",
        description: `${documentNumber} - ${line.description}`,
      });
    }

    // Debit VAT Input (110401)
    if (vatTotalUnits > 0n && profile.vatInput) {
      jLines.push({
        accountId: profile.vatInput,
        debit: isReturn ? "0.00" : vatInputTotal,
        credit: isReturn ? vatInputTotal : "0.00",
        description: `ض.ق.م مدخلات ${documentNumber}`,
      });
    }

    // Credit Supplier / Cash (netPayableToSupplier)
    jLines.push({
      accountId: settlementAccId,
      partyType: supplier ? "SUPPLIER" : "NONE",
      partyId: supplier?._id || null,
      partyName: supplier?.nameAr || supplierName,
      debit: isReturn ? netPayableToSupplier : "0.00",
      credit: isReturn ? "0.00" : netPayableToSupplier,
      description: `مستحق للمورد ${supplier?.nameAr || supplierName} - ${documentNumber}`,
    });

    // Credit Withholding Tax Payable Form 41 (210203)
    if (whtTotalUnits > 0n && profile.withholdingTaxPayable) {
      jLines.push({
        accountId: profile.withholdingTaxPayable,
        debit: isReturn ? whtTotal : "0.00",
        credit: isReturn ? "0.00" : whtTotal,
        description: `ضريبة خصم وإضافة (نموذج 41) - ${documentNumber}`,
      });
    }

    // Credit Landed Cost Payable/Bank if landed costs > 0
    if (landedTotalUnits > 0n) {
      jLines.push({
        accountId: profile.apControl,
        debit: isReturn ? landedTotalStr : "0.00",
        credit: isReturn ? "0.00" : landedTotalStr,
        description: `مصاريف استيراد/شحن/جمارك (Landed Cost) - ${documentNumber}`,
      });
    }

    journalEntry = await postingService.createAndPostJournal(
      {
        companyId,
        branchId,
        entryDate: documentDate,
        entryType: isReturn ? "AUTO_PURCHASE_RETURN" : "AUTO_PURCHASE",
        description: `${documentNumber} - ${supplier?.nameAr || supplierName}`,
        currency,
        exchangeRate,
        referenceType: documentType,
        referenceNumber: documentNumber,
        lines: jLines,
      },
      user,
      context
    );
  }

  const doc = await PurchaseDocument.create({
    companyId,
    branchId,
    warehouseId: resolvedWarehouseId,
    documentType,
    documentNumber,
    documentDate: new Date(documentDate),
    dueDate: dueDate ? new Date(dueDate) : new Date(documentDate),
    supplierId: supplier?._id || null,
    supplierName: supplier?.nameAr || supplierName || "مورد عام",
    supplierTaxNumber: supplier?.taxRegistrationNumber || supplierTaxNumber,
    supplierInvoiceRef,
    purchaseOrderId,
    grnId,
    currency: String(currency).toUpperCase(),
    exchangeRate,
    paymentType,
    lines: computedLines,
    landedCosts: normalizedLanded,
    subtotal: subtotalStr,
    landedCostTotal: landedTotalStr,
    vatInputTotal,
    whtTotal,
    netPayableToSupplier,
    totalCostCapitalized,
    threeWayMatchStatus: matchResult.status,
    threeWayMatchNotes: matchResult.notes,
    status: journalEntry ? (paymentType === "CREDIT" ? "POSTED" : "PAID") : "DRAFT",
    journalEntryId: journalEntry?._id || null,
    amountInWordsAr: tafqeetEGP(netPayableToSupplier),
    amountInWordsEn: tafqeetEGPEn(netPayableToSupplier),
    notes,
    createdBy: user?._id || user?.id || null,
  });

  await logAudit({
    companyId,
    branchId,
    user,
    action: `PURCHASE_${documentType}_CREATED`,
    entityType: "PurchaseDocument",
    entityId: doc._id,
    entityNumber: doc.documentNumber,
    after: {
      subtotal: doc.subtotal,
      vatInputTotal: doc.vatInputTotal,
      whtTotal: doc.whtTotal,
      netPayableToSupplier: doc.netPayableToSupplier,
      threeWayMatchStatus: doc.threeWayMatchStatus,
    },
    ipAddress: context.ipAddress || "",
  });

  return doc;
}

/**
 * Egyptian Form 41 (نموذج 41 خصم وتحصيل تحت حساب الضريبة) Quarterly Report.
 */
async function getForm41Report({ companyId, fromDate = null, toDate = null }) {
  const filter = {
    companyId,
    documentType: "SUPPLIER_INVOICE",
    status: { $in: ["POSTED", "PARTIALLY_PAID", "PAID"] },
  };
  if (fromDate || toDate) {
    filter.documentDate = {};
    if (fromDate) filter.documentDate.$gte = new Date(fromDate);
    if (toDate) filter.documentDate.$lte = new Date(toDate);
  }

  const docs = await PurchaseDocument.find(filter).sort({ documentDate: 1 }).lean();
  const rows = [];
  let totalTaxableUnits = 0n;
  let totalWhtUnits = 0n;

  for (const d of docs) {
    const whtUnits = toMinorUnits(d.whtTotal ?? 0, 2);
    if (whtUnits <= 0n) continue;
    const subUnits = toMinorUnits(d.subtotal ?? 0, 2);
    totalTaxableUnits += subUnits;
    totalWhtUnits += whtUnits;
    rows.push({
      documentNumber: d.documentNumber,
      documentDate: d.documentDate,
      supplierName: d.supplierName,
      supplierTaxNumber: d.supplierTaxNumber || "—",
      taxableAmount: Number(fromMinorUnits(subUnits, 2)),
      whtAmount: Number(fromMinorUnits(whtUnits, 2)),
    });
  }

  return {
    rows,
    totalTaxable: Number(fromMinorUnits(totalTaxableUnits, 2)),
    totalWhtDeducted: Number(fromMinorUnits(totalWhtUnits, 2)),
  };
}

/**
 * Open a Letter of Credit (اعتماد مستندي): Debit LC (110302) / Credit Bank (110102).
 */
async function openLetterOfCredit(payload, user = null, context = {}) {
  const {
    companyId,
    branchId,
    lcNumber,
    bankName,
    supplierId = null,
    supplierName,
    purchaseOrderId = null,
    openDate = new Date(),
    expiryDate,
    currency = "USD",
    exchangeRate = 49.5,
    amount,
    bankCharges = 0,
    marginPercentage = 100,
    notes = "",
  } = payload;

  const [profile, lcAccount] = await Promise.all([
    PostingProfile.findOne({ companyId }).lean(),
    Account.findOne({ companyId, code: "110302" }).lean(),
  ]);

  const amountBase = mulDecimals(amount, exchangeRate, 2);
  const totalBase = addDecimals([amountBase, bankCharges], 2);

  let openJournal = null;
  if (lcAccount && profile?.bankMain) {
    openJournal = await postingService.createAndPostJournal(
      {
        companyId,
        branchId,
        entryDate: openDate,
        entryType: "AUTO_PURCHASE",
        description: `فتح اعتماد مستندي رقم ${lcNumber} - ${bankName}`,
        currency: "EGP",
        exchangeRate: 1,
        referenceType: "LC_OPEN",
        referenceNumber: lcNumber,
        lines: [
          { accountId: lcAccount._id, debit: totalBase, credit: "0.00", description: `اعتماد مستندي ${lcNumber}` },
          { accountId: profile.bankMain, debit: "0.00", credit: totalBase, description: `تغطية ومصاريف اعتماد ${lcNumber}` },
        ],
      },
      user,
      context
    );
  }

  return LetterOfCredit.create({
    companyId,
    branchId,
    lcNumber,
    bankName,
    supplierId,
    supplierName,
    purchaseOrderId,
    openDate: new Date(openDate),
    expiryDate: new Date(expiryDate || openDate),
    currency,
    exchangeRate,
    amount,
    amountBase,
    bankCharges,
    marginPercentage,
    status: "OPEN",
    openJournalId: openJournal?._id || null,
    notes,
    createdBy: user?._id || user?.id || null,
  });
}

/**
 * Settle Letter of Credit into Merchandise Inventory: Debit Inventory (110301) / Credit LC (110302).
 */
async function settleLetterOfCredit(lcId, user = null, context = {}) {
  const lc = await LetterOfCredit.findById(lcId);
  if (!lc) throw new AppError("Letter of Credit not found", 404, "LC_NOT_FOUND");
  if (lc.status === "SETTLED") throw new AppError("LC is already settled", 400, "LC_ALREADY_SETTLED");

  const [profile, lcAccount] = await Promise.all([
    PostingProfile.findOne({ companyId: lc.companyId }).lean(),
    Account.findOne({ companyId: lc.companyId, code: "110302" }).lean(),
  ]);

  const totalBase = addDecimals([lc.amountBase, lc.bankCharges], 2);
  let settleJournal = null;
  if (lcAccount && profile?.inventory) {
    settleJournal = await postingService.createAndPostJournal(
      {
        companyId: lc.companyId,
        branchId: lc.branchId,
        entryDate: new Date(),
        entryType: "AUTO_PURCHASE",
        description: `إقفال وتسوية اعتماد مستندي ${lc.lcNumber} بالمخزون`,
        currency: "EGP",
        exchangeRate: 1,
        referenceType: "LC_SETTLE",
        referenceNumber: lc.lcNumber,
        lines: [
          { accountId: profile.inventory, debit: totalBase, credit: "0.00", description: `إضافة بضاعة الاعتماد ${lc.lcNumber}` },
          { accountId: lcAccount._id, debit: "0.00", credit: totalBase, description: `إقفال اعتماد مستندي ${lc.lcNumber}` },
        ],
      },
      user,
      context
    );
  }

  lc.status = "SETTLED";
  lc.settleJournalId = settleJournal?._id || null;
  await lc.save();
  return lc;
}

module.exports = {
  createPurchaseDocument,
  getForm41Report,
  openLetterOfCredit,
  settleLetterOfCredit,
};
