'use client';

import * as React from 'react';
import * as XLSX from 'xlsx';
import {
  BarChart3,
  CalendarCheck,
  Download,
  FileSpreadsheet,
  GraduationCap,
  Layers,
  Printer,
  TrendingUp,
  UserCheck,
  Users,
} from 'lucide-react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { StudentAttendanceExamReports } from './student-attendance-exam-reports';
import {
  buildAdmissionEnrollmentReport,
  buildBoysGirlsStrengthReport,
  buildCategoryStrengthReport,
  type AcademicReportStudent,
  type StudentStatusScope,
} from '@/lib/academic-enrollment-reports';

interface AcademicReportsHubProps {
  selectedBranchId?: string;
  onBranchChange?: (branchId: string) => void;
  canSelectAllBranches?: boolean;
}

export function AcademicReportsHub({
  selectedBranchId = 'ALL',
  onBranchChange,
  canSelectAllBranches = false,
}: AcademicReportsHubProps) {
  const { students = [], branches = [], employees = [], classFees = [] } = useData();
  const [classFilter, setClassFilter] = React.useState('ALL');
  const [statusScope, setStatusScope] = React.useState<StudentStatusScope>('active');
  const [activeReportTab, setActiveReportTab] = React.useState('admission-enrollment');

  const typedStudents = React.useMemo(
    () => (students as unknown as AcademicReportStudent[]) || [],
    [students]
  );

  const classOptions = React.useMemo(() => {
    const set = new Set<string>();
    for (const s of typedStudents) {
      const c = String(s.className || s.class || '').trim();
      if (c) set.add(c);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  }, [typedStudents]);

  const boysGirls = React.useMemo(
    () => buildBoysGirlsStrengthReport(typedStudents, { branchId: selectedBranchId, className: classFilter }),
    [typedStudents, selectedBranchId, classFilter]
  );

  const admission = React.useMemo(
    () => buildAdmissionEnrollmentReport(typedStudents, { branchId: selectedBranchId, className: classFilter }),
    [typedStudents, selectedBranchId, classFilter]
  );

  const categories = React.useMemo(
    () =>
      buildCategoryStrengthReport(typedStudents, {
        branchId: selectedBranchId,
        className: classFilter,
        statusScope,
      }),
    [typedStudents, selectedBranchId, classFilter, statusScope]
  );

  const facultyCount = React.useMemo(() => {
    return (employees || []).filter((e: any) => {
      if (selectedBranchId !== 'ALL' && e.branchId && e.branchId !== selectedBranchId) return false;
      return (
        e.employeeCategory === 'Teaching' ||
        e.isTeacher ||
        (e.designation && /teacher|lecturer|professor|instructor|headmaster|principal|educator/i.test(e.designation))
      );
    }).length;
  }, [employees, selectedBranchId]);

  const configuredClassesCount = React.useMemo(() => {
    return (classFees || []).filter(
      (c: any) => selectedBranchId === 'ALL' || !c.branchId || c.branchId === selectedBranchId
    ).length;
  }, [classFees, selectedBranchId]);

  const retentionRate = React.useMemo(() => {
    if (admission.totalRecords === 0) return 0;
    return Math.round((admission.activeCount / admission.totalRecords) * 1000) / 10;
  }, [admission.activeCount, admission.totalRecords]);

  const exportBoysGirlsExcel = () => {
    const wb = XLSX.utils.book_new();
    const bgSheet = XLSX.utils.json_to_sheet([
      ...boysGirls.rows.map((r) => ({
        Class: r.className,
        Section: r.section,
        'Active Boys': r.boys,
        'Active Girls': r.girls,
        Unspecified: r.unspecified,
        'Total Active': r.total,
        'Girls %': r.girlsPercent,
        'Inactive Boys': r.inactiveBoys,
        'Inactive Girls': r.inactiveGirls,
        'Inactive Total': r.inactiveTotal,
      })),
      {
        Class: 'GRAND TOTAL',
        Section: '',
        'Active Boys': boysGirls.totals.boys,
        'Active Girls': boysGirls.totals.girls,
        Unspecified: boysGirls.totals.unspecified,
        'Total Active': boysGirls.totals.total,
        'Girls %': boysGirls.totals.girlsPercent,
        'Inactive Boys': boysGirls.totals.inactiveBoys,
        'Inactive Girls': boysGirls.totals.inactiveGirls,
        'Inactive Total': boysGirls.totals.inactiveTotal,
      },
    ]);
    XLSX.utils.book_append_sheet(wb, bgSheet, 'Boys & Girls Strength');

    const admSheet = XLSX.utils.json_to_sheet(
      admission.classWise.map((r) => ({
        Class: r.className,
        Active: r.active,
        Inactive: r.inactive,
        Total: r.total,
        'Active Boys': r.boys,
        'Active Girls': r.girls,
      }))
    );
    XLSX.utils.book_append_sheet(wb, admSheet, 'Admission & Enrollment');

    const catSheet = XLSX.utils.json_to_sheet(
      categories.map((r) => ({
        Class: r.className,
        General: r.general,
        SC: r.sc,
        ST: r.st,
        OBC: r.obc,
        EWS: r.ews,
        'Other/Unspecified': r.other,
        Total: r.total,
        'Concession/Scholarship': r.concessionCount,
      }))
    );
    XLSX.utils.book_append_sheet(wb, catSheet, 'Category Breakdown');

    XLSX.writeFile(wb, `SGPC_Academic_Reports_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const exportCurrentCsv = () => {
    const header = 'Class,Section,Active Boys,Active Girls,Unspecified,Total Active,Girls %,Inactive Total\n';
    const body = boysGirls.rows
      .map(
        (r) =>
          `"${r.className}","${r.section}",${r.boys},${r.girls},${r.unspecified},${r.total},${r.girlsPercent},${r.inactiveTotal}`
      )
      .join('\n');
    const blob = new Blob([header + body], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SGPC_Boys_Girls_Strength_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Header + Filter Bar */}
      <Card className="rounded-2xl border-slate-200/90 shadow-xs">
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="flex flex-wrap items-center gap-2.5">
            {canSelectAllBranches && onBranchChange && (
              <Select value={selectedBranchId} onValueChange={onBranchChange}>
                <SelectTrigger className="h-9 w-[200px] text-xs font-bold">
                  <SelectValue placeholder="Branch: All" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Branches</SelectItem>
                  {(branches || []).map((b: any) => (
                    <SelectItem key={b.id} value={b.id}>
                      {b.name || b.schoolName || b.id}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            <Select value={classFilter} onValueChange={setClassFilter}>
              <SelectTrigger className="h-9 w-[160px] text-xs font-bold">
                <SelectValue placeholder="All Classes" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Classes</SelectItem>
                {classOptions.map((cls) => (
                  <SelectItem key={cls} value={cls}>
                    {cls}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={statusScope} onValueChange={(v) => setStatusScope(v as StudentStatusScope)}>
              <SelectTrigger className="h-9 w-[165px] text-xs font-bold">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="active">Active Students Only</SelectItem>
                <SelectItem value="all">All (Active + Inactive)</SelectItem>
                <SelectItem value="inactive">Inactive / TC Only</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" variant="outline" className="h-9 gap-1.5 text-xs font-bold" onClick={exportCurrentCsv}>
              <Download className="h-3.5 w-3.5" /> CSV
            </Button>
            <Button type="button" size="sm" variant="outline" className="h-9 gap-1.5 text-xs font-bold" onClick={exportBoysGirlsExcel}>
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" /> Excel
            </Button>
            <Button type="button" size="sm" className="h-9 gap-1.5 text-xs font-bold" onClick={() => window.print()}>
              <Printer className="h-3.5 w-3.5" /> Print / PDF
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Live Summary KPIs */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="rounded-2xl border-t-4 border-t-emerald-500">
          <CardContent className="p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Active Enrollment</p>
            <p className="mt-1 text-2xl font-black">{admission.activeCount.toLocaleString('en-IN')}</p>
            <p className="text-xs text-muted-foreground">
              {admission.inactiveCount.toLocaleString('en-IN')} inactive / TC separate
            </p>
          </CardContent>
        </Card>
        <Card className="rounded-2xl border-t-4 border-t-blue-500">
          <CardContent className="p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Boys Strength (Active)</p>
            <p className="mt-1 text-2xl font-black">{boysGirls.totals.boys.toLocaleString('en-IN')}</p>
            <p className="text-xs text-muted-foreground">
              {boysGirls.totals.inactiveBoys.toLocaleString('en-IN')} inactive
            </p>
          </CardContent>
        </Card>
        <Card className="rounded-2xl border-t-4 border-t-pink-500">
          <CardContent className="p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Girls Strength (Active)</p>
            <p className="mt-1 text-2xl font-black">{boysGirls.totals.girls.toLocaleString('en-IN')}</p>
            <p className="text-xs text-muted-foreground">
              {boysGirls.totals.girlsPercent}% share · {boysGirls.totals.inactiveGirls.toLocaleString('en-IN')} inactive
            </p>
          </CardContent>
        </Card>
        <Card className="rounded-2xl border-t-4 border-t-indigo-500">
          <CardContent className="p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Retention Rate</p>
            <p className="mt-1 text-2xl font-black">{retentionRate}%</p>
            <p className="text-xs text-muted-foreground">
              {facultyCount} faculty · {configuredClassesCount} classes
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Sub-Report Tabs */}
      <Tabs value={activeReportTab} onValueChange={setActiveReportTab} className="space-y-4">
        <TabsList className="h-auto w-full flex flex-wrap justify-start gap-1 rounded-2xl border bg-background p-1.5">
          <TabsTrigger value="admission-enrollment" className="gap-1.5 rounded-xl px-3 py-2 text-xs font-bold">
            <TrendingUp className="h-3.5 w-3.5" /> Admission &amp; Enrollment
          </TabsTrigger>
          <TabsTrigger value="boys-girls" className="gap-1.5 rounded-xl px-3 py-2 text-xs font-bold">
            <Users className="h-3.5 w-3.5" /> Boys &amp; Girls Strength
          </TabsTrigger>
          <TabsTrigger value="category" className="gap-1.5 rounded-xl px-3 py-2 text-xs font-bold">
            <Layers className="h-3.5 w-3.5" /> Category &amp; Demographic
          </TabsTrigger>
          <TabsTrigger value="capacity-retention" className="gap-1.5 rounded-xl px-3 py-2 text-xs font-bold">
            <GraduationCap className="h-3.5 w-3.5" /> Capacity &amp; Retention
          </TabsTrigger>
          <TabsTrigger value="attendance-exams" className="gap-1.5 rounded-xl px-3 py-2 text-xs font-bold">
            <CalendarCheck className="h-3.5 w-3.5" /> Attendance &amp; Exams
          </TabsTrigger>
          <TabsTrigger value="faculty-summary" className="gap-1.5 rounded-xl px-3 py-2 text-xs font-bold">
            <UserCheck className="h-3.5 w-3.5" /> Faculty &amp; Timetable
          </TabsTrigger>
          <TabsTrigger value="promotions-tc" className="gap-1.5 rounded-xl px-3 py-2 text-xs font-bold">
            <BarChart3 className="h-3.5 w-3.5" /> Promotions, TC &amp; Alumni
          </TabsTrigger>
        </TabsList>

        {/* 1. Admission & Enrollment */}
        <TabsContent value="admission-enrollment" className="space-y-4 mt-0">
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="text-base">Class-wise Admission &amp; Enrollment Summary</CardTitle>
              <CardDescription>Active enrollment vs inactive/TC records reported separately.</CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b bg-muted/40 text-[11px] uppercase text-muted-foreground">
                  <tr>
                    <th className="p-2.5">Class</th>
                    <th className="p-2.5 text-right">Active</th>
                    <th className="p-2.5 text-right">Boys (Active)</th>
                    <th className="p-2.5 text-right">Girls (Active)</th>
                    <th className="p-2.5 text-right">Inactive / TC</th>
                    <th className="p-2.5 text-right">Total Records</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {admission.classWise.map((row) => (
                    <tr key={row.className} className="hover:bg-muted/20">
                      <td className="p-2.5 font-bold">{row.className}</td>
                      <td className="p-2.5 text-right font-semibold text-emerald-700">{row.active}</td>
                      <td className="p-2.5 text-right">{row.boys}</td>
                      <td className="p-2.5 text-right">{row.girls}</td>
                      <td className="p-2.5 text-right text-muted-foreground">{row.inactive}</td>
                      <td className="p-2.5 text-right font-semibold">{row.total}</td>
                    </tr>
                  ))}
                  {admission.classWise.length === 0 && (
                    <tr>
                      <td colSpan={6} className="p-6 text-center text-muted-foreground">
                        No student enrollment records match the selected filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </CardContent>
          </Card>

          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="text-base">Monthly Admissions vs Withdrawals</CardTitle>
              <CardDescription>Net growth based on recorded admission and TC/withdrawal dates.</CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b bg-muted/40 text-[11px] uppercase text-muted-foreground">
                  <tr>
                    <th className="p-2.5">Month</th>
                    <th className="p-2.5 text-right">Admissions</th>
                    <th className="p-2.5 text-right">Boys</th>
                    <th className="p-2.5 text-right">Girls</th>
                    <th className="p-2.5 text-right">Withdrawals / TC</th>
                    <th className="p-2.5 text-right">Net Growth</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {admission.monthly.map((m) => (
                    <tr key={m.monthKey} className="hover:bg-muted/20">
                      <td className="p-2.5 font-bold">{m.label}</td>
                      <td className="p-2.5 text-right text-emerald-700 font-semibold">{m.admissions}</td>
                      <td className="p-2.5 text-right">{m.boys}</td>
                      <td className="p-2.5 text-right">{m.girls}</td>
                      <td className="p-2.5 text-right text-rose-600">{m.withdrawals}</td>
                      <td className="p-2.5 text-right font-bold">{m.netGrowth >= 0 ? `+${m.netGrowth}` : m.netGrowth}</td>
                    </tr>
                  ))}
                  {admission.monthly.length === 0 && (
                    <tr>
                      <td colSpan={6} className="p-6 text-center text-muted-foreground">
                        No dated admission/withdrawal records available for this scope.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 2. Boys & Girls Strength */}
        <TabsContent value="boys-girls" className="mt-0">
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="text-base">Class &amp; Section-wise Boys &amp; Girls Strength</CardTitle>
              <CardDescription>
                Active strength shown separately from inactive/TC records. Unspecified gender is never guessed.
              </CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b bg-muted/40 text-[11px] uppercase text-muted-foreground">
                  <tr>
                    <th className="p-2.5">Class</th>
                    <th className="p-2.5">Section</th>
                    <th className="p-2.5 text-right">Boys</th>
                    <th className="p-2.5 text-right">Girls</th>
                    <th className="p-2.5 text-right">Unspecified</th>
                    <th className="p-2.5 text-right">Total Active</th>
                    <th className="p-2.5 text-right">Girls %</th>
                    <th className="p-2.5 w-36">Ratio</th>
                    <th className="p-2.5 text-right">Inactive / TC</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {boysGirls.rows.map((r) => {
                    const boysPct = r.total > 0 ? (r.boys / r.total) * 100 : 0;
                    const girlsPct = r.total > 0 ? (r.girls / r.total) * 100 : 0;
                    return (
                      <tr key={r.key} className="hover:bg-muted/20">
                        <td className="p-2.5 font-bold">{r.className}</td>
                        <td className="p-2.5">{r.section}</td>
                        <td className="p-2.5 text-right font-semibold text-blue-700">{r.boys}</td>
                        <td className="p-2.5 text-right font-semibold text-pink-700">{r.girls}</td>
                        <td className="p-2.5 text-right text-muted-foreground">{r.unspecified}</td>
                        <td className="p-2.5 text-right font-black">{r.total}</td>
                        <td className="p-2.5 text-right">{r.girlsPercent}%</td>
                        <td className="p-2.5">
                          <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted">
                            <div className="bg-blue-500" style={{ width: `${boysPct}%` }} />
                            <div className="bg-pink-500" style={{ width: `${girlsPct}%` }} />
                          </div>
                        </td>
                        <td className="p-2.5 text-right text-muted-foreground">{r.inactiveTotal}</td>
                      </tr>
                    );
                  })}
                  <tr className="border-t-2 bg-muted/30 font-black">
                    <td className="p-2.5" colSpan={2}>Grand Total</td>
                    <td className="p-2.5 text-right text-blue-700">{boysGirls.totals.boys}</td>
                    <td className="p-2.5 text-right text-pink-700">{boysGirls.totals.girls}</td>
                    <td className="p-2.5 text-right">{boysGirls.totals.unspecified}</td>
                    <td className="p-2.5 text-right">{boysGirls.totals.total}</td>
                    <td className="p-2.5 text-right">{boysGirls.totals.girlsPercent}%</td>
                    <td className="p-2.5" />
                    <td className="p-2.5 text-right">{boysGirls.totals.inactiveTotal}</td>
                  </tr>
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 3. Category & Demographic */}
        <TabsContent value="category" className="mt-0">
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="text-base">Category &amp; Concession Breakdown</CardTitle>
              <CardDescription>Filtered by status scope: {statusScope}.</CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b bg-muted/40 text-[11px] uppercase text-muted-foreground">
                  <tr>
                    <th className="p-2.5">Class</th>
                    <th className="p-2.5 text-right">General</th>
                    <th className="p-2.5 text-right">SC</th>
                    <th className="p-2.5 text-right">ST</th>
                    <th className="p-2.5 text-right">OBC</th>
                    <th className="p-2.5 text-right">EWS</th>
                    <th className="p-2.5 text-right">Other</th>
                    <th className="p-2.5 text-right">Total</th>
                    <th className="p-2.5 text-right">Concession</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {categories.map((r) => (
                    <tr key={r.className} className="hover:bg-muted/20">
                      <td className="p-2.5 font-bold">{r.className}</td>
                      <td className="p-2.5 text-right">{r.general}</td>
                      <td className="p-2.5 text-right">{r.sc}</td>
                      <td className="p-2.5 text-right">{r.st}</td>
                      <td className="p-2.5 text-right">{r.obc}</td>
                      <td className="p-2.5 text-right">{r.ews}</td>
                      <td className="p-2.5 text-right text-muted-foreground">{r.other}</td>
                      <td className="p-2.5 text-right font-bold">{r.total}</td>
                      <td className="p-2.5 text-right font-semibold text-amber-700">{r.concessionCount}</td>
                    </tr>
                  ))}
                  {categories.length === 0 && (
                    <tr>
                      <td colSpan={9} className="p-6 text-center text-muted-foreground">
                        No demographic records match the selected filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 4. Capacity & Retention */}
        <TabsContent value="capacity-retention" className="mt-0">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <Card className="rounded-2xl p-5">
              <p className="text-xs font-bold uppercase text-muted-foreground">Retention Rate</p>
              <p className="mt-2 text-3xl font-black text-emerald-700">{retentionRate}%</p>
              <p className="mt-1 text-xs text-muted-foreground">{admission.activeCount} retained out of {admission.totalRecords} total records</p>
            </Card>
            <Card className="rounded-2xl p-5">
              <p className="text-xs font-bold uppercase text-muted-foreground">Withdrawals / TC Issued</p>
              <p className="mt-2 text-3xl font-black text-rose-600">{admission.withdrawalsCount}</p>
              <p className="mt-1 text-xs text-muted-foreground">Recorded as inactive, TC, or withdrawn</p>
            </Card>
            <Card className="rounded-2xl p-5">
              <p className="text-xs font-bold uppercase text-muted-foreground">Net Growth</p>
              <p className="mt-2 text-3xl font-black">{admission.netGrowth >= 0 ? `+${admission.netGrowth}` : admission.netGrowth}</p>
              <p className="mt-1 text-xs text-muted-foreground">{admission.newAdmissionsCount} dated admissions tracked</p>
            </Card>
          </div>
        </TabsContent>

        {/* 5. Attendance & Exams */}
        <TabsContent value="attendance-exams" className="mt-0">
          <StudentAttendanceExamReports />
        </TabsContent>

        {/* 6. Faculty & Timetable Summary */}
        <TabsContent value="faculty-summary" className="mt-0">
          <Card className="rounded-2xl p-6 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold">Faculty &amp; Timetable Coverage Summary</h3>
                <p className="text-xs text-muted-foreground">Teaching strength and student-to-teacher ratio for the selected branch.</p>
              </div>
              <Badge variant="outline">{facultyCount} Teaching Faculty</Badge>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 pt-2">
              <div className="rounded-xl border bg-muted/20 p-4">
                <p className="text-[11px] font-bold uppercase text-muted-foreground">Configured Classes</p>
                <p className="mt-1 text-2xl font-black">{configuredClassesCount}</p>
              </div>
              <div className="rounded-xl border bg-muted/20 p-4">
                <p className="text-[11px] font-bold uppercase text-muted-foreground">Active Students</p>
                <p className="mt-1 text-2xl font-black">{admission.activeCount}</p>
              </div>
              <div className="rounded-xl border bg-muted/20 p-4">
                <p className="text-[11px] font-bold uppercase text-muted-foreground">Student : Teacher Ratio</p>
                <p className="mt-1 text-2xl font-black">
                  {facultyCount > 0 ? `${Math.round(admission.activeCount / facultyCount)}:1` : '—'}
                </p>
              </div>
            </div>
          </Card>
        </TabsContent>

        {/* 7. Promotions, TC & Alumni */}
        <TabsContent value="promotions-tc" className="mt-0">
          <Card className="rounded-2xl p-6 space-y-3">
            <h3 className="text-base font-bold">Promotions, TC &amp; Alumni Transition Summary</h3>
            <p className="text-xs text-muted-foreground">
              Total student records in scope: <strong>{admission.totalRecords}</strong> — Active: <strong>{admission.activeCount}</strong>, Inactive / TC / Alumni: <strong>{admission.inactiveCount}</strong>.
            </p>
            <p className="text-xs text-muted-foreground">
              Use the <strong>Promotions</strong> and <strong>Alumni Desk</strong> tabs in Academics to process individual transitions or issue Transfer Certificates.
            </p>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
