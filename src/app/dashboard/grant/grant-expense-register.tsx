'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import type { Expense, Party } from '@/lib/types';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from '@/components/ui/table';
import { AddExpenseToGrantDialog } from './add-expense-to-grant-dialog';
import { format } from 'date-fns';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Trash2, Lock, Unlock, FileText, CheckCircle2, AlertCircle } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { hasPermission } from '@/lib/permission-presets';
import { integerDecimalFormatter as currencyFormatter } from '@/lib/indian-number-formatters';


export const GrantExpenseRegister = ({ grant, dateRange }: { grant?: Party; dateRange?: { from: string; to: string } }) => {
    const { expenses, deleteExpense, updateExpense, currentUserRole, currentUserProfile } = useData();
    const { toast } = useToast();
    const effectiveRole = currentUserRole || currentUserProfile?.role || 'user';
    const isAdmin = effectiveRole === 'admin';
    const isBranch = effectiveRole === 'branch';
    const canManageGrants = hasPermission('canManageGrants', effectiveRole, currentUserProfile?.assignedDuties);
    
    const grantExpenses = React.useMemo(() => {
        if (!grant) return [];
        return (expenses || []).filter(e => e.partyId === grant.id && (!dateRange || (String(e.date || '').slice(0, 10) >= dateRange.from && String(e.date || '').slice(0, 10) <= dateRange.to))).sort((a,b) => (a.srNo || 0) - (b.srNo || 0));
    }, [expenses, grant?.id, dateRange?.from, dateRange?.to]);
    
    const totalUtilized = grantExpenses.reduce((sum, e) => sum + e.amount, 0);

    if (!grant) return null;
    
    const utilized = grant.utilizedAmount || 0;
    const total = grant.preapprovedAmount || 0;
    const balance = grant.nature === 'Income' ? utilized - total : total - utilized;

    const handleDelete = async (expenseId: string, userId: string) => {
        try {
            await deleteExpense(expenseId, userId);
            toast({ title: "Success", description: "Expense has been deleted." });
        } catch (e: unknown) {
            toast({ variant: "destructive", title: "Error", description: (e instanceof Error ? e.message : String(e)) || "Could not delete expense." });
        }
    };

    const handleLockToggle = async (expense: Expense, lock: boolean) => {
        try {
            await updateExpense(expense.id, expense.userId, { isLocked: lock });
            toast({ title: "Success", description: `Expense has been ${lock ? 'locked' : 'unlocked'}.` });
        } catch (e: unknown) {
            toast({ variant: "destructive", title: "Error", description: (e instanceof Error ? e.message : String(e)) || "Could not update lock status." });
        }
    };

    return (
        <div className='space-y-8'>
            {dateRange && <p className="text-xs font-semibold text-muted-foreground">Showing transactions dated {dateRange.from} to {dateRange.to}. Lifetime grant allotment remains unchanged.</p>}
            <div className="grid gap-6 md:grid-cols-3">
                <Card className="bg-muted/20 border-none shadow-inner rounded-3xl p-6 flex flex-col justify-center">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest block mb-2">Portfolio Allotment</Label>
                    <p className="text-3xl font-black tracking-tighter text-slate-900">{currencyFormatter.format(grant.preapprovedAmount || 0)}</p>
                </Card>
                <Card className="bg-muted/20 border-none shadow-inner rounded-3xl p-6 flex flex-col justify-center">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest block mb-2">Realized Utilization</Label>
                    <p className="text-3xl font-black tracking-tighter text-red-600">{currencyFormatter.format(grant.utilizedAmount || 0)}</p>
                </Card>
                <Card className={cn("border-none shadow-inner rounded-3xl p-6 flex flex-col justify-center", balance >= 0 ? "bg-green-50" : "bg-red-50")}>
                    <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest block mb-2">Net Portfolio Position</Label>
                    <p className={cn("text-3xl font-black tracking-tighter", balance >= 0 ? 'text-green-600' : 'text-destructive')}>
                        {currencyFormatter.format(balance)}
                    </p>
                </Card>
            </div>

            <div className="flex items-center justify-between border-b pb-4">
                <div className="flex items-center gap-3">
                    <div className="h-8 w-8 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
                        <FileText className="h-4 w-4" />
                    </div>
                    <h3 className="font-black text-sm uppercase tracking-widest">Transaction Audit Trail</h3>
                </div>
                {!isAdmin && !grant.isLocked && canManageGrants && (
                    <AddExpenseToGrantDialog grant={grant} onAdd={() => {}} />
                )}
            </div>

            <div className="rounded-[2rem] border-2 border-dashed overflow-hidden">
                <Table>
                    <TableHeader className="bg-muted/50">
                        <TableRow className="border-none">
                            <TableHead className="pl-6 text-[10px] font-black uppercase w-12">#</TableHead>
                            <TableHead className="text-[10px] font-black uppercase">Date</TableHead>
                            <TableHead className="text-[10px] font-black uppercase">Official Ref</TableHead>
                            <TableHead className="text-[10px] font-black uppercase">Entity/Firm</TableHead>
                            <TableHead className="text-[10px] font-black uppercase">Bill No.</TableHead>
                            <TableHead className="text-[10px] font-black uppercase">Nature of Spend</TableHead>
                            <TableHead className="text-right text-[10px] font-black uppercase">Amount</TableHead>
                            <TableHead className="text-right pr-6 text-[10px] font-black uppercase">Audit</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {grantExpenses.length > 0 ? (
                            grantExpenses.map(exp => (
                                <TableRow key={exp.id} className="hover:bg-muted/10 border-muted/50 transition-colors">
                                    <TableCell className="pl-6 font-black text-xs text-muted-foreground">{exp.srNo}</TableCell>
                                    <TableCell className="font-bold text-xs">{format(new Date(exp.date), 'dd/MM/yy')}</TableCell>
                                    <TableCell className="font-mono text-[10px] uppercase font-bold text-primary">{exp.letterNo || 'DIRECT'}</TableCell>
                                    <TableCell className="font-black text-xs uppercase truncate max-w-[150px]">{exp.firmName || 'Internal'}</TableCell>
                                    <TableCell className="font-mono text-[10px]">{exp.billNo || 'N/A'}</TableCell>
                                    <TableCell className="text-xs font-medium text-muted-foreground truncate max-w-[200px]">{exp.description}</TableCell>
                                    <TableCell className="text-right font-black text-sm text-slate-900">{currencyFormatter.format(exp.amount)}</TableCell>
                                    <TableCell className="text-right pr-6">
                                        <div className="flex justify-end items-center gap-2">
                                            {isAdmin ? (
                                                <Button 
                                                    variant="ghost" 
                                                    size="icon" 
                                                    className={cn("h-8 w-8 rounded-full transition-colors", exp.isLocked ? "text-destructive hover:bg-destructive/10" : "text-green-600 hover:bg-green-100")}
                                                    onClick={() => handleLockToggle(exp, !exp.isLocked)}
                                                >
                                                    {exp.isLocked ? <Lock className="h-4 w-4" /> : <Unlock className="h-4 w-4" />}
                                                </Button>
                                            ) : (
                                                canManageGrants && (
                                                    <AlertDialog>
                                                        <AlertDialogTrigger asChild>
                                                            <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full text-destructive hover:bg-destructive/10" disabled={exp.isLocked || grant.isLocked}>
                                                                <Trash2 className="h-4 w-4" />
                                                            </Button>
                                                        </AlertDialogTrigger>
                                                        <AlertDialogContent className="rounded-3xl border-none shadow-2xl">
                                                            <AlertDialogHeader>
                                                                <AlertDialogTitle className="text-xl font-black">Archive Transaction?</AlertDialogTitle>
                                                                <AlertDialogDescription className="text-sm font-medium">This will permanently remove this expense from the grant register. Audit trails will be updated.</AlertDialogDescription>
                                                            </AlertDialogHeader>
                                                            <AlertDialogFooter>
                                                                <AlertDialogCancel className="rounded-2xl font-bold">Cancel</AlertDialogCancel>
                                                                <AlertDialogAction onClick={() => handleDelete(exp.id, exp.userId)} className="rounded-2xl font-bold bg-destructive text-white shadow-lg">Delete Entry</AlertDialogAction>
                                                            </AlertDialogFooter>
                                                        </AlertDialogContent>
                                                    </AlertDialog>
                                                )
                                            )}
                                        </div>
                                    </TableCell>
                                </TableRow>
                            ))
                        ) : (
                            <TableRow>
                                <TableCell colSpan={8} className="h-64 text-center text-muted-foreground italic">
                                    <AlertCircle className="h-10 w-10 mx-auto opacity-10 mb-4" />
                                    No logged utilization for this portfolio.
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                    {grantExpenses.length > 0 && (
                        <TableFooter className="bg-muted/30">
                            <TableRow className="border-none font-bold">
                                <TableCell colSpan={6} className="text-right py-4 text-[10px] font-black uppercase text-muted-foreground tracking-widest">Aggregate Utilization</TableCell>
                                <TableCell className="text-right font-black text-red-600">{currencyFormatter.format(totalUtilized)}</TableCell>
                                <TableCell></TableCell>
                            </TableRow>
                        </TableFooter>
                    )}
                </Table>
            </div>
        </div>
    )
}
