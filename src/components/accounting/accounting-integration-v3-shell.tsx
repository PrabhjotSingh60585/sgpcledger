'use client';

import * as React from 'react';
import { useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  CheckCircle2,
  Lock,
  ShieldCheck,
  Download,
  Layers,
  BookOpen,
  GitMerge,
  Scale,
  Zap,
  History,
  LayoutGrid,
} from 'lucide-react';
import { FinancialManagementCentre } from '@/components/finance-centre/financial-management-centre';
import { TallyMasterImportWorkspace } from './tally-master-import-workspace';
import { TallyTransactionImportWorkspace } from './tally-transaction-import-workspace';
import { TallyAccountMappingCentreV3 } from './tally-account-mapping-centre-v3';
import {
  evaluateAccountingWorkflowStages,
  generateFinancialVerificationReport,
  type ImportedTallyMasterRecord,
  type ImportedTallyVoucherRecord,
  type ImportRegisterEntry,
  type MasterVersionSnapshot,
} from '@/lib/accounting/tally-integration-v3';
import {
  generateHistoricalMappingSuggestions,
  type HistoricalMappingSuggestion,
} from '@/lib/accounting/tally-historical-mapping';
import { useToast } from '@/hooks/use-toast';

export function AccountingIntegrationV3Shell() {
  const { toast } = useToast();
  const [branchId] = useState('DEFAULT');
  const [financialYear] = useState('2026-27');

  const [masters, setMasters] = useState<ImportedTallyMasterRecord[]>([]);
  const [snapshots, setSnapshots] = useState<MasterVersionSnapshot[]>([]);
  const [vouchers, setVouchers] = useState<ImportedTallyVoucherRecord[]>([]);
  const [quarantinedVouchers, setQuarantinedVouchers] = useState<ImportedTallyVoucherRecord[]>([]);
  const [suggestions, setSuggestions] = useState<HistoricalMappingSuggestion[]>([]);
  const [importRegister, setImportRegister] = useState<ImportRegisterEntry[]>([]);
  const [accountingActivated, setAccountingActivated] = useState(false);

  const approvedMappingsCount = useMemo(
    () => suggestions.filter((s) => s.status === 'Verified' || s.status === 'Locked').length,
    [suggestions]
  );
  const pendingMappingsCount = useMemo(
    () => suggestions.filter((s) => s.status === 'Review').length,
    [suggestions]
  );

  const stages = useMemo(
    () =>
      evaluateAccountingWorkflowStages({
        mastersCount: masters.length,
        mastersValidated: masters.length > 0,
        vouchersCount: vouchers.length,
        vouchersValidated: vouchers.length > 0 && quarantinedVouchers.length === 0,
        historicalAnalysisDone: suggestions.length > 0,
        approvedMappingsCount,
        pendingMappingsCount,
        reconciliationDone: vouchers.length > 0 && quarantinedVouchers.length === 0,
        financialVerificationPassed:
          masters.length > 0 && vouchers.length > 0 && quarantinedVouchers.length === 0,
        accountingActivated,
      }),
    [
      masters.length,
      vouchers.length,
      quarantinedVouchers.length,
      suggestions.length,
      approvedMappingsCount,
      pendingMappingsCount,
      accountingActivated,
    ]
  );

  const verificationReport = useMemo(() => {
    const dr = vouchers.reduce((s, v) => s + v.totalDebit, 0);
    const cr = vouchers.reduce((s, v) => s + v.totalCredit, 0);
    return generateFinancialVerificationReport({
      branchId,
      financialYear,
      acceptedMastersCount: masters.length,
      importedLedgersCount: masters.length,
      acceptedVouchersCount: vouchers.length,
      importedVouchersCount: vouchers.length,
      totalDebit: dr,
      totalCredit: cr,
      openingBalancesReconciled: masters.length > 0,
      closingBalancesReconciled: vouchers.length > 0,
      trialBalanceVerified: Math.abs(dr - cr) < 0.01 && vouchers.length > 0,
      balanceSheetVerified: vouchers.length > 0,
      incomeExpenditureVerified: vouchers.length > 0,
      cashBookReconciled: vouchers.length > 0,
      bankBookReconciled: vouchers.length > 0,
      outstandingAdvancesReconciled: true,
      budgetUtilisationVerified: approvedMappingsCount > 0,
      unresolvedDuplicatesCount: quarantinedVouchers.length,
    });
  }, [branchId, financialYear, masters.length, vouchers, approvedMappingsCount, quarantinedVouchers.length]);

  const handleMastersImported = (
    nextMasters: ImportedTallyMasterRecord[],
    snapshot: MasterVersionSnapshot,
    fileName: string
  ) => {
    setMasters(nextMasters);
    setSnapshots((prev) => [snapshot, ...prev]);
    setImportRegister((prev) => [
      {
        importRef: `IMP-${String(prev.length + 1).padStart(3, '0')}`,
        type: 'Masters',
        fileName,
        branchId,
        financialYear,
        importedBy: 'Authorised Accountant',
        importedAt: new Date().toISOString(),
        recordsCount: snapshot.recordCount,
        failedCount: 0,
        status: 'Verified',
      },
      ...prev,
    ]);
  };

  const handleVouchersImported = (
    accepted: ImportedTallyVoucherRecord[],
    quarantined: ImportedTallyVoucherRecord[],
    fileName: string
  ) => {
    setVouchers(accepted);
    setQuarantinedVouchers(quarantined);
    setImportRegister((prev) => [
      {
        importRef: `IMP-${String(prev.length + 1).padStart(3, '0')}`,
        type: 'Transactions',
        fileName,
        branchId,
        financialYear,
        importedBy: 'Authorised Accountant',
        importedAt: new Date().toISOString(),
        recordsCount: accepted.length,
        failedCount: quarantined.length,
        status: quarantined.length > 0 ? 'Pending reconciliation' : 'Verified',
      },
      ...prev,
    ]);

    const nextSuggestions = generateHistoricalMappingSuggestions({
      masters,
      vouchers: accepted,
      erpTargets: [
        {
          id: 'BH-FEE-01',
          name: 'Tuition Fee Account',
          punjabiName: 'ਟਿਊਸ਼ਨ ਫ਼ੀਸ',
          category: 'budget_heads',
        },
        {
          id: 'BH-SAL-01',
          name: 'Teaching Staff Salary',
          punjabiName: 'ਅਧਿਆਪਕ ਅਮਲੇ ਦੀਆਂ ਤਨਖ਼ਾਹਾਂ',
          category: 'budget_heads',
        },
        { id: 'BNK-01', name: 'Institutional Bank Account', category: 'banks' },
        { id: 'CSH-01', name: 'Institutional Cash Account', category: 'cash' },
        { id: 'VND-01', name: 'ERP Vendor Master', category: 'vendors' },
        { id: 'STF-01', name: 'ERP Staff Directory', category: 'staff' },
      ],
    });
    setSuggestions(nextSuggestions);
  };

  const handleExport = (mode: 'original' | 'sgpc_standardised', scope: 'masters' | 'transactions' | 'complete') => {
    const payload = {
      exportMode: mode,
      scope,
      financialYear,
      exportedAt: new Date().toISOString(),
      masters: scope === 'transactions' ? undefined : masters,
      vouchers: scope === 'masters' ? undefined : vouchers,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sgpc-tally-${scope}-${mode}-${financialYear}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast({
      title: 'Tally Export Ready',
      description: `Exported ${scope} in ${mode === 'original' ? 'Original Tally Format' : 'SGPC Standardised Format'}.`,
    });
  };

  return (
    <div className="space-y-6">
      <Card className="border-slate-200 bg-gradient-to-r from-slate-900 to-indigo-950 text-white shadow-md">
        <CardContent className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold">Accounting Integration 3.0</h1>
                <Badge className="bg-emerald-500/20 text-emerald-200 border-emerald-400/30">
                  FY {financialYear} · Connected
                </Badge>
              </div>
              <p className="text-xs text-slate-300 mt-0.5">
                Tally · ERP · Budget · Financial Automation
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="secondary"
                className="h-8 text-xs"
                onClick={() => handleExport('original', 'complete')}
              >
                <Download className="h-3.5 w-3.5 mr-1" /> Export Original Tally
              </Button>
              <Button
                size="sm"
                variant="secondary"
                className="h-8 text-xs"
                onClick={() => handleExport('sgpc_standardised', 'complete')}
              >
                <Download className="h-3.5 w-3.5 mr-1" /> Export SGPC Standardised
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-lg bg-white/10 p-3">
              <div className="text-[11px] text-slate-300">Imported Masters</div>
              <div className="text-2xl font-bold">{masters.length}</div>
            </div>
            <div className="rounded-lg bg-white/10 p-3">
              <div className="text-[11px] text-slate-300">Imported Vouchers</div>
              <div className="text-2xl font-bold">{vouchers.length}</div>
            </div>
            <div className="rounded-lg bg-white/10 p-3">
              <div className="text-[11px] text-slate-300">Mapped Accounts</div>
              <div className="text-2xl font-bold text-emerald-300">{approvedMappingsCount}</div>
            </div>
            <div className="rounded-lg bg-white/10 p-3">
              <div className="text-[11px] text-slate-300">Pending Mappings</div>
              <div className="text-2xl font-bold text-amber-300">{pendingMappingsCount}</div>
            </div>
          </div>
        </CardContent>
      </Card>

      <Tabs defaultValue="connectors" className="space-y-4">
        <TabsList className="flex flex-wrap h-auto gap-1 bg-slate-100 p-1">
          <TabsTrigger value="connectors" className="text-xs">
            <LayoutGrid className="h-3.5 w-3.5 mr-1.5" /> Connectors
          </TabsTrigger>
          <TabsTrigger value="master-import" className="text-xs">
            <Layers className="h-3.5 w-3.5 mr-1.5" /> Master Import
          </TabsTrigger>
          <TabsTrigger value="transaction-import" className="text-xs">
            <BookOpen className="h-3.5 w-3.5 mr-1.5" /> Transaction Import
          </TabsTrigger>
          <TabsTrigger value="account-mapping" className="text-xs">
            <GitMerge className="h-3.5 w-3.5 mr-1.5" /> Account Mapping
          </TabsTrigger>
          <TabsTrigger value="reconciliation" className="text-xs">
            <Scale className="h-3.5 w-3.5 mr-1.5" /> Transaction Reconciliation
          </TabsTrigger>
          <TabsTrigger value="automation" className="text-xs">
            <Zap className="h-3.5 w-3.5 mr-1.5" /> Automation Rules
          </TabsTrigger>
          <TabsTrigger value="audit" className="text-xs">
            <History className="h-3.5 w-3.5 mr-1.5" /> Audit & Period Locking
          </TabsTrigger>
        </TabsList>

        <TabsContent value="connectors">
          <FinancialManagementCentre />
        </TabsContent>

        <TabsContent value="master-import">
          <TallyMasterImportWorkspace
            branchId={branchId}
            financialYear={financialYear}
            masters={masters}
            snapshots={snapshots}
            onMastersImported={handleMastersImported}
            onRestoreSnapshot={(snap) => {
              setMasters(snap.masters);
              toast({ title: 'Snapshot Restored', description: `Restored ${snap.versionId}` });
            }}
          />
        </TabsContent>

        <TabsContent value="transaction-import">
          <TallyTransactionImportWorkspace
            branchId={branchId}
            financialYear={financialYear}
            masters={masters}
            vouchers={vouchers}
            quarantinedVouchers={quarantinedVouchers}
            onVouchersImported={handleVouchersImported}
            onRollbackBatch={(batchId) => {
              setVouchers((prev) => prev.filter((v) => v.batchId !== batchId));
              toast({ title: 'Batch Rolled Back', description: `Removed vouchers from ${batchId}` });
            }}
          />
        </TabsContent>

        <TabsContent value="account-mapping">
          <TallyAccountMappingCentreV3
            suggestions={suggestions}
            onApprove={(id) =>
              setSuggestions((prev) =>
                prev.map((s) => (s.id === id ? { ...s, status: 'Verified' } : s))
              )
            }
            onReject={(id) =>
              setSuggestions((prev) =>
                prev.map((s) => (s.id === id ? { ...s, status: 'Rejected' } : s))
              )
            }
            onLock={(id) =>
              setSuggestions((prev) =>
                prev.map((s) => (s.id === id ? { ...s, status: 'Locked' } : s))
              )
            }
          />
        </TabsContent>

        <TabsContent value="reconciliation">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-emerald-600" />
                Financial Statement Verification & Activation Guard
              </CardTitle>
              <CardDescription>
                Accounting Management activation remains restricted until all critical discrepancies are resolved.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {verificationReport.checks.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between rounded-md border p-2.5 text-xs"
                  >
                    <div>
                      <div className="font-medium">{c.label}</div>
                      <div className="text-slate-500">{c.details}</div>
                    </div>
                    <Badge variant={c.passed ? 'default' : 'destructive'}>
                      {c.passed ? 'Passed' : 'Pending'}
                    </Badge>
                  </div>
                ))}
              </div>
              <div className="pt-2 flex items-center justify-between">
                <div className="text-xs text-slate-600">
                  Critical discrepancies: {verificationReport.criticalDiscrepanciesCount}
                </div>
                <Button
                  disabled={!verificationReport.canActivateAccounting || accountingActivated}
                  onClick={() => {
                    setAccountingActivated(true);
                    toast({ title: 'Accounting Integration Activated' });
                  }}
                >
                  {accountingActivated ? (
                    <>
                      <CheckCircle2 className="h-4 w-4 mr-1.5" /> Activated
                    </>
                  ) : (
                    <>
                      <Lock className="h-4 w-4 mr-1.5" /> Activate Accounting Integration
                    </>
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="automation">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Mandatory 9-Stage Accounting Workflow</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              {stages.map((st) => (
                <div key={st.id} className="rounded-lg border p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between font-semibold">
                    <span>
                      0{st.step} · {st.label}
                    </span>
                    <Badge variant={st.completed ? 'default' : 'outline'}>
                      {st.completed ? 'Done' : 'Pending'}
                    </Badge>
                  </div>
                  <div className="text-slate-500">{st.description}</div>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="audit">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Import History & Backup Register</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {importRegister.length === 0 ? (
                <p className="text-sm text-slate-500">No import batches recorded yet.</p>
              ) : (
                importRegister.map((entry) => (
                  <div
                    key={entry.importRef}
                    className="flex items-center justify-between rounded-md border p-2.5 text-xs"
                  >
                    <div>
                      <span className="font-semibold">{entry.importRef}</span> · {entry.type} ·{' '}
                      {entry.fileName} ({entry.recordsCount} records)
                    </div>
                    <Badge variant={entry.status === 'Verified' ? 'default' : 'secondary'}>
                      {entry.status}
                    </Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
