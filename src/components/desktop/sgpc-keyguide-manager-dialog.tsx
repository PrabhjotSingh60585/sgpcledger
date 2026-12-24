'use client';

import * as React from 'react';
import {
  detectShortcutConflicts,
  getThreeLevelShortcuts,
  type DesktopShortcutEntry,
  type ShortcutLevel,
} from '@/lib/desktop-feature-registry';
import type { PortalId } from '@/lib/portal-registry';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { AlertTriangle, Keyboard, RotateCcw, Search } from 'lucide-react';

interface SgpcKeyGuideManagerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  portalId?: PortalId | 'unknown' | null;
  customShortcuts: Record<string, string>;
  onUpdateCustomShortcuts: (next: Record<string, string>) => void;
  onNavigate?: (route: string) => void;
}

export function SgpcKeyGuideManagerDialog({
  open,
  onOpenChange,
  portalId,
  customShortcuts,
  onUpdateCustomShortcuts,
  onNavigate,
}: SgpcKeyGuideManagerDialogProps) {
  const [levelFilter, setLevelFilter] = React.useState<'all' | ShortcutLevel>('all');
  const [search, setSearch] = React.useState('');
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [draftCombo, setDraftCombo] = React.useState('');

  const entries = React.useMemo(
    () => getThreeLevelShortcuts(portalId, customShortcuts),
    [portalId, customShortcuts]
  );

  const conflicts = React.useMemo(() => detectShortcutConflicts(entries), [entries]);
  const conflictMap = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const c of conflicts) {
      for (const e of c.entries) {
        map.set(e.id, c.entries.length);
      }
    }
    return map;
  }, [conflicts]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((e) => {
      if (levelFilter !== 'all' && e.level !== levelFilter) return false;
      if (!q) return true;
      return (
        e.label.toLowerCase().includes(q) ||
        e.effectiveShortcut.toLowerCase().includes(q) ||
        e.module.toLowerCase().includes(q) ||
        e.description.toLowerCase().includes(q)
      );
    });
  }, [entries, levelFilter, search]);

  const saveEdit = (entry: DesktopShortcutEntry) => {
    const clean = draftCombo.trim();
    if (!clean) {
      const copy = { ...customShortcuts };
      delete copy[entry.id];
      onUpdateCustomShortcuts(copy);
    } else {
      onUpdateCustomShortcuts({ ...customShortcuts, [entry.id]: clean });
    }
    setEditingId(null);
    setDraftCombo('');
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Keyboard className="h-5 w-5 text-[#102D50]" />
            SGPC Ledger KeyGuide 4.1 — 3-Level Shortcut Architecture
          </DialogTitle>
          <DialogDescription>
            Global, Module, and Contextual shortcuts with live conflict detection and custom key bindings.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {(['all', 'global', 'module', 'contextual'] as const).map((lvl) => (
              <Button
                key={lvl}
                size="sm"
                variant={levelFilter === lvl ? 'default' : 'outline'}
                onClick={() => setLevelFilter(lvl)}
                className="h-8 text-xs capitalize"
              >
                {lvl === 'all' ? `All (${entries.length})` : `${lvl} (${entries.filter((e) => e.level === lvl).length})`}
              </Button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <div className="relative w-56">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                className="h-8 pl-8 text-xs"
                placeholder="Search shortcut or action…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <Button
              size="sm"
              variant="outline"
              className="h-8 text-xs"
              onClick={() => onUpdateCustomShortcuts({})}
              disabled={!Object.keys(customShortcuts).length}
            >
              <RotateCcw className="mr-1 h-3.5 w-3.5" /> Reset
            </Button>
          </div>
        </div>

        {conflicts.length > 0 && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-900">
            <AlertTriangle className="mr-1.5 inline h-4 w-4 text-amber-600" />
            <b>{conflicts.length} Shortcut Conflict(s) Detected:</b>{' '}
            {conflicts
              .slice(0, 3)
              .map((c) => `${c.shortcut.toUpperCase()} (${c.entries.map((e) => e.label).join(' / ')})`)
              .join(' · ')}
          </div>
        )}

        <div className="flex-1 overflow-y-auto rounded-xl border">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-slate-100 text-left text-[11px] uppercase text-slate-600">
              <tr>
                <th className="p-2.5">Level</th>
                <th className="p-2.5">Action / Command</th>
                <th className="p-2.5">Module</th>
                <th className="p-2.5">Shortcut</th>
                <th className="p-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((entry) => {
                const hasConflict = conflictMap.has(entry.id);
                const isEditing = editingId === entry.id;
                return (
                  <tr key={entry.id} className="border-t hover:bg-slate-50">
                    <td className="p-2.5">
                      <Badge
                        variant={
                          entry.level === 'global'
                            ? 'default'
                            : entry.level === 'contextual'
                              ? 'secondary'
                              : 'outline'
                        }
                        className="capitalize text-[10px]"
                      >
                        {entry.level}
                      </Badge>
                    </td>
                    <td className="p-2.5">
                      <div className="font-semibold text-slate-900">{entry.label}</div>
                      <div className="text-[11px] text-slate-500">{entry.description}</div>
                    </td>
                    <td className="p-2.5 text-slate-600">{entry.module}</td>
                    <td className="p-2.5">
                      {isEditing ? (
                        <div className="flex items-center gap-1">
                          <Input
                            autoFocus
                            className="h-7 w-28 font-mono text-xs"
                            value={draftCombo}
                            placeholder="e.g. Ctrl+Shift+M"
                            onChange={(e) => setDraftCombo(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') saveEdit(entry);
                              if (e.key === 'Escape') setEditingId(null);
                            }}
                          />
                          <Button size="sm" className="h-7 px-2 text-[11px]" onClick={() => saveEdit(entry)}>
                            Save
                          </Button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <kbd
                            className={`rounded border px-2 py-0.5 font-mono text-[11px] font-bold ${
                              hasConflict
                                ? 'border-amber-400 bg-amber-100 text-amber-900'
                                : 'border-slate-300 bg-slate-100 text-slate-800'
                            }`}
                          >
                            {entry.effectiveShortcut}
                          </kbd>
                          {hasConflict && (
                            <span title="Conflict detected">
                              <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="p-2.5 text-right space-x-1">
                      {entry.route && onNavigate && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-[11px]"
                          onClick={() => {
                            onNavigate(entry.route!);
                            onOpenChange(false);
                          }}
                        >
                          Open
                        </Button>
                      )}
                      {entry.editable && !isEditing && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 px-2 text-[11px]"
                          onClick={() => {
                            setEditingId(entry.id);
                            setDraftCombo(entry.effectiveShortcut);
                          }}
                        >
                          Edit
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </DialogContent>
    </Dialog>
  );
}
