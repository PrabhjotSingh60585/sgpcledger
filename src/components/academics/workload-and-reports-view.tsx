'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Download, FileSpreadsheet, FileText, Target, Users, BookOpen, Clock, AlertTriangle } from 'lucide-react';
import type { TimetablePeriod, TeacherSubjectMapping, TeacherAvailability, Employee, DayOfWeek } from '@/lib/types';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import '@/lib/pdf/autotable-compat';

const DAYS: DayOfWeek[] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const PERIOD_NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8];

interface WorkloadAndReportsViewProps {
  periods: TimetablePeriod[];
  mappings: TeacherSubjectMapping[];
  availabilities: TeacherAvailability[];
  employees: Employee[];
  officialClasses: string[];
  selectedBranchId: string;
  getBranchName: (bId?: string) => string;
}

export function WorkloadAndReportsView({
  periods,
  mappings,
  availabilities,
  employees,
  officialClasses,
  selectedBranchId,
  getBranchName,
}: WorkloadAndReportsViewProps) {
  const [reportTab, setReportTab] = React.useState('workload');
  const [selectedTeacherForSchedule, setSelectedTeacherForSchedule] = React.useState<string>('all');
  const [selectedClassForSchedule, setSelectedClassForSchedule] = React.useState<string>('all');

  // Teaching staff list
  const teachingStaff = React.useMemo(() => {
    return (employees || [])
      .filter(e => e.facultyType === 'Teaching' || !e.facultyType)
      .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  }, [employees]);

  // 1. Teacher Workload Statistics
  const teacherWorkloadStats = React.useMemo(() => {
    return teachingStaff.map(t => {
      const tName = t.name || `${t.firstName || ''} ${t.lastName || ''}`.trim();
      const mapping = mappings.find(m => m.teacherId === t.id);
      const avail = availabilities.find(a => a.teacherId === t.id);

      const assigned = periods.filter(
        p => p.teacherId === t.id || (p.teacherName && p.teacherName.trim().toLowerCase() === tName.toLowerCase())
      );

      const maxDaily = avail?.maxDailyPeriods || mapping?.maxPeriodsPerDay || 6;
      const maxWeekly = avail?.maxWeeklyPeriods || mapping?.maxPeriodsPerWeek || 30;

      const totalAssigned = assigned.length;
      const classesAssigned = Array.from(new Set(assigned.map(p => p.className))).sort();
      const subjectsAssigned = Array.from(new Set(assigned.map(p => p.subject))).sort();

      const status =
        totalAssigned > maxWeekly
          ? 'Overloaded'
          : totalAssigned >= maxWeekly * 0.75
          ? 'Optimal'
          : 'Under-utilized';

      return {
        teacher: t,
        teacherName: tName,
        totalAssigned,
        maxWeekly,
        maxDaily,
        remainingSlots: Math.max(0, maxWeekly - totalAssigned),
        classesAssigned,
        subjectsAssigned,
        status,
      };
    }).sort((a, b) => b.totalAssigned - a.totalAssigned);
  }, [teachingStaff, mappings, availabilities, periods]);

  // 2. Subject-wise teaching allocation
  const subjectAllocations = React.useMemo(() => {
    const map = new Map<string, { totalPeriods: number; teachers: Set<string>; classes: Set<string> }>();
    periods.forEach(p => {
      const subj = p.subject || 'Unspecified';
      if (!map.has(subj)) {
        map.set(subj, { totalPeriods: 0, teachers: new Set(), classes: new Set() });
      }
      const entry = map.get(subj)!;
      entry.totalPeriods += 1;
      if (p.teacherName) entry.teachers.add(p.teacherName);
      if (p.className) entry.classes.add(p.className);
    });

    return Array.from(map.entries()).map(([subject, data]) => ({
      subject,
      totalPeriods: data.totalPeriods,
      teachers: Array.from(data.teachers).join(', '),
      classes: Array.from(data.classes).join(', '),
      teacherCount: data.teachers.size,
    })).sort((a, b) => b.totalPeriods - a.totalPeriods);
  }, [periods]);

  // 3. Teacher Free Periods Report
  const teacherFreePeriods = React.useMemo(() => {
    return DAYS.map(day => {
      const slotResults = PERIOD_NUMBERS.map(periodNum => {
        // Busy teachers in this slot
        const busyTeachers = new Set(
          periods
            .filter(p => p.day === day && p.periodNumber === periodNum)
            .map(p => (p.teacherName || '').trim().toLowerCase())
        );

        // Find available and free staff
        const freeStaff = teachingStaff.filter(t => {
          const tName = (t.name || '').trim().toLowerCase();
          if (busyTeachers.has(tName)) return false;

          const avail = availabilities.find(a => a.teacherId === t.id);
          if (avail) {
            if (avail.availableDays && !avail.availableDays.includes(day)) return false;
            const blocked = avail.unavailablePeriods?.[day] || [];
            if (blocked.includes(periodNum)) return false;
          }
          return true;
        });

        return {
          periodNum,
          freeCount: freeStaff.length,
          freeStaffNames: freeStaff.map(t => t.name),
        };
      });

      return {
        day,
        slots: slotResults,
      };
    });
  }, [teachingStaff, periods, availabilities]);

  // Export Workload to Excel
  const handleExportWorkloadExcel = () => {
    const data = teacherWorkloadStats.map(s => ({
      'Faculty Name': s.teacherName,
      'Designation': s.teacher.designation || 'Faculty',
      'Assigned Weekly Periods': s.totalAssigned,
      'Max Weekly Quota': s.maxWeekly,
      'Remaining Free Slots': s.remainingSlots,
      'Status': s.status,
      'Subjects Taught': s.subjectsAssigned.join(', '),
      'Classes Handled': s.classesAssigned.join(', '),
    }));

    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Faculty_Workload');
    XLSX.writeFile(wb, `SGPC_Faculty_Workload_Report_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  // Export Workload to PDF
  const handleExportWorkloadPdf = () => {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
    doc.setFontSize(14);
    doc.text('SGPC Ledger ACADEMIC COUNCIL · FACULTY WORKLOAD & ALLOCATION REPORT', 40, 40);
    doc.setFontSize(9);
    doc.text(`Scope: ${getBranchName(selectedBranchId)} | Date: ${new Date().toLocaleDateString()}`, 40, 56);

    const rows = teacherWorkloadStats.map((s, idx) => [
      idx + 1,
      s.teacherName,
      s.teacher.designation || 'Faculty',
      `${s.totalAssigned} / ${s.maxWeekly}`,
      s.remainingSlots,
      s.status,
      s.subjectsAssigned.slice(0, 3).join(', '),
      s.classesAssigned.join(', '),
    ]);

    (doc as any).autoTable({
      head: [['#', 'Faculty Member', 'Designation', 'Load / Cap', 'Remaining', 'Workload Status', 'Subjects', 'Classes']],
      body: rows,
      startY: 70,
      theme: 'grid',
      styles: { fontSize: 8 },
      headStyles: { fillColor: [15, 23, 42] },
    });

    doc.save(`SGPC_Faculty_Workload_${new Date().toISOString().slice(0, 10)}.pdf`);
  };

  return (
    <div className="space-y-6">
      {/* Header and Export Controls */}
      <div className="p-5 rounded-3xl border bg-card shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h3 className="text-xl font-black tracking-tight text-slate-900 flex items-center gap-2">
            <Target className="h-5 w-5 text-indigo-600" />
            Academic Dashboard & Comprehensive Workload Reports
          </h3>
          <p className="text-xs text-muted-foreground font-semibold mt-1">
            Analyze faculty period distribution, free periods, subject teaching coverage, and unassigned periods.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={handleExportWorkloadExcel}
            className="h-10 rounded-2xl font-bold text-xs gap-1.5 border-emerald-300 text-emerald-800 bg-emerald-50 hover:bg-emerald-100"
          >
            <FileSpreadsheet className="h-4 w-4" /> Export Excel
          </Button>
          <Button
            size="sm"
            onClick={handleExportWorkloadPdf}
            className="h-10 rounded-2xl font-black text-xs gap-1.5 bg-slate-900 text-white hover:bg-slate-800 shadow-md"
          >
            <FileText className="h-4 w-4" /> Export PDF
          </Button>
        </div>
      </div>

      {/* Report Sub-tabs */}
      <Tabs value={reportTab} onValueChange={setReportTab} className="space-y-5">
        <TabsList className="bg-slate-100 dark:bg-slate-800 p-1.5 rounded-2xl h-auto flex flex-wrap gap-1 border">
          <TabsTrigger value="workload" className="rounded-xl font-bold text-xs py-2 px-3 gap-1.5">
            <Users className="h-3.5 w-3.5 text-indigo-600" />
            Faculty Workload Summary
          </TabsTrigger>
          <TabsTrigger value="subjects" className="rounded-xl font-bold text-xs py-2 px-3 gap-1.5">
            <BookOpen className="h-3.5 w-3.5 text-emerald-600" />
            Subject-Wise Allocations
          </TabsTrigger>
          <TabsTrigger value="free_periods" className="rounded-xl font-bold text-xs py-2 px-3 gap-1.5">
            <Clock className="h-3.5 w-3.5 text-amber-600" />
            Teacher Free-Period Matrix
          </TabsTrigger>
        </TabsList>

        {/* 1. WORKLOAD TAB */}
        <TabsContent value="workload">
          <Card className="rounded-2xl border overflow-hidden shadow-xs">
            <Table>
              <TableHeader className="bg-slate-100 dark:bg-slate-800">
                <TableRow>
                  <TableHead className="font-black text-xs">Faculty Member</TableHead>
                  <TableHead className="font-black text-xs text-center">Assigned Weekly</TableHead>
                  <TableHead className="font-black text-xs text-center">Weekly Max Quota</TableHead>
                  <TableHead className="font-black text-xs text-center">Remaining Capacity</TableHead>
                  <TableHead className="font-black text-xs">Subjects Handled</TableHead>
                  <TableHead className="font-black text-xs">Grade Levels</TableHead>
                  <TableHead className="font-black text-xs text-right">Workload Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {teacherWorkloadStats.map(s => (
                  <TableRow key={s.teacher.id} className="hover:bg-slate-50/50">
                    <TableCell className="font-bold text-xs text-slate-900">
                      <div>{s.teacherName}</div>
                      <div className="text-[10px] text-muted-foreground font-normal">{s.teacher.designation || 'Staff'}</div>
                    </TableCell>
                    <TableCell className="text-center font-black text-sm text-slate-900">
                      {s.totalAssigned}
                    </TableCell>
                    <TableCell className="text-center font-bold text-xs text-muted-foreground">
                      {s.maxWeekly}
                    </TableCell>
                    <TableCell className="text-center font-black text-xs text-emerald-600">
                      {s.remainingSlots} slots
                    </TableCell>
                    <TableCell className="text-xs">
                      {s.subjectsAssigned.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {s.subjectsAssigned.map(sub => (
                            <Badge key={sub} variant="outline" className="text-[10px] border-slate-300">
                              {sub}
                            </Badge>
                          ))}
                        </div>
                      ) : (
                        <span className="text-slate-400 text-xs italic">No periods</span>
                      )}
                    </TableCell>
                    <TableCell className="text-xs">
                      <div className="flex flex-wrap gap-1">
                        {s.classesAssigned.map(cls => (
                          <span key={cls} className="text-[9px] font-mono bg-slate-100 px-1.5 py-0.5 rounded text-slate-700">
                            {cls}
                          </span>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <Badge
                        className={`text-[9px] font-black uppercase ${
                          s.status === 'Overloaded'
                            ? 'bg-rose-500 text-white'
                            : s.status === 'Optimal'
                            ? 'bg-emerald-600 text-white'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {s.status}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        </TabsContent>

        {/* 2. SUBJECTS TAB */}
        <TabsContent value="subjects">
          <Card className="rounded-2xl border overflow-hidden shadow-xs">
            <Table>
              <TableHeader className="bg-slate-100 dark:bg-slate-800">
                <TableRow>
                  <TableHead className="font-black text-xs">Curriculum Subject</TableHead>
                  <TableHead className="font-black text-xs text-center">Total Scheduled Periods</TableHead>
                  <TableHead className="font-black text-xs text-center">Faculty Count</TableHead>
                  <TableHead className="font-black text-xs">Assigned Teachers</TableHead>
                  <TableHead className="font-black text-xs">Classes Covered</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {subjectAllocations.map(s => (
                  <TableRow key={s.subject} className="hover:bg-slate-50/50">
                    <TableCell className="font-bold text-xs text-slate-900">
                      <div className="flex items-center gap-2">
                        <BookOpen className="h-4 w-4 text-emerald-600" />
                        <span>{s.subject}</span>
                      </div>
                    </TableCell>
                    <TableCell className="text-center font-black text-sm text-indigo-700">
                      {s.totalPeriods}
                    </TableCell>
                    <TableCell className="text-center font-bold text-xs text-slate-700">
                      {s.teacherCount}
                    </TableCell>
                    <TableCell className="text-xs text-slate-600">
                      {s.teachers || '—'}
                    </TableCell>
                    <TableCell className="text-xs font-mono text-slate-600">
                      {s.classes || '—'}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        </TabsContent>

        {/* 3. FREE PERIODS TAB */}
        <TabsContent value="free_periods">
          <div className="space-y-4">
            <div className="p-4 rounded-2xl border bg-slate-50 text-xs text-slate-600 font-semibold">
              This matrix reveals which staff members have free periods in each time slot across Monday to Saturday for emergency substitutions and administrative coverage.
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {teacherFreePeriods.map(d => (
                <Card key={d.day} className="rounded-2xl border overflow-hidden shadow-xs">
                  <CardHeader className="bg-slate-100 dark:bg-slate-800 py-3 px-4 border-b">
                    <CardTitle className="text-xs font-black uppercase text-slate-900 flex items-center justify-between">
                      <span>{d.day}</span>
                      <span className="text-[10px] text-muted-foreground font-normal">8 Periods</span>
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-3 space-y-2">
                    {d.slots.map(s => (
                      <div key={s.periodNum} className="p-2 rounded-xl border bg-white flex items-center justify-between text-xs">
                        <span className="font-bold text-slate-800">Period {s.periodNum}</span>
                        <div className="flex items-center gap-1.5">
                          <Badge variant="outline" className="font-bold text-[10px] bg-emerald-50 text-emerald-800 border-emerald-300">
                            {s.freeCount} Free Staff
                          </Badge>
                        </div>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}

