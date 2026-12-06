const mongoose = require("mongoose");
const AppError = require("../errors/AppError");

function getTodayDate() {
  return new Date().toLocaleDateString("en-CA");
}

function assertObjectId(id, label = "ID") {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(`Invalid ${label}`, 400, "INVALID_ID");
  }
  return id;
}

module.exports = {
  getTodayDate,
  assertObjectId,
};
