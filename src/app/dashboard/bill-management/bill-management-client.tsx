import * as React from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { TallyDirectExpensesLedger } from '@/components/expenses/tally-direct-expenses-ledger';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ExpensesTable } from '@/components/expenses/expenses-table';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Trash2, ShoppingBag, Receipt, ArrowUpRight, Clock, CheckCircle2, Wallet, FileCheck, CalendarDays, Search, X, Building2, PlusCircle, ShieldCheck, BarChart3, Repeat, Printer } from 'lucide-react';
import { printBillSanctionLetter } from '@/lib/print-letter-service';
import { format, startOfMonth, isWithinInterval, startOfDay, endOfDay, parseISO } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { PurchaseOrderClient } from './purchase-order-client';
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

import { hasPermission } from '@/lib/permission-presets';
import { AssetRepairChallan, getRepairChallan } from '@/lib/asset-repair-challan';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
});

export function BillManagementClient() {
  const { expenses, getEntityName, deleteExpense, bills, parties, currentUserProfile, purchaseOrders, currentUserRole, selectedUserIdForAdmin, setSelectedUserIdForAdmin, safeNonAdminUsers = [], branches = [] } = useData();
  const { toast } = useToast();
  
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
    return (parties || []).filter(p => p.type !== 'Budget Head' && p.type !== 'Grant');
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
                {safeNonAdminUsers.map((branch: any) => <SelectItem key={branch.uid} value={branch.uid}>{branch.displayName || branch.email} · {branch.uid}</SelectItem>)}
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
          </TabsList>
        </div>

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
            <TallyDirectExpensesLedger />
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
