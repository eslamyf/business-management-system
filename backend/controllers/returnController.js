const ReturnModel = require("../models/Return");
const Sale = require("../models/Sale");
const Product = require("../models/Product");
const StockMovement = require("../models/StockMovement");
const AppError = require("../errors/AppError");
const { assertObjectId, getTodayDate } = require("../utils/helpers");

async function getAll(req, res, next) {
  try {
    const returns = await ReturnModel.find().sort({ createdAt: -1 });
    return res.json(returns);
  } catch (error) {
    return next(error);
  }
}

async function create(req, res, next) {
  try {
    const { saleId, quantity: rawQty, reason = "" } = req.body || {};
    assertObjectId(saleId, "sale ID");

    const quantity = Number(rawQty);
    const sale = await Sale.findById(saleId);
    if (!sale) throw new AppError("Sales invoice not found", 404, "SALE_NOT_FOUND");

    const previousReturns = await ReturnModel.find({ saleId: sale._id });
    const returnedSoFar = previousReturns.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
    const remaining = Math.max(0, sale.quantity - returnedSoFar);

    if (!Number.isInteger(quantity) || quantity < 1 || quantity > remaining) {
      throw new AppError(
        `Only ${remaining} units can be returned for this invoice`,
        400,
        "INVALID_RETURN_QUANTITY"
      );
    }

    const product = await Product.findById(sale.productId);
    if (!product) throw new AppError("Product not found", 404, "PRODUCT_NOT_FOUND");

    const today = getTodayDate();
    const stockBefore = product.stock;
    const stockAfter = stockBefore + quantity;
    const amount = quantity * Number(sale.unitPrice || 0);

    product.stock = stockAfter;

    const record = await ReturnModel.create({
      saleId: sale._id,
      productId: product._id,
      productName: sale.productName,
      customer: sale.customer,
      quantity,
      unitPrice: Number(sale.unitPrice || 0),
      amount,
      reason: String(reason || "").trim(),
      date: today,
      createdBy: req.user?._id,
    });

    await Promise.all([
      product.save(),
      StockMovement.create({
        productId: product._id,
        productName: sale.productName,
        type: "IN",
        quantity,
        stockBefore,
        stockAfter,
        referenceId: String(record._id),
        referenceType: "SALE_RETURN",
        date: today,
        description: `Sales return for invoice #${String(sale._id).slice(-6)}`,
        createdBy: req.user?._id,
      }),
    ]);

    return res.status(201).json({
      message: "Return recorded successfully",
      returnRecord: record,
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  getAll,
  create,
};
