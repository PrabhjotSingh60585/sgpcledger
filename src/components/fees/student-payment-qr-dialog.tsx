'use client';

import * as React from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { 
  QrCode, Copy, CheckCircle2, Share2, ExternalLink, IndianRupee, 
  Smartphone, ShieldCheck, CreditCard, Sparkles, Loader2, Check,
  Landmark, Building2, Settings, ArrowUpRight
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useFirestore } from '@/firebase/provider';
import { doc, getDoc } from 'firebase/firestore';
import type { Student, BranchGatewayConfig, FeeStructure, StudentReceipt } from '@/lib/types';
import { buildStudentFeeReport } from '@/lib/student-fee-report';
import { openRazorpayCheckout } from '@/lib/razorpay';
import { BranchGatewayConfigDialog } from './branch-gateway-config-dialog';
import { DynamicUpiPaymentCard } from './dynamic-upi-payment-card';

interface StudentPaymentQrDialogProps {
  student: Student;
  trigger?: React.ReactNode;
  defaultAmount?: number;
}

export function StudentPaymentQrDialog({ student, trigger, defaultAmount = 0 }: StudentPaymentQrDialogProps) {
  const [open, setOpen] = React.useState(false);
  const [copied, setCopied] = React.useState(false);
  const [copiedSgpc, setCopiedSgpc] = React.useState(false);
  const [copiedKey, setCopiedKey] = React.useState<string | null>(null);
  const [upiVpa, setUpiVpa] = React.useState('');
  const [instituteName, setInstituteName] = React.useState('SGPC Institution');
  const [receivingAccount, setReceivingAccount] = React.useState<any>(null);
  const [customAmount, setCustomAmount] = React.useState<number>(defaultAmount);
  const [eligibleOutstanding, setEligibleOutstanding] = React.useState<number | null>(null);
  const [feeLimitLoading, setFeeLimitLoading] = React.useState(false);
  const [isRazorpayProcessing, setIsRazorpayProcessing] = React.useState(false);
  const [razorpayKeyId, setRazorpayKeyId] = React.useState('');
  
  // SGPC Gateway State
  const [sgpcConfig, setSgpcConfig] = React.useState<BranchGatewayConfig | null>(null);
  const [isSgpcConfigured, setIsSgpcConfigured] = React.useState(false);
  const [isSgpcLoading, setIsSgpcLoading] = React.useState(false);
  const [isSetupDialogOpen, setIsSetupDialogOpen] = React.useState(false);

  const { toast } = useToast();
  const db = useFirestore();

  const configuredOrigin = process.env.NEXT_PUBLIC_APP_URL || 'https://www.sgpcledger.org';
  const origin = (() => {
    try {
      const parsed = new URL(configuredOrigin);
      if (!['http:', 'https:'].includes(parsed.protocol) || parsed.hostname === 'localhost' || parsed.hostname.endsWith('.localhost') || parsed.hostname === '127.0.0.1' || parsed.hostname.startsWith('127.') || parsed.hostname === '0.0.0.0') return 'https://www.sgpcledger.org';
      return parsed.origin;
    } catch {
      return 'https://www.sgpcledger.org';
    }
  })();
  const paymentUrl = React.useMemo(() => {
    const base = `${origin}/pay/${student.id}`;
    return customAmount > 0 ? `${base}?amount=${customAmount}` : base;
  }, [origin, student.id, customAmount]);

  // Compute official SGPC Gateway Portal URL
  const sgpcPortalUrl = React.useMemo(() => {
    const configuredBase = sgpcConfig?.portalUrl?.trim();
    if (configuredBase && configuredBase.startsWith('http')) {
      try {
        const url = new URL(configuredBase);
        url.searchParams.set('gateway', 'sgpc');
        url.searchParams.set('studentId', student.id);
        url.searchParams.set('admissionNo', student.admissionNo);
        url.searchParams.set('branchId', student.branchId);
        if (customAmount > 0) url.searchParams.set('amount', customAmount.toString());
        if (sgpcConfig?.merchantId) url.searchParams.set('merchantId', sgpcConfig.merchantId);
        return url.toString();
      } catch {}
    }
    const base = `${origin}/pay/${student.id}`;
    const params = new URLSearchParams({
      gateway: 'sgpc',
      studentId: student.id,
      admissionNo: student.admissionNo,
      branchId: student.branchId,
    });
    if (customAmount > 0) params.set('amount', customAmount.toString());
    if (sgpcConfig?.merchantId) params.set('merchantId', sgpcConfig.merchantId);
    return `${base}?${params.toString()}`;
  }, [origin, student.id, student.admissionNo, student.branchId, customAmount, sgpcConfig]);

  React.useEffect(() => {
    if (eligibleOutstanding === null || feeLimitLoading) return;
    setCustomAmount(current => Math.min(Math.max(0, current), eligibleOutstanding));
  }, [eligibleOutstanding, feeLimitLoading]);

  React.useEffect(() => {
    if (defaultAmount > 0) {
      setCustomAmount(defaultAmount);
    }
  }, [defaultAmount]);

  React.useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setFeeLimitLoading(true);
    fetch('/api/auth/student-access', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      cache: 'no-store',
      body: JSON.stringify({ action: 'payment-fee-ledger', studentId: student.id }),
    })
      .then(async response => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.success) throw new Error(data.error || 'Unable to calculate outstanding fee.');
        const structures = Array.isArray(data.feeStructures) ? data.feeStructures as FeeStructure[] : [];
        const receipts = Array.isArray(data.receipts) ? data.receipts as StudentReceipt[] : [];
        const report = buildStudentFeeReport({
          student: {
            ...student,
            ...(data.studentClassName && !student.className && !student.currentClass ? { className: String(data.studentClassName) } : {}),
          },
          studentReceipts: receipts.filter(r => r.status !== 'Cancelled' && r.onlinePaymentStatus !== 'pending_verification' && !(r.source === 'online_upi' && r.onlinePaymentStatus !== 'verified')),
          feeStructures: structures,
          monthsElapsed: 12,
        });
        if (cancelled) return;
        setEligibleOutstanding(report.hasFeeStructure ? Math.max(0, Math.round((report.totalBalance || 0) * 100) / 100) : 0);
      })
      .catch(() => {
        if (!cancelled) setEligibleOutstanding(null);
      })
      .finally(() => {
        if (!cancelled) setFeeLimitLoading(false);
      });
    return () => { cancelled = true; };
  }, [open, student]);

  React.useEffect(() => {
    if (!open) return;

    // 1. Load active SGPC Gateway configuration for this branch
    setIsSgpcLoading(true);
    fetch(`/api/banking/sgpc-gateway?branchId=${encodeURIComponent(student.branchId)}`)
      .then(res => res.json())
      .then(data => {
        if (data.success && data.config) {
          setSgpcConfig(data.config);
          setIsSgpcConfigured(Boolean(data.isConfigured));
          if (data.config.payeeName) setInstituteName(data.config.payeeName);
          if (data.config.upiVpa && !upiVpa) setUpiVpa(data.config.upiVpa);
        } else {
          setSgpcConfig(null);
          setIsSgpcConfigured(false);
        }
      })
      .catch(() => {
        setIsSgpcConfigured(false);
      })
      .finally(() => {
        setIsSgpcLoading(false);
      });

    // 2. Load active receiving account (Trust Bank / UPI)
    fetch(`/api/coupi/accounts/public?branchId=${student.branchId}`)
      .then(res => res.json())
      .then(data => {
        if (data.success && data.account) {
          setReceivingAccount(data.account);
          if (data.account.payeeName) setInstituteName(data.account.payeeName);
          if (data.account.upiId) setUpiVpa(data.account.upiId);
        }
      })
      .catch(() => {});

    // 3. Load UPI config fallback
    if (db) {
      getDoc(doc(db, 'system_settings', 'upi_config'))
        .then(snap => {
          if (snap.exists()) {
            const data = snap.data();
            const branchConfig = data?.branches?.[student.branchId];
            if (!upiVpa) setUpiVpa(branchConfig?.vpa || data?.globalVpa || '');
            if (instituteName === 'SGPC Institution') {
              setInstituteName(branchConfig?.name || data?.globalName || 'SGPC Institution');
            }
          }
        })
        .catch(() => {});
    }

    // 4. Load Razorpay config
    fetch(`/api/razorpay/config?branchId=${student.branchId}`)
      .then(res => res.json())
      .then(data => {
        if (data.success && data.keyId) {
          setRazorpayKeyId(data.keyId);
        }
      })
      .catch(() => {});
  }, [db, open, student.branchId]);

  const upiLink = React.useMemo(() => {
    const vpa = (sgpcConfig?.upiVpa) || upiVpa || 'institution@upi';
    const params = new URLSearchParams({
      pa: vpa,
      pn: sgpcConfig?.payeeName || instituteName,
      // UPI remarks should prefill student name, father's name, class and reference.
      // UPI apps commonly limit the remarks field to about 80 characters.
      tn: `Student:${student.name || ''} Father:${student.fatherName || ''} Class:${student.className || student.currentClass || ''} Ref:${String(student.admissionNo || student.id || '').replace(/\s+/g, '').slice(0, 20)}`
        .replace(/\s+/g, ' ').trim().slice(0, 80),
      cu: 'INR',
      tr: `SGPC-${String(student.admissionNo || student.id).replace(/[^a-zA-Z0-9]/g, '').slice(0, 24)}`,
    });
    if (customAmount > 0) params.set('am', customAmount.toFixed(2));
    return `upi://pay?${params.toString().replace(/\+/g, '%20')}`;
  }, [sgpcConfig, upiVpa, instituteName, student.admissionNo, customAmount]);

  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(upiLink)}&margin=2`;

  const handleCopyLink = () => {
    navigator.clipboard.writeText(paymentUrl);
    setCopied(true);
    toast({ title: '📋 Payment Link Copied', description: `Direct payment link copied with prefilled amount ₹${customAmount || 0}.` });
    setTimeout(() => setCopied(false), 2500);
  };

  const handleCopySgpcLink = () => {
    navigator.clipboard.writeText(sgpcPortalUrl);
    setCopiedSgpc(true);
    toast({ 
      title: '📋 SGPC Gateway Link Copied', 
      description: `Official SGPC Gateway portal link copied for ${student.name} (₹${customAmount || 0}).` 
    });
    setTimeout(() => setCopiedSgpc(false), 2500);
  };

  const handleWhatsAppShare = () => {
    const parentPhone = student.fatherPhone || student.phoneNumber || student.parentPhone || '';
    const cleanPhone = parentPhone.replace(/\D/g, '');
    const phoneParam = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
    const amountText = customAmount > 0 ? ` of ₹${customAmount}` : '';
    const bankDetailsText = receivingAccount?.accountNumber 
      ? `\n\nOfficial Trust Bank Account:\n• Payee: ${receivingAccount.payeeName || instituteName}\n• Bank: ${receivingAccount.bankName || 'Trust Bank'}\n• A/C No: ${receivingAccount.accountNumber}\n• IFSC: ${receivingAccount.ifscCode}`
      : (upiVpa ? `\n\nOfficial UPI ID: ${upiVpa}` : '');
    const msg = encodeURIComponent(
      `Dear Parent, please complete the fee payment${amountText} for ${student.name} (Admission No: ${student.admissionNo}) using this secure portal:\n${paymentUrl}${bankDetailsText}\n\nSupports instant online payment via NetBanking, IMPS, NEFT, UPI or Card.`
    );
    const waUrl = phoneParam ? `https://wa.me/${phoneParam}?text=${msg}` : `https://wa.me/?text=${msg}`;
    window.open(waUrl, '_blank');
  };

  const handleSgpcWhatsAppShare = () => {
    const parentPhone = student.fatherPhone || student.phoneNumber || student.parentPhone || '';
    const cleanPhone = parentPhone.replace(/\D/g, '');
    const phoneParam = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
    const amountText = customAmount > 0 ? ` of ₹${customAmount}` : '';
    const merchantText = sgpcConfig?.merchantId ? `\n• Branch Merchant ID: ${sgpcConfig.merchantId}` : '';
    const bankText = sgpcConfig?.accountNumber 
      ? `\n• Settlement: ${sgpcConfig.bankName} (A/C: ${sgpcConfig.accountNumber}, IFSC: ${sgpcConfig.ifscCode})` 
      : '';
    const msg = encodeURIComponent(
      `Dear Parent, please complete the fee payment${amountText} for ${student.name} (Admission No: ${student.admissionNo}) using the official SGPC Institutional Gateway Portal:\n\n${sgpcPortalUrl}${merchantText}${bankText}\n\nSupports instant NetBanking, UPI, and Card fee settlement.`
    );
    const waUrl = phoneParam ? `https://wa.me/${phoneParam}?text=${msg}` : `https://wa.me/?text=${msg}`;
    window.open(waUrl, '_blank');
  };

  const handleInstantRazorpay = async () => {
    if (!customAmount || customAmount <= 0) {
      toast({ variant: 'destructive', title: 'Amount Required', description: 'Please enter a preset fee amount before launching checkout.' });
      return;
    }

    setIsRazorpayProcessing(true);
    try {
      const orderRes = await fetch('/api/razorpay/order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentId: student.id,
          studentName: student.name,
          admissionNo: student.admissionNo,
          branchId: student.branchId,
          amount: customAmount,
          period: 'Counter Collection',
        }),
      });

      const orderData = await orderRes.json();
      if (!orderData.success) throw new Error(orderData.error || 'Failed to create order');

      await openRazorpayCheckout({
        key: orderData.keyId || razorpayKeyId,
        amount: orderData.amount,
        currency: orderData.currency || 'INR',
        name: instituteName || 'SGPC Ledger',
        description: `Fee Payment - ${student.name} (${student.admissionNo})`,
        order_id: orderData.orderId,
        prefill: {
          name: student.fatherName || student.name,
          contact: student.fatherPhone || student.phoneNumber,
        },
        notes: {
          studentId: student.id,
          admissionNo: student.admissionNo,
        },
        theme: { color: '#ea580c' },
        handler: async (response) => {
          const verifyRes = await fetch('/api/razorpay/verify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              orderId: response.razorpay_order_id,
              paymentId: response.razorpay_payment_id,
              signature: response.razorpay_signature,
              studentId: student.id,
              studentName: student.name,
              admissionNo: student.admissionNo,
              branchId: student.branchId,
              amount: customAmount,
              period: 'Counter Collection',
              payerName: student.fatherName || student.name,
              payerPhone: student.fatherPhone || student.phoneNumber,
            }),
          });

          const verifyData = await verifyRes.json();
          if (verifyData.success) {
            toast({
              title: '✅ Online Fee Realized',
              description: `Receipt ${verifyData.receiptNo} created for ${student.name}.`,
            });
            setOpen(false);
          }
        },
        modal: {
          ondismiss: () => setIsRazorpayProcessing(false),
        },
      });
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Payment Launch Failed', description: e.message });
    } finally {
      setIsRazorpayProcessing(false);
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          {trigger || (
            <Button variant="outline" size="sm" className="h-8 rounded-xl font-black text-xs gap-1.5 border-amber-500/30 text-amber-700 hover:bg-amber-50 shadow-sm">
              <CreditCard className="h-3.5 w-3.5 text-amber-600" />
              <span>Collect Online</span>
            </Button>
          )}
        </DialogTrigger>
        <DialogContent className="sm:max-w-[500px] rounded-3xl border-none shadow-2xl p-0 overflow-hidden text-slate-900 bg-white">
          <DialogHeader className="p-5 bg-gradient-to-r from-amber-600 via-amber-500 to-yellow-600 text-white shrink-0">
            <div className="flex items-center justify-between">
              <Badge className="bg-white/20 text-white border-none text-[9px] font-black uppercase tracking-wider flex items-center gap-1">
                <ShieldCheck className="h-3 w-3" /> Online Fee Collection
              </Badge>
              <span className="text-[10px] font-mono text-white/90">{student.admissionNo}</span>
            </div>
            <DialogTitle className="text-xl font-black tracking-tight text-white mt-1">
              {student.name}
            </DialogTitle>
            <DialogDescription className="text-xs font-medium text-white/90">
              {student.fatherName ? `S/O ${student.fatherName} • ` : ''}SGPC Official Gateway &amp; Institutional Channels
            </DialogDescription>
          </DialogHeader>

          <div className="p-5 space-y-4">
            {/* Preset Amount */}
            <div className="space-y-1">
              <Label className="text-[10px] font-black uppercase tracking-wider text-slate-500">Collection Amount (₹)</Label>
              <div className="relative">
                <IndianRupee className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-amber-600" />
                <Input
                  type="number"
                  min="0"
                  max={eligibleOutstanding ?? undefined}
                  step="0.01"
                  placeholder={feeLimitLoading ? 'Calculating outstanding fee…' : 'Enter fee amount'}
                  className="pl-9 h-10 rounded-xl font-black text-sm bg-slate-50 border-slate-200"
                  value={customAmount > 0 ? customAmount : ''}
                  disabled={feeLimitLoading || eligibleOutstanding === null}
                  onChange={e => {
                    const raw = e.target.value;
                    if (!raw.trim()) { setCustomAmount(0); return; }
                    const parsed = Number(raw);
                    if (!Number.isFinite(parsed) || parsed < 0) return;
                    setCustomAmount(Math.min(parsed, eligibleOutstanding ?? 0));
                  }}
                  onBlur={() => setCustomAmount(current => eligibleOutstanding === null ? 0 : Math.min(Math.max(0, current), eligibleOutstanding))}
                />
                <p className="mt-1 text-[10px] text-slate-500">
                  {feeLimitLoading ? 'Calculating total outstanding fee…' : eligibleOutstanding === null ? 'Outstanding fee limit could not be verified. Refresh or contact the school office.' : 'Maximum eligible payment: ₹' + eligibleOutstanding.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </p>
              </div>
            </div>

            <Tabs defaultValue="sgpc" className="w-full">
              <TabsList className={`grid ${receivingAccount?.accountNumber ? 'grid-cols-4' : 'grid-cols-3'} bg-slate-100 p-1 rounded-xl`}>
                <TabsTrigger value="sgpc" className="rounded-lg text-[10px] font-black uppercase tracking-wider gap-1 data-[state=active]:bg-amber-600 data-[state=active]:text-white text-amber-800">
                  <ShieldCheck className="h-3 w-3" /> SGPC
                </TabsTrigger>
                {receivingAccount?.accountNumber && (
                  <TabsTrigger value="bank" className="rounded-lg text-[10px] font-black uppercase tracking-wider gap-1 data-[state=active]:bg-white data-[state=active]:text-sky-600">
                    <Landmark className="h-3 w-3" /> Trust
                  </TabsTrigger>
                )}
                <TabsTrigger value="razorpay" className="rounded-lg text-[10px] font-black uppercase tracking-wider gap-1 data-[state=active]:bg-white data-[state=active]:text-orange-600">
                  <Sparkles className="h-3 w-3" /> Razorpay
                </TabsTrigger>
                <TabsTrigger value="upi" className="rounded-lg text-[10px] font-black uppercase tracking-wider gap-1 data-[state=active]:bg-white data-[state=active]:text-emerald-600">
                  <QrCode className="h-3 w-3" /> QR
                </TabsTrigger>
              </TabsList>

              {/* TAB 0: SGPC OFFICIAL GATEWAY */}
              <TabsContent value="sgpc" className="space-y-3 pt-2 m-0 focus-visible:ring-0">
                {isSgpcLoading ? (
                  <div className="p-6 flex flex-col items-center justify-center space-y-2 bg-amber-50/50 rounded-2xl border border-amber-100">
                    <Loader2 className="h-6 w-6 animate-spin text-amber-600" />
                    <p className="text-xs font-bold text-amber-800">Checking SGPC Gateway link...</p>
                  </div>
                ) : isSgpcConfigured && sgpcConfig ? (
                  <div className="p-3.5 bg-gradient-to-br from-amber-50/90 via-amber-50/50 to-yellow-50/80 border border-amber-200/90 rounded-2xl space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <Badge className="bg-amber-600 text-white font-black text-[9px] uppercase tracking-wider gap-1">
                          <ShieldCheck className="h-2.5 w-2.5" /> SGPC Gateway Active
                        </Badge>
                        <span className="text-[10px] font-mono font-bold text-amber-950">
                          {sgpcConfig.merchantId}
                        </span>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setIsSetupDialogOpen(true)}
                        className="h-6 text-[10px] font-bold text-amber-800 hover:text-amber-950 hover:bg-amber-100/70 px-2 rounded-lg gap-1"
                      >
                        <Settings className="h-3 w-3" /> Edit Account
                      </Button>
                    </div>

                    <div className="space-y-1 font-mono text-[11px] bg-white/90 p-2.5 rounded-xl border border-amber-100">
                      <div className="flex items-center justify-between text-slate-700">
                        <span className="font-sans text-[10px] text-slate-500 font-bold">Payee:</span>
                        <span className="font-bold truncate max-w-[210px] text-slate-900">{sgpcConfig.payeeName}</span>
                      </div>
                      <div className="flex items-center justify-between text-slate-700">
                        <span className="font-sans text-[10px] text-slate-500 font-bold">Settlement A/C:</span>
                        <span className="font-black text-amber-900">
                          {sgpcConfig.accountNumber} ({sgpcConfig.bankName})
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-slate-700">
                        <span className="font-sans text-[10px] text-slate-500 font-bold">IFSC Code:</span>
                        <span className="font-bold text-slate-800">{sgpcConfig.ifscCode}</span>
                      </div>
                      {sgpcConfig.upiVpa && (
                        <div className="flex items-center justify-between text-slate-700">
                          <span className="font-sans text-[10px] text-slate-500 font-bold">Gateway UPI:</span>
                          <span className="font-bold text-emerald-700">{sgpcConfig.upiVpa}</span>
                        </div>
                      )}
                    </div>

                    {/* SGPC Portal Link with quick copy */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <Label className="text-[10px] font-black uppercase tracking-wider text-amber-900">
                          Official SGPC Gateway Link
                        </Label>
                        <span className="text-[9px] text-amber-700 font-medium">Prefilled for {student.admissionNo}</span>
                      </div>
                      <div className="flex gap-1.5">
                        <Input
                          readOnly
                          value={sgpcPortalUrl}
                          className="h-8 rounded-xl font-mono text-[11px] bg-white border-amber-200 truncate"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          onClick={handleCopySgpcLink}
                          className="h-8 w-8 shrink-0 rounded-xl hover:bg-amber-100 hover:text-amber-800 border-amber-200"
                        >
                          {copiedSgpc ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5 text-amber-700" />}
                        </Button>
                      </div>
                    </div>

                    {/* SGPC Direct Actions */}
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <Button
                        type="button"
                        onClick={() => window.open(sgpcPortalUrl, '_blank')}
                        className="h-9 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-black text-[11px] uppercase tracking-wider gap-1.5 shadow-sm"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Launch Portal
                      </Button>
                      <Button
                        type="button"
                        onClick={handleSgpcWhatsAppShare}
                        className="h-9 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-[11px] uppercase tracking-wider gap-1.5 shadow-sm"
                      >
                        <Share2 className="h-3.5 w-3.5" />
                        WhatsApp Link
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="p-4 bg-amber-50/70 border border-dashed border-amber-300 rounded-2xl space-y-2.5 text-center">
                    <div className="h-10 w-10 mx-auto rounded-2xl bg-amber-100 flex items-center justify-center text-amber-700">
                      <ShieldCheck className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-xs font-black text-amber-950">Branch SGPC Gateway Not Setup</p>
                      <p className="text-[11px] text-amber-800/80 mt-0.5 leading-relaxed">
                        Each SGPC branch can link its own merchant identification, dedicated fee portal, and official settlement bank account.
                      </p>
                    </div>
                    <Button
                      type="button"
                      onClick={() => setIsSetupDialogOpen(true)}
                      className="w-full h-10 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-black text-xs uppercase tracking-wider gap-1.5 shadow-md"
                    >
                      <Settings className="h-3.5 w-3.5" />
                      Setup Branch Gateway Account
                    </Button>
                  </div>
                )}
              </TabsContent>

              {/* TAB 1: TRUST BANK TRANSFER */}
              {receivingAccount?.accountNumber && (
                <TabsContent value="bank" className="space-y-2 pt-2 m-0 focus-visible:ring-0">
                  <div className="p-3 bg-sky-50/70 border border-sky-200 rounded-2xl space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-black text-sky-950 uppercase text-[10px]">Official School Trust Account</span>
                      <Badge className="bg-sky-600 text-white text-[9px] uppercase font-bold">
                        {receivingAccount.accountType || 'TRUST'}
                      </Badge>
                    </div>

                    <div className="space-y-1.5 font-mono text-[11px]">
                      <div className="flex items-center justify-between bg-white p-1.5 rounded-lg border border-sky-100">
                        <span className="text-slate-500 font-sans text-[10px]">Beneficiary:</span>
                        <span className="font-bold text-slate-800 truncate max-w-[200px]">{receivingAccount.payeeName || instituteName}</span>
                      </div>

                      <div className="flex items-center justify-between bg-white p-1.5 rounded-lg border border-sky-100">
                        <span className="text-slate-500 font-sans text-[10px]">Bank:</span>
                        <span className="font-bold text-slate-800">{receivingAccount.bankName || 'Trust Bank'}</span>
                      </div>

                      <div className="flex items-center justify-between bg-white p-1.5 rounded-lg border border-sky-100">
                        <span className="text-slate-500 font-sans text-[10px]">A/C Number:</span>
                        <div className="flex items-center gap-1">
                          <span className="font-black text-sky-700">{receivingAccount.accountNumber}</span>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(receivingAccount.accountNumber);
                              setCopiedKey('acc');
                              setTimeout(() => setCopiedKey(null), 2000);
                            }}
                            className="text-slate-400 hover:text-sky-600"
                          >
                            {copiedKey === 'acc' ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between bg-white p-1.5 rounded-lg border border-sky-100">
                        <span className="text-slate-500 font-sans text-[10px]">IFSC Code:</span>
                        <div className="flex items-center gap-1">
                          <span className="font-black text-sky-700">{receivingAccount.ifscCode}</span>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(receivingAccount.ifscCode);
                              setCopiedKey('ifsc');
                              setTimeout(() => setCopiedKey(null), 2000);
                            }}
                            className="text-slate-400 hover:text-sky-600"
                          >
                            {copiedKey === 'ifsc' ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </TabsContent>
              )}

              {/* TAB 2: RAZORPAY */}
              <TabsContent value="razorpay" className="space-y-3 pt-2 m-0 focus-visible:ring-0">
                <div className="p-4 bg-orange-50/70 border border-orange-100 rounded-2xl space-y-2">
                  <p className="text-xs font-black text-slate-800">Instant On-the-Spot Collection</p>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    Open Razorpay checkout directly on this terminal for card, netbanking or UPI payment by parent. Automatic receipt generated on success.
                  </p>
                  <Button
                    onClick={handleInstantRazorpay}
                    disabled={isRazorpayProcessing || !customAmount || customAmount <= 0}
                    className="w-full h-11 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-black text-xs uppercase tracking-wider shadow-md gap-2"
                  >
                    {isRazorpayProcessing ? (
                      <><Loader2 className="h-4 w-4 animate-spin" /> Launching Gateway...</>
                    ) : (
                      <><Sparkles className="h-4 w-4" /> Collect ₹{customAmount || 0} via Razorpay</>
                    )}
                  </Button>
                </div>
              </TabsContent>

              {/* TAB 3: DYNAMIC UPI QR */}
              <TabsContent value="upi" className="space-y-3 pt-2 m-0 focus-visible:ring-0">
                <DynamicUpiPaymentCard
                  student={student}
                  amount={customAmount}
                  onPaymentVerified={(data) => {
                    toast({
                      title: '✅ Online Fee Realized',
                      description: `Receipt ${data.receiptNo} created for ${student.name}.`,
                    });
                    setTimeout(() => setOpen(false), 2000);
                  }}
                />
              </TabsContent>
            </Tabs>

            {/* Standard Payment Link URL */}
            <div className="space-y-1">
              <Label className="text-[10px] font-black uppercase tracking-wider text-slate-500">General Portal Link</Label>
              <div className="flex gap-2">
                <Input
                  readOnly
                  value={paymentUrl}
                  className="h-9 rounded-xl font-mono text-xs bg-slate-50 border-slate-200 truncate"
                />
                <Button
                  variant="outline"
                  size="icon"
                  onClick={handleCopyLink}
                  className="h-9 w-9 shrink-0 rounded-xl hover:bg-orange-50 hover:text-orange-600 border-slate-200"
                >
                  {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                </Button>
              </div>
            </div>

            {/* Action buttons */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <Button
                onClick={handleWhatsAppShare}
                className="h-10 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs uppercase tracking-wider gap-2 shadow-sm"
              >
                <Share2 className="h-3.5 w-3.5" />
                WhatsApp Link
              </Button>
              <Button
                variant="outline"
                onClick={() => window.open(paymentUrl, '_blank')}
                className="h-10 rounded-xl border-slate-200 font-black text-xs uppercase tracking-wider gap-2 hover:bg-slate-50"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Open Portal
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Branch SGPC Gateway Account Setup Dialog */}
      <BranchGatewayConfigDialog
        branchId={student.branchId}
        branchName={instituteName}
        open={isSetupDialogOpen}
        onOpenChange={setIsSetupDialogOpen}
        onConfigSaved={(updated) => {
          setSgpcConfig(updated);
          setIsSgpcConfigured(true);
          if (updated.payeeName) setInstituteName(updated.payeeName);
          if (updated.upiVpa) setUpiVpa(updated.upiVpa);
          toast({
            title: '✅ Gateway Linked',
            description: `Branch merchant account ${updated.merchantId} is active with ${updated.bankName}.`,
          });
        }}
      />
    </>
  );
}
