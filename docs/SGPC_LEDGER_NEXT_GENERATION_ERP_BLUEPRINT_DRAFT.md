# SGPC Ledger — Next-Generation Institutional ERP Blueprint
**Status:** Draft for architectural review  
**Prepared:** 3 November 2026  
**Scope:** Multi-branch institutional ERP for SGPC-governed schools and affiliated institutions  
**Baseline reviewed:** Repository `main`, including README feature register, branch workflow integration register, accounting engine API notes, security rules, payment confirmation notes, application routes and package configuration.

> This is a target-state blueprint, not a certification that every feature currently works in production. The existing repository documents some capabilities as verified, others as partial, and several workflows still require end-to-end operational validation.

---

## 1. Executive direction

SGPC Ledger should evolve from a collection of powerful school and finance modules into a **single institutional operating system**. Every branch should operate independently for daily work while central offices receive consolidated, near-real-time visibility and enforce common policies.

The platform's defining rule should remain:

**One real-world event → one authoritative source record → one controlled workflow → one accounting consequence (where applicable) → multiple consistent views and reports.**

The ERP must not allow the same fee, bill, salary, advance, purchase, bank credit or grant expense to be entered independently in multiple modules. A source event is created once; approvals, payment, inventory, accounting, audit, notifications and reports reference that event.

### Outcomes
1. Reliable financial position by branch, institution, fund, grant, bank account and financial year.
2. Full student lifecycle from enquiry to alumni/transfer, with a consistent student identity.
3. Payroll, attendance, leave and staff records linked to verified source data.
4. Procurement and inventory controls from requisition through purchase, receipt, issue, invoice and payment.
5. Central oversight with branch-level accountability, maker-checker controls and traceable approvals.
6. Secure parent/student services without exposing internal ERP data.
7. Offline-resilient branch operations with safe synchronization and conflict handling.
8. Audit-ready reporting with drill-down from dashboard figure to source record, approval, voucher and bank evidence.

---

## 2. Existing repository assessment

### 2.1 Current strengths documented in the codebase
- Next.js App Router, React 19 and TypeScript application, with Firebase/Firestore and Firebase Admin integration.
- Dedicated portals and role-aware navigation for central and branch users, plus a student/parent portal.
- A central accounting posting API and period-locking design; the documented rule is that journals balance and are posted server-side with deterministic idempotency keys.
- A shared fee calculation engine intended to keep parent portal, fee desk and reports consistent.
- Payment verification endpoints for gateway callbacks, and a documented distinction between payment initiation, bank verification and official receipt issuance.
- Branch-scoped RBAC and Firestore rules, including second-factor checks for sensitive financial records.
- Biometric attendance push endpoint, student lifecycle workflows, Tally integration, grant management, salary, advances, budgets, procurement, reports and communication modules.
- A broad automated test suite covering accounting, RBAC, workflows, biometric integration, financial controls, payment security and school ERP functions.

### 2.2 Gaps explicitly identified by the repository's own feature register
The README marks the following areas as **partial**, so they must be treated as priority completion and verification work rather than assumed complete:
- Bank Reconciliation Statement: auto-matching UI exists; server-side locking is pending.
- Budget versus actual: Excel/model synchronization is documented; full authoritative integration needs validation.
- Payroll accounting: approval stages exist; journal posting hook is pending.
- Purchase-to-payment: purchase order, stock ledger and duplicate-invoice checks exist; full end-to-end lifecycle requires verification.
- Chart of accounts/day book: local cache and live server feed coexist; the authoritative storage and posting boundary need consolidation.
- Tally XML integration: import and mapping validation exist; production-grade reconciliation and exception controls require validation.

The branch workflow register also identifies important non-negotiable controls: approval is not payment, QR generation is not payment proof, no silent Tally mapping, no deletion of posted history, branch scope must be enforced server-side, and creators must not self-approve controlled transactions.

