'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { 
    Search, 
    Calculator,
    ChevronRight,
    Loader2,
    RefreshCw,
    ShieldCheck,
    FileSearch,
    FileText,
    Link as LinkIcon,
    Fingerprint,
    Calendar,
    Clock,
    Download,
    Printer,
    UserCheck,
    AlertCircle,
    CheckCircle2,
    FileSpreadsheet,
    Zap,
    Users,
    Activity,
    Layers,
    ChevronDown,
    ChevronUp
} from 'lucide-react';
import { format, parseISO, eachDayOfInterval, isSunday, isValid } from 'date-fns';
import { useToast } from '@/hooks/use-toast';
import { doc, writeBatch, collection, query, where, getDocs } from 'firebase/firestore';
import { useFirestore } from '@/firebase/provider';
import { v4 as uuidv4 } from 'uuid';
import type { Salary, Employee, SalaryStructure, EarningComponent, DeductionComponent, AttendanceLog } from '@/lib/types';
import { Checkbox } from '@/components/ui/checkbox';
import { cn } from '@/lib/utils';
import { useRouter } from 'next/navigation';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';

interface AttendanceRow {
    employeeId: string;
    name: string;
    contractType: Employee['contractType'];
    groupId: string | undefined;
    srNo: number | undefined;
    cl: number;
    ml: number;
    lwp: number;
    breakDays: number;
    od: number;
    hd: number;
    salaryId?: string;
    hasChanges?: boolean;
}

interface IndividualPunchDay {
    date: string;
    dayName: string;
    isWeekend: boolean;
    isHoliday: boolean;
    firstIn: string | null;
    lastOut: string | null;
    punchCount: number;
    allPunches: Array<{ time: string; direction: string; device: string }>;
    durationMinutes: number;
    durationFormatted: string;
    status: 'P' | 'HD' | 'A' | 'WO' | 'H';
    statusLabel: string;
}

const calculateSalaryForEmployee = (
    employee: Employee,
    globalStructure: SalaryStructure | undefined,
    attendance: { totalDays: number; lwp: number; cl: number; ml: number; breakDays: number; od: number; hd: number },
    allStructures: SalaryStructure[],
    isRoundingOn: boolean = true,
    payrollDate: string = new Date().toISOString().split('T')[0]
  ): Partial<Salary> => {
    const totalDays = Math.max(0, Number(attendance.totalDays || 0));
    const lwp = Math.max(0, Number(attendance.lwp || 0));
    const breakDays = Math.max(0, Number(attendance.breakDays || 0));
    const od = Math.max(0, Number(attendance.od || 0));
    const hd = Math.max(0, Number(attendance.hd || 0));
    const roundValue = (num: number) => (isRoundingOn ? Math.round(num) : num);
    
    // Payable days: present + HD*0.5 + OD - LWP - breakDays
    // OD counts as full working day, HD counts as half day
    const totalPresent = totalDays - lwp - breakDays - od - hd;
    const totalHalfDayEquivalent = hd * 0.5;
    const totalWorking = Math.max(0, totalPresent + totalHalfDayEquivalent);
    const payableDays = Math.max(0, totalWorking - lwp - breakDays);
    const prorate = (amount: number, isProrated: boolean) => isProrated && totalDays > 0 ? (amount / totalDays) * payableDays : amount;

    if (employee.calculationSource === 'Monthly Rent' && (employee.fleet || []).length > 0) {
        let totalGross = 0;
        let totalTdsSum = 0;
        const fleetBreakdown: any[] = [];
        const deductions: DeductionComponent[] = [];

        (employee.fleet || []).forEach(van => {
            const vanAmount = Number(van.amount) || 0;
            const vanPayable = roundValue((vanAmount / totalDays) * payableDays); 
            
            totalGross += vanPayable;
            
            let vanTds = 0;
            if (van.salaryStructureId) {
                const vanStructure = allStructures.find(s => s.id === van.salaryStructureId);
                const tdsComp = vanStructure?.deductions.find(d => d.name.toLowerCase() === 'tds');
                if (tdsComp) {
                    vanTds = Math.round(tdsComp.calculationType === 'Percentage' ? (vanPayable * tdsComp.value / 100) : tdsComp.value);
                }
            } else if (employee.salaryStructureId) {
                const empStructure = allStructures.find(s => s.id === employee.salaryStructureId);
                const tdsComp = empStructure?.deductions.find(d => d.name.toLowerCase() === 'tds');
                if (tdsComp) {
                    vanTds = Math.round(tdsComp.calculationType === 'Percentage' ? (vanPayable * tdsComp.value / 100) : tdsComp.value);
                }
            }
            if (!vanTds && vanPayable > 0) {
                vanTds = Math.round(vanPayable * 0.01);
            }
            totalTdsSum += vanTds;

            fleetBreakdown.push({
                vanNumber: van.vanNumber,
                routeNo: van.routeNo,
                amount: vanAmount,
                daysWorked: payableDays,
                amountPayable: vanPayable,
                tdsDeducted: vanTds,
                payableDays
            });
        });

        if (totalTdsSum > 0) {
            deductions.push({
                id: 'tds-rent',
                name: 'TDS (Rent 1%)',
                isCustom: true,
                value: totalTdsSum,
                calculationType: 'Fixed',
                isAttendanceBased: false
            });
        }

        const netPayable = totalGross - totalTdsSum;
        return {
            baseAmount: totalGross,
            payableDays,
            basicSalary: 0,
            grossSalary: totalGross,
            netSalary: netPayable,
            earnings: [],
            deductions,
            fleetBreakdown
        };
    }

    const empBaseSalary = Number(employee.amount || (employee as any).basicSalary || 0);
    const calculatedBasic = roundValue(prorate(empBaseSalary, true));
    const baseAmount = empBaseSalary;

    if (!globalStructure) {
      return { baseAmount, basicSalary: calculatedBasic, grossSalary: calculatedBasic, netSalary: calculatedBasic, payableDays, earnings: [], deductions: [], epfDeduction: 0, esiDeduction: 0, employerEpf: 0, employerEsi: 0 };
    }
  
    let appliedEarningsSum = 0;
    const calculatedEarnings: EarningComponent[] = [];

    const resolveCeiling = (component: EarningComponent | DeductionComponent) => {
        const activeRule = (component.ceilingRules || []).find(rule =>
            (!rule.fromDate || payrollDate >= rule.fromDate) && (!rule.toDate || payrollDate <= rule.toDate)
        );
        return {
            cap: Number(activeRule?.ceilingCap ?? component.ceilingCap) || 0,
            rate: Number(activeRule?.percentage ?? component.value) || 0,
        };
    };

    (globalStructure.earnings || []).forEach((earning) => {
      const { cap, rate } = resolveCeiling(earning);
      const earningBase = cap > 0 ? Math.min(baseAmount, cap) : baseAmount;
      let earningAmount = earning.calculationType === 'Percentage' ? earningBase * (rate / 100) : rate;
      const proratedAmount = roundValue(prorate(earningAmount, earning.isAttendanceBased));
      if (!['employer epf', 'employer esi', 'basic salary'].includes(earning.name.toLowerCase())) {
        appliedEarningsSum += proratedAmount;
        calculatedEarnings.push({ ...earning, value: proratedAmount, calculationType: 'Fixed' });
      }
    });
  
    let employerEpf = 0;
    const employerEpfEarning = (globalStructure.earnings || []).find(e => e.name.toLowerCase() === 'employer epf');
    if (employerEpfEarning) {
        const { cap, rate } = resolveCeiling(employerEpfEarning);
        const epfBase = cap > 0 ? Math.min(calculatedBasic, cap) : calculatedBasic;
        let epfAmount = calculatedBasic > 0 ? epfBase * ((rate || 12) / 100) : 0;
        employerEpf = roundValue(epfAmount);
        calculatedEarnings.push({ ...employerEpfEarning, name: 'Employer EPF', value: employerEpf, calculationType: 'Fixed' });
    }
  
    let employerEsi = 0;
    const employerEsiEarning = (globalStructure.earnings || []).find(e => e.name.toLowerCase() === 'employer esi');
    if (employerEsiEarning) {
        const { cap, rate } = resolveCeiling(employerEsiEarning);
        const esiRate = (rate || 4) / 100;
        let esiAmount = cap > 0 && calculatedBasic > cap ? 0 : employerEsiEarning.calculationType === 'Percentage' ? (calculatedBasic * esiRate) : rate;
        employerEsi = roundValue(esiAmount);
        calculatedEarnings.push({ ...employerEsiEarning, name: 'Employer ESI', value: employerEsi, calculationType: 'Fixed' });
    }
  
    const totalEarnings = roundValue(calculatedBasic + appliedEarningsSum + employerEpf + employerEsi);
    const calculatedDeductions: DeductionComponent[] = [];
    let totalDeductionsValue = 0;
    let epfD = 0;

    (globalStructure.deductions || []).forEach((deduction) => {
      let deductionAmount = 0;
      const nameLower = deduction.name.toLowerCase();
      const { cap, rate } = resolveCeiling(deduction);
      if (nameLower === 'epf') {
            const epfBase = cap > 0 ? Math.min(calculatedBasic, cap) : calculatedBasic;
            deductionAmount = calculatedBasic > 0 ? roundValue(epfBase * ((rate || 24) / 100)) : 0;
            epfD = deductionAmount;
      }
      else if (nameLower === 'esi') {
          const esiBase = cap > 0 ? Math.min(calculatedBasic, cap) : calculatedBasic;
          deductionAmount = cap > 0 && calculatedBasic > cap ? 0 : roundValue(esiBase * ((rate || 0.75) / 100));
      }
      else {
        const deductionBase = cap > 0 ? Math.min(calculatedBasic, cap) : calculatedBasic;
        const val = deduction.calculationType === 'Percentage' ? deductionBase * (rate / 100) : rate;
        deductionAmount = roundValue(prorate(val, deduction.isAttendanceBased));
      }
      if (deductionAmount > 0) {
          calculatedDeductions.push({ ...deduction, value: deductionAmount, calculationType: 'Fixed' });
          totalDeductionsValue += deductionAmount;
      }
    });
  
    const netSalary = totalEarnings - totalDeductionsValue;
    return { 
        baseAmount, payableDays, basicSalary: calculatedBasic, grossSalary: totalEarnings, netSalary, 
        earnings: calculatedEarnings, deductions: calculatedDeductions, adminCharge: Math.round(epfD / 24),
        employerEpf, employerEsi, epfDeduction: epfD, od: od, hd: hd
    };
  };

