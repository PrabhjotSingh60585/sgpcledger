# SGPC Ledger — Professional ERP Expansion Register

**Baseline:** `main` at `ed08e31f1caa4ee815ff198ddee423dee3987603`  
**Purpose:** Deliver the remaining capabilities of a professional multi-branch school and institutional ERP without duplicating existing modules or introducing disconnected/demo-only screens.

## Delivery principles

1. Extend existing routes, components, data models and workflows before creating new modules.
2. A feature is not complete because a tab or form exists. It must have authenticated server-side operations, branch isolation, validation, audit history, permissions, tests, responsive UI and useful reports.
3. Preserve Tally as the authoritative source for imported accounting/bank facts. Never silently overwrite verified accounting history.
4. Financial events must use the central double-entry posting engine, idempotency and locked-period controls.
5. Sensitive student welfare and personnel records require least-privilege access and access auditing.
6. No demo records, fake KPIs, simulated integrations or success messages without verified completion.
7. Release in small, testable increments. Do not deploy a broad set of unverified changes in one commit.

## Existing application footprint verified on the baseline

The dashboard already contains routes for academic planning, accounts, grants, attendance, banking, bills, budgets, bus passes, certificates, class management, digital diary, dispatch, donations, e-learning, examinations, expenses, fee management, feedback, fleet, inventory, library, messaging, reception, reports, salary, staff documents, student management, timetable, UDISE preparation, user management and workflows.

The central slide registry already defines core slides for Accounts, Fee Management, Salary, Leave, Advances, Inventory, Procurement, Fleet, Reception, Library, Communication, Academic Services, Examination Centre and Report Centre.

The repository feature register identifies these areas as partial:
- Bank reconciliation: server-side reconciliation locking/control.
- Budget vs Actual: complete allocation, commitment and actual integration.
- Payroll accounting: approved payroll-to-journal integration.
- Purchase-to-payment: complete procurement lifecycle.
- Accounts/day book: consistent live server data and ledger integrity.
- Tally integration: robust mapping, validation and reconciliation.

These are not to be rebuilt as new modules. Their current implementations must be completed and verified.

## Workstream register

Status meanings: **Existing** = route/component is present; **Partial** = repository register or implementation indicates unfinished integration; **Audit required** = capability must be checked in code and runtime before assigning a final status; **New capability** = no dedicated capability was identified in the initial route/API inventory.

| Workstream | Initial status | Required professional outcome |
|---|---|---|
| Core finance, accounting and Tally | Partial | Complete posting, period locks, bank reconciliation, import validation, audit and financial statements |
| Budget and grant management | Partial / Existing | Approved allocations, commitments, encumbrances, actuals, variance and controlled revisions |
| Procurement and stores | Partial / Existing | Requisition → quotation → comparative statement → PO → GRN → invoice → payment |
| Payroll and HR | Partial / Existing | Employee master, service history, leave, attendance, payroll approval, journal posting, arrears and exit settlement |
| Admissions CRM | Existing reception enquiry entry; full lifecycle audit required | Enquiry → application → document verification → merit/waitlist → admission → fee/class/ID activation |
| Student lifecycle | Existing; audit required | Promotion, withdrawal, TC, migration, alumni and longitudinal record |
| Academic planning and LMS | Existing | Curriculum, lesson plans, homework, submissions, learning outcomes, remedial plans and completion analytics |
| Examination and results | Existing | Exam lifecycle, moderation, publication snapshots, report cards, promotion and audit |
| Student welfare and safeguarding | New capability | Confidential health, counselling, incident, safeguarding and intervention case workflows |
| Campus facilities and maintenance | New capability | Asset/location register, work orders, preventive maintenance, inspections and utility records |
| Fixed assets | Existing inventory capability; audit required | Tagging, custody, transfer, depreciation, verification, insurance, warranty and disposal |
| Library | Existing | Catalogue, accession, circulation, overdue, fine, digital resources and stock audit |
| Transport | Existing fleet capability | Routes/stops, student allocation, vehicle compliance, driver records, trips, fuel and parent alerts |
| Institutional compliance | Partial / audit required | Compliance calendar, evidence repository, responsibility, expiry alerts and branch status |
| Documents and records | Audit required | Versioning, approvals, retention, controlled access, signatures and expiry |
| Communications | Existing | Unified parent/staff messaging, surveys, grievances, dispatch and delivery status |
| Executive intelligence | Existing reports; audit required | Branch comparisons, drill-down KPIs, exception alerts, forecast and data-quality indicators |
| Identity, RBAC and audit | Existing; continuous hardening | Module/tab/action/field/record-level authorization and immutable audit trail |
| Backup and disaster recovery | Audit required | Automated backups, retention, point-in-time recovery and restore drills |
| Integration hub | Existing integrations; audit required | Tally, banks, payment gateway, biometric, UDISE and messaging with health monitoring |
| Mobile portals | Existing student/parent/staff experiences; audit required | Role-specific, secure, responsive workflows and notifications |

## Phased implementation sequence