### 2.3 Architectural risks to address
1. **Multiple financial representations:** local account stores, imported Tally batches, bank rows, module-specific records and accounting journals can drift unless one canonical source-event and posting contract governs them.
2. **Client-side authority:** UI permissions and client calculations must never be the final authority for money, role access, approval stages or payment status.
3. **Workflow duplication:** separate approval screens can implement inconsistent thresholds or stage transitions unless all use one workflow service.
4. **Data ownership ambiguity:** student, employee, branch, bank account, budget head and vendor identities need canonical IDs and controlled aliases.
5. **Period and date semantics:** financial-year filters must affect period reports without changing lifetime balances, opening balances or historical ledger truth.
6. **Offline synchronization:** local-first operation requires an explicit outbox, server acknowledgement, idempotency, conflict policy and visible sync health—not silent last-write-wins.
7. **Feature-status ambiguity:** a page existing is not proof that its API, security rules, accounting posting, exports and audit trail work together.

---

## 3. Target architecture

### 3.1 Recommended logical layers

| Layer | Responsibility | Design rule |
|---|---|---|
| Experience | Web ERP, mobile student app, parent portal, desktop branch client | Role-specific interfaces over shared services |
| Identity & policy | Authentication, MFA, RBAC/ABAC, branch scope, device/session policy | Server evaluates every protected action |
| Workflow | Approval definitions, tasks, delegation, returns, escalation, SLA | One versioned workflow engine |
| Domain services | Students, fees, HR, payroll, procurement, grants, transport, academics | Domain owns its records and invariants |
| Financial control | Source events, chart of accounts, journals, periods, budgets, reconciliation | Only server posting service writes official ledger |
| Integration | Tally, bank feeds/files, payment gateway, biometric devices, SMS/email, LMS/video | Adapters, queues, signatures and replay protection |
| Data | Operational database, immutable audit log, documents/object storage, reporting read models | Transactional source of truth plus rebuildable projections |
| Observability | Logs, metrics, traces, alerts, sync status and audit review | Every important action is attributable |

### 3.2 Technology direction
- **Web:** retain Next.js/React/TypeScript during stabilization; avoid a disruptive rewrite before domain and API contracts are settled.
- **Mobile:** dedicated Flutter Android application for students/parents; branch staff mobile capabilities can follow after the student app stabilizes.
- **Database:** choose one authoritative transactional store for core financial and workflow records. If Supabase/PostgreSQL is selected, use relational constraints, transactions, row-level security and audited server functions. If Firestore is retained, formalize transaction boundaries, indexes, server-only writes and collection contracts. Do not split authority between both.
- **Firebase Auth / identity:** retain only if it is the chosen identity provider; enforce server token verification, MFA claims and session revocation consistently.
- **Files:** object storage for receipts, invoices, student documents and evidence, with metadata in the database, signed short-lived access and retention policies.
- **Queues:** durable jobs/outbox for payment callbacks, biometric batches, Tally imports, notifications, report generation and reconciliation.
- **Deployment:** separate development, staging and production; infrastructure-as-code; secret manager; signed releases; database migrations and rollback plans.
- **Desktop/offline:** Electron shell may support branch-local workflows and device/LAN integrations. Local cache is a replica, never an alternative official ledger.

### 3.3 Core data ownership
Canonical master entities should include:
- Institution, branch, campus, academic year and financial year.
- User, role, permission, designation, employee, student, guardian and sibling group.
- Bank account, cash counter, chart-of-account ledger, fund, grant, budget head and cost centre.
- Vendor, item/SKU, store, purchase request, purchase order, goods receipt and invoice.
- Fee plan/version, fee demand, concession, fine, receipt, payment intent and bank settlement.
- Payroll period, salary structure/version, attendance input, leave, payroll run and disbursement.
- Source event, journal, journal line, accounting period, reconciliation case and audit event.

Every operational record should carry immutable ID, branch/institution scope, created/updated timestamps, actor IDs, status/version and source reference where relevant. Use explicit effective dates for master-data changes.

---

## 4. Functional ERP blueprint

