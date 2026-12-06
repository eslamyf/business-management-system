const express = require("express");
const stockMovementController = require("../controllers/stockMovementController");
const { authenticate } = require("../middleware/auth");

const router = express.Router();

router.use(authenticate);

router.get("/", stockMovementController.getAll);

module.exports = router;
