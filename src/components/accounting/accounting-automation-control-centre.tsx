'use client';

import * as React from 'react';
import { useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { 
  Cpu, 
  Layers, 
  History, 
  GitCompare, 
  SlidersHorizontal, 
  AlertOctagon, 
  Lock, 
  ArrowLeft,
  Building2,
  Calendar,
  Sparkles
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useData } from '@/context/data-context';
import { useFinancialYear } from '@/context/financial-year-context';

import { AutomationControlTab } from './automation-control-tab';
import { AccountingEventLogView } from './accounting-event-log-view';
import { PreviousPeriodAnalysisTab } from './previous-period-analysis-tab';
import { RuleMappingRegisterTab } from './rule-mapping-register-tab';
import { CentralExceptionControlDesk } from './central-exception-control-desk';
import { PeriodClosingReplayTab } from './period-closing-replay-tab';

export type AccountingAutomationTab = 'automation' | 'logs' | 'period_analysis' | 'rules' | 'exceptions' | 'period_closing';

interface AccountingAutomationControlCentreProps {
  onBack?: () => void;
  initialTab?: AccountingAutomationTab;
  activeTab?: AccountingAutomationTab;
  onTabChange?: (tab: AccountingAutomationTab) => void;
  hideTabNavigation?: boolean;
}

export function AccountingAutomationControlCentre({
  onBack,
  initialTab = 'automation',
  activeTab: controlledTab,
  onTabChange,
  hideTabNavigation = false,
}: AccountingAutomationControlCentreProps) {
  const [localActiveTab, setLocalActiveTab] = useState<AccountingAutomationTab>(initialTab);
  const activeTab = controlledTab ?? localActiveTab;
  const setActiveTab = (tab: AccountingAutomationTab) => {
    if (controlledTab === undefined) setLocalActiveTab(tab);
    onTabChange?.(tab);
  };
  const { currentBranchId, branches = [] } = useData();
  const { selectedFinancialYear } = useFinancialYear();

  const [selectedBranchScope, setSelectedBranchScope] = useState<string>(currentBranchId || 'all');

  const TABS = [
    {
      id: 'automation',
      label: 'Automation Control',
      icon: Cpu,
      badge: 'Live Status',
      description: 'Run status, metrics, source-module switches, and dry-run controls.',
    },
    {
      id: 'logs',
      label: 'Posting History & Logs',
      icon: History,
      badge: 'Audit Trail',
      description: 'Immutable transaction timeline, double-entry lines, and verification drill-down.',
    },
    {
      id: 'period_analysis',
      label: 'Previous Period Analysis',
      icon: GitCompare,
      badge: 'Rule Intelligence',
      description: 'Comparative metrics and "Why did this transaction post differently?" diff inspector.',
    },
    {
      id: 'rules',
      label: 'Rule & Mapping Register',
      icon: SlidersHorizontal,
      badge: 'Deterministic',
      description: 'Versioned posting rules, shadow testing, and collision prevention.',
    },
    {
      id: 'exceptions',
      label: 'Exception & Reconciliation Desk',
      icon: AlertOctagon,
      badge: 'Quarantine',
      description: 'Root-cause categorization, unmapped heads, and safe retry desk.',
    },
    {
      id: 'period_closing',
      label: 'Period Closing & Replay',
      icon: Lock,
      badge: 'Period Locks',
      description: '8-point readiness checklist, period locking sentinel, and safe idempotent replay.',
    },
  ];

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      
      {/* Top Navigation & Workspace Header */}
      <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {onBack && (
            <Button
              variant="outline"
              size="sm"
              onClick={onBack}
              className="h-9 px-3 rounded-xl font-bold text-xs border-slate-200 text-slate-700 hover:bg-slate-100 gap-1"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to 15 Workspaces
            </Button>
          )}
          <div>
            <div className="flex items-center gap-2">
              <Badge className="bg-indigo-900 text-white font-mono text-[10px]">SGPC Ledger AUTOMATION SUITE 2.0</Badge>
              <span className="text-xs text-slate-500 font-mono">FY {selectedFinancialYear}</span>
            </div>
            <h1 className="text-xl font-black text-slate-900 tracking-tight mt-0.5">
              Accounting Automation &amp; Control Centre
            </h1>
          </div>
        </div>

        {/* Branch Scope Selector */}
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-slate-500 flex items-center gap-1">
            <Building2 className="h-3.5 w-3.5 text-slate-400" /> Branch:
          </span>
          <select
            value={selectedBranchScope}
            onChange={(e) => setSelectedBranchScope(e.target.value)}
            className="h-9 px-3 rounded-xl border border-slate-200 text-xs font-bold bg-slate-50 text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="all">Consolidated (All Branches)</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name || b.id}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* When embedded in Accounting Integration, the six tabs live in its main navigation. */}
      {!hideTabNavigation && (
      <div className="flex items-center gap-1.5 p-1.5 bg-slate-100/80 rounded-2xl border border-slate-200/80 overflow-x-auto scrollbar-none">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as AccountingAutomationTab)}
              className={cn(
                'flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all shrink-0',
                isActive 
                  ? 'bg-white text-indigo-900 shadow-xs border border-indigo-100/60' 
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
              )}
            >
              <Icon className={cn('h-4 w-4', isActive ? 'text-indigo-600' : 'text-slate-500')} />
              <span>{tab.label}</span>
              <Badge 
                variant="outline" 
                className={cn(
                  'text-[9px] px-1.5 py-0 h-4 border-none font-mono font-bold',
                  isActive ? 'bg-indigo-50 text-indigo-700' : 'bg-slate-200/70 text-slate-600'
                )}
              >
                {tab.badge}
              </Badge>
            </button>
          );
        })}
      </div>

      )}

      {/* Active Tab Workspace Content */}
      <div className="pt-1">
        {activeTab === 'automation' && (
          <AutomationControlTab 
            branchId={selectedBranchScope} 
            onNavigateTab={(tab) => setActiveTab(tab as AccountingAutomationTab)} 
          />
        )}

        {activeTab === 'logs' && (
          <AccountingEventLogView 
            branchFilterOverride={selectedBranchScope}
          />
        )}

        {activeTab === 'period_analysis' && (
          <PreviousPeriodAnalysisTab 
            branchId={selectedBranchScope} 
          />
        )}

        {activeTab === 'rules' && (
          <RuleMappingRegisterTab 
            branchId={selectedBranchScope} 
          />
        )}

        {activeTab === 'exceptions' && (
          <div className="space-y-4">
            <CentralExceptionControlDesk />
          </div>
        )}

        {activeTab === 'period_closing' && (
          <PeriodClosingReplayTab 
            branchId={selectedBranchScope} 
          />
        )}
      </div>

    </div>
  );
}
