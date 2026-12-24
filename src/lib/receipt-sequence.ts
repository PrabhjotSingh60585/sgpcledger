/**
 * SGPC Ledger — Sequential Cash Receipt Numbering & Hardcopy Receipt Book Calibration
 * ────────────────────────────────────────────────────────────────────────────────────
 * Enforces starting Cash Fee Collections from an administrator/cashier-verified hardcopy
 * receipt book calibration:
 *   1. Photos + Receipt Nos. of the previous 3 used hardcopy receipts
 *   2. Photo + Receipt No. of the first empty (blank) hardcopy receipt
 * The empty receipt number becomes the first Cash receipt issued; every subsequent receipt
 * auto-increments sequentially (never reusing issued or cancelled receipt numbers).
 */

import type { StudentReceipt } from '@/lib/types';

export interface HardcopyReceiptSeed {
  receiptNo: string;
  photoDataUrl: string;
  fileName?: string;
  capturedAt?: string;
}

export interface CashReceiptBookCalibration {
  id: string;
  branchId: string;
  seriesPrefix?: string;
  previousReceipts: [HardcopyReceiptSeed, HardcopyReceiptSeed, HardcopyReceiptSeed];
  emptyFirstReceipt: HardcopyReceiptSeed;
  calibratedAt: string;
  calibratedBy: string;
  calibratedByName?: string;
  status: 'active' | 'archived';
}

export interface ParsedReceiptToken {
  raw: string;
  prefix: string;
  numeric: number | null;
  padLength: number;
}

export function parseReceiptToken(rawInput: unknown): ParsedReceiptToken {
  const raw = String(rawInput ?? '').trim();
  if (!raw) {
    return { raw: '', prefix: '', numeric: null, padLength: 0 };
  }
  const pureDigits = /^(\d+)$/.exec(raw);
  if (pureDigits) {
    return {
      raw,
      prefix: '',
      numeric: Number(pureDigits[1]),
      padLength: pureDigits[1].length,
    };
  }
  const trailing = /^(.*?)(\d+)$/.exec(raw);
  if (trailing) {
    return {
      raw,
      prefix: trailing[1],
      numeric: Number(trailing[2]),
      padLength: trailing[2].length,
    };
  }
  return { raw, prefix: raw, numeric: null, padLength: 0 };
}

export function formatSequentialReceiptNo(prefix: string, numeric: number, padLength: number): string {
  const safeNum = Math.max(0, Math.floor(numeric));
  const numStr = padLength > 0 ? String(safeNum).padStart(padLength, '0') : String(safeNum);
  return `${prefix}${numStr}`;
}

export interface ReceiptBookValidationResult {
  valid: boolean;
  error?: string;
  warning?: string;
  parsedEmpty?: ParsedReceiptToken;
}

export function validateReceiptBookCalibration(params: {
  previousReceipts: Array<Partial<HardcopyReceiptSeed>>;
  emptyFirstReceipt: Partial<HardcopyReceiptSeed>;
  existingBranchReceipts?: StudentReceipt[];
  branchId?: string;
}): ReceiptBookValidationResult {
  const { previousReceipts = [], emptyFirstReceipt = {}, existingBranchReceipts = [], branchId } = params;

  const emptyNo = String(emptyFirstReceipt?.receiptNo || '').trim();
  if (!emptyNo) {
    return { valid: false, error: 'Enter the starting receipt number to enable auto-sequencing.' };
  }

  const parsedEmpty = parseReceiptToken(emptyNo);
  if (parsedEmpty.numeric === null) {
    return {
      valid: false,
      error: 'The starting receipt number must end with digits (e.g. 10104 or REC-10104) so the system can auto-generate the next receipts sequentially.',
    };
  }

  // Optional previous receipts: validate only any entries the user chose to provide.
  const providedPrev = previousReceipts.filter((r) => String(r?.receiptNo || '').trim().length > 0);
  const allNos = [
    ...providedPrev.map((r) => String(r.receiptNo || '').trim().toUpperCase()),
    emptyNo.toUpperCase(),
  ];
  if (new Set(allNos).size !== allNos.length) {
    return {
      valid: false,
      error: 'Provided previous receipt numbers and the starting receipt number must all be distinct.',
    };
  }

  // Check ordering relative to any numeric previous receipts provided
  const prevParsed = providedPrev.map((r) => parseReceiptToken(r.receiptNo));
  let maxPrevNumeric: number | null = null;
  for (let i = 0; i < prevParsed.length; i++) {
    const p = prevParsed[i];
    if (p.numeric !== null && p.prefix.toUpperCase() === parsedEmpty.prefix.toUpperCase()) {
      if (p.numeric >= parsedEmpty.numeric) {
        return {
          valid: false,
          error: `Empty First Receipt (${emptyNo}) must be greater than Previous Receipt #${i + 1} (${p.raw}).`,
        };
      }
      if (maxPrevNumeric === null || p.numeric > maxPrevNumeric) {
        maxPrevNumeric = p.numeric;
      }
    }
  }

  // Prevent starting on a number already used in the same branch (including cancelled receipts)
  const targetBranch = String(branchId || '').trim();
  const alreadyIssued = existingBranchReceipts.find((r) => {
    if (targetBranch && r.branchId && r.branchId !== targetBranch) return false;
    return String(r.receiptNo || r.receiptNumber || '').trim().toUpperCase() === emptyNo.toUpperCase();
  });
  if (alreadyIssued) {
    return {
      valid: false,
      error: `Receipt number ${emptyNo} is already recorded in ledger history (status: ${alreadyIssued.status || 'Paid'}). Please use the next unused blank receipt.`,
    };
  }

  let warning: string | undefined;
  if (maxPrevNumeric !== null && parsedEmpty.numeric !== maxPrevNumeric + 1) {
    warning = `Notice: Previous highest uploaded receipt ends at ${maxPrevNumeric}, while empty receipt starts at ${parsedEmpty.numeric}.`;
  }

  return { valid: true, warning, parsedEmpty };
}

