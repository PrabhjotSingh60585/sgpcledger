'use client';

import * as React from 'react';
import { useState, useMemo } from 'react';
import Link from 'next/link';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  FileDown,
  Printer,
  Search,
  ExternalLink,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  ArrowLeft,
  ArrowRight,
  Maximize2,
  X,
} from 'lucide-react';
import { useLanguage } from '@/context/language-context';
import { BeginnerLearning } from './beginner-learning';

interface ManualChapter {
  id: string;
  category: 'core' | 'finance' | 'operations' | 'workforce' | 'academic' | 'system';
  titleEn: string;
  titlePa: string;
  route: string;
  authorizedRoles: string[];
  summaryEn: string;
  summaryPa: string;
  screenshots: { filename: string; caption: string }[];
  keyFeatures: string[];
  operationalSteps: { step: number; title: string; desc: string }[];
  fieldReference?: { field: string; type: string; purpose: string }[];
  troubleshooting?: { error: string; cause: string; remedy: string }[];
}

const CHAPTERS: ManualChapter[] = [
  {
    id: 'auth-rbac',
    category: 'core',
    titleEn: '1. Authentication, Multi-Portals & Access Control',
    titlePa: '੧. ਲੌਗਇਨ, ਮਲਟੀ-ਪੋਰਟਲ ਅਤੇ ਸੁਰੱਖਿਆ ਅਧਿਕਾਰ',
    route: '/login',
    authorizedRoles: ['Super Admin', 'Central Admin', 'Branch / Principal', 'Executive', 'Staff', 'Student / Parent'],
    summaryEn: 'Unified sign-in hub routing each user strictly to their authorised EduLedger portal with 2FA TOTP verification and server-enforced tenant boundaries.',
    summaryPa: 'ਹਰੇਕ ਯੂਜ਼ਰ ਨੂੰ ਉਸ ਦੇ ਅਧਿਕਾਰਤ ਪੋਰਟਲ ਤੇ ਸੁਰੱਖਿਅਤ ਢੰਗ ਨਾਲ ਭੇਜਣ ਵਾਲਾ 2FA ਲੌਗਇਨ ਹੱਬ।',
    screenshots: [
      { filename: 'portal_selection.png', caption: 'Universal Portal Selection Hub (/login)' },
      { filename: 'admin_portal.png', caption: 'Central Administration & Audit Portal (/login/admin)' },
      { filename: 'branch_portal.png', caption: 'Institution / Branch Portal (/login/branch)' },
      { filename: 'staff_portal.png', caption: 'Staff Self-Service Portal (/login/staff)' },
      { filename: 'executive_portal.png', caption: 'Central Executive Portal (/login/executive)' },
    ],
    keyFeatures: [
      'Streamlined portals: Institution/Branch, Admin/Auditor, Principal, Central Executive, Staff, and Student.',
      'Legacy accounts are safely routed to their active replacement portal with no data loss.',
      'Google Authenticator 2FA TOTP enforced for privileged financial and administrative roles.',
      'Server-side session claims enforce tenant and branch isolation on every API request.',
    ],
    operationalSteps: [
      { step: 1, title: 'Choose Your Portal', desc: 'Open /login and select Institution/Branch, Admin, Principal, Executive, Staff, or Student.' },
      { step: 2, title: 'Sign In Securely', desc: 'Enter your registered email/ID and passphrase. Complete 2FA if prompted.' },
      { step: 3, title: 'Confirm Active Scope', desc: 'Verify your active institution/branch and Financial Year in the top header before posting records.' },
      { step: 4, title: 'Switch Language Anytime', desc: 'Use the EN | हिं | ਪੰ tabs or globe menu in the navbar to switch between 8 supported languages.' },
    ],
    fieldReference: [
      { field: 'Portal Type', type: 'Selector', purpose: 'Routes user to role-scoped workspace and enforces access boundaries' },
      { field: '2FA Token', type: '6-digit TOTP', purpose: 'Time-based one-time password for privileged approvals and finance' },
      { field: 'Tenant / Branch Scope', type: 'Server Claim', purpose: 'Determines which institutions and records the caller may read or edit' },
    ],
  },
  {
    id: 'org-hierarchy-2',
    category: 'core',
    titleEn: '2. Society, Trust & Branch Hierarchy 2.0',
    titlePa: '੨. ਸੁਸਾਇਟੀ, ਟਰੱਸਟ ਅਤੇ ਸ਼ਾਖਾ ਹਾਇਰਾਰਕੀ 2.0',
    route: '/api/admin/org-hierarchy',
    authorizedRoles: ['Super Admin', 'Central Admin', 'Executive', 'Auditor'],
    summaryEn: 'Configurable multi-level organisation tree (Society/Trust → Zone → Institution → Branch/Campus → Department → Cost Centre) with sibling isolation, temporary delegation expiry, legal-entity separation, and inter-entity consolidation.',
    summaryPa: 'ਸੁਸਾਇਟੀ, ਜ਼ੋਨ, ਸੰਸਥਾ, ਸ਼ਾਖਾ ਅਤੇ ਵਿਭਾਗ ਦਾ ਸੁਰੱਖਿਅਤ ਢਾਂਚਾ ਅਤੇ ਅੰਤਰ-ਸੰਸਥਾ ਮਿਲਾਨ।',
    screenshots: [],
    keyFeatures: [
      '5 built-in templates: Single School, Trust with Schools, Zonal Society, College Group, and Multi-Campus Management.',
      'Strict sibling isolation: Branch A can never access Branch B records even inside the same society.',
      'Automatic delegation expiry: temporary authority expires at `endsAt` with full revocation tracking.',
      'Consolidation engine eliminates configured inter-entity transfers to avoid double-counting balances.',
      'Maker-checker validation blocks self-approval where segregation of duties is enabled.',
    ],
    operationalSteps: [
      { step: 1, title: 'Pick Governance Template', desc: 'Select the hierarchy template matching your society or trust (optional levels can be skipped without code changes).' },
      { step: 2, title: 'Register Nodes & Legal Entities', desc: 'Create OrganisationNode and LegalEntity records through /api/admin/org-hierarchy; cycles and cross-tenant links are blocked server-side.' },
      { step: 3, title: 'Assign Memberships & Delegations', desc: 'Grant node-scoped roles and time-bound delegations with explicit action lists and expiry timestamps.' },
      { step: 4, title: 'Configure Budget Cascade & Elimination Rules', desc: 'Map parent-to-child budget allocations and inter-entity elimination accounts for consolidated reporting.' },
    ],
    fieldReference: [
      { field: 'nodeType', type: 'Enum', purpose: 'platform | society | zone | institution | branch | department | cost_centre' },
      { field: 'effectiveFrom / effectiveTo', type: 'ISO Date', purpose: 'Preserves historical relationships across transfers, mergers, and closures' },
      { field: 'legalEntityId', type: 'Reference ID', purpose: 'Keeps statutory books separate per legal entity' },
    ],
    troubleshooting: [
      { error: 'Cycle or rank inversion rejected', cause: 'Parent node is lower or equal in hierarchy rank or creates a loop', remedy: 'Assign a valid ancestor node (e.g. Institution as parent of Branch).' },
      { error: 'Cross-tenant access denied (403)', cause: 'Client requested a tenantId different from verified session claims', remedy: 'Never pass another tenant ID; verify user membership assignment.' },
    ],
  },
  {
    id: 'accounts-hub',
    category: 'finance',
    titleEn: '3. Financial Accounting Centre (Unified Workspace)',
    titlePa: '੩. ਵਿੱਤੀ ਲੇਖਾ ਕੇਂਦਰ (ਇਕੱਠਾ ਵਰਕਸਪੇਸ)',
    route: '/dashboard/accounts',
    authorizedRoles: ['Central Admin', 'Branch / Principal', 'Accounts Officer', 'Auditor'],
    summaryEn: 'Merged Account Management & Tally Integration workspace powered by posted-journal integrity, Trial Balance, Cash/Bank Books, BRS, and approval-gated voucher lifecycle.',
    summaryPa: 'ਅਕਾਊਂਟ ਮੈਨੇਜਮੈਂਟ ਅਤੇ ਟੈਲੀ ਇੰਟੀਗ੍ਰੇਸ਼ਨ ਨੂੰ ਮਿਲਾ ਕੇ ਬਣਾਇਆ ਗਿਆ ਕੇਂਦਰੀ ਵਿੱਤੀ ਕੇਂਦਰ।',
    screenshots: [
      { filename: 'banking_reconciliation.png', caption: 'Bank Reconciliation Statement (BRS)' },
      { filename: 'bill_processing.png', caption: 'Vendor Bill Processing & Verification' },
      { filename: 'advances_workflow.png', caption: 'Staff Advance & Settlement Workflow' },
    ],
    keyFeatures: [
      '10 unified workspace tabs: Overview, Chart of Accounts, Tally Integration, Voucher Management, Ledgers & Registers, Reconciliation, Bank & Cash, Controls & Audit, Financial Periods, and Financial Reports.',
      'Posted-journal integrity engine flags unbalanced entries, duplicate source keys, and stale local caches.',
      'Voucher lifecycle: Draft → Submitted → Approved → Posted → Reconciled → Locked.',
      'Configurable approval thresholds (tenant-defined, e.g. below/above ₹5,000) and period locks.',
      'No hardcoded fallback budgets or assumed bank balances—missing configuration is flagged clearly.',
    ],
    operationalSteps: [
      { step: 1, title: 'Verify Scope & FY', desc: 'Open /dashboard/accounts and confirm active institution, Financial Year, and source filter (ERP / Tally / Reconciled).' },
      { step: 2, title: 'Import & Map Tally Masters', desc: 'Import Tally groups/ledgers before vouchers, and map every external ledger to an EduLedger account ID.' },
      { step: 3, title: 'Post Balanced Vouchers', desc: 'Create Receipt, Payment, Contra, or Journal vouchers with supporting documents; debit must equal credit.' },
      { step: 4, title: 'Reconcile & Lock Period', desc: 'Run Bank & Tally reconciliation, resolve unmatched items, and lock closed financial periods.' },
    ],
    troubleshooting: [
      { error: 'Duplicate source voucher skipped', cause: 'Idempotency key / voucher reference already exists in ledger', remedy: 'Inspect Reconciliation tab to verify the existing posted voucher before retrying.' },
      { error: 'Budget or bank account unconfigured', cause: 'Missing server-side allocation or active bank account mapping', remedy: 'Configure the approved budget head or active bank ledger; EduLedger never assumes fake balances.' },
    ],
  },
  {
    id: 'fee-gateway',
    category: 'finance',
    titleEn: '4. Fee Management & Payment Gateway',
    titlePa: '੪. ਫੀਸ ਪ੍ਰਬੰਧਨ ਅਤੇ ਪੇਮੈਂਟ ਗੇਟਵੇ',
    route: '/dashboard/fee-management',
    authorizedRoles: ['Central Admin', 'Branch / Principal', 'Cashier', 'Accounts Officer'],
    summaryEn: 'End-to-end fee demand, concessions, fines, counter/online collections, inactive student historical balances, and automated settlement reconciliation.',
    summaryPa: 'ਫੀਸ ਡਿਮਾਂਡ, ਰਿਆਇਤਾਂ, ਜੁਰਮਾਨੇ, ਕਾਊਂਟਰ/ਆਨਲਾਈਨ ਵਸੂਲੀ ਅਤੇ ਬੈਂਕ ਮਿਲਾਨ।',
    screenshots: [
      { filename: 'fee_collection.png', caption: 'Fee Collection Counter & Instant Receipt Generation' },
    ],
    keyFeatures: [
      'Versioned fee schedules by academic year, class/programme, and category.',
      'Separate reporting of active student strength versus historical/inactive student fee liabilities.',
      'Supports UPI / QR / POS gateway verification with idempotent webhook settlement.',
      'Defaulter ageing, concession/waiver audit trail, and class-wise recovery comparisons.',
    ],
    operationalSteps: [
      { step: 1, title: 'Configure Fee Heads & Gateway', desc: 'Open /dashboard/fee-management, set class fee slabs, and verify active payment gateway health.' },
      { step: 2, title: 'Generate Demand & Allocate Slabs', desc: 'Assign tuition, transport, and optional fees with approved scholarship or sibling concessions.' },
      { step: 3, title: 'Collect & Issue Receipts', desc: 'Record cash/bank/UPI payments and print or download verified receipts with unique receipt IDs.' },
      { step: 4, title: 'Reconcile Settlements', desc: 'Match online transactions and daily counter totals against bank credits in Accounts.' },
    ],
  },
  {
    id: 'budget-engine',
    category: 'finance',
    titleEn: '5. Institutional Budget & Grant Management',
    titlePa: '੫. ਸੰਸਥਾਗਤ ਬਜਟ ਅਤੇ ਗ੍ਰਾਂਟ ਪ੍ਰਬੰਧਨ',
    route: '/dashboard/budgets',
    authorizedRoles: ['Central Admin', 'Executive', 'Branch / Principal', 'Accounts Officer'],
    summaryEn: 'Head-wise budgeting, custom group/head creation, parent-to-child allocations, purchase commitments, grant utilisation certificates, and professional multilingual PDF/Excel exports.',
    summaryPa: 'ਬਜਟ ਹੈੱਡ, ਗ੍ਰਾਂਟ ਵਰਤੋਂ ਪ੍ਰਮਾਣ-ਪੱਤਰ, ਖ਼ਰਚ ਸੀਮਾਵਾਂ ਅਤੇ ਬਹੁ-ਭਾਸ਼ਾਈ PDF/Excel ਰਿਪੋਰਟਾਂ।',
    screenshots: [],
    keyFeatures: [
      'Supports custom budget groups and heads alongside predefined institutional templates.',
      'Hierarchical cascade tracks Approved Allocation, Commitments, Actual Expenditure, and Remaining Balance.',
      'Alerts for overspending, unspent allocations, expiring grants, and missing utilisation proofs.',
      'Clean multilingual PDF and Excel proforma exports with proper Gurmukhi/Devanagari rendering.',
    ],
    operationalSteps: [
      { step: 1, title: 'Select Financial Year & Institution', desc: 'Open /dashboard/budgets and choose the target branch or consolidated view.' },
      { step: 2, title: 'Enter Estimates & Next-FY Demand', desc: 'Fill actuals, revised estimates, and proposed next-year demand under each head.' },
      { step: 3, title: 'Submit for Approval', desc: 'Route budget proposals through the Central Approval Inbox and lock approved limits.' },
      { step: 4, title: 'Monitor Actuals & Export', desc: 'Track live variance against posted vouchers and export PDF/Excel schedules.' },
    ],
  },
  {
    id: 'salary-payroll',
    category: 'workforce',
    titleEn: '6. Salary Approval & Payroll Desk',
    titlePa: '੬. ਤਨਖਾਹ ਪ੍ਰਵਾਨਗੀ ਅਤੇ ਪੇਰੋਲ ਡੈਸਕ',
    route: '/dashboard/salary',
    authorizedRoles: ['Central Admin', 'Executive', 'Branch / Principal', 'HR / Payroll Officer'],
    summaryEn: 'Attendance-linked payroll with Grant-in-Aid splits (Govt Share + Branch / School Share), salary drafts, audit verification, revisions, claims, and bank disbursement tracking.',
    summaryPa: 'ਹਾਜ਼ਰੀ-ਅਧਾਰਿਤ ਤਨਖਾਹ, ਸਰਕਾਰੀ/ਸੰਸਥਾਗਤ ਹਿੱਸਾ, ਆਡਿਟ ਜਾਂਚ ਅਤੇ ਬੈਂਕ ਡਿਸਬਰਸਮੈਂਟ।',
    screenshots: [],
    keyFeatures: [
      '7 streamlined tabs: Overview, Salary Drafts, Salary Audit, Final Review, Disbursement, Revisions & Claims, and Reports.',
      'Configurable Salary Structures: Fully Management Paid, Grant-in-Aid (Govt + Branch / School Share %), and contract modes.',
      'Attendance, approved leave, CL/LWP, and advance recovery deductions flow directly into calculations.',
      'Every manual salary override records reason, author, and timestamp for audit review.',
    ],
    operationalSteps: [
      { step: 1, title: 'Lock Approved Attendance', desc: 'Confirm all biometric exceptions and leaves are reviewed before preparing drafts.' },
      { step: 2, title: 'Generate Salary Drafts', desc: 'Review gross earnings, Govt Share, Branch / School Share, deductions, and advance recoveries.' },
      { step: 3, title: 'Complete Audit & Final Review', desc: 'Submit drafts for audit check and executive approval.' },
      { step: 4, title: 'Track Disbursement & Reconcile', desc: 'Record bank advice evidence and reconcile payroll totals with the General Ledger.' },
    ],
  },
  {
    id: 'biometric-cloud-2',
    category: 'workforce',
    titleEn: '7. Biometric Cloud Control Centre 2.0 & Offline Upload',
    titlePa: '੭. ਬਾਇਓਮੈਟ੍ਰਿਕ ਕਲਾਊਡ ਕੰਟਰੋਲ ਸੈਂਟਰ 2.0 ਅਤੇ ਆਫ਼ਲਾਈਨ ਅਪਲੋਡ',
    route: '/dashboard/attendance',
    authorizedRoles: ['Central Admin', 'Branch / Principal', 'HR / Payroll Officer'],
    summaryEn: 'Cloud-first biometric attendance hub with real device ID discovery, date-wise Live Logs (no manual serial gate), Offline Upload fallback, duplicate burst filtering, and calculated Daily Attendance Register.',
    summaryPa: 'ਅਸਲ ਡਿਵਾਈਸ ਆਈ.ਡੀ., ਤਾਰੀਖ਼-ਵਾਰ ਲਾਈਵ ਲੌਗ, ਆਫ਼ਲਾਈਨ ਅਪਲੋਡ ਅਤੇ ਆਟੋਮੈਟਿਕ ਹਾਜ਼ਰੀ ਰਜਿਸਟਰ।',
    screenshots: [],
    keyFeatures: [
      'No manual serial-number gate: pick any date range to view real received punches immediately.',
      'Real Device ID resolver rejects missing/unverified IDs instead of inventing fallback device names.',
      'Offline Upload tab imports CSV/TXT/DAT punch files when devices are temporarily offline.',
      'Attendance engine calculates First-In / Last-Out, late arrivals, early departures, burst duplicates, missing punches, and approved-leave precedence.',
    ],
    operationalSteps: [
      { step: 1, title: 'Check Cloud Connection', desc: 'Open /dashboard/attendance and inspect API status, discovered device IDs, and last sync timestamp.' },
      { step: 2, title: 'Query Date-Wise Live Logs', desc: 'Filter by Today, Yesterday, custom date range, employee, branch, or device ID; export CSV if needed.' },
      { step: 3, title: 'Use Offline Upload When Needed', desc: 'If a machine is awaiting poll or offline, import exported punch logs under the Offline Upload tab.' },
      { step: 4, title: 'Resolve Exceptions', desc: 'Review unmapped IDs and missing punches before locking attendance for payroll or timetable substitution.' },
    ],
  },
  {
    id: 'timetable-studio-2',
    category: 'academic',
    titleEn: '8. Timetable Studio 2.0 & AI Substitution Planner',
    titlePa: '੮. ਟਾਈਮਟੇਬਲ ਸਟੂਡੀਓ 2.0 ਅਤੇ AI ਬਦਲੀ ਪਲਾਨਰ',
    route: '/dashboard/timetable',
    authorizedRoles: ['Branch / Principal', 'Academic Coordinator', 'Central Admin'],
    summaryEn: 'Links real biometric attendance and approved leaves directly to scheduled periods to detect vacant slots and rank clash-free substitute teachers.',
    summaryPa: 'ਬਾਇਓਮੈਟ੍ਰਿਕ ਹਾਜ਼ਰੀ ਨਾਲ ਖਾਲੀ ਪੀਰੀਅਡ ਪਛਾਣ ਅਤੇ ਬਿਨਾਂ ਟਕਰਾਅ ਵਾਲੇ ਬਦਲਵੇਂ ਅਧਿਆਪਕਾਂ ਦੀ ਸਿਫ਼ਾਰਸ਼।',
    screenshots: [],
    keyFeatures: [
      'Distinguishes Present, Late, Early Departure, Absent, Approved Leave, Missing Punch, and Pending Sync.',
      'Sync outages never automatically mark a teacher absent.',
      'Ranked substitute engine checks subject qualification, free period, daily/weekly cap, and consecutive periods.',
      'Manual coordinator overrides preserve complete audit history with hard-clash blocking.',
    ],
    operationalSteps: [
      { step: 1, title: 'Review Attendance Availability', desc: 'Check absent, late, and leave-approved teachers for the active day.' },
      { step: 2, title: 'Inspect Vacant Periods', desc: 'View every impacted class, section, and subject slot.' },
      { step: 3, title: 'Confirm Substitutions', desc: 'Pick recommended candidates or override manually; EduLedger blocks double-booking.' },
      { step: 4, title: 'Publish Substitution Register', desc: 'Share updated daily schedules and retain teacher-wise substitution workload logs.' },
    ],
  },
  {
    id: 'academics-students',
    category: 'academic',
    titleEn: '9. Academics, Admissions & Student Portal',
    titlePa: '੯. ਅਕਾਦਮਿਕ, ਦਾਖ਼ਲਾ ਅਤੇ ਵਿਦਿਆਰਥੀ ਪੋਰਟਲ',
    route: '/dashboard/students',
    authorizedRoles: ['Branch / Principal', 'Teacher / Staff', 'Student / Parent'],
    summaryEn: 'Student lifecycle from enquiry to alumni, admissions & enrollment reports (boys/girls strength), examinations, and upgraded Student self-service portal.',
    summaryPa: 'ਦਾਖ਼ਲਾ, ਵਿਦਿਆਰਥੀ ਸੰਖਿਆ ਰਿਪੋਰਟਾਂ, ਪ੍ਰੀਖਿਆਵਾਂ ਅਤੇ ਵਿਦਿਆਰਥੀ ਪੋਰਟਲ।',
    screenshots: [],
    keyFeatures: [
      'Academic Reports tab with admission/enrollment totals, boys/girls strength breakdown, and exports.',
      'Upgraded Student Portal with profile summary, attendance, timetable, fee receipts, and CSV downloads.',
      'Preserves historical enrolment and fee history separately from active strength.',
    ],
    operationalSteps: [
      { step: 1, title: 'Manage Admissions & Classes', desc: 'Capture enquiries, verify documents, allocate classes/sections, and maintain admission numbers.' },
      { step: 2, title: 'Run Academic Reports', desc: 'Open Academics → Reports for enrollment strength and gender-wise summaries.' },
      { step: 3, title: 'Enable Student Access', desc: 'Students/parents sign in at /login/student to view attendance, receipts, and notices.' },
    ],
  },
  {
    id: 'inventory-purchase',
    category: 'operations',
    titleEn: '10. Inventory, Procurement & Fixed Assets',
    titlePa: '੧੦. ਇਨਵੈਂਟਰੀ, ਖ਼ਰੀਦ ਅਤੇ ਸਥਾਈ ਸੰਪਤੀਆਂ',
    route: '/dashboard/inventory',
    authorizedRoles: ['Central Admin', 'Branch / Principal', 'Store Officer'],
    summaryEn: 'Transaction-backed central stock, branch stores, purchase requisitions, GRN verification, invoice matching, and fixed asset register kept distinct from consumables.',
    summaryPa: 'ਸੈਂਟਰਲ ਸਟੋਰ, ਖ਼ਰੀਦ ਆਰਡਰ, GRN ਤਸਦੀਕ ਅਤੇ ਸਥਾਈ ਸੰਪਤੀ ਰਜਿਸਟਰ।',
    screenshots: [],
    keyFeatures: [
      'Stock increases only after verified physical receipt (GRN), never on PO creation alone.',
      'Separate Fixed Assets register with valuation, custodian, movement, and disposal history.',
      'Reorder alerts, inward/outward store ledger, and PDF/Excel export.',
    ],
    operationalSteps: [
      { step: 1, title: 'Raise Requisition & PO', desc: 'Submit purchase requests, compare quotes, check budget availability, and issue PO.' },
      { step: 2, title: 'Post Verified GRN', desc: 'Record received/short/damaged quantities against invoice and update stock ledger.' },
      { step: 3, title: 'Track Fixed Assets', desc: 'Register capital items separately with tag/QR, location, and custodian.' },
    ],
  },
  {
    id: 'transport',
    category: 'operations',
    titleEn: '11. Transport & Fleet Management',
    titlePa: '੧੧. ਟ੍ਰਾਂਸਪੋਰਟ ਅਤੇ ਵਾਹਨ ਪ੍ਰਬੰਧਨ',
    route: '/dashboard/fleet',
    authorizedRoles: ['Central Admin', 'Branch / Principal', 'Transport Officer'],
    summaryEn: 'Vehicles, document expiry alerts, drivers/attendants, routes/stops, capacity validation, fuel/maintenance logs, and route-wise fee tracking.',
    summaryPa: 'ਵਾਹਨ, ਦਸਤਾਵੇਜ਼ ਮਿਆਦ ਚੇਤਾਵਨੀਆਂ, ਰੂਟ, ਡਰਾਈਵਰ ਅਤੇ ਬਾਲਣ/ਮੁਰੰਮਤ ਲੌਗ।',
    screenshots: [],
    keyFeatures: [
      'Tracks insurance, fitness, permit, pollution certificate, and driver licence expiries.',
      'Vehicle capacity validation and route-wise student rosters.',
      'Operating cost, fuel consumption, and maintenance history analytics.',
    ],
    operationalSteps: [
      { step: 1, title: 'Register Fleet & Staff', desc: 'Add vehicles, licences, and insurance renewal dates.' },
      { step: 2, title: 'Assign Routes & Students', desc: 'Map stops and verify passenger counts do not exceed vehicle capacity.' },
      { step: 3, title: 'Log Fuel & Repairs', desc: 'Record fuel receipts and workshop invoices linked to Accounts.' },
    ],
  },
  {
    id: 'dispatch-dak',
    category: 'operations',
    titleEn: '12. Dispatch, DAK & Communication Hub',
    titlePa: '੧੨. ਡਾਕ, ਡਿਸਪੈਚ ਅਤੇ ਸੰਚਾਰ ਹੱਬ',
    route: '/dashboard/dispatch',
    authorizedRoles: ['Central Admin', 'Branch / Principal', 'Office Clerk'],
    summaryEn: 'Centralised inward/outward mail registry, multilingual letter editor, notices, messaging, and grievance tracking.',
    summaryPa: 'ਆਉਣ-ਜਾਣ ਵਾਲੀ ਡਾਕ, ਬਹੁ-ਭਾਸ਼ਾਈ ਪੱਤਰ ਐਡੀਟਰ, ਨੋਟਿਸ ਅਤੇ ਸ਼ਿਕਾਇਤ ਨਿਵਾਰਣ।',
    screenshots: [],
    keyFeatures: [
      'Sequential Inward and Outward DAK numbers with postal tracking and attachment scans.',
      'Multilingual letter drafting with institution letterhead templates.',
      'Integrated duty notices and feedback/grievance resolution workflow.',
    ],
    operationalSteps: [
      { step: 1, title: 'Log Inward/Outward Mail', desc: 'Open /dashboard/dispatch and assign serial number, sender/recipient, and scan.' },
      { step: 2, title: 'Draft & Send Letters', desc: 'Use Letter Editor for official memos in English, Hindi, or Punjabi.' },
      { step: 3, title: 'Export Diary Register', desc: 'Download Excel/PDF registers for audit verification.' },
    ],
  },
  {
    id: 'reports-studio',
    category: 'finance',
    titleEn: '13. Reporting & Document Studio',
    titlePa: '੧੩. ਰਿਪੋਰਟਿੰਗ ਅਤੇ ਦਸਤਾਵੇਜ਼ ਸਟੂਡੀਓ',
    route: '/dashboard/reports',
    authorizedRoles: ['All Authorised Roles (Scope-Filtered)'],
    summaryEn: 'Unified report catalogue and template designer covering Accounting, Fees, Salary, Attendance, Inventory, Transport, Budgets, Academics, and Administration.',
    summaryPa: 'ਸਮੂਹ ਮਾਡਿਊਲਾਂ ਲਈ ਏਕੀਕ੍ਰਿਤ ਰਿਪੋਰਟ ਕੈਟਾਲਾਗ ਅਤੇ ਕਸਟਮ ਟੈਂਪਲੇਟ ਡਿਜ਼ਾਈਨਰ।',
    screenshots: [],
    keyFeatures: [
      'Single report registry deduplicating module reports across live data and templates.',
      'Custom headers, footers, signatory blocks, column ordering, and PDF/Excel export.',
      'Role- and branch-scoped filtering; Admin-only Institutional Benchmarking.',
    ],
    operationalSteps: [
      { step: 1, title: 'Search Report Catalogue', desc: 'Open /dashboard/reports and filter by module, favourites, or Financial Year.' },
      { step: 2, title: 'Apply Scope & Preview', desc: 'Verify institution, date window, and denominators before exporting.' },
      { step: 3, title: 'Customise Templates', desc: 'Use Report Templates to save reusable institutional PDF/Excel layouts.' },
    ],
  },
  {
    id: 'ai-voice-assistant',
    category: 'system',
    titleEn: '14. Floating AI & Voice Assistant (Vercel AI Gateway)',
    titlePa: '੧੪. ਫਲੋਟਿੰਗ AI ਅਤੇ ਵਾਇਸ ਅਸਿਸਟੈਂਟ',
    route: '/dashboard/ai-connect',
    authorizedRoles: ['All Authorised Users (Role-Scoped)'],
    summaryEn: 'Always-accessible floating assistant powered centrally by Vercel AI Gateway with English, Hindi, and Punjabi voice commands, speech output, smart ERP search, and live data Q&A.',
    summaryPa: 'Vercel AI Gateway ਨਾਲ ਚੱਲਣ ਵਾਲਾ ਅੰਗਰੇਜ਼ੀ, ਹਿੰਦੀ ਅਤੇ ਪੰਜਾਬੀ ਵਾਇਸ/ਟੈਕਸਟ ਅਸਿਸਟੈਂਟ।',
    screenshots: [],
    keyFeatures: [
      'Centralised Vercel AI Gateway routing—no individual API keys scattered across modules.',
      'Voice-to-text & text-to-speech in English, Hindi, and Punjabi with mute and speed controls.',
      'Natural-language navigation and global record search across all authorised modules.',
      'Read-only queries run immediately; financial postings, approvals, and deletions require explicit confirmation.',
    ],
    operationalSteps: [
      { step: 1, title: 'Open Floating Assistant', desc: 'Click the EduLedger AI icon on any screen or open /dashboard/ai-connect.' },
      { step: 2, title: 'Type or Speak Naturally', desc: 'Ask e.g. "Open Fee Management" or "Show December salary pending approval".' },
      { step: 3, title: 'Review & Confirm', desc: 'Verify source filters on summaries; approve sensitive writes inside standard ERP workflows.' },
    ],
  },
  {
    id: 'multi-language-i18n',
    category: 'system',
    titleEn: '15. Multi-Language Support (8 Languages & RTL)',
    titlePa: '੧੫. ਬਹੁ-ਭਾਸ਼ਾਈ ਸਹਾਇਤਾ (੮ ਭਾਸ਼ਾਵਾਂ ਅਤੇ RTL)',
    route: '/dashboard',
    authorizedRoles: ['All Users'],
    summaryEn: 'Switch instantly between English, Hindi, Punjabi, Marathi, Gujarati, Bengali, Tamil, and Urdu (with automatic RTL layout) across web and desktop.',
    summaryPa: 'ਵੈੱਬ ਅਤੇ ਡੈਸਕਟਾਪ ਤੇ EN | हिं | ਪੰ ਟੈਬਾਂ ਅਤੇ ਗਲੋਬ ਮੇਨੂ ਨਾਲ ੮ ਭਾਸ਼ਾਵਾਂ ਵਿੱਚ ਬਦਲੋ।',
    screenshots: [],
    keyFeatures: [
      'Refined segmented tabs (EN | हिं | ਪੰ) plus globe dropdown for all 8 languages.',
      'Automatic RTL direction (`dir="rtl"`) when Urdu is active.',
      'DOM translator updates visible text, placeholders, tooltips, and aria-labels while preserving currency & numbers.',
      'Clean verbatim restoration to English when switching scripts; saved preference persists across sessions.',
    ],
    operationalSteps: [
      { step: 1, title: 'Use Top-Bar Language Tabs', desc: 'Click EN, हिं (Hindi), or ਪੰ (Punjabi) in the navbar or homepage header.' },
      { step: 2, title: 'Open Globe Menu', desc: 'Select Marathi, Gujarati, Bengali, Tamil, or Urdu (RTL) from the dropdown.' },
      { step: 3, title: 'Consistent Across Desktop', desc: 'The same selector works in the Profile menu and Desktop Portal Launcher.' },
    ],
  },
  {
    id: 'diagnostics-recovery',
    category: 'system',
    titleEn: '16. Diagnostics, Security & Recovery',
    titlePa: '੧੬. ਜਾਂਚ, ਸੁਰੱਖਿਆ ਅਤੇ ਰਿਕਵਰੀ',
    route: '/dashboard/help',
    authorizedRoles: ['All Users (Escalation Scoped)'],
    summaryEn: 'Practical troubleshooting steps for cloud biometric sync, payment gateways, AI gateway policies, browser/desktop cache refresh, and support escalation.',
    summaryPa: 'ਬਾਇਓਮੈਟ੍ਰਿਕ ਕਲਾਊਡ, ਗੇਟਵੇ, AI ਨੀਤੀ, ਕੈਸ਼ ਸਫ਼ਾਈ ਅਤੇ ਸਹਾਇਤਾ ਟਿਕਟ ਹੱਲ।',
    screenshots: [
      { filename: 'help_desk.png', caption: 'In-App Help Desk & Support Portal' },
    ],
    keyFeatures: [
      'Clear diagnostics distinguishing connectivity, device poll pending, and unmapped employee IDs.',
      'Redacted upstream AI Gateway error reporting without exposing secrets or PII.',
      'Clear Cache & Boost utility resets stale service worker assets safely.',
      'Desktop auto-updater keeps web and Windows builds aligned.',
    ],
    operationalSteps: [
      { step: 1, title: 'Check Biometric Sync', desc: 'Confirm API connection and last sync time in /dashboard/attendance; use Offline Upload if a terminal is disconnected.' },
      { step: 2, title: 'Verify Payment Gateway', desc: 'Run Test Connection inside Fee Management if online receipts fail to update.' },
      { step: 3, title: 'Clear Stale Cache', desc: 'Use Clear Cache & Boost from the sidebar footer if old UI labels appear.' },
      { step: 4, title: 'Raise Support Ticket', desc: 'Open /dashboard/help with module name, timestamp, and error code.' },
    ],
    troubleshooting: [
      { error: 'AI Gateway HTTP 403', cause: 'Vercel team/billing/spend-limit policy restriction on gateway key', remedy: 'Check Vercel AI Gateway team budget and allowed model policy; core ERP continues normally.' },
      { error: 'Biometric command stuck on pending', cause: 'Terminal has not polled the FKWeb/cloud endpoint yet', remedy: 'Verify terminal cloud server URL & branch API key, or import logs via Offline Upload tab.' },
    ],
  },
];

