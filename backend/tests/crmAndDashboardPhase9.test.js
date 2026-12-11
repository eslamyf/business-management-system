const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const { connectDB, disconnectDB } = require("../config/db");
const createApp = require("../app");
const { ensureErpFoundation } = require("../seed/erpSeed");
const User = require("../models/User");
const { signToken } = require("../middleware/auth");

const TEST_DB_URI = "mongodb://127.0.0.1:27017/nexora_erp_phase9_test";

let server;
let baseUrl;
let adminToken;

test.before(async () => {
  process.env.NODE_ENV = "test";
  await disconnectDB();
  await connectDB(TEST_DB_URI);
  await mongoose.connection.db.dropDatabase();

  const admin = await User.create({
    name: "CRM Admin",
    email: "crm-admin@nexora.eg",
    password: "Password123!",
    role: "admin",
  });
  await ensureErpFoundation(admin._id);
  adminToken = signToken(admin);

  const app = createApp();
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });
});

test.after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  if (mongoose.connection.readyState === 1) await mongoose.connection.db.dropDatabase();
  await disconnectDB();
});

test("Phase 9: CRM Lead -> Customer conversion, Document Templates, and Egyptian ERP Dashboard KPIs", async () => {
  const createRes = await fetch(`${baseUrl}/api/erp/crm/leads`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      title: "توريد أجهزة حاسب",
      contactName: "م. طارق حسن",
      email: "tarek@lead.eg",
      phone: "01112223334",
      estimatedValue: 120000,
    }),
  });
  assert.equal(createRes.status, 201);
  const lead = await createRes.json();

  const convRes = await fetch(`${baseUrl}/api/erp/crm/leads/${lead.id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ convertToCustomer: true }),
  });
  assert.equal(convRes.status, 200);
  const converted = await convRes.json();
  assert.equal(converted.stage, "WON");
  assert.ok(converted.convertedCustomerId);

  const tplRes = await fetch(`${baseUrl}/api/erp/document-templates`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(tplRes.status, 200);
  const templates = await tplRes.json();
  assert.ok(templates.length >= 5);

  const kpiRes = await fetch(`${baseUrl}/api/erp/dashboard-kpis`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(kpiRes.status, 200);
  const kpis = await kpiRes.json();
  assert.equal(kpis.egyptianAlerts.trialBalanceBalanced, true);
  assert.ok(kpis.counts.customers >= 1);
});
