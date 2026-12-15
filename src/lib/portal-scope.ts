/**
 * Canonical institution scope contract for Auditor/Admin portals.
 *
 * One scope object is used by reads, slides, reports and exports. A selected
 * institution always means the canonical branch ID, never the signed-in
 * central user's profile branch.
 */

export type PortalScope =
  | { mode: 'UNRESOLVED'; reason: string }
  | { mode: 'ALL_AUTHORIZED'; authorizedBranchIds: readonly string[] }
  | { mode: 'ONE_INSTITUTION'; branchId: string };

export type DatasetStatus =
  | 'UNRESOLVED'
  | 'LOADING'
  | 'READY'
  | 'VERIFIED_EMPTY'
  | 'PARTIAL'
  | 'STALE_OFFLINE'
  | 'FORBIDDEN'
  | 'INDEX_REQUIRED'
  | 'ERROR';

export interface WorkspaceContext {
  principalUid: string;
  portalId: string;
  permissionVersion: string;
  scope: PortalScope;
  financialYear: string;
  academicSession?: string;
  generation: number;
}

export function unresolvedScope(reason: string): PortalScope {
  return { mode: 'UNRESOLVED', reason: String(reason || 'Institution directory is not ready.') };
}

export function allAuthorizedScope(authorizedBranchIds: readonly string[]): PortalScope {
  const ids = Array.from(new Set(authorizedBranchIds.map((id) => String(id || '').trim()).filter(Boolean)));
  return { mode: 'ALL_AUTHORIZED', authorizedBranchIds: ids };
}

export function oneInstitutionScope(branchId: string | null | undefined): PortalScope {
  const id = String(branchId || '').trim();
  if (!id || id === 'central' || id === 'ALL' || id === 'ALL_AUTHORIZED') {
    return unresolvedScope('No canonical institution is selected.');
  }
  return { mode: 'ONE_INSTITUTION', branchId: id };
}

/**
 * Chooses explicit All Authorized or One Institution mode. A selected ID that
 * is not in the verified directory stays UNRESOLVED and never falls back to
 * All or to the signed-in user's profile.
 */
export function resolvePortalScope(params: {
  selectedBranchId?: string | null;
  authorizedBranchIds: readonly string[];
  directoryReady: boolean;
  directoryError?: string | null;
}): PortalScope {
  if (!params.directoryReady) {
    return unresolvedScope(params.directoryError || 'Institution directory is loading.');
  }
  const authorized = Array.from(
    new Set((params.authorizedBranchIds || []).map((id) => String(id || '').trim()).filter(Boolean)),
  );
  if (authorized.length === 0) {
    return unresolvedScope('No authorized institutions are available for this account.');
  }
  const selected = String(params.selectedBranchId || '').trim();
  if (!selected || selected === 'ALL' || selected === 'ALL_AUTHORIZED') {
    return allAuthorizedScope(authorized);
  }
  if (!authorized.includes(selected)) {
    return unresolvedScope('The selected institution is not in the authorized directory.');
  }
  return oneInstitutionScope(selected);
}

export function isBranchInScope(scope: PortalScope, branchId: string | null | undefined): boolean {
  const id = String(branchId || '').trim();
  if (!id || scope.mode === 'UNRESOLVED') return false;
  if (scope.mode === 'ONE_INSTITUTION') return scope.branchId === id;
  return scope.authorizedBranchIds.includes(id);
}

export function assertBranchInScope(scope: PortalScope, branchId: string | null | undefined): string {
  const id = String(branchId || '').trim();
  if (!isBranchInScope(scope, id)) {
    throw new Error('Institution is outside the authorized portal scope.');
  }
  return id;
}

export function scopeCacheToken(scope: PortalScope): string {
  if (scope.mode === 'UNRESOLVED') return `unresolved:${scope.reason}`;
  if (scope.mode === 'ONE_INSTITUTION') return `one:${scope.branchId}`;
  return `all:${[...scope.authorizedBranchIds].sort().join(',')}`;
}

export function buildWorkspaceContext(params: {
  principalUid: string;
  portalId: string;
  permissionVersion?: string;
  scope: PortalScope;
  financialYear: string;
  academicSession?: string;
  generation?: number;
}): WorkspaceContext {
  return {
    principalUid: params.principalUid,
    portalId: params.portalId,
    permissionVersion: params.permissionVersion || '1',
    scope: params.scope,
    financialYear: params.financialYear,
    academicSession: params.academicSession,
    generation: params.generation ?? 0,
  };
}
