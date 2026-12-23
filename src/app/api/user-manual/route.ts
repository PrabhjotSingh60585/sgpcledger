import { NextResponse } from 'next/server';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

export const dynamic = 'force-dynamic';

interface ManualPdfChapter {
  num: string;
  title: string;
  route: string;
  roles: string;
  summary: string;
  features: string[];
  steps: string[];
}

const PDF_CHAPTERS: ManualPdfChapter[] = [
  {
    num: '1',
    title: 'Authentication, Multi-Portals & Access Control',
    route: '/login',
    roles: 'All Authorised Roles',
    summary:
      'Unified sign-in hub routing each user to their authorised EduLedger portal with 2FA TOTP verification and server-enforced tenant isolation.',
    features: [
      'Streamlined portals: Institution/Branch, Admin/Auditor, Principal, Central Executive, Staff, and Student.',
      'Legacy accounts are safely redirected to active portals without data loss.',
      'Google Authenticator 2FA TOTP enforced for privileged financial and admin roles.',
      'Server-side session claims enforce tenant and branch boundaries on every API request.',
    ],
    steps: [
      'Open /login and select your assigned portal.',
      'Sign in with registered email/ID and passphrase; complete 2FA when prompted.',
      'Confirm active institution/branch and Financial Year in the top header.',
      'Use the EN | Hindi | Punjabi segmented tabs or globe menu to switch languages.',
    ],
  },
  {
    num: '2',
    title: 'Society, Trust & Branch Hierarchy 2.0',
    route: '/api/admin/org-hierarchy',
    roles: 'Super Admin, Central Admin, Executive, Auditor',
    summary:
      'Configurable organisation tree (Society/Trust -> Zone -> Institution -> Branch/Campus -> Department -> Cost Centre) with sibling isolation, temporary delegation expiry, and inter-entity consolidation.',
    features: [
      '5 built-in templates: Single School, Trust with Schools, Zonal Society, College Group, Multi-Campus Management.',
      'Strict sibling isolation: Branch A cannot read Branch B records inside the same society.',
      'Automatic delegation expiry at endsAt with full revocation audit trail.',
      'Consolidation engine eliminates inter-entity transfers to avoid double-counting.',
      'Maker-checker validation blocks self-approval where segregation of duties applies.',
    ],
    steps: [
      'Select the governance template matching your society or trust.',
      'Create OrganisationNode and LegalEntity records with effective dates via /api/admin/org-hierarchy.',
      'Assign node-scoped memberships and time-bound temporary delegations.',
      'Configure parent-to-child budget allocations and inter-entity elimination accounts.',
    ],
  },
  {
    num: '3',
    title: 'Financial Accounting Centre (Unified Workspace)',
    route: '/dashboard/accounts',
    roles: 'Central Admin, Branch/Principal, Accounts Officer, Auditor',
    summary:
      'Merged Account Management and Tally Integration workspace backed by posted-journal integrity, Trial Balance, Cash/Bank Books, BRS, and approval-gated vouchers.',
    features: [
      '10 unified tabs: Overview, Chart of Accounts, Tally Integration, Vouchers, Ledgers, Reconciliation, Bank & Cash, Controls & Audit, Periods, Reports.',
      'Posted-journal integrity detects unbalanced entries and duplicate source keys.',
      'Voucher lifecycle: Draft -> Submitted -> Approved -> Posted -> Reconciled -> Locked.',
      'Configurable approval thresholds (e.g. below/above Rs. 5,000) and period locking.',
    ],
    steps: [
      'Open /dashboard/accounts and verify active institution, Financial Year, and source filter.',
      'Import and map Tally masters before posting external vouchers.',
      'Create balanced Receipt, Payment, Contra, or Journal vouchers with attachments.',
      'Run Bank & Tally reconciliation and lock closed financial periods.',
    ],
  },
  {
    num: '4',
    title: 'Fee Management & Payment Gateway',
    route: '/dashboard/fee-management',
    roles: 'Central Admin, Branch/Principal, Cashier, Accounts Officer',
    summary:
      'Versioned fee demand, concessions, fines, counter/online collections, historical inactive student balances, and automated settlement reconciliation.',
    features: [
      'Separate reporting for active student strength vs historical/inactive liabilities.',
      'UPI / QR / POS gateway verification with idempotent webhook settlement.',
      'Defaulter ageing, concession/waiver audit trail, and class-wise recovery comparisons.',
    ],
    steps: [
      'Configure fee slabs and verify active payment gateway health.',
      'Allocate fee structures and approved scholarships/concessions.',
      'Collect cash/bank/UPI payments and issue unique receipts.',
      'Reconcile online settlements against bank credits in Accounts.',
    ],
  },
  {
    num: '5',
    title: 'Institutional Budget & Grant Management',
    route: '/dashboard/budgets',
    roles: 'Central Admin, Executive, Branch/Principal, Accounts Officer',
    summary:
      'Head-wise budgeting, custom group/head creation, parent-to-child allocations, purchase commitments, grant utilisation tracking, and clean PDF/Excel exports.',
    features: [
      'Custom budget groups and heads alongside predefined institutional templates.',
      'Tracks Approved Allocation, Commitments, Actual Expenditure, and Remaining Balance.',
      'Alerts for overspend, unspent allocations, expiring grants, and missing proofs.',
    ],
    steps: [
      'Select Financial Year and institution or consolidated view.',
      'Enter estimates and proposed next-year demand under each head.',
      'Submit through approval workflow and lock sanctioned limits.',
      'Track live variance against posted vouchers and export PDF/Excel.',
    ],
  },
  {
    num: '6',
    title: 'Salary Approval & Payroll Desk',
    route: '/dashboard/salary',
    roles: 'Central Admin, Executive, Branch/Principal, HR/Payroll Officer',
    summary:
      'Attendance-linked payroll with Grant-in-Aid splits (Govt Share + Branch/School Share), drafts, audit verification, revisions, claims, and bank disbursement tracking.',
    features: [
      '7 tabs: Overview, Salary Drafts, Salary Audit, Final Review, Disbursement, Revisions & Claims, Reports.',
      'Modes: Fully Management Paid, Grant-in-Aid (Govt + Branch / School Share %), and contract modes.',
      'Attendance, CL/LWP, and advance recovery deductions flow directly into payroll.',
    ],
    steps: [
      'Confirm biometric exceptions and leaves are locked for the month.',
      'Generate drafts and verify Govt Share, Branch / School Share, and deductions.',
      'Complete audit check and final approval.',
      'Record bank advice evidence and reconcile totals with General Ledger.',
    ],
  },
  {
    num: '7',
    title: 'Biometric Cloud Control Centre 2.0 & Offline Upload',
    route: '/dashboard/attendance',
    roles: 'Central Admin, Branch/Principal, HR/Payroll Officer',
    summary:
      'Cloud-first biometric hub with real device ID discovery, date-wise Live Logs (no manual serial gate), Offline Upload fallback, and calculated Daily Attendance Register.',
    features: [
      'No manual serial-number gate to view date-wise punches.',
      'Real Device ID resolver blocks missing/unverified IDs with no fake fallback.',
      'Offline Upload tab imports CSV/TXT/DAT punch exports when devices are offline.',
      'First-In / Last-Out calculation, burst duplicate filtering, missing-punch alerts, leave precedence.',
    ],
    steps: [
      'Open /dashboard/attendance and verify Cloud API connection status.',
      'Select Today, Yesterday, or custom dates to filter logs and export CSV.',
      'Use Offline Upload tab if a terminal is disconnected or awaiting poll.',
      'Review unmapped IDs and missing punches before locking attendance.',
    ],
  },
  {
    num: '8',
    title: 'Timetable Studio 2.0 & AI Substitution Planner',
    route: '/dashboard/timetable',
    roles: 'Branch/Principal, Academic Coordinator, Central Admin',
    summary:
      'Connects live biometric attendance and approved leaves to scheduled periods to detect vacant slots and rank clash-free substitute teachers.',
    features: [
      'Distinguishes Present, Late, Early Departure, Absent, Approved Leave, Missing Punch, Pending Sync.',
      'Sync outages never falsely mark a teacher absent.',
      'Ranks substitutes by subject qualification, free slot, and daily/weekly workload cap.',
    ],
    steps: [
      'Review daily teacher availability synced from Biometric Cloud.',
      'Inspect automatically flagged vacant periods.',
      'Confirm recommended substitutes or override manually (hard clashes blocked).',
      'Publish daily Substitution Register and maintain workload history.',
    ],
  },
  {
    num: '9',
    title: 'Academics, Admissions & Student Portal',
    route: '/dashboard/students',
    roles: 'Branch/Principal, Teacher/Staff, Student/Parent',
    summary:
      'Complete student lifecycle from enquiry to alumni, enrollment/gender reports, examinations, and upgraded Student self-service portal.',
    features: [
      'Academic Reports tab with admission/enrollment totals and boys/girls breakdown.',
      'Student Portal with profile summary, attendance, timetable, fee receipts, and CSV exports.',
    ],
    steps: [
      'Capture enquiries, verify documents, and assign classes/sections.',
      'Run Academic Reports for enrollment and gender strength summaries.',
      'Students/parents sign in at /login/student for receipts, attendance, and notices.',
    ],
  },
  {
    num: '10',
    title: 'Inventory, Procurement & Fixed Assets',
    route: '/dashboard/inventory',
    roles: 'Central Admin, Branch/Principal, Store Officer',
    summary:
      'Transaction-backed central stock, branch stores, purchase requisitions, GRN verification, invoice matching, and separate fixed asset register.',
    features: [
      'Stock increases only after verified physical receipt (GRN), never on PO creation alone.',
      'Separate Fixed Assets register with tag/QR, valuation, custodian, and disposal history.',
    ],
    steps: [
      'Submit requisition, compare quotes, check budget, and issue PO.',
      'Post verified GRN against delivery challan and invoice.',
      'Register capital assets separately with custodian and location.',
    ],
  },
  {
    num: '11',
    title: 'Transport & Fleet Management',
    route: '/dashboard/fleet',
    roles: 'Central Admin, Branch/Principal, Transport Officer',
    summary:
      'Vehicle masters, document expiry tracking, drivers/attendants, routes/stops, capacity checks, and fuel/maintenance cost records.',
    features: [
      'Tracks insurance, fitness, permit, pollution, and driver licence expiries.',
      'Capacity validation and route-wise student rosters.',
    ],
    steps: [
      'Register vehicles, licences, and renewal dates.',
      'Assign routes/stops and verify capacity limits.',
      'Log fuel and repair invoices linked to Accounts.',
    ],
  },
  {
    num: '12',
    title: 'Dispatch, DAK & Communication Hub',
    route: '/dashboard/dispatch',
    roles: 'Central Admin, Branch/Principal, Office Clerk',
    summary:
      'Sequential inward/outward mail registry, multilingual letter editor, notices, messaging, and grievance tracking.',
    features: [
      'Postal tracking numbers, attached scans, and chronological diary register.',
      'Multilingual letterhead editor (English, Hindi, Punjabi).',
    ],
    steps: [
      'Log incoming and outgoing mail with sequential numbers and scans.',
      'Draft official memos in the multilingual Letter Editor.',
      'Export Diary Register to Excel or PDF for audit.',
    ],
  },
  {
    num: '13',
    title: 'Reporting & Document Studio',
    route: '/dashboard/reports',
    roles: 'All Authorised Roles (Scope-Filtered)',
    summary:
      'Unified report catalogue and reusable template designer spanning Finance, Fees, Salary, Attendance, Inventory, Transport, Budgets, and Academics.',
    features: [
      'Single report registry eliminating duplicate module definitions.',
      'Custom headers, footers, signatory blocks, and consistent PDF/Excel output.',
    ],
    steps: [
      'Filter catalogue by module, favourites, or Financial Year.',
      'Verify institution scope and date range before exporting.',
      'Save reusable layouts in Report Templates.',
    ],
  },
  {
    num: '14',
    title: 'Floating AI & Voice Assistant (Vercel AI Gateway)',
    route: '/dashboard/ai-connect',
    roles: 'All Authorised Users (Role-Scoped)',
    summary:
      'Floating assistant powered centrally by Vercel AI Gateway with English, Hindi, and Punjabi voice commands, speech output, and live ERP Q&A.',
    features: [
      'Central Vercel AI Gateway routing with no client-side provider keys.',
      'Voice recognition and text-to-speech in English, Hindi, and Punjabi.',
      'Read-only queries execute immediately; sensitive writes require explicit human confirmation.',
    ],
    steps: [
      'Click the floating EduLedger AI icon on any screen or open /dashboard/ai-connect.',
      'Type or speak commands such as "Open Fee Management".',
      'Verify filters and approve sensitive changes in standard ERP workflows.',
    ],
  },
  {
    num: '15',
    title: 'Multi-Language Support (8 Languages & RTL)',
    route: '/dashboard',
    roles: 'All Users',
    summary:
      'Switch instantly between English, Hindi, Punjabi, Marathi, Gujarati, Bengali, Tamil, and Urdu (automatic RTL) across web and desktop.',
    features: [
      'Segmented EN | Hindi | Punjabi tabs plus globe dropdown for all 8 languages.',
      'Automatic RTL layout (dir="rtl") when Urdu is selected.',
      'Global DOM translation preserves numbers, currency symbols, and restores English cleanly.',
    ],
    steps: [
      'Click the EN | Hindi | Punjabi tabs in the top navbar or homepage header.',
      'Open the globe menu for Marathi, Gujarati, Bengali, Tamil, or Urdu.',
      'Preference persists automatically across sessions.',
    ],
  },
  {
    num: '16',
    title: 'Diagnostics, Security & Recovery',
    route: '/dashboard/help',
    roles: 'All Users (Escalation Scoped)',
    summary:
      'Troubleshooting steps for cloud biometric sync, payment gateways, AI gateway policies, cache refresh, and desktop auto-update.',
    features: [
      'Honest diagnostics for connectivity, pending device poll, and unmapped staff IDs.',
      'Redacted AI Gateway error reporting without exposing credentials or PII.',
      'Clear Cache & Boost resets stale service worker caches safely.',
    ],
    steps: [
      'Verify biometric sync status in /dashboard/attendance; use Offline Upload if disconnected.',
      'Run Test Connection in Fee Management for online gateway checks.',
      'Use Clear Cache & Boost from sidebar footer after major updates.',
      'Raise support tickets from /dashboard/help with module name and error code.',
    ],
  },
];

