'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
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
import PurchasePermissionsTab from './purchase-permissions-tab';
import { GrantMaterialVerificationTab } from './grant-material-verification-tab';
import { PackageCheck } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { hasPermission } from '@/lib/permission-presets';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const GrantTable = ({ items, onItemSelect, canManageGrants, isAdmin }: { items: Party[]; onItemSelect: (grantId: string) => void, canManageGrants: boolean, isAdmin: boolean }) => {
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
                <CardTitle className="text-xl font-black">Institutional Grant Portfolio</CardTitle>
                <CardDescription className="text-sm font-medium">
                    Consolidated registry of all active grants and their current utilization status.
                </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
                {items.length > 0 ? (
                    <Table>
                        <TableHeader className="bg-muted/50">
                            <TableRow className="border-none">
                                <TableHead className="pl-8 text-[10px] font-black uppercase">Grant Identity</TableHead>
                                <TableHead className="text-[10px] font-black uppercase">Classification</TableHead>
                                <TableHead className="text-[10px] font-black uppercase text-center">Visibility</TableHead>
                                <TableHead className='text-right text-[10px] font-black uppercase'>Total Corpus</TableHead>
                                <TableHead className='text-right text-[10px] font-black uppercase'>Utilization</TableHead>
                                <TableHead className='text-right text-[10px] font-black uppercase'>Net Balance</TableHead>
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
                                    <TableRow key={head.id} className={cn("border-muted/50 hover:bg-primary/5 transition-colors", !isActive && "opacity-50 grayscale bg-muted/5")}>
                                        <TableCell className="pl-8 font-black text-sm uppercase tracking-tight">
                                            <Button variant="link" onClick={() => onItemSelect(head.id)} className="p-0 h-auto font-black text-primary hover:no-underline">
                                                {head.name}
                                            </Button>
                                        </TableCell>
                                        <TableCell><Badge variant="secondary" className="text-[9px] font-bold">{head.type}</Badge></TableCell>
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
                                        <TableCell className="text-right font-black text-slate-600">{currencyFormatter.format(total)}</TableCell>
                                        <TableCell className="text-right text-red-600 font-black">{currencyFormatter.format(utilized)}</TableCell>
                                        <TableCell className={cn("text-right font-black", balance >= 0 ? 'text-green-600' : 'text-destructive')}>
                                            {currencyFormatter.format(balance)}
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
                    <div className="p-20 text-center text-muted-foreground italic">No grants identified in this branch registry.</div>
                )}
            </CardContent>
        </Card>
    );
};

