'use client';

import * as React from 'react';
import { Loader2, ScanLine, Upload } from 'lucide-react';
import { cn } from '@/lib/utils';
import { scanBillImage, type ExtractedBill } from '@/lib/ai/document-scan';

export type { ExtractedBill };

interface BillScannerUploaderProps {
  branchCode?: string;
  onBillExtracted?: (bill: ExtractedBill) => void;
  className?: string;
}

/**
 * Client-side OCR (English + Gurmukhi) that feeds the raw text to /api/scan-bill
 * and hands the structured voucher entry back to the caller.
 */
export function BillScannerUploader({ branchCode = 'HQ', onBillExtracted, className }: BillScannerUploaderProps) {
  const [loading, setLoading] = React.useState(false);
  const [status, setStatus] = React.useState('');
  const [progress, setProgress] = React.useState(0);
  const [error, setError] = React.useState('');

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setLoading(true);
    setError('');
    setProgress(0);
    setStatus('Running local OCR (English + Punjabi)…');

    try {
      const { bill, providerUsed } = await scanBillImage(file, {
        branchCode,
        onProgress: update => {
          setStatus(update.status);
          setProgress(update.progress);
        },
      });

      setStatus(`Mapped via ${providerUsed} (${bill.confidence}% confidence)`);
      onBillExtracted?.(bill);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bill scan failed.');
      setStatus('');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={cn('space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4', className)}>
      <label className="flex items-center gap-2 text-sm font-semibold text-slate-800">
        <ScanLine className="h-4 w-4 text-amber-600" />
        Upload Vendor Bill / Imprest Slip (AI Auto-Fill)
      </label>

      <label
        className={cn(
          'flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-600 transition-colors hover:border-amber-400 hover:text-amber-700',
          loading && 'pointer-events-none opacity-60',
        )}
      >
        <Upload className="h-4 w-4" />
        {loading ? 'Scanning…' : 'Choose image / bill photo'}
        <input
          type="file"
          accept="image/*"
          disabled={loading}
          onChange={handleFileChange}
          className="hidden"
        />
      </label>

      {loading && (
        <div className="flex items-center gap-2 text-xs font-medium text-amber-700">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          <span>{status}</span>
          {progress > 0 && <span>({progress}%)</span>}
        </div>
      )}

      {!loading && status && <p className="text-xs font-medium text-emerald-700">{status}</p>}
      {error && <p className="text-xs font-medium text-rose-700">{error}</p>}
    </div>
  );
}

export default BillScannerUploader;
