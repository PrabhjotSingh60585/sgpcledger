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

## Style Guidelines:

- Primary color: Deep Blue (#1E3A8A) to evoke trust and professionalism.
- Background color: Light gray (#F5F7FA) for a clean, uncluttered interface.
- Accent color: Teal (#38BDF8) to highlight important actions and information.
- Font pairing: 'Inter' (sans-serif) for both headlines and body text, providing a modern and neutral appearance.
- Use simple, clear icons to represent different types of transactions and actions.
- Maintain a clean and organized layout, focusing on data clarity and easy navigation.
- Subtle animations and transitions to enhance user experience without being distracting.