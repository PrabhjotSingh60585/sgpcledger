# SGPC Ledger 5.2 Integration & Stability Audit

**Status:** In progress  
**Checkout:** `codex/desktop-4.0.4-transformation`  
**Scope:** Integration, approvals, Tally, biometric, navigation, reliability

This is a working defect register. A passing source-level test does not confirm a live service or physical device; those checks are called out separately.

## Defect register

| ID | Priority | Area | Root cause | Correction | Verification | Regression risk | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 5.2-001 | P2 | Branch and Principal navigation | The dashboard exposed the approvals tab to branch and principal users, but the reorganized sidebar only included the oversight group for central roles. The link was therefore unreachable from those portals. | Added a focused Branch Approvals group for Branch and Principal roles, preserving central-only links in the central oversight group. | `admin-approvals-visibility.test.js`; 79 focused tests pass; TypeScript passes. | Low; navigation-only and role-gated using existing resolved portal flags. | Resolved |
| 5.2-002 | P2 | Budget finance snapshot regression | The test expected source-year salary, receipt, bill, account, and voucher totals while its fixtures omitted source-year dates and the local ledger/day-book data read by the implementation. | Added optional explicit account and day-book snapshots and supplied source-year dates in the test fixture. Production callers still use the existing stored account/day-book sources. | `budget-workflow-reorganisation.test.js`: finance snapshot test passes. | Medium/high because it affects financial planning calculations; no calculation formula was changed. | Resolved |
| 5.2-003 | P2 | Budget proforma structural regression | The test expected “Budget Head & Subhead,” while the current proforma labels the schedule “Budget Heads & Allocations.” | Updated the structural check to accept the implemented Schedule A label. | `budget-workflow-reorganisation.test.js`: proforma test passes. | Low; assertion-only correction. | Resolved |
| 5.2-004 | P1 | Approved-budget immutability safeguard | The test loaded the live Firebase client in Node and seeded a demo institution that the local store intentionally filters out; this caused network permission errors and a stalled test. | Mocked Firestore as unavailable in the offline unit test and assigned a non-demo institution ID. The revision path now verifies a separate draft is created while the approved record stays unchanged. | `budget-workflow-reorganisation.test.js`: safeguard test passes without a live database. | High because approved budget records must not be overwritten; retain server-side production controls. | Resolved |

## Verification completed

- Focused Tally, biometric, approval, and workflow suites: **79 passed, 0 failed**.
- Budget workflow suite: **8 passed, 0 failed**.
- `npm run typecheck`: passed.
- The initial full configured `npm test` run stalled on Firestore calls in the budget test; the test is now isolated, and the full suite is being rerun.
- No live Tally instance, RealTime FK Server, or physical biometric device was available. Hardware connectivity and actual sync remain unverified.

## Audit coverage still required

- Complete route, screen, function, shortcut, popup, and permission inventory across the application.
- Tally live company/year binding, masters/vouchers, duplicate imports, push acceptance, and accounting reconciliation.
- Physical-device biometric login, discovery, incremental/history sync, duplicate punches, shift rules, and payroll handoff.
- Printer/scanner, banking/POS, GPS/transport, and barcode/QR hardware verification.
- Approval lifecycle from institution submission through Principal, Auditor, Secretary Education, rejection/resubmission, and accounting recognition.
- Firebase Emulator permission checks, desktop IPC, installer/upgrade, offline recovery, and rollback.

The 6.0 Infrastructure Management proposal is sequenced after 5.2 and remains outside this audit implementation until the 5.2 release gates are addressed.
