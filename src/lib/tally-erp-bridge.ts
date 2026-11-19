import type { FinancialTransaction } from '@/lib/financial-integration';

export interface TallyErpMapping {
  id: string;
  tallyTransactionId: string;
  erpTransactionId: string;
  branchId: string;
  mappedAt: string;
  mappedBy?: string;
}

export const TALLY_ERP_MAPPINGS_STORAGE_KEY = 'sgpc_tally_erp_mappings_v1';
export const TALLY_ERP_MAPPINGS_UPDATED_EVENT = 'sgpc:tally-erp-mappings-updated';

export function getStoredTallyErpMappings(): TallyErpMapping[] {
  if (typeof window === 'undefined') return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(TALLY_ERP_MAPPINGS_STORAGE_KEY) || '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is TallyErpMapping =>
      Boolean(item && typeof item.tallyTransactionId === 'string' &&
        typeof item.erpTransactionId === 'string' && typeof item.branchId === 'string')
    );
  } catch {
    return [];
  }
}

export function saveStoredTallyErpMappings(mappings: TallyErpMapping[]): void {
  if (typeof window === 'undefined') return;
  // Enforce one-to-one links: one Tally voucher line and one ERP transaction per mapping.
  const tallyIds = new Set<string>();
  const erpIds = new Set<string>();
  const safe: TallyErpMapping[] = [];
  for (const mapping of mappings) {
    if (!mapping.tallyTransactionId || !mapping.erpTransactionId ||
        tallyIds.has(mapping.tallyTransactionId) || erpIds.has(mapping.erpTransactionId)) continue;
    tallyIds.add(mapping.tallyTransactionId);
    erpIds.add(mapping.erpTransactionId);
    safe.push(mapping);
  }
  try {
    localStorage.setItem(TALLY_ERP_MAPPINGS_STORAGE_KEY, JSON.stringify(safe));
    window.dispatchEvent(new CustomEvent(TALLY_ERP_MAPPINGS_UPDATED_EVENT));
  } catch (error) {
    console.error('[Tally ERP Bridge] Failed to persist reconciliation mappings', error);
  }
}

function normalizedReference(value?: string): string {
  return String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * Exact, high-confidence automatic match only. Requires same branch, date,
 * direction, amount and an identical voucher/reference number. Fuzzy matches
 * are suggestions for a human and never suppress a transaction automatically.
 */
export function getAutomaticTallyErpMatches(transactions: FinancialTransaction[]): Array<{
  tallyTransactionId: string;
  erpTransactionId: string;
}> {
  const tallyRows = transactions.filter(t =>
    t.source === 'day_book' && t.accountingSource === 'TALLY'
  );
  const erpRows = transactions.filter(t => t.source !== 'day_book');
  const usedErpIds = new Set<string>();
  const usedTallyIds = new Set<string>();
  const matches: Array<{ tallyTransactionId: string; erpTransactionId: string }> = [];

  for (const tally of tallyRows) {
    const tallyRefs = new Set([tally.referenceNo, tally.voucherNumber]
      .map(normalizedReference).filter(Boolean));
    if (!tallyRefs.size) continue;

    const candidates = erpRows.filter(erp => {
      if (usedErpIds.has(erp.id) || erp.branchId !== tally.branchId ||
          erp.date !== tally.date || erp.type !== tally.type ||
          Math.abs(Number(erp.amount) - Number(tally.amount)) > 0.01) return false;
      const erpRefs = [erp.referenceNo, erp.voucherNumber].map(normalizedReference).filter(Boolean);
      return erpRefs.some(ref => tallyRefs.has(ref));
    });

    // Ambiguous identical references are left for manual reconciliation.
    if (candidates.length === 1 && !usedTallyIds.has(tally.id)) {
      // Also reject a many-to-one ambiguity: another Tally row must not
      // silently suppress the same ERP transaction.
      const otherTallyRows = tallyRows.filter(other => other.id !== tally.id &&
        other.branchId === tally.branchId && other.date === tally.date &&
        other.type === tally.type && Math.abs(Number(other.amount) - Number(tally.amount)) <= 0.01 &&
        [other.referenceNo, other.voucherNumber].map(normalizedReference)
          .some(ref => ref && tallyRefs.has(ref)));
      if (otherTallyRows.length) continue;
      usedTallyIds.add(tally.id);
      usedErpIds.add(candidates[0].id);
      matches.push({ tallyTransactionId: tally.id, erpTransactionId: candidates[0].id });
    }
  }
  return matches;
}

/** Return only persisted links whose two source transactions still exist and agree on branch/type. */
export function getActiveTallyErpMappings(
  transactions: FinancialTransaction[],
  mappings: TallyErpMapping[]
): TallyErpMapping[] {
  const byId = new Map(transactions.map(t => [t.id, t]));
  const automatic = getAutomaticTallyErpMatches(transactions);
  const usedTallyIds = new Set<string>(automatic.map(match => match.tallyTransactionId));
  const usedErpIds = new Set<string>(automatic.map(match => match.erpTransactionId));
  return mappings.filter(mapping => {
    const tally = byId.get(mapping.tallyTransactionId);
    const erp = byId.get(mapping.erpTransactionId);
    if (!tally || !erp || tally.source !== 'day_book' || tally.accountingSource !== 'TALLY' ||
        erp.source === 'day_book' || tally.branchId !== erp.branchId ||
        tally.branchId !== mapping.branchId || tally.type !== erp.type ||
        tally.date !== erp.date ||
        !Number.isFinite(Number(tally.amount)) || !Number.isFinite(Number(erp.amount)) ||
        Math.abs(Number(tally.amount) - Number(erp.amount)) > 0.01 ||
        usedTallyIds.has(tally.id) || usedErpIds.has(erp.id)) return false;
    usedTallyIds.add(tally.id);
    usedErpIds.add(erp.id);
    return true;
  });
}

/** ERP rows linked to Tally are suppressed from totals; the Tally accounting row remains authoritative. */
export function getSuppressedErpTransactionIds(
  transactions: FinancialTransaction[],
  mappings: TallyErpMapping[]
): Set<string> {
  const ids = new Set<string>();
  getAutomaticTallyErpMatches(transactions).forEach(match => ids.add(match.erpTransactionId));
  getActiveTallyErpMappings(transactions, mappings).forEach(mapping => ids.add(mapping.erpTransactionId));
  return ids;
}
