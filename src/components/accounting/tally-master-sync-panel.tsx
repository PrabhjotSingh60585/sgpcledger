'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';
import type { AccountHead } from '@/lib/types';
import { saveStoredAccounts } from '@/lib/accounts-store';
import { saveServerChartAccounts } from '@/lib/chart-of-accounts-registry';
import { matchLedgerToCandidates } from '@/lib/tally-matching-engine';
import {
  applyAccountProposals,
  applyEnrichmentToAccount,
  buildAccountEnrichmentDiff,
  parseTallyLedgerInput,
  partitionProposals,
  proposeAccountsFromTallyLedgers,
  proposeAssetsFromTallyLedgers,
  proposeBanksFromTallyLedgers,
  proposePartiesFromTallyLedgers,
  type BankProposal,
  type EnrichmentField,
  type PartyCreateKind,
  type PartyProposal,
  type AssetProposal,
  type TallyLedgerInput,
} from '@/lib/tally-master-sync';
import { CheckCircle2, FileUp, Loader2, PlusCircle, Sparkles, Upload } from 'lucide-react';

type Props = {
  ledgers: TallyLedgerInput[];
  onLedgersChange: (ledgers: TallyLedgerInput[]) => void;
  accounts: AccountHead[];
  branchId: string;
  onAccountsChanged: () => void;
};

type CreateTarget = 'account' | PartyCreateKind | 'fixed_asset' | 'bank';

const CREATE_TARGETS: Array<{ value: CreateTarget; label: string }> = [
  { value: 'account', label: 'Chart of accounts head' },
  { value: 'Vendor', label: 'Beneficiary / party (vendor)' },
  { value: 'Staff', label: 'Beneficiary / party (staff)' },
  { value: 'Department', label: 'Beneficiary / party (department)' },
  { value: 'School', label: 'Beneficiary / party (school)' },
  { value: 'College', label: 'Beneficiary / party (college)' },
  { value: 'Budget Head', label: 'Budget head' },
  { value: 'Grant', label: 'Grant' },
  { value: 'fixed_asset', label: 'Fixed asset' },
  { value: 'bank', label: 'Bank account' },
];

type ProposalRow = {
  key: string;
  name: string;
  code: string;
  meta: string;
  amount: string;
  duplicate: boolean;
  issues: string[];
};

/**
 * Phase 2 (create / enrich) and Phase 4 (bulk import) of the mapping plan:
 * paste or upload the Tally ledger master and turn it into reviewed ERP records
 * — heads, beneficiaries, grants, fixed assets or bank accounts — or enrich an
 * existing head field by field.
 */
