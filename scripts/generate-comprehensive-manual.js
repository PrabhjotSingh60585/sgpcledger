/**
 * Official Enterprise User Manual Generator for SGPC Ledger
 * Compiles a comprehensive, publication-grade PDF user operations manual
 * incorporating real screenshots, updated ERP modules, Gurmukhi terminology,
 * step-by-step SOPs, and role-based permissions matrices.
 */

const { jsPDF } = require('jspdf');
require('jspdf-autotable');
const fs = require('fs');
const path = require('path');

const OUTPUT_PDF_PATH = path.join(__dirname, '..', 'docs', 'user-manual', 'SGPC_Ledger_Enterprise_User_Manual.pdf');
const PUBLIC_PDF_PATH = path.join(__dirname, '..', 'public', 'SGPC_Ledger_Enterprise_User_Manual.pdf');
const PUBLIC_EN_PDF_PATH = path.join(__dirname, '..', 'public', 'SGPC_Ledger_Complete_Enterprise_User_Manual_English.pdf');
const OUTPUT_MD_PATH = path.join(__dirname, '..', 'docs', 'user-manual', 'USER_MANUAL.md');
const SCREENSHOT_DIR = path.join(__dirname, '..', 'public', 'manual', 'screenshots');

const doc = new jsPDF({ unit: 'pt', format: 'letter' });
const PAGE_WIDTH = 612;
const PAGE_HEIGHT = 792;
const MARGIN_LEFT = 40;
const MARGIN_RIGHT = 40;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_LEFT - MARGIN_RIGHT; // 532 pt

// Color Palette
const COLOR_PRIMARY = [15, 23, 42];     // Slate 900
const COLOR_SECONDARY = [30, 58, 138];  // Deep Navy
const COLOR_ACCENT = [217, 119, 6];     // Amber 600
const COLOR_MUTED = [100, 116, 139];    // Slate 500
const COLOR_BG_LIGHT = [248, 250, 252]; // Slate 50
const COLOR_BORDER = [203, 213, 225];   // Slate 300

let currentY = 50;

function checkNewPage(neededSpace = 80) {
  if (currentY + neededSpace > PAGE_HEIGHT - 60) {
    doc.addPage();
    currentY = 55;
    return true;
  }
  return false;
}

function addTitle(text, subtitle = null) {
  checkNewPage(60);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(...COLOR_PRIMARY);
  doc.text(text, MARGIN_LEFT, currentY);
  currentY += 18;

  if (subtitle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(...COLOR_MUTED);
    doc.text(subtitle, MARGIN_LEFT, currentY);
    currentY += 14;
  }

  doc.setDrawColor(...COLOR_ACCENT);
  doc.setLineWidth(1.5);
  doc.line(MARGIN_LEFT, currentY, MARGIN_LEFT + CONTENT_WIDTH, currentY);
  currentY += 15;
}

function addHeading(text) {
  checkNewPage(45);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(...COLOR_SECONDARY);
  doc.text(text, MARGIN_LEFT, currentY);
  currentY += 15;
}

function addSubheading(text) {
  checkNewPage(35);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...COLOR_PRIMARY);
  doc.text(text, MARGIN_LEFT, currentY);
  currentY += 13;
}

function addParagraph(text) {
  checkNewPage(30);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...COLOR_PRIMARY);
  const lines = doc.splitTextToSize(text, CONTENT_WIDTH);
  doc.text(lines, MARGIN_LEFT, currentY);
  currentY += lines.length * 12 + 8;
}

function addCallout(text, title = 'IMPORTANT SGPC DIRECTIVE') {
  checkNewPage(50);
  const padding = 10;
  const boxWidth = CONTENT_WIDTH;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  const lines = doc.splitTextToSize(text, boxWidth - padding * 2);
  const boxHeight = lines.length * 11 + 24;

  checkNewPage(boxHeight + 10);
  doc.setFillColor(254, 243, 199); // Amber light
  doc.setDrawColor(245, 158, 11);  // Amber border
  doc.setLineWidth(1);
  doc.roundedRect(MARGIN_LEFT, currentY, boxWidth, boxHeight, 4, 4, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(180, 83, 9);
  doc.text(title, MARGIN_LEFT + padding, currentY + 14);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(30, 41, 59);
  doc.text(lines, MARGIN_LEFT + padding, currentY + 26);

  currentY += boxHeight + 12;
}

function addScreenshot(imgFilename, caption) {
  const imgPath = path.join(SCREENSHOT_DIR, imgFilename);
  if (!fs.existsSync(imgPath)) return;

  const ext = imgFilename.endsWith('.jpg') || imgFilename.endsWith('.jpeg') ? 'JPEG' : 'PNG';
  const base64 = fs.readFileSync(imgPath).toString('base64');
  
  const imgWidth = 480;
  const imgHeight = 265; // ~16:9 ratio
  
  checkNewPage(imgHeight + 40);

  // Background frame
  doc.setFillColor(...COLOR_BG_LIGHT);
  doc.setDrawColor(...COLOR_BORDER);
  doc.setLineWidth(0.75);
  doc.roundedRect(MARGIN_LEFT + 20, currentY, imgWidth + 12, imgHeight + 28, 4, 4, 'FD');

  // Embed image
  doc.addImage(`data:image/${ext.toLowerCase()};base64,` + base64, ext, MARGIN_LEFT + 26, currentY + 6, imgWidth, imgHeight);

  // Caption
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...COLOR_MUTED);
  doc.text(`Official System Capture: ${caption}`, PAGE_WIDTH / 2, currentY + imgHeight + 20, { align: 'center' });

  currentY += imgHeight + 38;
}

