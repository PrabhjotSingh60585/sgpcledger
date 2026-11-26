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
  const { employees, salaries, salaryStructures, employeeGroups, biometricData, leaveRequests, currentUserProfile } = useData();
  const now = new Date();
  const [month, setMonth] = React.useState<number>(now.getMonth() + 1);
  const [year, setYear] = React.useState<number>(now.getFullYear());
  const [groupFilter, setGroupFilter] = React.useState<string>('all');
  const [search, setSearch] = React.useState('');

  const totalMonthDays = React.useMemo(() => getDaysInMonth(new Date(year, month - 1)), [month, year]);

  // Index real biometric punch dates per employee for the selected month & year
  const realPunchDaysByEmp = React.useMemo(() => {
    const map = new Map<string, Set<string>>();
    const records: any[] = (biometricData as any)?.data || [];
    const empLookup = new Map<string, string>();
    (employees || []).forEach((e) => {
      empLookup.set(String(e.id), e.id);
      if (e.biometricId) empLookup.set(String(e.biometricId).trim().toLowerCase(), e.id);
      if (e.srNo !== undefined && e.srNo !== null) empLookup.set(String(e.srNo).trim().toLowerCase(), e.id);
      if (e.name) empLookup.set(e.name.trim().toLowerCase(), e.id);
    });

    records.forEach((rec) => {
      const rawDate = String(rec.date || rec.attendanceDate || rec.punchDate || '').trim();
      if (!rawDate) return;
      const dt = new Date(rawDate);
      if (Number.isNaN(dt.getTime())) return;
      if (dt.getMonth() + 1 !== month || dt.getFullYear() !== year) return;

      const status = String(rec.status || '').trim().toUpperCase();
      const hasPunch = Boolean(rec.inTime || rec.outTime || rec.firstIn || rec.lastOut || (rec.punches && rec.punches.length > 0));
      if (!hasPunch && status !== 'P' && status !== 'PRESENT' && status !== 'HD' && status !== 'OD') return;

      const candidateKeys = [
        rec.employeeId,
        rec.biometricId,
        rec.userId,
        rec.empCode,
        rec.staffId,
        rec.name,
      ]
        .map((v) => String(v || '').trim().toLowerCase())
        .filter(Boolean);

      let matchedEmpId: string | undefined;
      for (const k of candidateKeys) {
        matchedEmpId = empLookup.get(k);
        if (matchedEmpId) break;
      }
      if (!matchedEmpId) return;

      const dayKey = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
      if (!map.has(matchedEmpId)) map.set(matchedEmpId, new Set());
      map.get(matchedEmpId)!.add(dayKey);
    });

    return map;
  }, [biometricData, employees, month, year]);

  const { rows: appliedRows, earningCols, deductionCols } = React.useMemo(() => {
    const structMap = new Map<string, SalaryStructure>();
    (salaryStructures || []).forEach((s) => structMap.set(s.id, s));

    const q = search.trim().toLowerCase();
    const earningNamesSet = new Set<string>();
    const deductionNamesSet = new Set<string>();

    // Strictly show ONLY active staff with an applied salary structure
    const eligibleEmployees = (employees || []).filter((emp: Employee) => {
      if (String(emp.status || 'Active').toLowerCase() === 'inactive') return false;
      if (groupFilter !== 'all' && emp.groupId !== groupFilter) return false;
      const hasStruct = Boolean(emp.salaryStructureId && structMap.has(emp.salaryStructureId));
      const hasFleetStruct = emp.calculationSource === 'Monthly Rent' && (emp.fleet || []).some((v) => Boolean(v.salaryStructureId && structMap.has(v.salaryStructureId)));
      return hasStruct || hasFleetStruct;
    });

    const rawRows = eligibleEmployees.map((emp: Employee, idx: number) => {
      const struct = emp.salaryStructureId ? structMap.get(emp.salaryStructureId) : undefined;
      const structureName = struct?.name || (emp.calculationSource === 'Monthly Rent' ? 'Fleet Structure' : 'Applied Structure');

      const existingSalary = (salaries || []).find(
        (s) => s.employeeId === emp.id && Number(s.month) === month && Number(s.year) === year
      );

      // Approved leaves for this employee in selected month/year
      let approvedCl = 0;
      let approvedMl = 0;
      let approvedLwp = 0;
      let approvedOd = 0;
      (leaveRequests || []).forEach((lr) => {
        if (lr.employeeId !== emp.id || lr.status !== 'Approved') return;
        const sd = new Date(lr.startDate);
        if (Number.isNaN(sd.getTime())) return;
        if (sd.getMonth() + 1 !== month || sd.getFullYear() !== year) return;
        const days = Number(lr.leaveCount || lr.daysCount || 1);
        if (lr.type === 'CL') approvedCl += days;
        else if (lr.type === 'ML') approvedMl += days;
        else if (lr.type === 'LWP') approvedLwp += days;
        else if (lr.type === 'OD') approvedOd += days;
      });

      const realPunchCount = realPunchDaysByEmp.get(emp.id)?.size || 0;

      const cl = existingSalary ? Number(existingSalary.cl ?? 0) : approvedCl;
      const ml = existingSalary ? Number(existingSalary.ml ?? 0) : approvedMl;
      const lwp = existingSalary ? Number(existingSalary.lwp ?? 0) : approvedLwp;
      const hd = existingSalary ? Number(existingSalary.hd ?? 0) : 0;
      const od = existingSalary ? Number(existingSalary.od ?? 0) : approvedOd;
      const breakDays = existingSalary ? Number(existingSalary.breakDays ?? 0) : 0;

      // Real attendance: if no saved salary AND 0 biometric punches AND 0 paid leaves, payableDays is strictly 0
      const payableDays = existingSalary
        ? Math.max(0, Number(existingSalary.payableDays ?? 0))
        : Math.max(0, Math.min(totalMonthDays, realPunchCount + cl + ml + od - hd * 0.5 - lwp - breakDays));

      const presentDays = existingSalary
        ? Math.max(0, Number(existingSalary.payableDays ?? 0) - cl - ml - od)
        : realPunchCount;

      const baseBasic = Number(emp.amount || (emp as any).basicSalary || 0);
      const ratio = totalMonthDays > 0 ? payableDays / totalMonthDays : 0;
      const payableProratedBasic = existingSalary
        ? Math.round(Number(existingSalary.basicSalary ?? baseBasic * ratio))
        : (payableDays > 0 ? Math.round(baseBasic * ratio) : 0);

      const earningsByName: Record<string, number> = {};
      const deductionsByName: Record<string, number> = {};

      let gross = 0;
      let totalDeductions = 0;
      let netPayable = 0;

      if (existingSalary) {
        (existingSalary.earnings || []).forEach((e) => {
          const name = String(e.name || '').trim();
          if (!name || name.toLowerCase() === 'basic salary') return;
          const val = Math.round(Number(e.value) || 0);
          earningsByName[name] = (earningsByName[name] || 0) + val;
          earningNamesSet.add(name);
        });
        (existingSalary.deductions || []).forEach((d) => {
          const name = String(d.name || '').trim();
          if (!name) return;
          const val = Math.round(Number(d.value) || 0);
          deductionsByName[name] = (deductionsByName[name] || 0) + val;
          deductionNamesSet.add(name);
        });
        gross = Math.round(Number(existingSalary.grossSalary) || 0);
        totalDeductions = Math.round(Number(existingSalary.totalDeductions) || 0);
        netPayable = Math.round(Number(existingSalary.netSalary) || 0);
      } else if (struct) {
        let earningsSum = 0;
        (struct.earnings || []).forEach((e) => {
          const name = String(e.name || '').trim();
          if (!name || name.toLowerCase() === 'basic salary') return;
          const rawVal = e.calculationType === 'Percentage' ? baseBasic * ((Number(e.value) || 0) / 100) : (Number(e.value) || 0);
          const val = payableDays <= 0 ? 0 : Math.round(e.isAttendanceBased ? rawVal * ratio : rawVal);
          earningsByName[name] = (earningsByName[name] || 0) + val;
          earningNamesSet.add(name);
          if (!['employer epf', 'employer esi'].includes(name.toLowerCase())) {
            earningsSum += val;
          }
        });
        gross = payableDays <= 0 ? 0 : (payableProratedBasic + earningsSum);

        (struct.deductions || []).forEach((d) => {
          const name = String(d.name || '').trim();
          if (!name) return;
          const rawVal = d.calculationType === 'Percentage' ? payableProratedBasic * ((Number(d.value) || 0) / 100) : (Number(d.value) || 0);
          const val = payableDays <= 0 ? 0 : Math.round(d.isAttendanceBased ? rawVal * ratio : rawVal);
          deductionsByName[name] = (deductionsByName[name] || 0) + val;
          deductionNamesSet.add(name);
          totalDeductions += val;
        });
        netPayable = payableDays <= 0 ? 0 : Math.max(0, gross - totalDeductions);
      }

      return {
        sr: emp.srNo || idx + 1,
        id: emp.id,
        name: emp.name,
        designation: emp.designation || '—',
        structureName,
        monthDays: totalMonthDays,
        presentDays,
        cl,
        ml,
        lwp,
        hd,
        od,
        payableDays,
        baseBasic,
        payableProratedBasic,
        earningsByName,
        gross,
        deductionsByName,
        totalDeductions,
        netPayable,
        status: existingSalary?.status || (payableDays > 0 ? 'Calculated' : 'Zero Attendance'),
      };
    }).filter((r) => {
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.designation.toLowerCase().includes(q) ||
        r.structureName.toLowerCase().includes(q)
      );
    });

    const earningCols = Array.from(earningNamesSet);
    const deductionCols = Array.from(deductionNamesSet);
    return { rows: rawRows, earningCols, deductionCols };
  }, [employees, salaries, salaryStructures, leaveRequests, realPunchDaysByEmp, month, year, totalMonthDays, groupFilter, search]);

  const totals = React.useMemo(() => {
    const earnTotals: Record<string, number> = {};
    const dedTotals: Record<string, number> = {};
    earningCols.forEach((c) => { earnTotals[c] = 0; });
    deductionCols.forEach((c) => { dedTotals[c] = 0; });

    let baseBasic = 0;
    let payableProratedBasic = 0;
    let gross = 0;
    let totalDeductions = 0;
    let netPayable = 0;

    appliedRows.forEach((r) => {
      baseBasic += r.baseBasic;
      payableProratedBasic += r.payableProratedBasic;
      gross += r.gross;
      totalDeductions += r.totalDeductions;
      netPayable += r.netPayable;
      earningCols.forEach((c) => { earnTotals[c] += r.earningsByName[c] || 0; });
      deductionCols.forEach((c) => { dedTotals[c] += r.deductionsByName[c] || 0; });
    });

    return { baseBasic, payableProratedBasic, earnTotals, gross, dedTotals, totalDeductions, netPayable };
  }, [appliedRows, earningCols, deductionCols]);

  return (
    <Card className="rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm bg-white dark:bg-slate-900 print:border-none print:shadow-none">
      <style jsx global>{`
        @media print {
          @page { size: A4 landscape; margin: 5mm; }
        }
      `}</style>
      <CardHeader className="py-2.5 px-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900 flex flex-col lg:flex-row lg:items-center justify-between gap-2 print:py-1 print:px-2">
        <div className="flex items-center gap-2">
          <FileSpreadsheet className="h-4 w-4 text-emerald-600 shrink-0" />
          <div>
            <CardTitle className="text-sm font-black text-slate-900 dark:text-white leading-tight">
              Interactive Attendance &amp; Salary Glance Sheet — {MONTHS[month - 1]} {year}
            </CardTitle>
            <p className="text-[10px] text-slate-500 font-medium">
              {currentUserProfile?.branchName || 'SGPC Institution'} · {appliedRows.length} Applied Staff · Month Days: {totalMonthDays}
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
              className="h-8 pl-8 w-40 text-xs rounded-lg"
            />
          </div>
          <Select value={groupFilter} onValueChange={setGroupFilter}>
            <SelectTrigger className="h-8 w-36 text-xs font-bold rounded-lg">
              <SelectValue placeholder="All Groups" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all" className="text-xs font-bold">All Groups</SelectItem>
              {(employeeGroups || []).map((g) => (
                <SelectItem key={g.id} value={g.id} className="text-xs">{g.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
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
        <Table className="w-full text-[10px]">
          <TableHeader className="bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
            <TableRow className="border-none">
              <TableHead className="py-1.5 px-1.5 font-black uppercase border-r border-slate-200">Sr</TableHead>
              <TableHead className="py-1.5 px-2 font-black uppercase border-r border-slate-200">Staff Name</TableHead>
              <TableHead className="py-1.5 px-1.5 font-black uppercase border-r border-slate-200">Structure</TableHead>
              <TableHead className="py-1.5 px-1.5 font-black uppercase text-center border-r border-slate-200">M.Days</TableHead>
              <TableHead className="py-1.5 px-1.5 font-black uppercase text-center border-r border-slate-200">Present</TableHead>
              <TableHead className="py-1.5 px-1 font-black uppercase text-center border-r border-slate-200">CL</TableHead>
              <TableHead className="py-1.5 px-1 font-black uppercase text-center border-r border-slate-200">ML</TableHead>
              <TableHead className="py-1.5 px-1 font-black uppercase text-center border-r border-slate-200">LWP</TableHead>
              <TableHead className="py-1.5 px-1 font-black uppercase text-center border-r border-slate-200">HD</TableHead>
              <TableHead className="py-1.5 px-1.5 font-black uppercase text-center border-r-2 border-slate-300 bg-emerald-50/70">Payable</TableHead>
              <TableHead className="py-1.5 px-1.5 font-black uppercase text-right border-r border-slate-200">Basic</TableHead>
              <TableHead className="py-1.5 px-1.5 font-black uppercase text-right border-r border-slate-200 bg-blue-50/60">Payable Basic</TableHead>
              {earningCols.map((col) => (
                <TableHead key={`eh-${col}`} className="py-1.5 px-1.5 font-black uppercase text-right border-r border-slate-200 whitespace-nowrap">
                  {col}
                </TableHead>
              ))}
              <TableHead className="py-1.5 px-1.5 font-black uppercase text-right border-r-2 border-slate-300 bg-amber-50/70">Total Gross</TableHead>
              {deductionCols.map((col) => (
                <TableHead key={`dh-${col}`} className="py-1.5 px-1.5 font-black uppercase text-right border-r border-slate-200 text-rose-700 whitespace-nowrap">
                  {col}
                </TableHead>
              ))}
              <TableHead className="py-1.5 px-1.5 font-black uppercase text-right border-r border-slate-200 bg-rose-50/70 text-rose-800">Total Ded.</TableHead>
              <TableHead className="py-1.5 px-1.5 font-black uppercase text-right border-r border-slate-200 bg-emerald-100/70 text-emerald-900">Net Pay</TableHead>
              <TableHead className="py-1.5 px-1.5 font-black uppercase text-center">Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {appliedRows.length > 0 ? (
              appliedRows.map((r, i) => (
                <TableRow key={r.id} className={i % 2 === 1 ? 'bg-slate-50/50 dark:bg-slate-900/40' : ''}>
                  <TableCell className="py-1 px-1.5 font-mono text-slate-500 border-r border-slate-200">{r.sr}</TableCell>
                  <TableCell className="py-1 px-2 font-bold text-slate-900 dark:text-white whitespace-nowrap border-r border-slate-200">{r.name}</TableCell>
                  <TableCell className="py-1 px-1.5 whitespace-nowrap border-r border-slate-200">
                    <Badge variant="outline" className="text-[9px] font-bold border-indigo-200 bg-indigo-50/70 text-indigo-800 px-1 py-0">
                      {r.structureName}
                    </Badge>
                  </TableCell>
                  <TableCell className="py-1 px-1.5 text-center font-mono border-r border-slate-200">{r.monthDays}</TableCell>
                  <TableCell className="py-1 px-1.5 text-center font-mono font-bold text-slate-800 border-r border-slate-200">{r.presentDays}</TableCell>
                  <TableCell className="py-1 px-1 text-center font-mono border-r border-slate-200">{r.cl}</TableCell>
                  <TableCell className="py-1 px-1 text-center font-mono border-r border-slate-200">{r.ml}</TableCell>
                  <TableCell className="py-1 px-1 text-center font-mono text-rose-600 font-bold border-r border-slate-200">{r.lwp}</TableCell>
                  <TableCell className="py-1 px-1 text-center font-mono border-r border-slate-200">{r.hd}</TableCell>
                  <TableCell className="py-1 px-1.5 text-center font-mono font-black text-emerald-700 border-r-2 border-slate-300 bg-emerald-50/40">{r.payableDays}</TableCell>
                  <TableCell className="py-1 px-1.5 text-right font-mono border-r border-slate-200">{inr.format(r.baseBasic)}</TableCell>
                  <TableCell className="py-1 px-1.5 text-right font-mono font-semibold border-r border-slate-200 bg-blue-50/30">{inr.format(r.payableProratedBasic)}</TableCell>
                  {earningCols.map((col) => (
                    <TableCell key={`ec-${r.id}-${col}`} className="py-1 px-1.5 text-right font-mono border-r border-slate-200">
                      {inr.format(r.earningsByName[col] || 0)}
                    </TableCell>
                  ))}
                  <TableCell className="py-1 px-1.5 text-right font-mono font-bold border-r-2 border-slate-300 bg-amber-50/40">{inr.format(r.gross)}</TableCell>
                  {deductionCols.map((col) => (
                    <TableCell key={`dc-${r.id}-${col}`} className="py-1 px-1.5 text-right font-mono text-rose-700 border-r border-slate-200">
                      {inr.format(r.deductionsByName[col] || 0)}
                    </TableCell>
                  ))}
                  <TableCell className="py-1 px-1.5 text-right font-mono font-bold text-rose-700 border-r border-slate-200 bg-rose-50/40">{inr.format(r.totalDeductions)}</TableCell>
                  <TableCell className="py-1 px-1.5 text-right font-mono font-black text-emerald-800 border-r border-slate-200 bg-emerald-50/50">{inr.format(r.netPayable)}</TableCell>
                  <TableCell className="py-1 px-1.5 text-center">
                    <Badge className="text-[9px] font-bold px-1 py-0 bg-slate-100 text-slate-700 border-none">{r.status}</Badge>
                  </TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={15 + earningCols.length + deductionCols.length} className="py-8 text-center text-xs text-slate-500">
                  No staff found with an applied salary structure for this period and group.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
          {appliedRows.length > 0 && (
            <TableFooter className="bg-slate-900 text-white font-black text-[10px]">
              <TableRow className="border-none hover:bg-slate-900">
                <TableCell colSpan={10} className="py-1.5 px-2 uppercase tracking-wider text-amber-300 border-r-2 border-slate-700">
                  TOTAL · {appliedRows.length} Staff
                </TableCell>
                <TableCell className="py-1.5 px-1.5 text-right font-mono border-r border-slate-700">{inr.format(totals.baseBasic)}</TableCell>
                <TableCell className="py-1.5 px-1.5 text-right font-mono border-r border-slate-700">{inr.format(totals.payableProratedBasic)}</TableCell>
                {earningCols.map((col) => (
                  <TableCell key={`et-${col}`} className="py-1.5 px-1.5 text-right font-mono border-r border-slate-700">
                    {inr.format(totals.earnTotals[col] || 0)}
                  </TableCell>
                ))}
                <TableCell className="py-1.5 px-1.5 text-right font-mono text-amber-300 border-r-2 border-slate-700">{inr.format(totals.gross)}</TableCell>
                {deductionCols.map((col) => (
                  <TableCell key={`dt-${col}`} className="py-1.5 px-1.5 text-right font-mono text-rose-300 border-r border-slate-700">
                    {inr.format(totals.dedTotals[col] || 0)}
                  </TableCell>
                ))}
                <TableCell className="py-1.5 px-1.5 text-right font-mono text-rose-300 border-r border-slate-700">{inr.format(totals.totalDeductions)}</TableCell>
                <TableCell className="py-1.5 px-1.5 text-right font-mono text-emerald-300 border-r border-slate-700">{inr.format(totals.netPayable)}</TableCell>
                <TableCell className="py-1.5 px-1.5" />
              </TableRow>
            </TableFooter>
          )}
        </Table>
      </CardContent>
    </Card>
  );
}
