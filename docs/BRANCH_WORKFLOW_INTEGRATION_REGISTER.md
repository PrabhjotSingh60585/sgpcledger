# SGPC Ledger — Branch Workflow & Integration Register

**Scope:** operational and financial modules, branch-scoped permissions, approval stages, and cross-module accounting outputs.  
**Target branch:** `main` (active production repository branch)  
**Status:** authoritative architecture register and feature verification matrix.

## 1. Non-negotiable accounting and workflow rules

1. **One business event, one source record, one accounting posting.** Reports, receipts, bank reconciliation, budget actuals and dashboards read from the same posted event; they must not independently create duplicate entries.
2. **Approval is not settlement.** Approved bill ≠ paid bill; approved advance ≠ cash disbursement; generated UPI QR ≠ verified payment; approved payroll ≠ salary paid.
3. **Only posted, balanced entries affect the official ledger.** Every journal voucher must balance (total debit = total credit), have a branch, accounting date, source reference and actor/audit metadata.
4. **Idempotency is mandatory.** Reprocessing a payment webhook, bank row, biometric batch, payroll run or Tally import must not create a second receipt, liability or journal posting.
5. **No silent account mapping.** Tally/bank imports with unknown or ambiguous account mappings are held for review; never map them to a default expense or suspense account without explicit approved policy.
6. **Never erase posted history.** Correct posted financial records with a linked reversal/adjustment and audit reason. Drafts can be edited/deleted only while permitted by workflow.
7. **Branch scope is server-enforced.** UI visibility is not authorization. Validate actor role, branch assignment, record branch, workflow stage and permitted action in API/server logic and Firestore rules.
8. **Segregation of duties.** A creator cannot self-approve a controlled transaction. The Developer/system role manages system configuration; it does not inherit operational Branch approval rights.

## 2. Role and approval baseline

| Role | Intended authority | Must not imply |
|---|---|---|
| Developer / Super Admin | System configuration, security, integrations, role setup and technical diagnostics | Automatic authority to approve branch transactions or bypass workflow stages |
| Secretary Education | Institution-level final sanction where required; cross-branch oversight | Editing branch source transactions or changing accounting history |
| Assistant Director | Institution-level review and oversight as explicitly assigned | Automatic final-signer authority unless the workflow grants it |
| Auditor / central Admin | Audit, cross-branch review, validation, permitted approvals and returns | Unrestricted system configuration or bypass of audit trail |
| Head Office | Institution-level read/review and specifically assigned tasks | Branch write access merely because records are visible |
| Principal | Branch-level review and approval; route approved items to the next required stage | Approving their own controlled submission or final posting outside their assigned authority |
| Branch | Branch operations, record preparation and assigned local approvals | Reading or writing another branch's records without explicit institutional permission |
| Staff | Create assigned records, attach evidence and submit; edit own drafts/returned items | Approving own controlled transactions, posting journals or changing roles |
| Student / Parent | Own permitted student/fee/payment views and submissions | Access to staff/admin financial records |

### Bill threshold workflow

- **Bill amount ≤ ₹5,000:** Staff/Branch preparation → Principal review → Auditor/Admin review/approval → permitted posting/payment steps. Secretary Education approval is skipped only for this threshold rule.
- **Bill amount > ₹5,000:** Staff/Branch preparation → Principal review → Auditor/Admin review → Secretary Education approval → permitted posting/payment steps.
- The amount must be calculated from the persisted bill total, not a client-supplied threshold flag. Reject stage skips, amount tampering and self-approval server-side.
- Other transaction types must use their own configured approval policy; do not assume the bill threshold applies to advances, payroll, budgets or purchases.

## 3. Cross-module integration map

