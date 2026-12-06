const express = require("express");
const productController = require("../controllers/productController");
const { authenticate, authorize } = require("../middleware/auth");

const router = express.Router();

router.use(authenticate);

router.get("/", productController.getAll);
router.get("/:id", productController.getById);
router.post("/", productController.create);
router.put("/:id", productController.update);
router.delete("/:id", authorize("admin", "manager"), productController.remove);

module.exports = router;
