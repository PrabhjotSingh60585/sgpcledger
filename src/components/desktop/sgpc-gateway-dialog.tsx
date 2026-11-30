'use client';

import * as React from 'react';
import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Search, Command, FileSearch, History } from 'lucide-react';
import { SGPC_GATEWAY_COMMANDS, type GatewayCommand } from '@/lib/desktop-command-registry';
import { useData } from '@/context/data-context';

interface SgpcGatewayDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialCategory?: 'all' | 'features' | 'records';
  onSelectCommand?: (cmd: GatewayCommand) => void;
}

type SearchResult = {
  id: string;
  title: string;
  detail: string;
  kind: 'feature' | 'record';
  category: string;
  path: string;
  command?: GatewayCommand;
  score: number;
};

const RECENT_SEARCHES_KEY = 'sgpc.desktop.search-history.v1';
const SEARCH_SYNONYMS: Record<string, string[]> = {
  salary: ['payroll', 'wages', 'tankhah', 'ਤਨਖਾਹ'],
  tankhah: ['salary', 'payroll', 'ਤਨਖਾਹ'],
  ਤਨਖਾਹ: ['salary', 'payroll', 'tankhah'],
  tally: ['accounting integration', 'import', 'sync'],
  voucher: ['journal', 'day book', 'payment', 'receipt'],
  'pending approvals': ['approval', 'workflow', 'pending'],
  fees: ['fee', 'receipt', 'collection', 'outstanding'],
  staff: ['employee', 'hr', 'attendance'],
};

function normalize(value: unknown): string {
  return String(value ?? '').normalize('NFKC').toLocaleLowerCase().replace(/[₹,]/g, '').replace(/\s+/g, ' ').trim();
}

function editDistance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2) return 3;
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diagonal = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const old = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1));
      diagonal = old;
    }
  }
  return row[b.length];
}

function matchScore(query: string, text: string): number {
  const q = normalize(query);
  const t = normalize(text);
  if (!q || !t) return 0;
  if (t === q) return 120;
  if (t.startsWith(q)) return 90;
  if (t.includes(q)) return 75;
  const queryTokens = q.split(' ').filter(Boolean);
  const textTokens = t.split(' ');
  let score = 0;
  for (const token of queryTokens) {
    if (textTokens.some((candidate) => candidate === token)) score += 24;
    else if (textTokens.some((candidate) => candidate.startsWith(token))) score += 15;
    else if (token.length >= 4 && textTokens.some((candidate) => editDistance(token, candidate) <= 1)) score += 10;
  }
  return queryTokens.length ? score / queryTokens.length : 0;
}

function safeRecordText(record: any): string {
  const fields = [
    record?.name, record?.title, record?.employeeName, record?.studentName,
    record?.voucherNumber, record?.voucherNo, record?.journalNumber, record?.receiptNumber, record?.referenceNumber,
    record?.admissionNumber, record?.employeeId, record?.registrationNumber, record?.registrationNo,
    record?.narration, record?.purpose, record?.description, record?.subject, record?.fileName,
    record?.headName, record?.budgetHeadName, record?.vendorName, record?.partyName, record?.sanctionNumber,
    record?.poNumber, record?.chequeNo, record?.utrNumber, record?.status,
    record?.date, record?.transactionDate, record?.amount,
  ];
  return fields.filter((value) => value != null && typeof value !== 'object').join(' ');
}

function asRecordResults(
  records: any[],
  category: string,
  path: string,
  query: string,
): SearchResult[] {
  if (!query) return [];
  return (records || []).flatMap((record) => {
    const searchable = safeRecordText(record);
    const score = matchScore(query, `${category} ${searchable}`);
    if (!score || !record?.id) return [];
    const title = String(record.name || record.title || record.employeeName || record.studentName || record.voucherNumber || record.receiptNumber || record.referenceNumber || `${category} record`);
    const status = record.status ? String(record.status) : '';
    const date = record.date || record.transactionDate || '';
    const amount = record.amount == null ? '' : `₹${Number(record.amount).toLocaleString('en-IN')}`;
    return [{
      id: `${category}:${record.id}`,
      title,
      detail: [category, status, date, amount].filter(Boolean).join(' · '),
      kind: 'record' as const,
      category,
      path,
      score,
    }];
  });
}

