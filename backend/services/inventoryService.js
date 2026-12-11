const Warehouse = require("../models/Warehouse");
const StockBalance = require("../models/StockBalance");
const StockTransfer = require("../models/StockTransfer");
const Product = require("../models/Product");
const StockMovement = require("../models/StockMovement");
const DocumentSequence = require("../models/DocumentSequence");
const AppError = require("../errors/AppError");
const { logAudit } = require("./auditService");
const {
  mulDecimals,
  addDecimals,
  divDecimals,
  roundDecimalString,
} = require("../utils/decimal");

async function ensureDefaultWarehouse(companyId, branchId) {
  let wh = await Warehouse.findOne({ companyId, isDefault: true });
  if (!wh) {
    wh = await Warehouse.findOneAndUpdate(
      { companyId, code: "WH-MAIN" },
      {
        $setOnInsert: {
          companyId,
          branchId,
          code: "WH-MAIN",
          nameAr: "المخزن الرئيسي",
          nameEn: "Main Warehouse",
          location: "القاهرة",
          isDefault: true,
        },
      },
      { upsert: true, new: true }
    );
  }
  return wh;
}

async function syncProductTotalStock(companyId, productId) {
  const balances = await StockBalance.find({ companyId, productId }).lean();
  let totalQty = 0;
  let totalVal = "0.00";
  for (const b of balances) {
    totalQty += Number(b.quantityOnHand || 0);
    totalVal = addDecimals([totalVal, b.totalValue || 0], 2);
  }
  const avgCost = totalQty > 0 ? Number(divDecimals(totalVal, totalQty, 2)) : 0;
  await Product.findByIdAndUpdate(productId, {
    stock: Math.max(0, totalQty),
    averageCost: avgCost,
  });
}

/**
 * Receive stock into a warehouse and recalculate Weighted Average Cost precisely.
 */
async function receiveStock({
  companyId,
  warehouseId,
  productId,
  quantity,
  unitCost,
  batchNumber = "",
  expiryDate = null,
  reason = "Stock Receipt",
  user = null,
}) {
  const qty = Number(quantity);
  if (!Number.isFinite(qty) || qty <= 0) {
    throw new AppError("Quantity must be greater than zero", 400, "INVALID_QUANTITY");
  }

  const product = await Product.findById(productId);
  if (!product) throw new AppError("Product not found", 404, "PRODUCT_NOT_FOUND");

  const costStr = roundDecimalString(unitCost ?? product.purchasePrice ?? 0, 2);

  let balance = await StockBalance.findOne({ companyId, warehouseId, productId });
  if (!balance) {
    const totalValue = mulDecimals(qty, costStr, 2);
    balance = await StockBalance.create({
      companyId,
      warehouseId,
      productId,
      quantityOnHand: qty,
      averageCost: costStr,
      totalValue,
      batches: batchNumber
        ? [{ batchNumber, expiryDate: expiryDate ? new Date(expiryDate) : null, quantity: qty, unitCost: costStr }]
        : [],
    });
  } else {
    const oldQty = Number(balance.quantityOnHand || 0);
    const oldValue = balance.totalValue ?? mulDecimals(oldQty, balance.averageCost || 0, 2);
    const inValue = mulDecimals(qty, costStr, 2);
    const newQty = oldQty + qty;
    const newValue = addDecimals([oldValue, inValue], 2);
    const newAvgCost = newQty > 0 ? divDecimals(newValue, newQty, 2) : costStr;

    balance.quantityOnHand = newQty;
    balance.averageCost = newAvgCost;
    balance.totalValue = newValue;
    if (batchNumber) {
      balance.batches.push({
        batchNumber,
        expiryDate: expiryDate ? new Date(expiryDate) : null,
        quantity: qty,
        unitCost: costStr,
      });
    }
    await balance.save();
  }

  const prevQty = Number(product.stock || 0);
  await StockMovement.create({
    productId: product._id,
    productName: product.name,
    type: "IN",
    quantity: qty,
    stockBefore: Math.max(0, prevQty),
    stockAfter: Math.max(0, prevQty + qty),
    referenceType: "ADJUSTMENT",
    description: reason,
    date: new Date().toISOString().slice(0, 10),
    createdBy: user?._id || user?.id || null,
  });

  await syncProductTotalStock(companyId, productId);
  return balance;
}

/**
 * Issue stock from a warehouse and return exact COGS (unitCost & cogsAmount).
 * Enforces no-negative-stock rule unless allowNegativeStock is explicitly true.
 */
