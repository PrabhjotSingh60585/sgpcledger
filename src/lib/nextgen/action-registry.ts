/**
 * SGPC Ledger — Automation action allowlist
 *
 * Workflow nodes and voice intents may call only the actions listed here.
 * The list is deliberately narrow: it can notify, create a draft or open an
 * approval request, but it can never move money or finalise an approval.
 * Those steps stay in the existing, audited domain workflows.
 *
 * Framework-free for direct node:test use.
 */

export type ActionEffect = 'notify' | 'create-draft' | 'request-approval' | 'read';

export interface AutomationAction {
  id: string;
  label: string;
  /** Existing module that owns the action. */
  module: string;
  /** Permission the caller must hold before the action runs. */
  permission: string;
  effect: ActionEffect;
  /** False when the action must not be reachable from a workflow node. */
  allowedInWorkflow: boolean;
  /** Why the action is blocked, shown in the builder UI. */
  blockedReason?: string;
}

export const AUTOMATION_ACTIONS: AutomationAction[] = [
  {
    id: 'notification.send',
    label: 'Send institutional notification',
    module: 'Communication',
    permission: 'communication.send',
    effect: 'notify',
    allowedInWorkflow: true,
  },
  {
    id: 'leave.substitution.draft',
    label: 'Create substitution draft for an approved leave',
    module: 'Academics',
    permission: 'timetable.substitution',
    effect: 'create-draft',
    allowedInWorkflow: true,
  },
  {
    id: 'attendance.queue-draft',
    label: 'Queue a verified attendance draft for payroll',
    module: 'Salary',
    permission: 'salary.attendance',
    effect: 'request-approval',
    allowedInWorkflow: true,
  },
  {
    id: 'purchase.request.create',
    label: 'Create purchase request',
    module: 'Purchase',
    permission: 'purchase.request',
    effect: 'request-approval',
    allowedInWorkflow: true,
  },
  {
    id: 'maintenance.ticket.create',
    label: 'Create maintenance ticket',
    module: 'Infrastructure',
    permission: 'infrastructure.maintenance',
    effect: 'create-draft',
    allowedInWorkflow: true,
  },
  {
    id: 'approval.request.submit',
    label: 'Open an approval request',
    module: 'Approvals',
    permission: 'approvals.submit',
    effect: 'request-approval',
    allowedInWorkflow: true,
  },
  {
    id: 'leave.approve',
    label: 'Approve a leave request',
    module: 'Leaves',
    permission: 'leaves.approve',
    effect: 'request-approval',
    allowedInWorkflow: false,
    blockedReason: 'Approval is a human decision and cannot be automated by a workflow node.',
  },
  {
    id: 'salary.disburse',
    label: 'Disburse salary',
    module: 'Salary',
    permission: 'salary.disburse',
    effect: 'request-approval',
    allowedInWorkflow: false,
    blockedReason: 'Money movement stays in the existing approval and disbursement chain.',
  },
  {
    id: 'purchase.order.finalize',
    label: 'Finalise a purchase order',
    module: 'Purchase',
    permission: 'purchase.order.finalize',
    effect: 'request-approval',
    allowedInWorkflow: false,
    blockedReason: 'A purchase order needs its normal sanctions; a workflow cannot replace them.',
  },
  {
    id: 'payment.session.verify',
    label: 'Verify a UPI payment session',
    module: 'COUPI',
    permission: 'payments.verify',
    effect: 'request-approval',
    allowedInWorkflow: false,
    blockedReason: 'Payment verification needs the UTR evidence and accountant review.',
  },
];

const ACTION_INDEX = new Map(AUTOMATION_ACTIONS.map((action) => [action.id, action]));

export function getAutomationAction(id: string): AutomationAction | null {
  return ACTION_INDEX.get(String(id || '').trim()) || null;
}

export function isActionAllowedInWorkflow(id: string): boolean {
  const action = getAutomationAction(id);
  return Boolean(action && action.allowedInWorkflow);
}

export function listWorkflowActions(): AutomationAction[] {
  return AUTOMATION_ACTIONS.filter((action) => action.allowedInWorkflow);
}

/** Actions a caller can use, given the permission ids they hold. */
export function listActionsForPermissions(permissions: string[] | null | undefined): AutomationAction[] {
  const held = new Set((permissions || []).map((value) => String(value).trim()));
  return AUTOMATION_ACTIONS.filter(
    (action) => action.allowedInWorkflow && (held.has('*') || held.has(action.permission))
  );
}