export default function IndividualAttendanceTab() {
  const { employees, salaries, currentUser: user, employeeGroups, salaryStructures, currentUserProfile, getGroupName, currentUserRole, holidays } = useData();
  const db = useFirestore();
  const { toast } = useToast();
  const router = useRouter();

  const [mainView, setMainView] = React.useState<'biometric-report' | 'salary-matrix'>('biometric-report');

  // -------------------------------------------------------------------------
  // STATE FOR INDIVIDUAL BIOMETRIC REPORT (DATE RANGE)
  // -------------------------------------------------------------------------
  const now = new Date();
  const firstDayOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0];
  const todayStr = now.toISOString().split('T')[0];

  const [selectedEmpId, setSelectedEmpId] = React.useState<string>('');
  const [empSearch, setEmpSearch] = React.useState<string>('');
  const [reportStartDate, setReportStartDate] = React.useState<string>(firstDayOfMonth);
  const [reportEndDate, setReportEndDate] = React.useState<string>(todayStr);
  const [isLoadingReport, setIsLoadingReport] = React.useState<boolean>(false);
  const [dailyPunches, setDailyPunches] = React.useState<IndividualPunchDay[]>([]);
  const [expandedDate, setExpandedDate] = React.useState<string | null>(null);

  // Auto-select first employee if none selected
  React.useEffect(() => {
    if (!selectedEmpId && employees && employees.length > 0) {
      setSelectedEmpId(employees[0].id);
    }
  }, [employees, selectedEmpId]);

  const selectedEmployee = React.useMemo(() => {
    return (employees || []).find(e => e.id === selectedEmpId) || null;
  }, [employees, selectedEmpId]);

  const filteredEmployeesForDropdown = React.useMemo(() => {
    const q = empSearch.toLowerCase().trim();
    if (!q) return employees || [];
    return (employees || []).filter(e => 
      e.name.toLowerCase().includes(q) || 
      (e.srNo && String(e.srNo).includes(q)) ||
      (e.biometricId && e.biometricId.toLowerCase().includes(q)) ||
      (e.designation && e.designation.toLowerCase().includes(q))
    );
  }, [employees, empSearch]);

  // Quick Date Range Presets
  const handleDatePreset = (preset: 'today' | 'this_month' | 'prev_month' | 'last_30') => {
    const today = new Date();
    if (preset === 'today') {
      const d = today.toISOString().split('T')[0];
      setReportStartDate(d);
      setReportEndDate(d);
    } else if (preset === 'this_month') {
      const start = new Date(today.getFullYear(), today.getMonth(), 1).toISOString().split('T')[0];
      const end = today.toISOString().split('T')[0];
      setReportStartDate(start);
      setReportEndDate(end);
    } else if (preset === 'prev_month') {
      const start = new Date(today.getFullYear(), today.getMonth() - 1, 1).toISOString().split('T')[0];
      const end = new Date(today.getFullYear(), today.getMonth(), 0).toISOString().split('T')[0];
      setReportStartDate(start);
      setReportEndDate(end);
    } else if (preset === 'last_30') {
      const start = new Date(today.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
      const end = today.toISOString().split('T')[0];
      setReportStartDate(start);
      setReportEndDate(end);
    }
  };

  // Fetch Individual Biometric Punches across Date Range
  const fetchIndividualReport = React.useCallback(async () => {
    if (!selectedEmployee) {
      toast({ variant: 'destructive', title: 'Select Staff', description: 'Please select an employee first.' });
      return;
    }
    if (!reportStartDate || !reportEndDate) {
      toast({ variant: 'destructive', title: 'Select Dates', description: 'Please select valid start and end dates.' });
      return;
    }

    setIsLoadingReport(true);
    try {
      const bId = selectedEmployee.biometricId || String(selectedEmployee.srNo || '');
      const rawLogs: Array<{ date: string; time: string; direction: string; device: string }> = [];

      // 1. Fetch from Firestore attendance_logs
      if (db) {
        try {
          const logsRef = collection(db, 'attendance_logs');
          // Query by employeeId
          const qEmp = query(
            logsRef,
            where('employeeId', '==', selectedEmployee.id),
            where('logDate', '>=', reportStartDate),
            where('logDate', '<=', reportEndDate)
          );
          const snapEmp = await getDocs(qEmp);
          snapEmp.forEach(d => {
            const data = d.data() as AttendanceLog;
            if (data.logDate && data.logTime) {
              rawLogs.push({
                date: data.logDate,
                time: data.logTime,
                direction: data.punchType || 'IN',
                device: data.deviceId || 'Biometric',
              });
            }
          });

          // Also query by biometricId if distinct
          if (bId && bId !== selectedEmployee.id) {
            const qBio = query(
              logsRef,
              where('biometricId', '==', bId),
              where('logDate', '>=', reportStartDate),
              where('logDate', '<=', reportEndDate)
            );
            const snapBio = await getDocs(qBio);
            snapBio.forEach(d => {
              const data = d.data() as AttendanceLog;
              if (data.logDate && data.logTime) {
                rawLogs.push({
                  date: data.logDate,
                  time: data.logTime,
                  direction: data.punchType || 'IN',
                  device: data.deviceId || 'Biometric',
                });
              }
            });
          }
        } catch (fErr) {
          console.warn('Firestore attendance log query:', fErr);
        }
      }

      // 2. Fetch live from SQL Webhook / Machine API
      try {
        if (!user) throw new Error('Sign in before syncing biometric punches.');
        const branchId = currentUserProfile?.branchId || user.uid;
        const res = await fetch('/api/biometric/sql-webhook', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${await user.getIdToken()}`,
          },
          body: JSON.stringify({
            action: 'live_pull_sql',
            branchId,
            startDate: reportStartDate,
            endDate: reportEndDate,
            limit: 5000,
          }),
        });
        if (res.ok && (res.headers.get('content-type') || '').includes('application/json')) {
          const json = await res.json();
          if (json.success && Array.isArray(json.punches)) {
            json.punches.forEach((p: any) => {
              const empCode = String(p.employeeCode || p.biometricId || '').trim().toLowerCase();
              const targetBId = String(bId).trim().toLowerCase();
              const targetSr = String(selectedEmployee.srNo || '').trim().toLowerCase();
              const targetEmpId = String(selectedEmployee.id).trim().toLowerCase();

              if (empCode && (empCode === targetBId || empCode === targetSr || empCode === targetEmpId)) {
                rawLogs.push({
                  date: p.logDate,
                  time: p.logTime,
                  direction: p.direction || 'IN',
                  device: p.deviceNo || 'Machine #1',
                });
              }
            });
          }
        }
      } catch (sqlErr) {
        console.warn('Live SQL pull error:', sqlErr);
      }

      // Deduplicate punches
      const uniqueMap = new Map<string, { date: string; time: string; direction: string; device: string }>();
      rawLogs.forEach(p => {
        const key = `${p.date}_${p.time}_${p.direction}`;
        if (!uniqueMap.has(key)) uniqueMap.set(key, p);
      });
      const uniquePunches = Array.from(uniqueMap.values());

      // 3. Build day-by-day record for the entire date range
      const start = parseISO(reportStartDate);
      const end = parseISO(reportEndDate);
      if (!isValid(start) || !isValid(end) || start > end) {
        toast({ variant: 'destructive', title: 'Invalid Range', description: 'Start date cannot be after end date.' });
        setIsLoadingReport(false);
        return;
      }

      const daysInRange = eachDayOfInterval({ start, end });
      const dayRecords: IndividualPunchDay[] = daysInRange.map(dayObj => {
        const dateStr = format(dayObj, 'yyyy-MM-dd');
        const dayName = format(dayObj, 'EEEE');
        const weekend = isSunday(dayObj);

        // Check if holiday
        const isHol = Array.isArray(holidays?.holidays) ? holidays.holidays.includes(dateStr) : false;

        const dayPunches = uniquePunches
          .filter(p => p.date === dateStr)
          .sort((a, b) => a.time.localeCompare(b.time));

        let firstIn: string | null = null;
        let lastOut: string | null = null;
        let durationMinutes = 0;

        if (dayPunches.length > 0) {
          firstIn = dayPunches[0].time;
          lastOut = dayPunches[dayPunches.length - 1].time;

          if (dayPunches.length > 1 && firstIn !== lastOut) {
            const [h1, m1] = firstIn.split(':').map(Number);
            const [h2, m2] = lastOut.split(':').map(Number);
            durationMinutes = Math.max(0, (h2 * 60 + (m2 || 0)) - (h1 * 60 + (m1 || 0)));
          } else {
            // Single punch default estimate: full half-day or 4 hours
            durationMinutes = 240;
          }
        }

        const hrs = Math.floor(durationMinutes / 60);
        const mins = durationMinutes % 60;
        const durationFormatted = durationMinutes > 0 ? `${hrs}h ${mins}m` : '-';

        // Evaluate Status
        let status: 'P' | 'HD' | 'A' | 'WO' | 'H' = 'A';
        let statusLabel = 'Absent';

        if (dayPunches.length > 0) {
          if (durationMinutes >= 330) { // >= 5.5 hours = Full Day Present
            status = 'P';
            statusLabel = 'Present (Full Day)';
          } else if (durationMinutes >= 180) { // >= 3 hours = Half Day
            status = 'HD';
            statusLabel = 'Half Day (HD)';
          } else {
            status = 'P';
            statusLabel = 'Present (Single Punch)';
          }
        } else if (isHol) {
          status = 'H';
          statusLabel = 'Official Holiday';
        } else if (weekend) {
          status = 'WO';
          statusLabel = 'Weekly Off';
        }

        return {
          date: dateStr,
          dayName,
          isWeekend: weekend,
          isHoliday: isHol,
          firstIn,
          lastOut,
          punchCount: dayPunches.length,
          allPunches: dayPunches,
          durationMinutes,
          durationFormatted,
          status,
          statusLabel,
        };
      });

      setDailyPunches(dayRecords);
      toast({
        title: 'Report Compiled',
        description: `Loaded ${uniquePunches.length} biometric logs across ${dayRecords.length} days for ${selectedEmployee.name}.`,
      });
    } catch (err: any) {
      console.error('Error compiling individual report:', err);
      toast({ variant: 'destructive', title: 'Error', description: err?.message || 'Could not compile report.' });
    } finally {
      setIsLoadingReport(false);
    }
  }, [selectedEmployee, reportStartDate, reportEndDate, db, holidays, toast]);

  // Auto-run report when employee or date changes
  React.useEffect(() => {
    if (selectedEmpId && reportStartDate && reportEndDate) {
      fetchIndividualReport();
    }
  }, [selectedEmpId, reportStartDate, reportEndDate, fetchIndividualReport]);

  // Summary Metrics for the individual
  const reportMetrics = React.useMemo(() => {
    const totalDays = dailyPunches.length;
    const presentDays = dailyPunches.filter(d => d.status === 'P').length;
    const halfDays = dailyPunches.filter(d => d.status === 'HD').length;
    const absentDays = dailyPunches.filter(d => d.status === 'A').length;
    const holidaysOff = dailyPunches.filter(d => d.status === 'H' || d.status === 'WO').length;
    const totalMinutes = dailyPunches.reduce((acc, d) => acc + d.durationMinutes, 0);
    const totalHours = (totalMinutes / 60).toFixed(1);
    const presentCount = presentDays + halfDays;
    const avgMinutes = presentCount > 0 ? Math.round(totalMinutes / presentCount) : 0;
    const avgHours = `${Math.floor(avgMinutes / 60)}h ${avgMinutes % 60}m`;
    const totalPunches = dailyPunches.reduce((acc, d) => acc + d.punchCount, 0);

    return {
      totalDays,
      presentDays,
      halfDays,
      absentDays,
      holidaysOff,
      totalHours,
      avgHours,
      totalPunches,
    };
  }, [dailyPunches]);

  // Export CSV
  const handleExportCsv = () => {
    if (dailyPunches.length === 0 || !selectedEmployee) return;
    const headers = ['Date', 'Day', 'First IN', 'Last OUT', 'Punch Count', 'Duration', 'Status', 'All Punches'];
    const rows = dailyPunches.map(d => [
      d.date,
      d.dayName,
      d.firstIn || '-',
      d.lastOut || '-',
      d.punchCount,
      d.durationFormatted,
      d.statusLabel,
      d.allPunches.map(p => `${p.time} (${p.direction})`).join('; ')
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(r => r.map(c => `"${c}"`).join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Biometric_Report_${selectedEmployee.name.replace(/\s+/g, '_')}_${reportStartDate}_to_${reportEndDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast({ title: 'CSV Exported', description: 'Individual biometric statement downloaded.' });
  };

  // Print Statement
  const handlePrint = () => {
    window.print();
  };

  // -------------------------------------------------------------------------
  // STATE FOR MONTHLY SALARY LEAVE ADJUSTMENTS (PRESERVED)
  // -------------------------------------------------------------------------
  const today = new Date();
  const prevMonthDate = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  const [month, setMonth] = React.useState<number>(prevMonthDate.getMonth() + 1);
  const [year, setYear] = React.useState<number>(today.getFullYear());
  const [attendanceData, setAttendanceData] = React.useState<AttendanceRow[]>([]);
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set());
  const [isSaving, setIsSaving] = React.useState(false);
  const [groupFilter, setGroupFilter] = React.useState('all');
  const [searchQuery, setSearchQuery] = React.useState('');
  const totalDaysInMonth = new Date(year, month, 0).getDate();

  const isAdmin = currentUserRole === 'admin';
  const sortedGroups = React.useMemo(() => [...(employeeGroups || [])].sort((a,b) => (Number(a.srNo) || 999) - (Number(b.srNo) || 999)), [employeeGroups]);

  React.useEffect(() => {
    if (sortedGroups.length > 0 && groupFilter === 'all') {
        setGroupFilter(sortedGroups[0].id);
    }
  }, [sortedGroups, groupFilter]);

  const isEditingRef = React.useRef(false);

  React.useEffect(() => {
    if (!isEditingRef.current || selectedIds.size === 0) {
        const data = (employees || []).map(emp => {
            const s = (salaries || []).find(s => s.employeeId === emp.id && s.month === month && s.year === year);
            return { 
              employeeId: emp.id, 
              name: emp.name, 
              contractType: emp.contractType, 
              groupId: emp.groupId, 
              srNo: emp.srNo, 
              cl: Number(s?.cl || 0), 
              ml: Number(s?.ml || 0), 
              lwp: Number(s?.lwp || 0), 
              breakDays: Number(s?.breakDays || 0), 
              od: Number(s?.od || 0), 
              hd: Number(s?.hd || 0),
              salaryId: s?.id,
              hasChanges: false
            };
          });
          setAttendanceData(data);
    }
  }, [employees, salaries, month, year, selectedIds.size]);

  const filteredAttendanceData = React.useMemo(() => {
    let list = [...attendanceData].sort((a, b) => (Number(a.srNo) || 9999) - (Number(b.srNo) || 9999));
    if (groupFilter !== 'all') {
        list = groupFilter === 'unassigned' ? list.filter(r => !r.groupId) : list.filter(r => r.groupId === groupFilter);
    }
    if (searchQuery) { 
        const q = searchQuery.toLowerCase(); 
        list = list.filter(r => r.name.toLowerCase().includes(q) || (r.srNo && String(r.srNo).includes(q))); 
    }
    return list;
  }, [attendanceData, groupFilter, searchQuery]);

  const handleInputChange = (employeeId: string, field: keyof AttendanceRow, value: string) => {
      isEditingRef.current = true;
      const numValue = parseFloat(value);
      if (isNaN(numValue)) return;

      setAttendanceData(prev => prev.map(row => 
          row.employeeId === employeeId ? { ...row, [field]: numValue, hasChanges: true } : row
      ));
      if (!selectedIds.has(employeeId)) {
          setSelectedIds(prev => new Set([...Array.from(prev), employeeId]));
      }
  };

  const handleToggleSelect = (id: string) => {
      setSelectedIds(prev => {
          const next = new Set(prev);
          if (next.has(id)) next.delete(id);
          else next.add(id);
          return next;
      });
  };

  const handleSelectAllFiltered = (checked: boolean | string) => {
      if (checked) {
          setSelectedIds(new Set(filteredAttendanceData.map(r => r.employeeId)));
      } else {
          setSelectedIds(new Set());
      }
  };

  const handleSaveSelected = async (targetStatus: 'draft' | 'approved' = 'draft', employeeIds: string[] = Array.from(selectedIds)) => {
    if (!db || !user || !currentUserProfile || employeeIds.length === 0) return;
    setIsSaving(true);
    const batch = writeBatch(db);
    const branchId = currentUserProfile.branchId || user.uid;
    
    let processedCount = 0;
    attendanceData.filter(r => employeeIds.includes(r.employeeId)).forEach(rowData => {
        const employee = (employees || []).find(e => e.id === rowData.employeeId);
        if (!employee) return;
        
        const payrollDate = `${year}-${String(month).padStart(2, '0')}-01`;
        const assignment = [...(employee.salaryStructureAssignments || [])]
            .sort((a, b) => b.fromDate.localeCompare(a.fromDate))
            .find(item => payrollDate >= item.fromDate && (!item.toDate || payrollDate <= item.toDate));
        const structure = salaryStructures.find(s => s.id === (assignment?.salaryStructureId || employee.salaryStructureId));
        const calculated = calculateSalaryForEmployee(employee, structure, { totalDays: totalDaysInMonth, cl: rowData.cl, ml: rowData.ml, lwp: rowData.lwp, breakDays: rowData.breakDays, od: rowData.od, hd: rowData.hd }, salaryStructures, true, payrollDate);
        
        const updateData: Partial<Salary> = { 
            cl: rowData.cl, 
            ml: rowData.ml, 
            lwp: rowData.lwp, 
            breakDays: rowData.breakDays,
            od: rowData.od,
            hd: rowData.hd,
            ...calculated, 
            branchId 
        };

        if (rowData.salaryId) {
            batch.update(doc(db, 'salaries', rowData.salaryId), { ...updateData, status: targetStatus });
        } else {
            const id = uuidv4();
            batch.set(doc(db, 'salaries', id), { 
                ...updateData, 
                id, 
                employeeId: employee.id, 
                month, 
                year, 
                status: targetStatus, 
                createdBy: user.uid, 
                totalDays: totalDaysInMonth 
            });
        }
        processedCount++;
    });

    try { 
        await batch.commit(); 
        toast({ title: 'Success', description: `Recorded ${processedCount} entries as ${targetStatus}.` }); 
        isEditingRef.current = false;
        setSelectedIds(new Set()); 
    } catch (e) { 
        toast({ variant: 'destructive', title: 'Error', description: 'Failed to record entries.' }); 
    } finally { 
        setIsSaving(false); 
    }
  };

  // Pull attendance from attendance management (attendance_logs)
  const pullAttendanceFromManagement = async () => {
    if (!db || !user || !currentUserProfile) {
      toast({ variant: 'destructive', title: 'Error', description: 'Sign in required to pull attendance.' });
      return;
    }
    setIsSaving(true);
    try {
      const branchId = currentUserProfile.branchId || user.uid;
      const start = new Date(year, month - 1, 1).toISOString().split('T')[0];
      const end = new Date(year, month, 0).toISOString().split('T')[0];

      // Fetch attendance_logs from Firestore
      const logsRef = collection(db, 'attendance_logs');
      const q = query(logsRef, where('employeeId', '!=', ''), where('logDate', '>=', start), where('logDate', '<=', end));
      const snap = await getDocs(q);

      const records: any[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data() as any;
        records.push({
          employeeId: d.employeeId,
          biometricId: d.biometricId || d.employeeId,
          date: d.logDate,
          inTime: d.logTime ? `${d.logTime.substring(0, 5)}:${d.logTime.length > 5 ? d.logTime.substring(6)}` : '09:00',
          outTime: d.logTime ? `${d.logTime.substring(0, 5)}:${d.logTime.length > 5 ? d.logTime.substring(6)}` : '17:00',
          status: 'P',
          remarks: 'Pulled from attendance management system'
        });
      });

      if (records.length > 0) {
        // Save to biometricData collection
        await setDoc(doc(db, 'biometricData', branchId), {
          userId: user.uid,
          branchId,
          data: records,
          updatedAt: new Date().toISOString()
        }, { merge: true });

        toast({ title: 'Pulled', description: `Imported ${records.length} attendance records from management system.` });
      } else {
        toast({ title: 'No Data', description: 'No attendance records found for this period.' });
      }
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Pull Failed', description: e.message || 'Could not pull attendance.' });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6 text-slate-900">
      {/* MODE TOGGLE HEADER */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-gradient-to-r from-emerald-500/10 via-amber-500/5 to-teal-500/10 p-4 rounded-3xl border border-emerald-500/20 shadow-sm no-print">
        <div className="flex items-center gap-3">
          <div className="h-11 w-11 rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white flex items-center justify-center font-black shadow-md">
            <Fingerprint className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-xl font-black uppercase tracking-tight text-slate-900">
              Individual Attendance & Biometric Intelligence
            </h2>
            <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
              Date Range Biometric Punch Audit • Daily Log Verification • Payroll Leave Matrix
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant={mainView === 'biometric-report' ? 'default' : 'outline'}
            onClick={() => setMainView('biometric-report')}
            className={cn(
              "h-10 px-5 rounded-2xl font-black text-xs uppercase tracking-wider gap-2 shadow-sm",
              mainView === 'biometric-report' 
                ? "bg-emerald-600 hover:bg-emerald-700 text-white" 
                : "border-slate-300 text-slate-700 hover:bg-slate-100"
            )}
          >
            <Clock className="h-4 w-4" />
            <span>Biometric Report (Date Range)</span>
          </Button>

          <Button
            variant={mainView === 'salary-matrix' ? 'default' : 'outline'}
            onClick={() => setMainView('salary-matrix')}
            className={cn(
              "h-10 px-5 rounded-2xl font-black text-xs uppercase tracking-wider gap-2 shadow-sm",
              mainView === 'salary-matrix' 
                ? "bg-primary hover:bg-primary/90 text-white" 
                : "border-slate-300 text-slate-700 hover:bg-slate-100"
            )}
          >
            <Calculator className="h-4 w-4" />
            <span>Salary Leave Matrix (CL/ML)</span>
          </Button>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* VIEW 1: INDIVIDUAL BIOMETRIC REPORT (DATE RANGE) */}
      {/* ========================================================================= */}
      {mainView === 'biometric-report' && (
        <div className="space-y-6">
          {/* FILTER CONTROLS CARD */}
          <Card className="rounded-[2.5rem] border border-slate-200 shadow-md bg-white overflow-hidden no-print">
            <CardHeader className="p-6 pb-4 border-b bg-slate-50/70">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <CardTitle className="text-lg font-black uppercase tracking-tight flex items-center gap-2">
                    <UserCheck className="h-5 w-5 text-emerald-600" />
                    <span>Staff Biometric Query & Date Pool</span>
                  </CardTitle>
                  <CardDescription className="text-xs font-semibold text-slate-500">
                    Select any staff member and date range to pull live machine logs, punch history, and working hours.
                  </CardDescription>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleDatePreset('today')}
                    className="h-8 px-3 rounded-xl text-xs font-bold border-slate-300 hover:bg-slate-100"
                  >
                    Today
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleDatePreset('this_month')}
                    className="h-8 px-3 rounded-xl text-xs font-bold border-slate-300 hover:bg-slate-100"
                  >
                    This Month
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleDatePreset('prev_month')}
                    className="h-8 px-3 rounded-xl text-xs font-bold border-slate-300 hover:bg-slate-100"
                  >
                    Last Month
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleDatePreset('last_30')}
                    className="h-8 px-3 rounded-xl text-xs font-bold border-slate-300 hover:bg-slate-100"
                  >
                    Last 30 Days
                  </Button>
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-6">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
                {/* Employee Selector */}
                <div className="md:col-span-5 space-y-1.5">
                  <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                    <Users className="h-3.5 w-3.5 text-primary" />
                    Select Staff Member
                  </Label>
                  <Select value={selectedEmpId} onValueChange={setSelectedEmpId}>
                    <SelectTrigger className="h-11 rounded-2xl bg-slate-50 font-bold border-slate-200">
                      <SelectValue placeholder="Choose an employee..." />
                    </SelectTrigger>
                    <SelectContent className="max-h-80 rounded-2xl shadow-2xl">
                      <div className="p-2 border-b">
                        <Input
                          placeholder="Search staff name, code, designation..."
                          value={empSearch}
                          onChange={e => setEmpSearch(e.target.value)}
                          className="h-9 rounded-xl text-xs font-medium"
                        />
                      </div>
                      {filteredEmployeesForDropdown.map(emp => (
                        <SelectItem key={emp.id} value={emp.id} className="text-xs py-2">
                          <div className="flex items-center justify-between w-full gap-4">
                            <span className="font-black text-slate-900">{emp.name}</span>
                            <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                              <span>{emp.designation || 'Staff'}</span>
                              {emp.biometricId && (
                                <Badge variant="secondary" className="text-[9px] font-mono px-1.5 py-0 bg-emerald-100 text-emerald-800">
                                  ID: {emp.biometricId}
                                </Badge>
                              )}
                            </div>
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Start Date */}
                <div className="md:col-span-3 space-y-1.5">
                  <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-emerald-600" />
                    Start Date
                  </Label>
                  <Input
                    type="date"
                    value={reportStartDate}
                    onChange={e => setReportStartDate(e.target.value)}
                    className="h-11 rounded-2xl bg-slate-50 font-bold border-slate-200"
                  />
                </div>

                {/* End Date */}
                <div className="md:col-span-3 space-y-1.5">
                  <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-teal-600" />
                    End Date
                  </Label>
                  <Input
                    type="date"
                    value={reportEndDate}
                    onChange={e => setReportEndDate(e.target.value)}
                    className="h-11 rounded-2xl bg-slate-50 font-bold border-slate-200"
                  />
                </div>

                {/* Action Trigger */}
                <div className="md:col-span-1">
                  <Button
                    onClick={fetchIndividualReport}
                    disabled={isLoadingReport}
                    className="h-11 w-full rounded-2xl font-black bg-emerald-600 hover:bg-emerald-700 text-white shadow-md active:scale-95 transition-all"
                    title="Refresh Punch Data"
                  >
                    {isLoadingReport ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* REPORT SUMMARY & STATEMENT */}
          {selectedEmployee && (
            <div className="space-y-6">
              {/* STAFF OVERVIEW BANNER */}
              <Card className="rounded-[2rem] border border-emerald-500/20 bg-gradient-to-r from-emerald-50 via-teal-50 to-white shadow-sm overflow-hidden">
                <CardContent className="p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
                  <div className="flex items-center gap-4">
                    <div className="h-14 w-14 rounded-2xl bg-emerald-600 text-white flex items-center justify-center font-black text-xl shadow-md">
                      {selectedEmployee.name.charAt(0)}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-xl font-black text-slate-900 uppercase tracking-tight">
                          {selectedEmployee.name}
                        </h3>
                        <Badge variant="outline" className="bg-emerald-100 text-emerald-800 border-emerald-300 font-black text-[10px] uppercase">
                          SR #{selectedEmployee.srNo || '-'}
                        </Badge>
                      </div>
                      <p className="text-xs font-bold text-slate-600 mt-0.5">
                        {selectedEmployee.designation || 'Staff'} • {selectedEmployee.contractType || 'Regular'} • {getGroupName(selectedEmployee.groupId)}
                      </p>
                      <div className="flex items-center gap-3 mt-1.5 text-[11px] font-mono font-bold text-emerald-700">
                        <span>Biometric ID: <b>{selectedEmployee.biometricId || 'Unmapped'}</b></span>
                        <span>•</span>
                        <span>Date Range: <b>{reportStartDate}</b> to <b>{reportEndDate}</b></span>
                      </div>
                    </div>
                  </div>

                  {/* ACTION BUTTONS */}
                  <div className="flex items-center gap-2.5 flex-wrap no-print">
                    <Button
                      variant="outline"
                      onClick={handleExportCsv}
                      disabled={dailyPunches.length === 0}
                      className="h-10 px-4 rounded-xl font-black text-xs uppercase tracking-wider border-slate-300 hover:bg-slate-100 shadow-sm gap-2"
                    >
                      <Download className="h-4 w-4 text-emerald-600" />
                      <span>Export CSV</span>
                    </Button>

                    <Button
                      variant="outline"
                      onClick={handlePrint}
                      disabled={dailyPunches.length === 0}
                      className="h-10 px-4 rounded-xl font-black text-xs uppercase tracking-wider border-slate-300 hover:bg-slate-100 shadow-sm gap-2"
                    >
                      <Printer className="h-4 w-4 text-primary" />
                      <span>Print Statement</span>
                    </Button>
                  </div>
                </CardContent>
              </Card>

              {/* KPI METRIC CARDS */}
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
                <Card className="rounded-2xl border-slate-200 bg-white shadow-sm p-4 text-center">
                  <p className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">Total Days</p>
                  <p className="text-2xl font-black text-slate-900 mt-1">{reportMetrics.totalDays}</p>
                  <p className="text-[9px] font-bold text-slate-500 mt-0.5">In Range</p>
                </Card>

                <Card className="rounded-2xl border-emerald-500/20 bg-emerald-50/50 shadow-sm p-4 text-center">
                  <p className="text-[10px] font-black uppercase tracking-wider text-emerald-700">Days Present</p>
                  <p className="text-2xl font-black text-emerald-800 mt-1">{reportMetrics.presentDays}</p>
                  <p className="text-[9px] font-bold text-emerald-600 mt-0.5">Full Day (P)</p>
                </Card>

                <Card className="rounded-2xl border-amber-500/20 bg-amber-50/50 shadow-sm p-4 text-center">
                  <p className="text-[10px] font-black uppercase tracking-wider text-amber-700">Half Days</p>
                  <p className="text-2xl font-black text-amber-800 mt-1">{reportMetrics.halfDays}</p>
                  <p className="text-[9px] font-bold text-amber-600 mt-0.5">Partial (HD)</p>
                </Card>

                <Card className="rounded-2xl border-rose-500/20 bg-rose-50/50 shadow-sm p-4 text-center">
                  <p className="text-[10px] font-black uppercase tracking-wider text-rose-700">Days Absent</p>
                  <p className="text-2xl font-black text-rose-800 mt-1">{reportMetrics.absentDays}</p>
                  <p className="text-[9px] font-bold text-rose-600 mt-0.5">No Punch (A)</p>
                </Card>

                <Card className="rounded-2xl border-blue-500/20 bg-blue-50/50 shadow-sm p-4 text-center">
                  <p className="text-[10px] font-black uppercase tracking-wider text-blue-700">Holidays/Off</p>
                  <p className="text-2xl font-black text-blue-800 mt-1">{reportMetrics.holidaysOff}</p>
                  <p className="text-[9px] font-bold text-blue-600 mt-0.5">Sun & Gazette</p>
                </Card>

                <Card className="rounded-2xl border-teal-500/20 bg-teal-50/50 shadow-sm p-4 text-center">
                  <p className="text-[10px] font-black uppercase tracking-wider text-teal-700">Total Hours</p>
                  <p className="text-2xl font-black text-teal-800 mt-1">{reportMetrics.totalHours}h</p>
                  <p className="text-[9px] font-bold text-teal-600 mt-0.5">Duration Worked</p>
                </Card>

                <Card className="rounded-2xl border-purple-500/20 bg-purple-50/50 shadow-sm p-4 text-center">
                  <p className="text-[10px] font-black uppercase tracking-wider text-purple-700">Avg Hours/Day</p>
                  <p className="text-2xl font-black text-purple-800 mt-1">{reportMetrics.avgHours}</p>
                  <p className="text-[9px] font-bold text-purple-600 mt-0.5">On Active Days</p>
                </Card>
              </div>

              {/* DETAILED DAILY ATTENDANCE BREAKDOWN */}
              <Card className="rounded-[2.5rem] border border-slate-200 shadow-lg bg-white overflow-hidden">
                <CardHeader className="p-6 pb-4 border-b flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <CardTitle className="text-lg font-black uppercase tracking-tight flex items-center gap-2">
                      <Clock className="h-5 w-5 text-emerald-600" />
                      <span>Daily Biometric Punch Logs & Hours Breakdown</span>
                    </CardTitle>
                    <CardDescription className="text-xs font-semibold text-slate-500">
                      Showing every day from {reportStartDate} to {reportEndDate} with calculated punch intervals.
                    </CardDescription>
                  </div>

                  <Badge variant="outline" className="font-mono text-xs font-black text-slate-700 bg-slate-50 px-3 py-1">
                    {reportMetrics.totalPunches} Total Machine Punches
                  </Badge>
                </CardHeader>

                <CardContent className="p-0">
                  {isLoadingReport ? (
                    <div className="py-20 text-center space-y-3">
                      <Loader2 className="h-10 w-10 animate-spin text-emerald-600 mx-auto" />
                      <p className="text-xs font-black uppercase tracking-wider text-muted-foreground">
                        Compiling Punch Records...
                      </p>
                    </div>
                  ) : dailyPunches.length === 0 ? (
                    <div className="py-20 text-center space-y-2 opacity-50">
                      <FileSearch className="h-10 w-10 mx-auto text-slate-400" />
                      <p className="text-sm font-black uppercase">No biometric punch logs found</p>
                      <p className="text-xs">Try selecting a different date range or verifying staff Biometric ID.</p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <Table>
                        <TableHeader className="bg-slate-50">
                          <TableRow>
                            <TableHead className="w-10 text-center text-[10px] font-black uppercase">#</TableHead>
                            <TableHead className="w-28 text-[10px] font-black uppercase">Date</TableHead>
                            <TableHead className="w-28 text-[10px] font-black uppercase">Day</TableHead>
                            <TableHead className="w-28 text-[10px] font-black uppercase">First IN</TableHead>
                            <TableHead className="w-28 text-[10px] font-black uppercase">Last OUT</TableHead>
                            <TableHead className="w-24 text-center text-[10px] font-black uppercase">Punches</TableHead>
                            <TableHead className="w-28 text-right text-[10px] font-black uppercase">Duration</TableHead>
                            <TableHead className="w-36 text-center text-[10px] font-black uppercase">Status</TableHead>
                            <TableHead className="text-right pr-6 text-[10px] font-black uppercase">Punch Audit Trail</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {dailyPunches.map((day, idx) => {
                            const isExpanded = expandedDate === day.date;
                            return (
                              <React.Fragment key={day.date}>
                                <TableRow 
                                  className={cn(
                                    "transition-colors cursor-pointer",
                                    day.status === 'P' && "hover:bg-emerald-50/40",
                                    day.status === 'HD' && "hover:bg-amber-50/40 bg-amber-50/15",
                                    day.status === 'A' && "hover:bg-rose-50/40 bg-rose-50/15",
                                    day.status === 'WO' && "bg-slate-50/70 opacity-75",
                                    day.status === 'H' && "bg-blue-50/30 opacity-85"
                                  )}
                                  onClick={() => setExpandedDate(isExpanded ? null : day.date)}
                                >
                                  <TableCell className="text-center font-mono text-xs font-bold text-slate-500">
                                    {idx + 1}
                                  </TableCell>

                                  <TableCell className="font-mono font-black text-xs text-slate-800">
                                    {day.date}
                                  </TableCell>

                                  <TableCell className="text-xs font-bold text-slate-600">
                                    {day.dayName}
                                  </TableCell>

                                  <TableCell className="font-mono text-xs font-black text-emerald-700">
                                    {day.firstIn ? (
                                      <span className="px-2 py-0.5 rounded-md bg-emerald-100/70 border border-emerald-200">
                                        {day.firstIn}
                                      </span>
                                    ) : (
                                      <span className="text-slate-400 font-normal">-</span>
                                    )}
                                  </TableCell>

                                  <TableCell className="font-mono text-xs font-black text-teal-700">
                                    {day.lastOut && day.lastOut !== day.firstIn ? (
                                      <span className="px-2 py-0.5 rounded-md bg-teal-100/70 border border-teal-200">
                                        {day.lastOut}
                                      </span>
                                    ) : (
                                      <span className="text-slate-400 font-normal">-</span>
                                    )}
                                  </TableCell>

                                  <TableCell className="text-center">
                                    <Badge variant="outline" className="font-mono text-[10px] font-black">
                                      {day.punchCount}
                                    </Badge>
                                  </TableCell>

                                  <TableCell className="text-right font-mono font-black text-xs text-slate-800">
                                    {day.durationFormatted}
                                  </TableCell>

                                  <TableCell className="text-center">
                                    {day.status === 'P' && (
                                      <Badge className="bg-emerald-600 hover:bg-emerald-700 text-white font-black text-[10px] uppercase shadow-sm">
                                        Present
                                      </Badge>
                                    )}
                                    {day.status === 'HD' && (
                                      <Badge className="bg-amber-500 hover:bg-amber-600 text-white font-black text-[10px] uppercase shadow-sm">
                                        Half Day
                                      </Badge>
                                    )}
                                    {day.status === 'A' && (
                                      <Badge variant="destructive" className="font-black text-[10px] uppercase shadow-sm">
                                        Absent
                                      </Badge>
                                    )}
                                    {day.status === 'WO' && (
                                      <Badge variant="secondary" className="font-bold text-[10px] uppercase text-slate-600">
                                        Weekly Off
                                      </Badge>
                                    )}
                                    {day.status === 'H' && (
                                      <Badge className="bg-blue-600 text-white font-black text-[10px] uppercase">
                                        Holiday
                                      </Badge>
                                    )}
                                  </TableCell>

                                  <TableCell className="text-right pr-6">
                                    <div className="flex items-center justify-end gap-1.5">
                                      {day.allPunches.slice(0, 3).map((p, pIdx) => (
                                        <span 
                                          key={pIdx} 
                                          className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700"
                                        >
                                          {p.time}
                                        </span>
                                      ))}
                                      {day.allPunches.length > 3 && (
                                        <span className="text-[9px] font-bold text-muted-foreground">
                                          +{day.allPunches.length - 3} more
                                        </span>
                                      )}
                                      <Button variant="ghost" size="icon" className="h-6 w-6 ml-1 text-slate-400">
                                        {isExpanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                                      </Button>
                                    </div>
                                  </TableCell>
                                </TableRow>

                                {/* EXPANDED PUNCH AUDIT DETAILS */}
                                {isExpanded && day.allPunches.length > 0 && (
                                  <TableRow className="bg-slate-50/80 border-b border-slate-200">
                                    <TableCell colSpan={9} className="p-4 pl-12">
                                      <div className="space-y-2">
                                        <p className="text-[10px] font-black uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                                          <Activity className="h-3.5 w-3.5 text-emerald-600" />
                                          Complete Machine Punch Timeline for {day.date} ({day.dayName}):
                                        </p>
                                        <div className="flex flex-wrap gap-2">
                                          {day.allPunches.map((p, idx2) => (
                                            <div 
                                              key={idx2} 
                                              className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white border border-slate-200 shadow-sm text-xs font-mono font-bold"
                                            >
                                              <span className="h-2 w-2 rounded-full bg-emerald-500" />
                                              <span className="text-slate-900">{p.time}</span>
                                              <Badge variant="outline" className="text-[9px] font-sans font-bold px-1.5 py-0 uppercase">
                                                {p.direction}
                                              </Badge>
                                              <span className="text-[10px] text-muted-foreground font-sans font-medium">
                                                {p.device}
                                              </span>
                                            </div>
                                          ))}
                                        </div>
                                      </div>
                                    </TableCell>
                                  </TableRow>
                                )}
                              </React.Fragment>
                            );
                          })}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* PRINT SIGNATURE FOOTER (ONLY IN PRINT) */}
              <div className="hidden print:block pt-10 text-xs">
                <div className="flex justify-between items-end border-t pt-6">
                  <div>
                    <p className="font-black uppercase text-slate-800">Prepared By</p>
                    <p className="text-slate-500 mt-6">Attendance Incharge / Clerk</p>
                  </div>
                  <div>
                    <p className="font-black uppercase text-slate-800">Audited & Verified</p>
                    <p className="text-slate-500 mt-6">Internal Auditor</p>
                  </div>
                  <div>
                    <p className="font-black uppercase text-slate-800">Approved By</p>
                    <p className="text-slate-500 mt-6">Branch Head / Secretary</p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* VIEW 2: SALARY LEAVE ADJUSTMENTS MATRIX (CL / ML / LWP / BREAKS) */}
      {/* ========================================================================= */}
      {mainView === 'salary-matrix' && (
        <Card className="rounded-[2rem] border border-slate-200 shadow-xl text-slate-900 bg-white">
          <CardHeader className="bg-primary/5 border-b py-8 px-10 flex flex-row items-center justify-between flex-wrap gap-6 text-slate-900">
            <div>
                <CardTitle className="text-2xl font-black tracking-tight text-slate-900">Monthly Attendance Audit Matrix</CardTitle>
                <CardDescription className="font-medium text-sm text-slate-600">Manual leave overrides (CL, ML, LWP, Break Days, OD, HD) for salary payroll calculations.</CardDescription>
            </div>
            <div className="flex gap-3">
                <div className="flex gap-2">
                    <Button 
                        variant="outline"
                        onClick={() => handleSaveSelected('draft')} 
                        disabled={isSaving || selectedIds.size === 0} 
                        className="rounded-xl font-black h-11 px-6 border-primary/20 text-primary hover:bg-primary/5 shadow-sm gap-2"
                    >
                        {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                        Save Attendance ({selectedIds.size})
                    </Button>
                    {isAdmin && (
                        <Button 
                            onClick={() => handleSaveSelected('approved')} 
                            disabled={isSaving || selectedIds.size === 0} 
                            className="rounded-xl font-black h-11 px-8 shadow-xl bg-primary text-white active:scale-95 transition-all gap-2"
                        >
                            {isSaving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <ShieldCheck className="h-4 w-4 mr-2 text-amber-400" />}
                            Batch Approve ({selectedIds.size})
                        </Button>
                    )}
                </div>
            </div>
          </CardHeader>
          <CardContent className="p-8">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-10 text-slate-900">
              <div className="grid gap-2">
                <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Audit Month</Label>
                <Select value={String(month)} onValueChange={v => setMonth(Number(v))}>
                    <SelectTrigger className="h-11 rounded-2xl bg-muted/50 border-none font-bold shadow-inner text-slate-900">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-2xl shadow-2xl">
                        {Array.from({length:12}, (_,i)=><SelectItem key={i+1} value={String(i+1)} className='font-bold'>{format(new Date(2000,i,1), 'MMMM')}</SelectItem>)}
                    </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Fiscal Year</Label>
                <Select value={String(year)} onValueChange={v => setYear(Number(v))}>
                    <SelectTrigger className="h-11 rounded-2xl bg-white border-none shadow-inner font-bold text-slate-900">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-2xl shadow-2xl text-slate-900">
                        {[2024, 2025, 2026].map(y => <SelectItem key={y} value={String(y)} className='font-bold'>{y}</SelectItem>)}
                    </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Audit Scope (Group)</Label>
                <Select value={groupFilter} onValueChange={setGroupFilter}>
                    <SelectTrigger className="h-11 rounded-2xl bg-white border-none shadow-inner font-bold text-slate-900">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-2xl shadow-2xl text-slate-900">
                        <SelectItem value="all" className="font-bold italic text-primary">All Institutional Staff</SelectItem>
                        {sortedGroups?.map(g => <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>)}
                    </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Universal Filter</Label>
                <div className='relative'>
                    <Search className='absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground' />
                    <Input placeholder="Search staff..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="h-11 pl-10 rounded-2xl bg-muted/50 border-none font-bold shadow-inner" />
                </div>
              </div>
            </div className="mb-6">

            <div className="flex flex-wrap gap-3 mb-6">
                <Button
                    variant="outline"
                    onClick={pullAttendanceFromManagement}
                    disabled={isSaving}
                    className="rounded-xl font-black h-11 px-6 border-emerald-300 text-emerald-800 hover:bg-emerald-50 shadow-sm gap-2"
                >
                    <RefreshCw className="h-4 w-4" />
                    Pull Attendance from Management
                </Button>
            </div>

            <div className="rounded-[2.5rem] border-2 border-dashed overflow-hidden bg-white shadow-sm">
                <Table>
                    <TableHeader className="bg-muted/50 border-none">
                        <TableRow className="border-none">
                            <TableHead className="w-12 pl-8 py-4"><Checkbox onCheckedChange={handleSelectAllFiltered}/></TableHead>
                            <TableHead className="text-[10px] font-black uppercase tracking-widest text-slate-600">Identity / Designation</TableHead>
                            <TableHead className="text-center text-[10px] font-black uppercase tracking-widest text-slate-600">CL</TableHead>
                            <TableHead className="text-center text-[10px] font-black uppercase tracking-widest text-slate-600">ML</TableHead>
                            <TableHead className="text-center text-[10px] font-black uppercase tracking-widest text-red-600">LWP</TableHead>
                            <TableHead className="text-center text-[10px] font-black uppercase tracking-widest text-muted-foreground">Break</TableHead>
                            <TableHead className="text-center text-[10px] font-black uppercase tracking-widest text-amber-700">OD</TableHead>
                            <TableHead className="text-center text-[10px] font-black uppercase tracking-widest text-sky-700">HD</TableHead>
                            <TableHead className="text-center text-[10px] font-black uppercase tracking-widest text-primary">Payable Days</TableHead>
                            <TableHead className="text-right pr-6 text-[10px] font-black uppercase tracking-widest text-slate-600">Actions</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {filteredAttendanceData.map(row => {
                            const total = Math.max(0, Number(totalDaysInMonth || 0));
                            const lwpValue = Number(row.lwp || 0);
                            const brkValue = Number(row.breakDays || 0);
                            const payable = Math.max(0, total - lwpValue - brkValue);
                            const hasSalary = !!row.salaryId;
                            
                            return (
                                <TableRow key={row.employeeId} className={cn("border-muted/50 hover:bg-muted/5 transition-colors", selectedIds.has(row.employeeId) && "bg-primary/5")}>
                                    <TableCell className="pl-8"><Checkbox checked={selectedIds.has(row.employeeId)} onCheckedChange={() => handleToggleSelect(row.employeeId)}/></TableCell>
                                    <TableCell>
                                        <div className="font-black uppercase text-sm text-slate-700 tracking-tight">{row.name}</div>
                                        <div className="text-[9px] font-bold text-muted-foreground uppercase opacity-50">{getGroupName(row.groupId)}</div>
                                    </TableCell>
                                    <TableCell><Input type="number" step="0.5" value={row.cl} onChange={e => handleInputChange(row.employeeId, 'cl', e.target.value)} className="h-9 w-20 mx-auto text-center rounded-xl bg-muted/50 border-none font-bold shadow-inner" /></TableCell>
                                    <TableCell><Input type="number" step="0.5" value={row.ml} onChange={e => handleInputChange(row.employeeId, 'ml', e.target.value)} className="h-9 w-20 mx-auto text-center rounded-xl bg-muted/50 border-none font-bold shadow-inner" /></TableCell>
                                    <TableCell><Input type="number" step="0.5" value={row.lwp} onChange={e => handleInputChange(row.employeeId, 'lwp', e.target.value)} className="h-9 w-20 mx-auto text-center rounded-xl bg-red-50 border-none font-black text-red-600 shadow-inner" /></TableCell>
                                    <TableCell><Input type="number" step="0.5" value={row.breakDays} onChange={e => handleInputChange(row.employeeId, 'breakDays', e.target.value)} className="h-9 w-20 mx-auto text-center rounded-xl bg-muted/50 border-none font-bold shadow-inner" /></TableCell>
                                    <TableCell><Input type="number" step="0.5" value={row.od} onChange={e => handleInputChange(row.employeeId, 'od', e.target.value)} className="h-9 w-20 mx-auto text-center rounded-xl bg-amber-50 border-none font-black text-amber-700 shadow-inner" /></TableCell>
                                    <TableCell><Input type="number" step="0.5" value={row.hd} onChange={e => handleInputChange(row.employeeId, 'hd', e.target.value)} className="h-9 w-20 mx-auto text-center rounded-xl bg-sky-50 border-none font-black text-sky-700 shadow-inner" /></TableCell>
                                    <TableCell className="text-center">
                                        <Badge variant="outline" className="h-9 w-20 flex items-center justify-center rounded-xl font-black text-lg bg-primary/5 border-primary/20 text-primary shadow-inner">
                                            {payable}
                                        </Badge>
                                    </TableCell>
                                    <TableCell className="text-right pr-4">
                                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                                            {hasSalary ? <Badge className="bg-green-600 text-white font-black text-[9px] uppercase h-6 px-2">Saved</Badge> : <Badge variant="outline" className="text-[9px] font-black uppercase opacity-70 border-dashed h-6 px-2">Not saved</Badge>}
                                            <Button type="button" size="sm" variant="outline" disabled={isSaving} onClick={() => handleSaveSelected('draft', [row.employeeId])} className="h-8 rounded-lg px-2 text-[10px] font-black gap-1 border-emerald-300 text-emerald-800 hover:bg-emerald-50"><Save className="h-3 w-3" /> Save</Button>
                                            <Button type="button" size="sm" disabled={isSaving} onClick={() => router.push('/dashboard/salary?tab=process&attendanceEmployeeId=' + encodeURIComponent(row.employeeId) + '&month=' + month + '&year=' + year + '&totalDays=' + totalDaysInMonth + '&cl=' + row.cl + '&ml=' + row.ml + '&lwp=' + row.lwp + '&breakDays=' + row.breakDays + '&od=' + row.od + '&hd=' + row.hd)} className="h-8 rounded-lg px-2 text-[10px] font-black gap-1 bg-indigo-600 hover:bg-indigo-700 text-white"><Calculator className="h-3 w-3" /> Send to Calculator</Button>
                                        </div>
                                    </TableCell>
                                </TableRow>
                            );
                        })}
                    </TableBody>
                </Table>
            </div>
            <div className="flex flex-wrap gap-3 mt-4">
              <Button
                type="button"
                onClick={handlePullAttendanceFromManagement}
                disabled={isSaving}
                className="rounded-xl font-black h-11 px-6 border-emerald-300 text-emerald-800 hover:bg-emerald-50 shadow-sm gap-2"
              >
                <RefreshCw className="h-4 w-4" />
                Pull Attendance from Management
              </Button>
              <Button
                type="button"
                onClick={handleSaveSelected}
                disabled={isSaving}
                className="rounded-xl font-black h-11 px-6 bg-primary hover:bg-primary/90 text-white shadow-sm gap-2"
              >
                <Save className="h-4 w-4" />
                Save Attendance
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
