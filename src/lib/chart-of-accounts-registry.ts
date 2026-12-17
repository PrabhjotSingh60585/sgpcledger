'use client';

import type { AccountHead } from './types';

/**
 * Client access to the server-side chart of accounts
 * (`users/{branchRoot}/chartOfAccounts`), so heads created or enriched from a
 * Tally import are visible to every browser — not just the one that made them.
 */

export type ChartResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; status?: number };

export type ChartSaveSummary = {
  created: AccountHead[];
  updated: AccountHead[];
  skipped: Array<{ id: string; code: string; name: string; reason: string; existingId: string }>;
};

const authHeaders = (token?: string | null): Record<string, string> => ({
  'Content-Type': 'application/json',
  ...(token ? { Authorization: `Bearer ${token}` } : {}),
});

const normalizeName = (value: unknown) =>
  String(value ?? '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export async function fetchServerChartAccounts(params: {
  branchId?: string | null;
  token?: string | null;
}): Promise<ChartResult<AccountHead[]>> {
  try {
    const query = new URLSearchParams();
    if (params.branchId) query.set('branchId', params.branchId);
    const res = await fetch(`/api/accounting/chart-of-accounts?${query.toString()}`, {
      headers: authHeaders(params.token),
      cache: 'no-store',
    });
    const data = await res.json().catch(() => ({} as any));
    if (!res.ok || !data?.success) {
      return { ok: false, status: res.status, error: data?.error || 'Could not load the server chart of accounts.' };
    }
    return { ok: true, data: Array.isArray(data.accounts) ? (data.accounts as AccountHead[]) : [] };
  } catch (error: unknown) {
    return { ok: false, error: (error instanceof Error ? error.message : String(error)) || 'Network error while loading the chart of accounts.' };
  }
}

/** Creates or enriches heads on the server; the server refuses duplicates by code or name. */
export async function saveServerChartAccounts(
  accounts: AccountHead[],
  params: { branchId: string; token?: string | null }
): Promise<ChartResult<ChartSaveSummary>> {
  if (!accounts.length) return { ok: true, data: { created: [], updated: [], skipped: [] } };
  if (!params.branchId) return { ok: false, error: 'A branch is required before saving chart heads.' };

  const created: AccountHead[] = [];
  const updated: AccountHead[] = [];
  const skipped: ChartSaveSummary['skipped'] = [];

  for (let index = 0; index < accounts.length; index += 200) {
    const chunk = accounts.slice(index, index + 200);
    try {
      const res = await fetch('/api/accounting/chart-of-accounts', {
        method: 'POST',
        headers: authHeaders(params.token),
        body: JSON.stringify({
          action: chunk.length === 1 ? 'upsert' : 'batch_upsert',
          branchId: params.branchId,
          account: chunk[0],
          accounts: chunk,
        }),
      });
      const data = await res.json().catch(() => ({} as any));
      if (!res.ok || !data?.success) {
        return { ok: false, status: res.status, error: data?.error || 'Could not save chart heads on the server.' };
      }
      if (Array.isArray(data.created)) created.push(...data.created);
      if (Array.isArray(data.updated)) updated.push(...data.updated);
      if (Array.isArray(data.skipped)) skipped.push(...data.skipped);
    } catch (error: unknown) {
      return { ok: false, error: (error instanceof Error ? error.message : String(error)) || 'Network error while saving chart heads.' };
    }
  }

  return { ok: true, data: { created, updated, skipped } };
}

/**
 * Server heads win; a local head whose code or name the server already holds is
 * dropped so the same ledger does not appear twice with two ids.
 */
export function mergeChartAccounts(localAccounts: AccountHead[], serverAccounts: AccountHead[]): AccountHead[] {
  const serverCodes = new Set(serverAccounts.map(account => String(account.code || '').toLowerCase()).filter(Boolean));
  const serverNames = new Set(serverAccounts.map(account => normalizeName(account.name)).filter(Boolean));

  const merged = new Map<string, AccountHead>();
  (localAccounts || []).forEach(account => {
    const code = String(account.code || '').toLowerCase();
    if (code && serverCodes.has(code)) return;
    if (serverNames.has(normalizeName(account.name))) return;
    merged.set(account.id, account);
  });
  (serverAccounts || []).forEach(account => merged.set(account.id, account));

  return Array.from(merged.values()).sort((a, b) => String(a.code || '').localeCompare(String(b.code || '')));
}
