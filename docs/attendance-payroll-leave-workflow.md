# Attendance → Salary Desk → Leave Management workflow

## Target operating sequence

1. **Biometric intake** — ADMS, FK Server, SQL, LAN and file-import paths write normalized, deduplicated punch records to the branch biometric store. Every record must resolve to a canonical employee ID before it is eligible for payroll.
2. **Attendance Matrix + Interactive Sheet** — both views read the same branch-scoped biometric records. A successful pull refreshes the month view without requiring a separate manual re-import. Unmatched IDs remain in the exception queue; they must not be guessed into an employee record.
3. **Attendance rules and shifts** — apply the configured shift assignment, grace window, half-day cut-off, minimum work-hours, weekly-off and institutional-holiday rules before payroll calculation. Preserve source punch times and rule outcomes for audit.
4. **Review and exceptions** — HR/branch reviewers correct exceptions in the matrix (with actor, timestamp and reason), review leave overlays and validate totals. Approved CL/ML/OD requests take precedence over an absent punch; rejected/pending requests do not become approved leave automatically.
5. **Push to Salary Desk** — the sheet sends calculated attendance and salary components as draft payroll inputs. It does not approve, submit or post salary. Existing approved or locked salary periods are protected from a later attendance push.
6. **Salary approval** — Salary Desk remains the authority for submission and final approval. Approval is the event that confirms the payroll period's leave deductions and balance impact.
7. **Leave Management history** — show approved leave applications alongside payroll-confirmed monthly CL/ML/LWP totals, with the salary period and approval reference. Reconcile rather than double-count: application-level history remains the source for dates/reasons, and payroll totals are the monthly confirmation.

## Current implementation in this change

- Interactive Attendance Sheet now reads the canonical biometricData.data store as well as any records passed by its parent, keyed by employee and date. This allows the sheet to reflect records saved by biometric pull workflows.
- The sheet's hand-off action is labelled **Push to Salary Desk** and writes calculated salary inputs as drafts.
- The hand-off skips salary documents that are already approved or locked, while still allowing attendance records to be refreshed. A toast reports how many records were protected.
- The existing salary approval handler already updates employee CL/ML used and remaining balances when a salary is approved. Leave Management already reads approved leave requests and those employee balances.

## Remaining integration work / acceptance criteria

- Verify every biometric intake method calls the same saveBiometricData path and triggers a visible matrix refresh; verify deduplication by device event ID and employee/date.
- Verify the matrix and sheet use one shared shift/rule calculation service, including overnight shifts, grace periods, holidays and weekly offs. Do not duplicate formulas in UI components.
- Add an immutable, idempotent payroll-to-leave reconciliation history (salary ID, branch, employee, month/year, CL, ML, LWP, approver and approval timestamp). Re-approval or retry must apply only the delta, never increment balances twice.
- Display that reconciliation history in Leave Management beside the approved application history, with drill-through to the approved Salary Desk record.
- Validate branch permissions, closed-period adjustments, Firestore rules, duplicate pulls, manual overrides and concurrent approval/pull scenarios.
- Run typecheck, lint, attendance import tests, payroll approval tests and branch-scoped Firestore end-to-end tests before production rollout.

## Safety invariants

- Biometric punches never directly approve salary or leave.
- Unmatched biometric IDs never create or guess employee identities.
- Pending/rejected leave requests never reduce paid leave balance.
- Approved/locked salary periods are immutable through the attendance push; corrections require a controlled adjustment.
- Payroll leave reconciliation is idempotent and auditable.
