'use client';

import React from 'react';
import {
  LayoutDashboard,
  Gavel,
  Building2,
  Landmark,
  ShieldCheck,
  FileSignature,
  FileBarChart2,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

export type ExecutiveMainTabId =
  | 'directorate'
  | 'financials'
  | 'academics'
  | 'approvals'
  | 'office-notes'
  | 'records'
  | 'notices'
  | 'compliance'
  | 'staff-attendance'
  | 'branch-tasks';

export interface SecretaryExecutiveNavGroup {
  id: string;
  order: number;
  label: string;
  targetTab: ExecutiveMainTabId;
  matchedTabs: ExecutiveMainTabId[];
  icon: React.ComponentType<{ className?: string }>;
}

export const SECRETARY_EXECUTIVE_NAV_GROUPS: SecretaryExecutiveNavGroup[] = [
  {
    id: 'executive-dashboard',
    order: 1,
    label: '1. Executive Dashboard',
    targetTab: 'directorate',
    matchedTabs: ['directorate'],
    icon: LayoutDashboard,
  },
  {
    id: 'sanctions-decisions',
    order: 2,
    label: '2. Sanctions & Decisions',
    targetTab: 'approvals',
    matchedTabs: ['approvals'],
    icon: Gavel,
  },
  {
    id: 'institutional-performance',
    order: 3,
    label: '3. Institutional Performance',
    targetTab: 'academics',
    matchedTabs: ['academics', 'staff-attendance', 'branch-tasks'],
    icon: Building2,
  },
  {
    id: 'consolidated-finance',
    order: 4,
    label: '4. Consolidated Finance',
    targetTab: 'financials',
    matchedTabs: ['financials'],
    icon: Landmark,
  },
  {
    id: 'audit-compliance',
    order: 5,
    label: '5. Audit & Compliance',
    targetTab: 'compliance',
    matchedTabs: ['compliance'],
    icon: ShieldCheck,
  },
  {
    id: 'directorate-office',
    order: 6,
    label: '6. Directorate Office',
    targetTab: 'notices',
    matchedTabs: ['notices', 'office-notes'],
    icon: FileSignature,
  },
  {
    id: 'reports-policies',
    order: 7,
    label: '7. Reports & Policies',
    targetTab: 'records',
    matchedTabs: ['records'],
    icon: FileBarChart2,
  },
];

interface SecretaryPortal4NavigationProps {
  activeMainTab: ExecutiveMainTabId;
  onSelectTab: (tab: ExecutiveMainTabId) => void;
  portalRole: 'secretary_education' | 'assistant_director' | 'head_office';
  selectedFy: string;
  selectedBranchLabel: string;
  pendingApprovalsCount: number;
  brsStatus: string;
}

export function SecretaryPortal4Navigation({
  activeMainTab,
  onSelectTab,
  portalRole,
  selectedFy,
  selectedBranchLabel,
  pendingApprovalsCount,
  brsStatus,
}: SecretaryPortal4NavigationProps) {
  const roleLabel =
    portalRole === 'secretary_education'
      ? 'Secretary Education'
      : portalRole === 'assistant_director'
      ? 'Assistant Director'
      : 'Head Office';

  return (
    <div
      data-testid="secretary-portal-4-navigation"
      className="rounded-xl border border-slate-200 bg-white/95 p-3 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5 mb-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="bg-slate-900 text-white border-slate-900 text-[11px] font-bold">
            {roleLabel} Desk
          </Badge>
          <Badge variant="secondary" className="text-[11px] font-semibold">
            Scope: {selectedBranchLabel}
          </Badge>
          <Badge variant="outline" className="text-[11px] font-semibold">
            FY {selectedFy}
          </Badge>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge
            variant={pendingApprovalsCount > 0 ? 'destructive' : 'outline'}
            className="text-[11px] font-semibold"
          >
            Pending Sanctions: {pendingApprovalsCount}
          </Badge>
          <Badge
            variant={brsStatus === 'Statement Import Missing' ? 'destructive' : 'outline'}
            className="text-[11px] font-semibold"
          >
            BRS: {brsStatus}
          </Badge>
        </div>
      </div>

      <nav aria-label="Secretary Executive 7-Group Navigation" className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-1.5">
        {SECRETARY_EXECUTIVE_NAV_GROUPS.map((group) => {
          const Icon = group.icon;
          const isActive = group.matchedTabs.includes(activeMainTab);
          return (
            <button
              key={group.id}
              type="button"
              onClick={() => onSelectTab(group.targetTab)}
              aria-current={isActive ? 'page' : undefined}
              className={cn(
                'flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-left text-xs font-bold transition-colors',
                isActive
                  ? 'border-amber-600 bg-amber-50 text-amber-950 shadow-xs'
                  : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:bg-slate-100 hover:text-slate-950'
              )}
            >
              <Icon className={cn('h-3.5 w-3.5 shrink-0', isActive ? 'text-amber-700' : 'text-slate-500')} />
              <span className="truncate">{group.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
