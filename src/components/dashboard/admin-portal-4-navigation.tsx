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

const ADMIN_SIX_GROUPS: Array<{
  key: AdminPortalGroupKey;
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { key: 'command', label: '1. Command & Institutions', href: '/dashboard', icon: LayoutGrid },
  { key: 'finance', label: '2. Finance & Accounting', href: '/dashboard/accounts', icon: Landmark },
  { key: 'assets_transport', label: '3. Assets & Operations', href: '/dashboard?tab=operations', icon: Package },
  { key: 'establishment', label: '4. Human Resources', href: '/dashboard/staff-documents', icon: Users },
  { key: 'audit', label: '5. Governance & Reporting', href: '/dashboard/auditor', icon: ShieldAlert },
  { key: 'security', label: '6. AI & Support', href: '/dashboard/ai-connect', icon: ShieldCheck },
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
    <Card className="rounded-xl border bg-card shadow-sm">
      <CardContent className="p-3 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs">
            <Badge variant="secondary" className="font-semibold">Admin Portal</Badge>
            <span className="font-medium text-foreground">{selectedScopeLabel}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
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

        <div className="sgpc-desktop-tabs-list grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1 rounded-md bg-muted p-1">
          {ADMIN_SIX_GROUPS.map((g) => {
            const Icon = g.icon;
            const isActive = activeGroup === g.key;
            if (onSelectGroup) {
              return (
                <button
                  key={g.key}
                  type="button"
                  onClick={() => onSelectGroup(g.key)}
                  className={cn(
                    'sgpc-desktop-tabs-trigger inline-flex items-center justify-center gap-1.5 rounded-sm px-2.5 py-1.5 text-xs font-medium transition-[color,background-color,box-shadow]',
                    isActive
                      ? 'bg-background text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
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
                  'sgpc-desktop-tabs-trigger inline-flex items-center justify-center gap-1.5 rounded-sm px-2.5 py-1.5 text-xs font-medium transition-[color,background-color,box-shadow]',
                  isActive
                    ? 'bg-background text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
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
