# SGPC Ledger — Stable 1.0 Data Integrity Audit

**Branch:** `fix/stable-1-data-integrity`  
**Date:** 17 December 2026

## Verified Findings & Remediations

| ID | File(s) | Failure Mechanism | Remediation Applied | Verification |
|---|---|---|---|---|
| **DI-01** | `src/app/api/workflow-submissions/route.ts` | `POST` wrote to `approval_requests` while `GET` & `PUT` read `workflow_submissions`, causing 404/orphaned submissions. | Unified `POST`, `GET`, and `PUT` on canonical `approval_requests` with legacy `workflow_submissions` read/transition compatibility. | `UDI-01` |
| **DI-02** | `src/app/api/workflow-submissions/route.ts`, `src/lib/canonical-workflow-engine.ts` | `POST` constructed `pending_branch_review`, persisted `status: 'Pending', currentStage: 'principal'`, and returned the unpersisted object. | Extracted deterministic `deriveWorkflowState` & `computeNextWorkflowTransition`; `POST` persists and returns the exact canonical `persistedRecord`. | `UDI-01`, `UDI-02` |
| **DI-03** | `src/app/api/workflow-submissions/route.ts` | Duplicate IDs & version races threw ordinary errors caught as HTTP 500 instead of idempotent replay or 409 conflict. | Added `payloadHash` idempotent replay (`200 idempotentReplay: true`), `IDEMPOTENCY_CONFLICT` (`409`), `VERSION_CONFLICT` (`409`), and `processedReviewKeys` on `PUT`. | `UDI-05`, `UDI-06`, `UDI-07`, `UDI-08` |
| **DI-04** | `src/app/api/workflow-submissions/route.ts`, `src/lib/canonical-workflow-engine.ts` | `Number(amount) || 0` silently coerced `NaN`/non-numeric inputs to `0`. | Added `validateCanonicalAmount` rejecting negative/`NaN`/non-numeric inputs (`400`) and computing exact integer paise (`amountPaise >= 500000` for `₹5,000.00`). | `UDI-03`, `UDI-04` |
| **DI-05** | `src/lib/offline/sync/outbox.ts`, `src/lib/offline/types.ts`, `src/lib/offline/sync/engine.ts` | Full-outbox scan on `enqueue`, missing `module` in idempotency key, no worker lease, no retry quarantine, and unscoped `getPendingOperations()`. | Keyed outbox entries by `idempotencyKey` (O(1) lookup) with per-key async lock, added `module` + `payloadHash` conflict check, worker `claimOperation` lease/expiry, `quarantined` state at `MAX_OUTBOX_RETRIES = 5`, and required explicit `branchId` or `{ allowAllBranches: true }`. | `UDI-16`..`UDI-20` |
| **DI-07** | `src/firebase/firestore/use-collection.tsx` | Audited L1 cache & listener lifecycle. | Verified `getCacheScopeToken()`, immediate state reset on `cacheKey` change, stale callback rejection, and explicit `data: null, error` on failures. | `UDI-14`, `UDI-24`, `UDI-42` |

## Remaining Environment / Release Blockers (Explicit)
- **Live Firebase Emulator / Production Staging Rehearsal:** Repository unit/integration tests verify canonical engines, outbox, and route logic deterministically; live multi-role browser E2E against a Firebase Emulator or isolated staging project and clean Windows MSI install/upgrade smoke tests remain owner-gated before declaring Stable 1.0 production-ready.
