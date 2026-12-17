import * as React from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AddExpenseDialog } from '@/components/expenses/add-expense-dialog';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ExpensesTable } from '@/components/expenses/expenses-table';
import { EditExpenseDialog } from '@/components/expenses/edit-expense-dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Trash2, Lock, ShoppingBag, Receipt, ArrowUpRight, Clock, CheckCircle2, Wallet, FileCheck, CalendarDays, Search, X, Building2, PlusCircle, ShieldCheck, BarChart3, Repeat, Printer } from 'lucide-react';
import { printBillSanctionLetter } from '@/lib/print-letter-service';
import { format, startOfMonth, isWithinInterval, startOfDay, endOfDay, parseISO } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { PurchaseOrderClient } from './purchase-order-client';
import { MarketClient } from '@/app/dashboard/market/market-client';
import { MarketIntelligenceTab } from './market-intelligence-tab';
import { VendorDirectoryTab } from './vendor-directory-tab';
import { RecurringObligationsTab } from './recurring-obligations-tab';
import { CreatePurchaseOrderDialog } from './create-po-dialog';
import { PurchaseExecutiveDashboard } from '@/components/bill-management/purchase-executive-dashboard';
import { AddPartyDialog } from '@/components/parties/add-party-dialog';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import Image from 'next/image';
import { SignatureMatrixTab } from './signature-matrix-tab';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { useFirestore } from '@/firebase';
import { applyDirectExpenseAction } from '@/lib/direct-expense-bulk-action';
import type { Expense } from '@/lib/types';

import { hasPermission } from '@/lib/permission-presets';
import { AssetRepairChallan, getRepairChallan } from '@/lib/asset-repair-challan';
import { inrWholeFormatter as currencyFormatter } from '@/lib/indian-number-formatters';


