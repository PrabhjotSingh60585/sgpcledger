'use client';

import * as React from 'react';
import { useEffect, useMemo, useState } from 'react';
import { usePathname, useSearchParams, useRouter } from 'next/navigation';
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

import { useAuthorizedDesktopCommands } from '@/hooks/use-authorized-desktop-commands';
import { useSearchRecords } from '@/hooks/use-search-records';
import { searchPreviewSheet } from '@/lib/preview-sheet-search';
import { indexSearchText, searchScore } from '@/lib/sgpc-search';

interface GatewayResultEntry {
  id: string;
  code: string;
  label: string;
  punjabiLabel?: string;
  subtitle: string;
  path: string;
  shortcut?: string;
  kind: 'command' | 'register' | 'report' | 'record';
  baseCommand?: GatewayCommand;
  openCell?: () => void;
}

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
    currentUser,
    currentUserProfile,
    bills = [],
    studentReceipts = [],
    employees = [],
    students = [],
    accounts = [],
    expenses = [],
  } = useData();
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);

  const portalId: PortalId | 'unknown' = resolvePortalIdSafe(
    currentUserRole,
    currentUserProfile?.role
  );

  const commands = useAuthorizedDesktopCommands();
  const allowed = useMemo(() => new Set(commands.map(item => item.code)), [commands]);
  const pathname = usePathname();
  const params = useSearchParams();
  const recordId = params.get('searchRecord');
  const { records, error } = useSearchRecords(open || Boolean(recordId), commands);
  const selected = recordId ? records.find(record => record.id === recordId && record.path.split('?')[0] === pathname) : undefined;
  const [category, setCategory] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [status, setStatus] = useState('');
  const [limit, setLimit] = useState(60);
  const filtered = Boolean(category || from || to || status);
  useEffect(() => { setLimit(60); setSelectedIndex(0); }, [query, category, from, to, status]);

  const unifiedReports = useMemo(() => getUnifiedReportCatalog(), []);
  const journalVouchers = useMemo(() => getStoredJournalVouchers(), [open]);

  const results = useMemo<GatewayResultEntry[]>(() => {
    const q = query.trim().toLowerCase();
    const entries: GatewayResultEntry[] = [];

    // 1. Authorized Core & Module Commands
    const desktop = isElectronDesktopRuntime();
    const cmds = searchGatewayCommands(query, portalId).filter((command) =>
      allowed.has(command.code) && (desktop ? isDesktopCommandVisible(command.path) : command.code !== 'PL')
    );
    for (const c of cmds) {
      entries.push({
        id: `cmd:${c.code}`,
        code: c.code,
        label: c.label,
        punjabiLabel: c.punjabiLabel,
        subtitle: c.module,
        path: c.path,
        shortcut: c.shortcut,
        kind: 'command',
        baseCommand: c,
      });
    }

    const canOperational = portalId !== 'unknown' && portalId !== 'developer' && portalId !== 'student';

    // 2. Inventory 18 Registers & Transport 13 Registers (only when query present or authorized)
    if (canOperational && q.length >= 2) {
      const canUse = (code: string) => allowed.has(code);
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

      // 3. Central Unified Reports
      for (const rpt of canUse('RC') ? unifiedReports : []) {
        const code = `R-${rpt.id.toUpperCase()}`;
        if (rpt.adminOnly && portalId !== 'auditor' && portalId !== 'secretary_education') {
          continue;
        }
        if (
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

    }

    if (filtered) entries.length = 0;
    if (q || filtered) {
      const terms = indexSearchText(q);
      if ((!category || category === 'Documents') && !from && !to && !status) {
        for(const cell of searchPreviewSheet(currentUser?.uid,terms)) entries.push({
          id:cell.id,label:cell.label,code:'XLS',kind:'record',subtitle:cell.cell,path:'',openCell:cell.open,
        });
      }
      // 4. Authorized Record, Ledger Account, Voucher & Student Search (strictly within user's authorized branch dataset)
      if (q.length >= 2) {
        let recHits = 0;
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
            });
            recHits++;
            if (recHits >= 4) break;
          }
        }
        for (const jv of journalVouchers) {
          const vNo = String(jv.voucherNumber || jv.referenceNumber || jv.id || '');
          const narration = String(jv.narration || '');
          if (vNo.toLowerCase().includes(q) || narration.toLowerCase().includes(q)) {
            entries.push({
              id: `jv:${jv.id}`,
              code: 'JV',
              label: `Voucher #${vNo}${narration ? ` — ${narration.slice(0, 48)}` : ''}`,
              subtitle: `Journal Voucher · Rs ${Number(jv.totalDebit || 0).toLocaleString('en-IN')}`,
              path: `/dashboard/accounts?tab=vouchers&search=${encodeURIComponent(vNo)}`,
              kind: 'record',
            });
            recHits++;
            if (recHits >= 8) break;
          }
        }
        for (const exp of expenses) {
          const desc = String((exp as any).description || (exp as any).accountHead || '');
          const vNo = String((exp as any).voucherNo || (exp as any).referenceNumber || exp.id || '');
          if (vNo.toLowerCase().includes(q) || desc.toLowerCase().includes(q)) {
            entries.push({
              id: `exp:${exp.id}`,
              code: 'EXP',
              label: `Voucher ${vNo ? `#${vNo}` : ''} — ${desc || 'Expense'}`,
              subtitle: `Voucher / Expense · Rs ${Number((exp as any).amount || 0).toLocaleString('en-IN')}`,
              path: `/dashboard/accounts?tab=day_book&search=${encodeURIComponent(desc || vNo)}`,
              kind: 'record',
            });
            recHits++;
            if (recHits >= 11) break;
          }
        }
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
              path: `/dashboard/student-management?search=${encodeURIComponent(admNo || stuName)}`,
              kind: 'record',
            });
            recHits++;
            if (recHits >= 15) break;
          }
        }
        for (const r of studentReceipts) {
          const recNo = String(r.receiptNumber || r.id || '');
          const name = String(r.studentName || '');
          if (recNo.toLowerCase().includes(q) || name.toLowerCase().includes(q)) {
            entries.push({
              id: `rcpt:${r.id}`,
              code: 'REC',
              label: `Receipt #${recNo} — ${name || 'Student'}`,
              subtitle: `Fee Record · Rs ${Number(r.amount || 0).toLocaleString('en-IN')}`,
              path: `/dashboard/fee-management?tab=collect&search=${encodeURIComponent(recNo || name)}`,
              kind: 'record',
            });
            recHits++;
            if (recHits >= 19) break;
          }
        }
        for (const b of bills) {
          const billNo = String((b as any).billNumber || (b as any).billNo || b.id || '');
          const vendor = String((b as any).vendorName || (b as any).partyName || '');
          if (billNo.toLowerCase().includes(q) || vendor.toLowerCase().includes(q)) {
            entries.push({
              id: `bill:${b.id}`,
              code: 'BIL',
              label: `Bill #${billNo}${vendor ? ` — ${vendor}` : ''}`,
              subtitle: `Bill Management · Rs ${Number(b.amount || 0).toLocaleString('en-IN')}`,
              path: `/dashboard/bill-management?search=${encodeURIComponent(billNo)}`,
              kind: 'record',
            });
            recHits++;
            if (recHits >= 23) break;
          }
        }
        for (const emp of employees) {
          const empName = String(emp.name || '');
          const empCode = String(emp.employeeId || emp.id || '');
          if (empName.toLowerCase().includes(q) || empCode.toLowerCase().includes(q)) {
            entries.push({
              id: `emp:${emp.id}`,
              code: 'EMP',
              label: `${empName} (${empCode})`,
              subtitle: `Staff Dossier · ${emp.designation || 'Employee'}`,
              path: `/dashboard/staff?search=${encodeURIComponent(empName)}`,
              kind: 'record',
            });
            recHits++;
            if (recHits >= 27) break;
          }
        }
      }
      const hits = records.flatMap(record => {
        if (category && record.source.category !== category || from && (!record.date || record.date < from) ||
            to && (!record.date || record.date > to) || status && record.status.toLowerCase() !== status.trim().toLowerCase()) return [];
        const score = terms.length ? searchScore(terms, record.words) : 1;
        return score ? [{ record, score }] : [];
      }).sort((a, b) => b.score - a.score || a.record.label.localeCompare(b.record.label));
      for (const { record } of hits) entries.push({
        id: record.id, code: record.code, label: record.label, path: record.path, kind: 'record',
        subtitle: [record.source.category, record.date, record.amount?.toLocaleString('en-IN')].filter(Boolean).join(' ? '),
      });
    }

    // Prioritize pinned & recent commands when query is empty
    if (!q) {
      const pinnedSet = new Set(pinnedCodes);
      const recentOrder = new Map(recentCodes.map((c, i) => [c, i]));
      entries.sort((a, b) => {
        const aPin = pinnedSet.has(a.code) ? 0 : 1;
        const bPin = pinnedSet.has(b.code) ? 0 : 1;
        if (aPin !== bPin) return aPin - bPin;
        const aRec = recentOrder.get(a.code) ?? 999;
        const bRec = recentOrder.get(b.code) ?? 999;
        return aRec - bRec;
      });
    }

    if (q) entries.sort((a, b) => Number(b.code.toLowerCase() === q) - Number(a.code.toLowerCase() === q));
    return entries;
  }, [query, portalId, pinnedCodes, recentCodes, unifiedReports, allowed, records, currentUser, category, from, to, status, filtered]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query, open]);

  const execute = (entry: GatewayResultEntry) => {
    onOpenChange(false);
    setQuery('');
    if (entry.openCell) {entry.openCell(); return;}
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
      setSelectedIndex((prev) => (results.length ? (prev + 1) % Math.min(limit, results.length) : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) =>
        results.length ? (prev - 1 + Math.min(limit, results.length)) % Math.min(limit, results.length) : 0
      );
    } else if (e.key === 'Enter' && results[selectedIndex]) {
      e.preventDefault();
      const entry = results[selectedIndex];
      if ((e.ctrlKey || e.metaKey) && entry.path.startsWith('/dashboard')) {
        const api = (window as Window & {electronAPI?:{openWorkspaceWindow?:(path:string)=>unknown}}).electronAPI;
        if(api?.openWorkspaceWindow) api.openWorkspaceWindow(entry.path);
        else window.open(entry.path,'_blank','noopener,noreferrer');
        onOpenChange(false);
      } else execute(entry);
    }
  };

  return (
    <>
    <Dialog open={Boolean(recordId) && !open} onOpenChange={next => {
      if (!next) { const url = new URL(window.location.href); url.searchParams.delete('searchRecord'); router.replace(url.pathname + url.search); }
    }}>
      <DialogContent><DialogHeader><DialogTitle>{selected?.label || 'Record details'}</DialogTitle></DialogHeader>
        {selected ? <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          {([['Record', selected.id], ['Date', selected.date], ['Amount', selected.amount?.toLocaleString('en-IN')], ...selected.fields]).filter(([,v]) => v).map(([k,v]) =>
            <React.Fragment key={k}><dt className="text-muted-foreground">{k?.replace(/([a-z])([A-Z])/g, '$1 $2')}</dt><dd>{v}</dd></React.Fragment>)}
        </dl> : <p role="status">{error || 'No matching authorised record is available yet.'}</p>}
      </DialogContent>
    </Dialog>
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl p-0 overflow-hidden border-[#D4A843]/40 shadow-2xl">
        <DialogHeader className="px-4 py-3 bg-[#0A1D37] text-white border-b border-[#D4A843]/30">
          <DialogTitle className="text-sm font-bold flex items-center justify-between">
            <span className="flex items-center gap-2">
              <Command className="h-4 w-4 text-[#D4A843]" />
              SGPC Gateway 3.0 — Modules, Registers, Reports &amp; Records
            </span>
            <Badge className="bg-[#D4A843]/20 text-[#F8D26A] border-[#D4A843]/40 text-[10px] font-mono">
              Ctrl + K · Esc
            </Badge>
          </DialogTitle>
        </DialogHeader>

        <div className="p-3 border-b bg-[#F1F4F8] space-y-2">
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
          <details open={filtered || undefined}><summary className="cursor-pointer text-xs">Advanced filters</summary>
            <div className="mt-2 flex flex-wrap gap-2 text-xs">
              <select aria-label="Category" value={category} onChange={e => setCategory(e.target.value)}>
                <option value="">All categories</option>{['Transactions','Vouchers','Records','Documents','Students','Staff'].map(c => <option key={c}>{c}</option>)}
              </select>
              <label>From <input type="date" value={from} onChange={e => setFrom(e.target.value)}/></label>
              <label>To <input type="date" value={to} onChange={e => setTo(e.target.value)}/></label>
              <input aria-label="Record status" placeholder="Status" value={status} onChange={e => setStatus(e.target.value)}/>
              <button onClick={() => {setCategory(''); setFrom(''); setTo(''); setStatus('');}}>Reset</button>
            </div>
          </details>
          {error && <p role="status" className="text-xs">{error}</p>}
          {!query.trim() && (pinnedCodes.length > 0 || recentCodes.length > 0) && (
            <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-600">
              <Star className="h-3 w-3 text-amber-500" />
              <span className="font-semibold">Pinned:</span>
              {pinnedCodes.map((code) => {
                const cmd = commands.find((c) => c.code === code);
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

        <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 bg-white">
          {results.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No matching authorized command, register, report, or record found.
            </div>
          ) : (
            results.slice(0, limit).map((entry, idx) => {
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
                  className={`w-full px-4 py-2 flex items-center justify-between text-xs cursor-pointer transition-colors ${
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
        {results.length > limit && <button type="button" onClick={() => setLimit(value => value + 60)}>Show more results</button>}
      </DialogContent>
    </Dialog>
    </>
  );
}
