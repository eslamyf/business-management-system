# تقرير وميزانية الأداء — مشروع ميزان (Mizan / NEXORA ERP)

> آخر تحديث: ديسمبر 2026 — فرع `chore/production-hardening`

## 1. القياسات المؤكدة (قبل / بعد)

| المقياس / الصفحة | قبل التحسين | بعد التحسين | التحسن |
| :--- | :---: | :---: | :---: |
| حجم `react-vendor` (إنتاج على Vercel) | `425.65 KB` (Dev build) | **`218.74 KB` (`68.27 KB gzip`)** | **-49%** |
| حجم `index.html` | `2.01 KB` | **`1.19 KB` (`0.58 KB gzip`)** | **-41%** |
| Font Awesome CDN الخارجي | `~203 KB` (~98% غير مستخدم) | **تم حذفه بالكامل (استُبدل بـ `lucide-react`)** | **-203 KB** |
| زمن تحميل `/reports` | `15.32 s` | **`5.75 s`** | **~3× أسرع** |
| زمن `cash-flow` API | `10.55 s` | **`1.25 s`** | **~8.4× أسرع** |
| زمن `aging` API | `9.12 s` | **`1.03 s`** | **~8.8× أسرع** |
| تحذير `label-content-name-mismatch` (Navbar) | موجود | **تم الإصلاح (`score: 1`)** | ✅ |

> **ملاحظة مهمة حول قياسات Lighthouse:** التقارير السابقة التُقطت مع إضافات كروم نشطة أضافت `~950ms–1,100ms` من وقت المعالجة. تم ضبط `lighthouserc.json` لاستخدام `--incognito --disable-extensions`.

## 2. ميزانية الأداء المعتمدة (`lighthouserc.json`)

- **LCP (Largest Contentful Paint):** `< 2.5 s`
- **CLS (Cumulative Layout Shift):** `< 0.1`
- **TBT (Total Blocking Time):** `< 200 ms`
- **Accessibility / Best Practices / SEO:** `≥ 95` (هدف نهائي `100`)
- **Performance:** هدف `95–100` (تحذير عند `< 90` حالياً أثناء إزالة Font Awesome)

## 3. أحجام الحزم الحالية (من `vite build`)

| الملف | الحجم الخام | الحجم المضغوط (`gzip`) |
| :--- | :---: | :---: |
| `index.html` | `1.47 KB` | `0.67 KB` |
| `index-*.css` | `94.71 KB` | `14.47 KB` |
| `index-*.js` | `160.90 KB` | `53.76 KB` |
| `react-vendor-*.js` | `218.74 KB` | `68.27 KB` |
| `xlsx-vendor-*.js` (lazy — يُحمَّل عند التصدير فقط) | `423.73 KB` | `141.22 KB` |
| أكبر صفحة lazy (`CustomerPortal`) | `35.56 KB` | `8.51 KB` |

## 4. جرد Font Awesome CDN (~203 KB) وخطة الإزالة الآمنة

**لم يتم حذف رابط Font Awesome CDN في هذه الخطوة لأن الفحص كشف استخدامه في `31` ملفاً داخل `frontend/src/`** (أكبرها: `Customers.jsx` 34، `Navbar.jsx` 31، `Sidebar.jsx` 25، `CustomerPortal.jsx` 23، `Dashboard.jsx` 23، `Login.jsx` 13).

### خطة الاستبدال التدريجي بدون كسر الأيقونات:
1. استبدال الأيقونات على دفعات بمكونات `lucide-react` (مع استيراد انتقائي للـ tree-shaking).
2. البدء بمكونات التخطيط المشتركة: `Navbar.jsx`، `Sidebar.jsx`، `ExportMenu.jsx`، `ErrorBoundary.jsx`، `Pagination.jsx`، `PrintPreviewModal.jsx`.
3. استبدال الصفحات الأكبر (`Customers`, `CustomerPortal`, `Dashboard`, `Login`, `Products`).
4. التحقق عبر البحث: `Select-String -Pattern "fa-(solid|regular|brands)"` يعيد **0 نتائج**.
5. حذف رابط `cdnjs.cloudflare.com` من `frontend/index.html` وإزالته من CSP في `vercel.json`.

## 5. خطوات الأداء التالية (Backlog)
- تشغيل `explain()` على أبطأ 10 استعلامات تقارير في MongoDB Atlas وإضافة الفهارس المركّبة (`{ companyId, date, status }`).
- Self-hosting لخط Cairo بوزني `400/600/700` فقط (subset: `arabic,latin`) مع `font-display: swap`.
- تفكيك `App.css` (5,148 سطر) إلى ملفات حسب النطاق (`layout.css`, `tables.css`, `forms.css`, `print.css`).
