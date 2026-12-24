/**
 * SGPC Ledger 2.0 — Server-Side Tenant Context & Isolation Guard (Section 3.3 / P0)
 *
 * Security invariants:
 *  - `tenantId` is resolved strictly from authenticated server session claims/profile.
 *  - Client-supplied `tenantId` (body/query/header) is NEVER trusted as authorization;
 *    if present and different from the verified tenantId, access is denied (403).
 *  - Storage paths are always scoped under `tenants/{tenantId}/...`.
 */

/**
 * Fail-closed tenant match check (kept inline so both `tsc --noEmit` / Next.js
 * and Node's native `--test` runner load this module without import-extension friction).
 */
function checkTenantMatch(
  authenticatedTenantId: string | null | undefined,
  resourceTenantId: string | null | undefined
): { allowed: boolean; reason?: string } {
  const authT = String(authenticatedTenantId || '').trim();
  const resT = String(resourceTenantId || '').trim();
  if (!authT) return { allowed: false, reason: 'Missing authenticated tenantId.' };
  if (!resT) return { allowed: false, reason: 'Resource is missing tenantId binding.' };
  if (authT !== resT) {
    return { allowed: false, reason: `Cross-tenant access blocked (${authT} cannot access ${resT}).` };
  }
  return { allowed: true };
}

export interface VerifiedSessionContext {
  uid: string;
  tenantId?: string | null;
  branchId?: string | null;
  role?: string | null;
  isPlatformOperator?: boolean;
}

export type TenantGuardResult =
  | {
      ok: true;
      tenantId: string;
      branchId: string | null;
      uid: string;
    }
  | {
      ok: false;
      httpStatus: 401 | 403;
      code: 'unauthenticated' | 'missing_tenant_membership' | 'cross_tenant_denied';
      message: string;
    };

/**
 * Resolves and verifies tenant context from an authenticated session.
 * Rejects any mismatched client-supplied `requestedTenantId` (never widens scope).
 */
export function resolveVerifiedTenantContext(
  session: VerifiedSessionContext | null | undefined,
  requestedTenantId?: string | null
): TenantGuardResult {
  if (!session || !String(session.uid || '').trim()) {
    return {
      ok: false,
      httpStatus: 401,
      code: 'unauthenticated',
      message: 'Authentication required to access tenant resources.',
    };
  }

  const sessionTenantId = String(session.tenantId || '').trim();
  const reqTenantId = String(requestedTenantId || '').trim();

  if (!sessionTenantId) {
    return {
      ok: false,
      httpStatus: 403,
      code: 'missing_tenant_membership',
      message: 'User account has no verified tenant membership assigned.',
    };
  }

  // Never allow client-supplied tenantId to override authenticated membership.
  if (reqTenantId && reqTenantId !== sessionTenantId) {
    return {
      ok: false,
      httpStatus: 403,
      code: 'cross_tenant_denied',
      message: 'Cross-tenant access denied: requested tenant does not match verified session.',
    };
  }

  return {
    ok: true,
    tenantId: sessionTenantId,
    branchId: session.branchId ? String(session.branchId).trim() : null,
    uid: String(session.uid).trim(),
  };
}

/**
 * Verifies a loaded database record belongs to the caller's verified tenantId.
 */
export function assertTenantRecordAccess(
  verifiedTenantId: string,
  resourceTenantId: string | null | undefined
): { ok: true } | { ok: false; httpStatus: 403; code: 'cross_tenant_denied'; message: string } {
  const check = checkTenantMatch(verifiedTenantId, resourceTenantId);
  if (!check.allowed) {
    return {
      ok: false,
      httpStatus: 403,
      code: 'cross_tenant_denied',
      message: check.reason || 'Cross-tenant record access blocked.',
    };
  }
  return { ok: true };
}

/**
 * Produces a strictly tenant-isolated Cloud Storage object prefix.
 * Rejects path traversal tokens (`..`, `/`, `\`).
 */
export function buildTenantStoragePrefix(tenantId: string, category: string): string {
  const safeTenant = String(tenantId || '').trim().replace(/[^a-zA-Z0-9_-]/g, '');
  const safeCategory = String(category || 'general').trim().replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeTenant) {
    throw new Error('Cannot construct Storage path without a valid tenantId.');
  }
  return `tenants/${safeTenant}/${safeCategory || 'general'}`;
}
