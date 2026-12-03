# SGPC Ledger — Launch Stabilization Register & Checkpoint

- **Branch**: `audit/launch-stabilization`
- **Baseline SHA**: `b0d729949d93a24ef71718705e8d1cd4ba798372`
- **Node.js**: `v24.20.0`
- **Launch Decision**: **HOLD public production launch** until Firebase Emulator rules suite (`P0-008`), ESLint installation (`P0-002` lint gate), owner review of `Pending Salary 30092026.pdf` (`P0-016`), and staging/device E2E gates (`E2E-01`..`E2E-15`) are executed and independently signed off.

## 1. Remediated & Verified Items (Batch 1 + P1 Containment)

| ID | Severity | Scope & Change | Regression Test | Status |
|---|---|---|---|---|
| P0-013 | P0 | `src/app/api/setup/route.ts`, `src/middleware.ts`: Disabled unauthenticated setup in production (`404` without `ALLOW_BOOTSTRAP_SETUP=true` + `timingSafeEqual` `x-setup-bootstrap-secret` >= 24 chars), enforced empty-tenant check & blocked existing-user password overwrite (`409`); blocked `/api/setup/:path*` in middleware on non-local hosts. | `scripts/launch-stabilization-p0.test.js` | PASS (unit/static) |
| P0-006 | P0 | `src/lib/api-auth.ts`: Removed `'admin'` fallback in `getRequestPrincipal` and `'staff'` fallback in `getAdminRequestContext`; fail closed (`null`) when profile or role is missing. | `scripts/launch-stabilization-p0.test.js` | PASS (unit/static) |
| P0-003 | P0 | `src/lib/api-auth.ts`, `firestore.rules`, `storage.rules`: Added `twoFactorVerifiedAt >= auth_time - 5` check in `getRequestPrincipal`; updated `firestore.rules` (`isActiveUser()`, role helpers, wildcard read, `users/{userId}` self-read exception for 2FA lookup) and `storage.rules` (`hasCompletedTwoFactor()`). | `scripts/launch-stabilization-p0.test.js`, `scripts/test-firestore-rules.js` | PASS (structural/unit; live emulator pending) |
| P0-004 | P0 | `src/lib/permission-resolver.ts`, `firestore.rules`, `storage.rules`: Removed `designation.includes(...)` privilege escalation, required active status, restricted Principal from developer slides, and enforced `governedBranchIds`/`assignedBranchIds` scope on central roles in Firestore & Storage rules. | `scripts/launch-stabilization-p0.test.js`, `scripts/institutional-operations-security.test.js`, `scripts/test-firestore-rules.js` | PASS (structural/unit; live emulator pending) |
| P0-007 | P0 | `src/lib/workflow-role-matrix.ts`: Failed closed on unknown roles and missing matrix/rules in `hasWorkflowPermission` and `isActionAllowedByApprovalPath`; blocked `assistant_director` and `superadmin`/`developer` from financial approvals. | `scripts/launch-stabilization-p0.test.js`, `scripts/workflow-permissions.test.js` | PASS |
| P0-014 | P0 | `scripts/audit-gate.js`: Removed silent exit-0 on empty or malformed `npm audit --json` output and enforced non-zero exit on any critical or unapproved high vulnerability without requiring `STRICT_AUDIT=true`. | `scripts/launch-stabilization-p0.test.js` | PASS (source verified) |
| P0-002 | P0 | `next.config.ts`: Enabled `typescript: { ignoreBuildErrors: false }`. (`eslint` + `eslint-config-next` are not installed in `node_modules`, so `eslint.ignoreDuringBuilds` remains blocked pending dependency installation.) | `node ./node_modules/typescript/bin/tsc --noEmit` | PARTIAL (TS enforced; ESLint `BLOCKED`) |
| P1-011 | P1 | `main.js`: Enabled `sandbox: true` on `splashWindow`, `mainWindow`, and `secondaryWindows` (`preload.js` and `splash-preload.js` only use `electron` `contextBridge`/`ipcRenderer`). | `scripts/launch-stabilization-p0.test.js` | PASS (source verified; packaged runtime test pending) |
| P1-015 | P1 | `src/middleware.ts`, `src/app/google-sign-in-mock/page.tsx`, `src/app/__excel_qa/page.tsx`: Blocked mock/QA routes in middleware on non-local hosts and added production runtime guard. | `scripts/launch-stabilization-p0.test.js` | PASS (unit/static) |
| P0-016 | P0 | `biometric.config.json`, `android/app/src/main/assets/public/biometric.config.json`: Removed hardcoded `SGPC_LOCAL_BIO_SECRET_2025`. Tracked PDF `Pending Salary 30092026.pdf` flagged for institutional owner review/redaction and git-history check. | `scripts/launch-stabilization-p0.test.js` | PARTIAL (biometric configs sanitized; PDF owner review `NOT_RUN`) |

