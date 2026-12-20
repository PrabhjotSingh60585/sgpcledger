'use client';
import { useSearchParams } from 'next/navigation';

import * as React from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';
import { useFirestore } from '@/firebase';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  Upload,
  X,
  RefreshCw,
  Activity,
  Server,
  FileSpreadsheet,
  Calendar as CalendarIcon,
  FileText,
  CheckCircle2,
  AlertTriangle,
  Clock,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
  FileCheck,
  Loader2,
  Sparkles,
  Download,
  Landmark,
  CalendarDays,
  SlidersHorizontal,
  Timer,
  Edit3,
  PlusCircle,
  Building2,
  Globe2,
  Fingerprint,
  Webhook,
  Link as LinkIcon,
  Edit,
  Lock,
  Unlock,
  Settings2,
  UserCheck,
  UserX,
  Database,
  Search,
  LayoutGrid,
  ArrowRight,
  Zap,
  AlertCircle,
  Layers,
  Check,
  Calendar,
  Trash2,
  Save,
  Filter,
  ArrowUpDown,
} from 'lucide-react';
import { format } from 'date-fns';
import type { BiometricRecord, Salary, HolidayItem, HolidayCategory, AttendanceTimeLimits, AttendanceLog } from '@/lib/types';
import DetailedAttendanceReport from './detailed-attendance-report';
import {
  fetchBiometricLogsAction,
  syncGoogleCalendarHolidaysAction,
} from '@/app/actions';
import { Calendar as DayPickerCalendar } from '@/components/ui/calendar';
import HolidayManagerDialog from '@/components/salary/holiday-manager-dialog';
import {
  getPunjabGovtHolidays,
  getSgpcHolidays,
  getAllPunjabAndSgpcHolidays
} from '@/lib/punjab-sgpc-holidays';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogClose,
} from '@/components/ui/dialog';
import {
  parseUniversalAttendanceFile,
  aggregatePunchesIntoRecords,
  evaluateAttendanceRules,
  type AttendanceParseOptions,
  type AttendanceParseResult,
  type EmployeeAttendanceSummary
} from '@/lib/attendance-parser';

import { writeBatch, doc, setDoc, getDoc, collection, query, where, getDocs, deleteDoc, runTransaction, updateDoc, addDoc, onSnapshot, orderBy, limit } from 'firebase/firestore';
import { isGenuineUid } from '@/lib/user-identity-resolver';

import { cn } from '@/lib/utils';
import * as XLSX from 'xlsx';

import { UnifiedBiometricSetupHub } from '@/components/salary/unified-biometric-setup-hub';
import { AttendanceSettingsPanel } from '@/components/salary/attendance-settings-panel';
import ShiftsTab from './shifts-tab';
import ApplyShiftsTab from './apply-shifts-tab';
import { LeaveHubClient } from '@/app/dashboard/leaves/leave-hub-client';
import { Cpu, SlidersHorizontal as SettingsIcon } from 'lucide-react';
import { getEmployeeServiceEndDate } from '@/lib/employee-service-dates';

async function getBiometricAuthHeaders(
  user: { getIdToken: (forceRefresh?: boolean) => Promise<string> } | null,
  includeJson = false,
  forceRefresh = false
): Promise<Record<string, string>> {
  if (!user) throw new Error('Sign in again to view or manage biometric data.');
  const token = forceRefresh ? await user.getIdToken(true) : await user.getIdToken();
  return {
    ...(includeJson ? { 'Content-Type': 'application/json' } : {}),
    Authorization: `Bearer ${token}`,
  };
}

type BiometricAutomationPolicy = {
  autoAdjustTimetable: boolean;
  halfDayThresholdHours: number;
  singlePunchPolicy: 'half_day' | 'present' | 'absent';
  enforceTimeLimits: boolean;
  maxInTime: string;
  halfDayInTimeCutoff: string;
  minOutTime: string;
  minFullDayHours: number;
  minHalfDayHours: number;
  considerSundaysAsOff: boolean;
  includeHolidays: boolean;
};

const DEFAULT_BIOMETRIC_AUTOMATION_POLICY: BiometricAutomationPolicy = {
  autoAdjustTimetable: false,
  halfDayThresholdHours: 4,
  singlePunchPolicy: 'half_day',
  enforceTimeLimits: false,
  maxInTime: '09:30',
  halfDayInTimeCutoff: '11:00',
  minOutTime: '17:00',
  minFullDayHours: 7,
  minHalfDayHours: 4,
  considerSundaysAsOff: true,
  includeHolidays: true,
};

function AttendanceSideRibbon({
  totalItems,
  onScrollToTop,
  onScrollToBottom,
  onJumpToIndex,
}: {
  totalItems: number;
  onScrollToTop: () => void;
  onScrollToBottom: () => void;
  onJumpToIndex: (index: number) => void;
}) {
  const step = totalItems > 60 ? 10 : totalItems > 25 ? 5 : 2;
  const bookmarks: number[] = [];
  for (let i = 1; i <= totalItems; i += step) {
    bookmarks.push(i);
  }
  if (bookmarks.length > 0 && bookmarks[bookmarks.length - 1] !== totalItems && totalItems > 1) {
    bookmarks.push(totalItems);
  }

  return (
    <div
      className="w-12 bg-slate-900 text-white flex flex-col items-center py-2 px-1 select-none shrink-0 shadow-xl border-l border-slate-700 justify-between transition-all z-20"
      title="Attendance Quick Scroll Ribbon"
    >
      <button
        type="button"
        onClick={onScrollToTop}
        className="h-7 w-7 rounded-lg bg-slate-800 hover:bg-cyan-400 hover:text-slate-950 flex items-center justify-center transition-colors text-slate-300"
        title="Scroll to Top"
      >
        <ChevronUp className="h-4 w-4" />
      </button>

      {/* Index Jump Ribbon Pills */}
      <div className="flex flex-col gap-1 my-2 overflow-y-auto max-h-[460px] scrollbar-none items-center w-full py-1">
        <span className="text-[8px] font-black uppercase text-slate-400 mb-0.5 tracking-tighter">JUMP</span>
        {bookmarks.map((idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => onJumpToIndex(idx - 1)}
            className="w-8 h-5 rounded text-[9px] font-black font-mono bg-slate-800/90 hover:bg-cyan-400 hover:text-slate-950 text-cyan-300 transition-all flex items-center justify-center shadow-xs"
            title={`Jump to Staff #${idx}`}
          >
            #{idx}
          </button>
        ))}
      </div>

      <button
        type="button"
        onClick={onScrollToBottom}
        className="h-7 w-7 rounded-lg bg-slate-800 hover:bg-cyan-400 hover:text-slate-950 flex items-center justify-center transition-colors text-slate-300"
        title="Scroll to Bottom"
      >
        <ChevronDown className="h-4 w-4" />
      </button>
    </div>
  );
}

