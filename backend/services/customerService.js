const AppError = require("../errors/AppError");
const { defaultCustomerRepository } = require("../repositories/customerRepository");
const {
  validateCreateCustomer,
  validateCustomerId,
} = require("../validators/customerValidator");

function createCustomerService(repository = defaultCustomerRepository) {
  return {
    listCustomers() {
      return repository.findAll();
    },

    getCustomerById(rawId) {
      const id = validateCustomerId(rawId);
      const customer = repository.findById(id);

      if (!customer) {
        throw new AppError("Customer not found", 404, "CUSTOMER_NOT_FOUND");
      }

      return customer;
    },

    createCustomer(payload) {
      const data = validateCreateCustomer(payload);
      const existing = repository.findByEmail(data.email);

      if (existing) {
        throw new AppError(
          "A customer with this email already exists",
          409,
          "CUSTOMER_EXISTS"
        );
      }

      return repository.create(data);
    },

    deleteCustomer(rawId) {
      const id = validateCustomerId(rawId);
      const deleted = repository.deleteById(id);

      if (!deleted) {
        throw new AppError("Customer not found", 404, "CUSTOMER_NOT_FOUND");
      }

      return true;
    },
  };
}

module.exports = {
  createCustomerService,
  defaultCustomerService: createCustomerService(),
};
