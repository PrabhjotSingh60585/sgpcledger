'use client';

import * as React from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import StockCategoriesTab from './stock-categories-tab';
import StockItemsTab from './stock-items-tab';
import StockLedgerTab from './stock-ledger-tab';
import UpdateStockTab from './update-stock-tab';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Archive, PackageSearch, AlertTriangle, Boxes, LayoutGrid, FileText, ClipboardList, TrendingUp } from 'lucide-react';
import { useData } from '@/context/data-context';
import { cn } from '@/lib/utils';
import { hasPermission } from '@/lib/permission-presets';

export default function StockManagementPage() {
  const { stockItems, currentUserRole, currentUserProfile } = useData();
  const isAdmin = currentUserRole === 'admin';
  const isBranch = currentUserRole === 'branch';

  const can = (perm: string) => isAdmin || isBranch || hasPermission(perm, currentUserRole, currentUserProfile?.assignedDuties);

  const availableTabs = React.useMemo(() => {
    return [
      can('canManageStock') && { value: 'categories', label: 'Item Catalog', icon: LayoutGrid },
      can('canManageStock') && { value: 'items', label: 'Master List', icon: ClipboardList },
      can('canUpdateStockLevels') && { value: 'update', label: 'Stock Wizard', icon: PackageSearch },
      can('canViewStockLedger') && { value: 'ledger', label: 'Audit Trail', icon: FileText },
    ].filter(Boolean) as { value: string; label: string; icon: any }[];
  }, [currentUserRole, currentUserProfile, isAdmin, isBranch]);

  const [activeTab, setActiveTab] = React.useState<string>(availableTabs[0]?.value || 'categories');

  React.useEffect(() => {
    if (availableTabs.length > 0 && !availableTabs.some(t => t.value === activeTab)) {
      setActiveTab(availableTabs[0].value);
    }
  }, [availableTabs, activeTab]);
  
  const stats = React.useMemo(() => {
    const all = stockItems || [];
    const low = all.filter(i => i.quantity <= i.reorderLevel).length;
    const totalQty = all.reduce((sum, i) => sum + i.quantity, 0);
    return {
        totalSKUs: all.length,
        lowStock: low,
        totalVolume: totalQty
    };
  }, [stockItems]);

  return (
    <div className="space-y-10 animate-in fade-in duration-500 max-w-[1600px] mx-auto">
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-6">
        <div className="space-y-1">
            <div className="flex items-center gap-2 text-primary font-black uppercase tracking-[0.2em] text-[10px]">
                <Archive className="h-3 w-3" />
                Inventory Control
            </div>
            <h1 className="text-4xl font-black tracking-tighter md:text-5xl lg:text-6xl text-slate-900 dark:text-slate-50">
                Stock Matrix
            </h1>
            <p className="text-muted-foreground font-medium text-lg">Centralized monitoring and replenishment tracking for branch inventory.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        <Card className="rounded-[2.5rem] border-none shadow-xl bg-slate-900 text-white overflow-hidden relative group">
            <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:scale-110 transition-transform"><Boxes className="h-12 w-12" /></div>
            <CardHeader className="pb-2"><CardTitle className="text-[10px] font-black uppercase tracking-widest text-white/60">Active Catalog</CardTitle></CardHeader>
            <CardContent><div className="text-3xl font-black tracking-tighter">{stats.totalSKUs} SKUs</div><p className="text-[10px] font-bold text-white/40 mt-1 uppercase">Distinct items in inventory</p></CardContent>
        </Card>
        
        <Card className={cn("rounded-[2.5rem] border-none shadow-xl transition-all duration-500 overflow-hidden relative group", stats.lowStock > 0 ? "bg-destructive text-white" : "bg-green-500 text-white")}>
            <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:scale-110 transition-transform"><AlertTriangle className="h-12 w-12" /></div>
            <CardHeader className="pb-2"><CardTitle className="text-[10px] font-black uppercase tracking-widest text-white/60">Supply Risk</CardTitle></CardHeader>
            <CardContent><div className="text-3xl font-black tracking-tighter">{stats.lowStock} Alerts</div><p className="text-[10px] font-bold text-white/40 mt-1 uppercase">Items below safety re-order level</p></CardContent>
        </Card>

        <Card className="rounded-[2.5rem] border-none shadow-xl bg-white dark:bg-slate-900 overflow-hidden group">
            <CardHeader className="pb-2"><CardTitle className="text-[10px] font-black uppercase tracking-widest text-primary/70 flex items-center gap-2"><TrendingUp className="h-3 w-3 text-primary" /> Stock Volume</CardTitle></CardHeader>
            <CardContent><div className="text-3xl font-black tracking-tighter text-slate-900">{Number(stats.totalVolume || 0).toLocaleString()} Units</div><p className="text-[10px] font-bold text-muted-foreground mt-1 uppercase">Total aggregated quantity on hand</p></CardContent>
        </Card>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full space-y-10">
        <div className="relative">
            <div className="absolute top-1/2 left-0 w-full h-px bg-muted -translate-y-1/2 -z-10" />
            <TabsList className="bg-transparent h-auto w-full flex flex-wrap justify-between gap-4 p-0">
                {availableTabs.map(tab => (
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
                            "group-data-[state=active]:bg-primary group-data-[state=active]:text-white group-data-[state=active]:scale-110",
                            "bg-muted text-muted-foreground"
                        )}>
                            <tab.icon className="h-5 w-5" />
                        </div>
                        <span className="text-xs font-black uppercase tracking-tight">{tab.label}</span>
                    </TabsTrigger>
                ))}
            </TabsList>
        </div>

        <div className="pt-2">
            <TabsContent value="categories" className="m-0 focus-visible:ring-0">
                <StockCategoriesTab />
            </TabsContent>
            <TabsContent value="items" className="m-0 focus-visible:ring-0">
                <StockItemsTab />
            </TabsContent>
            <TabsContent value="ledger" className="m-0 focus-visible:ring-0">
                <StockLedgerTab />
            </TabsContent>
            <TabsContent value="update" className="m-0 focus-visible:ring-0">
                <UpdateStockTab />
            </TabsContent>
        </div>
      </Tabs>
    </div>
  );
}
