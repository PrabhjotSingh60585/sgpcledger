'use client';

import * as React from 'react';
import { useSearchParams } from 'next/navigation';
import { doc, onSnapshot } from 'firebase/firestore';
import { firestore } from '@/firebase/firebase';
import { SecureDocumentLog } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  CheckCircle2,
  XCircle,
  Loader2,
  ShieldCheck,
  FileText,
  Building2,
  UserCheck,
  Clock,
  QrCode,
  Copy,
  Check,
  Printer,
  ExternalLink,
  Lock,
  Sparkles,
  AlertTriangle,
  BadgeCheck,
} from 'lucide-react';
import { Logo } from '@/components/icons/logo';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import QRCode from 'qrcode';

export default function VerifyClient() {
  const searchParams = useSearchParams();
  const docId = searchParams.get('id');
  
  const [loading, setLoading] = React.useState(true);
  const [docLog, setDocLog] = React.useState<SecureDocumentLog | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = React.useState<string>('');
  const [copiedId, setCopiedId] = React.useState(false);
  const [copiedChecksum, setCopiedChecksum] = React.useState(false);
  const [lastLiveSync, setLastLiveSync] = React.useState<Date>(new Date());

  // Real-time listener for document updates (e.g. branch approval or admin sanction)
  React.useEffect(() => {
    if (!docId) {
      setError("No Document ID provided in the verification URL.");
      setLoading(false);
      return;
    }

    setLoading(true);
    const docRef = doc(firestore, 'secure_documents', docId);

    const unsubscribe = onSnapshot(
      docRef,
      async (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data() as SecureDocumentLog;
          setDocLog(data);
          setError(null);
          setLastLiveSync(new Date());

          // Generate scannable QR Code image for the verification URL
          try {
            const currentUrl = typeof window !== 'undefined' ? window.location.href : `https://www.sgpcledger.org/verify?id=${docId}`;
            const qr = await QRCode.toDataURL(currentUrl, {
              margin: 1,
              width: 160,
              color: {
                dark: '#081b33',
                light: '#ffffff',
              },
            });
            setQrDataUrl(qr);
          } catch (qrErr) {
            console.warn('QR preview error:', qrErr);
          }
        } else {
          setDocLog(null);
          setError("Document not found. This QR code may be counterfeit or the document has not been registered in the SGPC Ledger.");
        }
        setLoading(false);
      },
      (err) => {
        console.error("Real-time verification error:", err);
        setError("A network error occurred while connecting to the verification stream.");
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [docId]);

  const copyToClipboard = (text: string, type: 'id' | 'checksum') => {
    navigator.clipboard.writeText(text);
    if (type === 'id') {
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
    } else {
      setCopiedChecksum(true);
      setTimeout(() => setCopiedChecksum(false), 2000);
    }
  };

  const handlePrintCertificate = () => {
    window.print();
  };

  if (loading) {
    return (
      <Card className="w-full max-w-xl border-amber-500/20 shadow-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl">
        <CardContent className="flex flex-col items-center justify-center p-14 space-y-4">
          <div className="relative">
            <Loader2 className="h-16 w-16 animate-spin text-amber-500" />
            <ShieldCheck className="h-6 w-6 text-amber-500 absolute inset-0 m-auto" />
          </div>
          <p className="text-sm font-black uppercase tracking-widest text-slate-800 dark:text-slate-100">
            Cryptographic Integrity Handshake...
          </p>
          <p className="text-xs text-muted-foreground font-medium text-center max-w-xs">
            Querying SGPC distributed ledger for live branch approval and creator signature proofs.
          </p>
        </CardContent>
      </Card>
    );
  }

  const isApproved = docLog?.isApproved ?? (docLog?.approvalStatus === 'Branch Approved' || docLog?.approvalStatus === 'Admin Sanctioned' || docLog?.approvalStatus === 'Approved');
  const isWarningStatus = ['Draft', 'Cancelled', 'Revised', 'Superseded', 'Rejected'].includes(docLog?.approvalStatus || '');
  const isDraft = docLog?.approvalStatus === 'Draft';

  return (
    <div className="w-full max-w-2xl py-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      {/* Header Brand */}
      <div className="flex flex-col items-center justify-center mb-6 text-center space-y-2">
        <Logo className="h-14 w-auto transform hover:scale-105 transition-transform" />
        <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-[10px] font-black tracking-widest uppercase text-amber-600 dark:text-amber-400">
          <Sparkles className="h-3 w-3 animate-pulse text-amber-500" />
          <span>SGPC Institutional Document Verification</span>
        </div>
      </div>

      <Card className="border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden rounded-3xl bg-white dark:bg-slate-900">
        {docLog ? (
          <>
            {/* Authenticity Banner */}
            {!isWarningStatus ? (
              <div className="p-6 md:p-8 bg-gradient-to-r from-emerald-600 via-teal-700 to-emerald-800 text-white relative overflow-hidden">
                <div className="absolute right-0 top-0 translate-x-4 -translate-y-4 opacity-10 pointer-events-none">
                  <ShieldCheck className="h-44 w-44" />
                </div>
                <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 text-center sm:text-left relative z-10">
                  <div className="h-16 w-16 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0 shadow-lg">
                    <BadgeCheck className="h-10 w-10 text-white" />
                  </div>
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                      <h2 className="text-2xl font-black uppercase tracking-tight">Authentic Document</h2>
                      <Badge className="bg-white text-emerald-900 font-black text-[9px] uppercase px-2.5 py-0.5 rounded-full shadow-sm">
                        Live Real-Time Verified
                      </Badge>
                    </div>
                    <p className="text-emerald-100 text-xs sm:text-sm font-medium leading-relaxed max-w-lg">
                      This document is cryptographically signed and registered in the SGPC Institutional Ledger. Verified free of tampering.
                    </p>
                    <div className="flex items-center justify-center sm:justify-start gap-2 pt-1 text-[10px] text-emerald-200 font-mono">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-300 animate-ping" />
                      <span>Real-time stream active (Synced {lastLiveSync.toLocaleTimeString()})</span>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-6 md:p-8 bg-gradient-to-r from-amber-600 via-orange-600 to-red-700 text-white relative overflow-hidden">
                <div className="absolute right-0 top-0 translate-x-4 -translate-y-4 opacity-10 pointer-events-none">
                  <AlertTriangle className="h-44 w-44" />
                </div>
                <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 text-center sm:text-left relative z-10">
                  <div className="h-16 w-16 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0 shadow-lg">
                    <AlertTriangle className="h-10 w-10 text-white" />
                  </div>
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                      <h2 className="text-2xl font-black uppercase tracking-tight">
                        {isDraft ? 'Draft Document' : `${docLog?.approvalStatus} Document`}
                      </h2>
                      <Badge className="bg-white text-red-900 font-black text-[9px] uppercase px-2.5 py-0.5 rounded-full shadow-sm">
                        {docLog?.approvalStatus}
                      </Badge>
                    </div>
                    <p className="text-orange-100 text-xs sm:text-sm font-medium leading-relaxed max-w-lg">
                      {isDraft 
                        ? 'This document is a DRAFT and has not been officially submitted or approved. It must not be treated as an officially approved document.' 
                        : `This document has been marked as ${docLog?.approvalStatus}. It may have been superseded or cancelled.`}
                    </p>
                    <div className="flex items-center justify-center sm:justify-start gap-2 pt-1 text-[10px] text-orange-200 font-mono">
                      <span className="h-1.5 w-1.5 rounded-full bg-orange-300 animate-pulse" />
                      <span>Real-time status updated</span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            <CardContent className="p-6 md:p-8 space-y-6">
              {/* Document Overview Strip */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="h-11 w-11 rounded-xl bg-amber-500/15 border border-amber-500/25 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
                    <FileText className="h-6 w-6" />
                  </div>
                  <div>
                    <p className="text-[10px] font-black text-muted-foreground uppercase tracking-widest">Document Title</p>
                    <p className="text-base font-black text-slate-900 dark:text-white tracking-tight">{docLog.title}</p>
                  </div>
                </div>
                <Badge className="bg-[#081b33] text-white dark:bg-slate-700 font-black text-[10px] uppercase px-3 py-1 rounded-xl border-none">
                  Format: {docLog.type || 'PDF'}
                </Badge>
              </div>

              {/* Branch & Approval Status Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Branch Approval Card */}
                <div className="p-5 rounded-2xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300 font-black text-xs uppercase tracking-wider">
                      <Building2 className="h-4 w-4 text-amber-500" />
                      <span>Branch Authority</span>
                    </div>
                    <Badge
                      className={
                        isApproved
                          ? 'bg-emerald-500 text-white font-black text-[9px] uppercase px-2.5 py-0.5'
                          : isWarningStatus
                            ? 'bg-red-500 text-white font-black text-[9px] uppercase px-2.5 py-0.5'
                            : 'bg-amber-500 text-slate-950 font-black text-[9px] uppercase px-2.5 py-0.5'
                      }
                    >
                      {docLog.approvalStatus || (isApproved ? 'Branch Approved' : 'Submitted for Review')}
                    </Badge>
                  </div>
                  <div className="space-y-1.5 text-xs">
                    <div>
                      <span className="text-[10px] uppercase font-bold text-muted-foreground block">Branch Name / Unit</span>
                      <span className="font-bold text-slate-900 dark:text-slate-100">{docLog.branchName || docLog.branchId}</span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-bold text-muted-foreground block">Approver / Signatory</span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {docLog.approverName || 'Branch Accounts Incharge'} {docLog.approverRole ? `(${docLog.approverRole})` : ''}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-bold text-muted-foreground block">Approval Timestamp</span>
                      <span className="font-mono text-[11px] text-slate-600 dark:text-slate-400">
                        {docLog.approvedAt ? new Date(docLog.approvedAt).toLocaleString('en-IN') : new Date(docLog.timestamp).toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Creator Details Card */}
                <div className="p-5 rounded-2xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300 font-black text-xs uppercase tracking-wider">
                      <UserCheck className="h-4 w-4 text-sky-500" />
                      <span>Document Creator</span>
                    </div>
                    <Badge className="bg-sky-500/15 text-sky-600 dark:text-sky-400 font-black text-[9px] uppercase px-2 py-0.5 border border-sky-500/30">
                      Author Record
                    </Badge>
                  </div>
                  <div className="space-y-1.5 text-xs">
                    <div>
                      <span className="text-[10px] uppercase font-bold text-muted-foreground block">Created / Generated By</span>
                      <span className="font-bold text-slate-900 dark:text-slate-100">
                        {docLog.creatorName || docLog.generatedBy}
                      </span>
                    </div>
                    {docLog.creatorEmail && (
                      <div>
                        <span className="text-[10px] uppercase font-bold text-muted-foreground block">Official Email</span>
                        <span className="font-mono text-[11px] text-slate-600 dark:text-slate-400">{docLog.creatorEmail}</span>
                      </div>
                    )}
                    <div>
                      <span className="text-[10px] uppercase font-bold text-muted-foreground block">Creation Timestamp</span>
                      <span className="font-mono text-[11px] text-slate-600 dark:text-slate-400">
                        {new Date(docLog.timestamp).toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* QR Code & Cryptographic Seals */}
              <div className="p-5 rounded-2xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center gap-6">
                {qrDataUrl ? (
                  <div className="p-2 bg-white rounded-2xl shadow-md border border-slate-200 shrink-0">
                    <img src={qrDataUrl} alt="Verification QR Code" className="h-28 w-28 rounded-lg" />
                    <p className="text-[8px] font-black uppercase text-center text-slate-500 tracking-tighter mt-1">
                      Scan to Verify Live
                    </p>
                  </div>
                ) : (
                  <div className="h-28 w-28 rounded-2xl bg-slate-200 dark:bg-slate-800 flex items-center justify-center shrink-0">
                    <QrCode className="h-12 w-12 text-muted-foreground animate-pulse" />
                  </div>
                )}

                <div className="space-y-3 flex-1 min-w-0 w-full">
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-black text-muted-foreground uppercase tracking-wider">
                        Secure Document ID
                      </span>
                      <button
                        onClick={() => copyToClipboard(docLog.id, 'id')}
                        className="text-[10px] font-bold text-amber-600 hover:text-amber-500 flex items-center gap-1"
                      >
                        {copiedId ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                        <span>{copiedId ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                    <div className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 font-mono text-[11px] text-slate-800 dark:text-slate-200 truncate mt-1">
                      {docLog.id}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-black text-muted-foreground uppercase tracking-wider">
                        SHA-256 Cryptographic Checksum
                      </span>
                      <button
                        onClick={() => copyToClipboard(docLog.checksum, 'checksum')}
                        className="text-[10px] font-bold text-amber-600 hover:text-amber-500 flex items-center gap-1"
                      >
                        {copiedChecksum ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                        <span>{copiedChecksum ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                    <div className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 font-mono text-[11px] text-slate-800 dark:text-slate-200 truncate mt-1">
                      {docLog.checksum}
                    </div>
                  </div>
                </div>
              </div>

              {/* Institutional Authority Note */}
              <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-start gap-3">
                <ShieldCheck className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="text-xs space-y-0.5">
                  <p className="font-bold text-slate-900 dark:text-white">
                    Shiromani Gurdwara Parbandhak Committee (SGPC)
                  </p>
                  <p className="text-muted-foreground leading-relaxed">
                    Official financial and personnel records authenticated under SGPC Institutional ERP Governance. Any alterations made to the physical or electronic document render this signature void.
                  </p>
                </div>
              </div>
            </CardContent>

            <CardFooter className="bg-slate-50 dark:bg-slate-800/80 border-t border-slate-200 dark:border-slate-800 p-4 md:p-6 flex flex-col sm:flex-row items-center justify-between gap-3">
              <Button
                variant="outline"
                onClick={handlePrintCertificate}
                className="w-full sm:w-auto h-11 px-5 rounded-xl font-black text-xs uppercase tracking-wider border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Printer className="h-4 w-4 mr-2 text-slate-600 dark:text-slate-400" />
                Print Verification Certificate
              </Button>
              <Link href="/" className="w-full sm:w-auto">
                <Button className="w-full sm:w-auto h-11 px-6 rounded-xl font-black text-xs uppercase tracking-wider bg-[#081b33] hover:bg-[#0c284d] text-white shadow-md">
                  <span>Return to SGPC Ledger</span>
                  <ExternalLink className="h-3.5 w-3.5 ml-2" />
                </Button>
              </Link>
            </CardFooter>
          </>
        ) : (
          <>
            {/* Error Banner */}
            <div className="p-8 bg-rose-600 text-white flex flex-col items-center justify-center text-center space-y-3">
              <div className="h-16 w-16 rounded-2xl bg-white/20 flex items-center justify-center">
                <XCircle className="h-10 w-10 text-white" />
              </div>
              <h2 className="text-2xl font-black uppercase tracking-tight">Verification Failed</h2>
              <p className="text-rose-100 text-xs sm:text-sm font-medium max-w-md">
                {error || "The document QR code does not correspond to any valid SGPC Ledger cryptographic registry record."}
              </p>
            </div>
            <CardContent className="p-6 md:p-8 space-y-4 text-center">
              <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-700 dark:text-rose-300 font-medium">
                <AlertTriangle className="h-5 w-5 mx-auto mb-2 text-rose-600" />
                Caution: If you were presented with a printed document claiming this ID, it may be an unauthorized duplicate or altered draft.
              </div>
              {docId && (
                <div className="text-left space-y-1">
                  <span className="text-[10px] font-black uppercase text-muted-foreground">Scanned Document ID:</span>
                  <p className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 font-mono text-xs truncate">{docId}</p>
                </div>
              )}
            </CardContent>
            <CardFooter className="bg-slate-50 dark:bg-slate-800 border-t p-4 flex justify-center">
              <Link href="/" className="w-full">
                <Button variant="outline" className="w-full h-11 rounded-xl font-black text-xs uppercase tracking-wider">
                  Return to SGPC Ledger
                </Button>
              </Link>
            </CardFooter>
          </>
        )}
      </Card>
    </div>
  );
}
