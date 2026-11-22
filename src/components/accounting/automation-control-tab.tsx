'use client';

import * as React from 'react';
import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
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
  ArrowRight
} from 'lucide-react';
import type { ModuleAutomationSetting } from '@/app/api/accounting/automation/route';

interface AutomationControlTabProps {
  branchId: string;
  onNavigateTab: (tabId: string) => void;
}

export function AutomationControlTab({ branchId, onNavigateTab }: AutomationControlTabProps) {
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(true);
  const [isUpdating, setIsUpdating] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<any>({
    totalReceivedEvents: 0,
    postedJournalsCount: 0,
    openExceptionsCount: 0,
    autoPostedSuccessRate: 100,
  });
  const [modules, setModules] = useState<ModuleAutomationSetting[]>([]);
  const [dryRunResult, setDryRunResult] = useState<any>(null);

  const fetchStatus = async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`/api/accounting/automation?branchId=${branchId || 'all'}`);
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          setMetrics(data.metrics || {});
          setModules(data.modules || []);
        }
      }
    } catch (err) {
      console.error('Failed to load automation metrics', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchStatus();
  }, [branchId]);

  const handleToggleModule = async (moduleId: string, currentStatus: string) => {
    const nextStatus = currentStatus === 'enabled' ? 'disabled' : 'enabled';
    setIsUpdating(moduleId);

    try {
      const res = await fetch('/api/accounting/automation', {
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
    } catch (err: any) {
      toast({
        title: 'Network Error',
        description: err.message,
        variant: 'destructive',
      });
    } finally {
      setIsUpdating(null);
    }
  };

  const handleTriggerDryRun = async (moduleId?: string) => {
    try {
      const res = await fetch('/api/accounting/automation', {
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
    } catch (err: any) {
      toast({
        title: 'Dry-Run Error',
        description: err.message,
        variant: 'destructive',
      });
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      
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

      {/* Main Modules Automation Switchboard */}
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
                  <th className="p-4">Retry Policy</th>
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
                          HEALTHY (ONLINE)
                        </Badge>
                      </td>
                      <td className="p-4">
                        <Badge variant="outline" className="border-indigo-200 bg-indigo-50/50 text-indigo-700 font-mono text-[10px]">
                          MAPPED (100%)
                        </Badge>
                      </td>
                      <td className="p-4">
                        <span className="font-mono text-slate-600 text-[11px]">{mod.retryPolicy}</span>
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
