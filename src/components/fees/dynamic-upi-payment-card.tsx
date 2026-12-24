'use client';

import * as React from 'react';
import Image from 'next/image';
import { 
  QrCode, Copy, Check, ExternalLink, RefreshCw, AlertCircle, 
  ShieldCheck, CheckCircle2, Clock, Landmark, Sparkles, Smartphone,
  Info
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import type { Student } from '@/lib/types';

interface DynamicUpiPaymentCardProps {
  student: Student;
  amount: number;
  feeHeads?: any[];
  onPaymentVerified?: (data: { receiptNo: string; receiptId: string; utrNumber: string; amount: number }) => void;
  className?: string;
}

interface PaymentSessionState {
  paymentId: string;
  orderId: string;
  amount: string;
  payableAmount: number;
  vpa: string;
  payeeName: string;
  bankName: string;
  upiIntentUri: string;
  qrDataUrl: string;
  expiresAt: string;
}

export function DynamicUpiPaymentCard({
  student,
  amount,
  feeHeads = [],
  onPaymentVerified,
  className = '',
}: DynamicUpiPaymentCardProps) {
  const { toast } = useToast();

  const [isLoading, setIsLoading] = React.useState(false);
  const [session, setSession] = React.useState<PaymentSessionState | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [copiedVpa, setCopiedVpa] = React.useState(false);
  const [copiedLink, setCopiedLink] = React.useState(false);
  const [paymentStatus, setPaymentStatus] = React.useState<'idle' | 'pending' | 'verified' | 'expired'>('idle');
  const [verifiedData, setVerifiedData] = React.useState<{ receiptNo: string; utr: string } | null>(null);

  // Manual UTR submission state
  const [utrInput, setUtrInput] = React.useState('');
  const [isVerifyingUtr, setIsVerifyingUtr] = React.useState(false);

  // Track the previous amount to avoid stale QR codes
  const lastAmountRef = React.useRef<number>(0);
  const currentSessionIdRef = React.useRef<string | null>(null);

  /**
   * Generates or refreshes the dynamic UPI QR code whenever payable amount or student changes.
   */
  const generateQrCode = React.useCallback(async (targetAmount: number, force: boolean = false) => {
    if (!student || targetAmount <= 0) {
      setSession(null);
      setError(null);
      setPaymentStatus('idle');
      return;
    }

    if (!force && lastAmountRef.current === targetAmount && session && paymentStatus === 'pending') {
      return; // Amount unchanged, keep active session
    }

    setIsLoading(true);
    setError(null);
    setPaymentStatus('pending');
    setVerifiedData(null);

    const oldId = currentSessionIdRef.current || '';

    try {
      const res = await fetch('/api/banking/dynamic-qr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentId: student.id,
          studentName: student.name,
          admissionNo: student.admissionNo,
          className: student.className || (student as any).class || '',
          branchId: student.branchId,
          amount: targetAmount,
          feeHeads: feeHeads.map(h => ({
            id: h.id,
            name: h.name,
            dueAmount: h.dueAmount,
            paidAmount: h.paidAmount,
          })),
          oldPaymentId: oldId,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to generate dynamic payment QR');
      }

      lastAmountRef.current = targetAmount;
      currentSessionIdRef.current = data.paymentId;
      setSession(data);
      setPaymentStatus('pending');
    } catch (err: unknown) {
      console.error('[DynamicUpiPaymentCard Error]:', err);
      setError((err instanceof Error ? err.message : String(err)) || 'Unable to generate dynamic UPI QR code.');
      setSession(null);
    } finally {
      setIsLoading(false);
    }
  }, [student, feeHeads, session, paymentStatus]);

  // Trigger regeneration whenever the calculated amount changes
  React.useEffect(() => {
    generateQrCode(amount);
  }, [amount, generateQrCode]);

  // Real-time polling to detect bank credit / payment verification automatically
  React.useEffect(() => {
    if (!session?.paymentId || paymentStatus !== 'pending') return;

    let isMounted = true;
    const interval = setInterval(async () => {
      try {
        const res = await fetch(`/api/banking/dynamic-qr?paymentId=${session.paymentId}`);
        if (!res.ok) return;
        const data = await res.json();

        if (!isMounted) return;

        if (data.isVerified || data.status === 'verified') {
          setPaymentStatus('verified');
          setVerifiedData({
            receiptNo: data.receiptNo || 'VERIFIED',
            utr: data.utrNumber || 'BANK-MATCHED',
          });

          toast({
            title: '🎉 Payment Confirmed by Bank!',
            description: `Payment of ₹${data.amount} verified (UTR: ${data.utrNumber}). Receipt #${data.receiptNo} created.`,
          });

          if (onPaymentVerified) {
            onPaymentVerified({
              receiptNo: data.receiptNo,
              receiptId: data.receiptId,
              utrNumber: data.utrNumber,
              amount: data.amount,
            });
          }
          clearInterval(interval);
        } else if (data.status === 'expired') {
          setPaymentStatus('expired');
          clearInterval(interval);
        }
      } catch (err) {
        console.warn('[Status polling warning]:', err);
      }
    }, 3000);

    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [session?.paymentId, paymentStatus, onPaymentVerified, toast]);

  // 1-Click Copy functions
  const handleCopyVpa = () => {
    if (!session?.vpa) return;
    navigator.clipboard.writeText(session.vpa);
    setCopiedVpa(true);
    toast({ title: 'VPA Copied', description: `${session.vpa} copied to clipboard.` });
    setTimeout(() => setCopiedVpa(false), 2000);
  };

  const handleCopyLink = () => {
    if (!session?.upiIntentUri) return;
    navigator.clipboard.writeText(session.upiIntentUri);
    setCopiedLink(true);
    toast({ title: 'UPI Intent Link Copied', description: 'UPI deep link copied to clipboard.' });
    setTimeout(() => setCopiedLink(false), 2000);
  };

  // Instant UTR Verification Submit
  const handleVerifyUtr = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUtr = utrInput.trim().toUpperCase();
    if (!cleanUtr || cleanUtr.length < 6) {
      toast({
        title: 'Invalid UTR',
        description: 'Please enter a valid 12-digit Bank UTR or reference number (min 6 characters).',
        variant: 'destructive',
      });
      return;
    }

    if (!session) return;

    setIsVerifyingUtr(true);
    try {
      const res = await fetch('/api/coupi/bank-webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'match_utr',
          utrNumber: cleanUtr,
          amount: session.payableAmount,
          paymentId: session.paymentId,
          orderId: session.orderId,
          studentId: student.id,
          studentName: student.name,
          admissionNo: student.admissionNo,
          branchId: student.branchId,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to verify transaction with bank.');
      }

      // Only trust an explicit server-side verified result. Never infer success
      // from a user-entered UTR or from an HTTP 200 response alone.
      if (data.verified !== true || !data.receiptId || !data.receiptNo) {
        throw new Error(data.error || 'Bank credit has not been independently verified. No receipt has been issued.');
      }

      setPaymentStatus('verified');
      setVerifiedData({
        receiptNo: data.receiptNo,
        utr: cleanUtr,
      });

      toast({
        title: '✅ Bank Payment Verified',
        description: `Official receipt ${data.receiptNo} confirmed for ₹${session.amount}.`,
      });

      if (onPaymentVerified) {
        onPaymentVerified({
          receiptNo: data.receiptNo,
          receiptId: data.receiptId,
          utrNumber: cleanUtr,
          amount: session.payableAmount,
        });
      }
    } catch (err: unknown) {
      toast({
        title: 'Verification Failed',
        description: (err instanceof Error ? err.message : String(err)) || 'Could not verify payment UTR.',
        variant: 'destructive',
      });
    } finally {
      setIsVerifyingUtr(false);
    }
  };

  // If amount is 0 or negative
  if (amount <= 0) {
    return (
      <div className={`p-6 rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 text-center space-y-3 ${className}`}>
        <div className="h-12 w-12 rounded-2xl bg-sky-50 text-sky-600 flex items-center justify-center mx-auto border border-sky-100 shadow-sm">
          <QrCode className="h-6 w-6" />
        </div>
        <div>
          <h4 className="text-xs font-black uppercase text-slate-800 tracking-wider">
            Dynamic UPI QR Payment Ready
          </h4>
          <p className="text-xs text-slate-500 font-medium max-w-sm mx-auto mt-1">
            Select student fee components or enter fee adjustments above. The QR code updates dynamically as soon as the payable amount is calculated.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className={`rounded-2xl border border-sky-200/70 bg-gradient-to-b from-sky-50/50 via-white to-slate-50/60 shadow-lg overflow-hidden text-slate-900 ${className}`}>
      
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-sky-950 to-slate-900 text-white p-4 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-white/10 flex items-center justify-center text-amber-400 border border-white/15 shadow-sm">
            <QrCode className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-black uppercase tracking-wider text-white">Dynamic UPI Payment</span>
              <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-400/30 text-[10px] font-bold px-1.5 py-0">
                Live Dynamic
              </Badge>
            </div>
            <p className="text-[11px] text-slate-300 font-medium">
              Encodes Trust Bank Account & Student Details
            </p>
          </div>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() => generateQrCode(amount, true)}
          disabled={isLoading}
          className="h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white border-white/20 text-xs font-bold gap-1.5"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin text-sky-400' : ''}`} />
          <span>Refresh</span>
        </Button>
      </div>

      <div className="p-5 space-y-5">
        
        {/* Verification Success Celebration Banner */}
        {paymentStatus === 'verified' && verifiedData && (
          <div className="p-4 rounded-xl bg-emerald-50 border-2 border-emerald-500 text-emerald-950 flex items-start gap-3 shadow-md animate-in fade-in duration-300">
            <CheckCircle2 className="h-6 w-6 text-emerald-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="text-sm font-black uppercase tracking-wide text-emerald-900">
                Payment Confirmed & Verified by Bank
              </div>
              <p className="text-xs font-medium text-emerald-800">
                UTR <span className="font-mono font-black">{verifiedData.utr}</span> matched successfully. Official SGPC Ledger Receipt <span className="font-mono font-black">{verifiedData.receiptNo}</span> has been issued and linked to this fee ledger.
              </p>
            </div>
          </div>
        )}

        {/* Error Notification */}
        {error && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-900 flex items-start gap-2.5 text-xs">
            <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
            <p className="font-medium">{error}</p>
          </div>
        )}

        {/* QR Code and Payment Details Layout */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-center">
          
          {/* QR Display Card */}
          <div className="flex flex-col items-center justify-center p-4 bg-white rounded-2xl border border-slate-200/90 shadow-sm relative">
            
            {isLoading ? (
              <div className="h-56 w-56 flex flex-col items-center justify-center gap-2 text-slate-400">
                <RefreshCw className="h-8 w-8 animate-spin text-sky-600" />
                <span className="text-xs font-bold text-slate-600">Generating Dynamic QR...</span>
                <span className="text-[10px] text-slate-400">Encoding amount ₹{amount.toFixed(2)}</span>
              </div>
            ) : session?.qrDataUrl ? (
              <div className="space-y-2 text-center">
                <div className="relative inline-block p-2 bg-white rounded-2xl border-2 border-slate-900 shadow-md">
                  <Image 
                    src={session.qrDataUrl} 
                    alt={`UPI QR Code for ₹${session.amount}`} 
                    width={220} 
                    height={220}
                    className="rounded-lg"
                    priority
                  />
                  {paymentStatus === 'verified' && (
                    <div className="absolute inset-0 bg-emerald-950/80 backdrop-blur-sm rounded-xl flex flex-col items-center justify-center text-white p-3">
                      <CheckCircle2 className="h-10 w-10 text-emerald-400 mb-1" />
                      <span className="font-black text-xs uppercase tracking-wider">Paid & Reconciled</span>
                      <span className="text-[10px] text-emerald-200 font-mono mt-0.5">{verifiedData?.receiptNo}</span>
                    </div>
                  )}
                </div>
                <div className="flex items-center justify-center gap-1.5 text-[11px] font-bold text-slate-600">
                  <Smartphone className="h-3.5 w-3.5 text-sky-600" />
                  <span>Scan with GPay, PhonePe, Paytm, BHIM, or any UPI App</span>
                </div>
              </div>
            ) : (
              <div className="h-56 w-56 flex items-center justify-center text-xs text-slate-400 font-medium">
                QR not generated
              </div>
            )}
          </div>

          {/* Trust Account & Fee Metadata Breakdown */}
          <div className="space-y-3.5 text-xs">
            
            {/* Amount Badge */}
            <div className="p-3.5 rounded-xl bg-slate-900 text-white shadow-md space-y-0.5">
              <span className="text-[10px] font-black uppercase tracking-wider text-sky-300">
                Payable Fee Amount
              </span>
              <div className="text-2xl font-black text-white flex items-baseline gap-1">
                <span>₹</span>
                <span>{session ? session.amount : amount.toFixed(2)}</span>
                <span className="text-xs font-bold text-slate-400 ml-1">INR</span>
              </div>
            </div>

            {/* Beneficiary Trust Account */}
            <div className="p-3 rounded-xl bg-white border border-slate-200/90 shadow-sm space-y-1.5">
              <div className="flex items-center gap-1.5 text-slate-500 font-black uppercase text-[10px]">
                <Landmark className="h-3.5 w-3.5 text-sky-700" />
                <span>Configured Trust Beneficiary</span>
              </div>
              <div className="font-black text-slate-900 text-xs leading-snug">
                {session?.payeeName || 'SGPC Ledger Trust Account'}
              </div>
              {session?.bankName && (
                <div className="text-[11px] text-slate-500 font-medium">
                  Bank: <span className="font-bold text-slate-700">{session.bankName}</span>
                </div>
              )}
              {session?.vpa && (
                <div className="flex items-center justify-between pt-1 border-t border-slate-100">
                  <span className="text-[11px] font-mono font-bold text-slate-800">
                    {session.vpa}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleCopyVpa}
                    className="h-6 text-[10px] font-bold text-sky-700 hover:text-sky-800 hover:bg-sky-50 px-2 rounded-md"
                  >
                    {copiedVpa ? <Check className="h-3 w-3 mr-1 text-emerald-600" /> : <Copy className="h-3 w-3 mr-1" />}
                    {copiedVpa ? 'Copied' : 'Copy VPA'}
                  </Button>
                </div>
              )}
            </div>

            {/* Student Association Metadata */}
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 space-y-1">
              <div className="text-[10px] font-black uppercase text-slate-500">Student & Payment Reference</div>
              <div className="font-bold text-slate-900">
                {student.name} <span className="text-slate-500 font-medium">({student.admissionNo})</span>
              </div>
              {(student.className || (student as any).class) && (
                <div className="text-[11px] text-slate-600">
                  Class: <span className="font-bold text-slate-800">{student.className || (student as any).class}</span>
                </div>
              )}
              {session?.orderId && (
                <div className="text-[10px] font-mono text-slate-500 pt-0.5 truncate">
                  Ref: <span className="font-bold text-slate-700">{session.orderId}</span>
                </div>
              )}
            </div>

            {/* Action Buttons for Mobile / Desk */}
            <div className="flex gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleCopyLink}
                disabled={!session?.upiIntentUri}
                className="flex-1 h-8 rounded-lg text-xs font-bold border-slate-300 hover:bg-slate-100 text-slate-800"
              >
                {copiedLink ? <Check className="h-3.5 w-3.5 mr-1 text-emerald-600" /> : <Copy className="h-3.5 w-3.5 mr-1" />}
                {copiedLink ? 'Link Copied' : 'Copy UPI Link'}
              </Button>

              {session?.upiIntentUri && (
                <a
                  href={session.upiIntentUri}
                  className="inline-flex items-center justify-center flex-1 h-8 rounded-lg text-xs font-bold bg-sky-700 hover:bg-sky-800 text-white shadow-sm"
                >
                  <ExternalLink className="h-3.5 w-3.5 mr-1" />
                  Pay in App
                </a>
              )}
            </div>

          </div>
        </div>

        {/* Manual UTR Match & Verification Sub-Panel */}
        {paymentStatus !== 'verified' && (
          <form onSubmit={handleVerifyUtr} className="pt-2 border-t border-slate-200/80">
            <div className="flex flex-col sm:flex-row gap-2 items-center">
              <div className="relative flex-1 w-full">
                <Input
                  value={utrInput}
                  onChange={e => setUtrInput(e.target.value)}
                  placeholder="Enter 12-digit UTR from parent's UPI app (e.g. 429182749102)"
                  className="h-10 text-xs font-mono font-bold bg-white border-slate-300 rounded-xl uppercase tracking-wider"
                />
              </div>
              <Button
                type="submit"
                disabled={isVerifyingUtr || !utrInput.trim()}
                className="h-10 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black uppercase tracking-wider shadow-md w-full sm:w-auto shrink-0"
              >
                {isVerifyingUtr ? (
                  <RefreshCw className="h-3.5 w-3.5 mr-1.5 animate-spin text-sky-400" />
                ) : (
                  <ShieldCheck className="h-4 w-4 mr-1.5 text-emerald-400" />
                )}
                Verify UTR with Bank
              </Button>
            </div>
            <p className="text-[10px] text-slate-500 mt-1.5">
              Live Bank Reconciliation automatically listens for incoming bank credits. Cashiers or parents can also enter the bank reference number above for instant verification.
            </p>
          </form>
        )}

      </div>
    </div>
  );
}