const ROUTE_INVENTORY = [
  ['/login', 'Universal Multi-Portal Login Hub', 'Public'],
  ['/dashboard', 'Executive & Institutional Dashboard', 'Authenticated'],
  ['/api/admin/org-hierarchy', 'Society/Trust & Branch Hierarchy 2.0 API', 'Central Admin / Exec'],
  ['/dashboard/accounts', 'Financial Accounting Centre (10 Unified Tabs)', 'Admin / Accounts / Auditor'],
  ['/dashboard/fee-management', 'Fee Management & Gateway Setup', 'Admin / Cashier / Principal'],
  ['/dashboard/budgets', 'Institutional Budget & Grant Management', 'Admin / Exec / Principal'],
  ['/dashboard/salary', 'Salary Approval & Payroll Desk (7 Tabs)', 'Admin / HR / Exec'],
  ['/dashboard/attendance', 'Biometric Cloud Control Centre 2.0 & Offline Upload', 'Admin / HR / Principal'],
  ['/dashboard/timetable', 'Timetable Studio 2.0 & AI Substitution Planner', 'Principal / Coordinator'],
  ['/dashboard/students', 'Student Lifecycle & Admissions', 'Principal / Staff'],
  ['/dashboard/inventory', 'Inventory, Procurement & Fixed Assets', 'Store / Principal / Admin'],
  ['/dashboard/fleet', 'Transport & Fleet Management', 'Transport / Principal'],
  ['/dashboard/dispatch', 'Dispatch, DAK & Communication Hub', 'Clerk / Principal / Admin'],
  ['/dashboard/reports', 'Reporting & Document Studio', 'Scope-Filtered Roles'],
  ['/dashboard/ai-connect', 'AI Connect Centre & Voice Assistant', 'Authorised Roles'],
  ['/dashboard/user-manual', 'Interactive Operations Manual & PDF', 'All Stakeholders'],
  ['/dashboard/help', 'Help Desk & Diagnostics', 'All Stakeholders'],
];

