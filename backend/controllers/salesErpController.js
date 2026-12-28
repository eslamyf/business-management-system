const Branch = require("../models/Branch");
const Warehouse = require("../models/Warehouse");
const StockBalance = require("../models/StockBalance");
const StockTransfer = require("../models/StockTransfer");
const SalesInvoice = require("../models/SalesInvoice");
const PosShift = require("../models/PosShift");
const Representative = require("../models/Representative");
const AppError = require("../errors/AppError");
const { resolveCompanyId } = require("./orgController");
const { ensureErpFoundation } = require("../seed/erpSeed");
const { serializeDecimals } = require("../utils/serverTiming");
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

async function listPosShifts(req, res, next) {
    try {
      const companyId = await resolveCompanyId(req);
      const filter = { companyId };
      if (req.query.status) filter.status = String(req.query.status).toUpperCase();
      if (req.query.fromDate) filter.shiftDate = { ...(filter.shiftDate || {}), $gte: req.query.fromDate };
      if (req.query.toDate) filter.shiftDate = { ...(filter.shiftDate || {}), $lte: req.query.toDate };
      const items = await PosShift.find(filter).populate("cashierId", "name email").sort({ shiftDate: -1, createdAt: -1 });
      res.json(items);
    } catch (error) {
      next(error);
    }
  }

  async function openPosShift(req, res, next) {
    try {
      const companyId = await resolveCompanyId(req);
      const branchId = await resolveBranchId(req, companyId);
      if (!["cashier", "admin", "manager"].includes(req.user.role)) {
        throw new AppError(
          "يوزر الكاشير فقط هو المخول بفتح الورديات (POS Shifts).",
          403,
          "CASHIER_REQUIRED"
        );
      }

      let resolvedRepId = req.user.representativeId || req.body.representativeId || null;
      if (!resolvedRepId) {
        const linkedRep = await Representative.findOne({
          companyId,
          linkedCashierIds: req.user._id,
          isActive: { $ne: false },
        })
          .select("_id")
          .lean();
        if (linkedRep) resolvedRepId = linkedRep._id;
      }
      if (!resolvedRepId && ["admin", "manager"].includes(req.user.role)) {
        const fallbackRep = await Representative.findOne({
          companyId,
          isActive: { $ne: false },
        })
          .select("_id")
          .lean();
        if (fallbackRep) resolvedRepId = fallbackRep._id;
      }
      if (!resolvedRepId) {
        throw new AppError(
          "يجب إضافة مندوب وربطه بحساب الكاشير أولاً من شاشة المناديب قبل فتح وردية.",
          400,
          "REPRESENTATIVE_REQUIRED"
        );
      }

      const openShift = await PosShift.findOne({
        companyId,
        branchId,
        cashierId: req.user._id,
        status: "OPEN",
      });
      if (openShift) throw new AppError("لديك وردية مفتوحة بالفعل، أغلقها أولاً قبل فتح وردية جديدة.", 409, "SHIFT_ALREADY_OPEN");

      const shift = await PosShift.create({
        companyId,
        branchId,
        name: req.body.name,
        shiftDate: req.body.shiftDate || new Date().toISOString().slice(0, 10),
        startTime: typeof req.body.startTime === "string" ? req.body.startTime.trim() : "",
        endTime: typeof req.body.endTime === "string" ? req.body.endTime.trim() : "",
        cashierId: req.user._id,
        cashierName: req.user.name,
        representativeId: resolvedRepId,
        openingCash: Number(req.body.openingCash || 0),
        status: "OPEN",
      });
      res.status(201).json(shift);
    } catch (error) {
      next(error);
    }
  }

  async function closePosShift(req, res, next) {
    try {
      const shift = await PosShift.findById(req.params.id);
      if (!shift) throw new AppError("Shift not found", 404, "SHIFT_NOT_FOUND");
      if (String(shift.cashierId) !== String(req.user._id)) {
        throw new AppError("Only the cashier who opened this shift can close it", 403, "FORBIDDEN");
      }
      if (shift.status === "CLOSED") throw new AppError("Shift is already closed", 409, "SHIFT_CLOSED");
      shift.status = "CLOSED";
      shift.closingCash = Number(req.body.closingCash || 0);
      shift.closedAt = new Date();
      await shift.save();
      res.json(shift);
    } catch (error) {
      next(error);
    }
  }

  async function adjustStockHandler(req, res, next) {
    try {
      const companyId = await resolveCompanyId(req);
      const branchId = await resolveBranchId(req, companyId);
      let warehouseId = req.body.warehouseId;
      if (!warehouseId) {
        const def = await inventoryService.ensureDefaultWarehouse(companyId, branchId);
        warehouseId = def._id;
      }

      const mode = req.body.mode === "OUT" ? "OUT" : "IN";
      const quantity = Number(req.body.quantity);
      if (!Number.isFinite(quantity) || quantity <= 0) {
        throw new AppError("Quantity must be greater than zero", 400, "INVALID_QUANTITY");
      }

      const result =
        mode === "OUT"
          ? await inventoryService.issueStock({
              companyId,
              warehouseId,
              productId: req.body.productId,
              quantity,
              reason: req.body.reason || "Stock adjustment",
              user: req.user,
            })
          : await inventoryService.receiveStock({
              companyId,
              warehouseId,
              productId: req.body.productId,
              quantity,
              unitCost: Number(req.body.unitCost || 0),
              reason: req.body.reason || "Stock adjustment",
              user: req.user,
            });

      res.status(201).json({ mode, result });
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

    const runDb = (fn) =>
      req.serverTiming ? req.serverTiming.measure("db", fn, "MongoDB Invoices") : fn();

    const [rawItems, total] = await runDb(() =>
      Promise.all([
        SalesInvoice.find(filter)
          .select(
            "invoiceNumber documentType paymentType invoiceDate customerName customerTaxNumber warehouseId cashierName shiftId subTotal totalDiscount totalVat totalWht grandTotal etaStatus etaUuid source lines createdAt updatedAt"
          )
          .populate("warehouseId", "code nameAr")
          .sort({ invoiceDate: -1, createdAt: -1 })
          .skip((page - 1) * limit)
          .limit(limit)
          .lean(),
        SalesInvoice.countDocuments(filter),
      ])
    );

    const items = rawItems.map(serializeDecimals);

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
  adjustStockHandler,
  listTransfers,
  createTransferHandler,
  receiveTransferHandler,
  listPosShifts,
  openPosShift,
  closePosShift,
  listSalesDocuments,
  getSalesDocumentById,
  createSalesDocumentHandler,
  convertSalesDocumentHandler,
};
