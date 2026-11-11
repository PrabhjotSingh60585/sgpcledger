

'use client';

import * as React from 'react';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Building2,
  ExternalLink,
  BookOpen,
  Calendar,
  History,
  FileCheck2,
  BarChart3,
  Layers,
  ArrowRight,
  ShieldCheck,
  TrendingUp,
  FileSpreadsheet,
  Wifi,
  Wallet,
  Scale,
  RefreshCw,
  Search,
  Landmark,
  Coins,
  CheckCircle2,
  LayoutGrid,
  Plus,
  ArrowUpRight,
  ArrowDownRight,
  Filter,
  CreditCard,
  FileText,
  AlertTriangle,
  Receipt,
  Sparkles,
  Mail,
  Cpu,
  Lock,
  Unlock,
  Trash2,
} from 'lucide-react';
import { BankEmailReconciliationDesk } from '@/components/banking/bank-email-reconciliation-desk';
import { getStoredAccounts, saveStoredAccounts, getStoredJournalVouchers, saveStoredJournalVouchers, getStoredDayBook } from '@/lib/accounts-store';
import { getStoredTallyBatches, TallyImportBatch, getTallyAccountingImportEnabled, setTallyAccountingImportEnabled } from '@/lib/tally-importer';
import type { AccountHead, JournalVoucher, DayBookEntry } from '@/lib/types';
import { useFirestore } from '@/firebase';
import { useToast } from '@/hooks/use-toast';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { addDoc } from 'firebase/firestore';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { useData } from '@/context/data-context';
import { CoupiBankAccountsManager, isEligibleFeeBankAccount } from '@/components/fees/coupi-bank-accounts-manager';
import { FinancialManagementCentre } from '@/components/finance-centre/financial-management-centre';
import { BRSClient } from '@/app/dashboard/brs/brs-client';
import { ChequeRegisterClient } from '@/app/dashboard/cheque-register/cheque-register-client';
import { FinancialReconciliationCentre } from '@/components/accounts/financial-reconciliation-centre';
import { AccountManagementDashboard } from '@/components/accounts/account-management-dashboard';
import { ErpTallyVisibilityControl } from '@/components/accounts/erp-tally-visibility-control';
import { IncomeExpenditureStatement } from '@/components/accounts/income-expenditure-statement';
import { ErpTallyConnectorWizard } from '@/components/accounting/erp-tally-connector-wizard';
import { TallyLiveGatewayTab } from '@/components/accounts/tally-live-gateway-tab';
import { CentralExceptionControlDesk } from '@/components/accounting/central-exception-control-desk';
import { AccountMappingMatrix } from '@/components/accounting/account-mapping-matrix';
import { AccountingEventLogView } from '@/components/accounting/accounting-event-log-view';
import { useFinancialYear } from '@/context/financial-year-context';

export const dynamic = 'force-dynamic';

interface ServerJournal {
  id: string;
  branchId: string;
  accountingDate: string;
  narration: string;
  sourceModule: string;
  sourceRecordId: string;
  status: string;
  totalDebit: number;
  totalCredit: number;
  postedAt?: string;
  lines: Array<{ accountId: string; debit: number; credit: number; narration?: string }>;
}

export type AccountsActiveTab =
  | 'dashboard'
  | 'overview'
  | 'bank_accounts'
  | 'bank_cash'
  | 'day_book'
  | 'expenses'
  | 'vouchers'
  | 'journal_ledger'
  | 'chart_of_accounts'
  | 'tally_reconciliation'
  | 'tally_gateway'
  | 'reconciliation'
  | 'brs'
  | 'cheque_register'
  | 'financial_centre'
  | 'reports_audit'
  | 'reports'
  | 'income'
  | 'fee_integration'
  | 'bills'
  | 'advances'
  | 'purchases'
  | 'salary'
  | 'general_ledger'
  | 'audit'
  | 'bank_email_connector'
  | 'event_log'
  | 'approvals';

