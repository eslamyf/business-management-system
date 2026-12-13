const express = require("express");
const expenseController = require("../controllers/expenseController");
const { authenticate } = require("../middleware/auth");
const { requirePermission } = require("../middleware/rbac");

const router = express.Router();

router.use(authenticate);

router.get("/", requirePermission("expenses.view", "treasury.vouchers.view"), expenseController.getAll);
router.post("/", requirePermission("expenses.manage", "treasury.vouchers.create"), expenseController.create);
router.put("/:id", requirePermission("expenses.manage", "treasury.vouchers.create"), expenseController.update);
router.delete("/:id", requirePermission("expenses.manage", "treasury.vouchers.post"), expenseController.remove);

module.exports = router;
