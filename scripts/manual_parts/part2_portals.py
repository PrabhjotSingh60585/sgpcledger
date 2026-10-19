"""
SGPC Ledger Enterprise User Operations Manual - Part 2: Chapters 1 to 5
Covers:
- Chapter 1: Official Institutional Framework & Legal Authority
- Chapter 2: System Architecture, Data Isolation & Multi-Tenancy
- Chapter 3: Universal Authentication, Multi-Portal Gateways & 2FA
- Chapter 4: Central Administrative Directorate Portal
- Chapter 5: Branch Institutional Portal & Governance Bench
"""
import os
from reportlab.platypus import Paragraph, Spacer, PageBreak, HRFlowable, Table, TableStyle
from reportlab.lib import colors
from manual_parts.part1_setup import (
    PRIMARY, SECONDARY, ACCENT, MUTED, BG_LIGHT, BORDER_LIGHT,
    create_screenshot_card, build_callout, build_kv_table, build_grid_table
)

def add_chapters_1_to_5(story, styles):
    # =========================================================================
    # CHAPTER 1: OFFICIAL INSTITUTIONAL FRAMEWORK & LEGAL AUTHORITY
    # =========================================================================
    story.append(Paragraph("CHAPTER 1: OFFICIAL INSTITUTIONAL FRAMEWORK & LEGAL AUTHORITY", styles['H1']))
    story.append(HRFlowable(width="100%", thickness=1.5, color=PRIMARY, spaceBefore=2, spaceAfter=8))

    story.append(Paragraph("1.1 Preamble and Institutional Mandate", styles['H2']))
    story.append(Paragraph(
        "The <b>Shiromani Gurdwara Parbandhak Committee (SGPC)</b>, established under the Sikh Gurdwaras Act of 1925, "
        "operates as the apex statutory authority responsible for the administration, spiritual sanctity, educational enhancement, "
        "and fiscal stewardship of historic Gurdwaras, degree colleges, technical schools, hospitals, and charitable trusts across India. "
        "The Directorate of Audit & Accounts at Sri Amritsar Sahib administers thousands of financial transactions, payroll disbursements, "
        "student fee collections, asset transfers, and capital grants every business day.",
        styles['Body']
    ))
    story.append(Paragraph(
        "<b>SGPC Ledger</b> (also recognized across institutional technical records as <i>LedgerLink</i>) constitutes the centralized, "
        "multi-tenant Enterprise Resource Planning (ERP) platform developed specifically to modernize, secure, and unify accounting operations. "
        "It establishes complete digital transparency from local branch counters to central directorate auditor desks.",
        styles['Body']
    ))

    story.append(Paragraph("1.2 Purpose, Scope, and Enterprise Applicability", styles['H2']))
    story.append(Paragraph(
        "This Enterprise User Operations Manual serves as the definitive reference document for all authorized personnel who interact with "
        "the SGPC Ledger software suite. The scope covers five dedicated portals, forty-five specialized functional modules, three-tier "
        "role-based security boundaries, automated biometric device integration, and statutory audit workflows.",
        styles['Body']
    ))

    story.append(build_callout(
        "<b>LEGAL & COMPLIANCE MANDATE:</b> All entries posted into SGPC Ledger are cryptographically tied to the authenticated user's "
        "system UID, branch identifier, IP address, and timestamp. False certification of attendance, unauthorized fee concessions, or "
        "unapproved cash disbursements constitute statutory violations subject to disciplinary inquiry by the SGPC Executive Committee.",
        bg_color="#fef3c7", border_color="#f59e0b", styles=styles
    ))
    story.append(Spacer(1, 8))

    story.append(Paragraph("1.3 Target Audience and Reading Guide", styles['H2']))
    story.append(build_grid_table(
        ["Institutional Role", "Primary Responsibilities", "Key Relevant Sections in Manual"],
        [
            ["Super Admin", "Cloud infrastructure, root database engines, disaster recovery, global 2FA policies", "Chapter 3, 10, 21, 23, 24"],
            ["Central Admin / Internal Auditor", "Directorate payroll approvals, branch ceilings, BRS audits, procurement sanctions", "Chapter 4, 11, 14, 15, 17, 19"],
            ["Branch Manager / Principal", "Local branch oversight, staff duty delegation, cash book submission, student records", "Chapter 5, 11, 12, 13, 14, 16"],
            ["Staff Member / Teacher / Clerk", "Daily attendance punching, draft salary entries, fee collection, advance requests", "Chapter 6, 11, 12, 13, 16, 20"],
            ["Executive Secretary / President", "High-value procurement sanctions (> ₹5,000), budget variance audits, resolutions", "Chapter 7, 14, 15, 18, 19"],
            ["Student / Parent", "Online fee payment receipts, class timetables, bus passes, digital homework diary", "Chapter 8, 13, 16"],
        ],
        styles, col_widths=[110, 230, 140]
    ))

    story.append(PageBreak())

    # =========================================================================
    # CHAPTER 2: SYSTEM ARCHITECTURE & DATA ISOLATION
    # =========================================================================
    story.append(Paragraph("CHAPTER 2: SYSTEM ARCHITECTURE & MULTI-TENANT ISOLATION", styles['H1']))
    story.append(HRFlowable(width="100%", thickness=1.5, color=PRIMARY, spaceBefore=2, spaceAfter=8))

    story.append(Paragraph("2.1 Hybrid Cloud and Progressive Offline Architecture", styles['H2']))
    story.append(Paragraph(
        "SGPC Ledger is architected using a modern full-stack enterprise framework comprising <b>Next.js 15 (React 19 App Router)</b>, "
        "<b>Google Cloud Firebase / Firestore</b> real-time database clusters, and <b>Node.js Server Actions</b>. "
        "Because educational and rural institutional branches frequently encounter intermittent connectivity, the application incorporates "
        "an intelligent offline caching layer utilizing browser IndexedDB, LocalStorage session seals, and service worker caching.",
        styles['Body']
    ))

    story.append(Paragraph("2.2 Multi-Tenant Partitioning and Strict Branch Isolation", styles['H2']))
    story.append(Paragraph(
        "A foundational principle of SGPC Ledger is <b>Zero-Trust Multi-Tenancy</b>. The database implements cryptographic row-level and "
        "document-level security rules in <code>firestore.rules</code>:",
        styles['Body']
    ))
    story.append(Paragraph("• <b>Branch Namespace Isolation:</b> Every branch operates inside its dedicated tenant partition identified by its unique <code>branchId</code> (e.g. <code>babaajapalsingh@gmail.com</code>). Branch managers and clerks can only execute queries bounded by their assigned branch identifier.", styles['Bullet']))
    story.append(Paragraph("• <b>Central Directorate View:</b> Central Administrators hold elevated institutional credentials permitting cross-branch consolidated querying, historical comparative benchmarking, and aggregate balance sheet generation.", styles['Bullet']))
    story.append(Paragraph("• <b>Personnel Dossier Isolation:</b> Individual staff members can never inspect peer salary documents, personal loans, or disciplinary remarks; their read ceiling is restricted strictly to their self-service dossier.", styles['Bullet']))

    story.append(Paragraph("2.3 Hardware Biometric and Desktop Integration", styles['H2']))
    story.append(Paragraph(
        "For field operations, SGPC Ledger provides cross-platform desktop integration via Electron and mobile execution via Capacitor Android. "
        "Biometric devices connect either via local network TCP/IP sockets or synchronize into a local MySQL instance (port 3306) which an automated "
        "background sync worker periodically pushes to the Firestore cloud.",
        styles['Body']
    ))

    story.append(PageBreak())

    # =========================================================================
    # CHAPTER 3: UNIVERSAL AUTHENTICATION & LOGIN PORTALS
    # =========================================================================
    story.append(Paragraph("CHAPTER 3: UNIVERSAL AUTHENTICATION & MULTI-PORTAL GATEWAYS", styles['H1']))
    story.append(HRFlowable(width="100%", thickness=1.5, color=PRIMARY, spaceBefore=2, spaceAfter=8))

    story.append(Paragraph("3.1 Master Portal Selector (/login)", styles['H2']))
    story.append(Paragraph(
        "When navigating to the institutional entrance at <code>/login</code>, users are presented with a role-aware multi-portal selector. "
        "The system explicitly isolates authentication gateways to prevent role confusion and eliminate privilege escalation risks.",
        styles['Body']
    ))

    story.extend(create_screenshot_card(
        'portal_selection.png',
        'Universal Multi-Portal Gateway Selection Console (/login)',
        width=470, height=230
    ))

    story.append(build_grid_table(
        ["Portal Name", "Target URL Route", "Target User Role", "Authentication Mechanism"],
        [
            ["Central Admin Portal", "/login/admin", "Internal Auditor / Directorate", "Email + Institutional Password + 2FA"],
            ["Branch Hub Portal", "/login/branch", "Branch Manager / Principal", "Branch User ID + Password + Branch Match"],
            ["Staff Self-Service", "/login/staff", "Teachers, Clerks, Peons, Drivers", "Employee ID / Email + Verification Code"],
            ["Executive Login", "/login/executive", "Secretary, President, Trustee", "Executive Credentials + PIN Verification"],
            ["Student / Parent Services", "/login/student", "Enrolled Students / Parents", "Roll Number / Admission No + Date of Birth"],
            ["Super Admin Command Centre", "/login/super-admin", "Lead Systems Architect", "Dual-Key 2FA + IP/Terminal Whitelist"],
        ],
        styles, col_widths=[110, 110, 120, 140]
    ))
    story.append(Spacer(1, 8))

    story.append(Paragraph("3.2 Staff Registration, Verification Codes & Dossier Mapping", styles['H2']))
    story.append(Paragraph(
        "Staff self-registration is governed by a strict two-stage cryptographic binding process to prevent fraudulent account creation: "
        "1) The employee submits their official email, desired password, and biometric employee code at <code>/login/staff</code>, "
        "2) The application checks whether a matching <b>Staff Dossier</b> exists in the institution database. If verified, an OTP verification code "
        "is dispatched via the SGPC SMTP Email Gateway, and 3) Upon code confirmation at <code>/verify</code>, the system permanently binds the Firebase Auth UID "
        "to the employee master document.",
        styles['Body']
    ))

    story.extend(create_screenshot_card(
        'staff_signup_verify.png',
        'Staff Signup Verification and Biometric Dossier Binding Interface (/verify)',
        width=470, height=230
    ))

    story.append(PageBreak())

    # =========================================================================
    # CHAPTER 4: CENTRAL ADMINISTRATIVE DIRECTORATE PORTAL
    # =========================================================================
    story.append(Paragraph("CHAPTER 4: CENTRAL ADMINISTRATIVE DIRECTORATE PORTAL", styles['H1']))
    story.append(HRFlowable(width="100%", thickness=1.5, color=PRIMARY, spaceBefore=2, spaceAfter=8))

    story.append(Paragraph("4.1 Administrative Mandate & Executive Privileges", styles['H2']))
    story.append(Paragraph(
        "<b>Access Level:</b> Central Administrator / Internal Audit Directorate (<code>role: admin</code>)<br/>"
        "<b>Navigation Route:</b> <code>/dashboard</code> (Admin Context: <code>iadesgpc@gmail.com</code>)<br/>"
        "<b>Mandate:</b> The Central Admin Portal serves as the institutional supreme control deck. Administrators review monthly branch salary bills, "
        "audit advance requests, enforce branch permission ceilings, review procurement orders over financial thresholds, and execute consolidated audits.",
        styles['Body']
    ))

    story.extend(create_screenshot_card(
        'admin_portal.png',
        'Central Admin Directorate Overview & Institutional KPI Command Deck',
        width=470, height=230
    ))

    story.append(Paragraph("4.2 Administrative Navigation Structure", styles['H2']))
    story.append(Paragraph(
        "The Central Administrator sidebar features comprehensive access across all functional domains: "
        "Human Resources (Salary, Pending Salaries, Leaves, User Access, Staff Data), "
        "Procurement & Store (Purchases, Inventory, Fixed Assets), "
        "Finance & Accounts (Chart of Accounts, Day Book, Journal Vouchers, Banking, BRS, Advances, Fees, Budgets, Grants), "
        "Academics (Timetable, Diary, ID Cards, Certificates), and "
        "Administration (DAK Dispatch, Workflows, Internal Audit Hub, Reports, System Settings).",
        styles['Body']
    ))

    story.append(Paragraph("4.3 User & Permission Bench (/dashboard/user-management)", styles['H2']))
    story.append(Paragraph(
        "From the User Management console, Central Administrators can create new branch accounts, onboard employees, assign institutional roles, "
        "and establish the <b>Admin Branch Ceiling</b>.",
        styles['Body']
    ))

    story.extend(create_screenshot_card(
        'user_management.png',
        'User Management Directory & Role Permissions Assignment Bench',
        width=470, height=230
    ))

    story.append(Paragraph("<b>Step-by-Step Procedure for Onboarding a Branch User:</b>", styles['H3']))
    story.append(Paragraph("1. Open <code>/dashboard/user-management</code> and click the <b>Onboard User</b> tab.", styles['Bullet']))
    story.append(Paragraph("2. Select Account Type: <code>Branch Hub In-Charge</code>.", styles['Bullet']))
    story.append(Paragraph("3. Input Official Branch Email, Branch Name, Location District, and Default Contact Number.", styles['Bullet']))
    story.append(Paragraph("4. Assign the base role preset (Branch Manager).", styles['Bullet']))
    story.append(Paragraph("5. Click <b>Generate Account Credentials</b>. An activation email with temporary password is sent via the automated SMTP gateway.", styles['Bullet']))

    story.append(PageBreak())

    # =========================================================================
    # CHAPTER 5: BRANCH INSTITUTIONAL PORTAL & GOVERNANCE BENCH
    # =========================================================================
    story.append(Paragraph("CHAPTER 5: BRANCH INSTITUTIONAL PORTAL & GOVERNANCE BENCH", styles['H1']))
    story.append(HRFlowable(width="100%", thickness=1.5, color=PRIMARY, spaceBefore=2, spaceAfter=8))

    story.append(Paragraph("5.1 Branch Operational Scope & Tenant Controls", styles['H2']))
    story.append(Paragraph(
        "<b>Access Level:</b> Branch Manager / College Principal / Trust In-Charge (<code>role: branch</code>)<br/>"
        "<b>Navigation Route:</b> <code>/dashboard</code> (Branch Context: <code>babaajapalsingh@gmail.com</code>)<br/>"
        "<b>Mandate:</b> Branch Managers oversee day-to-day institutional execution within their assigned branch. "
        "They manage local staff, assign operational duties, monitor student attendance and fees, disburse local cash vouchers, and submit monthly payroll bills.",
        styles['Body']
    ))

    story.extend(create_screenshot_card(
        'branch_portal.png',
        'Branch Institutional Operations Hub & Local Workflow Workbench',
        width=470, height=230
    ))

    story.append(Paragraph("5.2 Admin Ceiling vs. Branch Delegation Matrix", styles['H2']))
    story.append(Paragraph(
        "A key security innovation in SGPC Ledger is the two-tiered permission boundary: "
        "1) <b>Admin Ceiling:</b> The Central Admin defines the maximum allowed operations (Read, Write, Edit) for the branch across each module. "
        "2) <b>Branch Delegation:</b> The Branch Manager can assign permissions to local staff (teachers, clerks) up to—but never exceeding—the Admin Ceiling.",
        styles['Body']
    ))

    story.append(build_grid_table(
        ["Module Name", "Admin Ceiling (Max Allowed)", "Branch Delegation (Clerk)", "Resulting Effective Permission"],
        [
            ["Salary Ledger", "Read: YES, Write: YES, Edit: YES", "Read: YES, Write: YES, Edit: NO", "Clerk can draft salary; cannot edit after submission"],
            ["Staff Advances", "Read: YES, Write: YES, Edit: YES", "Read: YES, Write: NO, Edit: NO", "Clerk can only view advance ledger"],
            ["Budget Allocations", "Read: YES, Write: NO, Edit: NO", "Read: YES, Write: YES, Edit: YES", "LOCKED: Cannot write/edit because Admin revoked it"],
            ["Fee Counter", "Read: YES, Write: YES, Edit: NO", "Read: YES, Write: YES, Edit: NO", "Clerk can collect fees and issue receipts"],
            ["BRS Reconciliation", "Read: YES, Write: YES, Edit: YES", "Read: NO, Write: NO, Edit: NO", "Module completely hidden from clerk sidebar"],
        ],
        styles, col_widths=[100, 130, 120, 130]
    ))
    story.append(Spacer(1, 8))

    story.append(Paragraph("5.3 Staff Dossier Linking (Biometric & Staff ID Binding)", styles['H2']))
    story.append(Paragraph(
        "To guarantee that payroll calculations reference authenticated personnel data, branch managers must match every staff user account "
        "to an authoritative <b>Employee Dossier</b>. This is performed via <code>/dashboard/user-management</code> under the User Directory tab "
        "using the 'Match Staff ID' action button.",
        styles['Body']
    ))
    story.append(PageBreak())
