# دليل الربط مع منظومة الفاتورة والإيصال الإلكتروني المصري (ETA Integration Guide)

يوضح هذا الدليل كيفية إعداد وتشغيل الربط بين **NEXORA ERP** وبوابة **مصلحة الضرائب المصرية (ETA)** في بيئتي الاختبار (`PREPROD`) والتشغيل الفعلي (`PRODUCTION`).

---

## 1. الروابط الرسمية المعتمدة (وفق وثائق ETA SDK)

| الخدمة | بيئة الاختبار (`PREPROD`) | بيئة الإنتاج (`PRODUCTION`) |
|---|---|---|
| **OAuth2 Token** | `https://id.preprod.eta.gov.eg/connect/token` | `https://id.eta.gov.eg/connect/token` |
| **ERP API Base** | `https://api.preprod.invoicing.eta.gov.eg` | `https://api.invoicing.eta.gov.eg` |
| **بوابة الفواتير** | `https://preprod.invoicing.eta.gov.eg` | `https://invoicing.eta.gov.eg` |
| **إرسال المستندات (v1.0)** | `POST /api/v1/documentsubmissions` | `POST /api/v1/documentsubmissions` |

---

## 2. خطوات الإعداد داخل NEXORA

1. من **الإعدادات / بيانات الشركة** تأكد من إدخال:
   - **رقم التسجيل الضريبي** (9 أرقام بدون شرطات).
   - **كود النشاط الضريبي** (`etaActivityCode`، مثال: `4610`).
   - **كود الفرع في ETA** (`etaBranchId`، افتراضيًا `0` للفرع الرئيسي).
2. من **الضرائب والفاتورة الإلكترونية (`/tax-eta`) ← تبويب إعدادات ربط ETA**:
   - اختر البيئة (`PREPROD` للاختبار أو `PRODUCTION` للإنتاج).
   - أدخل `Client ID` و `Client Secret` المستخرجين من بوابة ETA (يتم تشفير `Client Secret` تلقائيًا بخوارزمية **AES-256-GCM** قبل الحفظ في قاعدة البيانات).
   - اختر وضع التوقيع الإلكتروني (`Signer Mode`):
     - `MOCK_DEV`: للاختبار الداخلي وبيئة التطوير بدون USB Token.
     - `LOCAL_AGENT`: للربط مع خدمة التوقيع المحلية المرتبطة بـ **USB Token (Egypt Trust / MCDR)** على جهاز الشركة.
     - `HSM`: للربط مع خادم توقيع مركزي.

---

## 3. عقد خدمة التوقيع الإلكتروني المحلية (`Local Signer Agent`)

عند اختيار `LOCAL_AGENT` أو `HSM`، يرسل NEXORA طلب `POST` إلى `signerAgentUrl` (افتراضيًا `http://127.0.0.1:7777/sign`):

```json
// Request
{ "document": { /* ETA v1.0 Canonical JSON Payload */ } }

// Expected Response
{ "signature": "<Base64 CAdES-BES Signature>" }
```

---

## 4. الأكواد المرجعية المعتمدة (ETA SDK)

- **الضرائب:** `T1/V009` (قيمة مضافة 14%)، `T1/V001` (تصدير 0%)، `T1/V002` (معفى)، `T2/Tbl01` (ضريبة جدول نسبية)، `T4/W001` (خصم وإضافة مقاولات 1%)، `T4/W004` (خدمات 3%)، `T4/W010` (مهن حرة 5%)، `T5/ST01` (دمغة نسبية).
- **الوحدات (UN/ECE):** `EA` (قطعة)، `KGM` (كيلوجرام)، `MTR` (متر)، `LTR` (لتر)، `BOX` (صندوق)، `HUR` (ساعة).
- **التحقق قبل الإرسال (Pre-Send Validation):** يمنع النظام إرسال أي فاتورة B2B بدون رقم ضريبي (9 أرقام) أو فاتورة B2C بقيمة 50,000 جنيه فأكثر بدون رقم قومي (14 رقمًا)، ويعرض أخطاء واضحة بالعربي قبل الإرسال.
