# NEXORA ERP — تدقيق معماري ومحاسبي شامل (Phase 0 Audit)

> **تاريخ التدقيق:** 2026-12-10  
> **المشروع:** NEXORA Business Management System (`d:\03_Work\Projects\react-iti`)  
> **الهدف:** تقييم الوضع الحالي بدقة وتحديد الفجوات (Gap Analysis) لتحويل النظام تدريجيًا إلى **نظام ERP ومحاسبة مصري متكامل** وفق معايير المحاسبة المصرية (EAS) ومتطلبات مصلحة الضرائب المصرية (ETA)، مع الحفاظ الكامل على كل ما يعمل حاليًا.

---

## 1. الـ Tech Stack الحالي

| الطبقة | التقنية الحالية | الملاحظات |
|---|---|---|
| **Frontend** | React 19.3 + Vite 8.3 + React Router 7.18 + Axios 1.21 | واجهة ثنائية اللغة (عربي RTL / إنجليزي LTR)، خط Cairo، أيقونات Font Awesome 6 + Lucide React، تصدير Excel عبر `xlsx` (lazy-loaded). |
| **Backend** | Node.js 24 + Express 5.3 (CommonJS) | هيكل منظم: `config`, `models`, `controllers`, `routes`, `services`, `repositories`, `validators`, `middleware`, `errors`, `seed`, `tests`. |
| **Database / ODM** | MongoDB (Atlas + Local) + Mongoose 8.15 | قاعدة البيانات `nexora`. لا توجد Transactions/Sessions موزعة حاليًا في العمليات المالية. |
| **Authentication** | JWT (`jsonwebtoken`) + `bcryptjs` (cost 10) | Bearer Token مع `authenticate` و `authorize(...roles)`. |
| **Validation** | `zod` (للعملاء) + Mongoose Schema Validation | باقي الوحدات تعتمد على تحقق يدوي في الـ controllers. |
| **Security** | `helmet`, `cors`, `rateLimiter` (in-memory), CSP/HSTS في `vercel.json` | لا يوجد Audit Log، لا يوجد 2FA، ولا عزل Multi-tenant/Multi-company. |
| **Queue / Cache** | غير موجود (`None`) | العمليات الثقيلة (إرسال ETA، إهلاك جماعي، مسير رواتب) ستحتاج طبقة Jobs/Queue منظمة. |
| **Testing** | Node.js built-in test runner (`node --test`) | 6 اختبارات Frontend (`formatters.test.js`) + 10 اختبارات Backend (`customers.test.js`, `api.integration.test.js`). |
| **Deployment** | Vercel Services (`vercel.json`: `app` + `backend`) | منشور ويعمل على `business-manager-nine-theta.vercel.app`. |

---

## 2. قاعدة البيانات الحالية والعلاقات (Simplified ERD)

يوجد حاليًا **10 Collections** في `backend/models/`:

```mermaid
erDiagram
    User ||--o{ Customer : "createdBy"
    User ||--o{ Product : "createdBy"
    User ||--o{ Sale : "createdBy"
    User ||--o{ Purchase : "createdBy"
    User ||--o{ Return : "createdBy"
    User ||--o{ StockMovement : "createdBy"
    User ||--o{ Expense : "createdBy"
    User ||--o{ Transaction : "createdBy"
    User ||--o{ Setting : "updatedBy"

    Customer ||--o{ Sale : "customerId"
    Product ||--o{ Sale : "productId"
    Product ||--o{ Purchase : "productId"
    Product ||--o{ Return : "productId"
    Product ||--o{ StockMovement : "productId"
    Sale ||--o{ Return : "saleId"
```