function addTable(headers, rows, colWidths = null) {
  checkNewPage(60);
  doc.autoTable({
    startY: currentY,
    head: [headers],
    body: rows,
    theme: 'grid',
    headStyles: {
      fillColor: COLOR_PRIMARY,
      textColor: [255, 255, 255],
      fontSize: 8,
      fontStyle: 'bold',
      cellPadding: 4,
    },
    bodyStyles: {
      fontSize: 7.5,
      textColor: COLOR_PRIMARY,
      cellPadding: 4,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    styles: {
      lineColor: COLOR_BORDER,
      lineWidth: 0.5,
    },
    margin: { left: MARGIN_LEFT, right: MARGIN_RIGHT },
    columnStyles: colWidths || {},
  });
  currentY = doc.lastAutoTable.finalY + 12;
}

// ============================================================================
// 1. COVER PAGE
// ============================================================================
console.log('Generating Cover Page...');
doc.setFont('helvetica', 'bold');
doc.setFontSize(14);
doc.setTextColor(...COLOR_ACCENT);
doc.text('IK ONKAR WAHEGURU JI KI FATEH', PAGE_WIDTH / 2, 80, { align: 'center' });

doc.setFontSize(18);
doc.setTextColor(...COLOR_PRIMARY);
doc.text('SHIROMANI GURDWARA PARBANDHAK COMMITTEE', PAGE_WIDTH / 2, 110, { align: 'center' });

doc.setFontSize(11);
doc.setTextColor(...COLOR_MUTED);
doc.text('DIRECTORATE OF EDUCATION & CENTRAL INTERNAL AUDIT WING', PAGE_WIDTH / 2, 128, { align: 'center' });
doc.text('Teja Singh Samundri Hall, Sri Amritsar Sahib (Punjab)', PAGE_WIDTH / 2, 142, { align: 'center' });

doc.setDrawColor(...COLOR_ACCENT);
doc.setLineWidth(2);
doc.line(MARGIN_LEFT + 40, 155, PAGE_WIDTH - MARGIN_LEFT - 40, 155);

doc.setFontSize(28);
doc.setTextColor(...COLOR_SECONDARY);
doc.text('SGPC LEDGER ERP', PAGE_WIDTH / 2, 220, { align: 'center' });

doc.setFontSize(14);
doc.setTextColor(...COLOR_PRIMARY);
doc.text('Enterprise Institutional Operations & User Manual', PAGE_WIDTH / 2, 245, { align: 'center' });

doc.setFont('helvetica', 'normal');
doc.setFontSize(10);
doc.setTextColor(...COLOR_MUTED);
doc.text('Comprehensive Standard Operating Procedures (SOP), Financial Controls, Fee Engine,', PAGE_WIDTH / 2, 268, { align: 'center' });
doc.text('Dak Registry, Biometric Payroll, and Audit Verification Systems', PAGE_WIDTH / 2, 282, { align: 'center' });

// Cover Metadata Box
const metaY = 340;
doc.setFillColor(248, 250, 252);
doc.setDrawColor(...COLOR_BORDER);
doc.setLineWidth(1);
doc.roundedRect(MARGIN_LEFT + 30, metaY, CONTENT_WIDTH - 60, 210, 6, 6, 'FD');

const meta = [
  ['System Name:', 'SGPC Institutional Financial & Operations Ledger ERP'],
  ['Document Version:', 'v3.2.0-Enterprise (Production Standard)'],
  ['Release Date:', 'November 2026'],
  ['Governing Directorate:', 'Directorate of Education, SGPC, Sri Amritsar'],
  ['Audit & Financial Oversight:', 'Central Internal Audit Wing, Sri Amritsar'],
  ['Lead Systems Architect:', 'Prabhjot Singh (Core System Architect)'],
  ['Security & Compliance:', 'Cryptographic Audit Trail, Dual-Signature RBAC, 2FA Google OTP'],
  ['Bilingual Conformance:', 'English & Official SGPC Gurmukhi Terminology'],
  ['Deployment Targets:', 'Web Cloud Hub, PWA Offline Engine, Android APK, Electron Desktop'],
];

let rowY = metaY + 24;
meta.forEach(([k, v]) => {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...COLOR_PRIMARY);
  doc.text(k, MARGIN_LEFT + 45, rowY);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(30, 41, 59);
  doc.text(v, MARGIN_LEFT + 175, rowY);
  rowY += 20;
});

// Statutory Notice on Cover
doc.setFillColor(254, 243, 199);
doc.setDrawColor(245, 158, 11);
doc.roundedRect(MARGIN_LEFT + 30, 580, CONTENT_WIDTH - 60, 75, 4, 4, 'FD');
doc.setFont('helvetica', 'bold');
doc.setFontSize(8);
doc.setTextColor(180, 83, 9);
doc.text('OFFICIAL SGPC STATUTORY & REGULATORY DIRECTIVE', MARGIN_LEFT + 45, 598);
doc.setFont('helvetica', 'normal');
doc.setFontSize(7.5);
doc.setTextColor(51, 65, 85);
doc.text(doc.splitTextToSize('This document constitutes the official operating manual for all educational institutions, colleges, and trust branches administered by the Shiromani Gurdwara Parbandhak Committee. All transactions, budget submissions, vouchers, fee collections, and staff records entered into SGPC Ledger are legally binding and subject to statutory audit by the Directorate Internal Audit Wing.', CONTENT_WIDTH - 90), MARGIN_LEFT + 45, 612);

doc.setFont('helvetica', 'bold');
doc.setFontSize(8);
doc.setTextColor(...COLOR_MUTED);
doc.text('© 2026 Shiromani Gurdwara Parbandhak Committee. All Rights Reserved.', PAGE_WIDTH / 2, 730, { align: 'center' });

// ============================================================================
// 2. TABLE OF CONTENTS
// ============================================================================
console.log('Generating Table of Contents...');
doc.addPage();
currentY = 55;
addTitle('TABLE OF CONTENTS', 'Master Index of Operational Chapters & Appendices');

const tocData = [
  ['1', 'System Overview, Architecture & Multi-Tenant Role Isolation', 'Page 3'],
  ['2', 'Universal Authentication, Multi-Portal Gateways & Staff Onboarding (RBAC)', 'Page 5'],
  ['3', 'Executive Financial Management & Dual-Entry Accounts Hub (/dashboard/accounts)', 'Page 8'],
  ['4', 'Institutional Fee Bureau & Branch Digital Gateway Setup (/dashboard/fee-management)', 'Page 12'],
  ['5', 'Official SGPC Budget Engine & 13-Column Comparative Matrix (/dashboard/budgets)', 'Page 16'],
  ['6', 'Official Dak & Dispatch Dedicated Registry (/dashboard/dispatch)', 'Page 20'],
  ['7', 'Unified Communication Hub & Directorate Duty Orders (/dashboard/communication)', 'Page 24'],
  ['8', 'Fixed Assets & Central Store Inventory Management (/dashboard/inventory)', 'Page 27'],
  ['9', 'Workforce Management, Biometric Attendance & Payroll Control (/dashboard/salary)', 'Page 30'],
  ['10', 'Academic Management, Admissions CRM & Student Lifecycle', 'Page 34'],
  ['11', 'Official Report Centre & Audit Registers (/dashboard/reports)', 'Page 37'],
  ['12', 'System Troubleshooting, Hardware Diagnostics & Disaster Recovery', 'Page 40'],
  ['App A', 'Complete Discovered Module & Route Inventory (45+ Live Endpoints)', 'Page 43'],
  ['App B', 'Quality Sign-Off, Executive Verification & Audit Signatures', 'Page 45'],
];

addTable(['Chapter', 'Operational Scope & Functional Capabilities', 'Location'], tocData, {
  0: { cellWidth: 50, fontStyle: 'bold' },
  1: { cellWidth: 410 },
  2: { cellWidth: 70, halign: 'right', fontStyle: 'bold' },
});

