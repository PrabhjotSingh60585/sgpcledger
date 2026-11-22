'use client';

import * as React from 'react';
import { useState, useMemo } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { useFinancialYear } from '@/context/financial-year-context';
import { useData } from '@/context/data-context';
import { 
  AlertOctagon, 
  RefreshCw, 
  CheckCircle2, 
  RotateCcw, 
  ExternalLink, 
  Filter, 
  Search, 
  ShieldAlert, 
  ArrowUpRight, 
  UserCheck, 
  Clock,
  Building2,
  FileText
} from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export interface AccountingExceptionItem {
  id: string;
  eventId: string;
  branchId: string;
  sourceModule: string;
  sourceRecordId?: string;
  amount?: number;
  reason: string;
  timestamp: string;
  status: 'Quarantined' | 'In Review' | 'Resolved' | 'Rejected';
  assignedTo?: string;
  resolutionNotes?: string;
}

export function CentralExceptionControlDesk() {
  const { toast } = useToast();
  const { selectedFinancialYear } = useFinancialYear();
  const { branches = [], currentUser, currentUserProfile } = useData();
  const [liveSummary, setLiveSummary] = useState<any>(null);
  const [liveExceptions, setLiveExceptions] = useState<AccountingExceptionItem[]>([]);
  const [liveError, setLiveError] = useState('');
  const [loadingLive, setLoadingLive] = useState(false);
  const loadLiveIntegrity = React.useCallback(async () => {
    if (!currentUser) return;
    setLoadingLive(true);
    setLiveError('');
    try {
      const token = await currentUser.getIdToken(true);
      const response = await fetch('/api/accounting/engine?limit=100', {
        headers: { Authorization: `Bearer ${token}` }, cache: 'no-store',
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || 'Unable to load accounting engine.');
      setLiveSummary(data.summary || null);
      setLiveExceptions((data.exceptions || []).map((item: any) => ({
        id: String(item.id || item.eventId), eventId: String(item.eventId || item.id),
        branchId: String(item.branchId || ''), sourceModule: String(item.sourceModule || ''),
        sourceRecordId: String(item.sourceRecordId || ''), amount: Number(item.expectedAmount || 0),
        reason: String(item.reason || 'Review required'), timestamp: String(item.updatedAt || ''),
        status: 'Quarantined' as const,
      })));
    } catch (error: any) { setLiveError(error?.message || 'Unable to load live integrity data.'); }
    finally { setLoadingLive(false); }
  }, [currentUser]);
  React.useEffect(() => { void loadLiveIntegrity(); }, [loadLiveIntegrity]);

  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [isRetrying, setIsRetrying] = useState<string | null>(null);

  // Real exceptions tracked by authoritative posting gate (stored in localStorage or empty if cleared)
  const [exceptions, setExceptions] = useState<AccountingExceptionItem[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const stored = localStorage.getItem('sgpc_forensic_exceptions_v1');
        if (stored) return JSON.parse(stored);
      } catch (_) {}
    }
    return [];
  });

  const clearDemoExceptions = () => {
    setExceptions([]);
    try {
      localStorage.setItem('sgpc_forensic_exceptions_v1', JSON.stringify([]));
    } catch (_) {}
    toast({
      title: 'Demo Exceptions Cleared',
      description: 'The forensic quarantine desk is now clear of demo items.',
    });
  };

  const filteredExceptions = useMemo(() => {
    return [...liveExceptions, ...exceptions].filter((ex) => {
      if (filterStatus !== 'ALL' && ex.status !== filterStatus) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          ex.eventId.toLowerCase().includes(q) ||
          ex.reason.toLowerCase().includes(q) ||
          ex.sourceModule.toLowerCase().includes(q) ||
          ex.branchId.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [exceptions, liveExceptions, filterStatus, searchQuery]);

  const handleRetryPost = async (ex: AccountingExceptionItem) => {
    setIsRetrying(ex.id);
    try {
      if (!currentUser) throw new Error('Sign in before retrying accounting posting.');
      const token = await currentUser.getIdToken(true);
      const res = await fetch('/api/accounting/post', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ eventId: ex.eventId }),
      });
      const data = await res.json();
      if (data.success && data.postedAndVerified) {
        toast({
          title: 'Posted and Verified',
          description: `Transaction ${ex.eventId} has been successfully validated and posted to the General Ledger.`,
        });
        setExceptions(prev => prev.map(item => item.id === ex.id ? { ...item, status: 'Resolved' } : item));
        await loadLiveIntegrity();
      } else {
        toast({
          variant: 'destructive',
          title: 'Posting Verification Blocked',
          description: data.error || 'Retry could not satisfy all accounting constraints.',
        });
      }
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Error', description: e.message });
    } finally {
      setIsRetrying(null);
    }
  };

  return (
    <Card className="rounded-3xl border shadow-md overflow-hidden bg-white dark:bg-slate-900">
      <CardHeader className="bg-slate-50 dark:bg-slate-950/50 border-b p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-xl bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-400">
                <AlertOctagon className="h-5 w-5" />
              </div>
              <CardTitle className="text-lg font-black text-slate-900 dark:text-slate-100">
                Central Accounting Exception &amp; Forensic Desk (ਲੇਖਾ ਇਤਰਾਜ਼ ਡੈਸਕ)
              </CardTitle>
            </div>
            <CardDescription className="text-xs">
              Every unmapped, locked-period, or mismatched transaction is held in quarantine until resolved by an auditor.
            </CardDescription>
          </div>

          <div className="flex items-center gap-2">
            <Badge variant="outline" className="font-mono text-xs font-bold text-rose-600 border-rose-300 bg-rose-50/50">
              {liveExceptions.length + exceptions.filter(e => e.status === 'Quarantined').length} Quarantined
            </Badge>
            <Badge variant="secondary" className="font-mono text-xs">
              FY {selectedFinancialYear}
            </Badge>
            {exceptions.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={clearDemoExceptions}
                className="h-7 text-[11px] font-bold text-rose-600 hover:text-rose-700 hover:bg-rose-50 rounded-lg px-2"
              >
                Clear Demo Data
              </Button>
            )}
          </div>
        </div>

        {/* Filter Controls */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 pt-2">
          <div className="flex items-center gap-2 flex-1 max-w-sm">
            <Search className="h-4 w-4 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by Event ID, reason, or source..."
              className="h-8 text-xs rounded-xl"
            />
          </div>

          <div className="flex items-center gap-1.5">
            {['ALL', 'Quarantined', 'In Review', 'Resolved'].map((st) => (
              <button
                key={st}
                onClick={() => setFilterStatus(st)}
                className={`px-3 py-1 rounded-xl text-xs font-bold transition-all ${
                  filterStatus === st
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>
      </CardHeader>

      <div className="px-6 pb-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div><h3 className="font-bold text-sm">Financial Integrity Control Centre</h3><p className="text-xs text-muted-foreground">Live, read-only accounting engine totals; historical demo exceptions remain separate.</p></div>
          <Button type="button" size="sm" variant="outline" disabled={loadingLive} onClick={() => void loadLiveIntegrity()}>{loadingLive ? 'Loading…' : 'Refresh live data'}</Button>
        </div>
        {liveError && <p role="alert" className="text-xs text-rose-600">{liveError}</p>}
        {liveSummary && <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          {[
            ['Source events', liveSummary.eventsReceived], ['Posted journals', liveSummary.postedJournals],
            ['Open exceptions', liveSummary.openExceptions], ['Awaiting mapping', liveSummary.awaitingMapping],
            ['Debit total', '₹' + Number(liveSummary.debitTotal || 0).toLocaleString('en-IN')],
            ['Credit total', '₹' + Number(liveSummary.creditTotal || 0).toLocaleString('en-IN')],
            ['Difference', '₹' + Math.abs(Number(liveSummary.debitTotal || 0) - Number(liveSummary.creditTotal || 0)).toLocaleString('en-IN')],
            ['Pending', liveSummary.pending],
          ].map(([label, value]) => <div key={String(label)} className="rounded-xl border p-3"><div className="text-xs text-muted-foreground">{label}</div><div className="text-lg font-bold">{value}</div></div>)}
        </div>}
      </div>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-100/70 dark:bg-slate-800/60 border-b text-[10px] uppercase font-black tracking-wider text-slate-600 dark:text-slate-400">
                <th className="p-3.5 pl-6">Exception ID &amp; Event</th>
                <th className="p-3.5">Branch &amp; Source</th>
                <th className="p-3.5">Amount</th>
                <th className="p-3.5">Failure Reason</th>
                <th className="p-3.5">Assigned To</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5 pr-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredExceptions.map((ex) => (
                <tr key={ex.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors">
                  <td className="p-3.5 pl-6">
                    <p className="font-bold text-slate-900 dark:text-slate-100 font-mono">{ex.id}</p>
                    <p className="text-[10px] text-muted-foreground font-mono mt-0.5">{ex.eventId}</p>
                  </td>
                  <td className="p-3.5">
                    <div className="flex items-center gap-1 font-bold text-slate-800 dark:text-slate-200">
                      <Building2 className="h-3 w-3 text-primary shrink-0" />
                      {ex.branchId}
                    </div>
                    <Badge variant="outline" className="text-[9px] uppercase font-black mt-1">
                      {ex.sourceModule}
                    </Badge>
                  </td>
                  <td className="p-3.5 font-mono font-bold text-slate-900 dark:text-slate-100">
                    {ex.amount ? `₹${ex.amount.toLocaleString('en-IN')}` : '—'}
                  </td>
                  <td className="p-3.5 max-w-xs">
                    <p className="text-xs text-rose-700 dark:text-rose-400 font-medium leading-relaxed">
                      {ex.reason}
                    </p>
                  </td>
                  <td className="p-3.5">
                    <div className="flex items-center gap-1 text-slate-700 dark:text-slate-300">
                      <UserCheck className="h-3.5 w-3.5 text-indigo-600" />
                      <span className="font-semibold">{ex.assignedTo || 'Unassigned'}</span>
                    </div>
                  </td>
                  <td className="p-3.5">
                    <Badge 
                      className={`text-[9px] uppercase font-black ${
                        ex.status === 'Quarantined' 
                          ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300' 
                          : ex.status === 'Resolved'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                      }`}
                    >
                      {ex.status}
                    </Badge>
                  </td>
                  <td className="p-3.5 pr-6 text-right">
                    {ex.status !== 'Resolved' ? (
                      <Button
                        size="sm"
                        disabled={isRetrying === ex.id}
                        onClick={() => handleRetryPost(ex)}
                        className="h-8 text-xs font-bold rounded-xl bg-primary text-white"
                      >
                        <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${isRetrying === ex.id ? 'animate-spin' : ''}`} />
                        Revalidate &amp; Post
                      </Button>
                    ) : (
                      <span className="text-[11px] font-bold text-emerald-600 flex items-center justify-end gap-1">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Reconciled
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
