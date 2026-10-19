"""
SGPC Ledger Enterprise User Operations Manual - Part 6: Chapters 18 to 21
Covers:
- Chapter 18: DAK Dispatch, Institutional Correspondence & Fleet
- Chapter 19: Comprehensive Reports Suite, Internal Audit & Balance Sheets
- Chapter 20: System Help Desk, In-App Support & Live Manual Access
- Chapter 21: Full Role-Based Access Control (RBAC) & Permission Presets
"""
import os
from reportlab.platypus import Paragraph, Spacer, PageBreak, HRFlowable, Table, TableStyle
from reportlab.lib import colors
from manual_parts.part1_setup import (
    PRIMARY, SECONDARY, ACCENT, MUTED, BG_LIGHT, BORDER_LIGHT,
    create_screenshot_card, build_callout, build_kv_table, build_grid_table
)

def add_chapters_18_to_21(story, styles):
    # =========================================================================
    # CHAPTER 18: DAK DISPATCH, CORRESPONDENCE & FLEET
    # =========================================================================
    story.append(Paragraph("CHAPTER 18: DAK DISPATCH, CORRESPONDENCE & FLEET", styles['H1']))
    story.append(HRFlowable(width="100%", thickness=1.5, color=PRIMARY, spaceBefore=2, spaceAfter=8))

    story.append(Paragraph("18.1 Central DAK Dispatch Register (/dashboard/dispatch)", styles['H2']))
    story.append(Paragraph(
        "The DAK Dispatch Register manages all official institutional communications, executive orders, government notices, "
        "and circulars between the SGPC Central Directorate at Sri Amritsar Sahib and affiliated branches. Features include: "
        "1) Unique inward/outward diary dispatch numbering, 2) Official bilingual letterhead generator, "
        "3) Digital signature attachment, 4) Postal speed-post barcode tracking, and 5) Acknowledgement receipt logs.",
        styles['Body']
    ))

    story.extend(create_screenshot_card(
        'dispatch_dak.png',
        'Official DAK Dispatch Register, Letterhead Studio & Circular Queue (/dashboard/dispatch)',
        width=470, height=230
    ))

    story.append(Paragraph("18.2 Institutional Fleet & Transport Management (/dashboard/fleet)", styles['H2']))
    story.append(Paragraph(
        "SGPC institutions operate extensive vehicular fleets: College Buses, Ambulances, Administrative Staff Cars, and Gurdwara Supply Trucks. "
        "The Fleet module tracks: Vehicle Registration Number, Driver and Conductor Dossier mapping, Fuel Consumption Logs (Km/Litre), "
        "Fitness Certificate expiry dates, Pollution Under Control (PUC) renewals, and Route Waybill logs.",
        styles['Body']
    ))

    story.append(PageBreak())

    # =========================================================================
    # CHAPTER 19: REPORTS SUITE, INTERNAL AUDIT & BALANCE SHEETS
    # =========================================================================
    story.append(Paragraph("CHAPTER 19: REPORTS SUITE, INTERNAL AUDIT & BALANCE SHEETS", styles['H1']))
    story.append(HRFlowable(width="100%", thickness=1.5, color=PRIMARY, spaceBefore=2, spaceAfter=8))

    story.append(Paragraph("19.1 Institutional Audit & Financial Reporting Suite (/dashboard/reports)", styles['H2']))
    story.append(Paragraph(
        "SGPC Ledger features a comprehensive suite of 22 dedicated reporting engines, delivering complete transparency for "
        "statutory auditors, executive trustees, and institutional principals.",
        styles['Body']
    ))

    story.extend(create_screenshot_card(
        'reports_audit.png',
        'Consolidated Financial Reports, Audit Trial Balance & Ledger Hub (/dashboard/reports)',
        width=470, height=230
    ))

    story.append(Paragraph("19.2 Master Inventory of Implemented Reports", styles['H2']))
    story.append(build_grid_table(
        ["Report Path", "Official Report Title", "Target Audience", "Audited Output & Formats"],
        [
            ["/reports/internal-audit-hub", "Internal Audit & Salary Hub", "Central Auditors", "Multi-branch variance sheets, audit exceptions"],
            ["/reports/salary-bill", "Statutory Salary Bill Sheet", "Accounts & Banks", "Monthly signed salary bill, bank RTGS advice (PDF/XLSX)"],
            ["/reports/pending-salaries", "Pending Salaries Master List", "Directorate / Admin", "Consolidated arrears and unpaid branch payroll bills"],
            ["/reports/attendance-sheet", "Monthly Biometric Muster", "Branch / HR", "31-day visual punch matrix, LWP & leave summary"],
            ["/reports/ledger", "General Ledger & Day Book", "Auditors / Accounts", "Double-entry transaction registers with running balances"],
            ["/reports/class-fee-summary", "Student Fee Collection Summary", "Cashiers / Principal", "Class-wise fee targets, collections, dues and waivers"],
            ["/reports/advance-summary", "Staff Advance Balances", "Accounts / HR", "Disbursed advances, active monthly recoveries, balance dues"],
            ["/reports/budget-summary", "Budget vs. Actuals Variance", "Executive Trustees", "Master head allocations, actual expenditures, variance %"],
            ["/reports/tax-compliance", "TDS & Statutory Compliance", "Statutory Auditors", "Income tax TDS deductions and PF remittance schedules"],
            ["/reports/tally", "TallyPrime XML Export", "External CA Firms", "Day book and voucher export in standard Tally XML format"],
        ],
        styles, col_widths=[125, 125, 100, 130]
    ))
    story.append(Spacer(1, 8))

    story.append(Paragraph("19.3 Internal Audit Exception Flags", styles['H2']))
    story.append(Paragraph(
        "Under <code>/dashboard/reports/internal-audit-hub</code>, the system automatically detects audit anomalies: "
        "• <b>Salary Variance > 5%:</b> Highlights unexpected wage spikes compared to historical 3-month baselines, "
        "• <b>Unreconciled BRS Over 30 Days:</b> Flags stale uncashed cheques requiring cancellation, "
        "• <b>Negative Cash Book Balance:</b> Prevents disbursement entries that exceed net branch cash in hand.",
        styles['Body']
    ))

    story.append(PageBreak())

    # =========================================================================
    # CHAPTER 20: SYSTEM HELP DESK, IN-APP SUPPORT & MANUAL
    # =========================================================================
    story.append(Paragraph("CHAPTER 20: SYSTEM HELP DESK, IN-APP SUPPORT & LIVE MANUAL", styles['H1']))
    story.append(HRFlowable(width="100%", thickness=1.5, color=PRIMARY, spaceBefore=2, spaceAfter=8))

    story.append(Paragraph("20.1 Technical Support Desk (/dashboard/help)", styles['H2']))
    story.append(Paragraph(
        "The Help Desk provides integrated institutional assistance for branch users and administrative personnel. "
        "Users can: 1) Search official standard operating procedures (SOP), 2) Submit technical issue tickets, "
        "3) Download the latest verified PDF enterprise user manual directly from the cloud, and 4) Clear browser caches.",
        styles['Body']
    ))

    story.extend(create_screenshot_card(
        'help_desk.png',
        'Official Help Desk, Technical Support Ticketing & Operations Guide (/dashboard/help)',
        width=470, height=230
    ))

    story.append(Paragraph("20.2 Direct PDF Manual Download Endpoint", styles['H2']))
    story.append(Paragraph(
        "To ensure that all institutional terminals have access to offline documentation, SGPC Ledger provides a dedicated "
        "API download endpoint at <code>/api/user-manual</code>. Clicking the <b>Download Official Manual (PDF)</b> button "
        "delivers the compiled, code-verified enterprise PDF document directly to the user's workstation.",
        styles['Body']
    ))

    story.append(PageBreak())

    # =========================================================================
    # CHAPTER 21: FULL RBAC & PERMISSION PRESETS MATRIX
    # =========================================================================
    story.append(Paragraph("CHAPTER 21: ROLE-BASED ACCESS CONTROL (RBAC) & PERMISSION PRESETS", styles['H1']))
    story.append(HRFlowable(width="100%", thickness=1.5, color=PRIMARY, spaceBefore=2, spaceAfter=8))

    story.append(Paragraph("21.1 Comprehensive Role-Permission Matrix", styles['H2']))
    story.append(Paragraph(
        "Access in SGPC Ledger is governed by four standard roles (Admin, Branch, User/Staff, Executive) plus the Super Admin infrastructure role. "
        "The matrix below outlines default module permissions across the enterprise platform:",
        styles['Body']
    ))

    story.append(build_grid_table(
        ["Module / Function", "Super Admin", "Central Admin", "Branch Manager", "Staff Member", "Executive"],
        [
            ["System Governance & Cloud Config", "FULL", "NONE", "NONE", "NONE", "NONE"],
            ["User Onboarding & Password Reset", "FULL", "FULL", "STAFF ONLY", "NONE", "NONE"],
            ["Admin Branch Permission Ceiling", "NONE", "FULL", "VIEW ONLY", "NONE", "NONE"],
            ["Staff Duty Delegation", "NONE", "FULL", "FULL", "NONE", "NONE"],
            ["Monthly Salary Draft Calculation", "NONE", "FULL", "FULL", "DUTY BASED", "VIEW ONLY"],
            ["Directorate Salary Bill Sanction", "NONE", "FULL", "SUBMIT ONLY", "NONE", "FULL SANCTION"],
            ["Biometric Attendance & Muster", "NONE", "FULL", "FULL", "SELF ONLY", "VIEW ONLY"],
            ["Staff Advances Disbursal", "NONE", "FULL", "SUBMIT ONLY", "APPLY ONLY", "HIGH VALUE ONLY"],
            ["Student Fee Counter & Receipts", "NONE", "FULL", "FULL", "DUTY BASED", "VIEW ONLY"],
            ["Bank Reconciliation (BRS)", "NONE", "FULL", "FULL", "DUTY BASED", "VIEW ONLY"],
            ["Budget Allocations & Ceilings", "NONE", "FULL", "VIEW ONLY", "NONE", "APPROVE ONLY"],
            ["Procurement Orders (≤ ₹5,000)", "NONE", "FULL", "FULL", "DRAFT ONLY", "VIEW ONLY"],
            ["Procurement Orders (> ₹5,000)", "NONE", "FULL", "SUBMIT ONLY", "NONE", "FULL SANCTION"],
            ["Official DAK Dispatch Register", "NONE", "FULL", "FULL", "DUTY BASED", "VIEW ONLY"],
            ["Consolidated Financial Reports", "NONE", "FULL", "BRANCH ONLY", "SELF ONLY", "FULL"],
        ],
        styles, col_widths=[140, 65, 70, 75, 65, 65]
    ))
    story.append(Spacer(1, 8))

    story.append(Paragraph("21.2 Operational Duty Delegation for Staff", styles['H2']))
    story.append(Paragraph(
        "Branch Managers can selectively grant staff specific operational duties: "
        "<code>canManageSalary</code> (Calculate monthly payroll), "
        "<code>canManageFees</code> (Operate fee collection counter), "
        "<code>canManageBankDetails</code> (Enter cash book and bank vouchers), "
        "<code>canManageAdvances</code> (Disburse staff advances), "
        "<code>canManageTimetable</code> (Class scheduling), and "
        "<code>canIssueCertificates</code> (Generate student certificates). "
        "Staff accounts only display navigation slides corresponding to their granted duties.",
        styles['Body']
    ))

    story.append(PageBreak())
