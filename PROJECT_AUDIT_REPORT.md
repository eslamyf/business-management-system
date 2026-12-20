# تقرير المراجعة الهندسية الشاملة وخطة إعادة الهيكلة — مشروع ميزان (Mizan / NEXORA ERP)

> **تاريخ المراجعة:** ديسمبر 2026  
> **النطاق:** تحليل كامل للواجهة الأمامية (`frontend/`)، الخلفية (`backend/`)، إعدادات النشر (`vercel.json`)، الأمان، الأداء، الجودة المعمارية، والاختبارات.  
> **المرجع البرمجي (Commit):** `7ac11c8` على فرع `main`  
> **المستودع:** `https://github.com/eslamyf/business-management-system`  
> **رابط الإنتاج:** `https://business-manager-nine-theta.vercel.app`

---

## 1. الملخص التنفيذي وتقييم الحالة العامة

نظام **ميزان (Mizan / NEXORA)** هو نظام ERP ومحاسبة ومخازن مصري متكامل مبني بتقنية **MERN** (MongoDB Atlas + Express 5 + React 19 + Vite 8)، ثنائي اللغة (**عربي RTL / إنجليزي LTR**)، ومنشور على **Vercel Services** كمشروع متعدد الخدمات (`app` + `backend`).

### بطاقة التقييم الهندسي (Scorecard)

| المحور | التقييم | الحالة | ملاحظات رئيسية |
| :--- | :---: | :---: | :--- |
| **الوظائف ونطاق العمل (Functional Scope)** | **8.5 / 10** | ممتاز | يغطي نواة المحاسبة المصرية (EAS)، الخزينة، المبيعات والمشتريات، الضرائب وETA، الموارد البشرية، الأصول، المقاولات، وبوابة العميل. |
| **الأمان (Security)** | **6.8 / 10** | جيد مع ثغرات يجب إغلاقها | المصادقة بـ `HttpOnly Cookie` ممتازة ولا توجد أسرار في المتصفح أو Git، لكن هناك ثغرة عزل شركات (`resolveCompanyId`)، مسارين بدون `requirePermission`، غياب `trust proxy`، وغياب Rate Limiter مخصص لمسارات الدخول. |
| **الأداء (Performance)** | **7.8 / 10** | تحسن كبير حديثاً | تم تفعيل بناء React الإنتاجي (-49% من حجم `react-vendor`)، إضافة Deduplication + Memory Cache للـ GET، وتوازي استعلامات التقارير. المتبقي: إزالة Font Awesome CDN (~203 KB). |
| **الهيكل المعماري وقابلية الصيانة (Architecture)** | **6.0 / 10** | يحتاج إعادة هيكلة تدريجية | وجود نموذجين متوازيين (Legacy CRUD + Full ERP)، وملفات ضخمة جداً (`App.css` بـ 5,148 سطر، وخدمات/صفحات بين 540–1,445 سطر). |
| **الاختبارات والجودة (Testing & QA)** | **5.5 / 10** | مقبول في الخلفية / ضعيف في الواجهة | `40/40` اختبار خلفية ناجح، مقابل ملف اختبار واحد فقط (`6` اختبارات) في الواجهة الأمامية، وغياب اختبارات الأمان وE2E وCI. |

---

## 2. تفاصيل المشروع والتقنيات والهيكل الحالي

### 2.1 التقنيات الأساسية (Tech Stack)

- **الواجهة الأمامية (`frontend/`):** React 19 + Vite 8 + React Router + Axios + `lucide-react` + خط Cairo / Font Awesome CDN.
- **الواجهة الخلفية (`backend/`):** Node.js + Express 5 + Mongoose (MongoDB Atlas) + `helmet` + `cors` + `zod` (مثبّت في `package.json` وغير مفعّل بشكل شامل) + AES-256-GCM لتشفير بيانات ETA.
- **الاستضافة والنشر:** Vercel Services (`vercel.json`) يوجّه `/api/(.*)` و `/health` إلى `backend`، وباقي المسارات إلى `app` (`frontend/dist`).
- **إدارة الملفات الحساسة:** `backend/.gitignore` و `frontend/.gitignore` (بدون `.gitignore` في الجذر وفق تفضيل صاحب المشروع).

