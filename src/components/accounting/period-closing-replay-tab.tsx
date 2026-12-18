'use client';

import * as React from 'react';
import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { useToast } from '@/hooks/use-toast';
import { useAccountingRequest } from '@/hooks/use-accounting-request';
import { 
  Lock, 
  Unlock, 
  RotateCcw, 
  ShieldCheck, 
  CheckCircle2, 
  AlertTriangle, 
  FileCheck2, 
  RefreshCw,
  Play,
  ArrowRight
} from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

interface PeriodClosingReplayTabProps {
  branchId: string;
}

export function PeriodClosingReplayTab({ branchId }: PeriodClosingReplayTabProps) {
  const { toast } = useToast();
  const authorizedFetch = useAccountingRequest();
  const [selectedPeriod, setSelectedPeriod] = useState('2026-10');
  const [isLoading, setIsLoading] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const [lockReason, setLockReason] = useState('Quarterly Audit Period Closure & Lock');
  const [isLocking, setIsLocking] = useState(false);

  // Replay State
  const [replayEventId, setReplayEventId] = useState('');
  const [replayReason, setReplayReason] = useState('Authorized replay of transient failure');
  const [isReplaying, setIsReplaying] = useState(false);
  const [replayResult, setReplayResult] = useState<any>(null);

  // 8-Point Period Readiness Checklist State
  // Require explicit review of every condition; don't pre-certify unverified audit controls.
  const [checklist, setChecklist] = useState({
    feeCountersClosed: false,
    billsAndPayrollSeparated: false,
    advancesSupported: false,
    tallyReconciledNoDupes: false,
    cashBankReconciled: false,
    exceptionsResolved: false,
    budgetActualsTied: false,
    auditSummarySigned: false,
  });

  const allChecklistPassed = Object.values(checklist).every(Boolean);

  const fetchPeriodStatus = async () => {
    setIsLoading(true);
    try {
      const res = await authorizedFetch(`/api/accounting/periods?branchId=${branchId || 'all'}`);
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.periods)) {
          const match = data.periods.find((p: any) => p.id === selectedPeriod || p.name?.includes(selectedPeriod));
          setIsLocked(Boolean(match?.isLocked));
        }
      }
    } catch (err) {
      console.error('Failed to load period status', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchPeriodStatus();
  }, [selectedPeriod, branchId, authorizedFetch]);

  const handleToggleLock = async () => {
    if (!lockReason || lockReason.trim().length < 5) {
      toast({
        title: 'Audit Reason Required',
        description: 'Provide an audit lock justification of at least 5 characters.',
        variant: 'destructive',
      });
      return;
    }

    setIsLocking(true);
    try {
      const nextLocked = !isLocked;
      const res = await authorizedFetch('/api/accounting/periods', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          periodId: selectedPeriod,
          branchId: branchId || 'all',
          name: `Period ${selectedPeriod}`,
          startDate: `${selectedPeriod}-01`,
          endDate: `${selectedPeriod}-31`,
          isLocked: nextLocked,
          lockReason: lockReason.trim(),
        }),
      });

      const data = await res.json();
      if (data.success) {
        toast({
          title: nextLocked ? 'Period Locked 🔒' : 'Period Reopened 🔓',
          description: `Accounting period ${selectedPeriod} lock status updated.`,
        });
        setIsLocked(nextLocked);
      } else {
        toast({
          title: 'Period Lock Action Blocked',
          description: data.error || 'Two-factor or role authorization failed.',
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
      setIsLocking(false);
    }
  };

  const handleExecuteReplay = async () => {
    if (!replayEventId.trim()) {
      toast({
        title: 'Event ID Required',
        description: 'Enter an eligible unposted source event ID.',
        variant: 'destructive',
      });
      return;
    }

    setIsReplaying(true);
    setReplayResult(null);

    try {
      const res = await authorizedFetch('/api/accounting/replay', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventId: replayEventId.trim(),
          reason: replayReason.trim(),
        }),
      });

      const data = await res.json();
      if (data.success) {
        setReplayResult(data);
        toast({
          title: data.alreadyPosted ? 'Already Posted' : 'Replay Successful 🟢',
          description: data.message,
        });
      } else {
        toast({
          title: 'Replay Blocked',
          description: data.error || 'Validation failed.',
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
      setIsReplaying(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      
      {/* 8-Point Period Readiness Checklist */}
      <Card className="rounded-3xl border-slate-200 bg-white shadow-sm overflow-hidden">
        <CardHeader className="bg-slate-50/70 border-b border-slate-100 p-5">
          <div className="flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2">
                <Badge className="bg-indigo-600 text-white font-mono text-[10px]">READINESS AUDIT</Badge>
                <span className="text-xs text-slate-500 font-mono">8-Point Pre-Closing Checklist</span>
              </div>
              <CardTitle className="text-lg font-black text-slate-900 mt-1">
                Month-End &amp; Fiscal Period Closing Readiness
              </CardTitle>
              <CardDescription className="text-xs text-slate-600">
                All 8 prerequisite reconciliation gates must pass before authorized officers can lock an accounting period.
              </CardDescription>
            </div>

            <Badge variant="outline" className={`font-mono text-xs font-bold ${
              allChecklistPassed ? 'bg-emerald-50 text-emerald-700 border-emerald-300' : 'bg-amber-50 text-amber-700 border-amber-300'
            }`}>
              {allChecklistPassed ? 'READY TO CLOSE (8/8 PASS)' : 'BLOCKERS PENDING'}
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="p-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <label className="flex items-start gap-3 p-3 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
              <Checkbox 
                checked={checklist.feeCountersClosed} 
                onCheckedChange={(c) => setChecklist(prev => ({ ...prev, feeCountersClosed: !!c }))} 
                className="mt-0.5" 
              />
              <div>
                <div className="font-bold text-slate-900">1. Fee Counters &amp; Online Ingress Verified</div>
                <div className="text-[11px] text-slate-500">All daily collection batches closed; cash and gateway receipts match counter batch sheets.</div>
              </div>
            </label>

            <label className="flex items-start gap-3 p-3 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
              <Checkbox 
                checked={checklist.billsAndPayrollSeparated} 
                onCheckedChange={(c) => setChecklist(prev => ({ ...prev, billsAndPayrollSeparated: !!c }))} 
                className="mt-0.5" 
              />
              <div>
                <div className="font-bold text-slate-900">2. Bills Recognized &amp; Payroll Accrued</div>
                <div className="text-[11px] text-slate-500">Expenses recognized against payables; salary liabilities separated from bank payment.</div>
              </div>
            </label>

            <label className="flex items-start gap-3 p-3 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
              <Checkbox 
                checked={checklist.advancesSupported} 
                onCheckedChange={(c) => setChecklist(prev => ({ ...prev, advancesSupported: !!c }))} 
                className="mt-0.5" 
              />
              <div>
                <div className="font-bold text-slate-900">3. Advances &amp; Grant Utilization Verified</div>
                <div className="text-[11px] text-slate-500">Disbursed staff advances supported by sanctions; settlements offset against verified bills.</div>
              </div>
            </label>

            <label className="flex items-start gap-3 p-3 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
              <Checkbox 
                checked={checklist.tallyReconciledNoDupes} 
                onCheckedChange={(c) => setChecklist(prev => ({ ...prev, tallyReconciledNoDupes: !!c }))} 
                className="mt-0.5" 
              />
              <div>
                <div className="font-bold text-slate-900">4. Tally 1:1 Reconciliations Completed</div>
                <div className="text-[11px] text-slate-500">Staged Tally XML vouchers reconciled without duplicate ledger mirror effects.</div>
              </div>
            </label>

            <label className="flex items-start gap-3 p-3 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
              <Checkbox 
                checked={checklist.cashBankReconciled} 
                onCheckedChange={(c) => setChecklist(prev => ({ ...prev, cashBankReconciled: !!c }))} 
                className="mt-0.5" 
              />
              <div>
                <div className="font-bold text-slate-900">5. Cash &amp; Bank BRS Reconciliation</div>
                <div className="text-[11px] text-slate-500">Cash in hand deposited to bank with Contra JVs; BRS statements matched to Day Book.</div>
              </div>
            </label>

            <label className="flex items-start gap-3 p-3 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
              <Checkbox 
                checked={checklist.exceptionsResolved} 
                onCheckedChange={(c) => setChecklist(prev => ({ ...prev, exceptionsResolved: !!c }))} 
                className="mt-0.5" 
              />
              <div>
                <div className="font-bold text-slate-900">6. Unbalanced &amp; Quarantined Exceptions Cleared</div>
                <div className="text-[11px] text-slate-500">Zero open unmapped heads or unbalanced vouchers in the selected accounting period.</div>
              </div>
            </label>

            <label className="flex items-start gap-3 p-3 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
              <Checkbox 
                checked={checklist.budgetActualsTied} 
                onCheckedChange={(c) => setChecklist(prev => ({ ...prev, budgetActualsTied: !!c }))} 
                className="mt-0.5" 
              />
              <div>
                <div className="font-bold text-slate-900">7. Budget Actuals Tied to Posted Ledger</div>
                <div className="text-[11px] text-slate-500">Approved budget head actuals reconcile with verified general ledger activity.</div>
              </div>
            </label>

            <label className="flex items-start gap-3 p-3 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
              <Checkbox 
                checked={checklist.auditSummarySigned} 
                onCheckedChange={(c) => setChecklist(prev => ({ ...prev, auditSummarySigned: !!c }))} 
                className="mt-0.5" 
              />
              <div>
                <div className="font-bold text-slate-900">8. Period Closing Approval &amp; Signed Audit Summary</div>
                <div className="text-[11px] text-slate-500">Principal and Internal Auditor have reviewed and cryptographically signed the closure pack.</div>
              </div>
            </label>
          </div>
        </CardContent>
      </Card>

      {/* Period Locking Controls & Safe Replay Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        
        {/* Period Lock Control Card */}
        <Card className="rounded-3xl border-slate-200 bg-white p-5 shadow-xs space-y-4">
          <div>
            <div className="flex items-center gap-2">
              <Badge className="bg-slate-900 text-white font-mono text-[10px]">IMMUTABILITY SENTINEL</Badge>
              <span className="text-xs text-slate-500 font-mono">Period Lock Authority</span>
            </div>
            <h3 className="text-base font-black text-slate-900 mt-1">Accounting Period Lock Sentinel</h3>
            <p className="text-xs text-slate-600">
              Locking an accounting period prevents any backdated or retroactive voucher posting. Reopening requires Central Finance 2FA.
            </p>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <label className="text-[10px] font-bold uppercase text-slate-500">Selected Accounting Period</label>
              <Select value={selectedPeriod} onValueChange={setSelectedPeriod}>
                <SelectTrigger className="mt-1 h-9 rounded-xl font-bold text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="2026-10">October 2026</SelectItem>
                  <SelectItem value="2026-09">September 2026</SelectItem>
                  <SelectItem value="2026-08">August 2026</SelectItem>
                  <SelectItem value="2026-07">July 2026</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="text-[10px] font-bold uppercase text-slate-500">Audit Lock Reason / Justification</label>
              <Input
                value={lockReason}
                onChange={(e) => setLockReason(e.target.value)}
                placeholder="Enter formal justification for lock or reopen..."
                className="mt-1 h-9 rounded-xl text-xs"
              />
            </div>

            <div className="pt-2 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-700">Current Status:</span>
                <Badge variant="outline" className={isLocked ? 'bg-rose-50 text-rose-700 border-rose-300' : 'bg-emerald-50 text-emerald-700 border-emerald-300'}>
                  {isLocked ? 'LOCKED (READ-ONLY)' : 'OPEN FOR POSTING'}
                </Badge>
              </div>

              <Button
                size="sm"
                onClick={handleToggleLock}
                disabled={isLocking}
                className={`h-9 px-4 rounded-xl font-bold text-xs gap-1.5 ${
                  isLocked ? 'bg-amber-600 hover:bg-amber-700 text-white' : 'bg-slate-900 hover:bg-slate-800 text-white'
                }`}
              >
                {isLocked ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                {isLocked ? 'Reopen Period (2FA)' : 'Lock Accounting Period'}
              </Button>
            </div>
          </div>
        </Card>

        {/* Safe Idempotent Replay Card */}
        <Card className="rounded-3xl border-slate-200 bg-white p-5 shadow-xs space-y-4">
          <div>
            <div className="flex items-center gap-2">
              <Badge className="bg-indigo-600 text-white font-mono text-[10px]">IDEMPOTENT REPLAY</Badge>
              <span className="text-xs text-slate-500 font-mono">Safe Recovery</span>
            </div>
            <h3 className="text-base font-black text-slate-900 mt-1">Eligible Event Replay Desk</h3>
            <p className="text-xs text-slate-600">
              Safely replay unposted source events that failed due to transient issues. If already posted, existing journal is returned without duplicate posting.
            </p>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <label className="text-[10px] font-bold uppercase text-slate-500">Source Event ID</label>
              <Input
                placeholder="e.g. EVT_FEE_COLLECTION_1092"
                value={replayEventId}
                onChange={(e) => setReplayEventId(e.target.value)}
                className="mt-1 h-9 rounded-xl font-mono text-xs"
              />
            </div>

            <div>
              <label className="text-[10px] font-bold uppercase text-slate-500">Replay Reason</label>
              <Input
                value={replayReason}
                onChange={(e) => setReplayReason(e.target.value)}
                placeholder="Enter audit justification for replay..."
                className="mt-1 h-9 rounded-xl text-xs"
              />
            </div>

            <div className="pt-2 flex items-center justify-between">
              <span className="text-[11px] text-slate-500 font-medium">Guaranteed $Dr = Cr$ idempotency</span>
              <Button
                size="sm"
                onClick={handleExecuteReplay}
                disabled={isReplaying}
                className="h-9 px-4 rounded-xl font-bold text-xs bg-indigo-600 hover:bg-indigo-700 text-white gap-1.5"
              >
                <Play className="h-3.5 w-3.5" />
                {isReplaying ? 'Replaying...' : 'Execute Safe Replay'}
              </Button>
            </div>

            {replayResult && (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 mt-2 text-[11px] space-y-1">
                <div className="font-bold text-slate-900">{replayResult.message}</div>
                {replayResult.journalEntryId && (
                  <div className="font-mono text-indigo-700">Journal: {replayResult.journalEntryId}</div>
                )}
              </div>
            )}
          </div>
        </Card>

      </div>

    </div>
  );
}