| Collection | الدور الحالي | ملاحظات محاسبية |
|---|---|---|
| `User` | المستخدمون (`admin`, `manager`, `staff`) | أدوار ثابتة (3 فقط)، بدون صلاحيات تفصيلية أو ربط شركة/فرع. |
| `Customer` | العملاء (اسم، إيميل، هاتف، عنوان، عدد الطلبات، حالة) | ينقصه: نوع العميل (B2B/B2C/B2G)، الرقم الضريبي (9 أرقام)، السجل التجاري، الرقم القومي (14 رقم)، الحد الائتماني، العنوان التفصيلي لـ ETA. |
| `Product` | الأصناف (اسم، تصنيف، سعر بيع، سعر شراء، رصيد، حد أدنى) | ينقصه: SKU/باركود، وحدات متعددة + UN/ECE، كود ETA (EGS/GS1)، طريقة التقييم (متوسط مرجح/FIFO)، مستودعات متعددة، Serial/Batch. |
| `Sale` | فاتورة بيع بسيطة لصنف واحد فقط | **فجوة جوهرية:** لا تدعم تعدد الأسطر، لا تحسب ضريبة/خصم/بونص، لا تولّد قيد يومية أو COGS، ولا ترقيم تسلسلي ضريبي. |
| `Purchase` | فاتورة شراء لصنف واحد (المورد نص عادي `String`) | لا يوجد Collection للموردين (`Supplier`)، لا 3-way match، لا خصم وإضافة، لا Landed Cost. |
| `Return` | مرتجع مبيعات مرتبط بـ `Sale` | يحدّث المخزون ويسجل `Transaction` مفرد بدون قيد عكسي أو Credit Note لـ ETA. |
| `StockMovement` | حركات مخزون (`IN`/`OUT`) | بدون ربط بمستودع أو تكلفة متوسطة أو مرجع قيد محاسبي. |
| `Expense` | مصروفات (7 تصنيفات ثابتة، 3 وسائل دفع) | لا يرتبط بشجرة حسابات ولا يولّد قيد يومية مزدوج. |
| `Transaction` | سجل نقدية **أحادي القيد** (`IN`/`OUT`) | ليس دفتر أستاذ ولا قيد مزدوج — مجرد سجل تدفقات مسطح. |
| `Setting` | إعدادات الشركة الواحدة (`key: "default"`) | يحتوي `currency` و `taxRate` (افتراضي `0`) فقط، بدون إعدادات ضرائب مصرية أو ETA أو سنوات مالية. |

---

## 3. الموديولات والشاشات والـ APIs الحالية

- **الشاشات (12 صفحة):** `Login`, `Register`, `Dashboard`, `Customers`, `Products`, `Sales`, `Purchases`, `Returns`, `StockMovements`, `Expenses`, `Accounting`, `Settings`.
- **الـ APIs الحالية:**
  - `/api/auth/*` (`register`, `login`, `me`, `logout`)
  - `/api/customers` (CRUD + stats)
  - `/api/products` (CRUD)
  - `/api/sales` (CRUD)
  - `/api/purchases` (CRUD)
  - `/api/returns` (CRUD)
  - `/api/stock-movements` (List/Create)
  - `/api/expenses` (CRUD)
  - `/api/bootstrap`, `/api/settings`, `/api/notifications`, `/api/search`, `/health`

---

## 4. التدقيق المحاسبي والضريبي (الأسئلة الحرجة)

