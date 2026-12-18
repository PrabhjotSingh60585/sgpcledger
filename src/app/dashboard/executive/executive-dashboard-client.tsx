'use client';

import * as React from 'react';
import Image from 'next/image';
import { useState, useMemo, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useData } from '@/context/data-context';
import { useFirestore } from '@/firebase/provider';
import { logAuditEvent } from '@/lib/audit-log';
import {
  buildIntegratedFinancialLedger,
  getFiscalYear,
  filterTransactionsByPeriod,
  computeIncomeAndExpenditureStatement,
  computeBudgetVsActual,
  FinancialTransaction,
} from '@/lib/financial-integration';
import { useTallyErpMappings } from '@/hooks/use-tally-erp-mappings';
import { getStoredAccounts, getStoredDayBook } from '@/lib/accounts-store';
import { AccountHead, ApprovalRequest } from '@/lib/types';
import { resolveBranchKeys, matchesBranchKeys } from '@/lib/branch-alias-resolver';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { OfficeNotesPanel } from '@/components/office/office-notes-panel';
import { DirectorateCommandDeck } from '@/components/executive/directorate-command-deck';
import { SecretaryInstitutionalVisibility } from '@/components/executive/secretary-institutional-visibility';
import { SecretaryStaffAttendance } from '@/components/executive/secretary-staff-attendance';
import { SecretaryPortal4Navigation } from '@/components/executive/secretary-portal-4-navigation';
import { SecretaryItgExposurePanel } from '@/components/executive/secretary-itg-exposure-panel';
import { DispatchClient } from '@/app/dashboard/dispatch/dispatch-client';
import { AdminInstitutionalReadDesk } from '@/components/dashboard/admin-institutional-read-desk';
import {
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  Filter,
  Landmark,
  Layers,
  Printer,
  RefreshCw,
  RotateCcw,
  Scale,
  Search,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  UserCheck,
  Users,
  Wallet,
  XCircle,
  FileText,
  AlertTriangle,
  ShieldAlert,
  Send,
  GraduationCap,
  Banknote,
  PiggyBank,
  Check,
  Eye,
  Info
} from 'lucide-react';
import { inrRoundedFormatter as currencyFormatter } from '@/lib/indian-number-formatters';


