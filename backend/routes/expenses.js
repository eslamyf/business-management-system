const express = require("express");
const expenseController = require("../controllers/expenseController");
const { authenticate, authorize } = require("../middleware/auth");

const router = express.Router();

router.use(authenticate);

router.get("/", expenseController.getAll);
router.post("/", expenseController.create);
router.put("/:id", expenseController.update);
router.delete("/:id", authorize("admin", "manager"), expenseController.remove);

module.exports = router;
