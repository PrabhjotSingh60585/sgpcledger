# SGPC Ledger 6.0 — Regression Test Report

**Execution Date:** 2 January 2027  
**Branch:** `qa/sgpc-ledger-6-0-audit`

## Passing Suites (Batch 2 Post-Repair Verification)
| Command / Suite | Result | Duration |
|---|---|---|
| `node --test scripts/adversarial-security.test.js scripts/qa-security-repairs.test.js scripts/content-editor-foundation.test.js` | **26 / 26 PASS** | 287 ms |
| `npm run test:payments` | **21 / 21 PASS** | 14.3 s |
| `npm run test:staff-auth` | **14 / 14 PASS** | 7.6 s |
| `npm run test:rules` (`firestore.rules`) | **PASS** | <1 s |
| `npm run audit:gate` | **PASS** (`Critical: 0, Actionable High: 0`) | <5 s |
| `npm run typecheck` (`tsc --noEmit`) | **PASS** (`EXIT=0`, 0 errors) | 2m 41s |
| `npm run build` (`next build`, Batch 1 baseline) | **PASS** (`EXIT=0`, 181/181 static pages) | 12m 5s |

## Passing Suites (Batch 1 Baseline — Untouched Modules)
| Command / Suite | Result |
|---|---|
| `npm run test:portal-integrity` | **8 / 8 PASS** |
| `npm run test:portal-deduplication` | **10 / 10 PASS** |
| `npm run test:release-validation` | **33 / 33 PASS** |
| `npm run test:approval-policy` | **3 / 3 PASS** |
| `npm run test:brs` | **6 / 6 PASS** |
| `npm run test:lifecycle` | **6 / 6 PASS** |
| `npm run test:storage-safety` | **7 / 7 PASS** |
| `npm run test:bridge-kit` | **6 / 6 PASS** |

## Pre-Existing Stale Tests (Documented, Not Suppressed)
- `scripts/desktop-6-0-stabilization.test.js:122` (`DialogOverlay` restyled in `c81f7b12`)
- `scripts/ai-routing.test.js:350` (function registry grew `10 -> 17`)
- `scripts/admin-dashboard-navigation.test.js:29` (`schools-directory/page.tsx` removed in `20a89a90`)
- `scripts/biometric-adms.test.js:210` & `scripts/biometric-separation.test.js` (`desktop-direct-biometric-hub.tsx` removed in `418249b3`)
- `scripts/budget-workflow-reorganisation.test.js:103` (`BudgetBuilderGrid` check)

## Not Executed (Requires External Staging / Hardware)
- Authenticated Playwright E2E walkthrough across all 7 portals (requires dedicated non-production test identities).
- Live payment provider webhooks (Razorpay/Cashfree/PhonePe/COUPI).
- Physical biometric ADMS / FKWeb devices.
- Windows MSI clean install / upgrade runtime (`G11-windows-runtime`) and pilot walkthrough (`G12-pilot`).
