import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_HIERARCHY_TEMPLATES,
  validateHierarchyRelationship,
  resolveEffectiveScope,
  assertNodeAccess,
  consolidateEntityBalances,
  resolveBudgetCascadeSummary,
  evaluateMakerChecker,
} from '../src/lib/org-hierarchy-engine.ts';

const NOW = '2026-12-23T10:00:00.000Z';

const BASE_NODES = [
  {
    nodeId: 'soc-1',
    tenantId: 't1',
    nodeType: 'society',
    parentNodeId: null,
    displayName: 'Example Education Society',
    status: 'active',
    effectiveFrom: '2026-01-01',
  },
  {
    nodeId: 'inst-1',
    tenantId: 't1',
    nodeType: 'institution',
    parentNodeId: 'soc-1',
    legalEntityId: 'le-1',
    displayName: 'Public School A',
    status: 'active',
    effectiveFrom: '2026-01-01',
  },
  {
    nodeId: 'br-a',
    tenantId: 't1',
    nodeType: 'branch',
    parentNodeId: 'inst-1',
    legalEntityId: 'le-1',
    displayName: 'Branch A',
    status: 'active',
    effectiveFrom: '2026-01-01',
  },
  {
    nodeId: 'br-b',
    tenantId: 't1',
    nodeType: 'branch',
    parentNodeId: 'inst-1',
    legalEntityId: 'le-2',
    displayName: 'Branch B',
    status: 'active',
    effectiveFrom: '2026-01-01',
  },
  {
    nodeId: 'other-tenant-soc',
    tenantId: 't2',
    nodeType: 'society',
    parentNodeId: null,
    displayName: 'Other Tenant Society',
    status: 'active',
    effectiveFrom: '2026-01-01',
  },
];

test('Section 31.11: Hierarchy integrity blocks self-parenting, cycles, cross-tenant and rank inversion', () => {
  assert.equal(
    validateHierarchyRelationship(BASE_NODES, BASE_NODES[2], 'br-a').valid,
    false
  );
  assert.equal(
    validateHierarchyRelationship(BASE_NODES, BASE_NODES[2], 'other-tenant-soc').valid,
    false
  );
  assert.equal(
    validateHierarchyRelationship(BASE_NODES, BASE_NODES[0], 'br-a').valid,
    false
  );
  assert.equal(
    validateHierarchyRelationship(BASE_NODES, BASE_NODES[2], 'inst-1').valid,
    true
  );
});

test('Section 31.11: Sibling isolation and central oversight', () => {
  const branchAScope = resolveEffectiveScope({
    tenantId: 't1',
    userId: 'u-br-a',
    nodes: BASE_NODES,
    memberships: [
      {
        membershipId: 'm1',
        tenantId: 't1',
        userId: 'u-br-a',
        nodeId: 'br-a',
        role: 'branch_admin',
        permissions: ['fees.read', 'vouchers.create'],
        validFrom: '2026-01-01',
        assignmentSource: 'direct',
        status: 'active',
      },
    ],
    delegations: [],
    atIso: NOW,
  });

  assert.equal(assertNodeAccess(branchAScope, 'br-a', 'fees.read').allowed, true);
  assert.equal(assertNodeAccess(branchAScope, 'br-b', 'fees.read').allowed, false);
  assert.equal(assertNodeAccess(branchAScope, 'soc-1', 'fees.read').allowed, false);

  const societyScope = resolveEffectiveScope({
    tenantId: 't1',
    userId: 'u-soc',
    nodes: BASE_NODES,
    memberships: [
      {
        membershipId: 'm2',
        tenantId: 't1',
        userId: 'u-soc',
        nodeId: 'soc-1',
        role: 'central_admin',
        permissions: ['*'],
        validFrom: '2026-01-01',
        assignmentSource: 'central_policy',
        status: 'active',
      },
    ],
    delegations: [],
    atIso: NOW,
  });

  assert.equal(assertNodeAccess(societyScope, 'soc-1', 'reports.read').allowed, true);
  assert.equal(assertNodeAccess(societyScope, 'br-a', 'reports.read').allowed, true);
  assert.equal(assertNodeAccess(societyScope, 'br-b', 'reports.read').allowed, true);
  assert.equal(assertNodeAccess(societyScope, 'other-tenant-soc', 'reports.read').allowed, false);
});

