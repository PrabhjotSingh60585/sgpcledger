'use client';

import * as React from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogClose,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';
import { useFirestore } from '@/firebase';
import { buildCalcInputFingerprint, resolveClQuota } from '@/lib/payroll/payroll-policy';
import { writeBatch, doc, setDoc, runTransaction } from 'firebase/firestore';
import * as XLSX from 'xlsx';
import { v4 as uuidv4 } from 'uuid';
import { format } from 'date-fns';
import {
  FileSpreadsheet,
  Download,
  Upload,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Maximize2,
  Minimize2,
  X,
  ExternalLink,
  Sparkles,
  Save,
  Search,
  Filter,
  Eye,
  EyeOff,
  Calculator,
  Building2,
  Layers,
  Check,
  Globe,
  SlidersHorizontal,
  ChevronUp,
  ChevronDown,
  Zap,
  Edit3,
  RotateCcw,
  Settings2,
  Lock,
  Unlock,
  Fingerprint,
  Calendar,
  Clock,
  UserCheck,
  Users,
  ChevronLeft,
  ChevronRight,
  Plus,
  Minus,
  Database,
} from 'lucide-react';
import type { Employee, Salary, SalaryStructure, EarningComponent, DeductionComponent, BiometricRecord } from '@/lib/types';
import { cn } from '@/lib/utils';
import { normalizeName, isNameMatch, matchEmployee } from '@/lib/attendance-parser';
import { getEmployeeServiceEndDate } from '@/lib/employee-service-dates';

function AttendanceSpreadsheetSideRibbon({
  totalRows,
  onScrollToTop,
  onScrollToBottom,
  onJumpToIndex,
}: {
  totalRows: number;
  onScrollToTop: () => void;
  onScrollToBottom: () => void;
  onJumpToIndex: (index: number) => void;
}) {
  const step = totalRows > 60 ? 10 : totalRows > 25 ? 5 : 2;
  const bookmarks: number[] = [];
  for (let i = 1; i <= totalRows; i += step) {
    bookmarks.push(i);
  }
  if (bookmarks.length > 0 && bookmarks[bookmarks.length - 1] !== totalRows && totalRows > 1) {
    bookmarks.push(totalRows);
  }

  return (
    <div
      className="w-12 bg-slate-900 text-white flex flex-col items-center py-2 px-1 select-none shrink-0 shadow-xl border-l border-slate-700 justify-between transition-all z-30"
      title="Staff Row Quick-Scroll Ribbon"
    >
      <button
        type="button"
        onClick={onScrollToTop}
        className="h-7 w-7 rounded-lg bg-slate-800 hover:bg-emerald-400 hover:text-slate-950 flex items-center justify-center transition-colors text-slate-300"
        title="Scroll to Top"
      >
        <ChevronUp className="h-4 w-4" />
      </button>

      {/* Index Jump Ribbon Pills */}
      <div className="flex flex-col gap-1 my-2 overflow-y-auto max-h-[460px] scrollbar-none items-center w-full py-1">
        <span className="text-[8px] font-black uppercase text-slate-400 mb-0.5 tracking-tighter">ROW</span>
        {bookmarks.map((idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => onJumpToIndex(idx - 1)}
            className="w-8 h-5 rounded text-[9px] font-black font-mono bg-slate-800/90 hover:bg-emerald-400 hover:text-slate-950 text-emerald-300 transition-all flex items-center justify-center shadow-xs"
            title={`Jump to Row #${idx}`}
          >
            #{idx}
          </button>
        ))}
      </div>

      <button
        type="button"
        onClick={onScrollToBottom}
        className="h-7 w-7 rounded-lg bg-slate-800 hover:bg-emerald-400 hover:text-slate-950 flex items-center justify-center transition-colors text-slate-300"
        title="Scroll to Bottom"
      >
        <ChevronDown className="h-4 w-4" />
      </button>
    </div>
  );
}

// Helper to convert 0-indexed column index to Excel letter (A, B, ..., Z, AA, AB, ...)
export function getColumnLetter(colIndex: number): string {
  let temp = '';
  let c = colIndex;
  while (c >= 0) {
    temp = String.fromCharCode((c % 26) + 65) + temp;
    c = Math.floor(c / 26) - 1;
  }
  return temp;
}

export type AttendanceStatus = 'P' | 'HD' | 'OD' | 'WO' | 'H' | 'A' | 'CL' | 'ML' | 'LWP';

export interface RowSalaryOverrides {
  payableDays?: number;
  cl?: number;
  baseAmount?: number;
  proratedBasic?: number;
  grossSalary?: number;
  totalDeductions?: number;
  netSalary?: number;
  earnings?: Record<string, number>; // code -> override amount
  deductions?: Record<string, number>; // code -> override amount
  formulas?: Record<string, string>; // code -> custom formula string
}

export interface SalaryFormulaSettings {
  epfDeductionRate: number; // default: 12 (%)
  epfCeilingCap: number; // default: 15000
  employerEpfRate: number; // default: 12 (%)
  esiDeductionRate: number; // default: 0.75 (%)
  esiCeilingCap: number; // default: 21000
  employerEsiRate: number; // default: 3.25 (%)
  dailyWageDivisorMode?: 'calendar-days' | 'working-days' | 'fixed-30';
}

export const defaultFormulaSettings: SalaryFormulaSettings = {
  epfDeductionRate: 12, // Employee EPF at 12% (statutory), ceiling ₹15,000 => max ₹1,800
  epfCeilingCap: 15000,
  employerEpfRate: 12,
  esiDeductionRate: 0.75, // Employee ESI at 0.75% (statutory), ceiling ₹21,000
  esiCeilingCap: 21000,
  employerEsiRate: 3.25,
  dailyWageDivisorMode: 'calendar-days',
};

export interface SheetRowData {
  srNo: number;
  employeeId: string;
  biometricId: string;
  name: string;
  designation: string;
  groupName: string;
  contractType: string;
  contractEndDate?: string;
  calculationSource: 'Fixed' | 'Daily Wage' | 'Monthly Rent';
  baseAmount: number;
  salaryStructureId?: string;
  // Day 1 to totalDays statuses
  dailyAttendance: Record<number, AttendanceStatus>;
  // Manual overrides or Break Days
  breakDays: number;
  cl?: number;
  ml?: number;
  // Dynamic earnings & deductions based on applied salary structure
  earnings: Record<string, number>;
  deductions: Record<string, number>;
  // Manual component and formula overrides
  overrides?: RowSalaryOverrides;
}

export interface DynamicComponentDef {
  id: string;
  name: string;
  type: 'earning' | 'deduction';
  calculationType: 'Fixed' | 'Percentage';
  value: number;
  isAttendanceBased: boolean;
  code: string; // clean identifier e.g., 'DA', 'HRA', 'EPF', 'ESI'
}

interface AttendanceSpreadsheetDialogProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger?: React.ReactNode;
  initialMonth?: number;
  initialYear?: number;
  initialRecords?: BiometricRecord[];
  onSyncComplete?: () => void;
  onPeriodChange?: (month: number, year: number) => void;
  isEmbedded?: boolean;
}

