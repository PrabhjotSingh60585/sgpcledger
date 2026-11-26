'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { FileSpreadsheet, Printer, Search } from 'lucide-react';
import { getDaysInMonth } from 'date-fns';
import type { Employee, SalaryStructure } from '@/lib/types';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const inr = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

export function InteractiveSalaryGlanceSheet() {
  const { employees, salaries, salaryStructures, currentUserProfile } = useData();
  const now = new Date();
  const [month, setMonth] = React.useState<number>(now.getMonth() + 1);
  const [year, setYear] = React.useState<number>(now.getFullYear());
  const [search, setSearch] = React.useState('');

  const totalMonthDays = React.useMemo(() => getDaysInMonth(new Date(year, month - 1)), [month, year]);

  const appliedRows = React.useMemo(() => {
    const structMap = new Map<string, SalaryStructure>();
    (salaryStructures || []).forEach((s) => structMap.set(s.id, s));

    const q = search.trim().toLowerCase();

    return (employees || [])
      .filter((emp: Employee) => {
        if (String(emp.status || 'Active').toLowerCase() === 'inactive') return false;
        const hasStruct = Boolean(emp.salaryStructureId && structMap.has(emp.salaryStructureId));
        const hasFleetStruct = emp.calculationSource === 'Monthly Rent' && (emp.fleet || []).some((v) => Boolean(v.salaryStructureId));
        return hasStruct || hasFleetStruct;
      })
      .map((emp: Employee, idx: number) => {
        const struct = emp.salaryStructureId ? structMap.get(emp.salaryStructureId) : undefined;
        const structureName = struct?.name || (emp.calculationSource === 'Monthly Rent' ? 'Fleet / Van Structure' : 'Applied Structure');

        const existingSalary = (salaries || []).find(
          (s) => s.employeeId === emp.id && Number(s.month) === month && Number(s.year) === year
        );

        const cl = Number(existingSalary?.cl ?? 0);
        const ml = Number(existingSalary?.ml ?? 0);
        const lwp = Number(existingSalary?.lwp ?? 0);
        const hd = Number(existingSalary?.hd ?? 0);
        const breakDays = Number(existingSalary?.breakDays ?? 0);
        const payableDays = existingSalary?.payableDays !== undefined
          ? Number(existingSalary.payableDays)
          : Math.max(0, totalMonthDays - lwp - breakDays - hd * 0.5);

        const baseAmount = Number(emp.amount || (emp as any).basicSalary || 0);
        let gross = Number(existingSalary?.grossSalary || 0);
        let deductions = Number(existingSalary?.totalDeductions || 0);
        let netPayable = Number(existingSalary?.netSalary || 0);

        if (!existingSalary && struct) {
          const ratio = totalMonthDays > 0 ? payableDays / totalMonthDays : 1;
          const proratedBasic = Math.round(baseAmount * ratio);
          let earningsSum = 0;
          (struct.earnings || []).forEach((e) => {
            if (['employer epf', 'employer esi', 'basic salary'].includes(e.name.toLowerCase())) return;
            const val = e.calculationType === 'Percentage' ? baseAmount * ((Number(e.value) || 0) / 100) : (Number(e.value) || 0);
            earningsSum += Math.round(e.isAttendanceBased ? val * ratio : val);
          });
          gross = proratedBasic + earningsSum;
          (struct.deductions || []).forEach((d) => {
            const val = d.calculationType === 'Percentage' ? proratedBasic * ((Number(d.value) || 0) / 100) : (Number(d.value) || 0);
            deductions += Math.round(d.isAttendanceBased ? val * ratio : val);
          });
          netPayable = Math.max(0, gross - deductions);
        }

        const status = existingSalary?.status || 'Calculated';

        return {
          sr: emp.srNo || idx + 1,
          id: emp.id,
          name: emp.name,
          designation: emp.designation || '—',
          structureName,
          cl,
          ml,
          lwp,
          hd,
          payableDays,
          baseAmount,
          gross,
          deductions,
          netPayable,
          status,
        };
      })
      .filter((r) => {
        if (!q) return true;
        return (
          r.name.toLowerCase().includes(q) ||
          r.designation.toLowerCase().includes(q) ||
          r.structureName.toLowerCase().includes(q)
        );
      });
  }, [employees, salaries, salaryStructures, month, year, totalMonthDays, search]);

  const totals = React.useMemo(
    () =>
      appliedRows.reduce(
        (acc, r) => ({
          base: acc.base + r.baseAmount,
          gross: acc.gross + r.gross,
          deductions: acc.deductions + r.deductions,
          net: acc.net + r.netPayable,
        }),
        { base: 0, gross: 0, deductions: 0, net: 0 }
      ),
    [appliedRows]
  );

  return (
    <Card className="rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm bg-white dark:bg-slate-900 print:border-none print:shadow-none">
      <style jsx global>{`
        @media print {
          @page { size: A4 landscape; margin: 6mm; }
        }
      `}</style>
      <CardHeader className="py-3 px-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2 print:py-1 print:px-2">
        <div className="flex items-center gap-2">
          <FileSpreadsheet className="h-4 w-4 text-emerald-600 shrink-0" />
          <div>
            <CardTitle className="text-sm font-black text-slate-900 dark:text-white leading-tight">
              Interactive Attendance &amp; Salary Glance Sheet — {MONTHS[month - 1]} {year}
            </CardTitle>
            <p className="text-[10px] text-slate-500 font-medium">
              {currentUserProfile?.branchName || 'SGPC Institution'} · Showing {appliedRows.length} staff with applied salary structure
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 print:hidden">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search staff or structure..."
              className="h-8 pl-8 w-44 text-xs rounded-lg"
            />
          </div>
          <Select value={String(month)} onValueChange={(v) => setMonth(Number(v))}>
            <SelectTrigger className="h-8 w-28 text-xs font-bold rounded-lg">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {MONTHS.map((m, i) => (
                <SelectItem key={m} value={String(i + 1)} className="text-xs">{m}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={String(year)} onValueChange={(v) => setYear(Number(v))}>
            <SelectTrigger className="h-8 w-20 text-xs font-bold rounded-lg">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[year - 1, year, year + 1].map((y) => (
                <SelectItem key={y} value={String(y)} className="text-xs">{y}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => window.print()}
            className="h-8 px-2.5 text-xs font-bold rounded-lg gap-1"
          >
            <Printer className="h-3.5 w-3.5" /> Print One-Page
          </Button>
        </div>
      </CardHeader>

      <CardContent className="p-0 overflow-x-auto">
        <Table className="w-full text-[11px]">
          <TableHeader className="bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
            <TableRow className="border-none">
              <TableHead className="py-1.5 px-2 font-black text-[10px] uppercase w-10">Sr</TableHead>
              <TableHead className="py-1.5 px-2 font-black text-[10px] uppercase">Staff Name</TableHead>
              <TableHead className="py-1.5 px-2 font-black text-[10px] uppercase">Designation</TableHead>
              <TableHead className="py-1.5 px-2 font-black text-[10px] uppercase">Applied Structure</TableHead>
              <TableHead className="py-1.5 px-1.5 font-black text-[10px] uppercase text-center">CL</TableHead>
              <TableHead className="py-1.5 px-1.5 font-black text-[10px] uppercase text-center">ML</TableHead>
              <TableHead className="py-1.5 px-1.5 font-black text-[10px] uppercase text-center">LWP</TableHead>
              <TableHead className="py-1.5 px-1.5 font-black text-[10px] uppercase text-center">HD</TableHead>
              <TableHead className="py-1.5 px-2 font-black text-[10px] uppercase text-center">Payable</TableHead>
              <TableHead className="py-1.5 px-2 font-black text-[10px] uppercase text-right">Base</TableHead>
              <TableHead className="py-1.5 px-2 font-black text-[10px] uppercase text-right">Gross</TableHead>
              <TableHead className="py-1.5 px-2 font-black text-[10px] uppercase text-right">Ded.</TableHead>
              <TableHead className="py-1.5 px-2 font-black text-[10px] uppercase text-right">Net Payable</TableHead>
              <TableHead className="py-1.5 px-2 font-black text-[10px] uppercase text-center">Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {appliedRows.length > 0 ? (
              appliedRows.map((r, i) => (
                <TableRow key={r.id} className={i % 2 === 1 ? 'bg-slate-50/50 dark:bg-slate-900/40' : ''}>
                  <TableCell className="py-1 px-2 font-mono text-slate-500">{r.sr}</TableCell>
                  <TableCell className="py-1 px-2 font-bold text-slate-900 dark:text-white whitespace-nowrap">{r.name}</TableCell>
                  <TableCell className="py-1 px-2 text-slate-600 dark:text-slate-300 whitespace-nowrap">{r.designation}</TableCell>
                  <TableCell className="py-1 px-2 whitespace-nowrap">
                    <Badge variant="outline" className="text-[9px] font-bold border-indigo-200 bg-indigo-50/70 text-indigo-800 px-1.5 py-0">
                      {r.structureName}
                    </Badge>
                  </TableCell>
                  <TableCell className="py-1 px-1.5 text-center font-mono">{r.cl}</TableCell>
                  <TableCell className="py-1 px-1.5 text-center font-mono">{r.ml}</TableCell>
                  <TableCell className="py-1 px-1.5 text-center font-mono text-rose-600 font-bold">{r.lwp}</TableCell>
                  <TableCell className="py-1 px-1.5 text-center font-mono">{r.hd}</TableCell>
                  <TableCell className="py-1 px-2 text-center font-mono font-bold text-emerald-700">{r.payableDays}/{totalMonthDays}</TableCell>
                  <TableCell className="py-1 px-2 text-right font-mono">{inr.format(r.baseAmount)}</TableCell>
                  <TableCell className="py-1 px-2 text-right font-mono font-semibold">{inr.format(r.gross)}</TableCell>
                  <TableCell className="py-1 px-2 text-right font-mono text-rose-600">{inr.format(r.deductions)}</TableCell>
                  <TableCell className="py-1 px-2 text-right font-mono font-black text-slate-900 dark:text-white">{inr.format(r.netPayable)}</TableCell>
                  <TableCell className="py-1 px-2 text-center">
                    <Badge className="text-[9px] font-bold px-1.5 py-0 bg-slate-100 text-slate-700 border-none">{r.status}</Badge>
                  </TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={14} className="py-8 text-center text-xs text-slate-500">
                  No staff found with an applied salary structure for this period.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
          {appliedRows.length > 0 && (
            <TableFooter className="bg-slate-900 text-white font-black text-[11px]">
              <TableRow className="border-none hover:bg-slate-900">
                <TableCell colSpan={9} className="py-1.5 px-2 uppercase tracking-wider text-amber-300">
                  TOTAL · {appliedRows.length} Applied Staff
                </TableCell>
                <TableCell className="py-1.5 px-2 text-right font-mono">{inr.format(totals.base)}</TableCell>
                <TableCell className="py-1.5 px-2 text-right font-mono">{inr.format(totals.gross)}</TableCell>
                <TableCell className="py-1.5 px-2 text-right font-mono text-rose-300">{inr.format(totals.deductions)}</TableCell>
                <TableCell className="py-1.5 px-2 text-right font-mono text-emerald-300">{inr.format(totals.net)}</TableCell>
                <TableCell className="py-1.5 px-2" />
              </TableRow>
            </TableFooter>
          )}
        </Table>
      </CardContent>
    </Card>
  );
}