## 2. Batch 2 Remediations & Coverage Manifest

- **AST/Route/IPC Coverage Manifest (`docs/coverage-manifest-batch2.json`)**:
  - Generated via `scripts/audit-api-routes-and-coverage.js`: **141 pages**, **169 API route handlers**, **62 IPC handlers** in `main.js`.
  - Automated route scan flagged unguarded API endpoints trusting client-supplied identity or missing auth checks. Hardened with verified Firebase ID token + 2FA enforcement (`getAdminRequestContext` / `getRequestPrincipal`):
    - `src/app/api/super-admin/database/route.ts` (`GET` & `POST`, removed untrusted `requesterRole`/`requesterEmail` query/body params, blocked OTP/secret collections)
    - `src/app/api/super-admin/workflow-smtp/route.ts` (`GET` & `POST`)
    - `src/app/api/settings/smtp/route.ts` (`GET` & `POST`)
    - `src/app/api/email/dispatch/route.ts` (`POST`)
    - `src/app/api/communication/notify/route.ts` (`POST`)
    - `src/app/api/accounting/d1-sync/route.ts` (`GET` & `POST`)
    - `src/app/api/banking/sync/route.ts` (`POST`)
    - `src/app/api/v1/admin/observers/route.ts` (`GET`)
    - `src/app/api/v1/admin/upi-accounts/route.ts` (`GET` branch-scoped)
- **CI Workflow Hardening (`P0-009` / `ROOT-03`)**:
  - Updated `.github/workflows/sgpc-quality-gates.yml` and `.github/workflows/desktop-msi-release.yml` to run `npm run audit:gate`, `npm run typecheck`, `npm run test:rules`, `scripts/launch-stabilization-p0.test.js`, `scripts/payment-security.test.js`, and `scripts/staff-login-and-2fa-eligibility.test.js`.
- **Full Baseline Test Run Observation (`npm run test`, 35 suites)**:
  - **262 passed, 24 failed** out of 287 assertions. Existing pre-stabilization failures remain open for Batch 2/3 remediation in `scripts/admin-dashboard-navigation.test.js` (2), `scripts/attendance-log-import.test.js` (1), `scripts/budget-workflow-reorganisation.test.js` (3), `scripts/purchase-management-redesign.test.js` (4), `scripts/responsive-ui-plan.test.js` (2), `scripts/salary-desk-3.test.js` (1), `scripts/tally-budget-control-plan.test.js` (5), and `scripts/unified-financial-management.test.js` (6).

- **Batch 3 Remediations (`FIN-01` & Remaining API Audit)**:
  - Audited remaining 25 API routes: confirmed `forms/google/*` (`authorizeGmailBranch`), `pos/*` (`authenticatePosRequest`), and `biometric/sync` (`authenticateBiometricRequest`) enforce route-level auth; hardened `src/app/api/banking/dynamic-qr/route.ts` and `src/app/api/v1/payments/route.ts` to enforce server-side `validatePublicFeePayment` for student payments and `getRequestPrincipal` for unlinked branch QR creation.
  - Triaged `npm run test` baseline failures: confirmed `unified-financial-management.test.js` (`2..7`) fails because `DEFAULT_ACCOUNTS` in `src/lib/accounts-store.ts` was intentionally cleared to `[]` to eliminate demo data, and `admin-dashboard-navigation.test.js` checks a pre-Desktop-5.0 regex; retained without modifying assertions (`Section B.5`).

