const express = require("express");
const stockMovementController = require("../controllers/stockMovementController");
const { authenticate } = require("../middleware/auth");
const { requirePermission } = require("../middleware/rbac");

const router = express.Router();

router.use(authenticate);

router.get("/", requirePermission("inventory.view"), stockMovementController.getAll);

module.exports = router;
