'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from '@/components/ui/table';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { GrantExpenseRegister } from '@/app/dashboard/grant/grant-expense-register';
import PurchasePermissionsTab from '@/app/dashboard/grant/purchase-permissions-tab';
import { Filter, X, Award, TrendingUp, HandCoins, Wallet, Search, LayoutGrid, FileText, ShieldCheck, CheckCircle2, EyeOff } from 'lucide-react';
import type { GrantBalanceBreakdown, Party } from '@/lib/types';
import { Badge } from '@/components/ui/badge';
import { EditPartyDialog } from '@/components/parties/edit-party-dialog';
import { useToast } from '@/hooks/use-toast';
import { sendGrantSanctionNotificationAction } from '@/app/actions';
import { cn } from '@/lib/utils';
import { Switch } from '@/components/ui/switch';
import { calculatePortfolioGrantSummary } from '@/lib/grant-financial-engine';
import {
  SGPC_ASSISTANCE_CATEGORIES,
  canRoleSanctionGrant,
  detectGrantDiscrepanciesAndIntelligence,
} from '@/lib/grant-management-service';
import { FileDown, AlertTriangle } from 'lucide-react';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'decimal',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const UserNameCell = React.memo(({ userId }: { userId: string }) => {
    const { getUserName } = useData();
    return <>{getUserName(userId)}</>;
});
UserNameCell.displayName = 'UserNameCell';