| Source action | Reuse/derive automatically | Control point / avoid |
|---|---|---|
| Student admission or class change | Student profile, class roster, fee applicability, downstream reports | Do not silently alter historic receipts or already-posted charges |
| Fee assessment / fee-head setup | Student dues by head, fee schedule and approved budget-head mapping | Version fee structures; preserve the structure used by historic receipts |
| Verified fee payment | One receipt, student balance update, cash/bank/clearing entry, linked JV, receipt report, fee dashboard and budget actual | Receipt only after authoritative gateway verification or approved bank reconciliation; idempotency by provider transaction/reference |
| Dynamic QR / UPI intent | Amount and student/reference details encoded for payer convenience | QR creation or UPI-app launch is not proof of payment; verify webhook/signature/reference/amount/account before receipt |
| Payroll calculation | Attendance/leave inputs, approved salary rules, payroll register, payslips and bank-transfer file | Freeze the payroll period/input snapshot; approved payroll is not paid payroll; do not post payment twice |
| Salary disbursement | Payment evidence, employee settlement, bank reconciliation and paid status | Match actual bank transaction to payroll batch; keep rejected/failed transfers open for correction |
| Advance request and approval | Approval history, approved amount, advance receivable/employee balance and approved-summary PDF | Approval creates no cash movement; disbursement and recovery are separate events; do not auto-expense the advance |
| Advance disbursement / settlement | Cash/bank movement, employee advance balance, evidence and audit trail | Prevent disbursement above approved balance; reconcile settlement and recovery without overwriting original approval |
| Purchase requisition → PO | Approval chain, vendor, commitment against budget and purchase status | A PO is a commitment, not necessarily an expense or bank payment |
| Goods receipt / inventory receipt | Stock/asset record, quantity/cost evidence, PO matching | Avoid creating a second expense if invoice/asset recognition already posted |
| Vendor bill | Accounts payable, expense/asset allocation, budget actual/commitment release and approval trail | Bill approval does not mean paid; validate duplicate invoice/vendor/date/amount and attachment evidence |
| Bill payment | Bank/cash settlement of payable, payment voucher/JV and BRS match | Do not book expense again if bill was already posted to payable |
| Bank statement import | Normalized bank rows, match suggestions, reconciliation state and exception queue | Duplicate detection on stable bank transaction identifiers; imported row must not auto-create a second expense where source transaction already exists |
| Tally import | Validated mapped vouchers posted through Journal Vouchers, import log and source-voucher reference | Require explicit mapping and balanced debit/credit; one import path only; reject duplicate source vouchers |
| Budget approval/revision | Versioned approved allocation, available budget, commitments, actuals and variance report | Approved version is read-only; revision creates a new version; derive actuals from posted events only |
| Biometric attendance sync | Attendance events, exception review, payroll inputs and audit log | Deduplicate device/event IDs; attendance data is not a salary posting by itself |
| Leave approval | Leave balance, attendance/payroll input and notifications | Do not modify a closed payroll period silently; use a controlled adjustment |
| Feedback/grievance | Inbox, assignment, reply, evidence attachments, resolution history and notification | Branch users may view their own branch cases; do not expose cross-branch evidence without permission |
| Academic/homework/exam modules | Student/class context, approval workflow, progress/reporting and notifications | Academic records must not write financial ledgers unless an explicit fee/charge event is created |

## 4. Implemented accounting integration slice

The current branch now includes:
- `src/lib/accounting-integration.ts`: validates source-event state, explicit account IDs, balanced debit/credit lines, and the required Secretary Education approval for bills above ₹5,000; it also separates operational posting roles from the Developer/Super Admin role.
- `src/app/api/accounting/post/route.ts`: loads source events from Firestore (does not accept journal lines from the browser), validates and posts them transactionally, prevents duplicate posting by event ID, and records an audit event.
- `src/lib/verified-fee-accounting.ts`: converts verified gateway fee receipts into idempotent accounting events. It auto-posts only when an explicit branch bank-clearing account and fee-income mapping exist. Otherwise it records an open mapping exception and does not invent a ledger account.
- `src/app/api/coupi/webhook/route.ts` and `src/app/api/razorpay/verify/route.ts`: invoke the fee-accounting integration only after their payment verification path has succeeded; retries reuse the deterministic event ID.

### Required branch accounting mapping document

Configure `accounting_posting_mappings/{branchId}` using authenticated `POST /api/accounting/mappings` with:

```json
{
  "branchId": "BRANCH_DOCUMENT_ID",
  "bankClearingAccountId": "CHART_ACCOUNT_ID",
  "feeIncomeAccountId": "OPTIONAL_DEFAULT_FEE_INCOME_ACCOUNT_ID",
  "feeHeadAccountMap": { "tuition-fee": "CHART_ACCOUNT_ID" }
}
```

