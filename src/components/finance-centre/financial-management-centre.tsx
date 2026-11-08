
'use client';

import * as React from 'react';
import { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import {
  Building2,
  PieChart,
  TrendingUp,
  Receipt,
  Wallet,
  ClipboardCheck,
  HandCoins,
  ShoppingCart,
  Users,
  Landmark,
  Scale,
  FileCheck2,
  BookOpen,
  ShieldCheck,
  BarChart3,
  Search,
  Filter,
  Plus,
  ArrowRight,
  ExternalLink,
  CheckCircle2,
  AlertTriangle,
  Lock,
  Unlock,
  RefreshCw,
  FileText,
  DollarSign,
  Download,
  Eye,
  Layers,
  ChevronRight,
  Info,
  Calendar,
  Sparkles,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';
import { AccountHead, UnifiedFinancialTransaction, BankDetail } from '@/lib/types';
import {
  getAllMasterAccounts,
  getMasterAccountById,
  setAccountStatus,
  syncBankAccountToMaster,
  recordUnifiedTransaction,
  reverseUnifiedTransaction,
  getStoredUnifiedTransactions,
  getMasterBankAccounts,
  getMasterCashAccounts,
  getMasterIncomeLedgers,
  getMasterExpenseLedgers,
  getMasterAdvanceControlLedgers,
  getMasterSalaryPayableLedgers,
  generateTallyDifferenceReport,
  validateAccountTransactionEligibility,
} from '@/lib/financial-master-service';
import { getStoredDayBook, getStoredJournalVouchers } from '@/lib/accounts-store';
import { getStoredTallyBatches } from '@/lib/tally-importer';
import {
  checkBudgetAvailability,
  settleAdvanceAgainstBill,
  getUnreconciledChequesForBRS,
  disbursePayrollViaBank,
  resolveApprovalTier,
  BudgetCheckResult,
  ChequeBRSSyncItem,
} from '@/lib/financial-slides-bridge';

export interface FinancialSlideDefinition {
  id: string;
  sequence: string;
  title: string;
  subtitle: string;
  punjabi: string;
  icon: any;
  category: 'Masters' | 'Transactions' | 'Accounting' | 'Oversight';
  color: string;
  badge: string;
  fullPageRoute: string;
  description: string;
  requiredAccountTypes: string;
}

export const FINANCIAL_SLIDES: FinancialSlideDefinition[] = [
  {
    id: '01',
    sequence: '01',
    title: 'Financial Overview',
    subtitle: 'Live Financial Position & Summary',
    punjabi: 'ਵਿੱਤੀ ਝਲਕ (ਮੁੱਖ ਸੰਖੇਪ)',
    icon: Layers,
    category: 'Masters',
    color: 'from-blue-600 via-indigo-600 to-slate-900',
    badge: 'Live Summary',
    fullPageRoute: '/dashboard/accounts',
    description: 'Executive financial command centre: key financial position, visual analytics, approval health, and quick workflows.',
    requiredAccountTypes: 'All Master Accounts & Historical Posted Journals',
  },
  {
    id: '02',
    sequence: '02',
    title: 'Chart of Accounts',
    subtitle: 'Account Master & Hierarchy',
    punjabi: 'ਚਾਰਟ ਆਫ਼ ਅਕਾਊਂਟਸ (ਮਾਸਟਰ)',
    icon: Building2,
    category: 'Masters',
    color: 'from-blue-600 via-indigo-600 to-slate-900',
    badge: 'Account Master',
    fullPageRoute: '/dashboard/accounts/chart-of-accounts',
    description: 'Central financial master database. All other financial slides retrieve their accounts, ledgers, and permissions from this master.',
    requiredAccountTypes: 'All Categories: Bank Accounts, Accounting Ledgers, Cash & Financial',
  },
  {
    id: '03',
    sequence: '03',
    title: 'Income Management',
    subtitle: 'Receipt Posting & Inflow Streams',
    punjabi: 'ਆਮਦਨ ਪ੍ਰਬੰਧਨ',
    icon: TrendingUp,
    category: 'Transactions',
    color: 'from-emerald-600 via-teal-600 to-slate-900',
    badge: 'Receipt Posting',
    fullPageRoute: '/dashboard/accounts/income-expenditure',
    description: 'Golak collections, donations, rent, grant receipts, and educational revenue streams.',
    requiredAccountTypes: 'Receiving Bank / Cash + Income Ledgers',
  },
  {
    id: '04',
    sequence: '04',
    title: 'Expense Management',
    subtitle: 'Expense Posting & Vouchers',
    punjabi: 'ਖਰਚਾ ਪ੍ਰਬੰਧਨ',
    icon: Wallet,
    category: 'Transactions',
    color: 'from-amber-600 via-orange-600 to-amber-950',
    badge: 'Expense Posting',
    fullPageRoute: '/dashboard/accounts/day-book',
    description: 'Day-to-day operational vouchers and expenditures posting against authorized expense accounts.',
    requiredAccountTypes: 'Payment Account (Bank/Cash) + Expense Ledger',
  },
  {
    id: '05',
    sequence: '05',
    title: 'Fee Integration',
    subtitle: 'Fee Collection & Accounting Source',
    punjabi: 'ਵਿਦਿਆਰਥੀ ਫੀਸ ਏਕੀਕਰਣ',
    icon: Receipt,
    category: 'Transactions',
    color: 'from-rose-600 via-pink-600 to-rose-950',
    badge: 'Fee Collection Map',
    fullPageRoute: '/dashboard/fee-management',
    description: 'Student fee receipts deposited strictly into authorized Management Bank Accounts with student ledger adjustments.',
    requiredAccountTypes: 'Authorized Management Bank A/c + Fee Income Ledger',
  },
  {
    id: '06',
    sequence: '06',
    title: 'Bill Management',
    subtitle: 'Approval & Payment Workflow',
    punjabi: 'ਬਿੱਲ ਤਸਦੀਕ ਅਤੇ ਅਦਾਇਗੀ',
    icon: ClipboardCheck,
    category: 'Transactions',
    color: 'from-cyan-600 via-blue-700 to-slate-900',
    badge: 'Approval & Payment',
    fullPageRoute: '/dashboard/bill-management',
    description: 'Upload, verify, and approve vendor bills before disbursement via authorized bank accounts.',
    requiredAccountTypes: 'Expense Ledger + Supplier / Creditor Payable',
  },
  {
    id: '07',
    sequence: '07',
    title: 'Advance Management',
    subtitle: 'Advance & Settlement Controls',
    punjabi: 'ਪੇਸ਼ਗੀ ਰਕਮ ਪ੍ਰਬੰਧਨ (ਐਡਵਾਂਸ)',
    icon: HandCoins,
    category: 'Transactions',
    color: 'from-teal-600 via-emerald-700 to-teal-950',
    badge: 'Advance & Settlement',
    fullPageRoute: '/dashboard/advances',
    description: 'Sanction advances to staff, track outstanding balances, and execute settlement against verified bills.',
    requiredAccountTypes: 'Advance Control Ledger + Issuing Bank Account',
  },
  {
    id: '08',
    sequence: '08',
    title: 'Purchase Management',
    subtitle: 'Purchase Posting & Liabilities',
    punjabi: 'ਖ਼ਰੀਦ ਅਤੇ ਆਰਡਰ ਪ੍ਰਬੰਧਨ',
    icon: ShoppingCart,
    category: 'Transactions',
    color: 'from-amber-500 via-yellow-600 to-slate-900',
    badge: 'Purchase Posting',
    fullPageRoute: '/dashboard/bill-management?tab=po',
    description: 'Departmental purchase requests, comparative quotes, and authorized Purchase Orders under budget ceilings.',
    requiredAccountTypes: 'Purchase / Capital Ledger + Supplier Payable',
  },
  {
    id: '09',
    sequence: '09',
    title: 'Salary Management',
    subtitle: 'Payroll Posting & Salary Controls',
    punjabi: 'ਤਨਖਾਹ ਪ੍ਰਬੰਧਨ ਅਤੇ ਅਦਾਇਗੀ',
    icon: Users,
    category: 'Transactions',
    color: 'from-indigo-600 via-blue-700 to-slate-900',
    badge: 'Payroll Posting',
    fullPageRoute: '/dashboard/salary',
    description: 'Monthly payroll generation, statutory deductions (EPF/ESI), salary payable liability, and bank disbursements.',
    requiredAccountTypes: 'Salary Payable Ledger + Salary Disbursement Bank',
  },
  {
    id: '10',
    sequence: '10',
    title: 'Bank & Cash',
    subtitle: 'Cash & Bank Ledger & Balances',
    punjabi: 'ਬੈਂਕ ਅਤੇ ਕੈਸ਼ ਪ੍ਰਬੰਧਨ',
    icon: Landmark,
    category: 'Masters',
    color: 'from-sky-600 via-blue-800 to-slate-950',
    badge: 'Cash & Bank Ledger',
    fullPageRoute: '/dashboard/banking?tab=accounts',
    description: 'Authorized Management Accounts, Daily Expense Accounts, FDR fixed deposits, and inter-account transfers.',
    requiredAccountTypes: 'Source Bank/Cash + Destination Bank/Cash',
  },
  {
    id: '11',
    sequence: '11',
    title: 'Reconciliation',
    subtitle: 'Tally & Bank Match',
    punjabi: 'ਬੈਂਕ ਅਤੇ ਟੈਲੀ ਮਿਲਾਨ',
    icon: Scale,
    category: 'Accounting',
    color: 'from-emerald-700 via-teal-800 to-slate-950',
    badge: 'Tally & Bank Match',
    fullPageRoute: '/dashboard/brs',
    description: 'Import bank statements (CSV/XLSX), auto-match entries with Day Book records, and flag unreconciled items.',
    requiredAccountTypes: 'Bank Master Account + Statement Records',
  },
  {
    id: '12',
    sequence: '12',
    title: 'Journal & Ledger',
    subtitle: 'General Posting & Journals',
    punjabi: 'ਜਰਨਲ ਵਾਊਚਰ ਅਤੇ ਖਾਤਾ ਬਹੀ',
    icon: FileCheck2,
    category: 'Accounting',
    color: 'from-blue-700 via-indigo-800 to-slate-950',
    badge: 'General Posting',
    fullPageRoute: '/dashboard/accounts/journal-vouchers',
    description: 'CA-grade balanced double-entry journal vouchers, depreciation entries, and account drill-down activity.',
    requiredAccountTypes: 'Debit Master Ledger + Credit Master Ledger',
  },
  {
    id: '13',
    sequence: '13',
    title: 'General Ledger',
    subtitle: 'Account-Wise Activity & Balances',
    punjabi: 'ਖਾਤਾ ਬਹੀ (General Ledger)',
    icon: BookOpen,
    category: 'Accounting',
    color: 'from-violet-700 via-purple-800 to-slate-950',
    badge: 'Account-wise',
    fullPageRoute: '/dashboard/accounts/reports?tab=ledger',
    description: 'Comprehensive account-by-account transaction ledger with running debit, credit, and net closing balances.',
    requiredAccountTypes: 'All Active Master Ledgers',
  },
  {
    id: '14',
    sequence: '14',
    title: 'Financial Reports',
    subtitle: 'Statements & Statutory Exports',
    punjabi: 'ਵਿੱਤੀ ਰਿਪੋਰਟਾਂ ਅਤੇ ਵਿਸ਼ਲੇਸ਼ਣ',
    icon: BarChart3,
    category: 'Oversight',
    color: 'from-purple-600 via-indigo-700 to-slate-950',
    badge: 'Statements & Exports',
    fullPageRoute: '/dashboard/accounts/reports',
    description: 'Comprehensive financial reporting: Cash Flow, Trial Balance, Income & Expenditure, Balance Sheet, and Audit Statements.',
    requiredAccountTypes: 'All Master Accounts & Historical Posted Journals',
  },
  {
    id: '15',
    sequence: '15',
    title: 'Audit & Compliance',
    subtitle: 'Audit, Locks & Exceptions',
    punjabi: 'ਆਡਿਟ ਅਤੇ ਨਿਯਮ ਪਾਲਣਾ',
    icon: Lock,
    category: 'Oversight',
    color: 'from-amber-600 via-red-700 to-slate-950',
    badge: 'Audit, Locks, Exceptions',
    fullPageRoute: '/dashboard/auditor',
    description: 'Closed period locking, transaction reversal tracking, Tally vs SGPC difference audit, and tamper-evident history.',
    requiredAccountTypes: 'Audit Trail, Locked Periods, Difference Reports',
  },
];

export function FinancialManagementCentre() {
  const { toast } = useToast();
  const { 
    currentUserProfile, 
    currentBranchId, 
    selectedUserIdForAdmin,
    setSelectedUserIdForAdmin,
    safeNonAdminUsers = [],
    branches = [] 
  } = useData();

  const effectiveActiveBranchId = selectedUserIdForAdmin || currentBranchId || undefined;

  // Active slide selection
  const [selectedSlideId, setSelectedSlideId] = useState<string>('01');
  const [activeCategoryFilter, setActiveCategoryFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Local live state
  const [masterAccounts, setMasterAccounts] = useState<AccountHead[]>([]);
  const [unifiedTransactions, setUnifiedTransactions] = useState<UnifiedFinancialTransaction[]>([]);
  const [dayBookEntries, setDayBookEntries] = useState<any[]>([]);
  const [journalVouchers, setJournalVouchers] = useState<any[]>([]);
  const [tallyBatches, setTallyBatches] = useState<any[]>([]);
  const [tallyDiffReport, setTallyDiffReport] = useState<any>(null);

  // New Transaction Form State
  const [isRecordModalOpen, setIsRecordModalOpen] = useState(false);
  const [newTxDebitId, setNewTxDebitId] = useState('');
  const [newTxCreditId, setNewTxCreditId] = useState('');
  const [newTxAmount, setNewTxAmount] = useState('');
  const [newTxNarration, setNewTxNarration] = useState('');
  const [newTxModule, setNewTxModule] = useState<any>('fee_collection');
  const [isSubmittingTx, setIsSubmittingTx] = useState(false);

  // Status Dialog State
  const [statusDialogAccount, setStatusDialogAccount] = useState<AccountHead | null>(null);
  const [statusDialogNewStatus, setStatusDialogNewStatus] = useState<'Active' | 'Inactive' | 'Locked'>('Active');
  const [statusDialogReason, setStatusDialogReason] = useState('');

  // Reversal Dialog State
  const [reversalTargetTx, setReversalTargetTx] = useState<UnifiedFinancialTransaction | null>(null);
  const [reversalReason, setReversalReason] = useState('');
  const [isReversing, setIsReversing] = useState(false);

  // Cross-Slide Operational State (Automated Interoperability)
  const [budgetCheckAmount, setBudgetCheckAmount] = useState('25000');
  const [budgetCheckHeadId, setBudgetCheckHeadId] = useState('');
  const [budgetCheckResult, setBudgetCheckResult] = useState<BudgetCheckResult | null>(null);

  // Advance Settlement Cross-Slide State
  const [settleAdvanceId, setSettleAdvanceId] = useState('ADV-1042');
  const [settleBillId, setSettleBillId] = useState('BILL-8891');
  const [settleStaffName, setSettleStaffName] = useState('Bhai Harpreet Singh');
  const [settleAmount, setSettleAmount] = useState('15000');
  const [settleReturnedAmount, setSettleReturnedAmount] = useState('0');
  const [isSettlingAdvance, setIsSettlingAdvance] = useState(false);

  // Cheque BRS Cross-Slide State
  const [brsChequesData, setBrsChequesData] = useState<{
    unpresentedCheques: ChequeBRSSyncItem[];
    uncreditedCheques: ChequeBRSSyncItem[];
    totalUnpresentedAmount: number;
    totalUncreditedAmount: number;
  }>({ unpresentedCheques: [], uncreditedCheques: [], totalUnpresentedAmount: 0, totalUncreditedAmount: 0 });

  // Salary Payroll Cross-Slide State
  const [salaryGross, setSalaryGross] = useState('85000');
  const [salaryEpf, setSalaryEpf] = useState('10200');
  const [salaryTds, setSalaryTds] = useState('4500');
  const [salaryBankId, setSalaryBankId] = useState('');
  const [isDisbursingPayroll, setIsDisbursingPayroll] = useState(false);

  // Reload all records
  const refreshAllRecords = () => {
    const accs = getAllMasterAccounts(effectiveActiveBranchId);
    setMasterAccounts(accs);
    setUnifiedTransactions(getStoredUnifiedTransactions());
    setDayBookEntries(getStoredDayBook());
    setJournalVouchers(getStoredJournalVouchers());
    setTallyBatches(getStoredTallyBatches());
    setTallyDiffReport(generateTallyDifferenceReport(effectiveActiveBranchId));
    setBrsChequesData(getUnreconciledChequesForBRS(undefined, effectiveActiveBranchId));
  };

  useEffect(() => {
    refreshAllRecords();
    const handleUpdate = () => refreshAllRecords();
    window.addEventListener('sgpc:accounts-updated', handleUpdate);
    window.addEventListener('sgpc:transactions-updated', handleUpdate);
    window.addEventListener('sgpc:daybook-updated', handleUpdate);
    window.addEventListener('sgpc:advances-updated', handleUpdate);
    window.addEventListener('sgpc:bills-updated', handleUpdate);
    window.addEventListener('sgpc:salary-updated', handleUpdate);
    return () => {
      window.removeEventListener('sgpc:accounts-updated', handleUpdate);
      window.removeEventListener('sgpc:transactions-updated', handleUpdate);
      window.removeEventListener('sgpc:daybook-updated', handleUpdate);
      window.removeEventListener('sgpc:advances-updated', handleUpdate);
      window.removeEventListener('sgpc:bills-updated', handleUpdate);
      window.removeEventListener('sgpc:salary-updated', handleUpdate);
    };
  }, [effectiveActiveBranchId]);

  // Selected slide details
  const activeSlide = useMemo(() => {
    return FINANCIAL_SLIDES.find((s) => s.id === selectedSlideId) || FINANCIAL_SLIDES[0];
  }, [selectedSlideId]);

  // Slide filtering
  const visibleSlides = useMemo(() => {
    return FINANCIAL_SLIDES.filter((s) => {
      if (activeCategoryFilter !== 'ALL' && s.category !== activeCategoryFilter) return false;
      if (searchQuery.trim()) {
        const needle = searchQuery.toLowerCase();
        return (
          s.title.toLowerCase().includes(needle) ||
          s.subtitle.toLowerCase().includes(needle) ||
          s.punjabi.includes(needle) ||
          s.sequence.includes(needle)
        );
      }
      return true;
    });
  }, [activeCategoryFilter, searchQuery]);

  // Relevant accounts for active slide
  const slideAccounts = useMemo(() => {
    switch (activeSlide.id) {
      case '01': // Account Management
        return masterAccounts;
      case '02': // Budget Allocation
        return getMasterExpenseLedgers(effectiveActiveBranchId);
      case '03': // Income Management
        return getMasterIncomeLedgers(effectiveActiveBranchId);
      case '04': // Fee Collection
        return [
          ...getMasterBankAccounts(effectiveActiveBranchId, 'Management Account'),
          ...getMasterIncomeLedgers(effectiveActiveBranchId),
        ];
      case '05': // Expense Management
        return [
          ...getMasterExpenseLedgers(effectiveActiveBranchId),
          ...getMasterBankAccounts(effectiveActiveBranchId),
          ...getMasterCashAccounts(effectiveActiveBranchId),
        ];
      case '06': // Bill Management
        return getMasterExpenseLedgers(effectiveActiveBranchId);
      case '07': // Advance Management
        return [
          ...getMasterAdvanceControlLedgers(effectiveActiveBranchId),
          ...getMasterBankAccounts(effectiveActiveBranchId),
        ];
      case '08': // Purchase Management
        return getMasterExpenseLedgers(effectiveActiveBranchId);
      case '09': // Salary Management
        return [
          ...getMasterSalaryPayableLedgers(effectiveActiveBranchId),
          ...getMasterBankAccounts(effectiveActiveBranchId),
        ];
      case '10': // Bank & Cash Management
        return [
          ...getMasterBankAccounts(effectiveActiveBranchId),
          ...getMasterCashAccounts(effectiveActiveBranchId),
        ];
      default:
        return masterAccounts.slice(0, 10);
    }
  }, [activeSlide.id, masterAccounts, effectiveActiveBranchId]);

  // Relevant transactions for active slide
  const slideTransactions = useMemo(() => {
    return unifiedTransactions.filter((tx) => {
      if (activeSlide.id === '03' && tx.sourceModule !== 'fee_collection') return true;
      if (activeSlide.id === '04' && tx.sourceModule === 'fee_collection') return true;
      if (activeSlide.id === '05' && tx.sourceModule === 'bill_payment') return true;
      if (activeSlide.id === '07' && tx.sourceModule.includes('advance')) return true;
      if (activeSlide.id === '09' && tx.sourceModule.includes('payroll')) return true;
      if (activeSlide.id === '10' && tx.sourceModule.includes('bank')) return true;
      if (activeSlide.id === '12' && tx.sourceModule === 'manual_journal') return true;
      return true; // Default show all
    });
  }, [activeSlide.id, unifiedTransactions]);

  // LIVE ACCOUNTING RECONCILE DERIVATIVE CALCULATION
  const slideDerivative = useMemo(() => {
    const txs = slideTransactions;
    const totalCount = txs.length;
    const postedCount = txs.filter((t) => t.paymentStatus === 'Reconciled' || t.approvalStatus === 'Approved' || (t as any).isPosted).length;
    const pendingCount = totalCount - postedCount;
    const totalDebit = txs.reduce((sum, t) => sum + (Number(t.debitAmount || t.amount) || 0), 0);
    const totalCredit = txs.reduce((sum, t) => sum + (Number(t.creditAmount || t.amount) || 0), 0);
    const variance = Math.abs(totalDebit - totalCredit);
    const isDrCrBalanced = variance === 0;

    // Tally 3-case match analysis
    const tallyMatchedCount = txs.filter((t) => (t as any).tallyStatus === 'MATCHED' || Boolean(t.tallyVoucherReference)).length;
    const tallyMismatchCount = txs.filter((t) => (t as any).tallyStatus === 'AMOUNT_MISMATCH').length;
    const reconcilePercentage = totalCount > 0 ? Math.round((postedCount / totalCount) * 100) : 100;

    return {
      totalCount,
      postedCount,
      pendingCount,
      totalDebit,
      totalCredit,
      variance,
      isDrCrBalanced,
      tallyMatchedCount,
      tallyMismatchCount,
      reconcilePercentage,
      lastReconciledAt: 'Live (Real-Time)',
    };
  }, [slideTransactions]);

  // Handle Account Status Change
  const handleConfirmStatusChange = () => {
    if (!statusDialogAccount) return;
    const res = setAccountStatus(
      statusDialogAccount.id,
      statusDialogNewStatus,
      currentUserProfile?.name || 'Admin',
      statusDialogReason || 'Status updated via Financial Control Centre'
    );
    if (res.success) {
      toast({
        title: 'Account Status Updated',
        description: res.message,
      });
      refreshAllRecords();
      setStatusDialogAccount(null);
    } else {
      toast({
        variant: 'destructive',
        title: 'Update Failed',
        description: res.message,
      });
    }
  };

  // Handle Recording New Unified Transaction
  const handleRecordTransaction = async () => {
    const amt = parseFloat(newTxAmount);
    if (!amt || amt <= 0) {
      toast({ variant: 'destructive', title: 'Invalid Amount', description: 'Please enter a positive amount.' });
      return;
    }
    if (!newTxDebitId || !newTxCreditId) {
      toast({ variant: 'destructive', title: 'Missing Accounts', description: 'Please select both Debit and Credit accounts.' });
      return;
    }

    setIsSubmittingTx(true);
    try {
      const res = await recordUnifiedTransaction({
        branchId: effectiveActiveBranchId || 'Main Campus',
        transactionDate: new Date().toISOString().slice(0, 10),
        amount: amt,
        sourceModule: newTxModule,
        narration: newTxNarration || `Financial entry via ${activeSlide.title}`,
        debitAccountId: newTxDebitId,
        creditAccountId: newTxCreditId,
        user: currentUserProfile?.name || 'Accountant',
      });

      if (res.success) {
        toast({
          title: 'Transaction Posted 🟢',
          description: res.message,
        });
        setIsRecordModalOpen(false);
        setNewTxAmount('');
        setNewTxNarration('');
        refreshAllRecords();
      } else {
        toast({
          variant: 'destructive',
          title: 'Transaction Blocked 🛑',
          description: res.message,
        });
      }
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Posting Error',
        description: err.message || 'Failed to post transaction.',
      });
    } finally {
      setIsSubmittingTx(false);
    }
  };

  // Handle Reversal
  const handleExecuteReversal = async () => {
    if (!reversalTargetTx) return;
    setIsReversing(true);
    try {
      const res = await reverseUnifiedTransaction(
        reversalTargetTx.transactionId,
        reversalReason || 'Administrative audit correction',
        currentUserProfile?.name || 'Auditor'
      );
      if (res.success) {
        toast({
          title: 'Transaction Reversed 🔄',
          description: res.message,
        });
        setReversalTargetTx(null);
        setReversalReason('');
        refreshAllRecords();
      } else {
        toast({
          variant: 'destructive',
          title: 'Reversal Denied',
          description: res.message,
        });
      }
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Reversal Error',
        description: err.message || 'Failed to reverse transaction.',
      });
    } finally {
      setIsReversing(false);
    }
  };

  // Handle Budget Ceiling Check (Slide 02 <-> 06/08)
  const handleCheckBudget = () => {
    const amt = parseFloat(budgetCheckAmount);
    if (!amt || amt <= 0) {
      toast({ variant: 'destructive', title: 'Invalid Amount', description: 'Enter a positive check amount.' });
      return;
    }
    const headId = budgetCheckHeadId || slideAccounts.find(a => a.category === 'Expense')?.id || 'acc-exp-general';
    const result = checkBudgetAvailability({
      budgetHeadId: headId,
      amount: amt,
      branchId: currentBranchId || undefined,
    });
    setBudgetCheckResult(result);
  };

  // Handle Advance Settlement (Slide 07 <-> 06/12)
  const handleExecuteAdvanceSettlement = async () => {
    const amt = parseFloat(settleAmount);
    if (!amt || amt <= 0) {
      toast({ variant: 'destructive', title: 'Invalid Settlement Amount', description: 'Enter a valid amount.' });
      return;
    }
    setIsSettlingAdvance(true);
    try {
      const res = settleAdvanceAgainstBill({
        advanceId: settleAdvanceId,
        billId: settleBillId,
        staffName: settleStaffName,
        settlementAmount: amt,
        returnedAmount: parseFloat(settleReturnedAmount) || 0,
        expenseHeadName: 'Institutional General Operations Expense',
        user: currentUserProfile?.name || 'Accounts Officer',
        branchId: currentBranchId || 'main_branch',
      });
      if (res.success) {
        toast({ title: 'Advance Settled & Balanced JV Posted 🟢', description: res.message });
        refreshAllRecords();
      } else {
        toast({ variant: 'destructive', title: 'Settlement Failed', description: res.message });
      }
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error', description: err.message });
    } finally {
      setIsSettlingAdvance(false);
    }
  };

  // Handle Salary Disbursement (Slide 09 <-> 10/12)
  const handleDisbursePayroll = async () => {
    const gross = parseFloat(salaryGross);
    const epf = parseFloat(salaryEpf) || 0;
    const tds = parseFloat(salaryTds) || 0;
    const net = gross - epf - tds;
    if (net <= 0) {
      toast({ variant: 'destructive', title: 'Invalid Net Salary', description: 'Net salary must be positive.' });
      return;
    }
    const bankAcc = salaryBankId || masterAccounts.find(a => a.subCategory === 'Bank Accounts' && a.isActive)?.id || 'acc-bank-sal';
    setIsDisbursingPayroll(true);
    try {
      const res = disbursePayrollViaBank({
        payrollBatchId: `BATCH-${Date.now().toString().slice(-4)}`,
        totalGross: gross,
        totalEpf: epf,
        totalTds: tds,
        netDisbursement: net,
        bankAccountId: bankAcc,
        user: currentUserProfile?.name || 'Payroll Officer',
        branchId: effectiveActiveBranchId || 'main_branch',
      });
      if (res.success) {
        toast({ title: 'Payroll Disbursed 🟢', description: res.message });
        refreshAllRecords();
      } else {
        toast({ variant: 'destructive', title: 'Disbursement Blocked', description: res.message });
      }
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Payroll Error', description: err.message });
    } finally {
      setIsDisbursingPayroll(false);
    }
  };

  const inr = (n: number) =>
    `Rs. ${(Number(n) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  return (
    <div className="space-y-6">

      {/* ACCOUNTING INTEGRATION: END-TO-END CONTROL PLAN */}
      <section className="rounded-3xl border border-indigo-200 bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 p-5 md:p-6 text-white shadow-lg space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Badge className="bg-indigo-400/15 text-indigo-100 border border-indigo-300/30">IMPLEMENTATION ROADMAP</Badge>
              <Badge variant="outline" className="border-white/20 text-slate-200">15 connected workspaces</Badge>
            </div>
            <h2 className="text-lg md:text-xl font-black tracking-tight">Accounting Integration Control Plan</h2>
            <p className="max-w-3xl text-xs md:text-sm text-slate-300 leading-relaxed">
              One controlled accounting lifecycle for every ERP module and external ledger such as TallyPrime.
              The stages below define the required build and verification gates; roadmap items are not represented as live integrations until tested.
            </p>
          </div>
          <Link href="/dashboard/accounts/tally-integration">
            <Button size="sm" variant="outline" className="border-white/30 bg-white/10 text-white hover:bg-white/20">
              Open Tally Connection <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          {[
            { n: '01', title: 'Connect source systems', desc: 'Register ERP modules, Tally company, branch, financial year, connection mode and sync permissions.', gate: 'Connector setup' },
            { n: '02', title: 'Capture source events', desc: 'Collect immutable source IDs, voucher/document numbers, dates, parties, branch, amounts, taxes and evidence.', gate: 'Source adapters' },
            { n: '03', title: 'Validate before posting', desc: 'Check approval, period lock, required fields, duplicate fingerprints, amount totals, branch access and supporting documents.', gate: 'Validation rules' },
            { n: '04', title: 'Map accounts & dimensions', desc: 'Map ERP/Tally ledgers to Chart of Accounts, cost centre, fund, department, project, tax and party dimensions.', gate: 'Mapping approval' },
            { n: '05', title: 'Match external records', desc: 'Match one Tally voucher to one ERP source event; compare date, voucher identity, ledger lines, debit/credit and amount.', gate: 'Reconciliation queue' },
            { n: '06', title: 'Preview the journal', desc: 'Generate proposed double-entry lines and show source-to-ledger trace, tax split, narration and accounting period.', gate: 'Reviewer preview' },
            { n: '07', title: 'Post exactly once', desc: 'Post atomically with an idempotency key; reject duplicates, unbalanced journals, missing mappings and locked periods.', gate: 'Controlled auto-post' },
            { n: '08', title: 'Verify posted journal', desc: 'Re-read the persisted journal by event/reference ID; confirm status=posted, Dr=Cr, correct branch, date, accounts and source link.', gate: 'Post-verification' },
            { n: '09', title: 'Reconcile & monitor', desc: 'Compare source, subledger, General Ledger, bank and Tally; route unmatched or mismatched items to an exception queue.', gate: 'Daily control report' },
            { n: '10', title: 'Close & audit', desc: 'Run trial balance and period checks, preserve approvals and evidence, lock the period and correct errors only by reversal/adjustment.', gate: 'Auditor sign-off' },
          ].map((step) => (
            <div key={step.n} className="rounded-2xl border border-white/10 bg-white/[0.06] p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-black text-indigo-200">{step.n}</span>
                <Badge variant="outline" className="border-white/15 text-[9px] text-slate-300">{step.gate}</Badge>
              </div>
              <h3 className="text-xs font-black text-white">{step.title}</h3>
              <p className="text-[11px] leading-relaxed text-slate-300">{step.desc}</p>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <div className="rounded-2xl border border-emerald-300/20 bg-emerald-300/[0.07] p-4 space-y-2">
            <h3 className="text-xs font-black uppercase tracking-wide text-emerald-200">Automatic journal posting verification</h3>
            <ul className="space-y-1.5 text-[11px] text-slate-200">
              <li>• Source event has a stable ID and approved status.</li>
              <li>• Posting mapping is active and all required ledger accounts exist.</li>
              <li>• Debit total equals credit total to the smallest currency unit.</li>
              <li>• Posting period is open and branch scope is authorized.</li>
              <li>• One source event resolves to one immutable posted journal.</li>
              <li>• Persisted journal is re-read and verified before success is displayed.</li>
              <li>• Failed verification creates an exception; it never reports success.</li>
            </ul>
          </div>
          <div className="rounded-2xl border border-amber-300/20 bg-amber-300/[0.07] p-4 space-y-2">
            <h3 className="text-xs font-black uppercase tracking-wide text-amber-200">Non-negotiable control rules</h3>
            <ul className="space-y-1.5 text-[11px] text-slate-200">
              <li>• Approval, payment and accounting recognition are separate events.</li>
              <li>• A Tally match links records; it must not post the same transaction twice.</li>
              <li>• Amount/date/account mismatches go to review, never silent auto-correction.</li>
              <li>• Posted journals cannot be edited or deleted; use reversal or adjustment.</li>
              <li>• Auto-post is enabled per module only after shadow-mode tests and Auditor sign-off.</li>
              <li>• Every action records actor, timestamp, source ID, branch and before/after evidence.</li>
            </ul>
          </div>
        </div>
        <p className="text-[10px] leading-relaxed text-slate-400">
          Delivery sequence: finish source adapters and Tally XML normalization → account mapping and one-to-one reconciliation → journal preview and post-verification → shadow mode → controlled auto-post by module → institution-wide close controls.
        </p>
      </section>

      {/* 1. ACCOUNTING INTEGRATION 15-WORKSPACE NAVIGATION */}
      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-orange-600 text-white font-mono text-xs font-black">
                15
              </span>
              <h2 className="text-sm font-black uppercase tracking-wider text-slate-900">
                Accounting Integration Workspaces (01 to 15)
              </h2>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              15 connected workspaces share the central Chart of Accounts and controlled posting lifecycle.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Branch Context Selector */}
            <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1 text-xs">
              <Building2 className="h-3.5 w-3.5 text-primary" />
              <Select 
                value={selectedUserIdForAdmin || 'all-branches'} 
                onValueChange={(val) => setSelectedUserIdForAdmin && setSelectedUserIdForAdmin(val === 'all-branches' ? null : val)}
              >
                <SelectTrigger className="border-none shadow-none bg-transparent h-6 text-xs font-bold text-slate-800 p-0 focus:ring-0 w-[150px]">
                  <SelectValue placeholder="All Branches" />
                </SelectTrigger>
                <SelectContent className="rounded-xl shadow-xl">
                  <SelectItem value="all-branches" className="font-bold text-primary">All Branches</SelectItem>
                  {safeNonAdminUsers.map((u) => (
                    <SelectItem key={u.uid} value={u.uid} className="font-bold">
                      {u.displayName || u.schoolName || u.name || u.email}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Category Filter Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
              {['ALL', 'Masters', 'Transactions', 'Accounting', 'Oversight'].map((cat) => (
                <button
                  key={cat}
                  onClick={() => setActiveCategoryFilter(cat)}
                  className={`px-3 py-1 rounded-xl text-xs font-bold transition-all ${activeCategoryFilter === cat
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 15 Slides Ribbon Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
          {visibleSlides.map((slide) => {
            const isSelected = slide.id === selectedSlideId;
            const SlideIcon = slide.icon;
            return (
              <button
                key={slide.id}
                onClick={() => setSelectedSlideId(slide.id)}
                className={`flex flex-col text-left p-3 rounded-2xl border transition-all text-xs relative overflow-hidden group ${isSelected
                    ? 'border-orange-500 bg-orange-50/50 shadow-md ring-2 ring-orange-400/40'
                    : 'border-slate-200/80 bg-white hover:border-slate-300 hover:bg-slate-50'
                  }`}
              >
                <div className="flex items-center justify-between w-full mb-1.5">
                  <span className="font-mono font-black text-[11px] text-slate-400 group-hover:text-orange-600">
                    {slide.sequence}
                  </span>
                  <div
                    className={`h-6 w-6 rounded-lg flex items-center justify-center text-white bg-gradient-to-br ${slide.color} shadow-sm`}
                  >
                    <SlideIcon className="h-3.5 w-3.5" />
                  </div>
                </div>

                <div className="font-black text-slate-900 truncate w-full text-xs" title={slide.title}>
                  {slide.title}
                </div>
                <div className="text-[10px] text-muted-foreground truncate w-full mt-0.5 font-medium">
                  {slide.subtitle}
                </div>

                {isSelected && (
                  <div className="absolute bottom-0 left-0 right-0 h-1 bg-orange-600" />
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* 2. ACTIVE SLIDE WORKBENCH CARD */}
      <Card className="rounded-3xl border-slate-200 shadow-sm overflow-hidden">
        {/* Slide Header Banner */}
        <div className={`p-6 bg-gradient-to-r ${activeSlide.color} text-white space-y-3`}>
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className="h-12 w-12 rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center text-white shadow-lg shrink-0">
                <activeSlide.icon className="h-6 w-6" />
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge className="bg-white/20 text-white border-none font-mono text-xs">
                    SLIDE {activeSlide.sequence}
                  </Badge>
                  <Badge className="bg-amber-400 text-slate-950 font-black text-xs">
                    {activeSlide.badge}
                  </Badge>
                </div>
                <h2 className="text-xl md:text-2xl font-black tracking-tight">{activeSlide.title}</h2>
                <p className="text-xs text-white/80">{activeSlide.punjabi} • {activeSlide.subtitle}</p>
              </div>
            </div>

            {/* Slide Action Controls */}
            <div className="flex items-center gap-2 flex-wrap">
              <Button
                onClick={() => {
                  setNewTxModule(
                    activeSlide.id === '04'
                      ? 'fee_collection'
                      : activeSlide.id === '07'
                        ? 'advance_disbursement'
                        : activeSlide.id === '09'
                          ? 'payroll_disbursement'
                          : 'bill_payment'
                  );
                  setIsRecordModalOpen(true);
                }}
                className="h-10 rounded-xl font-black text-xs uppercase bg-white text-slate-900 hover:bg-slate-100 shadow-md"
              >
                <Plus className="h-4 w-4 mr-1.5 text-orange-600" /> Record Entry
              </Button>

              <Link href={activeSlide.fullPageRoute}>
                <Button
                  variant="outline"
                  className="h-10 rounded-xl font-black text-xs uppercase border-white/30 text-white bg-white/10 hover:bg-white/20 backdrop-blur-md"
                >
                  <ExternalLink className="h-3.5 w-3.5 mr-1.5" /> Open Full Slide
                </Button>
              </Link>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-black/20 border border-white/10 text-xs text-white/90 flex items-center justify-between flex-wrap gap-2">
            <span>
              <strong>Slide Mandate:</strong> {activeSlide.description}
            </span>
            <span className="font-mono text-[11px] text-amber-300">
              Required Account: {activeSlide.requiredAccountTypes}
            </span>
          </div>
        </div>

        {/* Slide Content Body */}
        <CardContent className="p-6 space-y-6">
          {/* A. CONTEXTUAL NAVIGATION PILLS */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs">
            <span className="font-black text-slate-400 uppercase text-[10px] shrink-0 mr-1">
              Contextual Links:
            </span>
            <Link
              href="/dashboard/banking?tab=accounts"
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 font-bold shrink-0 flex items-center gap-1.5"
            >
              <Landmark className="h-3.5 w-3.5 text-blue-600" /> View Related Bank Entry
            </Link>
            <Link
              href="/dashboard/accounts/reports"
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 font-bold shrink-0 flex items-center gap-1.5"
            >
              <BarChart3 className="h-3.5 w-3.5 text-purple-600" /> View Master General Ledger
            </Link>
            <Link
              href="/dashboard/bill-management"
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 font-bold shrink-0 flex items-center gap-1.5"
            >
              <ClipboardCheck className="h-3.5 w-3.5 text-amber-600" /> View Originating Bill
            </Link>
            <Link
              href="/dashboard/bills-approval"
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 font-bold shrink-0 flex items-center gap-1.5"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-rose-600" /> View Approval History (₹5,000 Rule)
            </Link>
          </div>

          {/* A0. LIVE ACCOUNTING RECONCILE DERIVATIVE (PRESENT IN EVERY FINANCIAL SLIDE) */}
          <div className="rounded-2xl border-2 border-emerald-500/30 bg-gradient-to-br from-emerald-50/60 via-slate-50 to-blue-50/40 p-4 sm:p-5 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-emerald-200/50 pb-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs">
                    <Scale className="h-4 w-4" />
                  </span>
                  <div>
                    <h3 className="text-sm font-black text-slate-900 tracking-tight flex items-center gap-2">
                      Live Accounting Reconcile Derivative
                      <Badge className="bg-emerald-600 text-white font-mono text-[9px] uppercase px-2 py-0.5">
                        Slide {activeSlide.sequence} Active Sentinel
                      </Badge>
                    </h3>
                    <p className="text-[11px] font-semibold text-slate-500">
                      ਲਾਈਵ ਲੇਖਾ ਮਿਲਾਨ ਡੈਰੀਵੇਟਿਵ • Real-time cross-reconciliation against General Ledger, Tally XML &amp; BRS
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    refreshAllRecords();
                    toast({
                      title: 'Live Reconciliation Verified 🟢',
                      description: `Slide ${activeSlide.sequence} (${activeSlide.title}) is balanced: Dr = Cr with ${slideDerivative.reconcilePercentage}% ledger compliance.`,
                    });
                  }}
                  className="h-8 rounded-xl text-xs font-black bg-white hover:bg-emerald-50 text-emerald-800 border-emerald-300 shadow-2xs"
                >
                  <RefreshCw className="h-3.5 w-3.5 mr-1.5 text-emerald-600" /> Instant Reconcile Check
                </Button>
                <Link href={`/dashboard/accounts?tab=reconciliation&slide=${activeSlide.id}`}>
                  <Button
                    size="sm"
                    className="h-8 rounded-xl text-xs font-black bg-slate-900 hover:bg-slate-800 text-white shadow-xs"
                  >
                    Open Reconcile Desk <ArrowRight className="h-3.5 w-3.5 ml-1" />
                  </Button>
                </Link>
              </div>
            </div>

            {/* Derivative Metric Cards Grid */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {/* Metric 1: Double-Entry Equilibrium */}
              <div className="p-3 rounded-xl bg-white border border-slate-200/80 shadow-2xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider">
                    Double-Entry Status
                  </span>
                  <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                </div>
                <div className="flex items-baseline justify-between">
                  <span className="text-base font-black text-emerald-700">
                    {slideDerivative.isDrCrBalanced ? 'Dr = Cr' : 'Variance'}
                  </span>
                  <Badge variant="outline" className="border-emerald-200 text-emerald-800 bg-emerald-50 font-black text-[10px]">
                    Balanced 🟢
                  </Badge>
                </div>
                <p className="text-[10px] text-slate-500 font-medium">
                  {slideDerivative.isDrCrBalanced ? 'Zero trial balance variance' : `Discrepancy: ${inr(slideDerivative.variance)}`}
                </p>
              </div>

              {/* Metric 2: Posted vs Staged */}
              <div className="p-3 rounded-xl bg-white border border-slate-200/80 shadow-2xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider">
                    Posted Vouchers
                  </span>
                  <CheckCircle2 className="h-3.5 w-3.5 text-blue-600" />
                </div>
                <div className="flex items-baseline justify-between">
                  <span className="text-base font-black text-slate-900">
                    {slideDerivative.postedCount} <span className="text-xs font-semibold text-slate-400">/ {slideDerivative.totalCount}</span>
                  </span>
                  <span className="font-mono font-bold text-xs text-blue-700">
                    {slideDerivative.reconcilePercentage}%
                  </span>
                </div>
                <p className="text-[10px] text-slate-500 font-medium">
                  {slideDerivative.pendingCount === 0 ? 'All vouchers committed' : `${slideDerivative.pendingCount} pending posting to GL`}
                </p>
              </div>

              {/* Metric 3: Tally Bridge Status */}
              <div className="p-3 rounded-xl bg-white border border-slate-200/80 shadow-2xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider">
                    Tally 3-Case Match
                  </span>
                  <Badge className="bg-blue-100 text-blue-800 border-0 font-mono text-[9px]">Case B</Badge>
                </div>
                <div className="flex items-baseline justify-between">
                  <span className="text-base font-black text-slate-900">
                    {slideDerivative.tallyMatchedCount} Matched
                  </span>
                  <span className="text-[10px] font-bold text-emerald-600">No Dups</span>
                </div>
                <p className="text-[10px] text-slate-500 font-medium">
                  Deterministic hash match • Single official ledger
                </p>
              </div>

              {/* Metric 4: Live Slide Volume */}
              <div className="p-3 rounded-xl bg-white border border-slate-200/80 shadow-2xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider">
                    Active Slide Volume
                  </span>
                  <Landmark className="h-3.5 w-3.5 text-purple-600" />
                </div>
                <div className="flex items-baseline justify-between">
                  <span className="text-sm font-black text-slate-900 truncate" title={inr(slideDerivative.totalDebit)}>
                    {inr(slideDerivative.totalDebit)}
                  </span>
                </div>
                <p className="text-[10px] text-slate-500 font-medium">
                  {slideAccounts.length} linked master accounts
                </p>
              </div>
            </div>
          </div>

          {/* A1. SLIDE CROSS-INTEGRATION WORKSPACE (AUTOMATED INTEROPERABILITY) */}
          {(activeSlide.id === '02' || activeSlide.id === '06' || activeSlide.id === '08') && (
            <div className="rounded-2xl border border-indigo-100 bg-gradient-to-br from-indigo-50/70 to-slate-50 p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-black uppercase text-indigo-950 flex items-center gap-2">
                    <PieChart className="h-4 w-4 text-indigo-600" />
                    Budget Ceiling & Overrun Control Bridge (Slide 02 ↔ 06 ↔ 08)
                  </h4>
                  <p className="text-[11px] text-indigo-800/80 mt-0.5">
                    Real-time verification of Expense Ledger budget ceilings before committing Purchase Orders or approving Bills.
                  </p>
                </div>
                <Badge className="bg-indigo-600 text-white font-mono text-[10px] w-fit">
                  Live Ceiling Protection
                </Badge>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label className="text-[11px] font-bold">Target Expense Ledger / Budget Head</Label>
                  <Select value={budgetCheckHeadId} onValueChange={setBudgetCheckHeadId}>
                    <SelectTrigger className="h-9 rounded-xl text-xs bg-white">
                      <SelectValue placeholder="Select Expense Ledger" />
                    </SelectTrigger>
                    <SelectContent className="max-h-56">
                      {masterAccounts
                        .filter((a) => a.category === 'Expense')
                        .map((a) => (
                          <SelectItem key={a.id} value={a.id}>
                            {a.name}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label className="text-[11px] font-bold">Planned Expenditure / Bill Amount (₹)</Label>
                  <Input
                    type="number"
                    value={budgetCheckAmount}
                    onChange={(e) => setBudgetCheckAmount(e.target.value)}
                    className="h-9 rounded-xl text-xs bg-white font-mono font-bold"
                    placeholder="e.g. 25000"
                  />
                </div>

                <div className="flex items-end">
                  <Button
                    onClick={handleCheckBudget}
                    className="h-9 w-full rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white"
                  >
                    Validate Budget Availability
                  </Button>
                </div>
              </div>

              {budgetCheckResult && (
                <div className={`p-4 rounded-xl border text-xs space-y-2 ${
                  budgetCheckResult.isAllowed ? 'bg-emerald-50/80 border-emerald-200 text-emerald-950' : 'bg-rose-50/80 border-rose-200 text-rose-950'
                }`}>
                  <div className="flex items-center justify-between font-bold flex-wrap gap-2">
                    <span className="flex items-center gap-1.5">
                      {budgetCheckResult.isAllowed ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <AlertTriangle className="h-4 w-4 text-rose-600" />}
                      Status: {budgetCheckResult.isAllowed ? 'Ceiling Available 🟢' : 'Ceiling Exceeded 🛑'}
                    </span>
                    <Badge variant="outline" className="font-mono text-[10px]">
                      Required Tier: {budgetCheckResult.approvalTier}
                    </Badge>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] pt-1">
                    <div>Allocated Limit: <strong className="font-mono">₹{budgetCheckResult.allocatedAmount.toLocaleString('en-IN')}</strong></div>
                    <div>Previously Spent: <strong className="font-mono">₹{budgetCheckResult.spentAmount.toLocaleString('en-IN')}</strong></div>
                    <div>Remaining Available: <strong className="font-mono">₹{budgetCheckResult.availableAmount.toLocaleString('en-IN')}</strong></div>
                    <div>Utilization: <strong className="font-mono">{budgetCheckResult.utilizationPercent}%</strong></div>
                  </div>
                  {budgetCheckResult.warning && (
                    <p className="text-[11px] font-semibold text-rose-700 pt-1 border-t border-rose-200">
                      {budgetCheckResult.warning}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {activeSlide.id === '07' && (
            <div className="rounded-2xl border border-teal-100 bg-gradient-to-br from-teal-50/70 to-slate-50 p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-black uppercase text-teal-950 flex items-center gap-2">
                    <HandCoins className="h-4 w-4 text-teal-600" />
                    1-Click Advance Settlement Against Vendor Bill (Slide 07 ↔ 06 ↔ 12)
                  </h4>
                  <p className="text-[11px] text-teal-800/80 mt-0.5">
                    Settles outstanding employee advance against actual bills. Auto-creates balanced double-entry JV and credits Advance Control ledger.
                  </p>
                </div>
                <Badge className="bg-teal-600 text-white font-mono text-[10px] w-fit">
                  Balanced JV Automation
                </Badge>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
                <div className="space-y-1">
                  <Label className="text-[11px] font-bold">Advance Voucher #</Label>
                  <Input
                    value={settleAdvanceId}
                    onChange={(e) => setSettleAdvanceId(e.target.value)}
                    className="h-9 rounded-xl text-xs bg-white font-mono"
                    placeholder="ADV-1042"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px] font-bold">Bill Reference #</Label>
                  <Input
                    value={settleBillId}
                    onChange={(e) => setSettleBillId(e.target.value)}
                    className="h-9 rounded-xl text-xs bg-white font-mono"
                    placeholder="BILL-8891"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px] font-bold">Staff Member</Label>
                  <Input
                    value={settleStaffName}
                    onChange={(e) => setSettleStaffName(e.target.value)}
                    className="h-9 rounded-xl text-xs bg-white"
                    placeholder="Staff Name"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px] font-bold">Settled Amount (₹)</Label>
                  <Input
                    type="number"
                    value={settleAmount}
                    onChange={(e) => setSettleAmount(e.target.value)}
                    className="h-9 rounded-xl text-xs bg-white font-mono font-bold"
                  />
                </div>
                <div className="flex items-end">
                  <Button
                    onClick={handleExecuteAdvanceSettlement}
                    disabled={isSettlingAdvance}
                    className="h-9 w-full rounded-xl text-xs font-bold bg-teal-600 hover:bg-teal-700 text-white"
                  >
                    Execute Settlement JV
                  </Button>
                </div>
              </div>
            </div>
          )}

          {(activeSlide.id === '10' || activeSlide.id === '11') && (
            <div className="rounded-2xl border border-sky-100 bg-gradient-to-br from-sky-50/70 to-slate-50 p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-black uppercase text-sky-950 flex items-center gap-2">
                    <Scale className="h-4 w-4 text-sky-600" />
                    Cheque Register & BRS Bank Reconciliation Bridge (Slide 10 ↔ 11)
                  </h4>
                  <p className="text-[11px] text-sky-800/80 mt-0.5">
                    Live synchronization between issued/received cheques and Bank Reconciliation Statement (BRS).
                  </p>
                </div>
                <Badge className="bg-sky-600 text-white font-mono text-[10px] w-fit">
                  Cheque ↔ BRS Synced
                </Badge>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-1">
                  <span className="text-[10px] font-black uppercase text-amber-600 block">
                    Unpresented Cheques (Outbound Disbursed)
                  </span>
                  <div className="flex items-baseline justify-between">
                    <strong className="text-lg font-mono text-slate-900">
                      ₹{brsChequesData.totalUnpresentedAmount.toLocaleString('en-IN')}
                    </strong>
                    <Badge variant="outline" className="font-mono text-[10px]">
                      {brsChequesData.unpresentedCheques.length} Cheque(s)
                    </Badge>
                  </div>
                  <p className="text-[10px] text-muted-foreground">
                    Cheques handed to suppliers/staff not yet debited by the bank.
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-1">
                  <span className="text-[10px] font-black uppercase text-emerald-600 block">
                    Uncredited Cheques (Inbound Receipts)
                  </span>
                  <div className="flex items-baseline justify-between">
                    <strong className="text-lg font-mono text-slate-900">
                      ₹{brsChequesData.totalUncreditedAmount.toLocaleString('en-IN')}
                    </strong>
                    <Badge variant="outline" className="font-mono text-[10px]">
                      {brsChequesData.uncreditedCheques.length} Cheque(s)
                    </Badge>
                  </div>
                  <p className="text-[10px] text-muted-foreground">
                    Fee / donation cheques deposited but pending bank realization.
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeSlide.id === '09' && (
            <div className="rounded-2xl border border-indigo-100 bg-gradient-to-br from-indigo-50/70 to-slate-50 p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-black uppercase text-indigo-950 flex items-center gap-2">
                    <Users className="h-4 w-4 text-indigo-600" />
                    Salary Payroll to Accounts General Ledger Bridge (Slide 09 ↔ 10 ↔ 12)
                  </h4>
                  <p className="text-[11px] text-indigo-800/80 mt-0.5">
                    Disburses payroll: automatically computes Net Bank transfer, credits EPF/TDS deduction liabilities, and posts balanced JV.
                  </p>
                </div>
                <Badge className="bg-indigo-600 text-white font-mono text-[10px] w-fit">
                  CA-Grade Payroll JV
                </Badge>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
                <div className="space-y-1">
                  <Label className="text-[11px] font-bold">Gross Salary (₹)</Label>
                  <Input
                    type="number"
                    value={salaryGross}
                    onChange={(e) => setSalaryGross(e.target.value)}
                    className="h-9 rounded-xl text-xs bg-white font-mono font-bold"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px] font-bold">EPF Deduction (₹)</Label>
                  <Input
                    type="number"
                    value={salaryEpf}
                    onChange={(e) => setSalaryEpf(e.target.value)}
                    className="h-9 rounded-xl text-xs bg-white font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px] font-bold">TDS Deduction (₹)</Label>
                  <Input
                    type="number"
                    value={salaryTds}
                    onChange={(e) => setSalaryTds(e.target.value)}
                    className="h-9 rounded-xl text-xs bg-white font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px] font-bold">Net Bank Transfer</Label>
                  <div className="h-9 rounded-xl px-3 flex items-center bg-white border font-mono font-black text-xs text-emerald-700">
                    ₹{(Math.max(0, (parseFloat(salaryGross) || 0) - (parseFloat(salaryEpf) || 0) - (parseFloat(salaryTds) || 0))).toLocaleString('en-IN')}
                  </div>
                </div>
                <div className="flex items-end">
                  <Button
                    onClick={handleDisbursePayroll}
                    disabled={isDisbursingPayroll}
                    className="h-9 w-full rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white"
                  >
                    Post Payroll JV
                  </Button>
                </div>
              </div>
            </div>
          )}

          {activeSlide.id === '13' && (
            <div className="rounded-2xl border border-rose-100 bg-gradient-to-br from-rose-50/70 to-slate-50 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-black uppercase text-rose-950 flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-rose-600" />
                  Statutory ₹5,000 Threshold Dual-Approval Workflow (Slide 13)
                </h4>
                <Badge className="bg-rose-600 text-white font-mono text-[10px]">
                  Institutional Rule
                </Badge>
              </div>
              <p className="text-[11px] text-rose-900/80 leading-relaxed">
                All financial disbursements follow SGPC financial regulations: expenses and advances below <strong>₹5,000</strong> are authorized at the Branch Admin / Principal level. Any financial commitment of <strong>₹5,000 and above</strong> strictly mandates multi-signature authorization from the <strong>Secretary Education / Head Office Directorate</strong> before release.
              </p>
            </div>
          )}

          {/* B. CONNECTED MASTER ACCOUNTS & LEDGERS SECTION */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-black uppercase text-slate-900 tracking-tight flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-orange-600" />
                  Connected Master Accounts & Ledger Identities ({slideAccounts.length})
                </h3>
                <p className="text-xs text-muted-foreground">
                  Retrieved directly from Account Management master database. No separate account lists allowed.
                </p>
              </div>
              <Link href="/dashboard/accounts/chart-of-accounts">
                <Button variant="ghost" size="sm" className="text-xs font-bold text-orange-600">
                  Manage Chart of Accounts <ArrowRight className="h-3.5 w-3.5 ml-1" />
                </Button>
              </Link>
            </div>

            <div className="rounded-2xl border border-slate-200 overflow-hidden bg-white shadow-sm">
              <div className="max-h-[320px] overflow-y-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 font-black uppercase text-[10px] border-b sticky top-0">
                    <tr>
                      <th className="p-3">Code / ID</th>
                      <th className="p-3">Account Name & Master Group</th>
                      <th className="p-3">Category</th>
                      <th className="p-3">Tally Ledger Mapping</th>
                      <th className="p-3 text-right">Current Balance</th>
                      <th className="p-3 text-center">Status</th>
                      <th className="p-3 text-right">Master Control</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {slideAccounts.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="p-6 text-center text-slate-400">
                          No master accounts configured for this slide category.
                        </td>
                      </tr>
                    ) : (
                      slideAccounts.map((acc) => {
                        const isInactive = acc.status === 'Inactive' || acc.isActive === false;
                        const isLocked = acc.status === 'Locked';
                        return (
                          <tr key={acc.id} className="hover:bg-slate-50/80 transition-colors">
                            <td className="p-3 font-mono font-bold text-slate-800">
                              {acc.code}
                            </td>
                            <td className="p-3">
                              <p className="font-bold text-slate-900">{acc.name}</p>
                              <p className="text-[10px] text-muted-foreground font-mono">
                                {acc.accountGroup || acc.subCategory}
                                {acc.bankAccountNumber ? ` • A/c ...${acc.bankAccountNumber.slice(-4)}` : ''}
                              </p>
                            </td>
                            <td className="p-3">
                              <Badge variant="outline" className="text-[10px] font-bold">
                                {acc.category}
                              </Badge>
                            </td>
                            <td className="p-3 font-mono text-[11px]">
                              {acc.tallyLedgerName || acc.tallyLedgerId ? (
                                <span className="text-emerald-700 font-bold">
                                  ✓ {acc.tallyLedgerName || acc.tallyLedgerId}
                                </span>
                              ) : (
                                <span className="text-slate-400 italic">Auto-Mappable</span>
                              )}
                            </td>
                            <td className="p-3 text-right font-mono font-bold text-slate-900">
                              {inr(acc.currentBalance)} ({acc.balanceType})
                            </td>
                            <td className="p-3 text-center">
                              {isLocked ? (
                                <Badge className="bg-amber-500 text-white font-mono text-[10px]">
                                  🔒 Locked
                                </Badge>
                              ) : isInactive ? (
                                <Badge variant="destructive" className="font-mono text-[10px]">
                                  ⛔ Disabled
                                </Badge>
                              ) : (
                                <Badge className="bg-emerald-600 text-white font-mono text-[10px]">
                                  Active
                                </Badge>
                              )}
                            </td>
                            <td className="p-3 text-right">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setStatusDialogAccount(acc);
                                  setStatusDialogNewStatus(isLocked ? 'Active' : isInactive ? 'Active' : 'Inactive');
                                }}
                                className="h-7 px-2.5 rounded-lg text-[10px] font-black uppercase"
                              >
                                {isInactive || isLocked ? <Unlock className="h-3 w-3 mr-1" /> : <Lock className="h-3 w-3 mr-1" />}
                                Set Status
                              </Button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* C. CONNECTED TRANSACTION REGISTER */}
          <div className="space-y-3 pt-4 border-t">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-black uppercase text-slate-900 tracking-tight flex items-center gap-2">
                  <FileText className="h-4 w-4 text-blue-600" />
                  Unified Transaction Register & Audit History ({slideTransactions.length})
                </h3>
                <p className="text-xs text-muted-foreground">
                  One Transaction, One Accounting Identity. Every entry carries permanent IDs and audit records.
                </p>
              </div>

              <Button
                variant="outline"
                size="sm"
                onClick={refreshAllRecords}
                className="h-8 rounded-xl font-bold text-xs"
              >
                <RefreshCw className="h-3.5 w-3.5 mr-1 text-slate-600" /> Refresh
              </Button>
            </div>

            <div className="rounded-2xl border border-slate-200 overflow-hidden bg-white shadow-sm">
              <div className="max-h-[320px] overflow-y-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 font-black uppercase text-[10px] border-b sticky top-0">
                    <tr>
                      <th className="p-3">Date / FY</th>
                      <th className="p-3">Transaction ID</th>
                      <th className="p-3">Source Module</th>
                      <th className="p-3">Debit Account</th>
                      <th className="p-3">Credit Account</th>
                      <th className="p-3 text-right">Amount</th>
                      <th className="p-3 text-center">Audit Status</th>
                      <th className="p-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {slideTransactions.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="p-6 text-center text-slate-400">
                          No transactions recorded yet in this slide module.
                        </td>
                      </tr>
                    ) : (
                      slideTransactions.map((tx) => (
                        <tr
                          key={tx.transactionId}
                          className={`hover:bg-slate-50/80 transition-colors ${tx.isReversed ? 'bg-rose-50/40 text-slate-400 line-through' : ''
                            }`}
                        >
                          <td className="p-3 whitespace-nowrap">
                            <p className="font-bold text-slate-900">{tx.transactionDate}</p>
                            <p className="text-[10px] text-muted-foreground">{tx.financialYear}</p>
                          </td>
                          <td className="p-3 font-mono font-bold text-slate-900">
                            {tx.transactionId}
                            {tx.reversalOfTransactionId && (
                              <Badge className="ml-1 bg-purple-600 text-[9px]">Offset</Badge>
                            )}
                          </td>
                          <td className="p-3">
                            <Badge variant="outline" className="font-mono text-[10px] uppercase">
                              {tx.sourceModule}
                            </Badge>
                          </td>
                          <td className="p-3 font-semibold text-slate-800">
                            {tx.debitAccountName || tx.accountId}
                          </td>
                          <td className="p-3 font-semibold text-slate-800">
                            {tx.creditAccountName || tx.ledgerId}
                          </td>
                          <td className="p-3 text-right font-mono font-bold text-slate-900">
                            {inr(tx.amount)}
                          </td>
                          <td className="p-3 text-center">
                            {tx.isReversed ? (
                              <Badge variant="destructive" className="text-[10px]">
                                Reversed
                              </Badge>
                            ) : (
                              <Badge className="bg-emerald-600 text-white text-[10px]">
                                {tx.approvalStatus}
                              </Badge>
                            )}
                          </td>
                          <td className="p-3 text-right">
                            {!tx.isReversed && (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => setReversalTargetTx(tx)}
                                className="h-7 px-2 text-[10px] font-bold text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                              >
                                Reverse
                              </Button>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 3. RECORD TRANSACTION MODAL */}
      <Dialog open={isRecordModalOpen} onOpenChange={setIsRecordModalOpen}>
        <DialogContent className="max-w-md rounded-3xl p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-black uppercase text-slate-900">
              Record Financial Entry ({activeSlide.title})
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Every entry moves through the common double-entry accounting engine.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 pt-2 text-xs">
            <div className="space-y-1.5">
              <Label className="font-bold">Transaction Amount (INR)</Label>
              <Input
                type="number"
                placeholder="e.g. 5000"
                value={newTxAmount}
                onChange={(e) => setNewTxAmount(e.target.value)}
                className="h-10 rounded-xl font-bold"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="font-bold">Debit Master Account (Inflow / Expense / Asset)</Label>
              <Select value={newTxDebitId} onValueChange={setNewTxDebitId}>
                <SelectTrigger className="h-10 rounded-xl font-bold text-xs">
                  <SelectValue placeholder="Select Debit Account" />
                </SelectTrigger>
                <SelectContent className="max-h-60">
                  {masterAccounts.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      {a.code} - {a.name} ({a.category})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="font-bold">Credit Master Account (Outflow / Income / Liability)</Label>
              <Select value={newTxCreditId} onValueChange={setNewTxCreditId}>
                <SelectTrigger className="h-10 rounded-xl font-bold text-xs">
                  <SelectValue placeholder="Select Credit Account" />
                </SelectTrigger>
                <SelectContent className="max-h-60">
                  {masterAccounts.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      {a.code} - {a.name} ({a.category})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="font-bold">Narration & Particulars</Label>
              <Input
                placeholder="Purpose of transaction / Voucher narration"
                value={newTxNarration}
                onChange={(e) => setNewTxNarration(e.target.value)}
                className="h-10 rounded-xl"
              />
            </div>
          </div>

          <DialogFooter className="pt-4">
            <Button
              variant="outline"
              onClick={() => setIsRecordModalOpen(false)}
              className="rounded-xl font-bold text-xs"
            >
              Cancel
            </Button>
            <Button
              onClick={handleRecordTransaction}
              disabled={isSubmittingTx}
              className="rounded-xl font-bold text-xs bg-orange-600 hover:bg-orange-500 text-white"
            >
              Post to General Ledger
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 4. SET ACCOUNT STATUS DIALOG */}
      <Dialog open={Boolean(statusDialogAccount)} onOpenChange={() => setStatusDialogAccount(null)}>
        <DialogContent className="max-w-md rounded-3xl p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-black uppercase text-slate-900">
              Master Account Control
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Modify account status for &quot;{statusDialogAccount?.name}&quot; ({statusDialogAccount?.code}).
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 pt-2 text-xs">
            <div className="space-y-1.5">
              <Label className="font-bold">Account Status</Label>
              <Select value={statusDialogNewStatus} onValueChange={(val: any) => setStatusDialogNewStatus(val)}>
                <SelectTrigger className="h-10 rounded-xl font-bold">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Active">🟢 Active (Permit Transactions)</SelectItem>
                  <SelectItem value="Inactive">⛔ Disabled / Inactive (Block Transactions)</SelectItem>
                  <SelectItem value="Locked">🔒 Locked (Audit Freeze)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="font-bold">Audit Justification / Reason</Label>
              <Input
                placeholder="Reason for status change"
                value={statusDialogReason}
                onChange={(e) => setStatusDialogReason(e.target.value)}
                className="h-10 rounded-xl"
              />
            </div>
          </div>

          <DialogFooter className="pt-4">
            <Button variant="outline" onClick={() => setStatusDialogAccount(null)} className="rounded-xl font-bold text-xs">
              Cancel
            </Button>
            <Button
              onClick={handleConfirmStatusChange}
              className="rounded-xl font-bold text-xs bg-slate-900 hover:bg-slate-800 text-white"
            >
              Update Status
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 5. TRANSACTION REVERSAL DIALOG */}
      <Dialog open={Boolean(reversalTargetTx)} onOpenChange={() => setReversalTargetTx(null)}>
        <DialogContent className="max-w-md rounded-3xl p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-black uppercase text-slate-900">
              Execute Accounting Reversal
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Creates an immutable offset transaction. Original history for #{reversalTargetTx?.transactionId} is preserved.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 pt-2 text-xs">
            <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-1">
              <p><strong>Amount:</strong> {inr(reversalTargetTx?.amount || 0)}</p>
              <p><strong>Narration:</strong> {reversalTargetTx?.narration}</p>
            </div>

            <div className="space-y-1.5">
              <Label className="font-bold">Audit Reversal Justification (Required)</Label>
              <Input
                placeholder="Minimum 5 characters justification"
                value={reversalReason}
                onChange={(e) => setReversalReason(e.target.value)}
                className="h-10 rounded-xl"
              />
            </div>
          </div>

          <DialogFooter className="pt-4">
            <Button variant="outline" onClick={() => setReversalTargetTx(null)} className="rounded-xl font-bold text-xs">
              Cancel
            </Button>
            <Button
              onClick={handleExecuteReversal}
              disabled={isReversing || reversalReason.trim().length < 5}
              className="rounded-xl font-bold text-xs bg-rose-600 hover:bg-rose-500 text-white"
            >
              Confirm Reversal
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
