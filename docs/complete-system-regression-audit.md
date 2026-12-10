# SGPC Ledger — Complete System Regression Audit

**Audit scope:** Source-code verification against the Complete System Upgrade Plan
**Status:** Read-only Phase 1 audit
**Date:** 2026-12-10

## Executive finding

The repository already contains substantial parts of the proposed transformation. The main risk is duplication and disconnected implementations, not lack of basic modules. Phase 2–12 work should reuse and unify existing engines rather than create new modules.

## Capability matrix

| Upgrade area | Existing implementation | Verification status | Roadmap action |
|---|---|---|---|
| Central automation primitives | `src/lib/automation/automation-studio-v5.ts`; verified fee/payroll accounting events; audit/outbox patterns | Partial | Do not create a second studio. Standardize event identities, execution records, retries and branch configuration around existing patterns. |
| Attendance → academic linkage | `src/lib/attendance-auto-process.ts` links substitution data into attendance and OD/remarks | Implemented | Refine verification and persist explicit workflow execution history. |
| Attendance → salary | Scheduled payroll plus attendance verification/fingerprint foundation | Implemented foundation | Extend to the remaining attendance save paths and eliminate any remaining independent salary calculations. |
| Teacher absence → timetable substitution | `src/lib/attendance-academic-bridge.ts`; timetable substitution types and `academic_substitutions` collection | Partial | Add verified absence gate, subject/free-period matching, workload balancing and conflict prevention. |
| Fee payment → accounting | `src/lib/verified-fee-accounting.ts`; fee reconciliation reports and gateway webhooks | Implemented foundation | Consolidate mapping exceptions, duplicate prevention and voucher status; connect all fee payment paths. |
| Salary → accounting | `src/lib/verified-payroll-accounting.ts`; `/api/accounting/payroll-accrual` | Implemented foundation | Add event execution history and keep approval/disbursement boundaries unchanged. |
| Bank reconciliation | `src/lib/banking/auto-reconciliation-engine.ts`; BRS, bank statement import and reconciliation pages | Implemented | Refine match confidence, duplicate UTR protection and exception drill-down. |
| Tally integration | Tally live sync, mapping registry, reconciliation math/importer and `/api/accounting/tally-*` | Implemented, mature | Improve incremental sync history, conflict UX and interrupted-import recovery rather than replacing it. |
| Period locking | `src/lib/accounting-integration.ts`; `period-closing-manager.ts`; accounting periods API | Implemented | Extend to all financial writes and institutional day closing. |
| Daily closing | `/api/branch/daily-closing`; cash, bank, gateway, voucher and supporting-document fields | Implemented foundation | Replace manual-only readiness with verified module-derived checks and reconciliation snapshot. |
| Continuous internal audit | `/dashboard/reports/internal-audit-hub`; `src/lib/internal-audit-parser.ts`; accounting relationship matrix | Implemented foundation | Add live discrepancy records with transaction-level links and real scores. |
| Fee reconciliation | `src/lib/fee-receipt-reconciliation-engine.ts`; fee reports and reconciliation API | Implemented | Add automatic duplicate receipts, concession expiry and unposted deposit workflows. |
| Purchase controls | Bill verification, OCR, quotation/invoice matching, market-rate and purchase-price firewall | Partial/implemented | Consolidate repeated checks and persist three-way match history. |
| Inventory lifecycle | Inventory modules, stock transfer, asset/maintenance structures and reconciliation reports | Partial | Add QR custody and verified purchase receipt-to-stock event history. |
| Transport operations | Fleet logbook engine and reconciliation; fleet dashboard | Implemented foundation | Standardize fuel, odometer, maintenance and journey verification. |
| HR lifecycle | HR command centre, staff dossier, documents, leave and increment policy | Partial | Add joining/probation timelines and final settlement execution history. |
| Leave rules | Leave Hub, attendance bridge and leave data reports | Partial | Reconcile balances to one rules engine; preserve raw attendance. |
| Timetable | Timetable Studio, substitution records and workload coverage | Implemented foundation | Complete subject/free-period/conflict automation. |
| Student lifecycle | Student management, admissions, reports, certificates and fee reconciliation | Partial | Unify student identity and missing-document/admission checks. |
| Examination | Examinations workspace and academic exam APIs | Partial | Add missing-mark completeness, version locking and publication gates. |
| Reports | Unified catalog, report adapter, PDF/Excel generators and drill-down registry | Implemented, broad | Remove disconnected duplicate reports and validate totals from one data contract. |
| Approval engine | Workflow APIs, role matrix, resubmission and approval components | Implemented foundation | Add pending duration, delegation, escalation and duplicate-submission hardening. |
| Offline mode | IndexedDB outbox, retry engine, budget pilot and offline session support | Implemented foundation | Promote from pilot features to module-level synchronization contracts. |
| Desktop | Electron workspace, command registry, desktop OS and release manifest | Implemented foundation | Extend keyboard-first navigation, restore state and crash recovery. |
| System health | `/api/health`, desktop/Tally diagnostics and admin database tools | Partial | Consolidate into a single developer health view with failed-job replay. |
| Security and data integrity | Branch-scoped APIs, period locks, audit logs and branch isolation | Implemented foundation | Add cross-module referential checks and historical record protection consistently. |

