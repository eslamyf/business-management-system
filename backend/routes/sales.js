const express = require("express");
const saleController = require("../controllers/saleController");
const { authenticate } = require("../middleware/auth");
const { requirePermission } = require("../middleware/rbac");

const router = express.Router();

router.use(authenticate);

router.get("/", requirePermission("sales.view"), saleController.getAll);
router.post("/", requirePermission("sales.manage", "pos.use"), saleController.create);
router.put("/:id", requirePermission("sales.manage"), saleController.update);
router.delete("/:id", requirePermission("org.roles.manage", "settings.company.manage"), saleController.remove);

module.exports = router;
