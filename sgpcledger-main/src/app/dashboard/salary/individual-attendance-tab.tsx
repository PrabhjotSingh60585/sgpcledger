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
    Link as LinkIcon
} from 'lucide-react';
import { format, getDaysInMonth } from 'date-fns';
import { useToast } from '@/hooks/use-toast';
import { doc, writeBatch } from 'firebase/firestore';
import { useFirestore } from '@/firebase/provider';
import { v4 as uuidv4 } from 'uuid';
import type { Salary, Employee, SalaryStructure, EarningComponent, DeductionComponent } from '@/lib/types';
import { Checkbox } from '@/components/ui/checkbox';
import { cn } from '@/lib/utils';
import { GroupEvidenceHub } from './full-review-tab';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';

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
    salaryId?: string;
    hasChanges?: boolean;
}

const calculateSalaryForEmployee = (
    employee: Employee,
    globalStructure: SalaryStructure | undefined,
    attendance: { totalDays: number; lwp: number; cl: number; ml: number; breakDays: number },
    allStructures: SalaryStructure[],
    isRoundingOn: boolean = true
  ): Partial<Salary> => {
    const totalDays = Math.max(0, Number(attendance.totalDays || 0));
    const lwp = Math.max(0, Number(attendance.lwp || 0));
    const breakDays = Math.max(0, Number(attendance.breakDays || 0));
    const roundValue = (num: number) => (isRoundingOn ? Math.round(num) : num);
    
    const payableDays = Math.max(0, totalDays - lwp - breakDays);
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
                tds: vanTds,
                net: vanPayable - vanTds
            });
        });

        if (totalTdsSum > 0) {
            deductions.push({ id: 'fleet-tds-sum', name: 'Fleet TDS (194C 1%)', value: totalTdsSum, calculationType: 'Fixed', isAttendanceBased: false, isCustom: true, isApplicable: true });
        }

        return {
            baseAmount: totalGross,
            basicSalary: totalGross,
            grossSalary: totalGross,
            netSalary: totalGross - totalTdsSum,
            payableDays,
            earnings: [],
            deductions,
            fleetBreakdown,
            tdsDeduction: totalTdsSum
        };
    }

    const baseAmount = Number(employee.amount || 0);
    let calculatedBasic = roundValue(prorate(baseAmount, true));
    if (employee.calculationSource === 'Daily Wage') {
        calculatedBasic = roundValue(baseAmount * payableDays);
    }
  
    if (!globalStructure) {
      return { baseAmount, basicSalary: calculatedBasic, grossSalary: calculatedBasic, netSalary: calculatedBasic, payableDays, earnings: [], deductions: [], epfDeduction: 0, esiDeduction: 0, employerEpf: 0, employerEsi: 0 };
    }
  
    let appliedEarningsSum = 0;
    const calculatedEarnings: EarningComponent[] = [];

    (globalStructure.earnings || []).forEach((earning) => {
      let earningAmount = earning.calculationType === 'Percentage' ? baseAmount * (earning.value / 100) : earning.value;
      const proratedAmount = roundValue(prorate(earningAmount, earning.isAttendanceBased));
      if (!['employer epf', 'employer esi', 'basic salary'].includes(earning.name.toLowerCase())) {
        appliedEarningsSum += proratedAmount;
        calculatedEarnings.push({ ...earning, value: proratedAmount, calculationType: 'Fixed' });
      }
    });
  
    let employerEpf = 0;
    const employerEpfEarning = (globalStructure.earnings || []).find(e => e.name.toLowerCase() === 'employer epf');
    if (employerEpfEarning) {
        const epfBase = Math.min(calculatedBasic, 15000);
        let epfAmount = calculatedBasic > 0 ? (calculatedBasic >= 15000 ? 1800 : epfBase * ((Number(employerEpfEarning.value) || 12) / 100)) : 0;
        employerEpf = roundValue(epfAmount);
        calculatedEarnings.push({ ...employerEpfEarning, name: 'Employer EPF', value: employerEpf, calculationType: 'Fixed' });
    }
  
    let employerEsi = 0;
    const employerEsiEarning = (globalStructure.earnings || []).find(e => e.name.toLowerCase() === 'employer esi');
    if (employerEsiEarning && calculatedBasic <= 21000) {
        const esiRate = (Number(employerEsiEarning.value) || 4) / 100;
        let esiAmount = employerEsiEarning.calculationType === 'Percentage' ? (calculatedBasic * esiRate) : Number(employerEsiEarning.value);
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
      if (nameLower === 'epf') {
            deductionAmount = employerEpf > 0 ? roundValue(employerEpf * 2) : (calculatedBasic > 0 ? (calculatedBasic >= 15000 ? 3600 : roundValue(Math.min(calculatedBasic, 15000) * 0.24)) : 0);
            epfD = deductionAmount;
      }
      else if (nameLower === 'esi') {
          if (calculatedBasic <= 21000) {
            deductionAmount = roundValue(calculatedBasic * 0.04);
          }
      }
      else {
        const val = deduction.calculationType === 'Percentage' ? calculatedBasic * (Number(deduction.value) / 100) : Number(deduction.value);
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
        employerEpf, employerEsi, epfDeduction: epfD
    };
  };

