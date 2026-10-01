'use client';

import * as React from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AddExpenseDialog } from '@/components/expenses/add-expense-dialog';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ExpensesTable } from '@/components/expenses/expenses-table';
import { EditExpenseDialog } from '@/components/expenses/edit-expense-dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Trash2, ShoppingBag, Receipt, ArrowUpRight, Clock, CheckCircle2, Wallet, FileCheck, CalendarDays, Search, X } from 'lucide-react';
import { format, startOfMonth, isWithinInterval, startOfDay, endOfDay, parseISO } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { PurchaseOrderClient } from './purchase-order-client';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import Image from 'next/image';
import { SignatureMatrixTab } from './signature-matrix-tab';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

import { hasPermission } from '@/lib/permission-presets';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
});

export function BillManagementClient() {
  const { expenses, getEntityName, deleteExpense, bills, parties, currentUserProfile, purchaseOrders, currentUserRole } = useData();
  const { toast } = useToast();
  
  const [startDate, setStartDate] = React.useState(format(startOfMonth(new Date()), 'yyyy-MM-dd'));
  const [endDate, setEndDate] = React.useState(format(new Date(), 'yyyy-MM-dd'));

  const isAdmin = currentUserRole === 'admin';
  const isBranch = currentUserRole === 'branch';

  // PERMISSION CHECK
  const can = (perm: string) => isAdmin || isBranch || hasPermission(perm, currentUserRole, currentUserProfile?.assignedDuties);
  
  const canAccessPurchaseWorkflow = can('canAccessPurchaseWorkflow');
  const canAccessDirectExpense = can('canManageBills');
  const canManageSignatureMatrix = can('canManageStaffProfiles');

  const dateInterval = React.useMemo(() => ({
    start: startOfDay(parseISO(startDate)),
    end: endOfDay(parseISO(endDate))
  }), [startDate, endDate]);

  const directExpenses = React.useMemo(() => {
    return (expenses || [])
        .filter(e => !e.poId)
        .filter(e => isWithinInterval(new Date(e.date), dateInterval))
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [expenses, dateInterval]);

  const stats = React.useMemo(() => {
    const pos = purchaseOrders || [];
    const exps = expenses || [];
    
    const openPOValue = pos
        .filter(po => !['Paid', 'Closed', 'Rejected by Branch', 'Rejected by Admin'].includes(po.status))
        .reduce((sum, po) => sum + (po.purchaseDetails?.items.reduce((s, i) => s + (i.quantity * i.rate), 0) || po.items.reduce((s, i) => s + i.estimatedAmount, 0)), 0);

    const pendingCount = pos.filter(po => ['Submitted', 'Awaiting Final Approval'].includes(po.status)).length;
    
    const rangeSpend = exps
        .filter(e => isWithinInterval(new Date(e.date), dateInterval))
        .reduce((sum, e) => sum + e.amount, 0);

    return {
        openPOValue,
        pendingCount,
        rangeSpend
    };
  }, [purchaseOrders, expenses, dateInterval]);

  const expenseColumns = React.useMemo(() => [
    { accessorKey: 'date', header: 'Date', cell: ({ row }: any) => format(new Date(row.original.date), 'dd MMM, yyyy') },
    { accessorKey: 'partyId', header: 'Expense For', cell: ({ row }: any) => getEntityName(row.original.partyId) },
    { accessorKey: 'description', header: 'Description' },
    { accessorKey: 'amount', header: 'Amount', cell: ({ row }: any) => currencyFormatter.format(row.original.amount) },
    { accessorKey: 'paymentMode', header: 'Payment Mode', cell: ({ row }: any) => <Badge variant="outline" className="text-[10px] font-black uppercase">{row.original.paymentMode}</Badge> },
    {
      id: 'actions',
      header: () => <div className="text-right">Actions</div>,
      cell: ({ row }: any) => {
        const expense = row.original;
        if (isAdmin) return <div className="text-right"><Badge variant="outline" className="text-[9px] font-black uppercase border-primary/20 text-primary">Auditor View</Badge></div>;
        
        if (!canAccessDirectExpense) {
          return <div className="text-right"><Badge variant="outline" className="text-[9px] font-black uppercase border-slate-200 text-slate-400">View Only</Badge></div>;
        }

        const handleDeleteExpense = async () => {
          try {
            await deleteExpense(expense.id, expense.userId);
            toast({ title: 'Expense Deleted', description: 'The expense record was successfully removed.' });
          } catch (e: any) {
            toast({ variant: 'destructive', title: 'Delete Failed', description: e.message || 'Failed to delete expense.' });
          }
        };

        return (
          <div className='flex items-center justify-end'>
            <EditExpenseDialog expense={expense} />
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="ghost" size="icon"><Trash2 className="h-4 w-4 text-destructive" /></Button>
              </AlertDialogTrigger>
              <AlertDialogContent className="rounded-3xl border-none shadow-2xl">
                <AlertDialogHeader>
                  <AlertDialogTitle className="text-xl font-black">Archive Record?</AlertDialogTitle>
                  <AlertDialogDescription className="text-sm font-medium">This will permanently remove this expense record from the branch ledger.</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel className="rounded-2xl font-bold">Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={handleDeleteExpense} className="rounded-2xl font-bold bg-destructive text-white shadow-lg">Confirm Delete</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        );
      },
    },
  ], [getEntityName, deleteExpense, isAdmin, canAccessDirectExpense]);

  const billColumns = React.useMemo(() => [
      { id: 'bill', header: 'Bill', cell: ({ row }: any) => (
          <a href={row.original.url} target="_blank" rel="noopener noreferrer">
              <Image src={row.original.url} alt="Bill" width={64} height={64} className="rounded-md object-cover border shadow-sm" />
          </a>
      ) },
      { accessorKey: 'expenseDescription', header: 'Expense Description' },
      { accessorKey: 'uploadDate', header: 'Upload Date', cell: ({ row }: any) => format(new Date(row.original.uploadDate), 'dd MMM, yyyy')},
      { accessorKey: 'status', header: 'Status', cell: ({ row }: any) => <Badge variant={row.original.status === 'Passed' ? 'default' : 'secondary'} className="text-[10px] font-black uppercase">{row.original.status}</Badge> }
  ], []);

  const expensesByParty = React.useMemo(() => {
    if (!directExpenses) return {};
    return directExpenses.reduce((acc: { [key: string]: any[] }, expense) => {
        const party = parties.find(p => p.id === expense.partyId);
        if (party && party.type !== 'Budget Head' && party.type !== 'Grant') {
            (acc[expense.partyId] = acc[expense.partyId] || []).push(expense);
        }
        return acc;
    }, {});
  }, [directExpenses, parties]);

  const expensesByBudget = React.useMemo(() => {
    if (!directExpenses) return {};
    return directExpenses.reduce((acc: { [key: string]: any[] }, expense) => {
        const party = parties.find(p => p.id === expense.partyId);
        if (party && (party.type === 'Budget Head' || party.type === 'Grant')) {
             (acc[expense.partyId] = acc[expense.partyId] || []).push(expense);
        }
        return acc;
    }, {});
  }, [directExpenses, parties]);

  const passedBills = React.useMemo(() => (bills || []).filter(b => b.status === 'Passed').map(b => ({...b, expenseDescription: getEntityName(expenses.find(e => e.id === b.expenseId)?.partyId || '')})), [bills, expenses, getEntityName]);
  const unpassedBills = React.useMemo(() => (bills || []).filter(b => b.status !== 'Passed' && b.status !== 'Rejected').map(b => ({...b, expenseDescription: getEntityName(expenses.find(e => e.id === b.expenseId)?.partyId || '')})), [bills, expenses, getEntityName]);
  const pendingPaymentExpenses = React.useMemo(() => (directExpenses || []).filter(e => e.paymentMode === 'To be Paid'), [directExpenses]);

  return (
    <div className="space-y-8 text-slate-900">
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-8">
        <div>
            <h1 className="text-4xl font-black tracking-tighter md:text-5xl">
                Procurement Hub
            </h1>
            <p className="text-muted-foreground font-medium mt-1 text-lg">Manage purchase workflows and historical expense records.</p>
        </div>
        
        <div className="flex flex-wrap items-center gap-4 bg-white dark:bg-slate-900 p-4 rounded-[2.5rem] border shadow-xl">
            <div className="grid gap-1.5 px-2">
                <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest ml-1">Audit window</Label>
                <div className="flex items-center gap-2">
                    <CalendarDays className="h-4 w-4 text-primary" />
                    <Input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} className="w-32 border-none bg-muted/50 rounded-xl h-10 text-xs font-bold shadow-inner" />
                    <span className="text-muted-foreground text-[10px] font-black">TO</span>
                    <Input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} className="w-32 border-none bg-muted/50 rounded-xl h-10 text-xs font-bold shadow-inner" />
                </div>
            </div>
            <div className="pl-2 border-l">
                {!isAdmin && canAccessDirectExpense && <AddExpenseDialog />}
            </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="rounded-[2.5rem] border-none shadow-xl bg-primary/5 border-primary/10 overflow-hidden group">
            <CardHeader className="pb-2">
                <CardTitle className="text-[10px] font-black uppercase tracking-widest text-primary/70 flex items-center gap-2">
                    <ShoppingBag className="h-3 w-3" /> Open Orders Value
                </CardTitle>
            </CardHeader>
            <CardContent>
                <div className="text-3xl font-black tracking-tighter text-slate-900">{currencyFormatter.format(stats.openPOValue)}</div>
                <div className="flex items-center gap-1 text-[10px] text-muted-foreground mt-1 font-bold uppercase">
                    <Clock className="h-3 w-3" />
                    <span>Active cycle</span>
                </div>
            </CardContent>
        </Card>
        <Card className="rounded-[2.5rem] border-none shadow-xl bg-amber-50 border-amber-100 overflow-hidden">
            <CardHeader className="pb-2">
                <CardTitle className="text-[10px] font-black uppercase tracking-widest text-amber-700 flex items-center gap-2">
                    <ArrowUpRight className="h-3 w-3" /> Awaiting Approval
                </CardTitle>
            </CardHeader>
            <CardContent>
                <div className="text-3xl font-black tracking-tighter text-amber-900">{stats.pendingCount} <span className="text-sm font-normal text-amber-700">Records</span></div>
                <div className="flex items-center gap-1 text-[10px] text-amber-700 mt-1 font-black uppercase">
                    <CheckCircle2 className="h-3 w-3" />
                    <span>Pending action</span>
                </div>
            </CardContent>
        </Card>
        <Card className="rounded-[2.5rem] border-none shadow-xl bg-white dark:bg-slate-900 overflow-hidden group">
            <CardHeader className="pb-2">
                <CardTitle className="text-[10px] font-black uppercase tracking-widest text-muted-foreground flex items-center gap-2"><Wallet className="h-3 w-3 text-primary" /> Period Spend</CardTitle>
            </CardHeader>
            <CardContent>
                <div className="text-3xl font-black tracking-tighter text-slate-900">{currencyFormatter.format(stats.rangeSpend)}</div>
                <div className="flex items-center gap-1 text-[10px] text-muted-foreground mt-1 font-bold uppercase tracking-widest">
                    Selected Window Audit
                </div>
            </CardContent>
        </Card>
      </div>

      <Tabs defaultValue={canAccessPurchaseWorkflow ? "purchase-workflow" : "direct-expense"} className="w-full space-y-4">
        <div className="w-full overflow-x-auto no-scrollbar py-1">
          <TabsList className="h-13 w-full bg-slate-100/90 dark:bg-slate-800/90 p-1.5 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between gap-1.5 backdrop-blur-md shadow-sm">
                {canAccessPurchaseWorkflow && (
                    <TabsTrigger value="purchase-workflow" className="flex-1 min-w-[150px] h-10 md:h-11 px-4 rounded-xl text-xs md:text-sm font-black data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-md flex items-center justify-center gap-2.5 shrink-0 sm:shrink">
                        <ShoppingBag className="h-4 w-4 md:h-4.5 md:w-4.5" />
                        <span>Purchase Workflow</span>
                    </TabsTrigger>
                )}
                {canAccessDirectExpense && (
                    <TabsTrigger value="direct-expense" className="flex-1 min-w-[150px] h-10 md:h-11 px-4 rounded-xl text-xs md:text-sm font-black data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-md flex items-center justify-center gap-2.5 shrink-0 sm:shrink">
                        <Receipt className="h-4 w-4 md:h-4.5 md:w-4.5" />
                        <span>Direct Expenses</span>
                    </TabsTrigger>
                )}
                {canManageSignatureMatrix && (
                    <TabsTrigger value="signature-matrix" className="flex-1 min-w-[150px] h-10 md:h-11 px-4 rounded-xl text-xs md:text-sm font-black data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-md flex items-center justify-center gap-2.5 shrink-0 sm:shrink">
                        <FileCheck className="h-4 w-4 md:h-4.5 md:w-4.5" />
                        <span>Signature Matrix</span>
                    </TabsTrigger>
                )}
          </TabsList>
        </div>

        {canAccessPurchaseWorkflow && (
            <TabsContent value="purchase-workflow" className="m-0 focus-visible:ring-0">
                <PurchaseOrderClient />
            </TabsContent>
        )}

        {canAccessDirectExpense && (
            <TabsContent value="direct-expense" className="m-0 focus-visible:ring-0">
                <div className="space-y-8">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                        <div>
                            <CardTitle className="text-xl font-black">Direct Expense Ledger</CardTitle>
                            <CardDescription className="font-medium">Small routine expenses not requiring a formal PO cycle.</CardDescription>
                        </div>
                    </div>
                    
                    <Tabs defaultValue="list" className="w-full space-y-6">
                        <div className="bg-muted/50 p-1 rounded-2xl inline-flex">
                            <TabsList className="bg-transparent border-none">
                                <TabsTrigger value="list" className="data-[state=active]:bg-background rounded-xl px-6 font-bold">All History</TabsTrigger>
                                <TabsTrigger value="by-party" className="data-[state=active]:bg-background rounded-xl px-6 font-bold">By Party</TabsTrigger>
                                <TabsTrigger value="by-budget" className="data-[state=active]:bg-background rounded-xl px-6 font-bold">By Budget</TabsTrigger>
                                <TabsTrigger value="bill-status" className="data-[state=active]:bg-background rounded-xl px-6 font-bold">Bill Status</TabsTrigger>
                            </TabsList>
                        </div>
                        
                        <TabsContent value="list" className="mt-0">
                            <Card className="rounded-[2.5rem] border-none shadow-xl overflow-hidden">
                                <CardContent className="p-0">
                                    <ExpensesTable columns={expenseColumns} data={directExpenses} isLoading={!expenses} />
                                </CardContent>
                            </Card>
                        </TabsContent>
                        
                        <TabsContent value="by-party" className="mt-0">
                            <div className="space-y-4">
                                {Object.keys(expensesByParty).length > 0 ? (
                                    <Accordion type="single" collapsible className="w-full space-y-3">
                                        {Object.keys(expensesByParty).map(partyId => (
                                            <AccordionItem value={partyId} key={partyId} className="border bg-white dark:bg-slate-900 rounded-[2rem] px-6 shadow-sm overflow-hidden">
                                                <AccordionTrigger className="hover:no-underline py-6">
                                                    <div className="flex items-center gap-4">
                                                        <div className="h-12 w-12 rounded-2xl bg-primary/10 flex items-center justify-center font-black text-primary text-xl shadow-inner">
                                                            {getEntityName(partyId).charAt(0)}
                                                        </div>
                                                        <div className="text-left">
                                                            <p className="font-black text-sm uppercase tracking-tight">{getEntityName(partyId)}</p>
                                                            <p className="text-[10px] font-black uppercase text-muted-foreground tracking-widest">{expensesByParty[partyId].length} transactions</p>
                                                        </div>
                                                    </div>
                                                </AccordionTrigger>
                                                <AccordionContent className="pb-6">
                                                    <ExpensesTable columns={expenseColumns} data={expensesByParty[partyId]} isLoading={!expenses} />
                                                </AccordionContent>
                                            </AccordionItem>
                                        ))}
                                    </Accordion>
                                ) : (
                                    <div className="p-20 text-center text-muted-foreground border-2 border-dashed rounded-[3rem] italic font-medium">No party expenses identified for this window.</div>
                                )}
                            </div>
                        </TabsContent>
                        
                        <TabsContent value="by-budget" className="mt-0">
                            <div className="space-y-4">
                                {Object.keys(expensesByBudget).length > 0 ? (
                                    <Accordion type="single" collapsible className="w-full space-y-3">
                                        {Object.keys(expensesByBudget).map(budgetId => (
                                            <AccordionItem value={budgetId} key={budgetId} className="border bg-white dark:bg-slate-900 rounded-[2rem] px-6 shadow-sm overflow-hidden">
                                                <AccordionTrigger className="hover:no-underline py-6">
                                                    <div className="flex items-center gap-4">
                                                        <div className="h-12 w-12 rounded-2xl bg-amber-100 flex items-center justify-center font-bold text-amber-700 shadow-inner">
                                                            <Wallet className="h-6 w-6" />
                                                        </div>
                                                        <div className="text-left">
                                                            <p className="font-black text-sm uppercase tracking-tight">{getEntityName(budgetId)}</p>
                                                            <p className="text-[10px] font-black uppercase text-muted-foreground tracking-widest">{expensesByBudget[budgetId].length} records</p>
                                                        </div>
                                                    </div>
                                                </AccordionTrigger>
                                                <AccordionContent className="pb-6">
                                                    <ExpensesTable columns={expenseColumns} data={expensesByBudget[budgetId]} isLoading={!expenses} />
                                                </AccordionContent>
                                            </AccordionItem>
                                        ))}
                                    </Accordion>
                                ) : (
                                    <div className="p-20 text-center text-muted-foreground border-2 border-dashed rounded-[3rem] italic font-medium">No budget-linked expenses found for this window.</div>
                                )}
                            </div>
                        </TabsContent>
                        
                        <TabsContent value="bill-status" className="mt-0 space-y-6">
                            <Tabs defaultValue="passed" className="space-y-6">
                                <TabsList className="bg-muted p-1 rounded-xl">
                                    <TabsTrigger value="passed" className="rounded-lg px-6 font-bold">Passed Bills</TabsTrigger>
                                    <TabsTrigger value="unpassed" className="rounded-lg px-6 font-bold">Unpassed</TabsTrigger>
                                    <TabsTrigger value="pending-payment" className="rounded-lg px-6 font-bold">Pending Payment</TabsTrigger>
                                </TabsList>
                                <TabsContent value="passed" className="m-0 focus-visible:ring-0">
                                    <Card className="rounded-[2.5rem] border-none shadow-xl overflow-hidden">
                                        <CardContent className="p-0">
                                            <ExpensesTable columns={billColumns} data={passedBills.filter(b => isWithinInterval(new Date(b.uploadDate), dateInterval))} isLoading={!bills} />
                                        </CardContent>
                                    </Card>
                                </TabsContent>
                                <TabsContent value="unpassed" className="m-0 focus-visible:ring-0">
                                    <Card className="rounded-[2.5rem] border-none shadow-xl overflow-hidden">
                                        <CardContent className="p-0">
                                            <ExpensesTable columns={billColumns} data={unpassedBills.filter(b => isWithinInterval(new Date(b.uploadDate), dateInterval))} isLoading={!bills} />
                                        </CardContent>
                                    </Card>
                                </TabsContent>
                                <TabsContent value="pending-payment" className="m-0 focus-visible:ring-0">
                                    <Card className="rounded-[2.5rem] border-none shadow-xl overflow-hidden">
                                        <CardContent className="p-0">
                                            <ExpensesTable columns={expenseColumns} data={pendingPaymentExpenses} isLoading={!expenses} />
                                        </CardContent>
                                    </Card>
                                </TabsContent>
                            </Tabs>
                        </TabsContent>
                    </Tabs>
                </div>
            </TabsContent>
        )}

        {canManageSignatureMatrix && (
            <TabsContent value="signature-matrix" className="m-0 focus-visible:ring-0">
                <SignatureMatrixTab />
            </TabsContent>
        )}
      </Tabs>
    </div>
  );
}