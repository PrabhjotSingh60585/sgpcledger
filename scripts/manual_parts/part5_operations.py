"""
SGPC Ledger Enterprise User Operations Manual - Part 5: Chapters 14 to 17
Covers:
- Chapter 14: Banking, Cheque Register & Bank Reconciliation (BRS)
- Chapter 15: Fiscal Budgets, Master Heads & Utilization Tracking
- Chapter 16: Procurement, Purchase Orders (PO), Bills & Store
- Chapter 17: Academics, Timetable, ID Cards, Passes & Certificates
"""
import os
from reportlab.platypus import Paragraph, Spacer, PageBreak, HRFlowable, Table, TableStyle
from reportlab.lib import colors
from manual_parts.part1_setup import (
    PRIMARY, SECONDARY, ACCENT, MUTED, BG_LIGHT, BORDER_LIGHT,
    create_screenshot_card, build_callout, build_kv_table, build_grid_table
)

def add_chapters_14_to_17(story, styles):
    # =========================================================================
    # CHAPTER 14: BANKING, CHEQUE REGISTER & BANK RECONCILIATION (BRS)
    # =========================================================================
    story.append(Paragraph("CHAPTER 14: BANKING, CHEQUE REGISTER & BANK RECONCILIATION (BRS)", styles['H1']))
    story.append(HRFlowable(width="100%", thickness=1.5, color=PRIMARY, spaceBefore=2, spaceAfter=8))

    story.append(Paragraph("14.1 Institutional Banking Architecture (/dashboard/banking)", styles['H2']))
    story.append(Paragraph(
        "SGPC institutions maintain designated institutional accounts with nationalized and scheduled banks "
        "(e.g., Punjab & Sind Bank, State Bank of India, HDFC Bank). The Banking Hub manages: "
        "1) Multiple branch bank passbooks, 2) Inward and outward fund transfers, 3) Cheque book leaf inventory, "
        "4) Electronic bank statement imports (CSV/Excel), and 5) Monthly Bank Reconciliation Statements (BRS).",
        styles['Body']
    ))

    story.extend(create_screenshot_card(
        'banking_reconciliation.png',
        'Bank Reconciliation Statement (BRS) Desk & Transaction Pairing Console (/dashboard/brs)',
        width=470, height=230
    ))

    story.append(Paragraph("14.2 Cheque Register Desk (/dashboard/cheque-register)", styles['H2']))
    story.append(Paragraph(
        "All institutional cheque books must be entered into the Cheque Register upon receipt from the bank. "
        "The system records: Cheque Book Series, Starting Leaf Number, Ending Leaf Number, and Linked Bank Account. "
        "When an accountant writes a cheque for vendor payment or salary disbursal, the leaf status updates from <code>Available</code> "
        "to <code>Issued</code>, storing the payee name, voucher number, and issue date.",
        styles['Body']
    ))

    story.append(Paragraph("14.3 Monthly BRS Reconciliation Procedure (/dashboard/brs)", styles['H2']))
    story.append(Paragraph(
        "At the end of every calendar month, the branch accountant reconciles the <b>Institutional Cash Book Bank Column</b> "
        "against the actual <b>Bank Statement / Passbook</b>. The BRS desk displays a side-by-side reconciliation grid:",
        styles['Body']
    ))
    story.append(Paragraph("1. Open <code>/dashboard/brs</code> and select the target Bank Account and Reconciliation Month.", styles['Bullet']))
    story.append(Paragraph("2. Upload the official bank statement file or manually tick passbook entries.", styles['Bullet']))
    story.append(Paragraph("3. Pair issued cheques against bank debits. Identify cheques issued by SGPC but not yet presented by payees.", styles['Bullet']))
    story.append(Paragraph("4. Identify deposits in transit (fees collected and banked on month-end but credited the following month).", styles['Bullet']))
    story.append(Paragraph("5. Record direct bank charges, interest credits, or auto-debits into the cash book via adjustment vouchers.", styles['Bullet']))
    story.append(Paragraph("6. Ensure the Net Reconciled Difference equals exactly ₹0.00, then click <b>Lock Monthly BRS</b>.", styles['Bullet']))

    story.append(PageBreak())

    # =========================================================================
    # CHAPTER 15: FISCAL BUDGETS, MASTER HEADS & UTILIZATION TRACKING
    # =========================================================================
    story.append(Paragraph("CHAPTER 15: FISCAL BUDGETS, MASTER HEADS & UTILIZATION TRACKING", styles['H1']))
    story.append(HRFlowable(width="100%", thickness=1.5, color=PRIMARY, spaceBefore=2, spaceAfter=8))

    story.append(Paragraph("15.1 SGPC Official Budget System (/dashboard/budgets)", styles['H2']))
    story.append(Paragraph(
        "SGPC operates under statutory annual fiscal budgets sanctioned by the General House. "
        "The Budget System in SGPC Ledger (<code>/dashboard/budgets</code>) manages: "
        "1) Master Budget Head Directory, 2) Annual proposed vs. sanctioned allocations, 3) Branch-level budget limits, "
        "4) Real-time actuals expenditure tracking, and 5) Variance analysis and over-budget blocking.",
        styles['Body']
    ))

    story.extend(create_screenshot_card(
        'budget_system.png',
        'Institutional Budget Allocations, Schedule 2026-27 & Actuals Tracker (/dashboard/budgets)',
        width=470, height=230
    ))

    story.append(Paragraph("15.2 Master Budget Heads & Code Hierarchy", styles['H2']))
    story.append(build_grid_table(
        ["Head Code", "Master Budget Head Title", "Category", "Typical Expenditure / Inflow Items"],
        [
            ["H-101", "Dharam Parchar & Religious Services", "Expenditure", "Preachers honorarium, Gurmat samagams, religious literature"],
            ["H-201", "Educational Institutions Operational", "Expenditure", "Faculty salaries, library journals, laboratory equipment"],
            ["H-301", "General Administration & Establishment", "Expenditure", "Office printing, audit fees, communication, fleet fuel"],
            ["H-401", "Capital Infrastructure & Buildings", "Capital Outlay", "Gurdwara sarai construction, college building expansion"],
            ["H-501", "Langad & Community Kitchen", "Operational", "Ration provisions, wheat grain purchases, cooking fuel LPG"],
            ["H-801", "Golak Inflows & Voluntary Offerings", "Income", "Branch cash counter offerings, online donation gateways"],
            ["H-802", "Student Tuition & Term Fees", "Income", "Academic college and school tuition receipts"],
        ],
        styles, col_widths=[75, 160, 85, 160]
    ))
    story.append(Spacer(1, 8))

    story.append(Paragraph("15.3 Over-Budget Warning and Ceiling Control", styles['H2']))
    story.append(Paragraph(
        "When an accountant drafts a purchase order or expense voucher linked to a budget head, the engine queries the cumulative actuals spent. "
        "If the transaction causes total expenditure to exceed the sanctioned ceiling, the system flags a <b>Budget Variance Warning</b>. "
        "Expenditure exceeding sanctioned limits requires an official supplementary budget resolution approved by the Executive Committee.",
        styles['Body']
    ))

    story.append(PageBreak())

    # =========================================================================
    # CHAPTER 16: PROCUREMENT, PURCHASE ORDERS (PO), BILLS & STORE
    # =========================================================================
    story.append(Paragraph("CHAPTER 16: PROCUREMENT, PURCHASE ORDERS (PO), BILLS & STORE", styles['H1']))
    story.append(HRFlowable(width="100%", thickness=1.5, color=PRIMARY, spaceBefore=2, spaceAfter=8))

    story.append(Paragraph("16.1 Procurement & Bill Processing Cycle (/dashboard/bill-management)", styles['H2']))
    story.append(Paragraph(
        "To enforce institutional financial controls, all material purchases follow a strict multi-tier approval lifecycle: "
        "Purchase Requisition → Purchase Order (PO) → Physical Store Receipt → Accountant Bill Verification → Payment Disbursal.",
        styles['Body']
    ))

    story.extend(create_screenshot_card(
        'bill_processing.png',
        'Procurement Pipeline, Vendor Directory & Bill Review Terminal (/dashboard/bill-management)',
        width=470, height=230
    ))

    story.append(Paragraph("16.2 Executive Purchase Order Approval Threshold", styles['H2']))
    story.append(Paragraph(
        "In accordance with SGPC financial circulars, procurement orders are subjected to automatic value routing: "
        "• <b>Orders ≤ ₹5,000:</b> Can be sanctioned directly by the local Branch Manager / Principal. "
        "• <b>Orders > ₹5,000:</b> Automatically route to the <b>Executive Secretariat</b> for executive approval before order release.",
        styles['Body']
    ))

    story.append(Paragraph("16.3 Store Receiving & Fixed Asset Capitalization", styles['H2']))
    story.append(Paragraph(
        "When goods arrive at the branch, the storekeeper opens <code>/dashboard/store</code> and records a <b>Goods Inward Receipt</b>. "
        "The storekeeper verifies physical quantity and undamaged condition. "
        "If items are capital assets (computers, air conditioners, furniture), the system auto-creates records in the <b>Fixed Asset Register</b> (<code>/dashboard/inventory</code>) "
        "and assigns institutional serial tags.",
        styles['Body']
    ))

    story.append(PageBreak())

    # =========================================================================
    # CHAPTER 17: ACADEMICS, TIMETABLE, ID CARDS, PASSES & CERTIFICATES
    # =========================================================================
    story.append(Paragraph("CHAPTER 17: ACADEMICS, TIMETABLE, ID CARDS, PASSES & CERTIFICATES", styles['H1']))
    story.append(HRFlowable(width="100%", thickness=1.5, color=PRIMARY, spaceBefore=2, spaceAfter=8))

    story.append(Paragraph("17.1 Timetable & Teacher Substitution Management (/dashboard/timetable)", styles['H2']))
    story.append(Paragraph(
        "The Academic Timetable suite handles class-wise scheduling, weekly teacher workload distribution, and daily lecture tracking. "
        "When a faculty member is granted leave under <code>/dashboard/leaves</code>, the Timetable Substitution Engine automatically "
        "identifies free teachers with matching subject specializations and assigns substitution periods.",
        styles['Body']
    ))

    story.extend(create_screenshot_card(
        'timetable_academics.png',
        'Class Time Table, Teacher Workload & Substitution Studio (/dashboard/timetable)',
        width=470, height=230
    ))

    story.append(Paragraph("17.2 PVC ID Card Generation & Bus Passes (/dashboard/id-cards)", styles['H2']))
    story.append(Paragraph(
        "Institutional branches can design and mass-print standardized PVC identity cards for students and faculty. "
        "Cards incorporate high-resolution photographs, biometric ID barcodes, blood group tags, and emergency guardian contacts. "
        "The <b>Bus Pass</b> module (<code>/dashboard/bus-pass</code>) issues transit permits linked to specific institutional bus routes.",
        styles['Body']
    ))

    story.extend(create_screenshot_card(
        'idcards_passes.png',
        'PVC ID Card Studio, Transit Bus Pass Generator & Print Layouts (/dashboard/id-cards)',
        width=470, height=230
    ))

    story.append(Paragraph("17.3 Official Institutional Certificate Generator (/dashboard/certificates)", styles['H2']))
    story.append(Paragraph(
        "Institutions generate tamper-proof official certificates: Character Certificates, Course Completion Certificates, "
        "Sports Achievement Awards, and Transfer Certificates (TC). Certificates include verifiable cryptographic hashes "
        "and QR codes allowing employers or universities to verify certificate authenticity online.",
        styles['Body']
    ))

    story.extend(create_screenshot_card(
        'certificates_generator.png',
        'Official Certificate Template Studio & Verification Registry (/dashboard/certificates)',
        width=470, height=230
    ))

    story.append(PageBreak())
