'use client';

import * as React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  IndianRupee,
  Landmark,
  Percent,
  Receipt,
  ShieldCheck,
  Users,
} from 'lucide-react';

const inr = (n: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number.isFinite(n) ? n : 0);

export type AdminFeeAuditSavedView =
  | 'all'
  | 'missing-structure'
  | 'pending-utr'
  | 'cash-overdue'
  | 'unclosed-counters'
  | 'inactive-outstanding'
  | 'receipt-exceptions';

interface AdminFeeAuditTabsProps {
  activeTab: string;
  onSelectTab: (tab: string) => void;
  activeStudentCount: number;
  inactiveOutstandingCount: number;
  netAccruedDemand: number;
  realizedCollection: number;
  totalOutstanding: number;
  approvedConcessions: number;
  pendingUtrCount: number;
  unclosedCountersCount: number;
  selectedBranchLabel: string;
  selectedSession: string;
  isCompleteCoverage?: boolean;
  savedView: AdminFeeAuditSavedView;
  onSavedViewChange: (view: AdminFeeAuditSavedView) => void;
}

const ADMIN_SEVEN_TABS: Array<{ key: string; targetTab: string; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { key: 'overview', targetTab: 'fee_dashboard', label: '1. Overview', icon: Building2 },
  { key: 'demand', targetTab: 'setup', label: '2. Demand Audit', icon: ShieldCheck },
  { key: 'collection', targetTab: 'collect', label: '3. Collection Register', icon: Receipt },
  { key: 'outstanding', targetTab: 'defaulters', label: '4. Outstanding & Recovery', icon: Clock },
  { key: 'concessions', targetTab: 'fine_configuration', label: '5. Concessions & Waivers', icon: Percent },
  { key: 'reconciliation', targetTab: 'settlement', label: '6. Cash, Bank & Counter', icon: Landmark },
  { key: 'reports', targetTab: 'reports', label: '7. Reports & Archive', icon: FileSpreadsheet },
];

