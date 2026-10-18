"""
Generate Complete Enterprise User Manual PDF for SGPC Institutional Financial Ledger (SGPC Ledger).
Covers all 5 Roles, 40+ Modules, Permissions Matrix, Workflow Hierarchies, and Operational Steps.
"""
import os
import sys
from reportlab.lib.pagesizes import letter
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import inch
from reportlab.platypus import (
    Image,
    SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak, KeepTogether, HRFlowable
)
from reportlab.pdfgen import canvas

class NumberedCanvas(canvas.Canvas):
    """
    Two-pass canvas to dynamically compute and print total page numbers: 'Page X of Y'
    along with running headers and running footers.
    """
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self._saved_page_states = []

    def showPage(self):
        self._saved_page_states.append(dict(self.__dict__))
        self._startPage()

    def save(self):
        num_pages = len(self._saved_page_states)
        for state in self._saved_page_states:
            self.__dict__.update(state)
            self.draw_header_footer(num_pages)
            super().showPage()
        super().save()

    def draw_header_footer(self, page_count):
        if self._pageNumber == 1:
            # Suppress header and footer on cover page
            return

        self.saveState()
        self.setFont("Helvetica-Bold", 8)
        self.setFillColor(colors.HexColor("#0f172a")) # Slate 900

        # Running Header
        self.drawString(54, letter[1] - 36, "SGPC LEDGER")
        self.setFont("Helvetica", 8)
        self.setFillColor(colors.HexColor("#64748b")) # Slate 500
        self.drawRightString(letter[0] - 54, letter[1] - 36, "OFFICIAL SYSTEM USER MANUAL & OPERATIONS GUIDE")

        self.setStrokeColor(colors.HexColor("#cbd5e1")) # Slate 300
        self.setLineWidth(0.75)
        self.line(54, letter[1] - 42, letter[0] - 54, letter[1] - 42)

        # Running Footer
        self.line(54, 45, letter[0] - 54, 45)
        self.setFont("Helvetica", 8)
        self.setFillColor(colors.HexColor("#64748b"))
        self.drawString(54, 32, "Confidential — For Authorized Institutional Personnel Only | SGPC Audit & Accounts Directorate")
        page_str = f"Page {self._pageNumber} of {page_count}"
        self.drawRightString(letter[0] - 54, 32, page_str)
        self.restoreState()



def create_screenshot_card(img_filename, caption_text, width=480, height=270):
    """Creates a beautifully styled ReportLab flowable card containing a screenshot image and caption."""
    ss_dir = os.path.join(os.getcwd(), 'docs', 'user-manual', 'screenshots')
    img_path = os.path.join(ss_dir, img_filename)
    elements = []
    if os.path.exists(img_path):
        elements.append(Image(img_path, width=width, height=height))
        elements.append(Spacer(1, 4))
        elements.append(Paragraph(f"<b>Figure:</b> {caption_text}", ParagraphStyle('ImgCaption', fontName='Helvetica-Oblique', fontSize=8, leading=11, textColor=colors.HexColor("#475569"), alignment=1)))
        elements.append(Spacer(1, 10))
    return elements

