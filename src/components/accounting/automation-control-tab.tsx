'use client';

import * as React from 'react';
import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { useAccountingRequest } from '@/hooks/use-accounting-request';
import { 
  Cpu, 
  RefreshCw, 
  Play, 
  CheckCircle2, 
  AlertTriangle, 
  Clock, 
  ShieldCheck, 
  Layers, 
  SlidersHorizontal,
  FileCheck2,
  Lock,
  ArrowRight,
  Eye,
  GitCompare,
  History,
  AlertOctagon,
  Download,
  Activity
} from 'lucide-react';
import type { ModuleAutomationSetting } from '@/app/api/accounting/automation/route';

interface AutomationControlTabProps {
  branchId: string;
  onNavigateTab: (tabId: string) => void;
}

export function AutomationControlTab({ branchId, onNavigateTab }: AutomationControlTabProps) {
  const { toast } = useToast();
  const authorizedFetch = useAccountingRequest();
  const [isLoading, setIsLoading] = useState(true);
  const [isUpdating, setIsUpdating] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<any>({
    totalReceivedEvents: 0,
    postedJournalsCount: 0,
    openExceptionsCount: 0,
    autoPostedSuccessRate: 100,
  });
  const [modules, setModules] = useState<ModuleAutomationSetting[]>([]);
  const [recentEvents, setRecentEvents] = useState<any[]>([]);
  const [dryRunResult, setDryRunResult] = useState<any>(null);
  const [connectionError, setConnectionError] = useState('');

  const fetchStatus = async () => {
    setIsLoading(true);
    setConnectionError('');
    try {
      const res = await authorizedFetch(`/api/accounting/automation?branchId=${branchId || 'all'}`);
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Unable to load accounting automation settings.');
      setMetrics(data.metrics || {});
      setModules(data.modules || []);

      // Fetch recent canonical automation executions. Accounting source events remain
      // the fallback for legacy installations that do not yet have execution history.
      const automationRes = await authorizedFetch(`/api/automation/executions?branchId=${branchId || 'all'}`);
      if (automationRes.ok) {
        const automationData = await automationRes.json();
        if (automationData.success && Array.isArray(automationData.events)) {
          setRecentEvents(automationData.events.slice(0, 5).map((event: any) => {
            const latestAttempt = event.executions?.[0];
            return {
              id: event.eventId || event.id,
              eventId: event.eventId || event.id,
              sourceModule: event.sourceModule,
              accountingDate: event.occurredAt,
              amount: event.amount || null,
              postingStatus: latestAttempt?.status || 'pending',
              executionHistory: event.executions || [],
              isAutomationExecution: true,
            };
          }));
        }
      }
      if (!automationRes.ok) {
        const eventsRes = await authorizedFetch(`/api/accounting/engine?limit=5${branchId && branchId !== 'all' ? `&branchId=${branchId}` : ''}`);
        if (eventsRes.ok) {
          const eventsData = await eventsRes.json();
          if (eventsData.success && Array.isArray(eventsData.events)) {
            setRecentEvents(eventsData.events.slice(0, 5));
          }
        }
      }
    } catch (err: unknown) {
      setModules([]);
      setRecentEvents([]);
      setConnectionError((err instanceof Error ? err.message : String(err)) || 'Unable to load accounting automation metrics.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchStatus();
  }, [branchId, authorizedFetch]);

  const handleToggleModule = async (moduleId: string, currentStatus: string) => {
    const nextStatus = currentStatus === 'enabled' ? 'disabled' : 'enabled';
    setIsUpdating(moduleId);

    try {
      const res = await authorizedFetch('/api/accounting/automation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'set_module_status',
          moduleId,
          branchScope: branchId || 'all',
          status: nextStatus,
        }),
      });

      const data = await res.json();
      if (data.success) {
        toast({
          title: 'Module Status Updated',
          description: `${moduleId} is now ${nextStatus}.`,
        });
        fetchStatus();
      } else {
        toast({
          title: 'Update Blocked',
          description: data.error || 'Could not update status.',
          variant: 'destructive',
        });
      }
    } catch (err: unknown) {
      toast({
        title: 'Network Error',
        description: (err instanceof Error ? err.message : String(err)),
        variant: 'destructive',
      });
    } finally {
      setIsUpdating(null);
    }
  };

  const handleRetryExecution = async (event: any) => {
    const latestAttempt = event.executionHistory?.[0];
    if (!latestAttempt?.id) return;
    try {
      const res = await authorizedFetch('/api/automation/executions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'retry_execution',
          eventId: event.eventId || event.id,
          executionId: latestAttempt.id,
          branchId,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Retry could not be queued.');
      toast({ title: 'Automation Retry Queued', description: `Retry ${data.retryCount || 1}/3 is pending verification.` });
      await fetchStatus();
    } catch (err: unknown) {
      toast({ title: 'Retry Blocked', description: (err instanceof Error ? err.message : String(err)), variant: 'destructive' });
    }
  };

  const handleTriggerDryRun = async (moduleId?: string) => {
    try {
      const res = await authorizedFetch('/api/accounting/automation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'dry_run',
          moduleId: moduleId || 'all',
          branchId: branchId || 'all',
        }),
      });

      const data = await res.json();
      if (data.success) {
        setDryRunResult(data.dryRunResult);
        toast({
          title: 'Dry-Run Simulation Completed',
          description: `Evaluated ${data.dryRunResult?.evaluatedCandidatesCount || 0} candidate events with 0 ledger writes.`,
        });
      }
    } catch (err: unknown) {
      toast({
        title: 'Dry-Run Error',
        description: (err instanceof Error ? err.message : String(err)),
        variant: 'destructive',
      });
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      
      {connectionError && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm font-semibold text-rose-900">{connectionError}</div>}
      {/* Slim Performance & SLA Bar */}
      <div className="p-2.5 rounded-2xl bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3 text-xs font-mono shadow-xs">
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1.5 text-emerald-400 font-bold">
            <Activity className="h-3.5 w-3.5 text-emerald-400" /> {connectionError ? 'ENGINE DATA UNAVAILABLE' : isLoading ? 'LOADING ENGINE STATUS' : 'ACCOUNTING ENGINE'}
          </span>
          <span className="text-slate-400">|</span>
          <span className="text-slate-300">Source events: <strong className="text-white font-bold">{metrics.totalReceivedEvents ?? '—'}</strong></span>
          <span className="text-slate-400">|</span>
          <span className="text-slate-300">Exceptions: <strong className="text-amber-300 font-bold">{metrics.openExceptionsCount ?? '—'}</strong></span>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-slate-300">
          <span>Idempotent $Dr = Cr$ Enforcement</span>
          <Badge className="bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 text-[9px]">ZERO AI SPECULATION</Badge>
        </div>
      </div>

      {/* KPI Cards Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="rounded-2xl border-slate-200 bg-white shadow-xs">
          <CardContent className="p-4 space-y-1">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">Auto-Post Success</span>
            <div className="text-2xl font-black text-emerald-700">{metrics.autoPostedSuccessRate}%</div>
            <div className="text-[10px] font-bold text-slate-500">{metrics.postedJournalsCount} / {metrics.totalReceivedEvents} eligible events</div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-slate-200 bg-white shadow-xs">
          <CardContent className="p-4 space-y-1">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">Open Exceptions</span>
            <div className="text-2xl font-black text-rose-700">{metrics.openExceptionsCount}</div>
            <div className="text-[10px] font-bold text-rose-800">In Quarantine Queue</div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-slate-200 bg-white shadow-xs">
          <CardContent className="p-4 space-y-1">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">Modules Configured</span>
            <div className="text-2xl font-black text-indigo-900">{modules.length}</div>
            <div className="text-[10px] font-bold text-indigo-700">{modules.filter(m => m.status === 'enabled').length} Active in live mode</div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-slate-200 bg-white shadow-xs">
          <CardContent className="p-4 space-y-1">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">Period Post Lock</span>
            <div className="text-2xl font-black text-slate-900 flex items-center gap-1.5">
              <ShieldCheck className="h-5 w-5 text-emerald-600" /> Secure
            </div>
            <div className="text-[10px] font-bold text-emerald-700">Immutability Protected</div>
          </CardContent>
        </Card>
      </div>

      {/* Main Switchboard + Quick Actions Two-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        
        {/* Left 3 Cols: Main Modules Switchboard */}
        <div className="lg:col-span-3 space-y-4">
          <Card className="rounded-3xl border-slate-200 bg-white shadow-sm overflow-hidden">
            <CardHeader className="bg-slate-50/70 border-b border-slate-100 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <Badge className="bg-indigo-600 text-white font-mono text-[10px]">MODULE SWITCHBOARD</Badge>
                  <span className="text-xs text-slate-500 font-mono">15 Operational Ingress Modules</span>
                </div>
                <CardTitle className="text-lg font-black text-slate-900 mt-1">
                  Deterministic Accounting Automation Matrix
                </CardTitle>
                <CardDescription className="text-xs text-slate-600">
                  Control which business operational events auto-post to the official journal. Shadow mode enables non-destructive testing.
                </CardDescription>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleTriggerDryRun('all')}
                  className="h-9 rounded-xl font-bold text-xs gap-1.5 border-slate-200 text-slate-700 hover:bg-slate-100"
                >
                  <Play className="h-3 w-3 text-indigo-600" /> Run Safe Dry-Run
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={fetchStatus}
                  className="h-9 rounded-xl font-bold text-xs gap-1.5 border-slate-200"
                >
                  <RefreshCw className={`h-3 w-3 ${isLoading ? 'animate-spin' : ''}`} /> Refresh
                </Button>
              </div>
            </CardHeader>

            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100/70 text-slate-600 font-bold uppercase tracking-wider text-[10px] border-b border-slate-200">
                    <tr>
                      <th className="p-4">Module Name</th>
                      <th className="p-4">Automation State</th>
                      <th className="p-4">Adapter Health</th>
                      <th className="p-4">Mapping Status</th>
                      <th className="p-4 text-right">Quick Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {modules.map((mod) => {
                      const isEnabled = mod.status === 'enabled';
                      const isShadow = mod.status === 'shadow_mode';
                      return (
                        <tr key={mod.moduleId} className="hover:bg-slate-50/60 transition-colors">
                          <td className="p-4">
                            <div className="font-bold text-slate-900">{mod.moduleName}</div>
                            <div className="text-[10px] font-mono text-slate-400">{mod.moduleId}</div>
                          </td>
                          <td className="p-4">
                            <div className="flex items-center gap-2">
                              <Switch
                                checked={isEnabled}
                                disabled={isUpdating === mod.moduleId}
                                onCheckedChange={() => handleToggleModule(mod.moduleId, mod.status)}
                              />
                              <Badge variant="outline" className={`text-[10px] font-mono font-bold ${
                                isEnabled ? 'bg-emerald-50 text-emerald-700 border-emerald-300' :
                                isShadow ? 'bg-amber-50 text-amber-700 border-amber-300' :
                                'bg-slate-50 text-slate-600 border-slate-200'
                              }`}>
                                {mod.status.toUpperCase()}
                              </Badge>
                            </div>
                          </td>
                          <td className="p-4">
                            <Badge variant="outline" className="border-emerald-200 bg-emerald-50/50 text-emerald-700 font-mono text-[10px]">
                              HEALTHY
                            </Badge>
                          </td>
                          <td className="p-4">
                            <Badge variant="outline" className="border-indigo-200 bg-indigo-50/50 text-indigo-700 font-mono text-[10px]">
                              MAPPED
                            </Badge>
                          </td>
                          <td className="p-4 text-right">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleTriggerDryRun(mod.moduleId)}
                              className="h-7 px-2.5 rounded-lg text-xs font-bold text-indigo-600 hover:bg-indigo-50"
                            >
                              Dry-Run
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right 1 Col: Status Panel & Vertical Quick Actions */}
        <div className="space-y-4">
          
          {/* Period & Automation Status Panel */}
          <Card className="rounded-3xl border-slate-200 bg-white p-5 shadow-xs space-y-3">
            <div className="flex items-center gap-2 border-b pb-2">
              <Badge className="bg-slate-900 text-white font-mono text-[10px]">OPERATIONAL STATUS</Badge>
              <span className="text-[11px] font-bold text-slate-700">Governance Gate</span>
            </div>
            
            <div className="space-y-2 text-xs">
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400">Trigger Cadence</span>
                <p className="font-bold text-slate-900 mt-0.5">Real-time on Source Event</p>
                <p className="text-[10px] text-slate-500">Nightly Counter Day-Close Batch</p>
              </div>

              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400">Authoritative Operators</span>
                <p className="font-bold text-slate-900 mt-0.5">Principal &bull; Auditor &bull; Secretary</p>
              </div>

              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400">Double-Entry Invariant</span>
                <p className="font-mono font-bold text-emerald-700 mt-0.5">&Sigma; Debits = &Sigma; Credits ($Dr=Cr$)</p>
              </div>
            </div>
          </Card>

          {/* Vertical Quick Actions */}
          <Card className="rounded-3xl border-slate-200 bg-white p-5 shadow-xs space-y-3">
            <span className="text-xs font-black uppercase text-slate-500 tracking-wider">Quick Actions</span>

            <div className="flex flex-col gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => onNavigateTab('rules')}
                className="justify-start h-9 rounded-xl font-bold text-xs gap-2 border-slate-200 text-slate-800 hover:bg-slate-50"
              >
                <SlidersHorizontal className="h-3.5 w-3.5 text-indigo-600" />
                <span>Inspect Posting Rules</span>
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={() => onNavigateTab('exceptions')}
                className="justify-start h-9 rounded-xl font-bold text-xs gap-2 border-slate-200 text-slate-800 hover:bg-slate-50"
              >
                <AlertOctagon className="h-3.5 w-3.5 text-rose-600" />
                <span>Review Quarantined ({metrics.openExceptionsCount})</span>
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={() => onNavigateTab('logs')}
                className="justify-start h-9 rounded-xl font-bold text-xs gap-2 border-slate-200 text-slate-800 hover:bg-slate-50"
              >
                <History className="h-3.5 w-3.5 text-slate-600" />
                <span>Posting Audit &amp; Lineage</span>
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={() => onNavigateTab('period_analysis')}
                className="justify-start h-9 rounded-xl font-bold text-xs gap-2 border-slate-200 text-slate-800 hover:bg-slate-50"
              >
                <GitCompare className="h-3.5 w-3.5 text-amber-600" />
                <span>Previous Period Analysis</span>
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={() => onNavigateTab('period_closing')}
                className="justify-start h-9 rounded-xl font-bold text-xs gap-2 border-slate-200 text-slate-800 hover:bg-slate-50"
              >
                <Lock className="h-3.5 w-3.5 text-purple-600" />
                <span>Period Closing Sentinel</span>
              </Button>
            </div>
          </Card>

        </div>

      </div>

      {/* Recent Authoritative Activity Table */}
      <Card className="rounded-3xl border-slate-200 bg-white shadow-sm overflow-hidden">
        <CardHeader className="bg-slate-50/70 border-b border-slate-100 p-5 flex flex-row items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Badge className="bg-slate-900 text-white font-mono text-[10px]">RECENT ACTIVITY</Badge>
              <span className="text-xs text-slate-500 font-mono">Real-Time Ingress Stream</span>
            </div>
            <CardTitle className="text-base font-black text-slate-900 mt-0.5">
              Latest Authoritative Posting Events
            </CardTitle>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onNavigateTab('logs')}
            className="text-xs font-bold text-indigo-600 hover:bg-indigo-50 gap-1"
          >
            <span>View Full Log</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </CardHeader>

        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100/70 text-slate-600 font-bold uppercase tracking-wider text-[10px] border-b border-slate-200">
                <tr>
                  <th className="p-3.5">Event ID</th>
                  <th className="p-3.5">Module</th>
                  <th className="p-3.5">Accounting Date</th>
                  <th className="p-3.5">Financial Impact</th>
                  <th className="p-3.5">Status</th>
                  <th className="p-3.5 text-right">Drilldown</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentEvents.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-slate-500 text-xs">
                      No recent computerized events recorded for this branch in the active period.
                    </td>
                  </tr>
                ) : (
                  recentEvents.map((evt) => (
                    <tr key={evt.id || evt.eventId} className="hover:bg-slate-50/60">
                      <td className="p-3.5 font-mono font-bold text-slate-900">{evt.eventId || evt.id}</td>
                      <td className="p-3.5">
                        <Badge variant="outline" className="text-[10px] font-mono uppercase bg-slate-50">
                          {evt.sourceModule}
                        </Badge>
                      </td>
                      <td className="p-3.5 font-mono text-slate-600">{evt.accountingDate}</td>
                      <td className="p-3.5 font-mono font-bold text-slate-900">
                        {evt.amount ? `₹${Number(evt.amount).toLocaleString('en-IN')}` : '-'}
                      </td>
                      <td className="p-3.5">
                        <Badge variant="outline" className={`text-[10px] font-bold ${
                          evt.postingStatus === 'posted' || evt.postingStatus === 'succeeded'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                            : evt.postingStatus === 'failed' || evt.postingStatus === 'duplicate'
                              ? 'bg-rose-50 text-rose-700 border-rose-300'
                              : 'bg-amber-50 text-amber-700 border-amber-300'
                        }`}>
                          {evt.postingStatus === 'posted' || evt.postingStatus === 'succeeded'
                            ? (evt.isAutomationExecution ? 'EXECUTION SUCCEEDED' : 'POSTED TO GL')
                            : String(evt.postingStatus || 'PENDING').toUpperCase()}
                        </Badge>
                      </td>
                      <td className="p-3.5 text-right">
                        <div className="flex justify-end gap-1">
                          {evt.isAutomationExecution && ['failed', 'skipped'].includes(evt.postingStatus) && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleRetryExecution(evt)}
                              className="h-7 px-2.5 rounded-lg text-xs font-bold text-amber-700 hover:bg-amber-50 gap-1"
                            >
                              <RefreshCw className="h-3 w-3" /> Retry
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => onNavigateTab('logs')}
                            className="h-7 px-2.5 rounded-lg text-xs font-bold text-indigo-600 hover:bg-indigo-50 gap-1"
                          >
                            <Eye className="h-3 w-3" /> Trace
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Dry Run Result Drawer if available */}
      {dryRunResult && (
        <Card className="rounded-3xl border-indigo-200 bg-indigo-50/30 p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Badge className="bg-indigo-600 text-white font-mono text-[10px]">DRY-RUN SIMULATION VERDICT</Badge>
              <span className="text-xs text-slate-600">Simulated at {new Date(dryRunResult.timestamp).toLocaleTimeString()}</span>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setDryRunResult(null)}
              className="h-7 text-xs font-bold text-slate-500"
            >
              Dismiss
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="p-3 rounded-xl bg-white border border-indigo-100">
              <span className="text-[10px] font-black uppercase text-slate-400">Evaluated Candidates</span>
              <div className="text-xl font-black text-slate-900 mt-0.5">{dryRunResult.evaluatedCandidatesCount}</div>
            </div>
            <div className="p-3 rounded-xl bg-white border border-emerald-100">
              <span className="text-[10px] font-black uppercase text-emerald-600">Eligible to Post</span>
              <div className="text-xl font-black text-emerald-700 mt-0.5">{dryRunResult.eligibleToPostCount}</div>
            </div>
            <div className="p-3 rounded-xl bg-white border border-rose-100">
              <span className="text-[10px] font-black uppercase text-rose-600">Blocked by Exceptions</span>
              <div className="text-xl font-black text-rose-700 mt-0.5">{dryRunResult.blockedByExceptionCount}</div>
            </div>
          </div>
        </Card>
      )}

    </div>
  );
}