### 2.2 جرد الملفات والأحجام الرئيسية

#### الواجهة الخلفية (`backend/`)
- نقاط الدخول والإعدادات: `app.js` (123 سطر)، `server.js`، `index.js`، `config/db.js`، `config/env.js`.
- المكونات: **20** Controller، **20** ملف Routes، **45+** Model (Mongoose)، **14** Service، **5** Middlewares، **4** ملفات Seed، **12** ملف اختبار (`40/40` ناجح).
- أكبر الملفات (تحتاج تقسيم):
  | الملف | عدد الأسطر التقريبي |
  | :--- | :---: |
  | `backend/services/treasuryService.js` | 824 |
  | `backend/services/postingService.js` | 771 |
  | `backend/services/salesErpService.js` | 548 |
  | `backend/services/purchasingService.js` | 545 |
  | `backend/controllers/accountingController.js` | 474 |
  | `backend/controllers/customerPortalController.js` | 434 |
  | `backend/controllers/orgController.js` | 427 |

#### الواجهة الأمامية (`frontend/src/`)
- المكونات: `App.jsx`، `main.jsx`، `api/axios.js`، **4** Contexts، **8** Components، **23** صفحة، **9** Utils، `styles/enterprise.css`، `App.css`.
- أكبر الملفات (تحتاج تقسيم):
  | الملف | عدد الأسطر التقريبي |
  | :--- | :---: |
  | `frontend/src/App.css` | 5,148 |
  | `frontend/src/styles/enterprise.css` | 1,736 |
  | `frontend/src/pages/CustomerPortal.jsx` | 1,445 |
  | `frontend/src/pages/GeneralLedger.jsx` | 963 |
  | `frontend/src/utils/invoiceTemplates.js` | 902 |
  | `frontend/src/pages/Treasury.jsx` | 880 |
  | `frontend/src/pages/Dashboard.jsx` | 819 |
  | `frontend/src/pages/Purchases.jsx` | 807 |

---

## 3. ما اكتمل فعلياً مقابل ما لم يكتمل بعد

### 3.1 المزايا والوحدات المكتملة (Completed)

1. **المصادقة والصلاحيات وبوابة العميل:**
   - جلسات آمنة عبر `HttpOnly Cookies` بدون تخزين توكنات في `localStorage` أو `sessionStorage`.
   - نظام صلاحيات RBAC (`requirePermission`) وعزل صلاحيات بوابة العميل (`CustomerPortal`).
   - رسائل خطأ مترجمة للعربية مع دعم RTL/LTR كامل.
2. **النواة المحاسبية المصرية (EAS Double-Entry):**
   - دليل الحسابات، القيود اليومية المزدوجة المتزنة، السنوات المالية، ملفات الترحيل (`PostingProfile`)، ميزان المراجعة، القيود العكسية، فحص السلامة المحاسبية، والتفقيط العربي.
3. **الخزينة والبنوك:**
   - سندات القبض والصرف، دورة الشيكات الكاملة، والتسوية البنكية.
4. **المبيعات والمخازن والمشتريات (ERP):**
   - عروض الأسعار، الفواتير الضريبية، الإشعارات الدائنة، متوسط التكلفة المرجح، التحويلات بين المخازن.
   - أوامر الشراء، أذون الاستلام (GRN) مع التكاليف الإضافية (Landed Cost)، المطابقة الثلاثية (3-way match)، والاعتمادات المستندية (LC).
5. **الضرائب المصرية ومنظومة ETA (طبقة الخدمة):**
   - محرك ضريبة القيمة المضافة والخصم والإضافة، تشفير أسرار ETA بـ AES-256-GCM، وفحص ما قبل الإرسال.
