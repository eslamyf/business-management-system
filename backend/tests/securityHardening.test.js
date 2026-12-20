const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const { z } = require("zod");

const createApp = require("../app");
const { connectDB, disconnectDB } = require("../config/db");
const User = require("../models/User");
const Company = require("../models/Company");
const { signToken, AUTH_COOKIE_NAME } = require("../middleware/auth");
const { validate } = require("../middleware/validate");
const createRateLimiter = require("../middleware/rateLimiter");
const { signEtaDocument } = require("../services/etaSignerService");
const { resolveCompanyId } = require("../controllers/orgController");

const TEST_DB_URI =
  process.env.TEST_MONGODB_URI || "mongodb://127.0.0.1:27017/nexora_security_hardening_test";

let server;
let baseUrl;
let companyA;
let companyB;
let customerToken;
let tenantAdminToken;
let tenantAdminUser;

test.before(async () => {
  await connectDB(TEST_DB_URI);
  await mongoose.connection.dropDatabase();

  companyA = await Company.create({
    code: "CO-A",
    nameAr: "شركة أ",
    nameEn: "Company A",
    isDefault: true,
    isActive: true,
  });
  companyB = await Company.create({
    code: "CO-B",
    nameAr: "شركة ب",
    nameEn: "Company B",
    isDefault: false,
    isActive: true,
  });

  const customer = await User.create({
    name: "Test Customer",
    email: "cust-sec@example.com",
    password: "password123",
    role: "customer",
    companyId: companyA._id,
  });
  tenantAdminUser = await User.create({
    name: "Company A Admin",
    email: "admin-a@example.com",
    password: "password123",
    role: "admin",
    companyId: companyA._id,
  });

  customerToken = signToken(customer);
  tenantAdminToken = signToken(tenantAdminUser);

  const app = createApp();
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await mongoose.connection.dropDatabase();
  await disconnectDB();
});

test("resolveCompanyId blocks cross-company access even for tenant admin", async () => {
  const ownId = await resolveCompanyId({
    user: tenantAdminUser,
    query: {},
    body: {},
    headers: { "x-company-id": String(companyA._id) },
  });
  assert.equal(String(ownId), String(companyA._id));

  await assert.rejects(
    () =>
      resolveCompanyId({
        user: tenantAdminUser,
        query: {},
        body: {},
        headers: { "x-company-id": String(companyB._id) },
      }),
    (err) => err.statusCode === 403 && err.code === "COMPANY_ACCESS_DENIED"
  );

  await assert.rejects(
    () =>
      resolveCompanyId({
        user: tenantAdminUser,
        query: { companyId: String(companyB._id) },
        body: {},
        headers: {},
      }),
    (err) => err.statusCode === 403
  );

  await assert.rejects(
    () =>
      resolveCompanyId({
        user: tenantAdminUser,
        query: {},
        body: { companyId: String(companyB._id) },
        headers: {},
      }),
    (err) => err.statusCode === 403
  );

  await assert.rejects(
    () =>
      resolveCompanyId({
        user: tenantAdminUser,
        query: {},
        body: {},
        headers: { "x-company-id": "not-an-object-id" },
      }),
    (err) => err.statusCode === 400
  );
});

test("RBAC blocks customer role from /api/erp/dashboard-kpis and /api/erp/document-templates", async () => {
  const kpiRes = await fetch(`${baseUrl}/api/erp/dashboard-kpis`, {
    headers: { Authorization: `Bearer ${customerToken}` },
  });
  assert.equal(kpiRes.status, 403);

  const tplRes = await fetch(`${baseUrl}/api/erp/document-templates`, {
    headers: { Authorization: `Bearer ${customerToken}` },
  });
  assert.equal(tplRes.status, 403);
});

test("HTTP cross-company request with X-Company-Id returns 403", async () => {
  const res = await fetch(`${baseUrl}/api/accounting/accounts`, {
    headers: {
      Authorization: `Bearer ${tenantAdminToken}`,
      "X-Company-Id": String(companyB._id),
    },
  });
  assert.equal(res.status, 403);
});

test("NoSQL injection keys ($gt / dot notation) are rejected with 400", async () => {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: { $ne: "" }, password: "x" }),
  });
  assert.equal(res.status, 400);
  const data = await res.json();
  assert.equal(data.code, "INVALID_INPUT_KEYS");
});

test("CSRF origin check blocks mismatched Origin on cookie-authenticated POST", async () => {
  const res = await fetch(`${baseUrl}/api/auth/logout`, {
    method: "POST",
    headers: {
      Cookie: `${AUTH_COOKIE_NAME}=${tenantAdminToken}`,
      Origin: "https://evil-attacker.example.com",
    },
  });
  assert.equal(res.status, 403);
  const data = await res.json();
  assert.equal(data.code, "CSRF_ORIGIN_MISMATCH");
});

test("Rate limiter sets Retry-After header and returns 429 on excess requests", async () => {
  const limiter = createRateLimiter({ windowMs: 60_000, max: 2, prefix: "test-rl" });
  const makeRes = () => {
    const headers = {};
    return {
      headers,
      statusCode: 200,
      body: null,
      setHeader(k, v) {
        headers[k] = v;
      },
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(payload) {
        this.body = payload;
        return this;
      },
    };
  };

  let passed = 0;
  await limiter({ ip: "10.0.0.1" }, makeRes(), () => { passed += 1; });
  await limiter({ ip: "10.0.0.1" }, makeRes(), () => { passed += 1; });
  const blockedRes = makeRes();
  await limiter({ ip: "10.0.0.1" }, blockedRes, () => { passed += 1; });

  assert.equal(passed, 2);
  assert.equal(blockedRes.statusCode, 429);
  assert.ok(blockedRes.headers["Retry-After"]);
  assert.equal(blockedRes.body.code, "RATE_LIMITED");
});

test("/health does not leak missingEnv names", async () => {
  const res = await fetch(`${baseUrl}/health`);
  const data = await res.json();
  assert.equal("missingEnv" in data, false);
});

test("ETA MOCK_DEV signer is blocked in NODE_ENV=production unless explicitly allowed", async () => {
  const prevEnv = process.env.NODE_ENV;
  const prevAllow = process.env.ALLOW_ETA_MOCK_SIGNER;
  try {
    process.env.NODE_ENV = "production";
    delete process.env.ALLOW_ETA_MOCK_SIGNER;
    await assert.rejects(
      () => signEtaDocument({ test: true }, { signerMode: "MOCK_DEV" }),
      /disabled in production/
    );
  } finally {
    process.env.NODE_ENV = prevEnv;
    if (prevAllow === undefined) delete process.env.ALLOW_ETA_MOCK_SIGNER;
    else process.env.ALLOW_ETA_MOCK_SIGNER = prevAllow;
  }
});

test("Express 5-safe validate middleware stores parsed query in req.validated", () => {
  const schema = z.object({ page: z.coerce.number().int().min(1) }).strict();
  const mw = validate(schema, "query");
  const req = { query: { page: "3" } };
  let nextCalled = false;
  mw(req, { status: () => ({ json: () => {} }) }, () => { nextCalled = true; });
  assert.equal(nextCalled, true);
  assert.deepEqual(req.validated.query, { page: 3 });
});
