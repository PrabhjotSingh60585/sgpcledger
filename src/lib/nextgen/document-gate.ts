/**
 * SGPC Ledger — document review gate
 *
 * Checks a scanned bill before it reaches the purchase record. A document is
 * blocked when a required field is missing or the same bill was already read.
 * It goes to review when the reader is unsure or the totals do not add up.
 *
 * The gate never saves, posts or edits a bill. It only returns a decision.
 * Framework-free so node:test can exercise it directly.
 */

export type FieldConfidence = 'high' | 'medium' | 'low';

export interface DocumentGateInput {
  vendorName?: string | null;
  billNumber?: string | null;
  billDate?: string | null;
  taxableValue?: number | null;
  totalAmount?: number | null;
  cgstAmount?: number | null;
  sgstAmount?: number | null;
  igstAmount?: number | null;
  cessAmount?: number | null;
  confidence?: Record<string, FieldConfidence | undefined>;
}

export interface DocumentGateOptions {
  /** Fingerprints of bills already saved in this branch. */
  existingFingerprints?: string[];
  /** Fields that must be present. Defaults to vendor, bill number, date and total. */
  requiredFields?: string[];
}

export interface DocumentGateIssue {
  code: 'missing' | 'low-confidence' | 'duplicate' | 'total-mismatch';
  severity: 'block' | 'review';
  field?: string;
  message: string;
}

export interface DocumentGateResult {
  status: 'ready' | 'review' | 'blocked';
  issues: DocumentGateIssue[];
  fingerprint: string;
  requiredMissing: string[];
}

const DEFAULT_REQUIRED = ['vendorName', 'billNumber', 'billDate', 'totalAmount'];

const FIELD_LABELS: Record<string, string> = {
  vendorName: 'Vendor name',
  billNumber: 'Bill number',
  billDate: 'Bill date',
  totalAmount: 'Grand total',
  taxableValue: 'Taxable value',
};

function text(value: unknown): string {
  return String(value ?? '').trim();
}

function amount(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const numeric = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

function compact(value: unknown): string {
  return text(value).toLowerCase().replace(/[^a-z0-9]/g, '');
}

function fnv1a(input: string, seed: number): string {
  let hash = seed >>> 0;
  for (let index = 0; index < input.length; index++) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/**
 * Stable fingerprint of one bill. The same invoice number, date and total
 * always produce the same value, so a repeated scan is easy to spot.
 */
export function buildDocumentFingerprint(parts: {
  billNumber?: string | null;
  billDate?: string | null;
  totalAmount?: number | null;
}): string {
  const total = amount(parts.totalAmount);
  const input = [
    compact(parts.billNumber),
    text(parts.billDate).slice(0, 10),
    total === null ? 'none' : total.toFixed(2),
  ].join('|');
  return `${fnv1a(input, 0x811c9dc5)}${fnv1a(input, 0x9e3779b9)}`;
}

/**
 * Decide what to do with a scanned bill. `blocked` means the submit button
 * must stay closed. `review` means the data can be saved only after the person
 * has seen the listed issues.
 */
export function evaluateDocumentGate(
  input: DocumentGateInput,
  options: DocumentGateOptions = {}
): DocumentGateResult {
  const issues: DocumentGateIssue[] = [];
  const required = options.requiredFields || DEFAULT_REQUIRED;
  const fingerprint = buildDocumentFingerprint(input);

  const requiredMissing = required.filter((field) => {
    const value = (input as Record<string, unknown>)[field];
    if (field === 'totalAmount' || field === 'taxableValue') return amount(value) === null;
    return text(value) === '';
  });

  for (const field of requiredMissing) {
    issues.push({
      code: 'missing',
      severity: 'block',
      field,
      message: `${FIELD_LABELS[field] || field} was not read. Upload a clearer scan or enter it by hand before saving.`,
    });
  }

  for (const field of required) {
    if (requiredMissing.includes(field)) continue;
    if (input.confidence?.[field] === 'low') {
      issues.push({
        code: 'low-confidence',
        severity: 'review',
        field,
        message: `${FIELD_LABELS[field] || field} was read with low confidence. Check it against the image.`,
      });
    }
  }

  if (requiredMissing.length === 0 && (options.existingFingerprints || []).includes(fingerprint)) {
    issues.push({
      code: 'duplicate',
      severity: 'block',
      message: 'A bill with this number, date and total already exists for this branch. Open that bill instead of saving a second copy.',
    });
  }

  const taxable = amount(input.taxableValue);
  const total = amount(input.totalAmount);
  if (taxable !== null && total !== null) {
    const tax =
      (amount(input.cgstAmount) || 0) +
      (amount(input.sgstAmount) || 0) +
      (amount(input.igstAmount) || 0) +
      (amount(input.cessAmount) || 0);
    if (Math.abs(taxable + tax - total) > 1) {
      issues.push({
        code: 'total-mismatch',
        severity: 'review',
        message: `Taxable value plus tax is ₹${(taxable + tax).toFixed(2)}, but the grand total is ₹${total.toFixed(2)}. Check the amounts.`,
      });
    }
  }

  const status = issues.some((issue) => issue.severity === 'block')
    ? 'blocked'
    : issues.length > 0
      ? 'review'
      : 'ready';

  return { status, issues, fingerprint, requiredMissing };
}
