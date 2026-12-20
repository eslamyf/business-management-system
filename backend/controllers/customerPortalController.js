const Customer = require("../models/Customer");
const Product = require("../models/Product");
const Sale = require("../models/Sale");
const ReturnModel = require("../models/Return");
const StockMovement = require("../models/StockMovement");
const Setting = require("../models/Setting");
const AppError = require("../errors/AppError");
const { assertObjectId, getTodayDate } = require("../utils/helpers");
const { ensureLinkedCustomerForUser } = require("./authController");

const PUBLIC_PRODUCT_FIELDS =
  "name itemType category price stock sku unitCode unitNameAr taxable vatRate createdAt";

async function resolveCurrentCustomer(user) {
  if (!user) {
    throw new AppError("Authentication required", 401, "UNAUTHORIZED");
  }

  let customer = null;
  if (user.customerId) {
    customer = await Customer.findById(user.customerId);
  }
  if (!customer && user.email) {
    customer = await Customer.findOne({ email: user.email.toLowerCase() });
  }
  if (!customer && user.role === "customer") {
    customer = await ensureLinkedCustomerForUser(user);
  }
  if (!customer) {
    throw new AppError("لا يوجد ملف عميل مرتبط بهذا الحساب", 404, "CUSTOMER_PROFILE_NOT_FOUND");
  }
  return customer;
}

function buildCustomerStatement(sales = [], returns = []) {
  const events = [];

  for (const s of sales) {
    const saleId = String(s._id || s.id);
    const shortId = saleId.slice(-6).toUpperCase();
    const amt = Number(s.amount || 0);
    events.push({
      id: `inv-${saleId}`,
      date: s.date,
      createdAt: s.createdAt || s.date,
      type: "INVOICE",
      reference: `#${shortId}`,
      descriptionAr: `فاتورة شراء: ${s.description || s.productName}`,
      descriptionEn: `Order Invoice: ${s.description || s.productName}`,
      debit: amt,
      credit: 0,
    });

    if (s.status === "Paid") {
      events.push({
        id: `pay-${saleId}`,
        date: s.date,
        createdAt: s.createdAt || s.date,
        type: "PAYMENT",
        reference: `#${shortId}`,
        descriptionAr: `سداد فاتورة رقم #${shortId}`,
        descriptionEn: `Payment for invoice #${shortId}`,
        debit: 0,
        credit: amt,
      });
    }
  }

  for (const r of returns) {
    const retId = String(r._id || r.id);
    const shortSale = String(r.saleId || "").slice(-6).toUpperCase();
    const amt = Number(r.amount || 0);
    events.push({
      id: `ret-${retId}`,
      date: r.date,
      createdAt: r.createdAt || r.date,
      type: "RETURN",
      reference: `#${shortSale}`,
      descriptionAr: `مرتجع: ${r.productName} × ${r.quantity}`,
      descriptionEn: `Return: ${r.productName} × ${r.quantity}`,
      debit: 0,
      credit: amt,
    });
  }

  events.sort((a, b) => {
    const dateCmp = String(a.date || "").localeCompare(String(b.date || ""));
    if (dateCmp !== 0) return dateCmp;
    return new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime();
  });

  let runningBalance = 0;
  return events.map((ev) => {
    runningBalance += ev.debit - ev.credit;
    return {
      ...ev,
      runningBalance: Math.round(runningBalance * 100) / 100,
    };
  });
}