const AdminGrantTable = ({
    items,
    breakdownMap,
    onItemSelect,
}: {
    items: Party[];
    breakdownMap: Map<string, GrantBalanceBreakdown>;
    onItemSelect: (grantId: string) => void;
}) => {
    const { updateParty, getUserName, currentUserProfile } = useData();
    const { toast } = useToast();
    const canAuthorise = canRoleSanctionGrant(currentUserProfile?.role);

    const handleUpdateStatus = (grant: Party, status: Party['status'], isLocked: boolean) => {
        if (!canAuthorise) {
            toast({
                variant: 'destructive',
                title: 'Authority Restricted',
                description: `Role "${currentUserProfile?.role || 'unknown'}" cannot authorize or modify grant sanctions.`,
            });
            return;
        }
        updateParty(grant.id, grant.userId, { status, isLocked });
        if (status === 'Approved') {
            sendGrantSanctionNotificationAction({
                grantName: grant.name,
                sanctionedAmount: Number(grant.sanctionedAmount ?? grant.preapprovedAmount) || 0,
                sanctionedBy: 'Central Grants Directorate',
                purpose: grant.category || 'Institutional Relief Scheme Allotment',
            }).catch(err => console.warn('[Grant Sanction Notice]:', err));
        }
        toast({ title: 'Success', description: `Grant "${grant.name}" status updated to ${status}.` });
    };

    const handleToggleActive = async (party: Party, isActive: boolean) => {
        if (!canAuthorise) return;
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

    const totals = React.useMemo(() => {
        return items.reduce((acc, head) => {
            const b = breakdownMap.get(head.id);
            const sanctioned = b ? b.sanctionedAmount : Number(head.sanctionedAmount ?? head.preapprovedAmount ?? 0);
            const received = b ? b.receivedAmount : Number(head.receivedAmount ?? 0);
            const utilized = b ? b.actualExpenditure : Number(head.utilizedAmount ?? 0);
            const balance = b ? b.availableUncommittedBalance : (received - utilized);

            acc.totalAllotment += sanctioned;
            acc.totalReceived += received;
            acc.utilizedAmount += utilized;
            acc.balance += balance;
            return acc;
        }, { totalAllotment: 0, totalReceived: 0, utilizedAmount: 0, balance: 0 });
    }, [items, breakdownMap]);

    return (
        <Card className="rounded-[3rem] border-none shadow-2xl overflow-hidden bg-white/50 backdrop-blur-sm">
            <CardHeader className="bg-muted/30 border-b py-6">
                <CardTitle className="text-xl font-black text-slate-900">Consolidated Grant Audit</CardTitle>
                <CardDescription className="text-sm font-medium">
                    Centralized review hub for all branch-level grant allotments and expenditures.
                </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
                {items.length > 0 ? (
                    <Table>
                        <TableHeader className="bg-muted/50">
                            <TableRow className="border-none">
                                <TableHead className="pl-8 text-[10px] font-black uppercase">Grant Name</TableHead>
                                <TableHead className="text-[10px] font-black uppercase">Source Branch</TableHead>
                                <TableHead className="text-[10px] font-black uppercase">Audit Status</TableHead>
                                <TableHead className="text-[10px] font-black uppercase text-center">Visibility</TableHead>
                                <TableHead className='text-right text-[10px] font-black uppercase'>Corpus</TableHead>
                                <TableHead className='text-right text-[10px] font-black uppercase'>Utilization</TableHead>
                                <TableHead className='text-right text-[10px] font-black uppercase'>Balance</TableHead>
                                <TableHead className='text-right pr-8 text-[10px] font-black uppercase'>Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {items.map(head => {
                                const b = breakdownMap.get(head.id);
                                const total = b ? b.sanctionedAmount : Number(head.sanctionedAmount ?? head.preapprovedAmount ?? 0);
                                const utilized = b ? b.actualExpenditure : Number(head.utilizedAmount ?? 0);
                                const balance = b ? b.availableUncommittedBalance : (Number(head.receivedAmount ?? 0) - utilized);
                                const isActive = head.isActive !== false;

                                const status = head.status || 'Pending';
                                let statusVariant: 'default' | 'secondary' | 'destructive' = 'secondary';
                                if (status === 'Approved') statusVariant = 'default';
                                if (status === 'Rejected') statusVariant = 'destructive';

                                return (
                                    <TableRow key={head.id} className={cn("border-muted/50 hover:bg-primary/5 transition-all", !isActive && "opacity-50 grayscale bg-muted/5")}>
                                        <TableCell className="pl-8 font-black text-sm uppercase tracking-tight">
                                            <Button variant="link" onClick={() => onItemSelect(head.id)} className="p-0 h-auto font-black text-primary hover:no-underline">
                                                {head.name}
                                            </Button>
                                        </TableCell>
                                        <TableCell><Badge variant="outline" className="font-bold text-[10px] uppercase border-primary/20 text-primary"><UserNameCell userId={head.userId} /></Badge></TableCell>
                                        <TableCell><Badge variant={statusVariant} className="text-[9px] font-black uppercase">{status}</Badge></TableCell>
                                        <TableCell className="text-center">
                                            <div className="flex flex-col items-center gap-1">
                                                <Switch 
                                                    checked={isActive} 
                                                    onCheckedChange={(val) => handleToggleActive(head, val)} 
                                                    className="data-[state=checked]:bg-primary scale-75"
                                                />
                                                <span className="text-[8px] font-black uppercase tracking-widest text-muted-foreground">{isActive ? 'ON' : 'OFF'}</span>
                                            </div>
                                        </TableCell>
                                        <TableCell className="text-right font-black text-slate-600">{currencyFormatter.format(total)}</TableCell>
                                        <TableCell className="text-right text-red-600 font-black">{currencyFormatter.format(utilized)}</TableCell>
                                        <TableCell className={cn("text-right font-black", balance >= 0 ? 'text-green-600' : 'text-destructive')}>
                                            {currencyFormatter.format(balance)}
                                        </TableCell>
                                        <TableCell className='text-right pr-8'>
                                            <div className="flex items-center justify-end gap-2">
                                                <EditPartyDialog party={head} />
                                                {status !== 'Approved' && (
                                                    <Button onClick={() => handleUpdateStatus(head, 'Approved', true)} size="sm" variant="outline" className="h-8 rounded-xl font-bold border-green-200 text-green-600 hover:bg-green-50">Authorize</Button>
                                                )}
                                                {status !== 'Rejected' && (
                                                    <Button onClick={() => handleUpdateStatus(head, 'Rejected', false)} size="sm" variant="ghost" className="h-8 rounded-xl font-bold text-destructive hover:bg-destructive/10">Deny</Button>
                                                )}
                                                {status !== 'Pending' && (
                                                    <Button onClick={() => handleUpdateStatus(head, 'Pending', false)} size="sm" variant="ghost" className="h-8 rounded-xl font-bold text-muted-foreground hover:bg-muted">Revert</Button>
                                                )}
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                );
                            })}
                        </TableBody>
                        <TableFooter className="bg-slate-900 text-white">
                            <TableRow className="border-none font-bold text-base hover:bg-slate-900">
                                <TableCell colSpan={4} className="pl-8 py-6 uppercase tracking-widest text-[10px] font-black text-white/60 text-right">Portfolio Aggregate Audit</TableCell>
                                <TableCell className="text-right">{currencyFormatter.format(totals.totalAllotment)}</TableCell>
                                <TableCell className="text-right text-red-400">{currencyFormatter.format(totals.utilizedAmount)}</TableCell>
                                <TableCell className={cn("text-right font-black text-lg", totals.balance >= 0 ? 'text-green-400' : 'text-red-400')}>
                                    {currencyFormatter.format(totals.balance)}
                                </TableCell>
                                <TableCell></TableCell>
                            </TableRow>
                        </TableFooter>
                    </Table>
                ) : (
                    <div className="p-20 text-center text-muted-foreground italic">No portfolio data available for the selected filters.</div>
                )}
            </CardContent>
        </Card>
    );
};

export function AdminGrantManagementClient() {
    const {
      parties,
      purchasePermissions,
      expenses,
      purchaseOrders,
      advances,
      bills,
      selectedUserIdForAdmin,
      setSelectedUserIdForAdmin,
      safeNonAdminUsers,
      getUserName,
    } = useData();
    const [searchQuery, setSearchQuery] = React.useState('');
    const [categoryFilter, setCategoryFilter] = React.useState('all');
    const [activeTab, setActiveTab] = React.useState('grants');
    const [selectedItemId, setSelectedItemId] = React.useState<string | null>(null);
    const [hideInactive, setHideInactive] = React.useState(false);

    const grants = React.useMemo(() => {
        let filteredItems = (parties || []).filter(p => p.type === 'Grant');
        if (searchQuery) {
            filteredItems = filteredItems.filter(p => p.name.toLowerCase().includes(searchQuery.toLowerCase()));
        }
        if (categoryFilter !== 'all') {
            filteredItems = filteredItems.filter(p => (p.grantCategoryCode || p.category) === categoryFilter);
        }
        if (hideInactive) {
            filteredItems = filteredItems.filter(p => p.isActive !== false);
        }
        return filteredItems.sort((a,b) => a.name.localeCompare(b.name));
    }, [parties, searchQuery, categoryFilter, hideInactive]);

    const { breakdowns, totals: engineTotals } = React.useMemo(() => {
        return calculatePortfolioGrantSummary(
          grants,
          [],
          purchasePermissions || [],
          expenses || [],
          purchaseOrders || [],
          advances || [],
          bills || []
        );
    }, [grants, purchasePermissions, expenses, purchaseOrders, advances, bills]);

    const breakdownMap = React.useMemo(
      () => new Map(breakdowns.map(b => [b.grantId, b])),
      [breakdowns]
    );

    const intelligence = React.useMemo(() => {
        return detectGrantDiscrepanciesAndIntelligence({
          grants,
          breakdowns,
          expenses: expenses || [],
          advances: advances || [],
          bills: bills || [],
        });
    }, [grants, breakdowns, expenses, advances, bills]);

    const totals = React.useMemo(() => ({
      totalAllotment: engineTotals.totalSanctioned,
      totalReceived: engineTotals.totalReceived,
      utilizedAmount: engineTotals.totalActualExpenditure,
      committedAmount: engineTotals.totalCommitted,
      balance: engineTotals.totalAvailable,
    }), [engineTotals]);

    const handleExportConsolidatedCsv = () => {
      const headers = ['Grant Name', 'Branch/Owner', 'Sanction Ref', 'Sanctioned', 'Verified Received', 'Committed', 'Actual Expenditure', 'Available Net', 'UC Status'];
      const rows = grants.map(g => {
        const b = breakdownMap.get(g.id);
        return [
          `"${(g.name || '').replace(/"/g, '""')}"`,
          `"${getUserName(g.userId)}"`,
          `"${g.sanctionRef || ''}"`,
          b?.sanctionedAmount ?? 0,
          b?.receivedAmount ?? 0,
          b?.committedAmount ?? 0,
          b?.actualExpenditure ?? 0,
          b?.availableUncommittedBalance ?? 0,
          `"${g.ucStatus || 'Pending'}"`,
        ].join(',');
      });
      const blob = new Blob([[headers.join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `sgpc-consolidated-grant-audit-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    };

    const selectedItem = React.useMemo(() => {
        if (!selectedItemId) return grants.length > 0 ? grants[0] : null;
        return grants.find(g => g.id === selectedItemId) || null;
    }, [selectedItemId, grants]);
    
    React.useEffect(() => {
        if (!selectedItemId && grants.length > 0) {
            setSelectedItemId(grants[0].id);
        } else if (grants.length === 0) {
            setSelectedItemId(null);
        }
    }, [grants, selectedItemId]);

    const handleItemSelect = (itemId: string) => {
        setSelectedItemId(itemId);
        setActiveTab('register');
    };

    return (
        <div className="space-y-10 animate-in fade-in duration-500 max-w-[1600px] mx-auto text-slate-900">
            <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-8">
                <div className="space-y-1">
                    <div className="flex items-center gap-2 text-primary font-black uppercase tracking-[0.2em] text-[10px]">
                        <Award className="h-3 w-3" />
                        Management Portfolio Review
                    </div>
                    <h1 className="text-4xl font-black tracking-tighter md:text-5xl lg:text-6xl text-slate-900 dark:text-slate-50">
                        Grant Oversight
                    </h1>
                    <p className="text-muted-foreground font-medium text-lg">
                        Global authorization and multi-branch grant utilization monitoring.
                    </p>
                </div>
                
                <div className="flex flex-wrap items-center gap-4 bg-white dark:bg-slate-900 p-4 rounded-[2.5rem] border shadow-xl">
                    <div className="flex items-center gap-2 px-2 border-r mr-2">
                        <EyeOff className={cn("h-4 w-4 transition-colors", hideInactive ? "text-primary" : "text-muted-foreground")} />
                        <Label htmlFor="hide-inactive-funds-admin" className="text-[10px] font-black uppercase tracking-widest cursor-pointer">Hide Inactive</Label>
                        <Switch 
                            id="hide-inactive-funds-admin" 
                            checked={hideInactive} 
                            onCheckedChange={setHideInactive}
                            className="data-[state=checked]:bg-primary scale-75"
                        />
                    </div>
                    <div className="grid gap-1.5 px-2">
                        <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest ml-1">Branch Selection</Label>
                        <div className="flex items-center gap-2">
                            <Filter className="h-4 w-4 text-muted-foreground group-hover:text-primary transition-colors" />
                            <Select
                                value={selectedUserIdForAdmin || 'all-users'}
                                onValueChange={(val) => setSelectedUserIdForAdmin(val === 'all-users' ? null : val)}
                            >
                                <SelectTrigger className="w-[220px] border-none bg-muted/50 rounded-2xl font-bold h-10">
                                    <SelectValue placeholder="All Branches" />
                                </SelectTrigger>
                                <SelectContent className="rounded-2xl shadow-2xl border-primary/10">
                                    <SelectItem value="all-users" className="font-bold text-primary italic">Global View (All)</SelectItem>
                                    {safeNonAdminUsers.map(user => (
                                        <SelectItem key={user.uid} value={user.uid}>{user.displayName || user.email}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            {selectedUserIdForAdmin && (
                                <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full" onClick={() => setSelectedUserIdForAdmin(null)}>
                                    <X className="h-4 w-4 text-destructive" />
                                </Button>
                            )}
                        </div>
                    </div>
                    <div className="grid gap-1.5 px-2 border-l">
                        <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest ml-1">Category</Label>
                        <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                            <SelectTrigger className="w-[180px] border-none bg-muted/50 rounded-xl font-bold h-10 text-xs">
                                <SelectValue placeholder="All Categories" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">All Categories</SelectItem>
                                {SGPC_ASSISTANCE_CATEGORIES.map(c => (
                                    <SelectItem key={c.code} value={c.code}>{c.title}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="grid gap-1.5 px-2 border-l">
                        <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest ml-1">Universal Search</Label>
                        <div className="flex items-center gap-2">
                            <div className="relative">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                                <Input
                                    placeholder="Find grant..."
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    className="pl-10 border-none bg-muted/50 rounded-xl h-10 text-xs font-bold w-44 shadow-inner"
                                />
                            </div>
                            <Button type="button" variant="outline" size="sm" onClick={handleExportConsolidatedCsv} className="h-10 rounded-xl text-xs font-bold gap-1.5">
                                <FileDown className="h-3.5 w-3.5" /> Export
                            </Button>
                        </div>
                    </div>
                </div>
            </div>

            {(intelligence.negativeCashGrants.length > 0 || intelligence.duplicateFundingConflicts.length > 0 || intelligence.pendingUcCount > 0) && (
              <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs text-amber-950">
                <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                <span>
                  <strong>Central Audit Intelligence:</strong> {intelligence.pendingUcCount} UC(s) pending • {intelligence.negativeCashGrants.length} negative/overdrawn grant(s) • {intelligence.duplicateFundingConflicts.length} duplicate funding conflict(s) • UC Compliance Score: <strong>{intelligence.ucComplianceScorePct}%</strong>
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <Card className="rounded-[2.5rem] border-none shadow-xl bg-gradient-to-br from-primary/5 to-white">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-[10px] font-black uppercase tracking-widest text-primary/70 flex items-center gap-2">
                            <HandCoins className="h-3 w-3" />
                            Consolidated Corpus
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-3xl font-black tracking-tighter text-slate-900">{currencyFormatter.format(totals.totalAllotment)}</div>
                        <p className="text-[10px] font-bold text-muted-foreground mt-1 uppercase">Verified Received: {currencyFormatter.format(totals.totalReceived)}</p>
                    </CardContent>
                </Card>
                <Card className="rounded-[2.5rem] border-none shadow-xl bg-gradient-to-br from-indigo-50 to-white">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-[10px] font-black uppercase tracking-widest text-indigo-700 flex items-center gap-2">
                            <TrendingUp className="h-3 w-3" />
                            Audit-Ready Utilization
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-3xl font-black tracking-tighter text-indigo-900">{currencyFormatter.format(totals.utilizedAmount)}</div>
                        <p className="text-[10px] font-bold text-indigo-700/60 mt-1 uppercase">Total Realized Expenditures</p>
                    </CardContent>
                </Card>
                <Card className={cn(
                    "rounded-[2.5rem] border-none shadow-xl transition-all duration-500",
                    totals.balance >= 0 ? "bg-primary text-white shadow-primary/30" : "bg-destructive text-white shadow-destructive/30"
                )}>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-[10px] font-black uppercase tracking-widest opacity-70 flex items-center gap-2">
                            <Wallet className="h-3 w-3" />
                            Remaining Liquidity
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-3xl font-black tracking-tighter">{currencyFormatter.format(totals.balance)}</div>
                        <p className="text-[10px] font-bold opacity-70 mt-1 uppercase">{totals.balance >= 0 ? 'Net Unallocated Position' : 'Net Liquidity Deficit'}</p>
                    </CardContent>
                </Card>
            </div>

            <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full space-y-10">
                <div className="relative">
                    <div className="absolute top-1/2 left-0 w-full h-px bg-muted -translate-y-1/2 -z-10" />
                    <TabsList className="bg-transparent h-auto w-full flex flex-wrap justify-between gap-4 p-0">
                        {[
                            { value: 'grants', label: 'Consolidated Audit', icon: Award },
                            { value: 'register', label: 'Detailed Ledger', icon: FileText },
                            { value: 'permissions', label: 'Institutional Clearances', icon: ShieldCheck },
                        ].map(tab => (
                            <TabsTrigger 
                                key={tab.value} value={tab.value}
                                className={cn(
                                    "flex-1 min-w-[140px] flex flex-col items-center gap-2 bg-white dark:bg-slate-900 border-2 p-4 rounded-2xl transition-all duration-300 shadow-sm",
                                    "data-[state=active]:border-primary data-[state=active]:bg-primary/5 data-[state=active]:shadow-lg data-[state=active]:-translate-y-1.5",
                                    "hover:border-primary hover:bg-primary/10 hover:shadow-md hover:-translate-y-1"
                                )}
                            >
                                <div className={cn(
                                    "h-10 w-10 rounded-xl flex items-center justify-center transition-all duration-300",
                                    activeTab === tab.value ? "bg-primary text-white scale-110 shadow-lg" : "bg-muted text-muted-foreground group-hover:bg-primary/20"
                                )}>
                                    <tab.icon className="h-5 w-5" />
                                </div>
                                <span className="text-xs font-black uppercase tracking-tight">{tab.label}</span>
                            </TabsTrigger>
                        ))}
                    </TabsList>
                </div>

                <div className="pt-2">
                    <TabsContent value="grants" className="m-0 focus-visible:ring-0">
                        <AdminGrantTable items={grants} breakdownMap={breakdownMap} onItemSelect={handleItemSelect} />
                    </TabsContent>
                    <TabsContent value="register" className="m-0 focus-visible:ring-0">
                        <Card className="rounded-[3rem] border-none shadow-2xl overflow-hidden bg-white/50 backdrop-blur-sm">
                            <CardHeader className="bg-muted/20 border-b py-6 flex-row items-center justify-between text-slate-900">
                                <div>
                                    <CardTitle className="text-xl font-black">Audit Register</CardTitle>
                                    <CardDescription className="text-sm font-medium">Detailed transaction movements for selected institutional funds.</CardDescription>
                                </div>
                                <div className="grid gap-1.5 w-64">
                                    <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Audit Target</Label>
                                    <Select value={selectedItemId || ''} onValueChange={(value) => setSelectedItemId(value)}>
                                        <SelectTrigger className="h-10 rounded-xl bg-white shadow-inner font-bold border-none">
                                            <SelectValue placeholder="Choose Grant" />
                                        </SelectTrigger>
                                        <SelectContent className="rounded-2xl shadow-2xl border-primary/10">
                                            {grants.map(g => (
                                                <SelectItem key={g.id} value={g.id} className="font-bold">{g.name}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                            </CardHeader>
                            <CardContent className="p-6">
                                {selectedItem ? (
                                    <GrantExpenseRegister grant={selectedItem} />
                                ) : (
                                    <div className="text-center p-20 text-muted-foreground italic bg-muted/10 border-2 border-dashed rounded-3xl">
                                        <Award className="h-12 w-12 mx-auto opacity-10 mb-4" />
                                        <p className="text-xl font-black tracking-tight">Oversight Selection Required</p>
                                        <p className="text-sm">Select a branch line item from the registry above to begin verification.</p>
                                    </div>
                                )}
                            </CardContent>
                        </Card>
                    </TabsContent>
                    <TabsContent value="permissions" className="m-0 focus-visible:ring-0">
                        <PurchasePermissionsTab hideAddButton={true} />
                    </TabsContent>
                </div>
            </Tabs>
        </div>
    );
}
