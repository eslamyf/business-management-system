const Customer = require("../models/Customer");
const Product = require("../models/Product");
const Sale = require("../models/Sale");
const Purchase = require("../models/Purchase");
const ReturnModel = require("../models/Return");
const StockMovement = require("../models/StockMovement");
const Expense = require("../models/Expense");
const Transaction = require("../models/Transaction");
const Setting = require("../models/Setting");
const { resolveUserPermissions, hasPermission } = require("../middleware/rbac");
const { resolveCurrentCustomer } = require("./customerPortalController");

const PUBLIC_PRODUCT_FIELDS =
  "name itemType category price stock sku unitCode unitNameAr taxable vatRate imageUrl createdAt";

const SETTINGS_CACHE_TTL_MS = process.env.NODE_ENV === "test" ? 0 : 60_000;
let cachedSettings = null;
let cachedSettingsExpiresAt = 0;

async function getOrCreateSettings({ forceRefresh = false } = {}) {
  if (!forceRefresh && SETTINGS_CACHE_TTL_MS > 0 && cachedSettings && Date.now() < cachedSettingsExpiresAt) {
    return cachedSettings;
  }
  let settings = await Setting.findOne({ key: "default" });
  if (!settings) {
    settings = await Setting.create({ key: "default" });
  }
  if (SETTINGS_CACHE_TTL_MS > 0) {
    cachedSettings = settings;
    cachedSettingsExpiresAt = Date.now() + SETTINGS_CACHE_TTL_MS;
  }
  return settings;
}

function sanitizePublicSettings(settingsDoc) {
  if (!settingsDoc) return null;
  return {
    companyName: settingsDoc.companyName,
    companyNameEn: settingsDoc.companyNameEn,
    slogan: settingsDoc.slogan,
    currency: settingsDoc.currency,
    taxRate: settingsDoc.taxRate,
  };
}

function serializeLeanList(docs) {
  if (!Array.isArray(docs)) return [];
  return docs.map((doc) => {
    if (!doc || typeof doc !== "object") return doc;
    const out = { ...doc };
    if (out._id !== undefined && out.id === undefined) {
      out.id = String(out._id);
    }
    delete out._id;
    delete out.__v;
    return out;
  });
}

async function getBootstrap(req, res, next) {
  try {
    // 1. Strict Customer Isolation — never leak internal company data
    if (req.user?.role === "customer") {
      const customer = await resolveCurrentCustomer(req.user);
      const [products, sales, settings] = await Promise.all([
        Product.find().select(PUBLIC_PRODUCT_FIELDS).sort({ createdAt: -1 }).lean().limit(500),
        Sale.find({ customerId: customer._id })
          .select("-attachments")
          .sort({ createdAt: -1 })
          .lean()
          .limit(300),
        getOrCreateSettings(),
      ]);

      const saleIds = sales.map((s) => s._id);
      const returns =
        saleIds.length > 0
          ? await ReturnModel.find({ saleId: { $in: saleIds } })
              .sort({ createdAt: -1 })
              .lean()
          : [];

      res.set("Cache-Control", "private, no-store");
      return res.json({
        customers: [customer.toJSON()],
        products: serializeLeanList(products),
        sales: serializeLeanList(sales),
        purchases: [],
        returns: serializeLeanList(returns),
        stockMovements: [],
        expenses: [],
        transactions: [],
        settings: sanitizePublicSettings(settings),
      });
    }

    // 2. Role & Permission-Scoped Internal Staff Bootstrap
    const permSet = await resolveUserPermissions(req.user);
    const canViewCustomers = hasPermission(permSet, "customers.view") || hasPermission(permSet, "sales.view");
    const canViewProducts = hasPermission(permSet, "inventory.view") || hasPermission(permSet, "sales.view");
    const canViewSales = hasPermission(permSet, "sales.view");
    const canViewPurchases = hasPermission(permSet, "purchases.view");
    const canViewReturns = hasPermission(permSet, "returns.view") || hasPermission(permSet, "sales.view");
    const canViewStockMovements = hasPermission(permSet, "inventory.manage") || hasPermission(permSet, "accounting.reports.view");
    const canViewExpenses = hasPermission(permSet, "expenses.view") || hasPermission(permSet, "treasury.vouchers.view");
    const canViewTransactions = hasPermission(permSet, "accounting.reports.view") || hasPermission(permSet, "treasury.vouchers.view");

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
      canViewCustomers ? Customer.find().sort({ createdAt: -1 }).lean().limit(500) : Promise.resolve([]),
      canViewProducts
        ? (canViewPurchases
            ? Product.find().sort({ createdAt: -1 }).lean().limit(1000)
            : Product.find().select("-purchasePrice -averageCost").sort({ createdAt: -1 }).lean().limit(1000))
        : Promise.resolve([]),
      canViewSales ? Sale.find().select("-attachments").sort({ createdAt: -1 }).lean().limit(500) : Promise.resolve([]),
      canViewPurchases ? Purchase.find().sort({ createdAt: -1 }).lean().limit(500) : Promise.resolve([]),
      canViewReturns ? ReturnModel.find().sort({ createdAt: -1 }).lean().limit(500) : Promise.resolve([]),
      canViewStockMovements ? StockMovement.find().sort({ date: -1, createdAt: -1 }).lean().limit(1000) : Promise.resolve([]),
      canViewExpenses ? Expense.find().sort({ date: -1, createdAt: -1 }).lean().limit(500) : Promise.resolve([]),
      canViewTransactions ? Transaction.find().sort({ createdAt: -1 }).lean().limit(1000) : Promise.resolve([]),
      getOrCreateSettings(),
    ]);

    res.set("Cache-Control", "private, max-age=15, stale-while-revalidate=60");
    return res.json({
      customers: serializeLeanList(customers),
      products: serializeLeanList(products),
      sales: serializeLeanList(sales),
      purchases: serializeLeanList(purchases),
      returns: serializeLeanList(returns),
      stockMovements: serializeLeanList(stockMovements),
      expenses: serializeLeanList(expenses),
      transactions: serializeLeanList(transactions),
      settings,
    });
  } catch (error) {
    return next(error);
  }
}

