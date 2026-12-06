const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const { connectDB, disconnectDB } = require("../config/db");
const createApp = require("../app");

const TEST_DB_URI = "mongodb://127.0.0.1:27017/nexora_test";

describe("NEXORA MERN API Integration (live MongoDB)", () => {
  let server;
  let baseUrl;
  let adminToken;
  let staffToken;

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

  it("rejects unauthenticated access to protected endpoints with 401", async () => {
    const res = await api("/api/customers");
    assert.equal(res.status, 401);
  });

  it("registers first user as admin and second user as staff, and enforces RBAC", async () => {
    const regAdmin = await api("/api/auth/register", {
      method: "POST",
      body: { name: "Admin User", email: "admin@test.com", password: "Password123" },
    });
    assert.equal(regAdmin.status, 201);
    assert.equal(regAdmin.data.user.role, "admin");
    adminToken = regAdmin.data.token;

    const regStaff = await api("/api/auth/register", {
      method: "POST",
      body: { name: "Staff User", email: "staff@test.com", password: "Password123" },
    });
    assert.equal(regStaff.status, 201);
    assert.equal(regStaff.data.user.role, "staff");
    staffToken = regStaff.data.token;

    // Staff cannot update company settings (403)
    const forbiddenSettings = await api("/api/settings", {
      method: "PUT",
      token: staffToken,
      body: { companyName: "Unauthorized" },
    });
    assert.equal(forbiddenSettings.status, 403);

    // Admin can update settings (200)
    const allowedSettings = await api("/api/settings", {
      method: "PUT",
      token: adminToken,
      body: { companyName: "NEXORA Corp", lowStockThreshold: 8 },
    });
    assert.equal(allowedSettings.status, 200);
    assert.equal(allowedSettings.data.settings.companyName, "NEXORA Corp");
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

    // 10. Verify Bootstrap returns all collections
    const bootRes = await api("/api/bootstrap", { token: adminToken });
    assert.equal(bootRes.status, 200);
    assert.equal(bootRes.data.customers.length, 1);
    assert.equal(bootRes.data.products.length, 1);
    assert.equal(bootRes.data.sales.length, 1);
    assert.equal(bootRes.data.purchases.length, 1);
    assert.equal(bootRes.data.returns.length, 1);
    assert.equal(bootRes.data.expenses.length, 1);
    assert.ok(bootRes.data.stockMovements.length >= 4);
  });
});