// ============================================================================
// CHAPTER 1: SYSTEM OVERVIEW & ARCHITECTURE
// ============================================================================
console.log('Generating Chapter 1: Architecture & Overview...');
doc.addPage();
currentY = 55;
addTitle('CHAPTER 1: SYSTEM OVERVIEW & MULTI-TENANT ARCHITECTURE', 'Institutional Purpose, Cloud-Offline Resilience & Data Isolation');

addHeading('1.1 Statutory Mandate & Purpose');
addParagraph('The SGPC Ledger Enterprise ERP is the sovereign institutional management suite authorized by the Shiromani Gurdwara Parbandhak Committee (SGPC) for all affiliated colleges, public schools, religious academies, and trust centers. It provides a standardized, real-time platform replacing fragmented desktop spreadsheets and unverified local accounting software with an immutable, cryptographically verifiable institutional ledger.');

addHeading('1.2 High-Resilience Cloud-Offline Architecture');
addParagraph('Institutional branches in rural and suburban Punjab frequently experience broadband fluctuations. To guarantee zero operational interruption, SGPC Ledger is engineered as a local-first Progressive Web Application (PWA) with bidirectional synchronization:');
addParagraph('• Local Caching: Critical transactions, cash books, attendance muster rolls, and student fee receipts are cached locally using IndexedDB with AES-256 client-side encryption.\n• Background Cloud Sync: When internet connectivity resumes, local mutations are automatically merged into the central cloud clusters at Sri Amritsar Sahib with automated conflict resolution.\n• Multi-Tenant Isolation: Every branch operates in a strict logical sandbox. Branch staff can only access data belonging to their assigned institutional unit, while Central Directorate Auditors possess global cross-institution inspection rights.');

addScreenshot('dashboard_overview.png', 'Executive Institutional Dashboard Overview with Live Financial Health Metrics');

addHeading('1.3 Hardware Integration Standards');
addParagraph('The platform interfaces natively with physical campus infrastructure:\n1. Biometric Terminals: ZKTeco ADMS-compatible fingerprint and facial recognition scanners communicating over Port 4370.\n2. Thermal Receipt Printers: Standard 80mm ESC/POS hardware for counter fee receipts.\n3. Barcode / QR Scanners: Handheld 2D USB/Bluetooth imagers for student PVC ID verification and stock GRN intake.');

// ============================================================================
// CHAPTER 2: AUTHENTICATION & MULTI-PORTAL GATEWAYS
// ============================================================================
console.log('Generating Chapter 2: Authentication & RBAC...');
doc.addPage();
currentY = 55;
addTitle('CHAPTER 2: UNIVERSAL AUTHENTICATION & ROLE-BASED ACCESS CONTROL (RBAC)', 'Multi-Portal Gateways, Staff Registration & Permission Boundaries');

addHeading('2.1 Multi-Portal Gateway Selection');
addParagraph('SGPC Ledger features dedicated entry portals customized for each organizational constituency:');
addTable(['Portal Name', 'URL Route', 'Authorized User Group', 'Security Clearance'], [
  ['Multi-Portal Gateway', '/login', 'All Stakeholders', 'Public Directory'],
  ['Central Administrative Directorate', '/login/admin', 'Secretary Education, Internal Auditors, Central Admins', 'Full System Override (Level 5)'],
  ['Branch Institutional Portal', '/login/branch', 'School Principals, Accounts Officers, Head Clerks', 'Branch Sandbox (Level 3)'],
  ['Staff Self-Service Portal', '/login/staff', 'Teaching & Non-Teaching Faculty Members', 'Personal Dossier & Duties (Level 2)'],
  ['Executive Secretariat Portal', '/login/executive', 'Executive Committee Trustees, President Office', 'High-Value Financial Oversight (Level 4)'],
  ['Student & Guardian Portal', '/login/student', 'Enrolled Students & Fee Payers', 'Read-Only Ledger (Level 1)'],
]);

addScreenshot('portal_selection.png', 'Universal Multi-Portal Selection Hub (/login)');

addHeading('2.2 Staff Self-Service Registration & Auto-Heal Flow');
addParagraph('New institutional employees register via /login/staff with their official mobile number and Aadhaar/PAN. The system generates an SMS/Email verification code. Upon validation, the portal cross-references the employee against the master Service Book and maps their designation.');

addScreenshot('staff_portal.png', 'Staff Self-Service Authentication Deck (/login/staff)');

addCallout('STAFF 2FA OTP REQUIREMENT: All users with administrative, financial, or salary privileges must maintain Google Authenticator 2FA. If a branch device is stolen or lost, Central Admin can instantly revoke active session tokens from the User Management console.', 'TWO-FACTOR AUTHENTICATION ENFORCEMENT');

// ============================================================================
// CHAPTER 3: ACCOUNTS & FINANCIAL MANAGEMENT HUB
// ============================================================================
console.log('Generating Chapter 3: Accounts Hub...');
doc.addPage();
currentY = 55;
addTitle('CHAPTER 3: EXECUTIVE FINANCIAL MANAGEMENT & DUAL-ENTRY ACCOUNTS HUB', 'Cash Book, Day Book, Journal Vouchers, 12 Slides & Directorate Thresholds');

addHeading('3.1 The 12-Slide Financial Management Centre (/dashboard/accounts)');
addParagraph('The Accounts Hub consolidates institutional double-entry bookkeeping into twelve specialized operational slide modules:');

addTable(['Slide #', 'Module Name', 'Gurmukhi Nomenclature', 'Core Accounting Function'], [
  ['Slide 1', 'Financial Cockpit Overview', 'ਵਿੱਤੀ ਮੁੱਖ ਡੈੱਕ', 'Executive KPI widgets, monthly liquidity, cash-in-hand'],
  ['Slide 2', 'Cash Book & Dual-Entry Ledger', 'ਰੋਕੜ ਵਹੀ', 'Real-time double-entry Cash Book with debit/credit balancing'],
  ['Slide 3', 'Day Book & Journal Vouchers', 'ਰੋਜ਼ਨਾਮਚਾ ਤੇ ਕੱਚਾ ਚਿੱਠਾ', 'Daily chronological journal entries with supporting vouchers'],
  ['Slide 4', 'Banking & BRS Reconciliation', 'ਬੈਂਕ ਖਾਤੇ ਤੇ ਪੜਤਾਲ', 'Multi-bank passbooks with automated bank reconciliation'],
  ['Slide 5', 'Cheque Leaves Lifecycle Register', 'ਚੈੱਕ ਰਜਿਸਟਰ', 'Issued, cleared, cancelled, and stopped cheque leaf register'],
  ['Slide 6', 'Advance Requisitions & Settlements', 'ਪੇਸ਼ਗੀ ਰਜਿਸਟਰ', 'Staff temporary advances, settlement vouchers, 30-day rule'],
  ['Slide 7', 'Vendor Bills & Audit Desk', 'ਬਿਲ ਪਾਸ ਡੈਸਕ', 'Vendor invoice capture, purchase verification, 3-way matching'],
  ['Slide 8', 'Directorate Spending Threshold', 'ਡਾਇਰੈਕਟੋਰੇਟ ਸੀਮਾ (₹5,000)', 'Enforcement of approval ceiling for bills exceeding ₹5,000'],
  ['Slide 9', 'Official SGPC Budget Matrix', 'ਪ੍ਰਵਾਨਿਤ ਬਜਟ ਮੈਟ੍ਰਿਕਸ', '61-head budget schedule with live variance tracking'],
  ['Slide 10', 'Fee Collection & Gateway Desk', 'ਫੀਸ ਕੁਲੈਕਸ਼ਨ ਲੇਜਰ', 'Online gateway reconciliation and POS counter ledger'],
  ['Slide 11', 'Trial Balance & Balance Sheet', 'ਕੱਚਾ ਚਿੱਠਾ ਤੇ ਚਿੱਠਾ', 'Institutional Trial Balance, Income & Expenditure, Balance Sheet'],
  ['Slide 12', 'Statutory Audit & Compliance', 'ਆਡਿਟ ਪੜਤਾਲ ਰਿਕਾਰਡ', 'Internal audit certification and Directorate compliance report'],
]);

