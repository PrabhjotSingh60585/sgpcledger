'use client';

import React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  AlertTriangle,
  Bell,
  CalendarClock,
  CheckCircle2,
  FileSpreadsheet,
  Play,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  UploadCloud,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/firebase/provider';
import type {
  BiometricRecord,
  DayOfWeek,
  Employee,
  HolidayData,
  LeaveRequest,
  TimetablePeriod,
  TimetableSubstitutionLog,
  TeacherAvailability,
  TeacherSubjectMapping,
} from '@/lib/types';
import type {
  AcademicOutboxEvent,
  AcademicStage,
  BellPeriodSlot,
  BellSchedulePlan,
  SchoolCalendarConfig,
  StaffTimedAttendanceState,
  SubstitutionOverlayRecord,
} from '@/lib/academics/timetable-pro-types';
import { buildDatedOccurrencesForDate, toBranchDateKey } from '@/lib/academics/timetable-pro-engine';
import { evaluateAttendanceFeedHealth, getStaffTimedAttendanceState } from '@/lib/attendance-academic-bridge';
import { solveGlobalReliefPlan, type GlobalReliefPlanResult } from '@/lib/academics/global-relief-solver';
import {
  parseTeacherOnboardingCsv,
  reconcileTeacherOnboardingImport,
  type ImportReconciliationReport,
} from '@/lib/academics/onboarding-import';

interface TimetableStudioProPanelProps {
  branchId: string;
  periods: TimetablePeriod[];
  substitutions: TimetableSubstitutionLog[];
  mappings: TeacherSubjectMapping[];
  availabilities: TeacherAvailability[];
  employees: Employee[];
  biometricRecords: BiometricRecord[];
  holidays?: HolidayData | null;
  leaveRequests: LeaveRequest[];
  isReadOnly?: boolean;
  onRefreshOverlays?: () => Promise<void> | void;
}

const DEFAULT_BELL_SLOTS: BellPeriodSlot[] = [
  { periodNumber: 1, label: 'Period 1', labelPa: 'ਪੀਰੀਅਡ 1', startTime: '08:30', endTime: '09:10', startMin: 510, endMin: 550, kind: 'teaching', isTeachable: true },
  { periodNumber: 2, label: 'Period 2', labelPa: 'ਪੀਰੀਅਡ 2', startTime: '09:10', endTime: '09:50', startMin: 550, endMin: 590, kind: 'teaching', isTeachable: true },
  { periodNumber: 3, label: 'Period 3', labelPa: 'ਪੀਰੀਅਡ 3', startTime: '09:50', endTime: '10:30', startMin: 590, endMin: 630, kind: 'teaching', isTeachable: true },
  { periodNumber: 4, label: 'Period 4', labelPa: 'ਪੀਰੀਅਡ 4', startTime: '10:50', endTime: '11:30', startMin: 650, endMin: 690, kind: 'teaching', isTeachable: true },
  { periodNumber: 5, label: 'Period 5', labelPa: 'ਪੀਰੀਅਡ 5', startTime: '11:30', endTime: '12:10', startMin: 690, endMin: 730, kind: 'teaching', isTeachable: true },
  { periodNumber: 6, label: 'Period 6', labelPa: 'ਪੀਰੀਅਡ 6', startTime: '12:10', endTime: '12:50', startMin: 730, endMin: 770, kind: 'teaching', isTeachable: true },
];

