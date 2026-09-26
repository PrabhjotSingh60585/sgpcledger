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
import { writeBatch, doc } from 'firebase/firestore';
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
  ChevronDown,
} from 'lucide-react';
import type { Employee, Salary, SalaryStructure, EarningComponent, DeductionComponent, BiometricRecord } from '@/lib/types';
import { cn } from '@/lib/utils';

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

export interface SheetRowData {
  srNo: number;
  employeeId: string;
  biometricId: string;
  name: string;
  designation: string;
  groupName: string;
  contractType: string;
  calculationSource: 'Fixed' | 'Daily Wage' | 'Monthly Rent';
  baseAmount: number;
  salaryStructureId?: string;
  // Day 1 to totalDays statuses
  dailyAttendance: Record<number, AttendanceStatus>;
  // Manual overrides or Break Days
  breakDays: number;
  // Dynamic earnings & deductions based on applied salary structure
  earnings: Record<string, number>;
  deductions: Record<string, number>;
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
    saveBiometricData,
    currentUser,
    currentBranchId: branchRootId,
    currentUserProfile,
    getGroupName,
  } = useData();

  const firestore = useFirestore();
  const { toast } = useToast();

  const today = new Date();
  const [month, setMonth] = React.useState<number>(initialMonth || today.getMonth() + 1);
  const [year, setYear] = React.useState<number>(initialYear || today.getFullYear());
  const [isFullscreen, setIsFullscreen] = React.useState(false);

  // Active Tab: 'excel' | 'google-sheets'
  const [activeTab, setActiveTab] = React.useState<'excel' | 'google-sheets'>('excel');

  // Google Sheets state
  const [googleSheetUrl, setGoogleSheetUrl] = React.useState('');
  const [googleSheetEmbedUrl, setGoogleSheetEmbedUrl] = React.useState('');
  const [isGoogleSheetLoaded, setIsGoogleSheetLoaded] = React.useState(false);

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

    // If no structure exists, provide standard DA, HRA, EPF, ESI default placeholders if hideUnusedComponents is false
    if (!hideUnusedComponents && earningsMap.size === 0 && deductionsMap.size === 0) {
      earningsMap.set('DA', { id: 'da', name: 'DA', type: 'earning', calculationType: 'Percentage', value: 10, isAttendanceBased: true, code: 'DA' });
      earningsMap.set('HRA', { id: 'hra', name: 'HRA', type: 'earning', calculationType: 'Percentage', value: 10, isAttendanceBased: true, code: 'HRA' });
      deductionsMap.set('EPF', { id: 'epf', name: 'EPF', type: 'deduction', calculationType: 'Percentage', value: 12, isAttendanceBased: false, code: 'EPF' });
      deductionsMap.set('ESI', { id: 'esi', name: 'ESI', type: 'deduction', calculationType: 'Percentage', value: 4, isAttendanceBased: false, code: 'ESI' });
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
        const punch = (initialRecords || []).find(
          (r) =>
            (r.employeeId === emp.id || (r as any).biometricId === emp.biometricId) &&
            r.date === dateStr
        );

        if (punch) {
          if (punch.isOnDuty || punch.status === 'OD') dailyAttendance[d] = 'OD';
          else if (punch.isHalfDay || punch.status === 'HD') dailyAttendance[d] = 'HD';
          else if (punch.status === 'WO') dailyAttendance[d] = 'WO';
          else if (punch.status === 'H') dailyAttendance[d] = 'H';
          else if (punch.status === 'A') dailyAttendance[d] = 'A';
          else if (punch.status === 'LWP') dailyAttendance[d] = 'LWP';
          else dailyAttendance[d] = 'P';
        } else if (isSunday) {
          dailyAttendance[d] = 'WO';
        } else if (isHoliday) {
          dailyAttendance[d] = 'H';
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
        earningsVals[e.code] = found ? Number(found.value) || 0 : e.value;
      });

      activeDeductions.forEach((d) => {
        const found = structure?.deductions.find((sd) => sd.name.toLowerCase() === d.name.toLowerCase());
        deductionsVals[d.code] = found ? Number(found.value) || 0 : d.value;
      });

      return {
        srNo: emp.srNo || idx + 1,
        employeeId: emp.id,
        biometricId: emp.biometricId || emp.id || `EMP${idx + 1}`,
        name: emp.name,
        designation: emp.designation || 'Staff',
        groupName: getGroupName ? getGroupName(emp.groupId) : 'General',
        contractType: emp.contractType || 'Regular',
        calculationSource: (emp.calculationSource as any) || 'Fixed',
        baseAmount: Number(existingSalary?.baseAmount ?? emp.amount ?? 0),
        salaryStructureId: emp.salaryStructureId,
        dailyAttendance,
        breakDays: Number(existingSalary?.breakDays || 0),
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
    salaryStructures,
    activeEarnings,
    activeDeductions,
    getGroupName,
  ]);

  // Live calculation per row based on current cell values and applied structure formulas
  const calculatedRows = React.useMemo(() => {
    return rows.map((row, rowIdx) => {
      let presentCount = 0;
      let halfDayCount = 0;
      let onDutyCount = 0;
      let sundayCount = 0;
      let holidayCount = 0;
      let absentCount = 0;
      let lwpPunches = 0;

      for (let d = 1; d <= totalDays; d++) {
        const st = row.dailyAttendance[d] || 'A';
        if (st === 'P') presentCount++;
        else if (st === 'HD') halfDayCount++;
        else if (st === 'OD') onDutyCount++;
        else if (st === 'WO') sundayCount++;
        else if (st === 'H') holidayCount++;
        else if (st === 'LWP') lwpPunches++;
        else if (st === 'A') absentCount++;
      }

      const totalLwp = lwpPunches + absentCount;
      const payableDays = Math.max(
        0,
        presentCount +
          halfDayCount * 0.5 +
          onDutyCount +
          sundayCount +
          holidayCount -
          (Number(row.breakDays) || 0) -
          totalLwp
      );

      // Prorated Basic calculation
      const isDailyWage = row.calculationSource === 'Daily Wage';
      const proratedBasic =
        isDailyWage
          ? Math.round((Number(row.baseAmount) || 0) * payableDays)
          : totalDays > 0
          ? Math.round(((Number(row.baseAmount) || 0) / totalDays) * payableDays)
          : 0;

      // Calculate Earnings as per applied structure
      const calculatedEarningsList: { code: string; name: string; amount: number; formula: string }[] = [];
      let totalEarningsSum = 0;

      activeEarnings.forEach((e) => {
        const compVal = Number(row.earnings[e.code]) || 0;
        let amount = 0;
        let formula = '';

        if (e.code === 'EMPLOYER_EPF') {
          // Statutory EPF calculation: 12% on min(ProratedBasic, 15000)
          amount = proratedBasic > 0 ? (proratedBasic >= 15000 ? 1800 : Math.round(Math.min(proratedBasic, 15000) * 0.12)) : 0;
          formula = `=IF(Basic>=15000, 1800, ROUND(MIN(Basic, 15000)*0.12, 0))`;
        } else if (e.code === 'EMPLOYER_ESI') {
          // Employer ESI is 3.25% if prorated basic <= 21000
          amount = proratedBasic <= 21000 ? Math.round(proratedBasic * 0.0325) : 0;
          formula = `=IF(Basic<=21000, ROUND(Basic*0.0325, 0), 0)`;
        } else if (e.calculationType === 'Percentage') {
          amount = Math.round((proratedBasic * compVal) / 100);
          formula = `=ROUND(Basic * ${compVal}%, 0)`;
        } else {
          // Fixed amount
          amount = e.isAttendanceBased && totalDays > 0 ? Math.round((compVal / totalDays) * payableDays) : compVal;
          formula = e.isAttendanceBased ? `=ROUND((${compVal}/${totalDays})*PayableDays, 0)` : `=${compVal}`;
        }

        calculatedEarningsList.push({ code: e.code, name: e.name, amount, formula });
        totalEarningsSum += amount;
      });

      const grossSalary = proratedBasic + totalEarningsSum;

      // Calculate Deductions as per applied structure
      const calculatedDeductionsList: { code: string; name: string; amount: number; formula: string }[] = [];
      let totalDeductionsSum = 0;

      activeDeductions.forEach((d) => {
        const compVal = Number(row.deductions[d.code]) || 0;
        let amount = 0;
        let formula = '';

        if (d.code === 'EPF') {
          // Employee EPF Deduction: 12% on min(Basic, 15000)
          amount = proratedBasic > 0 ? (proratedBasic >= 15000 ? 1800 : Math.round(Math.min(proratedBasic, 15000) * 0.12)) : 0;
          formula = `=IF(Basic>=15000, 1800, ROUND(MIN(Basic, 15000)*0.12, 0))`;
        } else if (d.code === 'ESI') {
          // ESI Deduction: 4% if prorated basic <= 21000
          amount = proratedBasic <= 21000 ? Math.round(proratedBasic * 0.04) : 0;
          formula = `=IF(Basic<=21000, ROUND(Basic*0.04, 0), 0)`;
        } else if (d.calculationType === 'Percentage') {
          amount = Math.round((proratedBasic * compVal) / 100);
          formula = `=ROUND(Basic * ${compVal}%, 0)`;
        } else {
          amount = compVal;
          formula = `=${compVal}`;
        }

        calculatedDeductionsList.push({ code: d.code, name: d.name, amount, formula });
        totalDeductionsSum += amount;
      });

      const netSalary = Math.max(0, grossSalary - totalDeductionsSum);

      return {
        ...row,
        rowIdx,
        presentCount,
        halfDayCount,
        onDutyCount,
        sundayCount,
        holidayCount,
        absentCount,
        totalLwp,
        payableDays,
        proratedBasic,
        calculatedEarningsList,
        grossSalary,
        calculatedDeductionsList,
        totalDeductionsSum,
        netSalary,
      };
    });
  }, [rows, totalDays, activeEarnings, activeDeductions]);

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
    let staffCount = calculatedRows.length;
    let totalPayableDaysSum = 0;
    let totalGrossSum = 0;
    let totalDeductionsSum = 0;
    let totalNetSum = 0;

    calculatedRows.forEach((r) => {
      totalPayableDaysSum += r.payableDays;
      totalGrossSum += r.grossSalary;
      totalDeductionsSum += r.totalDeductionsSum;
      totalNetSum += r.netSalary;
    });

    return {
      staffCount,
      totalPayableDaysSum,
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
    setRows((prev) =>
      prev.map((r) => {
        if (r.employeeId !== employeeId) return r;
        const current = r.dailyAttendance[day] || 'A';
        // Cycle statuses: P -> HD -> OD -> WO -> H -> A -> LWP -> P
        const cycle: Record<AttendanceStatus, AttendanceStatus> = {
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
      setRows((prevRows) => {
        return prevRows.map((row) => {
          // Look for matching row in excel
          const matchedRow = data.slice(1).find((excelRow) => {
            const idCell = String(excelRow[0] || '').trim();
            const nameCell = String(excelRow[1] || '').trim().toLowerCase();
            return (
              (idCell && (idCell === row.biometricId || idCell === row.employeeId)) ||
              (nameCell && nameCell.includes(row.name.toLowerCase()))
            );
          });

          if (!matchedRow) return row;

          updatedCount++;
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
        title: 'Excel Imported to Spreadsheet',
        description: `Successfully loaded attendance data for ${updatedCount} staff members from ${file.name}.`,
      });
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Import Failed',
        description: err.message || 'Failed to read uploaded Excel file.',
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
        r.contractType,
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
      const colBreak = getColumnLetter(6 + totalDays + 6);
      const colLWP = getColumnLetter(6 + totalDays + 7);
      const colPayable = getColumnLetter(6 + totalDays + 8);

      // Add Attendance Formulas
      rowValues.push(
        { t: 'n', f: `COUNTIF(${startDayCol}${excelRowNumber}:${endDayCol}${excelRowNumber}, "P")`, v: r.presentCount },
        { t: 'n', f: `COUNTIF(${startDayCol}${excelRowNumber}:${endDayCol}${excelRowNumber}, "HD")`, v: r.halfDayCount },
        { t: 'n', f: `COUNTIF(${startDayCol}${excelRowNumber}:${endDayCol}${excelRowNumber}, "OD")`, v: r.onDutyCount },
        { t: 'n', f: `COUNTIF(${startDayCol}${excelRowNumber}:${endDayCol}${excelRowNumber}, "WO")`, v: r.sundayCount },
        { t: 'n', f: `COUNTIF(${startDayCol}${excelRowNumber}:${endDayCol}${excelRowNumber}, "H")`, v: r.holidayCount },
        { t: 'n', f: `COUNTIF(${startDayCol}${excelRowNumber}:${endDayCol}${excelRowNumber}, "A")`, v: r.absentCount },
        r.breakDays,
        { t: 'n', f: `COUNTIF(${startDayCol}${excelRowNumber}:${endDayCol}${excelRowNumber}, "LWP") + ${colA}${excelRowNumber}`, v: r.totalLwp },
        {
          t: 'n',
          f: `MAX(0, ${colPresent}${excelRowNumber} + (${colHD}${excelRowNumber}*0.5) + ${colOD}${excelRowNumber} + ${colWO}${excelRowNumber} + ${colH}${excelRowNumber} - ${colBreak}${excelRowNumber} - ${colLWP}${excelRowNumber})`,
          v: r.payableDays,
        }
      );

      // Salary Formulas
      const colBaseSalary = getColumnLetter(6 + totalDays + 9);
      const colProratedBasic = getColumnLetter(6 + totalDays + 10);

      // Base Salary
      rowValues.push(r.baseAmount);

      // Prorated Basic Formula
      if (r.calculationSource === 'Daily Wage') {
        rowValues.push({
          t: 'n',
          f: `ROUND(${colBaseSalary}${excelRowNumber} * ${colPayable}${excelRowNumber}, 0)`,
          v: r.proratedBasic,
        });
      } else {
        rowValues.push({
          t: 'n',
          f: `ROUND((${colBaseSalary}${excelRowNumber} / ${totalDays}) * ${colPayable}${excelRowNumber}, 0)`,
          v: r.proratedBasic,
        });
      }

      // Earnings Formulas
      let currentColIdx = 6 + totalDays + 11;
      const earningCols: string[] = [];

      activeEarnings.forEach((e) => {
        const colLetter = getColumnLetter(currentColIdx);
        earningCols.push(colLetter);

        const compVal = Number(r.earnings[e.code]) || 0;
        if (e.code === 'EMPLOYER_EPF') {
          rowValues.push({
            t: 'n',
            f: `IF(${colProratedBasic}${excelRowNumber}>=15000, 1800, ROUND(MIN(${colProratedBasic}${excelRowNumber}, 15000)*0.12, 0))`,
            v: r.calculatedEarningsList.find((ce) => ce.code === e.code)?.amount || 0,
          });
        } else if (e.code === 'EMPLOYER_ESI') {
          rowValues.push({
            t: 'n',
            f: `IF(${colProratedBasic}${excelRowNumber}<=21000, ROUND(${colProratedBasic}${excelRowNumber}*0.0325, 0), 0)`,
            v: r.calculatedEarningsList.find((ce) => ce.code === e.code)?.amount || 0,
          });
        } else if (e.calculationType === 'Percentage') {
          rowValues.push({
            t: 'n',
            f: `ROUND(${colProratedBasic}${excelRowNumber} * ${compVal} / 100, 0)`,
            v: r.calculatedEarningsList.find((ce) => ce.code === e.code)?.amount || 0,
          });
        } else {
          rowValues.push({
            t: 'n',
            f: e.isAttendanceBased
              ? `ROUND((${compVal}/${totalDays}) * ${colPayable}${excelRowNumber}, 0)`
              : `${compVal}`,
            v: r.calculatedEarningsList.find((ce) => ce.code === e.code)?.amount || 0,
          });
        }
        currentColIdx++;
      });

      // Gross Salary Formula
      const colGross = getColumnLetter(currentColIdx);
      const earningsSumRange =
        earningCols.length > 0
          ? `${colProratedBasic}${excelRowNumber} + SUM(${earningCols[0]}${excelRowNumber}:${earningCols[earningCols.length - 1]}${excelRowNumber})`
          : `${colProratedBasic}${excelRowNumber}`;

      rowValues.push({
        t: 'n',
        f: earningsSumRange,
        v: r.grossSalary,
      });
      currentColIdx++;

      // Deductions Formulas
      const deductionCols: string[] = [];
      activeDeductions.forEach((d) => {
        const colLetter = getColumnLetter(currentColIdx);
        deductionCols.push(colLetter);

        const compVal = Number(r.deductions[d.code]) || 0;
        if (d.code === 'EPF') {
          rowValues.push({
            t: 'n',
            f: `IF(${colProratedBasic}${excelRowNumber}>=15000, 1800, ROUND(MIN(${colProratedBasic}${excelRowNumber}, 15000)*0.12, 0))`,
            v: r.calculatedDeductionsList.find((cd) => cd.code === d.code)?.amount || 0,
          });
        } else if (d.code === 'ESI') {
          rowValues.push({
            t: 'n',
            f: `IF(${colProratedBasic}${excelRowNumber}<=21000, ROUND(${colProratedBasic}${excelRowNumber}*0.04, 0), 0)`,
            v: r.calculatedDeductionsList.find((cd) => cd.code === d.code)?.amount || 0,
          });
        } else if (d.calculationType === 'Percentage') {
          rowValues.push({
            t: 'n',
            f: `ROUND(${colProratedBasic}${excelRowNumber} * ${compVal} / 100, 0)`,
            v: r.calculatedDeductionsList.find((cd) => cd.code === d.code)?.amount || 0,
          });
        } else {
          rowValues.push(compVal);
        }
        currentColIdx++;
      });

      // Total Deductions Formula
      const colTotalDeductions = getColumnLetter(currentColIdx);
      const deductionsSumRange =
        deductionCols.length > 0
          ? `SUM(${deductionCols[0]}${excelRowNumber}:${deductionCols[deductionCols.length - 1]}${excelRowNumber})`
          : '0';

      rowValues.push({
        t: 'n',
        f: deductionsSumRange,
        v: r.totalDeductionsSum,
      });
      currentColIdx++;

      // Net Pay Formula
      rowValues.push({
        t: 'n',
        f: `MAX(0, ${colGross}${excelRowNumber} - ${colTotalDeductions}${excelRowNumber})`,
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
      description: 'Downloaded Excel file with live formulas for EPF, ESI, HRA, DA, deductions, and net salary.',
    });
  };

  // Google Sheets Embed Processor
  // ⚠️ KEY FIX: Use /pub?output=html instead of /htmlembed
  // /htmlembed requires Google account sign-in.
  // /pub?output=html works publicly as long as the sheet is:
  //   1. Published to web (File → Share → Publish to web), OR
  //   2. Shared as "Anyone with the link can view"
  const handleLoadGoogleSheet = () => {
    if (!googleSheetUrl) return;

    try {
      let embed = googleSheetUrl.trim();

      // Case 1: Already a /pub embed URL — use as-is
      if (embed.includes('/pub')) {
        setGoogleSheetEmbedUrl(embed);
        setIsGoogleSheetLoaded(true);
        toast({ title: 'Google Sheet Connected', description: 'Published sheet loaded — no sign-in required.' });
        return;
      }

      // Case 2: Standard edit/view link — extract sheet ID and convert to /pub?output=html
      const match = embed.match(/docs\.google\.com\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
      if (match && match[1]) {
        const sheetId = match[1];
        // /pub?output=html loads WITHOUT requiring Google sign-in
        // Requires: File → Share → "Anyone with the link" OR File → Publish to web
        embed = `https://docs.google.com/spreadsheets/d/${sheetId}/pub?output=html&widget=true`;
        setGoogleSheetEmbedUrl(embed);
        setIsGoogleSheetLoaded(true);
        toast({
          title: 'Google Sheet Connected',
          description: 'Sheet loading — make sure it is shared as "Anyone with the link can view".',
        });
        return;
      }

      // Case 3: Unknown URL format — try loading as-is
      setGoogleSheetEmbedUrl(embed);
      setIsGoogleSheetLoaded(true);
      toast({ title: 'Sheet URL Loaded', description: 'Attempting to display the provided URL.' });
    } catch (e: any) {
      toast({
        variant: 'destructive',
        title: 'Invalid URL',
        description: 'Please provide a valid Google Sheets URL.',
      });
    }
  };

  // Button to Update Data Directly From Sheet to App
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

          biometricRecordsToSave.push({
            employeeId: row.employeeId,
            name: row.name,
            date: dateStr,
            inTime: st === 'P' ? '09:00' : st === 'HD' ? '09:00' : '00:00',
            outTime: st === 'P' ? '17:00' : st === 'HD' ? '13:00' : '00:00',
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
      const batch = writeBatch(firestore);

      calculatedRows.forEach((row) => {
        const existingSalary = (salaries || []).find(
          (s) => s.employeeId === row.employeeId && s.month === month && s.year === year
        );

        const sid = existingSalary ? existingSalary.id : uuidv4();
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

        const draftSalary: Partial<Salary> = {
          id: sid,
          employeeId: row.employeeId,
          branchId,
          month,
          year,
          totalDays,
          payableDays: row.payableDays,
          breakDays: row.breakDays,
          lwp: row.totalLwp,
          cl: 0,
          ml: 0,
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
          isLocked: existingSalary?.isLocked || false,
          description: `Updated directly from In-App Spreadsheet (${row.payableDays} payable days, ₹${row.netSalary.toLocaleString('en-IN')} net pay)`,
        };

        batch.set(docRef, draftSalary, { merge: true });
      });

      await batch.commit();

      toast({
        title: 'App Updated Directly From Sheet!',
        description: `Successfully synchronized ${calculatedRows.length} staff attendance records and draft salaries into the application ledger.`,
      });

      if (onSyncComplete) onSyncComplete();
    } catch (e: any) {
      toast({
        variant: 'destructive',
        title: 'Sync Failed',
        description: e.message || 'Failed to update app database from spreadsheet.',
      });
    } finally {
      setIsSyncingToApp(false);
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
              <h2 className="text-xl font-black tracking-tight">Interactive Spreadsheet & Google Sheets</h2>
              <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/30 font-black text-[9px] uppercase px-2 py-0.5">
                Formula Engine Active
              </Badge>
            </div>
            <p className="text-xs text-slate-400 font-medium">
              Editable Attendance • Applied Salary Structure Formulas (EPF, ESI, HRA, DA) • Direct Sync to App
            </p>
          </div>
        </div>

        {/* Tab & Fullscreen / Exit Actions */}
        <div className="flex items-center gap-2">
          {/* Tab Selector */}
          <div className="flex bg-slate-800/80 p-1 rounded-xl border border-slate-700/60">
            <button
              onClick={() => setActiveTab('excel')}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-black transition-all flex items-center gap-1.5',
                activeTab === 'excel'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              )}
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              In-App Excel Matrix
            </button>
            <button
              onClick={() => setActiveTab('google-sheets')}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-black transition-all flex items-center gap-1.5',
                activeTab === 'google-sheets'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              )}
            >
              <Globe className="h-3.5 w-3.5" />
              Google Sheets Live Hub
            </button>
          </div>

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

      {activeTab === 'excel' ? (
        <>
          {/* Controls & Formula Bar Toolbar */}
          <div className="bg-white border-b px-6 py-3 space-y-3 shrink-0 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-4">
              {/* Left: Period & File Operations */}
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2">
                  <Select value={month.toString()} onValueChange={(v) => setMonth(Number(v))}>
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

                  <Select value={year.toString()} onValueChange={(v) => setYear(Number(v))}>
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

                {/* THE CORE BUTTON: Update Data Directly From Sheet to App */}
                <Button
                  onClick={handleUpdateAppDirectlyFromSheet}
                  disabled={isSyncingToApp}
                  className="h-10 px-5 rounded-2xl font-black text-xs uppercase tracking-wider bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg hover:shadow-emerald-200 gap-2 transition-all active:scale-95"
                >
                  {isSyncingToApp ? (
                    <>
                      <RefreshCw className="h-4 w-4 animate-spin mr-1" />
                      Syncing App Ledger...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-4 w-4 text-emerald-200" />
                      Update App Directly From Sheet
                    </>
                  )}
                </Button>
              </div>
            </div>

            {/* Formula Bar */}
            <div className="flex items-center gap-3 bg-slate-50 p-2 rounded-2xl border border-slate-200">
              <div className="flex items-center gap-1.5 px-3 py-1 bg-white rounded-xl border border-slate-200 font-mono font-black text-xs text-primary shadow-xs">
                <span>fx</span>
                <span className="text-slate-400">|</span>
                <span>{selectedCell?.coord || 'A1'}</span>
              </div>
              <div className="flex-1 font-mono text-xs text-slate-700 bg-white px-3 py-1.5 rounded-xl border border-slate-200 shadow-inner flex items-center justify-between">
                <span>{selectedCell?.formula || selectedCell?.value || 'Select any cell to inspect its Excel formula'}</span>
                {selectedCell && (
                  <Badge variant="outline" className="font-mono text-[9px] bg-slate-100">
                    {selectedCell.colLabel}: {selectedCell.value}
                  </Badge>
                )}
              </div>
              {/* Quick Status Legend / One-Click Set */}
              <div className="hidden lg:flex items-center gap-1 text-[10px] font-black">
                <span className="text-slate-400 mr-1 uppercase">Click cell to cycle:</span>
                {(['P', 'HD', 'OD', 'WO', 'H', 'A', 'LWP'] as AttendanceStatus[]).map((st) => (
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

          {/* Main Spreadsheet Grid */}
          <div className="flex-1 overflow-auto bg-white p-2">
            <ScrollArea className="h-full w-full">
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
                    <TableHead className="w-16 text-center bg-orange-50 text-orange-900">Break</TableHead>
                    <TableHead className="w-14 text-center bg-red-100 text-red-900">LWP</TableHead>
                    <TableHead className="w-20 text-center bg-indigo-100 text-indigo-950 font-black border-r border-indigo-200">
                      Payable Days
                    </TableHead>

                    {/* Salary Formula Columns */}
                    <TableHead className="w-24 text-right bg-slate-50">Base Rate</TableHead>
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
                        {d.name}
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
                      <TableRow key={r.employeeId} className="hover:bg-slate-50/80 transition-colors">
                        {/* Sr */}
                        <TableCell className="text-center font-bold text-slate-500 sticky left-0 z-10 bg-white">
                          {r.srNo}
                        </TableCell>

                        {/* Staff Name & ID */}
                        <TableCell className="sticky left-12 z-10 bg-white">
                          <div className="font-black text-slate-900 truncate max-w-[140px]">{r.name}</div>
                          <div className="text-[10px] text-slate-500 flex items-center gap-1 font-mono">
                            <span>{r.biometricId}</span>
                            <span>•</span>
                            <span className="truncate">{r.designation}</span>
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

                        {/* Payable Days (Formula: MAX(0, P + 0.5*HD + OD + WO + H - Break - LWP)) */}
                        <TableCell
                          onClick={() =>
                            setSelectedCell({
                              coord: `${getColumnLetter(6 + totalDays + 8)}${excelRowNumber}`,
                              rowId: r.employeeId,
                              colKey: 'PayableDays',
                              colLabel: 'Payable Days',
                              formula: `=MAX(0, Present + (HalfDays*0.5) + OD + WO + H - Break - LWP)`,
                              value: r.payableDays,
                            })
                          }
                          className="text-center font-black text-indigo-900 bg-indigo-50/70 border-r border-indigo-200 text-sm cursor-pointer"
                        >
                          {r.payableDays}
                        </TableCell>

                        {/* Base Rate (Editable Input) */}
                        <TableCell className="p-1 bg-slate-50">
                          <Input
                            type="number"
                            min="0"
                            value={r.baseAmount || 0}
                            onChange={(e) =>
                              handleUpdateNumericField(r.employeeId, 'baseAmount', Number(e.target.value))
                            }
                            className="h-7 w-20 text-right font-bold text-xs rounded-lg border-slate-300 bg-white ml-auto"
                          />
                        </TableCell>

                        {/* Prorated Basic (Formula: ROUND((Base / TotalDays) * PayableDays, 0)) */}
                        <TableCell
                          onClick={() =>
                            setSelectedCell({
                              coord: `${getColumnLetter(6 + totalDays + 10)}${excelRowNumber}`,
                              rowId: r.employeeId,
                              colKey: 'ProratedBasic',
                              colLabel: 'Prorated Basic Salary',
                              formula:
                                r.calculationSource === 'Daily Wage'
                                  ? `=ROUND(BaseSalary * PayableDays, 0)`
                                  : `=ROUND((BaseSalary / ${totalDays}) * PayableDays, 0)`,
                              value: `₹${r.proratedBasic.toLocaleString('en-IN')}`,
                            })
                          }
                          className="text-right font-black text-blue-900 bg-blue-50/50 cursor-pointer"
                        >
                          ₹{r.proratedBasic.toLocaleString('en-IN')}
                        </TableCell>

                        {/* Active Earnings Component Columns */}
                        {activeEarnings.map((e) => {
                          const item = r.calculatedEarningsList.find((ce) => ce.code === e.code);
                          const amt = item?.amount || 0;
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
                              className="text-right font-medium text-emerald-900 bg-emerald-50/30 cursor-pointer"
                            >
                              ₹{amt.toLocaleString('en-IN')}
                            </TableCell>
                          );
                        })}

                        {/* Gross Salary (Formula: Basic + Earnings) */}
                        <TableCell
                          onClick={() =>
                            setSelectedCell({
                              coord: `GROSS_${excelRowNumber}`,
                              rowId: r.employeeId,
                              colKey: 'GrossSalary',
                              colLabel: 'Gross Salary',
                              formula: `=SUM(ProratedBasic, ActiveEarnings)`,
                              value: `₹${r.grossSalary.toLocaleString('en-IN')}`,
                            })
                          }
                          className="text-right font-black text-indigo-900 bg-indigo-50/50 cursor-pointer"
                        >
                          ₹{r.grossSalary.toLocaleString('en-IN')}
                        </TableCell>

                        {/* Active Deductions Component Columns (EPF, ESI, TDS, etc.) */}
                        {activeDeductions.map((d) => {
                          const item = r.calculatedDeductionsList.find((cd) => cd.code === d.code);
                          const amt = item?.amount || 0;
                          return (
                            <TableCell
                              key={d.code}
                              onClick={() =>
                                setSelectedCell({
                                  coord: `D_${d.code}_${excelRowNumber}`,
                                  rowId: r.employeeId,
                                  colKey: d.code,
                                  colLabel: d.name,
                                  formula: item?.formula || `=${amt}`,
                                  value: `₹${amt.toLocaleString('en-IN')}`,
                                })
                              }
                              className="text-right font-medium text-rose-900 bg-rose-50/30 cursor-pointer"
                            >
                              ₹{amt.toLocaleString('en-IN')}
                            </TableCell>
                          );
                        })}

                        {/* Total Deductions (Formula: SUM(Deductions)) */}
                        <TableCell
                          onClick={() =>
                            setSelectedCell({
                              coord: `DED_${excelRowNumber}`,
                              rowId: r.employeeId,
                              colKey: 'TotalDeductions',
                              colLabel: 'Total Deductions',
                              formula: `=SUM(ActiveDeductions)`,
                              value: `₹${r.totalDeductionsSum.toLocaleString('en-IN')}`,
                            })
                          }
                          className="text-right font-black text-rose-900 bg-rose-50/50 cursor-pointer"
                        >
                          ₹{r.totalDeductionsSum.toLocaleString('en-IN')}
                        </TableCell>

                        {/* Net Pay (Formula: Gross - Deductions) */}
                        <TableCell
                          onClick={() =>
                            setSelectedCell({
                              coord: `NET_${excelRowNumber}`,
                              rowId: r.employeeId,
                              colKey: 'NetPay',
                              colLabel: 'Net Payable Salary',
                              formula: `=GrossSalary - TotalDeductions`,
                              value: `₹${r.netSalary.toLocaleString('en-IN')}`,
                            })
                          }
                          className="text-right font-black text-emerald-950 bg-emerald-100/70 text-sm cursor-pointer"
                        >
                          ₹{r.netSalary.toLocaleString('en-IN')}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
              <ScrollBar orientation="horizontal" />
            </ScrollArea>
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

              <Button
                onClick={handleUpdateAppDirectlyFromSheet}
                disabled={isSyncingToApp}
                className="h-10 px-6 rounded-2xl font-black text-xs uppercase tracking-wider bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg gap-2"
              >
                {isSyncingToApp ? (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin" />
                    Updating Database...
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" />
                    Update App Directly From Sheet
                  </>
                )}
              </Button>
            </div>
          </div>
        </>
      ) : (
        /* Google Sheets Embedded Live Hub */
        <div className="flex-1 flex flex-col p-6 space-y-4 bg-slate-100 overflow-hidden">

          {/* ✅ How-to notice — explains why sign-in was needed and how to fix it */}
          <div className="flex items-start gap-3 px-4 py-3 rounded-xl bg-amber-50 border border-amber-200">
            <div className="shrink-0 mt-0.5 h-5 w-5 rounded-full bg-amber-400 flex items-center justify-center">
              <span className="text-white text-[10px] font-black">!</span>
            </div>
            <div>
              <p className="text-[11px] font-black text-amber-800 uppercase tracking-wide">No Google Sign-In Required — One-time Sheet Setup</p>
              <p className="text-[11px] text-amber-700 mt-0.5 leading-relaxed">
                To embed your sheet without logging in, open your Google Sheet → <strong>Share</strong> → set to{' '}
                <strong>&quot;Anyone with the link — Viewer&quot;</strong>. Then paste the link below.
                The app auto-converts it to a public embed URL.
              </p>
              <p className="text-[10px] text-amber-600 mt-1">
                💡 Tip: For salary/attendance, use <strong>Export Matrix (.xlsx)</strong> below to upload a pre-filled sheet to Google Sheets instantly.
              </p>
            </div>
          </div>

          <div className="bg-white p-4 rounded-2xl shadow-xs border flex flex-wrap items-center justify-between gap-4">
            <div className="flex-1 min-w-[280px] space-y-1">
              <Label className="text-[10px] font-black uppercase text-slate-500">
                Google Sheets Link{' '}
                <span className="text-emerald-600 normal-case font-semibold">(Paste edit/view link — no sign-in needed if shared publicly)</span>
              </Label>
              <div className="flex gap-2">
                <Input
                  placeholder="https://docs.google.com/spreadsheets/d/.../edit"
                  value={googleSheetUrl}
                  onChange={(e) => setGoogleSheetUrl(e.target.value)}
                  className="h-10 rounded-xl bg-slate-50 font-medium text-xs"
                />
                <Button
                  onClick={handleLoadGoogleSheet}
                  className="h-10 px-5 rounded-xl font-black text-xs uppercase bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
                >
                  Load Sheet
                </Button>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {googleSheetUrl && (
                <Button
                  variant="outline"
                  onClick={() => window.open(googleSheetUrl, '_blank')}
                  className="h-10 rounded-xl font-bold text-xs gap-1.5 border-slate-200"
                >
                  <ExternalLink className="h-4 w-4" />
                  Open in Google Sheets
                </Button>
              )}
              <Button
                variant="outline"
                onClick={handleDownloadExcel}
                className="h-10 rounded-xl font-bold text-xs gap-1.5 border-indigo-200 text-indigo-700 hover:bg-indigo-50"
              >
                <Download className="h-4 w-4" />
                Export Matrix (.xlsx) for Google Sheets
              </Button>
              {!isEmbedded && (
                <Button
                  variant="ghost"
                  onClick={() => setOpen(false)}
                  className="h-10 rounded-xl font-bold text-xs text-rose-600 hover:bg-rose-50"
                >
                  Exit Sheet
                </Button>
              )}
            </div>
          </div>

          {/* Iframe Viewport */}
          <div className="flex-1 rounded-2xl overflow-hidden border shadow-inner bg-white relative">
            {googleSheetEmbedUrl ? (
              <iframe
                src={googleSheetEmbedUrl}
                className="w-full h-full border-none"
                title="Google Sheets View"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              />
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center p-8 space-y-4">
                <div className="p-4 rounded-3xl bg-emerald-50 text-emerald-600 border border-emerald-100">
                  <Globe className="h-10 w-10" />
                </div>
                <div className="max-w-md space-y-2">
                  <h3 className="text-lg font-black text-slate-800">No Google Sheet Loaded</h3>
                  <p className="text-xs text-slate-500 font-medium leading-relaxed">
                    Paste your Google Sheets link above to view, edit, or collaborate on your attendance and salary
                    sheets live inside LedgerLink without leaving the application.
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <Button
                    onClick={() => {
                      setGoogleSheetUrl(
                        'https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit'
                      );
                      setGoogleSheetEmbedUrl(
                        'https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/htmlembed?widget=true&headers=false'
                      );
                    }}
                    variant="outline"
                    className="rounded-xl font-bold text-xs"
                  >
                    Load Sample Sheet
                  </Button>
                  <Button
                    onClick={() => setActiveTab('excel')}
                    className="rounded-xl font-black text-xs bg-indigo-600 hover:bg-indigo-700 text-white"
                  >
                    Switch to In-App Excel Matrix
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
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
