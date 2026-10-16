# **App Name**: LedgerLink

## Core Features:

- Advance Register: Record party-wise advances with details like date, purpose, and amount, and automatically calculate the balance.
- Expense Booking: Book expenses against existing advances, automatically reducing the advance liability. Supports partial and multiple adjustments.
- Bill Upload: Upload bills (PDF/JPG) and link them to expense entries. One bill can be linked to one or split across multiple expenses.
- Accounting Logic Automation: Automate accounting entries. Advance given is treated as an asset, and expense booking creates an expense debit and advance credit entry. Prevents double expense booking.
- Excel Import - Advances: Import advances from Excel, with columns for date, name, purpose, amount, mode, and reference. Automatically validates totals and duplicates.
- Excel Import - Expense Adjustment: Import expense adjustments from Excel. Map expense rows to advance IDs, and generate error reports if advance balance is insufficient.
- Suggest Advance Adjustments: AI tool suggests which advance to adjust against the entered expense. It can also optionally allow you to adjust based on a first in, first out rule, or date based adjustment option

## Integrated Financial Architecture & Budget Flow

- **Income & Expenditure Engine**: Unifies student receipts, donations, and golak cash collections into Income; purchase orders, expenses, advances, and staff salaries into Expenditure without duplicate manual entry.
- **Budget Actuals Integration**: Automatically computes planned vs actual budget utilization, remaining allocation, and variance alerts for all institutional heads including Predefined SGPC heads.
- **In-App Multi-Sheet Excel Ledger**: Offline-capable spreadsheet engine supporting Day Book Ledger, Chart of Accounts, Journal Vouchers, and Trial Balance with instant formulas, two-way sync, and XLSX import/export.

## Google Sheets Salary Integration

- **Google Sheets Integration inside Salary Module**: Connect the app directly to the existing Salary Google Sheet.
- **“Update Salary from Google Sheet” Control**: Add a one-click button inside the Salary module and In-App Excel to fetch the latest salary sheet data instantly via server-side secure fetch.
- **Preserve Exact Formulas & Components**: Preserve and apply all existing salary formulas and components exactly as defined in the Google Sheet (Basic salary, allowances, deductions like EPF/ESI/TDS/PT/Recovery, advances, and net salary).
- **Automatic Employee Record Updates**: Update corresponding employee salary records in the app automatically.
- **Unified Pipeline Flow**: After synchronization, the updated salary figures automatically flow across the entire institutional pipeline:
  **Salary → Expense/Accounts → Budget → Income & Expenditure → Reports**
- **Strict Validation Controls**:
  - The Google Sheet is treated as the **salary calculation source**, while the app acts as the **integrated record and reporting system**.
  - Strict pre-commit validation engine verifies:
    - Missing employees in master database.
    - Duplicate employee records or duplicate sheet rows.
    - Invalid numeric values / parse errors.
    - Missing or altered mandatory columns.
    - Formula discrepancy warnings while preserving exact Google Sheet computed values.
  - Prevents accidental salary record corruption.
  - Live data reflects automatically across In-App Excel Ledger and all analytical reports.

## Central Workflow & Role Management

- **Central Control Plane**: Located under Super Admin Settings (`/dashboard/super-admin`), this module allows the Super Admin to control the workflow of the **entire application from one central location**.
- **Canonical 4-Role Architecture**:
  1. **Super Admin**: `prabhjotsinghmusis@gmail.com` (and `prabhjotsinghmusic@gmail.com`) — full visibility, role management, workflow management, global settings, final approval where configured, rule changes, audit trail.
  2. **Admin**: `iadesgpc@gmail.com` — central oversight, branch management, reviews branch submissions according to workflow.
  3. **Branch**: `babaajapalsingh@gmail.com` — manages local staff, primary approvals, escalates to Admin where required.
  4. **Staff**: users created by Branch and assigned to Branch — works strictly within assigned branch, submits work to Branch review.
  * *No parallel or extraneous roles created; existing users mapped directly to their roles.*
- **Function Selection & Bulk Selection**:
  - Super Admin can select individual functions or toggle **Select All Functions** to apply rules globally across all 28+ modules (Students, Fees, Purchases, Expenses, Advances, Salaries, Google Sheets Sync, Budgets, Income, Expenditure, Bank BRS, Accounting, In-App Excel, Reports, Inventory, Fleet, Leaves, Documents, Grants, Sarai, Golak).
- **12 Configurable Actions**:
  - View, Create, Edit, Submit, Approve, Reject, Return for Correction, Delete, Finalize/Post, Reopen, Export, Print.
  - Available roles: `Super Admin | Admin | Branch | Staff`.
- **Configurable Approval Paths**:
  - *Normal Staff Workflow*: `Staff -> Branch -> Approved`
  - *Financial Workflow*: `Staff -> Branch -> Admin -> Approved`
  - *High-Control Institutional Workflow*: `Staff -> Branch -> Admin -> Super Admin -> Finalized`
  - *Branch Local Autonomy*: `Branch -> Approved`
  - *Central Sanction*: `Admin -> Super Admin -> Finalized`
- **Audited Status Lifecycle**:
  - `Draft -> Submitted -> Under Review -> Approved / Rejected / Returned -> Finalized -> Posted`
  - Stages can be enabled or disabled according to function requirements.
- **Strict Rejection & Correction Guarantee**:
  - `Rejected -> Reason -> Returned to Creator -> Edit -> Resubmit`
  - Traceable history, no silent overwrites of approved records.
- **Automatic Connected Workflow Principle**:
  - *A user enters information only once; the system carries approved information into every connected module:*
    - Purchases: `Purchase Created -> PO -> Approval -> Expense -> Budget Actual -> Income & Expenditure -> Accounting -> Reports`
    - Fees: `Fee Generated -> Fee Collection -> Receipt -> Income -> Budget Actual -> Income & Expenditure -> Accounting -> Reports`
    - Salaries: `Google Sheet -> Salary Sync -> Calculation -> Approval -> Expense -> Budget Actual -> Income & Expenditure -> Accounting -> Reports`
- **Financial Data Protection**:
  - Once approved/finalized, records cannot be duplicated or silently edited.
  - Changes must go through configured correction/re-approval.
  - Connected modules update from the single underlying record.
- **Audit Trail & Action Log**:
  - Tamper-evident logging of User, Role, Timestamp, Function, Record, Action, Previous Status, New Status, and Reason.

## Style Guidelines:

- Primary color: Deep Blue (#1E3A8A) to evoke trust and professionalism.
- Background color: Light gray (#F5F7FA) for a clean, uncluttered interface.
- Accent color: Teal (#38BDF8) to highlight important actions and information.
- Font pairing: 'Inter' (sans-serif) for both headlines and body text, providing a modern and neutral appearance.
- Use simple, clear icons to represent different types of transactions and actions.
- Maintain a clean and organized layout, focusing on data clarity and easy navigation.
- Subtle animations and transitions to enhance user experience without being distracting.