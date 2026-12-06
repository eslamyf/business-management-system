const express = require("express");
const systemController = require("../controllers/systemController");
const { authenticate, authorize } = require("../middleware/auth");

const router = express.Router();

router.use(authenticate);

router.get("/bootstrap", systemController.getBootstrap);
router.get("/settings", systemController.getSettings);
router.put("/settings", authorize("admin", "manager"), systemController.updateSettings);
router.get("/notifications", systemController.getNotifications);
router.get("/search", systemController.globalSearch);

module.exports = router;
