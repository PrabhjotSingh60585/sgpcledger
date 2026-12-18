'use client';

import * as React from 'react';
import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { useAccountingRequest } from '@/hooks/use-accounting-request';
import { 
  Plus, 
  RefreshCw, 
  Play, 
  CheckCircle2, 
  AlertTriangle, 
  Lock, 
  ShieldCheck, 
  Layers, 
  Sparkles,
  FileCheck2,
  Trash2,
  Eye,
  SlidersHorizontal
} from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import type { AccountingAutomationRule } from '@/app/api/accounting/rules/route';

interface RuleMappingRegisterTabProps {
  branchId: string;
}

export function RuleMappingRegisterTab({ branchId }: RuleMappingRegisterTabProps) {
  const { toast } = useToast();
  const authorizedFetch = useAccountingRequest();
  const [isLoading, setIsLoading] = useState(true);
  const [rules, setRules] = useState<AccountingAutomationRule[]>([]);
  const [filterModule, setFilterModule] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');

  // New Rule Modal State
  const [isNewRuleModalOpen, setIsNewRuleModalOpen] = useState(false);
  const [newRuleCode, setNewRuleCode] = useState('');
  const [newRuleName, setNewRuleName] = useState('');
  const [newSourceModule, setNewSourceModule] = useState('fee_collection');
  const [newDebitAccountId, setNewDebitAccountId] = useState('acc-1020'); // SBI
  const [newCreditAccountId, setNewCreditAccountId] = useState('acc-3030'); // Fee income
  const [newPriority, setNewPriority] = useState('10');
  const [newEffectiveFrom, setNewEffectiveFrom] = useState('2026-04-01');
  const [isSubmittingRule, setIsSubmittingRule] = useState(false);

  // Simulation / Shadow Test State
  const [selectedRuleForSim, setSelectedRuleForSim] = useState<AccountingAutomationRule | null>(null);
  const [simulationResult, setSimulationResult] = useState<any>(null);

  const fetchRules = async () => {
    setIsLoading(true);
    try {
      const url = `/api/accounting/rules?branchId=${branchId || 'all'}&sourceModule=${filterModule}&status=${filterStatus}`;
      const res = await authorizedFetch(url);
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          setRules(data.rules || []);
        }
      }
    } catch (err) {
      console.error('Failed to load accounting rules', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchRules();
  }, [branchId, filterModule, filterStatus, authorizedFetch]);

  const handleCreateRuleDraft = async () => {
    if (!newRuleCode.trim() || !newRuleName.trim()) {
      toast({
        title: 'Validation Error',
        description: 'Rule code and rule name are required.',
        variant: 'destructive',
      });
      return;
    }

    setIsSubmittingRule(true);
    try {
      const res = await authorizedFetch('/api/accounting/rules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'draft',
          ruleCode: newRuleCode.trim(),
          name: newRuleName.trim(),
          sourceModule: newSourceModule,
          branchScope: branchId || 'all',
          priority: Number(newPriority) || 10,
          effectiveFrom: newEffectiveFrom,
          lineTemplates: [
            { accountType: 'debit', accountId: newDebitAccountId, amountExpression: 'event.amount' },
            { accountType: 'credit', accountId: newCreditAccountId, amountExpression: 'event.amount' },
          ],
        }),
      });

      const data = await res.json();
      if (data.success) {
        toast({
          title: 'Rule Draft Created',
          description: `Rule ${newRuleCode} is created in draft mode.`,
        });
        setIsNewRuleModalOpen(false);
        setNewRuleCode('');
        setNewRuleName('');
        fetchRules();
      } else {
        toast({
          title: 'Error Creating Rule',
          description: data.error || 'Failed to save rule draft.',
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
      setIsSubmittingRule(false);
    }
  };

  const handleSimulateRule = async (rule: AccountingAutomationRule) => {
    setSelectedRuleForSim(rule);
    try {
      const res = await authorizedFetch('/api/accounting/rules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'shadow_test',
          rule,
          sampleEvent: { amount: 15000 },
        }),
      });

      const data = await res.json();
      if (data.success) {
        setSimulationResult(data.simulation);
      }
    } catch (err: unknown) {
      toast({
        title: 'Simulation Error',
        description: (err instanceof Error ? err.message : String(err)),
        variant: 'destructive',
      });
    }
  };

  const handleApproveRule = async (ruleId: string) => {
    try {
      const res = await authorizedFetch('/api/accounting/rules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'approve',
          ruleId,
          reason: 'Authorized central approval after shadow simulation.',
        }),
      });

      const data = await res.json();
      if (data.success) {
        toast({
          title: 'Rule Approved & Activated 🟢',
          description: data.message,
        });
        fetchRules();
      } else {
        toast({
          title: 'Approval Blocked',
          description: data.error || 'Could not approve rule.',
          variant: 'destructive',
        });
      }
    } catch (err: unknown) {
      toast({
        title: 'Network Error',
        description: (err instanceof Error ? err.message : String(err)),
        variant: 'destructive',
      });
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      
      {/* Top Banner and Actions */}
      <Card className="rounded-3xl border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Badge className="bg-indigo-600 text-white font-mono text-[10px]">RULE &amp; MAPPING REGISTER</Badge>
              <span className="text-xs text-slate-500 font-mono">Deterministic Logic Engine</span>
            </div>
            <h2 className="text-lg font-black text-slate-900 mt-1">Versioned Accounting Rule Definitions</h2>
            <p className="text-xs text-slate-600">
              Inspect, draft, shadow-test, and approve deterministic posting rules mapped to approved Chart of Accounts and Tally heads.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              onClick={() => setIsNewRuleModalOpen(true)}
              className="h-9 px-3.5 rounded-xl font-bold text-xs bg-indigo-600 hover:bg-indigo-700 text-white gap-1.5 shadow-xs"
            >
              <Plus className="h-3.5 w-3.5" /> Draft New Rule
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={fetchRules}
              className="h-9 rounded-xl font-bold text-xs gap-1.5 border-slate-200"
            >
              <RefreshCw className={`h-3 w-3 ${isLoading ? 'animate-spin' : ''}`} /> Refresh
            </Button>
          </div>
        </div>
      </Card>

      {/* Rules Table */}
      <Card className="rounded-3xl border-slate-200 bg-white shadow-sm overflow-hidden">
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100/70 text-slate-600 font-bold uppercase tracking-wider text-[10px] border-b border-slate-200">
                <tr>
                  <th className="p-4">Rule Code &amp; Name</th>
                  <th className="p-4">Source Module</th>
                  <th className="p-4">Version &amp; Priority</th>
                  <th className="p-4">Status</th>
                  <th className="p-4">Effective From</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rules.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-500">
                      No custom rules registered yet. Default deterministic posting rules apply.
                    </td>
                  </tr>
                ) : (
                  rules.map((rule) => {
                    const isActive = rule.status === 'active';
                    const isDraft = rule.status === 'draft';
                    const isPending = rule.status === 'pending_approval';
                    return (
                      <tr key={rule.id} className="hover:bg-slate-50/60 transition-colors">
                        <td className="p-4">
                          <div className="font-bold text-slate-900">{rule.name}</div>
                          <div className="text-[10px] font-mono text-indigo-700 font-bold">{rule.ruleCode}</div>
                        </td>
                        <td className="p-4">
                          <Badge variant="outline" className="text-[10px] font-mono uppercase bg-slate-50">
                            {rule.sourceModule}
                          </Badge>
                        </td>
                        <td className="p-4 font-mono">
                          <div className="font-bold text-slate-800">v{rule.version}</div>
                          <div className="text-[10px] text-slate-400">Priority: {rule.priority}</div>
                        </td>
                        <td className="p-4">
                          <Badge variant="outline" className={`text-[10px] font-bold ${
                            isActive ? 'bg-emerald-50 text-emerald-700 border-emerald-300' :
                            isPending ? 'bg-amber-50 text-amber-700 border-amber-300' :
                            isDraft ? 'bg-blue-50 text-blue-700 border-blue-300' :
                            'bg-slate-50 text-slate-600 border-slate-200'
                          }`}>
                            {rule.status.toUpperCase()}
                          </Badge>
                        </td>
                        <td className="p-4 font-mono text-slate-600">
                          {rule.effectiveFrom}
                        </td>
                        <td className="p-4 text-right space-x-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleSimulateRule(rule)}
                            className="h-7 px-2.5 rounded-lg text-xs font-bold text-indigo-600 hover:bg-indigo-50"
                          >
                            Shadow Test
                          </Button>
                          {isPending && (
                            <Button
                              variant="default"
                              size="sm"
                              onClick={() => handleApproveRule(rule.id)}
                              className="h-7 px-2.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white"
                            >
                              Approve
                            </Button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Shadow Test Simulation Results Drawer */}
      {selectedRuleForSim && simulationResult && (
        <Card className="rounded-3xl border-indigo-200 bg-indigo-50/20 p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between border-b pb-2">
            <div className="flex items-center gap-2">
              <Badge className="bg-indigo-600 text-white font-mono text-[10px]">SHADOW TEST SIMULATION</Badge>
              <span className="text-xs font-bold text-slate-900">Rule: {selectedRuleForSim.ruleCode}</span>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => { setSelectedRuleForSim(null); setSimulationResult(null); }}
              className="h-7 text-xs font-bold text-slate-500"
            >
              Close
            </Button>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between font-bold">
              <span>Proposed Double-Entry Journal State:</span>
              <Badge variant="outline" className={simulationResult.isBalanced ? 'bg-emerald-50 text-emerald-700 border-emerald-300' : 'bg-rose-50 text-rose-700 border-rose-300'}>
                {simulationResult.isBalanced ? 'BALANCED ($Dr = Cr$)' : 'UNBALANCED'}
              </Badge>
            </div>

            {simulationResult.collisionWarning && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 font-bold">
                ⚠️ {simulationResult.collisionWarning}
              </div>
            )}

            <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 font-bold text-slate-700">
                  <tr>
                    <th className="p-2">Account Head ID</th>
                    <th className="p-2 text-right">Debit (Dr)</th>
                    <th className="p-2 text-right">Credit (Cr)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {simulationResult.simulatedJournalLines.map((line: any, idx: number) => (
                    <tr key={idx}>
                      <td className="p-2 font-mono font-medium">{line.accountName}</td>
                      <td className="p-2 text-right font-mono font-bold text-slate-900">{line.debit > 0 ? `₹${line.debit.toLocaleString('en-IN')}` : '-'}</td>
                      <td className="p-2 text-right font-mono font-bold text-slate-900">{line.credit > 0 ? `₹${line.credit.toLocaleString('en-IN')}` : '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </Card>
      )}

      {/* Draft New Rule Modal */}
      <Dialog open={isNewRuleModalOpen} onOpenChange={setIsNewRuleModalOpen}>
        <DialogContent className="max-w-xl rounded-3xl p-6">
          <DialogHeader className="space-y-1">
            <DialogTitle className="text-xl font-black text-slate-900">Draft Deterministic Accounting Rule</DialogTitle>
            <DialogDescription className="text-xs text-slate-600">
              Create a versioned mapping rule to specify which Chart of Accounts heads are debited and credited upon source events.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-500">Rule Code</label>
                <Input
                  placeholder="e.g. RULE_FEE_COUNTER_AUTO"
                  value={newRuleCode}
                  onChange={(e) => setNewRuleCode(e.target.value)}
                  className="mt-1 h-9 rounded-xl font-mono text-xs uppercase"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-500">Source Module</label>
                <Select value={newSourceModule} onValueChange={setNewSourceModule}>
                  <SelectTrigger className="mt-1 h-9 rounded-xl font-bold text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="fee_collection">Fee Collection Day-Close</SelectItem>
                    <SelectItem value="payroll_accrual">Staff Payroll Accrual</SelectItem>
                    <SelectItem value="vendor_bill">Vendor Bills</SelectItem>
                    <SelectItem value="advance_disbursement">Staff Advances</SelectItem>
                    <SelectItem value="cash_bank_deposit">Cash-to-Bank Deposit</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <label className="text-[10px] font-bold uppercase text-slate-500">Rule Display Name</label>
              <Input
                placeholder="e.g. Student Academic Fee Counter Collection Rule"
                value={newRuleName}
                onChange={(e) => setNewRuleName(e.target.value)}
                className="mt-1 h-9 rounded-xl text-xs"
              />
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
              <span className="text-[10px] font-black uppercase text-slate-500">Balanced Double-Entry Line Template ($Dr = Cr$)</span>
              
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-bold text-slate-500">Debit Head (Dr)</label>
                  <Input
                    placeholder="e.g. acc-1020"
                    value={newDebitAccountId}
                    onChange={(e) => setNewDebitAccountId(e.target.value)}
                    className="mt-1 h-9 rounded-xl font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500">Credit Head (Cr)</label>
                  <Input
                    placeholder="e.g. acc-3030"
                    value={newCreditAccountId}
                    onChange={(e) => setNewCreditAccountId(e.target.value)}
                    className="mt-1 h-9 rounded-xl font-mono text-xs"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-500">Execution Priority</label>
                <Input
                  type="number"
                  value={newPriority}
                  onChange={(e) => setNewPriority(e.target.value)}
                  className="mt-1 h-9 rounded-xl text-xs"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-500">Effective From Date</label>
                <Input
                  type="date"
                  value={newEffectiveFrom}
                  onChange={(e) => setNewEffectiveFrom(e.target.value)}
                  className="mt-1 h-9 rounded-xl text-xs font-mono"
                />
              </div>
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsNewRuleModalOpen(false)}
              className="h-9 rounded-xl font-bold text-xs"
            >
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={handleCreateRuleDraft}
              disabled={isSubmittingRule}
              className="h-9 rounded-xl font-bold text-xs bg-indigo-600 hover:bg-indigo-700 text-white"
            >
              {isSubmittingRule ? 'Saving Draft...' : 'Save Rule Draft'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </div>
  );
}
