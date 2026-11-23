
'use client';

import * as React from 'react';
import { Button } from '@/components/ui/button';
import { ExpensesTable } from '@/components/expenses/expenses-table';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { AddExpenseDialog } from '@/components/expenses/add-expense-dialog';
import { useData } from '@/context/data-context';
import type { UserProfile, Bill, Expense } from '@/lib/types';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Filter, Download, Trash2, Printer, Lock, Unlock, PlusCircle, PenTool, ShieldCheck, AlertCircle, Search, ShieldAlert, CheckCircle2 } from 'lucide-react';
import { printBillSanctionLetter } from '@/lib/print-letter-service';
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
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
} from '@/components/ui/alert-dialog';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { format, startOfMonth, endOfMonth, isWithinInterval } from 'date-fns';
import { getSafeUsers } from '@/lib/getSafeUsers';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import Image from 'next/image';
import { useToast } from '@/hooks/use-toast';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { EditExpenseDialog } from '@/components/expenses/edit-expense-dialog';
import { AttachBillAndDocumentsDialog } from '@/components/expenses/attach-bill-and-documents-dialog';
import { useFirestore } from '@/firebase/provider';
import { generateSecurePdf } from '@/lib/secure-export';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'decimal',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

function ManualExpenseEntryDialog({ onExpenseAdded }: { onExpenseAdded?: () => void }) {
  const { addExpense, parties, currentUser } = useData();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [date, setDate] = React.useState(format(new Date(), 'yyyy-MM-dd'));
  const [billNo, setBillNo] = React.useState('');
  const [partyId, setPartyId] = React.useState('');
  const [category, setCategory] = React.useState('Direct Expenses');
  const [amount, setAmount] = React.useState('');
  const [paymentMode, setPaymentMode] = React.useState<'Cash' | 'Bank' | 'To be Paid'>('Cash');
  const [description, setDescription] = React.useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numAmount = parseFloat(amount);
    if (isNaN(numAmount) || numAmount <= 0) {
      toast({ variant: 'destructive', title: 'Invalid Amount', description: 'Please enter a valid expense amount.' });
      return;
    }
    if (!description.trim()) {
      toast({ variant: 'destructive', title: 'Missing Description', description: 'Please enter a description or particulars for this expense.' });
      return;
    }

    setIsSubmitting(true);
    try {
      const selectedParty = parties.find(p => p.id === partyId) || null;
      await addExpense({
        date: new Date(date).toISOString(),
        amount: numAmount,
        baseAmount: numAmount,
        partyId: partyId || (currentUser?.uid || 'direct_party'),
        description: description.trim(),
        paymentMode,
        category,
        billNo: billNo.trim() || undefined,
        billStatus: 'Passed Bill',
        billIds: [],
        isLocked: false,
      } as any, selectedParty);

      toast({
        title: 'Direct Expense Entered Manually',
        description: `Successfully booked ₹${numAmount.toLocaleString('en-IN')} to the Direct Expense Ledger.`,
      });
      setOpen(false);
      setAmount('');
      setDescription('');
      setBillNo('');
      if (onExpenseAdded) onExpenseAdded();
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error Booking Expense', description: err.message });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" className="h-9 rounded-xl font-bold gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm">
          <PenTool className="h-4 w-4" />
          <span>Enter Manually</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg rounded-3xl p-6">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold flex items-center gap-2">
            <PenTool className="h-5 w-5 text-emerald-600" />
            Direct Expense Manual Entry
          </DialogTitle>
          <DialogDescription className="text-xs">
            Directly enter an operational expense voucher into the ledger without scanning documents.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs font-bold">Date</Label>
              <Input
                type="date"
                value={date}
                onChange={e => setDate(e.target.value)}
                className="h-9 text-xs rounded-xl"
                required
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-bold">Voucher / Bill No</Label>
              <Input
                placeholder="e.g. EXP-2026-001"
                value={billNo}
                onChange={e => setBillNo(e.target.value)}
                className="h-9 text-xs rounded-xl"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs font-bold">Party / Vendor</Label>
              <Select value={partyId} onValueChange={setPartyId}>
                <SelectTrigger className="h-9 text-xs rounded-xl">
                  <SelectValue placeholder="Select Party / Head" />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  {parties.map(p => (
                    <SelectItem key={p.id} value={p.id} className="text-xs font-medium">
                      {p.name} ({p.type})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-bold">Category</Label>
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger className="h-9 text-xs rounded-xl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  <SelectItem value="Direct Expenses" className="text-xs font-bold">Direct Expenses</SelectItem>
                  <SelectItem value="Printing & Stationery" className="text-xs">Printing & Stationery</SelectItem>
                  <SelectItem value="Repairs & Maintenance" className="text-xs">Repairs & Maintenance</SelectItem>
                  <SelectItem value="Travel & Conveyance" className="text-xs">Travel & Conveyance</SelectItem>
                  <SelectItem value="Electricity & Utilities" className="text-xs">Electricity & Utilities</SelectItem>
                  <SelectItem value="Langar & Refreshment" className="text-xs">Langar & Refreshment</SelectItem>
                  <SelectItem value="Postage & Telegram" className="text-xs">Postage & Telegram</SelectItem>
                  <SelectItem value="Office Sundry Expenses" className="text-xs">Office Sundry Expenses</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs font-bold">Amount (₹)</Label>
              <Input
                type="number"
                step="any"
                min="1"
                placeholder="0.00"
                value={amount}
                onChange={e => setAmount(e.target.value)}
                className="h-9 text-xs rounded-xl font-bold font-mono"
                required
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-bold">Payment Mode</Label>
              <Select value={paymentMode} onValueChange={(val: any) => setPaymentMode(val)}>
                <SelectTrigger className="h-9 text-xs rounded-xl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  <SelectItem value="Cash" className="text-xs font-bold">Cash Counter (Golak/Rokar)</SelectItem>
                  <SelectItem value="Bank" className="text-xs font-bold">Bank Transfer (NEFT/RTGS)</SelectItem>
                  <SelectItem value="To be Paid" className="text-xs font-bold text-amber-700">Credit / To be Paid</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1">
            <Label className="text-xs font-bold">Description / Particulars</Label>
            <Input
              placeholder="e.g. Purchased guest refreshment & printing supplies"
              value={description}
              onChange={e => setDescription(e.target.value)}
              className="h-9 text-xs rounded-xl"
              required
            />
          </div>

          <DialogFooter className="pt-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)} className="rounded-xl text-xs">
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={isSubmitting} className="rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5">
              <CheckCircle2 className="h-4 w-4" />
              <span>{isSubmitting ? 'Posting...' : 'Post to Ledger'}</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function MyExpensesTab() {
  const {
    expenses,
    currentUser,
    deleteExpense,
    deleteAllExpenses,
    lockAllExpenses,
    unlockAllExpenses,
    toggleLockExpense,
    currentUserRole,
    getEntityName
  } = useData();
  const { toast } = useToast();
  const isAdmin = currentUserRole === 'admin';
  const [searchQuery, setSearchQuery] = React.useState('');
  const [isDeletingAll, setIsDeletingAll] = React.useState(false);
  const [isLocking, setIsLocking] = React.useState(false);

  const myExpenses = React.useMemo(() => {
    let relevantExpenses = expenses || [];
    if (isAdmin) {
      relevantExpenses = relevantExpenses.filter(e => e.userId !== '8zH7VYp5CzOTFTowKJiwcPf9f023');
    } else {
      if (!currentUser) return [];
      relevantExpenses = relevantExpenses.filter(e => e.userId === currentUser.uid);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      relevantExpenses = relevantExpenses.filter(e =>
        (e.description && e.description.toLowerCase().includes(q)) ||
        (e.billNo && e.billNo.toLowerCase().includes(q)) ||
        getEntityName(e.partyId).toLowerCase().includes(q) ||
        String(e.amount).includes(q)
      );
    }
    return relevantExpenses.sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [expenses, currentUser, isAdmin, searchQuery, getEntityName]);

  const lockedCount = myExpenses.filter(e => e.isLocked).length;
  const unlockedCount = myExpenses.length - lockedCount;
  const totalAmount = myExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

  const handleDelete = (expense: Expense) => {
    if (expense.isLocked) {
      toast({ variant: 'destructive', title: 'Record Locked', description: 'This expense is locked and cannot be deleted.' });
      return;
    }
    deleteExpense(expense.id, expense.userId);
    toast({ title: 'Expense Deleted', description: 'The expense has been successfully removed.' });
  };

  const handleLockAll = async () => {
    setIsLocking(true);
    try {
      await lockAllExpenses();
      toast({ title: 'All Expenses Locked', description: 'All direct expense ledger records are now locked against editing or deletion.' });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Lock Failed', description: err.message });
    } finally {
      setIsLocking(false);
    }
  };

  const handleUnlockAll = async () => {
    setIsLocking(true);
    try {
      await unlockAllExpenses();
      toast({ title: 'All Expenses Unlocked', description: 'All direct expense ledger records have been unlocked.' });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Unlock Failed', description: err.message });
    } finally {
      setIsLocking(false);
    }
  };

  const handleDeleteAll = async () => {
    setIsDeletingAll(true);
    try {
      await deleteAllExpenses();
      toast({
        title: 'All Expenses Deleted',
        description: `Unlocked direct expense entries have been removed. ${lockedCount > 0 ? `(${lockedCount} locked entries were preserved)` : ''}`
      });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Delete All Failed', description: err.message });
    } finally {
      setIsDeletingAll(false);
    }
  };

  const handleToggleLock = async (expense: Expense) => {
    try {
      await toggleLockExpense(expense.id, !expense.isLocked);
      toast({
        title: expense.isLocked ? 'Expense Unlocked' : 'Expense Locked',
        description: `Voucher for ₹${expense.amount.toLocaleString('en-IN')} has been ${expense.isLocked ? 'unlocked' : 'locked'}.`
      });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Lock Toggle Failed', description: err.message });
    }
  };

  return (
    <Card className="rounded-3xl border shadow-sm">
      <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4">
        <div>
          <CardTitle className="text-xl font-black flex items-center gap-2">
            Direct Expense Ledger
            <Badge className="bg-primary/10 text-primary border-none text-xs font-bold">
              {myExpenses.length} Records
            </Badge>
          </CardTitle>
          <CardDescription className="text-xs">
            Recorded direct operational expense vouchers, petty cash dispatches, and ledger line items. Total: ₹{totalAmount.toLocaleString('en-IN')}
          </CardDescription>
        </div>

        {/* Action Controls: Enter Manually, Lock All, Unlock All, Delete All */}
        <div className="flex flex-wrap items-center gap-2">
          <ManualExpenseEntryDialog />

          {lockedCount < myExpenses.length ? (
            <Button
              size="sm"
              variant="outline"
              onClick={handleLockAll}
              disabled={isLocking || myExpenses.length === 0}
              className="h-9 rounded-xl font-bold text-xs gap-1.5 border-amber-300 text-amber-900 bg-amber-50 hover:bg-amber-100 shadow-sm"
              title="Lock all direct expense vouchers against modification"
            >
              <Lock className="h-4 w-4 text-amber-600" />
              <span>Lock All</span>
            </Button>
          ) : (
            <Button
              size="sm"
              variant="outline"
              onClick={handleUnlockAll}
              disabled={isLocking || myExpenses.length === 0}
              className="h-9 rounded-xl font-bold text-xs gap-1.5 border-slate-300 text-slate-800 bg-slate-50 hover:bg-slate-100 shadow-sm"
              title="Unlock all direct expense vouchers"
            >
              <Unlock className="h-4 w-4 text-slate-600" />
              <span>Unlock All</span>
            </Button>
          )}

          {/* Delete All with Confirmation */}
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                size="sm"
                variant="outline"
                disabled={isDeletingAll || unlockedCount === 0}
                className="h-9 rounded-xl font-bold text-xs gap-1.5 border-red-200 text-red-700 bg-red-50 hover:bg-red-100 shadow-sm"
                title="Delete all unlocked direct expense records from ledger"
              >
                <Trash2 className="h-4 w-4 text-red-600" />
                <span>Delete All</span>
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent className="rounded-3xl">
              <AlertDialogHeader>
                <AlertDialogTitle className="text-xl font-black text-red-700 flex items-center gap-2">
                  <ShieldAlert className="h-5 w-5 text-red-600" />
                  Delete All Direct Expenses?
                </AlertDialogTitle>
                <AlertDialogDescription className="text-xs space-y-2">
                  <p>
                    Are you sure you want to permanently delete all {unlockedCount} unlocked direct expense records from this ledger?
                  </p>
                  {lockedCount > 0 && (
                    <p className="font-bold text-amber-700 bg-amber-50 p-2 rounded-xl border border-amber-200">
                      🛡️ {lockedCount} locked expense(s) are protected and will NOT be deleted.
                    </p>
                  )}
                  <p className="text-muted-foreground">
                    This action cannot be undone. Associated accounting vouchers will also be synchronized.
                  </p>
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel className="rounded-xl text-xs">Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={handleDeleteAll}
                  className="rounded-xl text-xs font-bold bg-red-600 hover:bg-red-700 text-white"
                >
                  Yes, Delete All Unlocked Expenses
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Search Bar */}
        <div className="flex items-center gap-2 max-w-sm">
          <div className="relative w-full">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search expenses, bill no, description..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="pl-9 h-9 text-xs rounded-xl"
            />
          </div>
        </div>

        <div className="rounded-2xl border overflow-hidden">
          <Table>
            <TableHeader className="bg-slate-50 dark:bg-slate-800/60">
              <TableRow>
                <TableHead className="font-bold text-xs">Date</TableHead>
                <TableHead className="font-bold text-xs">Voucher/Bill</TableHead>
                <TableHead className="font-bold text-xs">Party / Budget Head</TableHead>
                <TableHead className="font-bold text-xs">Category</TableHead>
                <TableHead className="font-bold text-xs">Description</TableHead>
                <TableHead className="text-right font-bold text-xs">Amount</TableHead>
                <TableHead className="font-bold text-xs text-center">Status</TableHead>
                <TableHead className="text-right font-bold text-xs">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {myExpenses.length > 0 ? (
                myExpenses.map(expense => (
                  <TableRow key={expense.id} className={expense.isLocked ? "bg-slate-50/50 dark:bg-slate-900/30" : ""}>
                    <TableCell className="text-xs font-medium">{format(new Date(expense.date), 'dd MMM, yyyy')}</TableCell>
                    <TableCell className="text-xs font-mono font-bold text-slate-700">{expense.billNo || '-'}</TableCell>
                    <TableCell className="text-xs font-bold text-slate-900"><PartyNameCell partyId={expense.partyId} /></TableCell>
                    <TableCell className="text-xs text-muted-foreground">{expense.category || 'Direct Expense'}</TableCell>
                    <TableCell className="text-xs max-w-xs truncate">{expense.description}</TableCell>
                    <TableCell className="text-right font-mono font-bold text-xs">{currencyFormatter.format(expense.amount)}</TableCell>
                    <TableCell className="text-center">
                      {expense.isLocked ? (
                        <Badge variant="outline" className="text-amber-700 bg-amber-50 border-amber-200 text-[10px] gap-1 font-bold">
                          <Lock className="w-3 h-3 text-amber-600" /> Locked
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="text-slate-600 bg-slate-50 border-slate-200 text-[10px] gap-1">
                          <Unlock className="w-3 h-3 text-slate-400" /> Active
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="flex justify-end gap-1.5">
                      {/* Individual Lock / Unlock toggle */}
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => handleToggleLock(expense)}
                        className="h-8 w-8 rounded-lg"
                        title={expense.isLocked ? 'Unlock this record' : 'Lock this record'}
                      >
                        {expense.isLocked ? (
                          <Lock className="h-4 w-4 text-amber-600" />
                        ) : (
                          <Unlock className="h-4 w-4 text-slate-400 hover:text-slate-700" />
                        )}
                      </Button>

                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => printBillSanctionLetter(expense, { partyName: getEntityName(expense.partyId) })}
                        className="h-8 rounded-xl border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100 text-emerald-800 font-bold text-xs gap-1 px-2.5 shadow-sm"
                        title="Print Expense Disbursement Voucher"
                      >
                        <Printer className="h-3.5 w-3.5 text-emerald-600" />
                        <span className="hidden sm:inline">Print</span>
                      </Button>
                      <AttachBillAndDocumentsDialog expense={expense} />
                      {!expense.isLocked && <EditExpenseDialog expense={expense} />}
                      <Button
                        variant="destructive"
                        size="icon"
                        className="h-8 w-8 rounded-lg"
                        disabled={Boolean(expense.isLocked)}
                        onClick={() => handleDelete(expense)}
                        title={expense.isLocked ? 'Record is locked' : 'Delete expense'}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={8} className="h-24 text-center text-muted-foreground text-xs">
                    No direct expenses recorded yet. Use &quot;Enter Manually&quot; or &quot;Book Expense / Bill&quot; to begin.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}

const PartyNameCell = ({ partyId }: { partyId: string }) => {
    const { getEntityName } = useData();
    return <>{getEntityName(partyId)}</>;
};


function ExpensesByPartyTab() {
  const { expenses, currentUser, parties, currentUserRole, getEntityName } = useData();
  
  const today = new Date();
  const [startDate, setStartDate] = React.useState(format(startOfMonth(today), 'yyyy-MM-dd'));
  const [endDate, setEndDate] = React.useState(format(endOfMonth(today), 'yyyy-MM-dd'));

  const isAdmin = currentUserRole === 'admin';

  const filteredExpenses = React.useMemo(() => {
    let userExpenses = expenses || [];

    if (isAdmin) {
         userExpenses = userExpenses.filter(e => e.userId !== '8zH7VYp5CzOTFTowKJiwcPf9f023');
    } else {
      if (currentUser) {
        userExpenses = userExpenses.filter(e => e.userId === currentUser.uid);
      } else {
        userExpenses = [];
      }
    }
    
    return userExpenses.sort((a, b) => {
        const partyNameA = getEntityName(a.partyId);
        const partyNameB = getEntityName(b.partyId);
        return partyNameA.localeCompare(partyNameB);
    });

  }, [expenses, currentUser, isAdmin, getEntityName]);

  const expensesByParty = React.useMemo(() => {
    if (!startDate || !endDate) return [];
    
    const start = new Date(startDate);
    const end = new Date(endDate);
    
    const expensesInDateRange = filteredExpenses.filter(e => 
        isWithinInterval(new Date(e.date), { start, end })
    );
    
    const partyMap: { [partyId: string]: { name: string; type: string; total: number } } = {};
    
    expensesInDateRange.forEach(expense => {
        if (!partyMap[expense.partyId]) {
            partyMap[expense.partyId] = {
                name: getEntityName(expense.partyId),
                type: parties.find(p => p.id === expense.partyId)?.type || 'N/A',
                total: 0
            };
        }
        partyMap[expense.partyId].total += expense.amount;
    });

    return Object.values(partyMap).sort((a,b) => a.name.localeCompare(b.name));

  }, [filteredExpenses, startDate, endDate, getEntityName, parties]);

  return (
    <Card>
      <CardHeader>
          <CardTitle>Expenses by Party</CardTitle>
          <CardDescription>A summary of expenses booked against each party within the selected date range.</CardDescription>
      </CardHeader>
      <CardContent>
           <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 mb-6">
              <div className="grid gap-2">
                  <Label>From Date</Label>
                  <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
              </div>
              <div className="grid gap-2">
                  <Label>To Date</Label>
                  <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
              </div>
           </div>
           <div className="rounded-md border">
              <Table>
                  <TableHeader>
                      <TableRow>
                          <TableHead>Party / Budget Head</TableHead>
                          <TableHead>Type</TableHead>
                          <TableHead className='text-right'>Total Expenses</TableHead>
                      </TableRow>
                  </TableHeader>
                  <TableBody>
                      {expensesByParty.length > 0 ? (
                          expensesByParty.map((partySummary) => (
                              <TableRow key={partySummary.name}>
                                  <TableCell className="font-medium">{partySummary.name}</TableCell>
                                  <TableCell>{partySummary.type}</TableCell>
                                  <TableCell className='text-right'>{currencyFormatter.format(partySummary.total)}</TableCell>
                              </TableRow>
                          ))
                      ) : (
                          <TableRow>
                              <TableCell colSpan={3} className="h-24 text-center">
                                  No expenses found for this period.
                              </TableCell>
                          </TableRow>
                      )}
                  </TableBody>
                   {expensesByParty.length > 0 && (
                      <TableFooter>
                          <TableRow className="font-bold text-base bg-muted/50">
                              <TableCell colSpan={2} className="text-right">Total</TableCell>
                              <TableCell className='text-right'>
                                  {currencyFormatter.format(expensesByParty.reduce((sum, p) => sum + p.total, 0))}
                              </TableCell>
                          </TableRow>
                      </TableFooter>
                   )}
              </Table>
           </div>
      </CardContent>
    </Card>
  )
}

const BillGallery = ({ bills, title }: { bills: Bill[], title: string }) => {
    const { toast } = useToast();
    const { currentUser, currentBranchId, currentUserProfile } = useData();
    const db = useFirestore();

    const handleDownloadPdf = async () => {
        if (bills.length === 0) {
            toast({ variant: 'destructive', title: 'No bills to download' });
            return;
        }

        const doc = new jsPDF();
        doc.text(title, 14, 16);
        doc.setFontSize(10);
        
        for (let i = 0; i < bills.length; i++) {
            if (i > 0) doc.addPage();
            const bill = bills[i];
            doc.text(`Bill ID: ${bill.id} | Status: ${bill.status}`, 14, 22)
            try {
                const img = new window.Image();
                img.src = bill.url;
                await new Promise(resolve => { img.onload = resolve; });

                const pageWidth = doc.internal.pageSize.getWidth() - 28;
                const pageHeight = doc.internal.pageSize.getHeight() - 40;
                const imgWidth = img.width;
                const imgHeight = img.height;

                const ratio = Math.min(pageWidth / imgWidth, pageHeight / imgHeight);

                const newWidth = imgWidth * ratio;
                const newHeight = imgHeight * ratio;
                const x = (doc.internal.pageSize.getWidth() - newWidth) / 2;
                const y = 30;

                doc.addImage(bill.url, bill.fileType.split('/')[1].toUpperCase(), x, y, newWidth, newHeight);
            } catch (e) {
                console.error("Error adding image to PDF", e);
                doc.text(`Could not load image for bill ${bill.id}`, 14, 30);
            }
        }
        
        await generateSecurePdf(
            db,
            doc,
            `Expense Bills Portfolio - ${title}`,
            currentUser?.uid || 'system',
            currentBranchId || 'all',
            {
                creatorName: currentUser?.displayName || currentUserProfile?.displayName || currentUser?.email || 'Authorized Officer',
                creatorEmail: currentUser?.email || '',
                branchName: currentUserProfile?.branchName || 'SGPC Central Accounts',
                institutionName: 'Shiromani Gurdwara Parbandhak Committee',
                approvalStatus: 'Approved'
            }
        );

        const fileName = `${title.toLowerCase().replace(/ /g, '-')}.pdf`;
        doc.save(fileName);
    };

    return (
        <Card>
            <CardHeader className="flex-row items-center justify-between">
                <div>
                    <CardTitle>{title}</CardTitle>
                    <CardDescription>{bills.length} bill(s)</CardDescription>
                </div>
                <Button onClick={handleDownloadPdf} disabled={bills.length === 0}>
                    <Download className="mr-2 h-4 w-4" /> Download PDF
                </Button>
            </CardHeader>
            <CardContent>
                {bills.length > 0 ? (
                    <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
                        {bills.map(bill => (
                            <div key={bill.id} className="relative aspect-square w-full">
                                <Image src={bill.url} alt={`Bill ${bill.id}`} fill objectFit="cover" className="rounded-md" />
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className="text-center py-10 text-muted-foreground">
                        No bills in this category.
                    </div>
                )}
            </CardContent>
        </Card>
    );
};

function BillStatusTab() {
    const { bills } = useData();
    const passedBills = React.useMemo(() => (bills || []).filter(b => b.status === 'Passed'), [bills]);
    const unpassedBills = React.useMemo(() => (bills || []).filter(b => b.status !== 'Passed'), [bills]);
    
    return (
        <Tabs defaultValue="passed" className="space-y-4">
            <TabsList>
                <TabsTrigger value="passed">Passed Bills</TabsTrigger>
                <TabsTrigger value="unpassed">Unpassed Bills</TabsTrigger>
            </TabsList>
            <TabsContent value="passed">
                <BillGallery bills={passedBills} title="Passed Bills" />
            </TabsContent>
            <TabsContent value="unpassed">
                <BillGallery bills={unpassedBills} title="Unpassed Bills" />
            </TabsContent>
        </Tabs>
    )
}

function PendingPaymentsTab() {
    const { expenses, getEntityName, getUserName, currentUser, currentBranchId, currentUserProfile } = useData();
    const db = useFirestore();
    const { toast } = useToast();
    
    const pendingExpenses = React.useMemo(() => {
        if (!currentUser) return [];
        let filtered = expenses.filter(e => e.paymentMode === 'To be Paid' && e.userId === currentUser.uid);
        return filtered.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    }, [expenses, currentUser]);

    const handleDownload = async () => {
        if (pendingExpenses.length === 0) {
            toast({ variant: 'destructive', title: 'No Data', description: 'There are no pending payments to report.' });
            return;
        }

        const doc = new jsPDF();
        doc.setFontSize(14);
        doc.text("Pending Payments Report", doc.internal.pageSize.getWidth() / 2, 15, { align: 'center' });
        doc.setFontSize(10);
        doc.text(`Generated on: ${format(new Date(), 'PPP p')}`, 14, 22);

        const head = [['Date', 'Created By', 'Expense For', 'Description', 'Amount']];
        const body = pendingExpenses.map(exp => [
            format(new Date(exp.date), 'dd-MM-yyyy'),
            getUserName(exp.userId),
            getEntityName(exp.partyId),
            exp.description,
            currencyFormatter.format(exp.amount)
        ]);

        (doc as any).autoTable({ head, body, startY: 30, theme: 'grid' });

        await generateSecurePdf(
            db,
            doc,
            'Pending Payments Schedule Report',
            currentUser?.uid || 'system',
            currentBranchId || 'all',
            {
                creatorName: currentUser?.displayName || currentUserProfile?.displayName || currentUser?.email || 'Authorized Officer',
                creatorEmail: currentUser?.email || '',
                branchName: currentUserProfile?.branchName || 'SGPC Central Accounts',
                institutionName: 'Shiromani Gurdwara Parbandhak Committee',
                approvalStatus: 'Draft'
            }
        );

        doc.save(`pending-payments-${format(new Date(), 'yyyy-MM-dd')}.pdf`);
    };

    return (
        <Card>
            <CardHeader className="flex-row items-center justify-between">
              <div>
                <CardTitle>Unpaid Expenses</CardTitle>
                <CardDescription>A list of all recorded expenses that are awaiting payment.</CardDescription>
              </div>
              <Button onClick={handleDownload} disabled={pendingExpenses.length === 0}>
                    <Download className="mr-2 h-4 w-4" /> Download PDF
                </Button>
            </CardHeader>
            <CardContent>
                <Table>
                    <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Created By</TableHead><TableHead>Expense For</TableHead><TableHead>Description</TableHead><TableHead className="text-right">Amount</TableHead></TableRow></TableHeader>
                    <TableBody>
                        {pendingExpenses.length > 0 ? (
                            pendingExpenses.map(exp => (
                                <TableRow key={exp.id}>
                                    <TableCell>{format(new Date(exp.date), 'dd MMM, yyyy')}</TableCell>
                                    <TableCell>{getUserName(exp.userId)}</TableCell>
                                    <TableCell>{getEntityName(exp.partyId)}</TableCell>
                                    <TableCell>{exp.description}</TableCell>
                                    <TableCell className="text-right font-semibold">{currencyFormatter.format(exp.amount)}</TableCell>
                                </TableRow>
                            ))
                        ) : (
                            <TableRow><TableCell colSpan={5} className="h-24 text-center">No pending payments found.</TableCell></TableRow>
                        )}
                    </TableBody>
                </Table>
            </CardContent>
        </Card>
    );
}

export default function ExpensesPage() {
  const { currentUserRole } = useData();
  const isAdmin = currentUserRole === 'admin';

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between">
        <div>
           <h1 className="text-3xl font-bold tracking-tight md:text-4xl">
            {isAdmin ? 'Users Expenses' : 'Bills & Expenses'}
            </h1>
            <p className='text-muted-foreground'>
                {isAdmin ? 'Review all expenses booked by users.' : 'Record expenses, manage bills and track payments.'}
            </p>
        </div>
      </div>
      
      <Tabs defaultValue="my-expenses" className="space-y-4">
        <TabsList>
            <TabsTrigger value="my-expenses">Direct Expense Ledger</TabsTrigger>
            <TabsTrigger value="book-expense">Book Expense (OCR &amp; Bill)</TabsTrigger>
            <TabsTrigger value="by-party">Expenses by Party</TabsTrigger>
            <TabsTrigger value="bill-status">Bill Status</TabsTrigger>
            <TabsTrigger value="pending-payments">Pending Payments</TabsTrigger>
        </TabsList>
        <TabsContent value="my-expenses">
            <MyExpensesTab />
        </TabsContent>
        <TabsContent value="book-expense">
            <AddExpenseDialog />
        </TabsContent>
        <TabsContent value="by-party">
            <ExpensesByPartyTab />
        </TabsContent>
        <TabsContent value="bill-status">
            <BillStatusTab />
        </TabsContent>
        <TabsContent value="pending-payments">
            <PendingPaymentsTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}