export function AdminFeeAuditTabs({
  activeTab,
  onSelectTab,
  activeStudentCount,
  inactiveOutstandingCount,
  netAccruedDemand,
  realizedCollection,
  totalOutstanding,
  approvedConcessions,
  pendingUtrCount,
  unclosedCountersCount,
  selectedBranchLabel,
  selectedSession,
  isCompleteCoverage = true,
  savedView,
  onSavedViewChange,
}: AdminFeeAuditTabsProps) {
  return (
    <div className="space-y-3">
      {/* Scope & Coverage Banner */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border bg-slate-900 px-4 py-2.5 text-white">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Badge className="bg-emerald-500/20 text-emerald-200 border-emerald-400/40 font-black">
            Admin Fee Audit Desk 3.0
          </Badge>
          <span className="font-bold text-slate-200">{selectedBranchLabel}</span>
          <span className="text-slate-400">·</span>
          <span className="font-semibold text-slate-300">Session {selectedSession}</span>
        </div>
        <div className="flex items-center gap-2 text-xs">
          {isCompleteCoverage ? (
            <Badge className="bg-emerald-600/30 text-emerald-200 border-emerald-400/40 gap-1">
              <CheckCircle2 className="h-3 w-3" /> Complete Coverage
            </Badge>
          ) : (
            <Badge variant="destructive" className="gap-1">
              <AlertTriangle className="h-3 w-3" /> Partial / Uncertified Coverage
            </Badge>
          )}
          {inactiveOutstandingCount > 0 && (
            <Badge variant="outline" className="border-amber-400/50 text-amber-200">
              {inactiveOutstandingCount} Inactive w/ Dues
            </Badge>
          )}
        </div>
      </div>

      {/* Pinned 6-KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2.5">
        <Card className="cursor-pointer hover:border-indigo-400 transition-colors" onClick={() => onSelectTab('fee_dashboard')}>
          <CardContent className="p-3">
            <div className="flex items-center justify-between text-[10px] font-black uppercase text-slate-500">
              <span>Active Strength</span>
              <Users className="h-3.5 w-3.5 text-indigo-600" />
            </div>
            <p className="text-lg font-black text-slate-900 mt-1">{activeStudentCount.toLocaleString('en-IN')}</p>
          </CardContent>
        </Card>

        <Card className="cursor-pointer hover:border-blue-400 transition-colors" onClick={() => onSelectTab('setup')}>
          <CardContent className="p-3">
            <div className="flex items-center justify-between text-[10px] font-black uppercase text-slate-500">
              <span>Net Accrued Demand</span>
              <IndianRupee className="h-3.5 w-3.5 text-blue-600" />
            </div>
            <p className="text-lg font-black text-blue-700 mt-1">{inr(netAccruedDemand)}</p>
          </CardContent>
        </Card>

        <Card className="cursor-pointer hover:border-emerald-400 transition-colors" onClick={() => onSelectTab('collect')}>
          <CardContent className="p-3">
            <div className="flex items-center justify-between text-[10px] font-black uppercase text-slate-500">
              <span>Realized Collection</span>
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
            </div>
            <p className="text-lg font-black text-emerald-700 mt-1">{inr(realizedCollection)}</p>
          </CardContent>
        </Card>

        <Card className="cursor-pointer hover:border-rose-400 transition-colors" onClick={() => onSelectTab('defaulters')}>
          <CardContent className="p-3">
            <div className="flex items-center justify-between text-[10px] font-black uppercase text-slate-500">
              <span>Collectible Outstanding</span>
              <Clock className="h-3.5 w-3.5 text-rose-600" />
            </div>
            <p className="text-lg font-black text-rose-700 mt-1">{inr(totalOutstanding)}</p>
          </CardContent>
        </Card>

        <Card className="cursor-pointer hover:border-amber-400 transition-colors" onClick={() => onSelectTab('fine_configuration')}>
          <CardContent className="p-3">
            <div className="flex items-center justify-between text-[10px] font-black uppercase text-slate-500">
              <span>Approved Concessions</span>
              <Percent className="h-3.5 w-3.5 text-amber-600" />
            </div>
            <p className="text-lg font-black text-amber-700 mt-1">{inr(approvedConcessions)}</p>
          </CardContent>
        </Card>

        <Card className="cursor-pointer hover:border-purple-400 transition-colors" onClick={() => onSelectTab('settlement')}>
          <CardContent className="p-3">
            <div className="flex items-center justify-between text-[10px] font-black uppercase text-slate-500">
              <span>Pending UTR / Counters</span>
              <Landmark className="h-3.5 w-3.5 text-purple-600" />
            </div>
            <p className="text-lg font-black text-purple-700 mt-1">
              {pendingUtrCount} UTR · {unclosedCountersCount} Ctr
            </p>
          </CardContent>
        </Card>
      </div>

      {/* 7 Admin Audit Tabs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-1.5 rounded-2xl border bg-white p-1.5 shadow-xs">
        {ADMIN_SEVEN_TABS.map((t) => {
          const Icon = t.icon;
          const isCurrent = activeTab === t.targetTab;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => onSelectTab(t.targetTab)}
              className={cn(
                'flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-extrabold transition-colors',
                isCurrent ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              )}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Saved Audit Views */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border bg-slate-50 p-2">
        <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 px-2">Saved Views:</span>
        {(
          [
            ['all', 'All Records'],
            ['missing-structure', 'Missing Fee Structure'],
            ['pending-utr', 'Pending UTR'],
            ['cash-overdue', 'Cash Overdue'],
            ['unclosed-counters', 'Unclosed Counters'],
            ['inactive-outstanding', 'Inactive Outstanding'],
            ['receipt-exceptions', 'Receipt Exceptions'],
          ] as Array<[AdminFeeAuditSavedView, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => onSavedViewChange(key)}
            className={cn(
              'rounded-xl px-2.5 py-1 text-[11px] font-bold transition-colors',
              savedView === key ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 border hover:bg-slate-100'
            )}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
