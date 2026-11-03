# Accounting Engine Control API

## Implemented endpoint

`GET /api/accounting/engine` is the first server-backed control-centre read model.

It requires a verified Firebase ID token and applies the same operational role boundary as the journal API:

- Branch, Branch Manager and Principal can only inspect their own branch.
- Auditor, Admin, Executive, Secretary Education, Assistant Director and Head Office can inspect the institution or request a branch.
- Super Admin/Developer is not automatically granted operational financial authority.

Optional query parameters:

- `branchId`: central finance roles may scope the response to one branch.
- `limit`: bounded recent-record window (10–300; default 100).

The response includes compact source-event rows, posted journal rows, unresolved posting exceptions, and queue counts. It reads:

- `accounting_source_events`
- `accounting_journal_entries`
- `accounting_posting_exceptions`

The endpoint is read-only. It does not create, modify, post, reverse or reconcile any financial record.

## Important interpretation

The returned counts describe the bounded recent queue window, not the complete accounting balance. Official financial balances must come from a complete, paginated aggregation of posted journal lines. Do not use the control-centre queue totals as Trial Balance, Income & Expenditure or Balance Sheet figures.

Only journal documents with `status: posted` are included in the journal list. Source events remain visible separately so that received, awaiting-mapping, pending and posted states are not conflated.

## Posting contract

The existing `POST /api/accounting/post` remains the sole generic posting boundary:

1. Client supplies only an event ID.
2. Server loads the source event from Firestore.
3. Server verifies branch access, approval state, accounting period, account IDs, debit/credit balance and source amount.
4. Server atomically creates the journal, marks the source event posted and writes an audit log.
5. Repeated requests return the existing journal instead of creating a duplicate.

Verified fee gateway events retain their dedicated server-verified path. A QR/payment intent is not proof of settlement.

## Next integration gates

This API is a control-centre foundation, not a claim that all module data is already connected. Before live institutional rollout:

1. Add trusted server-side source-event adapters to each financial module.
2. Import Tally vouchers into a server-side immutable staging collection, preserving original voucher identity and payload.
3. Reconcile Tally to ERP source events using strict one-to-one matching. Ambiguous and near matches must remain exceptions.
4. Persist confirmed reconciliation links and variance evidence server-side; browser localStorage links are not an authoritative audit record.
5. Build complete paginated ledger aggregation and migrate reports only after opening balances and historic records reconcile.
6. Run in shadow mode and obtain Auditor sign-off before enabling automatic posting for each module.

## Accounting invariants

- Approval is not payment; payment is not expense recognition.
- A bill recognition and its later settlement are separate events.
- Payroll accrual and payroll disbursement are separate events.
- Advances remain assets until supported settlement/recovery.
- Purchase orders are commitments, not posted expenses.
- A Tally match links two representations of one event; it must not create a second journal.
- Differences are preserved as exceptions. Never silently overwrite either source.
- Posted journals are immutable; corrections use reversal or adjustment entries.


## Tally import staging API

### `POST /api/accounting/tally-staging`

