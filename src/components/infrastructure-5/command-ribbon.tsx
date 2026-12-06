'use client';

import * as React from 'react';
import {
  Download,
  HelpCircle,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import {
  INFRASTRUCTURE_WORKSPACES,
  type InfrastructureWorkspace,
} from '@/lib/infrastructure-5/workspaces';

interface CommandRibbonProps {
  workspace: InfrastructureWorkspace;
  onWorkspaceChange: (id: string) => void;
  filter: string;
  onFilterChange: (value: string) => void;
  onRefresh: () => void;
  onExport: () => void;
  onHelp: () => void;
  exportDisabledReason?: string;
}

function RibbonButton({
  icon: Icon,
  label,
  onClick,
  disabledReason,
  shortcut,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  onClick?: () => void;
  disabledReason?: string;
  shortcut: string;
}) {
  const disabled = Boolean(disabledReason);
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={onClick}
      disabled={disabled}
      title={disabledReason ? `${label} — ${disabledReason}` : `${label} (${shortcut})`}
      aria-description={disabledReason}
      className={cn(
        'h-8 gap-1.5 rounded-[2px] px-2 text-[11px] font-semibold tracking-wide text-slate-700',
        'hover:bg-[#0E7490]/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0E7490]',
        disabled && 'cursor-not-allowed text-slate-400 hover:bg-transparent',
      )}
    >
      <Icon className="h-3.5 w-3.5" />
      {label}
      <kbd className="ml-0.5 rounded-[2px] border border-slate-300 bg-slate-100 px-1 text-[9px] font-medium text-slate-500">
        {shortcut}
      </kbd>
    </Button>
  );
}

/**
 * Top command ribbon. Commands that would write to an institutional record are
 * disabled with a stated reason: the 5.0 prototype has no server contract, and the
 * specification forbids enabled placeholder actions.
 */
export function CommandRibbon({
  workspace,
  onWorkspaceChange,
  filter,
  onFilterChange,
  onRefresh,
  onExport,
  onHelp,
  exportDisabledReason,
}: CommandRibbonProps) {
  return (
    <div className="border border-slate-200 bg-white shadow-[0_1px_0_rgba(15,23,42,0.06)]">
      <div className="flex flex-wrap items-center gap-1 border-b border-slate-200 px-2 py-1">
        <RibbonButton icon={Plus} label="New" shortcut="Ctrl+N" disabledReason="No server contract in this prototype" />
        <RibbonButton icon={Pencil} label="Edit" shortcut="Alt+E" disabledReason="Records are read-only synthetic samples" />
        <RibbonButton
          icon={ShieldCheck}
          label="Verify"
          shortcut="F9"
          disabledReason="Verification must write an audited event on the server"
        />
        <span className="mx-1 h-5 w-px bg-slate-200" aria-hidden />
        <RibbonButton icon={RefreshCw} label="Refresh" shortcut="F5" onClick={onRefresh} />
        <RibbonButton
          icon={Download}
          label="Export"
          shortcut="Ctrl+E"
          onClick={onExport}
          disabledReason={exportDisabledReason ?? 'No authorised rows in the current filter'}
        />
        <RibbonButton icon={HelpCircle} label="Help" shortcut="F1" onClick={onHelp} />

        <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
          <label htmlFor="infrastructure-5-search" className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Filter
          </label>
          <div className="relative w-full max-w-[260px]">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <Input
              id="infrastructure-5-search"
              value={filter}
              onChange={(event) => onFilterChange(event.target.value)}
              placeholder="Search this register (Ctrl+F)"
              className="h-7 rounded-[2px] pl-7 text-xs"
            />
          </div>
          <div className="flex items-center gap-1.5">
            <label htmlFor="infrastructure-5-workspace" className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Workspace
            </label>
            <select
              id="infrastructure-5-workspace"
              value={workspace.id}
              onChange={(event) => onWorkspaceChange(event.target.value)}
              className="h-7 max-w-[220px] rounded-[2px] border border-slate-300 bg-white px-1.5 text-xs font-medium text-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0E7490]"
            >
              {INFRASTRUCTURE_WORKSPACES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 bg-slate-50 px-2 py-1 text-[11px] text-slate-600">
        <span className="font-semibold uppercase tracking-wider text-slate-500">Workflow</span>
        {workspace.workflow.map((step, index) => (
          <span key={step} className="flex items-center gap-1.5">
            <span className="flex h-4 w-4 items-center justify-center rounded-full border border-[#0E7490]/40 bg-white text-[9px] font-bold text-[#0E7490]">
              {index + 1}
            </span>
            {step}
          </span>
        ))}
        <span className="ml-auto text-[10px] text-slate-500">
          New, Edit and Verify are disabled in the prototype — no server contract, no audited write path.
        </span>
      </div>
    </div>
  );
}
