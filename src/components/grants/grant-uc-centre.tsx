'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useData } from '@/context/data-context';
import { useFinancialYear } from '@/context/financial-year-context';
import { useToast } from '@/hooks/use-toast';
import {
  GRANT_LIFECYCLE_STAGES,
  buildGrantUtilisationCertificateData,
  canRoleSanctionGrant,
  deriveGrantLifecycleStage,
  generateGrantUcPdfBlob,
  type GrantLifecycleStage,
} from '@/lib/grant-management-service';
import type { Expense, GrantBalanceBreakdown, Party, PurchaseOrder } from '@/lib/types';
import { Award, CheckCircle2, FileDown, Lock, Printer, QrCode, RefreshCw } from 'lucide-react';
import { inrPaiseFormatter as money } from '@/lib/indian-number-formatters';


interface GrantUcCentreProps {
  grants: Party[];
  breakdowns: GrantBalanceBreakdown[];
  expenses: Expense[];
  purchaseOrders: PurchaseOrder[];
}

export function GrantUcCentre({ grants, breakdowns, expenses, purchaseOrders }: GrantUcCentreProps) {
  const { updateParty, currentBranchId, branches, currentUserProfile } = useData();
  const { selectedFinancialYear } = useFinancialYear();
  const { toast } = useToast();

  const grantParties = React.useMemo(() => (grants || []).filter(g => g.type === 'Grant'), [grants]);
  const [selectedGrantId, setSelectedGrantId] = React.useState<string>('');
  const [interestInput, setInterestInput] = React.useState('');
  const [refundInput, setRefundInput] = React.useState('');
  const [validityExtensionDate, setValidityExtensionDate] = React.useState('');
  const [isExporting, setIsExporting] = React.useState(false);

  React.useEffect(() => {
    if (!selectedGrantId && grantParties.length > 0) {
      setSelectedGrantId(grantParties[0].id);
    }
  }, [grantParties, selectedGrantId]);

  const selectedGrant = grantParties.find(g => g.id === selectedGrantId) || grantParties[0];
  const selectedBreakdown = breakdowns.find(b => b.grantId === selectedGrant?.id);
  const canAuthoriseUc = canRoleSanctionGrant(currentUserProfile?.role);

  React.useEffect(() => {
    if (selectedGrant) {
      setInterestInput(String(selectedGrant.interestEarned ?? 0));
      setRefundInput(String(selectedGrant.refundedAmount ?? 0));
      setValidityExtensionDate(selectedGrant.validityTo || '');
    }
  }, [selectedGrant?.id]);

  const branchName = React.useMemo(() => {
    const match = (branches || []).find(b => b.id === currentBranchId);
    return match?.name || currentBranchId || 'SGPC Educational Institution';
  }, [branches, currentBranchId]);

  const ucData = React.useMemo(() => {
    if (!selectedGrant || !selectedBreakdown) return null;
    return buildGrantUtilisationCertificateData({
      grant: selectedGrant,
      breakdown: selectedBreakdown,
      expenses,
      purchaseOrders,
      branchName,
      fiscalYearLabel: selectedFinancialYear === 'ALL' ? selectedGrant.fiscalYear : selectedFinancialYear,
    });
  }, [selectedGrant, selectedBreakdown, expenses, purchaseOrders, branchName, selectedFinancialYear]);

  const currentStage: GrantLifecycleStage = selectedGrant
    ? deriveGrantLifecycleStage(selectedGrant, selectedBreakdown)
    : 'Sanctioned';

  const handleLifecycleUpdate = async (stage: GrantLifecycleStage) => {
    if (!selectedGrant) return;
    if (!canAuthoriseUc && (stage === 'UC Accepted' || stage === 'Closed')) {
      toast({
        variant: 'destructive',
        title: 'Authorisation Required',
        description: `Role "${currentUserProfile?.role || 'unknown'}" cannot certify UC Accepted or Close a grant.`,
      });
      return;
    }
    const ucStatusMap: Partial<Record<GrantLifecycleStage, Party['ucStatus']>> = {
      'Under Audit': 'In Progress',
      'UC Submitted': 'Submitted',
      'UC Accepted': 'Verified',
      Closed: 'Verified',
    };
    await updateParty(selectedGrant.id, selectedGrant.userId, {
      lifecycleStage: stage,
      ucStatus: ucStatusMap[stage] ?? selectedGrant.ucStatus,
      grantStatus: stage === 'Closed' ? 'Inactive' : selectedGrant.grantStatus,
      closedAt: stage === 'Closed' ? new Date().toISOString() : undefined,
      closedBy: stage === 'Closed' ? (currentUserProfile?.name || currentUserProfile?.displayName || 'Authorized Officer') : undefined,
    });
    toast({ title: `Grant Stage Updated: ${stage}` });
  };

  const handleSaveClosingAdjustments = async () => {
    if (!selectedGrant || !canAuthoriseUc) return;
    await updateParty(selectedGrant.id, selectedGrant.userId, {
      interestEarned: Math.max(0, Number(interestInput) || 0),
      refundedAmount: Math.max(0, Number(refundInput) || 0),
      validityTo: validityExtensionDate || selectedGrant.validityTo,
    });
    toast({ title: 'FY Closing Adjustments Saved', description: 'Interest earned, refunds & validity updated on grant ledger.' });
  };

  const handleDownloadUcPdf = async () => {
    if (!ucData) return;
    setIsExporting(true);
    try {
      const blob = await generateGrantUcPdfBlob(ucData);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${ucData.certificateNo}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
      toast({ title: 'Official SGPC UC PDF Generated', description: `${ucData.certificateNo}.pdf downloaded.` });
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'PDF Export Error', description: (err instanceof Error ? err.message : String(err)) || 'Could not generate UC PDF.' });
    } finally {
      setIsExporting(false);
    }
  };

  if (!selectedGrant || !ucData) {
    return (
      <Card className="rounded-2xl border p-8 text-center text-xs text-muted-foreground">
        Select or register a sanctioned grant to generate official Utilisation Certificates (UCs).
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      {/* Control Bar */}
      <Card className="rounded-2xl border shadow-sm">
        <CardHeader className="pb-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <Award className="h-4 w-4 text-blue-600" />
              Official SGPC Utilisation Certificate (UC) &amp; Grant Closure Centre
            </CardTitle>
            <CardDescription className="text-xs">
              Uses shared Budget 3.0 PDF typography &amp; QR verification • Certificate Ref: <span className="font-mono font-bold">{ucData.certificateNo}</span>
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={selectedGrant.id} onValueChange={setSelectedGrantId}>
              <SelectTrigger className="w-[260px] h-9 rounded-xl text-xs font-bold">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {grantParties.map(g => (
                  <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button onClick={handleDownloadUcPdf} disabled={isExporting} size="sm" className="h-9 rounded-xl text-xs font-bold gap-1.5">
              <FileDown className="h-3.5 w-3.5" />
              {isExporting ? 'Generating PDF...' : 'Export Official UC PDF'}
            </Button>
          </div>
        </CardHeader>

        {/* Grant Lifecycle Workflow Stepper */}
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {GRANT_LIFECYCLE_STAGES.map(stage => {
              const isCurrent = currentStage === stage;
              return (
                <button
                  key={stage}
                  type="button"
                  onClick={() => handleLifecycleUpdate(stage)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] border transition-colors ${
                    isCurrent
                      ? 'bg-blue-600 text-white border-blue-600 font-bold'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {stage}
                </button>
              );
            })}
          </div>

          {/* FY Closing / Interest / Refund / Validity Extension Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 rounded-xl border bg-slate-50/70 p-3 items-end">
            <div className="space-y-1">
              <Label className="text-[11px] font-bold">Interest Earned (₹)</Label>
              <Input type="number" min={0} value={interestInput} onChange={e => setInterestInput(e.target.value)} className="h-8 text-xs font-mono bg-white" />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] font-bold">Refunded / Surrendered (₹)</Label>
              <Input type="number" min={0} value={refundInput} onChange={e => setRefundInput(e.target.value)} className="h-8 text-xs font-mono bg-white" />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] font-bold">Validity / Carry-Forward Till</Label>
              <Input type="date" value={validityExtensionDate} onChange={e => setValidityExtensionDate(e.target.value)} className="h-8 text-xs bg-white" />
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!canAuthoriseUc}
              onClick={handleSaveClosingAdjustments}
              className="h-8 text-xs font-bold gap-1"
            >
              {canAuthoriseUc ? <RefreshCw className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
              Update Closing Values
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Authoritative UC Proforma Preview */}
      <Card className="rounded-2xl border shadow-sm">
        <CardContent className="p-6 space-y-4">
          <div className="text-center border-b pb-4 space-y-1">
            <div className="text-sm font-bold">ੴ ਵਾਹਿਗੁਰੂ ਜੀ ਕੀ ਫਤਹਿ ॥</div>
            <div className="text-base font-black text-slate-900 dark:text-slate-100">
              ਸ਼੍ਰੋਮਣੀ ਗੁਰਦੁਆਰਾ ਪ੍ਰਬੰਧਕ ਕਮੇਟੀ — UTILISATION CERTIFICATE (UC)
            </div>
            <div className="text-xs text-muted-foreground">
              {ucData.branchName} • {ucData.grantName} ({ucData.punjabiTitle}) • FY {ucData.fiscalYear} • Sanction Ref: {ucData.sanctionRef}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="rounded-xl border p-3">
              <div className="text-muted-foreground">Total Available Funds (Opening + Receipts + Interest)</div>
              <div className="font-mono font-black text-base text-blue-700">{money.format(ucData.totalAvailableForUtilisation)}</div>
            </div>
            <div className="rounded-xl border p-3">
              <div className="text-muted-foreground">Eligible Expenditure Recognised</div>
              <div className="font-mono font-black text-base text-amber-700">{money.format(ucData.eligibleExpenditure)}</div>
            </div>
            <div className={`rounded-xl border p-3 ${ucData.closingUnspentBalance < 0 ? 'border-rose-300 bg-rose-50' : 'bg-emerald-50/50 border-emerald-200'}`}>
              <div className="text-muted-foreground">Closing Unspent / (Deficit) Balance</div>
              <div className={`font-mono font-black text-base ${ucData.closingUnspentBalance < 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                {money.format(ucData.closingUnspentBalance)}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border">
            <Table>
              <TableHeader className="bg-slate-50">
                <TableRow>
                  <TableHead className="text-xs">Date</TableHead>
                  <TableHead className="text-xs">Voucher / Bill Ref</TableHead>
                  <TableHead className="text-xs">Particulars</TableHead>
                  <TableHead className="text-xs">Vendor / Payee</TableHead>
                  <TableHead className="text-right text-xs">Amount (INR)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {ucData.supportingVouchers.map((v, i) => (
                  <TableRow key={`${v.voucherRef}-${i}`} className="text-xs">
                    <TableCell className="font-mono">{v.date}</TableCell>
                    <TableCell className="font-mono font-semibold">{v.voucherRef}</TableCell>
                    <TableCell>{v.particulars}</TableCell>
                    <TableCell>{v.partyOrVendor}</TableCell>
                    <TableCell className="text-right font-mono font-bold">{money.format(v.amount)}</TableCell>
                  </TableRow>
                ))}
                {ucData.supportingVouchers.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-6 text-muted-foreground text-xs">
                      No posted grant vouchers found yet for supporting schedule.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>

          <div className="flex items-center justify-between pt-2 text-[11px] text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              Stage: <strong className="text-slate-900 dark:text-slate-100">{currentStage}</strong>
            </span>
            <span className="flex items-center gap-1">
              <QrCode className="h-3.5 w-3.5" /> Embedded QR verification enabled in official PDF export
            </span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