export function UserManualClient() {
  const { isPunjabi } = useLanguage();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [activeChapterId, setActiveChapterId] = useState<string>('org-hierarchy-2');
  const [zoomedImage, setZoomedImage] = useState<{ src: string; caption: string } | null>(null);

  const filteredChapters = useMemo(() => {
    return CHAPTERS.filter((ch) => {
      const matchesCategory = selectedCategory === 'all' || ch.category === selectedCategory;
      const q = searchQuery.toLowerCase();
      const matchesSearch =
        !searchQuery ||
        ch.titleEn.toLowerCase().includes(q) ||
        ch.titlePa.toLowerCase().includes(q) ||
        ch.summaryEn.toLowerCase().includes(q) ||
        ch.summaryPa.toLowerCase().includes(q) ||
        ch.keyFeatures.some((f) => f.toLowerCase().includes(q)) ||
        ch.operationalSteps.some(
          (s) => s.title.toLowerCase().includes(q) || s.desc.toLowerCase().includes(q)
        );
      return matchesCategory && matchesSearch;
    });
  }, [searchQuery, selectedCategory]);

  const activeChapter = useMemo(() => {
    return filteredChapters.find((c) => c.id === activeChapterId) || filteredChapters[0] || CHAPTERS[0];
  }, [filteredChapters, activeChapterId]);

  const activeIndex = useMemo(
    () => filteredChapters.findIndex((c) => c.id === activeChapter.id),
    [filteredChapters, activeChapter.id]
  );

  const [completedSteps, setCompletedSteps] = useState<Record<string, boolean>>({});

  React.useEffect(() => {
    try {
      const raw = localStorage.getItem('eduledger_manual_progress_v1');
      if (raw) setCompletedSteps(JSON.parse(raw));
    } catch {
      // Ignore corrupt cache
    }
  }, []);

  const toggleStepDone = (chapterId: string, stepNum: number) => {
    const key = `${chapterId}:${stepNum}`;
    setCompletedSteps((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try {
        localStorage.setItem('eduledger_manual_progress_v1', JSON.stringify(next));
      } catch {
        // Ignore quota errors
      }
      return next;
    });
  };

  const chapterDoneCount = activeChapter.operationalSteps.filter(
    (s) => completedSteps[`${activeChapter.id}:${s.step}`]
  ).length;
  const chapterTotalSteps = activeChapter.operationalSteps.length || 1;
  const chapterPct = Math.round((chapterDoneCount / chapterTotalSteps) * 100);

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="container mx-auto py-6 px-4 md:px-6 space-y-6">
      {/* Header Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 p-6 md:p-8 text-white shadow-xl border border-slate-800">
        <div className="absolute top-0 right-0 -mt-8 -mr-8 h-64 w-64 rounded-full bg-amber-500/10 blur-3xl" />
        <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-amber-400 font-bold text-xs tracking-widest uppercase">
                EduLedger 2.0 • Enterprise ERP
              </span>
              <Badge variant="outline" className="border-amber-400/40 text-amber-300 text-[10px] uppercase font-mono">
                v2.0-Enterprise
              </Badge>
              <Badge className="bg-emerald-600/80 text-white text-[10px] uppercase">
                16 Chapters
              </Badge>
            </div>
            <h1 className="text-2xl md:text-3xl font-black tracking-tight text-white">
              {isPunjabi ? 'ਐਜੂਲੈਜਰ 2.0 ਸੰਸਥਾਗਤ ਸੰਚਾਲਨ ਮੈਨੂਅਲ' : 'EduLedger Enterprise Operations Manual'}
            </h1>
            <p className="text-sm text-slate-300 max-w-3xl leading-relaxed">
              {isPunjabi
                ? 'ਸੁਸਾਇਟੀ/ਸ਼ਾਖਾ ਹਾਇਰਾਰਕੀ, ਵਿੱਤੀ ਲੇਖਾ ਕੇਂਦਰ, ਫੀਸ, ਬਜਟ, ਤਨਖਾਹ, ਬਾਇਓਮੈਟ੍ਰਿਕ ਕਲਾਊਡ 2.0, AI ਟਾਈਮਟੇਬਲ, ਵਾਇਸ ਅਸਿਸਟੈਂਟ ਅਤੇ ੮ ਭਾਸ਼ਾਵਾਂ ਲਈ ਪੂਰੀ ਸੰਚਾਲਨ ਗਾਈਡ।'
                : 'Complete Standard Operating Procedures (SOP) for Society/Trust hierarchy, unified financial accounting, fees, budgets, payroll, biometric cloud 2.0, AI timetable substitution, floating voice assistant, and 8-language support.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Button
              asChild
              className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold shadow-lg shadow-amber-500/20"
            >
              <a href="/api/user-manual" download="EduLedger_2_0_Enterprise_Operations_Manual.pdf">
                <FileDown className="mr-2 h-4 w-4" />
                {isPunjabi ? 'PDF ਡਾਊਨਲੋਡ ਕਰੋ' : 'Download PDF Manual'}
              </a>
            </Button>
            <Button
              asChild
              variant="outline"
              className="border-emerald-400/50 bg-emerald-500/10 text-emerald-100 hover:bg-emerald-500/20"
            >
              <a href="/EduLedger_Institution_Portal_User_Guide_English.pdf" download="EduLedger_Institution_Portal_User_Guide_English.pdf">
                <FileDown className="mr-2 h-4 w-4" />
                {isPunjabi ? 'ਸੰਸਥਾ ਗਾਈਡ (44 ਪੰਨੇ)' : 'Institution Guide (44 pp)'}
              </a>
            </Button>
            <Button
              variant="outline"
              onClick={handlePrint}
              className="border-slate-600 bg-slate-800/50 text-white hover:bg-slate-700"
            >
              <Printer className="mr-2 h-4 w-4" />
              {isPunjabi ? 'ਪ੍ਰਿੰਟ ਕਰੋ' : 'Print View'}
            </Button>
          </div>
        </div>
      </div>

      {/* Beginner Learning Section */}
      <BeginnerLearning
        isPunjabi={isPunjabi}
        chapters={CHAPTERS.map((c) => ({
          id: c.id,
          title: isPunjabi ? c.titlePa : c.titleEn,
          route: c.route,
          summary: isPunjabi ? c.summaryPa : c.summaryEn,
          steps: c.operationalSteps.map((s) => ({ title: s.title, desc: s.desc })),
        }))}
      />

      {/* Search and Category Filter Toolbar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 bg-card p-4 rounded-xl border shadow-sm">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={isPunjabi ? 'ਮਾਡਿਊਲ, ਕਾਰਵਾਈ ਜਾਂ ਗਾਈਡ ਖੋਜੋ...' : 'Search manual by module, step, or keyword...'}
            className="pl-9 bg-background"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
          {[
            { id: 'all', label: isPunjabi ? 'ਸਾਰੇ (੧੬)' : 'All Chapters (16)' },
            { id: 'core', label: isPunjabi ? 'ਲੌਗਇਨ ਤੇ ਹਾਇਰਾਰਕੀ' : 'Auth & Hierarchy' },
            { id: 'finance', label: isPunjabi ? 'ਵਿੱਤ ਤੇ ਅਕਾਊਂਟਸ' : 'Finance & Accounts' },
            { id: 'workforce', label: isPunjabi ? 'ਤਨਖਾਹ ਤੇ ਹਾਜ਼ਰੀ' : 'Payroll & Biometric' },
            { id: 'academic', label: isPunjabi ? 'ਅਕਾਦਮਿਕ ਤੇ AI' : 'Academics & AI' },
            { id: 'operations', label: isPunjabi ? 'ਸਟੋਰ, ਫਲੀਟ ਤੇ ਡਾਕ' : 'Operations' },
            { id: 'system', label: isPunjabi ? 'AI, ਭਾਸ਼ਾਵਾਂ ਤੇ ਮਦਦ' : 'AI, Languages & Help' },
          ].map((cat) => (
            <Button
              key={cat.id}
              variant={selectedCategory === cat.id ? 'default' : 'ghost'}
              size="sm"
              onClick={() => setSelectedCategory(cat.id)}
              className="text-xs h-8 whitespace-nowrap"
            >
              {cat.label}
            </Button>
          ))}
        </div>
      </div>

      {/* Main Chapter Viewer Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Sidebar: Chapter List */}
        <div className="lg:col-span-4 space-y-2">
          <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground px-2">
            {isPunjabi ? 'ਮਾਡਿਊਲ ਸੂਚੀ (ਚੋਣ ਕਰੋ)' : 'Operational Chapters (Select to View)'}
          </div>
          <div className="space-y-1.5 max-h-[850px] overflow-y-auto pr-1">
            {filteredChapters.length === 0 ? (
              <div className="p-4 rounded-xl border border-dashed text-center space-y-2 bg-card">
                <p className="text-xs font-semibold text-muted-foreground">
                  {isPunjabi ? 'ਕੋਈ ਮੇਲ ਖਾਂਦਾ ਅਧਿਆਇ ਨਹੀਂ ਮਿਲਿਆ।' : 'No manual chapters match your search or category filter.'}
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => { setSearchQuery(''); setSelectedCategory('all'); }}
                  className="h-7 text-xs"
                >
                  {isPunjabi ? 'ਫਿਲਟਰ ਰੀਸੈਟ ਕਰੋ' : 'Reset Filters'}
                </Button>
              </div>
            ) : filteredChapters.map((ch) => {
              const isActive = ch.id === activeChapter.id;
              return (
                <button
                  key={ch.id}
                  onClick={() => setActiveChapterId(ch.id)}
                  className={`w-full text-left p-3.5 rounded-xl border transition-all duration-150 ${
                    isActive
                      ? 'bg-primary text-primary-foreground border-primary shadow-md'
                      : 'bg-card hover:bg-muted/60 text-foreground border-border'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className={`text-xs font-bold leading-snug ${isActive ? 'text-primary-foreground' : 'text-foreground'}`}>
                        {isPunjabi ? ch.titlePa : ch.titleEn}
                      </div>
                      <div className={`text-[11px] font-mono ${isActive ? 'text-primary-foreground/80' : 'text-muted-foreground'}`}>
                        {ch.route}
                      </div>
                    </div>
                    <Badge
                      variant={isActive ? 'secondary' : 'outline'}
                      className={`text-[9px] uppercase shrink-0 ${isActive ? 'bg-white/20 text-white border-none' : ''}`}
                    >
                      {ch.category}
                    </Badge>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Detail Panel: Active Chapter */}
        <div className="lg:col-span-8">
          <Card className="shadow-md border overflow-hidden">
            <CardHeader className="bg-slate-50/70 dark:bg-slate-900/40 border-b">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <Badge variant="secondary" className="mb-2 font-mono text-xs">
                    {activeChapter.route}
                  </Badge>
                  <CardTitle className="text-xl md:text-2xl font-black">
                    {isPunjabi ? activeChapter.titlePa : activeChapter.titleEn}
                  </CardTitle>
                  <CardDescription className="text-sm mt-1">
                    {isPunjabi ? activeChapter.summaryPa : activeChapter.summaryEn}
                  </CardDescription>
                </div>
                <Button asChild size="sm" className="bg-primary hover:bg-primary/90 text-primary-foreground shrink-0 font-bold">
                  <Link href={activeChapter.route}>
                    {isPunjabi ? 'ਮਾਡਿਊਲ ਖੋਲ੍ਹੋ' : 'Open Module in App'}
                    <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                  </Link>
                </Button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pt-3 border-t mt-3">
                <span className="text-[11px] font-bold text-muted-foreground mr-1">
                  {isPunjabi ? 'ਪ੍ਰਵਾਨਿਤ ਯੂਜ਼ਰ ਰੋਲ:' : 'Authorized Clearance:'}
                </span>
                {activeChapter.authorizedRoles.map((role) => (
                  <Badge key={role} variant="outline" className="text-[10px] bg-background">
                    <ShieldCheck className="h-3 w-3 mr-1 text-emerald-600" />
                    {role}
                  </Badge>
                ))}
              </div>
            </CardHeader>

            <CardContent className="space-y-6 pt-6">
              {activeChapter.screenshots.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                      <Maximize2 className="h-3.5 w-3.5 text-amber-500" />
                      {isPunjabi ? 'ਸਿਸਟਮ ਸਕ੍ਰੀਨਸ਼ੌਟ (ਜ਼ੂਮ ਕਰਨ ਲਈ ਕਲਿੱਕ ਕਰੋ)' : 'System Screenshots (Click to Enlarge)'}
                    </h3>
                    <span className="text-[11px] text-muted-foreground">
                      {activeChapter.screenshots.length} {activeChapter.screenshots.length === 1 ? 'Capture' : 'Captures'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {activeChapter.screenshots.map((s, idx) => (
                      <div
                        key={idx}
                        onClick={() => setZoomedImage({ src: `/manual/screenshots/${s.filename}`, caption: s.caption })}
                        className="group relative cursor-pointer overflow-hidden rounded-xl border bg-muted/30 shadow-sm transition-all hover:shadow-md hover:border-amber-400"
                      >
                        <div className="relative aspect-video w-full overflow-hidden bg-slate-950">
                          <img
                            src={`/manual/screenshots/${s.filename}`}
                            alt={s.caption}
                            className="h-full w-full object-cover object-top transition-transform duration-300 group-hover:scale-105"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end p-2.5">
                            <span className="text-xs text-white font-medium flex items-center gap-1">
                              <Maximize2 className="h-3 w-3" /> Click to view full resolution
                            </span>
                          </div>
                        </div>
                        <div className="p-2.5 bg-card border-t text-[11px] font-medium text-foreground line-clamp-1">
                          {s.caption}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  {isPunjabi ? 'ਮੁੱਖ ਵਿਸ਼ੇਸ਼ਤਾਵਾਂ' : 'Core Capabilities'}
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {activeChapter.keyFeatures.map((feat, idx) => (
                    <div key={idx} className="flex items-start gap-2.5 p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border text-xs">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span className="leading-relaxed">{feat}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    {isPunjabi ? 'ਕਦਮ-ਦਰ-ਕਦਮ ਕਾਰਜ ਪ੍ਰਣਾਲੀ (SOP — ਕਲਿੱਕ ਕਰਕੇ ਪੂਰਾ ਕਰੋ)' : 'Interactive Step-by-Step SOP (Click to Check Off)'}
                  </h3>
                  <Badge variant={chapterPct === 100 ? 'default' : 'outline'} className="text-[10px] tabular-nums">
                    {chapterDoneCount}/{activeChapter.operationalSteps.length} done ({chapterPct}%)
                  </Badge>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full bg-emerald-500 transition-all duration-300"
                    style={{ width: `${chapterPct}%` }}
                  />
                </div>
                <div className="space-y-2.5">
                  {activeChapter.operationalSteps.map((st) => {
                    const isDone = Boolean(completedSteps[`${activeChapter.id}:${st.step}`]);
                    return (
                      <button
                        type="button"
                        key={st.step}
                        onClick={() => toggleStepDone(activeChapter.id, st.step)}
                        className={`w-full text-left flex items-start gap-3 p-3.5 rounded-xl border shadow-xs transition-all ${
                          isDone
                            ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-300 dark:border-emerald-800'
                            : 'bg-card hover:bg-muted/40 border-border'
                        }`}
                      >
                        <div
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-bold text-xs transition-colors ${
                            isDone ? 'bg-emerald-600 text-white' : 'bg-amber-500 text-slate-950'
                          }`}
                        >
                          {isDone ? <CheckCircle2 className="h-4 w-4" /> : st.step}
                        </div>
                        <div className="space-y-1">
                          <div className={`text-sm font-bold ${isDone ? 'line-through text-emerald-900 dark:text-emerald-200' : 'text-foreground'}`}>
                            {st.title}
                          </div>
                          <p className="text-xs text-muted-foreground leading-relaxed">{st.desc}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {activeChapter.fieldReference && (
                <div className="space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    {isPunjabi ? 'ਫੀਲਡ ਵੇਰਵਾ ਤੇ ਮੰਤਵ' : 'Field Reference & Controls'}
                  </h3>
                  <div className="overflow-x-auto rounded-xl border">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-muted text-muted-foreground uppercase text-[10px] font-bold">
                        <tr>
                          <th className="p-2.5">Field / Control</th>
                          <th className="p-2.5">Type</th>
                          <th className="p-2.5">Purpose & Audit Impact</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {activeChapter.fieldReference.map((f, idx) => (
                          <tr key={idx} className="hover:bg-muted/40">
                            <td className="p-2.5 font-bold text-foreground">{f.field}</td>
                            <td className="p-2.5 text-muted-foreground font-mono text-[11px]">{f.type}</td>
                            <td className="p-2.5 text-foreground leading-relaxed">{f.purpose}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {activeChapter.troubleshooting && (
                <div className="space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 text-rose-600 dark:text-rose-400">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    {isPunjabi ? 'ਆਮ ਨੁਕਸ ਅਤੇ ਹੱਲ' : 'Common Exceptions & Remedies'}
                  </h3>
                  <div className="space-y-2">
                    {activeChapter.troubleshooting.map((t, idx) => (
                      <div key={idx} className="p-3 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-rose-50/50 dark:bg-rose-950/20 text-xs space-y-1">
                        <div className="font-bold text-rose-900 dark:text-rose-200 flex items-center gap-1.5">
                          <AlertTriangle className="h-3.5 w-3.5 text-rose-600" />
                          {t.error}
                        </div>
                        <div className="text-muted-foreground">
                          <span className="font-semibold text-foreground">Cause:</span> {t.cause}
                        </div>
                        <div className="text-emerald-700 dark:text-emerald-400 font-medium">
                          <span className="font-semibold text-foreground">Remedy:</span> {t.remedy}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>

            <CardFooter className="bg-slate-50/50 dark:bg-slate-900/30 border-t flex flex-col sm:flex-row items-center justify-between gap-3 py-4">
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={activeIndex <= 0}
                  onClick={() => activeIndex > 0 && setActiveChapterId(filteredChapters[activeIndex - 1].id)}
                >
                  <ArrowLeft className="mr-1 h-3.5 w-3.5" /> Prev
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={activeIndex < 0 || activeIndex >= filteredChapters.length - 1}
                  onClick={() =>
                    activeIndex >= 0 &&
                    activeIndex < filteredChapters.length - 1 &&
                    setActiveChapterId(filteredChapters[activeIndex + 1].id)
                  }
                >
                  Next <ArrowRight className="ml-1 h-3.5 w-3.5" />
                </Button>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" asChild>
                  <a href="/api/user-manual" download="EduLedger_2_0_Enterprise_Operations_Manual.pdf">
                    <FileDown className="mr-1.5 h-3.5 w-3.5" />
                    {isPunjabi ? 'PDF' : 'Download PDF'}
                  </a>
                </Button>
                <Button size="sm" asChild className="bg-primary text-primary-foreground font-bold">
                  <Link href={activeChapter.route}>
                    {isPunjabi ? 'ਮਾਡਿਊਲ ਖੋਲ੍ਹੋ' : 'Launch Module'}
                    <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
                  </Link>
                </Button>
              </div>
            </CardFooter>
          </Card>
        </div>
      </div>

      {/* Lightbox Zoom Modal */}
      {zoomedImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-xs animate-in fade-in"
          onClick={() => setZoomedImage(null)}
        >
          <div
            className="relative max-w-6xl w-full bg-slate-900 rounded-2xl overflow-hidden border border-slate-700 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-3.5 bg-slate-950 text-white border-b border-slate-800">
              <span className="text-xs md:text-sm font-bold flex items-center gap-2">
                <Maximize2 className="h-4 w-4 text-amber-500" />
                {zoomedImage.caption}
              </span>
              <button
                onClick={() => setZoomedImage(null)}
                className="rounded-full p-1 text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="max-h-[80vh] overflow-auto p-2 bg-slate-950 flex items-center justify-center">
              <img
                src={zoomedImage.src}
                alt={zoomedImage.caption}
                className="max-h-[75vh] w-auto object-contain rounded-lg shadow-lg"
              />
            </div>
            <div className="p-2.5 bg-slate-950/80 text-center text-xs text-slate-400 border-t border-slate-800">
              Verified EduLedger 2.0 Enterprise Operations Manual
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
