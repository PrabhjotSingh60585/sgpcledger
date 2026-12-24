'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useFirestore } from '@/firebase/provider';
import { doc, getDoc } from 'firebase/firestore';
import type { Student, StudentReceipt, ClassFee, AdvanceProof } from '@/lib/types';
import { scanPaymentProof } from '@/lib/ai/document-scan';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { 
  Search, 
  Calculator,
  ChevronRight,
  Camera,
  Upload,
  Trash2,
  X,
  RotateCcw,
  UserCircle2,
  CreditCard,
  Printer,
  ShieldAlert,
  Save,
  Landmark,
  UserCog,
  BusFront,
  TicketPercent,
  Receipt,
  Layers,
  ShieldCheck,
  Calendar,
  Lock,
  Unlock,
  Pencil,
  Ban,
  BookOpenCheck,
  FileImage,
  Eye,
  CheckCircle2,
  AlertTriangle
} from 'lucide-react';
import { format } from 'date-fns';
import { useToast } from '@/hooks/use-toast';
import { Checkbox } from '@/components/ui/checkbox';
import { StudentPaymentQrDialog } from './student-payment-qr-dialog';
import { StudentAcademicActions } from '@/components/students/student-academic-actions';
import { DynamicUpiPaymentCard } from './dynamic-upi-payment-card';
import { cn } from '@/lib/utils';
import Image from 'next/image';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { EditReceiptDialog } from './edit-receipt-dialog';
import { PrintReceiptDialog } from './print-receipt-dialog';
import { ReceiptBookCalibrationDialog } from './receipt-book-calibration-dialog';
import { getStoredAccounts, getStoredDayBook, getStoredJournalVouchers } from '@/lib/accounts-store';
import { isEligibleFeeBankAccount } from '@/lib/fee-bank-eligibility';
import { OverrideStudentDetailsDialog } from './override-student-details-dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import {
  FISCAL_MONTHS,
  getAdmissionAdjustedMonthlyFee,
  getAdmissionMonthBillingWindow,
  getAdmissionMonthFeePercent,
  getStudentFeeStructureStartMonthIndex,
  isCountableReceipt,
} from '@/lib/fee-calculation';
import { formatLocalDateKey } from '@/lib/fee-counter-receipt-summary';
import {
  getNextSequentialCashReceiptNumber,
  readLocalReceiptBookCalibration,
  writeLocalReceiptBookCalibration,
  type CashReceiptBookCalibration,
} from '@/lib/receipt-sequence';
import { integerDecimalFormatter as currencyFormatter } from '@/lib/indian-number-formatters';


const MONTHS = [
  'April', 'May', 'June', 'July', 'August', 'September', 
  'October', 'November', 'December', 'January', 'February', 'March'
];

interface FeeHeadRow {
  id: string;
  name: string;
  dueAmount: number;
  paidAmount: number;
  selected: boolean;
  isTransport?: boolean;
  grossTransportDue?: number;
  transportDiscountAmount?: number;
  transportDiscountNote?: string;
}

