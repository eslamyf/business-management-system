const Sale = require("../models/Sale");
const Customer = require("../models/Customer");
const Product = require("../models/Product");
const StockMovement = require("../models/StockMovement");
const Transaction = require("../models/Transaction");
const AppError = require("../errors/AppError");
const { assertObjectId, getTodayDate } = require("../utils/helpers");

async function reconcileSaleTransaction(sale, userId) {
  const saleId = String(sale._id);
  const existing = await Transaction.find({
    referenceId: saleId,
    referenceType: "SALE",
  });

  const previousCash = existing.reduce((sum, tx) => {
    const amt = Number(tx.amount || 0);
    return sum + (tx.type === "IN" ? amt : -amt);
  }, 0);

  const targetCash = sale.status === "Paid" ? Number(sale.amount || 0) : 0;
  const diff = targetCash - previousCash;

  if (Math.abs(diff) <= 0.001) return null;

  const shortId = saleId.slice(-6);
  return Transaction.create({
    referenceId: saleId,
    referenceType: "SALE",
    type: diff > 0 ? "IN" : "OUT",
    category: "SALE_PAYMENT",
    amount: Math.abs(diff),
    description:
      diff > 0
        ? `Payment for sale invoice #${shortId}`
        : `Sale invoice adjustment #${shortId}`,
    date: getTodayDate(),
    createdBy: userId,
  });
}

async function getAll(req, res, next) {
  try {
    const sales = await Sale.find().sort({ createdAt: -1 });
    return res.json(sales);
  } catch (error) {
    return next(error);
  }
}

async function create(req, res, next) {
  try {
    const { customerId, productId, quantity: rawQty, status = "Paid", attachments = [] } = req.body || {};
    assertObjectId(customerId, "customer ID");
    assertObjectId(productId, "product ID");

    const quantity = Number(rawQty);
    if (!Number.isInteger(quantity) || quantity < 1) {
      throw new AppError("Quantity must be a whole number greater than zero", 400, "VALIDATION_ERROR");
    }

    const [customer, product] = await Promise.all([
      Customer.findById(customerId),
      Product.findById(productId),
    ]);

    if (!customer) throw new AppError("Customer not found", 404, "CUSTOMER_NOT_FOUND");
    if (!product) throw new AppError("Product not found", 404, "PRODUCT_NOT_FOUND");

    const unitPrice = Number(product.price || 0);
    const totalAmount = unitPrice * quantity;
    if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
      throw new AppError("Invoice total must be greater than zero", 400, "VALIDATION_ERROR");
    }

    if (quantity > product.stock) {
      throw new AppError(
        `Requested quantity exceeds available stock (${product.stock})`,
        400,
        "INSUFFICIENT_STOCK"
      );
    }

    const stockBefore = product.stock;
    const stockAfter = stockBefore - quantity;
    product.stock = stockAfter;
    customer.orders = (customer.orders || 0) + 1;

    const today = getTodayDate();
    const sale = await Sale.create({
      customerId: customer._id,
      customer: customer.name,
      productId: product._id,
      productName: product.name,
      description: `${product.name} × ${quantity}`,
      quantity,
      unitPrice,
      amount: totalAmount,
      status: status === "Pending" ? "Pending" : "Paid",
      date: today,
      attachments: Array.isArray(attachments) ? attachments.slice(0, 5) : [],
      createdBy: req.user?._id,
    });

    await Promise.all([
      product.save(),
      customer.save(),
      StockMovement.create({
        productId: product._id,
        productName: product.name,
        type: "OUT",
        quantity,
        stockBefore,
        stockAfter,
        referenceId: String(sale._id),
        referenceType: "SALE",
        date: today,
        description: `Sale invoice #${String(sale._id).slice(-6)}`,
        createdBy: req.user?._id,
      }),
      reconcileSaleTransaction(sale, req.user?._id),
    ]);

    return res.status(201).json({
      message: "Sale invoice created successfully",
      sale,
    });
  } catch (error) {
    return next(error);
  }
}

