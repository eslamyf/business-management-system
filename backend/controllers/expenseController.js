const Expense = require("../models/Expense");
const AppError = require("../errors/AppError");
const { assertObjectId, getTodayDate } = require("../utils/helpers");

const VALID_CATEGORIES = ["rent", "salaries", "utilities", "transport", "marketing", "maintenance", "other"];
const VALID_PAYMENT_METHODS = ["Cash", "Card", "Bank Transfer"];

async function getAll(req, res, next) {
  try {
    const expenses = await Expense.find().sort({ date: -1, createdAt: -1 });
    return res.json(expenses);
  } catch (error) {
    return next(error);
  }
}

async function create(req, res, next) {
  try {
    const { title, category = "other", amount: rawAmount, date, paymentMethod = "Cash", notes = "" } = req.body || {};
    const trimmedTitle = typeof title === "string" ? title.trim() : "";
    const amount = Number(rawAmount);

    if (!trimmedTitle || !Number.isFinite(amount) || amount <= 0) {
      throw new AppError("Please enter a valid title and positive amount", 400, "VALIDATION_ERROR");
    }

    const expense = await Expense.create({
      title: trimmedTitle,
      category: VALID_CATEGORIES.includes(category) ? category : "other",
      amount,
      date: typeof date === "string" && date.trim() ? date.trim() : getTodayDate(),
      paymentMethod: VALID_PAYMENT_METHODS.includes(paymentMethod) ? paymentMethod : "Cash",
      notes: String(notes || "").trim(),
      createdBy: req.user?._id,
    });

    return res.status(201).json({
      message: "Expense recorded successfully",
      expense,
    });
  } catch (error) {
    return next(error);
  }
}

async function update(req, res, next) {
  try {
    assertObjectId(req.params.id, "expense ID");
    const expense = await Expense.findById(req.params.id);
    if (!expense) throw new AppError("Expense not found", 404, "EXPENSE_NOT_FOUND");

    const { title, category, amount: rawAmount, date, paymentMethod, notes } = req.body || {};

    if (title !== undefined) {
      if (typeof title !== "string" || !title.trim()) {
        throw new AppError("Expense title is required", 400, "VALIDATION_ERROR");
      }
      expense.title = title.trim();
    }

    if (category !== undefined && VALID_CATEGORIES.includes(category)) {
      expense.category = category;
    }

    if (rawAmount !== undefined) {
      const amount = Number(rawAmount);
      if (!Number.isFinite(amount) || amount <= 0) {
        throw new AppError("Amount must be greater than zero", 400, "VALIDATION_ERROR");
      }
      expense.amount = amount;
    }

    if (typeof date === "string" && date.trim()) expense.date = date.trim();
    if (paymentMethod !== undefined && VALID_PAYMENT_METHODS.includes(paymentMethod)) {
      expense.paymentMethod = paymentMethod;
    }
    if (notes !== undefined) expense.notes = String(notes).trim();

    await expense.save();

    return res.json({
      message: "Expense updated successfully",
      expense,
    });
  } catch (error) {
    return next(error);
  }
}

async function remove(req, res, next) {
  try {
    assertObjectId(req.params.id, "expense ID");
    const expense = await Expense.findByIdAndDelete(req.params.id);
    if (!expense) throw new AppError("Expense not found", 404, "EXPENSE_NOT_FOUND");

    return res.json({ message: "Expense deleted successfully" });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  getAll,
  create,
  update,
  remove,
};