test('Section 31.11: Temporary delegation expires automatically at endsAt', () => {
  const delegations = [
    {
      delegationId: 'del-active',
      tenantId: 't1',
      delegatorUserId: 'u-soc',
      delegateUserId: 'u-temp',
      scopeNodeId: 'br-b',
      permittedActions: ['budget.approve'],
      startsAt: '2026-12-20T00:00:00.000Z',
      endsAt: '2026-12-30T23:59:59.000Z',
    },
    {
      delegationId: 'del-expired',
      tenantId: 't1',
      delegatorUserId: 'u-soc',
      delegateUserId: 'u-temp',
      scopeNodeId: 'br-a',
      permittedActions: ['budget.approve'],
      startsAt: '2026-11-01T00:00:00.000Z',
      endsAt: '2026-11-30T23:59:59.000Z',
    },
  ];

  const scope = resolveEffectiveScope({
    tenantId: 't1',
    userId: 'u-temp',
    nodes: BASE_NODES,
    memberships: [],
    delegations,
    atIso: NOW,
  });

  assert.equal(assertNodeAccess(scope, 'br-b', 'budget.approve').allowed, true);
  assert.equal(assertNodeAccess(scope, 'br-a', 'budget.approve').allowed, false);
  assert.deepEqual(scope.activeDelegationIds, ['del-active']);
  assert.deepEqual(scope.expiredOrRevokedDelegationIds, ['del-expired']);
});

test('Section 31.11: Consolidation eliminates inter-entity transfers without double-counting', () => {
  const summary = consolidateEntityBalances(
    [
      { legalEntityId: 'le-1', accountCode: 'REV-FEE', amount: 100000 },
      { legalEntityId: 'le-2', accountCode: 'REV-FEE', amount: 50000 },
      { legalEntityId: 'le-1', accountCode: 'INTER-ENTITY-TRANSFER', amount: 20000 },
      { legalEntityId: 'le-3', accountCode: 'REV-FEE', amount: 999999 }, // excluded entity
    ],
    {
      ruleId: 'cons-1',
      tenantId: 't1',
      includedEntityIds: ['le-1', 'le-2'],
      accountMapping: {},
      interEntityEliminationAccounts: ['INTER-ENTITY-TRANSFER'],
      reportingPeriod: 'FY2026-27',
    }
  );

  assert.equal(summary.totalBeforeElimination, 170000);
  assert.equal(summary.eliminationAdjustment, 20000);
  assert.equal(summary.consolidatedTotal, 150000);
  assert.deepEqual(summary.eliminatedAccounts, ['INTER-ENTITY-TRANSFER']);
});

test('Section 31.11: Budget cascade detects overspend against parent allocation', () => {
  const summary = resolveBudgetCascadeSummary(
    [
      {
        allocationId: 'a1',
        tenantId: 't1',
        sourceNodeId: 'soc-1',
        destinationNodeId: 'inst-1',
        budgetHead: 'SALARIES',
        financialYear: '2026-27',
        allocatedAmount: 500000,
        committedAmount: 200000,
        actualExpenditure: 350000,
        status: 'approved',
      },
    ],
    'inst-1',
    'SALARIES',
    '2026-27'
  );
  assert.equal(summary.remainingBalance, -50000);
  assert.equal(summary.exceedsAllocation, true);
});

test('Section 31.11: Maker-checker blocks self-approval and exposes configurable templates', () => {
  const scope = resolveEffectiveScope({
    tenantId: 't1',
    userId: 'u-1',
    nodes: BASE_NODES,
    memberships: [
      {
        membershipId: 'm1',
        tenantId: 't1',
        userId: 'u-1',
        nodeId: 'br-a',
        role: 'principal',
        permissions: ['purchase.approve'],
        validFrom: '2026-01-01',
        assignmentSource: 'direct',
        status: 'active',
      },
    ],
    delegations: [],
    atIso: NOW,
  });

  assert.equal(
    evaluateMakerChecker({
      requesterUserId: 'u-1',
      approverUserId: 'u-1',
      requireSegregationOfDuties: true,
      scope,
      targetNodeId: 'br-a',
      requiredAction: 'purchase.approve',
    }).allowed,
    false
  );
  assert.equal(
    evaluateMakerChecker({
      requesterUserId: 'u-2',
      approverUserId: 'u-1',
      requireSegregationOfDuties: true,
      scope,
      targetNodeId: 'br-a',
      requiredAction: 'purchase.approve',
    }).allowed,
    true
  );
  assert.ok(DEFAULT_HIERARCHY_TEMPLATES.length >= 5);
});
