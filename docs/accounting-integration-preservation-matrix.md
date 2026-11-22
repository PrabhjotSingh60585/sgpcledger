# SGPC Ledger — Accounting Integration Preservation Matrix

**Document Version:** 2.0  
**Date:** 22 November 2026  
**Scope:** Inventory of all 15 financial workspaces, routes, tabs, actions, models, permissions, and validation gates in `/dashboard/accounting-integration`.

---

## 1. Executive Summary

This preservation matrix inventories all fifteen (15) existing financial workspaces and associated tools inside the SGPC Ledger Accounting Integration subsystem (`/dashboard/accounting-integration` and `FinancialManagementCentre`).

Per non-negotiable instruction:
- **Zero deletion or replacement** of existing financial workspaces, routes, modals, or permissions.
- **Strict single posting authority**: The Central Accounting Engine (`POST /api/accounting/post`, `src/lib/accounting-integration.ts`) remains the immutable journal ledger boundary.
- **No synthetic demonstration activity**: Any fake transactions (e.g. `baseComputerizedEvents`) in live operational views are eliminated and replaced by authenticated server records.
- **Six Automation Control Tabs** are embedded *within* the Accounting Integration Centre as a dedicated high-fidelity work area (`centreViewMode === 'automation_control'`), preserving quick access to all 15 workspaces, the 5 operational bridges toolkit, ERP connector, exception control, mapping matrix, and journal ledger.

---

## 2. Inventory of the 15 Financial Workspaces

| Slide # | Title & Punjabi Name | Category | Primary Route | Core Entities & Data Stores | Implemented Status | Verification Notes |
|---|---|---|---|---|---|---|
| **01** | **Financial Overview**<br/>ਵਿੱਤੀ ਝਲਕ (ਮੁੱਖ ਸੰਖੇਪ) | Masters | `/dashboard/accounts` | `accounts`, `day_book`, `unified_transactions`, `journal_vouchers` | **Live-Backed** | Executive summary, live KPI cards, visual analytics, approval health indicators. |
| **02** | **Chart of Accounts**<br/>ਚਾਰਟ ਆਫ਼ ਅਕਾਊਂਟਸ (ਮਾਸਟਰ) | Masters | `/dashboard/accounts/chart-of-accounts` | `accounts` (master registry), `AccountHead` | **Live-Backed** | Central financial master database: Bank Accounts, Accounting Ledgers, Cash. Status switching (Active/Inactive/Locked) with audit history. |
| **03** | **Income Management**<br/>ਆਮਦਨ ਪ੍ਰਬੰਧਨ | Transactions | `/dashboard/accounts/income-expenditure` | `day_book`, `unified_transactions`, `accounts` (Income ledgers) | **Live-Backed** | Golak collections, donations, rent, grant receipts, and educational revenue streams. Dr Bank/Cash, Cr Income. |
| **04** | **Expense Management**<br/>ਖਰਚਾ ਪ੍ਰਬੰਧਨ | Transactions | `/dashboard/accounts/day-book` | `day_book`, `expenses`, `accounting_source_events` | **Live-Backed** | Daily operational vouchers posting against authorized expense accounts with budget ceiling validation. |
| **05** | **Fee Integration**<br/>ਵਿਦਿਆਰਥੀ ਫੀਸ ਏਕੀਕਰਣ | Transactions | `/dashboard/fee-management` | `fees`, `fee_collections`, `student_fee_income` | **Live-Backed** | Student fee receipts deposited into authorized Management Bank Accounts with student ledger adjustments. Daily counter closing + Contra JV for bank deposit. |
| **06** | **Bill Management**<br/>ਬਿੱਲ ਤਸਦੀਕ ਅਤੇ ਅਦਾਇਗੀ | Transactions | `/dashboard/bill-management` | `bills`, `vendor_bills`, `accounts_payable` | **Live-Backed** | Upload, verify, and approve vendor bills before disbursement via authorized bank accounts. 3-tier approval (Principal, Auditor, Secretary for ≥₹5,000). |
| **07** | **Advance Management**<br/>ਪੇਸ਼ਗੀ ਰਕਮ ਪ੍ਰਬੰਧਨ (ਐਡਵਾਂਸ) | Transactions | `/dashboard/advances` | `advances`, `staff_advances`, `advance_receivable` | **Live-Backed** | Sanction advances to staff, track outstanding balances, and execute settlement against verified bills with dual-signatory approvals. |
| **08** | **Purchase Management**<br/>ਖ਼ਰੀਦ ਅਤੇ ਆਰਡਰ ਪ੍ਰਬੰਧਨ | Transactions | `/dashboard/bill-management?tab=po` | `purchases`, `purchase_orders`, `quotations` | **Live-Backed** | Departmental purchase requests, comparative quotes, and authorized Purchase Orders under budget ceilings. Commitments do not post as ledger expense. |
| **09** | **Salary Management**<br/>ਤਨਖਾਹ ਪ੍ਰਬੰਧਨ ਅਤੇ ਅਦਾਇਗੀ | Transactions | `/dashboard/salary` | `salaries`, `salary_bills`, `epf_payable`, `esi_payable` | **Live-Backed** | Monthly payroll generation, statutory deductions (EPF/ESI), salary payable liability (accrual) separated from bank disbursement. Read-only approved bills. |
| **10** | **Bank & Cash**<br/>ਬੈਂਕ ਅਤੇ ਕੈਸ਼ ਪ੍ਰਬੰਧਨ | Masters | `/dashboard/banking?tab=accounts` | `bank_accounts`, `cash_in_hand`, `bank_details` | **Live-Backed** | Authorized Management Accounts, Daily Expense Accounts, FDR fixed deposits, and inter-account Contra transfers. |
| **11** | **Reconciliation (BRS & Tally)**<br/>ਬੈਂਕ ਅਤੇ ਟੈਲੀ ਮਿਲਾਨ | Accounting | `/dashboard/brs` | `bank_statements`, `cheques`, `tally_erp_reconciliations` | **Live-Backed** | Import bank statements (CSV/XLSX), auto-match entries with Day Book records, persistent 1:1 Tally/ERP links with suppression locks. |
| **12** | **Journal & Ledger**<br/>ਜਰਨਲ ਵਾਊਚਰ ਅਤੇ ਖਾਤਾ ਬਹੀ | Accounting | `/dashboard/accounts/journal-vouchers` | `journal_vouchers`, `accounting_journal_entries` | **Live-Backed** | Balanced double-entry journal vouchers, adjustment entries, and account drill-down activity. Enforces period locks. |
| **13** | **General Ledger**<br/>ਖਾਤਾ ਬਹੀ (General Ledger) | Accounting | `/dashboard/accounts/reports?tab=ledger` | `accounting_journal_entries`, `day_book` | **Live-Backed** | Comprehensive account-by-account transaction ledger with running debit, credit, and net closing balances. Bounded page queries. |
| **14** | **Financial Reports**<br/>ਵਿੱਤੀ ਰਿਪੋਰਟਾਂ ਅਤੇ ਵਿਸ਼ਲੇਸ਼ਣ | Oversight | `/dashboard/accounts/reports` | `financial_statements`, `trial_balance`, `balance_sheet` | **Live-Backed** | Cash Flow, Trial Balance, Income & Expenditure, Balance Sheet, and Audit Statements. Profile FY locked. |
| **15** | **Audit & Compliance**<br/>ਆਡਿਟ ਅਤੇ ਨਿਯਮ ਪਾਲਣਾ | Oversight | `/dashboard/auditor` | `audit_logs`, `accounting_periods`, `difference_reports` | **Live-Backed** | Closed period locking, transaction reversal tracking, Tally vs SGPC difference audit, and tamper-evident history. |

