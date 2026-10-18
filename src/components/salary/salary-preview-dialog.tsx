'use client';

import * as React from 'react';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Button } from '@/components/ui/button';
import { Eye, Calculator, Save, ShieldCheck, Loader2, Trash2, X, TrendingUp } from 'lucide-react';
import type { Salary, Employee, EarningComponent, DeductionComponent } from '@/lib/types';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { useData } from '@/context/data-context';
import { useFirestore } from '@/firebase';
import { doc, updateDoc } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { ScrollArea } from '@/components/ui/scroll-area';
import { v4 as uuidv4 } from 'uuid';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';

const componentSchema = z.object({
    id: z.string(),
    name: z.string().min(1, "Name required"),
    value: z.coerce.number().min(0),
    isCustom: z.boolean().optional(),
    calculationType: z.literal('Fixed'),
    isAttendanceBased: z.boolean().optional(),
    isApplicable: z.boolean().optional(),
});

const auditFormSchema = z.object({
    baseAmount: z.coerce.number().min(0),
    basicSalary: z.coerce.number().min(0),
    cl: z.coerce.number().min(0),
    ml: z.coerce.number().min(0),
    lwp: z.coerce.number().min(0),
    breakDays: z.coerce.number().min(0),
    totalDays: z.coerce.number().min(28).max(31),
    earnings: z.array(componentSchema),
    deductions: z.array(componentSchema),
    salaryAdjustment: z.object({
        type: z.enum(['increase', 'decrease']),
        percentage: z.coerce.number().min(0).max(100),
        amount: z.coerce.number().min(0),
    }).optional(),
});

type AuditFormValues = z.infer<typeof auditFormSchema>;

const currencyFormatter = new Intl.NumberFormat('en-IN', {
    style: 'decimal',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
});

