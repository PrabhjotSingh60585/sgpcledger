
'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Edit, PlusCircle, Trash2, ArrowRight, HelpCircle, Lock, Unlock, TrendingUp } from 'lucide-react';
import { useUser } from '@/firebase';
import { useToast } from '@/hooks/use-toast';
import { z } from 'zod';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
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
import { type SalaryStructure, type EarningComponent, type DeductionComponent, type ContractType, type SalaryCeilingRule } from '@/lib/types';
import { getUnifiedContractTypes } from '@/lib/designations-and-contracts';
import { DEFAULT_ELIGIBLE_INCREMENT_CONTRACT_TYPES } from '@/lib/salary-increment-policy';
import { Checkbox } from '@/components/ui/checkbox';
import { Switch } from '@/components/ui/switch';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { v4 as uuidv4 } from 'uuid';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { Label } from '@/components/ui/label';
import { hasPermission } from '@/lib/permission-presets';

const earningComponentSchema = z.object({
    id: z.string(),
    name: z.string().min(1, 'Component name is required.'),
    isCustom: z.boolean(),
    calculationType: z.enum(['Fixed', 'Percentage']),
    value: z.coerce.number().min(0, 'Value must be non-negative.'),
    isAttendanceBased: z.boolean(),
    hasCeiling: z.boolean().optional().default(false),
    ceilingCap: z.coerce.number().min(0).default(0),
    ceilingRules: z.array(z.object({ id: z.string(), fromDate: z.string().optional(), toDate: z.string().optional(), percentage: z.coerce.number().min(0).max(100).optional(), ceilingCap: z.coerce.number().min(0) })).default([]),
});

const deductionComponentSchema = z.object({
    id: z.string(),
    name: z.string().min(1, 'Component name is required.'),
    isCustom: z.boolean(),
    calculationType: z.enum(['Fixed', 'Percentage']),
    value: z.coerce.number().min(0, 'Value must be non-negative.'),
    isAttendanceBased: z.boolean(),
    hasCeiling: z.boolean().optional().default(false),
    ceilingCap: z.coerce.number().min(0).default(0),
    ceilingRules: z.array(z.object({ id: z.string(), fromDate: z.string().optional(), toDate: z.string().optional(), percentage: z.coerce.number().min(0).max(100).optional(), ceilingCap: z.coerce.number().min(0) })).default([]),
});

const contractIncrementRuleSchema = z.object({
    enabled: z.boolean().default(true),
    type: z.enum(['Percentage', 'Fixed']).default('Percentage'),
    value: z.coerce.number().min(0).default(0),
});

const structureFormSchema = z.object({
    name: z.string().min(1, 'Structure name is required.'),
    paymentMode: z.enum(['Fully SGPC Paid', 'Grant-in-Aid', 'Bill Mukta']),
    predefinedGovernmentShare: z.coerce.number().optional(),
    predefinedSgpcShare: z.coerce.number().optional(),
    adjustableGovernmentShare: z.coerce.number().optional(),
    adjustableSgpcShare: z.coerce.number().optional(),
    liabilityPercentage: z.coerce.number().optional(),
    applyMaxSgpcShareToAll: z.boolean().optional(),
    enableContractTypeIncrements: z.boolean().default(true).optional(),
    eligibleContractTypesForIncrement: z.array(z.string()).default(DEFAULT_ELIGIBLE_INCREMENT_CONTRACT_TYPES).optional(),
    contractTypeIncrementRules: z.record(contractIncrementRuleSchema).optional(),
    earnings: z.array(earningComponentSchema),
    deductions: z.array(deductionComponentSchema),
});

type StructureFormValues = z.infer<typeof structureFormSchema>;

type CeilingRulesPath = `earnings.${number}.ceilingRules` | `deductions.${number}.ceilingRules`;

function getErrorMessage(error: unknown, fallback: string) {
    return error instanceof Error ? error.message : fallback;
}

const defaultEarnings: EarningComponent[] = [
    { id: uuidv4(), name: 'Employer EPF', isCustom: false, calculationType: 'Percentage', value: 12, isAttendanceBased: true, hasCeiling: true, ceilingCap: 15000 },
    { id: uuidv4(), name: 'Employer ESI', isCustom: false, calculationType: 'Percentage', value: 4, isAttendanceBased: true, hasCeiling: true, ceilingCap: 21000 },
    { id: uuidv4(), name: 'HRA', isCustom: false, calculationType: 'Percentage', value: 0, isAttendanceBased: true },
    { id: uuidv4(), name: 'DA', isCustom: false, calculationType: 'Percentage', value: 0, isAttendanceBased: true },
    { id: uuidv4(), name: 'Medical Allowance', isCustom: false, calculationType: 'Fixed', value: 0, isAttendanceBased: false },
    { id: uuidv4(), name: 'Transport Allowance', isCustom: false, calculationType: 'Fixed', value: 0, isAttendanceBased: false },
    { id: uuidv4(), name: 'Special Allowance', isCustom: false, calculationType: 'Fixed', value: 0, isAttendanceBased: false },
];

