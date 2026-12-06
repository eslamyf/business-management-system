const Purchase = require("../models/Purchase");
const Product = require("../models/Product");
const StockMovement = require("../models/StockMovement");
const AppError = require("../errors/AppError");
const { assertObjectId, getTodayDate } = require("../utils/helpers");

async function getAll(req, res, next) {
  try {
    const purchases = await Purchase.find().sort({ createdAt: -1 });
    return res.json(purchases);
  } catch (error) {
    return next(error);
  }
}

async function create(req, res, next) {
  try {
    const { supplier, productId, quantity: rawQty, unitPrice: rawPrice, status = "Paid" } = req.body || {};
    assertObjectId(productId, "product ID");

    const trimmedSupplier = typeof supplier === "string" ? supplier.trim() : "";
    const quantity = Number(rawQty);
    const unitPrice = Number(rawPrice);
    const amount = quantity * unitPrice;

    if (
      !trimmedSupplier ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      !Number.isFinite(unitPrice) ||
      unitPrice <= 0
    ) {
      throw new AppError("Please enter valid purchase details", 400, "VALIDATION_ERROR");
    }

    const product = await Product.findById(productId);
    if (!product) throw new AppError("Product not found", 404, "PRODUCT_NOT_FOUND");

    const today = getTodayDate();
    const isPaid = status !== "Pending";

    const purchase = await Purchase.create({
      supplier: trimmedSupplier,
      productId: product._id,
      productName: product.name,
      description: `${product.name} - ${quantity} units`,
      quantity,
      unitPrice,
      amount,
      status: isPaid ? "Paid" : "Pending",
      date: today,
      createdBy: req.user?._id,
    });

    if (isPaid) {
      const stockBefore = product.stock;
      const stockAfter = stockBefore + quantity;
      product.stock = stockAfter;
      product.purchasePrice = unitPrice;
      await product.save();

      await StockMovement.create({
        productId: product._id,
        productName: product.name,
        type: "IN",
        quantity,
        stockBefore,
        stockAfter,
        referenceId: String(purchase._id),
        referenceType: "PURCHASE",
        date: today,
        description: `Purchase invoice #${String(purchase._id).slice(-6)}`,
        createdBy: req.user?._id,
      });
    }

    return res.status(201).json({
      message: "Purchase invoice created successfully",
      purchase,
    });
  } catch (error) {
    return next(error);
  }
}

