'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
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

// Functional components for Stock, Store, and Fixed Assets
import StockItemsTab from '../stock/stock-items-tab';
import StockLedgerTab from '../stock/stock-ledger-tab';
import UpdateStockTab from '../stock/update-stock-tab';

import StoreItemsTab from '../store/store-items-tab';
import StoreLedgerTab from '../store/store-ledger-tab';
import UpdateStoreStockTab from '../store/update-store-stock-tab';

import { FixedAssetsTab } from './fixed-assets-tab';
import { PendingInventoryTab } from './pending-inventory-tab';
import { Badge } from '@/components/ui/badge';
import { Clock } from 'lucide-react';

export function InventoryClient() {
  const { stockItems, storeItems, stores, fixedAssets, purchaseOrders, currentBranchId, isSuperAdmin, isExecutive, isHeadOffice } = useData();
  const [activeTab, setActiveTab] = React.useState('pending');
  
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

    return {
        totalSKUs: allStock.length + allStore.length,
        totalAssets: allAssets.length,
        totalAssetValuation,
        lowStock,
        totalVolume,
        totalStores: stores?.length || 0,
        pendingGRN,
        pendingRepairs,
        totalPending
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
            <TabsList className="bg-muted/40 p-1.5 rounded-2xl h-12 gap-2 border">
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
            </TabsList>
        </div>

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
                    <TabsList className="bg-transparent border-none gap-2">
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
                    <TabsList className="bg-transparent border-none gap-2">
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
      </Tabs>
    </div>
  );
}
