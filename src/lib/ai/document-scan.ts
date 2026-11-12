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

export interface BillScanProgress {
  status: string;
  progress: number;
}

export interface BillScanResult {
  bill: ExtractedBill;
  providerUsed: string;
}

export interface ScanBillImageOptions {
  branchCode?: string;
  onProgress?: (update: BillScanProgress) => void;
  signal?: AbortSignal;
}

/**
 * Runs English + Gurmukhi OCR in the browser (tesseract.js is imported lazily so
 * it never lands in the initial bundle) and returns the AI-mapped voucher entry
 * from /api/scan-bill.
 */
export async function scanBillImage(image: Blob, options: ScanBillImageOptions = {}): Promise<BillScanResult> {
  const { branchCode = 'HQ', onProgress, signal } = options;

  const Tesseract = (await import('tesseract.js')).default;

  const { data } = await Tesseract.recognize(image, 'eng+pan', {
    logger: message => {
      if (message.status === 'recognizing text') {
        onProgress?.({ status: 'Reading bill text…', progress: Math.round(message.progress * 100) });
      }
    },
  });

  if (signal?.aborted) throw new Error('Bill scan cancelled.');
  if (!data.text || data.text.trim().length < 5) {
    throw new Error('No readable text found in this image. Try a clearer photo or a PDF page.');
  }

  onProgress?.({ status: 'Mapping to SGPC budget heads…', progress: 100 });

  const response = await fetch('/api/scan-bill', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rawOcrText: data.text, branchCode }),
    signal,
  });

  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(typeof result?.error === 'string' ? result.error : 'Failed to parse bill');
  }

  return { bill: result.data as ExtractedBill, providerUsed: String(result.providerUsed || 'AI') };
}

/** Nearest standard GST/TDS slab for a detected percentage. */
const TAX_SLABS = [0, 1, 2, 5, 10, 12, 18, 28];

export function nearestTaxSlab(percent: number): number {
  if (!Number.isFinite(percent) || percent <= 0) return 0;
  return TAX_SLABS.reduce((closest, slab) =>
    Math.abs(slab - percent) < Math.abs(closest - percent) ? slab : closest, TAX_SLABS[0]);
}
