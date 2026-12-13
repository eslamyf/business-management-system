const express = require("express");
const productController = require("../controllers/productController");
const { authenticate } = require("../middleware/auth");
const { requirePermission } = require("../middleware/rbac");

const router = express.Router();

router.use(authenticate);

router.get("/", requirePermission("inventory.view", "sales.view", "portal.view"), productController.getAll);
router.get("/:id", requirePermission("inventory.view", "sales.view", "portal.view"), productController.getById);
router.post("/", requirePermission("inventory.manage"), productController.create);
router.put("/:id", requirePermission("inventory.manage"), productController.update);
router.delete("/:id", requirePermission("inventory.manage"), productController.remove);

module.exports = router;
