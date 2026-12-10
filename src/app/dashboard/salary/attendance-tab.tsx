'use client';

import * as React from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import IndividualAttendanceTab from './individual-attendance-tab';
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
import { buildCalcInputFingerprint, resolveServiceWindow } from '@/lib/payroll/payroll-policy';
import { writeBatch, doc, setDoc, getDoc, collection, query, where, getDocs, deleteDoc, runTransaction, updateDoc, addDoc, onSnapshot, orderBy, limit } from 'firebase/firestore';
import { isGenuineUid } from '@/lib/user-identity-resolver';
import { v4 as uuidv4 } from 'uuid';
import { cn } from '@/lib/utils';
import * as XLSX from 'xlsx';
import { AttendanceSpreadsheetDialog } from '@/components/salary/attendance-spreadsheet-dialog';
import { BiometricSqlConsole } from '@/components/super-admin/biometric-sql-console';
import { UnifiedBiometricSetupHub } from '@/components/salary/unified-biometric-setup-hub';
import { AttendanceSettingsPanel } from '@/components/salary/attendance-settings-panel';
import ShiftsTab from './shifts-tab';
import ApplyShiftsTab from './apply-shifts-tab';
import { LeaveHubClient } from '@/app/dashboard/leaves/leave-hub-client';
import { Cpu, SlidersHorizontal as SettingsIcon } from 'lucide-react';
import { getEmployeeServiceEndDate } from '@/lib/employee-service-dates';

