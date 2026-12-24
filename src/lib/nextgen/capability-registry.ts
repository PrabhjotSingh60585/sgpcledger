/**
 * SGPC Ledger — NextGen capability registry
 *
 * One place that names every proposed NextGen capability, its phase and the
 * permission it needs. In Stable 1.0, production-ready capabilities default to
 * ON (`true`), while explicit `false` entries act as emergency kill switches.
 *
 * This module is framework-free so node:test can exercise it directly.
 */

export type CapabilityPhase = 2 | 3 | 4 | 5 | 6;
export type CapabilityOfflineClass = 'local' | 'cached-read' | 'draft-sync' | 'online-only';
export type CapabilityLifecycle = 'verified' | 'beta' | 'restricted';

export interface CapabilityDefinition {
  id: string;
  label: string;
  phase: CapabilityPhase;
  /** Existing module this capability extends. */
  module: string;
  /** Canonical ERP owner module. */
  ownerModule: string;
  /** Existing route it extends, or null when a new screen is required. */
  route: string | null;
  contextualEntryPoints: string[];
  summary: string;
  /** Capability ids that must be enabled first at module level. */
  dependsOn: string[];
  /** Action-level dependencies so optional builders do not block read/navigation actions. */
  actionDependencies: Record<string, string[]>;
  offlineClass: CapabilityOfflineClass;
  lifecycle: CapabilityLifecycle;
  /** Permission id checked on the server before any action runs. */
  permission: string | null;
}

