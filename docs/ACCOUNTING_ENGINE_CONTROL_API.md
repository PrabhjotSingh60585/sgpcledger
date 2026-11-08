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


---

# Accounting Integration — ERP / Tally End-to-End Delivery Plan

This plan defines how the 15 Accounting Integration workspaces must connect to every financial source module and to external accounting products such as TallyPrime or another ERP. It is a delivery specification, not a claim that every connector or auto-post adapter is already live.

## 1. Target operating model

Every financial event must pass through one controlled pipeline:

`Operational source → immutable source event → validation → approval → account mapping → duplicate/external match → journal preview → atomic post → persisted-journal verification → reconciliation → audit/period close`

The central accounting engine remains the only generic posting boundary. Source modules must not independently write General Ledger entries or create parallel financial balances.

## 2. Connector setup and control

For each ERP/Tally connection, provide a governed connector profile with:

- Connector type and version (TallyPrime XML/HTTP, ERP API, approved CSV/XLSX import, or another supported adapter).
- Tally company/ERP tenant identity, branch mapping, financial year and timezone.
- Connection endpoint, test-connection action, last successful handshake and last sync timestamp.
- Secret storage on the server only; never expose API keys, passwords or Tally credentials in browser state or logs.
- Read-only discovery/test mode before enabling import or write-back.
- Explicit permissions for import, reconciliation, journal export and write-back; default to read-only.
- Connection health, retry queue, rate limits, sync cursor and operator audit history.

Tally LAN connectivity is not equivalent to cloud connectivity. A deployed server cannot assume it can reach a user's local Tally machine; use an approved local bridge/agent or a securely reachable configured endpoint and show the actual connection test result.

## 3. Source-to-accounting event adapters

Create a server-side adapter for each source module, using authoritative record IDs rather than browser-supplied amounts or journal lines. Initial coverage:

| Source module | Accounting event | Required checks |
|---|---|---|
| Fees / receipts / donations / grants | Receipt recognition and settlement | Receipt ID, student/donor/fund, bank/cash settlement, receipt reversal |
| Bills / procurement / inventory | Invoice recognition, GRN and payment | Vendor, PO/GRN/invoice chain, quantity, tax, approval and payment evidence |
| Payroll / HR | Payroll accrual and salary disbursement | Approved payroll batch, gross-to-net, statutory deductions, bank settlement |
| Advances | Advance issue, recovery and bill settlement | Sanction, recipient, outstanding balance, settlement documents |
| Bank / cash / cheques | Deposit, withdrawal, transfer and bank charges | Bank statement reference, value date, cheque and settlement status |
| Fixed assets | Acquisition, capitalization, depreciation and disposal | Asset register, capitalization threshold, useful life and approval |
| Budget / grants | Commitment, utilization and release | Sanction, fund restriction, budget head and utilization evidence |
| Manual journals | Adjustment and correction | Narration, attachment, maker-checker approval and period status |

Approval is not proof of payment. A PO is not an expense. Payroll accrual is not payroll disbursement. Advances remain receivables until settled or recovered.

## 4. Tally / ERP import lifecycle

1. Discover companies, financial years, voucher types, groups, ledgers and tax masters in read-only mode.
2. Normalize the source payload while retaining original voucher type, voucher number, GUID/master ID, date, narration, party, ledger lines, tax splits and original payload hash.
3. Stage the import as `received` / `awaiting_mapping`; staging must not change official ledger balances.
4. Validate dates, amounts, line counts, Dr/Cr totals, company, branch, period, voucher identity and duplicate fingerprints.
5. Map every external ledger to an approved Chart of Accounts ID and preserve the original external ledger name/code.
6. Match to ERP source events using deterministic one-to-one rules. Exact match can be linked; ambiguous, partial and mismatched items remain exceptions.
7. Preview the proposed journal and source/Tally comparison for reviewer approval.
8. Post only when the chosen system-of-record policy says SGPC Ledger is responsible for creating the journal. If Tally already contains the official posting, link and verify it instead of reposting.
9. Store the external reference, internal event ID, journal ID and reconciliation evidence as one traceable chain.

## 5. Journal posting and verification contract

For each event, the server must:

- Load the source record and verify branch ownership, active role, approval state and accounting period.
- Derive the amount and journal lines from authoritative server data and approved mappings; do not trust client-submitted totals.
- Validate currency, account status, tax treatment, dimensions, supporting evidence and debit-credit equality.
- Use a deterministic event key and idempotency constraint so retries cannot create a second journal.
- Create journal header, journal lines, source-event status update and audit record atomically.
- Re-read the committed journal by journal ID and source event ID.
- Confirm `status=posted`, expected branch/date/reference, all mapped accounts, debit total = credit total, and exactly one active journal for the event.
- Return a success state only after persisted verification. Otherwise return `verification_failed` and create an exception with a reason and retry/review path.

