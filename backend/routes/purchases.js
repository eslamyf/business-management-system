const express = require("express");
const purchaseController = require("../controllers/purchaseController");
const { authenticate, authorize } = require("../middleware/auth");

const router = express.Router();

router.use(authenticate);

router.get("/", purchaseController.getAll);
router.post("/", purchaseController.create);
router.put("/:id", purchaseController.update);
router.delete("/:id", authorize("admin", "manager"), purchaseController.remove);

module.exports = router;