def build_manual_pdf(output_path):
    doc = SimpleDocTemplate(
        output_path,
        pagesize=letter,
        leftMargin=54,
        rightMargin=54,
        topMargin=54,
        bottomMargin=54
    )

    styles = getSampleStyleSheet()

    # Custom Color Palette
    PRIMARY = colors.HexColor("#0f172a")    # Deep Navy / Slate 900
    SECONDARY = colors.HexColor("#1e3a8a")  # Deep Blue
    ACCENT = colors.HexColor("#d97706")     # Amber 600
    SUCCESS = colors.HexColor("#166534")    # Green 800
    MUTED = colors.HexColor("#475569")      # Slate 600
    BG_LIGHT = colors.HexColor("#f8fafc")   # Slate 50
    BORDER_LIGHT = colors.HexColor("#e2e8f0")

    # Typography Styles
    title_style = ParagraphStyle(
        'CoverTitle',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=26,
        leading=32,
        textColor=PRIMARY,
        alignment=1, # Center
        spaceAfter=15
    )
    subtitle_style = ParagraphStyle(
        'CoverSubtitle',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=13,
        leading=18,
        textColor=SECONDARY,
        alignment=1,
        spaceAfter=25
    )
    h1_style = ParagraphStyle(
        'Heading1_Custom',
        parent=styles['Heading1'],
        fontName='Helvetica-Bold',
        fontSize=16,
        leading=20,
        textColor=PRIMARY,
        spaceBefore=18,
        spaceAfter=10,
        keepWithNext=True
    )
    h2_style = ParagraphStyle(
        'Heading2_Custom',
        parent=styles['Heading2'],
        fontName='Helvetica-Bold',
        fontSize=12,
        leading=16,
        textColor=SECONDARY,
        spaceBefore=14,
        spaceAfter=6,
        keepWithNext=True
    )
    h3_style = ParagraphStyle(
        'Heading3_Custom',
        parent=styles['Heading3'],
        fontName='Helvetica-Bold',
        fontSize=10,
        leading=14,
        textColor=ACCENT,
        spaceBefore=8,
        spaceAfter=4,
        keepWithNext=True
    )
    body_style = ParagraphStyle(
        'Body_Custom',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=9,
        leading=13.5,
        textColor=colors.HexColor("#1e293b"),
        spaceAfter=6
    )
    bullet_style = ParagraphStyle(
        'Bullet_Custom',
        parent=body_style,
        leftIndent=15,
        firstLineIndent=-10,
        spaceAfter=3
    )
    table_cell = ParagraphStyle(
        'TableCell',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=8,
        leading=11,
        textColor=colors.HexColor("#1e293b")
    )
    table_cell_bold = ParagraphStyle(
        'TableCellBold',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=8,
        leading=11,
        textColor=PRIMARY
    )
    callout_text = ParagraphStyle(
        'CalloutText',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=8.5,
        leading=12.5,
        textColor=colors.HexColor("#0f172a")
    )

    story = []

    # =========================================================================
    # 1. COVER PAGE
    # =========================================================================
    logo_path = os.path.join(os.getcwd(), 'public', 'sgpc-3d-logo.png')
    if os.path.exists(logo_path):
        try:
            story.append(Spacer(1, 10))
            story.append(Image(logo_path, width=70, height=70))
            story.append(Spacer(1, 12))
        except Exception:
            story.append(Spacer(1, 30))
    else:
        story.append(Spacer(1, 30))

    story.append(Paragraph("SHIROMANI PARBANDHAK COMMITTEE", ParagraphStyle('InstHeader', parent=styles['Normal'], fontName='Helvetica-Bold', fontSize=12, leading=16, textColor=ACCENT, alignment=1, spaceAfter=6)))
    story.append(Paragraph("SGPC LEDGER", title_style))
    story.append(Paragraph("Official Enterprise Institutional ERP & User Manual<br/><b>All Portals, Modules, Approval Hierarchies & Visual UI Guides</b>", subtitle_style))
    story.append(HRFlowable(width="85%", thickness=2, color=ACCENT, spaceBefore=8, spaceAfter=20))

    meta_table_data = [
        [Paragraph("<b>Application Name:</b>", table_cell), Paragraph("SGPC Ledger (Institutional ERP)", table_cell)],
        [Paragraph("<b>Lead Developer:</b>", table_cell), Paragraph("<b>Prabhjot Singh</b> (Lead Systems Architect)", table_cell)],
        [Paragraph("<b>Document Version:</b>", table_cell), Paragraph("v2.5.0-Enterprise (Production Release)", table_cell)],
        [Paragraph("<b>Verification Level:</b>", table_cell), Paragraph("100% Codebase-Verified (Next.js 15 App Router + Firebase Engine)", table_cell)],
        [Paragraph("<b>Governance Model:</b>", table_cell), Paragraph("Strict 3-Tier Hierarchy: Admin → Branch Hub → Staff Dossier", table_cell)],
        [Paragraph("<b>Target Audience:</b>", table_cell), Paragraph("Super Admins, Directorate Auditors, Branch Managers, Accounts & Faculty Staff", table_cell)],
        [Paragraph("<b>Publication Date:</b>", table_cell), Paragraph("October 2026", table_cell)],
        [Paragraph("<b>Security Classification:</b>", table_cell), Paragraph("Institutional Confidential — SGPC Audit Directorate", table_cell)],
    ]
    meta_table = Table(meta_table_data, colWidths=[150, 320])
    meta_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,-1), BG_LIGHT),
        ('BOX', (0,0), (-1,-1), 1, BORDER_LIGHT),
        ('INNERGRID', (0,0), (-1,-1), 0.5, BORDER_LIGHT),
        ('TOPPADDING', (0,0), (-1,-1), 6),
        ('BOTTOMPADDING', (0,0), (-1,-1), 6),
        ('LEFTPADDING', (0,0), (-1,-1), 12),
        ('RIGHTPADDING', (0,0), (-1,-1), 12),
    ]))
    story.append(meta_table)

    story.append(Spacer(1, 50))
    notice_text = "<b>LEGAL & COMPLIANCE NOTICE:</b> This official system user manual reflects the exact implemented state of the SGPC Ledger Enterprise software. No unauthorized copying, reverse engineering, or external circulation is permitted. Every action taken inside the portal is stamped with an immutable cryptographic audit trail."
    notice_table = Table([[Paragraph(notice_text, callout_text)]], colWidths=[480])
    notice_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,-1), colors.HexColor("#fef3c7")), # Amber 100
        ('BOX', (0,0), (-1,-1), 1, colors.HexColor("#f59e0b")),     # Amber 500
        ('TOPPADDING', (0,0), (-1,-1), 8),
        ('BOTTOMPADDING', (0,0), (-1,-1), 8),
        ('LEFTPADDING', (0,0), (-1,-1), 12),
        ('RIGHTPADDING', (0,0), (-1,-1), 12),
    ]))
    story.append(notice_table)

    story.append(PageBreak())

    # =========================================================================
    # 2. TABLE OF CONTENTS
    # =========================================================================
    story.append(Paragraph("TABLE OF CONTENTS", h1_style))
    story.append(HRFlowable(width="100%", thickness=1, color=PRIMARY, spaceBefore=4, spaceAfter=12))

    toc_items = [
        ("Chapter 1: System Overview & Architecture", "Executive summary, system stack, database entities, security."),
        ("Chapter 2: User Roles, Governance & Permission Matrix", "Hierarchy (Admin → Branch → Staff), boundary clamping, matrix."),
        ("Chapter 3: Portal Entry Points, Authentication & 2FA OTP", "Login flows, password resets, biometric keys, Google SMTP."),
        ("Chapter 4: Super Admin Portal & System Overlord Desk", "Root workflows, branch overlord, DB console, FYE rollover."),
        ("Chapter 5: Central Admin Directorate Portal", "Branch creation, permission ceilings, user directory, salary audit."),
        ("Chapter 6: Branch Hub Portal & Governance Bench", "Branch dashboard, staff delegation, roster dossiers, branch review."),
        ("Chapter 7: Staff Dossier & Operational Portal", "Staff login, duty clearance, task execution, pending queues."),
        ("Chapter 8: Executive Oversight Portal", "Cross-branch review, read-only audit queues, escalation procedures."),
        ("Chapter 9: Salary & Payroll Computation Engine", "Biometric punch logs, pay scales, salary ledger, arrears, payslips."),
        ("Chapter 10: Finance, Banking & Treasury Desk", "Advances, cheque registry, passbooks, BRS bank reconciliation."),
        ("Chapter 11: Bills, Purchases & Expenditure Workflow", "Bill creation, 3-way matching, store inventory, sanction desks."),
        ("Chapter 12: Fee Hub, Student Records & Online Payments", "Fee structures, concessions, online payment gateways, class ledger."),
        ("Chapter 13: Academics, Timetable & Digital Diary", "Workload tracker, teacher substitution, digital diary, ID cards, bus passes."),
        ("Chapter 14: Institutional Certificates Generator", "Template creator, bonafide/transfer certificates, issuance reports."),
        ("Chapter 15: General Administration, Fleet & DAK", "Dispatch/dak register, grievance hub, and fleet maintenance administration."),
        ("Chapter 16: Mandatory Approval Workflow & State Transitions", "Staff Draft → Branch Verification → Admin Sanction."),
        ("Chapter 17: Reports, Audit Trails & Internal Verification", "Internal audit hub, pending salaries, consolidated balance sheets."),
        ("Chapter 18: Troubleshooting Guide & Diagnostics", "Login errors, missing slides, permission inheritance failures, fixes."),
        ("Chapter 19: Security, Data Isolation & Backup Protocols", "Branch data isolation, fail-closed access, backup recovery."),
        ("Chapter 20: Glossary of Institutional Terminology", "Official definitions of SGPC ledger concepts, ceilings, and muster terms."),
        ("Chapter 21: Appendix — Full Module & Route Inventory", "Complete inventory of all 45 routes and database models."),
    ]

    toc_data = []
    for num, (title, desc) in enumerate(toc_items, start=1):
        toc_data.append([
            Paragraph(f"<b>{title}</b>", table_cell_bold),
            Paragraph(desc, table_cell)
        ])

    toc_table = Table(toc_data, colWidths=[200, 280])
    toc_table.setStyle(TableStyle([
        ('BOX', (0,0), (-1,-1), 0.5, BORDER_LIGHT),
        ('INNERGRID', (0,0), (-1,-1), 0.5, BORDER_LIGHT),
        ('TOPPADDING', (0,0), (-1,-1), 4),
        ('BOTTOMPADDING', (0,0), (-1,-1), 4),
        ('LEFTPADDING', (0,0), (-1,-1), 6),
        ('RIGHTPADDING', (0,0), (-1,-1), 6),
    ]))
    story.append(toc_table)

    story.append(PageBreak())

    # =========================================================================
    # CHAPTER 1: SYSTEM OVERVIEW & ARCHITECTURE
    # =========================================================================
    story.append(Paragraph("CHAPTER 1: SYSTEM OVERVIEW & ARCHITECTURE", h1_style))
    story.append(HRFlowable(width="100%", thickness=1, color=PRIMARY, spaceBefore=2, spaceAfter=10))

    story.append(Paragraph("1.1 Purpose of the Platform", h2_style))
    story.append(Paragraph(
        "The <b>SGPC Ledger</b> is a centralized, cloud-native Enterprise Resource Planning (ERP) platform engineered for institutional governance, multi-branch financial accounting, automated payroll and biometric attendance tracking, student fee collection, academic administration, asset procurement, and multi-tier audit sanctioning across all SGPC-administered institutions, colleges, schools, and educational trusts.",
        body_style
    ))

    story.append(Paragraph("1.2 Enterprise Technology Stack", h2_style))
    story.append(Paragraph(
        "The application is engineered on modern web and enterprise cloud standards:",
        body_style
    ))
    story.append(Paragraph("• <b>Frontend Architecture:</b> Next.js 15 App Router with React 19, TypeScript, Tailwind CSS, Lucide Icons, and Radix UI accessible component primitives.", bullet_style))
    story.append(Paragraph("• <b>Application Database:</b> Google Cloud Firestore (NoSQL Document Store) with real-time snapshot synchronization, offline indexing, and optimistic updates.", bullet_style))
    story.append(Paragraph("• <b>Server & Security Layer:</b> Next.js Server Actions and secure API Route Handlers with Firebase Admin SDK, JWT bearer verification, and granular role enforcement.", bullet_style))
    story.append(Paragraph("• <b>Authentication Gateway:</b> Firebase Auth supporting Multi-Factor Authentication (MFA), 2FA Email OTP Verification, and Biometric API Key interfaces.", bullet_style))
    story.append(Paragraph("• <b>Communications & SMTP:</b> Native Google Gmail SMTP Gateway integration for direct, authenticated dispatch of credentials, payslips, and rejection notices.", bullet_style))
    story.append(Paragraph("• <b>Reporting & Data Export:</b> Client and server-side PDF generation, XLSX dynamic spreadsheet builders, and standard institutional print letterheads.", bullet_style))

    story.append(Paragraph("1.3 Core Data Models & Entities", h2_style))
    story.append(Paragraph(
        "SGPC Ledger utilizes a strict relational document topology in Cloud Firestore. The primary collections include: "
        "<code>users</code> (Identity & security tokens), <code>branches</code> (Branch master records), <code>employees</code> (Authoritative Staff Dossiers and biometric mappings), "
        "<code>salaries</code> (Monthly payroll computations), <code>advances</code> (Loan records), <code>expenses</code> and <code>bills</code> (Procurement vouchers), "
        "<code>parties</code> (Vendor ledgers), <code>students</code> & <code>student_receipts</code> (Fee ledgers), and <code>system_settings</code> (Global boundaries, OTPs, and feature toggles).",
        body_style
    ))

    story.append(PageBreak())

    # =========================================================================
    # CHAPTER 2: USER ROLES, GOVERNANCE & PERMISSION MATRIX
    # =========================================================================
    story.append(Paragraph("CHAPTER 2: USER ROLES, GOVERNANCE & PERMISSION MATRIX", h1_style))
    story.append(HRFlowable(width="100%", thickness=1, color=PRIMARY, spaceBefore=2, spaceAfter=10))

    story.append(Paragraph("2.1 The Strict 3-Tier Authority Hierarchy", h2_style))
    story.append(Paragraph(
        "The system enforces a non-negotiable governance chain across all operations: <b>Admin → Branch Hub → Staff Member</b>.",
        body_style
    ))

    hierarchy_data = [
        [Paragraph("<b>Authority Tier</b>", table_cell_bold), Paragraph("<b>Role Designation</b>", table_cell_bold), Paragraph("<b>Governance & Enforcement Scope</b>", table_cell_bold)],
        [Paragraph("Tier 1 (Root)", table_cell), Paragraph("<b>Super Admin</b>", table_cell), Paragraph("Global emergency recovery, cross-branch tenant isolation overrides, database schema consoles, and FYE ledger rollover.", table_cell)],
        [Paragraph("Tier 2 (Central)", table_cell), Paragraph("<b>Central Admin</b>", table_cell), Paragraph("Institutes branches, configures maximum branch permission ceilings (Read/Write/Edit), conducts Directorate salary audits, and grants final sanctions.", table_cell)],
        [Paragraph("Tier 3 (Executive)", table_cell), Paragraph("<b>Executive Officer</b>", table_cell), Paragraph("Cross-branch read-only oversight, institutional performance review, and Directorate escalation review.", table_cell)],
        [Paragraph("Tier 4 (Governing)", table_cell), Paragraph("<b>Branch Hub Manager</b>", table_cell), Paragraph("Governs branch operations, delegates authorized permissions to staff strictly within the Admin ceiling, verifies staff drafts, and forwards records.", table_cell)],
        [Paragraph("Tier 5 (Operational)", table_cell), Paragraph("<b>Staff Member / Faculty</b>", table_cell), Paragraph("Executes assigned daily operational duties (salary data entry, fee collection, attendance logs). Cannot approve records or bypass branch review.", table_cell)],
    ]
    hier_table = Table(hierarchy_data, colWidths=[80, 110, 290])
    hier_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), BG_LIGHT),
        ('BOX', (0,0), (-1,-1), 1, BORDER_LIGHT),
        ('INNERGRID', (0,0), (-1,-1), 0.5, BORDER_LIGHT),
        ('TOPPADDING', (0,0), (-1,-1), 5),
        ('BOTTOMPADDING', (0,0), (-1,-1), 5),
    ]))
    story.append(hier_table)
    story.append(Spacer(1, 10))

    story.append(Paragraph("2.2 Administrative Ceiling & Delegation Boundary Rule", h2_style))
    story.append(Paragraph(
        "<b>Non-Negotiable Rule:</b> A Branch Manager cannot delegate any permission that Central Admin has revoked from that Branch's boundary ceiling. The effective permission of any Staff Member is mathematically computed as:<br/>"
        "<code>Effective Permission = Clamped(Staff Assigned Permission ∩ Branch Administrative Ceiling)</code>.<br/>"
        "If Central Admin revokes Write or Edit access for the 'Salary Desk' on a branch, all staff accounts under that branch are automatically and immediately blocked from creating or modifying salary drafts, regardless of what local duties they hold.",
        body_style
    ))

    story.append(Paragraph("2.3 Verified Role-Permission Matrix", h2_style))
    story.append(Paragraph("The following matrix represents the verified permissions across core functional modules:", body_style))

    perm_data = [
        [Paragraph("<b>Module / Domain</b>", table_cell_bold), Paragraph("<b>Super Admin</b>", table_cell_bold), Paragraph("<b>Central Admin</b>", table_cell_bold), Paragraph("<b>Branch Hub</b>", table_cell_bold), Paragraph("<b>Staff ID</b>", table_cell_bold), Paragraph("<b>Executive</b>", table_cell_bold)],
        [Paragraph("Branch Overlord & Ceilings", table_cell), Paragraph("Allowed", table_cell), Paragraph("Allowed", table_cell), Paragraph("Restricted", table_cell), Paragraph("Restricted", table_cell), Paragraph("Restricted", table_cell)],
        [Paragraph("Staff Roster & Dossiers", table_cell), Paragraph("Allowed", table_cell), Paragraph("Allowed", table_cell), Paragraph("Allowed", table_cell), Paragraph("Conditional", table_cell), Paragraph("View Only", table_cell)],
        [Paragraph("Salary Computation / Ledger", table_cell), Paragraph("Allowed", table_cell), Paragraph("Approve / Reject", table_cell), Paragraph("Verify / Submit", table_cell), Paragraph("Write / Draft", table_cell), Paragraph("View Only", table_cell)],
        [Paragraph("Advance Loans & Floats", table_cell), Paragraph("Allowed", table_cell), Paragraph("Final Sanction", table_cell), Paragraph("Verify / Submit", table_cell), Paragraph("Request", table_cell), Paragraph("View Only", table_cell)],
        [Paragraph("Cheque Book Instrument Reg", table_cell), Paragraph("Allowed", table_cell), Paragraph("Audit", table_cell), Paragraph("Allowed", table_cell), Paragraph("Conditional", table_cell), Paragraph("Restricted", table_cell)],
        [Paragraph("Bank Statement & BRS", table_cell), Paragraph("Allowed", table_cell), Paragraph("Audit", table_cell), Paragraph("Allowed", table_cell), Paragraph("Conditional", table_cell), Paragraph("View Only", table_cell)],
        [Paragraph("Fee Hub & Concessions", table_cell), Paragraph("Allowed", table_cell), Paragraph("Audit", table_cell), Paragraph("Allowed", table_cell), Paragraph("Collect / Receipt", table_cell), Paragraph("View Only", table_cell)],
        [Paragraph("Timetable & Substitution", table_cell), Paragraph("Allowed", table_cell), Paragraph("View Only", table_cell), Paragraph("Allowed", table_cell), Paragraph("Teaching Staff", table_cell), Paragraph("Restricted", table_cell)],
        [Paragraph("Digital Diary & ID Cards", table_cell), Paragraph("Allowed", table_cell), Paragraph("View Only", table_cell), Paragraph("Allowed", table_cell), Paragraph("Conditional", table_cell), Paragraph("Restricted", table_cell)],
        [Paragraph("Institutional Certificates", table_cell), Paragraph("Allowed", table_cell), Paragraph("Audit", table_cell), Paragraph("Allowed", table_cell), Paragraph("Conditional", table_cell), Paragraph("Restricted", table_cell)],
        [Paragraph("DAK / Communication Desk", table_cell), Paragraph("Allowed", table_cell), Paragraph("Allowed", table_cell), Paragraph("Allowed", table_cell), Paragraph("Conditional", table_cell), Paragraph("View Only", table_cell)],
        [Paragraph("Audit Logs & System Trail", table_cell), Paragraph("Allowed", table_cell), Paragraph("Allowed", table_cell), Paragraph("Branch Only", table_cell), Paragraph("Restricted", table_cell), Paragraph("View Only", table_cell)],
    ]
    perm_table = Table(perm_data, colWidths=[130, 70, 70, 70, 70, 70])
    perm_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), BG_LIGHT),
        ('BOX', (0,0), (-1,-1), 1, BORDER_LIGHT),
        ('INNERGRID', (0,0), (-1,-1), 0.5, BORDER_LIGHT),
        ('TOPPADDING', (0,0), (-1,-1), 4),
        ('BOTTOMPADDING', (0,0), (-1,-1), 4),
    ]))
    story.append(perm_table)

    story.append(PageBreak())

    # =========================================================================
    # CHAPTER 3: PORTAL ENTRY POINTS, AUTHENTICATION & 2FA OTP
    # =========================================================================
    story.append(Paragraph("CHAPTER 3: PORTAL ENTRY POINTS & AUTHENTICATION", h1_style))
    story.append(HRFlowable(width="100%", thickness=1, color=PRIMARY, spaceBefore=2, spaceAfter=10))

    story.append(Paragraph("3.1 Official Login Portal", h2_style))
    story.append(Paragraph(
        "All institutional personnel access the application via the unified login entry point located at <code>/login</code>. The portal dynamically inspects the authenticated user's profile and routes them automatically to their authorized role dashboard.",
        body_style
    ))
    story.extend(create_screenshot_card("portal_selection.png", "SGPC Ledger — Unified Role Portal Gateway (/login)"))
    story.extend(create_screenshot_card("branch_portal.png", "SGPC Ledger — Branch In-Charge Operations Login Portal (/login/branch)"))
    story.extend(create_screenshot_card("staff_portal.png", "SGPC Ledger — Staff Access & Dossier Signup Verification Portal (/login/staff)"))
    story.append(Paragraph("<b>Step-by-Step Login Procedure:</b>", h3_style))
    story.append(Paragraph("1. Open Google Chrome, Mozilla Firefox, or Microsoft Edge and navigate to the portal URL.", bullet_style))
    story.append(Paragraph("2. Enter your registered institutional Email Address in the email field.", bullet_style))
    story.append(Paragraph("3. Enter your confidential Password or your issued One-Time Temporary Password.", bullet_style))
    story.append(Paragraph("4. Click <b>Sign In to SGPC Ledger</b>. The system verifies your credentials against the secure identity directory.", bullet_style))
    story.append(Paragraph("5. If Two-Factor Authentication (2FA) is active on your account, an OTP challenge screen will appear. Enter the 6-digit OTP received via email to complete authentication.", bullet_style))

    story.append(Paragraph("3.2 Mandatory First-Time Password Reset", h2_style))
    story.append(Paragraph(
        "Accounts provisioned by Branch Administration or Directorate Admins receive an initial Temporary Password. Upon initial sign-in, the system flags <code>mustChangePassword: true</code> and immediately displays the Mandatory Password Reset Modal. The user is prevented from navigating into the dashboard until a secure, compliant password (minimum 8 characters with alphanumeric requirements) is saved.",
        body_style
    ))

    story.append(Paragraph("3.3 Two-Factor Authentication (2FA) Policy", h2_style))
    story.append(Paragraph(
        "SGPC Ledger incorporates a centralized 2FA Email Gateway. Central Admin can enforce 2FA globally or per account. When enabled, each session initialization triggers an encrypted 6-digit OTP generated in <code>/otps/{otpId}</code> and dispatched via the Gmail SMTP Gateway. The OTP expires strictly after 10 minutes.",
        body_style
    ))

    story.append(PageBreak())

    # =========================================================================
    # CHAPTER 4: SUPER ADMIN PORTAL & SYSTEM OVERLORD DESK
    # =========================================================================
    story.append(Paragraph("CHAPTER 4: SUPER ADMIN PORTAL & SYSTEM OVERLORD", h1_style))
    story.append(HRFlowable(width="100%", thickness=1, color=PRIMARY, spaceBefore=2, spaceAfter=10))

    story.append(Paragraph("4.1 Navigation & Clearance", h2_style))
    story.append(Paragraph(
        "<b>Access Level:</b> Root Authority (Protected Developer & Directorate Controller)<br/>"
        "<b>Navigation Route:</b> <code>/dashboard/super-admin</code><br/>"
        "<b>Purpose:</b> Root-level disaster recovery, global tenant configuration, database collections maintenance, and cross-branch impersonation audit.",
        body_style
    ))

    story.append(Paragraph("4.2 Slide-by-Slide Super Admin Submodules", h2_style))
    super_admin_modules = [
        ("Slide 1: Global Health & Analytics", "Inspects total system records, active users, live Firestore ping, and real-time error streams."),
        ("Slide 2: Enterprise Tenant Manager", "Creates and provisions new institution profiles with official branch codes (e.g. BAS, GNK)."),
        ("Slide 3: User Directorate & Root Roles", "Manages top-level executive accounts and resolves orphan backend identity records."),
        ("Slide 4: Security Policy Matrix", "Defines system-wide password expiry rules, session timeouts, and MFA enforcement trees."),
        ("Slide 5: Root Workflow Engine", "Configures multi-step approval graphs, spending limits, and escalation triggers."),
        ("Slide 6: Branch Overlord Manager", "Enforces branch financial spending thresholds, monthly budget locks, and audit freeze switches."),
        ("Slide 7: Immutable Activity Trail", "Streams cryptographic logs of every create, edit, delete, and login event across all branches."),
        ("Slide 8: Database Console", "Provides read/write inspection of raw Firestore collections with JSON schema validation."),
        ("Slide 9: Global Broadcast System", "Dispatches instant emergency banner alerts to all active web, desktop, and mobile sessions."),
        ("Slide 10: Device IP & Geo-Fencing", "Binds branch access to authorized institutional IP addresses and geographic perimeter boundaries."),
        ("Slide 11: FYE Financial Rollover", "Automates financial year-end closing, advances balance forwarding, and archive locking."),
        ("Slide 12: Disaster Recovery & Snapshots", "Generates full institutional JSON database dumps and performs disaster recovery restorations."),
    ]
    for mod_title, mod_desc in super_admin_modules:
        story.append(Paragraph(f"• <b>{mod_title}:</b> {mod_desc}", bullet_style))

    story.append(PageBreak())

    # =========================================================================
    # CHAPTER 5: CENTRAL ADMIN DIRECTORATE PORTAL
    # =========================================================================
    story.append(Paragraph("CHAPTER 5: CENTRAL ADMIN DIRECTORATE PORTAL", h1_style))
    story.append(HRFlowable(width="100%", thickness=1, color=PRIMARY, spaceBefore=2, spaceAfter=10))

    story.append(Paragraph("5.1 Directorate Oversight & Governance", h2_style))
    story.append(Paragraph(
        "<b>Access Level:</b> Central Administrative Authority (Audit & Accounts Directorate)<br/>"
        "<b>Navigation Route:</b> <code>/dashboard/user-management</code> & <code>/dashboard/salary</code><br/>"
        "<b>Purpose:</b> Creating branches, defining branch permission ceilings, managing user accounts, auditing submitted salaries, and authorizing final disbursements.",
        body_style
    ))

    story.append(Paragraph("5.2 Branch Permission Governance & Ceiling Bench", h2_style))
    story.append(Paragraph(
        "Central Admin controls the <b>Admin Branch Ceiling</b> via the dedicated panel inside the User Management bench. For every branch, Admin can independently toggle: "
        "<b>Read</b>, <b>Write</b>, and <b>Edit</b> permissions across all 12 granular system domains (Salary, Leaves, Finance, Attendance, Store, Timetable, etc.). "
        "Changes persist to <code>system_settings/branch_permission_boundaries</code> and immediately cap the operational scope of all staff within that branch.",
        body_style
    ))

    story.append(Paragraph("<b>Detailed Administration Procedure: Configuring a Branch Ceiling:</b>", h3_style))
    story.append(Paragraph("1. Navigate to <code>/dashboard/user-management</code> as an authorized Central Administrator.", bullet_style))
    story.append(Paragraph("2. Switch to the <b>Permissions</b> tab on the user management workbench.", bullet_style))
    story.append(Paragraph("3. In the upper 'Admin Branch Permission Governance' card, locate the target Branch or select it from the dropdown.", bullet_style))
    story.append(Paragraph("4. Click <b>Edit Ceiling</b> (Lock icon). The Admin Branch Boundary Modal will open.", bullet_style))
    story.append(Paragraph("5. For each institutional domain (Salary, Finance, Academics, Store), review the individual submodules.", bullet_style))
    story.append(Paragraph("6. Enable or disable Read, Write, and Edit independently. Disabling Read automatically disables Write and Edit.", bullet_style))
    story.append(Paragraph("7. Click <b>Save Branch Boundaries</b>. The settings are committed with an immutable audit entry.", bullet_style))

    story.append(Spacer(1, 8))
    story.append(Paragraph("5.3 Directorate Salary Audit & Disbursal Desk", h2_style))
    story.append(Paragraph(
        "Located in <code>/dashboard/salary?tab=review</code>, this desk presents all payroll batches submitted and verified by Branch Hubs. "
        "Central Admin reviews the comparison between computed salaries and the historical baseline. "
        "Admin can: <b>1) Officially Sanction & Approve</b> (moves to final disburse queue and triggers automated email payslips), "
        "<b>2) Reject Back to Draft</b> with mandatory audit comments, or <b>3) Hold for Legal / Directorate Inquiry</b>.",
        body_style
    ))

    story.append(Paragraph("<b>Step-by-Step Salary Audit Procedure:</b>", h3_style))
    story.append(Paragraph("1. Open <code>/dashboard/salary</code> and click the <b>Full Review & Audit</b> tab.", bullet_style))
    story.append(Paragraph("2. Select the Fiscal Year and Target Month. Filter by specific Employee Groups if required.", bullet_style))
    story.append(Paragraph("3. Inspect the 'Audit Variances' stat card. Any divergence greater than 5% from historical salary baselines is highlighted in red.", bullet_style))
    story.append(Paragraph("4. Click on an individual staff row to inspect the allowance breakdown (Basic, HRA, DA, PF, TDS, Advance Recovery).", bullet_style))
    story.append(Paragraph("5. Click <b>Approve & Sanction Batch</b> to release payment, or <b>Reject</b> to return the batch to the Branch Manager with written instructions.", bullet_style))

    story.append(PageBreak())

    # =========================================================================
    # CHAPTER 6: BRANCH HUB PORTAL & GOVERNANCE BENCH
    # =========================================================================
    story.append(Paragraph("CHAPTER 6: BRANCH HUB PORTAL & GOVERNANCE BENCH", h1_style))
    story.append(HRFlowable(width="100%", thickness=1, color=PRIMARY, spaceBefore=2, spaceAfter=10))

    story.append(Paragraph("6.1 Branch Operational Mandate", h2_style))
    story.append(Paragraph(
        "<b>Access Level:</b> Branch Manager / Principal / Institution In-Charge<br/>"
        "<b>Navigation Route:</b> <code>/dashboard</code> (Branch Context: <code>babaajapalsingh@gmail.com</code>)<br/>"
        "<b>Purpose:</b> Managing local branch staff, delegating authorized duties, overseeing student admissions, maintaining the institutional cash book, verifying staff drafts, and submitting records to Central Admin.",
        body_style
    ))

    story.append(Paragraph("6.2 Staff Delegation & The Branch Permission Tab", h2_style))
    story.append(Paragraph(
        "Branch Managers manage staff access through the <b>Permissions Tab</b> in User Management. For each staff member: "
        "1) The manager selects an Operational Preset (e.g. Accounts Clerk, Teacher, Store In-Charge), "
        "2) The manager toggles individual Read, Write, and Edit permissions on specific modules, "
        "3) The system automatically enforces the Admin Ceiling: any action disabled by Admin is locked and highlighted with a lock badge, "
        "4) Saving persists to <code>users/{userId}</code>, <code>teamMembers/{userId}</code>, and the linked Staff Dossier.",
        body_style
    ))

    story.append(Paragraph("6.3 Staff Dossier Linking (Biometric & Staff ID Binding)", h2_style))
    story.append(Paragraph(
        "To ensure complete data integrity, user login accounts must be mapped to an authoritative Employee Dossier (<code>/dashboard/user-management</code> → 'Match Staff ID'). "
        "This link synchronizes the user's Biometric ID, official designation, pay scale, and bank account credentials across all salary sheets and attendance logs.",
        body_style
    ))

    story.append(Paragraph("<b>Procedure for Linking Staff Account to Dossier:</b>", h3_style))
    story.append(Paragraph("1. In User Management, locate the staff account row under the <b>User Directory</b> tab.", bullet_style))
    story.append(Paragraph("2. Look at the 'Staff ID / Dossier' column. If it shows 'Needs Verification' or 'Match Staff ID', click the button.", bullet_style))
    story.append(Paragraph("3. In the search box, enter the staff member's name, Biometric ID, or Serial Number.", bullet_style))
    story.append(Paragraph("4. Select the matching dossier record. Click <b>Map Staff ID</b>.", bullet_style))
    story.append(Paragraph("5. The system performs a bidirectional link, establishing institutional identity for attendance, salary, and document verification.", bullet_style))

    story.append(PageBreak())

    # =========================================================================
    # CHAPTER 7: STAFF DOSSIER & OPERATIONAL PORTAL
    # =========================================================================
    story.append(Paragraph("CHAPTER 7: STAFF DOSSIER & OPERATIONAL PORTAL", h1_style))
    story.append(HRFlowable(width="100%", thickness=1, color=PRIMARY, spaceBefore=2, spaceAfter=10))

    story.append(Paragraph("7.1 Operational Scope & Restrictions", h2_style))
    story.append(Paragraph(
        "Staff Members (Role: <code>user</code>) represent teachers, accounts clerks, fee cashiers, and administrative staff. "
        "A staff member only sees the sidebar slides and action buttons that have been explicitly granted by their Branch Manager within the Admin Ceiling. "
        "Staff members operate under strict data isolation: they cannot view records belonging to other branches, cannot modify their own permissions, and cannot self-approve any record.",
        body_style
    ))

    story.append(Paragraph("7.2 Routine Staff Workflow: Draft and Submission", h2_style))
    story.append(Paragraph(
        "1. <b>Data Entry:</b> Staff members input data (e.g. creating monthly salary calculations, recording student fee collections, or creating purchase vouchers).<br/>"
        "2. <b>Draft State:</b> Records are saved with the initial status <code>draft</code>.<br/>"
        "3. <b>Submission to Branch:</b> When entry is finalized, staff click <b>Submit to Branch</b>. The record status updates to <code>submitted</code> and enters the Branch In-Charge's pending verification queue.<br/>"
        "4. <b>Correction Workflow:</b> If the Branch In-Charge rejects the submission, it returns to the staff member's queue with comments for amendment.",
        body_style
    ))

    story.append(Paragraph("7.3 Self-Service Profile & My Bank Details", h2_style))
    story.append(Paragraph(
        "Staff can access <code>/dashboard/my-bank-details</code> to view their recorded IFSC code, bank branch, and account number. "
        "If updates are required, staff submit a formal <b>Profile & Bank Update Request</b> with supporting passbook images, which routes to the Branch In-Charge for document verification.",
        body_style
    ))

    story.append(PageBreak())

    # =========================================================================
    # CHAPTER 8: EXECUTIVE OVERSIGHT PORTAL
    # =========================================================================
    story.append(Paragraph("CHAPTER 8: EXECUTIVE OVERSIGHT PORTAL", h1_style))
    story.append(HRFlowable(width="100%", thickness=1, color=PRIMARY, spaceBefore=2, spaceAfter=10))

    story.append(Paragraph("8.1 Executive Mandate & Cross-Branch Visibility", h2_style))
    story.append(Paragraph(
        "<b>Access Level:</b> Executive Officer / Directorate Auditor<br/>"
        "<b>Navigation Route:</b> <code>/dashboard/executive</code><br/>"
        "<b>Clearance Model:</b> Read-Only Global Institutional Oversight (governed by <code>EXACT_EXECUTIVE_MODULE_ACCESS</code>).",
        body_style
    ))
    story.append(Paragraph(
        "Executive users possess cross-branch visibility enabling high-level financial review without operational editing authority. "
        "They can inspect consolidated salary summaries, fee collections, bank balances, and asset inventories across all branches. "
        "Executives can flag irregular records, append audit notes, and escalate items to Central Admin for disciplinary or financial inquiry.",
        body_style
    ))

    story.append(Paragraph("8.2 Escalation & Flagging Workflow", h2_style))
    story.append(Paragraph(
        "When an Executive identifies an unverified advance, unexplained overtime payment, or inventory shortage: "
        "1) The Executive opens the record and clicks <b>Flag for Directorate Inquiry</b>.<br/>"
        "2) The Executive enters mandatory audit findings and selects severity (Routine, High, Critical).<br/>"
        "3) The record is frozen with status <code>held</code>, and an automated alert is dispatched to Central Admin.",
        body_style
    ))

    story.append(PageBreak())

    # =========================================================================
    # CHAPTER 9: SALARY & PAYROLL COMPUTATION ENGINE
    # =========================================================================
    story.append(Paragraph("CHAPTER 9: SALARY & PAYROLL ENGINE", h1_style))
    story.append(HRFlowable(width="100%", thickness=1, color=PRIMARY, spaceBefore=2, spaceAfter=10))

    story.append(Paragraph("9.1 Monthly Payroll Workflow", h2_style))
    story.append(Paragraph(
        "The Salary Engine (<code>/dashboard/salary</code>) automates the computation of staff salaries based on base pay scales, allowances, provident fund (PF), and biometric attendance records.",
        body_style
    ))
    story.extend(create_screenshot_card("salary_management.png", "SGPC Ledger — Automated Payroll & Monthly Salary Computation Engine (/dashboard/salary)"))

    salary_steps = [
        ("Step 1: Attendance Capture", "Pull biometric muster logs via '/dashboard/attendance' or manual shift registers to establish total days worked, half-days, and sanctioned leaves."),
        ("Step 2: Salary Calculation", "Navigate to '/dashboard/salary'. Select Month, Year, and Employee Group. Click 'Compute Salaries'. The engine applies allowances, deductions, and advance recoveries."),
        ("Step 3: Review & Edit Drafts", "Examine computed records. Authorize manual adjustments for retroactive arrears or authorized special allowances."),
        ("Step 4: Branch Verification", "Branch In-Charge audits totals, ensures variance compliance, and submits batch to Central Admin."),
        ("Step 5: Directorate Sanction", "Central Admin audits the batch against historical baselines in the Full Review Tab and grants official sanction."),
        ("Step 6: Bank Disbursal Export", "Export consolidated bank disbursement text files and signed PDF salary registers for institutional treasury execution."),
    ]
    for s_title, s_desc in salary_steps:
        story.append(Paragraph(f"• <b>{s_title}:</b> {s_desc}", bullet_style))

    story.append(Paragraph("9.2 Field-by-Field Payroll Computation Reference", h2_style))
    pay_fields = [
        ("Basic Salary", "Base contractual or regular monthly pay scale assigned in Staff Dossier."),
        ("Dearness Allowance (DA)", "Calculated as a percentage of Basic Salary in compliance with SGPC Directorate pay rules."),
        ("House Rent Allowance (HRA)", "Institutional residential subsidy based on branch geographical location."),
        ("Provident Fund (PF Deduction)", "Mandatory retirement contribution deducted at 12% of Basic + DA."),
        ("TDS Deduction", "Income tax deducted at source based on annual projected slab declarations."),
        ("Advance Recovery", "Automated monthly installment deducted for active staff advances."),
        ("Net Payable Salary", "Final amount credited to staff bank account: (Gross Earnings - Total Deductions)."),
    ]
    for f_name, f_desc in pay_fields:
        story.append(Paragraph(f"• <b>{f_name}:</b> {f_desc}", bullet_style))

    story.append(PageBreak())

    # =========================================================================
    # CHAPTER 10: FINANCE, BANKING & TREASURY DESK
    # =========================================================================
    story.append(Paragraph("CHAPTER 10: FINANCE, BANKING & TREASURY DESK", h1_style))
    story.append(HRFlowable(width="100%", thickness=1, color=PRIMARY, spaceBefore=2, spaceAfter=10))

    story.append(Paragraph("10.1 Staff Advances & Loans", h2_style))
    story.append(Paragraph(
        "Located in <code>/dashboard/advances</code>, this desk tracks operational floats and emergency staff salary advances. "
        "Advance requests must detail: 1) Purpose, 2) Total Amount, 3) Monthly Recovery Installments. "
        "Approved advances automatically integrate into the monthly salary calculation engine, deducting installments at source.",
        body_style
    ))

    story.append(Paragraph("10.2 Cheque Book Instrument Register", h2_style))
    story.append(Paragraph(
        "Located in <code>/dashboard/cheque-register</code>, this module logs institutional cheque books, leaf numbers, payee details, and clearing dates. "
        "Every issued cheque is tracked with: Cheque No, Bank Account, Payee Name, Voucher Reference, and Instrument Status (Issued, Cleared, Stale, Cancelled).",
        body_style
    ))

    story.append(Paragraph("10.3 Bank Reconciliation Statement (BRS Desk)", h2_style))
    story.append(Paragraph(
        "Located in <code>/dashboard/brs</code>, the BRS desk provides monthly reconciliation between the institutional Cash Book and Bank Statements. "
        "Users upload CSV/Excel bank statements, match cleared cheques against ledger vouchers, and flag unpresented cheques or direct bank debits.",
        body_style
    ))

    story.append(Paragraph("<b>Step-by-Step Bank Reconciliation Guide:</b>", h3_style))
    story.append(Paragraph("1. Obtain your official monthly Bank Statement from your authorized bank in CSV or XLSX format.", bullet_style))
    story.append(Paragraph("2. Navigate to <code>/dashboard/brs</code> and click <b>Upload Bank Statement</b>.", bullet_style))
    story.append(Paragraph("3. Map the column headers: Transaction Date, Cheque No, Debit, Credit, Balance.", bullet_style))
    story.append(Paragraph("4. Click <b>Execute Auto-Match</b>. The engine pairs cleared cheques and receipts with ledger vouchers.", bullet_style))
    story.append(Paragraph("5. Manually review remaining unmatched entries (e.g. Bank Charges or Direct Inward Grants).", bullet_style))
    story.append(Paragraph("6. Click <b>Generate BRS Report</b> to produce the certified reconciliation certificate.", bullet_style))

    story.append(PageBreak())

    # =========================================================================
    # CHAPTER 11: BILLS, PURCHASES & EXPENDITURE WORKFLOW
    # =========================================================================
    story.append(Paragraph("CHAPTER 11: BILLS, PURCHASES & EXPENDITURE", h1_style))
    story.append(HRFlowable(width="100%", thickness=1, color=PRIMARY, spaceBefore=2, spaceAfter=10))

    story.append(Paragraph("11.1 Procurement & Purchase Entry", h2_style))
    story.append(Paragraph(
        "Located in <code>/dashboard/bill-management</code>, this module records all institutional purchases, contractor invoices, and general expenses. "
        "Each purchase voucher requires: Vendor Selection (from <code>/dashboard/parties</code>), Invoice Number, Date, Line-Item breakdown, GST taxation, and Digital Invoice Upload.",
        body_style
    ))

    story.append(Paragraph("11.2 Store Inventory & Stock Integration", h2_style))
    story.append(Paragraph(
        "Procurement of tangible goods automatically updates the central store ledger (<code>/dashboard/store</code> and <code>/dashboard/stock</code>). "
        "The system maintains moving-average valuation, tracks minimum reorder levels, and issues gate-passes for internal department disbursements.",
        body_style
    ))

    story.append(Paragraph("11.3 Multi-Level Expenditure Approval", h2_style))
    story.append(Paragraph(
        "Bills exceeding branch local financial limits (configured by Admin in Branch Overlord) automatically escalate to Central Admin via <code>/dashboard/bills-approval</code>. "
        "Payment disbursement is prohibited until the sanction voucher is digitally stamped by the Directorate Auditor.",
        body_style
    ))

    story.append(Paragraph("11.4 Step-by-Step Purchase Voucher Entry Guide", h2_style))
    story.append(Paragraph("1. Navigate to <code>/dashboard/bill-management</code> and click <b>Create Purchase Voucher</b>.", bullet_style))
    story.append(Paragraph("2. Select the Vendor / Party from the master list (or click '+ New Party' if registering for the first time).", bullet_style))
    story.append(Paragraph("3. Enter the Vendor Invoice Number, Date, and Credit Payment Due Date.", bullet_style))
    story.append(Paragraph("4. Add line items: Item Name, Quantity, Unit Rate, and GST % (0%, 5%, 12%, 18%).", bullet_style))
    story.append(Paragraph("5. Upload the scanned invoice PDF or image receipt as proof of procurement.", bullet_style))
    story.append(Paragraph("6. Click <b>Save Voucher</b>. The entry updates the Vendor Ledger and posts into pending verification.", bullet_style))

    story.append(PageBreak())

    # =========================================================================
    # CHAPTER 12: FEE HUB, STUDENT RECORDS & ONLINE PAYMENTS
    # =========================================================================
    story.append(Paragraph("CHAPTER 12: FEE HUB, STUDENTS & ONLINE PAYMENTS", h1_style))
    story.append(HRFlowable(width="100%", thickness=1, color=PRIMARY, spaceBefore=2, spaceAfter=10))

    story.append(Paragraph("12.1 Student Database & Class Roster", h2_style))
    story.append(Paragraph(
        "Located in <code>/dashboard/student</code>, this module maintains the master registry of enrolled students. "
        "Records track: Admission Number, Student Name, Father's Name, Class/Section, Concession Category, and Guardian Contact Information.",
        body_style
    ))

    story.append(Paragraph("12.2 Fee Structure & Concession Assignment", h2_style))
    story.append(Paragraph(
        "Institutions define annual or quarterly fee schedules (Tuition, Development, Transport, Sports) in <code>/dashboard/fee-management</code>. "
        "Authorized concessions (e.g. staff child discount, merit scholarship) require branch verification and are stamped onto the student's ledger card.",
        body_style
    ))

    story.append(Paragraph("12.3 Offline Receipts & Online Payment Gateway", h2_style))
    story.append(Paragraph(
        "• <b>Cashier Counter Receipts:</b> Cashiers generate instant printed receipts with unique QR verification codes.<br/>"
        "• <b>Public Online Payment Portal:</b> Students and parents can access <code>/pay/[studentId]</code> to pay fees via Net Banking, UPI, or Credit/Debit Cards. "
        "Online transactions are verified in real time and post directly into the branch fee reconciliation ledger.",
        body_style
    ))

    story.append(Paragraph("12.4 Step-by-Step Fee Collection & Receipt Printing", h2_style))
    story.append(Paragraph("1. Navigate to <code>/dashboard/fee-management</code> and open the <b>Collect Fee</b> desk.", bullet_style))
    story.append(Paragraph("2. Enter the Student Admission Number. The system automatically populates pending quarterly dues.", bullet_style))
    story.append(Paragraph("3. Select Payment Mode: Cash, Cheque, or Online Transaction Reference.", bullet_style))
    story.append(Paragraph("4. Click <b>Process Payment & Issue Receipt</b>.", bullet_style))
    story.append(Paragraph("5. Print the official two-part institutional receipt (Student Copy & Institutional Counterfoil).", bullet_style))

    story.append(PageBreak())

    # =========================================================================
    # CHAPTER 13: ACADEMICS, TIMETABLE & DIGITAL DIARY
    # =========================================================================
    story.append(Paragraph("CHAPTER 13: ACADEMICS, TIMETABLE & DIGITAL DIARY", h1_style))
    story.append(HRFlowable(width="100%", thickness=1, color=PRIMARY, spaceBefore=2, spaceAfter=10))

    story.append(Paragraph("13.1 Academic Role Barrier Protection", h2_style))
    story.append(Paragraph(
        "<b>Security Barrier:</b> Non-teaching designations (e.g. Accountants, Drivers, Clerks, Peons) are strictly prevented by the permission engine from viewing or accessing Academic modules, even if granted by mistake. "
        "Access is restricted to teaching faculty, Academic In-Charges, and Branch Principals.",
        body_style
    ))

    story.append(Paragraph("13.2 Timetable & Teacher Substitution Desk", h2_style))
    story.append(Paragraph(
        "Located in <code>/dashboard/timetable</code>, this module automates institutional class scheduling: "
        "1) <b>Workload Tracker:</b> Audits weekly lecture counts per faculty member, "
        "2) <b>Teacher Substitution Engine:</b> Automatically flags absent teachers and recommends available substitutes based on subject specialization and free periods, "
        "3) <b>Class & Teacher Schedules:</b> Generates printable weekly grid matrices.",
        body_style
    ))

    story.append(Paragraph("13.3 Digital Diary & Institutional Bus Passes", h2_style))
    story.append(Paragraph(
        "• <b>Digital Diary (<code>/dashboard/digital-diary</code>):</b> Enables teachers to post daily homework assignments, syllabus completion logs, and circulars.<br/>"
        "• <b>ID Cards & Bus Passes (<code>/dashboard/id-cards</code> & <code>/dashboard/bus-pass</code>):</b> Generates standardized PVC-card layouts with barcodes, student photos, and authorized transit routes.",
        body_style
    ))

    story.append(Paragraph("13.4 Timetable Generation & Substitution Step-by-Step Guide", h2_style))
    story.append(Paragraph("1. Navigate to <code>/dashboard/timetable</code> and configure teaching departments and weekly lecture allotment standards.", bullet_style))
    story.append(Paragraph("2. Under <b>Class Time Table</b>, assign periods to faculty members, ensuring no workload collisions.", bullet_style))
    story.append(Paragraph("3. When a faculty member reports absent in the morning muster roll, open the <b>Teacher's Substitution</b> desk.", bullet_style))
    story.append(Paragraph("4. The engine scans the free-period pool and generates automated substitution slips for affected classes.", bullet_style))

    story.append(PageBreak())

    # =========================================================================
    # CHAPTER 14: INSTITUTIONAL CERTIFICATES GENERATOR
    # =========================================================================
    story.append(Paragraph("CHAPTER 14: INSTITUTIONAL CERTIFICATES GENERATOR", h1_style))
    story.append(HRFlowable(width="100%", thickness=1, color=PRIMARY, spaceBefore=2, spaceAfter=10))

    story.append(Paragraph("14.1 Certificate Template Creator", h2_style))
    story.append(Paragraph(
        "Located in <code>/dashboard/certificates?tab=templates</code>, this utility allows institutions to construct custom printable certificates with official headers, watermarks, signature boxes, and dynamic database tags (e.g. <code>{{student_name}}</code>, <code>{{admission_no}}</code>, <code>{{session}}</code>).",
        body_style
    ))

    story.append(Paragraph("14.2 Supported Official Certificate Formats", h2_style))
    cert_types = [
        ("Character & Conduct Certificate", "Issued upon completion of studies, certifying disciplinary standing and moral character."),
        ("Bonafide Student Certificate", "Issued for scholarship verification, passport applications, and external bank loan verification."),
        ("School Transfer / Leaving Certificate (TC)", "Official transfer certificate with registration number, subjects studied, and reason for leaving."),
        ("Sports & Extracurricular Merit Award", "Institutional awards for athletic achievements, kirtan competitions, and academic honors."),
    ]
    for c_name, c_desc in cert_types:
        story.append(Paragraph(f"• <b>{c_name}:</b> {c_desc}", bullet_style))

    story.append(Paragraph("14.3 Step-by-Step Student Certificate Issuance", h2_style))
    story.append(Paragraph("1. Open <code>/dashboard/certificates</code> and select the <b>Class-wise Student Certificate</b> tab.", bullet_style))
    story.append(Paragraph("2. Select the Student Class and Section, or search by Student Admission Number.", bullet_style))
    story.append(Paragraph("3. Select the Certificate Type (e.g. Bonafide, Transfer, or Character Certificate).", bullet_style))
    story.append(Paragraph("4. Verify the student's clearance status (Library, Fee Hub, Science Labs). Clearances are checked automatically.", bullet_style))
    story.append(Paragraph("5. Click <b>Generate Certificate PDF</b>. The system renders the document with institutional watermark and QR code.", bullet_style))

    story.append(Paragraph("14.4 Issuance Audit Register", h2_style))
    story.append(Paragraph(
        "Every certificate generated is recorded in the permanent audit register (<code>/dashboard/certificates?tab=reports</code>) with a sequential reference number to prevent unauthorized duplication.",
        body_style
    ))

    story.append(PageBreak())

    # =========================================================================
    # CHAPTER 15: GENERAL ADMINISTRATION, FLEET & DAK
    # =========================================================================
    story.append(Paragraph("CHAPTER 15: GENERAL ADMINISTRATION, FLEET & DAK", h1_style))
    story.append(HRFlowable(width="100%", thickness=1, color=PRIMARY, spaceBefore=2, spaceAfter=10))

    story.append(Paragraph("15.1 Communication & DAK Dispatch Register", h2_style))
    story.append(Paragraph(
        "Located in <code>/dashboard/dispatch</code>, this desk tracks all incoming and outgoing institutional correspondence (Letters, Orders, Memos). "
        "Records track: Reference Number, Sender, Recipient, Subject, Mode of Transit, Priority Flag, and Digital Document Attachment.",
        body_style
    ))

    story.append(Paragraph("15.2 Institutional Fleet & Vehicle Maintenance", h2_style))
    story.append(Paragraph(
        "Located in <code>/dashboard/fleet</code>, this module tracks buses, ambulances, and staff vehicles. "
        "Features include: Fuel consumption logging (Mileage / Average), Insurance & Fitness Certificate renewal alerts, and scheduled maintenance work orders.",
        body_style
    ))



    story.append(Paragraph("15.4 Feedback & Grievance Desk", h2_style))
    story.append(Paragraph(
        "Located in <code>/dashboard/feedback</code>, this channel enables staff, students, and citizens to submit institutional feedback and grievances. "
        "Tickets are routed to designated grievance officers with tracked resolution timeframes.",
        body_style
    ))

    story.append(PageBreak())

    # =========================================================================
    # CHAPTER 16: MANDATORY APPROVAL WORKFLOW & STATE TRANSITIONS
    # =========================================================================
    story.append(Paragraph("CHAPTER 16: MANDATORY APPROVAL WORKFLOW", h1_style))
    story.append(HRFlowable(width="100%", thickness=1, color=PRIMARY, spaceBefore=2, spaceAfter=10))

    story.append(Paragraph("16.1 The Non-Negotiable 4-Stage Approval Pipeline", h2_style))
    story.append(Paragraph(
        "All operational financial records (Salaries, Advances, Major Expenses, Fee Concessions) follow an immutable sequential workflow:",
        body_style
    ))

    flow_steps = [
        ("Stage 1: Staff Creation (Draft)", "Staff member creates record. Status: 'draft'. The record remains fully editable and is invisible to higher audit queues."),
        ("Stage 2: Staff Submission", "Staff clicks 'Submit to Branch'. Status updates to 'submitted' / 'pending_branch_verification'. The record enters the Branch Queue."),
        ("Stage 3: Branch Hub Verification", "Branch Manager inspects vouchers. The manager can: A) Approve & Forward to Admin, B) Return for Correction, or C) Reject with comments."),
        ("Stage 4: Central Admin Sanction", "Central Admin audits forwarded records in the Directorate Queue and grants final legal approval. Status: 'approved'."),
    ]
    for st_title, st_desc in flow_steps:
        story.append(Paragraph(f"• <b>{st_title}:</b> {st_desc}", bullet_style))

    story.append(Spacer(1, 10))
    story.append(Paragraph("16.2 Standard Record Status Definitions", h2_style))
    status_defs = [
        ("draft", "Initial working draft created by staff. Fully editable; not audited."),
        ("submitted", "Submitted to Branch for operational review. Locked from staff edits."),
        ("pending_branch_verification", "In the active review queue of the Branch Manager."),
        ("rejected_by_branch", "Declined by Branch. Returned to staff drafts with mandatory audit reason."),
        ("approved_by_branch", "Verified by Branch. Automatically routed to Central Admin approval queue."),
        ("approved", "Officially sanctioned by Central Admin Directorate. Immutable and cleared for payout."),
        ("held", "Temporarily frozen for Directorate inquiry or legal clarification."),
    ]
    for s_name, s_exp in status_defs:
        story.append(Paragraph(f"• <code>{s_name}</code>: {s_exp}", bullet_style))

    story.append(PageBreak())

    # =========================================================================
    # CHAPTER 17: REPORTS, AUDIT TRAILS & INTERNAL VERIFICATION
    # =========================================================================
    story.append(Paragraph("CHAPTER 17: REPORTS & INTERNAL AUDIT TRAILS", h1_style))
    story.append(HRFlowable(width="100%", thickness=1, color=PRIMARY, spaceBefore=2, spaceAfter=10))

    story.append(Paragraph("17.1 Directorate Reporting Engines", h2_style))
    story.append(Paragraph(
        "SGPC Ledger incorporates comprehensive reporting dashboards located under <code>/dashboard/reports</code>: "
        "1) <b>Internal Audit Hub (<code>/dashboard/reports/internal-audit-hub</code>):</b> Identifies payroll anomalies, mismatched employee bank credentials, and duplicate disbursement attempts, "
        "2) <b>Pending Salaries Register (<code>/dashboard/reports/pending-salaries</code>):</b> Real-time institutional overview of un-disbursed salary drafts across all SGPC branches, "
        "3) <b>Consolidated Financial Balance Sheets:</b> Summarizes cash inflows, fee collections, bank balances, and expenditure totals for annual board meetings.",
        body_style
    ))

    story.append(Paragraph("17.2 Immutable Cryptographic Audit Log", h2_style))
    story.append(Paragraph(
        "Every critical operation in the platform appends a permanent record in the <code>audit_logs</code> collection. "
        "Logs record: 1) Timestamp (ISO 8601 UTC), 2) Performer UID and Email, 3) Action Type (e.g. <code>BRANCH_PERMISSION_CHANGED</code>, <code>SALARY_APPROVED</code>), "
        "4) Target User or Record ID, 5) Branch Context, and 6) Detailed JSON before/after state diffs. "
        "Audit records are immutable and cannot be deleted or edited by any user, including Super Admins.",
        body_style
    ))

    story.append(PageBreak())

    # =========================================================================
    # CHAPTER 18: TROUBLESHOOTING GUIDE & DIAGNOSTICS
    # =========================================================================
    story.append(Paragraph("CHAPTER 18: TROUBLESHOOTING & DIAGNOSTICS", h1_style))
    story.append(HRFlowable(width="100%", thickness=1, color=PRIMARY, spaceBefore=2, spaceAfter=10))

    story.append(Paragraph("18.1 Common Operational Problems & Verified Solutions", h2_style))

    trouble_data = [
        [Paragraph("<b>Symptom / Error</b>", table_cell_bold), Paragraph("<b>Probable Cause</b>", table_cell_bold), Paragraph("<b>Verified Corrective Action</b>", table_cell_bold)],
        [
            Paragraph("Staff member cannot see Salary or Advances slide", table_cell),
            Paragraph("Module revoked on Admin Branch Ceiling or duty not checked.", table_cell),
            Paragraph("1. Check Admin Branch Ceiling in User Management. 2. Verify staff member's assigned duties in Branch Permissions tab.", table_cell)
        ],
        [
            Paragraph("Error: 'Missing or insufficient permissions' on save", table_cell),
            Paragraph("Offline cache desync or attempting to update outside branch scope.", table_cell),
            Paragraph("Click 'Clear Local Cache' in top navigation bar and ensure staff member belongs to the active branch.", table_cell)
        ],
        [
            Paragraph("Staff cannot access Academic / Timetable modules", table_cell),
            Paragraph("Academic Role Barrier prevents non-teaching staff from access.", table_cell),
            Paragraph("Ensure the staff member's official designation is set to a recognized teaching title (e.g. Lecturer, Assistant Professor).", table_cell)
        ],
        [
            Paragraph("Salary draft shows 'Draft' and won't disburse", table_cell),
            Paragraph("Record has not completed Branch verification.", table_cell),
            Paragraph("Branch In-Charge must open the batch and click 'Verify & Submit to Admin' to move to Directorate approval queue.", table_cell)
        ],
        [
            Paragraph("2FA OTP email not arriving in inbox", table_cell),
            Paragraph("Gmail SMTP gateway credentials missing or expired App Password.", table_cell),
            Paragraph("Navigate to User Management → 'Gmail Gateway' and re-verify the 16-character Google App Password.", table_cell)
        ],
    ]
    tr_table = Table(trouble_data, colWidths=[130, 160, 190])
    tr_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), BG_LIGHT),
        ('BOX', (0,0), (-1,-1), 1, BORDER_LIGHT),
        ('INNERGRID', (0,0), (-1,-1), 0.5, BORDER_LIGHT),
        ('TOPPADDING', (0,0), (-1,-1), 5),
        ('BOTTOMPADDING', (0,0), (-1,-1), 5),
    ]))
    story.append(tr_table)

    story.append(PageBreak())

    # =========================================================================
    # CHAPTER 19: SECURITY, DATA ISOLATION & BACKUP PROTOCOLS
    # =========================================================================
    story.append(Paragraph("CHAPTER 19: SECURITY & DATA ISOLATION", h1_style))
    story.append(HRFlowable(width="100%", thickness=1, color=PRIMARY, spaceBefore=2, spaceAfter=10))

    story.append(Paragraph("19.1 Branch Tenant Data Isolation", h2_style))
    story.append(Paragraph(
        "SGPC Ledger implements strict multi-tenant isolation at the database layer. In <code>firestore.rules</code>: "
        "1) Branch users can only query and write documents that match their assigned <code>branchId</code>, "
        "2) Cross-branch linking of staff dossiers is denied, "
        "3) Direct writes to system configuration or global boundaries are restricted exclusively to Central Admin and Super Admin.",
        body_style
    ))

    story.append(Paragraph("19.2 Fail-Closed Permission Architecture", h2_style))
    story.append(Paragraph(
        "The application operates on a <b>Zero-Trust Fail-Closed</b> principle: if a permission is undefined, unassigned, or ambiguous, access is immediately denied. "
        "UI navigation slides and backend API routes independently evaluate permissions to guarantee that hidden buttons cannot be bypassed through direct URL requests.",
        body_style
    ))

    story.append(Paragraph("19.3 Automated Cloud Backups & Recovery", h2_style))
    story.append(Paragraph(
        "Institutional database snapshots are executed on a recurring 24-hour cycle to Google Cloud Storage (GCS). "
        "Super Admins can trigger manual cryptographic JSON exports prior to major fiscal rollouts from the Super Admin Disaster Recovery panel.",
        body_style
    ))

    story.append(PageBreak())

    # =========================================================================
    # CHAPTER 20: GLOSSARY OF INSTITUTIONAL TERMINOLOGY
    # =========================================================================
    story.append(Paragraph("CHAPTER 20: GLOSSARY OF INSTITUTIONAL TERMINOLOGY", h1_style))
    story.append(HRFlowable(width="100%", thickness=1, color=PRIMARY, spaceBefore=2, spaceAfter=10))

    glossary_data = [
        [Paragraph("<b>Institutional Term</b>", table_cell_bold), Paragraph("<b>Official Definition & Context</b>", table_cell_bold)],
        [Paragraph("Admin Ceiling", table_cell), Paragraph("The maximum Read, Write, and Edit boundary permitted to a Branch Hub by Central Directorate Admin.", table_cell)],
        [Paragraph("Branch Hub", table_cell), Paragraph("An SGPC institution, college, school, or administrative entity registered as a tenant in the system.", table_cell)],
        [Paragraph("Staff Dossier", table_cell), Paragraph("The authoritative personnel master document containing biometric ID, pay scale, official designation, and credentials.", table_cell)],
        [Paragraph("BRS Desk", table_cell), Paragraph("Bank Reconciliation Statement desk pairing institutional cash book vouchers with external bank passbook records.", table_cell)],
        [Paragraph("Muster Roll", table_cell), Paragraph("Official biometric and attendance punch register certifying days worked for monthly payroll calculation.", table_cell)],
        [Paragraph("DAK Register", table_cell), Paragraph("Central communication dispatch log tracking institutional letters, sanction orders, and official notices.", table_cell)],
        [Paragraph("FYE Rollover", table_cell), Paragraph("Financial Year End procedure archiving closing ledgers and rolling over advances and store asset balances.", table_cell)],
    ]
    gl_table = Table(glossary_data, colWidths=[140, 340])
    gl_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), BG_LIGHT),
        ('BOX', (0,0), (-1,-1), 1, BORDER_LIGHT),
        ('INNERGRID', (0,0), (-1,-1), 0.5, BORDER_LIGHT),
        ('TOPPADDING', (0,0), (-1,-1), 5),
        ('BOTTOMPADDING', (0,0), (-1,-1), 5),
    ]))
    story.append(gl_table)

    story.append(PageBreak())

    # =========================================================================
    # CHAPTER 21: APPENDIX — COMPLETE MODULE & ROUTE INVENTORY
    # =========================================================================
    story.append(Paragraph("CHAPTER 21: APPENDIX — COMPLETE ROUTE INVENTORY", h1_style))
    story.append(HRFlowable(width="100%", thickness=1, color=PRIMARY, spaceBefore=2, spaceAfter=10))

    story.append(Paragraph("21.1 Discovered Dashboard Routes & Implementation Map", h2_style))

    routes_data = [
        [Paragraph("<b>Route / Path</b>", table_cell_bold), Paragraph("<b>Domain / Module</b>", table_cell_bold), Paragraph("<b>Authorized Roles</b>", table_cell_bold), Paragraph("<b>Implementation Status</b>", table_cell_bold)],
        [Paragraph("/dashboard", table_cell), Paragraph("Main KPI Dashboard", table_cell), Paragraph("All Roles", table_cell), Paragraph("Verified & Live", table_cell)],
        [Paragraph("/dashboard/user-management", table_cell), Paragraph("User & Permission Bench", table_cell), Paragraph("Admin, Branch", table_cell), Paragraph("Verified & Live", table_cell)],
        [Paragraph("/dashboard/salary", table_cell), Paragraph("Salary & Payroll Desk", table_cell), Paragraph("Admin, Branch, Staff", table_cell), Paragraph("Verified & Live", table_cell)],
        [Paragraph("/dashboard/attendance", table_cell), Paragraph("Biometric Muster Logs", table_cell), Paragraph("Admin, Branch, Staff", table_cell), Paragraph("Verified & Live", table_cell)],
        [Paragraph("/dashboard/leaves", table_cell), Paragraph("Leave Sanction Register", table_cell), Paragraph("Admin, Branch, Staff", table_cell), Paragraph("Verified & Live", table_cell)],
        [Paragraph("/dashboard/advances", table_cell), Paragraph("Staff Advance Floats", table_cell), Paragraph("Admin, Branch, Staff", table_cell), Paragraph("Verified & Live", table_cell)],
        [Paragraph("/dashboard/banking", table_cell), Paragraph("Bank Passbooks & Ledger", table_cell), Paragraph("Admin, Branch", table_cell), Paragraph("Verified & Live", table_cell)],
        [Paragraph("/dashboard/cheque-register", table_cell), Paragraph("Cheque Instrument Desk", table_cell), Paragraph("Admin, Branch", table_cell), Paragraph("Verified & Live", table_cell)],
        [Paragraph("/dashboard/brs", table_cell), Paragraph("Bank Reconciliation (BRS)", table_cell), Paragraph("Admin, Branch", table_cell), Paragraph("Verified & Live", table_cell)],
        [Paragraph("/dashboard/fee-management", table_cell), Paragraph("Fee Hub & Concessions", table_cell), Paragraph("Admin, Branch, Staff", table_cell), Paragraph("Verified & Live", table_cell)],
        [Paragraph("/dashboard/student", table_cell), Paragraph("Student Master Registry", table_cell), Paragraph("Admin, Branch, Staff", table_cell), Paragraph("Verified & Live", table_cell)],
        [Paragraph("/dashboard/bill-management", table_cell), Paragraph("Procurement & Bills", table_cell), Paragraph("Admin, Branch, Staff", table_cell), Paragraph("Verified & Live", table_cell)],
        [Paragraph("/dashboard/bills-approval", table_cell), Paragraph("Directorate Bill Sanctions", table_cell), Paragraph("Admin Only", table_cell), Paragraph("Verified & Live", table_cell)],
        [Paragraph("/dashboard/store", table_cell), Paragraph("Central Store & Assets", table_cell), Paragraph("Admin, Branch, Staff", table_cell), Paragraph("Verified & Live", table_cell)],
        [Paragraph("/dashboard/timetable", table_cell), Paragraph("Timetable & Substitution", table_cell), Paragraph("Branch, Faculty", table_cell), Paragraph("Verified & Live", table_cell)],
        [Paragraph("/dashboard/digital-diary", table_cell), Paragraph("Digital Diary Homework", table_cell), Paragraph("Branch, Faculty", table_cell), Paragraph("Verified & Live", table_cell)],
        [Paragraph("/dashboard/id-cards", table_cell), Paragraph("PVC ID Cards & Passes", table_cell), Paragraph("Branch, Staff", table_cell), Paragraph("Verified & Live", table_cell)],
        [Paragraph("/dashboard/bus-pass", table_cell), Paragraph("Transit Bus Pass System", table_cell), Paragraph("Branch, Staff", table_cell), Paragraph("Verified & Live", table_cell)],
        [Paragraph("/dashboard/certificates", table_cell), Paragraph("Certificate Generator", table_cell), Paragraph("Admin, Branch, Staff", table_cell), Paragraph("Verified & Live", table_cell)],
        [Paragraph("/dashboard/dispatch", table_cell), Paragraph("DAK Communication Reg", table_cell), Paragraph("All Roles", table_cell), Paragraph("Verified & Live", table_cell)],
        [Paragraph("/dashboard/fleet", table_cell), Paragraph("Institutional Fleet Logs", table_cell), Paragraph("Admin, Branch", table_cell), Paragraph("Verified & Live", table_cell)],
        [Paragraph("/dashboard/feedback", table_cell), Paragraph("Grievance & Feedback", table_cell), Paragraph("All Roles", table_cell), Paragraph("Verified & Live", table_cell)],
        [Paragraph("/dashboard/workflows", table_cell), Paragraph("Approval Workflow Matrix", table_cell), Paragraph("Admin Only", table_cell), Paragraph("Verified & Live", table_cell)],
        [Paragraph("/dashboard/surveys", table_cell), Paragraph("Institutional Surveys", table_cell), Paragraph("Admin, Branch", table_cell), Paragraph("Verified & Live", table_cell)],
        [Paragraph("/dashboard/reports", table_cell), Paragraph("Audit & Balance Sheets", table_cell), Paragraph("Admin, Branch, Executive", table_cell), Paragraph("Verified & Live", table_cell)],
        [Paragraph("/dashboard/super-admin", table_cell), Paragraph("Root Governance Center", table_cell), Paragraph("Super Admin Only", table_cell), Paragraph("Verified & Live", table_cell)],
    ]
    routes_table = Table(routes_data, colWidths=[140, 140, 110, 90])
    routes_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), BG_LIGHT),
        ('BOX', (0,0), (-1,-1), 1, BORDER_LIGHT),
        ('INNERGRID', (0,0), (-1,-1), 0.5, BORDER_LIGHT),
        ('TOPPADDING', (0,0), (-1,-1), 3.5),
        ('BOTTOMPADDING', (0,0), (-1,-1), 3.5),
    ]))
    story.append(routes_table)

    # Build the Document with NumberedCanvas
    doc.build(story, canvasmaker=NumberedCanvas)
    print(f"Manual successfully built at: {output_path}")

if __name__ == '__main__':
    out_dir = os.path.join(os.getcwd(), 'docs', 'user-manual')
    os.makedirs(out_dir, exist_ok=True)
    pdf_path = os.path.join(out_dir, 'SGPC_Ledger_Enterprise_User_Manual.pdf')
    build_manual_pdf(pdf_path)