export const CAPABILITIES: CapabilityDefinition[] = [
  {
    id: 'wf',
    label: 'Visual Workflow Builder',
    phase: 2,
    module: 'Workflows',
    ownerModule: 'Workflows & Approval Chain',
    route: '/dashboard/workflows',
    contextualEntryPoints: ['/dashboard/workflows', '/dashboard/bill-management', '/dashboard/budgets'],
    summary: 'Event, condition and approved-action nodes on top of the existing approval chain.',
    dependsOn: [],
    actionDependencies: { read: [], simulate: [], publish: [] },
    offlineClass: 'cached-read',
    lifecycle: 'verified',
    permission: 'workflows.configure',
  },
  {
    id: 'nc',
    label: 'No-Code App Builder',
    phase: 2,
    module: 'App Studio',
    ownerModule: 'App Studio / Institutional Forms',
    route: null,
    contextualEntryPoints: ['/dashboard/workflows', '/dashboard/market'],
    summary: 'Published forms and registers that reference existing master records.',
    dependsOn: ['wf'],
    actionDependencies: { read: [], 'draft.save': [], submit: ['wf'] },
    offlineClass: 'draft-sync',
    lifecycle: 'beta',
    permission: 'app_studio.configure',
  },
  {
    id: 'sim',
    label: 'Institutional Simulation Lab',
    phase: 3,
    module: 'Budgets',
    ownerModule: 'Budget Management',
    route: '/dashboard/budgets',
    contextualEntryPoints: ['/dashboard/budgets', '/dashboard/salary', '/dashboard/fee-management'],
    summary: 'Deterministic salary, fee and enrolment scenarios. Never posts a voucher.',
    dependsOn: [],
    actionDependencies: { read: [], compute: [], export: [] },
    offlineClass: 'local',
    lifecycle: 'verified',
    permission: 'budgets.simulate',
  },
  {
    id: 'ocr',
    label: 'AI Document Scanner',
    phase: 3,
    module: 'Bill Management',
    ownerModule: 'Bill Management & Evidence',
    route: '/dashboard/bill-management',
    contextualEntryPoints: ['/dashboard/bill-management', '/dashboard/fees/cash-in-hand'],
    summary: 'Confidence-gated extraction with duplicate hash check and review before save.',
    dependsOn: [],
    actionDependencies: { 'manual.stage': [], 'gateway.scan': [] },
    offlineClass: 'online-only',
    lifecycle: 'verified',
    permission: 'bills.ocr',
  },
  {
    id: 'voice',
    label: 'Multilingual Voice Commands',
    phase: 3,
    module: 'Command Palette',
    ownerModule: 'Voice Centre & Floating Assistant',
    route: '/dashboard/voice',
    contextualEntryPoints: ['/dashboard/voice', 'floating-assistant'],
    summary: 'Punjabi, Hindi and English capture mapped to allowlisted tools with confirmation.',
    dependsOn: ['wf'],
    actionDependencies: { read: [], navigate: [], 'read-aloud': [], 'workflow.trigger': ['wf'] },
    offlineClass: 'local',
    lifecycle: 'verified',
    permission: 'voice.use',
  },
  {
    id: 'market',
    label: 'Central Procurement Marketplace',
    phase: 4,
    module: 'Purchase Centre',
    ownerModule: 'Purchase Centre & Parties',
    route: '/dashboard/market',
    contextualEntryPoints: ['/dashboard/market', '/dashboard/bill-management'],
    summary: 'Opt-in demand, RFQ and quotation comparison into the ordinary purchase approval.',
    dependsOn: ['nc'],
    actionDependencies: { read: [], compare: [], 'purchase.request.draft': [] },
    offlineClass: 'cached-read',
    lifecycle: 'verified',
    permission: 'procurement.marketplace',
  },
  {
    id: 'maint',
    label: 'Digital Maintenance Desk',
    phase: 4,
    module: 'Infrastructure',
    ownerModule: 'Infrastructure & Asset Registers',
    route: '/dashboard/infrastructure',
    contextualEntryPoints: ['/dashboard/infrastructure', '/dashboard/inventory'],
    summary: 'Ticket, assignment, work order and closure evidence for repairs.',
    dependsOn: [],
    actionDependencies: { read: [], 'ticket.draft': [], 'expense.draft': [] },
    offlineClass: 'draft-sync',
    lifecycle: 'verified',
    permission: 'infrastructure.maintenance',
  },
  {
    id: 'asset',
    label: 'QR Asset Management',
    phase: 4,
    module: 'Inventory',
    ownerModule: 'Inventory & Fixed Assets',
    route: '/dashboard/inventory',
    contextualEntryPoints: ['/dashboard/inventory', '/dashboard/infrastructure'],
    summary: 'Opaque QR token, custody events and physical verification for fixed assets.',
    dependsOn: [],
    actionDependencies: { read: [], scan: [], 'custody.draft': [] },
    offlineClass: 'draft-sync',
    lifecycle: 'verified',
    permission: 'inventory.assets',
  },
  {
    id: 'comp',
    label: 'Regulatory Compliance Centre',
    phase: 5,
    module: 'Governance',
    ownerModule: 'Institutional Operations & Governance',
    route: '/dashboard/institutional-operations',
    contextualEntryPoints: ['/dashboard/institutional-operations', '/dashboard/communication'],
    summary: 'Overdue, due-soon, evidence-gap and branch comparison over the existing compliance register.',
    dependsOn: [],
    actionDependencies: { read: [], 'evidence.stage': [], 'status.close': [] },
    offlineClass: 'cached-read',
    lifecycle: 'verified',
    permission: 'governance.compliance',
  },
  {
    id: 'contract',
    label: 'Digital Contract Management',
    phase: 5,
    module: 'Governance',
    ownerModule: 'Governance & Parties',
    route: '/dashboard/contracts',
    contextualEntryPoints: ['/dashboard/contracts', '/dashboard/bill-management'],
    summary: 'Content version hash, milestones and renewal reminders over vendor and service contracts.',
    dependsOn: ['comp'],
    actionDependencies: { read: [], milestone: [], 'payment.review.draft': [], 'compliance.link': ['comp'] },
    offlineClass: 'cached-read',
    lifecycle: 'verified',
    permission: 'governance.contracts',
  },
  {
    id: 'project',
    label: 'Infrastructure Project Management',
    phase: 5,
    module: 'Infrastructure',
    ownerModule: 'Infrastructure, Budgets & Tally',
    route: '/dashboard/infrastructure',
    contextualEntryPoints: ['/dashboard/infrastructure', '/dashboard/budgets', '/dashboard/contracts'],
    summary: 'Baseline, milestones, approved variations and certified actuals against the Tally actual.',
    dependsOn: ['contract'],
    actionDependencies: { read: [], 'progress.draft': [], 'contract.link': ['contract'] },
    offlineClass: 'cached-read',
    lifecycle: 'verified',
    permission: 'infrastructure.projects',
  },
  {
    id: 'bench',
    label: 'Institutional Benchmarking',
    phase: 6,
    module: 'Analytics',
    ownerModule: 'Report Centre & Analytics',
    route: '/dashboard/reports/benchmark',
    contextualEntryPoints: ['/dashboard/reports/benchmark', '/dashboard/reports'],
    summary: 'Normalised KPI cohorts with suppression of small groups.',
    dependsOn: [],
    actionDependencies: { read: [], export: [] },
    offlineClass: 'cached-read',
    lifecycle: 'verified',
    permission: 'analytics.benchmark',
  },
  {
    id: 'know',
    label: 'Digital Knowledge Centre',
    phase: 6,
    module: 'Knowledge',
    ownerModule: 'Policy Library & Help',
    route: '/dashboard/knowledge',
    contextualEntryPoints: ['/dashboard/knowledge', '/dashboard/fee-management', '/dashboard/salary'],
    summary: 'Versioned policy library with audience control and cited answers.',
    dependsOn: [],
    actionDependencies: { read: [], search: [], publish: [] },
    offlineClass: 'cached-read',
    lifecycle: 'verified',
    permission: 'knowledge.publish',
  },
  {
    id: 'comm',
    label: 'Internal Communication Hub',
    phase: 6,
    module: 'Communication',
    ownerModule: 'Communication Hub & Dispatch',
    route: '/dashboard/communication',
    contextualEntryPoints: ['/dashboard/communication', '/dashboard/institutional-operations'],
    summary: 'Circulars with audience snapshots, delivery receipts and acknowledgements.',
    dependsOn: [],
    actionDependencies: { read: [], draft: [], dispatch: [] },
    offlineClass: 'online-only',
    lifecycle: 'verified',
    permission: 'communication.send',
  },
  {
    id: 'alum',
    label: 'Alumni & Career Network',
    phase: 6,
    module: 'Academics',
    ownerModule: 'Academics & Historical Student Records',
    route: '/dashboard/academics',
    contextualEntryPoints: ['/dashboard/academics', '/dashboard/student-management'],
    summary: 'Consent-based alumni profiles linked to historical student records.',
    dependsOn: [],
    actionDependencies: { read: [], 'consent.update': [] },
    offlineClass: 'cached-read',
    lifecycle: 'restricted',
    permission: 'academics.alumni',
  },
];