export default function AccountsHubPage() {
  const db = useFirestore();
  const router = useRouter();
  const { 
    currentUserProfile, 
    currentBranchId, 
    selectedUserIdForAdmin,
    setSelectedUserIdForAdmin,
    safeNonAdminUsers = [],
    branches = [], 
    advances = [], 
    expenses = [] 
  } = useData();

  const effectiveActiveBranchId = selectedUserIdForAdmin || currentBranchId || undefined;

  const [accounts, setAccounts] = useState<AccountHead[]>([]);
  const [vouchers, setVouchers] = useState<JournalVoucher[]>([]);
  const [dayBook, setDayBook] = useState<DayBookEntry[]>([]);
  const [tallyBatches, setTallyBatches] = useState<TallyImportBatch[]>([]);
  const [tallyImportsEnabled, setTallyImportsEnabled] = useState(true);
  const [erpDataVisible, setErpDataVisible] = useState(true);
  const [serverJournals, setServerJournals] = useState<ServerJournal[]>([]);
  const [postingExceptions, setPostingExceptions] = useState<any[]>([]);
  const { toast } = useToast();

  useEffect(() => {
    const refreshTallyImportSetting = () => setTallyImportsEnabled(getTallyAccountingImportEnabled());
    refreshTallyImportSetting();
    window.addEventListener('sgpc:tally-import-setting-updated', refreshTallyImportSetting);
    return () => window.removeEventListener('sgpc:tally-import-setting-updated', refreshTallyImportSetting);
  }, []);

  // Slide visibility preferences
  const [disabledSlideIds, setDisabledSlideIds] = useState<string[]>([]);
  useEffect(() => {
    const loadDisabled = () => {
      try {
        const raw = localStorage.getItem('sgpc_accounting_slides_disabled_v1');
        setDisabledSlideIds(raw ? JSON.parse(raw) : []);
      } catch {
        setDisabledSlideIds([]);
      }
    };
    loadDisabled();
    window.addEventListener('sgpc:accounting-slides-visibility-updated', loadDisabled);
    return () => window.removeEventListener('sgpc:accounting-slides-visibility-updated', loadDisabled);
  }, []);

  // Branch Audit & Inspection state
  const [inaccuracySearch, setInaccuracySearch] = useState('');
  const [noticeTarget, setNoticeTarget] = useState<any | null>(null);
  const [noticeSubject, setNoticeSubject] = useState('');
  const [noticeRemarks, setNoticeRemarks] = useState('');
  const [isDispatchingNotice, setIsDispatchingNotice] = useState(false);

  // Helper to resolve branch name
  const getBranchName = (bId?: string) => {
    if (!bId || bId === 'central') return 'Central Institution';
    const found = (branches || []).find((b: any) => b.id === bId);
    return (found as any)?.name || (found as any)?.schoolName || (found as any)?.branchName || bId || 'Branch Desk';
  };

  // Branch-scoped Accounting Inaccuracies Detection
  const branchInaccuracies = useMemo(() => {
    const list: Array<{
      id: string;
      branchId: string;
      branchName: string;
      category: string;
      severity: 'Critical' | 'High' | 'Medium' | 'Low';
      title: string;
      description: string;
      sourceRef: string;
      amount?: number;
      detectedAt: string;
    }> = [];

    // Filter server journals by current branch if set
    const relevantJournals = (effectiveActiveBranchId
      ? (serverJournals || []).filter((j: any) => j.branchId === effectiveActiveBranchId)
      : (serverJournals || [])
    ).filter((j: any) => j?.demoRecord !== true && j?.demoAccount !== true && !String(j?.branchCode || '').toUpperCase().startsWith('DEMO-'));

    const relevantExceptions = (effectiveActiveBranchId
      ? (postingExceptions || []).filter((ex: any) => ex.branchId === effectiveActiveBranchId)
      : (postingExceptions || [])
    ).filter((ex: any) => ex?.demoRecord !== true && ex?.demoAccount !== true && !String(ex?.branchCode || '').toUpperCase().startsWith('DEMO-'));

    const relevantAdvances = (effectiveActiveBranchId
      ? (advances || []).filter((a: any) => a.branchId === effectiveActiveBranchId)
      : (advances || [])
    ).filter((a: any) => a?.demoRecord !== true && a?.demoAccount !== true && !String(a?.branchCode || '').toUpperCase().startsWith('DEMO-'));

    const relevantExpenses = (effectiveActiveBranchId
      ? (expenses || []).filter((e: any) => e.branchId === effectiveActiveBranchId)
      : (expenses || [])
    ).filter((e: any) => e?.demoRecord !== true && e?.demoAccount !== true && !String(e?.branchCode || '').toUpperCase().startsWith('DEMO-'));

    // A. Posting Exceptions
    relevantExceptions.forEach((ex: any) => {
      list.push({
        id: `EX-${ex.id}`,
        branchId: ex.branchId || currentBranchId || 'central',
        branchName: getBranchName(ex.branchId || currentBranchId),
        category: 'Posting Exception',
        severity: 'High',
        title: ex.errorMessage || ex.reason || 'Server Journal Posting Blocked',
        description: `Unresolved posting exception on source event ${ex.sourceEventId || ex.id}. Requires chart of account mapping or transaction audit.`,
        sourceRef: ex.sourceEventId || ex.id,
        amount: Number(ex.amount) || undefined,
        detectedAt: ex.createdAt || ex.updatedAt || new Date().toISOString(),
      });
    });

    // B. Unbalanced Server Journals
    relevantJournals.forEach((j: any) => {
      const debit = Number(j.totalDebit) || 0;
      const credit = Number(j.totalCredit) || 0;
      const diff = Math.abs(debit - credit);
      if (diff > 0.01) {
        list.push({
          id: `J-UNB-${j.id}`,
          branchId: j.branchId || currentBranchId || 'central',
          branchName: getBranchName(j.branchId || currentBranchId),
          category: 'Unbalanced Journal',
          severity: 'Critical',
          title: `Trial Balance Imbalance: Variance of Rs. ${diff.toLocaleString('en-IN')}`,
          description: `Journal #${j.voucherNumber || j.id} has Dr: Rs. ${debit.toLocaleString('en-IN')} vs Cr: Rs. ${credit.toLocaleString('en-IN')}. Violated server-authoritative double-entry guarantee.`,
          sourceRef: j.voucherNumber || j.id,
          amount: diff,
          detectedAt: j.createdAt || new Date().toISOString(),
        });
      }
    });

    // C. Overdue or Negative/Irregular Advances
    relevantAdvances.forEach((adv: any) => {
      const amt = Number(adv.amount || adv.advanceAmount) || 0;
      if (amt <= 0) {
        list.push({
          id: `ADV-ZERO-${adv.id}`,
          branchId: adv.branchId || currentBranchId || 'central',
          branchName: getBranchName(adv.branchId || currentBranchId),
          category: 'Unreconciled Advance',
          severity: 'Medium',
          title: 'Zero/Negative Advance Amount Recorded',
          description: `Advance request #${adv.id} for employee ${adv.employeeName || adv.staffName || 'Staff'} contains irregular zero/negative amount (Rs. ${amt}).`,
          sourceRef: adv.id,
          amount: amt,
          detectedAt: adv.date || adv.createdAt || new Date().toISOString(),
        });
      }
    });

    // D. Unapproved High-Value Expenses (>= Rs. 5,000 without Stage-3 Clearance)
    relevantExpenses.forEach((exp: any) => {
      const amt = Number(exp.amount) || 0;
      if (amt >= 5000 && (!exp.status || exp.status === 'Draft' || exp.status === 'Pending')) {
        list.push({
          id: `EXP-CEIL-${exp.id}`,
          branchId: exp.branchId || currentBranchId || 'central',
          branchName: getBranchName(exp.branchId || currentBranchId),
          category: 'Approval Ceiling Breach',
          severity: 'High',
          title: 'Expense >= Rs. 5,000 Pending Multi-Tier Sanction',
          description: `Expense record #${exp.id} of Rs. ${amt.toLocaleString('en-IN')} under "${exp.category || exp.accountHead || 'General'}" has not completed mandatory Auditor/Secretary Education approval.`,
          sourceRef: exp.id,
          amount: amt,
          detectedAt: exp.date || exp.createdAt || new Date().toISOString(),
        });
      }
    });

    return list;
  }, [postingExceptions, serverJournals, advances, expenses, branches, currentBranchId]);

  // Filtered branch inaccuracies
  const filteredBranchInaccuracies = useMemo(() => {
    return branchInaccuracies.filter((item) => {
      const q = inaccuracySearch.toLowerCase();
      return (
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.branchName.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.sourceRef.toLowerCase().includes(q)
      );
    });
  }, [branchInaccuracies, inaccuracySearch]);

  const handleOpenNoticeDialog = (item: any) => {
    setNoticeTarget(item);
    setNoticeSubject(`AUDIT OBSERVATION: Discrepancy Found in ${item.category} [Ref: ${item.sourceRef}]`);
    setNoticeRemarks(
      `An internal audit inspection detected the following inaccuracy in your branch records:\n\n` +
      `• Issue: ${item.title}\n` +
      `• Category: ${item.category}\n` +
      `• Reference #: ${item.sourceRef}\n` +
      `• Details: ${item.description}\n\n` +
      `Please reconcile this voucher immediately in the Branch Accounts desk and submit corrective documentation to the Internal Auditor.`
    );
  };

  const handleExecuteDispatchNotice = async () => {
    if (!noticeTarget || !db) return;
    setIsDispatchingNotice(true);
    try {
      const noticeId = `AUDIT-NOTICE-${Date.now().toString().slice(-6)}`;
      const payload = {
        noticeId,
        branchId: noticeTarget.branchId,
        branchName: noticeTarget.branchName,
        recipientType: 'Branch Desk',
        recipientContact: noticeTarget.branchName,
        subject: noticeSubject.trim(),
        message: noticeRemarks.trim(),
        status: 'Sent',
        triggerType: 'Audit_Inaccuracy_Inspection',
        inaccuracyId: noticeTarget.id,
        severity: noticeTarget.severity,
        category: noticeTarget.category,
        sourceRef: noticeTarget.sourceRef,
        issuedBy: currentUserProfile?.name || currentUserProfile?.displayName || 'Internal Auditor',
        issuedAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
      };

      await addDoc(collection(db, 'communication_queue'), payload);
      await addDoc(collection(db, 'audit_directives'), {
        ...payload,
        status: 'DISPATCHED_TO_BRANCH',
      });

      toast({
        title: 'Audit Report Dispatched to Branch 🚀',
        description: `Official discrepancy notice successfully delivered to ${noticeTarget.branchName} communications register.`,
      });

      setNoticeTarget(null);
    } catch (err: any) {
      toast({
        title: 'Dispatch Failed',
        description: err.message || 'Could not dispatch notice.',
        variant: 'destructive',
      });
    } finally {
      setIsDispatchingNotice(false);
    }
  };

  // Active Tab state - defaults to Executive Financial Dashboard
  const [activeTab, setActiveTab] = useState<AccountsActiveTab>('dashboard');

  // Dashboard transaction search & filter
  const [transactionSearch, setTransactionSearch] = useState('');
  const [transactionModeFilter, setTransactionModeFilter] = useState<'ALL' | 'Cash' | 'Bank Transfer' | 'Cheque' | 'UPI'>('ALL');

  // Tally & BRS Subtab state
  const [reconciliationSubtab, setReconciliationSubtab] = useState<'reconciliation_centre' | 'connectors' | 'mapping' | 'exceptions'>('reconciliation_centre');
  const [tallyFlowStep, setTallyFlowStep] = useState<1 | 2 | 3 | 4>(1);
  const [chartSubView, setChartSubView] = useState<'tree' | 'mapping'>('tree');

  // Chart of Accounts filter
  const [accountCategoryFilter, setAccountCategoryFilter] = useState<string>('ALL');
  const [accountSearchQuery, setAccountSearchQuery] = useState('');

  const inr = (value: number) =>
    new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(value);

  // Load client stored records
  const loadLocalData = () => {
    setAccounts(getStoredAccounts());
    setVouchers(getStoredJournalVouchers());
    setDayBook(getStoredDayBook());
    setTallyBatches(getStoredTallyBatches());
  };

  useEffect(() => {
    loadLocalData();
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get('tab');
      if (tabParam === 'accounting' || tabParam === 'financial_centre') {
        setActiveTab('financial_centre');
      } else if (tabParam === 'overview') {
        setActiveTab('dashboard');
      } else if (tabParam === 'bank_cash') {
        setActiveTab('bank_accounts');
      } else if (tabParam === 'expenses') {
        setActiveTab('day_book');
      } else if (tabParam === 'journal_ledger') {
        setActiveTab('vouchers');
      } else if (tabParam === 'reconciliation') {
        setActiveTab('tally_reconciliation');
      } else if (tabParam === 'reports') {
        setActiveTab('reports_audit');
      } else if (tabParam && [
        'dashboard',
        'bank_accounts',
        'bank_cash',
        'day_book',
        'expenses',
        'vouchers',
        'journal_ledger',
        'chart_of_accounts',
        'tally_reconciliation',
        'reconciliation',
        'financial_centre',
        'reports_audit',
        'reports',
        'income',
        'fee_integration',
        'bills',
        'advances',
        'purchases',
        'salary',
        'general_ledger',
        'audit',
        'approvals',
      ].includes(tabParam)) {
        setActiveTab(tabParam as AccountsActiveTab);
      }
    }
  }, []);

  // Real-time server-side journals & posting exceptions
  useEffect(() => {
    if (!db) return;
    const role = String(currentUserProfile?.role || '').toLowerCase();
    const canReadAll = ['superadmin', 'super-admin', 'admin', 'auditor', 'executive', 'secretary_education', 'assistant_director'].includes(role) && !effectiveActiveBranchId;

    const journalQuery = canReadAll
      ? collection(db, 'accounting_journal_entries')
      : query(collection(db, 'accounting_journal_entries'), where('branchId', '==', effectiveActiveBranchId));

    const unsubJournals = onSnapshot(journalQuery, (snapshot) => {
      const docs: ServerJournal[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as any),
      })).filter((entry) => entry.status === 'posted' && entry.totalDebit > 0 && Math.abs(entry.totalDebit - entry.totalCredit) < 0.005 && entry?.demoRecord !== true && entry?.demoAccount !== true && !String(entry?.branchCode || '').toUpperCase().startsWith('DEMO-'));
      setServerJournals(docs);
    }, (err) => console.warn('[Accounts Hub] Firestore journal listener failed:', err));

    const exceptionQuery = canReadAll
      ? collection(db, 'accounting_posting_exceptions')
      : query(collection(db, 'accounting_posting_exceptions'), where('branchId', '==', effectiveActiveBranchId));

    const unsubExceptions = onSnapshot(exceptionQuery, (snapshot) => {
      const docs = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as any),
      })).filter((entry: any) => entry?.demoRecord !== true && entry?.demoAccount !== true && !String(entry?.branchCode || '').toUpperCase().startsWith('DEMO-'));
      setPostingExceptions(docs);
    }, (err) => console.warn('[Accounts Hub] Firestore exceptions listener failed:', err));

    return () => {
      unsubJournals();
      unsubExceptions();
    };
  }, [db, currentUserProfile?.role, effectiveActiveBranchId]);

  // General Ledger Health Calculation
  const health = useMemo(() => {
    const totals = accounts.reduce(
      (sum, account) => {
        const balance = Number.isFinite(account.currentBalance)
          ? account.currentBalance
          : account.openingBalance;
        if (account.balanceType === 'Cr') sum.credit += Number(balance || 0);
        else sum.debit += Number(balance || 0);
        return sum;
      },
      { debit: 0, credit: 0 }
    );

    const serverDebitTotal = serverJournals.reduce((acc, j) => acc + (j.totalDebit || 0), 0);
    const serverCreditTotal = serverJournals.reduce((acc, j) => acc + (j.totalCredit || 0), 0);
    const serverDifference = Math.abs(serverDebitTotal - serverCreditTotal);

    const difference = Math.abs(totals.debit - totals.credit);
    const isBalanced = accounts.length > 0 && difference < 0.05 && serverDifference < 0.05;

    return {
      ...totals,
      difference,
      serverDebitTotal,
      serverCreditTotal,
      serverDifference,
      balanced: isBalanced,
    };
  }, [accounts, serverJournals]);

  // Operational Bank & Cash Statistics
  const bankAndCashStats = useMemo(() => {
    const eligibleBankAccounts = accounts.filter(isEligibleFeeBankAccount);
    const totalBankBalance = eligibleBankAccounts.reduce((sum, a) => {
      const bal = Number(a.currentBalance || a.openingBalance || 0);
      return sum + (a.balanceType === 'Cr' ? -bal : bal);
    }, 0);

    const cashAccount = accounts.find(a => a.name.toLowerCase().includes('cash in hand') || a.name.toLowerCase().includes('counter cash'));
    const cashBalance = cashAccount ? (cashAccount.currentBalance || cashAccount.openingBalance || 0) : 0;

    const todayDate = new Date().toISOString().split('T')[0];
    const todayEntries = dayBook.filter(e => e.date === todayDate);

    // Compute today's inflows and outflows
    const todayInflow = todayEntries.reduce((s, e) => s + (e.voucherType === 'Receipt' ? e.amount : 0), 0);
    const todayOutflow = todayEntries.reduce((s, e) => s + (e.voucherType === 'Payment' ? e.amount : 0), 0);

    return {
      eligibleBankAccounts,
      totalBankBalance,
      bankCount: eligibleBankAccounts.length,
      cashBalance,
      todayVouchersCount: todayEntries.length,
      todayInflow,
      todayOutflow,
      totalDayBookCount: dayBook.length,
    };
  }, [accounts, dayBook]);

  // Filtered Day Book Entries for Dashboard
  const filteredDayBook = useMemo(() => {
    return dayBook.filter((entry) => {
      const matchesMode = transactionModeFilter === 'ALL' || entry.paymentMode === transactionModeFilter;
      const q = transactionSearch.toLowerCase().trim();
      const matchesSearch = !q ||
        entry.voucherNumber.toLowerCase().includes(q) ||
        entry.particulars.toLowerCase().includes(q) ||
        String(entry.amount).includes(q) ||
        entry.voucherType.toLowerCase().includes(q);
      return matchesMode && matchesSearch;
    });
  }, [dayBook, transactionSearch, transactionModeFilter]);

  // Filtered Chart of Accounts
  const filteredAccounts = useMemo(() => {
    return accounts.filter((a) => {
      const matchesCategory = accountCategoryFilter === 'ALL' || a.category === accountCategoryFilter;
      const q = accountSearchQuery.toLowerCase().trim();
      const matchesSearch = !q ||
        a.name.toLowerCase().includes(q) ||
        a.code.toLowerCase().includes(q) ||
        (a.subCategory && a.subCategory.toLowerCase().includes(q));
      return matchesCategory && matchesSearch;
    });
  }, [accounts, accountCategoryFilter, accountSearchQuery]);

  // Core Accounting Workflows (Important Functions at a Glance)
  const coreWorkflows = [
    {
      id: 'financial_centre_action',
      title: 'Accounting Module & Financial Centre',
      punjabi: 'ਸੰਪੂਰਨ ਲੇਖਾ ਅਤੇ ਵਿੱਤੀ ਪ੍ਰਬੰਧਨ ਕੇਂਦਰ (੧੨ ਸਲਾਈਡਾਂ)',
      description: 'Master double-entry ERP accounting engine: Chart of Accounts, Cash/Bank, Journals, General Ledger, Trial Balance, P&L, Balance Sheet, Budget Control and Fixed Assets.',
      actionLabel: 'Open 12-Slide Accounting Module',
      icon: Layers,
      accent: 'indigo',
      badge: '12 Active Slides',
      tabTarget: 'financial_centre' as AccountsActiveTab,
    },
    {
      id: 'bank_desk',
      title: 'Bank & Fee Collection Accounts',
      punjabi: 'ਬੈਂਕ ਅਤੇ ਫੀਸ ਖਾਤੇ',
      description: 'Configure operational bank accounts, upload statements to auto-fetch account & IFSC details, and set up UPI ID for zero-fee fee collection.',
      actionLabel: 'Open Bank Desk',
      icon: Landmark,
      accent: 'emerald',
      badge: `${bankAndCashStats.bankCount} Active Banks`,
      tabTarget: 'bank_accounts' as AccountsActiveTab,
    },
    {
      id: 'day_book_action',
      title: 'Day Book & Cash Book',
      punjabi: 'ਰੋਜ਼ਨਾਮਚਾ ਅਤੇ ਰੋਕੜ ਵਹੀ',
      description: 'Daily cash and bank receipts, vendor payments, contra fund transfers, date-to-date filtering, and official Day Book PDF export.',
      actionLabel: 'Open Day Book',
      icon: Calendar,
      accent: 'amber',
      badge: `${bankAndCashStats.totalDayBookCount} Vouchers`,
      tabTarget: 'day_book' as AccountsActiveTab,
    },
    {
      id: 'journal_vouchers_action',
      title: 'Double-Entry Journal Vouchers',
      punjabi: 'ਜਰਨਲ ਵਾਊਚਰ ਰਜਿਸਟਰ',
      description: 'Create verified double-entry debit/credit vouchers with automatic balancing, multi-line narration, and printable voucher slips.',
      actionLabel: 'New Voucher / Registry',
      icon: FileCheck2,
      accent: 'blue',
      badge: `${vouchers.length + serverJournals.length} Posted`,
      tabTarget: 'vouchers' as AccountsActiveTab,
    },
    {
      id: 'tally_gateway_action',
      title: 'Tally Import & Sync',
      punjabi: 'ਟੈਲੀ ਪ੍ਰਾਈਮ ਲਾਈਵ ਗੇਟਵੇ',
      description: 'One stepped workflow: connect to TallyPrime, pull or push, import XML/Excel/backup, reconcile ledgers and review batches.',
      actionLabel: 'Open Tally Import & Sync',
      icon: FileSpreadsheet,
      accent: 'orange',
      badge: `${tallyBatches.length} Batches Synced`,
      tabTarget: 'tally_reconciliation' as AccountsActiveTab,
    },
    {
      id: 'brs_action',
      title: 'Bank Reconciliation (BRS) & Cheques',
      punjabi: 'ਬੈਂਕ ਸਟੇਟਮੈਂਟ ਮਿਲਾਨ ਅਤੇ ਚੈੱਕ',
      description: 'Reconcile bank statements against Tally ledger transactions, track unpresented and cleared cheques, and verify balances.',
      actionLabel: 'Open BRS & Cheques',
      icon: Scale,
      accent: 'cyan',
      badge: 'Statement → Ledger',
      tabTarget: 'tally_reconciliation' as AccountsActiveTab,
    },
    {
      id: 'reports_action',
      title: 'Statutory Financial Reports',
      punjabi: 'ਵਿੱਤੀ ਰਿਪੋਰਟਾਂ ਅਤੇ ਲੇਖਾ',
      description: 'Official Trial Balance, Profit & Loss, Balance Sheet, and General Ledger drill-down statements formatted to match Tally format.',
      actionLabel: 'View Reports & Audit',
      icon: BarChart3,
      accent: 'purple',
      badge: health.balanced ? 'Audit Balanced 🟢' : 'Audit Check ⚖️',
      tabTarget: 'reports_audit' as AccountsActiveTab,
    },
  ];

  // Daily Operations & Statutory Reports (Primary Top Tabs)
  // Streamlined Top Navigation Tabs (clean, organized, easy to remember like Fee Hub)
  const dailyNavTabs: {
    id: AccountsActiveTab;
    label: string;
    icon: typeof LayoutGrid;
    count: string | null;
    isHighlight?: boolean;
    badgeColor?: string;
  }[] = [
    { id: 'dashboard', label: 'Overview', icon: LayoutGrid, count: null },
    { id: 'tally_reconciliation', label: 'Tally Import & Sync', icon: FileSpreadsheet, count: tallyBatches.length > 0 ? `${tallyBatches.length}` : null, isHighlight: true, badgeColor: 'bg-amber-400 text-slate-950' },
    { id: 'financial_centre', label: 'Accounting Hub (15 Slides)', icon: Layers, count: '15 Slides', isHighlight: true },
    { id: 'day_book', label: 'Day / Cash Book', icon: Calendar, count: bankAndCashStats.totalDayBookCount > 0 ? `${bankAndCashStats.totalDayBookCount}` : null },
    { id: 'bank_accounts', label: 'Bank & Cash Desk', icon: Landmark, count: bankAndCashStats.bankCount > 0 ? `${bankAndCashStats.bankCount}` : null },
    { id: 'vouchers', label: 'Journal Vouchers', icon: FileCheck2, count: (vouchers.length + serverJournals.length) > 0 ? `${vouchers.length + serverJournals.length}` : null },
    { id: 'brs', label: 'BRS Reconciliation', icon: Scale, count: null },
    { id: 'cheque_register', label: 'Cheque Register', icon: FileText, count: null },
    { id: 'chart_of_accounts', label: 'Chart of Accounts', icon: BookOpen, count: accounts.length > 0 ? `${accounts.length}` : null },
    { id: 'reports_audit', label: 'Audit Reports', icon: BarChart3, count: health.balanced ? '🟢' : '⚖️' },
    { id: 'audit', label: 'Branch Audit', icon: ShieldCheck, count: null },
  ];

  return (
    <div className="space-y-6 animate-in fade-in duration-500 max-w-[1600px] mx-auto text-slate-900 pb-20">
      {/* 1. TOP HERO EXECUTIVE BANNER (Shown on sub-tabs) */}
      {activeTab !== 'dashboard' && activeTab !== 'overview' && (
        <section className="relative overflow-hidden rounded-3xl border border-slate-200/80 bg-gradient-to-r from-slate-900 via-[#0f2744] to-slate-900 p-6 md:p-8 text-white shadow-xl">
        <div className="absolute top-0 right-0 w-96 h-96 bg-orange-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-0 w-80 h-80 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between z-10">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-tr from-amber-400 to-amber-200 font-serif text-2xl font-black text-slate-950 shadow-md shadow-amber-500/20">
                ੴ
              </span>
              <div className="flex items-center gap-2 flex-wrap">
                <Badge variant="secondary" className="border border-orange-400/30 bg-orange-400/15 px-3 py-1 text-[11px] font-black uppercase tracking-widest text-orange-300 backdrop-blur-md">
                  SGPC Institutional Financial Registry
                </Badge>
                <Badge variant="outline" className="border-emerald-400/30 bg-emerald-400/10 px-3 py-1 text-[11px] font-black uppercase tracking-widest text-emerald-300">
                  <ShieldCheck className="mr-1.5 h-3.5 w-3.5 text-emerald-400" /> Statutory Audit Ready
                </Badge>
              </div>
            </div>

            <div>
              <h1 className="text-2xl md:text-4xl font-black tracking-tight text-white">
                Accounts Management Bureau
              </h1>
              <p className="text-xs md:text-sm font-bold text-amber-300 uppercase tracking-widest mt-0.5">
                ਵਿੱਤੀ ਪ੍ਰਬੰਧਨ ਅਤੇ ਲੇਖਾ ਕੇਂਦਰ • Full Double-Entry Accounting Architecture
              </p>
              <p className="mt-1 max-w-2xl text-xs md:text-sm text-slate-300 leading-relaxed font-medium">
                Unified master financial database connecting bank accounts, cash counter, daily vouchers, Tally-reconciled ledgers, and institutional reports.
              </p>
            </div>
          </div>

        </div>
      </section>
      )}

      {/* 2. MODERN OPERATIONAL NAVIGATION TABS */}
      <div className="space-y-3 sticky top-4 z-40">
        {/* Clean Unified Tab Navigation Bar (Fee Hub inspired design) */}
        <div className="bg-white/95 backdrop-blur-md border border-slate-200/90 p-2 rounded-3xl shadow-sm flex items-center justify-between gap-2 overflow-x-auto min-w-0">
          <div className="flex items-center gap-1.5 overflow-x-auto min-w-0 flex-1">
            {/* Global Branch Filter Selector for Admin & Multi-Branch */}
            <div className="flex items-center gap-1.5 shrink-0 bg-slate-900 border border-slate-700 rounded-2xl px-3 py-1.5 shadow-xs mr-1 text-white">
              <Landmark className="h-3.5 w-3.5 text-amber-400" />
              <Select 
                value={selectedUserIdForAdmin || 'all-branches'} 
                onValueChange={(val) => setSelectedUserIdForAdmin(val === 'all-branches' ? null : val)}
              >
                <SelectTrigger className="border-none shadow-none bg-transparent h-7 text-xs font-black uppercase text-amber-200 p-0 focus:ring-0 w-[160px] md:w-[190px]">
                  <SelectValue placeholder="Branch: All (Consolidated)" />
                </SelectTrigger>
                <SelectContent className="rounded-2xl shadow-2xl">
                  <SelectItem value="all-branches" className="font-black text-primary">All Branches (Consolidated)</SelectItem>
                  {safeNonAdminUsers.map((u) => (
                    <SelectItem key={u.uid} value={u.uid} className="font-bold">
                      {u.displayName || u.schoolName || u.name || u.email}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {dailyNavTabs.map((tab) => {
              const isActive = activeTab === tab.id;
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl font-black text-xs uppercase tracking-wider transition-all shrink-0 ${
                    isActive
                      ? 'bg-orange-500 text-white shadow-lg shadow-orange-500/25 ring-1 ring-orange-400'
                      : tab.isHighlight
                        ? 'bg-amber-50 text-amber-900 border border-amber-200 hover:bg-amber-100'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{tab.label}</span>
                  {tab.count && (
                    <span
                      className={`ml-1 px-2 py-0.5 rounded-full text-[10px] font-black ${
                        isActive
                          ? 'bg-white/20 text-white'
                          : (tab as any).badgeColor
                            ? (tab as any).badgeColor
                            : tab.isHighlight
                              ? 'bg-amber-400 text-slate-950'
                              : 'bg-slate-200 text-slate-800'
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Quick Shortcuts: Email Connector & Event Log */}
          <div className="flex items-center gap-1.5 shrink-0 pl-2 border-l border-slate-200">
            <button
              type="button"
              onClick={() => setActiveTab('bank_email_connector')}
              title="Bank Email Connector"
              className={`p-2 rounded-xl text-xs font-bold transition-all ${
                activeTab === 'bank_email_connector'
                  ? 'bg-orange-500 text-white'
                  : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
              }`}
            >
              <Mail className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('event_log')}
              title="Accounting Event Log"
              className={`p-2 rounded-xl text-xs font-bold transition-all ${
                activeTab === 'event_log'
                  ? 'bg-orange-500 text-white'
                  : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
              }`}
            >
              <Cpu className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* 3. TAB CONTENT CONTAINERS */}

      {/* TAB 1: EXECUTIVE FINANCIAL COMMAND CENTRE */}
      {(activeTab === 'dashboard' || activeTab === 'overview') && (
        erpDataVisible ? (
        <AccountManagementDashboard
          accounts={accounts}
          dayBook={dayBook}
          vouchers={vouchers}
          serverJournals={serverJournals}
          postingExceptions={postingExceptions}
          onNavigateTab={(tab) => {
            if (tab.startsWith('/dashboard/')) {
              if (tab === '/dashboard/accounts') setActiveTab('dashboard');
              else if (tab.includes('chart-of-accounts')) setActiveTab('chart_of_accounts');
              else if (tab.includes('day-book')) setActiveTab('day_book');
              else if (tab.includes('journal-vouchers')) setActiveTab('vouchers');
              else if (tab.includes('reports')) setActiveTab('reports_audit');
              else if (tab.includes('brs') || tab.includes('tally')) setActiveTab('tally_reconciliation');
              else if (tab.includes('banking') || tab.includes('bank')) setActiveTab('bank_accounts');
              else if (tab.includes('income-expenditure')) setActiveTab('income');
              else router.push(tab);
            } else if (tab === 'reports') {
              setActiveTab('reports_audit');
            } else if (tab === 'reconciliation') {
              setActiveTab('tally_reconciliation');
            } else if (tab === 'bank_cash') {
              setActiveTab('bank_accounts');
            } else if (tab === 'journal_ledger') {
              setActiveTab('vouchers');
            } else {
              setActiveTab(tab as any);
            }
          }}
          onRefreshData={loadLocalData}
        />
        ) : (
          <Card className="border-orange-200 shadow-sm">
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><FileSpreadsheet className="h-5 w-5 text-orange-600" /> Tally-Imported Accounting View</CardTitle>
              <CardDescription>ERP-generated dashboard data is hidden. This view contains only locally tracked Tally-imported accounting entries.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {(() => {
                const activeBatchIds = new Set(tallyBatches.filter(batch => batch.status !== 'Rolled Back').map(batch => batch.id));
                const tallyRows = dayBook.filter(entry => activeBatchIds.has(entry.sourceId || ''));
                const tallyJournals = vouchers.filter(voucher => [...activeBatchIds].some(id => voucher.id.includes(id)));
                const total = tallyRows.reduce((sum, entry) => sum + (Number(entry.amount) || 0), 0);
                return (
                  <>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div className="rounded-xl border bg-slate-50 p-4"><p className="text-xs text-muted-foreground">Active Tally batches</p><p className="text-2xl font-black">{activeBatchIds.size}</p></div>
                      <div className="rounded-xl border bg-slate-50 p-4"><p className="text-xs text-muted-foreground">Imported Day Book rows</p><p className="text-2xl font-black">{tallyRows.length}</p></div>
                      <div className="rounded-xl border bg-slate-50 p-4"><p className="text-xs text-muted-foreground">Imported Journal Vouchers</p><p className="text-2xl font-black">{tallyJournals.length}</p></div>
                    </div>
                    <p className="text-sm font-bold">Tally Day Book total: {inr(total)}</p>
                    <div className="max-h-[420px] overflow-auto rounded-xl border">
                      <table className="w-full text-xs">
                        <thead className="sticky top-0 bg-slate-100"><tr><th className="p-3 text-left">Date</th><th className="p-3 text-left">Voucher</th><th className="p-3 text-left">Particulars</th><th className="p-3 text-right">Amount</th><th className="p-3 text-left">Batch</th></tr></thead>
                        <tbody className="divide-y">
                          {tallyRows.map(entry => <tr key={entry.id}><td className="p-3">{entry.date}</td><td className="p-3 font-mono">{entry.voucherNumber}</td><td className="p-3">{entry.particulars}</td><td className="p-3 text-right">{inr(Number(entry.amount) || 0)}</td><td className="p-3">{entry.sourceId}</td></tr>)}
                          {!tallyRows.length && <tr><td colSpan={5} className="p-6 text-center text-muted-foreground">No active Tally-imported rows are available in this browser's local accounting store.</td></tr>}
                        </tbody>
                      </table>
                    </div>
                    <p className="text-xs text-muted-foreground">Tally-only view is based on active import batch identifiers. It does not delete ERP records or alter source transactions.</p>
                  </>
                );
              })()}
            </CardContent>
          </Card>
        )
      )}

      {/* LEGACY DASHBOARD PANELS (INTERNAL BACKUP) */}
      {false && activeTab === 'dashboard' && (
        <div className="space-y-8 animate-in fade-in zoom-in-95 duration-300">
          {/* A. 5 KEY FINANCIAL METRIC CARDS */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            {/* 1. Operational Banks */}
            <Card
              onClick={() => setActiveTab('bank_accounts')}
              className="rounded-3xl border-emerald-200/80 bg-gradient-to-br from-emerald-50/70 to-white shadow-sm hover:shadow-md transition-all cursor-pointer group"
            >
              <CardContent className="p-4 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-wider text-emerald-800">
                    Operational Banks
                  </span>
                  <div className="h-7 w-7 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center group-hover:scale-110 transition-transform">
                    <Landmark className="h-3.5 w-3.5" />
                  </div>
                </div>
                <h3 className="text-xl md:text-2xl font-black text-emerald-950 font-mono">
                  {inr(bankAndCashStats.totalBankBalance)}
                </h3>
                <p className="text-[10px] font-bold text-emerald-700 flex items-center gap-1">
                  <span>{bankAndCashStats.bankCount} Verified Accounts</span>
                  <span className="text-emerald-500 font-black">→ Open Desk</span>
                </p>
              </CardContent>
            </Card>

            {/* 2. Counter Cash in Hand */}
            <Card className="rounded-3xl border-amber-200/80 bg-gradient-to-br from-amber-50/70 to-white shadow-sm">
              <CardContent className="p-4 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-wider text-amber-800">
                    Cash in Hand (ਰੋਕੜ)
                  </span>
                  <div className="h-7 w-7 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
                    <Coins className="h-3.5 w-3.5" />
                  </div>
                </div>
                <h3 className="text-xl md:text-2xl font-black text-slate-900 font-mono">
                  {inr(bankAndCashStats.cashBalance)}
                </h3>
                <p className="text-[10px] font-bold text-amber-700">
                  Counter Cash Balance
                </p>
              </CardContent>
            </Card>

            {/* 3. Day Book Turnover */}
            <Card
              onClick={() => setActiveTab('day_book')}
              className="rounded-3xl border-blue-200/80 bg-gradient-to-br from-blue-50/70 to-white shadow-sm hover:shadow-md transition-all cursor-pointer group"
            >
              <CardContent className="p-4 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-wider text-blue-800">
                    Day Book Turnover
                  </span>
                  <div className="h-7 w-7 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center group-hover:scale-110 transition-transform">
                    <Calendar className="h-3.5 w-3.5" />
                  </div>
                </div>
                <h3 className="text-xl md:text-2xl font-black text-slate-900 font-mono">
                  {bankAndCashStats.totalDayBookCount} Vouchers
                </h3>
                <p className="text-[10px] font-bold text-blue-700">
                  Today: {bankAndCashStats.todayVouchersCount} New Entries
                </p>
              </CardContent>
            </Card>

            {/* 4. Double-Entry Equilibrium */}
            <Card
              onClick={() => setActiveTab('reports_audit')}
              className="rounded-3xl border-purple-200/80 bg-gradient-to-br from-purple-50/70 to-white shadow-sm hover:shadow-md transition-all cursor-pointer group"
            >
              <CardContent className="p-4 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-wider text-purple-800">
                    Double-Entry Trail
                  </span>
                  <div className="h-7 w-7 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center group-hover:scale-110 transition-transform">
                    <Scale className="h-3.5 w-3.5" />
                  </div>
                </div>
                <h3 className="text-xl md:text-2xl font-black text-slate-900 font-mono">
                  {health.balanced ? 'Balanced 🟢' : 'Audit Check ⚖️'}
                </h3>
                <p className="text-[10px] font-bold text-purple-700 truncate">
                  Dr: {inr(health.debit)}
                </p>
              </CardContent>
            </Card>

            {/* 5. Master Accounts Heads */}
            <Card
              onClick={() => setActiveTab('chart_of_accounts')}
              className="rounded-3xl border-slate-200/80 bg-gradient-to-br from-slate-50 to-white shadow-sm hover:shadow-md transition-all cursor-pointer group col-span-2 lg:col-span-1"
            >
              <CardContent className="p-4 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-700">
                    Master Accounts
                  </span>
                  <div className="h-7 w-7 rounded-xl bg-slate-100 text-slate-800 flex items-center justify-center group-hover:scale-110 transition-transform">
                    <Building2 className="h-3.5 w-3.5" />
                  </div>
                </div>
                <h3 className="text-xl md:text-2xl font-black text-slate-900 font-mono">
                  {accounts.length} Heads
                </h3>
                <p className="text-[10px] font-bold text-slate-600">
                  Chart of Accounts Tree
                </p>
              </CardContent>
            </Card>
          </div>

                    {/* FEATURED: CENTRAL ACCOUNTING MODULE (15 SLIDES COMMAND BANNER) */}
          <div className="relative overflow-hidden rounded-3xl border border-indigo-200/90 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 p-6 md:p-8 text-white shadow-xl">
            <div className="absolute -top-12 -right-12 w-80 h-80 bg-indigo-500/20 rounded-full blur-3xl pointer-events-none" />
            <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
              <div className="space-y-3 max-w-3xl">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge className="bg-indigo-500 text-white font-black text-[11px] px-3 py-1 shadow-sm">
                    Master ERP Accounting
                  </Badge>
                  <Badge variant="outline" className="border-indigo-400/40 bg-indigo-400/10 text-indigo-300 text-[11px] font-bold">
                    15 Synchronized Financial Workspaces
                  </Badge>
                  <Badge variant="outline" className="border-emerald-400/40 bg-emerald-400/10 text-emerald-300 text-[11px] font-bold">
                    Double-Entry Auto Posting
                  </Badge>
                </div>
                <div>
                  <h2 className="text-xl md:text-3xl font-black text-white flex items-center gap-2.5">
                    <Layers className="h-6 w-6 text-indigo-400" />
                    <span>Integrated Accounting & Financial Management Centre</span>
                  </h2>
                  <p className="text-xs md:text-sm text-indigo-200/90 mt-1 leading-relaxed">
                    Complete institutional accounting engine spanning all 15 operational slides: Financial Overview, Chart of Accounts, Income Management, Expense Management, Fee Integration, Bill Management, Advance Management, Purchase Management, Salary & Payroll, Bank & Cash, Reconciliation & BRS, Journal & Ledger, General Ledger, Financial Reports, and Audit & Compliance.
                  </p>
                </div>
                {/* 15 Slides Quick Navigation Pills (Filtered by user preferences) */}
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  {[
                    { id: '01', label: '1. Overview', tab: 'financial_centre' },
                    { id: '02', label: '2. Chart of Accounts', tab: 'chart_of_accounts' },
                    { id: '03', label: '3. Income', tab: 'financial_centre' },
                    { id: '04', label: '4. Expenses', tab: 'day_book' },
                    { id: '05', label: '5. Fees', tab: 'financial_centre' },
                    { id: '06', label: '6. Bills', tab: 'financial_centre' },
                    { id: '07', label: '7. Advances', tab: 'financial_centre' },
                    { id: '08', label: '8. Purchases', tab: 'financial_centre' },
                    { id: '09', label: '9. Salary', tab: 'financial_centre' },
                    { id: '10', label: '10. Bank & Cash', tab: 'bank_accounts' },
                    { id: '11', label: '11. BRS & Reconciliation', tab: 'tally_reconciliation' },
                    { id: '12', label: '12. Journal Vouchers', tab: 'vouchers' },
                    { id: '13', label: '13. General Ledger', tab: 'reports_audit' },
                    { id: '14', label: '14. Reports & Statements', tab: 'reports_audit' },
                    { id: '15', label: '15. Audit & Compliance', tab: 'financial_centre' },
                  ]
                    .filter((s) => !disabledSlideIds.includes(s.id))
                    .map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setActiveTab(s.tab as AccountsActiveTab)}
                        className="px-2.5 py-1 rounded-xl bg-white/10 hover:bg-white/20 text-indigo-200 hover:text-white text-[10px] font-bold transition-all border border-white/5"
                      >
                        {s.label}
                      </button>
                    ))}
                  {disabledSlideIds.length > 0 && (
                    <span className="text-[10px] text-amber-300 font-bold px-2 py-0.5 rounded-lg bg-amber-500/20 border border-amber-400/30">
                      {15 - disabledSlideIds.length}/15 Active
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row lg:flex-col gap-3 shrink-0">
                <Button
                  onClick={() => setActiveTab('financial_centre')}
                  className="h-11 px-6 rounded-2xl bg-indigo-500 hover:bg-indigo-400 text-white font-black text-xs uppercase tracking-wider shadow-lg shadow-indigo-500/30 flex items-center justify-center gap-2 transition-transform hover:scale-105"
                >
                  <Layers className="h-4 w-4" />
                  <span>Launch Accounting Module</span>
                  <ArrowRight className="h-4 w-4" />
                </Button>
                <Link href="/dashboard/accounts/reports">
                  <Button
                    variant="outline"
                    className="w-full h-10 rounded-2xl border-indigo-400/40 text-indigo-200 hover:text-white hover:bg-white/10 font-bold text-xs"
                  >
                    <BarChart3 className="mr-1.5 h-3.5 w-3.5" />
                    <span>Statutory Reports & Audit</span>
                  </Button>
                </Link>
              </div>
            </div>
          </div>

          {/* B. ACCOUNTING EVENT LOG - RECENT COMPUTERIZED / AUTOMATED WORK DONE BY SYSTEM */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                  <Cpu className="h-4 w-4 text-primary" />
                  <span>Automated Accounting Event Log & System Audits</span>
                </h3>
                <p className="text-xs text-muted-foreground font-medium">
                  Continuous verified audit trail of all background computerized tasks: fee journals, payroll accruals, and auto-balancing.
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setActiveTab('event_log')}
                className="h-8 rounded-xl font-bold text-xs gap-1.5"
              >
                <span>Open Full Sentinel Log</span>
                <ArrowRight className="h-3 w-3" />
              </Button>
            </div>
            <AccountingEventLogView />
          </div>

          {/* C. TODAY'S RECENT ACTIVITY & DAY BOOK TRANSACTIONS FEED */}
          <Card className="rounded-3xl border border-slate-200 bg-white shadow-sm overflow-hidden">
            <CardHeader className="py-4 px-6 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/60">
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-2xl bg-amber-500 text-white flex items-center justify-center font-black shadow-sm">
                  <Calendar className="h-4 w-4" />
                </div>
                <div>
                  <CardTitle className="text-sm font-black text-slate-900">
                    Day Book Recent Financial Activity
                  </CardTitle>
                  <CardDescription className="text-xs text-slate-500 mt-0.5">
                    Live feed of recent cash, bank and journal transactions recorded in institutional day book.
                  </CardDescription>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setActiveTab('day_book')}
                  className="h-8 px-3 rounded-xl text-xs font-bold border-slate-200"
                >
                  View All ({bankAndCashStats.totalDayBookCount})
                </Button>
                <Link href="/dashboard/accounts/day-book">
                  <Button
                    size="sm"
                    className="h-8 px-3 rounded-xl text-xs font-bold bg-orange-600 hover:bg-orange-500 text-white shadow-xs flex items-center gap-1"
                  >
                    <span>Full Register & PDF</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Button>
                </Link>
              </div>
            </CardHeader>

            <CardContent className="p-4 space-y-4">
              {/* Filter & Search Bar */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="relative w-full sm:w-72">
                  <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                  <Input
                    placeholder="Search by voucher #, description..."
                    value={transactionSearch}
                    onChange={(e) => setTransactionSearch(e.target.value)}
                    className="pl-8 text-xs h-8 rounded-xl border-slate-200"
                  />
                </div>

                <div className="flex items-center gap-1 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
                  {(['ALL', 'Cash', 'Bank Transfer', 'Cheque', 'UPI'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setTransactionModeFilter(mode)}
                      className={`px-3 py-1 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all shrink-0 ${transactionModeFilter === mode
                          ? 'bg-slate-900 text-white shadow-xs'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>

              {/* Transactions Table */}
              <div className="rounded-2xl border border-slate-200 overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-slate-100/80 font-black uppercase text-[10px] text-slate-700">
                    <tr>
                      <th className="p-3 text-left">Date / Time</th>
                      <th className="p-3 text-left">Voucher #</th>
                      <th className="p-3 text-left">Type</th>
                      <th className="p-3 text-left">Particulars</th>
                      <th className="p-3 text-center">Payment Mode</th>
                      <th className="p-3 text-right">Amount (₹)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredDayBook.slice(0, 8).map((entry) => (
                      <tr key={entry.id} className="hover:bg-slate-50 transition-colors">
                        <td className="p-3 font-mono text-slate-600">{entry.date}</td>
                        <td className="p-3 font-mono font-bold text-slate-900">{entry.voucherNumber}</td>
                        <td className="p-3">
                          <Badge
                            variant="outline"
                            className={`text-[10px] font-bold ${entry.voucherType === 'Receipt' ? 'bg-emerald-50 text-emerald-800 border-emerald-200' :
                                entry.voucherType === 'Payment' ? 'bg-rose-50 text-rose-800 border-rose-200' :
                                  'bg-blue-50 text-blue-800 border-blue-200'
                              }`}
                          >
                            {entry.voucherType}
                          </Badge>
                        </td>
                        <td className="p-3 font-medium text-slate-800 truncate max-w-xs">{entry.particulars}</td>
                        <td className="p-3 text-center">
                          <Badge variant="secondary" className="text-[10px] font-medium">
                            {entry.paymentMode}
                          </Badge>
                        </td>
                        <td className="p-3 text-right font-mono font-black text-slate-900">
                          {inr(entry.amount)}
                        </td>
                      </tr>
                    ))}
                    {filteredDayBook.length === 0 && (
                      <tr>
                        <td colSpan={6} className="p-8 text-center text-slate-400 font-medium">
                          No transactions match the selected filter.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 2: BANK & CASH ACCOUNTS DESK */}
      {activeTab === 'bank_accounts' && (
        <div className="space-y-6 animate-in fade-in zoom-in-95 duration-300" id="bank-accounts-desk">
          <Card className="rounded-3xl border-emerald-200 bg-gradient-to-r from-emerald-50/60 via-teal-50/40 to-white shadow-sm overflow-hidden">
            <CardHeader className="py-4 px-6 border-b border-emerald-200/60 bg-emerald-100/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-2xl bg-emerald-600 text-white flex items-center justify-center font-black shadow-md">
                  <Landmark className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <CardTitle className="text-base font-black text-slate-900">
                      Institutional Bank & Fee Collection Accounts Desk
                    </CardTitle>
                    <Badge className="bg-emerald-600 text-white text-[10px] font-black uppercase">
                      Live Gateway
                    </Badge>
                  </div>
                  <CardDescription className="text-xs text-slate-600 mt-0.5">
                    Configure institutional operational bank accounts, upload bank statements to auto-fetch account & IFSC details, and enter UPI ID for zero-fee fee collections.
                  </CardDescription>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setActiveTab('brs')}
                  className="h-9 px-3 rounded-xl text-xs font-bold border-emerald-300 bg-white hover:bg-emerald-50 text-emerald-900 shadow-xs flex items-center gap-1.5"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Open BRS</span>
                </Button>
                <Button
                  size="sm"
                  onClick={() => setActiveTab('day_book')}
                  className="h-9 px-3 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-xs flex items-center gap-1.5"
                >
                  <Calendar className="h-3.5 w-3.5" />
                  <span>Contra Transfers</span>
                </Button>
              </div>
            </CardHeader>
          </Card>

          {/* Authoritative CoupiBankAccountsManager */}
          <CoupiBankAccountsManager branchId={currentBranchId || currentUserProfile?.branchId} />
        </div>
      )}

      {/* TAB 3: DAY BOOK & CASH BOOK REGISTER */}
      {activeTab === 'day_book' && (
        <div className="space-y-6 animate-in fade-in zoom-in-95 duration-300">
          <Card className="rounded-3xl border-slate-200 bg-white shadow-sm overflow-hidden">
            <CardHeader className="py-4 px-6 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/80">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-2xl bg-amber-500 text-white flex items-center justify-center font-black shadow-md">
                  <Calendar className="h-5 w-5" />
                </div>
                <div>
                  <CardTitle className="text-base font-black text-slate-900 flex items-center gap-2">
                    <span>Day Book & Cash Book Register</span>
                    <Badge variant="outline" className="text-[10px] font-bold">
                      {bankAndCashStats.totalDayBookCount} Entries
                    </Badge>
                  </CardTitle>
                  <CardDescription className="text-xs text-slate-600 mt-0.5">
                    Complete date-wise cash & bank inflows, outflows, contra transfers, and voucher receipts.
                  </CardDescription>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Link href="/dashboard/accounts/day-book">
                  <Button className="h-9 px-4 rounded-xl text-xs font-black uppercase tracking-wider bg-orange-600 hover:bg-orange-500 text-white shadow-md flex items-center gap-1.5">
                    <span>Open Full Date-to-Date Register</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </Link>
              </div>
            </CardHeader>

            <CardContent className="p-4 space-y-4">
              <div className="rounded-2xl border border-slate-200 overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-slate-100 font-black uppercase text-[10px] text-slate-700">
                    <tr>
                      <th className="p-3 text-left">Date</th>
                      <th className="p-3 text-left">Voucher #</th>
                      <th className="p-3 text-left">Type</th>
                      <th className="p-3 text-left">Particulars</th>
                      <th className="p-3 text-center">Mode</th>
                      <th className="p-3 text-right">Amount (₹)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {dayBook.slice(0, 20).map((entry) => (
                      <tr key={entry.id} className="hover:bg-slate-50">
                        <td className="p-3 font-mono text-slate-600">{entry.date}</td>
                        <td className="p-3 font-mono font-bold text-slate-900">{entry.voucherNumber}</td>
                        <td className="p-3">
                          <Badge
                            variant="outline"
                            className={`text-[10px] font-bold ${entry.voucherType === 'Receipt' ? 'bg-emerald-50 text-emerald-800 border-emerald-200' :
                                entry.voucherType === 'Payment' ? 'bg-rose-50 text-rose-800 border-rose-200' :
                                  'bg-blue-50 text-blue-800 border-blue-200'
                              }`}
                          >
                            {entry.voucherType}
                          </Badge>
                        </td>
                        <td className="p-3 font-medium text-slate-800 truncate max-w-xs">{entry.particulars}</td>
                        <td className="p-3 text-center">
                          <Badge variant="secondary" className="text-[10px]">
                            {entry.paymentMode}
                          </Badge>
                        </td>
                        <td className="p-3 text-right font-mono font-black text-slate-900">
                          {inr(entry.amount)}
                        </td>
                      </tr>
                    ))}
                    {dayBook.length === 0 && (
                      <tr>
                        <td colSpan={6} className="p-8 text-center text-muted-foreground font-bold">
                          No Day Book entries recorded yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 4: JOURNAL VOUCHERS */}
      {activeTab === 'vouchers' && (
        <div className="space-y-6 animate-in fade-in zoom-in-95 duration-300">
          <Card className="rounded-3xl border-slate-200 bg-white shadow-sm overflow-hidden">
            <CardHeader className="py-4 px-6 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/80">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-2xl bg-blue-600 text-white flex items-center justify-center font-black shadow-md">
                  <FileCheck2 className="h-5 w-5" />
                </div>
                <div>
                  <CardTitle className="text-base font-black text-slate-900 flex items-center gap-2">
                    <span>Journal Vouchers & Postings</span>
                    <Badge variant="outline" className="text-[10px] font-bold">
                      {vouchers.length + serverJournals.length} Vouchers
                    </Badge>
                  </CardTitle>
                  <CardDescription className="text-xs text-slate-600 mt-0.5">
                    Double-entry verified debit/credit journal vouchers, approvals, and balance validations.
                  </CardDescription>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const mutableVouchers = vouchers.filter(v => !String(v.id).startsWith('server-jv:'));
                    if (mutableVouchers.length === 0) {
                      toast({ title: 'No Local Vouchers', description: 'No local journal vouchers to lock.' });
                      return;
                    }
                    const updated = vouchers.map(v => String(v.id).startsWith('server-jv:') ? v : { ...v, isLocked: true, lockedAt: new Date().toISOString() });
                    saveStoredJournalVouchers(updated);
                    setVouchers(updated);
                    toast({ title: 'All Vouchers Locked 🔒', description: `Locked ${mutableVouchers.length} local vouchers against modification.` });
                  }}
                  className="h-9 px-3 rounded-xl text-xs font-bold border-amber-300 text-amber-800 bg-amber-50 hover:bg-amber-100 flex items-center gap-1.5"
                >
                  <Lock className="h-3.5 w-3.5" />
                  <span>Lock All</span>
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const updated = vouchers.map(v => String(v.id).startsWith('server-jv:') ? v : { ...v, isLocked: false, lockedAt: undefined, lockedBy: undefined });
                    saveStoredJournalVouchers(updated);
                    setVouchers(updated);
                    toast({ title: 'All Vouchers Unlocked 🔓', description: 'All editable journal vouchers have been unlocked.' });
                  }}
                  className="h-9 px-3 rounded-xl text-xs font-bold border-slate-300 text-slate-700 bg-white hover:bg-slate-100 flex items-center gap-1.5"
                >
                  <Unlock className="h-3.5 w-3.5" />
                  <span>Unlock All</span>
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const deletable = vouchers.filter(v => !String(v.id).startsWith('server-jv:') && !v.isLocked);
                    const lockedCount = vouchers.filter(v => !String(v.id).startsWith('server-jv:') && v.isLocked).length;
                    if (deletable.length === 0) {
                      toast({
                        variant: 'destructive',
                        title: 'Cannot Delete',
                        description: lockedCount > 0 ? `All ${lockedCount} vouchers are locked. Unlock them first.` : 'No editable journal vouchers to delete.',
                      });
                      return;
                    }
                    if (!confirm(`Delete ${deletable.length} unlocked journal vouchers? ${lockedCount > 0 ? `(${lockedCount} locked vouchers will remain safely preserved).` : ''}`)) {
                      return;
                    }
                    const remaining = vouchers.filter(v => String(v.id).startsWith('server-jv:') || v.isLocked);
                    saveStoredJournalVouchers(remaining);
                    setVouchers(remaining);
                    toast({ title: 'Vouchers Deleted', description: `Successfully deleted ${deletable.length} unlocked voucher(s).` });
                  }}
                  className="h-9 px-3 rounded-xl text-xs font-bold border-rose-200 text-rose-700 bg-rose-50 hover:bg-rose-100 flex items-center gap-1.5"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete All (Unlocked)</span>
                </Button>

                <Link href="/dashboard/accounts/journal-vouchers">
                  <Button className="h-9 px-4 rounded-xl text-xs font-black uppercase tracking-wider bg-blue-600 hover:bg-blue-500 text-white shadow-md flex items-center gap-1.5">
                    <Plus className="h-4 w-4" />
                    <span>Create / Manage Vouchers</span>
                  </Button>
                </Link>
              </div>
            </CardHeader>

            <CardContent className="p-4">
              <div className="rounded-2xl border border-slate-200 overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-slate-100 font-black uppercase text-[10px] text-slate-700">
                    <tr>
                      <th className="p-3 text-left">Date</th>
                      <th className="p-3 text-left">Voucher #</th>
                      <th className="p-3 text-left">Narration</th>
                      <th className="p-3 text-left">Status</th>
                      <th className="p-3 text-right">Debit (₹)</th>
                      <th className="p-3 text-right">Credit (₹)</th>
                      <th className="p-3 text-center w-28">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {/* Server journals */}
                    {serverJournals.slice(0, 10).map((j) => (
                      <tr key={j.id} className="hover:bg-slate-50">
                        <td className="p-3 font-mono text-slate-600">{j.accountingDate}</td>
                        <td className="p-3 font-mono font-bold text-slate-900">{j.id.slice(0, 10)}</td>
                        <td className="p-3 font-medium text-slate-800 truncate max-w-sm">{j.narration}</td>
                        <td className="p-3">
                          <Badge className="bg-emerald-100 text-emerald-800 border-none text-[10px]">
                            Posted 🟢
                          </Badge>
                        </td>
                        <td className="p-3 text-right font-mono font-bold text-slate-900">{inr(j.totalDebit)}</td>
                        <td className="p-3 text-right font-mono font-bold text-slate-900">{inr(j.totalCredit)}</td>
                        <td className="p-3 text-center">
                          <Badge variant="outline" className="text-[10px] bg-slate-50 text-slate-500 border-slate-200">
                            Server Sync
                          </Badge>
                        </td>
                      </tr>
                    ))}
                    {/* Local vouchers */}
                    {vouchers.map((v) => (
                      <tr key={v.id} className="hover:bg-slate-50">
                        <td className="p-3 font-mono text-slate-600">{v.date}</td>
                        <td className="p-3 font-mono font-bold text-slate-900 flex items-center gap-1.5">
                          {v.voucherNumber}
                          {v.isLocked && <Lock className="h-3 w-3 text-amber-600" title="Locked" />}
                        </td>
                        <td className="p-3 font-medium text-slate-800 truncate max-w-sm">{v.narration}</td>
                        <td className="p-3">
                          <div className="flex items-center gap-1">
                            <Badge variant="outline" className="text-[10px]">
                              {v.status || 'Posted'}
                            </Badge>
                            {v.isLocked && (
                              <Badge className="bg-amber-100 text-amber-800 border-none text-[9px] font-bold">
                                Locked 🔒
                              </Badge>
                            )}
                          </div>
                        </td>
                        <td className="p-3 text-right font-mono font-bold text-slate-900">{inr(v.totalDebit)}</td>
                        <td className="p-3 text-right font-mono font-bold text-slate-900">{inr(v.totalCredit)}</td>
                        <td className="p-3 text-center">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                const updated = vouchers.map(item => item.id === v.id ? { ...item, isLocked: !v.isLocked, lockedAt: !v.isLocked ? new Date().toISOString() : undefined } : item);
                                saveStoredJournalVouchers(updated);
                                setVouchers(updated);
                                toast({
                                  title: !v.isLocked ? 'Voucher Locked 🔒' : 'Voucher Unlocked 🔓',
                                  description: `Voucher ${v.voucherNumber} has been ${!v.isLocked ? 'locked' : 'unlocked'}.`,
                                });
                              }}
                              className={`p-1.5 rounded-lg transition-colors ${v.isLocked ? 'text-amber-700 hover:bg-amber-100' : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'}`}
                              title={v.isLocked ? 'Unlock voucher' : 'Lock voucher'}
                            >
                              {v.isLocked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (v.isLocked) {
                                  toast({
                                    variant: 'destructive',
                                    title: 'Voucher Locked',
                                    description: 'This voucher is locked. Unlock it before deleting.',
                                  });
                                  return;
                                }
                                if (!confirm(`Delete journal voucher ${v.voucherNumber}?`)) return;
                                const updated = vouchers.filter(item => item.id !== v.id);
                                saveStoredJournalVouchers(updated);
                                setVouchers(updated);
                                toast({
                                  title: 'Voucher Deleted',
                                  description: `Voucher ${v.voucherNumber} removed.`,
                                });
                              }}
                              disabled={v.isLocked}
                              className={`p-1.5 rounded-lg transition-colors ${v.isLocked ? 'text-slate-300 cursor-not-allowed' : 'text-rose-600 hover:text-rose-700 hover:bg-rose-50'}`}
                              title="Delete voucher"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {serverJournals.length === 0 && vouchers.length === 0 && (
                      <tr>
                        <td colSpan={7} className="p-8 text-center text-muted-foreground font-bold">
                          No journal vouchers recorded yet. Click &apos;Create / Manage Vouchers&apos; to begin.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 5: CHART OF ACCOUNTS */}
      {activeTab === 'chart_of_accounts' && (
        <div className="space-y-6 animate-in fade-in zoom-in-95 duration-300">
          <Card className="rounded-3xl border-slate-200 bg-white shadow-sm overflow-hidden">
            <CardHeader className="py-4 px-6 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/80">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-2xl bg-amber-600 text-white flex items-center justify-center font-black shadow-md">
                  <BookOpen className="h-5 w-5" />
                </div>
                <div>
                  <CardTitle className="text-base font-black text-slate-900 flex items-center gap-2">
                    <span>Chart of Accounts Master Hierarchy</span>
                    <Badge variant="outline" className="text-[10px] font-bold">
                      {accounts.length} Heads
                    </Badge>
                  </CardTitle>
                  <CardDescription className="text-xs text-slate-600 mt-0.5">
                    Complete list of general ledger heads, account codes, and Dr/Cr balances.
                  </CardDescription>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setChartSubView('tree')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition-all ${
                      chartSubView === 'tree' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    COA Tree
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartSubView('mapping')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition-all ${
                      chartSubView === 'mapping' ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    ERP / Tally Mapping
                  </button>
                </div>

                <Link href="/dashboard/accounts/chart-of-accounts">
                  <Button className="h-9 px-4 rounded-xl text-xs font-black uppercase tracking-wider bg-orange-600 hover:bg-orange-500 text-white shadow-md flex items-center gap-1.5">
                    <span>Open Tree View & Add Heads</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </Link>
              </div>
            </CardHeader>

            {chartSubView === 'mapping' ? (
              <div className="p-4">
                <AccountMappingMatrix />
              </div>
            ) : (
              <CardContent className="p-4 space-y-4">
                {/* Category Pills & Search */}
                <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
                  <div className="relative w-full sm:w-72">
                    <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                    <Input
                      placeholder="Search account code or name..."
                      value={accountSearchQuery}
                      onChange={(e) => setAccountSearchQuery(e.target.value)}
                      className="pl-8 text-xs h-8 rounded-xl border-slate-200"
                    />
                  </div>

                  <div className="flex items-center gap-1 overflow-x-auto w-full sm:w-auto">
                    {['ALL', 'Asset', 'Liability', 'Income', 'Expense'].map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setAccountCategoryFilter(cat)}
                        className={`px-3 py-1 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all ${accountCategoryFilter === cat
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 overflow-hidden">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-100 font-black uppercase text-[10px] text-slate-700">
                      <tr>
                        <th className="p-3 text-left">Code</th>
                        <th className="p-3 text-left">Account Head</th>
                        <th className="p-3 text-left">Category</th>
                        <th className="p-3 text-left">Sub-Category</th>
                        <th className="p-3 text-right">Balance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {filteredAccounts.slice(0, 25).map((a) => (
                        <tr key={a.id} className="hover:bg-slate-50">
                          <td className="p-3 font-mono font-bold text-slate-700">{a.code}</td>
                          <td className="p-3 font-bold text-slate-900">{a.name}</td>
                          <td className="p-3">
                            <Badge
                              variant="outline"
                              className={`text-[10px] ${a.category === 'Asset' ? 'bg-blue-50 text-blue-800' :
                                  a.category === 'Liability' ? 'bg-amber-50 text-amber-800' :
                                    a.category === 'Income' ? 'bg-emerald-50 text-emerald-800' :
                                      'bg-rose-50 text-rose-800'
                                }`}
                            >
                              {a.category}
                            </Badge>
                          </td>
                          <td className="p-3 text-slate-600">{a.subCategory || '-'}</td>
                          <td className="p-3 text-right font-mono font-black text-slate-900">
                            {inr(a.currentBalance || a.openingBalance || 0)} {a.balanceType}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            )}
          </Card>
        </div>
      )}

      {/* TAB 6: TALLY IMPORT & SYNC — one stepped workflow */}
      {activeTab === 'tally_reconciliation' && (
        <div className="space-y-6 animate-in fade-in zoom-in-95 duration-300">
          <Card className="border-slate-200 shadow-sm">
            <CardContent className="p-3">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                  { step: 1 as const, label: 'Connect & Sync', hint: 'TallyPrime live gateway' },
                  { step: 2 as const, label: 'Import Data', hint: 'XML, Excel or backup' },
                  { step: 3 as const, label: 'Reconcile & Map', hint: 'Ledgers, mapping, exceptions' },
                  { step: 4 as const, label: 'Review Batches', hint: 'History and rollback' },
                ].map(item => (
                  <button
                    key={item.step}
                    type="button"
                    onClick={() => setTallyFlowStep(item.step)}
                    className={`rounded-xl border p-3 text-left transition-all ${
                      tallyFlowStep === item.step
                        ? 'border-orange-400 bg-orange-50 shadow-sm'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <span className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-black ${
                      tallyFlowStep > item.step
                        ? 'bg-emerald-600 text-white'
                        : tallyFlowStep === item.step
                          ? 'bg-orange-600 text-white'
                          : 'bg-slate-100 text-slate-500'
                    }`}>{tallyFlowStep > item.step ? '✓' : item.step}</span>
                    <span className="mt-2 block text-xs font-black text-slate-900">{item.label}</span>
                    <span className="block text-[10px] font-semibold text-slate-500">{item.hint}</span>
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>

          {tallyFlowStep === 1 && <TallyLiveGatewayTab />}

          {tallyFlowStep === 2 && (
            <div className="space-y-6">
              <Card className="border-orange-200 shadow-sm">
                <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-sm font-bold text-slate-900">Guided 5-step Tally import</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Upload a Tally XML export, Excel day book or backup, map ledgers, validate balances and post the batch.
                    </p>
                  </div>
                  <Link href="/dashboard/accounts/tally-integration">
                    <Button className="h-10 rounded-xl bg-orange-600 px-5 text-xs font-black uppercase tracking-wider text-white hover:bg-orange-500">
                      <FileSpreadsheet className="mr-2 h-4 w-4" /> Open Import Centre
                    </Button>
                  </Link>
                </CardContent>
              </Card>
              <Card className="border-slate-200 shadow-sm">
                <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-sm font-bold">ERP / Tally data intake</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {tallyImportsEnabled
                        ? 'ERP batches can be imported into Account Management.'
                        : 'Incoming ERP batches are paused. Existing accounting records are unchanged.'}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={`text-xs font-bold ${tallyImportsEnabled ? 'text-emerald-700' : 'text-amber-700'}`}>
                      {tallyImportsEnabled ? 'Imports on' : 'Imports paused'}
                    </span>
                    <Switch
                      checked={tallyImportsEnabled}
                      aria-label="Allow ERP and Tally data imports into Account Management"
                      onCheckedChange={(enabled) => {
                        setTallyAccountingImportEnabled(enabled);
                        setTallyImportsEnabled(enabled);
                        toast({
                          title: enabled ? 'ERP imports enabled' : 'ERP imports paused',
                          description: enabled
                            ? 'New Tally batches can be imported into Account Management.'
                            : 'New Tally batches cannot be posted into Account Management until imports are re-enabled.',
                        });
                      }}
                    />
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          {tallyFlowStep === 3 && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center gap-2 p-1.5 bg-slate-100 rounded-2xl w-fit">
                <button
                  type="button"
                  onClick={() => setReconciliationSubtab('reconciliation_centre')}
                  className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${reconciliationSubtab === 'reconciliation_centre'
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                    }`}
                >
                  Reconciliation Centre
                </button>
                <button
                  type="button"
                  onClick={() => setReconciliationSubtab('connectors')}
                  className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${reconciliationSubtab === 'connectors'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                    }`}
                >
                  ERP / Tally Connectors
                </button>
                <button
                  type="button"
                  onClick={() => setReconciliationSubtab('mapping')}
                  className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${reconciliationSubtab === 'mapping'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                    }`}
                >
                  COA Mapping Matrix
                </button>
                <button
                  type="button"
                  onClick={() => setReconciliationSubtab('exceptions')}
                  className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${reconciliationSubtab === 'exceptions'
                      ? 'bg-rose-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                    }`}
                >
                  Exception Quarantine
                </button>
              </div>

              {reconciliationSubtab === 'reconciliation_centre' && (
                <FinancialReconciliationCentre />
              )}

              {reconciliationSubtab === 'connectors' && (
                <ErpTallyConnectorWizard />
              )}

              {reconciliationSubtab === 'mapping' && (
                <AccountMappingMatrix />
              )}

              {reconciliationSubtab === 'exceptions' && (
                <CentralExceptionControlDesk />
              )}
            </div>
          )}

          {tallyFlowStep === 4 && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-center">
                  <span className="text-[10px] font-black uppercase text-muted-foreground">Batches</span>
                  <p className="mt-1 text-2xl font-black font-mono text-slate-900">{tallyBatches.length}</p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-center">
                  <span className="text-[10px] font-black uppercase text-muted-foreground">Active</span>
                  <p className="mt-1 text-2xl font-black font-mono text-emerald-700">{tallyBatches.filter(batch => batch.status === 'Active').length}</p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-center">
                  <span className="text-[10px] font-black uppercase text-muted-foreground">Imported Vouchers</span>
                  <p className="mt-1 text-2xl font-black font-mono text-slate-900">{tallyBatches.reduce((sum, batch) => sum + (Number(batch.totalVouchersCount) || 0), 0)}</p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-center">
                  <span className="text-[10px] font-black uppercase text-muted-foreground">Rolled Back</span>
                  <p className="mt-1 text-2xl font-black font-mono text-rose-700">{tallyBatches.filter(batch => batch.status === 'Rolled Back').length}</p>
                </div>
              </div>

              <Card className="border-slate-200 shadow-sm">
                <CardHeader className="px-5 py-3">
                  <CardTitle className="text-sm font-black">Imported Tally batches</CardTitle>
                  <CardDescription className="text-xs">Review what was posted, then roll back a batch in the full importer history if needed.</CardDescription>
                </CardHeader>
                <CardContent className="p-0">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
                        <tr>
                          <th className="p-3">Source File</th>
                          <th className="p-3">Imported</th>
                          <th className="p-3">Company</th>
                          <th className="p-3">FY</th>
                          <th className="p-3 text-right">Vouchers</th>
                          <th className="p-3">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {tallyBatches.length ? tallyBatches.map(batch => (
                          <tr key={batch.id} className="border-t border-slate-100">
                            <td className="p-3 font-semibold">{batch.sourceFileName || batch.fileName || 'Tally batch'}</td>
                            <td className="p-3">{batch.importedAt ? new Date(batch.importedAt).toLocaleDateString('en-IN') : '—'}</td>
                            <td className="p-3">{batch.sourceCompany || '—'}</td>
                            <td className="p-3">{batch.financialYear || '—'}</td>
                            <td className="p-3 text-right font-mono">{batch.totalVouchersCount || 0}</td>
                            <td className="p-3">
                              <Badge variant="outline" className={batch.status === 'Active' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-slate-200 bg-slate-50 text-slate-500'}>
                                {batch.status}
                              </Badge>
                            </td>
                          </tr>
                        )) : (
                          <tr>
                            <td colSpan={6} className="p-6 text-center text-muted-foreground">
                              No Tally batches imported yet. Start with step 1 or 2.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>

              <Link href="/dashboard/accounts/tally-integration">
                <Button variant="outline" className="h-10 rounded-xl text-xs font-black uppercase tracking-wider">
                  <History className="mr-2 h-4 w-4" /> Open import history &amp; rollback
                </Button>
              </Link>
            </div>
          )}
        </div>
      )}

      {/* TAB 7: FINANCIAL MANAGEMENT CENTRE (12 SLIDES) */}
      {activeTab === 'financial_centre' && (
        <div className="animate-in fade-in zoom-in-95 duration-300">
          <FinancialManagementCentre />
        </div>
      )}

      {/* TAB 8: STATUTORY REPORTS & AUDIT TRAIL */}
      {activeTab === 'reports_audit' && (
        <div className="space-y-6 animate-in fade-in zoom-in-95 duration-300">
          {/* Statutory Reports Quick Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs hover:shadow-md transition-all">
              <div className="flex items-center justify-between mb-3">
                <div className="h-10 w-10 rounded-2xl bg-purple-100 text-purple-700 flex items-center justify-center font-black">
                  <Scale className="h-5 w-5" />
                </div>
                <Badge variant="outline" className="text-[10px] font-bold">Statutory</Badge>
              </div>
              <h4 className="text-sm font-black text-slate-900">Trial Balance</h4>
              <p className="text-xs text-slate-500 mt-1">Full debit/credit trial balance matching authentic Tally layout.</p>
              <Link href="/dashboard/accounts/reports" className="mt-4 block">
                <Button size="sm" variant="outline" className="w-full text-xs font-bold rounded-xl">
                  Generate Trial Balance
                </Button>
              </Link>
            </Card>

            <Card className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs hover:shadow-md transition-all">
              <div className="flex items-center justify-between mb-3">
                <div className="h-10 w-10 rounded-2xl bg-rose-100 text-rose-700 flex items-center justify-center font-black">
                  <TrendingUp className="h-5 w-5" />
                </div>
                <Badge variant="outline" className="text-[10px] font-bold">P&L</Badge>
              </div>
              <h4 className="text-sm font-black text-slate-900">Profit & Loss</h4>
              <p className="text-xs text-slate-500 mt-1">Income & Expenditure account with net surplus/deficit.</p>
              <Link href="/dashboard/accounts/income-expenditure" className="mt-4 block">
                <Button size="sm" variant="outline" className="w-full text-xs font-bold rounded-xl">
                  Open Income & Expenditure
                </Button>
              </Link>
            </Card>

            <Card className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs hover:shadow-md transition-all">
              <div className="flex items-center justify-between mb-3">
                <div className="h-10 w-10 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-black">
                  <Building2 className="h-5 w-5" />
                </div>
                <Badge variant="outline" className="text-[10px] font-bold">Balance Sheet</Badge>
              </div>
              <h4 className="text-sm font-black text-slate-900">Balance Sheet</h4>
              <p className="text-xs text-slate-500 mt-1">Liabilities, Capital Fund, and Asset schedules.</p>
              <Link href="/dashboard/accounts/reports" className="mt-4 block">
                <Button size="sm" variant="outline" className="w-full text-xs font-bold rounded-xl">
                  Generate Balance Sheet
                </Button>
              </Link>
            </Card>

            <Card className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs hover:shadow-md transition-all">
              <div className="flex items-center justify-between mb-3">
                <div className="h-10 w-10 rounded-2xl bg-blue-100 text-blue-700 flex items-center justify-center font-black">
                  <BookOpen className="h-5 w-5" />
                </div>
                <Badge variant="outline" className="text-[10px] font-bold">Ledger</Badge>
              </div>
              <h4 className="text-sm font-black text-slate-900">General Ledger</h4>
              <p className="text-xs text-slate-500 mt-1">Account-wise running balance trail and voucher drill-down.</p>
              <Link href="/dashboard/accounts/reports#ledger-statement" className="mt-4 block">
                <Button size="sm" variant="outline" className="w-full text-xs font-bold rounded-xl">
                  Drill Down Ledger
                </Button>
              </Link>
            </Card>
          </div>

          {/* Double-Entry Equilibrium & Audit Card */}
          <Card className="rounded-3xl border-slate-200 bg-white shadow-sm overflow-hidden">
            <CardHeader className="py-4 px-6 border-b border-slate-200 bg-slate-50">
              <CardTitle className="text-base font-black text-slate-900 flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                <span>Double-Entry Equilibrium & Audit Logs</span>
              </CardTitle>
              <CardDescription className="text-xs text-slate-600 mt-0.5">
                Statutory audit verification across posted server journals and posting exceptions.
              </CardDescription>
            </CardHeader>

            <CardContent className="p-6 space-y-4">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-center">
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                  <span className="text-[10px] font-black uppercase text-muted-foreground">Total Debits</span>
                  <p className="text-xl font-black text-emerald-700 font-mono mt-1">{inr(health.debit)}</p>
                </div>
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                  <span className="text-[10px] font-black uppercase text-muted-foreground">Total Credits</span>
                  <p className="text-xl font-black text-rose-700 font-mono mt-1">{inr(health.credit)}</p>
                </div>
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                  <span className="text-[10px] font-black uppercase text-muted-foreground">Dr/Cr Variance</span>
                  <p className="text-xl font-black text-slate-900 font-mono mt-1">{inr(health.difference)}</p>
                </div>
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                  <span className="text-[10px] font-black uppercase text-muted-foreground">Audit Status</span>
                  <p className="text-xl font-black text-emerald-600 mt-1">
                    {health.balanced ? 'Equilibrium 🟢' : 'Imbalance ⚠️'}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB: INCOME MANAGEMENT */}
      {activeTab === 'income' && (
        <div className="space-y-6 animate-in fade-in zoom-in-95 duration-300">
          <IncomeExpenditureStatement />
        </div>
      )}

      {/* TAB: BANK RECONCILIATION STATEMENT (BRS) */}
      {activeTab === 'brs' && (
        <Card className="rounded-3xl border-slate-200 bg-white shadow-sm overflow-hidden animate-in fade-in zoom-in-95 duration-300">
          <CardHeader className="p-6 border-b border-slate-100 bg-slate-50/70">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2 text-lg font-black text-slate-900">
                  <Scale className="h-5 w-5 text-cyan-600" />
                  <span>Bank Reconciliation Statement (BRS)</span>
                </CardTitle>
                <CardDescription className="text-xs text-slate-500 mt-1">
                  Reconcile imported bank statements against Tally and ERP ledger transactions. Auto-match matching amounts and clear pending items.
                </CardDescription>
              </div>
              <Badge variant="outline" className="border-cyan-300 bg-cyan-50 text-cyan-700 font-bold text-xs px-3 py-1">
                Statement ↔ Ledger
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="p-6">
            <BRSClient />
          </CardContent>
        </Card>
      )}

      {/* TAB: CHEQUE REGISTER */}
      {activeTab === 'cheque_register' && (
        <Card className="rounded-3xl border-slate-200 bg-white shadow-sm overflow-hidden animate-in fade-in zoom-in-95 duration-300">
          <CardHeader className="p-6 border-b border-slate-100 bg-slate-50/70">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2 text-lg font-black text-slate-900">
                  <FileText className="h-5 w-5 text-rose-600" />
                  <span>Cheque Register & Inward/Outward Clearing</span>
                </CardTitle>
                <CardDescription className="text-xs text-slate-500 mt-1">
                  Comprehensive audit register tracking issued, deposited, in-clearing, and bounced cheques with cheque leaf serials.
                </CardDescription>
              </div>
              <Badge variant="outline" className="border-rose-300 bg-rose-50 text-rose-700 font-bold text-xs px-3 py-1">
                Cheque Clearance Desk
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="p-6">
            <ChequeRegisterClient />
          </CardContent>
        </Card>
      )}

      {/* TAB: BANK EMAIL CONNECTOR & RECONCILIATION DESK */}
      {activeTab === 'bank_email_connector' && (
        <BankEmailReconciliationDesk />
      )}

      {/* TAB: COMPUTERIZED ACCOUNTING EVENT LOG */}
      {activeTab === 'event_log' && (
        <AccountingEventLogView />
      )}

      {/* TAB: BRANCH AUDIT & ACCOUNTING INACCURACIES INSPECTOR */}
      {activeTab === 'audit' && (
        <div className="space-y-6 animate-in fade-in zoom-in-95 duration-300">
          {/* Header Card */}
          <div className="rounded-3xl border border-rose-200 bg-gradient-to-r from-rose-50 via-white to-orange-50 p-6 shadow-sm">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <Badge className="bg-rose-600 text-white font-black text-[10px] uppercase tracking-widest px-2.5 py-0.5">
                    Branch Audit Sentinel
                  </Badge>
                  <Badge variant="outline" className="border-slate-300 text-slate-700 text-[10px] font-bold">
                    {currentBranchId ? getBranchName(currentBranchId) : 'All Branch Desks'}
                  </Badge>
                </div>
                <h2 className="text-xl md:text-2xl font-black text-slate-900 tracking-tight mt-2 flex items-center gap-2">
                  <ShieldCheck className="h-6 w-6 text-rose-600" />
                  <span>Branch Accounting Inaccuracies & Inspector</span>
                </h2>
                <p className="text-xs text-slate-600 mt-1 max-w-2xl font-medium">
                  Real-time algorithmic forensic inspector detecting posting exceptions, unbalanced server journals, unapproved high-value expenses (≥ ₹5,000), and irregular advances.
                </p>
              </div>

              {/* Status summary pill */}
              <div className="flex items-center gap-3 bg-white px-4 py-3 rounded-2xl border border-slate-200 shadow-xs">
                <div className={`h-3 w-3 rounded-full ${branchInaccuracies.length === 0 ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500 animate-ping'}`} />
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Audit Status</div>
                  <div className="text-sm font-black text-slate-900">
                    {branchInaccuracies.length === 0 ? 'Zero Inaccuracies Detected 🟢' : `${branchInaccuracies.length} Irregularities Flagged ⚠️`}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Quick Metrics */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Card className="rounded-3xl border-slate-200 bg-white p-4 shadow-xs">
              <span className="text-[10px] font-black uppercase text-slate-500">Total Irregularities</span>
              <p className="text-2xl font-black text-rose-600 font-mono mt-1">{branchInaccuracies.length}</p>
              <p className="text-[10px] text-slate-500 mt-1">Requires branch action</p>
            </Card>

            <Card className="rounded-3xl border-slate-200 bg-white p-4 shadow-xs">
              <span className="text-[10px] font-black uppercase text-slate-500">Posting Exceptions</span>
              <p className="text-2xl font-black text-amber-600 font-mono mt-1">
                {branchInaccuracies.filter((i) => i.category === 'Posting Exception').length}
              </p>
              <p className="text-[10px] text-slate-500 mt-1">Blocked journals</p>
            </Card>

            <Card className="rounded-3xl border-slate-200 bg-white p-4 shadow-xs">
              <span className="text-[10px] font-black uppercase text-slate-500">Unbalanced Vouchers</span>
              <p className="text-2xl font-black text-purple-600 font-mono mt-1">
                {branchInaccuracies.filter((i) => i.category === 'Unbalanced Journal').length}
              </p>
              <p className="text-[10px] text-slate-500 mt-1">Debit ≠ Credit</p>
            </Card>

            <Card className="rounded-3xl border-slate-200 bg-white p-4 shadow-xs">
              <span className="text-[10px] font-black uppercase text-slate-500">High-Value Ceilings</span>
              <p className="text-2xl font-black text-indigo-600 font-mono mt-1">
                {branchInaccuracies.filter((i) => i.category === 'Approval Ceiling Breach').length}
              </p>
              <p className="text-[10px] text-slate-500 mt-1">Pending Tier-3 sanction</p>
            </Card>
          </div>

          {/* Search and Table */}
          <Card className="rounded-3xl border-slate-200 bg-white shadow-sm overflow-hidden">
            <CardHeader className="p-5 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <CardTitle className="text-base font-black text-slate-900">
                  Detected Inaccuracies & Discrepancies
                </CardTitle>
                <CardDescription className="text-xs text-slate-500">
                  Every detected anomaly includes automatic provenance and direct notice dispatch capabilities.
                </CardDescription>
              </div>

              <div className="relative w-full md:w-72">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <Input
                  placeholder="Filter discrepancies..."
                  value={inaccuracySearch}
                  onChange={(e) => setInaccuracySearch(e.target.value)}
                  className="pl-9 h-9 rounded-xl text-xs"
                />
              </div>
            </CardHeader>

            <CardContent className="p-0">
              {filteredBranchInaccuracies.length === 0 ? (
                <div className="p-12 text-center">
                  <CheckCircle2 className="h-12 w-12 text-emerald-500 mx-auto mb-3" />
                  <h3 className="text-base font-black text-slate-900">Clean Ledger Health</h3>
                  <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                    No discrepancies, posting exceptions, or unbalanced vouchers found for this branch. The ledger complies with double-entry integrity rules.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 text-[10px] font-black uppercase tracking-wider text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="py-3 px-4">Severity</th>
                        <th className="py-3 px-4">Discrepancy Category</th>
                        <th className="py-3 px-4">Title & Details</th>
                        <th className="py-3 px-4">Source Ref</th>
                        <th className="py-3 px-4">Amount</th>
                        <th className="py-3 px-4 text-right">Corrective Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredBranchInaccuracies.map((item) => (
                        <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3 px-4 whitespace-nowrap">
                            <Badge
                              className={`text-[10px] font-black px-2 py-0.5 ${
                                item.severity === 'Critical'
                                  ? 'bg-rose-600 text-white'
                                  : item.severity === 'High'
                                  ? 'bg-orange-500 text-white'
                                  : 'bg-amber-100 text-amber-800 border border-amber-300'
                              }`}
                            >
                              {item.severity}
                            </Badge>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap font-bold text-slate-800">
                            {item.category}
                          </td>
                          <td className="py-3 px-4 max-w-md">
                            <div className="font-bold text-slate-900">{item.title}</div>
                            <div className="text-[11px] text-slate-500 line-clamp-2 mt-0.5">{item.description}</div>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap font-mono text-[11px] text-slate-600">
                            {item.sourceRef}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap font-mono font-bold text-slate-900">
                            {item.amount !== undefined ? inr(item.amount) : '—'}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap text-right">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleOpenNoticeDialog(item)}
                              className="h-8 px-3 rounded-xl text-[11px] font-bold border-rose-200 text-rose-700 hover:bg-rose-50 hover:text-rose-800"
                            >
                              Report to Branch
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Central Posting Exceptions Quarantine Desk */}
          <div className="pt-4">
            <CentralExceptionControlDesk />
          </div>
        </div>
      )}

      {/* DISPATCH AUDIT DISCREPANCY NOTICE DIALOG */}
      <Dialog open={Boolean(noticeTarget)} onOpenChange={(open) => !open && setNoticeTarget(null)}>
        <DialogContent className="max-w-lg rounded-3xl p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-black text-slate-900 flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-rose-600" /> Dispatch Audit Inaccuracy Notice
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Transmit official discrepancy report and corrective directive directly to {noticeTarget?.branchName}.
            </DialogDescription>
          </DialogHeader>

          {noticeTarget && (
            <div className="space-y-4 py-2">
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-600">Target Branch:</span>
                  <span className="font-black text-slate-900">{noticeTarget.branchName}</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-600">Category:</span>
                  <Badge variant="outline" className="text-[10px] font-bold">{noticeTarget.category}</Badge>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-600">Reference:</span>
                  <span className="font-mono text-slate-800">{noticeTarget.sourceRef}</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-700">Notice Subject</Label>
                <Input
                  value={noticeSubject}
                  onChange={(e) => setNoticeSubject(e.target.value)}
                  className="h-9 rounded-xl text-xs font-semibold"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-700">Official Auditor Directive / Remarks</Label>
                <textarea
                  value={noticeRemarks}
                  onChange={(e) => setNoticeRemarks(e.target.value)}
                  rows={6}
                  className="w-full rounded-2xl border border-slate-200 p-3 text-xs font-mono leading-relaxed focus:outline-none focus:ring-2 focus:ring-rose-500/20"
                />
              </div>
            </div>
          )}

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              onClick={() => setNoticeTarget(null)}
              className="rounded-xl text-xs font-bold"
            >
              Cancel
            </Button>
            <Button
              onClick={handleExecuteDispatchNotice}
              disabled={isDispatchingNotice || !noticeRemarks.trim()}
              className="rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white shadow-xs"
            >
              {isDispatchingNotice ? 'Dispatching...' : 'Dispatch Notice to Branch Inbox'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* TAB: GENERAL LEDGER & ALL STATEMENTS */}
      {activeTab === 'general_ledger' && (
        <div className="space-y-6 animate-in fade-in zoom-in-95 duration-300">
          <IncomeExpenditureStatement />
        </div>
      )}
    </div>
  );
}
