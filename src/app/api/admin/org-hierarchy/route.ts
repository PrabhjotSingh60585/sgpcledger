import { NextRequest, NextResponse } from 'next/server';
import { v4 as uuidv4 } from 'uuid';
import { getAdminRequestContext } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { resolveVerifiedTenantContext } from '@/lib/server-tenant-guard';
import {
  DEFAULT_HIERARCHY_TEMPLATES,
  DEFAULT_HIERARCHY_LABELS,
  validateHierarchyRelationship,
  type OrganisationNode,
  type OrganisationNodeType,
  type NodeStatus,
} from '@/lib/org-hierarchy-engine';

export const dynamic = 'force-dynamic';

const VALID_NODE_TYPES = new Set<OrganisationNodeType>([
  'platform',
  'society',
  'zone',
  'institution',
  'branch',
  'department',
  'cost_centre',
]);

const VALID_STATUSES = new Set<NodeStatus>(['active', 'inactive', 'archived', 'closed']);

function isOversightCaller(caller: NonNullable<Awaited<ReturnType<typeof getAdminRequestContext>>>) {
  return Boolean(
    caller.isSuperAdmin ||
      caller.isAdmin ||
      caller.isAuditor ||
      caller.isExecutive ||
      caller.isHeadOffice
  );
}

function getCallerTenantId(caller: NonNullable<Awaited<ReturnType<typeof getAdminRequestContext>>>): string {
  const fromProfile = String((caller.profile as Record<string, unknown>)?.tenantId || '').trim();
  if (fromProfile) return fromProfile;
  // Legacy single-tenant admins only; explicit tenantId is required once migrated.
  return isOversightCaller(caller) ? 'default' : '';
}