const CAPABILITY_INDEX = new Map(CAPABILITIES.map((capability) => [capability.id, capability]));

export function getCapability(id: string): CapabilityDefinition | null {
  return CAPABILITY_INDEX.get(String(id || '').trim()) || null;
}

export function listCapabilitiesByPhase(phase?: CapabilityPhase): CapabilityDefinition[] {
  return CAPABILITIES.filter((capability) => (phase ? capability.phase === phase : true));
}

/**
 * Stored flags are `{ [capabilityId]: boolean }`. Unknown keys are ignored and
 * missing flags default to `true` in Stable 1.0. Explicit `false` disables a
 * capability (and any capability that depends on it).
 */
export function resolveCapabilityFlags(stored: Record<string, unknown> | null | undefined): Record<string, boolean> {
  const flags: Record<string, boolean> = {};
  CAPABILITIES.forEach((capability) => {
    flags[capability.id] = true;
  });

  const source = stored && typeof stored === 'object' ? stored : {};
  for (const capability of CAPABILITIES) {
    if (typeof source[capability.id] === 'boolean') {
      flags[capability.id] = source[capability.id] as boolean;
    }
  }

  // Dependencies are enforced after the first pass so order does not matter.
  let changed = true;
  while (changed) {
    changed = false;
    for (const capability of CAPABILITIES) {
      if (!flags[capability.id]) continue;
      const missingDependency = capability.dependsOn.find((dependency) => !flags[dependency]);
      if (missingDependency) {
        flags[capability.id] = false;
        changed = true;
      }
    }
  }

  return flags;
}

export function isCapabilityEnabled(id: string, stored: Record<string, unknown> | null | undefined): boolean {
  if (!getCapability(id)) return false;
  return resolveCapabilityFlags(stored)[String(id).trim()] === true;
}

/**
 * Action-level availability check:
 * - Honours explicit kill switch on `id` (`stored[id] === false`).
 * - Decouples read/navigation/local actions from optional builder dependencies
 *   (e.g. disabling `wf` never blocks `voice` local navigation or `nc` read;
 *   disabling `nc` never blocks `market` quotation comparison).
 * - Denies write/privileged actions when `policyVerified === false`.
 */
export function isCapabilityActionAvailable(
  id: string,
  action: string,
  stored: Record<string, unknown> | null | undefined,
  opts: { policyVerified?: boolean; isWriteAction?: boolean } = {}
): boolean {
  const cap = getCapability(id);
  if (!cap) return false;
  if (opts.isWriteAction && opts.policyVerified === false) return false;
  const source = stored && typeof stored === 'object' ? stored : {};
  if (source[cap.id] === false) return false;
  const deps = cap.actionDependencies[action] ?? cap.dependsOn;
  return deps.every((dep) => source[dep] !== false);
}
