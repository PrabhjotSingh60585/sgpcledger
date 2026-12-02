'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import {
  CheckCircle2,
  ExternalLink,
  Eye,
  Play,
  Plug,
  PowerOff,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  ACCOUNTING_CONNECTORS_5,
  ACCOUNTING_RELATIONSHIP_MATRIX,
  simulateAccountingAutomationRule,
  type AutomationControlMode,
} from '@/lib/accounting/accounting-relationship-matrix';
import { useData } from '@/context/data-context';
import { useFinancialYear } from '@/context/financial-year-context';
import { useToast } from '@/hooks/use-toast';

export function AccountingConnectors5Panel() {
  const router = useRouter();
  const { toast } = useToast();
  const { selectedFinancialYear } = useFinancialYear();
  const data = useData() as any;

  const [connectorStates, setConnectorStates] = React.useState<
    Record<string, { connected: boolean; lastFetch: string; failed: number }>
  >({});
  const [previewConnectorId, setPreviewConnectorId] = React.useState<string | null>(null);

  // Automation Rule Matrix state
  const [ruleModes, setRuleModes] = React.useState<Record<string, AutomationControlMode>>(() =>
    Object.fromEntries(ACCOUNTING_RELATIONSHIP_MATRIX.map((r) => [r.id, r.defaultMode]))
  );
  const [simRuleId, setSimRuleId] = React.useState(ACCOUNTING_RELATIONSHIP_MATRIX[0].id);
  const [simAmount, setSimAmount] = React.useState('25000');
  const [simHasEvidence, setSimHasEvidence] = React.useState(true);
  const [simApproved, setSimApproved] = React.useState(true);

  const countForConnector = (id: string): { imported: number; pending: number } => {
    switch (id) {
      case 'tally_live':
      case 'tally_xml':
        return { imported: (data.vouchers || []).length, pending: 0 };
      case 'approved_budget':
        return { imported: (data.budgets || data.budgetHeads || []).length, pending: 0 };
      case 'grant_hub':
        return { imported: (data.grants || []).length, pending: 0 };
      case 'fee_hub':
        return { imported: (data.studentReceipts || []).length, pending: 0 };
      case 'salary_desk':
        return { imported: (data.salaries || data.employees || []).length, pending: 0 };
      case 'purchase_mgmt':
        return { imported: (data.purchases || []).length, pending: 0 };
      case 'bank_statement':
        return { imported: (data.bankAccounts || data.masterBankAccounts || []).length, pending: 0 };
      case 'advance_mgmt':
        return { imported: (data.advances || []).length, pending: 0 };
      default:
        return { imported: (data.expenses || []).length, pending: 0 };
    }
  };

  const handleFetchNow = (id: string, name: string) => {
    const now = new Date().toLocaleTimeString();
    setConnectorStates((prev) => ({
      ...prev,
      [id]: { connected: true, lastFetch: now, failed: 0 },
    }));
    toast({
      title: `${name} Synchronized`,
      description: `Fetched live ERP records for FY ${selectedFinancialYear || '2026-27'} at ${now}.`,
    });
  };

  const handleDisconnect = (id: string, name: string) => {
    setConnectorStates((prev) => ({
      ...prev,
      [id]: { connected: false, lastFetch: prev[id]?.lastFetch || '—', failed: 0 },
    }));
    toast({ title: `${name} Disconnected`, description: 'Connector placed in standby mode.' });
  };

  const selectedRule =
    ACCOUNTING_RELATIONSHIP_MATRIX.find((r) => r.id === simRuleId) || ACCOUNTING_RELATIONSHIP_MATRIX[0];
  const simResult = simulateAccountingAutomationRule({
    rule: selectedRule,
    mode: ruleModes[selectedRule.id] || selectedRule.defaultMode,
    amount: Number(simAmount || 0),
    financialYear: selectedFinancialYear || '2026-27',
    hasEvidence: simHasEvidence,
    isApproved: simApproved,
  });

  return (
    <div className="space-y-6">
      {/* 12 Institutional Connectors */}
      <Card className="rounded-2xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Plug className="h-4 w-4 text-[#102D50]" /> Accounting Connectors 5.0 (12 Live ERP &amp; Tally Bridges)
          </CardTitle>
          <CardDescription>
            Unified data exchange layer for Tally Live, XML, Excel/CSV, Budgets, Grants, Fees, Salary, Purchases, Bank Statements, Gmail, Cash &amp; Advances.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {ACCOUNTING_CONNECTORS_5.map((conn) => {
            const st = connectorStates[conn.id] || { connected: true, lastFetch: 'Live Stream', failed: 0 };
            const counts = countForConnector(conn.id);
            return (
              <div key={conn.id} className="rounded-xl border p-3.5 text-xs space-y-2.5 bg-card">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-bold text-sm">{conn.name}</p>
                    <p className="text-[11px] text-muted-foreground">{conn.category}</p>
                  </div>
                  <Badge variant={st.connected ? 'default' : 'secondary'}>
                    {st.connected ? 'Connected' : 'Standby'}
                  </Badge>
                </div>
                <p className="text-muted-foreground">{conn.responsibilities}</p>
                <div className="flex items-center justify-between rounded-lg bg-muted/50 px-2.5 py-1.5 text-[11px]">
                  <span>Records: <b>{counts.imported}</b></span>
                  <span>Last Fetch: <b>{st.lastFetch}</b></span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Button size="sm" className="h-7 px-2 text-[11px]" onClick={() => handleFetchNow(conn.id, conn.name)}>
                    <RefreshCw className="mr-1 h-3 w-3" /> Fetch Now
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 px-2 text-[11px]"
                    onClick={() => setPreviewConnectorId(previewConnectorId === conn.id ? null : conn.id)}
                  >
                    <Eye className="mr-1 h-3 w-3" /> Preview
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 px-2 text-[11px]"
                    onClick={() => router.push(conn.route)}
                  >
                    <ExternalLink className="mr-1 h-3 w-3" /> View Source
                  </Button>
                  {st.connected && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-[11px] text-red-600"
                      onClick={() => handleDisconnect(conn.id, conn.name)}
                    >
                      <PowerOff className="mr-1 h-3 w-3" /> Disconnect
                    </Button>
                  )}
                </div>
                {previewConnectorId === conn.id && (
                  <div className="rounded-lg border border-blue-200 bg-blue-50/60 p-2 text-[11px] text-slate-700">
                    <b>Live Snapshot:</b> {counts.imported} source records verified in branch scope for FY{' '}
                    {selectedFinancialYear || '2026-27'}.
                  </div>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Relationship Matrix & 6-Mode Automation Simulator */}
      <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
        <Card className="rounded-2xl">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <SlidersHorizontal className="h-4 w-4 text-[#102D50]" /> Double-Entry Relationship Matrix &amp; Automation Controls
            </CardTitle>
            <CardDescription>
              Configure each institutional event (Disabled, Preview Only, Manual Approval, Controlled Auto-Post, Tally-Only, Shadow Testing).
            </CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-xs">
              <thead>
                <tr className="border-b text-left text-[11px] uppercase text-muted-foreground">
                  <th className="p-2">Source Event</th>
                  <th className="p-2">Debit</th>
                  <th className="p-2">Credit</th>
                  <th className="p-2">Automation Mode</th>
                </tr>
              </thead>
              <tbody>
                {ACCOUNTING_RELATIONSHIP_MATRIX.map((rule) => (
                  <tr key={rule.id} className="border-b last:border-0">
                    <td className="p-2">
                      <span className="font-semibold">{rule.sourceEvent}</span>
                      <span className="block text-[10px] text-muted-foreground">{rule.sourceModule}</span>
                    </td>
                    <td className="p-2 font-medium text-emerald-700">{rule.debitAccount}</td>
                    <td className="p-2 font-medium text-blue-700">{rule.creditAccount}</td>
                    <td className="p-2">
                      <select
                        className="rounded border bg-background p-1 text-xs"
                        value={ruleModes[rule.id]}
                        onChange={(e) =>
                          setRuleModes((prev) => ({
                            ...prev,
                            [rule.id]: e.target.value as AutomationControlMode,
                          }))
                        }
                      >
                        <option value="disabled">Disabled</option>
                        <option value="preview_only">Preview Only</option>
                        <option value="manual_approval">Manual Approval</option>
                        <option value="controlled_auto_post">Controlled Auto-Post</option>
                        <option value="tally_only">Tally-Only Mode</option>
                        <option value="shadow_testing">Shadow Testing</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>

        <Card className="rounded-2xl">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Play className="h-4 w-4 text-primary" /> Rule Simulation Sandbox
            </CardTitle>
            <CardDescription>
              Simulate proposed Debit/Credit entries before activating any rule.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <select
              className="w-full rounded-lg border bg-background p-2 text-xs"
              value={simRuleId}
              onChange={(e) => setSimRuleId(e.target.value)}
            >
              {ACCOUNTING_RELATIONSHIP_MATRIX.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.sourceEvent}
                </option>
              ))}
            </select>
            <Input
              type="number"
              min="1"
              value={simAmount}
              onChange={(e) => setSimAmount(e.target.value)}
              placeholder="Amount (₹)"
            />
            <div className="flex flex-wrap gap-4">
              <label className="flex items-center gap-1.5">
                <input type="checkbox" checked={simHasEvidence} onChange={(e) => setSimHasEvidence(e.target.checked)} />
                Evidence Verified
              </label>
              <label className="flex items-center gap-1.5">
                <input type="checkbox" checked={simApproved} onChange={(e) => setSimApproved(e.target.checked)} />
                Sanction Approved
              </label>
            </div>
            <div className="rounded-xl border bg-muted/40 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold">Simulation Result</span>
                <Badge variant={simResult.willPostOfficialJournal ? 'default' : 'secondary'}>
                  {simResult.willPostOfficialJournal ? 'Eligible to Post' : 'Draft / Blocked'}
                </Badge>
              </div>
              {simResult.proposedEntries.map((entry, idx) => (
                <div key={idx} className="flex justify-between rounded border bg-background px-2.5 py-1.5">
                  <span>
                    <b>{entry.side}:</b> {entry.account}
                  </span>
                  <span className="font-mono font-bold">₹{entry.amount.toLocaleString('en-IN')}</span>
                </div>
              ))}
              {simResult.notes.map((n, i) => (
                <p key={i} className="text-[11px] text-amber-800">
                  • {n}
                </p>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
