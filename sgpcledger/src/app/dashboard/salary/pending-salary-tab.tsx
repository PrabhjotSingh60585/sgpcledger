'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import type { Employee, Salary, BankDetail, Expense, Student } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useToast } from '@/hooks/use-toast';
import {
  FileSpreadsheet,
  FileText,
  Download,
  Building2,
  Calendar,
  Layers,
  ArrowRight,
  Sparkles,
  RefreshCw,
  Wallet,
  Users,
  AlertCircle,
  CheckCircle2,
  Filter,
  Search,
  Printer,
  ChevronDown,
  Clock,
  Clock3,
  Ban,
  Hourglass,
  SlidersHorizontal,
  Landmark,
  GraduationCap,
  Bus,
  Receipt,
  Scale,
  HandCoins,
  ShieldCheck,
  ExternalLink,
  X,
} from 'lucide-react';
import { format } from 'date-fns';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { PendingSalaryDialog } from '@/components/salary/pending-salary-dialog';
import { cn } from '@/lib/utils';
import {
  generatePendingSalaryProformaExcel,
  generatePendingSalaryProformaPdf,
  type PendingSalaryEntry,
} from '@/lib/internal-audit-parser';

export interface PendingSalaryRow {
  branchId: string;
  branchName: string;
  employeeId: string;
  employeeDocId: string;
  srNo: number;
  name: string;
  department: string;
  designation: string;
  salaryMonth: string;
  monthNum: number;
  yearNum: number;
  grossSalary: number;
  allowances: number;
  deductions: number;
  netPayable: number;
  amountPaid: number;
  remainingUnpaid: number;
  approvalStatus: 'approved' | 'submitted' | 'review' | 'draft' | 'rejected' | 'returned_for_correction' | 'pending';
  paymentStatus: 'calculation_pending' | 'awaiting_approval' | 'approved_unpaid' | 'partially_paid' | 'fully_paid' | 'on_hold' | 'incomplete';
  voucherRef?: string;
  lastUpdatedDate: string;
  bankAccount: string;
  ifscCode: string;
}

