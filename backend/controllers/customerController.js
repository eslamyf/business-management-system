const Customer = require("../models/Customer");
const Sale = require("../models/Sale");
const AppError = require("../errors/AppError");
const { validateCreateCustomer } = require("../validators/customerValidator");
const { assertObjectId } = require("../utils/helpers");

async function getAll(req, res, next) {
  try {
    const filter = {};
    if (req.query.status && ["Active", "Inactive"].includes(req.query.status)) {
      filter.status = req.query.status;
    }

    const customers = await Customer.find(filter).sort({ createdAt: -1 });
    return res.json(customers);
  } catch (error) {
    return next(error);
  }
}

async function getById(req, res, next) {
  try {
    assertObjectId(req.params.id, "customer ID");
    const customer = await Customer.findById(req.params.id);

    if (!customer) {
      throw new AppError("Customer not found", 404, "CUSTOMER_NOT_FOUND");
    }

    const sales = await Sale.find({ customerId: customer._id }).sort({ createdAt: -1 });
    let totalSpent = 0;
    let paidAmount = 0;
    let pendingAmount = 0;

    for (const sale of sales) {
      const amt = Number(sale.amount || 0);
      totalSpent += amt;
      if (sale.status === "Paid") paidAmount += amt;
      else pendingAmount += amt;
    }

    const stats = {
      invoiceCount: sales.length,
      totalSpent,
      paidAmount,
      pendingAmount,
      lastOrderDate: sales[0]?.date || null,
    };

    return res.json({
      ...customer.toJSON(),
      stats,
      recentSales: sales.slice(0, 20),
    });
  } catch (error) {
    return next(error);
  }
}

async function create(req, res, next) {
  try {
    const validated = validateCreateCustomer(req.body);

    const customer = await Customer.create({
      ...validated,
      status: req.body.status === "Inactive" ? "Inactive" : "Active",
      createdBy: req.user?._id,
    });

    return res.status(201).json({
      message: "Customer added successfully",
      customer,
    });
  } catch (error) {
    return next(error);
  }
}

async function update(req, res, next) {
  try {
    assertObjectId(req.params.id, "customer ID");
    const customer = await Customer.findById(req.params.id);

    if (!customer) {
      throw new AppError("Customer not found", 404, "CUSTOMER_NOT_FOUND");
    }

    const { name, email, phone, address, status } = req.body || {};

    if (name !== undefined) {
      if (typeof name !== "string" || !name.trim()) {
        throw new AppError("Customer name is required", 400, "VALIDATION_ERROR");
      }
      customer.name = name.trim();
    }

    if (email !== undefined) {
      if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        throw new AppError("Please provide a valid email address", 400, "VALIDATION_ERROR");
      }
      customer.email = email.trim().toLowerCase();
    }

    if (phone !== undefined) customer.phone = String(phone).trim();
    if (address !== undefined) customer.address = String(address).trim();
    if (status === "Active" || status === "Inactive") customer.status = status;

    await customer.save();

    return res.json({
      message: "Customer updated successfully",
      customer,
    });
  } catch (error) {
    return next(error);
  }
}

async function remove(req, res, next) {
  try {
    assertObjectId(req.params.id, "customer ID");
    const customer = await Customer.findByIdAndDelete(req.params.id);

    if (!customer) {
      throw new AppError("Customer not found", 404, "CUSTOMER_NOT_FOUND");
    }

    return res.json({
      message: "Customer deleted successfully",
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  getAll,
  getById,
  create,
  update,
  remove,
};
