/**
 * SGPC Ledger — Intelligent ERP Function Registry & Model Routing
 *
 * Maps authorized ERP read-only and preview-only functions to appropriate
 * AI engines while keeping all financial calculations deterministic.
 */

import type { AiProviderId } from './provider-router';

export type AiTaskSensitivity = 'sensitive_local' | 'reasoning' | 'multimodal' | 'routine';

export interface ErpAiFunctionDef {
  id: string;
  name: string;
  module: string;
  purpose: string;
  readOnly: boolean;
  requiresApprovalForWrite: boolean;
  sensitivity: AiTaskSensitivity;
  preferredEngine: 'local_ollama' | 'nvidia_nim' | 'deepseek' | 'deterministic';
  allowedPortals: string[];
  targetRoute: string;
}

const ACCOUNTING_PORTALS = ['branch', 'principal', 'auditor', 'secretary_education', 'assistant_director', 'head_office'];
const OPERATIONAL_PORTALS = [...ACCOUNTING_PORTALS, 'staff'];

export const AI_FUNCTION_REGISTRY: ErpAiFunctionDef[] = [
  {
    id: 'getFeeOutstanding',
    name: 'getFeeOutstanding()',
    module: 'Fee Hub',
    purpose: 'Retrieve outstanding fees and class-wise arrears from the deterministic fee engine.',
    readOnly: true,
    requiresApprovalForWrite: false,
    sensitivity: 'routine',
    preferredEngine: 'nvidia_nim',
    allowedPortals: ACCOUNTING_PORTALS,
    targetRoute: '/dashboard/fee-management',
  },
  {
    id: 'analysePayroll',
    name: 'analysePayroll()',
    module: 'Salary Desk',
    purpose: 'Identify payroll discrepancies, zero-day anomalies, and draft lock status.',
    readOnly: true,
    requiresApprovalForWrite: true,
    sensitivity: 'sensitive_local',
    preferredEngine: 'local_ollama',
    allowedPortals: ACCOUNTING_PORTALS,
    targetRoute: '/dashboard/salary',
  },
  {
    id: 'reconcileAttendance',
    name: 'reconcileAttendance()',
    module: 'Attendance',
    purpose: 'Suggest attendance and leave reconciliation without mutating locked records.',
    readOnly: true,
    requiresApprovalForWrite: true,
    sensitivity: 'sensitive_local',
    preferredEngine: 'local_ollama',
    allowedPortals: OPERATIONAL_PORTALS,
    targetRoute: '/dashboard/attendance',
  },
  {
    id: 'generateReport',
    name: 'generateReport()',
    module: 'Report Centre',
    purpose: 'Resolve authorized Report Centre snapshots from natural-language queries.',
    readOnly: true,
    requiresApprovalForWrite: false,
    sensitivity: 'routine',
    preferredEngine: 'nvidia_nim',
    allowedPortals: OPERATIONAL_PORTALS,
    targetRoute: '/dashboard/reports',
  },
  {
    id: 'compareQuotations',
    name: 'compareQuotations()',
    module: 'Purchase Centre',
    purpose: 'Compare vendor quotations and highlight rate anomalies for approval.',
    readOnly: true,
    requiresApprovalForWrite: true,
    sensitivity: 'reasoning',
    preferredEngine: 'deepseek',
    allowedPortals: ACCOUNTING_PORTALS,
    targetRoute: '/dashboard/bill-management',
  },
  {
    id: 'analyseBudgetVariance',
    name: 'analyseBudgetVariance()',
    module: 'Budget Management',
    purpose: 'Identify excessive expenditure and budget head variance.',
    readOnly: true,
    requiresApprovalForWrite: false,
    sensitivity: 'reasoning',
    preferredEngine: 'nvidia_nim',
    allowedPortals: ACCOUNTING_PORTALS,
    targetRoute: '/dashboard/budgets',
  },
  {
    id: 'suggestLedgerMapping',
    name: 'suggestLedgerMapping()',
    module: 'Tally Integration',
    purpose: 'Recommend Tally-to-ERP approved budget head mappings for accountant review.',
    readOnly: true,
    requiresApprovalForWrite: true,
    sensitivity: 'reasoning',
    preferredEngine: 'nvidia_nim',
    allowedPortals: ACCOUNTING_PORTALS,
    targetRoute: '/dashboard/accounting-integration',
  },
  {
    id: 'generateQuestionPaper',
    name: 'generateQuestionPaper()',
    module: 'Examination Centre',
    purpose: 'Prepare examination paper drafts and proofreading suggestions.',
    readOnly: true,
    requiresApprovalForWrite: true,
    sensitivity: 'sensitive_local',
    preferredEngine: 'local_ollama',
    allowedPortals: [...OPERATIONAL_PORTALS],
    targetRoute: '/dashboard/examinations',
  },
  {
    id: 'suggestSubstitution',
    name: 'suggestSubstitution()',
    module: 'Timetable Studio',
    purpose: 'Recommend available substitute teachers using verified absence data.',
    readOnly: true,
    requiresApprovalForWrite: true,
    sensitivity: 'routine',
    preferredEngine: 'deterministic',
    allowedPortals: OPERATIONAL_PORTALS,
    targetRoute: '/dashboard/timetable',
  },
  {
    id: 'prepareAuditSummary',
    name: 'prepareAuditSummary()',
    module: 'Auditor Portal',
    purpose: 'Prepare financial audit observations from verified ledger & BRS snapshots.',
    readOnly: true,
    requiresApprovalForWrite: false,
    sensitivity: 'reasoning',
    preferredEngine: 'deepseek',
    allowedPortals: ['auditor', 'principal', 'secretary_education', 'head_office'],
    targetRoute: '/dashboard/auditor',
  },
];

/** The registry is metadata, never authorization to execute or open a target route. */
export function functionsForPortal(portal: string | null | undefined): ErpAiFunctionDef[] {
  if (!portal || portal === 'student') return [];
  return AI_FUNCTION_REGISTRY.filter(fn => portal === 'developer' || fn.allowedPortals.includes(portal));
}

export function routeTaskToEngine(
  task: ErpAiFunctionDef,
  opts: { internetAvailable: boolean; configuredProviders: AiProviderId[] }
): AiProviderId {
  const has = (p: AiProviderId) => opts.configuredProviders.includes(p);
  if (task.preferredEngine === 'deterministic') return 'deterministic';
  if (!opts.internetAvailable || task.sensitivity === 'sensitive_local') {
    if (has('ollama')) return 'ollama';
    return 'deterministic';
  }
  if (has('vercel_gateway')) return 'vercel_gateway';
  if (task.preferredEngine === 'nvidia_nim' && has('nvidia_nim')) return 'nvidia_nim';
  if (task.preferredEngine === 'deepseek' && has('deepseek')) return 'deepseek';
  if (has('nvidia_nim')) return 'nvidia_nim';
  if (has('openai')) return 'openai';
  if (has('ollama')) return 'ollama';
  return 'deterministic';
}