async function getOverview(req, res, next) {
  try {
    let customer = null;
    try {
      customer = await resolveCurrentCustomer(req.user);
    } catch (err) {
      if (
        err.statusCode === 404 &&
        (req.user?.role === "admin" || req.user?.isSuperAdmin === true)
      ) {
        const runPreviewDb = (fn) =>
          req.serverTiming ? req.serverTiming.measure("db", fn, "MongoDB Portal Preview") : fn();
        const [productsRaw, settingsDoc] = await runPreviewDb(() =>
          Promise.all([
            Product.find().select(PUBLIC_PRODUCT_FIELDS).sort({ createdAt: -1 }).lean().limit(500),
            Setting.findOne({ key: "default" })
              .select("companyName companyNameEn slogan currency")
              .lean(),
          ])
        );
        const products = productsRaw.map((p) => ({
          id: String(p._id),
          name: p.name,
          itemType: p.itemType || "stock",
          category: p.category,
          price: Number(p.price || 0),
          available: p.itemType === "service" || Number(p.stock || 0) > 0,
          stockStatus:
            p.itemType === "service"
              ? "SERVICE"
              : Number(p.stock || 0) <= 0
                ? "OUT_OF_STOCK"
                : Number(p.stock || 0) <= 5
                  ? "LIMITED"
                  : "IN_STOCK",
          maxOrderQty: p.itemType === "service" ? 99 : Math.max(0, Number(p.stock || 0)),
          sku: p.sku || "",
          unitNameAr: p.unitNameAr || "قطعة",
          vatRate: Number(p.vatRate ?? 14),
          taxable: p.taxable !== false,
        }));
        return res.json({
          previewMode: true,
          customer: {
            id: String(req.user._id || "preview"),
            name: req.user.name || "معاينة عميل",
            email: req.user.email || "",
            phone: "",
            companyName: req.user.companyName || "",
            creditLimit: 0,
          },
          store: {
            companyName: settingsDoc?.companyName || "ميزان لإدارة الأعمال",
            companyNameEn: settingsDoc?.companyNameEn || "Mizan Business",
            slogan: settingsDoc?.slogan || "",
            currency: settingsDoc?.currency || "EGP",
          },
          summary: {
            totalInvoiced: 0,
            totalPaid: 0,
            totalReturns: 0,
            pendingBalance: 0,
            ordersCount: 0,
            returnsCount: 0,
            creditLimit: 0,
          },
          products,
          invoices: [],
          returns: [],
          statement: [],
        });
      }
      throw err;
    }

    const runDb = (fn) =>
      req.serverTiming ? req.serverTiming.measure("db", fn, "MongoDB Portal Overview") : fn();

    const [productsRaw, salesRaw, settingsDoc] = await runDb(() =>
      Promise.all([
        Product.find().select(PUBLIC_PRODUCT_FIELDS).sort({ createdAt: -1 }).lean().limit(500),
        Sale.find({ customerId: customer._id })
          .select("productId productName description quantity unitPrice amount status date createdAt")
          .sort({ createdAt: -1 })
          .lean()
          .limit(300),
        Setting.findOne({ key: "default" })
          .select("companyName companyNameEn slogan currency")
          .lean(),
      ])
    );

    const saleIds = salesRaw.map((s) => s._id);
    const returnsRaw =
      saleIds.length > 0
        ? await runDb(() =>
            ReturnModel.find({ saleId: { $in: saleIds } })
              .select("saleId productName quantity unitPrice amount reason date createdAt")
              .sort({ createdAt: -1 })
              .lean()
          )
        : [];

    // Compute already-returned quantities per saleId so UI knows remaining returnable units
    const returnedBySale = new Map();
    for (const r of returnsRaw) {
      const key = String(r.saleId);
      returnedBySale.set(key, (returnedBySale.get(key) || 0) + Number(r.quantity || 0));
    }

    const products = productsRaw.map((p) => ({
      id: String(p._id),
      name: p.name,
      itemType: p.itemType || "stock",
      category: p.category,
      price: Number(p.price || 0),
      available: p.itemType === "service" || Number(p.stock || 0) > 0,
      stockStatus:
        p.itemType === "service"
          ? "SERVICE"
          : Number(p.stock || 0) <= 0
            ? "OUT_OF_STOCK"
            : Number(p.stock || 0) <= 5
              ? "LIMITED"
              : "IN_STOCK",
      maxOrderQty: p.itemType === "service" ? 99 : Math.max(0, Number(p.stock || 0)),
      sku: p.sku || "",
      unitNameAr: p.unitNameAr || "قطعة",
      vatRate: Number(p.vatRate ?? 14),
      taxable: p.taxable !== false,
    }));

    let totalInvoiced = 0;
    let totalPaid = 0;

    const invoices = salesRaw.map((s) => {
      const id = String(s._id);
      const amount = Number(s.amount || 0);
      totalInvoiced += amount;
      if (s.status === "Paid") totalPaid += amount;
      const returnedQty = returnedBySale.get(id) || 0;
      return {
        id,
        invoiceNumber: `INV-${id.slice(-6).toUpperCase()}`,
        productId: String(s.productId),
        productName: s.productName,
        description: s.description || `${s.productName} × ${s.quantity}`,
        quantity: Number(s.quantity || 0),
        returnedQty,
        returnableQty: Math.max(0, Number(s.quantity || 0) - returnedQty),
        unitPrice: Number(s.unitPrice || 0),
        amount,
        status: s.status,
        date: s.date,
      };
    });

    const returns = returnsRaw.map((r) => ({
      id: String(r._id),
      saleId: String(r.saleId),
      invoiceNumber: `INV-${String(r.saleId).slice(-6).toUpperCase()}`,
      productName: r.productName,
      quantity: Number(r.quantity || 0),
      unitPrice: Number(r.unitPrice || 0),
      amount: Number(r.amount || 0),
      reason: r.reason || "",
      date: r.date,
    }));

    const totalReturns = returns.reduce((sum, r) => sum + r.amount, 0);
    const pendingBalance = Math.max(0, totalInvoiced - totalPaid - totalReturns);
    const statement = buildCustomerStatement(salesRaw, returnsRaw);

    return res.json({
      customer: customer.toJSON(),
      store: {
        companyName: settingsDoc?.companyName || "ميزان لإدارة الأعمال",
        companyNameEn: settingsDoc?.companyNameEn || "Mizan Business",
        slogan: settingsDoc?.slogan || "",
        currency: settingsDoc?.currency || "EGP",
      },
      summary: {
        totalInvoiced,
        totalPaid,
        totalReturns,
        pendingBalance,
        ordersCount: invoices.length,
        returnsCount: returns.length,
        creditLimit: Number(customer.creditLimit || 0),
      },
      products,
      invoices,
      returns,
      statement,
    });
  } catch (error) {
    return next(error);
  }
}

