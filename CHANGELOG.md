# Changelog — NEXORA Egyptian ERP

## [2.9.0] - 2026-12-10 — Phases 9 & 10 (CRM, Egyptian ERP Executive KPIs, Document Designer & Final QA)

### Added
- **Models & APIs (`/api/erp/*`):** `CrmLead` (Sales Pipeline + Lead-to-Customer conversion), `DocumentTemplate` (Document Designer print templates), and `/api/erp/dashboard-kpis` (live Egyptian alerts: ETA pending/rejected, Net VAT Payable, Checks due in 7 days, Trial Balance health, uncollected progress billings, low stock).
- **UI (`/crm-erp`):** `CrmAndDesigner.jsx`.
- **Final Documentation & QA:** `AUDIT.md`, `ASSUMPTIONS.md`, `CHANGELOG.md`, `docs/accounting-rules.md`, `docs/eta-integration.md`, `docs/user-guide-ar.md`, and updated `README.md`.
- **Tests:** 40/40 backend tests + 6/6 frontend tests + `eslint` (0 errors) + `vite build` (0 warnings).

## [2.8.0] - 2026-12-10 — Phase 8 (Fixed Assets, Auto Depreciation & Contracting Progress Billing)

### Added
- **Models:** `FixedAsset`, `Project`, `ProgressBilling` (مستخلصات مقاولات بمحتجز ضمان الأعمال).
- **Services:** `fixedAssetService.js` (Straight-line/Declining batch depreciation + disposal with capital gain/loss) & `projectService.js` (Progress Billing with retention, advance deduction, VAT 14%, WHT 1% and balanced GL posting).
- **API (`/api/assets-projects/*`) & UI (`/assets-projects`):** `AssetsAndProjects.jsx`.
- **Tests (`assetsProjectsPhase8.test.js`):** Passed with balanced Trial Balance & healthy Integrity Check.

## [2.7.0] - 2026-12-10 — Phase 7 (Egyptian HR, Social Insurance Law 148 & Payroll)

### Added
- **Models:** `PayrollSettings` (configurable yearly Egyptian Social Insurance limits/rates, progressive income tax brackets, personal exemption, stamp duty), `Employee` (14-digit National ID, insurable wage, Egyptian IBAN), `PayrollRun`.
- **Service (`backend/services/payrollService.js`):** Clamped insurable wage, progressive annual/monthly income tax engine, and automated balanced payroll journal posting via `PostingService`.
- **API (`/api/hr/*`) & UI (`/hr-payroll`):** `HrPayroll.jsx`.
- **Tests (`hrPayrollPhase7.test.js`):** 37/37 backend tests passing with balanced Trial Balance & healthy Integrity Check.

## [2.6.0] - 2026-12-10 — Phase 6 (EAS Financial Statements, Account Statement & Aging)

### Added
- **Service (`backend/services/financialReportsService.js`):** General Ledger / Account Statement (Section 5.7 with Opening Balance, Running Balance, Debit/Credit-only & Exclude-Opening filters), EAS Income Statement, EAS Balance Sheet (`Assets === Liabilities + Equity`), Direct Cash Flow Statement, and AR/AP Aging Report (0–30 / 31–60 / 61–90 / 90+).
- **API (`/api/reports/*`) & UI (`/reports`):** `FinancialReports.jsx` with Excel export.
- **Tests (`financialReportsPhase6.test.js`):** Cross-report mathematical reconciliation verified (36/36 backend tests passing).

## [2.5.0] - 2026-12-10 — Phase 5 (Purchasing, Suppliers, 3-Way Match, Landed Cost, LC & Form 41)

### Added
- **Models:** `Supplier` (Egyptian Tax ID & IBAN), `PurchaseDocument` (PR/PO/GRN/Supplier Invoice/Return with Landed Cost & 3-Way Match), `LetterOfCredit` (LC).
- **Service (`backend/services/purchasingService.js`):** Proportional Landed Cost capitalization into Weighted Average Cost, 3-Way Match verification, automated Supplier Invoice journals (Inventory + VAT Input 14% / AP + WHT Form 41), Form 41 quarterly report, and LC open/settle journals.
- **API (`/api/purchasing/*`) & UI (`/purchasing-erp`):** `PurchasingErp.jsx`.
- **Tests (`purchasingPhase5.test.js`):** 35/35 backend tests passing with balanced Trial Balance & healthy Integrity Check.

## [2.4.0] - 2026-12-10 — Phase 4 (Egyptian Taxes & ETA e-Invoice / e-Receipt)

### Added
- **Verified Official ETA SDK Reference Codes (`backend/seed/etaReferenceCodes.js`):** Official `PREPROD` & `PRODUCTION` URLs, Tax Types (`T1/V009`, `T2/Tbl01`, `T4/W001`, `T4/W004`, `T4/W010`, `T5/ST01`), and UN/ECE unit codes (`EA`, `KGM`, `MTR`, `LTR`, `BOX`, `HUR`, `DAY`, `MON`).
- **Models:** `TaxConfig` (configurable tax rules & thresholds), `EtaConfig` (AES-256-GCM encrypted client secret + Signer mode), `EtaSubmission` (idempotent queue/status/UUID log).
- **Services:** `taxEngineService.js` (2- and 5-decimal tax engine + monthly VAT Return report), `etaSignerService.js` (abstract Signer interface: `MOCK_DEV` & `LOCAL_AGENT`/`HSM`), `etaService.js` (Pre-send Validation in Arabic, ETA v1.0 JSON builder, OAuth2 submission & cancellation).
- **API (`/api/tax-eta/*`), UI (`/tax-eta`), & Docs (`docs/eta-integration.md`).**
- **Tests (`taxEtaPhase4.test.js`):** 33/33 backend tests passing.

