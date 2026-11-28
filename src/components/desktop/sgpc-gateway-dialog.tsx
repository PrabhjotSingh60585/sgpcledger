'use client';

import * as React from 'react';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Search, Command } from 'lucide-react';
import { searchGatewayCommands, type GatewayCommand } from '@/lib/desktop-command-registry';

interface SgpcGatewayDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelectCommand?: (cmd: GatewayCommand) => void;
}

export function SgpcGatewayDialog({
  open,
  onOpenChange,
  onSelectCommand,
}: SgpcGatewayDialogProps) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);

  const results = useMemo(() => searchGatewayCommands(query), [query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query, open]);

  const execute = (cmd: GatewayCommand) => {
    onOpenChange(false);
    setQuery('');
    if (onSelectCommand) {
      onSelectCommand(cmd);
    } else {
      router.push(cmd.path);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (results.length ? (prev + 1) % results.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) =>
        results.length ? (prev - 1 + results.length) % results.length : 0
      );
    } else if (e.key === 'Enter' && results[selectedIndex]) {
      e.preventDefault();
      execute(results[selectedIndex]);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl p-0 overflow-hidden border-[#102D50]/30">
        <DialogHeader className="px-4 py-3 bg-[#102D50] text-white">
          <DialogTitle className="text-sm font-semibold flex items-center justify-between">
            <span className="flex items-center gap-2">
              <Command className="h-4 w-4 text-[#D4A843]" />
              SGPC Gateway — Open any authorised module
            </span>
            <Badge className="bg-[#D4A843]/20 text-[#D4A843] border-[#D4A843]/40 text-[10px]">
              Ctrl + K
            </Badge>
          </DialogTitle>
        </DialogHeader>
        <div className="p-3 border-b bg-[#F1F4F8]">
          <div className="relative">
            <Search className="h-4 w-4 absolute left-3 top-2.5 text-slate-400" />
            <Input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Type DB for Day Book, TB for Trial Balance, SC for Salary Calculator, BP for Budget..."
              className="pl-9 h-9 text-xs bg-white border-[#D5DFE9]"
            />
          </div>
        </div>
        <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 bg-white">
          {results.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              No matching SGPC Gateway command found.
            </div>
          ) : (
            results.map((cmd, idx) => (
              <button
                key={cmd.code}
                type="button"
                onClick={() => execute(cmd)}
                className={`w-full px-4 py-2 text-left flex items-center justify-between text-xs transition-colors ${
                  idx === selectedIndex
                    ? 'bg-[#102D50] text-white'
                    : 'hover:bg-slate-50 text-[#172B45]'
                }`}
              >
                <div className="flex items-center gap-3">
                  <span
                    className={`inline-flex items-center justify-center w-8 h-6 rounded text-[11px] font-bold font-mono ${
                      idx === selectedIndex
                        ? 'bg-[#D4A843] text-[#102D50]'
                        : 'bg-[#102D50]/10 text-[#102D50]'
                    }`}
                  >
                    {cmd.code}
                  </span>
                  <div>
                    <div className="font-semibold">{cmd.label}</div>
                    {cmd.punjabiLabel && (
                      <div
                        className={`text-[11px] ${
                          idx === selectedIndex ? 'text-slate-200' : 'text-slate-500'
                        }`}
                      >
                        {cmd.punjabiLabel}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`text-[11px] ${
                      idx === selectedIndex ? 'text-slate-200' : 'text-slate-400'
                    }`}
                  >
                    {cmd.module}
                  </span>
                  {cmd.shortcut && (
                    <Badge variant="outline" className="text-[10px] font-mono">
                      {cmd.shortcut}
                    </Badge>
                  )}
                </div>
              </button>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
