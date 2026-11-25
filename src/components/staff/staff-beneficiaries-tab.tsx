'use client';

import * as React from 'react';
import Link from 'next/link';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
} from '@/components/ui/alert-dialog';
import {
  UserCheck,
  Users,
  HandCoins,
  Receipt,
  Wallet,
  Search,
  PlusCircle,
  Phone,
  Mail,
  MapPin,
  Trash2,
  FileSpreadsheet,
  Briefcase,
} from 'lucide-react';
import { hasPermission } from '@/lib/permission-presets';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

interface StaffBeneficiariesTabProps {
  branchId?: string;
}

export function StaffBeneficiariesTab({ branchId }: StaffBeneficiariesTabProps) {
  const {
    parties = [],
    employees = [],
    advances = [],
    expenses = [],
    deleteParty,
    currentUserRole,
    currentUserProfile,
  } = useData();
  const { toast } = useToast();

  const [searchQuery, setSearchQuery] = React.useState('');
  const [activityFilter, setActivityFilter] = React.useState<'all' | 'with_advances' | 'with_expenses'>('all');

  const canManageBeneficiaries =
    hasPermission('canManageParties', currentUserRole, currentUserProfile?.assignedDuties) ||
    hasPermission('canManageEmployees', currentUserRole, currentUserProfile?.assignedDuties) ||
    hasPermission('canManageAdvances', currentUserRole, currentUserProfile?.assignedDuties);

  // Exclusively filter Staff beneficiaries (previously mixed into Vendors)
  const staffBeneficiaries = React.useMemo(() => {
    return (parties || []).filter((p) => {
      if (p.type !== 'Staff') return false;
      if (branchId && branchId !== 'ALL' && p.branchId && p.branchId !== branchId) {
        return false;
      }
      return true;
    });
  }, [parties, branchId]);

  // Lookup matching HR employee profile by name/email/phone for richer staff context
  const employeeLookup = React.useMemo(() => {
    return (staffIdOrParty: typeof staffBeneficiaries[number]) => {
      const pName = String(staffIdOrParty.name || '').trim().toLowerCase();
      const pEmail = String(staffIdOrParty.email || '').trim().toLowerCase();
      const pPhone = String(staffIdOrParty.phoneNumber || '').trim();
      return (employees || []).find(
        (e) =>
          (pEmail && e.email && e.email.trim().toLowerCase() === pEmail) ||
          (pPhone && e.phoneNumber && e.phoneNumber.trim() === pPhone) ||
          (pName && e.name && e.name.trim().toLowerCase() === pName)
      );
    };
  }, [employees]);

  // Compute Advance and Expense totals per Staff Beneficiary
  const beneficiaryStats = React.useMemo(() => {
    const stats: Record<
      string,
      { totalAdvances: number; advanceCount: number; totalExpenses: number; expenseCount: number }
    > = {};

    staffBeneficiaries.forEach((s) => {
      stats[s.id] = { totalAdvances: 0, advanceCount: 0, totalExpenses: 0, expenseCount: 0 };
    });

    (advances || []).forEach((adv) => {
      const targetId = adv.partyId;
      if (targetId && stats[targetId]) {
        stats[targetId].totalAdvances += Number(adv.amount || 0);
        stats[targetId].advanceCount += 1;
      }
    });

    (expenses || []).forEach((exp) => {
      if (exp.partyId && stats[exp.partyId]) {
        stats[exp.partyId].totalExpenses += Number(exp.amount || 0);
        stats[exp.partyId].expenseCount += 1;
      }
    });

    return stats;
  }, [staffBeneficiaries, advances, expenses]);

  const filteredBeneficiaries = React.useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return staffBeneficiaries.filter((b) => {
      const emp = employeeLookup(b);
      const matchesSearch =
        !q ||
        b.name.toLowerCase().includes(q) ||
        (b.phoneNumber && b.phoneNumber.toLowerCase().includes(q)) ||
        (b.email && b.email.toLowerCase().includes(q)) ||
        (b.address && b.address.toLowerCase().includes(q)) ||
        (emp?.designation && emp.designation.toLowerCase().includes(q));

      if (!matchesSearch) return false;
      const st = beneficiaryStats[b.id];
      if (activityFilter === 'with_advances') return (st?.advanceCount || 0) > 0;
      if (activityFilter === 'with_expenses') return (st?.expenseCount || 0) > 0;
      return true;
    });
  }, [staffBeneficiaries, searchQuery, activityFilter, beneficiaryStats, employeeLookup]);

  const totals = React.useMemo(() => {
    let totalAdvances = 0;
    let totalExpenses = 0;
    let withAdvancesCount = 0;
    Object.values(beneficiaryStats).forEach((s) => {
      totalAdvances += s.totalAdvances;
      totalExpenses += s.totalExpenses;
      if (s.advanceCount > 0) withAdvancesCount += 1;
    });
    return { totalAdvances, totalExpenses, withAdvancesCount };
  }, [beneficiaryStats]);

  const handleDeleteBeneficiary = async (partyId: string, userId: string) => {
    try {
      await deleteParty(partyId, userId);
      toast({
        title: 'Staff Beneficiary Deleted',
        description: 'The staff beneficiary record was removed successfully.',
      });
    } catch (e: any) {
      toast({
        variant: 'destructive',
        title: 'Delete Failed',
        description: e?.message || 'Could not remove staff beneficiary.',
      });
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* KPI Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="rounded-2xl border bg-white/80 dark:bg-slate-900/80 shadow-sm p-4">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
              Staff Beneficiaries
            </span>
            <div className="h-8 w-8 rounded-xl bg-indigo-500/10 text-indigo-600 flex items-center justify-center">
              <Users className="h-4 w-4" />
            </div>
          </div>
          <div className="text-2xl font-black tracking-tight mt-2 text-foreground">
            {staffBeneficiaries.length}
          </div>
          <p className="text-[11px] font-bold text-muted-foreground mt-0.5">
            Registered staff payees &amp; advance holders
          </p>
        </Card>

        <Card className="rounded-2xl border bg-white/80 dark:bg-slate-900/80 shadow-sm p-4">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              Active Advance Holders
            </span>
            <div className="h-8 w-8 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
              <UserCheck className="h-4 w-4" />
            </div>
          </div>
          <div className="text-2xl font-black tracking-tight mt-2 text-emerald-700 dark:text-emerald-400">
            {totals.withAdvancesCount}
          </div>
          <p className="text-[11px] font-bold text-emerald-600/80 mt-0.5">
            Staff with issued imprest / advances
          </p>
        </Card>

        <Card className="rounded-2xl border bg-white/80 dark:bg-slate-900/80 shadow-sm p-4">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-400">
              Total Staff Advances
            </span>
            <div className="h-8 w-8 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center">
              <HandCoins className="h-4 w-4" />
            </div>
          </div>
          <div className="text-2xl font-black tracking-tight mt-2 text-amber-700 dark:text-amber-400">
            {currencyFormatter.format(totals.totalAdvances)}
          </div>
          <p className="text-[11px] font-bold text-amber-600/80 mt-0.5">
            Cumulative imprest / advance amount
          </p>
        </Card>

        <Card className="rounded-2xl border bg-white/80 dark:bg-slate-900/80 shadow-sm p-4">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
              Staff Reimbursements
            </span>
            <div className="h-8 w-8 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
              <Wallet className="h-4 w-4" />
            </div>
          </div>
          <div className="text-2xl font-black tracking-tight mt-2 text-foreground">
            {currencyFormatter.format(totals.totalExpenses)}
          </div>
          <p className="text-[11px] font-bold text-muted-foreground mt-0.5">
            Direct vouchers &amp; expense settlements
          </p>
        </Card>
      </div>

      {/* Filter & Add Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white/80 dark:bg-slate-900/80 p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="Search staff beneficiary by name, designation, phone, email..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 h-9 rounded-xl bg-slate-100/80 dark:bg-slate-800/80 border-none font-bold text-xs"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 bg-slate-100/80 dark:bg-slate-800/80 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setActivityFilter('all')}
              className={`h-7 px-2.5 rounded-lg text-xs font-bold transition-all ${
                activityFilter === 'all'
                  ? 'bg-white dark:bg-slate-900 text-primary shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              All Staff ({staffBeneficiaries.length})
            </button>
            <button
              type="button"
              onClick={() => setActivityFilter('with_advances')}
              className={`h-7 px-2.5 rounded-lg text-xs font-bold transition-all ${
                activityFilter === 'with_advances'
                  ? 'bg-white dark:bg-slate-900 text-primary shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              With Advances ({totals.withAdvancesCount})
            </button>
            <button
              type="button"
              onClick={() => setActivityFilter('with_expenses')}
              className={`h-7 px-2.5 rounded-lg text-xs font-bold transition-all ${
                activityFilter === 'with_expenses'
                  ? 'bg-white dark:bg-slate-900 text-primary shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              With Expenses ({Object.values(beneficiaryStats).filter((s) => s.expenseCount > 0).length})
            </button>
          </div>

          {canManageBeneficiaries && (
            <AddPartyDialog
              preselectedType="Staff"
              allowedTypes={['Staff']}
              trigger={
                <Button
                  size="sm"
                  className="h-9 rounded-xl font-black text-xs uppercase tracking-wider bg-indigo-600 hover:bg-indigo-700 text-white gap-1.5 shadow-sm"
                >
                  <PlusCircle className="h-3.5 w-3.5" />
                  <span>Add Staff Beneficiary</span>
                </Button>
              }
            />
          )}
        </div>
      </div>

      {/* Staff Beneficiary Cards */}
      {filteredBeneficiaries.length === 0 ? (
        <div className="text-center py-16 border-2 border-dashed rounded-3xl space-y-3 bg-muted/10">
          <UserCheck className="h-12 w-12 text-muted-foreground/40 mx-auto" />
          <div className="space-y-1">
            <h4 className="text-sm font-black uppercase text-foreground">No Matching Staff Beneficiaries</h4>
            <p className="text-xs text-muted-foreground max-w-md mx-auto">
              Staff advance recipients and expense beneficiaries appear here instead of Vendors &amp; Suppliers.
            </p>
          </div>
          {canManageBeneficiaries && (
            <AddPartyDialog
              preselectedType="Staff"
              allowedTypes={['Staff']}
              trigger={
                <Button variant="outline" size="sm" className="rounded-xl font-bold text-xs gap-1.5 mt-2">
                  <PlusCircle className="h-3.5 w-3.5" />
                  <span>Add Staff Beneficiary</span>
                </Button>
              }
            />
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredBeneficiaries.map((beneficiary) => {
            const st = beneficiaryStats[beneficiary.id] || {
              totalAdvances: 0,
              advanceCount: 0,
              totalExpenses: 0,
              expenseCount: 0,
            };
            const matchedEmp = employeeLookup(beneficiary);

            return (
              <Card
                key={beneficiary.id}
                className="group rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 hover:shadow-xl transition-all duration-300 flex flex-col justify-between overflow-hidden"
              >
                <CardHeader className="p-5 pb-3 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-11 w-11 rounded-2xl bg-indigo-500/10 text-indigo-700 font-black text-lg flex items-center justify-center shadow-inner uppercase shrink-0">
                        {String(beneficiary.name || '').trim().charAt(0) || 'S'}
                      </div>
                      <div className="min-w-0">
                        <CardTitle className="text-base font-black tracking-tight text-foreground line-clamp-1 group-hover:text-indigo-600 transition-colors">
                          {beneficiary.name}
                        </CardTitle>
                        <div className="flex flex-wrap items-center gap-1 mt-0.5">
                          <Badge className="text-[9px] font-black uppercase px-2 py-0.2 bg-indigo-100 text-indigo-800 border-indigo-200">
                            Staff Beneficiary
                          </Badge>
                          {matchedEmp?.designation && (
                            <Badge variant="outline" className="text-[9px] font-bold px-1.5 py-0.2">
                              <Briefcase className="h-2.5 w-2.5 mr-1" />
                              {matchedEmp.designation}
                            </Badge>
                          )}
                        </div>
                      </div>
                    </div>

                    {canManageBeneficiaries && (
                      <div className="flex items-center gap-1 shrink-0">
                        <EditPartyDialog party={beneficiary} />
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
                              <AlertDialogTitle className="text-lg font-black">Delete Staff Beneficiary?</AlertDialogTitle>
                              <AlertDialogDescription className="text-xs font-medium">
                                This will remove &quot;{beneficiary.name}&quot; from the staff beneficiary registry.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel className="rounded-xl font-bold">Cancel</AlertDialogCancel>
                              <AlertDialogAction
                                onClick={() => handleDeleteBeneficiary(beneficiary.id, beneficiary.userId)}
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

                  <div className="space-y-1.5 text-xs text-muted-foreground pt-1">
                    {(beneficiary.phoneNumber || matchedEmp?.phoneNumber) && (
                      <div className="flex items-center gap-2">
                        <Phone className="h-3.5 w-3.5 text-indigo-600 shrink-0" />
                        <span className="font-bold text-foreground font-mono">
                          {beneficiary.phoneNumber || matchedEmp?.phoneNumber}
                        </span>
                      </div>
                    )}
                    {(beneficiary.email || matchedEmp?.email) && (
                      <div className="flex items-center gap-2">
                        <Mail className="h-3.5 w-3.5 text-indigo-600 shrink-0" />
                        <span className="font-medium truncate">{beneficiary.email || matchedEmp?.email}</span>
                      </div>
                    )}
                    {beneficiary.address && (
                      <div className="flex items-center gap-2">
                        <MapPin className="h-3.5 w-3.5 text-indigo-600 shrink-0" />
                        <span className="font-medium line-clamp-1">{beneficiary.address}</span>
                      </div>
                    )}
                  </div>
                </CardHeader>

                <CardContent className="p-5 pt-0 space-y-3">
                  <div className="bg-slate-100/70 dark:bg-slate-800/60 p-3 rounded-2xl text-[11px] space-y-1 border border-slate-200/50 dark:border-slate-700/50">
                    <div className="flex justify-between items-center">
                      <span className="text-muted-foreground font-medium">Advances Issued ({st.advanceCount}):</span>
                      <span className="font-black text-amber-700 font-mono">
                        {currencyFormatter.format(st.totalAdvances)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-muted-foreground font-medium">Direct Expenses ({st.expenseCount}):</span>
                      <span className="font-bold text-foreground font-mono">
                        {currencyFormatter.format(st.totalExpenses)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <Button
                      variant="outline"
                      size="sm"
                      className="flex-1 h-8 rounded-xl font-bold text-xs gap-1.5 border-slate-200 dark:border-slate-700 hover:bg-muted"
                      asChild
                    >
                      <Link href={`/dashboard/reports/ledger?partyId=${beneficiary.id}`}>
                        <FileSpreadsheet className="h-3.5 w-3.5 text-indigo-600" />
                        <span>Staff Beneficiary Ledger</span>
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