function LinkEmployeeDialog({ biometricId, nameFromFile }: { biometricId: string; nameFromFile: string }) {
    const { employees, updateEmployee } = useData();
    const [open, setOpen] = React.useState(false);
    const { toast } = useToast();
    const [search, setSearch] = React.useState('');
  
    const matchingEmployees = React.useMemo(() => {
        if (!open) return [];
        const q = search.toLowerCase() || nameFromFile.toLowerCase();
        return employees.filter(emp => emp.name.toLowerCase().includes(q) || (emp.srNo && String(emp.srNo).includes(q)));
    }, [open, search, nameFromFile, employees]);
  
    const handleLink = async (employeeId: string) => {
      try {
          await updateEmployee(employeeId, { biometricId });
          toast({ title: "Success", description: `Machine ID ${biometricId} mapped to staff member.`});
          setOpen(false);
      } catch (e) { toast({ variant: 'destructive', title: 'Error' }); }
    };
  
    return (
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <button type="button" className="h-8 rounded-xl font-black text-[10px] uppercase gap-2 border border-primary/20 text-primary hover:bg-primary/5 flex items-center px-4">
            <LinkIcon className="mr-1.5 h-3 w-3" /> Link Identity
          </button>
        </DialogTrigger>
        <DialogContent className="rounded-[2.5rem] border-none shadow-2xl max-w-md text-slate-900">
          <DialogHeader>
            <DialogTitle className="text-xl font-black">Identity Mapping</DialogTitle>
            <DialogDescription className="font-medium">Mapping machine record <b>'{nameFromFile}'</b> (ID: {biometricId})</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Input placeholder="Search staff by name or SR..." value={search} onChange={e => setSearch(e.target.value)} className="h-11 rounded-2xl bg-muted/50 border-none font-bold shadow-inner" />
            <ScrollArea className="h-80 pr-2">
                <div className="space-y-3">
                    {matchingEmployees.length > 0 ? (
                    matchingEmployees.map(emp => (
                        <div key={emp.id} className="flex justify-between items-center p-4 bg-muted/20 border-2 border-dashed rounded-2xl hover:bg-primary/5 transition-colors">
                        <div>
                            <p className="font-black text-sm uppercase tracking-tight">{emp.name}</p>
                            <p className="text-[10px] uppercase font-black text-muted-foreground/60">{emp.srNo} • {emp.designation}</p>
                        </div>
                        <Button size="sm" className="rounded-xl font-black text-[10px] uppercase h-8 shadow-md" onClick={() => handleLink(emp.id)}>Link</Button>
                        </div>
                    ))
                    ) : <div className="py-10 text-center opacity-40"><FileSearch className="h-8 w-8 mx-auto mb-2" /><p className="text-xs font-black uppercase">No staff found</p></div>}
                </div>
            </ScrollArea>
          </div>
        </DialogContent>
      </Dialog>
    );
}

