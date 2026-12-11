# Upgrade evidence and remaining work

Baseline: `6d54890eeb4800b3c9aaaa82f99e35e40284d89b` (main, pulled 2026-12-09).
Working changes are not a release. Version remains 6.0.1. No live data, rules deployment, migration, or package publication was performed.

## Capability matrix (initial audit, not complete acceptance)

| Capability | Source / route | Status and evidence |
|---|---|---|
| Fee-head validation | `src/lib/payments/fee-allocation-validation.ts`; Gmail bank finalizer | Implemented amount/identity validation, including transaction-time allocation read. Three synthetic unit tests pass. Does not yet validate each ID against historical obligation versions. |
| Receipt correction | `src/components/fees/edit-receipt-dialog.tsx`; `src/context/data-context.tsx` | Partial: UI preserves original metadata and blocks locked receipt edits. Context still writes directly; server authorization and historical correction lifecycle remain required. |
| Manual payment verification | `src/components/fees/online-payment-portal.tsx` | Partial: payment and linked receipt updated atomically, existing allocation required, fresh status and scope checked. Browser Firestore authorization remains dependent on deployed rules. No runtime concurrency proof yet. |
| Realized fee totals | `src/lib/fee-calculation.ts`; Fee Hub | Partial: pending online, uncleared cheques and invalid amounts no longer reduce dues in shared calculation; audit inclusion predicate remains separate. Synthetic realization test passes. Inventory of all consumers remains open. |
| Complete collection search | `src/components/fees/fees-hub.tsx` | Partial: 50-row pages over complete loaded results, stable ID tie-breaker, staff class filtering. UI and server staff-scope acceptance not run. |
| Payment sync errors | Fee Hub pending-payment listener | Partial: error and retry UI added; fresh loading and stale snapshot acceptance remain open. |
| Gateway readiness | Fee Hub checklist; `/api/banking/sgpc-gateway` | Partial: removed hardcoded completion from checklist. Actual readiness probe and fabricated fallback configuration remain unresolved. |
| Daily closure | `/api/branch/daily-closing`; fee settlement, ledger, context | Broken integration: daily closing API exists, but counter settlement writes local closure and local accounting vouchers. Cannot treat the two as the same ceremony without implementing shared authorized posting/reopening. |
| Historical reports | `src/app/dashboard/reports/class-fee-summary/page.tsx` | Partial: Excel title derives from selected dataset. Missing historical values, live session scoping and certification blocking remain unresolved. |
| F01 family payments | `src/lib/types.ts` sibling group fields | Partial existing model; combined atomic collection not audited or implemented. |
| F02 installments | Existing fee obligations | NOT_RUN; versioned approved schedule integration pending. |
| F03 historical ledger | Existing student ledger and fee datasets | Partial existing reports; immutable historical attribution not validated. |
| F04 revision simulation | Existing fee structures | NOT_RUN; eligibility and effective-period comparison pending. |
| F05 integrity scanner | `src/lib/fee-receipt-reconciliation-engine.ts` | Partial existing exceptions engine. Existing reconciliation tests pass; expanded scanner acceptance pending. |
| F06 refunds | Existing cancellation/reversal reports | NOT_RUN for authorized partial-refund lifecycle and disbursement idempotency. |
| F07 session close | Existing daily/fiscal close | NOT_RUN for academic carry-forward; do not conflate these closing operations. |
| F08 forecast | Existing budget analytics | NOT_RUN for fee-specific forecast. |
| F09 clearance | Existing academic bridge and certificates hub | Existing integration identified in supplied plan; runtime and unresolved-balance gates NOT_RUN. |
| F10 structure versions | Fee structures and locks | NOT_RUN for immutable effective-dated obligations. |
| Transport financial position | `src/app/dashboard/fleet/components/transport-finance-workspace.tsx` | Broken: actual receipts equal demand; salary/insurance/concessions are placeholder zero values. Verified source integration pending. |
| Transport fuel quantities | `vehicle-logbook-workspace.tsx`; fleet fuel form | Corrected register display, CSV and closing input to prefer saved `quantityLiters`, preserving zero values and legacy aliases. UI acceptance pending. |
| Fleet-wide closing | `vehicle-logbook-workspace.tsx` | Broken: ALL selection falls back to first vehicle. Aggregation and write guards pending. |
| Transport registers | `src/lib/transport/transport-register-service.ts` | Existing 13-register catalog; per-register export audit NOT_RUN. |
| Purchase control | Existing bill management and procurement firewall | NOT_RUN: inspect actual authorization, PO/GRN/invoice matching and budget commitments before changes. |

## Evidence

- `npm.cmd run typecheck`: passed on current changes.
- `node --test scripts/transport-3-0.test.js scripts/procurement-5-1.test.js`: 8/8 passed. These exercise existing engines, not the proposed end-to-end integration.
- Targeted fee suite: 18/18 pass after separating audit record inclusion from financial realization. An intermediate change broke four existing reconciliation tests; it was corrected, preserving the passing fixture totals.
- Fee report filter suite: passed before latest realization change; no filter implementation was changed afterward.
- Allocation fixture: 300 + 700 = 1000 before and after validation; 0.10 + 0.20 = 0.30 in paise; missing, duplicate, mismatched and invalid allocations rejected.
- No real payment, browser/desktop screenshot, bank connectivity, role-emulator, export-file equality or installed MSI evidence yet.
- No migration required by the current changes. Future obligation/version changes require fixture migration and rollback assessment.

## Release gate

NOT READY. Remaining P0 work includes server-enforced mutation authorization and period locks, counter posting/reopening, canonical status propagation, verified gateway readiness, historical report availability, duplicate-reference/concurrent collection controls and permission tests. Optional lifecycle additions and installer release must not be described as complete while these remain unresolved.

The existing untracked `assets/SGPC-Ledger-6.0.1-x64.msi` predates this work and is not evidence of these changes.
