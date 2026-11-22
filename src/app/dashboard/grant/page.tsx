'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useFinancialYear } from '@/context/financial-year-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { 
  PlusCircle, 
  RotateCw, 
  Trash2, 
  Award, 
  TrendingUp, 
  HandCoins, 
  Wallet, 
  Search, 
  Filter, 
  X,
  FileText,
  ShieldCheck,
  AlertCircle,
  EyeOff
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { Party } from '@/lib/types';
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
} from "@/components/ui/alert-dialog"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from '@/components/ui/table';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { AddPartyDialog } from '@/components/parties/add-party-dialog';
import { EditPartyDialog } from '@/components/parties/edit-party-dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { GrantExpenseRegister } from './grant-expense-register';
import { GrantMaterialVerificationTab } from './grant-material-verification-tab';
import { GrantFinanceLinkageTab } from './grant-finance-linkage-tab';
import { GrantUtilizationAuditTab } from './grant-utilization-audit-tab';
import { GrantAdvanceReceivedTab } from './grant-advance-received-tab';
import { RecordGrantAdvanceDialog } from './record-grant-advance-dialog';
import { PackageCheck, Landmark, ShieldAlert, BarChart3, CheckCircle2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { CalendarDays } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { hasPermission } from '@/lib/permission-presets';
import { calculateExactGrantBalances, calculatePortfolioGrantSummary } from '@/lib/grant-financial-engine';

type GrantDateRange = { from: string; to: string };
const getFinancialYearRange = (year: number): GrantDateRange => ({ from: String(year) + '-04-01', to: String(year + 1) + '-03-31' });
const GRANT_FY_START_MONTH = 4;
const deriveGrantFiscalYear = (grant: Party): string => {
  if (grant.fiscalYear && /^\d{4}-\d{4}$/.test(grant.fiscalYear)) return grant.fiscalYear;
  const date = String(grant.sanctionDate || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return '';
  const year = Number(date.slice(0, 4));
  const start = Number(date.slice(5, 7)) >= GRANT_FY_START_MONTH ? year : year - 1;
  return `${start}-${start + 1}`;
};
const toIsoDay = (value: unknown): string => {
  const day = String(value || '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : '';
};
const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const GrantTable = ({
  items,
  onItemSelect,
  canManageGrants,
  isAdmin,
  purchasePermissions = [],
  purchaseOrders = [],
  expenses = [],
  dateRange,
  periodLabel,
}: {
  items: Party[];
  onItemSelect: (grantId: string) => void;
  canManageGrants: boolean;
  isAdmin: boolean;
  purchasePermissions?: any[];
  purchaseOrders?: any[];
  expenses?: any[];
  dateRange?: { from: string; to: string };
  periodLabel?: string;
}) => {
    const { deleteParty, updateParty } = useData();
    const { toast } = useToast();

    const handleToggleActive = async (party: Party, isActive: boolean) => {
        try {
            await updateParty(party.id, party.userId, { isActive });
            toast({
                title: 'Visibility Updated',
                description: `${party.name} is now ${isActive ? 'Active' : 'Inactive'}.`,
            });
        } catch (e) {
            toast({ variant: 'destructive', title: 'Error', description: 'Failed to update visibility.' });
        }
    };

    const grantRows = React.useMemo(() => {
      return items.map(g => {
        const b = calculateExactGrantBalances(g, purchasePermissions, purchaseOrders, expenses, [], [], dateRange);
        return {
          party: g,
          fiscalYear: deriveGrantFiscalYear(g),
          ...b,
        };
      });
    }, [items, purchasePermissions, purchaseOrders, expenses, dateRange]);

    const totals = React.useMemo(() => {
      return grantRows.reduce((acc, row) => {
        acc.totalSanctioned += row.sanctionedAmount;
        acc.totalReceived += row.receivedAmount;
        acc.totalCommitted += row.committedAmount;
        acc.totalSpent += row.periodActualExpenditure;
        acc.totalAvailable += row.availableUncommittedBalance;
        return acc;
      }, { totalSanctioned: 0, totalReceived: 0, totalCommitted: 0, totalSpent: 0, totalAvailable: 0 });
    }, [grantRows]);

    return (
        <Card className="rounded-[3rem] border-none shadow-2xl overflow-hidden bg-white/70 dark:bg-slate-900/70 backdrop-blur-md">
            <CardHeader className="bg-muted/30 border-b py-6 flex flex-row items-center justify-between">
                <div>
                    <CardTitle className="text-xl font-black">Institutional Grant Portfolio</CardTitle>
                    <CardDescription className="text-sm font-medium">
                        Sanctioned, received and net available are lifetime grant positions. Committed and actual spend follow the financial period selected above.
                    </CardDescription>
                </div>
            </CardHeader>
            <CardContent className="p-0">
                {items.length > 0 ? (
                    <Table>
                        <TableHeader className="bg-muted/50">
                            <TableRow className="border-none">
                                <TableHead className="pl-8 text-[10px] font-black uppercase">Grant Identity</TableHead>
                                <TableHead className="text-[10px] font-black uppercase">Classification</TableHead>
                                <TableHead className="text-[10px] font-black uppercase">Financial Year</TableHead>
                                <TableHead className="text-[10px] font-black uppercase text-center">Visibility</TableHead>
                                <TableHead className='text-right text-[10px] font-black uppercase'>Sanctioned (Lifetime)</TableHead>
                                <TableHead className='text-right text-[10px] font-black uppercase'>Received (Lifetime)</TableHead>
                                <TableHead className='text-right text-[10px] font-black uppercase'>Committed (Open)</TableHead>
                                <TableHead className='text-right text-[10px] font-black uppercase'>Actual Spend ({periodLabel || 'All years'})</TableHead>
                                <TableHead className='text-right text-[10px] font-black uppercase'>Available Net (Lifetime)</TableHead>
                                <TableHead className='text-right pr-8 text-[10px] font-black uppercase'>Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {grantRows.map(row => {
                                const head = row.party;
                                const isActive = head.isActive !== false;

                                return (
                                    <TableRow key={head.id} className={cn("border-muted/50 hover:bg-primary/5 transition-colors", !isActive && "opacity-50 grayscale bg-muted/5")}>
                                        <TableCell className="pl-8 font-black text-sm uppercase tracking-tight">
                                            <Button variant="link" onClick={() => onItemSelect(head.id)} className="p-0 h-auto font-black text-primary hover:no-underline">
                                                {head.name}
                                            </Button>
                                            {head.sanctionRef && (
                                                <div className="text-[9px] font-mono text-muted-foreground font-normal">Ref: {head.sanctionRef}</div>
                                            )}
                                        </TableCell>
                                        <TableCell><Badge variant="secondary" className="text-[9px] font-bold">{row.classification}</Badge></TableCell>
                                        <TableCell>
                                            <Badge variant="outline" className="text-[9px] font-bold font-mono">{row.fiscalYear || 'Not set'}</Badge>
                                        </TableCell>
                                        <TableCell className="text-center">
                                            {canManageGrants ? (
                                                <div className="flex flex-col items-center gap-1">
                                                    <Switch 
                                                        checked={isActive} 
                                                        onCheckedChange={(val) => handleToggleActive(head, val)} 
                                                        className="data-[state=checked]:bg-primary scale-75"
                                                    />
                                                    <span className="text-[8px] font-black uppercase tracking-widest text-muted-foreground">{isActive ? 'ON' : 'OFF'}</span>
                                                </div>
                                            ) : (
                                                <Badge variant="outline" className="text-[9px] font-bold">{isActive ? 'Active' : 'Inactive'}</Badge>
                                            )}
                                        </TableCell>
                                        <TableCell className="text-right font-mono text-xs font-semibold text-slate-500">{currencyFormatter.format(row.sanctionedAmount)}</TableCell>
                                        <TableCell className="text-right font-mono text-xs font-bold text-slate-800 dark:text-slate-200">{currencyFormatter.format(row.receivedAmount)}</TableCell>
                                        <TableCell className="text-right font-mono text-xs font-bold text-amber-600">{currencyFormatter.format(row.committedAmount)}</TableCell>
                                        <TableCell className="text-right font-mono text-xs font-black text-rose-600">{currencyFormatter.format(row.periodActualExpenditure)}</TableCell>
                                        <TableCell className={cn("text-right font-mono font-black text-sm", row.availableUncommittedBalance >= 0 ? 'text-emerald-600' : 'text-destructive')}>
                                            {currencyFormatter.format(row.availableUncommittedBalance)}
                                        </TableCell>
                                        <TableCell className="text-right pr-8">
                                            {canManageGrants && (
                                                <div className='flex items-center justify-end gap-2'>
                                                    <EditPartyDialog party={head} />
                                                    <AlertDialog>
                                                        <AlertDialogTrigger asChild>
                                                            <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full text-destructive hover:bg-destructive/10">
                                                                <Trash2 className="h-4 w-4" />
                                                            </Button>
                                                        </AlertDialogTrigger>
                                                        <AlertDialogContent className="rounded-3xl border-none shadow-2xl">
                                                            <AlertDialogHeader>
                                                                <AlertDialogTitle className="text-xl font-black">Archive Grant Record?</AlertDialogTitle>
                                                                <AlertDialogDescription className="text-sm font-medium">
                                                                    This will remove <b>{head.name}</b> from the active registry. Historical audit data will remain in the logs.
                                                                </AlertDialogDescription>
                                                            </AlertDialogHeader>
                                                            <AlertDialogFooter>
                                                                <AlertDialogCancel className="rounded-2xl font-bold">Cancel</AlertDialogCancel>
                                                                <AlertDialogAction onClick={() => deleteParty(head.id, head.userId)} className="rounded-2xl font-bold bg-destructive text-white border-none shadow-lg">Delete Permanently</AlertDialogAction>
                                                            </AlertDialogFooter>
                                                        </AlertDialogContent>
                                                    </AlertDialog>
                                                </div>
                                            )}
                                        </TableCell>
                                    </TableRow>
                                );
                            })}
                        </TableBody>
                        <TableFooter className="bg-slate-900 text-white">
                            <TableRow className="border-none font-bold text-sm hover:bg-slate-900">
                                <TableCell colSpan={4} className="pl-8 py-5 uppercase tracking-widest text-[10px] font-black text-white/60">Portfolio Aggregates</TableCell>
                                <TableCell className="text-right font-mono text-xs text-slate-300">{currencyFormatter.format(totals.totalSanctioned)}</TableCell>
                                <TableCell className="text-right font-mono text-xs text-white">{currencyFormatter.format(totals.totalReceived)}</TableCell>
                                <TableCell className="text-right font-mono text-xs text-amber-400">{currencyFormatter.format(totals.totalCommitted)}</TableCell>
                                <TableCell className="text-right font-mono text-xs text-rose-400">{currencyFormatter.format(totals.totalSpent)}</TableCell>
                                <TableCell className={cn("text-right font-mono font-black text-base", totals.totalAvailable >= 0 ? 'text-emerald-400' : 'text-red-400')}>
                                    {currencyFormatter.format(totals.totalAvailable)}
                                </TableCell>
                                <TableCell></TableCell>
                            </TableRow>
                        </TableFooter>
                    </Table>
                ) : (
                    <div className="p-20 text-center text-muted-foreground italic">No grants identified in this branch registry.</div>
                )}
            </CardContent>
        </Card>
    );
};

export default function GrantManagementPage() {
    const {
      parties,
      clearAllUtilizedAmounts,
      currentBranchId,
      currentUserRole,
      currentUserProfile,
      purchasePermissions,
      purchaseOrders,
      expenses,
      advances,
      bills,
      approvalRequests,
    } = useData();
    const [searchQuery, setSearchQuery] = React.useState('');
    const effectiveRole = currentUserRole || currentUserProfile?.role || 'user';
    const isAdmin = effectiveRole === 'admin';
    const isBranch = effectiveRole === 'branch';
    const canManageGrants = hasPermission('canManageGrants', effectiveRole, currentUserProfile?.assignedDuties);
    const [activeTab, setActiveTab] = React.useState('grants');
    const [selectedItemId, setSelectedItemId] = React.useState<string | null>(null);
    const [pendingGrantAdvance, setPendingGrantAdvance] = React.useState<{ grantId: string; amount: number } | null>(null);
    const [hideInactive, setHideInactive] = React.useState(false);
    const { selectedFinancialYear, setSelectedFinancialYear } = useFinancialYear();
    const currentYear = new Date().getFullYear();
    const currentFinancialYearStart = new Date().getMonth() >= 3 ? currentYear : currentYear - 1;
    const financialYearStart = selectedFinancialYear === 'ALL' ? 'ALL' : selectedFinancialYear.slice(0, 4);
    const [customDateRange, setCustomDateRange] = React.useState(false);
    const [customFrom, setCustomFrom] = React.useState(getFinancialYearRange(currentFinancialYearStart).from);
    const [customTo, setCustomTo] = React.useState(getFinancialYearRange(currentFinancialYearStart).to);
    const dateRange = React.useMemo(() => customDateRange
      ? { from: customFrom, to: customTo }
      : financialYearStart === 'ALL'
        ? { from: '0001-01-01', to: new Date().toISOString().slice(0, 10) }
        : getFinancialYearRange(Number(financialYearStart)),
      [customDateRange, customFrom, customTo, financialYearStart]);
    const validDateRange = Boolean(dateRange.from && dateRange.to && dateRange.from <= dateRange.to);
    const periodFilter = (selectedFinancialYear !== 'ALL' || customDateRange) && validDateRange ? dateRange : undefined;
    const periodLabel = selectedFinancialYear === 'ALL' ? 'All years' : `FY ${selectedFinancialYear}`;

    const grants = React.useMemo(() => {
        if (!parties) return [];
        let filteredItems = (parties || []).filter(p => p.type === 'Grant');
        if (searchQuery) {
            filteredItems = filteredItems.filter(p => p.name.toLowerCase().includes(searchQuery.toLowerCase()));
        }
        if (hideInactive) {
            filteredItems = filteredItems.filter(p => p.isActive !== false);
        }
        const sorted = filteredItems.sort((a, b) => a.name.localeCompare(b.name));
        if (selectedFinancialYear === 'ALL') return sorted;

        const { from, to } = getFinancialYearRange(Number(selectedFinancialYear.slice(0, 4)));
        const datedActivity = (grantId: string) => [
          ...(expenses || []).filter(e => e.partyId === grantId || e.grantId === grantId).map(e => toIsoDay(e.date)),
          ...(purchaseOrders || []).filter(po => (po as any).grantId === grantId || (po as any).budgetHeadId === grantId).map(po => toIsoDay((po as any).date || (po as any).orderDate || (po as any).createdAt)),
          ...(advances || []).filter(a => (a as any).grantId === grantId || a.budgetHeadId === grantId || a.partyId === grantId).map(a => toIsoDay(a.date)),
          ...(bills || []).filter(b => (b as any).grantId === grantId || (b as any).partyId === grantId).map(b => toIsoDay((b as any).date || (b as any).billDate || (b as any).createdAt)),
        ].filter(Boolean);

        // A grant belongs to the selected year when its recorded year matches. Grants
        // without a recorded year fall back to having transactions inside the period.
        return sorted.filter(grant => {
          const grantFinancialYear = deriveGrantFiscalYear(grant);
          if (grantFinancialYear) return grantFinancialYear === selectedFinancialYear;
          return datedActivity(grant.id).some(day => day >= from && day <= to);
        });
    }, [parties, searchQuery, hideInactive, selectedFinancialYear, expenses, purchaseOrders, advances, bills]);

    // Compute dynamic, reconciled 10 indicators from real database records
    const portfolioSummary = React.useMemo(() => {
      return calculatePortfolioGrantSummary(
        grants,
        purchasePermissions || [],
        purchaseOrders || [],
        expenses || [],
        [],
        approvalRequests || [],
        periodFilter
      );
    }, [grants, purchasePermissions, purchaseOrders, expenses, approvalRequests, periodFilter]);

    // Count receipts from bank-backed advance/credit entries, linked to their grant head.
    const bankReceivedTotal = React.useMemo(() => {
      const grantIds = new Set(grants.map(grant => grant.id));
      return (advances || []).reduce((total, advance) => {
        const grantId = (advance as any).grantId || advance.budgetHeadId || (advance.isGrantAdvance ? advance.partyId : '');
        const isBankReceipt = Boolean(advance.bankAccountId) || String(advance.paymentMode || '').toLowerCase() === 'bank';
        if (!grantIds.has(grantId) || !isBankReceipt || ['Draft', 'Rejected'].includes(advance.status)) return total;
        return total + Number(advance.amount || advance.approvedAmount || 0);
      }, 0);
    }, [grants, advances]);

    const selectedItem = React.useMemo(() => {
        if (!selectedItemId) return grants.length > 0 ? grants[0] : null;
        return grants.find(g => g.id === selectedItemId) || null;
    }, [selectedItemId, grants]);
    
    React.useEffect(() => {
        if (!selectedItemId && grants.length > 0) {
            setSelectedItemId(grants[0].id);
        }
    }, [grants, selectedItemId]);

    const handleItemSelect = (itemId: string) => {
        setSelectedItemId(itemId);
        setActiveTab('register');
    };

    return (
        <div className="space-y-8 animate-in fade-in duration-500 max-w-[1700px] mx-auto pb-12">
            <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6">
                <div className="space-y-1">
                    <div className="flex items-center gap-2 text-primary font-black uppercase tracking-[0.2em] text-[10px]">
                        <Award className="h-3.5 w-3.5" />
                        Integrated Institutional Grant & Financial Control
                    </div>
                    <h1 className="text-3xl font-black tracking-tighter md:text-5xl text-slate-900 dark:text-slate-50">
                        Grant Hub
                    </h1>
                    <p className="text-muted-foreground font-medium text-base">
                        Manage institutional endowments, branch allotments, verified bills, and finance ledger reconciliations.
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 rounded-2xl border bg-white dark:bg-slate-900 px-4 py-3 shadow-sm">
                    <div className="flex items-center gap-2 text-primary">
                        <CalendarDays className="h-4 w-4" />
                        <Label className="text-[10px] font-black uppercase tracking-widest">Financial Period</Label>
                    </div>
                    {!customDateRange ? (
                      <Select value={financialYearStart} onValueChange={(value) => setSelectedFinancialYear(value === 'ALL' ? 'ALL' : `${value}-${Number(value) + 1}`)}>
                        <SelectTrigger className="h-9 w-[150px] rounded-xl text-xs font-bold"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="ALL">All financial years</SelectItem>
                          {Array.from({ length: 12 }, (_, index) => currentFinancialYearStart - index).map(year => (
                            <SelectItem key={year} value={String(year)}>{year}–{String(year + 1).slice(-2)}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        <Input aria-label="From date" type="date" value={customFrom} onChange={e => setCustomFrom(e.target.value)} className="h-9 w-[145px] rounded-xl text-xs" />
                        <span className="text-xs text-muted-foreground">to</span>
                        <Input aria-label="To date" type="date" value={customTo} onChange={e => setCustomTo(e.target.value)} className="h-9 w-[145px] rounded-xl text-xs" />
                      </div>
                    )}
                    <Button type="button" variant="outline" size="sm" className="h-9 rounded-xl text-xs" onClick={() => setCustomDateRange(v => !v)}>
                      {customDateRange ? 'Use Financial Year' : 'Custom Range'}
                    </Button>
                    <span className="text-[10px] font-semibold text-muted-foreground">{validDateRange ? dateRange.from + ' — ' + dateRange.to : 'Select a valid date range'}</span>
                </div>
                <div className="flex flex-wrap items-center gap-3 bg-white dark:bg-slate-900 p-3 rounded-[2rem] border shadow-lg">
                    <div className="flex items-center gap-2 px-2 border-r mr-2">
                        <EyeOff className={cn("h-4 w-4 transition-colors", hideInactive ? "text-primary" : "text-muted-foreground")} />
                        <Label htmlFor="hide-inactive-grants" className="text-[10px] font-black uppercase tracking-widest cursor-pointer">Hide Inactive</Label>
                        <Switch 
                            id="hide-inactive-grants" 
                            checked={hideInactive} 
                            onCheckedChange={setHideInactive}
                            className="data-[state=checked]:bg-primary scale-75"
                        />
                    </div>
                    <div className="grid gap-1 px-2">
                        <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest ml-1">Search Matrix</Label>
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                            <Input
                                placeholder="Find grant..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="pl-9 border-none bg-muted/50 rounded-xl h-9 text-xs font-bold w-44 shadow-inner"
                            />
                        </div>
                    </div>
                    <div className="pl-2 border-l flex gap-2">
                        {canManageGrants && <AddPartyDialog preselectedType='Grant' onGrantAdvanceRequested={(grantId, amount) => setPendingGrantAdvance({ grantId, amount })} trigger={<Button size="default" className="h-10 px-5 rounded-2xl font-black text-xs shadow-md"><PlusCircle className="mr-1.5 h-4 w-4" /> New Grant</Button>} />}
                    </div>
                </div>
            </div>

            <p className="text-[11px] font-semibold text-muted-foreground">
              Sanctioned, received and available net are lifetime grant positions. Committed and actual spend follow {periodLabel}.
              Grants without a recorded financial year appear only when they have transactions in the period.
            </p>

            {/* Top 10 Calculated Indicators */}
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                <Card className="rounded-2xl border-none shadow-md bg-white dark:bg-slate-900 p-4">
                    <div className="text-[9px] font-black uppercase tracking-wider text-muted-foreground">1. Total Corpus</div>
                    <div className="text-xl font-black text-slate-900 dark:text-slate-100 mt-1 font-mono">{currencyFormatter.format(portfolioSummary.totalSanctioned)}</div>
                    <div className="text-[9px] text-muted-foreground mt-0.5">Sanctioned limits (lifetime)</div>
                </Card>

                <Card className="rounded-2xl border-none shadow-md bg-white dark:bg-slate-900 p-4">
                    <div className="text-[9px] font-black uppercase tracking-wider text-blue-600">2. Total Received</div>
                    <div className="text-xl font-black text-blue-600 mt-1 font-mono">{currencyFormatter.format(bankReceivedTotal)}</div>
                    <div className="text-[9px] text-muted-foreground mt-0.5">Received in bank by grant head (lifetime)</div>
                </Card>

                <Card className="rounded-2xl border-none shadow-md bg-white dark:bg-slate-900 p-4">
                    <div className="text-[9px] font-black uppercase tracking-wider text-rose-600">5. Actual Spend</div>
                    <div className="text-xl font-black text-rose-600 mt-1 font-mono">{currencyFormatter.format(portfolioSummary.totalPeriodActualExpenditure)}</div>
                    <div className="text-[9px] text-muted-foreground mt-0.5">Posted finance expenses in {periodLabel}</div>
                </Card>

                <Card className="rounded-2xl border-none shadow-md bg-white dark:bg-slate-900 p-4">
                    <div className="text-[9px] font-black uppercase tracking-wider text-slate-600">6. Unverified Bills</div>
                    <div className="text-xl font-black text-slate-800 dark:text-slate-200 mt-1 font-mono">{portfolioSummary.totalBillsAwaitingVerification}</div>
                    <div className="text-[9px] text-muted-foreground mt-0.5">Awaiting store/bill audit</div>
                </Card>

                <Card className="rounded-2xl border-none shadow-md bg-white dark:bg-slate-900 p-4">
                    <div className="text-[9px] font-black uppercase tracking-wider text-emerald-600">8. Unspent Cash</div>
                    <div className="text-xl font-black text-emerald-600 mt-1 font-mono">{currencyFormatter.format(portfolioSummary.totalUnspentCash)}</div>
                    <div className="text-[9px] text-muted-foreground mt-0.5">Received minus paid</div>
                </Card>

                <Card className={cn(
                    "rounded-2xl border-none shadow-md p-4",
                    portfolioSummary.totalAvailableUncommitted >= 0 ? "bg-emerald-600 text-white" : "bg-destructive text-white"
                )}>
                    <div className="text-[9px] font-black uppercase tracking-wider opacity-80">10. Available Net</div>
                    <div className="text-xl font-black mt-1 font-mono">{currencyFormatter.format(portfolioSummary.totalAvailableUncommitted)}</div>
                    <div className="text-[9px] opacity-80 mt-0.5">Safe uncommitted surplus (lifetime)</div>
                </Card>
            </div>

            {/* Main Tabs Navigation */}
            <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full space-y-6">
                <div className="w-full overflow-x-auto no-scrollbar py-1">
                    <TabsList className="bg-slate-100 dark:bg-slate-800 p-1.5 rounded-2xl h-auto flex gap-1.5 min-w-[900px]">
                        {[
                            { value: 'grants', label: 'Grant Portfolio', icon: Award },
                            { value: 'register', label: 'Detailed Register', icon: FileText },
                            { value: 'material-verification', label: 'Material & Bills Verification', icon: PackageCheck },
                            { value: 'finance-linkage', label: 'Finance Linkage & Vouchers', icon: Landmark },
                            { value: 'advance-received', label: 'Advance Received', icon: HandCoins },
                            { value: 'utilization-reports', label: 'Utilization & UC Reports', icon: BarChart3 },
                        ].map(tab => (
                            <TabsTrigger 
                                key={tab.value} value={tab.value}
                                className="flex-1 py-2.5 px-3 rounded-xl text-xs font-bold gap-2 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-sm"
                            >
                                <tab.icon className="h-4 w-4 shrink-0" />
                                <span>{tab.label}</span>
                            </TabsTrigger>
                        ))}
                    </TabsList>
                </div>

                <div className="pt-2">
                    {/* Tab 1: Grant Portfolio */}
                    <TabsContent value="grants" className="m-0 focus-visible:ring-0">
                        <GrantTable
                          items={grants}
                          onItemSelect={handleItemSelect}
                          canManageGrants={canManageGrants}
                          isAdmin={isAdmin}
                          purchasePermissions={purchasePermissions || []}
                          purchaseOrders={purchaseOrders || []}
                          expenses={expenses || []}
                          dateRange={periodFilter}
                          periodLabel={periodLabel}
                        />
                    </TabsContent>

                    {/* Tab 2: Detailed Register */}
                    <TabsContent value="register" className="m-0 focus-visible:ring-0">
                        <Card className="rounded-[3rem] border-none shadow-2xl overflow-hidden bg-white/70 dark:bg-slate-900/70 backdrop-blur-md">
                            <CardHeader className="bg-muted/20 border-b py-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
                                <div>
                                    <CardTitle className="text-xl font-black text-slate-900 dark:text-slate-100">Institutional Grant Register</CardTitle>
                                    <CardDescription className="text-sm font-medium">Detailed expense transactions and audit trail for the selected portfolio item.</CardDescription>
                                </div>
                                <div className="grid gap-1.5 w-64">
                                    <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Selection</Label>
                                    <Select value={selectedItemId || ''} onValueChange={(value) => setSelectedItemId(value)}>
                                        <SelectTrigger className="h-10 rounded-xl bg-white dark:bg-slate-800 shadow-inner font-bold border-none">
                                            <SelectValue placeholder="Select Grant" />
                                        </SelectTrigger>
                                        <SelectContent className="rounded-2xl shadow-2xl border-primary/10">
                                            {parties.filter(p => p.type === 'Grant').map(g => (
                                                <SelectItem key={g.id} value={g.id} className="font-bold">{g.name}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                            </CardHeader>
                            <CardContent className="p-6">
                                {selectedItem ? (
                                    <GrantExpenseRegister grant={selectedItem} dateRange={dateRange} />
                                ) : (
                                    <div className="text-center p-20 text-muted-foreground italic bg-muted/10 border-2 border-dashed rounded-3xl">
                                        <Award className="h-12 w-12 mx-auto opacity-10 mb-4" />
                                        <p className="text-xl font-black tracking-tight">Portfolio Selection Required</p>
                                        <p className="text-sm">Please select a grant from the registry to view its historical movements.</p>
                                    </div>
                                )}
                            </CardContent>
                        </Card>
                    </TabsContent>


                    {/* Tab 4: Material & Bills Verification */}
                    <TabsContent value="material-verification" className="m-0 focus-visible:ring-0">
                        <GrantMaterialVerificationTab />
                    </TabsContent>

                    {/* Tab 5: Grant Transactions & Finance Linkage */}
                    <TabsContent value="finance-linkage" className="m-0 focus-visible:ring-0">
                        <GrantFinanceLinkageTab grants={grants} dateRange={validDateRange ? dateRange : undefined} />
                    </TabsContent>

                    {/* Advance received and utilization reconciliation */}
                    <TabsContent value="advance-received" className="m-0 focus-visible:ring-0">
                        <GrantAdvanceReceivedTab
                          grants={grants}
                          advances={advances || []}
                          expenses={expenses || []}
                          bills={bills || []}
                        />
                    </TabsContent>

                    {/* Tab 8: Utilization and Audit Reports */}
                    <TabsContent value="utilization-reports" className="m-0 focus-visible:ring-0">
                        <GrantUtilizationAuditTab
                          grants={grants}
                          purchasePermissions={purchasePermissions || []}
                          purchaseOrders={purchaseOrders || []}
                          expenses={expenses || []}
                          approvalRequests={approvalRequests || []}
                        />
                    </TabsContent>
                </div>
            </Tabs>
            {canManageGrants && (
              <RecordGrantAdvanceDialog
                grants={(parties || []).filter(party => party.type === 'Grant')}
                advances={advances || []}
                defaultGrantId={pendingGrantAdvance?.grantId}
                initialAmount={pendingGrantAdvance?.amount}
                open={Boolean(pendingGrantAdvance)}
                onOpenChange={(nextOpen) => { if (!nextOpen) setPendingGrantAdvance(null); }}
              />
            )}
        </div>
    );
}