async function update(req, res, next) {
  try {
    assertObjectId(req.params.id, "sale ID");
    const sale = await Sale.findById(req.params.id);
    if (!sale) throw new AppError("Sale invoice not found", 404, "SALE_NOT_FOUND");

    const { customerId, productId, quantity: rawQty, status = sale.status, attachments } = req.body || {};
    assertObjectId(customerId, "customer ID");
    assertObjectId(productId, "product ID");

    const quantity = Number(rawQty);
    if (!Number.isInteger(quantity) || quantity < 1) {
      throw new AppError("Quantity must be a whole number greater than zero", 400, "VALIDATION_ERROR");
    }

    const [customer, newProduct, oldProduct] = await Promise.all([
      Customer.findById(customerId),
      Product.findById(productId),
      Product.findById(sale.productId),
    ]);

    if (!customer) throw new AppError("Customer not found", 404, "CUSTOMER_NOT_FOUND");
    if (!newProduct) throw new AppError("Product not found", 404, "PRODUCT_NOT_FOUND");
    if (!oldProduct) throw new AppError("Original product not found", 404, "PRODUCT_NOT_FOUND");

    const sameProduct = String(oldProduct._id) === String(newProduct._id);
    const oldQuantity = sale.quantity;
    const oldStockBefore = oldProduct.stock;
    const oldStockAfter = oldStockBefore + oldQuantity;

    const newStockBefore = sameProduct ? oldStockAfter : newProduct.stock;
    if (quantity > newStockBefore) {
      throw new AppError(
        `Requested quantity exceeds available stock (${newStockBefore})`,
        400,
        "INSUFFICIENT_STOCK"
      );
    }

    const newStockAfter = newStockBefore - quantity;
    const unitPrice = Number(newProduct.price || 0);
    const totalAmount = unitPrice * quantity;
    if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
      throw new AppError("Invoice total must be greater than zero", 400, "VALIDATION_ERROR");
    }

    if (sameProduct) {
      oldProduct.stock = newStockAfter;
      await oldProduct.save();
    } else {
      oldProduct.stock = oldStockAfter;
      newProduct.stock = newStockAfter;
      await Promise.all([oldProduct.save(), newProduct.save()]);
    }

    sale.customerId = customer._id;
    sale.customer = customer.name;
    sale.productId = newProduct._id;
    sale.productName = newProduct.name;
    sale.description = `${newProduct.name} × ${quantity}`;
    sale.quantity = quantity;
    sale.unitPrice = unitPrice;
    sale.amount = totalAmount;
    sale.status = status === "Pending" ? "Pending" : "Paid";
    if (Array.isArray(attachments)) sale.attachments = attachments.slice(0, 5);
    await sale.save();

    const today = getTodayDate();
    const shortId = String(sale._id).slice(-6);

    await Promise.all([
      StockMovement.insertMany([
        {
          productId: oldProduct._id,
          productName: oldProduct.name,
          type: "IN",
          quantity: oldQuantity,
          stockBefore: oldStockBefore,
          stockAfter: oldStockAfter,
          referenceId: String(sale._id),
          referenceType: "SALE",
          date: today,
          description: `Restore old quantity before editing sale #${shortId}`,
          createdBy: req.user?._id,
        },
        {
          productId: newProduct._id,
          productName: newProduct.name,
          type: "OUT",
          quantity,
          stockBefore: newStockBefore,
          stockAfter: newStockAfter,
          referenceId: String(sale._id),
          referenceType: "SALE",
          date: today,
          description: `New quantity after editing sale #${shortId}`,
          createdBy: req.user?._id,
        },
      ]),
      reconcileSaleTransaction(sale, req.user?._id),
    ]);

    return res.json({
      message: "Sale invoice updated successfully",
      sale,
    });
  } catch (error) {
    return next(error);
  }
}

async function remove(req, res, next) {
  try {
    assertObjectId(req.params.id, "sale ID");
    const sale = await Sale.findById(req.params.id);
    if (!sale) throw new AppError("Sale invoice not found", 404, "SALE_NOT_FOUND");

    const product = await Product.findById(sale.productId);
    if (product) {
      const stockBefore = product.stock;
      const stockAfter = stockBefore + sale.quantity;
      product.stock = stockAfter;
      await product.save();

      await StockMovement.create({
        productId: product._id,
        productName: product.name,
        type: "IN",
        quantity: sale.quantity,
        stockBefore,
        stockAfter,
        referenceId: String(sale._id),
        referenceType: "SALE",
        date: getTodayDate(),
        description: `Reversal of deleted sale invoice #${String(sale._id).slice(-6)}`,
        createdBy: req.user?._id,
      });
    }

    await Sale.findByIdAndDelete(sale._id);
    return res.json({ message: "Sale invoice deleted successfully" });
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
