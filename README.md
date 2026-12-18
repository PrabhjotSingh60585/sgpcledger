# SGPC Ledger — Institutional Accounting & School ERP Platform

[![CI Security & Release Gate](https://github.com/PrabhjotSingh60585/sgpcledger/actions/workflows/security-checks.yml/badge.svg)](https://github.com/PrabhjotSingh60585/sgpcledger/actions/workflows/security-checks.yml)
[![Node.js 24](https://img.shields.io/badge/node-24.x-brightgreen.svg)](https://nodejs.org)
[![Next.js 15](https://img.shields.io/badge/Next.js-15.5.29-black.svg)](https://nextjs.org)
[![TypeScript 5](https://img.shields.io/badge/TypeScript-5.x-blue.svg)](https://www.typescriptlang.org)

**SGPC Ledger** is a multi-tenant, Chartered Accountant–grade institutional accounting and school management ERP developed for institutions governed by the **Shiromani Gurdwara Parbandhak Committee (S.G.P.C.)**.

The current application target is the responsive web app and PWA. Android and desktop packaging have been removed while those clients are redesigned.

The platform enforces the core principle:
> **One business event → One controlled transaction → Multiple linked outcomes → One single source of truth.**

---

## 1. Core Architectural Pillars

### P0 — Central Posting Engine & Double-Entry Accounting
- Every financial event (fee collections, bills, advances, salaries, bank settlements) is recorded as an immutable source event under `accounting_source_events`.
- Journals are posted server-side via `POST /api/accounting/post` inside transactional boundaries.
- Journals must balance strictly: $\sum \text{Debit} = \sum \text{Credit}$.
- Idempotency is enforced by unique deterministic keys; duplicate webhook deliveries or re-imports never generate duplicate journal postings.

### P0 — Accounting Period Locking
- Financial periods can be locked by authorized central roles (Auditors, Central Admin, Secretary Education) via `POST /api/accounting/periods`.
- Direct postings into closed periods are rejected server-side.
- Corrections to closed periods require an audited adjustment voucher (`isAdjustment: true`) with an explicit audit reason of at least 8 characters.

### P1 — Unified Fee Calculation & Concession Engine
- Unifies student fee calculations across the Parent Portal, Cash-Desk Fee Ledger, and SGPC 16-Column Audit Reports.
- Formula enforced across all modules:
  $$\text{Net Outstanding} = \text{Gross Dues} - \text{Approved Discounts} + \text{Effective Fines} - \text{Verified Paid}$$
- Concessions (tuition percentages, fixed waivers, transport allowances) and fines are calculated mathematically rather than merely displayed as descriptive labels.

### P0 — Security & Multi-Tenant Branch Isolation
- Strict server-enforced role-based access control (RBAC).
- Operational roles (`Principal`, `Branch Manager`, `Staff`) are strictly restricted to their designated `branchId`.
- Central roles (`Secretary Education`, `Auditor`, `Admin`, `Head Office`) receive institution-wide oversight without bypassing audit trails.
- System Super Admin / Developer roles manage platform configuration but do not inherit operational approval authorities.

---

## 2. System Architecture & Feature Register

| Capability | Module | Status | Core File / API | Verification Evidence |
|---|---|---|---|---|
| **Central Posting Engine** | Core Accounting | **Verified** | `src/lib/accounting-integration.ts`<br>`POST /api/accounting/post` | `scripts/accounting-integration.test.js` (28/28 pass) |
| **Period Locking** | Core Accounting | **Verified** | `src/lib/accounting-integration.ts`<br>`GET/POST /api/accounting/periods` | `scripts/accounting-integration.test.js` (passes) |
| **Unified Fee Calculation** | School ERP / Fees | **Verified** | `src/lib/fee-calculation.ts`<br>`src/lib/student-fee-report.ts` | Mathematical reconciliation tests (passes) |
| **Fee Concession Reports** | Reporting | **Verified** | `src/app/dashboard/reports/class-fee-summary/` | Live Firestore aggregate sync |
| **Payment Gateway Webhooks** | Fee Collection | **Verified** | `src/app/api/coupi/webhook/`<br>`src/app/api/razorpay/verify/` | Server-side signature verification |
| **Branch Scope & RBAC Migration** | Security & Auth | **Verified** | `scripts/migrate-rbac.js` | `scripts/rbac-migration.test.js` (4/4 pass) |
| **Release & Security CI Gate** | DevOps / Quality | **Verified** | `.github/workflows/security-checks.yml` | Blocking CI passes (audit, tests, typecheck) |
| **Biometric Attendance** | ERP / HR | **Verified** | `src/app/api/biometric/sync/route.ts` | Biometric push endpoint & deduplication |
| **Student Lifecycle & Enrolment** | ERP / Academics | **Verified** | `src/app/dashboard/student/` | Student CRUD, sibling links, fee structures |
| **Bank Reconciliation (BRS)** | Accounting | **Verified** | `src/app/dashboard/brs/`<br>`GET/POST /api/banking/reconciliation-lock` | `scripts/bank-reconciliation-automation.test.js` (6/6 pass) |
| **Budget vs Actual** | Budgeting | **Partial** | `src/app/dashboard/budgets/` | Excel 2026-27 model sync & workflow tests pass |
| **Payroll Accounting** | HR & Payroll | **Verified** | `src/app/dashboard/salary/`<br>`POST /api/accounting/payroll-accrual` | Stage approval + server accrual hook (`accounting-integration.test.js`) |
| **Vercel AI Gateway & Connect Centre** | AI & Governance | **Verified** | `src/app/dashboard/ai-connect/`<br>`src/app/dashboard/super-admin/` (`ai_gateway_settings`)<br>`/api/ai-connect`, `/api/settings/ai` | `scripts/ai-gateway-only.test.js` & `scripts/ai-routing.test.js` (40/40 pass) |
| **Purchase-to-Payment** | Procurement | **Partial** | `src/app/dashboard/inventory/` | PO, stock ledger, duplicate invoice checks |
| **Chart of Accounts / Day Book** | Accounting | **Partial** | `src/lib/accounts-store.ts`<br>`src/app/dashboard/accounts/` | Dual-mode: Local cache + live server feed |
| **Tally XML Integration** | Integration | **Partial** | `src/app/api/tally/route.ts` | Tally XML import endpoint with mapping validation |

---

## 3. Verification & Quality Assurance Suite

All security checks and tests are non-blocking gates in CI. Execute locally using:

```bash
# 1. Run RBAC multi-tenant authorization suite
npm run test:rbac

# 2. Run CA-grade accounting integration suite (Journals, Approvals, Period Locking, Fees)
npm run test:accounting

# 3. Run Bank Reconciliation (BRS) automation & server lock suite
npm run test:brs

# 4. Run full unit & integration test suite (311+ checks)
npm test

# 5. Validate Firestore security rules & branch isolation
npm run test:rules

# 6. Run dependency vulnerability audit gate
npm run audit:gate

# 7. ESLint & full TypeScript static type verification
npx eslint . --quiet
npm run typecheck

# 8. Next.js 15 production & Vercel builds
npm run build
npm run build:vercel
```

---

## 4. Key Documentation Links

- [Branch Workflow & Integration Register](docs/BRANCH_WORKFLOW_INTEGRATION_REGISTER.md): Exhaustive operational contracts and state transitions.
- [Biometric Attendance Beginner Setup Guide](docs/BIOMETRIC_SETUP_BEGINNER_GUIDE.md): Step-by-step instructions for all seven attendance setup methods, including Realtime FK Server limitations.
- [Auditor Control Centre Architecture](docs/AUDITOR_CONTROL_CENTRE_IMPLEMENTATION.md): Central audit workflows and voucher controls.
- [Secretary Education Oversight](docs/SECRETARY_EDUCATION_OVERSIGHT_EXTENSION.md): High-value approval thresholds (>₹5,000) and sanctions.

---

## 5. Deployment

Purchase workflow scans and compiled dossiers use Firebase Storage so Firestore purchase-order records stay below the document-size limit. Create/enable a Firebase Storage bucket, set `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` to that exact bucket name in local/Vercel configuration, and redeploy the app. Then deploy the included branch-scoped Storage rules:

```bash
firebase deploy --only storage
```

The Storage bucket must allow browser reads from the deployed app origin so the serial dossier compiler can fetch and embed uploaded originals. Uploads fail explicitly if the bucket is missing or the rules deny access.

Deploy to Firebase App Hosting:
```bash
firebase deploy
```
*Never commit `.env`, `.keystore`, or service account keys.*
