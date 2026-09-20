

'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useData } from '@/context/data-context';
import type { Salary, Employee, EarningComponent, DeductionComponent, SalaryStructure } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { Loader2, Download, FileSpreadsheet, PlusCircle, Trash2 } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter as SummaryFooter } from '@/components/ui/table';
import { format, getYear, getMonth } from 'date-fns';
import jsPDF from 'jspdf';
import { generateSecurePdf } from '@/lib/secure-export';
import { firestore } from '@/firebase/firebase';
import 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { useForm, useFieldArray, FormProvider } from 'react-hook-form';
import { Form, FormControl, FormField, FormItem, FormMessage, FormLabel } from '@/components/ui/form';
import { Checkbox } from '@/components/ui/checkbox';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';

interface ArrearsSummary {
    month: number;
    year: number;
    oldNet: number;
    revisedNet: number;
    difference: number;
}

const currencyFormatter = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
});

const earningComponentSchema = z.object({
  id: z.string(),
  name: z.string(),
  isCustom: z.boolean(),
  calculationType: z.enum(['Fixed', 'Percentage']),
  value: z.coerce.number(),
  isAttendanceBased: z.boolean(),
});

const deductionComponentSchema = z.object({
  id: z.string(),
  name: z.string(),
  isCustom: z.boolean(),
  calculationType: z.enum(['Fixed', 'Percentage']),
  value: z.coerce.number(),
});

const salaryComponentsSchema = z.object({
  earnings: z.array(earningComponentSchema),
  deductions: z.array(deductionComponentSchema),
});

const arrearsFormSchema = z.object({
  oldComponents: salaryComponentsSchema,
  revisedComponents: salaryComponentsSchema,
});

type ArrearsFormValues = z.infer<typeof arrearsFormSchema>;

