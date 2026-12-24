'use client';

import * as React from 'react';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Search, Command, Star, Clock, BookOpen, FileBarChart2, Hash } from 'lucide-react';
import {
  SGPC_GATEWAY_COMMANDS,
  gatewayShortcut,
  isDesktopCommandVisible,
  isCommandAuthorizedForPortal,
  searchGatewayCommands,
  type GatewayCommand,
} from '@/lib/desktop-command-registry';
import { INVENTORY_18_REGISTERS } from '@/lib/inventory/inventory-register-service';
import { TRANSPORT_13_REGISTERS } from '@/lib/transport/transport-register-service';
import { getUnifiedReportCatalog } from '@/lib/reporting/unified-report-catalog';
import { resolvePortalIdSafe, type PortalId } from '@/lib/portal-registry';
import { getStoredJournalVouchers } from '@/lib/accounts-store';
import { useData } from '@/context/data-context';
import { isElectronDesktopRuntime } from '@/lib/desktop-preferences';
import { maskAccountNumber } from '@/lib/security/masking';

type GatewayFilterScope = 'all' | 'commands' | 'vouchers' | 'staff' | 'reports' | 'recent' | 'pinned';

interface GatewayResultEntry {
  id: string;
  code: string;
  label: string;
  punjabiLabel?: string;
  subtitle: string;
  path: string;
  shortcut?: string;
  kind: 'command' | 'register' | 'report' | 'record';
  recordCategory?: 'voucher' | 'staff' | 'student' | 'account';
  baseCommand?: GatewayCommand;
}

const FILTER_TABS: Array<{ id: GatewayFilterScope; label: string }> = [
  { id: 'all', label: 'All results' },
  { id: 'commands', label: 'Commands' },
  { id: 'vouchers', label: 'Vouchers' },
  { id: 'staff', label: 'Staff' },
  { id: 'reports', label: 'Reports' },
  { id: 'recent', label: 'Recent' },
  { id: 'pinned', label: 'Pinned' },
];

interface SgpcGatewayDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelectCommand?: (cmd: GatewayCommand) => void;
  pinnedCodes?: string[];
  recentCodes?: string[];
  onTogglePinCode?: (code: string) => void;
}

