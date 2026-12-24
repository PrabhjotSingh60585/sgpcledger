/**
 * SGPC Ledger 2.0 — Society, Trust & Branch Hierarchy Management Engine
 * (Master Plan Sections 31.1–31.13 & Section 32 Platform-Foundation Priority)
 *
 * Implements the configurable, tenant-isolated organisation hierarchy model:
 *   platform → society/trust → zone (optional) → institution → branch/campus
 *   → department/unit → cost_centre/project (optional)
 *
 * Security & correctness invariants:
 *  - `society`, `institution`, `branch`, and `department` are distinct node types.
 *  - Hierarchy integrity: cycles, self-parenting, cross-tenant links, and invalid
 *    parent-child depth inversions are rejected.
 *  - Sibling isolation: membership in Branch A never grants access to Branch B,
 *    even when both share the same parent society/trust.
 *  - Central oversight: membership at a parent node cascades only down to its
 *    active effective-dated descendants within the same tenant.
 *  - Temporary delegation expires automatically at `endsAt` and records revocation.
 *  - Separate legal entities retain independent ledgers; consolidated totals apply
 *    explicit elimination entries so inter-entity transfers are never double-counted.
 *  - Maker-checker: requesters cannot self-approve where segregation of duties applies.
 */

export type OrganisationNodeType =
  | 'platform'
  | 'society'
  | 'zone'
  | 'institution'
  | 'branch'
  | 'department'
  | 'cost_centre';

export type NodeStatus = 'active' | 'inactive' | 'archived' | 'closed';

/** Configurable hierarchy display labels per tenant (Section 31.2 / 31.13). */
export type HierarchyLabelMap = Record<OrganisationNodeType, string>;

export const DEFAULT_HIERARCHY_LABELS: HierarchyLabelMap = {
  platform: 'Platform',
  society: 'Society / Trust',
  zone: 'Regional Zone',
  institution: 'Institution',
  branch: 'Branch / Campus',
  department: 'Department / Unit',
  cost_centre: 'Cost Centre / Project',
};

/** Ordered depth rank used to prevent inverted parent-child nesting. */
const NODE_TYPE_RANK: Record<OrganisationNodeType, number> = {
  platform: 0,
  society: 1,
  zone: 2,
  institution: 3,
  branch: 4,
  department: 5,
  cost_centre: 6,
};

/** Ready-to-use hierarchy templates without core code forks (Section 31.13). */
export interface HierarchyTemplate {
  id: string;
  label: string;
  description: string;
  enabledTypes: OrganisationNodeType[];
  labels: HierarchyLabelMap;
}

export const DEFAULT_HIERARCHY_TEMPLATES: HierarchyTemplate[] = [
  {
    id: 'single_school',
    label: 'Single Independent School',
    description: 'One institution with optional departments and cost centres.',
    enabledTypes: ['institution', 'department', 'cost_centre'],
    labels: { ...DEFAULT_HIERARCHY_LABELS, institution: 'School' },
  },
  {
    id: 'trust_schools',
    label: 'Trust / Society with Schools',
    description: 'Parent trust governing multiple schools and campuses.',
    enabledTypes: ['society', 'institution', 'branch', 'department', 'cost_centre'],
    labels: { ...DEFAULT_HIERARCHY_LABELS, society: 'Trust', institution: 'School', branch: 'Campus' },
  },
  {
    id: 'society_zonal',
    label: 'Society with Regional Zones',
    description: 'Large network with regional directorates supervising institutions.',
    enabledTypes: ['society', 'zone', 'institution', 'branch', 'department', 'cost_centre'],
    labels: { ...DEFAULT_HIERARCHY_LABELS, society: 'Society', zone: 'Directorate' },
  },
  {
    id: 'college_group',
    label: 'College Group',
    description: 'Group managing multiple colleges, faculties and departments.',
    enabledTypes: ['society', 'institution', 'department', 'cost_centre'],
    labels: { ...DEFAULT_HIERARCHY_LABELS, society: 'Group', institution: 'College', department: 'Faculty / Dept' },
  },
  {
    id: 'multi_campus',
    label: 'Multi-Campus Management',
    description: 'Single parent organisation operating multiple branch campuses.',
    enabledTypes: ['society', 'institution', 'branch', 'department'],
    labels: { ...DEFAULT_HIERARCHY_LABELS, society: 'Management', branch: 'Campus' },
  },
];

// ---------------------------------------------------------------------------
// 31.9 Core Data Model Entities
// ---------------------------------------------------------------------------

export interface OrganisationNode {
  nodeId: string;
  tenantId: string;
  nodeType: OrganisationNodeType;
  parentNodeId: string | null;
  legalEntityId?: string | null;
  displayName: string;
  code?: string;
  status: NodeStatus;
  effectiveFrom: string; // ISO date string
  effectiveTo?: string | null;
  metadata?: Record<string, string | number | boolean | null>;
}

