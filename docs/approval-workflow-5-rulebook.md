# SGPC Ledger — Approval Workflow 5.0 Rulebook & Audit

**Branch:** `fix/approval-workflow-5-stable`  
**Date:** 17 December 2026

## 1. Baseline Findings Resolved (A-01..A-10)
- **A-01..A-04:** Resolved in `src/app/api/workflow-submissions/route.ts` and `src/lib/canonical-workflow-engine.ts` (unified on `approval_requests`, derived state machine, integer-paise threshold, `409 IDEMPOTENCY_CONFLICT` & `409 VERSION_CONFLICT`).
- **A-05 (Module Policy Rulebook):** Preserved `src/lib/approval-policy.ts`:
  - `salary` / `monthly salary` / `supplementary salary` / `salary arrears`: `Principal -> Auditor -> Secretary Education` (all amounts).
  - `budget` / `annual budget` / `revised budget` / `additional budget`: `Principal -> Auditor -> Secretary Education` (all amounts).
  - `procurement` / `purchase order` / `purchase bill` / `expenditure`: `Principal -> Auditor` (`< ₹5,000`), `Principal -> Auditor -> Secretary Education` (`>= ₹5,000`).
  - `advance` / `grant`: `Principal -> Auditor` in current map (flagged for policy-owner confirmation if Secretary stage is required for high-value advances/grants).
  - Unknown modules: fail closed to full `Principal -> Auditor -> Secretary Education`.
- **A-07 (`src/lib/workflow-role-matrix.ts`):** Removed `Super Admin` from operational sanction sequences (`APPROVAL_PATHS`), mapping `staff_branch_admin_superadmin_finalized` to `Secretary Education` and marking `admin_superadmin_finalized` `selectable: false` (legacy alias only).
- **Pre-Approval, Revision & Objections (`src/lib/approval-workflow-5-engine.ts`):** Added `validatePreApprovalChecks` (period lock, missing evidence, ₹25,000+ quotation comparison, budget cap), `evaluateMaterialRevisionImpact`, `buildImmutableObjectionEvent`, `deriveLifecycleDimensions`, and `computeScopedApprovalAnalytics`.

## 2. Lifecycle Dimension Separation
Approval (`status`) is strictly separated from `deliveryState`, `fulfilmentState`, `disbursementStatus`, `accountingStatus`, and `notificationState`.
