'use client';

import { useEffect, useMemo, useState } from 'react';
import { useData } from '@/context/data-context';
import { SEARCH_SOURCES, type SearchSource } from '@/lib/search-record-registry';
import { getStoredJournalVouchers } from '@/lib/accounts-store';
import { indexSearchText } from '@/lib/sgpc-search';
import type { GatewayCommand } from '@/lib/desktop-command-registry';
import { resolvePortalId } from '@/lib/portal-registry';
import { isSession2FaVerified } from '@/lib/two-factor-session';

interface Access {
  uid: string;
  portal: string;
  central: boolean;
  branchIds: string[];
  sources: string[];
}

export interface SearchRecord {
  id: string;
  label: string;
  code: string;
  source: SearchSource;
  branch: string;
  date: string;
  amount?: number;
  status: string;
  fields: [string, string][];
  words: string[];
  path: string;
}

const rowCache = new WeakMap<object, SearchRecord>();
function project(source: SearchSource, item: object, command: GatewayCommand): SearchRecord | undefined {
  const cached = rowCache.get(item);
  if (cached && cached.code === command.code) return cached;
  const row = item as Record<string, unknown>;
  if (!row.id || !row.branchId || row.confidential || row.isConfidential) return;
  const fields: [string, string][] = [];
  for (const key of source.fields) {
    const value = row[key];
    if ((typeof value === 'string' && value.trim()) || typeof value === 'number') fields.push([key, String(value)]);
  }
  const rawAmount = source.amount ? row[source.amount] ?? row.amount : null;
  const amount = typeof rawAmount === 'number' && Number.isFinite(rawAmount) ? rawAmount : undefined;
  const date = String(source.date ? row[source.date] ?? '' : '').slice(0, 10);
  const stamp = /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(date + 'T12:00:00Z') : null;
  const month = stamp && Number.isFinite(stamp.getTime()) ? stamp.toLocaleString('en', {month: 'long', timeZone: 'UTC'}) : '';
  const value = fields.find(([k]) => k !== 'status')?.[1] || String(row.id);
  const id = source.source + ':' + row.id;
  const route = source.source === 'vouchers' ? '/dashboard/accounts/journal-vouchers' : command.path;
  const url = new URL(route, 'https://sgpc.invalid');
  url.searchParams.set('searchRecord', id);
  const label = source.label + ' · ' + value;
  const words = indexSearchText(String(row.id), source.label, command.module, date, month, amount,
    ...fields.map(([, v]) => v));
  const result = { id, code: command.code, branch: String(row.branchId), source, label, fields, words,
    amount, date, status: String(row.status ?? ''), path: url.pathname + url.search };
  rowCache.set(item, result);
  return result;
}

export function useSearchRecords(active: boolean, commands: GatewayCommand[]) {
  const data = useData();
  const { currentUser, currentUserProfile: profile, permissionSettingsStatus, currentUserRole } = data;
  const portal = resolvePortalId(currentUserRole, profile?.role);
  const uid = currentUser?.uid;
  const canRequest = Boolean(active && currentUser && profile && (profile.uid === uid || profile.id === uid) &&
    portal && !['student', 'developer'].includes(portal) && permissionSettingsStatus === 'ready' &&
    (!profile.twoFactorEnabled || isSession2FaVerified(uid, currentUser?.email)));
  const [grant, setGrant] = useState<{ scope: Access; user: typeof currentUser; expires: number }>();
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    setGrant(undefined);
    setError('');
  }, [currentUser, portal, data.branchPermissionBoundaries, data.userPermissionOverrides, data.rolePermissions, data.enabledFeatures]);

  useEffect(() => {
    if (!canRequest || !currentUser) return;
    const abort = new AbortController();
    const verify = async () => {
      if (!navigator.onLine) return;
      try {
        const token = await currentUser.getIdToken();
        const response = await fetch('/api/search/access', { headers: {Authorization: 'Bearer ' + token},
          cache: 'no-store', signal: abort.signal });
        if (!response.ok) throw new Error('Permission check unavailable.');
        const scope: Access = await response.json();
        if (scope.uid !== uid || scope.portal !== portal || !Array.isArray(scope.sources)) throw new Error('Session changed.');
        if (!abort.signal.aborted) {
          setGrant({ scope, user: currentUser, expires: Date.now() + 5 * 60_000 });
          setError('');
        }
      } catch {
        if (!abort.signal.aborted) { setGrant(undefined); setError('Record permissions could not be verified.'); }
      }
    };
    void verify();
    const timer = window.setInterval(() => { setRevision(v => v + 1); void verify(); }, 60_000);
    window.addEventListener('online', verify);
    return () => { abort.abort(); clearInterval(timer); window.removeEventListener('online', verify); };
  }, [canRequest, currentUser, uid, portal, data.branchPermissionBoundaries, data.userPermissionOverrides, data.rolePermissions, data.enabledFeatures]);
  useEffect(() => {
    if (!active) return;
    const refresh = () => setRevision(v => v + 1);
    window.addEventListener('sgpc:vouchers-updated', refresh);
    window.addEventListener('storage', refresh);
    return () => { window.removeEventListener('sgpc:vouchers-updated', refresh); window.removeEventListener('storage', refresh); };
  }, [active]);
  const scope = canRequest && grant?.user === currentUser && grant?.scope.uid === uid &&
    grant.scope.portal === portal && grant.expires > Date.now() ? grant.scope : undefined;
  const records = useMemo(() => {
    const records: SearchRecord[] = [];
    if (!scope || !profile) return records;
    const commandsByCode = new Map(commands.map(command => [command.code, command]));
    for (const source of SEARCH_SOURCES) {
      const command = commandsByCode.get(source.code);
      if (!command || !scope.sources.includes(source.source)) continue;
      const rows = source.source === 'vouchers' ? getStoredJournalVouchers() : data[source.source];
      for (const row of rows ?? []) {
        const item = row as unknown as Record<string, unknown>;
        if (!item.branchId || (!scope.central && !scope.branchIds.includes(String(item.branchId)))) continue;
        if (portal === 'staff' && item.userId !== uid && item.staffUserId !== uid) continue;
        const projected = project(source, row, command);
        if (projected) records.push(projected);
      }
    }
    return records;
  }, [scope, commands, data, profile, portal, uid, revision]);
  return { records, error };
}