- **Batch 4 Remediations, Strict Build & Signed MSI Rebuild**:
  - **Strict Next.js Production Build (`P0-002`)**: Enabled `typescript: { ignoreBuildErrors: false }` and fixed the client/server boundary error revealed during `npm run build`: added `'use client';` to `src/lib/reporting/report-context.ts` and replaced the `@/lib/reporting` barrel import in `src/lib/fee-receipt-reconciliation-engine.ts` with direct submodules (`pdf-report-builder`, `excel-report-builder`, `report-types`). `npm run build` exited `0` (178 routes built).
  - **Signed `v5.1.0` MSI Rebuild (`P1-011`)**: Rebuilt `assets/SGPC-Ledger-5.1.0-x64.msi` (`183.18 MB`, `192077824 bytes`, `SHA-256: e6ea899e59470f294d63234fd64b716315b2d10a545beda9a38437219e76bf39`) with `sandbox: true` across all Electron windows, `Signed (Valid)` under `CN=Prabhjot Singh`.
  - **Packaged App Runtime Probe**: Verified `dist/installer/win-unpacked/resources/app/.next/standalone/server.js` via `ELECTRON_RUN_AS_NODE=1` boots in `381ms` and returns `HTTP 200` on `/api/app-version` and `/desktop-launcher` (`44747` bytes). Full GUI launch of `dist/installer/win-unpacked/SGPC Ledger.exe` (`sandbox: true`) starts main process and spawns standalone engine, hitting `EADDRINUSE` on `0.0.0.0:34567` only because the already-installed `C:\Program Files\SGPC Ledger\SGPC Ledger.exe` is running on that port.
  - **Batch 4 Verification Run**: `tsc --noEmit` (`exit 0`), 12 security/financial/desktop suites (`138/138` passed, `0` failed, `0` skipped), and `node scripts/test-firestore-rules.js` (`pass`, `BATCH4_EXIT=0`).
  - **Dependency Audit Gate (`P0-014`)**: `node scripts/audit-gate.js` exited `1` (fail-closed) reporting **4 Critical** and **14 Actionable High** vulnerabilities across dependencies including `@grpc/grpc-js`, `brace-expansion`, `cross-spawn`, `glob`, `jspdf`, `jspdf-autotable`, `lodash`, `minimatch`, `nanoid`, `next`, `nodemailer`, `openai`, `picomatch`, `postcss`, `sharp`, `source-map-js`, `tar`, and `websocket-driver`.

## 3. Open Blockers / Pending Phases

- **P0-002 (ESLint)**: `eslint` and `eslint-config-next` are not installed in `node_modules` (`BLOCKED` locally; `tsc --noEmit` and strict `npm run build` pass).
- **P0-005 (`payment-security.test.js` & `staff-login-and-2fa-eligibility.test.js`)**: Both suites passed locally (`21/21` and `14/14`), including with blank `FIREBASE_*` env vars, though `razorpay_config` logs `PERMISSION_DENIED` fallback notices. Exact CI job log recovery from GitHub Actions run `46933265513/job/143649840700` requires authenticated `gh` / GitHub token inspection (`BLOCKED` in offline shell).
- **P0-008 (`firestore.rules` & `storage.rules` Emulator Suite)**: `scripts/test-firestore-rules.js` passes structural checks, but full Firebase Emulator allow/deny behavioral tests are `BLOCKED` locally (`java` not installed and `@firebase/rules-unit-testing` absent from `node_modules`).
- **P0-014 (Dependency CVEs)**: `npm audit` gate fails closed with 4 Critical and 14 Actionable High CVEs pending lockfile/package upgrades.
- **P0-009 / P0-010 / P0-016 / E2E-01..E2E-15 / G0..G9**: Owner review of `Pending Salary 30092026.pdf`, staging environment end-to-end flows, Android APK rebuilds, and independent human signoff remain `NOT_RUN` (Launch Decision remains **HOLD**).
