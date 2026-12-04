/** Central approval routing policy shared by server routes and UI projections. */
export type ApprovalRole = 'principal' | 'auditor' | 'secretary_education';

export interface ApprovalPolicy {
  module: string;
  requiredStages: ApprovalRole[];
  secretaryThreshold?: number;
  thresholdApplies?: boolean;
}

const REQUIRED: ApprovalRole[] = ['principal', 'auditor', 'secretary_education'];
const AUDIT_ONLY: ApprovalRole[] = ['principal', 'auditor'];

const POLICIES: Record<string, ApprovalPolicy> = {
  salary: { module: 'salary', requiredStages: REQUIRED },
  'monthly salary': { module: 'monthly salary', requiredStages: REQUIRED },
  'supplementary salary': { module: 'supplementary salary', requiredStages: REQUIRED },
  'salary arrears': { module: 'salary arrears', requiredStages: REQUIRED },
  budget: { module: 'budget', requiredStages: REQUIRED },
  'annual budget': { module: 'annual budget', requiredStages: REQUIRED },
  'revised budget': { module: 'revised budget', requiredStages: REQUIRED },
  'additional budget': { module: 'additional budget', requiredStages: REQUIRED },
  advance: { module: 'advance', requiredStages: AUDIT_ONLY },
  'salary advance': { module: 'salary advance', requiredStages: AUDIT_ONLY },
  'staff advance': { module: 'staff advance', requiredStages: AUDIT_ONLY },
  'institutional advance': { module: 'institutional advance', requiredStages: AUDIT_ONLY },
  procurement: { module: 'procurement', requiredStages: AUDIT_ONLY, secretaryThreshold: 5000, thresholdApplies: true },
  'purchase order': { module: 'purchase order', requiredStages: AUDIT_ONLY, secretaryThreshold: 5000, thresholdApplies: true },
  'purchase orders': { module: 'purchase orders', requiredStages: AUDIT_ONLY, secretaryThreshold: 5000, thresholdApplies: true },
  'purchase bill': { module: 'purchase bill', requiredStages: AUDIT_ONLY, secretaryThreshold: 5000, thresholdApplies: true },
  'purchase bills': { module: 'purchase bills', requiredStages: AUDIT_ONLY, secretaryThreshold: 5000, thresholdApplies: true },
  expenditure: { module: 'expenditure', requiredStages: AUDIT_ONLY, secretaryThreshold: 5000, thresholdApplies: true },
  'expenditure permission': { module: 'expenditure permission', requiredStages: AUDIT_ONLY, secretaryThreshold: 5000, thresholdApplies: true },
  grant: { module: 'grant', requiredStages: AUDIT_ONLY },
};

function key(module: string): string {
  const normalized = String(module || '').trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
  return normalized === 'bill' || normalized === 'bills' ? 'purchase bill' : normalized;
}

/** Unknown workflows fail closed: they require an auditor and secretary policy review. */
export function getApprovalPolicy(module: string, amount = 0): ApprovalPolicy & { requiredStages: ApprovalRole[] } {
  const configured = POLICIES[key(module)];
  if (!configured) {
    return { module: key(module) || 'unknown', requiredStages: [...REQUIRED] };
  }
  const requiredStages = [...configured.requiredStages];
  if (configured.thresholdApplies && amount >= (configured.secretaryThreshold ?? 5000) && !requiredStages.includes('secretary_education')) {
    requiredStages.push('secretary_education');
  }
  return { ...configured, requiredStages };
}

export function approvalRoleForStage(stage: string): ApprovalRole | null {
  const normalized = String(stage || '').toLowerCase();
  if (normalized.includes('principal')) return 'principal';
  if (normalized.includes('auditor') || normalized === 'pending_admin' || normalized === 'admin') return 'auditor';
  if (normalized.includes('secretary')) return 'secretary_education';
  return null;
}

export function normalizeApprovalRole(role: string): string {
  return String(role || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
}
