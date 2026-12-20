# دليل التشغيل والإنتاج (Production Runbook) — ميزان (Mizan / NEXORA ERP)

> آخر تحديث: ديسمبر 2026 — فرع `chore/production-hardening`

## 1. النشر (Deployment) على Vercel
- **الخدمات (`vercel.json`):**
  - `app`: `frontend/` — بناء إنتاجي صريح `NODE_ENV=production npm run build` ← `dist/`
  - `backend`: `backend/` — Express 5 (`index.js`) يستقبل `/api/(.*)` و `/health`
- **خطوات النشر:**
  1. افتح Pull Request من `chore/production-hardening` إلى `main`.
  2. تأكد من نجاح **GitHub Actions CI** (`backend tests`، `frontend lint`، `frontend build`).
  3. بعد الدمج في `main` ينشر Vercel تلقائياً.
  4. تحقّق من `GET /health` ← يجب أن يعيد `{ "status": "ok", "database": "connected" }` (دون أي `missingEnv`).

## 2. التراجع السريع (Instant Rollback على Vercel)
1. افتح لوحة Vercel ← المشروع `business-manager` ← **Deployments**.
2. اختر آخر نسخة **Production** مستقرة قبل العطل.
3. اضغط قائمة `...` ← **Promote to Production** (يعود فوراً خلال ثوانٍ بدون إعادة بناء).

## 3. متغيرات البيئة المطلوبة في الإنتاج (لا تُحفظ في Git)

| المتغير | الخدمة | الغرض |
| :--- | :---: | :--- |
| `NODE_ENV` | `backend` | يجب أن يكون `production` |
| `MONGODB_URI` | `backend` | رابط MongoDB Atlas |
| `JWT_SECRET` | `backend` | سر عشوائي قوي (≥ 32 حرفاً) |
| `CORS_ORIGIN` | `backend` | قائمة النطاقات المسموحة مفصولة بفاصلة (بدون `*`) |
| `UPSTASH_REDIS_REST_URL` | `backend` | (موصى به) Rate Limiting موزع في Serverless |
| `UPSTASH_REDIS_REST_TOKEN` | `backend` | (موصى به) توكن Upstash REST |
| `GMAIL_USER` / `GMAIL_APP_PASSWORD` | `backend` | إرسال رموز OTP لاستعادة كلمة المرور |
| `ALLOW_ETA_MOCK_SIGNER` | `backend` | **ممنوع** في الإنتاج؛ يُضبط `LOCAL_AGENT` أو `HSM` |

## 4. النسخ الاحتياطي والاسترجاع (MongoDB Atlas Backup & Restore)
- **التفعيل:** MongoDB Atlas ← Cluster ← **Backup** ← تفعيل Continuous / Daily Snapshots.
- **تجربة الاسترجاع (Restore Drill — يجب تنفيذها ربع سنوياً):**
  1. اختر لقطة (Snapshot) حديثة في Atlas.
  2. استخدم **Restore to Cluster** نحو cluster تجريبي منفصل (ممنوع الكتابة فوق الإنتاج مباشرة).
  3. اربط نسخة اختبار محلية وتحقق من سلامة القيود وميزان المراجعة (`GET /api/accounting/integrity-check`).
  4. سجّل تاريخ التجربة وزمن الاسترجاع (RTO).

## 5. إعداد المراقبة والأخطاء (Sentry Checklist)
1. أنشئ مشروعين في Sentry: `mizan-backend` (Node/Express) و`mizan-frontend` (React).
2. ثبّت `@sentry/node` و`@sentry/react` وأضف `SENTRY_DSN` / `VITE_SENTRY_DSN` في Vercel Env Vars.
3. فعّل `beforeSend` لإخفاء `cookies`, `authorization`, `password`, و`otp` قبل الإرسال.

## 6. تجهيز التوقيع الإلكتروني الحقيقي لمنظومة ETA
- في الإنتاج (`NODE_ENV=production`)، `MOCK_DEV` معطّل برمجياً ويرفع خطأ صريحاً.
- شغّل Agent محلي متصل بـ USB Token أو HSM واضبط `signerMode` إلى `LOCAL_AGENT` أو `HSM` و`signerAgentUrl` من شاشة إعدادات الضرائب/ETA.

## 7. الأعطال الشائعة والتعامل السريع

| العطل | السبب المحتمل | الحل |
| :--- | :--- | :--- |
| `502 / 503` في `/health` | انقطاع MongoDB Atlas أو IP Allowlist | راجع حالة Atlas وNetwork Access وLogs Vercel |
| `403 COMPANY_ACCESS_DENIED` | محاولة تمرير `X-Company-Id` لشركة خارج عضوية المستخدم | سلوك أمني صحيح — تأكد من عضوية المستخدم |
| `403 CSRF_ORIGIN_MISMATCH` | نطاق الواجهة غير مدرج في `CORS_ORIGIN` | أضف النطاق الدقيق في `CORS_ORIGIN` على Vercel |
| `429 RATE_LIMITED` | تجاوز حد المحاولات (15/15د للدخول أو 3/ساعة للـ OTP) | انتظر `Retry-After` أو راجع محاولات الهجوم |