export interface LegalEntity {
  legalEntityId: string;
  tenantId: string;
  legalName: string;
  registrationNumber?: string;
  jurisdiction?: string;
  accountingIdentity: string; // Unique statutory ledger / books key
  status: NodeStatus;
  documentRefs?: string[];
}

export interface OrganisationMembership {
  membershipId: string;
  tenantId: string;
  userId: string;
  nodeId: string;
  role: string;
  permissions: string[];
  validFrom: string; // ISO date/datetime
  validTo?: string | null;
  assignmentSource: 'direct' | 'central_policy' | 'shared_service';
  status: 'active' | 'revoked';
}

export interface OrganisationRelationship {
  relationshipId: string;
  tenantId: string;
  sourceNodeId: string;
  targetNodeId: string;
  relationshipType: 'parent_child' | 'shared_service' | 'cost_allocation';
  effectiveFrom: string;
  effectiveTo?: string | null;
  approvalRef?: string;
}

export interface Delegation {
  delegationId: string;
  tenantId: string;
  delegatorUserId: string;
  delegateUserId: string;
  scopeNodeId: string;
  permittedActions: string[];
  startsAt: string; // ISO datetime
  endsAt: string; // ISO datetime
  revokedAt?: string | null;
  reason?: string;
}

export interface PolicyAssignment {
  policyId: string;
  tenantId: string;
  policyVersion: string;
  sourceNodeId: string;
  targetDescendantScope: 'all_descendants' | 'institutions_only' | 'selected';
  selectedNodeIds?: string[];
  effectiveFrom: string;
  effectiveTo?: string | null;
  allowLocalOverride: boolean;
}

export interface BudgetAllocation {
  allocationId: string;
  tenantId: string;
  sourceNodeId: string;
  destinationNodeId: string;
  budgetHead: string;
  financialYear: string;
  allocatedAmount: number;
  committedAmount: number;
  actualExpenditure: number;
  status: 'draft' | 'approved' | 'locked' | 'closed';
  approvalRef?: string;
}

export interface ConsolidationRule {
  ruleId: string;
  tenantId: string;
  includedEntityIds: string[];
  accountMapping: Record<string, string>;
  interEntityEliminationAccounts: string[];
  reportingPeriod: string;
}

// ---------------------------------------------------------------------------
// Date Helpers
// ---------------------------------------------------------------------------