async function issueStock({
  companyId,
  warehouseId,
  productId,
  quantity,
  allowNegativeStock = false,
  reason = "Stock Issue",
  user = null,
}) {
  const qty = Number(quantity);
  if (!Number.isFinite(qty) || qty <= 0) {
    throw new AppError("Quantity must be greater than zero", 400, "INVALID_QUANTITY");
  }

  const product = await Product.findById(productId);
  if (!product) throw new AppError("Product not found", 404, "PRODUCT_NOT_FOUND");

  let balance = await StockBalance.findOne({ companyId, warehouseId, productId });
  if (!balance) {
    // Fallback: initialize from legacy Product.stock if balance hasn't been seeded yet
    const legacyStock = Number(product.stock || 0);
    const legacyCost = roundDecimalString(product.averageCost || product.purchasePrice || 0, 2);
    balance = await StockBalance.create({
      companyId,
      warehouseId,
      productId,
      quantityOnHand: legacyStock,
      averageCost: legacyCost,
      totalValue: mulDecimals(legacyStock, legacyCost, 2),
    });
  }

  const currentQty = Number(balance.quantityOnHand || 0);
  if (!allowNegativeStock && currentQty < qty) {
    throw new AppError(
      `Insufficient stock for ${product.name}: available ${currentQty}, requested ${qty}`,
      400,
      "INSUFFICIENT_STOCK"
    );
  }

  const unitCostStr = roundDecimalString(balance.averageCost || product.purchasePrice || 0, 2);
  const cogsAmountStr = mulDecimals(qty, unitCostStr, 2);
  const newQty = currentQty - qty;
  const newValue = newQty > 0 ? mulDecimals(newQty, unitCostStr, 2) : "0.00";

  balance.quantityOnHand = newQty;
  balance.totalValue = newValue;
  await balance.save();

  await StockMovement.create({
    productId: product._id,
    productName: product.name,
    type: "OUT",
    quantity: qty,
    stockBefore: Math.max(0, currentQty),
    stockAfter: Math.max(0, newQty),
    referenceType: "SALE",
    description: reason,
    date: new Date().toISOString().slice(0, 10),
    createdBy: user?._id || user?.id || null,
  });

  await syncProductTotalStock(companyId, productId);

  return {
    balance,
    unitCost: unitCostStr,
    cogsAmount: cogsAmountStr,
  };
}

/**
 * Initiate inter-warehouse stock transfer (deducts from source warehouse -> IN_TRANSIT).
 */
async function createStockTransfer(
  { companyId, fromWarehouseId, toWarehouseId, items, notes = "" },
  user = null,
  context = {}
) {
  if (String(fromWarehouseId) === String(toWarehouseId)) {
    throw new AppError("Source and destination warehouses must differ", 400, "SAME_WAREHOUSE");
  }
  if (!Array.isArray(items) || items.length === 0) {
    throw new AppError("Transfer must contain at least one item", 400, "INVALID_ITEMS");
  }

  const transferItems = [];
  for (const item of items) {
    const product = await Product.findById(item.productId).lean();
    if (!product) throw new AppError("Product not found", 404, "PRODUCT_NOT_FOUND");
    const issued = await issueStock({
      companyId,
      warehouseId: fromWarehouseId,
      productId: item.productId,
      quantity: item.quantity,
      allowNegativeStock: false,
      reason: `تحويل مخزني صادر`,
      user,
    });
    transferItems.push({
      productId: product._id,
      productName: product.name,
      quantity: Number(item.quantity),
      unitCost: issued.unitCost,
    });
  }

  const transferNumber = await DocumentSequence.nextNumber({
    companyId,
    branchCode: "WH",
    docType: "TRF",
    fiscalYear: new Date().getUTCFullYear(),
    prefix: "TRF",
  });

  const transfer = await StockTransfer.create({
    companyId,
    transferNumber,
    fromWarehouseId,
    toWarehouseId,
    items: transferItems,
    status: "IN_TRANSIT",
    notes,
    createdBy: user?._id || user?.id || null,
  });

  await logAudit({
    companyId,
    user,
    action: "STOCK_TRANSFER_CREATED",
    entityType: "StockTransfer",
    entityId: transfer._id,
    entityNumber: transfer.transferNumber,
    after: transfer.toJSON(),
    ipAddress: context.ipAddress || "",
  });

  return transfer;
}

/**
 * Confirm receipt of an IN_TRANSIT stock transfer into destination warehouse.
 */
async function receiveStockTransfer(transferId, user = null, context = {}) {
  const transfer = await StockTransfer.findById(transferId);
  if (!transfer) throw new AppError("Stock transfer not found", 404, "TRANSFER_NOT_FOUND");
  if (transfer.status !== "IN_TRANSIT") {
    throw new AppError("Transfer is already received", 400, "TRANSFER_ALREADY_RECEIVED");
  }

  for (const item of transfer.items) {
    await receiveStock({
      companyId: transfer.companyId,
      warehouseId: transfer.toWarehouseId,
      productId: item.productId,
      quantity: item.quantity,
      unitCost: item.unitCost,
      reason: `استلام تحويل مخزني ${transfer.transferNumber}`,
      user,
    });
  }

  transfer.status = "RECEIVED";
  transfer.receivedAt = new Date();
  await transfer.save();

  await logAudit({
    companyId: transfer.companyId,
    user,
    action: "STOCK_TRANSFER_RECEIVED",
    entityType: "StockTransfer",
    entityId: transfer._id,
    entityNumber: transfer.transferNumber,
    after: { status: transfer.status },
    ipAddress: context.ipAddress || "",
  });

  return transfer;
}

module.exports = {
  ensureDefaultWarehouse,
  receiveStock,
  issueStock,
  createStockTransfer,
  receiveStockTransfer,
};
