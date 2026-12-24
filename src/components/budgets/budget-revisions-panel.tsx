'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { GitBranch, Plus, ShieldCheck, XCircle, CheckCircle2, AlertTriangle, ArrowRightLeft } from 'lucide-react';
import type {
  BudgetDocument,
  BudgetRevisionRequest,
  BudgetRevisionRequestType,
} from '@/types/budget-builder';
import type { BudgetControlSummary } from '@/lib/budget-analytics';
import { canRoleSanctionBudgetRevision } from '@/lib/budget-analytics';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

const REVISION_TYPES: ReadonlyArray<{ type: BudgetRevisionRequestType; desc: string }> = [
  { type: 'Supplementary Budget', desc: 'Request additional sanctioned funds beyond original allocation' },
  { type: 'Reappropriation', desc: 'Transfer unused allocation between existing approved heads' },
  { type: 'Budget Surrender', desc: 'Return unspent sanctioned allocation back to SGPC Ledger pool' },
  { type: 'Emergency Expenditure', desc: 'Request exceptional sanction for urgent institutional need' },
  { type: 'Revised Estimate', desc: 'Update current FY forecast without altering sanctioned ceiling' },
  { type: 'Capital Project Demand', desc: 'Request dedicated infrastructure / building capital allocation' },
];

interface BudgetRevisionsPanelProps {
  budget: BudgetDocument;
  summary: BudgetControlSummary;
  requests: BudgetRevisionRequest[];
  currentUserName: string;
  currentUserRole?: string | null;
  onCreateRequest: (req: BudgetRevisionRequest) => void;
  onReviewRequest: (requestId: string, decision: 'APPROVED' | 'REJECTED', remarks: string) => void;
}