6. **التقارير المالية والإدارية والتصدير:**
   - كشف الحساب، قائمة الدخل (P&L)، الميزانية العمومية، التدفقات النقدية، أعمار الديون (Aging).
   - الموارد البشرية والرواتب (تأمينات قانون 148 + ضريبة كسب العمل التصاعدية)، الأصول الثابتة، مستخلصات المقاولات، CRM وقوالب المستندات.
   - تصدير متعدد الصيغ (Excel/CSV مع حماية Formula Injection + طباعة/PDF مع حماية `escapeHtml`).
7. **التحسينات الأخيرة للإنتاج والاستقرار:**
   - بناء إنتاجي صريح لـ React على Vercel (`NODE_ENV=production npm run build`).
   - معالجة تلقائية لتحديث الـ Chunks عبر `lazyWithRetry.js` و `vite:preloadError` و `ErrorBoundary.jsx`.
   - منع تكرار طلبات GET وإضافة كاش بالذاكرة فقط (`Map`, TTL 30s) مع إبطال تلقائي عند أي عملية تعديل أو `401`.
   - توازي استعلامات `getCashFlowStatement` في `financialReportsService.js`.

### 3.2 الأجزاء غير المكتملة أو التي تحتاج تجهيز إنتاجي (Incomplete / Needs Hardening)

| البند | الحالة الحالية | المطلوب للإنتاج |
| :--- | :--- | :--- |
| **التوقيع الإلكتروني الحقيقي (ETA)** | يعتمد افتراضياً على Mock Dev Signer | ربط Agent محلي أو HSM / USB Token فعلي لتوقيع CAdES-BES. |
| **استعادة كلمة المرور (SMTP / Gmail / OTP)** | طبقة منطقية موجودة لكن تحتاج تحقق إنتاجي | ضبط مزود إرسال فعلي (SMTP/Resend/Gmail API) وتأكيد عدم تسرب OTP في الردود. |
| **Rate Limiter ومشاركة الكاش في Serverless** | `Map` في الذاكرة داخل `rateLimiter.js` | الانتقال إلى Upstash Redis / Vercel KV حتى لا يُعاد التعيين مع كل Cold Start. |
| **التحقق الشامل من المدخلات (`zod`)** | `zod` مثبّت في `backend/package.json` لكن غير مفعّل كـ middleware عام | إنشاء `validateRequest(schema)` وتطبيقه على جميع الـ Routes الحساسة. |
| **توحيد الموديلات القديمة والجديدة** | موديلات Legacy (`Sale`, `Purchase`, `Return`, `Expense`, `Transaction`) متعايشة مع موديلات ERP | توحيد مصدر الحقيقة المحاسبي تدريجياً لتفادي تضارب الأرقام والتقارير. |
| **الاختبارات الأمامية و CI/CD** | ملف اختبار واحد بالواجهة + لا يوجد GitHub Actions | إضافة Vitest + React Testing Library + Playwright + `.github/workflows/ci.yml`. |
| **تخفيف الأصول الخارجية** | Font Awesome من `cdnjs` (~203 KB غير مستخدم معظمه) | استبدال الأيقونات المتبقية بـ `lucide-react` وحذف رابط CDN الخارجي. |

---

## 4. الثغرات الأمنية والمخاطر (مع الحلول البرمجية)

