import { 
  Building2, 
  ShieldCheck, 
  Users, 
  ShieldAlert, 
  Layers, 
  UserCheck, 
  CalendarCheck, 
  Clock, 
  Package, 
  GraduationCap, 
  HeartPulse, 
  FolderLock,
  Truck,
  FileSpreadsheet,
  Building,
  Wallet,
  Landmark,
  FileText,
  Boxes,
  SlidersHorizontal,
  ClipboardList,
  ArrowLeftRight,
  Fingerprint,
  Globe
} from 'lucide-react';

export type RolePortalType = 'branch' | 'admin' | 'staff' | 'super-admin' | 'student' | 'executive' | 'assistant-director' | 'head-office' | 'principal';

export const ROLE_PORTAL_DETAILS: Record<
  RolePortalType,
  {
    title: string;
    portalName: string;
    badge: string;
    badgeColor: string;
    description: string;
    icon: typeof Building2 | typeof ShieldCheck | typeof Users | typeof ShieldAlert | typeof GraduationCap | typeof Landmark;
    placeholder: string;
    scope: string;
    bgAccent: string;
  }
> = {
  executive: {
    title: 'Secretary Education Login',
    portalName: 'Secretary Education Portal',
    badge: 'Secretary Education Clearance',
    badgeColor: 'bg-emerald-500 text-slate-950 font-black',
    description: 'Secretary Education portal for consolidated oversight, institutional reports and final approvals.',
    icon: Landmark,
    placeholder: 'secretary@sgpc.org',
    scope: 'Consolidated Oversight & Sanctions',
    bgAccent: 'from-emerald-500/15 via-teal-500/10 to-transparent',
  },
  branch: {
    title: 'Institution Portal Login',
    portalName: 'Institution Portal',
    badge: 'Institutional Access',
    badgeColor: 'bg-amber-500 text-slate-950 font-black',
    description: 'Secure login for institution and branch administrators, cashiers, and local accounts. Manage cash ledgers, bill verifications, and thermal receipts.',
    icon: Building2,
    placeholder: 'branch.manager@sgpc.org',
    scope: 'Institutional Operations & Ledgers',
    bgAccent: 'from-amber-500/10 via-amber-500/5 to-transparent',
  },
  admin: {
    title: 'Auditor Login',
    portalName: 'Auditor Portal',
    badge: 'Auditor Clearance',
    badgeColor: 'bg-indigo-600 text-white font-black',
    description: 'Central audit and administration portal with the existing Auditor permissions across SGPC institutions.',
    icon: ShieldCheck,
    placeholder: 'admin@sgpcledger.org',
    scope: 'Audit & Central Administration',
    bgAccent: 'from-indigo-600/10 via-indigo-600/5 to-transparent',
  },
  staff: {
    title: 'Staff Portal Login',
    portalName: 'Staff Portal',
    badge: 'Staff Access',
    badgeColor: 'bg-emerald-500 text-white font-black',
    description: 'Fast counter donation receipts, voucher drafts, inventory logs, and daily sewa record keeping for counter clerks and staff.',
    icon: Users,
    placeholder: 'staff@sgpc.org',
    scope: 'Counter & Operational Entry',
    bgAccent: 'from-emerald-500/10 via-emerald-500/5 to-transparent',
  },
  'super-admin': {
    title: 'Developer Login',
    portalName: 'Developer Portal',
    badge: 'Developer Access',
    badgeColor: 'bg-rose-600 text-white font-black',
    description: 'Developer portal for system architecture, root governance, branch provisioning, global security policy and platform configuration.',
    icon: ShieldAlert,
    placeholder: 'prabhjotsinghmusic@gmail.com',
    scope: 'Developer & Platform Governance',
    bgAccent: 'from-rose-600/20 via-amber-500/10 to-transparent',
  },
  'assistant-director': {
    title: 'Assistant Director Login',
    portalName: 'Assistant Director Portal',
    badge: 'Assistant Director Clearance',
    badgeColor: 'bg-cyan-500 text-slate-950 font-black',
    description: 'Supports institutional administration, reviews branch submissions, monitors academic and financial operations, and routes matters for approval under the current Secretary Education access model. Final permissions will be confirmed separately.',
    icon: Landmark,
    placeholder: 'assistant.director@sgpc.org',
    scope: 'Institutional Oversight & Approvals',
    bgAccent: 'from-cyan-500/15 via-teal-500/10 to-transparent',
  },
  'head-office': {
    title: 'Head Office Login',
    portalName: 'Head Office Portal',
    badge: 'Office Communication',
    badgeColor: 'bg-violet-500 text-white font-black',
    description: 'Prepare office notes, manage institutional communication and submit notes to Secretary Education for approval.',
    icon: Landmark,
    placeholder: 'headoffice@sgpc.org',
    scope: 'Office Notes & Communication',
    bgAccent: 'from-violet-500/15 via-indigo-500/10 to-transparent',
  },
  principal: {
    title: 'Principal Login',
    portalName: 'Principal Portal',
    badge: 'Institutional Review',
    badgeColor: 'bg-violet-500 text-white font-black',
    description: 'Review branch bills, salary, advances, purchase orders and financial reports before Auditor verification.',
    icon: GraduationCap,
    placeholder: 'principal@school.org',
    scope: 'School Review & Approvals',
    bgAccent: 'from-violet-500/15 via-indigo-500/10 to-transparent',
  },
  student: {
    title: 'Student Login',
    portalName: 'Student Portal',
    badge: 'Student Access',
    badgeColor: 'bg-blue-500 text-white font-black',
    description: 'Log in with your registered phone number to pay fees, view your academic timetable, access diaries, and track your dues.',
    icon: GraduationCap,
    placeholder: '9876543210',
    scope: 'Academic & Fee Self-Service',
    bgAccent: 'from-blue-500/10 via-blue-500/5 to-transparent',
  },
};

