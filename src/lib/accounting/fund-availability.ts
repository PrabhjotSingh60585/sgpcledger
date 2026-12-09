/**
 * Fund availability: one institution-level answer to "how much money is really
 * available?" after open commitments, unpaid salary, vendor payables, other
 * liabilities and restricted grant money.
 *
 * The existing modules each compute their own slice:
 *   - budget heads  -> budget-analytics.ts / finance-integrity-v5.ts
 *   - grants        -> grant-financial-engine.ts
 *   - bank accounts -> tally-advance-service.ts
 * This file does not repeat that work. It takes their figures as inputs and uses
 * the same integer-paise helpers, so the total cannot drift from the parts.
 *
 * Two different ideas stay separate:
 *   - A MISSING input is never treated as zero. `available` becomes null and the
 *     name is returned, so the interface can show "unavailable".
 *   - An EXCLUDED input is a scope decision by the screen. It is left out of the
 *     sum and reported in `excluded`, so the screen must show what it left out.
 */

import { toPaise, fromPaise } from './finance-integrity-v5';

export interface FundAvailabilityInput {
  /** Verified bank balances from active operational accounts. */
  bankBalance: number | null;
  /** Verified cash in hand. */
  cashInHand: number | null;
  /** Open purchase orders and sanctioned but unspent commitments. */
  pendingCommitments: number | null;
  /** Approved but unpaid salary liability. */
  salaryPayable: number | null;
  /** Recognised vendor bills that are not paid yet. */
  vendorPayable: number | null;
  /** Refunds, statutory dues and other approved liabilities. */
  otherLiabilities: number | null;
  /** Unspent restricted grant money. Not available for general spending. */
  restrictedGrantBalance: number | null;
}

export type AvailabilityKind = 'asset' | 'liability' | 'restricted';

export interface AvailabilityLine {
  id: keyof FundAvailabilityInput;
  label: string;
  kind: AvailabilityKind;
  amount: number | null;
  supplied: boolean;
  excluded: boolean;
}

export interface FundAvailability {
  /** True only when every input that is not excluded is supplied. */
  ready: boolean;
  /** Null unless ready. Never a guess. */
  available: number | null;
  /** Figure from the supplied inputs only. Not a final available balance. */
  partialAvailable: number;
  grossLiquid: number | null;
  totalDeductions: number | null;
  restricted: number | null;
  lines: AvailabilityLine[];
  missingInputs: string[];
  /** Inputs this screen left out on purpose. Show them to the user. */
  excluded: string[];
  warnings: string[];
  formula: string;
}

export interface FundAvailabilityOptions {
  /** Inputs outside this figure. They are not missing and are not subtracted. */
  exclude?: Array<keyof FundAvailabilityInput>;
}

export const FUND_AVAILABILITY_FORMULA =
  'Bank balance + Cash in hand − Pending commitments − Salary payable − Vendor payable − Other liabilities − Restricted grant balance';

const LINE_LABELS: Record<keyof FundAvailabilityInput, { label: string; kind: AvailabilityKind }> = {
  bankBalance: { label: 'Bank balance', kind: 'asset' },
  cashInHand: { label: 'Cash in hand', kind: 'asset' },
  pendingCommitments: { label: 'Pending commitments', kind: 'liability' },
  salaryPayable: { label: 'Salary payable', kind: 'liability' },
  vendorPayable: { label: 'Vendor payable', kind: 'liability' },
  otherLiabilities: { label: 'Other liabilities', kind: 'liability' },
  restrictedGrantBalance: { label: 'Restricted grant balance', kind: 'restricted' },
};

const INPUT_KEYS = Object.keys(LINE_LABELS) as Array<keyof FundAvailabilityInput>;

/** A supplied figure in paise, or null when the caller did not supply it. */
function suppliedPaise(value: number | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return toPaise(value);
}

function sumPaise(values: Array<number | null>): number | null {
  if (values.some((value) => value === null)) return null;
  return (values as number[]).reduce((total, value) => total + value, 0);
}

export function computeFundAvailability(
  input: FundAvailabilityInput,
  options: FundAvailabilityOptions = {}
): FundAvailability {
  const excludedKeys = new Set<keyof FundAvailabilityInput>(options.exclude ?? []);
  /** Paise for one input. An excluded input contributes nothing. */
  const paiseFor = (id: keyof FundAvailabilityInput): number | null =>
    excludedKeys.has(id) ? 0 : suppliedPaise(input[id]);

  const lines: AvailabilityLine[] = INPUT_KEYS.map((id) => {
    const paise = suppliedPaise(input[id]);
    return {
      id,
      label: LINE_LABELS[id].label,
      kind: LINE_LABELS[id].kind,
      amount: paise === null ? null : fromPaise(paise),
      supplied: paise !== null,
      excluded: excludedKeys.has(id),
    };
  });

  const missingInputs = lines.filter((line) => !line.supplied && !line.excluded).map((line) => line.label);
  const excluded = lines.filter((line) => line.excluded).map((line) => line.label);

  const grossLiquidPaise = sumPaise([paiseFor('bankBalance'), paiseFor('cashInHand')]);
  const totalDeductionsPaise = sumPaise([
    paiseFor('pendingCommitments'),
    paiseFor('salaryPayable'),
    paiseFor('vendorPayable'),
    paiseFor('otherLiabilities'),
  ]);
  const restrictedPaise = paiseFor('restrictedGrantBalance');

  const ready = missingInputs.length === 0;
  const availablePaise =
    ready && grossLiquidPaise !== null && totalDeductionsPaise !== null && restrictedPaise !== null
      ? grossLiquidPaise - totalDeductionsPaise - restrictedPaise
      : null;

  const suppliedDeductionsPaise =
    (paiseFor('pendingCommitments') ?? 0) +
    (paiseFor('salaryPayable') ?? 0) +
    (paiseFor('vendorPayable') ?? 0) +
    (paiseFor('otherLiabilities') ?? 0);
  const partialPaise =
    (paiseFor('bankBalance') ?? 0) + (paiseFor('cashInHand') ?? 0) - suppliedDeductionsPaise - (restrictedPaise ?? 0);

  const warnings: string[] = [];
  if (!ready) {
    warnings.push(`Unavailable: ${missingInputs.length} input${missingInputs.length === 1 ? '' : 's'} not supplied (${missingInputs.join(', ')}).`);
  }
  if (availablePaise !== null && availablePaise < 0) {
    warnings.push(`Spending is over-committed by ${formatAvailability(fromPaise(Math.abs(availablePaise)))}.`);
  }
  if (restrictedPaise !== null && restrictedPaise > 0 && grossLiquidPaise !== null && restrictedPaise > grossLiquidPaise) {
    warnings.push('Restricted grant money is more than the bank and cash balance. Check the grant registers.');
  }

  return {
    ready,
    available: availablePaise === null ? null : fromPaise(availablePaise),
    partialAvailable: fromPaise(partialPaise),
    grossLiquid: grossLiquidPaise === null ? null : fromPaise(grossLiquidPaise),
    totalDeductions: totalDeductionsPaise === null ? null : fromPaise(totalDeductionsPaise),
    restricted: restrictedPaise === null ? null : fromPaise(restrictedPaise),
    lines,
    missingInputs,
    excluded,
    warnings,
    formula: FUND_AVAILABILITY_FORMULA,
  };
}

/** Rupee text, or "Unavailable" when the figure is unknown. */
export function formatAvailability(amount: number | null): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return 'Unavailable';
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(amount);
}
