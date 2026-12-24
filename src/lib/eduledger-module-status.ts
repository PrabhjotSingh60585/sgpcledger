/**
 * SGPC Ledger 2.0 — Section 2.3 Module Status Classification Register
 *
 * Honest, evidence-based status tracking so planned or partially integrated
 * features are never presented as production-verified.
 */

export type ModuleMaturityStatus =
  | 'production_verified'
  | 'production_unverified'
  | 'beta'
  | 'incomplete'
  | 'deprecated'
  | 'planned';

export interface ModuleStatusEntry {
  id: string;
  name: string;
  route: string;
  priority: 'P0' | 'P1' | 'P2' | 'P3';
  status: ModuleMaturityStatus;
  owner: string;
  evidenceNote: string;
}

export const EDULEDGER_MODULE_STATUS_REGISTER: ModuleStatusEntry[] = [
  {
    id: 'tenant-config',
    name: 'Universal Tenant & Edition Config',
    route: 'src/lib/tenant-config.ts',
    priority: 'P0',
    status: 'production_verified',
    owner: 'Architecture & Platform',
    evidenceNote: 'Pure engine + server-tenant-guard.ts unit-tested; Firestore rule rollout pending emulator tests.',
  },
  {
    id: 'financial-accounting-centre',
    name: 'Financial Accounting Centre (10 tabs)',
    route: '/dashboard/accounts',
    priority: 'P0',
    status: 'production_unverified',
    owner: 'Finance Correctness',
    evidenceNote: 'Merged workspace + posted-journal integrity guard + fallback removals tested; legacy localStorage Day Book/voucher migration pending.',
  },
  {
    id: 'tally-integration',
    name: 'Tally Integration & Reconciliation',
    route: '/dashboard/accounts?section=tally',
    priority: 'P0',
    status: 'incomplete',
    owner: 'Finance Correctness',
    evidenceNote: 'Embedded cleanly inside Financial Accounting Centre; end-to-end live Tally staging reconciliation required.',
  },
  {
    id: 'fee-management',
    name: 'Fee Management & Receipts',
    route: '/dashboard/fee-management',
    priority: 'P0',
    status: 'production_unverified',
    owner: 'Finance Correctness',
    evidenceNote: 'Core calculation engine unit-tested; cross-tenant emulator verification pending.',
  },
  {
    id: 'biometric-cloud',
    name: 'Biometric Cloud Control Centre 2.0',
    route: '/dashboard/attendance',
    priority: 'P1',
    status: 'beta',
    owner: 'Biometric & Device Integration',
    evidenceNote: 'Server-side date queries, auth, real device identity resolver, attendance calculator, and Offline Upload verified; awaiting live T304F+ provider pull/webhook confirmation.',
  },
  {
    id: 'timetable-studio',
    name: 'Timetable Studio 2.0 & Substitution Allocator',
    route: '/dashboard/timetable',
    priority: 'P1',
    status: 'beta',
    owner: 'Academics & Timetable',
    evidenceNote: 'Availability engine and clash-free simultaneous-absence allocator unit-tested; full UI tab integration pending.',
  },
  {
    id: 'ai-assistant',
    name: 'Unified AI & Voice Assistant + AI Connect Centre',
    route: '/dashboard/ai-connect',
    priority: 'P1',
    status: 'production_unverified',
    owner: 'Architecture & Platform',
    evidenceNote: '17-function registry, live ERP Q&A, Voice Control tab, and redacted Gateway error diagnostics verified; live Vercel AI Gateway billing/403 policy requires owner dashboard configuration.',
  },
  {
    id: 'academics-reports',
    name: 'Academics Reports (Admission, Boys/Girls Strength)',
    route: '/dashboard/academics?tab=academic-reports',
    priority: 'P1',
    status: 'production_verified',
    owner: 'Academics & Timetable',
    evidenceNote: 'Pure calculation engine unit-tested; Excel/CSV/Print parity wired.',
  },
  {
    id: 'reporting-studio',
    name: 'Reporting & Document Studio',
    route: '/dashboard/reports',
    priority: 'P1',
    status: 'production_unverified',
    owner: 'Quality & Release',
    evidenceNote: 'Unified 10-module registry deduplicated and linked to Report Templates; PDF/Excel parity suite ongoing.',
  },
  {
    id: 'student-staff-portals',
    name: 'Student & Staff Self-Service Portals',
    route: '/dashboard/student',
    priority: 'P1',
    status: 'production_unverified',
    owner: 'Product & Process',
    evidenceNote: 'Contrast, phone regex, and broken 404 link fixed; live UAT pending.',
  },
  {
    id: 'inventory-procurement',
    name: 'Inventory, Procurement & Asset Lifecycle',
    route: '/dashboard/inventory',
    priority: 'P2',
    status: 'incomplete',
    owner: 'Product & Process',
    evidenceNote: 'Integrity, 3-way match, and FIFO/WAVG valuation engine built and tested; QR/barcode asset flows planned for 2.1.',
  },
  {
    id: 'mobile-apps',
    name: 'Staff, Parent, Student & Driver Mobile Apps',
    route: 'Planned',
    priority: 'P2',
    status: 'planned',
    owner: 'Commercial Operations',
    evidenceNote: 'Scoped for SGPC Ledger 2.1 after stable shared API contracts.',
  },
  {
    id: 'ocr-document-intake',
    name: 'Digital Document Repository & OCR Intake',
    route: 'Planned',
    priority: 'P2',
    status: 'planned',
    owner: 'Architecture & Platform',
    evidenceNote: 'Requires human review before any financial posting; scoped for 2.1.',
  },
  {
    id: 'legacy-biometric-tcp-mysql',
    name: 'Legacy Direct LAN TCP/IP & MySQL Biometric Connectors',
    route: 'Deprecated',
    priority: 'P0',
    status: 'deprecated',
    owner: 'Biometric & Device Integration',
    evidenceNote: 'Retired in favor of single authenticated Cloud API (/api/biometric/sync) + Offline Upload.',
  },
];

export function summarizeModuleStatuses(
  entries: ModuleStatusEntry[] = EDULEDGER_MODULE_STATUS_REGISTER
): Record<ModuleMaturityStatus, number> {
  const counts: Record<ModuleMaturityStatus, number> = {
    production_verified: 0,
    production_unverified: 0,
    beta: 0,
    incomplete: 0,
    deprecated: 0,
    planned: 0,
  };
  for (const e of entries) counts[e.status] += 1;
  return counts;
}
