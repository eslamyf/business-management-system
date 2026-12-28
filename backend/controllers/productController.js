const Product = require("../models/Product");
const StockMovement = require("../models/StockMovement");
const AppError = require("../errors/AppError");
const { assertObjectId, getTodayDate } = require("../utils/helpers");

async function getAll(req, res, next) {
  try {
    const filter = {};
    if (req.query.category && req.query.category !== "All") {
      filter.category = req.query.category;
    }

    const query = Product.find(filter).sort({ createdAt: -1 });
    if (req.user?.role === "customer" || req.user?.role === "cashier") {
      query.select("-purchasePrice -averageCost");
    }
    const products = await query;
    return res.json(products);
  } catch (error) {
    return next(error);
  }
}

async function getById(req, res, next) {
  try {
    assertObjectId(req.params.id, "product ID");
    const query = Product.findById(req.params.id);
    if (req.user?.role === "customer" || req.user?.role === "cashier") {
      query.select("-purchasePrice -averageCost");
    }
    const product = await query;
    if (!product) {
      throw new AppError("Product not found", 404, "PRODUCT_NOT_FOUND");
    }
    return res.json(product);
  } catch (error) {
    return next(error);
  }
}

async function create(req, res, next) {
  try {
    const { name, category, itemType, price, purchasePrice, stock, minStock, imageUrl } = req.body || {};
    const trimmedName = typeof name === "string" ? name.trim() : "";
    const parsedPrice = Number(price);
    const parsedStock = Number(stock);

    if (
      !trimmedName ||
      !Number.isFinite(parsedPrice) ||
      parsedPrice < 0 ||
      !Number.isInteger(parsedStock) ||
      parsedStock < 0
    ) {
      throw new AppError(
        "Please enter a valid name, price, and stock quantity",
        400,
        "VALIDATION_ERROR"
      );
    }

    const product = await Product.create({
      name: trimmedName,
      itemType: itemType === "service" ? "service" : "stock",
      category: typeof category === "string" && category.trim() ? category.trim() : "Electronics",
      price: parsedPrice,
      purchasePrice: Number.isFinite(Number(purchasePrice)) && Number(purchasePrice) >= 0 ? Number(purchasePrice) : 0,
      stock: parsedStock,
      minStock: Number.isInteger(Number(minStock)) && Number(minStock) >= 0 ? Number(minStock) : 5,
      imageUrl: typeof imageUrl === "string" ? imageUrl.trim() : "",
      createdBy: req.user?._id,
    });

    let movement = null;
    if (parsedStock > 0) {
      movement = await StockMovement.create({
        productId: product._id,
        productName: product.name,
        type: "IN",
        quantity: parsedStock,
        stockBefore: 0,
        stockAfter: parsedStock,
        referenceId: String(product._id),
        referenceType: "ADJUSTMENT",
        date: getTodayDate(),
        description: `Initial stock: ${parsedStock} units`,
        createdBy: req.user?._id,
      });
    }

    return res.status(201).json({
      message: "Product added successfully",
      product,
      movement,
    });
  } catch (error) {
    return next(error);
  }
}

async function update(req, res, next) {
  try {
    assertObjectId(req.params.id, "product ID");
    const query = Product.findById(req.params.id);
    if (req.user?.role === "customer" || req.user?.role === "cashier") {
      query.select("-purchasePrice -averageCost");
    }
    const product = await query;

    if (!product) {
      throw new AppError("Product not found", 404, "PRODUCT_NOT_FOUND");
    }

    const { name, category, itemType, price, purchasePrice, stock, minStock, imageUrl } = req.body || {};
    const trimmedName = typeof name === "string" ? name.trim() : product.name;
    const parsedPrice = price !== undefined ? Number(price) : product.price;
    const newStock = stock !== undefined ? Number(stock) : product.stock;

    if (
      !trimmedName ||
      !Number.isFinite(parsedPrice) ||
      parsedPrice < 0 ||
      !Number.isInteger(newStock) ||
      newStock < 0
    ) {
      throw new AppError(
        "Please enter a valid name, price, and stock quantity",
        400,
        "VALIDATION_ERROR"
      );
    }

    const oldStock = product.stock;
    const difference = newStock - oldStock;

    product.name = trimmedName;
    if (typeof category === "string" && category.trim()) {
      product.category = category.trim();
    }
    product.price = parsedPrice;
    if (purchasePrice !== undefined && Number.isFinite(Number(purchasePrice)) && Number(purchasePrice) >= 0) {
      product.purchasePrice = Number(purchasePrice);
    }
    product.stock = newStock;
    if (minStock !== undefined && Number.isInteger(Number(minStock)) && Number(minStock) >= 0) {
      product.minStock = Number(minStock);
    }
    if (itemType === "service" || itemType === "stock") {
      product.itemType = itemType;
    }
    if (typeof imageUrl === "string") {
      product.imageUrl = imageUrl.trim();
    }

    await product.save();

    let movement = null;
    if (difference !== 0) {
      movement = await StockMovement.create({
        productId: product._id,
        productName: product.name,
        type: "ADJUSTMENT",
        quantity: Math.abs(difference),
        stockBefore: oldStock,
        stockAfter: newStock,
        referenceId: String(product._id),
        referenceType: "ADJUSTMENT",
        date: getTodayDate(),
        description:
          difference > 0
            ? `Stock adjustment: ${difference} units added`
            : `Stock adjustment: ${Math.abs(difference)} units removed`,
        createdBy: req.user?._id,
      });
    }

    return res.json({
      message: "Product updated successfully",
      product,
      movement,
    });
  } catch (error) {
    return next(error);
  }
}

async function remove(req, res, next) {
  try {
    assertObjectId(req.params.id, "product ID");
    const product = await Product.findByIdAndDelete(req.params.id);

    if (!product) {
      throw new AppError("Product not found", 404, "PRODUCT_NOT_FOUND");
    }

    return res.json({ message: "Product deleted successfully" });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  getAll,
  getById,
  create,
  update,
  remove,
};