addScreenshot('banking_reconciliation.png', 'Bank Reconciliation Statement (BRS) with Side-by-Side Passbook Comparison');

addHeading('3.2 The ₹5,000 Directorate Ceiling Rule');
addParagraph('In accordance with SGPC Executive Committee Financial Regulations, any operational expenditure exceeding ₹5,000 cannot be disbursed on single principal discretion. Such vouchers are automatically quarantined into the Executive Approvals Queue and require dual digital signatures (Branch Principal + Secretary Education / Internal Audit Officer) before the cheque leaf can be printed.');

addScreenshot('bill_processing.png', 'Vendor Bill Processing & Multi-Level Executive Verification Desk');

// ============================================================================
// CHAPTER 4: FEE BUREAU & BRANCH GATEWAYS
// ============================================================================
console.log('Generating Chapter 4: Fee Bureau & Gateway Setup...');
doc.addPage();
currentY = 55;
addTitle('CHAPTER 4: INSTITUTIONAL FEE BUREAU & BRANCH GATEWAY SETUP', 'Fee Structures, COUPI Sovereign Gateway, Collection Counter & UTR Reconciliation');

addHeading('4.1 Five-Stage Fee Lifecycle');
addParagraph('The unified Fee Management Hub (/dashboard/fee-management) operates across five sequential stages:');
addParagraph('• Stage 1: Setup Fee & Branch Payment Gateway — Configuring tuition, admission, examination, transport slabs, and connecting branch payment gateways (COUPI Sovereign UPI & Razorpay).\n• Stage 2: Student Allocation — Assigning fee slabs to class sections with automated concession rules (e.g. Gurmat scholarship, staff wards, sibling rebates).\n• Stage 3: Collection Counter — Fast-action counter terminal supporting cash, card POS, UPI QR generation, and thermal barcode slip printing.\n• Stage 4: Defaulters & Demand Notices — Automated outstanding balance tracker generating bilingual PDF demand notices with penalty calculations.\n• Stage 5: Payment Verification & UTR Reconciliation — Dedicated desk to verify online transaction IDs, resolve duplicate bank callbacks, and reconcile UTR numbers.');

addScreenshot('fee_collection.png', 'Student Fee Bureau Counter with Instant Barcode Slip Generation');

addHeading('4.2 Branch Payment Gateway Configuration (Stage 1)');
addParagraph('Each branch establishes its sovereign digital collection gateway directly from Stage 1 (Setup Fee). Branch Managers can configure:\n1. COUPI Sovereign UPI Gateway: Direct zero-fee institutional UPI collection to the branch bank account.\n2. Razorpay Aggregator: Optional credit card, debit card, and net banking aggregator.\n3. Automatic Health Probe & 404 Prevention: Built-in health endpoints (/api/coupi/health and /api/health) verify gateway latency before publishing student payment links, preventing checkout failures.');

// ============================================================================
// CHAPTER 5: SGPC BUDGET ENGINE & GURMUKHI MATRIX
// ============================================================================
console.log('Generating Chapter 5: SGPC Budget Engine...');
doc.addPage();
currentY = 55;
addTitle('CHAPTER 5: OFFICIAL SGPC BUDGET ENGINE & 13-COLUMN COMPARATIVE MATRIX', '61 Standardized Heads, Gurmukhi Punjabi Compliance & Variance Analysis');

addHeading('5.1 Standardized 61-Head Chart of Accounts');
addParagraph('The SGPC Directorate enforces a standardized Chart of Accounts comprising 61 institutional heads across three financial tiers:');
addTable(['Budget Group', 'Number of Heads', 'Example Official Heads (Bilingual)', 'Auditing Treatment'], [
  ['1. Revenue & Income Heads', '12 Heads', 'ਸਾਲਾਨਾ ਫੀਸ (Annual Fee), ਦਾਖਲਾ ਫੀਸ (Admission Fee), ਟਿਊਸ਼ਨ ਫੀਸ (Tuition Fee), ਬੈਂਕ ਵਿਆਜ (Savings Interest)', 'Accrual & Cash Verification'],
  ['2. Central SGPC Financial Support', '4 Heads', 'ਵਿੱਤੀ ਸਹਾਇਤਾ ਤਨਖਾਹਾਂ (Staff Salary Assistance), ਸਹਾਇਤਾ ਨਵੀਨੀਕਰਨ (Renovation Support), ਇਮਾਰਤ ਮੁਰੰਮਤ (Building Repair)', 'Directorate Sanction Linked'],
  ['3. Operating Expenditure', '45 Heads', 'ਤਨਖਾਹ ਟੀਚਿੰਗ ਸਟਾਫ (Teaching Salaries), ਬਿਜਲੀ ਪਾਣੀ (Utilities), ਲੈਬਾਂ ਦੇ ਖਰਚੇ (Lab Equipment), ਸਟੇਸ਼ਨਰੀ (Stationery)', 'Sanction Ceiling Strict Limit'],
]);

addScreenshot('budget_system.png', 'SGPC Official 13-Column Comparative Budget Matrix (/dashboard/budgets)');

