# Fee report root corrections — Stable

This patch changes calculation and rendering; it does not alter stored receipts or school ledgers.

- Realized amounts derive from the recorded paid amount, once per receipt. Pending, void, refunded and uncleared instruments are not realized.
- Use one verified financial session for student demand and roster totals. Historical roster/schedule ambiguity is disclosed; source records must be reconciled before certification.
- Monthly arrears require a month-level charge and payment allocation ledger. Until available the monthly cells are intentionally blank; the session balance remains available.
- Differences between receipt total and head allocation are disclosed, not assigned to tuition. Unknown payment mode and unrecorded split are not invented as cash.
- Financial KPIs and totals are based on the report's filtered records and explicit column roles. Incomplete or empty exports have a review warning, not a verification seal.
- Fee PDF preview and download share the same payload; tables repeat headers and can continue horizontally with identity columns. Punjabi labels require the Punjabi font instead of silently disappearing.

## Release validation still required

1. Run the CI typecheck, fee regression tests and all existing suites; do not publish on failure.
2. Compare each live institution/session and fee head against verified receipts, reversals and concessions; include receipts without student or date links.
3. Compare report, Excel and PDF row count, identifiers, paise-level values, printed totals, and filters. Verify all 15 fee registers and nine reconciliation registers, including explicit zero versus missing data.
4. Render and inspect A4/A3 portrait/landscape, 1/100/10,000 rows, multi-page tables, Punjabi and English, and template overrides. Run on authenticated web and installed desktop.
5. Implement verified historical fee-month allocation before certifying monthly arrears by month. Review reconciliation splits and unpaid instruments with source documents. No production data migration or MSI build is included in this patch.
