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

const WORKSPACE_GROUPS: Array<{ id: string; label: string; ids: string[] }> = [
  { id: 'property', label: 'Campus & Property', ids: ['command-centre', 'campus-atlas', 'property-dossier', 'building-explorer', 'space-planner'] },
  { id: 'facilities', label: 'Facilities', ids: ['academic-facilities', 'residential-dining', 'utilities-control-room', 'digital-infrastructure', 'safety-accessibility'] },
  { id: 'assets', label: 'Assets & Maintenance', ids: ['asset-lifecycle', 'maintenance-dispatch', 'preventive-maintenance'] },
  { id: 'projects', label: 'Projects & Tenders', ids: ['engineering-studio', 'tender-desk', 'project-control', 'measurement-billing', 'capital-handover'] },
  { id: 'governance', label: 'Governance', ids: ['compliance-desk', 'inspection-studio', 'development-planner', 'central-command'] },
  { id: 'docs', label: 'Reports & Sync', ids: ['document-studio', 'report-designer', 'integration-diagnostics'] },
];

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
        'h-8 gap-1.5 rounded-[3px] px-2.5 text-[11px] font-semibold tracking-wide text-[#172B45]',
        'hover:bg-[#E8EEF5] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0E7490]',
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
 * Clean Desktop 6.0 tabbed command bar for Infrastructure workspaces.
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
  const activeGroup =
    WORKSPACE_GROUPS.find((g) => g.ids.includes(workspace.id)) ?? WORKSPACE_GROUPS[0];
  const groupWorkspaces = activeGroup.ids
    .map((id) => INFRASTRUCTURE_WORKSPACES.find((w) => w.id === id))
    .filter((w): w is InfrastructureWorkspace => Boolean(w));

  return (
    <div className="rounded-md border border-[#CBD5E1] bg-white shadow-xs overflow-hidden">
      {/* Primary Module Group Tabs (Desktop 6.0 clean segmented style) */}
      <div
        role="tablist"
        aria-label="Infrastructure sections"
        className="sgpc-desktop-tabs-list flex items-center gap-1 overflow-x-auto border-b border-[#CBD5E1] bg-[#F1F4F8] px-2 py-1.5"
      >
        {WORKSPACE_GROUPS.map((group) => {
          const isGroupActive = group.id === activeGroup.id;
          return (
            <button
              key={group.id}
              type="button"
              role="tab"
              aria-selected={isGroupActive}
              data-state={isGroupActive ? 'active' : 'inactive'}
              onClick={() => onWorkspaceChange(group.ids[0])}
              className={cn(
                'sgpc-desktop-tabs-trigger shrink-0 rounded-[4px] px-3 py-1 text-xs font-semibold transition-[color,background-color,box-shadow] duration-100',
                isGroupActive
                  ? 'bg-[#102D50] text-white shadow-xs'
                  : 'text-[#52657C] hover:bg-white/70 hover:text-[#172B45]',
              )}
            >
              {group.label}
            </button>
          );
        })}
      </div>

      {/* Sub-Tabs for Active Section */}
      <div
        role="tablist"
        aria-label={`${activeGroup.label} workspaces`}
        className="flex items-center gap-1 overflow-x-auto border-b border-[#E2E8F0] bg-white px-2.5 pt-1"
      >
        {groupWorkspaces.map((item) => {
          const isActive = item.id === workspace.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onWorkspaceChange(item.id)}
              className={cn(
                'shrink-0 border-b-2 px-3 py-1.5 text-xs font-semibold transition-[color,border-color] duration-100',
                isActive
                  ? 'border-[#D4A843] text-[#102D50]'
                  : 'border-transparent text-[#52657C] hover:border-slate-300 hover:text-[#172B45]',
              )}
            >
              {item.title}
            </button>
          );
        })}
      </div>

      {/* Contextual Action & Filter Row */}
      <div className="flex flex-wrap items-center gap-1 px-2 py-1 bg-[#FAFBFD]">
        <RibbonButton icon={Plus} label="New" shortcut="Ctrl+N" disabledReason="Awaiting live institutional infrastructure provider" />
        <RibbonButton icon={Pencil} label="Edit" shortcut="Alt+E" disabledReason="Awaiting live institutional infrastructure provider" />
        <RibbonButton
          icon={ShieldCheck}
          label="Verify"
          shortcut="F9"
          disabledReason="Verification requires an audited server endpoint"
        />
        <span className="mx-1 h-5 w-px bg-slate-200" aria-hidden />
        <RibbonButton icon={RefreshCw} label="Refresh" shortcut="F5" onClick={onRefresh} />
        <RibbonButton
          icon={Download}
          label="Export"
          shortcut="Ctrl+E"
          onClick={onExport}
          disabledReason={exportDisabledReason}
        />
        <RibbonButton icon={HelpCircle} label="Help" shortcut="F1" onClick={onHelp} />

        <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
          <div className="relative w-full max-w-[260px]">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <Input
              id="infrastructure-5-search"
              value={filter}
              onChange={(event) => onFilterChange(event.target.value)}
              placeholder="Search register (Ctrl+F)"
              className="h-7 rounded-[3px] pl-7 text-xs bg-white"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
