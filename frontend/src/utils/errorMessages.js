const CODE_MESSAGES_AR = {
  INVALID_CREDENTIALS: "البريد الإلكتروني أو كلمة المرور غير صحيحة.",
  USER_EXISTS: "يوجد حساب مسجل بهذا البريد الإلكتروني بالفعل.",
  UNAUTHORIZED: "يرجى تسجيل الدخول للمتابعة.",
  TOKEN_EXPIRED: "انتهت الجلسة، يرجى تسجيل الدخول مرة أخرى.",
  INVALID_TOKEN: "رمز الجلسة غير صالح، يرجى تسجيل الدخول مجددًا.",
  FORBIDDEN: "ليس لديك صلاحية لتنفيذ هذا الإجراء.",
  INVALID_PASSWORD: "كلمة المرور الحالية غير صحيحة.",
  VALIDATION_ERROR: "يرجى التأكد من صحة البيانات المدخلة.",
  CUSTOMER_NOT_FOUND: "العميل غير موجود.",
  PRODUCT_NOT_FOUND: "المنتج غير موجود.",
  SALE_NOT_FOUND: "فاتورة البيع غير موجودة.",
  PURCHASE_NOT_FOUND: "فاتورة المشتريات غير موجودة.",
  EXPENSE_NOT_FOUND: "المصروف غير موجود.",
  INSUFFICIENT_STOCK: "الكمية المطلوبة أكبر من المخزون المتاح.",
  INVALID_RETURN_QUANTITY: "الكمية المطلوبة للإرجاع غير صالحة.",
  UNBALANCED_JOURNAL: "القيد المحاسبي غير متزن (إجمالي المدين لا يساوي إجمالي الدائن).",
  ACCOUNT_NOT_POSTABLE: "لا يمكن الترحيل على حساب رئيسي (مجموعة)؛ اختر حسابًا فرعيًا.",
  ACCOUNT_INACTIVE: "الحساب المختار غير فعّال.",
  FISCAL_PERIOD_CLOSED: "الفترة المالية مغلقة ولا تسمح بالترحيل.",
  FISCAL_YEAR_CLOSED: "السنة المالية مغلقة ولا تسمح بالترحيل.",
  FISCAL_YEAR_NOT_FOUND: "لا توجد سنة مالية تغطي هذا التاريخ.",
  NOT_FOUND: "المورد المطلوب غير موجود.",
  ACCOUNT_NOT_FOUND: "لا يوجد حساب مسجل بهذا البريد الإلكتروني.",
  INVALID_OTP: "رمز الاستعادة غير صالح أو انتهت مدة صلاحيته.",
  EMAIL_NOT_CONFIGURED: "خدمة البريد غير مهيأة لإرسال رمز الاستعادة. يُرجى ضبط GMAIL_USER وGMAIL_APP_PASSWORD على الخادم.",
};

const MESSAGE_MAP_AR = {
  "Invalid email or password": "البريد الإلكتروني أو كلمة المرور غير صحيحة.",
  "Email and password are required": "البريد الإلكتروني وكلمة المرور مطلوبان.",
  "Name, email, and password are required": "الاسم والبريد الإلكتروني وكلمة المرور مطلوبة.",
  "Please provide a valid email address": "يرجى إدخال بريد إلكتروني صحيح.",
  "Password must be at least 6 characters": "كلمة المرور يجب ألا تقل عن 6 أحرف.",
  "An account with this email already exists": "يوجد حساب مسجل بهذا البريد الإلكتروني بالفعل.",
  "A record with this email already exists": "يوجد سجل مسجل بهذا البريد الإلكتروني بالفعل.",
  "Current password is incorrect": "كلمة المرور الحالية غير صحيحة.",
  "Authentication required": "يرجى تسجيل الدخول للمتابعة.",
  "Session expired. Please log in again.": "انتهت الجلسة، يرجى تسجيل الدخول مرة أخرى.",
  "You do not have permission to perform this action": "ليس لديك صلاحية لتنفيذ هذا الإجراء.",
  "Too many requests, please try again later.": "طلبات كثيرة جدًا، يرجى المحاولة بعد قليل.",
  "Network Error": "تعذر الاتصال بالخادم، تأكد من تشغيل الخادم الخلفي.",
  "Unexpected network error": "حدث خطأ غير متوقع في الاتصال بالخادم.",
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
    return "تعذر الاتصال بالخادم، تأكد من تشغيل الخادم الخلفي.";
  }

  if (raw.toLowerCase().includes("already exists")) {
    return "هذه البيانات مسجلة بالفعل في النظام.";
  }

  if (raw.toLowerCase().includes("exceeds available stock")) {
    return "الكمية المطلوبة أكبر من المخزون المتاح.";
  }

  return fallbackAr;
}
