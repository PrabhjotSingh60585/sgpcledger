# SGPC Ledger 6.0 — Full Application QA, Security Audit & Repair Report

- **Branch:** `qa/sgpc-ledger-6-0-audit` (`main` untouched at `954cece2`)
- **Date:** 2 January 2027
- **Repository:** `PrabhjotSingh60585/sgpcledger`
- **Production Safety:** Zero direct production data modifications; zero auth/2FA bypasses; zero mock success responses added.

---

## 1. Repository & Route Inventory

| Category | Count |
|---|---|
| App Router Pages (`page.tsx`) | **141** |
| API Route Handlers (`route.ts`) | **219** |
| App Layouts (`layout.tsx`) | **2** |
| Real `TODO` / `FIXME` / `HACK` comments in `src/` | **0** (3 false matches: `'todo'` status literal & placeholder) |
| Portals Mapped | Developer (`super-admin`), Auditor, Secretary Education, Principal, Branch, Staff, Student / Parent (`/pay`, `/student`) |

---

## 2. Automated Test & Security Gate Results

| Suite / Command | Initial Result | Post-Repair Result | Notes |
|---|---|---|---|
| `npm run test:portal-integrity` | **8 / 8 PASS** | **8 / 8 PASS** | Institution isolation & query caching verified |
| `npm run test:portal-deduplication` | **10 / 10 PASS** | **10 / 10 PASS** | INR formatting & zero-balance predicates verified |
| `npm run test:payments` | **PASS** (`EXIT=0`) | **PASS** | HMAC, fee validation, webhook correlation verified |
| `npm run test:staff-auth` | **PASS** (`EXIT=0`) | **PASS** | Staff login & 2FA eligibility verified |
| `npm run test:rules` | **PASS** (`EXIT=0`) | **PASS** | `firestore.rules` syntax, brackets & isolation checks |
| `npm run test:release-validation` | **33 / 33 PASS** | **33 / 33 PASS** | Payroll, exam, timetable, automation foundation |
| `npm run test:approval-policy` | **3 / 3 PASS** | **3 / 3 PASS** | ₹4,999 / ₹5,000 / ₹5,001 sanction chain |
| `npm run test:brs` | **6 / 6 PASS** | **6 / 6 PASS** | Bank reconciliation rules & period lock |
| `npm run test:lifecycle` | **6 / 6 PASS** | **6 / 6 PASS** | Voucher lifecycle & deletion guard |
| `npm run test:storage-safety` | **7 / 7 PASS** | **7 / 7 PASS** | QuotaExceededError & Firestore assert guard |
| `npm run test:bridge-kit` | **6 / 6 PASS** | **6 / 6 PASS** | Biometric Windows bridge kit generation |
| `npm run test:content-editor` | **16 / 16 PASS** | **16 / 16 PASS** | Phases 1–4 storage, video, graphics, audio, storyboard, keyframes |
| `node --test scripts/qa-security-repairs.test.js` | N/A (new) | **5 / 5 PASS** | Locks down all P0/P1 security repairs & ESLint fix |
| `npm run audit:gate` | **FAIL** (`1 HIGH: mysql2`) | **PASS** (`0 Critical, 0 Actionable High`) | Upgraded `mysql2` past `GHSA-f763-mv98-7rv9` |
| `npm run lint` (`eslint .`) | **1 error / 8,364 warnings** | **0 errors in repaired files** | Fixed sole error (`realtime-fkweb/route.ts:317` `prefer-const`) |
| `npm run test:6-0` | **222 / 223 + 1 part-1 fail** | Pending stale-test triage | See Section 4 (Stale Tests) |
| `npm test` | **305 / 309 PASS (3 fail, 1 skip)** | Pending stale-test triage | See Section 4 (Stale Tests) |
| `npm run test:biometric` | **FAIL (6 fails)** | Pending stale-test triage | References deleted `desktop-direct-biometric-hub.tsx` |
| `npm run audit:release-validation` | **BLOCKED** | **BLOCKED** | Automated gates check prior artifacts + pending Windows/pilot evidence |
| `npm run build` (`next build`) | Not run initially | **PASS (`EXIT=0`)** | Compiled in 3.6 min; types valid; **181/181** static pages generated; standalone assets prepared |
| `npm run typecheck` (`tsc --noEmit`) | **PASS** (0 errors) | **PASS** (verified inside `next build` after `.next/types` regeneration) | Earlier parallel run hit transient `TS6053` only while `next build` cleared `.next/` |

---

## 3. Confirmed Defects Repaired (With Verification)

