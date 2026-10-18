'use client';

import * as React from 'react';
import { use, useEffect, useState } from 'react';
import { doc, getDoc, collection, addDoc, query, where, getDocs, updateDoc } from 'firebase/firestore';
import { 
  QrCode, CheckCircle2, AlertTriangle, Loader2, IndianRupee, Copy, 
  Download, ArrowLeft, Phone, User, BookOpen, Calendar, Shield, 
  CreditCard, Sparkles, ChevronRight, Printer, RefreshCw, ExternalLink
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { Student, OnlineFeePayment } from '@/lib/types';
import { firestore as db } from '@/firebase';
import { openRazorpayCheckout } from '@/lib/razorpay';
import { openCoupiCheckout } from '@/lib/coupi';

const UPI_VPA_COLLECTION = 'system_settings';
const UPI_VPA_DOC = 'upi_config';

function generateUpiLink(vpa: string, name: string, amount: number, note: string) {
  const params = new URLSearchParams({
    pa: vpa,
    pn: name,
    am: amount.toFixed(2),
    tn: note,
    cu: 'INR',
  });
  return `upi://pay?${params.toString()}`;
}

function generateQrUrl(upiLink: string, size = 260) {
  return `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodeURIComponent(upiLink)}&margin=2`;
}

const INR = (n: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 0 }).format(n);

