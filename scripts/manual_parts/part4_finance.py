"""
SGPC Ledger Enterprise User Operations Manual - Part 4: Chapters 11 to 13
Covers:
- Chapter 11: Payroll, Salary Setup, Biometric Muster & Pending Salaries
- Chapter 12: Staff Advance Management, Loan Floats & Settlements
- Chapter 13: Student Fee Bureau, Concessions & Daily Collections
"""
import os
from reportlab.platypus import Paragraph, Spacer, PageBreak, HRFlowable, Table, TableStyle
from reportlab.lib import colors
from manual_parts.part1_setup import (
    PRIMARY, SECONDARY, ACCENT, MUTED, BG_LIGHT, BORDER_LIGHT,
    create_screenshot_card, build_callout, build_kv_table, build_grid_table
)

def add_chapters_11_to_13(story, styles):
    # =========================================================================
    # CHAPTER 11: PAYROLL, SALARY SETUP, BIOMETRIC MUSTER & PENDING SALARIES
    # =========================================================================
    story.append(Paragraph("CHAPTER 11: PAYROLL, SALARY SETUP, BIOMETRIC MUSTER & PENDING SALARIES", styles['H1']))
    story.append(HRFlowable(width="100%", thickness=1.5, color=PRIMARY, spaceBefore=2, spaceAfter=8))

    story.append(Paragraph("11.1 Payroll Engine Architecture & Control Center (/dashboard/salary)", styles['H2']))
    story.append(Paragraph(
        "The Salary Desk represents the core personnel accounting engine of SGPC Ledger. It automates: "
        "1) Base contractual pay calculation, 2) Dearness Allowance (DA) and House Rent Allowance (HRA) formulas, "
        "3) Employee Provident Fund (EPF 12% employee + 12% employer contribution), 4) Income Tax TDS deductions, "
        "5) Leave Without Pay (LWP) attendance proration from biometric muster, and 6) Staff advance installment recoveries.",
        styles['Body']
    ))

    story.extend(create_screenshot_card(
        'salary_management.png',
        'Payroll Control Center & Multi-Tier Review Terminal (/dashboard/salary)',
        width=470, height=230
    ))

    story.append(Paragraph("11.2 Salary Setup & Pay Structures (/dashboard/salary?tab=setup)", styles['H2']))
    story.append(Paragraph(
        "Before generating monthly payroll, the institution establishes pay grade bands and statutory allowance formulas. "
        "Configured parameters include: Basic Pay Scale, Grade Pay, DA %, HRA slab (Urban/Rural), Medical Fixed Allowance, "
        "Conveyance Allowance, Special Duties Allowance, and EPF applicability flag.",
        styles['Body']
    ))

    story.extend(create_screenshot_card(
        'salary_setup.png',
        'Salary Setup & Component Rules Configuration Bench (/dashboard/salary?tab=setup)',
        width=470, height=230
    ))

    story.append(build_grid_table(
        ["Salary Component", "Type / Formula", "Regulatory Authority", "Accounting Effect"],
        [
            ["Basic Pay", "Contractual Fixed (Monthly)", "SGPC Service Regulations", "Primary taxable wage base"],
            ["Dearness Allowance (DA)", "Percentage of Basic Pay", "SGPC Executive Circulars", "Compensatory inflation adjustment"],
            ["House Rent Allowance (HRA)", "Fixed / % by Institution City Slab", "Service Rules 1995", "Non-wage compensatory allowance"],
            ["Employee EPF (12%)", "12% of (Basic + DA) capped", "EPF & MP Act 1952", "Mandatory retirement deduction from gross"],
            ["Employer EPF (12%)", "12% matching institutional share", "EPF & MP Act 1952", "Institutional expense posted to branch ledger"],
            ["LWP Deduction", "Gross / Total Days * Absences", "Institutional Muster Audit", "Deduction for unapproved leave / absent days"],
            ["Advance Recovery", "Monthly Amortized Installment", "Staff Loan Sanction Order", "Direct deduction credited against loan balance"],
        ],
        styles, col_widths=[120, 120, 120, 120]
    ))
    story.append(Spacer(1, 8))

    story.append(Paragraph("11.3 Biometric Attendance Synchronization & Daily Muster", styles['H2']))
    story.append(Paragraph(
        "Under <code>/dashboard/attendance</code>, the system audits daily punch timestamps. "
        "Each staff record displays: Total Calendar Days, Days Present, Approved Paid Leaves (Casual/Medical), "
        "Weekly Offs, Gazetted Holidays, and Leave Without Pay (LWP) count. "
        "The payroll engine reads the final approved muster to compute net working days.",
        styles['Body']
    ))

    story.extend(create_screenshot_card(
        'audit_records.png',
        'Biometric Attendance Logs Terminal & Monthly Muster Audit (/dashboard/attendance)',
        width=470, height=230
    ))

    story.append(Paragraph("11.4 Dedicated Pending Salaries Slide (/dashboard/salary?tab=pending-salary)", styles['H2']))
    story.append(Paragraph(
        "A critical enhancement in SGPC Ledger is the dedicated <b>Pending Salaries</b> slide. "
        "Instead of burying unpaid salary liabilities in sub-reports, this operational slide provides real-time tracking of: "
        "1) Unpaid branch salary batches awaiting Directorate sanction, 2) Salary arrears resulting from retroactive grade pay revisions, "
        "and 3) Held disbursements requiring attendance dispute resolution.",
        styles['Body']
    ))

    story.extend(create_screenshot_card(
        'salary_pending.png',
        'Pending Salaries Operational Slide & Directorate Sanction Queue (/dashboard/salary?tab=pending-salary)',
        width=470, height=230
    ))

    story.append(Paragraph("<b>End-to-End Payroll Processing Procedure:</b>", styles['H3']))
    story.append(Paragraph("1. Open <code>/dashboard/salary</code> and select target Financial Year and Month.", styles['Bullet']))
    story.append(Paragraph("2. Verify attendance muster under the <b>Attendance Tab</b>; lock biometric records for the period.", styles['Bullet']))
    story.append(Paragraph("3. Click <b>Generate Payroll Draft</b>. The engine calculates gross earnings, deductions, and net payable.", styles['Bullet']))
    story.append(Paragraph("4. Branch Manager conducts internal verification and clicks <b>Submit to Directorate</b>.", styles['Bullet']))
    story.append(Paragraph("5. Central Directorate Auditor audits variance against baseline and clicks <b>Sanction Batch</b>.", styles['Bullet']))
    story.append(Paragraph("6. Release bank transfer advice sheet and publish encrypted digital payslips to staff dossiers.", styles['Bullet']))

    story.append(PageBreak())

    # =========================================================================
    # CHAPTER 12: STAFF ADVANCE MANAGEMENT, LOAN FLOATS & SETTLEMENTS
    # =========================================================================
    story.append(Paragraph("CHAPTER 12: STAFF ADVANCE MANAGEMENT, LOAN FLOATS & SETTLEMENTS", styles['H1']))
    story.append(HRFlowable(width="100%", thickness=1.5, color=PRIMARY, spaceBefore=2, spaceAfter=8))

    story.append(Paragraph("12.1 Advances Architecture & Institutional Policy (/dashboard/advances)", styles['H2']))
    story.append(Paragraph(
        "SGPC institutions disburse three categories of staff advances: "
        "1) <b>Salary Advances:</b> Short-term emergency advances recovered in 1 to 3 monthly salary deductions, "
        "2) <b>Operational / Purchase Floats:</b> Temporary cash advances issued to staff to make local procurement purchases, settled with bills within 15 days, and "
        "3) <b>Special Institutional Loans:</b> Long-term festival or medical welfare advances sanctioned by central authorities.",
        styles['Body']
    ))

    story.extend(create_screenshot_card(
        'advances_workflow.png',
        'Staff Advances Workflow, Ledger Register & Settlement Desk (/dashboard/advances)',
        width=470, height=230
    ))

    story.append(Paragraph("12.2 Lifecycle of an Advance Request", styles['H2']))
    story.append(build_grid_table(
        ["Workflow Stage", "Responsible Actor", "Required Data & Validations", "Next State in System"],
        [
            ["1. Application", "Staff Member", "Amount requested, purpose, proposed monthly repayment installment count", "Status: 'Pending'"],
            ["2. Branch Review", "Branch Manager", "Inspect existing outstanding balance; verify applicant salary coverage ratio", "Status: 'IN_SUMMARY'"],
            ["3. Directorate Sanction", "Central Auditor / Admin", "Cross-branch audit check; release payment voucher from branch bank", "Status: 'Approved'"],
            ["4. Disbursal", "Branch Cashier", "Record bank cheque / RTGS reference number; credit staff bank account", "Status: 'Disbursed'"],
            ["5. Monthly Recovery", "Payroll Engine", "Auto-deduct installment during salary run; credit advance ledger", "Status: 'Partially Recovered'"],
            ["6. Final Settlement", "System Automation", "When cumulative recoveries equal principal disbursed, advance is closed", "Status: 'Settled'"],
        ],
        styles, col_widths=[90, 100, 180, 110]
    ))
    story.append(Spacer(1, 8))

    story.append(Paragraph("12.3 Advance Settlement with Purchase Invoices", styles['H2']))
    story.append(Paragraph(
        "When an operational float is issued for institutional purchases, the staff member must settle the advance under "
        "<code>/dashboard/advances</code> by uploading vendor tax invoices. If the actual expenditure is less than the advance float, "
        "the staff member refunds the remaining cash to the branch cashier, who issues a receipt to settle the voucher to zero balance.",
        styles['Body']
    ))

    story.append(PageBreak())

    # =========================================================================
    # CHAPTER 13: STUDENT FEE BUREAU, CONCESSIONS & DAILY COLLECTIONS
    # =========================================================================
    story.append(Paragraph("CHAPTER 13: STUDENT FEE BUREAU, CONCESSIONS & DAILY COLLECTIONS", styles['H1']))
    story.append(HRFlowable(width="100%", thickness=1.5, color=PRIMARY, spaceBefore=2, spaceAfter=8))

    story.append(Paragraph("13.1 Fee Management Hub (/dashboard/fee-management)", styles['H2']))
    story.append(Paragraph(
        "Educational institutions (schools, colleges, polytechnics) under SGPC management operate the Fee Management Hub "
        "to handle: 1) Class-wise fee structure configuration, 2) Student fee collection counters, 3) Concession and scholarship waivers, "
        "4) Transport and hostel charges, 5) Fine waivers, and 6) Exportable daily collection registers.",
        styles['Body']
    ))

    story.extend(create_screenshot_card(
        'fee_collection.png',
        'Student Fee Collection Counter, Class Slabs & Concession Registry (/dashboard/fee-management)',
        width=470, height=230
    ))

    story.append(Paragraph("13.2 Daily Cashier Counter Procedure", styles['H2']))
    story.append(Paragraph("1. Open <code>/dashboard/fee-management</code> at the fee collection counter.", styles['Bullet']))
    story.append(Paragraph("2. Search for student by Admission Number, Roll Number, or Name.", styles['Bullet']))
    story.append(Paragraph("3. Inspect pending dues breakdown: Tuition Fee, Annual Fund, Sports Fund, Transport Fee, Previous Arrears.", styles['Bullet']))
    story.append(Paragraph("4. Select Payment Mode: <b>Cash</b>, <b>Cheque / DD</b>, <b>UPI / QR</b>, or <b>Online Bank Gateway</b>.", styles['Bullet']))
    story.append(Paragraph("5. Enter amount tendered. If partial payment, the remaining balance is scheduled as outstanding dues.", styles['Bullet']))
    story.append(Paragraph("6. Click <b>Generate & Print Stamped Receipt</b>. The payment is immediately booked into the Branch Day Book.", styles['Bullet']))

    story.append(Paragraph("13.3 Concessions and Discretionary Waivers", styles['H2']))
    story.append(Paragraph(
        "SGPC policy provides fee concessions for: Merit Scholars, Siblings, Economically Weaker Section (EWS) candidates, and "
        "Amritdhari Sikh students. Every concession applied requires authorization by the College Principal and must include an attached "
        "sanction order number in the student ledger.",
        styles['Body']
    ))

    story.append(PageBreak())
