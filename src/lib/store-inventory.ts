import type { StoreItem } from './types';

/**
 * Normalises item names so OCR text and store master names can be compared
 * without punctuation, casing or spacing noise.
 */
export function normalizeStoreItemName(value: string): string {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export interface StoreItemMatchProposal {
  item: StoreItem;
  score: number;
  matchType: 'exact' | 'fuzzy_proposal';
  autoConfirmable: boolean;
}

/**
 * Proposes store item candidates for a material description.
 * Exact normalised matches are auto-confirmable; fuzzy token-overlap matches
 * are marked `autoConfirmable: false` so they never silently confirm asset identity.
 */
export function proposeStoreItemMatches(
  items: StoreItem[] = [],
  name: string
): StoreItemMatchProposal[] {
  const target = normalizeStoreItemName(name);
  if (!target) return [];

  const exactMatches = items
    .filter(item => normalizeStoreItemName(item.name) === target)
    .map(item => ({
      item,
      score: 1,
      matchType: 'exact' as const,
      autoConfirmable: true,
    }));
  if (exactMatches.length > 0) return exactMatches;

  const targetTokens = target.split(' ').filter(Boolean);
  if (!targetTokens.length) return [];

  return items
    .map(item => {
      const tokens = normalizeStoreItemName(item.name).split(' ').filter(Boolean);
      if (!tokens.length) return { item, score: 0 };
      const shared = tokens.filter(token => targetTokens.includes(token)).length;
      return { item, score: shared / Math.max(tokens.length, targetTokens.length) };
    })
    .filter(candidate => candidate.score >= 0.6)
    .sort((a, b) => b.score - a.score)
    .map(candidate => ({
      item: candidate.item,
      score: candidate.score,
      matchType: 'fuzzy_proposal' as const,
      autoConfirmable: false,
    }));
}

/**
 * Finds the inventory store item that best matches a material description.
 * Exact normalised matches win; otherwise token overlap of at least 60% is accepted as proposal.
 */
export function findStoreItemByName(items: StoreItem[] = [], name: string): StoreItem | undefined {
  return proposeStoreItemMatches(items, name)[0]?.item;
}