The verification screen must show source document, proposed journal, persisted journal, Dr total, Cr total, variance, posting user, posted timestamp, period, external voucher reference and audit link. A UI toast or local state change is not evidence of a successful post.

## 6. Reconciliation and exception controls

Provide queues for:

- Imported but not mapped.
- Mapped but not approved.
- Approved but not posted.
- Post attempted but persisted verification failed.
- Posted internally but not found in Tally/ERP.
- Present in Tally/ERP but not represented by an approved internal source.
- Duplicate, partial, one-to-many or ambiguous match.
- Amount, date, tax, ledger, branch or period mismatch.
- Reversal, cancellation and post-period adjustment.

Every exception needs owner, severity, age, reason, source evidence, resolution note and immutable reviewer history. Manual matching must lock both records so neither can be linked twice.

## 7. Roles, approvals and period governance

- Maker creates or imports; checker validates; authorized approver approves; posting service posts; auditor reviews independently.
- Separate connector administration from accounting approval and journal posting permissions.
- Enforce branch-level data isolation, central role boundaries and recent two-factor verification for sensitive accounting actions.
- Apply configurable approval thresholds and dual approval for sensitive or high-value transactions.
- Block posting into locked periods. Reopening a period requires elevated approval and a reason.
- Never edit/delete posted history. Corrections require linked reversal or adjustment journals.
- Retain source payload hash, actor, timestamp, connector, approval chain, mapping version and journal reference.

## 8. Phased delivery and acceptance gates

| Phase | Deliverable | Exit criteria |
|---|---|---|
| A — Connector foundation | Connector profiles, secure credentials, health test, read-only discovery | Connection tests and secret-handling tests pass |
| B — Data normalization | Tally XML/API adapters, immutable staging, stable source IDs | Re-import is idempotent; raw identity is preserved |
| C — Mapping and matching | Ledger mapping, dimensions, deterministic matching and lock records | Every posted line maps; ambiguous matches never auto-link |
| D — Module adapters | Fees, bills, payroll, advances, bank/cash, grants, assets | Each adapter derives values from authoritative source records |
| E — Journal controls | Preview, atomic posting, idempotency and persisted verification | No unbalanced, duplicate, unauthorized or locked-period journal |
| F — Reconciliation | Internal GL vs source subledgers vs Tally/bank | Differences are visible, owned and explainable |
| G — Shadow mode | Run proposed journals without posting; compare with accountant/Tally results | Auditor signs off per module and sample period |
| H — Controlled automation | Enable auto-post module by module with kill switch and exception queue | Monitoring, rollback-by-reversal and alerting verified |
| I — Financial close | Complete paginated ledger, opening balances, trial balance and period lock | Debit-credit balance and source reconciliation independently certified |

## 9. Mandatory test scenarios

1. Same source event submitted twice and concurrently — exactly one journal.
2. Tally voucher imported twice or same batch retried — no duplicate staging or posting.
3. Tally and ERP event exact match — link without a second journal.
4. Amount/date/ledger/branch mismatch — exception, no automatic posting.
5. Missing or inactive account mapping — blocked with actionable reason.
6. Unbalanced journal lines — rejected before commit.
7. Locked financial year/period — rejected even if the UI still has a stale open screen.
8. Approval revoked after preview — posting rejected on server re-check.
9. Branch user requests another branch — denied and audited.
10. Network timeout after commit — retry returns the existing journal, not a duplicate.
11. Commit succeeds but journal re-read fails — status remains unverified and exception is raised; never show success.
12. Tally already has the voucher — reconcile/link according to system-of-record policy, never double-post.
13. Reversal — original remains immutable and a linked offset journal is created.
14. Payroll accrual followed by bank payment — two distinct events, no double-counting.
15. Period close — all queues, exceptions, opening balances and trial balance are checked before lock.

## 10. Current implementation boundary

The existing foundation includes the central posting API, read-only accounting engine feed, Tally staging, paginated GL activity, server-backed Tally–ERP reconciliation links and an approved payroll accrual adapter. The Tally staging path still requires full XML normalization, account mapping and source-event creation before it can post; payroll bank disbursement remains a separate adapter. The phases above must be tracked as individually tested delivery gates rather than displayed as completed features.