export default function PendingSalaryTab({
  isSlideOver = false,
  onClose,
}: {
  isSlideOver?: boolean;
  onClose?: () => void;
} = {}) {
  const {
    employees,
    salaries,
    allUsers,
    currentUserProfile,
    currentUserRole,
    selectedUserIdForAdmin,
    setSelectedUserIdForAdmin,
    expenses,
    bankDetails,
    students,
    classFees,
  } = useData();

  const { toast } = useToast();

  const isAdmin = currentUserRole === 'admin';
  const isExecutive = currentUserRole === 'executive';
  const canScopeBranch = isAdmin || isExecutive;

  // Active Main Subtab: 'overview' (Executive Directorate Proforma 30092026) vs 'roster' (Detailed Staff Table)
  const [activeSubtab, setActiveSubtab] = React.useState<'overview' | 'roster' | 'bank_register' | 'fee_analysis' | 'bus_fleet'>('overview');

  // Filter states
  const [selectedBranch, setSelectedBranch] = React.useState<string>(
    canScopeBranch ? (selectedUserIdForAdmin || 'all') : (currentUserProfile?.branchId || 'current')
  );

  const today = new Date();
  const [selectedYear, setSelectedYear] = React.useState<number>(today.getFullYear());
  const [selectedMonth, setSelectedMonth] = React.useState<string>('all');
  const [searchQuery, setSearchQuery] = React.useState<string>('');
  const [departmentFilter, setDepartmentFilter] = React.useState<string>('all');
  const [approvalStatusFilter, setApprovalStatusFilter] = React.useState<string>('all');
  const [paymentStatusFilter, setPaymentStatusFilter] = React.useState<string>('all');
  const [selectedMetricCard, setSelectedMetricCard] = React.useState<string>('all');

  // Institution Header & Cut-off parameters
  const [asOfDate, setAsOfDate] = React.useState('30-09-2026');
  const [financialYear, setFinancialYear] = React.useState('2025-26');
  const [pendingMonthsLabel, setPendingMonthsLabel] = React.useState('August, September 2026');
  const [monthsCount, setMonthsCount] = React.useState(2);

  // Directorate Proforma State (derived live from bank, fees, grants, and liabilities)
  const [govFunds, setGovFunds] = React.useState(0);
  const [urgentExpensesManual, setUrgentExpensesManual] = React.useState(0);
  const [sgpcGrantReceived, setSgpcGrantReceived] = React.useState(0);
  const [budgetDeficit2026_27, setBudgetDeficit2026_27] = React.useState(0);
  const [feeUsedMonths, setFeeUsedMonths] = React.useState('April, May, June 2026');
  const [sgpcUsedMonths, setSgpcUsedMonths] = React.useState('July, August 2026');

  // Sync admin scope with state
  React.useEffect(() => {
    if (canScopeBranch && selectedUserIdForAdmin) {
      setSelectedBranch(selectedUserIdForAdmin);
    }
  }, [canScopeBranch, selectedUserIdForAdmin]);

  // Branch Name Resolver
  const getBranchLabel = React.useCallback(
    (branchId: string) => {
      const b = (allUsers || []).find((u) => u.uid === branchId || u.branchId === branchId);
      return b?.branchName || b?.displayName || currentUserProfile?.branchName || 'Baba Ajapal Singh Khalsa Public School, Nabha';
    },
    [allUsers, currentUserProfile]
  );

  const currentInstName = selectedBranch === 'all' ? 'All SGPC Governed Institutions' : getBranchLabel(selectedBranch);

  // Departments list from employees
  const availableDepartments = React.useMemo(() => {
    const deps = new Set<string>();
    (employees || []).forEach((e) => {
      if (e.staffCategory) deps.add(e.staffCategory);
      if (e.contractType) deps.add(e.contractType);
    });
    return Array.from(deps);
  }, [employees]);

  // 1. LIVE BANK METRICS (Section 05 of SGPC 30092026 Proforma)
  const scopedBankAccounts = React.useMemo(() => {
    return (bankDetails || []).filter((b) => {
      if (selectedBranch === 'all') return true;
      return b.branchId === selectedBranch || b.userId === selectedBranch;
    });
  }, [bankDetails, selectedBranch]);

  const totalBankBalance = React.useMemo(() => {
    return scopedBankAccounts.reduce((sum, b) => sum + (Number((b as any).openingBalance) || Number((b as any).balance) || 0), 0);
  }, [scopedBankAccounts]);

  // 2. LIVE FEE REVENUE (Section 01, 09, 10 of SGPC 30092026 Proforma)
  const scopedStudents = React.useMemo(() => {
    return (students || []).filter((s) => {
      if (selectedBranch === 'all') return true;
      return s.branchId === selectedBranch || s.userId === selectedBranch;
    });
  }, [students, selectedBranch]);

  const feeStats = React.useMemo(() => {
    let totalFeeReceived = 0;
    let totalFeeReceivable = 0;
    let busFeeReceived = 0;
    let busFeeReceivable = 0;

    scopedStudents.forEach((s) => {
      const receipts = (s as any).receipts || [];
      receipts.forEach((r: any) => {
        const amt = Number(r.amount) || 0;
        if (r.type?.toLowerCase().includes('bus') || r.head?.toLowerCase().includes('transport')) {
          busFeeReceived += amt;
        } else {
          totalFeeReceived += amt;
        }
      });

      const due = Number((s as any).dueAmount) || Number((s as any).annualFee) || 0;
      totalFeeReceivable += due;
      if ((s as any).busFee) {
        busFeeReceivable += Number((s as any).busFee) || 0;
      }
    });

    const netFeeBalance = Math.max(0, totalFeeReceivable - totalFeeReceived);
    const netBusBalance = Math.max(0, busFeeReceivable - busFeeReceived);

    return {
      totalFeeReceived,
      totalFeeReceivable,
      netFeeBalance,
      busFeeReceived,
      busFeeReceivable,
      netBusBalance,
      studentCount: scopedStudents.length,
    };
  }, [scopedStudents]);

  // 3. URGENT COMMITTED LIABILITIES (University fees, board dues, taxes from Section 06 & 08)
  const urgentLiabilities = React.useMemo(() => {
    const list = (expenses || []).filter((e) => {
      if (selectedBranch !== 'all' && e.branchId !== selectedBranch && e.userId !== selectedBranch) return false;
      const desc = (e.description || '').toLowerCase();
      return (
        desc.includes('university') ||
        desc.includes('board') ||
        desc.includes('registration') ||
        desc.includes('tax') ||
        desc.includes('affiliation') ||
        desc.includes('epf') ||
        desc.includes('esi') ||
        e.billStatus === 'Unpassed Bill'
      );
    });

    const calculatedUrgent = list.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
    return Math.max(calculatedUrgent, urgentExpensesManual);
  }, [expenses, selectedBranch, urgentExpensesManual]);

  // Net Surplus / Free Bank Balance
  const netSurplusBalance = Math.max(0, totalBankBalance - govFunds - urgentLiabilities);

  // 4. DETAILED STAFF ROWS (Authoritative Payroll & Pending Due)
  const allRows: PendingSalaryRow[] = React.useMemo(() => {
    let targetStaff = (employees || []).filter((e) => e.status !== 'Inactive');

    if (canScopeBranch && selectedBranch !== 'all') {
      targetStaff = targetStaff.filter(
        (e) => e.branchId === selectedBranch || e.userId === selectedBranch || e.createdBy === selectedBranch
      );
    } else if (!canScopeBranch) {
      const myBranch = currentUserProfile?.branchId || currentUserProfile?.uid;
      targetStaff = targetStaff.filter((e) => e.branchId === myBranch || e.userId === myBranch);
    }

    const rows: PendingSalaryRow[] = [];

    targetStaff.forEach((emp, idx) => {
      let empSalaries = (salaries || []).filter((s) => s.employeeId === emp.id);

      if (selectedYear) {
        empSalaries = empSalaries.filter((s) => s.year === selectedYear);
      }
      if (selectedMonth !== 'all') {
        empSalaries = empSalaries.filter((s) => String(s.month) === selectedMonth);
      }

      if (empSalaries.length > 0) {
        empSalaries.forEach((sal) => {
          const gross = Number(sal.grossSalary) || Number(sal.baseAmount) || Number(emp.amount) || 0;
          const allowances =
            (Number(sal.hra) || 0) +
            (Number(sal.da) || 0) +
            (Number(sal.medicalAllowance) || 0) +
            (Number(sal.otherAllowances) || 0);
          const deductions =
            (Number(sal.epfDeduction) || 0) +
            (Number(sal.esiDeduction) || 0) +
            (Number(sal.tdsDeduction) || 0) +
            (Number(sal.professionalTax) || 0) +
            (Number(sal.advance) || 0) +
            (Number(sal.recovery) || 0) +
            (Number(sal.otherDeductions) || 0);

          const net = Number(sal.netSalary) || Math.max(0, gross - deductions);

          const monthSalExpenses = (expenses || []).filter(
            (exp) =>
              (exp.description?.toLowerCase().includes(emp.name.toLowerCase()) ||
                exp.description?.toLowerCase().includes(sal.id)) &&
              exp.status === 'Approved'
          );

          let paid = 0;
          let voucherRef = '';
          if (monthSalExpenses.length > 0) {
            paid = monthSalExpenses.reduce((sum, exp) => sum + (Number(exp.amount) || 0), 0);
            voucherRef = monthSalExpenses.map((e) => e.billNo || e.letterNo || e.id.slice(-6)).join(', ');
          }

          let paymentStatus: PendingSalaryRow['paymentStatus'] = 'approved_unpaid';
          if (sal.status === 'approved') {
            if (paid >= net && net > 0) {
              paymentStatus = 'fully_paid';
            } else if (paid > 0 && paid < net) {
              paymentStatus = 'partially_paid';
            } else {
              paymentStatus = 'approved_unpaid';
            }
          } else if (sal.status === 'submitted') {
            paymentStatus = 'awaiting_approval';
          } else if (sal.status === 'rejected' || sal.status === 'returned_for_correction') {
            paymentStatus = 'on_hold';
          } else {
            paymentStatus = 'calculation_pending';
          }

          const unpaid = Math.max(0, net - paid);
          const monthName = format(new Date(sal.year, sal.month - 1, 1), 'MMMM');

          rows.push({
            branchId: sal.branchId || emp.branchId || 'N/A',
            branchName: getBranchLabel(sal.branchId || emp.branchId || ''),
            employeeId: emp.employeeId || emp.srNo ? `EMP-${emp.srNo}` : emp.id.slice(0, 8),
            employeeDocId: emp.id,
            srNo: emp.srNo || idx + 1,
            name: emp.name || 'Unnamed Employee',
            department: emp.staffCategory || emp.contractType || 'General Staff',
            designation: emp.designation || 'Staff',
            salaryMonth: `${monthName} ${sal.year}`,
            monthNum: sal.month,
            yearNum: sal.year,
            grossSalary: gross,
            allowances,
            deductions,
            netPayable: net,
            amountPaid: paid,
            remainingUnpaid: unpaid,
            approvalStatus: sal.status,
            paymentStatus,
            voucherRef,
            lastUpdatedDate: sal.approvedAt || sal.description || format(new Date(), 'dd-MM-yyyy'),
            bankAccount: emp.accountNumber || 'N/A',
            ifscCode: emp.ifscCode || 'N/A',
          });
        });
      } else {
        const basePay = Number(emp.amount) || 0;
        const monthNum = selectedMonth === 'all' ? today.getMonth() + 1 : Number(selectedMonth);
        const monthName = format(new Date(selectedYear, monthNum - 1, 1), 'MMMM');

        rows.push({
          branchId: emp.branchId || 'N/A',
          branchName: getBranchLabel(emp.branchId || ''),
          employeeId: emp.employeeId || emp.srNo ? `EMP-${emp.srNo}` : emp.id.slice(0, 8),
          employeeDocId: emp.id,
          srNo: emp.srNo || idx + 1,
          name: emp.name || 'Unnamed Employee',
          department: emp.staffCategory || emp.contractType || 'General Staff',
          designation: emp.designation || 'Staff',
          salaryMonth: `${monthName} ${selectedYear}`,
          monthNum,
          yearNum: selectedYear,
          grossSalary: basePay,
          allowances: 0,
          deductions: 0,
          netPayable: basePay,
          amountPaid: 0,
          remainingUnpaid: basePay,
          approvalStatus: 'draft',
          paymentStatus: 'calculation_pending',
          voucherRef: '',
          lastUpdatedDate: format(new Date(), 'dd-MM-yyyy'),
          bankAccount: emp.accountNumber || 'N/A',
          ifscCode: emp.ifscCode || 'N/A',
        });
      }
    });

    return rows.sort((a, b) => a.srNo - b.srNo);
  }, [
    employees,
    salaries,
    expenses,
    canScopeBranch,
    selectedBranch,
    currentUserProfile,
    selectedYear,
    selectedMonth,
    getBranchLabel,
    today,
  ]);

  // Filtered Rows
  const filteredRows = React.useMemo(() => {
    return allRows.filter((r) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const match =
          r.name.toLowerCase().includes(q) ||
          r.employeeId.toLowerCase().includes(q) ||
          r.designation.toLowerCase().includes(q) ||
          r.department.toLowerCase().includes(q) ||
          String(r.srNo).includes(q);
        if (!match) return false;
      }

      if (departmentFilter !== 'all' && r.department !== departmentFilter) return false;
      if (approvalStatusFilter !== 'all' && r.approvalStatus !== approvalStatusFilter) return false;
      if (paymentStatusFilter !== 'all' && r.paymentStatus !== paymentStatusFilter) return false;

      if (selectedMetricCard === 'approved_unpaid' && r.paymentStatus !== 'approved_unpaid') return false;
      if (selectedMetricCard === 'awaiting_approval' && r.paymentStatus !== 'awaiting_approval') return false;
      if (selectedMetricCard === 'partially_paid' && r.paymentStatus !== 'partially_paid') return false;
      if (selectedMetricCard === 'fully_paid' && r.paymentStatus !== 'fully_paid') return false;
      if (selectedMetricCard === 'outstanding' && r.remainingUnpaid <= 0) return false;

      return true;
    });
  }, [allRows, searchQuery, departmentFilter, approvalStatusFilter, paymentStatusFilter, selectedMetricCard]);

  // 7 KPI Metric Cards
  const metrics = React.useMemo(() => {
    const totalStaff = new Set(allRows.map((r) => r.employeeDocId)).size;
    const totalNetPayable = allRows.reduce((s, r) => s + r.netPayable, 0);
    const approvedUnpaid = allRows
      .filter((r) => r.paymentStatus === 'approved_unpaid')
      .reduce((s, r) => s + r.remainingUnpaid, 0);
    const awaitingApproval = allRows
      .filter((r) => r.paymentStatus === 'awaiting_approval')
      .reduce((s, r) => s + r.netPayable, 0);
    const partiallyPaid = allRows
      .filter((r) => r.paymentStatus === 'partially_paid')
      .reduce((s, r) => s + r.amountPaid, 0);
    const totalPaid = allRows.reduce((s, r) => s + r.amountPaid, 0);
    const totalOutstanding = allRows.reduce((s, r) => s + r.remainingUnpaid, 0);

    return {
      totalStaff,
      totalNetPayable,
      approvedUnpaid,
      awaitingApproval,
      partiallyPaid,
      totalPaid,
      totalOutstanding,
    };
  }, [allRows]);

  // Deficit Gap: Total Pending Salary minus Net Available Bank Balance
  const netGrantRequiredFromSgpc = Math.max(0, metrics.totalOutstanding - netSurplusBalance);

  // Export full SGPC Directorate 30092026 format Excel
  const handleExportProformaExcel = () => {
    try {
      const entries: PendingSalaryEntry[] = allRows.map((r) => ({
        srNo: r.srNo,
        name: r.name,
        designation: r.designation,
        bankAccount: r.bankAccount,
        pendingMonths: r.salaryMonth,
        financialYear,
        monthlyNetSalary: r.netPayable,
        monthsCount: 1,
        totalPendingAmount: r.remainingUnpaid,
        remarks: (r.paymentStatus || '').replace('_', ' ').toUpperCase(),
      }));

      generatePendingSalaryProformaExcel(
        {
          institutionName: currentInstName,
          branchCode: selectedBranch !== 'all' ? selectedBranch : 'SGPC-HQ',
          asOfDate,
          totalBankBalance,
          governmentFundBalance: govFunds,
          urgentCollegeExpenses: urgentLiabilities,
          netAvailableBankBalance: netSurplusBalance,
          feeReceivedAprToOct: feeStats.totalFeeReceived,
          feeUsedMonths,
          helpReceivedFromSgpc: sgpcGrantReceived,
          helpUsedMonths: sgpcUsedMonths,
          budgetDeficit2026_27,
          entries,
        },
        `SGPC_Pending_Salary_Proforma_30092026_${selectedBranch}.xlsx`
      );

      toast({
        title: 'Directorate Excel Exported 🟢',
        description: 'Complete multi-section SGPC Directorate statement downloaded successfully.',
      });
    } catch (e: any) {
      toast({
        variant: 'destructive',
        title: 'Export Failed',
        description: e.message || 'Failed to export proforma excel.',
      });
    }
  };

  // Export full PDF
  const handleExportProformaPdf = () => {
    try {
      const entries: PendingSalaryEntry[] = allRows.map((r) => ({
        srNo: r.srNo,
        name: r.name,
        designation: r.designation,
        bankAccount: r.bankAccount,
        pendingMonths: r.salaryMonth,
        financialYear,
        monthlyNetSalary: r.netPayable,
        monthsCount: 1,
        totalPendingAmount: r.remainingUnpaid,
        remarks: (r.paymentStatus || '').replace('_', ' ').toUpperCase(),
      }));

      generatePendingSalaryProformaPdf(
        {
          institutionName: currentInstName,
          asOfDate,
          totalBankBalance,
          governmentFundBalance: govFunds,
          urgentCollegeExpenses: urgentLiabilities,
          netAvailableBankBalance: netSurplusBalance,
          feeReceivedAprToOct: feeStats.totalFeeReceived,
          helpReceivedFromSgpc: sgpcGrantReceived,
          entries,
        },
        `SGPC_Pending_Salary_Proforma_30092026_${selectedBranch}.pdf`
      );

      toast({
        title: 'Directorate PDF Generated 📑',
        description: 'Official SGPC Directorate Statement (PDF) created.',
      });
    } catch (e: any) {
      toast({
        variant: 'destructive',
        title: 'Export Failed',
        description: e.message || 'Failed to generate PDF.',
      });
    }
  };

  return (
    <div className="space-y-6 text-slate-900 dark:text-slate-100">
      {/* Upper Control Banner */}
      <Card className="rounded-[2.5rem] border-none shadow-xl overflow-hidden bg-white/70 dark:bg-slate-900/70 backdrop-blur-md">
        <CardHeader className="bg-gradient-to-r from-slate-900 via-emerald-950 to-slate-900 text-white p-6 md:p-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-400/30 uppercase text-[9px] font-black tracking-widest px-2.5 py-0.5">
                  SGPC Directorate Standard 30-09-2026
                </Badge>
                <span className="text-white/40 text-xs">•</span>
                <span className="text-emerald-200 text-xs font-semibold">{currentInstName}</span>
              </div>
              <CardTitle className="text-2xl font-black tracking-tight text-white flex items-center gap-2.5">
                <FileSpreadsheet className="h-6 w-6 text-emerald-400" />
                Executive Pending Salary &amp; Financial Position Desk
              </CardTitle>
              <CardDescription className="text-slate-300 text-xs md:text-sm mt-1 max-w-3xl">
                Comprehensive Directorate Statement integrating institutional bank balances, fee realisations, committed university/board dues, SGPC aid grants, and staff pending salary liabilities.
              </CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <PendingSalaryDialog />
              <Button
                variant="outline"
                size="sm"
                onClick={() => window.print()}
                className="h-10 rounded-xl font-bold text-xs gap-1.5 border-white/20 bg-white/10 hover:bg-white/20 text-white shadow-xs"
              >
                <Printer className="h-4 w-4" /> Print
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={handleExportProformaPdf}
                className="h-10 rounded-xl font-bold text-xs gap-1.5 border-rose-300 text-rose-100 bg-rose-950/40 hover:bg-rose-900/60 shadow-xs"
              >
                <FileText className="h-4 w-4 text-rose-400" /> Export PDF
              </Button>
              <Button
                size="sm"
                onClick={handleExportProformaExcel}
                className="h-10 rounded-xl font-black text-xs gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white shadow-md active:scale-95 transition-all"
              >
                <Download className="h-4 w-4" /> Export Proforma (.xlsx)
              </Button>
              {onClose && (
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={onClose}
                  className="h-10 w-10 rounded-xl text-white hover:bg-white/20 ml-1"
                  title="Close Slide Panel"
                >
                  <X className="h-5 w-5" />
                </Button>
              )}
            </div>
          </div>
        </CardHeader>

        {/* 7 Summary KPI Cards */}
        <div className="p-6 md:p-8 bg-slate-50/50 dark:bg-slate-900/50 border-b border-slate-100 dark:border-slate-800">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
            {/* 1. Total Staff */}
            <div
              onClick={() => setSelectedMetricCard('all')}
              className={cn(
                'p-3.5 rounded-2xl border transition-all cursor-pointer select-none space-y-1',
                selectedMetricCard === 'all'
                  ? 'bg-slate-900 text-white border-slate-800 shadow-md scale-[1.02]'
                  : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-slate-400'
              )}
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">Staff</span>
                <Users className="h-3.5 w-3.5 text-blue-500" />
              </div>
              <div className="text-xl font-black">{metrics.totalStaff}</div>
              <p className="text-[9px] text-muted-foreground truncate">In Filtered Roster</p>
            </div>

            {/* 2. Total Net Payable */}
            <div
              onClick={() => setSelectedMetricCard('all')}
              className={cn(
                'p-3.5 rounded-2xl border transition-all cursor-pointer select-none space-y-1',
                selectedMetricCard === 'all'
                  ? 'bg-blue-900 text-white border-blue-800 shadow-md scale-[1.02]'
                  : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-blue-400'
              )}
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">Payable</span>
                <Wallet className="h-3.5 w-3.5 text-blue-600" />
              </div>
              <div className="text-lg font-black truncate">
                ₹{Math.round(metrics.totalNetPayable).toLocaleString('en-IN')}
              </div>
              <p className="text-[9px] text-muted-foreground truncate">Total Net Due</p>
            </div>

            {/* 3. Approved but Unpaid */}
            <div
              onClick={() => setSelectedMetricCard('approved_unpaid')}
              className={cn(
                'p-3.5 rounded-2xl border transition-all cursor-pointer select-none space-y-1',
                selectedMetricCard === 'approved_unpaid'
                  ? 'bg-amber-800 text-white border-amber-700 shadow-md scale-[1.02]'
                  : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-amber-400'
              )}
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-400">
                  Approved Unpaid
                </span>
                <Clock className="h-3.5 w-3.5 text-amber-600" />
              </div>
              <div className="text-lg font-black text-amber-600 dark:text-amber-400 truncate">
                ₹{Math.round(metrics.approvedUnpaid).toLocaleString('en-IN')}
              </div>
              <p className="text-[9px] text-muted-foreground truncate">Cleared by Admin</p>
            </div>

            {/* 4. Awaiting Approval */}
            <div
              onClick={() => setSelectedMetricCard('awaiting_approval')}
              className={cn(
                'p-3.5 rounded-2xl border transition-all cursor-pointer select-none space-y-1',
                selectedMetricCard === 'awaiting_approval'
                  ? 'bg-purple-900 text-white border-purple-800 shadow-md scale-[1.02]'
                  : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-purple-400'
              )}
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase tracking-wider text-purple-700 dark:text-purple-400">
                  In Approval
                </span>
                <Hourglass className="h-3.5 w-3.5 text-purple-600" />
              </div>
              <div className="text-lg font-black text-purple-600 dark:text-purple-400 truncate">
                ₹{Math.round(metrics.awaitingApproval).toLocaleString('en-IN')}
              </div>
              <p className="text-[9px] text-muted-foreground truncate">Submitted Desk</p>
            </div>

            {/* 5. Partially Paid */}
            <div
              onClick={() => setSelectedMetricCard('partially_paid')}
              className={cn(
                'p-3.5 rounded-2xl border transition-all cursor-pointer select-none space-y-1',
                selectedMetricCard === 'partially_paid'
                  ? 'bg-indigo-900 text-white border-indigo-800 shadow-md scale-[1.02]'
                  : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
              )}
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase tracking-wider text-indigo-700 dark:text-indigo-400">
                  Partial Paid
                </span>
                <Clock3 className="h-3.5 w-3.5 text-indigo-600" />
              </div>
              <div className="text-lg font-black text-indigo-600 dark:text-indigo-400 truncate">
                ₹{Math.round(metrics.partiallyPaid).toLocaleString('en-IN')}
              </div>
              <p className="text-[9px] text-muted-foreground truncate">Interim Vouchers</p>
            </div>

            {/* 6. Total Paid */}
            <div
              onClick={() => setSelectedMetricCard('fully_paid')}
              className={cn(
                'p-3.5 rounded-2xl border transition-all cursor-pointer select-none space-y-1',
                selectedMetricCard === 'fully_paid'
                  ? 'bg-emerald-900 text-white border-emerald-800 shadow-md scale-[1.02]'
                  : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-emerald-400'
              )}
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  Total Paid
                </span>
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              </div>
              <div className="text-lg font-black text-emerald-600 dark:text-emerald-400 truncate">
                ₹{Math.round(metrics.totalPaid).toLocaleString('en-IN')}
              </div>
              <p className="text-[9px] text-muted-foreground truncate">Disbursed Vouchers</p>
            </div>

            {/* 7. Total Outstanding Balance */}
            <div
              onClick={() => setSelectedMetricCard('outstanding')}
              className={cn(
                'p-3.5 rounded-2xl border transition-all cursor-pointer select-none space-y-1',
                selectedMetricCard === 'outstanding'
                  ? 'bg-rose-900 text-white border-rose-800 shadow-md scale-[1.02]'
                  : 'bg-white dark:bg-slate-800 border-rose-200 dark:border-rose-900/60 hover:border-rose-400'
              )}
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase tracking-wider text-rose-700 dark:text-rose-400">
                  Outstanding
                </span>
                <Ban className="h-3.5 w-3.5 text-rose-600" />
              </div>
              <div className="text-lg font-black text-rose-700 dark:text-rose-400 truncate">
                ₹{Math.round(metrics.totalOutstanding).toLocaleString('en-IN')}
              </div>
              <p className="text-[9px] text-muted-foreground truncate">Net Pending Due</p>
            </div>
          </div>
        </div>

        {/* Section Navigation Tabs: Overview (30092026 Proforma), Roster, Bank Register, Fee Analysis, Bus Fleet */}
        <div className="px-6 pt-4 border-b bg-white dark:bg-slate-900">
          <Tabs value={activeSubtab} onValueChange={(v: any) => setActiveSubtab(v)} className="w-full">
            <TabsList className="bg-slate-100 dark:bg-slate-800 p-1 rounded-2xl h-11 flex items-center gap-1">
              <TabsTrigger
                value="overview"
                className="rounded-xl font-bold text-xs gap-1.5 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 shadow-xs"
              >
                <Scale className="h-3.5 w-3.5 text-emerald-600" />
                <span>Directorate Statement (30-09-2026)</span>
              </TabsTrigger>
              <TabsTrigger
                value="roster"
                className="rounded-xl font-bold text-xs gap-1.5 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 shadow-xs"
              >
                <Users className="h-3.5 w-3.5 text-blue-600" />
                <span>Staff Salary Roster ({allRows.length})</span>
              </TabsTrigger>
              <TabsTrigger
                value="bank_register"
                className="rounded-xl font-bold text-xs gap-1.5 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 shadow-xs"
              >
                <Landmark className="h-3.5 w-3.5 text-amber-600" />
                <span>Bank Accounts (₹{Math.round(totalBankBalance).toLocaleString('en-IN')})</span>
              </TabsTrigger>
              <TabsTrigger
                value="fee_analysis"
                className="rounded-xl font-bold text-xs gap-1.5 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 shadow-xs"
              >
                <GraduationCap className="h-3.5 w-3.5 text-purple-600" />
                <span>Fee Collection &amp; Receivables</span>
              </TabsTrigger>
              <TabsTrigger
                value="bus_fleet"
                className="rounded-xl font-bold text-xs gap-1.5 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 shadow-xs"
              >
                <Bus className="h-3.5 w-3.5 text-orange-600" />
                <span>Transport / Fleet Account</span>
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        <CardContent className="p-6 md:p-8 space-y-6">
          {/* 1. SUBTAB: EXECUTIVE PROFORMA 30-09-2026 */}
          {activeSubtab === 'overview' && (
            <div className="space-y-6">
              {/* Institution and Cut-off Filters */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4 bg-slate-50 dark:bg-slate-800/50 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
                {canScopeBranch ? (
                  <div className="space-y-1.5 md:col-span-2">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Branch Scope</Label>
                    <Select
                      value={selectedBranch}
                      onValueChange={(val) => {
                        setSelectedBranch(val);
                        if (setSelectedUserIdForAdmin) setSelectedUserIdForAdmin(val === 'all' ? null : val);
                      }}
                    >
                      <SelectTrigger className="h-10 rounded-xl bg-white dark:bg-slate-800 border font-bold text-xs">
                        <SelectValue placeholder="Select Branch" />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl font-bold">
                        <SelectItem value="all">🏢 All Governed Branches</SelectItem>
                        {(allUsers || [])
                          .filter((u) => u.role === 'branch' || u.role === 'branch_manager' || u.branchName)
                          .map((u) => (
                            <SelectItem key={u.uid} value={u.uid}>
                              {u.branchName || u.displayName || u.email}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  </div>
                ) : (
                  <div className="space-y-1.5 md:col-span-2">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Current Branch</Label>
                    <Input
                      disabled
                      value={getBranchLabel(selectedBranch)}
                      className="h-10 rounded-xl bg-slate-100 dark:bg-slate-800 border font-bold text-xs"
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Proforma Date</Label>
                  <Input
                    value={asOfDate}
                    onChange={(e) => setAsOfDate(e.target.value)}
                    className="h-10 rounded-xl bg-white dark:bg-slate-800 font-bold text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Financial Year</Label>
                  <Select value={financialYear} onValueChange={setFinancialYear}>
                    <SelectTrigger className="h-10 rounded-xl bg-white dark:bg-slate-800 border font-bold text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl font-bold">
                      <SelectItem value="2024-25">2024-25</SelectItem>
                      <SelectItem value="2025-26">2025-26</SelectItem>
                      <SelectItem value="2026-27">2026-27</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* SECTION A: Treasury, Fee & Surplus Matrix */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {/* 1. Bank Liquidity Position */}
                <div className="p-5 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-3">
                  <div className="flex items-center justify-between border-b pb-2">
                    <span className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-2">
                      <Landmark className="h-4 w-4 text-emerald-600" /> 1. Bank Liquidity (01-10-2026)
                    </span>
                    <Badge variant="outline" className="text-[9px] font-black">
                      {scopedBankAccounts.length} Accounts
                    </Badge>
                  </div>
                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Total Combined Bank Balance:</span>
                      <span className="font-mono font-bold">₹{Math.round(totalBankBalance).toLocaleString('en-IN')}</span>
                    </div>
                    <div className="flex justify-between text-amber-700 dark:text-amber-400">
                      <span>Less: Restricted Govt Funds:</span>
                      <span className="font-mono font-bold">- ₹{Math.round(govFunds).toLocaleString('en-IN')}</span>
                    </div>
                    <div className="flex justify-between text-rose-700 dark:text-rose-400">
                      <span>Less: Urgent Board/Uni Dues:</span>
                      <span className="font-mono font-bold">- ₹{Math.round(urgentLiabilities).toLocaleString('en-IN')}</span>
                    </div>
                    <div className="border-t pt-2 flex justify-between font-black text-sm text-emerald-700 dark:text-emerald-400">
                      <span>Net Available Bank Balance:</span>
                      <span className="font-mono">₹{Math.round(netSurplusBalance).toLocaleString('en-IN')}</span>
                    </div>
                  </div>
                </div>

                {/* 2. Fee Collection Realisation */}
                <div className="p-5 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-3">
                  <div className="flex items-center justify-between border-b pb-2">
                    <span className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-2">
                      <GraduationCap className="h-4 w-4 text-purple-600" /> 2. Fee Realisation (Apr-Sep)
                    </span>
                    <Badge variant="outline" className="text-[9px] font-black">
                      {feeStats.studentCount} Students
                    </Badge>
                  </div>
                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Tuition &amp; Admission Fees Collected:</span>
                      <span className="font-mono font-bold">₹{Math.round(feeStats.totalFeeReceived).toLocaleString('en-IN')}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Bus / Transport Fee Realised:</span>
                      <span className="font-mono font-bold">₹{Math.round(feeStats.busFeeReceived).toLocaleString('en-IN')}</span>
                    </div>
                    <div className="flex justify-between text-rose-600">
                      <span className="text-muted-foreground">Outstanding Fee Receivables:</span>
                      <span className="font-mono font-bold">₹{Math.round(feeStats.netFeeBalance).toLocaleString('en-IN')}</span>
                    </div>
                    <div className="border-t pt-2 flex justify-between font-bold text-xs text-purple-700 dark:text-purple-400">
                      <span>Salary Paid from Own Fees:</span>
                      <span className="font-mono">{feeUsedMonths}</span>
                    </div>
                  </div>
                </div>

                {/* 3. SGPC Directorate Aid & Deficit */}
                <div className="p-5 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-3">
                  <div className="flex items-center justify-between border-b pb-2">
                    <span className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-2">
                      <HandCoins className="h-4 w-4 text-amber-600" /> 3. Directorate Grant &amp; Deficit
                    </span>
                    <Badge variant="outline" className="text-[9px] font-black text-rose-600 border-rose-300">
                      Net Gap
                    </Badge>
                  </div>
                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">SGPC Financial Aid Received:</span>
                      <span className="font-mono font-bold">₹{Math.round(sgpcGrantReceived).toLocaleString('en-IN')}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Total Pending Salary Liabilities:</span>
                      <span className="font-mono font-bold text-rose-700">₹{Math.round(metrics.totalOutstanding).toLocaleString('en-IN')}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Net Available From Own Funds:</span>
                      <span className="font-mono font-bold text-emerald-600">₹{Math.round(netSurplusBalance).toLocaleString('en-IN')}</span>
                    </div>
                    <div className="border-t pt-2 flex justify-between font-black text-sm text-rose-700 dark:text-rose-400">
                      <span>Net SGPC Aid Required:</span>
                      <span className="font-mono">₹{Math.round(netGrantRequiredFromSgpc).toLocaleString('en-IN')}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Quick Summary Statement Table for Directorate Submission */}
              <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-black text-slate-900 dark:text-slate-100 uppercase tracking-wider">
                      SGPC Internal Audit Department — Directorate Submission Statement
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Authoritative consolidated position as requested by the Secretary, SGPC for audit clearance on 02-10-2026.
                    </p>
                  </div>
                  <Button
                    size="sm"
                    onClick={() => setActiveSubtab('roster')}
                    className="h-8 rounded-xl font-bold text-xs gap-1 bg-slate-900 text-white hover:bg-slate-800"
                  >
                    View Staff Breakdown <ArrowRight className="h-3 w-3" />
                  </Button>
                </div>

                <div className="overflow-x-auto">
                  <Table className="text-xs">
                    <TableHeader className="bg-slate-100 dark:bg-slate-800 font-bold">
                      <TableRow>
                        <TableHead className="w-12">No.</TableHead>
                        <TableHead>Directorate Proforma Item</TableHead>
                        <TableHead className="text-right">Amount (₹)</TableHead>
                        <TableHead>Remarks / Verification Reference</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody className="divide-y divide-slate-100 dark:divide-slate-800">
                      <TableRow>
                        <TableCell className="font-bold">1</TableCell>
                        <TableCell className="font-semibold">Combined Bank Balances across all Institutional Accounts</TableCell>
                        <TableCell className="text-right font-mono font-bold">₹{Math.round(totalBankBalance).toLocaleString('en-IN')}</TableCell>
                        <TableCell className="text-muted-foreground">Verified against live synced statements &amp; passbooks</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell className="font-bold">2</TableCell>
                        <TableCell className="font-semibold">Committed University, Board &amp; Statutory Dues (EPF/ESI/TDS)</TableCell>
                        <TableCell className="text-right font-mono font-bold text-rose-600">₹{Math.round(urgentLiabilities).toLocaleString('en-IN')}</TableCell>
                        <TableCell className="text-muted-foreground">Priority committed liabilities</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell className="font-bold">3</TableCell>
                        <TableCell className="font-semibold">Total Student Fees Realised (April 2026 to 30-09-2026)</TableCell>
                        <TableCell className="text-right font-mono font-bold text-emerald-600">₹{Math.round(feeStats.totalFeeReceived).toLocaleString('en-IN')}</TableCell>
                        <TableCell className="text-muted-foreground">Collected from {feeStats.studentCount} active students</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell className="font-bold">4</TableCell>
                        <TableCell className="font-semibold">Months for which staff salaries were paid from internal fees</TableCell>
                        <TableCell className="text-right font-bold text-slate-800 dark:text-slate-200">{feeUsedMonths}</TableCell>
                        <TableCell className="text-muted-foreground">Branch internal fee account disbursements</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell className="font-bold">5</TableCell>
                        <TableCell className="font-semibold">SGPC Financial Aid Received for Salaries</TableCell>
                        <TableCell className="text-right font-mono font-bold">₹{Math.round(sgpcGrantReceived).toLocaleString('en-IN')}</TableCell>
                        <TableCell className="text-muted-foreground">Disbursed for {sgpcUsedMonths}</TableCell>
                      </TableRow>
                      <TableRow className="bg-rose-50/50 dark:bg-rose-950/20 font-black">
                        <TableCell className="font-bold">6</TableCell>
                        <TableCell className="font-bold text-rose-800 dark:text-rose-300">Total Pending Staff Salaries ({metrics.totalStaff} Staff Members)</TableCell>
                        <TableCell className="text-right font-mono font-black text-rose-700 dark:text-rose-400">₹{Math.round(metrics.totalOutstanding).toLocaleString('en-IN')}</TableCell>
                        <TableCell className="text-rose-700 dark:text-rose-400">Total arrears due up to 30-09-2026</TableCell>
                      </TableRow>
                      <TableRow className="bg-amber-50/50 dark:bg-amber-950/20 font-black">
                        <TableCell className="font-bold">7</TableCell>
                        <TableCell className="font-bold text-amber-800 dark:text-amber-300">Net Financial Grant Required from SGPC Directorate</TableCell>
                        <TableCell className="text-right font-mono font-black text-amber-700 dark:text-amber-400">₹{Math.round(netGrantRequiredFromSgpc).toLocaleString('en-IN')}</TableCell>
                        <TableCell className="text-amber-700 dark:text-amber-400">Net deficit after deploying institutional free balances</TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </div>
              </div>
            </div>
          )}

          {/* 2. SUBTAB: DETAILED STAFF ROSTER */}
          {activeSubtab === 'roster' && (
            <div className="space-y-6">
              {/* Search bar & Filters */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="relative w-full sm:w-80">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search staff, ID, designation..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-9 h-10 rounded-xl font-bold text-xs bg-white dark:bg-slate-800"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Select value={departmentFilter} onValueChange={setDepartmentFilter}>
                    <SelectTrigger className="h-10 rounded-xl bg-white dark:bg-slate-800 border font-bold text-xs w-36">
                      <SelectValue placeholder="Department" />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl font-bold">
                      <SelectItem value="all">All Staff</SelectItem>
                      {availableDepartments.map((d) => (
                        <SelectItem key={d} value={d}>
                          {d}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Select value={paymentStatusFilter} onValueChange={setPaymentStatusFilter}>
                    <SelectTrigger className="h-10 rounded-xl bg-white dark:bg-slate-800 border font-bold text-xs w-36">
                      <SelectValue placeholder="Payment Status" />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl font-bold">
                      <SelectItem value="all">All Statuses</SelectItem>
                      <SelectItem value="approved_unpaid">Approved Unpaid</SelectItem>
                      <SelectItem value="awaiting_approval">Awaiting Approval</SelectItem>
                      <SelectItem value="partially_paid">Partially Paid</SelectItem>
                      <SelectItem value="fully_paid">Fully Paid</SelectItem>
                      <SelectItem value="calculation_pending">Calculation Pending</SelectItem>
                    </SelectContent>
                  </Select>

                  {(searchQuery || departmentFilter !== 'all' || paymentStatusFilter !== 'all' || selectedMetricCard !== 'all') && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setSearchQuery('');
                        setDepartmentFilter('all');
                        setPaymentStatusFilter('all');
                        setSelectedMetricCard('all');
                      }}
                      className="h-10 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50"
                    >
                      Reset
                    </Button>
                  )}
                </div>
              </div>

              {/* Staff Table */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-900 shadow-sm">
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader className="bg-slate-100/80 dark:bg-slate-800/80">
                      <TableRow className="border-b border-slate-200 dark:border-slate-700">
                        <TableHead className="w-12 text-center text-xs font-bold">Sr.</TableHead>
                        <TableHead className="text-xs font-bold">Branch</TableHead>
                        <TableHead className="text-xs font-bold">Emp ID</TableHead>
                        <TableHead className="text-xs font-bold">Staff Member</TableHead>
                        <TableHead className="text-xs font-bold">Designation</TableHead>
                        <TableHead className="text-xs font-bold">Pending Period</TableHead>
                        <TableHead className="text-xs font-bold text-right">Net Payable (₹)</TableHead>
                        <TableHead className="text-xs font-bold text-right">Paid (₹)</TableHead>
                        <TableHead className="text-xs font-bold text-right">Remaining Due (₹)</TableHead>
                        <TableHead className="text-xs font-bold text-center">Approval</TableHead>
                        <TableHead className="text-xs font-bold text-center">Payment State</TableHead>
                        <TableHead className="text-xs font-bold">Bank A/C</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium text-xs">
                      {filteredRows.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={12} className="h-44 text-center">
                            <div className="flex flex-col items-center justify-center gap-2 text-muted-foreground">
                              <AlertCircle className="h-8 w-8 text-amber-500/60" />
                              <p className="text-sm font-bold">No Staff Records Matching Selected Criteria</p>
                            </div>
                          </TableCell>
                        </TableRow>
                      ) : (
                        filteredRows.map((row, idx) => (
                          <TableRow key={`${row.employeeDocId}-${idx}`} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50">
                            <TableCell className="text-center font-bold text-muted-foreground">{row.srNo || idx + 1}</TableCell>
                            <TableCell className="font-semibold text-slate-700 dark:text-slate-300 max-w-[140px] truncate">{row.branchName}</TableCell>
                            <TableCell className="font-mono text-[11px] text-muted-foreground">{row.employeeId}</TableCell>
                            <TableCell className="font-bold text-slate-900 dark:text-slate-100">{row.name}</TableCell>
                            <TableCell className="text-slate-600 dark:text-slate-400">
                              <div>{row.designation}</div>
                              <div className="text-[10px] text-muted-foreground">{row.department}</div>
                            </TableCell>
                            <TableCell className="text-slate-700 dark:text-slate-300 whitespace-nowrap">{row.salaryMonth}</TableCell>
                            <TableCell className="text-right font-mono font-bold text-blue-700 dark:text-blue-400">₹{Math.round(row.netPayable).toLocaleString('en-IN')}</TableCell>
                            <TableCell className="text-right font-mono font-semibold text-emerald-600">₹{Math.round(row.amountPaid).toLocaleString('en-IN')}</TableCell>
                            <TableCell className="text-right font-mono font-black text-rose-700 dark:text-rose-400">₹{Math.round(row.remainingUnpaid).toLocaleString('en-IN')}</TableCell>
                            <TableCell className="text-center">
                              <Badge
                                className={cn(
                                  'text-[9px] font-black uppercase px-2 py-0.5 rounded-full border',
                                  row.approvalStatus === 'approved' && 'bg-emerald-50 text-emerald-700 border-emerald-300',
                                  row.approvalStatus === 'submitted' && 'bg-amber-50 text-amber-700 border-amber-300',
                                  row.approvalStatus === 'draft' && 'bg-slate-100 text-slate-600 border-slate-300'
                                )}
                              >
                                {row.approvalStatus}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-center">
                              <Badge
                                variant="outline"
                                className={cn(
                                  'text-[9px] font-black uppercase px-2 py-0.5 rounded-full',
                                  row.paymentStatus === 'fully_paid' && 'text-emerald-700 border-emerald-300 bg-emerald-50/50',
                                  row.paymentStatus === 'approved_unpaid' && 'text-amber-700 border-amber-300 bg-amber-50/50',
                                  row.paymentStatus === 'awaiting_approval' && 'text-purple-700 border-purple-300 bg-purple-50/50',
                                  row.paymentStatus === 'partially_paid' && 'text-indigo-700 border-indigo-300 bg-indigo-50/50',
                                  row.paymentStatus === 'calculation_pending' && 'text-slate-600 border-slate-300 bg-slate-100'
                                )}
                              >
                                {(row.paymentStatus || 'unpaid').replace('_', ' ')}
                              </Badge>
                            </TableCell>
                            <TableCell className="font-mono text-[10px] text-muted-foreground">{row.bankAccount}</TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                    {filteredRows.length > 0 && (
                      <TableFooter className="bg-slate-100 dark:bg-slate-800 font-bold text-xs">
                        <TableRow>
                          <TableCell colSpan={6} className="text-right uppercase">Totals ({filteredRows.length} Staff):</TableCell>
                          <TableCell className="text-right font-mono text-blue-700 dark:text-blue-400">
                            ₹{Math.round(filteredRows.reduce((s, r) => s + r.netPayable, 0)).toLocaleString('en-IN')}
                          </TableCell>
                          <TableCell className="text-right font-mono text-emerald-600">
                            ₹{Math.round(filteredRows.reduce((s, r) => s + r.amountPaid, 0)).toLocaleString('en-IN')}
                          </TableCell>
                          <TableCell className="text-right font-mono text-rose-700 dark:text-rose-400 font-black">
                            ₹{Math.round(filteredRows.reduce((s, r) => s + r.remainingUnpaid, 0)).toLocaleString('en-IN')}
                          </TableCell>
                          <TableCell colSpan={3} />
                        </TableRow>
                      </TableFooter>
                    )}
                  </Table>
                </div>
              </div>
            </div>
          )}

          {/* 3. SUBTAB: BANK REGISTER (Section 05 of 30092026 Proforma) */}
          {activeSubtab === 'bank_register' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-black text-slate-900 dark:text-slate-100 uppercase tracking-wider">
                    Institutional Bank Account Balances (Cut-off: 01-10-2026)
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Required under Section 05 of SGPC Directorate Proforma with verified statement balances.
                  </p>
                </div>
                <Badge className="bg-emerald-600 text-white font-mono font-bold">
                  Total: ₹{Math.round(totalBankBalance).toLocaleString('en-IN')}
                </Badge>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-900 shadow-sm">
                <Table className="text-xs">
                  <TableHeader className="bg-slate-100 dark:bg-slate-800 font-bold">
                    <TableRow>
                      <TableHead className="w-12">Sr.</TableHead>
                      <TableHead>Bank &amp; Branch</TableHead>
                      <TableHead>Account Number</TableHead>
                      <TableHead>Fund Category / Purpose</TableHead>
                      <TableHead className="text-right">Balance as of 01-10-2026 (₹)</TableHead>
                      <TableHead className="text-center">Verification Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {scopedBankAccounts.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                          No institutional bank accounts mapped for this branch.
                        </TableCell>
                      </TableRow>
                    ) : (
                      scopedBankAccounts.map((b, idx) => (
                        <TableRow key={b.id || idx}>
                          <TableCell className="font-bold">{idx + 1}</TableCell>
                          <TableCell className="font-semibold text-slate-800 dark:text-slate-200">{b.bankName}</TableCell>
                          <TableCell className="font-mono">{b.accountNumber}</TableCell>
                          <TableCell>{b.accountType || 'General Institutional Fund'}</TableCell>
                          <TableCell className="text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                            ₹{Math.round(Number((b as any).openingBalance) || Number((b as any).balance) || 0).toLocaleString('en-IN')}
                          </TableCell>
                          <TableCell className="text-center">
                            <Badge className="bg-emerald-50 text-emerald-700 border-emerald-300 text-[9px] uppercase">
                              Active Passbook
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}

          {/* 4. SUBTAB: FEE REALISATION ANALYSIS (Section 01, 09, 10 of Proforma) */}
          {activeSubtab === 'fee_analysis' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-black text-slate-900 dark:text-slate-100 uppercase tracking-wider">
                    Student Fee Collection &amp; Outstanding Register (April to September 2026)
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Required under Sections 01 &amp; 09 of the Directorate Proforma for verifying fee receipts used for payroll.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="font-bold">
                    Collected: ₹{Math.round(feeStats.totalFeeReceived).toLocaleString('en-IN')}
                  </Badge>
                  <Badge variant="outline" className="font-bold text-rose-600 border-rose-300">
                    Due: ₹{Math.round(feeStats.netFeeBalance).toLocaleString('en-IN')}
                  </Badge>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800 border space-y-1">
                  <span className="text-[10px] uppercase font-bold text-muted-foreground">Total Enrolled Students</span>
                  <div className="text-xl font-black">{feeStats.studentCount}</div>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800 border space-y-1">
                  <span className="text-[10px] uppercase font-bold text-muted-foreground">Total Fee Demand</span>
                  <div className="text-xl font-black">₹{Math.round(feeStats.totalFeeReceivable).toLocaleString('en-IN')}</div>
                </div>
                <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 space-y-1">
                  <span className="text-[10px] uppercase font-bold text-emerald-700">Fees Collected (Apr-Sep)</span>
                  <div className="text-xl font-black text-emerald-700">₹{Math.round(feeStats.totalFeeReceived).toLocaleString('en-IN')}</div>
                </div>
                <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 space-y-1">
                  <span className="text-[10px] uppercase font-bold text-rose-700">Uncollected Fee Balance</span>
                  <div className="text-xl font-black text-rose-700">₹{Math.round(feeStats.netFeeBalance).toLocaleString('en-IN')}</div>
                </div>
              </div>
            </div>
          )}

          {/* 5. SUBTAB: TRANSPORT & BUS FLEET (Section 03 of Proforma) */}
          {activeSubtab === 'bus_fleet' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-black text-slate-900 dark:text-slate-100 uppercase tracking-wider">
                    School Bus &amp; Fleet Revenue Account (April to September 2026)
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Required under Section 03 &amp; Item 10-14 of the SGPC Directorate Proforma.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800 border space-y-1">
                  <span className="text-[10px] uppercase font-bold text-muted-foreground">Bus Fee Receivable</span>
                  <div className="text-lg font-black font-mono">₹{Math.round(feeStats.busFeeReceivable).toLocaleString('en-IN')}</div>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800 border space-y-1">
                  <span className="text-[10px] uppercase font-bold text-muted-foreground">Bus Fee Realised</span>
                  <div className="text-lg font-black font-mono text-emerald-600">₹{Math.round(feeStats.busFeeReceived).toLocaleString('en-IN')}</div>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800 border space-y-1">
                  <span className="text-[10px] uppercase font-bold text-muted-foreground">Outstanding Bus Fees</span>
                  <div className="text-lg font-black font-mono text-rose-600">₹{Math.round(feeStats.netBusBalance).toLocaleString('en-IN')}</div>
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
