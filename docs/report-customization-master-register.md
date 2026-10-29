# SGPC Ledger — Master Report Register and Customization Plan

## Purpose
This register defines the minimum evidence required before a report is marked as complete. A report being listed in the Report Designer registry is not proof that the page uses live data or applies the saved PDF/Excel template.

## Report inventory

The registry contains 10 report modules and 67 core report definitions (registry baseline); Fee Hub has an additional 17 report entries on the current feature branch. Counts are source inventory estimates and should be refreshed from the checked-out branch with `npm run audit:reports`.

| Module | Core report count | Report families |
|---|---:|---|
| Accounting | 11 | General Ledger, Cash Book, Day Book, Trial Balance, Balance Sheet, Income & Expenditure, Receipts, Payments, Journals, Bank Reconciliation, Individual Account |
| Fee Management | 10 | Collection, Outstanding/Defaulters, Student Ledger, Receipt Summary, Concessions, Late Fees, Refunds/Adjustments, Fee Head, Class-wise Collection, Monthly Trends |
| Budget Management | 5 | Allocation, Utilization, Variance, Approved Budgets, Executive Summary |
| Salary & Payroll | 7 | Salary Register, Payslips, Department Payroll, Sanction Audit, Deductions, Advances/Loans, Arrears/Increments |
| Purchase & Expenses | 6 | Purchase Orders, Vendor Bills, Expense Register, Vendor Ledger/Aging, Procurement Approvals, Vendor Disbursements |
| Banking | 6 | Statement Import Audit, Reconciliation Pack, Deposits, Withdrawals, Contra Transfers, Bank Book |
| Students & Admissions | 6 | Student Register, Class/Section Lists, Admissions, Profiles, Fee Balances, Enrollment Analytics |
| Staff & HR | 5 | Staff Master, Attendance/Biometric, Leave Ledger, Staff Directory, Employee Financial Statements |
| Academic Management | 6 | Student Attendance, Exam Schedule, Marksheets, Progress Reports, Timetable, Academic Performance |
| Administration & Audit | 5 | Approval History, Security Logs, Branch Performance, User Activity/Login, Compliance Pack |

### Additional Fee Hub reports (17)
1. Overall Fee Report
2. General Fee Report
3. Class-Wise Fee Summary & Recovery Matrix
4. Student Fee Register & Collection Log
5. Paid / Unpaid & Monthly Fee Matrix
6. Head-Wise Collection & Split Matrix
7. Discount & Fee Concession Register
8. Cheque Clearance & Reversal Register
9. Transport Fee & Vehicle Route Audit
10. Current Outstanding Dues Register
11. Receipt Report
12. Fee Activity Audit Trail
13. Individual Student Fee Ledger
14. Late Fee & Penalties Register
15. Fee Refunds & Adjustments Report
16. Monthly Fee Collection Trends
17. Fee Concessions & Scholarships Report

## Main dashboard report routes to reconcile
These entries are a starting route inventory; some links are operational screens rather than dedicated report pages.

| Report/screen | Route |
|---|---|
| Monthly Attendance Bill | `/dashboard/reports/attendance-sheet` |
| Biometric Punch & Machine Sync | `/dashboard/attendance` |
| Internal Audit Hub | `/dashboard/reports/internal-audit-hub` |
| Pending Salaries & Arrears Schedule | `/dashboard/reports/pending-salaries` |
| Salary Audit & Matching | `/dashboard/reports/salary-audit` |
| Consolidated Salary Bill | `/dashboard/reports/salary-bill` |
| Staff Dossier & Service Book | `/dashboard/staff-documents` |
| Staff Increment Audit | `/dashboard/reports/increments` |
| Leave Audit Journal | `/dashboard/reports/leave-data` |
| Bank Submission Sheet | `/dashboard/reports/approved-salary` |
| Employee A/C Directory | `/dashboard/reports/employee-accounts` |
| Institutional Staff List | `/dashboard/reports/employee-list` |
| Advance & Expense Summary | `/dashboard/reports/monthly-summary` |
| Accounts & Financial Statements | `/dashboard/accounts/reports` |
| General Cash & Day Book Ledger | `/dashboard/accounts` |
| Beneficiary Ledger | `/dashboard/reports/ledger` |
| Outstanding Advances | `/dashboard/reports/outstanding-advances` |
| Budget Line Summary | `/dashboard/reports/advance-summary` |
| Opening Balance Log | `/dashboard/reports/opening-balances` |
| Pending Liabilities | `/dashboard/reports/pending-payments` |
| Surveys & Branch Compliance | `/dashboard/surveys` |
| Communication & Outward Dispatch Register | `/dashboard/dispatch` |
| User Clearances & 2FA Security | `/dashboard/user-management` |
| Fee Reports Suite & QR Audit Hub | `/dashboard/reports/class-fee-summary` |
| Grant Portfolio Matrix | `/dashboard/reports/budget-summary` |
| Store & Stock Inventory Ledger | `/dashboard/store` |
| Evidence Archive | `/dashboard/reports/bills` |
| GST, TDS & Tax Compliance Register | `/dashboard/reports/tax-compliance` |
| AI Variance & Forecast | `/dashboard/reports/variance-forecast` |

