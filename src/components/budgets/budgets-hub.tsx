'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { 
  PlusCircle, 
  RotateCw, 
  Trash2, 
  Filter, 
  X, 
  PiggyBank, 
  TrendingUp, 
  Wallet, 
  ArrowUpRight, 
  Search, 
  LayoutGrid,
  FileText,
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AddPartyDialog } from '@/components/parties/add-party-dialog';
import { EditPartyDialog } from '@/components/parties/edit-party-dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { GrantExpenseRegister } from '@/app/dashboard/grant/grant-expense-register';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { useFinancialYear } from '@/context/financial-year-context';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});


const BudgetTable = ({ items, typeLabel, onItemSelect }: { items: Party[], typeLabel: string, onItemSelect: (id: string) => void }) => {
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

    const totals = React.useMemo(() => {
        return items.reduce((acc, head) => {
            const total = head.preapprovedAmount || 0;
            const utilized = head.utilizedAmount || 0;
            const balance = head.nature === 'Income' ? utilized - total : total - utilized;

            acc.totalAllotment += total;
            acc.utilizedAmount += utilized;
            acc.balance += balance;
            return acc;
        }, { totalAllotment: 0, utilizedAmount: 0, balance: 0 });
    }, [items]);

    return (
        <Card className="rounded-[3rem] border-none shadow-2xl overflow-hidden">
            <CardHeader className="bg-muted/30 border-b py-6">
                <CardTitle className="text-xl font-black">{typeLabel}</CardTitle>
                <CardDescription className="text-sm font-medium">
                    Detailed breakdown of your institutional {typeLabel.toLowerCase()}.
                </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
                {items.length > 0 ? (
                    <Table>
                        <TableHeader className="bg-muted/50">
                            <TableRow className="border-none">
                                <TableHead className="pl-8 text-[10px] font-black uppercase">Fund Name</TableHead>
                                <TableHead className="text-[10px] font-black uppercase">Classification</TableHead>
                                <TableHead className="text-[10px] font-black uppercase text-center">Visibility</TableHead>
                                <TableHead className='text-right text-[10px] font-black uppercase'>Annual Demand</TableHead>
                                <TableHead className='text-right text-[10px] font-black uppercase'>Realized Spends</TableHead>
                                <TableHead className='text-right text-[10px] font-black uppercase'>Available</TableHead>
                                <TableHead className='text-right pr-8 text-[10px] font-black uppercase'>Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        
                        <TableBody>
                            {items.map(head => {
                                const utilized = head.utilizedAmount || 0;
                                const total = head.preapprovedAmount || 0;
                                const balance = head.nature === 'Income' ? utilized - total : total - utilized;
                                const isActive = head.isActive !== false;

                                return (
                                    <TableRow key={head.id} className={cn("border-muted/50 hover:bg-muted/10 transition-all", !isActive && "opacity-50 grayscale bg-muted/5")}>
                                        <TableCell className="pl-8 py-4 font-black text-sm uppercase tracking-tight">
                                            <Button variant="link" onClick={() => onItemSelect(head.id)} className="p-0 h-auto font-black text-primary hover:no-underline">
                                                {head.name}
                                            </Button>
                                        </TableCell>
                                        <TableCell><Badge variant="secondary" className="text-[9px] font-bold uppercase">{head.type}</Badge></TableCell>
                                        <TableCell className="text-center">
                                            <div className="flex flex-col items-center gap-1">
                                                <Switch 
                                                    checked={isActive} 
                                                    onCheckedChange={(val) => handleToggleActive(head, val)} 
                                                    className="data-[state=checked]:bg-orange-500 scale-75"
                                                />
                                                <span className="text-[8px] font-black uppercase tracking-widest text-muted-foreground">{isActive ? 'ON' : 'OFF'}</span>
                                            </div>
                                        </TableCell>
                                        <TableCell className="text-right font-black text-slate-600">{currencyFormatter.format(total)}</TableCell>
                                        <TableCell className="text-right text-red-600 font-black">{currencyFormatter.format(utilized)}</TableCell>
                                        <TableCell className={cn("text-right font-black", balance >= 0 ? 'text-green-600' : 'text-destructive')}>
                                            {currencyFormatter.format(balance)}
                                        </TableCell>
                                        <TableCell className="text-right pr-8">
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
                                                            <AlertDialogTitle className="text-xl font-black">Remove Budget Head?</AlertDialogTitle>
                                                            <AlertDialogDescription className="text-sm font-medium">
                                                                This will permanently archive the budget head <b>{head.name}</b>. Audit trails will reflect this removal.
                                                            </AlertDialogDescription>
                                                        </AlertDialogHeader>
                                                        <AlertDialogFooter>
                                                            <AlertDialogCancel className="rounded-2xl font-bold">Cancel</AlertDialogCancel>
                                                            <AlertDialogAction onClick={() => deleteParty(head.id, head.userId)} className="rounded-2xl font-bold bg-destructive text-white border-none shadow-lg">Delete Permanently</AlertDialogAction>
                                                        </AlertDialogFooter>
                                                    </AlertDialogContent>
                                                </AlertDialog>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                )
                            })}
                        </TableBody>

                        <TableFooter className="bg-slate-900 text-white">
                            <TableRow className="border-none font-bold text-base hover:bg-slate-900">
                                <TableCell colSpan={3} className="pl-8 py-6 uppercase tracking-widest text-[10px] font-black text-white/60">Portfolio Aggregates</TableCell>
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
                    <div className="p-20 text-center text-muted-foreground italic">No budget allocations identified.</div>
                )}
            </CardContent>
        </Card>
    )
}