export async function GET(req: NextRequest) {
  try {
    const caller = await getAdminRequestContext(req);
    if (!caller) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    if (!isOversightCaller(caller)) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }

    const requestedTenantId = req.nextUrl.searchParams.get('tenantId');
    const guard = resolveVerifiedTenantContext(
      {
        uid: caller.uid,
        tenantId: getCallerTenantId(caller),
        branchId: caller.profile.branchId || null,
        role: caller.profile.role || null,
        isPlatformOperator: caller.isSuperAdmin,
      },
      requestedTenantId
    );
    if (!guard.ok) {
      return NextResponse.json({ success: false, code: guard.code, error: guard.message }, { status: guard.httpStatus });
    }

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ success: false, error: 'Database unavailable' }, { status: 500 });
    }

    const t = guard.tenantId;
    const [nodesSnap, entitiesSnap, membershipsSnap, delegationsSnap, allocationsSnap, rulesSnap] =
      await Promise.all([
        db.collection('organisation_nodes').where('tenantId', '==', t).get(),
        db.collection('legal_entities').where('tenantId', '==', t).get(),
        db.collection('organisation_memberships').where('tenantId', '==', t).get(),
        db.collection('organisation_delegations').where('tenantId', '==', t).get(),
        db.collection('budget_allocations').where('tenantId', '==', t).get(),
        db.collection('consolidation_rules').where('tenantId', '==', t).get(),
      ]);

    return NextResponse.json(
      {
        success: true,
        tenantId: t,
        labels: DEFAULT_HIERARCHY_LABELS,
        templates: DEFAULT_HIERARCHY_TEMPLATES,
        nodes: nodesSnap.docs.map((d) => ({ nodeId: d.id, ...d.data() })),
        legalEntities: entitiesSnap.docs.map((d) => ({ legalEntityId: d.id, ...d.data() })),
        memberships: membershipsSnap.docs.map((d) => ({ membershipId: d.id, ...d.data() })),
        delegations: delegationsSnap.docs.map((d) => ({ delegationId: d.id, ...d.data() })),
        budgetAllocations: allocationsSnap.docs.map((d) => ({ allocationId: d.id, ...d.data() })),
        consolidationRules: rulesSnap.docs.map((d) => ({ ruleId: d.id, ...d.data() })),
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error: unknown) {
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to load organisation hierarchy.',
      },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const caller = await getAdminRequestContext(req);
    if (!caller) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    if (!caller.isAdmin && !caller.isExecutive && !caller.isSuperAdmin) {
      return NextResponse.json({ success: false, error: 'Admin clearance required.' }, { status: 403 });
    }

    const body = await req.json();
    const guard = resolveVerifiedTenantContext(
      {
        uid: caller.uid,
        tenantId: getCallerTenantId(caller),
        branchId: caller.profile.branchId || null,
        role: caller.profile.role || null,
        isPlatformOperator: caller.isSuperAdmin,
      },
      body?.tenantId ?? null
    );
    if (!guard.ok) {
      return NextResponse.json({ success: false, code: guard.code, error: guard.message }, { status: guard.httpStatus });
    }

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ success: false, error: 'Database unavailable' }, { status: 500 });
    }

    const action = String(body?.action || '').trim();
    const nowIso = new Date().toISOString();
    const tenantId = guard.tenantId;

    if (action === 'upsert_node') {
      const input = body?.node || {};
      const nodeId = String(input.nodeId || uuidv4()).trim();
      const nodeType = String(input.nodeType || '').trim() as OrganisationNodeType;
      const displayName = String(input.displayName || '').trim();
      const parentNodeId = input.parentNodeId ? String(input.parentNodeId).trim() : null;
      const status = (VALID_STATUSES.has(input.status) ? input.status : 'active') as NodeStatus;

      if (!VALID_NODE_TYPES.has(nodeType)) {
        return NextResponse.json({ success: false, error: 'Invalid organisation nodeType.' }, { status: 400 });
      }
      if (!displayName) {
        return NextResponse.json({ success: false, error: 'displayName is required.' }, { status: 400 });
      }

      const existingSnap = await db.collection('organisation_nodes').where('tenantId', '==', tenantId).get();
      const existingNodes = existingSnap.docs.map((d) => ({
        nodeId: d.id,
        ...(d.data() as Omit<OrganisationNode, 'nodeId'>),
      }));

      const integrity = validateHierarchyRelationship(
        existingNodes,
        { nodeId, tenantId, nodeType },
        parentNodeId
      );
      if (!integrity.valid) {
        return NextResponse.json({ success: false, error: integrity.reason }, { status: 400 });
      }

      const nodeDoc: OrganisationNode = {
        nodeId,
        tenantId,
        nodeType,
        parentNodeId,
        legalEntityId: input.legalEntityId ? String(input.legalEntityId).trim() : null,
        displayName,
        code: input.code ? String(input.code).trim() : undefined,
        status,
        effectiveFrom: String(input.effectiveFrom || nowIso.slice(0, 10)),
        effectiveTo: input.effectiveTo ? String(input.effectiveTo) : null,
      };

      await db.collection('organisation_nodes').doc(nodeId).set(
        { ...nodeDoc, updatedAt: nowIso, updatedBy: caller.uid },
        { merge: true }
      );
      return NextResponse.json({ success: true, node: nodeDoc });
    }

    if (action === 'create_delegation') {
      const input = body?.delegation || {};
      const delegationId = uuidv4();
      const delegateUserId = String(input.delegateUserId || '').trim();
      const scopeNodeId = String(input.scopeNodeId || '').trim();
      const startsAt = String(input.startsAt || nowIso).trim();
      const endsAt = String(input.endsAt || '').trim();
      const permittedActions = Array.isArray(input.permittedActions)
        ? input.permittedActions.map((a: unknown) => String(a || '').trim()).filter(Boolean)
        : [];

      if (!delegateUserId || !scopeNodeId || !endsAt || permittedActions.length === 0) {
        return NextResponse.json(
          { success: false, error: 'delegateUserId, scopeNodeId, endsAt and permittedActions are required.' },
          { status: 400 }
        );
      }

      const nodeDoc = await db.collection('organisation_nodes').doc(scopeNodeId).get();
      if (!nodeDoc.exists || nodeDoc.data()?.tenantId !== tenantId) {
        return NextResponse.json(
          { success: false, error: 'Target scope node not found in verified tenant.' },
          { status: 403 }
        );
      }

      const delegation = {
        delegationId,
        tenantId,
        delegatorUserId: caller.uid,
        delegateUserId,
        scopeNodeId,
        permittedActions,
        startsAt,
        endsAt,
        revokedAt: null,
        reason: input.reason ? String(input.reason).trim() : '',
        createdAt: nowIso,
      };
      await db.collection('organisation_delegations').doc(delegationId).set(delegation);
      return NextResponse.json({ success: true, delegation });
    }

    if (action === 'revoke_delegation') {
      const delegationId = String(body?.delegationId || '').trim();
      if (!delegationId) {
        return NextResponse.json({ success: false, error: 'delegationId is required.' }, { status: 400 });
      }
      const ref = db.collection('organisation_delegations').doc(delegationId);
      const snap = await ref.get();
      if (!snap.exists || snap.data()?.tenantId !== tenantId) {
        return NextResponse.json({ success: false, error: 'Delegation not found in verified tenant.' }, { status: 404 });
      }
      await ref.update({ revokedAt: nowIso, revokedBy: caller.uid });
      return NextResponse.json({ success: true, delegationId, revokedAt: nowIso });
    }

    return NextResponse.json({ success: false, error: `Unsupported action: ${action}` }, { status: 400 });
  } catch (error: unknown) {
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to update organisation hierarchy.',
      },
      { status: 500 }
    );
  }
}
