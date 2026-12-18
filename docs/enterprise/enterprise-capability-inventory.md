# SGPC Ledger — Enterprise Stable 1.0 Capability & Surface Inventory (Phase 0)

- **Baseline Commit SHA:** `dcdc87df189b2100efff03264dc73445b09449e9`
- **Branch:** `chore/enterprise-stable-1-baseline`
- **Date:** 17 December 2026

## 1. Repository Surface Counts (Live Scan)
| Surface | Count | Source Root |
|---|---:|---|
| Next.js App Router `page.tsx` routes | 150 | `src/app/**/page.tsx` |
| Next.js API `route.ts` endpoints | 183 | `src/app/api/**/route.ts` |
| Test files (`scripts/*.test.*`) | 181 | `scripts/` |
| Portal roles (`PortalId` in `src/lib/portal-registry.ts`) | 9 | `developer`, `secretary_education`, `assistant_director`, `auditor`, `head_office`, `principal`, `branch`, `staff`, `student` |

## 2. Core Portal & Module Capability Map
| Module / Domain | Primary Portals | Key Entrypoints / Routes | Authoritative Server / Engine |
|---|---|---|---|
| Approvals & Workflow | Staff, Branch, Principal, Auditor, Secretary | `/dashboard?tab=approvals`, `/api/workflow-submissions` | `canonical-workflow-engine.ts`, `approval-workflow-5-engine.ts`, `approval-policy.ts` |
| Accounting & Tally | Branch, Principal, Auditor, Secretary | `/dashboard/accounts`, `/dashboard/brs`, `/api/accounting/*`, `/api/banking/reconciliation-lock` | `financial-master-service.ts`, `server-accounting-sync.ts`, `tally-budget-control-service.ts` |
| Fee Management | Branch, Principal, Auditor, Student | `/dashboard/fee-management`, `/api/fees/*`, `/api/razorpay/*`, `/api/v1/payments/*` | `fee-calculation.ts`, `verified-fee-accounting.ts` |
| Payroll & Attendance | Branch, Principal, Auditor, Secretary, Staff | `/dashboard/salary`, `/dashboard/leaves`, `/api/salary/*`, `/api/payroll/*`, `/api/biometric/*` | `salary-admin-controls.ts`, `attendance-punch-review.ts` |
| Procurement & Market | Branch, Principal, Auditor | `/dashboard/bill-management`, `/api/procurement/market-rate` | `purchase-price-firewall.ts`, `market-intelligence-engine.ts`, `bill-management-controls.ts` |
| Budgets, Advances & Grants | Branch, Principal, Auditor, Secretary | `/dashboard/budgets`, `/dashboard/advances`, `/dashboard/grant` | `budget-master-consolidation.ts`, `advance-treasury-engine.ts`, `grant-financial-engine.ts` |
| Inventory & Transport | Branch, Principal, Auditor, Secretary | `/dashboard/inventory`, `/dashboard/fleet`, `/dashboard?tab=operations` | `admin-itg-governance-engine.ts`, `inventory-v3-engine.ts`, `transport-financial-engine.ts` |
| AI Connect & Voice | All authorized non-student portals | `/dashboard/ai-connect`, `/api/ai-connect`, `/api/settings/ai`, `/api/ai-centre`, `/api/ai/voice` | `connect-api.ts`, `settings-api.ts`, `provider-router.ts`, `server-policy.ts` |
| Desktop Runtime & OTA | Electron Windows Client | `main.js`, `scripts/build-desktop-app.js`, `/api/ota/*`, `/api/desktop-releases` | `desktop-gateway.ts`, `release-validation.ts` |

## 3. Environment Variable Names Referenced in `src/` (Names Only)
- **Firebase / Auth:** `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`, `GOOGLE_APPLICATION_CREDENTIALS`, `NEXT_PUBLIC_FIREBASE_*`, `NEXTAUTH_SECRET`, `CRON_SECRET`.
- **AI Gateway / Search:** `AI_GATEWAY_API_KEY`, `SERPAPI_API_KEY`, `GOOGLE_CLOUD_VISION_API_KEY`.
- **Payments / Banking:** `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAYX_*`, `COUPI_*`, `AXIS_*`, `HDFC_*`, `BANK_WEBHOOK_SECRET`, `PAYMENT_ALLOW_MOCK_GATEWAY`.
- **Biometric / POS / Tally:** `BIOMETRIC_*`, `MYSQL_*`, `POS_*`, `TALLY_PORT`.
- **Mail / Gmail / Flagged Client-Prefixed Names (E03 Audit Target):** `SMTP_*`, `GMAIL_*`, `RESEND_API_KEY`, and flagged `NEXT_PUBLIC_GMAIL_APP_PASSWORD`, `NEXT_PUBLIC_SMTP_PASS`, `NEXT_PUBLIC_SMTP_USER` (must be audited under `E03` to confirm no secrets are exposed to client bundles).
