/**
 * Shared receipt summary for Fee Counter, Cash in Hand, and Daily Closing.
 *
 * This is a read-only client preview. The Cash in Hand API independently
 * verifies authoritative Firestore student_receipts before creating custody
 * records. Do NOT create a receipt, journal or deposit from this function.
 */
export interface CounterReceipt {
  id?: string;
  branchId?: string;
  status?: string;
  mode?: string;
  paymentMode?: string;
  receiptDate?: string;
  transactionDate?: string;
  receivedOn?: string;
  createdAt?: string;
  amountPaid?: number;
  amount?: number;
}

/**
 * Formats a Date into local YYYY-MM-DD (avoiding UTC off-by-one day shifts).
 */
export function formatLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Extracts a YYYY-MM-DD date string from a receipt field, handling:
 * - Date-only strings (`YYYY-MM-DD` or `DD/MM/YYYY` / `DD-MM-YYYY`)
 * - Midnight UTC date-only ISO strings (`YYYY-MM-DDT00:00:00.000Z`) preserved as that calendar date
 * - Full ISO timestamps (`YYYY-MM-DDTHH:mm:ss.sssZ`) converted to local calendar date
 */
export function normalizeReceiptDateKey(raw?: unknown): string {
  const str = String(raw || '').trim();
  if (!str) return '';

  // Pure YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    return str;
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmy = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }

  // Date created by `new Date('YYYY-MM-DD').toISOString()` -> midnight UTC represents that exact calendar day
  if (/^\d{4}-\d{2}-\d{2}T00:00:00(?:\.000)?Z$/.test(str)) {
    return str.slice(0, 10);
  }

  // Full timestamp: evaluate local date first, fall back to ISO date slice
  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    return formatLocalDateKey(parsed);
  }

  return str.slice(0, 10);
}

function receiptMatchesDate<T extends CounterReceipt>(row: T, collectionDate: string): boolean {
  if (!collectionDate) return true;
  // Prefer explicit receiptDate when stored
  const explicitKey = normalizeReceiptDateKey(row.receiptDate);
  if (explicitKey) {
    return explicitKey === collectionDate;
  }

  const txRaw = String(row.transactionDate || '').trim();
  const recRaw = String(row.receivedOn || '').trim();
  const createdRaw = String(row.createdAt || '').trim();

  const candidates = new Set<string>();
  [txRaw, recRaw, createdRaw].forEach((val) => {
    if (!val) return;
    const normalized = normalizeReceiptDateKey(val);
    if (normalized) candidates.add(normalized);
    // Also support legacy UTC date prefix when timestamp crossed midnight between IST/local/UTC
    if (/^\d{4}-\d{2}-\d{2}/.test(val)) {
      candidates.add(val.slice(0, 10));
    }
  });

  return candidates.has(collectionDate);
}

function buildBranchScopeSet(branchScope?: string | readonly string[] | Set<string> | null): Set<string> | null {
  if (!branchScope) return null;
  const rawList =
    branchScope instanceof Set
      ? Array.from(branchScope)
      : Array.isArray(branchScope)
        ? [...branchScope]
        : [String(branchScope)];

  const cleaned = rawList.map((s) => String(s || '').trim()).filter(Boolean);
  if (cleaned.length === 0) return null;
  if (cleaned.some((s) => s.toLowerCase() === 'all' || s.toLowerCase() === 'central')) {
    return null;
  }

  const set = new Set<string>();
  cleaned.forEach((id) => {
    set.add(id);
    set.add(id.toLowerCase());
  });
  return set;
}

export function isCashPaymentMode(modeValue?: unknown): boolean {
  const normalized = String(modeValue || '').trim().toLowerCase();
  return (
    normalized === 'cash' ||
    normalized === 'cash counter' ||
    normalized === 'counter cash' ||
    normalized === 'cash_counter' ||
    normalized === 'manual cash'
  );
}

export function summarizeFeeCounterReceipts<T extends CounterReceipt>(
  receipts: readonly T[],
  branchId: string | readonly string[] | Set<string>,
  collectionDate: string
): {
  receipts: T[];
  cashReceipts: T[];
  onlineReceipts: T[];
  chequeReceipts: T[];
  cashAmount: number;
  onlineAmount: number;
  chequeAmount: number;
  totalAmount: number;
} {
  const branchScope = buildBranchScopeSet(branchId);
  const deduped = new Map<string, T>();

  for (const [index, row] of (receipts || []).entries()) {
    const rowBranch = String(row.branchId || '').trim();
    // A receipt without an institution identifier cannot be attributed safely
    // to a branch or included in institutional totals.
    if (!rowBranch) continue;
    if (branchScope) {
      if (!branchScope.has(rowBranch) && !branchScope.has(rowBranch.toLowerCase())) {
        continue;
      }
    }
    const status = String(row.status || '').trim().toLowerCase();
    if (
      (row as any).isDeleted ||
      (row as any).deleted ||
      ['pending', 'cancelled', 'deleted', 'void', 'reversed', 'rejected', 'failed', 'expired'].includes(status)
    ) {
      continue;
    }
    const onlineStatus = String((row as any).onlinePaymentStatus || '').trim().toLowerCase();
    if (['pending_verification', 'rejected', 'cancelled'].includes(onlineStatus)) continue;
    if (String((row as any).source || '').toLowerCase() === 'online_upi' && onlineStatus !== 'verified') continue;
    if (!receiptMatchesDate(row, collectionDate)) continue;

    // Same receipt id may arrive from more than one client-side subscription.
    deduped.set(String(row.id || `anonymous-${index}`), row);
  }

  const validReceipts = [...deduped.values()];
  const mode = (row: T) => String(row.mode || row.paymentMode || '').trim().toLowerCase();
  const cashReceipts = validReceipts.filter((row) => isCashPaymentMode(mode(row)));
  const onlineReceipts = validReceipts.filter((row) =>
    ['upi', 'online', 'card', 'qr', 'neft', 'rtgs', 'razorpay', 'coupi', 'phonepe', 'cashfree'].includes(mode(row))
  );
  const chequeReceipts = validReceipts.filter((row) =>
    ['cheque', 'dd', 'bank'].includes(mode(row))
  );

  const amount = (rows: T[]) =>
    rows.reduce((sum, row) => sum + (Number(row.amountPaid ?? row.amount ?? 0) || 0), 0);

  const cashAmount = amount(cashReceipts);
  const onlineAmount = amount(onlineReceipts);
  const chequeAmount = amount(chequeReceipts);

  return {
    receipts: validReceipts,
    cashReceipts,
    onlineReceipts,
    chequeReceipts,
    cashAmount,
    onlineAmount,
    chequeAmount,
    totalAmount: cashAmount + onlineAmount + chequeAmount,
  };
}