### A. Institutional command centre
- Central dashboard for 49-branch-scale operations (configurable, not hard-coded).
- Branch health, cash/bank position, fee collection, arrears, expenditure, budget utilization, grants, payroll liabilities, admissions, attendance and academic indicators.
- Drill-down from institution → region/cluster → branch → department → transaction.
- Alerts for overdue approvals, unreconciled bank rows, unusual refunds, duplicate invoices, budget overruns, attendance gaps and unsynced devices.
- Role-personalized work queue: tasks due, returned items, approvals awaiting action and exceptions requiring investigation.

### B. Finance and accounting core
- Configurable chart of accounts with account groups, natural balance, fund, branch, cost centre and tax/statutory attributes.
- General ledger, journal vouchers, cash book, bank book, day book, trial balance, balance sheet, income/expenditure, receipts/payments and cash-flow reports.
- Server-side posting only; debit equals credit; source-event linkage; idempotency; immutable posted journals.
- Draft → validated → approved (where policy requires) → posted lifecycle.
- Reversal/adjustment vouchers with reason, original-voucher link and approval.
- Financial-year opening/closing, carry-forward, period locks, year-end schedules and audit exports.
- Period filters must be explicit and consistent; opening balance, period movement and closing balance must be shown separately.

### C. Fee and revenue management
- Versioned fee structures by class, section, academic year, student category and effective date.
- Fee heads, monthly/term schedules, transport, optional services, concessions, scholarships, fines and approved overrides.
- Demand generation, counter collection, online payment, partial payment, refunds, cancellations and receipt reprints.
- Parent payment links and dynamic QR; payment remains pending until trusted gateway/bank confirmation.
- One verified payment creates one receipt and one source event; retries never duplicate receipts or journals.
- Defaulter notices, sibling balances, class-wise collection, fee ageing and concession audit.
- Parent portal shows only the linked student's authorized data.

### D. Student information and admissions
- Enquiry, prospect, application, document verification, admission approval, admission number, class/section allocation and onboarding.
- Student 360 profile: identity, guardian contacts, address, medical/emergency information (restricted), documents, academic history, attendance, fees, transport, library and disciplinary records.
- Promotion, section transfer, withdrawal, TC, readmission and alumni status with effective dates.
- Duplicate detection using admission number and controlled identity matching; never merge records automatically without review.
- Bulk import with preview, validation, error report and rollback-safe batch.

### E. Academics and learning
- Academic calendar, curriculum map, subject/teacher assignment, timetable, lesson plans and academic planner.
- Homework, worksheets, learning resources, recorded lessons and controlled AI-generated learning material.
- Examination setup, marks entry, moderation, grading, report cards, result publication and correction history.
- Student progress, remedial plans, learning outcomes and teacher intervention logs.
- Library, reading circulation, digital resources and fine integration.
- AI assistant must be grounded in approved institutional content, age-appropriate, privacy-aware and supervised; it must not invent official policy or marks.

### F. Attendance, HR and payroll
- Staff directory, service dossier, designation, qualifications, contracts, salary structure and statutory profile.
- Biometric integration using supported device protocols (ADMS/LAN/local connector where supported); device identity, raw punch retention, duplicate suppression and sync-health monitoring.
- Attendance correction requests with evidence and approval; never overwrite raw punches.
- Leave, holidays, duty rosters, substitutions, late marks and loss-of-pay calculations.
- Versioned salary structures, monthly payroll snapshot, allowances, deductions, EPF/ESI/TDS where applicable, arrears and payslips.
- Payroll approval, bank file, verified disbursement and accounting posting as distinct stages.
- Reconcile approved payroll to actual bank debit before marking paid.

### G. Procurement, inventory and assets
- Indent/requisition → budget check → quotation/tender → comparative statement → approval → purchase order → goods receipt → quality check → invoice verification → payment.
- Three-way match: PO, goods receipt and supplier invoice; tolerance and exception rules.
- Inventory by branch/store/location, stock movement, issue/return, minimum levels, batch/serial/expiry where relevant.
- Fixed asset register, tagging, custody, depreciation policy and disposal approval.
- Duplicate invoice detection by vendor, invoice number, date, amount and document fingerprint.
- Purchase approval thresholds must be policy-configured and server-enforced.

