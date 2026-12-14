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

export interface CapabilityDefinition {
  id: string;
  label: string;
  phase: CapabilityPhase;
  /** Existing module this capability extends. */
  module: string;
  /** Existing route it extends, or null when a new screen is required. */
  route: string | null;
  summary: string;
  /** Capability ids that must be enabled first. */
  dependsOn: string[];
  /** Permission id checked on the server before any action runs. */
  permission: string | null;
}

export const CAPABILITIES: CapabilityDefinition[] = [
  {
    id: 'wf',
    label: 'Visual Workflow Builder',
    phase: 2,
    module: 'Workflows',
    route: '/dashboard/workflows',
    summary: 'Event, condition and approved-action nodes on top of the existing approval chain.',
    dependsOn: [],
    permission: 'workflows.configure',
  },
  {
    id: 'nc',
    label: 'No-Code App Builder',
    phase: 2,
    module: 'App Studio',
    route: null,
    summary: 'Published forms and registers that reference existing master records.',
    dependsOn: ['wf'],
    permission: 'app_studio.configure',
  },
  {
    id: 'sim',
    label: 'Institutional Simulation Lab',
    phase: 3,
    module: 'Budgets',
    route: '/dashboard/budgets',
    summary: 'Deterministic salary, fee and enrolment scenarios. Never posts a voucher.',
    dependsOn: [],
    permission: 'budgets.simulate',
  },
  {
    id: 'ocr',
    label: 'AI Document Scanner',
    phase: 3,
    module: 'Bill Management',
    route: '/dashboard/bill-management',
    summary: 'Confidence-gated extraction with duplicate hash check and review before save.',
    dependsOn: [],
    permission: 'bills.ocr',
  },
  {
    id: 'voice',
    label: 'Multilingual Voice Commands',
    phase: 3,
    module: 'Command Palette',
    route: null,
    summary: 'Punjabi, Hindi and English capture mapped to allowlisted tools with confirmation.',
    dependsOn: ['wf'],
    permission: 'voice.use',
  },
  {
    id: 'market',
    label: 'Central Procurement Marketplace',
    phase: 4,
    module: 'Purchase Centre',
    route: '/dashboard/market',
    summary: 'Opt-in demand, RFQ and quotation comparison into the ordinary purchase approval.',
    dependsOn: ['nc'],
    permission: 'procurement.marketplace',
  },
  {
    id: 'maint',
    label: 'Digital Maintenance Desk',
    phase: 4,
    module: 'Infrastructure',
    route: '/dashboard/infrastructure',
    summary: 'Ticket, assignment, work order and closure evidence for repairs.',
    dependsOn: [],
    permission: 'infrastructure.maintenance',
  },
  {
    id: 'asset',
    label: 'QR Asset Management',
    phase: 4,
    module: 'Inventory',
    route: '/dashboard/inventory',
    summary: 'Opaque QR token, custody events and physical verification for fixed assets.',
    dependsOn: [],
    permission: 'inventory.assets',
  },
  {
    id: 'comp',
    label: 'Regulatory Compliance Centre',
    phase: 5,
    module: 'Governance',
    route: '/dashboard/institutional-operations',
    summary: 'Overdue, due-soon, evidence-gap and branch comparison over the existing compliance register.',
    dependsOn: [],
    permission: 'governance.compliance',
  },
  {
    id: 'contract',
    label: 'Digital Contract Management',
    phase: 5,
    module: 'Governance',
    route: '/dashboard/contracts',
    summary: 'Content version hash, milestones and renewal reminders over vendor and service contracts.',
    dependsOn: ['comp'],
    permission: 'governance.contracts',
  },
  {
    id: 'project',
    label: 'Infrastructure Project Management',
    phase: 5,
    module: 'Infrastructure',
    route: '/dashboard/infrastructure',
    summary: 'Baseline, milestones, approved variations and certified actuals against the Tally actual.',
    dependsOn: ['contract'],
    permission: 'infrastructure.projects',
  },
  {
    id: 'bench',
    label: 'Institutional Benchmarking',
    phase: 6,
    module: 'Analytics',
    route: '/dashboard/reports/benchmark',
    summary: 'Normalised KPI cohorts with suppression of small groups.',
    dependsOn: [],
    permission: 'analytics.benchmark',
  },
  {
    id: 'know',
    label: 'Digital Knowledge Centre',
    phase: 6,
    module: 'Knowledge',
    route: '/dashboard/knowledge',
    summary: 'Versioned policy library with audience control and cited answers.',
    dependsOn: [],
    permission: 'knowledge.publish',
  },
  {
    id: 'comm',
    label: 'Internal Communication Hub',
    phase: 6,
    module: 'Communication',
    route: '/dashboard/communication',
    summary: 'Circulars with audience snapshots, delivery receipts and acknowledgements.',
    dependsOn: [],
    permission: 'communication.send',
  },
  {
    id: 'alum',
    label: 'Alumni & Career Network',
    phase: 6,
    module: 'Academics',
    route: '/dashboard/academics',
    summary: 'Consent-based alumni profiles linked to historical student records.',
    dependsOn: [],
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