export function StudentFeeLedger({ 
  student: initialStudent, 
  onBack 
}: { 
  student: Student | null; 
  onBack: () => void 
}) {
  const { 
    classFees, 
    studentReceipts, 
    students, 
    feeStructures, 
    bankDetails, 
    addStudentReceipt, 
    feeDiscounts, 
    cancelStudentReceipt,
    deleteStudentReceipt, 
    updateStudentReceipt,
    currentBranchId,
    currentUserRole, 
    currentUserProfile,
    transportRoutes,
    updateStudent
  } = useData();
  const db = useFirestore();
  const [receiptPrefix, setReceiptPrefix] = React.useState('REC');
  const { toast } = useToast();
  
  const [currentStudent, setCurrentStudent] = React.useState<Student | null>(initialStudent);
  const [selectedMonth, setSelectedMonth] = React.useState('March');
  const [admissionMonthFeePercent, setAdmissionMonthFeePercent] = React.useState('100');
  const [isSavingAdmissionFeeAdjustment, setIsSavingAdmissionFeeAdjustment] = React.useState(false);
  const [collectionDate, setSelectedDate] = React.useState(() => formatLocalDateKey());
  const [isSearchOpen, setIsSearchOpen] = React.useState(false);
  const [isProcessing, setIsProcessing] = React.useState(false);
  const [printReceipt, setPrintReceipt] = React.useState<StudentReceipt | null>(null);

  const isAdmin = currentUserRole === 'admin' || (currentUserRole as string) === 'superadmin';
  const isBranch = currentUserRole === 'branch' || (currentUserRole as string) === 'branch_manager';
  const canManageReceipts = isAdmin || isBranch;

  // Ledger calculation state
  const [feeHeads, setFeeHeads] = React.useState<FeeHeadRow[]>([]);
  
  // Tuition Concession State
  const [selectedDiscountId, setSelectedDiscountId] = React.useState<string>('none');
  const [manualDiscountAmount, setManualDiscountAmount] = React.useState<number>(0);

  // Individual Student Transport Concession State
  const [transportDiscountMode, setTransportDiscountMode] = React.useState<
    'profile' | 'none' | 'percent_100' | 'percent_50' | 'percent_25' | 'custom_percent' | 'custom_fixed'
  >('profile');
  const [customTransportDiscountVal, setCustomTransportDiscountVal] = React.useState<number>(0);
  const [customTransportDiscountReason, setCustomTransportDiscountReason] = React.useState<string>('');
  const [isSavingTransportToProfile, setIsSavingTransportToProfile] = React.useState(false);

  // Check if fee counter is settled & closed for collectionDate
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const checkClosed = () => {
      try {
        const branchKey = (currentStudent as any)?.branchId || 'central';
        const dateKey = collectionDate || formatLocalDateKey();
        const key = 'sgpc_fee_counter_closed_' + branchKey + '_' + dateKey;
        const key2 = 'sgpc_fee_counter_closed_central_' + dateKey;
        setIsCounterClosedForDate(!!(localStorage.getItem(key) || localStorage.getItem(key2)));
      } catch {
        setIsCounterClosedForDate(false);
      }
    };

    checkClosed();
    const handler = () => checkClosed();
    window.addEventListener('storage', handler);
    window.addEventListener('sgpc:counter-settlement-updated', handler);
    return () => {
      window.removeEventListener('storage', handler);
      window.removeEventListener('sgpc:counter-settlement-updated', handler);
    };
  }, [collectionDate, currentStudent]);

  // Settlement and receipt state
  const [isCounterClosedForDate, setIsCounterClosedForDate] = React.useState(false);
  const [manualReceiptNo, setManualReceiptNo] = React.useState('');
  const [paymentMode, setPaymentMode] = React.useState<'Cash' | 'Cheque' | 'UPI' | 'Card' | 'NEFT' | 'Razorpay'>('Cash');
  const [receivingBankId, setReceivingBankId] = React.useState('');
  const [isBookCalibrationOpen, setIsBookCalibrationOpen] = React.useState(false);
  const [allowAdminManualOverride, setAllowAdminManualOverride] = React.useState(false);
  const [receiptBookCalibration, setReceiptBookCalibration] = React.useState<CashReceiptBookCalibration | null>(null);
  const [isReceiptSeqLocked, setIsReceiptSeqLocked] = React.useState(false);

  // Restore local receipt sequence lock per branch
  React.useEffect(() => {
    try {
      const key = `sgpc_receipt_seq_lock_${currentStudent?.branchId || 'default'}`;
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.locked) {
          setIsReceiptSeqLocked(true);
          return;
        }
      }
      setIsReceiptSeqLocked(false);
    } catch {
      setIsReceiptSeqLocked(false);
    }
  }, [currentStudent?.branchId]);

  // Cancel Receipt Dialog state (requires cancelled real receipt photo, never deletes from history)
  const [cancelTargetReceipt, setCancelTargetReceipt] = React.useState<StudentReceipt | null>(null);
  const [cancelReasonInput, setCancelReasonInput] = React.useState('');
  const [cancelPhotoProof, setCancelPhotoProof] = React.useState<AdvanceProof | null>(null);
  const [isCancellingReceipt, setIsCancellingReceipt] = React.useState(false);
  const [cameraForCancel, setCameraForCancel] = React.useState(false);
  const [previewCancelledReceipt, setPreviewCancelledReceipt] = React.useState<StudentReceipt | null>(null);

  // Filter of bank must allow to use ONLY banks that have a ledger from the previous one month with fee
  const { availableFeeBanks, bankFeeLedgerMap } = React.useMemo(() => {
    const masterAccs = getStoredAccounts();
    const branchScope = currentStudent?.branchId || '';
    const dayBook = getStoredDayBook();
    const jvs = getStoredJournalVouchers();

    // Determine the "previous 1 month" date threshold (within the past 35 days)
    const now = new Date();
    const oneMonthAgo = new Date();
    oneMonthAgo.setDate(now.getDate() - 35);
    const oneMonthAgoStr = oneMonthAgo.toISOString().split('T')[0];

    // Map bank identifiers to fee ledger activity count in the past month
    const feeCounts = new Map<string, number>();

    const recordFeeActivity = (bankKey: string) => {
      if (!bankKey) return;
      const cleanKey = bankKey.toLowerCase().trim();
      feeCounts.set(cleanKey, (feeCounts.get(cleanKey) || 0) + 1);
    };

    // 1. Fee Receipts collected in the previous one month
    (studentReceipts || []).forEach((r: StudentReceipt) => {
      const rDate = r.receiptDate || r.transactionDate || r.receivedOn || r.createdAt || '';
      if (rDate && rDate >= oneMonthAgoStr) {
        if (r.bankAccountId) recordFeeActivity(r.bankAccountId);
        if (r.bankName) recordFeeActivity(r.bankName);
        if (r.sourceBank) recordFeeActivity(r.sourceBank);
      }
    });

    // 2. Day Book entries in the previous one month referencing Fee
    const feeKeywords = /\b(fee|tuition|admission|student|annual|exam|transport fee|school)\b/i;
    (dayBook || []).forEach((d) => {
      const dDate = d.date || '';
      if (dDate && dDate >= oneMonthAgoStr) {
        const text = `${d.particulars || ''} ${d.voucherType || ''} ${d.sourceType || ''}`;
        if (d.sourceType === 'fee' || feeKeywords.test(text)) {
          if (d.debitAccount) recordFeeActivity(d.debitAccount);
          if (d.creditAccount) recordFeeActivity(d.creditAccount);
        }
      }
    });

    // 3. Journal Vouchers in the previous one month referencing Fee
    (jvs || []).forEach((jv) => {
      const jvDate = jv.date || '';
      if (jvDate && jvDate >= oneMonthAgoStr) {
        const hasFeeContext = feeKeywords.test(jv.narration || '');
        (jv.entries || []).forEach((e) => {
          if (hasFeeContext || feeKeywords.test(e.accountName || '')) {
            if (e.accountId) recordFeeActivity(e.accountId);
            if (e.accountName) recordFeeActivity(e.accountName);
          }
        });
      }
    });

    // Candidate active bank accounts
    const candidates = masterAccs.filter((acc) => {
      if (!acc.isActive) return false;
      if (!isEligibleFeeBankAccount(acc)) return false;
      const matchesBranch = !branchScope || !acc.branchId || acc.branchId.toLowerCase() === branchScope.toLowerCase();
      return matchesBranch;
    });

    // Strictly filter to banks with previous 1 month fee ledger activity:
    const filteredWithPreviousMonthFeeLedger = candidates.filter((acc) => {
      const idMatch = feeCounts.get(acc.id.toLowerCase().trim()) || 0;
      const nameMatch = feeCounts.get(acc.name.toLowerCase().trim()) || 0;
      const codeMatch = acc.code ? (feeCounts.get(acc.code.toLowerCase().trim()) || 0) : 0;
      return (idMatch + nameMatch + codeMatch) > 0;
    });

    // If banks with previous month fee ledger exist, STRICTLY use them!
    const banksToUse = filteredWithPreviousMonthFeeLedger.length > 0
      ? filteredWithPreviousMonthFeeLedger
      : candidates;

    return {
      availableFeeBanks: banksToUse,
      bankFeeLedgerMap: feeCounts,
    };
  }, [studentReceipts, currentStudent?.branchId]);

  React.useEffect(() => {
    if (!receivingBankId && availableFeeBanks.length > 0) {
      setReceivingBankId(availableFeeBanks[0].id);
    }
  }, [availableFeeBanks, receivingBankId]);
  const [sourceBankName, setSourceBankName] = React.useState('');
  const [referenceNo, setReferenceNo] = React.useState('');
  const [authorizedBy, setAuthorizedBy] = React.useState('Not Selected');
  const [narration, setNarration] = React.useState('');
  const [receiptProofs, setReceiptProofs] = React.useState<AdvanceProof[]>([]);

  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const [showCamera, setShowCamera] = React.useState(false);

  // Sync currentStudent if initialStudent or students list changes
  React.useEffect(() => {
    if (initialStudent) {
      const live = students?.find(s => s.id === initialStudent.id);
      setCurrentStudent(live || initialStudent);
    }
  }, [initialStudent, students]);

  React.useEffect(() => {
    if (!currentStudent) return;
    const feePercent = getAdmissionMonthFeePercent(currentStudent);
    setAdmissionMonthFeePercent(String(feePercent));
    const admissionStartMonth = getAdmissionMonthBillingWindow(currentStudent.admissionDate).startMonthIndex;
    const startMonthIndex = Math.max(admissionStartMonth, getStudentFeeStructureStartMonthIndex(currentStudent));
    if (startMonthIndex < MONTHS.length && MONTHS.indexOf(selectedMonth) < startMonthIndex) {
      setSelectedMonth(MONTHS[startMonthIndex]);
    }
  }, [currentStudent?.id, currentStudent?.admissionDate, currentStudent?.admissionMonthFeePercent, currentStudent?.feeStructureStartMonth]);

  const admissionMonthWindow = React.useMemo(
    () => getAdmissionMonthBillingWindow(currentStudent?.admissionDate),
    [currentStudent?.admissionDate],
  );
  const feeStructureStartMonthIndex = React.useMemo(
    () => Math.max(admissionMonthWindow.startMonthIndex, currentStudent ? getStudentFeeStructureStartMonthIndex(currentStudent) : 0),
    [admissionMonthWindow.startMonthIndex, currentStudent],
  );

  const studentClass = React.useMemo(() => 
    currentStudent ? classFees?.find(cf => cf.id === currentStudent.classId) : null,
  [classFees, currentStudent]);

  const userReceipts = React.useMemo(() => 
    currentStudent 
      ? (studentReceipts || []).filter(r => r.studentId === currentStudent.id)
        .sort((a,b) => new Date(b.receivedOn).getTime() - new Date(a.receivedOn).getTime())
      : [],
  [studentReceipts, currentStudent]);


  // Payment history filters
  const [historyMonthFilter, setHistoryMonthFilter] = React.useState('all');
  const [historyModeFilter, setHistoryModeFilter] = React.useState('all');

  const receiptHistoryMonths = React.useMemo(() => {
    const months = new Map<string, string>();
    userReceipts.forEach(receipt => {
      const date = new Date(receipt.transactionDate || receipt.receivedOn);
      if (Number.isNaN(date.getTime())) return;
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      if (!months.has(key)) {
        months.set(key, date.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }));
      }
    });
    return Array.from(months.entries())
      .map(([value, label]) => ({ value, label }))
      .sort((a, b) => b.value.localeCompare(a.value));
  }, [userReceipts]);

  const receiptHistoryModes = React.useMemo(() => {
    const modes = new Set<string>();
    userReceipts.forEach(receipt => {
      const mode = receipt.mode || receipt.paymentMode;
      if (mode) modes.add(String(mode));
    });
    return Array.from(modes).sort();
  }, [userReceipts]);

  const filteredReceipts = React.useMemo(() => {
    return userReceipts.filter(receipt => {
      if (historyMonthFilter !== 'all') {
        const date = new Date(receipt.transactionDate || receipt.receivedOn);
        if (Number.isNaN(date.getTime())) return false;
        const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
        if (key !== historyMonthFilter) return false;
      }
      if (historyModeFilter !== 'all') {
        const mode = receipt.mode || receipt.paymentMode || '';
        if (String(mode).toLowerCase() !== historyModeFilter.toLowerCase()) return false;
      }
      return true;
    });
  }, [userReceipts, historyMonthFilter, historyModeFilter]);

  const hasActiveHistoryFilter = historyMonthFilter !== 'all' || historyModeFilter !== 'all';

  const [expandedReceiptId, setExpandedReceiptId] = React.useState<string | null>(null);

  const studentFeeStructure = React.useMemo(() => {
    if (!currentStudent || !feeStructures?.length) return null;
    return (currentStudent.feeStructureId && feeStructures.find(fs => fs.id === currentStudent.feeStructureId))
      || feeStructures.find(fs => fs.classId === currentStudent.classId && (fs.section === currentStudent.section || fs.section === 'All' || !fs.section))
      || feeStructures.find(fs => fs.classId === currentStudent.classId)
      || null;
  }, [currentStudent, feeStructures]);

  const monthlyFeeBreakdown = React.useMemo(() => {
    if (!studentFeeStructure) return [];
    const remainingByHead = new Map<string, number[]>();
    const feePercent = currentStudent ? getAdmissionMonthFeePercent(currentStudent) : 100;
    const monthlyRows = MONTHS.map((month, monthIndex) => {
      let defaultDue = 0;
      const monthHeadAmounts = new Map<string, number>();
      studentFeeStructure.heads.forEach(head => {
        const configuredAmount = Math.max(0, Number(head.monthlyAmounts?.[month]) || 0);
        const amount = monthIndex < feeStructureStartMonthIndex
          ? 0
          : getAdmissionAdjustedMonthlyFee(
            configuredAmount,
            monthIndex,
            admissionMonthWindow.adjustmentMonthIndex,
            feePercent,
          );
        defaultDue += amount;
        monthHeadAmounts.set(head.name, amount);
      });
      const override = currentStudent?.monthlyFeeOverrides?.[month];
      let due = monthIndex < feeStructureStartMonthIndex ? 0 : (override === undefined ? defaultDue : Math.max(0, Number(override) || 0));
      if (override !== undefined && defaultDue > 0) {
        let allocated = 0;
        const heads = [...monthHeadAmounts.entries()];
        heads.forEach(([headName, amount], index) => {
          const adjustedAmount = index === heads.length - 1 ? due - allocated : Math.round(due * amount / defaultDue);
          monthHeadAmounts.set(headName, adjustedAmount);
          allocated += adjustedAmount;
        });
      } else if (override !== undefined && due > 0 && monthIndex >= feeStructureStartMonthIndex && monthHeadAmounts.size > 0) {
        monthHeadAmounts.set(monthHeadAmounts.keys().next().value as string, due);
      }
      monthHeadAmounts.forEach((amount, headName) => {
        const buckets = remainingByHead.get(headName) || Array(MONTHS.length).fill(0);
        buckets[monthIndex] = amount;
        remainingByHead.set(headName, buckets);
      });
      if (currentStudent?.transportEnrolled || currentStudent?.transportRouteId || Number(currentStudent?.transportFare) > 0) {
        const route = transportRoutes?.find(item => item.id === currentStudent?.transportRouteId);
        const routeFare = currentStudent?.transportTripType === 'One Side' ? route?.fareOneSide : route?.fareTwoSide;
        const fare = currentStudent?.monthlyTransportFareOverrides?.[month] !== undefined
          ? Math.max(0, Number(currentStudent.monthlyTransportFareOverrides[month]) || 0)
          : Number(currentStudent?.transportFare) || Number(routeFare) || 0;
        const adjustedFare = monthIndex < feeStructureStartMonthIndex ? 0 : getAdmissionAdjustedMonthlyFee(fare, monthIndex, admissionMonthWindow.adjustmentMonthIndex, feePercent);
        let netFare = adjustedFare;
        if (currentStudent?.transportDiscountType === 'Percentage') netFare = Math.max(0, adjustedFare - Math.round(adjustedFare * Math.min(100, Math.max(0, Number(currentStudent.transportDiscountValue) || 0)) / 100));
        if (currentStudent?.transportDiscountType === 'Fixed') netFare = Math.max(0, adjustedFare - Math.min(adjustedFare, Number(currentStudent.transportDiscountValue) || 0));
        const transportName = `Transport Fee${currentStudent?.transportTripType ? ` (${currentStudent.transportTripType})` : ''}${currentStudent?.transportRouteName ? ` - ${currentStudent.transportRouteName}` : ''}`;
        due += netFare;
        const buckets = remainingByHead.get(transportName) || Array(MONTHS.length).fill(0);
        buckets[monthIndex] = netFare;
        remainingByHead.set(transportName, buckets);
      }
      return { month, due, paid: 0, balance: due, beforeAdmission: monthIndex < feeStructureStartMonthIndex };
    });
    // Allocate itemised receipt payments to the oldest outstanding month for the same fee head.
    // Exclude cancelled / rejected receipts so dues reflect only valid collections.
    [...userReceipts].filter(isCountableReceipt).reverse().forEach(receipt => {
      (receipt.items || []).forEach(item => {
        const name = String(item.headName || '');
        if (!name || Number(item.paidAmount) <= 0) return;
        const matchingHead = [...remainingByHead.keys()].find(key => key.toLowerCase() === name.toLowerCase());
        if (!matchingHead) return;
        let amountLeft = Number(item.paidAmount) || 0;
        const buckets = remainingByHead.get(matchingHead)!;
        buckets.forEach((monthDue, index) => {
          if (amountLeft <= 0 || monthDue <= 0) return;
          const applied = Math.min(monthDue, amountLeft);
          buckets[index] -= applied;
          monthlyRows[index].paid += applied;
          amountLeft -= applied;
        });
      });
    });
    return monthlyRows.map(row => ({ ...row, balance: Math.max(0, row.due - row.paid) }));
  }, [studentFeeStructure, userReceipts, currentStudent, admissionMonthWindow, feeStructureStartMonthIndex, transportRoutes]);


  const activeBranchId = String(currentStudent?.branchId || currentBranchId || currentUserProfile?.branchId || 'central').trim();

  const branchReceipts = React.useMemo(
    () => (studentReceipts || []).filter((r) => !activeBranchId || !r.branchId || r.branchId === activeBranchId),
    [studentReceipts, activeBranchId]
  );

  // Load Hardcopy Receipt Book Calibration from Firestore + localStorage
  React.useEffect(() => {
    const localCal = readLocalReceiptBookCalibration(activeBranchId);
    if (localCal) setReceiptBookCalibration(localCal);

    let active = true;
    if (db && activeBranchId) {
      getDoc(doc(db, 'system_settings', `receipt_book_${activeBranchId}`))
        .then((snap) => {
          if (!active || !snap.exists()) return;
          const data = snap.data() as CashReceiptBookCalibration;
          if (data?.status === 'active' && data?.emptyFirstReceipt?.receiptNo) {
            setReceiptBookCalibration(data);
            writeLocalReceiptBookCalibration(activeBranchId, data);
          }
        })
        .catch(() => {});
    }

    const onUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail;
      if (!detail || !detail.branchId || detail.branchId === activeBranchId) {
        const refreshed = detail?.calibration || readLocalReceiptBookCalibration(activeBranchId);
        if (refreshed) setReceiptBookCalibration(refreshed);
      }
    };
    window.addEventListener('sgpc:receipt-book-updated', onUpdated);
    return () => {
      active = false;
      window.removeEventListener('sgpc:receipt-book-updated', onUpdated);
    };
  }, [db, activeBranchId]);

  const nextCashSequence = React.useMemo(
    () =>
      getNextSequentialCashReceiptNumber({
        calibration: receiptBookCalibration,
        branchReceipts,
        branchId: activeBranchId,
      }),
    [receiptBookCalibration, branchReceipts, activeBranchId]
  );

  // Fetch institutional receipt prefix for digital fallback
  React.useEffect(() => {
    if (!db) return;
    let active = true;
    getDoc(doc(db, 'system_settings', 'fee_receipt_template')).then(snapshot => {
      if (!active || !snapshot.exists()) return;
      const prefix = String(snapshot.data().receiptPrefix || 'REC').trim();
      setReceiptPrefix(prefix || 'REC');
    }).catch(() => {});
    return () => { active = false; };
  }, [db]);

  // Synchronize Receipt Number automatically based on calibrated sequential Cash Book or Digital mode
  React.useEffect(() => {
    if (paymentMode === 'Cash') {
      if (!allowAdminManualOverride) {
        if (nextCashSequence.ready && nextCashSequence.nextReceiptNo) {
          setManualReceiptNo(nextCashSequence.nextReceiptNo);
        } else {
          setManualReceiptNo('');
        }
      }
    } else if (!manualReceiptNo || (nextCashSequence.ready && manualReceiptNo === nextCashSequence.nextReceiptNo)) {
      setManualReceiptNo(`${receiptPrefix}${Date.now().toString().slice(-6)}`);
    }
  }, [paymentMode, nextCashSequence.ready, nextCashSequence.nextReceiptNo, allowAdminManualOverride, receiptPrefix]);

  // Reset/initialize discounts when student changes
  React.useEffect(() => {
    if (currentStudent && paymentMode !== 'Cash' && !manualReceiptNo) {
      setManualReceiptNo(`${receiptPrefix}${Date.now().toString().slice(-6)}`);
    }

    if (currentStudent) {
      // Tuition Concession initialization
      if (currentStudent.discountId && feeDiscounts?.some(d => d.id === currentStudent.discountId)) {
        setSelectedDiscountId(currentStudent.discountId);
      } else if (currentStudent.discountValue && currentStudent.discountValue > 0) {
        if (currentStudent.discountType === 'Fixed') {
          setManualDiscountAmount(currentStudent.discountValue);
          setSelectedDiscountId('manual');
        }
      } else {
        setSelectedDiscountId('none');
        setManualDiscountAmount(0);
      }

      // Individual Transport Concession initialization
      if (currentStudent.transportDiscountType && currentStudent.transportDiscountType !== 'None') {
        setTransportDiscountMode('profile');
        setCustomTransportDiscountVal(currentStudent.transportDiscountValue || 0);
        setCustomTransportDiscountReason(currentStudent.transportDiscountReason || '');
      } else {
        setTransportDiscountMode('profile');
        setCustomTransportDiscountVal(0);
        setCustomTransportDiscountReason('');
      }
    }
  }, [currentStudent, receiptPrefix, feeDiscounts]);

  const stopCamera = React.useCallback(() => {
    if (videoRef.current && videoRef.current.srcObject) {
      (videoRef.current.srcObject as MediaStream).getTracks().forEach(track => track.stop());
      videoRef.current.srcObject = null;
    }
    setShowCamera(false);
  }, []);

  const handleCameraOpen = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      setShowCamera(true);
      setTimeout(() => { if (videoRef.current) videoRef.current.srcObject = stream; }, 100);
    } catch (error) { 
      toast({ variant: 'destructive', title: 'Camera Error', description: 'Could not access device camera.' }); 
    }
  };
    
  const handleCapture = () => {
    if (videoRef.current) {
      const canvas = document.createElement('canvas');
      canvas.width = videoRef.current.videoWidth;
      canvas.height = videoRef.current.videoHeight;
      canvas.getContext('2d')?.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
      const captured: AdvanceProof = { dataUrl, fileType: 'image/jpeg', fileName: `capture-${Date.now()}.jpg` };
      if (cameraForCancel) {
        setCancelPhotoProof(captured);
        setCameraForCancel(false);
      } else {
        setReceiptProofs(prev => [...prev, captured]);
      }
      stopCamera();
    }
  };
  
  // AI pass: read the payment proof and pre-fill the reference, bank and narration.
  const applyAiPaymentPrefill = async (image: File) => {
    try {
      const { payment, providerUsed } = await scanPaymentProof(image);

      if (payment.referenceNumber) setReferenceNo(payment.referenceNumber);
      if (payment.paidOn) setSelectedDate(payment.paidOn);
      if (payment.payeeName) setSourceBankName(previous => previous || payment.payeeName!);
      if (payment.narration) setNarration(previous => previous || payment.narration);

      const amountNote = payment.amount > 0 ? ` · Rs ${payment.amount.toLocaleString('en-IN')}` : '';
      toast({
        title: '🤖 AI payment proof pre-fill',
        description: `${providerUsed} · ${payment.confidence}% confidence${amountNote}. Confirm the reference number before saving the receipt.`,
      });
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'AI pre-fill skipped',
        description: err instanceof Error ? err.message : 'Could not read this payment proof.',
      });
    }
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (files) {
      Array.from(files).forEach((file, index) => {
        const reader = new FileReader();
        reader.onload = (e) => {
          const dataUrl = e.target?.result as string;
          setReceiptProofs(prev => [...prev, { dataUrl, fileType: file.type, fileName: file.name }]);
          if (index === 0 && file.type.startsWith('image/')) {
            void applyAiPaymentPrefill(file);
          }
        };
        reader.readAsDataURL(file);
      });
    }
  };

  // Compute Dues Logic with Individual Student Transport Discount
  const handleGetFee = React.useCallback(() => {
    if (!currentStudent || !feeStructures) return;
    const structure = (currentStudent.feeStructureId && feeStructures.find(fs => fs.id === currentStudent.feeStructureId))
      || feeStructures.find(fs => fs.classId === currentStudent.classId && (fs.section === currentStudent.section || fs.section === 'All' || !fs.section))
      || feeStructures.find(fs => fs.classId === currentStudent.classId);
    if (!structure) {
      toast({ variant: 'destructive', title: 'Structure Missing', description: 'No fee structure defined for this student or class.' });
      return;
    }

    const endMonthIdx = MONTHS.indexOf(selectedMonth);
    const admissionWindow = getAdmissionMonthBillingWindow(currentStudent.admissionDate);
    const feePercent = getAdmissionMonthFeePercent(currentStudent);
    const feeStartMonthIndex = Math.max(admissionWindow.startMonthIndex, getStudentFeeStructureStartMonthIndex(currentStudent));
    const monthsToCalculate = MONTHS.slice(feeStartMonthIndex, endMonthIdx + 1);
    if (!monthsToCalculate.length) {
      toast({
        variant: 'destructive',
        title: 'No Billable Months',
        description: 'The selected end month is before this student’s admission month in the current academic year.',
      });
      return;
    }
    const headMap = new Map<string, number>(structure.heads.map(head => [head.name, 0]));
    monthsToCalculate.forEach(month => {
      const monthIndex = FISCAL_MONTHS.indexOf(month as (typeof FISCAL_MONTHS)[number]);
      const amounts = structure.heads.map(head => ({
        name: head.name,
        amount: getAdmissionAdjustedMonthlyFee(Number(head.monthlyAmounts?.[month]) || 0, monthIndex, admissionWindow.adjustmentMonthIndex, feePercent),
      }));
      const defaultTotal = amounts.reduce((sum, item) => sum + item.amount, 0);
      const override = currentStudent.monthlyFeeOverrides?.[month];
      const targetTotal = override === undefined ? defaultTotal : Math.max(0, Number(override) || 0);
      let allocated = 0;
      amounts.forEach((item, index) => {
        const amount = override !== undefined && defaultTotal > 0
          ? (index === amounts.length - 1 ? targetTotal - allocated : Math.round(targetTotal * item.amount / defaultTotal))
          : override !== undefined && index === 0 ? targetTotal : item.amount;
        headMap.set(item.name, (headMap.get(item.name) || 0) + amount);
        allocated += amount;
      });
    });

    // Reconcile paid receipts against standard heads (ignore cancelled receipts)
    userReceipts.filter(isCountableReceipt).forEach(receipt => {
      receipt.items?.forEach(item => {
        if (headMap.has(item.headName)) {
          const current = headMap.get(item.headName) || 0;
          headMap.set(item.headName, Math.max(0, current - item.paidAmount));
        }
      });
    });

    // Transport fee ingress & individual transport discount calculation
    const isTransport = Boolean(
      currentStudent.transportEnrolled || 
      (currentStudent.transportFare && currentStudent.transportFare > 0) || 
      currentStudent.transportRouteId
    );

    let grossTransportDemand = 0;
    let transportConcessionTotal = 0;
    let netTransportDemand = 0;
    let transportDue = 0;
    let transportHeadLabel = 'Transport Fee';
    let transportDiscountNote = '';

    if (isTransport) {
      let monthlyBaseRate = Number(currentStudent.transportFare) || 0;
      if (!monthlyBaseRate && currentStudent.transportRouteId && transportRoutes) {
        const r = transportRoutes.find(x => x.id === currentStudent.transportRouteId);
        if (r) {
          monthlyBaseRate = currentStudent.transportTripType === 'One Side' ? r.fareOneSide : r.fareTwoSide;
        }
      }

      const monthlyTransportFares = new Map<string, number>();
      grossTransportDemand = monthsToCalculate.reduce((sum, month) => {
        const monthIndex = FISCAL_MONTHS.indexOf(month as (typeof FISCAL_MONTHS)[number]);
        const monthlyFare = currentStudent.monthlyTransportFareOverrides?.[month] !== undefined
          ? Math.max(0, Number(currentStudent.monthlyTransportFareOverrides[month]) || 0)
          : monthlyBaseRate;
        monthlyTransportFares.set(month, monthlyFare);
        return sum + getAdmissionAdjustedMonthlyFee(
          monthlyFare,
          monthIndex,
          admissionWindow.adjustmentMonthIndex,
          feePercent,
        );
      }, 0);

      // Determine active transport concession
      let effectiveDiscountType: 'None' | 'Percentage' | 'Fixed' = 'None';
      let effectiveDiscountVal = 0;
      let effectiveReason = '';

      if (transportDiscountMode === 'profile') {
        effectiveDiscountType = (currentStudent.transportDiscountType || 'None') as any;
        effectiveDiscountVal = Number(currentStudent.transportDiscountValue) || 0;
        effectiveReason = currentStudent.transportDiscountReason || 'Profile Concession';
      } else if (transportDiscountMode === 'percent_100') {
        effectiveDiscountType = 'Percentage';
        effectiveDiscountVal = 100;
        effectiveReason = '100% Full Route Waiver';
      } else if (transportDiscountMode === 'percent_50') {
        effectiveDiscountType = 'Percentage';
        effectiveDiscountVal = 50;
        effectiveReason = '50% Sibling Concession';
      } else if (transportDiscountMode === 'percent_25') {
        effectiveDiscountType = 'Percentage';
        effectiveDiscountVal = 25;
        effectiveReason = '25% Route Allowance';
      } else if (transportDiscountMode === 'custom_percent') {
        effectiveDiscountType = 'Percentage';
        effectiveDiscountVal = customTransportDiscountVal;
        effectiveReason = customTransportDiscountReason || 'Custom % Discount';
      } else if (transportDiscountMode === 'custom_fixed') {
        effectiveDiscountType = 'Fixed';
        effectiveDiscountVal = customTransportDiscountVal;
        effectiveReason = customTransportDiscountReason || 'Custom Fixed Discount';
      }

      if (effectiveDiscountType === 'Percentage' && effectiveDiscountVal > 0) {
        transportConcessionTotal = Math.round(grossTransportDemand * (Math.min(100, Math.max(0, effectiveDiscountVal)) / 100));
        transportDiscountNote = `${effectiveDiscountVal}% Concession (${effectiveReason})`;
      } else if (effectiveDiscountType === 'Fixed' && effectiveDiscountVal > 0) {
        transportConcessionTotal = monthsToCalculate.reduce((sum, month) => {
          const monthIndex = FISCAL_MONTHS.indexOf(month as (typeof FISCAL_MONTHS)[number]);
          const monthlyDue = getAdmissionAdjustedMonthlyFee(
            monthlyTransportFares.get(month) || 0,
            monthIndex,
            admissionWindow.adjustmentMonthIndex,
            feePercent,
          );
          return sum + Math.min(monthlyDue, effectiveDiscountVal);
        }, 0);
        transportDiscountNote = `₹${effectiveDiscountVal}/mo Concession (${effectiveReason})`;
      }

      netTransportDemand = Math.max(0, grossTransportDemand - transportConcessionTotal);

      // Reconcile already paid transport fees (ignore cancelled receipts)
      let totalTransportPaid = 0;
      userReceipts.filter(isCountableReceipt).forEach(receipt => {
        receipt.items?.forEach(item => {
          if (item.headId === 'transport-fee' || item.headName.toLowerCase().includes('transport') || item.headName.toLowerCase().includes('fleet')) {
            totalTransportPaid += (item.paidAmount || 0);
          }
        });
      });

      transportDue = Math.max(0, netTransportDemand - totalTransportPaid);

      const tripLabel = currentStudent.transportTripType ? ` (${currentStudent.transportTripType})` : '';
      const routeLabel = currentStudent.transportRouteName ? ` - ${currentStudent.transportRouteName}` : '';
      transportHeadLabel = `Transport Fee${tripLabel}${routeLabel}`;
    }

    const newRows: FeeHeadRow[] = [];
    newRows.push({ id: 'last-year-due', name: 'Last Year Dues', dueAmount: 0, paidAmount: 0, selected: false });
    
    headMap.forEach((due, name) => { 
      if (due > 0) newRows.push({ id: name, name, dueAmount: due, paidAmount: due, selected: true }); 
    });

    if (isTransport && (transportDue > 0 || grossTransportDemand > 0)) {
      newRows.push({
        id: 'transport-fee',
        name: transportHeadLabel,
        dueAmount: transportDue,
        paidAmount: transportDue,
        selected: transportDue > 0,
        isTransport: true,
        grossTransportDue: grossTransportDemand,
        transportDiscountAmount: transportConcessionTotal,
        transportDiscountNote: transportDiscountNote,
      });
    }

    newRows.push({ id: 'late-fine', name: 'Late Fine', dueAmount: 0, paidAmount: 0, selected: false });
    setFeeHeads(newRows);

    toast({ 
      title: 'Assessment Dues Computed 🟢', 
      description: isTransport 
        ? `Computed ${monthsToCalculate.length} month(s). Included ${transportHeadLabel}${transportConcessionTotal > 0 ? ` with -₹${transportConcessionTotal} transport concession` : ''}.` 
        : `Computed ${monthsToCalculate.length} month(s) up to ${selectedMonth}.`
    });
  }, [currentStudent, feeStructures, selectedMonth, userReceipts, transportRoutes, transportDiscountMode, customTransportDiscountVal, customTransportDiscountReason, toast]);

  const handleSaveAdmissionMonthAdjustment = async () => {
    if (!currentStudent) return;
    const feePercent = Number(admissionMonthFeePercent);
    if (!Number.isFinite(feePercent) || feePercent < 0 || feePercent > 100) {
      toast({ variant: 'destructive', title: 'Invalid Adjustment', description: 'Enter an admission-month fee percentage from 0 to 100.' });
      return;
    }
    setIsSavingAdmissionFeeAdjustment(true);
    try {
      await updateStudent(currentStudent.id, { admissionMonthFeePercent: feePercent });
      setCurrentStudent((student) => student
        ? { ...student, admissionMonthFeePercent: feePercent }
        : student);
      toast({
        title: 'Admission-Month Adjustment Saved',
        description: `${feePercent}% of each monthly fee component will be charged in the admission month; later months remain at the full scheduled amount.`,
      });
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Adjustment Save Failed',
        description: error instanceof Error ? error.message : 'Could not save the admission-month adjustment.',
      });
    } finally {
      setIsSavingAdmissionFeeAdjustment(false);
    }
  };

  // Subtotal of selected components
  const subtotal = React.useMemo(() => 
    feeHeads.reduce((sum, h) => sum + (h.selected ? Number(h.paidAmount || 0) : 0), 0), 
  [feeHeads]);

  const totalComputedDue = React.useMemo(() => 
    feeHeads.reduce((sum, h) => sum + (Number(h.dueAmount) || 0), 0), 
  [feeHeads]);

  // Tuition Concession Calculation
  const activeTuitionDiscount = React.useMemo(() => 
    selectedDiscountId === 'none' || selectedDiscountId === 'manual' 
      ? null 
      : feeDiscounts?.find(d => d.id === selectedDiscountId), 
  [selectedDiscountId, feeDiscounts]);

  const calculatedTuitionDiscountValue = React.useMemo(() => {
    if (selectedDiscountId === 'manual') return manualDiscountAmount;
    if (!activeTuitionDiscount) return 0;
    const tuitionHead = feeHeads.find(h => h.selected && !h.isTransport && /tuition/i.test(h.name || ''));
    const tuitionSubtotal = tuitionHead ? Number(tuitionHead.paidAmount || 0) : feeHeads.filter(h => h.selected && !h.isTransport).reduce((sum, h) => sum + Number(h.paidAmount || 0), 0);
    return activeTuitionDiscount.discountType === 'Percentage' ? Math.round(tuitionSubtotal * (activeTuitionDiscount.value / 100)) : Math.min(tuitionSubtotal, activeTuitionDiscount.value);
  }, [activeTuitionDiscount, selectedDiscountId, manualDiscountAmount, feeHeads]);

  // Transport row concession value
  const transportRow = React.useMemo(() => feeHeads.find(h => h.isTransport && h.selected), [feeHeads]);
  const calculatedTransportDiscountTotal = React.useMemo(() => transportRow?.transportDiscountAmount || 0, [transportRow]);

  // Net deposit payable amount
  const depositAmount = Math.max(0, subtotal - calculatedTuitionDiscountValue);

  // Quick save transport concession to student record
  const handleSaveTransportConcessionToProfile = async () => {
    if (!currentStudent) return;
    setIsSavingTransportToProfile(true);
    try {
      let tType: 'None' | 'Percentage' | 'Fixed' = 'None';
      let tVal = 0;
      let tReason = '';

      if (transportDiscountMode === 'percent_100') {
        tType = 'Percentage'; tVal = 100; tReason = '100% Full Route Waiver';
      } else if (transportDiscountMode === 'percent_50') {
        tType = 'Percentage'; tVal = 50; tReason = '50% Sibling Concession';
      } else if (transportDiscountMode === 'percent_25') {
        tType = 'Percentage'; tVal = 25; tReason = '25% Route Allowance';
      } else if (transportDiscountMode === 'custom_percent') {
        tType = 'Percentage'; tVal = customTransportDiscountVal; tReason = customTransportDiscountReason || 'Custom % Concession';
      } else if (transportDiscountMode === 'custom_fixed') {
        tType = 'Fixed'; tVal = customTransportDiscountVal; tReason = customTransportDiscountReason || 'Custom Fixed Concession';
      }

      await updateStudent(currentStudent.id, {
        transportDiscountType: tType,
        transportDiscountValue: tVal,
        transportDiscountReason: tReason,
      });

      setCurrentStudent(prev => prev ? ({
        ...prev,
        transportDiscountType: tType,
        transportDiscountValue: tVal,
        transportDiscountReason: tReason,
      }) : null);

      toast({
        title: 'Concession Saved to Profile 🟢',
        description: `Permanently saved ${tVal}${tType === 'Percentage' ? '%' : ' INR'} transport concession for ${currentStudent.name}.`,
      });
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'Save Failed', description: (err instanceof Error ? err.message : String(err)) || 'Could not save concession.' });
    } finally {
      setIsSavingTransportToProfile(false);
    }
  };

  // Generate Receipt Action
  const handleDepositFee = async () => {
    if (isCounterClosedForDate) {
      toast({
        variant: 'destructive',
        title: 'Counter Closed For This Date',
        description: `The fee counter for ${collectionDate} is already closed & settled. Please re-open the counter in Counter Settlement before creating receipts.`,
      });
      return;
    }
    if (!currentStudent || !depositAmount) return;
    if (!manualReceiptNo.trim()) { 
      toast({ variant: 'destructive', title: 'Receipt No. Required' }); 
      return; 
    }
    if (['UPI', 'Card', 'NEFT', 'Cheque'].includes(paymentMode) && receiptProofs.length === 0) {
      toast({ 
        variant: 'destructive', 
        title: 'Audit Mandate', 
        description: 'Institutional payment screenshot / scan proof required for digital & cheque modes.' 
      });
      return;
    }

    setIsProcessing(true);
    try {
      const items = feeHeads
        .filter(h => h.selected && Number(h.paidAmount) > 0)
        .map(h => ({ 
          headId: h.id, 
          headName: h.name, 
          dueAmount: h.dueAmount, 
          paidAmount: Number(h.paidAmount) 
        }));

      // Tuition Concession line item
      if (calculatedTuitionDiscountValue > 0) {
        items.push({ 
          headId: 'tuition-discount', 
          headName: activeTuitionDiscount ? `Fee Concession: ${activeTuitionDiscount.name}` : 'Manual Tuition Concession', 
          dueAmount: 0, 
          paidAmount: -Math.abs(calculatedTuitionDiscountValue) 
        });
      }

      // Transport Concession line item
      if (calculatedTransportDiscountTotal > 0) {
        items.push({
          headId: 'transport-concession',
          headName: `Transport Concession: ${transportRow?.transportDiscountNote || 'Route Subsidy'}`,
          dueAmount: 0,
          paidAmount: -Math.abs(calculatedTransportDiscountTotal)
        });
      }
      
      const receiptData: any = {
        studentId: currentStudent.id, 
        studentName: currentStudent.name,
        admissionNo: currentStudent.admissionNo,
        className: studentClass?.name || currentStudent.className || '',
        receiptNo: manualReceiptNo.trim(), 
        amount: depositAmount, 
        balanceAmount: 0, 
        mode: paymentMode, 
        paymentMode: paymentMode,
        receivedOn: new Date().toISOString(), 
        receiptDate: collectionDate || formatLocalDateKey(),
        transactionDate: new Date(`${collectionDate || formatLocalDateKey()}T12:00:00`).toISOString(), 
        period: `April to ${selectedMonth}`, 
        items: items, 
        proofs: receiptProofs,
        branchId: currentStudent.branchId,
        ...(paymentMode === 'Cheque' && referenceNo ? { chequeNo: referenceNo } : {}),
        ...(paymentMode === 'Cash' && receiptBookCalibration?.id ? { calibrationId: receiptBookCalibration.id } : {}),
        sourceBank: sourceBankName || '',
        transactionId: referenceNo || '',
        referenceNo: referenceNo || '',
      };

      if (receivingBankId) receiptData.bankAccountId = receivingBankId;
      if (authorizedBy && authorizedBy !== 'Not Selected') receiptData.authorizedBy = authorizedBy;
      if (narration) receiptData.narration = narration;

      await addStudentReceipt(receiptData);

      toast({ 
        title: 'SGPC Ledger Receipt Logged 🟢', 
        description: `Receipt ${manualReceiptNo} created for ₹${currencyFormatter.format(depositAmount)}.` 
      });

      // Prepare next sequential number immediately for next collection
      if (paymentMode === 'Cash' && !allowAdminManualOverride) {
        const nextSim = getNextSequentialCashReceiptNumber({
          calibration: receiptBookCalibration,
          branchReceipts: [
            ...branchReceipts,
            { ...receiptData, id: `tmp-${Date.now()}` } as StudentReceipt,
          ],
          branchId: activeBranchId,
        });
        setManualReceiptNo(nextSim.ready ? nextSim.nextReceiptNo : '');
      } else {
        setManualReceiptNo(`${receiptPrefix}${Date.now().toString().slice(-6)}`);
      }
      setFeeHeads([]);  
      setNarration(''); 
      setReferenceNo(''); 
      setReceiptProofs([]);
    } catch (e: unknown) { 
      toast({ variant: 'destructive', title: 'Receipt Failed', description: (e instanceof Error ? e.message : String(e)) }); 
    } finally { 
      setIsProcessing(false); 
    }
  };

  // Receipt row actions: lock (immutable), edit (unlocked only) and delete.
  const handleToggleReceiptLock = async (receipt: StudentReceipt) => {
    if (!canManageReceipts) {
      toast({
        variant: 'destructive',
        title: 'Not Permitted',
        description: 'Only admin or branch staff can lock or unlock a fee receipt.',
      });
      return;
    }

    const todayStr = format(new Date(), 'yyyy-MM-dd');
    const receiptDate = (receipt.transactionDate || receipt.receivedOn || '').slice(0, 10);
    const isPastDay = receiptDate && receiptDate < todayStr;
    const isAdmin = currentUserRole === 'admin' || (currentUserRole as string) === 'superadmin';

    // If attempting to unlock a locked receipt:
    if (receipt.isLocked) {
      // 1. Next day / past period: Cannot unlock without admin permission
      if (isPastDay && !isAdmin) {
        toast({
          variant: 'destructive',
          title: 'Admin Authority Required 🔒',
          description: `Receipt ${receipt.receiptNo} belongs to a settled past period (${receiptDate}). It cannot be unlocked on the next day without administrator permission.`,
        });
        return;
      }

      // 2. Same day: Check if counter is closed. Cannot unlock unless counter is reopened!
      if (!isPastDay && !isAdmin) {
        const branchKey = (currentStudent as any)?.branchId || 'central';
        const key = 'sgpc_fee_counter_closed_' + branchKey + '_' + (receiptDate || todayStr);
        const key2 = 'sgpc_fee_counter_closed_central_' + (receiptDate || todayStr);
        const isClosed = typeof window !== 'undefined' && !!(localStorage.getItem(key) || localStorage.getItem(key2));

        if (isClosed) {
          toast({
            variant: 'destructive',
            title: 'Counter Closed — Reopen Counter First 🔒',
            description: `Counter settlement is closed for today. Reopen the counter on this day in Counter Settlement to unlock and adjust this receipt.`,
          });
          return;
        }
      }
    }

    const nextLocked = !receipt.isLocked;
    try {
      await updateStudentReceipt(receipt.id, {
        isLocked: nextLocked,
        lockedAt: nextLocked ? new Date().toISOString() : '',
        lockedBy: nextLocked
          ? currentUserProfile?.displayName || currentUserRole || 'Authorised user'
          : '',
      });
      toast({
        title: nextLocked ? 'Receipt Locked 🔒' : 'Receipt Unlocked 🔓',
        description: nextLocked
          ? `${receipt.receiptNo} is now locked and cannot be edited or deleted.`
          : `${receipt.receiptNo} can be edited or deleted again.`,
      });
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'Lock Change Failed', description: (err instanceof Error ? err.message : String(err)) });
    }
  };

  const handleOpenCancelReceiptDialog = (receipt: StudentReceipt) => {
    const todayStr = format(new Date(), 'yyyy-MM-dd');
    const receiptDate = (receipt.transactionDate || receipt.receivedOn || '').slice(0, 10);
    const isPastDay = receiptDate && receiptDate < todayStr;
    const isAdminUser = currentUserRole === 'admin' || (currentUserRole as string) === 'superadmin';

    if (receipt.isLocked && isPastDay && !isAdminUser) {
      toast({
        variant: 'destructive',
        title: 'Admin Permission Required 🔒',
        description: `Receipt ${receipt.receiptNo} belongs to a settled past period (${receiptDate}). Administrative authority is required to cancel it.`,
      });
      return;
    }

    if (receipt.isLocked && !isAdminUser) {
      toast({
        variant: 'destructive',
        title: 'Counter Closed & Receipt Locked',
        description: 'This receipt is locked by counter settlement. Reopen the counter on that day in Counter Settlement before cancelling.',
      });
      return;
    }

    setCancelTargetReceipt(receipt);
    setCancelReasonInput('');
    setCancelPhotoProof(null);
  };

  const handleConfirmCancelReceipt = async () => {
    if (!cancelTargetReceipt) return;
    if (!cancelReasonInput.trim()) {
      toast({ variant: 'destructive', title: 'Reason Required', description: 'Enter why this hardcopy receipt is being cancelled.' });
      return;
    }
    if (!cancelPhotoProof?.dataUrl) {
      toast({ variant: 'destructive', title: 'Cancelled Receipt Photo Required', description: 'Upload or capture the real cancelled hardcopy receipt photo.' });
      return;
    }

    setIsCancellingReceipt(true);
    try {
      await cancelStudentReceipt(cancelTargetReceipt.id, {
        cancellationReason: cancelReasonInput.trim(),
        cancelledReceiptPhoto: cancelPhotoProof,
      });
      toast({
        title: 'Receipt Marked Cancelled',
        description: `Receipt #${cancelTargetReceipt.receiptNo} remains in Payment History as Cancelled with real receipt photo attached.`,
      });
      setCancelTargetReceipt(null);
      setCancelReasonInput('');
      setCancelPhotoProof(null);
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'Cancel Failed', description: (err instanceof Error ? err.message : String(err)) || 'Unable to cancel receipt.' });
    } finally {
      setIsCancellingReceipt(false);
    }
  };

  const handleCancelPhotoFile = (file?: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const src = String(ev.target?.result || '');
      if (!file.type.startsWith('image/')) {
        setCancelPhotoProof({ dataUrl: src, fileType: file.type, fileName: file.name });
        return;
      }
      const img = new window.Image();
      img.onload = () => {
        const scale = Math.min(1, 1280 / Math.max(img.width || 1, img.height || 1));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height);
        setCancelPhotoProof({
          dataUrl: canvas.toDataURL('image/jpeg', 0.8),
          fileType: 'image/jpeg',
          fileName: file.name,
        });
      };
      img.onerror = () => setCancelPhotoProof({ dataUrl: src, fileType: file.type, fileName: file.name });
      img.src = src;
    };
    reader.readAsDataURL(file);
  };

  const handlePrintReceipt = (receipt: StudentReceipt) => {
    if (!currentStudent) return;
    setPrintReceipt(receipt);
  };

  const handleStudentUpdated = (updatedStudent: Student) => {
    setCurrentStudent(updatedStudent);
    setTimeout(() => {
      handleGetFee();
    }, 150);
  };

  return (
    <div className="mx-auto max-w-[1600px] space-y-6 pb-20 text-slate-900 animate-in fade-in duration-300">

      {/* Institutional header */}
      <section className="overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-slate-900 to-sky-950 text-white shadow-xl ring-1 ring-slate-800">
        <div className="flex flex-col gap-6 p-6 md:p-7 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 space-y-2">
            <div className="flex items-center gap-2 text-[11px] font-black uppercase tracking-[0.18em] text-amber-400">
              <Landmark className="h-4 w-4 shrink-0" />
              SGPC Ledger Institutional Fee Bureau
            </div>
            <h1 className="text-2xl font-black leading-tight tracking-tight text-white md:text-3xl">
              Student Fee Registry &amp; Ledger
            </h1>
            <nav className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-slate-400">
              <button type="button" onClick={onBack} className="rounded-md px-1 py-0.5 transition-colors hover:bg-white/10 hover:text-white">Hub</button>
              <ChevronRight className="h-3 w-3 text-slate-600" />
              <button type="button" onClick={onBack} className="rounded-md px-1 py-0.5 transition-colors hover:bg-white/10 hover:text-white">Student Registry</button>
              <ChevronRight className="h-3 w-3 text-slate-600" />
              <span className="text-sky-300">Live Fee Assessment &amp; Concessions</span>
            </nav>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {currentStudent && (
              <>
                <OverrideStudentDetailsDialog
                  student={currentStudent}
                  onSaved={handleStudentUpdated}
                  trigger={
                    <Button className="h-10 gap-2 rounded-xl bg-white px-4 text-xs font-black uppercase tracking-wide text-slate-900 shadow-sm hover:bg-slate-100">
                      <UserCog className="h-4 w-4 text-sky-700" />
                      Override Fee &amp; Transport
                    </Button>
                  }
                />
                <StudentPaymentQrDialog
                  student={currentStudent}
                  defaultAmount={depositAmount > 0 ? depositAmount : (totalComputedDue > 0 ? totalComputedDue : 0)}
                />
              </>
            )}
            <Button
              variant="outline"
              size="icon"
              onClick={onBack}
              aria-label="Close ledger"
              className="h-10 w-10 rounded-xl border-slate-700 bg-slate-800/80 text-white hover:bg-slate-700"
            >
              <X className="h-5 w-5" />
            </Button>
          </div>
        </div>

        {currentStudent && (
          <div className="grid grid-cols-2 gap-4 border-t border-white/10 bg-white/[0.04] px-6 py-4 md:grid-cols-4 md:px-7">
            <div className="min-w-0">
              <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Student</p>
              <p className="truncate text-sm font-bold text-white">{currentStudent.name || '—'}</p>
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Admission No</p>
              <p className="truncate font-mono text-sm font-bold text-white">{currentStudent.admissionNo || '—'}</p>
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Class &amp; Section</p>
              <p className="truncate text-sm font-bold text-white">
                {studentClass?.name || currentStudent.className || '—'}
                {currentStudent.section ? ` · ${currentStudent.section}` : ''}
              </p>
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Assessed Outstanding</p>
              <p className="truncate text-sm font-black text-amber-300">₹{currencyFormatter.format(totalComputedDue)}</p>
            </div>
          </div>
        )}
      </section>

      {/* Registry selector */}
      <Card className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <CardHeader className="flex flex-row items-center justify-between border-b border-slate-200 bg-slate-50 px-6 py-3">
          <div className="flex items-center gap-2">
            <Search className="h-4 w-4 text-slate-500" />
            <CardTitle className="text-sm font-black uppercase tracking-wide text-slate-700">
              Student Registry Selector
            </CardTitle>
          </div>
          <span className="text-xs font-bold text-slate-500">
            {students?.length || 0} registered scholars
          </span>
        </CardHeader>
        <CardContent className="p-4">
          <Popover open={isSearchOpen} onOpenChange={setIsSearchOpen}>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                className="h-12 w-full justify-between gap-3 rounded-xl border-slate-200 bg-white px-4 text-left font-semibold text-slate-900 shadow-sm hover:bg-slate-50"
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <Search className="h-4 w-4 shrink-0 text-sky-600" />
                  <span className="truncate text-sm">
                    {currentStudent
                      ? `${currentStudent.name} — Adm ${currentStudent.admissionNo} • ${studentClass?.name || 'Class'}`
                      : 'Lookup student in SGPC Ledger registry…'}
                  </span>
                </span>
                <ChevronRight className={cn('h-4 w-4 shrink-0 opacity-50 transition-transform', isSearchOpen && 'rotate-90')} />
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-[min(92vw,620px)] rounded-2xl p-0 shadow-2xl" align="start">
              <Command className="text-slate-900">
                <CommandInput placeholder="Search by name, admission no, roll no…" className="h-11 font-medium" />
                <CommandList className="max-h-[320px]">
                  <CommandEmpty>No records identified in registry.</CommandEmpty>
                  <CommandGroup heading="Active Scholars">
                    {(students || []).map(s => (
                      <CommandItem
                        key={s.id}
                        value={`${s.name} ${s.admissionNo} ${s.rollNo || ''}`}
                        onSelect={() => {
                          setCurrentStudent(s);
                          setManualReceiptNo('');
                          setIsSearchOpen(false);
                        }}
                        className="flex cursor-pointer items-center justify-between gap-3 px-4 py-2.5"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <UserCircle2 className="h-5 w-5 shrink-0 text-sky-600" />
                          <div className="min-w-0">
                            <div className="truncate text-sm font-bold text-slate-900">{s.name}</div>
                            <div className="truncate text-xs text-slate-500">
                              Adm {s.admissionNo}{s.rollNo ? ` • Roll ${s.rollNo}` : ''}
                            </div>
                          </div>
                        </div>
                        <Badge variant="outline" className="shrink-0 font-mono text-[10px]">
                          {s.className || 'Class'}
                        </Badge>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                </CommandList>
              </Command>
            </PopoverContent>
          </Popover>
        </CardContent>
      </Card>

                  {currentStudent && (
        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
          {/* Dossier */}
          <Card className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm xl:col-span-7">
            <CardHeader className="flex flex-row items-center justify-between border-b border-slate-200 bg-slate-50 px-6 py-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-sky-600" />
                <CardTitle className="text-sm font-black uppercase tracking-wide text-slate-700">
                  Profile Dossier
                </CardTitle>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="text-[10px] font-bold">
                  {currentStudent.studentType === 'New' ? 'New Admission' : 'Continuing'}
                </Badge>
                <OverrideStudentDetailsDialog
                  student={currentStudent}
                  onSaved={handleStudentUpdated}
                  trigger={
                    <Button size="sm" variant="outline" className="h-8 gap-1.5 rounded-lg px-2.5 text-[11px] font-black">
                      <UserCog className="h-3.5 w-3.5" />
                      Fee &amp; Transport
                    </Button>
                  }
                />
              </div>
            </CardHeader>
            <CardContent className="p-6">
              <div className="flex flex-col gap-5 md:flex-row">
                <dl className="grid min-w-0 flex-1 grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
                  {[
                    { label: 'Full Name', value: currentStudent.name },
                    { label: 'Admission No', value: currentStudent.admissionNo },
                    { label: 'Class & Section', value: `${studentClass?.name || currentStudent.className || '-'}${currentStudent.section ? ` (Sec ${currentStudent.section})` : ''}` },
                    { label: 'Roll Number', value: currentStudent.rollNo || currentStudent.rollNumber || '-' },
                    { label: 'Student Type', value: currentStudent.studentType ? `${currentStudent.studentType} Admission` : '-' },
                    { label: "Father's Name", value: currentStudent.fatherName },
                    { label: 'Parent Mobile', value: currentStudent.phoneNumber || currentStudent.fatherPhone },
                    {
                      label: 'Transport Status',
                      value: currentStudent.transportEnrolled
                        ? `${currentStudent.transportTripType || 'Both Sides'} • ${currentStudent.transportRouteName || 'Fleet Enrolled'} (₹${currentStudent.transportFare || 0}/mo)`
                        : 'Private / No Bus',
                    },
                    {
                      label: 'Bus Concession',
                      value: currentStudent.transportDiscountType && currentStudent.transportDiscountType !== 'None'
                        ? `${currentStudent.transportDiscountValue}${currentStudent.transportDiscountType === 'Percentage' ? '%' : ' ₹'} off (${currentStudent.transportDiscountReason || 'Concession'})`
                        : 'Standard fare (no concession)',
                    },
                  ].map(item => (
                    <div key={item.label} className="min-w-0 border-b border-slate-100 pb-2">
                      <dt className="text-[11px] font-bold uppercase tracking-wide text-slate-500">{item.label}</dt>
                      <dd className="mt-0.5 break-words text-sm font-semibold text-slate-900">{item.value || '—'}</dd>
                    </div>
                  ))}
                </dl>

                <div className="flex shrink-0 flex-col items-center gap-2">
                  <div className="relative flex h-24 w-20 items-center justify-center overflow-hidden rounded-xl border-2 border-slate-200 bg-slate-50">
                    {currentStudent.photoUrl ? (
                      <Image src={currentStudent.photoUrl} alt="Student" fill className="object-cover" />
                    ) : (
                      <UserCircle2 className="h-12 w-12 text-slate-300" />
                    )}
                  </div>
                  <Badge variant="outline" className="text-[10px] font-bold text-slate-600">
                    {currentStudent.status || 'Active'}
                  </Badge>
                </div>
              </div>
            </CardContent>
          </Card>
          {/* Assessment ledger */}
          <Card className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm xl:col-span-5">
            <CardHeader className="flex flex-row items-center justify-between border-b border-slate-200 bg-slate-50 px-6 py-3">
              <CardTitle className="flex items-center gap-2 text-sm font-black uppercase tracking-wide text-slate-700">
                <Layers className="h-4 w-4 text-sky-600" />
                Assessment Ledger
              </CardTitle>
              <Badge variant="outline" className="text-[10px] font-bold">
                {feeHeads.filter(h => h.selected).length} active heads
              </Badge>
            </CardHeader>

            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-sky-50/60 px-6 py-2.5">
              <p className="text-xs font-semibold text-slate-600">Tick the components being collected and edit the realized amount.</p>
              <Button
                type="button"
                size="sm"
                onClick={() => document.getElementById('fee-settlement-gateway')?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                className="h-8 gap-1.5 rounded-lg px-3 text-xs font-bold"
              >
                <CreditCard className="h-3.5 w-3.5" /> Collect payment
              </Button>
            </div>

            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader className="bg-white">
                    <TableRow className="border-b border-slate-200">
                      <TableHead className="w-12 pl-6" />
                      <TableHead className="text-[11px] font-black uppercase tracking-wide text-slate-500">Fee component</TableHead>
                      <TableHead className="w-32 text-right text-[11px] font-black uppercase tracking-wide text-slate-500">Computed due</TableHead>
                      <TableHead className="w-40 pr-6 text-right text-[11px] font-black uppercase tracking-wide text-slate-500">Realized</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {feeHeads.length > 0 ? (
                      feeHeads.map((head, idx) => (
                        <TableRow key={head.id} className="border-b border-slate-100 text-slate-900 hover:bg-slate-50/60">
                          <TableCell className="pl-6 align-middle">
                            <Checkbox
                              checked={head.selected}
                              onCheckedChange={val => {
                                const newHeads = [...feeHeads];
                                newHeads[idx].selected = !!val;
                                setFeeHeads(newHeads);
                              }}
                            />
                          </TableCell>
                          <TableCell className="py-3 align-middle">
                            <div className="text-sm font-bold text-slate-900">{head.name}</div>
                            {head.isTransport && head.transportDiscountAmount && head.transportDiscountAmount > 0 ? (
                              <div className="mt-1 flex items-center gap-1 text-xs font-semibold text-emerald-700">
                                <TicketPercent className="h-3 w-3" />
                                <span>{head.transportDiscountNote || 'Transport concession'}: −₹{currencyFormatter.format(head.transportDiscountAmount)}</span>
                              </div>
                            ) : null}
                          </TableCell>
                          <TableCell className="text-right align-middle text-sm font-semibold tabular-nums text-slate-500">
                            ₹{currencyFormatter.format(head.dueAmount)}
                          </TableCell>
                          <TableCell className="pr-6 align-middle">
                            <Input
                              type="number"
                              className="ml-auto h-9 w-32 rounded-lg border border-slate-200 bg-slate-50 text-right text-sm font-black tabular-nums text-slate-900 shadow-sm"
                              value={head.paidAmount}
                              onChange={e => {
                                const newHeads = [...feeHeads];
                                newHeads[idx].paidAmount = Number(e.target.value);
                                setFeeHeads(newHeads);
                              }}
                            />
                          </TableCell>
                        </TableRow>
                      ))
                    ) : (
                      <TableRow>
                        <TableCell colSpan={4} className="h-40 text-center text-sm font-medium italic text-slate-400">
                          Click “Compute Dues &amp; Concessions” above to load fee components.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
          {/* Audit & compute with the waiver protocol in one box */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm xl:col-span-12">
          {/* Audit period */}
          <Card className="rounded-none border-0 border-b border-slate-200 shadow-none">
            <CardHeader className="border-b border-slate-200 bg-slate-50 px-6 py-3">
              <CardTitle className="flex items-center gap-2 text-sm font-black uppercase tracking-wide text-slate-700">
                <Calendar className="h-4 w-4 text-sky-600" />
                Audit Period &amp; Compute
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 p-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                <div className="space-y-1.5">
                  <Label className="text-[11px] font-bold uppercase tracking-wide text-slate-500">End Month</Label>
                  <Select value={selectedMonth} onValueChange={setSelectedMonth}>
                    <SelectTrigger className="h-10 rounded-xl border-slate-200 bg-white text-sm font-semibold">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl">
                      {MONTHS.map((month, monthIndex) => (
                        <SelectItem key={month} value={month} disabled={monthIndex < admissionMonthWindow.startMonthIndex} className="text-sm font-semibold">
                          {month}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Receipt Date</Label>
                  <Input
                    type="date"
                    value={collectionDate}
                    onChange={e => setSelectedDate(e.target.value)}
                    className="h-10 rounded-xl border-slate-200 bg-white text-sm font-semibold"
                  />
                </div>

                <div className="space-y-1.5 sm:col-span-2 xl:col-span-1">
                  <Label htmlFor="admission-month-fee-percent" className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                    Admission Month Fee %
                  </Label>
                  <div className="flex gap-2">
                    <Input
                      id="admission-month-fee-percent"
                      type="number"
                      min="0"
                      max="100"
                      value={admissionMonthFeePercent}
                      onChange={event => setAdmissionMonthFeePercent(event.target.value)}
                      disabled={!canManageReceipts || isSavingAdmissionFeeAdjustment || admissionMonthWindow.adjustmentMonthIndex === null}
                      className="h-10 flex-1 rounded-xl border-slate-200 bg-white text-sm font-semibold"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleSaveAdmissionMonthAdjustment}
                      disabled={!canManageReceipts || isSavingAdmissionFeeAdjustment || !currentStudent || admissionMonthWindow.adjustmentMonthIndex === null}
                      className="h-10 shrink-0 rounded-xl px-4 text-xs font-bold"
                    >
                      {isSavingAdmissionFeeAdjustment ? 'Saving…' : 'Save'}
                    </Button>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-500">
                    {admissionMonthWindow.adjustmentMonthIndex === null
                      ? 'No admission-month adjustment applies in this academic year.'
                      : `Applies to every monthly component in ${MONTHS[admissionMonthWindow.adjustmentMonthIndex]} only. Save, then recompute dues.`}
                  </p>
                </div>
              </div>

              <Button
                className="h-11 w-full gap-2 rounded-xl bg-slate-900 text-sm font-black uppercase tracking-wide text-white shadow-md hover:bg-slate-800"
                onClick={handleGetFee}
              >
                <Calculator className="h-4 w-4 text-sky-400" />
                Compute Dues &amp; Concessions
              </Button>
            </CardContent>
          </Card>
          {/* Waivers */}
          <Card className="rounded-none border-0 shadow-none">
            <CardHeader className="border-b border-slate-200 bg-slate-50 px-6 py-3">
              <CardTitle className="flex items-center gap-2 text-sm font-black uppercase tracking-wide text-slate-700">
                <TicketPercent className="h-4 w-4 text-emerald-600" />
                Waiver &amp; Concession Protocol
              </CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-6 p-6 md:grid-cols-2">
              {/* Tuition */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Tuition waiver scheme</Label>
                  {calculatedTuitionDiscountValue > 0 && (
                    <span className="text-xs font-black text-emerald-700">−₹{currencyFormatter.format(calculatedTuitionDiscountValue)}</span>
                  )}
                </div>
                <Select value={selectedDiscountId} onValueChange={setSelectedDiscountId}>
                  <SelectTrigger className="h-10 rounded-xl border-slate-200 bg-white text-sm font-semibold text-slate-900">
                    <SelectValue placeholder="No discount" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl text-slate-900">
                    <SelectItem value="none" className="text-sm italic">Standard (no tuition concession)</SelectItem>
                    {feeDiscounts?.filter(d => d.isActive).map(d => (
                      <SelectItem key={d.id} value={d.id} className="text-sm font-semibold">
                        {d.name} ({d.value}{d.discountType === 'Percentage' ? '%' : ' INR'})
                      </SelectItem>
                    ))}
                    <SelectItem value="manual" className="text-sm font-semibold text-emerald-700">Custom manual amount</SelectItem>
                  </SelectContent>
                </Select>

                {selectedDiscountId === 'manual' && (
                  <div className="space-y-1.5 pt-1">
                    <Label className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Manual concession (₹)</Label>
                    <Input
                      type="number"
                      value={manualDiscountAmount}
                      onChange={e => setManualDiscountAmount(Number(e.target.value))}
                      className="h-10 rounded-xl border-slate-200 bg-white text-sm font-black"
                    />
                  </div>
                )}
              </div>

              {/* Transport */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-amber-900">
                    <BusFront className="h-3.5 w-3.5 text-amber-600" /> Transport concession (per student)
                  </Label>
                  {calculatedTransportDiscountTotal > 0 && (
                    <span className="text-xs font-black text-emerald-700">−₹{currencyFormatter.format(calculatedTransportDiscountTotal)}</span>
                  )}
                </div>
                <Select value={transportDiscountMode} onValueChange={(val: any) => setTransportDiscountMode(val)}>
                  <SelectTrigger className="h-10 rounded-xl border-amber-200 bg-amber-50/60 text-sm font-semibold text-amber-950">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl text-slate-900">
                    <SelectItem value="profile" className="text-sm font-semibold">
                      From student profile{currentStudent?.transportDiscountType && currentStudent.transportDiscountType !== 'None' ? ` (${currentStudent.transportDiscountValue}${currentStudent.transportDiscountType === 'Percentage' ? '%' : ' ₹'})` : ' (none configured)'}
                    </SelectItem>
                    <SelectItem value="none" className="text-sm italic">No transport concession (0%)</SelectItem>
                    <SelectItem value="percent_100" className="text-sm font-semibold text-emerald-700">100% free bus (full waiver)</SelectItem>
                    <SelectItem value="percent_50" className="text-sm font-semibold text-emerald-700">50% sibling concession</SelectItem>
                    <SelectItem value="percent_25" className="text-sm font-semibold text-emerald-700">25% route allowance</SelectItem>
                    <SelectItem value="custom_percent" className="text-sm font-semibold">Custom percentage (%)</SelectItem>
                    <SelectItem value="custom_fixed" className="text-sm font-semibold">Custom fixed amount (₹ / month)</SelectItem>
                  </SelectContent>
                </Select>

                {(transportDiscountMode === 'custom_percent' || transportDiscountMode === 'custom_fixed') && (
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div className="space-y-1.5">
                      <Label className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                        {transportDiscountMode === 'custom_percent' ? 'Discount %' : 'Discount ₹ / mo'}
                      </Label>
                      <Input
                        type="number"
                        value={customTransportDiscountVal}
                        onChange={e => setCustomTransportDiscountVal(Number(e.target.value) || 0)}
                        className="h-10 rounded-xl border-amber-300 bg-white text-sm font-semibold"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Reason</Label>
                      <Input
                        value={customTransportDiscountReason}
                        onChange={e => setCustomTransportDiscountReason(e.target.value)}
                        placeholder="e.g. staff child"
                        className="h-10 rounded-xl border-amber-300 bg-white text-sm font-semibold"
                      />
                    </div>
                  </div>
                )}

                {transportDiscountMode !== 'profile' && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isSavingTransportToProfile}
                    onClick={handleSaveTransportConcessionToProfile}
                    className="h-9 w-full gap-1.5 rounded-lg border-emerald-300 text-xs font-black text-emerald-700 hover:bg-emerald-50"
                  >
                    <Save className="h-3.5 w-3.5" />
                    Save concession to student profile
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
          </div>
          {/* Settlement gateway */}
          <Card id="fee-settlement-gateway" className="scroll-mt-24 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm xl:col-span-12">
            <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-6 py-3">
              <CardTitle className="flex items-center gap-2 text-sm font-black uppercase tracking-wide text-slate-700">
                <Receipt className="h-4 w-4 text-sky-600" />
                Settlement &amp; Receipt
              </CardTitle>
              <div className="flex flex-wrap items-center gap-2">
                {nextCashSequence.ready ? (
                  <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 text-[10px] font-bold gap-1">
                    <CheckCircle2 className="h-3 w-3" /> Book Active (First Empty: #{nextCashSequence.startReceiptNo})
                  </Badge>
                ) : (
                  <Badge variant="outline" className="text-[10px] font-bold gap-1 text-slate-600 border-slate-300">
                    Manual Receipt Entry
                  </Badge>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsBookCalibrationOpen(true)}
                  className="h-7 px-2.5 text-[11px] font-bold gap-1 rounded-lg"
                >
                  <BookOpenCheck className="h-3.5 w-3.5 text-amber-600" />
                  {nextCashSequence.ready ? 'Book Calibration / New Book' : 'Starting Receipt No. (Optional)'}
                </Button>
              </div>
            </CardHeader>

            {isCounterClosedForDate && (
              <div className="border-b border-rose-200 bg-rose-50 px-6 py-3 text-xs font-semibold text-rose-800">
                The counter for {collectionDate} is closed and settled. Re-open it in Counter Settlement before creating receipts.
              </div>
            )}

            <CardContent className="grid grid-cols-1 gap-x-5 gap-y-4 p-6 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                    Receipt number *
                  </Label>
                  {paymentMode === 'Cash' && isReceiptSeqLocked ? (
                    <span className="text-[10px] font-bold text-emerald-700 inline-flex items-center gap-0.5">
                      <Lock className="h-2.5 w-2.5" /> Verified &amp; Locked
                    </span>
                  ) : paymentMode === 'Cash' && nextCashSequence.ready ? (
                    <span className="text-[10px] font-bold text-emerald-700">Auto-Generated</span>
                  ) : null}
                </div>
                <div className="flex items-center gap-1.5">
                  <Input
                    value={manualReceiptNo}
                    readOnly={paymentMode === 'Cash' && isReceiptSeqLocked && !allowAdminManualOverride}
                    onChange={e => setManualReceiptNo(e.target.value)}
                    placeholder={paymentMode === 'Cash' ? 'Enter & lock receipt no.' : 'Receipt no.'}
                    className={cn(
                      'h-10 rounded-xl border-slate-200 font-mono text-sm font-black',
                      paymentMode === 'Cash' && isReceiptSeqLocked && !allowAdminManualOverride
                        ? 'bg-emerald-50/70 text-emerald-950 border-emerald-200'
                        : 'bg-white'
                    )}
                  />
                  {paymentMode === 'Cash' && (
                    <Button
                      type="button"
                      variant={isReceiptSeqLocked ? 'outline' : 'default'}
                      size="icon"
                      title={
                        isReceiptSeqLocked
                          ? 'Unlock receipt sequence (Admin override)'
                          : 'Verify & lock receipt sequence locally'
                      }
                      onClick={() => {
                        const key = `sgpc_receipt_seq_lock_${currentStudent?.branchId || 'default'}`;
                        if (isReceiptSeqLocked) {
                          if (!isAdmin && !allowAdminManualOverride) {
                            toast({
                              variant: 'destructive',
                              title: 'Sequence Locked',
                              description: 'Only an Administrator can unlock the verified receipt sequence.',
                            });
                            return;
                          }
                          setIsReceiptSeqLocked(false);
                          setAllowAdminManualOverride(true);
                          try { localStorage.removeItem(key); } catch {}
                          toast({
                            title: 'Sequence Unlocked',
                            description: 'Receipt number can now be updated. Re-lock after verification.',
                          });
                          return;
                        }
                        const candidate = manualReceiptNo.trim();
                        if (!candidate || !/\d+$/.test(candidate)) {
                          toast({
                            variant: 'destructive',
                            title: 'Invalid Receipt Number',
                            description: 'Enter a receipt number ending with digits (e.g. 10104 or REC-10104) before locking.',
                          });
                          return;
                        }
                        const dup = (branchReceipts || []).find(
                          (r) => String(r.receiptNo || r.receiptNumber || '').trim().toUpperCase() === candidate.toUpperCase()
                        );
                        if (dup) {
                          toast({
                            variant: 'destructive',
                            title: 'Duplicate Receipt Number',
                            description: `Receipt #${candidate} already exists in ledger history. Choose the next unused number.`,
                          });
                          return;
                        }
                        setIsReceiptSeqLocked(true);
                        setAllowAdminManualOverride(false);
                        try {
                          localStorage.setItem(
                            key,
                            JSON.stringify({ locked: true, verified: true, receiptNo: candidate, lockedAt: new Date().toISOString() })
                          );
                        } catch {}
                        toast({
                          title: 'Receipt Sequence Verified & Locked',
                          description: `Local sequence locked starting from #${candidate}. Subsequent receipts cannot skip accidentally.`,
                        });
                      }}
                      className={cn(
                        'h-10 w-9 shrink-0 rounded-xl border',
                        isReceiptSeqLocked
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                          : 'border-amber-500 bg-amber-500 text-slate-950 hover:bg-amber-400'
                      )}
                    >
                      {isReceiptSeqLocked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                    </Button>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Payment mode</Label>
                <Select value={paymentMode} onValueChange={(v: any) => setPaymentMode(v)}>
                  <SelectTrigger className="h-10 rounded-xl border-slate-200 bg-white text-sm font-semibold">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl text-slate-900">
                    <SelectItem value="Cash" className="text-sm font-semibold">Cash in hand</SelectItem>
                    <SelectItem value="Razorpay" className="text-sm font-semibold text-sky-700">Razorpay online gateway</SelectItem>
                    <SelectItem value="UPI" className="text-sm font-semibold">UPI / QR transfer</SelectItem>
                    <SelectItem value="NEFT" className="text-sm font-semibold">NEFT / RTGS bank wire</SelectItem>
                    <SelectItem value="Cheque" className="text-sm font-semibold">Clearing cheque</SelectItem>
                    <SelectItem value="Card" className="text-sm font-semibold">Debit / credit card</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {paymentMode !== 'Cash' && (
                <div className="space-y-1.5 sm:col-span-2">
                  <Label className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                    <span className="flex items-center gap-1.5">
                      <Landmark className="h-3.5 w-3.5 text-emerald-600" />
                      Receiving bank account *
                    </span>
                    {availableFeeBanks.find(b => b.id === receivingBankId) && (
                      <span className="text-[10px] font-bold normal-case tracking-normal text-emerald-700">
                        {(availableFeeBanks.find(b => b.id === receivingBankId) as any)?.accountNumber
                          ? `A/C ••••${String((availableFeeBanks.find(b => b.id === receivingBankId) as any)?.accountNumber).slice(-4)}`
                          : 'Details pending confirmation'}
                        {(availableFeeBanks.find(b => b.id === receivingBankId) as any)?.upiId
                          ? ` · UPI ${(availableFeeBanks.find(b => b.id === receivingBankId) as any)?.upiId}`
                          : ''}
                      </span>
                    )}
                  </Label>
                  <Select value={receivingBankId} onValueChange={setReceivingBankId}>
                    <SelectTrigger className="h-10 rounded-xl border-slate-200 bg-white text-sm font-semibold">
                      <SelectValue placeholder="Select fee collection bank" />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl text-slate-900">
                      {availableFeeBanks.map(b => {
                        const count = (bankFeeLedgerMap.get(b.id.toLowerCase().trim()) || 0) + (bankFeeLedgerMap.get(b.name.toLowerCase().trim()) || 0);
                        return (
                          <SelectItem key={b.id} value={b.id} className="text-sm font-semibold">
                            <div className="flex items-center justify-between w-full gap-2">
                              <span>{b.name} {(b as any).accountNumber ? `(••••${String((b as any).accountNumber).slice(-4)})` : ''}</span>
                              {count > 0 ? (
                                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold border border-emerald-300">
                                  ✓ Prev Month Ledger ({count})
                                </span>
                              ) : null}
                            </div>
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Computed gross fees</p>
                <p className="mt-1 text-lg font-black tabular-nums text-slate-700">₹{currencyFormatter.format(subtotal)}</p>
              </div>

              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
                <p className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-emerald-800">
                  <TicketPercent className="h-3 w-3" /> Total concessions
                </p>
                <p className="mt-1 text-lg font-black tabular-nums text-emerald-700">
                  −₹{currencyFormatter.format(calculatedTuitionDiscountValue + calculatedTransportDiscountTotal)}
                </p>
              </div>

              <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-slate-900 via-sky-950 to-slate-900 px-6 py-5 text-center text-white shadow-lg sm:col-span-2">
                <div className="pointer-events-none absolute -right-10 -top-10 h-56 w-56 rounded-full bg-sky-500/10 blur-2xl" />
                <p className="relative text-[10px] font-black uppercase tracking-[0.2em] text-sky-300">Net realized receipt amount</p>
                <p className="relative mt-1 text-3xl font-black tabular-nums tracking-tight text-white">₹{currencyFormatter.format(depositAmount)}</p>
              </div>

              {paymentMode === 'UPI' && (
                <div className="sm:col-span-2 lg:col-span-4">
                  <DynamicUpiPaymentCard
                    student={currentStudent}
                    amount={depositAmount}
                    feeHeads={feeHeads.filter(h => h.selected)}
                    onPaymentVerified={v => {
                      setManualReceiptNo(v.receiptNo);
                      setReferenceNo(v.utrNumber);
                      setNarration(prev => prev ? `${prev} | Bank verified UPI UTR: ${v.utrNumber}` : `Bank verified UPI UTR: ${v.utrNumber}`);
                    }}
                  />
                </div>
              )}

              <div className="space-y-2 sm:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Audit verification evidence</Label>
                  <div className="flex gap-2">
                    <Button type="button" variant="outline" size="sm" className="h-8 gap-1.5 rounded-lg text-xs font-bold" onClick={() => fileInputRef.current?.click()}>
                      <Upload className="h-3.5 w-3.5 text-sky-600" /> Upload
                    </Button>
                    <Button type="button" variant="outline" size="sm" className="h-8 gap-1.5 rounded-lg text-xs font-bold" onClick={handleCameraOpen}>
                      <Camera className="h-3.5 w-3.5 text-sky-600" /> Capture
                    </Button>
                  </div>
                  <input type="file" ref={fileInputRef} className="hidden" multiple accept="image/*" onChange={handleFileChange} />
                </div>

                {receiptProofs.length > 0 ? (
                  <div className="grid grid-cols-4 gap-2">
                    {receiptProofs.map((p, i) => (
                      <div key={i} className="group relative aspect-square overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                        <Image src={p.dataUrl} alt="Proof" fill className="object-cover" />
                        <Button
                          type="button"
                          variant="destructive"
                          size="icon"
                          className="absolute right-1 top-1 h-6 w-6 rounded-md opacity-0 transition-opacity group-hover:opacity-100"
                          onClick={() => setReceiptProofs(prev => prev.filter((_, idx) => idx !== i))}
                        >
                          <X className="h-3 w-3" />
                        </Button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className={cn(
                    'flex min-h-[76px] flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed bg-slate-50 px-4 text-center text-slate-400',
                    ['UPI', 'Card', 'NEFT', 'Cheque'].includes(paymentMode) && 'border-amber-300 bg-amber-50/40 text-amber-800',
                  )}>
                    <ShieldAlert className={cn('h-5 w-5 opacity-50', ['UPI', 'Card', 'NEFT', 'Cheque'].includes(paymentMode) && 'text-amber-600 opacity-100')} />
                    <p className="text-[11px] font-bold uppercase tracking-wide">
                      {paymentMode === 'UPI' && referenceNo.trim()
                        ? 'Bank UTR verified — receipt ready to generate'
                        : ['UPI', 'Card', 'NEFT', 'Cheque'].includes(paymentMode)
                          ? 'Screenshot or slip required for digital modes (or verify via bank UTR)'
                          : 'Optional verification capture'}
                    </p>
                  </div>
                )}
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Reference / cheque no · issuing bank</Label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Input
                    value={referenceNo}
                    onChange={e => setReferenceNo(e.target.value)}
                    className="h-10 flex-1 rounded-xl border-slate-200 bg-white text-sm font-semibold"
                    placeholder="Ref / cheque #"
                  />
                  <Input
                    value={sourceBankName}
                    onChange={e => setSourceBankName(e.target.value)}
                    className="h-10 flex-1 rounded-xl border-slate-200 bg-white text-sm font-semibold"
                    placeholder="Issuing bank"
                  />
                </div>
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Audit remarks / concession notes</Label>
                <Textarea
                  value={narration}
                  onChange={e => setNarration(e.target.value)}
                  className="min-h-[56px] resize-none rounded-xl border-slate-200 bg-white text-sm text-slate-900 shadow-sm"
                  placeholder="Record justification for transport waiver or concessions…"
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-2 self-end">
                <Button
                  className="h-12 w-full lg:ml-auto lg:max-w-md gap-2 rounded-xl bg-slate-900 text-sm font-black uppercase tracking-wide text-white shadow-xl transition-all hover:bg-slate-800 active:scale-[0.99]"
                  onClick={handleDepositFee}
                  disabled={
                    isProcessing ||
                    !depositAmount ||
                    (['Card', 'NEFT', 'Cheque'].includes(paymentMode) && receiptProofs.length === 0) ||
                    (paymentMode === 'UPI' && receiptProofs.length === 0 && !referenceNo.trim())
                  }
                >
                  {isProcessing
                    ? <RotateCcw className="h-4 w-4 animate-spin text-sky-400" />
                    : <Printer className="h-4 w-4 text-amber-400" />}
                  Confirm &amp; generate receipt
                </Button>
              </div>
            </CardContent>
          </Card>
          {/* Payment history / Receipt records (shown above Monthly Fee Balance) */}
          <Card className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm xl:col-span-12">
            <CardHeader className="flex flex-row items-center justify-between border-b border-slate-200 bg-slate-50 px-6 py-3">
              <CardTitle className="flex items-center gap-2 text-sm font-black uppercase tracking-wide text-slate-700">
                <Receipt className="h-4 w-4 text-emerald-600" />
                Payment History
              </CardTitle>
              <Badge variant="outline" className="text-[10px] font-bold">
                {hasActiveHistoryFilter
                  ? `${filteredReceipts.length} of ${userReceipts.length} receipts`
                  : `${userReceipts.length} receipts`}
              </Badge>
            </CardHeader>
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-sky-50/50 px-6 py-2.5">
              <Select value={historyMonthFilter} onValueChange={setHistoryMonthFilter}>
                <SelectTrigger className="h-9 w-[150px] rounded-lg border-slate-200 bg-white text-xs font-semibold">
                  <SelectValue placeholder="All months" />
                </SelectTrigger>
                <SelectContent className="rounded-xl text-slate-900">
                  <SelectItem value="all" className="text-xs font-semibold">All months</SelectItem>
                  {receiptHistoryMonths.map(month => (
                    <SelectItem key={month.value} value={month.value} className="text-xs font-semibold">
                      {month.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={historyModeFilter} onValueChange={setHistoryModeFilter}>
                <SelectTrigger className="h-9 w-[150px] rounded-lg border-slate-200 bg-white text-xs font-semibold">
                  <SelectValue placeholder="All modes" />
                </SelectTrigger>
                <SelectContent className="rounded-xl text-slate-900">
                  <SelectItem value="all" className="text-xs font-semibold">All modes</SelectItem>
                  {receiptHistoryModes.map(mode => (
                    <SelectItem key={mode} value={mode} className="text-xs font-semibold">
                      {mode}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {hasActiveHistoryFilter && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setHistoryMonthFilter('all');
                    setHistoryModeFilter('all');
                  }}
                  className="h-9 rounded-lg px-2 text-xs font-bold text-slate-600"
                >
                  <RotateCcw className="mr-1 h-3.5 w-3.5" />
                  Clear
                </Button>
              )}
            </div>
            <CardContent className="p-0">
              {filteredReceipts.length ? (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader className="bg-white">
                      <TableRow className="border-b border-slate-200">
                        <TableHead className="pl-6 text-[11px] font-black uppercase tracking-wide text-slate-500">Receipt</TableHead>
                        <TableHead className="text-[11px] font-black uppercase tracking-wide text-slate-500">Date</TableHead>
                        <TableHead className="text-[11px] font-black uppercase tracking-wide text-slate-500">Mode</TableHead>
                        <TableHead className="text-right text-[11px] font-black uppercase tracking-wide text-slate-500">Amount</TableHead>
                        <TableHead className="pr-6 text-right text-[11px] font-black uppercase tracking-wide text-slate-500">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredReceipts.map(receipt => {
                        const receiptDate = receipt.transactionDate || receipt.receivedOn;
                        const parsedDate = new Date(receiptDate);
                        const dateLabel = Number.isNaN(parsedDate.getTime())
                          ? '—'
                          : parsedDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
                        const isCancelled =
                          String(receipt.status || '').toLowerCase() === 'cancelled' ||
                          String(receipt.status || '').toLowerCase() === 'reversed';
                        const cancelledPhotoSrc =
                          receipt.cancelledReceiptPhotoUrl || receipt.cancelledReceiptPhoto?.dataUrl || '';
                        return (
                          <TableRow
                            key={receipt.id || receipt.receiptNo}
                            className={cn(
                              'text-sm',
                              isCancelled ? 'bg-rose-50/60 hover:bg-rose-50' : 'hover:bg-slate-50/60'
                            )}
                          >
                            <TableCell className="pl-6 font-mono text-xs font-bold text-slate-800">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className={cn(isCancelled && 'line-through text-rose-700')}>
                                  {receipt.receiptNo || '—'}
                                </span>
                                {isCancelled && (
                                  <Badge className="bg-rose-600 text-white text-[9px] font-black uppercase">
                                    CANCELLED
                                  </Badge>
                                )}
                              </div>
                              {isCancelled && receipt.cancellationReason && (
                                <p className="text-[10px] font-sans font-medium text-rose-700 mt-0.5">
                                  Reason: {receipt.cancellationReason}
                                </p>
                              )}
                            </TableCell>
                            <TableCell className="text-xs font-semibold text-slate-600">{dateLabel}</TableCell>
                            <TableCell>
                              <Badge variant="outline" className="text-[10px] font-bold">
                                {receipt.mode || (receipt as any).paymentMode || '—'}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-right font-black tabular-nums text-slate-900">
                              {isCancelled ? (
                                <div>
                                  <span className="line-through text-slate-400">
                                    ₹{currencyFormatter.format(Number(receipt.amount) || 0)}
                                  </span>
                                  <span className="block text-[10px] font-bold text-rose-700">₹0 Realized (Cancelled)</span>
                                </div>
                              ) : (
                                `₹${currencyFormatter.format(Number(receipt.amount) || 0)}`
                              )}
                            </TableCell>
                            <TableCell className="pr-6 text-right">
                              <div className="flex items-center justify-end gap-1">
                                {isCancelled && cancelledPhotoSrc && (
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="h-8 px-2.5 gap-1 rounded-lg border-rose-300 bg-white text-rose-800 hover:bg-rose-100 text-[11px] font-bold"
                                    onClick={() => setPreviewCancelledReceipt(receipt)}
                                    title="View real cancelled hardcopy receipt photo"
                                  >
                                    <FileImage className="h-3.5 w-3.5" /> Cancelled Photo
                                  </Button>
                                )}

                                {receipt.isLocked && !isCancelled && (
                                  <Badge
                                    variant="outline"
                                    className="mr-1 gap-1 border-amber-300 bg-amber-50 text-[9px] font-black uppercase text-amber-800"
                                    title={receipt.lockedBy ? `Locked by ${receipt.lockedBy}` : 'Receipt locked'}
                                  >
                                    <Lock className="h-2.5 w-2.5" /> Locked
                                  </Badge>
                                )}

                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 rounded-lg text-slate-600 hover:bg-slate-100"
                                  onClick={() => handlePrintReceipt(receipt)}
                                  title="Print receipt"
                                  aria-label={`Print receipt ${receipt.receiptNo || ''}`}
                                >
                                  <Printer className="h-4 w-4" />
                                </Button>

                                {!isCancelled && (
                                  <>
                                    {receipt.isLocked ? (
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        disabled
                                        className="h-8 w-8 rounded-lg text-slate-300"
                                        title="Unlock the receipt to edit it"
                                        aria-label="Receipt is locked"
                                      >
                                        <Pencil className="h-4 w-4" />
                                      </Button>
                                    ) : (
                                      <EditReceiptDialog receipt={receipt} />
                                    )}

                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className={cn(
                                        'h-8 w-8 rounded-lg',
                                        receipt.isLocked
                                          ? 'text-amber-700 hover:bg-amber-50'
                                          : 'text-slate-600 hover:bg-slate-100'
                                      )}
                                      onClick={() => void handleToggleReceiptLock(receipt)}
                                      disabled={!canManageReceipts}
                                      title={receipt.isLocked ? 'Unlock receipt' : 'Lock receipt'}
                                      aria-label={receipt.isLocked ? 'Unlock receipt' : 'Lock receipt'}
                                    >
                                      {receipt.isLocked ? <Unlock className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
                                    </Button>

                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="sm"
                                      disabled={receipt.isLocked}
                                      onClick={() => handleOpenCancelReceiptDialog(receipt)}
                                      className={cn(
                                        'h-8 px-2 gap-1 rounded-lg text-xs font-bold',
                                        receipt.isLocked
                                          ? 'text-slate-300'
                                          : 'text-rose-600 hover:bg-rose-50'
                                      )}
                                      title={
                                        receipt.isLocked
                                          ? 'Unlock the receipt to cancel it'
                                          : 'Cancel receipt & attach hardcopy cancelled photo (keeps record in Payment History)'
                                      }
                                    >
                                      <Ban className="h-3.5 w-3.5" />
                                      <span className="hidden sm:inline">Cancel</span>
                                    </Button>
                                  </>
                                )}
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <p className="p-6 text-sm text-slate-500">
                  {hasActiveHistoryFilter ? 'No receipts match the selected filters.' : 'No receipts have been issued for this student yet.'}
                </p>
              )}
            </CardContent>
          </Card>
          {/* Monthly ledger */}
          <Card className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm xl:col-span-12">
            <CardHeader className="flex flex-col gap-3 border-b border-slate-200 bg-slate-50 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-sm font-black uppercase tracking-wide text-slate-700">Monthly Fee Balance</CardTitle>
                <p className="mt-1 text-xs text-slate-500">
                  Month-wise demand with payments allocated against the oldest outstanding month.
                </p>
              </div>
              <div className="flex flex-wrap gap-2 text-xs font-bold">
                <Badge variant="outline" className="tabular-nums">Demand ₹{currencyFormatter.format(monthlyFeeBreakdown.reduce((sum, row) => sum + row.due, 0))}</Badge>
                <Badge className="bg-emerald-100 tabular-nums text-emerald-800 hover:bg-emerald-100">Paid ₹{currencyFormatter.format(monthlyFeeBreakdown.reduce((sum, row) => sum + row.paid, 0))}</Badge>
                <Badge className="bg-rose-100 tabular-nums text-rose-800 hover:bg-rose-100">Balance ₹{currencyFormatter.format(monthlyFeeBreakdown.reduce((sum, row) => sum + row.balance, 0))}</Badge>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {monthlyFeeBreakdown.length ? (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader className="bg-white">
                      <TableRow className="border-b border-slate-200">
                        <TableHead className="pl-6 text-[11px] font-black uppercase tracking-wide text-slate-500">Month</TableHead>
                        <TableHead className="text-right text-[11px] font-black uppercase tracking-wide text-slate-500">Fee due</TableHead>
                        <TableHead className="text-right text-[11px] font-black uppercase tracking-wide text-slate-500">Paid</TableHead>
                        <TableHead className="text-right text-[11px] font-black uppercase tracking-wide text-slate-500">Balance</TableHead>
                        <TableHead className="pr-6 text-right text-[11px] font-black uppercase tracking-wide text-slate-500">Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {monthlyFeeBreakdown.map(row => (
                        <TableRow key={row.month} className="text-sm hover:bg-slate-50/60">
                          <TableCell className="pl-6 font-bold text-slate-900">
                            <span className="flex flex-wrap items-center gap-2">
                              {row.month}
                              {row.beforeAdmission && (
                                <Badge variant="outline" className="text-[9px] font-bold text-slate-500">Before admission</Badge>
                              )}
                            </span>
                          </TableCell>
                          <TableCell className="text-right font-semibold tabular-nums text-slate-700">₹{currencyFormatter.format(row.due)}</TableCell>
                          <TableCell className="text-right font-semibold tabular-nums text-emerald-700">₹{currencyFormatter.format(row.paid)}</TableCell>
                          <TableCell className={cn('text-right font-black tabular-nums', row.balance > 0 ? 'text-rose-700' : 'text-emerald-700')}>
                            ₹{currencyFormatter.format(row.balance)}
                          </TableCell>
                          <TableCell className="pr-6 text-right">
                            <Badge
                              variant="outline"
                              className={
                                row.balance <= 0
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                  : row.paid > 0
                                    ? 'border-amber-200 bg-amber-50 text-amber-700'
                                    : 'border-rose-200 bg-rose-50 text-rose-700'
                              }
                            >
                              {row.balance <= 0 ? 'Paid' : row.paid > 0 ? 'Partial' : 'Unpaid'}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <p className="p-6 text-sm text-slate-500">
                  No fee structure is assigned to this student. Assign a fee structure to calculate monthly dues.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      )}

{/* Camera capture */}
      {showCamera && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg space-y-4 rounded-3xl border border-slate-200 bg-white p-6 text-slate-900 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black text-slate-900">Audit lens capture</h3>
              <Button variant="ghost" size="icon" onClick={stopCamera} className="rounded-full">
                <X className="h-5 w-5" />
              </Button>
            </div>
            <video ref={videoRef} className="aspect-video w-full rounded-2xl bg-black" autoPlay muted playsInline />
            <div className="flex gap-3 pt-2">
              <Button className="h-11 flex-1 rounded-xl bg-slate-900 font-bold text-white" onClick={handleCapture}>
                Capture snap
              </Button>
              <Button className="h-11 flex-1 rounded-xl font-bold" variant="outline" onClick={stopCamera}>
                Cancel
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Hardcopy Receipt Book Calibration Dialog */}
      <ReceiptBookCalibrationDialog
        open={isBookCalibrationOpen}
        onOpenChange={setIsBookCalibrationOpen}
        branchId={activeBranchId}
        existingCalibration={receiptBookCalibration}
        branchReceipts={branchReceipts}
        onCalibrated={(cal) => {
          setReceiptBookCalibration(cal);
          if (paymentMode === 'Cash' && !allowAdminManualOverride) {
            setManualReceiptNo(cal.emptyFirstReceipt.receiptNo);
          }
        }}
      />

      {/* Cancel Receipt Modal (Mandatory Cancelled Hardcopy Photo, Never Deletes from History) */}
      <Dialog open={Boolean(cancelTargetReceipt)} onOpenChange={(o) => !o && setCancelTargetReceipt(null)}>
        <DialogContent className="max-w-lg rounded-3xl p-6">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg font-black text-rose-800">
              <Ban className="h-5 w-5 text-rose-600" />
              Cancel Receipt #{cancelTargetReceipt?.receiptNo}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-600">
              Cancelled receipts stay permanently in <strong>Payment History</strong> as <strong>CANCELLED</strong> (the receipt number will never be reused). Upload the photo of the real cancelled hardcopy receipt leaf.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-bold uppercase text-slate-600">Cancellation Reason *</Label>
              <Textarea
                value={cancelReasonInput}
                onChange={(e) => setCancelReasonInput(e.target.value)}
                placeholder="e.g. Wrong amount entered / Clerical mistake — physical receipt marked CANCELLED"
                className="min-h-[70px] text-xs"
              />
            </div>

            <div className="space-y-2">
              <Label className="text-xs font-bold uppercase text-slate-600">Real Cancelled Hardcopy Receipt Photo *</Label>
              {cancelPhotoProof?.dataUrl ? (
                <div className="relative h-48 w-full rounded-2xl border border-rose-200 bg-slate-50 overflow-hidden">
                  <Image src={cancelPhotoProof.dataUrl} alt="Cancelled receipt proof" fill className="object-contain" />
                  <Button
                    type="button"
                    size="icon"
                    variant="destructive"
                    className="absolute top-2 right-2 h-7 w-7"
                    onClick={() => setCancelPhotoProof(null)}
                  >
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ) : (
                <div className="h-32 rounded-2xl border-2 border-dashed border-rose-300 bg-rose-50/40 flex flex-col items-center justify-center text-xs text-rose-800 gap-1">
                  <FileImage className="h-6 w-6" />
                  <span>Upload or capture cancelled hardcopy receipt photo</span>
                </div>
              )}

              <div className="flex gap-2">
                <label className="flex-1 cursor-pointer inline-flex items-center justify-center h-9 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold gap-1.5">
                  <Upload className="h-3.5 w-3.5 text-rose-600" /> Upload Photo
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleCancelPhotoFile(e.target.files?.[0])}
                  />
                </label>
                <Button
                  type="button"
                  variant="outline"
                  className="h-9 px-3 rounded-xl text-xs font-bold gap-1.5"
                  onClick={() => {
                    setCameraForCancel(true);
                    void handleCameraOpen();
                  }}
                >
                  <Camera className="h-3.5 w-3.5 text-rose-600" /> Capture Cam
                </Button>
              </div>
            </div>
          </div>

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={() => setCancelTargetReceipt(null)}>
              Keep Active
            </Button>
            <Button
              type="button"
              disabled={isCancellingReceipt || !cancelReasonInput.trim() || !cancelPhotoProof?.dataUrl}
              onClick={handleConfirmCancelReceipt}
              className="bg-rose-600 hover:bg-rose-500 text-white font-black gap-1.5"
            >
              <Ban className="h-4 w-4" />
              {isCancellingReceipt ? 'Cancelling Receipt...' : 'Mark Cancelled (Keep in History)'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* View Cancelled Real Receipt Photo Modal */}
      <Dialog open={Boolean(previewCancelledReceipt)} onOpenChange={(o) => !o && setPreviewCancelledReceipt(null)}>
        <DialogContent className="max-w-2xl rounded-3xl p-6">
          {previewCancelledReceipt && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 text-lg font-black">
                  <FileImage className="h-5 w-5 text-rose-600" />
                  Cancelled Hardcopy Receipt · #{previewCancelledReceipt.receiptNo}
                </DialogTitle>
                <DialogDescription className="text-xs">
                  Cancelled by {previewCancelledReceipt.cancelledBy || 'Authorised Staff'}
                  {previewCancelledReceipt.cancelledAt
                    ? ` on ${new Date(previewCancelledReceipt.cancelledAt).toLocaleString('en-IN')}`
                    : ''}{' '}
                  · Reason: {previewCancelledReceipt.cancellationReason || '—'}
                </DialogDescription>
              </DialogHeader>
              <div className="relative h-[420px] w-full rounded-2xl border bg-slate-950/5 overflow-hidden">
                {(previewCancelledReceipt.cancelledReceiptPhotoUrl || previewCancelledReceipt.cancelledReceiptPhoto?.dataUrl) ? (
                  <Image
                    src={
                      previewCancelledReceipt.cancelledReceiptPhotoUrl ||
                      previewCancelledReceipt.cancelledReceiptPhoto?.dataUrl ||
                      ''
                    }
                    alt={`Cancelled receipt ${previewCancelledReceipt.receiptNo}`}
                    fill
                    className="object-contain"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center text-sm text-slate-400">
                    No photo attached
                  </div>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Print receipt */}
      <PrintReceiptDialog
        open={!!printReceipt}
        onOpenChange={open => !open && setPrintReceipt(null)}
        receipt={printReceipt}
        student={currentStudent}
        studentClass={studentClass || null}
      />
    </div>
  );
}