## [2.3.0] - 2026-12-10 — Phase 3 (Egyptian Tax Sales, POS, Multi-Warehouse & Auto COGS)

### Added
- **Models:** `Warehouse`, `StockBalance` (Weighted Average Cost + Batches), `StockTransfer`, `SalesInvoice` (Quotations, Sales Orders, Tax/Service Invoices, POS Receipts, Credit/Debit Notes), plus Egyptian ERP fields on `Customer` (B2B/B2C/B2G, 9-digit Tax ID, 14-digit National ID, Credit Limit) and `Product` (SKU, Barcode, UN/ECE unit, EGS/GS1, VAT rate, Weighted Average Cost).
- **Services:** `inventoryService.js` (weighted avg cost, no-negative-stock enforcement, inter-warehouse transfers) and `salesErpService.js` (line-by-line discount/bonus/VAT 14%, Quotation -> Tax Invoice conversion, automatic Revenue/VAT & COGS double-entry journals via `PostingService`).
- **API (`/api/erp-sales/*`) & UI (`/sales-erp`):** `SalesErp.jsx` + bilingual Egyptian Tax Invoice print template (`taxInvoicePrintTemplate.js`).
- **Tests (`salesInventoryPhase3.test.js`):** 29/29 backend tests passing with balanced Trial Balance & healthy Integrity Check.

## [2.2.0] - 2026-12-10 — Phase 2 (Treasury, Vouchers, Egyptian Checks & Bank Reconciliation)

### Added
- **Models:** `TreasuryAccount` (safes, banks with Egyptian IBAN validation, wallets/InstaPay), `Voucher` (multi-line Payment/Receipt/Transfer vouchers with auto-computed Arabic/English EGP Tafqeet), `Check` (Egyptian commercial papers lifecycle), `BankReconciliation`.
- **Service (`backend/services/treasuryService.js`):** Automated double-entry journal posting via `PostingService`, Check lifecycle transitions (`UNDER_COLLECTION` -> `DEPOSITED` -> `COLLECTED`/`BOUNCED`/`ENDORSED`; `ISSUED` -> `CLEARED`/`BOUNCED`), voucher reversal, payment-method stats, and bank statement auto-matching.
- **API (`/api/treasury/*`) & UI (`/treasury`):** Full `Treasury.jsx` screen with payment-method summary cards, multi-line voucher creation (Save / Save & Print), bilingual printable voucher with signatures & IBAN (`voucherPrintTemplate.js`), WhatsApp share, checks tab, and bank reconciliation tab.
- **Tests (`treasuryPhase2.test.js`):** 25/25 backend tests passing with balanced Trial Balance & healthy Integrity Check.

## [2.1.0] - 2026-12-10 — Phase 0 & Phase 1 (Accounting Core / النواة المحاسبية المصرية)

### Added
- **Phase 0 Audit & Architecture:**
  - `AUDIT.md` — full codebase, schema, accounting, tax, RBAC, security, and Gap Analysis audit.
  - `ASSUMPTIONS.md` — documented Egyptian ERP defaults (EAS, EGP, VAT 14% configurable, Weighted Average, etc.).
- **Phase 1 Accounting Core (Backend):**
  - Exact BigInt decimal engine (`backend/utils/decimal.js`) + `Decimal128` storage (eliminating IEEE-754 float drift).
  - Arabic & English EGP Tafqeet (`backend/utils/tafqeet.js`) supporting masculine/feminine agreement, duals, plurals, accusative, thousands, millions, billions, and piasters.
  - Multi-company & multi-branch models: `Company`, `Branch`, `CostCenter`, `Currency`.
  - Accounting models: `Account` (hierarchical EAS Chart of Accounts), `FiscalYear` (12 monthly periods with OPEN/CLOSED/LOCKED states), `DocumentSequence` (atomic gapless sequential numbering), `PostingProfile` (configurable GL account mapping), `JournalEntry` (server-enforced double-entry balance), `AuditLog` (append-only immutable trail), and `Role` (granular RBAC).
  - Centralized `PostingService` (`backend/services/postingService.js`): draft, post, reverse (no delete of posted entries), fiscal year closing to Retained Earnings, Trial Balance, and Integrity Check.
  - Idempotent Egyptian ERP seed (`backend/seed/egyptianCoa.js`, `backend/seed/erpSeed.js`) with 40+ EAS accounts, 5 currencies, 8 Egyptian RBAC roles, and default fiscal year.
  - REST APIs mounted at `/api/org/*` and `/api/accounting/*`.
  - Unit & integration tests (`decimalAndTafqeet.test.js`, `accountingCore.test.js`) — 21/21 backend tests passing.
- **Phase 1 General Ledger UI (Frontend):**
  - New `/general-ledger` page (`src/pages/GeneralLedger.jsx`) with tabs for Journal Entries (create/post/reverse), Chart of Accounts (search/filter/add), Trial Balance, Fiscal Periods (open/close), Audit Log, and 1-click Integrity Check.
  - Localized Arabic accounting error messages in `src/utils/errorMessages.js`.