export function SgpcGatewayDialog({
  open,
  onOpenChange,
  onSelectCommand,
  pinnedCodes = [],
  recentCodes = [],
  onTogglePinCode,
}: SgpcGatewayDialogProps) {
  const router = useRouter();
  const {
    currentUserRole,
    currentUserProfile,
    bills = [],
    studentReceipts = [],
    employees = [],
    students = [],
    accounts = [],
    expenses = [],
  } = useData();
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [filterScope, setFilterScope] = useState<GatewayFilterScope>('all');
  const [selectedIndex, setSelectedIndex] = useState(0);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query), 110);
    return () => window.clearTimeout(timer);
  }, [query]);

  const portalId: PortalId | 'unknown' = resolvePortalIdSafe(
    currentUserRole,
    currentUserProfile?.role
  );

  const unifiedReports = useMemo(() => getUnifiedReportCatalog(), []);
  const journalVouchers = useMemo(() => getStoredJournalVouchers(), [open]);

  const results = useMemo<GatewayResultEntry[]>(() => {
    const q = debouncedQuery.trim().toLowerCase();
    const entries: GatewayResultEntry[] = [];

    // 1. Authorized Core & Module Commands
    const desktop = isElectronDesktopRuntime();
    const cmds = searchGatewayCommands(debouncedQuery, portalId).filter((command) =>
      desktop ? isDesktopCommandVisible(command.path) : command.code !== 'PL'
    );
    for (const c of cmds) {
      entries.push({
        id: `cmd:${c.code}`,
        code: c.code,
        label: c.label,
        punjabiLabel: c.punjabiLabel,
        subtitle: `Command · ${c.module}`,
        path: c.path,
        shortcut: c.shortcut,
        kind: 'command',
        baseCommand: c,
      });
    }

    const canOperational = portalId !== 'unknown' && portalId !== 'developer' && portalId !== 'student';
    const allowDeepCategories = q.length >= 2 || filterScope === 'vouchers' || filterScope === 'staff' || filterScope === 'reports';

    // 2. Inventory 18 Registers & Transport 13 Registers (only when query present or authorized)
    if (canOperational && allowDeepCategories) {
      const canUse = (code: string) => SGPC_GATEWAY_COMMANDS.some((command) => command.code === code && isCommandAuthorizedForPortal(command, portalId));
      if (q.length >= 2) {
        for (const reg of canUse('IR') ? INVENTORY_18_REGISTERS : []) {
          const code = `IR${reg.number}`;
          if (
            reg.title.toLowerCase().includes(q) ||
            reg.punjabiTitle.toLowerCase().includes(q) ||
            code.toLowerCase().includes(q) || `inv${reg.number}`.includes(q) ||
            'inventory'.includes(q) ||
            'register'.includes(q)
          ) {
            entries.push({
              id: `invreg:${reg.id}`,
              code,
              label: `${reg.number}. ${reg.title}`,
              punjabiLabel: reg.punjabiTitle,
              subtitle: 'Inventory 18 Registers',
              path: `/dashboard/inventory?tab=digital-registers&register=${reg.id}`,
              shortcut: gatewayShortcut(code),
              kind: 'register',
            });
          }
        }

        for (const reg of canUse('VL') ? TRANSPORT_13_REGISTERS : []) {
          const code = `TR${reg.number}`;
          if (
            reg.title.toLowerCase().includes(q) ||
            reg.punjabiTitle.toLowerCase().includes(q) ||
            code.toLowerCase().includes(q) ||
            'transport'.includes(q) ||
            'logbook'.includes(q)
          ) {
            entries.push({
              id: `trreg:${reg.id}`,
              code,
              label: `${reg.number}. ${reg.title}`,
              punjabiLabel: reg.punjabiTitle,
              subtitle: 'Transport 13 Registers',
              path: `/dashboard/fleet?tab=logbook_registers&register=${reg.id}`,
              shortcut: gatewayShortcut(code),
              kind: 'register',
            });
          }
        }
      }

      // 3. Central Unified Reports
      for (const rpt of canUse('RC') ? unifiedReports : []) {
        const code = `R-${rpt.id.toUpperCase()}`;
        if (rpt.adminOnly && portalId !== 'auditor' && portalId !== 'secretary_education') {
          continue;
        }
        if (
          !q ||
          code.toLowerCase().includes(q) || rpt.title.toLowerCase().includes(q) ||
          (rpt.punjabiTitle && rpt.punjabiTitle.toLowerCase().includes(q)) ||
          rpt.category.toLowerCase().includes(q)
        ) {
          entries.push({
            id: `rpt:${rpt.id}`,
            code,
            label: rpt.title,
            punjabiLabel: rpt.punjabiTitle,
            subtitle: `Report · ${rpt.category}`,
            path: `/dashboard/reports?reportId=${encodeURIComponent(rpt.id)}`,
            shortcut: gatewayShortcut(code),
            kind: 'report',
          });
        }
      }

      // 4. Authorized Record, Ledger Account, Voucher & Student Search (strictly within user's authorized branch dataset & masked identifiers)
      if (allowDeepCategories) {
        let recHits = 0;
        if (q.length >= 2) {
          for (const acc of accounts) {
            const accCode = String(acc.code || '');
            const accName = String(acc.name || '');
            const accPa = String(acc.punjabiName || '');
            if (
              accCode.toLowerCase().includes(q) ||
              accName.toLowerCase().includes(q) ||
              accPa.toLowerCase().includes(q)
            ) {
              entries.push({
                id: `acc:${acc.id}`,
                code: accCode || 'ACC',
                label: `${accCode ? `${accCode} · ` : ''}${accName}`,
                punjabiLabel: accPa || undefined,
                subtitle: `Ledger Account · ${acc.category}`,
                path: `/dashboard/accounts?tab=general_ledger&accountId=${encodeURIComponent(acc.id)}`,
                kind: 'record',
                recordCategory: 'account',
              });
              recHits++;
              if (recHits >= 4) break;
            }
          }
        }
        for (const jv of journalVouchers) {
          const vNo = String(jv.voucherNumber || jv.referenceNumber || jv.id || '');
          const narration = String(jv.narration || '');
          if (!q || vNo.toLowerCase().includes(q) || narration.toLowerCase().includes(q)) {
            entries.push({
              id: `jv:${jv.id}`,
              code: 'JV',
              label: `Voucher #${vNo}${narration ? ` — ${narration.slice(0, 48)}` : ''}`,
              subtitle: `Journal Voucher · Rs ${Number(jv.totalDebit || 0).toLocaleString('en-IN')}`,
              path: `/dashboard/accounts?tab=vouchers&search=${encodeURIComponent(vNo)}`,
              kind: 'record',
              recordCategory: 'voucher',
            });
            recHits++;
            if (recHits >= 10) break;
          }
        }
        let expHits = 0;
        for (const exp of expenses) {
          const desc = String((exp as any).description || (exp as any).accountHead || '');
          const vNo = String((exp as any).voucherNo || (exp as any).referenceNumber || exp.id || '');
          if (!q || vNo.toLowerCase().includes(q) || desc.toLowerCase().includes(q)) {
            entries.push({
              id: `exp:${exp.id}`,
              code: 'EXP',
              label: `Voucher ${vNo ? `#${vNo}` : ''} — ${desc || 'Expense'}`,
              subtitle: `Voucher / Expense · Rs ${Number((exp as any).amount || 0).toLocaleString('en-IN')}`,
              path: `/dashboard/accounts?tab=day_book&recordId=${encodeURIComponent(exp.id)}&search=${encodeURIComponent(desc || vNo)}`,
              kind: 'record',
              recordCategory: 'voucher',
            });
            expHits++;
            if (expHits >= 8) break;
          }
        }
        if (q.length >= 2) {
          let stuHits = 0;
          for (const stu of students) {
            const stuName = String(stu.name || '');
            const admNo = String(stu.admissionNo || stu.id || '');
            const classLabel = [stu.className, stu.section].filter(Boolean).join(' ');
            if (stuName.toLowerCase().includes(q) || admNo.toLowerCase().includes(q)) {
              entries.push({
                id: `stu:${stu.id}`,
                code: 'STU',
                label: `${stuName}${admNo ? ` (${admNo})` : ''}`,
                subtitle: `Student Record${classLabel ? ` · ${classLabel}` : ''}`,
                path: `/dashboard/student-management?recordId=${encodeURIComponent(stu.id)}&search=${encodeURIComponent(admNo || stuName)}`,
                kind: 'record',
                recordCategory: 'student',
              });
              stuHits++;
              if (stuHits >= 6) break;
            }
          }
          let rcptHits = 0;
          for (const r of studentReceipts) {
            const recNo = String(r.receiptNumber || r.id || '');
            const name = String(r.studentName || '');
            if (recNo.toLowerCase().includes(q) || name.toLowerCase().includes(q)) {
              entries.push({
                id: `rcpt:${r.id}`,
                code: 'REC',
                label: `Receipt #${recNo} — ${name || 'Student'}`,
                subtitle: `Fee Record · Rs ${Number(r.amount || 0).toLocaleString('en-IN')}`,
                path: `/dashboard/fee-management?tab=collect&recordId=${encodeURIComponent(r.id)}&search=${encodeURIComponent(recNo || name)}`,
                kind: 'record',
                recordCategory: 'voucher',
              });
              rcptHits++;
              if (rcptHits >= 6) break;
            }
          }
          let billHits = 0;
          for (const b of bills) {
            const billNo = String((b as any).billNumber || (b as any).billNo || b.id || '');
            const vendor = String((b as any).vendorName || (b as any).partyName || '');
            if (billNo.toLowerCase().includes(q) || vendor.toLowerCase().includes(q)) {
              entries.push({
                id: `bill:${b.id}`,
                code: 'BIL',
                label: `Bill #${billNo}${vendor ? ` — ${vendor}` : ''}`,
                subtitle: `Bill Management · Rs ${Number(b.amount || 0).toLocaleString('en-IN')}`,
                path: `/dashboard/bill-management?recordId=${encodeURIComponent(b.id)}&search=${encodeURIComponent(billNo)}`,
                kind: 'record',
                recordCategory: 'voucher',
              });
              billHits++;
              if (billHits >= 6) break;
            }
          }
        }
        for (const emp of employees) {
          const empName = String(emp.name || '');
          const empCode = String(emp.employeeId || emp.id || '');
          if (!q || empName.toLowerCase().includes(q) || empCode.toLowerCase().includes(q)) {
            const maskedAc = (emp as any).accountNumber ? ` · A/C ${maskAccountNumber((emp as any).accountNumber)}` : '';
            entries.push({
              id: `emp:${emp.id}`,
              code: 'EMP',
              label: `${empName} (${empCode})`,
              subtitle: `Staff Dossier · ${emp.designation || 'Employee'}${maskedAc}`,
              path: `/dashboard/staff?search=${encodeURIComponent(empName)}`,
              kind: 'record',
              recordCategory: 'staff',
            });
            recHits++;
            if (recHits >= 34) break;
          }
        }
      }
    }

    const pinnedSet = new Set(pinnedCodes);
    const recentOrder = new Map(recentCodes.map((c, i) => [c, i]));

    // Apply Visual 02 FILTER RESULTS scope
    const filteredEntries = entries.filter((entry) => {
      if (filterScope === 'all') return true;
      if (filterScope === 'commands') return entry.kind === 'command' || entry.kind === 'register';
      if (filterScope === 'vouchers') return entry.recordCategory === 'voucher' || entry.recordCategory === 'account';
      if (filterScope === 'staff') return entry.recordCategory === 'staff';
      if (filterScope === 'reports') return entry.kind === 'report';
      if (filterScope === 'recent') return recentOrder.has(entry.code);
      if (filterScope === 'pinned') return pinnedSet.has(entry.code);
      return true;
    });

    // Prioritize pinned & recent commands when query is empty
    if (!q) {
      filteredEntries.sort((a, b) => {
        const aPin = pinnedSet.has(a.code) ? 0 : 1;
        const bPin = pinnedSet.has(b.code) ? 0 : 1;
        if (aPin !== bPin) return aPin - bPin;
        const aRec = recentOrder.get(a.code) ?? 999;
        const bRec = recentOrder.get(b.code) ?? 999;
        return aRec - bRec;
      });
    } else {
      filteredEntries.sort((a, b) => Number(b.code.toLowerCase() === q) - Number(a.code.toLowerCase() === q));
    }

    return filteredEntries.slice(0, 60);
  }, [debouncedQuery, filterScope, portalId, pinnedCodes, recentCodes, unifiedReports, accounts, journalVouchers, expenses, students, studentReceipts, bills, employees]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [debouncedQuery, filterScope, open]);

  const execute = (entry: GatewayResultEntry) => {
    onOpenChange(false);
    setQuery('');
    if (entry.baseCommand && onSelectCommand) {
      onSelectCommand(entry.baseCommand);
    } else if (onSelectCommand) {
      onSelectCommand({
        code: entry.code,
        label: entry.label,
        punjabiLabel: entry.punjabiLabel,
        module: entry.subtitle,
        category: 'home',
        path: entry.path,
      });
    } else {
      router.push(entry.path);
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
      <DialogContent className="sgpc-v6-dialog sgpc-v6-gateway sm:max-w-2xl p-0 overflow-hidden border-[#D4A843]/40 shadow-2xl">
        <DialogHeader className="sgpc-desktop-dialog-header px-4 py-3 bg-[#0A1D37] text-white border-b border-[#D4A843]/30">
          <DialogTitle className="text-sm font-bold flex items-center justify-between">
            <span className="flex items-center gap-2">
              <Command className="h-4 w-4 text-[#D4A843]" />
              SGPC Ledger Gateway 5.1 — Commands, Vouchers, Staff &amp; Reports
            </span>
            <Badge className="bg-[#D4A843]/20 text-[#F8D26A] border-[#D4A843]/40 text-[10px] font-mono">
              Ctrl + K · Esc
            </Badge>
          </DialogTitle>
        </DialogHeader>

        <div className="sgpc-v6-gateway-search p-3 border-b bg-[#F1F4F8] space-y-2">
          <div className="relative">
            <Search className="h-4 w-4 absolute left-3 top-2.5 text-slate-400" />
            <Input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Go To / Search anything... (slides, tabs, reports, ledgers, vouchers, staff, students)"
              className="pl-9 h-9 text-xs bg-white border-[#D5DFE9] text-[#172B45]"
            />
          </div>
          {!query.trim() && (pinnedCodes.length > 0 || recentCodes.length > 0) && (
            <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-600">
              <Star className="h-3 w-3 text-amber-500" />
              <span className="font-semibold">Pinned:</span>
              {pinnedCodes.map((code) => {
                const cmd = SGPC_GATEWAY_COMMANDS.find((c) => c.code === code);
                if (!cmd) return null;
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() =>
                      execute({
                        id: `pin:${cmd.code}`,
                        code: cmd.code,
                        label: cmd.label,
                        subtitle: cmd.module,
                        path: cmd.path,
                        kind: 'command',
                        baseCommand: cmd,
                      })
                    }
                    className="px-1.5 py-0.5 rounded bg-white border border-slate-300 hover:border-[#102D50] font-mono font-bold text-[#102D50]"
                  >
                    {cmd.code} · {cmd.label}
                  </button>
                );
              })}
              {recentCodes.length > 0 && (
                <span className="ml-2 flex items-center gap-1 text-slate-500">
                  <Clock className="h-3 w-3" /> Recent sorted first
                </span>
              )}
            </div>
          )}
        </div>

        <div className="sgpc-v6-gateway-body grid grid-cols-1 sm:grid-cols-12 max-h-96 bg-white">
          <aside
            aria-label="Gateway result filters"
            className="sm:col-span-3 border-b sm:border-b-0 sm:border-r border-slate-200 bg-slate-50 p-2 space-y-0.5 overflow-y-auto"
          >
            <div className="px-2 py-1 text-[10px] font-black uppercase tracking-wider text-emerald-800">
              FILTER RESULTS
            </div>
            {FILTER_TABS.map((tab) => {
              const active = filterScope === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterScope(tab.id)}
                  data-active={active ? "true" : undefined}
                  className={`sgpc-v6-filter w-full text-left px-2.5 py-1.5 rounded-[2px] text-xs font-medium transition-colors ${
                    active ? 'bg-[#0A1D37] text-white font-bold' : 'text-slate-700 hover:bg-slate-200/70'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </aside>

          <div className="sgpc-v6-gateway-results sm:col-span-9 max-h-96 overflow-y-auto divide-y divide-slate-100 bg-white">
          {results.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No matching authorized command, register, report, or record found.
            </div>
          ) : (
            results.map((entry, idx) => {
              const isPinned = entry.kind === 'command' && pinnedCodes.includes(entry.code);
              return (
                <div
                  key={entry.id}
                  onClick={() => execute(entry)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') execute(entry);
                  }}
                  data-selected={idx === selectedIndex ? "true" : undefined}
                  className={`sgpc-v6-gateway-result w-full px-4 py-2 flex items-center justify-between text-xs cursor-pointer transition-colors ${
                    idx === selectedIndex
                      ? 'bg-[#102D50] text-white'
                      : 'hover:bg-slate-50 text-[#172B45]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`inline-flex items-center justify-center min-w-[2.4rem] px-1.5 h-6 rounded text-[10px] font-bold font-mono shrink-0 ${
                        idx === selectedIndex
                          ? 'bg-[#D4A843] text-[#102D50]'
                          : 'bg-[#102D50]/10 text-[#102D50]'
                      }`}
                    >
                      {entry.code}
                    </span>
                    <div className="min-w-0">
                      <div className="font-semibold truncate flex items-center gap-1.5">
                        {entry.kind === 'register' && <BookOpen className="h-3 w-3 opacity-70 shrink-0" />}
                        {entry.kind === 'report' && <FileBarChart2 className="h-3 w-3 opacity-70 shrink-0" />}
                        {entry.kind === 'record' && <Hash className="h-3 w-3 opacity-70 shrink-0" />}
                        <span className="truncate">{entry.label}</span>
                      </div>
                      {entry.punjabiLabel && (
                        <div
                          className={`text-[11px] truncate ${
                            idx === selectedIndex ? 'text-slate-200' : 'text-slate-500'
                          }`}
                        >
                          {entry.punjabiLabel}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`text-[11px] hidden sm:inline ${
                        idx === selectedIndex ? 'text-slate-200' : 'text-slate-400'
                      }`}
                    >
                      {entry.subtitle}
                    </span>
                    {entry.shortcut && (
                      <Badge variant="outline" className="text-[10px] font-mono">
                        {entry.shortcut}
                      </Badge>
                    )}
                    {entry.kind === 'command' && onTogglePinCode && (
                      <button
                        type="button"
                        title={isPinned ? 'Unpin favourite' : 'Pin favourite'}
                        onClick={(ev) => {
                          ev.stopPropagation();
                          onTogglePinCode(entry.code);
                        }}
                        className="p-1 rounded hover:bg-white/15"
                      >
                        <Star
                          className={`h-3.5 w-3.5 ${
                            isPinned ? 'fill-[#D4A843] text-[#D4A843]' : 'opacity-45'
                          }`}
                        />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
