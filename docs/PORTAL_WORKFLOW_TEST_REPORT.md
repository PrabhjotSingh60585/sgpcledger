# SGPC Ledger 6.0 — Portal Workflow Test Report

- **Command:** `npm run test:portal-workflows`
- **Branch:** `qa/sgpc-ledger-6-0-audit` (`main` untouched)
- **Last Run ID:** `DEMO_RUN_1798894289132_83E439`
- **Executed At:** `2027-01-02T12:51:29.138Z`
- **Total Tests:** **12 / 12 PASS** (341.6 ms)
- **Production Engines Exercised Directly:** `src/lib/approval-policy.ts`, `src/lib/canonical-workflow-engine.ts`, `src/lib/portal-registry.ts`

## Scenario Results (A–H)
| Scenario | Description | Result |
|---|---|---|
| **A** | Complete approval journeys for all 6 DEMO transactions (`DEMO_BILL_001`..`DEMO_BUDGET_001`) | **PASS** |
| **B** | Rejection at Principal halts workflow, preserves comment, blocks Auditor approve (`409`) | **PASS** |
| **C** | Return for correction → Resubmit preserves full prior history & completes approval | **PASS** |
| **D** | Unauthorized approvals (Developer `403`, Self-approval `403`, Stage-skip `403`) | **PASS** |
| **E** | Duplicate submission with `idempotencyKey` deduplicates (`200 duplicate`) & rejects tampering (`409`) | **PASS** |
| **F** | Concurrent approval race via CAS `expectedVersion` commits exactly 1 transition (`200`/`409`) | **PASS** |
| **G** | Missing/negative/NaN amounts & path traversal (`../`) rejected; unknown module fails closed | **PASS** |
| **H** | Cross-institution isolation (`DEMO_BRANCH_B` → `DEMO_BRANCH_A` blocked `403`) | **PASS** |

## Bonus Security Fix Found During Inspection
- **`src/app/api/workflow-submissions/route.ts:53`**: Removed fail-open `|| 'staff'` fallback after `resolvePortalId(rawRole)` so unknown/unassigned roles are strictly denied.

## Not Executed (Requires Live Staging Browser + Dedicated Accounts)
- `tests/e2e/portal-workflows/live-staging.playwright.spec.ts` provides the exact Playwright staging plan; `@playwright/test` is not installed locally and staging credentials are not configured in this environment.
