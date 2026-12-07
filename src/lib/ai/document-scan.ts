export interface ExtractedBill {
  vendorName: string;
  gstin: string | null;
  invoiceNumber: string;
  invoiceDate: string | null;
  totalAmount: number;
  taxAmount: number;
  budgetHeadCode: string;
  budgetHeadName: string;
  confidence: number;
  narration: string;
}

export interface ExtractedReceipt {
  receiptNumber: string;
  receiptDate: string | null;
  storeLocation: string | null;
  totalAmount: number;
  items: { name: string; quantity: number }[];
  confidence: number;
  narration: string;
}

export interface ExtractedLetter {
  referenceNumber: string;
  letterDate: string | null;
  subject: string;
  senderName: string | null;
  recipientName: string | null;
  confidence: number;
  narration: string;
}

export interface ExtractedPayment {
  referenceNumber: string;
  paidOn: string | null;
  amount: number;
  payerName: string | null;
  payeeName: string | null;
  paymentMode: string;
  narration: string;
  confidence: number;
}

export type ScanDocumentType = 'bill' | 'receipt' | 'letter' | 'payment';

const DOCUMENT_LABELS: Record<ScanDocumentType, string> = {
  bill: 'invoice',
  receipt: 'store receipt',
  letter: 'letter',
  payment: 'payment proof',
};

export interface BillScanProgress {
  status: string;
  progress: number;
}

export interface ScanResult<T> {
  data: T;
  providerUsed: string;
}

export interface ScanDocumentOptions {
  type?: ScanDocumentType;
  branchCode?: string;
  idToken?: string;
  onProgress?: (update: BillScanProgress) => void;
  signal?: AbortSignal;
}

/**
 * Runs English + Gurmukhi OCR in the browser (tesseract.js is imported lazily so
 * it never lands in the initial bundle) and returns AI-mapped fields from
 * /api/scan-bill. Every extracted value is meant to be reviewed by a human.
 */
export async function scanDocument<T>(image: Blob, options: ScanDocumentOptions = {}): Promise<ScanResult<T>> {
  const { type = 'bill', branchCode = 'HQ', idToken, onProgress, signal } = options;

  const Tesseract = (await import('tesseract.js')).default;

  const { data } = await Tesseract.recognize(image, 'eng+pan', {
    logger: (message: any) => {
      if (message.status === 'recognizing text') {
        onProgress?.({ status: `Reading ${DOCUMENT_LABELS[type]} text…`, progress: Math.round(message.progress * 100) });
      }
    },
  });

  if (signal?.aborted) throw new Error('Document scan cancelled.');
  if (!data.text || data.text.trim().length < 5) {
    throw new Error(`No readable text found in this ${DOCUMENT_LABELS[type]}. Try a clearer photo or a PDF page.`);
  }

  onProgress?.({ status: 'Mapping the extracted details…', progress: 100 });

  const { auth } = await import('@/firebase/firebase');
  const token = idToken || await auth.currentUser?.getIdToken();
  if (!token) throw new Error('Sign in again before using document intelligence.');

  const response = await fetch('/api/scan-bill', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ rawOcrText: data.text, branchCode, documentType: type }),
    signal,
  });

  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(typeof result?.error === 'string' ? result.error : 'Failed to parse document');
  }

  return { data: result.data as T, providerUsed: String(result.providerUsed || 'AI') };
}

export async function scanBillImage(image: Blob, options: Omit<ScanDocumentOptions, 'type'> = {}) {
  const { data, providerUsed } = await scanDocument<ExtractedBill>(image, { ...options, type: 'bill' });
  return { bill: data, providerUsed };
}

export async function scanReceiptImage(image: Blob, options: Omit<ScanDocumentOptions, 'type'> = {}) {
  const { data, providerUsed } = await scanDocument<ExtractedReceipt>(image, { ...options, type: 'receipt' });
  return { receipt: data, providerUsed };
}

export async function scanLetterImage(image: Blob, options: Omit<ScanDocumentOptions, 'type'> = {}) {
  const { data, providerUsed } = await scanDocument<ExtractedLetter>(image, { ...options, type: 'letter' });
  return { letter: data, providerUsed };
}

export async function scanPaymentProof(image: Blob, options: Omit<ScanDocumentOptions, 'type'> = {}) {
  const { data, providerUsed } = await scanDocument<ExtractedPayment>(image, { ...options, type: 'payment' });
  return { payment: data, providerUsed };
}

/** Nearest standard GST/TDS slab for a detected percentage. */
const TAX_SLABS = [0, 1, 2, 5, 10, 12, 18, 28];

export function nearestTaxSlab(percent: number): number {
  if (!Number.isFinite(percent) || percent <= 0) return 0;
  return TAX_SLABS.reduce((closest, slab) =>
    Math.abs(slab - percent) < Math.abs(closest - percent) ? slab : closest, TAX_SLABS[0]);
}

/** Loose name comparison used to match AI-extracted names to saved records. */
export function normaliseName(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9\u0a00-\u0a7f]+/g, ' ').trim();
}

export function namesMatch(candidate: string, target: string): boolean {
  const left = normaliseName(candidate);
  const right = normaliseName(target);
  if (!left || !right) return false;
  if (left === right) return true;
  const shorter = left.length <= right.length ? left : right;
  return shorter.length >= 5 && (left.includes(right) || right.includes(left));
}