function BiometricUploadCard({
  month,
  year,
  onPeriodChange,
  view = 'all',
}: {
  month: number;
  year: number;
  onPeriodChange: (month: number, year: number) => void;
  view?: 'all' | 'devices' | 'holidays' | 'rules';
}) {
  const {
    saveBiometricData,
    saveBiometricAttendance,
    employees,
    salaries,
    salaryStructures,
    holidays,
    updateHolidays,
    shifts,
    currentUser,
    currentBranchId: branchRootId,
    currentUserProfile,
    employeeGroups,
    getGroupName,
    isSuperAdmin,
  } = useData();
  const firestore = useFirestore();
  const db = firestore;
  const currentBranchId = branchRootId;
  const { toast } = useToast();

  const [holidaySearch, setHolidaySearch] = React.useState('');
  const [holidayCategoryFilter, setHolidayCategoryFilter] = React.useState('all');
  const [file, setFile] = React.useState<File | null>(null);
  const [isProcessing, setIsProcessing] = React.useState(false);
  const [isSyncing, setIsSyncing] = React.useState(false);
  const [isCommitting, setIsCommitting] = React.useState(false);
  const [parseResult, setParseResult] = React.useState<AttendanceParseResult | null>(null);
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [expandedEmployeeId, setExpandedEmployeeId] = React.useState<string | null>(null);
  const [mappingOpen, setMappingOpen] = React.useState(false);
  const [unmatchedProfiles, setUnmatchedProfiles] = React.useState<{id: string, name: string}[]>([]);
  const [currentSyncFile, setCurrentSyncFile] = React.useState<File | null>(null);
  const [localMapping, setLocalMapping] = React.useState<Record<string, string>>({});
  const [isSavingMapping, setIsSavingMapping] = React.useState(false);

  // Pre-Commit Audit Modal Filters & Individual Actions State
  const [auditGroupFilter, setAuditGroupFilter] = React.useState<string>('all');
  const [auditSearchQuery, setAuditSearchQuery] = React.useState<string>('');
  const [auditStatusFilter, setAuditStatusFilter] = React.useState<'all' | 'matched' | 'unmatched' | 'has_absent'>('all');
  const [isUpdatingSingleEmp, setIsUpdatingSingleEmp] = React.useState<string | null>(null);
  const [savedEmpIds, setSavedEmpIds] = React.useState<Set<string>>(new Set());
  const [lockedEmpIds, setLockedEmpIds] = React.useState<Set<string>>(new Set());
  const localLockedPeriodRef = React.useRef<string>('');
  const localLockedIdsRef = React.useRef<Set<string>>(new Set());
  const manuallyUnlockedIdsRef = React.useRef<Set<string>>(new Set());

  React.useEffect(() => {
    const periodKey = `${month}-${year}`;
    if (localLockedPeriodRef.current !== periodKey) {
      localLockedPeriodRef.current = periodKey;
      localLockedIdsRef.current = new Set();
      manuallyUnlockedIdsRef.current = new Set();
    }
    const locked = new Set<string>(localLockedIdsRef.current);
    (salaries || []).forEach((s) => {
      if (s.month === month && s.year === year && (s.isLocked || s.attendanceLocked) && s.employeeId && !manuallyUnlockedIdsRef.current.has(s.employeeId)) {
        locked.add(s.employeeId);
      }
    });
    setLockedEmpIds(locked);
  }, [salaries, month, year]);
  const [expandAllDays, setExpandAllDays] = React.useState<boolean>(false);
  const auditScrollRef = React.useRef<HTMLDivElement>(null);

  const handleScrollAuditTop = () => {
    if (auditScrollRef.current) {
      auditScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleScrollAuditBottom = () => {
    if (auditScrollRef.current) {
      auditScrollRef.current.scrollTo({ top: auditScrollRef.current.scrollHeight, behavior: 'smooth' });
    }
  };

  const handleJumpToStaffIndex = (index: number) => {
    const el = document.getElementById(`audit-staff-row-${index}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  // Target Period Configuration
  const auditStartDate = `${year}-${String(month).padStart(2, '0')}-01`;
  const auditEndDate = `${year}-${String(month).padStart(2, '0')}-${String(new Date(year, month, 0).getDate()).padStart(2, '0')}`;

  // Attendance & Calculation Rules
  const [halfDayThresholdHours, setHalfDayThresholdHours] = React.useState<number>(4);
  const [singlePunchPolicy, setSinglePunchPolicy] = React.useState<'half_day' | 'present' | 'absent'>('half_day');
  const [considerSundaysAsOff, setConsiderSundaysAsOff] = React.useState<boolean>(true);
  const [includeHolidays, setIncludeHolidays] = React.useState<boolean>(true);

  // Biometric Time Limits
  const [enforceTimeLimits, setEnforceTimeLimits] = React.useState<boolean>(false);
  const [maxInTime, setMaxInTime] = React.useState<string>('09:30');
  const [halfDayInTimeCutoff, setHalfDayInTimeCutoff] = React.useState<string>('11:00');
  const [minOutTime, setMinOutTime] = React.useState<string>('17:00');
  const [minFullDayHours, setMinFullDayHours] = React.useState<number>(7);
  const [minHalfDayHours, setMinHalfDayHours] = React.useState<number>(4);
  const [showTimeLimitsSettings, setShowTimeLimitsSettings] = React.useState<boolean>(false);
  const [isSavingTimeLimits, setIsSavingTimeLimits] = React.useState<boolean>(false);

  // Biometric Webhook & direct device settings
  const [biometricApiOpen, setBiometricApiOpen] = React.useState(false);
  const [directLanPullAvailable, setDirectLanPullAvailable] = React.useState(false);
  const [localIp, setLocalIp] = React.useState('');
  const [localPort, setLocalPort] = React.useState('4370');
  const [isSavingLocal, setIsSavingLocal] = React.useState(false);
  const [isTestingLocal, setIsTestingLocal] = React.useState(false);
  const [apiKey, setApiKey] = React.useState<any>(null);
  const [webhookStatus, setWebhookStatus] = React.useState<any>(null);
  const [biometricPolicy, setBiometricPolicy] = React.useState<BiometricAutomationPolicy>(DEFAULT_BIOMETRIC_AUTOMATION_POLICY);
  const [isGeneratingKey, setIsGeneratingKey] = React.useState(false);
  const [isTestingKey, setIsTestingKey] = React.useState(false);
  const [isSavingBiometricPolicy, setIsSavingBiometricPolicy] = React.useState(false);

  const today = new Date();

  // Holiday Management & Calendar State
  const [holidayManagerOpen, setHolidayManagerOpen] = React.useState<boolean>(false);
  const [isSyncingGoogleHolidays, setIsSyncingGoogleHolidays] = React.useState<boolean>(false);
  const [calendarMonth, setCalendarMonth] = React.useState<Date>(() => {
    if (year && month) {
      return new Date(year, month - 1, 1);
    }
    return new Date(today.getFullYear(), today.getMonth(), 1);
  });

  // Sync calendar month whenever the parent period changes
  React.useEffect(() => {
    if (year && month) {
      setCalendarMonth(new Date(year, month - 1, 1));
    }
  }, [year, month]);
  // Spreadsheet & Formula Dialog State


  // Attendance Inline Correction Handlers for Audit
  const handleToggleAuditDayStatus = (empId: string, day: number) => {
    if (!parseResult) return;
    const cycle: Record<string, 'P' | 'HD' | 'OD' | 'CL' | 'ML' | 'WO' | 'H' | 'A' | 'LWP'> = {
      P: 'HD',
      HD: 'OD',
      OD: 'CL',
      CL: 'ML',
      ML: 'WO',
      WO: 'H',
      H: 'A',
      A: 'LWP',
      LWP: 'P',
    };

    const updatedSummaries = parseResult.summaries.map(s => {
      if (s.employee.id !== empId) return s;
      const currentStatus = s.dailyStatus[day]?.status || 'A';
      const nextStatus = cycle[currentStatus] || 'P';

      const newDailyStatus = {
        ...s.dailyStatus,
        [day]: {
          ...s.dailyStatus[day],
          date: `${year}-${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`,
          day,
          status: nextStatus,
          remarks: `Corrected to ${nextStatus}`,
        }
      };

      // Recompute counts for this employee
      let pCount = 0;
      let hdCount = 0;
      let odCount = 0;
      let clCount = 0;
      let mlCount = 0;
      let sunCount = 0;
      let holCount = 0;
      let absCount = 0;
      let lwpCount = 0;

      for (let d = 1; d <= s.totalDays; d++) {
        const st = newDailyStatus[d]?.status || 'A';
        if (st === 'P') pCount++;
        else if (st === 'HD') hdCount++;
        else if (st === 'OD') odCount++;
        else if (st === 'CL') clCount++;
        else if (st === 'ML') mlCount++;
        else if (st === 'WO') sunCount++;
        else if (st === 'H') holCount++;
        else if (st === 'LWP') lwpCount++;
        else if (st === 'A') absCount++;
      }

      const netLwp = lwpCount + absCount;
      const payable = Math.max(0, pCount + (hdCount * 0.5) + odCount + clCount + mlCount + sunCount + holCount - (s.breakDays || 0) - netLwp);
      const baseAmt = Number(s.employee.amount) || 0;
      const prorated = s.employee.calculationSource === 'Daily Wage' 
        ? Math.round(baseAmt * payable) 
        : (s.totalDays > 0 ? Math.round((baseAmt / s.totalDays) * payable) : 0);

      return {
        ...s,
        presentDays: pCount,
        halfDays: hdCount,
        onDutyDays: odCount,
        casualLeaves: clCount,
        medicalLeaves: mlCount,
        sundaysOff: sunCount,
        holidaysOff: holCount,
        unexcusedAbsents: absCount,
        lwp: netLwp,
        payableDays: payable,
        proratedBasic: prorated,
        dailyStatus: newDailyStatus,
      };
    });

    let totalP = 0, totalHD = 0, totalOD = 0, totalHol = 0, totalL = 0, totalPay = 0;
    updatedSummaries.forEach(s => {
      totalP += s.presentDays;
      totalHD += s.halfDays;
      totalOD += s.onDutyDays;
      totalHol += (s.sundaysOff + s.holidaysOff);
      totalL += s.lwp;
      totalPay += s.payableDays;
    });

    setParseResult({
      ...parseResult,
      summaries: updatedSummaries,
      stats: {
        ...parseResult.stats,
        totalPresentDays: totalP,
        totalHalfDays: totalHD,
        totalOnDutyDays: totalOD,
        totalHolidaysAndOff: totalHol,
        totalLwpDays: totalL,
        totalPayableDays: totalPay,
      }
    });

    // Clear saved state until the user explicitly clicks Save / Update to commit and lock.
    setSavedEmpIds((prev) => {
      if (!prev.has(empId)) return prev;
      const next = new Set(prev);
      next.delete(empId);
      return next;
    });
  };

  const handleUpdateAuditBreakDays = (empId: string, val: number) => {
    if (!parseResult) return;
    const breakD = Math.max(0, val);
    const updatedSummaries = parseResult.summaries.map(s => {
      if (s.employee.id !== empId) return s;
      const payable = Math.max(0, s.presentDays + (s.halfDays * 0.5) + s.onDutyDays + (s.casualLeaves || 0) + (s.medicalLeaves || 0) + s.sundaysOff + s.holidaysOff - breakD - s.lwp);
      const baseAmt = Number(s.employee.amount) || 0;
      const prorated = s.employee.calculationSource === 'Daily Wage'
        ? Math.round(baseAmt * payable)
        : (s.totalDays > 0 ? Math.round((baseAmt / s.totalDays) * payable) : 0);
      return {
        ...s,
        breakDays: breakD,
        payableDays: payable,
        proratedBasic: prorated,
      };
    });
    setParseResult({ ...parseResult, summaries: updatedSummaries });

    setSavedEmpIds((prev) => {
      if (!prev.has(empId)) return prev;
      const next = new Set(prev);
      next.delete(empId);
      return next;
    });
  };

  // Reconstruct biometric punch records from audit day matrix
  const buildBiometricRecordsForSummary = React.useCallback((summary: EmployeeAttendanceSummary) => {
    const records: BiometricRecord[] = [];
    for (let d = 1; d <= summary.totalDays; d++) {
      const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const stObj = summary.dailyStatus[d];
      const st = stObj?.status || 'A';
      // Only real punches are stored. A day without a punch keeps empty times so
      // the matrix never claims a presence the biometric device did not record.
      const inTime = stObj?.inTime || '';
      const outTime = stObj?.outTime || '';

      records.push({
        employeeId: summary.employee.id,
        name: summary.employee.name,
        date: dateStr,
        inTime,
        outTime,
        status: st,
        isHalfDay: st === 'HD',
        isOnDuty: st === 'OD',
        remarks: stObj?.remarks || '',
      });
    }
    return records;
  }, [month, year]);

  // Salary calculation is intentionally not performed here. Attendance save
  // queues a verified draft and the background payroll worker is authoritative.

  // Distinct groups for Audit filter
  const distinctGroups = React.useMemo(() => {
    if (!parseResult) return [];
    const groupMap = new Map<string, string>();
    parseResult.summaries.forEach((s) => {
      const gid = s.employee.groupId || 'ungrouped';
      const gname = s.employee.groupId && getGroupName ? getGroupName(s.employee.groupId) : 'General / Ungrouped';
      groupMap.set(gid, gname);
    });
    return Array.from(groupMap.entries()).map(([id, name]) => ({ id, name }));
  }, [parseResult, getGroupName]);

  // Filtered summaries according to Group filter, Status filter, and Search Query
  const filteredSummaries = React.useMemo(() => {
    if (!parseResult) return [];
    return parseResult.summaries.filter((s) => {
      // Group Filter
      if (auditGroupFilter !== 'all') {
        const empGroupId = s.employee.groupId || 'ungrouped';
        if (empGroupId !== auditGroupFilter) return false;
      }

      // Status Filter
      if (auditStatusFilter === 'matched' && !s.isMatched) return false;
      if (auditStatusFilter === 'unmatched' && s.isMatched) return false;
      if (auditStatusFilter === 'has_absent' && (s.unexcusedAbsents || 0) === 0 && (s.lwp || 0) === 0) return false;

      // Search Query
      if (auditSearchQuery.trim()) {
        const query = auditSearchQuery.toLowerCase();
        const name = (s.employee.name || '').toLowerCase();
        const bio = (s.employee.biometricId || '').toLowerCase();
        const des = (s.employee.designation || '').toLowerCase();
        return name.includes(query) || bio.includes(query) || des.includes(query);
      }

      return true;
    });
  }, [parseResult, auditGroupFilter, auditStatusFilter, auditSearchQuery]);

  // Save/Update individual employee attendance and draft salary
  const handleUpdateSingleStaff = async (summary: EmployeeAttendanceSummary) => {
    if (!firestore || !currentUser) {
      toast({
        variant: 'destructive',
        title: 'Authentication Error',
        description: 'Please sign in to update employee attendance.',
      });
      return;
    }

    const empId = summary.employee.id;
    setIsUpdatingSingleEmp(empId);

    try {
      const branchId = branchRootId || currentUserProfile?.branchId || currentUser.uid;
      const monthPrefix = `${year}-${String(month).padStart(2, '0')}`;

      // 1. Reconstruct and save biometric records for this employee
      const empRecords = buildBiometricRecordsForSummary(summary);
      const existingRecords = parseResult?.records || [];
      const otherRecords = existingRecords.filter(
        (r) => !(r.employeeId === empId && r.date.startsWith(monthPrefix))
      );
      const updatedRecords = [...otherRecords, ...empRecords];
      await saveBiometricData(updatedRecords);

      if (parseResult) {
        setParseResult((current) => current ? {
          ...current,
          records: updatedRecords,
        } : current);
      }

      // 2. Queue a minimal verified attendance draft for the background payroll worker.
      await saveBiometricAttendance(
        empId,
        month,
        year,
        summary.casualLeaves || 0,
        summary.medicalLeaves || 0,
        summary.lwp || 0,
        summary.breakDays || 0,
        branchId
      );

      manuallyUnlockedIdsRef.current.delete(empId);
      localLockedIdsRef.current.add(empId);
      setSavedEmpIds((prev) => new Set(prev).add(empId));
      setLockedEmpIds((prev) => new Set(prev).add(empId));

      toast({
        title: 'Attendance Queued for Payroll 🟢',
        description: `Saved and locked attendance for ${summary.employee.name}. The background calculator will create the draft salary (${summary.payableDays}/${summary.totalDays} payable days).`,
      });
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Update Failed',
        description: (err instanceof Error ? err.message : String(err)) || 'Could not update employee attendance.',
      });
    } finally {
      setIsUpdatingSingleEmp(null);
    }
  };

  React.useEffect(() => {
    setCalendarMonth(new Date(year, month - 1, 1));
  }, [year, month]);

  // Load branch-specific saved time limit rules
  React.useEffect(() => {
    if (!currentBranchId) return;
    let isMounted = true;

    // 1. Instant cache load from localStorage
    try {
      const cached = localStorage.getItem(`sgpc_time_limits_${currentBranchId}`);
      if (cached) {
        const p = JSON.parse(cached);
        if (p && typeof p.enforceTimeLimits === 'boolean') {
          setEnforceTimeLimits(p.enforceTimeLimits);
          if (p.maxInTime) setMaxInTime(p.maxInTime);
          if (p.halfDayInTimeCutoff) setHalfDayInTimeCutoff(p.halfDayInTimeCutoff);
          if (p.minOutTime) setMinOutTime(p.minOutTime);
          if (p.minFullDayHours !== undefined) setMinFullDayHours(Number(p.minFullDayHours));
          if (p.minHalfDayHours !== undefined) setMinHalfDayHours(Number(p.minHalfDayHours));
          if (p.halfDayThresholdHours !== undefined) setHalfDayThresholdHours(Number(p.halfDayThresholdHours));
          if (p.singlePunchPolicy) setSinglePunchPolicy(p.singlePunchPolicy);
          if (typeof p.considerSundaysAsOff === 'boolean') setConsiderSundaysAsOff(p.considerSundaysAsOff);
          if (typeof p.includeHolidays === 'boolean') setIncludeHolidays(p.includeHolidays);
        }
      }
    } catch (_) {}

    // 2. Fetch from /api/biometric/config and Firestore
    const loadPolicy = async () => {
      try {
        const res = await fetch(`/api/biometric/config?branchId=${encodeURIComponent(currentBranchId)}`, {
          headers: await getBiometricAuthHeaders(currentUser),
          cache: 'no-store',
        });
        const contentType = res.headers.get('content-type') || '';
        if (res.ok && contentType.includes('application/json')) {
          const json = await res.json();
          if (isMounted) {
            setDirectLanPullAvailable(json?.runtimeCapabilities?.directLanPull === true);
            setLocalIp(String(json?.data?.machine?.ip || ''));
            setLocalPort(String(json?.data?.machine?.port || 4370));
          }
          const limits = json?.data?.timeLimits;
          if (limits && isMounted && typeof limits.enforceTimeLimits === 'boolean') {
            setEnforceTimeLimits(limits.enforceTimeLimits);
            if (limits.maxInTime) setMaxInTime(limits.maxInTime);
            if (limits.halfDayInTimeCutoff) setHalfDayInTimeCutoff(limits.halfDayInTimeCutoff);
            if (limits.minOutTime) setMinOutTime(limits.minOutTime);
            if (limits.minFullDayHours !== undefined) setMinFullDayHours(Number(limits.minFullDayHours));
            if (limits.minHalfDayHours !== undefined) setMinHalfDayHours(Number(limits.minHalfDayHours));
            if (limits.halfDayThresholdHours !== undefined) setHalfDayThresholdHours(Number(limits.halfDayThresholdHours));
            if (limits.singlePunchPolicy) setSinglePunchPolicy(limits.singlePunchPolicy);
            if (typeof limits.considerSundaysAsOff === 'boolean') setConsiderSundaysAsOff(limits.considerSundaysAsOff);
            if (typeof limits.includeHolidays === 'boolean') setIncludeHolidays(limits.includeHolidays);
          }
        }
      } catch (_) {}

      if (db) {
        try {
          const snap = await getDoc(doc(db, 'system_settings', `biometric_policy_${currentBranchId}`));
          if (snap.exists() && isMounted) {
            const data = snap.data();
            if (typeof data.enforceTimeLimits === 'boolean') setEnforceTimeLimits(data.enforceTimeLimits);
            if (data.maxInTime) setMaxInTime(data.maxInTime);
            if (data.halfDayInTimeCutoff) setHalfDayInTimeCutoff(data.halfDayInTimeCutoff);
            if (data.minOutTime) setMinOutTime(data.minOutTime);
            if (data.minFullDayHours !== undefined) setMinFullDayHours(Number(data.minFullDayHours));
            if (data.minHalfDayHours !== undefined) setMinHalfDayHours(Number(data.minHalfDayHours));
            if (data.halfDayThresholdHours !== undefined) setHalfDayThresholdHours(Number(data.halfDayThresholdHours));
            if (data.singlePunchPolicy) setSinglePunchPolicy(data.singlePunchPolicy);
            if (typeof data.considerSundaysAsOff === 'boolean') setConsiderSundaysAsOff(data.considerSundaysAsOff);
            if (typeof data.includeHolidays === 'boolean') setIncludeHolidays(data.includeHolidays);
          }
        } catch (_) {}
      }
    };

    loadPolicy();
    return () => { isMounted = false; };
  }, [currentBranchId, db]);

  const handleSaveTimeLimits = async () => {
    if (!currentBranchId) return;
    setIsSavingTimeLimits(true);
    const policy = {
      enforceTimeLimits,
      maxInTime,
      halfDayInTimeCutoff,
      minOutTime,
      minFullDayHours: Number(minFullDayHours),
      minHalfDayHours: Number(minHalfDayHours),
      halfDayThresholdHours: Number(halfDayThresholdHours),
      singlePunchPolicy,
      considerSundaysAsOff,
      includeHolidays,
      updatedAt: new Date().toISOString(),
      updatedBy: currentUser?.uid || 'branch_user',
    };

    try {
      // 1. Store in localStorage
      try {
        localStorage.setItem(`sgpc_time_limits_${currentBranchId}`, JSON.stringify(policy));
      } catch (_) {}

      // 2. Persist to Firestore system_settings
      if (db) {
        try {
          await setDoc(doc(db, 'system_settings', `biometric_policy_${currentBranchId}`), policy, { merge: true });
          await setDoc(doc(db, 'system_settings', `biometric_config_${currentBranchId}`), { timeLimits: policy }, { merge: true });
        } catch (dbErr: unknown) {
          console.warn('Firestore time limits notice:', (dbErr instanceof Error ? dbErr.message : String(dbErr)));
        }
      }

      // 3. Persist to API route
      try {
        const response = await fetch('/api/biometric/config', {
          method: 'POST',
          headers: await getBiometricAuthHeaders(currentUser, true),
          body: JSON.stringify({
            branchId: currentBranchId,
            timeLimits: policy,
          }),
        });
        const result = await response.json();
        if (!response.ok || !result.success) throw new Error(result.error || 'Could not save attendance time limits.');
      } catch (_) {}

      toast({
        title: 'Time Limits Saved 🟢',
        description: enforceTimeLimits
          ? `Policy active: Morning cutoff ${maxInTime}, Half-day arrival ${halfDayInTimeCutoff}, Min out ${minOutTime}, Full-day ${minFullDayHours}h, Half-day ${minHalfDayHours}h.`
          : 'Enforce Time Limits is turned OFF. Standard attendance presence will be compiled.',
      });
    } catch (e: unknown) {
      toast({
        variant: 'destructive',
        title: 'Save Warning',
        description: (e instanceof Error ? e.message : String(e)) || 'Saved to browser cache.',
      });
    } finally {
      setIsSavingTimeLimits(false);
    }
  };

  // Load API Key for Biometric Webhook
  React.useEffect(() => {
    if (!currentBranchId || !db || !biometricApiOpen) return;
    
    let isMounted = true;
    
    // Load the active branch key so the operator can copy and test it without regenerating.
    const fetchApiKey = async () => {
      try {
        if (!currentUser) throw new Error('Sign in again to manage biometric keys.');
        const token = await currentUser.getIdToken();
        const apiRes = await fetch(`/api/biometric/api-key?branchId=${encodeURIComponent(currentBranchId)}`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
        const json = await apiRes.json();
        if (!apiRes.ok || !json.success) throw new Error(json.error || 'Could not load key status.');
        if (isMounted) {
          const active = json.keys?.find((key: any) => key.status === 'active') || json.key;
          setApiKey(active ? { ...active, key: active.key || active.keyPreview || '' } : null);
          setWebhookStatus(json.webhookStatus || null);
        }
      } catch (err) {
        console.error('Failed to fetch biometric key status:', err);
        if (isMounted) setApiKey(null);
      }
    };
    
    fetchApiKey();

    return () => {
      isMounted = false;
    };
  }, [currentBranchId, currentUser, db, biometricApiOpen]);

  // Load the branch attendance policy for the biometric settings editor.
  React.useEffect(() => {
    if (!currentBranchId || !db || !biometricApiOpen) return;
    let isMounted = true;
    const loadPolicy = async () => {
      try {
        const [policySnap, configSnap] = await Promise.all([
          getDoc(doc(db, 'system_settings', `biometric_policy_${currentBranchId}`)),
          getDoc(doc(db, 'system_settings', `biometric_config_${currentBranchId}`)),
        ]);
        const limits = configSnap.exists() ? (configSnap.data() as any)?.timeLimits || {} : {};
        const saved = policySnap.exists() ? (policySnap.data() as Partial<BiometricAutomationPolicy>) || {} : {};
        if (isMounted) {
          setBiometricPolicy({
            ...DEFAULT_BIOMETRIC_AUTOMATION_POLICY,
            ...limits,
            ...saved,
            autoAdjustTimetable: saved.autoAdjustTimetable ?? limits.autoAdjustTimetable ?? false,
          });
        }
      } catch (err) {
        console.warn('Failed to load biometric policy:', err);
      }
    };
    void loadPolicy();
    return () => { isMounted = false; };
  }, [currentBranchId, db, biometricApiOpen]);

  const saveBiometricPolicy = async () => {
    if (!currentBranchId || !currentUser) {
      toast({ variant: 'destructive', title: 'Sign-in Required', description: 'Sign in again before saving biometric settings.' });
      return;
    }
    setIsSavingBiometricPolicy(true);
    try {
      const payload = {
        ...biometricPolicy,
        updatedAt: new Date().toISOString(),
        updatedBy: currentUser.uid,
      };
      if (db) {
        await setDoc(doc(db, 'system_settings', `biometric_policy_${currentBranchId}`), payload, { merge: true });
        await setDoc(doc(db, 'system_settings', `biometric_config_${currentBranchId}`), { timeLimits: payload }, { merge: true });
      }
      let apiSyncError: string | null = null;
      try {
        const response = await fetch('/api/biometric/config', {
          method: 'POST',
          headers: await getBiometricAuthHeaders(currentUser, true),
          body: JSON.stringify({ branchId: currentBranchId, timeLimits: payload }),
        });
        if (!response.ok) {
          const result = await response.json().catch(() => null);
          throw new Error(result?.error || 'Biometric setup could not be synchronized.');
        }
      } catch (error) {
        console.error('Failed to synchronize biometric policy:', error);
        apiSyncError = error instanceof Error ? error.message : 'Biometric setup could not be synchronized.';
      }
      toast({
        title: apiSyncError ? 'Settings Saved with Setup Warning' : 'Biometric Settings Saved',
        description: apiSyncError || `Auto-adjust timetable is ${payload.autoAdjustTimetable ? 'ON' : 'OFF'}. Half-day threshold: ${payload.halfDayThresholdHours} hours.`,
        variant: apiSyncError ? 'destructive' : undefined,
      });
    } catch (error: unknown) {
      toast({ variant: 'destructive', title: 'Save Failed', description: error instanceof Error ? error.message : String(error) });
    } finally {
      setIsSavingBiometricPolicy(false);
    }
  };

  const saveLocalConfig = async () => {
    setIsSavingLocal(true);
    try {
      const res = await fetch('/api/biometric/config', {
        method: 'POST',
        headers: await getBiometricAuthHeaders(currentUser, true),
        body: JSON.stringify({
          branchId: currentBranchId,
          ip: localIp,
          port: parseInt(localPort, 10) || 4370,
        }),
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error(`Server returned status ${res.status}. Please check network or biometric service.`);
      }
      const data = await res.json();
      if (data && data.success) {
        toast({ title: 'Device Settings Saved', description: `Device connection settings updated for ${currentBranchId}.` });
      } else {
        throw new Error(data?.error || 'Failed to save configuration');
      }
    } catch(e:unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (e instanceof Error ? e.message : String(e)) });
    } finally {
      setIsSavingLocal(false);
    }
  };

  const testLocalConnection = async () => {
    setIsTestingLocal(true);
    try {
      const res = await fetch('/api/biometric/test', {
        method: 'POST',
        headers: await getBiometricAuthHeaders(currentUser, true, true),
        body: JSON.stringify({
          type: 'tcp',
          branchId: currentBranchId,
          ip: localIp,
          port: parseInt(localPort, 10),
        }),
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error(`Server returned status ${res.status}. Test endpoint unreachable.`);
      }
      const data = await res.json();
      if (data && data.success) {
        toast({ title: 'Device Ping Successful', description: data.message });
      } else {
        toast({ variant: 'destructive', title: 'Ping Failed', description: data?.error || 'Ping failed' });
      }
    } catch (e:unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (e instanceof Error ? e.message : String(e)) });
    } finally {
      setIsTestingLocal(false);
    }
  };

  const generateApiKey = async () => {
    if (!currentBranchId) return;
    if (apiKey?.status === 'active' && !window.confirm('Regenerating this key disables the existing key immediately. Continue?')) return;
    setIsGeneratingKey(true);
    try {
      if (!currentUser) throw new Error('Sign in again to manage biometric keys.');
      const token = await currentUser.getIdToken();
      const response = await fetch('/api/biometric/api-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ branchId: currentBranchId, name: 'Biometric Default Key' }),
      });
      const result = await response.json();
      if (!response.ok || !result.success || !result.key) {
        throw new Error(result.error || 'Could not generate an API key.');
      }
      setApiKey({
        ...(result.apiKey || {}),
        branchId: currentBranchId,
        key: result.key,
        status: 'active',
      });
      toast({ title: 'API key generated', description: 'Copy and store this key now; it cannot be retrieved again.' });
    } catch (error: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: `Failed to generate API Key: ${(error instanceof Error ? error.message : String(error)) || error}` });
    } finally {
      setIsGeneratingKey(false);
    }
  };

  const runLiveTest = async () => {
    if (!currentBranchId) return;
    if (!apiKey?.key) {
      toast({
        variant: 'destructive',
        title: 'API key unavailable',
        description: 'Regenerate the API key to reveal it before testing the webhook connection.',
      });
      return;
    }
    setIsTestingKey(true);
    try {
        const res = await fetch('/api/biometric/test', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey.key}` },
            body: JSON.stringify({ type: 'webhook', branchId: currentBranchId })
        });
        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
            const data = await res.json();
            if (res.ok) {
                toast({ title: 'Webhook Connection Verified', description: data.message || 'The API key is valid for this branch.' });
            } else {
                toast({ variant: 'destructive', title: 'Test Failed', description: data.error || 'The test request failed.' });
            }
        } else {
            toast({ variant: 'destructive', title: 'Test Failed', description: `Server returned HTTP ${res.status}` });
        }
    } catch (error: unknown) {
        toast({ variant: 'destructive', title: 'Test Error', description: (error instanceof Error ? error.message : String(error)) || String(error) });
    } finally {
        setIsTestingKey(false);
    }
  };

  const refreshWebhookStatus = async () => {
    if (!currentBranchId || !currentUser) return;
    try {
      setIsTestingKey(true);
      const token = await currentUser.getIdToken();
      const apiRes = await fetch(`/api/biometric/api-key?branchId=${encodeURIComponent(currentBranchId)}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const json = await apiRes.json();
      if (!apiRes.ok || !json.success) throw new Error(json.error || 'Could not load webhook status.');
      const active = json.keys?.find((key: any) => key.status === 'active') || json.key;
      setApiKey(active ? { ...active, key: active.key || active.keyPreview || '' } : null);
      setWebhookStatus(json.webhookStatus || null);
      toast({
        title: 'Webhook Status Refreshed',
        description: json.webhookStatus
          ? `Last push: ${json.webhookStatus.receivedAt ? new Date(json.webhookStatus.receivedAt).toLocaleString() : 'unknown'}`
          : 'No webhook push has reached the server yet.',
      });
    } catch (error: unknown) {
      toast({ variant: 'destructive', title: 'Status Check Failed', description: error instanceof Error ? error.message : String(error) });
    } finally {
      setIsTestingKey(false);
    }
  };

  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files && event.target.files[0]) {
      setFile(event.target.files[0]);
    }
  };

  // Quick Sync Handlers for Punjab Govt & SGPC Holidays
  const handleQuickSyncPunjab = async () => {
    try {
      const pb = getPunjabGovtHolidays(year);
      const existingDates = holidays?.holidays || [];
      const existingItems = holidays?.holidayItems || [];
      const newDates = Array.from(new Set([...existingDates, ...pb.map(p => p.date)])).sort();
      const newItems = [...existingItems];
      for (const p of pb) {
        if (!newItems.some(i => i.date === p.date)) {
          newItems.push(p);
        }
      }
      await updateHolidays({ holidays: newDates, holidayItems: newItems });
      toast({
        title: 'Punjab Govt Holidays Synced',
        description: `Imported ${pb.length} official Punjab Govt gazetted holidays for ${year}.`
      });
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Sync Failed', description: (e instanceof Error ? e.message : String(e)) });
    }
  };

  const handleQuickSyncSgpc = async () => {
    try {
      const sgpc = getSgpcHolidays(year);
      const existingDates = holidays?.holidays || [];
      const existingItems = holidays?.holidayItems || [];
      const newDates = Array.from(new Set([...existingDates, ...sgpc.map(s => s.date)])).sort();
      const newItems = [...existingItems];
      for (const s of sgpc) {
        const idx = newItems.findIndex(i => i.date === s.date);
        if (idx === -1) {
          newItems.push(s);
        } else {
          newItems[idx].name = `${newItems[idx].name} / ${s.name}`;
          newItems[idx].category = 'sgpc';
        }
      }
      await updateHolidays({ holidays: newDates, holidayItems: newItems });
      toast({
        title: 'SGPC Gurpurabs Synced',
        description: `Imported ${sgpc.length} official SGPC sacred Gurpurabs for ${year}.`
      });
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Sync Failed', description: (e instanceof Error ? e.message : String(e)) });
    }
  };

  const handleQuickSyncGoogle = async () => {
    const accessToken = currentUserProfile?.gmailAccessToken;
    if (!accessToken || !currentUserProfile?.gmailAuthorized) {
      toast({
        variant: 'destructive',
        title: 'Google Account Required',
        description: 'Please connect your Google Account in the Receipt Matrix or Settings first.'
      });
      return;
    }
    setIsSyncingGoogleHolidays(true);
    try {
      const { data, items: gItems, error } = await syncGoogleCalendarHolidaysAction({
        accessToken,
        year
      });
      if (error) throw new Error(error);
      const existingDates = holidays?.holidays || [];
      const existingItems = holidays?.holidayItems || [];
      const newDates = Array.from(new Set([...existingDates, ...(data || [])])).sort();
      const newItems = [...existingItems];
      if (gItems) {
        for (const gi of gItems) {
          if (!newItems.some(i => i.date === gi.date)) {
            newItems.push({
              id: `gcal-${gi.date}-${Date.now()}`,
              date: gi.date,
              name: gi.name,
              category: 'national',
              description: 'Imported from Google Calendar'
            });
          }
        }
      }
      await updateHolidays({ holidays: newDates, holidayItems: newItems });
      toast({
        title: 'Google Calendar Synced',
        description: `Imported holiday events from Google Calendar for ${year}.`
      });
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Calendar Sync Failed', description: (e instanceof Error ? e.message : String(e)) });
    } finally {
      setIsSyncingGoogleHolidays(false);
    }
  };

  const selectedHolidayDateObjects = React.useMemo(() => {
    if (!holidays?.holidays) return [];
    return holidays.holidays
      .map(dateStr => {
        const parts = dateStr.split('-').map(Number);
        if (parts.length === 3) {
          return new Date(parts[0], parts[1] - 1, parts[2]);
        }
        return null;
      })
      .filter((d): d is Date => d instanceof Date && !isNaN(d.getTime()));
  }, [holidays]);

  const handleInlineCalendarSelect = async (days: Date[] | undefined) => {
    if (!days) return;
    const newDateStrings = days.map(d => format(d, 'yyyy-MM-dd')).sort();
    const existingItems = holidays?.holidayItems || [];
    const updatedItems = existingItems.filter(i => newDateStrings.includes(i.date));
    newDateStrings.forEach(date => {
      if (!updatedItems.some(i => i.date === date)) {
        updatedItems.push({
          id: `hol-${date}`,
          date,
          name: 'Institutional Holiday',
          category: 'institutional'
        });
      }
    });
    await updateHolidays({ holidays: newDateStrings, holidayItems: updatedItems });
  };

  const handleRemoveHoliday = async (dateStr: string) => {
    const updatedDates = (holidays?.holidays || []).filter(d => d !== dateStr);
    const updatedItems = (holidays?.holidayItems || []).filter(i => i.date !== dateStr);
    await updateHolidays({ holidays: updatedDates, holidayItems: updatedItems });
    toast({
      title: 'Holiday Removed',
      description: `Removed holiday for ${dateStr}.`
    });
  };

  const currentMonthHolidayItems = React.useMemo(() => {
    const activeYear = calendarMonth.getFullYear();
    const activeMonth = calendarMonth.getMonth() + 1;
    const monthStr = activeMonth.toString().padStart(2, '0');
    const prefix = `${activeYear}-${monthStr}`;
    const allDates = holidays?.holidays || [];
    const allItems = holidays?.holidayItems || [];
    const list: HolidayItem[] = [];

    for (const d of allDates) {
      if (d.startsWith(prefix)) {
        const found = allItems.find(i => i.date === d);
        if (found) {
          list.push(found);
        } else {
          list.push({
            id: `hol-${d}`,
            date: d,
            name: 'Institutional Holiday',
            category: 'institutional'
          });
        }
      }
    }
    // Also include any holiday items registered in holidayItems for this month
    for (const item of allItems) {
      if (item.date && item.date.startsWith(prefix) && !list.some(l => l.date === item.date)) {
        list.push(item);
      }
    }
    return list.sort((a, b) => a.date.localeCompare(b.date));
  }, [holidays, calendarMonth]);

  const handleDirectSync = async () => {
    if (!firestore || !branchRootId) {
      toast({ variant: 'destructive', title: "Configuration Error", description: "Database or Branch context missing." });
      return;
    }
    
    setIsSyncing(true);
    try {
      const startDate = format(new Date(year, month - 1, 1), 'yyyy-MM-dd');
      const endDate = format(new Date(year, month, 0), 'yyyy-MM-dd');
      
      // 1. Fetch from Cloud Webhook Firestore Collection
      let cloudData: any[] = [];
      try {
        const q = query(collection(firestore, 'attendance_logs'), limit(10000));
        const snapshot = await getDocs(q);
        cloudData = snapshot.docs
          .map((doc) => doc.data())
          .filter((record: any) => record.branchId === branchRootId);
      } catch (err) {
        console.warn("Firestore attendance_logs query notice:", err);
      }
      
      // 2. Fetch from Local Network API (Machine Direct Pull)
      let localData: any[] = [];
      try {
        const res = await fetch(`/api/biometric/logs?raw=true&month=${year}-${String(month).padStart(2, '0')}&branchId=${encodeURIComponent(branchRootId)}`, {
          headers: await getBiometricAuthHeaders(currentUser),
          cache: 'no-store',
        });
        const json = await res.json();
        if (json.success && Array.isArray(json.data)) {
          localData = json.data;
        }
      } catch (err) {
        console.warn("Local API fetch failed:", err);
      }

      const lines = ["UserID\tDateTime\tVerifyMode\tInOutMode"];
      let totalRecords = 0;
      const seenPunches = new Set<string>();

      // 3. Process Cloud Data
      const cloudFiltered = cloudData.filter((log: any) => {
        if (!log.punchTime) return false;
        const normalizedTime = log.punchTime.replace('T', ' ');
        const logDate = normalizedTime.substring(0, 10);
        return logDate >= startDate && logDate <= endDate;
      });
      
      for (const log of cloudFiltered) {
        const uid = String(log.biometricId || log.employeeId || '').trim();
        if (!uid) continue;
        const normalizedTime = log.punchTime.replace('T', ' ').trim();
        const parts = normalizedTime.split(' ');
        const logDate = parts[0]?.substring(0, 10) || '';
        const logTime = (parts.length > 1 ? parts[parts.length - 1] : '09:00:00').substring(0, 8);
        const dt = `${logDate} ${logTime}`;
        const punchKey = `${uid}_${dt}`;
        if (seenPunches.has(punchKey)) continue;
        seenPunches.add(punchKey);

        const mode = (log.punchType && log.punchType.toLowerCase().includes('out')) ? '1' : '0';
        lines.push(`${uid}\t${dt}\t1\t${mode}`);
        totalRecords++;
      }

      // 4. Process Local Data
      const localFiltered = localData.filter((punch: any) => {
        return punch.logDate >= startDate && punch.logDate <= endDate;
      });
      
      for (const punch of localFiltered) {
        const uid = String(punch.biometricId || '').trim();
        if (!uid) continue;
        const logDate = String(punch.logDate || '').substring(0, 10);
        const rawTime = String(punch.logTime || '').trim();
        const timeParts = rawTime.split(' ');
        const logTime = (timeParts.length > 1 ? timeParts[timeParts.length - 1] : rawTime).substring(0, 8);
        const dt = `${logDate} ${logTime}`;
        const punchKey = `${uid}_${dt}`;
        if (seenPunches.has(punchKey)) continue;
        seenPunches.add(punchKey);

        const mode = (punch.direction && punch.direction.toUpperCase().includes('OUT')) ? '1' : '0';
        lines.push(`${uid}\t${dt}\t1\t${mode}`);
        totalRecords++;
      }

      if (totalRecords > 0) {
        // Convert to synthetic JSON/CSV file and parse
        const blob = new Blob([lines.join("\n")], { type: 'text/plain' });
        const synthFile = new File([blob], "terminal_live_sync.log");
        await runUniversalParser(synthFile);
        toast({ title: "Sync Active", description: `Captured ${totalRecords} records from Cloud and Local API.` });
      } else {
        toast({ title: "No Data Found", description: `No punch logs returned for ${startDate} to ${endDate} from any source.` });
      }
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: "Sync Failure", description: (e instanceof Error ? e.message : String(e)) });
    } finally {
      setIsSyncing(false);
    }
  };

  const runUniversalParser = async (targetFile: File, skipMapping = false) => {
    setIsProcessing(true);
    setCurrentSyncFile(targetFile);
    try {
      const result = await parseUniversalAttendanceFile(targetFile, {
        month,
        year,
        holidays: holidays?.holidays || [],
        employees: employees || [],
        shifts: shifts || [],
        halfDayThresholdHours,
        singlePunchPolicy,
        considerSundaysAsOff,
        includeHolidays,
        timeLimits: {
          enforceTimeLimits,
          maxInTime,
          halfDayInTimeCutoff,
          minOutTime,
          minFullDayHours,
          minHalfDayHours,
        }
      });

      if (result.records.length === 0 && result.summaries.every(s => !s.isMatched)) {
        throw new Error("No employee attendance could be recognized. Please ensure the file contains valid Biometric IDs or staff names.");
      }

      const unmatchedMap = new Map<string, string>();
      result.unmatchedRecords.forEach(r => {
        if (!unmatchedMap.has(r.employeeId)) {
          unmatchedMap.set(r.employeeId, r.name || `Unknown ID: ${r.employeeId}`);
        }
      });

      // Always populate parseResult and open the attendance review audit dialog so all attendance is visible
      setParseResult(result);

      // Synchronize reconstructed biometric attendance records immediately to biometricData
      try {
        const fileRecords: BiometricRecord[] = [];
        result.summaries.forEach((summary) => {
          fileRecords.push(...buildBiometricRecordsForSummary(summary));
        });
        if (fileRecords.length > 0) {
          if (typeof window !== 'undefined') {
            try {
              localStorage.setItem('sgpc_latest_attendance_records', JSON.stringify(fileRecords));
              localStorage.setItem('sgpc_biometric_data_latest', JSON.stringify(fileRecords));
            } catch (_) {}
          }
          const targetBranch = branchRootId || currentUserProfile?.branchId || currentUser?.uid;
          await saveBiometricData(fileRecords, targetBranch);
        }
      } catch (_) {}

      setConfirmOpen(true);

      if (unmatchedMap.size > 0) {
        setUnmatchedProfiles(Array.from(unmatchedMap.entries()).map(([id, name]) => ({ id, name })));
        setLocalMapping({});
      }

      toast({
        title: "Attendance Processed 🟢",
        description: `Recognized ${result.totalPunches} punch records across ${result.stats.matchedStaff} matched staff.${unmatchedMap.size > 0 ? ` (${unmatchedMap.size} unknown hardware IDs detected)` : ''}`,
      });
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: "Processing Failed",
        description: (err instanceof Error ? err.message : String(err)) || "Failed to parse the attendance document.",
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleSaveMapping = async () => {
    if (!db) return;
    setIsSavingMapping(true);
    try {
      const promises: Promise<void>[] = [];
      Object.entries(localMapping).forEach(([biometricId, employeeId]) => {
        if (employeeId) {
          const empRef = doc(db, 'employees', employeeId);
          promises.push(updateDoc(empRef, { biometricId }));
          
          // Optimistic update so immediate re-parse sees the change
          const emp = employees?.find(e => e.id === employeeId);
          if (emp) emp.biometricId = biometricId;
        }
      });
      
      await Promise.all(promises);
      toast({ title: "Mappings Saved", description: "Biometric IDs updated successfully." });
      setMappingOpen(false);
      
      // Small delay to allow react context updates, though optimistic update handles it too
      setTimeout(() => {
         if (currentSyncFile) {
           runUniversalParser(currentSyncFile, true);
         }
         setIsSavingMapping(false);
      }, 500);

    } catch (e: unknown) {
      toast({ variant: 'destructive', title: "Mapping Failed", description: (e instanceof Error ? e.message : String(e)) });
      setIsSavingMapping(false);
    }
  };

  const handleProcessFile = () => {
    if (!file) return;
    runUniversalParser(file);
  };

  const handleDownloadAttendanceTemplate = () => {
    const totalDays = new Date(year, month, 0).getDate();
    const holidaysList = holidays?.holidays || [];

    const headers = [
      'Emp ID',
      'Name',
      'Designation',
      'Department / Group',
      'Contract Type',
    ];

    for (let d = 1; d <= totalDays; d++) {
      headers.push(`Day ${d}`);
    }

    headers.push(
      'Present Days',
      'Half Days',
      'On Duty',
      'Sundays (WO)',
      'Holidays (H)',
      'Absents',
      'Break Days',
      'LWP',
      'Payable Days*'
    );

    const dataRows: any[] = [];
    const activeStaff = (employees || [])
      .filter((e) => !e.status || e.status === 'Active')
      .sort((a, b) => (a.srNo || 999) - (b.srNo || 999));

    const staffList = activeStaff.length > 0 ? activeStaff : [
      { id: '101', name: 'Bhai Gurdas Singh', designation: 'P.R.T.', groupId: '', contractType: 'Regular' },
      { id: '102', name: 'Bibi Simranjit Kaur', designation: 'General Teacher', groupId: '', contractType: '89 Days' },
    ];

    const getColLetter = (colIdx: number): string => {
      let temp = '';
      let c = colIdx;
      while (c >= 0) {
        temp = String.fromCharCode((c % 26) + 65) + temp;
        c = Math.floor(c / 26) - 1;
      }
      return temp;
    };

    const startCol = 'F';
    const endCol = getColLetter(5 + totalDays - 1);
    const colP = getColLetter(5 + totalDays);
    const colHD = getColLetter(5 + totalDays + 1);
    const colOD = getColLetter(5 + totalDays + 2);
    const colWO = getColLetter(5 + totalDays + 3);
    const colH = getColLetter(5 + totalDays + 4);
    const colA = getColLetter(5 + totalDays + 5);
    const colBreak = getColLetter(5 + totalDays + 6);
    const colLWP = getColLetter(5 + totalDays + 7);

    staffList.forEach((emp: any, i) => {
      const r = i + 2;
      const contractEnd = getEmployeeServiceEndDate(emp);
      const rowData: any[] = [
        emp.biometricId || emp.id || `EMP${i + 1}`,
        emp.name,
        emp.designation || 'Staff',
        getGroupName ? getGroupName(emp.groupId) : 'General',
        contractEnd ? `${emp.contractType || 'Regular'} (Ends ${contractEnd})` : (emp.contractType || 'Regular'),
      ];

      for (let d = 1; d <= totalDays; d++) {
        const dateStr = `${year}-${month.toString().padStart(2, '0')}-${d.toString().padStart(2, '0')}`;
        const isSunday = new Date(dateStr.replace(/-/g, '/')).getDay() === 0;
        const isHoliday = holidaysList.includes(dateStr);

        if (isSunday) {
          rowData.push('WO');
        } else if (isHoliday) {
          rowData.push('H');
        } else {
          rowData.push('P');
        }
      }

      // Live count formulas in Excel
      rowData.push(
        { t: 'n', f: `COUNTIF(${startCol}${r}:${endCol}${r}, "P")`, v: totalDays },
        { t: 'n', f: `COUNTIF(${startCol}${r}:${endCol}${r}, "HD")`, v: 0 },
        { t: 'n', f: `COUNTIF(${startCol}${r}:${endCol}${r}, "OD")`, v: 0 },
        { t: 'n', f: `COUNTIF(${startCol}${r}:${endCol}${r}, "WO")`, v: 0 },
        { t: 'n', f: `COUNTIF(${startCol}${r}:${endCol}${r}, "H")`, v: 0 },
        { t: 'n', f: `COUNTIF(${startCol}${r}:${endCol}${r}, "A")`, v: 0 },
        0, // Break Days (Default 0, editable by user)
        { t: 'n', f: `COUNTIF(${startCol}${r}:${endCol}${r}, "LWP") + ${colA}${r}`, v: 0 }, // LWP
        {
          t: 'n',
          f: `MAX(0, ${colP}${r}+(${colHD}${r}*0.5)+${colOD}${r}+${colWO}${r}+${colH}${r}-${colBreak}${r}-${colLWP}${r})`,
          v: totalDays,
        } // Payable Days decreases automatically by Break Days and LWP
      );

      dataRows.push(rowData);
    });

    const ws = XLSX.utils.aoa_to_sheet([headers, ...dataRows]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Attendance Sheet');
    XLSX.writeFile(wb, `Attendance_Template_${format(new Date(year, month - 1), 'MMM_yyyy')}.xlsx`);

    toast({
      title: 'Attendance Sheet Downloaded',
      description: `Downloaded attendance matrix for ${staffList.length} staff members with Break Days and auto-decreasing Payable Days formulas.`,
    });
  };

  const handleConfirmUpdate = async () => {
    if (!parseResult || !firestore || !currentUser) return;
    setIsCommitting(true);

    try {
      const branchId = branchRootId || currentUserProfile?.branchId || currentUser.uid;

      // 1. Reconstruct all biometric records from all summaries (including user corrections to dailyStatus)
      const allBiometricRecords: BiometricRecord[] = [];
      parseResult.summaries.forEach((summary) => {
        allBiometricRecords.push(...buildBiometricRecordsForSummary(summary));
      });

      await saveBiometricData(allBiometricRecords);

      // 2. Queue one verified attendance draft per employee for background salary calculation.
      for (const summary of parseResult.summaries) {
        await saveBiometricAttendance(
          summary.employee.id,
          month,
          year,
          summary.casualLeaves || 0,
          summary.medicalLeaves || 0,
          summary.lwp || 0,
          summary.breakDays || 0,
          branchId
        );
      }

      const nextLocked = new Set(lockedEmpIds);
      const nextSaved = new Set(savedEmpIds);
      parseResult.summaries.forEach((summary) => {
        const empId = summary.employee.id;
        manuallyUnlockedIdsRef.current.delete(empId);
        localLockedIdsRef.current.add(empId);
        nextLocked.add(empId);
        nextSaved.add(empId);
      });
      setLockedEmpIds(nextLocked);
      setSavedEmpIds(nextSaved);

      toast({
        title: "Attendance Queued for Background Payroll 🟢",
        description: `Saved and locked attendance for ${parseResult.summaries.length} staff. The background calculator will create and lock each draft salary.`,
      });

      setConfirmOpen(false);
      setParseResult(null);
      setFile(null);
    } catch (e: unknown) {
      toast({
        variant: 'destructive',
        title: "Sync Failed",
        description: (e instanceof Error ? e.message : String(e)) || "Failed to commit attendance changes to the database.",
      });
    } finally {
      setIsCommitting(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'P':
        return <Badge className="bg-emerald-600 text-white font-black text-[9px] px-1.5 py-0 h-4">P</Badge>;
      case 'HD':
        return <Badge className="bg-amber-500 text-white font-black text-[9px] px-1.5 py-0 h-4">HD</Badge>;
      case 'OD':
        return <Badge className="bg-sky-600 text-white font-black text-[9px] px-1.5 py-0 h-4">OD</Badge>;
      case 'WO':
        return <Badge className="bg-slate-500 text-white font-black text-[9px] px-1.5 py-0 h-4">WO</Badge>;
      case 'H':
        return <Badge className="bg-purple-600 text-white font-black text-[9px] px-1.5 py-0 h-4">H</Badge>;
      case 'CL':
      case 'ML':
        return <Badge className="bg-teal-600 text-white font-black text-[9px] px-1.5 py-0 h-4">{status}</Badge>;
      case 'A':
      case 'LWP':
      default:
        return <Badge className="bg-rose-500 text-white font-black text-[9px] px-1.5 py-0 h-4">A</Badge>;
    }
  };

  return (
    <Card className="rounded-[2rem] border border-slate-200 shadow-sm overflow-hidden bg-white text-slate-900">
      <CardHeader className="border-b border-slate-100 bg-gradient-to-r from-slate-950 via-slate-900 to-emerald-950 px-6 py-6 text-white md:px-8">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-emerald-400/30 bg-emerald-500/10 text-emerald-300">
              <Cpu className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.2em] text-emerald-300">
                <Sparkles className="h-3.5 w-3.5" /> Universal Attendance Hub
              </div>
              <CardTitle className="text-xl font-black tracking-tight text-white md:text-2xl">Machine Data Link</CardTitle>
            </div>
          </div>
          <CardDescription className="max-w-xl text-xs font-medium text-slate-300 md:text-sm">
            Support raw machine logs (.dat, .txt, .log), attendance PDFs, and spreadsheets with Half-Day and On-Duty rules.
          </CardDescription>
        </div>
      </CardHeader>

      <CardContent className="p-4 md:p-8 space-y-6">
        {/* Unified biometric devices and configuration replaces the legacy upload/live-pull cards. */}
        <div className="pt-2 w-full">
          <Tabs defaultValue={view === "all" ? "devices" : view} className="w-full space-y-4">
            <TabsList className={cn("inline-flex h-auto flex-wrap justify-start gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-2", view !== "all" && "hidden")}>
              <TabsTrigger
                value="devices"
                className="gap-2 rounded-xl px-4 py-2 text-xs font-black text-slate-700 data-[state=active]:bg-white data-[state=active]:text-emerald-800 data-[state=active]:shadow-sm"
              >
                <Cpu className="h-4 w-4" /> Biometric Devices
              </TabsTrigger>
              <TabsTrigger
                value="holidays"
                className="gap-2 rounded-xl px-4 py-2 text-xs font-black text-slate-700 data-[state=active]:bg-white data-[state=active]:text-purple-800 data-[state=active]:shadow-sm"
              >
                <CalendarDays className="h-4 w-4" /> Institutional Holidays
              </TabsTrigger>
              <TabsTrigger
                value="rules"
                className="gap-2 rounded-xl px-4 py-2 text-xs font-black text-slate-700 data-[state=active]:bg-white data-[state=active]:text-emerald-800 data-[state=active]:shadow-sm"
              >
                <SettingsIcon className="h-4 w-4" /> Attendance Rules & Settings
              </TabsTrigger>
            </TabsList>
            <TabsContent value="devices" className="mt-0">
              <UnifiedBiometricSetupHub
                currentBranchId={currentBranchId || ''}
                attendanceMonth={month}
                attendanceYear={year}
                onOpenApiSettings={() => setBiometricApiOpen(true)}
                onAttendancePeriodChange={onPeriodChange}
                onPunchesPulled={() => {
                  if (typeof window !== 'undefined') {
                    window.dispatchEvent(new CustomEvent('sgpc-attendance-updated'));
                  }
                }}
              />
            </TabsContent>
            <TabsContent value="rules" className="mt-0 pt-2">
              <AttendanceSettingsPanel />
            </TabsContent>
            <TabsContent value="holidays" className="mt-0 pt-2 animate-in fade-in-50 slide-in-from-bottom-2 duration-300">
          <div className="p-6 rounded-3xl bg-slate-50/80 border border-slate-200 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b pb-4 border-slate-200">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-2xl bg-purple-500/10 flex items-center justify-center text-purple-700">
                  <CalendarIcon className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-sm font-black uppercase tracking-wider text-slate-900 flex items-center gap-2">
                    Institutional Holiday Calendar & Sync
                    <Badge variant="outline" className="bg-purple-100 text-purple-900 border-purple-300 font-bold text-[10px]">
                      {currentMonthHolidayItems.length} Holiday(s) in {format(calendarMonth, 'MMMM yyyy')}
                    </Badge>
                  </div>
                  <p className="text-xs text-slate-500">
                    Official holidays for Punjab Govt and SGPC Gurpurabs automatically count as paid non-working days.
                  </p>
                </div>
              </div>
  
              {/* Quick 1-Click Sync Buttons & Edit Manager */}
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleQuickSyncPunjab}
                  className="h-8 text-xs font-bold border-blue-200 text-blue-900 hover:bg-blue-50 bg-white"
                >
                  <Landmark className="h-3.5 w-3.5 mr-1.5 text-blue-600" />
                  Punjab Govt ({calendarMonth.getFullYear()})
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleQuickSyncSgpc}
                  className="h-8 text-xs font-bold border-amber-200 text-amber-900 hover:bg-amber-50 bg-white"
                >
                  <Sparkles className="h-3.5 w-3.5 mr-1.5 text-amber-600" />
                  SGPC Gurpurabs ({calendarMonth.getFullYear()})
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleQuickSyncGoogle}
                  disabled={isSyncingGoogleHolidays}
                  className="h-8 text-xs font-bold border-emerald-200 text-emerald-900 hover:bg-emerald-50 bg-white"
                >
                  {isSyncingGoogleHolidays ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : <CalendarDays className="h-3.5 w-3.5 mr-1.5 text-emerald-600" />}
                  Google Calendar
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setHolidayManagerOpen(true)}
                  className="h-8 text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white gap-1.5"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Manage / Edit Holidays
                </Button>
              </div>
            </div>
  
            {/* Inline Calendar + Active Month's Holidays List */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Interactive Month Calendar */}
              <div className="lg:col-span-5 bg-white p-4 rounded-2xl border shadow-sm flex flex-col items-center justify-center">
                <div className="w-full flex flex-wrap items-center justify-between pb-2 mb-2 border-b text-xs font-bold text-slate-700 gap-2">
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      className="h-7 w-7 rounded-lg"
                      onClick={() => setCalendarMonth(prev => new Date(prev.getFullYear(), prev.getMonth() - 1, 1))}
                      title="Previous Month"
                    >
                      <ChevronDown className="h-3.5 w-3.5 rotate-90" />
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      className="h-7 w-7 rounded-lg"
                      onClick={() => setCalendarMonth(prev => new Date(prev.getFullYear(), prev.getMonth() + 1, 1))}
                      title="Next Month"
                    >
                      <ChevronDown className="h-3.5 w-3.5 -rotate-90" />
                    </Button>
                    <Select
                      value={String(calendarMonth.getMonth())}
                      onValueChange={(val) => setCalendarMonth(new Date(calendarMonth.getFullYear(), Number(val), 1))}
                    >
                      <SelectTrigger className="h-7 text-xs font-bold w-[120px] bg-slate-50">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {[
                          'January', 'February', 'March', 'April', 'May', 'June',
                          'July', 'August', 'September', 'October', 'November', 'December'
                        ].map((mName, idx) => (
                          <SelectItem key={idx} value={String(idx)} className="text-xs font-bold">
                            {mName}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Select
                      value={String(calendarMonth.getFullYear())}
                      onValueChange={(val) => setCalendarMonth(new Date(Number(val), calendarMonth.getMonth(), 1))}
                    >
                      <SelectTrigger className="h-7 text-xs font-bold w-[80px] bg-slate-50">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {[2024, 2025, 2026, 2027, 2028].map(yr => (
                          <SelectItem key={yr} value={String(yr)} className="text-xs font-bold font-mono">
                            {yr}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 text-[11px] font-bold text-primary px-2"
                    onClick={() => setCalendarMonth(new Date())}
                  >
                    Today
                  </Button>
                </div>
                <DayPickerCalendar
                  key={`daypicker-${calendarMonth.getFullYear()}-${calendarMonth.getMonth()}`}
                  mode="multiple"
                  selected={selectedHolidayDateObjects}
                  onSelect={handleInlineCalendarSelect}
                  month={calendarMonth}
                  onMonthChange={(newMonth) => {
                    if (newMonth) setCalendarMonth(newMonth);
                  }}
                  className="rounded-md"
                />
              </div>
  
              {/* Active Holidays in Current Month */}
              <div className="lg:col-span-7 flex flex-col bg-white p-5 rounded-2xl border shadow-sm">
                <div className="flex items-center justify-between border-b pb-3 mb-3">
                  <div className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    Holidays in {format(calendarMonth, 'MMMM yyyy')} ({currentMonthHolidayItems.length})
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setHolidayManagerOpen(true)}
                    className="h-7 text-[11px] font-bold text-primary hover:bg-primary/5 p-1"
                  >
                    <PlusCircle className="h-3 w-3 mr-1" /> Add Holiday
                  </Button>
                </div>
  
                <div className="grid grid-cols-1 sm:grid-cols-[1fr_190px_auto] gap-2 mb-3">
                  <Input value={holidaySearch} onChange={(e) => setHolidaySearch(e.target.value)} placeholder="Search holiday name or details..." className="h-9 text-xs" />
                  <Select value={holidayCategoryFilter} onValueChange={setHolidayCategoryFilter}>
                    <SelectTrigger className="h-9 text-xs"><SelectValue placeholder="All categories" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All categories</SelectItem>
                      <SelectItem value="punjab_govt">Punjab Government</SelectItem>
                      <SelectItem value="sgpc">SGPC / Gurpurab</SelectItem>
                      <SelectItem value="national">National</SelectItem>
                      <SelectItem value="institutional">Institutional</SelectItem>
                    </SelectContent>
                  </Select>

                </div>
                <div className="flex-1 overflow-y-auto max-h-[250px] space-y-2">
                  {currentMonthHolidayItems.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-44 text-center text-muted-foreground p-4">
                      <CalendarIcon className="h-8 w-8 text-muted-foreground/30 mb-2" />
                      <p className="text-xs font-bold">No holidays registered in {format(calendarMonth, 'MMMM yyyy')}</p>
                      <p className="text-[11px] mt-1 text-slate-500">
                        Click the buttons above to load official Punjab Govt or SGPC holidays, or click a date on the calendar.
                      </p>
                    </div>
                  ) : (
                    currentMonthHolidayItems.filter(h => (holidayCategoryFilter === 'all' || (h.category || 'institutional') === holidayCategoryFilter) && `${h.name} ${h.description || ''}`.toLowerCase().includes(holidaySearch.toLowerCase())).map(h => {
                      const d = new Date(h.date + 'T00:00:00');
                      return (
                        <div key={h.id || h.date} className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border hover:bg-slate-100/80 transition-colors">
                          <div className="flex items-center gap-3">
                            <div className="bg-white border rounded-lg px-2.5 py-1 text-center font-mono shadow-xs">
                              <span className="text-[10px] font-bold text-slate-500 uppercase block">{format(d, 'EEE')}</span>
                              <span className="text-sm font-black text-slate-900">{format(d, 'dd')}</span>
                            </div>
                            <div>
                              <p className="font-bold text-xs text-slate-900">{h.name}</p>
                              <span className="text-[10px] text-slate-500 block">{h.description || format(d, 'MMMM d, yyyy')}</span>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            {h.category === 'sgpc' ? (
                              <Badge className="bg-amber-100 text-amber-900 border-amber-300 text-[9px] font-bold">SGPC</Badge>
                            ) : h.category === 'punjab_govt' ? (
                              <Badge className="bg-blue-100 text-blue-900 border-blue-300 text-[9px] font-bold">Punjab Govt</Badge>
                            ) : h.category === 'national' ? (
                              <Badge className="bg-emerald-100 text-emerald-900 border-emerald-300 text-[9px] font-bold">National</Badge>
                            ) : (
                              <Badge variant="outline" className="text-slate-700 text-[9px] font-bold">Institutional</Badge>
                            )}
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => handleRemoveHoliday(h.date)}
                              className="h-6 w-6 text-muted-foreground hover:text-rose-600 rounded-full"
                              title="Remove Holiday"
                            >
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          </div>
  
            </TabsContent>
          </Tabs>
        </div>


      </CardContent>

      {/* Biometric Webhook & Hardware Configuration Dialog */}
      <Dialog open={biometricApiOpen} onOpenChange={setBiometricApiOpen}>
        <DialogContent className="max-w-4xl max-h-[92vh] rounded-[2rem] p-0 border-none shadow-2xl overflow-hidden bg-white flex flex-col">
          <DialogHeader className="p-6 md:p-8 bg-slate-900 text-white pb-6 shrink-0">
            <div className="flex items-center gap-2 text-emerald-400 font-black uppercase tracking-widest text-[10px] mb-2">
              <Settings2 className="h-4 w-4" /> Hardware & API Settings
            </div>
            <DialogTitle className="text-2xl font-black">Biometric Integration</DialogTitle>
            <DialogDescription className="text-slate-300">
              Configure the cloud webhook or TCP/IP devices when this app is self-hosted on the device network.
            </DialogDescription>
          </DialogHeader>

          <Tabs defaultValue="webhook" className="w-full flex-1 flex flex-col min-h-0 overflow-hidden">
            <div className="px-6 md:px-8 border-b border-slate-100 bg-slate-50/50 pt-2 shrink-0">
              <TabsList className="bg-transparent p-0 gap-4 md:gap-6 h-auto flex-wrap">
                <TabsTrigger value="webhook" className="rounded-none border-b-2 border-transparent data-[state=active]:border-emerald-600 data-[state=active]:bg-transparent px-2 pb-3 font-black uppercase text-[10px] tracking-widest">
                  Cloud Webhook
                </TabsTrigger>
                {directLanPullAvailable && (
                  <TabsTrigger value="tcpip" className="rounded-none border-b-2 border-transparent data-[state=active]:border-emerald-600 data-[state=active]:bg-transparent px-2 pb-3 font-black uppercase text-[10px] tracking-widest">
                    TCP/IP (ZKTeco)
                  </TabsTrigger>
                )}
              </TabsList>
            </div>

            <div className="p-8 max-h-[60vh] overflow-y-auto">
              {/* Webhook Tab */}
              <TabsContent value="webhook" className="space-y-6 mt-0">
                <div className="rounded-2xl border border-indigo-100 bg-indigo-50/60 p-4 space-y-3">
                  <div>
                    <p className="text-xs font-black uppercase tracking-wide text-indigo-950">Third-Party API Request Settings</p>
                    <p className="mt-1 text-[11px] text-slate-600">
                      Configure the attendance platform to send records to this app. The receiver requires an authenticated JSON POST.
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
                    <div><span className="block text-[10px] font-bold uppercase text-slate-500">API Type</span><b>Third Party API</b></div>
                    <div><span className="block text-[10px] font-bold uppercase text-slate-500">Request Method</span><b>POST</b></div>
                    <div><span className="block text-[10px] font-bold uppercase text-slate-500">Authorization</span><b>API Key or Bearer Token</b></div>
                    <div><span className="block text-[10px] font-bold uppercase text-slate-500">Content-Type</span><b>application/json</b></div>
                    <div><span className="block text-[10px] font-bold uppercase text-slate-500">Data Sending Format</span><b>Body</b></div>
                    <div><span className="block text-[10px] font-bold uppercase text-slate-500">API Key Header</span><code>x-api-key</code> or <code>Authorization: Bearer</code></div>
                  </div>
                  <div className="overflow-x-auto rounded-xl border border-indigo-100 bg-white">
                    <table className="w-full min-w-[560px] text-left text-[11px]">
                      <thead className="bg-slate-50 text-slate-600">
                        <tr>
                          <th className="px-3 py-2 font-bold">Attendance Field</th>
                          <th className="px-3 py-2 font-bold">JSON Parameter</th>
                          <th className="px-3 py-2 font-bold">Required</th>
                          <th className="px-3 py-2 font-bold">Expected Format</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        <tr><td className="px-3 py-2">Employee Code</td><td className="px-3 py-2 font-mono">employee_code</td><td className="px-3 py-2">Yes</td><td className="px-3 py-2">String or integer</td></tr>
                        <tr><td className="px-3 py-2">Log DateTime</td><td className="px-3 py-2 font-mono">log_datetime</td><td className="px-3 py-2">Yes</td><td className="px-3 py-2">YYYY-MM-DD HH:mm:ss</td></tr>
                        <tr><td className="px-3 py-2">Log Time</td><td className="px-3 py-2 font-mono">log_time</td><td className="px-3 py-2">Yes</td><td className="px-3 py-2">HH:mm:ss</td></tr>
                        <tr><td className="px-3 py-2">Downloaded At</td><td className="px-3 py-2 font-mono">downloaded_at</td><td className="px-3 py-2">Optional</td><td className="px-3 py-2">YYYY-MM-DD HH:mm:ss</td></tr>
                        <tr><td className="px-3 py-2">Device Serial No.</td><td className="px-3 py-2 font-mono">device_sn</td><td className="px-3 py-2">Yes</td><td className="px-3 py-2">String</td></tr>
                      </tbody>
                    </table>
                  </div>
                  <p className="text-[11px] text-slate-600">
                    Enable <b>Active Parallel Third-party API Transfer</b> in the attendance platform. Do not select No Auth or Basic Auth; this endpoint requires the branch API key.
                  </p>
                  <pre className="overflow-x-auto rounded-xl bg-slate-950 p-3 text-[10px] text-emerald-100">{`{
  "employee_code": "E1023",
  "log_datetime": "2025-09-19 08:45:00",
  "log_time": "08:45:00",
  "downloaded_at": "2025-09-19 08:46:00",
  "device_sn": "SN-009128"
}`}</pre>
                </div>

                <div className="space-y-3">
                  <Label className="text-xs font-black uppercase text-slate-500">Webhook URL</Label>
                  <div className="flex gap-2">
                    <Input 
                      readOnly 
                      value={typeof window !== 'undefined' ? `${window.location.origin}/api/attendance/biometric/sync` : ''} 
                      className="font-mono text-xs h-10 bg-slate-50"
                    />
                    <Button variant="outline" className="h-10 px-3" onClick={() => {
                      navigator.clipboard.writeText(`${window.location.origin}/api/attendance/biometric/sync`);
                      toast({ title: 'Copied', description: 'Webhook URL copied to clipboard.' });
                    }}>
                      Copy
                    </Button>
                  </div>
                  <p className="text-[10px] text-muted-foreground">Set this as the push URL in your biometric device settings.</p>
                </div>

                <div className="space-y-3">
                  <Label className="text-xs font-black uppercase text-slate-500">Secret API Key (Bearer Token)</Label>
                  {apiKey ? (
                    <div className="space-y-3">
                      <div className="flex gap-2">
                        <Input
                          readOnly
                          value={apiKey.key || `Saved securely (${apiKey.keyPreview || 'active'}); regenerate to reveal a new key`}
                          type="password"
                          className="font-mono text-xs h-10 bg-emerald-50 text-emerald-900 border-emerald-200"
                        />
                        <Button variant="outline" className="h-10 px-3" onClick={() => {
                          navigator.clipboard.writeText(apiKey.key);
                          toast({ title: 'Copied', description: 'API Key copied to clipboard.' });
                        }} disabled={!apiKey.key}>
                          Copy
                        </Button>
                      </div>
                      <div className="flex flex-col gap-2">
                        {!apiKey.key && <p className="text-xs text-muted-foreground">Regenerate the key once to make it viewable here. The same key stays active until you regenerate again.</p>}
                        <Button onClick={generateApiKey} disabled={isGeneratingKey} variant="outline" className="w-full">
                          {isGeneratingKey ? 'Regenerating...' : 'Regenerate API Key'}
                        </Button>
                        <Button onClick={runLiveTest} disabled={isTestingKey || !apiKey.key} className="w-full bg-slate-900 text-white hover:bg-slate-800">
                          {isTestingKey ? 'Sending Test...' : 'Test Connection'}
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="text-center p-6 bg-slate-50 rounded-2xl border border-dashed">
                      <p className="text-sm font-bold text-slate-500 mb-4">No active API key found.</p>
                      <Button onClick={generateApiKey} disabled={isGeneratingKey} className="bg-emerald-600 hover:bg-emerald-700 text-white">
                        {isGeneratingKey ? 'Generating...' : 'Generate First API Key'}
                      </Button>
                    </div>
                  )}
                </div>

                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-black uppercase tracking-wide text-emerald-950 flex items-center gap-1.5">
                        <Activity className="h-3.5 w-3.5" /> Webhook Delivery Diagnostics
                      </p>
                      <p className="text-[11px] text-emerald-900/70">
                        Last push received by the server for this branch. Refreshing does not send a test punch.
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={refreshWebhookStatus}
                      disabled={isTestingKey}
                      className="h-8 text-xs font-bold gap-1.5 border-emerald-300 bg-white text-emerald-900"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${isTestingKey ? 'animate-spin' : ''}`} /> Refresh Status
                    </Button>
                  </div>
                  {!webhookStatus ? (
                    <p className="text-xs text-slate-600">
                      No webhook push has reached the server yet. Save the RealTime panel settings, then make one punch.
                    </p>
                  ) : (
                    <div className="space-y-2 rounded-xl border border-emerald-100 bg-white p-3 text-xs text-slate-700">
                      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                        <div>
                          Last push: <b>{webhookStatus.receivedAt ? new Date(webhookStatus.receivedAt).toLocaleString() : 'unknown'}</b>
                        </div>
                        <div>
                          HTTP status: <b>{webhookStatus.httpStatus ?? 'unknown'}</b> · Result:{' '}
                          <b className={webhookStatus.success ? 'text-emerald-700' : 'text-red-600'}>
                            {webhookStatus.reason || (webhookStatus.success ? 'ok' : 'failed')}
                          </b>
                        </div>
                        <div>
                          Saved: <b>{webhookStatus.saved ?? 0}</b> · Duplicates: <b>{webhookStatus.duplicates ?? 0}</b> · Invalid:{' '}
                          <b>{webhookStatus.invalid ?? 0}</b> · Total: <b>{webhookStatus.total ?? 0}</b>
                        </div>
                        <div>
                          Source: <b>{webhookStatus.via || 'webhook'}</b>
                          {webhookStatus.clientIp ? <> · IP: <b>{webhookStatus.clientIp}</b></> : null}
                        </div>
                      </div>
                      {apiKey?.lastUsedAt && (
                        <div className="text-[11px] text-slate-500">
                          API key last used: <b>{new Date(apiKey.lastUsedAt).toLocaleString()}</b>
                        </div>
                      )}
                      {Array.isArray(webhookStatus.recordKeys) && webhookStatus.recordKeys.length > 0 && (
                        <div className="font-mono text-[11px] text-slate-600 break-all">
                          Received fields: {webhookStatus.recordKeys.join(', ')}
                        </div>
                      )}
                      {webhookStatus.sample && (
                        <pre className="overflow-x-auto rounded-lg border border-slate-200 bg-slate-50 p-2 text-[10px] text-slate-700 whitespace-pre-wrap break-all">
                          {String(webhookStatus.sample).slice(0, 800)}
                        </pre>
                      )}
                    </div>
                  )}
                </div>

                <div className="rounded-2xl border border-amber-200 bg-amber-50/40 p-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-black uppercase tracking-wide text-amber-950 flex items-center gap-1.5">
                        <Settings2 className="h-3.5 w-3.5" /> Timetable Auto-Adjust &amp; Half-Day Rules
                      </p>
                      <p className="text-[11px] text-amber-900/70">
                        These rules apply to new webhook pulls and the attendance matrix refresh. Approved salary records are not changed.
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      onClick={saveBiometricPolicy}
                      disabled={isSavingBiometricPolicy}
                      className="h-8 text-xs font-black gap-1.5 bg-slate-900 text-white hover:bg-slate-800"
                    >
                      {isSavingBiometricPolicy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                      {isSavingBiometricPolicy ? 'Saving...' : 'Save Settings'}
                    </Button>
                  </div>

                  <div className="rounded-xl border border-amber-100 bg-white p-3 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-xs font-bold text-slate-900">Auto-Adjust Timetable at 10 AM</p>
                      <p className="text-[11px] text-slate-500">
                        When ON, the 10 AM job assigns substitutes for absent teachers and sends notifications. Default: OFF. Matrix refresh always runs.
                      </p>
                    </div>
                    <Switch
                      id="bio-auto-adjust-timetable"
                      checked={biometricPolicy.autoAdjustTimetable}
                      onCheckedChange={v => setBiometricPolicy(prev => ({ ...prev, autoAdjustTimetable: v }))}
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label className="text-[11px] font-bold text-slate-700">Half-Day Threshold (hours)</Label>
                      <Input
                        type="number"
                        min={1}
                        max={12}
                        value={biometricPolicy.halfDayThresholdHours}
                        onChange={e => setBiometricPolicy(prev => ({ ...prev, halfDayThresholdHours: Number(e.target.value) }))}
                        className="h-9 text-xs font-bold"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px] font-bold text-slate-700">Single Punch Policy</Label>
                      <Select
                        value={biometricPolicy.singlePunchPolicy}
                        onValueChange={(v: any) => setBiometricPolicy(prev => ({ ...prev, singlePunchPolicy: v }))}
                      >
                        <SelectTrigger className="h-9 text-xs font-bold">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="half_day">Mark as Half Day</SelectItem>
                          <SelectItem value="present">Mark as Present</SelectItem>
                          <SelectItem value="absent">Mark as Absent</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-3">
                      <div>
                        <p className="text-xs font-bold text-slate-900">Sundays Off</p>
                        <p className="text-[11px] text-slate-500">Count Sunday as paid weekly off.</p>
                      </div>
                      <Switch
                        checked={biometricPolicy.considerSundaysAsOff}
                        onCheckedChange={v => setBiometricPolicy(prev => ({ ...prev, considerSundaysAsOff: v }))}
                      />
                    </div>
                    <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-3">
                      <div>
                        <p className="text-xs font-bold text-slate-900">Public Holidays Off</p>
                        <p className="text-[11px] text-slate-500">Count institutional holidays as paid days.</p>
                      </div>
                      <Switch
                        checked={biometricPolicy.includeHolidays}
                        onCheckedChange={v => setBiometricPolicy(prev => ({ ...prev, includeHolidays: v }))}
                      />
                    </div>
                  </div>

                  <div className="rounded-xl border border-amber-100 bg-white p-3 space-y-3">
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <p className="text-xs font-bold text-slate-900">Enforce Time-Limit Cutoffs</p>
                        <p className="text-[11px] text-slate-500">Apply morning arrival, half-day cutoff and minimum out-time rules.</p>
                      </div>
                      <Switch
                        checked={biometricPolicy.enforceTimeLimits}
                        onCheckedChange={v => setBiometricPolicy(prev => ({ ...prev, enforceTimeLimits: v }))}
                      />
                    </div>
                    {biometricPolicy.enforceTimeLimits && (
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div className="space-y-1">
                          <Label className="text-[11px] font-bold text-slate-700">Morning Cutoff (Max In-Time)</Label>
                          <Input
                            type="time"
                            value={biometricPolicy.maxInTime}
                            onChange={e => setBiometricPolicy(prev => ({ ...prev, maxInTime: e.target.value }))}
                            className="h-9 text-xs font-bold"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px] font-bold text-slate-700">Half-Day Arrival Cutoff</Label>
                          <Input
                            type="time"
                            value={biometricPolicy.halfDayInTimeCutoff}
                            onChange={e => setBiometricPolicy(prev => ({ ...prev, halfDayInTimeCutoff: e.target.value }))}
                            className="h-9 text-xs font-bold"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px] font-bold text-slate-700">Minimum Out-Time</Label>
                          <Input
                            type="time"
                            value={biometricPolicy.minOutTime}
                            onChange={e => setBiometricPolicy(prev => ({ ...prev, minOutTime: e.target.value }))}
                            className="h-9 text-xs font-bold"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px] font-bold text-slate-700">Minimum Hours for Full Day</Label>
                          <Input
                            type="number"
                            min={1}
                            max={12}
                            value={biometricPolicy.minFullDayHours}
                            onChange={e => setBiometricPolicy(prev => ({ ...prev, minFullDayHours: Number(e.target.value) }))}
                            className="h-9 text-xs font-bold"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px] font-bold text-slate-700">Minimum Hours for Half Day</Label>
                          <Input
                            type="number"
                            min={1}
                            max={12}
                            value={biometricPolicy.minHalfDayHours}
                            onChange={e => setBiometricPolicy(prev => ({ ...prev, minHalfDayHours: Number(e.target.value) }))}
                            className="h-9 text-xs font-bold"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </TabsContent>

              {/* TCP/IP is available only when this server can reach the device LAN. */}
              {directLanPullAvailable && <TabsContent value="tcpip" className="space-y-6 mt-0">
                <div className="space-y-4">
                  <div className="space-y-1">
                    <Label className="text-xs font-black uppercase text-slate-500">Machine IP Address</Label>
                    <Input value={localIp} onChange={e=>setLocalIp(e.target.value)} placeholder="e.g. 192.168.1.201" className="bg-slate-50 h-10" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs font-black uppercase text-slate-500">Port (Default: 4370)</Label>
                    <Input value={localPort} onChange={e=>setLocalPort(e.target.value)} placeholder="4370" className="bg-slate-50 h-10" />
                  </div>
                  <div className="flex gap-3 pt-4">
                    <Button onClick={saveLocalConfig} disabled={isSavingLocal} className="bg-emerald-600 hover:bg-emerald-700 text-white flex-1 h-11 font-black">
                      {isSavingLocal ? 'Saving...' : 'Save IP Settings'}
                    </Button>
                    <Button onClick={testLocalConnection} disabled={isTestingLocal} variant="outline" className="flex-1 h-11 font-black">
                      {isTestingLocal ? 'Testing...' : 'Test IP Ping'}
                    </Button>
                  </div>
                </div>
              </TabsContent>}
            </div>
          </Tabs>
        </DialogContent>
      </Dialog>

      {/* Pre-Commit Audit Dialog */}
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="max-w-5xl max-h-[92vh] flex flex-col p-0 rounded-3xl border-none shadow-2xl text-slate-900 overflow-hidden">
          <DialogHeader className="p-6 md:p-8 bg-slate-900 text-white shrink-0">
            <div className="flex items-center gap-2 text-amber-400 font-black uppercase tracking-widest text-[10px]">
              <ShieldCheck className="h-4 w-4" /> Institutional Attendance Audit
            </div>
            <DialogTitle className="text-2xl md:text-3xl font-black">
              Biometric Attendance & Salary Audit
            </DialogTitle>
            <DialogDescription className="text-slate-300 font-medium text-xs md:text-sm">
              Review recognized punches, half days, and salary calculations for {format(new Date(year, month - 1), 'MMMM yyyy')} before committing.
            </DialogDescription>
          </DialogHeader>

          {parseResult && (
            <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
              {/* Summary Stats Pill Grid */}
              <div className="p-4 md:p-6 bg-slate-50 border-b shrink-0 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
                <div className="p-3 rounded-2xl bg-white border shadow-sm text-center">
                  <span className="text-[9px] font-black uppercase text-muted-foreground block">Matched Staff</span>
                  <span className="text-lg font-black text-slate-900">{parseResult.stats.matchedStaff} / {parseResult.stats.totalStaff}</span>
                </div>
                <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-center">
                  <span className="text-[9px] font-black uppercase text-emerald-700 block">Full Present</span>
                  <span className="text-lg font-black text-emerald-700">{parseResult.stats.totalPresentDays} Days</span>
                </div>
                <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-center">
                  <span className="text-[9px] font-black uppercase text-amber-700 block">Half Days (HD)</span>
                  <span className="text-lg font-black text-amber-700">{parseResult.stats.totalHalfDays} Days</span>
                </div>
                <div className="p-3 rounded-2xl bg-sky-50 border border-sky-200 text-center">
                  <span className="text-[9px] font-black uppercase text-sky-700 block">On Duty (OD)</span>
                  <span className="text-lg font-black text-sky-700">{parseResult.stats.totalOnDutyDays} Days</span>
                </div>
                <div className="p-3 rounded-2xl bg-purple-50 border border-purple-200 text-center">
                  <span className="text-[9px] font-black uppercase text-purple-700 block">Holidays & Sundays</span>
                  <span className="text-lg font-black text-purple-700">{parseResult.stats.totalHolidaysAndOff} Days</span>
                </div>
                <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-center">
                  <span className="text-[9px] font-black uppercase text-rose-700 block">Net LWP Days</span>
                  <span className="text-lg font-black text-rose-700">{parseResult.stats.totalLwpDays} Days</span>
                </div>
              </div>

              {/* Group & Staff Filter Toolbar */}
              <div className="px-4 py-3 md:px-6 bg-white border-b flex flex-wrap items-center justify-between gap-3 shrink-0">
                <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[280px]">
                  {/* Group Filter */}
                  <div className="flex items-center gap-1.5 min-w-[170px]">
                    <Filter className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                    <Select value={auditGroupFilter} onValueChange={setAuditGroupFilter}>
                      <SelectTrigger className="h-8 text-xs font-semibold rounded-xl bg-slate-50 border-slate-200">
                        <SelectValue placeholder="All Groups" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Groups ({parseResult.summaries.length})</SelectItem>
                        {distinctGroups.map((g) => (
                          <SelectItem key={g.id} value={g.id}>
                            {g.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Search Input */}
                  <div className="relative flex-1 min-w-[180px] max-w-sm">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                    <Input
                      placeholder="Search staff by name or Bio ID..."
                      value={auditSearchQuery}
                      onChange={(e) => setAuditSearchQuery(e.target.value)}
                      className="h-8 pl-8 pr-7 text-xs rounded-xl bg-slate-50 border-slate-200"
                    />
                    {auditSearchQuery && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="absolute right-1 top-1/2 -translate-y-1/2 h-6 w-6 p-0 hover:bg-transparent"
                        onClick={() => setAuditSearchQuery('')}
                      >
                        <X className="h-3 w-3 text-muted-foreground" />
                      </Button>
                    )}
                  </div>
                </div>

                {/* Quick Status Filter Pills */}
                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setAuditStatusFilter('all')}
                    className={cn(
                      "px-2.5 py-1 rounded-lg transition-all",
                      auditStatusFilter === 'all' ? "bg-white text-slate-900 shadow-xs" : "text-slate-600 hover:text-slate-900"
                    )}
                  >
                    All ({parseResult.summaries.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuditStatusFilter('matched')}
                    className={cn(
                      "px-2.5 py-1 rounded-lg transition-all",
                      auditStatusFilter === 'matched' ? "bg-white text-emerald-700 shadow-xs" : "text-slate-600 hover:text-emerald-700"
                    )}
                  >
                    Matched ({parseResult.stats.matchedStaff})
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuditStatusFilter('unmatched')}
                    className={cn(
                      "px-2.5 py-1 rounded-lg transition-all",
                      auditStatusFilter === 'unmatched' ? "bg-white text-rose-700 shadow-xs" : "text-slate-600 hover:text-rose-700"
                    )}
                  >
                    Unmatched ({parseResult.stats.unmatchedStaff})
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuditStatusFilter('has_absent')}
                    className={cn(
                      "px-2.5 py-1 rounded-lg transition-all",
                      auditStatusFilter === 'has_absent' ? "bg-white text-amber-700 shadow-xs" : "text-slate-600 hover:text-amber-700"
                    )}
                  >
                    Absents / LWP
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  {unmatchedProfiles.length > 0 && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setMappingOpen(true)}
                      className="h-8 text-xs font-bold text-amber-800 bg-amber-50 border-amber-300 hover:bg-amber-100 gap-1 rounded-xl shadow-xs"
                    >
                      <LinkIcon className="h-3.5 w-3.5 text-amber-600" />
                      Map {unmatchedProfiles.length} Unknown IDs
                    </Button>
                  )}

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setExpandAllDays(!expandAllDays)}
                    className={cn(
                      "h-8 text-xs font-bold gap-1 rounded-xl transition-all shadow-xs",
                      expandAllDays
                        ? "bg-indigo-600 text-white border-indigo-600"
                        : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                    )}
                  >
                    <Calendar className="h-3.5 w-3.5" />
                    {expandAllDays ? "Collapse Days" : "Expand All Days"}
                  </Button>
                </div>
              </div>

              {/* Detailed Staff Table with Side Scroll Ribbon */}
              <div className="flex-1 flex min-h-0 overflow-hidden relative border-t">
                <div
                  ref={auditScrollRef}
                  className="flex-1 p-4 md:p-6 overflow-y-auto overflow-x-auto scrollbar-thin scrollbar-thumb-indigo-300 scrollbar-track-slate-100"
                >
                  <Table className="text-xs">
                    <TableHeader className="bg-slate-100 sticky top-0 z-10 font-black">
                      <TableRow>
                        <TableHead className="w-10">Sr.</TableHead>
                        <TableHead>Staff Name</TableHead>
                        <TableHead className="text-center">Present</TableHead>
                        <TableHead className="text-center">Half Day</TableHead>
                        <TableHead className="text-center">On Duty</TableHead>
                        <TableHead className="text-center">Sun/Hol</TableHead>
                        <TableHead className="text-center">Absents</TableHead>
                        <TableHead className="text-center">LWP</TableHead>
                        <TableHead className="text-center font-black text-primary">Payable Days</TableHead>
                        <TableHead className="text-right font-black">Prorated Basic</TableHead>
                        <TableHead className="text-right font-black">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredSummaries.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={11} className="h-32 text-center text-muted-foreground font-medium">
                            No staff members found matching the selected group or filter criteria.
                          </TableCell>
                        </TableRow>
                      ) : (
                        filteredSummaries.map((summary, idx) => {
                          const emp = summary.employee;
                          const isExpanded = expandAllDays || expandedEmployeeId === emp.id;
                          const isSaved = savedEmpIds.has(emp.id);
                          const existingSalaryRow = salaries.find((s) => s.employeeId === emp.id && s.month === month && s.year === year);
                          const isRowLocked = !manuallyUnlockedIdsRef.current.has(emp.id) && (lockedEmpIds.has(emp.id) || Boolean(existingSalaryRow?.isLocked) || Boolean(existingSalaryRow?.attendanceLocked));
                          const canUnlockRow = isRowLocked && (!existingSalaryRow || (existingSalaryRow.status === 'draft' && !existingSalaryRow.isLocked));
                          const contractEndLabel = getEmployeeServiceEndDate(emp);

                          return (
                            <React.Fragment key={emp.id}>
                              <TableRow id={`audit-staff-row-${idx}`} className="hover:bg-slate-50 transition-colors font-medium">
                              <TableCell className="font-bold text-muted-foreground">{emp.srNo || idx + 1}</TableCell>
                              <TableCell>
                                <div className="font-black text-slate-900">{emp.name}</div>
                                <div className="text-[10px] text-muted-foreground flex items-center gap-1.5 flex-wrap">
                                  <span>{emp.designation}</span>
                                  <span>•</span>
                                  <span>Bio: {emp.biometricId || 'N/A'}</span>
                                  {emp.groupId && (
                                    <>
                                      <span>•</span>
                                      <span className="font-semibold text-primary">{getGroupName ? getGroupName(emp.groupId) : ''}</span>
                                    </>
                                  )}
                                  {!summary.isMatched && (
                                    <Badge variant="outline" className="text-[9px] px-1 py-0 h-4 border-rose-300 text-rose-700 bg-rose-50">
                                      Unmatched
                                    </Badge>
                                  )}
                                  {contractEndLabel && (
                                    <Badge variant="outline" className="text-[9px] px-1.5 py-0 h-4 border-amber-300 text-amber-800 bg-amber-50">
                                      Contract Ends: {contractEndLabel}
                                    </Badge>
                                  )}
                                  {isRowLocked && (
                                    <Badge variant="outline" className="text-[9px] px-1.5 py-0 h-4 border-slate-300 text-slate-700 bg-slate-100 gap-0.5">
                                      <Lock className="h-2.5 w-2.5" /> Locked
                                    </Badge>
                                  )}
                                </div>
                              </TableCell>
                              <TableCell className="text-center font-bold text-emerald-600">{summary.presentDays}</TableCell>
                              <TableCell className="text-center font-bold text-amber-600">{summary.halfDays}</TableCell>
                              <TableCell className="text-center font-bold text-sky-600">{summary.onDutyDays}</TableCell>
                              <TableCell className="text-center font-bold text-purple-600">
                                {summary.sundaysOff + summary.holidaysOff}
                              </TableCell>
                              <TableCell className="text-center font-bold text-rose-500">{summary.unexcusedAbsents}</TableCell>
                              <TableCell className="text-center font-black text-rose-600">{summary.lwp}</TableCell>
                              <TableCell className="text-center font-black text-primary text-sm bg-primary/5">
                                {summary.payableDays} / {summary.totalDays}
                              </TableCell>
                              <TableCell className="text-right font-black text-slate-900">
                                ₹{Number(summary.proratedBasic || 0).toLocaleString('en-IN')}
                              </TableCell>
                              <TableCell className="text-right whitespace-nowrap">
                                <div className="flex items-center justify-end gap-1.5">
                                  <Button
                                    size="sm"
                                    className={cn(
                                      "h-7 text-[10px] font-black uppercase rounded-lg gap-1 transition-all",
                                      isSaved || isRowLocked
                                        ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                                        : "bg-slate-900 hover:bg-slate-800 text-white"
                                    )}
                                    disabled={isUpdatingSingleEmp === emp.id || isCommitting || isRowLocked}
                                    onClick={() => handleUpdateSingleStaff(summary)}
                                    title={isRowLocked ? 'Row is locked. Click Unlock to edit.' : `Update attendance & draft salary for ${emp.name}`}
                                  >
                                    {isUpdatingSingleEmp === emp.id ? (
                                      <Loader2 className="h-3 w-3 animate-spin" />
                                    ) : isRowLocked ? (
                                      <Lock className="h-3 w-3" />
                                    ) : isSaved ? (
                                      <Check className="h-3 w-3" />
                                    ) : (
                                      <Save className="h-3 w-3" />
                                    )}
                                    {isRowLocked ? 'Locked' : isSaved ? 'Saved' : 'Update'}
                                  </Button>

                                  {canUnlockRow && (
                                    <Button
                                      type="button"
                                      variant="outline"
                                      size="sm"
                                      className="h-7 text-[10px] font-black uppercase rounded-lg gap-1 border-amber-300 text-amber-800 hover:bg-amber-50"
                                      onClick={() => {
                                        manuallyUnlockedIdsRef.current.add(emp.id);
                                        localLockedIdsRef.current.delete(emp.id);
                                        setLockedEmpIds((prev) => {
                                          const next = new Set(prev);
                                          next.delete(emp.id);
                                          return next;
                                        });
                                        toast({ title: 'Attendance Unlocked', description: `Edit CL/ML/HD/OD/LWP for ${emp.name} and click Save to re-lock.` });
                                      }}
                                    >
                                      <Unlock className="h-3 w-3" /> Unlock
                                    </Button>
                                  )}

                                  <Button
                                    variant="outline"
                                    size="sm"
                                    className="h-7 text-[10px] font-black uppercase rounded-lg gap-1 border-slate-200"
                                    onClick={() => setExpandedEmployeeId(isExpanded ? null : emp.id)}
                                  >
                                    {isExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                                    Days
                                  </Button>
                                </div>
                              </TableCell>
                            </TableRow>

                            {/* Expanded 31-Day Calendar View */}
                            {isExpanded && (
                              <TableRow className="bg-slate-50/80">
                                <TableCell colSpan={11} className="p-4">
                                  <div className="space-y-3">
                                    <div className="flex items-center justify-between flex-wrap gap-2">
                                      <div className="text-[10px] font-black uppercase text-muted-foreground tracking-wider flex items-center gap-1.5">
                                        <span>Day-by-Day Attendance Matrix for {emp.name}:</span>
                                        <span className="text-primary font-bold">(Click any cell to correct status: P ➔ HD ➔ OD ➔ WO ➔ H ➔ A ➔ LWP)</span>
                                      </div>
                                      <div className="flex items-center gap-2">
                                        <Label className="text-[10px] font-black uppercase text-slate-500">Break Days:</Label>
                                        <Input
                                          type="number"
                                          min="0"
                                          disabled={isRowLocked}
                                          value={summary.breakDays || 0}
                                          onChange={(e) => handleUpdateAuditBreakDays(emp.id, Number(e.target.value))}
                                          className="h-7 w-16 text-center font-bold text-xs bg-white rounded-lg border-indigo-200"
                                        />
                                        <Button
                                          size="sm"
                                          className={cn(
                                            "h-7 text-[10px] font-black uppercase rounded-lg gap-1",
                                            isSaved || isRowLocked ? "bg-emerald-600 text-white" : "bg-primary text-white"
                                          )}
                                          disabled={isUpdatingSingleEmp === emp.id || isRowLocked}
                                          onClick={() => handleUpdateSingleStaff(summary)}
                                        >
                                          {isUpdatingSingleEmp === emp.id ? <Loader2 className="h-3 w-3 animate-spin" /> : isRowLocked ? <Lock className="h-3 w-3" /> : <Save className="h-3 w-3" />}
                                          {isRowLocked ? 'Locked' : isSaved ? 'Saved' : 'Save'}
                                        </Button>
                                      </div>
                                    </div>
                                    <div className="flex flex-wrap gap-1.5">
                                      {Array.from({ length: summary.totalDays }, (_, i) => i + 1).map(d => {
                                        const st = summary.dailyStatus[d];
                                        return (
                                          <div
                                            key={d}
                                            onClick={() => { if (!isRowLocked) handleToggleAuditDayStatus(emp.id, d); }}
                                            className={cn(
                                              "p-1.5 rounded-xl bg-white border shadow-xs flex flex-col items-center w-12 text-center select-none group",
                                              isRowLocked ? "opacity-70 cursor-not-allowed" : "cursor-pointer hover:border-primary hover:shadow-md active:scale-95 transition-all"
                                            )}
                                            title={`Day ${d} (${st?.status || 'A'}) - Click to cycle status (P -> HD -> OD -> CL -> ML -> WO -> H -> A -> LWP)`}
                                          >
                                            <span className="text-[9px] font-bold text-muted-foreground group-hover:text-primary">{d}</span>
                                            <div className="my-0.5">{getStatusBadge(st?.status || 'A')}</div>
                                            <span className="text-[8px] font-medium text-slate-600 truncate max-w-full">
                                              {st?.inTime && st.inTime !== '00:00' ? st.inTime.substring(0, 5) : '--:--'}
                                            </span>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  </div>
                                </TableCell>
                              </TableRow>
                            )}
                          </React.Fragment>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              </div>
              <AttendanceSideRibbon
                totalItems={filteredSummaries.length}
                onScrollToTop={handleScrollAuditTop}
                onScrollToBottom={handleScrollAuditBottom}
                onJumpToIndex={handleJumpToStaffIndex}
              />
            </div>
          </div>
          )}

          <DialogFooter className="p-4 md:p-6 bg-slate-50 border-t shrink-0 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                className="rounded-xl font-bold h-11 px-6 text-slate-600 hover:bg-slate-200"
                onClick={() => setConfirmOpen(false)}
                disabled={isCommitting}
              >
                Discard
              </Button>
            </div>

            <Button
              className="rounded-xl font-black h-11 px-8 shadow-xl bg-primary hover:bg-primary/90 text-white gap-2"
              onClick={handleConfirmUpdate}
              disabled={isCommitting}
            >
              {isCommitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Synchronizing Ledger & Salaries...
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  Commit & Update Draft Salaries
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Biometric Mapping Dialog */}
      <Dialog open={mappingOpen} onOpenChange={(open) => {
          if (!isSavingMapping) setMappingOpen(open);
      }}>
        <DialogContent className="max-w-2xl rounded-[2rem] p-0 border-none shadow-2xl overflow-hidden bg-white">
          <DialogHeader className="p-8 bg-indigo-900 text-white pb-6">
            <div className="flex items-center gap-2 text-indigo-300 font-black uppercase tracking-widest text-[10px] mb-2">
              <LinkIcon className="h-4 w-4" /> Resolve Unknown IDs
            </div>
            <DialogTitle className="text-2xl font-black">Biometric Mapping Required</DialogTitle>
            <DialogDescription className="text-indigo-100/80">
              We found attendance punches for {unmatchedProfiles.length} Biometric IDs that are not assigned to any staff member. Map them below or skip to ignore them.
            </DialogDescription>
          </DialogHeader>
          <div className="p-6 overflow-y-auto max-h-[60vh]">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-1/3">Biometric ID / Name</TableHead>
                  <TableHead>Map to Employee</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {unmatchedProfiles.map(profile => (
                  <TableRow key={profile.id}>
                    <TableCell>
                      <div className="font-bold text-slate-900">{profile.name}</div>
                      <Badge variant="outline" className="mt-1 font-mono">{profile.id}</Badge>
                    </TableCell>
                    <TableCell>
                      <Select 
                        value={localMapping[profile.id] || ''} 
                        onValueChange={(val) => setLocalMapping(prev => ({...prev, [profile.id]: val}))}
                      >
                        <SelectTrigger className="w-full h-10">
                          <SelectValue placeholder="Select Employee..." />
                        </SelectTrigger>
                        <SelectContent>
                          {(employees || []).map(emp => (
                            <SelectItem key={emp.id} value={emp.id!}>{emp.name} {emp.biometricId ? `(Bio: ${emp.biometricId})` : ''}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <DialogFooter className="p-6 bg-slate-50 border-t flex flex-row items-center justify-between">
            <Button
              variant="ghost"
              onClick={() => {
                setMappingOpen(false);
                if (currentSyncFile) runUniversalParser(currentSyncFile, true);
              }}
              disabled={isSavingMapping}
            >
              Skip & Ignore Unmapped
            </Button>
            <Button
              onClick={handleSaveMapping}
              disabled={isSavingMapping || Object.keys(localMapping).length === 0}
              className="bg-indigo-600 hover:bg-indigo-700 text-white"
            >
              {isSavingMapping ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <CheckCircle2 className="h-4 w-4 mr-2" />}
              Save Mappings & Process
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Holiday Manager Dialog (Add, Edit, Delete, Punjab Govt, SGPC, Google Calendar) */}
      <HolidayManagerDialog
        open={holidayManagerOpen}
        onOpenChange={setHolidayManagerOpen}
        defaultYear={year}
      />


    </Card>
  );
}

// ─────────────────────────────────────────────────────────────
// DEDICATED TAB: UNMAPPED BIOMETRIC DATA & ID MAPPING CENTER
// ─────────────────────────────────────────────────────────────
function UnmappedBiometricTab() {
  const { currentBranchId, employees, currentUser } = useData();
  const { toast } = useToast();

  const [isLoading, setIsLoading] = React.useState(true);
  const [isAutoMapping, setIsAutoMapping] = React.useState(false);
  const [mappingId, setMappingId] = React.useState<string | null>(null);
  const [unmappedList, setUnmappedList] = React.useState<any[]>([]);
  const [dataTable, setDataTable] = React.useState<any[]>([]);
  const [searchTerm, setSearchTerm] = React.useState('');
  const [totalRecords, setTotalRecords] = React.useState(0);
  const [mappedCount, setMappedCount] = React.useState(0);
  const [unmappedPunchesCount, setUnmappedPunchesCount] = React.useState(0);
  const [selectedStaffMapping, setSelectedStaffMapping] = React.useState<Record<string, string>>({});
  const [activeSubTab, setActiveSubTab] = React.useState<'unmapped' | 'mapped' | 'all-logs'>('unmapped');

  const today = new Date();
  const [startDate, setStartDate] = React.useState(
    `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-01`
  );
  const [endDate, setEndDate] = React.useState(
    `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate().toString().padStart(2, '0')}`
  );

  const fetchUnmappedData = React.useCallback(async () => {
    if (!currentBranchId) return;
    setIsLoading(true);
    try {
      const res = await fetch(
        `/api/biometric/sql-webhook?branchId=${currentBranchId}&startDate=${startDate}&endDate=${endDate}&limit=1000`,
        { headers: await getBiometricAuthHeaders(currentUser), cache: 'no-store' }
      );
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        console.warn('Biometric webhook endpoint returned non-JSON response:', res.status);
        setUnmappedList([]);
        setDataTable([]);
        return;
      }

      const data = await res.json();
      if (data && data.success) {
        setUnmappedList(data.unmappedList || []);
        setDataTable(data.dataTable || []);
        setTotalRecords(data.totalRecords || 0);
        setMappedCount(data.mappedCount || 0);
        setUnmappedPunchesCount(data.unmappedPunchesCount || 0);
      }
    } catch (err: unknown) {
      console.warn('fetchUnmappedData notice:', (err instanceof Error ? err.message : String(err)));
    } finally {
      setIsLoading(false);
    }
  }, [currentBranchId, currentUser, startDate, endDate]);

  React.useEffect(() => {
    fetchUnmappedData();
  }, [fetchUnmappedData]);

  React.useEffect(() => {
    const handleAttendanceUpdated = () => {
      void fetchUnmappedData();
    };
    window.addEventListener('sgpc-attendance-updated', handleAttendanceUpdated);
    return () => window.removeEventListener('sgpc-attendance-updated', handleAttendanceUpdated);
  }, [fetchUnmappedData]);

  const handleMapBiometricId = async (biometricId: string, employeeId: string) => {
    if (!employeeId || !biometricId) return;
    setMappingId(biometricId);
    try {
      // Update the employee and historical punches within the authorized backend branch scope.
      const res = await fetch('/api/biometric/sql-webhook', {
        method: 'POST',
        headers: await getBiometricAuthHeaders(currentUser, true),
        body: JSON.stringify({
          action: 'map_unmapped_biometric',
          biometricId,
          employeeId,
          branchId: currentBranchId,
        }),
      });

      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error(`Server returned status ${res.status}.`);
      }

      const data = await res.json();
      if (data && data.success) {
        const empName = employees.find((e) => e.id === employeeId)?.name || 'staff member';
        toast({
          title: 'Mapped Successfully 🟢',
          description: `Biometric ID ${biometricId} linked to ${empName}. ${data.updatedAttendanceLogs || 0} historical punch records updated.`,
        });
        fetchUnmappedData();
      } else {
        throw new Error(data?.error || 'Failed to map ID');
      }
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Mapping Failed',
        description: (err instanceof Error ? err.message : String(err)),
      });
    } finally {
      setMappingId(null);
    }
  };

  const handleAutoMapAll = async () => {
    setIsAutoMapping(true);
    try {
      const res = await fetch('/api/biometric/sql-webhook', {
        method: 'POST',
        headers: await getBiometricAuthHeaders(currentUser, true),
        body: JSON.stringify({
          action: 'auto_map_all',
          branchId: currentBranchId,
        }),
      });

      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error(`Server returned status ${res.status}.`);
      }

      const data = await res.json();
      if (data && data.success) {
        toast({
          title: 'Auto-Match Completed 🟢',
          description: data.message || `Auto-mapped ${data.mappedCount || 0} records.`,
        });
        fetchUnmappedData();
      } else {
        throw new Error(data?.error || 'Failed to auto-map records');
      }
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Auto-Match Failed',
        description: (err instanceof Error ? err.message : String(err)),
      });
    } finally {
      setIsAutoMapping(false);
    }
  };

  const handleUnmapEmployee = async (employeeId: string) => {
    try {
      const response = await fetch('/api/biometric/sql-webhook', {
        method: 'POST',
        headers: await getBiometricAuthHeaders(currentUser, true),
        body: JSON.stringify({
          action: 'unmap_biometric',
          employeeId,
          branchId: currentBranchId,
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || 'Could not unmap this employee.');
      toast({ title: 'Unmapped', description: 'Biometric ID detached from employee.' });
      fetchUnmappedData();
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'Unmap Failed', description: (err instanceof Error ? err.message : String(err)) });
    }
  };

  const filteredUnmapped = unmappedList.filter((item) => {
    const q = searchTerm.toLowerCase();
    return (
      item.biometricId?.toLowerCase().includes(q) ||
      item.employeeCode?.toLowerCase().includes(q) ||
      item.staffName?.toLowerCase().includes(q) ||
      (item.devices && item.devices.some((d: string) => d.toLowerCase().includes(q)))
    );
  });

  const mappedEmployees = employees.filter((e) => Boolean(e.biometricId));

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-3xl bg-slate-900 border border-slate-800 p-6 text-white shadow-xl">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-widest text-amber-400">
                Biometric Gateway & ID Resolver
              </span>
              <span className="text-white/20">•</span>
              <span className="text-[10px] font-mono text-cyan-300">
                Active Staff: {employees.length}
              </span>
            </div>
            <h2 className="text-2xl font-black tracking-tight text-white flex items-center gap-2.5">
              <Fingerprint className="h-6 w-6 text-amber-400" />
              Unmapped Biometric Data & ID Mapping Center
            </h2>
            <p className="text-xs text-slate-300 leading-relaxed">
              Resolve any unmatched biometric punch IDs to institution employees. Exact unique employee codes and names are linked automatically; ambiguous matches remain available for review.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleAutoMapAll}
              disabled={isAutoMapping || isLoading}
              className="text-xs bg-amber-500/10 border-amber-500/40 text-amber-300 hover:bg-amber-500/20 rounded-xl h-10 gap-1.5 font-bold"
            >
              <Zap className={`h-3.5 w-3.5 ${isAutoMapping ? 'animate-spin' : 'text-amber-400'}`} />
              {isAutoMapping ? 'Auto-Matching...' : 'Auto-Match by Name & Code'}
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={fetchUnmappedData}
              disabled={isLoading}
              className="text-xs border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-slate-200 rounded-xl h-10 gap-1.5"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              Refresh Data
            </Button>
          </div>
        </div>

        {/* Date Filter & Search Row */}
        <div className="mt-5 p-3.5 rounded-2xl bg-slate-950/70 border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <Calendar className="h-3.5 w-3.5 text-slate-400" />
              <span className="text-[10px] font-bold uppercase tracking-wider">Date Pool:</span>
            </div>
            <Input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="h-8 text-xs font-mono w-[130px] rounded-lg bg-slate-900 border-slate-700 text-slate-200"
            />
            <span className="text-slate-500 text-xs">to</span>
            <Input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="h-8 text-xs font-mono w-[130px] rounded-lg bg-slate-900 border-slate-700 text-slate-200"
            />
            <Button
              size="sm"
              variant="ghost"
              onClick={fetchUnmappedData}
              className="h-8 px-2.5 text-xs text-cyan-400 hover:text-cyan-300"
            >
              Apply Filter
            </Button>
          </div>

          <div className="relative">
            <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input
              placeholder="Search Biometric ID, name..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="h-8 text-xs pl-8 w-full md:w-[220px] rounded-lg bg-slate-900 border-slate-700 text-slate-200"
            />
          </div>
        </div>
      </div>

      {/* Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="rounded-2xl border border-amber-200 bg-amber-50/50 shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-black uppercase text-amber-700 block">Unmapped Biometric IDs</span>
              <span className="text-2xl font-black text-amber-900">{unmappedList.length}</span>
              <span className="text-[10px] text-amber-600 block mt-0.5">Need employee assignment</span>
            </div>
            <div className="h-10 w-10 rounded-xl bg-amber-100 flex items-center justify-center text-amber-700">
              <AlertCircle className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border border-rose-200 bg-rose-50/50 shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-black uppercase text-rose-700 block">Orphan Punches</span>
              <span className="text-2xl font-black text-rose-900">{unmappedPunchesCount}</span>
              <span className="text-[10px] text-rose-600 block mt-0.5">In selected date range</span>
            </div>
            <div className="h-10 w-10 rounded-xl bg-rose-100 flex items-center justify-center text-rose-700">
              <Clock className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border border-emerald-200 bg-emerald-50/50 shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-black uppercase text-emerald-700 block">Mapped Employees</span>
              <span className="text-2xl font-black text-emerald-900">{mappedEmployees.length} / {employees.length}</span>
              <span className="text-[10px] text-emerald-600 block mt-0.5">
                {employees.length > 0 ? Math.round((mappedEmployees.length / employees.length) * 100) : 0}% coverage
              </span>
            </div>
            <div className="h-10 w-10 rounded-xl bg-emerald-100 flex items-center justify-center text-emerald-700">
              <UserCheck className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-black uppercase text-muted-foreground block">Total Punches in Pool</span>
              <span className="text-2xl font-black text-slate-900">{totalRecords}</span>
              <span className="text-[10px] text-muted-foreground block mt-0.5">Normalized punches</span>
            </div>
            <div className="h-10 w-10 rounded-xl bg-slate-100 flex items-center justify-center text-slate-700">
              <Database className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Sub Tabs: Unmapped vs Mapped vs Live Logs */}
      <Tabs value={activeSubTab} onValueChange={(v: any) => setActiveSubTab(v)} className="w-full">
        <TabsList className="bg-slate-100 p-1 rounded-xl">
          <TabsTrigger value="unmapped" className="text-xs font-bold rounded-lg gap-1.5 data-[state=active]:bg-white data-[state=active]:text-amber-700">
            <AlertCircle className="h-3.5 w-3.5 text-amber-500" />
            Unmapped IDs Needing Mapping ({filteredUnmapped.length})
          </TabsTrigger>
          <TabsTrigger value="mapped" className="text-xs font-bold rounded-lg gap-1.5 data-[state=active]:bg-white data-[state=active]:text-emerald-700">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
            Mapped Staff List ({mappedEmployees.length})
          </TabsTrigger>
          <TabsTrigger value="all-logs" className="text-xs font-bold rounded-lg gap-1.5 data-[state=active]:bg-white">
            <Layers className="h-3.5 w-3.5 text-slate-500" />
            Live Punch Stream ({dataTable.length})
          </TabsTrigger>
        </TabsList>

        {/* Tab 1: Unmapped IDs */}
        <TabsContent value="unmapped" className="mt-4">
          <Card className="rounded-3xl border shadow-sm">
            <CardHeader className="pb-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base font-black uppercase tracking-wider flex items-center gap-2">
                    <Fingerprint className="h-4 w-4 text-amber-600" />
                    Unmapped Hardware Biometric IDs
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Assign each biometric ID to an existing employee profile below.
                  </CardDescription>
                </div>
                {filteredUnmapped.length > 0 && (
                  <Badge variant="outline" className="font-bold text-amber-700 border-amber-300 bg-amber-50">
                    {filteredUnmapped.length} unmapped profiles
                  </Badge>
                )}
              </div>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="py-12 text-center text-xs text-muted-foreground flex flex-col items-center justify-center gap-2">
                  <Loader2 className="h-6 w-6 animate-spin text-amber-500" />
                  <span>Loading biometric punch records...</span>
                </div>
              ) : filteredUnmapped.length === 0 ? (
                <div className="py-12 text-center text-xs text-muted-foreground flex flex-col items-center justify-center gap-2">
                  <CheckCircle2 className="h-8 w-8 text-emerald-500" />
                  <span className="font-bold text-slate-900 text-sm">All Biometric IDs Are Fully Mapped!</span>
                  <p className="text-slate-500 max-w-md">
                    No orphan biometric IDs detected in the selected date range. All punches belong to registered institution staff members.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <Table className="text-xs">
                    <TableHeader>
                      <TableRow className="bg-slate-50 font-bold text-slate-700">
                        <TableHead className="w-12 text-center">#</TableHead>
                        <TableHead>Biometric ID / Code</TableHead>
                        <TableHead>Detected Staff Name</TableHead>
                        <TableHead className="text-center">Punch Count</TableHead>
                        <TableHead className="text-center">Date Range</TableHead>
                        <TableHead className="text-center">Devices</TableHead>
                        <TableHead>Suggested Match</TableHead>
                        <TableHead className="w-[300px]">Assign to Employee</TableHead>
                        <TableHead className="text-right">Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredUnmapped.map((item, idx) => {
                        const targetEmpId = selectedStaffMapping[item.biometricId] || item.suggestedEmployee?.id || '';
                        const isThisMapping = mappingId === item.biometricId;

                        return (
                          <TableRow key={item.biometricId} className="hover:bg-amber-50/30 transition-colors">
                            <TableCell className="text-center font-mono text-slate-400">{idx + 1}</TableCell>
                            <TableCell>
                              <Badge variant="outline" className="font-mono font-bold text-slate-900 bg-slate-50 border-slate-300">
                                {item.biometricId}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              {item.staffName ? (
                                <span className="font-bold text-slate-800">{item.staffName}</span>
                              ) : (
                                <span className="text-muted-foreground italic text-[11px]">Not provided</span>
                              )}
                            </TableCell>
                            <TableCell className="text-center font-mono font-bold text-amber-700">
                              {item.punchCount}
                            </TableCell>
                            <TableCell className="text-center font-mono text-[11px] text-slate-600">
                              {item.firstDate} to {item.lastDate}
                            </TableCell>
                            <TableCell className="text-center font-mono text-[11px] text-slate-500">
                              {item.devices?.length > 0 ? item.devices.join(', ') : 'Default'}
                            </TableCell>
                            <TableCell>
                              {item.suggestedEmployee ? (
                                <div className="flex items-center gap-1.5">
                                  <Sparkles className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                                  <span className="font-bold text-slate-800 text-[11px]">
                                    {item.suggestedEmployee.name}
                                  </span>
                                </div>
                              ) : (
                                <span className="text-muted-foreground text-[10px]">--</span>
                              )}
                            </TableCell>
                            <TableCell>
                              <Select
                                value={targetEmpId}
                                onValueChange={(val) =>
                                  setSelectedStaffMapping((prev) => ({ ...prev, [item.biometricId]: val }))
                                }
                              >
                                <SelectTrigger className="h-8 text-xs bg-white border-amber-300">
                                  <SelectValue placeholder="Select Staff Member..." />
                                </SelectTrigger>
                                <SelectContent>
                                  {employees.map((emp) => (
                                    <SelectItem key={emp.id} value={emp.id} className="text-xs">
                                      {emp.name} ({emp.designation || 'Staff'}) {emp.biometricId ? `• Current Bio: ${emp.biometricId}` : ''}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </TableCell>
                            <TableCell className="text-right">
                              <Button
                                size="sm"
                                onClick={() => handleMapBiometricId(item.biometricId, targetEmpId)}
                                disabled={!targetEmpId || isThisMapping}
                                className="h-8 px-3 rounded-lg text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white gap-1"
                              >
                                {isThisMapping ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <Check className="h-3 w-3" />
                                )}
                                Map ID
                              </Button>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 2: Currently Mapped Staff */}
        <TabsContent value="mapped" className="mt-4">
          <Card className="rounded-3xl border shadow-sm">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-black uppercase tracking-wider flex items-center gap-2">
                <UserCheck className="h-4 w-4 text-emerald-600" />
                Staff Members with Mapped Biometric IDs
              </CardTitle>
              <CardDescription className="text-xs">
                {mappedEmployees.length} staff members have active hardware biometric IDs linked.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <Table className="text-xs">
                  <TableHeader>
                    <TableRow className="bg-slate-50 font-bold text-slate-700">
                      <TableHead className="w-12 text-center">#</TableHead>
                      <TableHead>Staff Name</TableHead>
                      <TableHead>Designation / Department</TableHead>
                      <TableHead>Mapped Biometric ID</TableHead>
                      <TableHead>Contract</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {mappedEmployees.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                          No employees have been mapped to biometric IDs yet.
                        </TableCell>
                      </TableRow>
                    ) : (
                      mappedEmployees.map((emp, idx) => (
                        <TableRow key={emp.id} className="hover:bg-slate-50 transition-colors">
                          <TableCell className="text-center font-mono text-slate-400">{idx + 1}</TableCell>
                          <TableCell>
                            <span className="font-bold text-slate-900">{emp.name}</span>
                          </TableCell>
                          <TableCell className="text-slate-600">
                            {emp.designation || 'Staff'}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className="font-mono font-bold text-emerald-800 bg-emerald-50 border-emerald-300">
                              {emp.biometricId}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col items-start gap-1">
                              <Badge variant="outline" className="text-[10px]">
                                {emp.contractType || 'Regular'}
                              </Badge>
                              {getEmployeeServiceEndDate(emp) && (
                                <span className="text-[10px] font-semibold text-amber-700">
                                  Ends: {getEmployeeServiceEndDate(emp)}
                                </span>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleUnmapEmployee(emp.id)}
                              className="h-7 text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50 font-bold"
                            >
                              Unmap ID
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 3: All Live Logs */}
        <TabsContent value="all-logs" className="mt-4">
          <Card className="rounded-3xl border shadow-sm">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-black uppercase tracking-wider flex items-center gap-2">
                <Layers className="h-4 w-4 text-primary" />
                Raw Biometric Punch Logs Stream
              </CardTitle>
              <CardDescription className="text-xs">
                {dataTable.length} punch records retrieved from current date range pool.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto rounded-xl border border-slate-200 max-h-[500px]">
                <Table className="text-xs">
                  <TableHeader>
                    <TableRow className="bg-slate-50 font-bold text-slate-700 sticky top-0">
                      <TableHead className="w-12 text-center">#</TableHead>
                      <TableHead>Biometric ID</TableHead>
                      <TableHead>Staff Name / Code</TableHead>
                      <TableHead className="text-center">Date</TableHead>
                      <TableHead className="text-center">Time</TableHead>
                      <TableHead className="text-center">Direction</TableHead>
                      <TableHead className="text-center">Device</TableHead>
                      <TableHead className="text-center">Mapping Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {dataTable.slice(0, 100).map((r, idx) => (
                      <TableRow key={r.id || idx}>
                        <TableCell className="text-center font-mono text-slate-400">{idx + 1}</TableCell>
                        <TableCell className="font-mono font-bold">{r.biometricId}</TableCell>
                        <TableCell>
                          {r.matchedStaffName || r.staffName || r.employeeCode || '--'}
                        </TableCell>
                        <TableCell className="text-center font-mono">{r.logDate}</TableCell>
                        <TableCell className="text-center font-mono font-semibold">{r.logTime}</TableCell>
                        <TableCell className="text-center">
                          <Badge
                            variant="outline"
                            className={`text-[9px] font-bold ${
                              r.direction === 'IN'
                                ? 'border-emerald-500 text-emerald-600 bg-emerald-50'
                                : 'border-rose-500 text-rose-600 bg-rose-50'
                            }`}
                          >
                            {r.direction}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-center font-mono text-[11px] text-slate-500">
                          #{r.deviceNo}
                        </TableCell>
                        <TableCell className="text-center">
                          {r.isMapped ? (
                            <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 text-[10px]">
                              Mapped
                            </Badge>
                          ) : (
                            <Badge className="bg-amber-100 text-amber-800 border-amber-200 text-[10px]">
                              Unmapped
                            </Badge>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function LiveLogsTab() {
  const { currentBranchId, employees, currentUser } = useData();
  const firestore = useFirestore();
  const db = firestore;
  const [logs, setLogs] = React.useState<AttendanceLog[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [feedRefreshTick, setFeedRefreshTick] = React.useState(0);
  const { toast } = useToast();

  React.useEffect(() => {
    if (!currentBranchId || !db) return;
    setLogs([]);
    setLoading(true);
    const q = query(collection(db, 'attendance_logs'), where('branchId', '==', currentBranchId),
      orderBy('punchTime', 'desc'), limit(500));
    return onSnapshot(q, snapshot => {
      setLogs(snapshot.docs.map(d => ({ ...d.data(), id: d.id } as AttendanceLog)));
      setLoading(false);
    }, err => {
      console.error('Live attendance subscription failed', err);
      setLoading(false);
    });
  }, [currentBranchId, db, feedRefreshTick]);

  const handleMapBiometricId = async (_logId: string, biometricId: string, employeeId: string) => {
    if (!currentBranchId || !currentUser || !employeeId || !biometricId) return;
    try {
      const res = await fetch('/api/biometric/sql-webhook', {
        method: 'POST',
        headers: await getBiometricAuthHeaders(currentUser, true),
        body: JSON.stringify({
          action: 'map_unmapped_biometric',
          biometricId,
          employeeId,
          branchId: currentBranchId,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) throw new Error(data?.error || 'Mapping failed');
      setLogs(prev => prev.map(l => (l.biometricId === biometricId && !l.employeeId) ? { ...l, employeeId } : l));
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('sgpc-attendance-updated'));
      }
      toast({
        title: 'Mapped Successfully',
        description: `${data.updatedAttendanceLogs || 0} punch records linked and attendance matrix refreshed.`,
      });
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'Mapping Failed', description: (err instanceof Error ? err.message : String(err)) });
    }
  };

  const [reverseOrder, setReverseOrder] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [filterDate, setFilterDate] = React.useState('');
  const [filterDevice, setFilterDevice] = React.useState('ALL');
  const [filterDirection, setFilterDirection] = React.useState<'ALL' | 'IN' | 'OUT'>('ALL');
  const [filterMapping, setFilterMapping] = React.useState<'ALL' | 'matched' | 'unmapped'>('ALL');

  const uniqueDevices = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const log of logs) {
      const id = log.deviceId || log.deviceName || '';
      if (id && !map.has(id)) {
        map.set(id, log.deviceName || log.deviceId || id);
      }
    }
    return Array.from(map.entries()).map(([id, label]) => ({ id, label }));
  }, [logs]);

  const displayedLogs = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = logs.filter(log => {
      const empInfo = employees?.find(
        e => (log.employeeId && e.id === log.employeeId) || (e.biometricId && e.biometricId === log.biometricId)
      );
      const punchDateStr = log.logDate || String(log.punchTime || '').substring(0, 10);
      if (filterDate && punchDateStr !== filterDate) return false;
      const devId = log.deviceId || log.deviceName || '';
      if (filterDevice !== 'ALL' && devId !== filterDevice && log.deviceName !== filterDevice) return false;
      const isOut = String(log.punchType || '').toUpperCase().includes('OUT');
      if (filterDirection === 'IN' && isOut) return false;
      if (filterDirection === 'OUT' && !isOut) return false;
      if (filterMapping === 'matched' && !empInfo) return false;
      if (filterMapping === 'unmapped' && empInfo) return false;
      if (q) {
        const hay = `${empInfo?.name || log.employeeName || ''} ${log.biometricId || ''} ${log.deviceName || ''} ${log.deviceId || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return reverseOrder ? [...filtered].reverse() : filtered;
  }, [logs, employees, reverseOrder, searchQuery, filterDate, filterDevice, filterDirection, filterMapping]);

  const liveStats = React.useMemo(() => {
    let inCount = 0;
    let outCount = 0;
    let unmappedCount = 0;
    for (const log of displayedLogs) {
      if (String(log.punchType || '').toUpperCase().includes('OUT')) outCount += 1;
      else inCount += 1;
      const matched = employees?.some(
        e => (log.employeeId && e.id === log.employeeId) || (e.biometricId && e.biometricId === log.biometricId)
      );
      if (!matched) unmappedCount += 1;
    }
    return { inCount, outCount, unmappedCount };
  }, [displayedLogs, employees]);

  const hasActiveFilters = Boolean(
    searchQuery.trim() || filterDate || filterDevice !== 'ALL' || filterDirection !== 'ALL' || filterMapping !== 'ALL'
  );

  const clearLiveFilters = () => {
    setSearchQuery('');
    setFilterDate('');
    setFilterDevice('ALL');
    setFilterDirection('ALL');
    setFilterMapping('ALL');
  };

  const handleExportLiveLogs = () => {
    if (displayedLogs.length === 0) {
      toast({ title: 'No Logs to Export', description: 'Adjust the filters to show at least one punch.' });
      return;
    }
    const rows = displayedLogs.map(log => {
      const empInfo = employees?.find(
        e => (log.employeeId && e.id === log.employeeId) || (e.biometricId && e.biometricId === log.biometricId)
      );
      return {
        Time: log.punchTime ? new Date(log.punchTime).toLocaleString() : '',
        'Device ID': log.deviceId || '',
        Device: log.deviceName || '',
        'Biometric ID': log.biometricId || '',
        Staff: empInfo?.name || log.employeeName || '',
        'Employee ID': empInfo?.id || log.employeeId || '',
        Type: log.punchType || 'IN',
      };
    });
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Live Punches');
    XLSX.writeFile(wb, `Biometric_Live_Punches_${new Date().toISOString().slice(0, 10)}.xlsx`);
    toast({ title: 'Live Feed Exported', description: `Exported ${rows.length} punch records.` });
  };

  return (
    <Card className="border shadow-sm mt-6">
      <CardHeader className="pb-4 border-b space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle className="text-lg font-black tracking-tighter">Live Biometric Logs Feed</CardTitle>
              <Badge variant="secondary" className="text-xs font-bold">{displayedLogs.length} / {logs.length}</Badge>
              <Badge variant="outline" className="text-[10px] font-bold bg-emerald-50 text-emerald-700 border-emerald-200">IN {liveStats.inCount}</Badge>
              <Badge variant="outline" className="text-[10px] font-bold bg-purple-50 text-purple-700 border-purple-200">OUT {liveStats.outCount}</Badge>
              {liveStats.unmappedCount > 0 && (
                <Badge variant="outline" className="text-[10px] font-bold bg-amber-50 text-amber-700 border-amber-200">
                  Unmapped {liveStats.unmappedCount}
                </Badge>
              )}
            </div>
            <CardDescription>Real raw punches received from LAN, ADMS &amp; API hardware devices.</CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant={reverseOrder ? "default" : "outline"}
              size="sm"
              className={cn("h-8 text-xs font-bold gap-1", reverseOrder && "bg-purple-700 hover:bg-purple-800 text-white")}
              onClick={() => setReverseOrder(!reverseOrder)}
              title="Toggle reverse log order (oldest first / newest first)"
            >
              <ArrowUpDown className="h-3.5 w-3.5" />
              {reverseOrder ? "Oldest First" : "Newest First"}
            </Button>
            <Button variant="outline" size="sm" onClick={handleExportLiveLogs} className="h-8 text-xs font-bold gap-1">
              <Download className="h-3.5 w-3.5" /> Export Excel
            </Button>
            <Button variant="outline" size="sm" onClick={() => setFeedRefreshTick(t => t + 1)} className="h-8 text-xs font-bold gap-1">
              <RefreshCw className="h-3.5 w-3.5" /> Refresh Feed
            </Button>
            {hasActiveFilters && (
              <Button variant="ghost" size="sm" onClick={clearLiveFilters} className="h-8 text-xs font-bold gap-1 text-slate-600">
                <X className="h-3.5 w-3.5" /> Clear Filters
              </Button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2">
          <div className="relative sm:col-span-2">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Staff Name, Biometric ID, or Device..."
              className="h-8 pl-8 pr-7 text-xs bg-white"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <Input
            type="date"
            value={filterDate}
            onChange={(e) => setFilterDate(e.target.value)}
            className="h-8 text-xs bg-white"
          />
          <Select value={filterDevice} onValueChange={setFilterDevice}>
            <SelectTrigger className="h-8 text-xs bg-white">
              <SelectValue placeholder="All Devices" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Devices ({uniqueDevices.length})</SelectItem>
              {uniqueDevices.map(d => (
                <SelectItem key={d.id} value={d.id} className="text-xs">{d.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={filterDirection} onValueChange={(v: any) => setFilterDirection(v)}>
            <SelectTrigger className="h-8 text-xs bg-white">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">In &amp; Out</SelectItem>
              <SelectItem value="IN">IN Only</SelectItem>
              <SelectItem value="OUT">OUT Only</SelectItem>
            </SelectContent>
          </Select>
          <Select value={filterMapping} onValueChange={(v: any) => setFilterMapping(v)}>
            <SelectTrigger className="h-8 text-xs bg-white">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Staff</SelectItem>
              <SelectItem value="matched">Matched Staff</SelectItem>
              <SelectItem value="unmapped">Unmapped IDs</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-slate-50/50 hover:bg-slate-50/50">
                <TableHead className="font-bold text-xs uppercase tracking-wider h-10">Time</TableHead>
                <TableHead className="font-bold text-xs uppercase tracking-wider h-10">Device ID</TableHead>
                <TableHead className="font-bold text-xs uppercase tracking-wider h-10">Biometric ID</TableHead>
                <TableHead className="font-bold text-xs uppercase tracking-wider h-10">Matched Staff</TableHead>
                <TableHead className="font-bold text-xs uppercase tracking-wider h-10">Action / Mode</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow><TableCell colSpan={5} className="h-24 text-center"><Loader2 className="h-4 w-4 animate-spin mx-auto text-muted-foreground" /></TableCell></TableRow>
              ) : displayedLogs.length === 0 ? (
                <TableRow><TableCell colSpan={5} className="text-center py-8 text-muted-foreground text-sm font-medium">No recent logs found.</TableCell></TableRow>
              ) : displayedLogs.map(log => {
                const empInfo = employees?.find(
                  e => (log.employeeId && e.id === log.employeeId) || (e.biometricId && e.biometricId === log.biometricId)
                );
                
                return (
                  <TableRow key={log.id}>
                    <TableCell className="font-medium whitespace-nowrap text-sm">{new Date(log.punchTime).toLocaleString()}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{log.deviceName || log.deviceId || 'Unknown'}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className="font-mono bg-slate-50">{log.biometricId}</Badge>
                    </TableCell>
                    <TableCell>
                      {empInfo ? (
                        <div className="flex items-center gap-2">
                          <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                          <span className="font-bold text-sm">{empInfo.name}</span>
                        </div>
                      ) : (
                        <Select onValueChange={(val) => handleMapBiometricId(log.id!, log.biometricId, val)}>
                          <SelectTrigger className="h-8 w-[200px] border-amber-300 bg-amber-50">
                            <SelectValue placeholder="Map to Staff..." />
                          </SelectTrigger>
                          <SelectContent>
                            {employees?.map(e => (
                              <SelectItem key={e.id} value={e.id!}>{e.name} ({e.phoneNumber})</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge className={log.punchType?.toUpperCase().includes('IN') ? 'bg-blue-100 text-blue-800' : 'bg-purple-100 text-purple-800'}>
                        {log.punchType || 'IN'}
                      </Badge>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}

export default function AttendanceManagementTab() {
  const { currentBranchId, currentUser, leaveRequests = [] } = useData();
  const { toast } = useToast();
  const pendingLeavesCount = React.useMemo(() => (leaveRequests || []).filter(r => r.status === 'Pending' || r.status === 'HR_Verified').length, [leaveRequests]);
  const [unmappedBadgeCount, setUnmappedBadgeCount] = React.useState<number>(0);
  const [isPullingAttendance, setIsPullingAttendance] = React.useState<boolean>(false);
  const [activeTab, setActiveTab] = React.useState<string>("biometric-upload");
  const [isDesktopRuntime, setIsDesktopRuntime] = React.useState<boolean>(false);

  React.useEffect(() => {
    setIsDesktopRuntime(typeof window !== 'undefined' && Boolean((window as any).electronAPI));
  }, []);
  const today = new Date();
  const [month, setMonth] = React.useState(today.getMonth() + 1);
  const [year, setYear] = React.useState(today.getFullYear());
  const [periodInitialized, setPeriodInitialized] = React.useState(false);
  const voicePeriod = useSearchParams().toString();
  React.useEffect(() => {
    if (!periodInitialized) return;
    const params = new URLSearchParams(voicePeriod);
    if (!['date','month','year','status','search','fy'].some(key => params.has(key))) return;
    const date = params.get('date');
    const requested = date === 'today' ? new Date() : date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(date + 'T12:00:00') : null;
    const m = requested?.getMonth() != null ? requested.getMonth() + 1 : Number(params.get('month'));
    const y = requested?.getFullYear() || Number(params.get('year')) || (params.get('fy') ? Number(params.get('fy')?.slice(0,4)) + (m > 0 && m < 4 ? 1 : 0) : 0);
    if (m >= 1 && m <= 12) setMonth(m);
    if (y >= 2000 && y <= 2100) setYear(y);
    setActiveTab('detailed-report');
  }, [voicePeriod, periodInitialized]);

  const handleAttendancePeriodChange = React.useCallback((nextMonth: number, nextYear: number) => {
    setMonth(nextMonth);
    setYear(nextYear);
  }, []);

  const handlePullAttendance = React.useCallback(async () => {
    if (!currentBranchId || !currentUser) {
      toast({
        variant: 'destructive',
        title: 'Branch Required',
        description: 'Select a branch and sign in again before pulling attendance data.',
      });
      return;
    }
    setIsPullingAttendance(true);
    try {
      const response = await fetch('/api/attendance/pull', {
        method: 'POST',
        headers: await getBiometricAuthHeaders(currentUser, true),
        cache: 'no-store',
        body: JSON.stringify({ branchId: currentBranchId, month, year }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.success) {
        throw new Error(result?.error || `Server returned status ${response.status}.`);
      }
      if (Array.isArray(result.unmappedBiometricIds)) {
        setUnmappedBadgeCount(result.unmappedBiometricIds.length);
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('sgpc-attendance-updated'));
      }
      toast({
        title: 'Attendance Matrix Updated',
        description: `${result.mappedPunches || 0} mapped punches processed. ${result.matrixRecords || 0} matrix rows ready for ${format(new Date(year, month - 1), 'MMMM yyyy')}.`,
      });
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Attendance Pull Failed',
        description: error instanceof Error ? error.message : String(error),
      });
    } finally {
      setIsPullingAttendance(false);
    }
  }, [currentBranchId, currentUser, month, year, toast]);

  React.useEffect(() => {
    try {
      const savedMonth = Number(localStorage.getItem('sgpc_selected_attendance_month'));
      const savedYear = Number(localStorage.getItem('sgpc_selected_attendance_year'));
      if (Number.isInteger(savedMonth) && savedMonth >= 1 && savedMonth <= 12) setMonth(savedMonth);
      if (Number.isInteger(savedYear) && savedYear >= 2000) setYear(savedYear);
    } catch (error) {
      console.error('Failed to restore the selected attendance period:', error);
    } finally {
      setPeriodInitialized(true);
    }
  }, []);

  React.useEffect(() => {
    if (!periodInitialized) return;
    try {
      localStorage.setItem('sgpc_selected_attendance_month', String(month));
      localStorage.setItem('sgpc_selected_attendance_year', String(year));
    } catch (error) {
      console.error('Failed to save the selected attendance period:', error);
    }
  }, [month, year, periodInitialized]);

  React.useEffect(() => {
    if (!currentBranchId) return;
    let active = true;
    const loadUnmappedCount = async () => {
      try {
        const response = await fetch(`/api/biometric/sql-webhook?branchId=${encodeURIComponent(currentBranchId)}&limit=500`, {
          headers: await getBiometricAuthHeaders(currentUser),
          cache: 'no-store',
        });
        const result = await response.json();
        if (!response.ok || !result.success) throw new Error(result.error || 'Could not load unmapped punch count.');
        if (active && result.unmappedCount !== undefined) setUnmappedBadgeCount(result.unmappedCount);
      } catch (error) {
        console.error('Failed to load unmapped punch count:', error);
      }
    };
    void loadUnmappedCount();
    return () => { active = false; };
  }, [currentBranchId, currentUser]);

  // Define 4 logical workflow stages for clear institutional hierarchy
  const STAGES = React.useMemo(() => [
    {
      id: 'biometric-feeds',
      stageNumber: 'STAGE 01',
      title: isDesktopRuntime ? 'Biometric & Raw Data' : 'Offline Attendance Import',
      subtitle: isDesktopRuntime ? 'Online Pull Center, USB & Logs' : 'Offline USB & File Import Only',
      icon: Cpu,
      activeColor: 'border-teal-500 bg-teal-50/60 text-teal-900',
      badge: unmappedBadgeCount > 0 ? unmappedBadgeCount : null,
      badgeColor: 'bg-amber-500 text-white',
      subtabs: isDesktopRuntime
        ? [
            { id: 'biometric-upload', label: 'Biometric Pull Center & Offline', icon: Cpu },
            { id: 'unmapped-mapping', label: 'Unmapped Punches', icon: Fingerprint, badge: unmappedBadgeCount },
          ]
        : [
            { id: 'biometric-upload', label: 'Offline USB & File Import', icon: Cpu },
            { id: 'unmapped-mapping', label: 'Unmapped Punches', icon: Fingerprint, badge: unmappedBadgeCount },
          ],
    },
    {
      id: 'policies-shifts',
      stageNumber: 'STAGE 02',
      title: 'Rules, Shifts & Calendar',
      subtitle: 'Holidays, Cutoffs & Shifts',
      icon: Settings2,
      activeColor: 'border-purple-500 bg-purple-50/60 text-purple-900',
      badge: null,
      badgeColor: 'bg-purple-600 text-white',
      subtabs: [
        { id: 'institutional-holidays', label: 'Institutional Holidays', icon: CalendarDays },
        { id: 'attendance-rules', label: 'Rules & Cutoffs', icon: Settings2 },
        { id: 'shift-management', label: 'Shift Management', icon: Clock },
      ],
    },
    {
      id: 'matrix-sheets',
      stageNumber: 'STAGE 03',
      title: 'Attendance Matrix & Audit',
      subtitle: 'Spreadsheet & Muster Grid',
      icon: LayoutGrid,
      activeColor: 'border-emerald-500 bg-emerald-50/60 text-emerald-900',
      badge: null,
      badgeColor: 'bg-emerald-600 text-white',
      subtabs: [
        { id: 'detailed-report', label: 'Attendance Matrix Grid', icon: LayoutGrid },

      ],
    },
    {
      id: 'leave-hub',
      stageNumber: 'STAGE 04',
      title: 'Leave Management Desk',
      subtitle: 'Approvals & Paid Quotas',
      icon: CalendarDays,
      activeColor: 'border-sky-500 bg-sky-50/60 text-sky-900',
      badge: pendingLeavesCount > 0 ? pendingLeavesCount : null,
      badgeColor: 'bg-rose-500 text-white',
      subtabs: [
        { id: 'leave-desk', label: 'Leave Desk Workspace', icon: CalendarDays },
      ],
    },
  ], [unmappedBadgeCount, pendingLeavesCount, isDesktopRuntime]);

  const currentStage = React.useMemo(() => {
    for (const stage of STAGES) {
      if (stage.subtabs.some(s => s.id === activeTab)) return stage;
    }
    return STAGES[0];
  }, [activeTab, STAGES]);

  const handleSelectStage = (stageId: string) => {
    const stage = STAGES.find(s => s.id === stageId);
    if (!stage) return;
    if (!stage.subtabs.some(s => s.id === activeTab)) {
      setActiveTab(stage.subtabs[0].id);
    }
  };

  return (
    <div className="space-y-6">

      {/* NEW LOOK: Attendance command hero */}
      <div className="relative overflow-hidden rounded-[2rem] border border-slate-800 bg-slate-950 p-6 text-white shadow-2xl md:p-8">
        <div className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full bg-emerald-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-28 left-1/3 h-64 w-64 rounded-full bg-sky-500/10 blur-3xl" />
        <div className="relative grid gap-6 lg:grid-cols-[1.6fr_1fr] lg:items-center">
          <div className="space-y-4">
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-[10px] font-black uppercase tracking-[0.2em] text-emerald-300">
              <Fingerprint className="h-3.5 w-3.5" /> Attendance Management
            </span>
            <div className="space-y-2">
              <h1 className="text-3xl font-black tracking-tight md:text-4xl">Workforce Attendance Control</h1>
              <p className="max-w-2xl text-xs font-medium leading-relaxed text-slate-300 md:text-sm">
                Sync biometric machines, resolve unmapped punches, apply institutional rules, and publish a payroll-ready muster — all from one command surface.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                onClick={() => setActiveTab('detailed-report')}
                className="h-10 gap-2 rounded-xl bg-emerald-500 text-xs font-black text-slate-950 hover:bg-emerald-400"
              >
                <LayoutGrid className="h-4 w-4" /> Open Attendance Matrix
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setActiveTab('live-logs')}
                className="h-10 gap-2 rounded-xl border-white/20 bg-white/5 text-xs font-bold text-white hover:bg-white/10"
              >
                <Activity className="h-4 w-4" /> Live Punch Stream
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={handlePullAttendance}
                disabled={isPullingAttendance}
                className="h-10 gap-2 rounded-xl border-emerald-400/30 bg-emerald-500/10 text-xs font-bold text-emerald-200 hover:bg-emerald-500/20"
              >
                {isPullingAttendance ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                {isPullingAttendance ? 'Pulling & Mapping...' : 'Pull Data & Update Matrix'}
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setActiveTab('institutional-holidays')}
                className="h-10 gap-2 rounded-xl text-xs font-bold text-slate-300 hover:bg-white/10 hover:text-white"
              >
                <CalendarDays className="h-4 w-4" /> Holiday Calendar
              </Button>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur">
              <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-widest text-slate-400">
                Institutional Period <Calendar className="h-3.5 w-3.5 text-emerald-300" />
              </div>
              <div className="mt-1 text-xl font-black">{format(new Date(year, month - 1), 'MMMM yyyy')}</div>
              <div className="mt-1 flex items-center gap-1.5 text-[11px] font-semibold text-slate-400">
                <Clock className="h-3 w-3" /> Stage {STAGES.findIndex(s => s.id === currentStage.id) + 1} of {STAGES.length}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl border border-amber-400/20 bg-amber-500/10 p-3">
                <div className="text-[10px] font-black uppercase tracking-widest text-amber-300">Unmapped</div>
                <div className="text-lg font-black text-white">{unmappedBadgeCount}</div>
              </div>
              <div className="rounded-2xl border border-sky-400/20 bg-sky-500/10 p-3">
                <div className="text-[10px] font-black uppercase tracking-widest text-sky-300">Pending Leaves</div>
                <div className="text-lg font-black text-white">{pendingLeavesCount}</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* NEW LOOK: Workflow stage navigator */}
      <div className="rounded-[2rem] border border-slate-200 bg-white/90 p-3 shadow-sm backdrop-blur">
        <div className="flex items-center justify-between px-1 pb-2">
          <span className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">Workflow Stages</span>
          <span className="hidden items-center gap-1.5 text-[10px] font-bold text-slate-500 sm:flex">
            <Zap className="h-3 w-3 text-emerald-600" /> {currentStage.subtitle}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {STAGES.map((stage, index) => {
            const Icon = stage.icon;
            const isStageActive = currentStage.id === stage.id;
            return (
              <button
                key={stage.id}
                type="button"
                onClick={() => handleSelectStage(stage.id)}
                className={cn(
                  "group relative flex items-center gap-3 rounded-2xl border p-3 text-left transition-all duration-200",
                  isStageActive
                    ? "border-slate-900 bg-slate-900 text-white shadow-lg"
                    : "border-slate-200 bg-slate-50/60 text-slate-700 hover:border-slate-300 hover:bg-slate-100"
                )}
              >
                <span className={cn(
                  "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border text-[11px] font-black",
                  isStageActive ? "border-white/20 bg-white/10 text-emerald-300" : "border-slate-200 bg-white text-slate-500"
                )}>
                  {String(index + 1).padStart(2, '0')}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={cn(
                    "block truncate text-xs font-black tracking-tight",
                    isStageActive ? "text-white" : "text-slate-900"
                  )}>
                    {stage.title}
                  </span>
                  <span className={cn(
                    "mt-0.5 block truncate text-[11px] font-semibold",
                    isStageActive ? "text-slate-300" : "text-slate-500"
                  )}>
                    {stage.subtitle}
                  </span>
                </span>
                {stage.badge !== null ? (
                  <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[10px] font-black shadow-xs", stage.badgeColor)}>
                    {stage.badge}
                  </span>
                ) : (
                  <Icon className={cn("h-4 w-4 shrink-0", isStageActive ? "text-emerald-300" : "text-slate-400")} />
                )}
              </button>
            );
          })}
        </div>

        {currentStage.id !== 'leave-hub' && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
            <div className="flex flex-wrap items-center gap-1.5 rounded-2xl bg-slate-100/80 p-1">
              {currentStage.subtabs.map((subtab) => {
                const SubIcon = subtab.icon;
                const isSubActive = activeTab === subtab.id;
                return (
                  <button
                    key={subtab.id}
                    type="button"
                    onClick={() => setActiveTab(subtab.id)}
                    className={cn(
                      "flex items-center gap-2 rounded-xl px-3 py-1.5 text-[11px] font-black uppercase tracking-wider transition-all",
                      isSubActive
                        ? "bg-white text-slate-900 shadow-sm"
                        : "text-slate-600 hover:text-slate-900"
                    )}
                  >
                    <SubIcon className="h-3.5 w-3.5" />
                    {subtab.label}
                    {Boolean('badge' in subtab && subtab.badge && subtab.badge > 0) && (
                      <span className="rounded-full bg-rose-500 px-1.5 py-0.2 text-[9px] font-black text-white shadow-xs">
                        {subtab.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-2 text-[11px] font-bold text-slate-500">
              <Calendar className="h-3.5 w-3.5 text-slate-400" /> Period
              <span className="rounded-lg bg-slate-900 px-2 py-0.5 font-black text-white">
                {format(new Date(year, month - 1), 'MMM yyyy')}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* STAGE WORKSPACE CONTENT */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsContent value="biometric-upload" className="m-0 focus-visible:ring-0">
          <BiometricUploadCard view="devices" month={month} year={year} onPeriodChange={handleAttendancePeriodChange} />
        </TabsContent>
        <TabsContent value="institutional-holidays" className="m-0 focus-visible:ring-0 animate-in fade-in-50 slide-in-from-bottom-2 duration-300">
          <BiometricUploadCard view="holidays" month={month} year={year} onPeriodChange={handleAttendancePeriodChange} />
        </TabsContent>
        <TabsContent value="attendance-rules" className="m-0 focus-visible:ring-0 animate-in fade-in-50 slide-in-from-bottom-2 duration-300">
          <BiometricUploadCard view="rules" month={month} year={year} onPeriodChange={handleAttendancePeriodChange} />
        </TabsContent>
        <TabsContent value="shift-management" className="mt-0">
          <div className="space-y-5">
            <div className="rounded-2xl border border-emerald-200 bg-gradient-to-r from-indigo-50 via-white to-emerald-50 p-4">
              <h2 className="flex items-center gap-2 text-base font-black text-slate-900">
                <Clock className="h-5 w-5 text-emerald-700" /> Shift Management
              </h2>
              <p className="mt-1 text-xs font-medium text-slate-600">
                Create and manage staff shifts, define working hours and assign shifts to employees for attendance tracking.
              </p>
            </div>
            <Tabs defaultValue="manage-shifts" className="w-full space-y-4">
              <TabsList className="flex h-auto flex-wrap justify-start gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-2">
                <TabsTrigger value="manage-shifts" className="gap-2 rounded-xl px-4 py-2 text-xs font-black text-slate-700 data-[state=active]:bg-white data-[state=active]:text-emerald-800 data-[state=active]:shadow-sm">
                  <Clock className="h-4 w-4" /> Manage Shifts
                </TabsTrigger>
                <TabsTrigger value="assign-shifts" className="gap-2 rounded-xl px-4 py-2 text-xs font-black text-slate-700 data-[state=active]:bg-white data-[state=active]:text-emerald-800 data-[state=active]:shadow-sm">
                  <UserCheck className="h-4 w-4" /> Assign Shifts
                </TabsTrigger>
              </TabsList>
              <TabsContent value="manage-shifts" className="mt-0">
                <ShiftsTab />
              </TabsContent>
              <TabsContent value="assign-shifts" className="mt-0">
                <ApplyShiftsTab />
              </TabsContent>
            </Tabs>
          </div>
        </TabsContent>
        <TabsContent value="unmapped-mapping" className="m-0 focus-visible:ring-0"><UnmappedBiometricTab /></TabsContent>
        <TabsContent value="live-logs" className="m-0 focus-visible:ring-0"><LiveLogsTab /></TabsContent>
        <TabsContent value="detailed-report" className="m-0 focus-visible:ring-0"><DetailedAttendanceReport activeTabMonth={month} activeTabYear={year} /></TabsContent>

        
        {/* DEDICATED PROFESSIONAL SLIDE PRESENTATION FOR LEAVE MANAGEMENT */}
        <TabsContent value="leave-desk" className="m-0 focus-visible:ring-0 animate-in fade-in-50 slide-in-from-right-4 duration-300">
          <div className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-black uppercase tracking-wider text-slate-500">
                Attendance Desk › Leave Management Desk
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setActiveTab('detailed-report')}
                className="h-8 rounded-xl font-bold text-xs gap-1.5"
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Return to Attendance Matrix
              </Button>
            </div>
            <LeaveHubClient />
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
