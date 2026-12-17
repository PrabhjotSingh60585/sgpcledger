'use client';

import * as React from 'react';
import { useState, useMemo, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';
import { useFirestore } from '@/firebase';
import { writeBatch, doc } from 'firebase/firestore';
import { v4 as uuidv4 } from 'uuid';
import {
  FileSpreadsheet,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ShieldCheck,
  Search,
  ExternalLink,
  ChevronRight,
  ChevronLeft,
  Users,
  Coins,
  ArrowRight,
  Loader2,
  Building2,
  HelpCircle,
  Save,
  Check,
  HandCoins,
  Layers,
} from 'lucide-react';
import {
  getSavedAdvanceGoogleSheetConfig,
  saveAdvanceGoogleSheetConfig,
  validateAndParseAdvanceSheetRows,
  AdvanceSheetValidationReport,
  ValidatedAdvanceRecord,
} from '@/lib/google-sheets-advance';
import { inrRoundedFormatter as currencyFormatter } from '@/lib/indian-number-formatters';


interface GoogleSheetAdvanceSyncDialogProps {
  trigger?: React.ReactNode;
  onSyncSuccess?: (count: number, totalAmount: number) => void;
}

export function GoogleSheetAdvanceSyncDialog({
  trigger,
  onSyncSuccess,
}: GoogleSheetAdvanceSyncDialogProps) {
  const { toast } = useToast();
  const firestore = useFirestore();
  const {
    parties,
    employees,
    advances: allAdvances,
    bankDetails,
    currentUser,
    currentUserProfile,
    currentBranchId,
    syncAllCloudDataToOffline,
  } = useData();

  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<'config' | 'validation'>('config');

  // Google Sheet Configuration
  const [sheetUrl, setSheetUrl] = useState<string>('');
  const [targetStatus, setTargetStatus] = useState<'Approved' | 'Draft'>('Approved');
  const [bankAccountId, setBankAccountId] = useState<string>('');
  const [autoCreateMissingParties, setAutoCreateMissingParties] = useState<boolean>(true);
  const [skipDuplicates, setSkipDuplicates] = useState<boolean>(true);

  // Loading & Processing States
  const [isFetching, setIsFetching] = useState(false);
  const [isCommitting, setIsCommitting] = useState(false);
  const [rawRows, setRawRows] = useState<any[]>([]);
  const [validationReport, setValidationReport] = useState<AdvanceSheetValidationReport | null>(null);
  const [previewFilter, setPreviewFilter] = useState<'all' | 'valid' | 'invalid' | 'duplicates'>('all');
  const [previewSearch, setPreviewSearch] = useState('');

  // Load saved config on mount
  useEffect(() => {
    const saved = getSavedAdvanceGoogleSheetConfig();
    if (saved) {
      if (saved.sheetUrl) setSheetUrl(saved.sheetUrl);
      if (saved.targetStatus) setTargetStatus(saved.targetStatus);
      if (saved.defaultBankAccountId) setBankAccountId(saved.defaultBankAccountId);
      if (typeof saved.autoCreateMissingParties === 'boolean') {
        setAutoCreateMissingParties(saved.autoCreateMissingParties);
      }
      if (typeof saved.skipDuplicates === 'boolean') {
        setSkipDuplicates(saved.skipDuplicates);
      }
    }
  }, []);

  // Pre-select first bank account if available and none selected
  useEffect(() => {
    if (!bankAccountId && bankDetails && bankDetails.length > 0) {
      setBankAccountId(bankDetails[0].id);
    }
  }, [bankDetails, bankAccountId]);

  const targetBranch = currentBranchId || currentUserProfile?.branchId || currentUser?.uid;

  // Step 1: Fetch Live Data from Google Sheet
  const handleFetchLiveData = async () => {
    if (!sheetUrl.trim()) {
      toast({
        variant: 'destructive',
        title: 'URL Required',
        description: 'Please paste your Google Sheet link to proceed.',
      });
      return;
    }

    setIsFetching(true);
    try {
      // Save configuration for future quick access
      saveAdvanceGoogleSheetConfig({
        sheetUrl,
        targetStatus,
        defaultBankAccountId: bankAccountId,
        autoCreateMissingParties,
        skipDuplicates,
      });

      if (!currentUser || !targetBranch) throw new Error('Sign in to your institution before using Google Sheets.');
      const token = await currentUser.getIdToken();
      const res = await fetch('/api/salary/google-sheet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ sheetUrl, branchId: targetBranch }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to fetch Google Sheet data.');
      }

      if (!data.rows || data.rows.length === 0) {
        throw new Error('Google Sheet appears to be empty or contains no readable data rows.');
      }

      setRawRows(data.rows);

      // Validate & Parse Advance Rows
      const report = validateAndParseAdvanceSheetRows(
        data.rows,
        parties || [],
        employees || [],
        allAdvances || [],
        {
          autoCreateMissingParties,
          skipDuplicates,
        }
      );

      setValidationReport(report);
      setStep('validation');

      toast({
        title: 'Google Sheet Retrieved 📊',
        description: `Successfully fetched ${report.totalRows} advance records (${report.validRows} ready to import).`,
      });
    } catch (err: unknown) {
      console.error('Fetch Google Sheet Error:', err);
      toast({
        variant: 'destructive',
        title: 'Google Sheet Fetch Failed',
        description:
          (err instanceof Error ? err.message : String(err)) ||
          'Could not retrieve Google Sheet. Verify the sheet is shared as "Anyone with the link can view".',
      });
    } finally {
      setIsFetching(false);
    }
  };

  // Step 2: Commit Advances to Firestore
  const handleCommitAdvances = async () => {
    if (!validationReport || !firestore || !targetBranch || !currentUser) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Required data or branch context is missing.',
      });
      return;
    }

    const recordsToImport = validationReport.records.filter((r) => {
      if (!r.isValid) return false;
      if (skipDuplicates && r.isDuplicate) return false;
      return true;
    });

    if (recordsToImport.length === 0) {
      toast({
        variant: 'destructive',
        title: 'No Importable Records',
        description: 'None of the advance records meet validation criteria or all are duplicates.',
      });
      return;
    }

    setIsCommitting(true);
    try {
      const batch = writeBatch(firestore);
      const nowIso = new Date().toISOString();
      const requestId = `gsheet_adv_${Date.now()}`;
      let newlyCreatedPartiesCount = 0;

      // Map of newly generated parties during this batch to prevent duplicate creation
      const createdPartiesCache = new Map<string, string>();

      for (const rec of recordsToImport) {
        let finalPartyId = rec.matchedPartyId;

        // Auto-create missing party if needed
        if (!finalPartyId && rec.isNewParty && autoCreateMissingParties) {
          const cleanName = rec.partyName.trim();
          if (createdPartiesCache.has(cleanName.toLowerCase())) {
            finalPartyId = createdPartiesCache.get(cleanName.toLowerCase())!;
          } else {
            finalPartyId = uuidv4();
            const newPartyDocRef = doc(firestore, 'users', targetBranch, 'parties', finalPartyId);
            const newPartyData = {
              id: finalPartyId,
              name: cleanName,
              type: rec.matchedEmployeeId ? ('Staff' as const) : ('Vendor' as const),
              userId: currentUser.uid,
              branchId: targetBranch,
              nature: 'Expense' as const,
              status: 'Approved' as const,
              isActive: true,
              createdAt: nowIso,
            };
            batch.set(newPartyDocRef, newPartyData);
            createdPartiesCache.set(cleanName.toLowerCase(), finalPartyId);
            newlyCreatedPartiesCount++;
          }
        }

        const advanceId = uuidv4();
        const advanceDocRef = doc(firestore, 'users', targetBranch, 'advances', advanceId);

        const isSalaryAdvance =
          rec.budget.toLowerCase().includes('salary') ||
          rec.purpose.toLowerCase().includes('salary') ||
          Boolean(rec.matchedEmployeeId);

        const advancePayload = {
          id: advanceId,
          requestId: rec.refNo ? `ADV-${rec.refNo}` : requestId,
          partyId: finalPartyId || currentUser.uid,
          date: `${rec.date}T00:00:00`,
          budget: rec.budget || 'General Fund',
          description: rec.refNo ? `${rec.purpose} (Ref: ${rec.refNo})` : rec.purpose,
          budgetHeadId: rec.budgetHeadId || undefined,
          amount: rec.amount,
          approvedAmount: rec.amount,
          adjustedAmount: rec.adjustedAmount || 0,
          status: targetStatus,
          userId: currentUser.uid,
          branchId: targetBranch,
          bankAccountId: bankAccountId || undefined,
          type: isSalaryAdvance ? ('salary_advance' as const) : ('advance' as const),
          source: 'google_sheet' as const,
          createdAt: nowIso,
          updatedAt: nowIso,
        };

        batch.set(advanceDocRef, advancePayload);
      }

      await batch.commit();

      // Trigger background offline cache update
      try {
        if (syncAllCloudDataToOffline) {
          syncAllCloudDataToOffline();
        }
      } catch (_) {}

      toast({
        title: 'Advances Synchronized! 🎉',
        description: `Imported ${recordsToImport.length} advances totaling ${currencyFormatter.format(
          recordsToImport.reduce((sum, r) => sum + r.amount, 0)
        )}.${newlyCreatedPartiesCount > 0 ? ` Created ${newlyCreatedPartiesCount} new beneficiary parties.` : ''}`,
      });

      if (onSyncSuccess) {
        onSyncSuccess(
          recordsToImport.length,
          recordsToImport.reduce((sum, r) => sum + r.amount, 0)
        );
      }

      setOpen(false);
      setStep('config');
    } catch (err: unknown) {
      console.error('Batch Advance Commit Error:', err);
      toast({
        variant: 'destructive',
        title: 'Import Failed',
        description: (err instanceof Error ? err.message : String(err)) || 'Firestore batch write failed. Please check permissions.',
      });
    } finally {
      setIsCommitting(false);
    }
  };

  // Filter preview records for user scrutiny
  const filteredRecords = useMemo(() => {
    if (!validationReport) return [];
    return validationReport.records.filter((rec) => {
      // Status filter
      if (previewFilter === 'valid' && !rec.isValid) return false;
      if (previewFilter === 'invalid' && rec.isValid) return false;
      if (previewFilter === 'duplicates' && !rec.isDuplicate) return false;

      // Search filter
      if (previewSearch.trim()) {
        const query = previewSearch.toLowerCase();
        const partyMatch = rec.partyName.toLowerCase().includes(query);
        const purposeMatch = rec.purpose.toLowerCase().includes(query);
        const refMatch = rec.refNo.toLowerCase().includes(query);
        const amountMatch = String(rec.amount).includes(query);
        if (!partyMatch && !purposeMatch && !refMatch && !amountMatch) return false;
      }

      return true;
    });
  }, [validationReport, previewFilter, previewSearch]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger || (
          <Button
            size="lg"
            className="rounded-2xl shadow-lg font-bold gap-2 bg-emerald-600 hover:bg-emerald-700 text-white"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Update Advances from Google Sheet
          </Button>
        )}
      </DialogTrigger>

      <DialogContent className="max-w-5xl rounded-[2.5rem] p-0 border-none shadow-2xl overflow-hidden bg-slate-50 dark:bg-slate-950 max-h-[92vh] flex flex-col">
        {/* Header */}
        <DialogHeader className="p-6 md:p-8 bg-gradient-to-r from-emerald-950 via-slate-900 to-emerald-900 text-white shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-emerald-400 font-black uppercase tracking-widest text-[10px]">
                <FileSpreadsheet className="h-4 w-4" />
                Live Google Sheets Pipeline
              </div>
              <DialogTitle className="text-2xl md:text-3xl font-black tracking-tight text-white flex items-center gap-3">
                Update Advances from Google Sheet
                <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/30 text-[10px] font-black uppercase">
                  Zero Duplication
                </Badge>
              </DialogTitle>
              <DialogDescription className="text-slate-300 text-xs md:text-sm">
                Connect your active Google Sheet. Formulas are evaluated live, parties are mapped automatically, and records flow straight into treasury accounting.
              </DialogDescription>
            </div>

            <div className="flex items-center gap-2">
              <Badge
                variant="outline"
                className={`px-3 py-1 font-black text-xs uppercase rounded-xl border ${
                  step === 'config'
                    ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                    : 'bg-white/10 text-white border-white/20'
                }`}
              >
                1. Connect
              </Badge>
              <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
              <Badge
                variant="outline"
                className={`px-3 py-1 font-black text-xs uppercase rounded-xl border ${
                  step === 'validation'
                    ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                    : 'bg-white/10 text-white border-white/20'
                }`}
              >
                2. Audit & Sync
              </Badge>
            </div>
          </div>
        </DialogHeader>

        {/* STEP 1: CONFIGURATION VIEW */}
        {step === 'config' && (
          <div className="p-6 md:p-8 space-y-6 overflow-y-auto custom-scrollbar flex-1">
            <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border shadow-sm space-y-5">
              <div className="space-y-2">
                <Label className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center justify-between">
                  <span>Google Sheet Shareable URL</span>
                  <a
                    href="https://docs.google.com/spreadsheets"
                    target="_blank"
                    rel="noreferrer"
                    className="text-emerald-600 hover:text-emerald-700 text-[11px] font-bold flex items-center gap-1"
                  >
                    Open Google Sheets <ExternalLink className="h-3 w-3" />
                  </a>
                </Label>
                <div className="relative">
                  <Input
                    placeholder="https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit#gid=0"
                    value={sheetUrl}
                    onChange={(e) => setSheetUrl(e.target.value)}
                    className="h-12 rounded-2xl bg-slate-50 dark:bg-slate-950 font-mono text-xs pr-24 shadow-inner"
                  />
                  {sheetUrl && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setSheetUrl('')}
                      className="absolute right-2 top-2 h-8 text-xs font-bold rounded-xl"
                    >
                      Clear
                    </Button>
                  )}
                </div>
                <p className="text-[11px] text-muted-foreground flex items-center gap-1.5 pt-1">
                  <HelpCircle className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                  Ensure the sheet is set to <span className="font-bold text-slate-900 dark:text-slate-100">&quot;Anyone with the link can view&quot;</span> in Google Drive sharing settings.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2 border-t">
                {/* Target Status */}
                <div className="space-y-2">
                  <Label className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Import Status
                  </Label>
                  <Select value={targetStatus} onValueChange={(val: any) => setTargetStatus(val)}>
                    <SelectTrigger className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-950 font-bold">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-2xl">
                      <SelectItem value="Approved" className="font-bold">
                        Approved (Immediate Treasury & Ledger Impact)
                      </SelectItem>
                      <SelectItem value="Draft" className="font-bold">
                        Draft (Review & Submit in Advance Hub First)
                      </SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-[10px] text-muted-foreground">
                    &apos;Approved&apos; directly posts into available balances, reports, and budget pipelines.
                  </p>
                </div>

                {/* Bank Account */}
                <div className="space-y-2">
                  <Label className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Disbursing Bank Account
                  </Label>
                  <Select value={bankAccountId} onValueChange={setBankAccountId}>
                    <SelectTrigger className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-950 font-bold">
                      <SelectValue placeholder="Select Bank Account" />
                    </SelectTrigger>
                    <SelectContent className="rounded-2xl">
                      {(bankDetails || []).map((b) => (
                        <SelectItem key={b.id} value={b.id} className="font-bold">
                          {b.bankName} - A/C #{b.accountNumber} {((b as any).accountType || (b as any).type) ? `(${((b as any).accountType || (b as any).type)})` : ''}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-[10px] text-muted-foreground">
                    Assigns institutional bank ledger to track advance outflow.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t">
                <div className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border">
                  <div className="space-y-0.5">
                    <Label className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      Auto-create Missing Beneficiaries
                    </Label>
                    <p className="text-[10px] text-muted-foreground">
                      Creates new party in master registry if name is unlisted.
                    </p>
                  </div>
                  <Switch
                    checked={autoCreateMissingParties}
                    onCheckedChange={setAutoCreateMissingParties}
                  />
                </div>

                <div className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border">
                  <div className="space-y-0.5">
                    <Label className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      Prevent Duplicate Advances
                    </Label>
                    <p className="text-[10px] text-muted-foreground">
                      Skips rows matching existing advance date, amount & party.
                    </p>
                  </div>
                  <Switch
                    checked={skipDuplicates}
                    onCheckedChange={setSkipDuplicates}
                  />
                </div>
              </div>
            </div>

            {/* Architecture Explainer Card */}
            <div className="p-5 rounded-3xl bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/40 text-slate-900 dark:text-slate-100 flex items-start gap-4">
              <div className="h-10 w-10 rounded-2xl bg-emerald-100 dark:bg-emerald-900/50 flex items-center justify-center text-emerald-600 shrink-0">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div className="space-y-1 text-xs">
                <h4 className="font-black uppercase tracking-wider text-emerald-900 dark:text-emerald-300">
                  Integrated Pipeline Assurance
                </h4>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  Advances imported from your Google Sheet calculate actual disbursements instantly. When staff salaries or bills are settled, advance recoveries automatically debit the correct ledger balances and update the <strong>Income &amp; Expenditure</strong> and <strong>Budget vs Actuals</strong> statements in real time.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* STEP 2: VALIDATION & AUDIT TABLE VIEW */}
        {step === 'validation' && validationReport && (
          <div className="p-6 space-y-5 overflow-y-auto custom-scrollbar flex-1">
            {/* KPI Cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border shadow-sm">
                <p className="text-[10px] font-black uppercase text-muted-foreground tracking-widest">
                  Total Rows
                </p>
                <div className="text-2xl font-black text-slate-900 dark:text-slate-100 mt-1">
                  {validationReport.totalRows}
                </div>
                <div className="flex items-center gap-1 text-[11px] text-emerald-600 font-bold mt-1">
                  <CheckCircle2 className="h-3 w-3" /> {validationReport.validRows} Valid
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border shadow-sm">
                <p className="text-[10px] font-black uppercase text-muted-foreground tracking-widest">
                  Total Advance
                </p>
                <div className="text-2xl font-black text-slate-900 dark:text-slate-100 mt-1">
                  {currencyFormatter.format(validationReport.totalAdvanceAmount)}
                </div>
                <p className="text-[10px] text-muted-foreground font-bold mt-1">
                  Gross Disbursed
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border shadow-sm">
                <p className="text-[10px] font-black uppercase text-muted-foreground tracking-widest">
                  Adjusted / Recovered
                </p>
                <div className="text-2xl font-black text-slate-900 dark:text-slate-100 mt-1">
                  {currencyFormatter.format(validationReport.totalAdjustedAmount)}
                </div>
                <p className="text-[10px] text-muted-foreground font-bold mt-1">
                  Settled Against Expenses
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 shadow-sm">
                <p className="text-[10px] font-black uppercase text-emerald-700 dark:text-emerald-400 tracking-widest">
                  Net Outstanding Balance
                </p>
                <div className="text-2xl font-black text-emerald-800 dark:text-emerald-300 mt-1">
                  {currencyFormatter.format(validationReport.netBalance)}
                </div>
                <p className="text-[10px] text-emerald-600 font-bold mt-1">
                  Carry-Forward Inflow
                </p>
              </div>
            </div>

            {/* Filter and Search Bar */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white dark:bg-slate-900 p-3 rounded-2xl border">
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <Button
                  size="sm"
                  variant={previewFilter === 'all' ? 'default' : 'ghost'}
                  onClick={() => setPreviewFilter('all')}
                  className="rounded-xl h-8 text-xs font-black"
                >
                  All ({validationReport.totalRows})
                </Button>
                <Button
                  size="sm"
                  variant={previewFilter === 'valid' ? 'default' : 'ghost'}
                  onClick={() => setPreviewFilter('valid')}
                  className="rounded-xl h-8 text-xs font-black text-emerald-600"
                >
                  Valid ({validationReport.validRows})
                </Button>
                {validationReport.invalidRows > 0 && (
                  <Button
                    size="sm"
                    variant={previewFilter === 'invalid' ? 'destructive' : 'ghost'}
                    onClick={() => setPreviewFilter('invalid')}
                    className="rounded-xl h-8 text-xs font-black text-rose-600"
                  >
                    Errors ({validationReport.invalidRows})
                  </Button>
                )}
                {validationReport.duplicateWarningCount > 0 && (
                  <Button
                    size="sm"
                    variant={previewFilter === 'duplicates' ? 'default' : 'ghost'}
                    onClick={() => setPreviewFilter('duplicates')}
                    className="rounded-xl h-8 text-xs font-black text-amber-600"
                  >
                    Duplicates ({validationReport.duplicateWarningCount})
                  </Button>
                )}
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  placeholder="Filter by party, ref or amount..."
                  value={previewSearch}
                  onChange={(e) => setPreviewSearch(e.target.value)}
                  className="pl-9 h-8 text-xs rounded-xl font-bold bg-slate-50 dark:bg-slate-950"
                />
              </div>
            </div>

            {/* Records Preview Table */}
            <div className="border rounded-2xl overflow-hidden bg-white dark:bg-slate-900 shadow-sm max-h-80 overflow-y-auto custom-scrollbar">
              <Table>
                <TableHeader className="bg-slate-50 dark:bg-slate-950 sticky top-0 z-10">
                  <TableRow>
                    <TableHead className="w-12 text-center text-[10px] font-black uppercase">#</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Beneficiary / Party</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Date</TableHead>
                    <TableHead className="text-[10px] font-black uppercase text-right">Advance Amount</TableHead>
                    <TableHead className="text-[10px] font-black uppercase text-right">Adjusted</TableHead>
                    <TableHead className="text-[10px] font-black uppercase text-right">Balance</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Purpose / Category</TableHead>
                    <TableHead className="text-[10px] font-black uppercase text-center">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredRecords.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center py-8 text-xs text-muted-foreground">
                        No matching advance records found in sheet.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredRecords.map((rec) => (
                      <TableRow
                        key={rec.rowNumber}
                        className={rec.isValid ? 'hover:bg-slate-50/50' : 'bg-rose-50/40 dark:bg-rose-950/20'}
                      >
                        <TableCell className="text-center text-xs font-bold text-muted-foreground">
                          {rec.rowNumber}
                        </TableCell>
                        <TableCell>
                          <div className="font-bold text-xs text-slate-900 dark:text-slate-100">
                            {rec.partyName}
                          </div>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            {rec.matchedPartyName && (
                              <span className="text-[10px] text-muted-foreground">
                                Linked: {rec.matchedPartyName}
                              </span>
                            )}
                            {rec.isNewParty && (
                              <Badge variant="outline" className="text-[9px] px-1.5 py-0 border-amber-400 text-amber-600 font-bold">
                                New Party
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-xs font-medium text-slate-600 dark:text-slate-400">
                          {rec.date}
                        </TableCell>
                        <TableCell className="text-right text-xs font-black text-slate-900 dark:text-slate-100">
                          {currencyFormatter.format(rec.amount)}
                        </TableCell>
                        <TableCell className="text-right text-xs font-bold text-slate-500">
                          {currencyFormatter.format(rec.adjustedAmount)}
                        </TableCell>
                        <TableCell className="text-right text-xs font-black text-emerald-600">
                          {currencyFormatter.format(rec.balance)}
                        </TableCell>
                        <TableCell>
                          <div className="text-xs font-medium max-w-xs truncate">{rec.purpose}</div>
                          <div className="text-[10px] text-muted-foreground">
                            {rec.budget} • {rec.paymentMode} {rec.refNo ? `• Ref: ${rec.refNo}` : ''}
                          </div>
                        </TableCell>
                        <TableCell className="text-center">
                          {rec.isValid ? (
                            rec.isDuplicate ? (
                              <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 text-[10px] font-black uppercase">
                                Duplicate
                              </Badge>
                            ) : (
                              <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300 text-[10px] font-black uppercase">
                                Ready
                              </Badge>
                            )
                          ) : (
                            <Badge variant="destructive" className="text-[10px] font-black uppercase">
                              Error
                            </Badge>
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        )}

        {/* Footer Actions */}
        <DialogFooter className="p-4 md:p-6 bg-white dark:bg-slate-900 border-t flex flex-wrap items-center justify-between gap-3 shrink-0">
          {step === 'config' ? (
            <>
              <Button
                variant="outline"
                onClick={() => setOpen(false)}
                className="rounded-2xl font-bold text-xs"
              >
                Cancel
              </Button>
              <Button
                onClick={handleFetchLiveData}
                disabled={isFetching || !sheetUrl.trim()}
                className="rounded-2xl font-black uppercase tracking-wider text-xs bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg gap-2 h-11 px-6"
              >
                {isFetching ? (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin" />
                    Fetching Live Sheet...
                  </>
                ) : (
                  <>
                    <FileSpreadsheet className="h-4 w-4" />
                    Fetch Live Data
                  </>
                )}
              </Button>
            </>
          ) : (
            <>
              <Button
                variant="outline"
                onClick={() => setStep('config')}
                disabled={isCommitting}
                className="rounded-2xl font-bold text-xs gap-1.5"
              >
                <ChevronLeft className="h-4 w-4" /> Back to Setup
              </Button>

              <div className="flex items-center gap-3">
                <Button
                  variant="outline"
                  onClick={handleFetchLiveData}
                  disabled={isCommitting}
                  className="rounded-2xl font-bold text-xs gap-1.5"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Re-fetch
                </Button>
                <Button
                  onClick={handleCommitAdvances}
                  disabled={isCommitting || !validationReport || validationReport.validRows === 0}
                  className="rounded-2xl font-black uppercase tracking-wider text-xs bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg gap-2 h-11 px-8"
                >
                  {isCommitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Syncing into Ledger...
                    </>
                  ) : (
                    <>
                      <Check className="h-4 w-4" />
                      Update Advances from Google Sheet (
                      {
                        validationReport?.records.filter(
                          (r) => r.isValid && (!skipDuplicates || !r.isDuplicate)
                        ).length
                      }
                      )
                    </>
                  )}
                </Button>
              </div>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
