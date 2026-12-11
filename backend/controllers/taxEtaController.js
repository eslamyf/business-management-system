const TaxConfig = require("../models/TaxConfig");
const EtaConfig = require("../models/EtaConfig");
const EtaSubmission = require("../models/EtaSubmission");
const SalesInvoice = require("../models/SalesInvoice");
const Company = require("../models/Company");
const AppError = require("../errors/AppError");
const { resolveCompanyId } = require("./orgController");
const taxEngineService = require("../services/taxEngineService");
const etaService = require("../services/etaService");
const { ETA_ENVIRONMENTS, ETA_UNIT_CODES } = require("../seed/etaReferenceCodes");

async function listTaxConfigs(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const configs = await taxEngineService.ensureDefaultTaxConfigs(companyId);
    res.json(configs);
  } catch (error) {
    next(error);
  }
}

async function upsertTaxConfig(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const code = String(req.body.code || "").trim().toUpperCase();
    if (!code) throw new AppError("Tax code is required", 400, "INVALID_TAX_CODE");

    const updated = await TaxConfig.findOneAndUpdate(
      { companyId, code },
      { ...req.body, companyId, code },
      { upsert: true, new: true, runValidators: true }
    );
    res.json(updated);
  } catch (error) {
    next(error);
  }
}

async function getVatReturn(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const report = await taxEngineService.getVatReturnReport({
      companyId,
      fromDate: req.query.fromDate || null,
      toDate: req.query.toDate || null,
    });
    res.json(report);
  } catch (error) {
    next(error);
  }
}

async function getEtaConfig(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    let config = await EtaConfig.findOne({ companyId });
    if (!config) {
      config = await EtaConfig.create({ companyId, environment: "PREPROD", signerMode: "MOCK_DEV" });
    }
    res.json(config);
  } catch (error) {
    next(error);
  }
}

async function updateEtaConfig(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const update = {
      environment: req.body.environment || "PREPROD",
      clientId: req.body.clientId ?? "",
      documentVersion: req.body.documentVersion || "1.0",
      signerMode: req.body.signerMode || "MOCK_DEV",
      signerAgentUrl: req.body.signerAgentUrl || "http://127.0.0.1:7777/sign",
      b2cNationalIdThreshold: Number(req.body.b2cNationalIdThreshold ?? 50000),
      posSerial: req.body.posSerial || "",
      isEnabled: req.body.isEnabled !== undefined ? Boolean(req.body.isEnabled) : true,
      updatedBy: req.user._id,
    };
    if (req.body.clientSecret) {
      update.clientSecretEncrypted = etaService.encryptSecret(req.body.clientSecret);
    }

    const config = await EtaConfig.findOneAndUpdate(
      { companyId },
      { ...update, companyId },
      { upsert: true, new: true }
    );
    res.json(config);
  } catch (error) {
    next(error);
  }
}

async function validateInvoiceForEta(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const [invoice, company, etaConfig] = await Promise.all([
      SalesInvoice.findOne({ _id: req.params.invoiceId, companyId }).lean(),
      Company.findById(companyId).lean(),
      EtaConfig.findOne({ companyId }).lean(),
    ]);
    if (!invoice) throw new AppError("Invoice not found", 404, "DOCUMENT_NOT_FOUND");
    const result = etaService.validateEtaInvoice(invoice, company, etaConfig || {});
    res.json(result);
  } catch (error) {
    next(error);
  }
}

async function submitInvoiceHandler(req, res, next) {
  try {
    const submission = await etaService.submitInvoiceToEta(req.params.invoiceId, req.user, {
      ipAddress: req.ip,
    });
    res.status(201).json(submission);
  } catch (error) {
    next(error);
  }
}

async function listSubmissions(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const items = await EtaSubmission.find({ companyId }).sort({ createdAt: -1 }).limit(100);
    res.json(items);
  } catch (error) {
    next(error);
  }
}

async function cancelSubmissionHandler(req, res, next) {
  try {
    const result = await etaService.cancelEtaSubmission(
      req.params.id,
      req.body?.reason || "Issuer cancellation",
      req.user,
      { ipAddress: req.ip }
    );
    res.json(result);
  } catch (error) {
    next(error);
  }
}

function getReferenceCodes(req, res) {
  res.json({
    environments: ETA_ENVIRONMENTS,
    unitCodes: ETA_UNIT_CODES,
  });
}

module.exports = {
  listTaxConfigs,
  upsertTaxConfig,
  getVatReturn,
  getEtaConfig,
  updateEtaConfig,
  validateInvoiceForEta,
  submitInvoiceHandler,
  listSubmissions,
  cancelSubmissionHandler,
  getReferenceCodes,
};
