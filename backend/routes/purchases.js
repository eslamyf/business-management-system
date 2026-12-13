const express = require("express");
const purchaseController = require("../controllers/purchaseController");
const { authenticate } = require("../middleware/auth");
const { requirePermission } = require("../middleware/rbac");

const router = express.Router();

router.use(authenticate);

router.get("/", requirePermission("purchases.view"), purchaseController.getAll);
router.post("/", requirePermission("purchases.manage"), purchaseController.create);
router.put("/:id", requirePermission("purchases.manage"), purchaseController.update);
router.delete("/:id", requirePermission("purchases.manage"), purchaseController.remove);

module.exports = router;
