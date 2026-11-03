# Original Accounting Plan — Implementation Register

**Scope:** Convert the 15-slide Finance Management design into one controlled, branch-aware accounting lifecycle.
**Implementation branch:** `feature/original-accounting-plan-integration`
**Rule:** A slide or UI route is not considered integrated until its source event is created from trusted server-side evidence, posted once to the common journal, and consumed by reports without a second calculation path.

## Target 15-slide sequence

1. Account Management — authoritative Chart of Accounts and branch-aware account mappings.
2. Budget Allocation — approved, versioned budget heads, commitments, actuals and variance.
3. Income Management — fees, donations, grants, rent and other receipts.
4. Fee Collection — verified payment, receipt, student balance and one accounting event.
5. Expense Management — approved expense voucher and payment evidence.
6. Bill Management — vendor bill verification, payable recognition and duplicate-invoice control.
7. Advance Management — sanction, disbursement, settlement and recovery as separate events.
8. Purchase Management — requisition, comparative quotes, PO, goods receipt and invoice matching.
9. Salary Management — payroll accrual, payable, disbursement, deductions and arrears.
10. Bank & Cash Management — bank/cash masters, account purpose and controlled transfers.
11. Bank Reconciliation — imported statement rows, match decisions, exceptions and locked reconciliation.
12. Journal & Ledger — common Day Book, Journal Vouchers, General Ledger and Trial Balance.
13. Financial Approval Centre — server-enforced workflow, segregation of duties and amount thresholds.
14. Financial Reports — statements and management reports derived from posted journal data.
15. Audit & Compliance — immutable audit, period locks, reversal links and Tally/ERP difference reporting.

## Implemented in this change set

- Expanded the central accounting validator's supported source-module contract to cover fee collection, other income, grants, expense booking, vendor bills/payments, payroll accrual/disbursement, advance disbursement/recovery, purchase payments, inventory/asset recognition, bank transfers/charges/adjustments, Tally imports and manual journals.
- Added source-event amount-to-journal-total validation, ISO currency validation and a bounded journal-line limit.
- Applied the existing server-side bill approval rule to both vendor-bill recognition and bill-payment posting. The Secretary Education approval remains required at or above ₹5,000.
- Explicitly excludes purchase commitments/POs from posted accounting modules: a PO is a budget commitment, not an expense or bank payment.
- Hardened the posting endpoint against a source document whose embedded event ID differs from its Firestore document ID.
- Added a branch-authorized, account-filtered, date-filtered, cursor-paginated General Ledger activity API that reads only posted journal lines. Its response labels debit/credit totals as page totals and explicitly does not claim opening/closing balances or a complete Trial Balance.
- Tightened Tally staging date validation to reject impossible calendar dates rather than relying on JavaScript date normalization.
- Tally central staging now preserves the full normalized ledger-line breakdown per voucher (original ledger name, debit/credit side, amount and line number), enforces 2–200 lines, and rejects line totals that do not balance to the voucher amount within ₹0.005.
- Extended accounting integration tests for the new source-module contract, amount integrity, bill approvals, invalid currency and journal line bounds.
- Retains the Tally–ERP reconciliation bridge in this branch. Reconciliation mappings suppress only the exact linked mirror in the report; they do not mutate source transactions.

## Integration status — do not overstate

| Workstream | Current evidence | Status | Remaining exit gate |
|---|---|---|---|
| Chart of Accounts / Account Management | Master account service and existing account slides | Partial | Move authoritative master and account mappings to server-side branch-scoped storage; verify every module uses it |
| Budget Allocation | Existing budget module and Tally budget mapping UI | Partial | Versioned approval, commitments, posted actuals and revision audit must reconcile |
| Income / grants / donations | Income slide and existing income functions | Partial | Trusted source events and account mapping for each receipt type |
| Fee Collection | Verified fee gateway integration and posting-event model | Integrated first slice | Resolve existing webhook/manual journal coexistence and verify once-only posting end to end |
| Expense Management | Day Book / expense modules | Partial | Replace local-only writes with approved source events and posted journal |
| Bill Management | Bill approval and payment workflows | Partial | Separate payable recognition from payment; source-event hooks and duplicate invoice test |
| Advance Management | Approval, disbursement and recovery modules | Partial | Distinct approval, disbursement, settlement and recovery postings |
| Purchase Management | PO, inventory and bill workflows | Partial | Commitment is not expense; goods receipt and invoice matching must prevent double recognition |
| Salary Management | Payroll approval and bank disbursement modules | Partial | Accrual, payable, deductions and actual bank settlement posting |
| Bank & Cash | Bank master and account purpose controls | Partial | Shared server-side balances and controlled transfer journal |
| Bank Reconciliation | Statement import and matching UI | Partial | Server-side finalization, stable bank-row idempotency and locked reconciliation |
| Journal & Ledger | Server journal endpoint plus localStorage legacy stores | Partial | Migrate Day Book, vouchers, GL and TB to shared server journal; localStorage cache only |
| Financial Approval Centre | Existing role and approval workflows | Partial | One server-side transition service for all controlled finance actions |
| Financial Reports | Income & Expenditure, reports and Tally bridge | Partial | Derive all totals from posted journals; reconcile exports and drill-down |
| Audit & Compliance | Audit logs, period lock service and Tally comparison | Partial | Append-only reversal workflow, branch-scoped audit verification and period-close tests |

## Accounting event boundary

The following distinctions are mandatory:

