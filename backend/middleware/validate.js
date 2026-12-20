/**
 * Express 5-safe Zod validation middleware.
 * Note: `req.query` is read-only in Express 5, so validated data is stored under
 * `req.validated[source]` instead of mutating `req.query` directly.
 */
function validate(schema, source = "body") {
  return (req, res, next) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      const flattened = result.error.flatten();
      return res.status(400).json({
        message: "البيانات المدخلة غير صالحة، يرجى المراجعة والمحاولة مرة أخرى.",
        code: "VALIDATION_ERROR",
        errors: flattened.fieldErrors,
      });
    }
    if (!req.validated) {
      req.validated = {};
    }
    req.validated[source] = result.data;
    return next();
  };
}

module.exports = { validate };