export interface NextCashReceiptResult {
  ready: boolean;
  nextReceiptNo: string;
  nextNumeric: number | null;
  startReceiptNo: string;
  issuedInSequenceCount: number;
  reason?: string;
}

/**
 * Computes the next sequential cash receipt number.
 * - First cash collection receives `calibration.emptyFirstReceipt.receiptNo`.
 * - Subsequent receipts auto-increment from the maximum issued number (including Cancelled receipts,
 *   so cancelled hardcopy receipt numbers are never reused).
 */
export function getNextSequentialCashReceiptNumber(params: {
  calibration: CashReceiptBookCalibration | null | undefined;
  branchReceipts: StudentReceipt[];
  branchId?: string;
}): NextCashReceiptResult {
  const { calibration, branchReceipts = [], branchId } = params;
  if (!calibration || calibration.status !== 'active' || !calibration.emptyFirstReceipt?.receiptNo) {
    return {
      ready: false,
      nextReceiptNo: '',
      nextNumeric: null,
      startReceiptNo: '',
      issuedInSequenceCount: 0,
      reason: 'Optional: set a starting receipt number to auto-increment Cash receipts.',
    };
  }

  const startParsed = parseReceiptToken(calibration.emptyFirstReceipt.receiptNo);
  if (startParsed.numeric === null) {
    return {
      ready: false,
      nextReceiptNo: '',
      nextNumeric: null,
      startReceiptNo: calibration.emptyFirstReceipt.receiptNo,
      issuedInSequenceCount: 0,
      reason: 'Active calibration empty receipt number is missing numeric sequence.',
    };
  }

  const scopeBranch = String(branchId || calibration.branchId || '').trim();
  const normalizedPrefix = startParsed.prefix.toUpperCase();
  let maxIssuedNumeric: number | null = null;
  let issuedCount = 0;

  for (const r of branchReceipts) {
    if (!r) continue;
    if (scopeBranch && r.branchId && r.branchId !== scopeBranch) continue;
    const candidateNo = String(r.receiptNo || r.receiptNumber || '').trim();
    if (!candidateNo) continue;
    const parsed = parseReceiptToken(candidateNo);
    if (parsed.numeric === null) continue;
    if (parsed.prefix.toUpperCase() !== normalizedPrefix) continue;
    if (parsed.numeric < startParsed.numeric) continue;

    // Guard against unrelated huge timestamp/legacy numbers when book numbers are smaller (e.g. 5-digit vs 6-digit timestamp > 500000 gap)
    // Only consider receipts belonging to the calibrated book series or issued after calibration
    const createdIso = String(r.receivedOn || r.createdAt || r.transactionDate || '');
    const isCreatedBeforeCalibration =
      Boolean(calibration.calibratedAt && createdIso && createdIso < calibration.calibratedAt);
    const hasExplicitCalibrationMatch = (r as any).calibrationId === calibration.id;

    if (isCreatedBeforeCalibration && !hasExplicitCalibrationMatch && parsed.numeric - startParsed.numeric > 50000) {
      continue;
    }

    issuedCount += 1;
    if (maxIssuedNumeric === null || parsed.numeric > maxIssuedNumeric) {
      maxIssuedNumeric = parsed.numeric;
    }
  }

  const nextNumeric = maxIssuedNumeric === null ? startParsed.numeric : maxIssuedNumeric + 1;
  const nextReceiptNo = formatSequentialReceiptNo(startParsed.prefix, nextNumeric, startParsed.padLength);

  return {
    ready: true,
    nextReceiptNo,
    nextNumeric,
    startReceiptNo: calibration.emptyFirstReceipt.receiptNo,
    issuedInSequenceCount: issuedCount,
  };
}

export const receiptBookLocalStorageKey = (branchId: string) =>
  `sgpc_receipt_book_calibration_${branchId || 'central'}`;

export function readLocalReceiptBookCalibration(branchId: string): CashReceiptBookCalibration | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(receiptBookLocalStorageKey(branchId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.status === 'active' && parsed.emptyFirstReceipt?.receiptNo) {
      return parsed as CashReceiptBookCalibration;
    }
    return null;
  } catch {
    return null;
  }
}

export function writeLocalReceiptBookCalibration(branchId: string, calibration: CashReceiptBookCalibration): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(receiptBookLocalStorageKey(branchId), JSON.stringify(calibration));
    window.dispatchEvent(new CustomEvent('sgpc:receipt-book-updated', { detail: { branchId, calibration } }));
  } catch {
    // Ignore storage quota warnings cleanly
  }
}