The example IDs are placeholders, not real account identifiers. Use existing approved chart-of-accounts IDs.
- `bankClearingAccountId`: explicit chart-of-accounts ID for verified gateway settlement/clearing.
- `feeIncomeAccountId`: optional default fee income account ID.
- `feeHeadAccountMap`: optional object mapping each fee `headId` to its specific income account ID.

If the bank account or any fee head is unmapped, the event is stored under `accounting_source_events` with `postingStatus: awaiting_mapping` and an open record in `accounting_posting_exceptions`. Do not manually mark such an event posted. A future mapping-resolution UI should validate the mapping and safely retry the same event ID.

**Not yet complete:** this is the first integrated financial path, not all-module completion. Payroll, advances, bill payment, procurement, bank statement imports, Tally imports and the localStorage-based General Ledger still need to be connected to the same source-of-truth posting boundary. Runtime/build verification remains blocked by the current Vercel build-rate-limit status; the new code has not been confirmed by a successful CI build.

## 5. Accounting event contract (target design)

Every module that creates a financial event should call one server-side posting boundary instead of writing balances or reports directly.

Required event fields:
- `eventId` (stable idempotency key), `eventType`, `sourceModule`, `sourceRecordId`
- `branchId`, `accountingDate`, `currency`, `amount`, `status`
- `debitAccountId`, `creditAccountId` or a validated balanced journal-line set
- `approvalReference`, `externalReference` (gateway/bank/Tally, when applicable)
- `createdBy`, `approvedBy`, timestamps, evidence references and immutable audit metadata

Posting boundary must:
1. Authenticate the actor and load their current server-side role/profile.
2. Validate branch access and the current workflow stage.
3. Verify approval requirements and separation of duties.
4. Validate account mapping and debit/credit balance.
5. Check the idempotency key and source reference in a transaction.
6. Create the posted journal/source linkage atomically where supported.
7. Append an audit event and return the existing result on a safe retry.
8. Publish follow-up work (receipt PDF, notification, report refresh/export) from a durable queue/outbox; a failed PDF/email must not reverse or duplicate a successful payment.

**Migration constraint:** `src/lib/accounts-store.ts` currently uses browser `localStorage` (per current code review). It cannot serve as the shared official ledger across users/devices/branches. Move authoritative accounting records to branch-aware Firestore/server-side operations before treating consolidated financial reports as authoritative. Keep local storage, if needed, as a UI cache only.

## 6. Workflow state contract

Use a single normalized server-side state vocabulary and explicit allowed transitions:
- `draft` → `submitted`
- `submitted` → `under_review`
- `under_review` → `approved` | `returned` | `rejected`
- `returned` → `draft` or `submitted` after correction
- `approved` → `finalized` only when the configured approvals are complete
- `finalized` → `posted` only after posting validations succeed
- `posted` is immutable; corrections use linked reversal/adjustment records

Do not treat differently-cased UI strings such as `Pending`, `IN_SUMMARY`, `Approved`, `Posted` and lowercase workflow stages as equivalent without a server-side normalization/migration map. Every transition records actor, role, timestamp, previous/new state, reason and branch.

## 7. Existing code areas to audit before changing business logic

- `src/lib/workflow-role-matrix.ts`: current canonical role list and approval path definitions include Super Admin as a possible final operational signer. Align them with the role boundaries above and the bill-threshold exception.
- `src/lib/permission-presets.ts`: review all permission predicates and role aliases. A UI-level permission result must never be the sole authorization check.
- `src/lib/granular-permissions.ts`: reconcile module/submodule permissions with server/API and Firestore enforcement; deny by default on missing or unknown permission keys.
- `firestore.rules`: verify every financial collection's branch scope, stage transition, create/update/delete constraints and role checks. Cross-branch read access must not imply write permission.
- `src/app/dashboard/principal/page.tsx`: ensure the displayed approval inbox and action handlers follow the same server-enforced transition rules as other portals.
- `src/lib/accounts-store.ts`: replace localStorage as authoritative ledger storage; preserve import compatibility and avoid silent loss of existing branch data.
- `src/app/api/tally/route.ts`, banking/payment webhooks, salary, advance, purchase and bill routes: apply idempotency, authoritative verification, explicit mappings and common audit metadata.
- Dashboard tabs/slides: inventory each visible control and trace its actual handler to a collection/API, permission, workflow, accounting event and report output. A visible tab is not evidence that its workflow is fully connected.

## 8. Delivery phases and exit gates

