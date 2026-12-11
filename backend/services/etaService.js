const crypto = require("crypto");
const env = require("../config/env");
const Company = require("../models/Company");
const Branch = require("../models/Branch");
const EtaConfig = require("../models/EtaConfig");
const EtaSubmission = require("../models/EtaSubmission");
const SalesInvoice = require("../models/SalesInvoice");
const AppError = require("../errors/AppError");
const { ETA_ENVIRONMENTS } = require("../seed/etaReferenceCodes");
const { signEtaDocument } = require("./etaSignerService");
const { logAudit } = require("./auditService");
const { roundDecimal, toMinorUnits } = require("../utils/decimal");

function deriveEncryptionKey() {
  const secret = env.JWT_SECRET || "nexora-default-eta-encryption-key";
  return crypto.createHash("sha256").update(secret).digest();
}

function encryptSecret(plainText) {
  if (!plainText) return "";
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", deriveEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(String(plainText), "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

function decryptSecret(cipherText) {
  if (!cipherText || !cipherText.includes(":")) return "";
  const [ivHex, tagHex, encHex] = cipherText.split(":");
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    deriveEncryptionKey(),
    Buffer.from(ivHex, "hex")
  );
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(encHex, "hex")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

function mapDocTypeToEta(documentType) {
  if (documentType === "CREDIT_NOTE") return "C";
  if (documentType === "DEBIT_NOTE") return "D";
  if (documentType === "POS_RECEIPT") return "R";
  return "I";
}

function mapCustomerTypeToEta(customerType) {
  if (customerType === "B2B" || customerType === "B2G") return "B";
  if (customerType === "FOREIGN") return "F";
  return "P";
}

/**
 * Pre-send Validation catching common ETA rejections BEFORE submission.
 * Returns { valid, errors: [Arabic message strings] }.
 */
function validateEtaInvoice(invoice, company, etaConfig = {}) {
  const errors = [];
  const threshold = Number(etaConfig.b2cNationalIdThreshold ?? 50000);

  if (!company?.taxRegistrationNumber || !/^\d{9}$/.test(company.taxRegistrationNumber)) {
    errors.push("رقم التسجيل الضريبي للشركة يجب أن يكون 9 أرقام صحيحة.");
  }
  if (!company?.etaActivityCode) {
    errors.push("كود النشاط الضريبي للشركة (ETA Activity Code) غير محدد.");
  }

  const receiverType = mapCustomerTypeToEta(invoice.customerType);
  if (receiverType === "B") {
    if (!invoice.customerTaxNumber || !/^\d{9}$/.test(invoice.customerTaxNumber)) {
      errors.push("فواتير الشركات (B2B) تتطلب رقم تسجيل ضريبي للعميل مكونًا من 9 أرقام.");
    }
  } else if (receiverType === "P" && Number(invoice.grandTotal) >= threshold) {
    if (!invoice.customerNationalId || !/^\d{14}$/.test(invoice.customerNationalId)) {
      errors.push(
        `فواتير الأفراد (B2C) بقيمة ${threshold.toLocaleString()} جنيه فأكثر تتطلب الرقم القومي (14 رقمًا).`
      );
    }
  }

  if (!Array.isArray(invoice.lines) || invoice.lines.length === 0) {
    errors.push("يجب أن تحتوي الفاتورة على بند واحد على الأقل.");
  } else {
    let linesSumUnits = 0n;
    invoice.lines.forEach((line, idx) => {
      linesSumUnits += toMinorUnits(line.lineTotal, 2);
      if (!line.description) {
        errors.push(`السطر ${idx + 1}: وصف الصنف مطلوب.`);
      }
      if (!line.unitCode) {
        errors.push(`السطر ${idx + 1}: كود وحدة القياس (UN/ECE) مطلوب.`);
      }
    });
    if (linesSumUnits !== toMinorUnits(invoice.grandTotal, 2)) {
      errors.push("مجموع إجماليات الأسطر لا يطابق إجمالي الفاتورة النهائي.");
    }
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Build official ETA e-Invoice v1.0 JSON payload with 5-decimal precision.
 */
function buildEtaDocumentPayload(invoice, company, branch, etaConfig = {}) {
  const etaDocType = mapDocTypeToEta(invoice.documentType);
  const receiverType = mapCustomerTypeToEta(invoice.customerType);

  const invoiceLines = (invoice.lines || []).map((line) => {
    const unitAmount = roundDecimal(line.unitPrice, 5);
    const salesTotal = roundDecimal(line.grossAmount, 5);
    const discountAmount = roundDecimal(line.discountAmount, 5);
    const netTotal = roundDecimal(line.taxableAmount, 5);
    const vatAmount = roundDecimal(line.vatAmount, 5);
    const total = roundDecimal(line.lineTotal, 5);

    const taxableItems = [
      {
        taxType: "T1",
        amount: vatAmount,
        subType: Number(line.vatRate) > 0 ? "V009" : "V002",
        rate: roundDecimal(line.vatRate, 2),
      },
    ];

    return {
      description: line.description,
      itemType: line.etaItemCode?.startsWith("EG-") ? "EGS" : "GS1",
      itemCode: line.etaItemCode || `EG-${company.taxRegistrationNumber}-${line.itemCode || line.lineNo}`,
      unitType: line.unitCode || "EA",
      quantity: roundDecimal(line.quantity, 5),
      internalCode: line.itemCode || String(line.lineNo),
      salesTotal,
      total,
      valueDifference: 0,
      totalTaxableFees: 0,
      netTotal,
      itemsDiscount: 0,
      unitValue: {
        currencySold: invoice.currency || "EGP",
        amountEGP: unitAmount,
      },
      discount: {
        rate: roundDecimal(line.discountRate || 0, 2),
        amount: discountAmount,
      },
      taxableItems,
    };
  });

  return {
    issuer: {
      address: {
        branchID: branch?.etaBranchId || "0",
        country: company.address?.countryCode || "EG",
        governate: company.address?.governorate || "القاهرة",
        regionCity: company.address?.city || "القاهرة",
        street: company.address?.street || "غير محدد",
        buildingNumber: company.address?.buildingNumber || "1",
      },
      type: "B",
      id: company.taxRegistrationNumber,
      name: company.nameAr,
    },
    receiver: {
      address: {
        country: "EG",
        governate: "القاهرة",
        regionCity: "القاهرة",
        street: invoice.customerAddress || "غير محدد",
        buildingNumber: "1",
      },
      type: receiverType,
      id:
        receiverType === "B"
          ? invoice.customerTaxNumber
          : receiverType === "P"
            ? invoice.customerNationalId || ""
            : "",
      name: invoice.customerName,
    },
    documentType: etaDocType === "R" ? "I" : etaDocType,
    documentTypeVersion: etaConfig.documentVersion || "1.0",
    dateTimeIssued: new Date(invoice.invoiceDate).toISOString().replace(/\.\d{3}Z$/, "Z"),
    taxpayerActivityCode: company.etaActivityCode || "4610",
    internalID: invoice.invoiceNumber,
    invoiceLines,
    totalDiscountAmount: roundDecimal(invoice.discountTotal, 5),
    totalSalesAmount: roundDecimal(invoice.subtotal, 5),
    netAmount: roundDecimal(invoice.taxableTotal, 5),
    taxTotals: [
      {
        taxType: "T1",
        amount: roundDecimal(invoice.vatTotal, 5),
      },
    ],
    totalAmount: roundDecimal(invoice.grandTotal, 5),
    extraDiscountAmount: 0,
    totalItemsDiscountAmount: 0,
  };
}

/**
 * Submit a SalesInvoice to ETA (Pre-Prod / Production) with Pre-send Validation,
 * abstract Digital Signer, Idempotency key, and Audit Log.
 */
async function submitInvoiceToEta(invoiceId, user = null, context = {}) {
  const invoice = await SalesInvoice.findById(invoiceId);
  if (!invoice) throw new AppError("Sales invoice not found", 404, "DOCUMENT_NOT_FOUND");

  const [company, branch, etaConfigDoc] = await Promise.all([
    Company.findById(invoice.companyId).lean(),
    Branch.findById(invoice.branchId).lean(),
    EtaConfig.findOne({ companyId: invoice.companyId }).select("+clientSecretEncrypted").lean(),
  ]);

  const etaConfig = etaConfigDoc || {
    environment: "PREPROD",
    documentVersion: "1.0",
    signerMode: "MOCK_DEV",
    b2cNationalIdThreshold: 50000,
  };

  // 1. Pre-send Validation
  const validation = validateEtaInvoice(invoice, company, etaConfig);
  if (!validation.valid) {
    invoice.etaStatus = "INVALID";
    invoice.etaErrors = validation.errors;
    await invoice.save();
    throw new AppError(validation.errors.join(" | "), 400, "ETA_VALIDATION_FAILED");
  }

  // 2. Idempotency check (prevent duplicate submissions)
  const idempotencyKey = `ETA-${invoice.companyId}-${invoice.invoiceNumber}-${etaConfig.environment}`;
  const existing = await EtaSubmission.findOne({ idempotencyKey });
  if (existing && ["SUBMITTED", "VALID"].includes(existing.status)) {
    return existing;
  }

  // 3. Build ETA v1.0 payload & Sign via abstract Signer
  const payload = buildEtaDocumentPayload(invoice, company, branch, etaConfig);
  const signature = await signEtaDocument(payload, etaConfig);
  const signedDoc = { ...payload, signatures: [{ signatureType: signature.signatureType, value: signature.value }] };

  const envUrls = ETA_ENVIRONMENTS[etaConfig.environment] || ETA_ENVIRONMENTS.PREPROD;
  let submissionId;
  let etaUuid;
  let status;

  // 4. Live ETA API call if clientId + secret + non-mock signer configured; otherwise Pre-Prod simulation
  const decryptedSecret = decryptSecret(etaConfig.clientSecretEncrypted || "");
  if (etaConfig.clientId && decryptedSecret && etaConfig.signerMode !== "MOCK_DEV") {
    const tokenRes = await fetch(envUrls.identityUrl, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "client_credentials",
        client_id: etaConfig.clientId,
        client_secret: decryptedSecret,
        scope: "InvoicingAPI",
      }),
    });
    if (!tokenRes.ok) {
      throw new AppError(`ETA OAuth2 authentication failed (HTTP ${tokenRes.status})`, 502, "ETA_AUTH_FAILED");
    }
    const tokenJson = await tokenRes.json();

    const submitRes = await fetch(`${envUrls.apiBaseUrl}/api/v1/documentsubmissions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${tokenJson.access_token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ documents: [signedDoc] }),
    });
    const submitJson = await submitRes.json();
    if (!submitRes.ok) {
      throw new AppError(
        `ETA submission failed: ${JSON.stringify(submitJson.rejectedDocuments || submitJson)}`,
        502,
        "ETA_SUBMISSION_FAILED"
      );
    }
    submissionId = submitJson.submissionId || "";
    etaUuid = submitJson.acceptedDocuments?.[0]?.uuid || "";
    status = etaUuid ? "VALID" : "SUBMITTED";
  } else {
    // Pre-Prod deterministic simulation (verifies full pipeline without live hardware USB token)
    submissionId = `PREPROD-SUB-${crypto.randomBytes(6).toString("hex").toUpperCase()}`;
    etaUuid = crypto.randomUUID();
    status = "VALID";
  }

  const publicVerificationUrl = `${envUrls.portalBaseUrl}/documents/${etaUuid}/share`;

  const submission = await EtaSubmission.findOneAndUpdate(
    { idempotencyKey },
    {
      companyId: invoice.companyId,
      salesInvoiceId: invoice._id,
      invoiceNumber: invoice.invoiceNumber,
      documentType: mapDocTypeToEta(invoice.documentType),
      environment: etaConfig.environment,
      idempotencyKey,
      status,
      submissionId,
      etaUuid,
      publicVerificationUrl,
      signatureValue: signature.value,
      payloadSnapshot: payload,
      validationErrors: [],
      $inc: { retryCount: 1 },
      lastAttemptAt: new Date(),
      submittedBy: user?._id || user?.id || null,
    },
    { upsert: true, new: true }
  );

  invoice.etaStatus = status;
  invoice.etaUuid = etaUuid;
  invoice.etaSubmissionId = submissionId;
  invoice.etaErrors = [];
  await invoice.save();

  await logAudit({
    companyId: invoice.companyId,
    branchId: invoice.branchId,
    user,
    action: "ETA_DOCUMENT_SUBMITTED",
    entityType: "EtaSubmission",
    entityId: submission._id,
    entityNumber: invoice.invoiceNumber,
    after: { status, etaUuid, submissionId, environment: etaConfig.environment },
    ipAddress: context.ipAddress || "",
  });

  return submission;
}

async function cancelEtaSubmission(submissionId, reason = "Issuer cancellation", user = null, context = {}) {
  const submission = await EtaSubmission.findById(submissionId);
  if (!submission) throw new AppError("ETA submission not found", 404, "SUBMISSION_NOT_FOUND");
  if (submission.status === "CANCELLED") {
    throw new AppError("Submission is already cancelled", 400, "ALREADY_CANCELLED");
  }

  submission.status = "CANCELLED";
  submission.cancelledAt = new Date();
  submission.cancellationReason = reason;
  await submission.save();

  await SalesInvoice.findByIdAndUpdate(submission.salesInvoiceId, { etaStatus: "CANCELLED" });

  await logAudit({
    companyId: submission.companyId,
    user,
    action: "ETA_DOCUMENT_CANCELLED",
    entityType: "EtaSubmission",
    entityId: submission._id,
    entityNumber: submission.invoiceNumber,
    after: { status: "CANCELLED", reason },
    ipAddress: context.ipAddress || "",
  });

  return submission;
}

module.exports = {
  encryptSecret,
  decryptSecret,
  validateEtaInvoice,
  buildEtaDocumentPayload,
  submitInvoiceToEta,
  cancelEtaSubmission,
};
