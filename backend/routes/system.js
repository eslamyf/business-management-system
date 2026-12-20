const express = require("express");
const systemController = require("../controllers/systemController");
const { authenticate } = require("../middleware/auth");
const { requirePermission } = require("../middleware/rbac");

const router = express.Router();

router.use(authenticate);

router.get("/bootstrap", systemController.getBootstrap);
router.get("/settings", systemController.getSettings);
router.put("/settings", requirePermission("settings.company.manage"), systemController.updateSettings);
router.get("/notifications", systemController.getNotifications);
router.get("/search", systemController.globalSearch);

module.exports = router;
