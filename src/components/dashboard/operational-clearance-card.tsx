'use client';

import * as React from 'react';
import Link from 'next/link';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
  ExternalLink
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
  const { currentUserProfile, currentUserRole, currentUser, employees } = useData();
  const [isExpanded, setIsExpanded] = React.useState(false);

  const isAdmin = currentUserRole === 'admin';
  const isBranch = currentUserRole === 'branch';

  const userDuties = currentUserProfile?.assignedDuties || {};
  const userPresetId = currentUserProfile?.assignedPresetId;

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
                  Operational Clearance & Privileges
                </span>
                <Badge className="text-[9px] font-black uppercase bg-primary/15 text-primary border-none py-0.5 px-2">
                  {matchedPreset.name}
                </Badge>
                {resolvedStaffId && (
                  <Badge variant="outline" className="text-[9px] font-mono font-bold border-amber-300 dark:border-amber-700 bg-amber-50/80 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 py-0.5 px-2">
                    ID: {resolvedStaffId}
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

          <div className="flex items-center gap-3">
            {(isAdmin || isBranch) && (
              <Link href="/dashboard/user-management">
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-xl font-black text-xs uppercase tracking-wider h-10 px-4 gap-2 border-primary/20 text-primary hover:bg-primary/10"
                >
                  <Settings2 className="h-3.5 w-3.5" />
                  Manage Staff Roles
                </Button>
              </Link>
            )}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsExpanded(!isExpanded)}
              className="rounded-xl font-bold text-xs h-10 px-3 gap-1.5 text-muted-foreground hover:text-foreground"
            >
              {isExpanded ? 'Hide Details' : 'View Duty Matrix'}
              {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="p-6 md:p-8 space-y-6">
        {/* Category Access Badges & Quick Links */}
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
