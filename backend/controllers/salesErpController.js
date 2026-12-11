const Branch = require("../models/Branch");
const Warehouse = require("../models/Warehouse");
const StockBalance = require("../models/StockBalance");
const StockTransfer = require("../models/StockTransfer");
const SalesInvoice = require("../models/SalesInvoice");
const AppError = require("../errors/AppError");
const { resolveCompanyId } = require("./orgController");
const { ensureErpFoundation } = require("../seed/erpSeed");
const inventoryService = require("../services/inventoryService");
const salesErpService = require("../services/salesErpService");

async function resolveBranchId(req, companyId) {
  const requested = req.query.branchId || req.body?.branchId || req.headers["x-branch-id"];
  if (requested) return requested;
  const main = await Branch.findOne({ companyId, isMain: true }).lean();
  if (main) return main._id;
  const foundation = await ensureErpFoundation(req.user?._id);
  return foundation.mainBranch._id;
}

// ==================== WAREHOUSES & STOCK ====================

async function listWarehouses(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const branchId = await resolveBranchId(req, companyId);
    await inventoryService.ensureDefaultWarehouse(companyId, branchId);
    const warehouses = await Warehouse.find({ companyId }).sort({ isDefault: -1, code: 1 });
    res.json(warehouses);
  } catch (error) {
    next(error);
  }
}

async function createWarehouse(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const branchId = await resolveBranchId(req, companyId);
    const wh = await Warehouse.create({ ...req.body, companyId, branchId });
    res.status(201).json(wh);
  } catch (error) {
    next(error);
  }
}

async function listStockBalances(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const filter = { companyId };
    if (req.query.warehouseId) filter.warehouseId = req.query.warehouseId;
    const balances = await StockBalance.find(filter)
      .populate("warehouseId", "code nameAr")
      .populate("productId", "name sku barcode unitNameAr price minStock")
      .sort({ updatedAt: -1 });
    res.json(balances);
  } catch (error) {
    next(error);
  }
}

async function receiveStockHandler(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const branchId = await resolveBranchId(req, companyId);
    let warehouseId = req.body.warehouseId;
    if (!warehouseId) {
      const def = await inventoryService.ensureDefaultWarehouse(companyId, branchId);
      warehouseId = def._id;
    }
    const balance = await inventoryService.receiveStock({
      ...req.body,
      companyId,
      warehouseId,
      user: req.user,
    });
    res.status(201).json(balance);
  } catch (error) {
    next(error);
  }
}

async function listTransfers(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const transfers = await StockTransfer.find({ companyId })
      .populate("fromWarehouseId", "code nameAr")
      .populate("toWarehouseId", "code nameAr")
      .sort({ createdAt: -1 });
    res.json(transfers);
  } catch (error) {
    next(error);
  }
}

async function createTransferHandler(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const transfer = await inventoryService.createStockTransfer(
      { ...req.body, companyId },
      req.user,
      { ipAddress: req.ip }
    );
    res.status(201).json(transfer);
  } catch (error) {
    next(error);
  }
}

async function receiveTransferHandler(req, res, next) {
  try {
    const transfer = await inventoryService.receiveStockTransfer(req.params.id, req.user, {
      ipAddress: req.ip,
    });
    res.json(transfer);
  } catch (error) {
    next(error);
  }
}

// ==================== SALES DOCUMENTS ====================

async function listSalesDocuments(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(300, Math.max(1, Number.parseInt(req.query.limit, 10) || 25));

    const filter = { companyId };
    if (req.query.documentType) filter.documentType = String(req.query.documentType).toUpperCase();
    if (req.query.paymentType) filter.paymentType = String(req.query.paymentType).toUpperCase();
    if (req.query.etaStatus) filter.etaStatus = String(req.query.etaStatus).toUpperCase();
    if (req.query.source) filter.source = String(req.query.source).toUpperCase();
    if (req.query.search) {
      const rx = new RegExp(String(req.query.search).trim(), "i");
      filter.$or = [
        { invoiceNumber: rx },
        { customerName: rx },
        { ecommerceOrderRef: rx },
        { customerTaxNumber: rx },
      ];
    }

    const [items, total] = await Promise.all([
      SalesInvoice.find(filter)
        .populate("warehouseId", "code nameAr")
        .sort({ invoiceDate: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      SalesInvoice.countDocuments(filter),
    ]);

    res.json({
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    next(error);
  }
}

async function getSalesDocumentById(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const doc = await SalesInvoice.findOne({ _id: req.params.id, companyId }).populate(
      "warehouseId",
      "code nameAr"
    );
    if (!doc) throw new AppError("Sales document not found", 404, "DOCUMENT_NOT_FOUND");
    res.json(doc);
  } catch (error) {
    next(error);
  }
}

async function createSalesDocumentHandler(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const branchId = await resolveBranchId(req, companyId);
    const doc = await salesErpService.createSalesDocument(
      { ...req.body, companyId, branchId },
      req.user,
      { ipAddress: req.ip }
    );
    res.status(201).json(doc);
  } catch (error) {
    next(error);
  }
}

async function convertSalesDocumentHandler(req, res, next) {
  try {
    const doc = await salesErpService.convertSalesDocument(
      req.params.id,
      req.body?.targetType || "TAX_INVOICE",
      req.body || {},
      req.user,
      { ipAddress: req.ip }
    );
    res.status(201).json(doc);
  } catch (error) {
    next(error);
  }
}

module.exports = {
  listWarehouses,
  createWarehouse,
  listStockBalances,
  receiveStockHandler,
  listTransfers,
  createTransferHandler,
  receiveTransferHandler,
  listSalesDocuments,
  getSalesDocumentById,
  createSalesDocumentHandler,
  convertSalesDocumentHandler,
};
