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

/**
 * Finds the inventory store item that best matches a material description.
 * Exact normalised matches win; otherwise token overlap of at least 60% is accepted.
 */
export function findStoreItemByName(items: StoreItem[] = [], name: string): StoreItem | undefined {
  const target = normalizeStoreItemName(name);
  if (!target) return undefined;

  const exact = items.find(item => normalizeStoreItemName(item.name) === target);
  if (exact) return exact;

  const targetTokens = target.split(' ').filter(Boolean);
  if (!targetTokens.length) return undefined;

  const scored = items
    .map(item => {
      const tokens = normalizeStoreItemName(item.name).split(' ').filter(Boolean);
      if (!tokens.length) return { item, score: 0 };
      const shared = tokens.filter(token => targetTokens.includes(token)).length;
      return { item, score: shared / Math.max(tokens.length, targetTokens.length) };
    })
    .filter(candidate => candidate.score >= 0.6)
    .sort((a, b) => b.score - a.score);

  return scored[0]?.item;
}
