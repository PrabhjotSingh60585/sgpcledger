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
const scopeListeners = new Set<() => void>();

/** Let mounted readers rebind even when their Firestore reference has not changed. */
export function subscribeCacheScope(listener: () => void): () => void {
  scopeListeners.add(listener);
  return () => { scopeListeners.delete(listener); };
}

export function getCacheGeneration(): number {
  return cacheGeneration;
}

export function bumpCacheGeneration(): number {
  cacheGeneration += 1;
  for (const listener of Array.from(scopeListeners)) listener();
  return cacheGeneration;
}

export function setCachePrincipal(uid?: string | null, nextPermissionEpoch?: string | null): void {
  const cleanUid = String(uid || '').trim() || 'anonymous';
  // A temporarily missing profile must not roll back the current user's epoch.
  // A different principal, however, starts with a fresh baseline until its profile arrives.
  const cleanEpoch = String(nextPermissionEpoch ?? '').trim() || (cleanUid === principalUid ? permissionEpoch : '1');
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
