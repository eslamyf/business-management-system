# NEXORA Egyptian ERP & Accounting System (MERN Stack)

نظام **ERP ومحاسبة مصري متكامل** مبني بـ **React 19 + Vite 8 + Node.js/Express 5 + MongoDB/Mongoose 8**، متوافق مع **معايير المحاسبة المصرية (EAS)**، **ضرائب مصر** (القيمة المضافة 14%، ضريبة الجدول، الخصم والإضافة نموذج 41، الدمغة، التأمينات الاجتماعية قانون 148، ضريبة كسب العمل)، و**منظومة الفاتورة والإيصال الإلكتروني المصري (ETA)**.

---

## الموديولات الرئيسية

| الموديول | المسار (Frontend) | الـ API (Backend) |
|---|---|---|
| **المحاسبة العامة (EAS)** — شجرة الحسابات، القيود، ميزان المراجعة، الفترات، سجل المراجعة، فحص السلامة | `/general-ledger` | `/api/accounting/*`, `/api/org/*` |
| **الصندوق والبنوك والسندات والشيكات والتسوية البنكية** | `/treasury` | `/api/treasury/*` |
| **المبيعات الضريبية، عروض الأسعار، POS، والمخازن بالمتوسط المرجح + COGS** | `/sales-erp` | `/api/erp-sales/*` |
| **الضرائب المصرية وإقرار VAT وبوابة الفاتورة الإلكترونية (ETA)** | `/tax-eta` | `/api/tax-eta/*` |
| **المشتريات والموردين، 3-Way Match، Landed Cost، الاعتمادات المستندية، نموذج 41** | `/purchasing-erp` | `/api/purchasing/*` |
| **التقارير المالية الرسمية (كشف حساب، قائمة دخل، مركز مالي، تدفقات نقدية، أعمار ديون)** | `/reports` | `/api/reports/*` |
| **الموارد البشرية والرواتب المصرية (قانون 148 + شرائح كسب العمل)** | `/hr-payroll` | `/api/hr/*` |
| **الأصول الثابتة والإهلاك الآلي + المشاريع والمقاولات والمستخلصات** | `/assets-projects` | `/api/assets-projects/*` |
| **مؤشرات ERP المصري و CRM وتصميم المستندات** | `/crm-erp` | `/api/erp/*` |
| **الموديولات الأساسية القائمة** (العملاء، المنتجات، المبيعات السريعة، المشتريات، المرتجعات، حركات المخزون، المصروفات، الإعدادات) | `/dashboard`, `/customers`, `/products`, ... | `/api/customers`, `/api/products`, ... |

---

## التشغيل المحلي (Local Development)

### 1. تثبيت الاعتماديات
```powershell
npm install
cd backend
npm install
```

### 2. إعداد البيئة (`backend/.env`)
انسخ `backend/.env.example` إلى `backend/.env` واضبط:
- `MONGODB_URI`: رابط MongoDB (محلي أو MongoDB Atlas).
- `JWT_SECRET`: مفتاح سري لا يقل عن 32 حرفًا.
- `CORS_ORIGIN`: `http://localhost:5173`.

### 3. تهيئة البيانات الأولية المصرية (Idempotent Seed)
```powershell
cd backend
npm run seed
```
ينشئ حساب الأدمن الافتراضي، الشركة الرئيسية، الفرع الرئيسي، شجرة الحسابات المصرية (40+ حساب EAS)، العملات، السنة المالية، الضرائب المصرية، 8 أدوار RBAC، الخزائن والبنوك، والمخزن الرئيسي.

### 4. التشغيل (في 2 Terminal)
```powershell
# Terminal 1 — Backend
cd backend
npm run dev

# Terminal 2 — Frontend
npm run dev
```

---

## الاختبارات والجودة (QA & Tests)

```powershell
# فحص الكود وبناء الإنتاج
npm run lint
npm run build

# اختبارات الواجهة الأمامية
node --test src/utils/formatters.test.js

# اختبارات الباك إند الكاملة (المحرك المحاسبي، التفقيط، الشيكات، COGS، ETA، المشتريات، التقارير، الرواتب، الأصول، المقاولات، CRM)
cd backend
npm test
```

---

## التوثيق الهندسي والمحاسبي
- [AUDIT.md](AUDIT.md) — التدقيق المعماري وتحليل الفجوات (Phase 0).
- [ASSUMPTIONS.md](ASSUMPTIONS.md) — الافتراضات المعمارية والمحاسبية.
- [CHANGELOG.md](CHANGELOG.md) — سجل التغييرات لكل مرحلة.
- [docs/accounting-rules.md](docs/accounting-rules.md) — القواعد المحاسبية وأمثلة القيود الآلية الـ 6.
- [docs/eta-integration.md](docs/eta-integration.md) — دليل الربط مع منظومة الفاتورة الإلكترونية المصرية (ETA) وخدمة التوقيع المحلية.
- [docs/user-guide-ar.md](docs/user-guide-ar.md) — دليل المستخدم العربي.