function parseMs(value: string | null | undefined): number | null {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

export function isWindowActive(
  startsAt: string | null | undefined,
  endsAt: string | null | undefined,
  atIso: string
): boolean {
  const now = parseMs(atIso);
  if (now === null) return false;
  const start = parseMs(startsAt);
  if (start !== null && now < start) return false;
  const end = parseMs(endsAt);
  if (end !== null && now > end) return false;
  return true;
}

// ---------------------------------------------------------------------------
// 31.1 & 31.11 Hierarchy Integrity
// ---------------------------------------------------------------------------

export interface HierarchyValidationResult {
  valid: boolean;
  reason?: string;
}

/**
 * Validates that linking `childNode.parentNodeId = parentNodeId` preserves
 * tenant boundaries, avoids self/cyclic references, and obeys rank order.
 */
export function validateHierarchyRelationship(
  nodes: OrganisationNode[],
  childNode: Pick<OrganisationNode, 'nodeId' | 'tenantId' | 'nodeType'>,
  parentNodeId: string | null
): HierarchyValidationResult {
  if (!parentNodeId) return { valid: true };

  if (childNode.nodeId === parentNodeId) {
    return { valid: false, reason: 'A node cannot be its own parent.' };
  }

  const byId = new Map(nodes.map((n) => [n.nodeId, n]));
  const parent = byId.get(parentNodeId);
  if (!parent) {
    return { valid: false, reason: `Parent node "${parentNodeId}" does not exist.` };
  }

  if (parent.tenantId !== childNode.tenantId) {
    return {
      valid: false,
      reason: `Cross-tenant hierarchy link rejected (${childNode.tenantId} ≠ ${parent.tenantId}).`,
    };
  }

  if (NODE_TYPE_RANK[parent.nodeType] >= NODE_TYPE_RANK[childNode.nodeType]) {
    return {
      valid: false,
      reason: `Invalid nesting: "${parent.nodeType}" cannot be parent of "${childNode.nodeType}".`,
    };
  }

  // Walk upward to detect cycles.
  const visited = new Set<string>([childNode.nodeId]);
  let cursor: OrganisationNode | undefined = parent;
  while (cursor) {
    if (visited.has(cursor.nodeId)) {
      return { valid: false, reason: 'Cycle detected in organisation hierarchy.' };
    }
    visited.add(cursor.nodeId);
    cursor = cursor.parentNodeId ? byId.get(cursor.parentNodeId) : undefined;
  }

  return { valid: true };
}

/**
 * Returns `rootNodeId` plus all active descendant node IDs within the same tenant
 * at the given timestamp.
 */
export function getDescendantNodeIds(
  nodes: OrganisationNode[],
  tenantId: string,
  rootNodeId: string,
  atIso: string = new Date().toISOString()
): string[] {
  const sameTenant = nodes.filter(
    (n) =>
      n.tenantId === tenantId &&
      n.status === 'active' &&
      isWindowActive(n.effectiveFrom, n.effectiveTo, atIso)
  );
  const childrenByParent = new Map<string, string[]>();
  for (const node of sameTenant) {
    if (!node.parentNodeId) continue;
    const list = childrenByParent.get(node.parentNodeId) || [];
    list.push(node.nodeId);
    childrenByParent.set(node.parentNodeId, list);
  }

  const rootExists = sameTenant.some((n) => n.nodeId === rootNodeId);
  if (!rootExists) return [];

  const result: string[] = [];
  const queue = [rootNodeId];
  const seen = new Set<string>();
  while (queue.length > 0) {
    const current = queue.shift()!;
    if (seen.has(current)) continue;
    seen.add(current);
    result.push(current);
    for (const childId of childrenByParent.get(current) || []) {
      if (!seen.has(childId)) queue.push(childId);
    }
  }
  return result;
}

// ---------------------------------------------------------------------------
// 31.3 & 31.11 Server-Derived Scope, Sibling Isolation & Delegation Expiry
// ---------------------------------------------------------------------------

export interface EffectiveNodeScope {
  tenantId: string;
  userId: string;
  allowedNodeIds: Set<string>;
  actionsByNodeId: Map<string, Set<string>>;
  activeDelegationIds: string[];
  expiredOrRevokedDelegationIds: string[];
}

export function resolveEffectiveScope(params: {
  tenantId: string;
  userId: string;
  nodes: OrganisationNode[];
  memberships: OrganisationMembership[];
  delegations: Delegation[];
  atIso?: string;
}): EffectiveNodeScope {
  const atIso = params.atIso || new Date().toISOString();
  const allowedNodeIds = new Set<string>();
  const actionsByNodeId = new Map<string, Set<string>>();
  const activeDelegationIds: string[] = [];
  const expiredOrRevokedDelegationIds: string[] = [];

  const grantAction = (nodeId: string, actions: string[]) => {
    allowedNodeIds.add(nodeId);
    const existing = actionsByNodeId.get(nodeId) || new Set<string>();
    for (const action of actions) existing.add(action);
    actionsByNodeId.set(nodeId, existing);
  };

  // Direct / central memberships cascade strictly down to descendants.
  for (const m of params.memberships) {
    if (m.tenantId !== params.tenantId || m.userId !== params.userId || m.status !== 'active') {
      continue;
    }
    if (!isWindowActive(m.validFrom, m.validTo, atIso)) continue;
    const subtree = getDescendantNodeIds(params.nodes, params.tenantId, m.nodeId, atIso);
    for (const id of subtree) {
      grantAction(id, m.permissions);
    }
  }

  // Temporary delegations expire automatically at `endsAt` or if revoked.
  for (const d of params.delegations) {
    if (d.tenantId !== params.tenantId || d.delegateUserId !== params.userId) continue;
    if (d.revokedAt || !isWindowActive(d.startsAt, d.endsAt, atIso)) {
      expiredOrRevokedDelegationIds.push(d.delegationId);
      continue;
    }
    activeDelegationIds.push(d.delegationId);
    const subtree = getDescendantNodeIds(params.nodes, params.tenantId, d.scopeNodeId, atIso);
    for (const id of subtree) {
      grantAction(id, d.permittedActions);
    }
  }

  return {
    tenantId: params.tenantId,
    userId: params.userId,
    allowedNodeIds,
    actionsByNodeId,
    activeDelegationIds,
    expiredOrRevokedDelegationIds,
  };
}

export function assertNodeAccess(
  scope: EffectiveNodeScope,
  targetNodeId: string,
  requiredAction?: string
): { allowed: boolean; reason?: string } {
  if (!scope.allowedNodeIds.has(targetNodeId)) {
    return {
      allowed: false,
      reason: `Access denied: node "${targetNodeId}" is outside your permitted hierarchy scope.`,
    };
  }
  if (requiredAction) {
    const actions = scope.actionsByNodeId.get(targetNodeId);
    const hasWildcard = actions?.has('*') ?? false;
    if (!hasWildcard && !actions?.has(requiredAction)) {
      return {
        allowed: false,
        reason: `Action "${requiredAction}" is not permitted on node "${targetNodeId}".`,
      };
    }
  }
  return { allowed: true };
}

// ---------------------------------------------------------------------------
// 31.4 Entity-Aware Consolidation & Inter-Entity Elimination
// ---------------------------------------------------------------------------

export interface EntityLedgerLine {
  legalEntityId: string;
  accountCode: string;
  amount: number; // positive = debit/inflow or signed net
}

export interface ConsolidatedEntitySummary {
  totalBeforeElimination: number;
  eliminationAdjustment: number;
  consolidatedTotal: number;
  byEntity: Record<string, number>;
  eliminatedAccounts: string[];
}

/**
 * Consolidates ledger lines across permitted legal entities while eliminating
 * inter-entity transfer accounts configured in `ConsolidationRule`.
 */
export function consolidateEntityBalances(
  lines: EntityLedgerLine[],
  rule: ConsolidationRule
): ConsolidatedEntitySummary {
  const included = new Set(rule.includedEntityIds);
  const elimAccounts = new Set(rule.interEntityEliminationAccounts);
  const byEntity: Record<string, number> = {};
  const eliminatedSeen = new Set<string>();
  let totalBeforeElimination = 0;
  let eliminationAdjustment = 0;

  for (const line of lines) {
    if (!included.has(line.legalEntityId)) continue;
    const safeAmount = Number.isFinite(line.amount) ? line.amount : 0;
    byEntity[line.legalEntityId] = (byEntity[line.legalEntityId] || 0) + safeAmount;
    totalBeforeElimination += safeAmount;

    if (elimAccounts.has(line.accountCode)) {
      eliminationAdjustment += safeAmount;
      eliminatedSeen.add(line.accountCode);
    }
  }

  return {
    totalBeforeElimination,
    eliminationAdjustment,
    consolidatedTotal: totalBeforeElimination - eliminationAdjustment,
    byEntity,
    eliminatedAccounts: Array.from(eliminatedSeen).sort(),
  };
}

// ---------------------------------------------------------------------------
// 31.5 Hierarchical Budget Cascade
// ---------------------------------------------------------------------------

export interface BudgetCascadeSummary {
  nodeId: string;
  budgetHead: string;
  financialYear: string;
  allocatedAmount: number;
  childAllocatedTotal: number;
  committedAmount: number;
  actualExpenditure: number;
  remainingBalance: number;
  exceedsAllocation: boolean;
}

export function resolveBudgetCascadeSummary(
  allocations: BudgetAllocation[],
  nodeId: string,
  budgetHead: string,
  financialYear: string
): BudgetCascadeSummary {
  const incoming = allocations.filter(
    (a) =>
      a.destinationNodeId === nodeId &&
      a.budgetHead === budgetHead &&
      a.financialYear === financialYear &&
      a.status !== 'draft'
  );
  const outgoing = allocations.filter(
    (a) =>
      a.sourceNodeId === nodeId &&
      a.budgetHead === budgetHead &&
      a.financialYear === financialYear &&
      a.status !== 'draft'
  );

  const allocatedAmount = incoming.reduce((s, a) => s + a.allocatedAmount, 0);
  const committedAmount = incoming.reduce((s, a) => s + a.committedAmount, 0);
  const actualExpenditure = incoming.reduce((s, a) => s + a.actualExpenditure, 0);
  const childAllocatedTotal = outgoing.reduce((s, a) => s + a.allocatedAmount, 0);
  const used = Math.max(childAllocatedTotal, committedAmount + actualExpenditure);
  const remainingBalance = allocatedAmount - used;

  return {
    nodeId,
    budgetHead,
    financialYear,
    allocatedAmount,
    childAllocatedTotal,
    committedAmount,
    actualExpenditure,
    remainingBalance,
    exceedsAllocation: remainingBalance < 0,
  };
}

// ---------------------------------------------------------------------------
// 31.6 Maker-Checker Approval Routing
// ---------------------------------------------------------------------------

export interface ApprovalDecisionCheck {
  allowed: boolean;
  reason?: string;
}

export function evaluateMakerChecker(params: {
  requesterUserId: string;
  approverUserId: string;
  requireSegregationOfDuties: boolean;
  scope: EffectiveNodeScope;
  targetNodeId: string;
  requiredAction: string;
}): ApprovalDecisionCheck {
  if (
    params.requireSegregationOfDuties &&
    params.requesterUserId.trim() === params.approverUserId.trim()
  ) {
    return {
      allowed: false,
      reason: 'Maker-checker violation: requester cannot approve their own request.',
    };
  }
  return assertNodeAccess(params.scope, params.targetNodeId, params.requiredAction);
}
