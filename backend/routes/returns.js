const express = require("express");
const returnController = require("../controllers/returnController");
const { authenticate } = require("../middleware/auth");

const router = express.Router();

router.use(authenticate);

router.get("/", returnController.getAll);
router.post("/", returnController.create);

module.exports = router;
