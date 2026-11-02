# SGPC LEDGER ENTERPRISE ERP — OFFICIAL USER OPERATIONS MANUAL
**Shiromani Gurdwara Parbandhak Committee (SGPC)**  
*Directorate of Education & Central Internal Audit Wing, Sri Amritsar Sahib*  
*Document Version: v3.2.0-Enterprise | Publication Date: November 2026*

---

## Table of Contents
1. [System Overview & Architecture](#1-system-overview--architecture)
2. [Universal Authentication & Role-Based Access Control (RBAC)](#2-universal-authentication--rbac)
3. [Executive Financial Management & Accounts Hub](#3-executive-financial-management--accounts-hub)
4. [Institutional Fee Bureau & Branch Gateway Setup](#4-institutional-fee-bureau--branch-gateway-setup)
5. [Official SGPC Budget Engine & 13-Column Comparative Matrix](#5-official-sgpc-budget-engine--13-column-comparative-matrix)
6. [Official Dak & Dispatch Dedicated Registry](#6-official-dak--dispatch-dedicated-registry)
7. [Unified Communication Hub & Directorate Duty Orders](#7-unified-communication-hub--directorate-duty-orders)
8. [Fixed Assets & Central Store Inventory Management](#8-fixed-assets--central-store-inventory-management)
9. [Workforce Management, Biometric Attendance & Payroll Control](#9-workforce-management-biometric-attendance--payroll-control)
10. [Academic Management, Admissions CRM & Student Lifecycle](#10-academic-management-admissions-crm--student-lifecycle)
11. [Official Report Centre & Audit Registers](#11-official-report-centre--audit-registers)
12. [System Troubleshooting, Diagnostics & Disaster Recovery](#12-system-troubleshooting-diagnostics--disaster-recovery)
13. [Appendix A: Complete Route Inventory](#appendix-a-complete-route-inventory)

---

## 1. System Overview & Architecture
The SGPC Ledger Enterprise ERP is the sovereign institutional management suite authorized by the Shiromani Gurdwara Parbandhak Committee (SGPC) for all affiliated colleges, public schools, religious academies, and trust centers.

### Key Architectural Pillars:
- **Local-First PWA Engine**: Automatic offline caching with IndexedDB and client-side encryption.
- **Hardware Integration**: ZKTeco ADMS Biometric Terminals (Port 4370), ESC/POS 80mm thermal receipt printers, and USB barcode imagers.
- **Multi-Tenant Data Isolation**: Robust branch isolation preventing unauthorized cross-branch inspections.
- **Cryptographic Audit Trail**: Every transaction, voucher modification, and approval is immutably timestamped with user credentials.

---

## 2. Universal Authentication & RBAC
Access is segregated into five customized entry portals:
- `/login/admin` — Central Administrative Directorate & Auditors (Level 5 Clearance)
- `/login/branch` — Branch Principals & Accounts Officers (Level 3 Clearance)
- `/login/staff` — Teaching and Non-Teaching Staff Self-Service (Level 2 Clearance)
- `/login/executive` — SGPC Executive Committee & Secretariat (Level 4 Clearance)
- `/login/student` — Students & Parents (Level 1 Clearance)

Two-Factor Authentication (Google OTP) is mandatory for all accounts possessing financial approval rights.

---

## 3. Executive Financial Management & Accounts Hub (`/dashboard/accounts`)
The Accounts Hub consolidates double-entry bookkeeping into 12 specialized operational slides:
1. **Financial Cockpit Overview**: Liquidity metrics, monthly spend velocity, cash-in-hand.
2. **Cash Book (ਰੋਕੜ ਵਹੀ)**: Real-time dual-entry debit and credit register.
3. **Day Book & Journal Vouchers (ਰੋਜ਼ਨਾਮਚਾ ਤੇ ਕੱਚਾ ਚਿੱਠਾ)**: Daily chronological transaction logs.
4. **Banking & BRS Reconciliation**: Multi-bank statement reconciliation.
5. **Cheque Leaves Register**: Issued, cleared, and voided cheques.
6. **Advance Requisitions & 30-Day Settlements**: Temporary employee advances with strict settlement windows.
7. **Vendor Bills & Purchase Sanctions**: 3-way matching and verification.
8. **Directorate Spending Ceiling (₹5,000)**: Any voucher exceeding ₹5,000 mandates dual sign-off.
9. **Official SGPC Budget Matrix**: 61-head allocation tracking.
10. **Fee Collection & Gateway Desk**: POS counter and online collection ledger.
11. **Trial Balance & Balance Sheet**: Standard institutional financial statements.
12. **Statutory Audit Desk**: Audit certification logs.

---

## 4. Institutional Fee Bureau & Branch Gateway Setup (`/dashboard/fee-management`)
Operates across five sequential stages:
- **Stage 1 (Setup Fee & Gateway Setup)**: Slabs, fine policies, and Branch Payment Gateway configuration (COUPI Sovereign UPI & Razorpay). Built-in health probes (`/api/coupi/health`) prevent 404 connection dropouts.
- **Stage 2 (Student Allocation)**: Slabs assigned to class sections with concessions.
- **Stage 3 (Collection Desk)**: Counter receipt generation with 2D barcode slips.
- **Stage 4 (Defaulters & Demand Notices)**: Outstanding balance reminders and demand notices.
- **Stage 5 (Payment Verification & UTR Reconciliation)**: Bank transaction ID and UTR reconciliation ledger.

---

## 5. Official SGPC Budget Engine & 13-Column Comparative Matrix (`/dashboard/budgets`)
- Standardized **61-Head Chart of Accounts** across Revenue, Central SGPC Grants, and Operating Expenses.
- Strict **Gurmukhi Punjabi Orthography**: Auto-healing mechanism ensures accurate religious and institutional terms (`ਵਿੱਤੀ ਸਹਾਇਤਾ`, `ਸ਼੍ਰੋਮਣੀ`, `ਪ੍ਰਵਾਨਿਤ`, `ਨਾਮ ਖਾਤਾ`, `ਵੱਖ-ਵੱਖ ਲੈਬਾਂ`, `ਅਣਕਵਰਡ`, `ਫ਼ਤਹਿ`).
- 13-column comparative matrix displaying past actuals, quarterly actuals, approved budgets, and next year estimates.

---

## 6. Official Dak & Dispatch Dedicated Registry (`/dashboard/dispatch`)
- **Inward Dak (ਆਮਦ ਡਾਕ)**: Physical mail intake, scanning, urgency priority, barcode tagging.
- **Outward Dispatch (ਜਾਵਕ ਡਾਕ)**: Consignment tracking across Speed Post, Registered Post, Courier, and Peon Delivery.
- **Combined Dak Diary Register (ਡਾਇਰੀ ਰਜਿਸਟਰ)**: Unified chronological registry with direct Excel export.
- **Letterhead Studio & Delivery Slips**: Official institutional template generation.

---

## 7. Unified Communication Hub & Directorate Duty Orders (`/dashboard/communication`)
- **Direct Messaging**: Encrypted branch-to-Directorate communications.
- **Grievance Redressal**: Multi-tier grievance desk.
- **Institutional Surveys**: Compliance questionnaires and infrastructure reviews.
- **Prominent Duty Orders Banner**: Real-time notification of Directorate permission orders and examination duty rosters with instant digital acknowledgment.

---

## 8. Fixed Assets & Central Store Inventory Management (`/dashboard/inventory`)
- **Goods Received Notes (GRN)**: Central warehouse intake and vendor bill matching.
- **Fixed Asset Registry**: Asset codes, QR label printing, and automated depreciation schedules.
- **Departmental Stores**: Issuance and return logs for teaching departments.
- **Physical Stock Verification**: Year-end audit verification.

---

## 9. Workforce Management, Biometric Attendance & Payroll Control (`/dashboard/salary`)
- **Biometric Terminal Integration (ZKTeco ADMS)**: Port 4370 hardware push streaming.
- **16-Component Salary Engine**: Basic pay, DA, HRA, EPF, and deductions.
- **Dedicated Pending Salaries Queue**: Isolation of disputed or withheld pay bills (`/dashboard/salary?tab=pending-salary`).
- **Staff Advances**: Automated recovery ledger.

---

## 10. Academic Management & Student Dossier
- Curriculum mapping, teaching diaries, and lesson completion trackers (`/dashboard/academic-planner`).
- Class timetables and teacher workload schedules (`/dashboard/timetable`).
- PVC Student ID cards, Transit Passes, Character Certificates, and Transfer Certificates (`/dashboard/certificates`).

---

## 11. Official Report Centre & Audit Registers (`/dashboard/reports`)
Suite of 22+ live audit and management reports:
- Consolidated Cash Book & Day Book
- Bank Reconciliation Statement (BRS) with Tally Sync
- SGPC 13-Column Comparative Budget Proforma
- Combined Dak Diary Register
- Staff Duty Rosters & Permission Orders
- Fee Collection & Defaulters Demand Register
- Fixed Asset & Stock Movement Register

---

## 12. Troubleshooting & Hardware Diagnostics
- **Biometric Offline**: Check static IP (`192.168.1.201`), subnet, and port `4370`.
- **Gateway 404 Resolved**: Gateway health is auto-verified via internal probe endpoints.
- **Cache Purge**: Use "Clear Cache & Boost" in sidebar footer to resolve browser sync anomalies.

---

## Appendix A: Complete Route Inventory
| Route URL Path | Institutional Module Name | Authorized Clearance |
| :--- | :--- | :--- |
| `/dashboard` | Executive Administrative Deck | All Authenticated Users |
| `/dashboard/accounts` | Executive Dual-Entry Accounts Hub (12 Slides) | Admin, Principal, Auditor |
| `/dashboard/fee-management` | Five-Stage Fee Bureau & Gateway Setup | Admin, Cashier, Principal |
| `/dashboard/budgets` | Official SGPC Budget Engine | Admin, Auditor, Principal |
| `/dashboard/dispatch` | Official Dak & Dispatch Dedicated Registry | Admin, Dispatch Clerk |
| `/dashboard/communication` | Unified Communication Hub & Duty Orders | All Roles & Directorate |
| `/dashboard/inventory` | Fixed Assets & Central Store Inventory Hub | Storekeeper, Principal |
| `/dashboard/salary` | Workforce Payroll Control & Biometric ADMS | Admin, Accounts Officer |
| `/dashboard/reports` | Master Suite of 22+ Audit Reports | All Authorized Roles |
| `/dashboard/user-management` | Role-Based Access Control (RBAC) | Super Admin, Central Admin |
| `/dashboard/user-manual` | Interactive In-App Operations Manual | All Stakeholders |
