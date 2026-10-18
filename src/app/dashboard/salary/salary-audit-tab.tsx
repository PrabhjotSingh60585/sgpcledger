'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import type { Employee, Salary, Shift, EmployeeGroup } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Download,
  Search,
  CheckCircle2,
  AlertTriangle,
  FileSpreadsheet,
  Calendar,
  Filter,
  ShieldCheck,
  Building2,
  RotateCcw,
  Sparkles,
  Landmark,
} from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { format, getDaysInMonth } from 'date-fns';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { getAuditStatus, SalaryMismatchPopover } from './full-review-tab';
import { StatutoryPaymentDialog } from '@/components/salary/statutory-payment-dialog';
import * as XLSX from 'xlsx';
import { ExportStaffExcelDialog } from '@/components/salary/export-staff-excel-dialog';
import { PendingSalaryDialog } from '@/components/salary/pending-salary-dialog';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

export default function SalaryAuditTab() {
  const {
    salaries,
    employees,
    currentUserRole,
    allUsers,
    currentUserProfile,
    employeeGroups,
    salaryStructures,
    selectedUserIdForAdmin,
    getUserName,
  } = useData();

  const today = new Date();
  const prevMonthDate = new Date(today.getFullYear(), today.getMonth() - 1, 1);

  const [month, setMonth] = React.useState<number>(prevMonthDate.getMonth() + 1);
  const [year, setYear] = React.useState<number>(prevMonthDate.getFullYear());
  const [groupFilter, setGroupFilter] = React.useState('all');
  const [searchQuery, setSearchQuery] = React.useState('');
  const [auditToggle, setAuditToggle] = React.useState<'all' | 'matched' | 'mismatched'>('all');
  const [activeView, setActiveView] = React.useState<'summary' | 'detailed'>('summary');
  const [statutoryOpen, setStatutoryOpen] = React.useState(false);

  const isAdmin = currentUserRole === 'admin';

  const getEmployee = React.useCallback(
    (employeeId: string) => (employees || []).find((e) => e.id === employeeId),
    [employees]
  );

  // Filter salaries by period, branch, and approval status
  const baseSalaries = React.useMemo(() => {
    let list = (salaries || []).filter((s) => s.month === month && s.year === year);

    if (isAdmin && selectedUserIdForAdmin) {
      list = list.filter((s) => s.branchId === selectedUserIdForAdmin);
    } else if (!isAdmin && currentUserProfile?.branchId) {
      list = list.filter((s) => s.branchId === currentUserProfile.branchId);
    }

    if (groupFilter !== 'all') {
      const groupEmps = new Set(
        (employees || [])
          .filter((e) => (groupFilter === 'unassigned' ? !e.groupId : e.groupId === groupFilter))
          .map((e) => e.id)
      );
      list = list.filter((s) => groupEmps.has(s.employeeId));
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter((s) => {
        const emp = getEmployee(s.employeeId);
        return (
          emp?.name?.toLowerCase().includes(q) ||
          String(emp?.srNo || '').includes(q) ||
          emp?.designation?.toLowerCase().includes(q)
        );
      });
    }

    return list;
  }, [salaries, month, year, isAdmin, selectedUserIdForAdmin, currentUserProfile, groupFilter, searchQuery, employees, getEmployee]);

  // Compile audit metadata and variance
  const auditDataList = React.useMemo(() => {
    const prevMonth = month === 1 ? 12 : month - 1;
    const prevYear = month === 1 ? year - 1 : year;

    return baseSalaries.map((salary) => {
      const employee = getEmployee(salary.employeeId);
      const previousSalary = (salaries || []).find(
        (s) =>
          s.employeeId === salary.employeeId &&
          s.month === prevMonth &&
          s.year === prevYear &&
          s.status === 'approved'
      );

      const auditState = getAuditStatus(salary, previousSalary, employee, salaryStructures);
      const totalDays = Number(salary.totalDays) || getDaysInMonth(new Date(year, month - 1));
      const presentDays = Math.max(
        0,
        totalDays -
          (Number(salary.cl || 0) +
            Number(salary.ml || 0) +
            Number(salary.lwp || 0) +
            (Number(salary.breakDays) || 0))
      );

      const currentNet = Number(salary.netSalary) || 0;
      const prevNet = previousSalary ? Number(previousSalary.netSalary) || 0 : 0;
      const variance = previousSalary ? currentNet - prevNet : 0;

      const isMismatch =
        auditState.status === 'UNMATCHED' ||
        auditState.status === 'SUSPECTED' ||
        (previousSalary && Math.round(currentNet) !== Math.round(prevNet));

      return {
        salary,
        employee,
        previousSalary,
        auditState,
        isMismatch,
        currentNet,
        prevNet,
        variance,
        expectedBase: Number(employee?.amount) || 0,
        presentDays,
        totalDays,
      };
    });
  }, [baseSalaries, month, year, getEmployee, salaries, salaryStructures]);

  // Counts for matched vs mismatched toggle
  const counts = React.useMemo(() => {
    let matched = 0;
    let mismatched = 0;
    for (const item of auditDataList) {
      if (item.isMismatch) mismatched++;
      else matched++;
    }
    return { all: auditDataList.length, matched, mismatched };
  }, [auditDataList]);

  // Filtered by Matched / Mismatched toggle
  const displayedList = React.useMemo(() => {
    if (auditToggle === 'matched') {
      return auditDataList.filter((item) => !item.isMismatch);
    }
    if (auditToggle === 'mismatched') {
      return auditDataList.filter((item) => item.isMismatch);
    }
    return auditDataList;
  }, [auditDataList, auditToggle]);

  // Totals for table footer
  const totals = React.useMemo(() => {
    return displayedList.reduce(
      (acc, item) => ({
        currentNet: acc.currentNet + item.currentNet,
        prevNet: acc.prevNet + item.prevNet,
        variance: acc.variance + item.variance,
        expected: acc.expected + item.expectedBase,
      }),
      { currentNet: 0, prevNet: 0, variance: 0, expected: 0 }
    );
  }, [displayedList]);

  // Export to Excel
  const handleExportExcel = () => {
    const rows = displayedList.map((item, idx) => ({
      'Sr. No.': item.employee?.srNo || idx + 1,
      'Staff Name': item.employee?.name || 'N/A',
      'Designation': item.employee?.designation || 'N/A',
      'Audit Status': item.auditState.status,
      'Expected Base (₹)': item.expectedBase,
      'Previous Net (₹)': item.previousSalary ? item.prevNet : 'N/A',
      'Current Net (₹)': item.currentNet,
      'Net Variance (₹)': item.previousSalary ? item.variance : 'New / N/A',
      'Attendance': `${item.presentDays}P / ${item.totalDays}D`,
      'Mismatch Discrepancy': item.isMismatch ? 'YES' : 'NO',
      'Status': item.salary.status,
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Salary Audit');
    XLSX.writeFile(wb, `Salary_Audit_${month}_${year}.xlsx`);
  };

  return (
    <div className="space-y-6 text-slate-900">
      {/* Upper Control & Filter Card */}
      <Card className="rounded-[2.5rem] border-none shadow-xl overflow-hidden bg-white/70 backdrop-blur-md">
        <CardHeader className="bg-gradient-to-r from-slate-900 via-primary/95 to-slate-900 text-white p-6 md:p-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Badge className="bg-amber-500/20 text-amber-300 border-amber-400/30 uppercase text-[9px] font-black tracking-widest px-2.5 py-0.5">
                  Institutional Audit Slide
                </Badge>
                <span className="text-white/60 text-xs">•</span>
                <span className="text-white/80 text-xs font-bold font-mono">
                  {format(new Date(year, month - 1, 1), 'MMMM yyyy')}
                </span>
              </div>
              <CardTitle className="text-2xl font-black tracking-tight text-white flex items-center gap-2.5">
                <ShieldCheck className="h-6 w-6 text-amber-400" />
                Salary Audit & Advanced Discrepancy Matrix
              </CardTitle>
              <CardDescription className="text-white/70 text-xs md:text-sm max-w-3xl">
                Side-by-side reconciliation of expected pay structures, attendance prorations, and historical month variances with one-click Matched vs Mismatched audit controls.
              </CardDescription>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setStatutoryOpen(true)}
                className="rounded-2xl border-white/20 bg-gradient-to-r from-purple-600 via-indigo-600 to-slate-900 hover:from-purple-700 hover:to-indigo-700 text-white font-black text-xs gap-1.5 h-10 px-4 shadow-md"
              >
                <Landmark className="h-4 w-4 text-amber-300" /> Pay ESI, EPF & TDS
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={handleExportExcel}
                className="rounded-2xl border-white/20 bg-white/10 hover:bg-white/20 text-white font-bold text-xs gap-1.5 h-10 px-4"
              >
                <Download className="h-4 w-4" /> Export Audit (.xlsx)
              </Button>
              <ExportStaffExcelDialog
                month={month}
                year={year}
                trigger={
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="rounded-2xl border-emerald-400/40 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 font-black text-xs gap-1.5 h-10 px-4"
                  >
                    <FileSpreadsheet className="h-4 w-4" /> EPF Split Export
                  </Button>
                }
              />
              <PendingSalaryDialog
                trigger={
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="rounded-2xl border-amber-400/40 bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 font-black text-xs gap-1.5 h-10 px-4"
                  >
                    <FileSpreadsheet className="h-4 w-4" /> Make Pending Salary File
                  </Button>
                }
              />
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-6 md:p-8 space-y-6">
          {/* Filter Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
            <div className="space-y-1.5">
              <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Audit Month</Label>
              <Select value={String(month)} onValueChange={(v) => setMonth(Number(v))}>
                <SelectTrigger className="h-11 rounded-2xl bg-white border font-bold text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-2xl font-bold">
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                    <SelectItem key={m} value={String(m)}>
                      {format(new Date(2024, m - 1, 1), 'MMMM')}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Audit Year</Label>
              <Select value={String(year)} onValueChange={(v) => setYear(Number(v))}>
                <SelectTrigger className="h-11 rounded-2xl bg-white border font-bold text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-2xl font-bold">
                  {[2024, 2025, 2026, 2027].map((y) => (
                    <SelectItem key={y} value={String(y)}>
                      {y}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Group / Cadre</Label>
              <Select value={groupFilter} onValueChange={setGroupFilter}>
                <SelectTrigger className="h-11 rounded-2xl bg-white border font-bold text-xs">
                  <SelectValue placeholder="All" />
                </SelectTrigger>
                <SelectContent className="rounded-2xl font-bold">
                  <SelectItem value="all">All Groups</SelectItem>
                  <SelectItem value="unassigned">Unassigned Staff</SelectItem>
                  {(employeeGroups || []).map((g) => (
                    <SelectItem key={g.id} value={g.id}>
                      {g.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Search Staff</Label>
              <div className="relative">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search by name, roll, or role..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-11 pl-10 rounded-2xl bg-white border font-bold text-xs"
                />
              </div>
            </div>
          </div>

          {/* 🔥 3-Way Matched vs Mismatch Toggle Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-3xl bg-slate-100/90 dark:bg-slate-900 border">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                Audit Scope Filter:
              </span>
              <div className="flex items-center gap-1.5 bg-white dark:bg-slate-800 p-1 rounded-2xl border shadow-xs">
                <button
                  type="button"
                  onClick={() => setAuditToggle('all')}
                  className={cn(
                    "px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all",
                    auditToggle === 'all'
                      ? "bg-slate-900 text-white shadow-sm"
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-400"
                  )}
                >
                  All ({counts.all})
                </button>
                <button
                  type="button"
                  onClick={() => setAuditToggle('matched')}
                  className={cn(
                    "px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5",
                    auditToggle === 'matched'
                      ? "bg-emerald-600 text-white shadow-sm"
                      : "text-emerald-700 hover:text-emerald-900 dark:text-emerald-400"
                  )}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Matched Clean ({counts.matched})
                </button>
                <button
                  type="button"
                  onClick={() => setAuditToggle('mismatched')}
                  className={cn(
                    "px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5",
                    auditToggle === 'mismatched'
                      ? "bg-rose-600 text-white shadow-sm"
                      : "text-rose-700 hover:text-rose-900 dark:text-rose-400"
                  )}
                >
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Mismatched Discrepancies ({counts.mismatched})
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold text-muted-foreground">
                Showing {displayedList.length} of {auditDataList.length} records
              </span>
            </div>
          </div>

          {/* Audit Verification Table */}
          <div className="overflow-x-auto rounded-[2rem] border-2 border-dashed bg-white">
            <Table>
              <TableHeader className="bg-slate-50">
                <TableRow className="border-b">
                  <TableHead className="font-black text-[10px] uppercase pl-6 text-slate-900 w-16">Sr.</TableHead>
                  <TableHead className="font-black text-[10px] uppercase text-slate-900">Staff Identity</TableHead>
                  <TableHead className="font-black text-[10px] uppercase text-center text-slate-900 w-32">Audit State</TableHead>
                  <TableHead className="font-black text-[10px] uppercase text-right text-primary w-32">Expected Rate</TableHead>
                  <TableHead className="font-black text-[10px] uppercase text-right text-slate-900 w-32">Prev Month Net</TableHead>
                  <TableHead className="font-black text-[10px] uppercase text-right text-slate-900 w-32">Current Net</TableHead>
                  <TableHead className="font-black text-[10px] uppercase text-right text-slate-900 w-32">Variance</TableHead>
                  <TableHead className="font-black text-[10px] uppercase text-center text-slate-900 w-36">Attendance</TableHead>
                  <TableHead className="font-black text-[10px] uppercase text-center pr-6 text-slate-900 w-32">Salary Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {displayedList.length > 0 ? (
                  displayedList.map((item, idx) => (
                    <TableRow key={item.salary.id} className="border-b hover:bg-slate-50/60 transition-colors">
                      <TableCell className="pl-6 py-4 font-bold text-slate-500">
                        {item.employee?.srNo || idx + 1}
                      </TableCell>
                      <TableCell>
                        <div className="font-black uppercase tracking-tight text-sm text-slate-900">
                          {item.employee?.name || 'Unknown'}
                        </div>
                        <div className="text-[10px] font-bold text-muted-foreground uppercase">
                          {item.employee?.designation} • Code: {item.employee?.biometricId || item.employee?.srNo || 'N/A'}
                        </div>
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge
                          variant="outline"
                          className={cn(
                            "text-[8px] font-black uppercase h-4 px-2 border-none",
                            item.auditState.color
                          )}
                        >
                          {item.auditState.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right font-black text-primary">
                        {currencyFormatter.format(item.expectedBase)}
                      </TableCell>
                      <TableCell className="text-right font-bold text-slate-600">
                        {item.previousSalary ? currencyFormatter.format(item.prevNet) : 'N/A'}
                      </TableCell>
                      <TableCell className="text-right font-black text-slate-900">
                        <SalaryMismatchPopover current={item.salary} previous={item.previousSalary} employee={item.employee} />
                      </TableCell>
                      <TableCell
                        className={cn(
                          "text-right font-black",
                          item.variance > 0
                            ? "text-emerald-600"
                            : item.variance < 0
                            ? "text-rose-600"
                            : "text-slate-600"
                        )}
                      >
                        {item.previousSalary
                          ? `${item.variance > 0 ? '+' : ''}${currencyFormatter.format(item.variance)}`
                          : 'New Record'}
                      </TableCell>
                      <TableCell className="text-center font-bold text-xs text-slate-700">
                        {item.presentDays}P / {item.totalDays}D
                      </TableCell>
                      <TableCell className="text-center pr-6">
                        <Badge
                          variant={
                            item.salary.status === 'approved'
                              ? 'default'
                              : item.salary.status === 'submitted'
                              ? 'secondary'
                              : 'outline'
                          }
                          className="text-[9px] font-black uppercase px-2 py-0.5"
                        >
                          {item.salary.status}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={9} className="h-56 text-center text-muted-foreground italic font-medium">
                      No records matching the &quot;{auditToggle}&quot; audit scope found for {format(new Date(year, month - 1, 1), 'MMMM yyyy')}.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
              {displayedList.length > 0 && (
                <TableFooter className="bg-slate-100 border-t-2 border-slate-900">
                  <TableRow className="font-bold text-sm hover:bg-slate-100">
                    <TableCell colSpan={3} className="text-right py-4 font-black uppercase text-[10px] tracking-widest text-slate-600">
                      Scope Aggregate ({displayedList.length} Records)
                    </TableCell>
                    <TableCell className="text-right font-black text-primary">
                      {currencyFormatter.format(totals.expected)}
                    </TableCell>
                    <TableCell className="text-right font-bold text-slate-600">
                      {currencyFormatter.format(totals.prevNet)}
                    </TableCell>
                    <TableCell className="text-right font-black text-slate-900">
                      {currencyFormatter.format(totals.currentNet)}
                    </TableCell>
                    <TableCell
                      className={cn(
                        "text-right font-black",
                        totals.variance > 0 ? "text-emerald-600" : totals.variance < 0 ? "text-rose-600" : "text-slate-600"
                      )}
                    >
                      {totals.variance !== 0
                        ? `${totals.variance > 0 ? '+' : ''}${currencyFormatter.format(totals.variance)}`
                        : '0'}
                    </TableCell>
                    <TableCell colSpan={2} />
                  </TableRow>
                </TableFooter>
              )}
            </Table>
          </div>
        </CardContent>
      </Card>

      <StatutoryPaymentDialog
        open={statutoryOpen}
        onOpenChange={setStatutoryOpen}
        salaries={baseSalaries}
        month={month}
        year={year}
      />
    </div>
  );
}
