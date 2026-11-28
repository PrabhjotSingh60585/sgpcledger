'use client';

import * as React from 'react';
import { useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  GitMerge,
  CheckCircle2,
  XCircle,
  Lock,
  Eye,
  AlertCircle,
} from 'lucide-react';
import type {
  HistoricalMappingSuggestion,
  MappingCategory,
} from '@/lib/accounting/tally-historical-mapping';

interface TallyAccountMappingCentreV3Props {
  suggestions: HistoricalMappingSuggestion[];
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
  onLock: (id: string) => void;
}

const MAPPING_CATEGORIES: Array<{ id: MappingCategory; label: string }> = [
  { id: 'budget_heads', label: 'Budget Heads' },
  { id: 'vendors', label: 'Vendors' },
  { id: 'staff', label: 'Staff' },
  { id: 'banks', label: 'Banks' },
  { id: 'cash', label: 'Cash' },
  { id: 'students', label: 'Students' },
  { id: 'grants', label: 'Grants' },
  { id: 'advances', label: 'Advances' },
  { id: 'assets', label: 'Assets' },
  { id: 'liabilities', label: 'Liabilities' },
  { id: 'cost_centres', label: 'Cost Centres' },
];

export function TallyAccountMappingCentreV3({
  suggestions,
  onApprove,
  onReject,
  onLock,
}: TallyAccountMappingCentreV3Props) {
  const [activeCategory, setActiveCategory] = useState<MappingCategory>('budget_heads');
  const [selectedEvidence, setSelectedEvidence] = useState<HistoricalMappingSuggestion | null>(null);

  const filtered = useMemo(
    () => suggestions.filter((s) => s.category === activeCategory),
    [suggestions, activeCategory]
  );

  return (
    <div className="space-y-4">
      <Card className="border-slate-200 shadow-sm">
        <CardHeader className="pb-3">
          <CardTitle className="text-lg flex items-center gap-2">
            <GitMerge className="h-5 w-5 text-purple-600" />
            Account Mapping Centre 3.0
          </CardTitle>
          <CardDescription>
            Evidence-based mapping from historical Tally behaviour · Authoritative Punjabi budget-head names on ERP side · Never auto-approved
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {MAPPING_CATEGORIES.map((cat) => {
              const count = suggestions.filter((s) => s.category === cat.id).length;
              return (
                <Button
                  key={cat.id}
                  size="sm"
                  variant={activeCategory === cat.id ? 'default' : 'outline'}
                  className="h-7 text-xs"
                  onClick={() => setActiveCategory(cat.id)}
                >
                  {cat.label} ({count})
                </Button>
              );
            })}
          </div>

          {filtered.length === 0 ? (
            <div className="rounded-lg border border-dashed p-8 text-center text-sm text-slate-500">
              No historical mapping suggestions in this category yet. Import both Tally Masters and Tally Transactions to generate evidence-based suggestions.
            </div>
          ) : (
            <div className="space-y-2.5">
              {filtered.map((s) => (
                <div
                  key={s.id}
                  className="rounded-lg border p-3.5 bg-white flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-base text-slate-900">
                        {s.suggestedErpAccountName}
                      </span>
                      <Badge
                        variant={
                          s.status === 'Verified' || s.status === 'Locked'
                            ? 'default'
                            : s.status === 'Rejected'
                              ? 'destructive'
                              : 'secondary'
                        }
                      >
                        {s.status}
                      </Badge>
                      <Badge variant="outline" className="text-[11px]">
                        {s.detectedActivity}
                      </Badge>
                    </div>
                    <div className="text-xs text-slate-600">
                      Tally Ledger: <span className="font-medium text-slate-800">{s.tallyLedgerName}</span> ({s.tallyParentGroup})
                    </div>
                    <div className="text-xs text-slate-500">
                      {s.supportingVoucherCount.toLocaleString('en-IN')} supporting historical transactions · Total ₹{s.totalHistoricalAmount.toLocaleString('en-IN')}
                    </div>
                    {s.conflictingClassifications.length > 0 && (
                      <div className="text-xs text-amber-700 flex items-center gap-1">
                        <AlertCircle className="h-3.5 w-3.5" />
                        {s.conflictingClassifications.join('; ')}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs"
                      onClick={() => setSelectedEvidence(s)}
                    >
                      <Eye className="h-3.5 w-3.5 mr-1" /> Evidence
                    </Button>
                    {s.status === 'Review' && (
                      <>
                        <Button
                          size="sm"
                          className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                          onClick={() => onApprove(s.id)}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs text-red-600"
                          onClick={() => onReject(s.id)}
                        >
                          <XCircle className="h-3.5 w-3.5 mr-1" /> Reject
                        </Button>
                      </>
                    )}
                    {s.status === 'Verified' && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs"
                        onClick={() => onLock(s.id)}
                      >
                        <Lock className="h-3.5 w-3.5 mr-1" /> Lock
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {selectedEvidence && (
            <div className="rounded-lg border bg-slate-50 p-4 space-y-2">
              <div className="flex items-center justify-between">
                <div className="font-semibold text-sm">
                  Historical Evidence: {selectedEvidence.tallyLedgerName} → {selectedEvidence.suggestedErpAccountName}
                </div>
                <Button size="sm" variant="ghost" onClick={() => setSelectedEvidence(null)}>
                  Close
                </Button>
              </div>
              <div className="text-xs text-slate-600">
                Frequently associated ledgers: {selectedEvidence.frequentlyAssociatedLedgers.join(', ') || 'None'}
              </div>
              <div className="space-y-1 pt-1">
                {selectedEvidence.sourceVoucherExamples.map((ex, i) => (
                  <div key={i} className="text-xs bg-white rounded border p-2 flex justify-between">
                    <span>
                      {ex.date} · {ex.voucherType} #{ex.voucherNumber} — {ex.narration || 'No narration'}
                    </span>
                    <span className="font-mono font-medium">₹{ex.amount.toLocaleString('en-IN')}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
