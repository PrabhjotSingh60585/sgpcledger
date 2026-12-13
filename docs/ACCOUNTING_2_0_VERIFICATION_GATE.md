# SGPC Ledger — Accounting Management 2.0 Verification Gate (P0–P6)

## Implemented Architecture (Extending the Single Authoritative Engine)

All Accounting Management 2.0 capabilities extend the existing `accounting_source_events`, `accounting_journal_entries`, `accounting_posting_exceptions`, and `tally_import_staging` collections without creating a second accounting system:

- **P0–P1 Authoritative Trial Balance & Financial Control Centre:**
  - `src/lib/accounting/trial-balance-engine.ts` (`buildAuthoritativeTrialBalance`)
  - `src/app/api/accounting/control-centre/route.ts` (`GET /api/accounting/control-centre` with full cursor-paginated scan of `status === 'posted'` journals, 2FA + branch isolation)
  - `src/components/finance-centre/financial-control-centre-card.tsx` (clickable KPIs with audit drill-down dialog and Trial Balance table)
- **P2 Module Source-Event Adapters:**
  - `src/lib/accounting/module-event-adapters.ts` (`buildExpenseBookingEvent`, `buildGrantReceiptEvent`, `buildPurchasePaymentEvent`, `buildAdvanceDisbursementEvent`)
- **P3 Three-Way Reconciliation & Bank Verification:**
  - `src/lib/accounting/three-way-reconciliation.ts` (`runThreeWayReconciliation` with strict 1-to-1 UTR / exact `(date, amount)` matching and ambiguous candidate quarantine)
- **P4–P5 Unified Statements, Continuous Audit & Cash Flow Forecast:**
  - `src/lib/accounting/statements-and-audit-engine.ts` (`buildAuthoritativeStatements`, `runContinuousFinancialAudit`, `buildCashFlowForecast`)
- **Regression Suite:**
  - `scripts/accounting-2-0.test.js` (integrated into `npm run test:6-0` and `npm run test:accounting-2-0`)

## Mandatory Live Institutional Verification Checklist (Before Cutover)

- [ ] Run `GET /api/accounting/control-centre?branchId=<TARGET_BRANCH>` as Principal / Auditor after 2FA sign-in.
- [ ] Verify `summary.isCompleteScan === true` and `summary.trialBalanceDifference === 0`.
- [ ] Verify `statements.balanceSheet.balanceSheetDifference === 0`.
- [ ] Stage a real institution Tally XML batch via `POST /api/accounting/tally-staging` and verify `unmappedTallyLedgers === 0`.
- [ ] Import the institution's bank statement rows and verify `bankReconciliationDifference` and `threeWayReconciliation.summary.ambiguousCandidateCount` are reviewed by the Auditor.
- [ ] Confirm `continuousAudit.canClosePeriod === true` (`blockerCount === 0`) before locking the financial period.
