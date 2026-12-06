const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { createCustomerRepository } = require("../repositories/customerRepository");
const { createCustomerService } = require("../services/customerService");
const {
  validateCreateCustomer,
  validateCustomerId,
} = require("../validators/customerValidator");
const createRateLimiter = require("../middleware/rateLimiter");
const { errorHandler } = require("../middleware/errorHandler");
const AppError = require("../errors/AppError");

describe("Backend customer validator", () => {
  it("accepts valid customer payload and normalizes fields", () => {
    const result = validateCreateCustomer({
      name: "  Ahmed Ali  ",
      email: "  AHMED@Example.COM ",
    });

    assert.deepEqual(result, {
      name: "Ahmed Ali",
      email: "ahmed@example.com",
    });
  });

  it("rejects missing or invalid email/name", () => {
    assert.throws(() => validateCreateCustomer({ name: "", email: "a@b.com" }), AppError);
    assert.throws(() => validateCreateCustomer({ name: "Ahmed", email: "not-an-email" }), AppError);
    assert.throws(() => validateCreateCustomer(null), AppError);
  });

  it("validates positive integer IDs", () => {
    assert.equal(validateCustomerId("42"), 42);
    assert.throws(() => validateCustomerId("abc"), AppError);
    assert.throws(() => validateCustomerId("-5"), AppError);
    assert.throws(() => validateCustomerId("0"), AppError);
  });
});

describe("Backend customer service & repository", () => {
  it("lists, creates, fetches, and deletes customers with defensive copies", () => {
    const repo = createCustomerRepository();
    const service = createCustomerService(repo);

    const initial = service.listCustomers();
    assert.equal(initial.length, 3);

    // Mutating returned array/item must not mutate internal repository state
    initial[0].name = "MUTATED";
    assert.equal(service.getCustomerById(1).name, "Ahmed");

    const created = service.createCustomer({
      name: "Nour",
      email: "nour@example.com",
    });
    assert.ok(created.id > 0);
    assert.equal(created.email, "nour@example.com");
    assert.equal(service.listCustomers().length, 4);

    // Duplicate email rejected with 409
    assert.throws(
      () => service.createCustomer({ name: "Nour 2", email: "NOUR@example.com" }),
      (err) => err instanceof AppError && err.statusCode === 409
    );

    // Delete existing customer
    assert.equal(service.deleteCustomer(created.id), true);
    assert.equal(service.listCustomers().length, 3);

    // Deleting non-existent customer throws 404
    assert.throws(
      () => service.deleteCustomer(created.id),
      (err) => err instanceof AppError && err.statusCode === 404
    );
  });
});

describe("Backend security middlewares", () => {
  it("rateLimiter blocks requests exceeding max within window", () => {
    const limiter = createRateLimiter({ windowMs: 10_000, max: 2 });
    const req = { ip: "127.0.0.1" };

    let nextCalls = 0;
    let lastStatus = null;
    const makeRes = () => ({
      headers: {},
      setHeader(k, v) {
        this.headers[k] = v;
      },
      status(code) {
        lastStatus = code;
        return { json: (body) => ({ code, body }) };
      },
    });

    limiter(req, makeRes(), () => { nextCalls += 1; });
    limiter(req, makeRes(), () => { nextCalls += 1; });
    limiter(req, makeRes(), () => { nextCalls += 1; });

    assert.equal(nextCalls, 2);
    assert.equal(lastStatus, 429);
  });

  it("errorHandler maps malformed JSON to 400 and AppError to its statusCode", () => {
    let capturedStatus = null;
    let capturedBody = null;
    const res = {
      status(code) {
        capturedStatus = code;
        return {
          json(body) {
            capturedBody = body;
          },
        };
      },
    };

    errorHandler({ type: "entity.parse.failed" }, {}, res, () => {});
    assert.equal(capturedStatus, 400);
    assert.equal(capturedBody.message, "Invalid JSON payload");

    errorHandler(new AppError("Customer not found", 404), {}, res, () => {});
    assert.equal(capturedStatus, 404);
    assert.equal(capturedBody.message, "Customer not found");
  });
});