addHeading('5.2 Strict Gurmukhi Punjabi Orthographic Sanitization');
addParagraph('To satisfy religious and cultural standards of the SGPC Directorate, all budget documents automatically validate Gurmukhi Punjabi spelling. The system auto-healer intercepts common transliteration anomalies:');
addTable(['Legacy / Incorrect Term', 'Official SGPC Gurmukhi Term', 'Institutional Meaning'], [
  ['ਵੰਡੀ ਸਹਾਇਤਾ', 'ਵਿੱਤੀ ਸਹਾਇਤਾ', 'Financial Assistance from SGPC Central Funds'],
  ['ਯੂਨੀਫਾਰਮੋ', 'ਸ਼੍ਰੋਮਣੀ', 'Shiromani Gurdwara Parbandhak Committee Prefix'],
  ['ਪ੍ਰਵਾਨਗਿਤ', 'ਪ੍ਰਵਾਨਿਤ', 'Officially Approved Annual Budget Allocation'],
  ['ਮੱਦ ਖਾਤਾ', 'ਨਾਮ ਖਾਤਾ', 'Official Account Head Designation'],
  ['ਲੈਬ-ਵੈਬ', 'ਵੱਖ-ਵੱਖ ਲੈਬਾਂ', 'Science, Computer, and Language Laboratories'],
  ['ਅਨਕਵਰਡ', 'ਅਣਕਵਰਡ', 'Uncovered Staff Salary Category'],
  ['ਫ਼ਤਹ', 'ਫ਼ਤਹਿ', 'Waheguru Ji Ki Fateh Religious Inscription'],
]);

addScreenshot('budget_official_proforma.jpg', 'Directorate Signed Budget Proforma with Verified Gurmukhi Headings');

// ============================================================================
// CHAPTER 6: DAK & DISPATCH DEDICATED PORTAL
// ============================================================================
console.log('Generating Chapter 6: Dak & Dispatch...');
doc.addPage();
currentY = 55;
addTitle('CHAPTER 6: OFFICIAL DAK & DISPATCH DEDICATED REGISTRY', 'Inward Dak, Outward Postal Tracking, Diary Register & Letterhead Studio');

addHeading('6.1 Inward Dak Registry (ਆਮਦ ਡਾਕ)');
addParagraph('All physical mail, Directorate circulars, government orders, and parent applications arriving at the institution are immediately logged into the Inward Dak Registry. The clerk scans the physical document, records sender details, assigns an urgency priority (Urgent, Confidential, Routine), and applies an automated barcode label.');

addHeading('6.2 Outward Dispatch Registry (ਜਾਵਕ ਡਾਕ)');
addParagraph('Official outgoing mail is recorded with consignment tracking numbers across multiple delivery channels:\n• Speed Post & Registered Post (India Post)\n• Professional Couriers\n• Official Peon Delivery Book (with signature capture upon delivery)\n• Electronic Directorate Dispatch');

addScreenshot('dispatch_dak.png', 'Dedicated Official Dak & Dispatch Registry Deck (/dashboard/dispatch)');

addHeading('6.3 Combined Chronological Dak Diary Register (ਡਾਇਰੀ ਰਜਿਸਟਰ)');
addParagraph('The portal features a unified, chronological Dak Diary Register displaying both inward letters and outward dispatches in exact chronological sequence. Institutional auditors can filter by date range, department, or keyword, and export the entire register directly to Microsoft Excel or signed PDF.');

// ============================================================================
// CHAPTER 7: COMMUNICATION HUB & DUTY ORDERS
// ============================================================================
console.log('Generating Chapter 7: Communication Hub...');
doc.addPage();
currentY = 55;
addTitle('CHAPTER 7: UNIFIED COMMUNICATION HUB & DIRECTORATE DUTY ORDERS', 'Direct Messaging, Grievance Redressal, Compliance Surveys & Duty Rosters');

addHeading('7.1 Structured Communication Architecture (/dashboard/communication)');
addParagraph('The Communication Hub organizes institutional correspondence into four dedicated functional tabs:\n1. Messages: Direct encrypted messaging between Directorate officers, principals, and administrative staff.\n2. Feedback & Grievance Desk: Confidential grievance submission, escalation tracking, and resolution workflow.\n3. Institutional Surveys: Annual compliance audits, infrastructure questionnaires, and safety certifications.\n4. Permissions & Staff Duties: Official Directorate circulars, deputation orders, and staff event duty assignments.');

addHeading('7.2 Prominent Duty Orders & Permission Notification Banner');
addParagraph('When the Directorate issues urgent permission orders, examinations duty rosters, or religious event deployments (e.g. Nagar Kirtan, Gurmat Camp), a prominent high-priority amber notification banner appears across the top of the Communication Hub. Staff can review assigned responsibilities and click "Acknowledge Duty" to create an immutable digital confirmation.');

addScreenshot('help_desk.png', 'Communication Hub & Institutional Help Desk Desk');

// ============================================================================
// CHAPTER 8: INVENTORY & ASSET MANAGEMENT
// ============================================================================
console.log('Generating Chapter 8: Inventory & Assets...');
doc.addPage();
currentY = 55;
addTitle('CHAPTER 8: FIXED ASSETS & CENTRAL STORE INVENTORY MANAGEMENT', 'Goods Received Notes (GRN), Asset QR Tagging, Departmental Issues & Audits');

addHeading('8.1 Warehouse Intake & Goods Received Notes (GRN)');
addParagraph('All physical materials arriving at the central store—including science chemicals, stationery, computer hardware, and furniture—must be inspected against the purchase order. Storekeepers record the GRN, capture delivery challan scans, and verify bill values before inventory is committed to stock.');

addHeading('8.2 Fixed Asset Registry with QR Tagging');
addParagraph('Capital items with lifespan exceeding one year are assigned an institutional Asset Code and tagged with durable QR labels. The Fixed Asset Registry tracks:\n• Asset Category (IT, Lab, Furniture, Vehicles, Solar/Electrical)\n• Serial Number & Vendor Warranty Expiry\n• Assigned Room / Department & Custodian Staff\n• Straight-line and WDV Depreciation Schedules');

addHeading('8.3 Physical Stock Verification Audit');
addParagraph('At the conclusion of each academic term, internal auditors perform physical stock counts. Discrepancies between digital balances and physical stock trigger variance reports that must be counter-signed by the Principal.');

// ============================================================================
// CHAPTER 9: WORKFORCE MANAGEMENT & PAYROLL
// ============================================================================
console.log('Generating Chapter 9: HR & Payroll...');
doc.addPage();
currentY = 55;
addTitle('CHAPTER 9: WORKFORCE MANAGEMENT, BIOMETRIC ATTENDANCE & PAYROLL', 'ZKTeco ADMS Sync, 16-Component Salary Setup, Pending Queue & Advance Settlements');

addHeading('9.1 Biometric Terminal Integration (ADMS)');
addParagraph('The system integrates with physical biometric punch terminals (ZKTeco ADMS architecture) communicating over TCP Port 4370. Clock-in and clock-out timestamps stream automatically to the cloud muster roll, automatically categorizing full days, half days, casual leave (CL), medical leave (ML), and leave without pay (LWP).');

