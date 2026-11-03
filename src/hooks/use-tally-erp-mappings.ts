'use client';

import { useEffect, useState } from 'react';
import { useData } from '@/context/data-context';
import {
  TALLY_ERP_MAPPINGS_UPDATED_EVENT,
  type TallyErpMapping,
} from '@/lib/tally-erp-bridge';

/** Load institution-wide (or branch-scoped) reconciliation links from Firestore-backed API. */
export function useTallyErpMappings(): TallyErpMapping[] {
  const { currentUser, currentUserProfile, currentBranchId } = useData();
  const [mappings, setMappings] = useState<TallyErpMapping[]>([]);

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
        const query = ['branch', 'branch_manager', 'principal'].includes(role) && currentBranchId
          ? `?branchId=${encodeURIComponent(currentBranchId)}`
          : '';
        const response = await fetch(`/api/accounting/tally-erp-reconciliation${query}`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
        const result = await response.json();
        if (!response.ok || !result.success) throw new Error(result.error || 'Could not load reconciliation links.');
        if (!cancelled) setMappings(Array.isArray(result.mappings) ? result.mappings : []);
      } catch (error) {
        console.error('[Tally ERP reconciliation] Failed to refresh shared links', error);
      }
    };
    const onUpdate = () => { void refresh(); };
    void refresh();
    window.addEventListener(TALLY_ERP_MAPPINGS_UPDATED_EVENT, onUpdate);
    window.addEventListener('storage', onUpdate);
    return () => {
      cancelled = true;
      window.removeEventListener(TALLY_ERP_MAPPINGS_UPDATED_EVENT, onUpdate);
      window.removeEventListener('storage', onUpdate);
    };
  }, [currentUser, currentUserProfile?.role, currentBranchId]);

  return mappings;
}
