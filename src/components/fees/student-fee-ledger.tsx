'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useFirestore } from '@/firebase/provider';
import { doc, getDoc } from 'firebase/firestore';
import type { Student, StudentReceipt, ClassFee, AdvanceProof } from '@/lib/types';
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
  Calendar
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
import { Textarea } from '@/components/ui/textarea';
import { EditReceiptDialog } from './edit-receipt-dialog';
import { PrintReceiptDialog } from './print-receipt-dialog';
import { getStoredAccounts } from '@/lib/accounts-store';
import { isEligibleFeeBankAccount } from '@/lib/fee-bank-eligibility';
import { OverrideStudentDetailsDialog } from './override-student-details-dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import {
  FISCAL_MONTHS,
  getAdmissionAdjustedMonthlyFee,
  getAdmissionMonthBillingWindow,
  getAdmissionMonthFeePercent,
  getStudentFeeStructureStartMonthIndex,
} from '@/lib/fee-calculation';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'decimal',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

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
    deleteStudentReceipt, 
    currentUserRole, 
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
  const [collectionDate, setSelectedDate] = React.useState(new Date().toISOString().split('T')[0]);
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
        const dateKey = collectionDate || new Date().toISOString().split('T')[0];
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

  // Discovered fee receiving bank accounts from Chart of Accounts
  const availableFeeBanks = React.useMemo(() => {
    const masterAccs = getStoredAccounts();
    const bankKeywords = /\b(bank|sbi|pnb|psb|hdfc|icici|axis|canara|kotak|bob|punjab & sind|punjab and sind|cooperative)\b/i;
    const branchScope = currentStudent?.branchId || '';
    
        return masterAccs.filter((acc) => {
      if (!acc.isActive) return false;
      if (!isEligibleFeeBankAccount(acc)) return false;
      const matchesBranch = !branchScope || !acc.branchId || acc.branchId.toLowerCase() === branchScope.toLowerCase();
      return matchesBranch;
    });
  }, [currentStudent?.branchId]);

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

  const totalHistoricalReceipts = React.useMemo(() => 
    userReceipts.reduce((sum, r) => sum + (Number(r.amount) || 0), 0),
  [userReceipts]);

  const [expandedReceiptId, setExpandedReceiptId] = React.useState<string | null>(null);
  const [showReceiptHistory, setShowReceiptHistory] = React.useState(true);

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
    // This gives a consistent month-by-month running ledger when receipts store fee heads but
    // do not record an individual month allocation.
    [...userReceipts].reverse().forEach(receipt => {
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


  // Fetch institutional receipt prefix
  React.useEffect(() => {
    if (!db) return;
    let active = true;
    getDoc(doc(db, 'system_settings', 'fee_receipt_template')).then(snapshot => {
      if (!active || !snapshot.exists()) return;
      const prefix = String(snapshot.data().receiptPrefix || 'REC').trim();
      setReceiptPrefix(prefix || 'REC');
      setManualReceiptNo(previous => previous.startsWith('REC') ? `${prefix || 'REC'}${Date.now().toString().slice(-6)}` : previous);
    }).catch(() => {});
    return () => { active = false; };
  }, [db]);

  // Reset/initialize discounts when student changes
  React.useEffect(() => {
    if (currentStudent && !manualReceiptNo) {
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
      const dataUrl = canvas.toDataURL('image/jpeg');
      setReceiptProofs(prev => [...prev, { dataUrl, fileType: 'image/jpeg', fileName: `capture-${Date.now()}.jpg` }]);
      stopCamera();
    }
  };
  
  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (files) {
      Array.from(files).forEach(file => {
        const reader = new FileReader();
        reader.onload = (e) => {
          const dataUrl = e.target?.result as string;
          setReceiptProofs(prev => [...prev, { dataUrl, fileType: file.type, fileName: file.name }]);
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

    // Reconcile paid receipts against standard heads
    userReceipts.forEach(receipt => {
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

      // Reconcile already paid transport fees
      let totalTransportPaid = 0;
      userReceipts.forEach(receipt => {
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
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Save Failed', description: err?.message || 'Could not save concession.' });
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
        transactionDate: new Date(collectionDate).toISOString(), 
        period: `April to ${selectedMonth}`, 
        items: items, 
        proofs: receiptProofs,
        branchId: currentStudent.branchId,
        ...(paymentMode === 'Cheque' && referenceNo ? { chequeNo: referenceNo } : {}),
        sourceBank: sourceBankName || '',
        transactionId: referenceNo || '',
        referenceNo: referenceNo || '',
      };

      if (receivingBankId) receiptData.bankAccountId = receivingBankId;
      if (authorizedBy && authorizedBy !== 'Not Selected') receiptData.authorizedBy = authorizedBy;
      if (narration) receiptData.narration = narration;

      await addStudentReceipt(receiptData);

      toast({ 
        title: 'SGPC Receipt Logged 🟢', 
        description: `Receipt ${manualReceiptNo} created for ₹${currencyFormatter.format(depositAmount)}.` 
      });

      // Prepare for next transaction
      setManualReceiptNo(`${receiptPrefix}${Date.now().toString().slice(-6)}`); 
      setFeeHeads([]); 
      setNarration(''); 
      setReferenceNo(''); 
      setReceiptProofs([]);
    } catch (e: any) { 
      toast({ variant: 'destructive', title: 'Receipt Failed', description: e.message }); 
    } finally { 
      setIsProcessing(false); 
    }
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
    <div className="space-y-6 animate-in fade-in duration-300 text-slate-900 pb-20 max-w-[1600px] mx-auto">
      
      {/* SGPC Institutional Header Banner */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6 bg-gradient-to-r from-slate-900 via-sky-950 to-slate-900 text-white p-7 rounded-3xl shadow-xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-sky-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="space-y-1.5 relative z-10">
          <div className="flex items-center gap-2 text-amber-400 font-black uppercase tracking-[0.2em] text-[11px]">
            <Landmark className="h-4 w-4" />
            SGPC Institutional Financial Ledger & Audit Bureau
          </div>
          <h1 className="text-3xl font-black tracking-tight text-white flex items-center gap-3">
            <span>Student Fee Registry & Ledger</span>
            {currentStudent && (
              <Badge className="bg-sky-500/20 text-sky-200 border-sky-400/30 text-xs font-mono font-bold px-3 py-1">
                {currentStudent.admissionNo}
              </Badge>
            )}
          </h1>
          <div className="flex items-center gap-2 text-xs font-bold text-slate-300">
            <span className="cursor-pointer hover:text-white transition-colors" onClick={onBack}>Hub</span>
            <ChevronRight className="h-3 w-3 text-slate-500" />
            <span className="cursor-pointer hover:text-white transition-colors" onClick={onBack}>Student Registry</span>
            <ChevronRight className="h-3 w-3 text-slate-500" />
            <span className="text-amber-400">Live Fee Assessment & Concessions</span>
          </div>
        </div>

        <div className="flex items-center gap-3 relative z-10 flex-wrap">
          {currentStudent && (
            <>
              {/* Override Student Details Button */}
              <OverrideStudentDetailsDialog 
                student={currentStudent} 
                onSaved={handleStudentUpdated}
                trigger={
                  <Button 
                    className="h-10 rounded-2xl bg-white hover:bg-slate-100 text-slate-900 font-black text-xs uppercase tracking-wider px-4 shadow-lg gap-2"
                  >
                    <UserCog className="h-4 w-4 text-sky-700" />
                    <span>Override Student Details</span>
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
            className="rounded-2xl h-10 w-10 border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-white shadow-sm"
          >
            <X className="h-5 w-5" />
          </Button>
        </div>
      </div>

      {/* Registry Selector */}
      <Card className="rounded-2xl border border-slate-200/80 shadow-sm bg-white overflow-hidden text-slate-900">
        <CardHeader className="py-2.5 px-6 bg-slate-50 border-b border-slate-200 flex flex-row items-center justify-between">
          <div className="flex items-center gap-2">
            <Search className="h-3.5 w-3.5 text-slate-500" />
            <CardTitle className="text-xs font-black uppercase text-slate-700 tracking-wider">
              Student Registry Selector
            </CardTitle>
          </div>
          <span className="text-[11px] font-bold text-slate-500">
            {students?.length || 0} Registered Scholars
          </span>
        </CardHeader>
        <CardContent className="p-4 flex flex-col md:flex-row gap-4 items-center">
          <div className="relative flex-1 w-full">
            <Popover open={isSearchOpen} onOpenChange={setIsSearchOpen}>
              <PopoverTrigger asChild>
                <Button 
                  variant="outline" 
                  className="w-full justify-between h-11 bg-white rounded-xl px-4 border-slate-200 font-bold text-slate-900 hover:bg-slate-50 shadow-sm"
                >
                  <div className="flex items-center gap-2 truncate">
                    <Search className="h-4 w-4 text-sky-600 shrink-0" />
                    <span className="text-slate-900 truncate">
                      {currentStudent ? `${currentStudent.name} (Adm: ${currentStudent.admissionNo} • Class: ${studentClass?.name || 'Class'})` : "Lookup Student in SGPC Registry..."}
                    </span>
                  </div>
                  <ChevronRight className={cn("h-4 w-4 shrink-0 opacity-50 transition-transform", isSearchOpen && "rotate-90")} />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[650px] p-0 shadow-2xl rounded-2xl" align="start">
                <Command className="text-slate-900">
                  <CommandInput placeholder="Search student by name, admission no, roll no..." className="h-11 font-medium" />
                  <CommandList className="max-h-[300px]">
                    <CommandEmpty>No records identified in registry.</CommandEmpty>
                    <CommandGroup heading="Active Scholars">
                      {(students || []).map((s) => (
                        <CommandItem 
                          key={s.id} 
                          value={`${s.name} ${s.admissionNo} ${s.rollNo || ''}`} 
                          onSelect={() => { 
                            setCurrentStudent(s); 
                            setManualReceiptNo(''); 
                            setIsSearchOpen(false); 
                          }} 
                          className="cursor-pointer font-bold text-slate-900 py-2.5 px-4 flex items-center justify-between"
                        >
                          <div className="flex items-center gap-2.5">
                            <UserCircle2 className="h-5 w-5 text-sky-600" />
                            <div>
                              <div className="font-bold text-slate-900">{s.name}</div>
                              <div className="text-[11px] font-normal text-slate-500">
                                Adm: {s.admissionNo} {s.rollNo ? `• Roll: ${s.rollNo}` : ''}
                              </div>
                            </div>
                          </div>
                          <Badge variant="outline" className="font-mono text-[10px]">
                            {s.className || 'Class'}
                          </Badge>
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
          </div>
        </CardContent>
      </Card>

      {/* Override Fee Structure & Transport Quick Banner */}
      {currentStudent && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-gradient-to-r from-sky-50 via-indigo-50/50 to-white border border-sky-200/90 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-sky-600 text-white flex items-center justify-center font-black shadow-xs shrink-0">
              <UserCog className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-black uppercase text-slate-900 tracking-wider">
                Fee Structure, Transport Fare &amp; Concessions Control
              </p>
              <p className="text-[11px] text-slate-600">
                Class Structure: <strong>{currentStudent.className || 'Default'}</strong> · Transport: <strong>{Number(currentStudent.transportFare) > 0 ? `₹${currentStudent.transportFare}/mo` : 'No Transport'}</strong> · Category: <strong>{currentStudent.admissionCategory || 'General'}</strong>
              </p>
            </div>
          </div>
          <OverrideStudentDetailsDialog 
            student={currentStudent} 
            onSaved={handleStudentUpdated}
            trigger={
              <Button 
                className="h-9 px-4 rounded-xl bg-sky-700 hover:bg-sky-800 text-white font-black text-xs uppercase tracking-wider shadow-sm gap-1.5 shrink-0"
              >
                <UserCog className="h-3.5 w-3.5" />
                <span>Override Fee &amp; Transport</span>
              </Button>
            }
          />
        </div>
      )}

      {/* Fee setup and student assessment */}
      <div className="grid grid-cols-1 gap-6">
        
        {/* Left Column: Profile Abstract & Logic */}
        <div className="space-y-6">
          
          {/* Profile Abstract Card (SGPC Institutional Styling) */}
          <Card className="rounded-2xl border border-slate-200/80 shadow-md overflow-hidden bg-white">
            <CardHeader className="bg-slate-900 text-white py-3 px-6 flex flex-row items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-sky-400" />
                <CardTitle className="text-xs font-black uppercase text-white tracking-wider">
                  Profile Abstract & Dossier
                </CardTitle>
              </div>

              <div className="flex items-center gap-2">
                {currentStudent && (
                  <>
                    <Badge variant="outline" className="text-[10px] font-bold border-sky-400/40 text-sky-300 bg-sky-950/50">
                      {currentStudent.studentType === 'New' ? 'New Admission' : 'Continuing'}
                    </Badge>
                    <OverrideStudentDetailsDialog 
                      student={currentStudent} 
                      onSaved={handleStudentUpdated}
                      trigger={
                        <Button 
                          size="sm" 
                          variant="ghost" 
                          className="h-7 px-2.5 text-[11px] font-black rounded-lg bg-sky-600/30 text-sky-200 hover:bg-sky-600 hover:text-white transition-all gap-1 border border-sky-500/30"
                        >
                          <UserCog className="h-3 w-3" />
                          <span>Override</span>
                        </Button>
                      }
                    />
                  </>
                )}
              </div>
            </CardHeader>
            <CardContent className="p-6 bg-white">
              <div className="flex flex-col sm:flex-row gap-6 items-start">
                <div className="flex-1 space-y-1 w-full">
                  {[
                    { label: 'Full Name', value: currentStudent?.name },
                    { label: 'Admission No', value: currentStudent?.admissionNo },
                    { label: 'Class & Section', value: `${studentClass?.name || currentStudent?.className || '-'} ${currentStudent?.section ? `(Sec ${currentStudent.section})` : ''}` },
                    { label: 'Roll Number', value: currentStudent?.rollNo || currentStudent?.rollNumber || '-' },
                    { label: 'Student Type', value: currentStudent?.studentType ? `${currentStudent.studentType} Admission` : '-' },
                    { label: "Father's Name", value: currentStudent?.fatherName },
                    { label: 'Parent Mobile', value: currentStudent?.phoneNumber || currentStudent?.fatherPhone },
                    { 
                      label: 'Transport Status', 
                      value: currentStudent?.transportEnrolled 
                        ? `${currentStudent.transportTripType || 'Both Sides'} • ${currentStudent.transportRouteName || 'Fleet Enrolled'} (₹${currentStudent.transportFare || 0}/mo)`
                        : 'Private / No Bus' 
                    },
                    {
                      label: 'Bus Concession',
                      value: currentStudent?.transportDiscountType && currentStudent.transportDiscountType !== 'None'
                        ? `${currentStudent.transportDiscountValue}${currentStudent.transportDiscountType === 'Percentage' ? '%' : ' ₹'} off (${currentStudent.transportDiscountReason || 'Concession'})`
                        : 'Standard Fare (No Concession)'
                    }
                  ].map((item, i) => (
                    <div key={i} className="grid grid-cols-12 gap-2 text-[12px] border-b border-slate-100 py-1.5 last:border-0 items-center">
                      <span className="col-span-4 font-bold text-slate-700">{item.label}</span>
                      <span className="col-span-1 text-center text-slate-400">:</span>
                      <span className="col-span-7 font-medium text-slate-900 truncate">
                        {item.value || '—'}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="shrink-0 mx-auto sm:mx-0">
                  <div className="h-32 w-28 rounded-2xl border-2 border-slate-200 overflow-hidden bg-slate-50 relative shadow-sm flex items-center justify-center">
                    {currentStudent?.photoUrl ? (
                      <Image src={currentStudent.photoUrl} alt="Student" fill className="object-cover" />
                    ) : (
                      <UserCircle2 className="h-16 w-16 text-slate-300" />
                    )}
                  </div>
                  <div className="text-center mt-2">
                    <Badge variant="outline" className="text-[10px] font-bold text-slate-600 border-slate-300">
                      {currentStudent?.status || 'Active'}
                    </Badge>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Audit Logic & Period Parameters */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            
            {/* Logic Card */}
            <Card className="rounded-2xl border border-slate-200/80 shadow-sm bg-white overflow-hidden">
              <CardHeader className="py-2.5 px-6 bg-slate-50 border-b border-slate-200">
                <CardTitle className="text-xs font-black uppercase text-slate-700 tracking-wider flex items-center gap-2">
                  <Calendar className="h-3.5 w-3.5 text-sky-600" />
                  Audit Period & Compute
                </CardTitle>
              </CardHeader>
              <CardContent className="p-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <Label className="text-[10px] font-black uppercase text-slate-500">End Month</Label>
                    <Select value={selectedMonth} onValueChange={setSelectedMonth}>
                      <SelectTrigger className="h-9 bg-white border-slate-200 font-bold text-xs rounded-xl">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl">
                        {MONTHS.map((month, monthIndex) => (
                          <SelectItem
                            key={month}
                            value={month}
                            disabled={monthIndex < admissionMonthWindow.startMonthIndex}
                            className="font-bold text-xs"
                          >
                            {month}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[10px] font-black uppercase text-slate-500">Receipt Date</Label>
                    <Input 
                      type="date" 
                      value={collectionDate} 
                      onChange={e => setSelectedDate(e.target.value)} 
                      className="h-9 bg-white border-slate-200 font-bold text-xs rounded-xl" 
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="admission-month-fee-percent" className="text-[10px] font-black uppercase text-slate-500">
                      Admission Month Fee %
                    </Label>
                    <div className="flex gap-2">
                      <Input
                        id="admission-month-fee-percent"
                        type="number"
                        min="0"
                        max="100"
                        value={admissionMonthFeePercent}
                        onChange={(event) => setAdmissionMonthFeePercent(event.target.value)}
                        disabled={!canManageReceipts || isSavingAdmissionFeeAdjustment || admissionMonthWindow.adjustmentMonthIndex === null}
                        className="h-9 bg-white border-slate-200 font-bold text-xs rounded-xl"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        onClick={handleSaveAdmissionMonthAdjustment}
                        disabled={!canManageReceipts || isSavingAdmissionFeeAdjustment || !currentStudent || admissionMonthWindow.adjustmentMonthIndex === null}
                        className="h-9 shrink-0 rounded-xl px-3 text-xs font-bold"
                      >
                        {isSavingAdmissionFeeAdjustment ? 'Saving…' : 'Save'}
                      </Button>
                    </div>
                    <p className="text-[10px] text-slate-500">
                      {admissionMonthWindow.adjustmentMonthIndex === null
                        ? 'No admission-month adjustment applies in this academic year.'
                        : `Applies to every monthly component in ${MONTHS[admissionMonthWindow.adjustmentMonthIndex]} only. Save, then recompute dues. Parent payments use the saved adjustment.`}
                    </p>
                  </div>
                </div>

                <Button 
                  className="w-full bg-slate-900 hover:bg-slate-800 font-black uppercase tracking-wider text-xs h-10 shadow-md text-white rounded-xl gap-2" 
                  onClick={handleGetFee}
                >
                  <Calculator className="h-4 w-4 text-sky-400" /> 
                  COMPUTE DUES & CONCESSIONS
                </Button>
              </CardContent>
            </Card>

            {/* Waiver Protocol & Individual Transport Discount Selector */}
            <Card className="rounded-2xl border border-slate-200/80 shadow-sm bg-white overflow-hidden text-slate-900">
              <CardHeader className="py-2.5 px-6 bg-slate-50 border-b border-slate-200 flex flex-row items-center justify-between">
                <CardTitle className="text-xs font-black uppercase text-slate-700 tracking-wider flex items-center gap-2">
                  <TicketPercent className="h-3.5 w-3.5 text-emerald-600" />
                  Waiver & Concession Protocol
                </CardTitle>
              </CardHeader>
              <CardContent className="p-5 space-y-4">
                
                {/* 1. Academic Tuition Concession */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <Label className="text-[10px] font-black uppercase text-slate-500">Tuition Waiver Scheme</Label>
                    {calculatedTuitionDiscountValue > 0 && (
                      <span className="text-[10px] font-black text-emerald-700">
                        -₹{currencyFormatter.format(calculatedTuitionDiscountValue)}
                      </span>
                    )}
                  </div>
                  <Select value={selectedDiscountId} onValueChange={setSelectedDiscountId}>
                    <SelectTrigger className="h-9 bg-white border-slate-200 text-slate-900 font-bold text-xs rounded-xl">
                      <SelectValue placeholder="No discount" />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl text-slate-900">
                      <SelectItem value="none" className="italic">Standard (No Tuition Concession)</SelectItem>
                      {feeDiscounts?.filter(d => d.isActive).map(d => (
                        <SelectItem key={d.id} value={d.id} className="font-bold text-xs">
                          {d.name} ({d.value}{d.discountType === 'Percentage' ? '%' : ' INR'})
                        </SelectItem>
                      ))}
                      <SelectItem value="manual" className="font-bold text-emerald-700 text-xs">Custom Manual Amount</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {selectedDiscountId === 'manual' && (
                  <div className="space-y-1">
                    <Label className="text-[10px] font-black uppercase text-slate-500">Manual Concession (₹)</Label>
                    <Input 
                      type="number" 
                      value={manualDiscountAmount} 
                      onChange={e => setManualDiscountAmount(Number(e.target.value))} 
                      className="h-9 bg-white border-slate-200 font-black text-xs rounded-xl" 
                    />
                  </div>
                )}

                {/* 2. Individual Transport Concession Selector */}
                <div className="space-y-1 pt-1 border-t border-slate-100">
                  <div className="flex items-center justify-between">
                    <Label className="text-[10px] font-black uppercase text-amber-900 flex items-center gap-1">
                      <BusFront className="h-3 w-3 text-amber-600" />
                      Transport Concession (Per-Student)
                    </Label>
                    {calculatedTransportDiscountTotal > 0 && (
                      <span className="text-[10px] font-black text-emerald-700">
                        -₹{currencyFormatter.format(calculatedTransportDiscountTotal)}
                      </span>
                    )}
                  </div>
                  <Select 
                    value={transportDiscountMode} 
                    onValueChange={(val: any) => setTransportDiscountMode(val)}
                  >
                    <SelectTrigger className="h-9 bg-amber-50/50 border-amber-200 text-amber-950 font-bold text-xs rounded-xl">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl text-slate-900">
                      <SelectItem value="profile" className="font-bold text-xs">
                        From Student Profile {currentStudent?.transportDiscountType && currentStudent.transportDiscountType !== 'None' ? `(${currentStudent.transportDiscountValue}${currentStudent.transportDiscountType === 'Percentage' ? '%' : ' ₹'})` : '(None configured)'}
                      </SelectItem>
                      <SelectItem value="none" className="italic text-xs">No Transport Concession (0%)</SelectItem>
                      <SelectItem value="percent_100" className="font-bold text-emerald-700 text-xs">100% Free Bus (Full Waiver)</SelectItem>
                      <SelectItem value="percent_50" className="font-bold text-emerald-700 text-xs">50% Sibling Concession</SelectItem>
                      <SelectItem value="percent_25" className="font-bold text-emerald-700 text-xs">25% Route Allowance</SelectItem>
                      <SelectItem value="custom_percent" className="font-bold text-xs">Custom Percentage (%)</SelectItem>
                      <SelectItem value="custom_fixed" className="font-bold text-xs">Custom Fixed Amount (₹ / month)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {(transportDiscountMode === 'custom_percent' || transportDiscountMode === 'custom_fixed') && (
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <Label className="text-[10px] font-black uppercase text-slate-500">
                        {transportDiscountMode === 'custom_percent' ? 'Discount %' : 'Discount ₹ / mo'}
                      </Label>
                      <Input 
                        type="number"
                        value={customTransportDiscountVal}
                        onChange={e => setCustomTransportDiscountVal(Number(e.target.value) || 0)}
                        className="h-8 bg-white border-amber-300 font-bold text-xs rounded-lg"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[10px] font-black uppercase text-slate-500">Reason</Label>
                      <Input 
                        value={customTransportDiscountReason}
                        onChange={e => setCustomTransportDiscountReason(e.target.value)}
                        placeholder="e.g. Staff Child"
                        className="h-8 bg-white border-amber-300 font-bold text-xs rounded-lg"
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
                    className="w-full h-8 text-[10px] font-black rounded-lg border-emerald-300 text-emerald-700 hover:bg-emerald-50 gap-1.5"
                  >
                    <Save className="h-3 w-3" />
                    <span>Save This Concession To Student Profile</span>
                  </Button>
                )}
              </CardContent>
            </Card>
          </div>
        </div>

      </div>

      {/* Settlement & Assessment */}
      <div className="flex flex-col gap-6">
        
        {/* Component Analysis / Assessment Ledger */}
        <div className="order-2 space-y-4">
          <Card className="rounded-2xl border border-slate-200/80 shadow-md overflow-hidden bg-white">
            <CardHeader className="bg-slate-900 text-white py-3 px-6 flex flex-row items-center justify-between">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-sky-400" />
                <CardTitle className="text-xs font-black uppercase text-white tracking-wider">
                  Assessment Ledger & Component Analysis
                </CardTitle>
              </div>
              <Badge variant="outline" className="text-xs text-sky-200 border-sky-400/40">
                {feeHeads.filter(h => h.selected).length} Active Heads
              </Badge>
            </CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-sky-50/70 px-4 py-2.5">
              <p className="text-xs font-semibold text-slate-600">Record a payment against the selected assessment.</p>
              <Button type="button" size="sm" onClick={() => document.getElementById('fee-settlement-gateway')?.scrollIntoView({ behavior: 'smooth', block: 'center' })} className="rounded-lg gap-2">
                <CreditCard className="h-4 w-4" /> Collect payment
              </Button>
            </div>
            <CardContent className="p-0 text-slate-900">
              <Table>
                <TableHeader className="bg-slate-50 border-b border-slate-200">
                  <TableRow className="border-none">
                    <TableHead className="w-12 pl-6"></TableHead>
                    <TableHead className="text-[10px] font-black uppercase text-slate-600">Fee Component</TableHead>
                    <TableHead className="text-[10px] font-black uppercase text-slate-600 text-right">Computed Due</TableHead>
                    <TableHead className="text-[10px] font-black uppercase text-right pr-6 text-slate-600">Adjustment / Realized</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {feeHeads.length > 0 ? (
                    feeHeads.map((head, idx) => (
                      <TableRow key={head.id} className="border-b border-slate-100 hover:bg-slate-50/50 text-slate-900">
                        <TableCell className="pl-6">
                          <Checkbox 
                            checked={head.selected} 
                            onCheckedChange={(val) => { 
                              const newHeads = [...feeHeads]; 
                              newHeads[idx].selected = !!val; 
                              setFeeHeads(newHeads); 
                            }}
                          />
                        </TableCell>
                        <TableCell className="py-3">
                          <div className="font-bold text-sm text-slate-800">{head.name}</div>
                          {head.isTransport && head.transportDiscountAmount && head.transportDiscountAmount > 0 ? (
                            <div className="text-[11px] font-bold text-emerald-700 flex items-center gap-1 mt-0.5">
                              <TicketPercent className="h-3 w-3" />
                              <span>{head.transportDiscountNote || 'Transport Concession'}: -₹{head.transportDiscountAmount}</span>
                            </div>
                          ) : null}
                        </TableCell>
                        <TableCell className="text-right font-bold text-xs text-slate-500">
                          ₹{currencyFormatter.format(head.dueAmount)}
                        </TableCell>
                        <TableCell className="text-right pr-6">
                          <Input 
                            type="number" 
                            className="h-8 w-28 text-right ml-auto bg-slate-50 border border-slate-200 font-black text-slate-900 rounded-lg shadow-sm" 
                            value={head.paidAmount} 
                            onChange={(e) => { 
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
                      <TableCell colSpan={4} className="h-36 text-center text-slate-400 italic font-medium">
                        Click "COMPUTE DUES & CONCESSIONS" above to load fee components.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
            <div className="border-t border-slate-200 bg-slate-50/80">
              <button
                type="button"
                aria-expanded={showReceiptHistory}
                onClick={() => setShowReceiptHistory(value => !value)}
                className="flex w-full flex-wrap items-center justify-between gap-3 px-5 py-3 text-left transition-colors hover:bg-sky-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-500"
              >
                <span className="flex items-center gap-2 text-sm font-black text-slate-800">
                  <Receipt className="h-4 w-4 text-sky-700" /> Receipt history
                  <span className="text-xs font-medium text-slate-500">in this assessment ledger</span>
                </span>
                <span className="flex flex-wrap items-center gap-2">
                  <Badge className="border-emerald-200 bg-emerald-50 text-xs font-bold text-emerald-800">Total paid: &#8377;{currencyFormatter.format(totalHistoricalReceipts)}</Badge>
                  <Badge variant="outline" className="border-slate-300 bg-white text-xs text-slate-600">{userReceipts.length} receipts</Badge>
                  <ChevronRight className={cn('h-4 w-4 text-slate-500 transition-transform duration-300 ease-in-out', showReceiptHistory && 'rotate-90')} />
                </span>
              </button>
              <div className={cn('grid transition-[grid-template-rows,opacity] duration-300 ease-in-out', showReceiptHistory ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0')}>
                <div className="min-h-0 overflow-hidden">
                  <div className="overflow-x-auto border-t border-slate-200 bg-white">
              <Table>
                <TableHeader className="bg-slate-50 border-b border-slate-200">
                  <TableRow className="border-none">
                    <TableHead className="text-[10px] font-black uppercase text-slate-600 pl-6">Receipt No.</TableHead>
                    <TableHead className="text-[10px] font-black uppercase text-slate-600">Amount</TableHead>
                    <TableHead className="text-[10px] font-black uppercase text-slate-600">Date</TableHead>
                    <TableHead className="text-[10px] font-black uppercase text-slate-600 text-right pr-6">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {userReceipts.length > 0 ? (
                    userReceipts.map((r) => (
                      <React.Fragment key={r.id}>
                      <TableRow className="cursor-pointer border-b border-slate-100 text-slate-900 transition-all hover:bg-slate-50/80" onClick={() => setExpandedReceiptId(id => id === r.id ? null : r.id)}>
                        <TableCell className="pl-6 py-3 font-mono text-xs font-bold text-slate-900">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-black text-sky-800">{r.receiptNo}</span>
                            {((r as any).gateway === 'razorpay' || r.mode === 'Razorpay') ? (
                              <Badge variant="outline" className="text-[9px] font-bold px-1.5 py-0 h-4 border-sky-400/40 text-sky-700 bg-sky-50">
                                Razorpay
                              </Badge>
                            ) : (r.mode === 'UPI' || (r as any).source === 'online_upi') ? (
                              <Badge variant="outline" className="text-[9px] font-bold px-1.5 py-0 h-4 border-emerald-400/40 text-emerald-700 bg-emerald-50">
                                UPI
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="text-[9px] font-bold px-1.5 py-0 h-4 border-slate-200 text-slate-600">
                                {r.mode}
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="py-3 font-black text-sm text-slate-900">
                          ₹{currencyFormatter.format(r.amount)}
                        </TableCell>
                        <TableCell className="py-3 text-[11px] font-bold text-slate-500">
                          {format(new Date(r.receivedOn), 'dd/MM/yyyy')}
                        </TableCell>
                        <TableCell className="pr-6 py-3 text-right">
                          <div className="flex justify-end gap-1.5">
                            {canManageReceipts && <EditReceiptDialog receipt={r} />}
                            {canManageReceipts && (
                              <AlertDialog>
                                <AlertDialogTrigger asChild>
                                  <Button variant="ghost" size="icon" className="h-8 w-8 rounded-xl border border-red-200 text-red-600 hover:bg-red-50">
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </Button>
                                </AlertDialogTrigger>
                                <AlertDialogContent className="rounded-3xl border border-slate-200 shadow-2xl">
                                  <AlertDialogHeader>
                                    <AlertDialogTitle className="text-xl font-black">Archive Fee Receipt?</AlertDialogTitle>
                                    <AlertDialogDescription className="font-medium text-sm text-slate-600">
                                      Permanently delete receipt <b>{r.receiptNo}</b> for ₹{currencyFormatter.format(r.amount)}. Dues will be restored.
                                    </AlertDialogDescription>
                                  </AlertDialogHeader>
                                  <AlertDialogFooter>
                                    <AlertDialogCancel className="rounded-2xl font-bold h-11 px-6">Keep Record</AlertDialogCancel>
                                    <AlertDialogAction
                                      onClick={async () => {
                                        try {
                                          await deleteStudentReceipt(r.id);
                                          toast({
                                            title: 'Fee Receipt Deleted 🟢',
                                            description: `Receipt ${r.receiptNo} removed. Student fee dues recalculated.`,
                                          });
                                        } catch (err: any) {
                                          toast({
                                            variant: 'destructive',
                                            title: 'Delete Failed',
                                            description: err?.message || 'Could not delete receipt.',
                                          });
                                        }
                                      }}
                                      className="rounded-2xl font-black bg-red-600 hover:bg-red-700 text-white h-11 px-6 shadow-md"
                                    >
                                      Delete Receipt
                                    </AlertDialogAction>
                                  </AlertDialogFooter>
                                </AlertDialogContent>
                              </AlertDialog>
                            )}
                            <Button 
                              variant="outline" 
                              size="icon" 
                              className="h-8 w-8 rounded-xl border border-slate-200 text-sky-700 hover:bg-sky-50 shadow-sm" 
                              onClick={() => handlePrintReceipt(r)}
                            >
                              <Printer className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                      {expandedReceiptId === r.id && (
                        <TableRow className="bg-sky-50/60">
                          <TableCell colSpan={4} className="px-6 py-4">
                            <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2 lg:grid-cols-3">
                              <div><p className="text-slate-500">Payment method</p><p className="font-bold text-slate-900">{String(r.paymentMode || r.mode || 'Not recorded')} · {((r as any).source === 'online_upi' || (r as any).gateway || /upi|razorpay|card|neft|net.?banking|online|imps|rtgs/i.test(String(r.paymentMode || r.mode || ''))) ? 'Online' : 'Offline / counter'}</p></div>
                              <div><p className="text-slate-500">Transaction / reference</p><p className="break-all font-mono font-semibold text-slate-900">{r.referenceNo || (r as any).transactionId || (r as any).utr || (r as any).chequeNo || 'Not recorded'}</p></div>
                              <div><p className="text-slate-500">Period / status</p><p className="font-semibold text-slate-900">{r.period || 'Period not recorded'} · {r.status || 'Paid'}</p></div>
                              <div className="sm:col-span-2 lg:col-span-3"><p className="mb-1 text-slate-500">Fee-head breakdown</p><div className="flex flex-wrap gap-2">{(r.items || []).map((item, index) => <Badge key={index} variant="outline" className="bg-white">{item.headName}: ₹{currencyFormatter.format(Number(item.paidAmount) || 0)}</Badge>)}</div></div>
                            </div>
                          </TableCell>
                        </TableRow>
                      )}
                      </React.Fragment>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={4} className="h-64 text-center opacity-30 uppercase font-black text-xs text-slate-500">
                        No previous receipts identified in registry
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
                  </div>
                </div>
              </div>
            </div>
          </Card>
        </div>

        {/* Settlement Gateway / Receipt Creation */}
        <div className="order-1 space-y-4">
          <Card id="fee-settlement-gateway" className="rounded-2xl border border-sky-200 shadow-lg shadow-sky-950/5 overflow-hidden bg-white scroll-mt-24 animate-in fade-in slide-in-from-top-2 duration-500">
            <CardHeader className="bg-gradient-to-r from-slate-950 via-sky-950 to-slate-900 text-white py-4 px-6 flex flex-row items-center justify-between">
              <div className="flex items-center gap-2">
                <CreditCard className="h-4 w-4 text-sky-400" />
                <CardTitle className="text-xs font-black uppercase text-white tracking-wider">
                  Settlement & Receipt Gateway
                </CardTitle>
              </div>
              <Badge className="bg-sky-500/20 text-sky-200 border-sky-400/30 text-xs font-bold">
                SGPC Direct Recovery
              </Badge>
            </CardHeader>
            <CardContent className="p-6 grid grid-cols-2 gap-x-5 gap-y-4 text-slate-900">
              
              <div className="space-y-1">
                <Label className="text-[10px] font-black uppercase text-slate-500">Receipt Number *</Label>
                <Input 
                  value={manualReceiptNo} 
                  onChange={e => setManualReceiptNo(e.target.value)} 
                  className="bg-white border-slate-200 font-mono font-black h-10 rounded-xl shadow-sm" 
                />
              </div>

              <div className="space-y-1">
                <Label className="text-[10px] font-black uppercase text-slate-500">Payment Instrument / Mode</Label>
                <Select value={paymentMode} onValueChange={(v: any) => setPaymentMode(v)}>
                  <SelectTrigger className="bg-white border-slate-200 h-10 font-bold text-slate-900 rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-2xl shadow-2xl text-slate-900">
                    <SelectItem value="Cash" className="font-bold">Cash In Hand</SelectItem>
                    <SelectItem value="Razorpay" className="font-bold text-sky-700">⚡ Razorpay Online Gateway</SelectItem>
                    <SelectItem value="UPI" className="font-bold">UPI / QR Transfer</SelectItem>
                    <SelectItem value="NEFT" className="font-bold">NEFT / RTGS / Bank Wire</SelectItem>
                    <SelectItem value="Cheque" className="font-bold">Clearing Cheque</SelectItem>
                    <SelectItem value="Card" className="font-bold">Debit / Credit Card Swiped</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {paymentMode !== 'Cash' && (
                <div className="col-span-2 space-y-1">
                  <Label className="text-[10px] font-black uppercase text-slate-500 flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <Landmark className="h-3 w-3 text-emerald-600" /> Fee Collection Receiving Bank Account *
                    </span>
                    {availableFeeBanks.find(b => b.id === receivingBankId) && (
                      <span className="text-[10px] text-emerald-700 font-bold">
                        {(availableFeeBanks.find(b => b.id === receivingBankId) as any)?.accountNumber 
                          ? `A/C ••••${String((availableFeeBanks.find(b => b.id === receivingBankId) as any)?.accountNumber).slice(-4)}` 
                          : 'Details Pending Confirmation'}
                        {(availableFeeBanks.find(b => b.id === receivingBankId) as any)?.upiId 
                          ? ` · UPI: ${(availableFeeBanks.find(b => b.id === receivingBankId) as any)?.upiId}` 
                          : ''}
                      </span>
                    )}
                  </Label>
                  <Select value={receivingBankId} onValueChange={(v) => setReceivingBankId(v)}>
                    <SelectTrigger className="bg-white border-slate-200 h-10 font-bold text-slate-900 rounded-xl">
                      <SelectValue placeholder="Select Fee Collection Bank" />
                    </SelectTrigger>
                    <SelectContent className="rounded-2xl shadow-2xl text-slate-900">
                      {availableFeeBanks.map((b) => (
                        <SelectItem key={b.id} value={b.id} className="font-bold">
                          {b.name} {(b as any).accountNumber ? `(••••${String((b as any).accountNumber).slice(-4)})` : '(Details Unconfirmed)'}
                          {(b as any).upiId ? ` [UPI: ${(b as any).upiId}]` : ''}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {/* Financial Calculation Summary Tiles */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-0.5 shadow-sm">
                <Label className="text-[10px] font-black uppercase text-slate-500">Computed Gross Fees</Label>
                <div className="font-black text-base text-slate-600">
                  ₹{currencyFormatter.format(subtotal)}
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-0.5 shadow-sm">
                <Label className="text-[10px] font-black uppercase text-emerald-800 flex items-center gap-1">
                  <TicketPercent className="h-3 w-3" />
                  Total Concessions
                </Label>
                <div className="font-black text-base text-emerald-700">
                  -₹{currencyFormatter.format(calculatedTuitionDiscountValue + calculatedTransportDiscountTotal)}
                </div>
              </div>

              {/* Net Payable Banner (SGPC Deep Navy Institutional Style) */}
              <div className="col-span-2 p-5 rounded-2xl bg-gradient-to-r from-slate-900 via-sky-950 to-slate-900 text-white space-y-1 shadow-lg text-center relative overflow-hidden border border-sky-900/50">
                <div className="absolute top-0 right-0 w-64 h-64 bg-sky-500/10 rounded-full blur-2xl pointer-events-none" />
                <Label className="text-[10px] font-black uppercase text-sky-300 tracking-[0.2em] relative z-10">
                  Net Realized Receipt Amount
                </Label>
                <div className="text-3xl font-black tracking-tight text-white relative z-10">
                  ₹{currencyFormatter.format(depositAmount)}
                </div>
              </div>

              {/* Dynamic Live UPI QR Payment Card when UPI Mode is selected */}
              {paymentMode === 'UPI' && currentStudent && (
                <div className="col-span-2">
                  <DynamicUpiPaymentCard
                    student={currentStudent}
                    amount={depositAmount}
                    feeHeads={feeHeads.filter(h => h.selected)}
                    onPaymentVerified={(v) => {
                      setManualReceiptNo(v.receiptNo);
                      setReferenceNo(v.utrNumber);
                      setNarration(prev => prev ? `${prev} | Bank Verified UPI UTR: ${v.utrNumber}` : `Bank Verified UPI UTR: ${v.utrNumber}`);
                    }}
                  />
                </div>
              )}

              {/* Audit Proof / Verification */}
              <div className="col-span-2 space-y-2 pt-1">
                <div className="flex items-center justify-between text-slate-900">
                  <Label className="text-[10px] font-black uppercase text-slate-500">
                    Audit Verification Evidence
                  </Label>
                  <div className="flex gap-2">
                    <Button 
                      type="button" 
                      variant="outline" 
                      size="sm" 
                      className="h-7 text-xs rounded-lg font-bold bg-white" 
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <Upload className="mr-1.5 h-3 w-3 text-sky-600" /> Upload
                    </Button>
                    <Button 
                      type="button" 
                      variant="outline" 
                      size="sm" 
                      className="h-7 text-xs rounded-lg font-bold bg-white" 
                      onClick={handleCameraOpen}
                    >
                      <Camera className="mr-1.5 h-3 w-3 text-sky-600" /> Capture
                    </Button>
                  </div>
                  <input type="file" ref={fileInputRef} className="hidden" multiple accept="image/*" onChange={handleFileChange} />
                </div>

                {receiptProofs.length > 0 ? (
                  <div className="grid grid-cols-4 gap-2">
                    {receiptProofs.map((p, i) => (
                      <div key={i} className="relative group aspect-square rounded-xl overflow-hidden border bg-white shadow-sm">
                        <Image src={p.dataUrl} alt="Proof" fill className="object-cover" />
                        <Button 
                          type="button" 
                          variant="destructive" 
                          size="icon" 
                          className="absolute top-0.5 right-0.5 h-5 w-5 rounded-md opacity-0 group-hover:opacity-100" 
                          onClick={() => setReceiptProofs(prev => prev.filter((_, idx) => idx !== i))}
                        >
                          <X className="h-3 w-3" />
                        </Button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className={cn(
                    "h-20 rounded-xl border border-dashed flex flex-col items-center justify-center text-muted-foreground/60 gap-1 transition-all bg-slate-50",
                    ['UPI', 'Card', 'NEFT', 'Cheque'].includes(paymentMode) && "border-amber-300 bg-amber-50/30 text-amber-900"
                  )}>
                    <ShieldAlert className={cn(
                      "h-5 w-5 opacity-40",
                      ['UPI', 'Card', 'NEFT', 'Cheque'].includes(paymentMode) && "text-amber-600 opacity-100"
                    )} />
                    <p className="text-[10px] font-bold uppercase tracking-wider">
                      {paymentMode === 'UPI' && referenceNo.trim()
                        ? 'Bank UTR Verified — Official receipt ready to generate'
                        : ['UPI', 'Card', 'NEFT', 'Cheque'].includes(paymentMode) 
                          ? 'Screenshot/slip mandated for digital modes (or verify via Bank UTR above)' 
                          : 'Optional verification capture'}
                    </p>
                  </div>
                )}
              </div>

              {/* Reference & Remarks */}
              <div className="col-span-2 space-y-1">
                <Label className="text-[10px] font-black uppercase text-slate-500">
                  Ref No / Cheque No / Bank Name
                </Label>
                <div className="flex gap-2">
                  <Input 
                    value={referenceNo} 
                    onChange={e => setReferenceNo(e.target.value)} 
                    className="bg-white border-slate-200 h-10 font-bold flex-1 rounded-xl text-xs" 
                    placeholder="Ref / Cheque #" 
                  />
                  <Input 
                    value={sourceBankName} 
                    onChange={e => setSourceBankName(e.target.value)} 
                    className="bg-white border-slate-200 h-10 font-bold flex-1 rounded-xl text-xs" 
                    placeholder="Issuing Bank" 
                  />
                </div>
              </div>

              <div className="col-span-2 space-y-1">
                <Label className="text-[10px] font-black uppercase text-slate-500">Audit Remarks / Concession Notes</Label>
                <Textarea 
                  value={narration} 
                  onChange={e => setNarration(e.target.value)} 
                  className="bg-white border-slate-200 min-h-[50px] resize-none rounded-xl shadow-sm text-slate-900 text-xs" 
                  placeholder="Record justification for transport waiver or concessions..." 
                />
              </div>

              {/* Generate Receipt Action Button */}
              <div className="col-span-2 pt-2">
                <Button 
                  className="w-full h-12 bg-slate-900 hover:bg-slate-800 text-white font-black text-sm uppercase tracking-wider rounded-xl shadow-xl active:scale-[0.99] transition-all gap-2" 
                  onClick={handleDepositFee} 
                  disabled={
                    isProcessing || 
                    !depositAmount || 
                    (['Card', 'NEFT', 'Cheque'].includes(paymentMode) && receiptProofs.length === 0) ||
                    (paymentMode === 'UPI' && receiptProofs.length === 0 && !referenceNo.trim())
                  }
                >
                  {isProcessing ? (
                    <RotateCcw className="mr-2 h-4 w-4 animate-spin text-sky-400" />
                  ) : (
                    <Printer className="mr-2 h-4 w-4 text-amber-400" />
                  )}
                  CONFIRM & GENERATE SGPC RECEIPT
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Month-by-month fee ledger */}
      {currentStudent && (
        <Card className="overflow-hidden rounded-2xl border-slate-200 shadow-sm">
          <CardHeader className="flex flex-col gap-2 bg-slate-50 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base font-black">Monthly Fee Balance</CardTitle>
              <p className="text-xs text-slate-500">Month-wise demand, payments allocated against the oldest outstanding month, and remaining balance.</p>
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              <Badge variant="outline">Annual demand: ₹{currencyFormatter.format(monthlyFeeBreakdown.reduce((sum, row) => sum + row.due, 0))}</Badge>
              <Badge className="bg-emerald-100 text-emerald-800">Paid: ₹{currencyFormatter.format(monthlyFeeBreakdown.reduce((sum, row) => sum + row.paid, 0))}</Badge>
              <Badge className="bg-rose-100 text-rose-800">Balance: ₹{currencyFormatter.format(monthlyFeeBreakdown.reduce((sum, row) => sum + row.balance, 0))}</Badge>
            </div>
          </CardHeader>
          <CardContent className="p-4">
            {monthlyFeeBreakdown.length ? (
              <div className="flex flex-col gap-3">
                {monthlyFeeBreakdown.map(row => (
                  <div key={row.month} className={cn("grid grid-cols-1 gap-3 rounded-xl border p-3 sm:grid-cols-[minmax(100px,1fr)_repeat(3,minmax(90px,1fr))_auto] sm:items-center", row.balance > 0 ? "border-rose-100 bg-rose-50/40" : "border-emerald-100 bg-emerald-50/30")}>
                    <div className="font-bold text-slate-900">
                      {row.month}
                      {row.beforeAdmission && <Badge variant="outline" className="ml-2 text-[9px] text-slate-500">Before admission</Badge>}
                    </div>
                    <div><p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Fee Due</p><p className="font-mono font-semibold text-slate-900">₹{currencyFormatter.format(row.due)}</p></div>
                    <div><p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Paid</p><button type="button" className="font-mono font-bold text-emerald-700 underline decoration-dotted underline-offset-4 hover:text-emerald-900 disabled:cursor-default disabled:no-underline" onClick={() => setShowReceiptHistory(true)} title="Open payment history" disabled={row.paid <= 0}>₹{currencyFormatter.format(row.paid)}</button></div>
                    <div><p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Balance</p><p className={cn("font-mono font-black", row.balance > 0 ? "text-rose-700" : "text-emerald-700")}>₹{currencyFormatter.format(row.balance)}</p></div>
                    <div className="sm:text-right"><Badge variant="outline" className={row.balance <= 0 ? "border-emerald-200 bg-emerald-50 text-emerald-700" : row.paid > 0 ? "border-amber-200 bg-amber-50 text-amber-700" : "border-rose-200 bg-rose-50 text-rose-700"}>{row.balance <= 0 ? "Paid" : row.paid > 0 ? "Partial" : "Unpaid"}</Badge></div>
                  </div>
                ))}
              </div>
            ) : <p className="p-5 text-sm text-slate-500">No fee structure is assigned to this student. Assign a fee structure to calculate monthly dues.</p>}
          </CardContent>
        </Card>
      )}


      {/* Camera Capture Modal */}
      {showCamera && (
        <div className="fixed inset-0 bg-black/80 z-[100] flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="bg-white p-6 rounded-3xl space-y-4 w-full max-w-lg shadow-2xl border border-slate-200 text-slate-900">
            <div className="flex justify-between items-center">
              <h3 className="text-lg font-black text-slate-900">Audit Lens Capture</h3>
              <Button variant="ghost" size="icon" onClick={stopCamera} className="rounded-full">
                <X className="h-5 w-5" />
              </Button>
            </div>
            <video ref={videoRef} className="w-full aspect-video rounded-2xl bg-black" autoPlay muted playsInline />
            <div className="flex gap-3 pt-2">
              <Button className="flex-1 h-11 rounded-xl font-bold bg-slate-900 text-white" onClick={handleCapture}>
                Capture Snap
              </Button>
              <Button className="flex-1 h-11 rounded-xl font-bold" variant="outline" onClick={stopCamera}>
                Cancel
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Print Receipt Dialog */}
      <PrintReceiptDialog
        open={!!printReceipt}
        onOpenChange={(open) => !open && setPrintReceipt(null)}
        receipt={printReceipt}
        student={currentStudent}
        studentClass={studentClass || null}
      />
    </div>
  );
}