export function AttendanceSpreadsheetDialog({
  open: controlledOpen,
  onOpenChange: setControlledOpen,
  trigger,
  initialMonth,
  initialYear,
  initialRecords,
  onSyncComplete,
  onPeriodChange,
  isEmbedded = false,
}: AttendanceSpreadsheetDialogProps) {
  const [internalOpen, setInternalOpen] = React.useState(false);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : internalOpen;
  const setOpen = React.useCallback(
    (newVal: boolean) => {
      if (isControlled && setControlledOpen) {
        setControlledOpen(newVal);
      } else {
        setInternalOpen(newVal);
      }
    },
    [isControlled, setControlledOpen]
  );

  const {
    employees,
    salaries,
    salaryStructures,
    holidays,
    leaveRequests,
    biometricData,
    saveBiometricData,
    currentUser,
    currentBranchId: branchRootId,
    currentUserProfile,
    getGroupName,
  } = useData();

  const firestore = useFirestore();
  const { toast } = useToast();

  // The spreadsheet reads the canonical branch attendance store, not only the
  // one-time records passed by its parent. This makes every successful device
  // pull visible to both the Interactive Sheet and the Attendance Matrix.
  const biometricRecords = React.useMemo(() => {
    const storedRecords = biometricData?.data || [];
    const incomingRecords = initialRecords || [];
    const byEmployeeDate = new Map<string, BiometricRecord>();
    [...storedRecords, ...incomingRecords].forEach((record) => {
      if (!record?.employeeId || !record?.date) return;
      byEmployeeDate.set(`${String(record.employeeId).trim()}_${record.date}`, record);
    });
    return Array.from(byEmployeeDate.values());
  }, [biometricData?.data, initialRecords]);

  const today = new Date();
  const [month, setMonth] = React.useState<number>(initialMonth || today.getMonth() + 1);
  const [year, setYear] = React.useState<number>(initialYear || today.getFullYear());
  const [isFullscreen, setIsFullscreen] = React.useState(false);

  // Single-source period synchronization: only sync when parent props actually change,
  // never echo received props back to onPeriodChange in an effect.
  const prevInitialPeriodRef = React.useRef<{ month?: number; year?: number }>({
    month: initialMonth,
    year: initialYear,
  });
  React.useEffect(() => {
    const prev = prevInitialPeriodRef.current;
    const nextM = initialMonth && initialMonth >= 1 && initialMonth <= 12 ? initialMonth : undefined;
    const nextY = initialYear && initialYear >= 2000 ? initialYear : undefined;
    if (nextM && nextM !== prev.month) {
      setMonth(nextM);
    }
    if (nextY && nextY !== prev.year) {
      setYear(nextY);
    }
    prevInitialPeriodRef.current = { month: nextM ?? prev.month, year: nextY ?? prev.year };
  }, [initialMonth, initialYear]);

  const commitPeriod = React.useCallback(
    (nextMonth: number, nextYear: number) => {
      if (nextMonth === month && nextYear === year) return;
      setMonth(nextMonth);
      setYear(nextYear);
      onPeriodChange?.(nextMonth, nextYear);
    },
    [month, year, onPeriodChange]
  );

  // Individual Attendance Record Inspection & Update Modal State
  const [isIndividualModalOpen, setIsIndividualModalOpen] = React.useState(false);
  const [selectedIndividualEmpId, setSelectedIndividualEmpId] = React.useState('');
  const [individualSourceNotice, setIndividualSourceNotice] = React.useState('');
  const [isUpdatingIndividual, setIsUpdatingIndividual] = React.useState(false);
  const [individualDayFilter, setIndividualDayFilter] = React.useState<'all' | 'non-present' | 'absent' | 'half-day' | 'weekends'>('all');
  const [individualPunchDetails, setIndividualPunchDetails] = React.useState<
    Record<string, { inTime?: string; outTime?: string; remarks?: string }>
  >({});

  // Search & Filter
  const [searchQuery, setSearchQuery] = React.useState('');
  const [filterGroup, setFilterGroup] = React.useState<string>('all');
  const [hideUnusedComponents, setHideUnusedComponents] = React.useState(true);

  // Active cell selection for formula bar
  const [selectedCell, setSelectedCell] = React.useState<{
    coord: string;
    rowId: string;
    colKey: string;
    colLabel: string;
    formula: string;
    value: string | number;
  } | null>(null);

  // Grid Data State
  const [rows, setRows] = React.useState<SheetRowData[]>([]);
  const [isSyncingToApp, setIsSyncingToApp] = React.useState(false);
  const [isSheetLocked, setIsSheetLocked] = React.useState(false);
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
    setIsSheetLocked(locked.size > 0);
  }, [salaries, month, year]);

  // Salary Formula Engine Settings (Statutory EPF 12% / ESI 0.75%)
  const [formulaSettings, setFormulaSettings] = React.useState<SalaryFormulaSettings>(defaultFormulaSettings);
  const [isFormulaSettingsOpen, setIsFormulaSettingsOpen] = React.useState(false);

  // Single Component / Cell Override State
  const [activeOverrideTarget, setActiveOverrideTarget] = React.useState<{
    employeeId: string;
    employeeName: string;
    componentCode: string;
    componentName: string;
    category: 'payable' | 'base' | 'prorated' | 'earning' | 'deduction' | 'gross' | 'totalDeduction' | 'net';
    currentCalculated: number;
    currentFormula: string;
    isOverridden: boolean;
    currentOverrideValue?: number;
    currentOverrideFormula?: string;
  } | null>(null);

  const [overrideValueInput, setOverrideValueInput] = React.useState<string>('');
  const [overrideFormulaInput, setOverrideFormulaInput] = React.useState<string>('');
  const [isBiometricSyncing, setIsBiometricSyncing] = React.useState(false);
  const [formulaBarInput, setFormulaBarInput] = React.useState<string>('');
  const spreadsheetScrollRef = React.useRef<HTMLDivElement>(null);

  const handleScrollSpreadsheetTop = () => {
    if (spreadsheetScrollRef.current) {
      spreadsheetScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleScrollSpreadsheetBottom = () => {
    if (spreadsheetScrollRef.current) {
      spreadsheetScrollRef.current.scrollTo({ top: spreadsheetScrollRef.current.scrollHeight, behavior: 'smooth' });
    }
  };

  const handleJumpSpreadsheetRow = (index: number) => {
    const el = document.getElementById(`spreadsheet-row-${index}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const totalDays = React.useMemo(() => {
    return new Date(year, month, 0).getDate();
  }, [year, month]);

  // Extract all distinct applied salary structures for the active staff
  const activeStaffList = React.useMemo(() => {
    return (employees || [])
      .filter((e) => !e.status || e.status === 'Active')
      .sort((a, b) => (a.srNo || 999) - (b.srNo || 999));
  }, [employees]);

  // Identify all active earning and deduction components present in the applied structures
  const { activeEarnings, activeDeductions } = React.useMemo(() => {
    const appliedStructureIds = new Set<string>();
    activeStaffList.forEach((e) => {
      if (e.salaryStructureId) appliedStructureIds.add(e.salaryStructureId);
    });

    const relevantStructures = (salaryStructures || []).filter((s) =>
      appliedStructureIds.has(s.id)
    );

    const earningsMap = new Map<string, DynamicComponentDef>();
    const deductionsMap = new Map<string, DynamicComponentDef>();

    relevantStructures.forEach((s) => {
      (s.earnings || []).forEach((e) => {
        if (!e.name) return;
        const key = e.name.trim();
        const code = key.toUpperCase().replace(/\s+/g, '_');
        if (!earningsMap.has(code)) {
          earningsMap.set(code, {
            id: e.id,
            name: key,
            type: 'earning',
            calculationType: e.calculationType || 'Fixed',
            value: Number(e.value) || 0,
            isAttendanceBased: e.isAttendanceBased ?? true,
            code,
          });
        }
      });

      (s.deductions || []).forEach((d) => {
        if (!d.name) return;
        const key = d.name.trim();
        const code = key.toUpperCase().replace(/\s+/g, '_');
        if (!deductionsMap.has(code)) {
          deductionsMap.set(code, {
            id: d.id,
            name: key,
            type: 'deduction',
            calculationType: d.calculationType || 'Fixed',
            value: Number(d.value) || 0,
            isAttendanceBased: d.isAttendanceBased ?? false,
            code,
          });
        }
      });
    });

    // Only show columns for components that exist in active salary structures by default
    if (!hideUnusedComponents && earningsMap.size === 0 && deductionsMap.size === 0) {
      // Keep strictly clean without phantom columns if no components exist
    }

    return {
      activeEarnings: Array.from(earningsMap.values()),
      activeDeductions: Array.from(deductionsMap.values()),
    };
  }, [activeStaffList, salaryStructures, hideUnusedComponents]);

  // Initialize sheet rows from employees, salaries, and initialRecords
  React.useEffect(() => {
    if (!open && !isEmbedded) return;

    const holidaysList = holidays?.holidays || [];
    const newRows: SheetRowData[] = activeStaffList.map((emp, idx) => {
      const existingSalary = (salaries || []).find(
        (s) => s.employeeId === emp.id && s.month === month && s.year === year
      );

      const dailyAttendance: Record<number, AttendanceStatus> = {};

      for (let d = 1; d <= totalDays; d++) {
        const dateStr = `${year}-${month.toString().padStart(2, '0')}-${d.toString().padStart(2, '0')}`;
        const isSunday = new Date(dateStr.replace(/-/g, '/')).getDay() === 0;
        const isHoliday = holidaysList.includes(dateStr);

        // Check if biometric record passed in or matches
        const punch = biometricRecords.find(
          (r) =>
            (r.employeeId === emp.id || (r as any).biometricId === emp.biometricId) &&
            r.date === dateStr
        );

        // Check approved CL leave requests
        const approvedLeave = (leaveRequests || []).find((r) => {
          if (r.employeeId !== emp.id || r.status !== 'Approved' || !['CL', 'ML', 'LWP'].includes(r.type)) return false;
          try {
            const start = new Date(r.startDate).toISOString().slice(0, 10);
            const end = new Date(r.endDate).toISOString().slice(0, 10);
            return dateStr >= start && dateStr <= end;
          } catch (_) {
            return false;
          }
        });

        if (approvedLeave && (!punch || punch.status === 'A')) {
          dailyAttendance[d] = approvedLeave.type as AttendanceStatus;
        } else if (punch) {
          if (punch.isOnDuty || punch.status === 'OD') dailyAttendance[d] = 'OD';
          else if (punch.isHalfDay || punch.status === 'HD') dailyAttendance[d] = 'HD';
          else if (punch.status === 'WO') dailyAttendance[d] = 'WO';
          else if (punch.status === 'H') dailyAttendance[d] = 'H';
          else if (punch.status === 'CL') dailyAttendance[d] = 'CL';
          else if (punch.status === 'ML') dailyAttendance[d] = 'ML';
          else if (punch.status === 'A') dailyAttendance[d] = 'A';
          else if (punch.status === 'LWP') dailyAttendance[d] = 'LWP';
          else dailyAttendance[d] = 'P';
        } else if (isSunday) {
          dailyAttendance[d] = 'WO';
        } else if (isHoliday) {
          dailyAttendance[d] = 'H';
        } else if (approvedLeave) {
          dailyAttendance[d] = approvedLeave.type as AttendanceStatus;
        } else {
          // If existing salary record has full attendance
          dailyAttendance[d] = 'P';
        }
      }

      const earningsVals: Record<string, number> = {};
      const deductionsVals: Record<string, number> = {};

      const structure = (salaryStructures || []).find((s) => s.id === emp.salaryStructureId);

      activeEarnings.forEach((e) => {
        const found = structure?.earnings.find((se) => se.name.toLowerCase() === e.name.toLowerCase());
        earningsVals[e.code] = found ? Number(found.value) || 0 : 0;
      });

      activeDeductions.forEach((d) => {
        const found = structure?.deductions.find((sd) => sd.name.toLowerCase() === d.name.toLowerCase());
        deductionsVals[d.code] = found ? Number(found.value) || 0 : 0;
      });

      return {
        srNo: emp.srNo || idx + 1,
        employeeId: emp.id,
        biometricId: emp.biometricId || emp.id || `EMP${idx + 1}`,
        name: emp.name,
        designation: emp.designation || 'Staff',
        groupName: getGroupName ? getGroupName(emp.groupId) : 'General',
        contractType: emp.contractType || 'Regular',
        contractEndDate: getEmployeeServiceEndDate(emp),
        calculationSource: (emp.calculationSource as any) || 'Fixed',
        baseAmount: Number(existingSalary?.baseAmount ?? emp.amount ?? 0),
        salaryStructureId: emp.salaryStructureId,
        dailyAttendance,
        breakDays: Number(existingSalary?.breakDays || 0),
        cl: Number(existingSalary?.cl || 0),
        ml: Number(existingSalary?.ml || 0),
        earnings: earningsVals,
        deductions: deductionsVals,
      };
    });

    setRows(newRows);
  }, [
    open,
    isEmbedded,
    activeStaffList,
    month,
    year,
    totalDays,
    salaries,
    holidays,
    initialRecords,
    biometricRecords,
    leaveRequests,
    salaryStructures,
    activeEarnings,
    activeDeductions,
    getGroupName,
  ]);

  // Live calculation per row based on current cell values, overrides, and applied structure formulas
  const calculatedRows = React.useMemo(() => {
    return rows.map((row, rowIdx) => {
      let presentCount = 0;
      let halfDayCount = 0;
      let onDutyCount = 0;
      let sundayCount = 0;
      let holidayCount = 0;
      let absentCount = 0;
      let lwpPunches = 0;
      let clPunches = 0;
      let mlPunches = 0;

      for (let d = 1; d <= totalDays; d++) {
        const st = row.dailyAttendance[d] || 'A';
        if (st === 'P') presentCount++;
        else if (st === 'HD') halfDayCount++;
        else if (st === 'OD') onDutyCount++;
        else if (st === 'WO') sundayCount++;
        else if (st === 'H') holidayCount++;
        else if (st === 'CL') clPunches++;
        else if (st === 'ML') mlPunches++;
        else if (st === 'LWP') lwpPunches++;
        else if (st === 'A') absentCount++;
      }

      const employee = activeStaffList.find((item) => item.id === row.employeeId);
      const rawClCount = row.overrides?.cl !== undefined ? Number(row.overrides.cl) : (row.cl !== undefined && row.cl > 0 && clPunches === 0 ? row.cl : clPunches);
      const rawMlCount = row.ml !== undefined && row.ml > 0 && mlPunches === 0 ? row.ml : mlPunches;
      const priorYearLeaves = (type: 'CL' | 'ML') => (salaries || [])
        .filter((salary) => salary.employeeId === row.employeeId && salary.year === year && salary.month < month && salary.status === 'approved')
        .reduce((sum, salary) => sum + Number(type === 'CL' ? salary.cl || 0 : salary.ml || 0), 0);
      const clQuota = resolveClQuota({
        allowedCL: employee?.allowedCL ?? 12,
        allowedLeavesPerMonth: employee?.allowedLeavesPerMonth ?? 3,
        carriedForwardLeaves: employee?.carriedForwardLeaves,
        priorApprovedClInYear: priorYearLeaves('CL'),
      });
      const clLimit = clQuota.effectiveCap;
      const mlLimit = Math.max(0, Number(employee?.allowedML ?? 10) - priorYearLeaves('ML'));
      const clCount = Math.min(rawClCount, clLimit);
      const mlCount = Math.min(rawMlCount, mlLimit);
      const leaveOverflow = Math.max(0, rawClCount - clCount) + Math.max(0, rawMlCount - mlCount);
      const totalLwp = lwpPunches + absentCount + leaveOverflow;
      const totalPaidDays = presentCount + halfDayCount * 0.5 + onDutyCount + sundayCount + holidayCount + clCount + mlCount;
      const calculatedPayableDays = Math.max(
        0,
        Math.min(totalDays, totalPaidDays - (Number(row.breakDays) || 0))
      );

      // Support manual override for Payable Days
      const isPayableOverridden = row.overrides?.payableDays !== undefined;
      const payableDays = isPayableOverridden ? Number(row.overrides!.payableDays) : calculatedPayableDays;

      // Prorated Basic calculation (support manual override)
      const isDailyWage = row.calculationSource === 'Daily Wage';
      const effectiveBase = Number(row.baseAmount) || 0;
      const calculatedProratedBasic =
        isDailyWage
          ? Math.round(effectiveBase * payableDays)
          : totalDays > 0
            ? Math.round((effectiveBase / totalDays) * payableDays)
            : 0;

      const isProratedOverridden = row.overrides?.proratedBasic !== undefined;
      const proratedBasic = isProratedOverridden ? Number(row.overrides!.proratedBasic) : calculatedProratedBasic;

      // Applied structure detection for this staff member
      const empStructure = row.salaryStructureId
        ? (salaryStructures || []).find((s) => s.id === row.salaryStructureId)
        : null;
      const hasStructure = Boolean(empStructure);

      const hasEpfInStructure = hasStructure && Boolean(
        (empStructure?.deductions || []).some((d) => d.name.toLowerCase().includes('epf')) ||
        (empStructure?.earnings || []).some((e) => e.name.toLowerCase().includes('epf'))
      );

      const hasEsiInStructure = hasStructure && Boolean(
        (empStructure?.deductions || []).some((d) => d.name.toLowerCase().includes('esi')) ||
        (empStructure?.earnings || []).some((e) => e.name.toLowerCase().includes('esi'))
      );

      // Calculate Earnings as per applied structure / formulaSettings / overrides
      const calculatedEarningsList: {
        code: string;
        name: string;
        amount: number;
        formula: string;
        isOverridden: boolean;
      }[] = [];
      let totalEarningsSum = 0;

      activeEarnings.forEach((e) => {
        const compVal = Number(row.earnings[e.code]) || 0;
        let amount = 0;
        let formula = '';

        const isEarningInStructure = hasStructure && Boolean(
          (empStructure?.earnings || []).some((se) => se.name.toLowerCase() === e.name.toLowerCase())
        );

        if (!hasStructure && row.overrides?.earnings?.[e.code] === undefined) {
          amount = 0;
          formula = '=0 (No Structure Applied)';
        } else if (e.code === 'EMPLOYER_EPF') {
          if (!hasEpfInStructure && row.overrides?.earnings?.[e.code] === undefined) {
            amount = 0;
            formula = hasStructure ? '=0 (EPF Not in Structure)' : '=0 (No Structure Applied)';
          } else {
            // Employer EPF calculation: Use structure rate and ceiling if defined
            const structEpfEarn = (empStructure?.earnings || []).find(se => se.name.toLowerCase().includes('employer epf') || se.name.toLowerCase().includes('epf'));
            const rate = structEpfEarn ? (Number(structEpfEarn.value) || 12) / 100 : (formulaSettings.employerEpfRate || 12) / 100;
            const structCap = structEpfEarn?.ceilingCap !== undefined ? Number(structEpfEarn.ceilingCap) : formulaSettings.epfCeilingCap;
            const cap = !isNaN(structCap) ? structCap : 15000;
            if (cap > 0) {
              const maxAmt = Math.round(cap * rate);
              amount = proratedBasic > 0 ? (proratedBasic >= cap ? maxAmt : Math.round(Math.min(proratedBasic, cap) * rate)) : 0;
              formula = `=IF(Basic>=${cap}, ${maxAmt}, ROUND(MIN(Basic, ${cap})*${rate}, 0))`;
            } else {
              // 0 = No Cap (Uncapped)
              amount = proratedBasic > 0 ? Math.round(proratedBasic * rate) : 0;
              formula = `=ROUND(Basic*${rate}, 0)`;
            }
          }
        } else if (e.code === 'EMPLOYER_ESI') {
          if (!hasEsiInStructure && row.overrides?.earnings?.[e.code] === undefined) {
            amount = 0;
            formula = hasStructure ? '=0 (ESI Not in Structure)' : '=0 (No Structure Applied)';
          } else {
            const structEsiEarn = (empStructure?.earnings || []).find(se => se.name.toLowerCase().includes('employer esi') || se.name.toLowerCase().includes('esi'));
            const rate = structEsiEarn ? (Number(structEsiEarn.value) || 4) / 100 : (formulaSettings.employerEsiRate || 3.25) / 100;
            const structCap = structEsiEarn?.ceilingCap !== undefined ? Number(structEsiEarn.ceilingCap) : formulaSettings.esiCeilingCap;
            const cap = !isNaN(structCap) ? structCap : 21000;
            if (cap > 0) {
              amount = proratedBasic <= cap ? Math.round(proratedBasic * rate) : 0;
              formula = `=IF(Basic<=${cap}, ROUND(Basic*${rate}, 0), 0)`;
            } else {
              // 0 = No Cap (Uncapped)
              amount = Math.round(proratedBasic * rate);
              formula = `=ROUND(Basic*${rate}, 0)`;
            }
          }
        } else if (!isEarningInStructure && row.overrides?.earnings?.[e.code] === undefined) {
          amount = 0;
          formula = '=0 (Not in Applied Structure)';
        } else if (e.calculationType === 'Percentage') {
          amount = Math.round((proratedBasic * compVal) / 100);
          formula = `=ROUND(Basic * ${compVal}%, 0)`;
        } else {
          // Fixed amount
          amount = e.isAttendanceBased && totalDays > 0 ? Math.round((compVal / totalDays) * payableDays) : compVal;
          formula = e.isAttendanceBased ? `=ROUND((${compVal}/${totalDays})*PayableDays, 0)` : `=${compVal}`;
        }

        // Check if individual component is overridden
        const isCompOverridden = row.overrides?.earnings?.[e.code] !== undefined;
        const finalAmt = isCompOverridden ? Number(row.overrides!.earnings![e.code]) : amount;
        const customFormula = row.overrides?.formulas?.[e.code];
        const finalFormula = customFormula ? customFormula : isCompOverridden ? `Manual Override: ₹${finalAmt}` : formula;

        calculatedEarningsList.push({
          code: e.code,
          name: e.name,
          amount: finalAmt,
          formula: finalFormula,
          isOverridden: isCompOverridden,
        });
        totalEarningsSum += finalAmt;
      });

      // Gross Salary (supports manual override)
      const calculatedGross = proratedBasic + totalEarningsSum;
      const isGrossOverridden = row.overrides?.grossSalary !== undefined;
      const grossSalary = isGrossOverridden ? Number(row.overrides!.grossSalary) : calculatedGross;

      // Calculate Deductions as per applied structure / formulaSettings / overrides (EPF is 24%!)
      const calculatedDeductionsList: {
        code: string;
        name: string;
        amount: number;
        formula: string;
        isOverridden: boolean;
      }[] = [];
      let totalDeductionsSum = 0;

      activeDeductions.forEach((d) => {
        const compVal = Number(row.deductions[d.code]) || 0;
        let amount = 0;
        let formula = '';

        if (d.code === 'EPF') {
          if ((!hasStructure || !hasEpfInStructure) && row.overrides?.deductions?.[d.code] === undefined) {
            amount = 0;
            formula = hasStructure ? '=0 (EPF Not in Structure)' : '=0 (No Structure Applied - Exempt)';
          } else {
            // Employee EPF Deduction: Use structure deduction value if present, fallback to settings
            const structEpfDed = (empStructure?.deductions || []).find(sd => sd.name.toLowerCase().includes('epf'));
            const rate = structEpfDed ? (Number(structEpfDed.value) || 24) / 100 : (formulaSettings.epfDeductionRate || 12) / 100;
            const structCap = structEpfDed?.ceilingCap !== undefined ? Number(structEpfDed.ceilingCap) : formulaSettings.epfCeilingCap;
            const cap = !isNaN(structCap) ? structCap : 15000;
            if (cap > 0) {
              const maxDed = Math.round(cap * rate);
              amount = proratedBasic > 0 ? (proratedBasic >= cap ? maxDed : Math.round(Math.min(proratedBasic, cap) * rate)) : 0;
              formula = `=IF(Basic>=${cap}, ${maxDed}, ROUND(MIN(Basic, ${cap})*${rate}, 0))`;
            } else {
              // 0 = No Cap (Uncapped)
              amount = proratedBasic > 0 ? Math.round(proratedBasic * rate) : 0;
              formula = `=ROUND(Basic*${rate}, 0)`;
            }
          }
        } else if (d.code === 'ESI') {
          if ((!hasStructure || !hasEsiInStructure) && row.overrides?.deductions?.[d.code] === undefined) {
            amount = 0;
            formula = hasStructure ? '=0 (ESI Not in Structure)' : '=0 (No Structure Applied - Exempt)';
          } else {
            // Employee ESI Deduction: Use structure deduction value if present
            const structEsiDed = (empStructure?.deductions || []).find(sd => sd.name.toLowerCase().includes('esi'));
            const rate = structEsiDed ? (Number(structEsiDed.value) || 0.75) / 100 : (formulaSettings.esiDeductionRate || 0.75) / 100;
            const structCap = structEsiDed?.ceilingCap !== undefined ? Number(structEsiDed.ceilingCap) : formulaSettings.esiCeilingCap;
            const cap = !isNaN(structCap) ? structCap : 21000;
            if (cap > 0) {
              amount = proratedBasic <= cap ? Math.round(proratedBasic * rate) : 0;
              formula = `=IF(Basic<=${cap}, ROUND(Basic*${rate}, 0), 0)`;
            } else {
              // 0 = No Cap (Uncapped)
              amount = Math.round(proratedBasic * rate);
              formula = `=ROUND(Basic*${rate}, 0)`;
            }
          }
        } else if (!hasStructure && d.code !== 'TDS' && d.code !== 'PT' && d.code !== 'ADVANCE' && row.overrides?.deductions?.[d.code] === undefined) {
          amount = 0;
          formula = '=0 (No Structure Applied)';
        } else if (d.calculationType === 'Percentage') {
          const structDed = (empStructure?.deductions || []).find(sd => sd.name.toLowerCase() === d.name.toLowerCase());
          const rawCap = structDed?.ceilingCap !== undefined ? Number(structDed.ceilingCap) : 0;
          const cap = !isNaN(rawCap) && rawCap > 0 ? rawCap : 0;
          const baseForCalc = cap > 0 ? Math.min(proratedBasic, cap) : proratedBasic;
          amount = Math.round((baseForCalc * compVal) / 100);
          formula = cap > 0 ? `=ROUND(MIN(Basic, ${cap}) * ${compVal}%, 0)` : `=ROUND(Basic * ${compVal}%, 0)`;
        } else {
          amount = compVal;
          formula = `=${compVal}`;
        }

        // Check if individual component is overridden
        const isCompOverridden = row.overrides?.deductions?.[d.code] !== undefined;
        const finalAmt = isCompOverridden ? Number(row.overrides!.deductions![d.code]) : amount;
        const customFormula = row.overrides?.formulas?.[d.code];
        const finalFormula = customFormula ? customFormula : isCompOverridden ? `Manual Override: ₹${finalAmt}` : formula;

        calculatedDeductionsList.push({
          code: d.code,
          name: d.name,
          amount: finalAmt,
          formula: finalFormula,
          isOverridden: isCompOverridden,
        });
        totalDeductionsSum += finalAmt;
      });

      // Total Deductions (supports manual override)
      const isTotalDedOverridden = row.overrides?.totalDeductions !== undefined;
      const finalTotalDeductions = isTotalDedOverridden ? Number(row.overrides!.totalDeductions) : totalDeductionsSum;

      // Net Salary (supports manual override)
      const calculatedNet = Math.max(0, grossSalary - finalTotalDeductions);
      const isNetOverridden = row.overrides?.netSalary !== undefined;
      const netSalary = isNetOverridden ? Number(row.overrides!.netSalary) : calculatedNet;

      const hasAnyOverride =
        isPayableOverridden ||
        isProratedOverridden ||
        isGrossOverridden ||
        isTotalDedOverridden ||
        isNetOverridden ||
        calculatedEarningsList.some((e) => e.isOverridden) ||
        calculatedDeductionsList.some((d) => d.isOverridden);

      return {
        ...row,
        rowIdx,
        presentCount,
        halfDayCount,
        onDutyCount,
        sundayCount,
        holidayCount,
        absentCount,
        clCount,
        mlCount,
        totalLwp,
        payableDays,
        isPayableOverridden,
        proratedBasic,
        isProratedOverridden,
        calculatedEarningsList,
        grossSalary,
        isGrossOverridden,
        calculatedDeductionsList,
        totalDeductionsSum: finalTotalDeductions,
        isTotalDedOverridden,
        netSalary,
        isNetOverridden,
        hasAnyOverride,
      };
    });
  }, [rows, totalDays, activeEarnings, activeDeductions, formulaSettings, activeStaffList, salaries, year, month]);

  // Filtered rows for display
  const filteredRows = React.useMemo(() => {
    return calculatedRows.filter((r) => {
      const matchesSearch =
        searchQuery === '' ||
        r.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        r.biometricId.toLowerCase().includes(searchQuery.toLowerCase()) ||
        r.designation.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesGroup = filterGroup === 'all' || r.groupName === filterGroup;
      return matchesSearch && matchesGroup;
    });
  }, [calculatedRows, searchQuery, filterGroup]);

  // Aggregate Statistics
  const aggregateStats = React.useMemo(() => {
    const staffCount = calculatedRows.length;
    let totalPayableDaysSum = 0;
    let totalClSum = 0;
    let totalGrossSum = 0;
    let totalDeductionsSum = 0;
    let totalNetSum = 0;

    calculatedRows.forEach((r) => {
      totalPayableDaysSum += r.payableDays;
      totalClSum += r.clCount;
      totalGrossSum += r.grossSalary;
      totalDeductionsSum += r.totalDeductionsSum;
      totalNetSum += r.netSalary;
    });

    return {
      staffCount,
      totalPayableDaysSum,
      totalClSum,
      totalGrossSum,
      totalDeductionsSum,
      totalNetSum,
    };
  }, [calculatedRows]);

  // Distinct groups for filtering
  const distinctGroups = React.useMemo(() => {
    return Array.from(new Set(rows.map((r) => r.groupName))).filter(Boolean);
  }, [rows]);

  // Handle cell click / edit for daily attendance status
  const handleToggleDayStatus = (employeeId: string, day: number) => {
    if (isSheetLocked || lockedEmpIds.has(employeeId)) {
      toast({
        variant: 'destructive',
        title: 'Attendance Matrix Locked',
        description: 'Click Unlock before editing attendance cells.',
      });
      return;
    }
    setRows((prev) =>
      prev.map((r) => {
        if (r.employeeId !== employeeId) return r;
        const current = r.dailyAttendance[day] || 'A';
        // Cycle statuses include paid leaves; their employee-specific caps are applied in the row totals.
        const cycle: Record<AttendanceStatus, AttendanceStatus> = {
          P: 'HD',
          HD: 'OD',
          OD: 'WO',
          WO: 'H',
          H: 'A',
          A: 'CL',
          CL: 'ML',
          ML: 'LWP',
          LWP: 'P',
        };
        const next = cycle[current] || 'P';
        return {
          ...r,
          dailyAttendance: {
            ...r.dailyAttendance,
            [day]: next,
          },
        };
      })
    );
  };

  // Directly set status for a specific day in an employee's attendance record
  const handleSetDayStatus = (employeeId: string, day: number, status: AttendanceStatus) => {
    if (isSheetLocked || lockedEmpIds.has(employeeId)) {
      toast({
        variant: 'destructive',
        title: 'Attendance Matrix Locked',
        description: 'Click Unlock before editing attendance cells.',
      });
      return;
    }
    setRows((prev) =>
      prev.map((r) => {
        if (r.employeeId !== employeeId) return r;
        return {
          ...r,
          dailyAttendance: {
            ...r.dailyAttendance,
            [day]: status,
          },
        };
      })
    );
  };

  // Bulk update all working days for an employee to a status (preserving Sundays as WO and holidays as H)
  const handleSetAllDaysForEmployee = (employeeId: string, status: AttendanceStatus) => {
    if (isSheetLocked || lockedEmpIds.has(employeeId)) {
      toast({
        variant: 'destructive',
        title: 'Attendance Matrix Locked',
        description: 'Click Unlock before editing attendance cells.',
      });
      return;
    }
    const holidaysList = holidays?.holidays || [];
    setRows((prev) =>
      prev.map((r) => {
        if (r.employeeId !== employeeId) return r;
        const updated = { ...r.dailyAttendance };
        for (let d = 1; d <= totalDays; d++) {
          const dateStr = `${year}-${month.toString().padStart(2, '0')}-${d.toString().padStart(2, '0')}`;
          const isSun = new Date(dateStr.replace(/-/g, '/')).getDay() === 0;
          const isHol = holidaysList.includes(dateStr);
          if (isSun) {
            updated[d] = 'WO';
          } else if (isHol) {
            updated[d] = 'H';
          } else {
            updated[d] = status;
          }
        }
        return {
          ...r,
          dailyAttendance: updated,
        };
      })
    );
  };

  // Open Individual Attendance Modal for a specific employee
  const handleOpenIndividualModal = (employeeId?: string, sourceNotice?: string) => {
    const targetId = employeeId || (rows[0] ? rows[0].employeeId : '');
    setSelectedIndividualEmpId(targetId);
    if (sourceNotice !== undefined) {
      setIndividualSourceNotice(sourceNotice);
    }
    setIsIndividualModalOpen(true);
  };

  // Update base amount or break days
  const handleUpdateNumericField = (
    employeeId: string,
    field: 'baseAmount' | 'breakDays',
    val: number
  ) => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.employeeId !== employeeId) return r;
        return {
          ...r,
          [field]: Math.max(0, val),
        };
      })
    );
  };

  const handleOpenOverrideModal = (
    employeeId: string,
    employeeName: string,
    componentCode: string,
    componentName: string,
    category: 'payable' | 'base' | 'prorated' | 'earning' | 'deduction' | 'gross' | 'totalDeduction' | 'net',
    currentCalculated: number,
    currentFormula: string,
    isOverridden: boolean,
    currentOverrideValue?: number,
    currentOverrideFormula?: string
  ) => {
    setActiveOverrideTarget({
      employeeId,
      employeeName,
      componentCode,
      componentName,
      category,
      currentCalculated,
      currentFormula,
      isOverridden,
      currentOverrideValue,
      currentOverrideFormula,
    });
    setOverrideValueInput(
      currentOverrideValue !== undefined ? String(currentOverrideValue) : String(currentCalculated)
    );
    setOverrideFormulaInput(currentOverrideFormula || '');
  };

  const handleApplyCellOverride = () => {
    if (!activeOverrideTarget) return;
    const { employeeId, componentCode, category } = activeOverrideTarget;
    const val = parseFloat(overrideValueInput);
    if (isNaN(val) && !overrideFormulaInput.trim()) {
      toast({
        title: 'Valid Amount Required',
        description: 'Please enter a numeric override amount or custom formula.',
        variant: 'destructive',
      });
      return;
    }

    setRows((prev) =>
      prev.map((row) => {
        if (row.employeeId !== employeeId) return row;
        const currentOverrides = row.overrides || {};
        const updated: RowSalaryOverrides = { ...currentOverrides };

        if (category === 'payable') updated.payableDays = isNaN(val) ? undefined : val;
        else if (category === 'prorated') updated.proratedBasic = isNaN(val) ? undefined : val;
        else if (category === 'gross') updated.grossSalary = isNaN(val) ? undefined : val;
        else if (category === 'totalDeduction') updated.totalDeductions = isNaN(val) ? undefined : val;
        else if (category === 'net') updated.netSalary = isNaN(val) ? undefined : val;
        else if (category === 'earning') {
          updated.earnings = { ...(currentOverrides.earnings || {}), [componentCode]: isNaN(val) ? 0 : val };
        } else if (category === 'deduction') {
          updated.deductions = { ...(currentOverrides.deductions || {}), [componentCode]: isNaN(val) ? 0 : val };
        }

        if (overrideFormulaInput.trim()) {
          updated.formulas = {
            ...(currentOverrides.formulas || {}),
            [componentCode]: overrideFormulaInput.trim(),
          };
        }

        return {
          ...row,
          overrides: updated,
        };
      })
    );

    setActiveOverrideTarget(null);
    toast({
      title: 'Override Applied & Recalculated ⚡',
      description: `Overrode ${activeOverrideTarget.componentName} for ${activeOverrideTarget.employeeName} to ₹${val.toLocaleString('en-IN')}. Dependent gross, deductions (EPF 24%), and net pay recalculated.`,
    });
  };

  const handleClearCellOverride = () => {
    if (!activeOverrideTarget) return;
    const { employeeId, componentCode, category } = activeOverrideTarget;

    setRows((prev) =>
      prev.map((row) => {
        if (row.employeeId !== employeeId) return row;
        const currentOverrides = row.overrides || {};
        const updated: RowSalaryOverrides = { ...currentOverrides };

        if (category === 'payable') delete updated.payableDays;
        else if (category === 'prorated') delete updated.proratedBasic;
        else if (category === 'gross') delete updated.grossSalary;
        else if (category === 'totalDeduction') delete updated.totalDeductions;
        else if (category === 'net') delete updated.netSalary;
        else if (category === 'earning' && updated.earnings) {
          delete updated.earnings[componentCode];
        } else if (category === 'deduction' && updated.deductions) {
          delete updated.deductions[componentCode];
        }

        if (updated.formulas) {
          delete updated.formulas[componentCode];
        }

        return {
          ...row,
          overrides: updated,
        };
      })
    );

    setActiveOverrideTarget(null);
    toast({
      title: 'Override Cleared 🔄',
      description: `Reset ${activeOverrideTarget.componentName} for ${activeOverrideTarget.employeeName} to standard formula.`,
    });
  };

  const handleClearAllOverrides = () => {
    setRows((prev) =>
      prev.map((row) => ({
        ...row,
        overrides: undefined,
      }))
    );
    toast({
      title: 'All Overrides Reset 🔄',
      description: 'Reset all salary components across all staff to standard formulas.',
    });
  };

  const handleSyncFromBiometricLogs = async () => {
    setIsBiometricSyncing(true);
    try {
      let punches: any[] = [];
      if (!currentUser) throw new Error('Sign in before syncing biometric logs.');
      const branchId = branchRootId || currentUserProfile?.branchId || currentUser.uid;
      const res = await fetch(`/api/biometric/logs?branchId=${encodeURIComponent(branchId)}`, {
        headers: { Authorization: `Bearer ${await currentUser.getIdToken()}` },
        cache: 'no-store',
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.logs)) {
          punches = data.logs;
        }
      }

      if (punches.length === 0 && biometricRecords.length > 0) {
        punches = biometricRecords;
      }

      let matchedCount = 0;
      let firstMatchedEmpId = '';

      setRows((prev) =>
        prev.map((row) => {
          const empPunches = punches.filter((p) => {
            const pId = String(p.employeeId || p.biometricId || p.employeeCode || '').trim().toLowerCase();
            const bId = String(row.biometricId || '').trim().toLowerCase();
            const eId = String(row.employeeId || '').trim().toLowerCase();
            const pNum = parseInt(pId, 10);
            const bNum = parseInt(bId, 10);
            const isNumericMatch = !isNaN(pNum) && !isNaN(bNum) && pNum === bNum;
            const nameMatch = p.staffName ? isNameMatch(p.staffName, row.name) : false;
            return (
              (bId && pId === bId) ||
              (eId && pId === eId) ||
              isNumericMatch ||
              nameMatch
            );
          });

          if (empPunches.length === 0) return row;

          matchedCount++;
          if (!firstMatchedEmpId) firstMatchedEmpId = row.employeeId;

          const updatedDaily = { ...row.dailyAttendance };
          empPunches.forEach((p) => {
            if (!p.date && !p.logDate) return;
            const dStr = p.date || p.logDate;
            const [y, m, d] = dStr.split('-').map(Number);
            if (y === year && m === month && d >= 1 && d <= totalDays) {
              const st = (
                p.status || (p.isHalfDay ? 'HD' : p.isOnDuty ? 'OD' : 'P')
              ).toUpperCase() as AttendanceStatus;
              updatedDaily[d] = st;
            }
          });

          return {
            ...row,
            dailyAttendance: updatedDaily,
          };
        })
      );

      toast({
        title: 'Biometric Attendance Synchronized 🟢',
        description: `Refreshed punches for ${matchedCount} staff members from biometric machine. Scroll through the spreadsheet below.`,
      });
      return true;
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Biometric Sync Failed',
        description: (err instanceof Error ? err.message : String(err)) || 'Could not fetch biometric logs.',
      });
      return false;
    } finally {
      setIsBiometricSyncing(false);
    }
  };

  const handleApplyFormulaBar = () => {
    if (!selectedCell) return;
    const inputVal = formulaBarInput.trim();
    if (!inputVal) return;

    let numericVal: number | undefined;
    let formulaStr: string | undefined;

    if (inputVal.startsWith('=')) {
      formulaStr = inputVal;
      try {
        const row = rows.find((r) => r.employeeId === selectedCell.rowId);
        const base = row?.baseAmount || 0;
        const expr = inputVal.substring(1).replace(/basic/gi, String(base)).replace(/%/g, '/100');
        if (/^[\d\s+\-*/().]+$/.test(expr)) {
          numericVal = Math.round(Function(`'use strict'; return (${expr})`)());
        }
      } catch (e) {
        console.warn('Formula evaluation:', e);
      }
    } else {
      const parsed = parseFloat(inputVal.replace(/[^\d.-]/g, ''));
      if (!isNaN(parsed)) {
        numericVal = parsed;
      }
    }

    if (numericVal === undefined && !formulaStr) {
      toast({
        title: 'Invalid Value',
        description: 'Please enter a valid number or formula starting with =',
        variant: 'destructive',
      });
      return;
    }

    setRows((prev) =>
      prev.map((row) => {
        if (row.employeeId !== selectedCell.rowId) return row;
        const currentOverrides = row.overrides || {};
        const updated: RowSalaryOverrides = { ...currentOverrides };
        const key = selectedCell.colKey;

        if (key === 'PayableDays') updated.payableDays = numericVal;
        else if (key === 'ProratedBasic') updated.proratedBasic = numericVal;
        else if (key === 'GrossSalary') updated.grossSalary = numericVal;
        else if (key === 'TotalDeductions') updated.totalDeductions = numericVal;
        else if (key === 'NetPay') updated.netSalary = numericVal;
        else if (key.startsWith('E_') || activeEarnings.some((e) => e.code === key)) {
          const code = key.startsWith('E_') ? key.substring(2) : key;
          updated.earnings = { ...(currentOverrides.earnings || {}), [code]: numericVal || 0 };
          if (formulaStr) updated.formulas = { ...(currentOverrides.formulas || {}), [code]: formulaStr };
        } else if (key.startsWith('D_') || activeDeductions.some((d) => d.code === key)) {
          const code = key.startsWith('D_') ? key.substring(2) : key;
          updated.deductions = { ...(currentOverrides.deductions || {}), [code]: numericVal || 0 };
          if (formulaStr) updated.formulas = { ...(currentOverrides.formulas || {}), [code]: formulaStr };
        }

        return {
          ...row,
          overrides: updated,
        };
      })
    );

    setSelectedCell((prev) =>
      prev ? { ...prev, formula: formulaStr || `=${numericVal}`, value: numericVal ?? inputVal } : null
    );
    toast({
      title: 'Formula Applied & Recalculated ⚡',
      description: `Updated ${selectedCell.colLabel}. Live salary components recalculated.`,
    });
  };

  // Excel File Upload Parser directly into Spreadsheet
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const handleUploadExcelFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array' });
      const wsName = wb.SheetNames[0];
      const ws = wb.Sheets[wsName];
      const data: any[][] = XLSX.utils.sheet_to_json(ws, { header: 1 });

      if (data.length < 2) {
        throw new Error('Spreadsheet appears to be empty or has no header row.');
      }

      const headers = (data[0] || []).map((h: any) => String(h || '').trim());
      // Identify day columns
      const dayColIndices: { day: number; colIdx: number }[] = [];
      headers.forEach((h: string, idx: number) => {
        const match = h.match(/^Day\s*(\d+)$/i) || h.match(/^(\d+)$/);
        if (match) {
          const d = parseInt(match[1], 10);
          if (d >= 1 && d <= 31) {
            dayColIndices.push({ day: d, colIdx: idx });
          }
        }
      });

      let updatedCount = 0;
      let firstUpdatedEmpId = '';
      setRows((prevRows) => {
        return prevRows.map((row) => {
          // Look for matching row in excel using multi-column and fuzzy check
          const matchedRow = data.slice(1).find((excelRow) => {
            const c0 = String(excelRow[0] || '').trim();
            const c1 = String(excelRow[1] || '').trim();
            const c2 = String(excelRow[2] || '').trim();
            const c3 = String(excelRow[3] || '').trim();

            const bId = String(row.biometricId || '').trim().toLowerCase();
            const eId = String(row.employeeId || '').trim().toLowerCase();
            const srStr = String(row.srNo || '').trim();

            const cellValues = [c0, c1, c2, c3].filter(Boolean);
            const idsLower = cellValues.map((s) => s.toLowerCase());

            // 1. Direct ID match
            if (bId && idsLower.includes(bId)) return true;
            if (eId && idsLower.includes(eId)) return true;
            if (srStr && idsLower.includes(srStr)) return true;

            // 2. Numeric / leading zero match
            const bNum = parseInt(bId, 10);
            for (const colVal of cellValues) {
              const colNum = parseInt(colVal, 10);
              if (!isNaN(colNum) && !isNaN(bNum) && colNum === bNum) return true;
              if (row.srNo !== undefined && colNum === row.srNo) return true;
            }

            // 3. Name Match
            for (const colVal of cellValues) {
              if (colVal.length >= 3 && isNameMatch(colVal, row.name)) return true;
            }

            return false;
          });

          if (!matchedRow) return row;

          updatedCount++;
          if (!firstUpdatedEmpId) firstUpdatedEmpId = row.employeeId;
          const updatedAttendance = { ...row.dailyAttendance };

          dayColIndices.forEach(({ day, colIdx }) => {
            const rawVal = String(matchedRow[colIdx] || '').trim().toUpperCase();
            if (['P', 'HD', 'OD', 'WO', 'H', 'A', 'CL', 'ML', 'LWP'].includes(rawVal)) {
              updatedAttendance[day] = rawVal as AttendanceStatus;
            }
          });

          return {
            ...row,
            dailyAttendance: updatedAttendance,
          };
        });
      });

      toast({
        title: 'Excel Imported to Spreadsheet 🟢',
        description: `Successfully loaded attendance data for ${updatedCount} staff members from ${file.name}. Review and scroll through all staff below.`,
      });
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Import Failed',
        description: (err instanceof Error ? err.message : String(err)) || 'Failed to read uploaded Excel file.',
      });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // Download Matrix with Real Excel Formulas
  const handleDownloadExcel = () => {
    const holidaysList = holidays?.holidays || [];

    const headers = [
      'Sr',
      'Staff ID',
      'Name',
      'Designation',
      'Department / Group',
      'Contract Type',
    ];

    for (let d = 1; d <= totalDays; d++) {
      headers.push(`Day ${d}`);
    }

    // Attendance Summary Headers
    headers.push(
      'Present (P)',
      'Half Day (HD)',
      'On Duty (OD)',
      'Week Off (WO)',
      'Holiday (H)',
      'Absent (A)',
      'Casual Leave (CL)',
      'Medical Leave (ML)',
      'Break Days',
      'LWP',
      'Payable Days*'
    );

    // Salary Calculation Headers
    headers.push('Base Salary', 'Prorated Basic*');

    activeEarnings.forEach((e) => {
      headers.push(`${e.name}*`);
    });

    headers.push('Gross Salary*');

    activeDeductions.forEach((d) => {
      headers.push(`${d.name}*`);
    });

    headers.push('Total Deductions*', 'Net Pay*');

    const startDayCol = 'G'; // 7th column (0-indexed 6)
    const endDayCol = getColumnLetter(6 + totalDays - 1);

    const dataRows: any[] = [];

    calculatedRows.forEach((r, idx) => {
      const excelRowNumber = idx + 2; // Row 1 is header

      const rowValues: any[] = [
        r.srNo,
        r.biometricId,
        r.name,
        r.designation,
        r.groupName,
        r.contractEndDate ? `${r.contractType} (Ends ${r.contractEndDate})` : r.contractType,
      ];

      // Day 1 to Day N
      for (let d = 1; d <= totalDays; d++) {
        rowValues.push(r.dailyAttendance[d] || 'P');
      }

      // Attendance Formula Column Coordinates
      const colPresent = getColumnLetter(6 + totalDays);
      const colHD = getColumnLetter(6 + totalDays + 1);
      const colOD = getColumnLetter(6 + totalDays + 2);
      const colWO = getColumnLetter(6 + totalDays + 3);
      const colH = getColumnLetter(6 + totalDays + 4);
      const colA = getColumnLetter(6 + totalDays + 5);
      const colCL = getColumnLetter(6 + totalDays + 6);
      const colML = getColumnLetter(6 + totalDays + 7);
      const colBreak = getColumnLetter(6 + totalDays + 8);
      const colLWP = getColumnLetter(6 + totalDays + 9);
      const colPayable = getColumnLetter(6 + totalDays + 10);

      // Add Attendance Formulas with Override Support
      const payableFormula = r.overrides?.formulas?.['PayableDays']
        ? r.overrides.formulas['PayableDays'].replace(/^=/, '')
        : `MAX(0, ${colPresent}${excelRowNumber} + (${colHD}${excelRowNumber}*0.5) + ${colOD}${excelRowNumber} + ${colWO}${excelRowNumber} + ${colH}${excelRowNumber} + ${colCL}${excelRowNumber} + ${colML}${excelRowNumber} - ${colBreak}${excelRowNumber})`;

      rowValues.push(
        { t: 'n', f: `COUNTIF(${startDayCol}${excelRowNumber}:${endDayCol}${excelRowNumber}, "P")`, v: r.presentCount },
        { t: 'n', f: `COUNTIF(${startDayCol}${excelRowNumber}:${endDayCol}${excelRowNumber}, "HD")`, v: r.halfDayCount },
        { t: 'n', f: `COUNTIF(${startDayCol}${excelRowNumber}:${endDayCol}${excelRowNumber}, "OD")`, v: r.onDutyCount },
        { t: 'n', f: `COUNTIF(${startDayCol}${excelRowNumber}:${endDayCol}${excelRowNumber}, "WO")`, v: r.sundayCount },
        { t: 'n', f: `COUNTIF(${startDayCol}${excelRowNumber}:${endDayCol}${excelRowNumber}, "H")`, v: r.holidayCount },
        { t: 'n', f: `COUNTIF(${startDayCol}${excelRowNumber}:${endDayCol}${excelRowNumber}, "A")`, v: r.absentCount },
        { t: 'n', f: `COUNTIF(${startDayCol}${excelRowNumber}:${endDayCol}${excelRowNumber}, "CL")`, v: r.clCount },
        { t: 'n', f: `COUNTIF(${startDayCol}${excelRowNumber}:${endDayCol}${excelRowNumber}, "ML")`, v: r.mlCount },
        r.breakDays,
        { t: 'n', f: `COUNTIF(${startDayCol}${excelRowNumber}:${endDayCol}${excelRowNumber}, "LWP") + ${colA}${excelRowNumber}`, v: r.totalLwp },
        {
          t: 'n',
          f: payableFormula,
          v: r.payableDays,
        }
      );

      // Salary Formulas
      const colBaseSalary = getColumnLetter(6 + totalDays + 11);
      const colProratedBasic = getColumnLetter(6 + totalDays + 12);

      // Applied Structure Detection for Excel Export
      const empStructure = r.salaryStructureId
        ? (salaryStructures || []).find((s) => s.id === r.salaryStructureId)
        : null;
      const hasStructure = Boolean(empStructure);

      const hasEpfInStructure = hasStructure && Boolean(
        (empStructure?.deductions || []).some((d) => d.name.toLowerCase().includes('epf')) ||
        (empStructure?.earnings || []).some((e) => e.name.toLowerCase().includes('epf'))
      );

      const hasEsiInStructure = hasStructure && Boolean(
        (empStructure?.deductions || []).some((d) => d.name.toLowerCase().includes('esi')) ||
        (empStructure?.earnings || []).some((e) => e.name.toLowerCase().includes('esi'))
      );

      // Base Salary (Locked Master)
      rowValues.push({
        t: 'n',
        v: r.baseAmount,
        s: { locked: true },
      });

      // Prorated Basic Formula (with override support)
      const proratedFormula = r.overrides?.formulas?.['ProratedBasic']
        ? r.overrides.formulas['ProratedBasic'].replace(/^=/, '')
        : r.calculationSource === 'Daily Wage'
          ? `ROUND(${colBaseSalary}${excelRowNumber} * ${colPayable}${excelRowNumber}, 0)`
          : `ROUND((${colBaseSalary}${excelRowNumber} / ${totalDays}) * ${colPayable}${excelRowNumber}, 0)`;

      rowValues.push({
        t: 'n',
        f: proratedFormula,
        v: r.proratedBasic,
      });

      // Earnings Formulas (with override support)
      let currentColIdx = 6 + totalDays + 13;
      const earningCols: string[] = [];

      activeEarnings.forEach((e) => {
        const colLetter = getColumnLetter(currentColIdx);
        earningCols.push(colLetter);

        const compVal = Number(r.earnings[e.code]) || 0;
        const customFormula = r.overrides?.formulas?.[e.code];
        const val = r.calculatedEarningsList.find((ce) => ce.code === e.code)?.amount || 0;

        if (customFormula) {
          rowValues.push({
            t: 'n',
            f: customFormula.replace(/^=/, ''),
            v: val,
          });
        } else if (e.code === 'EMPLOYER_EPF') {
          if (!hasEpfInStructure) {
            rowValues.push({ t: 'n', f: '0', v: 0 });
          } else {
            rowValues.push({
              t: 'n',
              f: `IF(${colProratedBasic}${excelRowNumber}>=15000, 1800, ROUND(MIN(${colProratedBasic}${excelRowNumber}, 15000)*0.12, 0))`,
              v: val,
            });
          }
        } else if (e.code === 'EMPLOYER_ESI') {
          if (!hasEsiInStructure) {
            rowValues.push({ t: 'n', f: '0', v: 0 });
          } else {
            rowValues.push({
              t: 'n',
              f: `IF(${colProratedBasic}${excelRowNumber}<=21000, ROUND(${colProratedBasic}${excelRowNumber}*0.0325, 0), 0)`,
              v: val,
            });
          }
        } else if (e.calculationType === 'Percentage') {
          rowValues.push({
            t: 'n',
            f: `ROUND(${colProratedBasic}${excelRowNumber} * ${compVal} / 100, 0)`,
            v: val,
          });
        } else {
          rowValues.push({
            t: 'n',
            f: e.isAttendanceBased
              ? `ROUND((${compVal}/${totalDays}) * ${colPayable}${excelRowNumber}, 0)`
              : `${compVal}`,
            v: val,
          });
        }
        currentColIdx++;
      });

      // Gross Salary Formula (with override support)
      const colGross = getColumnLetter(currentColIdx);
      const grossFormula = r.overrides?.formulas?.['GrossSalary']
        ? r.overrides.formulas['GrossSalary'].replace(/^=/, '')
        : earningCols.length > 0
          ? `${colProratedBasic}${excelRowNumber} + SUM(${earningCols[0]}${excelRowNumber}:${earningCols[earningCols.length - 1]}${excelRowNumber})`
          : `${colProratedBasic}${excelRowNumber}`;

      rowValues.push({
        t: 'n',
        f: grossFormula,
        v: r.grossSalary,
      });
      currentColIdx++;

      // Deductions Formulas (Statutory EPF @ 12%, ceiling cap ₹15,000 => ₹1,800 max)
      const deductionCols: string[] = [];
      const epfRate = (formulaSettings.epfDeductionRate || 12) / 100;
      const epfCap = formulaSettings.epfCeilingCap || 15000;
      const epfMax = Math.round(epfCap * epfRate); // 1800

      activeDeductions.forEach((d) => {
        const colLetter = getColumnLetter(currentColIdx);
        deductionCols.push(colLetter);

        const compVal = Number(r.deductions[d.code]) || 0;
        const customFormula = r.overrides?.formulas?.[d.code];
        const val = r.calculatedDeductionsList.find((cd) => cd.code === d.code)?.amount || 0;

        if (customFormula) {
          rowValues.push({
            t: 'n',
            f: customFormula.replace(/^=/, ''),
            v: val,
          });
        } else if (d.code === 'EPF') {
          if (!hasEpfInStructure) {
            rowValues.push({ t: 'n', f: '0', v: 0 });
          } else {
            // Statutory EPF deduction at 12%
            rowValues.push({
              t: 'n',
              f: `IF(${colProratedBasic}${excelRowNumber}>=${epfCap}, ${epfMax}, ROUND(MIN(${colProratedBasic}${excelRowNumber}, ${epfCap})*${epfRate}, 0))`,
              v: val,
            });
          }
        } else if (d.code === 'ESI') {
          if (!hasEsiInStructure) {
            rowValues.push({ t: 'n', f: '0', v: 0 });
          } else {
            const esiRate = (formulaSettings.esiDeductionRate || 0.75) / 100;
            const esiCap = formulaSettings.esiCeilingCap || 21000;
            rowValues.push({
              t: 'n',
              f: `IF(${colProratedBasic}${excelRowNumber}<=${esiCap}, ROUND(${colProratedBasic}${excelRowNumber}*${esiRate}, 0), 0)`,
              v: val,
            });
          }
        } else if (d.calculationType === 'Percentage') {
          rowValues.push({
            t: 'n',
            f: `ROUND(${colProratedBasic}${excelRowNumber} * ${compVal} / 100, 0)`,
            v: val,
          });
        } else {
          rowValues.push(compVal);
        }
        currentColIdx++;
      });

      // Total Deductions Formula (with override support)
      const colTotalDeductions = getColumnLetter(currentColIdx);
      const deductionsSumRange = r.overrides?.formulas?.['TotalDeductions']
        ? r.overrides.formulas['TotalDeductions'].replace(/^=/, '')
        : deductionCols.length > 0
          ? `SUM(${deductionCols[0]}${excelRowNumber}:${deductionCols[deductionCols.length - 1]}${excelRowNumber})`
          : '0';

      rowValues.push({
        t: 'n',
        f: deductionsSumRange,
        v: r.totalDeductionsSum,
      });
      currentColIdx++;

      // Net Pay Formula (with override support)
      const netPayFormula = r.overrides?.formulas?.['NetPay']
        ? r.overrides.formulas['NetPay'].replace(/^=/, '')
        : `MAX(0, ${colGross}${excelRowNumber} - ${colTotalDeductions}${excelRowNumber})`;

      rowValues.push({
        t: 'n',
        f: netPayFormula,
        v: r.netSalary,
      });

      dataRows.push(rowValues);
    });

    const ws = XLSX.utils.aoa_to_sheet([headers, ...dataRows]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Attendance & Salary Matrix');
    XLSX.writeFile(
      wb,
      `Attendance_Salary_Formulas_${format(new Date(year, month - 1), 'MMM_yyyy')}.xlsx`
    );

    toast({
      title: 'Spreadsheet Exported',
      description: 'Downloaded Excel file with live formulas for EPF (12%), ESI (0.75%), HRA, DA, deductions, overrides, and net salary.',
    });
  };

  // Update Attendance in Individual Record (Single Employee)
  const handleUpdateSingleIndividualAttendance = async (empId: string): Promise<boolean> => {
    if (!empId || !firestore || !currentUser) return false;
    const targetRow = calculatedRows.find((r) => r.employeeId === empId);
    if (!targetRow) return false;

    setIsUpdatingIndividual(true);
    try {
      const branchId = branchRootId || currentUserProfile?.branchId || currentUser?.uid;
      const monthPrefix = `${year}-${month.toString().padStart(2, '0')}`;

      const protectedSalary = (salaries || []).find(s => s.branchId === branchId && s.employeeId === empId && s.month === month && s.year === year && (s.isLocked || s.status !== 'draft'));
      if (protectedSalary) throw new Error('Salary is locked or no longer a draft. Use the authorized correction workflow.');
      // 1. Build BiometricRecord[] for this employee for all days of the month
      const empBiometricRecords: BiometricRecord[] = [];
      for (let d = 1; d <= totalDays; d++) {
        const dateStr = `${monthPrefix}-${d.toString().padStart(2, '0')}`;
        const st = targetRow.dailyAttendance[d] || 'A';
        const punchDetail = individualPunchDetails[dateStr] || {};

        empBiometricRecords.push({
          employeeId: targetRow.employeeId,
          name: targetRow.name,
          date: dateStr,
          ...(punchDetail.inTime ? { inTime: punchDetail.inTime } : {}),
          ...(punchDetail.outTime ? { outTime: punchDetail.outTime } : {}),
          status: st,
          isHalfDay: st === 'HD',
          isOnDuty: st === 'OD',
          remarks: punchDetail.remarks || `Individual attendance update (${st})`,
        });
      }

      // Merge with existing biometric data so other employees/months are preserved
      const existingRecords = initialRecords || [];
      const otherRecords = existingRecords.filter(
        (r) => !(r.employeeId === targetRow.employeeId && r.date.startsWith(monthPrefix))
      );
      await saveBiometricData([...otherRecords, ...empBiometricRecords]);

      // 2. Also update/create this employee's draft salary record in Firestore
      if (firestore && currentUser) {
        const existingSalary = (salaries || []).find(
          (s) => s.branchId === branchId && s.employeeId === targetRow.employeeId && s.month === month && s.year === year
        );
        const sid = existingSalary ? existingSalary.id : `attendance-${encodeURIComponent(branchId)}-${encodeURIComponent(targetRow.employeeId)}-${year}-${month}`;
        const docRef = doc(firestore, 'salaries', sid);

        const salaryEarnings = targetRow.calculatedEarningsList.map((ce) => ({
          name: ce.name,
          value: ce.amount,
          isApplicable: ce.amount > 0,
        }));
        const salaryDeductions = targetRow.calculatedDeductionsList.map((cd) => ({
          name: cd.name,
          value: cd.amount,
          isApplicable: cd.amount > 0,
        }));
        const epfVal = targetRow.calculatedDeductionsList.find((d) => d.code === 'EPF')?.amount || 0;
        const esiVal = targetRow.calculatedDeductionsList.find((d) => d.code === 'ESI')?.amount || 0;
        const otherDedVal = Math.max(0, targetRow.totalDeductionsSum - epfVal - esiVal);
        const savedAt = new Date().toISOString();
        const calcInputFingerprint = buildCalcInputFingerprint({
          employeeId: targetRow.employeeId,
          month,
          year,
          amount: targetRow.baseAmount,
          calculationSource: targetRow.calculationSource,
          salaryStructureId: targetRow.salaryStructureId,
          structure: {
            structure: (salaryStructures || []).find((s) => s.id === targetRow.salaryStructureId) || null,
            overrides: targetRow.overrides || null,
          },
          totalDays,
          cl: targetRow.clCount,
          ml: targetRow.mlCount,
          lwp: targetRow.totalLwp,
          breakDays: targetRow.breakDays,
          od: 0,
          hd: 0,
          attendanceSavedAt: savedAt,
          payrollDate: `${year}-${String(month).padStart(2, '0')}-01`,
        });

        const draftSalary: Partial<Salary> = {
          id: sid,
          employeeId: targetRow.employeeId,
          branchId,
          month,
          year,
          totalDays,
          payableDays: targetRow.payableDays,
          breakDays: targetRow.breakDays,
          attendanceSavedAt: savedAt,
          attendanceVerificationStatus: 'verified',
          attendanceVerifiedAt: savedAt,
          attendanceVerifiedBy: currentUser.uid,
          calcInputFingerprint,
          lwp: targetRow.totalLwp,
          cl: targetRow.clCount,
          ml: targetRow.mlCount,
          baseAmount: targetRow.baseAmount,
          basicSalary: targetRow.proratedBasic,
          grossSalary: targetRow.grossSalary,
          epfDeduction: epfVal,
          esiDeduction: esiVal,
          otherDeductions: otherDedVal,
          netSalary: targetRow.netSalary,
          earnings: salaryEarnings as any,
          deductions: salaryDeductions as any,
          status: existingSalary?.status || 'draft',
          createdBy: existingSalary?.createdBy || currentUser.uid,
          isLocked: true,
          description: `Individual attendance updated (${targetRow.payableDays} payable days, ₹${targetRow.netSalary.toLocaleString('en-IN')} net pay)${targetRow.overrides ? ' [Overrides Active]' : ''}`,
        };

        await runTransaction(firestore, async tx => {
          const latest = await tx.get(docRef);
          if (latest.exists() && (latest.data().branchId !== branchId || latest.data().isLocked || latest.data().status !== 'draft')) throw new Error('Salary changed or is protected. Refresh and retry.');
          tx.set(docRef, draftSalary, { merge: true });
        });
      }

      manuallyUnlockedIdsRef.current.delete(targetRow.employeeId);
      localLockedIdsRef.current.add(targetRow.employeeId);
      setLockedEmpIds((prev) => new Set(prev).add(targetRow.employeeId));
      setIsSheetLocked(true);

      toast({
        title: 'Individual Attendance Record Updated! 🟢',
        description: `Updated & locked attendance record and draft salary for ${targetRow.name} (${targetRow.payableDays} payable days, ₹${targetRow.netSalary.toLocaleString('en-IN')} net pay).`,
      });
      return true;
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Update Failed',
        description: (err instanceof Error ? err.message : String(err)) || 'Could not update individual attendance record.',
      });
      return false;
    } finally {
      setIsUpdatingIndividual(false);
    }
  };

  // Push calculated attendance and payroll inputs to Salary Desk. Approved/locked periods are immutable.
  const handleUpdateAppDirectlyFromSheet = async () => {
    if (!firestore || !currentUser) {
      toast({
        variant: 'destructive',
        title: 'Authentication Error',
        description: 'Please make sure you are logged in to commit changes.',
      });
      return;
    }

    setIsSyncingToApp(true);
    try {
      const branchId = branchRootId || currentUserProfile?.branchId || currentUser.uid;

      // 1. Build Biometric Records from Sheet
      const biometricRecordsToSave: BiometricRecord[] = [];

      calculatedRows.forEach((row) => {
        for (let d = 1; d <= totalDays; d++) {
          const dateStr = `${year}-${month.toString().padStart(2, '0')}-${d.toString().padStart(2, '0')}`;
          const st = row.dailyAttendance[d] || 'P';

          const sourcePunch = biometricRecords.find(
            (record) => record.employeeId === row.employeeId && record.date === dateStr
          );
          biometricRecordsToSave.push({
            employeeId: row.employeeId,
            name: row.name,
            date: dateStr,
            // Keep actual terminal times when available; never fabricate punch times
            // from a status cell or a manual attendance correction.
            ...(sourcePunch?.inTime ? { inTime: sourcePunch.inTime } : {}),
            ...(sourcePunch?.outTime ? { outTime: sourcePunch.outTime } : {}),
            ...(sourcePunch?.sourceBiometricId ? { sourceBiometricId: sourcePunch.sourceBiometricId } : {}),
            status: st,
            isHalfDay: st === 'HD',
            isOnDuty: st === 'OD',
            remarks: `Spreadsheet update (${st})`,
          });
        }
      });

      // Save Biometric attendance data in database
      await saveBiometricData(biometricRecordsToSave);

      // 2. Batch commit Draft Salaries to Firestore `salaries`
      const pendingWrites: { ref: ReturnType<typeof doc>; data: Partial<Salary> }[] = [];

      let protectedSalaryCount = 0;
      calculatedRows.forEach((row) => {
        const existingSalary = (salaries || []).find(
          (s) => s.branchId === branchId && s.employeeId === row.employeeId && s.month === month && s.year === year
        );
        // Attendance can still be refreshed, but a finalized/locked payroll period
        // must never be silently rewritten by a later biometric pull.
        if (existingSalary && (existingSalary.status !== 'draft' || existingSalary.isLocked)) {
          protectedSalaryCount += 1;
          return;
        }

        const sid = existingSalary ? existingSalary.id : `attendance-${encodeURIComponent(branchId)}-${encodeURIComponent(row.employeeId)}-${year}-${month}`;
        const docRef = doc(firestore, 'salaries', sid);

        // Map calculated earnings & deductions to structured arrays
        const salaryEarnings = row.calculatedEarningsList.map((ce) => ({
          name: ce.name,
          value: ce.amount,
          isApplicable: ce.amount > 0,
        }));

        const salaryDeductions = row.calculatedDeductionsList.map((cd) => ({
          name: cd.name,
          value: cd.amount,
          isApplicable: cd.amount > 0,
        }));

        const epfVal = row.calculatedDeductionsList.find(d => d.code === 'EPF')?.amount || 0;
        const esiVal = row.calculatedDeductionsList.find(d => d.code === 'ESI')?.amount || 0;
        const otherDedVal = Math.max(0, row.totalDeductionsSum - epfVal - esiVal);
        const savedAt = new Date().toISOString();
        const calcInputFingerprint = buildCalcInputFingerprint({
          employeeId: row.employeeId,
          month,
          year,
          amount: row.baseAmount,
          calculationSource: row.calculationSource,
          salaryStructureId: row.salaryStructureId,
          structure: {
            structure: (salaryStructures || []).find((s) => s.id === row.salaryStructureId) || null,
            overrides: row.overrides || null,
          },
          totalDays,
          cl: row.clCount,
          ml: row.mlCount,
          lwp: row.totalLwp,
          breakDays: row.breakDays,
          od: 0,
          hd: 0,
          attendanceSavedAt: savedAt,
          payrollDate: `${year}-${String(month).padStart(2, '0')}-01`,
        });

        const draftSalary: Partial<Salary> = {
          id: sid,
          employeeId: row.employeeId,
          branchId,
          month,
          year,
          totalDays,
          payableDays: row.payableDays,
          breakDays: row.breakDays,
          attendanceSavedAt: savedAt,
          attendanceVerificationStatus: 'verified',
          attendanceVerifiedAt: savedAt,
          attendanceVerifiedBy: currentUser.uid,
          calcInputFingerprint,
          lwp: row.totalLwp,
          cl: row.clCount,
          ml: row.mlCount,
          baseAmount: row.baseAmount,
          basicSalary: row.proratedBasic,
          grossSalary: row.grossSalary,
          epfDeduction: epfVal,
          esiDeduction: esiVal,
          otherDeductions: otherDedVal,
          netSalary: row.netSalary,
          earnings: salaryEarnings as any,
          deductions: salaryDeductions as any,
          status: existingSalary?.status || 'draft',
          createdBy: existingSalary?.createdBy || currentUser.uid,
          isLocked: true,
          description: `Updated directly from In-App Spreadsheet ( ${row.payableDays} payable days, ₹${row.netSalary.toLocaleString('en-IN')} net pay)${row.overrides ? ' [Component Overrides Applied]' : ''}`,
        };

        pendingWrites.push({ ref: docRef, data: draftSalary });
      });

      await runTransaction(firestore, async tx => {
        const snapshots = await Promise.all(pendingWrites.map(w => tx.get(w.ref)));
        snapshots.forEach(snapshot => {
          if (snapshot.exists() && (snapshot.data().branchId !== branchId || snapshot.data().isLocked || snapshot.data().status !== 'draft')) throw new Error('A salary changed or is protected. Refresh and retry.');
        });
        pendingWrites.forEach(w => tx.set(w.ref, w.data, { merge: true }));
      });

      const nextLocked = new Set(lockedEmpIds);
      calculatedRows.forEach((r) => {
        manuallyUnlockedIdsRef.current.delete(r.employeeId);
        localLockedIdsRef.current.add(r.employeeId);
        nextLocked.add(r.employeeId);
      });
      setLockedEmpIds(nextLocked);
      setIsSheetLocked(true);

      toast({
        title: 'Attendance Pushed to Salary Desk',
        description: `Updated & locked ${calculatedRows.length - protectedSalaryCount} draft payroll records. ${protectedSalaryCount} approved/locked records were protected from changes. Final approval remains in Salary Desk.`,
      });

      if (onSyncComplete) onSyncComplete();
    } catch (e: unknown) {
      toast({
        variant: 'destructive',
        title: 'Sync Failed',
        description: (e instanceof Error ? e.message : String(e)) || 'Failed to update app database from spreadsheet.',
      });
    } finally {
      setIsSyncingToApp(false);
    }
  };

  const handleUnlockSheet = async (targetEmployeeId?: string) => {
    try {
      if (firestore) {
        const targets = (salaries || []).filter(
          (s) =>
            s.month === month &&
            s.year === year &&
            s.isLocked &&
            s.status === 'draft' &&
            s.branchId === (branchRootId || currentUserProfile?.branchId || currentUser?.uid) &&
            (!targetEmployeeId || s.employeeId === targetEmployeeId)
        );
        if (targets.length > 0) {
          const batch = writeBatch(firestore);
          targets.forEach((s) => {
            batch.set(doc(firestore, 'salaries', s.id), { isLocked: false, attendanceVerificationStatus: 'unverified' }, { merge: true });
          });
          await batch.commit();
        }
      }
      if (targetEmployeeId) {
        localLockedIdsRef.current.delete(targetEmployeeId);
        manuallyUnlockedIdsRef.current.add(targetEmployeeId);
        setLockedEmpIds((prev) => {
          const next = new Set(prev);
          next.delete(targetEmployeeId);
          setIsSheetLocked(next.size > 0);
          return next;
        });
      } else {
        rows.forEach((r) => manuallyUnlockedIdsRef.current.add(r.employeeId));
        localLockedIdsRef.current.forEach((id) => manuallyUnlockedIdsRef.current.add(id));
        localLockedIdsRef.current.clear();
        setLockedEmpIds(new Set());
        setIsSheetLocked(false);
      }
      toast({
        title: 'Attendance Matrix Unlocked',
        description: targetEmployeeId
          ? 'Employee attendance record unlocked for editing.'
          : 'Attendance matrix unlocked for editing.',
      });
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Unlock Failed',
        description: (err instanceof Error ? err.message : String(err)) || 'Could not unlock attendance records.',
      });
    }
  };

  const getStatusBadgeClass = (status: AttendanceStatus) => {
    switch (status) {
      case 'P':
        return 'bg-emerald-500 hover:bg-emerald-600 text-white';
      case 'HD':
        return 'bg-amber-500 hover:bg-amber-600 text-white';
      case 'OD':
        return 'bg-sky-500 hover:bg-sky-600 text-white';
      case 'WO':
        return 'bg-slate-400 hover:bg-slate-500 text-white';
      case 'H':
        return 'bg-purple-500 hover:bg-purple-600 text-white';
      case 'CL':
        return 'bg-teal-600 hover:bg-teal-700 text-white';
      case 'ML':
        return 'bg-cyan-600 hover:bg-cyan-700 text-white';
      case 'LWP':
        return 'bg-rose-600 hover:bg-rose-700 text-white';
      case 'A':
      default:
        return 'bg-red-500 hover:bg-red-600 text-white';
    }
  };

  const content = (
    <div
      className={cn(
        'flex flex-col bg-slate-50/95 text-slate-900 overflow-hidden',
        isFullscreen ? 'fixed inset-0 z-50 h-screen w-screen' : 'h-[92vh] max-h-[92vh] w-full rounded-3xl'
      )}
    >
      {/* Top Header Bar */}
      <div className="bg-slate-900 text-white px-6 py-4 flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 shrink-0">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-2xl bg-indigo-600/30 border border-indigo-500/40 text-indigo-400">
            <FileSpreadsheet className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-black tracking-tight">Interactive Attendance & Salary Control Sheet</h2>
              <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/30 font-black text-[9px] uppercase px-2 py-0.5">
                Formula Engine Active
              </Badge>
            </div>
            <p className="text-xs text-slate-400 font-medium">
              Live biometric attendance • Shift and rule-based calculations • Controlled push to Salary Desk
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => handleOpenIndividualModal()}
            className="h-9 rounded-xl font-bold text-xs gap-1.5 border-teal-500/50 text-teal-300 bg-teal-950/40 hover:bg-teal-900/60 hover:text-white transition-all shadow-xs"
            title="View and update individual staff attendance records"
          >
            <Fingerprint className="h-3.5 w-3.5 text-teal-400" />
            Individual Attendance
          </Button>

          <Button
            variant="ghost"
            size="icon"
            onClick={() => setIsFullscreen(!isFullscreen)}
            className="text-slate-300 hover:text-white hover:bg-slate-800 rounded-xl h-9 w-9"
            title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen View'}
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </Button>

          {!isEmbedded && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setOpen(false)}
              className="bg-transparent border-slate-700 text-slate-200 hover:bg-rose-500 hover:text-white hover:border-rose-500 rounded-xl font-bold h-9 gap-1.5"
            >
              <X className="h-4 w-4" />
              Exit Sheet
            </Button>
          )}
        </div>
      </div>

      {/* Controls & Formula Bar Toolbar */}
      <div className="bg-white border-b px-6 py-3 space-y-3 shrink-0 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          {/* Left: Period & File Operations */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <Select value={month.toString()} onValueChange={(v) => commitPeriod(Number(v), year)}>
                <SelectTrigger className="h-9 w-32 rounded-xl font-black text-xs">
                  <SelectValue placeholder="Month" />
                </SelectTrigger>
                <SelectContent>
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                    <SelectItem key={m} value={m.toString()} className="font-bold text-xs">
                      {format(new Date(2024, m - 1, 1), 'MMMM')}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={year.toString()} onValueChange={(v) => commitPeriod(month, Number(v))}>
                <SelectTrigger className="h-9 w-24 rounded-xl font-black text-xs">
                  <SelectValue placeholder="Year" />
                </SelectTrigger>
                <SelectContent>
                  {[year - 1, year, year + 1].map((y) => (
                    <SelectItem key={y} value={y.toString()} className="font-bold text-xs">
                      {y}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="h-6 w-px bg-slate-200" />

            {/* Upload Excel Button */}
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              ref={fileInputRef}
              onChange={handleUploadExcelFile}
              className="hidden"
            />
            <Button
              variant="outline"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              className="h-9 rounded-xl font-bold text-xs gap-1.5 border-indigo-200 text-indigo-700 hover:bg-indigo-50"
            >
              <Upload className="h-3.5 w-3.5" />
              Open Excel File (.xlsx)
            </Button>

            {/* Download Matrix with Formulas */}
            <Button
              variant="outline"
              size="sm"
              onClick={handleDownloadExcel}
              className="h-9 rounded-xl font-bold text-xs gap-1.5 border-slate-200 hover:bg-slate-100"
            >
              <Download className="h-3.5 w-3.5" />
              Export .xlsx With Formulas
            </Button>

            {/* Sync Biometric Attendance Button */}
            <Button
              variant="outline"
              size="sm"
              onClick={handleSyncFromBiometricLogs}
              disabled={isBiometricSyncing}
              className="h-9 rounded-xl font-bold text-xs gap-1.5 border-emerald-300 text-emerald-800 bg-emerald-50/60 hover:bg-emerald-100/80"
              title="Auto-fill attendance matrix (P, HD, OD, WO, H, A, Break, LWP) from biometric logs"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', isBiometricSyncing && 'animate-spin text-emerald-600')} />
              {isBiometricSyncing ? 'Syncing...' : 'Sync Biometric'}
            </Button>

            {/* Individual Staff Attendance Record Modal */}
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleOpenIndividualModal()}
              className="h-9 rounded-xl font-bold text-xs gap-1.5 border-teal-300 text-teal-800 bg-teal-50/70 hover:bg-teal-100/90 shadow-2xs"
              title="Inspect and update individual staff attendance records"
            >
              <Fingerprint className="h-3.5 w-3.5 text-teal-600" />
              Individual Attendance
            </Button>

            {/* Formulas & Calculation Settings (EPF 24%) Button */}
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsFormulaSettingsOpen(true)}
              className="h-9 rounded-xl font-bold text-xs gap-1.5 border-purple-200 text-purple-700 bg-purple-50/50 hover:bg-purple-100/70"
              title="Configure Statutory Formulas (EPF 24%), Ceiling Caps, and Recalculate"
            >
              <Calculator className="h-3.5 w-3.5" />
              Formulas & EPF
              <Badge className="bg-purple-600 text-white text-[9px] px-1.5 py-0 h-4 font-mono font-black">24%</Badge>
            </Button>

            {/* Reset Overrides Button (Shown if any row has overrides) */}
            {rows.some((r) => r.overrides && Object.keys(r.overrides).length > 0) && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleClearAllOverrides}
                className="h-9 rounded-xl font-bold text-xs gap-1 text-amber-700 border-amber-300 bg-amber-50 hover:bg-amber-100"
                title="Clear all manual component and formula overrides"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Overrides
              </Button>
            )}
          </div>

          {/* Right: Search, Filter, Structure Toggle, and SYNC BUTTON */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="h-3.5 w-3.5 absolute left-3 top-3 text-slate-400" />
              <Input
                placeholder="Search staff / ID..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-9 w-44 pl-8 rounded-xl font-medium text-xs bg-slate-50"
              />
            </div>

            {distinctGroups.length > 1 && (
              <Select value={filterGroup} onValueChange={setFilterGroup}>
                <SelectTrigger className="h-9 w-32 rounded-xl font-bold text-xs bg-slate-50">
                  <SelectValue placeholder="Group" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Groups</SelectItem>
                  {distinctGroups.map((g) => (
                    <SelectItem key={g} value={g}>
                      {g}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            {/* Toggle: Hide components not in salary structure */}
            <div
              className="flex items-center gap-1.5 bg-slate-100 px-2.5 py-1 rounded-xl cursor-pointer hover:bg-slate-200/80 transition-colors"
              onClick={() => setHideUnusedComponents(!hideUnusedComponents)}
              title="Only show columns for components that exist in active salary structures"
            >
              {hideUnusedComponents ? (
                <EyeOff className="h-3.5 w-3.5 text-indigo-600" />
              ) : (
                <Eye className="h-3.5 w-3.5 text-slate-500" />
              )}
              <span className="text-[10px] font-black uppercase text-slate-700">
                {hideUnusedComponents ? 'Only Applied Structures' : 'Show All Components'}
              </span>
            </div>

            {/* Controlled hand-off: attendance calculations become Salary Desk drafts, never approvals. */}
            {isSheetLocked && (
              <Button
                type="button"
                variant="outline"
                onClick={() => handleUnlockSheet()}
                className="h-10 px-4 rounded-2xl font-black text-xs uppercase tracking-wider border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 gap-1.5"
                title="Unlock Attendance Matrix for editing"
              >
                <Unlock className="h-4 w-4" />
                Unlock
              </Button>
            )}
            <Button
              onClick={handleUpdateAppDirectlyFromSheet}
              disabled={isSyncingToApp || isSheetLocked}
              className="h-10 px-5 rounded-2xl font-black text-xs uppercase tracking-wider bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg hover:shadow-emerald-200 gap-2 transition-all active:scale-95"
            >
              {isSyncingToApp ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin mr-1" />
                  Pushing to Salary Desk...
                </>
              ) : isSheetLocked ? (
                <>
                  <Lock className="h-4 w-4 text-emerald-200" />
                  Locked (Sent to Salary)
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4 text-emerald-200" />
                  Push to Salary Desk
                </>
              )}
            </Button>
          </div>
        </div>

        {/* Interactive Formula Bar */}
        <div className="flex items-center gap-3 bg-slate-50 p-2 rounded-2xl border border-slate-200">
          <div className="flex items-center gap-1.5 px-3 py-1 bg-white rounded-xl border border-slate-200 font-mono font-black text-xs text-primary shadow-xs">
            <span>fx</span>
            <span className="text-slate-400">|</span>
            <span>{selectedCell?.coord || 'A1'}</span>
          </div>
          <div className="flex-1 flex items-center gap-2 bg-white px-2.5 py-1 rounded-xl border border-slate-200 shadow-inner">
            <Input
              value={formulaBarInput}
              onChange={(e) => setFormulaBarInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleApplyFormulaBar();
              }}
              placeholder={
                selectedCell
                  ? `Edit formula or value for ${selectedCell.colLabel} (e.g. =Basic * 0.24, =Gross * 0.12, or ₹ amount)`
                  : 'Select any component cell below to inspect, override value, or apply formulas...'
              }
              className="h-7 text-xs font-mono border-0 shadow-none focus-visible:ring-0 px-1 text-slate-800 bg-transparent flex-1"
            />
            {selectedCell && (
              <Badge variant="outline" className="font-mono text-[9px] bg-slate-100 shrink-0">
                {selectedCell.colLabel}: {selectedCell.value}
              </Badge>
            )}
            <Button
              size="sm"
              onClick={handleApplyFormulaBar}
              disabled={!selectedCell || !formulaBarInput.trim()}
              className="h-7 px-3 text-[10px] font-black rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white shrink-0"
            >
              Apply fx
            </Button>
          </div>
          {/* Quick Status Legend / One-Click Set */}
          <div className="hidden lg:flex items-center gap-1 text-[10px] font-black">
            <span className="text-slate-400 mr-1 uppercase">Click cell to cycle:</span>
            {(['P', 'HD', 'OD', 'WO', 'H', 'A', 'CL', 'ML', 'LWP'] as AttendanceStatus[]).map((st) => (
              <span
                key={st}
                className={cn('px-1.5 py-0.5 rounded-md font-mono', getStatusBadgeClass(st))}
              >
                {st}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Main Spreadsheet Grid with Side Ribbon */}
      <div className="flex-1 flex overflow-hidden bg-white relative">
        <div ref={spreadsheetScrollRef} className="flex-1 overflow-auto p-2 scrollbar-thin scrollbar-thumb-emerald-400 scrollbar-track-slate-100">
          <Table className="text-xs border-collapse font-medium">
            <TableHeader className="sticky top-0 z-20 bg-slate-100 font-black shadow-xs">
              <TableRow className="border-b-2 border-slate-300">
                <TableHead className="w-12 text-center sticky left-0 z-30 bg-slate-100">Sr</TableHead>
                <TableHead className="w-32 sticky left-12 z-30 bg-slate-100">Staff Name & ID</TableHead>
                <TableHead className="w-24">Group</TableHead>

                {/* Day 1 to Day N Columns */}
                {Array.from({ length: totalDays }, (_, i) => i + 1).map((d) => {
                  const dateStr = `${year}-${month.toString().padStart(2, '0')}-${d.toString().padStart(2, '0')}`;
                  const isSunday = new Date(dateStr.replace(/-/g, '/')).getDay() === 0;
                  const isHoliday = (holidays?.holidays || []).includes(dateStr);

                  return (
                    <TableHead
                      key={d}
                      className={cn(
                        'w-10 p-1 text-center font-mono font-black text-[10px]',
                        isSunday && 'bg-slate-200/80 text-slate-800',
                        isHoliday && 'bg-purple-100 text-purple-900'
                      )}
                      title={`${dateStr}${isSunday ? ' (Sunday)' : ''}${isHoliday ? ' (Holiday)' : ''}`}
                    >
                      <div>D{d}</div>
                      <div className="text-[8px] font-normal text-slate-500">
                        {format(new Date(year, month - 1, d), 'EE')[0]}
                      </div>
                    </TableHead>
                  );
                })}

                {/* Attendance Formula Columns */}
                <TableHead className="w-14 text-center bg-emerald-50 text-emerald-900 border-l border-emerald-200">
                  P
                </TableHead>
                <TableHead className="w-14 text-center bg-amber-50 text-amber-900">HD</TableHead>
                <TableHead className="w-14 text-center bg-sky-50 text-sky-900">OD</TableHead>
                <TableHead className="w-14 text-center bg-slate-200 text-slate-900">WO</TableHead>
                <TableHead className="w-14 text-center bg-purple-50 text-purple-900">H</TableHead>
                <TableHead className="w-14 text-center bg-rose-50 text-rose-900">A</TableHead>
                <TableHead className="w-14 text-center bg-teal-50 text-teal-900 border-l border-teal-200">
                  CL
                </TableHead>
                <TableHead className="w-14 text-center bg-cyan-50 text-cyan-900">ML</TableHead>
                <TableHead className="w-16 text-center bg-orange-50 text-orange-900">Break</TableHead>
                <TableHead className="w-14 text-center bg-red-100 text-red-900">LWP</TableHead>
                <TableHead className="w-20 text-center bg-indigo-100 text-indigo-950 font-black border-r border-indigo-200">
                  Payable Days
                </TableHead>

                {/* Salary Formula Columns */}
                <TableHead className="w-28 text-right bg-slate-100 font-black">
                  <div className="flex items-center justify-end gap-1 text-slate-800">
                    <Lock className="h-2.5 w-2.5 text-slate-500" />
                    <span>Basic (Locked)</span>
                  </div>
                </TableHead>
                <TableHead className="w-28 text-right bg-blue-50 text-blue-950 font-black">
                  Prorated Basic
                </TableHead>

                {/* Active Dynamic Earnings Columns (HRA, DA, etc.) */}
                {activeEarnings.map((e) => (
                  <TableHead key={e.code} className="w-24 text-right bg-emerald-50 text-emerald-950">
                    {e.name}
                  </TableHead>
                ))}

                <TableHead className="w-28 text-right bg-indigo-50 text-indigo-950 font-black">
                  Gross Salary
                </TableHead>

                {/* Active Dynamic Deductions Columns (EPF, ESI, TDS, etc.) */}
                {activeDeductions.map((d) => (
                  <TableHead key={d.code} className="w-24 text-right bg-rose-50 text-rose-950">
                    <div className="flex items-center justify-end gap-1">
                      <span>{d.name}</span>
                      {d.code === 'EPF' && (
                        <Badge className="bg-purple-600 text-white text-[8px] px-1 py-0 h-3.5 font-mono font-bold">
                          {formulaSettings.epfDeductionRate || 12}%
                        </Badge>
                      )}
                    </div>
                  </TableHead>
                ))}

                <TableHead className="w-28 text-right bg-rose-100 text-rose-950 font-black">
                  Total Deductions
                </TableHead>
                <TableHead className="w-32 text-right bg-emerald-200 text-emerald-950 font-black">
                  Net Pay
                </TableHead>
              </TableRow>
            </TableHeader>

            <TableBody>
              {filteredRows.map((r, rowIdx) => {
                const excelRowNumber = rowIdx + 2;

                return (
                  <TableRow
                    id={`spreadsheet-row-${rowIdx}`}
                    key={r.employeeId}
                    className="hover:bg-slate-50/80 transition-colors"
                  >
                    {/* Sr */}
                    <TableCell className="text-center font-bold text-slate-500 sticky left-0 z-10 bg-white">
                      {r.srNo}
                    </TableCell>

                    {/* Staff Name & ID */}
                    <TableCell className="sticky left-12 z-10 bg-white">
                      <div className="flex items-center justify-between gap-1">
                        <div className="font-black text-slate-900 truncate max-w-[120px]">{r.name}</div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenIndividualModal(r.employeeId);
                            }}
                            className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-teal-50 text-teal-700 hover:bg-teal-100 border border-teal-200 flex items-center gap-0.5 shrink-0 transition-colors shadow-2xs"
                            title="View & update individual attendance record"
                          >
                            <Fingerprint className="h-2.5 w-2.5 text-teal-600" />
                            Attendance
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenOverrideModal(
                                r.employeeId,
                                r.name,
                                'ProratedBasic',
                                'Prorated Basic',
                                'prorated',
                                r.proratedBasic,
                                r.overrides?.formulas?.['ProratedBasic'] || '',
                                r.overrides?.proratedBasic !== undefined,
                                r.overrides?.proratedBasic,
                                r.overrides?.formulas?.['ProratedBasic']
                              );
                            }}
                            className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200 flex items-center gap-0.5 shrink-0 transition-colors"
                            title="Override Salary Components & Formulas for this staff"
                          >
                            <Zap className="h-2.5 w-2.5 text-amber-500" />
                            Override
                          </button>
                        </div>
                      </div>
                      <div className="text-[10px] text-slate-500 flex items-center gap-1 font-mono">
                        <span>{r.biometricId}</span>
                        <span>•</span>
                        <span className="truncate">{r.designation}</span>
                      </div>
                      <div className="mt-1 flex items-center">
                        {r.salaryStructureId ? (
                          <span
                            className="text-[8px] font-black uppercase px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 truncate max-w-[140px]"
                            title={`Applied Salary Structure: ${(salaryStructures || []).find(s => s.id === r.salaryStructureId)?.name || 'Custom'}`}
                          >
                            🏛️ {(salaryStructures || []).find(s => s.id === r.salaryStructureId)?.name || 'Structure'}
                          </span>
                        ) : (
                          <span
                            className="text-[8px] font-bold uppercase px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200"
                            title="No Salary Structure Applied — EPF and ESI are strictly Exempt (₹0)"
                          >
                            ⚠ No Structure (Direct Pay)
                          </span>
                        )}
                      </div>
                    </TableCell>

                    {/* Group */}
                    <TableCell className="text-slate-600 truncate max-w-[100px] text-[11px]">
                      {r.groupName}
                    </TableCell>

                    {/* Days 1 to N: Editable status cells */}
                    {Array.from({ length: totalDays }, (_, i) => i + 1).map((d) => {
                      const status = r.dailyAttendance[d] || 'A';
                      const colLetter = getColumnLetter(6 + d - 1);
                      const cellCoord = `${colLetter}${excelRowNumber}`;

                      return (
                        <TableCell
                          key={d}
                          onClick={() => {
                            handleToggleDayStatus(r.employeeId, d);
                            setSelectedCell({
                              coord: cellCoord,
                              rowId: r.employeeId,
                              colKey: `Day_${d}`,
                              colLabel: `Day ${d} Attendance`,
                              formula: `"${status}"`,
                              value: status,
                            });
                          }}
                          className="p-1 text-center cursor-pointer select-none"
                          title={`Day ${d} (${r.name}): Click to change status`}
                        >
                          <div
                            className={cn(
                              'h-6 w-7 mx-auto rounded-md flex items-center justify-center font-black text-[9px] font-mono shadow-2xs hover:scale-110 active:scale-95 transition-all',
                              getStatusBadgeClass(status)
                            )}
                          >
                            {status}
                          </div>
                        </TableCell>
                      );
                    })}

                    {/* Attendance Summary Cells (Evaluated from live formulas) */}
                    <TableCell
                      onClick={() =>
                        setSelectedCell({
                          coord: `${getColumnLetter(6 + totalDays)}${excelRowNumber}`,
                          rowId: r.employeeId,
                          colKey: 'P',
                          colLabel: 'Present Days',
                          formula: `=COUNTIF(G${excelRowNumber}:${getColumnLetter(6 + totalDays - 1)}${excelRowNumber}, "P")`,
                          value: r.presentCount,
                        })
                      }
                      className="text-center font-bold text-emerald-700 bg-emerald-50/40 cursor-pointer"
                    >
                      {r.presentCount}
                    </TableCell>

                    <TableCell
                      onClick={() =>
                        setSelectedCell({
                          coord: `${getColumnLetter(6 + totalDays + 1)}${excelRowNumber}`,
                          rowId: r.employeeId,
                          colKey: 'HD',
                          colLabel: 'Half Days',
                          formula: `=COUNTIF(G${excelRowNumber}:${getColumnLetter(6 + totalDays - 1)}${excelRowNumber}, "HD")`,
                          value: r.halfDayCount,
                        })
                      }
                      className="text-center font-bold text-amber-700 bg-amber-50/40 cursor-pointer"
                    >
                      {r.halfDayCount}
                    </TableCell>

                    <TableCell
                      onClick={() =>
                        setSelectedCell({
                          coord: `${getColumnLetter(6 + totalDays + 2)}${excelRowNumber}`,
                          rowId: r.employeeId,
                          colKey: 'OD',
                          colLabel: 'On Duty Days',
                          formula: `=COUNTIF(G${excelRowNumber}:${getColumnLetter(6 + totalDays - 1)}${excelRowNumber}, "OD")`,
                          value: r.onDutyCount,
                        })
                      }
                      className="text-center font-bold text-sky-700 bg-sky-50/40 cursor-pointer"
                    >
                      {r.onDutyCount}
                    </TableCell>

                    <TableCell className="text-center font-bold text-slate-700 bg-slate-100/60">
                      {r.sundayCount}
                    </TableCell>

                    <TableCell className="text-center font-bold text-purple-700 bg-purple-50/40">
                      {r.holidayCount}
                    </TableCell>

                    <TableCell className="text-center font-bold text-rose-600 bg-rose-50/40">
                      {r.absentCount}
                    </TableCell>

                    {/* Casual Leave (CL) */}
                    <TableCell
                      onClick={() =>
                        setSelectedCell({
                          coord: `${getColumnLetter(6 + totalDays + 6)}${excelRowNumber}`,
                          rowId: r.employeeId,
                          colKey: 'CL',
                          colLabel: 'Casual Leave (CL)',
                          formula: `=COUNTIF(G${excelRowNumber}:${getColumnLetter(6 + totalDays - 1)}${excelRowNumber}, "CL")`,
                          value: r.clCount,
                        })
                      }
                      className="text-center font-bold text-teal-700 bg-teal-50/50 cursor-pointer"
                      title="Casual Leave days (Paid)"
                    >
                      {r.clCount}
                    </TableCell>

                    <TableCell className="text-center font-bold text-cyan-800 bg-cyan-50/50" title="Medical leave within the employee's annual allowance">
                      {r.mlCount}
                    </TableCell>

                    {/* Break Days (Editable Input) */}
                    <TableCell className="p-1 bg-orange-50/40">
                      <Input
                        type="number"
                        min="0"
                        value={r.breakDays || 0}
                        onChange={(e) =>
                          handleUpdateNumericField(r.employeeId, 'breakDays', Number(e.target.value))
                        }
                        className="h-7 w-14 text-center font-black text-xs rounded-lg border-orange-300 bg-white"
                      />
                    </TableCell>

                    <TableCell className="text-center font-bold text-red-700 bg-red-50/60">
                      {r.totalLwp}
                    </TableCell>

                    {/* Payable Days (Formula: MAX(0, P + 0.5*HD + OD + WO + H + CL + ML - Break)) */}
                    <TableCell
                      onClick={() => {
                        const payableFormula =
                          r.overrides?.formulas?.['PayableDays'] ||
                          `=MAX(0, Present + (HalfDays*0.5) + OD + WO + H + CL + ML - Break)`;
                        setSelectedCell({
                          coord: `${getColumnLetter(6 + totalDays + 10)}${excelRowNumber}`,
                          rowId: r.employeeId,
                          colKey: 'PayableDays',
                          colLabel: 'Payable Days',
                          formula: payableFormula,
                          value: r.payableDays,
                        });
                      }}
                      onDoubleClick={() =>
                        handleOpenOverrideModal(
                          r.employeeId,
                          r.name,
                          'PayableDays',
                          'Payable Days',
                          'payable',
                          r.payableDays,
                          r.overrides?.formulas?.['PayableDays'] || '',
                          r.overrides?.payableDays !== undefined,
                          r.overrides?.payableDays,
                          r.overrides?.formulas?.['PayableDays']
                        )
                      }
                      className={cn(
                        'text-center font-black bg-indigo-50/70 border-r border-indigo-200 text-sm cursor-pointer select-none',
                        r.overrides?.payableDays !== undefined
                          ? 'text-amber-900 bg-amber-100 font-extrabold ring-1 ring-amber-400'
                          : 'text-indigo-900'
                      )}
                      title="Click to inspect formula, double-click to override"
                    >
                      <div className="flex items-center justify-center gap-1">
                        {r.overrides?.payableDays !== undefined && (
                          <span className="text-[9px] font-black text-amber-600" title="Overridden Component">
                            ⚡
                          </span>
                        )}
                        <span>{r.payableDays}</span>
                      </div>
                    </TableCell>

                    {/* Base Rate (LOCKED Master Rate) */}
                    <TableCell
                      onClick={() => {
                        setSelectedCell({
                          coord: `${getColumnLetter(6 + totalDays + 11)}${excelRowNumber}`,
                          rowId: r.employeeId,
                          colKey: 'BaseSalary',
                          colLabel: 'Basic Salary (Locked Master)',
                          formula: `=LOCKED_MASTER_RECORD("${r.baseAmount}")`,
                          value: `₹${(r.baseAmount || 0).toLocaleString('en-IN')}`,
                        });
                      }}
                      className="p-1 bg-slate-100/70 select-none cursor-pointer"
                      title="Basic Salary is locked per institutional rules. Change in Staff Data master profile."
                    >
                      <div className="h-7 px-2 rounded-lg bg-slate-200/70 border border-slate-300 text-right font-bold text-xs text-slate-700 ml-auto flex items-center justify-end gap-1.5 w-24">
                        <Lock className="h-3 w-3 text-slate-400 shrink-0" />
                        <span>{(r.baseAmount || 0).toLocaleString('en-IN')}</span>
                      </div>
                    </TableCell>

                    {/* Prorated Basic (Formula: ROUND((Base / TotalDays) * PayableDays, 0)) */}
                    <TableCell
                      onClick={() => {
                        const proratedFormula =
                          r.overrides?.formulas?.['ProratedBasic'] ||
                          (r.calculationSource === 'Daily Wage'
                            ? `=ROUND(BaseSalary * PayableDays, 0)`
                            : `=ROUND((BaseSalary / ${totalDays}) * PayableDays, 0)`);
                        setSelectedCell({
                          coord: `${getColumnLetter(6 + totalDays + 12)}${excelRowNumber}`,
                          rowId: r.employeeId,
                          colKey: 'ProratedBasic',
                          colLabel: 'Prorated Basic Salary',
                          formula: proratedFormula,
                          value: `₹${r.proratedBasic.toLocaleString('en-IN')}`,
                        });
                      }}
                      onDoubleClick={() =>
                        handleOpenOverrideModal(
                          r.employeeId,
                          r.name,
                          'ProratedBasic',
                          'Prorated Basic',
                          'prorated',
                          r.proratedBasic,
                          r.overrides?.formulas?.['ProratedBasic'] || '',
                          r.overrides?.proratedBasic !== undefined,
                          r.overrides?.proratedBasic,
                          r.overrides?.formulas?.['ProratedBasic']
                        )
                      }
                      className={cn(
                        'text-right font-black bg-blue-50/50 cursor-pointer select-none',
                        r.overrides?.proratedBasic !== undefined
                          ? 'text-amber-900 bg-amber-100 ring-1 ring-amber-400 font-extrabold'
                          : 'text-blue-900'
                      )}
                      title="Click to inspect formula, double-click to override"
                    >
                      <div className="flex items-center justify-end gap-1">
                        {r.overrides?.proratedBasic !== undefined && (
                          <span className="text-[9px] font-black text-amber-600" title="Overridden Component">
                            ⚡
                          </span>
                        )}
                        <span>₹{r.proratedBasic.toLocaleString('en-IN')}</span>
                      </div>
                    </TableCell>

                    {/* Active Earnings Component Columns */}
                    {activeEarnings.map((e) => {
                      const item = r.calculatedEarningsList.find((ce) => ce.code === e.code);
                      const amt = item?.amount || 0;
                      const isOverridden =
                        r.overrides?.earnings?.[e.code] !== undefined || !!r.overrides?.formulas?.[e.code];
                      return (
                        <TableCell
                          key={e.code}
                          onClick={() =>
                            setSelectedCell({
                              coord: `E_${e.code}_${excelRowNumber}`,
                              rowId: r.employeeId,
                              colKey: e.code,
                              colLabel: e.name,
                              formula: item?.formula || `=${amt}`,
                              value: `₹${amt.toLocaleString('en-IN')}`,
                            })
                          }
                          onDoubleClick={() =>
                            handleOpenOverrideModal(
                              r.employeeId,
                              r.name,
                              e.code,
                              e.name,
                              'earning',
                              amt,
                              item?.formula || '',
                              isOverridden,
                              r.overrides?.earnings?.[e.code],
                              r.overrides?.formulas?.[e.code]
                            )
                          }
                          className={cn(
                            'text-right font-medium cursor-pointer select-none',
                            isOverridden
                              ? 'text-amber-900 bg-amber-100 font-bold ring-1 ring-amber-300'
                              : 'text-emerald-900 bg-emerald-50/30'
                          )}
                          title="Click to inspect formula, double-click to override"
                        >
                          <div className="flex items-center justify-end gap-1">
                            {isOverridden && <span className="text-[9px] font-black text-amber-600">⚡</span>}
                            <span>₹{amt.toLocaleString('en-IN')}</span>
                          </div>
                        </TableCell>
                      );
                    })}

                    {/* Gross Salary (Formula: Basic + Earnings) */}
                    <TableCell
                      onClick={() => {
                        const grossFormula =
                          r.overrides?.formulas?.['GrossSalary'] || `=SUM(ProratedBasic, ActiveEarnings)`;
                        setSelectedCell({
                          coord: `GROSS_${excelRowNumber}`,
                          rowId: r.employeeId,
                          colKey: 'GrossSalary',
                          colLabel: 'Gross Salary',
                          formula: grossFormula,
                          value: `₹${r.grossSalary.toLocaleString('en-IN')}`,
                        });
                      }}
                      onDoubleClick={() =>
                        handleOpenOverrideModal(
                          r.employeeId,
                          r.name,
                          'GrossSalary',
                          'Gross Salary',
                          'gross',
                          r.grossSalary,
                          r.overrides?.formulas?.['GrossSalary'] || '',
                          r.overrides?.grossSalary !== undefined,
                          r.overrides?.grossSalary,
                          r.overrides?.formulas?.['GrossSalary']
                        )
                      }
                      className={cn(
                        'text-right font-black bg-indigo-50/50 cursor-pointer select-none',
                        r.overrides?.grossSalary !== undefined
                          ? 'text-amber-950 bg-amber-100 ring-1 ring-amber-400 font-extrabold'
                          : 'text-indigo-900'
                      )}
                      title="Click to inspect formula, double-click to override"
                    >
                      <div className="flex items-center justify-end gap-1">
                        {r.overrides?.grossSalary !== undefined && (
                          <span className="text-[9px] font-black text-amber-600">⚡</span>
                        )}
                        <span>₹{r.grossSalary.toLocaleString('en-IN')}</span>
                      </div>
                    </TableCell>

                    {/* Active Deductions Component Columns (EPF 24%, ESI, TDS, etc.) */}
                    {activeDeductions.map((d) => {
                      const item = r.calculatedDeductionsList.find((cd) => cd.code === d.code);
                      const amt = item?.amount || 0;
                      const isOverridden =
                        r.overrides?.deductions?.[d.code] !== undefined || !!r.overrides?.formulas?.[d.code];
                      return (
                        <TableCell
                          key={d.code}
                          onClick={() =>
                            setSelectedCell({
                              coord: `D_${d.code}_${excelRowNumber}`,
                              rowId: r.employeeId,
                              colKey: d.code,
                              colLabel: d.code === 'EPF' ? 'EPF (24%)' : d.name,
                              formula: item?.formula || `=${amt}`,
                              value: `₹${amt.toLocaleString('en-IN')}`,
                            })
                          }
                          onDoubleClick={() =>
                            handleOpenOverrideModal(
                              r.employeeId,
                              r.name,
                              d.code,
                              d.code === 'EPF' ? 'EPF (24%)' : d.name,
                              'deduction',
                              amt,
                              item?.formula || '',
                              isOverridden,
                              r.overrides?.deductions?.[d.code],
                              r.overrides?.formulas?.[d.code]
                            )
                          }
                          className={cn(
                            'text-right font-medium cursor-pointer select-none',
                            isOverridden
                              ? 'text-amber-900 bg-amber-100 font-bold ring-1 ring-amber-300'
                              : d.code === 'EPF'
                                ? 'text-purple-950 bg-purple-50/50 font-semibold'
                                : 'text-rose-900 bg-rose-50/30'
                          )}
                          title={
                            d.code === 'EPF'
                              ? 'Statutory EPF deduction @ 24% (Max ₹3,600). Double-click to override.'
                              : 'Click to inspect formula, double-click to override.'
                          }
                        >
                          <div className="flex items-center justify-end gap-1">
                            {isOverridden && <span className="text-[9px] font-black text-amber-600">⚡</span>}
                            {d.code === 'EPF' && !isOverridden && (
                              <span className="text-[8px] text-purple-600 font-bold font-mono">24%</span>
                            )}
                            <span>₹{amt.toLocaleString('en-IN')}</span>
                          </div>
                        </TableCell>
                      );
                    })}

                    {/* Total Deductions (Formula: SUM(Deductions)) */}
                    <TableCell
                      onClick={() => {
                        const dedFormula =
                          r.overrides?.formulas?.['TotalDeductions'] || `=SUM(ActiveDeductions)`;
                        setSelectedCell({
                          coord: `DED_${excelRowNumber}`,
                          rowId: r.employeeId,
                          colKey: 'TotalDeductions',
                          colLabel: 'Total Deductions',
                          formula: dedFormula,
                          value: `₹${r.totalDeductionsSum.toLocaleString('en-IN')}`,
                        });
                      }}
                      onDoubleClick={() =>
                        handleOpenOverrideModal(
                          r.employeeId,
                          r.name,
                          'TotalDeductions',
                          'Total Deductions',
                          'totalDeduction',
                          r.totalDeductionsSum,
                          r.overrides?.formulas?.['TotalDeductions'] || '',
                          r.overrides?.totalDeductions !== undefined,
                          r.overrides?.totalDeductions,
                          r.overrides?.formulas?.['TotalDeductions']
                        )
                      }
                      className={cn(
                        'text-right font-black bg-rose-50/50 cursor-pointer select-none',
                        r.overrides?.totalDeductions !== undefined
                          ? 'text-amber-950 bg-amber-100 ring-1 ring-amber-400 font-extrabold'
                          : 'text-rose-900'
                      )}
                      title="Click to inspect formula, double-click to override"
                    >
                      <div className="flex items-center justify-end gap-1">
                        {r.overrides?.totalDeductions !== undefined && (
                          <span className="text-[9px] font-black text-amber-600">⚡</span>
                        )}
                        <span>₹{r.totalDeductionsSum.toLocaleString('en-IN')}</span>
                      </div>
                    </TableCell>

                    {/* Net Pay (Formula: Gross - Deductions) */}
                    <TableCell
                      onClick={() => {
                        const netFormula =
                          r.overrides?.formulas?.['NetPay'] || `=GrossSalary - TotalDeductions`;
                        setSelectedCell({
                          coord: `NET_${excelRowNumber}`,
                          rowId: r.employeeId,
                          colKey: 'NetPay',
                          colLabel: 'Net Payable Salary',
                          formula: netFormula,
                          value: `₹${r.netSalary.toLocaleString('en-IN')}`,
                        });
                      }}
                      onDoubleClick={() =>
                        handleOpenOverrideModal(
                          r.employeeId,
                          r.name,
                          'NetPay',
                          'Net Pay',
                          'net',
                          r.netSalary,
                          r.overrides?.formulas?.['NetPay'] || '',
                          r.overrides?.netSalary !== undefined,
                          r.overrides?.netSalary,
                          r.overrides?.formulas?.['NetPay']
                        )
                      }
                      className={cn(
                        'text-right font-black bg-emerald-100/70 text-sm cursor-pointer select-none',
                        r.overrides?.netSalary !== undefined
                          ? 'text-amber-950 bg-amber-100 ring-2 ring-amber-500 font-extrabold'
                          : 'text-emerald-950'
                      )}
                      title="Click to inspect formula, double-click to override"
                    >
                      <div className="flex items-center justify-end gap-1">
                        {r.overrides?.netSalary !== undefined && (
                          <span className="text-[9px] font-black text-amber-600">⚡</span>
                        )}
                        <span>₹{r.netSalary.toLocaleString('en-IN')}</span>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
        <AttendanceSpreadsheetSideRibbon
          totalRows={filteredRows.length}
          onScrollToTop={handleScrollSpreadsheetTop}
          onScrollToBottom={handleScrollSpreadsheetBottom}
          onJumpToIndex={handleJumpSpreadsheetRow}
        />
      </div>

      {/* Bottom Summary Bar */}
      <div className="bg-white border-t px-6 py-3 shrink-0 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-6 text-xs">
          <div>
            <span className="text-slate-400 font-bold uppercase text-[10px] block">Staff Count</span>
            <span className="font-black text-slate-900">{aggregateStats.staffCount} Staff</span>
          </div>
          <div>
            <span className="text-slate-400 font-bold uppercase text-[10px] block">Total Payable Days</span>
            <span className="font-black text-indigo-700">{aggregateStats.totalPayableDaysSum} Days</span>
          </div>
          <div>
            <span className="text-slate-400 font-bold uppercase text-[10px] block">Total CL</span>
            <span className="font-black text-teal-700">{aggregateStats.totalClSum} Days</span>
          </div>
          <div>
            <span className="text-slate-400 font-bold uppercase text-[10px] block">Total Gross Salary</span>
            <span className="font-black text-slate-900">₹{aggregateStats.totalGrossSum.toLocaleString('en-IN')}</span>
          </div>
          <div>
            <span className="text-slate-400 font-bold uppercase text-[10px] block">Total Deductions</span>
            <span className="font-black text-rose-600">₹{aggregateStats.totalDeductionsSum.toLocaleString('en-IN')}</span>
          </div>
          <div>
            <span className="text-emerald-700 font-bold uppercase text-[10px] block">Net Salary Outlay</span>
            <span className="font-black text-emerald-700 text-sm">₹{aggregateStats.totalNetSum.toLocaleString('en-IN')}</span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {!isEmbedded && (
            <Button
              variant="ghost"
              onClick={() => setOpen(false)}
              className="rounded-xl font-bold text-xs h-10 px-5 text-slate-600 hover:bg-slate-100"
            >
              Exit Sheet
            </Button>
          )}

          {isSheetLocked && (
            <Button
              type="button"
              variant="outline"
              onClick={() => handleUnlockSheet()}
              className="h-10 px-4 rounded-2xl font-black text-xs uppercase tracking-wider border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 gap-1.5"
            >
              <Unlock className="h-4 w-4" />
              Unlock
            </Button>
          )}
          <Button
            onClick={handleUpdateAppDirectlyFromSheet}
            disabled={isSyncingToApp || isSheetLocked}
            className="h-10 px-6 rounded-2xl font-black text-xs uppercase tracking-wider bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg gap-2"
          >
            {isSyncingToApp ? (
              <>
                <RefreshCw className="h-4 w-4 animate-spin" />
                Updating Database...
              </>
            ) : isSheetLocked ? (
              <>
                <Lock className="h-4 w-4" />
                Locked (Saved & Sent)
              </>
            ) : (
              <>
                <Save className="h-4 w-4" />
                Save & Sync to App Ledger
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Component & Formula Override Dialog Modal */}
      <Dialog
        open={activeOverrideTarget !== null}
        onOpenChange={(isOpen) => {
          if (!isOpen) setActiveOverrideTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-[500px] p-6 rounded-3xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg font-black text-slate-900">
              <Zap className="h-5 w-5 text-amber-500" />
              Override Salary Component & Formula
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500 font-medium">
              Manually override any component or formula for{' '}
              <strong className="text-slate-900">
                {rows.find((r) => r.employeeId === activeOverrideTarget?.employeeId)?.name}
              </strong>
              . Dependent values (Gross, EPF @ 24%, Total Deductions, Net Pay) will recalculate automatically.
            </DialogDescription>
          </DialogHeader>

          {activeOverrideTarget && (
            <div className="space-y-4 py-2">
              <div className="p-3 rounded-2xl bg-slate-50 border space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500 font-bold uppercase text-[10px]">Component</span>
                  <span className="font-black text-indigo-700">{activeOverrideTarget.componentName}</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500 font-bold uppercase text-[10px]">Current Value</span>
                  <span className="font-mono font-bold text-slate-800">
                    ₹{activeOverrideTarget.currentCalculated.toLocaleString('en-IN')}
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                <Label className="text-xs font-black uppercase text-slate-700">Override Amount / Value (₹)</Label>
                <Input
                  type="number"
                  placeholder="Enter manual override amount..."
                  value={overrideValueInput}
                  onChange={(e) => setOverrideValueInput(e.target.value)}
                  className="rounded-xl font-bold text-sm bg-white"
                />
                <p className="text-[11px] text-slate-500">
                  Direct numeric override. Leave empty if using formula below.
                </p>
              </div>

              <div className="space-y-2">
                <Label className="text-xs font-black uppercase text-slate-700">
                  Custom Excel / Dynamic Formula (Optional)
                </Label>
                <Input
                  placeholder="e.g. =Basic * 0.24, =Gross * 0.10, or =15000 * 0.24"
                  value={overrideFormulaInput}
                  onChange={(e) => setOverrideFormulaInput(e.target.value)}
                  className="rounded-xl font-mono text-xs bg-white"
                />
                <p className="text-[11px] text-slate-500">
                  Supported tokens: <code>=Basic * 0.24</code>, <code>=Gross * 0.12</code>, or standard math expressions.
                </p>
              </div>
            </div>
          )}

          <div className="flex items-center justify-between pt-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleClearCellOverride}
              className="text-rose-600 border-rose-200 hover:bg-rose-50 rounded-xl font-bold text-xs"
            >
              Reset to Formula Default
            </Button>
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setActiveOverrideTarget(null)}
                className="rounded-xl font-bold text-xs"
              >
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={handleApplyCellOverride}
                className="bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-black text-xs px-4"
              >
                Apply & Recalculate ⚡
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Formula & Calculation Settings Dialog Modal */}
      <Dialog open={isFormulaSettingsOpen} onOpenChange={setIsFormulaSettingsOpen}>
        <DialogContent className="sm:max-w-[550px] p-6 rounded-3xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg font-black text-slate-900">
              <Calculator className="h-5 w-5 text-indigo-600" />
              Statutory Formulas & Calculation Settings
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500 font-medium">
              Configure statutory deductions (EPF @ 24%, ESI), salary recalculation rules, and ceiling caps across all staff members.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-3">
            {/* EPF Deduction statutory rule banner */}
            <div className="p-3.5 rounded-2xl bg-purple-50/70 border border-purple-200 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-purple-950 uppercase tracking-wide flex items-center gap-1.5">
                  <Badge className="bg-purple-600 text-white text-[9px] px-1.5 py-0.5">Statutory 12%</Badge>
                  EPF Deduction Settings
                </span>
                <span className="text-[10px] font-mono text-purple-700 font-bold">
                  Ceiling Max: ₹{Math.round((formulaSettings.epfCeilingCap || 15000) * ((formulaSettings.epfDeductionRate || 12) / 100)).toLocaleString('en-IN')}
                </span>
              </div>
              <p className="text-[11px] text-purple-800 leading-relaxed">
                As per specification, EPF is deducted at <strong>12%</strong> on Basic salary up to ₹15,000 ceiling cap (resulting in a maximum monthly statutory deduction of ₹1,800).
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-xs font-black uppercase text-slate-700">EPF Deduction Rate (%)</Label>
                <Input
                  type="number"
                  step="0.1"
                  value={formulaSettings.epfDeductionRate}
                  onChange={(e) =>
                    setFormulaSettings((prev) => ({
                      ...prev,
                      epfDeductionRate: Number(e.target.value) || 12,
                    }))
                  }
                  className="rounded-xl font-bold text-sm bg-white"
                />
              </div>

              <div className="space-y-2">
                <Label className="text-xs font-black uppercase text-slate-700">EPF Ceiling Cap (₹)</Label>
                <Input
                  type="number"
                  value={formulaSettings.epfCeilingCap}
                  onChange={(e) =>
                    setFormulaSettings((prev) => ({
                      ...prev,
                      epfCeilingCap: Number(e.target.value) || 15000,
                    }))
                  }
                  className="rounded-xl font-bold text-sm bg-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-xs font-black uppercase text-slate-700">ESI Deduction Rate (%)</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={formulaSettings.esiDeductionRate}
                  onChange={(e) =>
                    setFormulaSettings((prev) => ({
                      ...prev,
                      esiDeductionRate: Number(e.target.value) || 0.75,
                    }))
                  }
                  className="rounded-xl font-bold text-sm bg-white"
                />
              </div>

              <div className="space-y-2">
                <Label className="text-xs font-black uppercase text-slate-700">ESI Ceiling Cap (₹)</Label>
                <Input
                  type="number"
                  value={formulaSettings.esiCeilingCap}
                  onChange={(e) =>
                    setFormulaSettings((prev) => ({
                      ...prev,
                      esiCeilingCap: Number(e.target.value) || 21000,
                    }))
                  }
                  className="rounded-xl font-bold text-sm bg-white"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-xs font-black uppercase text-slate-700">Prorated Basic Divisor</Label>
              <Select
                value={formulaSettings.dailyWageDivisorMode}
                onValueChange={(val: any) =>
                  setFormulaSettings((prev) => ({
                    ...prev,
                    dailyWageDivisorMode: val,
                  }))
                }
              >
                <SelectTrigger className="h-10 rounded-xl font-bold text-xs bg-white">
                  <SelectValue placeholder="Select Divisor Mode" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="calendar-days" className="text-xs font-bold">
                    Calendar Days in Month ({totalDays} Days)
                  </SelectItem>
                  <SelectItem value="working-days" className="text-xs font-bold">
                    Working Days Only (Exclude Sundays)
                  </SelectItem>
                  <SelectItem value="fixed-30" className="text-xs font-bold">
                    Fixed 30 Days Standard Divisor
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex items-center justify-between pt-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setFormulaSettings(defaultFormulaSettings);
                toast({
                  title: 'Settings Reset',
                  description: 'Reset all formula rules to default with EPF at statutory 12%.',
                });
              }}
              className="rounded-xl font-bold text-xs text-slate-600"
            >
              Reset to Defaults (12% EPF)
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setIsFormulaSettingsOpen(false);
                toast({
                  title: 'Formulas Updated & Recalculated ⚡',
                  description: `Applied statutory EPF @ ${formulaSettings.epfDeductionRate}% to all staff members.`,
                });
              }}
              className="bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-black text-xs px-4"
            >
              Recalculate All Staff
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Individual Staff Attendance Record Modal */}
      <Dialog open={isIndividualModalOpen} onOpenChange={setIsIndividualModalOpen}>
        <DialogContent className="max-w-4xl w-[95vw] h-[92vh] max-h-[92vh] p-0 rounded-3xl border-none shadow-2xl overflow-hidden bg-white flex flex-col">
          {(() => {
            const currentIndivRow =
              calculatedRows.find((r) => r.employeeId === selectedIndividualEmpId) || calculatedRows[0];
            if (!currentIndivRow) {
              return (
                <div className="p-8 text-center text-slate-500 font-bold">
                  No staff member selected.
                </div>
              );
            }

            const currentIndex = calculatedRows.findIndex((r) => r.employeeId === currentIndivRow.employeeId);
            const prevEmp = currentIndex > 0 ? calculatedRows[currentIndex - 1] : null;
            const nextEmp = currentIndex >= 0 && currentIndex < calculatedRows.length - 1 ? calculatedRows[currentIndex + 1] : null;

            const holidaysList = holidays?.holidays || [];

            // Compute counts for this staff
            let pCount = 0;
            let hdCount = 0;
            let odCount = 0;
            let woCount = 0;
            let hCount = 0;
            let aCount = 0;
            let lwpCount = 0;
            let clCount = 0;
            let mlCount = 0;

            for (let d = 1; d <= totalDays; d++) {
              const st = currentIndivRow.dailyAttendance[d] || 'A';
              if (st === 'P') pCount++;
              else if (st === 'HD') hdCount++;
              else if (st === 'OD') odCount++;
              else if (st === 'WO') woCount++;
              else if (st === 'H') hCount++;
              else if (st === 'A') aCount++;
              else if (st === 'LWP') lwpCount++;
              else if (st === 'CL') clCount++;
              else if (st === 'ML') mlCount++;
            }

            // Filter days
            const daysToDisplay = Array.from({ length: totalDays }, (_, i) => i + 1).filter((d) => {
              const dateStr = `${year}-${month.toString().padStart(2, '0')}-${d.toString().padStart(2, '0')}`;
              const isSun = new Date(dateStr.replace(/-/g, '/')).getDay() === 0;
              const isHol = holidaysList.includes(dateStr);
              const st = currentIndivRow.dailyAttendance[d] || 'A';

              if (individualDayFilter === 'all') return true;
              if (individualDayFilter === 'non-present') return st !== 'P';
              if (individualDayFilter === 'absent') return st === 'A' || st === 'LWP';
              if (individualDayFilter === 'half-day') return st === 'HD';
              if (individualDayFilter === 'weekends') return isSun || isHol || st === 'WO' || st === 'H';
              return true;
            });

            return (
              <div className="flex flex-col h-full overflow-hidden bg-slate-50">
                {/* Modal Header */}
                <div className="bg-slate-900 text-white p-5 border-b border-slate-800 shrink-0">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="p-2.5 rounded-2xl bg-teal-500/20 border border-teal-500/30 text-teal-400">
                        <Fingerprint className="h-6 w-6" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-lg font-black text-white tracking-tight">
                            Individual Attendance Record
                          </h3>
                          <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/30 font-black text-[9px] uppercase px-2 py-0.5">
                            Live Punch Editor
                          </Badge>
                        </div>
                        <p className="text-xs text-slate-400 font-medium">
                          Review daily punches, adjust attendance status, and update employee attendance records.
                        </p>
                      </div>
                    </div>

                    {/* Staff Selector & Navigation */}
                    <div className="flex items-center gap-2">
                      <Button
                        variant="ghost"
                        size="icon"
                        disabled={!prevEmp}
                        onClick={() => prevEmp && setSelectedIndividualEmpId(prevEmp.employeeId)}
                        className="text-slate-300 hover:text-white hover:bg-slate-800 rounded-xl h-9 w-9 disabled:opacity-30"
                        title="Previous Staff Member"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </Button>

                      <Select
                        value={currentIndivRow.employeeId}
                        onValueChange={(val) => setSelectedIndividualEmpId(val)}
                      >
                        <SelectTrigger className="h-9 w-64 rounded-xl font-black text-xs bg-slate-800 text-white border-slate-700">
                          <SelectValue placeholder="Select Staff" />
                        </SelectTrigger>
                        <SelectContent className="max-h-72">
                          {calculatedRows.map((cr) => (
                            <SelectItem key={cr.employeeId} value={cr.employeeId} className="text-xs font-medium">
                              {cr.srNo}. {cr.name} ({cr.biometricId}) — {cr.payableDays}d
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>

                      <Button
                        variant="ghost"
                        size="icon"
                        disabled={!nextEmp}
                        onClick={() => nextEmp && setSelectedIndividualEmpId(nextEmp.employeeId)}
                        className="text-slate-300 hover:text-white hover:bg-slate-800 rounded-xl h-9 w-9 disabled:opacity-30"
                        title="Next Staff Member"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </Button>

                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setIsIndividualModalOpen(false)}
                        className="text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl h-9 w-9"
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>

                  {/* Staff Info Banner */}
                  <div className="mt-3 pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2 font-mono">
                      <span className="font-bold text-white text-sm">{currentIndivRow.name}</span>
                      <span className="text-slate-400">•</span>
                      <span className="text-teal-400 font-bold">{currentIndivRow.biometricId}</span>
                      <span className="text-slate-400">•</span>
                      <span className="text-slate-300">{currentIndivRow.designation}</span>
                      <span className="text-slate-400">•</span>
                      <span className="text-slate-400">{currentIndivRow.groupName}</span>
                    </div>
                    <div className="text-slate-400 font-medium">
                      Period: <strong className="text-white">{format(new Date(year, month - 1, 1), 'MMMM yyyy')}</strong> ({totalDays} Days)
                    </div>
                  </div>
                </div>

                {/* Source Notice Banner (if triggered by Excel Upload or Biometric Pull) */}
                {individualSourceNotice && (
                  <div className="bg-gradient-to-r from-emerald-50 to-teal-50 border-b border-emerald-200 px-6 py-2.5 flex items-center justify-between gap-3 shrink-0">
                    <div className="flex items-center gap-2 text-xs font-semibold text-emerald-950">
                      <Sparkles className="h-4 w-4 text-emerald-600 shrink-0" />
                      <span>{individualSourceNotice}</span>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setIndividualSourceNotice('')}
                      className="h-6 px-2 text-[10px] text-emerald-800 hover:bg-emerald-100 rounded-md font-bold"
                    >
                      Dismiss
                    </Button>
                  </div>
                )}

                {/* Monthly Summary Statistics Grid */}
                <div className="p-4 bg-white border-b shrink-0 shadow-2xs">
                  <div className="grid grid-cols-2 sm:grid-cols-5 md:grid-cols-10 gap-2 text-center">
                    <div className="p-2 rounded-xl bg-emerald-50 border border-emerald-200">
                      <span className="text-[10px] font-black uppercase text-emerald-700 block">Present (P)</span>
                      <span className="text-lg font-black text-emerald-900">{pCount}</span>
                    </div>
                    <div className="p-2 rounded-xl bg-amber-50 border border-amber-200">
                      <span className="text-[10px] font-black uppercase text-amber-700 block">Half Day (HD)</span>
                      <span className="text-lg font-black text-amber-900">{hdCount}</span>
                    </div>
                    <div className="p-2 rounded-xl bg-sky-50 border border-sky-200">
                      <span className="text-[10px] font-black uppercase text-sky-700 block">On Duty (OD)</span>
                      <span className="text-lg font-black text-sky-900">{odCount}</span>
                    </div>
                    <div className="p-2 rounded-xl bg-slate-100 border border-slate-200">
                      <span className="text-[10px] font-black uppercase text-slate-600 block">Weekly Off</span>
                      <span className="text-lg font-black text-slate-800">{woCount}</span>
                    </div>
                    <div className="p-2 rounded-xl bg-purple-50 border border-purple-200">
                      <span className="text-[10px] font-black uppercase text-purple-700 block">Holiday (H)</span>
                      <span className="text-lg font-black text-purple-900">{hCount}</span>
                    </div>
                    <div className="p-2 rounded-xl bg-red-50 border border-red-200">
                      <span className="text-[10px] font-black uppercase text-red-700 block">Absent (A)</span>
                      <span className="text-lg font-black text-red-900">{aCount}</span>
                    </div>
                    <div className="p-2 rounded-xl bg-teal-50 border border-teal-200">
                      <span className="text-[10px] font-black uppercase text-teal-700 block">CL (Paid)</span>
                      <span className="text-lg font-black text-teal-900">{clCount}</span>
                    </div>
                    <div className="p-2 rounded-xl bg-rose-50 border border-rose-200">
                      <span className="text-[10px] font-black uppercase text-rose-700 block">LWP</span>
                      <span className="text-lg font-black text-rose-900">{lwpCount}</span>
                    </div>
                    <div className="p-2 rounded-xl bg-indigo-50 border border-indigo-200">
                      <span className="text-[10px] font-black uppercase text-indigo-700 block">Break Days</span>
                      <div className="flex items-center justify-center gap-1 mt-0.5">
                        <button
                          onClick={() => handleUpdateNumericField(currentIndivRow.employeeId, 'breakDays', Math.max(0, currentIndivRow.breakDays - 1))}
                          className="h-5 w-5 rounded bg-indigo-100 hover:bg-indigo-200 text-indigo-800 font-black text-xs"
                        >
                          -
                        </button>
                        <span className="text-sm font-black text-indigo-900 px-1">{currentIndivRow.breakDays}</span>
                        <button
                          onClick={() => handleUpdateNumericField(currentIndivRow.employeeId, 'breakDays', currentIndivRow.breakDays + 1)}
                          className="h-5 w-5 rounded bg-indigo-100 hover:bg-indigo-200 text-indigo-800 font-black text-xs"
                        >
                          +
                        </button>
                      </div>
                    </div>
                    <div className="p-2 rounded-xl bg-emerald-600 text-white shadow-sm flex flex-col justify-center">
                      <span className="text-[9px] font-black uppercase tracking-wider text-emerald-100 block">Payable Days</span>
                      <span className="text-xl font-black">{currentIndivRow.payableDays}</span>
                    </div>
                  </div>
                </div>

                {/* Sub-bar: Filter & Quick Bulk Status Tools */}
                <div className="px-5 py-2.5 bg-slate-100/90 border-b flex flex-wrap items-center justify-between gap-3 shrink-0">
                  {/* Filter Pills */}
                  <div className="flex items-center gap-1 text-xs">
                    <span className="text-[10px] font-black uppercase text-slate-500 mr-1 flex items-center gap-1">
                      <Filter className="h-3 w-3" /> View:
                    </span>
                    {(['all', 'non-present', 'absent', 'half-day', 'weekends'] as const).map((filterKey) => (
                      <button
                        key={filterKey}
                        onClick={() => setIndividualDayFilter(filterKey)}
                        className={cn(
                          'px-2.5 py-1 rounded-lg text-xs font-bold capitalize transition-colors',
                          individualDayFilter === filterKey
                            ? 'bg-white text-indigo-700 shadow-2xs border border-indigo-200 font-black'
                            : 'text-slate-600 hover:bg-slate-200'
                        )}
                      >
                        {filterKey === 'all' ? `All (${totalDays})` : filterKey.replace('-', ' ')}
                      </button>
                    ))}
                  </div>

                  {/* Bulk Actions for This Staff */}
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-black uppercase text-slate-500 mr-1">Quick Fill:</span>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleSetAllDaysForEmployee(currentIndivRow.employeeId, 'P')}
                      className="h-7 px-2 text-[10px] font-bold rounded-lg bg-white hover:bg-emerald-50 hover:text-emerald-700 border-slate-200"
                    >
                      All Weekdays P
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleSetAllDaysForEmployee(currentIndivRow.employeeId, 'A')}
                      className="h-7 px-2 text-[10px] font-bold rounded-lg bg-white hover:bg-red-50 hover:text-red-700 border-slate-200"
                    >
                      Clear to Absent
                    </Button>
                  </div>
                </div>

                {/* Day-by-Day Table & Punch List */}
                <ScrollArea className="flex-1 p-5">
                  <div className="space-y-2">
                    {daysToDisplay.map((d) => {
                      const dateStr = `${year}-${month.toString().padStart(2, '0')}-${d.toString().padStart(2, '0')}`;
                      const dateObj = new Date(dateStr.replace(/-/g, '/'));
                      const dayName = format(dateObj, 'EEE');
                      const isSun = dateObj.getDay() === 0;
                      const isHol = holidaysList.includes(dateStr);
                      const currentStatus = currentIndivRow.dailyAttendance[d] || 'A';
                      const punchInfo = individualPunchDetails[dateStr];

                      const statusOptions: AttendanceStatus[] = ['P', 'HD', 'OD', 'WO', 'H', 'A', 'CL', 'ML', 'LWP'];

                      return (
                        <div
                          key={d}
                          className={cn(
                            'p-3 rounded-2xl border transition-all flex flex-wrap items-center justify-between gap-3',
                            currentStatus === 'P'
                              ? 'bg-white border-slate-200'
                              : currentStatus === 'HD'
                                ? 'bg-amber-50/50 border-amber-200'
                                : currentStatus === 'OD'
                                  ? 'bg-sky-50/50 border-sky-200'
                                  : currentStatus === 'WO'
                                    ? 'bg-slate-100/70 border-slate-200'
                                    : currentStatus === 'H'
                                      ? 'bg-purple-50/50 border-purple-200'
                                      : currentStatus === 'LWP'
                                        ? 'bg-rose-50/50 border-rose-200'
                                        : 'bg-red-50/50 border-red-200'
                          )}
                        >
                          {/* Day & Date Details */}
                          <div className="flex items-center gap-3 min-w-[150px]">
                            <div className={cn(
                              'h-9 w-9 rounded-xl flex flex-col items-center justify-center font-black text-xs shrink-0',
                              isSun
                                ? 'bg-slate-200 text-slate-800'
                                : isHol
                                  ? 'bg-purple-100 text-purple-800'
                                  : 'bg-slate-900 text-white'
                            )}>
                              <span>{d}</span>
                            </div>
                            <div>
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-black text-slate-900 font-mono">
                                  {format(dateObj, 'dd MMM yyyy')}
                                </span>
                                <Badge className={cn(
                                  'text-[9px] font-bold px-1.5 py-0 h-4 border-none',
                                  isSun
                                    ? 'bg-slate-200 text-slate-700'
                                    : isHol
                                      ? 'bg-purple-100 text-purple-700'
                                      : 'bg-slate-100 text-slate-600'
                                )}>
                                  {dayName}
                                  {isSun && ' (Sunday)'}
                                  {isHol && ' (Holiday)'}
                                </Badge>
                              </div>
                              <span className="text-[10px] text-slate-500 font-medium">
                                Status: <strong className="uppercase">{currentStatus}</strong> • In: {punchInfo?.inTime || '--:--'} • Out: {punchInfo?.outTime || '--:--'}
                              </span>
                            </div>
                          </div>

                          {/* Interactive Status Pill Buttons */}
                          <div className="flex flex-wrap items-center gap-1">
                            {statusOptions.map((st) => {
                              const isActive = currentStatus === st;
                              return (
                                <button
                                  key={st}
                                  onClick={() => handleSetDayStatus(currentIndivRow.employeeId, d, st)}
                                  className={cn(
                                    'h-7 px-2.5 rounded-lg text-xs font-black transition-all shadow-2xs',
                                    isActive
                                      ? getStatusBadgeClass(st) + ' ring-2 ring-offset-1 ring-slate-900 scale-105'
                                      : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
                                  )}
                                  title={`Set Day ${d} to ${st}`}
                                >
                                  {st}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </ScrollArea>

                {/* Modal Footer with Actions */}
                <div className="bg-white border-t px-6 py-4 flex flex-wrap items-center justify-between gap-4 shrink-0 shadow-xs">
                  <div className="text-xs text-slate-500 font-medium">
                    <div>
                      Calculated Pay: <strong className="text-slate-900">{currentIndivRow.payableDays} Days</strong> • Gross: <strong className="text-slate-900">₹{currentIndivRow.grossSalary.toLocaleString('en-IN')}</strong> • Net: <strong className="text-emerald-700 font-bold">₹{currentIndivRow.netSalary.toLocaleString('en-IN')}</strong>
                    </div>
                    <span className="text-[11px] text-slate-400">
                      Updating saves biometric punches and updates draft salary in database.
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      variant="ghost"
                      onClick={() => setIsIndividualModalOpen(false)}
                      className="rounded-xl font-bold text-xs h-10 px-4 text-slate-600 hover:bg-slate-100"
                    >
                      Close / Done
                    </Button>

                    {/* Save reviewed attendance and expose it to the salary report. */}
                    {lockedEmpIds.has(currentIndivRow.employeeId) && (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => handleUnlockSheet(currentIndivRow.employeeId)}
                        className="h-10 px-4 rounded-xl font-black text-xs border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 gap-1.5"
                      >
                        <Unlock className="h-4 w-4" /> Unlock
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      disabled={isUpdatingIndividual || lockedEmpIds.has(currentIndivRow.employeeId)}
                      onClick={async () => {
                        await handleUpdateSingleIndividualAttendance(currentIndivRow.employeeId);
                      }}
                      className="h-10 px-4 rounded-xl font-black text-xs border-indigo-300 text-indigo-700 hover:bg-indigo-50 gap-1.5"
                    >
                      <Calculator className="h-4 w-4" /> Save & Send to Salary
                    </Button>
                    {/* Save this employee's edited attendance */}
                    <Button
                      onClick={() => handleUpdateSingleIndividualAttendance(currentIndivRow.employeeId)}
                      disabled={isUpdatingIndividual || lockedEmpIds.has(currentIndivRow.employeeId)}
                      className="h-10 px-5 rounded-xl font-black text-xs bg-emerald-600 hover:bg-emerald-700 text-white shadow-md hover:shadow-emerald-200 gap-1.5 transition-all"
                    >
                      {isUpdatingIndividual ? (
                        <>
                          <RefreshCw className="h-4 w-4 animate-spin mr-1" />
                          Saving Attendance...
                        </>
                      ) : lockedEmpIds.has(currentIndivRow.employeeId) ? (
                        <>
                          <Lock className="h-4 w-4" />
                          Locked
                        </>
                      ) : (
                        <>
                          <Save className="h-4 w-4" />
                          Save Attendance
                        </>
                      )}
                    </Button>

                    {/* Batch Save Option for All Staff */}
                    <Button
                      onClick={handleUpdateAppDirectlyFromSheet}
                      disabled={isSyncingToApp}
                      className="h-10 px-5 rounded-xl font-black text-xs bg-slate-900 hover:bg-slate-800 text-white shadow-md gap-1.5"
                      title="Commit all staff attendance records and draft salaries to the application database"
                    >
                      {isSyncingToApp ? (
                        <>
                          <RefreshCw className="h-4 w-4 animate-spin mr-1" />
                          Saving All...
                        </>
                      ) : (
                        <>
                          <Save className="h-4 w-4" />
                          Save All Staff to App Ledger
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              </div>
            );
          })()}
        </DialogContent>
      </Dialog>
    </div>
  );

  if (isEmbedded) {
    return content;
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent className="max-w-[98vw] w-[98vw] h-[95vh] max-h-[95vh] p-0 rounded-3xl border-none shadow-2xl overflow-hidden bg-transparent">
        {content}
      </DialogContent>
    </Dialog>
  );
}