export const INSTITUTION_CATEGORIES = [
  {
    icon: GraduationCap,
    title: 'K-12 Schools',
    desc: 'Primary & Secondary Education Academies',
    color: 'bg-sky-500/15 text-sky-500 border-sky-500/30',
  },
  {
    icon: Building2,
    title: 'Colleges & Higher Ed',
    desc: 'Universities & Technical Institutes',
    color: 'bg-indigo-500/15 text-indigo-500 border-indigo-500/30',
  },
  {
    icon: Users,
    title: 'Staff & Faculty Management',
    desc: 'Comprehensive HR & Salary Payroll',
    color: 'bg-amber-500/15 text-amber-500 border-amber-500/30',
  },
  {
    icon: FolderLock,
    title: 'Institutional Audits',
    desc: 'Secure Financial Ledgers & BRS',
    color: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30',
  },
];

export const EXTENDED_FEATURES = [
  {
    icon: Layers,
    title: 'Double-Entry Ledgers & Cash Book',
    desc: 'Audit-ready financial day books, real-time trial balance, voucher postings, opening balances, and automated bank reconciliation (BRS).',
    isAdvanced: false,
  },
  {
    icon: GraduationCap,
    title: 'Student Fee Management',
    desc: 'Tuition fee structures, installment tracking, concessions/discounts, fine management, and official thermal/digital student fee receipts.',
    isAdvanced: false,
  },
  {
    icon: UserCheck,
    title: 'Staff Faculty Dossier & HR Registry',
    desc: 'Centralized personnel dossiers with verified photographs, qualifications, subject assignments, biometric machine IDs, and service histories.',
    isAdvanced: false,
  },
  {
    icon: Package,
    title: 'Procurement Requisitions & Store GRN',
    desc: 'Storekeeper requisition workflows, purchase orders, budget allocations, goods receipt notes (GRN), and vendor invoice verification.',
    isAdvanced: false,
  },
  {
    icon: CalendarCheck,
    title: 'Automated Salary & 89-Day Break Cycles',
    desc: 'Comprehensive payroll calculations with EPF (12% / admin charges), ESI (3.25% Employer, 4% Employee), leave accounting, and 89-day contractual break alerts.',
    isAdvanced: true,
  },
  {
    icon: Clock,
    title: 'Biometric Attendance & Leave Hub',
    desc: 'Biometric machine attendance sync, customizable shifts, and multi-tier leave request & approval workflows with automated email alerts.',
    isAdvanced: true,
  },
  {
    icon: ShieldCheck,
    title: '2FA OTP & 15-Min Lockout Defense',
    desc: 'Institutional Gmail OTP verification, 15-minute inactivity session defense, and automated 15-minute brute-force lockout after 5 failed attempts.',
    isAdvanced: true,
  },
  {
    icon: ShieldAlert,
    title: 'Multi-Branch & Developer Governance',
    desc: 'Granular role isolation across branches (Developer, Auditor, Branch, Staff), branch switching, activity audit logs, and global SMTP controls.',
    isAdvanced: true,
  },
  {
    icon: Truck,
    title: 'School Fleet & Student Transport',
    desc: 'Bus route stops, monthly fares, vehicle RC & pollution trackers, driver license compliance, and one-side/both-side student allocations.',
    isAdvanced: true,
  },
  {
    icon: FileSpreadsheet,
    title: 'Bulk Fee Operations & Excel Ingress',
    desc: 'Bulk apply fee structures across classes, assign custom/percentage discount concessions, and import offline historical collection reports via Excel.',
    isAdvanced: true,
  },
  {
    icon: GraduationCap,
    title: 'Student Academic Portal',
    desc: 'Dedicated student self-service portal for fee payment, academic timetable, digital diary, online surveys, and AI-generated quizzes.',
    isAdvanced: true,
  },
  {
    icon: Wallet,
    title: 'Fiscal Budgets & Capital Outlay',
    desc: 'Annual head-wise budget builders, approved grant limits, automated spending caps, and variance forecasting with visual burn charts.',
    isAdvanced: true,
  },
  {
    icon: Landmark,
    title: 'Bank Reconciliation (BRS) & Cheques',
    desc: 'Multi-bank statement uploads, automated cheque clearing registry, reconciliation matching, and variance audit reports.',
    isAdvanced: false,
  },
  {
    icon: FileText,
    title: 'Certified Gurmukhi Communications',
    desc: 'Bilingual certified dispatch/receipt letters with cryptographic QR verification, document seals, and Unicode Gurmukhi text support.',
    isAdvanced: false,
  },
  {
    icon: Boxes,
    title: 'Fixed Asset Capitalization & Scrap',
    desc: 'Campus land, buildings, lab equipment, furniture assets, QR tags, maintenance logs, and asset scrap/disposal tracking.',
    isAdvanced: true,
  },
  {
    icon: SlidersHorizontal,
    title: 'Multi-Tier Sequential Workflows',
    desc: 'Custom multi-stage approval hierarchies (Draft → HR Review → Branch Head → Central Sanction) with sequential signature trail.',
    isAdvanced: true,
  },
  {
    icon: ClipboardList,
    title: 'Institutional Surveys & Form Builder',
    desc: 'Dynamic question builders, staff feedback collection, multi-branch audit questionnaires, and instant CSV/Excel survey analytics.',
    isAdvanced: false,
  },
  {
    icon: ArrowLeftRight,
    title: 'Tally ERP XML Integration',
    desc: 'One-click export to Tally Prime XML, standardized institutional chart of accounts, and automated day-book synchronization.',
    isAdvanced: false,
  },
  {
    icon: Fingerprint,
    title: 'Dual-Policy Action Safeguards',
    desc: 'High-stakes operations (salary authorization, financial deletions, password resets) protected with TOTP and Gmail OTP dual verification.',
    isAdvanced: true,
  },
  {
    icon: Globe,
    title: 'Universal Bilingual UI (English & Punjabi)',
    desc: 'Native Gurmukhi typeface typography, instant language switching, Gurmukhi receipt printing, and cultural reverence.',
    isAdvanced: false,
  },
];