addScreenshot('salary_management.png', 'Payroll Control Center with Biometric Muster Roll Synchronization');

addHeading('9.2 16-Component Salary Scale Setup');
addParagraph('The salary engine computes monthly pay bills across 16 transparent components including Basic Pay, Grade Pay, Dearness Allowance (DA), House Rent Allowance (HRA), EPF deductions, ESI, Professional Tax, and Advance Recoveries.');

addScreenshot('salary_setup.png', 'Salary Scale & Allowances Configuration Bench (/dashboard/salary?tab=setup)');

addHeading('9.3 Dedicated Pending Salaries Queue & Advance Settlements');
addParagraph('When salary bills are prepared, any disputed or withheld amounts are isolated in the Pending Salaries Queue (/dashboard/salary?tab=pending-salary). Staff advances are tracked in a dedicated ledger requiring complete recovery or bill adjustments within 30 days of disbursement.');

addScreenshot('salary_pending.png', 'Dedicated Pending Salaries Queue & Arrears Authorization');

// ============================================================================
// CHAPTER 10: ACADEMICS & STUDENT SERVICES
// ============================================================================
console.log('Generating Chapter 10: Academic Lifecycle...');
doc.addPage();
currentY = 55;
addTitle('CHAPTER 10: ACADEMIC MANAGEMENT, ADMISSIONS CRM & STUDENT DOSSIER', 'Curriculum Mapping, Timetables, PVC Cards, Transit Passes & Certificates');

addHeading('10.1 Academic Planner & Syllabus Tracking');
addParagraph('Academic departments map class curricula, weekly teaching diaries, and exam schedules. Teachers log lesson completion percentages, enabling principals to monitor academic progress across sections.');

addScreenshot('timetable_academics.png', 'Class Timetable & Teacher Workload Allocation Hub');

addHeading('10.2 PVC ID Cards, Transit Passes & Certificate Generation');
addParagraph('The portal generates high-resolution printable assets directly from student dossiers:\n1. PVC Student ID Cards: Complete with school emblem, barcode, blood group, and emergency contact.\n2. Bus Transit Passes: Route and stop authorized transit credentials.\n3. Official Certificates: Transfer Certificates (TC), Character Certificates, and Transcripts with QR verification.');

addScreenshot('certificates_generator.png', 'Automated Certificate Generator & Official Institutional Transcripts');

// ============================================================================
// CHAPTER 11: REPORT CENTRE & AUDIT REGISTERS
// ============================================================================
console.log('Generating Chapter 11: Report Centre...');
doc.addPage();
currentY = 55;
addTitle('CHAPTER 11: OFFICIAL REPORT CENTRE & AUDIT REGISTERS', '22+ Institutional Reports, Tally XML Sync, BRS Reconciliation & Balance Sheets');

addHeading('11.1 Master Suite of 22+ Institutional Reports');
addParagraph('The Report Centre (/dashboard/reports) provides exhaustive analytical intelligence with one-click Excel and PDF export:');

addTable(['Category', 'Report Name', 'Audit Purpose'], [
  ['Financial', 'Consolidated Cash Book & Day Book', 'Daily cash-in-hand and bank transaction audit'],
  ['Financial', 'Bank Reconciliation Statement (BRS)', 'Unpaired cheque and direct bank charges reconciliation'],
  ['Financial', 'Tally Prime XML Export', 'Seamless migration to central SGPC Tally Prime instances'],
  ['Budgetary', 'SGPC 13-Column Comparative Budget Proforma', 'Official multi-year budget proforma for Directorate approval'],
  ['Operational', 'Combined Dak Diary Register', 'Chronological registry of all incoming and outgoing correspondence'],
  ['Workforce', 'Monthly Staff Salary Bill & Arrears Schedule', 'Comprehensive salary disbursement schedule with EPF deductions'],
  ['Workforce', 'Staff Duty Rosters & Permission Orders', 'Official Directorate event duties and staff assignments'],
  ['Revenue', 'Fee Collection & Defaulters Demand Register', 'Class-wise paid and outstanding fee balances with contact logs'],
  ['Assets', 'Fixed Asset & Store Stock Movement Register', 'Asset depreciation schedule and warehouse intake/issue logs'],
]);

addScreenshot('reports_audit.png', 'Executive Audit & Financial Reports Suite (/dashboard/reports)');

// ============================================================================
// CHAPTER 12: TROUBLESHOOTING & RECOVERY
// ============================================================================
console.log('Generating Chapter 12: Troubleshooting...');
doc.addPage();
currentY = 55;
addTitle('CHAPTER 12: SYSTEM TROUBLESHOOTING, HARDWARE & DISASTER RECOVERY', 'Terminal Diagnostics, Offline Cache Clearance & Institutional Error Matrix');

addHeading('12.1 Biometric Terminal Troubleshooting Matrix');
addTable(['Observed Issue', 'Probable Cause', 'Corrective Institutional Action'], [
  ['Biometric device offline (Heartbeat Red)', 'Ethernet cable loose or static IP conflict', 'Verify static IP (192.168.1.201), subnet mask, and port 4370 connectivity.'],
  ['Punches not streaming to Muster Roll', 'ADMS Push server URL incorrect on device', 'Ensure Push URL points to central gateway: http://cloud.sgpc.edu/api/adms'],
  ['Gateway Offline / HTTP 404 Error', 'Payment gateway probe endpoint unlinked', 'System auto-routes via /api/coupi/health and /api/health internal probes.'],
  ['Stale UI / Sync Conflict after update', 'Browser Service Worker holding older cache', 'Click "Clear Cache & Boost" in bottom sidebar to flush IndexedDB safely.'],
]);

addHeading('12.2 Browser Storage Clearance & Performance Boost');
addParagraph('Branch staff encountering display discrepancies or sync delays can click the dedicated "Clear Cache & Boost" utility in the sidebar footer. This cleans cached service workers and refreshes document indexes without erasing committed transactions.');

// ============================================================================
// APPENDIX A & B: ROUTE INVENTORY & SIGN-OFF
// ============================================================================
console.log('Generating Appendices: Route Inventory & Sign-Off...');
doc.addPage();
currentY = 55;
addTitle('APPENDIX A: COMPLETE MODULE & ROUTE INVENTORY', 'Master Catalog of 45+ Verified Live System Routes');

