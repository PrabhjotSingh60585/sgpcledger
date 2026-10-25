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
  Landmark, Building2
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useFirestore } from '@/firebase/provider';
import { doc, getDoc } from 'firebase/firestore';
import type { Student } from '@/lib/types';
import { openRazorpayCheckout } from '@/lib/razorpay';

interface StudentPaymentQrDialogProps {
  student: Student;
  trigger?: React.ReactNode;
  defaultAmount?: number;
}

export function StudentPaymentQrDialog({ student, trigger, defaultAmount = 0 }: StudentPaymentQrDialogProps) {
  const [open, setOpen] = React.useState(false);
  const [copied, setCopied] = React.useState(false);
  const [copiedKey, setCopiedKey] = React.useState<string | null>(null);
  const [upiVpa, setUpiVpa] = React.useState('');
  const [instituteName, setInstituteName] = React.useState('SGPC Institution');
  const [receivingAccount, setReceivingAccount] = React.useState<any>(null);
  const [customAmount, setCustomAmount] = React.useState<number>(defaultAmount);
  const [isRazorpayProcessing, setIsRazorpayProcessing] = React.useState(false);
  const [razorpayKeyId, setRazorpayKeyId] = React.useState('');
  const { toast } = useToast();
  const db = useFirestore();

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const paymentUrl = React.useMemo(() => {
    const base = `${origin}/pay/${student.id}`;
    return customAmount > 0 ? `${base}?amount=${customAmount}` : base;
  }, [origin, student.id, customAmount]);

  React.useEffect(() => {
    if (defaultAmount > 0) {
      setCustomAmount(defaultAmount);
    }
  }, [defaultAmount]);

  React.useEffect(() => {
    if (!open) return;

    // Load active receiving account (Trust Bank / UPI)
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

    // Load UPI config fallback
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

    // Load Razorpay config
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
    const vpa = upiVpa || 'institution@upi';
    const params = new URLSearchParams({
      pa: vpa,
      pn: instituteName,
      tn: `Fee ${student.admissionNo}`,
      cu: 'INR',
    });
    if (customAmount > 0) params.set('am', customAmount.toFixed(2));
    return `upi://pay?${params.toString()}`;
  }, [upiVpa, instituteName, student.admissionNo, customAmount]);

  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(upiLink)}&margin=2`;

  const handleCopyLink = () => {
    navigator.clipboard.writeText(paymentUrl);
    setCopied(true);
    toast({ title: '📋 Payment Link Copied', description: `Direct payment link copied with prefilled amount ₹${customAmount || 0}.` });
    setTimeout(() => setCopied(false), 2500);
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
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger || (
          <Button variant="outline" size="sm" className="h-8 rounded-xl font-black text-xs gap-1.5 border-orange-500/20 text-orange-600 hover:bg-orange-50">
            <CreditCard className="h-3.5 w-3.5" />
            <span>Collect Online</span>
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-[480px] rounded-3xl border-none shadow-2xl p-0 overflow-hidden text-slate-900 bg-white">
        <DialogHeader className="p-5 bg-gradient-to-r from-orange-600 to-amber-600 text-white shrink-0">
          <div className="flex items-center justify-between">
            <Badge className="bg-white/20 text-white border-none text-[9px] font-black uppercase tracking-wider">
              Online Fee Collection
            </Badge>
            <span className="text-[10px] font-mono text-white/90">{student.admissionNo}</span>
          </div>
          <DialogTitle className="text-xl font-black tracking-tight text-white mt-1">
            {student.name}
          </DialogTitle>
          <DialogDescription className="text-xs font-medium text-white/80">
            {student.fatherName ? `S/O ${student.fatherName} • ` : ''}Institutional Trust &amp; Gateway Channels
          </DialogDescription>
        </DialogHeader>

        <div className="p-5 space-y-4">
          {/* Preset Amount */}
          <div className="space-y-1">
            <Label className="text-[10px] font-black uppercase tracking-wider text-slate-500">Collection Amount (₹)</Label>
            <div className="relative">
              <IndianRupee className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-orange-600" />
              <Input
                type="number"
                placeholder="Enter fee amount"
                className="pl-9 h-10 rounded-xl font-black text-sm bg-slate-50 border-slate-200"
                value={customAmount > 0 ? customAmount : ''}
                onChange={e => setCustomAmount(parseFloat(e.target.value) || 0)}
              />
            </div>
          </div>

          <Tabs defaultValue={receivingAccount?.accountNumber ? "bank" : "razorpay"} className="w-full">
            <TabsList className={`grid ${receivingAccount?.accountNumber ? 'grid-cols-3' : 'grid-cols-2'} bg-slate-100 p-1 rounded-xl`}>
              {receivingAccount?.accountNumber && (
                <TabsTrigger value="bank" className="rounded-lg text-[11px] font-black uppercase tracking-wider gap-1 data-[state=active]:bg-white data-[state=active]:text-sky-600">
                  <Landmark className="h-3 w-3" /> Trust Bank
                </TabsTrigger>
              )}
              <TabsTrigger value="razorpay" className="rounded-lg text-[11px] font-black uppercase tracking-wider gap-1 data-[state=active]:bg-white data-[state=active]:text-orange-600">
                <Sparkles className="h-3 w-3" /> Razorpay
              </TabsTrigger>
              <TabsTrigger value="upi" className="rounded-lg text-[11px] font-black uppercase tracking-wider gap-1 data-[state=active]:bg-white data-[state=active]:text-emerald-600">
                <QrCode className="h-3 w-3" /> Bank QR
              </TabsTrigger>
            </TabsList>

            {/* TAB 0: TRUST BANK TRANSFER */}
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

            {/* TAB 1: RAZORPAY */}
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

            {/* TAB 2: UPI QR */}
            <TabsContent value="upi" className="space-y-3 pt-2 m-0 focus-visible:ring-0">
              <div className="flex flex-col items-center justify-center p-3 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                <div className="bg-white p-2 rounded-xl shadow-sm border">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={qrUrl} alt="UPI QR Code" width={180} height={180} className="rounded-lg" />
                </div>
                <p className="text-[10px] text-slate-500 mt-2 font-mono">
                  VPA: <span className="font-bold text-slate-700">{upiVpa || 'Configuring...'}</span>
                </p>
              </div>
            </TabsContent>
          </Tabs>

          {/* Payment Link URL */}
          <div className="space-y-1">
            <Label className="text-[10px] font-black uppercase tracking-wider text-slate-500">Parent Link</Label>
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
  );
}
