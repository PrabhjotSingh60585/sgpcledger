/**
 * SGPC Ledger — AI cost engine (plan AI-11).
 *
 * All money is held as integer micro units of one currency (1 unit = 1_000_000
 * micro). Sums and multiplications are done in integer space where possible and
 * rounded once, at the documented boundary, so repeated report runs never drift.
 *
 * The engine never turns an unknown price into zero. When a rate line or rate
 * card is missing, the affected amount is reported as unpriced and the total is
 * marked `unknown`, or `partial` when some dimensions are priced.
 */

export type CostStatus = 'measured' | 'estimated' | 'partial' | 'unknown' | 'pending';

export interface MeterQuantity {
  /** Billing dimension, for example `input_tokens` or `audio_seconds`. */
  dimension: string;
  /** Non-negative quantity. Fractional units are allowed (minutes, seconds). */
  quantity: number;
  /** Where the number came from. */
  measurement: 'measured' | 'estimated';
}

export interface RateLine {
  dimension: string;
  pricePerUnitMicro: number;
}

export interface RateCardSnapshot {
  id: string;
  provider: string;
  modelId: string;
  currency: string;
  version: number;
  effectiveFrom: string;
  effectiveTo: string | null;
  lines: RateLine[];
}

export interface CostBreakdownLine {
  dimension: string;
  quantity: number;
  pricePerUnitMicro: number;
  microUnits: number;
  measurement: 'measured' | 'estimated';
}

export interface CostEstimate {
  status: CostStatus;
  currency: string | null;
  /** Total of priced lines only. Zero with status `unknown` means "not known", not "free". */
  microUnits: number;
  lines: CostBreakdownLine[];
  unpricedDimensions: string[];
  rateCardId: string | null;
  rateCardVersion: number | null;
}