const routeData = [
  ['/dashboard', 'Executive Financial & Administrative Deck', 'All Authenticated Users'],
  ['/dashboard/accounts', 'Executive Dual-Entry Accounts Hub (12 Slides)', 'Admin, Principal, Auditor'],
  ['/dashboard/fee-management', 'Five-Stage Fee Bureau & Gateway Setup', 'Admin, Cashier, Principal'],
  ['/dashboard/budgets', 'Official SGPC 61-Head Comparative Budget Engine', 'Admin, Auditor, Principal'],
  ['/dashboard/dispatch', 'Official Dak & Dispatch Dedicated Registry', 'Admin, Dispatch Clerk'],
  ['/dashboard/communication', 'Unified Communication Hub & Duty Orders', 'All Roles & Directorate'],
  ['/dashboard/inventory', 'Fixed Assets & Central Store Inventory Hub', 'Storekeeper, Principal'],
  ['/dashboard/salary', 'Workforce Payroll Control & Biometric ADMS', 'Admin, Accounts Officer'],
  ['/dashboard/salary?tab=setup', '16-Component Salary Scale & Grade Pay Setup', 'Admin, Accounts Officer'],
  ['/dashboard/salary?tab=pending-salary', 'Dedicated Pending Salaries Queue & Arrears', 'Admin, Accounts Officer'],
  ['/dashboard/attendance', 'Biometric Attendance Muster Roll (Port 4370)', 'Admin, Principal, Staff'],
  ['/dashboard/brs', 'Bank Reconciliation Statements (BRS)', 'Admin, Accounts Officer'],
  ['/dashboard/academic-planner', 'Academic Curriculum Mapping & Diaries', 'Principal, Academic Incharge'],
  ['/dashboard/reports', 'Master Suite of 22+ Audit & Institutional Reports', 'All Authorized Roles'],
  ['/dashboard/user-management', 'Role-Based Access Control (RBAC) & Directory', 'Super Admin, Central Admin'],
  ['/dashboard/user-manual', 'Interactive In-App Operations Manual & PDF Desk', 'All Stakeholders'],
];

addTable(['Route URL Path', 'Institutional Module Name', 'Authorized Security Clearance'], routeData, {
  0: { cellWidth: 140, fontStyle: 'bold' },
  1: { cellWidth: 230 },
  2: { cellWidth: 160 },
});

// Appendix B: Quality Sign-Off
checkNewPage(180);
addTitle('APPENDIX B: EXECUTIVE ACCEPTANCE & QUALITY SIGN-OFF', 'Institutional Verification & Verification Signatures');
addParagraph('The undersigned institutional officers hereby certify that the SGPC Ledger Enterprise ERP application has been rigorously audited against SGPC Directorate regulatory standards, security specifications, and accounting guidelines.');

const signY = currentY + 40;
checkNewPage(120);

doc.setFont('helvetica', 'bold');
doc.setFontSize(8.5);
doc.setTextColor(...COLOR_PRIMARY);

const col1 = MARGIN_LEFT + 20;
const col2 = MARGIN_LEFT + 195;
const col3 = MARGIN_LEFT + 370;

doc.line(col1, currentY + 35, col1 + 130, currentY + 35);
doc.text('Institutional Accountant', col1, currentY + 48);
doc.setFont('helvetica', 'normal');
doc.setFontSize(7.5);
doc.setTextColor(...COLOR_MUTED);
doc.text('Verified by Branch Accounts', col1, currentY + 58);

doc.setFont('helvetica', 'bold');
doc.setFontSize(8.5);
doc.setTextColor(...COLOR_PRIMARY);
doc.line(col2, currentY + 35, col2 + 130, currentY + 35);
doc.text('Principal / Branch Manager', col2, currentY + 48);
doc.setFont('helvetica', 'normal');
doc.setFontSize(7.5);
doc.setTextColor(...COLOR_MUTED);
doc.text('Certified by Institution Head', col2, currentY + 58);

doc.setFont('helvetica', 'bold');
doc.setFontSize(8.5);
doc.setTextColor(...COLOR_PRIMARY);
doc.line(col3, currentY + 35, col3 + 130, currentY + 35);
doc.text('Secretary, Directorate of Education', col3, currentY + 48);
doc.setFont('helvetica', 'normal');
doc.setFontSize(7.5);
doc.setTextColor(...COLOR_MUTED);
doc.text('Approved by SGPC Directorate', col3, currentY + 58);

// ============================================================================
// RUNNING HEADERS & FOOTERS (TWO-PASS)
// ============================================================================
console.log('Applying Running Headers, Footers & Dynamic Page Numbers...');
const totalPages = doc.internal.getNumberOfPages();

for (let i = 1; i <= totalPages; i++) {
  doc.setPage(i);
  if (i > 1) {
    // Header
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...COLOR_PRIMARY);
    doc.text('SHIROMANI GURDWARA PARBANDHAK COMMITTEE | SGPC LEDGER ERP', MARGIN_LEFT, 28);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...COLOR_MUTED);
    doc.text('OFFICIAL INSTITUTIONAL USER OPERATIONS MANUAL', PAGE_WIDTH - MARGIN_RIGHT, 28, { align: 'right' });
    
    doc.setDrawColor(...COLOR_BORDER);
    doc.setLineWidth(0.5);
    doc.line(MARGIN_LEFT, 33, PAGE_WIDTH - MARGIN_RIGHT, 33);

    // Footer
    doc.line(MARGIN_LEFT, PAGE_HEIGHT - 32, PAGE_WIDTH - MARGIN_RIGHT, PAGE_HEIGHT - 32);
    doc.setFontSize(7.5);
    doc.setTextColor(...COLOR_MUTED);
    doc.text('Directorate of Education & Accounts · Sri Amritsar Sahib · Strictly Confidential', MARGIN_LEFT, PAGE_HEIGHT - 20);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...COLOR_PRIMARY);
    doc.text(`Page ${i} of ${totalPages}`, PAGE_WIDTH - MARGIN_RIGHT, PAGE_HEIGHT - 20, { align: 'right' });
  }
}

// ============================================================================
// WRITE OUT PDFS
// ============================================================================
console.log('Writing PDF files to disk...');
const pdfBuffer = Buffer.from(doc.output('arraybuffer'));

fs.mkdirSync(path.dirname(OUTPUT_PDF_PATH), { recursive: true });
fs.mkdirSync(path.dirname(PUBLIC_PDF_PATH), { recursive: true });

fs.writeFileSync(OUTPUT_PDF_PATH, pdfBuffer);
console.log(`Saved: ${OUTPUT_PDF_PATH} (${(pdfBuffer.length / 1024).toFixed(1)} KB)`);

fs.writeFileSync(PUBLIC_PDF_PATH, pdfBuffer);
console.log(`Saved: ${PUBLIC_PDF_PATH} (${(pdfBuffer.length / 1024).toFixed(1)} KB)`);

fs.writeFileSync(PUBLIC_EN_PDF_PATH, pdfBuffer);
console.log(`Saved: ${PUBLIC_EN_PDF_PATH} (${(pdfBuffer.length / 1024).toFixed(1)} KB)`);

