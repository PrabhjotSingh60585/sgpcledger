'use client';

import * as React from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';
import { useFirestore } from '@/firebase';
import { writeBatch, doc, collection } from 'firebase/firestore';
import * as XLSX from 'xlsx';
import { v4 as uuidv4 } from 'uuid';
import { format } from 'date-fns';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Upload,
  FileSpreadsheet,
  Download,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  ChevronLeft,
  Users,
  Sparkles,
  Building2,
  Layers,
  FileDown,
  Play,
  Search,
  CheckSquare,
  Square,
} from 'lucide-react';
import type { Salary, Employee, EarningComponent, DeductionComponent } from '@/lib/types';
import { cn } from '@/lib/utils';
import { findActiveAdvancesForEmployee } from '@/lib/google-sheets-salary';

interface ImportSalaryDialogProps {
  trigger?: React.ReactNode;
  onImportSuccess?: (month: number, year: number) => void;
  className?: string;
  buttonSize?: 'default' | 'sm' | 'lg';
  buttonVariant?: 'default' | 'outline' | 'secondary' | 'ghost';
  defaultMode?: 'standard' | 'historical';
}

interface ParsedSalaryRow {
  rowIndex: number;
  rowMonth?: number;
  rowYear?: number;
  srNo?: number;
  employeeId?: string;
  name: string;
  designation?: string;
  contractType?: string;
  contractUpto?: string;
  groupName?: string;
  calculationSource?: string;
  payableDays: number;
  totalDays: number;
  cl: number;
  ml: number;
  lwp: number;
  breakDays: number;
  baseAmount: number;
  increment: number;
  manualComponent?: { type: 'earning' | 'deduction' | 'increment'; name: string; value: number };
  proratedBasic: number;
  employerEpf: number;
  employerEsi: number;
  hra: number;
  da: number;
  medicalAllowance: number;
  otherAllowances: number;
  epfDeduction: number;
  esiDeduction: number;
  tdsDeduction: number;
  professionalTax: number;
  recovery: number;
  otherDeductions: number;
  totalDeductions: number;
  grossSalary: number;
  netSalary: number;
  description: string;
  matchedEmployee?: Employee;
  isMatched: boolean;
  warnings: string[];
}

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

