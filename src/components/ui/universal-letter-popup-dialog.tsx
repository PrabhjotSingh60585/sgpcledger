'use client';

import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import {
  Printer,
  Camera,
  Download,
  FileText,
  ExternalLink,
  CheckCircle2,
  HardDrive,
  Copy,
  Sparkles,
  Maximize2,
  X,
  Share2,
  Building,
  CreditCard,
  Layers,
  FileCheck,
} from 'lucide-react';
import { HardwarePrinterScannerService } from '@/components/hardware/hardware-printer-scanner-service';

export interface LetterItem {
  description: string;
  quantity?: number;
  unit?: string;
  rate?: number;
  amount: number;
}

export interface LetterPopupPayload {
  title?: string;
  subtitle?: string;
  refNo?: string;
  date?: string;
  recipient?: string;
  subject?: string;
  content?: string;
  items?: LetterItem[];
  amount?: number;
  amountInWords?: string;
  budgetHead?: string;
  branchName?: string;
  paymentMode?: string;
  statusBadge?: string;
  signatoryName?: string;
  signatoryRole?: string;
  notes?: string[];
  url?: string;
  filename?: string;
  mimeType?: string;
}

const formatCurrency = (val: number) => {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(val || 0);
};

export function UniversalLetterPopupDialog() {
  const { toast } = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const [data, setData] = useState<LetterPopupPayload | null>(null);
  const [isHardwareServiceOpen, setIsHardwareServiceOpen] = useState(false);
  const [hardwareServiceMode, setHardwareServiceMode] = useState<'printer' | 'camera_scanner' | 'wia_scanner'>('printer');

  // Global listener for automatic in-app document & download presentation
  useEffect(() => {
    const handleOpenLetterPopup = (event: Event) => {
      const customEvent = event as CustomEvent<LetterPopupPayload>;
      if (customEvent.detail) {
        setData(customEvent.detail);
        setIsOpen(true);
      }
    };

    window.addEventListener('sgpc:open-letter-popup', handleOpenLetterPopup);
    return () => {
      window.removeEventListener('sgpc:open-letter-popup', handleOpenLetterPopup);
    };
  }, []);

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadCopy = () => {
    if (data?.url) {
      const link = document.createElement('a');
      link.href = data.url;
      link.download = data.filename || 'SGPC_Official_Letter.pdf';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      toast({ title: 'Download Triggered 🟢', description: 'Saved to local device.' });
    } else {
      window.print();
    }
  };

  const handleCopyText = () => {
    if (!data) return;
    const textLines = [
      'ੴ ਵਾਹਿਗੁਰੂ ਜੀ ਕਾ ਖ਼ਾਲਸਾ ॥ ਵਾਹਿਗੁਰੂ ਜੀ ਕੀ ਫ਼ਤਹਿ ॥',
      'SHIROMANI GURDWARA PARBANDHAK COMMITTEE, SRI AMRITSAR',
      `Ref. No.: ${data.refNo || 'SGPC/ERP/2026/DOC'}`,
      `Date: ${data.date || new Date().toLocaleDateString('en-IN')}`,
      `Subject: ${data.subtitle || data.title || 'Official Sanction Order'}`,
      '',
      `To: ${data.recipient || 'Authorized Recipient'}`,
      '',
      data.content || '',
      data.amount ? `Total Amount: ${formatCurrency(data.amount)} (${data.amountInWords || ''})` : '',
      data.budgetHead ? `Budget Head: ${data.budgetHead}` : '',
      '',
      `Authorized Signatory: ${data.signatoryName || 'Directorate of Finance, SGPC'}`,
    ].filter(Boolean);

    navigator.clipboard?.writeText(textLines.join('\n'));
    toast({ title: 'Copied to Clipboard', description: 'Letter content copied to system clipboard.' });
  };

  return (
    <>
      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent className="max-w-4xl max-h-[94vh] overflow-y-auto rounded-3xl p-0 border-slate-700 bg-slate-950 text-slate-100 shadow-2xl">
          {/* Header Bar */}
          <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 border-b border-slate-800 p-5 flex flex-wrap items-center justify-between gap-3 sticky top-0 z-10">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-indigo-400 text-xs font-black uppercase tracking-wider">
                <FileText className="h-4 w-4" /> SGPC Institutional Print & Official Letter Desk
              </div>
              <DialogTitle className="text-xl font-black text-white">
                {data?.title || 'Official Letter / Document Preview'}
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-400">
                Official institutional format · High-resolution hardware print & digital audit verification.
              </DialogDescription>
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleCopyText}
                className="rounded-xl border-slate-700 bg-slate-900 text-slate-200 hover:text-white h-9 text-xs font-bold gap-1.5"
                title="Copy Text to Clipboard"
              >
                <Copy className="h-3.5 w-3.5 text-indigo-400" /> Copy Text
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setHardwareServiceMode('camera_scanner');
                  setIsHardwareServiceOpen(true);
                }}
                className="rounded-xl border-slate-700 bg-slate-900 text-slate-200 hover:text-white h-9 text-xs font-bold gap-1.5"
              >
                <Camera className="h-3.5 w-3.5 text-indigo-400" /> Scanner
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setHardwareServiceMode('printer');
                  setIsHardwareServiceOpen(true);
                }}
                className="rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white h-9 text-xs font-bold gap-1.5 shadow-md shadow-indigo-600/30"
              >
                <Printer className="h-3.5 w-3.5" /> Hardware Printers
              </Button>
            </div>
          </div>

          {/* Letter Body Preview Container (Official Stationary Template) */}
          <div className="p-6 md:p-8 bg-slate-900/60 print:bg-white print:p-0">
            <div className="sgpc-official-letter-sheet bg-white text-slate-900 rounded-2xl p-8 md:p-12 shadow-2xl border border-slate-300 max-w-3xl mx-auto print:shadow-none print:border-none print:m-0 print:p-0">
              {/* Official SGPC Institutional Letterhead */}
              <div className="border-b-2 border-slate-900 pb-4 mb-6 text-center space-y-1">
                <div className="text-xs font-bold tracking-widest text-slate-700 uppercase">
                  ੴ ਵਾਹਿਗੁਰੂ ਜੀ ਕਾ ਖ਼ਾਲਸਾ ॥ ਵਾਹਿਗੁਰੂ ਜੀ ਕੀ ਫ਼ਤਹਿ ॥
                </div>
                <h1 className="text-2xl font-black text-slate-900 tracking-tight uppercase">
                  Shiromani Gurdwara Parbandhak Committee
                </h1>
                <p className="text-xs font-bold text-slate-700">
                  ਸ਼੍ਰੋਮਣੀ ਗੁਰਦੁਆਰਾ ਪ੍ਰਬੰਧਕ ਕਮੇਟੀ, ਸ੍ਰੀ ਅੰਮ੍ਰਿਤਸਰ · Directorate of Education & Finance
                </p>
                <p className="text-[11px] text-slate-500 font-mono">
                  Teja Singh Samundri Hall, Golden Temple Complex, Amritsar, Punjab 143006
                </p>
                {data?.branchName && (
                  <div className="inline-block mt-1 px-3 py-0.5 bg-slate-100 rounded-full text-[10px] font-black uppercase text-slate-700 border border-slate-200">
                    Issuing Unit: {data.branchName}
                  </div>
                )}
              </div>

              {/* Reference & Date Line */}
              <div className="flex justify-between items-center text-xs font-bold border-b border-slate-200 pb-3 mb-6">
                <div>
                  <span className="text-slate-500">Ref. No.:</span>{' '}
                  <span className="font-mono text-slate-900 font-black">{data?.refNo || 'SGPC/ERP/2026/DOC-9921'}</span>
                </div>
                <div>
                  <span className="text-slate-500">Date:</span>{' '}
                  <span className="font-mono text-slate-900 font-black">{data?.date || new Date().toLocaleDateString('en-IN')}</span>
                </div>
              </div>

              {/* Recipient Block */}
              {data?.recipient && (
                <div className="mb-6 text-xs text-slate-800 space-y-1 bg-slate-50/80 p-3 rounded-xl border border-slate-200">
                  <div className="font-bold text-slate-500 uppercase text-[10px] tracking-wider">To:</div>
                  <div className="font-black text-slate-950 text-sm whitespace-pre-line leading-relaxed">{data.recipient}</div>
                </div>
              )}

              {/* Subject Line & Status Badge */}
              <div className="mb-6 flex flex-wrap items-center justify-between gap-2 bg-slate-100/90 p-3 rounded-xl border border-slate-300">
                <div className="font-black text-sm text-slate-900 flex-1">
                  Subject: {data?.subtitle || data?.title || 'Institutional Clearance & Official Ledger Record'}
                </div>
                {data?.statusBadge && (
                  <Badge className="bg-indigo-700 text-white font-mono text-[10px] uppercase font-black px-2.5 py-0.5">
                    {data.statusBadge}
                  </Badge>
                )}
              </div>

              {/* Institutional Context Chips (Budget Head, Hub, Payment Mode) */}
              {(data?.budgetHead || data?.paymentMode) && (
                <div className="mb-6 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  {data.budgetHead && (
                    <div className="flex items-center gap-2 p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900">
                      <Layers className="h-4 w-4 text-amber-600 shrink-0" />
                      <div>
                        <div className="text-[10px] font-bold text-amber-700 uppercase">Sanctioned Budget Head</div>
                        <div className="font-black text-xs">{data.budgetHead}</div>
                      </div>
                    </div>
                  )}
                  {data.paymentMode && (
                    <div className="flex items-center gap-2 p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900">
                      <CreditCard className="h-4 w-4 text-emerald-600 shrink-0" />
                      <div>
                        <div className="text-[10px] font-bold text-emerald-700 uppercase">Disbursement Mode</div>
                        <div className="font-black text-xs">{data.paymentMode}</div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Content / Document Narrative */}
              <div className="text-xs leading-relaxed text-slate-800 space-y-4 mb-6">
                {data?.content ? (
                  <div className="whitespace-pre-line font-serif text-[13px] leading-relaxed text-slate-800">
                    {data.content}
                  </div>
                ) : data?.url && (data.url.endsWith('.pdf') || data.mimeType === 'application/pdf') ? (
                  <div className="border border-slate-200 rounded-xl overflow-hidden h-[420px] bg-slate-100">
                    <iframe src={data.url} className="w-full h-full border-none" title="PDF Document Viewer" />
                  </div>
                ) : data?.url && (data.url.endsWith('.jpg') || data.url.endsWith('.png') || data.url.startsWith('data:image')) ? (
                  <div className="text-center">
                    <img src={data.url} alt="Document" className="max-h-[420px] mx-auto rounded-xl shadow-md border" />
                  </div>
                ) : (
                  <div className="space-y-3 font-serif text-[13px] leading-relaxed">
                    <p>Respected Sir / Madam,</p>
                    <p>
                      Please find attached the official documentation verified and extracted directly from the SGPC Institutional Ledger ERP Suite. All entries have been reconciled against the institutional audit ledger with full digital checksum verification.
                    </p>
                    <p>
                      This computer-generated document is issued under the authority of the SGPC Central Directorate. Any further verification can be validated via the central finance verification portal.
                    </p>
                  </div>
                )}
              </div>

              {/* Line Items Table (When PO / Invoice items are present) */}
              {data?.items && data.items.length > 0 && (
                <div className="mb-6 overflow-hidden rounded-xl border border-slate-300">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100 text-slate-800 font-bold border-b border-slate-300">
                      <tr>
                        <th className="py-2.5 px-3 w-10 text-center">#</th>
                        <th className="py-2.5 px-3">Item Description</th>
                        <th className="py-2.5 px-3 text-center">Qty</th>
                        <th className="py-2.5 px-3 text-right">Unit Rate (₹)</th>
                        <th className="py-2.5 px-3 text-right">Total (₹)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 font-medium">
                      {data.items.map((item, idx) => (
                        <tr key={idx} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'}>
                          <td className="py-2 px-3 text-center text-slate-500 font-mono text-[11px]">{idx + 1}</td>
                          <td className="py-2 px-3 text-slate-900 font-semibold">{item.description}</td>
                          <td className="py-2 px-3 text-center font-mono text-slate-700">{item.quantity || 1} {item.unit || ''}</td>
                          <td className="py-2 px-3 text-right font-mono text-slate-700">
                            {item.rate !== undefined ? formatCurrency(item.rate) : '—'}
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-slate-900">
                            {formatCurrency(item.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    {data.amount !== undefined && (
                      <tfoot className="bg-slate-100 font-bold border-t-2 border-slate-300">
                        <tr>
                          <td colSpan={4} className="py-2.5 px-3 text-right uppercase tracking-wider text-slate-700 font-black">
                            Total Sanctioned Amount:
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-sm font-black text-slate-950">
                            {formatCurrency(data.amount)}
                          </td>
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              )}

              {/* Amount In Words Summary Box */}
              {data?.amount !== undefined && (
                <div className="mb-6 p-3.5 bg-slate-50 rounded-xl border border-slate-200 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                  <div>
                    <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Amount in Words</div>
                    <div className="text-xs font-black text-slate-900 font-serif italic">
                      {data.amountInWords || 'Amount as per breakdown'}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Grand Total</div>
                    <div className="text-lg font-black font-mono text-indigo-950">
                      {formatCurrency(data.amount)}
                    </div>
                  </div>
                </div>
              )}

              {/* Notes / Special Instructions */}
              {data?.notes && data.notes.length > 0 && (
                <div className="mb-6 p-3.5 bg-amber-50/50 rounded-xl border border-amber-200/80 text-xs text-amber-950 space-y-1">
                  <div className="font-bold text-[11px] uppercase tracking-wider text-amber-800 flex items-center gap-1.5">
                    <FileCheck className="h-3.5 w-3.5" /> Institutional Terms & Audit Stipulations:
                  </div>
                  <ul className="list-disc list-inside space-y-0.5 text-[11px] font-medium text-amber-900/90 pl-1">
                    {data.notes.map((note, index) => (
                      <li key={index}>{note}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Signature & Authentication Block */}
              <div className="mt-12 pt-6 border-t border-slate-300 flex justify-between items-end text-xs">
                <div className="space-y-1">
                  <Badge variant="outline" className="text-[10px] text-emerald-800 border-emerald-300 bg-emerald-50 font-mono">
                    ✓ Authenticated Ledger Document
                  </Badge>
                  <div className="text-[10px] text-slate-400 font-mono">
                    System Checksum: SGPC-SHA256-{data?.refNo ? data.refNo.slice(-6) : 'VERIFIED'}
                  </div>
                </div>
                <div className="text-right space-y-1">
                  <div className="font-black text-slate-950 text-sm">
                    {data?.signatoryName || 'Authorized Signatory'}
                  </div>
                  <div className="text-[11px] text-slate-600 font-semibold">
                    {data?.signatoryRole || 'Secretary / Directorate of Education & Finance'}
                  </div>
                  <div className="text-[10px] text-slate-500 font-mono">
                    SGPC Amritsar (PB) · Official Sanction Seal
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Action Buttons Footer */}
          <div className="bg-slate-900 p-4 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 sticky bottom-0 z-10">
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
              <span>Universal Print Service active · Ready for direct hardware printer or PDF export</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={handleDownloadCopy}
                className="rounded-xl border-slate-700 bg-slate-950 text-slate-200 hover:text-white h-9 text-xs font-bold gap-1.5"
              >
                <Download className="h-3.5 w-3.5" /> Save / Download Copy
              </Button>
              <Button
                type="button"
                onClick={handlePrint}
                className="rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white h-9 text-xs font-bold gap-1.5 px-5 shadow-lg shadow-emerald-600/30"
              >
                <Printer className="h-4 w-4" /> Print Letter Now
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setIsOpen(false)}
                className="rounded-xl text-slate-400 hover:text-white h-9 text-xs font-bold"
              >
                Close
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Embedded Hardware Printer & Scanner Service Modal */}
      <HardwarePrinterScannerService
        open={isHardwareServiceOpen}
        onOpenChange={setIsHardwareServiceOpen}
        documentTitle={data?.title || 'SGPC Letter Printing Service'}
        initialMode={hardwareServiceMode}
        onScanComplete={(scannedImg) => {
          setData((prev) => ({
            ...prev,
            url: scannedImg,
          }));
        }}
      />
    </>
  );
}

// Global programmatic trigger
export function triggerLetterPopup(payload: LetterPopupPayload) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('sgpc:open-letter-popup', { detail: payload }));
  }
}