### 4.1 [HIGH] خطر اختراق عزل الشركات (Cross-Company / Multi-Tenant Isolation)
- **المكان:** [orgController.js](file:///d:/03_Work/Projects/react-iti/backend/controllers/orgController.js#L16-L22)
- **الكود الحالي:**
  ```js
  async function resolveCompanyId(req) {
    const requested = req.query.companyId || req.body?.companyId || req.headers["x-company-id"];
    if (requested) return requested;
    if (req.user?.companyId) return req.user.companyId;
    const foundation = await ensureErpFoundation(req.user?._id);
    return foundation.company._id;
  }
  ```
- **المشكلة:** الدالة تقبل `companyId` القادم من العميل (`query`/`body`/`header`) مباشرة بدون التحقق من أن المستخدم يملك صلاحية الوصول لهذه الشركة. يمكن لأي مستخدم مصادق عليه إرسال `X-Company-Id` لشركة أخرى وقراءة أو تعديل بياناتها.
- **الحل المقترح:**
  ```js
  async function resolveCompanyId(req) {
    const requested = req.query.companyId || req.body?.companyId || req.headers["x-company-id"];
    const userCompanyId = req.user?.companyId ? String(req.user.companyId) : null;
    const canSwitchCompany =
      req.user?.role === "admin" ||
      req.user?.permissions?.includes("org.companies.manage");

    if (requested) {
      if (String(requested) !== userCompanyId && !canSwitchCompany) {
        throw new AppError("غير مصرح لك بالوصول إلى بيانات هذه الشركة.", 403);
      }
      return requested;
    }
    if (userCompanyId) return userCompanyId;
    const foundation = await ensureErpFoundation(req.user?._id);
    return foundation.company._id;
  }
  ```

### 4.2 [MEDIUM] غياب `requirePermission` عن مسارات حساسة
- **المكان:** [erpExtras.js](file:///d:/03_Work/Projects/react-iti/backend/routes/erpExtras.js#L10-L16)
- **الكود الحالي:**
  ```js
  router.get("/dashboard-kpis", ctrl.getErpDashboardKpis);
  router.get("/document-templates", ctrl.listTemplates);
  ```
- **المشكلة:** المساران محميان بـ `authenticate` فقط بدون `requirePermission`، مما يسمح لحساب عميل (`customer`) أو أي دور محدود باستدعاء `GET /api/erp/dashboard-kpis` والاطلاع على مؤشرات الشركة المالية والإدارية.
- **الحل المقترح:**
  ```js
  router.get(
    "/dashboard-kpis",
    requirePermission("accounting.reports.view", "sales.view", "org.companies.view"),
    ctrl.getErpDashboardKpis
  );
  router.get(
    "/document-templates",
    requirePermission("org.companies.view", "sales.view", "accounting.view"),
    ctrl.listTemplates
  );
  ```

### 4.3 [MEDIUM] غياب `app.set("trust proxy", 1)` ومحدودية Rate Limiter في الذاكرة
- **المكان:** [app.js](file:///d:/03_Work/Projects/react-iti/backend/app.js#L32-L58) و `backend/middleware/rateLimiter.js`
- **المشكلة:** خلف Reverse Proxy الخاص بـ Vercel قد يُقرأ `req.ip` كعنوان الـ Proxy وليس المستخدم الحقيقي، مما يجعل الـ Rate Limiting غير دقيق. كما أن التخزين في `Map` داخل الذاكرة يُصفَّر مع كل Cold Start أو instance جديد.
- **الحل المقترح:**
  1. إضافة `app.set("trust proxy", 1);` مباشرة بعد `const app = express();` في `backend/app.js`.
  2. في الإنتاج، استخدام مخزن موزع (Upstash Redis / Vercel KV) للـ Rate Limiter.

### 4.4 [MEDIUM] غياب Rate Limiter صارم لمسارات المصادقة (Brute-Force)
- **المكان:** `backend/routes/auth.js`
- **المشكلة:** مسارات `/login` و `/register` و `/forgot-password` و `/reset-password` تشارك الحد العام (`300 req / min`)، وهو مرتفع جداً ضد هجمات تخمين كلمات المرور أو استهلاك إرسال الـ OTP.
- **الحل المقترح:** إنشاء محدد مخصص لكل `IP + email`:
  ```js
  const authLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 15,
    keyGenerator: (req) => `${req.ip}:${String(req.body?.email || "").toLowerCase()}`,
  });
  router.post("/login", authLimiter, authController.login);
  router.post("/register", authLimiter, authController.register);
  router.post("/forgot-password", authLimiter, authController.forgotPassword);
  router.post("/reset-password", authLimiter, authController.resetPassword);
  ```

### 4.5 [LOW-MEDIUM] تقوية ترويسات الأمان في Vercel (CSP & HSTS)
- **المكان:** [vercel.json](file:///d:/03_Work/Projects/react-iti/vercel.json#L16-L20)
- **المشكلة:** `script-src` و `style-src` تحتويان على `'unsafe-inline'`، وترويسة `Strict-Transport-Security` لا تتضمن `preload`.
- **الحل المقترح:**
  - إزالة `'unsafe-inline'` من `script-src` بعد التأكد من عدم وجود inline scripts في `index.html`.
  - تحديث HSTS إلى: `max-age=31536000; includeSubDomains; preload`.

### 4.6 [LOW-MEDIUM] ضعف تغطية التحقق من المدخلات (`zod`)
- **المكان:** `backend/package.json` و `backend/routes/*.js`
- **المشكلة:** الاعتماد على تحقق يدوي متفرق داخل الـ Controllers يزيد احتمالية قبول أنواع بيانات غير متوقعة أو أخطاء Runtime.
- **الحل المقترح:** إضافة middleware موحد `backend/middleware/validate.js` يستخدم `zod`:
  ```js
  function validate(schema, source = "body") {
    return (req, res, next) => {
      const result = schema.safeParse(req[source]);
      if (!result.success) {
        return res.status(400).json({
          message: "بيانات غير صالحة.",
          errors: result.error.flatten().fieldErrors,
        });
      }
      req[source] = result.data;
      next();
    };
  }
  module.exports = { validate };
  ```

### 4.7 [LOW] ملاحظة معلوماتية في مسار `/health`
- **المكان:** [app.js](file:///d:/03_Work/Projects/react-iti/backend/app.js#L71-L78)
- **الملاحظة:** عند نقص `MONGODB_URI` أو `JWT_SECRET` في الإنتاج، يُعيد `/health` أسماء المتغيرات الناقصة (`missingEnv`) للعامة. يُفضّل إرجاع حالة `degraded` عامة وتسجيل أسماء المتغيرات الناقصة في Server Logs فقط.

### 4.8 نقاط قوة أمنية إيجابية يجب الحفاظ عليها
- مصادقة عبر `HttpOnly Cookie` بدون تخزين توكنات في المتصفح.
- تفعيل `helmet()` وتعطيل `x-powered-by` وقائمة بيضاء صريحة لـ `CORS_ORIGINS`.
- تشفير أسرار ETA باستخدام **AES-256-GCM**.
- سجل تدقيق `AuditLog` بنمط append-only.
- حماية XSS (`escapeHtml`) وحماية CSV Formula Injection (`sanitizeSpreadsheetText`) في التصدير والطباعة.
- استبعاد `.env` عبر `backend/.gitignore` و `frontend/.gitignore`.

---

## 5. مراجعة الأداء وإمكانية الوصول (Performance & Accessibility)

### تحسينات تحققت وتم قياسها فعلياً
- تقليص حجم `react-vendor` من **`425.65 KB` (Dev build) إلى `218.74 KB` (`68.27 KB gzip`, تحسن -49%)** بعد فرض `NODE_ENV=production` في `vercel.json`.
- تسريع صفحة `/reports` من **`15.32s` إلى `5.75s` (~3× أسرع)**، و `cash-flow` من **`10.55s` إلى `1.25s`**، و `aging` من **`9.12s` إلى `1.03s`** بعد إضافة in-memory GET deduplication + 30s TTL cache.
- تحويل `.erp-bar-fill` في لوحة التحكم إلى `transform: scaleY(...)` لتسريع الرسم على GPU.
- إصلاح تحذير `label-content-name-mismatch` في زر الإشعارات (`Navbar.jsx`) وإضافة `aria-label` لمدخلات التقرير المالي (`FinancialReports.jsx`).

### نقاط أداء متبقية للتحسين
1. **إزالة Font Awesome CDN (~203 KB):** أكثر من 98% من قواعد CSS المحملة غير مستخدمة بينما `lucide-react` مثبّت بالفعل.
2. **معالجة `NO_FCP` عند اختبار `/tax-eta` في الخلفية:** تبويب المتصفح كان غير نشط وقت القياس وليس عطلاً برمجياً؛ مع ذلك يُنصح باستخدام Skeleton Loader خفيف بدلاً من نص انتظار مجرد.
3. **إضافات المتصفح في قياسات Lighthouse:** التقارير السابقة التُقطت مع إضافات كروم نشطة أضافت ~`950ms–1,100ms` من وقت المعالجة؛ يُنصح دائماً بالقياس في وضع Incognito.
4. **تقسيم ملفات CSS الضخمة (`App.css` + `enterprise.css`):** إجمالي ~`6,884` سطر CSS يزيد زمن تحليل الأنماط ويعقّد الصيانة.

---

## 6. الديون المعمارية وتنظيم المستودع (Architectural Debt)

1. **ازدواجية الموديلات (Legacy vs. Full ERP):**
   - توجد موديلات مبسطة (`Sale`, `Purchase`, `Return`, `Expense`, `Transaction`) بجانب موديلات ERP الكاملة (`SalesInvoice`, `PurchaseDocument`, `Voucher`, `JournalEntry`). هذا يفرض جهداً مضاعفاً في المزامنة والتقارير.
2. **تضخم الملفات (Monolithic Files):**
   - في الواجهة: `CustomerPortal.jsx` (1,445 سطر)، `GeneralLedger.jsx` (963 سطر)، `invoiceTemplates.js` (902 سطر)، `Treasury.jsx` (880 سطر)، `Dashboard.jsx` (819 سطر)، `Purchases.jsx` (807 سطر).
   - في الخلفية: `treasuryService.js` (824 سطر)، `postingService.js` (771 سطر)، `salesErpService.js` (548 سطر)، `purchasingService.js` (545 سطر).
3. **تنظيم المستودع:**
   - وجود `AUDIT.md` و `ASSUMPTIONS.md` و `CHANGELOG.md` داخل `frontend/` بدلاً من مجلد `docs/` في الجذر.
   - عدم وجود مجلد `.github/workflows/` لتشغيل الفحوصات تلقائياً.
   - التحقق من الأصول الافتراضية غير المستخدمة (`frontend/src/assets/hero.png`, `react.svg`, `vite.svg`, `frontend/src/image.png`).

---

## 7. فجوات الاختبارات (Testing Gaps)

- **الوضع الحالي:**
  - الخلفية: `40/40` اختبار ناجح عبر `12` ملفاً.
  - الواجهة: ملف واحد فقط (`frontend/src/utils/formatters.test.js`, `6` اختبارات).
- **اختبارات مفقودة عالية الأولوية:**
  1. اختبار عزل الشركات (`X-Company-Id`) والتأكد من رفض الوصول لغير المخولين (`403`).
  2. اختبار RBAC لمساري `/api/erp/dashboard-kpis` و `/api/erp/document-templates` بحساب `customer`.
  3. اختبار Auth Rate Limiter ضد محاولات تسجيل الدخول المتكررة (`429`).
  4. اختبارات مكونات الواجهة (Vitest + React Testing Library) لمسارات Login و CustomerPortal و GeneralLedger.
  5. اختبارات E2E (Playwright) للسيناريو الكامل: تسجيل دخول ← إنشاء فاتورة ← ترحيل قيد ← عرض التقرير ← تسجيل خروج.

---

## 8. خطة إعادة الهيكلة والتطوير على مراحل (Phased Roadmap)

> **المبدأ الحاكم:** التحسين التدريجي (Strangler / Modular Refactoring) دون إعادة كتابة من الصفر ودون كسر أي ميزة حالية.

### المرحلة 1: إغلاق الثغرات الأمنية العاجلة (الأسبوع 1)
- [ ] تعديل `resolveCompanyId` في `backend/controllers/orgController.js` لفرض عزل الشركات.
- [ ] إضافة `requirePermission` لمساري `erpExtras.js`.
- [ ] إضافة `app.set("trust proxy", 1)` في `backend/app.js` وإخفاء `missingEnv` من رد `/health` العام.
- [ ] إضافة `authLimiter` صارم على مسارات `/login` و `/register` و `/forgot-password` و `/reset-password`.
- [ ] إزالة `'unsafe-inline'` من `script-src` وتفعيل `preload` في HSTS بـ `vercel.json`.

### المرحلة 2: التحقق من المدخلات وتوسيع الاختبارات (الأسبوع 2)
- [ ] إنشاء `backend/middleware/validate.js` وتطبيق `zod` schemas على المسارات الحرجة (Auth, Sales, Treasury, Org).
- [ ] إضافة اختبارات الأمان الجديدة (عزل الشركات، RBAC، Rate Limiting) في `backend/tests/`.
- [ ] إعداد `.github/workflows/ci.yml` لتشغيل `backend npm test` و `frontend npm run lint` و `npm run build` تلقائياً مع كل Push/PR.

### المرحلة 3: تفكيك الملفات الضخمة وتنظيف CSS (الأسبوع 3–4)
- [ ] تقسيم `CustomerPortal.jsx` إلى مكونات فرعية (`tabs/OverviewTab.jsx`, `tabs/InvoicesTab.jsx`, `tabs/StatementTab.jsx`, `tabs/SupportTab.jsx`).
- [ ] تقسيم `GeneralLedger.jsx` و `Treasury.jsx` و `Dashboard.jsx` إلى Hooks ومكونات مستقلة.
- [ ] تقسيم `treasuryService.js` إلى (`voucherService.js`, `checkService.js`, `bankReconciliationService.js`).
- [ ] تقسيم `postingService.js` حسب نوع المستند (مبيعات، مشتريات، خزينة، أصول).
- [ ] تفكيك `App.css` إلى CSS Modules أو ملفات حسب النطاق (`layout.css`, `tables.css`, `forms.css`, `modals.css`, `print.css`).

### المرحلة 4: توحيد الموديلات وتحسين الأداء النهائي (الأسبوع 5–6)
- [ ] استبدال أيقونات Font Awesome المتبقية بـ `lucide-react` وحذف رابط CDN الخارجي (-203 KB).
- [ ] اعتماد موديلات ERP الكاملة كمصدر وحيد للحقيقة المحاسبية مع تحويل شاشات Legacy تدريجياً لقراءة/إنشاء السجلات الموحدة.
- [ ] حذف الأصول غير المستخدمة ونقل ملفات التوثيق (`AUDIT.md`, `ASSUMPTIONS.md`, `CHANGELOG.md`) إلى `docs/`.
- [ ] إضافة اختبارات Vitest/RTL وPlaywright للمسارات الحرجة.

### المرحلة 5: الجاهزية الإنتاجية المتقدمة (الأسبوع 7–8)
- [ ] ربط Rate Limiter والكاش المشترك بـ Upstash Redis / Vercel KV.
- [ ] تفعيل إرسال البريد/OTP الحقيقي لمسار استعادة كلمة المرور واختباره في الإنتاج.
- [ ] تجهيز موصل التوقيع الإلكتروني الحقيقي (HSM / USB Token Agent) لمنظومة ETA بدلاً من Mock Signer.

### الهيكل المقترح المستقبلي (Target Structure)

```text
react-iti/
├── docs/                           # AUDIT.md, ASSUMPTIONS.md, CHANGELOG.md, PROJECT_AUDIT_REPORT.md
├── .github/workflows/ci.yml        # تشغيل الاختبارات وlint وbuild تلقائياً
├── vercel.json
├── backend/
│   ├── config/
│   ├── middleware/                 # auth, rbac, validate (zod), rateLimiter (Redis), errorHandler
│   ├── modules/                    # تجميع اختياري مستقبلي حسب الدومين (auth, accounting, treasury, sales, purchasing, taxEta, hr)
│   │   └── <domain>/               # routes, controller, service, validator, model
│   └── tests/                      # unit + integration + security tests
└── frontend/
    └── src/
        ├── api/
        ├── components/
        ├── features/               # CustomerPortal/, GeneralLedger/, Treasury/, Dashboard/ (مقسّمة لمكونات وhooks)
        ├── styles/                 # layout.css, tables.css, forms.css, print.css
        └── utils/
```

---

*تم إعداد هذا التقرير بناءً على فحص مباشر لملفات المشروع الفعلية ونتائج الاختبارات والـ Lighthouse، دون تعديل أي كود تطبيقي أو كشف أي أسرار من ملفات البيئة.*
