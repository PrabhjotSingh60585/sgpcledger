'use client';

import * as React from 'react';
import { useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  BookOpen,
  UploadCloud,
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Lock,
  Database,
  RotateCcw,
} from 'lucide-react';
import {
  processTallyTransactionImport,
  type ImportedTallyMasterRecord,
  type ImportedTallyVoucherRecord,
} from '@/lib/accounting/tally-integration-v3';
import { parseTallyXml, parseExcelTallyData, detectAndAnalyzeTallyFile } from '@/lib/tally-importer';
import { syncTallyVouchersToD1 } from '@/lib/accounting/tally-d1-sync';
import { useToast } from '@/hooks/use-toast';

interface TallyTransactionImportWorkspaceProps {
  branchId: string;
  financialYear: string;
  masters: ImportedTallyMasterRecord[];
  vouchers: ImportedTallyVoucherRecord[];
  quarantinedVouchers: ImportedTallyVoucherRecord[];
  onVouchersImported: (
    accepted: ImportedTallyVoucherRecord[],
    quarantined: ImportedTallyVoucherRecord[],
    fileName: string
  ) => void;
  onRollbackBatch: (batchId: string) => void;
}

export function TallyTransactionImportWorkspace({
  branchId,
  financialYear,
  masters,
  vouchers,
  quarantinedVouchers,
  onVouchersImported,
  onRollbackBatch,
}: TallyTransactionImportWorkspaceProps) {
  const { toast } = useToast();
  const [voucherTypeFilter, setVoucherTypeFilter] = useState<string>('ALL');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [duplicatesCount, setDuplicatesCount] = useState(0);
  const [isImporting, setIsImporting] = useState(false);
  const [isSyncingD1, setIsSyncingD1] = useState(false);

  const mastersReady = masters.length > 0;

  const totals = useMemo(() => {
    const dr = vouchers.reduce((s, v) => s + v.totalDebit, 0);
    const cr = vouchers.reduce((s, v) => s + v.totalCredit, 0);
    return { dr, cr };
  }, [vouchers]);

  const filteredVouchers = useMemo(() => {
    if (voucherTypeFilter === 'ALL') return vouchers;
    return vouchers.filter((v) => v.voucherType.toLowerCase() === voucherTypeFilter.toLowerCase());
  }, [vouchers, voucherTypeFilter]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!mastersReady) {
      toast({
        variant: 'destructive',
        title: 'Master Import Required',
        description: 'Complete Tally Master Import before importing transactions.',
      });
      e.target.value = '';
      return;
    }

    setIsImporting(true);
    try {
      const analysis = await detectAndAnalyzeTallyFile(file);
      let rawVouchers: any[] = [];
      if (file.name.toLowerCase().endsWith('.xml')) {
        const parsed = parseTallyXml(await file.text());
        rawVouchers = parsed.vouchers || [];
      } else {
        const parsed = parseExcelTallyData((analysis as any).rows || []);
        rawVouchers = parsed.vouchers || [];
      }

      const batchId = `IMP-T-${Date.now().toString().slice(-5)}`;
      const normalized = rawVouchers.map((v, idx) => ({
        voucherIdentity: v.guid || `${v.voucherType || 'Voucher'}-${v.voucherNumber || idx}-${v.date}`,
        voucherNumber: String(v.voucherNumber || `V-${idx + 1}`),
        voucherType: String(v.voucherType || 'Journal'),
        date: String(v.date || ''),
        narration: String(v.narration || ''),
        bankRef: v.bankRef,
        entries: (v.entries || v.ledgerEntries || []).map((entry: any) => ({
          ledgerName: String(entry.ledgerName || entry.name || ''),
          ledgerGuid: entry.guid,
          amount: Math.abs(Number(entry.amount || 0)),
          direction: entry.isDeemedPositive || entry.direction === 'Dr' ? ('Dr' as const) : ('Cr' as const),
          costCentre: entry.costCentre,
          billRef: entry.billRef,
        })),
      }));

      const res = processTallyTransactionImport({
        vouchers: normalized,
        importedMasters: masters,
        existingVouchers: vouchers,
        branchId,
        financialYear,
        batchId,
      });

      setDuplicatesCount(res.duplicates.length);
      onVouchersImported(
        [...vouchers, ...res.accepted],
        [...quarantinedVouchers, ...res.quarantined],
        file.name
      );

      toast({
        title: 'Transaction Import Processed',
        description: `${res.accepted.length} accepted, ${res.quarantined.length} quarantined (missing masters), ${res.duplicates.length} duplicates.`,
      });
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Transaction Import Failed',
        description: err instanceof Error ? err.message : 'Could not parse Tally voucher file.',
      });
    } finally {
      setIsImporting(false);
      e.target.value = '';
    }
  };

  const handleD1Sync = async () => {
    setIsSyncingD1(true);
    const res = await syncTallyVouchersToD1({
      branchId,
      financialYear,
      batchId: `D1-${Date.now().toString().slice(-5)}`,
      vouchers,
    });
    setIsSyncingD1(false);
    toast({
      title: res.mode === 'd1_active' ? 'Cloudflare D1 Synced' : 'Firebase Reporting Active',
      description: res.message,
    });
  };

  return (
    <div className="space-y-4">
      <Card className="border-slate-200 shadow-sm">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-lg flex items-center gap-2">
                <BookOpen className="h-5 w-5 text-emerald-600" />
                Tally Transaction Import
              </CardTitle>
              <CardDescription>
                Historical Day Book & Voucher Import Workbench · FY {financialYear}
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={handleD1Sync}
                disabled={isSyncingD1 || vouchers.length === 0}
                className="text-xs"
              >
                <Database className="h-3.5 w-3.5 mr-1.5" />
                {isSyncingD1 ? 'Syncing D1...' : 'Sync to D1 Replica'}
              </Button>
              <label
                className={`inline-flex items-center gap-2 px-3 py-2 rounded-md text-xs font-medium ${
                  mastersReady
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer'
                    : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                }`}
              >
                {mastersReady ? <UploadCloud className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
                {isImporting ? 'Importing...' : 'Import Tally Vouchers'}
                <input
                  type="file"
                  accept=".xml,.xlsx,.xls,.csv"
                  onChange={handleFileUpload}
                  className="hidden"
                  disabled={!mastersReady || isImporting}
                />
              </label>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {!mastersReady && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 flex items-center gap-2">
              <Lock className="h-4 w-4 shrink-0" />
              Master import must be completed before transaction import can be committed.
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-lg border bg-slate-50 p-3">
              <div className="text-xs text-slate-500">Total Vouchers</div>
              <div className="text-2xl font-bold text-slate-900">{vouchers.length}</div>
            </div>
            <div className="rounded-lg border bg-amber-50/70 border-amber-200 p-3">
              <div className="text-xs text-amber-700">Duplicate / Quarantined</div>
              <div className="text-2xl font-bold text-amber-800">
                {duplicatesCount + quarantinedVouchers.length}
              </div>
            </div>
            <div className="rounded-lg border bg-slate-50 p-3">
              <div className="text-xs text-slate-500">Total Debits</div>
              <div className="text-xl font-bold text-slate-900">
                ₹{totals.dr.toLocaleString('en-IN')}
              </div>
            </div>
            <div className="rounded-lg border bg-slate-50 p-3">
              <div className="text-xs text-slate-500">Total Credits</div>
              <div className="text-xl font-bold text-slate-900">
                ₹{totals.cr.toLocaleString('en-IN')}
              </div>
            </div>
          </div>

          {quarantinedVouchers.length > 0 && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800 space-y-1">
              <div className="font-semibold flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4" />
                {quarantinedVouchers.length} Quarantined Vouchers (Missing Master Ledgers)
              </div>
              <p>
                Import the missing ledgers in Master Import rather than creating unverified accounts.
              </p>
            </div>
          )}

          <div className="flex flex-wrap gap-1.5">
            {['ALL', 'Receipt', 'Payment', 'Contra', 'Journal', 'Purchase', 'Sales'].map((vt) => (
              <Button
                key={vt}
                size="sm"
                variant={voucherTypeFilter === vt ? 'default' : 'outline'}
                className="h-7 text-xs"
                onClick={() => setVoucherTypeFilter(vt)}
              >
                {vt}
              </Button>
            ))}
          </div>

          <div className="rounded-md border overflow-x-auto max-h-[420px]">
            <Table>
              <TableHeader>
                <TableRow className="bg-slate-50">
                  <TableHead className="w-8" />
                  <TableHead>Date / Voucher</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Particulars / Narration</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead className="text-right">Batch</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredVouchers.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-8 text-slate-500 text-sm">
                      No historical vouchers imported yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredVouchers.slice(0, 150).map((v) => {
                    const isOpen = expandedId === v.id;
                    return (
                      <React.Fragment key={v.id}>
                        <TableRow
                          className="cursor-pointer hover:bg-slate-50"
                          onClick={() => setExpandedId(isOpen ? null : v.id)}
                        >
                          <TableCell>
                            {isOpen ? (
                              <ChevronDown className="h-4 w-4 text-slate-500" />
                            ) : (
                              <ChevronRight className="h-4 w-4 text-slate-500" />
                            )}
                          </TableCell>
                          <TableCell className="font-medium">
                            <div>{v.date}</div>
                            <div className="text-xs text-slate-500">#{v.voucherNumber}</div>
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline">{v.voucherType}</Badge>
                          </TableCell>
                          <TableCell className="max-w-md truncate text-slate-700">
                            {v.narration || v.entries[0]?.ledgerName || '—'}
                          </TableCell>
                          <TableCell className="text-right font-mono font-medium">
                            ₹{v.totalDebit.toLocaleString('en-IN')}
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-6 text-[11px] text-slate-500"
                              onClick={(ev) => {
                                ev.stopPropagation();
                                onRollbackBatch(v.batchId);
                              }}
                            >
                              <RotateCcw className="h-3 w-3 mr-1" /> {v.batchId}
                            </Button>
                          </TableCell>
                        </TableRow>
                        {isOpen && (
                          <TableRow className="bg-slate-50/80">
                            <TableCell colSpan={6} className="p-3">
                              <div className="text-xs font-semibold text-slate-700 mb-1.5">
                                Ledger Entries (Dr / Cr)
                              </div>
                              <div className="space-y-1">
                                {v.entries.map((entry, idx) => (
                                  <div
                                    key={idx}
                                    className="flex items-center justify-between text-xs border-b border-slate-200/70 pb-1"
                                  >
                                    <span>{entry.ledgerName}</span>
                                    <span className="font-mono">
                                      ₹{entry.amount.toLocaleString('en-IN')} {entry.direction}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </TableCell>
                          </TableRow>
                        )}
                      </React.Fragment>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