## Required status definitions
- **Live + customized**: data comes from the module's real authorized data source, and both PDF and Excel exports apply the saved template's visibility, order, labels, formatting, zero-balance option, school branding, and report period where relevant.
- **Live, customization missing**: data is live, but one or both exports bypass the saved Report Designer settings.
- **Preview/sample only**: output uses registry `sampleData` or static preview rows; must never be represented as an official operational report.
- **Incomplete / unverified**: static scan cannot prove the data source, permissions, calculations, or export behavior.
- **Duplicate**: same underlying report is listed in more than one hub without a clear shared report ID/data definition.
- **Missing**: a report link exists but has no working report/export implementation.

## Implementation rules
1. Every operational report must have a stable `reportId` shared by the registry, template store, live dataset adapter, PDF exporter and Excel exporter.
2. Live operational exports must receive rows from the module's existing authorized data/context/API. Registry `sampleData` is for designer preview only.
3. PDF and Excel settings are independent: columns, order, visibility, labels, widths/alignment, totals, paper size/orientation and header/footer settings must be respected by the matching exporter.
4. School customization (school/branch name, address, logo and approved header/footer) is the source of report branding; do not hard-code school identity in individual reports.
5. Preserve specialized Salary and Advance layouts, but their saved templates must still govern their PDF/Excel presentation.
6. Do not make Firestore collections public to enable public report or payment views. Use authorized client context or a server endpoint that validates the requester and returns only the necessary records.
7. Zero-balance hiding is opt-in and must be applied consistently to both formats when enabled; do not hide non-zero activity merely because a row's ending balance is zero.
8. Never infer completed refunds from cancelled receipts. Label status conservatively unless a refund transaction is independently recorded.
9. Audit status is not green until the report is manually or automatically verified against live records and both generated files.

## Automated source audit
Run `npm run audit:reports`. It creates:
- `reports/report-export-coverage.csv`: one row per dashboard page with detected export/data/customization signals.
- `reports/report-export-coverage.json`: summary plus route-level findings.

This is a static pattern audit, not runtime validation. Review false positives/negatives before treating any status as final. Generated audit files are local artifacts and should not be committed unless a release specifically requests a snapshot.

## Cross-module implementation progress

The shared live-data adapter `src/lib/report-designer/live-report-export.ts` now routes caller-supplied operational rows through the saved Report Designer template and the custom PDF/Excel generators. It intentionally rejects empty datasets and never uses registry sample rows as operational export data.

Customized live-data export actions are wired on these routes:
- `/dashboard/reports/tax-compliance` — GST/TDS/tax register, using filtered purchase invoice records.
- `/dashboard/reports/ledger` — party advance/expense summary, using the current user's authorized party ledger data.
- `/dashboard/reports/employee-list` — staff list, respecting current designation, contract and group filters.
- `/dashboard/reports/advance-summary` — budget/grant summary, using the current user's budget-head and grant records.

Each route has a distinct Report Designer registry entry with fields matching the export rows. Existing export actions are retained to avoid silently changing established output while the customized route is validated.

## Remaining cross-module work

The other dashboard routes are not yet certified for saved-template parity. Use the generated route audit to prioritize them. For each remaining operational report, wire the existing authorized filtered rows to `exportLiveReportWithDesigner`, add or reuse an accurate stable registry ID, ensure its registry fields match the row keys, and add both PDF and Excel actions. Verify calculations and filters against the existing screen before replacing legacy exports. Special Salary and Advance layouts should be preserved through their own registry IDs and templates.