export function BudgetsHub() {
    const { selectedFinancialYear, isDateInSelectedFinancialYear } = useFinancialYear();
    const { parties, currentUser, currentUserRole, clearAllUtilizedAmounts, selectedUserIdForAdmin, setSelectedUserIdForAdmin, safeNonAdminUsers } = useData();
    const [searchQuery, setSearchQuery] = React.useState('');
    const [activeTab, setActiveTab] = React.useState('budgets');
    const [selectedItemId, setSelectedItemId] = React.useState<string | null>(null);
    const [hideInactive, setHideInactive] = React.useState(false);

    const isAdmin = currentUserRole === 'admin';

    const { expenseBudgets, incomeBudgets, allBudgets } = React.useMemo(() => {
        const allBudgetItems = (parties || []).filter(p => p.type === 'Budget Head');
        
        let filteredItems = allBudgetItems;
        if (searchQuery) {
            filteredItems = filteredItems.filter(p => p.name.toLowerCase().includes(searchQuery.toLowerCase()));
        }
        if (hideInactive) {
            filteredItems = filteredItems.filter(p => p.isActive !== false);
        }

        const sorted = filteredItems.sort((a,b) => a.name.localeCompare(b.name));

        return {
            expenseBudgets: sorted.filter(p => p.nature !== 'Income'),
            incomeBudgets: sorted.filter(p => p.nature === 'Income'),
            allBudgets: sorted
        }
    }, [parties, searchQuery, hideInactive]);
    
    const stats = React.useMemo(() => {
        return allBudgets.reduce((acc, head) => {
            const total = head.preapprovedAmount || 0;
            const utilized = head.utilizedAmount || 0;
            acc.totalDemand += total;
            acc.realizedSpend += utilized;
            acc.balance += (total - utilized);
            return acc;
        }, { totalDemand: 0, realizedSpend: 0, balance: 0 });
    }, [allBudgets]);

    const selectedItem = React.useMemo(() => {
        if (!selectedItemId) return allBudgets.length > 0 ? allBudgets[0] : null;
        return allBudgets.find(b => b.id === selectedItemId) || null;
    }, [selectedItemId, allBudgets]);

    const handleItemSelect = (id: string) => {
        setSelectedItemId(id);
        setActiveTab('register');
    }

    return (
        <div className="space-y-10 animate-in fade-in duration-500 max-w-[1600px] mx-auto">
            <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-8">
                <div className="space-y-1">
                    <div className="flex items-center gap-2 text-primary font-black uppercase tracking-[0.2em] text-[10px]">
                        <Badge variant="outline" className="text-[10px] font-bold border-primary/30 text-primary uppercase">
                            {selectedFinancialYear === 'ALL' ? 'All-Time' : selectedFinancialYear}
                        </Badge>
                        <PiggyBank className="h-3 w-3" />
                        Fiscal Allotments
                    </div>
                    <h1 className="text-4xl font-black tracking-tighter md:text-5xl lg:text-6xl text-slate-900 dark:text-slate-50">
                        {isAdmin ? "Branch Audit" : 'Budget Center'}
                    </h1>
                    <p className="text-muted-foreground font-medium text-lg">
                        {isAdmin ? 'Monitoring global allotments and multi-branch spend visualization.' : 'Configure your annual fiscal logic and recovery targets.'}
                    </p>
                </div>
                 
                <div className="flex flex-wrap items-center gap-4 bg-white dark:bg-slate-900 p-4 rounded-[2.5rem] border shadow-xl">
                    <div className="flex items-center gap-2 px-2 border-r mr-2">
                        <EyeOff className={cn("h-4 w-4 transition-colors", hideInactive ? "text-orange-500" : "text-muted-foreground")} />
                        <Label htmlFor="hide-inactive-funds" className="text-[10px] font-black uppercase tracking-widest cursor-pointer">Hide Inactive</Label>
                        <Switch 
                            id="hide-inactive-funds" 
                            checked={hideInactive} 
                            onCheckedChange={setHideInactive}
                            className="data-[state=checked]:bg-orange-500 scale-75"
                        />
                    </div>
                    {isAdmin && (
                        <div className="grid gap-1.5 px-2">
                            <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest ml-1">Branch Context</Label>
                            <Select
                                value={selectedUserIdForAdmin || 'all-users'}
                                onValueChange={(val) => setSelectedUserIdForAdmin(val === 'all-users' ? null : val)}
                            >
                                <SelectTrigger className="w-[200px] border-none bg-muted/50 rounded-2xl font-bold h-10">
                                    <SelectValue placeholder="All Branches" />
                                </SelectTrigger>
                                <SelectContent className="rounded-2xl shadow-2xl border-primary/10">
                                    <SelectItem value="all-users" className="font-bold">Global Overview</SelectItem>
                                    {safeNonAdminUsers.map(user => (
                                        <SelectItem key={user.uid} value={user.uid}>{user.displayName || user.email}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    )}
                    <div className="grid gap-1.5 px-2 border-l">
                        <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest ml-1">Universal Filter</Label>
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                            <Input
                                placeholder="Find head..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="pl-10 border-none bg-muted/50 rounded-xl h-10 text-xs font-bold w-48"
                            />
                        </div>
                    </div>
                    <div className="pl-2 border-l flex gap-3">
                        <AddPartyDialog preselectedType='Budget Head' trigger={<Button size="lg" className="h-14 px-8 rounded-3xl font-black text-base shadow-xl"><PlusCircle className="mr-2 h-5 w-5" /> New Head</Button>} />
                        <AlertDialog>
                            <AlertDialogTrigger asChild>
                                <Button variant="secondary" size="icon" className="h-14 w-14 rounded-3xl text-destructive shadow-lg"><RotateCw className="h-5 w-5" /></Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent className="rounded-[2.5rem] border-none shadow-2xl">
                                <AlertDialogHeader>
                                    <AlertDialogTitle className="text-xl font-black">Reset Budget Realization?</AlertDialogTitle>
                                    <AlertDialogDescription className="text-sm font-medium">
                                        This will reset utilized amounts for all budget heads to zero. Audit journals will be preserved.
                                    </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                    <AlertDialogCancel className="rounded-2xl font-bold">Cancel</AlertDialogCancel>
                                    <AlertDialogAction onClick={clearAllUtilizedAmounts} className="rounded-2xl font-bold bg-destructive text-white border-none shadow-lg">Clear All Spends</AlertDialogAction>
                                </AlertDialogFooter>
                            </AlertDialogContent>
                        </AlertDialog>
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <Card className="rounded-[2.5rem] border-none shadow-xl bg-gradient-to-br from-primary/5 to-white">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-[10px] font-black uppercase tracking-widest text-primary/70 flex items-center gap-2">
                            <TrendingUp className="h-3 w-3" />
                            Annual Target
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-3xl font-black tracking-tighter text-slate-900">{currencyFormatter.format(stats.totalDemand)}</div>
                        <p className="text-[10px] font-bold text-muted-foreground mt-1 uppercase">Institutional Demand Logic</p>
                    </CardContent>
                </Card>
                <Card className="rounded-[2.5rem] border-none shadow-xl bg-gradient-to-br from-indigo-50 to-white">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-[10px] font-black uppercase tracking-widest text-indigo-700 flex items-center gap-2">
                            <ArrowUpRight className="h-3 w-3" />
                            Realized Spend
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-3xl font-black tracking-tighter text-indigo-900">{currencyFormatter.format(stats.realizedSpend)}</div>
                        <p className="text-[10px] font-bold text-indigo-700/60 mt-1 uppercase">Net Outflow realized</p>
                    </CardContent>
                </Card>
                <Card className={cn(
                    "rounded-[2.5rem] border-none shadow-xl transition-all duration-500",
                    stats.balance >= 0 ? "bg-primary text-white" : "bg-destructive text-white"
                )}>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-[10px] font-black uppercase tracking-widest opacity-70 flex items-center gap-2">
                            <Wallet className="h-3 w-3" />
                            Working Balance
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-3xl font-black tracking-tighter">{currencyFormatter.format(stats.balance)}</div>
                        <p className="text-[10px] font-bold opacity-70 mt-1 uppercase">{stats.balance >= 0 ? 'Positive Allotment' : 'Over-Limit Alert'}</p>
                    </CardContent>
                </Card>
            </div>
            
             <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full space-y-10">
                <div className="relative">
                    <div className="absolute top-1/2 left-0 w-full h-px bg-muted -translate-y-1/2 -z-10" />
                    <TabsList className="bg-transparent h-auto w-full flex flex-wrap justify-between gap-4 p-0">
                        {[
                            { value: 'budgets', label: 'Logic Overview', icon: LayoutGrid },
                            { value: 'register', label: 'Detailed Journal', icon: FileText },
                        ].map(tab => (
                            <TabsTrigger 
                                key={tab.value} value={tab.value}
                                className="flex-1 min-w-[140px] flex flex-col items-center gap-2 bg-white dark:bg-slate-900 border-2 p-4 rounded-2xl transition-all duration-300 shadow-sm data-[state=active]:border-primary data-[state=active]:bg-primary/5 data-[state=active]:shadow-md data-[state=active]:-translate-y-1"
                            >
                                <div className={cn(
                                    "h-10 w-10 rounded-xl flex items-center justify-center transition-colors",
                                    activeTab === tab.value ? "bg-primary text-white" : "bg-muted text-muted-foreground"
                                )}>
                                    <tab.icon className="h-5 w-5" />
                                </div>
                                <span className="text-xs font-black uppercase tracking-tight">{tab.label}</span>
                            </TabsTrigger>
                        ))}
                    </TabsList>
                </div>

                <div className="pt-2">
                    <TabsContent value="budgets" className="m-0 focus-visible:ring-0 space-y-8">
                        <Tabs defaultValue="expense" className="w-full">
                            <div className="bg-muted/50 p-1 rounded-2xl inline-flex mb-6">
                                <TabsList className="bg-transparent border-none">
                                    <TabsTrigger value="expense" className="data-[state=active]:bg-background rounded-xl px-8 font-bold">Expenditure Heads</TabsTrigger>
                                    <TabsTrigger value="income" className="data-[state=active]:bg-background rounded-xl px-8 font-bold">Inflow Logic</TabsTrigger>
                                </TabsList>
                            </div>
                            <TabsContent value="expense" className="m-0 focus-visible:ring-0">
                                <BudgetTable items={expenseBudgets} typeLabel="Expenditure Matrix" onItemSelect={handleItemSelect} />
                            </TabsContent>
                            <TabsContent value="income" className="m-0 focus-visible:ring-0">
                                <BudgetTable items={incomeBudgets} typeLabel="Revenue Matrix" onItemSelect={handleItemSelect} />
                            </TabsContent>
                        </Tabs>
                    </TabsContent>
                    <TabsContent value="register" className="m-0 focus-visible:ring-0">
                        <Card className="rounded-[3rem] border-none shadow-2xl overflow-hidden">
                            <CardHeader className="bg-muted/20 border-b py-6 flex-row items-center justify-between">
                                <div>
                                    <CardTitle className="text-xl font-black">Audit Register</CardTitle>
                                    <CardDescription className="text-sm font-medium">Historical audit trail for individual budget lines.</CardDescription>
                                </div>
                                <div className="grid gap-1.5 w-64">
                                    <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Filter Line Item</Label>
                                    <Select value={selectedItemId || ''} onValueChange={(value) => setSelectedItemId(value)}>
                                        <SelectTrigger className="h-10 rounded-xl bg-white shadow-inner font-bold border-none">
                                            <SelectValue placeholder="Choose head..." />
                                        </SelectTrigger>
                                        <SelectContent className="rounded-2xl shadow-2xl">
                                            {parties.filter(p => p.type === 'Budget Head').map(b => (
                                                <SelectItem key={b.id} value={b.id} className="font-bold">{b.name}</SelectItem>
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
                                        <PiggyBank className="h-12 w-12 mx-auto opacity-10 mb-4" />
                                        <p className="text-xl font-black tracking-tight">Select a line item to begin audit.</p>
                                    </div>
                                )}
                            </CardContent>
                        </Card>
                    </TabsContent>
                </div>
            </Tabs>
        </div>
    );
}