export function BillManagementClient() {
  const { expenses, getEntityName, bills, parties, currentUserProfile, purchaseOrders, currentUserRole, selectedUserIdForAdmin, setSelectedUserIdForAdmin, safeNonAdminUsers = [], branches = [] } = useData();
  const db = useFirestore();
  const { toast } = useToast();
  const [ledgerTab, setLedgerTab] = React.useState('list');
  const [billTab, setBillTab] = React.useState('passed');
  const [confirmation, setConfirmation] = React.useState<{
    action: 'delete' | 'lock'; targets: Expense[]; scope: string;
  } | null>(null);
  const [bulkBusy, setBulkBusy] = React.useState(false);
  
  // Fixed Assets hands over a repair challan through ?repairChallan=<id> so the
  // repair purchase order opens pre-filled for that asset.
  const [repairChallan, setRepairChallan] = React.useState<AssetRepairChallan | null>(null);
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const challanId = params.get('repairChallan');
    if (!challanId) return;
    const challan = getRepairChallan(challanId);
    if (challan) setRepairChallan(challan);
    params.delete('repairChallan');
    const query = params.toString();
    window.history.replaceState({}, '', `${window.location.pathname}${query ? `?${query}` : ''}`);
  }, []);

  const [startDate, setStartDate] = React.useState(format(startOfMonth(new Date()), 'yyyy-MM-dd'));
  const [endDate, setEndDate] = React.useState(format(new Date(), 'yyyy-MM-dd'));

  const isAdmin = currentUserRole === 'admin';
  const isBranch = currentUserRole === 'branch';

  // PERMISSION CHECK
  const can = (perm: string) => hasPermission(perm, currentUserRole, currentUserProfile?.assignedDuties);
  
  const canAccessPurchaseWorkflow = can('canAccessPurchaseWorkflow');
  const canAccessDirectExpense = can('canManageBills');
  const canManageSignatureMatrix = can('canManageStaffProfiles');
  const canCreatePurchaseOrders = can('canCreatePurchaseOrders');
  const canOnboardVendors = can('canManageParties') || canCreatePurchaseOrders;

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

  const vendorParties = React.useMemo(() => {
    return (parties || []).filter(p => p.type !== 'Budget Head' && p.type !== 'Grant' && p.type !== 'Staff');
  }, [parties]);

  const stats = React.useMemo(() => {
    const pos = purchaseOrders || [];
    const exps = expenses || [];
    
    const activePOs = pos.filter(po => !['Paid', 'Closed', 'Rejected by Branch', 'Rejected by Admin'].includes(po.status));
    const openPOValue = activePOs
        .reduce((sum, po) => sum + (po.purchaseDetails?.items.reduce((s, i) => s + (i.quantity * i.rate), 0) || po.items.reduce((s, i) => s + i.estimatedAmount, 0)), 0);

    const pendingCount = pos.filter(po => ['Submitted', 'With Purchase Committee', 'With Store', 'Pending Bill Review', 'Awaiting Final Approval'].includes(po.status)).length;
    
    const rangeSpend = exps
        .filter(e => isWithinInterval(new Date(e.date), dateInterval))
        .reduce((sum, e) => sum + e.amount, 0);

    return {
        activePOCount: activePOs.length,
        openPOValue,
        pendingCount,
        rangeSpend,
        vendorCount: vendorParties.length
    };
  }, [purchaseOrders, expenses, dateInterval, vendorParties]);

  const expenseColumns = React.useMemo(() => [
    { accessorKey: 'branchId', header: 'Branch / ID', cell: ({ row }: any) => {
      const branch = branches.find((item: any) => item.id === row.original.branchId || item.branchId === row.original.branchId);
      return <div><div className="font-semibold">{branch?.name || branch?.branchName || 'Branch'}</div><div className="font-mono text-[10px] text-muted-foreground">{row.original.branchId || '—'}</div></div>;
    } },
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
        const branch = branches.find((item: any) => item.id === expense.branchId || item.branchId === expense.branchId);
        const partyName = getEntityName(expense.partyId);

        if (isAdmin) {
          return (
            <div className="flex items-center justify-end gap-1.5">
              <Button
                size="sm"
                variant="outline"
                onClick={() => printBillSanctionLetter(expense, { branchName: branch?.name || branch?.branchName, partyName })}
                className="h-7 px-2 text-[10px] font-black rounded-lg border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100 text-emerald-800 gap-1 shadow-sm"
                title="Print Expense Disbursement Voucher & Sanction Letter"
              >
                <Printer className="h-3 w-3 text-emerald-600" />
                <span>Print</span>
              </Button>
              <Badge variant="outline" className="text-[9px] font-black uppercase border-primary/20 text-primary">Auditor View</Badge>
            </div>
          );
        }
        
        if (!canAccessDirectExpense || expense.isLocked) {
          return (
            <div className="flex items-center justify-end gap-1.5">
              <Button
                size="sm"
                variant="outline"
                onClick={() => printBillSanctionLetter(expense, { branchName: branch?.name || branch?.branchName, partyName })}
                className="h-7 px-2 text-[10px] font-black rounded-lg border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100 text-emerald-800 gap-1 shadow-sm"
                title="Print Expense Disbursement Voucher & Sanction Letter"
              >
                <Printer className="h-3 w-3 text-emerald-600" />
                <span>Print</span>
              </Button>
              <Badge variant="outline" className="text-[9px] font-black uppercase border-slate-200 text-slate-500">{expense.isLocked ? 'Locked' : 'View Only'}</Badge>
            </div>
          );
        }

        const handleDeleteExpense = async () => {
          try {
            const count = await applyDirectExpenseAction(db, 'delete', [expense]);
            toast({ title: count ? 'Expense deleted' : 'Expense already locked or removed' });
          } catch (e: unknown) {
            toast({ variant: 'destructive', title: 'Delete Failed', description: (e instanceof Error ? e.message : String(e)) || 'Failed to delete expense.' });
          }
        };

        return (
          <div className='flex items-center justify-end gap-1.5'>
            <Button
              size="sm"
              variant="outline"
              onClick={() => printBillSanctionLetter(expense, { branchName: branch?.name || branch?.branchName, partyName })}
              className="h-8 rounded-xl border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100 text-emerald-800 font-black text-[10px] gap-1 px-2.5 shadow-sm"
              title="Print Expense Disbursement Voucher & Sanction Letter"
            >
              <Printer className="h-3.5 w-3.5 text-emerald-600" />
              <span>Print</span>
            </Button>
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
  ], [getEntityName, db, branches, toast, isAdmin, canAccessDirectExpense]);

  const billColumns = React.useMemo(() => [
      { id: 'bill', header: 'Bill', cell: ({ row }: any) => (
          <a href={row.original.url} target="_blank" rel="noopener noreferrer">
              <Image src={row.original.url} alt="Bill" width={64} height={64} className="rounded-md object-cover border shadow-sm" />
          </a>
      ) },
      { accessorKey: 'expenseDescription', header: 'Expense Description', cell: ({ row }: any) => (
          <div className="flex items-center gap-2">
            {row.original.expense ? row.original.expenseDescription : 'No linked expense'}
            {row.original.expense?.isLocked && <Badge variant="outline">Locked</Badge>}
          </div>
      ) },
      { accessorKey: 'uploadDate', header: 'Upload Date', cell: ({ row }: any) => format(new Date(row.original.uploadDate), 'dd MMM, yyyy')},
      { accessorKey: 'status', header: 'Status', cell: ({ row }: any) => <Badge variant={row.original.status === 'Passed' ? 'default' : 'secondary'} className="text-[10px] font-black uppercase">{row.original.status}</Badge> }
  ], []);

  const expensesByParty = React.useMemo(() => {
    return directExpenses.reduce((acc: Record<string, Expense[]>, expense) => {
        const party = parties.find(p => p.id === expense.partyId);
        if (party && party.type !== 'Budget Head' && party.type !== 'Grant') {
            (acc[expense.partyId] = acc[expense.partyId] || []).push(expense);
        }
        return acc;
    }, {});
  }, [directExpenses, parties]);

  const expensesByBudget = React.useMemo(() => {
    return directExpenses.reduce((acc: Record<string, Expense[]>, expense) => {
        const party = parties.find(p => p.id === expense.partyId);
        if (party && (party.type === 'Budget Head' || party.type === 'Grant')) {
             (acc[expense.partyId] = acc[expense.partyId] || []).push(expense);
        }
        return acc;
    }, {});
  }, [directExpenses, parties]);

  const billsInPeriod = React.useMemo(() => {
    const byExpense = new Map((expenses || []).map(e => [`${e.branchId || e.userId}/${e.id}`, e]));
    return (bills || []).filter(b => isWithinInterval(new Date(b.uploadDate), dateInterval)).map(b => {
      const expense = byExpense.get(`${b.branchId || b.userId}/${b.expenseId}`);
      return { ...b, expense, expenseDescription: getEntityName(expense?.partyId || '') };
    });
  }, [bills, expenses, getEntityName, dateInterval]);
  const passedBills = billsInPeriod.filter(b => b.status === 'Passed');
  const unpassedBills = billsInPeriod.filter(b => b.status !== 'Passed' && b.status !== 'Rejected');
  const pendingPaymentExpenses = React.useMemo(() => (directExpenses || []).filter(e => e.paymentMode === 'To be Paid'), [directExpenses]);

  let scope = 'All History';
  let scopedExpenses = directExpenses;
  if (ledgerTab === 'by-party') {
    scope = 'By Party (all parties)';
    scopedExpenses = Object.values(expensesByParty).flat();
  } else if (ledgerTab === 'by-budget') {
    scope = 'By Budget (all budget heads)';
    scopedExpenses = Object.values(expensesByBudget).flat();
  } else if (ledgerTab === 'bill-status') {
    if (billTab === 'pending-payment') {
      scope = 'Pending Payment';
      scopedExpenses = pendingPaymentExpenses;
    } else {
      scope = billTab === 'passed' ? 'Passed Bills (by upload date)' : 'Unpassed Bills (by upload date)';
      const rows = billTab === 'passed' ? passedBills : unpassedBills;
      scopedExpenses = [...new Set(rows.flatMap(b => b.expense && !b.expense.poId ? [b.expense] : []))];
    }
  }
  const unlocked = scopedExpenses.filter(e => !e.isLocked);

  async function confirmBulkAction() {
    if (!confirmation || bulkBusy || isAdmin || !canAccessDirectExpense) return;
    const { action, targets } = confirmation;
    setConfirmation(null);
    setBulkBusy(true);
    try {
      const changed = await applyDirectExpenseAction(db, action, targets);
      toast({ title: `${changed} direct expense${changed === 1 ? '' : 's'} ${action === 'delete' ? 'deleted' : 'locked'}` });
    } catch (error) {
      toast({ variant: 'destructive', title: 'Bulk action interrupted', description: error instanceof Error ? error.message : 'Review the remaining expenses and retry.' });
    } finally {
      setBulkBusy(false);
    }
  }

  return (
    <div className="space-y-8 animate-in fade-in duration-500 max-w-[1600px] mx-auto text-slate-900 dark:text-slate-100 pb-16">
      {/* Redesigned Upper Executive Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-slate-200/80 dark:border-slate-800 pb-6">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-primary font-black uppercase tracking-[0.2em] text-[10px]">
            <ShoppingBag className="h-3.5 w-3.5" />
            Institutional Procurement &amp; Material Management
          </div>
          <h1 className="text-3xl font-black tracking-tight md:text-4xl text-foreground">
            Purchase &amp; Vendor Hub
          </h1>
          <p className="text-muted-foreground font-medium text-xs md:text-sm max-w-3xl">
            End-to-end procurement lifecycle: Budget Requisitions, Vendor Directory, Quotations, Store Inward, Audit &amp; Disbursement.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isAdmin && (
            <Select value={selectedUserIdForAdmin || 'all-branches'} onValueChange={(value) => setSelectedUserIdForAdmin(value === 'all-branches' ? null : value)}>
              <SelectTrigger className="h-9 w-[260px] rounded-xl text-xs font-bold"><SelectValue placeholder="All Branches" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all-branches">All branches</SelectItem>
                {safeNonAdminUsers.map((branch) => <SelectItem key={branch.uid} value={branch.uid}>{branch.branchName || branch.displayName || branch.email}{branch.branchCode ? ` (${branch.branchCode})` : ''}</SelectItem>)}
              </SelectContent>
            </Select>
          )}
          <div className="flex items-center gap-2 bg-white/80 dark:bg-slate-900/80 p-1 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-sm backdrop-blur-md">
            <CalendarDays className="h-3.5 w-3.5 text-primary ml-1.5" />
            <Input 
              type="date" 
              value={startDate} 
              onChange={e => setStartDate(e.target.value)} 
              className="w-28 border-none bg-slate-100/80 dark:bg-slate-800/80 rounded-lg h-7 text-[11px] font-bold text-foreground" 
            />
            <span className="text-muted-foreground text-[10px] font-black">TO</span>
            <Input 
              type="date" 
              value={endDate} 
              onChange={e => setEndDate(e.target.value)} 
              className="w-28 border-none bg-slate-100/80 dark:bg-slate-800/80 rounded-lg h-7 text-[11px] font-bold text-foreground" 
            />
          </div>

          {!isAdmin && canCreatePurchaseOrders && (
            <CreatePurchaseOrderDialog
              repairChallan={repairChallan}
              trigger={
                <Button
                  size="sm"
                  className="h-9 rounded-xl font-black text-xs uppercase tracking-wider bg-primary hover:bg-primary/90 text-white gap-1.5 shadow-sm"
                >
                  <PlusCircle className="h-3.5 w-3.5" />
                  <span>New Requisition</span>
                </Button>
              }
            />
          )}

          {canOnboardVendors && (
            <AddPartyDialog
              preselectedType="Vendor"
              allowedTypes={['Vendor', 'Department', 'School', 'College']}
              trigger={
                <Button
                  variant="outline"
                  size="sm"
                  className="h-9 rounded-xl font-bold text-xs border-primary/30 text-primary hover:bg-primary/10 gap-1.5 shadow-sm"
                >
                  <Building2 className="h-3.5 w-3.5" />
                  <span>Onboard Vendor</span>
                </Button>
              }
            />
          )}

          {!isAdmin && canAccessDirectExpense && (
            <AddExpenseDialog />
          )}
        </div>
      </div>

      {/* 4-Card Procurement KPI Overview */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Open PO Value */}
        <Card className="rounded-3xl border shadow-sm bg-white/80 dark:bg-slate-900/80 overflow-hidden backdrop-blur-md">
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-[10px] font-black uppercase tracking-widest text-primary">
              Open Orders Value
            </CardTitle>
            <div className="h-8 w-8 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
              <ShoppingBag className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl md:text-3xl font-black tracking-tight text-foreground">
              {currencyFormatter.format(stats.openPOValue)}
            </div>
            <p className="text-[11px] font-bold text-muted-foreground mt-1">
              Across {stats.activePOCount} active purchase cycle orders
            </p>
          </CardContent>
        </Card>

        {/* Awaiting Approval */}
        <Card className="rounded-3xl border shadow-sm bg-amber-500/5 border-amber-500/30 overflow-hidden backdrop-blur-md">
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-[10px] font-black uppercase tracking-widest text-amber-700 dark:text-amber-400">
              Awaiting Approvals
            </CardTitle>
            <div className="h-8 w-8 rounded-xl bg-amber-500/20 text-amber-600 flex items-center justify-center animate-pulse">
              <Clock className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl md:text-3xl font-black tracking-tight text-amber-700 dark:text-amber-400">
              {stats.pendingCount}
            </div>
            <p className="text-[11px] font-bold text-muted-foreground mt-1">
              Pending committee, audit or branch sign-off
            </p>
          </CardContent>
        </Card>

        {/* Registered Vendors */}
        <Card className="rounded-3xl border shadow-sm bg-indigo-500/5 border-indigo-500/30 overflow-hidden backdrop-blur-md">
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-[10px] font-black uppercase tracking-widest text-indigo-700 dark:text-indigo-400">
              Vendors &amp; Suppliers
            </CardTitle>
            <div className="h-8 w-8 rounded-xl bg-indigo-500/20 text-indigo-600 flex items-center justify-center">
              <Building2 className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl md:text-3xl font-black tracking-tight text-indigo-700 dark:text-indigo-400">
              {stats.vendorCount}
            </div>
            <p className="text-[11px] font-bold text-muted-foreground mt-1">
              Active registered commercial suppliers
            </p>
          </CardContent>
        </Card>

        {/* Window Spend */}
        <Card className="rounded-3xl border shadow-sm bg-white/80 dark:bg-slate-900/80 overflow-hidden backdrop-blur-md">
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
              Period Audit Spend
            </CardTitle>
            <div className="h-8 w-8 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
              <Wallet className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl md:text-3xl font-black tracking-tight text-foreground">
              {currencyFormatter.format(stats.rangeSpend)}
            </div>
            <p className="text-[11px] font-bold text-muted-foreground mt-1">
              Finalized disbursements in selected window
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Refined Horizontal Pill-Tabs Container */}
      <Tabs defaultValue="purchase-dashboard" className="w-full space-y-6">
        <div className="w-full overflow-x-auto no-scrollbar py-1">
          <TabsList className="h-12 w-full bg-slate-100/90 dark:bg-slate-800/90 p-1.5 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between gap-1.5 backdrop-blur-md shadow-sm">
                <TabsTrigger 
                    value="purchase-dashboard" 
                    className="flex-1 min-w-[150px] flex items-center justify-center gap-2 h-9 px-3 rounded-xl text-xs font-black transition-all data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-sm"
                >
                    <BarChart3 className="h-3.5 w-3.5" />
                    <span>Purchase Control Desk</span>
                </TabsTrigger>
                {canAccessPurchaseWorkflow && (
                    <TabsTrigger 
                        value="purchase-workflow" 
                        className="flex-1 min-w-[150px] flex items-center justify-center gap-2 h-9 px-3 rounded-xl text-xs font-black transition-all data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-sm"
                    >
                        <ShoppingBag className="h-3.5 w-3.5" />
                        <span>Purchase Workflow &amp; Orders</span>
                    </TabsTrigger>
                )}
                <TabsTrigger 
                    value="vendors" 
                    className="flex-1 min-w-[150px] flex items-center justify-center gap-2 h-9 px-3 rounded-xl text-xs font-black transition-all data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-indigo-600 data-[state=active]:shadow-sm"
                >
                    <Building2 className="h-3.5 w-3.5 text-indigo-500" />
                    <span>Vendors &amp; Suppliers</span>
                    <Badge variant="secondary" className="h-5 px-1.5 font-bold text-[10px] ml-1">
                        {stats.vendorCount}
                    </Badge>
                </TabsTrigger>
                {canAccessDirectExpense && (
                    <TabsTrigger 
                        value="direct-expense" 
                        className="flex-1 min-w-[150px] flex items-center justify-center gap-2 h-9 px-3 rounded-xl text-xs font-black transition-all data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-emerald-600 data-[state=active]:shadow-sm"
                    >
                        <Receipt className="h-3.5 w-3.5 text-emerald-500" />
                        <span>Direct Petty Expenses</span>
                    </TabsTrigger>
                )}
                {canManageSignatureMatrix && (
                    <TabsTrigger 
                        value="signature-matrix" 
                        className="flex-1 min-w-[150px] flex items-center justify-center gap-2 h-9 px-3 rounded-xl text-xs font-black transition-all data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-amber-600 data-[state=active]:shadow-sm"
                    >
                        <FileCheck className="h-3.5 w-3.5 text-amber-500" />
                        <span>Signature Matrix</span>
                    </TabsTrigger>
                )}
                <TabsTrigger 
                    value="recurring" 
                    className="flex-1 min-w-[150px] flex items-center justify-center gap-2 h-9 px-3 rounded-xl text-xs font-black transition-all data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-teal-600 data-[state=active]:shadow-sm"
                >
                    <Repeat className="h-3.5 w-3.5 text-teal-500" />
                    <span>Recurring Obligations (ਮਿਆਦੀ)</span>
                </TabsTrigger>
                <TabsTrigger 
                    value="demand-quotations" 
                    className="flex-1 min-w-[155px] flex items-center justify-center gap-2 h-9 px-3 rounded-xl text-xs font-black transition-all data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-teal-700 data-[state=active]:shadow-sm"
                >
                    <ShoppingBag className="h-3.5 w-3.5 text-teal-600" />
                    <span>Demand &amp; Quotations</span>
                </TabsTrigger>
                <TabsTrigger 
                    value="market-intelligence" 
                    className="flex-1 min-w-[160px] flex items-center justify-center gap-2 h-9 px-3 rounded-xl text-xs font-black transition-all data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-indigo-700 data-[state=active]:shadow-sm"
                >
                    <ShieldCheck className="h-3.5 w-3.5 text-indigo-600" />
                    <span>Market Rates &amp; Firewall 5.1</span>
                </TabsTrigger>
          </TabsList>
        </div>

        {/* Demand & Quotations (moved into Purchase Management) */}
        <TabsContent value="demand-quotations" className="m-0 focus-visible:ring-0">
          <MarketClient />
        </TabsContent>

        {/* Executive Purchase Control Desk */}
        <TabsContent value="purchase-dashboard" className="m-0 focus-visible:ring-0">
          <PurchaseExecutiveDashboard />
        </TabsContent>

        {/* Phase 1C: Recurring Obligations Generator */}
        <TabsContent value="recurring" className="m-0 focus-visible:ring-0">
          <RecurringObligationsTab />
        </TabsContent>

        {canAccessPurchaseWorkflow && (
            <TabsContent value="purchase-workflow" className="m-0 focus-visible:ring-0">
                <PurchaseOrderClient />
            </TabsContent>
        )}

        {/* Integrated Vendor Directory Tab */}
        <TabsContent value="vendors" className="m-0 focus-visible:ring-0">
            <VendorDirectoryTab />
        </TabsContent>

        {canAccessDirectExpense && (
            <TabsContent value="direct-expense" className="m-0 focus-visible:ring-0">
                <div className="space-y-8">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                        <div>
                            <CardTitle className="text-xl font-black">Direct Expense Ledger</CardTitle>
                            <CardDescription className="font-medium">Small routine expenses not requiring a formal PO cycle.</CardDescription>
                        </div>
                        {!isAdmin && (
                          <div className="flex flex-wrap items-center gap-2" aria-busy={bulkBusy}>
                            <Button size="sm" variant="outline" disabled={bulkBusy || !unlocked.length}
                              onClick={() => setConfirmation({ action: 'lock', targets: unlocked, scope })}>
                              <Lock className="mr-2 h-4 w-4" />Lock All
                            </Button>
                            <Button size="sm" variant="destructive" disabled={bulkBusy || !unlocked.length}
                              onClick={() => setConfirmation({ action: 'delete', targets: unlocked, scope })}>
                              <Trash2 className="mr-2 h-4 w-4" />Delete All
                            </Button>
                            <AlertDialog open={!!confirmation} onOpenChange={open => { if (!open) setConfirmation(null); }}>
                              <AlertDialogContent>
                                <AlertDialogHeader>
                                  <AlertDialogTitle>
                                    {confirmation?.action === 'delete' ? 'Delete' : 'Lock'} {confirmation?.targets.length} unlocked direct expense{confirmation?.targets.length === 1 ? '' : 's'}?
                                  </AlertDialogTitle>
                                  <AlertDialogDescription>
                                    This applies to all eligible expenses in {confirmation?.scope} for the selected branch scope and period ({startDate} to {endDate}), including rows hidden by table searches.
                                    {' '}{confirmation?.action === 'delete' ? 'Deletion is permanent.' : 'Locked expenses are protected from editing and deletion in this ledger.'}
                                  </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                                  <AlertDialogAction onClick={confirmBulkAction}>
                                    {confirmation?.action === 'delete' ? 'Delete expenses' : 'Lock expenses'}
                                  </AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
                          </div>
                        )}
                    </div>
                    
                    <Tabs value={ledgerTab} onValueChange={setLedgerTab} className="w-full space-y-6">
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
                                                            {String(getEntityName(partyId) ?? '').trim().charAt(0) || 'V'}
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
                            <Tabs value={billTab} onValueChange={setBillTab} className="space-y-6">
                                <TabsList className="bg-muted p-1 rounded-xl">
                                    <TabsTrigger value="passed" className="rounded-lg px-6 font-bold">Passed Bills</TabsTrigger>
                                    <TabsTrigger value="unpassed" className="rounded-lg px-6 font-bold">Unpassed</TabsTrigger>
                                    <TabsTrigger value="pending-payment" className="rounded-lg px-6 font-bold">Pending Payment</TabsTrigger>
                                </TabsList>
                                <TabsContent value="passed" className="m-0 focus-visible:ring-0">
                                    <Card className="rounded-[2.5rem] border-none shadow-xl overflow-hidden">
                                        <CardContent className="p-0">
                                            <ExpensesTable columns={billColumns} data={passedBills} isLoading={!bills} />
                                        </CardContent>
                                    </Card>
                                </TabsContent>
                                <TabsContent value="unpassed" className="m-0 focus-visible:ring-0">
                                    <Card className="rounded-[2.5rem] border-none shadow-xl overflow-hidden">
                                        <CardContent className="p-0">
                                            <ExpensesTable columns={billColumns} data={unpassedBills} isLoading={!bills} />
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

        <TabsContent value="market-intelligence" className="m-0 focus-visible:ring-0">
            <MarketIntelligenceTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}
