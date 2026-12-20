const mongoose = require("mongoose");

/**
 * Runs an async operation inside a MongoDB transaction when supported (Atlas / replica set).
 * Falls back cleanly to non-transactional execution on standalone local MongoDB instances
 * used in automated tests.
 */
async function withTransaction(fn) {
  let session = null;
  try {
    session = await mongoose.startSession();
    let result;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } catch (err) {
    const isUnsupported =
      err?.code === 20 ||
      /Transaction numbers are only allowed on a replica set member or mongos/i.test(err?.message || "") ||
      /does not support retryable writes/i.test(err?.message || "");
    if (isUnsupported) {
      return fn(null);
    }
    throw err;
  } finally {
    if (session) {
      await session.endSession().catch(() => {});
    }
  }
}

module.exports = { withTransaction };