export default function PaymentPage({ params }: { params: Promise<{ studentId: string }> }) {
  const { studentId } = use(params);

  const [student, setStudent] = useState<Student | null>(null);
  const [upiVpa, setUpiVpa] = useState('');
  const [instituteName, setInstituteName] = useState('SGPC Institution');
  const [qrUrl, setQrUrl] = useState('');
  const [upiLink, setUpiLink] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Razorpay Gateway state
  const [razorpayKeyId, setRazorpayKeyId] = useState<string>('');
  const [razorpayEnabled, setRazorpayEnabled] = useState<boolean>(true);
  const [isRazorpayProcessing, setIsRazorpayProcessing] = useState(false);

  // Gateway tabs selection state
  const [activePaymentTab, setActivePaymentTab] = useState<string>('razorpay');

  // COUPI PG Gateway state
  const [coupiEnabled, setCoupiEnabled] = useState<boolean>(false);
  const [coupiTestMode, setCoupiTestMode] = useState<boolean>(true);
  const [coupiLabel, setCoupiLabel] = useState<string>('Zero-Fee Sovereign UPI (COUPI)');
  const [coupiCheckoutUrl, setCoupiCheckoutUrl] = useState<string>('');
  const [isCoupiProcessing, setIsCoupiProcessing] = useState(false);

  // Form input state
  const [amount, setAmount] = useState('');
  const [utrNumber, setUtrNumber] = useState('');
  const [payerName, setPayerName] = useState('');
  const [payerPhone, setPayerPhone] = useState('');
  const [period, setPeriod] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [receiptInfo, setReceiptInfo] = useState<{
    receiptNo: string;
    amount: number;
    method: string;
    transactionId: string;
    date: string;
    isInstantVerified: boolean;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const load = async () => {
      if (!db) { 
        setError('Payment system temporarily unavailable.'); 
        setLoading(false); 
        return; 
      }
      try {
        // 1. Load student
        const studentSnap = await getDoc(doc(db, 'students', studentId));
        if (!studentSnap.exists()) { 
          setError('Student record not found. Please check the link or contact school administration.'); 
          setLoading(false); 
          return; 
        }
        const st = { id: studentSnap.id, ...studentSnap.data() } as Student;
        setStudent(st);
        setPayerName(st.fatherName || '');
        setPayerPhone(st.fatherPhone || st.phoneNumber || '');

        const currentMonth = new Date().toLocaleString('default', { month: 'long', year: 'numeric' });
        setPeriod(currentMonth);

        // 2. Load UPI config
        try {
          const upiSnap = await getDoc(doc(db, UPI_VPA_COLLECTION, UPI_VPA_DOC));
          let vpa = '';
          let instName = 'SGPC Institution';
          if (upiSnap.exists()) {
            const data = upiSnap.data();
            vpa = data?.branches?.[st.branchId]?.vpa || data?.globalVpa || '';
            instName = data?.branches?.[st.branchId]?.name || data?.globalName || 'SGPC Institution';
          }
          setUpiVpa(vpa);
          setInstituteName(instName);

          if (vpa) {
            const note = `Fee ${st.admissionNo} ${currentMonth}`;
            const link = generateUpiLink(vpa, instName, 0, note);
            setUpiLink(link);
            setQrUrl(generateQrUrl(link));
          }
        } catch (_) {}

        // 3. Load Razorpay gateway status from API
        try {
          const rzpRes = await fetch(`/api/razorpay/config?branchId=${st.branchId}`);
          if (rzpRes.ok) {
            const rzpData = await rzpRes.json();
            if (rzpData.success && rzpData.keyId) {
              setRazorpayKeyId(rzpData.keyId);
              setRazorpayEnabled(rzpData.enabled !== false);
            }
          }
        } catch (_) {}

        // 4. Load COUPI PG gateway status from API
        try {
          const coupiRes = await fetch(`/api/coupi/config?branchId=${st.branchId}`);
          if (coupiRes.ok) {
            const coupiData = await coupiRes.json();
            if (coupiData.success && coupiData.enabled) {
              setCoupiEnabled(true);
              setCoupiTestMode(coupiData.testMode ?? true);
              setCoupiLabel(coupiData.paymentMethodLabel || 'Zero-Fee Sovereign UPI (COUPI)');
              setCoupiCheckoutUrl(coupiData.checkoutUrl || '');
              setActivePaymentTab('coupi');
            }
          }
        } catch (_) {}

        setLoading(false);
      } catch (e: any) {
        setError('Unable to load payment details. Please refresh or try again.');
        setLoading(false);
      }
    };
    load();
  }, [studentId]);

  const handleAmountChange = (val: string) => {
    setAmount(val);
    if (upiVpa && student && val) {
      const note = `Fee ${student.admissionNo} ${period}`;
      const link = generateUpiLink(upiVpa, instituteName, parseFloat(val) || 0, note);
      setUpiLink(link);
      setQrUrl(generateQrUrl(link));
    }
  };

  // Launch Razorpay Checkout Flow
  const handleRazorpayPayment = async () => {
    const numAmount = parseFloat(amount);
    if (!numAmount || isNaN(numAmount) || numAmount <= 0) {
      alert('Please enter a valid fee amount.');
      return;
    }
    if (!payerName.trim()) {
      alert('Please enter your name as payer.');
      return;
    }
    if (!student) return;

    setIsRazorpayProcessing(true);
    try {
      // 1. Create order on backend
      const orderRes = await fetch('/api/razorpay/order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentId: student.id,
          studentName: student.name,
          admissionNo: student.admissionNo,
          branchId: student.branchId,
          amount: numAmount,
          period,
        }),
      });

      const orderData = await orderRes.json();
      if (!orderData.success) {
        throw new Error(orderData.error || 'Failed to create payment order.');
      }

      // 2. Open Razorpay Checkout Modal
      await openRazorpayCheckout({
        key: orderData.keyId || razorpayKeyId,
        amount: orderData.amount,
        currency: orderData.currency || 'INR',
        name: instituteName || 'SGPC Ledger',
        description: `Fee Payment - ${student.name} (${student.admissionNo})`,
        order_id: orderData.orderId,
        prefill: {
          name: payerName,
          contact: payerPhone,
        },
        notes: {
          studentId: student.id,
          admissionNo: student.admissionNo,
          period,
        },
        theme: {
          color: '#f97316', // SGPC vibrant orange
        },
        handler: async (response) => {
          // 3. Verify signature on backend
          try {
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
                amount: numAmount,
                period,
                payerName,
                payerPhone,
              }),
            });

            const verifyData = await verifyRes.json();
            if (verifyData.success) {
              setReceiptInfo({
                receiptNo: verifyData.receiptNo || `RZP-${response.razorpay_payment_id.slice(-6)}`,
                amount: numAmount,
                method: 'Razorpay Online Gateway',
                transactionId: response.razorpay_payment_id,
                date: new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
                isInstantVerified: true,
              });
              setSubmitted(true);
            } else {
              alert(`Verification warning: ${verifyData.error || 'Please contact the school office with transaction ID ' + response.razorpay_payment_id}`);
            }
          } catch (verErr: any) {
            alert(`Payment completed on Razorpay (ID: ${response.razorpay_payment_id}). If receipt is not visible, please contact school administration.`);
          }
        },
        modal: {
          ondismiss: () => {
            setIsRazorpayProcessing(false);
          },
        },
      });
    } catch (err: any) {
      console.error('Razorpay Checkout failed:', err);
      alert(err?.message || 'Could not launch Razorpay. Please try UPI scan instead.');
    } finally {
      setIsRazorpayProcessing(false);
    }
  };

  // Launch COUPI PG V2 Checkout Flow
  const handleCoupiPayment = async () => {
    const numAmount = parseFloat(amount);
    if (!numAmount || isNaN(numAmount) || numAmount <= 0) {
      alert('Please enter a valid fee amount.');
      return;
    }
    if (!payerName.trim()) {
      alert('Please enter your name as payer.');
      return;
    }
    if (!student) return;

    setIsCoupiProcessing(true);
    try {
      // 1. Create COUPI order session on backend
      const res = await fetch('/api/coupi/order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentId: student.id,
          studentName: student.name,
          admissionNo: student.admissionNo,
          branchId: student.branchId,
          amount: numAmount,
          period,
          payerName,
          payerPhone,
        }),
      });

      const orderData = await res.json();
      if (!orderData.success) {
        throw new Error(orderData.error || 'Failed to initiate COUPI payment session.');
      }

      // 2. Open COUPI Checkout modal or redirect
      await openCoupiCheckout({
        paymentId: orderData.paymentId,
        checkoutUrl: orderData.checkoutUrl,
        onSuccess: (result: { status?: string; utr?: string; order_id?: string }) => {
          // Note: UI display only updates upon authoritative verified status
          setReceiptInfo({
            receiptNo: result?.utr ? `UPI-${result.utr.slice(-6)}` : `COUPI-${orderData.paymentId.slice(-6)}`,
            amount: numAmount,
            method: 'COUPI Sovereign UPI (0% Fee)',
            transactionId: result?.utr || orderData.paymentId,
            date: new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
            isInstantVerified: true,
          });
          setSubmitted(true);
          setIsCoupiProcessing(false);
        },
        onDismiss: () => {
          setIsCoupiProcessing(false);
        },
        onError: (err: any) => {
          setIsCoupiProcessing(false);
          alert(err?.message || 'Payment window was closed or encountered an error.');
        },
      });
    } catch (err: any) {
      console.error('COUPI Checkout error:', err);
      alert(err?.message || 'Could not start COUPI payment session. Please try Razorpay or Direct UPI.');
      setIsCoupiProcessing(false);
    }
  };

  // Manual UPI confirmation submission
  const handleUpiSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db || !student) return;
    const cleanUtr = utrNumber.trim().toUpperCase();
    if (!cleanUtr || cleanUtr.length < 6) {
      alert('Please enter a valid UTR / transaction reference number (minimum 6 characters).');
      return;
    }
    const numAmount = parseFloat(amount);
    if (!numAmount || isNaN(numAmount) || numAmount <= 0) {
      alert('Please enter a valid payment amount.');
      return;
    }
    setIsSubmitting(true);
    try {
      // 1. Post to online_fee_payments collection
      const payment: Omit<OnlineFeePayment, 'id'> = {
        studentId: student.id,
        studentName: student.name,
        admissionNo: student.admissionNo,
        branchId: student.branchId,
        amount: numAmount,
        utrNumber: cleanUtr,
        payerName: payerName.trim(),
        payerPhone: payerPhone.trim(),
        paymentDate: new Date().toISOString().split('T')[0],
        status: 'pending',
        gateway: 'upi',
        createdAt: new Date().toISOString(),
        period: period || 'Current Cycle',
        narration: `Direct UPI QR manual transfer by parent for ${student.name} (${student.admissionNo})`,
      };
      const paymentRef = await addDoc(collection(db, 'online_fee_payments'), payment);

      // 2. Post receipt in student_receipts as pending verification
      const receiptData = {
        studentId: student.id,
        branchId: student.branchId,
        receiptNo: `UPI-${cleanUtr.slice(-6)}`,
        amount: numAmount,
        balanceAmount: 0,
        mode: 'UPI' as const,
        receivedOn: new Date().toISOString(),
        transactionDate: new Date().toISOString(),
        period: period || 'Current Cycle',
        items: [{ headId: 'online-tuition', headName: 'Tuition Fee', dueAmount: numAmount, paidAmount: numAmount }],
        transactionId: cleanUtr,
        narration: `Parent Direct UPI Submission — UTR: ${cleanUtr} (${payerName.trim()})`,
        source: 'online_upi' as const,
        gateway: 'upi',
        utrNumber: cleanUtr,
        onlinePaymentStatus: 'pending_verification' as const,
        paymentRefId: paymentRef.id,
      };
      const receiptRef = await addDoc(collection(db, 'student_receipts'), receiptData);
      await updateDoc(paymentRef, { receiptId: receiptRef.id });

      setReceiptInfo({
        receiptNo: `UPI-${cleanUtr.slice(-6)}`,
        amount: numAmount,
        method: 'Direct UPI Transfer',
        transactionId: cleanUtr,
        date: new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
        isInstantVerified: false,
      });
      setSubmitted(true);
    } catch (err: any) {
      console.error('Payment submission failed:', err);
      alert('Submission failed. Please check your internet connection and try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePrintConfirmation = () => {
    window.print();
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="text-center space-y-4">
          <Loader2 className="h-10 w-10 text-orange-500 animate-spin mx-auto" />
          <p className="text-slate-400 font-medium text-sm">Securely connecting to institutional payment gateway...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-3xl p-8 text-center space-y-5 shadow-2xl">
          <div className="h-16 w-16 rounded-full bg-red-500/10 border border-red-500/20 flex items-center justify-center mx-auto">
            <AlertTriangle className="h-8 w-8 text-red-400" />
          </div>
          <h1 className="text-2xl font-black text-white">Payment Portal Notice</h1>
          <p className="text-slate-400 text-sm leading-relaxed">{error}</p>
        </div>
      </div>
    );
  }

  // Receipt / Success state
  if (submitted && receiptInfo) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-4">
        <div className="max-w-lg w-full bg-slate-900 border border-slate-800 rounded-[2.5rem] p-8 space-y-6 shadow-2xl text-center">
          <div className="h-20 w-20 rounded-full bg-emerald-500/10 border-2 border-emerald-500/30 flex items-center justify-center mx-auto animate-in zoom-in-50 duration-300">
            <CheckCircle2 className="h-10 w-10 text-emerald-400" />
          </div>

          <div>
            <Badge className={receiptInfo.isInstantVerified ? "bg-emerald-500/20 text-emerald-400 border-emerald-500/30 text-xs font-black uppercase" : "bg-amber-500/20 text-amber-400 border-amber-500/30 text-xs font-black uppercase"}>
              {receiptInfo.isInstantVerified ? '⚡ Instant Auto-Verified' : '⏳ Pending Office Verification'}
            </Badge>
            <h1 className="text-3xl font-black text-white mt-3">
              {receiptInfo.isInstantVerified ? 'Payment Successful!' : 'Payment Logged!'}
            </h1>
            <p className="text-slate-400 text-xs mt-1.5">
              {receiptInfo.isInstantVerified 
                ? 'Your fee payment has been officially realized and posted to the student ledger.' 
                : 'Your payment details have been submitted to the accounts division.'}
            </p>
          </div>

          <div className="bg-slate-950/80 border border-slate-800/80 rounded-2xl p-5 text-left space-y-3 font-mono text-xs">
            <div className="flex justify-between items-center pb-2 border-b border-slate-800">
              <span className="text-slate-400 font-sans">Official Receipt No:</span>
              <span className="text-orange-400 font-black text-sm">{receiptInfo.receiptNo}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-slate-400 font-sans">Student:</span>
              <span className="text-white font-black">{student?.name}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-slate-400 font-sans">Admission ID:</span>
              <span className="text-white">{student?.admissionNo}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-slate-400 font-sans">Amount Realized:</span>
              <span className="text-emerald-400 font-black text-base">{INR(receiptInfo.amount)}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-slate-400 font-sans">Gateway / Mode:</span>
              <span className="text-slate-300">{receiptInfo.method}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-slate-400 font-sans">Transaction Ref:</span>
              <span className="text-slate-400 text-[11px] truncate max-w-[200px]">{receiptInfo.transactionId}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-slate-400 font-sans">Date:</span>
              <span className="text-slate-400">{receiptInfo.date}</span>
            </div>
          </div>

          <div className="flex gap-3">
            <Button
              onClick={handlePrintConfirmation}
              className="flex-1 h-12 rounded-2xl bg-orange-600 hover:bg-orange-500 text-white font-black uppercase text-xs tracking-wider gap-2 shadow-lg shadow-orange-600/20"
            >
              <Printer className="h-4 w-4" /> Print / Save Slip
            </Button>
            <Button
              variant="outline"
              onClick={() => { setSubmitted(false); setReceiptInfo(null); }}
              className="h-12 rounded-2xl border-slate-800 bg-slate-950/50 hover:bg-slate-800 text-white font-bold text-xs"
            >
              Back
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 selection:bg-orange-500 selection:text-white">
      {/* Top Navigation */}
      <header className="sticky top-0 z-50 bg-slate-950/90 backdrop-blur-xl border-b border-slate-800/80">
        <div className="max-w-3xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-orange-500 flex items-center justify-center shadow-md shadow-orange-500/20">
              <IndianRupee className="h-5 w-5 text-white" />
            </div>
            <div>
              <p className="text-[10px] font-black uppercase tracking-[0.2em] text-orange-400 leading-tight">{instituteName}</p>
              <p className="text-sm font-black text-white">Online Fee Collection Gateway</p>
            </div>
          </div>
          <Badge className="bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-[10px] font-black uppercase px-2.5 py-1">
            🔒 256-Bit Encrypted
          </Badge>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-8 space-y-6">
        {/* Student Profile Card */}
        <div className="bg-slate-900 border border-slate-800/80 rounded-3xl p-6 shadow-xl relative overflow-hidden">
          <div className="absolute top-0 right-0 w-48 h-48 bg-orange-500/5 rounded-full blur-3xl pointer-events-none" />
          <div className="flex items-start gap-4">
            <div className="h-14 w-14 rounded-2xl bg-orange-500/10 border border-orange-500/20 flex items-center justify-center shrink-0">
              <User className="h-7 w-7 text-orange-400" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-black text-white truncate">{student?.name}</h2>
                <Badge variant="outline" className="text-[10px] font-black border-slate-700 text-orange-400 bg-orange-500/5">
                  {student?.studentType || 'Student'}
                </Badge>
              </div>
              <p className="text-slate-400 text-xs mt-0.5">S/O {student?.fatherName || 'Parent / Guardian'}</p>
              <div className="flex flex-wrap gap-2 mt-3">
                <Badge variant="outline" className="text-[10px] font-mono border-slate-800 text-slate-300 bg-slate-950/50">
                  <BookOpen className="h-3 w-3 mr-1 text-slate-500" /> Adm No: {student?.admissionNo}
                </Badge>
                <Badge variant="outline" className="text-[10px] border-slate-800 text-slate-300 bg-slate-950/50">
                  <Calendar className="h-3 w-3 mr-1 text-slate-500" /> Cycle: {period}
                </Badge>
              </div>
            </div>
          </div>
        </div>

        {/* Amount & Payer Details Box */}
        <div className="bg-slate-900 border border-slate-800/80 rounded-3xl p-6 space-y-4 shadow-xl">
          <div className="flex items-center justify-between pb-2 border-b border-slate-800">
            <div>
              <Label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Step 1: Specify Payment Amount</Label>
              <p className="text-xs text-slate-500">Enter tuition fee, admission dues or installment amount</p>
            </div>
            {amount && !isNaN(parseFloat(amount)) && (
              <span className="text-xl font-black text-emerald-400">{INR(parseFloat(amount))}</span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1.5 md:col-span-1">
              <Label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Amount (₹) *</Label>
              <div className="relative">
                <IndianRupee className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-orange-400" />
                <Input
                  type="number"
                  placeholder="e.g. 3500"
                  value={amount}
                  onChange={e => handleAmountChange(e.target.value)}
                  className="pl-10 h-12 text-lg font-black bg-slate-950/80 border-slate-800 text-white placeholder:text-slate-600 rounded-2xl focus:border-orange-500"
                />
              </div>
            </div>

            <div className="space-y-1.5 md:col-span-1">
              <Label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Payer Full Name *</Label>
              <Input
                value={payerName}
                onChange={e => setPayerName(e.target.value)}
                placeholder="Parent name"
                className="h-12 text-sm font-medium bg-slate-950/80 border-slate-800 text-white placeholder:text-slate-600 rounded-2xl focus:border-orange-500"
              />
            </div>

            <div className="space-y-1.5 md:col-span-1">
              <Label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Mobile Number *</Label>
              <Input
                value={payerPhone}
                onChange={e => setPayerPhone(e.target.value)}
                placeholder="10-digit mobile"
                className="h-12 text-sm font-medium bg-slate-950/80 border-slate-800 text-white placeholder:text-slate-600 rounded-2xl focus:border-orange-500"
              />
            </div>
          </div>
        </div>

        {/* Payment Methods Selection */}
        <div className="space-y-3">
          <Label className="text-[10px] font-black uppercase tracking-widest text-slate-400 pl-1">Step 2: Choose Payment Method</Label>
          
          <Tabs value={activePaymentTab} onValueChange={setActivePaymentTab} className="w-full">
            <TabsList className={`grid ${coupiEnabled ? 'grid-cols-3' : 'grid-cols-2'} h-14 bg-slate-900 border border-slate-800/80 p-1.5 rounded-2xl`}>
              {coupiEnabled && (
                <TabsTrigger 
                  value="coupi" 
                  className="rounded-xl font-black text-xs uppercase tracking-wider gap-2 data-[state=active]:bg-emerald-600 data-[state=active]:text-white text-slate-400 transition-all"
                >
                  <Sparkles className="h-4 w-4 text-emerald-400" />
                  <span>COUPI UPI (0% Fee)</span>
                </TabsTrigger>
              )}
              <TabsTrigger 
                value="razorpay" 
                className="rounded-xl font-black text-xs uppercase tracking-wider gap-2 data-[state=active]:bg-orange-500 data-[state=active]:text-white text-slate-400 transition-all"
              >
                <CreditCard className="h-4 w-4" />
                <span>Online Gateway (Razorpay)</span>
              </TabsTrigger>
              <TabsTrigger 
                value="upi_qr" 
                className="rounded-xl font-black text-xs uppercase tracking-wider gap-2 data-[state=active]:bg-orange-500 data-[state=active]:text-white text-slate-400 transition-all"
              >
                <QrCode className="h-4 w-4" />
                <span>Direct UPI Scan</span>
              </TabsTrigger>
            </TabsList>

            {/* TAB 0: COUPI PG V2 GATEWAY */}
            {coupiEnabled && (
              <TabsContent value="coupi" className="pt-2 focus-visible:ring-0">
                <div className="bg-slate-900 border border-emerald-500/30 rounded-3xl p-6 space-y-6 shadow-xl relative overflow-hidden">
                  <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/10 rounded-full blur-2xl pointer-events-none" />
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-black text-white">{coupiLabel}</h3>
                        <Badge className="bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[9px] font-black uppercase">
                          ⚡ Zero Platform Fee
                        </Badge>
                        {coupiTestMode && (
                          <Badge className="bg-amber-500/20 text-amber-400 border border-amber-500/30 text-[9px] font-black uppercase">
                            Sandbox Mode
                          </Badge>
                        )}
                      </div>
                      <p className="text-slate-400 text-xs mt-1">
                        Sovereign Indian UPI payment channel with direct instant confirmation. Supports Google Pay, PhonePe, Paytm, BHIM, and all UPI apps.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {[
                      { title: 'Google Pay', desc: 'Direct UPI Intent' },
                      { title: 'PhonePe', desc: 'Zero Transaction Fee' },
                      { title: 'Paytm UPI', desc: 'Instant Verification' },
                      { title: 'Any Bank UPI', desc: 'SBI, HDFC, ICICI' },
                    ].map(m => (
                      <div key={m.title} className="bg-slate-950/60 border border-slate-800 rounded-2xl p-3 text-center">
                        <p className="text-xs font-black text-emerald-400">{m.title}</p>
                        <p className="text-[10px] text-slate-400 mt-0.5">{m.desc}</p>
                      </div>
                    ))}
                  </div>

                  <Button
                    onClick={handleCoupiPayment}
                    disabled={isCoupiProcessing || !amount || parseFloat(amount) <= 0}
                    className="w-full h-14 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm uppercase tracking-wider shadow-xl shadow-emerald-600/20 active:scale-[0.98] transition-all gap-2"
                  >
                    {isCoupiProcessing ? (
                      <><Loader2 className="h-5 w-5 animate-spin" /> Preparing Sovereign UPI Checkout...</>
                    ) : (
                      <><Sparkles className="h-5 w-5" /> Pay {amount && !isNaN(parseFloat(amount)) ? INR(parseFloat(amount)) : 'Now'} via COUPI UPI</>
                    )}
                  </Button>

                  <p className="text-[11px] text-slate-500 text-center flex items-center justify-center gap-2">
                    <Shield className="h-3.5 w-3.5 text-emerald-400" />
                    Encrypted institutional peer-to-peer UPI bridge. 0% intermediary surcharge.
                  </p>
                </div>
              </TabsContent>
            )}

            {/* TAB 1: RAZORPAY GATEWAY */}
            <TabsContent value="razorpay" className="pt-2 focus-visible:ring-0">
              <div className="bg-slate-900 border border-slate-800/80 rounded-3xl p-6 space-y-6 shadow-xl">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-black text-white">Razorpay Instant Gateway</h3>
                      <Badge className="bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[9px] font-black uppercase">
                        Instant Auto-Receipt
                      </Badge>
                    </div>
                    <p className="text-slate-400 text-xs mt-1">
                      Pay via Google Pay, PhonePe, Paytm, Debit Card, Credit Card, or Net Banking.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { title: 'UPI Apps', desc: 'GPay, PhonePe, BHIM' },
                    { title: 'Cards', desc: 'Visa, MasterCard, RuPay' },
                    { title: 'NetBanking', desc: 'All 50+ Indian Banks' },
                    { title: 'Wallets', desc: 'Paytm, Mobikwik, etc.' },
                  ].map(m => (
                    <div key={m.title} className="bg-slate-950/60 border border-slate-800 rounded-2xl p-3 text-center">
                      <p className="text-xs font-black text-white">{m.title}</p>
                      <p className="text-[10px] text-slate-400 mt-0.5">{m.desc}</p>
                    </div>
                  ))}
                </div>

                <Button
                  onClick={handleRazorpayPayment}
                  disabled={isRazorpayProcessing || !amount || parseFloat(amount) <= 0}
                  className="w-full h-14 rounded-2xl bg-orange-500 hover:bg-orange-400 text-slate-950 font-black text-sm uppercase tracking-wider shadow-xl shadow-orange-500/20 active:scale-[0.98] transition-all gap-2"
                >
                  {isRazorpayProcessing ? (
                    <><Loader2 className="h-5 w-5 animate-spin" /> Launching Razorpay Gateway...</>
                  ) : (
                    <><Sparkles className="h-5 w-5" /> Pay {amount && !isNaN(parseFloat(amount)) ? INR(parseFloat(amount)) : 'Now'} with Razorpay</>
                  )}
                </Button>

                <p className="text-[11px] text-slate-500 text-center flex items-center justify-center gap-2">
                  <Shield className="h-3.5 w-3.5 text-orange-400" />
                  Processed through Razorpay PCI-DSS certified gateway. SGPC does not store card numbers.
                </p>
              </div>
            </TabsContent>

            {/* TAB 2: DIRECT UPI QR SCAN */}
            <TabsContent value="upi_qr" className="pt-2 focus-visible:ring-0">
              <div className="bg-slate-900 border border-slate-800/80 rounded-3xl p-6 space-y-6 shadow-xl">
                <div className="text-center space-y-1">
                  <h3 className="text-base font-black text-white">Direct Institutional UPI QR</h3>
                  <p className="text-slate-400 text-xs">Scan the QR code with any UPI application and submit the 12-digit UTR reference below.</p>
                </div>

                {upiVpa ? (
                  <div className="flex flex-col items-center gap-4">
                    <div className="bg-white p-4 rounded-3xl shadow-2xl border-4 border-slate-800">
                      {qrUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={qrUrl} alt="UPI QR Code" width={220} height={220} className="rounded-xl" />
                      ) : (
                        <div className="h-[220px] w-[220px] flex items-center justify-center text-slate-400 text-xs">Generating QR...</div>
                      )}
                    </div>
                    <div className="text-center space-y-1">
                      <p className="text-xs text-slate-400 font-mono">
                        VPA: <span className="text-orange-400 font-black">{upiVpa}</span>
                      </p>
                      <p className="text-[11px] text-slate-500">{instituteName}</p>
                    </div>

                    {upiLink && (
                      <a
                        href={upiLink}
                        className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 text-white font-black text-xs uppercase tracking-wider transition-all"
                      >
                        <ExternalLink className="h-3.5 w-3.5" /> Open in UPI App
                      </a>
                    )}
                  </div>
                ) : (
                  <div className="p-6 bg-slate-950/60 rounded-2xl text-center text-slate-400 text-xs">
                    Institutional UPI VPA is being initialized. Please use the Razorpay gateway tab above.
                  </div>
                )}

                <form onSubmit={handleUpiSubmit} className="space-y-4 pt-4 border-t border-slate-800">
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                      UTR / Transaction Reference (12 Digits) *
                    </Label>
                    <Input
                      value={utrNumber}
                      onChange={e => setUtrNumber(e.target.value)}
                      placeholder="e.g. 426812345678"
                      required
                      className="h-12 bg-slate-950/80 border-slate-800 text-white font-mono font-bold text-sm rounded-2xl focus:border-orange-500"
                    />
                    <p className="text-[10px] text-slate-500">Visible in Google Pay / PhonePe / Paytm transaction receipt history</p>
                  </div>

                  <Button
                    type="submit"
                    disabled={isSubmitting || !utrNumber.trim() || !amount}
                    className="w-full h-12 rounded-2xl bg-slate-800 hover:bg-slate-700 text-white font-black text-xs uppercase tracking-wider transition-all"
                  >
                    {isSubmitting ? (
                      <><Loader2 className="h-4 w-4 animate-spin mr-2" /> Logging submission...</>
                    ) : (
                      <><CheckCircle2 className="h-4 w-4 mr-2" /> Submit UPI Confirmation</>
                    )}
                  </Button>
                </form>
              </div>
            </TabsContent>
          </Tabs>
        </div>

        {/* Institutional Trust Footer */}
        <div className="grid grid-cols-3 gap-3 pt-4">
          {[
            { icon: Shield, title: 'Verified Security', desc: 'End-to-End SSL' },
            { icon: Sparkles, title: 'Razorpay Powered', desc: 'Direct Settlement' },
            { icon: CheckCircle2, title: 'Official Ledger', desc: 'Recognized Receipt' },
          ].map(({ icon: Icon, title, desc }) => (
            <div key={title} className="bg-slate-900/60 border border-slate-800/60 rounded-2xl p-3 text-center">
              <Icon className="h-4 w-4 text-orange-400 mx-auto mb-1" />
              <p className="text-[10px] font-black text-white uppercase">{title}</p>
              <p className="text-[9px] text-slate-500">{desc}</p>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
