'use client';

import * as React from 'react';
import { useSearchParams } from 'next/navigation';
import { useData } from '@/context/data-context';
import { useDesktopCommandHandlers } from '@/lib/desktop-command-engine';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { 
    Archive, 
    Warehouse, 
    AlertTriangle, 
    TrendingUp, 
    ClipboardList, 
    PackageSearch, 
    FileText,
    Store,
    Building2,
    ShieldCheck,
    Layers
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';

// Functional components for Stock, Store, and Fixed Assets
import StockItemsTab from '../stock/stock-items-tab';
import StockLedgerTab from '../stock/stock-ledger-tab';
import UpdateStockTab from '../stock/update-stock-tab';

import StoreItemsTab from '../store/store-items-tab';
import StoreLedgerTab from '../store/store-ledger-tab';
import UpdateStoreStockTab from '../store/update-store-stock-tab';
import { InventoryRegistersWorkspace } from './components/inventory-registers-workspace';

import { FixedAssetsTab } from './fixed-assets-tab';
import { PendingInventoryTab } from './pending-inventory-tab';
import { Badge } from '@/components/ui/badge';
import { Clock } from 'lucide-react';

export function InventoryClient() {
  const { stockItems, storeItems, stores, fixedAssets, purchaseOrders, currentBranchId, isSuperAdmin, isExecutive, isHeadOffice } = useData();
  const searchParams = useSearchParams();
  const [activeTab, setActiveTab] = React.useState(() => searchParams?.get('tab') || 'overview');

  React.useEffect(() => {
    const tabParam = searchParams?.get('tab');
    if (tabParam && ['overview', 'pending', 'fixed-assets', 'central-stock', 'branch-store', 'digital-registers'].includes(tabParam)) {
      setActiveTab(tabParam);
    }
  }, [searchParams]);

  useDesktopCommandHandlers({
    op6: () => setActiveTab('digital-registers'),
    op7: () => setActiveTab('digital-registers'),
    op8: () => setActiveTab('central-stock'),
    op9: () => setActiveTab('digital-registers'),
  }, []);
  
  const stats = React.useMemo(() => {
    const allStock = stockItems || [];
    const allStore = storeItems || [];
    const allAssets = fixedAssets || [];
    const allPOs = purchaseOrders || [];
    
    const lowStock = [...allStock, ...allStore].filter(i => i.quantity <= (i.reorderLevel || 0)).length;
    const totalVolume = [...allStock, ...allStore].reduce((sum, i) => sum + i.quantity, 0);
    const totalAssetValuation = allAssets.reduce((sum, a) => sum + a.purchaseCost, 0);

    const pendingGRN = allPOs.filter(po => {
        if (!isSuperAdmin && !isExecutive && !isHeadOffice && currentBranchId && po.branchId !== currentBranchId) {
            return false;
        }
        const isApprovedOrActive = ['Approved', 'With Store', 'Approved by Branch', 'Pending Final Branch Verification'].includes(po.status);
        const hasNoGRN = !po.storeDetails?.grnNumber || !po.storeDetails?.receivedAt;
        return isApprovedOrActive && hasNoGRN;
    }).length;

    const pendingRepairs = allAssets.filter(a => a.status === 'Under Maintenance').length;
    const totalPending = pendingGRN + lowStock + pendingRepairs;
    const lowStockItems = [...allStock, ...allStore]
        .filter(item => item.quantity <= (item.reorderLevel || 0))
        .sort((a, b) => (a.quantity - (a.reorderLevel || 0)) - (b.quantity - (b.reorderLevel || 0)))
        .slice(0, 6);
    const assetsInService = allAssets.filter(asset => asset.status === 'Active / In Use').length;
    const paidPurchases = allPOs.filter(po => po.status === 'Paid').length;

    return {
        totalSKUs: allStock.length + allStore.length,
        totalAssets: allAssets.length,
        totalAssetValuation,
        lowStock,
        totalVolume,
        totalStores: stores?.length || 0,
        pendingGRN,
        pendingRepairs,
        totalPending,
        lowStockItems,
        assetsInService,
        paidPurchases,
    };
  }, [stockItems, storeItems, stores, fixedAssets, purchaseOrders, currentBranchId, isSuperAdmin, isExecutive, isHeadOffice]);

  return (
    <div className="space-y-10 animate-in fade-in duration-500 max-w-[1600px] mx-auto text-slate-900 dark:text-slate-100">
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-6">
        <div className="space-y-1">
            <div className="flex items-center gap-2 text-amber-500 font-black uppercase tracking-[0.2em] text-[10px]">
                <Warehouse className="h-3.5 w-3.5" />
                Institutional Asset & Procurement Workspace
            </div>
            <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-slate-900 dark:text-white uppercase">
                Procurement & Asset Management
            </h1>
            <p className="text-muted-foreground font-medium text-sm sm:text-base max-w-2xl">
                Unified institutional registry for Fixed Assets, Depreciation Schedules, Central Stock, and Branch Warehouses.
            </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <Card 
            onClick={() => setActiveTab('pending')}
            className={cn(
                "rounded-[2.5rem] border-none shadow-xl transition-all duration-300 overflow-hidden relative group cursor-pointer",
                stats.totalPending > 0 ? "bg-rose-900 text-white" : "bg-slate-800 text-white"
            )}
        >
            <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:scale-110 transition-transform"><Clock className="h-12 w-12" /></div>
            <CardHeader className="pb-2">
                <CardTitle className="text-[10px] font-black uppercase tracking-widest text-rose-300 flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-rose-400 animate-pulse" />
                    Pending Operations Desk
                </CardTitle>
            </CardHeader>
            <CardContent>
                <div className="text-3xl font-black tracking-tighter">{stats.totalPending} Pending</div>
                <p className="text-[10px] font-bold text-white/60 mt-1 uppercase">
                    {stats.pendingGRN} GRN • {stats.lowStock} Reorder • {stats.pendingRepairs} Repairs
                </p>
            </CardContent>
        </Card>
        <Card className="rounded-[2.5rem] border-none shadow-xl bg-slate-900 text-white overflow-hidden relative group">
            <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:scale-110 transition-transform"><Building2 className="h-12 w-12" /></div>
            <CardHeader className="pb-2"><CardTitle className="text-[10px] font-black uppercase tracking-widest text-amber-400">Fixed Asset Registry</CardTitle></CardHeader>
            <CardContent><div className="text-3xl font-black tracking-tighter">{stats.totalAssets} Units</div><p className="text-[10px] font-bold text-white/50 mt-1 uppercase">Land, Palki Sahib, IT & Vehicles</p></CardContent>
        </Card>

        <Card className="rounded-[2.5rem] border-none shadow-xl bg-indigo-900 text-white overflow-hidden group">
            <CardHeader className="pb-2"><CardTitle className="text-[10px] font-black uppercase tracking-widest text-sky-400">Stock & Store SKUs</CardTitle></CardHeader>
            <CardContent><div className="text-3xl font-black tracking-tighter">{stats.totalSKUs} Items</div><p className="text-[10px] font-bold text-white/50 mt-1 uppercase">Across central & local units</p></CardContent>
        </Card>
        
        <Card className={cn("rounded-[2.5rem] border-none shadow-xl transition-all duration-500 overflow-hidden relative group", stats.lowStock > 0 ? "bg-rose-950 text-white" : "bg-emerald-950 text-white")}>
            <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:scale-110 transition-transform"><AlertTriangle className="h-12 w-12" /></div>
            <CardHeader className="pb-2"><CardTitle className="text-[10px] font-black uppercase tracking-widest text-white/70">Inventory Reorder Alerts</CardTitle></CardHeader>
            <CardContent><div className="text-3xl font-black tracking-tighter">{stats.lowStock} Items</div><p className="text-[10px] font-bold text-white/50 mt-1 uppercase">Below minimum threshold</p></CardContent>
        </Card>

        <Card className="rounded-[2.5rem] border-none shadow-xl bg-white dark:bg-slate-900 overflow-hidden group border">
            <CardHeader className="pb-2"><CardTitle className="text-[10px] font-black uppercase tracking-widest text-slate-500 flex items-center gap-2"><TrendingUp className="h-3 w-3 text-amber-500" /> Total Stock Volume</CardTitle></CardHeader>
            <CardContent><div className="text-2xl font-black tracking-tighter text-slate-900 dark:text-white font-mono">{Number(stats.totalVolume || 0).toLocaleString()} Units</div><p className="text-[10px] font-bold text-muted-foreground mt-1 uppercase">Physical store units</p></CardContent>
        </Card>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full space-y-8">
        <div className="flex justify-center border-b pb-2">
            <TabsList aria-label="Inventory workspaces" className="bg-muted/40 p-1.5 rounded-2xl h-auto min-h-12 gap-2 border flex-wrap">
                <TabsTrigger value="overview" className="rounded-xl px-5 h-9 font-black uppercase text-xs tracking-wider data-[state=active]:bg-slate-900 data-[state=active]:text-white flex items-center gap-2">
                    <TrendingUp className="h-4 w-4" /> Overview
                </TabsTrigger>
                <TabsTrigger 
                  value="pending" 
                  className="rounded-xl px-5 h-9 font-black uppercase text-xs tracking-wider data-[state=active]:bg-rose-600 data-[state=active]:text-white transition-all flex items-center gap-2 shadow-sm relative"
                >
                    <Clock className="h-4 w-4" />
                    Pending Desk (ਪੈਂਡਿੰਗ ਕਾਰਵਾਈਆਂ)
                    {stats.totalPending > 0 && (
                        <span className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-white text-rose-600">
                            {stats.totalPending}
                        </span>
                    )}
                </TabsTrigger>

                <TabsTrigger 
                  value="fixed-assets" 
                  className="rounded-xl px-5 h-9 font-black uppercase text-xs tracking-wider data-[state=active]:bg-amber-500 data-[state=active]:text-slate-950 transition-all flex items-center gap-2 shadow-sm"
                >
                    <Building2 className="h-4 w-4" />
                    Fixed Assets & Depreciation
                </TabsTrigger>

                <TabsTrigger 
                  value="central-stock" 
                  className="rounded-xl px-5 h-9 font-black uppercase text-xs tracking-wider data-[state=active]:bg-indigo-600 data-[state=active]:text-white transition-all flex items-center gap-2 shadow-sm"
                >
                    <Archive className="h-4 w-4" />
                    Central Stock & Provisions
                </TabsTrigger>

                <TabsTrigger 
                  value="branch-store" 
                  className="rounded-xl px-5 h-9 font-black uppercase text-xs tracking-wider data-[state=active]:bg-emerald-600 data-[state=active]:text-white transition-all flex items-center gap-2 shadow-sm"
                >
                    <Store className="h-4 w-4" />
                    Branch Warehouse
                </TabsTrigger>

                <TabsTrigger 
                  value="digital-registers" 
                  className="rounded-xl px-5 h-9 font-black uppercase text-xs tracking-wider data-[state=active]:bg-slate-800 data-[state=active]:text-white transition-all flex items-center gap-2 shadow-sm"
                >
                    <ClipboardList className="h-4 w-4" />
                    18 Registers &amp; Audit 3.0
                </TabsTrigger>
            </TabsList>
        </div>

        <TabsContent value="overview" className="m-0 space-y-6 focus-visible:ring-0">
            <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
                {[
                    { label: 'Stock & store items', value: stats.totalSKUs, detail: 'Catalog SKUs', icon: Layers, color: 'text-indigo-700', tab: 'central-stock' },
                    { label: 'Units on hand', value: Number(stats.totalVolume || 0).toLocaleString(), detail: 'Across stock and stores', icon: Archive, color: 'text-sky-700', tab: 'central-stock' },
                    { label: 'Reorder alerts', value: stats.lowStock, detail: 'At or below reorder level', icon: AlertTriangle, color: stats.lowStock ? 'text-rose-700' : 'text-emerald-700', tab: 'pending' },
                    { label: 'Fixed assets', value: stats.totalAssets, detail: 'Registered assets', icon: Building2, color: 'text-amber-700', tab: 'fixed-assets' },
                    { label: 'Assets in service', value: stats.assetsInService, detail: 'Active status', icon: ShieldCheck, color: 'text-emerald-700', tab: 'fixed-assets' },
                    { label: 'Pending GRNs', value: stats.pendingGRN, detail: 'Approved orders awaiting receipt', icon: ClipboardList, color: 'text-violet-700', tab: 'pending' },
                ].map(item => (
                    <Card key={item.label} role="button" tabIndex={0} onClick={() => setActiveTab(item.tab)} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') setActiveTab(item.tab); }} className="cursor-pointer rounded-2xl border-slate-200 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
                        <CardContent className="p-4">
                            <div className="flex items-start justify-between gap-2"><p className="text-xs font-bold text-muted-foreground">{item.label}</p><item.icon className={`h-4 w-4 shrink-0 ${item.color}`} /></div>
                            <p className={`mt-3 text-2xl font-black tabular-nums ${item.color}`}>{item.value}</p>
                            <p className="mt-1 text-[10px] text-muted-foreground">{item.detail}</p>
                        </CardContent>
                    </Card>
                ))}
            </section>

            <section className="grid grid-cols-1 gap-5 lg:grid-cols-3">
                <Card className="rounded-2xl lg:col-span-2">
                    <CardHeader className="pb-3">
                        <CardTitle className="flex items-center gap-2 text-base"><AlertTriangle className="h-4 w-4 text-rose-600" /> Low stock watchlist</CardTitle>
                        <CardDescription>Items at or below their configured reorder threshold.</CardDescription>
                    </CardHeader>
                    <CardContent>
                        {stats.lowStockItems.length ? <div className="divide-y">
                            {stats.lowStockItems.map(item => (
                                <div key={item.id} className="flex items-center justify-between gap-4 py-3">
                                    <div className="min-w-0"><p className="truncate text-sm font-bold">{item.name}</p><p className="text-xs text-muted-foreground">Reorder at {item.reorderLevel || 0} {item.unit}</p></div>
                                    <div className="shrink-0 text-right"><p className="text-sm font-black text-rose-700">{item.quantity} {item.unit}</p><p className="text-[10px] text-muted-foreground">on hand</p></div>
                                </div>
                            ))}
                        </div> : <p className="py-8 text-center text-sm text-muted-foreground">No items are at or below their reorder level.</p>}
                        <Button variant="outline" className="mt-3 w-full" onClick={() => setActiveTab('pending')}>Open inventory action desk</Button>
                    </CardContent>
                </Card>

                <Card className="rounded-2xl">
                    <CardHeader className="pb-3"><CardTitle className="text-base">Needs attention</CardTitle><CardDescription>Live operational queues</CardDescription></CardHeader>
                    <CardContent className="space-y-3">
                        {[
                            { label: 'Purchase receipts without GRN', value: stats.pendingGRN, icon: ClipboardList, tab: 'pending' },
                            { label: 'Assets under maintenance', value: stats.pendingRepairs, icon: Building2, tab: 'fixed-assets' },
                            { label: 'Paid purchase orders', value: stats.paidPurchases, icon: FileText, tab: 'pending' },
                        ].map(row => <button key={row.label} onClick={() => setActiveTab(row.tab)} className="flex w-full items-center gap-3 rounded-xl border p-3 text-left transition hover:bg-muted/50">
                            <row.icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                            <span className="flex-1 text-xs font-semibold">{row.label}</span>
                            <Badge variant="secondary">{row.value}</Badge>
                        </button>)}
                        <div className="grid grid-cols-2 gap-2 pt-2">
                            <Button size="sm" onClick={() => setActiveTab('central-stock')}><Archive className="mr-2 h-4 w-4" /> Central stock</Button>
                            <Button size="sm" variant="outline" onClick={() => setActiveTab('branch-store')}><Store className="mr-2 h-4 w-4" /> Branch store</Button>
                        </div>
                    </CardContent>
                </Card>
            </section>
        </TabsContent>

        {/* 0. PENDING ACTIONS & OPERATIONS LAUNCHPAD */}
        <TabsContent value="pending" className="m-0 focus-visible:ring-0">
            <PendingInventoryTab onNavigateTab={(tab) => setActiveTab(tab)} />
        </TabsContent>

        {/* 1. FIXED ASSET & DEPRECIATION TAB */}
        <TabsContent value="fixed-assets" className="m-0 focus-visible:ring-0">
            <FixedAssetsTab />
        </TabsContent>

        {/* 2. CENTRAL STOCK TAB */}
        <TabsContent value="central-stock" className="m-0 focus-visible:ring-0">
            <Tabs defaultValue="items" className="space-y-6">
                <div className="flex justify-between items-center bg-muted/30 p-2 rounded-2xl">
                    <TabsList aria-label="Central stock workspaces" className="bg-transparent border-none gap-2">
                        {[
                            { value: 'items', label: 'Master List', icon: ClipboardList },
                            { value: 'update', label: 'Stock Wizard', icon: PackageSearch },
                            { value: 'ledger', label: 'Audit Log', icon: FileText },
                        ].map(t => (
                            <TabsTrigger key={t.value} value={t.value} className="data-[state=active]:bg-white data-[state=active]:shadow-sm rounded-xl px-4 h-9 font-bold text-[10px] uppercase gap-2">
                                <t.icon className="h-3.5 w-3.5" />
                                {t.label}
                            </TabsTrigger>
                        ))}
                    </TabsList>
                </div>
                <TabsContent value="items"><StockItemsTab /></TabsContent>
                <TabsContent value="update"><UpdateStockTab /></TabsContent>
                <TabsContent value="ledger"><StockLedgerTab /></TabsContent>
            </Tabs>
        </TabsContent>

        {/* 3. BRANCH STORE TAB */}
        <TabsContent value="branch-store" className="m-0 focus-visible:ring-0">
            <Tabs defaultValue="items" className="space-y-6">
                 <div className="flex justify-between items-center bg-muted/30 p-2 rounded-2xl">
                    <TabsList aria-label="Branch store workspaces" className="bg-transparent border-none gap-2">
                        {[
                            { value: 'items', label: 'Store Ledger', icon: ClipboardList },
                            { value: 'update', label: 'Local Update', icon: PackageSearch },
                            { value: 'ledger', label: 'Audit Log', icon: FileText },
                        ].map(t => (
                            <TabsTrigger key={t.value} value={t.value} className="data-[state=active]:bg-white data-[state=active]:shadow-sm rounded-xl px-4 h-9 font-bold text-[10px] uppercase gap-2">
                                <t.icon className="h-3.5 w-3.5" />
                                {t.label}
                            </TabsTrigger>
                        ))}
                    </TabsList>
                </div>
                <TabsContent value="items"><StoreItemsTab /></TabsContent>
                <TabsContent value="update"><UpdateStoreStockTab /></TabsContent>
                <TabsContent value="ledger"><StoreLedgerTab /></TabsContent>
            </Tabs>
        </TabsContent>

        <TabsContent value="digital-registers" className="m-0 space-y-6 focus-visible:ring-0">
            <InventoryRegistersWorkspace />
        </TabsContent>
      </Tabs>
    </div>
  );
}
