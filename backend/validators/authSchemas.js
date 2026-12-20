const { z } = require("zod");

const emailField = z
  .string({ required_error: "البريد الإلكتروني مطلوب." })
  .trim()
  .toLowerCase()
  .email("يرجى إدخال بريد إلكتروني صحيح.")
  .max(160, "البريد الإلكتروني طويل جداً.");

const loginSchema = z
  .object({
    email: emailField,
    password: z.string({ required_error: "كلمة المرور مطلوبة." }).min(1, "كلمة المرور مطلوبة."),
    rememberMe: z.boolean().optional(),
  })
  .strict();

const registerSchema = z.object({
  name: z
    .string({ required_error: "الاسم مطلوب." })
    .trim()
    .min(2, "الاسم يجب أن يكون حرفين على الأقل.")
    .max(120, "الاسم لا يمكن أن يتجاوز 120 حرفاً."),
  email: emailField,
  password: z
    .string({ required_error: "كلمة المرور مطلوبة." })
    .min(6, "كلمة المرور يجب أن تكون 6 أحرف على الأقل.")
    .max(128, "كلمة المرور طويلة جداً."),
  phone: z.string().trim().max(30).optional(),
  address: z.string().trim().max(300).optional(),
});

const forgotPasswordSchema = z
  .object({
    email: emailField,
  })
  .strict();

const resetPasswordSchema = z
  .object({
    email: emailField,
    code: z
      .string({ required_error: "رمز الاستعادة مطلوب." })
      .trim()
      .regex(/^\d{6}$/, "رمز الاستعادة يجب أن يتكون من 6 أرقام."),
    password: z
      .string({ required_error: "كلمة المرور الجديدة مطلوبة." })
      .min(6, "كلمة المرور يجب أن تكون 6 أحرف على الأقل.")
      .max(128, "كلمة المرور طويلة جداً."),
  })
  .strict();

module.exports = {
  loginSchema,
  registerSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
};
