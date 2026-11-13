'use client';

import { useEffect, useState } from 'react';
import { useData } from '@/context/data-context';

export type TallyLedgerAccountMapping = {
  id: string;
  branchId: string;
  kind: 'budget_head' | 'vendor' | 'bank';
  sourceId: string;
  sourceName: string;
  tallyLedgerId: string;
  tallyLedgerName: string;
  status: 'active' | 'inactive';
  version: number;
};

/** Shared, approved Tally-ledger → institutional-account identities for all financial reports. */
export function useTallyLedgerMappings(): TallyLedgerAccountMapping[] {
  const { currentUser, currentUserProfile, currentBranchId } = useData();
  const [mappings, setMappings] = useState<TallyLedgerAccountMapping[]>([]);

  useEffect(() => {
    let cancelled = false;
    const refresh = async () => {
      if (!currentUser) {
        if (!cancelled) setMappings([]);
        return;
      }
      try {
        const token = await currentUser.getIdToken();
        const role = String(currentUserProfile?.role || '').toLowerCase();
        const branchId = ['branch', 'branch_manager', 'principal'].includes(role)
          ? String(currentBranchId || currentUserProfile?.branchId || currentUserProfile?.branchCode || '')
          : String(currentBranchId || '');
        const query = branchId ? `?branchId=${encodeURIComponent(branchId)}` : '';
        const response = await fetch(`/api/accounting/tally-ledger-mappings${query}`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
        const result = await response.json();
        if (!response.ok || !result.success) throw new Error(result.error || 'Could not load approved Tally account mappings.');
        const active = (Array.isArray(result.mappings) ? result.mappings : [])
          .filter((item: TallyLedgerAccountMapping) => item.status === 'active');
        if (!cancelled) setMappings(active);
      } catch (error) {
        console.error('[Tally account mapping] Failed to refresh shared mappings', error);
      }
    };
    const onRefresh = () => { void refresh(); };
    void refresh();
    window.addEventListener('focus', onRefresh);
    window.addEventListener('storage', onRefresh);
    return () => {
      cancelled = true;
      window.removeEventListener('focus', onRefresh);
      window.removeEventListener('storage', onRefresh);
    };
  }, [currentUser, currentUserProfile?.role, currentUserProfile?.branchId, currentUserProfile?.branchCode, currentBranchId]);

  return mappings;
}
