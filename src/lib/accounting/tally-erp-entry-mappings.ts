/**
 * Persisted Tally ⇄ ERP entry mappings.
 *
 * Each mapping records that an imported (Tally) entry and an ERP entry are the
 * same real transaction, so the reconciliation ledger counts it once. Stored in
 * localStorage for the current browser profile and broadcast to open tabs.
 */

import type { TallyErpEntryMapping } from '@/lib/accounting/tally-erp-entry-reconciliation';

export const TALLY_ERP_ENTRY_MAPPINGS_KEY = 'sgpc.tallyErpEntryMappings.v1';
export const TALLY_ERP_ENTRY_MAPPINGS_EVENT = 'sgpc:tally-erp-entry-mappings-updated';

function hasStorage(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

export function getEntryMappings(): TallyErpEntryMapping[] {
  if (!hasStorage()) return [];
  try {
    const raw = window.localStorage.getItem(TALLY_ERP_ENTRY_MAPPINGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is TallyErpEntryMapping =>
        Boolean(item) && typeof item.tallyKey === 'string' && typeof item.erpKey === 'string')
      .map(item => ({ tallyKey: item.tallyKey, erpKey: item.erpKey, createdAt: item.createdAt }));
  } catch {
    return [];
  }
}

export function saveEntryMappings(mappings: TallyErpEntryMapping[]): void {
  if (!hasStorage()) return;
  try {
    window.localStorage.setItem(TALLY_ERP_ENTRY_MAPPINGS_KEY, JSON.stringify(mappings));
    window.dispatchEvent(new Event(TALLY_ERP_ENTRY_MAPPINGS_EVENT));
  } catch {
    // Storage can be unavailable in private mode; the tab keeps its in-memory state.
  }
}

export function addEntryMapping(tallyKey: string, erpKey: string): TallyErpEntryMapping[] {
  const next = [
    ...getEntryMappings().filter(mapping => mapping.tallyKey !== tallyKey && mapping.erpKey !== erpKey),
    { tallyKey, erpKey, createdAt: new Date().toISOString() },
  ];
  saveEntryMappings(next);
  return next;
}

export function removeEntryMapping(tallyKey: string): TallyErpEntryMapping[] {
  const next = getEntryMappings().filter(mapping => mapping.tallyKey !== tallyKey);
  saveEntryMappings(next);
  return next;
}

export function subscribeEntryMappings(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(TALLY_ERP_ENTRY_MAPPINGS_EVENT, listener);
  window.addEventListener('storage', listener);
  return () => {
    window.removeEventListener(TALLY_ERP_ENTRY_MAPPINGS_EVENT, listener);
    window.removeEventListener('storage', listener);
  };
}
