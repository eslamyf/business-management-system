const Customer = require("../models/Customer");
const Product = require("../models/Product");
const Sale = require("../models/Sale");
const Purchase = require("../models/Purchase");
const ReturnModel = require("../models/Return");
const StockMovement = require("../models/StockMovement");
const Expense = require("../models/Expense");
const Transaction = require("../models/Transaction");
const Setting = require("../models/Setting");

async function getOrCreateSettings() {
  let settings = await Setting.findOne({ key: "default" });
  if (!settings) {
    settings = await Setting.create({ key: "default" });
  }
  return settings;
}

async function getBootstrap(req, res, next) {
  try {
    const [
      customers,
      products,
      sales,
      purchases,
      returns,
      stockMovements,
      expenses,
      transactions,
      settings,
    ] = await Promise.all([
      Customer.find().sort({ createdAt: -1 }).lean().limit(500),
      Product.find().sort({ createdAt: -1 }).lean().limit(1000),
      Sale.find().select("-attachments").sort({ createdAt: -1 }).lean().limit(500),
      Purchase.find().sort({ createdAt: -1 }).lean().limit(500),
      ReturnModel.find().sort({ createdAt: -1 }).lean().limit(500),
      StockMovement.find().sort({ date: -1, createdAt: -1 }).lean().limit(1000),
      Expense.find().sort({ date: -1, createdAt: -1 }).lean().limit(500),
      Transaction.find().sort({ createdAt: -1 }).lean().limit(1000),
      getOrCreateSettings(),
    ]);

    res.set("Cache-Control", "private, max-age=15, stale-while-revalidate=60");
    return res.json({
      customers,
      products,
      sales,
      purchases,
      returns,
      stockMovements,
      expenses,
      transactions,
      settings,
    });
  } catch (error) {
    return next(error);
  }
}

async function getSettings(req, res, next) {
  try {
    const settings = await getOrCreateSettings();
    return res.json(settings);
  } catch (error) {
    return next(error);
  }
}

async function updateSettings(req, res, next) {
  try {
    const settings = await getOrCreateSettings();
    const { companyName, companyNameEn, slogan, currency, lowStockThreshold, taxRate } = req.body || {};

    if (typeof companyName === "string" && companyName.trim()) {
      settings.companyName = companyName.trim();
    }
    if (typeof companyNameEn === "string" && companyNameEn.trim()) {
      settings.companyNameEn = companyNameEn.trim();
    }
    if (typeof slogan === "string") {
      settings.slogan = slogan.trim();
    }
    if (["EGP", "USD", "SAR", "EUR"].includes(currency)) {
      settings.currency = currency;
    }
    if (lowStockThreshold !== undefined) {
      const parsed = Number(lowStockThreshold);
      if (Number.isInteger(parsed) && parsed >= 0 && parsed <= 10000) {
        settings.lowStockThreshold = parsed;
      }
    }
    if (taxRate !== undefined) {
      const parsed = Number(taxRate);
      if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 100) {
        settings.taxRate = parsed;
      }
    }

    settings.updatedBy = req.user?._id;
    await settings.save();

    return res.json({
      message: "Settings updated successfully",
      settings,
    });
  } catch (error) {
    return next(error);
  }
}

async function getNotifications(req, res, next) {
  try {
    const settings = await getOrCreateSettings();
    const threshold = settings.lowStockThreshold ?? 5;

    const [lowStockProducts, pendingSales, pendingPurchases] = await Promise.all([
      Product.find({ stock: { $lte: threshold } }).sort({ stock: 1 }).limit(10),
      Sale.find({ status: "Pending" }).sort({ createdAt: -1 }).limit(5),
      Purchase.find({ status: "Pending" }).sort({ createdAt: -1 }).limit(5),
    ]);

    const items = [
      ...lowStockProducts.map((p) => ({
        id: `low-${p._id}`,
        type: "low_stock",
        route: "/products",
        titleAr: `مخزون منخفض: ${p.name}`,
        titleEn: `Low stock: ${p.name}`,
        metaAr: `المتبقي ${p.stock} وحدة فقط`,
        metaEn: `Only ${p.stock} units left`,
      })),
      ...pendingSales.map((s) => ({
        id: `sale-${s._id}`,
        type: "pending_sale",
        route: "/sales",
        titleAr: `فاتورة بيع معلّقة — ${s.customer}`,
        titleEn: `Pending sale invoice — ${s.customer}`,
        metaAr: `${Number(s.amount).toLocaleString()} ج.م`,
        metaEn: `${Number(s.amount).toLocaleString()} EGP`,
      })),
      ...pendingPurchases.map((p) => ({
        id: `purchase-${p._id}`,
        type: "pending_purchase",
        route: "/purchases",
        titleAr: `فاتورة شراء معلّقة — ${p.supplier}`,
        titleEn: `Pending purchase — ${p.supplier}`,
        metaAr: `${Number(p.amount).toLocaleString()} ج.م`,
        metaEn: `${Number(p.amount).toLocaleString()} EGP`,
      })),
    ];

    return res.json({ count: items.length, notifications: items });
  } catch (error) {
    return next(error);
  }
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function globalSearch(req, res, next) {
  try {
    const q = String(req.query.q || "").trim();
    if (!q) {
      return res.json({ results: [] });
    }

    const regex = new RegExp(escapeRegex(q), "i");

    const [customers, products, sales, purchases, expenses] = await Promise.all([
      Customer.find({ $or: [{ name: regex }, { email: regex }, { phone: regex }] }).limit(4),
      Product.find({ $or: [{ name: regex }, { category: regex }] }).limit(4),
      Sale.find({ $or: [{ customer: regex }, { productName: regex }] }).limit(4),
      Purchase.find({ $or: [{ supplier: regex }, { productName: regex }] }).limit(4),
      Expense.find({ $or: [{ title: regex }, { notes: regex }] }).limit(4),
    ]);

    const results = [
      ...customers.map((c) => ({
        id: `c-${c._id}`,
        type: "customer",
        route: "/customers",
        title: c.name,
        subtitle: c.email || c.phone,
      })),
      ...products.map((p) => ({
        id: `p-${p._id}`,
        type: "product",
        route: "/products",
        title: p.name,
        subtitle: `${p.price} EGP · ${p.stock} units`,
      })),
      ...sales.map((s) => ({
        id: `s-${s._id}`,
        type: "sale",
        route: "/sales",
        title: `${s.customer} — ${s.productName}`,
        subtitle: `${s.amount} EGP (${s.status})`,
      })),
      ...purchases.map((p) => ({
        id: `pur-${p._id}`,
        type: "purchase",
        route: "/purchases",
        title: `${p.supplier} — ${p.productName}`,
        subtitle: `${p.amount} EGP (${p.status})`,
      })),
      ...expenses.map((e) => ({
        id: `exp-${e._id}`,
        type: "expense",
        route: "/expenses",
        title: e.title,
        subtitle: `${e.amount} EGP · ${e.date}`,
      })),
    ];

    return res.json({ results });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  getBootstrap,
  getSettings,
  updateSettings,
  getNotifications,
  globalSearch,
};