### Phase 0 — Repository and runtime verification
- Map each sidebar slide to its route, tabs, components, APIs, Firestore collections and permission identifiers.
- Verify server-side authorization and branch isolation for every write/read API.
- Run existing test suites and identify missing tests, dead routes, UI-only controls, placeholder data and broken navigation.
- Produce a feature-by-feature status matrix: Working, Partial, UI Only, Missing, Security Risk.
- Verify build/deployment checks before and after each release.

**Exit criteria:** every current module has an owner route, data source, authorization boundary, workflow state, tests and evidence.

### Phase 1 — Financial and operational integrity
- Complete bank reconciliation locking and exception handling.
- Complete budget allocation → commitment → purchase/expense → actual → variance.
- Complete procurement and inventory lifecycle, including GRN and invoice duplicate detection.
- Complete approved payroll posting into accounting.
- Strengthen Tally mapping, import batches, reconciliation and idempotency.
- Add end-to-end tests for branch isolation, approval thresholds, period locks and duplicate events.

**Exit criteria:** no approved financial event can bypass authorization, duplicate posting, budget controls or audit history.

### Phase 2 — Student lifecycle and academic delivery
- Complete admissions CRM and convert approved applications into student records without re-keying.
- Connect class allocation, fee structures, transport, ID cards, parent access and document records.
- Complete academic planner, homework, assessment, remedial support and learning-outcome tracking.
- Connect examination results to student history and promotion.
- Add alumni, withdrawal and transfer workflows.

**Exit criteria:** one authoritative student identity follows the student from enquiry to alumni.

### Phase 3 — HR, welfare and campus operations
- Complete employee lifecycle and performance/appraisal.
- Add confidential student welfare and safeguarding case management.
- Add campus maintenance and preventive inspections.
- Complete fixed-asset custody, depreciation, verification and disposal.
- Complete transport compliance and library stock/circulation controls.

**Exit criteria:** operational requests have accountable owners, controlled statuses, evidence and closure history.

### Phase 4 — Governance, intelligence and resilience
- Build compliance calendar and evidence register.
- Add institutional command centre with branch-level drill-down and exception-based alerts.
- Complete document retention and version control.
- Implement backup/restore verification and disaster recovery runbooks.
- Add integration health monitoring and operational observability.

**Exit criteria:** central leadership can assess branch health from traceable source data and recover critical records.

### Phase 5 — Mobile, usability and adoption
- Audit student, parent and staff mobile journeys.
- Improve accessibility, low-bandwidth performance, localization and responsive layouts.
- Add guided onboarding, in-app help and role-specific training.
- Perform branch pilot, UAT, security review and staged rollout.

**Exit criteria:** role-based UAT sign-off and documented rollout/rollback plan.

## Implementation progress

### 2026-11-02 — Institutional operations and admission data integrity

- Added the Institutional Operations hub for confidential student welfare, campus maintenance work orders and compliance evidence registers. Implementation commit: `376041e4c5610c918a23e72471938c705fe231d6`.
- Corrected Reception enquiry-to-student conversion so it no longer invents gender, date of birth, residential address, city, PIN code or an email address.
- Admission conversion now requires a real class master match and the required student identity/profile fields. It uses an enquiry-derived stable admission number and checks the existing student roster before retrying a conversion, reducing duplicate admissions if the enquiry update fails.
- Extended the admission enquiry model and form to capture mother name, gender, date of birth, address, city, state, PIN code and section.
- Added admission lifecycle safety regression tests to the main test script. These tests are committed but have not yet been confirmed as passing in CI.
- Latest implementation commit at this checkpoint: `f0f88bcc6ac359e05a0234c5da8a49dbdb4ccffc`.
- Deployment status at this checkpoint: Vercel and Railway checks were both pending. No production deployment is claimed.

### Still open after this checkpoint

The finance and operational workstreams remain incomplete: server-enforced BRS locking, complete Tally import mapping/validation, payroll journal posting, end-to-end procurement/payables, approved budget revision/commitment/actual reconciliation, student enquiry editing/document verification, and the remaining academic/HR/campus/governance/mobile workstreams. Each must be implemented against its existing source records and authorization model; no placeholder ledger accounts or simulated data may be introduced.

## Definition of Done for every feature

- Correct role, branch and record scope enforced on the server.
- Validated input and safe error handling.
- No client-trusted financial or approval decision.
- Audit record captures actor, timestamp, action, record reference and reason where required.
- Workflow transitions and rejection/return paths are complete.
- Data is linked to authoritative master records; no duplicate identities.
- Print/export reports reconcile to underlying records.
- Loading, empty, error, permission-denied and mobile states are implemented.
- Unit/integration/regression tests cover critical rules.
- No demo data or hard-coded production metrics.
- Build and deployment checks pass; deployment is not called successful until provider status confirms it.

## Immediate next implementation batch

1. Complete the Phase 0 route/API/Firestore/permission audit.
2. Start Phase 1 with the finance workflow gaps already marked Partial in the repository feature register.
3. Deliver the admissions lifecycle as the first new end-to-end module only after confirming there is no existing admission application workflow hidden inside Reception or Student Management.
4. Add student welfare and campus maintenance as dedicated modules after the common permission, audit and document patterns are confirmed.

This register is a delivery contract and must be updated with commit links, test evidence and deployment status as work is completed.