async function getSettings(req, res, next) {
  try {
    const settings = await getOrCreateSettings();
    if (req.user?.role === "customer") {
      return res.json(sanitizePublicSettings(settings));
    }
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
    cachedSettings = settings;
    cachedSettingsExpiresAt = Date.now() + SETTINGS_CACHE_TTL_MS;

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
    // Customer-only notifications: only their own pending orders/invoices
    if (req.user?.role === "customer") {
      const customer = await resolveCurrentCustomer(req.user);
      const myPendingSales = await Sale.find({
        customerId: customer._id,
        status: "Pending",
      })
        .sort({ createdAt: -1 })
        .limit(8)
        .lean();

      const items = myPendingSales.map((s) => ({
        id: `my-sale-${s._id}`,
        type: "pending_sale",
        route: "/customer-portal?tab=invoices",
        titleAr: `فاتورة مستحقة: ${s.productName}`,
        titleEn: `Pending invoice: ${s.productName}`,
        metaAr: `${Number(s.amount).toLocaleString()} ج.م · ${s.date}`,
        metaEn: `${Number(s.amount).toLocaleString()} EGP · ${s.date}`,
      }));

      res.set("Cache-Control", "private, max-age=15, stale-while-revalidate=60");
    return res.json({ count: items.length, notifications: items });
    }

    const permSet = await resolveUserPermissions(req.user);
    const canViewInventory = hasPermission(permSet, "inventory.view");
    const canViewSales = hasPermission(permSet, "sales.view");
    const canViewPurchases = hasPermission(permSet, "purchases.view");

    const settings = await getOrCreateSettings({ forceRefresh: true });
    const threshold = settings.lowStockThreshold ?? 5;

    const [lowStockProducts, pendingSales, pendingPurchases] = await Promise.all([
      canViewInventory
        ? Product.find({ stock: { $lte: threshold } }).select("name stock").sort({ stock: 1 }).limit(10).lean()
        : Promise.resolve([]),
      canViewSales
        ? Sale.find({ status: "Pending" }).select("customer amount").sort({ createdAt: -1 }).limit(5).lean()
        : Promise.resolve([]),
      canViewPurchases
        ? Purchase.find({ status: "Pending" }).select("supplier amount").sort({ createdAt: -1 }).limit(5).lean()
        : Promise.resolve([]),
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

    res.set("Cache-Control", "private, max-age=15, stale-while-revalidate=60");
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

    // Customer search: only store products and their own invoices
    if (req.user?.role === "customer") {
      const customer = await resolveCurrentCustomer(req.user);
      const [products, mySales] = await Promise.all([
        Product.find({ $or: [{ name: regex }, { category: regex }] })
          .select("name price itemType stock")
          .limit(6)
          .lean(),
        Sale.find({
          customerId: customer._id,
          $or: [{ productName: regex }, { description: regex }],
        })
          .limit(5)
          .lean(),
      ]);

      const results = [
        ...products.map((p) => ({
          id: `p-${p._id}`,
          type: "product",
          route: "/customer-portal?tab=shop",
          title: p.name,
          subtitle: `${p.price} ج.م · ${p.itemType === "service" || p.stock > 0 ? "متوفر للطلب" : "غير متوفر"}`,
        })),
        ...mySales.map((s) => ({
          id: `s-${s._id}`,
          type: "sale",
          route: "/customer-portal?tab=invoices",
          title: `فاتورتي: ${s.productName}`,
          subtitle: `${s.amount} ج.م (${s.status === "Paid" ? "نقدي/مسددة" : "آجلة"})`,
        })),
      ];

      return res.json({ results });
    }

    const permSet = await resolveUserPermissions(req.user);
    const canViewCustomers = hasPermission(permSet, "customers.view") || hasPermission(permSet, "sales.view");
    const canViewProducts = hasPermission(permSet, "inventory.view") || hasPermission(permSet, "sales.view");
    const canViewSales = hasPermission(permSet, "sales.view");
    const canViewPurchases = hasPermission(permSet, "purchases.view");
    const canViewExpenses = hasPermission(permSet, "expenses.view") || hasPermission(permSet, "treasury.vouchers.view");

    const [customers, products, sales, purchases, expenses] = await Promise.all([
      canViewCustomers ? Customer.find({ $or: [{ name: regex }, { email: regex }, { phone: regex }] }).limit(4) : Promise.resolve([]),
      canViewProducts ? Product.find({ $or: [{ name: regex }, { category: regex }] }).limit(4) : Promise.resolve([]),
      canViewSales ? Sale.find({ $or: [{ customer: regex }, { productName: regex }] }).limit(4) : Promise.resolve([]),
      canViewPurchases ? Purchase.find({ $or: [{ supplier: regex }, { productName: regex }] }).limit(4) : Promise.resolve([]),
      canViewExpenses ? Expense.find({ $or: [{ title: regex }, { notes: regex }] }).limit(4) : Promise.resolve([]),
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
