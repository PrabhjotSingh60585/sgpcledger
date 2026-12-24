/**
 * SGPC Ledger 5.1 – Phase 2: Financial Integrity, Integer Paise & 4-Event Semantics
 *
 * Enforces:
 * - Integer paise arithmetic (no binary float drift)
 * - 4 distinct financial events (Draft -> Order/Commitment -> Invoice/Asset -> Payment/Settlement)
 * - Atomic budget commitment reservation & release
 * - Canonical idempotent journal source identity & Tally-only / period-lock guards
 */

export type FinancialEventStage =
  | 'requisition_or_draft'
  | 'order_or_sanction'
  | 'goods_or_invoice_verified'
  | 'payment_or_receipt_confirmed';

export function toPaise(rupees: number): number {
  return Math.round(Number(rupees || 0) * 100);
}

export function fromPaise(paise: number): number {
  return Math.round(Number(paise || 0)) / 100;
}

export function sumPaise(values: number[]): number {
  return values.reduce((acc, v) => acc + toPaise(v), 0);
}

export interface EventSemanticsResult {
  reserveBudgetCommitment: boolean;
  recogniseExpenseOrAsset: boolean;
  moveCashOrBank: boolean;
}

/**
 * Distinguishes the four financial events so a draft or order never posts an expense,
 * and a verified payment never double-recognises an already accrued invoice expense.
 */
export function resolveFinancialEventSemantics(
  stage: FinancialEventStage,
  alreadyAccruedOnInvoice = false
): EventSemanticsResult {
  switch (stage) {
    case 'requisition_or_draft':
      return {
        reserveBudgetCommitment: false,
        recogniseExpenseOrAsset: false,
        moveCashOrBank: false,
      };
    case 'order_or_sanction':
      return {
        reserveBudgetCommitment: true,
        recogniseExpenseOrAsset: false,
        moveCashOrBank: false,
      };
    case 'goods_or_invoice_verified':
      return {
        reserveBudgetCommitment: false,
        recogniseExpenseOrAsset: true,
        moveCashOrBank: false,
      };
    case 'payment_or_receipt_confirmed':
      return {
        reserveBudgetCommitment: false,
        recogniseExpenseOrAsset: !alreadyAccruedOnInvoice,
        moveCashOrBank: true,
      };
  }
}

export interface BudgetHeadBalanceState {
  headId: string;
  approvedAllocationPaise: number;
  approvedRevisionsPaise: number;
  openCommitmentsPaise: number;
  recognisedActualsPaise: number;
}

export function getAvailableBudgetPaise(state: BudgetHeadBalanceState): number {
  return (
    state.approvedAllocationPaise +
    state.approvedRevisionsPaise -
    state.openCommitmentsPaise -
    state.recognisedActualsPaise
  );
}

export function reserveBudgetCommitment(
  state: BudgetHeadBalanceState,
  reserveRupees: number
): { ok: boolean; state: BudgetHeadBalanceState; error?: string } {
  const reqPaise = toPaise(reserveRupees);
  if (reqPaise <= 0) {
    return { ok: false, state, error: 'Commitment amount must be positive.' };
  }
  const available = getAvailableBudgetPaise(state);
  if (reqPaise > available) {
    return {
      ok: false,
      state,
      error: `Insufficient uncommitted budget: requested ₹${fromPaise(reqPaise)}, available ₹${fromPaise(available)}.`,
    };
  }
  return {
    ok: true,
    state: {
      ...state,
      openCommitmentsPaise: state.openCommitmentsPaise + reqPaise,
    },
  };
}

export function releaseBudgetCommitment(
  state: BudgetHeadBalanceState,
  releaseRupees: number,
  convertToActual = false
): BudgetHeadBalanceState {
  const relPaise = Math.min(state.openCommitmentsPaise, Math.max(0, toPaise(releaseRupees)));
  return {
    ...state,
    openCommitmentsPaise: state.openCommitmentsPaise - relPaise,
    recognisedActualsPaise: convertToActual
      ? state.recognisedActualsPaise + relPaise
      : state.recognisedActualsPaise,
  };
}

export function buildIdempotentPostingKey(params: {
  institutionId: string;
  financialYear: string;
  sourceModule: string;
  sourceId: string;
  stage: FinancialEventStage;
}): string {
  return [
    params.institutionId.trim(),
    params.financialYear.trim(),
    params.sourceModule.trim(),
    params.sourceId.trim(),
    params.stage,
  ].join('::');
}

export function validateCanonicalJournalPosting(params: {
  postingKey: string;
  existingPostingKeys: Set<string>;
  debitLinesRupees: number[];
  creditLinesRupees: number[];
  tallyOnlyMode: boolean;
  sourceOrigin: 'erp' | 'tally_import';
  periodLocked: boolean;
  isAdjustment?: boolean;
  adjustmentReason?: string;
}): { allowed: boolean; totalPaise: number; reason?: string } {
  if (params.existingPostingKeys.has(params.postingKey)) {
    return {
      allowed: false,
      totalPaise: 0,
      reason: `Duplicate posting blocked for idempotency key ${params.postingKey}.`,
    };
  }

  if (params.tallyOnlyMode && params.sourceOrigin === 'erp') {
    return {
      allowed: false,
      totalPaise: 0,
      reason: 'Tally-only mode is active; ERP-origin postings are blocked.',
    };
  }

  if (params.periodLocked && !(params.isAdjustment && params.adjustmentReason?.trim())) {
    return {
      allowed: false,
      totalPaise: 0,
      reason: 'Accounting period is locked; an authorised adjustment reason is required.',
    };
  }

  const drPaise = sumPaise(params.debitLinesRupees);
  const crPaise = sumPaise(params.creditLinesRupees);

  if (drPaise <= 0 || drPaise !== crPaise) {
    return {
      allowed: false,
      totalPaise: drPaise,
      reason: `Unbalanced journal in integer paise: Dr ${drPaise} != Cr ${crPaise}.`,
    };
  }

  return { allowed: true, totalPaise: drPaise };
}
