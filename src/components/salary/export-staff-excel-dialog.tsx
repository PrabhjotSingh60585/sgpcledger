'use client';

import * as React from 'react';
import * as XLSX from 'xlsx';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useData } from '@/context/data-context';
import {
  FileSpreadsheet,
  Download,
  CheckCircle2,
  AlertCircle,
  Info,
  Landmark,
  ShieldCheck,
  Search,
  Calendar,
  Layers,
  Sparkles,
} from 'lucide-react';
import { format, getDaysInMonth } from 'date-fns';
import { cn } from '@/lib/utils';

export function ExportStaffExcelDialog({
  trigger,
  month: defaultMonth,
  year: defaultYear,
}: {
  trigger?: React.ReactNode;
  month?: number;
  year?: number;
}) {
  const {
    employees,
    salaries,
    employeeGroups,
    salaryStructures,
    currentUserProfile,
  } = useData();

  const [open, setOpen] = React.useState(false);
  const [isExporting, setIsExporting] = React.useState(false);
  const [enableEpfSplit, setEnableEpfSplit] = React.useState(true);

  const today = new Date();
  const prevMonth = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  const [month, setMonth] = React.useState(defaultMonth ?? prevMonth.getMonth() + 1);
  const [year, setYear] = React.useState(defaultYear ?? prevMonth.getFullYear());

  // Split Period Configurations
  const totalDaysInMonth = getDaysInMonth(new Date(year, month - 1));
  const [splitDay, setSplitDay] = React.useState<number>(16); // Period 1: 1..(splitDay-1), Period 2: splitDay..totalDays
  const [capP1, setCapP1] = React.useState<number>(15000);
  const [capP2, setCapP2] = React.useState<number>(25000);
  const [searchQuery, setSearchQuery] = React.useState('');

  const p1Days = Math.max(1, Math.min(splitDay - 1, totalDaysInMonth));
  const p2Days = Math.max(1, totalDaysInMonth - p1Days);

  const periodSalaries = React.useMemo(
    () =>
      (salaries || []).filter(
        (s) => s.month === month && s.year === year && s.status === 'approved'
      ),
    [salaries, month, year]
  );

  // Build rows with side-by-side Period 1 and Period 2 for each employee
  const dualPeriodRows = React.useMemo(() => {
    const list: any[] = [];
    const sourceEmployees = employees || [];

    for (const emp of sourceEmployees) {
      const sal = periodSalaries.find((s) => s.employeeId === emp.id);
      const group = (employeeGroups || []).find((g) => g.id === emp.groupId);

      // Determine monthly basic and gross
      let monthlyBasic = sal?.basicSalary ?? sal?.baseAmount ?? 0;
      let monthlyGross = sal?.grossSalary ?? 0;

      if (!monthlyBasic && (emp as any).baseAmount) {
        monthlyBasic = Number((emp as any).baseAmount) || 0;
      }
      if (!monthlyBasic && emp.salaryStructureId) {
        const struct = salaryStructures.find((s) => s.id === emp.salaryStructureId);
        monthlyBasic = (struct as any)?.baseSalary || (struct as any)?.basicSalary || 0;
      }
      if (!monthlyGross) {
        monthlyGross = monthlyBasic;
      }

      // Prorating ratios for the 2 periods
      const r1 = p1Days / totalDaysInMonth;
      const r2 = p2Days / totalDaysInMonth;

      // Period 1 (Days 1 to splitDay - 1)
      const p1Basic = Math.round(monthlyBasic * r1);
      const p1Gross = Math.round(monthlyGross * r1);
      const p1CapEffective = Math.round(capP1 * r1);
      const p1EmpEpf = Math.round(Math.min(p1Basic, p1CapEffective) * 0.12);
      const p1ErEpf = Math.round(Math.min(p1Basic, p1CapEffective) * 0.12);
      const p1Net = Math.round(p1Gross - p1EmpEpf);

      // Period 2 (Days splitDay to month end)
      const p2Basic = monthlyBasic - p1Basic;
      const p2Gross = monthlyGross - p1Gross;
      const p2CapEffective = Math.round(capP2 * r2);
      const p2EmpEpf = Math.round(Math.min(p2Basic, p2CapEffective) * 0.12);
      const p2ErEpf = Math.round(Math.min(p2Basic, p2CapEffective) * 0.12);
      const p2Net = Math.round(p2Gross - p2EmpEpf);

      // Total Monthly Consolidated
      const totalEmpEpf = p1EmpEpf + p2EmpEpf;
      const totalErEpf = p1ErEpf + p2ErEpf;
      const totalEpf = totalEmpEpf + totalErEpf;
      const totalNet = p1Net + p2Net;

      list.push({
        empId: emp.id,
        srNo: emp.srNo ?? '',
        employeeCode: emp.empCode || emp.employeeId || '',
        name: emp.name ?? '',
        designation: emp.designation ?? '',
        department: group?.name ?? '',
        contractType: emp.contractType ?? 'Regular',
        p1Days,
        p1Basic,
        p1Gross,
        p1EmpEpf,
        p1ErEpf,
        p1Net,
        p2Days,
        p2Basic,
        p2Gross,
        p2EmpEpf,
        p2ErEpf,
        p2Net,
        totalDays: totalDaysInMonth,
        totalBasic: monthlyBasic,
        totalGross: monthlyGross,
        totalEmpEpf,
        totalErEpf,
        totalEpf,
        totalNet,
      });
    }

    // Sort by Sr. No.
    return list.sort((a, b) => Number(a.srNo || 9999) - Number(b.srNo || 9999));
  }, [
    employees,
    periodSalaries,
    employeeGroups,
    salaryStructures,
    p1Days,
    p2Days,
    totalDaysInMonth,
    capP1,
    capP2,
  ]);

  const filteredRows = React.useMemo(() => {
    if (!searchQuery.trim()) return dualPeriodRows;
    const q = searchQuery.toLowerCase();
    return dualPeriodRows.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.designation.toLowerCase().includes(q) ||
        r.department.toLowerCase().includes(q) ||
        String(r.srNo).includes(q)
        || String(r.employeeCode).toLowerCase().includes(q)
    );
  }, [dualPeriodRows, searchQuery]);

  // Export Excel with side-by-side Period 1 and Period 2 columns for same employee
  function handleExportExcel() {
    setIsExporting(true);
    try {
      const wb = XLSX.utils.book_new();
      const periodLabel = format(new Date(year, month - 1, 1), 'MMM-yyyy');
      const p1Label = `Period 1 (Day 1-${p1Days}) [Cap ₹${capP1.toLocaleString('en-IN')}]`;
      const p2Label = `Period 2 (Day ${splitDay}-${totalDaysInMonth}) [Cap ₹${capP2.toLocaleString('en-IN')}]`;

      // 1. Dual Period Main Sheet (Same employee, Period 1 column group & Period 2 column group)
      const exportRows = dualPeriodRows.map((r) => ({
        'Sr. No.': r.srNo,
        'Employee Code': r.employeeCode,
        'Employee Name': r.name,
        'Designation': r.designation,
        'Department': r.department,
        'Contract Type': r.contractType,

        // --- PERIOD 1 COLUMNS ---
        [`P1 Days (1-${p1Days})`]: r.p1Days,
        'P1 Basic (₹)': r.p1Basic,
        'P1 Gross (₹)': r.p1Gross,
        [`P1 Emp EPF 12% (₹${capP1})`]: r.p1EmpEpf,
        'P1 Er EPF 12%': r.p1ErEpf,
        'P1 Net Pay (₹)': r.p1Net,

        // --- PERIOD 2 COLUMNS ---
        [`P2 Days (${splitDay}-${totalDaysInMonth})`]: r.p2Days,
        'P2 Basic (₹)': r.p2Basic,
        'P2 Gross (₹)': r.p2Gross,
        [`P2 Emp EPF 12% (₹${capP2})`]: r.p2EmpEpf,
        'P2 Er EPF 12%': r.p2ErEpf,
        'P2 Net Pay (₹)': r.p2Net,

        // --- FULL MONTH TOTALS ---
        'Total Month Days': r.totalDays,
        'Total Month Basic (₹)': r.totalBasic,
        'Total Month Gross (₹)': r.totalGross,
        'Total Month Emp EPF (₹)': r.totalEmpEpf,
        'Total Month Er EPF (₹)': r.totalErEpf,
        'Total Month Combined EPF (₹)': r.totalEpf,
        'Total Month Net Pay (₹)': r.totalNet,
      }));

      const ws1 = XLSX.utils.json_to_sheet(exportRows);

      // Auto column widths
      if (exportRows.length > 0) {
        const keys = Object.keys(exportRows[0]);
        ws1['!cols'] = keys.map((key) => {
          const maxLen = Math.max(key.length, ...exportRows.map((r: any) => String(r[key] ?? '').length));
          return { wch: Math.min(Math.max(maxLen + 2, 11), 45) };
        });
      }
      XLSX.utils.book_append_sheet(wb, ws1, `Dual EPF Salary - ${periodLabel}`);

      // 2. Policy & Summary Sheet
      const summaryRows = [
        { 'Government EPF Policy Split': `Salary Month: ${periodLabel}` },
        { 'Government EPF Policy Split': `Total Staff Processed: ${dualPeriodRows.length}` },
        { 'Government EPF Policy Split': '' },
        { 'Government EPF Policy Split': `Period 1: Days 1 to ${p1Days} (Ceiling Cap: ₹${capP1.toLocaleString('en-IN')})` },
        { 'Government EPF Policy Split': `Period 2: Days ${splitDay} to ${totalDaysInMonth} (Ceiling Cap: ₹${capP2.toLocaleString('en-IN')})` },
        { 'Government EPF Policy Split': '' },
        { 'Government EPF Policy Split': `Total Period 1 Emp EPF: ₹${dualPeriodRows.reduce((a, b) => a + b.p1EmpEpf, 0).toLocaleString('en-IN')}` },
        { 'Government EPF Policy Split': `Total Period 2 Emp EPF: ₹${dualPeriodRows.reduce((a, b) => a + b.p2EmpEpf, 0).toLocaleString('en-IN')}` },
        { 'Government EPF Policy Split': `Total Monthly Emp EPF: ₹${dualPeriodRows.reduce((a, b) => a + b.totalEmpEpf, 0).toLocaleString('en-IN')}` },
        { 'Government EPF Policy Split': `Total Monthly Gross: ₹${dualPeriodRows.reduce((a, b) => a + b.totalGross, 0).toLocaleString('en-IN')}` },
        { 'Government EPF Policy Split': `Total Monthly Net Pay: ₹${dualPeriodRows.reduce((a, b) => a + b.totalNet, 0).toLocaleString('en-IN')}` },
      ];
      const ws2 = XLSX.utils.json_to_sheet(summaryRows);
      ws2['!cols'] = [{ wch: 60 }];
      XLSX.utils.book_append_sheet(wb, ws2, 'Policy Summary');

      XLSX.writeFile(wb, `Dual_Period_EPF_Salary_Sheet_${periodLabel}.xlsx`);
      setOpen(false);
    } catch (e) {
      console.error('Export error:', e);
    } finally {
      setIsExporting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button
            variant="outline"
            size="sm"
            className="h-9 px-3 rounded-xl border-emerald-500/40 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 font-black text-xs gap-1.5 shadow-xs"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            EPF Split Salary Sheet
          </Button>
        )}
      </DialogTrigger>

      <DialogContent className="max-w-6xl w-[95vw] rounded-[2.5rem] border-none shadow-2xl p-0 overflow-hidden text-slate-900">
        {/* Header */}
        <div className="bg-gradient-to-r from-emerald-700 via-teal-700 to-slate-900 text-white px-8 py-6">
          <DialogHeader>
            <div className="flex items-center justify-between flex-wrap gap-4">
              <div className="flex items-center gap-3">
                <div className="h-11 w-11 rounded-2xl bg-white/15 backdrop-blur-md flex items-center justify-center">
                  <FileSpreadsheet className="h-6 w-6 text-white" />
                </div>
                <div>
                  <DialogTitle className="text-xl font-black text-white flex items-center gap-2">
                    Dual-Period EPF Contribution Salary Sheet
                    <Badge className="bg-amber-400 text-slate-950 font-black text-[9px] uppercase border-none">
                      Gov. Split Ready
                    </Badge>
                  </DialogTitle>
                  <DialogDescription className="text-emerald-100 text-xs font-medium mt-0.5">
                    1 column shows Period 1 salary & EPF, 2nd column shows next period salary & EPF for the same employee.
                  </DialogDescription>
                </div>
              </div>

              <Button
                onClick={handleExportExcel}
                disabled={isExporting || dualPeriodRows.length === 0}
                className="h-10 px-6 rounded-xl font-black text-xs uppercase bg-white text-emerald-900 hover:bg-emerald-50 shadow-lg gap-2"
              >
                <Download className="h-4 w-4" />
                {isExporting ? 'Exporting...' : 'Download Excel (.xlsx)'}
              </Button>
            </div>
          </DialogHeader>
        </div>

        <div className="p-6 md:p-8 space-y-6 overflow-y-auto max-h-[75vh]">
          {/* Controls Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 bg-slate-50 p-5 rounded-2xl border border-slate-200 shadow-inner">
            <div className="space-y-1">
              <Label className="text-[10px] font-black uppercase text-slate-600 tracking-wider">Salary Month</Label>
              <Select value={String(month)} onValueChange={(v) => setMonth(Number(v))}>
                <SelectTrigger className="h-10 rounded-xl bg-white border font-bold text-xs shadow-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-2xl">
                  {Array.from({ length: 12 }, (_, i) => (
                    <SelectItem key={i + 1} value={String(i + 1)} className="font-bold">
                      {format(new Date(2000, i, 1), 'MMMM')}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-[10px] font-black uppercase text-slate-600 tracking-wider">Year</Label>
              <Select value={String(year)} onValueChange={(v) => setYear(Number(v))}>
                <SelectTrigger className="h-10 rounded-xl bg-white border font-bold text-xs shadow-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-2xl">
                  {[2024, 2025, 2026, 2027].map((y) => (
                    <SelectItem key={y} value={String(y)} className="font-bold">{y}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-[10px] font-black uppercase text-slate-600 tracking-wider">Split Day (Changeover)</Label>
              <div className="flex items-center gap-2">
                <Input
                  type="number"
                  min={2}
                  max={totalDaysInMonth}
                  value={splitDay}
                  onChange={(e) => setSplitDay(Math.max(2, Math.min(totalDaysInMonth, Number(e.target.value) || 16)))}
                  className="h-10 rounded-xl bg-white border font-bold text-xs shadow-xs text-center"
                />
                <span className="text-[10px] font-bold text-muted-foreground whitespace-nowrap">
                  (1..{p1Days} &amp; {splitDay}..{totalDaysInMonth})
                </span>
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-[10px] font-black uppercase text-blue-700 tracking-wider">P1 Cap (Days 1-{p1Days})</Label>
              <Input
                type="number"
                step={500}
                value={capP1}
                onChange={(e) => setCapP1(Number(e.target.value) || 15000)}
                className="h-10 rounded-xl bg-blue-50/70 border-blue-200 font-black text-xs shadow-xs text-blue-900"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-[10px] font-black uppercase text-amber-700 tracking-wider">P2 Cap (Days {splitDay}-{totalDaysInMonth})</Label>
              <Input
                type="number"
                step={500}
                value={capP2}
                onChange={(e) => setCapP2(Number(e.target.value) || 25000)}
                className="h-10 rounded-xl bg-amber-50/70 border-amber-200 font-black text-xs shadow-xs text-amber-900"
              />
            </div>
          </div>

          {/* Search bar & Notice */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <Badge className="bg-blue-100 text-blue-800 font-black text-xs px-3 py-1 border border-blue-200">
                P1: {p1Days} Days @ ₹{capP1.toLocaleString('en-IN')} Cap
              </Badge>
              <Badge className="bg-amber-100 text-amber-900 font-black text-xs px-3 py-1 border border-amber-200">
                P2: {p2Days} Days @ ₹{capP2.toLocaleString('en-IN')} Cap
              </Badge>
              <span className="text-xs font-bold text-slate-500">
                • {filteredRows.length} staff members
              </span>
            </div>

            <div className="relative w-72">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <Input
                placeholder="Search staff, designation..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-9 pl-9 rounded-xl font-bold text-xs bg-white shadow-xs"
              />
            </div>
          </div>

          {/* Interactive Dual-Period Preview Table */}
          <div className="border border-slate-200 rounded-2xl overflow-hidden shadow-xs bg-white">
            <ScrollArea className="w-full">
              <div className="min-w-[1100px]">
                <Table>
                  <TableHeader className="bg-slate-900">
                    <TableRow className="border-b border-slate-800 hover:bg-slate-900 text-white">
                      <TableHead colSpan={3} className="text-white font-black text-[11px] uppercase p-3 border-r border-slate-800 bg-slate-900">
                        Employee Information
                      </TableHead>
                      <TableHead colSpan={4} className="text-white font-black text-[11px] uppercase p-3 text-center border-r border-blue-800 bg-blue-950">
                        Column 1: Period 1 (Days 1 to {p1Days}) • Cap ₹{capP1.toLocaleString('en-IN')}
                      </TableHead>
                      <TableHead colSpan={4} className="text-white font-black text-[11px] uppercase p-3 text-center border-r border-amber-800 bg-amber-950">
                        Column 2: Period 2 (Days {splitDay} to {totalDaysInMonth}) • Cap ₹{capP2.toLocaleString('en-IN')}
                      </TableHead>
                      <TableHead colSpan={4} className="text-white font-black text-[11px] uppercase p-3 text-center bg-emerald-950">
                        Consolidated Monthly Total
                      </TableHead>
                    </TableRow>

                    <TableRow className="border-b border-slate-700 bg-slate-800 text-white">
                      {/* Emp Info */}
                      <TableHead className="text-white font-black text-[10px] uppercase w-12 text-center">Sr.</TableHead>
                      <TableHead className="text-white font-black text-[10px] uppercase min-w-[140px]">Name</TableHead>
                      <TableHead className="text-white font-black text-[10px] uppercase min-w-[110px] border-r border-slate-700">Designation</TableHead>

                      {/* Period 1 */}
                      <TableHead className="text-blue-200 font-black text-[10px] uppercase text-right">P1 Basic</TableHead>
                      <TableHead className="text-blue-200 font-black text-[10px] uppercase text-right">P1 Gross</TableHead>
                      <TableHead className="text-blue-200 font-black text-[10px] uppercase text-right">P1 EPF (12%)</TableHead>
                      <TableHead className="text-blue-200 font-black text-[10px] uppercase text-right border-r border-blue-900">P1 Net</TableHead>

                      {/* Period 2 */}
                      <TableHead className="text-amber-200 font-black text-[10px] uppercase text-right">P2 Basic</TableHead>
                      <TableHead className="text-amber-200 font-black text-[10px] uppercase text-right">P2 Gross</TableHead>
                      <TableHead className="text-amber-200 font-black text-[10px] uppercase text-right">P2 EPF (12%)</TableHead>
                      <TableHead className="text-amber-200 font-black text-[10px] uppercase text-right border-r border-amber-900">P2 Net</TableHead>

                      {/* Full Month */}
                      <TableHead className="text-emerald-200 font-black text-[10px] uppercase text-right">Total Basic</TableHead>
                      <TableHead className="text-emerald-200 font-black text-[10px] uppercase text-right">Total Gross</TableHead>
                      <TableHead className="text-emerald-200 font-black text-[10px] uppercase text-right">Total EPF</TableHead>
                      <TableHead className="text-emerald-200 font-black text-[10px] uppercase text-right">Total Net Pay</TableHead>
                    </TableRow>
                  </TableHeader>

                  <TableBody>
                    {filteredRows.map((r, idx) => (
                      <TableRow key={r.empId || idx} className="hover:bg-slate-50 border-b border-slate-100 font-mono text-xs font-bold">
                        <TableCell className="text-center font-black text-slate-500">{r.srNo || idx + 1}</TableCell>
                        <TableCell className="font-black text-slate-900 font-sans">{r.name}</TableCell>
                        <TableCell className="text-slate-600 font-sans text-[11px] border-r border-slate-200">{r.designation}</TableCell>

                        {/* Period 1 */}
                        <TableCell className="text-right text-slate-900 font-black bg-blue-50/20">₹{r.p1Basic.toLocaleString('en-IN')}</TableCell>
                        <TableCell className="text-right text-slate-700 bg-blue-50/20">₹{r.p1Gross.toLocaleString('en-IN')}</TableCell>
                        <TableCell className="text-right text-blue-700 font-black bg-blue-50/50">₹{r.p1EmpEpf.toLocaleString('en-IN')}</TableCell>
                        <TableCell className="text-right text-slate-900 font-black bg-blue-50/20 border-r border-blue-100">₹{r.p1Net.toLocaleString('en-IN')}</TableCell>

                        {/* Period 2 */}
                        <TableCell className="text-right text-slate-900 font-black bg-amber-50/20">₹{r.p2Basic.toLocaleString('en-IN')}</TableCell>
                        <TableCell className="text-right text-slate-700 bg-amber-50/20">₹{r.p2Gross.toLocaleString('en-IN')}</TableCell>
                        <TableCell className="text-right text-amber-700 font-black bg-amber-50/50">₹{r.p2EmpEpf.toLocaleString('en-IN')}</TableCell>
                        <TableCell className="text-right text-slate-900 font-black bg-amber-50/20 border-r border-amber-100">₹{r.p2Net.toLocaleString('en-IN')}</TableCell>

                        {/* Month Total */}
                        <TableCell className="text-right text-slate-900 font-black bg-emerald-50/20">₹{r.totalBasic.toLocaleString('en-IN')}</TableCell>
                        <TableCell className="text-right text-slate-700 bg-emerald-50/20">₹{r.totalGross.toLocaleString('en-IN')}</TableCell>
                        <TableCell className="text-right text-emerald-700 font-black bg-emerald-50/50">₹{r.totalEmpEpf.toLocaleString('en-IN')}</TableCell>
                        <TableCell className="text-right text-emerald-950 font-black bg-emerald-100/60">₹{r.totalNet.toLocaleString('en-IN')}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </ScrollArea>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