const NAVY: [number, number, number] = [15, 23, 42];
const ACCENT: [number, number, number] = [217, 119, 6];
const SLATE: [number, number, number] = [71, 85, 105];
const BORDER: [number, number, number] = [203, 213, 225];
const SOFT_BG: [number, number, number] = [248, 250, 252];

export async function GET() {
  try {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const margin = 16;
    const contentW = pageW - margin * 2;

    // -----------------------------------------------------------------------
    // PAGE 1 — COVER PAGE
    // -----------------------------------------------------------------------
    doc.setFillColor(...NAVY);
    doc.rect(0, 0, pageW, 66, 'F');
    doc.setFillColor(...ACCENT);
    doc.rect(0, 66, pageW, 2.5, 'F');

    doc.setTextColor(251, 191, 36);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('EDULEDGER 2.0  |  ENTERPRISE INSTITUTIONAL ERP', margin, 22);

    doc.setTextColor(255, 255, 255);
    doc.setFontSize(28);
    doc.text('EduLedger Operations', margin, 40);
    doc.text('& User Manual', margin, 52);

    doc.setTextColor(...SLATE);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(11);
    doc.text(
      'Standard Operating Procedures (SOP) for Multi-Society Governance, Financial Accounting,',
      margin,
      82
    );
    doc.text(
      'Payroll, Biometric Cloud 2.0, AI Timetable Substitution, Voice Assistant & 8-Language Support.',
      margin,
      89
    );

    autoTable(doc, {
      startY: 106,
      margin: { left: margin, right: margin },
      theme: 'grid',
      headStyles: { fillColor: NAVY, textColor: 255, fontSize: 9, fontStyle: 'bold' },
      bodyStyles: { fontSize: 9.5, textColor: NAVY, cellPadding: 4 },
      columnStyles: { 0: { fontStyle: 'bold', cellWidth: 55, fillColor: SOFT_BG } },
      head: [['Document Metadata', 'Details']],
      body: [
        ['Platform Name', 'EduLedger 2.0 — Enterprise Institutional ERP'],
        ['Document Version', 'v2.0.0-Enterprise (Current Production Baseline)'],
        ['Prepared Date', '23 December 2026'],
        ['Target Scope', 'Schools, Colleges, Trusts, Societies & Multi-Branch Networks'],
        ['Security Baseline', 'Tenant Isolation, 2FA TOTP, Server-Side RBAC, Maker-Checker Audit'],
        ['Supported Languages', 'English, Hindi, Punjabi, Marathi, Gujarati, Bengali, Tamil, Urdu (RTL)'],
        ['Deployment Targets', 'Web Cloud App, PWA, Electron Desktop App'],
        ['Screenshots Note', 'Live UI screenshot refresh pending Playwright capture; SOP text is fully updated to v2.0.'],
      ],
    });

    const noteY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 195;
    doc.setFillColor(254, 243, 199);
    doc.setDrawColor(245, 158, 11);
    doc.roundedRect(margin, noteY + 12, contentW, 28, 2, 2, 'FD');
    doc.setTextColor(146, 64, 14);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text('OPERATIONAL GOVERNANCE NOTICE', margin + 5, noteY + 20);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    const noticeLines = doc.splitTextToSize(
      'This manual supersedes legacy v3.2.0 documentation. All financial postings, approvals, attendance locks, and hierarchy changes remain subject to role-based access control and server-side audit trails. Never expose secrets, API keys, or cross-tenant records.',
      contentW - 10
    );
    doc.text(noticeLines, margin + 5, noteY + 27);

    // -----------------------------------------------------------------------
    // PAGE 2 — TABLE OF CONTENTS
    // -----------------------------------------------------------------------
    doc.addPage();
    doc.setTextColor(...NAVY);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.text('Table of Contents', margin, 26);
    doc.setDrawColor(...ACCENT);
    doc.setLineWidth(0.8);
    doc.line(margin, 29, pageW - margin, 29);

    autoTable(doc, {
      startY: 36,
      margin: { left: margin, right: margin },
      theme: 'striped',
      headStyles: { fillColor: NAVY, textColor: 255, fontSize: 8.5, fontStyle: 'bold' },
      bodyStyles: { fontSize: 8.5, textColor: NAVY, cellPadding: 3 },
      columnStyles: {
        0: { cellWidth: 16, fontStyle: 'bold' },
        1: { cellWidth: 108 },
        2: { cellWidth: 54, font: 'courier', fontSize: 7.5 },
      },
      head: [['Ch.', 'Operational Chapter', 'Primary Route']],
      body: [
        ...PDF_CHAPTERS.map((c) => [c.num, c.title, c.route]),
        ['App A', 'Complete Module & Route Inventory', '/dashboard/*'],
        ['App B', 'Acceptance & Quality Sign-Off', 'Governance'],
      ],
    });

    // -----------------------------------------------------------------------
    // CHAPTER PAGES (4 chapters per 2 pages, flowing automatically without clipping)
    // -----------------------------------------------------------------------
    let cursorY = 24;
    const ensureSpace = (neededMm: number) => {
      if (cursorY + neededMm > pageH - 22) {
        doc.addPage();
        cursorY = 24;
      }
    };

    doc.addPage();
    cursorY = 24;

    for (const ch of PDF_CHAPTERS) {
      ensureSpace(64);
      doc.setFillColor(...SOFT_BG);
      doc.setDrawColor(...BORDER);
      doc.roundedRect(margin, cursorY - 5, contentW, 13, 1.5, 1.5, 'FD');

      doc.setTextColor(...ACCENT);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.text(`CHAPTER ${ch.num}  |  ${ch.route}`, margin + 4, cursorY);

      doc.setTextColor(...NAVY);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      const wrappedTitle = doc.splitTextToSize(ch.title, contentW - 8);
      doc.text(wrappedTitle[0], margin + 4, cursorY + 5.5);
      cursorY += 13;

      doc.setTextColor(...SLATE);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.text(`Authorised Roles: ${ch.roles}`, margin, cursorY);
      cursorY += 5;

      doc.setTextColor(...NAVY);
      const sumLines = doc.splitTextToSize(ch.summary, contentW);
      doc.text(sumLines, margin, cursorY);
      cursorY += sumLines.length * 4 + 2;

      autoTable(doc, {
        startY: cursorY,
        margin: { left: margin, right: margin },
        theme: 'grid',
        headStyles: { fillColor: [30, 41, 59], textColor: 255, fontSize: 8, fontStyle: 'bold' },
        bodyStyles: { fontSize: 8, textColor: NAVY, cellPadding: 2.5 },
        columnStyles: { 0: { cellWidth: contentW / 2 }, 1: { cellWidth: contentW / 2 } },
        head: [['Key Capabilities', 'Standard Operating Steps']],
        body: [
          [
            ch.features.map((f) => `• ${f}`).join('\n'),
            ch.steps.map((s, idx) => `${idx + 1}. ${s}`).join('\n'),
          ],
        ],
      });

      cursorY = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? cursorY + 30) + 10;
    }

    // -----------------------------------------------------------------------
    // APPENDICES A & B
    // -----------------------------------------------------------------------
    doc.addPage();
    doc.setTextColor(...NAVY);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.text('Appendix A: Module & Route Inventory', margin, 26);
    doc.setDrawColor(...ACCENT);
    doc.line(margin, 29, pageW - margin, 29);

    autoTable(doc, {
      startY: 35,
      margin: { left: margin, right: margin },
      theme: 'striped',
      headStyles: { fillColor: NAVY, textColor: 255, fontSize: 8.5, fontStyle: 'bold' },
      bodyStyles: { fontSize: 8, textColor: NAVY, cellPadding: 2.6 },
      columnStyles: { 0: { font: 'courier', fontSize: 7.5, cellWidth: 52 } },
      head: [['Route', 'Module', 'Authorised Clearance']],
      body: ROUTE_INVENTORY,
    });

    const appBY = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 170) + 16;
    doc.setTextColor(...NAVY);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text('Appendix B: Executive Acceptance & Sign-Off', margin, appBY);
    doc.setDrawColor(...ACCENT);
    doc.line(margin, appBY + 3, pageW - margin, appBY + 3);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(...SLATE);
    doc.text(
      'Verified against EduLedger 2.0 security, tenant-isolation, accounting, and operational standards.',
      margin,
      appBY + 10
    );

    const sigY = appBY + 30;
    const colW = contentW / 3;
    ['Accounts Officer', 'Principal / Branch Head', 'Central Administrator'].forEach((label, i) => {
      const x = margin + i * colW;
      doc.setDrawColor(...ACCENT);
      doc.setLineWidth(0.5);
      doc.line(x, sigY, x + colW - 10, sigY);
      doc.setTextColor(...NAVY);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.text(label, x, sigY + 5);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(...SLATE);
      doc.text('Signature & Date', x, sigY + 10);
    });

    // -----------------------------------------------------------------------
    // RUNNING HEADERS & FOOTERS ON ALL INNER PAGES
    // -----------------------------------------------------------------------
    const totalPages = doc.getNumberOfPages();
    for (let i = 1; i <= totalPages; i++) {
      doc.setPage(i);
      if (i > 1) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(...SLATE);
        doc.text('EDULEDGER 2.0  |  ENTERPRISE OPERATIONS MANUAL', margin, 11);
        doc.text('CONFIDENTIAL', pageW - margin, 11, { align: 'right' });
        doc.setDrawColor(...BORDER);
        doc.setLineWidth(0.25);
        doc.line(margin, 13, pageW - margin, 13);
      }
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(...SLATE);
      doc.text('EduLedger 2.0 Enterprise ERP  •  Operational Documentation', margin, pageH - 8);
      doc.text(`Page ${i} of ${totalPages}`, pageW - margin, pageH - 8, { align: 'right' });
    }

    const pdfArrayBuffer = doc.output('arraybuffer');
    const pdfBuffer = Buffer.from(pdfArrayBuffer);

    return new NextResponse(pdfBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': 'attachment; filename="EduLedger_2_0_Enterprise_Operations_Manual.pdf"',
        'Content-Length': pdfBuffer.length.toString(),
        'Cache-Control': 'no-store',
      },
    });
  } catch (error: unknown) {
    console.error('Error generating EduLedger 2.0 operations manual PDF:', error);
    return new NextResponse('Failed to generate manual PDF', { status: 500 });
  }
}