export default function GrantManagementPage() {
    const { parties, clearAllUtilizedAmounts, currentBranchId, currentUserRole, currentUserProfile } = useData();
    const [searchQuery, setSearchQuery] = React.useState('');
    const effectiveRole = currentUserRole || currentUserProfile?.role || 'user';
    const isAdmin = effectiveRole === 'admin';
    const isBranch = effectiveRole === 'branch';
    const canManageGrants = isAdmin || isBranch || hasPermission('canManageGrants', effectiveRole, currentUserProfile?.assignedDuties);
    const [activeTab, setActiveTab] = React.useState('grants');
    const [selectedItemId, setSelectedItemId] = React.useState<string | null>(null);
    const [hideInactive, setHideInactive] = React.useState(false);

    const grants = React.useMemo(() => {
        if (!parties) return [];
        let filteredItems = (parties || []).filter(p => p.type === 'Grant');
        if (searchQuery) {
            filteredItems = filteredItems.filter(p => p.name.toLowerCase().includes(searchQuery.toLowerCase()));
        }
        if (hideInactive) {
            filteredItems = filteredItems.filter(p => p.isActive !== false);
        }
        return filteredItems.sort((a,b) => a.name.localeCompare(b.name));
    }, [parties, searchQuery, hideInactive]);
    
    const totals = React.useMemo(() => {
        return grants.reduce((acc, head) => {
            const total = head.preapprovedAmount || 0;
            const utilized = head.utilizedAmount || 0;
            acc.totalAllotment += total;
            acc.utilizedAmount += utilized;
            acc.balance += (total - utilized);
            return acc;
        }, { totalAllotment: 0, utilizedAmount: 0, balance: 0 });
    }, [grants]);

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
        <div className="space-y-10 animate-in fade-in duration-500 max-w-[1600px] mx-auto">
            <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-8">
                <div className="space-y-1">
                    <div className="flex items-center gap-2 text-primary font-black uppercase tracking-[0.2em] text-[10px]">
                        <Award className="h-3 w-3" />
                        Grant Asset Management
                    </div>
                    <h1 className="text-4xl font-black tracking-tighter md:text-5xl lg:text-6xl text-slate-900 dark:text-slate-50">
                        Grant Hub
                    </h1>
                    <p className="text-muted-foreground font-medium text-lg">
                        Manage institutional endowments and specialized grant allocations.
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-4 bg-white dark:bg-slate-900 p-4 rounded-[2.5rem] border shadow-xl">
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
                    <div className="grid gap-1.5 px-2">
                        <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest ml-1">Search Matrix</Label>
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                            <Input
                                placeholder="Find grant..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="pl-10 border-none bg-muted/50 rounded-xl h-10 text-xs font-bold w-48 shadow-inner"
                            />
                        </div>
                    </div>
                    <div className="pl-2 border-l flex gap-3">
                        {canManageGrants && <AddPartyDialog preselectedType='Grant' trigger={<Button size="lg" className="h-14 px-8 rounded-3xl font-black text-base shadow-xl active:scale-95 transition-all"><PlusCircle className="mr-2 h-5 w-5" /> New Grant</Button>} />}
                        {isAdmin && (
                            <AlertDialog>
                                <AlertDialogTrigger asChild>
                                    <Button variant="secondary" size="icon" className="h-14 w-14 rounded-3xl text-destructive shadow-lg hover:bg-destructive/10 transition-colors"><RotateCw className="h-5 w-5" /></Button>
                                </AlertDialogTrigger>
                                <AlertDialogContent className="rounded-[2.5rem] border-none shadow-2xl">
                                    <AlertDialogHeader>
                                        <AlertDialogTitle className="text-xl font-black">Reset Grant Metrics?</AlertDialogTitle>
                                        <AlertDialogDescription className="font-medium">
                                            This will reset the "Utilized Amount" for all your grants to zero. This action cannot be reversed.
                                        </AlertDialogDescription>
                                    </AlertDialogHeader>
                                    <AlertDialogFooter>
                                        <AlertDialogCancel className="rounded-2xl font-bold">Cancel</AlertDialogCancel>
                                        <AlertDialogAction onClick={clearAllUtilizedAmounts} className="rounded-2xl font-bold bg-destructive text-white border-none shadow-lg">Clear Utilization</AlertDialogAction>
                                    </AlertDialogFooter>
                                </AlertDialogContent>
                            </AlertDialog>
                        )}
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <Card className="rounded-[2.5rem] border-none shadow-xl bg-gradient-to-br from-primary/5 to-white dark:from-primary/10">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-[10px] font-black uppercase tracking-widest text-primary/70 flex items-center gap-2">
                            <HandCoins className="h-3 w-3" />
                            Total Allotments
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-3xl font-black tracking-tighter text-slate-900">{currencyFormatter.format(totals.totalAllotment)}</div>
                        <p className="text-[10px] font-bold text-muted-foreground mt-1 uppercase">Cumulative Branch Corpus</p>
                    </CardContent>
                </Card>
                <Card className="rounded-[2.5rem] border-none shadow-xl bg-gradient-to-br from-red-50 to-white dark:from-red-950/20">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-[10px] font-black uppercase tracking-widest text-red-700 flex items-center gap-2">
                            <TrendingUp className="h-3 w-3" />
                            Total Utilization
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-3xl font-black tracking-tighter text-red-900">{currencyFormatter.format(totals.utilizedAmount)}</div>
                        <p className="text-[10px] font-bold text-red-700/60 mt-1 uppercase">Allocated Spend to Date</p>
                    </CardContent>
                </Card>
                <Card className={cn(
                    "rounded-[2.5rem] border-none shadow-xl transition-all duration-500",
                    totals.balance >= 0 ? "bg-primary text-white" : "bg-destructive text-white"
                )}>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-[10px] font-black uppercase tracking-widest opacity-70 flex items-center gap-2">
                            <Wallet className="h-3 w-3" />
                            Available Liquidity
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-3xl font-black tracking-tighter">{currencyFormatter.format(totals.balance)}</div>
                        <p className="text-[10px] font-bold opacity-70 mt-1 uppercase">{totals.balance >= 0 ? 'Remaining Portfolio Balance' : 'Portfolio Overdrawn'}</p>
                    </CardContent>
                </Card>
            </div>

            <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full space-y-10">
                <div className="relative">
                    <div className="absolute top-1/2 left-0 w-full h-px bg-muted -translate-y-1/2 -z-10" />
                    <TabsList className="bg-transparent h-auto w-full flex flex-wrap justify-between gap-4 p-0">
                        {[
                            { value: 'grants', label: 'Grant Portfolio', icon: Award },
                            { value: 'register', label: 'Detailed Register', icon: FileText },
                            { value: 'permissions', label: 'Purchase Authorizations', icon: ShieldCheck },
                            { value: 'material-verification', label: 'Material & Bills Verification', icon: PackageCheck },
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
                    <TabsContent value="grants" className="m-0 border-none outline-none data-[state=active]:animate-in data-[state=active]:fade-in data-[state=active]:slide-in-from-bottom-2 duration-700">
                    <GrantTable items={grants} onItemSelect={handleItemSelect} canManageGrants={canManageGrants} isAdmin={isAdmin} />
                </TabsContent>
                    <TabsContent value="register" className="m-0 focus-visible:ring-0">
                        <Card className="rounded-[3rem] border-none shadow-2xl overflow-hidden bg-white/50 backdrop-blur-sm">
                            <CardHeader className="bg-muted/20 border-b py-6 flex-row items-center justify-between">
                                <div>
                                    <CardTitle className="text-xl font-black text-slate-900">Institutional Register</CardTitle>
                                    <CardDescription className="text-sm font-medium">Detailed expense ledger for the selected portfolio item.</CardDescription>
                                </div>
                                <div className="grid gap-1.5 w-64">
                                    <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Selection</Label>
                                    <Select value={selectedItemId || ''} onValueChange={(value) => setSelectedItemId(value)}>
                                        <SelectTrigger className="h-10 rounded-xl bg-white shadow-inner font-bold border-none">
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
                                    <GrantExpenseRegister grant={selectedItem} />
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
                    <TabsContent value="permissions" className="m-0 focus-visible:ring-0">
                        <PurchasePermissionsTab />
                    </TabsContent>
                    <TabsContent value="material-verification" className="m-0 focus-visible:ring-0">
                        <GrantMaterialVerificationTab />
                    </TabsContent>
                </div>
            </Tabs>
        </div>
    );
}