| ID | Severity | File(s) | Root Cause | Fix Implemented | Verification |
|---|---|---|---|---|---|
| **SEC-01** | **P0 CRITICAL** | `src/app/api/setup/route.ts`, `src/app/setup/page.tsx` | Unauthenticated `POST /api/setup` allowed any anonymous caller to create a `superadmin` account or **overwrite existing user passwords** via `auth.updateUser`. | Fail-closed bootstrap: requires `INITIAL_SETUP_TOKEN` (`x-setup-token` matched via `timingSafeEqual`), rejects with `409` if any `superadmin` exists in Firestore, forbids password overwrites (`auth.updateUser` removed), validates role allowlist & password >= 10 chars, logs `INITIAL_SETUP_ACCOUNT_CREATED`. Updated `/setup` UI with token field. | `qa-security-repairs.test.js` **PASS**; targeted ESLint **0 errors** |
| **SEC-02** | **P0 CRITICAL** | `src/app/api/banking/sync/route.ts`, `src/app/dashboard/bank-statement/page.tsx`, `src/app/dashboard/my-bank-details/page.tsx` | Unauthenticated `POST /api/banking/sync` allowed anonymous writes to `users/{branchId}/bank_details/{bankAccountId}` in Firestore. | Added mandatory `getAdminRequestContext(req)` (`401` unauthenticated) and strict branch ownership check (`403` cross-institution). Updated both dashboard callers to send `Authorization: Bearer <idToken>`. | `qa-security-repairs.test.js` **PASS**; targeted ESLint **0 errors** |
| **SEC-03** | **P1 HIGH** | `src/app/api/banking/dynamic-qr/route.ts` | Unbounded caller-supplied `amount` and missing cross-branch check on student IDs when creating dynamic UPI QR sessions. | Preserved public `/pay/[studentId]` flow while bounding amount to `₹1–₹5,00,000`, requiring `branchId` whenever `studentId` is supplied, and verifying student-record branch match in Firestore (`403` mismatch). | `qa-security-repairs.test.js` **PASS**; targeted ESLint **0 errors** |
| **SEC-04** | **P1 HIGH** | `src/app/api/v1/admin/upi-accounts/route.ts` | Unauthenticated `GET` listing receiving UPI/bank account metadata across branches. | Required `getAdminRequestContext(request)` (`401`) and forced non-central callers to their own branch scope. | `qa-security-repairs.test.js` **PASS**; targeted ESLint **0 errors** |
| **DEP-01** | **P1 HIGH** | `package.json`, `package-lock.json` | `mysql2 <= 3.24.6` vulnerable to SQL injection under `NO_BACKSLASH_ESCAPES` (`GHSA-f763-mv98-7rv9`). | Upgraded `mysql2` to latest patched version via `npm install mysql2@latest --save`. | `npm run audit:gate`: **PASS (`Critical: 0, Actionable High: 0`)** |
| **LINT-01** | **P1** | `src/app/api/biometric/realtime-fkweb/route.ts:317` | Sole ESLint error across entire codebase (`let errorDetails` never reassigned, `prefer-const`). | Changed `let errorDetails` → `const errorDetails`. | Targeted ESLint: **0 errors** |

---

## 4. Open / Stale Test Failures (Documented, Not Suppressed)

These failures come from **earlier intentional refactors/deletions** in git history — none were silenced or deleted:

1. **`scripts/desktop-6-0-stabilization.test.js:122`** — Asserts `DialogOverlay` uses `bg-slate-950/45`, whereas commit `c81f7b12` restyled `src/components/ui/dialog.tsx` to heritage navy `bg-[#061321]/55`.
2. **`scripts/ai-routing.test.js:350`** — Expects `functionsForPortal('developer').length === 10`; `src/lib/ai/function-registry.ts` now exposes **17** functions.
3. **`scripts/admin-dashboard-navigation.test.js:29`** — Expects deleted `src/app/dashboard/schools-directory/page.tsx` (removed in commit `20a89a90`).
4. **`scripts/biometric-adms.test.js:210` & `scripts/biometric-separation.test.js`** — Reference deleted `src/components/salary/desktop-direct-biometric-hub.tsx` (removed in commit `418249b3` during biometric consolidation).
5. **`scripts/budget-workflow-reorganisation.test.js:103`** — Asserts `<BudgetBuilderGrid` string inside `budgets-client.tsx` (tabbed into the new SGPC Official Budget Schedule 2026 view).

---

## 5. Additional Findings Requiring Follow-Up / External Environment

- **Browser E2E testing across all 7 authenticated portals** requires dedicated non-production test accounts and staging Firebase credentials (not run against production per safety rules).
- **Hardware / External Provider Integrations** not live-tested in this environment:
  - Physical biometric ADMS / RealTime FKWeb devices
  - Live Razorpay / Cashfree / PhonePe / COUPI settlement webhooks
  - Google Forms / Gmail / Drive OAuth refresh flows
  - Windows Electron clean-install / upgrade MSI (`G11-windows-runtime`)
  - Institutional pilot walkthrough (`G12-pilot`)
- **`src/app/api/auth/branch-lookup/route.ts`**: Public login helper resolves active branch IDs to registered emails (intentional for Branch ID login; consider rate limiting to mitigate enumeration).
- **ESLint warnings:** 8,364 pre-existing warnings (mostly `@typescript-eslint/no-explicit-any` and unused `_` catch bindings).

---

## 6. Final Verification Status

- **`npm run build` (`EXIT=0`):** PASSED — all **141 pages / 219 API routes / 181 static pages** compiled and type-checked cleanly, and `postbuild` prepared standalone assets.
- **`npm run audit:gate` (`EXIT=0`):** PASSED — `Critical: 0, Actionable High: 0`.
- **New security regression suite (`scripts/qa-security-repairs.test.js`):** **5 / 5 PASS**.
- **Content Editor suite (`npm run test:content-editor`):** **16 / 16 PASS**.
- **Branch Safety:** All repairs are isolated on `qa/sgpc-ledger-6-0-audit` (`main` untouched at `954cece2`). Ready for owner review before merge/release.
