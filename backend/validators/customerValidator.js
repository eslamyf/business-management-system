const AppError = require("../errors/AppError");

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_NAME_LENGTH = 120;
const MAX_EMAIL_LENGTH = 160;
const MAX_PHONE_LENGTH = 30;
const MAX_ADDRESS_LENGTH = 300;

function validateCreateCustomer(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new AppError("Name and email are required", 400, "VALIDATION_ERROR");
  }

  const { name, email, phone, address } = body;

  if (typeof name !== "string" || typeof email !== "string") {
    throw new AppError("Name and email are required", 400, "VALIDATION_ERROR");
  }

  const trimmedName = name.trim();
  const normalizedEmail = email.trim().toLowerCase();

  if (!trimmedName || !normalizedEmail) {
    throw new AppError("Name and email are required", 400, "VALIDATION_ERROR");
  }

  if (trimmedName.length > MAX_NAME_LENGTH) {
    throw new AppError(
      `Name must not exceed ${MAX_NAME_LENGTH} characters`,
      400,
      "VALIDATION_ERROR"
    );
  }

  if (normalizedEmail.length > MAX_EMAIL_LENGTH || !EMAIL_REGEX.test(normalizedEmail)) {
    throw new AppError("Please provide a valid email address", 400, "VALIDATION_ERROR");
  }

  const validated = {
    name: trimmedName,
    email: normalizedEmail,
  };

  if (phone !== undefined) {
    if (typeof phone !== "string" || phone.trim().length > MAX_PHONE_LENGTH) {
      throw new AppError("Invalid phone number", 400, "VALIDATION_ERROR");
    }
    validated.phone = phone.trim();
  }

  if (address !== undefined) {
    if (typeof address !== "string" || address.trim().length > MAX_ADDRESS_LENGTH) {
      throw new AppError("Invalid address", 400, "VALIDATION_ERROR");
    }
    validated.address = address.trim();
  }

  return validated;
}

function validateCustomerId(rawId) {
  const id = Number(rawId);

  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new AppError("Invalid customer ID", 400, "VALIDATION_ERROR");
  }

  return id;
}

module.exports = {
  validateCreateCustomer,
  validateCustomerId,
};