- Central finance roles only; requires verified Firebase authentication and active profile.
- Enforces the user's configured 2FA claim when their profile requires 2FA.
- Accepts a stable batch ID, branch ID and 1–498 normalized vouchers (bounded to Firestore's 500-write transaction limit including batch and audit records). The Tally import preview now has a separate **Stage for Central Review** action that sends balanced non-duplicate vouchers using the signed-in Firebase ID token; it does not invoke the legacy local commit action.
- Validates original voucher type/number, real calendar date, positive amount, direction, and 2–200 original ledger lines per voucher. Debit/credit line totals must balance and equal the voucher amount within ₹0.005. Raw XML is bounded and rejects DTD/entity declarations.
- Uses a deterministic SHA-256 fingerprint based on branch, voucher type, voucher number, date and amount to block re-imports.
- Preserves every normalized Tally ledger line (original ledger name, debit/credit side, amount and line number) in `tally_import_staging`, alongside voucher identity and batch metadata in `tally_import_batches`; an audit event records the import.
- Repeated batch IDs are idempotent; a batch ID cannot be reused for another branch.

### `GET /api/accounting/tally-staging`

- Returns a bounded, branch-scoped queue for authorised finance roles.
- Omits raw XML from the read response.
- Staged rows remain `awaiting_mapping` / `not_posted`; no journal is created and no financial report changes.

The staging API is not a replacement for the existing Tally LAN gateway. It accepts normalized voucher rows from a trusted import/preview workflow. It does not yet parse Tally XML into normalized voucher rows, map Tally ledgers to Chart of Accounts, create approved accounting source events, or post journals. Those remain explicit next gates.


## Paginated General Ledger account activity

### `GET /api/accounting/ledger`

Required query parameter: `accountId` from the Chart of Accounts.

Optional query parameters:

- `branchId`: central finance roles may select a branch; branch roles are always restricted to their own branch.
- `from` / `to`: inclusive real calendar dates in `YYYY-MM-DD`.
- `limit`: 1–300 posted journal entries per page (default 100).
- `cursor`: the last journal document ID returned by the previous page.

The endpoint reads only `accounting_journal_entries` with `status: posted`, filters journal lines to the requested account, and returns page activity plus page debit/credit totals. Cursor reuse is checked against branch, date range and account scope.

**Important:** page totals are not opening/closing balances or a Trial Balance. The consumer must retrieve all pages and combine them with independently verified opening balances before publishing official statements. No historic data is migrated or rewritten by this endpoint.

## Tally–ERP reconciliation control API

### `GET /api/accounting/tally-erp-reconciliation` and `POST /api/accounting/tally-erp-reconciliation`

- Confirmed manual links are stored in the shared `tally_erp_reconciliations` collection, not browser localStorage.
- The server creates deterministic lock records for both sides in `tally_erp_reconciliation_locks`; one Tally row and one ERP row can participate in at most one active manual link per branch.
- Link and unlink operations require central finance authority, active account status, configured 2FA completion, and create audit evidence.
- Branch roles can read only their own branch's links. Central finance roles can read institution-wide links or filter by branch.
- Every financial ledger consumer receives the same server-backed mapping list through the shared reconciliation hook. The shared ledger builder applies pair-level suppression before returning income, expenditure, budget actuals, executive dashboard data or in-app ledger sync rows.
- Exact automatic matches remain deterministic and one-to-one; manual links are explicit reviewer decisions. Neither operation edits source records or creates a journal.

## Accounting read security and pagination

- `GET /api/accounting/engine` and `GET /api/accounting/ledger` now enforce the user's configured recent 2FA claim before returning financial data.
- General Ledger pagination cursors identify the last journal document scanned. A cursor is valid even when that journal contains no line for the requested account; this is required to traverse sparse accounts without skipping or blocking later matching rows.

## Approved payroll accrual adapter

### `POST /api/accounting/payroll-accrual`

- Accepts 1–100 salary record IDs; it does not accept amounts or journal lines from the browser.
- Loads each record from the authoritative top-level `salaries` collection and requires `status=approved`, an allowed operational role, the record's own branch authorization, and configured 2FA.
- Derives the accrual date from the salary month/year and validates gross pay against net payable plus employee deductions. Employer EPF/ESI are added to salary expense and statutory payable lines.
- Requires explicit account IDs in `accounting_posting_mappings/{branchId}`: `salaryExpenseAccountId`, `salaryPayableAccountId`, `epfPayableAccountId`, `esiPayableAccountId`, `tdsPayableAccountId`, `professionalTaxPayableAccountId`, `advanceReceivableAccountId`, and `otherDeductionsPayableAccountId` where the corresponding amount is non-zero.
- Uses deterministic event/journal IDs, validates locked periods, creates a balanced server journal transactionally, and records open exceptions when totals or mappings are incomplete.
- This is an accrual, not a salary payment. It does not reduce bank balances or represent bank disbursement. Payroll bank payment remains a separate unimplemented source adapter requiring verified settlement evidence.
