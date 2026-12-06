const express = require("express");
const saleController = require("../controllers/saleController");
const { authenticate, authorize } = require("../middleware/auth");

const router = express.Router();

router.use(authenticate);

router.get("/", saleController.getAll);
router.post("/", saleController.create);
router.put("/:id", saleController.update);
router.delete("/:id", authorize("admin", "manager"), saleController.remove);

module.exports = router;
