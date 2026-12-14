'use client';

import { useLanguage } from '@/context/language-context';

import * as React from 'react';
import { useMemo, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Search, Compass, ArrowUpRight, Star } from 'lucide-react';
import {
  MAIN_MENU_GROUPS,
  searchDesktopFeatures,
  type DesktopFeature,
  type MainMenuGroupId,
} from '@/lib/desktop-feature-registry';
import { isDesktopCommandVisible } from '@/lib/desktop-command-registry';
import type { PortalId } from '@/lib/portal-registry';
import { cn } from '@/lib/utils';

interface SgpcExplorerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  portalId?: PortalId | 'unknown' | null;
  pinnedCodes?: string[];
  onTogglePinCode?: (code: string) => void;
  onSelectFeature: (feature: DesktopFeature) => void;
}

export function SgpcExplorerDialog({
  open,
  onOpenChange,
  portalId,
  pinnedCodes = [],
  onTogglePinCode,
  onSelectFeature,
}: SgpcExplorerDialogProps) {
  const { isPunjabi } = useLanguage();
  const [query, setQuery] = useState('');
  const [selectedGroup, setSelectedGroup] = useState<MainMenuGroupId | 'all'>('all');

  const results = useMemo(() => {
    const matched = searchDesktopFeatures(query, portalId).filter(({ route }) => isDesktopCommandVisible(route));
    if (selectedGroup === 'all') return matched;
    return matched.filter((f) => f.category === selectedGroup);
  }, [query, portalId, selectedGroup]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl p-0 overflow-hidden border-[#D4A843]/40 bg-[#0A1D37] text-slate-100 rounded-2xl shadow-2xl">
        <DialogHeader className="px-6 py-4 bg-gradient-to-r from-[#071426] via-[#102D50] to-[#0A1D37] border-b border-[#D4A843]/30">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-[#D4A843]/20 border border-[#D4A843]/40 flex items-center justify-center text-[#F8D26A]">
                <Compass className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle className="text-base font-black text-white">
                  SGPC Explorer — All Modules &amp; Functions
                </DialogTitle>
                <p className="text-[11px] text-slate-300">
                  Auto-generated from the Central Desktop Feature Registry ({results.length} authorized functions)
                </p>
              </div>
            </div>
            <Badge className="bg-[#D4A843] text-[#0A1D37] font-mono font-black text-[10px]">
              Ctrl+Shift+E
            </Badge>
          </div>
        </DialogHeader>

        <div className="p-4 space-y-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search any module, tab, report, Punjabi head, or code (e.g. salary audit, tally, fee, examination)..."
              className="pl-9 bg-[#071426] border-white/15 text-white placeholder:text-slate-400 h-10 text-xs"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedGroup('all')}
              className={cn(
                'px-3 py-1 rounded-lg text-xs font-semibold shrink-0 transition-colors',
                selectedGroup === 'all'
                  ? 'bg-[#D4A843] text-[#0A1D37] font-bold'
                  : 'bg-white/5 text-slate-300 hover:bg-white/10'
              )}
            >
              All ({searchDesktopFeatures(query, portalId).length})
            </button>
            {MAIN_MENU_GROUPS.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setSelectedGroup(g.id)}
                className={cn(
                  'px-3 py-1 rounded-lg text-xs font-semibold shrink-0 transition-colors',
                  selectedGroup === g.id
                    ? 'bg-[#D4A843] text-[#0A1D37] font-bold'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10'
                )}
              >
                {g.label}
              </button>
            ))}
          </div>

          <div className="max-h-[420px] overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2 pr-1">
            {results.map((feat) => {
              const pinned = pinnedCodes.includes(feat.code);
              return (
                <div
                  key={feat.id}
                  onClick={() => {
                    onSelectFeature(feat);
                    onOpenChange(false);
                  }}
                  className="group flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#071426]/80 px-3 py-2.5 cursor-pointer hover:border-[#D4A843]/60 hover:bg-[#102D50]/70 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] font-black px-1.5 py-0.5 rounded bg-[#D4A843]/20 text-[#F8D26A]">
                        {feat.code}
                      </span>
                      <span className="text-xs font-bold text-white truncate">{isPunjabi ? feat.punjabiTitle || feat.title : feat.title}</span>
                    </div>
                    <div className="text-[11px] text-slate-400 truncate mt-0.5">
                      {feat.module}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {feat.shortcut && (
                      <span className="text-[10px] font-mono text-slate-300 bg-white/5 px-1.5 py-0.5 rounded">
                        {feat.shortcut}
                      </span>
                    )}
                    {onTogglePinCode && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onTogglePinCode(feat.code);
                        }}
                        className={cn('p-1 rounded hover:bg-white/10', pinned ? 'text-[#F8D26A]' : 'text-slate-500')}
                        title={pinned ? 'Unpin from Favorites' : 'Pin to Favorites'}
                      >
                        <Star className="h-3.5 w-3.5" fill={pinned ? 'currentColor' : 'none'} />
                      </button>
                    )}
                    <ArrowUpRight className="h-3.5 w-3.5 text-slate-400 group-hover:text-[#F8D26A]" />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