export function ExecutiveDashboardClient({ forcedRole }: { forcedRole?: 'secretary_education' | 'assistant_director' | 'head_office' } = {}) {
  const router = useRouter();
  const { toast } = useToast();
  const tallyErpMappings = useTallyErpMappings();
  const db = useFirestore();

  const {
    currentUser,
    currentUserProfile,
    isSuperAdmin,
    isExecutive,
    isHeadOffice,
    branches = [],
    studentReceipts = [],
    donations = [],
    golakCounts = [],
    purchaseOrders = [],
    expenses = [],
    bills = [],
    advances = [],
    salaries = [],
    employees = [],
    fiscalBudgets = [],
    parties = [],
    students = [],
    classFees = [],
    bankDetails = [],
    bankStatementTransactions = [],
    approvalRequests = [],
    processApprovalAction,
    safeNonAdminUsers = [],
  } = useData();

  const authenticatedExecutiveRole: 'secretary_education' | 'assistant_director' | 'head_office' =
    currentUserProfile?.role === 'head_office'
      ? 'head_office'
      : currentUserProfile?.role === 'assistant_director'
      ? 'assistant_director'
      : currentUserProfile?.role === 'secretary_education' || isSuperAdmin
      ? 'secretary_education'
      : isHeadOffice
      ? 'head_office'
      : 'assistant_director';

  // SEC-F07: Prevent assistant_director or head_office from elevating to secretary_education via forcedRole
  const portalRole: 'secretary_education' | 'assistant_director' | 'head_office' =
    forcedRole &&
    (isSuperAdmin ||
      currentUserProfile?.role === 'secretary_education' ||
      forcedRole === authenticatedExecutiveRole ||
      (authenticatedExecutiveRole === 'assistant_director' && forcedRole === 'head_office'))
      ? forcedRole
      : authenticatedExecutiveRole;

  // Route security check: ensure user has executive credentials or super admin privileges
  useEffect(() => {
    if (currentUserProfile && !isExecutive && !isSuperAdmin && !isHeadOffice && currentUserProfile?.role !== 'head_office') {
      toast({
        title: 'Access Restricted',
        description: 'This portal is restricted to authorized Directorate and Head Office accounts.',
        variant: 'destructive',
      });
      router.push('/dashboard');
    }
  }, [currentUserProfile, isExecutive, isSuperAdmin, router, toast]);

  // Log executive access on entry
  useEffect(() => {
    if (currentUser && (isExecutive || isSuperAdmin)) {
      logAuditEvent(db, {
        userId: currentUser.uid,
        userName: currentUserProfile?.displayName || currentUser.email || 'Executive Officer',
        userRole: currentUserProfile?.role || 'executive',
        action: 'EXECUTIVE_ACCESS',
        details: { description: 'Accessed Secretary Education Financial & Administrative Portal' },
      });
    }
  }, [currentUser, isExecutive, isSuperAdmin, currentUserProfile, db]);

  const searchParams = useSearchParams();
  const tabParam = searchParams?.get('tab');

  // Filters & State
  const [selectedBranchId, setSelectedBranchId] = useState<string>('ALL');
  const [selectedFy, setSelectedFy] = useState<string>(() => getFiscalYear());
  const [tallyDayBookEntries, setTallyDayBookEntries] = useState<ReturnType<typeof getStoredDayBook>>([]);

  useEffect(() => {
    const refreshTallyDayBook = () => setTallyDayBookEntries(getStoredDayBook());
    refreshTallyDayBook();
    window.addEventListener('sgpc:daybook-updated', refreshTallyDayBook);
    window.addEventListener('storage', refreshTallyDayBook);
    return () => {
      window.removeEventListener('sgpc:daybook-updated', refreshTallyDayBook);
      window.removeEventListener('storage', refreshTallyDayBook);
    };
  }, []);
  const [selectedPeriod, setSelectedPeriod] = useState<string>('all');
  const [activeMainTab, setActiveMainTab] = useState<'directorate' | 'financials' | 'academics' | 'approvals' | 'office-notes' | 'records' | 'notices' | 'compliance' | 'staff-attendance' | 'branch-tasks'>('directorate');
  const [financialSubTab, setFinancialSubTab] = useState<'overview' | 'fees' | 'trial-balance' | 'balance-sheet' | 'income-exp' | 'cash-bank' | 'budget' | 'institutions' | 'assets-grants'>('overview');

  // Sync tabParam from URL query to corresponding mainTab and subTab
  useEffect(() => {
    if (!tabParam) return;
    if (tabParam === 'approvals') {
      setActiveMainTab('approvals');
    } else if (tabParam === 'academics') {
      setActiveMainTab('academics');
    } else if (tabParam === 'salary-audit') {
      setActiveMainTab('approvals');
      setApprovalModuleGroup('Salary');
    } else if (tabParam === 'advances') {
      setActiveMainTab('approvals');
      setApprovalModuleGroup('Advance');
    } else if (tabParam === 'budgets') {
      setActiveMainTab('financials');
      setFinancialSubTab('budget');
    } else if (tabParam === 'purchase-orders') {
      setActiveMainTab('approvals');
      setApprovalModuleGroup('Procurement');
    } else if (tabParam === 'all-reports') {
      setActiveMainTab('financials');
      setFinancialSubTab('overview');
    } else if (tabParam === 'records') {
      setActiveMainTab('records');
    } else if (tabParam === 'notices') {
      setActiveMainTab('notices');
    } else if (tabParam === 'compliance') {
      setActiveMainTab('compliance');
    } else if (tabParam === 'staff-attendance') {
      setActiveMainTab('staff-attendance');
    } else if (tabParam === 'branch-tasks') {
      setActiveMainTab('branch-tasks');
    } else if (tabParam === 'dashboard') {
      setActiveMainTab('financials');
      setFinancialSubTab('overview');
    }
  }, [tabParam]);

  // Approvals State
  const [approvalStatusFilter, setApprovalStatusFilter] = useState<'all' | 'Pending' | 'Approved' | 'Rejected' | 'Sent Back'>('Pending');
  const [approvalSearchQuery, setApprovalSearchQuery] = useState<string>('');
  const [approvalModuleGroup, setApprovalModuleGroup] = useState<string>('all');
  const [approvalStaffId, setApprovalStaffId] = useState<string>('all');
  const [approvalDateFrom, setApprovalDateFrom] = useState<string>('');
  const [approvalDateTo, setApprovalDateTo] = useState<string>('');
  const [selectedApprovalRequest, setSelectedApprovalRequest] = useState<ApprovalRequest | null>(null);
  const [actionType, setActionType] = useState<'Approved' | 'Rejected' | 'Sent Back' | null>(null);
  const [actionComment, setActionComment] = useState<string>('');
  const [actionSubmitting, setActionSubmitting] = useState<boolean>(false);
  const [viewDetailRequest, setViewDetailRequest] = useState<ApprovalRequest | null>(null);

  // Accounts Store Data
  const [accounts, setAccounts] = useState<AccountHead[]>([]);
  useEffect(() => {
    setAccounts(getStoredAccounts());
  }, []);

  // Filter branches: highlight Schools and Colleges
  const schoolBranches = useMemo(() => {
    return (branches || []).filter(b => b.branchType === 'School/College' || !b.branchType);
  }, [branches]);

  // Executive institution selector is built from real branch registry records and
  // active Branch accounts only; Admin email aliases are never fabricated as branches.
  const availableInstitutions = useMemo(() => {
    const list: Array<{ id: string; name: string; city?: string }> = (branches || []).map(b => ({
      id: b.id,
      name: b.name || (b as any).branchName || 'SGPC Institution',
      city: b.city,
    }));

    (safeNonAdminUsers || []).forEach(u => {
      const branchId = u.branchId || u.uid;
      if (branchId && !list.some(b => b.id === branchId || b.id === u.uid)) {
        list.push({
          id: branchId,
          name: u.displayName || u.name || 'Branch Office',
          city: (u as any).city || 'Campus',
        });
      }
    });

    return list;
  }, [branches, safeNonAdminUsers]);

  // 1. Build Integrated Financial Ledger (Reusing core non-duplicate engine)
  const unifiedLedger = useMemo(() => {
    const branchFilter = selectedBranchId === 'ALL' ? null : selectedBranchId;
    return buildIntegratedFinancialLedger({
      studentReceipts,
      donations,
      golakCounts,
      purchaseOrders,
      expenses,
      bills,
      advances,
      salaries,
      employees,
      fiscalBudgets,
      parties,
      dayBookEntries: tallyDayBookEntries,
      tallyErpMappings,
      branchId: branchFilter,
    });
  }, [
    selectedBranchId,
    studentReceipts,
    donations,
    golakCounts,
    purchaseOrders,
    expenses,
    bills,
    advances,
    salaries,
    employees,
    fiscalBudgets,
    parties,
    tallyDayBookEntries,
    tallyErpMappings,
  ]);

  // Filtered transactions by fiscal year & chosen period
  const filteredTransactions = useMemo(() => {
    return filterTransactionsByPeriod(unifiedLedger.allTransactions, selectedFy, selectedPeriod);
  }, [unifiedLedger.allTransactions, selectedFy, selectedPeriod]);

  // Income & Expenditure calculation
  const incomeAndExpStatement = useMemo(() => {
    return computeIncomeAndExpenditureStatement(unifiedLedger.allTransactions, selectedFy, selectedPeriod);
  }, [unifiedLedger.allTransactions, selectedFy, selectedPeriod]);

  // Budget vs Actuals
  const budgetVsActualItems = useMemo(() => {
    return computeBudgetVsActual(fiscalBudgets, unifiedLedger.allTransactions, selectedFy);
  }, [fiscalBudgets, unifiedLedger.allTransactions, selectedFy]);

  // 2. Fee Collection & Receivables Calculations
  const feeMetrics = useMemo(() => {
    const targetBranchId = selectedBranchId === 'ALL' ? null : selectedBranchId;
    const safeReceipts = studentReceipts || [];
    const safeStudents = students || [];
    const safeFees = classFees || [];

    // Filter relevant realized receipts (exclude Cancelled, Failed, Pending, Void)
    const validReceipts = safeReceipts.filter(r => {
      const st = String(r.status || 'Paid').toLowerCase();
      if (st.includes('cancel') || st.includes('void') || st.includes('fail') || st.includes('reject') || st.includes('refund')) return false;
      if (String((r as any).onlinePaymentStatus || '').toLowerCase() === 'pending_verification') return false;
      if (targetBranchId && r.branchId !== targetBranchId) return false;
      return true;
    });

    const totalCollected = validReceipts.reduce((sum, r) => sum + (Number(r.amountPaid ?? (r as any).amount) || 0), 0);

    // Calculate total expected fees from enrolled active students (branch-scoped class match)
    const activeStudents = safeStudents.filter(s => {
      if (s.status !== 'Active') return false;
      if (targetBranchId && s.branchId !== targetBranchId) return false;
      return true;
    });

    let totalTuitionReceivable = 0;
    let totalOtherReceivable = 0;

    activeStudents.forEach(st => {
      const classFee = safeFees.find(cf => cf.className === st.currentClass && (!cf.branchId || !st.branchId || cf.branchId === st.branchId));
      if (classFee) {
        totalTuitionReceivable += Number(classFee.tuitionFee) || 0;
        totalOtherReceivable += (Number(classFee.annualCharges) || 0) + (Number(classFee.admissionFee) || 0);
      }
    });

    const estimatedTotalFeeDemand = totalTuitionReceivable + totalOtherReceivable;
    const outstandingFees = Math.max(0, estimatedTotalFeeDemand - totalCollected);

    return {
      totalCollected,
      estimatedTotalFeeDemand,
      outstandingFees,
      activeStudentCount: activeStudents.length,
      receiptCount: validReceipts.length,
    };
  }, [studentReceipts, students, classFees, selectedBranchId]);

  // 3. Cash & Bank Balances + BRS Reconciliation Status
  const bankingMetrics = useMemo(() => {
    const targetBranchId = selectedBranchId === 'ALL' ? null : selectedBranchId;
    const safeBankDetails = bankDetails || [];
    const relevantAccounts = safeBankDetails.filter(a => !targetBranchId || a.branchId === targetBranchId);

    const totalBankBalance = relevantAccounts.reduce((sum, a) => {
      const cur = (a as any).currentBalance;
      const val = cur !== undefined && cur !== null ? Number(cur) : Number((a as any).openingBalance || 0);
      return sum + (Number.isFinite(val) ? val : 0);
    }, 0);

    // Cash in hand from cash receipts minus cash expenses (never clamp negative discrepancy to zero)
    const cashReceipts = (unifiedLedger?.incomeTransactions || [])
      .filter(t => t.paymentMode?.toLowerCase().includes('cash'))
      .reduce((s, t) => s + t.amount, 0);

    const cashExpenses = (unifiedLedger?.expenditureTransactions || [])
      .filter(t => t.paymentMode?.toLowerCase().includes('cash'))
      .reduce((s, t) => s + t.amount, 0);

    const netCashInHand = cashReceipts - cashExpenses;

    // BRS Status: require actual statement rows before claiming Fully Reconciled
    const safeBankTx = bankStatementTransactions || [];
    const relevantBankTx = safeBankTx.filter(tx => !targetBranchId || tx.branchId === targetBranchId);
    const reconciledCount = relevantBankTx.filter(tx => tx.isReconciled).length;
    const pendingBrsCount = relevantBankTx.filter(tx => !tx.isReconciled).length;

    return {
      totalBankBalance,
      netCashInHand,
      totalLiquidFunds: totalBankBalance + netCashInHand,
      bankAccountCount: relevantAccounts.length,
      reconciledBrsCount: reconciledCount,
      pendingBrsCount: pendingBrsCount,
      brsStatus: relevantBankTx.length === 0 ? 'Statement Import Missing' : pendingBrsCount === 0 ? 'Fully Reconciled' : `${pendingBrsCount} Unreconciled Items`,
    };
  }, [bankDetails, unifiedLedger, bankStatementTransactions, selectedBranchId]);

  // 4. Salary and Payroll Summary
  const payrollMetrics = useMemo(() => {
    const targetBranchId = selectedBranchId === 'ALL' ? null : selectedBranchId;
    const safeEmployees = employees || [];
    const safeSalaries = salaries || [];

    const relevantEmployees = safeEmployees.filter(e => {
      if (e.status !== 'Active') return false;
      if (targetBranchId && e.branchId !== targetBranchId) return false;
      return true;
    });

    const relevantSalaries = safeSalaries.filter(s => {
      if (targetBranchId && s.branchId !== targetBranchId) return false;
      return true;
    });

    const totalSalaryOutlay = relevantSalaries.reduce((sum, s) => sum + (Number(s.netSalary) || 0), 0);
    const pendingApprovalSalaries = relevantSalaries.filter(s => (s.status as string)?.toLowerCase() === 'pending').length;

    return {
      activeEmployeeCount: relevantEmployees.length,
      totalSalaryOutlay,
      salaryCount: relevantSalaries.length,
      pendingApprovalSalaries,
    };
  }, [employees, salaries, selectedBranchId]);

  // 5. School-Wise Financial Comparison Table
  const institutionComparison = useMemo(() => {
    return (branches || []).map(branch => {
      const branchReceipts = (studentReceipts || [])
        .filter(r => r.branchId === branch.id && r.status !== 'Cancelled')
        .reduce((sum, r) => sum + (Number(r.amountPaid) || 0), 0);

      const branchExpenses = (expenses || [])
        .filter(e => e.branchId === branch.id && !['Draft', 'Rejected'].includes(e.status))
        .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

      const branchSalaries = (salaries || [])
        .filter(s => s.branchId === branch.id)
        .reduce((sum, s) => sum + (Number(s.netSalary) || 0), 0);

      const branchTotalOutlay = branchExpenses + branchSalaries;
      const netOperatingSurplus = branchReceipts - branchTotalOutlay;

      const studentCount = (students || []).filter(s => s.branchId === branch.id && s.status === 'Active').length;
      const staffCount = (employees || []).filter(e => e.branchId === branch.id && e.status === 'Active').length;

      return {
        id: branch.id,
        name: (branch as any).branchName || (branch as any).name || branch.id,
        type: (branch as any).branchType || 'Institution',
        city: (branch as any).city || 'Punjab',
        receipts: branchReceipts,
        expenses: branchExpenses,
        salaries: branchSalaries,
        totalOutlay: branchTotalOutlay,
        surplus: netOperatingSurplus,
        studentCount,
        staffCount,
      };
    });
  }, [branches, studentReceipts, expenses, salaries, students, employees]);

  // 6. Trial Balance Calculations (Branch-scoped, preserving explicit zero balances)
  const scopedAccounts = useMemo(() => {
    const targetBranchId = selectedBranchId === 'ALL' ? null : selectedBranchId;
    return (accounts || []).filter(acc => !targetBranchId || !acc.branchId || acc.branchId === targetBranchId);
  }, [accounts, selectedBranchId]);

  const trialBalanceRows = useMemo(() => {
    return scopedAccounts.map(acc => {
      const isDr = acc.balanceType === 'Dr' || acc.category === 'Asset' || acc.category === 'Expense';
      const balance = acc.currentBalance !== undefined && acc.currentBalance !== null ? acc.currentBalance : (acc.openingBalance || 0);
      return {
        ...acc,
        debit: isDr ? balance : 0,
        credit: !isDr ? balance : 0,
      };
    });
  }, [scopedAccounts]);

  const totalTrialDebit = useMemo(() => trialBalanceRows.reduce((s, r) => s + r.debit, 0), [trialBalanceRows]);
  const totalTrialCredit = useMemo(() => trialBalanceRows.reduce((s, r) => s + r.credit, 0), [trialBalanceRows]);
  const trialBalanceDifference = Math.abs(totalTrialDebit - totalTrialCredit);

  // 7. Balance Sheet Calculations (Branch-scoped)
  const balanceSheetData = useMemo(() => {
    const safeAccounts = scopedAccounts;
    const assetHeads = safeAccounts.filter(a => a.category === 'Asset');
    const liabilityHeads = safeAccounts.filter(a => a.category === 'Liability');
    const equityHeads = safeAccounts.filter(a => a.category === 'Equity');

    const totalAssets = assetHeads.reduce((s, a) => s + (a.currentBalance || 0), 0);
    const totalLiabilities = liabilityHeads.reduce((s, a) => s + (a.currentBalance || 0), 0);
    const totalEquity = equityHeads.reduce((s, a) => s + (a.currentBalance || 0), 0);

    return {
      assetHeads,
      liabilityHeads,
      equityHeads,
      totalAssets,
      totalLiabilities,
      totalEquity,
      totalLiabilitiesAndEquity: totalLiabilities + totalEquity,
    };
  }, [accounts]);

  // 8. Administrative Approvals Filter
  const filteredApprovalRequests = useMemo(() => {
    const safeRequests = approvalRequests || [];
    const safeBranches = branches || [];
    return safeRequests.filter(req => {
      // Executive final-approval scope: all Salary and Budget requests,
      // plus Procurement/Expenditure bills ₹5,000 and above.
      const stage = String((req as any).currentStage || req.approvalStage || '').toLowerCase();
      if (approvalStatusFilter === 'all' || approvalStatusFilter === 'Pending') {
        const isPendingSecretary = req.status === 'Pending' &&
          ['secretary_education', 'pending_secretary', 'pending_secretary_education'].includes(stage);
        if (!isPendingSecretary) return false;
      }
      // Branch filter
      if (selectedBranchId !== 'ALL') {
        const branchKeys = resolveBranchKeys(selectedBranchId, { branches: safeBranches });
        if (!matchesBranchKeys(req, branchKeys)) return false;
      }
      // Status filter
      if (approvalStatusFilter !== 'all' && req.status !== approvalStatusFilter) {
        return false;
      }
      // Module / Group filter
      if (approvalModuleGroup !== 'all' && req.module !== approvalModuleGroup) {
        return false;
      }
      // Staff / Requester filter
      if (approvalStaffId !== 'all') {
        if (req.requestedBy !== approvalStaffId && req.requestedByName !== approvalStaffId) {
          return false;
        }
      }
      // Date Range filter
      if (approvalDateFrom) {
        const reqDateStr = (req.createdAt || '').slice(0, 10);
        if (reqDateStr && reqDateStr < approvalDateFrom) return false;
      }
      if (approvalDateTo) {
        const reqDateStr = (req.createdAt || '').slice(0, 10);
        if (reqDateStr && reqDateStr > approvalDateTo) return false;
      }
      // Search query
      if (approvalSearchQuery.trim()) {
        const q = approvalSearchQuery.toLowerCase();
        const ref = (req.referenceTitle || '').toLowerCase();
        const id = (req.id || '').toLowerCase();
        const by = (req.requestedByName || '').toLowerCase();
        const cat = (req.module || '').toLowerCase();
        const branchMatch = (safeBranches.find(b => b.id === req.branchId)?.name || (safeBranches.find(b => b.id === req.branchId) as any)?.branchName || '').toLowerCase();
        if (!ref.includes(q) && !id.includes(q) && !by.includes(q) && !cat.includes(q) && !branchMatch.includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [
    approvalRequests,
    selectedBranchId,
    approvalStatusFilter,
    approvalModuleGroup,
    approvalStaffId,
    approvalDateFrom,
    approvalDateTo,
    approvalSearchQuery,
    branches,
  ]);

  // Pending approval counts
  const pendingApprovalsCount = useMemo(() => {
    return (approvalRequests || []).filter(r =>
      r.status === 'Pending' &&
      ['secretary_education', 'pending_secretary', 'pending_secretary_education'].includes(
        String((r as any).currentStage || r.approvalStage || '').toLowerCase()
      )
    ).length;
  }, [approvalRequests]);

  // Open Action Modal (Approve, Reject, Sent Back)
  const openActionDialog = (req: ApprovalRequest, type: 'Approved' | 'Rejected' | 'Sent Back') => {
    setSelectedApprovalRequest(req);
    setActionType(type);
    setActionComment('');
  };

  // Submit Approval Action
  const submitApprovalDecision = async () => {
    if (!selectedApprovalRequest || !actionType) return;

    if (actionType === 'Rejected' && !actionComment.trim()) {
      toast({
        title: 'Mandatory Reason Required',
        description: 'You must provide a clear rejection reason before rejecting an administrative request.',
        variant: 'destructive',
      });
      return;
    }

    if (actionType === 'Sent Back' && !actionComment.trim()) {
      toast({
        title: 'Comments Required',
        description: 'Please describe the corrections needed before returning the request.',
        variant: 'destructive',
      });
      return;
    }

    setActionSubmitting(true);
    try {
      await processApprovalAction(selectedApprovalRequest.id, actionType, actionComment);

      // Audit Log Entry
      logAuditEvent(db, {
        userId: currentUser?.uid || 'executive-officer',
        userName: currentUserProfile?.displayName || currentUser?.email || 'Executive Officer',
        userRole: currentUserProfile?.role || 'executive',
        action: 'APPROVAL_DECISION',
        details: { message: `Executive decision: ${actionType} on request ${selectedApprovalRequest.referenceTitle || selectedApprovalRequest.id}. Comments: ${actionComment || 'None'}` },
      });

      toast({
        title: `Request ${actionType}`,
        description: `Reference "${selectedApprovalRequest.referenceTitle || selectedApprovalRequest.id}" has been updated.`,
      });

      setSelectedApprovalRequest(null);
      setActionType(null);
      setActionComment('');
    } catch (err: unknown) {
      toast({
        title: 'Action Failed',
        description: (err instanceof Error ? err.message : String(err)) || 'Could not update approval request.',
        variant: 'destructive',
      });
    } finally {
      setActionSubmitting(false);
    }
  };

  // Helper for Institution Name
  const getBranchName = (branchId?: string) => {
    if (!branchId) return 'Main Office';
    const found = branches.find(b => b.id === branchId || b.branchId === branchId || b.branchCode === branchId || (b as any).email === branchId || (b as any).contactEmail === branchId);
    return found ? (found.name || (found as any).branchName || branchId) : branchId;
  };

  return (
    <div className="space-y-6 pb-20">
      {/* EXECUTIVE HEADER */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-emerald-900/10 pb-5">
        <div>
          <div className="flex items-center gap-4">
            <div className="relative shrink-0">
              <div className="h-16 w-16 md:h-20 md:w-20 rounded-2xl overflow-hidden border-2 border-emerald-600/30 shadow-lg bg-emerald-950/10">
                <Image
                  src="/secretary-education.jpg"
                  alt="Secretary Education, SGPC"
                  width={80}
                  height={80}
                  className="w-full h-full object-cover object-top hover:scale-105 transition-transform duration-300"
                  priority
                />
              </div>
              <span className="absolute -bottom-1 -right-1 h-5 w-5 rounded-full bg-emerald-600 text-white flex items-center justify-center shadow-xs ring-2 ring-white" title="Secretary Education, SGPC">
                <ShieldCheck className="h-3 w-3" />
              </span>
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-2xl lg:text-3xl font-black uppercase tracking-tight text-slate-900">
                  {currentUserProfile?.role === 'assistant_director' ? 'Assistant Director Portal' : 'Secretary Education Portal'}
                </h1>
                <Badge className="bg-emerald-700 text-white font-bold text-xs uppercase px-2.5 py-0.5 tracking-wider shadow-xs">
                  ਸਕੱਤਰੇਤ ਵਿੱਦਿਆ · SECRETARY EDUCATION
                </Badge>
              </div>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-widest mt-1">
                SGPC Directorate of Education · Centralized Multi-School Governance & Administrative Sanctions
              </p>
            </div>
          </div>
        </div>

        {/* TOP CONTROLS: Institution Selector & Fiscal Year */}
        <div className="flex flex-wrap items-center gap-3">
          {/* INSTITUTION SELECTOR */}
          <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-xl border border-slate-200 shadow-sm">
            <Building2 className="h-4 w-4 text-emerald-600" />
            <Select value={selectedBranchId} onValueChange={setSelectedBranchId}>
              <SelectTrigger className="w-[220px] h-8 text-xs font-bold border-none shadow-none focus:ring-0">
                <SelectValue placeholder="Select Institution" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL" className="font-black text-emerald-700">
                  🏛 All Schools & Colleges (Consolidated)
                </SelectItem>
                {availableInstitutions.map(b => (
                  <SelectItem key={b.id} value={b.id} className="text-xs">
                    {b.name} ({b.city || 'Campus'})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* FISCAL YEAR */}
          <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-xl border border-slate-200 shadow-sm">
            <Calendar className="h-4 w-4 text-emerald-600" />
            <Select value={selectedFy} onValueChange={setSelectedFy}>
              <SelectTrigger className="w-[130px] h-8 text-xs font-bold border-none shadow-none focus:ring-0">
                <SelectValue placeholder="Fiscal Year" />
              </SelectTrigger>
              <SelectContent>
                {Array.from({ length: 14 }, (_, idx) => {
                  const start = 2026 - idx;
                  const fy = `${start}-${start + 1}`;
                  return (
                    <SelectItem key={fy} value={fy}>
                      FY {fy}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={() => window.print()}
            className="h-10 px-3.5 rounded-xl font-bold text-xs border-slate-200 shadow-sm bg-white hover:bg-slate-50"
          >
            <Printer className="h-4 w-4 mr-1.5 text-slate-600" /> Print
          </Button>
        </div>
      </div>

      {/* QUICK STATUS BAR */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
        <Card className="border-slate-200 shadow-xs bg-white">
          <CardContent className="p-3.5 flex flex-col justify-between">
            <span className="text-[11px] font-bold text-muted-foreground uppercase">Institutions</span>
            <div className="flex items-baseline justify-between mt-1">
              <span className="text-xl font-black text-slate-900">{branches.length}</span>
              <Badge variant="outline" className="text-[10px] font-semibold text-emerald-700 border-emerald-200">
                {selectedBranchId === 'ALL' ? 'Consolidated' : 'Filtered'}
              </Badge>
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-xs bg-white">
          <CardContent className="p-3.5 flex flex-col justify-between">
            <span className="text-[11px] font-bold text-muted-foreground uppercase">Pending Sanctions</span>
            <div className="flex items-baseline justify-between mt-1">
              <span className="text-xl font-black text-amber-600">{pendingApprovalsCount}</span>
              <Badge variant="outline" className="text-[10px] font-semibold text-amber-700 border-amber-200">
                Requires Action
              </Badge>
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-xs bg-white">
          <CardContent className="p-3.5 flex flex-col justify-between">
            <span className="text-[11px] font-bold text-muted-foreground uppercase">Total Fees Collected</span>
            <div className="flex items-baseline justify-between mt-1">
              <span className="text-base font-black text-emerald-600">{currencyFormatter.format(feeMetrics.totalCollected)}</span>
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-xs bg-white">
          <CardContent className="p-3.5 flex flex-col justify-between">
            <span className="text-[11px] font-bold text-muted-foreground uppercase">Outstanding Fees</span>
            <div className="flex items-baseline justify-between mt-1">
              <span className="text-base font-black text-rose-600">{currencyFormatter.format(feeMetrics.outstandingFees)}</span>
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-xs bg-white">
          <CardContent className="p-3.5 flex flex-col justify-between">
            <span className="text-[11px] font-bold text-muted-foreground uppercase">Liquid Balances</span>
            <div className="flex items-baseline justify-between mt-1">
              <span className="text-base font-black text-blue-600">{currencyFormatter.format(bankingMetrics.totalLiquidFunds)}</span>
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-xs bg-white">
          <CardContent className="p-3.5 flex flex-col justify-between">
            <span className="text-[11px] font-bold text-muted-foreground uppercase">BRS Health</span>
            <div className="flex items-baseline justify-between mt-1">
              <span className="text-xs font-black text-slate-800">{bankingMetrics.brsStatus}</span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Secretary Education: single-entry decision and oversight workspace.
          These actions reuse the existing audited approval, directorate, finance,
          institutional, and compliance modules instead of duplicating writes. */}
      {portalRole === 'secretary_education' && (
        <Card className="border-indigo-200 shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-lg">
              <Landmark className="h-5 w-5 text-indigo-700" />
              Secretary Education — Executive Decision Centre
            </CardTitle>
            <CardDescription>
              Review institutional recommendations, audited requests, financial exceptions and
              compliance directions in one place. All decisions remain in their original workflows.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-lg border p-3">
                <div className="text-xs text-muted-foreground">Registered institutions</div>
                <div className="text-2xl font-semibold">{availableInstitutions.length}</div>
              </div>
              <div className="rounded-lg border p-3">
                <div className="text-xs text-muted-foreground">Pending decisions</div>
                <div className="text-2xl font-semibold">{pendingApprovalsCount}</div>
              </div>
              <div className="rounded-lg border p-3">
                <div className="text-xs text-muted-foreground">Staff records</div>
                <div className="text-2xl font-semibold">{employees.length}</div>
              </div>
              <div className="rounded-lg border p-3">
                <div className="text-xs text-muted-foreground">Student records</div>
                <div className="text-2xl font-semibold">{students.length}</div>
              </div>
            </div>
            <div className="flex flex-wrap gap-2" aria-label="Secretary Education workspace shortcuts">
              <Button type="button" size="sm" onClick={() => setActiveMainTab('approvals')}>
                <UserCheck className="h-4 w-4 mr-2" /> Approval & Decisions
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => setActiveMainTab('directorate')}>
                <Building2 className="h-4 w-4 mr-2" /> Institution Monitoring
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => { setFinancialSubTab('overview'); setActiveMainTab('financials'); }}>
                <Wallet className="h-4 w-4 mr-2" /> Financial Oversight
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => setActiveMainTab('academics')}>
                <GraduationCap className="h-4 w-4 mr-2" /> Academic Oversight
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => setActiveMainTab('notices')}>
                <Send className="h-4 w-4 mr-2" /> Official Directions
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => setActiveMainTab('compliance')}>
                <ShieldAlert className="h-4 w-4 mr-2" /> Compliance
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => setActiveMainTab('records')}>
                <FileText className="h-4 w-4 mr-2" /> Institutional Reports
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Figures reflect currently loaded ERP records. Approval eligibility, delegated authority,
              supporting documents and audit history are enforced by the underlying modules.
            </p>
          </CardContent>
        </Card>
      )}

      {portalRole === 'secretary_education' && <SecretaryInstitutionalVisibility />}

      <SecretaryPortal4Navigation
        activeMainTab={activeMainTab}
        onSelectTab={setActiveMainTab}
        portalRole={portalRole}
        selectedFy={selectedFy}
        selectedBranchLabel={selectedBranchId === 'ALL' ? 'All SGPC Institutions' : getBranchName(selectedBranchId)}
        pendingApprovalsCount={pendingApprovalsCount}
        brsStatus={bankingMetrics.brsStatus}
      />

      {/* PRIMARY EXECUTIVE NAVIGATION TABS */}
      <Tabs value={activeMainTab} onValueChange={(v) => setActiveMainTab(v as any)} className="space-y-6">
        <TabsList className="bg-slate-100 p-1.5 rounded-2xl h-auto min-h-12 w-full max-w-4xl flex flex-wrap items-stretch justify-start gap-1 overflow-x-auto">
          <TabsTrigger value="directorate" className="rounded-xl font-bold text-xs whitespace-nowrap flex-none min-h-10 data-[state=active]:bg-white data-[state=active]:text-indigo-700 data-[state=active]:shadow-sm">
            <ShieldCheck className="h-4 w-4 mr-2 text-indigo-600" /> Directorate Command &amp; Notices
          </TabsTrigger>
          <TabsTrigger value="financials" className="rounded-xl font-bold text-xs whitespace-nowrap flex-none min-h-10 data-[state=active]:bg-white data-[state=active]:text-emerald-700 data-[state=active]:shadow-sm">
            <Scale className="h-4 w-4 mr-2" /> Consolidated Financials
          </TabsTrigger>
          <TabsTrigger value="academics" className="rounded-xl font-bold text-xs whitespace-nowrap flex-none min-h-10 data-[state=active]:bg-white data-[state=active]:text-emerald-700 data-[state=active]:shadow-sm">
            <GraduationCap className="h-4 w-4 mr-2" /> Academic & Timetable Oversight
          </TabsTrigger>
          <TabsTrigger value="approvals" className="rounded-xl font-bold text-xs whitespace-nowrap flex-none min-h-10 relative data-[state=active]:bg-white data-[state=active]:text-emerald-700 data-[state=active]:shadow-sm">
            <UserCheck className="h-4 w-4 mr-2" /> Administrative Sanctions
            {pendingApprovalsCount > 0 && (
              <span className="ml-2 px-1.5 py-0.2 rounded-full bg-amber-500 text-white text-[10px] font-black">
                {pendingApprovalsCount}
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger value="office-notes" className="rounded-xl font-bold text-xs whitespace-nowrap flex-none min-h-10 data-[state=active]:bg-white data-[state=active]:text-emerald-700 data-[state=active]:shadow-sm">
            <FileText className="h-4 w-4 mr-2" /> Office Notes
          </TabsTrigger>
          <TabsTrigger value="records" className="rounded-xl font-bold text-xs whitespace-nowrap flex-none min-h-10 data-[state=active]:bg-white data-[state=active]:text-emerald-700 data-[state=active]:shadow-sm">
            <Building2 className="h-4 w-4 mr-2" /> Branch & Individual Records
          </TabsTrigger>
          <TabsTrigger value="notices" className="rounded-xl font-bold text-xs whitespace-nowrap flex-none min-h-10 data-[state=active]:bg-white data-[state=active]:text-emerald-700 data-[state=active]:shadow-sm">
            <Send className="h-4 w-4 mr-2" /> Notices & Circulars
          </TabsTrigger>
          <TabsTrigger value="compliance" className="rounded-xl font-bold text-xs whitespace-nowrap flex-none min-h-10 data-[state=active]:bg-white data-[state=active]:text-emerald-700 data-[state=active]:shadow-sm">
            <AlertTriangle className="h-4 w-4 mr-2" /> Compliance & Legal Referrals
          </TabsTrigger>
          <TabsTrigger value="staff-attendance" className="rounded-xl font-bold text-xs whitespace-nowrap flex-none min-h-10 data-[state=active]:bg-white data-[state=active]:text-cyan-800 data-[state=active]:shadow-sm">
            <Clock className="h-4 w-4 mr-2" /> School Staff & Attendance
          </TabsTrigger>
          <TabsTrigger value="branch-tasks" className="rounded-xl font-bold text-xs whitespace-nowrap flex-none min-h-10 data-[state=active]:bg-white data-[state=active]:text-amber-800 data-[state=active]:shadow-sm">
            <CheckCircle2 className="h-4 w-4 mr-2" /> Branch Tasks & Deadlines
          </TabsTrigger>
        </TabsList>

        {/* ========================================================================= */}
        {/* TAB A: CONSOLIDATED FINANCIAL REPORTS */}
        {/* ========================================================================= */}
        <TabsContent value="directorate" className="space-y-6">
          <DirectorateCommandDeck portalRole={portalRole} />
        </TabsContent>
        <TabsContent value="staff-attendance" className="space-y-6">
          <SecretaryStaffAttendance />
        </TabsContent>
        <TabsContent value="branch-tasks" className="space-y-6">
          <DirectorateCommandDeck portalRole={portalRole} initialDeckTab="queries" taskMode />
        </TabsContent>
        <TabsContent value="financials" className="space-y-6">
          {/* Sub-tab Navigation */}
          <div className="flex items-center justify-between border-b pb-3 overflow-x-auto">
            <div className="flex items-center gap-1">
              <Button
                variant={financialSubTab === 'overview' ? 'default' : 'ghost'}
                size="sm"
                onClick={() => setFinancialSubTab('overview')}
                className={`rounded-xl text-xs font-bold ${financialSubTab === 'overview' ? 'bg-emerald-700 text-white' : 'text-slate-600'}`}
              >
                Overview & KPIs
              </Button>
              <Button
                variant={financialSubTab === 'institutions' ? 'default' : 'ghost'}
                size="sm"
                onClick={() => setFinancialSubTab('institutions')}
                className={`rounded-xl text-xs font-bold ${financialSubTab === 'institutions' ? 'bg-emerald-700 text-white' : 'text-slate-600'}`}
              >
                School-wise Comparison
              </Button>
              <Button
                variant={financialSubTab === 'fees' ? 'default' : 'ghost'}
                size="sm"
                onClick={() => setFinancialSubTab('fees')}
                className={`rounded-xl text-xs font-bold ${financialSubTab === 'fees' ? 'bg-emerald-700 text-white' : 'text-slate-600'}`}
              >
                Fee Collection & Receivables
              </Button>
              <Button
                variant={financialSubTab === 'trial-balance' ? 'default' : 'ghost'}
                size="sm"
                onClick={() => setFinancialSubTab('trial-balance')}
                className={`rounded-xl text-xs font-bold ${financialSubTab === 'trial-balance' ? 'bg-emerald-700 text-white' : 'text-slate-600'}`}
              >
                Trial Balance
              </Button>
              <Button
                variant={financialSubTab === 'balance-sheet' ? 'default' : 'ghost'}
                size="sm"
                onClick={() => setFinancialSubTab('balance-sheet')}
                className={`rounded-xl text-xs font-bold ${financialSubTab === 'balance-sheet' ? 'bg-emerald-700 text-white' : 'text-slate-600'}`}
              >
                Balance Sheet
              </Button>
              <Button
                variant={financialSubTab === 'income-exp' ? 'default' : 'ghost'}
                size="sm"
                onClick={() => setFinancialSubTab('income-exp')}
                className={`rounded-xl text-xs font-bold ${financialSubTab === 'income-exp' ? 'bg-emerald-700 text-white' : 'text-slate-600'}`}
              >
                Income & Expenditure
              </Button>
              <Button
                variant={financialSubTab === 'cash-bank' ? 'default' : 'ghost'}
                size="sm"
                onClick={() => setFinancialSubTab('cash-bank')}
                className={`rounded-xl text-xs font-bold ${financialSubTab === 'cash-bank' ? 'bg-emerald-700 text-white' : 'text-slate-600'}`}
              >
                Cash & BRS Status
              </Button>
              <Button
                variant={financialSubTab === 'budget' ? 'default' : 'ghost'}
                size="sm"
                onClick={() => setFinancialSubTab('budget')}
                className={`rounded-xl text-xs font-bold ${financialSubTab === 'budget' ? 'bg-emerald-700 text-white' : 'text-slate-600'}`}
              >
                Budget vs Actual
              </Button>
              <Button
                variant={financialSubTab === 'assets-grants' ? 'default' : 'ghost'}
                size="sm"
                onClick={() => setFinancialSubTab('assets-grants')}
                className={`rounded-xl text-xs font-bold ${financialSubTab === 'assets-grants' ? 'bg-emerald-700 text-white' : 'text-slate-600'}`}
              >
                Assets, Fleet &amp; Grants
              </Button>
            </div>
          </div>

          {financialSubTab === 'assets-grants' && (
            <SecretaryItgExposurePanel selectedBranchId={selectedBranchId} selectedFy={selectedFy} />
          )}

          {/* 1. OVERVIEW & KPIS */}
          {financialSubTab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <Card className="border-slate-200 shadow-sm">
                  <CardHeader className="pb-2">
                    <CardDescription className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      Consolidated Revenue (ਆਮਦਨ)
                    </CardDescription>
                    <CardTitle className="text-2xl font-black text-emerald-600">
                      {currencyFormatter.format(incomeAndExpStatement.totalIncome)}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="text-xs text-muted-foreground pt-0">
                    Calculated from Student Fees, Donations, and verified institutional day book credits.
                  </CardContent>
                </Card>

                <Card className="border-slate-200 shadow-sm">
                  <CardHeader className="pb-2">
                    <CardDescription className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      Consolidated Expenditure (ਖਰਚ)
                    </CardDescription>
                    <CardTitle className="text-2xl font-black text-rose-600">
                      {currencyFormatter.format(incomeAndExpStatement.totalExpenditure)}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="text-xs text-muted-foreground pt-0">
                    Includes reconciled vendor bills, verified staff salaries, and direct campus expenses.
                  </CardContent>
                </Card>

                <Card className="border-slate-200 shadow-sm">
                  <CardHeader className="pb-2">
                    <CardDescription className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      Net Operating Surplus / (Deficit)
                    </CardDescription>
                    <CardTitle className={`text-2xl font-black ${incomeAndExpStatement.netSurplus >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                      {currencyFormatter.format(incomeAndExpStatement.netSurplus)}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="text-xs text-muted-foreground pt-0">
                    Net institutional balance before capital reserves allocations.
                  </CardContent>
                </Card>
              </div>

              {/* Institution Breakdown Quick Matrix */}
              <Card className="border-slate-200 shadow-sm">
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <div>
                      <CardTitle className="text-base font-black uppercase tracking-tight">
                        Institutional Governance Summary
                      </CardTitle>
                      <CardDescription className="text-xs">
                        Consolidated key metrics across SGPC managed schools, colleges, and branch centers.
                      </CardDescription>
                    </div>
                    <Badge variant="outline" className="font-bold text-xs border-emerald-300 text-emerald-800">
                      {selectedBranchId === 'ALL' ? 'All Institutions Included' : `Filtered: ${getBranchName(selectedBranchId)}`}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="p-0">
                  <Table>
                    <TableHeader className="bg-slate-50">
                      <TableRow>
                        <TableHead className="font-bold text-xs">Metric</TableHead>
                        <TableHead className="font-bold text-xs text-right">Value</TableHead>
                        <TableHead className="font-bold text-xs">Governing Source / Module</TableHead>
                        <TableHead className="font-bold text-xs text-right">Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      <TableRow>
                        <TableCell className="font-bold text-xs flex items-center gap-2">
                          <GraduationCap className="h-4 w-4 text-emerald-600" /> Student Fee Collection
                        </TableCell>
                        <TableCell className="font-bold text-xs text-right text-emerald-600">
                          {currencyFormatter.format(feeMetrics.totalCollected)}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {feeMetrics.receiptCount} verified receipts from {feeMetrics.activeStudentCount} active students
                        </TableCell>
                        <TableCell className="text-right">
                          <Button variant="ghost" size="sm" onClick={() => setFinancialSubTab('fees')} className="h-7 text-xs font-bold text-emerald-700">
                            Drill Down →
                          </Button>
                        </TableCell>
                      </TableRow>

                      <TableRow>
                        <TableCell className="font-bold text-xs flex items-center gap-2">
                          <AlertTriangle className="h-4 w-4 text-rose-500" /> Outstanding Fee Receivables
                        </TableCell>
                        <TableCell className="font-bold text-xs text-right text-rose-600">
                          {currencyFormatter.format(feeMetrics.outstandingFees)}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          Pending fee dues based on active student enrollments
                        </TableCell>
                        <TableCell className="text-right">
                          <Button variant="ghost" size="sm" onClick={() => setFinancialSubTab('fees')} className="h-7 text-xs font-bold text-emerald-700">
                            View Aging →
                          </Button>
                        </TableCell>
                      </TableRow>

                      <TableRow>
                        <TableCell className="font-bold text-xs flex items-center gap-2">
                          <Users className="h-4 w-4 text-blue-600" /> Staff Salary & Payroll Outlay
                        </TableCell>
                        <TableCell className="font-bold text-xs text-right text-slate-800">
                          {currencyFormatter.format(payrollMetrics.totalSalaryOutlay)}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {payrollMetrics.activeEmployeeCount} active faculty & staff across all institutions
                        </TableCell>
                        <TableCell className="text-right">
                          <Button variant="ghost" size="sm" onClick={() => setFinancialSubTab('institutions')} className="h-7 text-xs font-bold text-emerald-700">
                            Compare →
                          </Button>
                        </TableCell>
                      </TableRow>

                      <TableRow>
                        <TableCell className="font-bold text-xs flex items-center gap-2">
                          <Banknote className="h-4 w-4 text-amber-600" /> Liquid Cash & Bank Balances
                        </TableCell>
                        <TableCell className="font-bold text-xs text-right text-blue-600">
                          {currencyFormatter.format(bankingMetrics.totalLiquidFunds)}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {bankingMetrics.bankAccountCount} bank accounts ({bankingMetrics.brsStatus})
                        </TableCell>
                        <TableCell className="text-right">
                          <Button variant="ghost" size="sm" onClick={() => setFinancialSubTab('cash-bank')} className="h-7 text-xs font-bold text-emerald-700">
                            Inspect BRS →
                          </Button>
                        </TableCell>
                      </TableRow>

                      <TableRow>
                        <TableCell className="font-bold text-xs flex items-center gap-2">
                          <Scale className="h-4 w-4 text-purple-600" /> General Ledger Trial Balance
                        </TableCell>
                        <TableCell className="font-bold text-xs text-right text-slate-800">
                          {currencyFormatter.format(totalTrialDebit)}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          Double-entry debit vs credit diff: {currencyFormatter.format(trialBalanceDifference)}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button variant="ghost" size="sm" onClick={() => setFinancialSubTab('trial-balance')} className="h-7 text-xs font-bold text-emerald-700">
                            View Ledger →
                          </Button>
                        </TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </div>
          )}

          {/* 2. SCHOOL-WISE FINANCIAL COMPARISON */}
          {financialSubTab === 'institutions' && (
            <Card className="border-slate-200 shadow-sm">
              <CardHeader>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <CardTitle className="text-base font-black uppercase tracking-tight">
                      Institution-Wise Financial Comparison
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Comparative view of fee collection, salaries, operational expenses, and net surplus across all authorized schools and colleges.
                    </CardDescription>
                  </div>
                  <Badge variant="secondary" className="font-bold text-xs self-start sm:self-auto">
                    {institutionComparison.length} Institutions Tracked
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader className="bg-slate-50">
                    <TableRow>
                      <TableHead className="font-bold text-xs">Institution</TableHead>
                      <TableHead className="font-bold text-xs">Type / City</TableHead>
                      <TableHead className="font-bold text-xs text-center">Students / Staff</TableHead>
                      <TableHead className="font-bold text-xs text-right">Fee Revenue</TableHead>
                      <TableHead className="font-bold text-xs text-right">Salaries</TableHead>
                      <TableHead className="font-bold text-xs text-right">Expenses</TableHead>
                      <TableHead className="font-bold text-xs text-right">Net Operating</TableHead>
                      <TableHead className="font-bold text-xs text-center">Drill-Down</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {institutionComparison.map(inst => (
                      <TableRow key={inst.id} className={selectedBranchId === inst.id ? 'bg-emerald-50/50' : ''}>
                        <TableCell className="font-bold text-xs text-slate-900">
                          {inst.name}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {inst.type} • {inst.city || 'Punjab'}
                        </TableCell>
                        <TableCell className="text-xs text-center">
                          <span className="font-semibold">{inst.studentCount}</span> stu / <span className="font-semibold">{inst.staffCount}</span> staff
                        </TableCell>
                        <TableCell className="font-bold text-xs text-right text-emerald-600">
                          {currencyFormatter.format(inst.receipts)}
                        </TableCell>
                        <TableCell className="text-xs text-right text-slate-700">
                          {currencyFormatter.format(inst.salaries)}
                        </TableCell>
                        <TableCell className="text-xs text-right text-slate-700">
                          {currencyFormatter.format(inst.expenses)}
                        </TableCell>
                        <TableCell className={`font-black text-xs text-right ${inst.surplus >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                          {currencyFormatter.format(inst.surplus)}
                        </TableCell>
                        <TableCell className="text-center">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setSelectedBranchId(inst.id);
                              setFinancialSubTab('overview');
                            }}
                            className="h-7 px-2.5 text-xs font-bold text-emerald-700 border-emerald-200 hover:bg-emerald-50"
                          >
                            Filter Inst.
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                  <TableFooter className="bg-slate-100 font-bold">
                    <TableRow>
                      <TableCell colSpan={3} className="text-xs uppercase">
                        Consolidated Institutional Total
                      </TableCell>
                      <TableCell className="text-xs text-right text-emerald-700 font-black">
                        {currencyFormatter.format(institutionComparison.reduce((s, i) => s + i.receipts, 0))}
                      </TableCell>
                      <TableCell className="text-xs text-right text-slate-900">
                        {currencyFormatter.format(institutionComparison.reduce((s, i) => s + i.salaries, 0))}
                      </TableCell>
                      <TableCell className="text-xs text-right text-slate-900">
                        {currencyFormatter.format(institutionComparison.reduce((s, i) => s + i.expenses, 0))}
                      </TableCell>
                      <TableCell className="text-xs text-right text-emerald-800 font-black">
                        {currencyFormatter.format(institutionComparison.reduce((s, i) => s + i.surplus, 0))}
                      </TableCell>
                      <TableCell />
                    </TableRow>
                  </TableFooter>
                </Table>
              </CardContent>
            </Card>
          )}

          {/* 3. FEE COLLECTION & RECEIVABLES */}
          {financialSubTab === 'fees' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <Card className="border-slate-200">
                  <CardContent className="p-4">
                    <span className="text-xs font-bold text-muted-foreground uppercase">Total Fees Collected</span>
                    <p className="text-2xl font-black text-emerald-600 mt-1">
                      {currencyFormatter.format(feeMetrics.totalCollected)}
                    </p>
                    <span className="text-[11px] text-muted-foreground">{feeMetrics.receiptCount} receipts registered</span>
                  </CardContent>
                </Card>

                <Card className="border-slate-200">
                  <CardContent className="p-4">
                    <span className="text-xs font-bold text-muted-foreground uppercase">Estimated Total Demand</span>
                    <p className="text-2xl font-black text-slate-900 mt-1">
                      {currencyFormatter.format(feeMetrics.estimatedTotalFeeDemand)}
                    </p>
                    <span className="text-[11px] text-muted-foreground">Class-wise fee structure billing</span>
                  </CardContent>
                </Card>

                <Card className="border-slate-200">
                  <CardContent className="p-4">
                    <span className="text-xs font-bold text-muted-foreground uppercase">Outstanding Dues</span>
                    <p className="text-2xl font-black text-rose-600 mt-1">
                      {currencyFormatter.format(feeMetrics.outstandingFees)}
                    </p>
                    <span className="text-[11px] text-rose-600 font-medium">Pending collection balance</span>
                  </CardContent>
                </Card>

                <Card className="border-slate-200">
                  <CardContent className="p-4">
                    <span className="text-xs font-bold text-muted-foreground uppercase">Active Student Strength</span>
                    <p className="text-2xl font-black text-blue-600 mt-1">
                      {feeMetrics.activeStudentCount}
                    </p>
                    <span className="text-[11px] text-muted-foreground">Across selected institutions</span>
                  </CardContent>
                </Card>
              </div>

              {/* Recent Fee Transactions Table */}
              <Card className="border-slate-200 shadow-sm">
                <CardHeader>
                  <CardTitle className="text-base font-black uppercase tracking-tight">
                    Recent Fee Collection Entries
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Live student fee receipts across colleges and schools.
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-0">
                  <Table>
                    <TableHeader className="bg-slate-50">
                      <TableRow>
                        <TableHead className="font-bold text-xs">Receipt No</TableHead>
                        <TableHead className="font-bold text-xs">Date</TableHead>
                        <TableHead className="font-bold text-xs">Student Name</TableHead>
                        <TableHead className="font-bold text-xs">Institution</TableHead>
                        <TableHead className="font-bold text-xs">Payment Mode</TableHead>
                        <TableHead className="font-bold text-xs text-right">Amount Paid</TableHead>
                        <TableHead className="font-bold text-xs text-center">Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(studentReceipts || [])
                        .filter(r => selectedBranchId === 'ALL' || r.branchId === selectedBranchId)
                        .slice(0, 15)
                        .map(receipt => (
                          <TableRow key={receipt.id}>
                            <TableCell className="font-bold text-xs text-slate-800">
                              {receipt.receiptNumber || receipt.id.slice(0, 8)}
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground">
                              {receipt.receiptDate || receipt.createdAt || '-'}
                            </TableCell>
                            <TableCell className="font-semibold text-xs">
                              {receipt.studentName || 'Student'}
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground">
                              {getBranchName(receipt.branchId)}
                            </TableCell>
                            <TableCell className="text-xs">
                              <Badge variant="outline" className="text-[10px]">
                                {receipt.paymentMode || 'Cash'}
                              </Badge>
                            </TableCell>
                            <TableCell className="font-black text-xs text-right text-emerald-600">
                              {currencyFormatter.format(Number(receipt.amountPaid) || 0)}
                            </TableCell>
                            <TableCell className="text-center">
                              <Badge className={receipt.status === 'Cancelled' ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'}>
                                {receipt.status || 'Verified'}
                              </Badge>
                            </TableCell>
                          </TableRow>
                        ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </div>
          )}

          {/* 4. TRIAL BALANCE */}
          {financialSubTab === 'trial-balance' && (
            <Card className="border-slate-200 shadow-sm">
              <CardHeader>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <CardTitle className="text-base font-black uppercase tracking-tight">
                      Double-Entry Trial Balance (ਕੱਚਾ ਚਿੱਠਾ)
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Reconciled summary of all General Ledger account heads for FY {selectedFy}.
                    </CardDescription>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={trialBalanceDifference === 0 ? 'default' : 'destructive'} className="font-bold text-xs">
                      {trialBalanceDifference === 0 ? '✓ Balanced Ledger' : `Diff: ${currencyFormatter.format(trialBalanceDifference)}`}
                    </Badge>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader className="bg-slate-50">
                    <TableRow>
                      <TableHead className="font-bold text-xs">Account Code</TableHead>
                      <TableHead className="font-bold text-xs">Account Head Name</TableHead>
                      <TableHead className="font-bold text-xs">Category</TableHead>
                      <TableHead className="font-bold text-xs text-right">Debit (Dr)</TableHead>
                      <TableHead className="font-bold text-xs text-right">Credit (Cr)</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {trialBalanceRows.map(acc => (
                      <TableRow key={acc.id}>
                        <TableCell className="font-mono text-xs text-slate-600">{acc.code}</TableCell>
                        <TableCell className="font-bold text-xs text-slate-900">{acc.name}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          <Badge variant="outline" className="text-[10px]">{acc.category}</Badge>
                        </TableCell>
                        <TableCell className="font-semibold text-xs text-right text-slate-800">
                          {acc.debit > 0 ? currencyFormatter.format(acc.debit) : '-'}
                        </TableCell>
                        <TableCell className="font-semibold text-xs text-right text-slate-800">
                          {acc.credit > 0 ? currencyFormatter.format(acc.credit) : '-'}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                  <TableFooter className="bg-slate-100 font-bold">
                    <TableRow>
                      <TableCell colSpan={3} className="text-xs uppercase">Total Trial Balance</TableCell>
                      <TableCell className="text-xs text-right text-slate-900 font-black">
                        {currencyFormatter.format(totalTrialDebit)}
                      </TableCell>
                      <TableCell className="text-xs text-right text-slate-900 font-black">
                        {currencyFormatter.format(totalTrialCredit)}
                      </TableCell>
                    </TableRow>
                  </TableFooter>
                </Table>
              </CardContent>
            </Card>
          )}

          {/* 5. BALANCE SHEET */}
          {financialSubTab === 'balance-sheet' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* ASSETS */}
              <Card className="border-slate-200 shadow-sm">
                <CardHeader className="bg-emerald-50/50 border-b pb-3">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-base font-black text-emerald-900 uppercase">
                      Assets (ਸੰਪਤੀਆਂ)
                    </CardTitle>
                    <span className="font-black text-emerald-700">
                      {currencyFormatter.format(balanceSheetData.totalAssets)}
                    </span>
                  </div>
                </CardHeader>
                <CardContent className="p-0">
                  <Table>
                    <TableHeader className="bg-slate-50">
                      <TableRow>
                        <TableHead className="text-xs font-bold">Head</TableHead>
                        <TableHead className="text-xs font-bold">Sub-Group</TableHead>
                        <TableHead className="text-xs font-bold text-right">Amount</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {balanceSheetData.assetHeads.map(head => (
                        <TableRow key={head.id}>
                          <TableCell className="text-xs font-semibold">{head.name}</TableCell>
                          <TableCell className="text-xs text-muted-foreground">{head.subCategory || 'Current Asset'}</TableCell>
                          <TableCell className="text-xs text-right font-bold text-slate-800">
                            {currencyFormatter.format(head.currentBalance || head.openingBalance || 0)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>

              {/* LIABILITIES & CAPITAL / EQUITY */}
              <Card className="border-slate-200 shadow-sm">
                <CardHeader className="bg-blue-50/50 border-b pb-3">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-base font-black text-blue-900 uppercase">
                      Liabilities & Capital (ਦੇਣਦਾਰੀਆਂ)
                    </CardTitle>
                    <span className="font-black text-blue-700">
                      {currencyFormatter.format(balanceSheetData.totalLiabilitiesAndEquity)}
                    </span>
                  </div>
                </CardHeader>
                <CardContent className="p-0">
                  <Table>
                    <TableHeader className="bg-slate-50">
                      <TableRow>
                        <TableHead className="text-xs font-bold">Head</TableHead>
                        <TableHead className="text-xs font-bold">Type</TableHead>
                        <TableHead className="text-xs font-bold text-right">Amount</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {[...balanceSheetData.liabilityHeads, ...balanceSheetData.equityHeads].map(head => (
                        <TableRow key={head.id}>
                          <TableCell className="text-xs font-semibold">{head.name}</TableCell>
                          <TableCell className="text-xs text-muted-foreground">{head.category}</TableCell>
                          <TableCell className="text-xs text-right font-bold text-slate-800">
                            {currencyFormatter.format(head.currentBalance || head.openingBalance || 0)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </div>
          )}

          {/* 6. INCOME & EXPENDITURE STATEMENT */}
          {financialSubTab === 'income-exp' && (
            <Card className="border-slate-200 shadow-sm">
              <CardHeader>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <CardTitle className="text-base font-black uppercase tracking-tight">
                      Income & Expenditure Statement (ਆਮਦਨ-ਖ਼ਰਚ)
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Consolidated operating results for FY {selectedFy} ({incomeAndExpStatement.periodLabel}).
                    </CardDescription>
                  </div>
                  <div className="flex items-center gap-2">
                    <Select value={selectedPeriod} onValueChange={setSelectedPeriod}>
                      <SelectTrigger className="w-[140px] h-8 text-xs font-bold">
                        <SelectValue placeholder="Period" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Full Fiscal Year</SelectItem>
                        <SelectItem value="Q1">Quarter 1 (Apr-Jun)</SelectItem>
                        <SelectItem value="Q2">Quarter 2 (Jul-Sep)</SelectItem>
                        <SelectItem value="Q3">Quarter 3 (Oct-Dec)</SelectItem>
                        <SelectItem value="Q4">Quarter 4 (Jan-Mar)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="p-0">
                <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x border-b">
                  {/* Income Breakdown */}
                  <div className="p-4 space-y-3">
                    <h3 className="text-xs font-black uppercase tracking-wider text-emerald-800">
                      Income Heads (ਆਮਦਨ ਵੇਰਵਾ)
                    </h3>
                    <div className="space-y-2">
                      {incomeAndExpStatement.incomeCategories.map(cat => (
                        <div key={cat.category} className="flex justify-between items-center text-xs">
                          <span className="font-medium text-slate-700">{cat.category}</span>
                          <span className="font-bold text-emerald-600">{currencyFormatter.format(cat.amount)}</span>
                        </div>
                      ))}
                    </div>
                    <div className="pt-3 border-t flex justify-between font-black text-sm">
                      <span>Total Revenue</span>
                      <span className="text-emerald-700">{currencyFormatter.format(incomeAndExpStatement.totalIncome)}</span>
                    </div>
                  </div>

                  {/* Expenditure Breakdown */}
                  <div className="p-4 space-y-3">
                    <h3 className="text-xs font-black uppercase tracking-wider text-rose-800">
                      Expenditure Heads (ਖਰਚ ਵੇਰਵਾ)
                    </h3>
                    <div className="space-y-2">
                      {incomeAndExpStatement.expenditureCategories.map(cat => (
                        <div key={cat.category} className="flex justify-between items-center text-xs">
                          <span className="font-medium text-slate-700">{cat.category}</span>
                          <span className="font-bold text-rose-600">{currencyFormatter.format(cat.amount)}</span>
                        </div>
                      ))}
                    </div>
                    <div className="pt-3 border-t flex justify-between font-black text-sm">
                      <span>Total Expenditure</span>
                      <span className="text-rose-700">{currencyFormatter.format(incomeAndExpStatement.totalExpenditure)}</span>
                    </div>
                  </div>
                </div>
                <div className="p-4 bg-slate-50 flex justify-between items-center">
                  <span className="text-xs font-black uppercase text-slate-800">Net Surplus / Deficit for the Period</span>
                  <span className={`text-base font-black ${incomeAndExpStatement.netSurplus >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                    {currencyFormatter.format(incomeAndExpStatement.netSurplus)}
                  </span>
                </div>
              </CardContent>
            </Card>
          )}

          {/* 7. CASH, BANK BALANCES & BRS */}
          {financialSubTab === 'cash-bank' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <Card className="border-slate-200">
                  <CardContent className="p-4">
                    <span className="text-xs font-bold text-muted-foreground uppercase">Bank Balances</span>
                    <p className="text-2xl font-black text-blue-600 mt-1">
                      {currencyFormatter.format(bankingMetrics.totalBankBalance)}
                    </p>
                    <span className="text-[11px] text-muted-foreground">{bankingMetrics.bankAccountCount} operating accounts</span>
                  </CardContent>
                </Card>

                <Card className="border-slate-200">
                  <CardContent className="p-4">
                    <span className="text-xs font-bold text-muted-foreground uppercase">Net Cash in Hand</span>
                    <p className="text-2xl font-black text-amber-600 mt-1">
                      {currencyFormatter.format(bankingMetrics.netCashInHand)}
                    </p>
                    <span className="text-[11px] text-muted-foreground">Reconciled day book cash balances</span>
                  </CardContent>
                </Card>

                <Card className="border-slate-200">
                  <CardContent className="p-4">
                    <span className="text-xs font-bold text-muted-foreground uppercase">BRS Health</span>
                    <p className="text-2xl font-black text-slate-900 mt-1">
                      {bankingMetrics.brsStatus}
                    </p>
                    <span className="text-[11px] text-muted-foreground">
                      {bankingMetrics.reconciledBrsCount} reconciled, {bankingMetrics.pendingBrsCount} pending
                    </span>
                  </CardContent>
                </Card>
              </div>

              {/* Bank Accounts Table */}
              <Card className="border-slate-200 shadow-sm">
                <CardHeader>
                  <CardTitle className="text-base font-black uppercase tracking-tight">
                    Authorized Bank Accounts
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                  <Table>
                    <TableHeader className="bg-slate-50">
                      <TableRow>
                        <TableHead className="text-xs font-bold">Bank Name</TableHead>
                        <TableHead className="text-xs font-bold">Account Number</TableHead>
                        <TableHead className="text-xs font-bold">Institution</TableHead>
                        <TableHead className="text-xs font-bold">Account Type</TableHead>
                        <TableHead className="text-xs font-bold text-right">Available Balance</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(bankDetails || [])
                        .filter(a => selectedBranchId === 'ALL' || a.branchId === selectedBranchId)
                        .map(acc => (
                          <TableRow key={acc.id}>
                            <TableCell className="font-bold text-xs">{acc.bankName}</TableCell>
                            <TableCell className="font-mono text-xs">{acc.accountNumber}</TableCell>
                            <TableCell className="text-xs text-muted-foreground">{getBranchName(acc.branchId)}</TableCell>
                            <TableCell className="text-xs">
                              <Badge variant="outline" className="text-[10px]">{(acc as any).accountType || 'Savings'}</Badge>
                            </TableCell>
                            <TableCell className="text-xs text-right font-black text-blue-600">
                              {currencyFormatter.format(Number((acc as any).currentBalance) || Number((acc as any).openingBalance) || 0)}
                            </TableCell>
                          </TableRow>
                        ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </div>
          )}

          {/* 8. BUDGET VS ACTUAL EXPENDITURE */}
          {financialSubTab === 'budget' && (
            <Card className="border-slate-200 shadow-sm">
              <CardHeader>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <CardTitle className="text-base font-black uppercase tracking-tight">
                      Budget Allocation vs Actual Expenditure
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Monitoring utilization against sanctioned fiscal head allocations for FY {selectedFy}.
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader className="bg-slate-50">
                    <TableRow>
                      <TableHead className="text-xs font-bold">Budget Head</TableHead>
                      <TableHead className="text-xs font-bold">Category</TableHead>
                      <TableHead className="text-xs font-bold text-right">Sanctioned Budget</TableHead>
                      <TableHead className="text-xs font-bold text-right">Actual Spent</TableHead>
                      <TableHead className="text-xs font-bold text-right">Remaining</TableHead>
                      <TableHead className="text-xs font-bold text-center">Utilization %</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {budgetVsActualItems.map(item => (
                      <TableRow key={item.id}>
                        <TableCell className="text-xs font-bold text-slate-800">
                          {item.budgetHeadName}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">{item.category}</TableCell>
                        <TableCell className="text-xs text-right font-medium">
                          {currencyFormatter.format(item.plannedAmount)}
                        </TableCell>
                        <TableCell className="text-xs text-right font-bold text-rose-600">
                          {currencyFormatter.format(item.actualAmount)}
                        </TableCell>
                        <TableCell className="text-xs text-right font-medium">
                          {currencyFormatter.format(item.remainingAmount)}
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge
                            className={
                              item.isOverBudget
                                ? 'bg-rose-500 text-white'
                                : item.isOverThreshold
                                ? 'bg-amber-500 text-white'
                                : 'bg-emerald-600 text-white'
                            }
                          >
                            {item.percentageUsed.toFixed(1)}%
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* ========================================================================= */}
        {/* TAB B: ACADEMIC & TIMETABLE OVERSIGHT (ALL BRANCHES) */}
        {/* ========================================================================= */}
        <TabsContent value="academics" className="space-y-6">
          <Card className="border-slate-200 shadow-sm">
            <CardHeader className="border-b pb-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <CardTitle className="text-base font-black uppercase tracking-tight flex items-center gap-2">
                    <GraduationCap className="h-5 w-5 text-emerald-700" />
                    Consolidated Academic & Timetable Intelligence
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Comprehensive cross-institution academic master scheduling, curriculum workload analytics, active students and faculty allocations across all SGPC schools & colleges.
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    onClick={() => router.push('/dashboard/timetable')}
                    className="h-9 rounded-xl font-bold text-xs bg-emerald-700 text-white hover:bg-emerald-800"
                  >
                    Open Master Timetable Studio →
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-6 space-y-6">
              {/* Institution academic cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <Card className="border border-slate-200 bg-slate-50/50 rounded-2xl">
                  <CardContent className="p-4 space-y-1">
                    <span className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">Total Enrolled Students</span>
                    <p className="text-2xl font-black text-slate-900">{students?.length || 0}</p>
                    <p className="text-[11px] text-muted-foreground">Across all affiliated institutions</p>
                  </CardContent>
                </Card>
                <Card className="border border-slate-200 bg-slate-50/50 rounded-2xl">
                  <CardContent className="p-4 space-y-1">
                    <span className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">Configured Academic Classes</span>
                    <p className="text-2xl font-black text-emerald-700">{classFees?.length || 0}</p>
                    <p className="text-[11px] text-muted-foreground">Linked to official fee & curriculum structures</p>
                  </CardContent>
                </Card>
                <Card className="border border-slate-200 bg-slate-50/50 rounded-2xl">
                  <CardContent className="p-4 space-y-1">
                    <span className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">Teaching Faculty</span>
                    <p className="text-2xl font-black text-blue-700">
                      {(employees || []).filter(e => e.facultyType === 'Teaching' || !e.facultyType).length}
                    </p>
                    <p className="text-[11px] text-muted-foreground">Subject teachers & lecture in-charges</p>
                  </CardContent>
                </Card>
              </div>

              {/* Institution Breakdown Table */}
              <div className="border rounded-2xl overflow-hidden">
                <Table>
                  <TableHeader className="bg-slate-50">
                    <TableRow>
                      <TableHead className="text-xs font-bold">Institution / Branch</TableHead>
                      <TableHead className="text-xs font-bold">Branch Code / Type</TableHead>
                      <TableHead className="text-xs font-bold text-center">Classes Configured</TableHead>
                      <TableHead className="text-xs font-bold text-center">Enrolled Students</TableHead>
                      <TableHead className="text-xs font-bold text-center">Teaching Staff</TableHead>
                      <TableHead className="text-xs font-bold text-right">Academic Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(branches || []).map(b => {
                      const branchClasses = (classFees || []).filter(c => c.branchId === b.id);
                      const branchStudents = (students || []).filter(s => s.branchId === b.id);
                      const branchTeachers = (employees || []).filter(e => e.branchId === b.id && (e.facultyType === 'Teaching' || !e.facultyType));
                      return (
                        <TableRow key={b.id} className="hover:bg-slate-50/60">
                          <TableCell className="font-bold text-xs text-slate-900">
                            {b.name || (b as any).branchName || 'SGPC Institution'}
                            <div className="text-[10px] text-muted-foreground font-normal">{b.city || 'Punjab'}</div>
                          </TableCell>
                          <TableCell className="text-xs">
                            <Badge variant="outline" className="text-[10px] font-mono">
                              {b.branchType || 'School/College'}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs font-black text-center text-slate-800">
                            {branchClasses.length}
                          </TableCell>
                          <TableCell className="text-xs font-black text-center text-emerald-700">
                            {branchStudents.length}
                          </TableCell>
                          <TableCell className="text-xs font-black text-center text-blue-700">
                            {branchTeachers.length}
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setSelectedBranchId(b.id);
                                router.push(`/dashboard/timetable?branch=${b.id}`);
                              }}
                              className="h-7 px-2.5 text-[11px] font-bold text-emerald-700 border-emerald-200 hover:bg-emerald-50 rounded-lg"
                            >
                              Inspect Timetable
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ========================================================================= */}
        {/* TAB C: ADMINISTRATIVE APPROVALS INBOX */}
        {/* ========================================================================= */}
        <TabsContent value="approvals" className="space-y-6">
          <Card className="border-slate-200 shadow-sm">
            <CardHeader className="border-b pb-4">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                  <CardTitle className="text-base font-black uppercase tracking-tight flex items-center gap-2">
                    <UserCheck className="h-5 w-5 text-emerald-700" />
                    Centralized Administrative Sanctions Inbox
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Multi-tier sanction queue for financial advances, procurement orders, staff leaves, and major expenditures.
                  </CardDescription>
                </div>

                {/* Approvals Filters */}
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
                    <Input
                      placeholder="Search ref, officer..."
                      value={approvalSearchQuery}
                      onChange={(e) => setApprovalSearchQuery(e.target.value)}
                      className="h-8 pl-8 text-xs w-[140px] rounded-xl"
                    />
                  </div>

                  {/* Group / Module Filter */}
                  <Select value={approvalModuleGroup} onValueChange={setApprovalModuleGroup}>
                    <SelectTrigger className="w-[125px] h-8 text-xs font-bold rounded-xl">
                      <SelectValue placeholder="All Groups" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Groups</SelectItem>
                      <SelectItem value="Advance">Advances</SelectItem>
                      <SelectItem value="Procurement">Procurement</SelectItem>
                      <SelectItem value="Salary">Salaries</SelectItem>
                      <SelectItem value="Leave">Leaves</SelectItem>
                      <SelectItem value="Expenditure">Expenditures</SelectItem>
                      <SelectItem value="Budget">Budgets</SelectItem>
                      <SelectItem value="Other">Other</SelectItem>
                    </SelectContent>
                  </Select>

                  {/* Staff Selection Filter */}
                  <Select value={approvalStaffId} onValueChange={setApprovalStaffId}>
                    <SelectTrigger className="w-[135px] h-8 text-xs font-bold rounded-xl">
                      <SelectValue placeholder="All Staff" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Staff Members</SelectItem>
                      {(employees || []).slice(0, 50).map((emp) => (
                        <SelectItem key={emp.id} value={emp.name || emp.id}>
                          {emp.name || emp.designation}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  {/* Date Range: From & To */}
                  <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-xl px-2 py-0.5">
                    <Calendar className="h-3.5 w-3.5 text-slate-400" />
                    <Input
                      type="date"
                      value={approvalDateFrom}
                      onChange={(e) => setApprovalDateFrom(e.target.value)}
                      title="From Date"
                      className="h-7 w-[110px] text-[11px] p-1 border-none shadow-none bg-transparent"
                    />
                    <span className="text-[10px] text-slate-400 font-bold">to</span>
                    <Input
                      type="date"
                      value={approvalDateTo}
                      onChange={(e) => setApprovalDateTo(e.target.value)}
                      title="To Date"
                      className="h-7 w-[110px] text-[11px] p-1 border-none shadow-none bg-transparent"
                    />
                    {(approvalDateFrom || approvalDateTo) && (
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => { setApprovalDateFrom(''); setApprovalDateTo(''); }}
                        className="h-5 w-5 text-slate-400 hover:text-slate-600"
                        title="Clear Dates"
                      >
                        <RotateCcw className="h-3 w-3" />
                      </Button>
                    )}
                  </div>

                  <Select value={approvalStatusFilter} onValueChange={(v) => setApprovalStatusFilter(v as any)}>
                    <SelectTrigger className="w-[115px] h-8 text-xs font-bold rounded-xl">
                      <SelectValue placeholder="Status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Statuses</SelectItem>
                      <SelectItem value="Pending">Pending Only</SelectItem>
                      <SelectItem value="Approved">Approved</SelectItem>
                      <SelectItem value="Rejected">Rejected</SelectItem>
                      <SelectItem value="Sent Back">Returned</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-0">
              <Table>
                <TableHeader className="bg-slate-50">
                  <TableRow>
                    <TableHead className="text-xs font-bold">Ref No / Title</TableHead>
                    <TableHead className="text-xs font-bold">Institution</TableHead>
                    <TableHead className="text-xs font-bold">Category</TableHead>
                    <TableHead className="text-xs font-bold">Submitted By</TableHead>
                    <TableHead className="text-xs font-bold">Date</TableHead>
                    <TableHead className="text-xs font-bold text-right">Amount</TableHead>
                    <TableHead className="text-xs font-bold text-center">Status</TableHead>
                    <TableHead className="text-xs font-bold text-center">Secretary Education Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredApprovalRequests.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center py-10 text-xs text-muted-foreground">
                        No administrative sanction requests found matching the current filters.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredApprovalRequests.map(req => (
                      <TableRow key={req.id}>
                        <TableCell className="font-bold text-xs text-slate-900">
                          {req.referenceTitle || req.id.slice(0, 8)}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {getBranchName(req.branchId)}
                        </TableCell>
                        <TableCell className="text-xs">
                          <Badge variant="outline" className="text-[10px] font-semibold">
                            {req.module}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs font-medium text-slate-700">
                          {req.requestedByName || 'Officer'}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {req.createdAt || '-'}
                        </TableCell>
                        <TableCell className="text-xs font-black text-right text-slate-900">
                          {req.amount ? currencyFormatter.format(req.amount) : 'N/A'}
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge
                            className={
                              req.status === 'Approved'
                                ? 'bg-emerald-100 text-emerald-800'
                                : req.status === 'Rejected'
                                ? 'bg-rose-100 text-rose-800'
                                : req.status === 'Sent Back'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-blue-100 text-blue-800 animate-pulse'
                            }
                          >
                            {req.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setViewDetailRequest(req)}
                              className="h-7 w-7 p-0 rounded-lg hover:bg-slate-100"
                              title="View Details"
                            >
                              <Eye className="h-3.5 w-3.5 text-slate-600" />
                            </Button>

                            {req.status === 'Pending' && (
                              <>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => openActionDialog(req, 'Approved')}
                                  className="h-7 px-2 text-[11px] font-bold text-emerald-700 border-emerald-200 hover:bg-emerald-50 rounded-lg"
                                >
                                  <Check className="h-3 w-3 mr-1" /> Approve
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => openActionDialog(req, 'Sent Back')}
                                  className="h-7 px-2 text-[11px] font-bold text-amber-700 border-amber-200 hover:bg-amber-50 rounded-lg"
                                >
                                  <RotateCcw className="h-3 w-3 mr-1" /> Return
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => openActionDialog(req, 'Rejected')}
                                  className="h-7 px-2 text-[11px] font-bold text-rose-700 border-rose-200 hover:bg-rose-50 rounded-lg"
                                >
                                  <XCircle className="h-3 w-3 mr-1" /> Reject
                                </Button>
                              </>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="notices" className="space-y-6">
          <Card className="border-sky-200 bg-sky-50/50">
            <CardHeader><CardTitle className="flex items-center gap-2"><Send className="h-5 w-5 text-sky-700" /> Official Notices & Circulars</CardTitle><CardDescription>Use the institutional dispatch workflow to prepare, authorize, distribute and retain notices for relevant portal staff. Confirm recipient scope and approval before sending.</CardDescription></CardHeader>
          </Card>
          <DispatchClient />
        </TabsContent>
        <TabsContent value="compliance" className="space-y-6">
          <Card className="border-rose-200 bg-rose-50/40">
            <CardHeader><CardTitle className="flex items-center gap-2"><ShieldAlert className="h-5 w-5 text-rose-700" /> Compliance Review & Legal Referral</CardTitle><CardDescription>Record suspected irregularities, preserve source records and evidence, request explanations, and refer substantiated matters to the competent legal or disciplinary authority. A dashboard flag is not a finding of fraud and does not itself initiate legal proceedings.</CardDescription></CardHeader>
            <CardContent className="grid gap-3 md:grid-cols-3">
              <div className="rounded-xl border bg-background p-4"><p className="text-xs font-semibold text-muted-foreground">Returned / rejected workflow items</p><p className="mt-2 text-2xl font-black">{approvalRequests.filter((r: any) => ['Rejected', 'Sent Back'].includes(String(r.status || ''))).length}</p><p className="mt-1 text-xs text-muted-foreground">Review queue only; not a fraud determination.</p></div>
              <div className="rounded-xl border bg-background p-4"><p className="text-xs font-semibold text-muted-foreground">Branches in current registry</p><p className="mt-2 text-2xl font-black">{branches.length}</p><p className="mt-1 text-xs text-muted-foreground">Use Branch Records to inspect institution or individual records.</p></div>
              <div className="rounded-xl border bg-background p-4"><p className="text-xs font-semibold text-muted-foreground">Required safeguards</p><p className="mt-2 text-sm font-bold">Evidence · Notice · Reply · Review · Referral</p><p className="mt-1 text-xs text-muted-foreground">Keep an auditable chronology and give the subject a fair opportunity to respond.</p></div>
            </CardContent>
          </Card>
          <Card><CardHeader><CardTitle>Recommended case handling</CardTitle><CardDescription>Do not edit or delete original financial records to conceal a discrepancy.</CardDescription></CardHeader><CardContent><ol className="list-decimal space-y-2 pl-5 text-sm"><li>Identify the exact branch, account, transaction, period and source reference.</li><li>Preserve the original record, attachments and change history.</li><li>Issue a show-cause / evidence request through the authorized notice workflow, with a reply deadline.</li><li>Review the response independently and document the reasoned finding.</li><li>Refer a substantiated matter to the competent legal, disciplinary or statutory authority; only authorized officials determine and commence legal action.</li></ol></CardContent></Card>
        </TabsContent>
        <TabsContent value="office-notes" className="space-y-6">
          <OfficeNotesPanel />
        </TabsContent>
        <TabsContent value="records" className="space-y-6">
          <AdminInstitutionalReadDesk scope="institution" />
        </TabsContent>
      </Tabs>

      {/* MODAL 1: APPROVAL ACTION DIALOG (Approve, Reject with Mandatory Reason, Return) */}
      <Dialog open={!!actionType} onOpenChange={(open) => !open && setActionType(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-black">
              Secretary Education Decision: {actionType}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Reference: <span className="font-bold text-slate-900">{selectedApprovalRequest?.referenceTitle || selectedApprovalRequest?.id}</span>
              <br />
              Institution: <span className="font-semibold">{getBranchName(selectedApprovalRequest?.branchId)}</span>
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {actionType === 'Rejected' && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 font-medium">
                Mandatory Policy: A formal written reason is required when rejecting administrative sanction requests.
              </div>
            )}

            {actionType === 'Sent Back' && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800 font-medium">
                Please provide actionable feedback for the submitting branch to correct and resubmit.
              </div>
            )}

            <div className="space-y-1.5">
              <Label className="text-xs font-bold">
                {actionType === 'Rejected' ? 'Rejection Reason *' : actionType === 'Sent Back' ? 'Correction Instructions *' : 'Approval Comments (Optional)'}
              </Label>
              <Textarea
                placeholder={
                  actionType === 'Rejected'
                    ? 'State reasons why this request cannot be approved...'
                    : actionType === 'Sent Back'
                    ? 'Specify missing documents or adjustments needed...'
                    : 'Any sanction directives or notes for accounting...'
                }
                value={actionComment}
                onChange={(e) => setActionComment(e.target.value)}
                className="text-xs min-h-[90px] rounded-xl"
              />
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setActionType(null)}
              disabled={actionSubmitting}
              className="rounded-xl text-xs"
            >
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={submitApprovalDecision}
              disabled={actionSubmitting}
              className={`rounded-xl text-xs font-bold ${
                actionType === 'Approved'
                  ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                  : actionType === 'Rejected'
                  ? 'bg-rose-600 hover:bg-rose-700 text-white'
                  : 'bg-amber-600 hover:bg-amber-700 text-white'
              }`}
            >
              {actionSubmitting ? 'Recording...' : `Confirm ${actionType}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* MODAL 2: REQUEST DETAILS & AUDIT TIMELINE */}
      <Dialog open={!!viewDetailRequest} onOpenChange={(open) => !open && setViewDetailRequest(null)}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <div className="flex items-center justify-between">
              <DialogTitle className="text-base font-black">
                Sanction Request Dossier
              </DialogTitle>
              <Badge
                className={
                  viewDetailRequest?.status === 'Approved'
                    ? 'bg-emerald-100 text-emerald-800'
                    : viewDetailRequest?.status === 'Rejected'
                    ? 'bg-rose-100 text-rose-800'
                    : viewDetailRequest?.status === 'Sent Back'
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-blue-100 text-blue-800'
                }
              >
                {viewDetailRequest?.status}
              </Badge>
            </div>
            <DialogDescription className="text-xs">
              Ref ID: <span className="font-mono">{viewDetailRequest?.id}</span>
            </DialogDescription>
          </DialogHeader>

          {viewDetailRequest && (
            <div className="space-y-4 py-2 text-xs">
              <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200">
                <div>
                  <span className="text-muted-foreground font-semibold">Title / Subject:</span>
                  <p className="font-bold text-slate-900 mt-0.5">{viewDetailRequest.referenceTitle || 'N/A'}</p>
                </div>
                <div>
                  <span className="text-muted-foreground font-semibold">Institution / Branch:</span>
                  <p className="font-bold text-slate-900 mt-0.5">{getBranchName(viewDetailRequest.branchId)}</p>
                </div>
                <div>
                  <span className="text-muted-foreground font-semibold">Submitted By:</span>
                  <p className="font-bold text-slate-900 mt-0.5">{viewDetailRequest.requestedByName || 'Officer'}</p>
                </div>
                <div>
                  <span className="text-muted-foreground font-semibold">Amount Sanction Requested:</span>
                  <p className="font-black text-emerald-700 mt-0.5">
                    {viewDetailRequest.amount ? currencyFormatter.format(viewDetailRequest.amount) : 'Non-monetary'}
                  </p>
                </div>
              </div>

              {/* Approval History / Timeline */}
              <div>
                <h4 className="font-black text-slate-900 uppercase tracking-wider mb-2">
                  Workflow Audit Trail & History
                </h4>
                {viewDetailRequest.history && viewDetailRequest.history.length > 0 ? (
                  <div className="space-y-2 border-l-2 border-slate-200 pl-3">
                    {viewDetailRequest.history.map((h, idx) => (
                      <div key={idx} className="relative pb-2">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-800">{h.action}</span>
                          <span className="text-muted-foreground">by {h.stepRole || (h as any).actorRole || 'Officer'} ({h.actionByName || (h as any).actorName || h.actionBy || 'Admin'})</span>
                          <span className="text-[10px] text-muted-foreground">
                            {h.timestamp ? new Date(h.timestamp).toLocaleString() : ''}
                          </span>
                        </div>
                        {h.comments && (
                          <p className="text-slate-600 bg-slate-50 p-2 rounded-lg mt-1 italic border border-slate-100">
                            &quot;{h.comments}&quot;
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-muted-foreground italic">No prior action history recorded.</p>
                )}
              </div>
            </div>
          )}

          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setViewDetailRequest(null)}
              className="rounded-xl text-xs"
            >
              Close Dossier
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