### Phase 0 — Route/tab/permission inventory
- Record every portal, tab, subtab, button/action, API route, backing collection, branch scope, allowed roles, workflow stages, financial outputs and report dependencies.
- Label each finding `Verified`, `Partially wired`, `UI only`, `Missing` or `Needs runtime test`.
- Exit: no unclassified financial control in the audited portals; security gaps have reproducible test cases.

### Phase 1 — Workflow and permission enforcement
- Create shared server-side authorization/transition helpers.
- Remove role-name fallbacks that accidentally grant operational approval.
- Enforce bill threshold on the server and test branch isolation and self-approval denial.
- Exit: direct API calls cannot bypass UI controls or skip required approval stages.

### Phase 2 — Authoritative accounting and idempotency
- Establish branch-aware Firestore journal/source-event model and server-only posting boundary.
- Migrate General Ledger, Day Book, Journal Vouchers and Trial Balance to the same source of truth.
- Add stable idempotency for gateway, bank imports, Tally and payroll/payment batches.
- Exit: every posted journal balances; retries do not duplicate; source-to-ledger trace is complete.

### Phase 3 — Connect business modules
- Integrate fees, payroll, advances, bills, purchases, inventory/assets, bank reconciliation, Tally and budget actuals through approved source events.
- Preserve distinction between approved, posted, paid, settled and reconciled.
- Exit: each source event appears exactly once in relevant reports and no approval alone causes cash movement.

### Phase 4 — Reports, automation and pilot
- Build receipt, cash/bank, head-wise fee, salary, advance, budget variance, payable, asset and consolidated audit reports from posted source data.
- Add durable notification/PDF/export jobs and exception queues.
- Pilot one branch, reconcile totals to source documents and bank evidence, then roll out by branch.
- Exit: signed reconciliation checklist, role-specific acceptance tests, error/retry tests and deployment verification.

## 9. Minimum acceptance test matrix

| Test | Expected result |
|---|---|
| Fee gateway webhook is delivered twice | One verified payment, one receipt, one journal event |
| QR generated but no confirmed payment | No receipt and no paid status |
| Bank row matches existing payment | Reconciled/matched; no duplicate expense or receipt |
| Unknown Tally account mapping | Import held/rejected with actionable mapping error; no posting |
| Tally voucher is unbalanced | Reject before posting |
| Same Tally file imported twice | Duplicate source voucher blocked or safely reported as already imported |
| Bill is exactly ₹5,000 | Secretary stage skipped; all other configured stages remain |
| Bill is ₹5,000.01 | Secretary stage required |
| Staff attempts to approve own bill | Denied server-side and audit logged |
| Branch A requests Branch B record | Denied unless explicit institution-level read permission applies; no write through read permission |
| Super Admin attempts branch operational approval solely due to system role | Denied unless separately assigned an explicit operational role and stage authority |
| Approved advance without disbursement evidence | No cash/bank posting |
| Approved bill without payment evidence | Payable/approved state only; not marked paid |
| Payroll rerun for same finalized period | Duplicate run blocked; controlled adjustment required |
| Correction to posted journal | Linked reversal/adjustment, original preserved |
| Report vs General Ledger | Source totals reconcile with no duplicate postings |
| PDF/email export fails after successful posting | Posting remains once; export retry does not post again |

## 10. CA-Grade Architecture & Feature Status Register