const SalaryComponentForm = ({ formType, control }: { formType: 'oldComponents' | 'revisedComponents', control: any }) => {
    const { fields: earningsFields, append: appendEarning, remove: removeEarning } = useFieldArray({ control, name: `${formType}.earnings` });
    const { fields: deductionsFields, append: appendDeduction, remove: removeDeduction } = useFieldArray({ control, name: `${formType}.deductions` });
  
    return (
      <div className="space-y-4">
        <Card>
          <CardHeader className='flex-row items-center justify-between'>
            <CardTitle className='text-base'>Earnings</CardTitle>
            <Button type="button" size="sm" variant="outline" onClick={() => appendEarning({ id: uuidv4(), name: '', isCustom: true, value: 0, isAttendanceBased: false, calculationType: 'Fixed' })}>Add Earning</Button>
          </CardHeader>
          <CardContent className="space-y-2">
            {earningsFields.map((field, index) => (
              <div key={field.id} className='flex items-end gap-2'>
                {(field as any).isCustom ? <FormField control={control} name={`${formType}.earnings.${index}.name`} render={({ field }) => (<FormItem className='flex-1'><FormControl><Input placeholder='Custom Earning' {...field} /></FormControl></FormItem>)} /> : <p className='flex-1 py-2 text-sm'>{(field as any).name}</p>}
                <FormField control={control} name={`${formType}.earnings.${index}.value`} render={({ field }) => (<FormItem><FormControl><Input type="number" {...field} className="w-24" /></FormControl></FormItem>)} />
                <FormField control={control} name={`${formType}.earnings.${index}.calculationType`} render={({ field: selectField }) => (<FormItem><Select onValueChange={selectField.onChange} value={selectField.value}><FormControl><SelectTrigger className="w-28"><SelectValue /></SelectTrigger></FormControl><SelectContent><SelectItem value="Fixed">Fixed</SelectItem><SelectItem value="Percentage">%</SelectItem></SelectContent></Select></FormItem>)} />
                <FormField control={control} name={`${formType}.earnings.${index}.isAttendanceBased`} render={({ field: checkboxField }) => (<FormItem className="flex items-center space-x-2 pb-1"><FormControl><Checkbox checked={checkboxField.value} onCheckedChange={checkboxField.onChange} /></FormControl><FormLabel className='font-normal text-xs'>Prorate</FormLabel></FormItem>)} />
                <Button type="button" variant="ghost" size="icon" className='h-9 w-9' onClick={() => removeEarning(index)}><Trash2 className='h-4 w-4 text-destructive' /></Button>
              </div>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className='flex-row items-center justify-between'>
            <CardTitle className='text-base'>Deductions</CardTitle>
            <Button type="button" size="sm" variant="outline" onClick={() => appendDeduction({ id: uuidv4(), name: '', isCustom: true, value: 0, calculationType: 'Fixed' })}>Add Deduction</Button>
          </CardHeader>
          <CardContent className="space-y-2">
            {deductionsFields.map((field, index) => (
              <div key={field.id} className='flex items-end gap-2'>
                {(field as any).isCustom ? <FormField control={control} name={`${formType}.deductions.${index}.name`} render={({ field }) => (<FormItem className='flex-1'><FormControl><Input placeholder='Custom Deduction' {...field} /></FormControl></FormItem>)} /> : <p className='flex-1 py-2 text-sm'>{(field as any).name}</p>}
                <FormField control={control} name={`${formType}.deductions.${index}.value`} render={({ field }) => (<FormItem><FormControl><Input type="number" {...field} className="w-24" /></FormControl></FormItem>)} />
                <FormField control={control} name={`${formType}.deductions.${index}.calculationType`} render={({ field: selectField }) => (<FormItem><Select onValueChange={selectField.onChange} value={selectField.value}><FormControl><SelectTrigger className="w-28"><SelectValue /></SelectTrigger></FormControl><SelectContent><SelectItem value="Fixed">Fixed</SelectItem><SelectItem value="Percentage">%</SelectItem></SelectContent></Select></FormItem>)} />
                <Button type="button" variant="ghost" size="icon" className='h-9 w-9' onClick={() => removeDeduction(index)}><Trash2 className='h-4 w-4 text-destructive' /></Button>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    );
};


export default function ArrearsTab() {
    const { employees, salaries, salaryStructures, employeeGroups } = useData();
    const { toast } = useToast();
    
    const [employeeId, setEmployeeId] = React.useState('');
    const [startMonth, setStartMonth] = React.useState(1);
    const [startYear, setStartYear] = React.useState(getYear(new Date()));
    const [endMonth, setEndMonth] = React.useState(getMonth(new Date()) + 1);
    const [endYear, setEndYear] = React.useState(getYear(new Date()));
    const [groupFilter, setGroupFilter] = React.useState('all');

    const [isCalculating, setIsCalculating] = React.useState(false);
    const [arrearsSummary, setArrearsSummary] = React.useState<ArrearsSummary[]>([]);
    const [showCalculationForms, setShowCalculationForms] = React.useState(false);
    
    const form = useForm<ArrearsFormValues>({
        defaultValues: {
            oldComponents: { earnings: [], deductions: [] },
            revisedComponents: { earnings: [], deductions: [] },
        }
    });
    
    const filteredEmployees = React.useMemo(() => {
        let sortedEmployees = [...employees].sort((a,b) => (a.srNo || 9999) - (b.srNo || 9999));
        if (groupFilter === 'all') {
            return sortedEmployees;
        }
        if (groupFilter === 'unassigned') {
            return sortedEmployees.filter(e => !e.groupId);
        }
        return sortedEmployees.filter(e => e.groupId === groupFilter);
    }, [employees, groupFilter]);

    const selectedEmployee = React.useMemo(() => employees.find(e => e.id === employeeId), [employees, employeeId]);

    const oldSalariesInRange = React.useMemo(() => {
        if (!employeeId) return [];
        return salaries.filter(s => 
            s.employeeId === employeeId && s.status === 'approved' &&
            new Date(s.year, s.month - 1) >= new Date(startYear, startMonth - 1) &&
            new Date(s.year, s.month - 1) <= new Date(endYear, endMonth - 1)
        );
    }, [salaries, employeeId, startYear, startMonth, endYear, endMonth]);

    const handlePrepareCalculation = () => {
        if (!employeeId) {
            toast({ variant: 'destructive', title: 'Error', description: 'Please select an employee.' });
            return;
        }
        if (oldSalariesInRange.length === 0) {
            toast({ variant: 'destructive', title: 'No Approved Salaries', description: 'No approved salary records found for this employee in the selected date range. Arrears can only be calculated on past approved salaries.' });
            setShowCalculationForms(false);
            return;
        }

        const latestSal = oldSalariesInRange[oldSalariesInRange.length - 1];
        const structure = salaryStructures.find(s => s.id === selectedEmployee?.salaryStructureId);
        
        const defaultEarnings = latestSal?.earnings?.length 
            ? latestSal.earnings.map(e => ({ ...e, calculationType: 'Fixed' as const }))
            : (structure?.earnings?.map(e => ({ ...e })) || []);
            
        const defaultDeductions = latestSal?.deductions?.length
            ? latestSal.deductions.map(d => ({ ...d, calculationType: 'Fixed' as const }))
            : (structure?.deductions?.map(d => ({ ...d })) || []);

        form.reset({
            oldComponents: { earnings: defaultEarnings, deductions: defaultDeductions },
            revisedComponents: { earnings: defaultEarnings, deductions: defaultDeductions },
        });

        setShowCalculationForms(true);
    };

    React.useEffect(() => {
        setEmployeeId('');
        setShowCalculationForms(false);
        setArrearsSummary([]);
    }, [groupFilter]);


    const totals = React.useMemo(() => {
        return arrearsSummary.reduce((acc, curr) => {
            acc.oldTotal += curr.oldNet;
            acc.revisedTotal += curr.revisedNet;
            acc.differenceTotal += curr.difference;
            return acc;
        }, { oldTotal: 0, revisedTotal: 0, differenceTotal: 0 });
    }, [arrearsSummary]);

    const handleCalculate = (formValues: ArrearsFormValues) => {
        setIsCalculating(true);
        if (!selectedEmployee) {
             toast({ variant: 'destructive', title: 'Error', description: 'Employee not found.' });
             setIsCalculating(false);
             return;
        }
        
        const calculateNetSalary = (
            baseSalary: number, 
            payableDays: number, 
            totalDays: number, 
            components: any
        ): number => {
            const prorate = (amount: number, isProrated: boolean) => isProrated ? (amount / totalDays) * payableDays : amount;
            
            const proratedRevisedBasic = prorate(baseSalary, true);
            
            let revisedGross = proratedRevisedBasic;
            
            components.earnings.forEach((earning: any) => {
                const earningAmount = earning.calculationType === 'Percentage' ? (baseSalary * earning.value / 100) : earning.value;
                revisedGross += prorate(earningAmount, earning.isAttendanceBased);
            });

            let revisedDeductions = 0;
            components.deductions.forEach((deduction: any) => {
                 let deductionAmount = 0;
                if (deduction.name.toLowerCase() === 'epf') {
                     const epfBase = Math.min(baseSalary, 15000);
                     deductionAmount = prorate(epfBase * (deduction.value / 100), true);
                } else if (deduction.name.toLowerCase() === 'esi') {
                    if (baseSalary <= 21000) {
                        const grossForEsi = baseSalary + (components.earnings.find((e: any) => e.name.toLowerCase() === 'hra')?.value || 0) + (components.earnings.find((e: any) => e.name.toLowerCase() === 'da')?.value || 0);
                        deductionAmount = prorate(grossForEsi * (deduction.value / 100), true);
                    }
                } else {
                    deductionAmount = deduction.calculationType === 'Percentage' ? (baseSalary * deduction.value / 100) : deduction.value;
                }
                revisedDeductions += deductionAmount;
            });
            
            return revisedGross - revisedDeductions;
        };


        const newSummary: ArrearsSummary[] = oldSalariesInRange.map(oldSalary => {
            const oldNet = calculateNetSalary(oldSalary.baseAmount, oldSalary.payableDays, oldSalary.totalDays, formValues.oldComponents);
            const revisedNet = calculateNetSalary(oldSalary.baseAmount, oldSalary.payableDays, oldSalary.totalDays, formValues.revisedComponents);
            
            return {
                month: oldSalary.month,
                year: oldSalary.year,
                oldNet: oldNet,
                revisedNet: revisedNet,
                difference: revisedNet - oldNet,
            };
        });

        setArrearsSummary(newSummary);
        setIsCalculating(false);
    };

    const handleDownload = async (formatType: 'pdf' | 'excel') => {
        if (arrearsSummary.length === 0) {
            toast({ variant: 'destructive', title: 'Error', description: 'No data to download.' });
            return;
        }
        
        const head = [['Month/Year', 'Old Net Salary', 'Revised Net Salary', 'Difference']];
        const body = arrearsSummary.map(s => [
            `${s.month}/${s.year}`,
            currencyFormatter.format(s.oldNet),
            currencyFormatter.format(s.revisedNet),
            currencyFormatter.format(s.difference),
        ]);
        const foot = [['Total', currencyFormatter.format(totals.oldTotal), currencyFormatter.format(totals.revisedTotal), currencyFormatter.format(totals.differenceTotal)]];
        
        if (formatType === 'pdf') {
            const doc = new jsPDF();
            doc.text('Salary Arrears Report', 14, 15);
            doc.text(`Employee: ${selectedEmployee?.name}`, 14, 22);
             (doc as any).autoTable({ head, body, foot, startY: 30, theme: 'grid' });
             await generateSecurePdf(firestore, doc, 'Document Export', (typeof currentUser !== 'undefined' ? currentUser?.uid : (typeof user !== 'undefined' ? user?.uid : 'Unknown')), (typeof currentUserProfile !== 'undefined' ? currentUserProfile?.branchId : 'Unknown'), { approvalStatus: 'Draft' });
        doc.save('arrears_report.pdf');
        } else {
             const ws = XLSX.utils.aoa_to_sheet([...head, ...body, ...foot]);
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, 'Arrears Report');
            XLSX.writeFile(wb, 'arrears_report.xlsx');
        }
    };


    return (
        <div className="space-y-6">
            <Card>
                <CardHeader>
                    <CardTitle>Retrospective Salary Arrears</CardTitle>
                    <CardDescription>
                        Select an employee and date range, then define the old and revised salary rules to calculate arrears.
                    </CardDescription>
                </CardHeader>
                <CardContent className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                    <div className="grid gap-2">
                        <Label>Filter by Group</Label>
                        <Select value={groupFilter} onValueChange={setGroupFilter}>
                            <SelectTrigger><SelectValue placeholder="Select Group" /></SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">All Groups</SelectItem>
                                <SelectItem value="unassigned">Unassigned</SelectItem>
                                {employeeGroups.map(g => (
                                    <SelectItem key={g.id} value={g.id}>{g.srNo}. {g.name}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="grid gap-2">
                        <Label>Employee</Label>
                        <Select value={employeeId} onValueChange={setEmployeeId}>
                            <SelectTrigger><SelectValue placeholder="Select Employee" /></SelectTrigger>
                            <SelectContent>
                                {filteredEmployees.map(e => <SelectItem key={e.id} value={e.id}>{e.srNo}. {e.name}</SelectItem>)}
                            </SelectContent>
                        </Select>
                    </div>
                     <div className="grid grid-cols-2 gap-2">
                        <div className='grid gap-2'><Label>From Month</Label><Select value={String(startMonth)} onValueChange={v => setStartMonth(Number(v))}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{Array.from({length:12}, (_,i)=><SelectItem key={i+1} value={String(i+1)}>{i+1}</SelectItem>)}</SelectContent></Select></div>
                        <div className='grid gap-2'><Label>From Year</Label><Input type="number" value={startYear} onChange={e => setStartYear(Number(e.target.value))} /></div>
                     </div>
                     <div className="grid grid-cols-2 gap-2">
                        <div className='grid gap-2'><Label>To Month</Label><Select value={String(endMonth)} onValueChange={v => setEndMonth(Number(v))}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{Array.from({length:12}, (_,i)=><SelectItem key={i+1} value={String(i+1)}>{i+1}</SelectItem>)}</SelectContent></Select></div>
                        <div className='grid gap-2'><Label>To Year</Label><Input type="number" value={endYear} onChange={e => setEndYear(Number(e.target.value))} /></div>
                     </div>
                </CardContent>
                <CardFooter>
                    <Button onClick={handlePrepareCalculation} disabled={!employeeId}>Prepare for Calculation</Button>
                </CardFooter>
            </Card>

            {showCalculationForms && (
                <FormProvider {...form}>
                    <form onSubmit={form.handleSubmit(handleCalculate)}>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
                            <div>
                                <h3 className="text-lg font-semibold mb-2">Old Salary Components</h3>
                                <SalaryComponentForm formType="oldComponents" control={form.control} />
                            </div>
                            <div>
                                <h3 className="text-lg font-semibold mb-2">Revised Salary Components</h3>
                                <SalaryComponentForm formType="revisedComponents" control={form.control} />
                            </div>
                        </div>
                        <Button type="submit" disabled={isCalculating}>
                            {isCalculating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                            Calculate Arrears
                        </Button>
                    </form>
                </FormProvider>
            )}


            {arrearsSummary.length > 0 && (
                <Card>
                    <CardHeader>
                        <CardTitle>Arrears Calculation Summary</CardTitle>
                        <div className='flex gap-2 mt-2'>
                             <Button onClick={() => handleDownload('pdf')} variant="outline" size="sm"><Download className="mr-2 h-4 w-4" /> PDF</Button>
                             <Button onClick={() => handleDownload('excel')} variant="outline" size="sm"><FileSpreadsheet className="mr-2 h-4 w-4" /> Excel</Button>
                        </div>
                    </CardHeader>
                    <CardContent>
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Month/Year</TableHead>
                                    <TableHead className='text-right'>Old Net Salary</TableHead>
                                    <TableHead className='text-right'>Revised Net Salary</TableHead>
                                    <TableHead className='text-right'>Difference (Arrears)</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {arrearsSummary.map((item, index) => (
                                    <TableRow key={index}>
                                        <TableCell>{item.month}/{item.year}</TableCell>
                                        <TableCell className='text-right'>{currencyFormatter.format(item.oldNet)}</TableCell>
                                        <TableCell className='text-right'>{currencyFormatter.format(item.revisedNet)}</TableCell>
                                        <TableCell className='text-right font-semibold'>{currencyFormatter.format(item.difference)}</TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                            <SummaryFooter>
                                <TableRow>
                                    <TableCell className="font-bold">Total</TableCell>
                                    <TableCell className="text-right font-bold">{currencyFormatter.format(totals.oldTotal)}</TableCell>
                                    <TableCell className="text-right font-bold">{currencyFormatter.format(totals.revisedTotal)}</TableCell>
                                    <TableCell className="text-right font-bold text-lg">{currencyFormatter.format(totals.differenceTotal)}</TableCell>
                                </TableRow>
                            </SummaryFooter>
                        </Table>
                    </CardContent>
                </Card>
            )}
        </div>
    );
}