### H. Grants, budgets and advances
- Grant master, sanction, receipt, release, branch allocation, utilization, balance and utilization certificate.
- Budget proposal, head-wise allocation, revisions, commitments, actual expenditure and variance.
- Advance request, approval, disbursement, utilization evidence, settlement, recovery and overdue tracking.
- Keep sanctioned, received, allocated, committed, spent and unspent figures distinct.
- Never treat approval as cash movement; never treat an advance disbursement as an expense without the correct settlement treatment.
- Financial-year views must preserve lifetime balances and show period movements separately.

### I. Banking, payments and Tally
- Bank account registry with ownership, branch, purpose, account type and fee-collection eligibility.
- Statement upload/API import, normalization, duplicate detection and transaction matching.
- Match by amount/date/reference/account; confidence scoring; human review for ambiguous matches.
- Unmatched items become exceptions; no silent suspense/default mapping.
- Tally import with batch ID, source file hash, voucher identity, ledger mapping version and row-level validation.
- Imported Tally transactions must be matched to existing ERP events or held as unmatched; never blindly repost.
- BRS closure requires reviewer approval, locked statement period and traceable adjustments.
- Payment gateway adapters must validate signature, amount, currency, merchant account, order/reference and replay/idempotency.

### J. Communication, grievance and document management
- Unified announcements, notices, SMS/email/push, messaging, dispatch/dak, circulars and acknowledgement tracking.
- Templates with approval, audience segmentation and delivery status.
- Parent/student/staff grievance submission, assignment, SLA, escalation and closure feedback.
- Document repository with versioning, access classification, retention, expiry reminders and download audit.
- No sensitive document exposed through public links or predictable IDs.

### K. Transport, fleet and campus services
- Vehicle, driver, permit, insurance, fitness, maintenance, fuel and trip logs.
- Route/stop assignment, student transport allocation, bus pass and fee integration.
- Maintenance schedules, incident reports and vendor bills linked to procurement and accounting.
- Campus safety, visitor/reception logs, gate passes and emergency contact procedures.

### L. Reports and audit centre
- Central Report Centre with consistent filters: financial year, custom date range, branch, fund, department, class, account and status.
- Standardized report layouts, print/PDF/Excel exports, saved filters and role-aware data scopes.
- Financial reports reconcile to posted journals; operational reports reconcile to source records.
- Every KPI should expose formula, source, last refresh, period and drill-down.
- Audit workbench for exceptions, approvals, changes, login/device events, data exports and privileged actions.

---

## 5. Roles, permissions and workflow governance

Use a centrally managed role catalogue with capability-based permissions. Display names may be changed by the institution, but stable role IDs and server policies must not change with labels.

Suggested role families:
- Developer / Platform Administrator: infrastructure, deployments and technical configuration; no automatic financial approval.
- Secretary Education: institutional policy, designated high-value sanctions and executive oversight.
- Assistant Director: assigned regional/institutional review and monitoring.
- Auditor: read, inspect, reconcile, return and approve only explicitly delegated stages; no silent source-data edits.
- Head Office: consolidated read and assigned operational tasks.
- Principal: branch oversight and branch-level approval.
- Branch Manager / Branch Operator: branch operations, preparation and submission.
- Staff: assigned task creation and evidence submission.
- Student / Parent: own linked profile, learning, attendance, notices and permitted fee functions.

### Workflow contract
Every workflow definition must specify:
- Initiator, eligible approvers, branch scope and segregation-of-duties rule.
- Amount/value thresholds, required evidence and validation rules.
- Ordered stages, parallel reviewers if needed, return/reject/cancel rules.
- Delegation, absence handling, SLA, escalation and notification.
- Server-side transition guard and immutable event history.

The current documented bill threshold (₹5,000) must be confirmed by policy owners before being made a universal rule. Do not apply it automatically to salary, advances, grants or other transaction classes.

---

## 6. Security, privacy and audit requirements

