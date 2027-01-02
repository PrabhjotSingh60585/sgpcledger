# SGPC Ledger 6.0 — Approval Chain Test Report

- **Source of Truth:** `src/lib/approval-policy.ts`, `src/lib/canonical-workflow-engine.ts`, `src/lib/portal-registry.ts`
- **Last Verified Run:** `DEMO_RUN_1798894289132_83E439` (**12 / 12 PASS**)

## Policy Routing Matrix Verified
| Module | Amount | Required Approval Stages | Result |
|---|---:|---|---|
| `purchase bill` (`DEMO_BILL_001`) | ₹4,999 | `principal` → `auditor` | **PASS** |
| `purchase bill` (`DEMO_BILL_002`) | ₹5,000 | `principal` → `auditor` → `secretary_education` | **PASS** |
| `advance` (`DEMO_ADVANCE_001`) | ₹15,000 | `principal` → `auditor` | **PASS** |
| `purchase order` (`DEMO_PURCHASE_001`) | ₹28,500 | `principal` → `auditor` → `secretary_education` | **PASS** |
| `salary` (`DEMO_SALARY_001`) | ₹4,200 | `principal` → `auditor` → `secretary_education` (mandatory regardless of amount) | **PASS** |
| `budget` (`DEMO_BUDGET_001`) | ₹1,25,000 | `principal` → `auditor` → `secretary_education` (mandatory regardless of amount) | **PASS** |
| `unregistered_custom_workflow` | ₹100 | `principal` → `auditor` → `secretary_education` (fail-closed) | **PASS** |

## Role Boundary Checks (`portal-role-matrix.test.js`)
- `superadmin` → `developer` (zero operational workflow authority: `403`).
- `executive` → `secretary_education`; `executive` + `profile.role='assistant_director'` → `assistant_director`.
- `admin` → `auditor`, `branch_manager` → `branch`, `teacher` → `staff`, `parent` → `student`.
- Unknown / `null` role → `null` (strict default-deny; `workflow-submissions/route.ts` fail-open fallback removed).
