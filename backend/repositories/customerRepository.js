const INITIAL_CUSTOMERS = [
  { id: 1, name: "Ahmed", email: "ahmed@gmail.com" },
  { id: 2, name: "Mohamed", email: "mohamed@gmail.com" },
  { id: 3, name: "Ali", email: "ali@gmail.com" },
];

/**
 * In-memory customer repository.
 * Isolated behind a repository interface so replacing storage with PostgreSQL (`pg`)
 * requires changes only in this module.
 */
function createCustomerRepository(seed = INITIAL_CUSTOMERS) {
  let customers = seed.map((item) => ({ ...item }));
  let lastId = 0;

  function nextId() {
    const now = Date.now();
    lastId = now > lastId ? now : lastId + 1;
    return lastId;
  }

  return {
    findAll() {
      return customers.map((customer) => ({ ...customer }));
    },

    findById(id) {
      const found = customers.find((customer) => customer.id === id);
      return found ? { ...found } : null;
    },

    findByEmail(email) {
      const normalized = email.toLowerCase();
      const found = customers.find(
        (customer) => customer.email.toLowerCase() === normalized
      );
      return found ? { ...found } : null;
    },

    create(customerData) {
      const newCustomer = {
        id: nextId(),
        ...customerData,
      };
      customers.push(newCustomer);
      return { ...newCustomer };
    },

    deleteById(id) {
      const index = customers.findIndex((customer) => customer.id === id);
      if (index === -1) return false;
      customers.splice(index, 1);
      return true;
    },
  };
}

module.exports = {
  createCustomerRepository,
  defaultCustomerRepository: createCustomerRepository(),
};