async function createOrder(req, res, next) {
  try {
    const customer = await resolveCurrentCustomer(req.user);
    if (customer.isSuspended || customer.status === "Inactive") {
      throw new AppError("حساب العميل موقوف مؤقتاً، يرجى التواصل مع الإدارة", 403, "CUSTOMER_SUSPENDED");
    }

    const rawItems = Array.isArray(req.body?.items)
      ? req.body.items
      : req.body?.productId
        ? [{ productId: req.body.productId, quantity: req.body.quantity }]
        : [];

    if (rawItems.length === 0) {
      throw new AppError("يرجى اختيار صنف واحد على الأقل لإتمام الطلب", 400, "EMPTY_ORDER");
    }
    if (rawItems.length > 25) {
      throw new AppError("الحد الأقصى للطلب الواحد 25 صنفاً", 400, "ORDER_TOO_LARGE");
    }

    const notes = typeof req.body?.notes === "string" ? req.body.notes.trim().slice(0, 240) : "";
    const deliveryAddress =
      typeof req.body?.deliveryAddress === "string" ? req.body.deliveryAddress.trim().slice(0, 300) : "";

    // Merge duplicate productIds in cart
    const qtyByProduct = new Map();
    for (const line of rawItems) {
      assertObjectId(line?.productId, "product ID");
      const qty = Number(line?.quantity);
      if (!Number.isInteger(qty) || qty < 1) {
        throw new AppError("الكمية يجب أن تكون رقماً صحيحاً أكبر من صفر", 400, "VALIDATION_ERROR");
      }
      const key = String(line.productId);
      qtyByProduct.set(key, (qtyByProduct.get(key) || 0) + qty);
    }

    const productIds = Array.from(qtyByProduct.keys());
    const productDocs = await Product.find({ _id: { $in: productIds } });
    const productMap = new Map(productDocs.map((p) => [String(p._id), p]));

    for (const [pid, qty] of qtyByProduct.entries()) {
      const prod = productMap.get(pid);
      if (!prod) {
        throw new AppError("أحد الأصناف المختارة غير موجود", 404, "PRODUCT_NOT_FOUND");
      }
      if (prod.itemType !== "service" && qty > Number(prod.stock || 0)) {
        throw new AppError(
          `الكمية المطلوبة من (${prod.name}) تتجاوز المتاح حالياً (${prod.stock})`,
          400,
          "INSUFFICIENT_STOCK"
        );
      }
    }

    const today = getTodayDate();
    const createdSales = [];

    for (const [pid, quantity] of qtyByProduct.entries()) {
      const prod = productMap.get(pid);
      const unitPrice = Number(prod.price || 0);
      const totalAmount = unitPrice * quantity;
      const isService = prod.itemType === "service";
      const stockBefore = Number(prod.stock || 0);
      const stockAfter = isService ? stockBefore : stockBefore - quantity;

      if (!isService) {
        prod.stock = stockAfter;
        await prod.save();
      }

      const descParts = [`${prod.name} × ${quantity}`];
      if (notes) descParts.push(notes);

      const sale = await Sale.create({
        customerId: customer._id,
        customer: customer.name,
        productId: prod._id,
        productName: prod.name,
        description: descParts.join(" — "),
        quantity,
        unitPrice,
        amount: totalAmount,
        status: "Pending",
        date: today,
        createdBy: req.user._id,
      });

      if (!isService) {
        await StockMovement.create({
          productId: prod._id,
          productName: prod.name,
          type: "OUT",
          quantity,
          stockBefore,
          stockAfter,
          referenceId: String(sale._id),
          referenceType: "SALE",
          date: today,
          description: `Customer portal order #${String(sale._id).slice(-6)}`,
          createdBy: req.user._id,
        });
      }

      createdSales.push(sale);
    }

    customer.orders = (customer.orders || 0) + createdSales.length;
    if (deliveryAddress && !customer.address) {
      customer.address = deliveryAddress;
    }
    await customer.save();

    return res.status(201).json({
      message: "تم إرسال طلبك بنجاح",
      orders: createdSales,
    });
  } catch (error) {
    return next(error);
  }
}

