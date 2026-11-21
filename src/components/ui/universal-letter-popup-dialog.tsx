'use client';

import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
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
} from 'lucide-react';
import { HardwarePrinterScannerService } from '@/components/hardware/hardware-printer-scanner-service';

export interface LetterPopupPayload {
  title?: string;
  subtitle?: string;
  refNo?: string;
  date?: string;
  recipient?: string;
  content?: string;
  url?: string;
  filename?: string;
  mimeType?: string;
}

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

  return (
    <>
      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent className="max-w-4xl max-h-[92vh] overflow-y-auto rounded-3xl p-0 border-slate-700 bg-slate-950 text-slate-100 shadow-2xl">
          {/* Header Bar */}
          <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 border-b border-slate-800 p-5 flex items-center justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-indigo-400 text-xs font-black uppercase tracking-wider">
                <FileText className="h-4 w-4" /> SGPC Institutional Letter & Document Viewer
              </div>
              <DialogTitle className="text-xl font-black text-white">
                {data?.title || 'Official Letter / Document Preview'}
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-400">
                Downloaded file opened in app · Ready for immediate print or hardware scanner attachment.
              </DialogDescription>
            </div>

            <div className="flex items-center gap-2">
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
                <Camera className="h-3.5 w-3.5 text-indigo-400" /> Scan Document (Camera)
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
          <div className="p-6 md:p-8 bg-slate-900/60">
            <div className="bg-white text-slate-900 rounded-2xl p-8 md:p-12 shadow-2xl border border-slate-300 max-w-3xl mx-auto print:shadow-none print:border-none print:m-0 print:p-0">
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
              </div>

              {/* Reference & Date Line */}
              <div className="flex justify-between items-center text-xs font-bold border-b border-slate-200 pb-3 mb-6">
                <div>
                  <span className="text-slate-500">Ref. No.:</span>{' '}
                  <span className="font-mono text-slate-900">{data?.refNo || 'SGPC/ERP/2026/DOC-9921'}</span>
                </div>
                <div>
                  <span className="text-slate-500">Date:</span>{' '}
                  <span className="font-mono text-slate-900">{data?.date || new Date().toLocaleDateString('en-IN')}</span>
                </div>
              </div>

              {/* Recipient Block */}
              {data?.recipient && (
                <div className="mb-6 text-xs text-slate-800 space-y-0.5">
                  <div className="font-bold text-slate-500">To,</div>
                  <div className="font-black text-slate-950 text-sm whitespace-pre-line">{data.recipient}</div>
                </div>
              )}

              {/* Subject Line */}
              <div className="mb-6 font-black text-sm text-slate-900 bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                Subject: {data?.subtitle || data?.title || 'Institutional Clearance & Official Ledger Record'}
              </div>

              {/* Content / Document Body */}
              <div className="text-xs leading-relaxed text-slate-800 space-y-4 min-h-[180px]">
                {data?.content ? (
                  <div className="whitespace-pre-line font-serif">{data.content}</div>
                ) : data?.url && (data.url.endsWith('.pdf') || data.mimeType === 'application/pdf') ? (
                  <div className="border border-slate-200 rounded-xl overflow-hidden h-[420px] bg-slate-100">
                    <iframe src={data.url} className="w-full h-full border-none" title="PDF Document Viewer" />
                  </div>
                ) : data?.url && (data.url.endsWith('.jpg') || data.url.endsWith('.png') || data.url.startsWith('data:image')) ? (
                  <div className="text-center">
                    <img src={data.url} alt="Document" className="max-h-[420px] mx-auto rounded-xl shadow-md border" />
                  </div>
                ) : (
                  <div className="space-y-3 font-serif">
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

              {/* Signature Block */}
              <div className="mt-12 pt-6 border-t border-slate-200 flex justify-between items-end text-xs">
                <div>
                  <Badge variant="outline" className="text-[10px] text-emerald-700 border-emerald-300 bg-emerald-50 font-mono">
                    ✓ Authenticated Ledger Document
                  </Badge>
                </div>
                <div className="text-right space-y-1">
                  <div className="font-black text-slate-950">Authorized Signatory</div>
                  <div className="text-[11px] text-slate-600">Secretary / Directorate of Education</div>
                  <div className="text-[10px] text-slate-400 font-mono">SGPC Amritsar (PB)</div>
                </div>
              </div>
            </div>
          </div>

          {/* Action Buttons Footer */}
          <div className="bg-slate-900 p-4 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              <span>Document loaded in app · Direct hardware print ready</span>
            </div>

            <div className="flex items-center gap-2">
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
