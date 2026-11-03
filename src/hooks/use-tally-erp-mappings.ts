'use client';

import { useEffect, useState } from 'react';
import { useData } from '@/context/data-context';
import {
  TALLY_ERP_MAPPINGS_UPDATED_EVENT,
  getStoredTallyErpMappings,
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
        let sharedMappings: TallyErpMapping[] = [];
        let cursor = '';
        let pageCount = 0;
        do {
          const separator = query ? '&' : '?';
          const cursorQuery = cursor ? `${separator}cursor=${encodeURIComponent(cursor)}` : '';
          const response = await fetch(`/api/accounting/tally-erp-reconciliation${query}${cursorQuery}`, {
            headers: { Authorization: `Bearer ${token}` },
            cache: 'no-store',
          });
          const result = await response.json();
          if (!response.ok || !result.success) throw new Error(result.error || 'Could not load reconciliation links.');
          sharedMappings = sharedMappings.concat(Array.isArray(result.mappings) ? result.mappings : []);
          cursor = String(result.nextCursor || '');
          pageCount += 1;
          if (pageCount >= 100 && cursor) throw new Error('Reconciliation list exceeds the safe 50,000-row client limit. Narrow the branch scope.');
        } while (cursor);
        const canMigrateLegacy = ['admin', 'auditor', 'executive', 'secretary_education', 'assistant_director', 'head_office'].includes(role);
        const migrationKey = 'sgpc_tally_erp_mappings_migrated_v1';
        if (canMigrateLegacy && !localStorage.getItem(migrationKey)) {
          const legacyMappings = getStoredTallyErpMappings();
          let migratedAny = false;
          let migrationComplete = true;
          for (const legacy of legacyMappings) {
            if (sharedMappings.some(item =>
              item.branchId === legacy.branchId &&
              item.tallyTransactionId === legacy.tallyTransactionId &&
              item.erpTransactionId === legacy.erpTransactionId
            )) continue;
            const migrateResponse = await fetch('/api/accounting/tally-erp-reconciliation', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
              body: JSON.stringify({
                action: 'link',
                branchId: legacy.branchId,
                tallyTransactionId: legacy.tallyTransactionId,
                erpTransactionId: legacy.erpTransactionId,
              }),
            });
            const migrateResult = await migrateResponse.json();
            if (migrateResponse.ok && migrateResult.success) {
              migratedAny = true;
              if (migrateResult.mapping) sharedMappings.push(migrateResult.mapping);
            } else if (migrateResponse.status !== 409) {
              migrationComplete = false;
              console.warn('[Tally ERP reconciliation] Legacy mapping migration deferred:', migrateResult.error || migrateResponse.status);
            }
          }
          // Do not mark migration complete when a network/server failure left
          // legacy links behind. A future authenticated refresh can retry them.
          if (migrationComplete) localStorage.setItem(migrationKey, '1');
          if (migratedAny) window.dispatchEvent(new CustomEvent(TALLY_ERP_MAPPINGS_UPDATED_EVENT));
        }
        if (!cancelled) setMappings(sharedMappings);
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
