'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { useFirestore } from '@/firebase/provider';
import { useData } from '@/context/data-context';
import { useRouter } from 'next/navigation';
import { useToast } from '@/hooks/use-toast';
import { UserProfile } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import { Building2, Search, ShieldCheck, Lock, Unlock, Eye, Sliders, AlertTriangle, Users, Landmark, DollarSign, CheckCircle2, ShieldAlert, ToggleLeft, ToggleRight } from 'lucide-react';

export interface BranchPolicy {
  branchId: string;
  maxCashInHand: number;
  dailyDisbursementLimit: number;
  allowOverdraft: boolean;
  auditLock: boolean;
  notes?: string;
  updatedAt?: string;
}

export function BranchOverlordManager() {
  const db = useFirestore();
  const { toast } = useToast();
  const router = useRouter();
  const { allUsers, safeNonAdminUsers, setSelectedUserIdForAdmin, selectedUserIdForAdmin, userPermissionOverrides, setUserPermissionOverride } = useData();

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended'>('all');
  const [selectedBranchForPolicy, setSelectedBranchForPolicy] = useState<UserProfile | null>(null);
  const [branchPolicies, setBranchPolicies] = useState<Record<string, BranchPolicy>>({});
  const [policyForm, setPolicyForm] = useState<BranchPolicy>({
    branchId: '',
    maxCashInHand: 200000,
    dailyDisbursementLimit: 100000,
    allowOverdraft: false,
    auditLock: false,
  });
  const [isUpdating, setIsUpdating] = useState(false);

  // Filter branch users
  const branches = useMemo(() => {
    return allUsers.filter((u) => u.role === 'branch');
  }, [allUsers]);

  // Load policies from Firestore
  useEffect(() => {
    if (!db) return;
    getDoc(doc(db, 'system_settings', 'branch_policies'))
      .then((snap) => {
        if (snap.exists()) {
          setBranchPolicies(snap.data() as Record<string, BranchPolicy>);
        }
      })
      .catch((err) => console.warn('[BranchOverlordManager] Error loading policies:', err));
  }, [db]);

  const filteredBranches = useMemo(() => {
    return branches.filter((b) => {
      const matchesSearch =
        !searchTerm ||
        (b.displayName && b.displayName.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (b.branchName && b.branchName.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (b.email && b.email.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (b.branchId && b.branchId.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (b.uid && b.uid.toLowerCase().includes(searchTerm.toLowerCase()));

      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'active' && b.status !== 'suspended') ||
        (statusFilter === 'suspended' && b.status === 'suspended');

      return matchesSearch && matchesStatus;
    });
  }, [branches, searchTerm, statusFilter]);

  const handleToggleBranchStatus = async (branch: UserProfile) => {
    if (!db) return;
    const isCurrentlySuspended = branch.status === 'suspended';
    const newStatus = isCurrentlySuspended ? 'active' : 'suspended';

    setIsUpdating(true);
    try {
      await updateDoc(doc(db, 'users', branch.uid), {
        status: newStatus,
        suspendedAt: newStatus === 'suspended' ? new Date().toISOString() : null,
        suspendedBy: newStatus === 'suspended' ? 'Root Super Admin' : null,
      });

      toast({
        title: isCurrentlySuspended ? 'Branch Restored to Active' : 'Branch Frozen',
        description: `${branch.displayName || branch.branchName || 'Branch'} is now ${newStatus.toUpperCase()}.`,
      });
    } catch (err: any) {
      toast({
        title: 'Status Update Failed',
        description: err.message || 'Could not update branch status.',
        variant: 'destructive',
      });
    } finally {
      setIsUpdating(false);
    }
  };

  const handleOpenPolicyDialog = (branch: UserProfile) => {
    const existing = branchPolicies[branch.branchId || branch.uid] || {
      branchId: branch.branchId || branch.uid,
      maxCashInHand: 200000,
      dailyDisbursementLimit: 100000,
      allowOverdraft: false,
      auditLock: false,
    };
    setSelectedBranchForPolicy(branch);
    setPolicyForm(existing);
  };

  const handleSavePolicy = async () => {
    if (!db || !selectedBranchForPolicy) return;
    setIsUpdating(true);
    try {
      const bKey = selectedBranchForPolicy.branchId || selectedBranchForPolicy.uid;
      const updated = {
        ...branchPolicies,
        [bKey]: {
          ...policyForm,
          branchId: bKey,
          updatedAt: new Date().toISOString(),
        },
      };

      await setDoc(doc(db, 'system_settings', 'branch_policies'), updated, { merge: true });
      setBranchPolicies(updated);

      toast({
        title: 'Branch Financial Policy Saved',
        description: `Thresholds and limits for ${selectedBranchForPolicy.displayName || 'branch'} have been enforced.`,
      });
      setSelectedBranchForPolicy(null);
    } catch (err: any) {
      toast({
        title: 'Failed to Save Policy',
        description: err.message || 'Error updating policy.',
        variant: 'destructive',
      });
    } finally {
      setIsUpdating(false);
    }
  };

  const handleImpersonateBranch = (branch: UserProfile) => {
    setSelectedUserIdForAdmin(branch.uid);
    toast({
      title: 'Branch Scope Active',
      description: `Now inspecting records filtered exclusively to ${branch.displayName || branch.branchName || 'Branch'}. Redirecting to dashboard...`,
    });
    router.push('/dashboard');
  };

  const handleClearScope = () => {
    setSelectedUserIdForAdmin(null);
    toast({
      title: 'Global Scope Restored',
      description: 'Viewing all institutional records across all branches.',
    });
  };

  return (
    <div className="space-y-6">
      {/* Top Banner & Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="bg-slate-900/60 border-slate-800 text-slate-100">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-black uppercase text-slate-400 tracking-wider">Total Branch Nodes</p>
              <h3 className="text-2xl font-black text-white mt-1">{branches.length}</h3>
            </div>
            <div className="p-3 bg-amber-500/10 rounded-xl text-amber-400">
              <Building2 className="h-6 w-6" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-slate-900/60 border-slate-800 text-slate-100">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-black uppercase text-slate-400 tracking-wider">Operational Branches</p>
              <h3 className="text-2xl font-black text-emerald-400 mt-1">
                {branches.filter((b) => b.status !== 'suspended').length}
              </h3>
            </div>
            <div className="p-3 bg-emerald-500/10 rounded-xl text-emerald-400">
              <CheckCircle2 className="h-6 w-6" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-slate-900/60 border-slate-800 text-slate-100">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-black uppercase text-slate-400 tracking-wider">Locked / Frozen Branches</p>
              <h3 className="text-2xl font-black text-red-400 mt-1">
                {branches.filter((b) => b.status === 'suspended').length}
              </h3>
            </div>
            <div className="p-3 bg-red-500/10 rounded-xl text-red-400">
              <ShieldAlert className="h-6 w-6" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-slate-900/60 border-slate-800 text-slate-100">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-black uppercase text-slate-400 tracking-wider">Active Scope Focus</p>
              <h3 className="text-xs font-black text-cyan-400 mt-1 truncate max-w-[150px]">
                {selectedUserIdForAdmin
                  ? branches.find((b) => b.uid === selectedUserIdForAdmin)?.displayName || 'Single Branch Scope'
                  : 'Organization-Wide (All)'}
              </h3>
            </div>
            {selectedUserIdForAdmin ? (
              <Button
                variant="outline"
                size="sm"
                onClick={handleClearScope}
                className="h-8 text-[10px] font-black uppercase bg-cyan-950 border-cyan-800 text-cyan-200"
              >
                Reset Scope
              </Button>
            ) : (
              <div className="p-3 bg-cyan-500/10 rounded-xl text-cyan-400">
                <Eye className="h-6 w-6" />
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-slate-900/40 p-4 rounded-2xl border border-slate-800">
        <div className="relative w-full sm:w-80">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
          <Input
            placeholder="Search branches by name, ID, manager..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-9 bg-slate-950/80 border-slate-800 text-xs text-slate-200"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Button
            variant={statusFilter === 'all' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setStatusFilter('all')}
            className="text-xs font-bold"
          >
            All ({branches.length})
          </Button>
          <Button
            variant={statusFilter === 'active' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setStatusFilter('active')}
            className="text-xs font-bold text-emerald-400"
          >
            Active ({branches.filter((b) => b.status !== 'suspended').length})
          </Button>
          <Button
            variant={statusFilter === 'suspended' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setStatusFilter('suspended')}
            className="text-xs font-bold text-red-400"
          >
            Frozen ({branches.filter((b) => b.status === 'suspended').length})
          </Button>
        </div>
      </div>

      {/* Branches Matrix */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredBranches.map((branch) => {
          const bKey = branch.branchId || branch.uid;
          const policy = branchPolicies[bKey];
          const isCurrentScope = selectedUserIdForAdmin === branch.uid;
          const isSuspended = branch.status === 'suspended';

          // Count users belonging to this branch
          const staffCount = allUsers.filter(
            (u) => (u.branchId && u.branchId === branch.branchId) || u.adminId === branch.uid
          ).length;

          return (
            <Card
              key={branch.uid}
              className={`bg-slate-900/60 border transition-all duration-300 ${
                isCurrentScope
                  ? 'border-cyan-500 shadow-xl shadow-cyan-950/30'
                  : isSuspended
                  ? 'border-red-900/60 opacity-80'
                  : 'border-slate-800 hover:border-slate-700'
              }`}
            >
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="text-sm font-black text-white tracking-wide truncate max-w-[200px]">
                        {branch.displayName || branch.branchName || 'Unnamed Branch'}
                      </h4>
                      {isCurrentScope && (
                        <Badge className="bg-cyan-500 text-slate-950 font-black text-[9px] uppercase">
                          ACTIVE FOCUS
                        </Badge>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400 truncate mt-0.5">{branch.email}</p>
                  </div>

                  <Badge
                    variant="outline"
                    className={`text-[9px] uppercase font-black px-2 py-0.5 ${
                      isSuspended
                        ? 'bg-red-950 text-red-400 border-red-800'
                        : 'bg-emerald-950 text-emerald-400 border-emerald-800'
                    }`}
                  >
                    {isSuspended ? 'FROZEN' : 'ACTIVE'}
                  </Badge>
                </div>
              </CardHeader>

              <CardContent className="space-y-4 pt-0">
                <div className="grid grid-cols-2 gap-2 p-2.5 rounded-xl bg-slate-950/60 border border-slate-850 text-xs">
                  <div>
                    <span className="text-[10px] text-slate-400 block uppercase">Branch ID</span>
                    <span className="font-mono text-slate-200 font-bold text-[11px] truncate block">
                      {branch.branchId || branch.uid.slice(0, 10)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block uppercase">Staff Members</span>
                    <span className="font-bold text-slate-200">{staffCount} users</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block uppercase">Cash Ceiling</span>
                    <span className="font-bold text-amber-400">
                      ₹{((policy?.maxCashInHand || 200000)).toLocaleString()}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block uppercase">Daily Limit</span>
                    <span className="font-bold text-emerald-400">
                      ₹{((policy?.dailyDisbursementLimit || 100000)).toLocaleString()}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-800">
                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleImpersonateBranch(branch)}
                      className={`h-8 px-2.5 text-xs font-bold ${
                        isCurrentScope
                          ? 'bg-cyan-500/20 text-cyan-300'
                          : 'hover:bg-slate-800 text-slate-300 hover:text-white'
                      }`}
                      title="Inspect this branch scope"
                    >
                      <Eye className="h-3.5 w-3.5 mr-1" />
                      Scope
                    </Button>

                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleOpenPolicyDialog(branch)}
                      className="h-8 px-2.5 text-xs font-bold hover:bg-slate-800 text-slate-300 hover:text-white"
                      title="Edit financial policy for this branch"
                    >
                      <Sliders className="h-3.5 w-3.5 mr-1" />
                      Policy
                    </Button>
                  </div>

                  <Button
                    variant={isSuspended ? 'outline' : 'destructive'}
                    size="sm"
                    onClick={() => handleToggleBranchStatus(branch)}
                    disabled={isUpdating}
                    className="h-8 px-2.5 text-xs font-black"
                  >
                    {isSuspended ? (
                      <>
                        <Unlock className="h-3.5 w-3.5 mr-1 text-emerald-400" />
                        Unfreeze
                      </>
                    ) : (
                      <>
                        <Lock className="h-3.5 w-3.5 mr-1" />
                        Freeze
                      </>
                    )}
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        })}

        {filteredBranches.length === 0 && (
          <div className="col-span-full p-12 text-center text-slate-500 bg-slate-900/30 rounded-2xl border border-dashed border-slate-800">
            <Building2 className="h-10 w-10 mx-auto mb-3 opacity-30 text-amber-400" />
            <p className="text-sm font-bold uppercase tracking-wider text-slate-400">No Branch Nodes Found</p>
            <p className="text-xs text-slate-500 mt-1">Try adjusting your search criteria or register a new branch.</p>
          </div>
        )}
      </div>

      {/* Policy Edit Modal */}
      <Dialog open={!!selectedBranchForPolicy} onOpenChange={(open) => !open && setSelectedBranchForPolicy(null)}>
        <DialogContent className="bg-slate-950 border-slate-800 text-slate-100 max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-black uppercase tracking-wider flex items-center gap-2">
              <Sliders className="h-4 w-4 text-amber-400" />
              Branch Financial Quotas & Rules
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-400">
              Configure root limits for {selectedBranchForPolicy?.displayName || selectedBranchForPolicy?.branchName}.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-3">
            <div className="space-y-2">
              <Label className="text-xs font-bold uppercase text-slate-300">Max Cash-in-Hand Threshold (₹)</Label>
              <Input
                type="number"
                value={policyForm.maxCashInHand}
                onChange={(e) => setPolicyForm({ ...policyForm, maxCashInHand: Number(e.target.value) })}
                className="bg-slate-900 border-slate-800 text-white font-mono"
              />
              <p className="text-[10px] text-slate-500">Alert triggers if branch petty cash exceeds this reserve.</p>
            </div>

            <div className="space-y-2">
              <Label className="text-xs font-bold uppercase text-slate-300">Daily Disbursement Ceiling (₹)</Label>
              <Input
                type="number"
                value={policyForm.dailyDisbursementLimit}
                onChange={(e) => setPolicyForm({ ...policyForm, dailyDisbursementLimit: Number(e.target.value) })}
                className="bg-slate-900 border-slate-800 text-white font-mono"
              />
              <p className="text-[10px] text-slate-500">Maximum total outgoing vouchers allowed per business day.</p>
            </div>

            <div className="flex items-center justify-between p-3 rounded-xl bg-slate-900 border border-slate-800">
              <div>
                <span className="text-xs font-bold block text-slate-200">Allow Account Overdraft</span>
                <span className="text-[10px] text-slate-400">Permit vouchers when balance is temporarily negative.</span>
              </div>
              <Switch
                checked={policyForm.allowOverdraft}
                onCheckedChange={(val) => setPolicyForm({ ...policyForm, allowOverdraft: val })}
              />
            </div>

            <div className="flex items-center justify-between p-3 rounded-xl bg-slate-900 border border-slate-800">
              <div>
                <span className="text-xs font-bold block text-slate-200">Strict Audit Lock (Read-Only)</span>
                <span className="text-[10px] text-slate-400">Branch can view records but cannot modify or create.</span>
              </div>
              <Switch
                checked={policyForm.auditLock}
                onCheckedChange={(val) => setPolicyForm({ ...policyForm, auditLock: val })}
              />
            </div>

            {/* ── Per-Branch Feature Access ── */}
            {selectedBranchForPolicy && (() => {
              const bUid = selectedBranchForPolicy.uid;
              const overrides = userPermissionOverrides[bUid] || {};
              const FEATURES = [
                { id: 'salary', label: 'Salary Desk' },
                { id: 'advance', label: 'Advance Hub' },
                { id: 'leave', label: 'Leave Hub' },
                { id: 'procurement', label: 'Procurement Hub' },
                { id: 'inventory', label: 'Store & Stock' },
                { id: 'grant', label: 'Grant Portfolio' },
                { id: 'brs', label: 'BRS Terminal' },
                { id: 'cheque', label: 'Instrument Registry' },
                { id: 'bank', label: 'Bank Registry' },
                { id: 'report', label: 'Audit Reports' },
                { id: 'budget', label: 'Budget Builder' },
                { id: 'fee', label: 'Fee Management' },
                { id: 'communication', label: 'Communication Hub' },
                { id: 'staff_dossiers', label: 'Staff Dossier' },
                { id: 'donations', label: 'Donations & Golak' },
                { id: 'sarai', label: 'Sarai & Yatris' },
                { id: 'fleet', label: 'Fleet & Transport' },
                { id: 'workflows', label: 'Approval Workflows' },
              ];
              return (
                <div className="space-y-2 pt-2 border-t border-slate-800">
                  <p className="text-[10px] font-black uppercase tracking-widest text-amber-400 flex items-center gap-1.5">
                    <ShieldCheck className="h-3 w-3" /> Feature Access Control (Per-Branch Override)
                  </p>
                  <p className="text-[10px] text-slate-500">Toggle individual modules for this branch. Overrides the global role matrix.</p>
                  <div className="grid grid-cols-1 gap-1.5 max-h-48 overflow-y-auto pr-1">
                    {FEATURES.map(f => {
                      const val = overrides[f.id];
                      const isOn = val !== false; // undefined or true = ON
                      return (
                        <div key={f.id} className="flex items-center justify-between py-1.5 px-2 rounded-lg bg-slate-900/80 hover:bg-slate-800/60 transition-colors">
                          <span className="text-[11px] font-bold text-slate-200">{f.label}</span>
                          <Switch
                            checked={isOn}
                            onCheckedChange={async (checked) => {
                              try {
                                await setUserPermissionOverride(bUid, f.id, checked ? null : false);
                                toast({ title: checked ? `${f.label} Enabled` : `${f.label} Disabled`, description: `For ${selectedBranchForPolicy.displayName || 'this branch'}.` });
                              } catch (err: any) {
                                toast({ title: 'Update Failed', description: err.message, variant: 'destructive' });
                              }
                            }}
                            className="scale-75 origin-right"
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}
          </div>

          <DialogFooter>
            <Button variant="ghost" onClick={() => setSelectedBranchForPolicy(null)} className="text-xs">
              Cancel
            </Button>
            <Button
              onClick={handleSavePolicy}
              disabled={isUpdating}
              className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs"
            >
              {isUpdating ? 'Enforcing...' : 'Enforce Policy'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
