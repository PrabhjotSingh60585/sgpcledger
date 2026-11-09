'use client';

import * as React from 'react';
import { use, useEffect, useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { doc, getDoc, collection, addDoc, query, where, getDocs, updateDoc, onSnapshot } from 'firebase/firestore';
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
import { generateQrDataUrl } from '@/lib/qr-code';

function generateUpiLink(vpa: string, name: string, amount: number, note: string) {
  const params = new URLSearchParams({
    pa: vpa,
    pn: name,
    am: amount.toFixed(2),
    tn: note,
    cu: 'INR',
  });
  return `upi://pay?${params.toString().replace(/\+/g, '%20')}`;
}

function formatClassRemark(student: { name?: unknown; fatherName?: unknown; className?: unknown; currentClass?: unknown; class?: unknown; classId?: unknown; section?: unknown }) {
  const rawClass = String(student.className || student.currentClass || student.class || student.classId || '').trim();
  const className = rawClass.replace(/^class\\s*/i, '').trim();
  const section = String(student.section || '').trim();
  let classSection = className;
  if (className && section && !className.toLowerCase().endsWith('-' + section.toLowerCase())) {
    classSection = className + '-' + section;
  } else if (!className) {
    classSection = section;
  }
  const studentName = String(student.name || '').replace(/\\s+/g, ' ').trim();
  const fatherName = String(student.fatherName || '').replace(/\\s+/g, ' ').trim();
  return ('Name ' + studentName + ' S/D of ' + fatherName + ' Class ' + classSection)
    .replace(/\\s+/g, ' ').trim().slice(0, 80);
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
  const [sgpcOrderRef, setSgpcOrderRef] = useState('');

  // Razorpay Gateway state
  const [razorpayKeyId, setRazorpayKeyId] = useState<string>('');
  const [razorpayEnabled, setRazorpayEnabled] = useState<boolean>(true);
  const [isRazorpayProcessing, setIsRazorpayProcessing] = useState(false);
  const [phonePeEnabled, setPhonePeEnabled] = useState(false);
  const [isPhonePeProcessing, setIsPhonePeProcessing] = useState(false);
  const [phonePeReturnMessage, setPhonePeReturnMessage] = useState('');
  const checkedPhonePeOrder = React.useRef('');
  const phonePeOrderId = searchParams?.get('phonepe_order_id') || '';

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
  const [paymentMode, setPaymentMode] = useState<'full' | 'custom'>('full');
  const [selectedFeeHeadIds, setSelectedFeeHeadIds] = useState<string[]>([]);
  const [feeStructures, setFeeStructures] = useState<FeeStructure[]>([]);
  const [feeReceipts, setFeeReceipts] = useState<StudentReceipt[]>([]);
  const [onlinePayments, setOnlinePayments] = useState<OnlineFeePayment[]>([]);
  const [feeDataLoaded, setFeeDataLoaded] = useState(false);
  const [feeDataMessage, setFeeDataMessage] = useState('');
  const currentFiscalMonth = (() => {
    const month = new Date().toLocaleString('en-US', { month: 'long' });
    const idx = FISCAL_MONTHS.indexOf(month as (typeof FISCAL_MONTHS)[number]);
    return idx >= 0 ? month : 'April';
  })();
  const [tillMonth, setTillMonth] = useState<string>(currentFiscalMonth);
  const [utrNumber, setUtrNumber] = useState('');
  const [paymentScreenshot, setPaymentScreenshot] = useState<File | null>(null);
  const [isReadingScreenshot, setIsReadingScreenshot] = useState(false);
  const [screenshotPreview, setScreenshotPreview] = useState('');
  const [pendingPaymentId, setPendingPaymentId] = useState('');
  const [payerName, setPayerName] = useState('');
  const [payerPhone, setPayerPhone] = useState('');
  const [period, setPeriod] = useState('');
  const [selectedHistoryMonth, setSelectedHistoryMonth] = useState('all');
  const [isPaymentHistoryOpen, setIsPaymentHistoryOpen] = useState(false);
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
      // Public profile and fee details load through the server endpoint, even if client Firestore is unavailable.
      try {
        // Load the public payment profile and current fee ledger from the server.
        // Do not rely on client Firestore permissions, which can differ across devices.
        const ledgerResponse = await fetch('/api/auth/student-access', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          cache: 'no-store',
          body: JSON.stringify({ action: 'payment-fee-ledger', studentId }),
        });
        const ledger = await ledgerResponse.json().catch(() => ({}));
        if (!ledgerResponse.ok || !ledger.success || !ledger.student) {
          throw new Error(ledger.error || 'Student payment link is invalid or fee details are unavailable.');
        }
        const st = { ...ledger.student, id: String(ledger.student.id || studentId) } as Student;
        if (ledger.studentClassName && !st.className && !st.currentClass) st.className = String(ledger.studentClassName);
        setStudent(st);
        setFeeStructures(Array.isArray(ledger.feeStructures) ? ledger.feeStructures as FeeStructure[] : []);
        setFeeReceipts(Array.isArray(ledger.receipts) ? ledger.receipts as StudentReceipt[] : []);
        setOnlinePayments(Array.isArray(ledger.onlinePayments) ? ledger.onlinePayments as OnlineFeePayment[] : []);
        setFeeDataLoaded(true);
        if (!ledger.feeStructures?.length) setFeeDataMessage('No matching fee structure is configured for this student. Please contact the school office.');
        else setFeeDataMessage('');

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

          setUpiVpa(vpa);
          setInstituteName(instName);

          const initialAmt = prefilledAmount && !isNaN(parseFloat(prefilledAmount)) ? parseFloat(prefilledAmount) : 0;
          const note = formatClassRemark(st).slice(0, 80);
          if (vpa) {
            const link = generateUpiLink(vpa, instName, initialAmt, note);
            setUpiLink(link);
            setQrUrl(generateQrUrl(link));
            generateQrDataUrl(link, 260).then(setQrUrl).catch(() => {});
          }
        } catch (_) {}

        try {
          const phonePeRes = await fetch(`/api/phonepe/config?branchId=${encodeURIComponent(st.branchId || '')}`, { cache: 'no-store' });
          if (phonePeRes.ok) {
            const phonePeData = await phonePeRes.json();
            setPhonePeEnabled(phonePeData.enabled === true);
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

        // COUPI/Sovereign UPI is not a separate payment method.
        // UPI QR and intent payments are provided by the official SGPC Gateway.
        setCoupiEnabled(false);
        setActivePaymentTab(phonePeOrderId || gatewayParam === 'phonepe' ? 'phonepe' : 'razorpay');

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
              const note = formatClassRemark(st).slice(0, 80);
              const gVpa = String(sgpcData.config.upiVpa || 'babaajapalsingh@psb').trim();
              const initialOrderRef = `SGPC-${st.admissionNo ? st.admissionNo.replace(/[^a-zA-Z0-9]/g, '') : 'FEE'}-${initialAmt > 0 ? Math.round(initialAmt) : '0'}-${Date.now().toString(36).toUpperCase()}`;
              setSgpcOrderRef(initialOrderRef);

              if (gVpa) {
                const sParams = new URLSearchParams({
                  pa: gVpa,
                  pn: sgpcData.config.payeeName || 'Baba Ajapal Singh Khalsa Public School, Nabha',
                  cu: 'INR',
                  tn: note,
                  tr: initialOrderRef,
                });
                if (initialAmt > 0) sParams.set('am', initialAmt.toFixed(2));
                const sLink = `upi://pay?${sParams.toString().replace(/\+/g, '%20')}`;
                setSgpcUpiLink(sLink);
                setSgpcQrUrl(generateQrUrl(sLink, 320));
                generateQrDataUrl(sLink, 320).then(setSgpcQrUrl).catch(() => {});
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

  const verifyPhonePeReturn = async (orderId: string) => {
    if (!orderId || checkedPhonePeOrder.current === orderId) return;
    checkedPhonePeOrder.current = orderId;
    setIsPhonePeProcessing(true);
    setPhonePeReturnMessage('Checking payment status with PhonePe…');
    try {
      const response = await fetch('/api/phonepe/verify', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ orderId }),
      });
      const result = await response.json();
      if (result.success && result.state === 'COMPLETED') {
        setReceiptInfo({ receiptNo: result.receiptNo, amount: result.amount, method: 'PhonePe Online Gateway', transactionId: result.transactionId, date: new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }), isInstantVerified: true });
        setPhonePeReturnMessage('Payment verified. Your fee receipt is ready.');
        setSubmitted(true);
      } else if (result.pending) {
        checkedPhonePeOrder.current = '';
        setPhonePeReturnMessage('PhonePe has not confirmed this payment yet. Use Check payment status again in a moment.');
      } else {
        throw new Error(result.error || 'PhonePe could not verify this payment.');
      }
    } catch (error) {
      checkedPhonePeOrder.current = '';
      setPhonePeReturnMessage(error instanceof Error ? error.message : 'Could not verify PhonePe payment.');
    } finally { setIsPhonePeProcessing(false); }
  };

  useEffect(() => {
    if (phonePeOrderId) void verifyPhonePeReturn(phonePeOrderId);
  }, [phonePeOrderId]);

  // Optional automatic confirmation: listen only to the server-updated payment
  // session. A screenshot or typed UTR never marks a payment as paid.
  useEffect(() => {
    if (!db || !pendingPaymentId) return;
    const paymentRef = doc(db, 'online_fee_payments', pendingPaymentId);
    return onSnapshot(paymentRef, snap => {
      if (!snap.exists()) return;
      const data = snap.data();
      if (data.status !== 'verified' || !data.receiptNo) return;
      setReceiptInfo({
        receiptNo: String(data.receiptNo),
        amount: Number(data.amount || amount || 0),
        method: String(data.gateway || '').toLowerCase() === 'razorpay'
          ? 'Razorpay — server verified'
          : String(data.gateway || '').toLowerCase() === 'upi'
            ? 'Direct UPI — bank verified'
            : 'SGPC Gateway — bank verified',
        transactionId: String(data.utrNumber || utrNumber || data.razorpayPaymentId || ''),
        date: new Date(data.verifiedAt || data.updatedAt || Date.now()).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
        isInstantVerified: true,
      });
      setSubmitted(true);
    }, error => console.error('Payment verification listener failed:', error));
  }, [pendingPaymentId, amount, utrNumber]);

  const tillMonthIndex = Math.max(0, FISCAL_MONTHS.indexOf(tillMonth as (typeof FISCAL_MONTHS)[number]));
  const eligibleReceipts = feeReceipts.filter(r => r.status !== 'Cancelled' && r.onlinePaymentStatus !== 'pending_verification' && !(r.source === 'online_upi' && r.onlinePaymentStatus !== 'verified'));
  const selectedPeriodFeeReport = student && feeStructures.length
    ? buildStudentFeeReport({ student, studentReceipts: eligibleReceipts, feeStructures, monthsElapsed: tillMonthIndex + 1 })
    : null;
  const annualFeeReport = student && feeStructures.length
    ? buildStudentFeeReport({ student, studentReceipts: eligibleReceipts, feeStructures, monthsElapsed: 12 })
    : null;
  // Full Fee means the complete fiscal-year balance; Custom Amount uses the selected period.
  const computedFeeReport = paymentMode === 'full' ? annualFeeReport : selectedPeriodFeeReport;
  const computedAmountDue = computedFeeReport?.totalBalance ?? 0;

  // Combine official receipts with online attempts that do not already have a posted receipt.
  // This keeps pending attempts visible while avoiding duplicate entries for verified payments.
  const paymentHistory = React.useMemo(() => {
    const receiptEntries = feeReceipts.map(receipt => {
      const date = receipt.receivedOn || receipt.transactionDate || receipt.receiptDate || receipt.createdAt || '';
      const status = receipt.status === 'Cancelled'
        ? 'Cancelled'
        : receipt.onlinePaymentStatus === 'pending_verification'
          ? 'Pending verification'
          : receipt.onlinePaymentStatus === 'rejected'
            ? 'Rejected'
            : 'Paid';
      return {
        id: `receipt-${receipt.id}`,
        date,
        amount: Number(receipt.amountPaid ?? receipt.amount ?? 0),
        status,
        method: String(receipt.mode || receipt.paymentMode || 'Fee receipt'),
        reference: String(receipt.receiptNo || receipt.receiptNumber || receipt.transactionId || ''),
        period: String(receipt.period || ''),
        isReceipt: true,
      };
    });
    const attemptEntries = onlinePayments
      .filter(payment => !(String(payment.status).toLowerCase() === 'verified' && payment.receiptId))
      .map(payment => ({
        id: `online-${payment.id}`,
        date: String(payment.verifiedAt || (payment as any).updatedAt || payment.paymentDate || payment.createdAt || ''),
        amount: Number(payment.amount || 0),
        status: String(payment.status || 'pending').replace(/_/g, ' ').replace(/^./, value => value.toUpperCase()),
        method: String(payment.gateway || 'Online payment').toUpperCase(),
        reference: String((payment as any).receiptNo || payment.utrNumber || payment.id),
        period: String(payment.period || ''),
        isReceipt: false,
      }));
    return [...receiptEntries, ...attemptEntries].sort((a, b) => {
      const aTime = Date.parse(a.date) || 0;
      const bTime = Date.parse(b.date) || 0;
      return bTime - aTime;
    });
  }, [feeReceipts, onlinePayments]);
  const paymentHistoryMonths = React.useMemo(() => {
    const months = new Map<string, string>();
    paymentHistory.forEach(item => {
      const timestamp = Date.parse(item.date);
      if (!Number.isFinite(timestamp)) return;
      const date = new Date(timestamp);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      const label = date.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
      months.set(key, label);
    });
    return Array.from(months.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [paymentHistory]);
  const filteredPaymentHistory = React.useMemo(() => {
    if (selectedHistoryMonth === 'all') return paymentHistory;
    return paymentHistory.filter(item => {
      const timestamp = Date.parse(item.date);
      if (!Number.isFinite(timestamp)) return false;
      const date = new Date(timestamp);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      return key === selectedHistoryMonth;
    });
  }, [paymentHistory, selectedHistoryMonth]);

  const calculatedFeeHeads = React.useMemo(() => {
    if (!computedFeeReport?.heads?.length) return [];
    const eligibleHeads = computedFeeReport.heads.filter(head => head.balanceAmount > 0 && (paymentMode === 'full' || selectedFeeHeadIds.includes(String(head.headId || head.headName))));
    let remaining = Math.max(0, Number(amount) || 0);
    return eligibleHeads.map(head => {
      const allocated = Math.min(head.balanceAmount, remaining);
      remaining = Math.max(0, remaining - allocated);
      return { headId: head.headId, headName: head.headName, dueAmount: head.balanceAmount, paidAmount: allocated };
    });
  }, [computedFeeReport, amount, paymentMode, selectedFeeHeadIds]);
  const applyComputedAmount = () => {
    if (!computedFeeReport?.hasFeeStructure) return;
    if (paymentMode === 'full') {
      setPeriod(`Full fiscal year (April–March) ${new Date().getFullYear()}`);
      handleAmountChange(String(Math.max(0, Math.round((annualFeeReport?.totalBalance || 0) * 100) / 100)));
    } else {
      setPeriod(`April–${tillMonth} ${new Date().getFullYear()}`);
      const selectedDue = (selectedPeriodFeeReport?.heads || []).filter(head => selectedFeeHeadIds.includes(String(head.headId || head.headName))).reduce((sum, head) => sum + Math.max(0, head.balanceAmount), 0);
      handleAmountChange(String(Math.max(0, Math.round(selectedDue * 100) / 100)));
    }
  };

  useEffect(() => {
    if (paymentMode === 'full' && annualFeeReport?.hasFeeStructure) {
      const annualAmount = String(Math.max(0, Math.round((annualFeeReport.totalBalance || 0) * 100) / 100));
      if (amount !== annualAmount) handleAmountChange(annualAmount);
      setPeriod(`Full fiscal year (April–March) ${new Date().getFullYear()}`);
    } else if (paymentMode === 'custom' && selectedPeriodFeeReport?.hasFeeStructure) {
      setPeriod(`April–${tillMonth} ${new Date().getFullYear()}`);
    }
  }, [paymentMode, annualFeeReport?.totalBalance, annualFeeReport?.hasFeeStructure, selectedPeriodFeeReport?.hasFeeStructure, tillMonth]);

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
    // UPI remarks contain student name, father's name, class and section only.
    // Never expose admission IDs or internal student IDs in payment remarks.
    const note = formatClassRemark(student).slice(0, 80);
    const effectiveVpa = String(upiVpa || receivingAccount?.upiId || '').trim();

    if (effectiveVpa) {
      const link = generateUpiLink(effectiveVpa, instituteName || 'SGPC Institution', safeAmount, note);
      setUpiLink(link);
      setQrUrl(generateQrUrl(link));
      generateQrDataUrl(link, 260).then(setQrUrl).catch(() => {});
    } else {
      setUpiLink('');
      setQrUrl('');
    }

    const effectiveSgpcVpa = String(sgpcConfig?.upiVpa || effectiveVpa || 'babaajapalsingh@psb').trim();
    if (effectiveSgpcVpa) {
      const orderRef = `SGPC-${student.admissionNo ? student.admissionNo.replace(/[^a-zA-Z0-9]/g, '') : 'FEE'}-${safeAmount > 0 ? Math.round(safeAmount) : '0'}-${Date.now().toString(36).toUpperCase()}`;
      setSgpcOrderRef(orderRef);

      const sgpcParams = new URLSearchParams({
        pa: effectiveSgpcVpa,
        pn: sgpcConfig?.payeeName || instituteName || 'Baba Ajapal Singh Khalsa Public School, Nabha',
        cu: 'INR',
        tn: note,
        tr: orderRef,
      });
      if (safeAmount > 0) {
        sgpcParams.set('am', safeAmount.toFixed(2));
      }
      const sgpcLink = `upi://pay?${sgpcParams.toString().replace(/\+/g, '%20')}`;
      setSgpcUpiLink(sgpcLink);
      setSgpcQrUrl(generateQrUrl(sgpcLink, 320));
      generateQrDataUrl(sgpcLink, 320).then(setSgpcQrUrl).catch(() => {});
    } else {
      setSgpcUpiLink('');
      setSgpcQrUrl('');
    }
  }, [amount, period, student, upiVpa, instituteName, sgpcConfig, sgpcConfigured, receivingAccount]);

  // Enforce the eligible balance ceiling for every payment channel, not only custom mode.
  const eligiblePaymentLimit = paymentMode === 'full'
    ? Math.max(0, Number(annualFeeReport?.totalBalance) || 0)
    : Math.max(0, (selectedPeriodFeeReport?.heads || [])
        .filter(head => selectedFeeHeadIds.includes(String(head.headId || head.headName)))
        .reduce((sum, head) => sum + Math.max(0, Number(head.balanceAmount) || 0), 0));

  const handleAmountChange = (val: string) => {
    if (val.trim() === '') {
      setAmount('');
      return;
    }
    const parsed = Number(val);
    if (!Number.isFinite(parsed) || parsed < 0) {
      setAmount('');
      return;
    }
    // Clamp typed/prefilled amounts so the displayed amount and generated QR/UPI payload cannot exceed eligibility.
    const capped = Math.min(parsed, eligiblePaymentLimit);
    setAmount(String(Math.round(capped * 100) / 100));
  };

  // Re-clamp prefilled values and amounts whenever the selected fee heads/period or
  // server-loaded ledger changes. This prevents stale oversized values surviving a UI update.
  useEffect(() => {
    if (!feeDataLoaded || !Number.isFinite(eligiblePaymentLimit)) return;
    const currentAmount = Number(amount);
    if (amount.trim() !== '' && (!Number.isFinite(currentAmount) || currentAmount > eligiblePaymentLimit)) {
      setAmount(eligiblePaymentLimit > 0 ? String(Math.round(eligiblePaymentLimit * 100) / 100) : '');
    }
  }, [feeDataLoaded, eligiblePaymentLimit, amount]);

  const validateSelectedPaymentAmount = (numAmount: number) => {
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      alert('Please enter a valid fee amount.');
      return false;
    }
    if (paymentMode === 'custom' && !selectedFeeHeadIds.length) {
      alert('Select at least one fee head for a custom payment.');
      return false;
    }
    if (numAmount > eligiblePaymentLimit + 0.009) {
      alert(`The payment amount cannot exceed the eligible outstanding balance of ${INR(eligiblePaymentLimit)}.`);
      return false;
    }
    return true;
  };
  // Launch Razorpay Checkout Flow
  const handleRazorpayPayment = async () => {
    const numAmount = parseFloat(amount);
    if (!numAmount || isNaN(numAmount) || numAmount <= 0) {
      alert('Please enter a valid fee amount.');
      return;
    }
    if (!student || !validateSelectedPaymentAmount(numAmount)) return;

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

  const handlePhonePePayment = async () => {
    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount <= 0 || !student || !validateSelectedPaymentAmount(numAmount)) {
      alert('Please enter a valid fee amount.');
      return;
    }
    setIsPhonePeProcessing(true);
    try {
      const response = await fetch('/api/phonepe/order', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentId: student.id, branchId: student.branchId, amount: numAmount, period, payerName, payerPhone }),
      });
      const result = await response.json();
      if (!response.ok || !result.success || !result.redirectUrl) throw new Error(result.error || 'Could not start PhonePe checkout.');
      const checkout = new URL(result.redirectUrl);
      if (checkout.protocol !== 'https:') throw new Error('PhonePe returned an insecure checkout address.');
      window.location.assign(checkout.toString());
    } catch (error) {
      alert(error instanceof Error ? error.message : 'PhonePe checkout could not be started.');
      setIsPhonePeProcessing(false);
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
          // Browser callback is not proof of settlement. Wait for server-side verification.
          setPendingPaymentId(orderData.paymentId);
          setReceiptInfo(null);
          setSubmitted(false);
          setIsCoupiProcessing(false);
          alert('Payment response received. Waiting for trusted gateway/bank confirmation before issuing the official receipt.');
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

  // Reuse the payment session created before opening the SGPC UPI app. This keeps
  // bank-credit matching and the live verification listener attached to the same record.
  const savePendingBankPayment = async (gateway: 'upi' | 'sgpc', cleanUtr: string, numAmount: number) => {
    if (!db || !student) throw new Error('Payment service is unavailable.');
    const now = new Date().toISOString();
    const paymentData = {
      studentId: student.id,
      studentName: student.name,
      admissionNo: student.admissionNo,
      branchId: student.branchId,
      amount: numAmount,
      feeHeads: calculatedFeeHeads,
      utrNumber: cleanUtr,
      payerName: payerName.trim() || student.fatherName || 'Parent / Guardian',
      payerPhone: payerPhone.trim(),
      paymentDate: now.slice(0, 10),
      status: 'pending',
      gateway,
      updatedAt: now,
      period: period || 'Current Cycle',
      narration: gateway === 'sgpc'
        ? `SGPC Official Gateway payment details submitted for ${student.name} (${student.admissionNo}); awaiting trusted bank confirmation.`
        : `Direct UPI payment details submitted for ${student.name} (${student.admissionNo}); awaiting trusted bank confirmation.`,
    };

    if (pendingPaymentId) {
      const existingRef = doc(db, 'online_fee_payments', pendingPaymentId);
      const existingSnap = await getDoc(existingRef);
      if (existingSnap.exists()) {
        const existing = existingSnap.data();
        if (existing.status === 'verified' && existing.receiptNo && existing.receiptId) {
          setReceiptInfo({
            receiptNo: String(existing.receiptNo),
            amount: Number(existing.amount || numAmount),
            method: gateway === 'sgpc' ? 'SGPC Gateway — bank verified' : 'Direct UPI — bank verified',
            transactionId: String(existing.utrNumber || cleanUtr),
            date: new Date(existing.verifiedAt || existing.updatedAt || now).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
            isInstantVerified: true,
          });
          setSubmitted(true);
          return pendingPaymentId;
        }
        const samePayment = existing.studentId === student.id &&
          Math.round(Number(existing.amount || 0) * 100) === Math.round(numAmount * 100) &&
          existing.status === 'pending';
        if (samePayment) {
          await updateDoc(existingRef, paymentData);
          return pendingPaymentId;
        }
        if (existing.status === 'pending') {
          await updateDoc(existingRef, { status: 'superseded', updatedAt: now, supersededReason: 'A new payment session was created for a different amount or student.' });
        }
      }
    }

    const paymentRef = await addDoc(collection(db, 'online_fee_payments'), { ...paymentData, createdAt: now });
    setPendingPaymentId(paymentRef.id);
    setReceiptInfo(null);
    setSubmitted(false);
    return paymentRef.id;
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
    if (!validateSelectedPaymentAmount(numAmount)) return;
    setIsSubmitting(true);
    try {
      const paymentId = await savePendingBankPayment('upi', cleanUtr, numAmount);
      try {
        await fetch('/api/coupi/bank-webhook', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'match_utr', utrNumber: cleanUtr, amount: numAmount, studentId: student.id, branchId: student.branchId, paymentId }),
        });
      } catch (_) {
        // Keep the session pending; a trusted bank notification can still verify it later.
      }
      alert('Payment details recorded. Your official receipt will appear automatically after the bank credit is verified. A typed UTR or screenshot alone is not confirmation.');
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
    if (!validateSelectedPaymentAmount(numAmount)) return;
    setIsSubmitting(true);
    try {
      const paymentId = await savePendingBankPayment('sgpc', cleanUtr, numAmount);
      try {
        await fetch('/api/coupi/bank-webhook', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'match_utr', utrNumber: cleanUtr, amount: numAmount, studentId: student.id, branchId: student.branchId, paymentId }),
        });
      } catch (_) {
        // Keep the session pending; a trusted bank notification can still verify it later.
      }
      alert('Payment details recorded. Your official receipt will appear automatically after the bank credit is verified. A typed UTR or screenshot alone is not confirmation.');
    } catch (err: any) {
      console.error('SGPC Gateway payment submission failed:', err);
      alert('Submission failed. Please check your internet connection and try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenSgpcUpi = async () => {
    if (!db || !student || !sgpcUpiLink) {
      alert('The payment link is not ready. Please refresh and try again.');
      return;
    }
    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      alert('Please enter a valid payment amount before paying.');
      return;
    }
    if (!validateSelectedPaymentAmount(numAmount)) return;
    try {
      // Create a pending session before leaving for the UPI app so trusted
      // bank notifications can match this exact student, amount and fee-head split.
      const sessionResponse = await fetch('/api/auth/student-access', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({
          action: 'create-payment-session',
          studentId: student.id,
          amount: numAmount,
          gateway: 'sgpc',
          feeHeads: calculatedFeeHeads,
          payerName,
          payerPhone,
          period,
        }),
      });
      const sessionData = await sessionResponse.json().catch(() => ({}));
      if (!sessionResponse.ok || !sessionData.success || !sessionData.paymentId) {
        throw new Error(sessionData.error || 'Secure payment tracking could not be initialized.');
      }
      setPendingPaymentId(String(sessionData.paymentId));
      setReceiptInfo(null);
      setSubmitted(false);
      // Open the UPI app only after the pending session exists.
      window.location.href = sgpcUpiLink;
    } catch (err) {
      console.error('Could not create pending UPI payment session:', err);
      alert(err instanceof Error ? err.message : 'Could not start secure payment tracking. Please try again.');
    }
  };

  // When the payer returns from an external UPI app, re-check the server-owned
  // session. A direct UPI URI cannot reliably report failure/success to a browser;
  // absent bank confirmation is shown as pending, never falsely as success/failure.
  useEffect(() => {
    const refreshStatus = () => {
      if (document.visibilityState === 'visible' && pendingPaymentId) {
        // Firestore onSnapshot remains the source of truth; this event only
        // prompts the page to remain ready for the latest server-side status.
      }
    };
    window.addEventListener('focus', refreshStatus);
    document.addEventListener('visibilitychange', refreshStatus);
    return () => {
      window.removeEventListener('focus', refreshStatus);
      document.removeEventListener('visibilitychange', refreshStatus);
    };
  }, [pendingPaymentId]);

  const handlePrintConfirmation = () => {
    window.print();
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <div className="text-center space-y-4">
          <Loader2 className="h-10 w-10 text-orange-500 animate-spin mx-auto" />
          <p className="text-slate-600 font-medium text-sm">Securely connecting to institutional payment gateway...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-3xl p-8 text-center space-y-5 shadow-2xl">
          <div className="h-16 w-16 rounded-full bg-red-500/10 border border-red-500/20 flex items-center justify-center mx-auto">
            <AlertTriangle className="h-8 w-8 text-red-400" />
          </div>
          <h1 className="text-2xl font-black text-slate-900">Payment Portal Notice</h1>
          <p className="text-slate-600 text-sm leading-relaxed">{error}</p>        </div>      </div>
    );
  }

  // Receipt / Success state
  if (submitted && receiptInfo && receiptInfo.isInstantVerified) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-[#00171f] text-slate-900 dark:text-slate-100 flex items-center justify-center p-4">
        <div className="max-w-lg w-full bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-white/10 rounded-[2.5rem] p-8 space-y-6 shadow-2xl text-center">
          <div className="h-20 w-20 rounded-full bg-emerald-500/10 border-2 border-emerald-200 flex items-center justify-center mx-auto animate-in zoom-in-50 duration-300">
            <CheckCircle2 className="h-10 w-10 text-emerald-700" />
          </div>

          <div>
            <Badge className={receiptInfo.isInstantVerified ? "bg-emerald-50 text-emerald-700 border-emerald-200 text-xs font-black uppercase" : "bg-amber-500/20 text-amber-400 border-amber-500/30 text-xs font-black uppercase"}>
              {receiptInfo.isInstantVerified ? '⚡ Instant Auto-Verified' : '⏳ Pending Office Verification'}
            </Badge>
            <h1 className="text-3xl font-black text-slate-950 dark:text-white mt-3">              {receiptInfo.isInstantVerified ? 'Payment Successful!' : 'Payment Logged!'}
            </h1>
            <p className="text-slate-600 dark:text-slate-300 font-bold text-xs mt-1.5">
              {receiptInfo.isInstantVerified 
                ? 'Your fee payment has been officially realized and posted to the student ledger.' 
                : 'Your payment details have been submitted to the accounts division.'}
            </p>
          </div>

          <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-2xl p-5 text-left space-y-3 font-mono text-xs">
            <div className="flex justify-between items-center pb-2 border-b border-slate-200">
              <span className="text-slate-600 dark:text-slate-400 font-sans font-bold">Official Receipt No:</span>
              <span className="text-orange-700 font-black text-sm">{receiptInfo.receiptNo}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-slate-600 dark:text-slate-400 font-sans font-bold">Student:</span>
              <span className="text-slate-950 dark:text-white font-black">{student?.name}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-slate-600 dark:text-slate-400 font-sans font-bold">Admission ID:</span>
              <span className="text-slate-950 dark:text-white font-bold">{student?.admissionNo}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-slate-600 dark:text-slate-400 font-sans font-bold">Amount Realized:</span>
              <span className="text-emerald-700 font-black text-base">{INR(receiptInfo.amount)}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-slate-600 dark:text-slate-400 font-sans font-bold">Gateway / Mode:</span>
              <span className="text-slate-700">{receiptInfo.method}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-slate-600 dark:text-slate-400 font-sans font-bold">Transaction Ref:</span>
              <span className="text-slate-600 text-[11px] truncate max-w-[200px]">{receiptInfo.transactionId}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-slate-600 dark:text-slate-400 font-sans font-bold">Date:</span>
              <span className="text-slate-600">{receiptInfo.date}</span>
            </div>
          </div>

          <div className="flex gap-3">
            <Button
              onClick={handlePrintConfirmation}
              className="flex-1 h-12 rounded-2xl bg-orange-600 hover:bg-orange-500 text-slate-900 font-black uppercase text-xs tracking-wider gap-2 shadow-lg shadow-orange-600/20"
            >
              <Printer className="h-4 w-4" /> Print / Save Slip
            </Button>
            <Button
              variant="outline"
              onClick={() => { setSubmitted(false); setReceiptInfo(null); }}
              className="h-12 rounded-2xl border-slate-200 bg-white/50 hover:bg-slate-100 text-slate-900 font-bold text-xs"
            >
              Back
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#00171f] text-slate-900 dark:text-slate-100 selection:bg-orange-500 selection:text-slate-950">
      {/* Top Navigation */}
      <header className="sticky top-0 z-50 bg-white/95 dark:bg-[#00141c]/95 backdrop-blur-xl border-b border-slate-200 dark:border-white/10 shadow-sm">
        <div className="max-w-3xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-orange-500 flex items-center justify-center shadow-md shadow-orange-500/20">
              <IndianRupee className="h-5 w-5 text-slate-950 dark:text-white" />
            </div>
            <div>
              <p className="text-[10px] font-black uppercase tracking-[0.2em] text-orange-700 leading-tight">{instituteName}</p>
              <p className="text-sm font-black text-slate-950 dark:text-white">Online Fee Collection Gateway</p>
            </div>
          </div>
          <Badge className="bg-emerald-500/10 text-emerald-700 border border-emerald-500/20 text-[10px] font-black uppercase px-2.5 py-1">
            🔒 256-Bit Encrypted
          </Badge>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-8 space-y-6">
        {pendingPaymentId && !submitted && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950 flex items-start gap-3" role="status" aria-live="polite">
            <RefreshCw className="h-5 w-5 mt-0.5 shrink-0 animate-pulse" />
            <div className="min-w-0 flex-1">
              <p className="font-black text-sm">Payment confirmation pending</p>
              <p className="mt-1 text-xs leading-relaxed">This payment session is being monitored. The official fee receipt and printable slip will appear automatically only after the bank/gateway confirms the credit. Do not pay again while this payment is pending.</p>
              <p className="mt-2 text-[10px] font-mono break-all text-amber-800">Reference: {pendingPaymentId}</p>
            </div>
          </div>
        )}
        {/* Student Profile Card */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-white/10 rounded-3xl p-6 shadow-xl relative overflow-hidden text-slate-900 dark:text-slate-100">
          <div className="absolute top-0 right-0 w-48 h-48 bg-orange-500/5 rounded-full blur-3xl pointer-events-none" />
          <div className="flex items-start gap-4">
            <div className="h-14 w-14 rounded-2xl bg-orange-500/10 border border-orange-500/20 flex items-center justify-center shrink-0">
              <User className="h-7 w-7 text-orange-700" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-black text-slate-950 dark:text-white truncate">{student?.name}</h2>
                <Badge variant="outline" className="text-[10px] font-black border-slate-300 text-orange-700 bg-orange-500/5">
                  {student?.studentType || 'Student'}
                </Badge>
              </div>
              <p className="text-slate-600 dark:text-slate-300 font-bold text-xs mt-0.5">S/O {student?.fatherName || 'Parent / Guardian'}</p>
              <div className="flex flex-wrap gap-2 mt-3">
                <Badge variant="outline" className="text-[10px] font-mono border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800 font-bold">
                  <BookOpen className="h-3 w-3 mr-1 text-slate-500" /> Adm No: {student?.admissionNo}
                </Badge>
                <Badge variant="outline" className="text-[10px] border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800 font-bold">
                  <Calendar className="h-3 w-3 mr-1 text-slate-500" /> Cycle: {period}
                </Badge>
                <Badge variant="outline" className="text-[10px] border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800 font-bold">
                  <BookOpen className="h-3 w-3 mr-1 text-slate-500" /> Class: {student?.className || (student as any)?.currentClass || (student as any)?.class || 'N/A'}{student?.section ? '-' + student.section : ''}
                </Badge>
              </div>
            </div>
          </div>
        </div>



        {/* Amount & Payer Details Box */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-white/10 rounded-2xl p-3 sm:p-4 space-y-3 shadow-md text-slate-900 dark:text-slate-100">
          <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-white/10">
            <div>
              <Label className="text-[10px] font-black uppercase tracking-widest text-slate-600 dark:text-slate-400">Step 1: Choose Fee Payment Type</Label>
              <p className="text-xs text-slate-500">Custom amount entry and fee-head selection appear only for Custom Amount.</p>
            </div>
            {amount && !isNaN(parseFloat(amount)) && <span className="text-xl font-black text-emerald-700">{INR(parseFloat(amount))}</span>}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button type="button" onClick={() => { setPaymentMode('full'); setSelectedFeeHeadIds([]); if (annualFeeReport?.hasFeeStructure) { handleAmountChange(String(Math.max(0, Math.round((annualFeeReport.totalBalance || 0) * 100) / 100))); setPeriod(`Full fiscal year (April–March) ${new Date().getFullYear()}`); } }} className={`rounded-xl border p-3 text-left transition-colors ${paymentMode === 'full' ? 'border-emerald-500 bg-emerald-50 ring-1 ring-emerald-200' : 'border-slate-200 dark:border-white/10 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700'}`}>
              <span className="block text-sm font-black text-slate-950 dark:text-white">Full-Year Fee</span><span className="block text-xs text-slate-600 dark:text-slate-400 mt-1 font-bold">Pay all outstanding annual dues: {INR(annualFeeReport?.totalBalance ?? 0)}</span>
            </button>
            <button type="button" onClick={() => { const ids = (selectedPeriodFeeReport?.heads || []).filter(h => h.balanceAmount > 0).map(h => String(h.headId || h.headName)); const nextIds = selectedFeeHeadIds.length ? selectedFeeHeadIds.filter(id => ids.includes(id)) : ids; const usableIds = nextIds.length ? nextIds : ids; setPaymentMode('custom'); setSelectedFeeHeadIds(usableIds); const due = (selectedPeriodFeeReport?.heads || []).filter(h => usableIds.includes(String(h.headId || h.headName))).reduce((sum, h) => sum + Math.max(0, h.balanceAmount), 0); handleAmountChange(String(Math.round(due * 100) / 100)); setPeriod(`April–${tillMonth} ${new Date().getFullYear()}`); }} className={`rounded-xl border p-3 text-left transition-colors ${paymentMode === 'custom' ? 'border-amber-500 bg-amber-50 ring-1 ring-amber-200' : 'border-slate-200 dark:border-white/10 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700'}`}>
              <span className="block text-sm font-black text-slate-950 dark:text-white">Custom Amount</span><span className="block text-xs text-slate-600 dark:text-slate-400 mt-1 font-bold">Select fee heads and pay a partial amount</span>
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-slate-800/60 p-3 space-y-2">
            <div className="space-y-1">
              <Label className="text-[10px] font-black uppercase tracking-widest text-slate-600">Pay fees up to month</Label>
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
                    if (paymentMode === 'custom') {
                      setPeriod(`April–${nextMonth} ${new Date().getFullYear()}`);
                      const selectedDue = report.heads.filter(h => selectedFeeHeadIds.includes(String(h.headId || h.headName))).reduce((sum, h) => sum + Math.max(0, h.balanceAmount), 0);
                      handleAmountChange(String(Math.max(0, Math.round(selectedDue * 100) / 100)));
                    } else {
                      setPeriod(`Full fiscal year (April–March) ${new Date().getFullYear()}`);
                      handleAmountChange(String(Math.max(0, Math.round((annualFeeReport?.totalBalance || 0) * 100) / 100)));
                    }
                  }
                }}
                className="h-11 flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-bold text-slate-900 dark:text-white"
              >
                {FISCAL_MONTHS.map(month => <option key={month} value={month}>{month}</option>)}
              </select>
              <Button type="button" onClick={applyComputedAmount} disabled={!computedFeeReport?.hasFeeStructure} className="h-11 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-slate-900 font-bold">
                Calculate total
              </Button>
            </div>
            {computedFeeReport?.hasFeeStructure ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 p-3">
                  <p className="text-[10px] uppercase tracking-wider text-slate-600">Outstanding through {tillMonth}</p>
                  <p className="mt-1 text-xl font-black text-emerald-700">{INR(computedAmountDue)}</p>
                </div>
                <div className="rounded-xl bg-white p-3">
                  <p className="text-[10px] uppercase tracking-wider text-slate-600">Payment option</p>
                  <p className="mt-1 text-sm font-bold text-slate-950 dark:text-white">Pay full amount or enter less below</p>
                </div>
              </div>
            ) : (
              <p className="text-xs text-amber-300">{feeDataMessage || (feeDataLoaded ? 'No matching fee structure found. Contact the school office to confirm dues.' : 'Loading student fee structure and receipt history…')}</p>
            )}
            {computedFeeReport?.hasFeeStructure && (
              <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-[10px] font-black uppercase tracking-wider text-slate-700">Fee Head Breakdown</h4>
                  <span className="text-[10px] text-slate-500">Through {tillMonth}</span>
                </div>
                <div className="divide-y divide-slate-100">
                  {computedFeeReport.heads.filter(head => head.dueAmount > 0 || head.paidAmount > 0).map(head => {
                    const id = String(head.headId || head.headName);
                    const selectable = head.balanceAmount > 0;
                    const selected = selectedFeeHeadIds.includes(id);
                    return (
                      <div key={id} className="flex items-center justify-between gap-3 py-2 text-xs">
                        <label className={`flex min-w-0 flex-1 items-center gap-2 ${paymentMode === 'custom' && selectable ? 'cursor-pointer' : ''}`}>
                          {paymentMode === 'custom' && selectable && <input type="checkbox" checked={selected} onChange={e => {
                            const nextIds = e.target.checked ? Array.from(new Set([...selectedFeeHeadIds, id])) : selectedFeeHeadIds.filter(x => x !== id);
                            setSelectedFeeHeadIds(nextIds);
                            const selectedTotal = computedFeeReport.heads.filter(h => nextIds.includes(String(h.headId || h.headName))).reduce((sum, h) => sum + Math.max(0, h.balanceAmount), 0);
                            handleAmountChange(String(Math.round(selectedTotal * 100) / 100));
                          }} className="h-4 w-4 shrink-0 accent-amber-600" />}
                          <span className={`min-w-0 truncate ${paymentMode === 'custom' && selectable ? 'text-slate-950 dark:text-white font-black' : 'text-slate-700 dark:text-slate-300 font-bold'}`}>{head.headName}</span>
                        </label>
                        <div className="shrink-0 text-right">
                          <span className="font-black text-slate-950 dark:text-white">{INR(head.dueAmount)}</span>
                          {head.paidAmount > 0 && <span className="ml-2 text-[10px] text-emerald-700">Paid {INR(head.paidAmount)}</span>}
                          {paymentMode === 'custom' && selectable && <p className="text-[10px] text-slate-500">Balance {INR(head.balanceAmount)}</p>}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="flex items-center justify-between border-t border-slate-200 pt-2 text-xs font-black">
                  <span className="text-slate-700">Total fee due</span>
                  <span className="text-slate-950 dark:text-white font-black">{INR(computedFeeReport.totalDue)}</span>
                </div>
                {student?.discountName && Number(student.discountValue) > 0 && (
                  <div className="flex items-center justify-between gap-3 rounded-lg bg-emerald-50 px-2.5 py-2 text-xs">
                    <span className="text-emerald-800">Discount — {student.discountName} ({student.discountType === 'Percentage' ? student.discountValue + '%' : INR(Number(student.discountValue))})</span>
                    <span className="font-bold text-emerald-800">Applied</span>
                  </div>
                )}
                {!student?.discountName && computedFeeReport.discountLabel && (
                  <div className="flex items-center justify-between gap-3 rounded-lg bg-emerald-50 px-2.5 py-2 text-xs">
                    <span className="text-emerald-800">Discount — {computedFeeReport.discountLabel}</span>
                    <span className="font-bold text-emerald-800">Assigned</span>
                  </div>
                )}
                <p className="text-[10px] text-slate-500">Only configured fee heads and recorded discount details are shown. Any fine appears only when a fine amount is available in the fee calculation.</p>
              </div>
            )}
            <p className="text-[11px] text-slate-600">A lower amount is recorded as a partial payment for the selected period; the unpaid balance remains outstanding until verified and reconciled.</p>
          </div>

          {paymentMode === 'custom' && <div className="grid grid-cols-1 md:grid-cols-1 gap-4">
            <div className="space-y-1.5 md:col-span-1">
              <Label className="text-[10px] font-black uppercase tracking-widest text-slate-600">Custom Amount (₹) *</Label>
              <div className="relative"><IndianRupee className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-orange-700"/><Input type="number" min="1" max={eligiblePaymentLimit} step="0.01" placeholder="Enter custom partial amount" value={amount} onChange={e => handleAmountChange(e.target.value)} onBlur={() => { const currentAmount = Number(amount); if (amount.trim() !== '' && Number.isFinite(currentAmount) && currentAmount > eligiblePaymentLimit) setAmount(String(Math.round(eligiblePaymentLimit * 100) / 100)); }} aria-describedby="eligible-payment-limit-help" className="pl-10 h-12 text-lg font-black bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-2xl focus:border-orange-500"/></div>
              <p className="text-xs text-slate-600">Selected outstanding balance: {INR(computedFeeReport?.heads.filter(h => selectedFeeHeadIds.includes(String(h.headId || h.headName))).reduce((sum, h) => sum + h.balanceAmount, 0) || computedAmountDue)}. You may pay any smaller amount.</p>
            </div>
          </div>}
          {paymentMode === 'full' && <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 flex items-center justify-between gap-3"><div><p className="text-sm font-black text-emerald-900">Full outstanding fee</p><p className="text-xs text-emerald-800">Calculated from the current fee ledger.</p></div><span className="text-lg font-black text-emerald-800">{INR(computedAmountDue)}</span></div>}
        </div>

        {/* Payment Methods Selection */}
        <div className="space-y-3">
          <Label className="text-[10px] font-black uppercase tracking-widest text-slate-600 pl-1">Step 2: Choose Payment Method</Label>
          
          <Tabs value={activePaymentTab} onValueChange={setActivePaymentTab} className="w-full">
            <TabsList className={`grid ${sgpcConfigured ? (phonePeEnabled ? 'grid-cols-4' : 'grid-cols-3') : (phonePeEnabled ? 'grid-cols-3' : 'grid-cols-2')} h-auto min-h-14 bg-white border border-slate-200 p-1.5 rounded-2xl gap-1`}>
              {sgpcConfigured && sgpcConfig && (
                <TabsTrigger 
                  value="sgpc" 
                  className="rounded-xl font-black text-xs uppercase tracking-wider gap-2 data-[state=active]:bg-amber-600 data-[state=active]:text-slate-900 text-slate-600 transition-all truncate"
                >
                  <Shield className="h-4 w-4 text-amber-400 shrink-0" />
                  <span className="truncate">SGPC Gateway</span>
                </TabsTrigger>
              )}
              <TabsTrigger value="directbank" className="rounded-xl font-black text-xs uppercase tracking-wider gap-2 data-[state=active]:bg-emerald-600 data-[state=active]:text-white text-slate-600 transition-all truncate"><Landmark className="h-4 w-4 shrink-0" /><span className="truncate">Direct Bank</span></TabsTrigger>
              <TabsTrigger 
                value="razorpay" 
                className="rounded-xl font-black text-xs uppercase tracking-wider gap-2 data-[state=active]:bg-orange-500 data-[state=active]:text-slate-900 text-slate-600 transition-all truncate"
              >
                <CreditCard className="h-4 w-4 shrink-0" />
                <span className="truncate">Cards &amp; NetBanking</span>
              </TabsTrigger>
              {phonePeEnabled && <TabsTrigger value="phonepe" className="rounded-xl font-black text-xs uppercase tracking-wider gap-2 data-[state=active]:bg-violet-700 data-[state=active]:text-white text-slate-600 transition-all truncate"><CreditCard className="h-4 w-4 shrink-0" /><span className="truncate">PhonePe</span></TabsTrigger>}
            </TabsList>

            {/* TAB: SGPC INSTITUTIONAL GATEWAY */}
            {sgpcConfigured && sgpcConfig && (
              <TabsContent value="sgpc" className="pt-2 focus-visible:ring-0 space-y-4">
                <div className="bg-white border border-amber-500/30 rounded-3xl p-6 space-y-6 shadow-xl relative overflow-hidden">
                  <div className="absolute top-0 right-0 w-32 h-32 bg-amber-500/10 rounded-full blur-2xl pointer-events-none" />
                  
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-base font-black text-slate-950 dark:text-white">Official SGPC Branch Payment Gateway</h3>
                        <Badge className="bg-amber-500/20 text-amber-700 border border-amber-500/30 text-[9px] font-black uppercase">
                          🏛️ {sgpcConfig.merchantId || 'SGPC_INST'}
                        </Badge>
                        <Badge className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-[9px] font-black uppercase">
                          Direct Bank Settlement
                        </Badge>
                      </div>
                      <p className="text-slate-600 text-xs mt-1">
                        Official branch fee collection gateway with verified trust bank account and direct institutional credit into {sgpcConfig.payeeName}.
                      </p>
                    </div>

                  </div>

                  {/* Unified compact payment box: QR and trust bank details share one container */}
                  <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-2 sm:p-3 shadow-md">
                    <div className="grid grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:grid-cols-12 gap-2 sm:gap-3 items-start bg-white border border-amber-500/20 rounded-2xl p-2 sm:p-3 shadow-sm">
                    
                    {/* Left Column: Dynamic UPI QR Code */}
                    <div className="lg:col-span-5 bg-transparent border-0 rounded-xl p-0 sm:p-1 flex flex-col items-center shadow-none min-w-0">
                      <div className="w-full flex items-center justify-between pb-3 mb-3 border-b border-slate-200">
                        <span className="text-[10px] font-black uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                          <QrCode className="h-3.5 w-3.5 text-amber-600" /> Dynamic Fee QR Code
                        </span>
                        {amount && !isNaN(parseFloat(amount)) && parseFloat(amount) > 0 ? (
                          <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px] font-black tracking-wide flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                            {INR(parseFloat(amount))}
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-[10px] text-amber-600 border-amber-300">
                            Enter Amount Above
                          </Badge>
                        )}
                      </div>

                      {/* Scannable QR Code Image */}
                      <div className="bg-white p-1.5 sm:p-2 rounded-xl border border-amber-500/30 shadow-sm flex flex-col items-center shrink-0">
                        {sgpcQrUrl ? (
                          <img 
                            src={sgpcQrUrl} 
                            alt={`SGPC Payment QR for ${student?.name || 'Student'} - ${amount ? INR(parseFloat(amount)) : ''}`} 
                            className="w-48 h-48 sm:w-56 sm:h-56 lg:w-64 lg:h-64 object-contain rounded-lg" 
                          />
                        ) : (
                          <div className="w-48 h-48 sm:w-56 sm:h-56 lg:w-64 lg:h-64 flex flex-col items-center justify-center bg-slate-100 rounded-xl gap-2 text-center p-2 sm:p-4">
                            <QrCode className="h-16 w-16 text-slate-400 animate-pulse" />
                            <span className="text-xs font-bold text-slate-500">Generating Dynamic QR...</span>
                          </div>
                        )}
                      </div>

                      <p className="text-[11px] font-black tracking-wider text-slate-700 mt-3 uppercase text-center">
                        Scan With Any UPI App
                      </p>
                      <p className="text-[10px] text-slate-500 text-center mt-0.5">
                        Google Pay • PhonePe • Paytm • BHIM • Cred • Banking Apps
                      </p>

                      {/* Intent & Quick Actions */}
                      <div className="w-full mt-4 space-y-2">
                        {sgpcUpiLink && (
                          <button
                            type="button"
                            onClick={handleOpenSgpcUpi}
                            className="inline-flex w-full items-center justify-center gap-2 h-10 rounded-lg bg-amber-600 hover:bg-amber-500 text-slate-900 font-black text-xs uppercase tracking-wider transition-all shadow-md shadow-amber-600/20 active:scale-98"
                          >
                            <ExternalLink className="h-4 w-4" /> Pay with UPI — Auto-Check Status
                          </button>
                        )}

                        <div className="grid grid-cols-2 gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={!sgpcUpiLink}
                            onClick={() => {
                              if (sgpcUpiLink) {
                                navigator.clipboard.writeText(sgpcUpiLink);
                                setCopiedKey('sgpc_upi_link');
                                setTimeout(() => setCopiedKey(null), 2000);
                              }
                            }}
                            className="h-9 text-[11px] font-bold rounded-xl border-slate-200 text-slate-700 gap-1.5"
                          >
                            {copiedKey === 'sgpc_upi_link' ? (
                              <><Check className="h-3.5 w-3.5 text-emerald-600" /> Copied</>
                            ) : (
                              <><Copy className="h-3.5 w-3.5" /> Copy UPI Link</>
                            )}
                          </Button>

                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={!sgpcQrUrl}
                            onClick={async () => {
                              if (!sgpcQrUrl || !student) return;
                              try {
                                // Always regenerate the saved QR directly from the current
                                // UPI payment URI so its encoded tn (remarks) cannot be stale
                                // or lost by re-encoding an image URL.
                                const paymentUri = String(sgpcUpiLink || upiLink || '').trim();
                                if (!paymentUri.startsWith('upi://pay?')) {
                                  throw new Error('The UPI payment payload is not ready yet.');
                                }
                                const paymentParams = new URLSearchParams(paymentUri.slice(paymentUri.indexOf('?') + 1));
                                const remarks = formatClassRemark(student).slice(0, 80);
                                paymentParams.set('tn', remarks);
                                const encodedPaymentUri = 'upi://pay?' + paymentParams.toString();
                                const qrDataUrl = await generateQrDataUrl(encodedPaymentUri, 520);
                                const a = document.createElement('a');
                                a.href = qrDataUrl;
                                a.download = `SGPC-Fee-QR-${String(student.name || 'Student').replace(/[^a-z0-9-_]/gi, '-')}-${amount || 'Fee'}.png`;
                                document.body.appendChild(a);
                                a.click();
                                document.body.removeChild(a);
                              } catch (error) {
                                console.error('Could not save QR image:', error);
                                alert('Could not save the QR image. Please try again.');
                              }
                            }}
                            className="h-9 text-[11px] font-bold rounded-xl border-slate-200 text-slate-700 gap-1.5"
                          >                            <Download className="h-3.5 w-3.5" /> Save QR Image
                          </Button>
                        </div>                      </div>

                      <div className="w-full mt-3 pt-3 border-t border-slate-200 flex items-center justify-center gap-1.5 text-[10px] text-slate-500 font-medium">
                        <Shield className="h-3.5 w-3.5 text-emerald-600" />
                        <span>Direct Bank Credit • Zero Surcharge</span>
                      </div>
                    </div>
                    {/* Screenshot upload sits in the previously empty space beside the QR. */}
                    <div className="lg:col-span-7 min-w-0 rounded-xl border border-dashed border-amber-300 bg-amber-50/40 p-4 sm:p-5 space-y-3">
                      <div className="flex items-center gap-2"><CheckCircle2 className="h-5 w-5 text-amber-700"/><h4 className="text-sm font-black text-slate-900">Upload Payment Confirmation</h4></div>
                      <p className="text-xs text-slate-600">After paying, upload the UPI/bank success screenshot. The transaction reference may be read automatically; the screenshot alone is not payment confirmation.</p>
                      <Label className="text-[10px] font-black uppercase tracking-widest text-slate-700">Payment screenshot (PNG, JPG, WEBP · max 8 MB · Recent &lt;15 mins)</Label>
                      <Input type="file" accept="image/png,image/jpeg,image/webp" className="h-auto min-h-11 text-xs bg-white border-slate-200 text-slate-900 rounded-lg file:mr-2 file:rounded file:border-0 file:bg-slate-100 file:px-2 file:py-2 file:text-xs" onChange={async e => {
                        const file=e.target.files?.[0]||null; setPaymentScreenshot(file); setScreenshotPreview(file?URL.createObjectURL(file):''); if(!file)return;
                        if(file.size>8*1024*1024){alert('Please upload an image smaller than 8 MB.');setPaymentScreenshot(null);setScreenshotPreview('');e.target.value='';return;}
                        
                        // Strict check: screenshot must not be older than 15 minutes
                        if (file.lastModified && Date.now() - file.lastModified > 15 * 60 * 1000) {
                          alert('Screenshot is older than 15 minutes. Please complete payment now and upload a fresh screenshot taken within the last 15 minutes, or enter your UTR manually.');
                          setPaymentScreenshot(null);
                          setScreenshotPreview('');
                          e.target.value = '';
                          return;
                        }

                        setIsReadingScreenshot(true);
                        try {
                          const fd = new FormData();
                          fd.append('image', file);
                          const res = await fetch('/api/payments/ocr-utr', { method: 'POST', body: fd });
                          const data = await res.json();
                          if (res.ok && data.utr) {
                            setUtrNumber(String(data.utr).toUpperCase());
                          } else {
                            // Friendly fallback to manual entry without loud blocking popups
                            console.warn('[Screenshot OCR]', data.error);
                          }
                        } catch {
                          console.warn('Screenshot reading service unavailable; fallback to manual entry.');
                        } finally {
                          setIsReadingScreenshot(false);
                        }
                      }}/>
                      {isReadingScreenshot&&<p className="text-xs text-amber-800 animate-pulse">Reading transaction reference…</p>}
                      {screenshotPreview&&<div className="rounded-lg border border-slate-200 bg-white p-2"><p className="text-xs font-semibold text-slate-700 truncate">{paymentScreenshot?.name}</p><img src={screenshotPreview} alt="Payment screenshot preview" className="mt-2 max-h-48 max-w-full rounded-lg object-contain"/></div>}
                      <div className="rounded-lg bg-white border border-amber-200 p-3">
                        <p className="text-xs text-slate-700">
                          {utrNumber ? <>Transaction reference detected: <strong className="font-mono">{utrNumber}</strong></> : 'Upload screenshot or type your UTR manually below.'}
                        </p>
                        <p className="mt-1 text-[10px] text-slate-500">Official receipt issues automatically upon verified bank settlement.</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
                  {pendingPaymentId && !submitted && (
                    <div className="mb-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
                      <strong>Payment status: checking automatically.</strong>
                      <p className="mt-1">Return here after paying. The official receipt will appear when the bank confirms the credit. If you cancelled or payment failed, no receipt will be issued; without an authoritative gateway/bank failure callback, the status may remain pending until reconciliation checks complete.</p>
                    </div>
                  )}
              </TabsContent>
            )}

            <TabsContent value="directbank" className="pt-2 focus-visible:ring-0 space-y-3">
              <div className="bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-500/30 rounded-2xl p-3 sm:p-4 space-y-3 shadow-sm text-slate-900 dark:text-slate-100">
                <div className="flex items-center gap-2 border-b border-slate-200 pb-2"><Landmark className="h-4 w-4 text-emerald-700" /><h3 className="text-xs font-black uppercase tracking-wider text-slate-950 dark:text-white">Trust Bank Details</h3></div>
                {/* Trust Bank Account Details Card */}
                      <div className="bg-transparent border-0 rounded-xl p-1 sm:p-3 space-y-2">
                        <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                          <div className="flex items-center gap-2">
                            <Landmark className="h-4 w-4 text-amber-600" />
                            <span className="text-xs font-black text-slate-900 uppercase tracking-wider">
                              Trust Bank Account Details
                            </span>
                          </div>
                          <Badge className="bg-amber-500/10 text-amber-800 border-amber-300 text-[9px] uppercase font-bold">
                            Direct Settlement
                          </Badge>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                          {/* Beneficiary Name */}
                          <div className="sm:col-span-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl p-2.5 space-y-0.5">
                            <span className="text-[9px] font-black uppercase tracking-wider text-slate-500">
                              Beneficiary / Trust Account Name
                            </span>
                            <div className="flex items-center justify-between gap-2">
                              <p className="font-black text-slate-950 dark:text-white text-xs sm:text-sm">
                                {sgpcConfig?.payeeName || 'SGPC Central Office'}
                              </p>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => {
                                  if (sgpcConfig?.payeeName) {
                                    navigator.clipboard.writeText(sgpcConfig.payeeName);
                                    setCopiedKey('sgpc_payee');
                                    setTimeout(() => setCopiedKey(null), 2000);
                                  }
                                }}
                                className="h-6 w-6 p-0 text-slate-500 hover:text-slate-900 shrink-0"
                                title="Copy Payee Name"
                              >
                                {copiedKey === 'sgpc_payee' ? <Check className="h-3 w-3 text-emerald-700" /> : <Copy className="h-3 w-3" />}
                              </Button>
                            </div>
                          </div>

                          {/* Bank Name */}
                          <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl p-2.5 space-y-0.5">
                            <span className="text-[9px] font-black uppercase tracking-wider text-slate-500">
                              Settlement Bank
                            </span>
                            <p className="font-black text-slate-950 dark:text-white text-xs truncate">
                              {sgpcConfig?.bankName || 'Punjab & Sind Bank'}
                            </p>
                          </div>

                          {/* Account Number */}
                          <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl p-2.5 space-y-0.5">
                            <span className="text-[9px] font-black uppercase tracking-wider text-slate-500">
                              Account Number
                            </span>
                            <div className="flex items-center justify-between gap-1">
                              <p className="font-mono font-black text-amber-700 text-xs sm:text-sm truncate">
                                {sgpcConfig?.accountNumber || ''}
                              </p>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => {
                                  if (sgpcConfig?.accountNumber) {
                                    navigator.clipboard.writeText(sgpcConfig.accountNumber);
                                    setCopiedKey('sgpc_acc');
                                    setTimeout(() => setCopiedKey(null), 2000);
                                  }
                                }}
                                className="h-6 w-6 p-0 text-slate-500 hover:text-slate-900 shrink-0"
                                title="Copy Account Number"
                              >
                                {copiedKey === 'sgpc_acc' ? <Check className="h-3 w-3 text-emerald-700" /> : <Copy className="h-3 w-3" />}
                              </Button>
                            </div>
                          </div>

                          {/* IFSC Code */}
                          <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl p-2.5 space-y-0.5">
                            <span className="text-[9px] font-black uppercase tracking-wider text-slate-500">
                              IFSC Code
                            </span>
                            <div className="flex items-center justify-between gap-1">
                              <p className="font-mono font-black text-amber-700 text-xs sm:text-sm">
                                {sgpcConfig?.ifscCode || ''}
                              </p>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => {
                                  if (sgpcConfig?.ifscCode) {
                                    navigator.clipboard.writeText(sgpcConfig.ifscCode);
                                    setCopiedKey('sgpc_ifsc');
                                    setTimeout(() => setCopiedKey(null), 2000);
                                  }
                                }}
                                className="h-6 w-6 p-0 text-slate-500 hover:text-slate-900 shrink-0"
                                title="Copy IFSC"
                              >
                                {copiedKey === 'sgpc_ifsc' ? <Check className="h-3 w-3 text-emerald-700" /> : <Copy className="h-3 w-3" />}
                              </Button>
                            </div>
                          </div>

                        </div>

                        <div className="bg-white border border-amber-500/20 rounded-xl p-2.5 text-[11px] text-slate-600 flex items-start gap-2">
                          <CheckCircle2 className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                          <span>
                            <strong>Direct Institutional Bank Settlement:</strong> NetBanking, IMPS, NEFT, Google Pay, PhonePe, and Paytm supported. Funds are credited directly into the trust bank account.
                          </span>
                        </div>
                      </div>
              </div>
              {/* Submission form */}
                  <form onSubmit={handleSgpcSubmit} className="bg-white border border-amber-500/20 rounded-xl p-3 sm:p-4 space-y-3">
                    <div className="flex items-center gap-2 pb-2 border-b border-slate-200">
                      <CheckCircle2 className="h-4 w-4 text-amber-400" />
                      <h4 className="text-xs font-black uppercase tracking-wider text-slate-900">
                        Confirm SGPC Gateway Payment Details
                      </h4>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      After completing the transaction via UPI or NetBanking to the branch account above, enter your 12-digit UTR or Transaction Reference number below.
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label className="text-[10px] font-black uppercase tracking-widest text-slate-600">
                          Bank Transaction Reference / UTR * (Auto-detected or Type Manually)
                        </Label>
                        <Input
                          type="text"
                          value={utrNumber}
                          onChange={(e) => setUtrNumber(e.target.value.toUpperCase().trim())}
                          placeholder="e.g. 234567890123 / UPI Ref ID"
                          className="h-10 text-xs font-mono font-bold bg-white text-slate-900 border-slate-300 rounded-lg focus:border-amber-500"
                        />
                        <p className="text-[10px] text-slate-500">
                          {utrNumber ? 'You can review or edit the 12-digit UTR before submitting.' : 'Type your transaction UTR or upload screenshot above.'}
                        </p>
                      </div>
                      <div className="space-y-1.5"><p className="text-xs text-slate-600">Upload your payment screenshot in the panel beside the SGPC QR code above (must be under 15 minutes old). You can also type or correct the UTR manually anytime.</p></div>
                    </div>
                    <div className="rounded-lg border border-sky-200 bg-sky-50 p-2.5 text-xs text-sky-900">
                      <strong>Automatic payment status is always enabled.</strong> SGPC Ledger checks the bank/gateway result and automatically displays the official fee receipt after verified settlement. A payment screenshot is required to extract the UTR.
                    </div>

                    <Button
                      type="submit"
                      disabled={isSubmitting || !utrNumber.trim() || !amount || parseFloat(amount) <= 0}
                      className="w-full h-10 rounded-lg bg-amber-600 hover:bg-amber-500 text-slate-900 font-black text-xs uppercase tracking-wider shadow-lg shadow-amber-600/20 active:scale-98 transition-all gap-2"
                    >
                      {isSubmitting ? (
                        <><Loader2 className="h-4 w-4 animate-spin" /> Verifying &amp; Generating Receipt...</>
                      ) : (
                        <><CheckCircle2 className="h-4 w-4" /> Confirm &amp; Generate Fee Receipt</>
                      )}
                    </Button>
                  </form>
            </TabsContent>

            {/* TAB 0: COUPI PG V2 GATEWAY */}
            {coupiEnabled && (
              <TabsContent value="coupi" className="pt-2 focus-visible:ring-0">
                <div className="bg-white border border-emerald-200 rounded-3xl p-6 space-y-6 shadow-xl relative overflow-hidden">
                  <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/10 rounded-full blur-2xl pointer-events-none" />
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-black text-slate-900">{coupiLabel}</h3>
                        <Badge className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-[9px] font-black uppercase">
                          ⚡ Zero Platform Fee
                        </Badge>
                        {coupiTestMode && (
                          <Badge className="bg-amber-500/20 text-amber-400 border border-amber-500/30 text-[9px] font-black uppercase">
                            Sandbox Mode
                          </Badge>
                        )}
                      </div>
                      <p className="text-slate-600 text-xs mt-1">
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
                      <div key={m.title} className="bg-slate-50 border border-slate-200 rounded-2xl p-3 text-center">
                        <p className="text-xs font-black text-emerald-700">{m.title}</p>
                        <p className="text-[10px] text-slate-600 mt-0.5">{m.desc}</p>
                      </div>
                    ))}
                  </div>

                  <Button
                    onClick={handleCoupiPayment}
                    disabled={isCoupiProcessing || !amount || parseFloat(amount) <= 0}
                    className="w-full h-14 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-slate-900 font-black text-sm uppercase tracking-wider shadow-xl shadow-emerald-600/20 active:scale-[0.98] transition-all gap-2"
                  >
                    {isCoupiProcessing ? (
                      <><Loader2 className="h-5 w-5 animate-spin" /> Preparing Sovereign UPI Checkout...</>
                    ) : (
                      <><Sparkles className="h-5 w-5" /> Pay {amount && !isNaN(parseFloat(amount)) ? INR(parseFloat(amount)) : 'Now'} via SGPC Gateway</>
                    )}
                  </Button>

                  <p className="text-[11px] text-slate-500 text-center flex items-center justify-center gap-2">
                    <Shield className="h-3.5 w-3.5 text-emerald-700" />
                    Encrypted institutional peer-to-peer UPI bridge. 0% intermediary surcharge.
                  </p>
                </div>
              </TabsContent>
            )}

            {/* TAB 1: RAZORPAY GATEWAY */}
            <TabsContent value="razorpay" className="pt-2 focus-visible:ring-0">
              <div className="bg-white border border-slate-200 rounded-3xl p-6 space-y-6 shadow-xl">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-black text-slate-900">Razorpay Instant Gateway</h3>
                      <Badge className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-[9px] font-black uppercase">
                        Instant Auto-Receipt
                      </Badge>
                    </div>
                    <p className="text-slate-600 text-xs mt-1">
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
                    <div key={m.title} className="bg-slate-50 border border-slate-200 rounded-2xl p-3 text-center">
                      <p className="text-xs font-black text-slate-900">{m.title}</p>
                      <p className="text-[10px] text-slate-600 mt-0.5">{m.desc}</p>
                    </div>
                  ))}
                </div>

                <Button
                  onClick={handleRazorpayPayment}
                  disabled={isRazorpayProcessing || !amount || parseFloat(amount) <= 0}
                  className="w-full h-14 rounded-2xl bg-orange-500 hover:bg-orange-400 text-slate-900 font-black text-sm uppercase tracking-wider shadow-xl shadow-orange-500/20 active:scale-[0.98] transition-all gap-2"
                >
                  {isRazorpayProcessing ? (
                    <><Loader2 className="h-5 w-5 animate-spin" /> Launching Razorpay Gateway...</>
                  ) : (
                    <><Sparkles className="h-5 w-5" /> Pay {amount && !isNaN(parseFloat(amount)) ? INR(parseFloat(amount)) : 'Now'} with Razorpay</>
                  )}
                </Button>

                <p className="text-[11px] text-slate-500 text-center flex items-center justify-center gap-2">
                  <Shield className="h-3.5 w-3.5 text-orange-700" />
                  Processed through Razorpay PCI-DSS certified gateway. SGPC does not store card numbers.
                </p>
              </div>
            </TabsContent>
            {phonePeEnabled && <TabsContent value="phonepe" className="pt-2 focus-visible:ring-0">
              <div className="rounded-3xl border border-violet-200 bg-white p-6 shadow-xl">
                <div className="mb-5 flex items-start gap-3"><div className="rounded-xl bg-violet-100 p-2 text-violet-800"><Shield className="h-5 w-5" /></div><div><h3 className="text-base font-black text-slate-900">PhonePe Secure Checkout</h3><p className="mt-1 text-sm text-slate-600">Pay through PhonePe UPI, cards, and supported payment methods. A verified receipt will appear after PhonePe confirms the payment.</p></div></div>
                {phonePeOrderId && <div className="mb-4 rounded-xl border border-violet-200 bg-violet-50 p-3 text-sm text-violet-900"><p>{phonePeReturnMessage}</p><Button type="button" variant="outline" size="sm" className="mt-2" onClick={() => void verifyPhonePeReturn(phonePeOrderId)} disabled={isPhonePeProcessing}>{isPhonePeProcessing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}Check payment status</Button></div>}
                <Button onClick={handlePhonePePayment} disabled={isPhonePeProcessing || !amount || Number(amount) <= 0} className="h-14 w-full rounded-2xl bg-violet-700 text-sm font-black uppercase tracking-wider text-white hover:bg-violet-800">{isPhonePeProcessing ? <><Loader2 className="mr-2 h-5 w-5 animate-spin" />Connecting to PhonePe…</> : <><Sparkles className="mr-2 h-5 w-5" />Pay {amount ? INR(Number(amount)) : 'Now'} with PhonePe</>}</Button>
                <p className="mt-3 text-center text-xs text-slate-500">Payment status is checked directly against PhonePe before creating a fee receipt.</p>
              </div>
            </TabsContent>}
          </Tabs>
        </div>

        {/* Payment History — placed at the bottom and collapsed by default */}
        <section className="bg-white border border-slate-200 rounded-2xl shadow-md overflow-hidden" aria-labelledby="payment-history-heading">
          <button
            type="button"
            onClick={() => setIsPaymentHistoryOpen(open => !open)}
            aria-expanded={isPaymentHistoryOpen}
            aria-controls="payment-history-content"
            className="w-full flex items-center justify-between gap-3 p-4 sm:p-5 text-left hover:bg-slate-50 transition-colors"
          >
            <span className="min-w-0">
              <span id="payment-history-heading" className="block text-sm font-black text-slate-900">Payment History</span>
              <span className="block mt-1 text-xs text-slate-600">Verified fee receipts and current online payment status.</span>
            </span>
            <span className="flex items-center gap-2 shrink-0">
              <Badge variant="outline" className="border-slate-300 text-slate-700">{paymentHistory.length} record{paymentHistory.length === 1 ? '' : 's'}</Badge>
              <ChevronRight className={`h-4 w-4 text-slate-500 transition-transform ${isPaymentHistoryOpen ? 'rotate-90' : ''}`} />
            </span>
          </button>
          {isPaymentHistoryOpen && (
            <div id="payment-history-content" className="border-t border-slate-200 p-4 sm:p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <label className="text-xs font-semibold text-slate-600" htmlFor="payment-history-month">Filter by month</label>
                <div className="flex items-center gap-2">
                  <select id="payment-history-month" aria-label="Filter payment history by month" value={selectedHistoryMonth} onChange={event => setSelectedHistoryMonth(event.target.value)} className="h-9 w-full sm:w-auto max-w-[190px] rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-700">
                    <option value="all">All months</option>
                    {paymentHistoryMonths.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                  </select>
                  <Badge variant="outline" className="border-slate-300 text-slate-700">{filteredPaymentHistory.length} shown</Badge>
                </div>
              </div>
          {filteredPaymentHistory.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-center">
              <CreditCard className="h-6 w-6 text-slate-400 mx-auto mb-2" />
              <p className="text-sm font-bold text-slate-700">No payment history yet</p>
              <p className="text-xs text-slate-500 mt-1">Completed payments and online payment attempts will appear here.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {filteredPaymentHistory.map(item => {
                const status = item.status.toLowerCase();
                const statusClass = status === 'paid' || status === 'verified'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : status.includes('pending')
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : status === 'rejected' || status === 'cancelled' || status === 'failed'
                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                      : 'bg-slate-50 text-slate-700 border-slate-200';
                const parsedDate = item.date ? new Date(item.date) : null;
                const dateLabel = parsedDate && !Number.isNaN(parsedDate.getTime())
                  ? parsedDate.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
                  : 'Date unavailable';
                return (
                  <div key={item.id} className="rounded-xl border border-slate-200 p-3 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-bold text-slate-900">{INR(item.amount)}</p>
                        <Badge variant="outline" className={`text-[10px] uppercase ${statusClass}`}>{item.status}</Badge>
                      </div>
                      <p className="text-xs text-slate-600 mt-1">{item.method} · {dateLabel}</p>
                      {item.period && <p className="text-[11px] text-slate-500 mt-0.5">{item.period}</p>}
                      {item.reference && <p className="text-[10px] text-slate-500 font-mono mt-1 break-all">{item.isReceipt ? 'Receipt / Reference: ' : 'Payment reference: '}{item.reference}</p>}
                    </div>
                    {item.isReceipt && <span className="text-[10px] font-bold uppercase text-emerald-700 shrink-0">Official receipt</span>}
                  </div>
                );
              })}
            </div>
          )}

            </div>
          )}
        </section>

        {/* Institutional Trust Footer */}
        <div className="grid grid-cols-3 gap-3 pt-4">
          {[
            { icon: Shield, title: 'Verified Security', desc: 'End-to-End SSL' },
            { icon: Sparkles, title: 'Razorpay Powered', desc: 'Direct Settlement' },
            { icon: CheckCircle2, title: 'Official Ledger', desc: 'Recognized Receipt' },
          ].map(({ icon: Icon, title, desc }) => (
            <div key={title} className="bg-slate-50 border border-slate-200 rounded-2xl p-3 text-center">
              <Icon className="h-4 w-4 text-orange-700 mx-auto mb-1" />
              <p className="text-[10px] font-black text-slate-900 uppercase">{title}</p>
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
      <div className="min-h-screen bg-white text-slate-900 flex items-center justify-center p-4">
        <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
      </div>
    }>
      <PaymentPageContent studentId={studentId} />
    </Suspense>
  );
}
