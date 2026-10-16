'use client';

import * as React from 'react';
import Link from 'next/link';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  ShieldCheck,
  Wallet,
  Receipt,
  Package,
  Mail,
  Users,
  LayoutGrid,
  Scale,
  CheckCircle2,
  Lock,
  ArrowUpRight,
  Sparkles,
  ChevronDown,
  ChevronUp,
  Settings2,
  ExternalLink,
  Building2,
  Search,
  Filter,
  Check,
  XCircle,
  Briefcase
} from 'lucide-react';
import {
  PREDEFINED_PERMISSION_PRESETS,
  DUTY_CATEGORIES,
  getPresetById,
  detectMatchingPreset,
  getDutySummary
} from '@/lib/permission-presets';

const ICON_MAP: Record<string, React.ElementType> = {
  LayoutGrid,
  Wallet,
  Receipt,
  ShieldCheck,
  Package,
  Mail,
  Users,
  Scale
};

const MODULE_QUICK_LINKS: Record<string, { href: string; label: string; duty: string }> = {
  salary: { href: '/dashboard/salary', label: 'Salary Desk', duty: 'canManageSalary' },
  finance: { href: '/dashboard/advances', label: 'Advances Hub', duty: 'canManageAdvances' },
  bills: { href: '/dashboard/bill-management', label: 'Procurement', duty: 'canAccessPurchaseWorkflow' },
  inventory: { href: '/dashboard/inventory', label: 'Inventory Management', duty: 'canManageStock' },
  communications: { href: '/dashboard/staff-documents', label: 'Staff Dossier', duty: 'canRequestStaffProfileUpdates' },
  hr: { href: '/dashboard/leaves', label: 'Leave Hub', duty: 'canApproveLeaves' },
};