| السؤال | الوضع الحالي | الأثر والمطلوب |
|---|---|---|
| **شجرة الحسابات (CoA)** | ❌ غير موجودة تمامًا. | بناء شجرة حسابات مصرية شجرية (EAS) قابلة للتوسع والاستيراد مع ترقيم هرمي واضح (`1` أصول، `2` التزامات، `3` حقوق ملكية، `4` إيرادات، `5` مصروفات). |
| **قيد اليومية المركزي (Journal)** | ❌ غير موجود. `Accounting.jsx` يجمع المبيعات والمشتريات والمصروفات مباشرة. | بناء `JournalEntry` + `PostingService` مركزي كطبقة وحيدة للترحيل المحاسبي مع فرض الاتزان (`مدين = دائن`) على السيرفر. |
| **توليد القيود تلقائيًا من الفواتير** | ❌ الفواتير تكتب في `Transaction` (قيد مفرد) ولا تولّد قيودًا مزدوجة ولا قيد `COGS`. | ربط المستندات بـ `PostingService` + `PostingProfile` قابل للضبط. |
| **الدقة الحسابية (Decimal vs Float)** | 🔴 **مشكلة محاسبية:** جميع المبالغ مخزنة كـ JS `Number` (Float64)، ما يسبب أخطاء تقريب مثل `0.1 + 0.2 !== 0.3`. | استخدام `Decimal128` + وحدة حساب دقيقة بالقرش/المليم (`decimal.js`-style integer/BigInt arithmetic) في المحرك المحاسبي والضريبي. |
| **الضرائب المصرية** | ❌ يوجد فقط حقل `taxRate` غير مفعّل فعليًا في الفواتير. | بناء محرك ضرائب مصري كامل قابل للإعداد (VAT 14%، جدول، خصم وإضافة، دمغة، كسب عمل، تأمينات). |
| **الصلاحيات (RBAC)** | 🟡 3 أدوار ثابتة (`admin`, `manager`, `staff`) فقط. | توسيعها لـ RBAC دقيق (موديول/شاشة/إجراء/فرع) مع الحفاظ على توافق الأدوار الثلاثة الحالية. |
| **Multi-Company / Multi-Branch** | ❌ غير موجود (شركة واحدة ضمنية). | إضافة `Company`, `Branch`, `CostCenter` مع `companyId`/`branchId` وعزل كامل للبيانات. |
| **حذف المستندات المرحّلة** | 🔴 **مشكلة محاسبية:** يوجد `DELETE` مباشر للمبيعات والمشتريات والمصروفات. | منع حذف المستندات/القيود المرحّلة واستبداله بـ **قيد عكسي (Reverse)** + تسجيل كل شيء في `AuditLog`. |
| **الترقيم التسلسلي والفترات المالية** | ❌ غير موجود (تعتمد على MongoDB ObjectId فقط). | إضافة `DocumentSequence` ذري بدون فجوات + `FiscalYear` / `FiscalPeriod` (مفتوحة/مغلقة/مقفلة). |

---

## 5. مشاكل أمنية وأداء وجودة ظاهرة

1. **مجلد `backend/node_modules copy/`:** مجلد قديم متروك داخل المستودع ومُتتبع في Git (يُستبعد في `eslint` و `vercel.json` حاليًا ويجب تنظيفه بحذر لاحقًا في مرحلة التدقيق النهائي).
2. **`/api/bootstrap` يحمّل كل الجداول دفعة واحدة:** مناسب للبيانات الصغيرة لكنه عنق زجاجة عند 10k+ سجل — الموديولات الجديدة (القيود، الأستاذ، السندات، الفواتير) يجب أن تستخدم Server-side Pagination + Indexes مناسبة.
3. **غياب `AuditLog`:** لا يوجد تتبع (قبل/بعد) لتعديل أو حذف أي سجل مالي.
4. **In-Memory Rate Limiter:** مناسب لنسخة واحدة، ويُراعى وجود تحكم محكم على endpoints الحساسة (`login`, `post`, `reverse`).

---

## 6. جدول تحليل الفجوات (Gap Analysis — Sections 5 & 6)

