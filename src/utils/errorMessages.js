const CODE_MESSAGES_AR = {
  INVALID_CREDENTIALS: "الإيميل أو كلمة المرور غلط.",
  USER_EXISTS: "في حساب متسجل بالإيميل ده قبل كده.",
  UNAUTHORIZED: "لازم تسجل دخول الأول عشان تكمل.",
  TOKEN_EXPIRED: "الجلسة خلصت، لو سمحت سجل دخول تاني.",
  INVALID_TOKEN: "الجلسة مش صالحة، سجل دخول من جديد.",
  FORBIDDEN: "معندكش صلاحية تعمل الخطوة دي.",
  INVALID_PASSWORD: "كلمة المرور الحالية غلط.",
  VALIDATION_ERROR: "اتأكد من البيانات اللي دخلتها.",
  CUSTOMER_NOT_FOUND: "العميل ده مش موجود.",
  PRODUCT_NOT_FOUND: "الصنف ده مش موجود.",
  SALE_NOT_FOUND: "فاتورة البيع مش موجودة.",
  PURCHASE_NOT_FOUND: "فاتورة الشراء مش موجودة.",
  EXPENSE_NOT_FOUND: "المصروف ده مش موجود.",
  INSUFFICIENT_STOCK: "الكمية المطلوبة أكبر من اللي موجود في المخزن.",
  INVALID_RETURN_QUANTITY: "الكمية اللي عايز ترجعها مش مظبوطة.",
  NOT_FOUND: "الحاجة اللي بتدور عليها مش موجودة.",
};

const MESSAGE_MAP_AR = {
  "Invalid email or password": "الإيميل أو كلمة المرور غلط.",
  "Email and password are required": "لازم تكتب الإيميل وكلمة المرور.",
  "Name, email, and password are required": "لازم تكتب الاسم والإيميل وكلمة المرور.",
  "Please provide a valid email address": "لو سمحت اكتب إيميل صحيح.",
  "Password must be at least 6 characters": "كلمة المرور لازم تكون 6 حروف أو أكتر.",
  "An account with this email already exists": "في حساب متسجل بالإيميل ده قبل كده.",
  "A record with this email already exists": "البيانات دي متسجلة بالإيميل ده قبل كده.",
  "Current password is incorrect": "كلمة المرور الحالية غلط.",
  "Authentication required": "لازم تسجل دخول الأول.",
  "Session expired. Please log in again.": "الجلسة خلصت، سجل دخول تاني.",
  "You do not have permission to perform this action": "معندكش صلاحية تعمل الخطوة دي.",
  "Too many requests, please try again later.": "في طلبات كتير ورا بعض، جرب تاني بعد شوية.",
  "Network Error": "مفيش اتصال بالسيرفر، اتأكد إنه شغال.",
  "Unexpected network error": "حصلت مشكلة في الاتصال بالسيرفر.",
};

/**
 * Returns a clean localized error message in Arabic or English.
 */
export function getLocalizedError(err, isArabic, fallbackAr = "حدث خطأ غير متوقع.", fallbackEn = "Something went wrong.") {
  if (!isArabic) {
    return err?.message || fallbackEn;
  }

  if (err?.code && CODE_MESSAGES_AR[err.code]) {
    return CODE_MESSAGES_AR[err.code];
  }

  const raw = err?.message || "";
  if (MESSAGE_MAP_AR[raw]) {
    return MESSAGE_MAP_AR[raw];
  }

  if (raw.toLowerCase().includes("network") || raw.toLowerCase().includes("timeout")) {
    return "مفيش اتصال بالسيرفر، اتأكد إنه شغال.";
  }

  if (raw.toLowerCase().includes("already exists")) {
    return "البيانات دي متسجلة قبل كده.";
  }

  if (raw.toLowerCase().includes("exceeds available stock")) {
    return "الكمية المطلوبة أكبر من اللي موجود في المخزن.";
  }

  return fallbackAr;
}