export function SalaryPreviewDialog({ salary, employee }: { salary: Salary; employee: Employee | undefined }) {
    const { currentUserRole, salaryStructures } = useData();
    const firestore = useFirestore();
    const { toast } = useToast();
    const [open, setOpen] = React.useState(false);
    const [isSaving, setIsSaving] = React.useState(false);
    const [showAdjustment, setShowAdjustment] = React.useState(false);

    const isAdmin = currentUserRole === 'admin';

    const resolveInitialEarnings = React.useCallback(() => {
        if (salary.earnings && salary.earnings.length > 0) {
            return salary.earnings.map(e => ({ ...e, calculationType: 'Fixed' as const }));
        }
        const list: { name: string; value: number; calculationType: 'Fixed' }[] = [];
        if (Number(salary.hra) > 0) list.push({ name: 'HRA', value: Number(salary.hra), calculationType: 'Fixed' });
        if (Number(salary.da) > 0) list.push({ name: 'DA', value: Number(salary.da), calculationType: 'Fixed' });
        if (Number(salary.medicalAllowance) > 0) list.push({ name: 'Medical Allowance', value: Number(salary.medicalAllowance), calculationType: 'Fixed' });
        if (Number(salary.employerEpf) > 0) list.push({ name: 'Employer EPF', value: Number(salary.employerEpf), calculationType: 'Fixed' });
        if (Number(salary.employerEsi) > 0) list.push({ name: 'Employer ESI', value: Number(salary.employerEsi), calculationType: 'Fixed' });
        if (Number(salary.otherAllowances) > 0) list.push({ name: 'Other Allowances', value: Number(salary.otherAllowances), calculationType: 'Fixed' });

        if (list.length === 0 && employee?.salaryStructureId && salaryStructures) {
            const struct = (salaryStructures || []).find(s => s.id === employee.salaryStructureId);
            if (struct?.earnings) {
                struct.earnings.forEach((e: any) => {
                    if (e.name.toLowerCase() === 'basic salary') return;
                    const val = e.calculationType === 'Percentage' ? ((Number(salary.baseAmount) || 0) * e.value / 100) : e.value;
                    if (val > 0) list.push({ name: e.name, value: Math.round(val), calculationType: 'Fixed' });
                });
            }
        }
        return list;
    }, [salary, employee, salaryStructures]);

    const resolveInitialDeductions = React.useCallback(() => {
        if (salary.deductions && salary.deductions.length > 0) {
            return salary.deductions.map(d => ({ ...d, calculationType: 'Fixed' as const }));
        }
        const list: { name: string; value: number; calculationType: 'Fixed' }[] = [];
        if (Number(salary.epfDeduction) > 0) list.push({ name: 'EPF', value: Number(salary.epfDeduction), calculationType: 'Fixed' });
        if (Number(salary.esiDeduction) > 0) list.push({ name: 'ESI', value: Number(salary.esiDeduction), calculationType: 'Fixed' });
        if (Number(salary.tdsDeduction) > 0) list.push({ name: 'TDS', value: Number(salary.tdsDeduction), calculationType: 'Fixed' });
        if (Number(salary.advance) > 0) list.push({ name: 'Advance', value: Number(salary.advance), calculationType: 'Fixed' });
        if (Number(salary.professionalTax) > 0) list.push({ name: 'Professional Tax', value: Number(salary.professionalTax), calculationType: 'Fixed' });
        if (Number(salary.recovery) > 0) list.push({ name: 'Recovery', value: Number(salary.recovery), calculationType: 'Fixed' });
        if (Number(salary.otherDeductions) > 0) list.push({ name: 'Other Deductions', value: Number(salary.otherDeductions), calculationType: 'Fixed' });

        if (list.length === 0 && employee?.salaryStructureId && salaryStructures) {
            const struct = (salaryStructures || []).find(s => s.id === employee.salaryStructureId);
            if (struct?.deductions) {
                struct.deductions.forEach((d: any) => {
                    const val = d.calculationType === 'Percentage' ? ((Number(salary.baseAmount) || 0) * d.value / 100) : d.value;
                    if (val > 0) list.push({ name: d.name, value: Math.round(val), calculationType: 'Fixed' });
                });
            }
        }
        return list;
    }, [salary, employee, salaryStructures]);

    const form = useForm<AuditFormValues>({
        resolver: zodResolver(auditFormSchema),
        defaultValues: {
            baseAmount: Number(salary.baseAmount) || 0,
            basicSalary: Number(salary.basicSalary) || 0,
            cl: Number(salary.cl) || 0,
            ml: Number(salary.ml) || 0,
            lwp: Number(salary.lwp) || 0,
            breakDays: Number(salary.breakDays) || 0,
            totalDays: Number(salary.totalDays) || 30,
            earnings: resolveInitialEarnings(),
            deductions: resolveInitialDeductions(),
            salaryAdjustment: salary.salaryAdjustment || { type: 'increase', percentage: 0, amount: 0 },
        },
    });

    const watchedValues = form.watch();

    const totals = React.useMemo(() => {
        if (!employee) return { gross: 0, totalDeductions: 0, net: 0, payable: 0, effectiveBase: 0, proratedBasic: 0, fleetBreakdown: [] };

        const isMonthlyRent = employee.calculationSource === 'Monthly Rent';
        const totalDays = Number(watchedValues.totalDays) || 30;
        const payable = Math.max(0, (Number(totalDays) || 0) - (Number(watchedValues.lwp) || 0) - (Number(watchedValues.breakDays) || 0));

        if (isMonthlyRent && (salary.fleetBreakdown || []).length > 0) {
            let totalPayableSum = 0;
            let totalTdsSum = 0;
            const fleetBreakdown: any[] = [];

            (salary.fleetBreakdown || []).forEach(vanAudit => {
                const vanMaster = employee.fleet?.find(v => v.vanNumber === vanAudit.vanNumber);
                const amountPayable = vanAudit.amountPayable; 
                
                let vanTds = 0;
                if (vanMaster?.salaryStructureId) {
                    const structure = salaryStructures.find(s => s.id === vanMaster.salaryStructureId);
                    const tdsComp = structure?.deductions.find(d => d.name.toLowerCase() === 'tds');
                    if (tdsComp) {
                        vanTds = Math.round(tdsComp.calculationType === 'Percentage' ? (amountPayable * tdsComp.value / 100) : tdsComp.value);
                    }
                }

                totalPayableSum += amountPayable;
                totalTdsSum += vanTds;

                fleetBreakdown.push({
                    ...vanAudit,
                    tds: vanTds,
                    net: amountPayable - vanTds
                });
            });

            return { 
                gross: totalPayableSum, 
                totalDeductions: totalTdsSum, 
                net: totalPayableSum - totalTdsSum, 
                payable, 
                effectiveBase: totalPayableSum, 
                proratedBasic: totalPayableSum, 
                fleetBreakdown 
            };
        }

        let effectiveBase = Number(watchedValues.baseAmount) || 0;
        if (showAdjustment && watchedValues.salaryAdjustment) {
            const adjAmount = Number(watchedValues.salaryAdjustment.amount) || 0;
            const adjPercent = Number(watchedValues.salaryAdjustment.percentage) || 0;
            if (watchedValues.salaryAdjustment.type === 'increase') {
                effectiveBase += adjAmount;
                effectiveBase += (Number(watchedValues.baseAmount) * adjPercent / 100);
            } else {
                effectiveBase -= adjAmount;
                effectiveBase -= (Number(watchedValues.baseAmount) * adjPercent / 100);
            }
        }

        const eSum = (watchedValues.earnings || []).reduce((s, e) => s + (Number(e.value) || 0), 0);
        const dSum = (watchedValues.deductions || []).reduce((s, d) => s + (Number(d.value) || 0), 0);
        const proratedBasic = (effectiveBase / totalDays) * payable;
        const gross = proratedBasic + eSum;
        const net = gross - dSum;

        return { gross, totalDeductions: dSum, net, payable, effectiveBase, proratedBasic, fleetBreakdown: [] };
    }, [watchedValues, employee, showAdjustment, salaryStructures, salary.fleetBreakdown]);

    React.useEffect(() => {
        if (open) {
            const hasAdj = (salary.salaryAdjustment?.percentage || 0) > 0 || (salary.salaryAdjustment?.amount || 0) > 0;
            setShowAdjustment(hasAdj);
            form.reset({
                baseAmount: Number(salary.baseAmount) || 0,
                basicSalary: Number(salary.basicSalary) || 0,
                cl: Number(salary.cl) || 0,
                ml: Number(salary.ml) || 0,
                lwp: Number(salary.lwp) || 0,
                breakDays: Number(salary.breakDays) || 0,
                totalDays: Number(salary.totalDays) || 30,
                earnings: (salary.earnings || []).map(e => ({ ...e, calculationType: 'Fixed' as const })),
                deductions: (salary.deductions || []).map(d => ({ ...d, calculationType: 'Fixed' as const })),
                salaryAdjustment: salary.salaryAdjustment || { type: 'increase', percentage: 0, amount: 0 },
            });
        }
    }, [open, salary, form]);

    const handleAction = async (status?: 'approved') => {
        if (!firestore) return;
        setIsSaving(true);
        try {
            const data = form.getValues();
            const updates: Partial<Salary> = {
                baseAmount: data.baseAmount,
                basicSalary: Math.round(totals.proratedBasic),
                cl: data.cl,
                ml: data.ml,
                lwp: data.lwp,
                breakDays: data.breakDays,
                totalDays: data.totalDays,
                payableDays: totals.payable,
                earnings: data.earnings as any,
                deductions: data.deductions as any,
                totalDeductions: Math.round(totals.totalDeductions),
                tdsDeduction: Math.round(
                  (data.deductions || []).find(d => d.name?.toLowerCase().includes('tds'))?.value ??
                  (totals.fleetBreakdown && totals.fleetBreakdown.length > 0
                    ? totals.fleetBreakdown.reduce((sum, v) => sum + (v.tds || 0), 0)
                    : 0)
                ),
                epfDeduction: Math.round((data.deductions || []).find(d => d.name?.toLowerCase() === 'epf')?.value || 0),
                esiDeduction: Math.round((data.deductions || []).find(d => d.name?.toLowerCase() === 'esi')?.value || 0),
                grossSalary: Math.round(totals.gross),
                netSalary: Math.round(totals.net),
                adminCharge: Math.round(((data.deductions || []).find(d => d.name.toLowerCase() === 'epf')?.value || 0) / 24),
                status: status || salary.status,
                salaryAdjustment: showAdjustment ? data.salaryAdjustment : null,
                fleetBreakdown: totals.fleetBreakdown
            };

            await updateDoc(doc(firestore, 'salaries', salary.id), updates);
            toast({ title: status === 'approved' ? "Authorized" : "Updated", description: "Audit recorded." });
            setOpen(false);
        } catch (e: any) {
            toast({ variant: 'destructive', title: "Error", description: e.message });
        } finally {
            setIsSaving(false);
        }
    };

    if (!employee) return null;

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <button type="button" className="h-8 rounded-xl font-bold px-4 text-[10px] uppercase border border-primary/20 text-primary hover:bg-primary/5 flex items-center">
                    <Eye className="mr-2 h-3.5 w-3.5" /> Audit Review
                </button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-4xl border-none shadow-2xl rounded-[2.5rem] p-0 text-slate-900 overflow-hidden">
                <Form {...form}>
                    <div className="flex flex-col max-h-[90vh]">
                        <div className="p-6 bg-primary/5 border-b flex items-center justify-between shrink-0">
                            <div>
                                <DialogTitle className="text-xl font-black tracking-tight text-slate-900">Audit Slip: {employee.name}</DialogTitle>
                                <DialogDescription className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Audit Cycle Correction • {salary.month}/{salary.year}</DialogDescription>
                            </div>
                             <Badge variant="outline" className="h-6 font-black text-xs uppercase border-primary/20 text-primary">Status: {salary.status}</Badge>
                        </div>
                        
                        <ScrollArea className="flex-1">
                            <div className="p-8 space-y-10">
                                <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
                                    <div className="space-y-4">
                                        <Label className="text-xs font-black uppercase text-muted-foreground ml-1">Attendance Correction</Label>
                                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 bg-muted/20 p-6 rounded-3xl border-2 border-dashed">
                                            <FormField control={form.control} name="totalDays" render={({ field }) => (
                                                <FormItem><FormLabel className="text-[10px] font-black uppercase">Total</FormLabel><FormControl><Input type="number" {...field} className="h-10 rounded-xl bg-white border-none font-black text-center shadow-inner" /></FormControl></FormItem>
                                            )} />
                                            <FormField control={form.control} name="cl" render={({ field }) => (
                                                <FormItem><FormLabel className="text-[10px] font-black uppercase">CL</FormLabel><FormControl><Input type="number" step="0.5" {...field} className="h-10 rounded-xl bg-white border-none font-black text-center shadow-inner" /></FormControl></FormItem>
                                            )} />
                                            <FormField control={form.control} name="ml" render={({ field }) => (
                                                <FormItem><FormLabel className="text-[10px] font-black uppercase">ML</FormLabel><FormControl><Input type="number" step="0.5" {...field} className="h-10 rounded-xl bg-white border-none font-black text-center shadow-inner" /></FormControl></FormItem>
                                            )} />
                                            <FormField control={form.control} name="lwp" render={({ field }) => (
                                                <FormItem><FormLabel className="text-[10px] font-black uppercase text-red-600">LWP</FormLabel><FormControl><Input type="number" step="0.5" {...field} className="h-10 rounded-xl bg-red-50 border-none font-black text-center text-red-600 shadow-inner" /></FormControl></FormItem>
                                            )} />
                                            <FormField control={form.control} name="breakDays" render={({ field }) => (
                                                <FormItem><FormLabel className="text-[10px] font-black uppercase">Break</FormLabel><FormControl><Input type="number" step="0.5" {...field} className="h-10 rounded-xl bg-white border-none font-black text-center shadow-inner" /></FormControl></FormItem>
                                            )} />
                                             <div className="space-y-2">
                                                <Label className="text-[10px] font-black uppercase text-primary">Payable</Label>
                                                <div className="h-10 flex items-center justify-center rounded-xl bg-primary/10 text-primary font-black text-xl shadow-inner">{totals.payable}</div>
                                            </div>
                                        </div>
                                    </div>
                                    
                                    <div className="space-y-4 text-slate-900">
                                        <div className="flex items-center justify-between">
                                            <Label className="text-xs font-black uppercase text-amber-600 ml-1">Fiscal Adjustment</Label>
                                            <Button type="button" variant="outline" size="sm" className={cn("h-7 rounded-xl font-black text-[9px] uppercase px-3", showAdjustment ? "bg-amber-500 text-white border-amber-500" : "text-amber-600 border-amber-200")} onClick={() => setShowAdjustment(!showAdjustment)}>
                                                {showAdjustment ? 'Discard Adjustment' : 'Apply Adjustment'}
                                            </Button>
                                        </div>
                                        {showAdjustment ? (
                                            <div className="grid grid-cols-1 gap-4 bg-amber-50/50 p-6 rounded-3xl border-2 border-dashed border-amber-200 text-slate-900">
                                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                    <FormField control={form.control} name="salaryAdjustment.type" render={({ field }) => (
                                                        <FormItem>
                                                            <FormLabel className="text-[10px] font-black uppercase">Nature</FormLabel>
                                                            <Select onValueChange={field.onChange} value={field.value}>
                                                                <FormControl><SelectTrigger className="h-10 rounded-xl bg-white border-none font-bold text-xs text-slate-900"><SelectValue /></SelectTrigger></FormControl>
                                                                <SelectContent className="rounded-xl shadow-2xl text-slate-900">
                                                                    <SelectItem value="increase" className="font-bold text-green-600">Increment (+)</SelectItem>
                                                                    <SelectItem value="decrease" className="font-bold text-red-600">Decrement (-)</SelectItem>
                                                                </SelectContent>
                                                            </Select>
                                                        </FormItem>
                                                    )} />
                                                    <FormField control={form.control} name="salaryAdjustment.percentage" render={({ field }) => (
                                                        <FormItem>
                                                            <FormLabel className="text-[10px] font-black uppercase">Percent (%)</FormLabel>
                                                            <FormControl><Input type="number" step="0.1" {...field} className="h-10 rounded-xl bg-white border-none font-black text-center text-slate-900" /></FormControl>
                                                        </FormItem>
                                                    )} />
                                                    <FormField control={form.control} name="salaryAdjustment.amount" render={({ field }) => (
                                                        <FormItem>
                                                            <FormLabel className="text-[10px] font-black uppercase">Fixed (INR)</FormLabel>
                                                            <FormControl><Input type="number" {...field} className="h-10 rounded-xl bg-white border-none font-black text-center text-slate-900" /></FormControl>
                                                        </FormItem>
                                                    )} />
                                                </div>
                                                <div className="p-4 rounded-2xl bg-amber-900 text-white shadow-inner text-center">
                                                    <Label className="text-[10px] font-black uppercase text-white/40 tracking-[0.2em]">Adjusted Base Rate</Label>
                                                    <div className="text-2xl font-black tracking-tighter">{currencyFormatter.format(totals.effectiveBase)}</div>
                                                </div>
                                            </div>
                                        ) : (
                                            <div className="h-[188px] flex flex-col items-center justify-center border-2 border-dashed rounded-3xl opacity-20 grayscale">
                                                <TrendingUp className="h-8 w-8 mb-2" />
                                                <p className="text-[10px] font-black uppercase tracking-widest">Adjustments disabled</p>
                                            </div>
                                        )}
                                    </div>
                                </div>

                                <div className="space-y-4">
                                    <div className="flex items-center justify-between text-[10px] font-black uppercase text-muted-foreground tracking-widest px-1">
                                        <span>Component breakdown</span>
                                        <span>Value (INR)</span>
                                    </div>
                                    <div className="rounded-[2.5rem] border-2 border-dashed p-8 bg-muted/5 space-y-4">
                                        <div className="flex justify-between items-center text-sm font-bold text-slate-500">
                                            <span>Prorated Monthly Basic</span>
                                            <span>{currencyFormatter.format(totals.proratedBasic)}</span>
                                        </div>
                                        
                                        <div className="space-y-2">
                                            {watchedValues.earnings.map((e, i) => (
                                                <div key={i} className="flex justify-between text-sm font-medium text-slate-600 animate-in slide-in-from-right-2 duration-300">
                                                    <span>{e.name}</span>
                                                    <span>{currencyFormatter.format(e.value)}</span>
                                                </div>
                                            ))}
                                            <div className="flex justify-between font-black text-lg text-green-600 pt-3 border-t mt-2">
                                                <span>GROSS SALARY</span>
                                                <span>{currencyFormatter.format(totals.gross)}</span>
                                            </div>
                                            
                                            <div className="pt-4 space-y-2">
                                                {watchedValues.deductions.map((d, i) => (
                                                    <div key={i} className="flex justify-between text-sm font-bold text-destructive/70 italic">
                                                        <span>{d.name}</span>
                                                        <span>-{currencyFormatter.format(d.value)}</span>
                                                    </div>
                                                ))}
                                                <div className="flex justify-between font-black text-xs text-destructive pt-1 border-t mt-2">
                                                    <span>TOTAL DEDUCTIONS</span>
                                                    <span>-{currencyFormatter.format(totals.totalDeductions)}</span>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <div className="p-12 rounded-[3.5rem] bg-slate-900 text-white flex items-center justify-between shadow-2xl relative overflow-hidden group">
                                    <div className="absolute top-0 right-0 p-4 opacity-5 group-hover:scale-110 transition-transform"><Calculator className="h-48 w-48" /></div>
                                    <div className="space-y-2 relative z-10">
                                        <p className="text-sm font-black uppercase tracking-[0.4em] text-white/40">Consolidated Audit Net Pay</p>
                                        <div className="text-7xl font-black tracking-tighter text-white animate-in zoom-in duration-500">
                                            {currencyFormatter.format(totals.net)}
                                        </div>
                                    </div>
                                    <Badge variant="secondary" className="relative z-10 bg-primary h-12 px-8 font-black uppercase text-sm tracking-widest border-none shadow-2xl">Ledger Result</Badge>
                                </div>
                            </div>
                        </ScrollArea>

                        <DialogFooter className="p-10 bg-muted/20 border-t shrink-0 gap-4">
                            <Button variant="ghost" className="rounded-3xl font-bold px-12 h-16 border-2 text-lg text-slate-900" onClick={() => setOpen(false)}>
                                <X className="mr-3 h-6 w-6" /> Discard
                            </Button>
                            {isAdmin ? (
                                <Button className="rounded-3xl font-black px-16 h-16 shadow-2xl gap-3 bg-primary text-white active:scale-95 transition-all text-xl uppercase tracking-widest" onClick={() => handleAction('approved')} disabled={isSaving}>
                                    {isSaving ? <Loader2 className="h-7 w-7 animate-spin" /> : <ShieldCheck className="h-7 w-7 text-amber-400" />}
                                    Approve Audit
                                </Button>
                            ) : (
                                <Button className="rounded-3xl font-black px-16 h-16 shadow-2xl gap-3 bg-primary text-white active:scale-95 transition-all text-xl uppercase tracking-widest" onClick={() => handleAction()} disabled={isSaving}>
                                    {isSaving ? <Loader2 className="h-7 w-7 animate-spin" /> : <Save className="h-7 w-7" />}
                                    Update Registry
                                </Button>
                            )}
                        </DialogFooter>
                    </div>
                </Form>
            </DialogContent>
        </Dialog>
    );
}
