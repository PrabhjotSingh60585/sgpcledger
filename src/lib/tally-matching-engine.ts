'use client';

import type { ErpTargetType } from './tally-account-identity-service';

/**
 * Deterministic Tally → ERP matching ladder (Phase 3 of the mapping plan).
 * Order of evidence: exact name → alias → normalised tokens → fuzzy similarity,
 * always with a visible score so a reviewer can see why a ledger was suggested.
 */

export type MatchCandidate = {
  key: string;
  targetType: ErpTargetType;
  targetName: string;
  targetCode?: string;
  aliases?: string[];
  /** ERP category (asset/liability/income/expense) used to break ties. */
  category?: string;
  tallyGroupHint?: string;
};

export type MatchType = 'exact' | 'alias' | 'token' | 'fuzzy';

export type MatchResult = {
  candidate: MatchCandidate;
  score: number;
  matchType: MatchType;
  reason: string;
};

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'of', 'for', 'to', 'on', 'in', 'at', 'by', 'with',
  'ac', 'a/c', 'exp', 'expense', 'expenses', 'account', 'accounts', 'ledger', 'head',
  'dr', 'cr', 'general', 'misc', 'others',
]);

export function normalizeLedgerName(value: unknown): string {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[₹]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function ledgerTokens(value: unknown): string[] {
  return normalizeLedgerName(value)
    .split(' ')
    .filter(token => token.length > 1 && !STOP_WORDS.has(token));
}

/** Sørensen–Dice coefficient over character bigrams. */
export function diceSimilarity(a: string, b: string): number {
  const left = normalizeLedgerName(a).replace(/\s+/g, '');
  const right = normalizeLedgerName(b).replace(/\s+/g, '');
  if (!left || !right) return 0;
  if (left === right) return 1;
  if (left.length < 2 || right.length < 2) return 0;
  const bigrams = new Map<string, number>();
  for (let index = 0; index < left.length - 1; index += 1) {
    const gram = left.slice(index, index + 2);
    bigrams.set(gram, (bigrams.get(gram) || 0) + 1);
  }
  let hits = 0;
  for (let index = 0; index < right.length - 1; index += 1) {
    const gram = right.slice(index, index + 2);
    const remaining = bigrams.get(gram) || 0;
    if (remaining > 0) {
      bigrams.set(gram, remaining - 1);
      hits += 1;
    }
  }
  return (2 * hits) / (left.length - 1 + right.length - 1);
}

export function tokenOverlap(a: string, b: string): number {
  const left = ledgerTokens(a);
  const right = ledgerTokens(b);
  if (!left.length || !right.length) return 0;
  const matched = left.filter(token => right.includes(token)).length;
  return matched / Math.max(left.length, right.length);
}

export function scoreCandidate(ledgerName: string, candidate: MatchCandidate): { score: number; matchType: MatchType; matchedOn: string } {
  const ledgerNorm = normalizeLedgerName(ledgerName);
  if (!ledgerNorm) return { score: 0, matchType: 'fuzzy', matchedOn: '' };

  const names: Array<{ value: string; isAlias: boolean }> = [
    { value: candidate.targetName, isAlias: false },
    { value: candidate.targetCode || '', isAlias: false },
    ...(candidate.aliases || []).map(alias => ({ value: alias, isAlias: true })),
  ].filter(entry => Boolean(entry.value));

  let best: { score: number; matchType: MatchType; matchedOn: string } = { score: 0, matchType: 'fuzzy', matchedOn: '' };

  for (const entry of names) {
    const norm = normalizeLedgerName(entry.value);
    if (!norm) continue;
    if (norm === ledgerNorm) {
      const matchType: MatchType = entry.isAlias ? 'alias' : 'exact';
      const score = entry.isAlias ? 0.98 : 1;
      if (score > best.score) best = { score, matchType, matchedOn: entry.value };
      continue;
    }
    const overlap = tokenOverlap(ledgerName, entry.value);
    if (overlap >= 0.66) {
      const score = 0.7 + overlap * 0.2;
      if (score > best.score) best = { score, matchType: 'token', matchedOn: entry.value };
      continue;
    }
    const similarity = diceSimilarity(ledgerName, entry.value);
    if (similarity > best.score) {
      best = { score: similarity * 0.9, matchType: 'fuzzy', matchedOn: entry.value };
    }
  }

  // A matching Tally group is weak evidence on its own: it only nudges a close call.
  if (candidate.tallyGroupHint && best.score > 0.45 && best.score < 0.75) {
    const sameGroup = normalizeLedgerName(candidate.tallyGroupHint) === normalizeLedgerName(candidate.category || '');
    if (sameGroup) best = { ...best, score: Math.min(0.95, best.score + 0.05) };
  }

  return best;
}

export function matchLedgerToCandidates(
  ledgerName: string,
  candidates: MatchCandidate[],
  options: { threshold?: number; sameCategoryOnly?: string } = {}
): MatchResult | null {
  const threshold = options.threshold ?? 0.62;
  let best: MatchResult | null = null;

  for (const candidate of candidates) {
    if (options.sameCategoryOnly && normalizeLedgerName(candidate.category) !== normalizeLedgerName(options.sameCategoryOnly)) {
      continue;
    }
    const scored = scoreCandidate(ledgerName, candidate);
    if (!best || scored.score > best.score) {
      best = {
        candidate,
        score: Number(scored.score.toFixed(3)),
        matchType: scored.matchType,
        reason: scored.matchType === 'exact'
          ? `Exact name match on “${scored.matchedOn}”`
          : scored.matchType === 'alias'
            ? `Known Tally alias “${scored.matchedOn}”`
            : scored.matchType === 'token'
              ? `Shared words with “${scored.matchedOn}”`
              : `${Math.round(scored.score * 100)}% name similarity to “${scored.matchedOn}”`,
      };
    }
  }

  if (!best || best.score < threshold) return null;
  return best;
}

export type SplitAllocation = { targetId: string; targetName?: string; percent?: number; amount?: number };

/** A Tally ledger may be split across ERP heads — the split must reconcile exactly. */
export function validateSplitAllocation(
  ledgerAmount: number,
  lines: SplitAllocation[]
): { ok: boolean; error?: string; total?: number } {
  const usable = (lines || []).filter(line => String(line.targetId || '').trim());
  if (usable.length < 2) return { ok: false, error: 'A split needs at least two ERP targets.' };

  const withAmounts = usable.filter(line => line.amount !== undefined && line.amount !== null && Number.isFinite(Number(line.amount)));
  if (withAmounts.length === usable.length) {
    const total = Math.round(usable.reduce((sum, line) => sum + Number(line.amount || 0), 0) * 100) / 100;
    const expected = Math.round((Number(ledgerAmount) || 0) * 100) / 100;
    if (expected && Math.abs(total - expected) > 0.01) {
      return { ok: false, error: `Split amounts total ₹${total.toFixed(2)} but the ledger balance is ₹${expected.toFixed(2)}.`, total };
    }
    return { ok: true, total };
  }

  const percentTotal = Math.round(usable.reduce((sum, line) => sum + Number(line.percent || 0), 0) * 100) / 100;
  if (Math.abs(percentTotal - 100) > 0.01) {
    return { ok: false, error: `Split percentages must total 100% (currently ${percentTotal}%).`, total: percentTotal };
  }
  return { ok: true, total: percentTotal };
}

export function roundToPaise(value: number): number {
  return Math.round((Number(value) || 0) * 100) / 100;
}