- Enforce least privilege and branch isolation in APIs, database policies and storage—not only navigation.
- Separate platform administration from operational finance authority.
- MFA for sensitive roles/actions; step-up authentication for approvals, bank changes, exports and period unlocks.
- Device/session controls, secure refresh-token handling, revocation, rate limits and anomaly alerts.
- Validate all amounts, branch IDs, workflow stages and record ownership on the server.
- Encrypt traffic and sensitive stored data; manage secrets outside source control.
- Immutable append-only audit events: actor, action, target, before/after hash or permitted diff, timestamp, source IP/device, reason and correlation ID.
- Redact personal data in logs; restrict student health/identity data to authorized purposes.
- Secure file uploads with type/size scanning, malware checks, private storage and expiring access.
- Threat-model and test IDOR, privilege escalation, cross-branch reads/writes, replay attacks, duplicate webhooks, export leakage and MFA bypass.

---

## 7. Offline-first and integration design

### Branch offline operation
1. Cache only the minimum data required for the user's assigned branch and role.
2. Store offline mutations in an encrypted local outbox with unique operation IDs.
3. On reconnect, submit operations to server APIs; server validates authorization, current record version and business invariants.
4. Use idempotency keys and explicit conflict outcomes: accepted, already processed, needs review or rejected.
5. Show pending/synced/failed counts and last successful sync time.
6. Never permit offline final posting of official journals, final approvals, bank-account changes or payment verification.
7. Retain device biometric punches locally until acknowledged; do not discard raw records on sync failure.

### Integration adapter standard
Every integration must define authentication, schema version, retry/backoff, idempotency, signature validation, dead-letter handling, reconciliation, monitoring and manual replay controls.

---

## 8. Reporting and financial truth model

Every financial dashboard should use a common period model:
- Opening balance as of period start.
- Period debits and credits / receipts and payments.
- Closing balance as of period end.
- Lifetime sanctioned/received totals where relevant, clearly labelled separately.
- Reconciliation status and count/value of unresolved exceptions.

Required reconciliation equations include:
- Trial balance: total debits = total credits.
- Bank: opening statement balance + credits − debits = closing statement balance, with identified reconciling items.
- Fees: assessed demand − approved concessions + effective fines − verified receipts = outstanding.
- Grant: opening unspent + period receipts/releases − period eligible utilization = closing unspent (subject to grant-specific accounting policy).
- Payroll: approved net payable − verified disbursements = unpaid payroll liability.
- Inventory: opening quantity + receipts − issues/returns/adjustments = closing quantity.

All exports must include generated timestamp, selected filters, branch scope, report version and source references. Reconciliation failures should be visible exceptions, not silently rounded away.

---

## 9. Delivery roadmap and release gates

### Phase 0 — Baseline audit and stabilization
- Inventory routes, components, APIs, Firestore collections, local storage, background jobs and external integrations.
- Build a module-to-data-owner map and identify duplicate/overlapping collections.
- Run typecheck, unit/integration tests, security rules tests, dependency audit and production build.
- Classify every feature as verified end-to-end, partially implemented, UI-only, legacy or retired.
**Exit gate:** signed baseline register; critical security and financial defects prioritized; staging environment reproducible.

### Phase 1 — Data and accounting foundation
- Finalize canonical IDs, branch scope, chart of accounts, source-event schema and journal posting API.
- Complete server-side period locks, reversals, idempotency and audit trail.
- Migrate local account-store authority to the chosen database without losing history.
**Exit gate:** all financial sources trace to one posted ledger; no duplicate postings in replay tests.

### Phase 2 — Revenue, bank and Tally reconciliation
- Complete fee-to-ledger posting, payment verification and refund lifecycle.
- Complete bank import, matching, BRS approval/lock and Tally mapping exceptions.
**Exit gate:** daily fee/bank/Tally reconciliation can be independently reproduced.

### Phase 3 — Expenditure, procurement, grants and payroll
- Complete purchase-to-pay, stock movements, advance settlement and grant utilization.
- Complete attendance-to-payroll-to-bank-to-ledger chain.
**Exit gate:** approved, paid, posted and reconciled statuses remain distinct and testable.

