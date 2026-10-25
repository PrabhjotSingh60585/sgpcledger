'use client';

import * as React from 'react';
import { use, useEffect, useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { doc, getDoc, collection, addDoc, query, where, getDocs, updateDoc } from 'firebase/firestore';
import { 
  QrCode, CheckCircle2, AlertTriangle, Loader2, IndianRupee, Copy, 
  Download, ArrowLeft, Phone, User, BookOpen, Calendar, Shield, 
  CreditCard, Sparkles, ChevronRight, Printer, RefreshCw, ExternalLink,
  Landmark, Building2, Check
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { Student, OnlineFeePayment, BranchGatewayConfig, FeeStructure, StudentReceipt } from '@/lib/types';
import { FISCAL_MONTHS, buildStudentFeeReport } from '@/lib/student-fee-report';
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

function PaymentPageContent({ studentId }: { studentId: string }) {
  const searchParams = useSearchParams();
  const prefilledAmount = searchParams?.get('amount') || '';
  const prefilledPeriod = searchParams?.get('period') || '';
  const gatewayParam = searchParams?.get('gateway') || '';

  const [student, setStudent] = useState<Student | null>(null);
  const [upiVpa, setUpiVpa] = useState('');
  const [instituteName, setInstituteName] = useState('SGPC Institution');
  const [qrUrl, setQrUrl] = useState('');
  const [upiLink, setUpiLink] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // SGPC Gateway Branch state
  const [sgpcConfig, setSgpcConfig] = useState<BranchGatewayConfig | null>(null);
  const [sgpcConfigured, setSgpcConfigured] = useState<boolean>(false);
  const [sgpcUpiLink, setSgpcUpiLink] = useState('');
  const [sgpcQrUrl, setSgpcQrUrl] = useState('');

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
  const [feeStructures, setFeeStructures] = useState<FeeStructure[]>([]);
  const [feeReceipts, setFeeReceipts] = useState<StudentReceipt[]>([]);
  const [feeDataLoaded, setFeeDataLoaded] = useState(false);
  const [feeDataMessage, setFeeDataMessage] = useState('');
  const currentFiscalMonth = (() => {
    const month = new Date().toLocaleString('en-US', { month: 'long' });
    const idx = FISCAL_MONTHS.indexOf(month as (typeof FISCAL_MONTHS)[number]);
    return idx >= 0 ? month : 'April';
  })();
  const [tillMonth, setTillMonth] = useState<string>(currentFiscalMonth);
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
  const [receivingAccount, setReceivingAccount] = useState<any>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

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

        // Load the same configured fee structure and receipt ledger used by the accounts module.
        try {
          const [structureSnap, receiptSnap] = await Promise.all([
            getDocs(collection(db, 'fee_structures')),
            getDocs(query(collection(db, 'student_receipts'), where('studentId', '==', st.id))),
          ]);
          const structures = structureSnap.docs
            .map(d => ({ id: d.id, ...d.data() } as FeeStructure))
            .filter(fs => !fs.branchId || fs.branchId === st.branchId);
          const receipts = receiptSnap.docs.map(d => ({ id: d.id, ...d.data() } as StudentReceipt));
          setFeeStructures(structures);
          setFeeReceipts(receipts);
          setFeeDataLoaded(true);
          if (!structures.length) setFeeDataMessage('No fee structure is configured for this student. Please contact the school office; the gateway amount remains manually editable.');
        } catch (feeLoadError) {
          setFeeDataLoaded(true);
          setFeeDataMessage('Could not load the student fee ledger. Please verify the amount with the school office before paying.');
        }

        setPayerName(st.fatherName || '');
        setPayerPhone(st.fatherPhone || st.phoneNumber || '');

        const currentMonth = prefilledPeriod || new Date().toLocaleString('default', { month: 'long', year: 'numeric' });
        setPeriod(currentMonth);

        if (prefilledAmount && !isNaN(parseFloat(prefilledAmount)) && parseFloat(prefilledAmount) > 0) {
          setAmount(prefilledAmount);
        }

        // 2. Load Institutional Receiving Account & Bank details
        try {
          let vpa = '';
          let instName = 'SGPC Institution';

          // Check active receiving bank account from public endpoint
          const accRes = await fetch(`/api/coupi/accounts/public?branchId=${st.branchId}`);
          if (accRes.ok) {
            const accData = await accRes.json();
            if (accData.success && accData.account) {
              setReceivingAccount(accData.account);
              if (accData.account.payeeName) instName = accData.account.payeeName;
              if (accData.account.upiId) vpa = accData.account.upiId;
            }
          }

          if (!vpa) {
            const upiSnap = await getDoc(doc(db, UPI_VPA_COLLECTION, UPI_VPA_DOC));
            if (upiSnap.exists()) {
              const data = upiSnap.data();
              vpa = data?.branches?.[st.branchId]?.vpa || data?.globalVpa || '';
              if (!instName || instName === 'SGPC Institution') {
                instName = data?.branches?.[st.branchId]?.name || data?.globalName || 'SGPC Institution';
              }
            }
          }

          setUpiVpa(vpa);
          setInstituteName(instName);

          const initialAmt = prefilledAmount && !isNaN(parseFloat(prefilledAmount)) ? parseFloat(prefilledAmount) : 0;
          const note = `Fee ${st.admissionNo} ${currentMonth}`;
          if (vpa) {
            const link = generateUpiLink(vpa, instName, initialAmt, note);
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
            } else {
              setActivePaymentTab('bank_qr');
            }
          } else {
            setActivePaymentTab('bank_qr');
          }
        } catch (_) {
          setActivePaymentTab('bank_qr');
        }

        // 5. Load SGPC Gateway configuration for branch
        try {
          const sgpcRes = await fetch(`/api/banking/sgpc-gateway?branchId=${st.branchId}`);
          if (sgpcRes.ok) {
            const sgpcData = await sgpcRes.json();
            if (sgpcData.success && sgpcData.config) {
              setSgpcConfig(sgpcData.config);
              setSgpcConfigured(Boolean(sgpcData.isConfigured));
              if (sgpcData.config.payeeName) {
                setInstituteName(sgpcData.config.payeeName);
              }
              const initialAmt = prefilledAmount && !isNaN(parseFloat(prefilledAmount)) ? parseFloat(prefilledAmount) : 0;
              const note = `SGPC Fee ${st.admissionNo} ${currentMonth}`;
              const gVpa = String(sgpcData.config.upiVpa || '').trim();
              if (gVpa && sgpcData.isConfigured) {
                const sLink = generateUpiLink(gVpa, sgpcData.config.payeeName || instName, initialAmt, note);
                setSgpcUpiLink(sLink);
                setSgpcQrUrl(generateQrUrl(sLink));
              } else {
                setSgpcUpiLink('');
                setSgpcQrUrl('');
              }

              if (gatewayParam === 'sgpc' || (sgpcData.isConfigured && !coupiEnabled)) {
                setActivePaymentTab('sgpc');
              }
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

  const tillMonthIndex = Math.max(0, FISCAL_MONTHS.indexOf(tillMonth as (typeof FISCAL_MONTHS)[number]));
  const computedFeeReport = student && feeStructures.length
    ? buildStudentFeeReport({
        student,
        studentReceipts: feeReceipts.filter(r => r.status !== 'Cancelled' && r.onlinePaymentStatus !== 'pending_verification' && !(r.source === 'online_upi' && r.onlinePaymentStatus !== 'verified')),
        feeStructures,
        monthsElapsed: tillMonthIndex + 1,
      })
    : null;
  const computedAmountDue = computedFeeReport?.totalBalance ?? 0;
  const calculatedFeeHeads = React.useMemo(() => {
    if (!computedFeeReport?.heads?.length) return [];
    let remaining = Math.max(0, Number(amount) || 0);
    return computedFeeReport.heads
      .filter(head => head.balanceAmount > 0)
      .map(head => {
        const allocated = Math.min(head.balanceAmount, remaining);
        remaining = Math.max(0, remaining - allocated);
        return {
          headId: head.headId,
          headName: head.headName,
          dueAmount: head.balanceAmount,
          paidAmount: allocated,
        };
      });
  }, [computedFeeReport, amount]);
  const applyComputedAmount = () => {
    if (!computedFeeReport?.hasFeeStructure) return;
    const nextPeriod = `April–${tillMonth} ${new Date().getFullYear()}`;
    setPeriod(nextPeriod);
    handleAmountChange(String(Math.max(0, Math.round(computedAmountDue * 100) / 100)));
  };

  // Keep both QR payloads synchronized with the authoritative amount, student,
  // fee period, and currently configured beneficiary. This also covers amounts
  // applied from the calculated outstanding balance, not just manual typing.
  useEffect(() => {
    if (!student) {
      setUpiLink('');
      setQrUrl('');
      setSgpcUpiLink('');
      setSgpcQrUrl('');
      return;
    }

    const numericAmount = Number.parseFloat(amount);
    const safeAmount = Number.isFinite(numericAmount) && numericAmount > 0 ? numericAmount : 0;
    const note = `Fee ${student.admissionNo} ${student.name} ${period}`.replace(/\\s+/g, ' ').trim().slice(0, 80);
    const effectiveVpa = upiVpa.trim();

    if (effectiveVpa) {
      const link = generateUpiLink(effectiveVpa, instituteName || 'SGPC Institution', safeAmount, note);
      setUpiLink(link);
      setQrUrl(generateQrUrl(link));
    } else {
      setUpiLink('');
      setQrUrl('');
    }

    const sgpcVpa = String(sgpcConfig?.upiVpa || '').trim();
    if (sgpcConfigured && sgpcVpa) {
      const sgpcLink = generateUpiLink(sgpcVpa, sgpcConfig?.payeeName || instituteName || 'SGPC Institution', safeAmount, note);
      setSgpcUpiLink(sgpcLink);
      setSgpcQrUrl(generateQrUrl(sgpcLink));
    } else {
      setSgpcUpiLink('');
      setSgpcQrUrl('');
    }
  }, [amount, period, student, upiVpa, instituteName, sgpcConfig, sgpcConfigured]);

  const handleAmountChange = (val: string) => {
    setAmount(val);
  };

  // Launch Razorpay Checkout Flow
  const handleRazorpayPayment = async () => {
    const numAmount = parseFloat(amount);
    if (!numAmount || isNaN(numAmount) || numAmount <= 0) {
      alert('Please enter a valid fee amount.');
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
          feeHeads: calculatedFeeHeads,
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
          contact: payerPhone.trim(),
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
                feeHeads: calculatedFeeHeads,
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
          feeHeads: calculatedFeeHeads,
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
            method: 'COUPI Sovereign UPI — awaiting authoritative verification',
            transactionId: result?.utr || orderData.paymentId,
            date: new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
            // A browser checkout callback is not proof of bank settlement.
            // Only the signed gateway webhook / bank-credit matcher may verify the receipt.
            isInstantVerified: false,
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
        payerName: payerName.trim() || student.fatherName || 'Parent / Guardian',
        payerPhone: payerPhone.trim(),
        paymentDate: new Date().toISOString().split('T')[0],
        status: 'pending',
        gateway: 'upi',
        createdAt: new Date().toISOString(),
        period: period || 'Current Cycle',
        narration: `Bank QR direct transfer by parent for ${student.name} (${student.admissionNo})`,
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
        items: calculatedFeeHeads.length ? calculatedFeeHeads : [{ headId: 'online-tuition', headName: 'Tuition Fee', dueAmount: numAmount, paidAmount: numAmount }],
        transactionId: cleanUtr,
        narration: `Parent Bank QR UPI Submission — UTR: ${cleanUtr}`,
        source: 'online_upi' as const,
        gateway: 'upi',
        utrNumber: cleanUtr,
        onlinePaymentStatus: 'pending_verification' as const,
        paymentRefId: paymentRef.id,
      };
      const receiptRef = await addDoc(collection(db, 'student_receipts'), receiptData);
      await updateDoc(paymentRef, { receiptId: receiptRef.id });

      // 3. Trigger bank webhook matching in background
      let isAutoVerified = false;
      try {
        const matchRes = await fetch('/api/coupi/bank-webhook', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'match_utr',
            utrNumber: cleanUtr,
            amount: numAmount,
            studentId: student.id,
            branchId: student.branchId,
            receiptId: receiptRef.id,
            paymentId: paymentRef.id,
          }),
        });
        const matchData = await matchRes.json();
        if (matchData?.matched) {
          isAutoVerified = true;
        }
      } catch (_) {}

      setReceiptInfo({
        receiptNo: `UPI-${cleanUtr.slice(-6)}`,
        amount: numAmount,
        method: 'Bank QR / Direct UPI',
        transactionId: cleanUtr,
        date: new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
        isInstantVerified: isAutoVerified,
      });
      setSubmitted(true);
    } catch (err: any) {
      console.error('Payment submission failed:', err);
      alert('Submission failed. Please check your internet connection and try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // SGPC Gateway UTR confirmation submission
  const handleSgpcSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db || !student) return;
    const cleanUtr = utrNumber.trim().toUpperCase();
    if (!cleanUtr || cleanUtr.length < 6) {
      alert('Please enter a valid bank UTR / transaction reference number (minimum 6 characters).');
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
        payerName: payerName.trim() || student.fatherName || 'Parent / Guardian',
        payerPhone: payerPhone.trim(),
        paymentDate: new Date().toISOString().split('T')[0],
        status: 'pending',
        gateway: 'sgpc',
        createdAt: new Date().toISOString(),
        period: period || 'Current Cycle',
        narration: `SGPC Official Gateway Fee Payment for ${student.name} (${student.admissionNo}) — Merchant: ${sgpcConfig?.merchantId || 'SGPC'}`,
      };
      const paymentRef = await addDoc(collection(db, 'online_fee_payments'), payment);

      // 2. Post receipt in student_receipts
      const receiptData = {
        studentId: student.id,
        branchId: student.branchId,
        receiptNo: `SGPC-${cleanUtr.slice(-6)}`,
        amount: numAmount,
        balanceAmount: 0,
        mode: 'UPI' as const,
        receivedOn: new Date().toISOString(),
        transactionDate: new Date().toISOString(),
        period: period || 'Current Cycle',
        items: [{ headId: 'online-tuition', headName: 'Tuition Fee', dueAmount: numAmount, paidAmount: numAmount }],
        transactionId: cleanUtr,
        narration: `Official SGPC Gateway Collection — Merchant: ${sgpcConfig?.merchantId || 'SGPC'} (UTR: ${cleanUtr})`,
        source: 'online_upi' as const,
        gateway: 'sgpc',
        utrNumber: cleanUtr,
        onlinePaymentStatus: 'pending_verification' as const,
        paymentRefId: paymentRef.id,
      };
      const receiptRef = await addDoc(collection(db, 'student_receipts'), receiptData);
      await updateDoc(paymentRef, { receiptId: receiptRef.id });

      // 3. Trigger bank matching
      let isAutoVerified = false;
      try {
        const matchRes = await fetch('/api/coupi/bank-webhook', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'match_utr',
            utrNumber: cleanUtr,
            amount: numAmount,
            studentId: student.id,
            branchId: student.branchId,
            receiptId: receiptRef.id,
            paymentId: paymentRef.id,
          }),
        });
        const matchData = await matchRes.json();
        if (matchData?.matched) {
          isAutoVerified = true;
        }
      } catch (_) {}

      setReceiptInfo({
        receiptNo: `SGPC-${cleanUtr.slice(-6)}`,
        amount: numAmount,
        method: `SGPC Official Gateway (${sgpcConfig?.merchantId || 'Direct Settlement'})`,
        transactionId: cleanUtr,
        date: new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
        isInstantVerified: isAutoVerified,
      });
      setSubmitted(true);
    } catch (err: any) {
      console.error('SGPC Gateway payment submission failed:', err);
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

          <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4 space-y-3">
            <div className="space-y-1">
              <Label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Pay fees up to month</Label>
              <p className="text-xs text-slate-500">Choose the last month to include. The total is calculated from the assigned fee structure and recorded receipts.</p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3">
              <select
                value={tillMonth}
                onChange={e => {
                  const nextMonth = e.target.value;
                  setTillMonth(nextMonth);
                  const idx = FISCAL_MONTHS.indexOf(nextMonth as (typeof FISCAL_MONTHS)[number]);
                  const report = student && feeStructures.length ? buildStudentFeeReport({
                    student,
                    studentReceipts: feeReceipts.filter(r => r.status !== 'Cancelled' && r.onlinePaymentStatus !== 'pending_verification' && !(r.source === 'online_upi' && r.onlinePaymentStatus !== 'verified')),
                    feeStructures,
                    monthsElapsed: idx + 1,
                  }) : null;
                  if (report?.hasFeeStructure) {
                    setPeriod(`April–${nextMonth} ${new Date().getFullYear()}`);
                    handleAmountChange(String(Math.max(0, Math.round(report.totalBalance * 100) / 100)));
                  }
                }}
                className="h-11 flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3 text-sm font-bold text-white"
              >
                {FISCAL_MONTHS.map(month => <option key={month} value={month}>{month}</option>)}
              </select>
              <Button type="button" onClick={applyComputedAmount} disabled={!computedFeeReport?.hasFeeStructure} className="h-11 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold">
                Calculate total
              </Button>
            </div>
            {computedFeeReport?.hasFeeStructure ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl bg-slate-900 p-3">
                  <p className="text-[10px] uppercase tracking-wider text-slate-400">Outstanding through {tillMonth}</p>
                  <p className="mt-1 text-xl font-black text-emerald-400">{INR(computedAmountDue)}</p>
                </div>
                <div className="rounded-xl bg-slate-900 p-3">
                  <p className="text-[10px] uppercase tracking-wider text-slate-400">Payment option</p>
                  <p className="mt-1 text-sm font-bold text-white">Pay full amount or enter less below</p>
                </div>
              </div>
            ) : (
              <p className="text-xs text-amber-300">{feeDataMessage || (feeDataLoaded ? 'No matching fee structure found. Contact the school office to confirm dues.' : 'Loading student fee structure and receipt history…')}</p>
            )}
            <p className="text-[11px] text-slate-400">A lower amount is recorded as a partial payment for the selected period; the unpaid balance must remain outstanding until verified and reconciled.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-1 gap-4">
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

          </div>
        </div>

        {/* Payment Methods Selection */}
        <div className="space-y-3">
          <Label className="text-[10px] font-black uppercase tracking-widest text-slate-400 pl-1">Step 2: Choose Payment Method</Label>
          
          <Tabs value={activePaymentTab} onValueChange={setActivePaymentTab} className="w-full">
            <TabsList className={`grid ${sgpcConfigured && coupiEnabled ? 'grid-cols-4' : (sgpcConfigured || coupiEnabled ? 'grid-cols-3' : 'grid-cols-2')} h-14 bg-slate-900 border border-slate-800/80 p-1.5 rounded-2xl gap-1`}>
              {sgpcConfigured && sgpcConfig && (
                <TabsTrigger 
                  value="sgpc" 
                  className="rounded-xl font-black text-xs uppercase tracking-wider gap-2 data-[state=active]:bg-amber-600 data-[state=active]:text-white text-slate-400 transition-all truncate"
                >
                  <Shield className="h-4 w-4 text-amber-400 shrink-0" />
                  <span className="truncate">SGPC Gateway</span>
                </TabsTrigger>
              )}
              {coupiEnabled && (
                <TabsTrigger 
                  value="coupi" 
                  className="rounded-xl font-black text-xs uppercase tracking-wider gap-2 data-[state=active]:bg-emerald-600 data-[state=active]:text-white text-slate-400 transition-all truncate"
                >
                  <Sparkles className="h-4 w-4 text-emerald-400 shrink-0" />
                  <span className="truncate">Sovereign UPI</span>
                </TabsTrigger>
              )}
              <TabsTrigger 
                value="bank_qr" 
                className="rounded-xl font-black text-xs uppercase tracking-wider gap-2 data-[state=active]:bg-sky-600 data-[state=active]:text-white text-slate-400 transition-all truncate"
              >
                <Landmark className="h-4 w-4 text-sky-400 shrink-0" />
                <span className="truncate">Trust Bank &amp; Direct Transfer</span>
              </TabsTrigger>
              <TabsTrigger 
                value="razorpay" 
                className="rounded-xl font-black text-xs uppercase tracking-wider gap-2 data-[state=active]:bg-orange-500 data-[state=active]:text-white text-slate-400 transition-all truncate"
              >
                <CreditCard className="h-4 w-4 shrink-0" />
                <span className="truncate">Cards &amp; NetBanking</span>
              </TabsTrigger>
            </TabsList>

            {/* TAB: SGPC INSTITUTIONAL GATEWAY */}
            {sgpcConfigured && sgpcConfig && (
              <TabsContent value="sgpc" className="pt-2 focus-visible:ring-0 space-y-4">
                <div className="bg-slate-900 border border-amber-500/30 rounded-3xl p-6 space-y-6 shadow-xl relative overflow-hidden">
                  <div className="absolute top-0 right-0 w-32 h-32 bg-amber-500/10 rounded-full blur-2xl pointer-events-none" />
                  
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-base font-black text-white">Official SGPC Branch Payment Gateway</h3>
                        <Badge className="bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[9px] font-black uppercase">
                          🏛️ {sgpcConfig.merchantId}
                        </Badge>
                        <Badge className="bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[9px] font-black uppercase">
                          Direct Settlement
                        </Badge>
                      </div>
                      <p className="text-slate-400 text-xs mt-1">
                        Official branch fee collection gateway with verified merchant account and direct bank settlement into {sgpcConfig.payeeName}.
                      </p>
                    </div>

                    {sgpcConfig.upiVpa && (
                      <div className="bg-slate-950/80 border border-slate-800 rounded-2xl px-3 py-2 flex items-center justify-between gap-3 shrink-0">
                        <div>
                          <p className="text-[9px] font-black uppercase tracking-wider text-slate-500">Gateway UPI VPA</p>
                          <p className="text-xs font-mono font-bold text-amber-400">{sgpcConfig.upiVpa}</p>
                        </div>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            navigator.clipboard.writeText(sgpcConfig.upiVpa || '');
                            setCopied(true);
                            setTimeout(() => setCopied(false), 2000);
                          }}
                          className="h-8 w-8 p-0 rounded-xl hover:bg-slate-800 text-slate-300"
                          title="Copy VPA"
                        >
                          {copied ? <CheckCircle2 className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
                        </Button>
                      </div>
                    )}
                  </div>

                  {/* Branch Settlement Account Card */}
                  <div className="bg-slate-950/90 border border-amber-500/40 rounded-2xl p-5 space-y-3">
                    <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                      <div className="flex items-center gap-2">
                        <Shield className="h-4 w-4 text-amber-400" />
                        <span className="text-xs font-black text-white uppercase tracking-wider">Branch Settlement Account</span>
                      </div>
                      <Badge className="bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[9px] uppercase font-black">
                        Terminal {sgpcConfig.terminalId || 'T1'}
                      </Badge>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                      <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3 space-y-1">
                        <span className="text-[9px] font-black uppercase tracking-wider text-slate-500">Beneficiary / Payee</span>
                        <p className="font-bold text-white text-xs truncate">{sgpcConfig.payeeName}</p>
                      </div>

                      <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3 space-y-1">
                        <span className="text-[9px] font-black uppercase tracking-wider text-slate-500">Settlement Bank</span>
                        <p className="font-bold text-white text-xs truncate">{sgpcConfig.bankName}</p>
                      </div>

                      <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3 space-y-1">
                        <span className="text-[9px] font-black uppercase tracking-wider text-slate-500">Account Number</span>
                        <div className="flex items-center justify-between gap-1">
                          <p className="font-mono font-black text-amber-400 text-xs sm:text-sm truncate">{sgpcConfig.accountNumber}</p>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              navigator.clipboard.writeText(sgpcConfig.accountNumber);
                              setCopiedKey('sgpc_acc');
                              setTimeout(() => setCopiedKey(null), 2000);
                            }}
                            className="h-6 w-6 p-0 text-slate-400 hover:text-white shrink-0"
                          >
                            {copiedKey === 'sgpc_acc' ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                          </Button>
                        </div>
                      </div>

                      <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3 space-y-1">
                        <span className="text-[9px] font-black uppercase tracking-wider text-slate-500">IFSC Code</span>
                        <div className="flex items-center justify-between gap-1">
                          <p className="font-mono font-black text-amber-400 text-xs sm:text-sm">{sgpcConfig.ifscCode}</p>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              navigator.clipboard.writeText(sgpcConfig.ifscCode);
                              setCopiedKey('sgpc_ifsc');
                              setTimeout(() => setCopiedKey(null), 2000);
                            }}
                            className="h-6 w-6 p-0 text-slate-400 hover:text-white shrink-0"
                          >
                            {copiedKey === 'sgpc_ifsc' ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                          </Button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* QR & UPI intent */}
                  <div className="bg-slate-950/90 border border-slate-800 rounded-2xl p-6 flex flex-col md:flex-row items-center gap-6 justify-center">
                    <div className="bg-white p-4 rounded-2xl shadow-xl shadow-black/40 flex flex-col items-center shrink-0">
                      {sgpcQrUrl ? (
                        <img 
                          src={sgpcQrUrl} 
                          alt="SGPC Gateway QR Code" 
                          className="w-48 h-48 md:w-56 md:h-56 object-contain" 
                        />
                      ) : (
                        <div className="w-48 h-48 flex items-center justify-center bg-slate-100 rounded-xl">
                          <QrCode className="h-16 w-16 text-slate-400" />
                        </div>
                      )}
                      <p className="text-[10px] font-black tracking-wider text-slate-600 mt-2 uppercase">
                        Scan with Any UPI App
                      </p>
                    </div>

                    <div className="space-y-4 text-center md:text-left flex-1 max-w-sm">
                      <div>
                        <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">Payable Fee</span>
                        <p className="text-3xl font-black text-amber-400">
                          {amount && !isNaN(parseFloat(amount)) && parseFloat(amount) > 0 ? INR(parseFloat(amount)) : 'Enter Amount Above'}
                        </p>
                        <p className="text-xs text-slate-400 mt-1">
                          Beneficiary: <strong className="text-white">{sgpcConfig.payeeName}</strong>
                        </p>
                      </div>

                      <div className="bg-slate-900 border border-slate-800 rounded-xl p-3 text-xs space-y-1">
                        <p className="text-slate-300 font-bold flex items-center gap-1.5 justify-center md:justify-start">
                          <CheckCircle2 className="h-3.5 w-3.5 text-amber-400" /> Direct Institutional Bank Settlement
                        </p>
                        <p className="text-[11px] text-slate-400">
                          NetBanking, IMPS, NEFT, Google Pay, PhonePe, and Paytm supported.
                        </p>
                      </div>

                      {sgpcUpiLink && (
                        <a
                          href={sgpcUpiLink}
                          className="inline-flex w-full items-center justify-center gap-2 h-11 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-black text-xs uppercase tracking-wider transition-all shadow-lg shadow-amber-600/20 active:scale-95"
                        >
                          <ExternalLink className="h-4 w-4" /> Open In Mobile UPI App
                        </a>
                      )}
                    </div>
                  </div>

                  {/* Submission form */}
                  <form onSubmit={handleSgpcSubmit} className="bg-slate-950/90 border border-amber-500/20 rounded-2xl p-5 space-y-4">
                    <div className="flex items-center gap-2 pb-2 border-b border-slate-800">
                      <CheckCircle2 className="h-4 w-4 text-amber-400" />
                      <h4 className="text-xs font-black uppercase tracking-wider text-white">
                        Confirm SGPC Gateway Payment Details
                      </h4>
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      After completing the transaction via UPI or NetBanking to the branch account above, enter your 12-digit UTR or Transaction Reference number below.
                    </p>

                    <div className="space-y-1.5">
                      <Label className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                        Bank Transaction Reference / UTR Number *
                      </Label>
                      <Input
                        value={utrNumber}
                        onChange={e => setUtrNumber(e.target.value.toUpperCase())}
                        placeholder="e.g. 429810294821 or UPI Ref ID"
                        className="h-12 font-mono text-sm uppercase font-bold bg-slate-900 border-slate-800 text-white placeholder:text-slate-600 rounded-xl focus:border-amber-500"
                      />
                    </div>

                    <Button
                      type="submit"
                      disabled={isSubmitting || !utrNumber.trim() || !amount || parseFloat(amount) <= 0}
                      className="w-full h-12 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-black text-xs uppercase tracking-wider shadow-lg shadow-amber-600/20 active:scale-98 transition-all gap-2"
                    >
                      {isSubmitting ? (
                        <><Loader2 className="h-4 w-4 animate-spin" /> Verifying &amp; Generating Receipt...</>
                      ) : (
                        <><CheckCircle2 className="h-4 w-4" /> Confirm &amp; Generate Fee Receipt</>
                      )}
                    </Button>
                  </form>
                </div>
              </TabsContent>
            )}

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
                      <><Sparkles className="h-5 w-5" /> Pay {amount && !isNaN(parseFloat(amount)) ? INR(parseFloat(amount)) : 'Now'} via SGPC Gateway</>
                    )}
                  </Button>

                  <p className="text-[11px] text-slate-500 text-center flex items-center justify-center gap-2">
                    <Shield className="h-3.5 w-3.5 text-emerald-400" />
                    Encrypted institutional peer-to-peer UPI bridge. 0% intermediary surcharge.
                  </p>
                </div>
              </TabsContent>
            )}

            {/* TAB 1: TRUST BANK TRANSFER & QR CODE */}
            <TabsContent value="bank_qr" className="pt-2 focus-visible:ring-0 space-y-4">
              <div className="bg-slate-900 border border-sky-500/30 rounded-3xl p-6 space-y-6 shadow-xl relative overflow-hidden">
                <div className="absolute top-0 right-0 w-32 h-32 bg-sky-500/10 rounded-full blur-2xl pointer-events-none" />
                
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-base font-black text-white">Direct Institutional Bank Deposit</h3>
                      <Badge className="bg-sky-500/20 text-sky-300 border border-sky-500/30 text-[9px] font-black uppercase">
                        🏛️ Trust Account Settlement
                      </Badge>
                      <Badge className="bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[9px] font-black uppercase">
                        0% Surcharge
                      </Badge>
                    </div>
                    <p className="text-slate-400 text-xs mt-1">
                      Pay directly into the official trust bank account of {instituteName} via NetBanking, NEFT, IMPS, RTGS, or UPI.
                    </p>
                  </div>
                  {upiVpa && (
                    <div className="bg-slate-950/80 border border-slate-800 rounded-2xl px-3 py-2 flex items-center justify-between gap-3 shrink-0">
                      <div>
                        <p className="text-[9px] font-black uppercase tracking-wider text-slate-500">Official UPI VPA</p>
                        <p className="text-xs font-mono font-bold text-sky-400">{upiVpa}</p>
                      </div>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          navigator.clipboard.writeText(upiVpa);
                          setCopied(true);
                          setTimeout(() => setCopied(false), 2000);
                        }}
                        className="h-8 w-8 p-0 rounded-xl hover:bg-slate-800 text-slate-300"
                        title="Copy VPA"
                      >
                        {copied ? <CheckCircle2 className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
                      </Button>
                    </div>
                  )}
                </div>

                {/* Institutional Trust Bank Account Card */}
                {receivingAccount?.accountNumber && (
                  <div className="bg-slate-950/90 border border-sky-500/40 rounded-2xl p-5 space-y-3">
                    <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                      <div className="flex items-center gap-2">
                        <Landmark className="h-4 w-4 text-sky-400" />
                        <span className="text-xs font-black text-white uppercase tracking-wider">Official Bank Account Details</span>
                      </div>
                      <Badge className="bg-sky-500/20 text-sky-300 border border-sky-500/30 text-[9px] uppercase font-black">
                        {receivingAccount.accountType || 'TRUST'}
                      </Badge>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                      {/* Beneficiary Name */}
                      <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3 space-y-1">
                        <span className="text-[9px] font-black uppercase tracking-wider text-slate-500">Beneficiary / Payee Name</span>
                        <div className="flex items-center justify-between gap-1">
                          <p className="font-bold text-white text-xs truncate">{receivingAccount.payeeName || instituteName}</p>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              navigator.clipboard.writeText(receivingAccount.payeeName || instituteName);
                              setCopiedKey('payee');
                              setTimeout(() => setCopiedKey(null), 2000);
                            }}
                            className="h-6 w-6 p-0 text-slate-400 hover:text-white shrink-0"
                            title="Copy Beneficiary Name"
                          >
                            {copiedKey === 'payee' ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                          </Button>
                        </div>
                      </div>

                      {/* Bank Name */}
                      <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3 space-y-1">
                        <span className="text-[9px] font-black uppercase tracking-wider text-slate-500">Bank &amp; Branch</span>
                        <p className="font-bold text-white text-xs truncate">
                          {receivingAccount.bankName || 'Institutional Bank'}
                          {receivingAccount.branchName ? ` (${receivingAccount.branchName})` : ''}
                        </p>
                      </div>

                      {/* Account Number */}
                      <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3 space-y-1">
                        <span className="text-[9px] font-black uppercase tracking-wider text-slate-500">Account Number</span>
                        <div className="flex items-center justify-between gap-1">
                          <p className="font-mono font-black text-sky-400 text-xs sm:text-sm truncate">{receivingAccount.accountNumber}</p>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              navigator.clipboard.writeText(receivingAccount.accountNumber);
                              setCopiedKey('acc');
                              setTimeout(() => setCopiedKey(null), 2000);
                            }}
                            className="h-6 w-6 p-0 text-slate-400 hover:text-white shrink-0"
                            title="Copy Account Number"
                          >
                            {copiedKey === 'acc' ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                          </Button>
                        </div>
                      </div>

                      {/* IFSC Code */}
                      <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3 space-y-1">
                        <span className="text-[9px] font-black uppercase tracking-wider text-slate-500">IFSC Code</span>
                        <div className="flex items-center justify-between gap-1">
                          <p className="font-mono font-black text-sky-400 text-xs sm:text-sm">{receivingAccount.ifscCode}</p>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              navigator.clipboard.writeText(receivingAccount.ifscCode);
                              setCopiedKey('ifsc');
                              setTimeout(() => setCopiedKey(null), 2000);
                            }}
                            className="h-6 w-6 p-0 text-slate-400 hover:text-white shrink-0"
                            title="Copy IFSC Code"
                          >
                            {copiedKey === 'ifsc' ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                          </Button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* QR Display Card (Shown if UPI is available) */}
                {upiVpa ? (
                  <div className="bg-slate-950/90 border border-slate-800 rounded-2xl p-6 flex flex-col md:flex-row items-center gap-6 justify-center">
                    <div className="bg-white p-4 rounded-2xl shadow-xl shadow-black/40 flex flex-col items-center shrink-0">
                      {qrUrl ? (
                        <img 
                          src={qrUrl} 
                          alt="Bank Payment QR Code" 
                          className="w-48 h-48 md:w-56 md:h-56 object-contain" 
                        />
                      ) : (
                        <div className="w-48 h-48 flex items-center justify-center bg-slate-100 rounded-xl">
                          <QrCode className="h-16 w-16 text-slate-400" />
                        </div>
                      )}
                      <p className="text-[10px] font-black tracking-wider text-slate-600 mt-2 uppercase">
                        Scan with Any UPI App
                      </p>
                    </div>

                    <div className="space-y-4 text-center md:text-left flex-1 max-w-sm">
                      <div>
                        <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">Payable Amount</span>
                        <p className="text-3xl font-black text-emerald-400">
                          {amount && !isNaN(parseFloat(amount)) && parseFloat(amount) > 0 ? INR(parseFloat(amount)) : 'Enter Amount Above'}
                        </p>
                        <p className="text-xs text-slate-400 mt-1">
                          Beneficiary: <strong className="text-white">{instituteName}</strong>
                        </p>
                      </div>

                      <div className="bg-slate-900 border border-slate-800 rounded-xl p-3 text-xs space-y-1">
                        <p className="text-slate-300 font-bold flex items-center gap-1.5 justify-center md:justify-start">
                          <CheckCircle2 className="h-3.5 w-3.5 text-sky-400" /> Instant Direct Bank Settlement
                        </p>
                        <p className="text-[11px] text-slate-400">
                          The UPI QR pre-fills the configured UPI beneficiary, exact amount and fee reference in compatible UPI apps. For NEFT/IMPS, use the account number and IFSC shown above; those bank-transfer fields cannot be auto-filled by every UPI app.
                        </p>
                      </div>

                      {upiLink && (
                        <a
                          href={upiLink}
                          className="inline-flex w-full items-center justify-center gap-2 h-11 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-black text-xs uppercase tracking-wider transition-all shadow-lg shadow-sky-600/20 active:scale-95"
                        >
                          <ExternalLink className="h-4 w-4" /> Open In Mobile UPI App
                        </a>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800 text-center space-y-2">
                    <p className="text-sm font-bold text-slate-200">
                      Please transfer <span className="text-emerald-400 font-black">{amount && !isNaN(parseFloat(amount)) && parseFloat(amount) > 0 ? INR(parseFloat(amount)) : 'fee amount'}</span> using your bank app (NEFT / IMPS / RTGS / NetBanking) to the account above.
                    </p>
                    <p className="text-xs text-slate-400">
                      After transferring, note the 12-digit UTR / Transaction Reference number and submit below to log your fee payment.
                    </p>
                  </div>
                )}

                {/* Step 3: Enter UTR to Generate Receipt */}
                <form onSubmit={handleUpiSubmit} className="bg-slate-950/80 border border-slate-800 rounded-2xl p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-xs font-black text-white uppercase tracking-wider">
                        Step 3: Enter 12-Digit Bank UTR / Reference Number
                      </h4>
                      <p className="text-[11px] text-slate-400">
                        We will match the UTR automatically when an authorized bank-credit feed is available. Otherwise enter the bank UTR here. Returning from a UPI app alone cannot confirm settlement; the receipt stays pending until the bank credit is verified.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2 space-y-1">
                      <Input
                        value={utrNumber}
                        onChange={e => setUtrNumber(e.target.value.replace(/[^0-9a-zA-Z]/g, '').toUpperCase())}
                        placeholder="e.g. 429182749102"
                        maxLength={22}
                        className="h-12 bg-slate-900 border-slate-700 text-white font-mono text-sm uppercase placeholder:text-slate-600 rounded-xl focus:border-sky-500"
                      />
                    </div>
                    <Button
                      type="submit"
                      disabled={isSubmitting || !utrNumber.trim() || utrNumber.trim().length < 6 || !amount || parseFloat(amount) <= 0}
                      className="h-12 bg-sky-600 hover:bg-sky-500 text-white font-black text-xs uppercase tracking-wider rounded-xl shadow-lg shadow-sky-600/20 gap-2"
                    >
                      {isSubmitting ? (
                        <><Loader2 className="h-4 w-4 animate-spin" /> Verifying...</>
                      ) : (
                        <><CheckCircle2 className="h-4 w-4" /> Submit & Get Receipt</>
                      )}
                    </Button>
                  </div>

                  <p className="text-[10px] text-slate-500 flex items-center gap-1.5">
                    <Shield className="h-3 w-3 text-sky-400 shrink-0" />
                    UTR is verified automatically against incoming bank credit notifications and posted to student ledger.
                  </p>
                </form>
              </div>
            </TabsContent>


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

export default function PaymentPage({ params }: { params: Promise<{ studentId: string }> }) {
  const { studentId } = use(params);
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-4">
        <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
      </div>
    }>
      <PaymentPageContent studentId={studentId} />
    </Suspense>
  );
}