## High-confidence regressions already prevented

- Payroll concurrency is protected by server submission checks and locked/finalized record rules.
- Fee and salary accounting events use deterministic identities and transaction-backed duplicate prevention.
- Accounting period locks block normal posting and require authorized adjustment/reversal.
- Tally synchronization includes content hashes, retry queues and read-back duplicate protection.
- The offline outbox provides deterministic idempotency keys, branch checks and retry statuses.
- Daily closing has date locking, replay protection, reopen authorization and locked-period enforcement.
- Attendance processing is branch-scoped and leaves raw punch logs untouched.

## Gaps that should be addressed before broad new UI

1. **No institution-wide event execution registry.** Existing idempotency and audit patterns are module-local. Add a common event/outbox/receipt model.
2. **Financial automation is stronger than cross-module workflow automation.** Verified fee and payroll sources exist, but most verified events do not share a common dispatcher.
3. **Internal-audit UI is not yet fed by a complete live discrepancy ledger.** Existing reports and parsers need one normalized finding model.
4. **Day closing checks are partly manual and partly data-backed.** The API computes cash variance but does not yet aggregate every roadmap check automatically.
5. **Module-level reconciliation history is inconsistent.** Reuse existing Tally/BRS/fee transaction-trace engines; do not add another reconciliation subsystem.
6. **Offline support is not universal.** Only selected modules/outbox pilots are represented.
7. **Desktop workspace restoration and command coverage are partial.** The existing workspace store should be extended, not replaced.
8. **Test coverage is uneven across modules.** Regression suite execution is already substantial, but a root integration suite and failed-job drills are still needed.

## Recommended implementation sequence

### Phase 2 — shared automation foundation

**Foundation status: implemented.** The existing Automation Studio now has canonical event/attempt contracts in `src/lib/automation/automation-studio-v5.ts`. A server-authoritative branch-scoped history API is available at `/api/automation/executions`, with append-only `automation_events/{eventId}/executions/{dedupeKey}` records and Firestore client-write protection.

- Canonical event envelope: branch, source module, source record, revision, event type, verification state, idempotency key.
- Append-only execution history and status: `pending`, `running`, `succeeded`, `failed`, `skipped`, `duplicate`.
- Retry/backoff and stale-revision protection.
- Branch-level rule configuration.
- Consequential actions always create drafts/suggestions; no approval/disbursement/post is implicit.
- Reuse `SyncOutbox`, accounting source events and verified source-event patterns.

### Phase 3 — financial integration
- Standardize verified fee, purchase, salary, bank and advance accounting events.
- Add canonical accounting posting replay and period-lock checks.
- Add cross-reference drill-down to source records.

### Phase 4 — continuous internal audit
- Create normalized discrepancy records for finance, fee, salary/HR, purchase, inventory and transport.
- Severity: passed/warning/critical/blocker.
- Each finding stores source module, record ID, branch, evidence, owner and resolution history.

### Phase 5 onward
- Implement HR/academic, procurement/inventory/transport and remaining portal refinements behind source-verified rules.

## Acceptance gates for the next implementation slice

- No duplicate UI/module for existing Automation Studio, accounting engine or reconciliation.
- No consequential financial action without source verification and explicit human authorization.
- Every event and retry has branch scope and idempotency identity.
- Stale revisions are ignored.
- Historical approved/disbursed/posted records remain protected.
- Desktop and web consume the same policy engines and event contracts.
- Raw biometric and historical financial records remain immutable except authorized reversals/corrections.

## Sources reviewed

- `src/lib/automation/automation-studio-v5.ts`
- `src/lib/attendance-auto-process.ts`
- `src/lib/attendance-academic-bridge.ts`
- `src/lib/verified-fee-accounting.ts`
- `src/lib/verified-payroll-accounting.ts`
- `src/lib/banking/auto-reconciliation-engine.ts`
- `src/lib/accounting/period-closing-manager.ts`
- `src/lib/accounting-integration.ts`
- `src/lib/accounting/tally-live-sync-4.ts`
- `src/lib/accounting/tally-integration-v3.ts`
- `src/lib/offline/sync/outbox.ts`
- `src/lib/offline/sync/engine.ts`
- `src/app/api/branch/daily-closing/route.ts`
- `src/app/api/accounting/payroll-accrual/route.ts`
- `src/app/dashboard/reports/internal-audit-hub/page.tsx`