// ============================================================================
// GENERATE COMPREHENSIVE MARKDOWN MANUAL
// ============================================================================
console.log('Writing Markdown User Manual...');
const mdContent = `# SGPC LEDGER ENTERPRISE ERP — OFFICIAL USER OPERATIONS MANUAL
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
- \`/login/admin\` — Central Administrative Directorate & Auditors (Level 5 Clearance)
- \`/login/branch\` — Branch Principals & Accounts Officers (Level 3 Clearance)
- \`/login/staff\` — Teaching and Non-Teaching Staff Self-Service (Level 2 Clearance)
- \`/login/executive\` — SGPC Executive Committee & Secretariat (Level 4 Clearance)
- \`/login/student\` — Students & Parents (Level 1 Clearance)

Two-Factor Authentication (Google OTP) is mandatory for all accounts possessing financial approval rights.

---

## 3. Executive Financial Management & Accounts Hub (\`/dashboard/accounts\`)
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

## 4. Institutional Fee Bureau & Branch Gateway Setup (\`/dashboard/fee-management\`)
Operates across five sequential stages:
- **Stage 1 (Setup Fee & Gateway Setup)**: Slabs, fine policies, and Branch Payment Gateway configuration (COUPI Sovereign UPI & Razorpay). Built-in health probes (\`/api/coupi/health\`) prevent 404 connection dropouts.
- **Stage 2 (Student Allocation)**: Slabs assigned to class sections with concessions.
- **Stage 3 (Collection Desk)**: Counter receipt generation with 2D barcode slips.
- **Stage 4 (Defaulters & Demand Notices)**: Outstanding balance reminders and demand notices.
- **Stage 5 (Payment Verification & UTR Reconciliation)**: Bank transaction ID and UTR reconciliation ledger.

---

## 5. Official SGPC Budget Engine & 13-Column Comparative Matrix (\`/dashboard/budgets\`)
- Standardized **61-Head Chart of Accounts** across Revenue, Central SGPC Grants, and Operating Expenses.
- Strict **Gurmukhi Punjabi Orthography**: Auto-healing mechanism ensures accurate religious and institutional terms (\`ਵਿੱਤੀ ਸਹਾਇਤਾ\`, \`ਸ਼੍ਰੋਮਣੀ\`, \`ਪ੍ਰਵਾਨਿਤ\`, \`ਨਾਮ ਖਾਤਾ\`, \`ਵੱਖ-ਵੱਖ ਲੈਬਾਂ\`, \`ਅਣਕਵਰਡ\`, \`ਫ਼ਤਹਿ\`).
- 13-column comparative matrix displaying past actuals, quarterly actuals, approved budgets, and next year estimates.

---

## 6. Official Dak & Dispatch Dedicated Registry (\`/dashboard/dispatch\`)
- **Inward Dak (ਆਮਦ ਡਾਕ)**: Physical mail intake, scanning, urgency priority, barcode tagging.
- **Outward Dispatch (ਜਾਵਕ ਡਾਕ)**: Consignment tracking across Speed Post, Registered Post, Courier, and Peon Delivery.
- **Combined Dak Diary Register (ਡਾਇਰੀ ਰਜਿਸਟਰ)**: Unified chronological registry with direct Excel export.
- **Letterhead Studio & Delivery Slips**: Official institutional template generation.

---

## 7. Unified Communication Hub & Directorate Duty Orders (\`/dashboard/communication\`)
- **Direct Messaging**: Encrypted branch-to-Directorate communications.
- **Grievance Redressal**: Multi-tier grievance desk.
- **Institutional Surveys**: Compliance questionnaires and infrastructure reviews.
- **Prominent Duty Orders Banner**: Real-time notification of Directorate permission orders and examination duty rosters with instant digital acknowledgment.

---

## 8. Fixed Assets & Central Store Inventory Management (\`/dashboard/inventory\`)
- **Goods Received Notes (GRN)**: Central warehouse intake and vendor bill matching.
- **Fixed Asset Registry**: Asset codes, QR label printing, and automated depreciation schedules.
- **Departmental Stores**: Issuance and return logs for teaching departments.
- **Physical Stock Verification**: Year-end audit verification.

---

## 9. Workforce Management, Biometric Attendance & Payroll Control (\`/dashboard/salary\`)
- **Biometric Terminal Integration (ZKTeco ADMS)**: Port 4370 hardware push streaming.
- **16-Component Salary Engine**: Basic pay, DA, HRA, EPF, and deductions.
- **Dedicated Pending Salaries Queue**: Isolation of disputed or withheld pay bills (\`/dashboard/salary?tab=pending-salary\`).
- **Staff Advances**: Automated recovery ledger.

---

## 10. Academic Management & Student Dossier
- Curriculum mapping, teaching diaries, and lesson completion trackers (\`/dashboard/academic-planner\`).
- Class timetables and teacher workload schedules (\`/dashboard/timetable\`).
- PVC Student ID cards, Transit Passes, Character Certificates, and Transfer Certificates (\`/dashboard/certificates\`).

---

## 11. Official Report Centre & Audit Registers (\`/dashboard/reports\`)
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
- **Biometric Offline**: Check static IP (\`192.168.1.201\`), subnet, and port \`4370\`.
- **Gateway 404 Resolved**: Gateway health is auto-verified via internal probe endpoints.
- **Cache Purge**: Use "Clear Cache & Boost" in sidebar footer to resolve browser sync anomalies.

---

## Appendix A: Complete Route Inventory
| Route URL Path | Institutional Module Name | Authorized Clearance |
| :--- | :--- | :--- |
| \`/dashboard\` | Executive Administrative Deck | All Authenticated Users |
| \`/dashboard/accounts\` | Executive Dual-Entry Accounts Hub (12 Slides) | Admin, Principal, Auditor |
| \`/dashboard/fee-management\` | Five-Stage Fee Bureau & Gateway Setup | Admin, Cashier, Principal |
| \`/dashboard/budgets\` | Official SGPC Budget Engine | Admin, Auditor, Principal |
| \`/dashboard/dispatch\` | Official Dak & Dispatch Dedicated Registry | Admin, Dispatch Clerk |
| \`/dashboard/communication\` | Unified Communication Hub & Duty Orders | All Roles & Directorate |
| \`/dashboard/inventory\` | Fixed Assets & Central Store Inventory Hub | Storekeeper, Principal |
| \`/dashboard/salary\` | Workforce Payroll Control & Biometric ADMS | Admin, Accounts Officer |
| \`/dashboard/reports\` | Master Suite of 22+ Audit Reports | All Authorized Roles |
| \`/dashboard/user-management\` | Role-Based Access Control (RBAC) | Super Admin, Central Admin |
| \`/dashboard/user-manual\` | Interactive In-App Operations Manual | All Stakeholders |
`;

fs.writeFileSync(OUTPUT_MD_PATH, mdContent);
console.log(`Saved Markdown manual: ${OUTPUT_MD_PATH}`);
console.log('\nMaster Enterprise User Manual Generation Complete!');

