'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import type { AccountHead } from '@/lib/types';
import { saveStoredAccounts } from '@/lib/accounts-store';
import { matchLedgerToCandidates } from '@/lib/tally-matching-engine';
import {
  applyAccountProposals,
  applyEnrichmentToAccount,
  buildAccountEnrichmentDiff,
  parseTallyLedgerInput,
  proposeAccountsFromTallyLedgers,
  type EnrichmentField,
  type TallyLedgerInput,
} from '@/lib/tally-master-sync';
import { CheckCircle2, FileUp, PlusCircle, Sparkles, Upload } from 'lucide-react';

type Props = {
  ledgers: TallyLedgerInput[];
  onLedgersChange: (ledgers: TallyLedgerInput[]) => void;
  accounts: AccountHead[];
  onAccountsChanged: () => void;
};

/**
 * Phase 2 (create / enrich) and Phase 4 (bulk import) of the mapping plan:
 * paste or upload the Tally ledger master and turn it into reviewed ERP chart
 * heads — or enrich an existing head field by field.
 */
export function TallyMasterSyncPanel({ ledgers, onLedgersChange, accounts, onAccountsChanged }: Props) {
  const { toast } = useToast();
  const [rawText, setRawText] = React.useState('');
  const [selectedProposals, setSelectedProposals] = React.useState<Record<string, boolean>>({});

  const [enrichAccountId, setEnrichAccountId] = React.useState('');
  const [enrichLedgerName, setEnrichLedgerName] = React.useState('');
  const [diffRows, setDiffRows] = React.useState<EnrichmentField[]>([]);

  const proposals = React.useMemo(
    () => proposeAccountsFromTallyLedgers(ledgers, accounts),
    [ledgers, accounts]
  );

  React.useEffect(() => {
    const defaults: Record<string, boolean> = {};
    proposals.forEach(proposal => {
      defaults[proposal.key] = !proposal.duplicateOf;
    });
    setSelectedProposals(defaults);
  }, [proposals]);

  const handleParse = (text: string) => {
    const parsed = parseTallyLedgerInput(text);
    if (!parsed.length) {
      toast({ variant: 'destructive', title: 'No ledgers found', description: 'Paste one ledger name per line, or name,group,code,opening balance columns.' });
      return;
    }
    onLedgersChange(parsed);
    toast({ title: `${parsed.length} Tally ledgers loaded`, description: 'Review the proposed ERP heads below before creating them.' });
  };

  const handleFile = async (file: File | null) => {
    if (!file) return;
    const text = await file.text();
    setRawText(text);
    handleParse(text);
  };

  const handleCreate = () => {
    const selected = proposals.filter(proposal => selectedProposals[proposal.key]);
    if (!selected.length) {
      toast({ title: 'Nothing selected', description: 'Tick at least one proposed ERP head to create.' });
      return;
    }
    const result = applyAccountProposals(selected, accounts);
    toast({
      title: `${result.created} account${result.created === 1 ? '' : 's'} created`,
      description: result.skipped
        ? `${result.skipped} skipped because the name or code already exists in the chart of accounts.`
        : 'They are now available in the mapping matrix and the ledger.',
    });
    onAccountsChanged();
  };

  const suggestedLedgerFor = (accountId: string) => {
    const account = accounts.find(item => item.id === accountId);
    if (!account) return '';
    const match = matchLedgerToCandidates(
      account.name,
      ledgers.map(ledger => ({
        key: ledger.name,
        targetType: 'account' as const,
        targetName: ledger.name,
        targetCode: ledger.code,
      }))
    );
    return match?.candidate.targetName || '';
  };

  React.useEffect(() => {
    if (!enrichAccountId) {
      setDiffRows([]);
      return;
    }
    const account = accounts.find(item => item.id === enrichAccountId);
    const ledger = ledgers.find(item => item.name === enrichLedgerName);
    if (!account || !ledger) {
      setDiffRows([]);
      return;
    }
    setDiffRows(buildAccountEnrichmentDiff(account, ledger));
  }, [enrichAccountId, enrichLedgerName, accounts, ledgers]);

  const handleApplyEnrichment = () => {
    const account = accounts.find(item => item.id === enrichAccountId);
    const ledger = ledgers.find(item => item.name === enrichLedgerName);
    if (!account || !ledger) return;
    const fields = diffRows.filter(row => row.apply && !row.locked).map(row => row.field);
    if (!fields.length) {
      toast({ title: 'No fields selected', description: 'Tick the Tally values you want to copy into the ERP head.' });
      return;
    }
    const updated = applyEnrichmentToAccount(account, ledger, fields);
    const next = accounts.map(item => (item.id === account.id ? updated : item));
    saveStoredAccounts(next);
    toast({ title: 'Head enriched', description: `${fields.length} field(s) updated on “${account.name}”.` });
    onAccountsChanged();
    setDiffRows(buildAccountEnrichmentDiff(updated, ledger));
  };

  return (
    <div className="space-y-5">
      <Card className="rounded-2xl border">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-black uppercase tracking-wider text-slate-700 flex items-center gap-2">
            <Upload className="h-4 w-4 text-indigo-600" /> Import Tally ledger master
          </CardTitle>
          <CardDescription className="text-[11px]">
            Paste the Tally ledger list (one per line, or <code>name, group, code, opening balance</code> columns) or upload a
            CSV/TSV export. Nothing is created until you review and confirm below.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Textarea
            value={rawText}
            onChange={event => setRawText(event.target.value)}
            placeholder={'Electricity Charges\tIndirect Expenses\tELEC-01\t12500 Dr\nSchool Fees\tDirect Income\t\t\nRamesh Kumar\tSundry Creditors\t\t45000 Cr'}
            className="min-h-[110px] text-[11px] font-mono rounded-xl"
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" onClick={() => handleParse(rawText)} className="h-8 rounded-lg text-[10px] font-black uppercase gap-1.5">
              <Sparkles className="h-3 w-3" /> Parse ledgers
            </Button>
            <label className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border text-[10px] font-black uppercase cursor-pointer hover:bg-slate-50">
              <FileUp className="h-3 w-3" /> Upload file
              <input
                type="file"
                accept=".csv,.tsv,.txt"
                className="hidden"
                onChange={event => void handleFile(event.target.files?.[0] || null)}
              />
            </label>
            {ledgers.length > 0 && (
              <Badge className="bg-indigo-100 text-indigo-800 border-none text-[9px] font-black uppercase">
                {ledgers.length} ledgers loaded
              </Badge>
            )}
          </div>
        </CardContent>
      </Card>

      <Card className="rounded-2xl border">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-black uppercase tracking-wider text-slate-700 flex items-center gap-2">
            <PlusCircle className="h-4 w-4 text-emerald-600" /> Create missing ERP heads
          </CardTitle>
          <CardDescription className="text-[11px]">
            A ledger with no matching ERP head can be created with all its data — name, code, group, opening balance —
            instead of being matched by name. Existing heads are detected and left untouched.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {proposals.length === 0 ? (
            <p className="text-[11px] text-slate-500">Import a ledger list to see proposed heads.</p>
          ) : (
            <>
              <div className="rounded-xl border overflow-hidden max-h-[280px] overflow-y-auto">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 sticky top-0">
                    <tr className="text-[9px] font-black uppercase text-slate-500">
                      <th className="px-3 py-2 w-8"></th>
                      <th className="px-3 py-2">Proposed head</th>
                      <th className="px-3 py-2">Code</th>
                      <th className="px-3 py-2">Category</th>
                      <th className="px-3 py-2">Group</th>
                      <th className="px-3 py-2">Opening</th>
                      <th className="px-3 py-2">State</th>
                    </tr>
                  </thead>
                  <tbody>
                    {proposals.map(proposal => (
                      <tr key={proposal.key} className="border-t border-slate-100">
                        <td className="px-3 py-2">
                          <input
                            type="checkbox"
                            checked={Boolean(selectedProposals[proposal.key])}
                            onChange={event =>
                              setSelectedProposals(prev => ({ ...prev, [proposal.key]: event.target.checked }))
                            }
                            className="h-3.5 w-3.5"
                          />
                        </td>
                        <td className="px-3 py-2 text-[11px] font-bold text-slate-800">{proposal.account.name}</td>
                        <td className="px-3 py-2 font-mono text-[10px] text-slate-600">{proposal.account.code}</td>
                        <td className="px-3 py-2 text-[10px] text-slate-600">{proposal.account.category}</td>
                        <td className="px-3 py-2 text-[10px] text-slate-500">{proposal.account.subCategory}</td>
                        <td className="px-3 py-2 text-[10px] text-slate-600">
                          {proposal.account.openingBalance
                            ? `₹${proposal.account.openingBalance.toFixed(2)} ${proposal.account.openingBalanceType || ''}`
                            : '—'}
                        </td>
                        <td className="px-3 py-2 text-[9px] font-black uppercase">
                          {proposal.duplicateOf ? (
                            <span className="text-amber-700">Exists — will enrich</span>
                          ) : (
                            <span className="text-emerald-700">New</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[10px] font-semibold text-slate-500">
                  {Object.values(selectedProposals).filter(Boolean).length} of {proposals.length} selected
                </span>
                <Button
                  size="sm"
                  onClick={handleCreate}
                  className="h-8 rounded-lg text-[10px] font-black uppercase gap-1.5 bg-emerald-600 hover:bg-emerald-500"
                >
                  <CheckCircle2 className="h-3 w-3" /> Create selected heads
                </Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <Card className="rounded-2xl border">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-black uppercase tracking-wider text-slate-700">Enrich an existing head</CardTitle>
          <CardDescription className="text-[11px]">
            Compare a Tally ledger with an ERP head and copy across only the fields you approve. Locked heads are read-only.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid md:grid-cols-2 gap-2">
            <select
              value={enrichAccountId}
              onChange={event => {
                const value = event.target.value;
                setEnrichAccountId(value);
                setEnrichLedgerName(suggestedLedgerFor(value));
              }}
              className="h-9 rounded-lg border text-[11px] px-2 bg-white"
            >
              <option value="">Select ERP head…</option>
              {accounts.map(account => (
                <option key={account.id} value={account.id}>
                  {account.code} — {account.name}
                </option>
              ))}
            </select>
            <select
              value={enrichLedgerName}
              onChange={event => setEnrichLedgerName(event.target.value)}
              className="h-9 rounded-lg border text-[11px] px-2 bg-white"
              disabled={!enrichAccountId}
            >
              <option value="">Select Tally ledger…</option>
              {ledgers.map(ledger => (
                <option key={ledger.name} value={ledger.name}>
                  {ledger.name}
                </option>
              ))}
            </select>
          </div>

          {diffRows.length > 0 && (
            <>
              <div className="rounded-xl border overflow-hidden">
                <table className="w-full text-left">
                  <thead className="bg-slate-50">
                    <tr className="text-[9px] font-black uppercase text-slate-500">
                      <th className="px-3 py-2 w-8"></th>
                      <th className="px-3 py-2">Field</th>
                      <th className="px-3 py-2">ERP value</th>
                      <th className="px-3 py-2">Tally value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {diffRows.map(row => (
                      <tr key={String(row.field)} className="border-t border-slate-100">
                        <td className="px-3 py-2">
                          <input
                            type="checkbox"
                            checked={row.apply}
                            disabled={row.locked || !row.tallyValue}
                            onChange={event =>
                              setDiffRows(prev =>
                                prev.map(item => (item.field === row.field ? { ...item, apply: event.target.checked } : item))
                              )
                            }
                            className="h-3.5 w-3.5"
                          />
                        </td>
                        <td className="px-3 py-2 text-[10px] font-bold text-slate-700">{row.label}</td>
                        <td className="px-3 py-2 text-[10px] text-slate-600">{row.erpValue || '—'}</td>
                        <td className="px-3 py-2 text-[10px] text-indigo-700 font-semibold">{row.tallyValue || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-slate-500">
                  {diffRows.some(row => row.locked) ? 'This head is locked — enrichment is disabled.' : 'Blank Tally values are never applied.'}
                </span>
                <Button size="sm" onClick={handleApplyEnrichment} className="h-8 rounded-lg text-[10px] font-black uppercase">
                  Apply to ERP head
                </Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