export function TimetableStudioProPanel({
  branchId,
  periods,
  substitutions,
  mappings,
  availabilities,
  employees,
  biometricRecords,
  holidays = null,
  leaveRequests,
  isReadOnly = false,
  onRefreshOverlays,
}: TimetableStudioProPanelProps) {
  const { toast } = useToast();
  const { currentUser } = useAuth();
  const [targetDate, setTargetDate] = React.useState<string>(() => toBranchDateKey(new Date()));
  const [selectedStage, setSelectedStage] = React.useState<AcademicStage>('Primary');
  const [cutoffTime, setCutoffTime] = React.useState<string>('08:45');
  const [autoPublishApproved, setAutoPublishApproved] = React.useState<boolean>(false);
  const [bellSlots, setBellSlots] = React.useState<BellPeriodSlot[]>(DEFAULT_BELL_SLOTS);
  const [outboxEvents, setOutboxEvents] = React.useState<AcademicOutboxEvent[]>([]);
  const [isLoadingMeta, setIsLoadingMeta] = React.useState(false);
  const [isSolving, setIsSolving] = React.useState(false);
  const [solverResult, setSolverResult] = React.useState<GlobalReliefPlanResult | null>(null);

  // Onboarding CSV staging
  const [csvInput, setCsvInput] = React.useState<string>(
    'Employee Code,Teacher Name,Stage,Primary Subjects,Secondary Subjects,Classes,Approved Substitute Subjects,Max Daily,Max Weekly,Max Consecutive,Min Prep\n'
  );
  const [reconcileReport, setReconcileReport] = React.useState<ImportReconciliationReport | null>(null);
  const [isCommittingImport, setIsCommittingImport] = React.useState(false);

  const loadStudioMeta = React.useCallback(async () => {
    if (!currentUser) return;
    setIsLoadingMeta(true);
    try {
      const token = await currentUser.getIdToken();
      const res = await fetch(`/api/academics/timetable-substitution?branchId=${encodeURIComponent(branchId)}&date=${encodeURIComponent(targetDate)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (json?.success) {
        if (Array.isArray(json.bellPlans) && json.bellPlans[0]?.slots?.length) {
          setBellSlots(json.bellPlans[0].slots);
        }
        if (Array.isArray(json.calendarConfigs) && json.calendarConfigs[0]) {
          const cfg = json.calendarConfigs[0] as SchoolCalendarConfig;
          if (cfg.reportingCutoffTime) setCutoffTime(cfg.reportingCutoffTime);
          setAutoPublishApproved(Boolean(cfg.autoPublishApprovedLeaveCoverage));
        }
        if (Array.isArray(json.outboxEvents)) {
          setOutboxEvents(json.outboxEvents);
        }
      }
    } catch (err) {
      console.warn('Studio Pro meta load skipped:', err);
    } finally {
      setIsLoadingMeta(false);
    }
  }, [currentUser, branchId, targetDate]);

  React.useEffect(() => {
    loadStudioMeta();
  }, [loadStudioMeta]);

  const bellPlan: BellSchedulePlan = React.useMemo(
    () => ({
      id: `bell_${branchId}_${selectedStage.toLowerCase().replace(/\s+/g, '_')}`,
      branchId,
      name: `${selectedStage} Bell Schedule`,
      stage: selectedStage,
      isDefault: true,
      slots: bellSlots,
    }),
    [branchId, selectedStage, bellSlots]
  );

  const calendarConfig: SchoolCalendarConfig = React.useMemo(
    () => ({
      id: `cal_${branchId}`,
      branchId,
      timeZone: 'Asia/Kolkata',
      workingDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as DayOfWeek[],
      weeklyOffDays: ['Sunday'],
      reportingCutoffTime: cutoffTime,
      autoPublishApprovedLeaveCoverage: autoPublishApproved,
      overrides: [],
    }),
    [branchId, cutoffTime, autoPublishApproved]
  );

  const feedHealth = React.useMemo(
    () =>
      evaluateAttendanceFeedHealth({
        records: biometricRecords,
        employees,
        date: targetDate,
        cutoffTime,
        timeZone: 'Asia/Kolkata',
      }),
    [biometricRecords, employees, targetDate, cutoffTime]
  );

  const datedOccurrences = React.useMemo(
    () =>
      buildDatedOccurrencesForDate({
        branchId,
        dateKey: targetDate,
        periods,
        overlays: (substitutions || []) as unknown as SubstitutionOverlayRecord[],
        bellPlan,
        calendarConfig,
      }),
    [branchId, targetDate, periods, substitutions, bellPlan, calendarConfig]
  );

  const runGlobalSolverPreview = () => {
    setIsSolving(true);
    try {
      const attMap = new Map<string, StaffTimedAttendanceState>();
      const absentIds = new Set<string>();
      for (const emp of employees) {
        const st = getStaffTimedAttendanceState({
          records: biometricRecords,
          employees,
          employeeId: emp.id,
          date: targetDate,
          holidays,
          leaveRequests,
          cutoffTime,
          timeZone: 'Asia/Kolkata',
        });
        attMap.set(emp.id, st);
        if (st.isDefinitelyAbsentFullDay) absentIds.add(emp.id);
      }

      const affected = datedOccurrences.filter((o) => {
        if (o.overlay && o.overlay.status !== 'CANCELLED' && o.overlay.status !== 'UNRESOLVED') return false;
        return Boolean(o.teacherId && absentIds.has(o.teacherId));
      });

      const dayName = datedOccurrences[0]?.day;
      const allDayPeriods = dayName ? periods.filter((p) => p.day === dayName) : [];

      const res = solveGlobalReliefPlan({
        branchId,
        affectedOccurrences: affected,
        allDayPeriods,
        allWeekPeriods: periods,
        existingOverlays: (substitutions || []).filter((s) => toBranchDateKey(s.date) === targetDate) as unknown as SubstitutionOverlayRecord[],
        employees,
        mappings,
        availabilities,
        attendanceByTeacherId: attMap,
        bellPlan,
      });
      setSolverResult(res);
      toast({
        title: 'Global Relief Solver Complete',
        description: `Affected: ${res.totalAffected} · Covered: ${res.coveredCount} · Unresolved: ${res.unresolvedCount} (${res.durationMs}ms)`,
      });
    } finally {
      setIsSolving(false);
    }
  };

  const publishSolverAssignments = async () => {
    if (!currentUser || !solverResult) return;
    const toPublish = solverResult.assignments.filter((a) => !a.unresolved && a.assignedTeacherId);
    if (toPublish.length === 0) return;

    try {
      const token = await currentUser.getIdToken();
      for (const item of toPublish) {
        const occ = item.occurrence;
        await fetch('/api/academics/timetable-substitution', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            command: 'publish',
            branchId,
            date: targetDate,
            day: occ.day,
            periodId: occ.periodId,
            periodNumber: occ.periodNumber,
            startTime: occ.startTime,
            endTime: occ.endTime,
            className: occ.className,
            section: occ.section,
            subject: occ.subject,
            roomNumber: occ.roomNumber,
            originalTeacherId: occ.teacherId || '',
            originalTeacherName: occ.teacherName || 'Assigned Faculty',
            substituteTeacherId: item.assignedTeacherId,
            substituteTeacherName: item.assignedTeacherName,
            reason: `Autonomous Global Relief (${item.tier})`,
            triggerSource: 'ATTENDANCE_ABSENT',
          }),
        });
      }
      toast({
        title: 'Relief Plan Published',
        description: `Published ${toPublish.length} dated substitution overlay(s) for ${targetDate}.`,
      });
      await onRefreshOverlays?.();
      await loadStudioMeta();
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Publish Failed', description: err?.message });
    }
  };

  const handleSaveBellAndCalendar = async () => {
    if (!currentUser) return;
    try {
      const token = await currentUser.getIdToken();
      await Promise.all([
        fetch('/api/academics/records', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            module: 'bell_plans',
            action: 'save',
            recordId: bellPlan.id,
            recordData: { ...bellPlan, updatedAt: new Date().toISOString() },
          }),
        }),
        fetch('/api/academics/records', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            module: 'calendar_configs',
            action: 'save',
            recordId: calendarConfig.id,
            recordData: { ...calendarConfig, updatedAt: new Date().toISOString() },
          }),
        }),
      ]);
      toast({ title: 'Bell & Calendar Saved', description: `Saved ${selectedStage} bell plan and ${cutoffTime} IST cutoff.` });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Save Failed', description: err?.message });
    }
  };

  const handleStageCsv = () => {
    const rows = parseTeacherOnboardingCsv(csvInput);
    const report = reconcileTeacherOnboardingImport({
      rows,
      employees,
      branchId,
      approverUid: currentUser?.uid,
    });
    setReconcileReport(report);
    toast({
      title: 'Onboarding Staging Reconciled',
      description: `Matched: ${report.exactMatches + report.fuzzyMatches}/${report.totalRows} · Unmatched: ${report.unmatchedCount}`,
    });
  };

  const handleCommitMatchedMappings = async () => {
    if (!currentUser || !reconcileReport) return;
    const ready = reconcileReport.items.filter((i) => i.mappingCandidate && i.validationErrors.length === 0);
    if (ready.length === 0) return;

    setIsCommittingImport(true);
    try {
      const token = await currentUser.getIdToken();
      for (const item of ready) {
        await fetch('/api/academics/records', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            module: 'teacher_subjects',
            action: 'save',
            recordId: item.mappingCandidate!.id,
            recordData: item.mappingCandidate,
          }),
        });
      }
      toast({
        title: 'Teacher Mappings Committed',
        description: `Imported ${ready.length} verified teacher-subject-class mapping(s).`,
      });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Import Commit Failed', description: err?.message });
    } finally {
      setIsCommittingImport(false);
    }
  };

  const handleReplayOutbox = async () => {
    if (!currentUser) return;
    try {
      const token = await currentUser.getIdToken();
      const res = await fetch('/api/academics/outbox', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action: 'replay_pending', branchId }),
      });
      const json = await res.json();
      toast({
        title: 'Outbox Catch-Up Complete',
        description: `Replayed ${json.replayed || 0} of ${json.totalPending || 0} pending event(s).`,
      });
      await loadStudioMeta();
      await onRefreshOverlays?.();
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Outbox Replay Failed', description: err?.message });
    }
  };

  const exportDailyCoverageCsv = () => {
    const headers = ['Date', 'Period', 'Time', 'Class', 'Subject', 'Regular Teacher', 'Status', 'Substitute Teacher', 'Reason'];
    const lines = datedOccurrences.map((o) => [
      o.date,
      String(o.periodNumber),
      `${o.startTime}-${o.endTime}`,
      `${o.className}${o.section ? `-${o.section}` : ''}`,
      o.subject,
      o.teacherName || 'Unassigned',
      o.overlay?.status || 'REGULAR',
      o.overlay?.substituteTeacherName || '-',
      (o.overlay?.reason || '').replace(/,/g, ';'),
    ]);
    const csv = [headers.join(','), ...lines.map((l) => l.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `daily_coverage_${branchId}_${targetDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <Card className="border-slate-200 dark:border-slate-800 shadow-xs">
        <CardHeader className="py-4 px-5 border-b bg-slate-50/70 dark:bg-slate-900/50 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base font-black flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-emerald-600" />
              Timetable Studio Pro · Autonomous Control Room
              <span className="text-xs font-medium text-muted-foreground">(ਟਾਈਮਟੇਬਲ ਸਟੂਡੀਓ ਪ੍ਰੋ)</span>
            </CardTitle>
            <CardDescription className="text-xs">
              Dated overlays, cutoff-aware attendance health, global constrained relief solver, and CSV onboarding reconciliation.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              className="h-8 w-36 text-xs font-semibold"
            />
            <Badge
              variant={feedHealth.state === 'HEALTHY' ? 'default' : 'destructive'}
              className="text-[11px] font-bold"
            >
              Feed: {feedHealth.state} ({feedHealth.observedStaffCount}/{feedHealth.expectedStaffCount})
            </Badge>
            <Button size="sm" variant="outline" onClick={loadStudioMeta} disabled={isLoadingMeta} className="h-8 text-xs">
              <RefreshCw className={`h-3.5 w-3.5 mr-1 ${isLoadingMeta ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
            <Button size="sm" variant="outline" onClick={exportDailyCoverageCsv} className="h-8 text-xs">
              <FileSpreadsheet className="h-3.5 w-3.5 mr-1" />
              Export Sheet
            </Button>
          </div>
        </CardHeader>

        <CardContent className="p-4">
          <Tabs defaultValue="solver" className="space-y-4">
            <TabsList className="grid grid-cols-2 md:grid-cols-4 w-full">
              <TabsTrigger value="solver" className="text-xs font-bold">
                <Play className="h-3.5 w-3.5 mr-1" /> Relief Control Room
              </TabsTrigger>
              <TabsTrigger value="bell" className="text-xs font-bold">
                <Bell className="h-3.5 w-3.5 mr-1" /> Bell & Cutoff Config
              </TabsTrigger>
              <TabsTrigger value="import" className="text-xs font-bold">
                <UploadCloud className="h-3.5 w-3.5 mr-1" /> Primary CSV Staging
              </TabsTrigger>
              <TabsTrigger value="outbox" className="text-xs font-bold">
                <CalendarClock className="h-3.5 w-3.5 mr-1" /> Leave Sync Outbox ({outboxEvents.length})
              </TabsTrigger>
            </TabsList>

            <TabsContent value="solver" className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border bg-muted/20">
                <div className="text-xs space-y-0.5">
                  <div className="font-bold">{feedHealth.reason}</div>
                  <div className="text-muted-foreground">
                    Scheduled Occurrences on {targetDate}: <strong>{datedOccurrences.length}</strong>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button size="sm" onClick={runGlobalSolverPreview} disabled={isSolving} className="h-8 text-xs font-bold">
                    <Sparkles className="h-3.5 w-3.5 mr-1" />
                    {isSolving ? 'Solving...' : 'Solve Global Relief Plan'}
                  </Button>
                  {!isReadOnly && solverResult && solverResult.coveredCount > 0 && (
                    <Button size="sm" variant="default" onClick={publishSolverAssignments} className="h-8 text-xs font-bold bg-emerald-700 hover:bg-emerald-800">
                      <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                      Publish {solverResult.coveredCount} Overlay(s)
                    </Button>
                  )}
                </div>
              </div>

              {solverResult && (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-xs">Period</TableHead>
                      <TableHead className="text-xs">Class / Subject</TableHead>
                      <TableHead className="text-xs">Absent Teacher</TableHead>
                      <TableHead className="text-xs">Proposed / Solved Cover</TableHead>
                      <TableHead className="text-xs">Tier / Diagnostics</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {solverResult.assignments.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} className="text-center text-xs text-muted-foreground py-6">
                          No uncovered absent-teacher periods detected for {targetDate}.
                        </TableCell>
                      </TableRow>
                    ) : (
                      solverResult.assignments.map((a) => (
                        <TableRow key={a.occurrence.occurrenceId}>
                          <TableCell className="text-xs font-bold">
                            P{a.occurrence.periodNumber} ({a.occurrence.startTime}-{a.occurrence.endTime})
                          </TableCell>
                          <TableCell className="text-xs">
                            {a.occurrence.className} · <strong>{a.occurrence.subject}</strong>
                          </TableCell>
                          <TableCell className="text-xs">{a.occurrence.teacherName}</TableCell>
                          <TableCell className="text-xs">
                            {a.unresolved ? (
                              <Badge variant="destructive" className="text-[10px]">
                                <AlertTriangle className="h-3 w-3 mr-1" /> UNRESOLVED
                              </Badge>
                            ) : (
                              <Badge className="bg-emerald-600 text-white text-[10px]">
                                {a.assignedTeacherName}
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell className="text-[11px] text-muted-foreground">
                            {a.unresolved ? a.unresolvedReason : `${a.tier} (cost ${a.cost})`}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              )}
            </TabsContent>

            <TabsContent value="bell" className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <Label className="text-xs font-bold">Academic Stage</Label>
                  <select
                    value={selectedStage}
                    onChange={(e) => setSelectedStage(e.target.value as AcademicStage)}
                    className="w-full h-9 rounded-md border px-2 text-xs bg-background"
                  >
                    <option value="Pre-Primary">Pre-Primary</option>
                    <option value="Primary">Primary</option>
                    <option value="Middle">Middle</option>
                    <option value="Secondary">Secondary</option>
                    <option value="Senior Secondary">Senior Secondary</option>
                  </select>
                </div>
                <div>
                  <Label className="text-xs font-bold">Reporting Cutoff (IST)</Label>
                  <Input
                    type="time"
                    value={cutoffTime}
                    onChange={(e) => setCutoffTime(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
                <div className="flex items-end gap-2">
                  <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer pb-2">
                    <input
                      type="checkbox"
                      checked={autoPublishApproved}
                      onChange={(e) => setAutoPublishApproved(e.target.checked)}
                    />
                    Auto-publish approved leave relief
                  </label>
                </div>
              </div>
              {!isReadOnly && (
                <Button size="sm" onClick={handleSaveBellAndCalendar} className="h-8 text-xs font-bold">
                  Save Bell & Calendar Policy
                </Button>
              )}
            </TabsContent>

            <TabsContent value="import" className="space-y-3">
              <Label className="text-xs font-bold">Paste Google Form / CSV Teacher Onboarding Export</Label>
              <Textarea
                rows={4}
                value={csvInput}
                onChange={(e) => setCsvInput(e.target.value)}
                className="font-mono text-xs"
              />
              <div className="flex items-center gap-2">
                <Button size="sm" variant="outline" onClick={handleStageCsv} className="h-8 text-xs font-bold">
                  Stage & Reconcile CSV
                </Button>
                {!isReadOnly && reconcileReport && reconcileReport.totalRows > reconcileReport.errorCount && (
                  <Button size="sm" onClick={handleCommitMatchedMappings} disabled={isCommittingImport} className="h-8 text-xs font-bold">
                    Commit Verified Mappings
                  </Button>
                )}
              </div>
              {reconcileReport && (
                <div className="text-xs p-3 rounded-lg border bg-muted/20 space-y-1">
                  <div className="font-bold">
                    Total: {reconcileReport.totalRows} · Exact: {reconcileReport.exactMatches} · Fuzzy: {reconcileReport.fuzzyMatches} · Unmatched: {reconcileReport.unmatchedCount}
                  </div>
                  {reconcileReport.items.filter((i) => i.validationErrors.length > 0).map((item) => (
                    <div key={item.row.rowIndex} className="text-rose-600 flex items-center gap-1">
                      <ShieldAlert className="h-3 w-3" /> Row {item.row.rowIndex} ({item.row.teacherName}): {item.validationErrors.join('; ')}
                    </div>
                  ))}
                </div>
              )}
            </TabsContent>

            <TabsContent value="outbox" className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="text-xs text-muted-foreground">
                  Durable outbox tracks leave submissions, approvals, rejections, and attendance sync triggers.
                </div>
                {!isReadOnly && (
                  <Button size="sm" variant="outline" onClick={handleReplayOutbox} className="h-8 text-xs font-bold">
                    <RefreshCw className="h-3.5 w-3.5 mr-1" /> Replay Pending Events
                  </Button>
                )}
              </div>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-xs">Event</TableHead>
                    <TableHead className="text-xs">Target Dates</TableHead>
                    <TableHead className="text-xs">Status</TableHead>
                    <TableHead className="text-xs">Updated</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {outboxEvents.slice(0, 10).map((ev) => (
                    <TableRow key={ev.id}>
                      <TableCell className="text-xs font-bold">{ev.eventType}</TableCell>
                      <TableCell className="text-xs">{(ev.targetDates || []).join(', ')}</TableCell>
                      <TableCell className="text-xs">
                        <Badge variant={ev.status === 'COMPLETED' ? 'default' : ev.status === 'FAILED' ? 'destructive' : 'secondary'} className="text-[10px]">
                          {ev.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-[11px] text-muted-foreground">{ev.updatedAt?.slice(0, 19)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
}