function isFiniteNonNegative(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function toMicroInteger(value: number): number {
  // Round half up once, at the boundary, then keep integer micro units.
  return Math.round(value + Number.EPSILON);
}

/** Throws on a malformed rate card instead of silently pricing at zero. */
export function assertRateCard(card: RateCardSnapshot): void {
  if (!card.id || !card.provider || !card.modelId) throw new Error('Rate card needs id, provider and model');
  if (!/^[A-Z]{3}$/.test(card.currency)) throw new Error(`Rate card currency must be a 3-letter code: ${card.currency}`);
  if (!Number.isInteger(card.version) || card.version < 1) throw new Error('Rate card version must be a positive integer');
  if (Number.isNaN(Date.parse(card.effectiveFrom))) throw new Error('Rate card effectiveFrom must be a date');
  if (card.effectiveTo !== null && Number.isNaN(Date.parse(card.effectiveTo))) {
    throw new Error('Rate card effectiveTo must be a date or null');
  }
  const seen = new Set<string>();
  for (const line of card.lines) {
    if (!line.dimension) throw new Error('Rate line needs a dimension');
    if (seen.has(line.dimension)) throw new Error(`Duplicate rate line for ${line.dimension}`);
    seen.add(line.dimension);
    if (!isFiniteNonNegative(line.pricePerUnitMicro)) throw new Error(`Invalid price for ${line.dimension}`);
  }
}

/**
 * Pick the rate card that applied to one invocation.
 *
 * Overlap is resolved by the highest version, so re-pricing a period is an
 * explicit new version. A missing card returns null; the caller must then show
 * unknown cost and never invent a price.
 */
export function selectRateCard(
  cards: RateCardSnapshot[],
  query: { provider: string; modelId: string; at: string }
): RateCardSnapshot | null {
  const at = Date.parse(query.at);
  if (Number.isNaN(at)) throw new Error('Invocation time must be a valid date');
  const candidates = cards.filter((card) => {
    if (card.provider !== query.provider || card.modelId !== query.modelId) return false;
    const from = Date.parse(card.effectiveFrom);
    const to = card.effectiveTo === null ? Number.POSITIVE_INFINITY : Date.parse(card.effectiveTo);
    return from <= at && at < to;
  });
  if (candidates.length === 0) return null;
  return candidates.sort((a, b) => b.version - a.version)[0];
}

export interface CostEstimateInput {
  quantities: MeterQuantity[];
  rateCard: RateCardSnapshot | null;
  /** Credits and discounts are capped at the priced charge and never count twice. */
  creditsMicro?: number;
  /** Extra known fees (platform fee, tool fee) added after the inference charge. */
  additionalFeesMicro?: number;
}

/** Estimated gross inference charge for one invocation, before credits. */
export function estimateInvocationCost(input: CostEstimateInput): CostEstimate {
  const { quantities, rateCard } = input;
  const seen = new Set<string>();
  for (const item of quantities) {
    if (!item.dimension) throw new Error('Meter quantity needs a dimension');
    if (!isFiniteNonNegative(item.quantity)) throw new Error(`Invalid quantity for ${item.dimension}: ${item.quantity}`);
    if (seen.has(item.dimension)) throw new Error(`Dimension counted twice: ${item.dimension}`);
    seen.add(item.dimension);
  }

  if (!rateCard) {
    return {
      status: 'unknown',
      currency: null,
      microUnits: 0,
      lines: [],
      unpricedDimensions: quantities.map((q) => q.dimension),
      rateCardId: null,
      rateCardVersion: null,
    };
  }
  assertRateCard(rateCard);

  const prices = new Map(rateCard.lines.map((line) => [line.dimension, line.pricePerUnitMicro]));
  const lines: CostBreakdownLine[] = [];
  const unpricedDimensions: string[] = [];
  let total = 0;

  for (const item of quantities) {
    const price = prices.get(item.dimension);
    if (price === undefined) {
      unpricedDimensions.push(item.dimension);
      continue;
    }
    const microUnits = toMicroInteger(item.quantity * price);
    total += microUnits;
    lines.push({
      dimension: item.dimension,
      quantity: item.quantity,
      pricePerUnitMicro: price,
      microUnits,
      measurement: item.measurement,
    });
  }

  const fees = isFiniteNonNegative(input.additionalFeesMicro) ? Math.round(input.additionalFeesMicro) : 0;
  total += fees;

  const credits = isFiniteNonNegative(input.creditsMicro) ? Math.round(input.creditsMicro) : 0;
  if (credits > total) {
    throw new Error('Credit exceeds the charge; unused credit must not be deducted here');
  }
  total -= credits;

  const status: CostStatus = unpricedDimensions.length === 0 ? 'estimated' : lines.length === 0 ? 'unknown' : 'partial';

  return {
    status,
    currency: rateCard.currency,
    microUnits: total,
    lines,
    unpricedDimensions,
    rateCardId: rateCard.id,
    rateCardVersion: rateCard.version,
  };
}

/**
 * Add measured provider data to an estimate. A reconciled (invoice) amount wins
 * for the period, but is kept in its own field so reports can separate measured
 * spend from estimates.
 */
export function applyReconciledAmount(
  estimate: CostEstimate,
  reconciled: { microUnits: number; currency: string } | null
): CostEstimate {
  if (!reconciled) return estimate;
  if (!isFiniteNonNegative(reconciled.microUnits)) throw new Error('Reconciled amount must be non-negative');
  if (estimate.currency && estimate.currency !== reconciled.currency) {
    throw new Error('Reconciled currency differs from the rate card currency; keep both and convert explicitly');
  }
  return { ...estimate, status: 'measured', currency: reconciled.currency, microUnits: Math.round(reconciled.microUnits) };
}

export interface FxConversion {
  /** Rate in micro units of INR per 1 unit of source currency, for example 83.12 INR => 83_120_000. */
  inrPerUnitMicro: number;
  source: string;
  date: string;
}

/** Convert a foreign amount to INR micro units with a recorded, dated FX source. */
export function convertToInr(amountMicro: number, fx: FxConversion): { microUnits: number; fx: FxConversion } {
  if (!isFiniteNonNegative(amountMicro)) throw new Error('Amount must be non-negative');
  if (!isFiniteNonNegative(fx.inrPerUnitMicro) || fx.inrPerUnitMicro === 0) throw new Error('FX rate must be positive');
  if (!fx.source) throw new Error('FX source is required');
  if (Number.isNaN(Date.parse(fx.date))) throw new Error('FX date must be valid');
  return {
    microUnits: toMicroInteger((amountMicro * fx.inrPerUnitMicro) / 1_000_000),
    fx,
  };
}

export interface SavingsRecord {
  /** Comparable baseline cost and the cost actually incurred, same currency. */
  baselineMicro: number;
  selectedMicro: number;
  currency: string;
  method: 'routing' | 'cache' | 'free_tier' | 'local' | 'staff_time';
  /** Every amount already counted by another savings record, to prevent double counting. */
  alreadyCountedMicro?: number;
  qualityComparable: boolean;
}

/**
 * Signed cost avoidance. A higher-cost selection returns a negative value, so a
 * report can show a loss. Non-comparable quality yields no claim at all.
 */
export function computeSavings(record: SavingsRecord): { microUnits: number; claimable: boolean; currency: string } {
  if (!isFiniteNonNegative(record.baselineMicro) || !isFiniteNonNegative(record.selectedMicro)) {
    throw new Error('Savings amounts must be non-negative');
  }
  if (!record.qualityComparable) return { microUnits: 0, claimable: false, currency: record.currency };
  const already = isFiniteNonNegative(record.alreadyCountedMicro) ? Math.round(record.alreadyCountedMicro) : 0;
  return {
    microUnits: Math.round(record.baselineMicro - record.selectedMicro - already),
    claimable: true,
    currency: record.currency,
  };
}

/** Cost per successful task. No successes means not applicable, never zero. */
export function costPerSuccessfulTask(totalMicro: number, successfulTasks: number): number | null {
  if (!isFiniteNonNegative(totalMicro) || !Number.isInteger(successfulTasks) || successfulTasks < 0) return null;
  if (successfulTasks === 0) return null;
  return Math.round(totalMicro / successfulTasks);
}

/** Apply the contracted volume, batch or commitment tier that matched one invocation. */
export function effectiveUnitPrice(card: RateCardSnapshot, dimension: string, tierMultiplierMicro = 1_000_000): number | null {
  const line = card.lines.find((item) => item.dimension === dimension);
  if (!line) return null;
  if (!isFiniteNonNegative(tierMultiplierMicro) || tierMultiplierMicro === 0) throw new Error('Tier multiplier must be positive');
  return toMicroInteger((line.pricePerUnitMicro * tierMultiplierMicro) / 1_000_000);
}

/** Format micro units for display without losing the sign. */
export function formatMicro(microUnits: number, currency: string): string {
  if (!Number.isFinite(microUnits)) return 'N/A';
  const value = microUnits / 1_000_000;
  return `${currency} ${value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 6 })}`;
}
