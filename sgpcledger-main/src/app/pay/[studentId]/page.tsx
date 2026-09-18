'use client';

import * as React from 'react';
import { use } from 'react';
import { doc, getDoc, collection, addDoc, query, where, getDocs, updateDoc } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { QrCode, CheckCircle2, AlertTriangle, Loader2, IndianRupee, Copy, Download, ArrowLeft, Phone, User, BookOpen, Calendar, Shield } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import Image from 'next/image';
import Link from 'next/link';
import type { Student, StudentReceipt, OnlineFeePayment } from '@/lib/types';
import { firestore as db } from '@/firebase';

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

function generateQrUrl(upiLink: string, size = 280) {
  return `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodeURIComponent(upiLink)}&margin=2`;
}

const INR = (n: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 0 }).format(n);

export default function PaymentPage({ params }: { params: Promise<{ studentId: string }> }) {
  const { studentId } = use(params);

  const [student, setStudent] = useState<Student | null>(null);
  const [dueAmount, setDueAmount] = useState(0);
  const [upiVpa, setUpiVpa] = useState('');
  const [instituteName, setInstituteName] = useState('SGPC Institution');
  const [qrUrl, setQrUrl] = useState('');
  const [upiLink, setUpiLink] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Submission state
  const [amount, setAmount] = useState('');
  const [utrNumber, setUtrNumber] = useState('');
  const [payerName, setPayerName] = useState('');
  const [payerPhone, setPayerPhone] = useState('');
  const [period, setPeriod] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submittedRef, setSubmittedRef] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const load = async () => {
      if (!db) { setError('Payment system unavailable.'); setLoading(false); return; }
      try {
        // Load student
        const studentSnap = await getDoc(doc(db, 'students', studentId));
        if (!studentSnap.exists()) { setError('Student not found. Please check the payment link.'); setLoading(false); return; }
        const st = { id: studentSnap.id, ...studentSnap.data() } as Student;
        setStudent(st);
        setPayerName(st.fatherName || '');
        setPayerPhone(st.fatherPhone || st.phoneNumber || '');

        // Load UPI config for this branch
        const upiSnap = await getDoc(doc(db, UPI_VPA_COLLECTION, UPI_VPA_DOC));
        let vpa = '';
        let instName = 'SGPC Institution';
        if (upiSnap.exists()) {
          const data = upiSnap.data();
          // Try branch-specific VPA first, fall back to global
          vpa = data?.branches?.[st.branchId]?.vpa || data?.globalVpa || '';
          instName = data?.branches?.[st.branchId]?.name || data?.globalName || 'SGPC Institution';
        }
        setUpiVpa(vpa);
        setInstituteName(instName);

        // Load outstanding balance from receipts
        const receiptsQ = query(collection(db, 'student_receipts'), where('studentId', '==', studentId));
        const receiptsSnap = await getDocs(receiptsQ);
        const totalPaid = receiptsSnap.docs.reduce((s, d) => s + (d.data().amount || 0), 0);

        if (vpa) {
          const currentMonth = new Date().toLocaleString('default', { month: 'long', year: 'numeric' });
          setPeriod(currentMonth);
          const note = `Fee ${st.admissionNo} ${currentMonth}`;
          const link = generateUpiLink(vpa, instName, 0, note);
          setUpiLink(link);
          setQrUrl(generateQrUrl(link));
        }

        setLoading(false);
      } catch (e: any) {
        setError('Unable to load payment details. Please try again.');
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

  const copyUtr = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSubmit = async (e: React.FormEvent) => {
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
        createdAt: new Date().toISOString(),
        period: period || 'Current Cycle',
        narration: `Online UPI payment by parent for ${student.name} (${student.admissionNo})`,
      };
      const paymentRef = await addDoc(collection(db, 'online_fee_payments'), payment);

      // 2. Automatically update student fee data by posting into student_receipts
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
        narration: `Parent Online UPI Submission — UTR: ${cleanUtr} (${payerName.trim()})`,
        source: 'online_upi' as const,
        utrNumber: cleanUtr,
        onlinePaymentStatus: 'pending_verification' as const,
        paymentRefId: paymentRef.id,
      };
      const receiptRef = await addDoc(collection(db, 'student_receipts'), receiptData);

      // 3. Link receiptId in payment record
      await updateDoc(paymentRef, { receiptId: receiptRef.id });

      setSubmittedRef(cleanUtr);
      setSubmitted(true);
    } catch (err: any) {
      console.error('Payment submission failed:', err);
      alert('Submission failed. Please check your internet connection and try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-950 to-slate-900 flex items-center justify-center">
        <div className="text-center space-y-4">
          <Loader2 className="h-10 w-10 text-amber-400 animate-spin mx-auto" />
          <p className="text-white/60 font-medium">Loading payment details...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-950 to-slate-900 flex items-center justify-center p-4">
        <div className="max-w-md w-full text-center space-y-6">
          <AlertTriangle className="h-16 w-16 text-red-400 mx-auto" />
          <h1 className="text-2xl font-black text-white">Payment Link Invalid</h1>
          <p className="text-white/50">{error}</p>
        </div>
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-950 to-slate-900 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white/5 backdrop-blur-xl border border-white/10 rounded-3xl p-8 text-center space-y-6">
          <div className="h-20 w-20 rounded-full bg-emerald-500/20 border-2 border-emerald-500/40 flex items-center justify-center mx-auto">
            <CheckCircle2 className="h-10 w-10 text-emerald-400" />
          </div>
          <div>
            <h1 className="text-2xl font-black text-white">Payment Submitted!</h1>
            <p className="text-white/50 mt-2">Your payment is pending verification by the institution. You will be notified once confirmed.</p>
          </div>
          <div className="bg-amber-500/10 border border-amber-500/20 rounded-2xl p-4">
            <p className="text-[11px] font-black uppercase tracking-widest text-amber-400 mb-1">Reference Number</p>
            <p className="text-2xl font-black text-white tracking-wider">{submittedRef}</p>
            <p className="text-xs text-white/30 mt-1">Save this for your records</p>
          </div>
          <div className="text-left bg-white/5 rounded-2xl p-4 space-y-2">
            <div className="flex justify-between text-sm"><span className="text-white/40 font-medium">Student</span><span className="text-white font-black">{student?.name}</span></div>
            <div className="flex justify-between text-sm"><span className="text-white/40 font-medium">Admission No.</span><span className="text-white font-mono font-bold">{student?.admissionNo}</span></div>
            <div className="flex justify-between text-sm"><span className="text-white/40 font-medium">Amount</span><span className="text-emerald-400 font-black">{INR(parseFloat(amount))}</span></div>
            <div className="flex justify-between text-sm"><span className="text-white/40 font-medium">UTR No.</span><span className="text-white font-mono font-bold text-xs">{utrNumber.toUpperCase()}</span></div>
          </div>
          <p className="text-[11px] text-white/20">Typical verification time: 1–4 hours on working days</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-[#0d1f38] to-slate-950 text-white">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-slate-950/80 backdrop-blur-md border-b border-white/10">
        <div className="max-w-2xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-8 w-8 rounded-xl bg-amber-500 flex items-center justify-center">
              <IndianRupee className="h-4 w-4 text-slate-950" />
            </div>
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-amber-400">SGPC LedgerLink</p>
              <p className="text-xs text-white/40 font-medium">Fee Payment Portal</p>
            </div>
          </div>
          <Badge className="bg-emerald-500/20 text-emerald-400 border-emerald-500/30 text-[10px] font-black uppercase">
            🔒 Secure
          </Badge>
        </div>
      </header>

      <div className="max-w-2xl mx-auto px-4 py-8 space-y-6">
        {/* Student Info Card */}
        <div className="bg-white/5 border border-white/10 rounded-3xl p-6">
          <div className="flex items-start gap-4">
            <div className="h-14 w-14 rounded-2xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center shrink-0">
              <User className="h-6 w-6 text-amber-400" />
            </div>
            <div className="flex-1 min-w-0">
              <h2 className="text-xl font-black text-white truncate">{student?.name}</h2>
              <p className="text-white/40 text-sm font-medium">S/O {student?.fatherName}</p>
              <div className="flex flex-wrap gap-2 mt-2">
                <Badge variant="outline" className="text-[10px] font-black border-white/10 text-white/50">
                  <BookOpen className="h-3 w-3 mr-1" /> Adm. {student?.admissionNo}
                </Badge>
                <Badge variant="outline" className="text-[10px] font-black border-white/10 text-white/50">
                  {student?.status}
                </Badge>
              </div>
            </div>
          </div>
        </div>

        {/* QR + UPI Section */}
        {upiVpa ? (
          <div className="bg-white/5 border border-white/10 rounded-3xl p-6 space-y-6">
            <div className="text-center space-y-2">
              <p className="text-[11px] font-black uppercase tracking-widest text-amber-400">Scan & Pay via UPI</p>
              <p className="text-white/40 text-xs">Works with GPay, PhonePe, Paytm, BHIM & all UPI apps</p>
            </div>

            {/* Amount input */}
            <div className="space-y-2">
              <Label className="text-[11px] font-black uppercase tracking-widest text-white/50">Fee Amount (₹)</Label>
              <div className="relative">
                <IndianRupee className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-amber-400" />
                <Input
                  type="number"
                  placeholder="Enter amount"
                  value={amount}
                  onChange={e => handleAmountChange(e.target.value)}
                  className="h-14 pl-10 text-xl font-black bg-white/5 border-white/10 text-white placeholder:text-white/20 focus:border-amber-500/50 rounded-2xl"
                />
              </div>
            </div>

            {/* QR Code */}
            {qrUrl && (
              <div className="flex flex-col items-center gap-4">
                <div className="bg-white p-4 rounded-3xl shadow-2xl">
                  <img src={qrUrl} alt="UPI QR Code" width={240} height={240} className="rounded-2xl" />
                </div>
                <p className="text-[11px] text-white/30 font-bold text-center">
                  Pay to: <span className="text-amber-400 font-black">{upiVpa}</span>
                  <br />{instituteName}
                </p>
                <a
                  href={upiLink}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-sm uppercase tracking-wider transition-all active:scale-95 shadow-lg shadow-amber-500/20"
                >
                  <IndianRupee className="h-4 w-4" />
                  Open UPI App & Pay
                </a>
              </div>
            )}

            {!upiVpa && (
              <div className="text-center py-8 text-white/30">
                <QrCode className="h-16 w-16 mx-auto opacity-20 mb-3" />
                <p className="text-sm">UPI payment not configured for this institution yet.</p>
              </div>
            )}
          </div>
        ) : (
          <div className="bg-amber-500/10 border border-amber-500/20 rounded-3xl p-6 text-center">
            <AlertTriangle className="h-10 w-10 text-amber-400 mx-auto mb-3" />
            <p className="text-amber-300 font-bold text-sm">UPI gateway not configured by the institution yet.</p>
            <p className="text-amber-400/60 text-xs mt-1">Please contact the institution directly for payment.</p>
          </div>
        )}

        {/* Confirmation Form */}
        <div className="bg-white/5 border border-white/10 rounded-3xl p-6 space-y-5">
          <div>
            <h3 className="text-base font-black text-white">Confirm Your Payment</h3>
            <p className="text-white/40 text-xs mt-1">After paying via UPI, enter the UTR / transaction reference number below to confirm.</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-[10px] font-black uppercase tracking-widest text-white/40">Your Name</Label>
                <Input value={payerName} onChange={e => setPayerName(e.target.value)} placeholder="Parent / Guardian name" required className="h-11 bg-white/5 border-white/10 text-white placeholder:text-white/20 focus:border-amber-500/50 rounded-xl text-sm font-medium" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-[10px] font-black uppercase tracking-widest text-white/40">Phone</Label>
                <Input value={payerPhone} onChange={e => setPayerPhone(e.target.value)} placeholder="Mobile number" required className="h-11 bg-white/5 border-white/10 text-white placeholder:text-white/20 focus:border-amber-500/50 rounded-xl text-sm font-medium" />
              </div>
            </div>

            {!amount && (
              <div className="space-y-1.5">
                <Label className="text-[10px] font-black uppercase tracking-widest text-white/40">Amount Paid (₹)</Label>
                <Input type="number" value={amount} onChange={e => handleAmountChange(e.target.value)} placeholder="Enter amount paid" required className="h-11 bg-white/5 border-white/10 text-white placeholder:text-white/20 focus:border-amber-500/50 rounded-xl text-sm font-medium" />
              </div>
            )}

            <div className="space-y-1.5">
              <Label className="text-[10px] font-black uppercase tracking-widest text-white/40">UTR / Transaction Reference *</Label>
              <div className="relative">
                <Input
                  value={utrNumber}
                  onChange={e => setUtrNumber(e.target.value)}
                  placeholder="e.g. 426812345678 or TXN123456"
                  required
                  maxLength={30}
                  className="h-11 bg-white/5 border-white/10 text-white placeholder:text-white/20 focus:border-amber-500/50 rounded-xl text-sm font-mono font-bold pr-12"
                />
                {utrNumber && (
                  <button type="button" onClick={() => copyUtr(utrNumber)} className="absolute right-3 top-1/2 -translate-y-1/2 text-white/30 hover:text-amber-400 transition-colors">
                    {copied ? <CheckCircle2 className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
                  </button>
                )}
              </div>
              <p className="text-[10px] text-white/20 font-medium">Find the UTR in your UPI app's transaction history (12-digit number)</p>
            </div>

            <div className="space-y-1.5">
              <Label className="text-[10px] font-black uppercase tracking-widest text-white/40">Fee Period</Label>
              <Input value={period} onChange={e => setPeriod(e.target.value)} placeholder="e.g. April 2025" className="h-11 bg-white/5 border-white/10 text-white placeholder:text-white/20 focus:border-amber-500/50 rounded-xl text-sm font-medium" />
            </div>

            <Button
              type="submit"
              disabled={isSubmitting || !utrNumber.trim() || !amount || !payerName.trim()}
              className="w-full h-12 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-sm uppercase tracking-wider shadow-lg shadow-amber-500/20 active:scale-[0.98] transition-all"
            >
              {isSubmitting ? (
                <span className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> Submitting...</span>
              ) : (
                <span className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4" /> Confirm Payment Submission</span>
              )}
            </Button>
          </form>
        </div>

        {/* Trust signals */}
        <div className="grid grid-cols-3 gap-3">
          {[
            { icon: Shield, text: 'Secure Portal', sub: 'SSL encrypted' },
            { icon: QrCode, text: 'UPI Powered', sub: '100% Free' },
            { icon: CheckCircle2, text: 'Instant Update', sub: 'Auto verified' },
          ].map(({ icon: Icon, text, sub }) => (
            <div key={text} className="bg-white/3 border border-white/8 rounded-2xl p-3 text-center">
              <Icon className="h-5 w-5 text-amber-400/60 mx-auto mb-1.5" />
              <p className="text-[10px] font-black text-white/40 uppercase tracking-wider">{text}</p>
              <p className="text-[9px] text-white/20">{sub}</p>
            </div>
          ))}
        </div>

        <p className="text-center text-[10px] text-white/15 font-bold uppercase tracking-widest pb-8">
          SGPC LedgerLink · Powered by UPI · No gateway fees
        </p>
      </div>
    </div>
  );
}