async function update(req, res, next) {
  try {
    assertObjectId(req.params.id, "purchase ID");
    const purchase = await Purchase.findById(req.params.id);
    if (!purchase) throw new AppError("Purchase invoice not found", 404, "PURCHASE_NOT_FOUND");

    const { supplier, productId, quantity: rawQty, unitPrice: rawPrice, status = purchase.status } = req.body || {};
    assertObjectId(productId, "product ID");

    const trimmedSupplier = typeof supplier === "string" ? supplier.trim() : "";
    const quantity = Number(rawQty);
    const unitPrice = Number(rawPrice);
    const amount = quantity * unitPrice;

    if (
      !trimmedSupplier ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      !Number.isFinite(unitPrice) ||
      unitPrice <= 0
    ) {
      throw new AppError("Please enter valid purchase details", 400, "VALIDATION_ERROR");
    }

    const [newProduct, oldProduct] = await Promise.all([
      Product.findById(productId),
      Product.findById(purchase.productId),
    ]);

    if (!newProduct) throw new AppError("Product not found", 404, "PRODUCT_NOT_FOUND");

    const oldWasPaid = purchase.status === "Paid";
    const newIsPaid = status !== "Pending";
    const oldQuantity = purchase.quantity;
    const sameProduct = oldProduct && String(oldProduct._id) === String(newProduct._id);

    if (oldWasPaid && !oldProduct) {
      throw new AppError("Original product for this invoice not found", 404, "PRODUCT_NOT_FOUND");
    }

    const movements = [];
    const today = getTodayDate();
    const shortId = String(purchase._id).slice(-6);

    if (oldWasPaid && sameProduct) {
      const oldStockBefore = oldProduct.stock;
      const afterReversal = Math.max(0, oldStockBefore - oldQuantity);
      movements.push({
        productId: oldProduct._id,
        productName: oldProduct.name,
        type: "OUT",
        quantity: oldQuantity,
        stockBefore: oldStockBefore,
        stockAfter: afterReversal,
        referenceId: String(purchase._id),
        referenceType: "PURCHASE",
        date: today,
        description: `Reversal of purchase invoice #${shortId}`,
        createdBy: req.user?._id,
      });

      if (newIsPaid) {
        const afterNew = afterReversal + quantity;
        oldProduct.stock = afterNew;
        oldProduct.purchasePrice = unitPrice;
        movements.push({
          productId: oldProduct._id,
          productName: oldProduct.name,
          type: "IN",
          quantity,
          stockBefore: afterReversal,
          stockAfter: afterNew,
          referenceId: String(purchase._id),
          referenceType: "PURCHASE",
          date: today,
          description: `Updated purchase invoice #${shortId}`,
          createdBy: req.user?._id,
        });
      } else {
        oldProduct.stock = afterReversal;
      }

      await oldProduct.save();
    } else {
      if (oldWasPaid && oldProduct) {
        const oldStockBefore = oldProduct.stock;
        const oldStockAfter = Math.max(0, oldStockBefore - oldQuantity);
        oldProduct.stock = oldStockAfter;
        await oldProduct.save();
        movements.push({
          productId: oldProduct._id,
          productName: oldProduct.name,
          type: "OUT",
          quantity: oldQuantity,
          stockBefore: oldStockBefore,
          stockAfter: oldStockAfter,
          referenceId: String(purchase._id),
          referenceType: "PURCHASE",
          date: today,
          description: `Reversal of purchase invoice #${shortId}`,
          createdBy: req.user?._id,
        });
      }

      if (newIsPaid) {
        const newStockBefore = newProduct.stock;
        const newStockAfter = newStockBefore + quantity;
        newProduct.stock = newStockAfter;
        newProduct.purchasePrice = unitPrice;
        await newProduct.save();
        movements.push({
          productId: newProduct._id,
          productName: newProduct.name,
          type: "IN",
          quantity,
          stockBefore: newStockBefore,
          stockAfter: newStockAfter,
          referenceId: String(purchase._id),
          referenceType: "PURCHASE",
          date: today,
          description: `Updated purchase invoice #${shortId}`,
          createdBy: req.user?._id,
        });
      }
    }

    purchase.supplier = trimmedSupplier;
    purchase.productId = newProduct._id;
    purchase.productName = newProduct.name;
    purchase.description = `${newProduct.name} - ${quantity} units`;
    purchase.quantity = quantity;
    purchase.unitPrice = unitPrice;
    purchase.amount = amount;
    purchase.status = newIsPaid ? "Paid" : "Pending";
    await purchase.save();

    if (movements.length > 0) {
      await StockMovement.insertMany(movements);
    }

    return res.json({
      message: "Purchase invoice updated successfully",
      purchase,
    });
  } catch (error) {
    return next(error);
  }
}

async function remove(req, res, next) {
  try {
    assertObjectId(req.params.id, "purchase ID");
    const purchase = await Purchase.findById(req.params.id);
    if (!purchase) throw new AppError("Purchase invoice not found", 404, "PURCHASE_NOT_FOUND");

    if (purchase.status === "Paid") {
      const product = await Product.findById(purchase.productId);
      if (product) {
        const stockBefore = product.stock;
        const stockAfter = Math.max(0, stockBefore - purchase.quantity);
        product.stock = stockAfter;
        await product.save();

        await StockMovement.create({
          productId: product._id,
          productName: product.name,
          type: "OUT",
          quantity: purchase.quantity,
          stockBefore,
          stockAfter,
          referenceId: String(purchase._id),
          referenceType: "PURCHASE",
          date: getTodayDate(),
          description: `Reversal of deleted purchase #${String(purchase._id).slice(-6)}`,
          createdBy: req.user?._id,
        });
      }
    }

    await Purchase.findByIdAndDelete(purchase._id);
    return res.json({ message: "Purchase invoice deleted successfully" });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  getAll,
  create,
  update,
  remove,
};
