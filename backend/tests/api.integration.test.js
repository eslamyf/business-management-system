const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const { connectDB, disconnectDB } = require("../config/db");
const createApp = require("../app");
const User = require("../models/User");
const PasswordReset = require("../models/PasswordReset");
const { signToken } = require("../middleware/auth");

const TEST_DB_URI = "mongodb://127.0.0.1:27017/mizan_test";

describe("Mizan MERN API Integration (live MongoDB)", () => {
  let server;
  let baseUrl;
  let adminToken;
  let customerToken;
  let cashierToken;

  before(async () => {
    process.env.NODE_ENV = "test";
    await connectDB(TEST_DB_URI);
    await mongoose.connection.db.dropDatabase();

    const app = createApp();
    await new Promise((resolve) => {
      server = app.listen(0, "127.0.0.1", () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    if (mongoose.connection.readyState === 1) {
      await mongoose.connection.db.dropDatabase();
    }
    await disconnectDB();
  });

  async function api(path, { method = "GET", body, token } = {}) {
    const headers = { "Content-Type": "application/json" };
    if (token) headers.Authorization = `Bearer ${token}`;

    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

    const data = await res.json().catch(() => null);
    return { status: res.status, data };
  }

  it("reports healthy status with MongoDB connected", async () => {
    const res = await api("/health");
    assert.equal(res.status, 200);
    assert.equal(res.data.status, "ok");
    assert.equal(res.data.database, "connected");
  });

  it("rejects unauthenticated access to protected endpoints with 401 and returns 200 on /session", async () => {
    const res = await api("/api/customers");
    assert.equal(res.status, 401);

    const sessionRes = await api("/api/auth/session");
    assert.equal(sessionRes.status, 200);
    assert.equal(sessionRes.data.authenticated, false);
    assert.equal(sessionRes.data.user, null);
  });

  it("registers public signups as isolated customer accounts and enforces RBAC", async () => {
    // Public signup is disabled by default
    const blocked = await api("/api/auth/register", {
      method: "POST",
      body: { name: "Blocked", email: "blocked@test.com", password: "Password123" },
    });
    assert.equal(blocked.status, 403);
    assert.equal(blocked.data.code, "PUBLIC_SIGNUP_DISABLED");

    const prevAllow = process.env.ALLOW_PUBLIC_SIGNUP;
    process.env.ALLOW_PUBLIC_SIGNUP = "true";
    let regCustomer;
    try {
      regCustomer = await api("/api/auth/register", {
        method: "POST",
        body: {
          name: "Portal Client",
          email: "client@test.com",
          password: "Password123",
          phone: "01099887766",
          address: "Nasr City, Cairo",
          role: "admin",
          customPermissions: ["*"],
        },
      });
    } finally {
      if (prevAllow === undefined) delete process.env.ALLOW_PUBLIC_SIGNUP;
      else process.env.ALLOW_PUBLIC_SIGNUP = prevAllow;
    }
    assert.equal(regCustomer.status, 201);
    assert.equal(regCustomer.data.user.role, "customer");
    assert.ok(regCustomer.data.user.customerId, "Customer record should be auto-linked");
    assert.deepEqual(regCustomer.data.user.customPermissions, []);
    assert.ok(regCustomer.data.user.permissions.includes("portal.view"));
    assert.ok(!regCustomer.data.user.permissions.includes("*"));
    customerToken = regCustomer.data.token;

    const originalMailUser = process.env.GMAIL_USER;
    const originalMailPassword = process.env.GMAIL_APP_PASSWORD;
    delete process.env.GMAIL_USER;
    delete process.env.GMAIL_APP_PASSWORD;
    try {
      const recovery = await api("/api/auth/forgot-password", {
        method: "POST",
        body: { email: "client@test.com" },
      });
      assert.equal(recovery.status, 503);
      assert.equal(recovery.data.code, "EMAIL_NOT_CONFIGURED");
      assert.equal(await PasswordReset.countDocuments({ email: "client@test.com" }), 0);
    } finally {
      if (originalMailUser === undefined) delete process.env.GMAIL_USER;
      else process.env.GMAIL_USER = originalMailUser;
      if (originalMailPassword === undefined) delete process.env.GMAIL_APP_PASSWORD;
      else process.env.GMAIL_APP_PASSWORD = originalMailPassword;
    }

    const admin = await User.create({
      name: "Admin User",
      email: "admin@test.com",
      password: "Password123",
      role: "admin",
    });
    adminToken = signToken(admin);

    const cashier = await User.create({
      name: "Cashier User",
      email: "cashier@test.com",
      password: "Password123",
      role: "cashier",
    });
    cashierToken = signToken(cashier);

    // Customer cannot access internal staff/admin endpoints (403)
    const forbiddenSettings = await api("/api/settings", {
      method: "PUT",
      token: customerToken,
      body: { companyName: "Unauthorized" },
    });
    assert.equal(forbiddenSettings.status, 403);

    const forbiddenCustomersList = await api("/api/customers", { token: customerToken });
    assert.equal(forbiddenCustomersList.status, 403);

    const forbiddenPurchases = await api("/api/purchases", { token: customerToken });
    assert.equal(forbiddenPurchases.status, 403);

    const forbiddenUsersAdmin = await api("/api/org/users", { token: customerToken });
    assert.equal(forbiddenUsersAdmin.status, 403);

    // Cashier cannot view purchases, expenses, or user admin (403)
    assert.equal((await api("/api/purchases", { token: cashierToken })).status, 403);
    assert.equal((await api("/api/expenses", { token: cashierToken })).status, 403);
    assert.equal((await api("/api/org/users", { token: cashierToken })).status, 403);

    // Admin can update settings (200)
    const allowedSettings = await api("/api/settings", {
      method: "PUT",
      token: adminToken,
      body: { companyName: "Mizan Corp", lowStockThreshold: 8 },
    });
    assert.equal(allowedSettings.status, 200);
    assert.equal(allowedSettings.data.settings.companyName, "Mizan Corp");
  });

  it("runs complete business workflow: Customer -> Product -> Purchase -> Sale -> Return -> Expense -> Search & Notifications", async () => {
    // 1. Create customer
    const createdCust = await api("/api/customers", {
      method: "POST",
      token: adminToken,
      body: { name: "Ahmed Hassan", email: "ahmed@client.com", phone: "01012345678", address: "Cairo" },
    });
    assert.equal(createdCust.status, 201);
    const customerId = createdCust.data.customer.id;

    // 2. Create product (stock = 10)
    const createdProd = await api("/api/products", {
      method: "POST",
      token: adminToken,
      body: { name: "Laptop Pro", category: "Electronics", price: 25000, stock: 10 },
    });
    assert.equal(createdProd.status, 201);
    const productId = createdProd.data.product.id;

    // 3. Create Paid Purchase (+5 units -> stock = 15)
    const createdPurchase = await api("/api/purchases", {
      method: "POST",
      token: adminToken,
      body: { supplier: "Tech Distributors", productId, quantity: 5, unitPrice: 20000, status: "Paid" },
    });
    assert.equal(createdPurchase.status, 201);

    // 4. Create Paid Sale (-12 units -> stock = 3, triggers low stock notification!)
    const createdSale = await api("/api/sales", {
      method: "POST",
      token: adminToken,
      body: { customerId, productId, quantity: 12, status: "Paid" },
    });
    assert.equal(createdSale.status, 201);
    const saleId = createdSale.data.sale.id;

    // Verify stock is now 3
    const prodAfterSale = await api(`/api/products/${productId}`, { token: adminToken });
    assert.equal(prodAfterSale.data.stock, 3);

    // 5. Create Return (+2 units -> stock = 5)
    const createdReturn = await api("/api/returns", {
      method: "POST",
      token: adminToken,
      body: { saleId, quantity: 2, reason: "Damaged box" },
    });
    assert.equal(createdReturn.status, 201);

    const prodAfterReturn = await api(`/api/products/${productId}`, { token: adminToken });
    assert.equal(prodAfterReturn.data.stock, 5);

    // 6. Create Expense
    const createdExpense = await api("/api/expenses", {
      method: "POST",
      token: adminToken,
      body: { title: "Office Rent", category: "rent", amount: 5000, paymentMethod: "Bank Transfer" },
    });
    assert.equal(createdExpense.status, 201);

    // 7. Verify customer detail includes recent sales
    const custDetail = await api(`/api/customers/${customerId}`, { token: adminToken });
    assert.equal(custDetail.status, 200);
    assert.equal(custDetail.data.orders, 1);
    assert.equal(custDetail.data.recentSales.length, 1);

    // 8. Verify Global Search finds our records
    const searchRes = await api("/api/search?q=Laptop", { token: adminToken });
    assert.equal(searchRes.status, 200);
    assert.ok(searchRes.data.results.length >= 1);

    // 9. Verify Notifications returns low stock alert (stock=5 <= threshold=8)
    const notifRes = await api("/api/notifications", { token: adminToken });
    assert.equal(notifRes.status, 200);
    assert.ok(notifRes.data.count >= 1);

    // 10. Verify Admin Bootstrap returns all collections (including auto-created Portal Client + Ahmed Hassan = 2 customers)
    const bootRes = await api("/api/bootstrap", { token: adminToken });
    assert.equal(bootRes.status, 200);
    assert.equal(bootRes.data.customers.length, 2);
    assert.equal(bootRes.data.products.length, 1);
    assert.equal(bootRes.data.sales.length, 1);
    assert.equal(bootRes.data.purchases.length, 1);
    assert.equal(bootRes.data.returns.length, 1);
    assert.equal(bootRes.data.expenses.length, 1);
    assert.ok(bootRes.data.stockMovements.length >= 4);

    // 11. Verify Customer Portal strict data isolation, ordering, statement & return ownership
    const custBootBefore = await api("/api/bootstrap", { token: customerToken });
    assert.equal(custBootBefore.status, 200);
    assert.equal(custBootBefore.data.customers.length, 1);
    assert.equal(custBootBefore.data.sales.length, 0); // Must NOT see Ahmed Hassan's sale!
    assert.equal(custBootBefore.data.purchases.length, 0);
    assert.equal(custBootBefore.data.expenses.length, 0);

    // Customer cannot return Ahmed Hassan's invoice (403)
    const crossCustomerReturn = await api("/api/customer-portal/returns", {
      method: "POST",
      token: customerToken,
      body: { saleId, quantity: 1, reason: "Attempt unauthorized return" },
    });
    assert.equal(crossCustomerReturn.status, 403);

    // Customer places an order through Customer Portal
    const portalOrder = await api("/api/customer-portal/orders", {
      method: "POST",
      token: customerToken,
      body: {
        items: [{ productId, quantity: 2 }],
        deliveryAddress: "Nasr City, Cairo",
        notes: "Deliver morning",
      },
    });
    assert.equal(portalOrder.status, 201);
    const myOrderId = portalOrder.data.orders[0].id;

    // Customer returns 1 unit of their own order
    const myReturn = await api("/api/customer-portal/returns", {
      method: "POST",
      token: customerToken,
      body: { saleId: myOrderId, quantity: 1, reason: "Changed quantity" },
    });
    assert.equal(myReturn.status, 201);

    // Verify Customer Portal overview summary & statement
    const overview = await api("/api/customer-portal/overview", { token: customerToken });
    assert.equal(overview.status, 200);
    assert.equal(overview.data.invoices.length, 1);
    assert.equal(overview.data.returns.length, 1);
    assert.equal(overview.data.summary.totalInvoiced, 50000);
    assert.equal(overview.data.summary.totalReturns, 25000);
    assert.equal(overview.data.summary.pendingBalance, 25000);
    assert.equal(overview.data.products[0].purchasePrice, undefined); // Cost price hidden!

    // Verify Cashier bootstrap hides purchases & expenses
    const cashierBoot = await api("/api/bootstrap", { token: cashierToken });
    assert.equal(cashierBoot.status, 200);
    assert.equal(cashierBoot.data.purchases.length, 0);
    assert.equal(cashierBoot.data.expenses.length, 0);
    assert.ok(cashierBoot.data.sales.length >= 2);
  });
});
