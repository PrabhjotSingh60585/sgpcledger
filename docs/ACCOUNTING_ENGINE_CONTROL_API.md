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
