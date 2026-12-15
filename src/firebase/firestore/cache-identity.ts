/**
 * Shared Firestore cache identity epoch.
 *
 * The cache key includes the authenticated principal and this epoch. Clearing
 * a cache or changing the principal increments the epoch, so a late callback
 * from an old scope cannot become visible or reusable.
 */
let cacheGeneration = 0;
let principalUid = 'anonymous';
let permissionEpoch = '1';

export function getCacheGeneration(): number {
  return cacheGeneration;
}

export function bumpCacheGeneration(): number {
  cacheGeneration += 1;
  return cacheGeneration;
}

export function setCachePrincipal(uid?: string | null, nextPermissionEpoch?: string | null): void {
  const cleanUid = String(uid || '').trim() || 'anonymous';
  const cleanEpoch = String(nextPermissionEpoch || '').trim() || permissionEpoch;
  if (cleanUid !== principalUid || cleanEpoch !== permissionEpoch) {
    principalUid = cleanUid;
    permissionEpoch = cleanEpoch;
    bumpCacheGeneration();
  }
}

export function getCacheScopeToken(): string {
  return `${principalUid}|${permissionEpoch}|${cacheGeneration}`;
}

/** Test-only reset for deterministic key comparisons. */
export function resetCacheIdentityForTests(): void {
  cacheGeneration = 0;
  principalUid = 'anonymous';
  permissionEpoch = '1';
}
