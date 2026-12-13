const express = require("express");
const customerController = require("../controllers/customerController");
const { authenticate } = require("../middleware/auth");
const { requirePermission } = require("../middleware/rbac");

const router = express.Router();

router.use(authenticate);

router.get("/", requirePermission("customers.view", "sales.view"), customerController.getAll);
router.get("/:id", requirePermission("customers.view", "sales.view"), customerController.getById);
router.post("/", requirePermission("customers.manage", "sales.manage"), customerController.create);
router.put("/:id", requirePermission("customers.manage", "sales.manage"), customerController.update);
router.delete("/:id", requirePermission("org.roles.manage", "settings.company.manage"), customerController.remove);

module.exports = router;
