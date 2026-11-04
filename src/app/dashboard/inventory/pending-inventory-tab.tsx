'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { 
    Clock, 
    AlertTriangle, 
    Wrench, 
    CheckCircle2, 
    ArrowUpRight, 
    PackageCheck, 
    FileText, 
    Building2, 
    ShoppingBag, 
    BookOpen, 
    GraduationCap, 
    Users, 
    Store, 
    Truck, 
    TrendingDown, 
    FolderGit2, 
    BarChart3, 
    Settings, 
    KeyRound, 
    Search,
    ShieldAlert,
    ExternalLink
} from 'lucide-react';
import Link from 'next/link';
import { ReceiveStoreItemsDialog } from '../bill-management/receive-store-items-dialog';
import { StoreReceiptDialog } from '../bill-management/store-receipt-dialog';
import type { PurchaseOrder, StockItem, StoreItem, FixedAsset } from '@/lib/types';
import { cn } from '@/lib/utils';

export function PendingInventoryTab({
    onNavigateTab
}: {
    onNavigateTab?: (tab: string) => void;
}) {
    const { 
        purchaseOrders = [], 
        stockItems = [], 
        storeItems = [], 
        fixedAssets = [], 
        currentBranchId, 
        isSuperAdmin, 
         
        isExecutive, 
        isHeadOffice 
    } = useData();

    const [searchFilter, setSearchFilter] = React.useState('');
    const [subTab, setSubTab] = React.useState<'all' | 'grn' | 'reorder' | 'maintenance'>('all');

    // Filter purchase orders awaiting physical store receipt (GRN)
    const pendingGRNOrders = React.useMemo(() => {
        return (purchaseOrders || []).filter(po => {
            // Must belong to active branch unless head office
            if (!isSuperAdmin && !isExecutive && !isHeadOffice && currentBranchId && po.branchId !== currentBranchId) {
                return false;
            }
            // PO is sanctioned or in active store workflow, but missing GRN intake or received date
            const isApprovedOrActive = ['Approved', 'With Store', 'Approved by Branch', 'Pending Final Branch Verification'].includes(po.status);
            const hasNoGRN = !po.storeDetails?.grnNumber || !po.storeDetails?.receivedAt;
            return isApprovedOrActive && hasNoGRN;
        });
    }, [purchaseOrders, currentBranchId, isSuperAdmin, isExecutive, isHeadOffice]);

    // Low stock / reorder alerts
    const pendingReorders = React.useMemo(() => {
        const combined: Array<{ item: StockItem | StoreItem; source: 'central' | 'branch' }> = [
            ...(stockItems || []).map(i => ({ item: i, source: 'central' as const })),
            ...(storeItems || []).map(i => ({ item: i, source: 'branch' as const }))
        ];

        return combined.filter(({ item }) => {
            const reorderThreshold = item.reorderLevel || 0;
            return item.quantity <= reorderThreshold;
        });
    }, [stockItems, storeItems]);

    // Assets under repair or maintenance pending return/inward
    const pendingRepairs = React.useMemo(() => {
        return (fixedAssets || []).filter(asset => {
            return asset.status === 'Under Maintenance';
        });
    }, [fixedAssets]);

    // Total pending count
    const totalPendingCount = pendingGRNOrders.length + pendingReorders.length + pendingRepairs.length;

    // Filtered lists based on search
    const filteredGRN = pendingGRNOrders.filter(po => 
        po.id.toLowerCase().includes(searchFilter.toLowerCase()) ||
        po.purpose?.toLowerCase().includes(searchFilter.toLowerCase()) ||
        po.physicalVerificationKey?.includes(searchFilter)
    );

    const filteredReorders = pendingReorders.filter(({ item }) =>
        item.name.toLowerCase().includes(searchFilter.toLowerCase()) ||
        ('category' in item && typeof (item as any).category === 'string' && (item as any).category.toLowerCase().includes(searchFilter.toLowerCase()))
    );

    const filteredRepairs = pendingRepairs.filter(asset =>
        asset.name.toLowerCase().includes(searchFilter.toLowerCase()) ||
        asset.assetTag?.toLowerCase().includes(searchFilter.toLowerCase()) ||
        (asset.category && asset.category.toLowerCase().includes(searchFilter.toLowerCase()))
    );

    // Launchpad operations cards (matching the user reference structure)
    const operationsCards = [
        {
            title: 'Products / ਸਟਾਕ ਆਈਟਮਾਂ',
            desc: 'Central items, books & pricing catalog',
            icon: ShoppingBag,
            badge: `${stockItems?.length || 0} Items`,
            color: 'text-sky-500 bg-sky-500/10 border-sky-200 dark:border-sky-900',
            action: () => onNavigateTab ? onNavigateTab('central-stock') : null,
            href: '/dashboard/stock'
        },
        {
            title: 'Book Sets & Kits',
            desc: 'Bundles & standard item sets',
            icon: BookOpen,
            badge: 'Kits',
            color: 'text-indigo-500 bg-indigo-500/10 border-indigo-200 dark:border-indigo-900',
            action: () => onNavigateTab ? onNavigateTab('central-stock') : null,
            href: '/dashboard/stock'
        },
        {
            title: 'Class Allocation',
            desc: 'Assign sets & items to departments',
            icon: GraduationCap,
            badge: 'Class Sets',
            color: 'text-purple-500 bg-purple-500/10 border-purple-200 dark:border-purple-900',
            href: '/dashboard/class-management'
        },
        {
            title: 'Stock In / GRN ਆਮਦ',
            desc: 'Physical receipt & GRN register',
            icon: PackageCheck,
            badge: `${pendingGRNOrders.length} Pending`,
            badgeVariant: pendingGRNOrders.length > 0 ? 'destructive' : 'secondary',
            color: 'text-emerald-500 bg-emerald-500/10 border-emerald-200 dark:border-emerald-900',
            action: () => setSubTab('grn'),
            href: '/dashboard/bill-management'
        },
        {
            title: 'Stock Out / ਨਿਕਾਸ (Issue)',
            desc: 'Issue stock to departments & branches',
            icon: TrendingDown,
            badge: 'Issue Voucher',
            color: 'text-amber-500 bg-amber-500/10 border-amber-200 dark:border-amber-900',
            action: () => onNavigateTab ? onNavigateTab('branch-store') : null,
            href: '/dashboard/store'
        },
        {
            title: 'Purchase Orders',
            desc: 'Sanctions, committee & 8-digit key',
            icon: FileText,
            badge: `${purchaseOrders?.length || 0} POs`,
            color: 'text-blue-500 bg-blue-500/10 border-blue-200 dark:border-blue-900',
            href: '/dashboard/bill-management'
        },
        {
            title: 'Branch Stores / ਗੋਦਾਮ',
            desc: 'Manage warehouse locations & racks',
            icon: Store,
            badge: 'Warehouses',
            color: 'text-teal-500 bg-teal-500/10 border-teal-200 dark:border-teal-900',
            action: () => onNavigateTab ? onNavigateTab('branch-store') : null,
            href: '/dashboard/store'
        },
        {
            title: 'Suppliers / Vendors',
            desc: 'Vendor register & GST records',
            icon: Truck,
            badge: 'Vendors',
            color: 'text-emerald-600 bg-emerald-600/10 border-emerald-200 dark:border-emerald-900',
            href: '/dashboard/parties'
        },
        {
            title: 'Fixed Assets Registry',
            desc: 'Depreciation & physical tag registry',
            icon: Building2,
            badge: `${fixedAssets?.length || 0} Assets`,
            color: 'text-orange-500 bg-orange-500/10 border-orange-200 dark:border-orange-900',
            action: () => onNavigateTab ? onNavigateTab('fixed-assets') : null,
            href: '/dashboard/inventory'
        },
        {
            title: 'Repairs & Returns',
            desc: 'Outward repair & return gate passes',
            icon: Wrench,
            badge: `${pendingRepairs.length} In Workshop`,
            badgeVariant: pendingRepairs.length > 0 ? 'destructive' : 'secondary',
            color: 'text-rose-500 bg-rose-500/10 border-rose-200 dark:border-rose-900',
            action: () => setSubTab('maintenance'),
            href: '/dashboard/inventory'
        },
        {
            title: 'Reports & Audit Log',
            desc: 'Valuation, stock ledger & variances',
            icon: BarChart3,
            badge: 'Audit & MIS',
            color: 'text-violet-500 bg-violet-500/10 border-violet-200 dark:border-violet-900',
            href: '/dashboard/reports'
        },
        {
            title: 'Inventory Settings',
            desc: 'Categories, reorder thresholds & rules',
            icon: Settings,
            badge: 'Config',
            color: 'text-slate-500 bg-slate-500/10 border-slate-200 dark:border-slate-800',
            href: '/dashboard/settings'
        }
    ];

    return (
        <div className="space-y-8 animate-in fade-in duration-300">
            {/* Header & Quick Pending Status Bar */}
            <div className="bg-gradient-to-r from-amber-500/10 via-rose-500/10 to-indigo-500/10 border border-amber-200 dark:border-amber-900/50 p-6 rounded-3xl relative overflow-hidden">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="space-y-1">
                        <div className="flex items-center gap-2">
                            <span className="flex h-2.5 w-2.5 rounded-full bg-rose-500 animate-pulse" />
                            <span className="text-[10px] font-black uppercase tracking-widest text-rose-600 dark:text-rose-400">
                                Real-Time Operations Desk • ਪੈਂਡਿੰਗ ਇਨਵੈਂਟਰੀ ਕਾਰਵਾਈਆਂ
                            </span>
                        </div>
                        <h2 className="text-2xl font-black tracking-tight text-slate-900 dark:text-white uppercase flex items-center gap-2">
                            Pending Inventory Actions Desk
                            <Badge variant={totalPendingCount > 0 ? 'destructive' : 'secondary'} className="rounded-full px-3 text-xs font-bold">
                                {totalPendingCount} Pending
                            </Badge>
                        </h2>
                        <p className="text-xs sm:text-sm text-muted-foreground font-medium max-w-2xl">
                            Real-time tracking of pending physical store receipts (GRN), items requiring urgent reorder, and assets outward for repair.
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                        <div className="relative w-full sm:w-64">
                            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                            <Input
                                placeholder="Search pending POs, SKUs, Tags..."
                                value={searchFilter}
                                onChange={(e) => setSearchFilter(e.target.value)}
                                className="pl-9 h-10 rounded-2xl bg-white dark:bg-slate-900 text-xs font-medium"
                            />
                        </div>
                    </div>
                </div>

                {/* 3 Action Metric Pill Buttons */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-6">
                    <button
                        onClick={() => setSubTab('grn')}
                        className={cn(
                            "flex items-center justify-between p-3.5 rounded-2xl border text-left transition-all",
                            subTab === 'grn' 
                                ? "bg-amber-500 text-slate-950 font-black shadow-md border-amber-400" 
                                : "bg-white/80 dark:bg-slate-900/80 hover:bg-white dark:hover:bg-slate-900 border-slate-200 dark:border-slate-800"
                        )}
                    >
                        <div className="flex items-center gap-3">
                            <div className={cn("p-2 rounded-xl", subTab === 'grn' ? "bg-slate-950 text-amber-400" : "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300")}>
                                <PackageCheck className="h-5 w-5" />
                            </div>
                            <div>
                                <div className="text-xs font-black uppercase">Pending GRN Intake</div>
                                <div className={cn("text-[10px]", subTab === 'grn' ? "text-slate-900" : "text-muted-foreground")}>Approved POs awaiting store receipt</div>
                            </div>
                        </div>
                        <Badge variant="outline" className={cn("font-mono font-bold text-xs", subTab === 'grn' ? "bg-slate-950 text-white border-none" : "bg-amber-500/10 text-amber-600")}>
                            {pendingGRNOrders.length}
                        </Badge>
                    </button>

                    <button
                        onClick={() => setSubTab('reorder')}
                        className={cn(
                            "flex items-center justify-between p-3.5 rounded-2xl border text-left transition-all",
                            subTab === 'reorder' 
                                ? "bg-rose-600 text-white font-black shadow-md border-rose-500" 
                                : "bg-white/80 dark:bg-slate-900/80 hover:bg-white dark:hover:bg-slate-900 border-slate-200 dark:border-slate-800"
                        )}
                    >
                        <div className="flex items-center gap-3">
                            <div className={cn("p-2 rounded-xl", subTab === 'reorder' ? "bg-white text-rose-600" : "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300")}>
                                <AlertTriangle className="h-5 w-5" />
                            </div>
                            <div>
                                <div className="text-xs font-black uppercase">Pending Reorders</div>
                                <div className={cn("text-[10px]", subTab === 'reorder' ? "text-rose-100" : "text-muted-foreground")}>Stock at or below reorder level</div>
                            </div>
                        </div>
                        <Badge variant="outline" className={cn("font-mono font-bold text-xs", subTab === 'reorder' ? "bg-white text-rose-700 border-none" : "bg-rose-500/10 text-rose-600")}>
                            {pendingReorders.length}
                        </Badge>
                    </button>

                    <button
                        onClick={() => setSubTab('maintenance')}
                        className={cn(
                            "flex items-center justify-between p-3.5 rounded-2xl border text-left transition-all",
                            subTab === 'maintenance' 
                                ? "bg-indigo-600 text-white font-black shadow-md border-indigo-500" 
                                : "bg-white/80 dark:bg-slate-900/80 hover:bg-white dark:hover:bg-slate-900 border-slate-200 dark:border-slate-800"
                        )}
                    >
                        <div className="flex items-center gap-3">
                            <div className={cn("p-2 rounded-xl", subTab === 'maintenance' ? "bg-white text-indigo-600" : "bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300")}>
                                <Wrench className="h-5 w-5" />
                            </div>
                            <div>
                                <div className="text-xs font-black uppercase">Repairs & Maintenance</div>
                                <div className={cn("text-[10px]", subTab === 'maintenance' ? "text-indigo-100" : "text-muted-foreground")}>Assets outward for repair</div>
                            </div>
                        </div>
                        <Badge variant="outline" className={cn("font-mono font-bold text-xs", subTab === 'maintenance' ? "bg-white text-indigo-700 border-none" : "bg-indigo-500/10 text-indigo-600")}>
                            {pendingRepairs.length}
                        </Badge>
                    </button>
                </div>
            </div>

            {/* Sub-Queue 1: Pending GRN & Store Intake */}
            {(subTab === 'all' || subTab === 'grn') && (
                <Card className="rounded-3xl border shadow-sm overflow-hidden">
                    <CardHeader className="bg-muted/30 pb-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                                <CardTitle className="text-base font-black uppercase tracking-wider flex items-center gap-2">
                                    <PackageCheck className="h-4 w-4 text-amber-500" />
                                    Pending Store Receipts & GRN Inward (Approved POs)
                                </CardTitle>
                                <CardDescription className="text-xs">
                                    Approved purchase orders requiring physical inspection, store receipt generation, and 8-digit verification key match.
                                </CardDescription>
                            </div>
                            <Badge variant="secondary" className="font-mono text-xs w-fit">
                                {filteredGRN.length} Orders Awaiting Storekeeper
                            </Badge>
                        </div>
                    </CardHeader>
                    <CardContent className="p-0">
                        {filteredGRN.length === 0 ? (
                            <div className="p-8 text-center text-muted-foreground space-y-2">
                                <CheckCircle2 className="h-8 w-8 text-emerald-500 mx-auto" />
                                <p className="font-bold text-sm">All approved purchase orders have received goods receipts (GRN).</p>
                                <p className="text-xs">No pending inward deliveries currently awaiting store intake.</p>
                            </div>
                        ) : (
                            <div className="overflow-x-auto">
                                <Table>
                                    <TableHeader>
                                        <TableRow className="bg-muted/20">
                                            <TableHead className="text-[10px] font-black uppercase">PO Ref & Date</TableHead>
                                            <TableHead className="text-[10px] font-black uppercase">Purpose & Requisition</TableHead>
                                            <TableHead className="text-[10px] font-black uppercase">Items Ordered</TableHead>
                                            <TableHead className="text-[10px] font-black uppercase">8-Digit Key</TableHead>
                                            <TableHead className="text-[10px] font-black uppercase">Current Stage</TableHead>
                                            <TableHead className="text-[10px] font-black uppercase text-right">Action</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {filteredGRN.map((po) => (
                                            <TableRow key={po.id} className="hover:bg-muted/30 transition-colors">
                                                <TableCell className="font-mono text-xs font-bold">
                                                    <div>#{po.id.slice(-8).toUpperCase()}</div>
                                                    <div className="text-[10px] text-muted-foreground font-normal">{po.createdAt?.split('T')[0]}</div>
                                                </TableCell>
                                                <TableCell className="max-w-xs">
                                                    <div className="font-bold text-xs truncate">{po.purpose || 'Institutional Procurement'}</div>
                                                    <div className="text-[10px] text-muted-foreground">
                                                        By: {po.createdBy || 'Branch Office'}
                                                    </div>
                                                </TableCell>
                                                <TableCell className="text-xs">
                                                    <div className="font-bold">
                                                        {po.items?.length || 0} items
                                                    </div>
                                                    <div className="text-[10px] text-muted-foreground truncate max-w-[200px]">
                                                        {po.items?.map(i => `${i.name} (${i.quantity})`).join(', ') || 'No item details'}
                                                    </div>
                                                </TableCell>
                                                <TableCell>
                                                    {po.physicalVerificationKey ? (
                                                        <Badge variant="outline" className="font-mono text-[10px] font-black bg-amber-500/10 text-amber-700 border-amber-300 dark:border-amber-800">
                                                            <KeyRound className="h-3 w-3 mr-1" />
                                                            {po.physicalVerificationKey}
                                                        </Badge>
                                                    ) : (
                                                        <span className="text-[10px] text-muted-foreground italic">None</span>
                                                    )}
                                                </TableCell>
                                                <TableCell>
                                                    <Badge variant="outline" className="text-[10px] font-bold uppercase bg-blue-500/10 text-blue-600 border-blue-200">
                                                        {po.status}
                                                    </Badge>
                                                </TableCell>
                                                <TableCell className="text-right">
                                                    <div className="flex items-center justify-end gap-2">
                                                        <StoreReceiptDialog 
                                                            po={po} 
                                                            trigger={
                                                                <Button size="sm" className="h-8 rounded-xl font-black text-[10px] uppercase bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-sm">
                                                                    <PackageCheck className="h-3.5 w-3.5 mr-1" />
                                                                    Log GRN
                                                                </Button>
                                                            }
                                                        />
                                                        <ReceiveStoreItemsDialog po={po} />
                                                    </div>
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </div>
                        )}
                    </CardContent>
                </Card>
            )}

            {/* Sub-Queue 2: Pending Replenishments / Reorders */}
            {(subTab === 'all' || subTab === 'reorder') && (
                <Card className="rounded-3xl border shadow-sm overflow-hidden">
                    <CardHeader className="bg-muted/30 pb-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                                <CardTitle className="text-base font-black uppercase tracking-wider flex items-center gap-2">
                                    <AlertTriangle className="h-4 w-4 text-rose-500" />
                                    Pending Replenishments & Low Stock Alerts
                                </CardTitle>
                                <CardDescription className="text-xs">
                                    Materials currently at or below minimum threshold. Requires purchase requisition or transfer indent.
                                </CardDescription>
                            </div>
                            <Badge variant="destructive" className="font-mono text-xs w-fit">
                                {filteredReorders.length} SKUs Below Reorder Level
                            </Badge>
                        </div>
                    </CardHeader>
                    <CardContent className="p-0">
                        {filteredReorders.length === 0 ? (
                            <div className="p-8 text-center text-muted-foreground space-y-2">
                                <CheckCircle2 className="h-8 w-8 text-emerald-500 mx-auto" />
                                <p className="font-bold text-sm">All store & stock items are healthy above their reorder thresholds.</p>
                                <p className="text-xs">No pending replenishments required at this time.</p>
                            </div>
                        ) : (
                            <div className="overflow-x-auto">
                                <Table>
                                    <TableHeader>
                                        <TableRow className="bg-muted/20">
                                            <TableHead className="text-[10px] font-black uppercase">Item Name</TableHead>
                                            <TableHead className="text-[10px] font-black uppercase">Inventory Pool</TableHead>
                                            <TableHead className="text-[10px] font-black uppercase">Current Balance</TableHead>
                                            <TableHead className="text-[10px] font-black uppercase">Minimum Threshold</TableHead>
                                            <TableHead className="text-[10px] font-black uppercase">Deficit</TableHead>
                                            <TableHead className="text-[10px] font-black uppercase text-right">Procure Action</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {filteredReorders.map(({ item, source }) => {
                                            const deficit = Math.max(0, (item.reorderLevel || 0) - item.quantity);
                                            return (
                                                <TableRow key={item.id} className="hover:bg-muted/30 transition-colors">
                                                    <TableCell className="font-bold text-xs">
                                                        <div>{item.name}</div>
                                                        <div className="text-[10px] text-muted-foreground font-normal">
                                                            Category: {'category' in item ? ((item as any).category || 'General') : 'General'}
                                                        </div>
                                                    </TableCell>
                                                    <TableCell>
                                                        <Badge variant="outline" className={cn("text-[9px] font-bold uppercase", source === 'central' ? "border-indigo-300 text-indigo-600" : "border-emerald-300 text-emerald-600")}>
                                                            {source === 'central' ? 'Central Stock' : 'Branch Store'}
                                                        </Badge>
                                                    </TableCell>
                                                    <TableCell className="font-mono text-xs font-bold text-rose-600 dark:text-rose-400">
                                                        {item.quantity} {item.unit || 'units'}
                                                    </TableCell>
                                                    <TableCell className="font-mono text-xs text-muted-foreground">
                                                        {item.reorderLevel || 0} {item.unit || 'units'}
                                                    </TableCell>
                                                    <TableCell className="font-mono text-xs font-bold text-rose-700 dark:text-rose-300">
                                                        -{deficit} {item.unit || 'units'}
                                                    </TableCell>
                                                    <TableCell className="text-right">
                                                        <Button 
                                                            size="sm" 
                                                            variant="outline"
                                                            asChild
                                                            className="h-8 rounded-xl font-black text-[10px] uppercase border-rose-200 dark:border-rose-900 text-rose-600 hover:bg-rose-50"
                                                        >
                                                            <Link href="/dashboard/bill-management">
                                                                Raise PO / Indent
                                                                <ArrowUpRight className="h-3 w-3 ml-1" />
                                                            </Link>
                                                        </Button>
                                                    </TableCell>
                                                </TableRow>
                                            );
                                        })}
                                    </TableBody>
                                </Table>
                            </div>
                        )}
                    </CardContent>
                </Card>
            )}

            {/* Sub-Queue 3: Pending Repairs & Maintenance */}
            {(subTab === 'all' || subTab === 'maintenance') && (
                <Card className="rounded-3xl border shadow-sm overflow-hidden">
                    <CardHeader className="bg-muted/30 pb-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                                <CardTitle className="text-base font-black uppercase tracking-wider flex items-center gap-2">
                                    <Wrench className="h-4 w-4 text-indigo-500" />
                                    Assets Under Repair & Maintenance (Outward Log)
                                </CardTitle>
                                <CardDescription className="text-xs">
                                    Fixed assets currently in workshop or under active servicing awaiting return gate pass and inward inspection.
                                </CardDescription>
                            </div>
                            <Badge variant="outline" className="font-mono text-xs w-fit border-indigo-300 text-indigo-600">
                                {filteredRepairs.length} Assets In Servicing
                            </Badge>
                        </div>
                    </CardHeader>
                    <CardContent className="p-0">
                        {filteredRepairs.length === 0 ? (
                            <div className="p-8 text-center text-muted-foreground space-y-2">
                                <CheckCircle2 className="h-8 w-8 text-emerald-500 mx-auto" />
                                <p className="font-bold text-sm">No assets are currently out for repair or under maintenance.</p>
                                <p className="text-xs">All institutional assets are in active operational condition.</p>
                            </div>
                        ) : (
                            <div className="overflow-x-auto">
                                <Table>
                                    <TableHeader>
                                        <TableRow className="bg-muted/20">
                                            <TableHead className="text-[10px] font-black uppercase">Asset Tag & Name</TableHead>
                                            <TableHead className="text-[10px] font-black uppercase">Category & Location</TableHead>
                                            <TableHead className="text-[10px] font-black uppercase">Book Value</TableHead>
                                            <TableHead className="text-[10px] font-black uppercase">Servicing Status</TableHead>
                                            <TableHead className="text-[10px] font-black uppercase text-right">Action</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {filteredRepairs.map((asset) => (
                                            <TableRow key={asset.id} className="hover:bg-muted/30 transition-colors">
                                                <TableCell className="font-bold text-xs">
                                                    <div>{asset.name}</div>
                                                    <div className="text-[10px] font-mono text-amber-600">
                                                        Tag: {asset.assetTag}
                                                    </div>
                                                </TableCell>
                                                <TableCell className="text-xs">
                                                    <div>{asset.category}</div>
                                                    <div className="text-[10px] text-muted-foreground font-normal">
                                                        Loc: {asset.location || 'Branch Campus'}
                                                    </div>
                                                </TableCell>
                                                <TableCell className="font-mono text-xs font-bold">
                                                    ₹{asset.purchaseCost.toLocaleString('en-IN')}
                                                </TableCell>
                                                <TableCell>
                                                    <Badge variant="outline" className="text-[10px] font-bold uppercase bg-amber-500/10 text-amber-700 border-amber-300">
                                                        Under Maintenance
                                                    </Badge>
                                                </TableCell>
                                                <TableCell className="text-right">
                                                    <Button 
                                                        size="sm" 
                                                        variant="ghost" 
                                                        onClick={() => onNavigateTab ? onNavigateTab('fixed-assets') : null}
                                                        className="h-8 rounded-xl font-black text-[10px] uppercase text-indigo-600 hover:bg-indigo-50"
                                                    >
                                                        Log Return / Inward
                                                        <ArrowUpRight className="h-3 w-3 ml-1" />
                                                    </Button>
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </div>
                        )}
                    </CardContent>
                </Card>
            )}

            {/* Launchpad Quick Operations Grid (Matches user reference card design) */}
            <div className="space-y-4 pt-4">
                <div className="flex items-center justify-between">
                    <div>
                        <h3 className="text-sm font-black uppercase tracking-wider text-slate-900 dark:text-white">
                            Operations & Inventory Launchpad • ਤੁਰੰਤ ਕਾਰਵਾਈਆਂ
                        </h3>
                        <p className="text-xs text-muted-foreground">
                            1-click access to products, stores, stock-in, stock-out, purchase orders, and MIS reports.
                        </p>
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                    {operationsCards.map((card, idx) => {
                        const Icon = card.icon;
                        return (
                            <div 
                                key={idx}
                                onClick={card.action}
                                className={cn(
                                    "p-4 rounded-3xl border bg-white dark:bg-slate-900/60 shadow-sm hover:shadow-md transition-all group cursor-pointer relative flex flex-col justify-between h-36",
                                    card.color.split(' ').slice(2).join(' ')
                                )}
                            >
                                <div className="flex items-start justify-between">
                                    <div className={cn("p-2.5 rounded-2xl", card.color.split(' ').slice(0, 2).join(' '))}>
                                        <Icon className="h-5 w-5" />
                                    </div>
                                    <Badge 
                                        variant={card.badgeVariant as any || "outline"} 
                                        className="text-[9px] font-bold tracking-tight rounded-full px-2"
                                    >
                                        {card.badge}
                                    </Badge>
                                </div>

                                <div className="space-y-1">
                                    <div className="font-black text-xs text-slate-900 dark:text-white group-hover:text-amber-500 transition-colors flex items-center justify-between">
                                        <span>{card.title}</span>
                                        <ExternalLink className="h-3 w-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                                    </div>
                                    <p className="text-[10px] text-muted-foreground line-clamp-1">
                                        {card.desc}
                                    </p>
                                </div>

                                {card.href && !card.action && (
                                    <Link href={card.href} className="absolute inset-0 z-10" />
                                )}
                            </div>
                        );
                    })}
                </div>
            </div>
        </div>
    );
}

