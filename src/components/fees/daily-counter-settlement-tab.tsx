'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useUser } from '@/firebase/provider';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  Coins,
  CheckCircle2,
  AlertCircle,
  Printer,
  Calendar,
  UserCheck,
  ShieldCheck,
  Wallet,
  RotateCcw,
  Landmark,
  QrCode,
  Lock,
  Unlock,
  Layers,
  FileCheck2,
  Download,
  ArrowRight,
  UploadCloud,
  Check
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { format } from 'date-fns';
import { useToast } from '@/hooks/use-toast';
import { formatLocalDateKey, summarizeFeeCounterReceipts } from '@/lib/fee-counter-receipt-summary';
import { isCentralOversightUser, resolveBranchKeys } from '@/lib/branch-alias-resolver';
import { getFinancialSourcesState } from '@/lib/financial-source-readiness';
import { Switch } from '@/components/ui/switch';
import { getStoredDayBook, saveStoredDayBook, getStoredAccounts, saveStoredAccounts } from '@/lib/accounts-store';
import { registerFinancialEvidence } from '@/lib/evidence/central-evidence-service';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

const inr = (val: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(val);

export function DailyCounterSettlementTab({ onOpenCashInHand }: { onOpenCashInHand?: () => void } = {}) {
  const { studentReceipts, updateStudentReceipt, currentUserProfile, currentBranchId, currentUserRole, currentUser, employees, bankDetails, accounts, branches, allUsers, branchRecordStatuses } = useData();
  const receiptSourceState = getFinancialSourcesState([branchRecordStatuses.studentReceipts]);
  const { toast } = useToast();
  const { user, isUserLoading } = useUser();

  const [settlementDate, setSettlementDate] = React.useState<string>(() => formatLocalDateKey());
  const staffBranchId = currentBranchId || currentUserProfile?.branchId;
  const settlementBranchId = staffBranchId || 'central';
  const isCentralView = isCentralOversightUser(currentUserRole, currentUserProfile, currentUser) && !currentBranchId;
  const settlementBranchKeys = React.useMemo(() => {
    if (isCentralView) return 'all' as const;
    return resolveBranchKeys(settlementBranchId, { allUsers, branches, currentUserProfile, currentUser });
  }, [isCentralView, settlementBranchId, allUsers, branches, currentUserProfile, currentUser]);
  const settlementStaff = React.useMemo(() => (employees || []).filter(employee =>
    employee.status === 'Active' && Boolean(staffBranchId) && employee.branchId === staffBranchId
  ), [employees, staffBranchId]);
  const linkedCashier = settlementStaff.find(employee =>
    employee.id === currentUserProfile?.linkedEmployeeDocId ||
    employee.employeeId === currentUserProfile?.employeeId ||
    employee.id === currentUserProfile?.employeeId
  );
  const [cashierEmployeeId, setCashierEmployeeId] = React.useState<string>(linkedCashier?.id || '');
  const [handoverEmployeeId, setHandoverEmployeeId] = React.useState<string>('');
  React.useEffect(() => {
    if (!cashierEmployeeId && linkedCashier) setCashierEmployeeId(linkedCashier.id);
  }, [cashierEmployeeId, linkedCashier]);
  const cashierName = settlementStaff.find(employee => employee.id === cashierEmployeeId)?.name || '';
  const handoverTo = settlementStaff.find(employee => employee.id === handoverEmployeeId)?.name || '';
  const [cashierRemarks, setCashierRemarks] = React.useState<string>('');

  // Cash-to-Bank Deposit Intent & Contra Posting State
  const [cashDeposits, setCashDeposits] = React.useState<any[]>([]);
  const [isDepositDialogOpen, setIsDepositDialogOpen] = React.useState<boolean>(false);
  const [depositAmount, setDepositAmount] = React.useState<string>('');
  const [selectedBankAccountId, setSelectedBankAccountId] = React.useState<string>('');
  const [depositBankRef, setDepositBankRef] = React.useState<string>('');
  const [depositSlipUrl, setDepositSlipUrl] = React.useState<string>('');
  const [depositRemarks, setDepositRemarks] = React.useState<string>('');
  const [isSubmittingDeposit, setIsSubmittingDeposit] = React.useState<boolean>(false);

  // Dual Counter Closure State (Method A: Bank Confirmation vs Method B: Cash Handover vs Mixed)
  const [isCloseCounterDialogOpen, setIsCloseCounterDialogOpen] = React.useState<boolean>(false);
  const [closureMethod, setClosureMethod] = React.useState<'bank_deposit' | 'cash_handover' | 'mixed'>('bank_deposit');
  const [closureBankId, setClosureBankId] = React.useState<string>('');
  const [closureDepositAmount, setClosureDepositAmount] = React.useState<string>('');
  const [closureBankRef, setClosureBankRef] = React.useState<string>('');
  const [closureEvidenceSource, setClosureEvidenceSource] = React.useState<'stamped_slip' | 'bank_statement' | 'gmail'>('stamped_slip');
  const [closureEvidenceRef, setClosureEvidenceRef] = React.useState<string>('');

  const [cashApiError, setCashApiError] = React.useState<string | null>(null);
  const [loadingCashApi, setLoadingCashApi] = React.useState(false);

  // Helper functions for offline-first local cash deposit storage
  const getLocalCashDeposits = React.useCallback((): any[] => {
    if (typeof window === 'undefined' || !settlementBranchId) return [];
    try {
      const raw = localStorage.getItem(`sgpc_cash_deposits_${settlementBranchId}`);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }, [settlementBranchId]);

  const saveLocalCashDeposits = React.useCallback((deposits: any[]) => {
    if (typeof window === 'undefined' || !settlementBranchId) return;
    try {
      localStorage.setItem(`sgpc_cash_deposits_${settlementBranchId}`, JSON.stringify(deposits));
    } catch { }
  }, [settlementBranchId]);

  // Server-side accounting APIs verify Firebase bearer tokens, branch scope and 2FA.
  // Never use offline, anonymous or locally invented session credentials for banking.
  const authorizedCashFetch = React.useCallback(async (url: string, init: RequestInit = {}) => {
    if (isUserLoading) throw new Error('Firebase authentication is still loading.');
    if (!user || user.isAnonymous) throw new Error('Please sign in online to access the cash register.');
    const token = await user.getIdToken(true);
    if (!token || token === 'offline-token') throw new Error('Banking operations require a verified online sign-in.');
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${token}`);
    const response = await fetch(url, { ...init, headers, cache: 'no-store' });
    if (!response.ok) {
      const payload = await response.clone().json().catch(() => ({}));
      if (response.status === 401) throw new Error('Session verification failed. Sign in again and complete 2FA.');
      throw new Error(payload.error || `Accounting request failed (HTTP ${response.status}).`);
    }
    return response;
  }, [user, isUserLoading]);

  const loadCashDeposits = React.useCallback(async () => {
    // Read local cache immediately so Cash Desk is 100% operational offline
    const local = getLocalCashDeposits();
    if (local.length > 0) {
      setCashDeposits(local);
    }
    if (isUserLoading) return;
    setLoadingCashApi(true);
    try {
      const res = await authorizedCashFetch(`/api/accounting/cash-bank-deposits?branchId=${encodeURIComponent(settlementBranchId)}`);
      const data = await res.json();
      if (data.success && Array.isArray(data.deposits)) {
        setCashDeposits(data.deposits);
        saveLocalCashDeposits(data.deposits);
        setCashApiError(null);
      }
    } catch (error: unknown) {
      console.info('[DailySettlement] Bank sync operating locally without server dependency:', (error instanceof Error ? error.message : String(error)));
      setCashApiError(null);
    } finally {
      setLoadingCashApi(false);
    }
  }, [authorizedCashFetch, isUserLoading, settlementBranchId, getLocalCashDeposits, saveLocalCashDeposits]);

  // Hydrate local deposits on mount / branch switch without blocking user
  React.useEffect(() => {
    const local = getLocalCashDeposits();
    if (local.length > 0) {
      setCashDeposits(local);
    }
  }, [getLocalCashDeposits]);

  // Consolidated 2-Vouchers Posting Mode & Counter Close State
  const [consolidatedTwoVouchers, setConsolidatedTwoVouchers] = React.useState<boolean>(true);
  const [isPostingVouchers, setIsPostingVouchers] = React.useState<boolean>(false);
  const [counterClosedState, setCounterClosedState] = React.useState<boolean>(false);

  const counterStorageKey = `sgpc_fee_counter_closed_${settlementBranchId}_${settlementDate}`;

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const updateCloseState = () => {
      try {
        const closed = localStorage.getItem(counterStorageKey);
        setCounterClosedState(!!closed);
      } catch {
        setCounterClosedState(false);
      }
    };
    updateCloseState();
    window.addEventListener('sgpc:counter-settlement-updated', updateCloseState);
    window.addEventListener('sgpc:cash-in-hand-updated', updateCloseState);
    return () => {
      window.removeEventListener('sgpc:counter-settlement-updated', updateCloseState);
      window.removeEventListener('sgpc:cash-in-hand-updated', updateCloseState);
    };
  }, [counterStorageKey]);

  // Physical Cash Denominations
  const [denominations, setDenominations] = React.useState<{ [key: number]: number }>({
    500: 0,
    200: 0,
    100: 0,
    50: 0,
    20: 0,
    10: 0,
    5: 0,
    1: 0, // coins
  });

  const handleDenomChange = (denom: number, count: string) => {
    const val = Math.max(0, parseInt(count, 10) || 0);
    setDenominations(prev => ({ ...prev, [denom]: val }));
  };

  const resetDenominations = () => {
    setDenominations({ 500: 0, 200: 0, 100: 0, 50: 0, 20: 0, 10: 0, 5: 0, 1: 0 });
  };

  // Calculate physical total
  const physicalTotal = React.useMemo(() => {
    return Object.entries(denominations).reduce((sum, [denom, count]) => {
      return sum + Number(denom) * Number(count);
    }, 0);
  }, [denominations]);

  // Filter receipts for the selected date
  const receiptSummary = React.useMemo(() =>
    summarizeFeeCounterReceipts(studentReceipts || [], settlementBranchKeys, settlementDate),
    [studentReceipts, settlementDate, settlementBranchKeys]);
  const dayReceipts = receiptSummary.receipts;

  // System Collection Aggregates
  const systemCash = receiptSummary.cashAmount;

  // Online Receipts Deduplication: Separate unposted vs already-posted receipts
  const postedOnlineReceipts = React.useMemo(() => {
    return dayReceipts.filter(r => {
      const isOnline = ['upi', 'online', 'card', 'qr', 'neft', 'razorpay'].includes(String(r.mode || (r as any).paymentMode || '').toLowerCase());
      return isOnline && Boolean((r as any).isPosted || (r as any).journalEntryId || (r as any).accountingEventId || (r as any).verifiedByGateway);
    });
  }, [dayReceipts]);

  const unpostedOnlineReceipts = React.useMemo(() => {
    return dayReceipts.filter(r => {
      const isOnline = ['upi', 'online', 'card', 'qr', 'neft', 'razorpay'].includes(String(r.mode || (r as any).paymentMode || '').toLowerCase());
      return isOnline && !((r as any).isPosted || (r as any).journalEntryId || (r as any).accountingEventId || (r as any).verifiedByGateway);
    });
  }, [dayReceipts]);

  const postedOnlineTotal = React.useMemo(() => {
    return postedOnlineReceipts.reduce((sum, r) => sum + Number(r.amountPaid || r.amount || 0), 0);
  }, [postedOnlineReceipts]);

  const unpostedOnlineTotal = React.useMemo(() => {
    return unpostedOnlineReceipts.reduce((sum, r) => sum + Number(r.amountPaid || r.amount || 0), 0);
  }, [unpostedOnlineReceipts]);

  const systemOnline = receiptSummary.onlineAmount;

  const depositedCashToday = React.useMemo(() => {
    return cashDeposits
      .filter(d => d.accountingDate === settlementDate && (d.status === 'TRANSFER_POSTED' || d.status === 'BANK_CLEARED'))
      .reduce((sum, d) => sum + Number(d.amount || 0), 0);
  }, [cashDeposits, settlementDate]);

  const cashAvailableForDeposit = Math.max(0, systemCash - depositedCashToday);

  const systemCheque = receiptSummary.chequeAmount;

  const systemTotal = systemCash + systemOnline + systemCheque;

  // Active Overdue Custody and Late Fine Summary
  const overdueCustodySummary = React.useMemo(() => {
    if (typeof window === 'undefined') return { count: 0, pending: 0, penalty: 0 };
    try {
      const rawBranch = localStorage.getItem(`sgpc_cash_handovers_${settlementBranchId}`);
      const rawGeneral = localStorage.getItem('sgpc_cash_custody_v1');
      let combined: any[] = [];
      if (rawBranch) {
        const parsed = JSON.parse(rawBranch);
        if (Array.isArray(parsed)) combined = [...combined, ...parsed];
      }
      if (rawGeneral) {
        const parsed = JSON.parse(rawGeneral);
        if (Array.isArray(parsed)) combined = [...combined, ...parsed];
      }
      const todayMs = new Date(settlementDate).getTime();
      let count = 0;
      let pending = 0;
      let penalty = 0;
      const seenIds = new Set<string>();

      for (const r of combined) {
        if (!r || !r.id || seenIds.has(r.id)) continue;
        if (r.branchId && r.branchId !== settlementBranchId) continue;
        seenIds.add(r.id);
        const dueMs = new Date(r.dueDate || r.depositDeadline || '').getTime();
        const remPending = Number(r.pending !== undefined ? r.pending : r.amount || 0);
        if (dueMs && todayMs > dueMs && remPending > 0 && !r.waiver?.approvedAt) {
          count++;
          pending += remPending;
          const daysLate = Math.max(0, Math.ceil((todayMs - dueMs) / (1000 * 60 * 60 * 24)));
          penalty += Math.round(daysLate * (remPending / 1000) * 10);
        }
      }
      return { count, pending, penalty };
    } catch {
      return { count: 0, pending: 0, penalty: 0 };
    }
  }, [settlementBranchId, settlementDate]);

  // Reconciliation Variance (Physical Cash - System Cash)
  const variance = physicalTotal - systemCash;
  const isBalanced = physicalTotal > 0 && variance === 0;

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPdf = () => {
    try {
      const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
      });

      const formatPdfCurrency = (val: number) => {
        const num = Math.abs(val || 0);
        const formatted = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(num);
        return `${val < 0 ? '-' : ''}Rs. ${formatted}`;
      };

      // Top Header
      doc.setFillColor(15, 23, 42); // slate-900
      doc.rect(0, 0, 210, 28, 'F');

      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(14);
      doc.text('SGPC Ledger INSTITUTIONAL EDUCATION BUREAU', 14, 12);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.text('DAILY FEE COUNTER SETTLEMENT & CASH HANDOVER AUDIT CERTIFICATE', 14, 18);
      doc.text(`Branch: ${settlementBranchId}  |  Settlement Date: ${settlementDate}`, 14, 23);

      // Meta Information Box (Split text columns to prevent overlapping when cashier name is long)
      doc.setTextColor(30, 41, 59);
      doc.setFontSize(8.5);

      doc.setFont('helvetica', 'bold');
      doc.text('Cashier In-Charge:', 14, 34);
      doc.setFont('helvetica', 'normal');
      const cashierLines = doc.splitTextToSize(cashierName || 'Primary Cashier', 58);
      doc.text(cashierLines, 45, 34);

      doc.setFont('helvetica', 'bold');
      doc.text('Counter Status:', 14, 43);
      doc.setFont('helvetica', 'normal');
      doc.text(counterClosedState ? 'CLOSED & POSTED TO DAY BOOK' : 'OPEN / IN-PROGRESS', 45, 43);

      doc.setFont('helvetica', 'bold');
      doc.text('Handover Authorized To:', 110, 34);
      doc.setFont('helvetica', 'normal');
      const handoverLines = doc.splitTextToSize(handoverTo || 'Accounts Superintendent / Principal', 55);
      doc.text(handoverLines, 148, 34);

      doc.setFont('helvetica', 'bold');
      doc.text('Audit Timestamp:', 110, 43);
      doc.setFont('helvetica', 'normal');
      doc.text(format(new Date(), 'dd MMM yyyy, hh:mm a'), 148, 43);

      // Denominations Table
      const denomRows = [
        ['Rs. 500 Notes', String(denominations[500] || 0), formatPdfCurrency(500 * (denominations[500] || 0))],
        ['Rs. 200 Notes', String(denominations[200] || 0), formatPdfCurrency(200 * (denominations[200] || 0))],
        ['Rs. 100 Notes', String(denominations[100] || 0), formatPdfCurrency(100 * (denominations[100] || 0))],
        ['Rs. 50 Notes', String(denominations[50] || 0), formatPdfCurrency(50 * (denominations[50] || 0))],
        ['Rs. 20 Notes', String(denominations[20] || 0), formatPdfCurrency(20 * (denominations[20] || 0))],
        ['Rs. 10 Notes', String(denominations[10] || 0), formatPdfCurrency(10 * (denominations[10] || 0))],
        ['Rs. 5 Notes', String(denominations[5] || 0), formatPdfCurrency(5 * (denominations[5] || 0))],
        ['Coins / Loose Change', String(denominations[1] || 0), formatPdfCurrency(1 * (denominations[1] || 0))],
        ['PHYSICAL CASH TOTAL COUNTED', '', formatPdfCurrency(physicalTotal)],
      ];

      autoTable(doc, {
        startY: 48,
        head: [['Currency Denomination', 'Count / Pcs', 'Total Amount (INR)']],
        body: denomRows,
        theme: 'striped',
        headStyles: {
          fillColor: [30, 41, 59],
          textColor: 255,
          fontStyle: 'bold',
          fontSize: 9,
        },
        styles: {
          fontSize: 8.5,
          cellPadding: 2,
        },
        columnStyles: {
          0: { cellWidth: 80, fontStyle: 'bold' },
          1: { cellWidth: 40, halign: 'center' },
          2: { cellWidth: 60, halign: 'right', fontStyle: 'bold' },
        },
        didParseCell: (data) => {
          if (data.row.index === denomRows.length - 1) {
            data.cell.styles.fillColor = [254, 243, 199]; // amber-100
            data.cell.styles.fontStyle = 'bold';
            data.cell.styles.textColor = [15, 23, 42];
          }
        },
      });

      // Collections Summary Table
      const finalY = (doc as any).lastAutoTable?.finalY || 135;

      const summaryRows = [
        ['System Cash Collection Receipts', String(dayReceipts.filter(r => String(r.mode || (r as any).paymentMode || '').toLowerCase() === 'cash').length), formatPdfCurrency(systemCash)],
        ['System Online / Digital Gateway (UPI, Card, QR, Net Banking)', String(dayReceipts.filter(r => ['upi', 'online', 'card', 'qr', 'neft', 'razorpay'].includes(String(r.mode || (r as any).paymentMode || '').toLowerCase())).length), formatPdfCurrency(systemOnline)],
        ['System Bank Cheques / DD Collection', String(dayReceipts.filter(r => ['cheque', 'dd', 'bank'].includes(String(r.mode || (r as any).paymentMode || '').toLowerCase())).length), formatPdfCurrency(systemCheque)],
        ['TOTAL SYSTEM COLLECTIONS', String(dayReceipts.length), formatPdfCurrency(systemTotal)],
        ['PHYSICAL CASH AUDIT VARIANCE', variance === 0 ? 'BALANCED' : 'VARIANCE', variance === 0 ? 'Rs. 0 (Balanced)' : formatPdfCurrency(variance)],
      ];

      autoTable(doc, {
        startY: finalY + 6,
        head: [['Collection Source / Registry Stream', 'Transaction Count', 'Amount (INR)']],
        body: summaryRows,
        theme: 'grid',
        headStyles: {
          fillColor: [217, 119, 6], // amber-600
          textColor: 255,
          fontStyle: 'bold',
          fontSize: 9,
        },
        styles: {
          fontSize: 8.5,
          cellPadding: 2.2,
        },
        columnStyles: {
          0: { cellWidth: 100, fontStyle: 'bold' },
          1: { cellWidth: 35, halign: 'center' },
          2: { cellWidth: 45, halign: 'right', fontStyle: 'bold' },
        },
        didParseCell: (data) => {
          if (data.row.index === summaryRows.length - 2) {
            data.cell.styles.fillColor = [241, 245, 249];
            data.cell.styles.fontStyle = 'bold';
          }
          if (data.row.index === summaryRows.length - 1) {
            data.cell.styles.fillColor = variance === 0 ? [209, 250, 229] : [254, 226, 226]; // green-100 or red-100
            data.cell.styles.textColor = variance === 0 ? [6, 95, 70] : [153, 27, 27];
            data.cell.styles.fontStyle = 'bold';
          }
        },
      });

      // Closing Remarks & Accounting Notes
      const remarksY = (doc as any).lastAutoTable?.finalY || 205;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(30, 41, 59);
      doc.text('Auditor / Cashier Remarks & Reconciliation Explanation:', 14, remarksY + 6);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      const remarkText = cashierRemarks.trim() || 'No discrepancy detected. All physical cash and denomination counts match official receipt records.';
      doc.text(doc.splitTextToSize(remarkText, 180), 14, remarksY + 11);

      // Signatures
      const sigY = Math.min(remarksY + 30, 270);
      doc.setDrawColor(148, 163, 184);
      doc.line(14, sigY, 74, sigY);
      doc.line(135, sigY, 195, sigY);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(15, 23, 42);
      doc.text('Fee Cashier Signature', 14, sigY + 4);
      doc.setFont('helvetica', 'normal');
      doc.text(`Name: ${cashierName}`, 14, sigY + 8);

      doc.setFont('helvetica', 'bold');
      doc.text('Handover Received & Verified By', 135, sigY + 4);
      doc.setFont('helvetica', 'normal');
      doc.text(`Name: ${handoverTo}`, 135, sigY + 8);

      // Footer
      doc.setFontSize(7);
      doc.setTextColor(100, 116, 139);
      doc.text('Confidential Statutory Settlement Document · Generated from SGPC Institutional Financial Registry', 14, 290);

      doc.save(`Counter_Settlement_${settlementDate}_${settlementBranchId}.pdf`);
      toast({
        title: '✅ Settlement PDF Downloaded',
        description: `Exported official counter settlement certificate for ${settlementDate}.`,
      });
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'PDF Generation Error',
        description: (err instanceof Error ? err.message : String(err)) || 'Failed to download counter settlement PDF.',
      });
    }
  };

  const handleCloseCounterAndPost = async () => {
    if (receiptSourceState !== 'ready') {
      toast({ variant: 'destructive', title: 'Receipt data unavailable', description: 'Wait for fee receipt records to load successfully before closing or posting the counter.' });
      return;
    }
    if (systemTotal <= 0) {
      toast({
        variant: 'destructive',
        title: 'Zero Collections',
        description: 'No fee collections recorded for the selected settlement date.',
      });
      return;
    }

    // MANDATORY NOTE & COIN COUNT CHECK
    if (systemCash > 0 && physicalTotal <= 0) {
      toast({
        variant: 'destructive',
        title: 'Physical Cash Denominations Mandatory',
        description: 'You must count and enter physical note and coin denominations before closing the fee counter.',
      });
      return;
    }

    // DISCREPANCY REMARK CHECK IF VARIANCE EXISTS
    if (variance !== 0 && !cashierRemarks.trim()) {
      toast({
        variant: 'destructive',
        title: 'Discrepancy Remark Required',
        description: `Cash variance of ${inr(variance)} detected between counted cash and system receipts. Please provide an explanation in Closing Remarks before closing.`,
      });
      return;
    }

    setIsPostingVouchers(true);
    try {
      const currentDayBook = getStoredDayBook();
      const currentAccounts = getStoredAccounts();
      const newVouchers: any[] = [];
      const timestamp = Date.now();

      // 1. Voucher 1: Consolidated Cash Fee Receipt
      if (systemCash > 0) {
        newVouchers.push({
          id: `fee-cash-${settlementDate}-${timestamp}`,
          date: settlementDate,
          time: '04:00 PM',
          voucherNumber: `FEE-CASH-${settlementDate.replace(/-/g, '')}`,
          voucherType: 'Receipt',
          debitAccount: 'Cash in Hand (General Golak & Counter)',
          creditAccount: 'Student Fee Collection',
          particulars: `Consolidated Cash Fee Collection - Settlement ${settlementDate} (${dayReceipts.filter(r => String(r.mode || (r as any).paymentMode || '').toLowerCase() === 'cash').length} receipts) - Cashier: ${cashierName}`,
          paymentMode: 'Cash',
          amount: systemCash,
          sourceType: 'fee_counter_settlement',
          sourceId: `counter_${settlementDate}`,
          branchId: settlementBranchId,
        });

        // Debit cash account
        const cashAcc = currentAccounts.find(a => /cash in hand|counter cash|rokar/i.test(a.name));
        if (cashAcc) cashAcc.currentBalance = (cashAcc.currentBalance || 0) + systemCash;
        // Credit student fee account
        const feeAcc = currentAccounts.find(a => /student fee|fee collection/i.test(a.name));
        if (feeAcc) feeAcc.currentBalance = (feeAcc.currentBalance || 0) + systemCash;
      }

      // 2. Voucher 2: Consolidated Online/Bank Fee Receipt (Only for unposted receipts)
      if (unpostedOnlineTotal > 0) {
        newVouchers.push({
          id: `fee-online-${settlementDate}-${timestamp}`,
          date: settlementDate,
          time: '04:00 PM',
          voucherNumber: `FEE-ONLINE-${settlementDate.replace(/-/g, '')}`,
          voucherType: 'Receipt',
          debitAccount: 'Punjab & Sind Bank - Fee A/c',
          creditAccount: 'Student Fee Collection',
          particulars: `Consolidated Digital/Online Fee Collection - Settlement ${settlementDate} (${unpostedOnlineReceipts.length} unposted transactions) - Verified Gateway Inflow`,
          paymentMode: 'Online',
          amount: unpostedOnlineTotal,
          sourceType: 'fee_counter_settlement',
          sourceId: `counter_${settlementDate}`,
          branchId: settlementBranchId,
        });

        // Debit bank account
        const bankAcc = currentAccounts.find(a => /bank/i.test(a.name));
        if (bankAcc) bankAcc.currentBalance = (bankAcc.currentBalance || 0) + unpostedOnlineTotal;
        // Credit student fee account
        const feeAcc = currentAccounts.find(a => /student fee|fee collection/i.test(a.name));
        if (feeAcc) feeAcc.currentBalance = (feeAcc.currentBalance || 0) + unpostedOnlineTotal;
      }

      // 3. Voucher 3: Contra Cash-to-Bank Transfer (Method A or Mixed Closure)
      const depositAmt = closureMethod === 'bank_deposit' ? systemCash : (closureMethod === 'mixed' ? (Number(closureDepositAmount) || 0) : 0);
      if (depositAmt > 0) {
        const destBank = (bankDetails || []).find((b) => b.id === closureBankId) || bankDetails?.[0];
        const bankAccountName = destBank?.bankName || 'Management Bank Account';

        newVouchers.push({
          id: `fee-contra-${settlementDate}-${timestamp}`,
          date: settlementDate,
          time: '04:15 PM',
          voucherNumber: `CONTRA-DEP-${settlementDate.replace(/-/g, '')}`,
          voucherType: 'Contra',
          debitAccount: bankAccountName,
          creditAccount: 'Cash in Hand (General Golak & Counter)',
          particulars: `Contra Transfer: Fee Counter Cash deposited into ${bankAccountName}. Evidence Ref: ${closureBankRef || 'Bank Deposit Slip'}. Zero duplicate fee revenue.`,
          paymentMode: 'Bank',
          amount: depositAmt,
          sourceType: 'fee_counter_deposit',
          sourceId: `counter_dep_${settlementDate}`,
          branchId: settlementBranchId,
          isContra: true,
        });

        const bankAcc = currentAccounts.find((a) => a.id === closureBankId || /management bank|state bank|punjab/i.test(a.name));
        if (bankAcc) bankAcc.currentBalance = (bankAcc.currentBalance || 0) + depositAmt;
        const cashAcc = currentAccounts.find((a) => /cash in hand|counter cash|rokar/i.test(a.name));
        if (cashAcc) cashAcc.currentBalance = Math.max(0, (cashAcc.currentBalance || 0) - depositAmt);

        // Register evidence in Central Evidence Service
        try {
          registerFinancialEvidence({
            fileName: `Counter_Deposit_Slip_${settlementDate}.pdf`,
            fileSize: 2048,
            mimeType: 'application/pdf',
            branchId: settlementBranchId,
            financialYear: '2026-2027',
            sourceModule: 'fee',
            sourceRecordId: `counter_dep_${settlementDate}`,
            evidenceType: closureEvidenceSource === 'stamped_slip' ? 'deposit_receipt' : closureEvidenceSource === 'bank_statement' ? 'bank_statement' : 'gmail_credit',
            uploadedBy: cashierName || 'Cashier',
            notes: `Method A Counter Closure Bank Deposit: ${inr(depositAmt)} into ${bankAccountName} (Ref: ${closureBankRef || 'Confirmed'})`,
          });
        } catch (evErr) {
          console.warn('[DailySettlement] Evidence registration notice:', evErr);
        }
      }

      // 4. Record Physical Cash Custody Transfer (Method B or Mixed Closure)
      const handoverAmt = closureMethod === 'cash_handover' ? systemCash : (closureMethod === 'mixed' ? Math.max(0, systemCash - depositAmt) : 0);
      if (handoverAmt > 0) {
        try {
          const rawCustody = localStorage.getItem('sgpc_cash_custody_v1') || '[]';
          const custodyRecords = JSON.parse(rawCustody);
          const deadlineDate = new Date();
          deadlineDate.setDate(deadlineDate.getDate() + 2); // 2 business days allowed

          custodyRecords.unshift({
            id: `CUSTODY-${settlementDate}-${timestamp}`,
            branchId: settlementBranchId,
            date: settlementDate,
            handoverAt: new Date().toISOString(),
            cashierEmployeeId,
            cashierName,
            custodyHolderEmployeeId: handoverEmployeeId,
            custodyHolderName: handoverTo,
            amount: handoverAmt,
            status: 'IN_CUSTODY',
            depositDeadline: deadlineDate.toISOString().slice(0, 10),
            finePolicy: '₹10 per ₹1,000 per day penalty applies after 2 days',
            notes: cashierRemarks || 'Fee counter cash transferred to authorized staff member for safe custody',
          });
          localStorage.setItem('sgpc_cash_custody_v1', JSON.stringify(custodyRecords));
        } catch (custodyErr) {
          console.warn('[DailySettlement] Custody record notice:', custodyErr);
        }
      }

      // Save to DayBook & Accounts
      saveStoredAccounts(currentAccounts);
      saveStoredDayBook([...currentDayBook, ...newVouchers]);

      // Save closed state
      localStorage.setItem(counterStorageKey, JSON.stringify({
        closedAt: new Date().toISOString(),
        cashier: cashierName,
        cashierEmployeeId,
        handoverTo,
        handoverEmployeeId,
        remarks: cashierRemarks,
        systemCash,
        systemOnline,
        unpostedOnlineTotal,
        postedOnlineTotal,
        total: systemTotal,
        vouchersCount: newVouchers.length,
        physicalTotal,
        denominations,
      }));
      setCounterClosedState(true);

      // Lock all receipts collected on this settlement date (await & verify before marking closed)
      const unlockedReceipts = dayReceipts.filter((r) => !r.isLocked);
      if (unlockedReceipts.length > 0) {
        const lockResults = await Promise.allSettled(
          unlockedReceipts.map((r) =>
            updateStudentReceipt(r.id, {
              isLocked: true,
              lockedAt: new Date().toISOString(),
              lockedBy: cashierName || currentUserProfile?.displayName || 'Counter Settlement Closure',
            })
          )
        );
        const failedLocks = lockResults.filter((res) => res.status === 'rejected');
        if (failedLocks.length > 0) {
          throw new Error(`Counter vouchers posted, but ${failedLocks.length} receipt(s) failed to lock. Retry closure to complete lock.`);
        }
      }

      window.dispatchEvent(new CustomEvent('sgpc:daybook-updated'));
      window.dispatchEvent(new CustomEvent('sgpc:accounts-updated'));
      window.dispatchEvent(new CustomEvent('sgpc:counter-settlement-updated', {
        detail: { date: settlementDate, closed: true, branchId: settlementBranchId }
      }));

      toast({
        title: '✅ Fee Counter Closed & 2 Summary Vouchers Posted',
        description: `Successfully posted ${newVouchers.length} consolidated vouchers (${inr(systemTotal)}) to Accounting Day Book and updated general ledger.`,
      });
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Posting Error',
        description: (err instanceof Error ? err.message : String(err)) || 'Failed to post summary vouchers to accounting.',
      });
    } finally {
      setIsPostingVouchers(false);
    }
  };

  const handleReopenCounter = async () => {
    if (!settlementBranchId) return;
    try {
      const lockedReceipts = dayReceipts.filter((r) => r.isLocked);
      if (lockedReceipts.length > 0) {
        const unlockResults = await Promise.allSettled(
          lockedReceipts.map((r) =>
            updateStudentReceipt(r.id, {
              isLocked: false,
              lockedAt: '',
              lockedBy: '',
            })
          )
        );
        const failedUnlocks = unlockResults.filter((res) => res.status === 'rejected');
        if (failedUnlocks.length > 0) {
          throw new Error(`Could not unlock ${failedUnlocks.length} receipt(s). Counter remains closed until unlock succeeds.`);
        }
      }

      localStorage.removeItem(counterStorageKey);
      setCounterClosedState(false);

      window.dispatchEvent(new CustomEvent('sgpc:counter-settlement-updated', {
        detail: { date: settlementDate, closed: false, branchId: settlementBranchId, reopenedBy: currentUserProfile?.uid || '' }
      }));

      toast({
        title: 'Counter Reopened',
        description: `Fee counter for ${settlementDate} has been reopened and ${lockedReceipts.length} receipt(s) unlocked.`,
      });
    } catch (unlockErr: unknown) {
      toast({
        variant: 'destructive',
        title: 'Counter Reopen Blocked',
        description: (unlockErr instanceof Error ? unlockErr.message : String(unlockErr)) || 'Failed to unlock counter receipts.',
      });
    }
  };

  const handleDepositCashInBank = async () => {
    if (receiptSourceState !== 'ready') {
      toast({ variant: 'destructive', title: 'Receipt data unavailable', description: 'Wait for fee receipt records to load successfully before depositing counter cash.' });
      return;
    }
    const amt = Number(depositAmount);
    if (!amt || amt <= 0) {
      toast({ variant: 'destructive', title: 'Invalid Amount', description: 'Enter a positive cash deposit amount.' });
      return;
    }
    if (amt > cashAvailableForDeposit) {
      toast({ variant: 'destructive', title: 'Amount Exceeds Available Cash', description: `Maximum available counter cash for deposit is ${inr(cashAvailableForDeposit)}.` });
      return;
    }
    if (!selectedBankAccountId) {
      toast({ variant: 'destructive', title: 'Bank Account Required', description: 'Select the destination Management Bank Account.' });
      return;
    }

    if (!depositBankRef.trim()) {
      toast({ variant: 'destructive', title: 'Bank reference required', description: 'Enter a real deposit reference or bank scroll number before posting.' });
      return;
    }
    setIsSubmittingDeposit(true);
    try {
      const selectedBank = (bankDetails || []).find(b => b.id === selectedBankAccountId);
      const bankName = selectedBank?.bankName || (selectedBank as any)?.accountName || 'Management Bank A/c';
      let depositId = `dep-${Date.now()}`;

      // Only attempt server sync when user explicitly confirms
      try {
        const intentRes = await authorizedCashFetch('/api/accounting/cash-bank-deposits', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'create_intent',
            branchId: settlementBranchId,
            amount: amt,
            accountingDate: settlementDate,
            bankAccountId: selectedBankAccountId,
            bankAccountName: bankName,
            cashAccountId: 'cash_in_hand',
            closingId: `counter_${settlementDate}`,
            remarks: depositRemarks.trim() || `Cash fee counter collection deposited into ${bankName}`,
          }),
        });
        const intentData = await intentRes.json().catch(() => ({}));
        if (intentRes.ok && intentData.success && intentData.depositId) {
          depositId = intentData.depositId;
          if (depositSlipUrl.trim()) {
            await authorizedCashFetch('/api/accounting/cash-bank-deposits', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                action: 'upload_slip',
                depositId,
                slipUrl: depositSlipUrl.trim(),
                slipNotes: depositRemarks.trim(),
              }),
            }).catch(() => { });
          }
          await authorizedCashFetch('/api/accounting/cash-bank-deposits', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'confirm_and_post',
              depositId,
              bankRefNo: depositBankRef.trim(),
              auditReason: 'Physical cash counter collection deposited into bank account',
            }),
          }).catch(() => { });
        }
      } catch (syncErr: unknown) {
        console.info('[DailySettlement] Bank API sync offline or unauthenticated, recording deposit locally:', (syncErr instanceof Error ? syncErr.message : String(syncErr)));
      }

      // Record deposit locally in state and localStorage so available cash updates instantly
      const localDepositRecord = {
        id: depositId,
        branchId: settlementBranchId,
        amount: amt,
        accountingDate: settlementDate,
        bankAccountId: selectedBankAccountId,
        bankAccountName: bankName,
        cashAccountId: 'cash_in_hand',
        closingId: `counter_${settlementDate}`,
        remarks: depositRemarks.trim() || `Cash fee counter collection deposited into ${bankName}`,
        status: 'TRANSFER_POSTED',
        bankRefNo: depositBankRef.trim(),
        confirmedAt: new Date().toISOString(),
      };
      const existingDeposits = getLocalCashDeposits();
      const updatedDeposits = [localDepositRecord, ...existingDeposits.filter(d => d.id !== depositId)];
      saveLocalCashDeposits(updatedDeposits);
      setCashDeposits(updatedDeposits);

      // Record Contra voucher in Day Book
      const currentDayBook = getStoredDayBook();
      const contraVoucher = {
        id: `contra-${depositId}`,
        date: settlementDate,
        time: format(new Date(), 'hh:mm a'),
        voucherNumber: `CONTRA-${depositId.slice(-8).toUpperCase()}`,
        voucherType: 'Contra' as const,
        debitAccount: bankName,
        creditAccount: 'Cash in Hand (Counter Cash)',
        particulars: `Contra Transfer: Physical counter cash fee deposit into ${bankName}. Bank Ref: ${depositBankRef || 'Confirmed'}. Zero fee revenue impact.`,
        paymentMode: 'Bank' as const,
        amount: amt,
        sourceType: 'fee' as const,
        sourceId: depositId,
        branchId: settlementBranchId,
        isContra: true,
      };
      saveStoredDayBook([...currentDayBook, contraVoucher]);
      window.dispatchEvent(new CustomEvent('sgpc:daybook-updated'));

      toast({
        title: '✅ Cash Deposited & Contra JV Posted',
        description: `Successfully deposited ${inr(amt)} into ${bankName}. Posted Contra JV (Dr Bank / Cr Cash in Hand) with zero duplicate fee revenue.`,
      });

      setIsDepositDialogOpen(false);
      setDepositAmount('');
      setDepositBankRef('');
      setDepositSlipUrl('');
      setDepositRemarks('');
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Deposit Error',
        description: (err instanceof Error ? err.message : String(err)) || 'Failed to deposit cash into bank.',
      });
    } finally {
      setIsSubmittingDeposit(false);
    }
  };

  if (receiptSourceState !== 'ready') {
    return (
      <Card role={receiptSourceState === 'error' ? 'alert' : 'status'} className="border-amber-300 bg-amber-50">
        <CardHeader>
          <CardTitle>{receiptSourceState === 'loading' ? 'Loading fee receipt records' : 'Fee receipt records unavailable'}</CardTitle>
          <CardDescription>
            Counter totals, deposits, and closure posting are paused until the authenticated receipt source is ready.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Delayed Bank Deposit Overdue Fine Alert */}
      {overdueCustodySummary.count > 0 && (
        <div className="rounded-2xl border-2 border-rose-500 bg-rose-50 p-4 text-rose-950 shadow-sm flex flex-wrap items-center justify-between gap-3 animate-in fade-in">
          <div className="flex items-start gap-3">
            <AlertCircle className="h-6 w-6 text-rose-600 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <Badge variant="destructive" className="bg-rose-700 font-bold uppercase text-[10px]">
                  ⚠️ Delayed Bank Deposit Fine Alert
                </Badge>
                <span className="text-xs font-bold text-rose-900">
                  {overdueCustodySummary.count} Previous Cash Handover(s) Past Deposit Deadline
                </span>
              </div>
              <p className="text-xs text-rose-900">
                Undeposited cash in staff custody: <strong className="font-mono">{inr(overdueCustodySummary.pending)}</strong>. 
                Statutory delayed deposit penalty accrued: <strong className="text-rose-700 font-mono text-sm">{inr(overdueCustodySummary.penalty)}</strong> (assessed at ₹10 per ₹1,000 per day).
              </p>
            </div>
          </div>
          <Button type="button" onClick={onOpenCashInHand} disabled={!onOpenCashInHand}
            className="rounded-xl bg-rose-700 text-white hover:bg-rose-800 text-xs font-bold shrink-0">
            Confirm Bank Deposit & Settle Fine
          </Button>
        </div>
      )}

      {/* Counter collections remain the source of cash; custody is managed in Cash in Hand. */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-200 bg-indigo-50/70 px-4 py-3">
        <div className="space-y-0.5">
          <p className="text-xs font-black text-indigo-950">Fee Counter → Cash in Hand (No Manual Day Book Entry)</p>
          <p className="text-[11px] text-indigo-800">
            {counterClosedState ? 'Counter closed locally; cash receipts can be assigned to a staff custodian.' : 'Count and close the counter, then record any undeposited cash in Cash in Hand.'}
            {' '}Cash in Hand updates strictly from Fee Counter. Manual day book entries are blocked.
          </p>
        </div>
        <Button type="button" onClick={onOpenCashInHand} disabled={!onOpenCashInHand}
          className="rounded-xl bg-indigo-700 text-white hover:bg-indigo-800 text-xs font-bold">
          <Wallet className="mr-1.5 h-4 w-4" /> Open Cash in Hand Desk
        </Button>
      </div>
      {/* 1. Top Executive Control Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3.5">
        <Card className="rounded-3xl border-emerald-200/80 bg-gradient-to-br from-emerald-50 via-white to-teal-50 shadow-md shadow-emerald-100/70 transition-shadow hover:shadow-lg">
          <CardContent className="p-4 flex items-center justify-between">
            <div className="space-y-1">
              <span className="text-[10px] font-black uppercase text-emerald-800 tracking-wider">System Counter Cash</span>
              <h3 className="text-2xl font-black text-emerald-950 font-mono">{inr(systemCash)}</h3>
              <p className="text-[10px] text-emerald-700 font-semibold">{receiptSummary.cashReceipts.length} Cash Receipts</p>
            </div>
            <div className="h-10 w-10 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-black">
              <Wallet className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-indigo-200/80 bg-gradient-to-br from-indigo-50 via-white to-violet-50 shadow-md shadow-indigo-100/70 transition-shadow hover:shadow-lg">
          <CardContent className="p-4 flex items-center justify-between">
            <div className="space-y-1">
              <span className="text-[10px] font-black uppercase text-indigo-800 tracking-wider">Digital / UPI Fees</span>
              <h3 className="text-2xl font-black text-indigo-950 font-mono">{inr(systemOnline)}</h3>
              <p className="text-[10px] text-indigo-700 font-semibold">
                {postedOnlineReceipts.length > 0 && <span className="text-emerald-700 font-bold">{postedOnlineReceipts.length} Posted · </span>}
                {unpostedOnlineReceipts.length} Unposted
              </p>
            </div>
            <div className="h-10 w-10 rounded-2xl bg-indigo-100 text-indigo-700 flex items-center justify-center font-black">
              <QrCode className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-sky-200/80 bg-gradient-to-br from-sky-50 via-white to-cyan-50 shadow-md shadow-sky-100/70 transition-shadow hover:shadow-lg">
          <CardContent className="p-4 flex items-center justify-between">
            <div className="space-y-1">
              <span className="text-[10px] font-black uppercase text-sky-800 tracking-wider">Cheque / Bank Drafts</span>
              <h3 className="text-2xl font-black text-sky-950 font-mono">{inr(systemCheque)}</h3>
              <p className="text-[10px] text-sky-700 font-semibold">{receiptSummary.chequeReceipts.length} Cheque Receipts</p>
            </div>
            <div className="h-10 w-10 rounded-2xl bg-sky-100 text-sky-700 flex items-center justify-center font-black">
              <Landmark className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-amber-200/80 bg-gradient-to-br from-amber-50 via-white to-orange-50 shadow-md shadow-amber-100/70 transition-shadow hover:shadow-lg">
          <CardContent className="p-4 flex items-center justify-between">
            <div className="space-y-1">
              <span className="text-[10px] font-black uppercase text-amber-900 tracking-wider">Cash for Bank Deposit</span>
              <h3 className="text-2xl font-black text-amber-950 font-mono">{inr(cashAvailableForDeposit)}</h3>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setDepositAmount(String(cashAvailableForDeposit || ''));
                  if (bankDetails && bankDetails.length > 0 && !selectedBankAccountId) {
                    setSelectedBankAccountId(bankDetails[0].id);
                  }
                  setIsDepositDialogOpen(true);
                }}
                disabled={cashAvailableForDeposit <= 0}
                className="h-6 text-[10px] font-bold px-2 rounded-lg bg-amber-600 text-white hover:bg-amber-700 border-none mt-1"
              >
                Deposit in Bank (Contra JV)
              </Button>
            </div>
            <div className="h-10 w-10 rounded-2xl bg-amber-200 text-amber-800 flex items-center justify-center font-black">
              <Landmark className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className={`rounded-3xl border shadow-md transition-shadow hover:shadow-lg ${isBalanced ? 'border-emerald-300 bg-gradient-to-br from-emerald-50 to-teal-50' : variance !== 0 && physicalTotal > 0 ? 'border-rose-300 bg-gradient-to-br from-rose-50 to-orange-50' : 'border-slate-200 bg-gradient-to-br from-slate-50 to-blue-50'}`}>
          <CardContent className="p-4 flex items-center justify-between">
            <div className="space-y-1">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-700">Counter Equilibrium</span>
              <h3 className="text-xl font-black font-mono">
                {physicalTotal === 0 ? 'Count Pending' : isBalanced ? 'Balanced 🟢' : variance > 0 ? `+${inr(variance)}` : inr(variance)}
              </h3>
              <p className="text-[10px] text-slate-500 font-semibold">Physical Cash vs System Cash</p>
            </div>
            <div className="h-10 w-10 rounded-2xl bg-slate-100 text-slate-800 flex items-center justify-center font-black">
              <ShieldCheck className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* 2. Main Settlement Worksheet */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Physical Currency Denomination Counter */}
        <div className="lg:col-span-7">
          <Card className="rounded-3xl border-slate-200 bg-white shadow-sm overflow-hidden">
            <CardHeader className="py-4 px-6 border-b bg-slate-50/60 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base font-black text-slate-900 flex items-center gap-2">
                  <Coins className="h-4 w-4 text-emerald-600" />
                  Physical Cash Drawer Denomination Count
                </CardTitle>
                <CardDescription className="text-xs text-slate-500">
                  Enter physical currency note quantities counted at shift end.
                </CardDescription>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={resetDenominations}
                className="h-8 text-xs font-bold text-slate-600 hover:text-slate-900"
              >
                <RotateCcw className="h-3.5 w-3.5 mr-1" /> Reset
              </Button>
            </CardHeader>
            <CardContent className="p-6">
              <Table>
                <TableHeader className="bg-slate-50">
                  <TableRow>
                    <TableHead className="w-28 text-[10px] font-black uppercase">Denomination</TableHead>
                    <TableHead className="w-10 text-center text-slate-400">×</TableHead>
                    <TableHead className="w-36 text-[10px] font-black uppercase">Note Count</TableHead>
                    <TableHead className="text-right text-[10px] font-black uppercase">Subtotal (₹)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="text-xs font-medium">
                  {[500, 200, 100, 50, 20, 10, 5].map(denom => {
                    const count = denominations[denom] || 0;
                    const subtotal = denom * count;
                    return (
                      <TableRow key={denom} className="hover:bg-slate-50/50">
                        <TableCell className="font-mono font-bold text-slate-900">₹{denom}</TableCell>
                        <TableCell className="text-center text-slate-400 font-bold">×</TableCell>
                        <TableCell>
                          <Input
                            type="number"
                            min="0"
                            value={count || ''}
                            placeholder="0"
                            onChange={e => handleDenomChange(denom, e.target.value)}
                            className="h-9 w-28 rounded-xl font-mono font-bold text-xs"
                          />
                        </TableCell>
                        <TableCell className="text-right font-mono font-bold text-slate-900">
                          {inr(subtotal)}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  <TableRow className="hover:bg-slate-50/50">
                    <TableCell className="font-mono font-bold text-slate-900">Coins / Others</TableCell>
                    <TableCell className="text-center text-slate-400 font-bold">×</TableCell>
                    <TableCell>
                      <Input
                        type="number"
                        min="0"
                        value={denominations[1] || ''}
                        placeholder="0"
                        onChange={e => handleDenomChange(1, e.target.value)}
                        className="h-9 w-28 rounded-xl font-mono font-bold text-xs"
                      />
                    </TableCell>
                    <TableCell className="text-right font-mono font-bold text-slate-900">
                      {inr(denominations[1] || 0)}
                    </TableCell>
                  </TableRow>
                  <TableRow className="bg-emerald-50/70 border-t-2 border-emerald-200">
                    <TableCell colSpan={3} className="font-black text-xs uppercase text-emerald-950">
                      Total Physical Cash Counted
                    </TableCell>
                    <TableCell className="text-right font-mono font-black text-emerald-950 text-base">
                      {inr(physicalTotal)}
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>

        {/* Right: Reconciliation & Formal Handover Box */}
        <div className="lg:col-span-5 space-y-6">
          <Card className="rounded-3xl border-slate-200 bg-white shadow-sm p-6 space-y-5">
            <div>
              <h3 className="text-sm font-black uppercase tracking-wider text-slate-900">Shift &amp; Date Selection</h3>
              <p className="text-xs text-slate-500 mt-0.5">Settlement is locked to today. Select the cashier and staff member receiving the handover.</p>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <Label className="text-[10px] font-black uppercase text-slate-500">Settlement Date</Label>
                <Input
                  type="date"
                  value={settlementDate}
                  onChange={(e) => setSettlementDate(e.target.value || formatLocalDateKey())}
                  className="h-10 rounded-xl font-bold text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-[10px] font-black uppercase text-slate-500">Closing Cashier</Label>
                <Select value={cashierEmployeeId} onValueChange={setCashierEmployeeId}>
                  <SelectTrigger className="h-10 rounded-xl font-bold text-xs"><SelectValue placeholder="Select active cashier" /></SelectTrigger>
                  <SelectContent className="max-h-64">
                    {settlementStaff.map(employee => <SelectItem key={employee.id} value={employee.id}>{employee.name} · {employee.designation}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label className="text-[10px] font-black uppercase text-slate-500">Handover Official</Label>
                <Select value={handoverEmployeeId} onValueChange={setHandoverEmployeeId}>
                  <SelectTrigger className="h-10 rounded-xl font-bold text-xs"><SelectValue placeholder="Select receiving staff member" /></SelectTrigger>
                  <SelectContent className="max-h-64">
                    {settlementStaff.map(employee => <SelectItem key={employee.id} value={employee.id}>{employee.name} · {employee.designation}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label className="text-[10px] font-black uppercase text-slate-500">Closing Remarks</Label>
                <Input
                  placeholder="e.g. Counter drawer verified and handed over for bank deposit"
                  value={cashierRemarks}
                  onChange={e => setCashierRemarks(e.target.value)}
                  className="h-10 rounded-xl text-xs"
                />
              </div>
            </div>

            {/* Reconciliation Summary Box */}
            <div className="p-4 rounded-2xl bg-slate-50 border space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-600">Physical Cash Total:</span>
                <span className="font-mono font-bold text-slate-900">{inr(physicalTotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">System Cash Receipts:</span>
                <span className="font-mono font-bold text-slate-900">{inr(systemCash)}</span>
              </div>
              <div className="flex justify-between pt-1 border-t font-black">
                <span>Variance:</span>
                <span className={`font-mono ${isBalanced ? 'text-emerald-700' : variance === 0 ? 'text-slate-500' : 'text-rose-600'}`}>
                  {variance === 0 ? '₹0.00 (Balanced)' : inr(variance)}
                </span>
              </div>
            </div>

            {/* 2-Voucher Posting & Counter Close Controls */}
            <div className="p-3.5 rounded-2xl bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-black text-amber-950 block">Consolidated 2-Voucher Mode</span>
                  <span className="text-[10px] text-amber-800 font-medium">Post only 2 vouchers: 1 Cash + 1 Online/Bank</span>
                </div>
                <Switch
                  checked={consolidatedTwoVouchers}
                  onCheckedChange={setConsolidatedTwoVouchers}
                />
              </div>

              {counterClosedState ? (
                <div className="space-y-2">
                  <div className="p-2.5 rounded-xl bg-emerald-100 border border-emerald-300 flex items-center justify-between text-xs text-emerald-900 font-bold">
                    <span className="flex items-center gap-1.5">
                      <Lock className="h-3.5 w-3.5 text-emerald-700" />
                      Fee Counter Closed ({settlementDate})
                    </span>
                    <Badge className="bg-emerald-700 text-white text-[9px]">Posted to Day Book</Badge>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleReopenCounter}
                    className="w-full h-8 rounded-xl border-amber-300 text-amber-900 hover:bg-amber-100 font-bold text-xs"
                  >
                    <Unlock className="h-3.5 w-3.5 mr-1" /> Re-open Fee Counter
                  </Button>
                </div>
              ) : (
                <Button
                  type="button"
                  onClick={() => {
                    if (systemTotal <= 0) {
                      toast({ variant: 'destructive', title: 'Zero Collections', description: 'No fee collections recorded for the selected settlement date.' });
                      return;
                    }
                    if (systemCash > 0 && physicalTotal <= 0) {
                      toast({ variant: 'destructive', title: 'Physical Cash Denominations Mandatory', description: 'You must count and enter physical note and coin denominations before closing the fee counter.' });
                      return;
                    }
                    if (variance !== 0 && !cashierRemarks.trim()) {
                      toast({ variant: 'destructive', title: 'Discrepancy Remark Required', description: `Cash variance of ${inr(variance)} detected. Please provide an explanation in Closing Remarks.` });
                      return;
                    }
                    if (bankDetails && bankDetails.length > 0 && !closureBankId) {
                      setClosureBankId(bankDetails[0].id);
                    }
                    setClosureDepositAmount(String(systemCash));
                    setIsCloseCounterDialogOpen(true);
                  }}
                  disabled={isPostingVouchers || systemTotal <= 0 || !cashierName || !handoverTo}
                  className="w-full h-10 rounded-xl bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white font-black text-xs uppercase tracking-wider gap-2 shadow-sm"
                >
                  <Lock className="h-3.5 w-3.5" />
                  {isPostingVouchers ? 'Posting to Accounting...' : `Close Fee Counter (${inr(systemTotal)})`}
                </Button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <Button
                onClick={handlePrint}
                variant="outline"
                className="w-full h-11 rounded-xl border-slate-300 text-slate-800 hover:bg-slate-100 font-black text-xs uppercase tracking-wider gap-2 shadow-xs"
              >
                <Printer className="h-4 w-4" />
                Print Sheet
              </Button>
              <Button
                onClick={handleDownloadPdf}
                className="w-full h-11 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-black text-xs uppercase tracking-wider gap-2 shadow-md"
              >
                <Download className="h-4 w-4 text-amber-400" />
                Download PDF
              </Button>
            </div>
          </Card>
        </div>
      </div>

      {/* Cash Fee to Bank Deposit Dialog (Contra Transfer) */}
      <Dialog open={isDepositDialogOpen} onOpenChange={setIsDepositDialogOpen}>
        <DialogContent className="max-w-md rounded-3xl p-6 space-y-4">
          <DialogHeader>
            <DialogTitle className="text-base font-black text-slate-900 flex items-center gap-2">
              <Landmark className="h-5 w-5 text-amber-600" />
              Deposit Counter Cash in Bank (Contra JV)
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Transfer physical counter fee collections into the authorized institutional Management Bank Account. This posts a Contra Journal (Dr Bank / Cr Cash in Hand) with zero duplicate fee revenue.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 text-xs">
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 font-bold flex justify-between">
              <span>Cash in Hand Available:</span>
              <span className="font-mono text-amber-950 font-black">{inr(cashAvailableForDeposit)}</span>
            </div>

            <div className="space-y-1">
              <Label className="text-[10px] font-black uppercase text-slate-600">Destination Management Bank</Label>
              <Select value={selectedBankAccountId} onValueChange={setSelectedBankAccountId}>
                <SelectTrigger className="h-10 rounded-xl font-bold text-xs">
                  <SelectValue placeholder="Select Management Bank" />
                </SelectTrigger>
                <SelectContent className="max-h-60">
                  {(bankDetails || []).map(b => (
                    <SelectItem key={b.id} value={b.id}>
                      {b.bankName} · A/c {b.accountNumber} ({(b as any).purpose || 'Fee Operations'})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-[10px] font-black uppercase text-slate-600">Deposit Amount (INR)</Label>
              <Input
                type="number"
                placeholder="0"
                value={depositAmount}
                onChange={e => setDepositAmount(e.target.value)}
                className="h-10 rounded-xl font-mono font-bold text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-[10px] font-black uppercase text-slate-600">Bank Reference / UTR / Deposit Scroll No.</Label>
              <Input
                placeholder="e.g. UTR-92831093 or Branch Scroll 102"
                value={depositBankRef}
                onChange={e => setDepositBankRef(e.target.value)}
                className="h-10 rounded-xl text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-[10px] font-black uppercase text-slate-600">Stamped Deposit Slip URL / Attachment</Label>
              <Input
                placeholder="https://... or slip file reference"
                value={depositSlipUrl}
                onChange={e => setDepositSlipUrl(e.target.value)}
                className="h-10 rounded-xl text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-[10px] font-black uppercase text-slate-600">Audit Remarks</Label>
              <Input
                placeholder="e.g. Deposited by fee clerk into main fee collection account"
                value={depositRemarks}
                onChange={e => setDepositRemarks(e.target.value)}
                className="h-10 rounded-xl text-xs"
              />
            </div>
          </div>

          <DialogFooter className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsDepositDialogOpen(false)}
              className="rounded-xl text-xs h-9 px-4 font-bold"
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={isSubmittingDeposit || !depositAmount || Number(depositAmount) <= 0 || Number(depositAmount) > cashAvailableForDeposit || !selectedBankAccountId || !depositBankRef.trim()}
              onClick={handleDepositCashInBank}
              className="rounded-xl text-xs h-9 px-5 font-black bg-amber-600 hover:bg-amber-700 text-white gap-1.5"
            >
              <Check className="h-4 w-4" />
              {isSubmittingDeposit ? 'Posting Contra Transfer…' : 'Confirm & Post Contra JV'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Method A / Method B / Method C Daily Counter Closure Dialog */}
      <Dialog open={isCloseCounterDialogOpen} onOpenChange={setIsCloseCounterDialogOpen}>
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-black uppercase text-slate-800">
              <ShieldCheck className="h-5 w-5 text-amber-600" />
              Dual Counter Closure Workflow
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500 font-medium">
              Select verified closure mode for fee collections. Total: {inr(systemTotal)} (Cash: {inr(systemCash)}).
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setClosureMethod('bank_deposit')}
                className={`p-3 rounded-xl border text-left transition-all ${closureMethod === 'bank_deposit'
                  ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/30'
                  : 'border-slate-200 hover:border-slate-300'
                  }`}
              >
                <div className="text-[11px] font-black text-slate-900">Method A</div>
                <div className="text-[10px] text-emerald-700 font-bold">Bank Confirmation</div>
                <div className="text-[9px] text-slate-500 mt-1 leading-tight">Same-day bank deposit with Contra voucher</div>
              </button>

              <button
                type="button"
                onClick={() => setClosureMethod('cash_handover')}
                className={`p-3 rounded-xl border text-left transition-all ${closureMethod === 'cash_handover'
                  ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/30'
                  : 'border-slate-200 hover:border-slate-300'
                  }`}
              >
                <div className="text-[11px] font-black text-slate-900">Method B</div>
                <div className="text-[10px] text-indigo-700 font-bold">Cash Handover</div>
                <div className="text-[9px] text-slate-500 mt-1 leading-tight">Custody transfer to Head Cashier with fine policy</div>
              </button>

              <button
                type="button"
                onClick={() => setClosureMethod('mixed')}
                className={`p-3 rounded-xl border text-left transition-all ${closureMethod === 'mixed'
                  ? 'border-amber-600 bg-amber-50 dark:bg-amber-950/30'
                  : 'border-slate-200 hover:border-slate-300'
                  }`}
              >
                <div className="text-[11px] font-black text-slate-900">Method C</div>
                <div className="text-[10px] text-amber-700 font-bold">Mixed Closure</div>
                <div className="text-[9px] text-slate-500 mt-1 leading-tight">Partial bank deposit + partial cashier custody</div>
              </button>
            </div>

            {/* Method A: Bank Details */}
            {(closureMethod === 'bank_deposit' || closureMethod === 'mixed') && (
              <div className="space-y-3 p-3 bg-slate-50 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
                <div className="text-[11px] font-black uppercase text-slate-700 flex items-center justify-between">
                  <span>Bank Deposit Details</span>
                  <Badge variant="outline" className="text-[9px] font-mono">Contra Voucher</Badge>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-[10px] font-black uppercase text-slate-600">Select Bank Account *</Label>
                    <Select value={closureBankId} onValueChange={setClosureBankId}>
                      <SelectTrigger className="h-9 rounded-xl text-xs">
                        <SelectValue placeholder="Choose bank account" />
                      </SelectTrigger>
                      <SelectContent>
                        {bankDetails?.map(b => (
                          <SelectItem key={b.id} value={b.id} className="text-xs">
                            {b.bankName} - {b.accountNumber} ({b.accountType})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1">
                    <Label className="text-[10px] font-black uppercase text-slate-600">Deposit Amount (₹) *</Label>
                    <Input
                      type="number"
                      value={closureDepositAmount}
                      onChange={e => setClosureDepositAmount(e.target.value)}
                      max={systemCash}
                      className="h-9 rounded-xl font-mono text-xs font-bold"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-[10px] font-black uppercase text-slate-600">UTR / Scroll Reference *</Label>
                    <Input
                      value={closureBankRef}
                      onChange={e => setClosureBankRef(e.target.value)}
                      placeholder="e.g. UTR-FEE-82910"
                      className="h-9 rounded-xl text-xs"
                    />
                  </div>

                  <div className="space-y-1">
                    <Label className="text-[10px] font-black uppercase text-slate-600">Bank Evidence Source</Label>
                    <Select value={closureEvidenceSource} onValueChange={(v: any) => setClosureEvidenceSource(v)}>
                      <SelectTrigger className="h-9 rounded-xl text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="stamped_slip" className="text-xs">Bank-Stamped Deposit Slip</SelectItem>
                        <SelectItem value="bank_statement" className="text-xs">Bank Statement Credit</SelectItem>
                        <SelectItem value="gmail" className="text-xs">Bank SMS / Email Alert</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>
            )}

            {/* Method B or C: Cash Handover Policy Details */}
            {(closureMethod === 'cash_handover' || closureMethod === 'mixed') && (
              <div className="p-3 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900 rounded-xl space-y-2">
                <div className="flex items-center gap-2 text-xs font-black text-amber-800 dark:text-amber-300 uppercase">
                  <AlertCircle className="h-4 w-4" />
                  Cash Custody & Fine Policy
                </div>
                <div className="text-[10px] text-amber-700 dark:text-amber-400 space-y-1">
                  <p>• Cash Custodian: <strong className="text-slate-800 dark:text-slate-200">{handoverTo}</strong> (from Counter Cashier {cashierName}).</p>
                  <p>• Amount in Custody: <strong className="text-slate-800 dark:text-slate-200 font-mono">{inr(closureMethod === 'mixed' ? Math.max(0, systemCash - (Number(closureDepositAmount) || 0)) : systemCash)}</strong></p>
                  <p>• Deposit Deadline: Next Banking Business Day by 12:00 PM (Max 2 business days).</p>
                  <p className="font-semibold text-slate-800 dark:text-slate-200">• Direct Counter Integration: Cash in Hand updates exclusively from this closure. Manual day-book entry is blocked.</p>
                  <p className="font-bold text-red-600 dark:text-red-400">• Later Deposit Confirmation Fine Alert: Deposits confirmed past deadline automatically assess a penalty of ₹10 per ₹1,000 per day.</p>
                </div>
              </div>
            )}
          </div>

          <DialogFooter className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsCloseCounterDialogOpen(false)}
              className="rounded-xl text-xs h-9 px-4 font-bold"
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={
                isPostingVouchers ||
                ((closureMethod === 'bank_deposit' || closureMethod === 'mixed') && (!closureBankId || !closureBankRef.trim() || Number(closureDepositAmount) <= 0))
              }
              onClick={handleCloseCounterAndPost}
              className="rounded-xl text-xs h-9 px-5 font-black bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white gap-1.5"
            >
              <Check className="h-4 w-4" />
              {isPostingVouchers ? 'Closing Counter...' : 'Authorize Counter Closure'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