export function SgpcGatewayDialog({ open, onOpenChange, initialCategory = 'all', onSelectCommand }: SgpcGatewayDialogProps) {
  const router = useRouter();
  const {
    advances, expenses, salaries, studentReceipts, employees, students,
    purchaseOrders, cashBookEntries, cheques, staffDocuments, dispatchLetters,
    stockItems, vehicles, fuelLogs,
  } = useData();
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [category, setCategory] = useState<'all' | 'features' | 'records'>('all');
  const [recentSearches, setRecentSearches] = useState<string[]>([]);

  useEffect(() => {
    if (!open) return;
    setCategory(initialCategory);
    try {
      const saved = JSON.parse(localStorage.getItem(RECENT_SEARCHES_KEY) || '[]');
      if (Array.isArray(saved)) setRecentSearches(saved.filter((item) => typeof item === 'string').slice(0, 8));
    } catch { setRecentSearches([]); }
  }, [open, initialCategory]);

  const results = useMemo(() => {
    const q = deferredQuery.trim();
    const expandedQueries = [q, ...(SEARCH_SYNONYMS[normalize(q)] || [])].filter(Boolean);
    const featureResults: SearchResult[] = (category === 'records' ? [] : SGPC_GATEWAY_COMMANDS).map((command) => ({
      id: `feature:${command.code}`,
      title: command.label,
      detail: `${command.module} · ${command.code}${command.shortcut ? ` · ${command.shortcut}` : ''}`,
      kind: 'feature' as const,
      category: 'Feature',
      path: command.path,
      command,
      score: Math.max(...expandedQueries.map((term) => matchScore(term, `${command.label} ${command.module} ${command.code} ${command.punjabiLabel || ''}`))),
    })).filter((result) => result.score > 0);
    // Records come only from the user's already-authorised DataContext cache; this search makes no collection reads.
    const recordResults = category === 'features' ? [] : [
      ...asRecordResults(salaries as any[], 'Salary', '/dashboard/salary', q),
      ...asRecordResults(employees as any[], 'Staff', '/dashboard/staff', q),
      ...asRecordResults(students as any[], 'Student', '/dashboard/student-management', q),
      ...asRecordResults(studentReceipts as any[], 'Fee receipt', '/dashboard/fee-management', q),
      ...asRecordResults(expenses as any[], 'Expense', '/dashboard/expenses', q),
      ...asRecordResults(advances as any[], 'Advance', '/dashboard/advances', q),
      ...asRecordResults(cashBookEntries as any[], 'Day Book', '/dashboard/accounts/day-book', q),
      ...asRecordResults(purchaseOrders as any[], 'Purchase order', '/dashboard/bill-management', q),
      ...asRecordResults(cheques as any[], 'Cheque', '/dashboard/cheque-register', q),
      ...asRecordResults(staffDocuments as any[], 'Staff document', '/dashboard/staff-documents', q),
      ...asRecordResults(dispatchLetters as any[], 'Dispatch', '/dashboard/dispatch', q),
      ...asRecordResults(stockItems as any[], 'Inventory', '/dashboard/inventory', q),
      ...asRecordResults(vehicles as any[], 'Vehicle', '/dashboard/fleet', q),
      ...asRecordResults(fuelLogs as any[], 'Fuel record', '/dashboard/fleet', q),
    ].map((result) => ({ ...result, score: Math.max(result.score, ...expandedQueries.slice(1).map((term) => matchScore(term, result.title + ' ' + result.detail))) }));
    return [...featureResults, ...recordResults].filter((result) => result.score > 0).sort((a, b) => b.score - a.score).slice(0, 60);
  }, [deferredQuery, category, salaries, employees, students, studentReceipts, expenses, advances, cashBookEntries, purchaseOrders, cheques, staffDocuments, dispatchLetters, stockItems, vehicles, fuelLogs]);

  useEffect(() => setSelectedIndex(0), [query, open, category]);

  const rememberSearch = (value: string) => {
    const normalized = value.trim();
    if (!normalized) return;
    const next = [normalized, ...recentSearches.filter((item) => normalize(item) !== normalize(normalized))].slice(0, 8);
    setRecentSearches(next);
    try { localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next)); } catch { /* storage may be unavailable */ }
  };

  const execute = (result: SearchResult) => {
    rememberSearch(query);
    onOpenChange(false);
    if (result.command && onSelectCommand) onSelectCommand(result.command);
    else router.push(result.path);
    setQuery('');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (results.length ? (prev + 1) % results.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => results.length ? (prev - 1 + results.length) % results.length : 0);
    } else if (e.key === 'Enter' && results[selectedIndex]) {
      e.preventDefault();
      execute(results[selectedIndex]);
    } else if (e.key === 'Escape') {
      onOpenChange(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl p-0 overflow-hidden border-[#102D50]/30">
        <DialogHeader className="px-5 py-3.5 bg-[#102D50] text-white">
          <DialogTitle className="text-base font-semibold flex items-center justify-between">
            <span className="flex items-center gap-2"><Command className="h-4 w-4 text-[#D4A843]" />SGPC Global Search</span>
            <Badge className="bg-[#D4A843]/20 text-[#D4A843] border-[#D4A843]/40 text-xs">Ctrl + K</Badge>
          </DialogTitle>
        </DialogHeader>
        <div className="p-3.5 border-b bg-[#F1F4F8] space-y-2">
          <div className="relative">
            <Search className="h-4 w-4 absolute left-3 top-3 text-slate-400" />
            <Input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={handleKeyDown}
              placeholder="Search features and records available to your account…" className="pl-9 h-10 text-sm bg-white border-[#D5DFE9]" />
          </div>
          <div className="flex items-center gap-2 text-xs">
            {(['all', 'features', 'records'] as const).map((value) => (
              <button key={value} type="button" onClick={() => setCategory(value)} className={`rounded-full px-3 py-1 capitalize ${category === value ? 'bg-[#102D50] text-white' : 'bg-white text-slate-600 border'}`}>{value}</button>
            ))}
            <span className="ml-auto text-slate-500">Cached authorised data · no extra reads</span>
          </div>
        </div>
        <div className="max-h-[min(60vh,520px)] overflow-y-auto divide-y divide-slate-100 bg-white">
          {!query.trim() && recentSearches.length > 0 && (
            <div className="p-3 border-b">
              <div className="flex items-center gap-1.5 mb-2 text-[11px] font-bold uppercase text-slate-500"><History className="h-3.5 w-3.5" />Recent searches</div>
              <div className="flex flex-wrap gap-1.5">{recentSearches.map((item) => <button key={item} onClick={() => setQuery(item)} className="px-2.5 py-1 rounded-full bg-slate-100 hover:bg-slate-200 text-xs">{item}</button>)}
                <button onClick={() => { setRecentSearches([]); localStorage.removeItem(RECENT_SEARCHES_KEY); }} className="px-2 py-1 text-xs text-slate-500 underline">Clear</button>
              </div>
            </div>
          )}
          {results.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500"><FileSearch className="mx-auto mb-2 h-6 w-6 text-slate-300" />{query.trim() ? 'No matching feature or cached record.' : 'Search any registered feature or record already loaded for your account.'}</div>
          ) : results.map((result, idx) => (
            <button key={result.id} type="button" onClick={() => execute(result)} onMouseEnter={() => setSelectedIndex(idx)}
              className={`w-full px-4 py-2.5 text-left flex items-center justify-between gap-3 text-sm transition-colors ${idx === selectedIndex ? 'bg-[#102D50] text-white' : 'hover:bg-slate-50 text-[#172B45]'}`}>
              <div className="min-w-0"><div className="font-semibold truncate">{result.title}</div><div className={`text-xs truncate ${idx === selectedIndex ? 'text-slate-200' : 'text-slate-500'}`}>{result.detail}</div></div>
              <Badge variant="outline" className={`shrink-0 text-[10px] ${idx === selectedIndex ? 'border-white/30 text-white' : ''}`}>{result.kind === 'feature' ? 'Feature' : 'Cached record'}</Badge>
            </button>
          ))}
        </div>
        <div className="px-4 py-2 border-t bg-slate-50 text-[11px] text-slate-500">↑ ↓ Navigate <span className="mx-2">Enter Open workspace</span>Esc Close</div>
      </DialogContent>
    </Dialog>
  );
}
