'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AddPartyDialog } from '@/components/parties/add-party-dialog';
import { EditPartyDialog } from '@/components/parties/edit-party-dialog';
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
} from "@/components/ui/alert-dialog";
import {
  Building2,
  Search,
  PlusCircle,
  Phone,
  Mail,
  MapPin,
  Trash2,
  Wallet,
  Receipt,
  FileSpreadsheet,
  ArrowUpRight,
  ExternalLink,
  ShieldCheck,
  Package,
  Layers
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import type { Party } from '@/lib/types';
import Link from 'next/link';
import { hasPermission } from '@/lib/permission-presets';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

export function VendorDirectoryTab() {
  const { parties, expenses, purchaseOrders, deleteParty, currentUserRole, currentUserProfile } = useData();
  const { toast } = useToast();
  const [searchQuery, setSearchQuery] = React.useState('');
  const [vendorTypeFilter, setVendorTypeFilter] = React.useState<'all' | 'vendors_only' | 'with_purchases'>('all');

  const canManageVendors = hasPermission('canManageParties', currentUserRole, currentUserProfile?.assignedDuties);
  const canOnboardVendors = canManageVendors || hasPermission('canCreatePurchaseOrders', currentUserRole, currentUserProfile?.assignedDuties);

  // Filter parties that are commercial Vendors, Suppliers, Contractors, or Departments (Staff beneficiaries live under Staff tabs)
  const vendorList = React.useMemo(() => {
    if (!parties) return [];
    return parties.filter(p => {
      if (p.type === 'Budget Head' || p.type === 'Grant' || p.type === 'Staff') return false;
      return true;
    });
  }, [parties]);

  // Compute spend and PO metrics for each vendor
  const vendorStats = React.useMemo(() => {
    const stats: Record<string, { totalSpend: number; expenseCount: number; poCount: number }> = {};

    (vendorList || []).forEach(v => {
      stats[v.id] = { totalSpend: 0, expenseCount: 0, poCount: 0 };
    });

    (expenses || []).forEach(exp => {
      if (stats[exp.partyId]) {
        stats[exp.partyId].totalSpend += exp.amount || 0;
        stats[exp.partyId].expenseCount += 1;
      }
    });

    (purchaseOrders || []).forEach(po => {
      const vId = po.purchaseDetails?.vendorId;
      if (vId && stats[vId]) {
        stats[vId].poCount += 1;
      }
    });

    return stats;
  }, [vendorList, expenses, purchaseOrders]);

  const filteredVendors = React.useMemo(() => {
    return vendorList.filter(v => {
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch = !q || (
        v.name.toLowerCase().includes(q) ||
        (v.phoneNumber && v.phoneNumber.toLowerCase().includes(q)) ||
        (v.email && v.email.toLowerCase().includes(q)) ||
        (v.address && v.address.toLowerCase().includes(q)) ||
        v.type.toLowerCase().includes(q)
      );

      if (!matchesSearch) return false;

      if (vendorTypeFilter === 'vendors_only') {
        return v.type === 'Vendor';
      }
      if (vendorTypeFilter === 'with_purchases') {
        const s = vendorStats[v.id];
        return (s?.totalSpend > 0 || s?.poCount > 0);
      }

      return true;
    });
  }, [vendorList, searchQuery, vendorTypeFilter, vendorStats]);

  const totalVendorSpend = React.useMemo(() => {
    return Object.values(vendorStats).reduce((sum, item) => sum + item.totalSpend, 0);
  }, [vendorStats]);

  const handleDeleteVendor = async (partyId: string, userId: string) => {
    try {
      await deleteParty(partyId, userId);
      toast({
        title: 'Vendor Removed',
        description: 'The vendor record was successfully deleted from the registry.',
      });
    } catch (e: any) {
      toast({
        variant: 'destructive',
        title: 'Delete Failed',
        description: e.message || 'Could not delete vendor.',
      });
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="rounded-2xl border bg-white/80 dark:bg-slate-900/80 shadow-sm p-4 backdrop-blur-md">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">Total Suppliers</span>
            <div className="h-8 w-8 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
              <Building2 className="h-4 w-4" />
            </div>
          </div>
          <div className="text-2xl font-black tracking-tight mt-2 text-foreground">
            {vendorList.length}
          </div>
          <p className="text-[11px] font-bold text-muted-foreground mt-0.5">
            Registered procurement parties
          </p>
        </Card>

        <Card className="rounded-2xl border bg-white/80 dark:bg-slate-900/80 shadow-sm p-4 backdrop-blur-md">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-400">Verified Vendors</span>
            <div className="h-8 w-8 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
              <ShieldCheck className="h-4 w-4" />
            </div>
          </div>
          <div className="text-2xl font-black tracking-tight mt-2 text-emerald-700 dark:text-emerald-400">
            {vendorList.filter(v => v.type === 'Vendor').length}
          </div>
          <p className="text-[11px] font-bold text-emerald-600/80 mt-0.5">
            Designated commercial suppliers
          </p>
        </Card>

        <Card className="rounded-2xl border bg-white/80 dark:bg-slate-900/80 shadow-sm p-4 backdrop-blur-md">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-400">Active Billed Vendors</span>
            <div className="h-8 w-8 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center">
              <Receipt className="h-4 w-4" />
            </div>
          </div>
          <div className="text-2xl font-black tracking-tight mt-2 text-amber-700 dark:text-amber-400">
            {Object.values(vendorStats).filter(s => s.totalSpend > 0 || s.poCount > 0).length}
          </div>
          <p className="text-[11px] font-bold text-amber-600/80 mt-0.5">
            With historical invoices &amp; POs
          </p>
        </Card>

        <Card className="rounded-2xl border bg-white/80 dark:bg-slate-900/80 shadow-sm p-4 backdrop-blur-md">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">Cumulative Spend</span>
            <div className="h-8 w-8 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
              <Wallet className="h-4 w-4" />
            </div>
          </div>
          <div className="text-2xl font-black tracking-tight mt-2 text-foreground">
            {currencyFormatter.format(totalVendorSpend)}
          </div>
          <p className="text-[11px] font-bold text-muted-foreground mt-0.5">
            Total verified procurement spend
          </p>
        </Card>
      </div>

      {/* Filter and Action Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white/80 dark:bg-slate-900/80 p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm backdrop-blur-md">
        {/* Search */}
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="Search vendor by name, phone, email, location..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="pl-9 h-9 rounded-xl bg-slate-100/80 dark:bg-slate-800/80 border-none font-bold text-xs"
          />
        </div>

        {/* Filter Chips & Action */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 bg-slate-100/80 dark:bg-slate-800/80 p-1 rounded-xl">
            <button
              onClick={() => setVendorTypeFilter('all')}
              className={`h-7 px-2.5 rounded-lg text-xs font-bold transition-all ${
                vendorTypeFilter === 'all'
                  ? 'bg-white dark:bg-slate-900 text-primary shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              All Vendors &amp; Depts ({vendorList.length})
            </button>
            <button
              onClick={() => setVendorTypeFilter('vendors_only')}
              className={`h-7 px-2.5 rounded-lg text-xs font-bold transition-all ${
                vendorTypeFilter === 'vendors_only'
                  ? 'bg-white dark:bg-slate-900 text-primary shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Vendors ({vendorList.filter(v => v.type === 'Vendor').length})
            </button>
            <button
              onClick={() => setVendorTypeFilter('with_purchases')}
              className={`h-7 px-2.5 rounded-lg text-xs font-bold transition-all ${
                vendorTypeFilter === 'with_purchases'
                  ? 'bg-white dark:bg-slate-900 text-primary shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              With Orders ({Object.values(vendorStats).filter(s => s.totalSpend > 0 || s.poCount > 0).length})
            </button>
          </div>

          {canOnboardVendors && (
            <AddPartyDialog
              preselectedType="Vendor"
              allowedTypes={['Vendor', 'Department', 'School', 'College']}
              trigger={
                <Button
                  size="sm"
                  className="h-9 rounded-xl font-black text-xs uppercase tracking-wider bg-primary hover:bg-primary/90 text-white gap-1.5 shadow-sm"
                >
                  <PlusCircle className="h-3.5 w-3.5" />
                  <span>Onboard Vendor</span>
                </Button>
              }
            />
          )}
        </div>
      </div>

      {/* Vendor Cards Grid */}
      {filteredVendors.length === 0 ? (
        <div className="text-center py-16 border-2 border-dashed rounded-3xl space-y-3 bg-muted/10">
          <Building2 className="h-12 w-12 text-muted-foreground/40 mx-auto" />
          <div className="space-y-1">
            <h4 className="text-sm font-black uppercase text-foreground">No Matching Vendors</h4>
            <p className="text-xs text-muted-foreground max-w-md mx-auto">
              No procurement parties found matching your current filter. You can onboard a new supplier using the button above.
            </p>
          </div>
          {canOnboardVendors && (
            <AddPartyDialog
              preselectedType="Vendor"
              allowedTypes={['Vendor', 'Department', 'School', 'College']}
              trigger={
                <Button variant="outline" size="sm" className="rounded-xl font-bold text-xs gap-1.5 mt-2">
                  <PlusCircle className="h-3.5 w-3.5" />
                  <span>Add Vendor Record</span>
                </Button>
              }
            />
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredVendors.map((vendor) => {
            const stats = vendorStats[vendor.id] || { totalSpend: 0, expenseCount: 0, poCount: 0 };
            return (
              <Card
                key={vendor.id}
                className="group rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 hover:shadow-xl transition-all duration-300 flex flex-col justify-between overflow-hidden"
              >
                <CardHeader className="p-5 pb-3 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="h-11 w-11 rounded-2xl bg-primary/10 text-primary font-black text-lg flex items-center justify-center shadow-inner uppercase shrink-0">
                        {String(vendor?.name ?? '').trim().charAt(0) || 'V'}
                      </div>
                      <div>
                        <CardTitle className="text-base font-black tracking-tight text-foreground line-clamp-1 group-hover:text-primary transition-colors">
                          {vendor.name}
                        </CardTitle>
                        <Badge
                          variant="secondary"
                          className="text-[9px] font-black uppercase px-2 py-0.2 mt-0.5 bg-muted/70"
                        >
                          {vendor.type}
                        </Badge>
                      </div>
                    </div>

                    {canManageVendors && (
                      <div className="flex items-center gap-1 shrink-0">
                        <EditPartyDialog party={vendor} />
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent className="rounded-3xl border-none shadow-2xl">
                            <AlertDialogHeader>
                              <AlertDialogTitle className="text-lg font-black">Delete Vendor Record?</AlertDialogTitle>
                              <AlertDialogDescription className="text-xs font-medium">
                                This will permanently remove &quot;{vendor.name}&quot; from the supplier directory.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel className="rounded-xl font-bold">Cancel</AlertDialogCancel>
                              <AlertDialogAction
                                onClick={() => handleDeleteVendor(vendor.id, vendor.userId)}
                                className="rounded-xl font-bold bg-destructive text-white shadow-lg"
                              >
                                Confirm Delete
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    )}
                  </div>

                  {/* Contact Info */}
                  <div className="space-y-1.5 text-xs text-muted-foreground pt-1">
                    {vendor.phoneNumber && (
                      <div className="flex items-center gap-2">
                        <Phone className="h-3.5 w-3.5 text-primary shrink-0" />
                        <span className="font-bold text-foreground font-mono">{vendor.phoneNumber}</span>
                      </div>
                    )}
                    {vendor.email && (
                      <div className="flex items-center gap-2">
                        <Mail className="h-3.5 w-3.5 text-primary shrink-0" />
                        <span className="font-medium truncate">{vendor.email}</span>
                      </div>
                    )}
                    {vendor.address && (
                      <div className="flex items-center gap-2">
                        <MapPin className="h-3.5 w-3.5 text-primary shrink-0" />
                        <span className="font-medium line-clamp-1">{vendor.address}</span>
                      </div>
                    )}
                  </div>
                </CardHeader>

                <CardContent className="p-5 pt-0 space-y-3">
                  {/* Billed Summary Box */}
                  <div className="bg-slate-100/70 dark:bg-slate-800/60 p-3 rounded-2xl text-[11px] space-y-1 border border-slate-200/50 dark:border-slate-700/50">
                    <div className="flex justify-between items-center">
                      <span className="text-muted-foreground font-medium">Cumulative Purchases:</span>
                      <span className="font-black text-foreground font-mono">
                        {currencyFormatter.format(stats.totalSpend)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-muted-foreground font-medium">Billed Orders / Invoices:</span>
                      <span className="font-bold text-primary font-mono">
                        {stats.expenseCount + stats.poCount} records
                      </span>
                    </div>
                    {vendor.preapprovedAmount !== undefined && vendor.preapprovedAmount > 0 && (
                      <div className="flex justify-between items-center pt-1 border-t border-slate-200 dark:border-slate-700">
                        <span className="text-muted-foreground font-medium">Credit Limit:</span>
                        <span className="font-bold text-emerald-600 font-mono">
                          {currencyFormatter.format(vendor.preapprovedAmount)}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-2 pt-1">
                    <Button
                      variant="outline"
                      size="sm"
                      className="flex-1 h-8 rounded-xl font-bold text-xs gap-1.5 border-slate-200 dark:border-slate-700 hover:bg-muted"
                      asChild
                    >
                      <Link href={`/dashboard/reports/ledger?partyId=${vendor.id}`}>
                        <FileSpreadsheet className="h-3.5 w-3.5 text-primary" />
                        <span>Vendor Ledger</span>
                      </Link>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