export function OperationalClearanceCard() {
  const {
    currentUserProfile,
    currentUserRole,
    currentUser,
    employees,
    allUsers,
    teamMembers,
    branches,
    safeNonAdminUsers,
    selectedUserIdForAdmin,
    setSelectedUserIdForAdmin,
    isSuperAdmin,
  } = useData();

  const [isExpanded, setIsExpanded] = React.useState(false);
  const [activeTab, setActiveTab] = React.useState<'my-clearance' | 'all-branches'>('my-clearance');
  const [searchStaffQuery, setSearchStaffQuery] = React.useState('');
  const [dutyFilterCategory, setDutyFilterCategory] = React.useState<string>('all');

  const isAdmin = currentUserRole === 'admin';
  const isBranch = currentUserRole === 'branch';

  const userDuties = currentUserProfile?.assignedDuties || {};
  const userPresetId = currentUserProfile?.assignedPresetId;

  // Resolve Staff ID for current active account
  const resolvedStaffId = React.useMemo(() => {
    if (currentUserProfile?.employeeId) return currentUserProfile.employeeId;
    if (currentUserProfile?.linkedEmployeeDocId) return currentUserProfile.linkedEmployeeDocId;
    const userEmail = (currentUserProfile?.email || currentUser?.email || '').toLowerCase().trim();
    const userName = (currentUserProfile?.displayName || currentUserProfile?.name || '').toLowerCase().trim();
    if (employees && employees.length > 0) {
      const match = employees.find((e) => {
        if (e.id === currentUserProfile?.uid || (e as any).userId === currentUserProfile?.uid) return true;
        if (userEmail && (e.email?.toLowerCase().trim() === userEmail || e.officialEmail?.toLowerCase().trim() === userEmail || e.personalEmail?.toLowerCase().trim() === userEmail)) return true;
        if (userName && e.name?.toLowerCase().trim() === userName) return true;
        return false;
      });
      if (match?.id) return match.id;
    }
    return null;
  }, [currentUserProfile, currentUser, employees]);

  // Map branch names
  const branchMap = React.useMemo(() => {
    const map = new Map<string, string>();
    (branches || []).forEach((b) => {
      const name = b.branchName || b.id;
      map.set(b.id, name);
      if (b.branchId) map.set(b.branchId, name);
      if (b.branchCode) map.set(b.branchCode.toUpperCase(), name);
    });
    (safeNonAdminUsers || []).forEach((u) => {
      const name = u.displayName || u.email || u.uid;
      map.set(u.uid, name);
    });
    return map;
  }, [branches, safeNonAdminUsers]);

  // Aggregate staff personnel across all branches
  const aggregatedStaffList = React.useMemo(() => {
    const directory = new Map<string, any>();

    (allUsers || []).forEach((u) => {
      directory.set(u.uid, {
        id: u.uid,
        name: u.displayName || u.name || u.email || 'Unnamed Staff',
        email: u.email || '',
        designation: u.designation || (u.role === 'admin' ? 'Institutional Admin' : u.role === 'branch' ? 'Branch Manager' : 'Staff Member'),
        role: u.role || 'user',
        branchId: u.branchId || '',
        branchCode: u.branchCode || '',
        createdBy: u.createdBy || '',
        assignedDuties: u.assignedDuties || {},
        assignedPresetId: u.assignedPresetId,
        employeeId: u.employeeId,
        linkedEmployeeDocId: u.linkedEmployeeDocId,
      });
    });

    (teamMembers || []).forEach((m) => {
      if (!directory.has(m.id)) {
        directory.set(m.id, {
          id: m.id,
          name: m.name || m.email || 'Staff Member',
          email: m.email || '',
          designation: m.role || 'Staff Member',
          role: 'user',
          branchId: m.branchId || '',
          branchCode: m.branchCode || '',
          createdBy: m.createdBy || '',
          assignedDuties: m.assignedDuties || {},
          assignedPresetId: m.assignedPresetId,
          employeeId: m.employeeId,
          linkedEmployeeDocId: m.linkedEmployeeDocId,
        });
      } else {
        // Merge team member duty assignments if newer or richer
        const existing = directory.get(m.id);
        if (m.assignedDuties && Object.keys(m.assignedDuties).length > 0) {
          existing.assignedDuties = { ...existing.assignedDuties, ...m.assignedDuties };
        }
        if (m.assignedPresetId && !existing.assignedPresetId) {
          existing.assignedPresetId = m.assignedPresetId;
        }
        if (m.branchCode && !existing.branchCode) {
          existing.branchCode = m.branchCode;
        }
      }
    });

    let list = Array.from(directory.values());

    // Resolve matching Employee ID if not explicitly present
    list = list.map((item) => {
      if (!item.employeeId && employees && employees.length > 0) {
        const itemEmail = (item.email || '').toLowerCase().trim();
        const itemName = (item.name || '').toLowerCase().trim();
        const emp = employees.find((e) => {
          if (e.id === item.id || (e as any).userId === item.id) return true;
          if (itemEmail && (e.email?.toLowerCase().trim() === itemEmail || e.officialEmail?.toLowerCase().trim() === itemEmail)) return true;
          if (itemName && e.name?.toLowerCase().trim() === itemName) return true;
          return false;
        });
        if (emp?.id) {
          item.employeeId = emp.id;
        }
      }

      // Compute preset & duty count
      const preset = item.assignedPresetId
        ? getPresetById(item.assignedPresetId)
        : detectMatchingPreset(item.assignedDuties);
      const dutySum = getDutySummary(item.assignedDuties);

      // Determine branch label
      const branchDisplay =
        branchMap.get(item.branchId) ||
        branchMap.get(item.branchCode?.toUpperCase()) ||
        item.branchCode ||
        item.branchId ||
        'Central HQ / Direct';

      return {
        ...item,
        presetName: preset?.name || 'Custom Duties',
        activeDutyCount: dutySum.activeCount,
        branchDisplay,
      };
    });

    // If current user is Branch role, scope strictly to their branch
    if (isBranch && !isAdmin && !isSuperAdmin) {
      const branchContextValues = new Set<string>();
      [currentUserProfile?.branchId, currentUserProfile?.branchCode, currentUserProfile?.email, currentUser?.email, currentUser?.uid]
        .filter(Boolean)
        .forEach((val) => {
          const norm = String(val).trim();
          if (norm) {
            branchContextValues.add(norm);
            branchContextValues.add(norm.toLowerCase());
            branchContextValues.add(norm.toUpperCase());
          }
        });

      list = list.filter((item) => {
        if (item.id === currentUser?.uid) return false;
        return (
          branchContextValues.has(item.branchId) ||
          branchContextValues.has(item.branchCode) ||
          branchContextValues.has(item.createdBy) ||
          (currentUserProfile?.branchCode && item.branchCode?.toUpperCase() === currentUserProfile.branchCode.toUpperCase())
        );
      });
    }

    // If Admin has scoped to a specific branch user
    if (isAdmin && selectedUserIdForAdmin) {
      const targetUser = safeNonAdminUsers.find((u) => u.uid === selectedUserIdForAdmin);
      const targetBranchCode = targetUser?.branchCode?.toUpperCase();
      const targetEmail = targetUser?.email?.toLowerCase();

      list = list.filter((item) => {
        if (item.id === selectedUserIdForAdmin) return true;
        if (item.branchId === selectedUserIdForAdmin) return true;
        if (targetBranchCode && item.branchCode?.toUpperCase() === targetBranchCode) return true;
        if (targetEmail && item.branchId?.toLowerCase() === targetEmail) return true;
        return false;
      });
    }

    return list;
  }, [allUsers, teamMembers, employees, branches, safeNonAdminUsers, branchMap, isBranch, isAdmin, isSuperAdmin, currentUserProfile, currentUser, selectedUserIdForAdmin]);

  // Filtered staff list by search and duty category
  const filteredStaffList = React.useMemo(() => {
    let list = aggregatedStaffList;

    if (searchStaffQuery.trim()) {
      const q = searchStaffQuery.toLowerCase().trim();
      list = list.filter(
        (s) =>
          s.name?.toLowerCase().includes(q) ||
          s.email?.toLowerCase().includes(q) ||
          s.designation?.toLowerCase().includes(q) ||
          s.branchDisplay?.toLowerCase().includes(q) ||
          s.employeeId?.toLowerCase().includes(q) ||
          s.presetName?.toLowerCase().includes(q)
      );
    }

    if (dutyFilterCategory !== 'all') {
      const cat = DUTY_CATEGORIES.find((c) => c.id === dutyFilterCategory);
      if (cat) {
        list = list.filter((s) => cat.items.some((it) => s.assignedDuties?.[it.id] === true));
      }
    }

    return list;
  }, [aggregatedStaffList, searchStaffQuery, dutyFilterCategory]);

  // Branch statistics breakdown
  const branchDutyStats = React.useMemo(() => {
    const stats: Record<string, { totalStaff: number; activeDutiesTotal: number; branchName: string }> = {};

    aggregatedStaffList.forEach((s) => {
      const key = s.branchDisplay || 'General';
      if (!stats[key]) {
        stats[key] = { totalStaff: 0, activeDutiesTotal: 0, branchName: key };
      }
      stats[key].totalStaff += 1;
      stats[key].activeDutiesTotal += s.activeDutyCount || 0;
    });

    return Object.values(stats);
  }, [aggregatedStaffList]);

  const matchedPreset = React.useMemo(() => {
    if (isAdmin) {
      return {
        id: 'admin_auditor',
        name: 'Central Administrator / Auditor',
        tagline: 'Branch Data Approvals & Consolidated Audit',
        description: 'Authority to verify and approve branch data submissions (salaries, advances, bills, leaves) and view consolidated institutional reports.',
        badgeColor: 'bg-primary text-white border-primary',
      };
    }
    if (isBranch && !userPresetId) {
      return {
        id: 'branch_admin',
        name: 'Branch Administrator',
        tagline: 'Autonomous Branch Administration',
        description: 'Supervisory authority across local institutional branch modules.',
        badgeColor: 'bg-primary text-white border-primary',
      };
    }
    if (userPresetId) {
      const p = getPresetById(userPresetId);
      if (p) return p;
    }
    return detectMatchingPreset(userDuties) || {
      id: 'custom',
      name: 'Custom Duty Clearance',
      tagline: 'Tailored Operational Privileges',
      description: 'Custom duties assigned specifically for your designated role.',
      badgeColor: 'bg-slate-700 text-white border-slate-700',
    };
  }, [isAdmin, isBranch, userPresetId, userDuties]);

  const summary = React.useMemo(() => {
    if (isAdmin || isBranch) {
      const totalDuties = DUTY_CATEGORIES.reduce((acc, c) => acc + c.items.length, 0);
      return {
        activeCount: totalDuties,
        totalCount: totalDuties,
        categories: DUTY_CATEGORIES.map((c) => ({
          id: c.id,
          label: c.label,
          active: c.items.length,
          total: c.items.length,
          isFullyAuthorized: true,
          isPartiallyAuthorized: false,
        })),
      };
    }
    return getDutySummary(userDuties);
  }, [isAdmin, isBranch, userDuties]);

  return (
    <Card className="rounded-[2.5rem] border shadow-xl bg-gradient-to-br from-white via-white to-primary/5 dark:from-slate-900 dark:via-slate-900 dark:to-primary/10 overflow-hidden text-slate-900 dark:text-slate-100">
      <CardHeader className="p-6 md:p-8 pb-4 border-b bg-primary/5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="h-14 w-14 rounded-2xl bg-primary text-white flex items-center justify-center shadow-lg shrink-0">
              <ShieldCheck className="h-7 w-7" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] font-black uppercase tracking-[0.2em] text-primary">
                  Operational Clearance & Duty Slide
                </span>
                <Badge className="text-[9px] font-black uppercase bg-primary/15 text-primary border-none py-0.5 px-2">
                  {matchedPreset.name}
                </Badge>
                {resolvedStaffId && (
                  <Badge variant="outline" className="text-[9px] font-mono font-bold border-amber-300 dark:border-amber-700 bg-amber-50/80 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 py-0.5 px-2">
                    Staff ID: {resolvedStaffId}
                  </Badge>
                )}
                {(isAdmin || isBranch) && (
                  <Badge variant="secondary" className="text-[9px] font-bold bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300 py-0.5 px-2 gap-1">
                    <Building2 className="h-3 w-3" />
                    {selectedUserIdForAdmin ? 'Filtered Branch Scope' : 'All Branches Active'}
                  </Badge>
                )}
              </div>
              <CardTitle className="text-xl md:text-2xl font-black tracking-tight text-foreground mt-0.5">
                {currentUserProfile?.displayName || currentUserProfile?.email || 'Active User'}
              </CardTitle>
              <CardDescription className="text-xs font-medium text-muted-foreground">
                {currentUserProfile?.designation || (isAdmin ? 'Internal Auditor & Central Administrator' : 'Branch Officer')} • {matchedPreset.tagline}
                {resolvedStaffId ? ` • Staff Ref: ${resolvedStaffId}` : ''}
              </CardDescription>
            </div>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            {(isAdmin || isBranch) && (
              <div className="flex items-center bg-muted/60 p-1 rounded-2xl border">
                <Button
                  variant={activeTab === 'my-clearance' ? 'default' : 'ghost'}
                  size="sm"
                  onClick={() => setActiveTab('my-clearance')}
                  className="rounded-xl font-bold text-xs h-8 px-3 gap-1.5"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  My Clearance
                </Button>
                <Button
                  variant={activeTab === 'all-branches' ? 'default' : 'ghost'}
                  size="sm"
                  onClick={() => setActiveTab('all-branches')}
                  className="rounded-xl font-bold text-xs h-8 px-3 gap-1.5"
                >
                  <Building2 className="h-3.5 w-3.5" />
                  All Branch Duties
                  <Badge className="ml-1 h-4 px-1 text-[8px] bg-background/20 text-inherit border-none">
                    {aggregatedStaffList.length}
                  </Badge>
                </Button>
              </div>
            )}

            {(isAdmin || isBranch) && (
              <Link href="/dashboard/user-management?tab=permissions">
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-xl font-black text-xs uppercase tracking-wider h-10 px-4 gap-2 border-primary/20 text-primary hover:bg-primary/10"
                >
                  <Settings2 className="h-3.5 w-3.5" />
                  Configure Staff Duties
                </Button>
              </Link>
            )}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsExpanded(!isExpanded)}
              className="rounded-xl font-bold text-xs h-10 px-3 gap-1.5 text-muted-foreground hover:text-foreground"
            >
              {isExpanded ? 'Hide Matrix' : 'View Duty Matrix'}
              {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="p-6 md:p-8 space-y-6">
        {/* VIEW TAB 1: Personal Module Access & Quick Links */}
        {activeTab === 'my-clearance' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {DUTY_CATEGORIES.filter((c) => c.id !== 'core').map((cat) => {
                const IconComp = ICON_MAP[cat.iconName] || ShieldCheck;
                const hasAccess =
                  isAdmin || isBranch || cat.items.some((i) => userDuties[i.id] === true);
                const quickLink = MODULE_QUICK_LINKS[cat.id];

                return (
                  <div
                    key={cat.id}
                    className={`p-3.5 rounded-2xl border transition-all flex flex-col justify-between ${
                      hasAccess
                        ? 'bg-background/80 border-primary/20 shadow-sm hover:border-primary/40'
                        : 'bg-muted/20 border-muted opacity-60'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className={`p-2 rounded-xl ${hasAccess ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground'}`}>
                        <IconComp className="h-4 w-4" />
                      </div>
                      {hasAccess ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <Lock className="h-3.5 w-3.5 text-muted-foreground" />
                      )}
                    </div>

                    <div>
                      <p className="text-xs font-black text-foreground truncate">{cat.label.split(' ')[0]}</p>
                      <p className="text-[10px] text-muted-foreground truncate">
                        {hasAccess ? 'Authorized' : 'Restricted'}
                      </p>
                    </div>

                    {hasAccess && quickLink && (
                      <Link href={quickLink.href} className="mt-2.5">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="w-full h-7 text-[9px] font-black uppercase tracking-wider p-0 rounded-lg text-primary hover:bg-primary/10 flex items-center justify-center gap-1"
                        >
                          Open Desk <ArrowUpRight className="h-3 w-3" />
                        </Button>
                      </Link>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* VIEW TAB 2: Multi-Branch Staff Duty Data Roster */}
        {activeTab === 'all-branches' && (isAdmin || isBranch) && (
          <div className="space-y-6 animate-in fade-in">
            {/* Multi-Branch Duty Summary KPI Bar */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
              <div className="p-4 rounded-2xl bg-primary/5 border border-primary/20">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-widest text-primary">All Branch Personnel</span>
                  <Users className="h-4 w-4 text-primary" />
                </div>
                <div className="text-2xl font-black mt-1 text-slate-900 dark:text-slate-100">
                  {aggregatedStaffList.length}
                </div>
                <p className="text-[10px] text-muted-foreground mt-0.5">Staff holding active ledger profiles</p>
              </div>

              <div className="p-4 rounded-2xl bg-emerald-500/5 border border-emerald-500/20">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-widest text-emerald-600 dark:text-emerald-400">Total Clearances</span>
                  <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                </div>
                <div className="text-2xl font-black mt-1 text-emerald-600 dark:text-emerald-400">
                  {aggregatedStaffList.reduce((acc, s) => acc + (s.activeDutyCount || 0), 0)}
                </div>
                <p className="text-[10px] text-muted-foreground mt-0.5">Assigned operational duties</p>
              </div>

              <div className="p-4 rounded-2xl bg-amber-500/5 border border-amber-500/20">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-widest text-amber-600 dark:text-amber-400">Active Branches</span>
                  <Building2 className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                </div>
                <div className="text-2xl font-black mt-1 text-amber-600 dark:text-amber-400">
                  {branchDutyStats.length}
                </div>
                <p className="text-[10px] text-muted-foreground mt-0.5">Branch units with duty allocations</p>
              </div>

              <div className="p-4 rounded-2xl bg-blue-500/5 border border-blue-500/20">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-widest text-blue-600 dark:text-blue-400">Current Scope</span>
                  <Filter className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                </div>
                <div className="text-base font-black mt-1 text-blue-600 dark:text-blue-400 truncate">
                  {selectedUserIdForAdmin ? branchMap.get(selectedUserIdForAdmin) || 'Selected Branch' : 'All Branches (Consolidated)'}
                </div>
                <p className="text-[10px] text-muted-foreground mt-0.5">
                  {selectedUserIdForAdmin ? 'Filtering active branch' : 'Showing all institutions'}
                </p>
              </div>
            </div>

            {/* Search and Category Filters */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="relative flex-1">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search staff by name, email, branch, designation, or staff ID..."
                  value={searchStaffQuery}
                  onChange={(e) => setSearchStaffQuery(e.target.value)}
                  className="pl-10 h-10 rounded-xl bg-background/80 border text-xs font-medium text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={dutyFilterCategory}
                  onChange={(e) => setDutyFilterCategory(e.target.value)}
                  className="h-10 rounded-xl bg-background/80 border px-3 text-xs font-bold text-slate-900 dark:text-slate-100 focus:outline-none"
                >
                  <option value="all">All Duty Categories</option>
                  {DUTY_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>

                {isAdmin && selectedUserIdForAdmin && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setSelectedUserIdForAdmin(null)}
                    className="h-10 rounded-xl text-xs font-bold text-destructive hover:bg-destructive/10"
                  >
                    Clear Branch Filter
                  </Button>
                )}
              </div>
            </div>

            {/* Staff Duties Table */}
            <div className="rounded-2xl border overflow-hidden bg-background/70 shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-muted/50 border-b text-[10px] uppercase font-black tracking-wider text-muted-foreground">
                    <tr>
                      <th className="py-3 px-4">Staff Member & ID</th>
                      <th className="py-3 px-4">Branch / Institute</th>
                      <th className="py-3 px-4">Designation & Role</th>
                      <th className="py-3 px-4">Permission Preset</th>
                      <th className="py-3 px-4 text-center">Active Clearances</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filteredStaffList.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-muted-foreground font-medium">
                          No personnel found matching the active branch scope or filter.
                        </td>
                      </tr>
                    ) : (
                      filteredStaffList.map((staff) => (
                        <tr key={staff.id} className="hover:bg-muted/30 transition-colors">
                          <td className="py-3 px-4">
                            <div className="font-bold text-foreground flex items-center gap-2">
                              <span>{staff.name}</span>
                              {staff.employeeId && (
                                <Badge variant="outline" className="text-[9px] font-mono py-0 px-1 bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20">
                                  ID: {staff.employeeId}
                                </Badge>
                              )}
                            </div>
                            <div className="text-[11px] text-muted-foreground truncate max-w-[200px]">
                              {staff.email}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-1.5 font-bold text-slate-800 dark:text-slate-200">
                              <Building2 className="h-3.5 w-3.5 text-primary shrink-0" />
                              <span className="truncate max-w-[180px]">{staff.branchDisplay}</span>
                            </div>
                            {staff.branchCode && (
                              <span className="text-[9px] font-mono text-muted-foreground">Code: {staff.branchCode}</span>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <span className="font-semibold text-foreground">{staff.designation}</span>
                          </td>
                          <td className="py-3 px-4">
                            <Badge variant="outline" className="text-[9px] font-bold border-primary/30 text-primary bg-primary/5 py-0.5 px-2">
                              {staff.presetName}
                            </Badge>
                          </td>
                          <td className="py-3 px-4 text-center">
                            <Badge
                              className={`text-[10px] font-black border-none py-0.5 px-2.5 ${
                                staff.activeDutyCount > 0
                                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                  : 'bg-muted text-muted-foreground'
                              }`}
                            >
                              {staff.activeDutyCount} Duties
                            </Badge>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <Link href="/dashboard/user-management?tab=permissions">
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-7 px-2.5 text-[10px] font-black uppercase text-primary hover:bg-primary/10 rounded-lg gap-1"
                              >
                                Edit Duties <ArrowUpRight className="h-3 w-3" />
                              </Button>
                            </Link>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Expandable Granular Duty Matrix */}
        {isExpanded && (
          <div className="pt-6 border-t space-y-6 animate-in fade-in">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-black uppercase tracking-wider text-foreground">
                  Assigned Operational Duty Matrix
                </h4>
                <p className="text-xs text-muted-foreground">
                  Individual clearance flags configured for your profile.
                </p>
              </div>
              <Badge className="bg-primary text-white font-black text-[10px] px-3 py-1">
                {summary.activeCount} / {summary.totalCount} Active Duties
              </Badge>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {DUTY_CATEGORIES.map((cat) => {
                const IconComp = ICON_MAP[cat.iconName] || LayoutGrid;

                return (
                  <div key={cat.id} className="p-4 rounded-2xl bg-muted/20 border space-y-3">
                    <div className="flex items-center gap-2.5 text-primary">
                      <IconComp className="h-4 w-4" />
                      <span className="text-xs font-black uppercase tracking-wider">{cat.label}</span>
                    </div>

                    <div className="space-y-1.5">
                      {cat.items.map((item) => {
                        const isGranted = isAdmin || isBranch || userDuties[item.id] === true;
                        return (
                          <div
                            key={item.id}
                            className="flex items-center justify-between text-xs py-1 px-2 rounded-lg bg-background/60"
                          >
                            <span className="text-muted-foreground truncate pr-2" title={item.description}>
                              {item.label}
                            </span>
                            {isGranted ? (
                              <Badge variant="outline" className="text-[8px] font-black bg-emerald-500/10 text-emerald-600 border-emerald-500/20 py-0 px-1.5 h-4">
                                Enabled
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="text-[8px] font-bold text-muted-foreground py-0 px-1.5 h-4">
                                Disabled
                              </Badge>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

