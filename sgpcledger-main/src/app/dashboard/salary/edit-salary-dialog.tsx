'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Edit, Save, Loader2, CalendarDays, Upload, Camera, Trash2, X, Calculator, PlusCircle, TrendingUp, TrendingDown, SeparatorVertical, Lock, ShieldCheck } from 'lucide-react';
import type { Salary, EarningComponent, DeductionComponent, Employee } from '@/lib/types';
import { checkEmployeeIncrementEligibility } from '@/lib/salary-increment-policy';
import { Badge } from '@/components/ui/badge';
import Image from 'next/image';
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { v4 as uuidv4 } from 'uuid';
import { Separator } from '@/components/ui/separator';
import { doc, updateDoc } from 'firebase/firestore';
import { useFirestore } from '@/firebase';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'decimal',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const earningComponentSchema = z.object({
  id: z.string(),
  name: z.string().min(1),
  isCustom: z.boolean(),
  calculationType: z.enum(['Fixed', 'Percentage']),
  value: z.coerce.number().default(0),
  isAttendanceBased: z.boolean().default(false),
  isApplicable: z.boolean().default(true),
});

const deductionComponentSchema = z.object({
  id: z.string(),
  name: z.string().min(1),
  isCustom: z.boolean(),
  calculationType: z.enum(['Fixed', 'Percentage']),
  value: z.coerce.number().default(0),
  isAttendanceBased: z.boolean().default(false),
  isApplicable: z.boolean().default(true),
});

const salaryFormSchema = z.object({
  totalDays: z.coerce.number().min(28).max(31),
  cl: z.coerce.number().min(0).default(0),
  ml: z.coerce.number().min(0).default(0),
  lwp: z.coerce.number().min(0).default(0),
  breakDays: z.coerce.number().min(0).default(0),
  baseAmount: z.coerce.number().min(0),
  earnings: z.array(earningComponentSchema),
  deductions: z.array(deductionComponentSchema),
  description: z.string().optional(),
  showDescriptionOnSalaryBill: z.boolean().default(false).optional(),
  showDescriptionOnAttendanceSheet: z.boolean().default(false).optional(),
  salaryAdjustment: z.object({
    type: z.enum(['increase', 'decrease']).default('increase'),
    percentage: z.coerce.number().min(0).max(100).default(0),
    amount: z.coerce.number().min(0).default(0),
  }).optional(),
});

type FormValues = z.infer<typeof salaryFormSchema>;