export default function IndividualAttendanceTab() {
  const { employees, salaries, currentUser: user, employeeGroups, salaryStructures, currentUserProfile, getGroupName, currentUserRole } = useData();
  const db = useFirestore();
  const { toast } = useToast();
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

  const handleSaveSelected = async (targetStatus: 'draft' | 'approved' = 'draft') => {
    if (!db || !user || !currentUserProfile || selectedIds.size === 0) return;
    setIsSaving(true);
    const batch = writeBatch(db);
    const branchId = currentUserProfile.branchId || user.uid;
    
    let processedCount = 0;
    attendanceData.filter(r => selectedIds.has(r.employeeId)).forEach(rowData => {
        const employee = (employees || []).find(e => e.id === rowData.employeeId);
        if (!employee) return;
        
        const structure = salaryStructures.find(s => s.id === employee.salaryStructureId);
        const calculated = calculateSalaryForEmployee(employee, structure, { totalDays: totalDaysInMonth, cl: rowData.cl, ml: rowData.ml, lwp: rowData.lwp, breakDays: rowData.breakDays }, salaryStructures);
        
        const updateData: Partial<Salary> = { 
            cl: rowData.cl, 
            ml: rowData.ml, 
            lwp: rowData.lwp, 
            breakDays: rowData.breakDays, 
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
        toast({ title: 'Success', description: `Audit recorded for ${processedCount} records as ${targetStatus}.` }); 
        isEditingRef.current = false;
        setSelectedIds(new Set()); 
    } catch (e) { 
        toast({ variant: 'destructive', title: 'Error', description: 'Failed to record entries.' }); 
    } finally { 
        setIsSaving(false); 
    }
  };

  return (
    <Card className="rounded-[2rem] border-none shadow-xl text-slate-900">
      <CardHeader className="bg-primary/5 border-b py-8 px-10 flex flex-row items-center justify-between flex-wrap gap-6 text-slate-900">
        <div>
            <CardTitle className="text-2xl font-black tracking-tight text-slate-900">Attendance Audit Matrix</CardTitle>
            <CardDescription className="font-medium text-sm text-slate-600">Initialize drafts for all staff or individual departments.</CardDescription>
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
                    Record Drafts ({selectedIds.size})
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
            <Label className="text-[10px) font-black uppercase text-muted-foreground ml-1">Universal Filter</Label>
            <div className='relative'>
                <Search className='absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground' />
                <Input placeholder="Search staff..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="h-11 pl-10 rounded-2xl bg-muted/50 border-none font-bold shadow-inner" />
            </div>
          </div>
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
                        <TableHead className="text-center text-[10px] font-black uppercase tracking-widest text-primary">Payable Days</TableHead>
                        <TableHead className="text-right pr-10 text-[10px] font-black uppercase tracking-widest text-slate-600">Audit Status</TableHead>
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
                                <TableCell className="text-center">
                                    <Badge variant="outline" className="h-9 w-20 flex items-center justify-center rounded-xl font-black text-lg bg-primary/5 border-primary/20 text-primary shadow-inner">
                                        {payable}
                                    </Badge>
                                </TableCell>
                                <TableCell className="text-right pr-10">
                                    {hasSalary ? (
                                        <Badge className="bg-green-600 text-white font-black text-[9px] uppercase h-6 px-3 shadow-md border-none tracking-widest animate-in zoom-in">Audit Logged</Badge>
                                    ) : (
                                        <Badge variant="outline" className="text-[9px] font-black uppercase opacity-20 border-dashed h-6 px-3">Pending Init</Badge>
                                    )}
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