async function createReturnRequest(req, res, next) {
  try {
    const customer = await resolveCurrentCustomer(req.user);
    const { saleId, quantity: rawQty, reason = "" } = req.body || {};
    assertObjectId(saleId, "sale ID");

    const sale = await Sale.findById(saleId);
    if (!sale) {
      throw new AppError("الفاتورة غير موجودة", 404, "SALE_NOT_FOUND");
    }

    // Strict ownership enforcement: a customer can NEVER return another customer's invoice
    if (String(sale.customerId) !== String(customer._id)) {
      throw new AppError("لا تملك صلاحية الوصول لهذه الفاتورة", 403, "FORBIDDEN");
    }

    const previousReturns = await ReturnModel.find({ saleId: sale._id });
    const returnedSoFar = previousReturns.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
    const remaining = Math.max(0, sale.quantity - returnedSoFar);
    const quantity = Number(rawQty);

    if (!Number.isInteger(quantity) || quantity < 1 || quantity > remaining) {
      throw new AppError(
        `الكمية المتاحة للمرتجع في هذه الفاتورة هي (${remaining}) فقط`,
        400,
        "INVALID_RETURN_QUANTITY"
      );
    }

    const product = await Product.findById(sale.productId);
    if (!product) {
      throw new AppError("الصنف غير موجود", 404, "PRODUCT_NOT_FOUND");
    }

    const today = getTodayDate();
    const isService = product.itemType === "service";
    const stockBefore = Number(product.stock || 0);
    const stockAfter = isService ? stockBefore : stockBefore + quantity;
    const amount = quantity * Number(sale.unitPrice || 0);

    if (!isService) {
      product.stock = stockAfter;
    }

    const record = await ReturnModel.create({
      saleId: sale._id,
      productId: product._id,
      productName: sale.productName,
      customer: customer.name,
      quantity,
      unitPrice: Number(sale.unitPrice || 0),
      amount,
      reason: String(reason || "").trim().slice(0, 240),
      date: today,
      createdBy: req.user._id,
    });

    const tasks = [];
    if (!isService) {
      tasks.push(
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
          description: `Customer portal return for invoice #${String(sale._id).slice(-6)}`,
          createdBy: req.user._id,
        })
      );
    }
    await Promise.all(tasks);

    return res.status(201).json({
      message: "تم تسجيل طلب المرتجع بنجاح",
      returnRecord: record,
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  resolveCurrentCustomer,
  getOverview,
  createOrder,
  createReturnRequest,
};
