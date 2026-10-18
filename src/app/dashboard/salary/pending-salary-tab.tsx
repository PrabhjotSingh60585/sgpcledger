'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import type { Employee, Salary } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from '@/components/ui/table';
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
  ExternalLink,
} from 'lucide-react';
import { format } from 'date-fns';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { PendingSalaryDialog } from '@/components/salary/pending-salary-dialog';
import { cn } from '@/lib/utils';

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

export default function PendingSalaryTab() {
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
  } = useData();

  const { toast } = useToast();

  const isAdmin = currentUserRole === 'admin';
  const isExecutive = currentUserRole === 'executive';
  const canScopeBranch = isAdmin || isExecutive;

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

  // Column Selector state
  const [visibleColumns, setVisibleColumns] = React.useState<{ [key: string]: boolean }>({
    branch: true,
    empId: true,
    staffName: true,
    designation: true,
    month: true,
    grossSalary: true,
    deductions: true,
    netPayable: true,
    amountPaid: true,
    remainingUnpaid: true,
    approvalStatus: true,
    paymentStatus: true,
    bankAccount: false,
    voucherRef: false,
    updatedAt: false,
  });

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
      return b?.branchName || b?.displayName || currentUserProfile?.branchName || 'SGPC Directorate Branch';
    },
    [allUsers, currentUserProfile]
  );

  // Departments list from employees
  const availableDepartments = React.useMemo(() => {
    const deps = new Set<string>();
    (employees || []).forEach((e) => {
      if (e.staffCategory) deps.add(e.staffCategory);
      if (e.contractType) deps.add(e.contractType);
    });
    return Array.from(deps);
  }, [employees]);

  // Build authoritative Pending Salary Rows
  const allRows: PendingSalaryRow[] = React.useMemo(() => {
    // 1. Filter employees by authorized branch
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
      // Find all salaries for this employee for selected year & month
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

          // Payment resolution against actual expenses / payment vouchers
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

          // If salary status is approved and fully cleared in finance vouchers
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
        // Staff member with no salary entry processed yet for this month/year -> calculation pending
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

  // Apply Search, Department, Status, and Metric Card Filters
  const filteredRows = React.useMemo(() => {
    return allRows.filter((r) => {
      // 1. Search Query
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

      // 2. Department
      if (departmentFilter !== 'all' && r.department !== departmentFilter) {
        return false;
      }

      // 3. Approval Status
      if (approvalStatusFilter !== 'all' && r.approvalStatus !== approvalStatusFilter) {
        return false;
      }

      // 4. Payment Status
      if (paymentStatusFilter !== 'all' && r.paymentStatus !== paymentStatusFilter) {
        return false;
      }

      // 5. Metric Card Click Filter
      if (selectedMetricCard === 'approved_unpaid' && r.paymentStatus !== 'approved_unpaid') {
        return false;
      }
      if (selectedMetricCard === 'awaiting_approval' && r.paymentStatus !== 'awaiting_approval') {
        return false;
      }
      if (selectedMetricCard === 'partially_paid' && r.paymentStatus !== 'partially_paid') {
        return false;
      }
      if (selectedMetricCard === 'fully_paid' && r.paymentStatus !== 'fully_paid') {
        return false;
      }
      if (selectedMetricCard === 'outstanding' && r.remainingUnpaid <= 0) {
        return false;
      }

      return true;
    });
  }, [allRows, searchQuery, departmentFilter, approvalStatusFilter, paymentStatusFilter, selectedMetricCard]);

  // 7 KPI Metric Cards (Calculated directly from allRows in scope)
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

  // Export to Excel (.xlsx)
  const handleExportExcel = () => {
    try {
      const rows = filteredRows.map((r, idx) => ({
        'Sr. No.': r.srNo || idx + 1,
        'Branch / Institution': r.branchName,
        'Employee ID': r.employeeId,
        'Staff Name': r.name,
        'Department': r.department,
        'Designation': r.designation,
        'Salary Month': r.salaryMonth,
        'Gross Salary (₹)': r.grossSalary,
        'Allowances (₹)': r.allowances,
        'Deductions (₹)': r.deductions,
        'Net Payable (₹)': r.netPayable,
        'Amount Paid (₹)': r.amountPaid,
        'Remaining Unpaid (₹)': r.remainingUnpaid,
        'Approval Status': r.approvalStatus.toUpperCase(),
        'Payment Status': r.paymentStatus.replace('_', ' ').toUpperCase(),
        'Bank Account': r.bankAccount,
        'Voucher Ref': r.voucherRef || 'N/A',
        'Last Updated': r.lastUpdatedDate,
      }));

      const ws = XLSX.utils.json_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Pending Salaries');
      XLSX.writeFile(
        wb,
        `SGPC_Pending_Salary_Report_${selectedYear}_${selectedMonth}_${format(new Date(), 'yyyyMMdd_HHmm')}.xlsx`
      );

      toast({
        title: 'Report Exported Successfully 📊',
        description: `Exported ${filteredRows.length} filtered pending salary records to Excel.`,
      });
    } catch (e: any) {
      toast({
        variant: 'destructive',
        title: 'Export Failed',
        description: e.message || 'Failed to export Excel report.',
      });
    }
  };

  // Export to PDF
  const handleExportPdf = () => {
    try {
      const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });

      // Title & Header
      doc.setFontSize(16);
      doc.text('SGPC Directorate of Education — Pending Salary Statement', 40, 40);
      doc.setFontSize(10);
      doc.text(`Generated: ${format(new Date(), 'dd MMMM yyyy, hh:mm a')} | Year: ${selectedYear}`, 40, 58);
      doc.text(`Scope: ${selectedBranch === 'all' ? 'All Branches' : getBranchLabel(selectedBranch)}`, 40, 72);

      const tableData = filteredRows.map((r, idx) => [
        r.srNo || idx + 1,
        r.name,
        r.designation,
        r.salaryMonth,
        `₹${Math.round(r.grossSalary).toLocaleString('en-IN')}`,
        `₹${Math.round(r.deductions).toLocaleString('en-IN')}`,
        `₹${Math.round(r.netPayable).toLocaleString('en-IN')}`,
        `₹${Math.round(r.amountPaid).toLocaleString('en-IN')}`,
        `₹${Math.round(r.remainingUnpaid).toLocaleString('en-IN')}`,
        r.approvalStatus.toUpperCase(),
        r.paymentStatus.replace('_', ' ').toUpperCase(),
      ]);

      autoTable(doc, {
        startY: 85,
        head: [
          [
            'Sr.',
            'Staff Name',
            'Designation',
            'Month',
            'Gross',
            'Deductions',
            'Net Due',
            'Paid',
            'Remaining',
            'Approval',
            'Status',
          ],
        ],
        body: tableData,
        theme: 'striped',
        styles: { fontSize: 8, cellPadding: 3 },
        headStyles: { fillColor: [15, 23, 42], textColor: 255, fontStyle: 'bold' },
      });

      doc.save(`SGPC_Pending_Salary_Report_${format(new Date(), 'yyyyMMdd_HHmm')}.pdf`);

      toast({
        title: 'PDF Export Complete 📑',
        description: 'Detailed Pending Salary Statement downloaded successfully.',
      });
    } catch (e: any) {
      toast({
        variant: 'destructive',
        title: 'PDF Generation Error',
        description: e.message || 'Failed to generate PDF.',
      });
    }
  };

  // Print Friendly Action
  const handlePrint = () => {
    window.print();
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
                  Live Branch Payroll Engine
                </Badge>
                <span className="text-white/40 text-xs">•</span>
                <span className="text-emerald-200 text-xs font-semibold">
                  {canScopeBranch && selectedBranch === 'all'
                    ? 'All Governed Branches'
                    : getBranchLabel(selectedBranch)}
                </span>
              </div>
              <CardTitle className="text-2xl font-black tracking-tight text-white flex items-center gap-2.5">
                <FileSpreadsheet className="h-6 w-6 text-emerald-400" />
                Pending Salary Report Maker
              </CardTitle>
              <CardDescription className="text-slate-300 text-xs md:text-sm mt-1">
                Data-driven institutional salary reports derived directly from live employee rosters, approved payroll
                vouchers and branch treasury allocations.
              </CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <PendingSalaryDialog />
              <Button
                variant="outline"
                size="sm"
                onClick={handlePrint}
                className="h-10 rounded-xl font-bold text-xs gap-1.5 border-white/20 bg-white/10 hover:bg-white/20 text-white shadow-xs"
              >
                <Printer className="h-4 w-4" /> Print
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={handleExportPdf}
                className="h-10 rounded-xl font-bold text-xs gap-1.5 border-rose-300 text-rose-100 bg-rose-950/40 hover:bg-rose-900/60 shadow-xs"
              >
                <FileText className="h-4 w-4 text-rose-400" /> Export PDF
              </Button>
              <Button
                size="sm"
                onClick={handleExportExcel}
                className="h-10 rounded-xl font-black text-xs gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white shadow-md active:scale-95 transition-all"
              >
                <Download className="h-4 w-4" /> Export Excel (.xlsx)
              </Button>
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
              <p className="text-[9px] text-muted-foreground truncate">Total Net Gross-Ded</p>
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

        {/* Dynamic Filter Strip & Column Customizer */}
        <CardContent className="p-6 md:p-8 space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-6 gap-4">
            {/* Branch Selector (if Admin or Executive) */}
            {canScopeBranch ? (
              <div className="space-y-1.5 md:col-span-2">
                <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Branch Scope</Label>
                <Select
                  value={selectedBranch}
                  onValueChange={(val) => {
                    setSelectedBranch(val);
                    if (setSelectedUserIdForAdmin) {
                      setSelectedUserIdForAdmin(val === 'all' ? null : val);
                    }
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

            {/* Financial Year */}
            <div className="space-y-1.5">
              <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Year</Label>
              <Select value={String(selectedYear)} onValueChange={(v) => setSelectedYear(Number(v))}>
                <SelectTrigger className="h-10 rounded-xl bg-white dark:bg-slate-800 border font-bold text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-xl font-bold">
                  {[2024, 2025, 2026, 2027].map((y) => (
                    <SelectItem key={y} value={String(y)}>
                      {y}-{y + 1}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Salary Month */}
            <div className="space-y-1.5">
              <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Salary Month</Label>
              <Select value={selectedMonth} onValueChange={setSelectedMonth}>
                <SelectTrigger className="h-10 rounded-xl bg-white dark:bg-slate-800 border font-bold text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-xl font-bold">
                  <SelectItem value="all">All Months</SelectItem>
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                    <SelectItem key={m} value={String(m)}>
                      {format(new Date(2025, m - 1, 1), 'MMMM')}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Department Filter */}
            <div className="space-y-1.5">
              <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Department</Label>
              <Select value={departmentFilter} onValueChange={setDepartmentFilter}>
                <SelectTrigger className="h-10 rounded-xl bg-white dark:bg-slate-800 border font-bold text-xs">
                  <SelectValue />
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
            </div>

            {/* Payment Status Filter */}
            <div className="space-y-1.5">
              <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Payment Status</Label>
              <Select value={paymentStatusFilter} onValueChange={setPaymentStatusFilter}>
                <SelectTrigger className="h-10 rounded-xl bg-white dark:bg-slate-800 border font-bold text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-xl font-bold">
                  <SelectItem value="all">All Statuses</SelectItem>
                  <SelectItem value="approved_unpaid">Approved Unpaid</SelectItem>
                  <SelectItem value="awaiting_approval">Awaiting Approval</SelectItem>
                  <SelectItem value="partially_paid">Partially Paid</SelectItem>
                  <SelectItem value="fully_paid">Fully Paid</SelectItem>
                  <SelectItem value="calculation_pending">Calculation Pending</SelectItem>
                  <SelectItem value="on_hold">On Hold</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Search bar & Column Selector */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2">
            <div className="relative w-full sm:w-80">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search staff, ID, designation..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 h-10 rounded-xl font-bold text-xs bg-white dark:bg-slate-800"
              />
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
              {/* Column Selection Popover */}
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-10 rounded-xl font-bold text-xs gap-1.5 bg-white dark:bg-slate-800"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    <span>Columns</span>
                    <ChevronDown className="h-3 w-3 opacity-60" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent align="end" className="w-56 p-3 rounded-2xl space-y-2">
                  <div className="text-[10px] font-black uppercase text-muted-foreground px-1 pb-1 border-b">
                    Toggle Table Columns
                  </div>
                  <div className="space-y-1.5 max-h-60 overflow-y-auto">
                    {Object.entries({
                      branch: 'Branch / School',
                      empId: 'Employee ID',
                      staffName: 'Staff Name',
                      designation: 'Designation & Dept',
                      month: 'Salary Month',
                      grossSalary: 'Gross Salary',
                      deductions: 'Deductions (EPF/TDS)',
                      netPayable: 'Net Payable',
                      amountPaid: 'Paid Amount',
                      remainingUnpaid: 'Remaining Unpaid',
                      approvalStatus: 'Approval Status',
                      paymentStatus: 'Payment Status',
                      bankAccount: 'Bank Account',
                      voucherRef: 'Payment Voucher',
                      updatedAt: 'Last Updated',
                    }).map(([key, label]) => (
                      <label
                        key={key}
                        className="flex items-center gap-2 px-2 py-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer text-xs font-semibold"
                      >
                        <Checkbox
                          checked={visibleColumns[key] ?? true}
                          onCheckedChange={(checked) =>
                            setVisibleColumns((prev) => ({ ...prev, [key]: !!checked }))
                          }
                        />
                        <span>{label}</span>
                      </label>
                    ))}
                  </div>
                </PopoverContent>
              </Popover>

              {/* Reset Filters button */}
              {(searchQuery ||
                departmentFilter !== 'all' ||
                paymentStatusFilter !== 'all' ||
                selectedMetricCard !== 'all') && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSearchQuery('');
                    setDepartmentFilter('all');
                    setPaymentStatusFilter('all');
                    setSelectedMetricCard('all');
                  }}
                  className="h-10 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                >
                  Clear Filters
                </Button>
              )}
            </div>
          </div>

          {/* Detailed Data Table */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-900 shadow-sm">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="bg-slate-100/80 dark:bg-slate-800/80">
                  <TableRow className="border-b border-slate-200 dark:border-slate-700">
                    <TableHead className="w-12 text-center text-xs font-bold">Sr.</TableHead>
                    {visibleColumns.branch && <TableHead className="text-xs font-bold">Branch</TableHead>}
                    {visibleColumns.empId && <TableHead className="text-xs font-bold">Emp ID</TableHead>}
                    {visibleColumns.staffName && <TableHead className="text-xs font-bold">Staff Member</TableHead>}
                    {visibleColumns.designation && <TableHead className="text-xs font-bold">Designation</TableHead>}
                    {visibleColumns.month && <TableHead className="text-xs font-bold">Month</TableHead>}
                    {visibleColumns.grossSalary && (
                      <TableHead className="text-xs font-bold text-right">Gross (₹)</TableHead>
                    )}
                    {visibleColumns.deductions && (
                      <TableHead className="text-xs font-bold text-right">Deductions (₹)</TableHead>
                    )}
                    {visibleColumns.netPayable && (
                      <TableHead className="text-xs font-bold text-right">Net Payable (₹)</TableHead>
                    )}
                    {visibleColumns.amountPaid && (
                      <TableHead className="text-xs font-bold text-right">Paid (₹)</TableHead>
                    )}
                    {visibleColumns.remainingUnpaid && (
                      <TableHead className="text-xs font-bold text-right">Remaining Due (₹)</TableHead>
                    )}
                    {visibleColumns.approvalStatus && (
                      <TableHead className="text-xs font-bold text-center">Approval</TableHead>
                    )}
                    {visibleColumns.paymentStatus && (
                      <TableHead className="text-xs font-bold text-center">Payment State</TableHead>
                    )}
                    {visibleColumns.bankAccount && <TableHead className="text-xs font-bold">Bank A/C</TableHead>}
                    {visibleColumns.voucherRef && <TableHead className="text-xs font-bold">Voucher Ref</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium text-xs">
                  {filteredRows.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={14} className="h-44 text-center">
                        <div className="flex flex-col items-center justify-center gap-2 text-muted-foreground">
                          <AlertCircle className="h-8 w-8 text-amber-500/60" />
                          <p className="text-sm font-bold">No Pending Salary Records Matching Criteria</p>
                          <p className="text-xs text-muted-foreground">
                            Try adjusting branch scoping, department filters or search query.
                          </p>
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredRows.map((row, idx) => (
                      <TableRow
                        key={`${row.employeeDocId}-${row.monthNum}-${row.yearNum}-${idx}`}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors"
                      >
                        <TableCell className="text-center font-bold text-muted-foreground">
                          {row.srNo || idx + 1}
                        </TableCell>
                        {visibleColumns.branch && (
                          <TableCell className="font-semibold text-slate-700 dark:text-slate-300 max-w-[140px] truncate">
                            {row.branchName}
                          </TableCell>
                        )}
                        {visibleColumns.empId && (
                          <TableCell className="font-mono text-[11px] text-muted-foreground">{row.employeeId}</TableCell>
                        )}
                        {visibleColumns.staffName && (
                          <TableCell className="font-bold text-slate-900 dark:text-slate-100">{row.name}</TableCell>
                        )}
                        {visibleColumns.designation && (
                          <TableCell className="text-slate-600 dark:text-slate-400">
                            <div>{row.designation}</div>
                            <div className="text-[10px] text-muted-foreground">{row.department}</div>
                          </TableCell>
                        )}
                        {visibleColumns.month && (
                          <TableCell className="text-slate-700 dark:text-slate-300 whitespace-nowrap">
                            {row.salaryMonth}
                          </TableCell>
                        )}
                        {visibleColumns.grossSalary && (
                          <TableCell className="text-right font-mono font-semibold">
                            ₹{Math.round(row.grossSalary).toLocaleString('en-IN')}
                          </TableCell>
                        )}
                        {visibleColumns.deductions && (
                          <TableCell className="text-right font-mono text-rose-600">
                            ₹{Math.round(row.deductions).toLocaleString('en-IN')}
                          </TableCell>
                        )}
                        {visibleColumns.netPayable && (
                          <TableCell className="text-right font-mono font-bold text-blue-700 dark:text-blue-400">
                            ₹{Math.round(row.netPayable).toLocaleString('en-IN')}
                          </TableCell>
                        )}
                        {visibleColumns.amountPaid && (
                          <TableCell className="text-right font-mono font-semibold text-emerald-600">
                            ₹{Math.round(row.amountPaid).toLocaleString('en-IN')}
                          </TableCell>
                        )}
                        {visibleColumns.remainingUnpaid && (
                          <TableCell className="text-right font-mono font-black text-rose-700 dark:text-rose-400">
                            ₹{Math.round(row.remainingUnpaid).toLocaleString('en-IN')}
                          </TableCell>
                        )}
                        {visibleColumns.approvalStatus && (
                          <TableCell className="text-center">
                            <Badge
                              className={cn(
                                'text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full border',
                                row.approvalStatus === 'approved' &&
                                  'bg-emerald-50 text-emerald-700 border-emerald-300',
                                row.approvalStatus === 'submitted' &&
                                  'bg-amber-50 text-amber-700 border-amber-300',
                                row.approvalStatus === 'draft' &&
                                  'bg-slate-100 text-slate-600 border-slate-300',
                                (row.approvalStatus === 'rejected' || row.approvalStatus === 'returned_for_correction') &&
                                  'bg-rose-50 text-rose-700 border-rose-300'
                              )}
                            >
                              {row.approvalStatus}
                            </Badge>
                          </TableCell>
                        )}
                        {visibleColumns.paymentStatus && (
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
                              {row.paymentStatus.replace('_', ' ')}
                            </Badge>
                          </TableCell>
                        )}
                        {visibleColumns.bankAccount && (
                          <TableCell className="font-mono text-[10px] text-muted-foreground">{row.bankAccount}</TableCell>
                        )}
                        {visibleColumns.voucherRef && (
                          <TableCell className="font-mono text-[10px] text-muted-foreground">
                            {row.voucherRef || 'N/A'}
                          </TableCell>
                        )}
                      </TableRow>
                    ))
                  )}
                </TableBody>
                {filteredRows.length > 0 && (
                  <TableFooter className="bg-slate-100 dark:bg-slate-800 font-bold text-xs">
                    <TableRow>
                      <TableCell colSpan={visibleColumns.branch ? 5 : 4} className="text-right uppercase">
                        Totals ({filteredRows.length} Entries):
                      </TableCell>
                      {visibleColumns.month && <TableCell />}
                      {visibleColumns.grossSalary && (
                        <TableCell className="text-right font-mono">
                          ₹{Math.round(filteredRows.reduce((s, r) => s + r.grossSalary, 0)).toLocaleString('en-IN')}
                        </TableCell>
                      )}
                      {visibleColumns.deductions && (
                        <TableCell className="text-right font-mono text-rose-600">
                          ₹{Math.round(filteredRows.reduce((s, r) => s + r.deductions, 0)).toLocaleString('en-IN')}
                        </TableCell>
                      )}
                      {visibleColumns.netPayable && (
                        <TableCell className="text-right font-mono text-blue-700 dark:text-blue-400">
                          ₹{Math.round(filteredRows.reduce((s, r) => s + r.netPayable, 0)).toLocaleString('en-IN')}
                        </TableCell>
                      )}
                      {visibleColumns.amountPaid && (
                        <TableCell className="text-right font-mono text-emerald-600">
                          ₹{Math.round(filteredRows.reduce((s, r) => s + r.amountPaid, 0)).toLocaleString('en-IN')}
                        </TableCell>
                      )}
                      {visibleColumns.remainingUnpaid && (
                        <TableCell className="text-right font-mono text-rose-700 dark:text-rose-400 font-black">
                          ₹{Math.round(filteredRows.reduce((s, r) => s + r.remainingUnpaid, 0)).toLocaleString('en-IN')}
                        </TableCell>
                      )}
                      {visibleColumns.approvalStatus && <TableCell />}
                      {visibleColumns.paymentStatus && <TableCell />}
                      {visibleColumns.bankAccount && <TableCell />}
                      {visibleColumns.voucherRef && <TableCell />}
                    </TableRow>
                  </TableFooter>
                )}
              </Table>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
