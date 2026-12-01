
const express = require("express");

const router = express.Router();

// Temporary customers data
let customers = [
  {
    id: 1,
    name: "Ahmed",
    email: "ahmed@gmail.com"
  },
  {
    id: 2,
    name: "Mohamed",
    email: "mohamed@gmail.com"
  },
  {
    id: 3,
    name: "Ali",
    email: "ali@gmail.com"
  }
];

// GET all customers
router.get("/", (req, res) => {
  res.json(customers);
});

// ADD customer
router.post("/", (req, res) => {
  const { name, email } = req.body;

  if (!name || !email) {
    return res.status(400).json({
      message: "Name and email are required"
    });
  }

  const newCustomer = {
    id: Date.now(),
    name,
    email
  };

  customers.push(newCustomer);

  res.status(201).json({
    message: "Customer added successfully",
    customer: newCustomer
  });
});

// DELETE customer
router.delete("/:id", (req, res) => {
  const id = Number(req.params.id);

  const customerExists = customers.some(
    customer => customer.id === id
  );

  if (!customerExists) {
    return res.status(404).json({
      message: "Customer not found"
    });
  }

  customers = customers.filter(
    customer => customer.id !== id
  );

  res.json({
    message: "Customer deleted successfully"
  });
});

module.exports = router;