| الموديول / الميزة | الحالة | ملاحظات | الجهد التقديري |
|---|---|---|---|
| إدارة النظام والمصادقة (Login/Register/JWT) | 🟡 جزئي | يعمل، لكنه يحتاج RBAC تفصيلي + سجل دخول + Multi-Company/Branch + Audit Log | متوسط (Phase 1) |
| شجرة الحسابات المصرية (EAS CoA) | ❌ ناقص | غير موجودة؛ تحتاج نموذج شجري + Seed مصري + استيراد Excel | متوسط (Phase 1) |
| محرك القيود اليومية و `PostingService` | ❌ ناقص | أهم نواة في النظام (اتزان، فترات، عكس قيد، عملات متعددة، مراكز تكلفة) | كبير (Phase 1) |
| السنوات والفترات المالية + إقفال السنة | ❌ ناقص | فتح/إغلاق/إقفال فترات ومنع التعديل على الفترات المغلقة | متوسط (Phase 1) |
| الترقيم التسلسلي الآمن بدون فجوات | ❌ ناقص | `DocumentSequence` ذري لكل نوع مستند/فرع/سنة | صغير (Phase 1) |
| تفقيط المبالغ بالجنيه المصري (عربي/إنجليزي) | ❌ ناقص | مع قواعد المذكر/المؤنث/المثنى/الجمع والقروش + اختبارات | صغير (Phase 1) |
| الصندوق والبنوك + سندات القبض والصرف | ❌ ناقص | شاشات 5.4–5.6، متعدد الأسطر، IBAN مصري، طباعة وتوقيعات | كبير (Phase 2) |
| الشيكات والأوراق التجارية + التسوية البنكية | ❌ ناقص | شيك تحت التحصيل/مودع/محصل/مرتد/مظهّر + استيراد كشف بنك | كبير (Phase 2) |
| المبيعات والعملاء (دورة كاملة + POS) | 🟡 جزئي | موجود CRUD مبيعات/عملاء بسيط؛ ينقصه تعدد الأسطر، عروض، أوامر، تسليم، إشعارات، POS | كبير (Phase 3) |
| المخازن والمخزون + COGS | 🟡 جزئي | موجود `Product` و `StockMovement`؛ ينقصه تعدد المخازن، متوسط مرجح/FIFO، تحويلات، Serial/Batch، COGS | كبير (Phase 3) |
| الضرائب المصرية (VAT/جدول/خصم وإضافة/دمغة) | ❌ ناقص | محرك ضرائب كامل قابل للإعداد + نموذج 41 + إقرار VAT | كبير (Phase 4) |
| الفاتورة والإيصال الإلكتروني المصري (ETA) | ❌ ناقص | OAuth2، EGS/GS1، UN/ECE، Signer Interface، Queue/Retry، UUID/QR، حالات | كبير جدًا (Phase 4) |
| المشتريات والموردين + 3-Way Match + LC | 🟡 جزئي | موجود `Purchase` بسيط؛ ينقصه `Supplier`، دورة كاملة، Landed Cost، اعتمادات مستندية | كبير (Phase 5) |
| التقارير المالية (ميزان، أستاذ، قوائم EAS، أعمار) | 🟡 جزئي | موجود ملخص بسيط في `Accounting.jsx`؛ ينقصه التقارير المحاسبية الرسمية المتطابقة | كبير (Phase 6) |
| الموارد البشرية والرواتب المصرية | ❌ ناقص | رقم قومي، حضور، إجازات، تأمينات 148/2019، ضريبة كسب العمل، دمغة، قيد آلي | كبير (Phase 7) |
| الأصول الثابتة والإهلاك الآلي | ❌ ناقص | سجل أصول، إهلاك شهري/سنوي آلي، استبعاد بأرباح/خسائر رأسمالية | متوسط (Phase 8) |
| المشاريع والمقاولات والمستخلصات | ❌ ناقص | مشاريع، BOQ، مستخلصات، محتجز حسن تنفيذ، خصم وإضافة مقاولات | كبير (Phase 8) |
| CRM + الداشبورد الموسّع + EDI + تصميم المستندات | 🟡 جزئي | الداشبورد والبحث والإشعارات موجودة؛ ينقصه CRM، كروت ERP، قوالب الطباعة، التكاملات | كبير (Phase 9) |
| التدقيق النهائي، التوثيق، Demo Seed المصري | 🟡 جزئي | يوجد اختبارات أساسية و README؛ يحتاج `accounting-rules.md` و `eta-integration.md` و `user-guide-ar.md` | متوسط (Phase 10) |

---

## 7. خطة التنفيذ المرحلية

1. **المرحلة 0 (مكتملة الآن):** `AUDIT.md` + `ASSUMPTIONS.md`.
2. **المرحلة 1 (تبدأ فورًا):** النواة المحاسبية — `Company`, `Branch`, `CostCenter`, `Currency`, `FiscalYear/Period`, `Account` (شجرة حسابات مصرية EAS), `DocumentSequence`, `JournalEntry` + `PostingService` + `PostingProfile`, `AuditLog`, RBAC الدقيق، أداة `IntegrityCheck`، وتفقيط الجنيه المصري (`tafqeet`) + اختبارات شاملة + واجهة إدارة المحاسبة الأساسية.
3. **المراحل 2 ← 10:** تنفيذ متدرج بنفس الترتيب المحدد في القسم 14، مع اختبارات آلية وتقرير مختصر بعد كل مرحلة.