export function TallyMasterSyncPanel({ ledgers, onLedgersChange, accounts, branchId, onAccountsChanged }: Props) {
  const { toast } = useToast();
  const {
    parties = [],
    fixedAssets = [],
    bankDetails = [],
    currentUser,
    addParty,
    addFixedAsset,
    addBankDetail,
  } = useData();

  const [rawText, setRawText] = React.useState('');
  const [createAs, setCreateAs] = React.useState<CreateTarget>('account');
  const [selected, setSelected] = React.useState<Record<string, boolean>>({});
  const [isCreating, setIsCreating] = React.useState(false);

  const [enrichAccountId, setEnrichAccountId] = React.useState('');
  const [enrichLedgerName, setEnrichLedgerName] = React.useState('');
  const [diffRows, setDiffRows] = React.useState<EnrichmentField[]>([]);

  const proposals = React.useMemo(() => {
    if (createAs === 'account') {
      return proposeAccountsFromTallyLedgers(ledgers, accounts);
    }
    if (createAs === 'fixed_asset') {
      return proposeAssetsFromTallyLedgers(ledgers, fixedAssets);
    }
    if (createAs === 'bank') {
      return proposeBanksFromTallyLedgers(ledgers, bankDetails);
    }
    return proposePartiesFromTallyLedgers(ledgers, parties, createAs);
  }, [createAs, ledgers, accounts, fixedAssets, bankDetails, parties]);

  const rows = React.useMemo<ProposalRow[]>(() => {
    if (createAs === 'account') {
      return (proposals as ReturnType<typeof proposeAccountsFromTallyLedgers>).map(proposal => ({
        key: proposal.key,
        name: proposal.account.name,
        code: proposal.account.code,
        meta: `${proposal.account.category} · ${proposal.account.subCategory}`,
        amount: proposal.account.openingBalance
          ? `₹${proposal.account.openingBalance.toFixed(2)} ${proposal.account.openingBalanceType || ''}`.trim()
          : '—',
        duplicate: Boolean(proposal.duplicateOf),
        issues: [],
      }));
    }
    if (createAs === 'fixed_asset') {
      return (proposals as AssetProposal[]).map(proposal => ({
        key: proposal.key,
        name: proposal.asset.name,
        code: proposal.asset.assetTag,
        meta: `${proposal.asset.category} · ${proposal.asset.location}`,
        amount: proposal.asset.purchaseCost ? `₹${proposal.asset.purchaseCost.toFixed(2)}` : '—',
        duplicate: Boolean(proposal.duplicateOf),
        issues: proposal.issues,
      }));
    }
    if (createAs === 'bank') {
      return (proposals as BankProposal[]).map(proposal => ({
        key: proposal.key,
        name: proposal.bank.bankName,
        code: proposal.bank.accountNumber || '—',
        meta: [proposal.bank.accountHolderName, proposal.bank.ifscCode].filter(Boolean).join(' · '),
        amount: proposal.bank.openingBalance ? `₹${proposal.bank.openingBalance.toFixed(2)}` : '—',
        duplicate: Boolean(proposal.duplicateOf),
        issues: proposal.issues,
      }));
    }
    return (proposals as PartyProposal[]).map(proposal => ({
      key: proposal.key,
      name: proposal.party.name,
      code: proposal.tally.code || '—',
      meta: [proposal.party.category, proposal.party.gstin ? `GSTIN ${proposal.party.gstin}` : ''].filter(Boolean).join(' · ') || '—',
      amount:
        proposal.party.sanctionedAmount || proposal.party.preapprovedAmount
          ? `₹${Number(proposal.party.sanctionedAmount || proposal.party.preapprovedAmount || 0).toFixed(2)}`
          : '—',
      duplicate: Boolean(proposal.duplicateOf),
      issues: proposal.issues,
    }));
  }, [createAs, proposals]);

  React.useEffect(() => {
    const defaults: Record<string, boolean> = {};
    rows.forEach(row => {
      defaults[row.key] = !row.duplicate && row.issues.length === 0;
    });
    setSelected(defaults);
  }, [rows]);

  const handleParse = (text: string) => {
    const parsed = parseTallyLedgerInput(text);
    if (!parsed.length) {
      toast({
        variant: 'destructive',
        title: 'No ledgers found',
        description: 'Paste one ledger name per line, or columns such as name, group, code, opening balance.',
      });
      return;
    }
    onLedgersChange(parsed);
    toast({ title: `${parsed.length} Tally ledgers loaded`, description: 'Review the proposed ERP records below before creating them.' });
  };

  const handleFile = async (file: File | null) => {
    if (!file) return;
    const text = await file.text();
    setRawText(text);
    handleParse(text);
  };

  const handleCreate = async () => {
    if (!rows.length) return;
    setIsCreating(true);
    try {
      if (createAs === 'account') {
        const selectedProposals = (proposals as ReturnType<typeof proposeAccountsFromTallyLedgers>).filter(
          proposal => selected[proposal.key] && !proposal.duplicateOf
        );
        if (!selectedProposals.length) {
          toast({ title: 'Nothing to create', description: 'Tick at least one new head. Existing heads are never duplicated.' });
          return;
        }
        if (!branchId) {
          toast({ variant: 'destructive', title: 'Branch required', description: 'Select an active branch before creating chart heads.' });
          return;
        }
        const token = currentUser ? await currentUser.getIdToken() : null;
        const result = await saveServerChartAccounts(
          selectedProposals.map(proposal => proposal.account),
          { branchId, token }
        );
        if (!result.ok) {
          toast({
            variant: 'destructive',
            title: 'Server refused the chart heads',
            description: `${result.error} Nothing was saved locally, so every browser keeps the same chart.`,
          });
          return;
        }
        // Mirror the server result locally so the ledger and other local screens see it too.
        applyAccountProposals(selectedProposals, accounts);
        toast({
          title: `${result.data.created.length} account${result.data.created.length === 1 ? '' : 's'} created on the server`,
          description: result.data.skipped.length
            ? `${result.data.skipped.length} skipped because the code or name already exists.`
            : 'Visible to every browser using this branch.',
        });
        onAccountsChanged();
        return;
      }

      const { toCreate, skippedExisting, skippedIssues } = partitionProposals(proposals as any[], selected);
      if (!toCreate.length) {
        toast({
          title: 'Nothing to create',
          description: skippedExisting
            ? 'Every selected record already exists in the ERP — duplicates were not created.'
            : 'Selected records are missing required data; see the issues column.',
        });
        return;
      }

      let created = 0;
      let failed = 0;
      if (createAs === 'fixed_asset') {
        for (const proposal of toCreate as AssetProposal[]) {
          try {
            await addFixedAsset(proposal.asset);
            created += 1;
          } catch (error) {
            console.error('[Tally sync] Asset creation failed', error);
            failed += 1;
          }
        }
      } else if (createAs === 'bank') {
        for (const proposal of toCreate as BankProposal[]) {
          try {
            await addBankDetail(proposal.bank);
            created += 1;
          } catch (error) {
            console.error('[Tally sync] Bank creation failed', error);
            failed += 1;
          }
        }
      } else {
        const userId = currentUser?.uid || '';
        for (const proposal of toCreate as PartyProposal[]) {
          try {
            await addParty(proposal.party, userId);
            created += 1;
          } catch (error) {
            console.error('[Tally sync] Party creation failed', error);
            failed += 1;
          }
        }
      }

      toast({
        title: `${created} ${createAs === 'fixed_asset' ? 'fixed asset' : createAs === 'bank' ? 'bank account' : createAs.toLowerCase()} record${created === 1 ? '' : 's'} created`,
        description: [
          skippedExisting ? `${skippedExisting} skipped as existing duplicates.` : '',
          skippedIssues ? `${skippedIssues} skipped for missing data.` : '',
          failed ? `${failed} failed — check the console for the reason.` : '',
        ]
          .filter(Boolean)
          .join(' ') || 'They are now available in the mapping matrix.',
      });
      onAccountsChanged();
    } finally {
      setIsCreating(false);
    }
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

  const handleApplyEnrichment = async () => {
    const account = accounts.find(item => item.id === enrichAccountId);
    const ledger = ledgers.find(item => item.name === enrichLedgerName);
    if (!account || !ledger) return;
    const fields = diffRows.filter(row => row.apply && !row.locked).map(row => row.field);
    if (!fields.length) {
      toast({ title: 'No fields selected', description: 'Tick the Tally values you want to copy into the ERP head.' });
      return;
    }
    if (!branchId) {
      toast({ variant: 'destructive', title: 'Branch required', description: 'Select an active branch before enriching chart heads.' });
      return;
    }
    const updated = applyEnrichmentToAccount(account, ledger, fields);
    const token = currentUser ? await currentUser.getIdToken() : null;
    const result = await saveServerChartAccounts([updated], { branchId, token });
    if (!result.ok) {
      toast({
        variant: 'destructive',
        title: 'Server refused the enrichment',
        description: `${result.error} The ERP head was not changed locally either.`,
      });
      return;
    }
    // Mirror the server result locally for the ledger and local-only screens.
    saveStoredAccounts(accounts.map(item => (item.id === account.id ? updated : item)));
    toast({ title: 'Head enriched on the server', description: `${fields.length} field(s) updated on “${account.name}”.` });
    onAccountsChanged();
    setDiffRows(buildAccountEnrichmentDiff(updated, ledger));
  };

  const selectedCount = rows.filter(row => selected[row.key]).length;

  return (
    <div className="space-y-5">
      <Card className="rounded-2xl border">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-black uppercase tracking-wider text-slate-700 flex items-center gap-2">
            <Upload className="h-4 w-4 text-indigo-600" /> Import Tally ledger master
          </CardTitle>
          <CardDescription className="text-[11px]">
            Paste the Tally ledger list or upload a CSV/TSV export. Recognised columns: name, group, code, opening
            balance, GSTIN, PAN, phone, email, address, IFSC, account number, asset tag, location, sanction reference,
            category. Nothing is created until you review and confirm below.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Textarea
            value={rawText}
            onChange={event => setRawText(event.target.value)}
            placeholder={'Electricity Charges\tIndirect Expenses\tELEC-01\t12500 Dr\nRamesh Kumar\tSundry Creditors\t\t45000 Cr\t03AAAPZ1234C1ZV\t\t9876543210\nTata Truck\tVehicles\tTRK-01\t1850000 Dr'}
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
            <PlusCircle className="h-4 w-4 text-emerald-600" /> Create ERP records from Tally
          </CardTitle>
          <CardDescription className="text-[11px]">
            A ledger with no matching ERP record can be created with all the data the import carries — name, code,
            group, amount and contact/identity fields. Existing records are detected by name, code, GSTIN, PAN, asset tag
            or account number and are never duplicated.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <label className="text-[9px] font-black uppercase text-slate-400">Create as</label>
            <select
              value={createAs}
              onChange={event => setCreateAs(event.target.value as CreateTarget)}
              className="h-8 rounded-lg border text-[11px] px-2 bg-white min-w-[210px]"
            >
              {CREATE_TARGETS.map(target => (
                <option key={target.value} value={target.value}>
                  {target.label}
                </option>
              ))}
            </select>
            {createAs !== 'account' && (
              <span className="text-[10px] text-slate-500">
                Created in the ERP master for this branch, with the mapping matrix refreshed afterwards.
              </span>
            )}
          </div>

          {rows.length === 0 ? (
            <p className="text-[11px] text-slate-500">Import a ledger list to see proposed records.</p>
          ) : (
            <>
              <div className="rounded-xl border overflow-hidden max-h-[300px] overflow-y-auto">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 sticky top-0">
                    <tr className="text-[9px] font-black uppercase text-slate-500">
                      <th className="px-3 py-2 w-8"></th>
                      <th className="px-3 py-2">Proposed record</th>
                      <th className="px-3 py-2">Code / tag</th>
                      <th className="px-3 py-2">Details</th>
                      <th className="px-3 py-2">Amount</th>
                      <th className="px-3 py-2">State</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map(row => (
                      <tr key={row.key} className="border-t border-slate-100">
                        <td className="px-3 py-2">
                          <input
                            type="checkbox"
                            checked={Boolean(selected[row.key])}
                            disabled={row.duplicate || row.issues.length > 0}
                            onChange={event => setSelected(prev => ({ ...prev, [row.key]: event.target.checked }))}
                            className="h-3.5 w-3.5"
                          />
                        </td>
                        <td className="px-3 py-2 text-[11px] font-bold text-slate-800">{row.name}</td>
                        <td className="px-3 py-2 font-mono text-[10px] text-slate-600">{row.code}</td>
                        <td className="px-3 py-2 text-[10px] text-slate-500 max-w-[260px]">{row.meta}</td>
                        <td className="px-3 py-2 text-[10px] text-slate-600">{row.amount}</td>
                        <td className="px-3 py-2 text-[9px] font-black uppercase">
                          {row.duplicate ? (
                            <span className="text-amber-700">Exists — will not duplicate</span>
                          ) : row.issues.length ? (
                            <span className="text-rose-700">{row.issues[0]}</span>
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
                  {selectedCount} of {rows.length} selected
                </span>
                <Button
                  size="sm"
                  onClick={() => void handleCreate()}
                  disabled={isCreating || selectedCount === 0}
                  className="h-8 rounded-lg text-[10px] font-black uppercase gap-1.5 bg-emerald-600 hover:bg-emerald-500"
                >
                  {isCreating ? <Loader2 className="h-3 w-3 animate-spin" /> : <CheckCircle2 className="h-3 w-3" />}
                  Create selected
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
                <Button size="sm" onClick={() => void handleApplyEnrichment()} className="h-8 rounded-lg text-[10px] font-black uppercase">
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