### Phase 4 — Student and academic experience
- Consolidate student 360, admission lifecycle, attendance, examinations, timetable, learning and parent/student access.
- Launch dedicated Flutter student/parent app after API and privacy contracts stabilize.
**Exit gate:** student identity, fee balance, attendance and published results match their source systems.

### Phase 5 — Central command, reporting and automation
- Deploy role-based command centres, report centre, alerts, exception queues and audit workbench.
- Add AI assistance only on approved data with source citations, permission filtering and human approval.
**Exit gate:** every key KPI has a documented definition, source and drill-down.

### Phase 6 — Controlled rollout
- Pilot with 1–2 branches; then a small cluster; then staged rollout to all branches.
- Parallel-run critical finance reports against the existing approved process.
- Train role-based cohorts; maintain rollback and incident support.
**Exit gate:** branch sign-off, finance reconciliation sign-off, security sign-off and operational support readiness.

---

## 10. Testing and acceptance matrix

| Area | Mandatory acceptance tests |
|---|---|
| Accounting | Balanced journals, closed-period rejection, reversal trace, replay idempotency, branch scope |
| Fees/payments | Partial payment, overpayment prevention, duplicate webhook, wrong amount/account, refund and receipt uniqueness |
| Bank/Tally | Duplicate statement row, ambiguous mapping, already-posted voucher, unmatched credit, BRS lock |
| Payroll | Attendance correction approval, frozen payroll inputs, failed transfer, partial disbursement, duplicate bank file |
| Procurement | Threshold tampering, self-approval, PO/GRN/invoice mismatch, duplicate invoice, stock rollback |
| Grants/advances | Period versus lifetime balances, excess utilization, un-settled advance, evidence requirement |
| Identity/security | Cross-branch IDOR, role escalation, disabled user, MFA bypass, export leakage |
| Offline | Retry after timeout, duplicate outbox operation, stale record conflict, device clock drift |
| Reports | Filter parity, totals tied to ledger, PDF/Excel parity, source drill-down, opening/closing balance |
| Performance | Peak concurrent fee collection, large imports, report generation, slow network and mobile constraints |

### Operational service objectives to approve
- Define availability, recovery time (RTO), recovery point (RPO), backup retention and restore-test frequency before production scale-up.
- Establish performance targets for login, fee lookup, receipt issue, dashboard load, bank import and report export.
- Monitor queue lag, webhook failures, biometric sync delay, database latency, storage growth and branch sync health.

---

## 11. Governance decisions required before implementation

1. Confirm authoritative database direction: Firestore, PostgreSQL/Supabase, or a documented hybrid with strict ownership boundaries.
2. Confirm institutional role names, stable role IDs, approval matrix and delegated authorities.
3. Confirm bill, purchase, advance, payroll and grant approval thresholds separately.
4. Confirm chart of accounts, fund accounting and grant-specific accounting policies with the finance/audit team.
5. Confirm bank and payment gateway integration contracts and whether bank statement feeds are API, file or email based.
6. Confirm data residency, retention, backup, disaster recovery and privacy requirements.
7. Confirm branch rollout sequence, pilot owners, training and support model.
8. Confirm whether this blueprint is a modernization of the existing SGPC Ledger repository or a separate clean-slate ERP product. The recommended default is modernization with staged replacement of weak subsystems, not a big-bang rewrite.

---

## 12. Immediate next actions

1. Generate a machine-readable inventory of all routes, collections, APIs, role checks and financial source events.
2. Reconcile README claims against automated tests and real staging workflows; update feature status with evidence.
3. Produce a single architecture decision record for database ownership and source-event posting.
4. Create a prioritized defect register for the partial areas already called out by README.
5. Build a staging demonstration using synthetic data for one complete branch lifecycle: admission → fee demand → payment → bank match → journal → report.
6. Review this draft with finance, audit, academic and branch representatives before approving implementation scope.

**Approval note:** This document is a proposed target-state design. It does not authorize production policy changes, institutional representation, financial threshold changes or claims of official SGPC approval.