- **Draft / submitted / approved** are workflow states; none of them is a ledger posting.
- **Purchase order** is a commitment; it is not an expense, payable settlement or cash movement.
- **Vendor bill recognition** records expense/asset and payable once.
- **Bill payment** settles the payable; it must not book the expense again.
- **Advance sanction** is not disbursement. Disbursement creates an advance receivable; settlement and recovery reduce that balance.
- **Payroll approval/accrual** creates salary liability. Bank-confirmed disbursement settles the liability; approval alone never marks salary paid.
- **UPI QR generation** is not a verified payment.
- **Bank statement import** creates a statement row and match candidate, not a second expense.
- **Tally import** must use explicit ledger mapping, balanced vouchers and stable source-voucher identity. The reconciliation bridge is not a substitute for posting validated Tally vouchers.
- **Only posted balanced journals** feed official Trial Balance, Balance Sheet, Income & Expenditure and Cash Flow reports.
- Posted entries are immutable. Corrections use linked reversal/adjustment entries with reason and actor.

## Rollout phases and gates

### Phase A — Common contract and safe posting
- [x] Define expanded accounting source-module contract.
- [x] Validate balanced journals, source amount, currency, date, branch and explicit account IDs.
- [x] Preserve period-lock and bill approval enforcement.
- [x] Add regression tests for source-module and amount validation.
- [ ] Verify CI and production build on this branch.
- [ ] Confirm the fee webhook does not create a second journal path alongside the common posting endpoint.

### Phase B — Server-side source adapters
- [ ] Fee receipt and other-income adapters.
- [ ] Vendor bill recognition and bill payment adapters.
- [ ] Payroll accrual and verified bank disbursement adapters.
- [ ] Advance disbursement, settlement and recovery adapters.
- [ ] Purchase invoice / asset recognition adapters.
- [ ] Bank transfer, charges and finalized BRS adapters.
- [ ] Tally voucher import adapter with ledger mapping and duplicate source-voucher rejection.

### Phase C — One authoritative ledger
- [ ] Migrate Chart of Accounts, Day Book, Journal Vouchers and General Ledger to branch-aware server storage.
- [ ] Make localStorage a migration/cache layer only.
- [ ] Build Trial Balance from posted journal lines and verify Dr = Cr by branch and period.
- [ ] Reconcile opening balances and historical data before cutover; never silently discard legacy records.

### Phase D — Reporting, controls and pilot
- [ ] Rebuild official statements from posted journals and documented account classifications.
- [ ] Add source-to-journal-to-report drill-down for every financial slide.
- [ ] Test duplicate retries, branch isolation, self-approval denial, period locks and reversals.
- [ ] Pilot one branch against Tally and bank statements; obtain finance/auditor sign-off before institution-wide rollout.

## Release safety

This change set is a foundation, not a declaration that all 15 slides are fully integrated. No existing financial records are migrated, deleted, overwritten or reclassified by these changes. Do not enable consolidated official reporting for a module until its source adapter, branch authorization, posting idempotency, report inclusion and reconciliation tests have passed.

## Additional safety fixes from PR review

- Vendor bill and bill-payment source events now require an explicit positive persisted amount. The amount must still equal the balanced journal total before the approval threshold is evaluated; missing amounts cannot bypass Secretary Education approval.
- The accounting journal currently accepts INR only. Foreign-currency vouchers must be converted with documented exchange-rate evidence before they enter the INR ledger; a three-letter string alone is not accepted as a valid currency.
- BRS-imported unmatched statement rows now use the distinct `bank_statement` day-book source type instead of `manual`. They remain statement evidence and are excluded from the posted manual day-book reporting path. Manual day-book rows are included only when a final posting state is explicitly present.
- Regression tests were added for missing vendor-bill amounts and unsupported currency identifiers.

## Payroll accrual adapter (2026-11-03)

- Added `src/lib/verified-payroll-accounting.ts` to derive a balanced payroll accrual only from an approved salary record. It checks gross salary against net payable plus employee deductions, includes employer EPF/ESI in expense and statutory liabilities, and requires explicit branch account mappings.
- Added `POST /api/accounting/payroll-accrual`. The server loads salary records from the authoritative `salaries` collection, checks approval status and branch authorization, enforces configured 2FA, uses deterministic event IDs, respects locked accounting periods, posts balanced journals transactionally, and records mapping/validation exceptions instead of inventing accounts.
- Salary approval and bulk approval now trigger this server adapter. Approval creates an accrual liability only; it does not claim salary was paid or bank-disbursed.
- Branch accounting mapping API now accepts explicit salary expense, net-payable, EPF, ESI, TDS, professional-tax, advance-recovery and other-deduction account IDs.
- Regression tests cover payroll balancing, missing mappings and inconsistent gross/net totals.

## Verified payroll and vendor-bill workflow adapters

- Salary approval now calls the server-side payroll accrual adapter. The adapter re-reads the approved salary record, validates the branch, accounting period and explicit payroll account mappings, and posts the salary expense / statutory liabilities / net-payable journal idempotently. The response explicitly does not mark the salary as paid or settled.
- New expense / bill records now enter the appropriate Draft or Pending approval queue instead of being auto-marked Approved. Every bill approval transition records actor UID, role, previous/next status, remarks and timestamp in `approvalHistory`.
- Vendor bills are recognized only after the Principal + Auditor/Admin approvals and, at or above ₹5,000, final Secretary Education sanction. The bill must be marked Passed Bill, have supporting bill attachment IDs, a positive amount and explicit expense/payable account mappings.
- Vendor bill recognition posts Dr Expense / Cr Accounts Payable. It does not post a bank payment. Bank settlement remains a separate workflow and must be backed by bank evidence.
- Added regression coverage for approval role normalization and the inclusive ₹5,000 approval threshold.
