"""
SGPC Ledger Enterprise User Operations Manual - Part 3: Chapters 6 to 10
Covers:
- Chapter 6: Staff Self-Service Portal & Operational Execution
- Chapter 7: Executive Leadership & Secretariat Approval Portal
- Chapter 8: Student Services, Public Portals & Academic Access
- Chapter 9: Complete Dashboard Overview & Navigation Blueprint
- Chapter 10: Super Admin Infrastructure & Governance Command Centre
"""
import os
from reportlab.platypus import Paragraph, Spacer, PageBreak, HRFlowable, Table, TableStyle
from reportlab.lib import colors
from manual_parts.part1_setup import (
    PRIMARY, SECONDARY, ACCENT, MUTED, BG_LIGHT, BORDER_LIGHT,
    create_screenshot_card, build_callout, build_kv_table, build_grid_table
)

def add_chapters_6_to_10(story, styles):
    # =========================================================================
    # CHAPTER 6: STAFF SELF-SERVICE PORTAL & OPERATIONAL EXECUTION
    # =========================================================================
    story.append(Paragraph("CHAPTER 6: STAFF SELF-SERVICE PORTAL & OPERATIONAL EXECUTION", styles['H1']))
    story.append(HRFlowable(width="100%", thickness=1.5, color=PRIMARY, spaceBefore=2, spaceAfter=8))

    story.append(Paragraph("6.1 Role Definition & Staff Access Mandate", styles['H2']))
    story.append(Paragraph(
        "<b>Access Level:</b> Teaching Faculty, Clerical Staff, Accountants, Technical Support (<code>role: user</code>)<br/>"
        "<b>Navigation Route:</b> <code>/dashboard</code> (Staff Context: Self-Service Profile & Assigned Slides)<br/>"
        "<b>Mandate:</b> The Staff Portal empowers institutional employees to view personal salary slips, check monthly attendance muster logs, "
        "apply for leaves, request short-term advances, update official bank details, and execute operational duties explicitly delegated by their Branch Manager.",
        styles['Body']
    ))

    story.extend(create_screenshot_card(
        'staff_portal.png',
        'Staff Self-Service Terminal, Profile Dossier & Assigned Module Workspace',
        width=470, height=230
    ))

    story.append(Paragraph("6.2 Staff Dossier & Profile Completion (/dashboard/profile)", styles['H2']))
    story.append(Paragraph(
        "When an employee logs in for the first time, they must complete their official profile dossier. "
        "This master document contains: 1) Full Name in English and Gurmukhi, 2) Biometric Device Enrollment ID, 3) Father's Name, "
        "4) Designation and Department, 5) Date of Joining, 6) Bank Account Number and IFSC Code, and 7) Identity Documents (Aadhaar / Voter ID).",
        styles['Body']
    ))

    story.append(Paragraph("6.3 Personal Bank Details & Verification Request (/dashboard/my-bank-details)", styles['H2']))
    story.append(Paragraph(
        "Employees can view their recorded bank account information under <code>/dashboard/my-bank-details</code>. "
        "To prevent payroll diversion fraud, staff cannot edit bank details directly. Instead, they click <b>Request Bank Detail Update</b>, "
        "input new IFSC and Account Number, upload a scanned bank passbook or cancelled cheque, and submit for branch manager authorization.",
        styles['Body']
    ))

    story.append(Paragraph("6.4 Staff Document Repository (/dashboard/staff-documents)", styles['H2']))
    story.append(Paragraph(
        "Staff members can securely upload and review mandatory employment credentials: "
        "Educational Degree Certificates, Appointment Orders, Service Verification Books, and Biometric Consent Forms. "
        "Uploaded documents show real-time verification statuses: <code>Pending</code>, <code>Verified</code>, or <code>Rejected</code> (with audit comments).",
        styles['Body']
    ))

    story.append(PageBreak())

    # =========================================================================
    # CHAPTER 7: EXECUTIVE LEADERSHIP & SECRETARIAT PORTAL
    # =========================================================================
    story.append(Paragraph("CHAPTER 7: EXECUTIVE LEADERSHIP & SECRETARIAT PORTAL", styles['H1']))
    story.append(HRFlowable(width="100%", thickness=1.5, color=PRIMARY, spaceBefore=2, spaceAfter=8))

    story.append(Paragraph("7.1 Secretariat Mandate & High-Level Oversight", styles['H2']))
    story.append(Paragraph(
        "<b>Access Level:</b> Executive Secretary, Honorary President, Executive Committee Trustees (<code>role: executive</code>)<br/>"
        "<b>Navigation Route:</b> <code>/dashboard/executive</code><br/>"
        "<b>Mandate:</b> The Executive Portal provides a dedicated, simplified oversight environment. "
        "Executive users do not enter operational data. Instead, they review pending high-level sanctions, monitor macro financial health, "
        "audit salary bills, approve major capital purchase requisitions (> ₹5,000), and track budget variances across all institutional branches.",
        styles['Body']
    ))

    story.extend(create_screenshot_card(
        'executive_portal.png',
        'Executive Secretariat Approval Console, Audit Queue & Financial Oversight Deck',
        width=470, height=230
    ))

    story.append(Paragraph("7.2 Executive Approval Workflows & Action Controls", styles['H2']))
    story.append(Paragraph(
        "The Executive dashboard categorizes pending items into four dedicated streams: "
        "1) <b>High-Value Purchase Orders:</b> Requisitions exceeding ₹5,000 require executive concurrence before order placement, "
        "2) <b>Institutional Salary Sanctions:</b> Review total payroll commitments and approve disburse releases, "
        "3) <b>Staff Advance Approvals:</b> Sanction long-term loans and festival advance floats, and "
        "4) <b>Special Capital Grants:</b> Monitor utilization certificates submitted by educational trust branches.",
        styles['Body']
    ))

    story.append(Paragraph("<b>Operating Procedure for Executive Approvals:</b>", styles['H3']))
    story.append(Paragraph("1. Navigate to <code>/dashboard/executive?tab=approvals</code>.", styles['Bullet']))
    story.append(Paragraph("2. Select the pending request from the approval list to review full transaction details and supporting files.", styles['Bullet']))
    story.append(Paragraph("3. Enter mandatory Secretariat Remarks in the decision notes field.", styles['Bullet']))
    story.append(Paragraph("4. Click <b>Sanction & Authorize</b> to approve, or click <b>Reject with Remarks</b> to return the request for amendment.", styles['Bullet']))

    story.append(PageBreak())

    # =========================================================================
    # CHAPTER 8: STUDENT SERVICES & PUBLIC PORTALS
    # =========================================================================
    story.append(Paragraph("CHAPTER 8: STUDENT SERVICES, PUBLIC PORTALS & ACADEMIC ACCESS", styles['H1']))
    story.append(HRFlowable(width="100%", thickness=1.5, color=PRIMARY, spaceBefore=2, spaceAfter=8))

    story.append(Paragraph("8.1 Student & Parent Access Portal (/login/student)", styles['H2']))
    story.append(Paragraph(
        "SGPC Ledger includes a dedicated public gateway for enrolled students and parents at educational institutions under SGPC management. "
        "Access requires: 1) Institutional Admission / Roll Number, 2) Date of Birth (YYYY-MM-DD), and 3) Registered Mobile Number OTP.",
        styles['Body']
    ))

    story.append(Paragraph("8.2 Online Student Fee Ledger & Digital Receipts (/dashboard/student)", styles['H2']))
    story.append(Paragraph(
        "Students can inspect their complete academic financial ledger: "
        "Tuition Fees, Computer Lab Dues, Examination Charges, and Concession Waivers. "
        "Students can make direct online payments or download digitally verified fee receipts with official SGPC cryptographic QR codes.",
        styles['Body']
    ))

    story.append(Paragraph("8.3 Academic Services: Timetables, Transit Passes & Certificates", styles['H2']))
    story.append(Paragraph(
        "The student portal incorporates academic convenience features: "
        "• <b>Class Timetable:</b> Real-time weekly lecture schedules and daily teacher substitution alerts, "
        "• <b>Transit Bus Pass:</b> View issued institutional bus route pass and scan QR code for transport conductor validation, "
        "• <b>Digital Diary:</b> Daily subject homework, syllabus progress, and official circular announcements.",
        styles['Body']
    ))

    story.append(PageBreak())

    # =========================================================================
    # CHAPTER 9: DASHBOARD OVERVIEW & NAVIGATION BLUEPRINT
    # =========================================================================
    story.append(Paragraph("CHAPTER 9: DASHBOARD OVERVIEW & NAVIGATION BLUEPRINT", styles['H1']))
    story.append(HRFlowable(width="100%", thickness=1.5, color=PRIMARY, spaceBefore=2, spaceAfter=8))

    story.append(Paragraph("9.1 Master Operational Dashboard (/dashboard)", styles['H2']))
    story.append(Paragraph(
        "Upon successful authentication, authorized staff and administrators land on the primary operational dashboard. "
        "This screen aggregates key performance indicators (KPIs), urgent workflow alerts, and quick action launch pads.",
        styles['Body']
    ))

    story.extend(create_screenshot_card(
        'dashboard_overview.png',
        'Master Financial & Administrative Dashboard Command Center (/dashboard)',
        width=470, height=230
    ))

    story.append(Paragraph("9.2 Primary KPI Cards & Stat Metrics", styles['H2']))
    story.append(build_grid_table(
        ["Dashboard Widget", "Indicator Metric", "Underlying Data Source", "Action Trigger"],
        [
            ["Pending Salaries", "Count & Gross Value (₹)", "Salaries collection status = 'submitted'", "Opens Full Review & Audit desk"],
            ["Advance Applications", "Pending Loan Requests", "Advances collection status = 'Pending'", "Opens Staff Advance Approval queue"],
            ["Leave Sanctions", "Pending Leave Requests", "LeaveRequests status = 'Pending'", "Opens Institutional Leave Register"],
            ["Cash Book Balance", "Net Available Cash (₹)", "Daily voucher inflows minus disbursements", "Launches Day Book & Expense Entry"],
            ["BRS Variance", "Unreconciled Bank Diff (₹)", "Cheques issued but not debited in passbook", "Navigates to Bank Reconciliation Desk"],
            ["Fee Collections", "Current Month Gross (₹)", "Student fee receipts collected", "Opens Student Fee Hub & Cashier Desk"],
        ],
        styles, col_widths=[110, 110, 130, 130]
    ))
    story.append(Spacer(1, 8))

    story.append(Paragraph("9.3 Immersive Full-Screen Mode & Global Utilities", styles['H2']))
    story.append(Paragraph(
        "To maximize desktop screen efficiency during intensive accounting sessions, the top header includes an <b>Immersive Mode</b> toggle. "
        "Activating full-screen collapses the sidebar and header chrome, allowing wide tables (such as BRS grids and 31-day salary musters) to expand edge-to-edge.",
        styles['Body']
    ))

    story.append(PageBreak())

    # =========================================================================
    # CHAPTER 10: SUPER ADMIN INFRASTRUCTURE & GOVERNANCE CENTRE
    # =========================================================================
    story.append(Paragraph("CHAPTER 10: SUPER ADMIN INFRASTRUCTURE & GOVERNANCE CENTRE", styles['H1']))
    story.append(HRFlowable(width="100%", thickness=1.5, color=PRIMARY, spaceBefore=2, spaceAfter=8))

    story.append(Paragraph("10.1 Root Governance Mandate & ERP Operational Isolation", styles['H2']))
    story.append(Paragraph(
        "<b>Access Level:</b> Root Infrastructure Administrator / Lead Systems Architect (<code>role: super-admin</code>)<br/>"
        "<b>Navigation Route:</b> <code>/dashboard/super-admin</code><br/>"
        "<b>Mandate:</b> Super Admin operates strictly at the governance and cloud infrastructure tier. "
        "To uphold the statutory separation of powers, Super Admins are <b>isolated from operational accounting entries</b>—they cannot create vouchers, "
        "edit salary amounts, or issue fee concessions. Their mandate is focused on system availability, security, disaster recovery, and gateway integrity.",
        styles['Body']
    ))

    story.append(Paragraph("10.2 Governance Functional Tabs in Super Admin Command Deck", styles['H2']))
    story.append(build_grid_table(
        ["Tab Identifier", "Governance Module", "System Purpose & Capabilities"],
        [
            ["smtp_super_control", "SMTP Email Gateway", "Configure enterprise Gmail / SMTP gateway credentials and test live dispatch"],
            ["workflow_management", "Approval Flow Matrix", "Define multi-level sanction chains (Staff → Branch Manager → Central Auditor → Executive)"],
            ["root_engine", "System Engine Health", "Inspect Node.js process health, memory usage, build version, and cache invalidation"],
            ["branches", "Branch Hub Directory", "Register new SGPC institutions, assign unique branchCodes, and set initial tenant quotas"],
            ["role_matrix", "Global Role Permissions", "Define foundational role defaults across Admin, Branch, Executive, and User presets"],
            ["auth", "Dual-Key 2FA Policies", "Enforce mandatory Google Authenticator / SMS 2FA across institutional administrative accounts"],
            ["ip_tracking", "Terminal Authorization", "Whitelist institutional static IP addresses and authorized biometric device endpoints"],
            ["activity_trail", "Immutable Audit Log", "Inspect chronological cryptographic audit logs of all user actions across the platform"],
            ["database", "Firestore Cluster Health", "Monitor read/write operations, indexing performance, and document storage limits"],
            ["disaster_recovery", "Automated Cloud Backups", "Trigger manual encrypted database JSON snapshots and manage recovery points"],
        ],
        styles, col_widths=[120, 130, 230]
    ))
    story.append(Spacer(1, 8))

    story.append(Paragraph("10.3 SMTP Gateway Cloud Synchronization", styles['H2']))
    story.append(Paragraph(
        "Under <code>/dashboard/super-admin?tab=smtp_super_control</code>, administrators configure the institutional mail server credentials "
        "(Gmail App Password, SMTP Host <code>smtp.gmail.com</code>, Port 465 SSL). Credentials are encrypted and synchronized into "
        "Firestore <code>system_settings/email_gateway</code>, powering all automated verification OTPs, approval alerts, and digital payslips.",
        styles['Body']
    ))

    story.append(PageBreak())