const fmtINR = (val: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(val || 0);

export function BudgetRevisionsPanel({
  budget,
  summary,
  requests,
  currentUserName,
  currentUserRole,
  onCreateRequest,
  onReviewRequest,
}: BudgetRevisionsPanelProps) {
  const { toast } = useToast();
  const canSanction = canRoleSanctionBudgetRevision(currentUserRole);

  const [requestType, setRequestType] = React.useState<BudgetRevisionRequestType>('Supplementary Budget');
  const [targetHeadId, setTargetHeadId] = React.useState<string>('');
  const [sourceHeadId, setSourceHeadId] = React.useState<string>('');
  const [requestedAmount, setRequestedAmount] = React.useState<string>('');
  const [justification, setJustification] = React.useState<string>('');
  const [supportingDocRef, setSupportingDocRef] = React.useState<string>('');
  const [reviewNoteById, setReviewNoteById] = React.useState<Record<string, string>>({});

  React.useEffect(() => {
    if (!targetHeadId && budget.heads.length > 0) {
      const firstExp = budget.heads.find((h) => h.category === 'expense') || budget.heads[0];
      setTargetHeadId(firstExp.headId);
    }
  }, [budget.heads, targetHeadId]);

  const targetDetail = summary.headDetails.find((h) => h.headId === targetHeadId);
  const sourceDetail = summary.headDetails.find((h) => h.headId === sourceHeadId);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(requestedAmount) || 0;
    if (!targetDetail || amt <= 0 || !justification.trim()) {
      toast({
        variant: 'destructive',
        title: 'Incomplete Revision Request',
        description: 'Select a budget head, enter a positive amount, and provide clear justification.',
      });
      return;
    }
    if (requestType === 'Reappropriation') {
      if (!sourceDetail || sourceDetail.headId === targetDetail.headId) {
        toast({
          variant: 'destructive',
          title: 'Valid Source Head Required',
          description: 'Select a different source budget head with available surplus for reappropriation.',
        });
        return;
      }
      if (amt > Math.max(0, sourceDetail.available)) {
        toast({
          variant: 'destructive',
          title: 'Insufficient Available Balance',
          description: `Source head ${sourceDetail.headCode} only has ${fmtINR(sourceDetail.available)} available.`,
        });
        return;
      }
    }

    const req: BudgetRevisionRequest = {
      id: `rev-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      budgetId: budget.budgetId,
      financialYear: budget.financialYear,
      branchId: budget.branchId,
      institutionName: budget.institutionName || budget.budgetHead,
      requestType,
      targetHeadId: targetDetail.headId,
      targetHeadCode: targetDetail.headCode,
      targetHeadName: `${targetDetail.punjabiName} (${targetDetail.englishName})`,
      sourceHeadId: requestType === 'Reappropriation' ? sourceDetail?.headId : undefined,
      sourceHeadCode: requestType === 'Reappropriation' ? sourceDetail?.headCode : undefined,
      sourceHeadName: requestType === 'Reappropriation' && sourceDetail ? `${sourceDetail.punjabiName} (${sourceDetail.englishName})` : undefined,
      existingAllocation: targetDetail.sanctioned,
      actualExpenditure: targetDetail.actual,
      committedAmount: targetDetail.committed,
      remainingFunds: targetDetail.available,
      requestedAmount: amt,
      justification: justification.trim(),
      supportingDocRef: supportingDocRef.trim() || undefined,
      status: 'SUBMITTED',
      requestedBy: currentUserName,
      requestedByRole: currentUserRole || undefined,
      requestedAt: new Date().toISOString(),
    };

    onCreateRequest(req);
    setRequestedAmount('');
    setJustification('');
    setSupportingDocRef('');
    toast({
      title: 'Revision Request Submitted',
      description: `${requestType} for ${targetDetail.headCode} submitted to SGPC Ledger sanctioning authority.`,
    });
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* CREATE SUPPLEMENTARY / REAPPROPRIATION REQUEST */}
        <Card className="lg:col-span-1 rounded-3xl border-slate-200 shadow-sm">
          <CardHeader className="border-b pb-4">
            <CardTitle className="text-base font-black flex items-center gap-2">
              <ArrowRightLeft className="h-4 w-4 text-purple-600" />
              New Supplementary / Reappropriation
            </CardTitle>
            <CardDescription className="text-xs">
              All modifications become effective only after authorised SGPC Ledger approval.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-4 sm:p-5">
            <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
              <div className="space-y-1">
                <Label className="text-[11px] font-black uppercase text-slate-600">Request Type</Label>
                <Select value={requestType} onValueChange={(v) => setRequestType(v as BudgetRevisionRequestType)}>
                  <SelectTrigger className="h-9 text-xs font-bold">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {REVISION_TYPES.map((t) => (
                      <SelectItem key={t.type} value={t.type} className="text-xs font-semibold">
                        {t.type}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-[10px] text-slate-500">
                  {REVISION_TYPES.find((t) => t.type === requestType)?.desc}
                </p>
              </div>

              {requestType === 'Reappropriation' && (
                <div className="space-y-1">
                  <Label className="text-[11px] font-black uppercase text-slate-600">Source Head (Transfer From)</Label>
                  <Select value={sourceHeadId} onValueChange={setSourceHeadId}>
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue placeholder="Choose source head..." />
                    </SelectTrigger>
                    <SelectContent className="max-h-64">
                      {summary.headDetails
                        .filter((h) => h.category === 'expense' && h.available > 0)
                        .map((h) => (
                          <SelectItem key={h.headId} value={h.headId} className="text-xs">
                            [{h.headCode}] {h.punjabiName} · Avail: {fmtINR(h.available)}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div className="space-y-1">
                <Label className="text-[11px] font-black uppercase text-slate-600">
                  {requestType === 'Reappropriation' ? 'Target Head (Transfer To)' : 'Target Budget Head'}
                </Label>
                <Select value={targetHeadId} onValueChange={setTargetHeadId}>
                  <SelectTrigger className="h-9 text-xs font-semibold">
                    <SelectValue placeholder="Select budget head..." />
                  </SelectTrigger>
                  <SelectContent className="max-h-64">
                    {summary.headDetails.map((h) => (
                      <SelectItem key={h.headId} value={h.headId} className="text-xs">
                        [{h.headCode}] {h.punjabiName} ({h.englishName})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {targetDetail && (
                <div className="grid grid-cols-3 gap-2 rounded-2xl border bg-slate-50 p-2.5 text-[10px]">
                  <div>
                    <span className="text-slate-500 block">Sanctioned</span>
                    <strong className="font-mono text-slate-900">{fmtINR(targetDetail.sanctioned)}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Spent + Comm.</span>
                    <strong className="font-mono text-indigo-700">{fmtINR(targetDetail.actual + targetDetail.committed)}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Remaining</span>
                    <strong className={cn('font-mono', targetDetail.available < 0 ? 'text-rose-600' : 'text-emerald-700')}>
                      {fmtINR(targetDetail.available)}
                    </strong>
                  </div>
                </div>
              )}

              <div className="space-y-1">
                <Label className="text-[11px] font-black uppercase text-slate-600">Requested Amount (₹) *</Label>
                <Input
                  type="number"
                  min={1}
                  required
                  placeholder="Enter amount in INR"
                  value={requestedAmount}
                  onChange={(e) => setRequestedAmount(e.target.value)}
                  className="h-9 text-xs font-mono font-bold"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-[11px] font-black uppercase text-slate-600">Supporting Document / Estimate Ref</Label>
                <Input
                  placeholder="e.g. Resolution / Quotation #2026-14"
                  value={supportingDocRef}
                  onChange={(e) => setSupportingDocRef(e.target.value)}
                  className="h-8 text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-[11px] font-black uppercase text-slate-600">Justification *</Label>
                <Textarea
                  required
                  placeholder="Explain institutional necessity, expenditure variance, and urgency..."
                  value={justification}
                  onChange={(e) => setJustification(e.target.value)}
                  className="text-xs min-h-[75px]"
                />
              </div>

              <Button type="submit" className="w-full h-9 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold gap-1.5">
                <Plus className="h-4 w-4" /> Submit Revision Request
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* REVISION & REAPPROPRIATION REGISTER + SANCTION CONTROLS */}
        <Card className="lg:col-span-2 rounded-3xl border-slate-200 shadow-sm overflow-hidden">
          <CardHeader className="bg-slate-50/80 border-b pb-4 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base font-black flex items-center gap-2">
                <GitBranch className="h-4 w-4 text-purple-600" />
                Supplementary, Reappropriation &amp; Surrender Register
              </CardTitle>
              <CardDescription className="text-xs">
                {canSanction
                  ? 'You hold delegated sanctioning authority to approve or reject pending requests.'
                  : 'Read-only status monitor — sanction is restricted to authorised SGPC Ledger finance/executive authorities.'}
              </CardDescription>
            </div>
            <Badge variant="outline" className="font-mono text-xs">{requests.length} Request(s)</Badge>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            {requests.length === 0 ? (
              <div className="py-12 text-center text-slate-500 text-xs">
                No supplementary demands or reappropriation requests submitted yet for this budget.
              </div>
            ) : (
              <Table className="text-xs">
                <TableHeader className="bg-slate-100/70">
                  <TableRow>
                    <TableHead>Type / Head</TableHead>
                    <TableHead className="text-right">Existing</TableHead>
                    <TableHead className="text-right">Remaining</TableHead>
                    <TableHead className="text-right">Requested</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Sanction Control</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {requests.map((req) => (
                    <TableRow key={req.id}>
                      <TableCell>
                        <div className="font-black text-slate-900">{req.requestType}</div>
                        <div className="text-[11px] font-semibold text-indigo-700">
                          {req.sourceHeadCode ? `${req.sourceHeadCode} -> ${req.targetHeadCode}` : req.targetHeadCode}: {req.targetHeadName}
                        </div>
                        <div className="text-[10px] text-slate-500 mt-0.5">{req.justification}</div>
                        {req.supportingDocRef && (
                          <div className="text-[10px] font-mono text-slate-400">Ref: {req.supportingDocRef}</div>
                        )}
                      </TableCell>
                      <TableCell className="text-right font-mono">{fmtINR(req.existingAllocation)}</TableCell>
                      <TableCell className="text-right font-mono">{fmtINR(req.remainingFunds)}</TableCell>
                      <TableCell className="text-right font-mono font-black text-purple-800">{fmtINR(req.requestedAmount)}</TableCell>
                      <TableCell>
                        <Badge
                          className={cn(
                            'text-[10px] font-black',
                            req.status === 'APPROVED'
                              ? 'bg-emerald-600 text-white'
                              : req.status === 'REJECTED'
                                ? 'bg-rose-600 text-white'
                                : 'bg-amber-500 text-white'
                          )}
                        >
                          {req.status}
                        </Badge>
                        {req.reviewedBy && (
                          <div className="text-[10px] text-slate-500 mt-1">By {req.reviewedBy}</div>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        {req.status === 'SUBMITTED' || req.status === 'UNDER_REVIEW' ? (
                          canSanction ? (
                            <div className="space-y-1.5 min-w-[170px]">
                              <Input
                                placeholder="Sanction remarks..."
                                value={reviewNoteById[req.id] || ''}
                                onChange={(e) => setReviewNoteById((p) => ({ ...p, [req.id]: e.target.value }))}
                                className="h-7 text-[11px]"
                              />
                              <div className="flex justify-end gap-1">
                                <Button
                                  size="sm"
                                  className="h-7 px-2 bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold gap-1"
                                  onClick={() => onReviewRequest(req.id, 'APPROVED', reviewNoteById[req.id] || 'Approved under delegated SGPC Ledger financial powers')}
                                >
                                  <CheckCircle2 className="h-3 w-3" /> Sanction
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-7 px-2 text-rose-700 border-rose-200 hover:bg-rose-50 text-[11px] font-bold gap-1"
                                  onClick={() => onReviewRequest(req.id, 'REJECTED', reviewNoteById[req.id] || 'Returned by reviewing authority')}
                                >
                                  <XCircle className="h-3 w-3" /> Reject
                                </Button>
                              </div>
                            </div>
                          ) : (
                            <span className="text-[10px] font-bold text-slate-400 flex items-center justify-end gap-1">
                              <AlertTriangle className="h-3 w-3 text-amber-500" /> Authority Locked
                            </span>
                          )
                        ) : (
                          <span className="text-[11px] font-semibold text-slate-500">
                            {req.appliedAt ? 'Applied to Budget' : 'Closed'}
                          </span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
