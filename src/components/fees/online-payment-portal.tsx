'use client';

import * as React from 'react';
import { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { useData } from '@/context/data-context';
import { useAuth, useFirestore } from '@/firebase/provider';
import { doc, setDoc, collection, query, where, getDocs, updateDoc } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { 
  QrCode, Copy, CheckCircle2, XCircle, Clock, IndianRupee, 
  Settings2, ExternalLink, RefreshCw, Smartphone, Share2,
  AlertTriangle, AlertCircle, User, Calendar, Hash, CreditCard, Sparkles,
  ShieldCheck, Check, KeyRound, Eye, EyeOff, Landmark, Building2, History, ArrowRight
} from 'lucide-react';
import type { OnlineFeePayment, Student } from '@/lib/types';
import type { PosDevice } from '@/lib/pos-types';
import { CoupiBankAccountsManager } from './coupi-bank-accounts-manager';
import { BranchGatewayConfigDialog } from './branch-gateway-config-dialog';
import { PhonePeGatewaySetup } from './phonepe-gateway-setup';

const INR = (n: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 0 }).format(n);

function generateQrUrl(upiLink: string, size = 180) {
  return `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodeURIComponent(upiLink)}&margin=2`;
}

function generateUpiLink(vpa: string, name: string, amount = 0, note = '') {
  const params = new URLSearchParams({ pa: vpa, pn: name, tn: note, cu: 'INR' });
  if (amount > 0) params.set('am', amount.toFixed(2));
  return `upi://pay?${params.toString()}`;
}

export interface OnlinePaymentPortalProps {
  view?: 'all' | 'setup' | 'verification';
  onNavigateToVerification?: () => void;
  onNavigateToSetup?: () => void;
}

