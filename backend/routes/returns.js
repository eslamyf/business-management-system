const express = require("express");
const returnController = require("../controllers/returnController");
const { authenticate } = require("../middleware/auth");
const { requirePermission } = require("../middleware/rbac");

const router = express.Router();

router.use(authenticate);

router.get("/", requirePermission("returns.view", "sales.view"), returnController.getAll);
router.post("/", requirePermission("returns.manage", "sales.manage", "pos.use"), returnController.create);

module.exports = router;
