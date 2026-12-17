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
  Layers,
  UserCheck,
  Link2,
  HardHat,
  HandCoins,
  CheckCircle2,
} from 'lucide-react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import type { Party, Employee } from '@/lib/types';
import Link from 'next/link';
import { hasPermission } from '@/lib/permission-presets';
import {
  classifyPartyBucket,
  findMatchingStaffForParty,
  type PartyBucket,
} from '@/lib/party-staff-classifier';
import { inrWholeFormatter as currencyFormatter } from '@/lib/indian-number-formatters';

const PARTY_BUCKET_META: Record<PartyBucket, { label: string; partyType: Party['type']; categoryName: string }> = {
  vendors: { label: 'Vendors', partyType: 'Vendor', categoryName: 'Vendor' },
  contractors: { label: 'Contractors', partyType: 'Contractor', categoryName: 'Contractor' },
  staff: { label: 'Staff', partyType: 'Staff', categoryName: 'Staff' },
  staff_advance: { label: 'Staff Advance', partyType: 'Staff', categoryName: 'Staff Advance' },
};


export function VendorDirectoryTab() {
  const { parties, employees, expenses, purchaseOrders, deleteParty, updateParty, currentUserRole, currentUserProfile } = useData();
  const { toast } = useToast();
  const [searchQuery, setSearchQuery] = React.useState('');
  const [vendorTypeFilter, setVendorTypeFilter] = React.useState<'all' | 'vendors' | 'contractors' | 'staff' | 'staff_advance' | 'with_purchases'>('all');
  const [selectedStaffFilterId, setSelectedStaffFilterId] = React.useState<string>('all');
  const [linkingPartyId, setLinkingPartyId] = React.useState<string | null>(null);
  const [updatingCategoryId, setUpdatingCategoryId] = React.useState<string | null>(null);
  const [isAutoLinking, setIsAutoLinking] = React.useState(false);

  const canManageVendors = hasPermission('canManageParties', currentUserRole, currentUserProfile?.assignedDuties);
  const canOnboardVendors = canManageVendors || hasPermission('canCreatePurchaseOrders', currentUserRole, currentUserProfile?.assignedDuties);

  // Include Vendors, Contractors, Staff, and Staff Advance parties (exclude Budget Heads & Grants)
  const vendorList = React.useMemo(() => {
    if (!parties) return [];
    return parties.filter(p => p.type !== 'Budget Head' && p.type !== 'Grant');
  }, [parties]);

  const employeeById = React.useMemo(() => {
    const map = new Map<string, Employee>();
    (employees || []).forEach(e => map.set(e.id, e));
    return map;
  }, [employees]);

  const bucketCounts = React.useMemo(() => {
    const counts = { vendors: 0, contractors: 0, staff: 0, staff_advance: 0 };
    vendorList.forEach(p => {
      counts[classifyPartyBucket(p, employees || [], employeeById)] += 1;
    });
    return counts;
  }, [vendorList, employees, employeeById]);

  const findMatchingEmployeeForParty = React.useCallback(
    (p: Party): Employee | undefined => findMatchingStaffForParty(p, employees || [], employeeById),
    [employeeById, employees]
  );

  React.useEffect(() => {
    if (vendorTypeFilter !== 'staff' && vendorTypeFilter !== 'staff_advance' && selectedStaffFilterId !== 'all') {
      setSelectedStaffFilterId('all');
    }
  }, [vendorTypeFilter, selectedStaffFilterId]);

  const handleLinkPartyToStaff = async (party: Party, employeeId: string) => {
    const emp = employeeById.get(employeeId);
    if (!emp) return;
    setLinkingPartyId(party.id);
    try {
      const staffCode = emp.biometricId || (emp.srNo !== undefined ? String(emp.srNo) : emp.id);
      await updateParty(party.id, party.userId, {
        linkedEmployeeId: emp.id,
        linkedStaffId: staffCode,
        category: classifyPartyBucket(party, employees || [], employeeById) === 'staff_advance' ? 'Staff Advance' : party.category,
      });
      toast({
        title: 'Linked to Staff ID',
        description: `${party.name} linked to ${emp.name} (Staff ID: ${staffCode}).`,
      });
    } catch (e: unknown) {
      toast({
        variant: 'destructive',
        title: 'Link Failed',
        description: (e instanceof Error ? e.message : String(e)) || 'Could not link staff ID.',
      });
    } finally {
      setLinkingPartyId(null);
    }
  };

  const handleAutoLinkStaffAdvances = async () => {
    setIsAutoLinking(true);
    let linkedCount = 0;
    try {
      for (const p of vendorList) {
        const bkt = classifyPartyBucket(p, employees || [], employeeById);
        if (bkt !== 'staff_advance' && bkt !== 'staff') continue;
        if (p.linkedEmployeeId) continue;
        const match = findMatchingEmployeeForParty(p);
        if (match) {
          const staffCode = match.biometricId || (match.srNo !== undefined ? String(match.srNo) : match.id);
          await updateParty(p.id, p.userId, {
            linkedEmployeeId: match.id,
            linkedStaffId: staffCode,
            category: bkt === 'staff_advance' ? 'Staff Advance' : (p.category || 'Staff'),
          });
          linkedCount++;
        }
      }
      toast({
        title: linkedCount > 0 ? `Auto-Linked ${linkedCount} Staff Advance Accounts` : 'No New Staff Matches Found',
        description: linkedCount > 0
          ? 'Matching Staff Advance accounts are now linked to their Staff IDs.'
          : 'You can manually select a Staff ID on any Staff Advance card below.',
      });
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Auto-Link Failed', description: (e instanceof Error ? e.message : String(e)) || 'Error linking records.' });
    } finally {
      setIsAutoLinking(false);
    }
  };

  const handleChangePartyTabCategory = async (party: Party, nextBucket: PartyBucket) => {
    const meta = PARTY_BUCKET_META[nextBucket];
    if (!meta) return;
    setUpdatingCategoryId(party.id);
    try {
      await updateParty(party.id, party.userId, {
        tabCategory: nextBucket,
        type: meta.partyType,
        category: meta.categoryName,
      });
      toast({
        title: 'Tab Category Updated',
        description: `"${party.name}" will now appear under the ${meta.label} tab.`,
      });
    } catch (e: unknown) {
      toast({
        variant: 'destructive',
        title: 'Category Update Failed',
        description: (e instanceof Error ? e.message : String(e)) || 'Could not update party category.',
      });
    } finally {
      setUpdatingCategoryId(null);
    }
  };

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
      const bucket = classifyPartyBucket(v, employees || [], employeeById);
      const matchedEmp = findMatchingEmployeeForParty(v);
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch = !q || (
        v.name.toLowerCase().includes(q) ||
        (v.phoneNumber && v.phoneNumber.toLowerCase().includes(q)) ||
        (v.email && v.email.toLowerCase().includes(q)) ||
        (v.address && v.address.toLowerCase().includes(q)) ||
        v.type.toLowerCase().includes(q) ||
        (matchedEmp && (
          matchedEmp.name.toLowerCase().includes(q) ||
          (matchedEmp.designation && matchedEmp.designation.toLowerCase().includes(q)) ||
          (matchedEmp.biometricId && String(matchedEmp.biometricId).toLowerCase().includes(q)) ||
          (matchedEmp.srNo !== undefined && String(matchedEmp.srNo).includes(q))
        ))
      );

      if (!matchesSearch) return false;

      if (vendorTypeFilter === 'vendors') {
        return bucket === 'vendors';
      }
      if (vendorTypeFilter === 'contractors') {
        return bucket === 'contractors';
      }
      if (vendorTypeFilter === 'staff') {
        if (bucket !== 'staff') return false;
        if (selectedStaffFilterId !== 'all' && matchedEmp?.id !== selectedStaffFilterId) return false;
        return true;
      }
      if (vendorTypeFilter === 'staff_advance') {
        if (bucket !== 'staff_advance') return false;
        if (selectedStaffFilterId !== 'all' && matchedEmp?.id !== selectedStaffFilterId) return false;
        return true;
      }
      if (vendorTypeFilter === 'with_purchases') {
        const s = vendorStats[v.id];
        return (s?.totalSpend > 0 || s?.poCount > 0);
      }

      return true;
    });
  }, [vendorList, employees, employeeById, findMatchingEmployeeForParty, searchQuery, vendorTypeFilter, selectedStaffFilterId, vendorStats]);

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
    } catch (e: unknown) {
      toast({
        variant: 'destructive',
        title: 'Delete Failed',
        description: (e instanceof Error ? e.message : String(e)) || 'Could not delete vendor.',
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
            {bucketCounts.vendors}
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
          <div className="flex flex-wrap items-center gap-1 bg-slate-100/80 dark:bg-slate-800/80 p-1 rounded-xl">
            <button
              onClick={() => setVendorTypeFilter('all')}
              className={`h-7 px-2.5 rounded-lg text-xs font-bold transition-all ${
                vendorTypeFilter === 'all'
                  ? 'bg-white dark:bg-slate-900 text-primary shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              All ({vendorList.length})
            </button>
            <button
              onClick={() => setVendorTypeFilter('vendors')}
              className={`h-7 px-2.5 rounded-lg text-xs font-bold transition-all ${
                vendorTypeFilter === 'vendors'
                  ? 'bg-white dark:bg-slate-900 text-primary shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Vendors ({bucketCounts.vendors})
            </button>
            <button
              onClick={() => setVendorTypeFilter('contractors')}
              className={`h-7 px-2.5 rounded-lg text-xs font-bold transition-all ${
                vendorTypeFilter === 'contractors'
                  ? 'bg-white dark:bg-slate-900 text-amber-700 shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Contractors ({bucketCounts.contractors})
            </button>
            <button
              onClick={() => setVendorTypeFilter('staff')}
              className={`h-7 px-2.5 rounded-lg text-xs font-bold transition-all ${
                vendorTypeFilter === 'staff'
                  ? 'bg-white dark:bg-slate-900 text-indigo-700 shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Staff ({bucketCounts.staff})
            </button>
            <button
              onClick={() => setVendorTypeFilter('staff_advance')}
              className={`h-7 px-2.5 rounded-lg text-xs font-bold transition-all ${
                vendorTypeFilter === 'staff_advance'
                  ? 'bg-white dark:bg-slate-900 text-emerald-700 shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Staff Advance ({bucketCounts.staff_advance})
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

          {(vendorTypeFilter === 'staff' || vendorTypeFilter === 'staff_advance') && (
            <Select value={selectedStaffFilterId} onValueChange={setSelectedStaffFilterId}>
              <SelectTrigger className="h-9 w-48 rounded-xl text-xs font-bold bg-indigo-50/70 border-indigo-200">
                <SelectValue placeholder="Filter by Staff Name..." />
              </SelectTrigger>
              <SelectContent className="max-h-64">
                <SelectItem value="all" className="text-xs font-bold">All Matched Staff</SelectItem>
                {(employees || []).map((emp) => (
                  <SelectItem key={emp.id} value={emp.id} className="text-xs">
                    {emp.name} {emp.designation ? `(${emp.designation})` : ''}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          {(vendorTypeFilter === 'staff_advance' || vendorTypeFilter === 'staff') && (bucketCounts.staff_advance + bucketCounts.staff) > 0 && canManageVendors && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isAutoLinking}
              onClick={handleAutoLinkStaffAdvances}
              className="h-9 rounded-xl font-bold text-xs border-emerald-300 text-emerald-800 bg-emerald-50 hover:bg-emerald-100 gap-1.5"
            >
              <Link2 className="h-3.5 w-3.5 text-emerald-600" />
              {isAutoLinking ? 'Linking...' : 'Auto-Link Staff IDs'}
            </Button>
          )}

          {canOnboardVendors && (
            <AddPartyDialog
              preselectedType="Vendor"
              allowedTypes={['Vendor', 'Contractor', 'Staff', 'Department', 'School', 'College']}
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
            const bucket = classifyPartyBucket(vendor, employees || [], employeeById);
            const linkedEmployee = vendor.linkedEmployeeId ? employeeById.get(vendor.linkedEmployeeId) : undefined;
            const suggestedEmployee = !linkedEmployee && (bucket === 'staff_advance' || bucket === 'staff')
              ? findMatchingEmployeeForParty(vendor)
              : undefined;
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
                          {bucket === 'staff_advance' ? 'STAFF ADVANCE' : bucket === 'contractors' ? 'CONTRACTOR' : bucket === 'staff' ? 'STAFF' : vendor.type}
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

                  {/* Staff Advance / Staff ID Linkage */}
                  {(bucket === 'staff_advance' || bucket === 'staff') && (
                    <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/60 dark:bg-emerald-950/20 dark:border-emerald-800/50 p-2.5 space-y-2">
                      <div className="flex items-center justify-between text-[10px] font-bold">
                        <span className="flex items-center gap-1 text-emerald-800 dark:text-emerald-300 uppercase tracking-wider">
                          <Link2 className="h-3 w-3" />
                          Staff ID Link
                        </span>
                        {linkedEmployee ? (
                          <Badge className="bg-emerald-600 text-white text-[9px] font-black border-none gap-1">
                            <CheckCircle2 className="h-2.5 w-2.5" />
                            ID: {vendor.linkedStaffId || linkedEmployee.biometricId || linkedEmployee.srNo || linkedEmployee.id}
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-[9px] font-bold border-amber-300 text-amber-800 bg-amber-50">
                            Unlinked
                          </Badge>
                        )}
                      </div>
                      {linkedEmployee ? (
                        <p className="text-[11px] font-bold text-slate-800 dark:text-slate-200 truncate">
                          {linkedEmployee.name} · {linkedEmployee.designation || 'Staff'}
                        </p>
                      ) : suggestedEmployee ? (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] text-slate-600 dark:text-slate-300 truncate">
                            Suggested: <strong>{suggestedEmployee.name}</strong>
                          </span>
                          <Button
                            type="button"
                            size="sm"
                            disabled={linkingPartyId === vendor.id}
                            onClick={() => handleLinkPartyToStaff(vendor, suggestedEmployee.id)}
                            className="h-6 px-2 text-[10px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg shrink-0"
                          >
                            Link Match
                          </Button>
                        </div>
                      ) : null}
                      {canManageVendors && (
                        <Select
                          value={vendor.linkedEmployeeId || ''}
                          onValueChange={(empId) => handleLinkPartyToStaff(vendor, empId)}
                          disabled={linkingPartyId === vendor.id}
                        >
                          <SelectTrigger className="h-7 text-[11px] font-semibold bg-white dark:bg-slate-900 rounded-lg border-emerald-200">
                            <SelectValue placeholder="Link with Staff ID..." />
                          </SelectTrigger>
                          <SelectContent className="max-h-60">
                            {(employees || []).map((emp) => (
                              <SelectItem key={emp.id} value={emp.id} className="text-xs">
                                {emp.name} (ID: {emp.biometricId || emp.srNo || emp.id.slice(0, 6)})
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    </div>
                  )}

                  {/* Quick Tab Category Switcher */}
                  {canManageVendors && (
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 dark:border-slate-700/80 bg-slate-50/80 dark:bg-slate-800/40 px-2.5 py-1.5">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Tab Category
                      </span>
                      <Select
                        value={bucket}
                        disabled={updatingCategoryId === vendor.id}
                        onValueChange={(val) => handleChangePartyTabCategory(vendor, val as PartyBucket)}
                      >
                        <SelectTrigger className="h-7 w-36 text-[11px] font-bold bg-white dark:bg-slate-900 rounded-lg border-slate-200">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="vendors" className="text-xs font-semibold">Vendors</SelectItem>
                          <SelectItem value="contractors" className="text-xs font-semibold">Contractors</SelectItem>
                          <SelectItem value="staff" className="text-xs font-semibold">Staff</SelectItem>
                          <SelectItem value="staff_advance" className="text-xs font-semibold">Staff Advance</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  )}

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