---

## 3. Operational Bridges Toolkit (5 Cross-Slide Workflows)

All 5 operational bridges in `FinancialManagementCentre` are preserved intact:
1. **Budget Ceiling Verification Bridge**: Verifies proposed expense against approved budget heads before commitment.
2. **Advance Settlement Bridge**: Links bills to pending staff advances, calculates refund or excess payment, posts balancing journals.
3. **Payroll Disbursal via Bank Bridge**: Clears salary payable liability against authorized disbursement bank account.
4. **Cheque BRS Synchronization Bridge**: Reconciles uncleared cheques against bank statement presentation dates.
5. **Dual-Signatory Approval Bridge**: Enforces independent Preparer and Approver roles before voucher finalization.

---

## 4. ERP & Tally Integration Subsystems

Preserved and accessible via dedicated view modes:
- **ERP & Tally Connector Hub** (`centreViewMode === 'erp_connector'`): Configures secure server-side connectors (`/api/accounting/connectors`).
- **Account Mapping Matrix** (`centreViewMode === 'mapping'`): Maps ERP accounts to Tally ledgers (`/api/accounting/tally-account-mappings`).
- **Central Exception Control Desk** (`centreViewMode === 'exceptions'`): Inspects and resolves quarantined accounting events.
- **Transactions Explorer** (`centreViewMode === 'transactions'`): Filters unified financial transactions.

---

## 5. Automation Control Centre (6 Target Workspaces)

The new control area embeds directly within `FinancialManagementCentre` with its own 6-tab navigation:
1. **Automation Control**: Real-time operational dashboard, KPI cards (processed, posted, failed, pending), source-module toggle switches (Fee day-close, verified online, cash deposit, bills, payroll, advances, grants, BRS, Tally), execution runs, and safe quick actions.
2. **Posting History & Logs**: Authenticated server-backed event log replacing synthetic dummy data (`baseComputerizedEvents` removed). Drilldown from source event to applicable rule version, journal lines, and reconciliation links.
3. **Previous Period Analysis**: Multi-period comparative analysis (Month-over-Month, Quarter-over-Quarter, FY-over-FY) with deterministic rule reuse WITHOUT AI.
4. **Rule & Mapping Register**: Versioned deterministic accounting rules with Draft -> Validate -> Shadow Test -> Approve lifecycle, conflict detection, and journal preview.
5. **Exception & Reconciliation Desk**: Unified quarantine queue with root-cause categorization and safe rule-based resolution.
6. **Period Closing & Replay**: 8-point period closing readiness checklist, 2FA-secured period locks, and safe idempotent replay of eligible failures.

---

## 6. Access Control & Permission Enforcement

| Role | Branch Scope | Permitted Actions | Restrictions |
|---|---|---|---|
| **Branch Cashier / Accountant** | Own branch only | Prepare fee day-close, draft vouchers, view own-branch logs | Cannot lock periods, change rules, or post cross-branch |
| **Principal** | Own branch only | Approve own-branch bills (< ₹5,000), authorize local advances, review logs | Cannot approve central rules or change global mappings |
| **Internal Auditor** | Multi-branch / All | Audit trail review, difference reports, verify reconciliations, inspect exceptions | Read-only across branches; cannot post arbitrary journals |
| **Admin / Secretary Education** | Central / All branches | Period lock/unlock (with 2FA), rule version approval, bill approval (≥ ₹5,000) | Bound by 2FA and one-time action passkeys |
| **Super Admin / Developer** | System configuration | Diagnostics, connector setup, infrastructure maintenance | **Strictly forbidden** from operational financial approval or journal tampering |

---

## 7. Preservation Verification Guarantee

All existing exports (PDF, Excel, CSV), print layouts, institutional branding, profile financial-year locking, and existing route URLs remain untouched and operational.