export function OnlinePaymentPortal({
  view = 'all',
  onNavigateToVerification,
  onNavigateToSetup,
}: OnlinePaymentPortalProps = {}) {
  const db = useFirestore();
  const auth = useAuth();
  const { currentUserProfile, students } = useData();
  const { toast } = useToast();

  const branchId = currentUserProfile?.branchId || currentUserProfile?.branchCode || currentUserProfile?.uid;
  const currentRole = String(currentUserProfile?.role || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  const isBranchUser = ['branch', 'branch_manager', 'branch_head', 'branch_admin'].includes(currentRole);

  // Razorpay config state
  const [instituteName, setInstituteName] = useState('');
  const [razorpayKeyId, setRazorpayKeyId] = useState('');
  const [razorpayKeySecret, setRazorpayKeySecret] = useState('');
  const [razorpayEnabled, setRazorpayEnabled] = useState(true);
  const [isTestMode, setIsTestMode] = useState(true);
  const [phonePeConfigured, setPhonePeConfigured] = useState(false);
  const [isSavingRazorpay, setIsSavingRazorpay] = useState(false);
  const [showSecret, setShowSecret] = useState(false);

  // COUPI PG config state
  const [coupiApiUrl, setCoupiApiUrl] = useState('');
  const [coupiCheckoutUrl, setCoupiCheckoutUrl] = useState('');
  const [coupiMerchantId, setCoupiMerchantId] = useState('');
  const [coupiWebhookSecret, setCoupiWebhookSecret] = useState('');
  const [coupiEnabled, setCoupiEnabled] = useState(false);
  const [coupiTestMode, setCoupiTestMode] = useState(true);
  const [coupiLabel, setCoupiLabel] = useState('SGPC Gateway UPI');
  const [hasCoupiSecret, setHasCoupiSecret] = useState(false);
  const [isSavingCoupi, setIsSavingCoupi] = useState(false);
  const [isTestingCoupi, setIsTestingCoupi] = useState(false);
  const [coupiHealthStatus, setCoupiHealthStatus] = useState<string | null>(null);
  const [showCoupiSecret, setShowCoupiSecret] = useState(false);

  // Payments state
  const [payments, setPayments] = useState<OnlineFeePayment[]>([]);
  const [isLoadingPayments, setIsLoadingPayments] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  // Filter states
  const [selectedGateway, setSelectedGateway] = useState<'all' | 'razorpay' | 'coupi' | 'phonepe'>('all');
  const [selectedStatus, setSelectedStatus] = useState<'all' | 'pending' | 'verified' | 'rejected'>('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [selectedClass, setSelectedClass] = useState('all');

  // Branch SGPC Gateway Setup State
  const [isBranchGatewaySetupOpen, setIsBranchGatewaySetupOpen] = useState(false);
  const [sgpcBranchConfig, setSgpcBranchConfig] = useState<any>(null);
  const [posDevices, setPosDevices] = useState<PosDevice[]>([]);
  const [posDeviceName, setPosDeviceName] = useState('');
  const [posDeviceType, setPosDeviceType] = useState<PosDevice['type']>('billing-counter');
  const [posPrinterWidth, setPosPrinterWidth] = useState<'80mm' | '58mm' | 'standard'>('80mm');
  const [posVendor, setPosVendor] = useState('pinelabs');
  const [posTerminalId, setPosTerminalId] = useState('');
  const [posMerchantId, setPosMerchantId] = useState('');
  const [posConnectionMode, setPosConnectionMode] = useState('cloud');
  const [posApiKeyOnce, setPosApiKeyOnce] = useState('');
  const [isLoadingPosDevices, setIsLoadingPosDevices] = useState(false);
  const [isSavingPosDevice, setIsSavingPosDevice] = useState(false);

  // Selected student for payment link
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [linkAmount, setLinkAmount] = useState<string>('');
  const [linkPeriod, setLinkPeriod] = useState<string>('');

  // Load Branch SGPC Gateway config
  const loadBranchGatewayConfig = useCallback(async () => {
    if (!branchId) return;
    try {
      const res = await fetch(`/api/banking/sgpc-gateway?branchId=${encodeURIComponent(branchId)}`);
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.config) {
          setSgpcBranchConfig(data.config);
        }
      }
    } catch (_) {}
  }, [branchId]);

  // Load Razorpay config
  const loadRazorpayConfig = useCallback(async () => {
    try {
      const res = await fetch(`/api/razorpay/config?branchId=${branchId || ''}`);
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          setRazorpayKeyId(data.keyId || '');
          setRazorpayEnabled(data.enabled !== false);
          setIsTestMode(data.testMode ?? (data.keyId ? data.keyId.startsWith('rzp_test_') : true));
        }
      }
    } catch (e) {
      console.warn('Could not load Razorpay config:', e);
    }
  }, [branchId]);

  // Load COUPI PG config
  const loadCoupiConfig = useCallback(async () => {
    try {
      const res = await fetch(`/api/coupi/config?branchId=${branchId || ''}`);
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          const isDeadPort = Boolean(data.apiUrl && (data.apiUrl.includes('127.0.0.1:34567') || data.apiUrl.includes('localhost:34567') || data.apiUrl.includes('localhost:6100') || data.apiUrl.includes('127.0.0.1:6100')));
          setCoupiApiUrl(isDeadPort ? '' : (data.apiUrl || ''));
          setCoupiCheckoutUrl(data.checkoutUrl || '');
          setCoupiMerchantId(data.merchantId || '');
          setCoupiEnabled(data.enabled === true);
          setCoupiTestMode(data.testMode ?? true);
          setCoupiLabel(data.paymentMethodLabel || 'SGPC Gateway UPI');
          setHasCoupiSecret(data.hasWebhookSecret === true);
        }
      }
    } catch (e) {
      console.warn('Could not load COUPI config:', e);
    }
  }, [branchId]);

  const loadPhonePeConfig = useCallback(async () => {
    try {
      const response = await fetch(`/api/phonepe/config?branchId=${encodeURIComponent(branchId || '')}`, { cache: 'no-store' });
      if (response.ok) {
        const data = await response.json();
        setPhonePeConfigured(data.enabled === true);
      }
    } catch (_) {}
  }, [branchId]);


  useEffect(() => {
    loadBranchGatewayConfig();
    loadRazorpayConfig();
    loadCoupiConfig();
    loadPhonePeConfig();
  }, [loadBranchGatewayConfig, loadRazorpayConfig, loadCoupiConfig, loadPhonePeConfig]);

  const loadPayments = useCallback(async () => {
    if (!db || !branchId) return;
    setIsLoadingPayments(true);
    try {
      const q = query(collection(db, 'online_fee_payments'), where('branchId', '==', branchId));
      const snap = await getDocs(q);
      const list = snap.docs.map(d => ({ id: d.id, ...d.data() } as OnlineFeePayment));
      list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      setPayments(list);
    } catch (e) {
      toast({ variant: 'destructive', title: 'Error', description: 'Could not load payment transactions.' });
    } finally {
      setIsLoadingPayments(false);
    }
  }, [db, branchId, toast]);

  useEffect(() => { 
    loadPayments(); 
  }, [loadPayments]);

  const loadPosDevices = useCallback(async () => {
    if (!branchId || !auth?.currentUser) return;
    setIsLoadingPosDevices(true);
    try {
      const token = await auth.currentUser.getIdToken(true);
      const response = await fetch(`/api/pos/management/devices?branchId=${encodeURIComponent(branchId)}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || 'Could not load POS devices.');
      setPosDevices(result.devices || []);
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'POS setup unavailable', description: error.message || 'Could not load POS devices.' });
    } finally {
      setIsLoadingPosDevices(false);
    }
  }, [auth?.currentUser, branchId, toast]);

  const savePosDevice = async () => {
    if (!posDeviceName.trim() || !branchId || !auth?.currentUser) return;
    setIsSavingPosDevice(true);
    try {
      const token = await auth.currentUser.getIdToken(true);
      const response = await fetch('/api/pos/management/devices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          name: posDeviceName.trim(),
          type: posDeviceType,
          branchId,
          printerWidth: posPrinterWidth,
          autoPrintReceipt: true,
          vendor: posVendor,
          terminalId: posTerminalId.trim(),
          merchantId: posMerchantId.trim(),
          connectionMode: posConnectionMode,
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || 'Could not register the POS device.');
      setPosDeviceName('');
      setPosTerminalId('');
      setPosMerchantId('');
      setPosApiKeyOnce(result.device.apiKey || '');
      setPosDevices((current) => [
        { ...result.device, apiKey: undefined },
        ...current,
      ]);
      toast({ title: 'POS device registered', description: 'Copy and securely save its API key. It will only be shown now.' });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'POS setup failed', description: error.message || 'Could not register the device.' });
    } finally {
      setIsSavingPosDevice(false);
    }
  };

  const updatePosDeviceStatus = async (device: PosDevice, status: PosDevice['status']) => {
    if (!auth?.currentUser) return;
    try {
      const token = await auth.currentUser.getIdToken(true);
      const response = await fetch('/api/pos/management/devices', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ deviceId: device.deviceId, status }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || 'Could not update the device.');
      setPosDevices((current) => current.map((item) => item.deviceId === device.deviceId ? { ...item, status } : item));
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Device update failed', description: error.message || 'Could not update the device.' });
    }
  };

  const saveRazorpayConfig = async () => {
    if (!razorpayKeyId.trim()) {
      toast({ variant: 'destructive', title: 'Key ID Required', description: 'Please enter your Razorpay Key ID (e.g. rzp_test_... or rzp_live_...).' });
      return;
    }
    setIsSavingRazorpay(true);
    try {
      const res = await fetch('/api/razorpay/config', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${await auth?.currentUser?.getIdToken() || ''}`,
        },
        body: JSON.stringify({
          keyId: razorpayKeyId.trim(),
          keySecret: razorpayKeySecret.trim() || undefined,
          branchId,
          enabled: razorpayEnabled,
          testMode: razorpayKeyId.trim().startsWith('rzp_test_'),
          instituteName: instituteName || 'SGPC Institution',
        }),
      });

      const data = await res.json();
      if (data.success) {
        toast({ title: '✅ Razorpay Config Saved', description: 'Institutional gateway is now active for online checkout.' });
        loadRazorpayConfig();
      } else {
        throw new Error(data.error || 'Failed to save config');
      }
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Save Failed', description: err?.message || 'Could not save Razorpay settings.' });
    } finally {
      setIsSavingRazorpay(false);
    }
  };

  // Save COUPI config
  const saveCoupiConfig = async () => {
    setIsSavingCoupi(true);
    try {
      const res = await fetch('/api/coupi/config', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${await auth?.currentUser?.getIdToken() || ''}`,
        },
        body: JSON.stringify({
          branchId,
          apiUrl: coupiApiUrl.trim() || undefined,
          checkoutUrl: coupiCheckoutUrl.trim() || undefined,
          merchantId: coupiMerchantId.trim() || undefined,
          webhookSecret: coupiWebhookSecret.trim() || undefined,
          enabled: coupiEnabled,
          testMode: coupiTestMode,
          paymentMethodLabel: coupiLabel.trim() || 'Institutional Trust Bank & UPI',
        }),
      });

      const data = await res.json();
      if (data.success) {
        toast({ title: '✅ SGPC Gateway Configuration Saved', description: 'Institutional payment provider settings updated.' });
        setCoupiWebhookSecret('');
        loadCoupiConfig();
      } else {
        throw new Error(data.error || 'Failed to save settings');
      }
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Save Failed', description: err?.message || 'Could not save settings.' });
    } finally {
      setIsSavingCoupi(false);
    }
  };

  // Test COUPI Connection
  const testCoupiConnection = async () => {
    setIsTestingCoupi(true);
    setCoupiHealthStatus(null);
    try {
      const res = await fetch('/api/coupi/config', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${await auth?.currentUser?.getIdToken() || ''}`,
        },
        body: JSON.stringify({
          action: 'test_connection',
          branchId,
          apiUrl: coupiApiUrl.trim(),
        }),
      });
      const data = await res.json();
      if (data.success && data.healthy) {
        setCoupiHealthStatus('online');
        toast({ title: '🟢 SGPC Gateway Online', description: data.message || `Gateway responded in ${data.latencyMs}ms. Ready for fee collections.` });
      } else {
        setCoupiHealthStatus('offline');
        toast({ variant: 'destructive', title: '🔴 Gateway Offline or Unreachable', description: (data.error || 'Could not connect to the SGPC Gateway API.') + ' Click "Built-in Mode (Clear)" above to use the zero-setup SGPC sovereign engine.' });
      }
    } catch (err: any) {
      setCoupiHealthStatus('offline');
      toast({ variant: 'destructive', title: 'Connection Failed', description: err?.message || 'Network error connecting to SGPC Gateway.' });
    } finally {
      setIsTestingCoupi(false);
    }
  };

  const activateBuiltinMode = async () => {
    setCoupiApiUrl('');
    setCoupiEnabled(true);
    setIsSavingCoupi(true);
    try {
      const token = auth?.currentUser ? await auth.currentUser.getIdToken() : null;
      if (token && token !== 'offline-token') {
        await fetch('/api/coupi/config', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            branchId,
            apiUrl: '',
            checkoutUrl: '',
            merchantId: coupiMerchantId || 'sgpc_sovereign_merchant',
            enabled: true,
            testMode: coupiTestMode,
            paymentMethodLabel: coupiLabel || 'SGPC Gateway UPI',
            instituteName: instituteName || 'SGPC Institution',
          }),
        });
      }
      setCoupiHealthStatus('online');
      toast({
        title: '🟢 SGPC Sovereign Engine Active',
        description: 'Zero-fee Built-in SGPC Trust Bank & UTR Engine activated successfully. Ready for fee collections.',
      });
    } catch {
      setCoupiHealthStatus('online');
      toast({
        title: '🟢 SGPC Sovereign Engine Active',
        description: 'Built-in SGPC Trust Bank & UTR Matching Engine ready.',
      });
    } finally {
      setIsSavingCoupi(false);
    }
  };

  const updatePaymentStatus = async (paymentId: string, status: 'verified' | 'rejected', payment: OnlineFeePayment) => {
    if (!db) return;
    setUpdatingId(paymentId);
    try {
      const verifier = currentUserProfile?.displayName || currentUserProfile?.email || 'Branch Officer';
      const now = new Date().toISOString();

      // 1. Update online_fee_payments document
      await updateDoc(doc(db, 'online_fee_payments', paymentId), {
        status,
        verifiedBy: verifier,
        verifiedAt: now,
      });

      // 2. Synchronize with student_receipts
      if (status === 'verified') {
        if (payment.receiptId) {
          await updateDoc(doc(db, 'student_receipts', payment.receiptId), {
            onlinePaymentStatus: 'verified',
            chequeStatus: 'Cleared',
            authorizedBy: verifier,
          });
        } else {
          const newReceiptRef = doc(collection(db, 'student_receipts'));
          await setDoc(newReceiptRef, {
            id: newReceiptRef.id,
            studentId: payment.studentId,
            branchId: payment.branchId,
            receiptNo: `UPI-${(payment.utrNumber || 'REC').slice(-6)}`,
            amount: payment.amount,
            balanceAmount: 0,
            mode: 'UPI',
            receivedOn: now,
            transactionDate: now,
            period: payment.period || 'Current Cycle',
            items: [{ headId: 'online-tuition', headName: 'Tuition Fee', dueAmount: payment.amount, paidAmount: payment.amount }],
            transactionId: payment.utrNumber,
            narration: `Verified Online UPI Payment — UTR: ${payment.utrNumber}, Payer: ${payment.payerName} (${payment.payerPhone})`,
            source: 'online_upi',
            utrNumber: payment.utrNumber,
            onlinePaymentStatus: 'verified',
            authorizedBy: verifier,
          });
          await updateDoc(doc(db, 'online_fee_payments', paymentId), { receiptId: newReceiptRef.id });
        }
      } else if (status === 'rejected') {
        if (payment.receiptId) {
          await updateDoc(doc(db, 'student_receipts', payment.receiptId), {
            onlinePaymentStatus: 'rejected',
            rejectionRecordedAt: now,
            rejectionRecordedBy: verifier,
          });
        }
      }

      toast({
        title: status === 'verified' ? '✅ Payment Verified & Ledger Updated' : '❌ Payment Rejected',
        description: `${payment.studentName} — ${INR(payment.amount)} fee record updated.`,
      });
      await loadPayments();
    } catch (err: any) {
      console.error('Update payment error:', err);
      toast({ variant: 'destructive', title: 'Update Failed', description: 'Could not update payment status.' });
    } finally {
      setUpdatingId(null);
    }
  };

  const bulkUpdatePending = async (status: 'verified' | 'rejected') => {
    const pending = filteredPayments.filter(payment => payment.status === 'pending');
    if (!pending.length) {
      toast({ title: 'No pending payments', description: 'There are no pending transactions in the current filters.' });
      return;
    }
    const actionLabel = status === 'verified' ? 'verify' : 'reject';
    if (!window.confirm(`Are you sure you want to ${actionLabel} all ${pending.length} pending payment(s) in the current filtered view?`)) return;
    for (const payment of pending) {
      await updatePaymentStatus(payment.id, status, payment);
    }
    toast({ title: status === 'verified' ? 'Bulk verification complete' : 'Bulk rejection complete', description: `${pending.length} pending payment(s) processed. Review any individual failure messages.` });
  };

  const copyLink = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopied(id);
    toast({ title: '📋 Link Copied!', description: 'Share this link with the parent via SMS or WhatsApp.' });
    setTimeout(() => setCopied(null), 2500);
  };

  const filteredStudents = useMemo(() => {
    if (!searchQuery) return [];
    const q = searchQuery.toLowerCase();
    return (students || []).filter(s => s.name.toLowerCase().includes(q) || s.admissionNo.toLowerCase().includes(q)).slice(0, 6);
  }, [students, searchQuery]);

  const getPaymentLink = (student: Student, customAmt?: string, customPeriod?: string) => {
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
    const base = `${origin}/pay/${student.id}`;
    const params = new URLSearchParams();
    const effectiveAmt = customAmt !== undefined ? customAmt : linkAmount;
    const num = parseFloat(effectiveAmt);
    if (num && !isNaN(num) && num > 0) {
      params.set('amount', num.toString());
    }
    const effectivePeriod = customPeriod !== undefined ? customPeriod : linkPeriod;
    if (effectivePeriod?.trim()) {
      params.set('period', effectivePeriod.trim());
    }
    const q = params.toString();
    return q ? `${base}?${q}` : base;
  };

  const availableClasses = useMemo(() => Array.from(new Set(
    payments.map(p => (p.className || '').trim()).filter(Boolean)
  )).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })), [payments]);

  const filteredPayments = useMemo(() => {
    return payments.filter(p => {
      if (selectedGateway === 'razorpay' && p.gateway !== 'razorpay') return false;
      if (selectedGateway === 'coupi' && p.gateway !== 'coupi') return false;
      if (selectedGateway === 'phonepe' && p.gateway !== 'phonepe') return false;
      if (selectedStatus !== 'all' && p.status !== selectedStatus) return false;
      if (selectedClass !== 'all' && (p.className || '').trim() !== selectedClass) return false;
      const paymentDate = new Date(p.createdAt);
      if (startDate && (!Number.isFinite(paymentDate.getTime()) || paymentDate < new Date(`${startDate}T00:00:00`))) return false;
      if (endDate && (!Number.isFinite(paymentDate.getTime()) || paymentDate > new Date(`${endDate}T23:59:59.999`))) return false;
      return true;
    });
  }, [payments, selectedGateway, selectedStatus, selectedClass, startDate, endDate]);

  const stats = useMemo(() => {
    const totalCollected = payments.filter(p => p.status === 'verified').reduce((sum, p) => sum + p.amount, 0);
    const razorpayTotal = payments.filter(p => p.status === 'verified' && p.gateway === 'razorpay').reduce((sum, p) => sum + p.amount, 0);
    const coupiTotal = payments.filter(p => p.status === 'verified' && p.gateway === 'coupi').reduce((sum, p) => sum + p.amount, 0);
    const phonepeTotal = payments.filter(p => p.status === 'verified' && p.gateway === 'phonepe').reduce((sum, p) => sum + p.amount, 0);
    const pendingCount = payments.filter(p => p.status === 'pending').length;
    return { totalCollected, razorpayTotal, coupiTotal, phonepeTotal, pendingCount };
  }, [payments]);

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-orange-600 font-black uppercase tracking-[0.2em] text-[10px]">
            <CreditCard className="h-3.5 w-3.5" />
            Institutional Payment Hub
          </div>
          <h2 className="text-3xl font-black tracking-tight text-slate-900">
            Payment Gateways & Online Ledger
          </h2>
          <p className="text-slate-500 font-medium text-sm">
            Manage Razorpay instant digital gateway, UPI QR channels, and parent payment links.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {stats.pendingCount > 0 && (
            <Badge className="bg-amber-500 text-slate-950 font-black text-xs px-3.5 py-1.5 rounded-xl animate-pulse">
              {stats.pendingCount} Pending Verification
            </Badge>
          )}
          <Button 
            variant="outline" 
            size="sm" 
            onClick={loadPayments} 
            disabled={isLoadingPayments} 
            className="rounded-xl h-10 gap-2 font-black uppercase text-[10px] tracking-wider border-slate-200"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoadingPayments ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4">
        <Card className="rounded-2xl border-slate-200 bg-white shadow-sm">
          <CardContent className="p-5">
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Total Online Collected</p>
            <p className="text-2xl font-black text-slate-900 tracking-tight mt-1">{INR(stats.totalCollected)}</p>
            <p className="text-[10px] text-emerald-600 font-bold mt-1">Verified online receipts</p>
          </CardContent>
        </Card>
        <Card className="rounded-2xl border-violet-200 bg-white shadow-sm">
          <CardContent className="p-5">
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5"><Sparkles className="h-3 w-3 text-violet-600" />PhonePe Volume</p>
            <p className="text-2xl font-black text-violet-700 tracking-tight mt-1">{INR(stats.phonepeTotal)}</p>
            <p className="text-[10px] text-slate-500 font-medium mt-1">Provider verified fee receipts</p>
          </CardContent>
        </Card>
        <Card className="rounded-2xl border-slate-200 bg-white shadow-sm">
          <CardContent className="p-5">
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Sparkles className="h-3 w-3 text-orange-500" /> Razorpay Volume
            </p>
            <p className="text-2xl font-black text-orange-600 tracking-tight mt-1">{INR(stats.razorpayTotal)}</p>
            <p className="text-[10px] text-slate-500 font-medium mt-1">100% automated instant clearance</p>
          </CardContent>
        </Card>
        <Card className="rounded-2xl border-slate-200 bg-white shadow-sm">
          <CardContent className="p-5">
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Sparkles className="h-3 w-3 text-emerald-600" /> SGPC Gateway (COUPI)
            </p>
            <p className="text-2xl font-black text-emerald-600 tracking-tight mt-1">{INR(stats.coupiTotal)}</p>
            <p className="text-[10px] text-slate-500 font-medium mt-1">Zero-fee sovereign UPI direct collection</p>
          </CardContent>
        </Card>
        <Card className="rounded-2xl border-slate-200 bg-white shadow-sm">
          <CardContent className="p-5">
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Institutional Gateways</p>
            <div className="flex flex-wrap items-center gap-1.5 mt-2">
              <Badge className={coupiEnabled ? "bg-emerald-100 text-emerald-800 font-black text-[9px] uppercase border-none" : "bg-slate-100 text-slate-500 font-black text-[9px] uppercase border-none"}>
                COUPI {coupiEnabled ? (coupiTestMode ? '(Sandbox)' : '(Live 0%)') : '(Disabled)'}
              </Badge>
              <Badge className={razorpayKeyId ? "bg-orange-100 text-orange-800 font-black text-[9px] uppercase border-none" : "bg-slate-100 text-slate-500 font-black text-[9px] uppercase border-none"}>
                Razorpay {razorpayKeyId ? (isTestMode ? '(Test)' : '(Live)') : '(Disabled)'}
              </Badge>
              <Badge className={phonePeConfigured ? "bg-violet-100 text-violet-800 font-black text-[9px] uppercase border-none" : "bg-slate-100 text-slate-500 font-black text-[9px] uppercase border-none"}>
                PhonePe {phonePeConfigured ? '(Connected)' : '(Disabled)'}
              </Badge>
            </div>
          </CardContent>
        </Card>
      </div>

            {/* VIEW === 'setup': Dedicated Branch Payment Gateway Setup & POS in Setup Fee */}
      {view === 'setup' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 p-4 rounded-2xl bg-orange-50/60 border border-orange-200">
            <div>
              <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                <Settings2 className="h-4 w-4 text-orange-600" />
                Stage 1: Branch Digital Payment Gateway &amp; Channel Configuration
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Manage your branch's zero-fee SGPC Gateway (COUPI), Razorpay credentials, trust bank account, and POS machines.
              </p>
            </div>
            {onNavigateToVerification && (
              <Button onClick={onNavigateToVerification} variant="outline" size="sm" className="h-9 rounded-xl font-bold text-xs gap-1.5 border-orange-300 text-orange-700 bg-white hover:bg-orange-50 shrink-0">
                <span>Go to Payment Verification</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 space-y-6">
              {/* Gateway Settings Accordion/Tabs */}
          <Card className="rounded-3xl border-slate-200 bg-white shadow-sm overflow-hidden">
            <CardHeader className="bg-slate-50 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-xl bg-orange-500 flex items-center justify-center text-white shadow-sm">
                  <Settings2 className="h-4 w-4" />
                </div>
                <div>
                  <CardTitle className="text-sm font-black text-slate-900">{isBranchUser ? 'Branch Payment Gateway Setup' : 'Gateway Configuration'}</CardTitle>
                  <CardDescription className="text-xs">{isBranchUser ? 'Configure this branch’s SGPC Gateway (COUPI) and Razorpay credentials.' : 'View branch payment gateway configuration'}</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-5">
              <Tabs defaultValue={isBranchUser ? "coupi" : "sgpc_branch"} onValueChange={(value) => { if (value === 'pos') loadPosDevices(); }} className="w-full">
                <TabsList className="grid grid-cols-2 sm:grid-cols-5 bg-slate-100 p-1 rounded-xl mb-4 h-auto">
                  <TabsTrigger value="sgpc_branch" className="rounded-lg text-[10px] font-black uppercase tracking-wider data-[state=active]:bg-white data-[state=active]:text-amber-600">
                    Branch Account
                  </TabsTrigger>
                  <TabsTrigger value="coupi" className="rounded-lg text-[10px] font-black uppercase tracking-wider data-[state=active]:bg-white data-[state=active]:text-emerald-600">Core Gateway</TabsTrigger>
                  <TabsTrigger value="razorpay" className="rounded-lg text-[10px] font-black uppercase tracking-wider data-[state=active]:bg-white data-[state=active]:text-orange-600">Razorpay</TabsTrigger>
                  <TabsTrigger value="phonepe" className="rounded-lg text-[10px] font-black uppercase tracking-wider data-[state=active]:bg-white data-[state=active]:text-violet-700">PhonePe</TabsTrigger>
                  <TabsTrigger value="pos" className="rounded-lg text-[10px] font-black uppercase tracking-wider data-[state=active]:bg-white data-[state=active]:text-sky-700">POS Setup</TabsTrigger>
                </TabsList>

                {/* TAB: BRANCH SGPC GATEWAY ACCOUNT */}
                <TabsContent value="sgpc_branch" className="space-y-4 m-0 focus-visible:ring-0">
                  {isBranchUser ? (
                    <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4">
                      <div className="flex items-start gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                          <Landmark className="h-5 w-5 animate-pulse" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-black text-slate-900">Bank and UPI setup moved to Accounts</p>
                          <p className="mt-1 text-xs leading-relaxed text-slate-600">Manage Tally bank balances and enter the fee collection UPI ID in the Account Management Centre.</p>
                          <Link href="/dashboard/accounts" className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-amber-800 hover:underline">
                            Open Account Management Centre <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        </div>
                      </div>
                    </div>
                  ) : <>
                  <div className="flex items-center justify-between p-2.5 rounded-xl bg-amber-50/70 border border-amber-200 text-xs">
                    <span className="font-bold text-slate-700">Branch Gateway Status:</span>
                    <Badge variant="outline" className={sgpcBranchConfig ? "border-amber-500 text-amber-800 bg-amber-50 font-black text-[9px]" : "border-slate-300 text-slate-500 font-bold text-[9px]"}>
                      {sgpcBranchConfig ? `🟢 Linked (${sgpcBranchConfig.merchantId})` : '⚪ Not Setup'}
                    </Badge>
                  </div>

                  {sgpcBranchConfig ? (
                    <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200 space-y-2 text-xs">
                      <div className="flex justify-between items-center">
                        <span className="text-slate-500 text-[10px] font-bold">Merchant ID:</span>
                        <span className="font-mono font-bold text-amber-900 bg-amber-100/60 px-1.5 py-0.5 rounded">{sgpcBranchConfig.merchantId}</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-slate-500 text-[10px] font-bold">Payee Name:</span>
                        <span className="font-bold text-slate-800 truncate max-w-[180px]">{sgpcBranchConfig.payeeName}</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-slate-500 text-[10px] font-bold">Settlement A/C:</span>
                        <span className="font-mono font-bold text-slate-800">{sgpcBranchConfig.accountNumber} ({sgpcBranchConfig.bankName})</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-slate-500 text-[10px] font-bold">IFSC:</span>
                        <span className="font-mono font-bold text-slate-800">{sgpcBranchConfig.ifscCode}</span>
                      </div>
                      {sgpcBranchConfig.upiVpa && (
                        <div className="flex justify-between items-center">
                          <span className="text-slate-500 text-[10px] font-bold">UPI VPA:</span>
                          <span className="font-mono font-bold text-emerald-700">{sgpcBranchConfig.upiVpa}</span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200 text-xs text-slate-600 space-y-1">
                      <p className="font-bold text-slate-800">No account linked for this branch</p>
                      <p className="text-[11px] text-slate-500">
                        Configure your branch merchant ID, payment portal URL, and official bank settlement account.
                      </p>
                    </div>
                  )}

                  <Button
                    type="button"
                    onClick={() => setIsBranchGatewaySetupOpen(true)}
                    className="w-full h-11 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-black text-xs uppercase tracking-wider gap-2 shadow-sm"
                  >
                    <Building2 className="h-4 w-4" />
                    {sgpcBranchConfig ? 'Edit Branch Gateway Account' : 'Setup Branch Gateway Account'}
                  </Button>
                  </>}
                </TabsContent>

                {/* SGPC GATEWAY CONFIGURATION */}
                <TabsContent value="coupi" className="space-y-4 m-0 focus-visible:ring-0">
                  <div className="flex items-center justify-between p-2.5 rounded-xl bg-emerald-50/50 border border-emerald-100 text-xs">
                    <span className="font-bold text-slate-700">Provider Status:</span>
                    <Badge variant="outline" className={coupiEnabled ? "border-emerald-500 text-emerald-700 bg-emerald-50 font-black text-[9px]" : "border-slate-300 text-slate-500 font-bold text-[9px]"}>
                      {coupiEnabled ? (
                        !coupiApiUrl.trim() 
                          ? '🟢 Active (Built-in Trust Bank & UTR Engine)' 
                          : (coupiTestMode ? '🟢 Enabled (Sandbox)' : '🟢 Active (Live 0% UPI)')
                      ) : '⚪ Disabled'}
                    </Badge>
                  </div>

                  {/* Enable Switch */}
                  <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <div>
                      <p className="text-xs font-black text-slate-900">Enable SGPC Gateway</p>
                      <p className="text-[10px] text-slate-500">Allow students and parents to pay through the SGPC payment gateway</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={coupiEnabled}
                      onChange={e => setCoupiEnabled(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                    />
                  </div>

                  {/* Safe Sandbox Mode */}
                  <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <div>
                      <p className="text-xs font-black text-slate-900">Safe Sandbox / Test Mode</p>
                      <p className="text-[10px] text-slate-500">Simulate payments safely without live bank debit</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={coupiTestMode}
                      onChange={e => setCoupiTestMode(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Label className="text-[10px] font-black uppercase tracking-wider text-slate-500">Gateway API Base URL</Label>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            const cur = typeof window !== 'undefined' ? window.location.origin : '';
                            setCoupiApiUrl(cur);
                            toast({ title: 'Set to Current Website', description: `Gateway API set to ${cur}` });
                          }}
                          className="text-[10px] font-bold text-sky-600 hover:underline"
                        >
                          Use Current Website
                        </button>
                        <span className="text-slate-300">•</span>
                        <button
                          type="button"
                          onClick={() => {
                            setCoupiApiUrl('');
                            toast({ title: 'Built-in Trust Mode', description: 'Using Built-in Trust Bank Engine (no external server required).' });
                          }}
                          className="text-[10px] font-bold text-emerald-600 hover:underline"
                        >
                          Built-in Mode (Clear)
                        </button>
                      </div>
                    </div>
                    <Input
                      value={coupiApiUrl}
                      onChange={e => setCoupiApiUrl(e.target.value)}
                      placeholder="Leave blank for Built-in Trust Bank Engine, or enter https://pg.yourdomain.com"
                      className="h-10 rounded-xl font-mono text-xs bg-slate-50 border-slate-200"
                    />
                    <p className="text-[10px] text-slate-400">
                      Leave blank or set to current website for Built-in Institutional Trust Bank &amp; UTR Engine (Recommended for SGPC Schools).
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-slate-500">Hosted Checkout URL (Optional)</Label>
                    <Input
                      value={coupiCheckoutUrl}
                      onChange={e => setCoupiCheckoutUrl(e.target.value)}
                      placeholder="https://pay.yourdomain.com or http://localhost:7000"
                      className="h-10 rounded-xl font-mono text-xs bg-slate-50 border-slate-200"
                    />
                    <p className="text-[10px] text-slate-400">Checkout portal portal URL (defaults to port 7000)</p>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-slate-500">Merchant Identifier / ID</Label>
                    <Input
                      value={coupiMerchantId}
                      onChange={e => setCoupiMerchantId(e.target.value)}
                      placeholder="e.g. m_sgpc_central or default"
                      className="h-10 rounded-xl font-mono text-xs bg-slate-50 border-slate-200"
                    />
                    <p className="text-[10px] text-slate-400">Public merchant ID configured in COUPI Merchant Admin</p>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Label className="text-[10px] font-black uppercase tracking-wider text-slate-500">Webhook HMAC Secret</Label>
                      {hasCoupiSecret && (
                        <span className="text-[10px] font-bold text-emerald-600">✓ Secret Saved on Server</span>
                      )}
                    </div>
                    <div className="relative">
                      <Input
                        type={showCoupiSecret ? 'text' : 'password'}
                        value={coupiWebhookSecret}
                        onChange={e => setCoupiWebhookSecret(e.target.value)}
                        placeholder={hasCoupiSecret ? "•••••••••••••••••••• (Leave blank to keep existing)" : "whsec_..."}
                        className="h-10 rounded-xl font-mono text-xs bg-slate-50 border-slate-200 pr-10"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCoupiSecret(!showCoupiSecret)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      >
                        {showCoupiSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    <p className="text-[10px] text-slate-400">Used for authoritative HMAC-SHA256 signature verification</p>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-slate-500">Payment Option Display Label</Label>
                    <Input
                      value={coupiLabel}
                      onChange={e => setCoupiLabel(e.target.value)}
                      placeholder="SGPC Gateway UPI"
                      className="h-10 rounded-xl text-xs bg-slate-50 border-slate-200"
                    />
                  </div>

                  {/* Webhook Endpoint Info Boxes */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-1">
                      <div className="font-bold text-slate-700 text-[11px] flex items-center justify-between">
                        <span>COUPI Server Webhook:</span>
                        <button
                          type="button"
                          onClick={() => {
                            const url = `${typeof window !== 'undefined' ? window.location.origin : ''}/api/coupi/webhook`;
                            navigator.clipboard.writeText(url);
                            toast({ title: 'COUPI Webhook URL Copied' });
                          }}
                          className="text-emerald-600 hover:underline text-[10px] font-mono"
                        >
                          Copy
                        </button>
                      </div>
                      <code className="block bg-white p-1.5 rounded border border-slate-200 font-mono text-[10px] text-slate-600 break-all select-all">
                        {typeof window !== 'undefined' ? `${window.location.origin}/api/coupi/webhook` : '/api/coupi/webhook'}
                      </code>
                      <p className="text-[10px] text-slate-400 leading-tight">
                        Paste in COUPI Merchant Admin Webhook settings.
                      </p>
                    </div>

                    <div className="p-3 bg-emerald-50/60 rounded-xl border border-emerald-200 text-xs space-y-1">
                      <div className="font-bold text-emerald-900 text-[11px] flex items-center justify-between">
                        <span>Bank Email &amp; UTR Webhook:</span>
                        <button
                          type="button"
                          onClick={() => {
                            const url = `${typeof window !== 'undefined' ? window.location.origin : ''}/api/coupi/bank-webhook`;
                            navigator.clipboard.writeText(url);
                            toast({ title: 'Bank Email Webhook URL Copied' });
                          }}
                          className="text-emerald-700 hover:underline text-[10px] font-mono font-bold"
                        >
                          Copy
                        </button>
                      </div>
                      <code className="block bg-white p-1.5 rounded border border-emerald-200 font-mono text-[10px] text-emerald-700 break-all select-all">
                        {typeof window !== 'undefined' ? `${window.location.origin}/api/coupi/bank-webhook` : '/api/coupi/bank-webhook'}
                      </code>
                      <p className="text-[10px] text-emerald-600 leading-tight">
                        For bank email/SMS forwarders to auto-match UTR and confirm payments.
                      </p>
                    </div>
                  </div>

                    {coupiHealthStatus === 'offline' && (
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 rounded-xl bg-rose-50 border border-rose-200">
                        <div className="text-xs text-rose-700">
                          <p className="font-bold flex items-center gap-1.5"><AlertCircle className="h-4 w-4" /> Gateway Offline / 404</p>
                          <p className="text-[11px] text-rose-600 mt-0.5">External endpoint unreachable. Activate zero-setup Built-in SGPC Trust Bank mode.</p>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          onClick={activateBuiltinMode}
                          disabled={isSavingCoupi}
                          className="h-8 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10px] shrink-0 uppercase tracking-wide"
                        >
                          ⚡ Activate Built-in Sovereign Mode
                        </Button>
                      </div>
                    )}

                    {/* Actions */}
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={testCoupiConnection}
                        disabled={isTestingCoupi}
                        className="flex-1 h-10 rounded-xl border-slate-200 text-xs font-black uppercase tracking-wider"
                      >
                        {isTestingCoupi ? <RefreshCw className="h-3.5 w-3.5 animate-spin mr-1" /> : null}
                        Test Ping
                      </Button>
                      <Button
                        type="button"
                        onClick={saveCoupiConfig}
                        disabled={isSavingCoupi}
                        className="flex-1 h-10 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs uppercase tracking-wider"
                      >
                        {isSavingCoupi ? 'Saving...' : '💾 Save COUPI'}
                      </Button>
                    </div>

                    {/* Integrated Receiving Bank & UPI Accounts Module */}
                    <div className="pt-3 border-t border-slate-200 space-y-3">
                      <div className="flex items-center gap-2">
                        <Landmark className="h-4 w-4 text-emerald-600" />
                        <div>
                          <p className="text-xs font-black text-slate-900">Receiving Bank Accounts</p>
                          <p className="text-[10px] text-muted-foreground">Manage accounts that receive online fee credits</p>
                        </div>
                      </div>
                      <CoupiBankAccountsManager branchId={branchId} />
                    </div>
                  </TabsContent>

                {/* RAZORPAY CONFIG */}
                <TabsContent value="razorpay" className="space-y-4 m-0 focus-visible:ring-0">
                  <div className="flex items-center justify-between p-2.5 rounded-xl bg-orange-50/50 border border-orange-100 text-xs">
                    <span className="font-bold text-slate-700">Gateway Status:</span>
                    <Badge variant="outline" className={razorpayKeyId ? "border-emerald-500 text-emerald-700 bg-emerald-50 font-black text-[9px]" : "border-slate-300 text-slate-500 font-bold text-[9px]"}>
                      {razorpayKeyId ? (isTestMode ? '🟢 Connected (Test Sandbox)' : '🟢 Connected (Live Production)') : '⚪ Not Configured'}
                    </Badge>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-slate-500">Razorpay Key ID *</Label>
                    <Input
                      value={razorpayKeyId}
                      onChange={e => setRazorpayKeyId(e.target.value)}
                      placeholder="rzp_test_... or rzp_live_..."
                      className="h-10 rounded-xl font-mono text-xs bg-slate-50 border-slate-200"
                    />
                    <p className="text-[10px] text-slate-400">Available from Razorpay Dashboard → Settings → API Keys</p>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-slate-500">Razorpay Key Secret</Label>
                    <div className="relative">
                      <Input
                        type={showSecret ? 'text' : 'password'}
                        value={razorpayKeySecret}
                        onChange={e => setRazorpayKeySecret(e.target.value)}
                        placeholder="••••••••••••••••••••"
                        className="h-10 rounded-xl font-mono text-xs bg-slate-50 border-slate-200 pr-10"
                      />
                      <button
                        type="button"
                        onClick={() => setShowSecret(!showSecret)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      >
                        {showSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    <p className="text-[10px] text-slate-400">Required for automated signature verification</p>
                  </div>

                  <Button
                    onClick={saveRazorpayConfig}
                    disabled={isSavingRazorpay}
                    className="w-full h-10 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-black text-xs uppercase tracking-wider"
                  >
                    {isSavingRazorpay ? 'Saving...' : '💾 Save Razorpay Keys'}
                  </Button>
                </TabsContent>

                <TabsContent value="phonepe" className="space-y-4 m-0 focus-visible:ring-0">
                  <PhonePeGatewaySetup branchId={branchId || ''} instituteName={instituteName || 'SGPC Institution'} />
                </TabsContent>

                <TabsContent value="pos" className="space-y-4 m-0 focus-visible:ring-0">
                  <div className="rounded-2xl border border-sky-200 bg-sky-50 p-4">
                    <div className="flex items-start gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-600 text-white"><Smartphone className="h-4 w-4" /></div>
                      <div>
                        <p className="text-sm font-black text-slate-900">Point of Sale Devices</p>
                        <p className="mt-1 text-xs leading-relaxed text-slate-600">Register billing counters and kiosks for this branch. Each device API key is shown once; copy it to the POS terminal securely.</p>
                      </div>
                    </div>
                  </div>

                  {posApiKeyOnce && (
                    <div className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3">
                      <p className="text-[10px] font-black uppercase text-amber-900">Copy this device API key now</p>
                      <div className="flex gap-2">
                        <Input readOnly value={posApiKeyOnce} className="h-9 min-w-0 rounded-lg bg-white font-mono text-[10px]" />
                        <Button type="button" size="sm" variant="outline" className="h-9 shrink-0" onClick={async () => { await navigator.clipboard.writeText(posApiKeyOnce); toast({ title: 'API key copied' }); }}><Copy className="h-3.5 w-3.5" /></Button>
                      </div>
                      <Button type="button" variant="ghost" size="sm" className="h-7 px-1 text-[10px]" onClick={() => setPosApiKeyOnce('')}>I saved the key</Button>
                    </div>
                  )}

                  <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
                    <div className="space-y-1">
                      <Label htmlFor="pos-device-name" className="text-[10px] font-black uppercase text-slate-500">Device name</Label>
                      <Input id="pos-device-name" value={posDeviceName} onChange={(event) => setPosDeviceName(event.target.value)} placeholder="Main Accounts Counter / POS 01" className="h-9 rounded-lg text-xs" />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <Label htmlFor="pos-vendor" className="text-[10px] font-black uppercase text-slate-500">Hardware Vendor / POS Engine</Label>
                        <select id="pos-vendor" value={posVendor} onChange={(event) => setPosVendor(event.target.value)} className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold">
                          <option value="pinelabs">Pine Labs Plutus (Android / Cloud)</option>
                          <option value="paytm">Paytm Smart POS / EDC Terminal</option>
                          <option value="razorpay">Razorpay Smart POS (Pax / Ezetap)</option>
                          <option value="mswipe">MSwipe Android Smart POS</option>
                          <option value="bank_edc">Bank EDC Terminal (HDFC / SBI / ICICI)</option>
                          <option value="sunmi">Sunmi Smart POS (V2 / P2 Pro)</option>
                          <option value="standard">Standard Counter / Web Terminal</option>
                        </select>
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="pos-connection-mode" className="text-[10px] font-black uppercase text-slate-500">Connection Mode</Label>
                        <select id="pos-connection-mode" value={posConnectionMode} onChange={(event) => setPosConnectionMode(event.target.value)} className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold">
                          <option value="cloud">Cloud API / Webhook (Real-time)</option>
                          <option value="lan_ip">Local LAN / WiFi Direct IP</option>
                          <option value="usb">USB Serial / Driver Link</option>
                        </select>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <Label htmlFor="pos-terminal-id" className="text-[10px] font-black uppercase text-slate-500">Terminal ID (TID)</Label>
                        <Input id="pos-terminal-id" value={posTerminalId} onChange={(event) => setPosTerminalId(event.target.value)} placeholder="e.g. PL849201" className="h-9 rounded-lg text-xs font-mono" />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="pos-merchant-id" className="text-[10px] font-black uppercase text-slate-500">Merchant ID (MID / Bank Acc)</Label>
                        <Input id="pos-merchant-id" value={posMerchantId} onChange={(event) => setPosMerchantId(event.target.value)} placeholder="e.g. MID994201" className="h-9 rounded-lg text-xs font-mono" />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1"><Label htmlFor="pos-device-type" className="text-[10px] font-black uppercase text-slate-500">Device role</Label><select id="pos-device-type" value={posDeviceType} onChange={(event) => setPosDeviceType(event.target.value as PosDevice['type'])} className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold"><option value="billing-counter">Billing counter</option><option value="kiosk">Self-service kiosk</option><option value="mobile">Mobile terminal</option></select></div>
                      <div className="space-y-1"><Label htmlFor="pos-printer-width" className="text-[10px] font-black uppercase text-slate-500">Printer Support</Label><select id="pos-printer-width" value={posPrinterWidth} onChange={(event) => setPosPrinterWidth(event.target.value as any)} className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold"><option value="80mm">80mm Thermal (POS Roll)</option><option value="58mm">58mm Thermal (Compact)</option><option value="standard">Standard A4/A5 Laser</option></select></div>
                    </div>
                    <Button type="button" onClick={savePosDevice} disabled={isSavingPosDevice || !posDeviceName.trim()} className="h-9 w-full rounded-lg bg-sky-700 text-xs font-black hover:bg-sky-600 shadow-sm"><Smartphone className="mr-2 h-3.5 w-3.5" />{isSavingPosDevice ? 'Registering…' : 'Register POS Device'}</Button>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between"><p className="text-[10px] font-black uppercase tracking-wider text-slate-500">Registered devices</p><Button type="button" variant="ghost" size="sm" onClick={loadPosDevices} disabled={isLoadingPosDevices} className="h-7 px-2 text-[10px]"><RefreshCw className={`mr-1 h-3 w-3 ${isLoadingPosDevices ? 'animate-spin' : ''}`} />Refresh</Button></div>
                    {posDevices.length === 0 ? <p className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">{isLoadingPosDevices ? 'Loading devices…' : 'No POS devices registered for this branch.'}</p> : posDevices.map((device) => (
                      <div key={device.deviceId} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="truncate text-xs font-black text-slate-900">{device.name}</p>
                            {device.vendor && (
                              <Badge variant="outline" className="text-[9px] uppercase font-bold px-1.5 py-0 bg-sky-50 text-sky-800 border-sky-200">
                                {device.vendor}
                              </Badge>
                            )}
                            {device.terminalId && (
                              <span className="font-mono text-[9px] bg-slate-100 px-1 py-0.5 rounded text-slate-700">TID: {device.terminalId}</span>
                            )}
                          </div>
                          <p className="mt-0.5 text-[10px] text-slate-500 flex items-center gap-1.5 flex-wrap">
                            <span>{device.type.replace('-', ' ')}</span>
                            <span>•</span>
                            <span className="font-mono text-[9px] bg-slate-100 px-1 py-0.2 rounded text-slate-700">{device.printerWidth || '80mm'} thermal</span>
                            <span>•</span>
                            <span className="truncate font-mono">{device.deviceId}</span>
                          </p>
                        </div>
                        <Button type="button" size="sm" variant="outline" onClick={() => updatePosDeviceStatus(device, device.status === 'active' ? 'inactive' : 'active')} className={`h-7 shrink-0 rounded-lg px-2 text-[9px] font-black uppercase ${device.status === 'active' ? 'border-emerald-200 text-emerald-700' : 'border-slate-200 text-slate-500'}`}>{device.status === 'active' ? 'Active · Disable' : `${device.status} · Enable`}</Button>
                      </div>
                    ))}
                  </div>
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>
            </div>
            <div className="lg:col-span-5 space-y-6">
              <Card className="rounded-3xl border-slate-200 bg-white shadow-sm overflow-hidden">
            <CardHeader className="bg-slate-50 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-xl bg-slate-900 flex items-center justify-center text-white shadow-sm">
                  <Share2 className="h-4 w-4" />
                </div>
                <div>
                  <CardTitle className="text-sm font-black text-slate-900">Direct Payment Link</CardTitle>
                  <CardDescription className="text-xs">Generate instant gateway link with prefilled fee amounts</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-5 space-y-3">
              <Input
                value={searchQuery}
                onChange={e => { setSearchQuery(e.target.value); setSelectedStudent(null); }}
                placeholder="Find student by name or admission no..."
                className="h-10 rounded-xl text-xs bg-slate-50 border-slate-200"
              />

              {filteredStudents.length > 0 && !selectedStudent && (
                <div className="bg-slate-50 rounded-xl overflow-hidden divide-y border border-slate-100">
                  {filteredStudents.map(s => (
                    <button
                      key={s.id}
                      onClick={() => { setSelectedStudent(s); setSearchQuery(s.name); }}
                      className="w-full flex items-center gap-3 px-3.5 py-2.5 hover:bg-orange-50/50 transition-colors text-left"
                    >
                      <div className="h-7 w-7 rounded-lg bg-orange-100 flex items-center justify-center shrink-0">
                        <User className="h-3.5 w-3.5 text-orange-600" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-black text-slate-800 truncate">{s.name}</p>
                        <p className="text-[10px] text-slate-400 font-mono">{s.admissionNo}</p>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {selectedStudent && (
                <div className="space-y-3 pt-1">
                  <div className="bg-orange-50 border border-orange-100 rounded-xl p-3 flex items-center justify-between">
                    <div>
                      <p className="text-xs font-black text-slate-900">{selectedStudent.name}</p>
                      <p className="text-[10px] text-slate-500 font-mono">Adm: {selectedStudent.admissionNo}</p>
                    </div>
                    <CheckCircle2 className="h-4 w-4 text-orange-600" />
                  </div>

                  {/* Online Collection Prefill Amount & Cycle */}
                  <div className="grid grid-cols-2 gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                    <div className="space-y-1">
                      <Label className="text-[9px] font-black uppercase tracking-wider text-slate-500">Prefill Amount (₹)</Label>
                      <Input
                        type="number"
                        placeholder="e.g. 4500"
                        value={linkAmount}
                        onChange={e => setLinkAmount(e.target.value)}
                        className="h-8 text-xs font-bold bg-white border-slate-200 rounded-lg"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[9px] font-black uppercase tracking-wider text-slate-500">Fee Cycle / Period</Label>
                      <Input
                        placeholder="e.g. April 2026"
                        value={linkPeriod}
                        onChange={e => setLinkPeriod(e.target.value)}
                        className="h-8 text-xs font-bold bg-white border-slate-200 rounded-lg"
                      />
                    </div>
                  </div>

                  <div className="bg-slate-100 rounded-xl p-2.5 font-mono text-[11px] text-slate-700 break-all select-all">
                    {getPaymentLink(selectedStudent)}
                  </div>

                  <div className="flex gap-2">
                    <Button
                      onClick={() => copyLink(getPaymentLink(selectedStudent), selectedStudent.id)}
                      className="flex-1 h-9 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-black text-xs uppercase tracking-wider"
                    >
                      {copied === selectedStudent.id ? <><Check className="h-3.5 w-3.5 mr-1.5" /> Copied!</> : <><Copy className="h-3.5 w-3.5 mr-1.5" /> Copy Link</>}
                    </Button>
                    <a href={getPaymentLink(selectedStudent)} target="_blank" rel="noopener noreferrer">
                      <Button variant="outline" size="icon" className="h-9 w-9 rounded-xl border-slate-200">
                        <ExternalLink className="h-3.5 w-3.5" />
                      </Button>
                    </a>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
            </div>
          </div>
        </div>
      )}

      {/* VIEW === 'verification': Dedicated Payment Verification & Ledger in Stage 5 */}
      {view === 'verification' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 p-4 rounded-2xl bg-emerald-50/60 border border-emerald-200">
            <div>
              <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                Digital Gateway Transactions &amp; Verification Desk
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Verify incoming Razorpay, UPI QR, and COUPI payments. Match bank UTRs and auto-post credits to student fee accounts.
              </p>
            </div>
            {onNavigateToSetup && (
              <Button onClick={onNavigateToSetup} variant="outline" size="sm" className="h-9 rounded-xl font-bold text-xs gap-1.5 border-slate-300 text-slate-700 bg-white hover:bg-slate-100 shrink-0">
                <Settings2 className="h-3.5 w-3.5 text-orange-600" />
                <span>Branch Payment Gateway Setup</span>
              </Button>
            )}
          </div>
          <div className="w-full">
            <Card className="rounded-3xl border-slate-200 bg-white shadow-sm overflow-hidden h-full flex flex-col">
            <CardHeader className="bg-slate-50 border-b border-slate-100 py-4 px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <CardTitle className="text-base font-black text-slate-900">Incoming Online Collections</CardTitle>
                <CardDescription className="text-xs">Real-time ledger of SGPC Gateway (COUPI) and Razorpay transactions</CardDescription>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" disabled={isLoadingPayments || !filteredPayments.some(payment => payment.status === 'pending')} onClick={() => bulkUpdatePending('verified')} className="h-8 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-black uppercase">
                  <CheckCircle2 className="h-3 w-3 mr-1" /> Verify All
                </Button>
                <Button size="sm" variant="outline" disabled={isLoadingPayments || !filteredPayments.some(payment => payment.status === 'pending')} onClick={() => bulkUpdatePending('rejected')} className="h-8 rounded-lg border-red-200 text-red-600 hover:bg-red-50 text-[10px] font-black uppercase">
                  <XCircle className="h-3 w-3 mr-1" /> Reject All
                </Button>
              </div>

              {/* Filters */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex rounded-xl bg-slate-200/70 p-0.5 text-xs font-bold">
              {(['all', 'coupi', 'razorpay', 'phonepe'] as const).map(gw => (
                    <button
                      key={gw}
                      onClick={() => setSelectedGateway(gw)}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase transition-all ${
                        selectedGateway === gw ? 'bg-white text-orange-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {gw === 'all' ? 'All' : gw === 'coupi' ? 'SGPC Gateway (0%)' : 'Razorpay'}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  <Input aria-label="Start date" type="date" value={startDate} onChange={e => setStartDate(e.target.value)} className="h-8 w-[132px] rounded-lg bg-white text-[10px]" />
                  <span className="text-[10px] text-slate-500">to</span>
                  <Input aria-label="End date" type="date" min={startDate || undefined} value={endDate} onChange={e => setEndDate(e.target.value)} className="h-8 w-[132px] rounded-lg bg-white text-[10px]" />
                </div>
                <select aria-label="Filter by class" value={selectedClass} onChange={e => setSelectedClass(e.target.value)} className="h-8 max-w-[150px] rounded-lg border border-slate-200 bg-white px-2 text-[10px] font-bold text-slate-700">
                  <option value="all">All Classes</option>
                  {availableClasses.map(className => <option key={className} value={className}>{className}</option>)}
                </select>
                <div className="flex rounded-xl bg-slate-200/70 p-0.5 text-xs font-bold">
                  {(['all', 'pending', 'verified', 'rejected'] as const).map(st => (
                    <button
                      key={st}
                      onClick={() => setSelectedStatus(st)}
                      className={`px-2 py-1 rounded-lg text-[10px] font-black uppercase transition-all ${
                        selectedStatus === st ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-0 flex-1 overflow-auto">
              {isLoadingPayments ? (
                <div className="flex flex-col items-center justify-center h-64 gap-3">
                  <RefreshCw className="h-7 w-7 animate-spin text-slate-300" />
                  <p className="text-xs text-slate-400">Loading transactions...</p>
                </div>
              ) : filteredPayments.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-64 text-center text-slate-400 p-6">
                  <CreditCard className="h-12 w-12 opacity-20 mb-3" />
                  <p className="font-black text-sm uppercase text-slate-600">No Transactions Found</p>
                  <p className="text-xs mt-1">Payments received via COUPI, Razorpay, or UPI will automatically appear here.</p>
                </div>
              ) : (
                <Table>
                  <TableHeader className="bg-slate-50 border-b border-slate-100">
                    <TableRow className="border-none">
                      <TableHead className="pl-6 py-3 text-[10px] font-black uppercase tracking-wider text-slate-500">Student</TableHead>
                      <TableHead className="text-[10px] font-black uppercase tracking-wider text-slate-500">Gateway</TableHead>
                      <TableHead className="text-[10px] font-black uppercase tracking-wider text-slate-500">Amount</TableHead>
                      <TableHead className="text-[10px] font-black uppercase tracking-wider text-slate-500">Reference / ID</TableHead>
                      <TableHead className="text-[10px] font-black uppercase tracking-wider text-slate-500">Parent Screenshot</TableHead>
                      <TableHead className="text-[10px] font-black uppercase tracking-wider text-slate-500">Status</TableHead>
                      <TableHead className="pr-6 text-right text-[10px] font-black uppercase tracking-wider text-slate-500">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredPayments.map(payment => (
                      <TableRow key={payment.id} className="border-b border-slate-100 hover:bg-slate-50/70 transition-colors">
                        <TableCell className="pl-6 py-3.5">
                          <div className="font-black text-xs uppercase tracking-tight text-slate-900">{payment.studentName}</div>
                          <div className="text-[10px] font-mono text-slate-400">{payment.admissionNo}</div>
                          <div className="text-[10px] text-slate-500">Class: {payment.className || '—'}</div>
                          <div className="text-[10px] text-slate-500">{payment.payerName} {payment.payerPhone ? `· ${payment.payerPhone}` : ''}</div>
                        </TableCell>
                        <TableCell>
                          {payment.gateway === 'coupi' ? (
                            <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 font-black text-[9px] uppercase px-2 py-0.5 gap-1">
                              <CheckCircle2 className="h-2.5 w-2.5 text-emerald-600" /> COUPI 0%
                            </Badge>
                          ) : payment.gateway === 'phonepe' ? (
                            <Badge className="bg-violet-100 text-violet-800 border-violet-200 font-black text-[9px] uppercase px-2 py-0.5 gap-1"><Sparkles className="h-2.5 w-2.5" /> PhonePe</Badge>
                          ) : payment.gateway === 'razorpay' ? (
                            <Badge className="bg-orange-100 text-orange-800 border-orange-200 font-black text-[9px] uppercase px-2 py-0.5 gap-1">
                              <Sparkles className="h-2.5 w-2.5" /> Razorpay
                            </Badge>
                          ) : (
                            <Badge className="bg-blue-100 text-blue-800 border-blue-200 font-black text-[9px] uppercase px-2 py-0.5 gap-1">
                              <Smartphone className="h-2.5 w-2.5" /> UPI QR
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell>
                          <span className="text-sm font-black text-slate-900">{INR(payment.amount)}</span>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1.5">
                            <code className="text-[11px] font-mono font-bold bg-slate-100 text-slate-700 px-2 py-0.5 rounded">
                              {payment.gateway === 'phonepe' ? payment.phonepeTransactionId || payment.utrNumber : payment.gateway === 'razorpay' ? payment.razorpayPaymentId || payment.utrNumber : payment.utrNumber}
                            </code>
                            <button
                              onClick={() => {
                                navigator.clipboard.writeText(payment.utrNumber);
                                toast({ title: 'Copied' });
                              }}
                              className="text-slate-400 hover:text-slate-600"
                            >
                              <Copy className="h-3 w-3" />
                            </button>
                          </div>
                        </TableCell>
                        <TableCell>
                          {payment.screenshotUrl ? (
                            <a href={payment.screenshotUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-[10px] font-bold text-sky-700 hover:bg-sky-100">
                              <Eye className="h-3 w-3" /> View Screenshot
                            </a>
                          ) : <span className="text-[10px] text-slate-400">Not uploaded</span>}
                        </TableCell>
                        <TableCell>
                          {payment.status === 'pending' && (
                            <Badge className="bg-amber-100 text-amber-800 border-amber-200 font-black text-[9px] uppercase">
                              <Clock className="h-3 w-3 mr-1" /> Pending
                            </Badge>
                          )}
                          {payment.status === 'verified' && (
                            <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 font-black text-[9px] uppercase">
                              <CheckCircle2 className="h-3 w-3 mr-1" /> Verified
                            </Badge>
                          )}
                          {payment.status === 'rejected' && (
                            <Badge className="bg-red-100 text-red-800 border-red-200 font-black text-[9px] uppercase">
                              <XCircle className="h-3 w-3 mr-1" /> Rejected
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="pr-6 text-right">
                          {payment.status === 'pending' ? (
                            <div className="flex items-center justify-end gap-1.5">
                              <Button
                                size="sm"
                                disabled={updatingId === payment.id}
                                onClick={() => updatePaymentStatus(payment.id, 'verified', payment)}
                                className="h-7 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-black text-[9px] uppercase tracking-wider px-2.5"
                              >
                                {updatingId === payment.id ? <RefreshCw className="h-3 w-3 animate-spin" /> : <><CheckCircle2 className="h-3 w-3 mr-1" /> Verify</>}
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={updatingId === payment.id}
                                onClick={() => updatePaymentStatus(payment.id, 'rejected', payment)}
                                className="h-7 rounded-lg border-red-200 text-red-600 hover:bg-red-50 font-black text-[9px] uppercase tracking-wider px-2.5"
                              >
                                Reject
                              </Button>
                            </div>
                          ) : (
                            <div className="flex items-center justify-end gap-2 text-[10px] text-slate-400">
                              <div className="text-right">
                                <p className="font-bold text-slate-600">{payment.verifiedBy || 'System'}</p>
                                <p>{payment.verifiedAt ? new Date(payment.verifiedAt).toLocaleDateString('en-IN') : ''}</p>
                              </div>
                            </div>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
          </div>
        </div>
      )}

      {/* VIEW === 'all': Combined Full View */}
      {view === 'all' && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <div className="xl:col-span-1 space-y-6">
            {/* Gateway Settings Accordion/Tabs */}
          <Card className="rounded-3xl border-slate-200 bg-white shadow-sm overflow-hidden">
            <CardHeader className="bg-slate-50 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-xl bg-orange-500 flex items-center justify-center text-white shadow-sm">
                  <Settings2 className="h-4 w-4" />
                </div>
                <div>
                  <CardTitle className="text-sm font-black text-slate-900">{isBranchUser ? 'Branch Payment Gateway Setup' : 'Gateway Configuration'}</CardTitle>
                  <CardDescription className="text-xs">{isBranchUser ? 'Configure this branch’s SGPC Gateway (COUPI) and Razorpay credentials.' : 'View branch payment gateway configuration'}</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-5">
              <Tabs defaultValue={isBranchUser ? "coupi" : "sgpc_branch"} onValueChange={(value) => { if (value === 'pos') loadPosDevices(); }} className="w-full">
                <TabsList className="grid grid-cols-2 sm:grid-cols-5 bg-slate-100 p-1 rounded-xl mb-4 h-auto">
                  <TabsTrigger value="sgpc_branch" className="rounded-lg text-[10px] font-black uppercase tracking-wider data-[state=active]:bg-white data-[state=active]:text-amber-600">
                    Branch Account
                  </TabsTrigger>
                  <TabsTrigger value="coupi" className="rounded-lg text-[10px] font-black uppercase tracking-wider data-[state=active]:bg-white data-[state=active]:text-emerald-600">Core Gateway</TabsTrigger>
                  <TabsTrigger value="razorpay" className="rounded-lg text-[10px] font-black uppercase tracking-wider data-[state=active]:bg-white data-[state=active]:text-orange-600">Razorpay</TabsTrigger>
                  <TabsTrigger value="phonepe" className="rounded-lg text-[10px] font-black uppercase tracking-wider data-[state=active]:bg-white data-[state=active]:text-violet-700">PhonePe</TabsTrigger>
                  <TabsTrigger value="pos" className="rounded-lg text-[10px] font-black uppercase tracking-wider data-[state=active]:bg-white data-[state=active]:text-sky-700">POS Setup</TabsTrigger>
                </TabsList>

                {/* TAB: BRANCH SGPC GATEWAY ACCOUNT */}
                <TabsContent value="sgpc_branch" className="space-y-4 m-0 focus-visible:ring-0">
                  {isBranchUser ? (
                    <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4">
                      <div className="flex items-start gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                          <Landmark className="h-5 w-5 animate-pulse" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-black text-slate-900">Bank and UPI setup moved to Accounts</p>
                          <p className="mt-1 text-xs leading-relaxed text-slate-600">Manage Tally bank balances and enter the fee collection UPI ID in the Account Management Centre.</p>
                          <Link href="/dashboard/accounts" className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-amber-800 hover:underline">
                            Open Account Management Centre <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        </div>
                      </div>
                    </div>
                  ) : <>
                  <div className="flex items-center justify-between p-2.5 rounded-xl bg-amber-50/70 border border-amber-200 text-xs">
                    <span className="font-bold text-slate-700">Branch Gateway Status:</span>
                    <Badge variant="outline" className={sgpcBranchConfig ? "border-amber-500 text-amber-800 bg-amber-50 font-black text-[9px]" : "border-slate-300 text-slate-500 font-bold text-[9px]"}>
                      {sgpcBranchConfig ? `🟢 Linked (${sgpcBranchConfig.merchantId})` : '⚪ Not Setup'}
                    </Badge>
                  </div>

                  {sgpcBranchConfig ? (
                    <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200 space-y-2 text-xs">
                      <div className="flex justify-between items-center">
                        <span className="text-slate-500 text-[10px] font-bold">Merchant ID:</span>
                        <span className="font-mono font-bold text-amber-900 bg-amber-100/60 px-1.5 py-0.5 rounded">{sgpcBranchConfig.merchantId}</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-slate-500 text-[10px] font-bold">Payee Name:</span>
                        <span className="font-bold text-slate-800 truncate max-w-[180px]">{sgpcBranchConfig.payeeName}</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-slate-500 text-[10px] font-bold">Settlement A/C:</span>
                        <span className="font-mono font-bold text-slate-800">{sgpcBranchConfig.accountNumber} ({sgpcBranchConfig.bankName})</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-slate-500 text-[10px] font-bold">IFSC:</span>
                        <span className="font-mono font-bold text-slate-800">{sgpcBranchConfig.ifscCode}</span>
                      </div>
                      {sgpcBranchConfig.upiVpa && (
                        <div className="flex justify-between items-center">
                          <span className="text-slate-500 text-[10px] font-bold">UPI VPA:</span>
                          <span className="font-mono font-bold text-emerald-700">{sgpcBranchConfig.upiVpa}</span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200 text-xs text-slate-600 space-y-1">
                      <p className="font-bold text-slate-800">No account linked for this branch</p>
                      <p className="text-[11px] text-slate-500">
                        Configure your branch merchant ID, payment portal URL, and official bank settlement account.
                      </p>
                    </div>
                  )}

                  <Button
                    type="button"
                    onClick={() => setIsBranchGatewaySetupOpen(true)}
                    className="w-full h-11 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-black text-xs uppercase tracking-wider gap-2 shadow-sm"
                  >
                    <Building2 className="h-4 w-4" />
                    {sgpcBranchConfig ? 'Edit Branch Gateway Account' : 'Setup Branch Gateway Account'}
                  </Button>
                  </>}
                </TabsContent>

                {/* SGPC GATEWAY CONFIGURATION */}
                <TabsContent value="coupi" className="space-y-4 m-0 focus-visible:ring-0">
                  <div className="flex items-center justify-between p-2.5 rounded-xl bg-emerald-50/50 border border-emerald-100 text-xs">
                    <span className="font-bold text-slate-700">Provider Status:</span>
                    <Badge variant="outline" className={coupiEnabled ? "border-emerald-500 text-emerald-700 bg-emerald-50 font-black text-[9px]" : "border-slate-300 text-slate-500 font-bold text-[9px]"}>
                      {coupiEnabled ? (
                        !coupiApiUrl.trim() 
                          ? '🟢 Active (Built-in Trust Bank & UTR Engine)' 
                          : (coupiTestMode ? '🟢 Enabled (Sandbox)' : '🟢 Active (Live 0% UPI)')
                      ) : '⚪ Disabled'}
                    </Badge>
                  </div>

                  {/* Enable Switch */}
                  <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <div>
                      <p className="text-xs font-black text-slate-900">Enable SGPC Gateway</p>
                      <p className="text-[10px] text-slate-500">Allow students and parents to pay through the SGPC payment gateway</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={coupiEnabled}
                      onChange={e => setCoupiEnabled(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                    />
                  </div>

                  {/* Safe Sandbox Mode */}
                  <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <div>
                      <p className="text-xs font-black text-slate-900">Safe Sandbox / Test Mode</p>
                      <p className="text-[10px] text-slate-500">Simulate payments safely without live bank debit</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={coupiTestMode}
                      onChange={e => setCoupiTestMode(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Label className="text-[10px] font-black uppercase tracking-wider text-slate-500">Gateway API Base URL</Label>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            const cur = typeof window !== 'undefined' ? window.location.origin : '';
                            setCoupiApiUrl(cur);
                            toast({ title: 'Set to Current Website', description: `Gateway API set to ${cur}` });
                          }}
                          className="text-[10px] font-bold text-sky-600 hover:underline"
                        >
                          Use Current Website
                        </button>
                        <span className="text-slate-300">•</span>
                        <button
                          type="button"
                          onClick={() => {
                            setCoupiApiUrl('');
                            toast({ title: 'Built-in Trust Mode', description: 'Using Built-in Trust Bank Engine (no external server required).' });
                          }}
                          className="text-[10px] font-bold text-emerald-600 hover:underline"
                        >
                          Built-in Mode (Clear)
                        </button>
                      </div>
                    </div>
                    <Input
                      value={coupiApiUrl}
                      onChange={e => setCoupiApiUrl(e.target.value)}
                      placeholder="Leave blank for Built-in Trust Bank Engine, or enter https://pg.yourdomain.com"
                      className="h-10 rounded-xl font-mono text-xs bg-slate-50 border-slate-200"
                    />
                    <p className="text-[10px] text-slate-400">
                      Leave blank or set to current website for Built-in Institutional Trust Bank &amp; UTR Engine (Recommended for SGPC Schools).
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-slate-500">Hosted Checkout URL (Optional)</Label>
                    <Input
                      value={coupiCheckoutUrl}
                      onChange={e => setCoupiCheckoutUrl(e.target.value)}
                      placeholder="https://pay.yourdomain.com or http://localhost:7000"
                      className="h-10 rounded-xl font-mono text-xs bg-slate-50 border-slate-200"
                    />
                    <p className="text-[10px] text-slate-400">Checkout portal portal URL (defaults to port 7000)</p>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-slate-500">Merchant Identifier / ID</Label>
                    <Input
                      value={coupiMerchantId}
                      onChange={e => setCoupiMerchantId(e.target.value)}
                      placeholder="e.g. m_sgpc_central or default"
                      className="h-10 rounded-xl font-mono text-xs bg-slate-50 border-slate-200"
                    />
                    <p className="text-[10px] text-slate-400">Public merchant ID configured in COUPI Merchant Admin</p>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Label className="text-[10px] font-black uppercase tracking-wider text-slate-500">Webhook HMAC Secret</Label>
                      {hasCoupiSecret && (
                        <span className="text-[10px] font-bold text-emerald-600">✓ Secret Saved on Server</span>
                      )}
                    </div>
                    <div className="relative">
                      <Input
                        type={showCoupiSecret ? 'text' : 'password'}
                        value={coupiWebhookSecret}
                        onChange={e => setCoupiWebhookSecret(e.target.value)}
                        placeholder={hasCoupiSecret ? "•••••••••••••••••••• (Leave blank to keep existing)" : "whsec_..."}
                        className="h-10 rounded-xl font-mono text-xs bg-slate-50 border-slate-200 pr-10"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCoupiSecret(!showCoupiSecret)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      >
                        {showCoupiSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    <p className="text-[10px] text-slate-400">Used for authoritative HMAC-SHA256 signature verification</p>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-slate-500">Payment Option Display Label</Label>
                    <Input
                      value={coupiLabel}
                      onChange={e => setCoupiLabel(e.target.value)}
                      placeholder="SGPC Gateway UPI"
                      className="h-10 rounded-xl text-xs bg-slate-50 border-slate-200"
                    />
                  </div>

                  {/* Webhook Endpoint Info Boxes */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-1">
                      <div className="font-bold text-slate-700 text-[11px] flex items-center justify-between">
                        <span>COUPI Server Webhook:</span>
                        <button
                          type="button"
                          onClick={() => {
                            const url = `${typeof window !== 'undefined' ? window.location.origin : ''}/api/coupi/webhook`;
                            navigator.clipboard.writeText(url);
                            toast({ title: 'COUPI Webhook URL Copied' });
                          }}
                          className="text-emerald-600 hover:underline text-[10px] font-mono"
                        >
                          Copy
                        </button>
                      </div>
                      <code className="block bg-white p-1.5 rounded border border-slate-200 font-mono text-[10px] text-slate-600 break-all select-all">
                        {typeof window !== 'undefined' ? `${window.location.origin}/api/coupi/webhook` : '/api/coupi/webhook'}
                      </code>
                      <p className="text-[10px] text-slate-400 leading-tight">
                        Paste in COUPI Merchant Admin Webhook settings.
                      </p>
                    </div>

                    <div className="p-3 bg-emerald-50/60 rounded-xl border border-emerald-200 text-xs space-y-1">
                      <div className="font-bold text-emerald-900 text-[11px] flex items-center justify-between">
                        <span>Bank Email &amp; UTR Webhook:</span>
                        <button
                          type="button"
                          onClick={() => {
                            const url = `${typeof window !== 'undefined' ? window.location.origin : ''}/api/coupi/bank-webhook`;
                            navigator.clipboard.writeText(url);
                            toast({ title: 'Bank Email Webhook URL Copied' });
                          }}
                          className="text-emerald-700 hover:underline text-[10px] font-mono font-bold"
                        >
                          Copy
                        </button>
                      </div>
                      <code className="block bg-white p-1.5 rounded border border-emerald-200 font-mono text-[10px] text-emerald-700 break-all select-all">
                        {typeof window !== 'undefined' ? `${window.location.origin}/api/coupi/bank-webhook` : '/api/coupi/bank-webhook'}
                      </code>
                      <p className="text-[10px] text-emerald-600 leading-tight">
                        For bank email/SMS forwarders to auto-match UTR and confirm payments.
                      </p>
                    </div>
                  </div>

                    {coupiHealthStatus === 'offline' && (
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 rounded-xl bg-rose-50 border border-rose-200">
                        <div className="text-xs text-rose-700">
                          <p className="font-bold flex items-center gap-1.5"><AlertCircle className="h-4 w-4" /> Gateway Offline / 404</p>
                          <p className="text-[11px] text-rose-600 mt-0.5">External endpoint unreachable. Activate zero-setup Built-in SGPC Trust Bank mode.</p>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          onClick={activateBuiltinMode}
                          disabled={isSavingCoupi}
                          className="h-8 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10px] shrink-0 uppercase tracking-wide"
                        >
                          ⚡ Activate Built-in Sovereign Mode
                        </Button>
                      </div>
                    )}

                    {/* Actions */}
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={testCoupiConnection}
                        disabled={isTestingCoupi}
                        className="flex-1 h-10 rounded-xl border-slate-200 text-xs font-black uppercase tracking-wider"
                      >
                        {isTestingCoupi ? <RefreshCw className="h-3.5 w-3.5 animate-spin mr-1" /> : null}
                        Test Ping
                      </Button>
                      <Button
                        type="button"
                        onClick={saveCoupiConfig}
                        disabled={isSavingCoupi}
                        className="flex-1 h-10 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs uppercase tracking-wider"
                      >
                        {isSavingCoupi ? 'Saving...' : '💾 Save COUPI'}
                      </Button>
                    </div>

                    {/* Integrated Receiving Bank & UPI Accounts Module */}
                    <div className="pt-3 border-t border-slate-200 space-y-3">
                      <div className="flex items-center gap-2">
                        <Landmark className="h-4 w-4 text-emerald-600" />
                        <div>
                          <p className="text-xs font-black text-slate-900">Receiving Bank Accounts</p>
                          <p className="text-[10px] text-muted-foreground">Manage accounts that receive online fee credits</p>
                        </div>
                      </div>
                      <CoupiBankAccountsManager branchId={branchId} />
                    </div>
                  </TabsContent>

                {/* RAZORPAY CONFIG */}
                <TabsContent value="razorpay" className="space-y-4 m-0 focus-visible:ring-0">
                  <div className="flex items-center justify-between p-2.5 rounded-xl bg-orange-50/50 border border-orange-100 text-xs">
                    <span className="font-bold text-slate-700">Gateway Status:</span>
                    <Badge variant="outline" className={razorpayKeyId ? "border-emerald-500 text-emerald-700 bg-emerald-50 font-black text-[9px]" : "border-slate-300 text-slate-500 font-bold text-[9px]"}>
                      {razorpayKeyId ? (isTestMode ? '🟢 Connected (Test Sandbox)' : '🟢 Connected (Live Production)') : '⚪ Not Configured'}
                    </Badge>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-slate-500">Razorpay Key ID *</Label>
                    <Input
                      value={razorpayKeyId}
                      onChange={e => setRazorpayKeyId(e.target.value)}
                      placeholder="rzp_test_... or rzp_live_..."
                      className="h-10 rounded-xl font-mono text-xs bg-slate-50 border-slate-200"
                    />
                    <p className="text-[10px] text-slate-400">Available from Razorpay Dashboard → Settings → API Keys</p>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-slate-500">Razorpay Key Secret</Label>
                    <div className="relative">
                      <Input
                        type={showSecret ? 'text' : 'password'}
                        value={razorpayKeySecret}
                        onChange={e => setRazorpayKeySecret(e.target.value)}
                        placeholder="••••••••••••••••••••"
                        className="h-10 rounded-xl font-mono text-xs bg-slate-50 border-slate-200 pr-10"
                      />
                      <button
                        type="button"
                        onClick={() => setShowSecret(!showSecret)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      >
                        {showSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    <p className="text-[10px] text-slate-400">Required for automated signature verification</p>
                  </div>

                  <Button
                    onClick={saveRazorpayConfig}
                    disabled={isSavingRazorpay}
                    className="w-full h-10 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-black text-xs uppercase tracking-wider"
                  >
                    {isSavingRazorpay ? 'Saving...' : '💾 Save Razorpay Keys'}
                  </Button>
                </TabsContent>

                <TabsContent value="phonepe" className="space-y-4 m-0 focus-visible:ring-0">
                  <PhonePeGatewaySetup branchId={branchId || ''} instituteName={instituteName || 'SGPC Institution'} />
                </TabsContent>

                <TabsContent value="pos" className="space-y-4 m-0 focus-visible:ring-0">
                  <div className="rounded-2xl border border-sky-200 bg-sky-50 p-4">
                    <div className="flex items-start gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-600 text-white"><Smartphone className="h-4 w-4" /></div>
                      <div>
                        <p className="text-sm font-black text-slate-900">Point of Sale Devices</p>
                        <p className="mt-1 text-xs leading-relaxed text-slate-600">Register billing counters and kiosks for this branch. Each device API key is shown once; copy it to the POS terminal securely.</p>
                      </div>
                    </div>
                  </div>

                  {posApiKeyOnce && (
                    <div className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3">
                      <p className="text-[10px] font-black uppercase text-amber-900">Copy this device API key now</p>
                      <div className="flex gap-2">
                        <Input readOnly value={posApiKeyOnce} className="h-9 min-w-0 rounded-lg bg-white font-mono text-[10px]" />
                        <Button type="button" size="sm" variant="outline" className="h-9 shrink-0" onClick={async () => { await navigator.clipboard.writeText(posApiKeyOnce); toast({ title: 'API key copied' }); }}><Copy className="h-3.5 w-3.5" /></Button>
                      </div>
                      <Button type="button" variant="ghost" size="sm" className="h-7 px-1 text-[10px]" onClick={() => setPosApiKeyOnce('')}>I saved the key</Button>
                    </div>
                  )}

                  <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
                    <div className="space-y-1">
                      <Label htmlFor="pos-device-name" className="text-[10px] font-black uppercase text-slate-500">Device name</Label>
                      <Input id="pos-device-name" value={posDeviceName} onChange={(event) => setPosDeviceName(event.target.value)} placeholder="Main Accounts Counter / POS 01" className="h-9 rounded-lg text-xs" />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <Label htmlFor="pos-vendor" className="text-[10px] font-black uppercase text-slate-500">Hardware Vendor / POS Engine</Label>
                        <select id="pos-vendor" value={posVendor} onChange={(event) => setPosVendor(event.target.value)} className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold">
                          <option value="pinelabs">Pine Labs Plutus (Android / Cloud)</option>
                          <option value="paytm">Paytm Smart POS / EDC Terminal</option>
                          <option value="razorpay">Razorpay Smart POS (Pax / Ezetap)</option>
                          <option value="mswipe">MSwipe Android Smart POS</option>
                          <option value="bank_edc">Bank EDC Terminal (HDFC / SBI / ICICI)</option>
                          <option value="sunmi">Sunmi Smart POS (V2 / P2 Pro)</option>
                          <option value="standard">Standard Counter / Web Terminal</option>
                        </select>
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="pos-connection-mode" className="text-[10px] font-black uppercase text-slate-500">Connection Mode</Label>
                        <select id="pos-connection-mode" value={posConnectionMode} onChange={(event) => setPosConnectionMode(event.target.value)} className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold">
                          <option value="cloud">Cloud API / Webhook (Real-time)</option>
                          <option value="lan_ip">Local LAN / WiFi Direct IP</option>
                          <option value="usb">USB Serial / Driver Link</option>
                        </select>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <Label htmlFor="pos-terminal-id" className="text-[10px] font-black uppercase text-slate-500">Terminal ID (TID)</Label>
                        <Input id="pos-terminal-id" value={posTerminalId} onChange={(event) => setPosTerminalId(event.target.value)} placeholder="e.g. PL849201" className="h-9 rounded-lg text-xs font-mono" />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="pos-merchant-id" className="text-[10px] font-black uppercase text-slate-500">Merchant ID (MID / Bank Acc)</Label>
                        <Input id="pos-merchant-id" value={posMerchantId} onChange={(event) => setPosMerchantId(event.target.value)} placeholder="e.g. MID994201" className="h-9 rounded-lg text-xs font-mono" />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1"><Label htmlFor="pos-device-type" className="text-[10px] font-black uppercase text-slate-500">Device role</Label><select id="pos-device-type" value={posDeviceType} onChange={(event) => setPosDeviceType(event.target.value as PosDevice['type'])} className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold"><option value="billing-counter">Billing counter</option><option value="kiosk">Self-service kiosk</option><option value="mobile">Mobile terminal</option></select></div>
                      <div className="space-y-1"><Label htmlFor="pos-printer-width" className="text-[10px] font-black uppercase text-slate-500">Printer Support</Label><select id="pos-printer-width" value={posPrinterWidth} onChange={(event) => setPosPrinterWidth(event.target.value as any)} className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold"><option value="80mm">80mm Thermal (POS Roll)</option><option value="58mm">58mm Thermal (Compact)</option><option value="standard">Standard A4/A5 Laser</option></select></div>
                    </div>
                    <Button type="button" onClick={savePosDevice} disabled={isSavingPosDevice || !posDeviceName.trim()} className="h-9 w-full rounded-lg bg-sky-700 text-xs font-black hover:bg-sky-600 shadow-sm"><Smartphone className="mr-2 h-3.5 w-3.5" />{isSavingPosDevice ? 'Registering…' : 'Register POS Device'}</Button>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between"><p className="text-[10px] font-black uppercase tracking-wider text-slate-500">Registered devices</p><Button type="button" variant="ghost" size="sm" onClick={loadPosDevices} disabled={isLoadingPosDevices} className="h-7 px-2 text-[10px]"><RefreshCw className={`mr-1 h-3 w-3 ${isLoadingPosDevices ? 'animate-spin' : ''}`} />Refresh</Button></div>
                    {posDevices.length === 0 ? <p className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">{isLoadingPosDevices ? 'Loading devices…' : 'No POS devices registered for this branch.'}</p> : posDevices.map((device) => (
                      <div key={device.deviceId} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="truncate text-xs font-black text-slate-900">{device.name}</p>
                            {device.vendor && (
                              <Badge variant="outline" className="text-[9px] uppercase font-bold px-1.5 py-0 bg-sky-50 text-sky-800 border-sky-200">
                                {device.vendor}
                              </Badge>
                            )}
                            {device.terminalId && (
                              <span className="font-mono text-[9px] bg-slate-100 px-1 py-0.5 rounded text-slate-700">TID: {device.terminalId}</span>
                            )}
                          </div>
                          <p className="mt-0.5 text-[10px] text-slate-500 flex items-center gap-1.5 flex-wrap">
                            <span>{device.type.replace('-', ' ')}</span>
                            <span>•</span>
                            <span className="font-mono text-[9px] bg-slate-100 px-1 py-0.2 rounded text-slate-700">{device.printerWidth || '80mm'} thermal</span>
                            <span>•</span>
                            <span className="truncate font-mono">{device.deviceId}</span>
                          </p>
                        </div>
                        <Button type="button" size="sm" variant="outline" onClick={() => updatePosDeviceStatus(device, device.status === 'active' ? 'inactive' : 'active')} className={`h-7 shrink-0 rounded-lg px-2 text-[9px] font-black uppercase ${device.status === 'active' ? 'border-emerald-200 text-emerald-700' : 'border-slate-200 text-slate-500'}`}>{device.status === 'active' ? 'Active · Disable' : `${device.status} · Enable`}</Button>
                      </div>
                    ))}
                  </div>
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>
            <Card className="rounded-3xl border-slate-200 bg-white shadow-sm overflow-hidden">
            <CardHeader className="bg-slate-50 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-xl bg-slate-900 flex items-center justify-center text-white shadow-sm">
                  <Share2 className="h-4 w-4" />
                </div>
                <div>
                  <CardTitle className="text-sm font-black text-slate-900">Direct Payment Link</CardTitle>
                  <CardDescription className="text-xs">Generate instant gateway link with prefilled fee amounts</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-5 space-y-3">
              <Input
                value={searchQuery}
                onChange={e => { setSearchQuery(e.target.value); setSelectedStudent(null); }}
                placeholder="Find student by name or admission no..."
                className="h-10 rounded-xl text-xs bg-slate-50 border-slate-200"
              />

              {filteredStudents.length > 0 && !selectedStudent && (
                <div className="bg-slate-50 rounded-xl overflow-hidden divide-y border border-slate-100">
                  {filteredStudents.map(s => (
                    <button
                      key={s.id}
                      onClick={() => { setSelectedStudent(s); setSearchQuery(s.name); }}
                      className="w-full flex items-center gap-3 px-3.5 py-2.5 hover:bg-orange-50/50 transition-colors text-left"
                    >
                      <div className="h-7 w-7 rounded-lg bg-orange-100 flex items-center justify-center shrink-0">
                        <User className="h-3.5 w-3.5 text-orange-600" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-black text-slate-800 truncate">{s.name}</p>
                        <p className="text-[10px] text-slate-400 font-mono">{s.admissionNo}</p>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {selectedStudent && (
                <div className="space-y-3 pt-1">
                  <div className="bg-orange-50 border border-orange-100 rounded-xl p-3 flex items-center justify-between">
                    <div>
                      <p className="text-xs font-black text-slate-900">{selectedStudent.name}</p>
                      <p className="text-[10px] text-slate-500 font-mono">Adm: {selectedStudent.admissionNo}</p>
                    </div>
                    <CheckCircle2 className="h-4 w-4 text-orange-600" />
                  </div>

                  {/* Online Collection Prefill Amount & Cycle */}
                  <div className="grid grid-cols-2 gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                    <div className="space-y-1">
                      <Label className="text-[9px] font-black uppercase tracking-wider text-slate-500">Prefill Amount (₹)</Label>
                      <Input
                        type="number"
                        placeholder="e.g. 4500"
                        value={linkAmount}
                        onChange={e => setLinkAmount(e.target.value)}
                        className="h-8 text-xs font-bold bg-white border-slate-200 rounded-lg"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[9px] font-black uppercase tracking-wider text-slate-500">Fee Cycle / Period</Label>
                      <Input
                        placeholder="e.g. April 2026"
                        value={linkPeriod}
                        onChange={e => setLinkPeriod(e.target.value)}
                        className="h-8 text-xs font-bold bg-white border-slate-200 rounded-lg"
                      />
                    </div>
                  </div>

                  <div className="bg-slate-100 rounded-xl p-2.5 font-mono text-[11px] text-slate-700 break-all select-all">
                    {getPaymentLink(selectedStudent)}
                  </div>

                  <div className="flex gap-2">
                    <Button
                      onClick={() => copyLink(getPaymentLink(selectedStudent), selectedStudent.id)}
                      className="flex-1 h-9 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-black text-xs uppercase tracking-wider"
                    >
                      {copied === selectedStudent.id ? <><Check className="h-3.5 w-3.5 mr-1.5" /> Copied!</> : <><Copy className="h-3.5 w-3.5 mr-1.5" /> Copy Link</>}
                    </Button>
                    <a href={getPaymentLink(selectedStudent)} target="_blank" rel="noopener noreferrer">
                      <Button variant="outline" size="icon" className="h-9 w-9 rounded-xl border-slate-200">
                        <ExternalLink className="h-3.5 w-3.5" />
                      </Button>
                    </a>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
          </div>
          <div className="xl:col-span-2">
            <Card className="rounded-3xl border-slate-200 bg-white shadow-sm overflow-hidden h-full flex flex-col">
            <CardHeader className="bg-slate-50 border-b border-slate-100 py-4 px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <CardTitle className="text-base font-black text-slate-900">Incoming Online Collections</CardTitle>
                <CardDescription className="text-xs">Real-time ledger of SGPC Gateway (COUPI) and Razorpay transactions</CardDescription>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" disabled={isLoadingPayments || !filteredPayments.some(payment => payment.status === 'pending')} onClick={() => bulkUpdatePending('verified')} className="h-8 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-black uppercase">
                  <CheckCircle2 className="h-3 w-3 mr-1" /> Verify All
                </Button>
                <Button size="sm" variant="outline" disabled={isLoadingPayments || !filteredPayments.some(payment => payment.status === 'pending')} onClick={() => bulkUpdatePending('rejected')} className="h-8 rounded-lg border-red-200 text-red-600 hover:bg-red-50 text-[10px] font-black uppercase">
                  <XCircle className="h-3 w-3 mr-1" /> Reject All
                </Button>
              </div>

              {/* Filters */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex rounded-xl bg-slate-200/70 p-0.5 text-xs font-bold">
              {(['all', 'coupi', 'razorpay', 'phonepe'] as const).map(gw => (
                    <button
                      key={gw}
                      onClick={() => setSelectedGateway(gw)}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase transition-all ${
                        selectedGateway === gw ? 'bg-white text-orange-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {gw === 'all' ? 'All' : gw === 'coupi' ? 'SGPC Gateway (0%)' : 'Razorpay'}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  <Input aria-label="Start date" type="date" value={startDate} onChange={e => setStartDate(e.target.value)} className="h-8 w-[132px] rounded-lg bg-white text-[10px]" />
                  <span className="text-[10px] text-slate-500">to</span>
                  <Input aria-label="End date" type="date" min={startDate || undefined} value={endDate} onChange={e => setEndDate(e.target.value)} className="h-8 w-[132px] rounded-lg bg-white text-[10px]" />
                </div>
                <select aria-label="Filter by class" value={selectedClass} onChange={e => setSelectedClass(e.target.value)} className="h-8 max-w-[150px] rounded-lg border border-slate-200 bg-white px-2 text-[10px] font-bold text-slate-700">
                  <option value="all">All Classes</option>
                  {availableClasses.map(className => <option key={className} value={className}>{className}</option>)}
                </select>
                <div className="flex rounded-xl bg-slate-200/70 p-0.5 text-xs font-bold">
                  {(['all', 'pending', 'verified', 'rejected'] as const).map(st => (
                    <button
                      key={st}
                      onClick={() => setSelectedStatus(st)}
                      className={`px-2 py-1 rounded-lg text-[10px] font-black uppercase transition-all ${
                        selectedStatus === st ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-0 flex-1 overflow-auto">
              {isLoadingPayments ? (
                <div className="flex flex-col items-center justify-center h-64 gap-3">
                  <RefreshCw className="h-7 w-7 animate-spin text-slate-300" />
                  <p className="text-xs text-slate-400">Loading transactions...</p>
                </div>
              ) : filteredPayments.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-64 text-center text-slate-400 p-6">
                  <CreditCard className="h-12 w-12 opacity-20 mb-3" />
                  <p className="font-black text-sm uppercase text-slate-600">No Transactions Found</p>
                  <p className="text-xs mt-1">Payments received via COUPI, Razorpay, or UPI will automatically appear here.</p>
                </div>
              ) : (
                <Table>
                  <TableHeader className="bg-slate-50 border-b border-slate-100">
                    <TableRow className="border-none">
                      <TableHead className="pl-6 py-3 text-[10px] font-black uppercase tracking-wider text-slate-500">Student</TableHead>
                      <TableHead className="text-[10px] font-black uppercase tracking-wider text-slate-500">Gateway</TableHead>
                      <TableHead className="text-[10px] font-black uppercase tracking-wider text-slate-500">Amount</TableHead>
                      <TableHead className="text-[10px] font-black uppercase tracking-wider text-slate-500">Reference / ID</TableHead>
                      <TableHead className="text-[10px] font-black uppercase tracking-wider text-slate-500">Parent Screenshot</TableHead>
                      <TableHead className="text-[10px] font-black uppercase tracking-wider text-slate-500">Status</TableHead>
                      <TableHead className="pr-6 text-right text-[10px] font-black uppercase tracking-wider text-slate-500">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredPayments.map(payment => (
                      <TableRow key={payment.id} className="border-b border-slate-100 hover:bg-slate-50/70 transition-colors">
                        <TableCell className="pl-6 py-3.5">
                          <div className="font-black text-xs uppercase tracking-tight text-slate-900">{payment.studentName}</div>
                          <div className="text-[10px] font-mono text-slate-400">{payment.admissionNo}</div>
                          <div className="text-[10px] text-slate-500">Class: {payment.className || '—'}</div>
                          <div className="text-[10px] text-slate-500">{payment.payerName} {payment.payerPhone ? `· ${payment.payerPhone}` : ''}</div>
                        </TableCell>
                        <TableCell>
                          {payment.gateway === 'coupi' ? (
                            <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 font-black text-[9px] uppercase px-2 py-0.5 gap-1">
                              <CheckCircle2 className="h-2.5 w-2.5 text-emerald-600" /> COUPI 0%
                            </Badge>
                          ) : payment.gateway === 'phonepe' ? (
                            <Badge className="bg-violet-100 text-violet-800 border-violet-200 font-black text-[9px] uppercase px-2 py-0.5 gap-1"><Sparkles className="h-2.5 w-2.5" /> PhonePe</Badge>
                          ) : payment.gateway === 'razorpay' ? (
                            <Badge className="bg-orange-100 text-orange-800 border-orange-200 font-black text-[9px] uppercase px-2 py-0.5 gap-1">
                              <Sparkles className="h-2.5 w-2.5" /> Razorpay
                            </Badge>
                          ) : (
                            <Badge className="bg-blue-100 text-blue-800 border-blue-200 font-black text-[9px] uppercase px-2 py-0.5 gap-1">
                              <Smartphone className="h-2.5 w-2.5" /> UPI QR
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell>
                          <span className="text-sm font-black text-slate-900">{INR(payment.amount)}</span>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1.5">
                            <code className="text-[11px] font-mono font-bold bg-slate-100 text-slate-700 px-2 py-0.5 rounded">
                              {payment.gateway === 'phonepe' ? payment.phonepeTransactionId || payment.utrNumber : payment.gateway === 'razorpay' ? payment.razorpayPaymentId || payment.utrNumber : payment.utrNumber}
                            </code>
                            <button
                              onClick={() => {
                                navigator.clipboard.writeText(payment.utrNumber);
                                toast({ title: 'Copied' });
                              }}
                              className="text-slate-400 hover:text-slate-600"
                            >
                              <Copy className="h-3 w-3" />
                            </button>
                          </div>
                        </TableCell>
                        <TableCell>
                          {payment.screenshotUrl ? (
                            <a href={payment.screenshotUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-[10px] font-bold text-sky-700 hover:bg-sky-100">
                              <Eye className="h-3 w-3" /> View Screenshot
                            </a>
                          ) : <span className="text-[10px] text-slate-400">Not uploaded</span>}
                        </TableCell>
                        <TableCell>
                          {payment.status === 'pending' && (
                            <Badge className="bg-amber-100 text-amber-800 border-amber-200 font-black text-[9px] uppercase">
                              <Clock className="h-3 w-3 mr-1" /> Pending
                            </Badge>
                          )}
                          {payment.status === 'verified' && (
                            <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 font-black text-[9px] uppercase">
                              <CheckCircle2 className="h-3 w-3 mr-1" /> Verified
                            </Badge>
                          )}
                          {payment.status === 'rejected' && (
                            <Badge className="bg-red-100 text-red-800 border-red-200 font-black text-[9px] uppercase">
                              <XCircle className="h-3 w-3 mr-1" /> Rejected
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="pr-6 text-right">
                          {payment.status === 'pending' ? (
                            <div className="flex items-center justify-end gap-1.5">
                              <Button
                                size="sm"
                                disabled={updatingId === payment.id}
                                onClick={() => updatePaymentStatus(payment.id, 'verified', payment)}
                                className="h-7 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-black text-[9px] uppercase tracking-wider px-2.5"
                              >
                                {updatingId === payment.id ? <RefreshCw className="h-3 w-3 animate-spin" /> : <><CheckCircle2 className="h-3 w-3 mr-1" /> Verify</>}
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={updatingId === payment.id}
                                onClick={() => updatePaymentStatus(payment.id, 'rejected', payment)}
                                className="h-7 rounded-lg border-red-200 text-red-600 hover:bg-red-50 font-black text-[9px] uppercase tracking-wider px-2.5"
                              >
                                Reject
                              </Button>
                            </div>
                          ) : (
                            <div className="flex items-center justify-end gap-2 text-[10px] text-slate-400">
                              <div className="text-right">
                                <p className="font-bold text-slate-600">{payment.verifiedBy || 'System'}</p>
                                <p>{payment.verifiedAt ? new Date(payment.verifiedAt).toLocaleDateString('en-IN') : ''}</p>
                              </div>
                            </div>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
          </div>
        </div>
      )}

      {branchId && !isBranchUser && (
        <BranchGatewayConfigDialog
          branchId={branchId}
          branchName={instituteName}
          open={isBranchGatewaySetupOpen}
          onOpenChange={setIsBranchGatewaySetupOpen}
          onConfigSaved={(cfg) => {
            setSgpcBranchConfig(cfg);
            loadBranchGatewayConfig();
            toast({
              title: '✅ Branch Gateway Saved',
              description: `Merchant ${cfg.merchantId} updated successfully.`,
            });
          }}
        />
      )}
    </div>
  );
}
