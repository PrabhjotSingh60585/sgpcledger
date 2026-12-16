'use client';

import * as React from 'react';
import Link from 'next/link';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import {
  Building2,
  CheckCircle2,
  ClipboardCheck,
  FileSpreadsheet,
  Landmark,
  LayoutGrid,
  Package,
  ShieldAlert,
  ShieldCheck,
  Users,
} from 'lucide-react';

export type AdminPortalGroupKey =
  | 'command'
  | 'institutions'
  | 'finance'
  | 'assets_transport'
  | 'approvals'
  | 'establishment'
  | 'audit'
  | 'reports'
  | 'security';

interface AdminPortal4NavigationProps {
  activeGroup?: AdminPortalGroupKey;
  onSelectGroup?: (group: AdminPortalGroupKey) => void;
  institutionCount: number;
  pendingApprovalCount: number;
  openObjectionsCount: number;
  selectedScopeLabel: string;
}

const ADMIN_EIGHT_GROUPS: Array<{
  key: AdminPortalGroupKey;
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { key: 'command', label: '1. Command Centre', href: '/dashboard', icon: LayoutGrid },
  { key: 'institutions', label: '2. Institutions', href: '/dashboard?tab=overview', icon: Building2 },
  { key: 'finance', label: '3. Finance & Accounts', href: '/dashboard/accounts', icon: Landmark },
  { key: 'assets_transport', label: '4. Assets & Transport', href: '/dashboard?tab=operations', icon: Package },
  { key: 'approvals', label: '5. Approvals', href: '/dashboard?tab=approvals', icon: CheckCircle2 },
  { key: 'establishment', label: '6. Establishment & HR', href: '/dashboard/salary', icon: Users },
  { key: 'audit', label: '7. Audit & Compliance', href: '/dashboard?tab=audit', icon: ShieldAlert },
  { key: 'reports', label: '8. Consolidated Reports', href: '/dashboard/reports', icon: FileSpreadsheet },
  { key: 'security', label: '9. Policies & Security', href: '/dashboard/settings', icon: ShieldCheck },
];

export function AdminPortal4Navigation({
  activeGroup = 'command',
  onSelectGroup,
  institutionCount,
  pendingApprovalCount,
  openObjectionsCount,
  selectedScopeLabel,
}: AdminPortal4NavigationProps) {
  return (
    <Card className="rounded-2xl border bg-white shadow-xs">
      <CardContent className="p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs">
            <Badge className="bg-slate-900 text-white font-black">Admin Portal 4.0</Badge>
            <span className="font-bold text-slate-700">{selectedScopeLabel}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
            <Badge variant="outline" className="gap-1">
              <Building2 className="h-3 w-3" /> {institutionCount} Institution(s)
            </Badge>
            <Badge variant={pendingApprovalCount > 0 ? 'default' : 'secondary'} className="gap-1">
              <ClipboardCheck className="h-3 w-3" /> {pendingApprovalCount} Pending Approvals
            </Badge>
            <Badge variant={openObjectionsCount > 0 ? 'destructive' : 'secondary'} className="gap-1">
              <ShieldAlert className="h-3 w-3" /> {openObjectionsCount} Open Objections
            </Badge>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-9 gap-1.5">
          {ADMIN_EIGHT_GROUPS.map((g) => {
            const Icon = g.icon;
            const isActive = activeGroup === g.key;
            if (onSelectGroup) {
              return (
                <button
                  key={g.key}
                  type="button"
                  onClick={() => onSelectGroup(g.key)}
                  className={cn(
                    'flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-[11px] font-extrabold transition-colors',
                    isActive ? 'bg-slate-900 text-white' : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                  )}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{g.label}</span>
                </button>
              );
            }
            return (
              <Link
                key={g.key}
                href={g.href}
                className={cn(
                  'flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-[11px] font-extrabold transition-colors',
                  isActive ? 'bg-slate-900 text-white' : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                )}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{g.label}</span>
              </Link>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