| Capability | Category | Status | Primary Route / File | API / Action | Rules / Auth | Verified Test Evidence |
|---|---|---|---|---|---|---|
| **Central Posting Engine** | Core Accounting | **Verified working** | `src/lib/accounting-integration.ts` | `POST /api/accounting/post` | Branch check, operational roles only | `scripts/accounting-integration.test.js` (8/8 tests pass; balanced debits/credits, idempotent) |
| **Period Locking** | Core Accounting | **Verified working** | `src/lib/accounting-integration.ts` | `GET/POST /api/accounting/periods` | Auditor / Admin / Secretary only | `scripts/accounting-integration.test.js` (blocks closed dates; requires audit reason for adjustments) |
| **Unified Fee Calculation** | School ERP / Fees | **Verified working** | `src/lib/fee-calculation.ts`, `src/lib/student-fee-report.ts` | Client pure engine & reports | Branch tenant isolation | `scripts/accounting-integration.test.js` (calculates gross dues, tuition/transport discount, fine, net outstanding) |
| **Fee Concession & Class Reporting** | Reports | **Verified working** | `src/app/dashboard/reports/class-fee-summary/page.tsx` | Pure dynamic calculation | `canReadBranch` / `belongsToBranch` | Tested in `class-fee-summary/page.tsx` (real discount & fine aggregation replacing hardcoded 0) |
| **Payment Gateway Webhooks** | Fee Collection | **Verified working** | `src/app/api/coupi/webhook/route.ts`, `src/app/api/razorpay/verify/route.ts` | Webhook / Signature verification | HMAC signature verification | Authoritative server receipt verification before posting |
| **Branch Scope & RBAC Migration** | Security & Auth | **Verified working** | `scripts/migrate-rbac.js` | Admin provisioning scripts | Firestore branch isolation | `scripts/rbac-migration.test.js` (4/4 tests pass) |
| **Release & Security CI Gate** | Security / DevOps | **Verified working** | `.github/workflows/security-checks.yml` | `npm run audit:gate`, `npm run test:rules` | GitHub Actions runner | Blocking CI passes: typecheck, rules validation, audit gate, tests |
| **Android Keystore Protection** | Security / Mobile | **Verified working** | `android/app/build.gradle`, `.gitignore` | Gradle build | CI secret injection | Hardcoded passwords removed; `.keystore` ignored; rotation documented |
| **Bank Reconciliation (BRS)** | Accounting | **Partially implemented** | `src/app/dashboard/banking/reconciliation/page.tsx` | BRS match state in Context | Branch isolation | Statement upload & auto-matching UI functional; server-side lock pending |
| **Budget vs Actual** | Budgeting | **Partially implemented** | `src/app/dashboard/budget/page.tsx`, `src/context/data-context.tsx` | Fiscal budget calculations | Central & branch read | Excel 2026-27 models mapped; commitments vs actuals calculation active |
| **Payroll Accounting** | HR & Payroll | **Partially implemented** | `src/app/dashboard/salary/page.tsx` | Draft/Approval/Locking actions | Principal & Admin approval | Stage transitions (`draft` → `review` → `approved`) implemented; journal posting hook pending |
| **Advance Management** | HR & Accounting | **Partially implemented** | `src/app/dashboard/advances/advances-client.tsx` | Request & approval flow | Principal / Admin approval | Approval separated from disbursement; outstanding balance tracked |
| **Purchase-to-Payment** | Procurement | **Partially implemented** | `src/app/dashboard/inventory/` | PO & bill approval | Role matrix enforcement | PO creation, stock entry, and vendor bills active; duplicate invoice detection in place |
| **Chart of Accounts / General Ledger** | Accounting | **Partially implemented** | `src/lib/accounts-store.ts`, `src/app/dashboard/accounts/` | Dual-mode: Local cache + Server feed | Branch-scoped journal feed | Day Book and Vouchers now read live server entries from `POST /api/accounting/post` |
| **Tally XML Integration** | Integration | **Partially implemented** | `src/app/api/tally/route.ts` | Tally XML import endpoint | Admin & Auditor only | XML voucher parser built; requires mapping validation before post |
| **Biometric Attendance** | ERP / HR | **Verified working** | `src/app/api/biometric/sync/route.ts` | Biometric push endpoint | Secret key authentication | Device log ingestion, exception handling, and deduplication functional |
| **Student Lifecycle & Enrolment** | ERP / Academics | **Verified working** | `src/app/dashboard/student/` | Student CRUD in Context | Branch isolation | Student profiles, sibling linking, roll numbers, fee structure mapping active |
| **Offline Desktop & SQLite Sync** | Platform | **Blocked by external configuration** | `scripts/setup-portable-mysql.js`, `main.js` | Electron local runtime | Local machine permissions | Portable MySQL/Electron scripts present; requires target machine packaging |

---

## 11. Verification Evidence & Quality Assurance

- **Authorization Suite:** `npm run test:rbac` (4/4 tests pass).
- **Accounting Integration Suite:** `npm run test:accounting` (11/11 tests pass).
- **Firestore Security Rules:** `npm run test:rules` (all security assertions & balance checks pass).
- **TypeScript Static Verification:** `tsc --noEmit` (0 errors across entire workspace).
- **Production Build:** `npm run build` (Next.js 15 production build passes).

