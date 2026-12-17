'use client';

import type { TallyAccountMapping } from './tally-account-identity-service';

/**
 * Client helpers for the server-side Tally mapping registry
 * (`users/{branchRoot}/tallyAccountMappings`), so mappings are no longer trapped
 * in one browser's localStorage.
 */

export type RegistryResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; status?: number };

const authHeaders = (token?: string | null): Record<string, string> => ({
  'Content-Type': 'application/json',
  ...(token ? { Authorization: `Bearer ${token}` } : {}),
});

export async function fetchServerTallyMappings(params: {
  branchId?: string | null;
  financialYear?: string | null;
  token?: string | null;
}): Promise<RegistryResult<TallyAccountMapping[]>> {
  try {
    const query = new URLSearchParams();
    if (params.branchId) query.set('branchId', params.branchId);
    if (params.financialYear && params.financialYear !== 'ALL') query.set('financialYear', params.financialYear);

    const res = await fetch(`/api/accounting/tally-account-mappings?${query.toString()}`, {
      headers: authHeaders(params.token),
      cache: 'no-store',
    });
    const data = await res.json().catch(() => ({} as any));
    if (!res.ok || !data?.success) {
      return {
        ok: false,
        status: res.status,
        error: data?.error || 'Could not load the server Tally mapping registry.',
      };
    }
    return { ok: true, data: Array.isArray(data.mappings) ? (data.mappings as TallyAccountMapping[]) : [] };
  } catch (error: unknown) {
    return { ok: false, error: (error instanceof Error ? error.message : String(error)) || 'Network error while loading Tally mappings.' };
  }
}

/**
 * Saves mappings in server-sized batches (the route caps a batch at 490 docs).
 */
export async function saveServerTallyMappings(
  mappings: TallyAccountMapping[],
  params: { branchId: string; financialYear?: string | null; token?: string | null }
): Promise<RegistryResult<TallyAccountMapping[]>> {
  if (!mappings.length) return { ok: true, data: [] };
  if (!params.branchId) return { ok: false, error: 'A branch is required before saving Tally mappings.' };

  const saved: TallyAccountMapping[] = [];
  for (let index = 0; index < mappings.length; index += 450) {
    const chunk = mappings.slice(index, index + 450);
    try {
      const res = await fetch('/api/accounting/tally-account-mappings', {
        method: 'POST',
        headers: authHeaders(params.token),
        body: JSON.stringify({
          action: 'batch_upsert',
          branchId: params.branchId,
          financialYear: params.financialYear || 'ALL',
          mappings: chunk,
        }),
      });
      const data = await res.json().catch(() => ({} as any));
      if (!res.ok || !data?.success) {
        return {
          ok: false,
          status: res.status,
          error: data?.error || 'Could not save Tally mappings to the server registry.',
        };
      }
      if (Array.isArray(data.mappings)) saved.push(...(data.mappings as TallyAccountMapping[]));
    } catch (error: unknown) {
      return { ok: false, error: (error instanceof Error ? error.message : String(error)) || 'Network error while saving Tally mappings.' };
    }
  }
  return { ok: true, data: saved };
}

/** Central-role approval (or rejection) of a pending mapping. */
export async function decideServerTallyMapping(params: {
  id: string;
  branchId: string;
  financialYear?: string | null;
  decision: 'approve' | 'reject';
  note?: string;
  token?: string | null;
}): Promise<RegistryResult<{ id: string; status: string }>> {
  try {
    const res = await fetch('/api/accounting/tally-account-mappings', {
      method: 'POST',
      headers: authHeaders(params.token),
      body: JSON.stringify({
        action: params.decision,
        id: params.id,
        branchId: params.branchId,
        financialYear: params.financialYear || 'ALL',
        note: params.note,
      }),
    });
    const data = await res.json().catch(() => ({} as any));
    if (!res.ok || !data?.success) {
      return { ok: false, status: res.status, error: data?.error || 'The mapping decision was refused.' };
    }
    return { ok: true, data: { id: params.id, status: params.decision === 'approve' ? 'approved' : 'rejected' } };
  } catch (error: unknown) {
    return { ok: false, error: (error instanceof Error ? error.message : String(error)) || 'Network error while deciding a mapping.' };
  }
}

/** Stable, Firestore-safe document id for an ERP target. */
export function buildTallyMappingId(targetType: string, targetId: string): string {
  const safeTarget = String(targetId || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 150);
  return `map-${targetType}-${safeTarget || 'unnamed'}`;
}
