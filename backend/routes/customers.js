const express = require("express");
const customerController = require("../controllers/customerController");
const { authenticate, authorize } = require("../middleware/auth");

const router = express.Router();

router.use(authenticate);

router.get("/", customerController.getAll);
router.get("/:id", customerController.getById);
router.post("/", customerController.create);
router.put("/:id", customerController.update);
router.delete("/:id", authorize("admin", "manager"), customerController.remove);

module.exports = router;
