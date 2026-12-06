const StockMovement = require("../models/StockMovement");

async function getAll(req, res, next) {
  try {
    const filter = {};
    if (req.query.type && ["IN", "OUT", "ADJUSTMENT"].includes(req.query.type)) {
      filter.type = req.query.type;
    }
    if (req.query.productId && req.query.productId !== "ALL") {
      filter.productId = req.query.productId;
    }
    if (req.query.startDate || req.query.endDate) {
      filter.date = {};
      if (req.query.startDate) filter.date.$gte = req.query.startDate;
      if (req.query.endDate) filter.date.$lte = req.query.endDate;
    }

    const movements = await StockMovement.find(filter).sort({ date: -1, createdAt: -1 });
    return res.json(movements);
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  getAll,
};
