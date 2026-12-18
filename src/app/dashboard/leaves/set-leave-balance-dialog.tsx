'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useFirestore } from '@/firebase/provider';
import { doc, writeBatch } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Sliders, Loader2, Save, Sparkles, Users, CheckCircle2, AlertCircle, RefreshCw, ShieldCheck, FileSpreadsheet, Download, UploadCloud, FileCheck2, Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Employee } from '@/lib/types';
import * as XLSX from 'xlsx';

interface SetLeaveBalanceDialogProps {
  initialEmployeeId?: string;
  triggerButton?: React.ReactNode;
  initialTab?: 'single' | 'bulk' | 'import';
}

export function SetLeaveBalanceDialog({ initialEmployeeId, triggerButton, initialTab = 'single' }: SetLeaveBalanceDialogProps) {
  const { employees, updateEmployee, employeeGroups, currentUserRole } = useData();
  const db = useFirestore();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [activeTab, setActiveTab] = React.useState<'single' | 'bulk' | 'import'>(initialTab);

  // Single Staff State
  const [selectedEmpId, setSelectedEmpId] = React.useState(initialEmployeeId || '');
  const [allowedCL, setAllowedCL] = React.useState<number>(12);
  const [allowedML, setAllowedML] = React.useState<number>(10);
  const [allowedOtherLeaves, setAllowedOtherLeaves] = React.useState<number>(0);
  const [allowedLeavesPerMonth, setAllowedLeavesPerMonth] = React.useState<number>(1);
  const [carriedForwardLeaves, setCarriedForwardLeaves] = React.useState<number>(0);
  const [leaveBalanceYear, setLeaveBalanceYear] = React.useState<number>(new Date().getFullYear());
  const [leaveNotes, setLeaveNotes] = React.useState<string>('');

  // Bulk Mode State
  const [bulkTarget, setBulkTarget] = React.useState<'all' | string>('all');
  const [bulkCL, setBulkCL] = React.useState<number>(12);
  const [bulkML, setBulkML] = React.useState<number>(10);
  const [bulkMonthlyLimit, setBulkMonthlyLimit] = React.useState<number>(1);
  const [bulkYear, setBulkYear] = React.useState<number>(new Date().getFullYear());

  // Excel Import State
  const [importFileName, setImportFileName] = React.useState<string>('');
  const [parsedRows, setParsedRows] = React.useState<Array<{
    employeeId: string;
    srNo?: number | string;
    biometricId?: string;
    name: string;
    department?: string;
    allowedCL: number;
    allowedML: number;
    allowedOtherLeaves: number;
    allowedLeavesPerMonth: number;
    carriedForwardLeaves: number;
    usedCL: number;
    usedML: number;
    leaveBalanceYear: number;
    leaveNotes?: string;
    matched: boolean;
  }>>([]);
  const [isParsingExcel, setIsParsingExcel] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const selectedEmployee = React.useMemo(() => {
    return employees.find(e => e.id === selectedEmpId);
  }, [employees, selectedEmpId]);

  // Load selected employee's current quota
  React.useEffect(() => {
    if (selectedEmployee) {
      setAllowedCL(selectedEmployee.allowedCL ?? 12);
      setAllowedML(selectedEmployee.allowedML ?? 10);
      setAllowedOtherLeaves(selectedEmployee.allowedOtherLeaves ?? 0);
      setAllowedLeavesPerMonth(selectedEmployee.allowedLeavesPerMonth ?? 1);
      setCarriedForwardLeaves(selectedEmployee.carriedForwardLeaves ?? 0);
      setLeaveBalanceYear(selectedEmployee.leaveBalanceYear ?? new Date().getFullYear());
      setLeaveNotes(selectedEmployee.leaveNotes ?? '');
    } else if (employees.length > 0 && !selectedEmpId) {
      setSelectedEmpId(employees[0].id);
    }
  }, [selectedEmployee, employees, selectedEmpId]);

  const handleSaveSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmpId) {
      toast({ variant: 'destructive', title: 'Selection Missing', description: 'Please select an employee.' });
      return;
    }

    setIsSubmitting(true);
    try {
      const clQuota = Number(allowedCL) || 0;
      const mlQuota = Number(allowedML) || 0;
      const carried = Number(carriedForwardLeaves) || 0;
      const usedCl = selectedEmployee?.usedCL ?? 0;
      const usedMl = selectedEmployee?.usedML ?? 0;
      const remCl = Math.max(0, (clQuota + carried) - usedCl);
      const remMl = Math.max(0, mlQuota - usedMl);

      await updateEmployee(selectedEmpId, {
        allowedCL: clQuota,
        allowedML: mlQuota,
        allowedOtherLeaves: Number(allowedOtherLeaves) || 0,
        allowedLeavesPerMonth: Number(allowedLeavesPerMonth) || 0,
        carriedForwardLeaves: carried,
        remainingCL: remCl,
        remainingML: remMl,
        leaveBalanceYear: Number(leaveBalanceYear) || new Date().getFullYear(),
        leaveNotes: (leaveNotes || '').trim(),
      });

      toast({
        title: 'Leave Balances Updated! 🟢',
        description: `Successfully configured leave quotas (CL: ${clQuota}, ML: ${mlQuota}) for ${selectedEmployee?.name || 'Staff'}.`,
      });
      setOpen(false);
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'Update Failed', description: (err instanceof Error ? err.message : String(err)) });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveBulk = async () => {
    setIsSubmitting(true);
    try {
      const targetEmployees = bulkTarget === 'all'
        ? (employees || [])
        : (employees || []).filter(e => e.groupId === bulkTarget);

      if (targetEmployees.length === 0) {
        toast({ variant: 'destructive', title: 'No Staff Found', description: 'No staff members match the selected filter.' });
        return;
      }

      const clQuota = Number(bulkCL) || 12;
      const mlQuota = Number(bulkML) || 10;
      const monthlyLimit = Number(bulkMonthlyLimit) || 1;
      const quotaYear = Number(bulkYear) || new Date().getFullYear();

      if (db) {
        // Chunk into batches of 400 (Firestore limit is 500)
        const CHUNK_SIZE = 400;
        for (let i = 0; i < targetEmployees.length; i += CHUNK_SIZE) {
          const chunk = targetEmployees.slice(i, i + CHUNK_SIZE);
          const batch = writeBatch(db);

          for (const emp of chunk) {
            const carried = emp.carriedForwardLeaves ?? 0;
            const usedCl = emp.usedCL ?? 0;
            const usedMl = emp.usedML ?? 0;
            const remCl = Math.max(0, (clQuota + carried) - usedCl);
            const remMl = Math.max(0, mlQuota - usedMl);

            const ref = doc(db, 'employees', emp.id);
            batch.set(ref, {
              allowedCL: clQuota,
              allowedML: mlQuota,
              allowedLeavesPerMonth: monthlyLimit,
              leaveBalanceYear: quotaYear,
              remainingCL: remCl,
              remainingML: remMl,
              updatedAt: new Date().toISOString(),
            }, { merge: true });
          }

          await batch.commit();
        }
      } else {
        // Fallback if db instance is loading
        for (const emp of targetEmployees) {
          const carried = emp.carriedForwardLeaves ?? 0;
          const usedCl = emp.usedCL ?? 0;
          const usedMl = emp.usedML ?? 0;
          await updateEmployee(emp.id, {
            allowedCL: clQuota,
            allowedML: mlQuota,
            allowedLeavesPerMonth: monthlyLimit,
            leaveBalanceYear: quotaYear,
            remainingCL: Math.max(0, (clQuota + carried) - usedCl),
            remainingML: Math.max(0, mlQuota - usedMl),
          });
        }
      }

      toast({
        title: 'Bulk Quotas Applied Successfully! 🟢',
        description: `Updated leave quotas (CL: ${clQuota}, ML: ${mlQuota}) for ${targetEmployees.length} staff members.`,
      });
      setOpen(false);
    } catch (err: unknown) {
      console.error('[Bulk Leave Update Error]:', err);
      toast({ variant: 'destructive', title: 'Bulk Update Failed', description: (err instanceof Error ? err.message : String(err)) || 'Error executing batch update.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDownloadTemplate = () => {
    try {
      const headers = [
        'Sr. No.',
        'Staff ID',
        'Biometric ID',
        'Staff Name',
        'Department / Group',
        'Designation',
        'Allowed CL (Annual)',
        'Allowed ML (Annual)',
        'Allowed Other Leaves',
        'Monthly Limit (Per Month)',
        'Carried Forward Leaves',
        'Used CL',
        'Used ML',
        'Leave Balance Year',
        'Notes / Remarks'
      ];

      const sortedEmps = [...(employees || [])].sort((a, b) => (a.srNo || 9999) - (b.srNo || 9999));

      const rows = sortedEmps.map((emp, index) => {
        const groupName = employeeGroups.find(g => g.id === emp.groupId)?.name || 'General';
        return [
          emp.srNo || index + 1,
          emp.id,
          emp.biometricId || '',
          emp.name,
          groupName,
          emp.designation || '',
          emp.allowedCL ?? 12,
          emp.allowedML ?? 10,
          emp.allowedOtherLeaves ?? 0,
          emp.allowedLeavesPerMonth ?? 1,
          emp.carriedForwardLeaves ?? 0,
          emp.usedCL ?? 0,
          emp.usedML ?? 0,
          emp.leaveBalanceYear ?? new Date().getFullYear(),
          emp.leaveNotes || ''
        ];
      });

      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);

      ws['!cols'] = [
        { wch: 8 },
        { wch: 24 },
        { wch: 14 },
        { wch: 25 },
        { wch: 20 },
        { wch: 20 },
        { wch: 18 },
        { wch: 18 },
        { wch: 18 },
        { wch: 22 },
        { wch: 22 },
        { wch: 12 },
        { wch: 12 },
        { wch: 18 },
        { wch: 25 },
      ];

      XLSX.utils.book_append_sheet(wb, ws, 'Leave Balances');
      XLSX.writeFile(wb, `Staff_Leave_Balances_Template_${new Date().getFullYear()}.xlsx`);

      toast({
        title: 'Template Exported! 🟢',
        description: `Exported pre-filled leave template with all ${sortedEmps.length} staff records.`
      });
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Export Failed', description: (e instanceof Error ? e.message : String(e)) || 'Could not export template.' });
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportFileName(file.name);
    setIsParsingExcel(true);

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const bstr = evt.target?.result;
        const wb = XLSX.read(bstr, { type: 'binary' });
        const wsName = wb.SheetNames[0];
        const ws = wb.Sheets[wsName];
        const data = XLSX.utils.sheet_to_json<any>(ws, { header: 1 });

        if (!data || data.length < 2) {
          toast({ variant: 'destructive', title: 'Empty Sheet', description: 'The uploaded file contains no data rows.' });
          setIsParsingExcel(false);
          return;
        }

        const headerRow = (data[0] as any[]).map(h => String(h || '').trim().toLowerCase());
        
        const idIdx = headerRow.findIndex(h => h.includes('staff id') || h.includes('employee id') || h === 'id');
        const bioIdx = headerRow.findIndex(h => h.includes('biometric'));
        const srIdx = headerRow.findIndex(h => h.includes('sr.') || h.includes('sr no') || h.includes('sr_no') || h === 'sr');
        const nameIdx = headerRow.findIndex(h => h.includes('name') || h.includes('staff'));
        const clIdx = headerRow.findIndex(h => h.includes('cl') && (h.includes('allow') || h.includes('quota') || h.includes('annual')));
        const mlIdx = headerRow.findIndex(h => h.includes('ml') && (h.includes('allow') || h.includes('quota') || h.includes('annual')));
        const otherIdx = headerRow.findIndex(h => h.includes('other'));
        const monthlyIdx = headerRow.findIndex(h => h.includes('month'));
        const carriedIdx = headerRow.findIndex(h => h.includes('carried') || h.includes('forward'));
        const usedClIdx = headerRow.findIndex(h => h.includes('used cl') || (h.includes('used') && h.includes('cl')));
        const usedMlIdx = headerRow.findIndex(h => h.includes('used ml') || (h.includes('used') && h.includes('ml')));
        const yearIdx = headerRow.findIndex(h => h.includes('year'));
        const notesIdx = headerRow.findIndex(h => h.includes('note') || h.includes('remark'));

        const parsed: typeof parsedRows = [];

        for (let i = 1; i < data.length; i++) {
          const row = data[i] as any[];
          if (!row || row.length === 0 || row.every(cell => cell === undefined || cell === null || cell === '')) continue;

          const rowId = idIdx !== -1 ? String(row[idIdx] || '').trim() : '';
          const rowBio = bioIdx !== -1 ? String(row[bioIdx] || '').trim() : '';
          const rowSr = srIdx !== -1 ? Number(row[srIdx]) : undefined;
          const rowName = nameIdx !== -1 ? String(row[nameIdx] || '').trim() : '';

          let matchedEmp: Employee | undefined = undefined;
          if (rowId) {
            matchedEmp = employees.find(e => e.id === rowId);
          }
          if (!matchedEmp && rowBio) {
            matchedEmp = employees.find(e => e.biometricId && String(e.biometricId).trim() === rowBio);
          }
          if (!matchedEmp && rowSr !== undefined && !isNaN(rowSr)) {
            matchedEmp = employees.find(e => e.srNo === rowSr);
          }
          if (!matchedEmp && rowName) {
            matchedEmp = employees.find(e => e.name.trim().toLowerCase() === rowName.toLowerCase());
          }

          const targetId = matchedEmp ? matchedEmp.id : (rowId || `unmatched_${i}`);
          const targetName = matchedEmp ? matchedEmp.name : (rowName || `Row ${i}`);
          const dept = matchedEmp?.groupId ? (employeeGroups.find(g => g.id === matchedEmp?.groupId)?.name || 'General') : 'General';

          const cl = clIdx !== -1 && row[clIdx] !== undefined ? Number(row[clIdx]) : (matchedEmp?.allowedCL ?? 12);
          const ml = mlIdx !== -1 && row[mlIdx] !== undefined ? Number(row[mlIdx]) : (matchedEmp?.allowedML ?? 10);
          const other = otherIdx !== -1 && row[otherIdx] !== undefined ? Number(row[otherIdx]) : (matchedEmp?.allowedOtherLeaves ?? 0);
          const monthly = monthlyIdx !== -1 && row[monthlyIdx] !== undefined ? Number(row[monthlyIdx]) : (matchedEmp?.allowedLeavesPerMonth ?? 1);
          const carried = carriedIdx !== -1 && row[carriedIdx] !== undefined ? Number(row[carriedIdx]) : (matchedEmp?.carriedForwardLeaves ?? 0);
          const usedCl = usedClIdx !== -1 && row[usedClIdx] !== undefined ? Number(row[usedClIdx]) : (matchedEmp?.usedCL ?? 0);
          const usedMl = usedMlIdx !== -1 && row[usedMlIdx] !== undefined ? Number(row[usedMlIdx]) : (matchedEmp?.usedML ?? 0);
          const yr = yearIdx !== -1 && row[yearIdx] !== undefined ? Number(row[yearIdx]) : (matchedEmp?.leaveBalanceYear ?? new Date().getFullYear());
          const notes = notesIdx !== -1 && row[notesIdx] !== undefined ? String(row[notesIdx]).trim() : (matchedEmp?.leaveNotes || '');

          parsed.push({
            employeeId: targetId,
            srNo: matchedEmp?.srNo || rowSr || i,
            biometricId: matchedEmp?.biometricId || rowBio,
            name: targetName,
            department: dept,
            allowedCL: isNaN(cl) ? 12 : cl,
            allowedML: isNaN(ml) ? 10 : ml,
            allowedOtherLeaves: isNaN(other) ? 0 : other,
            allowedLeavesPerMonth: isNaN(monthly) ? 1 : monthly,
            carriedForwardLeaves: isNaN(carried) ? 0 : carried,
            usedCL: isNaN(usedCl) ? 0 : usedCl,
            usedML: isNaN(usedMl) ? 0 : usedMl,
            leaveBalanceYear: isNaN(yr) ? new Date().getFullYear() : yr,
            leaveNotes: notes,
            matched: !!matchedEmp
          });
        }

        setParsedRows(parsed);
        toast({
          title: 'Excel File Parsed',
          description: `Loaded ${parsed.length} records. Matched ${parsed.filter(p => p.matched).length} staff members.`
        });
      } catch (err: unknown) {
        toast({ variant: 'destructive', title: 'Parse Failed', description: (err instanceof Error ? err.message : String(err)) || 'Could not parse Excel spreadsheet.' });
      } finally {
        setIsParsingExcel(false);
      }
    };
    reader.readAsBinaryString(file);
  };

  const handleCommitImport = async () => {
    if (!parsedRows.length) {
      toast({ variant: 'destructive', title: 'No Data', description: 'Please upload an Excel spreadsheet first.' });
      return;
    }
    const matchedOnly = parsedRows.filter(r => r.matched);
    if (!matchedOnly.length) {
      toast({ variant: 'destructive', title: 'No Matched Staff', description: 'Could not match any rows to current employee records.' });
      return;
    }

    setIsSubmitting(true);
    try {
      if (db) {
        const CHUNK_SIZE = 400;
        for (let i = 0; i < matchedOnly.length; i += CHUNK_SIZE) {
          const chunk = matchedOnly.slice(i, i + CHUNK_SIZE);
          const batch = writeBatch(db);

          for (const row of chunk) {
            const remCl = Math.max(0, (row.allowedCL + row.carriedForwardLeaves) - row.usedCL);
            const remMl = Math.max(0, row.allowedML - row.usedML);

            const ref = doc(db, 'employees', row.employeeId);
            batch.set(ref, {
              allowedCL: row.allowedCL,
              allowedML: row.allowedML,
              allowedOtherLeaves: row.allowedOtherLeaves,
              allowedLeavesPerMonth: row.allowedLeavesPerMonth,
              carriedForwardLeaves: row.carriedForwardLeaves,
              usedCL: row.usedCL,
              usedML: row.usedML,
              remainingCL: remCl,
              remainingML: remMl,
              leaveBalanceYear: row.leaveBalanceYear,
              leaveNotes: row.leaveNotes || '',
              updatedAt: new Date().toISOString(),
            }, { merge: true });
          }

          await batch.commit();
        }
      } else {
        for (const row of matchedOnly) {
          const remCl = Math.max(0, (row.allowedCL + row.carriedForwardLeaves) - row.usedCL);
          const remMl = Math.max(0, row.allowedML - row.usedML);
          await updateEmployee(row.employeeId, {
            allowedCL: row.allowedCL,
            allowedML: row.allowedML,
            allowedOtherLeaves: row.allowedOtherLeaves,
            allowedLeavesPerMonth: row.allowedLeavesPerMonth,
            carriedForwardLeaves: row.carriedForwardLeaves,
            usedCL: row.usedCL,
            usedML: row.usedML,
            remainingCL: remCl,
            remainingML: remMl,
            leaveBalanceYear: row.leaveBalanceYear,
            leaveNotes: row.leaveNotes || '',
          });
        }
      }

      toast({
        title: 'Bulk Leave Import Successful! 🟢',
        description: `Updated leave quotas, balances & records for all ${matchedOnly.length} staff members at once.`,
      });
      setOpen(false);
      setParsedRows([]);
      setImportFileName('');
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'Batch Import Failed', description: (err instanceof Error ? err.message : String(err)) || 'Error committing leave batch.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const totalEffectiveCL = (Number(allowedCL) || 0) + (Number(carriedForwardLeaves) || 0);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {triggerButton || (
          <Button
            variant="outline"
            className="rounded-2xl font-black text-xs h-11 px-5 border-indigo-200 text-indigo-700 bg-indigo-50/60 hover:bg-indigo-100 shadow-sm gap-2"
          >
            <Sliders className="h-4 w-4 text-indigo-600" />
            Set Staff Leave Balances
          </Button>
        )}
      </DialogTrigger>

      <DialogContent className="max-w-4xl max-h-[92vh] overflow-y-auto rounded-[2.5rem] border-none shadow-2xl p-0 bg-white text-slate-900">
        <DialogHeader className="bg-gradient-to-r from-[#0b2545] via-[#081d37] to-[#0b2545] text-white p-6 md:p-8">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-2xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-400">
                <Sliders className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle className="text-xl font-black text-white uppercase tracking-tight">
                  Leave Quotas &amp; Balance Configuration
                </DialogTitle>
                <DialogDescription className="text-xs font-semibold text-slate-300">
                  Configure annual leave allowances, bulk import Excel balance sheets, and update staff quotas
                </DialogDescription>
              </div>
            </div>
            <Badge className="bg-amber-500 text-slate-950 font-black text-[9px] uppercase px-2.5 py-1 rounded-full border-none">
              HR Authority
            </Badge>
          </div>
        </DialogHeader>

        <div className="p-6 md:p-8 space-y-6">
          <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as any)} className="w-full">
            <TabsList className="grid grid-cols-3 p-1.5 h-12 bg-slate-100 dark:bg-slate-800 rounded-2xl">
              <TabsTrigger value="single" className="rounded-xl font-black text-xs uppercase tracking-wider data-[state=active]:bg-white data-[state=active]:shadow">
                Individual Staff
              </TabsTrigger>
              <TabsTrigger value="bulk" className="rounded-xl font-black text-xs uppercase tracking-wider data-[state=active]:bg-white data-[state=active]:shadow">
                Department Bulk
              </TabsTrigger>
              <TabsTrigger value="import" className="rounded-xl font-black text-xs uppercase tracking-wider data-[state=active]:bg-white data-[state=active]:shadow flex items-center gap-1.5">
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                Excel Import &amp; Template
              </TabsTrigger>
            </TabsList>

            {/* TAB 1: Individual Staff Configuration */}
            <TabsContent value="single" className="pt-4 space-y-5">
              <form onSubmit={handleSaveSingle} className="space-y-5">
                {/* Employee Selector */}
                <div className="space-y-1.5">
                  <Label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground ml-1">
                    Select Staff Member*
                  </Label>
                  <Select value={selectedEmpId} onValueChange={setSelectedEmpId}>
                    <SelectTrigger className="h-12 rounded-2xl bg-muted/40 border-slate-200 font-bold text-xs">
                      <SelectValue placeholder="Select Staff Member..." />
                    </SelectTrigger>
                    <SelectContent className="rounded-2xl max-h-64 shadow-2xl">
                      {employees.map((e) => (
                        <SelectItem key={e.id} value={e.id} className="font-bold text-xs">
                          {e.name} ({e.designation} • ID: {e.biometricId || e.id.slice(0, 6)})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Quota Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="p-4 rounded-2xl bg-green-50/70 border border-green-200/80 space-y-1.5">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-green-800">
                      Annual Casual Leave (CL)
                    </Label>
                    <Input
                      type="number"
                      min={0}
                      max={60}
                      value={allowedCL}
                      onChange={(e) => setAllowedCL(Number(e.target.value))}
                      className="h-10 rounded-xl bg-white border-green-300 font-mono font-black text-sm text-green-950"
                    />
                    <span className="text-[9px] text-green-700 font-bold block">Standard Institutional: 12 days</span>
                  </div>

                  <div className="p-4 rounded-2xl bg-blue-50/70 border border-blue-200/80 space-y-1.5">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-blue-800">
                      Annual Medical Leave (ML)
                    </Label>
                    <Input
                      type="number"
                      min={0}
                      max={60}
                      value={allowedML}
                      onChange={(e) => setAllowedML(Number(e.target.value))}
                      className="h-10 rounded-xl bg-white border-blue-300 font-mono font-black text-sm text-blue-950"
                    />
                    <span className="text-[9px] text-blue-700 font-bold block">Standard Institutional: 10 days</span>
                  </div>

                  <div className="p-4 rounded-2xl bg-purple-50/70 border border-purple-200/80 space-y-1.5">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-purple-800">
                      Carried Forward / Opening
                    </Label>
                    <Input
                      type="number"
                      min={0}
                      max={40}
                      value={carriedForwardLeaves}
                      onChange={(e) => setCarriedForwardLeaves(Number(e.target.value))}
                      className="h-10 rounded-xl bg-white border-purple-300 font-mono font-black text-sm text-purple-950"
                    />
                    <span className="text-[9px] text-purple-700 font-bold block">From Previous Academic Session</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground ml-1">
                      Monthly Allowed Paid Leaves (Threshold for Payroll LWP)
                    </Label>
                    <Input
                      type="number"
                      min={0}
                      max={10}
                      value={allowedLeavesPerMonth}
                      onChange={(e) => setAllowedLeavesPerMonth(Number(e.target.value))}
                      className="h-11 rounded-2xl bg-muted/40 border-slate-200 font-bold text-xs"
                    />
                    <p className="text-[9px] text-muted-foreground">Absences exceeding this monthly limit will trigger automatic Loss of Pay (LWP).</p>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground ml-1">
                      Effective Accounting Year
                    </Label>
                    <Input
                      type="number"
                      min={2020}
                      max={2035}
                      value={leaveBalanceYear}
                      onChange={(e) => setLeaveBalanceYear(Number(e.target.value))}
                      className="h-11 rounded-2xl bg-muted/40 border-slate-200 font-bold text-xs"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground ml-1">
                    Administrative Remarks / Sanction Reference
                  </Label>
                  <Textarea
                    placeholder="e.g. Approved as per Syndicate Resolution #14 / 2026 session"
                    value={leaveNotes}
                    onChange={(e) => setLeaveNotes(e.target.value)}
                    className="min-h-[70px] rounded-2xl bg-muted/40 border-slate-200 text-xs font-medium resize-none"
                  />
                </div>

                {/* Total Summary Banner */}
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                  <div className="space-y-0.5">
                    <p className="text-xs font-black uppercase text-slate-800">Total Effective Paid Casual Leaves (CL)</p>
                    <p className="text-[10px] text-muted-foreground">Base Allowance ({allowedCL}) + Carried Forward ({carriedForwardLeaves})</p>
                  </div>
                  <div className="text-2xl font-black font-mono text-primary">
                    {totalEffectiveCL} Days
                  </div>
                </div>

                <DialogFooter className="pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setOpen(false)}
                    className="rounded-2xl font-bold h-11 px-5"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={isSubmitting}
                    className="h-11 px-8 rounded-2xl font-black uppercase tracking-wider text-xs shadow-lg bg-[#0b2545] hover:bg-[#0b2545]/90 text-white gap-2"
                  >
                    {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                    Save Leave Balance
                  </Button>
                </DialogFooter>
              </form>
            </TabsContent>

            {/* TAB 2: Bulk Setup */}
            <TabsContent value="bulk" className="pt-4 space-y-5">
              <div className="p-4 rounded-2xl bg-blue-50/60 border border-blue-200 space-y-2">
                <div className="flex items-center gap-2 text-xs font-black uppercase text-blue-900">
                  <Users className="h-4 w-4 text-blue-700" />
                  Institutional Standard Quota Application
                </div>
                <p className="text-xs text-blue-800/80 leading-relaxed">
                  Quickly set uniform annual leave allowances across an entire department or for all active employees in 1-click.
                </p>
              </div>

              <div className="space-y-4">
                <div className="space-y-1.5">
                  <Label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground ml-1">
                    Target Department / Group*
                  </Label>
                  <Select value={bulkTarget} onValueChange={setBulkTarget}>
                    <SelectTrigger className="h-12 rounded-2xl bg-muted/40 border-slate-200 font-bold text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-2xl shadow-2xl">
                      <SelectItem value="all" className="font-bold text-xs">All Staff Members ({(employees || []).length} employees)</SelectItem>
                      {(employeeGroups || []).map((g) => (
                        <SelectItem key={g.id} value={g.id} className="font-bold text-xs">
                          {g.name} ({(employees || []).filter(e => e.groupId === g.id).length} staff)
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground ml-1">
                      Standard Annual CL
                    </Label>
                    <Input
                      type="number"
                      value={bulkCL}
                      onChange={(e) => setBulkCL(Number(e.target.value))}
                      className="h-11 rounded-2xl bg-muted/40 border-slate-200 font-bold text-xs"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground ml-1">
                      Standard Annual ML
                    </Label>
                    <Input
                      type="number"
                      value={bulkML}
                      onChange={(e) => setBulkML(Number(e.target.value))}
                      className="h-11 rounded-2xl bg-muted/40 border-slate-200 font-bold text-xs"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground ml-1">
                      Monthly Limit (LWP threshold)
                    </Label>
                    <Input
                      type="number"
                      value={bulkMonthlyLimit}
                      onChange={(e) => setBulkMonthlyLimit(Number(e.target.value))}
                      className="h-11 rounded-2xl bg-muted/40 border-slate-200 font-bold text-xs"
                    />
                  </div>
                </div>
              </div>

              <DialogFooter className="pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setOpen(false)}
                  className="rounded-2xl font-bold h-11 px-5"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  onClick={handleSaveBulk}
                  disabled={isSubmitting}
                  className="h-11 px-8 rounded-2xl font-black uppercase tracking-wider text-xs shadow-lg bg-blue-700 hover:bg-blue-800 text-white gap-2"
                >
                  {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                  Apply Standard Quotas
                </Button>
              </DialogFooter>
            </TabsContent>

            {/* TAB 3: Excel Import & Staff Template */}
            <TabsContent value="import" className="pt-4 space-y-6">
              <div className="bg-slate-50 dark:bg-slate-800/50 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 space-y-2">
                <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-black text-xs uppercase tracking-wider">
                  <Sparkles className="h-4 w-4" />
                  Bulk Quota Import &amp; Opening Balances
                </div>
                <p className="text-xs text-muted-foreground font-medium leading-relaxed">
                  Export the official spreadsheet pre-populated with every employee in your branch. Update the quotas (CL, ML, Carried Forward, Used) and upload the file to sync all staff balances in one click.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Step 1: Download Template */}
                <div className="border border-slate-200 dark:border-slate-800 rounded-3xl p-6 bg-white dark:bg-slate-900 space-y-4 shadow-xs">
                  <div className="flex items-center gap-3">
                    <div className="h-9 w-9 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center font-black text-xs">
                      1
                    </div>
                    <div>
                      <h4 className="text-sm font-black text-slate-900 dark:text-slate-100">Download Template</h4>
                      <p className="text-[11px] font-medium text-muted-foreground">Pre-filled with all {employees.length} active staff records</p>
                    </div>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Generates a formatted Excel sheet with Staff ID, Biometric ID, current CL/ML quotas, and carry-forward balances.
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleDownloadTemplate}
                    className="w-full h-11 rounded-2xl font-black text-xs gap-2 border-emerald-300 text-emerald-800 bg-emerald-50 hover:bg-emerald-100 shadow-xs"
                  >
                    <Download className="h-4 w-4 text-emerald-600" />
                    Download All-Staff Template (.xlsx)
                  </Button>
                </div>

                {/* Step 2: Upload Completed Spreadsheet */}
                <div className="border border-slate-200 dark:border-slate-800 rounded-3xl p-6 bg-white dark:bg-slate-900 space-y-4 shadow-xs">
                  <div className="flex items-center gap-3">
                    <div className="h-9 w-9 rounded-xl bg-blue-500/10 text-blue-600 flex items-center justify-center font-black text-xs">
                      2
                    </div>
                    <div>
                      <h4 className="text-sm font-black text-slate-900 dark:text-slate-100">Upload Completed File</h4>
                      <p className="text-[11px] font-medium text-muted-foreground">Accepts .xlsx or .xls spreadsheets</p>
                    </div>
                  </div>
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFileChange}
                    accept=".xlsx,.xls"
                    className="hidden"
                  />
                  <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                    {importFileName ? `Selected: ${importFileName}` : 'Choose your updated Excel file to preview and apply records.'}
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isParsingExcel}
                    className="w-full h-11 rounded-2xl font-black text-xs gap-2 border-blue-300 text-blue-800 bg-blue-50 hover:bg-blue-100 shadow-xs"
                  >
                    {isParsingExcel ? <Loader2 className="h-4 w-4 animate-spin" /> : <UploadCloud className="h-4 w-4 text-blue-600" />}
                    {importFileName ? 'Change Selected File' : 'Select Filled Excel File'}
                  </Button>
                </div>
              </div>

              {/* Parsed Preview Table */}
              {parsedRows.length > 0 && (
                <div className="space-y-4 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 bg-slate-50/50 dark:bg-slate-900/50">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <FileCheck2 className="h-5 w-5 text-emerald-600" />
                      <h4 className="text-sm font-black text-slate-900 dark:text-slate-100">Parsed Leave Quota Records</h4>
                      <Badge className="bg-emerald-600 text-white font-black text-[10px] ml-2">
                        {parsedRows.filter(p => p.matched).length} Matched
                      </Badge>
                      {parsedRows.some(p => !p.matched) && (
                        <Badge variant="destructive" className="font-black text-[10px]">
                          {parsedRows.filter(p => !p.matched).length} Unmatched
                        </Badge>
                      )}
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setParsedRows([]);
                        setImportFileName('');
                        if (fileInputRef.current) fileInputRef.current.value = '';
                      }}
                      className="text-xs font-bold text-muted-foreground hover:text-red-600 h-8"
                    >
                      Clear File
                    </Button>
                  </div>

                  <div className="max-h-72 overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-100 dark:bg-slate-900 text-[10px] font-black uppercase text-slate-700 dark:text-slate-300 sticky top-0 border-b">
                        <tr>
                          <th className="p-2.5">Sr.</th>
                          <th className="p-2.5">Staff Name</th>
                          <th className="p-2.5">Dept</th>
                          <th className="p-2.5 text-center">Annual CL</th>
                          <th className="p-2.5 text-center">Annual ML</th>
                          <th className="p-2.5 text-center">Carried</th>
                          <th className="p-2.5 text-center">Used CL</th>
                          <th className="p-2.5 text-center">Used ML</th>
                          <th className="p-2.5 text-center">Effective Balances</th>
                          <th className="p-2.5 text-center">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium">
                        {parsedRows.map((row, idx) => {
                          const netCl = Math.max(0, (row.allowedCL + row.carriedForwardLeaves) - row.usedCL);
                          const netMl = Math.max(0, row.allowedML - row.usedML);
                          return (
                            <tr key={idx} className={row.matched ? 'hover:bg-slate-50 dark:hover:bg-slate-900' : 'bg-red-50/50 dark:bg-red-950/20'}>
                              <td className="p-2.5 font-bold">{row.srNo || idx + 1}</td>
                              <td className="p-2.5 font-bold text-slate-900 dark:text-slate-100">{row.name}</td>
                              <td className="p-2.5 text-muted-foreground">{row.department}</td>
                              <td className="p-2.5 text-center font-bold text-emerald-700 dark:text-emerald-400">{row.allowedCL}</td>
                              <td className="p-2.5 text-center font-bold text-blue-700 dark:text-blue-400">{row.allowedML}</td>
                              <td className="p-2.5 text-center text-muted-foreground">{row.carriedForwardLeaves}</td>
                              <td className="p-2.5 text-center text-muted-foreground">{row.usedCL}</td>
                              <td className="p-2.5 text-center text-muted-foreground">{row.usedML}</td>
                              <td className="p-2.5 text-center">
                                <span className="font-bold text-emerald-600">CL: {netCl}</span>
                                <span className="mx-1 text-slate-300">|</span>
                                <span className="font-bold text-blue-600">ML: {netMl}</span>
                              </td>
                              <td className="p-2.5 text-center">
                                {row.matched ? (
                                  <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border-none font-bold text-[9px]">
                                    Matched
                                  </Badge>
                                ) : (
                                  <Badge variant="destructive" className="font-bold text-[9px]">
                                    Unmatched
                                  </Badge>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <DialogFooter className="pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setOpen(false)}
                      className="rounded-2xl font-bold h-11 px-5"
                    >
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      onClick={handleCommitImport}
                      disabled={isSubmitting || parsedRows.filter(p => p.matched).length === 0}
                      className="h-11 px-8 rounded-2xl font-black uppercase tracking-wider text-xs shadow-lg bg-emerald-600 hover:bg-emerald-700 text-white gap-2"
                    >
                      {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                      Commit &amp; Update All ({parsedRows.filter(p => p.matched).length}) Staff Balances
                    </Button>
                  </DialogFooter>
                </div>
              )}
            </TabsContent>
          </Tabs>
        </div>
      </DialogContent>
    </Dialog>
  );
}