const defaultDeductions: DeductionComponent[] = [
    { id: uuidv4(), name: 'EPF', isCustom: false, calculationType: 'Percentage', value: 24, isAttendanceBased: true, hasCeiling: true, ceilingCap: 15000 },
    { id: uuidv4(), name: 'ESI', isCustom: false, calculationType: 'Percentage', value: 0.75, isAttendanceBased: true, hasCeiling: true, ceilingCap: 21000 },
    { id: uuidv4(), name: 'Professional Tax', isCustom: false, calculationType: 'Fixed', value: 0, isAttendanceBased: false },
    { id: uuidv4(), name: 'TDS', isCustom: false, calculationType: 'Fixed', value: 0, isAttendanceBased: false },
];

function StructureForm({ initialValues, onSubmit, onCancel, submitText }: { initialValues?: Partial<SalaryStructure>, onSubmit: (data: StructureFormValues) => Promise<void>, onCancel: () => void, submitText: string }) {
    const form = useForm<StructureFormValues>({
        resolver: zodResolver(structureFormSchema),
        defaultValues: {
            name: initialValues?.name || '',
            paymentMode: initialValues?.paymentMode || 'Fully SGPC Paid',
            predefinedGovernmentShare: initialValues?.predefinedGovernmentShare ?? 95,
            predefinedSgpcShare: initialValues?.predefinedSgpcShare ?? 5,
            adjustableGovernmentShare: initialValues?.adjustableGovernmentShare ?? 0,
            adjustableSgpcShare: initialValues?.adjustableSgpcShare ?? 0,
            liabilityPercentage: initialValues?.liabilityPercentage ?? 0,
            applyMaxSgpcShareToAll: initialValues?.applyMaxSgpcShareToAll ?? false,
            enableContractTypeIncrements: initialValues?.enableContractTypeIncrements ?? true,
            eligibleContractTypesForIncrement: initialValues?.eligibleContractTypesForIncrement ?? DEFAULT_ELIGIBLE_INCREMENT_CONTRACT_TYPES,
            contractTypeIncrementRules: initialValues?.contractTypeIncrementRules ?? {},
            earnings: initialValues?.earnings || defaultEarnings,
            deductions: initialValues?.deductions || defaultDeductions,
        },
    });

    const { contractTypes, employees } = useData();
    const availableContractTypes = React.useMemo(() => getUnifiedContractTypes(contractTypes, employees), [contractTypes, employees]);

    const { fields: earningsFields, append: appendEarning, remove: removeEarning } = useFieldArray({ control: form.control, name: 'earnings' });
    const { fields: deductionsFields, append: appendDeduction, remove: removeDeduction } = useFieldArray({ control: form.control, name: 'deductions' });
    const paymentMode = form.watch('paymentMode');
    const enableIncrements = form.watch('enableContractTypeIncrements') ?? true;
    const eligibleContractTypes = (form.watch('eligibleContractTypesForIncrement') || []) as ContractType[];

    const renderCeilingRules = (componentType: 'earnings' | 'deductions', index: number) => {
        const path: CeilingRulesPath = `${componentType}.${index}.ceilingRules`;
        const rules = form.watch(path) || [];
        const setRules = (nextRules: SalaryCeilingRule[]) => form.setValue(path, nextRules, { shouldDirty: true });

        return (
            <div className="col-span-2 md:col-span-5 rounded-xl border border-dashed border-primary/30 bg-primary/5 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                        <Checkbox
                            checked={rules.length > 0}
                            onCheckedChange={(checked) => setRules(checked ? [{ id: uuidv4(), fromDate: '', toDate: '', percentage: undefined, ceilingCap: 0 }] : [])}
                        />
                        Advanced date-range ceiling rules
                    </label>
                    <span className="text-[9px] text-muted-foreground">Multiple caps per component</span>
                </div>
                {rules.map((rule, ruleIndex) => (
                    <div key={rule.id} className="grid grid-cols-2 md:grid-cols-5 gap-2 items-end">
                        <div>
                            <Label className="text-[9px]">From</Label>
                            <Input type="date" className="h-8 text-xs" value={rule.fromDate || ''} onChange={(e) => { const next = [...rules]; next[ruleIndex] = { ...rule, fromDate: e.target.value }; setRules(next); }} />
                        </div>
                        <div>
                            <Label className="text-[9px]">To</Label>
                            <Input type="date" className="h-8 text-xs" value={rule.toDate || ''} onChange={(e) => { const next = [...rules]; next[ruleIndex] = { ...rule, toDate: e.target.value }; setRules(next); }} />
                        </div>
                        <div>
                            <Label className="text-[9px]">Rate % (optional)</Label>
                            <Input type="number" min="0" max="100" step="0.01" className="h-8 text-xs" value={rule.percentage ?? ''} onChange={(e) => { const next = [...rules]; next[ruleIndex] = { ...rule, percentage: e.target.value === '' ? undefined : Number(e.target.value) }; setRules(next); }} />
                        </div>
                        <div>
                            <Label className="text-[9px]">Cap (₹)</Label>
                            <Input type="number" min="0" className="h-8 text-xs" value={rule.ceilingCap} onChange={(e) => { const next = [...rules]; next[ruleIndex] = { ...rule, ceilingCap: Math.max(0, Number(e.target.value) || 0) }; setRules(next); }} />
                        </div>
                        <Button type="button" variant="ghost" size="sm" className="h-8 text-destructive" onClick={() => setRules(rules.filter((_, i) => i !== ruleIndex))}>Remove</Button>
                    </div>
                ))}
                {rules.length > 0 && <Button type="button" variant="outline" size="sm" className="h-8 text-xs" onClick={() => setRules([...rules, { id: uuidv4(), fromDate: '', toDate: '', percentage: undefined, ceilingCap: 0 }])}>Add Date Range</Button>}
            </div>
        );
    };

    return (
        <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                <div className='grid grid-cols-1 md:grid-cols-2 gap-4'>
                    <FormField control={form.control} name="name" render={({ field }) => (<FormItem><FormLabel>Structure Name</FormLabel><FormControl><Input {...field} placeholder="e.g., Teaching Staff (Grant-in-Aid)" /></FormControl><FormMessage /></FormItem>)} />
                    <FormField control={form.control} name="paymentMode" render={({ field }) => (<FormItem><FormLabel>Payment Mode</FormLabel><Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl><SelectContent><SelectItem value="Fully SGPC Paid">Fully Management Paid</SelectItem><SelectItem value="Grant-in-Aid">Grant-in-Aid</SelectItem><SelectItem value="Bill Mukta">Bill Mukta</SelectItem></SelectContent></Select><FormMessage /></FormItem>)} />
                </div>
                {paymentMode === 'Grant-in-Aid' && (
                    <Card>
                        <CardHeader><CardTitle className='text-base'>Grant-in-Aid Split</CardTitle></CardHeader>
                        <CardContent className="space-y-4">
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                <FormField control={form.control} name="predefinedGovernmentShare" render={({ field }) => (<FormItem><FormLabel>Predefined Govt Share (%)</FormLabel><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>)} />
                                <FormField control={form.control} name="predefinedSgpcShare" render={({ field }) => (<FormItem><FormLabel>Predefined Branch / School Share (%)</FormLabel><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>)} />
                                <FormField control={form.control} name="liabilityPercentage" render={({ field }) => (<FormItem><FormLabel>Liability (%)</FormLabel><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>)} />
                                <FormField control={form.control} name="adjustableGovernmentShare" render={({ field }) => (<FormItem><FormLabel>Adjustable Govt Share (%)</FormLabel><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>)} />
                                <FormField control={form.control} name="adjustableSgpcShare" render={({ field }) => (<FormItem><FormLabel>Adjustable Branch / School Share (%)</FormLabel><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>)} />
                            </div>
                            <FormField
                                control={form.control}
                                name="applyMaxSgpcShareToAll"
                                render={({ field }) => (
                                    <FormItem className="flex items-center space-x-2 pt-2">
                                        <FormControl>
                                            <Checkbox
                                                checked={field.value}
                                                onCheckedChange={field.onChange}
                                            />
                                        </FormControl>
                                        <FormLabel className="font-normal">
                                            Automatically Apply Liability to All Employees
                                        </FormLabel>
                                    </FormItem>
                                )}
                            />
                        </CardContent>
                    </Card>
                )}

                {/* Contract Type Increment Policy */}
                <Card className="border shadow-xs">
                    <CardHeader className="pb-3 bg-muted/20">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div className="space-y-1">
                                <CardTitle className="text-base flex items-center gap-2">
                                    <TrendingUp className="h-4 w-4 text-primary" />
                                    Contract Type Increment Eligibility
                                </CardTitle>
                                <CardDescription className="text-xs">
                                    Configure which employment contract types are eligible to receive increments in the Salary Calculator.
                                </CardDescription>
                            </div>
                            <FormField
                                control={form.control}
                                name="enableContractTypeIncrements"
                                render={({ field }) => (
                                    <div className="flex items-center space-x-2 bg-background p-1.5 px-3 rounded-full border shadow-xs">
                                        <Switch
                                            id="enable-contract-increments"
                                            checked={field.value ?? true}
                                            onCheckedChange={field.onChange}
                                        />
                                        <Label htmlFor="enable-contract-increments" className="text-xs font-bold cursor-pointer">
                                            {(field.value ?? true) ? 'Policy Active' : 'All Eligible'}
                                        </Label>
                                    </div>
                                )}
                            />
                        </div>
                    </CardHeader>
                    {enableIncrements && (
                        <CardContent className="space-y-4 pt-4">
                            <p className="text-xs text-muted-foreground">
                                Only staff members holding one of the selected contract types will have the option to receive salary increments in the calculator.
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                                {availableContractTypes.map((contractType) => {
                                    const isChecked = eligibleContractTypes.includes(contractType);
                                    const ruleType = form.watch(`contractTypeIncrementRules.${contractType}.type`) || 'Percentage';
                                    const ruleValue = form.watch(`contractTypeIncrementRules.${contractType}.value`) ?? 0;

                                    return (
                                        <div
                                            key={contractType}
                                            className={cn(
                                                "p-3 rounded-xl border transition-all flex flex-col gap-2.5",
                                                isChecked
                                                    ? "bg-primary/5 border-primary/40 shadow-xs"
                                                    : "bg-muted/10 border-border/70 opacity-70"
                                            )}
                                        >
                                            <div className="flex items-center justify-between">
                                                <label
                                                    htmlFor={`ct-${contractType}`}
                                                    className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-800 select-none"
                                                >
                                                    <Checkbox
                                                        id={`ct-${contractType}`}
                                                        checked={isChecked}
                                                        onCheckedChange={(checked) => {
                                                            const updated = checked
                                                                ? [...eligibleContractTypes, contractType]
                                                                : eligibleContractTypes.filter((c) => c !== contractType);
                                                            form.setValue('eligibleContractTypesForIncrement', updated, { shouldDirty: true });
                                                        }}
                                                    />
                                                    <span>{contractType}</span>
                                                </label>
                                                <Badge
                                                    variant={isChecked ? "default" : "outline"}
                                                    className={cn(
                                                        "text-[9px] px-1.5 py-0 h-4 font-bold uppercase",
                                                        isChecked ? "bg-emerald-600 text-white" : "text-muted-foreground"
                                                    )}
                                                >
                                                    {isChecked ? "Eligible" : "No Increments"}
                                                </Badge>
                                            </div>

                                            {isChecked && (
                                                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-border/50 text-[10px]">
                                                    <div>
                                                        <span className="text-muted-foreground block text-[9px] font-semibold mb-1">Preset Type</span>
                                                        <Select
                                                            value={ruleType}
                                                            onValueChange={(val: 'Percentage' | 'Fixed') => {
                                                                form.setValue(`contractTypeIncrementRules.${contractType}.type`, val, { shouldDirty: true });
                                                                form.setValue(`contractTypeIncrementRules.${contractType}.enabled`, true, { shouldDirty: true });
                                                            }}
                                                        >
                                                            <SelectTrigger className="h-7 text-[10px] bg-background">
                                                                <SelectValue />
                                                            </SelectTrigger>
                                                            <SelectContent>
                                                                <SelectItem value="Percentage" className="text-xs">Percent (%)</SelectItem>
                                                                <SelectItem value="Fixed" className="text-xs">Fixed (₹)</SelectItem>
                                                            </SelectContent>
                                                        </Select>
                                                    </div>
                                                    <div>
                                                        <span className="text-muted-foreground block text-[9px] font-semibold mb-1">Preset Value</span>
                                                        <Input
                                                            type="number"
                                                            placeholder="0"
                                                            className="h-7 text-xs bg-background"
                                                            value={ruleValue}
                                                            onChange={(e) => {
                                                                form.setValue(`contractTypeIncrementRules.${contractType}.value`, Number(e.target.value) || 0, { shouldDirty: true });
                                                                form.setValue(`contractTypeIncrementRules.${contractType}.enabled`, true, { shouldDirty: true });
                                                            }}
                                                        />
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        </CardContent>
                    )}
                </Card>

                <Card>
                    <CardHeader>
                        <div className='flex items-center justify-between'>
                            <CardTitle className='text-base'>Earnings Components</CardTitle>
                            <Button type="button" size="sm" variant="outline" onClick={() => appendEarning({ id: uuidv4(), name: '', isCustom: true, calculationType: 'Fixed', value: 0, isAttendanceBased: false, ceilingCap: 0, hasCeiling: false, ceilingRules: [] })}>Add Custom</Button>
                        </div>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        {earningsFields.map((field, index) => (
                            <div key={field.id} className='p-3 border rounded-md space-y-3'>
                                <div className='flex items-center justify-between'>
                                    {field.isCustom ? (
                                        <FormField control={form.control} name={`earnings.${index}.name`} render={({ field }) => (<FormItem className='flex-1'><FormControl><Input placeholder='Custom Earning Name' {...field} /></FormControl><FormMessage /></FormItem>)} />
                                    ) : <p className='font-medium text-sm'>{field.name}</p>}
                                    {field.isCustom && <Button type="button" variant="ghost" size="icon" className='h-8 w-8 ml-2' onClick={() => removeEarning(index)}><Trash2 className='h-4 w-4 text-destructive' /></Button>}
                                </div>
                                <div className='grid grid-cols-2 md:grid-cols-5 gap-3 items-end'>
                                    <FormField control={form.control} name={`earnings.${index}.calculationType`} render={({ field }) => (<FormItem><FormLabel className="text-xs">Type</FormLabel><Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger className="h-9"><SelectValue /></SelectTrigger></FormControl><SelectContent><SelectItem value="Fixed">Fixed Amount</SelectItem><SelectItem value="Percentage">Percentage of Basic</SelectItem></SelectContent></Select><FormMessage /></FormItem>)} />
                                    <FormField control={form.control} name={`earnings.${index}.value`} render={({ field }) => (<FormItem><FormLabel className="text-xs">Value ({form.watch(`earnings.${index}.calculationType`) === 'Percentage' ? '%' : '₹'})</FormLabel><FormControl><Input type="number" className="h-9" {...field} /></FormControl><FormMessage /></FormItem>)} />
                                    <FormField control={form.control} name={`earnings.${index}.ceilingCap`} render={({ field }) => (
                                        <FormItem>
                                            <div className="flex items-center justify-between">
                                                <FormLabel className="text-xs">Ceiling Cap (₹)</FormLabel>
                                                <span className="text-[9px] text-muted-foreground font-semibold">0 = No Cap</span>
                                            </div>
                                            <FormControl>
                                                <Input
                                                    type="number"
                                                    placeholder="0 (No Cap) or e.g. 15000"
                                                    className="h-9"
                                                    value={field.value !== undefined ? field.value : 0}
                                                    onChange={(e) => field.onChange(e.target.value === '' ? 0 : Math.max(0, Number(e.target.value)))}
                                                />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                     )} />
                                     {renderCeilingRules('earnings', index)}
                                     <FormField control={form.control} name={`earnings.${index}.isAttendanceBased`} render={({ field }) => (
                                        <FormItem className="flex items-center space-x-2 pb-2">
                                            <FormControl><Checkbox checked={field.value} onCheckedChange={field.onChange} /></FormControl>
                                            <div className='flex items-center gap-1'>
                                                <FormLabel className='font-normal text-xs'>Prorate?</FormLabel>
                                                <TooltipProvider>
                                                    <Tooltip>
                                                        <TooltipTrigger type='button'><HelpCircle className='h-3.5 w-3.5 text-muted-foreground' /></TooltipTrigger>
                                                        <TooltipContent><p className='max-w-xs'>If checked, this component will be prorated based on attendance. Uncheck for fixed monthly amounts.</p></TooltipContent>
                                                    </Tooltip>
                                                </TooltipProvider>
                                            </div>
                                        </FormItem>
                                    )} />
                                </div>
                            </div>
                        ))}
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <div className='flex items-center justify-between'>
                            <CardTitle className='text-base'>Deductions Components</CardTitle>
                            <Button type="button" size="sm" variant="outline" onClick={() => appendDeduction({ id: uuidv4(), name: '', isCustom: true, calculationType: 'Fixed', value: 0, isAttendanceBased: false, ceilingCap: 0, hasCeiling: false, ceilingRules: [] })}>Add Custom</Button>
                        </div>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        {deductionsFields.map((field, index) => (
                            <div key={field.id} className='p-3 border rounded-md space-y-3'>
                                <div className='flex items-center justify-between'>
                                    {field.isCustom ? (
                                        <FormField control={form.control} name={`deductions.${index}.name`} render={({ field }) => (<FormItem className='flex-1'><FormControl><Input placeholder='Custom Deduction Name' {...field} /></FormControl><FormMessage /></FormItem>)} />
                                    ) : <p className='font-medium text-sm'>{field.name}</p>}
                                    {field.isCustom && <Button type="button" variant="ghost" size="icon" className='h-8 w-8 ml-2' onClick={() => removeDeduction(index)}><Trash2 className='h-4 w-4 text-destructive' /></Button>}
                                </div>
                                <div className='grid grid-cols-2 md:grid-cols-5 gap-3 items-end'>
                                    <FormField control={form.control} name={`deductions.${index}.calculationType`} render={({ field }) => (<FormItem><FormLabel className="text-xs">Type</FormLabel><Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger className="h-9"><SelectValue /></SelectTrigger></FormControl><SelectContent><SelectItem value="Fixed">Fixed Amount</SelectItem><SelectItem value="Percentage">Percentage of Basic</SelectItem></SelectContent></Select><FormMessage /></FormItem>)} />
                                    <FormField control={form.control} name={`deductions.${index}.value`} render={({ field }) => (<FormItem><FormLabel className="text-xs">Value ({form.watch(`deductions.${index}.calculationType`) === 'Percentage' ? '%' : '₹'})</FormLabel><FormControl><Input type="number" className="h-9" {...field} /></FormControl><FormMessage /></FormItem>)} />
                                    <FormField control={form.control} name={`deductions.${index}.ceilingCap`} render={({ field }) => (
                                        <FormItem>
                                            <div className="flex items-center justify-between">
                                                <FormLabel className="text-xs">Ceiling Cap (₹)</FormLabel>
                                                <span className="text-[9px] text-muted-foreground font-semibold">0 = No Cap</span>
                                            </div>
                                            <FormControl>
                                                <Input
                                                    type="number"
                                                    placeholder="0 (No Cap) or e.g. 15000"
                                                    className="h-9"
                                                    value={field.value !== undefined ? field.value : 0}
                                                    onChange={(e) => field.onChange(e.target.value === '' ? 0 : Math.max(0, Number(e.target.value)))}
                                                />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                     )} />
                                     {renderCeilingRules('deductions', index)}
                                     <FormField control={form.control} name={`deductions.${index}.isAttendanceBased`} render={({ field }) => (
                                        <FormItem className="flex items-center space-x-2 pb-2">
                                            <FormControl><Checkbox checked={field.value} onCheckedChange={field.onChange} /></FormControl>
                                            <div className='flex items-center gap-1'>
                                                <FormLabel className='font-normal text-xs'>Prorate?</FormLabel>
                                                <TooltipProvider>
                                                    <Tooltip>
                                                        <TooltipTrigger type='button'><HelpCircle className='h-3.5 w-3.5 text-muted-foreground' /></TooltipTrigger>
                                                        <TooltipContent><p className='max-w-xs'>If checked, this deduction will be prorated based on attendance.</p></TooltipContent>
                                                    </Tooltip>
                                                </TooltipProvider>
                                            </div>
                                        </FormItem>
                                    )} />
                                </div>
                            </div>
                        ))}
                    </CardContent>
                </Card>

                <DialogFooter>
                    <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
                    <Button type="submit" disabled={form.formState.isSubmitting}>{submitText}</Button>
                </DialogFooter>
            </form>
        </Form>
    )
}

function AddStructureDialog() {
    const { user } = useUser();
    const { toast } = useToast();
    const { addSalaryStructure } = useData();
    const [open, setOpen] = React.useState(false);
    const submissionInProgress = React.useRef(false);

    async function onSubmit(data: StructureFormValues) {
        if (submissionInProgress.current) return;
        submissionInProgress.current = true;
        try {
            if (!user) throw new Error('You must be signed in to create a salary structure.');
            await addSalaryStructure({ ...data, userId: user.uid });
            toast({ title: 'Success', description: 'New salary structure has been created.' });
            setOpen(false);
        } catch (error: unknown) {
            toast({ variant: 'destructive', title: 'Error', description: getErrorMessage(error, 'Failed to create salary structure.') });
        } finally {
            submissionInProgress.current = false;
        }
    }

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button>
                    <PlusCircle className="mr-2 h-4 w-4" />
                    Create Structure
                </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-4xl max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>Create New Salary Structure</DialogTitle>
                    <DialogDescription>
                        Define a new reusable set of rules for calculating salaries.
                    </DialogDescription>
                </DialogHeader>
                <StructureForm onSubmit={onSubmit} onCancel={() => setOpen(false)} submitText="Create Structure" />
            </DialogContent>
        </Dialog>
    );
}

function EditStructureDialog({ structure }: { structure: SalaryStructure }) {
    const { toast } = useToast();
    const { updateSalaryStructure } = useData();
    const [open, setOpen] = React.useState(false);
    const submissionInProgress = React.useRef(false);

    async function onSubmit(data: StructureFormValues) {
        if (submissionInProgress.current) return;
        submissionInProgress.current = true;
        try {
            await updateSalaryStructure(structure.id, data, structure.revision ?? 0);
            toast({ title: 'Success', description: 'Salary structure has been updated.' });
            setOpen(false);
        } catch (error: unknown) {
            toast({ variant: 'destructive', title: 'Error', description: getErrorMessage(error, 'Failed to update salary structure.') });
        } finally {
            submissionInProgress.current = false;
        }
    }

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button variant="outline" size="icon" className="h-8 w-8" disabled={structure.isLocked}>
                    <Edit className="h-4 w-4" />
                </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-4xl max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>Edit Salary Structure</DialogTitle>
                    <DialogDescription>Update the rules for the &quot;{structure.name}&quot; structure.</DialogDescription>
                </DialogHeader>
                <StructureForm initialValues={structure} onSubmit={onSubmit} onCancel={() => setOpen(false)} submitText="Save Changes" />
            </DialogContent>
        </Dialog>
    );
}

export default function SalaryStructuresTab() {
    const { salaryStructures, isLoading, deleteSalaryStructure, updateSalaryStructure, lockAllSalaryStructures, unlockAllSalaryStructures, isSuperAdmin, isExecutive, currentUserRole, currentUserProfile } = useData();
    const { toast } = useToast();
    const canManageStructures = !isSuperAdmin && !isExecutive &&
        hasPermission('canManageSalaryConfig', currentUserRole, currentUserProfile?.assignedDuties);
    const canLockStructures = currentUserRole === 'admin' && canManageStructures;
    const [pendingStructureIds, setPendingStructureIds] = React.useState<ReadonlySet<string>>(() => new Set());
    const pendingStructureIdsRef = React.useRef(new Set<string>());
    const [isUpdatingAll, setIsUpdatingAll] = React.useState(false);
    const updateAllInProgress = React.useRef(false);

    const handleToggleActive = async (structureId: string, isActive: boolean) => {
        if (pendingStructureIdsRef.current.has(structureId)) return;
        pendingStructureIdsRef.current.add(structureId);
        setPendingStructureIds(new Set(pendingStructureIdsRef.current));
        try {
            await updateSalaryStructure(structureId, { isActive });
            toast({ title: 'Success', description: `Structure has been ${isActive ? 'enabled' : 'disabled'}.` });
        } catch (error: unknown) {
            toast({ variant: 'destructive', title: 'Error', description: getErrorMessage(error, 'Failed to update status.') });
        } finally {
            pendingStructureIdsRef.current.delete(structureId);
            setPendingStructureIds(new Set(pendingStructureIdsRef.current));
        }
    };

    const handleLock = async (structureId: string, lock: boolean) => {
        if (pendingStructureIdsRef.current.has(structureId)) return;
        pendingStructureIdsRef.current.add(structureId);
        setPendingStructureIds(new Set(pendingStructureIdsRef.current));
        try {
            await updateSalaryStructure(structureId, { isLocked: lock });
            toast({ title: 'Success', description: `Structure has been ${lock ? 'locked' : 'unlocked'}.` });
        } catch (error: unknown) {
            toast({ variant: 'destructive', title: 'Error', description: getErrorMessage(error, 'Failed to update lock status.') });
        } finally {
            pendingStructureIdsRef.current.delete(structureId);
            setPendingStructureIds(new Set(pendingStructureIdsRef.current));
        }
    };

    const handleDelete = async (structureId: string) => {
        if (pendingStructureIdsRef.current.has(structureId)) return;
        pendingStructureIdsRef.current.add(structureId);
        setPendingStructureIds(new Set(pendingStructureIdsRef.current));
        try {
            await deleteSalaryStructure(structureId);
            toast({ title: 'Success', description: 'Salary structure has been deleted.' });
        } catch (error: unknown) {
            toast({ variant: 'destructive', title: 'Error', description: getErrorMessage(error, 'Failed to delete salary structure.') });
        } finally {
            pendingStructureIdsRef.current.delete(structureId);
            setPendingStructureIds(new Set(pendingStructureIdsRef.current));
        }
    };

    const handleToggleAll = async (lock: boolean) => {
        if (updateAllInProgress.current) return;
        updateAllInProgress.current = true;
        setIsUpdatingAll(true);
        try {
            if (lock) {
                await lockAllSalaryStructures();
            } else {
                await unlockAllSalaryStructures();
            }
            toast({ title: 'Success', description: lock ? 'All salary structures have been locked.' : 'All salary structures have been unlocked.' });
        } catch (error: unknown) {
            toast({ variant: 'destructive', title: 'Error', description: getErrorMessage(error, 'Failed to update salary structure locks.') });
        } finally {
            updateAllInProgress.current = false;
            setIsUpdatingAll(false);
        }
    };


    return (
        <Card>
            <CardHeader>
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <CardTitle>Salary Structures</CardTitle>
                        <CardDescription>
                            Create and manage templates for salary calculation. Inactive structures will not appear in processing forms.
                        </CardDescription>
                    </div>
                    <div className='flex items-center gap-2 mt-4 sm:mt-0'>
                        {canLockStructures && (
                            <>
                                <Button size="sm" variant="destructive" onClick={() => handleToggleAll(true)} disabled={isUpdatingAll}><Lock className="mr-2 h-4 w-4" /> Lock All</Button>
                                <Button size="sm" variant="outline" onClick={() => handleToggleAll(false)} disabled={isUpdatingAll}><Unlock className="mr-2 h-4 w-4" /> Unlock All</Button>
                            </>
                        )}
                        {canManageStructures && <AddStructureDialog />}
                    </div>
                </div>
            </CardHeader>
            <CardContent>
                <div className="space-y-4">
                    {isLoading ? <p>Loading structures...</p>
                        : salaryStructures && salaryStructures.length > 0 ? (
                            salaryStructures.map(structure => (
                                <div key={structure.id} className={cn("border p-4 rounded-md flex items-start justify-between transition-opacity", !(structure.isActive ?? true) && "opacity-60 bg-muted/30")}>
                                    <div className="flex-1">
                                        <div className="flex items-center gap-2">
                                            <p className="font-semibold flex items-center gap-2">{structure.isLocked && <Lock className='h-3 w-3 text-destructive' />} {structure.name}</p>
                                            {!(structure.isActive ?? true) && <Badge variant="outline">Disabled</Badge>}
                                        </div>
                                        <div className="flex items-center gap-2 flex-wrap mt-2">
                                            <Badge variant={structure.paymentMode === 'Grant-in-Aid' ? 'destructive' : 'secondary'}>{structure.paymentMode}</Badge>
                                            {structure.paymentMode === 'Grant-in-Aid' && (
                                                <div className='flex items-center gap-1 text-xs text-muted-foreground'>
                                                    <span>Govt: {structure.predefinedGovernmentShare}%</span>
                                                    <ArrowRight className='h-3 w-3' />
                                                    <span>SGPC Ledger: {structure.predefinedSgpcShare}%</span>
                                                </div>
                                            )}
                                            {structure.enableContractTypeIncrements !== false && structure.eligibleContractTypesForIncrement && structure.eligibleContractTypesForIncrement.length > 0 ? (
                                                <Badge variant="outline" className="text-[10px] bg-emerald-50 text-emerald-700 border-emerald-200 gap-1 font-semibold">
                                                    <TrendingUp className="h-3 w-3" />
                                                    Increments: {structure.eligibleContractTypesForIncrement.join(', ')}
                                                </Badge>
                                            ) : (
                                                <Badge variant="outline" className="text-[10px] bg-slate-50 text-slate-600 border-slate-200">
                                                    Increments: Regular, Contract
                                                </Badge>
                                            )}
                                            {structure.earnings?.filter(e => Boolean(e.ceilingCap && e.ceilingCap > 0)).map(e => (
                                                <Badge key={e.id} variant="outline" className="text-[10px] bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-300 font-semibold">
                                                    Cap {e.name}: ₹{e.ceilingCap?.toLocaleString('en-IN')}
                                                </Badge>
                                            ))}
                                            {structure.deductions?.filter(d => Boolean(d.ceilingCap && d.ceilingCap > 0)).map(d => (
                                                <Badge key={d.id} variant="outline" className="text-[10px] bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 border-sky-300 font-semibold">
                                                    Cap {d.name}: ₹{d.ceilingCap?.toLocaleString('en-IN')}
                                                </Badge>
                                            ))}
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <div className="flex items-center space-x-2 mr-4 bg-muted/50 p-1.5 px-3 rounded-full border">
                                            <Switch
                                                id={`active-${structure.id}`}
                                                checked={structure.isActive ?? true}
                                                onCheckedChange={(checked) => handleToggleActive(structure.id, checked)}
                                                disabled={!canManageStructures || structure.isLocked || pendingStructureIds.has(structure.id)}
                                            />
                                            <Label htmlFor={`active-${structure.id}`} className="text-xs font-bold cursor-pointer">
                                                {(structure.isActive ?? true) ? 'Enabled' : 'Disabled'}
                                            </Label>
                                        </div>
                                        {canLockStructures && (
                                            structure.isLocked ? (
                                            <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => handleLock(structure.id, false)} disabled={pendingStructureIds.has(structure.id)}><Unlock className="h-4 w-4" /></Button>
                                            ) : (
                                            <Button variant="destructive" size="icon" className="h-8 w-8" onClick={() => handleLock(structure.id, true)} disabled={pendingStructureIds.has(structure.id)}><Lock className="h-4 w-4" /></Button>
                                            )
                                        )}
                                        {canManageStructures && (
                                            <>
                                                <EditStructureDialog structure={structure} />
                                                <AlertDialog>
                                                    <AlertDialogTrigger asChild>
                                                        <Button variant="destructive" size="icon" className="h-8 w-8" disabled={structure.isLocked || pendingStructureIds.has(structure.id)}>
                                                            <Trash2 className="h-4 w-4" />
                                                        </Button>
                                                    </AlertDialogTrigger>
                                                    <AlertDialogContent>
                                                        <AlertDialogHeader>
                                                            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                                                            <AlertDialogDescription>
                                                                This will permanently delete the &quot;{structure.name}&quot; structure. This cannot be undone.
                                                            </AlertDialogDescription>
                                                        </AlertDialogHeader>
                                                        <AlertDialogFooter>
                                                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                                                            <AlertDialogAction onClick={() => handleDelete(structure.id)} disabled={pendingStructureIds.has(structure.id)}>Delete</AlertDialogAction>
                                                        </AlertDialogFooter>
                                                    </AlertDialogContent>
                                                </AlertDialog>
                                            </>
                                        )}
                                    </div>
                                </div>
                            ))
                        ) : (
                            <p className="text-sm text-muted-foreground text-center py-8">No salary structures created yet.</p>
                        )}
                </div>
            </CardContent>
        </Card>
    );
}