async function getBiometricAuthHeaders(
  user: { getIdToken: () => Promise<string> } | null,
  includeJson = false
): Promise<Record<string, string>> {
  if (!user) throw new Error('Sign in again to view or manage biometric data.');
  return {
    ...(includeJson ? { 'Content-Type': 'application/json' } : {}),
    Authorization: `Bearer ${await user.getIdToken()}`,
  };
}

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
      if (s.month === month && s.year === year && s.isLocked && s.employeeId && !manuallyUnlockedIdsRef.current.has(s.employeeId)) {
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

  // Biometric Webhook & SQL Settings State
  const [biometricApiOpen, setBiometricApiOpen] = React.useState(false);
  const [directLanPullAvailable, setDirectLanPullAvailable] = React.useState(false);
  const [localIp, setLocalIp] = React.useState('');
  const [localPort, setLocalPort] = React.useState('4370');
  const [mysqlHost, setMysqlHost] = React.useState('');
  const [mysqlUser, setMysqlUser] = React.useState('');
  const [mysqlPassword, setMysqlPassword] = React.useState('');
  const [mysqlDatabase, setMysqlDatabase] = React.useState('');
  const [mysqlPort, setMysqlPort] = React.useState('3306');
  const [mysqlTable, setMysqlTable] = React.useState('AttendanceLogs');
  const [colBiometricId, setColBiometricId] = React.useState('EmployeeCode');
  const [colStaffName, setColStaffName] = React.useState('EmployeeName');
  const [colLogDate, setColLogDate] = React.useState('LogDate');
  const [colLogTime, setColLogTime] = React.useState('LogTime');
  const [colDirection, setColDirection] = React.useState('Direction');
  const [colDeviceNo, setColDeviceNo] = React.useState('DeviceId');
  const [isSavingLocal, setIsSavingLocal] = React.useState(false);
  const [isTestingLocal, setIsTestingLocal] = React.useState(false);
  const [apiKey, setApiKey] = React.useState<any>(null);
  const [isGeneratingKey, setIsGeneratingKey] = React.useState(false);
  const [isTestingKey, setIsTestingKey] = React.useState(false);

  // Live Pull Date Range State
  const today = new Date();
  const [liveStartDate, setLiveStartDate] = React.useState<string>(
    `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-01`
  );
  const [liveEndDate, setLiveEndDate] = React.useState<string>(
    `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate().toString().padStart(2, '0')}`
  );
  const [isLivePulling, setIsLivePulling] = React.useState<boolean>(false);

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
  const [spreadsheetDialogOpen, setSpreadsheetDialogOpen] = React.useState<boolean>(false);

  // Attendance Inline Correction Handlers for Audit
  const handleToggleAuditDayStatus = (empId: string, day: number) => {
    if (!parseResult) return;
    const cycle: Record<string, 'P' | 'HD' | 'OD' | 'WO' | 'H' | 'A' | 'LWP'> = {
      P: 'HD',
      HD: 'OD',
      OD: 'WO',
      WO: 'H',
      H: 'A',
      A: 'LWP',
      LWP: 'P',
      CL: 'P',
      ML: 'P',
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
      let sunCount = 0;
      let holCount = 0;
      let absCount = 0;
      let lwpCount = 0;

      for (let d = 1; d <= s.totalDays; d++) {
        const st = newDailyStatus[d]?.status || 'A';
        if (st === 'P') pCount++;
        else if (st === 'HD') hdCount++;
        else if (st === 'OD') odCount++;
        else if (st === 'WO') sunCount++;
        else if (st === 'H') holCount++;
        else if (st === 'LWP') lwpCount++;
        else if (st === 'A') absCount++;
      }

      const netLwp = lwpCount + absCount;
      const payable = Math.max(0, pCount + (hdCount * 0.5) + odCount + sunCount + holCount - (s.breakDays || 0) - netLwp);
      const baseAmt = Number(s.employee.amount) || 0;
      const prorated = s.employee.calculationSource === 'Daily Wage' 
        ? Math.round(baseAmt * payable) 
        : (s.totalDays > 0 ? Math.round((baseAmt / s.totalDays) * payable) : 0);

      return {
        ...s,
        presentDays: pCount,
        halfDays: hdCount,
        onDutyDays: odCount,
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

    // Persist this employee's recalculated payable days and draft salary immediately.
    const changedSummary = updatedSummaries.find((summary) => summary.employee.id === empId);
    const existingPayroll = (salaries || []).find((salary) => salary.employeeId === empId && salary.month === month && salary.year === year);
    const protectedStatuses = ['approved', 'paid', 'finalized'];
    if (changedSummary && !existingPayroll?.isLocked && !protectedStatuses.includes(String(existingPayroll?.status || '').toLowerCase())) {
      void handleUpdateSingleStaff(changedSummary);
    }
  };

  const handleUpdateAuditBreakDays = (empId: string, val: number) => {
    if (!parseResult) return;
    const breakD = Math.max(0, val);
    const updatedSummaries = parseResult.summaries.map(s => {
      if (s.employee.id !== empId) return s;
      const payable = Math.max(0, s.presentDays + (s.halfDays * 0.5) + s.onDutyDays + s.sundaysOff + s.holidaysOff - breakD - s.lwp);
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

    // Break-day edits also recalculate and persist payable days and salary immediately.
    const changedSummary = updatedSummaries.find((summary) => summary.employee.id === empId);
    const existingPayroll = (salaries || []).find((salary) => salary.employeeId === empId && salary.month === month && salary.year === year);
    const protectedStatuses = ['approved', 'paid', 'finalized'];
    if (changedSummary && !existingPayroll?.isLocked && !protectedStatuses.includes(String(existingPayroll?.status || '').toLowerCase())) {
      void handleUpdateSingleStaff(changedSummary);
    }
  };

  // Reconstruct biometric punch records from audit day matrix
  const buildBiometricRecordsForSummary = React.useCallback((summary: EmployeeAttendanceSummary) => {
    const records: BiometricRecord[] = [];
    for (let d = 1; d <= summary.totalDays; d++) {
      const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const stObj = summary.dailyStatus[d];
      const st = stObj?.status || 'A';
      const inTime = stObj?.inTime || (st === 'P' || st === 'HD' ? '09:00' : '00:00');
      const outTime = stObj?.outTime || (st === 'P' ? '17:00' : st === 'HD' ? '13:00' : '00:00');

      records.push({
        employeeId: summary.employee.id,
        name: summary.employee.name,
        date: dateStr,
        inTime,
        outTime,
        status: st,
        isHalfDay: st === 'HD',
        isOnDuty: st === 'OD',
        remarks: stObj?.remarks || `Audit sync (${st})`,
      });
    }
    return records;
  }, [month, year]);

  // Compute draft salary document with structure formulas for an employee summary
  const computeDraftSalaryFromSummary = React.useCallback((summary: EmployeeAttendanceSummary, branchId: string) => {
    const empId = summary.employee.id;
    const existingSalary = (salaries || []).find(
      (s) => s.employeeId === empId && s.month === month && s.year === year
    );
    const sid = existingSalary ? existingSalary.id : uuidv4();

    const empStructure = summary.employee.salaryStructureId
      ? (salaryStructures || []).find((s) => s.id === summary.employee.salaryStructureId)
      : null;

    const payableDays = summary.payableDays;
    const proratedBasic = summary.proratedBasic;
    const totalDays = summary.totalDays;

    let salaryEarnings = existingSalary?.earnings || [];
    let salaryDeductions = existingSalary?.deductions || [];
    let epfVal = existingSalary?.epfDeduction || 0;
    let esiVal = existingSalary?.esiDeduction || 0;
    let otherDedVal = existingSalary?.otherDeductions || 0;
    let grossSalary = existingSalary?.grossSalary || proratedBasic;
    let netSalary = existingSalary?.netSalary || proratedBasic;

    if (empStructure) {
      let totalEarningsSum = 0;
      const newEarnings: any[] = [];
      (empStructure.earnings || []).forEach((e) => {
        let amt = 0;
        if (e.calculationType === 'Percentage') {
          amt = Math.round((proratedBasic * (Number(e.value) || 0)) / 100);
        } else {
          amt = (e as any).isAttendanceBased && totalDays > 0
            ? Math.round(((Number(e.value) || 0) / totalDays) * payableDays)
            : (Number(e.value) || 0);
        }
        newEarnings.push({ name: e.name, value: amt, isApplicable: amt > 0 });
        totalEarningsSum += amt;
      });

      grossSalary = proratedBasic + totalEarningsSum;

      let totalDedSum = 0;
      const newDeductions: any[] = [];
      (empStructure.deductions || []).forEach((d) => {
        let amt = 0;
        if (d.name.toLowerCase().includes('epf')) {
          amt = proratedBasic > 0 ? (proratedBasic >= 15000 ? 3600 : Math.round(Math.min(proratedBasic, 15000) * 0.24)) : 0;
          epfVal = amt;
        } else if (d.name.toLowerCase().includes('esi')) {
          amt = proratedBasic <= 21000 ? Math.round(proratedBasic * 0.0075) : 0;
          esiVal = amt;
        } else if (d.calculationType === 'Percentage') {
          amt = Math.round((proratedBasic * (Number(d.value) || 0)) / 100);
        } else {
          amt = Number(d.value) || 0;
        }
        newDeductions.push({ name: d.name, value: amt, isApplicable: amt > 0 });
        totalDedSum += amt;
      });

      salaryEarnings = newEarnings;
      salaryDeductions = newDeductions;
      otherDedVal = Math.max(0, totalDedSum - epfVal - esiVal);
      netSalary = Math.max(0, grossSalary - totalDedSum);
    } else if (!existingSalary) {
      grossSalary = proratedBasic;
      netSalary = proratedBasic;
    } else {
      const totalDed = (existingSalary.deductions || []).reduce((sum, d: any) => sum + (Number(d.value) || 0), 0);
      grossSalary = proratedBasic + (existingSalary.earnings || []).reduce((sum, e: any) => sum + (Number(e.value) || 0), 0);
      netSalary = Math.max(0, grossSalary - totalDed);
    }

    const savedAt = new Date().toISOString();
    const serviceWindow = resolveServiceWindow(summary.employee, year, month);
    const calcInputFingerprint = buildCalcInputFingerprint({
      employeeId: empId,
      month,
      year,
      amount: summary.employee.amount,
      calculationSource: summary.employee.calculationSource,
      salaryStructureId: summary.employee.salaryStructureId,
      structure: empStructure,
      totalDays,
      cl: summary.casualLeaves || 0,
      ml: summary.medicalLeaves || 0,
      lwp: summary.lwp || 0,
      breakDays: summary.breakDays || 0,
      od: 0,
      hd: 0,
      attendanceSavedAt: savedAt,
      payrollDate: `${year}-${String(month).padStart(2, '0')}-01`,
    });

    const draftSalary: Partial<Salary> = {
      id: sid,
      employeeId: empId,
      branchId,
      month,
      year,
      totalDays,
      payableDays,
      breakDays: summary.breakDays || 0,
      lwp: summary.lwp || 0,
      cl: summary.casualLeaves || 0,
      ml: summary.medicalLeaves || 0,
      baseAmount: Number(summary.employee.amount) || 0,
      basicSalary: proratedBasic,
      grossSalary,
      epfDeduction: epfVal,
      esiDeduction: esiVal,
      otherDeductions: otherDedVal,
      netSalary,
      earnings: salaryEarnings as any,
      deductions: salaryDeductions as any,
      status: existingSalary?.status || 'draft',
      createdBy: existingSalary?.createdBy || currentUser?.uid || 'system',
      isLocked: true,
      attendanceSavedAt: savedAt,
      attendanceVerificationStatus: 'verified',
      attendanceVerifiedAt: savedAt,
      attendanceVerifiedBy: currentUser?.uid || '',
      calcInputFingerprint,
      exemptDays: serviceWindow.exemptDays,
      description: `Institutional Attendance Audit (${payableDays}/${totalDays} days, ₹${netSalary.toLocaleString('en-IN')})`,
    };

    return { sid, draftSalary };
  }, [salaries, salaryStructures, month, year, currentUser]);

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

      // 2. Compute and save Draft Salary to Firestore `salaries`
      const { sid, draftSalary } = computeDraftSalaryFromSummary(summary, branchId);
      await setDoc(doc(firestore, 'salaries', sid), draftSalary, { merge: true });

      manuallyUnlockedIdsRef.current.delete(empId);
      localLockedIdsRef.current.add(empId);
      setSavedEmpIds((prev) => new Set(prev).add(empId));
      setLockedEmpIds((prev) => new Set(prev).add(empId));

      toast({
        title: 'Attendance & Salary Updated 🟢',
        description: `Saved and locked attendance & draft salary for ${summary.employee.name} (${summary.payableDays}/${summary.totalDays} payable days, ₹${(draftSalary.netSalary || 0).toLocaleString('en-IN')}).`,
      });
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Update Failed',
        description: err.message || 'Could not update employee attendance.',
      });
    } finally {
      setIsUpdatingSingleEmp(null);
    }
  };

  const handleUnlockSingleStaff = async (empId: string, empName: string) => {
    const existingSalary = salaries.find(
      (s) => s.employeeId === empId && s.month === month && s.year === year
    );
    if (existingSalary?.status === 'approved') {
      toast({
        variant: 'destructive',
        title: 'Salary Already Approved',
        description: 'Approved salary records cannot be unlocked from the Attendance Matrix.',
      });
      return;
    }
    try {
      if (firestore && existingSalary?.id) {
        await setDoc(doc(firestore, 'salaries', existingSalary.id), { isLocked: false, attendanceVerificationStatus: 'unverified' }, { merge: true });
      }
      localLockedIdsRef.current.delete(empId);
      manuallyUnlockedIdsRef.current.add(empId);
      setLockedEmpIds((prev) => {
        const next = new Set(prev);
        next.delete(empId);
        return next;
      });
      setSavedEmpIds((prev) => {
        const next = new Set(prev);
        next.delete(empId);
        return next;
      });
      toast({
        title: 'Attendance Unlocked',
        description: `${empName} is unlocked for attendance editing.`,
      });
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Unlock Failed',
        description: err?.message || 'Could not unlock attendance record.',
      });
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
          }
          const limits = json?.data?.timeLimits;
          if (limits && isMounted && typeof limits.enforceTimeLimits === 'boolean') {
            setEnforceTimeLimits(limits.enforceTimeLimits);
            if (limits.maxInTime) setMaxInTime(limits.maxInTime);
            if (limits.halfDayInTimeCutoff) setHalfDayInTimeCutoff(limits.halfDayInTimeCutoff);
            if (limits.minOutTime) setMinOutTime(limits.minOutTime);
            if (limits.minFullDayHours !== undefined) setMinFullDayHours(Number(limits.minFullDayHours));
            if (limits.minHalfDayHours !== undefined) setMinHalfDayHours(Number(limits.minHalfDayHours));
            return;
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
        } catch (dbErr: any) {
          console.warn('Firestore time limits notice:', dbErr?.message);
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
    } catch (e: any) {
      toast({
        variant: 'destructive',
        title: 'Save Warning',
        description: e.message || 'Saved to browser cache.',
      });
    } finally {
      setIsSavingTimeLimits(false);
    }
  };

  // Load API Key for Biometric Webhook
  React.useEffect(() => {
    if (!currentBranchId || !db || !biometricApiOpen) return;
    
    let isMounted = true;
    
    // Retrieve only key metadata; the raw key is returned once at creation.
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
          setApiKey(active ? { ...active, key: '' } : null);
        }
      } catch (err) {
        console.error('Failed to fetch biometric key status:', err);
        if (isMounted) setApiKey(null);
      }
    };
    
    fetchApiKey();

    // Synchronize live pull date range with selected month/year
    const daysInMonth = new Date(year, month, 0).getDate();
    const mStr = String(month).padStart(2, '0');
    setLiveStartDate(`${year}-${mStr}-01`);
    setLiveEndDate(`${year}-${mStr}-${String(daysInMonth).padStart(2, '0')}`);

    // Fetch SQL & Hardware Config from sql-webhook API (branch-aware)
    const branchParam = currentBranchId ? `?branchId=${encodeURIComponent(currentBranchId)}` : '';
    const loadSqlConfig = async () => {
      try {
        const response = await fetch(`/api/biometric/sql-webhook${branchParam}`, {
          headers: await getBiometricAuthHeaders(currentUser),
          cache: 'no-store',
        });
        if (!response.ok) throw new Error('Could not load biometric SQL settings.');
        const res = await response.json();
        if (!isMounted || !res) return;
      if (res.success && res.sqlConfig) {
        if (res.sqlConfig.host) setMysqlHost(res.sqlConfig.host);
        if (res.sqlConfig.port) setMysqlPort(String(res.sqlConfig.port));
        if (res.sqlConfig.user) setMysqlUser(res.sqlConfig.user);
        if (res.sqlConfig.database) setMysqlDatabase(res.sqlConfig.database);
        if (res.sqlConfig.table) setMysqlTable(res.sqlConfig.table);
        if (res.sqlConfig.machineIp) setLocalIp(res.sqlConfig.machineIp);
        if (res.sqlConfig.machinePort) setLocalPort(String(res.sqlConfig.machinePort));
        if (res.sqlConfig.columnMapping) {
          if (res.sqlConfig.columnMapping.biometricId) setColBiometricId(res.sqlConfig.columnMapping.biometricId);
          if (res.sqlConfig.columnMapping.staffName) setColStaffName(res.sqlConfig.columnMapping.staffName);
          if (res.sqlConfig.columnMapping.logDate) setColLogDate(res.sqlConfig.columnMapping.logDate);
          if (res.sqlConfig.columnMapping.logTime) setColLogTime(res.sqlConfig.columnMapping.logTime);
          if (res.sqlConfig.columnMapping.direction) setColDirection(res.sqlConfig.columnMapping.direction);
          if (res.sqlConfig.columnMapping.deviceNo) setColDeviceNo(res.sqlConfig.columnMapping.deviceNo);
        }
      }
      } catch (error) {
        console.error('Failed to load biometric SQL settings:', error);
      }
    };
    void loadSqlConfig();

    return () => {
      isMounted = false;
    };
  }, [currentBranchId, currentUser, db, biometricApiOpen, month, year]);

  const saveLocalConfig = async () => {
    setIsSavingLocal(true);
    try {
      const res = await fetch('/api/biometric/sql-webhook', {
        method: 'POST',
        headers: await getBiometricAuthHeaders(currentUser, true),
        body: JSON.stringify({
          action: 'save_sql_config',
          branchId: currentBranchId,
          host: mysqlHost,
          port: parseInt(mysqlPort) || 3306,
          user: mysqlUser,
          password: mysqlPassword,
          database: mysqlDatabase,
          table: mysqlTable || 'AttendanceLogs',
          machineIp: localIp,
          machinePort: parseInt(localPort) || 4370,
          columnMapping: {
            biometricId: colBiometricId,
            staffName: colStaffName,
            logDate: colLogDate,
            logTime: colLogTime,
            direction: colDirection,
            deviceNo: colDeviceNo,
          },
        }),
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error(`Server returned status ${res.status}. Please check network or biometric service.`);
      }
      const data = await res.json();
      if (data && data.success) {
        toast({ title: 'Configuration Saved 🟢', description: `Hardware, SQL database & column mappings updated for ${currentBranchId || 'all branches'}.` });
      } else {
        throw new Error(data?.error || 'Failed to save configuration');
      }
    } catch(e:any) {
      toast({ variant: 'destructive', title: 'Error', description: e.message });
    } finally {
      setIsSavingLocal(false);
    }
  };

  const testLocalConnection = async (type: 'tcp'|'mysql') => {
    setIsTestingLocal(true);
    try {
      if (type === 'mysql') {
        const res = await fetch('/api/biometric/sql-webhook', {
          method: 'POST',
          headers: await getBiometricAuthHeaders(currentUser, true),
          body: JSON.stringify({
            action: 'test_sql_connection',
            branchId: currentBranchId,
            host: mysqlHost,
            port: parseInt(mysqlPort),
            user: mysqlUser,
            password: mysqlPassword,
            database: mysqlDatabase,
            table: mysqlTable || 'AttendanceLogs',
          }),
        });
        const contentType = res.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) {
          throw new Error(`Server returned status ${res.status}. Endpoint unreachable.`);
        }
        const data = await res.json();
        if (data && data.success) {
          toast({ title: 'SQL Connection Verified 🟢', description: data.message });
        } else {
          toast({ variant: 'destructive', title: 'Connection Failed', description: data?.error || 'Connection failed' });
        }
      } else {
        const res = await fetch('/api/biometric/test', {
          method: 'POST',
          headers: await getBiometricAuthHeaders(currentUser, true),
          body: JSON.stringify({
            type: 'tcp',
            branchId: currentBranchId,
            ip: localIp,
            port: parseInt(localPort),
          }),
        });
        const contentType = res.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) {
          throw new Error(`Server returned status ${res.status}. Test endpoint unreachable.`);
        }
        const data = await res.json();
        if (data && data.success) {
          toast({ title: 'Device Ping Successful 🟢', description: data.message });
        } else {
          toast({ variant: 'destructive', title: 'Ping Failed', description: data?.error || 'Ping failed' });
        }
      }
    } catch (e:any) {
      toast({ variant: 'destructive', title: 'Error', description: e.message });
    } finally {
      setIsTestingLocal(false);
    }
  };

  // ⚡ Live Biometric Pull & Auto-Generate Attendance Sheet
  const handleLiveBiometricPull = async () => {
    if (!currentBranchId) {
      toast({ variant: 'destructive', title: 'Branch Required', description: 'Please select a branch to pull biometric data.' });
      return;
    }
    setIsLivePulling(true);
    try {
      const res = await fetch('/api/biometric/sql-webhook', {
        method: 'POST',
        headers: await getBiometricAuthHeaders(currentUser, true),
        body: JSON.stringify({
          action: 'live_pull_universal',
          sourceMode: 'all',
          startDate: liveStartDate,
          endDate: liveEndDate,
          table: mysqlTable || 'AttendanceLogs',
          branchId: currentBranchId,
        }),
      });

      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error(`Server returned status ${res.status}. Please check endpoint configuration.`);
      }

      const data = await res.json();
      if (!data || !data.success) {
        throw new Error(data?.error || 'Failed to pull live biometric punches.');
      }

      const rawPunches = data.punches || [];
      if (rawPunches.length === 0) {
        toast({
          variant: 'destructive',
          title: 'No Punches Found',
          description: `No biometric punches found between ${liveStartDate} and ${liveEndDate} across the configured attendance sources.`,
        });
        return;
      }

      const holidayDates = (holidays?.holidayItems || []).map((h) => h.date);
      const options: AttendanceParseOptions = {
        month,
        year,
        holidays: holidayDates,
        employees,
        shifts,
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
        },
      };

      const punchItems = rawPunches.map((p: any) => ({
        employeeId: p.employeeId || p.employeeCode || p.biometricId || p.userId || p.badgeNumber,
        name: p.matchedStaffName || p.staffName || p.name,
        date: p.logDate,
        time: p.logTime,
        punchType: p.direction || 'IN',
      }));

      const records = aggregatePunchesIntoRecords(punchItems, employees, options);
      const evalResult = evaluateAttendanceRules(records, options);

      if (evalResult.unmatchedRecords && evalResult.unmatchedRecords.length > 0) {
        const unmatchedMap = new Map<string, string>();
        evalResult.unmatchedRecords.forEach((r: any) => {
          if (!unmatchedMap.has(r.employeeId)) {
            unmatchedMap.set(r.employeeId, r.name || `Unknown ID: ${r.employeeId}`);
          }
        });
        setUnmatchedProfiles(Array.from(unmatchedMap.entries()).map(([id, name]) => ({ id, name })));
      }

      setParseResult({
        records,
        summaries: evalResult.summaries,
        unmatchedRecords: evalResult.unmatchedRecords,
        totalPunches: rawPunches.length,
        fileType: 'machine_log',
        stats: evalResult.stats,
      });

      // Synchronize reconstructed biometric attendance records immediately to biometricData
      try {
        const liveRecords: BiometricRecord[] = [];
        evalResult.summaries.forEach((summary) => {
          liveRecords.push(...buildBiometricRecordsForSummary(summary));
        });
        if (liveRecords.length > 0) {
          if (typeof window !== 'undefined') {
            try {
              localStorage.setItem('sgpc_latest_attendance_records', JSON.stringify(liveRecords));
              localStorage.setItem('sgpc_biometric_data_latest', JSON.stringify(liveRecords));
            } catch (_) {}
          }
          const targetBranch = branchRootId || currentUserProfile?.branchId || currentUser?.uid;
          await saveBiometricData(liveRecords, targetBranch);
        }
      } catch (_) {}

      setConfirmOpen(true);

      toast({
        title: 'Live Attendance Sheet Compiled 🟢',
        description: `Loaded ${rawPunches.length} punches from all available biometric sources. Generated attendance matrix for ${evalResult.summaries.length} staff members.`,
      });

      if (data.unmappedCount > 0) {
        toast({
          title: `${data.unmappedCount} Unmapped Biometric IDs Detected`,
          description: 'Unmapped punch records detected. Switch to the Unmapped Biometric Data tab to link them to employees.',
        });
      }
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Live Pull Failed',
        description: err.message,
      });
    } finally {
      setIsLivePulling(false);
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
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Error', description: `Failed to generate API Key: ${error.message || error}` });
    } finally {
      setIsGeneratingKey(false);
    }
  };

  const runLiveTest = async () => {
    if (!currentBranchId) return;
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
                toast({ title: 'Setup authorization verified', description: data.message || 'Biometric management access is valid.' });
            } else {
                toast({ variant: 'destructive', title: 'Test Failed', description: data.error || 'The test request failed.' });
            }
        } else {
            toast({ variant: 'destructive', title: 'Test Failed', description: `Server returned HTTP ${res.status}` });
        }
    } catch (error: any) {
        toast({ variant: 'destructive', title: 'Test Error', description: error?.message || String(error) });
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
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Sync Failed', description: e.message });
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
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Sync Failed', description: e.message });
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
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Calendar Sync Failed', description: e.message });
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
    } catch (e: any) {
      toast({ variant: 'destructive', title: "Sync Failure", description: e.message });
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
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: "Processing Failed",
        description: err.message || "Failed to parse the attendance document.",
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

    } catch (e: any) {
      toast({ variant: 'destructive', title: "Mapping Failed", description: e.message });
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

      // 2. Batch commit Draft Salaries to Firestore `salaries`
      const batch = writeBatch(firestore);

      parseResult.summaries.forEach((summary) => {
        const { sid, draftSalary } = computeDraftSalaryFromSummary(summary, branchId);
        const docRef = doc(firestore, 'salaries', sid);
        batch.set(docRef, draftSalary, { merge: true });
      });

      await batch.commit();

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
        title: "Audit Sync Complete 🟢",
        description: `Successfully synchronized & locked attendance & draft salaries for all ${parseResult.summaries.length} staff members.`,
      });

      setConfirmOpen(false);
      setParseResult(null);
      setFile(null);
    } catch (e: any) {
      toast({
        variant: 'destructive',
        title: "Sync Failed",
        description: e.message || "Failed to commit attendance changes to the database.",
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
            <DialogTitle className="text-2xl font-black">Biometric & SQL Integration</DialogTitle>
            <DialogDescription className="text-slate-300">
              Configure the cloud webhook, server-reachable MySQL tables, or TCP/IP devices when this app is self-hosted on their network.
            </DialogDescription>
          </DialogHeader>

          <Tabs defaultValue="mysql" className="w-full flex-1 flex flex-col min-h-0 overflow-hidden">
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
                <TabsTrigger value="mysql" className="rounded-none border-b-2 border-transparent data-[state=active]:border-emerald-600 data-[state=active]:bg-transparent px-2 pb-3 font-black uppercase text-[10px] tracking-widest">
                  MySQL & SQL Table
                </TabsTrigger>
                <TabsTrigger value="advanced-sql" className="rounded-none border-b-2 border-transparent data-[state=active]:border-cyan-600 data-[state=active]:bg-transparent px-2 pb-3 font-black uppercase text-[10px] tracking-widest text-cyan-800 flex items-center gap-1.5">
                  <Database className="h-3.5 w-3.5 text-cyan-600" /> Advanced SQL Console & Multi-Branch
                </TabsTrigger>
              </TabsList>
            </div>

            <div className="p-8 max-h-[60vh] overflow-y-auto">
              {/* Webhook Tab */}
              <TabsContent value="webhook" className="space-y-6 mt-0">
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
                        {!apiKey.key && <p className="text-xs text-muted-foreground">The existing key is not retrievable. Regenerate only when you can update the terminal or webhook using the new key.</p>}
                        <Button onClick={generateApiKey} disabled={isGeneratingKey} variant="outline" className="w-full">
                          {isGeneratingKey ? 'Regenerating...' : 'Regenerate API Key'}
                        </Button>
                        <Button onClick={runLiveTest} disabled={isTestingKey} className="w-full bg-slate-900 text-white hover:bg-slate-800">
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
                    <Button onClick={() => testLocalConnection('tcp')} disabled={isTestingLocal} variant="outline" className="flex-1 h-11 font-black">
                      {isTestingLocal ? 'Testing...' : 'Test IP Ping'}
                    </Button>
                  </div>
                </div>
              </TabsContent>}

              {/* MySQL Tab with Table Name & Column Mapping */}
              <TabsContent value="mysql" className="space-y-6 mt-0">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <Label className="text-xs font-black uppercase text-slate-500">MySQL Host</Label>
                    <Input value={mysqlHost} onChange={e=>setMysqlHost(e.target.value)} placeholder="localhost" className="bg-slate-50" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs font-black uppercase text-slate-500">Port (Default: 3306)</Label>
                    <Input value={mysqlPort} onChange={e=>setMysqlPort(e.target.value)} placeholder="3306" className="bg-slate-50" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs font-black uppercase text-slate-500">Database Name</Label>
                    <Input value={mysqlDatabase} onChange={e=>setMysqlDatabase(e.target.value)} placeholder="attendance_db" className="bg-slate-50" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs font-black uppercase text-slate-500">Table Name</Label>
                    <Input value={mysqlTable} onChange={e=>setMysqlTable(e.target.value)} placeholder="AttendanceLogs" className="bg-slate-50 font-bold text-emerald-800" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs font-black uppercase text-slate-500">Username</Label>
                    <Input value={mysqlUser} onChange={e=>setMysqlUser(e.target.value)} placeholder="root" className="bg-slate-50" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs font-black uppercase text-slate-500">Password</Label>
                    <Input type="password" value={mysqlPassword} onChange={e=>setMysqlPassword(e.target.value)} placeholder="Leave blank if unchanged" className="bg-slate-50" />
                  </div>
                </div>

                {/* Column Mapping Section */}
                <div className="pt-2 border-t">
                  <Label className="text-xs font-black uppercase text-slate-600 block mb-2">Required Column Mapping</Label>
                  <div className="grid grid-cols-3 gap-2.5 text-xs">
                    <div className="space-y-1">
                      <span className="text-[10px] text-muted-foreground block">Employee ID Column</span>
                      <Input value={colBiometricId} onChange={e=>setColBiometricId(e.target.value)} className="h-8 text-xs font-mono bg-slate-50" />
                    </div>
                    <div className="space-y-1">
                      <span className="text-[10px] text-muted-foreground block">Staff Name Column</span>
                      <Input value={colStaffName} onChange={e=>setColStaffName(e.target.value)} className="h-8 text-xs font-mono bg-slate-50" />
                    </div>
                    <div className="space-y-1">
                      <span className="text-[10px] text-muted-foreground block">Log Date Column</span>
                      <Input value={colLogDate} onChange={e=>setColLogDate(e.target.value)} className="h-8 text-xs font-mono bg-slate-50" />
                    </div>
                    <div className="space-y-1">
                      <span className="text-[10px] text-muted-foreground block">Log Time Column</span>
                      <Input value={colLogTime} onChange={e=>setColLogTime(e.target.value)} className="h-8 text-xs font-mono bg-slate-50" />
                    </div>
                    <div className="space-y-1">
                      <span className="text-[10px] text-muted-foreground block">Direction Column</span>
                      <Input value={colDirection} onChange={e=>setColDirection(e.target.value)} className="h-8 text-xs font-mono bg-slate-50" />
                    </div>
                    <div className="space-y-1">
                      <span className="text-[10px] text-muted-foreground block">Device ID Column</span>
                      <Input value={colDeviceNo} onChange={e=>setColDeviceNo(e.target.value)} className="h-8 text-xs font-mono bg-slate-50" />
                    </div>
                  </div>
                </div>

                <div className="flex gap-3 pt-2">
                  <Button onClick={saveLocalConfig} disabled={isSavingLocal} className="bg-emerald-600 hover:bg-emerald-700 text-white flex-1 h-11 font-black">
                    {isSavingLocal ? 'Saving...' : 'Save SQL & Columns'}
                  </Button>
                  <Button onClick={() => testLocalConnection('mysql')} disabled={isTestingLocal} variant="outline" className="flex-1 h-11 font-black">
                    {isTestingLocal ? 'Testing...' : 'Test SQL Link'}
                  </Button>
                </div>
              </TabsContent>

              {/* Advanced SQL Console & Multi-Branch Tab */}
              <TabsContent value="advanced-sql" className="space-y-4 mt-0">
                <div className="rounded-2xl overflow-hidden border border-slate-800 bg-slate-950 p-2 shadow-inner">
                  <BiometricSqlConsole />
                </div>
              </TabsContent>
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
                          const isRowLocked = lockedEmpIds.has(emp.id) || Boolean(existingSalaryRow?.isLocked);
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

                                  {isRowLocked && (
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      className="h-7 text-[10px] font-black uppercase rounded-lg gap-1 border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100"
                                      onClick={() => handleUnlockSingleStaff(emp.id, emp.name)}
                                      title={`Unlock ${emp.name} attendance`}
                                    >
                                      <Unlock className="h-3 w-3" />
                                      Unlock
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
                                            title={`Day ${d} (${st?.status || 'A'}) - Click to cycle status (P -> HD -> OD -> WO -> H -> A -> LWP)`}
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
                type="button"
                variant="outline"
                className="rounded-xl font-bold h-11 px-5 border-emerald-300 text-emerald-800 hover:bg-emerald-50 gap-2 shadow-xs"
                onClick={() => setSpreadsheetDialogOpen(true)}
              >
                <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                Open In-App Spreadsheet
              </Button>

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

      {/* In-App Spreadsheet & Google Sheets Dialog */}
      <AttendanceSpreadsheetDialog
        open={spreadsheetDialogOpen}
        onOpenChange={setSpreadsheetDialogOpen}
        initialMonth={month}
        initialYear={year}
        onPeriodChange={onPeriodChange}
        initialRecords={parseResult?.records}
        onSyncComplete={() => {
          setConfirmOpen(false);
          setParseResult(null);
        }}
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
    } catch (err: any) {
      console.warn('fetchUnmappedData notice:', err.message);
    } finally {
      setIsLoading(false);
    }
  }, [currentBranchId, currentUser, startDate, endDate]);

  React.useEffect(() => {
    fetchUnmappedData();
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
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Mapping Failed',
        description: err.message,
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
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Auto-Match Failed',
        description: err.message,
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
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Unmap Failed', description: err.message });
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
              Resolve and map orphan biometric punch IDs from ZKTeco machines, MySQL/SQL databases, or webhook streams to institution employees. Once mapped, past and incoming punches automatically link to the staff member's attendance sheet.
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
  const { currentBranchId, employees } = useData();
  const firestore = useFirestore();
  const db = firestore;
  const [logs, setLogs] = React.useState<AttendanceLog[]>([]);
  const [loading, setLoading] = React.useState(true);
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
  }, [currentBranchId, db]);

  const handleMapBiometricId = async (logId: string, biometricId: string, employeeId: string) => {
    if (!db || !employeeId) return;
    try {
      const empRef = doc(db, 'employees', employeeId);
      await updateDoc(empRef, { biometricId });

      const logRef = doc(db, 'attendance_logs', logId);
      await updateDoc(logRef, { employeeId });

      toast({ title: 'Mapped Successfully', description: `Assigned Biometric ID ${biometricId} to staff member.` });
      setLogs(logs.map(l => l.id === logId ? { ...l, employeeId } : l));
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Mapping Failed', description: err.message });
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

  return (
    <Card className="border shadow-sm mt-6">
      <CardHeader className="pb-4 border-b space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <CardTitle className="text-lg font-black tracking-tighter">Live Biometric Logs Feed</CardTitle>
              <Badge variant="secondary" className="text-xs font-bold">{displayedLogs.length} / {logs.length}</Badge>
            </div>
            <CardDescription>Real raw punches received from LAN, ADMS &amp; API hardware devices.</CardDescription>
          </div>
          <div className="flex items-center gap-2">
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
            <Button variant="outline" size="sm" onClick={() => window.location.reload()}>Refresh Feed</Button>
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
  const pendingLeavesCount = React.useMemo(() => (leaveRequests || []).filter(r => r.status === 'Pending' || r.status === 'HR_Verified').length, [leaveRequests]);
  const [unmappedBadgeCount, setUnmappedBadgeCount] = React.useState<number>(0);
  const [activeTab, setActiveTab] = React.useState<string>("biometric-upload");
  const [isDesktopRuntime, setIsDesktopRuntime] = React.useState<boolean>(false);

  React.useEffect(() => {
    setIsDesktopRuntime(typeof window !== 'undefined' && Boolean((window as any).electronAPI));
  }, []);
  const today = new Date();
  const [month, setMonth] = React.useState(today.getMonth() + 1);
  const [year, setYear] = React.useState(today.getFullYear());
  const [periodInitialized, setPeriodInitialized] = React.useState(false);

  const handleAttendancePeriodChange = React.useCallback((nextMonth: number, nextYear: number) => {
    setMonth(nextMonth);
    setYear(nextYear);
  }, []);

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
        { id: 'individual-attendance', label: 'Individual Attendance', icon: UserCheck },
        { id: 'spreadsheet', label: 'Spreadsheet Mode', icon: FileSpreadsheet },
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
        <TabsContent value="individual-attendance" className="m-0 focus-visible:ring-0"><IndividualAttendanceTab /></TabsContent>
        <TabsContent value="spreadsheet" className="m-0 focus-visible:ring-0">
          <AttendanceSpreadsheetDialog
            isEmbedded={true}
            initialMonth={month}
            initialYear={year}
            onPeriodChange={handleAttendancePeriodChange}
          />
        </TabsContent>
        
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
