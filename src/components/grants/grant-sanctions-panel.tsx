'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';
import {
  SGPC_ASSISTANCE_CATEGORIES,
  canRoleSanctionGrant,
  detectDuplicateSanctionReference,
  extractGrantMetadataFromDispatchText,
  validateMultiSourceGrantSplit,
} from '@/lib/grant-management-service';
import { SGPC_BUDGET_HEADS } from '@/lib/sgpc-budget-heads';
import type { GrantBalanceBreakdown, Party } from '@/lib/types';
import { AlertCircle, CheckCircle2, FilePlus2, FileText, Landmark, Lock, Sparkles } from 'lucide-react';
import { inrRoundedFormatter as money } from '@/lib/indian-number-formatters';


interface GrantSanctionsPanelProps {
  grants: Party[];
  breakdowns: GrantBalanceBreakdown[];
}

export function GrantSanctionsPanel({ grants, breakdowns }: GrantSanctionsPanelProps) {
  const { addParty, dispatchLetters, currentUser, currentUserProfile, currentBranchId } = useData();
  const { toast } = useToast();

  const canSanction = canRoleSanctionGrant(currentUserProfile?.role);
  const grantParties = React.useMemo(() => (grants || []).filter(g => g.type === 'Grant'), [grants]);
  const breakdownById = React.useMemo(() => new Map(breakdowns.map(b => [b.grantId, b])), [breakdowns]);

  const [categoryCode, setCategoryCode] = React.useState<string>('SALARY_ASSISTANCE');
  const [grantName, setGrantName] = React.useState('');
  const [sanctionRef, setSanctionRef] = React.useState('');
  const [sanctionDate, setSanctionDate] = React.useState(new Date().toISOString().slice(0, 10));
  const [fiscalYear, setFiscalYear] = React.useState('2026-27');
  const [validityTo, setValidityTo] = React.useState('2027-03-31');
  const [instalmentLimit, setInstalmentLimit] = React.useState('2');
  const [totalProjectCost, setTotalProjectCost] = React.useState('');
  const [sgpcAssistance, setSgpcAssistance] = React.useState('');
  const [ownFunds, setOwnFunds] = React.useState('0');
  const [donationsAndOthers, setDonationsAndOthers] = React.useState('0');
  const [selectedHeads, setSelectedHeads] = React.useState<string[]>(['C.2', 'C.3']);
  const [dispatchId, setDispatchId] = React.useState('');
  const [ocrLetterText, setOcrLetterText] = React.useState('');
  const [isSaving, setIsSaving] = React.useState(false);

  const selectedCat = SGPC_ASSISTANCE_CATEGORIES.find(c => c.code === categoryCode) || SGPC_ASSISTANCE_CATEGORIES[0];

  React.useEffect(() => {
    setSelectedHeads(selectedCat.defaultHeads.slice(0, 4));
  }, [categoryCode]);

  const duplicateMatch = React.useMemo(
    () => detectDuplicateSanctionReference(sanctionRef, grantParties),
    [sanctionRef, grantParties]
  );

  const splitValidation = React.useMemo(() => {
    const sgpcVal = Number(sgpcAssistance) || 0;
    const totalCost = Number(totalProjectCost) || sgpcVal;
    return validateMultiSourceGrantSplit({
      totalProjectCost: totalCost,
      sgpcAssistance: sgpcVal,
      ownFunds: Number(ownFunds) || 0,
      donationsAndOthers: Number(donationsAndOthers) || 0,
    });
  }, [totalProjectCost, sgpcAssistance, ownFunds, donationsAndOthers]);

  const handleImportDispatch = (id: string) => {
    setDispatchId(id);
    const letter = (dispatchLetters || []).find(l => l.id === id);
    if (!letter) return;
    const extracted = extractGrantMetadataFromDispatchText(
      letter.subject,
      letter.content,
      letter.dispatchNo,
      letter.date
    );
    if (extracted.suggestedTitle) setGrantName(extracted.suggestedTitle);
    if (extracted.sanctionRef) setSanctionRef(extracted.sanctionRef);
    if (extracted.sanctionDate) setSanctionDate(extracted.sanctionDate);
    if (extracted.fiscalYear) setFiscalYear(extracted.fiscalYear);
    if (extracted.sanctionedAmount) {
      setSgpcAssistance(String(extracted.sanctionedAmount));
      setTotalProjectCost(String(extracted.sanctionedAmount));
    }
    if (extracted.instalmentHint) setInstalmentLimit(String(extracted.instalmentHint));
    setCategoryCode(extracted.categoryCode);
    setSelectedHeads(extracted.suggestedHeads);
    toast({
      title: 'Dispatch Letter Parsed',
      description: 'Extracted sanction reference, category, and financial fields from archive letter.',
    });
  };

  const handleParseOcrText = () => {
    if (!ocrLetterText.trim()) return;
    const extracted = extractGrantMetadataFromDispatchText('SGPC Ledger Sanction Letter', ocrLetterText);
    if (extracted.sanctionRef) setSanctionRef(extracted.sanctionRef);
    if (extracted.fiscalYear) setFiscalYear(extracted.fiscalYear);
    if (extracted.sanctionedAmount) {
      setSgpcAssistance(String(extracted.sanctionedAmount));
      setTotalProjectCost(String(extracted.sanctionedAmount));
    }
    setCategoryCode(extracted.categoryCode);
    setSelectedHeads(extracted.suggestedHeads);
    toast({ title: 'Sanction Text Extracted', description: 'Populated sanction parameters from pasted letter text.' });
  };

  const toggleHead = (code: string) => {
    setSelectedHeads(prev =>
      prev.includes(code) ? prev.filter(c => c !== code) : [...prev, code]
    );
  };

  const handleCreateSanction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSanction) {
      toast({
        variant: 'destructive',
        title: 'Sanction Authority Blocked',
        description: `Role "${currentUserProfile?.role || 'unknown'}" has no authority to register financial grant sanctions.`,
      });
      return;
    }
    if (!grantName.trim() || !sanctionRef.trim()) {
      toast({ variant: 'destructive', title: 'Missing Details', description: 'Grant title and Sanction Ref are mandatory.' });
      return;
    }
    if (duplicateMatch) {
      toast({
        variant: 'destructive',
        title: 'Duplicate Sanction Reference',
        description: `Sanction Ref "${sanctionRef}" already exists on "${duplicateMatch.name}".`,
      });
      return;
    }
    const sanctionedAmt = Number(sgpcAssistance) || 0;
    if (sanctionedAmt <= 0 || !splitValidation.valid) {
      toast({
        variant: 'destructive',
        title: 'Invalid Funding Split',
        description: splitValidation.message || 'Sanctioned SGPC Ledger amount must be positive.',
      });
      return;
    }

    setIsSaving(true);
    try {
      const headNames = selectedHeads
        .map(code => SGPC_BUDGET_HEADS.find(h => h.code === code)?.name)
        .filter((n): n is string => Boolean(n));

      await addParty(
        {
          name: grantName.trim(),
          type: 'Grant',
          category: selectedCat.title,
          branchId: currentBranchId || 'main-campus',
          preapprovedAmount: sanctionedAmt,
          sanctionedAmount: sanctionedAmt,
          receivedAmount: 0,
          allocatedAmount: sanctionedAmt,
          committedAmount: 0,
          utilizedAmount: 0,
          fundingSource: 'SGPC Ledger Dharam Prachar / Education Directorate',
          sanctionRef: sanctionRef.trim(),
          sanctionDate,
          fiscalYear,
          validityFrom: sanctionDate,
          validityTo,
          grantClassification: selectedCat.defaultClassification,
          ucRequired: selectedCat.requiresUcByDefault,
          ucStatus: 'Pending',
          grantStatus: 'Active',
          grantCategoryCode: selectedCat.code,
          sgpcHeadCode: selectedCat.sgpcHeadCode,
          punjabiTitle: selectedCat.punjabiTitle,
          instalmentLimit: Number(instalmentLimit) || 1,
          eligibleBudgetHeadIds: selectedHeads,
          eligibleBudgetHeadNames: headNames,
          dispatchDocId: dispatchId || undefined,
          lifecycleStage: 'Sanctioned',
          isActive: true,
          status: 'Approved',
          multiSourceFunding: {
            sgpcAssistance: sanctionedAmt,
            ownFunds: Number(ownFunds) || 0,
            donationsAndOthers: Number(donationsAndOthers) || 0,
          },
        } as any,
        currentUser?.uid || 'system'
      );

      toast({
        title: 'Grant Sanction Registered 🟢',
        description: `${grantName.trim()} (${money.format(sanctionedAmt)}) registered under ${selectedCat.title}.`,
      });
      setGrantName('');
      setSanctionRef('');
      setSgpcAssistance('');
      setTotalProjectCost('');
      setOwnFunds('0');
      setDonationsAndOthers('0');
      setOcrLetterText('');
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'Save Error', description: (err instanceof Error ? err.message : String(err)) || 'Could not register sanction.' });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Master SGPC Financial Assistance Directory */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
        {SGPC_ASSISTANCE_CATEGORIES.map(cat => (
          <button
            key={cat.code}
            type="button"
            onClick={() => setCategoryCode(cat.code)}
            className={`text-left rounded-2xl border p-3.5 transition-all ${
              categoryCode === cat.code
                ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-500'
                : 'bg-white dark:bg-slate-900 hover:border-slate-300'
            }`}
          >
            <div className="flex items-center justify-between gap-1">
              <Badge variant="outline" className="text-[10px] font-mono">{cat.sgpcHeadCode}</Badge>
              <span className="text-[10px] font-semibold text-blue-700">{cat.defaultClassification}</span>
            </div>
            <div className="font-bold text-xs mt-2 text-slate-900 dark:text-slate-100">{cat.title}</div>
            <div className="text-[11px] text-slate-600 mt-0.5">{cat.punjabiTitle}</div>
          </button>
        ))}
      </div>

      {/* Sanction Registration + Dispatch / OCR Extraction */}
      <Card className="rounded-2xl border shadow-sm">
        <CardHeader className="pb-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base font-bold flex items-center gap-2">
                <FilePlus2 className="h-4 w-4 text-blue-600" />
                Register Sanctioned Management / Society Grant &amp; Multi-Source Funding Split
              </CardTitle>
              <CardDescription className="text-xs">
                Import directly from Dispatch Archive or paste scanned sanction letter text for automatic extraction.
              </CardDescription>
            </div>
            {!canSanction && (
              <Badge variant="destructive" className="gap-1 text-xs">
                <Lock className="h-3 w-3" /> Read-Only Role ({currentUserProfile?.role || 'Viewer'})
              </Badge>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreateSanction} className="space-y-4">
            {/* Dispatch Archive & OCR Extraction */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 rounded-xl border bg-slate-50/80 p-3">
              <div className="space-y-1.5">
                <Label className="text-[11px] font-bold flex items-center gap-1">
                  <FileText className="h-3.5 w-3.5 text-indigo-600" />
                  Import From Dispatch Archive
                </Label>
                <Select value={dispatchId} onValueChange={handleImportDispatch}>
                  <SelectTrigger className="h-9 rounded-lg text-xs bg-white">
                    <SelectValue placeholder="Choose official SGPC Ledger dispatch sanction letter..." />
                  </SelectTrigger>
                  <SelectContent>
                    {(dispatchLetters || []).slice(0, 30).map(l => (
                      <SelectItem key={l.id} value={l.id}>
                        [{l.dispatchNo}] {l.subject} ({l.date})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-[11px] font-bold flex items-center gap-1">
                  <Sparkles className="h-3.5 w-3.5 text-amber-600" />
                  OCR / Letter Text Auto-Extract
                </Label>
                <div className="flex gap-2">
                  <Textarea
                    rows={1}
                    value={ocrLetterText}
                    onChange={e => setOcrLetterText(e.target.value)}
                    placeholder="Paste scanned letter excerpt (e.g. Sanction Ref SGPC Ledger/ED/2026-88 Rs. 15,00,000 FY 2026-27)..."
                    className="min-h-[36px] rounded-lg text-xs bg-white resize-none"
                  />
                  <Button type="button" variant="outline" size="sm" onClick={handleParseOcrText} className="h-9 shrink-0 text-xs">
                    Extract
                  </Button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="sm:col-span-2 space-y-1">
                <Label className="text-xs font-bold">Grant / Assistance Title *</Label>
                <Input
                  value={grantName}
                  onChange={e => setGrantName(e.target.value)}
                  placeholder="e.g. SGPC Ledger Science Lab Modernization Grant 2026-27"
                  className="h-9 rounded-lg text-xs"
                  required
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold">Sanction Ref / Resolution No. *</Label>
                <Input
                  value={sanctionRef}
                  onChange={e => setSanctionRef(e.target.value)}
                  placeholder="e.g. SGPC-EDU-2026-104"
                  className="h-9 rounded-lg font-mono text-xs"
                  required
                />
                {duplicateMatch && (
                  <p className="text-[11px] text-rose-600 flex items-center gap-1">
                    <AlertCircle className="h-3 w-3" /> Already used by {duplicateMatch.name}
                  </p>
                )}
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold">Sanction Date / Valid Until</Label>
                <div className="flex gap-1.5">
                  <Input type="date" value={sanctionDate} onChange={e => setSanctionDate(e.target.value)} className="h-9 rounded-lg text-xs" />
                  <Input type="date" value={validityTo} onChange={e => setValidityTo(e.target.value)} className="h-9 rounded-lg text-xs" />
                </div>
              </div>
            </div>

            {/* Multi-source Budget + Grant Funding Split */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 rounded-xl border p-3 bg-white dark:bg-slate-900">
              <div className="space-y-1">
                <Label className="text-[11px] font-bold">Total Project Cost (₹)</Label>
                <Input
                  type="number"
                  min={0}
                  value={totalProjectCost}
                  onChange={e => setTotalProjectCost(e.target.value)}
                  placeholder="Auto matches grant"
                  className="h-9 rounded-lg font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] font-bold text-blue-700">Management / Society Grant Assistance (₹) *</Label>
                <Input
                  type="number"
                  min={1}
                  value={sgpcAssistance}
                  onChange={e => setSgpcAssistance(e.target.value)}
                  className="h-9 rounded-lg font-mono text-xs font-bold border-blue-300"
                  required
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] font-bold">Institution Own Budget (₹)</Label>
                <Input
                  type="number"
                  min={0}
                  value={ownFunds}
                  onChange={e => setOwnFunds(e.target.value)}
                  className="h-9 rounded-lg font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] font-bold">Donations / Other Aid (₹)</Label>
                <Input
                  type="number"
                  min={0}
                  value={donationsAndOthers}
                  onChange={e => setDonationsAndOthers(e.target.value)}
                  className="h-9 rounded-lg font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] font-bold">FY / Instalment Limit</Label>
                <div className="flex gap-1.5">
                  <Input value={fiscalYear} onChange={e => setFiscalYear(e.target.value)} className="h-9 rounded-lg text-xs" />
                  <Input type="number" min={1} max={12} value={instalmentLimit} onChange={e => setInstalmentLimit(e.target.value)} className="h-9 w-16 rounded-lg text-xs" />
                </div>
              </div>
              {Number(sgpcAssistance) > 0 && (
                <div className="lg:col-span-5 text-[11px] flex items-center gap-2 pt-1">
                  {splitValidation.valid ? (
                    <span className="text-emerald-700 flex items-center gap-1 font-medium">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Multi-source split balanced ({money.format(splitValidation.totalFunded)}).
                    </span>
                  ) : (
                    <span className="text-rose-600 flex items-center gap-1 font-medium">
                      <AlertCircle className="h-3.5 w-3.5" /> {splitValidation.message}
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Eligible Punjabi Budget Heads */}
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Eligible Permitted Institutional Budget Heads</Label>
              <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto rounded-xl border p-2.5 bg-slate-50/50">
                {SGPC_BUDGET_HEADS.slice(0, 24).map(h => {
                  const active = selectedHeads.includes(h.code);
                  return (
                    <button
                      key={h.code}
                      type="button"
                      onClick={() => toggleHead(h.code)}
                      className={`px-2 py-1 rounded-lg text-[11px] border transition-colors ${
                        active
                          ? 'bg-blue-600 text-white border-blue-600 font-semibold'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {h.code}: {h.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end">
              <Button type="submit" disabled={!canSanction || isSaving || Boolean(duplicateMatch)} className="rounded-xl text-xs font-bold">
                {isSaving ? 'Registering...' : 'Register Grant Sanction'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Registered Sanctions Summary Table */}
      <Card className="rounded-2xl border shadow-sm">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-bold flex items-center gap-2">
            <Landmark className="h-4 w-4 text-slate-700" />
            Sanctions &amp; Permitted Head Allocations ({grantParties.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-xs">Grant / Category</TableHead>
                <TableHead className="text-xs">Sanction Ref &amp; Validity</TableHead>
                <TableHead className="text-xs">Permitted Heads</TableHead>
                <TableHead className="text-right text-xs">Sanctioned</TableHead>
                <TableHead className="text-right text-xs">Verified Cash</TableHead>
                <TableHead className="text-right text-xs">Pending Receipt</TableHead>
                <TableHead className="text-xs">Stage</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {grantParties.map(g => {
                const b = breakdownById.get(g.id);
                const pending = (b?.sanctionedAmount || Number(g.sanctionedAmount ?? 0)) - (b?.receivedAmount || 0);
                return (
                  <TableRow key={g.id} className="text-xs">
                    <TableCell>
                      <div className="font-bold">{g.name}</div>
                      <div className="text-[11px] text-muted-foreground">{g.punjabiTitle || g.category}</div>
                    </TableCell>
                    <TableCell>
                      <div className="font-mono">{g.sanctionRef || '—'}</div>
                      <div className="text-[11px] text-muted-foreground">{g.sanctionDate || '—'} &rarr; {g.validityTo || 'Open'}</div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1 max-w-[200px]">
                        {(g.eligibleBudgetHeadIds || []).slice(0, 4).map(code => (
                          <Badge key={code} variant="outline" className="text-[10px] font-mono">{code}</Badge>
                        ))}
                        {(!g.eligibleBudgetHeadIds || g.eligibleBudgetHeadIds.length === 0) && <span className="text-muted-foreground">All Heads</span>}
                      </div>
                    </TableCell>
                    <TableCell className="text-right font-mono font-bold">{money.format(b?.sanctionedAmount ?? Number(g.sanctionedAmount ?? 0))}</TableCell>
                    <TableCell className="text-right font-mono text-blue-700 font-bold">{money.format(b?.receivedAmount ?? 0)}</TableCell>
                    <TableCell className="text-right font-mono text-amber-700">{money.format(pending)}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-[10px]">{g.lifecycleStage || g.ucStatus || 'Active'}</Badge>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