export function EditSalaryDialog({ salary, trigger }: { salary: Salary, trigger?: React.ReactNode }) {
  const { updateSalaryStatus, employees, salaryStructures, currentUserRole } = useData();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [isProcessing, setIsProcessing] = React.useState(false);
  const [isManualEdit, setIsManualEdit] = React.useState(false);
  const [isRoundingOn, setIsRoundingOn] = React.useState(true);
  const [boxSize, setBoxSize] = React.useState<'compact' | 'standard' | 'spacious' | 'large'>('standard');
  const [showAdjustment, setShowAdjustment] = React.useState(false);
  const isAdmin = currentUserRole === 'admin';

  const employee = employees.find(e => e.id === salary.employeeId);
  const employeeStructure = React.useMemo(() => {
    return salaryStructures?.find(s => s.id === employee?.salaryStructureId);
  }, [salaryStructures, employee?.salaryStructureId]);

  const incrementEligibility = React.useMemo(() => {
    return checkEmployeeIncrementEligibility(employee, employeeStructure);
  }, [employee, employeeStructure]);

  const form = useForm<FormValues>({
    resolver: zodResolver(salaryFormSchema),
    defaultValues: {},
  });

  const { watch, setValue, control } = form;
  const watchedValues = watch();
  const roundValue = React.useCallback((num: number) => isRoundingOn ? Math.round(num) : num, [isRoundingOn]);

  React.useEffect(() => {
    if (open && employee && salary) {
        const hasAdj = ((salary.salaryAdjustment?.percentage || 0) > 0 || (salary.salaryAdjustment?.amount || 0) > 0) && incrementEligibility.isEligible;
        setShowAdjustment(hasAdj);

        form.reset({
            totalDays: salary.totalDays,
            cl: salary.cl,
            ml: salary.ml,
            lwp: salary.lwp,
            breakDays: salary.breakDays || 0,
            baseAmount: salary.baseAmount,
            earnings: (salary.earnings || []).map(e => ({ ...e, calculationType: 'Fixed' as const })),
            deductions: (salary.deductions || []).map(d => ({ ...d, calculationType: 'Fixed' as const })),
            description: salary.description || '',
            showDescriptionOnSalaryBill: salary.showDescriptionOnSalaryBill || false,
            showDescriptionOnAttendanceSheet: salary.showDescriptionOnAttendanceSheet || false,
            salaryAdjustment: salary.salaryAdjustment || { type: 'increase', percentage: 0, amount: 0 },
        });
    }
  }, [open, salary, employee, form, incrementEligibility.isEligible]);

  const { fields: earningsFields, append: earningsAppend, remove: earningsRemove } = useFieldArray({ control, name: "earnings" });
  const { fields: deductionsFields, append: deductionsAppend, remove: deductionsRemove } = useFieldArray({ control, name: "deductions" });

  const calculatedTotals = React.useMemo(() => {
    const { totalDays, lwp, breakDays, baseAmount, earnings, deductions, salaryAdjustment } = watchedValues;
    if (!employee || baseAmount === undefined) {
      return { grossSalary: 0, totalDeductions: 0, netSalary: 0, payableDays: 0, calculatedEarnings: [], calculatedDeductions: [], basicSalary: 0, totalEarnings: 0, effectiveBaseAmount: 0, fleetBreakdown: [] };
    }

    const payableDays = Math.max(0, (Number(totalDays) || 0) - (Number(lwp) || 0) - (Number(breakDays) || 0));
    const prorate = (amount: number, isProrated: boolean) => isProrated && totalDays > 0 ? (amount / totalDays) * payableDays : amount;

    // --- MANUAL MODE PRECISION ---
    if (isManualEdit) {
        const manualProratedBasic = roundValue(baseAmount || 0);
        const earningsTotal = (earnings || []).filter(e => e.isApplicable).reduce((sum, e) => sum + roundValue(Number(e.value) || 0), 0);
        const deductionsTotal = (deductions || []).filter(d => d.isApplicable).reduce((sum, d) => sum + roundValue(Number(d.value) || 0), 0);
        const grossVal = manualProratedBasic + earningsTotal;

        const manualEpf = (deductions || []).find(d => d.name.toLowerCase() === 'epf')?.value || 0;
        const manualAdminCharge = roundValue(Number(manualEpf) / 24);

        return { 
          grossSalary: roundValue(grossVal), 
          totalDeductions: roundValue(deductionsTotal), 
          netSalary: roundValue(grossVal - deductionsTotal), 
          payableDays, 
          calculatedEarnings: (earnings || []).map(e => ({ name: e.name, value: roundValue(Number(e.value) || 0) })), 
          calculatedDeductions: (deductions || []).map(d => ({ name: d.name, value: roundValue(Number(d.value) || 0) })), 
          basicSalary: manualProratedBasic, 
          totalEarnings: roundValue(grossVal), 
          adminCharge: manualAdminCharge, 
          effectiveBaseAmount: Number(baseAmount), 
          fleetBreakdown: salary.fleetBreakdown || [] 
        };
    }

    // --- STANDARD LOGIC ---
    let effectiveBaseAmount = Number(baseAmount) || 0;
    if (showAdjustment && incrementEligibility.isEligible && salaryAdjustment && !isManualEdit) {
        const adjAmount = Number(salaryAdjustment.amount) || 0;
        const adjPercent = Number(salaryAdjustment.percentage) || 0;
        if (salaryAdjustment.type === 'increase') {
            effectiveBaseAmount += adjAmount;
            effectiveBaseAmount += (Number(baseAmount) * adjPercent / 100);
        } else {
            effectiveBaseAmount -= adjAmount;
            effectiveBaseAmount -= (Number(baseAmount) * adjPercent / 100);
        }
    }

    let calculatedBasic = roundValue(prorate(effectiveBaseAmount, true));
    if (employee.calculationSource === 'Daily Wage') {
        calculatedBasic = roundValue(effectiveBaseAmount * payableDays);
    }
    
    let calculatedEarnings: {name: string, value: number}[] = [];
    let appliedEarningsSum = 0;
    (earnings || []).forEach(e => {
        if (!e.isApplicable) return;
        let earningAmount = roundValue(prorate(e.calculationType === 'Percentage' ? (effectiveBaseAmount * e.value / 100) : e.value, e.isAttendanceBased));
        const rounded = roundValue(earningAmount);
        if (e.name.toLowerCase() !== 'basic salary') {
             if (!['employer epf', 'employer esi'].includes(e.name.toLowerCase())) appliedEarningsSum += rounded;
             calculatedEarnings.push({ name: e.name, value: rounded });
        }
    });

    let employerEpf = 0;
    const employerEpfEarning = (earnings || []).find(e => e.name.toLowerCase() === 'employer epf');
    if(employerEpfEarning?.isApplicable) {
        const epfBase = Math.min(calculatedBasic, 15000);
        employerEpf = calculatedBasic > 0 ? (calculatedBasic >= 15000 ? 1800 : roundValue(epfBase * ((Number(employerEpfEarning.value) || 12) / 100))) : 0;
        const existing = calculatedEarnings.find(e => e.name.toLowerCase() === 'employer epf');
        if (existing) existing.value = employerEpf;
        else calculatedEarnings.push({ name: 'Employer EPF', value: employerEpf });
    }
    
    const employerEsiEarning = (earnings || []).find(e => e.name.toLowerCase() === 'employer esi');
    let employerEsi = 0;
    if (employerEsiEarning?.isApplicable && calculatedBasic <= 21000) {
      const esiRate = (Number(employerEsiEarning.value) || 4) / 100;
      employerEsi = roundValue(employerEsiEarning.calculationType === 'Percentage' ? (calculatedBasic * esiRate) : employerEsiEarning.value);
      const existing = calculatedEarnings.find(e => e.name.toLowerCase() === 'employer esi');
      if (existing) existing.value = employerEsi;
      else calculatedEarnings.push({ name: 'Employer ESI', value: employerEsi });
    }

    const totalEarningsVal = roundValue(calculatedBasic + appliedEarningsSum + employerEpf + employerEsi);
    let calculatedDeductions: {name: string, value: number}[] = [];
    (deductions || []).forEach(d => {
        if (!d.isApplicable) return;
        let amount = (d.name.toLowerCase() === 'epf' 
            ? (employerEpf > 0 ? roundValue(employerEpf * 2) : (calculatedBasic > 0 ? (calculatedBasic >= 15000 ? 3600 : roundValue(Math.min(calculatedBasic, 15000) * 0.24)) : 0))
            : d.name.toLowerCase() === 'esi' 
                ? (calculatedBasic <= 21000 ? roundValue(calculatedBasic * 0.04) : 0) 
                : roundValue(d.calculationType === 'Percentage' ? (calculatedBasic * d.value / 100) : d.value));
        if (amount > 0) calculatedDeductions.push({ name: d.name, value: roundValue(amount) });
    });
    
    const totalDeductionsVal = roundValue(calculatedDeductions.reduce((sum, d) => sum + d.value, 0));
    const epfDed = calculatedDeductions.find(d => d.name.toLowerCase() === 'epf')?.value || 0;
    const adminCharge = roundValue(Number(epfDed) / 24);
    return { grossSalary: totalEarningsVal, totalDeductions: totalDeductionsVal, netSalary: roundValue(totalEarningsVal - totalDeductionsVal), payableDays, calculatedEarnings, calculatedDeductions, totalEarnings: totalEarningsVal, basicSalary: calculatedBasic, adminCharge, effectiveBaseAmount: roundValue(effectiveBaseAmount), fleetBreakdown: salary.fleetBreakdown || [] };
  }, [watchedValues, employee, isRoundingOn, isManualEdit, roundValue, salaryStructures, showAdjustment]);

  const handleManualEditToggle = (checked: boolean) => {
    if (checked) {
        const totals = calculatedTotals;
        setValue('earnings', (totals.calculatedEarnings || []).map(e => ({ id: uuidv4(), name: e.name, isCustom: false, calculationType: 'Fixed' as const, value: e.value, isAttendanceBased: false, isApplicable: true })));
        setValue('deductions', (totals.calculatedDeductions || []).map(d => ({ id: uuidv4(), name: d.name, isCustom: false, calculationType: 'Fixed' as const, value: d.value, isAttendanceBased: false, isApplicable: true })));
        setValue('baseAmount', roundValue(totals.effectiveBaseAmount));
    } else if (employee) {
        form.setValue('baseAmount', employee.amount);
        const structure = salaryStructures.find(s => s.id === employee.salaryStructureId);
        setValue('earnings', (structure?.earnings || []).map(e => ({...e, isApplicable: true})));
        setValue('deductions', (structure?.deductions || []).map(d => ({...d, isApplicable: true})));
    }
    setIsManualEdit(checked);
  };

  async function handleSave(data: FormValues, newStatus?: 'draft' | 'approved') {
    if (!firestore || !employee) return;
    setIsProcessing(true);
    try {
      const totals = calculatedTotals;
      const isEligibleForIncrements = incrementEligibility.isEligible;
      const updates: Partial<Salary> = {
        totalDays: data.totalDays, cl: data.cl, ml: data.ml, lwp: data.lwp, breakDays: data.breakDays,
        baseAmount: data.baseAmount, basicSalary: totals.basicSalary, grossSalary: totals.totalEarnings, netSalary: totals.netSalary, payableDays: totals.payableDays,
        adminCharge: totals.adminCharge || 0,
        description: data.description ?? '', showDescriptionOnSalaryBill: data.showDescriptionOnSalaryBill ?? false, showDescriptionOnAttendanceSheet: data.showDescriptionOnAttendanceSheet ?? false,
        earnings: data.earnings as any, deductions: data.deductions as any, salaryAdjustment: (showAdjustment && isEligibleForIncrements) ? data.salaryAdjustment : null,
        tdsDeduction: totals.totalDeductions,
        fleetBreakdown: salary.fleetBreakdown || totals.fleetBreakdown || [],
      };
      await updateDoc(doc(firestore, 'salaries', salary.id), updates);
      if (newStatus && newStatus !== salary.status) await updateSalaryStatus(salary.id, newStatus as any);
      toast({ title: 'Success', description: 'Salary updated.' });
      setOpen(false);
    } catch (error: any) { toast({ variant: 'destructive', title: 'Error', description: error.message }); } finally { setIsProcessing(false); }
  }

  return (
    <Dialog open={open} onOpenChange={(val) => { setOpen(val); if (!val) setIsManualEdit(false); }}>
      <DialogTrigger asChild>
        {trigger || <Button variant="outline" size="icon" className="h-8 w-8 rounded-xl border-primary/20 text-primary hover:bg-primary/5">
          <Edit className="h-4 w-4" />
        </Button>}
      </DialogTrigger>
      <DialogContent className="sm:max-w-4xl max-h-[90vh] overflow-y-auto rounded-[2rem] border-none shadow-2xl p-0">
        <DialogHeader className="p-8 pb-4 bg-primary/5">
          <DialogTitle className="text-2xl font-black">Audit Correction: {employee?.name}</DialogTitle>
          <DialogDescription className="font-medium">Adjust salary parameters for the audit review period.</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form className="p-8 pt-4 space-y-8 text-slate-900">
            <div className='grid grid-cols-1 lg:grid-cols-3 gap-8'>
                 <div className='lg:col-span-2 space-y-8'>
                    <Card className="rounded-[2rem] border-none shadow-lg overflow-hidden text-slate-900">
                        <CardHeader className="bg-muted/20 py-4"><CardTitle className='text-sm font-black uppercase tracking-widest'>Attendance Audit</CardTitle></CardHeader>
                        <CardContent className="p-6 grid grid-cols-2 sm:grid-cols-6 gap-4">
                            <FormField control={form.control} name="totalDays" render={({ field }) => ( <FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground">Total Days</FormLabel><FormControl><Input type="number" {...field} className="h-10 rounded-xl bg-muted/50 border-none font-bold text-slate-900 shadow-inner" /></FormControl></FormItem>)} />
                            <FormField control={form.control} name="cl" render={({ field }) => ( <FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground">CL</FormLabel><FormControl><Input type="number" step="0.5" {...field} className="h-10 rounded-xl bg-muted/50 border-none font-bold text-slate-900 shadow-inner" /></FormControl></FormItem>)} />
                            <FormField control={form.control} name="ml" render={({ field }) => ( <FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground">ML</FormLabel><FormControl><Input type="number" step="0.5" {...field} className="h-10 rounded-xl bg-muted/50 border-none font-bold text-slate-900 shadow-inner" /></FormControl></FormItem>)} />
                            <FormField control={form.control} name="lwp" render={({ field }) => ( <FormItem><FormLabel className="text-[10px] font-black uppercase text-destructive/70">LWP</FormLabel><FormControl><Input type="number" step="0.5" {...field} className="h-10 rounded-xl bg-red-50 border-none font-bold text-red-600 shadow-inner" /></FormControl></FormItem>)} />
                            <FormField control={form.control} name="breakDays" render={({ field }) => ( <FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground">Break</FormLabel><FormControl><Input type="number" step="0.5" {...field} className="h-10 rounded-xl bg-muted/50 border-none font-bold text-slate-900 shadow-inner" /></FormControl></FormItem>)} />
                            <div className="space-y-2">
                                <Label className="text-[10px] font-black uppercase text-primary">Payable</Label>
                                <div className="h-10 flex items-center justify-center rounded-xl bg-primary/10 text-primary font-black text-xl shadow-inner">{calculatedTotals.payableDays}</div>
                            </div>
                        </CardContent>
                    </Card>

                    <Card className="rounded-[2.5rem] border-none shadow-xl overflow-hidden text-slate-900">
                        <CardHeader className="bg-amber-50 border-b py-6 text-slate-900">
                            <div className='flex items-center justify-between flex-wrap gap-2'>
                                <div className="flex items-center gap-2 flex-wrap">
                                    <CardTitle className="text-xl font-black text-amber-900 flex items-center gap-2">
                                        <TrendingUp className="h-5 w-5" />
                                        Fiscal Adjustment
                                    </CardTitle>
                                    {employee && (
                                        incrementEligibility.isEligible ? (
                                            <Badge variant="outline" className="text-[10px] bg-emerald-50 text-emerald-700 border-emerald-300 font-bold gap-1">
                                                <ShieldCheck className="h-3 w-3 text-emerald-600" />
                                                Eligible ({incrementEligibility.contractType})
                                            </Badge>
                                        ) : (
                                            <Badge variant="outline" className="text-[10px] bg-amber-100/80 text-amber-900 border-amber-300 font-bold gap-1">
                                                <Lock className="h-3 w-3 text-amber-700" />
                                                Restricted ({incrementEligibility.contractType})
                                            </Badge>
                                        )
                                    )}
                                </div>
                                <div className="flex items-center gap-2">
                                    {incrementEligibility.isEligible ? (
                                        <Button type="button" variant="outline" size="sm" className={cn("h-7 rounded-xl font-black text-[9px] uppercase px-3", showAdjustment ? "bg-amber-500 text-white border-amber-500" : "border-amber-200 text-amber-600")} onClick={() => setShowAdjustment(!showAdjustment)}>
                                            {showAdjustment ? 'Discard' : 'Apply Adjustment'}
                                        </Button>
                                    ) : (
                                        <Button type="button" variant="outline" size="sm" disabled className="h-7 rounded-xl font-black text-[9px] uppercase px-3 opacity-60 cursor-not-allowed bg-muted/40 text-muted-foreground">
                                            <Lock className="h-3 w-3 mr-1" /> Ineligible
                                        </Button>
                                    )}
                                </div>
                            </div>
                        </CardHeader>
                        {!incrementEligibility.isEligible && employee && (
                            <CardContent className="p-6 bg-amber-50/30">
                                <div className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-amber-100/60 border border-amber-200/80 text-amber-900 text-xs">
                                    <Lock className="h-4 w-4 text-amber-700 mt-0.5 shrink-0" />
                                    <div className="space-y-0.5">
                                        <p className="font-bold">Increments Ineligible</p>
                                        <p className="text-[11px] text-amber-800 leading-relaxed">
                                            Staff member on <strong>{incrementEligibility.contractType}</strong> contract is not eligible for salary increments under <strong>{employeeStructure?.name || 'Institutional'}</strong> structure policy.
                                        </p>
                                    </div>
                                </div>
                            </CardContent>
                        )}
                        {showAdjustment && incrementEligibility.isEligible && (
                            <CardContent className="p-8">
                                <div className="flex flex-col gap-6">
                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                                        <FormField control={form.control} name="salaryAdjustment.type" render={({ field }) => (
                                            <FormItem>
                                                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground">Nature</FormLabel>
                                                <Select onValueChange={field.onChange} value={field.value}>
                                                    <FormControl><SelectTrigger className="h-11 rounded-2xl bg-white border-none shadow-sm font-bold text-slate-900"><SelectValue /></SelectTrigger></FormControl>
                                                    <SelectContent className="rounded-2xl shadow-2xl">
                                                        <SelectItem value="increase" className="font-bold text-green-600">Increment (+)</SelectItem>
                                                        <SelectItem value="decrease" className="font-bold text-red-600">Decrement (-)</SelectItem>
                                                    </SelectContent>
                                                </Select>
                                            </FormItem>
                                        )} />
                                        <FormField control={form.control} name="salaryAdjustment.percentage" render={({ field }) => (
                                            <FormItem>
                                                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground">Percent (%)</FormLabel>
                                                <FormControl><Input type="number" step="0.1" {...field} className="h-11 rounded-2xl bg-white border-none shadow-sm font-black text-lg text-slate-900" /></FormControl>
                                            </FormItem>
                                        )} />
                                        <FormField control={form.control} name="salaryAdjustment.amount" render={({ field }) => (
                                            <FormItem>
                                                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground">Fixed (INR)</FormLabel>
                                                <FormControl><Input type="number" {...field} className="h-11 rounded-2xl bg-white border-none shadow-sm font-black text-lg text-slate-900" /></FormControl>
                                            </FormItem>
                                        )} />
                                    </div>
                                    <div className="p-4 rounded-2xl bg-amber-900 text-white shadow-inner text-center">
                                        <Label className="text-[10px] font-black uppercase text-white/40 tracking-[0.2em]">Effective Revised Base</Label>
                                        <div className="text-2xl font-black tracking-tighter">{currencyFormatter.format(calculatedTotals.effectiveBaseAmount)}</div>
                                    </div>
                                </div>
                            </CardContent>
                        )}
                    </Card>
                </div>

                 <Card className={cn("border-none shadow-2xl overflow-hidden h-fit sticky top-4 text-slate-900 transition-all", boxSize === 'compact' ? "rounded-2xl" : boxSize === 'spacious' ? "rounded-[3rem]" : boxSize === 'large' ? "rounded-[3.5rem]" : "rounded-[2.5rem]")}>
                    <CardHeader className={cn("bg-primary text-white transition-all", boxSize === 'compact' ? "py-3 px-4" : boxSize === 'spacious' ? "py-7 px-8" : boxSize === 'large' ? "py-8 px-10" : "py-6 px-6")}>
                        <div className="flex items-center justify-between mb-3">
                            <div>
                                <CardTitle className={cn("font-black uppercase tracking-tighter", boxSize === 'compact' ? "text-base" : boxSize === 'spacious' ? "text-2xl" : boxSize === 'large' ? "text-3xl" : "text-xl")}>Calculation Slip</CardTitle>
                                <span className="text-[8px] font-bold opacity-75 uppercase">Correction Matrix</span>
                            </div>
                            <div className="flex items-center gap-2">
                                <Select value={boxSize} onValueChange={(v: any) => setBoxSize(v)}>
                                    <SelectTrigger className="h-7 w-24 bg-white/10 hover:bg-white/20 border-none text-[8px] font-black uppercase text-white rounded-lg shadow-inner">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent className="rounded-xl shadow-2xl">
                                        <SelectItem value="compact" className="text-xs font-bold">Compact</SelectItem>
                                        <SelectItem value="standard" className="text-xs font-bold">Standard</SelectItem>
                                        <SelectItem value="spacious" className="text-xs font-bold">Spacious</SelectItem>
                                        <SelectItem value="large" className="text-xs font-bold">Large</SelectItem>
                                    </SelectContent>
                                </Select>
                                <div className="h-7 w-7 rounded-lg bg-white/10 flex items-center justify-center"><Calculator className="h-3.5 w-3.5" /></div>
                            </div>
                        </div>
                        <div className="flex items-center justify-between bg-black/10 rounded-2xl p-2.5 border border-white/10">
                            <div className='flex items-center gap-2'>
                                <Switch id="man-edit-dlg" checked={isManualEdit} onCheckedChange={handleManualEditToggle} className="data-[state=checked]:bg-amber-500 scale-90" />
                                <Label htmlFor="man-edit-dlg" className="text-[9px] font-black uppercase tracking-widest cursor-pointer text-white">Manual</Label>
                            </div>
                            <div className='flex items-center gap-2'>
                                <Switch id="round-dlg" checked={isRoundingOn} onCheckedChange={setIsRoundingOn} className="data-[state=checked]:bg-amber-500 scale-90" />
                                <Label htmlFor="round-dlg" className="text-[9px] font-black uppercase tracking-widest cursor-pointer text-white">Round</Label>
                            </div>
                        </div>
                    </CardHeader>
                    <CardContent className={cn("transition-all", boxSize === 'compact' ? "p-3 space-y-3" : boxSize === 'spacious' ? "p-8 space-y-6" : boxSize === 'large' ? "p-10 space-y-7" : "p-6 space-y-4")}>
                        <div className="space-y-3 px-1 text-slate-900">
                             <div className="flex justify-between items-center text-xs font-bold text-slate-400">
                                <span>Registry Rate (Base)</span>
                                <FormField control={form.control} name="baseAmount" render={({ field }) => (
                                    <FormControl>
                                        <Input 
                                            type="number" 
                                            {...field} 
                                            className={cn(
                                                "h-7 w-28 text-right font-black rounded-lg border-none shadow-inner text-[11px] text-slate-900",
                                                isManualEdit ? "bg-amber-50 ring-1 ring-amber-200" : "bg-muted/50 opacity-70"
                                            )} 
                                            readOnly={!isManualEdit} 
                                        />
                                    </FormControl>
                                )} />
                            </div>
                            <div className="flex justify-between items-center font-black text-sm text-primary pt-1">
                                <span>Prorated For Period</span>
                                <span>{currencyFormatter.format(calculatedTotals.basicSalary)}</span>
                            </div>
                        </div>
                        <Separator />
                        
                        <div className="space-y-3 text-slate-900">
                            {isManualEdit ? (
                                <div className="space-y-4">
                                    <div className="space-y-2">
                                        <Label className="text-[10px] font-black uppercase text-primary">Earnings</Label>
                                        {earningsFields.map((item, idx) => (
                                            <div key={item.id} className="flex items-center gap-2 group/row">
                                                <FormField control={form.control} name={`earnings.${idx}.name`} render={({ field }) => (<FormControl><Input {...field} readOnly={!item.isCustom} className="h-8 flex-1 text-xs font-bold border-none bg-muted/30 rounded-lg shadow-inner text-slate-900" /></FormControl>)} />
                                                <FormField control={form.control} name={`earnings.${idx}.value`} render={({ field }) => (<FormControl><Input type="number" {...field} className="h-8 w-20 text-right font-black text-xs border-none bg-amber-50 ring-1 ring-amber-100 rounded-lg shadow-inner text-slate-900" /></FormControl>)} />
                                                {item.isCustom && <Button type="button" variant="ghost" size="icon" className="h-6 w-6" onClick={() => earningsRemove(idx)}><Trash2 className="h-3 w-3 text-destructive" /></Button>}
                                            </div>
                                        ))}
                                    </div>
                                    <div className="space-y-2">
                                        <Label className="text-[10px] font-black uppercase text-destructive">Deductions</Label>
                                        {deductionsFields.map((item, idx) => (
                                            <div key={item.id} className="flex items-center gap-2 group/row">
                                                <FormField control={form.control} name={`deductions.${idx}.name`} render={({ field }) => (<FormControl><Input {...field} className="h-8 flex-1 text-xs font-bold border-none bg-muted/30 rounded-lg shadow-inner text-slate-900" /></FormControl>)} />
                                                <FormField control={form.control} name={`deductions.${idx}.value`} render={({ field }) => (<FormControl><Input type="number" {...field} className="h-8 w-20 text-right font-black text-xs border-none bg-amber-50 ring-1 ring-amber-100 rounded-lg shadow-inner text-slate-900" /></FormControl>)} />
                                                {item.isCustom && <Button type="button" variant="ghost" size="icon" className="h-6 w-6" onClick={() => deductionsRemove(idx)}><Trash2 className="h-3 w-3 text-destructive" /></Button>}
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            ) : (
                                <>
                                    {calculatedTotals.calculatedEarnings.map((e, i) => (
                                        <div key={i} className="flex justify-between text-xs font-medium text-slate-600 px-1 animate-in slide-in-from-right-2 duration-300">
                                            <span>{e.name}</span>
                                            <span>{currencyFormatter.format(e.value)}</span>
                                        </div>
                                    ))}
                                    <div className="flex justify-between font-black text-base text-green-600 pt-2 border-t px-1">
                                        <span>Gross Salary</span>
                                        <span>{currencyFormatter.format(calculatedTotals.totalEarnings)}</span>
                                    </div>
                                    {calculatedTotals.calculatedDeductions.map((d, i) => (
                                        <div key={i} className="flex justify-between text-xs font-bold text-destructive/70 px-1 italic">
                                            <span>{d.name}</span>
                                            <span>-{currencyFormatter.format(d.value)}</span>
                                        </div>
                                    ))}
                                    <div className="flex justify-between font-black text-xs text-destructive pt-1 px-1">
                                        <span>Total Deductions</span>
                                        <span>-{currencyFormatter.format(calculatedTotals.totalDeductions)}</span>
                                    </div>
                                </>
                            )}
                        </div>

                        <div className="rounded-2xl bg-primary/5 p-4 border-2 border-primary/10 shadow-inner mt-4">
                            <div className="flex justify-between items-center mb-1">
                                <span className="text-[9px] font-black uppercase tracking-widest text-primary/60">Net Disbursable</span>
                            </div>
                            <div className="text-3xl font-black tracking-tighter text-primary">
                                {currencyFormatter.format(calculatedTotals.netSalary)}
                            </div>
                        </div>
                    </CardContent>
                    <CardFooter className="p-6 bg-muted/20 border-t flex flex-col gap-3">
                        <Button type="button" onClick={form.handleSubmit(d => handleSave(d, isAdmin ? 'approved' : undefined))} disabled={isProcessing} className="w-full h-12 rounded-2xl font-black text-base shadow-xl active:scale-95 transition-all bg-primary text-white">
                            {isProcessing ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <Save className="mr-2 h-5 w-5" />}
                            {isAdmin ? 'Approve Audit' : 'Save Changes'}
                        </Button>
                        <Button type="button" variant="ghost" onClick={() => setOpen(false)} className="w-full rounded-2xl font-bold h-10 text-slate-900">
                            <X className="mr-2 h-4 w-4" /> Discard
                        </Button>
                    </CardFooter>
                 </Card>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}