export function ImportSalaryDialog({
  trigger,
  onImportSuccess,
  className,
  buttonSize = 'default',
  buttonVariant = 'default',
  defaultMode: initialMode = 'standard',
}: ImportSalaryDialogProps) {
  const {
    employees,
    salaries,
    currentUser,
    currentBranchId: branchRootId,
    currentUserProfile,
    employeeGroups,
    getGroupName,
    salaryStructures,
    advances,
  } = useData();
  const firestore = useFirestore();
  const { toast } = useToast();

  const [open, setOpen] = React.useState(false);
  const [step, setStep] = React.useState<'upload' | 'preview'>('upload');
  const [file, setFile] = React.useState<File | null>(null);
  const [isProcessingFile, setIsProcessingFile] = React.useState(false);
  const [isImporting, setIsImporting] = React.useState(false);

  // Group, Contract, and Employee Filtering
  const [selectedGroupId, setSelectedGroupId] = React.useState<string>('all');
  const [selectedContractType, setSelectedContractType] = React.useState<string>('all');
  const [selectedEmployeeId, setSelectedEmployeeId] = React.useState<string>('all');

  // Distinct contract types present in branch staff
  const distinctContractTypes = React.useMemo(() => {
    const types = new Set<string>();
    (employees || []).forEach((e) => {
      if (e.contractType && e.contractType.trim()) {
        types.add(e.contractType.trim());
      }
    });
    return Array.from(types).sort();
  }, [employees]);

  // Candidate staff matching the selected group and contract
  const candidateStaff = React.useMemo(() => {
    return (employees || [])
      .filter((e) => !e.status || e.status === 'Active')
      .filter((e) => selectedGroupId === 'all' || e.groupId === selectedGroupId)
      .filter((e) => selectedContractType === 'all' || e.contractType === selectedContractType)
      .sort((a, b) => (a.srNo || 999) - (b.srNo || 999));
  }, [employees, selectedGroupId, selectedContractType]);

  // Filtered staff list as per selected group, contract, and individual employee
  const filteredStaff = React.useMemo(() => {
    if (selectedEmployeeId !== 'all') {
      return candidateStaff.filter((e) => e.id === selectedEmployeeId);
    }
    return candidateStaff;
  }, [candidateStaff, selectedEmployeeId]);

  // Reset employee filter if group/contract changes and chosen employee is no longer in candidate list
  React.useEffect(() => {
    if (selectedEmployeeId !== 'all') {
      const exists = candidateStaff.some((e) => e.id === selectedEmployeeId);
      if (!exists) {
        setSelectedEmployeeId('all');
      }
    }
  }, [candidateStaff, selectedEmployeeId]);

  const selectedGroupName = React.useMemo(() => {
    if (selectedGroupId === 'all') return 'All Groups';
    return getGroupName(selectedGroupId) || 'Selected Group';
  }, [selectedGroupId, getGroupName]);

  // Default to current or previous month
  const today = new Date();
  const previousMonthDate = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  const [month, setMonth] = React.useState<number>(initialMode === 'historical' ? previousMonthDate.getMonth() + 1 : today.getMonth() + 1);
  const [year, setYear] = React.useState<number>(initialMode === 'historical' ? previousMonthDate.getFullYear() : today.getFullYear());
  const [historyFromMonth, setHistoryFromMonth] = React.useState('1990-01');
  const [historyToMonth, setHistoryToMonth] = React.useState(`${previousMonthDate.getFullYear()}-${String(previousMonthDate.getMonth() + 1).padStart(2, '0')}`);
  const availableYears = React.useMemo(() => {
    const years = new Set<number>();
    for (let y = 1990; y <= Math.max(2040, today.getFullYear() + 5); y++) years.add(y);
    (salaries || []).forEach((salary) => { if (salary.year) years.add(Number(salary.year)); });
    years.add(year);
    return Array.from(years).filter(Number.isFinite).sort((a, b) => a - b);
  }, [salaries, year, today]);

  const [manualComponentType, setManualComponentType] = React.useState<'none' | 'earning' | 'deduction' | 'increment'>('none');
  const [manualComponentName, setManualComponentName] = React.useState('');
  const [manualComponentAmount, setManualComponentAmount] = React.useState('');

  // Historical Import Mode
  const [isHistoricalMode, setIsHistoricalMode] = React.useState<boolean>(initialMode === 'historical');

  // Configuration options
  const [autoCalculateMissing, setAutoCalculateMissing] = React.useState<boolean>(true);
  const [overwriteExisting, setOverwriteExisting] = React.useState<boolean>(true);
  const [skipUnmatched, setSkipUnmatched] = React.useState<boolean>(true);

  // Parsed rows, row selection & preview search
  const [parsedRows, setParsedRows] = React.useState<ParsedSalaryRow[]>([]);
  const [selectedRowIndices, setSelectedRowIndices] = React.useState<Set<number>>(new Set());
  const [previewSearch, setPreviewSearch] = React.useState<string>('');
  const [isDragging, setIsDragging] = React.useState(false);

  // Automatically select rows when parsedRows or skipUnmatched changes
  React.useEffect(() => {
    const validIndices = new Set<number>();
    parsedRows.forEach((r, idx) => {
      if (!skipUnmatched || r.isMatched) {
        validIndices.add(idx);
      }
    });
    setSelectedRowIndices(validIndices);
  }, [parsedRows, skipUnmatched]);

  // Selection toggle handlers
  const handleToggleSelectAll = (checked: boolean) => {
    if (checked) {
      const all = new Set<number>();
      parsedRows.forEach((r, idx) => {
        if (!skipUnmatched || r.isMatched) {
          all.add(idx);
        }
      });
      setSelectedRowIndices(all);
    } else {
      setSelectedRowIndices(new Set());
    }
  };

  const handleToggleRow = (index: number) => {
    setSelectedRowIndices((prev) => {
      const next = new Set(prev);
      if (next.has(index)) {
        next.delete(index);
      } else {
        next.add(index);
      }
      return next;
    });
  };

  const handleSelectMatchedOnly = () => {
    const matchedOnly = new Set<number>();
    parsedRows.forEach((r, idx) => {
      if (r.isMatched) {
        matchedOnly.add(idx);
      }
    });
    setSelectedRowIndices(matchedOnly);
  };

  // Reset dialog state when closed
  const handleOpenChange = (isOpen: boolean) => {
    setOpen(isOpen);
    if (!isOpen) {
      setTimeout(() => {
        setStep('upload');
        setFile(null);
        setParsedRows([]);
        setIsProcessingFile(false);
        setIsImporting(false);
      }, 300);
    }
  };

  // Helper to normalize strings for robust comparison
  const normalizeText = (text: any): string => {
    if (!text) return '';
    return String(text)
      .toLowerCase()
      .replace(/^(mr\.|mrs\.|ms\.|dr\.|sardar|s\.|bhai|bibi|master)\s+/i, '')
      .replace(/[^a-z0-9]/g, '')
      .trim();
  };

  // Find matching employee from branch staff
  const matchEmployee = (rawRow: any): Employee | undefined => {
    if (!employees || employees.length === 0) return undefined;

    const rowSr = Number(rawRow.srNo || rawRow.sr || rawRow['sr.'] || rawRow['sr.no.'] || rawRow['srno']);
    const rowEmpId = String(
      rawRow.staffId ||
        rawRow.employeeId ||
        rawRow.empid ||
        rawRow.id ||
        rawRow.biometricId ||
        ''
    )
      .trim()
      .toLowerCase();
    const rowName = String(rawRow.name || rawRow.staffName || rawRow.employeeName || rawRow.identityName || '').trim();
    const rowAccount = String(rawRow.accountNumber || rawRow.accountNo || rawRow.acNo || '').replace(/\s+/g, '');

    // 1. Match by Staff / Employee ID, biometric ID, or employee document ID
    if (rowEmpId) {
      const match = employees.find(
        (e) =>
          String(e.employeeId || '').trim().toLowerCase() === rowEmpId ||
          String(e.biometricId || '').trim().toLowerCase() === rowEmpId ||
          e.id.toLowerCase() === rowEmpId
      );
      if (match) return match;
    }

    // 2. Match by Serial Number
    if (rowSr && !isNaN(rowSr)) {
      const match = employees.find((e) => Number(e.srNo) === rowSr);
      if (match) return match;
    }

    // 3. Match by Normalized Name
    if (rowName) {
      const normInput = normalizeText(rowName);
      if (normInput) {
        const match = employees.find((e) => normalizeText(e.name) === normInput);
        if (match) return match;

        // Substring matching if full match fails
        const partialMatch = employees.find((e) => {
          const normEmp = normalizeText(e.name);
          return normEmp && (normEmp.includes(normInput) || normInput.includes(normEmp));
        });
        if (partialMatch) return partialMatch;
      }
    }

    // 4. Match by Account Number
    if (rowAccount) {
      const match = employees.find(
        (e) => e.accountNumber && e.accountNumber.replace(/\s+/g, '') === rowAccount
      );
      if (match) return match;
    }

    return undefined;
  };

  // Process selected file
  const processFile = async (selectedFile: File) => {
    setIsProcessingFile(true);
    setFile(selectedFile);

    try {
      const arrayBuffer = await selectedFile.arrayBuffer();
      const workbook = XLSX.read(arrayBuffer, { type: 'array', cellDates: true });
      const firstSheetName = workbook.SheetNames[0];
      if (!firstSheetName) throw new Error('The workbook contains no sheets.');

      const worksheet = workbook.Sheets[firstSheetName];
      const rawData: any[] = XLSX.utils.sheet_to_json(worksheet, { defval: '' });

      if (!Array.isArray(rawData) || rawData.length === 0) {
        throw new Error('No data rows found in the selected Excel file.');
      }

      const rows: ParsedSalaryRow[] = [];

      rawData.forEach((row, idx) => {
        // Skip purely total or empty summary rows
        const firstVal = String(Object.values(row)[0] || '').trim().toUpperCase();
        if (firstVal === 'TOTAL' || firstVal === 'GRAND TOTAL' || firstVal === 'SUMMARY') {
          return;
        }

        // Clean and normalize keys
        const cleanRow: Record<string, any> = {};
        Object.keys(row).forEach((k) => {
          const cleanKey = k
            .trim()
            .toLowerCase()
            .replace(/[*#]/g, '')
            .replace(/[\/\-_]/g, '')
            .replace(/\s+/g, '');
          cleanRow[cleanKey] = row[k];
        });

        // Extract raw fields
        const srNoRaw = cleanRow.sr || cleanRow['sr.'] || cleanRow['srno'] || cleanRow['sr.no.'] || cleanRow.serialno;
        const srNo = srNoRaw ? Number(srNoRaw) : undefined;

        // Month & Year extraction (supports historical multi-month sheets)
        let rowMonthVal: number | undefined = undefined;
        let rowYearVal: number | undefined = undefined;

        const rawMonth = cleanRow.month || cleanRow.salarymonth || cleanRow.paymonth || cleanRow.salmonth;
        if (rawMonth !== undefined && rawMonth !== '') {
          if (!isNaN(Number(rawMonth))) {
            const numM = Number(rawMonth);
            if (numM >= 1 && numM <= 12) rowMonthVal = numM;
          } else {
            const monthNames = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
            const strM = String(rawMonth).toLowerCase().trim().slice(0, 3);
            const foundIdx = monthNames.indexOf(strM);
            if (foundIdx !== -1) rowMonthVal = foundIdx + 1;
          }
        }

        const rawYear = cleanRow.year || cleanRow.salaryyear || cleanRow.payyear || cleanRow.salyear;
        if (rawYear !== undefined && rawYear !== '' && !isNaN(Number(rawYear))) {
          const numY = Number(rawYear);
          if (numY >= 1990 && numY <= 2040) rowYearVal = numY;
        }
        const fallbackMonth = isHistoricalMode ? previousMonthDate.getMonth() + 1 : month;
        const fallbackYear = isHistoricalMode ? previousMonthDate.getFullYear() : year;
        const rowDaysInMonth = new Date(rowYearVal || fallbackYear, (rowMonthVal || fallbackMonth), 0).getDate();
        const nameRaw =
          cleanRow.staffname ||
          cleanRow.employeename ||
          cleanRow.identityname ||
          cleanRow.name ||
          cleanRow.employee;
        const designationRaw = cleanRow.designation || cleanRow.desig || cleanRow.post || cleanRow.role;
        const contractRaw = cleanRow.contracttype || cleanRow.contract || cleanRow.type;
        const groupRaw = cleanRow.departmentgroup || cleanRow.department || cleanRow.group;
        const payBasisRaw = cleanRow.paybasis || cleanRow.calculationbasis || cleanRow.calculation;

        // Skip rows without at least a name or serial number
        if (!nameRaw && !srNo) return;

        const matchedEmp = matchEmployee({
          srNo,
          name: nameRaw,
          staffId:
            cleanRow.staffid ||
            cleanRow.staffnumber ||
            cleanRow.employeeid ||
            cleanRow.empid ||
            cleanRow.biometricid ||
            cleanRow.empidbiometricid ||
            cleanRow.id,
          accountNumber: cleanRow.accountnumber || cleanRow.accountno || cleanRow.acno,
        });

        const empName = matchedEmp?.name || String(nameRaw || `Staff #${srNo || idx + 1}`);
        const designation = matchedEmp?.designation || String(designationRaw || 'General Staff');
        const contractType = matchedEmp?.contractType || String(contractRaw || 'Regular');
        const contractUptoRaw =
          cleanRow.contractupto ||
          cleanRow.upto ||
          cleanRow.validupto ||
          cleanRow.contractenddate ||
          cleanRow['89daysupto'] ||
          cleanRow.enddate;
        const contractUpto =
          contractUptoRaw ||
          matchedEmp?.endOfContractDate ||
          matchedEmp?.contractEndDate ||
          (matchedEmp?.contractType === '89 Days' ? '89 Days Upto' : undefined);
        const groupName = matchedEmp?.groupId ? getGroupName(matchedEmp.groupId) : String(groupRaw || 'General');
        const calculationSource = matchedEmp?.calculationSource || String(payBasisRaw || 'Basic Salary');

        // Parse days: payable days strictly decreases by break days and lwp
        const rawTotalDays = cleanRow.totaldays || cleanRow.daysinmonth || cleanRow.monthdays;
        const rowTotalDays =
          rawTotalDays && !isNaN(Number(rawTotalDays)) ? Number(rawTotalDays) : rowDaysInMonth;

        const rawPayable = cleanRow.payabledays || cleanRow.daysworked || cleanRow.presentdays || cleanRow.days;
        const cl = Number(cleanRow.cl || 0);
        const ml = Number(cleanRow.ml || 0);
        const breakDays = Number(cleanRow.breakdays || cleanRow.break || cleanRow.breaks || cleanRow.breakday || 0);
        let lwp = Number(cleanRow.lwp || cleanRow.leavewithoutpay || 0);

        let payableDays: number;
        if (breakDays > 0 || lwp > 0) {
          // Break days and LWP strictly decrease payable days
          payableDays = Math.max(0, rowTotalDays - breakDays - lwp);
        } else if (rawPayable !== '' && !isNaN(Number(rawPayable))) {
          payableDays = Number(rawPayable);
          if (payableDays < rowTotalDays) {
            lwp = rowTotalDays - payableDays;
          }
        } else {
          payableDays = rowTotalDays;
        }

        // Parse Base Salary
        const rawBase =
          cleanRow.basicsalary ||
          cleanRow.basic ||
          cleanRow.baseamount ||
          cleanRow.monthlyamount ||
          cleanRow.rate;
        const baseAmount =
          rawBase !== '' && !isNaN(Number(rawBase))
            ? Number(rawBase)
            : matchedEmp?.amount || 0;

        // Increment
        const rawInc = cleanRow.increment || cleanRow.inc || cleanRow.adj || cleanRow.adjustment;
        const sheetIncrement = rawInc !== '' && !isNaN(Number(rawInc)) ? Number(rawInc) : 0;
        const manualAmount = Math.max(0, Number(manualComponentAmount) || 0);
        const increment = sheetIncrement + (manualComponentType === 'increment' ? manualAmount : 0);
        const effectiveBase = baseAmount + increment;

        // Prorated Basic
        const rawProrated = cleanRow.proratedsalary || cleanRow.proratedbasic || cleanRow.prorated;
        let proratedBasic =
          rawProrated !== '' && !isNaN(Number(rawProrated)) ? Number(rawProrated) : 0;

        // Automatically recalculate proratedBasic if days are reduced or raw value was unprorated
        if (!proratedBasic || payableDays < rowTotalDays || (breakDays > 0 || lwp > 0)) {
          if (matchedEmp?.calculationSource === 'Daily Wage') {
            proratedBasic = Math.round(effectiveBase * payableDays);
          } else if (payableDays < rowTotalDays) {
            proratedBasic = Math.round((effectiveBase / rowTotalDays) * payableDays);
          } else {
            proratedBasic = effectiveBase;
          }
        }
        if (manualComponentType === 'increment' && manualAmount > 0 && rawProrated !== '' && !isNaN(Number(rawProrated)) && payableDays === rowTotalDays) {
          proratedBasic += manualAmount;
        }

        // Allowances / Earnings
        let employerEpf = Number(cleanRow.employerepf || cleanRow.mgtepf || 0);
        let employerEsi = Number(cleanRow.employeresi || cleanRow.mgtesi || 0);
        const hra = Number(cleanRow.hra || 0);
        const da = Number(cleanRow.da || 0);
        const medicalAllowance = Number(cleanRow.medicalallowance || cleanRow.medical || 0);
        const otherAllowances = Number(cleanRow.otherallowances || cleanRow.specialallowance || 0) + (manualComponentType === 'earning' ? manualAmount : 0);

        // Deductions
        let epfDeduction = Number(cleanRow.employeeepf || cleanRow.epf || cleanRow.pf || 0);
        let esiDeduction = Number(cleanRow.employeeesi || cleanRow.esi || 0);
        let tdsDeduction = Number(cleanRow.tds || cleanRow.tdsdeduction || cleanRow.tax || 0);
        const professionalTax = Number(cleanRow.professionaltax || cleanRow.pt || 0);
        const recovery = Number(cleanRow.recovery || cleanRow.advance || 0);
        const otherDeductions = Number(cleanRow.otherdeductions || 0) + (manualComponentType === 'deduction' ? manualAmount : 0);

        // Auto-calculate missing values using standard formulas or structure
        const isMonthlyRent = matchedEmp?.calculationSource === 'Monthly Rent';
        if (autoCalculateMissing && !isMonthlyRent) {
          // If EPF is not given, calculate standard EPF
          if (!employerEpf && !epfDeduction && proratedBasic > 0) {
            const epfWage = Math.min(proratedBasic, 15000);
            employerEpf = proratedBasic >= 15000 ? 1800 : Math.round(epfWage * 0.12);
            epfDeduction = employerEpf;
          }

          // If ESI is not given and basic <= 21000, calculate ESI (Employer 0.75%)
          if (!employerEsi && !esiDeduction && proratedBasic > 0 && proratedBasic <= 21000) {
            employerEsi = Math.round(proratedBasic * 0.0075);
            esiDeduction = Math.round(proratedBasic * 0.0075);
          }
        } else if (isMonthlyRent && !tdsDeduction) {
          // Van contractor standard TDS is 1%
          tdsDeduction = Math.round(proratedBasic * 0.01);
        }

        // Gross Salary
        const rawGross = cleanRow.grosssalary || cleanRow.gross || cleanRow.grosspay;
        let grossSalary = rawGross !== '' && !isNaN(Number(rawGross))
          ? Number(rawGross) + (manualComponentType === 'earning' || manualComponentType === 'increment' ? manualAmount : 0)
          : 0;
        if (!grossSalary) {
          grossSalary = Math.round(
            proratedBasic + employerEpf + employerEsi + hra + da + medicalAllowance + otherAllowances
          );
        }

        // Total Deductions
        const rawTotalDed = cleanRow.totaldeductions || cleanRow.totalded || cleanRow.deductions;
        let totalDeductions = rawTotalDed !== '' && !isNaN(Number(rawTotalDed))
          ? Number(rawTotalDed) + (manualComponentType === 'deduction' ? manualAmount : 0)
          : 0;
        if (!totalDeductions) {
          totalDeductions = Math.round(
            epfDeduction + esiDeduction + tdsDeduction + professionalTax + recovery + otherDeductions
          );
        }

        // Net Salary
        const rawNet = cleanRow.netpay || cleanRow.netsalary || cleanRow.net;
        let netSalary = rawNet !== '' && !isNaN(Number(rawNet))
          ? Number(rawNet) + (manualComponentType === 'earning' || manualComponentType === 'increment' ? manualAmount : 0) - (manualComponentType === 'deduction' ? manualAmount : 0)
          : 0;
        if (!netSalary) {
          netSalary = Math.round(grossSalary - totalDeductions);
        }

        const description = String(cleanRow.remarks || cleanRow.remark || cleanRow.description || 'Excel Import').trim();

        // Validation warnings
        const warnings: string[] = [];
        if (!matchedEmp) {
          warnings.push('Staff record not matched in branch registry.');
        }
        if (baseAmount <= 0) {
          warnings.push('Basic Salary is ₹0.');
        }
        if (payableDays > rowDaysInMonth) {
          warnings.push(`Payable days (${payableDays}) exceeds month days (${rowDaysInMonth}).`);
        }

        rows.push({
          rowIndex: idx + 2,
          rowMonth: rowMonthVal,
          rowYear: rowYearVal,
          srNo: srNo || (matchedEmp?.srNo ? Number(matchedEmp.srNo) : undefined),
          employeeId: matchedEmp?.id,
          name: empName,
          designation,
          contractType,
          contractUpto,
          groupName,
          calculationSource,
          payableDays,
          totalDays: rowDaysInMonth,
          cl,
          ml,
          lwp,
          breakDays,
          baseAmount,
          increment,
          ...(manualComponentType !== 'none' && manualAmount > 0 ? { manualComponent: { type: manualComponentType, name: manualComponentName.trim() || (manualComponentType === 'earning' ? 'Manual Earning' : manualComponentType === 'deduction' ? 'Manual Deduction' : 'Manual Increment'), value: manualAmount } } : {}),
          proratedBasic,
          employerEpf,
          employerEsi,
          hra,
          da,
          medicalAllowance,
          otherAllowances,
          epfDeduction,
          esiDeduction,
          tdsDeduction,
          professionalTax,
          recovery,
          otherDeductions,
          totalDeductions,
          grossSalary,
          netSalary,
          description,
          matchedEmployee: matchedEmp,
          isMatched: !!matchedEmp,
          warnings,
        });
      });

      if (rows.length === 0) {
        throw new Error('No valid salary rows could be extracted from this sheet.');
      }

      let previewRows = rows;
      if (isHistoricalMode) {
        const fromKey = Number(historyFromMonth.slice(0, 4)) * 12 + Number(historyFromMonth.slice(5, 7));
        const toKey = Number(historyToMonth.slice(0, 4)) * 12 + Number(historyToMonth.slice(5, 7));
        if (!historyFromMonth || !historyToMonth || fromKey > toKey) {
          throw new Error('Choose a valid historical month range (From must be on or before To).');
        }
        previewRows = rows.filter((row) => {
          const rowMonth = row.rowMonth || previousMonthDate.getMonth() + 1;
          const rowYear = row.rowYear || previousMonthDate.getFullYear();
          const rowKey = rowYear * 12 + rowMonth;
          return rowKey >= fromKey && rowKey <= toKey;
        });
        if (!previewRows.length) {
          throw new Error('No salary rows fall within the selected historical month range. Check the sheet Month/Year columns and date range.');
        }
      }

      setParsedRows(previewRows);
      setStep('preview');
      toast({
        title: 'Excel Processed',
        description: `Identified ${previewRows.length} records${isHistoricalMode ? ` within ${historyFromMonth} to ${historyToMonth}` : ''}. Review the preview before importing.`,
      });
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Parsing Failed',
        description: err.message || 'Unable to parse the Excel file. Please ensure correct columns.',
      });
    } finally {
      setIsProcessingFile(false);
    }
  };

  // Drag and drop handlers
  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processFile(e.dataTransfer.files[0]);
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
  };

  // Helper to get Excel column letters from index (0 -> A, 25 -> Z, 26 -> AA, etc.)
  const getColLetter = (index: number): string => {
    let temp = index;
    let letter = '';
    while (temp >= 0) {
      letter = String.fromCharCode((temp % 26) + 65) + letter;
      temp = Math.floor(temp / 26) - 1;
    }
    return letter;
  };

  // Download Sample Template with Real Working Excel Formulas and Dynamic Applied Structure Columns
  const handleDownloadSample = () => {
    const totalDays = new Date(year, month, 0).getDate();

    // Export staff as per selected group and contract filter
    const staffToExport =
      filteredStaff.length > 0
        ? filteredStaff
        : (employees || []).filter((e) => !e.status || e.status === 'Active');

    // Find all relevant salary structures for selected staff
    const relevantStructureIds = new Set<string>();
    staffToExport.forEach((emp) => {
      if (emp.salaryStructureId) relevantStructureIds.add(emp.salaryStructureId);
      (emp.fleet || []).forEach((v) => {
        if (v.salaryStructureId) relevantStructureIds.add(v.salaryStructureId);
      });
    });

    const activeStructures = (salaryStructures || []).filter((s) =>
      relevantStructureIds.has(s.id)
    );

    // Determine which earnings & deductions are applied across the selected staff
    const hasEmployerEpf = staffToExport.some((emp) => {
      if (emp.calculationSource === 'Monthly Rent') return false;
      const struct = activeStructures.find((s) => s.id === emp.salaryStructureId);
      if (struct) {
        return (struct.earnings || []).some(
          (e) => e.name.toLowerCase().includes('epf') && e.isApplicable !== false
        );
      }
      return Number(emp.amount || 0) > 0;
    });

    const hasEmployerEsi = staffToExport.some((emp) => {
      if (emp.calculationSource === 'Monthly Rent') return false;
      const base = Number(emp.amount || 0);
      const struct = activeStructures.find((s) => s.id === emp.salaryStructureId);
      if (struct) {
        return (struct.earnings || []).some(
          (e) => e.name.toLowerCase().includes('esi') && e.isApplicable !== false
        );
      }
      return base <= 21000 && base > 0;
    });

    const hasHra = staffToExport.some((emp) => {
      const struct = activeStructures.find((s) => s.id === emp.salaryStructureId);
      return struct
        ? (struct.earnings || []).some(
            (e) =>
              e.name.toLowerCase().includes('hra') &&
              e.isApplicable !== false &&
              Number(e.value) > 0
          )
        : false;
    });

    const hasDa = staffToExport.some((emp) => {
      const struct = activeStructures.find((s) => s.id === emp.salaryStructureId);
      return struct
        ? (struct.earnings || []).some(
            (e) =>
              e.name.toLowerCase().includes('da') &&
              e.isApplicable !== false &&
              Number(e.value) > 0
          )
        : false;
    });

    const hasMedical = staffToExport.some((emp) => {
      const struct = activeStructures.find((s) => s.id === emp.salaryStructureId);
      return struct
        ? (struct.earnings || []).some(
            (e) =>
              e.name.toLowerCase().includes('medical') &&
              e.isApplicable !== false &&
              Number(e.value) > 0
          )
        : false;
    });

    const hasOtherAllowances = staffToExport.some((emp) => {
      const struct = activeStructures.find((s) => s.id === emp.salaryStructureId);
      return struct
        ? (struct.earnings || []).some(
            (e) =>
              !['employer epf', 'employer esi', 'hra', 'da', 'medical', 'basic salary'].some((k) =>
                e.name.toLowerCase().includes(k)
              ) &&
              e.isApplicable !== false &&
              Number(e.value) > 0
          )
        : false;
    });

    const hasEmployeeEpf =
      hasEmployerEpf ||
      staffToExport.some((emp) => {
        if (emp.calculationSource === 'Monthly Rent') return false;
        const struct = activeStructures.find((s) => s.id === emp.salaryStructureId);
        return struct
          ? (struct.deductions || []).some(
              (d) => d.name.toLowerCase().includes('epf') && d.isApplicable !== false
            )
          : Number(emp.amount || 0) > 0;
      });

    const hasEmployeeEsi =
      hasEmployerEsi ||
      staffToExport.some((emp) => {
        if (emp.calculationSource === 'Monthly Rent') return false;
        const struct = activeStructures.find((s) => s.id === emp.salaryStructureId);
        return struct
          ? (struct.deductions || []).some(
              (d) => d.name.toLowerCase().includes('esi') && d.isApplicable !== false
            )
          : Number(emp.amount || 0) <= 21000 && Number(emp.amount || 0) > 0;
      });

    const hasTds = staffToExport.some((emp) => {
      if (emp.calculationSource === 'Monthly Rent') return true;
      const struct = activeStructures.find((s) => s.id === emp.salaryStructureId);
      return struct
        ? (struct.deductions || []).some(
            (d) => d.name.toLowerCase().includes('tds') && d.isApplicable !== false
          )
        : false;
    });

    const hasProfessionalTax = staffToExport.some((emp) => {
      const struct = activeStructures.find((s) => s.id === emp.salaryStructureId);
      return struct
        ? (struct.deductions || []).some(
            (d) =>
              (d.name.toLowerCase().includes('professional') || d.name.toLowerCase().includes('pt')) &&
              d.isApplicable !== false &&
              Number(d.value) > 0
          )
        : false;
    });

    const hasRecovery = staffToExport.some((emp) => {
      const advInfo = findActiveAdvancesForEmployee(emp, advances || []);
      if (advInfo.outstandingBalance > 0) return true;
      const struct = activeStructures.find((s) => s.id === emp.salaryStructureId);
      return struct
        ? (struct.deductions || []).some(
            (d) =>
              (d.name.toLowerCase().includes('recovery') || d.name.toLowerCase().includes('advance')) &&
              d.isApplicable !== false &&
              Number(d.value) > 0
          )
        : false;
    });

    // Build dynamic columns list (only show applied columns as per structure)
    type ColDef = { id: string; header: string; width: number };
    const activeCols: ColDef[] = [
      { id: 'sr', header: 'SR.', width: 6 },
      { id: 'name', header: 'STAFF NAME*', width: 26 },
      { id: 'designation', header: 'DESIGNATION*', width: 20 },
      { id: 'group', header: 'DEPARTMENT / GROUP', width: 22 },
      { id: 'contract', header: 'CONTRACT TYPE*', width: 18 },
      { id: 'contractUpto', header: 'CONTRACT UPTO', width: 16 },
      { id: 'base', header: 'BASIC SALARY*', width: 16 },
      { id: 'increment', header: 'INCREMENT', width: 12 },
      { id: 'totalDays', header: 'TOTAL DAYS', width: 12 },
      { id: 'cl', header: 'CL', width: 8 },
      { id: 'ml', header: 'ML', width: 8 },
      { id: 'breakDays', header: 'BREAK DAYS', width: 12 },
      { id: 'lwp', header: 'LWP', width: 8 },
      { id: 'payableDays', header: 'PAYABLE DAYS*', width: 15 },
      { id: 'prorated', header: 'PRORATED SALARY', width: 18 },
    ];

    // Conditional Earnings
    if (hasEmployerEpf) {
      activeCols.push({ id: 'employerEpf', header: 'EMPLOYER EPF', width: 15 });
    }
    if (hasEmployerEsi) {
      activeCols.push({ id: 'employerEsi', header: 'EMPLOYER ESI @ 3.25%', width: 18 });
    }
    if (hasHra) {
      activeCols.push({ id: 'hra', header: 'HRA', width: 12 });
    }
    if (hasDa) {
      activeCols.push({ id: 'da', header: 'DA', width: 12 });
    }
    if (hasMedical) {
      activeCols.push({ id: 'medical', header: 'MEDICAL ALLOWANCE', width: 18 });
    }
    if (hasOtherAllowances) {
      activeCols.push({ id: 'otherAllowances', header: 'OTHER ALLOWANCES', width: 18 });
    }

    // Always: Gross Salary
    activeCols.push({ id: 'gross', header: 'GROSS SALARY', width: 16 });

    // Conditional Deductions
    if (hasEmployeeEpf) {
      activeCols.push({ id: 'employeeEpf', header: 'EMPLOYEE EPF', width: 15 });
    }
    if (hasEmployeeEsi) {
      activeCols.push({ id: 'employeeEsi', header: 'EMPLOYEE ESI @ 0.75%', width: 18 });
    }
    if (hasTds) {
      activeCols.push({ id: 'tds', header: 'TDS DEDUCTION', width: 15 });
    }
    if (hasProfessionalTax) {
      activeCols.push({ id: 'professionalTax', header: 'PROFESSIONAL TAX', width: 16 });
    }
    if (hasRecovery) {
      activeCols.push({ id: 'recovery', header: 'RECOVERY / ADVANCE', width: 18 });
    }
    // Always include OTHER DEDUCTIONS so user has a deduction column and the formula works seamlessly
    activeCols.push({ id: 'otherDeductions', header: 'OTHER DEDUCTIONS', width: 18 });

    // Always: Total Deductions, Net Pay, Remarks
    activeCols.push(
      { id: 'totalDeductions', header: 'TOTAL DEDUCTIONS', width: 18 },
      { id: 'net', header: 'NET PAY', width: 16 },
      { id: 'remarks', header: 'REMARKS', width: 32 }
    );

    const headers = activeCols.map((c) => c.header);

    // Dynamic column coordinate resolver: colRef('base', r) -> 'H2'
    const colRef = (id: string, r: number): string => {
      const idx = activeCols.findIndex((c) => c.id === id);
      if (idx === -1) return '';
      return `${getColLetter(idx)}${r}`;
    };

    const grossIdx = activeCols.findIndex((c) => c.id === 'gross');
    const totDedIdx = activeCols.findIndex((c) => c.id === 'totalDeductions');

    const dataRows: any[] = [];

    if (staffToExport.length > 0) {
      staffToExport.forEach((emp, i) => {
        const r = i + 2; // Excel row index (1-based, headers at row 1)
        const base = Math.round(Number(emp.amount) || 25000);
        const isDailyWage = emp.calculationSource === 'Daily Wage';
        const isRent = emp.calculationSource === 'Monthly Rent';
        const isContractor =
          emp.contractType?.toLowerCase().includes('contract') ||
          emp.contractType?.toLowerCase().includes('adhoc');

        const struct = activeStructures.find((s) => s.id === emp.salaryStructureId);

        // Precalculated initial values
        const proratedInitial = isDailyWage ? base * totalDays : base;
        const epfInitial =
          !isRent && base > 0
            ? Math.round(Math.min(base, 15000) * 0.12)
            : 0;
        // Employer ESI at 3.25%
        const esiInitial =
          !isRent && base <= 21000 ? Math.round(base * 0.0325) : 0;

        // Structure earning values
        let hraInitial = 0;
        if (hasHra && struct) {
          const c = (struct.earnings || []).find((e) => e.name.toLowerCase().includes('hra'));
          if (c && c.isApplicable !== false) {
            hraInitial = c.calculationType === 'Percentage' ? Math.round(base * (c.value / 100)) : Math.round(c.value);
          }
        }

        let daInitial = 0;
        if (hasDa && struct) {
          const c = (struct.earnings || []).find((e) => e.name.toLowerCase().includes('da'));
          if (c && c.isApplicable !== false) {
            daInitial = c.calculationType === 'Percentage' ? Math.round(base * (c.value / 100)) : Math.round(c.value);
          }
        }

        let medicalInitial = 0;
        if (hasMedical && struct) {
          const c = (struct.earnings || []).find((e) => e.name.toLowerCase().includes('medical'));
          if (c && c.isApplicable !== false) {
            medicalInitial = c.calculationType === 'Percentage' ? Math.round(base * (c.value / 100)) : Math.round(c.value);
          }
        }

        let otherAllowancesInitial = 0;
        if (hasOtherAllowances && struct) {
          const c = (struct.earnings || []).find(
            (e) =>
              !['employer epf', 'employer esi', 'hra', 'da', 'medical', 'basic salary'].some((k) =>
                e.name.toLowerCase().includes(k)
              ) && e.isApplicable !== false
          );
          if (c) {
            otherAllowancesInitial = c.calculationType === 'Percentage' ? Math.round(base * (c.value / 100)) : Math.round(c.value);
          }
        }

        const grossInitial =
          proratedInitial +
          epfInitial +
          esiInitial +
          hraInitial +
          daInitial +
          medicalInitial +
          otherAllowancesInitial;

        const empEpfInitial = epfInitial;
        // Employee ESI at 0.75%
        const empEsiInitial =
          !isRent && base <= 21000 ? Math.round(base * 0.0075) : 0;
        const tdsInitial = isRent ? Math.round(base * 0.01) : 0;
        const empAdvInfo = findActiveAdvancesForEmployee(emp, advances || []);
        const recoveryInitial =
          empAdvInfo.outstandingBalance > 0
            ? Math.min(empAdvInfo.outstandingBalance, Math.round(proratedInitial * 0.5))
            : 0;
        const totalDedInitial = empEpfInitial + empEsiInitial + tdsInitial + recoveryInitial;
        const netInitial = grossInitial - totalDedInitial;

        // Build the row cell by cell according to activeCols
        const rowCells: any[] = [];

        activeCols.forEach((col) => {
          switch (col.id) {
            case 'sr':
              rowCells.push(emp.srNo || i + 1);
              break;
            case 'name':
              rowCells.push(emp.name);
              break;
            case 'designation':
              rowCells.push(emp.designation || 'Staff');
              break;
            case 'group':
              rowCells.push(getGroupName(emp.groupId));
              break;
            case 'contract':
              rowCells.push(emp.contractType || 'Regular');
              break;
            case 'contractUpto':
              rowCells.push(
                emp.endOfContractDate ||
                emp.contractEndDate ||
                (emp.contractType === '89 Days' ? '89 Days Upto' : '-') ||
                '-'
              );
              break;
            case 'base':
              rowCells.push(base);
              break;
            case 'increment':
              rowCells.push(0);
              break;
            case 'totalDays':
              rowCells.push(totalDays);
              break;
            case 'cl':
              rowCells.push(0);
              break;
            case 'ml':
              rowCells.push(0);
              break;
            case 'breakDays':
              rowCells.push(0);
              break;
            case 'lwp':
              rowCells.push(0);
              break;
            case 'payableDays':
              // Payable Days formula: Total Days - Break Days - LWP
              rowCells.push({
                t: 'n',
                f: `MAX(0, ${colRef('totalDays', r)}-${colRef('breakDays', r)}-${colRef('lwp', r)})`,
                v: totalDays,
              });
              break;
            case 'prorated':
              // Prorated Salary formula
              rowCells.push({
                t: 'n',
                f: isDailyWage
                  ? `ROUND((${colRef('base', r)}+${colRef('increment', r)})*${colRef('payableDays', r)}, 0)`
                  : `ROUND((${colRef('base', r)}+${colRef('increment', r)})*(${colRef('payableDays', r)}/${colRef('totalDays', r)}), 0)`,
                v: proratedInitial,
              });
              break;
            case 'employerEpf':
              rowCells.push({
                t: 'n',
                f: isRent
                  ? `0`
                  : `IF(${colRef('base', r)}>=15000, 1800, ROUND(${colRef('prorated', r)}*0.12, 0))`,
                v: epfInitial,
              });
              break;
            case 'employerEsi':
              // Employer ESI at 3.25%
              rowCells.push({
                t: 'n',
                f: isRent || base > 21000
                  ? `0`
                  : `IF(${colRef('base', r)}<=21000, ROUND(${colRef('prorated', r)}*0.0325, 0), 0)`,
                v: esiInitial,
              });
              break;
            case 'hra':
              rowCells.push(hraInitial);
              break;
            case 'da':
              rowCells.push(daInitial);
              break;
            case 'medical':
              rowCells.push(medicalInitial);
              break;
            case 'otherAllowances':
              rowCells.push(otherAllowancesInitial);
              break;
            case 'gross': {
              const firstEarningCol = colRef('prorated', r);
              const lastEarningCol = getColLetter(grossIdx - 1) + r;
              rowCells.push({
                t: 'n',
                f: `SUM(${firstEarningCol}:${lastEarningCol})`,
                v: grossInitial,
              });
              break;
            }
            case 'employeeEpf':
              rowCells.push({
                t: 'n',
                f: isRent
                  ? `0`
                  : hasEmployerEpf
                  ? `IF(${colRef('employerEpf', r)}>0, ${colRef('employerEpf', r)}, 0)`
                  : `IF(${colRef('base', r)}>=15000, 1800, ROUND(${colRef('prorated', r)}*0.12, 0))`,
                v: empEpfInitial,
              });
              break;
            case 'employeeEsi':
              // Employee ESI at 0.75%
              rowCells.push({
                t: 'n',
                f: isRent || base > 21000
                  ? `0`
                  : hasEmployerEsi
                  ? `IF(${colRef('employerEsi', r)}>0, ROUND(${colRef('prorated', r)}*0.0075, 0), 0)`
                  : `IF(${colRef('base', r)}<=21000, ROUND(${colRef('prorated', r)}*0.0075, 0), 0)`,
                v: empEsiInitial,
              });
              break;
            case 'tds':
              rowCells.push(
                isRent
                  ? {
                      t: 'n',
                      f: `ROUND(${colRef('prorated', r)}*0.01, 0)`,
                      v: tdsInitial,
                    }
                  : 0
              );
              break;
            case 'professionalTax':
              rowCells.push(0);
              break;
            case 'recovery': {
              const advInfo = findActiveAdvancesForEmployee(emp, advances || []);
              if (advInfo.outstandingBalance > 0) {
                const suggestedInstallment = Math.min(
                  advInfo.outstandingBalance,
                  Math.round(proratedInitial * 0.5)
                );
                rowCells.push({
                  t: 'n',
                  f: `MIN(${advInfo.outstandingBalance}, ROUND(${colRef('prorated', r)}*0.5, 0))`,
                  v: suggestedInstallment,
                });
              } else {
                rowCells.push(0);
              }
              break;
            }
            case 'otherDeductions':
              rowCells.push(0);
              break;
            case 'totalDeductions': {
              // Formula: Always SUM from first deduction column to last deduction column
              const firstDedCol = getColLetter(grossIdx + 1) + r;
              const lastDedCol = getColLetter(totDedIdx - 1) + r;
              rowCells.push({
                t: 'n',
                f: `SUM(${firstDedCol}:${lastDedCol})`,
                v: totalDedInitial,
              });
              break;
            }
            case 'net':
              rowCells.push({
                t: 'n',
                f: `${colRef('gross', r)}-${colRef('totalDeductions', r)}`,
                v: netInitial,
              });
              break;
            case 'remarks':
              rowCells.push(
                `Contract: ${emp.contractType || 'Regular'}${
                  emp.endOfContractDate ? ` (Upto: ${emp.endOfContractDate})` : ''
                } (${emp.calculationSource || 'Basic Salary'})${
                  struct ? ` [Structure: ${struct.name}]` : ''
                }`
              );
              break;
            default:
              rowCells.push('');
          }
        });

        dataRows.push(rowCells);
      });
    } else {
      // Fallback sample row with live formulas
      const dummyBase = 28500;
      const dummyProrated = dummyBase;
      const dummyEpf = 1800;
      const dummyEsi = 0; // > 21000
      const dummyGross = dummyProrated + dummyEpf;
      const dummyEmpEpf = dummyEpf;
      const dummyNet = dummyGross - dummyEmpEpf;
      const r = 2;

      const dummyRow: any[] = [];
      activeCols.forEach((col) => {
        switch (col.id) {
          case 'sr': dummyRow.push(1); break;
          case 'name': dummyRow.push('Bhai Gurdas Singh'); break;
          case 'designation': dummyRow.push('P.R.T.'); break;
          case 'group': dummyRow.push('Teaching Staff'); break;
          case 'contract': dummyRow.push('89 Days'); break;
          case 'contractUpto': dummyRow.push('89 Days Upto'); break;
          case 'base': dummyRow.push(dummyBase); break;
          case 'increment': dummyRow.push(0); break;
          case 'totalDays': dummyRow.push(totalDays); break;
          case 'cl': dummyRow.push(0); break;
          case 'ml': dummyRow.push(0); break;
          case 'breakDays': dummyRow.push(0); break;
          case 'lwp': dummyRow.push(0); break;
          case 'payableDays':
            dummyRow.push({
              t: 'n',
              f: `MAX(0, ${colRef('totalDays', r)}-${colRef('breakDays', r)}-${colRef('lwp', r)})`,
              v: totalDays,
            });
            break;
          case 'prorated':
            dummyRow.push({
              t: 'n',
              f: `ROUND((${colRef('base', r)}+${colRef('increment', r)})*(${colRef('payableDays', r)}/${colRef('totalDays', r)}), 0)`,
              v: dummyProrated,
            });
            break;
          case 'employerEpf':
            dummyRow.push({
              t: 'n',
              f: `IF(${colRef('base', r)}>=15000, 1800, ROUND(${colRef('prorated', r)}*0.12, 0))`,
              v: dummyEpf,
            });
            break;
          case 'employerEsi':
            dummyRow.push({
              t: 'n',
              f: `IF(${colRef('base', r)}<=21000, ROUND(${colRef('prorated', r)}*0.0325, 0), 0)`,
              v: dummyEsi,
            });
            break;
          case 'gross': {
            const firstEarningCol = colRef('prorated', r);
            const lastEarningCol = getColLetter(grossIdx - 1) + r;
            dummyRow.push({ t: 'n', f: `SUM(${firstEarningCol}:${lastEarningCol})`, v: dummyGross });
            break;
          }
          case 'employeeEpf':
            dummyRow.push({ t: 'n', f: `IF(${colRef('employerEpf', r)}>0, ${colRef('employerEpf', r)}, 0)`, v: dummyEmpEpf });
            break;
          case 'employeeEsi':
            dummyRow.push({
              t: 'n',
              f: `IF(${colRef('base', r)}<=21000, ROUND(${colRef('prorated', r)}*0.0075, 0), 0)`,
              v: 0,
            });
            break;
          case 'otherDeductions':
            dummyRow.push(0);
            break;
          case 'totalDeductions': {
            const firstDedCol = getColLetter(grossIdx + 1) + r;
            const lastDedCol = getColLetter(totDedIdx - 1) + r;
            dummyRow.push({ t: 'n', f: `SUM(${firstDedCol}:${lastDedCol})`, v: dummyEmpEpf });
            break;
          }
          case 'net':
            dummyRow.push({ t: 'n', f: `${colRef('gross', r)}-${colRef('totalDeductions', r)}`, v: dummyNet });
            break;
          case 'remarks':
            dummyRow.push('Sample Entry');
            break;
          default:
            dummyRow.push(0);
        }
      });
      dataRows.push(dummyRow);
    }

    const ws = XLSX.utils.aoa_to_sheet([headers, ...dataRows]);
    ws['!cols'] = activeCols.map((c) => ({ wch: c.width }));

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Salary Sheet');
    const groupSlug = selectedGroupName !== 'All Groups' ? `_${selectedGroupName.replace(/[^a-zA-Z0-9]/g, '_')}` : '';
    const empSlug = selectedEmployeeId !== 'all' && staffToExport.length === 1 ? `_${staffToExport[0].name.replace(/[^a-zA-Z0-9]/g, '_')}` : '';
    XLSX.writeFile(wb, `Salary_Template_${format(new Date(year, month - 1), 'MMM_yyyy')}${groupSlug}${empSlug}.xlsx`);

    toast({
      title: 'Structure-Filtered Template Ready',
      description: `Downloaded template showing only ${activeCols.length} applied columns for ${staffToExport.length} staff member(s) with live formulas, contract upto, 3.25% Employer ESI, and 0.75% Employee ESI.`,
    });
  };

  // Pre-load staff directly into the preview/draft table without needing to open Excel
  const handlePreloadStaff = () => {
    if (filteredStaff.length === 0) {
      toast({
        variant: 'destructive',
        title: 'No Staff Found',
        description: 'No active staff members match the selected group and contract filters.',
      });
      return;
    }

    const totalDaysInMonth = new Date(year, month, 0).getDate();
    const manualAmount = Math.max(0, Number(manualComponentAmount) || 0);
    const manualName = manualComponentName.trim();
    const rows: ParsedSalaryRow[] = filteredStaff.map((emp, idx) => {
      const base = Math.round(Number(emp.amount) || 25000);
      const isDailyWage = emp.calculationSource === 'Daily Wage';
      const isRent = emp.calculationSource === 'Monthly Rent';

      const prorated = isDailyWage ? base * totalDaysInMonth : base;
      const epf = (!isRent && base > 0) ? Math.round(Math.min(base, 15000) * 0.12) : 0;
      // Employer ESI at 3.25%
      const esi = (!isRent && base <= 21000) ? Math.round(base * 0.0325) : 0;
      const manualEarning = manualComponentType === 'earning' ? manualAmount : 0;
      const manualDeduction = manualComponentType === 'deduction' ? manualAmount : 0;
      const increment = manualComponentType === 'increment' ? manualAmount : 0;
      const gross = prorated + epf + esi + manualEarning + increment;
      const empEpf = epf;
      // Employee ESI at 0.75%
      const empEsi = (!isRent && base <= 21000) ? Math.round(base * 0.0075) : 0;
      const tds = isRent ? Math.round(base * 0.01) : 0;
      const totalDed = empEpf + empEsi + tds + manualDeduction;
      const net = gross - totalDed;

      return {
        rowIndex: idx + 2,
        srNo: emp.srNo || idx + 1,
        employeeId: emp.id,
        name: emp.name,
        designation: emp.designation,
        contractType: emp.contractType || 'Regular',
        contractUpto:
          emp.endOfContractDate ||
          emp.contractEndDate ||
          (emp.contractType === '89 Days' ? '89 Days Upto' : undefined),
        groupName: getGroupName(emp.groupId),
        calculationSource: emp.calculationSource || 'Basic Salary',
        payableDays: totalDaysInMonth,
        totalDays: totalDaysInMonth,
        cl: 0,
        ml: 0,
        lwp: 0,
        breakDays: 0,
        baseAmount: base,
        increment,
        ...(manualComponentType !== 'none' && manualAmount > 0 ? { manualComponent: { type: manualComponentType, name: manualName || (manualComponentType === 'earning' ? 'Manual Earning' : manualComponentType === 'deduction' ? 'Manual Deduction' : 'Manual Increment'), value: manualAmount } } : {}),
        proratedBasic: prorated,
        employerEpf: epf,
        employerEsi: esi,
        hra: 0,
        da: 0,
        medicalAllowance: 0,
        otherAllowances: manualEarning,
        epfDeduction: empEpf,
        esiDeduction: empEsi,
        tdsDeduction: tds,
        professionalTax: 0,
        recovery: 0,
        otherDeductions: manualDeduction,
        totalDeductions: totalDed,
        grossSalary: gross,
        netSalary: net,
        description: `Contract: ${emp.contractType || 'Regular'} (${emp.calculationSource || 'Basic Salary'})`,
        matchedEmployee: emp,
        isMatched: true,
        warnings: [],
      };
    });

    setParsedRows(rows);
    setStep('preview');
    toast({
      title: 'Staff Pre-Loaded into Table',
      description: `Loaded ${rows.length} staff members for ${selectedGroupName}. Live calculated formulas ready for review or commit.`,
    });
  };

  // Commit Parsed Records into Firestore as Drafts
  const handleCommitDrafts = async () => {
    if (!currentUser || !firestore) {
      toast({
        variant: 'destructive',
        title: 'Authentication Required',
        description: 'You must be logged in to import salary drafts.',
      });
      return;
    }

    const branchId = branchRootId || currentUserProfile?.branchId || currentUser.uid;
    const rowsToImport = parsedRows.filter((_, idx) => selectedRowIndices.has(idx));

    if (rowsToImport.length === 0) {
      toast({
        variant: 'destructive',
        title: 'No Staff Selected',
        description: 'Please select at least one employee from the preview list to import into drafts.',
      });
      return;
    }

    setIsImporting(true);

    try {
      // Chunk operations into batches of 400 (Firestore max is 500)
      const CHUNK_SIZE = 400;
      let totalCreated = 0;
      let totalUpdated = 0;

      for (let i = 0; i < rowsToImport.length; i += CHUNK_SIZE) {
        const chunk = rowsToImport.slice(i, i + CHUNK_SIZE);
        const batch = writeBatch(firestore);

        for (const row of chunk) {
          // Resolve employee ID
          let targetEmpId = row.employeeId;
          if (!targetEmpId) {
            // Auto-create missing employee if not skipped
            const newEmpDoc = doc(collection(firestore, 'employees'));
            targetEmpId = newEmpDoc.id;
            batch.set(newEmpDoc, {
              id: targetEmpId,
              name: row.name,
              designation: row.designation || 'General Staff',
              contractType: row.contractType || 'Regular',
              ...(row.contractUpto ? { contractEndDate: row.contractUpto } : {}),
              amount: row.baseAmount,
              calculationSource: 'Basic Salary',
              branchId,
              srNo: row.srNo || 999,
              status: 'Active',
            });
          }

          // Build Earnings array
          const earningsList: EarningComponent[] = [];
          if (row.employerEpf > 0) {
            earningsList.push({
              id: uuidv4(),
              name: 'Employer EPF',
              isCustom: false,
              calculationType: 'Fixed',
              value: row.employerEpf,
              isAttendanceBased: false,
              isApplicable: true,
            });
          }
          if (row.employerEsi > 0) {
            earningsList.push({
              id: uuidv4(),
              name: 'Employer ESI',
              isCustom: false,
              calculationType: 'Fixed',
              value: row.employerEsi,
              isAttendanceBased: false,
              isApplicable: true,
            });
          }
          if (row.hra > 0) {
            earningsList.push({
              id: uuidv4(),
              name: 'HRA',
              isCustom: false,
              calculationType: 'Fixed',
              value: row.hra,
              isAttendanceBased: false,
              isApplicable: true,
            });
          }
          if (row.da > 0) {
            earningsList.push({
              id: uuidv4(),
              name: 'DA',
              isCustom: false,
              calculationType: 'Fixed',
              value: row.da,
              isAttendanceBased: false,
              isApplicable: true,
            });
          }
          if (row.medicalAllowance > 0) {
            earningsList.push({
              id: uuidv4(),
              name: 'Medical Allowance',
              isCustom: false,
              calculationType: 'Fixed',
              value: row.medicalAllowance,
              isAttendanceBased: false,
              isApplicable: true,
            });
          }
          if (row.otherAllowances > 0) {
            earningsList.push({
              id: uuidv4(),
              name: 'Special Allowance',
              isCustom: true,
              calculationType: 'Fixed',
              value: Math.max(0, row.otherAllowances - (row.manualComponent?.type === 'earning' ? row.manualComponent.value : 0)),
              isAttendanceBased: false,
              isApplicable: true,
            });
          }

          // Build Deductions array
          const deductionsList: DeductionComponent[] = [];
          if (row.epfDeduction > 0) {
            deductionsList.push({
              id: uuidv4(),
              name: 'EPF',
              isCustom: false,
              calculationType: 'Fixed',
              value: row.epfDeduction,
              isAttendanceBased: false,
              isApplicable: true,
            });
          }
          if (row.esiDeduction > 0) {
            deductionsList.push({
              id: uuidv4(),
              name: 'ESI',
              isCustom: false,
              calculationType: 'Fixed',
              value: row.esiDeduction,
              isAttendanceBased: false,
              isApplicable: true,
            });
          }
          if (row.tdsDeduction > 0) {
            deductionsList.push({
              id: uuidv4(),
              name: 'TDS',
              isCustom: false,
              calculationType: 'Fixed',
              value: row.tdsDeduction,
              isAttendanceBased: false,
              isApplicable: true,
            });
          }
          if (row.professionalTax > 0) {
            deductionsList.push({
              id: uuidv4(),
              name: 'Professional Tax',
              isCustom: true,
              calculationType: 'Fixed',
              value: row.professionalTax,
              isAttendanceBased: false,
              isApplicable: true,
            });
          }
          if (row.recovery > 0) {
            deductionsList.push({
              id: uuidv4(),
              name: 'Recovery',
              isCustom: true,
              calculationType: 'Fixed',
              value: row.recovery,
              isAttendanceBased: false,
              isApplicable: true,
            });
          }
          if (row.otherDeductions > 0) {
            deductionsList.push({
              id: uuidv4(),
              name: 'Other Deductions',
              isCustom: true,
              calculationType: 'Fixed',
              value: Math.max(0, row.otherDeductions - (row.manualComponent?.type === 'deduction' ? row.manualComponent.value : 0)),
              isAttendanceBased: false,
              isApplicable: true,
            });
          }
          if (row.manualComponent?.type === 'earning') {
            earningsList.push({ id: uuidv4(), name: row.manualComponent.name, isCustom: true, calculationType: 'Fixed', value: row.manualComponent.value, isAttendanceBased: false, isApplicable: true });
          }
          if (row.manualComponent?.type === 'deduction') {
            deductionsList.push({ id: uuidv4(), name: row.manualComponent.name, isCustom: true, calculationType: 'Fixed', value: row.manualComponent.value, isAttendanceBased: false, isApplicable: true });
          }

          // Target month & year (supports per-row month/year from Excel for multi-period historical sheets)
          const fallbackDate = isHistoricalMode ? previousMonthDate : new Date(year, month - 1, 1);
          const targetMonth = row.rowMonth || fallbackDate.getMonth() + 1;
          const targetYear = row.rowYear || fallbackDate.getFullYear();

          // Check if salary record already exists for this employee for this target month/year
          const existingSalary = (salaries || []).find(
            (s) => s.employeeId === targetEmpId && s.month === targetMonth && s.year === targetYear
          );

          const docId = overwriteExisting && existingSalary ? existingSalary.id : uuidv4();
          const salaryDocRef = doc(firestore, 'salaries', docId);

          const draftSalaryData: Partial<Salary> = {
            id: docId,
            employeeId: targetEmpId,
            branchId,
            month: targetMonth,
            year: targetYear,
            totalDays: row.totalDays,
            cl: row.cl,
            ml: row.ml,
            lwp: row.lwp,
            breakDays: row.breakDays,
            payableDays: row.payableDays,
            baseAmount: row.baseAmount,
            basicSalary: row.proratedBasic,
            hra: row.hra,
            da: row.da,
            medicalAllowance: row.medicalAllowance,
            advance: row.recovery,
            otherAllowances: row.otherAllowances,
            employerEpf: row.employerEpf,
            employerEsi: row.employerEsi,
            grossSalary: row.grossSalary,
            epfDeduction: row.epfDeduction,
            esiDeduction: row.esiDeduction,
            tdsDeduction: row.tdsDeduction,
            professionalTax: row.professionalTax,
            recovery: row.recovery,
            otherDeductions: row.otherDeductions,
            netSalary: row.netSalary,
            status: isHistoricalMode ? 'approved' : 'draft',
            approvalStatus: isHistoricalMode ? 'Approved — Historical Import' : undefined,
            isHistoricalImport: isHistoricalMode,
            importedAt: new Date().toISOString(),
            importedBy: currentUser?.email || currentUser?.uid || 'Unknown',
            createdBy: currentUser.uid,
            description: row.description || (isHistoricalMode ? 'Approved — Historical Import (No Accounting Effect)' : 'Imported via Excel'),
            isLocked: isHistoricalMode ? true : false,
            earnings: earningsList,
            deductions: deductionsList,
            salaryAdjustment:
              row.increment !== 0
                ? {
                    type: row.increment > 0 ? 'increase' : 'decrease',
                    percentage: 0,
                    amount: Math.abs(row.increment),
                  }
                : null,
          };

          batch.set(salaryDocRef, draftSalaryData, { merge: true });

          if (existingSalary) {
            totalUpdated++;
          } else {
            totalCreated++;
          }
        }

        await batch.commit();
      }

      toast({
        title: isHistoricalMode ? 'Historical Salary Records Imported' : 'Salary Drafts Imported Successfully',
        description: isHistoricalMode
          ? `Saved ${totalCreated + totalUpdated} historical salary record(s) marked as Approved — Historical Import without generating bank or accounting transactions.`
          : `Saved ${totalCreated + totalUpdated} draft records (${totalCreated} created, ${totalUpdated} updated) for ${format(new Date(year, month - 1), 'MMMM yyyy')}.`,
      });

      // Invoke callback to align month/year filters in parent views
      if (onImportSuccess) {
        onImportSuccess(month, year);
      }

      setOpen(false);
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Import Failed',
        description: err.message || 'Could not save draft salaries to the database.',
      });
    } finally {
      setIsImporting(false);
    }
  };

  // Selected records for import
  const selectedRows = React.useMemo(() => {
    return parsedRows.filter((_, idx) => selectedRowIndices.has(idx));
  }, [parsedRows, selectedRowIndices]);

  // Preview totals calculations based on selected rows
  const previewTotals = React.useMemo(() => {
    const list = selectedRows;
    const totalGross = list.reduce((sum, r) => sum + r.grossSalary, 0);
    const totalDeductions = list.reduce((sum, r) => sum + r.totalDeductions, 0);
    const totalNet = list.reduce((sum, r) => sum + r.netSalary, 0);
    const matchedCount = parsedRows.filter((r) => r.isMatched).length;
    const unmatchedCount = parsedRows.length - matchedCount;

    return {
      totalRows: parsedRows.length,
      selectedCount: list.length,
      importCount: list.length,
      matchedCount,
      unmatchedCount,
      totalGross,
      totalDeductions,
      totalNet,
    };
  }, [parsedRows, selectedRows]);

  // Filtered rows for preview table search
  const displayedRows = React.useMemo(() => {
    if (!previewSearch.trim()) return parsedRows;
    const q = previewSearch.toLowerCase().trim();
    return parsedRows.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        (r.designation && r.designation.toLowerCase().includes(q)) ||
        (r.groupName && r.groupName.toLowerCase().includes(q)) ||
        (r.contractType && r.contractType.toLowerCase().includes(q)) ||
        String(r.srNo || '').includes(q)
    );
  }, [parsedRows, previewSearch]);

  const eligibleIndices = React.useMemo(() => {
    return parsedRows
      .map((r, idx) => (!skipUnmatched || r.isMatched ? idx : -1))
      .filter((idx) => idx !== -1);
  }, [parsedRows, skipUnmatched]);

  const isAllSelected = eligibleIndices.length > 0 && eligibleIndices.every((idx) => selectedRowIndices.has(idx));

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        {trigger ? (
          trigger
        ) : (
          <Button
            id="open-excel-salary-dialog-btn"
            variant={buttonVariant}
            size={buttonSize}
            className={cn(
              'rounded-2xl font-black text-xs uppercase tracking-wider gap-2 shadow-sm transition-all duration-300',
              buttonVariant === 'default' &&
                'bg-gradient-to-r from-blue-700 via-indigo-700 to-blue-800 text-white hover:from-blue-800 hover:to-indigo-900 shadow-blue-500/20 hover:shadow-lg hover:-translate-y-0.5',
              className
            )}
          >
            <Upload className="h-4 w-4" />
            Upload Excel Salary
          </Button>
        )}
      </DialogTrigger>

      <DialogContent className="max-w-[96vw] w-[96vw] 2xl:max-w-[1550px] max-h-[95vh] h-[92vh] flex flex-col p-0 rounded-3xl border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden text-slate-900 dark:text-slate-100">
        {/* Header */}
        <DialogHeader className="p-6 md:p-8 bg-gradient-to-r from-slate-900 via-indigo-950 to-blue-950 text-white shrink-0 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-96 h-96 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 relative z-10">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sky-400 font-black uppercase tracking-[0.2em] text-[9px]">
                <FileSpreadsheet className="h-3.5 w-3.5" />
                {isHistoricalMode ? 'Historical Records Archive Engine' : 'Automatic Draft Engine'}
              </div>
              <DialogTitle className="text-2xl md:text-3xl font-black tracking-tight text-white flex items-center gap-3">
                <span>{isHistoricalMode ? 'Import Previous Salary Records' : 'Upload Excel Salary'}</span>
                {isHistoricalMode && (
                  <Badge className="bg-amber-400/20 text-amber-300 border-amber-400/30 font-black text-[10px] uppercase">
                    Approved — Historical Import
                  </Badge>
                )}
              </DialogTitle>
              <DialogDescription className="text-slate-300 font-medium text-xs md:text-sm">
                {isHistoricalMode
                  ? 'Import past multi-month or multi-year salary records for staff service books and dossier history without generating payment vouchers or accounting entries.'
                  : 'Import monthly payroll sheets or pre-load staff records directly into interactive salary drafts.'}
              </DialogDescription>
            </div>

            <div className="flex items-center gap-3">
              <Button
                variant="outline"
                size="sm"
                onClick={handleDownloadSample}
                className="h-10 rounded-2xl bg-white/10 hover:bg-white/20 border-white/20 text-white font-bold text-xs gap-2 shrink-0 backdrop-blur-sm self-start sm:self-auto"
              >
                <Download className="h-3.5 w-3.5 text-sky-400" />
                Download Template ({filteredStaff.length} Staff)
              </Button>
            </div>
          </div>
        </DialogHeader>

        {/* Body Content */}
        {step === 'upload' ? (
          <div className="p-6 md:p-8 space-y-6 overflow-y-auto">
            {/* Smart Group & Contract Pre-Loader Card */}
            <div className="p-6 rounded-3xl bg-gradient-to-br from-indigo-50/60 via-slate-50 to-blue-50/40 dark:from-slate-900 dark:via-slate-900/60 dark:to-indigo-950/30 border-2 border-primary/20 shadow-md space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-primary/10 pb-4">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 font-black uppercase text-[10px] tracking-wider text-primary">
                    <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                    Pre-Loaded Staff Template & Direct Drafts
                  </div>
                  <h4 className="text-base font-black text-slate-900 dark:text-slate-100">
                    Generate Template or Load Staff as per Group & Contract
                  </h4>
                </div>
                <div className="flex items-center gap-2">
                  <Badge className="bg-primary/10 text-primary border-primary/20 font-black text-[10px] uppercase h-7 px-3 gap-1.5">
                    <Users className="h-3.5 w-3.5" />
                    {filteredStaff.length} Staff Ready
                  </Badge>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3.5">
                {/* Group / Department */}
                <div className="space-y-1.5">
                  <Label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <Building2 className="h-3 w-3 text-primary" />
                    Department / Group
                  </Label>
                  <Select value={selectedGroupId} onValueChange={setSelectedGroupId}>
                    <SelectTrigger className="h-11 rounded-xl bg-white dark:bg-slate-800 font-bold border-slate-200 dark:border-slate-700">
                      <SelectValue placeholder="All Groups" />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl shadow-xl font-bold max-h-72">
                      <SelectItem value="all">All Groups / Departments</SelectItem>
                      {(employeeGroups || [])
                        .sort((a, b) => (a.srNo || 999) - (b.srNo || 999))
                        .map((g) => (
                          <SelectItem key={g.id} value={g.id}>
                            {g.name}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Contract Type */}
                <div className="space-y-1.5">
                  <Label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <Layers className="h-3 w-3 text-indigo-500" />
                    Contract Type
                  </Label>
                  <Select value={selectedContractType} onValueChange={setSelectedContractType}>
                    <SelectTrigger className="h-11 rounded-xl bg-white dark:bg-slate-800 font-bold border-slate-200 dark:border-slate-700">
                      <SelectValue placeholder="All Contracts" />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl shadow-xl font-bold max-h-72">
                      <SelectItem value="all">All Contract Types</SelectItem>
                      {distinctContractTypes.map((c) => (
                        <SelectItem key={c} value={c}>
                          {c}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Specific Employee Selection */}
                <div className="space-y-1.5 sm:col-span-2 lg:col-span-1">
                  <Label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <Users className="h-3 w-3 text-sky-500" />
                    Select Employee
                  </Label>
                  <Select value={selectedEmployeeId} onValueChange={setSelectedEmployeeId}>
                    <SelectTrigger className="h-11 rounded-xl bg-white dark:bg-slate-800 font-bold border-slate-200 dark:border-slate-700">
                      <SelectValue placeholder="All Staff Members" />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl shadow-xl font-bold max-h-72">
                      <SelectItem value="all">
                        All Staff Members ({candidateStaff.length})
                      </SelectItem>
                      {candidateStaff.map((emp) => (
                        <SelectItem key={emp.id} value={emp.id}>
                          {emp.srNo ? `${emp.srNo}. ` : ''}{emp.name} ({emp.designation || 'Staff'})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {!isHistoricalMode && <>
                {/* Target Month */}
                <div className="space-y-1.5">
                  <Label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                    Target Month
                  </Label>
                  <Select value={String(month)} onValueChange={(v) => setMonth(Number(v))}>
                    <SelectTrigger className="h-11 rounded-xl bg-white dark:bg-slate-800 font-bold border-slate-200 dark:border-slate-700">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl shadow-xl font-bold">
                      {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                        <SelectItem key={m} value={String(m)}>
                          {format(new Date(2024, m - 1, 1), 'MMMM')}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Target Year */}
                <div className="space-y-1.5">
                  <Label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                    Target Year
                  </Label>
                  <Select value={String(year)} onValueChange={(v) => setYear(Number(v))}>
                    <SelectTrigger className="h-11 rounded-xl bg-white dark:bg-slate-800 font-bold border-slate-200 dark:border-slate-700">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl shadow-xl font-bold">
                  {availableYears.map((y) => (
                        <SelectItem key={y} value={String(y)}>
                          {y}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                </>}
              </div>

              {isHistoricalMode && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-4 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-2xl">
                    <div className="space-y-1.5">
                      <Label className="text-[10px] font-black uppercase tracking-wider text-amber-900">Previous Records — From Month</Label>
                      <Input type="month" value={historyFromMonth} onChange={(e) => setHistoryFromMonth(e.target.value)} className="h-10 bg-white" />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-[10px] font-black uppercase tracking-wider text-amber-900">Previous Records — To Month</Label>
                      <Input type="month" value={historyToMonth} onChange={(e) => setHistoryToMonth(e.target.value)} className="h-10 bg-white" />
                    </div>
                  </div>
                  <p className="text-xs font-medium text-amber-900">
                    Only sheet rows within this inclusive month range are loaded. Each row keeps its own Month and Year; rows without a period use {format(previousMonthDate, 'MMMM yyyy')}.
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_1fr_auto] gap-3 rounded-2xl border border-amber-200 bg-amber-50/60 p-4">
                <div className="space-y-1.5">
                  <Label className="text-[10px] font-black uppercase tracking-wider">Manual Salary Component</Label>
                  <Select value={manualComponentType} onValueChange={(v: 'none' | 'earning' | 'deduction' | 'increment') => setManualComponentType(v)}>
                    <SelectTrigger className="h-10 bg-white"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">No manual component</SelectItem>
                      <SelectItem value="earning">Additional earning</SelectItem>
                      <SelectItem value="deduction">Additional deduction</SelectItem>
                      <SelectItem value="increment">Increment</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[10px] font-black uppercase tracking-wider">Component Name</Label>
                  <Input value={manualComponentName} onChange={(e) => setManualComponentName(e.target.value)} placeholder="e.g. Special allowance" className="h-10 bg-white" disabled={manualComponentType === 'none'} />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[10px] font-black uppercase tracking-wider">Monthly Amount (₹)</Label>
                  <Input value={manualComponentAmount} onChange={(e) => setManualComponentAmount(e.target.value)} type="number" min="0" placeholder="0" className="h-10 bg-white" disabled={manualComponentType === 'none'} />
                </div>
                <div className="self-end text-[10px] text-amber-900">Applied to each pre-loaded staff row.</div>
              </div>

              {/* Direct Actions: Pre-Load vs Download */}
              <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
                <Button
                  type="button"
                  onClick={handlePreloadStaff}
                  disabled={filteredStaff.length === 0}
                  className="w-full sm:w-auto h-11 px-6 rounded-2xl font-black text-xs uppercase tracking-wider bg-primary hover:bg-primary/90 text-white shadow-lg shadow-primary/20 gap-2 flex-1"
                >
                  <Sparkles className="h-4 w-4 text-amber-300" />
                  Pre-Load Selected Staff Directly into Table ({filteredStaff.length})
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleDownloadSample}
                  disabled={filteredStaff.length === 0}
                  className="w-full sm:w-auto h-11 px-6 rounded-2xl font-black text-xs uppercase tracking-wider border-primary/30 text-primary hover:bg-primary/5 gap-2"
                >
                  <Download className="h-4 w-4" />
                  Download Formula Excel Sheet ({filteredStaff.length})
                </Button>
              </div>
            </div>

            {/* Drag & Drop File Zone */}
            <div
              onDrop={handleDrop}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              className={cn(
                'border-2 border-dashed rounded-3xl p-8 md:p-12 flex flex-col items-center justify-center text-center transition-all duration-300 cursor-pointer relative overflow-hidden group',
                isDragging
                  ? 'border-primary bg-primary/10 scale-[1.01]'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30 hover:border-primary/50 hover:bg-slate-100/50'
              )}
              onClick={() => document.getElementById('salary-excel-file-input')?.click()}
            >
              <input
                id="salary-excel-file-input"
                type="file"
                accept=".xlsx, .xls, .csv"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files && e.target.files[0]) {
                    processFile(e.target.files[0]);
                  }
                }}
              />

              <div className="h-16 w-16 md:h-20 md:w-20 rounded-3xl bg-blue-500/10 text-blue-600 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform duration-300 shadow-inner">
                {isProcessingFile ? (
                  <Loader2 className="h-8 w-8 md:h-10 md:w-10 animate-spin text-primary" />
                ) : (
                  <FileSpreadsheet className="h-8 w-8 md:h-10 md:w-10" />
                )}
              </div>

              <div className="space-y-1">
                <p className="text-base md:text-lg font-black tracking-tight">
                  {isProcessingFile ? 'Parsing Spreadsheet...' : 'Or Drop your modified Excel sheet here'}
                </p>
                <p className="text-xs md:text-sm text-muted-foreground font-medium">
                  Supports .xlsx, .xls, and .csv files from SGPC Ledger exports or custom templates
                </p>
              </div>

              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="mt-6 rounded-xl font-black text-xs uppercase tracking-wider h-10 px-6 gap-2"
                disabled={isProcessingFile}
              >
                <Upload className="h-3.5 w-3.5" />
                Browse Files
              </Button>
            </div>

            {/* Smart Processing Options */}
            <div className="space-y-4 pt-2">
              <div className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                Automation & Validation Settings
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="flex items-start space-x-3 p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 shadow-sm">
                  <Switch
                    id="historical-mode-toggle"
                    checked={isHistoricalMode}
                    onCheckedChange={setIsHistoricalMode}
                    className="mt-0.5"
                  />
                  <div className="space-y-0.5">
                    <Label htmlFor="historical-mode-toggle" className="text-xs font-black cursor-pointer text-amber-950 dark:text-amber-200">
                      Historical Salary Records Mode
                    </Label>
                    <p className="text-[11px] text-amber-800 dark:text-amber-300/80 leading-relaxed">
                      Marks imported rows as <b>Approved — Historical Import</b>. Does NOT generate payment vouchers or bank disbursements.
                    </p>
                  </div>
                </div>
                <div className="flex items-start space-x-3 p-4 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-sm">
                  <Switch
                    id="auto-calc-toggle"
                    checked={autoCalculateMissing}
                    onCheckedChange={setAutoCalculateMissing}
                    className="mt-0.5"
                  />
                  <div className="space-y-0.5">
                    <Label htmlFor="auto-calc-toggle" className="text-xs font-black cursor-pointer">
                      Auto-Calculate Missing Components
                    </Label>
                    <p className="text-[11px] text-muted-foreground leading-relaxed">
                      Computes EPF (12%), ESI (Employer 3.25% / Employee 0.75%), TDS, and proration when missing from Excel.
                    </p>
                  </div>
                </div>

                <div className="flex items-start space-x-3 p-4 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-sm">
                  <Switch
                    id="overwrite-toggle"
                    checked={overwriteExisting}
                    onCheckedChange={setOverwriteExisting}
                    className="mt-0.5"
                  />
                  <div className="space-y-0.5">
                    <Label htmlFor="overwrite-toggle" className="text-xs font-black cursor-pointer">
                      Update Existing Drafts
                    </Label>
                    <p className="text-[11px] text-muted-foreground leading-relaxed">
                      Overwrites previously saved drafts for the same staff and month instead of duplicating.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* Step 2: Interactive Preview Table */
          <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
            {/* Top Stat Pills & Quick Export */}
            <div className="p-4 md:p-6 bg-slate-50 dark:bg-slate-900/50 border-b shrink-0 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 md:gap-4 flex-1">
                <div className="p-3 rounded-2xl bg-white dark:bg-slate-800 border shadow-sm">
                  <div className="text-[9px] font-black uppercase text-muted-foreground">Total Staff</div>
                  <div className="text-xl font-black mt-0.5">{previewTotals.totalRows} Records</div>
                </div>
                <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 shadow-sm">
                  <div className="text-[9px] font-black uppercase text-emerald-700 dark:text-emerald-400">
                    Selected for Import
                  </div>
                  <div className="text-xl font-black text-emerald-700 dark:text-emerald-400 mt-0.5">
                    {previewTotals.selectedCount} Staff
                  </div>
                </div>
                <div className="p-3 rounded-2xl bg-white dark:bg-slate-800 border shadow-sm">
                  <div className="text-[9px] font-black uppercase text-muted-foreground">Selected Gross</div>
                  <div className="text-lg md:text-xl font-black text-blue-600 mt-0.5 truncate">
                    {currencyFormatter.format(previewTotals.totalGross)}
                  </div>
                </div>
                <div className="p-3 rounded-2xl bg-white dark:bg-slate-800 border shadow-sm">
                  <div className="text-[9px] font-black uppercase text-muted-foreground">Selected Net Payable</div>
                  <div className="text-lg md:text-xl font-black text-emerald-600 mt-0.5 truncate">
                    {currencyFormatter.format(previewTotals.totalNet)}
                  </div>
                </div>
              </div>

              <Button
                variant="outline"
                size="sm"
                onClick={handleDownloadSample}
                className="rounded-xl font-black text-xs uppercase tracking-wider border-slate-300 dark:border-slate-700 gap-1.5 h-11 shrink-0"
              >
                <FileDown className="h-4 w-4 text-primary" />
                Export with Formulas
              </Button>
            </div>

            {/* Warnings if any unmatched staff */}
            {previewTotals.unmatchedCount > 0 && (
              <div className="px-6 py-2 bg-amber-50 dark:bg-amber-950/30 border-b border-amber-200 dark:border-amber-900 flex items-center justify-between text-xs text-amber-800 dark:text-amber-300">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                  <span className="font-bold">
                    {previewTotals.unmatchedCount} row(s) could not be matched with active staff in this branch.
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Label htmlFor="skip-unmatched-toggle" className="text-[11px] font-bold cursor-pointer">
                    Skip Unmatched
                  </Label>
                  <Switch
                    id="skip-unmatched-toggle"
                    checked={skipUnmatched}
                    onCheckedChange={setSkipUnmatched}
                  />
                </div>
              </div>
            )}

            {/* Selection Toolbar & Search Filter */}
            <div className="px-4 md:px-6 py-2.5 bg-white dark:bg-slate-900 border-b flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2 flex-wrap">
                <Badge variant="outline" className="font-black text-xs px-2.5 py-1 bg-primary/10 text-primary border-primary/20 gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-primary" />
                  Selected: {previewTotals.selectedCount} of {previewTotals.totalRows} Staff
                </Badge>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => handleToggleSelectAll(true)}
                  className="h-8 text-xs font-bold text-muted-foreground hover:text-foreground"
                >
                  Select All
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => handleToggleSelectAll(false)}
                  className="h-8 text-xs font-bold text-muted-foreground hover:text-foreground"
                >
                  Clear Selection
                </Button>
                {previewTotals.unmatchedCount > 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleSelectMatchedOnly}
                    className="h-8 text-xs font-bold text-emerald-600 hover:text-emerald-700"
                  >
                    Select Matched ({previewTotals.matchedCount})
                  </Button>
                )}
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  type="text"
                  placeholder="Search staff in preview..."
                  value={previewSearch}
                  onChange={(e) => setPreviewSearch(e.target.value)}
                  className="h-8 pl-8 text-xs rounded-xl font-medium border-slate-200 dark:border-slate-700"
                />
              </div>
            </div>

            {/* Scrollable Preview Table */}
            <ScrollArea className="flex-1 p-4 md:p-6">
              <Table className="text-xs">
                <TableHeader className="bg-slate-100 dark:bg-slate-800/60 sticky top-0 z-10">
                  <TableRow>
                    <TableHead className="w-10 text-center font-black">
                      <Checkbox
                        checked={isAllSelected}
                        onCheckedChange={(c) => handleToggleSelectAll(!!c)}
                        aria-label="Select all staff"
                      />
                    </TableHead>
                    <TableHead className="w-12 font-black">Sr.</TableHead>
                    <TableHead className="font-black">Staff & Contract Details</TableHead>
                    <TableHead className="font-black">Designation</TableHead>
                    <TableHead className="font-black text-center">Days</TableHead>
                    <TableHead className="font-black text-right">Basic</TableHead>
                    <TableHead className="font-black text-right">Gross</TableHead>
                    <TableHead className="font-black text-right">Deductions</TableHead>
                    <TableHead className="font-black text-right">Net Pay</TableHead>
                    <TableHead className="font-black text-center">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {displayedRows.map((row) => {
                    const originalIdx = parsedRows.indexOf(row);
                    const isSelected = selectedRowIndices.has(originalIdx);

                    return (
                      <TableRow
                        key={row.rowIndex}
                        className={cn(
                          'hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer',
                          isSelected ? 'bg-primary/[0.03]' : 'opacity-50 bg-slate-50/40 dark:bg-slate-900/30',
                          !row.isMatched && 'bg-amber-50/40 dark:bg-amber-950/20'
                        )}
                        onClick={() => handleToggleRow(originalIdx)}
                      >
                        <TableCell className="text-center" onClick={(e) => e.stopPropagation()}>
                          <Checkbox
                            checked={isSelected}
                            onCheckedChange={() => handleToggleRow(originalIdx)}
                            aria-label={`Select ${row.name}`}
                          />
                        </TableCell>
                        <TableCell className="font-bold text-muted-foreground">{row.srNo || '-'}</TableCell>
                        <TableCell>
                          <div className="font-black text-slate-900 dark:text-slate-100">{row.name}</div>
                          <div className="flex items-center gap-1.5 flex-wrap text-[10px] mt-0.5">
                            <Badge variant="secondary" className="px-1.5 py-0 text-[9px] font-bold h-4">
                              {row.groupName || 'General'}
                            </Badge>
                            <span className="text-muted-foreground font-medium">• {row.contractType}</span>
                            {row.contractUpto && row.contractUpto !== '-' && (
                              <Badge
                                variant="outline"
                                className="px-1.5 py-0 text-[9px] font-semibold h-4 text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800"
                              >
                                Upto: {row.contractUpto}
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="font-medium text-muted-foreground">{row.designation}</TableCell>
                        <TableCell className="text-center font-bold">
                          <div>{row.payableDays} / {row.totalDays}</div>
                          {(row.breakDays > 0 || row.lwp > 0) && (
                            <div className="text-[10px] text-muted-foreground font-semibold flex items-center justify-center gap-1.5 mt-0.5">
                              {row.breakDays > 0 && (
                                <span className="text-amber-600 dark:text-amber-400 font-bold">
                                  Break: {row.breakDays}d
                                </span>
                              )}
                              {row.lwp > 0 && (
                                <span className="text-rose-600 dark:text-rose-400 font-bold">
                                  LWP: {row.lwp}d
                                </span>
                              )}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="text-right font-bold">
                          {currencyFormatter.format(row.proratedBasic)}
                        </TableCell>
                        <TableCell className="text-right font-black text-blue-600">
                          {currencyFormatter.format(row.grossSalary)}
                        </TableCell>
                        <TableCell className="text-right font-bold text-red-500">
                          {currencyFormatter.format(row.totalDeductions)}
                        </TableCell>
                        <TableCell className="text-right font-black text-emerald-600">
                          {currencyFormatter.format(row.netSalary)}
                        </TableCell>
                        <TableCell className="text-center">
                          {row.isMatched ? (
                            <Badge
                              variant="outline"
                              className="bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px] font-black"
                            >
                              Matched
                            </Badge>
                          ) : (
                            <Badge
                              variant="outline"
                              className="bg-amber-50 text-amber-700 border-amber-200 text-[10px] font-black"
                            >
                              New / Unmatched
                            </Badge>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </ScrollArea>
          </div>
        )}

        {/* Footer */}
        <DialogFooter className="p-4 md:p-6 bg-slate-50 dark:bg-slate-900 border-t shrink-0 flex flex-row items-center justify-between sm:justify-between">
          {step === 'preview' ? (
            <>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setStep('upload')}
                disabled={isImporting}
                className="rounded-xl font-bold text-xs gap-1.5"
              >
                <ChevronLeft className="h-4 w-4" />
                Change File
              </Button>

              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setOpen(false)}
                  disabled={isImporting}
                  className="rounded-xl font-bold text-xs"
                >
                  Cancel
                </Button>
                <Button
                  size="sm"
                  onClick={handleCommitDrafts}
                  disabled={isImporting || previewTotals.selectedCount === 0}
                  className="rounded-xl font-black text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-2 shadow-lg shadow-emerald-600/20 px-6 h-10"
                >
                  {isImporting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      {isHistoricalMode ? 'Importing Historical Salaries...' : 'Converting to Drafts...'}
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-4 w-4" />
                      {isHistoricalMode
                        ? `Save & Approve ${previewTotals.selectedCount} Historical Records`
                        : `Confirm & Create ${previewTotals.selectedCount} Drafts`}
                    </>
                  )}
                </Button>
              </div>
            </>
          ) : (
            <div className="flex items-center justify-end w-full gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setOpen(false)}
                className="rounded-xl font-bold text-xs"
              >
                Cancel
              </Button>
            </div>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
