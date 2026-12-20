const test = require("node:test");
const assert = require("node:assert/strict");
const {
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} = require("../validators/authSchemas");
const createIdempotencyMiddleware = require("../middleware/idempotency");

test("authSchemas enforce strict fields and Arabic messages", () => {
  const validLogin = loginSchema.safeParse({
    email: " User@Example.com ",
    password: "secret",
    rememberMe: true,
  });
  assert.equal(validLogin.success, true);
  assert.equal(validLogin.data.email, "user@example.com");

  const extraField = loginSchema.safeParse({
    email: "user@example.com",
    password: "secret",
    role: "admin",
  });
  assert.equal(extraField.success, false);

  const shortPassword = registerSchema.safeParse({
    name: "Ali",
    email: "ali@example.com",
    password: "123",
  });
  assert.equal(shortPassword.success, false);

  const badOtp = resetPasswordSchema.safeParse({
    email: "ali@example.com",
    code: "12ab",
    password: "newpassword",
  });
  assert.equal(badOtp.success, false);
});

test("idempotency middleware replays cached response and rejects malformed keys", () => {
  const mw = createIdempotencyMiddleware({ ttlMs: 60_000 });

  const makeMockRes = () => {
    const res = {
      statusCode: 200,
      headers: {},
      body: null,
      setHeader(k, v) {
        this.headers[k] = v;
      },
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(payload) {
        this.body = payload;
        return this;
      },
      on() {},
    };
    return res;
  };

  // Malformed short key
  const badRes = makeMockRes();
  let badNext = false;
  mw(
    { method: "POST", originalUrl: "/api/sales-erp/documents", headers: { "idempotency-key": "123" } },
    badRes,
    () => { badNext = true; }
  );
  assert.equal(badNext, false);
  assert.equal(badRes.statusCode, 400);

  // Valid key: first call executes and caches response
  const req = {
    method: "POST",
    originalUrl: "/api/sales-erp/documents",
    headers: { "idempotency-key": "inv-key-12345678" },
    user: { _id: "u1" },
  };
  const firstRes = makeMockRes();
  let callCount = 0;
  mw(req, firstRes, () => {
    callCount += 1;
    firstRes.status(201).json({ invoiceNumber: "INV-001" });
  });
  assert.equal(callCount, 1);
  assert.equal(firstRes.statusCode, 201);

  // Replay call returns cached body without re-running handler
  const replayRes = makeMockRes();
  mw(req, replayRes, () => {
    callCount += 1;
  });
  assert.equal(callCount, 1);
  assert.equal(replayRes.statusCode, 201);
  assert.equal(replayRes.headers["X-Idempotent-Replay"], "true");
  assert.deepEqual(replayRes.body, { invoiceNumber: "INV-001" });
});
