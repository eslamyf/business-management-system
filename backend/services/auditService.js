const AuditLog = require("../models/AuditLog");

async function logAudit({
  companyId = null,
  branchId = null,
  user = null,
  action,
  entityType,
  entityId = "",
  entityNumber = "",
  before = null,
  after = null,
  metadata = null,
  ipAddress = "",
}) {
  return AuditLog.create({
    companyId,
    branchId,
    userId: user?._id || user?.id || null,
    userName: user?.name || "System",
    userRole: user?.role || "system",
    action: String(action).toUpperCase(),
    entityType,
    entityId: entityId ? String(entityId) : "",
    entityNumber: entityNumber ? String(entityNumber) : "",
    before,
    after,
    metadata,
    ipAddress,
  });
}

module.exports = {
  logAudit,
};
