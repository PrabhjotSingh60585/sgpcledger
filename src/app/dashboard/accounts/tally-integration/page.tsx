'use client';

import * as React from 'react';
import { useState, useMemo, useEffect, useRef } from 'react';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter
} from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { useFinancialYear, getSupportedFinancialYears } from '@/context/financial-year-context';
import {
  UploadCloud,
  FileSpreadsheet,
  FileCode,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  ArrowRight,
  ArrowLeft,
  RefreshCw,
  Layers,
  GitMerge,
  Download,
  Trash2,
  History,
  Server,
  Radio,
  Send,
  ShieldCheck,
  Building2,
  Copy,
  ExternalLink,
  FileText,
  Check,
  Loader2,
  HelpCircle,
  Info,
  Lock,
  Unlock,
  KeyRound,
  Database,
  Search,
  Filter,
  CheckCircle,
  XCircle,
  FolderArchive,
  ArrowUpDown,
  BookOpen,
  PieChart,
  Calendar,
  Sparkles
} from 'lucide-react';
import { TallyAccountIdentityCentre } from '@/components/accounting/tally-account-identity-centre';
import { getStoredTallyAccountMappings, TallyAccountMapping } from '@/lib/tally-account-identity-service';
import type { ExportLedgerNameMode } from '@/lib/accounting/ledger-name-projection';
import {
  detectAndAnalyzeTallyFile,
  parseTallyXml,
  parseExcelTallyData,
  autoMapTallyLedgers,
  validateTallyVouchers,
  commitTallyImportBatch,
  rollbackTallyImportBatch,
  rollbackAllTallyBatchesForBranch,
  getStoredTallyBatches,
  downloadTallyImportTemplate,
  getFinancialYear,
  TallyYearBreakdown,
  ParsedTallyLedger,
  ParsedTallyVoucher,
  TallyImportBatch,
  TallyDetectedFormat,
  TallyBinaryMetadata,
  TallyTargetModule,
  inferVoucherModuleBadges,
  getTallyAccountingImportEnabled,
} from '@/lib/tally-importer';
import { getStoredJournalVouchers, getStoredDayBook, getStoredAccounts } from '@/lib/accounts-store';
import {
  DEFAULT_TALLY_DATE_TOLERANCE_DAYS,
  buildPreflightEntriesFromDayBook,
  buildPreflightEntriesFromJournalVouchers,
  buildPreflightEntriesFromServerJournals,
  type TallyPreflightDecision,
  type TallyPreflightExistingEntry,
} from '@/lib/accounting/tally-import-preflight';
import { TallyPreflightReview } from '@/components/accounting/tally-preflight-review';
import type { TallyDateAdoption } from '@/lib/accounting/tally-date-adoption';
import { CoaGeneratorDesk } from '@/components/accounting/coa-generator-desk';
import type { AccountingPeriod } from '@/lib/accounting-integration';
import { useFirestore } from '@/firebase/provider';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { useData } from '@/context/data-context';
import { verifyBranchUnlockKey } from '@/lib/branch-unlock-key';

const escapeXml = (value: unknown) => String(value ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&apos;');

const getFinancialYearDates = (financialYear: string) => {
  if (!financialYear || financialYear === 'ALL') {
    return { start: undefined, end: undefined };
  }
  const startYear = Number(financialYear.slice(0, 4));
  return {
    start: `${startYear}-04-01`,
    end: `${startYear + 1}-03-31`,
  };
};

type ImportSource = 'masters' | 'transactions' | 'combined';
const exportFormats = '.xml,.xlsx,.xls,.csv';

export default function TallyIntegrationPage() {
  const toISODate = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  const { toast } = useToast();
  const { currentUser, currentUserProfile, currentBranchId, selectedUserIdForAdmin, parties, employees, bankDetails, expenses, bills, advances, studentReceipts, getEntityName, updateExpense, updateAdvance, updateStudentReceipt } = useData();

  // Root Navigation Tab
  const [activeTab, setActiveTab] = useState<'import' | 'guide' | 'history' | 'templates' | 'export'>('import');

  // Server-posted journals, used by the Tally preflight so an import can never
  // post a transaction the server ledger already holds.
  const db = useFirestore();
  const [serverPreflightEntries, setServerPreflightEntries] = useState<TallyPreflightExistingEntry[]>([]);
  const [lockedPeriods, setLockedPeriods] = useState<AccountingPeriod[]>([]);

  useEffect(() => {
    let cancelled = false;
    const loadLockedPeriods = async () => {
      try {
        const token = await currentUser?.getIdToken();
        if (!token) return;
        const response = await fetch('/api/accounting/periods', {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
        const payload = await response.json();
        if (!cancelled && payload?.success) {
          setLockedPeriods((payload.periods || []).filter((period: AccountingPeriod) => period.isLocked));
        }
      } catch (error) {
        console.warn('[Tally import] Could not load accounting period locks', error);
      }
    };
    loadLockedPeriods();
    return () => {
      cancelled = true;
    };
  }, [currentUser]);

  useEffect(() => {
    if (!db) {
      setServerPreflightEntries([]);
      return;
    }
    const role = String(currentUserProfile?.role || '').toLowerCase();
    const canReadAllBranches = ['superadmin', 'super-admin', 'admin', 'auditor', 'executive', 'secretary_education', 'assistant_director'].includes(role);
    if (!canReadAllBranches && !currentBranchId) {
      setServerPreflightEntries([]);
      return;
    }
    const journalsQuery = canReadAllBranches
      ? collection(db, 'accounting_journal_entries')
      : query(collection(db, 'accounting_journal_entries'), where('branchId', '==', currentBranchId));
    return onSnapshot(journalsQuery, (snapshot) => {
      const rows = snapshot.docs.map((entryDoc) => {
        const value = entryDoc.data() as Record<string, any>;
        const lines = Array.isArray(value.lines)
          ? value.lines.map((line: any) => ({
              accountId: String(line.accountId || ''),
              debit: Number(line.debit || 0),
              credit: Number(line.credit || 0),
            }))
          : [];
        return {
          id: entryDoc.id,
          accountingDate: String(value.accountingDate || ''),
          narration: String(value.narration || ''),
          status: String(value.status || ''),
          lines,
        };
      }).filter((entry) => entry.status === 'posted' && entry.lines.length > 0);
      setServerPreflightEntries(buildPreflightEntriesFromServerJournals(rows));
    }, (error) => {
      console.warn('[Tally import] Could not load server journals for preflight matching', error);
      setServerPreflightEntries([]);
    });
  }, [db, currentUserProfile?.role, currentBranchId]);

  // Imported Tally Ledgers for Account Identity Centre
  const [importedLedgers, setImportedLedgers] = useState<Array<{ name: string; group?: string }>>([]);
  const [step3SubTab, setStep3SubTab] = useState<'intelligent' | 'basic_linker'>('intelligent');

  // =========================================================================
  // GUIDED TALLY IMPORT WORKFLOW STATES (Steps 1 to 5)
  // =========================================================================
  const [importStep, setImportStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [dragOver, setDragOver] = useState<ImportSource | null>(null);
  const [importSource, setImportSource] = useState<ImportSource | null>(null);
  const processingFile = useRef(false);
  const [isAnalyzingFile, setIsAnalyzingFile] = useState(false);
  const [currentFile, setCurrentFile] = useState<File | null>(null);

  // Selected configurations
  const [targetBranch, setTargetBranch] = useState(() => currentUserProfile?.branchName || 'Main Campus');
  const { selectedFinancialYear, setSelectedFinancialYear } = useFinancialYear();
  // Retain the selected financial year (including ALL for multi-year batch reconciliation or specific 10+ historical FYs)
  const [importMode, setImportMode] = useState<'HISTORICAL_TRANSACTIONS' | 'OPENING_BALANCES_ONLY' | 'BOTH'>('BOTH');
  const [selectedTargetModules, setSelectedTargetModules] = useState<TallyTargetModule[]>(['ALL_MODULES']);
  const [moduleFilter, setModuleFilter] = useState<'ALL' | 'DAY_BOOK' | 'CASH_BOOK' | 'JOURNAL_VOUCHERS'>('ALL');

  // Multi-Year Tracking States
  const [activeYearTab, setActiveYearTab] = useState<string>('ALL');
  const [detectedYears, setDetectedYears] = useState<string[]>([]);
  const [yearBreakdown, setYearBreakdown] = useState<Record<string, TallyYearBreakdown>>({});

  // Analysis result
  const [analysisResult, setAnalysisResult] = useState<{
    format: TallyDetectedFormat;
    title: string;
    summary: string;
    canDirectImport: boolean;
    binaryMetadata?: TallyBinaryMetadata;
    extractedXml?: string;
    extractedExcelData?: any[];
    error?: string;
  } | null>(null);

  // Extracted data
  const [companyName, setCompanyName] = useState('Tally Institutional Unit');
  const [rawLedgers, setRawLedgers] = useState<ParsedTallyLedger[]>([]);
  const [rawVouchers, setRawVouchers] = useState<ParsedTallyVoucher[]>([]);
  const [mappedLedgers, setMappedLedgers] = useState<ParsedTallyLedger[]>([]);
  const [validatedVouchers, setValidatedVouchers] = useState<ParsedTallyVoucher[]>([]);
  const [validationStats, setValidationStats] = useState<{
    validCount: number;
    unbalancedCount: number;
    duplicateCount: number;
    unmappedCount: number;
    totalDebitSum: number;
    totalCreditSum: number;
  }>({
    validCount: 0,
    unbalancedCount: 0,
    duplicateCount: 0,
    unmappedCount: 0,
    totalDebitSum: 0,
    totalCreditSum: 0,
  });

  // Table filters & searches
  const [step3SubView, setStep3SubView] = useState<'punjabi_smart_mapping' | 'coa_generator' | 'tally_identity'>('punjabi_smart_mapping');
  const [voucherSearch, setVoucherSearch] = useState('');
  const [voucherTypeFilter, setVoucherTypeFilter] = useState('ALL');
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [ledgerMappingFilter, setLedgerMappingFilter] = useState<'ALL' | 'UNMAPPED' | 'MAPPED' | 'PROPOSED'>('ALL');
  const [validationFilter, setValidationFilter] = useState<'ALL' | 'VALID' | 'ISSUES'>('ALL');

  const detectedYearsInRaw = useMemo(() => {
    const set = new Set<string>();
    rawVouchers.forEach(v => {
      const y = v.financialYear || getFinancialYear(v.date);
      if (y && y !== 'Unknown FY') set.add(y);
    });
    return Array.from(set).sort();
  }, [rawVouchers]);

  // Posting & Commit state
  const [isPostingBatch, setIsPostingBatch] = useState(false);
  const [isStagingBatch, setIsStagingBatch] = useState(false);
  const [postedBatchResult, setPostedBatchResult] = useState<{
    batchId: string;
    postedCount: number;
    message: string;
  } | null>(null);
  const [preflightDecisions, setPreflightDecisions] = useState<TallyPreflightDecision[]>([]);

  // Import Batches History & Rollback
  const [importBatches, setImportBatches] = useState<TallyImportBatch[]>([]);
  const [rollbackBatchTarget, setRollbackBatchTarget] = useState<TallyImportBatch | null>(null);
  const [isRollingBack, setIsRollingBack] = useState(false);
  const [isRollingBackBranch, setIsRollingBackBranch] = useState(false);

  // Accounts & Existing Records
  const [existingAccounts, setExistingAccounts] = useState(() => getStoredAccounts());
  const [existingDayBook, setExistingDayBook] = useState(() => getStoredDayBook());
  const [existingJVs, setExistingJVs] = useState(() => getStoredJournalVouchers());

  // Reload records
  const refreshRecords = () => {
    setExistingAccounts(getStoredAccounts());
    setExistingDayBook(getStoredDayBook());
    setExistingJVs(getStoredJournalVouchers());
    setImportBatches(getStoredTallyBatches());
  };

  const branchTallyBatches = useMemo(
    () => importBatches.filter(batch => batch.branchId === (currentBranchId || currentUserProfile?.branchId)),
    [importBatches, currentBranchId, currentUserProfile?.branchId]
  );

  const handleRollbackBranchImports = () => {
    const branchId = currentBranchId || currentUserProfile?.branchId;
    if (!branchId) {
      toast({ variant: 'destructive', title: 'Branch required', description: 'Select a branch before removing its Tally imports.' });
      return;
    }
    const activeCount = branchTallyBatches.filter(batch => batch.status === 'Active').length;
    if (!activeCount) {
      toast({ title: 'No active branch imports', description: 'This branch has no active, tracked Tally import batches.' });
      return;
    }
    if (!window.confirm(`Roll back ${activeCount} active Tally batch(es) for this branch? Batches used by later accounting activity will be preserved and reported.`)) return;
    setIsRollingBackBranch(true);
    try {
      const result = rollbackAllTallyBatchesForBranch(branchId, currentUserProfile?.name || 'Admin Auditor');
      refreshRecords();
      toast({ variant: result.success ? 'default' : 'destructive', title: result.success ? 'Branch Tally rollback complete' : 'Branch rollback stopped', description: result.message });
    } finally {
      setIsRollingBackBranch(false);
    }
  };

  useEffect(() => {
    refreshRecords();
  }, []);

  const financialYearOptions = useMemo(() => {
    const list = getSupportedFinancialYears({ includeAll: true, pastYears: 12, futureYears: 2 });
    return list.map(y => ({
      value: y,
      label: y === 'ALL' ? '✨ All Financial Years (Multi-Year Auto Detection)' : `FY ${y.slice(0, 4)}-${y.slice(-2)} (${y})`,
    }));
  }, []);

  // =========================================================================
  // FILE SELECTION & FORMAT DETECTION
  // =========================================================================
  const handleProcessFile = async (file: File, source: ImportSource) => {
    if (processingFile.current) return;
    processingFile.current = true;
    setImportSource(source);
    setCurrentFile(file);
    setIsAnalyzingFile(true);
    setAnalysisResult(null);
    // Never leave counts from a previous upload visible when the new file fails to parse.
    setRawLedgers([]);
    setRawVouchers([]);
    setMappedLedgers([]);
    setValidatedVouchers([]);
    setImportedLedgers([]);
    setPreflightDecisions([]);
    setReplaceDefaultChartOfAccounts(false);
    setValidationStats({
      validCount: 0,
      unbalancedCount: 0,
      duplicateCount: 0,
      unmappedCount: 0,
      totalDebitSum: 0,
      totalCreditSum: 0,
    });

    try {
      if (source !== 'combined' && !/\.(xml|xlsx?|csv)$/i.test(file.name)) {
        throw new Error('Choose a Tally XML export, Excel workbook, or CSV file.');
      }
      const result = await detectAndAnalyzeTallyFile(file);

      if (result.canDirectImport) {
        let ldgs: ParsedTallyLedger[] = [];
        let vchs: ParsedTallyVoucher[] = [];
        if (result.extractedXml) {
          const parsed = parseTallyXml(result.extractedXml);
          setCompanyName(parsed.companyName || file.name.replace(/\.[^/.]+$/, ''));
          ldgs = parsed.ledgers;
          vchs = parsed.vouchers;
        } else if (result.extractedExcelData) {
          const parsed = parseExcelTallyData(result.extractedExcelData, file.name.replace(/\.[^/.]+$/, ''));
          setCompanyName(file.name.replace(/\.[^/.]+$/, ''));
          ldgs = parsed.ledgers;
          vchs = parsed.vouchers;
        }
        if (source === 'masters' && (!ldgs.length || vchs.length)) {
          throw new Error(vchs.length ? 'This file contains vouchers. Choose Import Transactions or use the combined export option.' : 'No ledger masters found. Choose a ledger master export.');
        }
        if (source === 'transactions' && !vchs.length) {
          throw new Error('No vouchers found. Choose a transaction export or Day Book file.');
        }
        setImportMode(source === 'transactions' ? 'HISTORICAL_TRANSACTIONS' : vchs.length ? 'BOTH' : 'OPENING_BALANCES_ONLY');
        setRawLedgers(ldgs);
        setRawVouchers(vchs);
        // Automatically populate importedLedgers for Step 3 Basic Ledger Mapping so users never re-upload
        setImportedLedgers(ldgs.map(l => ({ name: l.tallyName, group: l.tallyGroup || l.tallyParent })));
        if (vchs.length === 0 && ldgs.length > 0) {
          toast({
            title: 'Ledger masters ready for review',
            description: `Found ${ldgs.length} ledger masters in ${file.name}. Opening balances will be imported into Chart of Accounts.`,
          });
        } else if (vchs.length > 0) {
          toast({
            title: 'Tally file parsed successfully',
            description: `Extracted ${vchs.length} vouchers and ${ldgs.length} ledger masters from ${file.name}.`,
          });
        }
      }
      setAnalysisResult(result);
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'File Analysis Failed',
        description: err.message || 'Could not analyze file structure.',
      });
    } finally {
      processingFile.current = false;
      setIsAnalyzingFile(false);
    }
  };

  const handleDrop = (e: React.DragEvent, source: ImportSource) => {
    e.preventDefault();
    setDragOver(null);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleProcessFile(e.dataTransfer.files[0], source);
    }
  };

  // Proceed to Step 2: Preview
  const handleProceedToPreview = () => {
    if (!analysisResult?.canDirectImport) return;
    setImportStep(2);
  };

  // Proceed to Step 3: Mapping
  const handleProceedToMapping = () => {
    // Ensure importedLedgers state is populated with extracted rawLedgers
    if (rawLedgers.length > 0) {
      setImportedLedgers(rawLedgers.map(l => ({ name: l.tallyName, group: l.tallyGroup || l.tallyParent })));
    }
    const mapped = autoMapTallyLedgers(rawLedgers, existingAccounts);
    setMappedLedgers(mapped);
    setImportStep(3);
  };

  // Change individual ledger mapping
  const handleUpdateMapping = (ledgerId: string, accountId: string) => {
    setMappedLedgers(prev => prev.map(l => {
      if (l.id !== ledgerId) return l;
      if (accountId === 'NEW_PROPOSED_HEAD') {
        return {
          ...l,
          mappedAccountId: undefined,
          mappedAccountName: l.tallyName,
          mappedAccountCode: 'Auto-Assign',
          confidence: 100,
          matchType: 'manual',
          isNewAccountProposed: true,
        };
      }
      if (accountId === 'UNMAPPED') {
        return {
          ...l,
          mappedAccountId: undefined,
          mappedAccountName: undefined,
          mappedAccountCode: undefined,
          confidence: 0,
          matchType: 'unmapped',
          isNewAccountProposed: false,
        };
      }
      const acc = existingAccounts.find(a => a.id === accountId);
      return {
        ...l,
        mappedAccountId: acc?.id,
        mappedAccountName: acc?.name,
        mappedAccountCode: acc?.code,
        confidence: 100,
        matchType: 'manual',
        isNewAccountProposed: false,
      };
    }));
  };

  // Bulk action: propose all unmapped as new heads
  const handleProposeAllUnmapped = () => {
    setMappedLedgers(prev => prev.map(l => {
      if (!l.mappedAccountId) {
        return {
          ...l,
          mappedAccountId: undefined,
          mappedAccountName: l.tallyName,
          mappedAccountCode: 'Auto-Assign',
          confidence: 100,
          matchType: 'manual',
          isNewAccountProposed: true,
        };
      }
      return l;
    }));
    toast({
      title: 'Auto-Created Proposal',
      description: 'All unmapped Tally ledgers have been queued to be created in your Chart of Accounts upon commit.',
    });
  };

  // State: Replace default Chart of Accounts with fresh Tally masters
  const [replaceDefaultChartOfAccounts, setReplaceDefaultChartOfAccounts] = useState(false);
  const [isClearAccountsOpen, setIsClearAccountsOpen] = useState(false);
  const [isChartLocked, setIsChartLocked] = useState(false);
  const CHART_LOCK_KEY = 'sgpc_chart_of_accounts_locked';
  const [unlockDialogOpen, setUnlockDialogOpen] = useState(false);
  const [adminPin, setAdminPin] = useState('');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setIsChartLocked(localStorage.getItem(CHART_LOCK_KEY) === 'true');
    }
  }, []);

  const setChartLock = (locked: boolean) => {
    if (typeof window !== 'undefined') {
      localStorage.setItem(CHART_LOCK_KEY, String(locked));
    }
    setIsChartLocked(locked);
  };

  const handleAdminUnlock = async () => {
    const trimmed = adminPin.trim();
    if (!trimmed) {
      toast({
        variant: 'destructive',
        title: 'Passkey Required',
        description: 'Please enter your branch unlock key or admin master passkey.',
      });
      return;
    }
    const branchId = selectedUserIdForAdmin || currentBranchId || currentUserProfile?.branchId || '';
    const res = await verifyBranchUnlockKey(branchId, trimmed, db);
    if (res.success) {
      setChartLock(false);
      setUnlockDialogOpen(false);
      setAdminPin('');
      toast({
        title: 'Module Unlocked 🟢',
        description: res.isCustomKey
          ? 'Branch authorization verified with custom unlock key. Editing and resets are now enabled.'
          : 'Admin authorization verified. Editing and resets are now enabled.',
      });
    } else {
      toast({
        variant: 'destructive',
        title: 'Admin Verification Failed',
        description: res.reason || 'Invalid administrative credential or passkey. Module remains strictly locked.',
      });
    }
  };

  // Fresh Tally Setup: All Tally ledgers become new heads, replacing default template accounts
  const handleProposeAllAsNewTallyHeads = () => {
    setMappedLedgers(prev => prev.map(l => ({
      ...l,
      mappedAccountId: undefined,
      mappedAccountName: l.tallyName,
      mappedAccountCode: 'Auto-Assign',
      confidence: 100,
      matchType: 'manual',
      isNewAccountProposed: true,
    })));
    setReplaceDefaultChartOfAccounts(true);
    toast({
      title: 'Fresh Tally Masters Queued ✨',
      description: 'All Tally ledgers set as new SGPC Account Heads. Default template accounts will be replaced upon commit.',
    });
  };

  // Danger zone: Clear pre-existing default Chart of Accounts
  const handleClearPreExistingAccounts = () => {
    if (isChartLocked) {
      toast({
        variant: 'destructive',
        title: 'Action Prohibited: Locked Module',
        description: 'Accounting and Tally data are locked. You must unlock with Admin authorization first.',
      });
      setIsClearAccountsOpen(false);
      setUnlockDialogOpen(true);
      return;
    }
    try {
      const current = getStoredAccounts();
      if (typeof window !== 'undefined') {
        localStorage.setItem('sgpc_accounts_heads_backup', JSON.stringify(current));
        localStorage.setItem('sgpc_accounts_heads_v1', JSON.stringify([]));
      }
      refreshRecords();
      setIsClearAccountsOpen(false);
      toast({
        title: 'Chart of Accounts Reset 🟢',
        description: 'Default template accounts cleared. A safe backup was saved to storage. You can now import your fresh Tally Chart of Accounts.',
      });
    } catch (e: any) {
      toast({
        variant: 'destructive',
        title: 'Reset Failed',
        description: e.message || 'Could not reset accounts in storage.',
      });
    }
  };

  // Proceed to Step 4: Validation & Reconciliation
  const handleProceedToValidation = () => {
    // Read the configured mappings from Basic Ledger Mapping (TallyAccountIdentityCentre)
    const storedIdentityMappings = getStoredTallyAccountMappings();
    const identityMap = new Map<string, TallyAccountMapping>();
    storedIdentityMappings.forEach(m => {
      // Only accountant-approved identities may override the import mapping.
      if (m.tallyLedgerName && m.erpAccountId && (m.status === 'approved' || m.status === 'auto_approved')) {
        const clean = m.tallyLedgerName.trim().toLowerCase();
        identityMap.set(clean, m);
        identityMap.set(clean.replace(/[^a-z0-9]/g, ''), m);
      }
    });

    const lMap = new Map<string, ParsedTallyLedger>();

    // 1. Sync mappedLedgers state with any Basic Ledger Mapping configurations
    const syncedMappedLedgers = (mappedLedgers.length > 0 ? mappedLedgers : rawLedgers).map(l => {
      const clean = l.tallyName.trim().toLowerCase();
      const cleanAlpha = clean.replace(/[^a-z0-9]/g, '');
      const idMatch = identityMap.get(clean) || identityMap.get(cleanAlpha);

      if (idMatch && idMatch.erpAccountId) {
        return {
          ...l,
          mappedAccountId: idMatch.erpAccountId,
          mappedAccountName: idMatch.erpAccountName,
          mappedAccountCode: idMatch.erpAccountCode || l.mappedAccountCode,
          confidence: Math.round((idMatch.confidence || 1) * 100),
          matchType: (idMatch.matchType === 'exact' ? 'exact' : 'manual') as any,
          isNewAccountProposed: false,
        };
      }
      return l;
    });

    // Guard: Enforce Master-to-ERP Mapping before allowing transaction imports
    if (rawVouchers.length > 0) {
      const unmapped = syncedMappedLedgers.filter(l => !l.mappedAccountId && !l.isNewAccountProposed);
      if (unmapped.length > 0) {
        toast({
          variant: 'destructive',
          title: 'Master Mapping Required ⚠️',
          description: `Transactions cannot be imported until all Tally master heads are mapped to ERP budget heads, beneficiaries, or grants. ${unmapped.length} unmapped ledger(s) found (e.g., "${unmapped[0].tallyName}"). Please map all masters first.`,
        });
        return;
      }
    }

    setMappedLedgers(syncedMappedLedgers);

    syncedMappedLedgers.forEach(l => {
      const clean = l.tallyName.trim().toLowerCase();
      lMap.set(clean, l);
      lMap.set(clean.replace(/[^a-z0-9]/g, ''), l);
    });

    // Detect if raw vouchers span multiple financial years
    const detectedFys = Array.from(new Set(rawVouchers.map(v => v.financialYear || getFinancialYear(v.date)).filter(Boolean)));
    const targetFy = detectedFys.length > 1 ? 'ALL' : selectedFinancialYear;
    if (detectedFys.length > 1 && selectedFinancialYear !== 'ALL') {
      setSelectedFinancialYear('ALL');
    }

    const valResult = validateTallyVouchers(
      rawVouchers,
      lMap,
      targetFy,
      existingDayBook,
      existingJVs
    );

    setValidatedVouchers(valResult.validatedVouchers);
    setValidationStats({
      validCount: valResult.validCount,
      unbalancedCount: valResult.unbalancedCount,
      duplicateCount: valResult.duplicateCount,
      unmappedCount: valResult.unmappedCount,
      totalDebitSum: valResult.totalDebitSum,
      totalCreditSum: valResult.totalCreditSum,
    });
    setYearBreakdown(valResult.yearBreakdown || {});
    setDetectedYears(valResult.financialYearsDetected || []);
    setActiveYearTab('ALL');
    setImportStep(4);
  };

  // Export Reconciliation Report as CSV
  const handleDownloadReconciliationCsv = () => {
    const headers = ['Voucher Number', 'Date', 'Financial Year', 'Type', 'Status', 'Debit Total', 'Credit Total', 'Variance', 'Validation Message', 'Narration'];
    const rows = validatedVouchers.map(v => [
      `"${v.voucherNumber}"`,
      v.date,
      `"${v.financialYear || getFinancialYear(v.date)}"`,
      v.voucherType,
      v.validationStatus,
      v.totalDebit,
      v.totalCredit,
      v.variance,
      `"${v.validationMessage || ''}"`,
      `"${v.narration.replace(/"/g, '""')}"`,
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `SGPC_Tally_Reconciliation_Report_${selectedFinancialYear}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Existing ERP documents handed to the preflight. A Tally voucher that
  // matches one of these is linked and reconciled instead of posted again.
  const preflightExistingEntries = useMemo<TallyPreflightExistingEntry[]>(() => {
    const rows: TallyPreflightExistingEntry[] = [...serverPreflightEntries];
    const push = (entry: TallyPreflightExistingEntry) => {
      if (!entry.date || !(Number(entry.amount) > 0)) return;
      rows.push(entry);
    };

    (expenses || []).forEach((expense) => {
      const partyName = getEntityName(expense.partyId);
      push({
        key: `ERP_EXPENSE:${expense.id}`,
        source: 'ERP_EXPENSE',
        date: expense.date,
        amount: Number(expense.amount) || 0,
        debitAccounts: [expense.budgetHeadId, expense.budgetHeadName, partyName, expense.description].filter(Boolean) as string[],
        creditAccounts: expense.bankAccountId ? [expense.bankAccountId] : [],
        voucherNumber: expense.billNo || expense.letterNo,
        label: [expense.description, expense.firmName, expense.budgetHeadName, partyName, expense.billNo].filter(Boolean).join(' '),
      });
    });

    (bills || []).forEach((bill) => {
      push({
        key: `ERP_BILL:${bill.id}`,
        source: 'ERP_BILL',
        date: bill.billDate || bill.uploadDate || '',
        amount: Number(bill.totalAmount ?? bill.amount ?? 0),
        debitAccounts: [bill.budgetHeadId, bill.vendorName, bill.description, bill.billNumber].filter(Boolean) as string[],
        creditAccounts: [],
        voucherNumber: bill.billNumber,
        label: [bill.billNumber, bill.vendorName, bill.description].filter(Boolean).join(' '),
      });
    });

    (advances || []).forEach((advance) => {
      if (['Draft', 'Rejected', 'Returned for Correction'].includes(String(advance.status))) return;
      const partyName = getEntityName(advance.partyId);
      push({
        key: `ERP_ADVANCE:${advance.id}`,
        source: 'ERP_ADVANCE',
        date: advance.date,
        amount: Number(advance.approvedAmount ?? advance.amount ?? 0),
        debitAccounts: [advance.budget, advance.budgetHeadId, partyName, advance.description, advance.purpose].filter(Boolean) as string[],
        creditAccounts: advance.bankAccountId ? [advance.bankAccountId] : [],
        voucherNumber: advance.requestId,
        label: [advance.description, advance.purpose, advance.budget, partyName].filter(Boolean).join(' '),
      });
    });

    (studentReceipts || []).forEach((receipt) => {
      push({
        key: `ERP_RECEIPT:${receipt.id}`,
        source: 'ERP_RECEIPT',
        date: receipt.transactionDate || receipt.receivedOn || receipt.receiptDate || '',
        amount: Number(receipt.amountPaid ?? receipt.amount ?? 0),
        debitAccounts: [receipt.bankAccountId, ...(receipt.items || []).map(item => item.headName)].filter(Boolean) as string[],
        creditAccounts: [],
        voucherNumber: receipt.receiptNumber || receipt.receiptNo,
        label: [receipt.receiptNo, receipt.receiptNumber, receipt.narration, ...(receipt.items || []).map(item => item.headName)].filter(Boolean).join(' '),
      });
    });

    return rows;
  }, [serverPreflightEntries, expenses, bills, advances, studentReceipts, getEntityName]);

  // The review grid must show the same candidates the importer will see: ERP
  // documents, server journals and the local Day Book / Journal Vouchers.
  const preflightReviewEntries = useMemo<TallyPreflightExistingEntry[]>(() => [
    ...preflightExistingEntries,
    ...buildPreflightEntriesFromDayBook(existingDayBook),
    ...buildPreflightEntriesFromJournalVouchers(existingJVs),
  ], [preflightExistingEntries, existingDayBook, existingJVs]);

  // Apply "Adopt Tally date" to records that live outside the local ledger:
  // server-posted journals and ERP source documents. Local Day Book / Journal
  // Vouchers are already re-dated inside commitTallyImportBatch.
  const applyRemoteDateAdoptions = async (adoptions: TallyDateAdoption[]) => {
    const pending = (adoptions || []).filter(adoption => !adoption.applied);
    if (!pending.length) return;
    const resolved: TallyDateAdoption[] = [];

    for (const adoption of pending) {
      const appliedAt = new Date().toISOString();
      if (adoption.blockedPeriod || (adoption.note && /locked|invalid/i.test(adoption.note))) {
        resolved.push({ ...adoption, applied: false });
        continue;
      }
      try {
        if (adoption.target === 'SERVER_JOURNAL') {
          if (!currentUser) throw new Error('Sign in again to re-date a posted journal.');
          const token = await currentUser.getIdToken();
          const response = await fetch('/api/accounting/journal-date-adoption', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              journalEntryId: adoption.recordId,
              tallyDate: adoption.tallyDate,
              previousDate: adoption.previousDate,
              voucherNumber: adoption.voucherNumber,
              batchId: adoption.voucherId,
              reason: 'Tally reconciliation: Tally date adopted as authoritative.',
            }),
          });
          const payload = await response.json().catch(() => ({}));
          if (!response.ok || !payload?.success) {
            throw new Error(payload?.error || 'The posted journal could not be re-dated.');
          }
          resolved.push({
            ...adoption,
            applied: true,
            appliedAt,
            appliedBy: currentUserProfile?.name,
            note: payload.auditId ? `Recorded in audit log ${payload.auditId}.` : 'Recorded in the accounting audit log.',
          });
        } else if (adoption.source === 'ERP_EXPENSE' && currentUser) {
          await updateExpense(adoption.recordId, currentUser.uid, { date: adoption.tallyDate });
          resolved.push({ ...adoption, applied: true, appliedAt, appliedBy: currentUserProfile?.name });
        } else if (adoption.source === 'ERP_ADVANCE' && currentUser) {
          await updateAdvance(adoption.recordId, currentUser.uid, { date: adoption.tallyDate });
          resolved.push({ ...adoption, applied: true, appliedAt, appliedBy: currentUserProfile?.name });
        } else if (adoption.source === 'ERP_RECEIPT') {
          await updateStudentReceipt(adoption.recordId, { transactionDate: adoption.tallyDate });
          resolved.push({ ...adoption, applied: true, appliedAt, appliedBy: currentUserProfile?.name });
        } else {
          resolved.push({
            ...adoption,
            applied: false,
            note: adoption.note || 'This record type cannot be re-dated automatically. Update the source document date manually; the ledger was not posted twice.',
          });
        }
      } catch (error: any) {
        resolved.push({
          ...adoption,
          applied: false,
          note: error?.message || 'The linked record could not be re-dated. The ledger was not posted twice; retry from the reconciliation report.',
        });
      }
    }

    try {
      const rawAudit = localStorage.getItem('sgpc_tally_date_adoptions_v1');
      const audit = rawAudit ? JSON.parse(rawAudit) : [];
      resolved.forEach(adoption => audit.unshift({ ...adoption, stage: 'remote_apply', recordedAt: new Date().toISOString() }));
      localStorage.setItem('sgpc_tally_date_adoptions_v1', JSON.stringify(audit.slice(0, 1000)));
    } catch (error) {
      console.warn('[Tally import] Date adoption audit notice:', error);
    }

    const appliedCount = resolved.filter(adoption => adoption.applied).length;
    const failed = resolved.filter(adoption => !adoption.applied);
    if (failed.length) {
      toast({
        variant: 'destructive',
        title: 'Tally date partially adopted',
        description: `${appliedCount} linked record(s) re-dated. ${failed.length} could not be updated: ${failed[0].note}`,
      });
    } else {
      toast({
        title: 'Tally date adopted',
        description: `${appliedCount} linked ERP record(s) moved to the Tally accounting date without posting a second ledger effect.`,
      });
    }
  };

  // Proceed to Step 5: Final Review & Commit
  const handleCommitBatch = async () => {
    setIsPostingBatch(true);
    try {
      const res = await commitTallyImportBatch({
        vouchers: validatedVouchers,
        ledgers: mappedLedgers,
        companyName,
        sourceFileName: currentFile?.name || 'Tally Import Session',
        financialYear: selectedFinancialYear,
        formatType: analysisResult?.format || 'TALLY_XML',
        currentBranchId: currentBranchId || currentUserProfile?.branchId || undefined,
        currentUserName: currentUserProfile?.name || 'Administrator',
        importMode,
        targetModules: importSource === 'masters' ? ['CHART_OF_ACCOUNTS'] : selectedTargetModules,
        replaceDefaultChartOfAccounts,
        existingEntries: preflightExistingEntries,
        dateToleranceDays: DEFAULT_TALLY_DATE_TOLERANCE_DAYS,
        preflightDecisions,
        lockedPeriods,
      });

      if (res.success) {
        if (res.dateAdoptions?.length) {
          await applyRemoteDateAdoptions(res.dateAdoptions);
        }
        setPostedBatchResult(res);
        refreshRecords();
        setImportStep(5);
        toast({
          title: 'Batch Posted Successfully! 🟢',
          description: res.message || `${res.postedCount} records posted to ${selectedTargetModules.join(', ')}.`,
        });
      } else {
        toast({
          variant: 'destructive',
          title: 'Posting Failed',
          description: res.message,
        });
      }
    } catch (e: any) {
      toast({
        variant: 'destructive',
        title: 'Commit Error',
        description: e.message || 'Unexpected failure posting batch to accounting ledger.',
      });
    } finally {
      setIsPostingBatch(false);
    }
  };

  // Stage normalized Tally vouchers in the central immutable review queue.
  // This is deliberately separate from the legacy local import action below.
  const handleStageBatchForCentralReview = async () => {
    if (!getTallyAccountingImportEnabled()) {
      toast({ variant: 'destructive', title: 'ERP imports paused', description: 'Turn ERP / Tally data intake back on in Account Management before staging this batch.' });
      return;
    }
    if (!currentUser) {
      toast({ variant: 'destructive', title: 'Authentication required', description: 'Sign in again before staging Tally vouchers.' });
      return;
    }
    const branchId = String(currentBranchId || currentUserProfile?.branchId || '').trim();
    if (!branchId) {
      toast({ variant: 'destructive', title: 'Branch not selected', description: 'A verified branch ID is required for central staging.' });
      return;
    }
    const stageable = validatedVouchers.filter(v =>
      v.isBalanced &&
      Math.abs(Number(v.variance || 0)) <= 0.005 &&
      !['Duplicate', 'Unbalanced'].includes(v.validationStatus)
    );
    if (!stageable.length) {
      toast({ variant: 'destructive', title: 'No stageable vouchers', description: 'Resolve balance errors and duplicate vouchers before staging.' });
      return;
    }
    setIsStagingBatch(true);
    try {
      const token = await currentUser.getIdToken(true);
      const importId = `tally-${crypto.randomUUID()}`;
      const vouchers = stageable.map(v => {
        const type = String(v.voucherType || '').toLowerCase();
        const direction = /receipt|sales|credit note|income|grant/.test(type)
          ? 'income'
          : /payment|purchase|debit note|expense/.test(type)
            ? 'expenditure'
            : /contra|transfer/.test(type)
              ? 'transfer'
              : 'journal';
        return {
          voucherType: v.voucherType,
          voucherNumber: v.voucherNumber,
          date: v.date,
          amount: Number(Math.max(v.totalDebit, v.totalCredit).toFixed(2)),
          direction,
          narration: v.narration,
          partyLedger: v.entries.find(e => !/cash|bank/i.test(e.ledgerName))?.ledgerName || '',
          debitLedger: v.entries.filter(e => e.isDebit).map(e => e.ledgerName).join(' | ').slice(0, 200),
          creditLedger: v.entries.filter(e => !e.isDebit).map(e => e.ledgerName).join(' | ').slice(0, 200),
          ledgerEntries: v.entries.map(e => ({
            ledgerName: e.ledgerName,
            amount: Number(Number(e.amount).toFixed(2)),
            side: e.isDebit ? 'debit' : 'credit',
          })),
        };
      });
      // Firestore staging transactions are limited to 498 vouchers per batch
      // (leaving room for the batch metadata and audit documents).
      const chunks: typeof vouchers[] = [];
      for (let index = 0; index < vouchers.length; index += 498) {
        chunks.push(vouchers.slice(index, index + 498));
      }
      let accepted = 0;
      let duplicates = 0;
      for (let index = 0; index < chunks.length; index++) {
        const batchId = `${importId}-${index + 1}-of-${chunks.length}`;
        const response = await fetch('/api/accounting/tally-staging', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ branchId, batchId, vouchers: chunks[index] }),
        });
        const result = await response.json();
        if (!response.ok || !result.success) {
          throw new Error(`Batch ${index + 1}/${chunks.length} failed after ${accepted} accepted and ${duplicates} duplicates: ${result.error || 'Tally staging failed.'}`);
        }
        accepted += Number(result.accepted || 0);
        duplicates += Number(result.duplicates || 0);
      }
      toast({
        title: 'Tally import staged for review',
        description: `${chunks.length} batch(es): ${accepted} accepted, ${duplicates} duplicates. No journals were posted.`,
      });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Staging failed', description: error.message || 'Could not stage Tally vouchers.' });
    } finally {
      setIsStagingBatch(false);
    }
  };

  // Rollback Action
  const handleExecuteRollback = () => {
    if (!rollbackBatchTarget) return;
    setIsRollingBack(true);
    try {
      const res = rollbackTallyImportBatch(rollbackBatchTarget.id, currentUserProfile?.name || 'Admin Auditor', currentBranchId || currentUserProfile?.branchId || undefined);
      if (res.success) {
        toast({
          title: 'Batch Rolled Back 🔄',
          description: res.message,
        });
        refreshRecords();
        setRollbackBatchTarget(null);
      } else {
        toast({
          variant: 'destructive',
          title: 'Rollback Denied',
          description: res.message,
        });
      }
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Rollback Error',
        description: err.message,
      });
    } finally {
      setIsRollingBack(false);
    }
  };

  // Reset workflow
  const handleResetWorkflow = () => {
    setImportStep(1);
    setCurrentFile(null);
    setImportSource(null);
    setAnalysisResult(null);
    setRawLedgers([]);
    setRawVouchers([]);
    setMappedLedgers([]);
    setValidatedVouchers([]);
    setPostedBatchResult(null);
    setPreflightDecisions([]);
  };

  // =========================================================================
  // REVERSE EXPORT: SGPC TO TALLY XML GENERATOR
  // =========================================================================
  const [exportScope, setExportScope] = useState<'ALL' | 'JV' | 'DAYBOOK' | 'MASTERS'>('ALL');
  const [exportLedgerNameMode, setExportLedgerNameMode] = useState<ExportLedgerNameMode>('original_tally');
  const [exportMappingStatus, setExportMappingStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [exportMappingError, setExportMappingError] = useState('');
  // The exporter consumes the same server-approved projection as all 15 workspaces.
  // It does not treat a browser cache or an unapproved Budget as authoritative.
  const [exportServerProjection, setExportServerProjection] = useState<{
    approvedHeads: number;
    mappedNames: number;
    conflicts: string[];
    aliases: Array<{ originalName: string; budgetName: string }>;
  }>({ approvedHeads: 0, mappedNames: 0, conflicts: [], aliases: [] });
  const [exportStartDate, setExportStartDate] = useState(() => {
    const now = new Date();
    return toISODate(new Date(now.getFullYear(), now.getMonth(), 1));
  });
  const [exportEndDate, setExportEndDate] = useState(() => {
    const now = new Date();
    return toISODate(new Date(now.getFullYear(), now.getMonth() + 1, 0));
  });
  const [isCopied, setIsCopied] = useState(false);

  const exportBranchId = String(currentBranchId || currentUserProfile?.branchId || '').trim();
  // Parse ISO input dates without timezone conversion (April 1 is the FY boundary).
  const exportFiscalYearFor = (date: string) => {
    const [year, month] = date.split('-').map(Number);
    if (!year || !month || month < 1 || month > 12) return '';
    const start = month >= 4 ? year : year - 1;
    return `${start}-${String(start + 1).slice(-2)}`;
  };
  const exportFinancialYear = exportStartDate ? exportFiscalYearFor(exportStartDate) : selectedFinancialYear;
  const exportDatesShareYear = !!exportStartDate && !!exportEndDate
    && exportFiscalYearFor(exportStartDate) === exportFiscalYearFor(exportEndDate);

  useEffect(() => {
    if (activeTab !== 'export' || exportLedgerNameMode !== 'budget_head') return;
    let cancelled = false;
    setExportMappingStatus('loading');
    setExportMappingError('');
    const load = async () => {
      try {
        if (!exportBranchId || !currentUser) throw new Error('Select a branch and sign in before using approved Budget head names.');
        if (!exportDatesShareYear) throw new Error('Budget-head export requires dates within one financial year.');
        const token = await currentUser.getIdToken();
        const params = new URLSearchParams({ branchId: exportBranchId, financialYear: exportFinancialYear });
        const response = await fetch('/api/accounting/mapping-projection?' + params.toString(), {
          headers: { Authorization: `Bearer ${token}` }, cache: 'no-store',
        });
        const result = await response.json();
        if (!response.ok || !result.success) throw new Error(result.error || 'Approved Budget mapping service unavailable.');
        if (cancelled) return;
        setExportServerProjection({
          approvedHeads: Number(result.approvedHeads || 0),
          mappedNames: Number(result.mappedNames || 0),
          conflicts: Array.isArray(result.conflicts) ? result.conflicts : [],
          aliases: Array.isArray(result.aliases) ? result.aliases : [],
        });
        setExportMappingStatus('ready');
      } catch (error: any) {
        if (cancelled) return;
        setExportServerProjection({ approvedHeads: 0, mappedNames: 0, conflicts: [], aliases: [] });
        setExportMappingStatus('error');
        setExportMappingError(error?.message || 'Cannot verify approved mappings.');
      }
    };
    void load();
    return () => { cancelled = true; };
  }, [activeTab, exportLedgerNameMode, exportBranchId, exportDatesShareYear, exportFinancialYear, currentUser]);

  const exportNameProjection = useMemo(() => {
    const byOriginal = new Map(exportServerProjection.aliases.map(
      pair => [pair.originalName.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase(), pair.budgetName]
    ));
    return {
      approvedHeads: exportServerProjection.approvedHeads,
      mappedNames: exportServerProjection.mappedNames,
      conflicts: exportServerProjection.conflicts,
      resolve: (name: string) => byOriginal.get(String(name || '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase()) || name,
    };
  }, [exportServerProjection]);

  const filteredExportJVs = useMemo(
    () => existingJVs.filter(jv => (!exportStartDate || jv.date >= exportStartDate) && (!exportEndDate || jv.date <= exportEndDate)),
    [existingJVs, exportStartDate, exportEndDate]
  );
  const filteredExportDayBook = useMemo(
    () => existingDayBook.filter(d => (!exportStartDate || d.date >= exportStartDate) && (!exportEndDate || d.date <= exportEndDate)),
    [existingDayBook, exportStartDate, exportEndDate]
  );

  const exportTallyXml = useMemo(() => {
    const exportedName = (original: string) => exportLedgerNameMode === 'budget_head'
      ? exportNameProjection.resolve(original) : original;
    const jvXmlList = filteredExportJVs.map((jv, index) => {
      const tallyDate = jv.date.replace(/-/g, '');
      const ledgerEntries = jv.entries.map(e => `
        <ALLLEDGERENTRIES.LIST>
            <LEDGERNAME>${escapeXml(exportedName(e.tallyLedgerName || e.accountName))}</LEDGERNAME>
            <ISDEEMEDPOSITIVE>${e.debit > 0 ? 'Yes' : 'No'}</ISDEEMEDPOSITIVE>
            <AMOUNT>${e.debit > 0 ? `-${e.debit}` : e.credit}</AMOUNT>
        </ALLLEDGERENTRIES.LIST>`).join('');

      return `
        <TALLYMESSAGE xmlns:UDF="TallyUDF">
            <VOUCHER VCHTYPE="Journal" ACTION="Create">
                <DATE>${tallyDate}</DATE>
                <GUID>${escapeXml(`SGPC-JV-${jv.voucherNumber}-${index}`)}</GUID>
                <NARRATION>${escapeXml(jv.narration)}</NARRATION>
                <VOUCHERTYPENAME>Journal</VOUCHERTYPENAME>
                <VOUCHERNUMBER>${escapeXml(jv.voucherNumber)}</VOUCHERNUMBER>
                <PERSISTEDVIEW>Accounting Voucher View</PERSISTEDVIEW>
                <EFFECTIVEDATE>${tallyDate}</EFFECTIVEDATE>
                ${ledgerEntries}
            </VOUCHER>
        </TALLYMESSAGE>`;
    }).join('\n');

    const dayBookXmlList = filteredExportDayBook.map((dbEntry, index) => {
      const tallyDate = dbEntry.date.replace(/-/g, '');
      const vchType = dbEntry.voucherType || dbEntry.type || 'Payment';
      const isReceipt = vchType === 'Receipt';
      const amount = dbEntry.amount;
      // For Tally-origin entries, debit/credit account fields retain the
      // imported source ledger names. Do not use a hard-coded bank ledger.
      const sourceHeadName = dbEntry.tallyLedgerName || dbEntry.accountHead ||
        (isReceipt ? dbEntry.creditAccount : dbEntry.debitAccount) || 'General Operational Head';
      const originalBankName = (isReceipt ? dbEntry.debitAccount : dbEntry.creditAccount) ||
        (dbEntry.paymentMode === 'Bank' ? 'Bank Account' : 'Cash in Hand');

      return `
        <TALLYMESSAGE xmlns:UDF="TallyUDF">
            <VOUCHER VCHTYPE="${vchType}" ACTION="Create">
                <DATE>${tallyDate}</DATE>
                <GUID>${escapeXml(`SGPC-DB-${dbEntry.id}-${index}`)}</GUID>
                <NARRATION>${escapeXml(dbEntry.particulars)}</NARRATION>
                <VOUCHERTYPENAME>${vchType}</VOUCHERTYPENAME>
                <VOUCHERNUMBER>${escapeXml(dbEntry.voucherNo || dbEntry.voucherNumber)}</VOUCHERNUMBER>
                <PERSISTEDVIEW>Accounting Voucher View</PERSISTEDVIEW>
                <EFFECTIVEDATE>${tallyDate}</EFFECTIVEDATE>
                <ALLLEDGERENTRIES.LIST>
                    <LEDGERNAME>${escapeXml(exportedName(sourceHeadName))}</LEDGERNAME>
                    <ISDEEMEDPOSITIVE>${isReceipt ? 'No' : 'Yes'}</ISDEEMEDPOSITIVE>
                    <AMOUNT>${isReceipt ? amount : `-${amount}`}</AMOUNT>
                </ALLLEDGERENTRIES.LIST>
                <ALLLEDGERENTRIES.LIST>
                    <LEDGERNAME>${escapeXml(originalBankName)}</LEDGERNAME>
                    <ISDEEMEDPOSITIVE>${isReceipt ? 'Yes' : 'No'}</ISDEEMEDPOSITIVE>
                    <AMOUNT>${isReceipt ? `-${amount}` : amount}</AMOUNT>
                </ALLLEDGERENTRIES.LIST>
            </VOUCHER>
        </TALLYMESSAGE>`;
    }).join('\n');

    let bodyData = `${jvXmlList}\n${dayBookXmlList}`;
    if (exportScope === 'JV') bodyData = jvXmlList;
    if (exportScope === 'DAYBOOK') bodyData = dayBookXmlList;

    const institution = currentUserProfile?.branchName || 'SGPC Institutional Unit';
    const scopeLabel =
      exportScope === 'JV' ? 'Journal Vouchers' : exportScope === 'DAYBOOK' ? 'Day Book (Cash / Bank)' : 'All Vouchers';
    const recordSummary =
      exportScope === 'JV'
        ? `${filteredExportJVs.length} journal voucher(s)`
        : exportScope === 'DAYBOOK'
          ? `${filteredExportDayBook.length} day-book entry(ies)`
          : `${filteredExportJVs.length} journal voucher(s), ${filteredExportDayBook.length} day-book entry(ies)`;
    const generatedAt = new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

    return `<?xml version="1.0" encoding="UTF-8"?>
<!--
  SGPC Ledger — TallyPrime Interchange Export
  Institution : ${escapeXml(institution)}
  Scope       : ${scopeLabel}
  Period      : ${exportStartDate || 'Beginning'} to ${exportEndDate || 'Latest'}
  Records     : ${recordSummary}
  Generated   : ${generatedAt}
  Names       : ${exportLedgerNameMode === 'budget_head' ? 'Approved Budget head names (mapped only)' : 'Original Tally/source ledger names'}
  Prepared by : SGPC Ledger Accounting Engine v3.0
-->
<ENVELOPE>
    <HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER>
    <BODY>
        <IMPORTDATA>
            <REQUESTDESC>
                <REPORTNAME>Vouchers</REPORTNAME>
                <STATICVARIABLES>
                    <SVCURRENTCOMPANY>${escapeXml(currentUserProfile?.branchName || 'SGPC Institutional Unit')}</SVCURRENTCOMPANY>
                </STATICVARIABLES>
            </REQUESTDESC>
            <REQUESTDATA>
${bodyData}
            </REQUESTDATA>
        </IMPORTDATA>
    </BODY>
</ENVELOPE>`;
  }, [filteredExportJVs, filteredExportDayBook, exportScope, currentUserProfile, exportLedgerNameMode, exportNameProjection]);

  const exportScopeCounts = useMemo(() => {
    const journals = exportScope === 'DAYBOOK' ? 0 : filteredExportJVs.length;
    const dayBook = exportScope === 'JV' ? 0 : filteredExportDayBook.length;
    return { journals, dayBook, total: journals + dayBook };
  }, [filteredExportJVs, filteredExportDayBook, exportScope]);

  const exportFileName = useMemo(() => {
    const scopeLabel = exportScope === 'JV' ? 'JournalVouchers' : exportScope === 'DAYBOOK' ? 'DayBook' : 'AllVouchers';
    const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
    const naming = exportLedgerNameMode === 'budget_head' ? 'ApprovedBudgetHeads' : 'OriginalTallyNames';
    return `SGPC_Ledger_Tally_Export_${scopeLabel}_${naming}_${exportStartDate || 'Start'}_${exportEndDate || 'End'}_${stamp}.xml`;
  }, [exportScope, exportStartDate, exportEndDate, exportLedgerNameMode]);

  const handleDownloadExportXml = () => {
    if (exportLedgerNameMode === 'budget_head' && (
      exportMappingStatus !== 'ready' ||
      !exportDatesShareYear ||
      exportNameProjection.approvedHeads === 0 ||
      exportNameProjection.mappedNames === 0 ||
      exportNameProjection.conflicts.length > 0
    )) {
      toast({
        variant: 'destructive',
        title: 'Approved Budget Mapping Required',
        description: exportMappingError ||
          'Cannot export renamed ledgers until the approved branch Budget and centrally approved, conflict-free Tally mappings are available for this financial year.',
      });
      return;
    }
    if (!exportStartDate || !exportEndDate) {
      toast({ variant: 'destructive', title: 'Period required', description: 'Select both a From and To date for the export.' });
      return;
    }
    if (exportStartDate > exportEndDate) {
      toast({ variant: 'destructive', title: 'Invalid period', description: 'The From date is later than the To date.' });
      return;
    }
    if (exportScopeCounts.total === 0) {
      toast({
        variant: 'destructive',
        title: 'Nothing to export',
        description: 'No vouchers or day-book entries match the selected scope and period.',
      });
      return;
    }

    const blob = new Blob([exportTallyXml], { type: 'application/xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = exportFileName;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);

    toast({
      title: 'Tally interchange file exported',
      description: `${exportFileName} — ${exportScopeCounts.journals} journal voucher(s), ${exportScopeCounts.dayBook} day-book entry(ies).`,
    });
  };

  return (
    <div className="space-y-6 text-slate-900 pb-20 animate-in fade-in duration-500">
      {/* HEADER SECTION */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-2xl bg-amber-500/20 text-amber-600 flex items-center justify-center font-black shadow-inner text-2xl border border-amber-500/30">
              ੴ
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-2xl md:text-3xl font-black uppercase tracking-tight text-slate-900">
                  Tally Import Centre
                </h1>
                <Badge className="bg-orange-600 text-white font-mono text-[10px] uppercase px-2.5 py-0.5 shadow-sm">
                  Accounting Engine v3.0
                </Badge>
                <Badge variant="outline" className="border-emerald-500 text-emerald-700 bg-emerald-50/50 font-bold text-[10px]">
                  Zero Balance Variance Loss
                </Badge>
              </div>
              <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1">
                ਟੈਲੀ ਇੰਪੋਰਟ ਸੈਂਟਰ • End-to-End Extraction, Ledger Mapping, Reconciliation & Audit-Safe Rollback
              </p>
            </div>
          </div>
        </div>

        {/* Global Quick Action Buttons */}
        <div className="flex items-center gap-2 flex-wrap">
          <Button
            onClick={() => {
              downloadTallyImportTemplate('DAYBOOK');
              toast({ title: 'Template Downloaded', description: 'DayBook Excel template ready for entry.' });
            }}
            variant="outline"
            size="sm"
            className="h-9 px-3 rounded-xl font-bold text-xs uppercase border-slate-300 shadow-sm"
          >
            <Download className="h-3.5 w-3.5 mr-1.5 text-orange-600" />
            DayBook Template
          </Button>

          {importStep > 1 && (
            <Button
              onClick={handleResetWorkflow}
              variant="ghost"
              size="sm"
              className="h-9 px-3 rounded-xl font-bold text-xs text-rose-600 hover:bg-rose-50"
            >
              <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
              Reset Workflow
            </Button>
          )}
        </div>
      </div>

      {/* TOP-LEVEL NAVIGATION TABS */}
      <Tabs value={activeTab} onValueChange={(v: any) => setActiveTab(v)} className="space-y-6">
        <TabsList className="bg-slate-100 p-1.5 rounded-2xl border border-slate-200/80 flex flex-wrap gap-1">
          {/* 1. Tally Import Centre */}
          <TabsTrigger
            value="import"
            className="rounded-xl font-black text-xs uppercase px-5 py-2.5 data-[state=active]:bg-white data-[state=active]:text-orange-600 data-[state=active]:shadow-sm"
          >
            <UploadCloud className="h-4 w-4 mr-2" />
            Tally Import
          </TabsTrigger>
          {/* 3. Import History & Rollback */}
          <TabsTrigger
            value="history"
            className="rounded-xl font-black text-xs uppercase px-5 py-2.5 data-[state=active]:bg-white data-[state=active]:text-orange-600 data-[state=active]:shadow-sm"
          >
            <History className="h-4 w-4 mr-2" />
            Import History & Rollback ({importBatches.length})
          </TabsTrigger>
          {/* 4. Smart Mapping & COA Generator */}
          <TabsTrigger
            value="coa_generator"
            className="rounded-xl font-black text-xs uppercase px-5 py-2.5 data-[state=active]:bg-white data-[state=active]:text-orange-600 data-[state=active]:shadow-sm"
          >
            <Sparkles className="h-4 w-4 mr-2 text-amber-500" />
            Punjabi Mapping & COA Generator
          </TabsTrigger>
          {/* 5. Export SGPC to Tally XML */}
          <TabsTrigger
            value="export"
            className="rounded-xl font-black text-xs uppercase px-5 py-2.5 data-[state=active]:bg-white data-[state=active]:text-orange-600 data-[state=active]:shadow-sm"
          >
            <FileCode className="h-4 w-4 mr-2" />
            Export SGPC to Tally XML
          </TabsTrigger>
          {/* 6. Step-by-Step Migration Guide */}
          <TabsTrigger
            value="guide"
            className="rounded-xl font-black text-xs uppercase px-5 py-2.5 data-[state=active]:bg-white data-[state=active]:text-orange-600 data-[state=active]:shadow-sm"
          >
            <BookOpen className="h-4 w-4 mr-2" />
            Step-by-Step Migration Guide
          </TabsTrigger>
          {/* 7. Templates & Tally Export Guide */}
          <TabsTrigger
            value="templates"
            className="rounded-xl font-black text-xs uppercase px-5 py-2.5 data-[state=active]:bg-white data-[state=active]:text-orange-600 data-[state=active]:shadow-sm"
          >
            <HelpCircle className="h-4 w-4 mr-2" />
            Templates & Tally Export Guide
          </TabsTrigger>
        </TabsList>

        {/* =========================================================================
            TAB 1: GUIDED TALLY IMPORT CENTRE WORKFLOW
           ========================================================================= */}
        <TabsContent value="import" className="space-y-6 m-0">
          {/* STEPPER PROGRESS BAR */}
          <div className="bg-white p-4 rounded-3xl border border-slate-200 shadow-sm">
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
              {[
                { step: 1, title: 'Choose export', desc: 'Masters or transactions' },
                { step: 2, title: 'Preview & Extract', desc: 'Vouchers & Master Heads' },
                { step: 3, title: 'Ledger Mapping', desc: 'Chart of Accounts linkage' },
                { step: 4, title: 'Validation & BRS', desc: 'Debit/Credit & duplicates' },
                { step: 5, title: 'Commit & Post', desc: 'Atomic General Ledger post' },
              ].map(s => {
                const isActive = importStep === s.step;
                const isPassed = importStep > s.step;
                return (
                  <div
                    key={s.step}
                    className={`p-3 rounded-2xl border transition-all ${isActive
                      ? 'bg-orange-50/80 border-orange-500 shadow-sm ring-1 ring-orange-400'
                      : isPassed
                        ? 'bg-emerald-50/50 border-emerald-300 text-emerald-950'
                        : 'bg-slate-50 border-slate-200 text-slate-400 opacity-70'
                      }`}
                  >
                    <div className="flex items-center gap-2">
                      <div
                        className={`h-6 w-6 rounded-full flex items-center justify-center font-bold text-xs ${isActive
                          ? 'bg-orange-600 text-white'
                          : isPassed
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-200 text-slate-600'
                          }`}
                      >
                        {isPassed ? <Check className="h-3.5 w-3.5" /> : s.step}
                      </div>
                      <span className={`text-xs font-black uppercase tracking-tight ${isActive ? 'text-orange-950' : ''}`}>
                        {s.title}
                      </span>
                    </div>
                    <p className="text-[10px] text-muted-foreground mt-1 truncate pl-8">{s.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* -------------------------------------------------------------
              STAGE 1: FILE UPLOAD & HONEST FORMAT DETECTION
             ------------------------------------------------------------- */}
          {importStep === 1 && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Left Column: Upload Dropzone & Controls */}
              <div className="lg:col-span-2 space-y-6">
                <Card className="rounded-3xl border-slate-200 shadow-sm overflow-hidden">
                  <CardHeader className="p-5 pb-3 border-b bg-slate-50">
                    <CardTitle className="text-base font-black uppercase text-slate-900 flex items-center gap-2">
                      <UploadCloud className="h-5 w-5 text-orange-600" />
                      Import from Tally
                    </CardTitle>
                    <CardDescription className="text-xs font-medium">
                      Choose a master or transaction export to review before posting.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="p-6 space-y-6">
                    <div className="grid gap-3 sm:grid-cols-2">
                      {(['masters', 'transactions'] as const).map(source => (
                        <label
                          key={source}
                          onDragOver={event => { event.preventDefault(); setDragOver(source); }}
                          onDragLeave={() => setDragOver(null)}
                          onDrop={event => handleDrop(event, source)}
                          className={`relative flex flex-col gap-2 rounded-2xl border-2 border-dashed p-5 focus-within:ring-2 focus-within:ring-orange-500 ${dragOver === source ? 'border-orange-500 bg-orange-50' : 'border-slate-300 hover:border-orange-400'}`}
                        >
                          {source === 'masters' ? <Layers className="h-6 w-6 text-orange-600" /> : <FileSpreadsheet className="h-6 w-6 text-orange-600" />}
                          <span className="font-bold text-slate-900">{source === 'masters' ? 'Import Masters' : 'Import Transactions'}</span>
                          <span className="text-xs text-slate-600">{source === 'masters' ? 'Ledger accounts and opening balances' : 'Vouchers and Day Book entries'}</span>
                          <input
                            type="file"
                            aria-label={source === 'masters' ? 'Import Masters' : 'Import Transactions'}
                            accept={exportFormats}
                            disabled={isAnalyzingFile}
                            className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-wait"
                            onChange={event => {
                              const file = event.currentTarget.files?.[0];
                              event.currentTarget.value = '';
                              if (file) void handleProcessFile(file, source);
                            }}
                          />
                        </label>
                      ))}
                    </div>
                    <p className="text-xs text-muted-foreground" role="status">
                      {isAnalyzingFile ? `Reading ${currentFile?.name}…` : analysisResult && currentFile ? currentFile.name : 'Choose or drop an XML, XLSX, XLS, or CSV export.'}
                    </p>
                    <details className="text-xs text-slate-600">
                      <summary className="cursor-pointer font-medium">Combined exports and backup files</summary>
                      <input
                        type="file"
                        aria-label="Choose combined export or backup"
                        accept={`${exportFormats},.zip`}
                        disabled={isAnalyzingFile}
                        className="mt-3 block max-w-full"
                        onChange={event => {
                          const file = event.currentTarget.files?.[0];
                          event.currentTarget.value = '';
                          if (file) void handleProcessFile(file, 'combined');
                        }}
                      />
                    </details>

                    {/* CONFIGURATION SELECTORS */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 pt-2">
                      <div className="space-y-1.5">
                        <Label className="text-[10px] font-black uppercase text-slate-600 tracking-wider">Target Modules</Label>
                        <Select
                          disabled={importSource === 'masters'}
                          value={importSource === 'masters' ? 'CHART_OF_ACCOUNTS' : selectedTargetModules[0] || 'ALL_MODULES'}
                          onValueChange={(v: any) => setSelectedTargetModules([v])}
                        >
                          <SelectTrigger className="h-10 rounded-xl font-bold text-xs bg-orange-50/50 border-orange-200 text-orange-950">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="ALL_MODULES">🌐 All Modules (Day Book, Cash, JV, Masters, Fixed Assets)</SelectItem>
                            <SelectItem value="DAY_BOOK">📗 Day Book & Cash Book Register</SelectItem>
                            <SelectItem value="CASH_BOOK">💵 Cash Book Only</SelectItem>
                            <SelectItem value="JOURNAL_VOUCHERS">⚖️ Journal Vouchers (Double Entry)</SelectItem>
                            <SelectItem value="CHART_OF_ACCOUNTS">🏛️ Chart of Accounts Masters</SelectItem>
                            <SelectItem value="FIXED_ASSETS">🏢 Fixed Assets & Inventory Registry</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-[10px] font-black uppercase text-slate-600 tracking-wider">Target Branch</Label>
                        <Input
                          value={targetBranch}
                          onChange={e => setTargetBranch(e.target.value)}
                          placeholder="Main Campus"
                          className="h-10 rounded-xl font-bold text-xs"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-[10px] font-black uppercase text-slate-600 tracking-wider">Accounting Financial Year</Label>
                        <Select value={selectedFinancialYear} onValueChange={setSelectedFinancialYear}>
                          <SelectTrigger className="h-10 rounded-xl font-bold text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {financialYearOptions.map(fy => (
                              <SelectItem key={fy.value} value={fy.value}>{fy.label}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      {importSource === 'combined' && <div className="space-y-1.5">
                        <Label className="text-[10px] font-black uppercase text-slate-600 tracking-wider">Import Mode</Label>
                        <Select value={importMode} onValueChange={(v: any) => setImportMode(v)}>
                          <SelectTrigger className="h-10 rounded-xl font-bold text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="HISTORICAL_TRANSACTIONS">Historical Transactions & Vouchers</SelectItem>
                            <SelectItem value="OPENING_BALANCES_ONLY">Opening Balances Only</SelectItem>
                            <SelectItem value="BOTH">Both (Opening Balances + Vouchers)</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>}
                    </div>
                  </CardContent>
                </Card>

                {/* DETECTION RESULT DISPLAY */}
                {analysisResult && (
                  <div className="animate-in fade-in slide-in-from-bottom-2 duration-300">
                    {/* SCENARIO A: PROPRIETARY TALLY BINARY BACKUP (010000.zip) */}
                    {analysisResult.format === 'TALLY_PROPRIETARY_BACKUP' && analysisResult.binaryMetadata && (
                      <Card className="rounded-3xl border-amber-400 bg-gradient-to-br from-amber-50/90 via-white to-orange-50/50 shadow-md overflow-hidden">
                        <div className="p-6 space-y-6">
                          {/* Alert Header */}
                          <div className="flex items-start gap-4">
                            <div className="h-12 w-12 rounded-2xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-md">
                              <FolderArchive className="h-6 w-6" />
                            </div>
                            <div className="space-y-1 flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <h3 className="text-lg font-black uppercase tracking-tight text-amber-950">
                                  Tally Company Backup Detected
                                </h3>
                                <Badge className="bg-amber-600 text-white font-mono text-[9px] uppercase">
                                  Backup format
                                </Badge>
                              </div>
                              <p className="text-xs font-semibold text-amber-900 leading-relaxed">
                                {analysisResult.summary}
                              </p>
                            </div>
                          </div>

                          {/* Extracted Authentic Metadata Grid */}
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-4 rounded-2xl bg-white border border-amber-200/80 shadow-sm text-xs">
                            <div>
                              <p className="text-[10px] font-black uppercase text-muted-foreground">Detected Backup Type</p>
                              <p className="font-black text-slate-900 mt-0.5 truncate" title={analysisResult.binaryMetadata.companyName}>
                                {analysisResult.binaryMetadata.companyName}
                              </p>
                            </div>
                            <div>
                              <p className="text-[10px] font-black uppercase text-muted-foreground">Tally Company Code</p>
                              <p className="font-black text-slate-900 mt-0.5 font-mono">
                                #{analysisResult.binaryMetadata.companyNumber}
                              </p>
                            </div>
                            <div>
                              <p className="text-[10px] font-black uppercase text-muted-foreground">Contact details</p>
                              <p className="font-black text-slate-900 mt-0.5">
                                Not available in backup metadata
                              </p>
                            </div>
                            <div>
                              <p className="text-[10px] font-black uppercase text-muted-foreground">Phone Number</p>
                              <p className="font-black text-slate-900 mt-0.5 font-mono">
                                Not available in backup metadata
                              </p>
                            </div>
                            <div>
                              <p className="text-[10px] font-black uppercase text-muted-foreground">Registered Email</p>
                              <p className="font-black text-slate-900 mt-0.5 font-mono truncate" title={analysisResult.binaryMetadata.email}>
                                Not available in backup metadata
                              </p>
                            </div>
                            <div>
                              <p className="text-[10px] font-black uppercase text-muted-foreground">Database Files</p>
                              <p className="font-black text-slate-900 mt-0.5 font-mono">
                                {analysisResult.binaryMetadata.fileCount} files ({(analysisResult.binaryMetadata.totalSizeBytes / (1024 * 1024)).toFixed(2)} MB)
                              </p>
                            </div>
                          </div>

                          {/* Technical Honesty Note */}
                          <div className="p-4 rounded-2xl bg-amber-100/70 border border-amber-300 text-amber-950 text-xs space-y-2">
                            <div className="flex items-center gap-2 font-black uppercase tracking-wider text-[11px] text-amber-900">
                              <ShieldCheck className="h-4 w-4 text-amber-800" />
                              Honest Financial Integrity Notice
                            </div>
                            <p className="leading-relaxed">
                              {analysisResult.binaryMetadata.explanation}
                            </p>
                            <p className="font-semibold text-amber-900">
                              SGPC Ledger enforces strict zero-loss balance integrity and will not guess or corrupt your records by pretending to decode compiled binary tables directly. Choose one of the 2 validated pathways below:
                            </p>
                          </div>

                          {/* 3 Actionable Pathways */}
                          <div className="space-y-3">
                            <h4 className="text-xs font-black uppercase tracking-wider text-slate-700">
                              Recommended Conversion Pathways:
                            </h4>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              {/* Option 1: 2-Minute XML Export */}
                              <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-3 flex flex-col justify-between">
                                <div>
                                  <div className="flex items-center gap-2 text-xs font-black text-blue-600">
                                    <FileCode className="h-4 w-4" /> Option 1: XML Export
                                  </div>
                                  <p className="text-[11px] text-slate-600 mt-1.5 leading-relaxed">
                                    In Tally, press <strong>Alt + E &rarr; Transactions / Masters &rarr; XML</strong> and drop the generated XML file here.
                                  </p>
                                </div>
                                <Button
                                  onClick={() => setActiveTab('templates')}
                                  variant="outline"
                                  className="w-full h-9 rounded-xl font-black text-xs uppercase border-blue-300 text-blue-700 hover:bg-blue-50"
                                >
                                  <BookOpen className="h-3.5 w-3.5 mr-1.5" />
                                  View Shortcut Guide
                                </Button>
                              </div>

                              {/* Option 2: Excel Migration Template */}
                              <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-3 flex flex-col justify-between">
                                <div>
                                  <div className="flex items-center gap-2 text-xs font-black text-emerald-600">
                                    <FileSpreadsheet className="h-4 w-4" /> Option 2: Spreadsheet
                                  </div>
                                  <p className="text-[11px] text-slate-600 mt-1.5 leading-relaxed">
                                    Download our pre-structured Excel template, copy your DayBook records, and drop the spreadsheet here.
                                  </p>
                                </div>
                                <Button
                                  onClick={() => downloadTallyImportTemplate('DAYBOOK')}
                                  variant="outline"
                                  className="w-full h-9 rounded-xl font-black text-xs uppercase border-emerald-300 text-emerald-700 hover:bg-emerald-50"
                                >
                                  <Download className="h-3.5 w-3.5 mr-1.5" />
                                  Download Template
                                </Button>
                              </div>
                            </div>
                          </div>
                        </div>
                      </Card>
                    )}

                    {/* SCENARIO B: SUPPORTED FORMAT (XML / EXCEL / CSV) */}
                    {analysisResult.canDirectImport && (
                      <Card className="rounded-3xl border-emerald-300 bg-emerald-50/60 shadow-sm overflow-hidden p-6 space-y-4">
                        <div className="flex items-center justify-between flex-wrap gap-3">
                          <div className="flex items-center gap-3">
                            <div className="h-10 w-10 rounded-2xl bg-emerald-600 text-white flex items-center justify-center font-bold">
                              <CheckCircle2 className="h-5 w-5" />
                            </div>
                            <div>
                              <h4 className="font-black text-sm uppercase text-emerald-950">
                                {analysisResult.title}
                              </h4>
                              <p className="text-xs text-emerald-800 font-medium">
                                {analysisResult.summary}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            {rawVouchers.length === 0 && rawLedgers.length > 0 ? (
                              <Badge className="bg-blue-600 text-white font-mono text-xs">
                                📦 Master Heads & Balances Mode
                              </Badge>
                            ) : (
                              <Badge className="bg-emerald-600 text-white font-mono text-xs">
                                Format Ready for Extraction
                              </Badge>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 rounded-2xl bg-white border border-emerald-200 text-xs">
                          <div>
                            <span className="text-[10px] font-black uppercase text-muted-foreground">Source Company:</span>
                            <p className="font-bold text-slate-900 mt-0.5">{companyName}</p>
                          </div>
                          <div>
                            <span className="text-[10px] font-black uppercase text-muted-foreground">Vouchers Found:</span>
                            <p className="font-mono font-black text-slate-900 mt-0.5">{rawVouchers.length} Records</p>
                          </div>
                          <div>
                            <span className="text-[10px] font-black uppercase text-muted-foreground">Master Heads:</span>
                            <p className="font-mono font-black text-blue-700 mt-0.5">{rawLedgers.length} Heads</p>
                          </div>
                          <div>
                            <span className="text-[10px] font-black uppercase text-muted-foreground">Accounting FY:</span>
                            <p className="font-bold text-orange-600 mt-0.5">
                              {selectedFinancialYear === 'ALL' ? '✨ All Financial Years' : `FY ${selectedFinancialYear}`}
                            </p>
                          </div>
                        </div>

                        {rawVouchers.length === 0 && rawLedgers.length === 0 && (
                          <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 text-xs text-amber-950 space-y-2.5">
                            <div className="flex items-center gap-2 font-black text-amber-900 text-sm">
                              <AlertCircle className="h-5 w-5 text-amber-600 shrink-0" />
                              <span>Company Header Verified ({companyName}), but 0 Transactions and 0 Ledger Heads Found</span>
                            </div>
                            <p className="text-slate-700 leading-relaxed text-xs">
                              The XML payload contains official company tags but no voucher rows or ledger accounts. To export full accounting data from Tally:
                            </p>
                            <ul className="list-disc list-inside space-y-1.5 text-slate-800 font-medium pl-1 text-[11px]">
                              <li><strong>For Vouchers & Day Book:</strong> In TallyPrime, go to <em>Display More Reports → Day Book</em>, press <em>Alt+F2</em> to cover the full accounting year, then press <em>Ctrl+E (Export) → XML (Data Interchange)</em>.</li>
                              <li><strong>For Masters & Chart of Accounts:</strong> In Tally, press <em>Alt+E → Masters → Ledgers</em>, or go to <em>Chart of Accounts → Ledgers → Alt+E</em>.</li>
                              <li><strong>Ensure Voucher Type:</strong> In Tally Export Configuration, verify that <em>Type of Vouchers</em> is set to <em>All Vouchers</em>.</li>
                            </ul>
                          </div>
                        )}

                        {rawVouchers.length === 0 && rawLedgers.length > 0 && (
                          <div className="space-y-2">
                            <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900 flex items-start justify-between gap-3">
                              <span className="font-semibold">
                                📦 Master Data file detected ({rawLedgers.length} ledger heads). Opening balances (Total: Rs. {rawLedgers.reduce((s, l) => s + (l.openingBalance || 0), 0).toLocaleString('en-IN')}) will be imported into Chart of Accounts.
                              </span>
                            </div>
                            {importMode === 'HISTORICAL_TRANSACTIONS' && (
                              <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-900 flex items-center justify-between gap-3">
                                <span className="font-semibold">⚠️ Mode Mismatch: &quot;Historical Transactions&quot; mode requires voucher data, but your file has 0 vouchers.</span>
                                <button
                                  onClick={() => setImportMode('OPENING_BALANCES_ONLY')}
                                  className="shrink-0 px-3 py-1.5 rounded-lg bg-amber-600 text-white font-bold text-[10px] uppercase hover:bg-amber-500 transition-colors"
                                >
                                  Auto-Fix Mode
                                </button>
                              </div>
                            )}
                          </div>
                        )}

                        <div className="flex justify-end pt-2">
                          <Button
                            onClick={handleProceedToPreview}
                            disabled={rawVouchers.length === 0 && rawLedgers.length === 0}
                            className="h-11 px-6 rounded-2xl font-black text-xs uppercase tracking-wider bg-orange-600 hover:bg-orange-500 text-white shadow-md disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {rawVouchers.length === 0 && rawLedgers.length === 0
                              ? '0 Records Found in File'
                              : rawVouchers.length === 0 && rawLedgers.length > 0
                                ? `Proceed to Master Heads Preview (${rawLedgers.length} Heads)`
                                : 'Proceed to Data Preview'}
                            <ArrowRight className="h-4 w-4 ml-2" />
                          </Button>
                        </div>
                      </Card>
                    )}

                    {/* SCENARIO C: CORRUPT OR UNSUPPORTED */}
                    {analysisResult.format === 'UNSUPPORTED_OR_CORRUPT' && (
                      <Card className="rounded-3xl border-rose-300 bg-rose-50/70 p-6 space-y-3">
                        <div className="flex items-center gap-3">
                          <AlertCircle className="h-6 w-6 text-rose-600 shrink-0" />
                          <div>
                            <h4 className="font-black text-sm uppercase text-rose-950">{analysisResult.title}</h4>
                            <p className="text-xs text-rose-800">{analysisResult.summary}</p>
                          </div>
                        </div>
                        {analysisResult.error && (
                          <p className="text-xs font-mono bg-white p-3 rounded-xl border border-rose-200 text-rose-900">
                            {analysisResult.error}
                          </p>
                        )}
                      </Card>
                    )}
                  </div>
                )}
              </div>

              {/* Right Column: Architectural Guidance & Specifications */}
              <div className="space-y-6">
                <Card className="rounded-3xl border-slate-200 shadow-sm p-6 space-y-4 bg-slate-50/50">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-5 w-5 text-orange-600" />
                    <h3 className="font-black text-sm uppercase text-slate-900 tracking-tight">
                      Accounting Safeguards
                    </h3>
                  </div>
                  <div className="space-y-3 text-xs text-slate-600 leading-relaxed">
                    <div className="p-3 rounded-2xl bg-white border border-slate-200 space-y-1">
                      <p className="font-black text-slate-800 uppercase text-[10px]">Strict Debit = Credit Rule</p>
                      <p className="text-[11px]">Unbalanced vouchers are never forcefully balanced. Mismatched records are quarantined for review.</p>
                    </div>
                    <div className="p-3 rounded-2xl bg-white border border-slate-200 space-y-1">
                      <p className="font-black text-slate-800 uppercase text-[10px]">Idempotent Batch Fingerprinting</p>
                      <p className="text-[11px]">Existing DayBook and JV voucher numbers for the same date are detected to prevent double-posting.</p>
                    </div>
                    <div className="p-3 rounded-2xl bg-white border border-slate-200 space-y-1">
                      <p className="font-black text-slate-800 uppercase text-[10px]">Audit-Safe Rollback</p>
                      <p className="text-[11px]">Every import batch is tracked with an immutable ID (`TBATCH-XXXX`). Any eligible batch can be reversed in 1-click without touching unrelated records.</p>
                    </div>
                  </div>
                </Card>

                <Card className="rounded-3xl border-slate-200 shadow-sm p-6 space-y-3">
                  <h4 className="font-black text-xs uppercase text-slate-700 tracking-wider flex items-center gap-2">
                    <Database className="h-4 w-4 text-slate-500" />
                    Supported Accounting Entities
                  </h4>
                  <ul className="text-xs space-y-2 text-slate-600 font-medium">
                    <li className="flex items-center gap-2">
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      Receipt, Payment, Contra & Journal Vouchers
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      Chart of Accounts (Assets, Liabilities, Income, Expenses)
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      Opening Balances (Dr / Cr Preserved)
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      Cash in Hand & Bank Ledger Classifications
                    </li>
                  </ul>
                </Card>
              </div>
            </div>
          )}

          {/* -------------------------------------------------------------
              STAGE 2: PREVIEW & EXTRACTION INSPECTION
             ------------------------------------------------------------- */}
          {importStep === 2 && (
            <div className="space-y-6 animate-in fade-in duration-300">
              {/* Summary Metrics */}
              {rawVouchers.length === 0 && rawLedgers.length > 0 ? (
                /* Master-Only Metric Cards */
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <Card className="rounded-3xl p-5 shadow-sm border-slate-200 bg-white">
                    <p className="text-[10px] font-black uppercase text-muted-foreground tracking-wider">Source Company</p>
                    <p className="text-base font-black text-slate-900 mt-1 truncate" title={companyName}>{companyName}</p>
                  </Card>
                  <Card className="rounded-3xl p-5 shadow-sm border-blue-200 bg-blue-50/40">
                    <p className="text-[10px] font-black uppercase text-blue-900 tracking-wider">Master Heads Extracted</p>
                    <p className="text-2xl font-black text-blue-800 mt-1 font-mono">{rawLedgers.length} Heads</p>
                  </Card>
                  <Card className="rounded-3xl p-5 shadow-sm border-emerald-200 bg-emerald-50/40">
                    <p className="text-[10px] font-black uppercase text-emerald-900 tracking-wider">Opening Dr Balances</p>
                    <p className="text-2xl font-black text-emerald-700 mt-1 font-mono">
                      ₹{rawLedgers.filter(l => (l.balanceType || l.openingBalanceType) === 'Dr').reduce((s, l) => s + (l.openingBalance || 0), 0).toLocaleString('en-IN')}
                    </p>
                  </Card>
                  <Card className="rounded-3xl p-5 shadow-sm border-slate-200 bg-white">
                    <p className="text-[10px] font-black uppercase text-muted-foreground tracking-wider">Opening Cr Balances</p>
                    <p className="text-2xl font-black text-slate-800 mt-1 font-mono">
                      ₹{rawLedgers.filter(l => (l.balanceType || l.openingBalanceType) === 'Cr').reduce((s, l) => s + (l.openingBalance || 0), 0).toLocaleString('en-IN')}
                    </p>
                  </Card>
                </div>
              ) : (
                /* Standard Vouchers Metric Cards */
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <Card className="rounded-3xl p-5 shadow-sm border-slate-200 bg-white">
                    <p className="text-[10px] font-black uppercase text-muted-foreground tracking-wider">Source Company</p>
                    <p className="text-base font-black text-slate-900 mt-1 truncate" title={companyName}>{companyName}</p>
                  </Card>
                  <Card className="rounded-3xl p-5 shadow-sm border-slate-200 bg-white">
                    <p className="text-[10px] font-black uppercase text-muted-foreground tracking-wider">Vouchers Extracted</p>
                    <p className="text-2xl font-black text-slate-900 mt-1 font-mono">{rawVouchers.length}</p>
                  </Card>
                  <Card className="rounded-3xl p-5 shadow-sm border-slate-200 bg-white">
                    <p className="text-[10px] font-black uppercase text-muted-foreground tracking-wider">Total Debit Volume</p>
                    <p className="text-2xl font-black text-emerald-700 mt-1 font-mono">
                      ₹{rawVouchers.reduce((s, v) => s + v.totalDebit, 0).toLocaleString('en-IN')}
                    </p>
                  </Card>
                  <Card className="rounded-3xl p-5 shadow-sm border-slate-200 bg-white">
                    <p className="text-[10px] font-black uppercase text-muted-foreground tracking-wider">Master Heads</p>
                    <p className="text-2xl font-black text-blue-700 mt-1 font-mono">{rawLedgers.length}</p>
                  </Card>
                </div>
              )}

              {/* Master Data Heads Table (When vouchers === 0) */}
              {rawVouchers.length === 0 && rawLedgers.length > 0 ? (
                <Card className="rounded-3xl border-slate-200 shadow-sm overflow-hidden">
                  <CardHeader className="p-5 pb-3 border-b bg-slate-50 flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <Layers className="h-5 w-5 text-blue-600" />
                        <CardTitle className="text-base font-black uppercase text-slate-900">
                          Extracted Master Heads & Opening Balances Registry
                        </CardTitle>
                      </div>
                      <CardDescription className="text-xs font-medium">
                        Review Chart of Accounts heads and initial ledger balances parsed from your Tally master archive.
                      </CardDescription>
                    </div>

                    <div className="relative w-64">
                      <Search className="h-3.5 w-3.5 absolute left-3 top-3 text-muted-foreground" />
                      <Input
                        value={ledgerSearch}
                        onChange={e => setLedgerSearch(e.target.value)}
                        placeholder="Search master head..."
                        className="h-9 pl-8 rounded-xl font-bold text-xs"
                      />
                    </div>
                  </CardHeader>
                  <CardContent className="p-0">
                    <div className="max-h-[420px] overflow-y-auto">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead className="bg-slate-100/70 sticky top-0 border-b text-[10px] font-black uppercase tracking-wider text-slate-600">
                          <tr>
                            <th className="p-3 pl-5">Tally Ledger Name</th>
                            <th className="p-3">Parent / Group</th>
                            <th className="p-3">SGPC Proposed Category</th>
                            <th className="p-3 text-right">Opening Balance</th>
                            <th className="p-3 text-center pr-5">Balance Type</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-medium">
                          {rawLedgers
                            .filter(l => !ledgerSearch || l.tallyName.toLowerCase().includes(ledgerSearch.toLowerCase()) || (l.tallyGroup || '').toLowerCase().includes(ledgerSearch.toLowerCase()))
                            .map((l, i) => (
                              <tr key={l.id || i} className="hover:bg-slate-50/80 transition-colors">
                                <td className="p-3 pl-5 font-bold text-slate-900">{l.tallyName}</td>
                                <td className="p-3 font-mono text-[11px] text-slate-600">{l.tallyGroup || 'Primary'}</td>
                                <td className="p-3">
                                  <Badge variant="outline" className="font-bold text-[10px] uppercase">
                                    {l.proposedClassification || 'General Ledger'}
                                  </Badge>
                                </td>
                                <td className="p-3 text-right font-mono font-bold text-slate-900">
                                  {l.openingBalance > 0 ? `₹${l.openingBalance.toLocaleString('en-IN')}` : '₹0'}
                                </td>
                                <td className="p-3 text-center pr-5">
                                  {l.openingBalance > 0 ? (
                                    <Badge className={l.balanceType === 'Dr' || l.openingBalanceType === 'Dr' ? 'bg-emerald-100 text-emerald-800 border-emerald-300 font-mono text-[9px]' : 'bg-slate-100 text-slate-800 border-slate-300 font-mono text-[9px]'}>
                                      {l.balanceType || l.openingBalanceType || 'Dr'}
                                    </Badge>
                                  ) : (
                                    <span className="text-slate-400 text-[10px] font-mono">—</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  </CardContent>
                </Card>
              ) : (
                /* Table of Extracted Vouchers */
                <Card className="rounded-3xl border-slate-200 shadow-sm overflow-hidden">
                  <CardHeader className="p-5 pb-3 border-b bg-slate-50 space-y-3">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                      <div>
                        <CardTitle className="text-base font-black uppercase text-slate-900">
                          Extracted Voucher Registry
                        </CardTitle>
                        <CardDescription className="text-xs font-medium">
                          Review parsed transactions across all financial years before establishing Chart of Accounts mappings.
                        </CardDescription>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        <div className="relative w-48">
                          <Search className="h-3.5 w-3.5 absolute left-3 top-3 text-muted-foreground" />
                          <Input
                            value={voucherSearch}
                            onChange={e => setVoucherSearch(e.target.value)}
                            placeholder="Search voucher..."
                            className="h-9 pl-8 rounded-xl font-bold text-xs"
                          />
                        </div>
                        <Select value={voucherTypeFilter} onValueChange={setVoucherTypeFilter}>
                          <SelectTrigger className="h-9 w-32 rounded-xl font-bold text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="ALL">All Types</SelectItem>
                            <SelectItem value="Receipt">Receipts</SelectItem>
                            <SelectItem value="Payment">Payments</SelectItem>
                            <SelectItem value="Contra">Contras</SelectItem>
                            <SelectItem value="Journal">Journals</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    {/* Multi-Year Quick Filter Pills */}
                    {detectedYearsInRaw.length > 0 && (
                      <div className="flex items-center gap-1.5 overflow-x-auto pt-1 pb-1">
                        <span className="text-[10px] font-black uppercase text-slate-500 mr-1 flex items-center gap-1 shrink-0">
                          <Calendar className="h-3 w-3" /> Financial Year:
                        </span>
                        <button
                          type="button"
                          onClick={() => setActiveYearTab('ALL')}
                          className={`px-3 py-1 rounded-xl text-xs font-bold transition-all shrink-0 ${activeYearTab === 'ALL'
                            ? 'bg-orange-600 text-white shadow-sm'
                            : 'bg-white border border-slate-200 hover:bg-slate-100 text-slate-700'
                            }`}
                        >
                          All Years ({rawVouchers.length})
                        </button>
                        {detectedYearsInRaw.map(fy => {
                          const count = rawVouchers.filter(v => (v.financialYear || getFinancialYear(v.date)) === fy).length;
                          return (
                            <button
                              key={fy}
                              type="button"
                              onClick={() => setActiveYearTab(fy)}
                              className={`px-3 py-1 rounded-xl text-xs font-bold transition-all shrink-0 ${activeYearTab === fy
                                ? 'bg-orange-600 text-white shadow-sm'
                                : 'bg-white border border-slate-200 hover:bg-slate-100 text-slate-700'
                                }`}
                            >
                              FY {fy} ({count})
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </CardHeader>
                  <CardContent className="p-0">
                    <div className="max-h-[420px] overflow-y-auto">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead className="bg-slate-100/70 sticky top-0 border-b text-[10px] font-black uppercase tracking-wider text-slate-600">
                          <tr>
                            <th className="p-3 pl-5">Date</th>
                            <th className="p-3">FY</th>
                            <th className="p-3">Vch No</th>
                            <th className="p-3">Type</th>
                            <th className="p-3">Narration / Particulars</th>
                            <th className="p-3 text-right">Debit (₹)</th>
                            <th className="p-3 text-right">Credit (₹)</th>
                            <th className="p-3 text-center pr-5">Balance Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-medium">
                          {rawVouchers
                            .filter(v => {
                              const vFy = v.financialYear || getFinancialYear(v.date);
                              if (activeYearTab !== 'ALL' && vFy !== activeYearTab) return false;
                              if (voucherTypeFilter !== 'ALL' && v.voucherType.toLowerCase() !== voucherTypeFilter.toLowerCase()) return false;
                              if (voucherSearch) {
                                const q = voucherSearch.toLowerCase();
                                return v.voucherNumber.toLowerCase().includes(q) || v.narration.toLowerCase().includes(q);
                              }
                              return true;
                            })
                            .slice(0, 100)
                            .map((v, i) => (
                              <tr key={v.id || i} className="hover:bg-slate-50/80 transition-colors">
                                <td className="p-3 pl-5 font-mono text-[11px] text-slate-600">{v.date}</td>
                                <td className="p-3 font-mono text-[10px] text-orange-700 font-bold">
                                  {v.financialYear || getFinancialYear(v.date)}
                                </td>
                                <td className="p-3 font-mono font-bold text-slate-900">{v.voucherNumber}</td>
                                <td className="p-3">
                                  <Badge variant="outline" className="font-bold text-[10px] uppercase">
                                    {v.voucherType}
                                  </Badge>
                                </td>
                                <td className="p-3 max-w-xs truncate text-slate-700" title={v.narration}>
                                  {v.narration}
                                </td>
                                <td className="p-3 text-right font-mono font-bold text-emerald-700">
                                  ₹{v.totalDebit.toLocaleString('en-IN')}
                                </td>
                                <td className="p-3 text-right font-mono font-bold text-slate-800">
                                  ₹{v.totalCredit.toLocaleString('en-IN')}
                                </td>
                                <td className="p-3 text-center pr-5">
                                  {v.isBalanced ? (
                                    <Badge className="bg-emerald-100 text-emerald-800 border-emerald-300 font-mono text-[9px]">
                                      Balanced
                                    </Badge>
                                  ) : (
                                    <Badge className="bg-rose-100 text-rose-800 border-rose-300 font-mono text-[9px]">
                                      Mismatch ₹{v.variance}
                                    </Badge>
                                  )}
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Navigation Controls */}
              <div className="flex items-center justify-between pt-2">
                <Button
                  onClick={() => setImportStep(1)}
                  variant="outline"
                  className="h-11 px-5 rounded-2xl font-bold text-xs uppercase"
                >
                  <ArrowLeft className="h-4 w-4 mr-2" /> Back to Upload
                </Button>

                <Button
                  onClick={handleProceedToMapping}
                  className="h-11 px-6 rounded-2xl font-black text-xs uppercase tracking-wider bg-orange-600 hover:bg-orange-500 text-white shadow-md"
                >
                  Proceed to Ledger Mapping ({rawLedgers.length} Heads)
                  <ArrowRight className="h-4 w-4 ml-2" />
                </Button>
              </div>
            </div>
          )}

          {/* -------------------------------------------------------------
              STAGE 3: BASIC LEDGER MAPPING & SGPC BUDGET HEAD LINKING
             ------------------------------------------------------------- */}
          {importStep === 3 && (
            <div className="space-y-6 animate-in fade-in duration-300">
              {/* Header Guidance Banner */}
              <div className="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-orange-50 via-white to-amber-50 p-4 rounded-3xl border border-orange-200/70 shadow-xs">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-2xl bg-orange-600 text-white flex items-center justify-center font-black shadow-sm">
                    3
                  </div>
                  <div>
                    <h3 className="text-sm font-black uppercase tracking-tight text-slate-900 flex items-center gap-2">
                      <GitMerge className="h-4 w-4 text-orange-600" />
                      Step 3: Basic Ledger Mapping & Chart of Accounts Linker
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Direct 1:1 ledger mapping to SGPC Budget Heads. Import Excel/CSV, auto-map with 1-click, or adjust individual mappings before validation.
                    </p>
                  </div>
                </div>
                <Badge variant="outline" className="text-xs font-bold text-slate-700 py-1.5 px-3 bg-white border-slate-300">
                  {rawLedgers.length > 0 ? `${rawLedgers.length} Tally Ledgers Extracted` : `${existingAccounts.length} SGPC Master Heads`}
                </Badge>
              </div>

              {/* Step 3 Sub-View Selector Tabs */}
              <div className="flex items-center gap-2 p-1.5 bg-slate-100 rounded-2xl border border-slate-200">
                <button
                  type="button"
                  onClick={() => setStep3SubView('punjabi_smart_mapping')}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black uppercase transition-all ${
                    step3SubView === 'punjabi_smart_mapping'
                      ? 'bg-white text-orange-600 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                  Smart Punjabi Budget Mapping
                </button>
                <button
                  type="button"
                  onClick={() => setStep3SubView('coa_generator')}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black uppercase transition-all ${
                    step3SubView === 'coa_generator'
                      ? 'bg-white text-orange-600 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Layers className="h-3.5 w-3.5 text-indigo-500" />
                  COA Generator & Missing Ledgers
                </button>
                <button
                  type="button"
                  onClick={() => setStep3SubView('tally_identity')}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black uppercase transition-all ${
                    step3SubView === 'tally_identity'
                      ? 'bg-white text-orange-600 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <GitMerge className="h-3.5 w-3.5 text-slate-500" />
                  Detailed Tally Account Identity Linker
                </button>
              </div>

              {/* Sub-View Content */}
              {step3SubView === 'punjabi_smart_mapping' && (
                <div className="space-y-4">
                  <CoaGeneratorDesk />
                </div>
              )}

              {step3SubView === 'coa_generator' && (
                <div className="space-y-4">
                  <CoaGeneratorDesk />
                </div>
              )}

              {step3SubView === 'tally_identity' && (
                <div className="space-y-6">
                  <TallyAccountIdentityCentre
                    importedLedgers={
                      importedLedgers.length > 0
                        ? importedLedgers
                        : rawLedgers.map(l => ({ name: l.tallyName, group: l.tallyGroup || l.tallyParent }))
                    }
                    onMappingComplete={(mappings) => {
                      const idMap = new Map<string, TallyAccountMapping>();
                      mappings.forEach(m => {
                        if (m.tallyLedgerName && m.status !== 'rejected') {
                          const clean = m.tallyLedgerName.trim().toLowerCase();
                          idMap.set(clean, m);
                          idMap.set(clean.replace(/[^a-z0-9]/g, ''), m);
                        }
                      });

                      setMappedLedgers(prev => (prev.length > 0 ? prev : rawLedgers).map(l => {
                        const clean = l.tallyName.trim().toLowerCase();
                        const match = idMap.get(clean) || idMap.get(clean.replace(/[^a-z0-9]/g, ''));
                        if (match && match.erpAccountId) {
                          return {
                            ...l,
                            mappedAccountId: match.erpAccountId,
                            mappedAccountName: match.erpAccountName,
                            mappedAccountCode: match.erpAccountCode || l.mappedAccountCode,
                            confidence: Math.round((match.confidence || 1) * 100),
                            matchType: (match.matchType === 'exact' ? 'exact' : 'manual') as any,
                            isNewAccountProposed: false,
                          };
                        }
                        return l;
                      }));
                    }}
                  />
                </div>
              )}

              {/* Navigation Controls */}
              <div className="flex items-center justify-between pt-2">
                <Button
                  onClick={() => setImportStep(2)}
                  variant="outline"
                  className="h-11 px-5 rounded-2xl font-bold text-xs uppercase"
                >
                  <ArrowLeft className="h-4 w-4 mr-2" /> Back to Preview
                </Button>

                <Button
                  onClick={handleProceedToValidation}
                  className="h-11 px-6 rounded-2xl font-black text-xs uppercase tracking-wider bg-orange-600 hover:bg-orange-500 text-white shadow-md"
                >
                  Proceed to Validation & Reconciliation
                  <ArrowRight className="h-4 w-4 ml-2" />
                </Button>
              </div>
            </div>
          )}

          {/* -------------------------------------------------------------
              STAGE 4: VALIDATION & RECONCILIATION DASHBOARD
             ------------------------------------------------------------- */}
          {importStep === 4 && (
            <div className="space-y-6 animate-in fade-in duration-300">
              {/* MASTER-ONLY VALIDATION DASHBOARD */}
              {rawVouchers.length === 0 && mappedLedgers.length > 0 ? (
                <>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <Card className="rounded-3xl p-5 shadow-sm border-blue-300 bg-blue-50/50">
                      <div className="flex items-center justify-between">
                        <p className="text-[10px] font-black uppercase text-blue-800 tracking-wider">Total Master Heads</p>
                        <Layers className="h-4 w-4 text-blue-600" />
                      </div>
                      <p className="text-3xl font-black text-blue-950 mt-1 font-mono">{mappedLedgers.length}</p>
                      <p className="text-[10px] text-blue-700 font-semibold mt-1">Ready for Chart of Accounts</p>
                    </Card>

                    <Card className="rounded-3xl p-5 shadow-sm border-emerald-300 bg-emerald-50/50">
                      <div className="flex items-center justify-between">
                        <p className="text-[10px] font-black uppercase text-emerald-800 tracking-wider">Proposed New Heads</p>
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      </div>
                      <p className="text-3xl font-black text-emerald-950 mt-1 font-mono">
                        {mappedLedgers.filter(l => l.isNewAccountProposed).length}
                      </p>
                      <p className="text-[10px] text-emerald-700 font-semibold mt-1">Will be automatically created</p>
                    </Card>

                    <Card className="rounded-3xl p-5 shadow-sm border-amber-300 bg-amber-50/50">
                      <div className="flex items-center justify-between">
                        <p className="text-[10px] font-black uppercase text-amber-800 tracking-wider">Existing Heads Linked</p>
                        <ShieldCheck className="h-4 w-4 text-amber-600" />
                      </div>
                      <p className="text-3xl font-black text-amber-950 mt-1 font-mono">
                        {mappedLedgers.filter(l => l.mappedAccountId && !l.isNewAccountProposed).length}
                      </p>
                      <p className="text-[10px] text-amber-700 font-semibold mt-1">Mapped to SGPC Accounts</p>
                    </Card>

                    <Card className="rounded-3xl p-5 shadow-sm border-slate-300 bg-white">
                      <div className="flex items-center justify-between">
                        <p className="text-[10px] font-black uppercase text-slate-600 tracking-wider">Opening Balances Volume</p>
                        <PieChart className="h-4 w-4 text-slate-500" />
                      </div>
                      <p className="text-2xl font-black text-slate-900 mt-1 font-mono">
                        ₹{mappedLedgers.reduce((s, l) => s + (l.openingBalance || 0), 0).toLocaleString('en-IN')}
                      </p>
                      <p className="text-[10px] text-slate-500 font-semibold mt-1">Dr & Cr Balances Preserved</p>
                    </Card>
                  </div>

                  {/* Master Heads Review Table */}
                  <Card className="rounded-3xl border-slate-200 shadow-sm overflow-hidden">
                    <CardHeader className="p-4 bg-slate-50 border-b">
                      <CardTitle className="text-sm font-black uppercase text-slate-900">
                        Chart of Accounts Integration Review
                      </CardTitle>
                      <CardDescription className="text-xs font-medium">
                        Verify all Tally master heads and their opening balances before committing to your Chart of Accounts.
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="p-0">
                      <div className="max-h-[380px] overflow-y-auto">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead className="bg-slate-100/70 sticky top-0 border-b text-[10px] font-black uppercase tracking-wider text-slate-600">
                            <tr>
                              <th className="p-3 pl-5">Tally Ledger Name</th>
                              <th className="p-3">Parent Group</th>
                              <th className="p-3">Integration Action</th>
                              <th className="p-3">Assigned Head</th>
                              <th className="p-3 text-right pr-5">Opening Balance</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 font-medium">
                            {mappedLedgers.map((l, i) => (
                              <tr key={l.id || i} className="hover:bg-slate-50/80 transition-colors">
                                <td className="p-3 pl-5 font-bold text-slate-900">{l.tallyName}</td>
                                <td className="p-3 font-mono text-[11px] text-slate-600">{l.tallyGroup || 'Primary'}</td>
                                <td className="p-3">
                                  {l.isNewAccountProposed ? (
                                    <Badge className="bg-emerald-100 text-emerald-800 border-emerald-300 font-mono text-[9px]">
                                      + Auto-Create New Head
                                    </Badge>
                                  ) : (
                                    <Badge className="bg-blue-100 text-blue-800 border-blue-300 font-mono text-[9px]">
                                      Link to Existing
                                    </Badge>
                                  )}
                                </td>
                                <td className="p-3 font-semibold text-slate-800">
                                  {l.mappedAccountName || l.tallyName}
                                </td>
                                <td className="p-3 text-right pr-5 font-mono font-bold text-slate-900">
                                  {l.openingBalance > 0 ? (
                                    <span className={l.balanceType === 'Dr' || l.openingBalanceType === 'Dr' ? 'text-emerald-700' : 'text-slate-700'}>
                                      ₹{l.openingBalance.toLocaleString('en-IN')} {l.balanceType || l.openingBalanceType || 'Dr'}
                                    </span>
                                  ) : (
                                    <span className="text-slate-400">₹0</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </CardContent>
                  </Card>
                </>
              ) : (
                /* MULTI-YEAR TRANSACTION RECONCILIATION DASHBOARD */
                <>
                  {/* Top Stats Cards */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <Card className="rounded-3xl p-5 shadow-sm border-emerald-300 bg-emerald-50/50">
                      <div className="flex items-center justify-between">
                        <p className="text-[10px] font-black uppercase text-emerald-800 tracking-wider">Valid for Posting</p>
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      </div>
                      <p className="text-3xl font-black text-emerald-950 mt-1 font-mono">{validationStats.validCount}</p>
                      <p className="text-[10px] text-emerald-700 font-semibold mt-1">Balanced & mapped vouchers</p>
                    </Card>

                    <Card className="rounded-3xl p-5 shadow-sm border-rose-300 bg-rose-50/50">
                      <div className="flex items-center justify-between">
                        <p className="text-[10px] font-black uppercase text-rose-800 tracking-wider">Unbalanced Mismatches</p>
                        <AlertCircle className="h-4 w-4 text-rose-600" />
                      </div>
                      <p className="text-3xl font-black text-rose-950 mt-1 font-mono">{validationStats.unbalancedCount}</p>
                      <p className="text-[10px] text-rose-700 font-semibold mt-1">Debit &ne; Credit (Quarantined)</p>
                    </Card>

                    <Card className="rounded-3xl p-5 shadow-sm border-amber-300 bg-amber-50/50">
                      <div className="flex items-center justify-between">
                        <p className="text-[10px] font-black uppercase text-amber-800 tracking-wider">Duplicates Detected</p>
                        <AlertTriangle className="h-4 w-4 text-amber-600" />
                      </div>
                      <p className="text-3xl font-black text-amber-950 mt-1 font-mono">{validationStats.duplicateCount}</p>
                      <p className="text-[10px] text-amber-700 font-semibold mt-1">Already present in SGPC Books</p>
                    </Card>

                    <Card className="rounded-3xl p-5 shadow-sm border-slate-300 bg-white">
                      <div className="flex items-center justify-between">
                        <p className="text-[10px] font-black uppercase text-slate-600 tracking-wider">Trial Balance Diff</p>
                        <PieChart className="h-4 w-4 text-slate-500" />
                      </div>
                      <p className="text-3xl font-black text-slate-900 mt-1 font-mono">
                        ₹{Math.abs(validationStats.totalDebitSum - validationStats.totalCreditSum).toFixed(2)}
                      </p>
                      <p className="text-[10px] text-slate-500 font-semibold mt-1">Total Dr: ₹{validationStats.totalDebitSum.toLocaleString()} | Cr: ₹{validationStats.totalCreditSum.toLocaleString()}</p>
                    </Card>
                  </div>

                  {/* PER-TRANSACTION PREFLIGHT REVIEW & DECISIONS */}
                  <TallyPreflightReview
                    vouchers={validatedVouchers.filter(v => v.validationStatus === 'Valid')}
                    ledgers={mappedLedgers}
                    existingEntries={preflightReviewEntries}
                    onDecisionsChange={setPreflightDecisions}
                    userName={currentUserProfile?.name || 'Accountant'}
                    dateToleranceDays={DEFAULT_TALLY_DATE_TOLERANCE_DAYS}
                  />

                  {/* MULTI-YEAR RECONCILIATION ACTION BANNER */}
                  {validatedVouchers.some(v => v.validationStatus === 'Period Warning') && (
                    <Card className="rounded-3xl border-amber-300 bg-amber-50/90 shadow-sm p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-2xl bg-amber-200/80 text-amber-900 flex items-center justify-center shrink-0 font-black">
                          <Calendar className="h-5 w-5" />
                        </div>
                        <div>
                          <h4 className="text-sm font-black uppercase text-amber-950 tracking-tight">
                            Multi-Year Vouchers Detected ({detectedYears.join(', ')})
                          </h4>
                          <p className="text-xs text-amber-800 font-medium">
                            Some transactions fall outside single FY {selectedFinancialYear}. Click to switch to "All Financial Years" and unlock all {validatedVouchers.length} vouchers for authorization.
                          </p>
                        </div>
                      </div>
                      <Button
                        onClick={() => {
                          setSelectedFinancialYear('ALL');
                          const lMap = new Map<string, ParsedTallyLedger>();
                          mappedLedgers.forEach(l => {
                            const clean = l.tallyName.trim().toLowerCase();
                            lMap.set(clean, l);
                            lMap.set(clean.replace(/[^a-z0-9]/g, ''), l);
                          });
                          const res = validateTallyVouchers(rawVouchers, lMap, 'ALL', existingDayBook, existingJVs);
                          setValidatedVouchers(res.validatedVouchers);
                          setValidationStats({
                            validCount: res.validCount,
                            unbalancedCount: res.unbalancedCount,
                            duplicateCount: res.duplicateCount,
                            unmappedCount: res.unmappedCount,
                            totalDebitSum: res.totalDebitSum,
                            totalCreditSum: res.totalCreditSum,
                          });
                          toast({ title: 'All Financial Years Selected', description: `${res.validCount} vouchers verified and ready for commit.` });
                        }}
                        className="bg-amber-600 hover:bg-amber-700 text-white font-black text-xs uppercase tracking-wider rounded-2xl h-11 px-5 shrink-0 shadow-md"
                      >
                        Accept All {validatedVouchers.length} Vouchers
                      </Button>
                    </Card>
                  )}

                  {/* MULTI-YEAR AUDIT & VERIFICATION BREAKDOWN CARD */}
                  {Object.keys(yearBreakdown).length > 0 && (
                    <Card className="rounded-3xl border-slate-200 shadow-sm p-5 bg-gradient-to-r from-slate-50 via-white to-orange-50/40 space-y-4">
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <Calendar className="h-4 w-4 text-orange-600" />
                            <h4 className="text-sm font-black uppercase text-slate-900 tracking-tight">
                              Multi-Year Balance & Reconciliation Audit
                            </h4>
                            <Badge className="bg-orange-600 text-white font-mono text-[9px]">
                              {Object.keys(yearBreakdown).length} Financial Years Detected
                            </Badge>
                          </div>
                          <p className="text-xs text-slate-600 mt-1">
                            SGPC Ledger verified debit and credit equality across each individual financial year. Verify year balances before committing.
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() => setActiveYearTab('ALL')}
                            className={`px-3 py-1 rounded-xl text-xs font-bold transition-all ${activeYearTab === 'ALL'
                              ? 'bg-orange-600 text-white shadow-sm'
                              : 'bg-white border border-slate-200 hover:bg-slate-100 text-slate-700'
                              }`}
                          >
                            All Years ({rawVouchers.length})
                          </button>
                          {Object.keys(yearBreakdown).sort().map(fy => {
                            const yb = yearBreakdown[fy];
                            return (
                              <button
                                key={fy}
                                type="button"
                                onClick={() => setActiveYearTab(fy)}
                                className={`px-3 py-1 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${activeYearTab === fy
                                  ? 'bg-orange-600 text-white shadow-sm'
                                  : yb.balanced
                                    ? 'bg-emerald-50 border border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                                    : 'bg-rose-50 border border-rose-300 text-rose-800 hover:bg-rose-100'
                                  }`}
                              >
                                <span>FY {fy} ({yb.count})</span>
                                {yb.balanced ? (
                                  <CheckCircle2 className="h-3 w-3 text-emerald-600 inline" />
                                ) : (
                                  <AlertCircle className="h-3 w-3 text-rose-600 inline" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 pt-1">
                        {Object.keys(yearBreakdown).sort().map(fy => {
                          const yb = yearBreakdown[fy];
                          const diff = Math.abs(yb.totalDebit - yb.totalCredit);
                          return (
                            <div
                              key={fy}
                              className={`p-3.5 rounded-2xl border transition-all ${activeYearTab === fy ? 'ring-2 ring-orange-500 bg-white shadow-sm' : 'bg-white/80'
                                } ${yb.balanced ? 'border-emerald-200' : 'border-rose-300 bg-rose-50/40'}`}
                            >
                              <div className="flex items-center justify-between">
                                <span className="font-black text-xs text-slate-900">FY {fy}</span>
                                {yb.balanced ? (
                                  <Badge className="bg-emerald-100 text-emerald-800 border-emerald-300 text-[9px] font-mono">
                                    Balanced ✓
                                  </Badge>
                                ) : (
                                  <Badge className="bg-rose-100 text-rose-800 border-rose-300 text-[9px] font-mono">
                                    Diff ₹{diff.toFixed(2)}
                                  </Badge>
                                )}
                              </div>
                              <div className="mt-2 text-xs space-y-1">
                                <div className="flex justify-between text-muted-foreground">
                                  <span>Vouchers:</span>
                                  <span className="font-bold text-slate-800 font-mono">{yb.count}</span>
                                </div>
                                <div className="flex justify-between text-muted-foreground">
                                  <span>Total Debit:</span>
                                  <span className="font-bold text-emerald-700 font-mono">₹{yb.totalDebit.toLocaleString('en-IN')}</span>
                                </div>
                                <div className="flex justify-between text-muted-foreground">
                                  <span>Total Credit:</span>
                                  <span className="font-bold text-slate-800 font-mono">₹{yb.totalCredit.toLocaleString('en-IN')}</span>
                                </div>
                              </div>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setActiveYearTab(fy)}
                                className="w-full mt-2 h-7 rounded-lg text-[10px] font-bold text-orange-600 hover:bg-orange-50"
                              >
                                View FY {fy} Vouchers &rarr;
                              </Button>
                            </div>
                          );
                        })}
                      </div>
                    </Card>
                  )}

                  {/* Detailed Validation Findings Table */}
                  <Card className="rounded-3xl border-slate-200 shadow-sm overflow-hidden">
                    <CardHeader className="p-4 bg-slate-50 border-b flex flex-col md:flex-row md:items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap mb-2">
                          <button
                            type="button"
                            onClick={() => setModuleFilter('ALL')}
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition-all ${moduleFilter === 'ALL' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                              }`}
                          >
                            All Modules ({validatedVouchers.length})
                          </button>
                          <button
                            type="button"
                            onClick={() => setModuleFilter('DAY_BOOK')}
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition-all ${moduleFilter === 'DAY_BOOK' ? 'bg-emerald-700 text-white' : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                              }`}
                          >
                            Day Book ({validatedVouchers.length})
                          </button>
                          <button
                            type="button"
                            onClick={() => setModuleFilter('CASH_BOOK')}
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition-all ${moduleFilter === 'CASH_BOOK' ? 'bg-amber-700 text-white' : 'bg-amber-50 text-amber-800 hover:bg-amber-100'
                              }`}
                          >
                            Cash Book ({validatedVouchers.filter(v => v.entries.some(e => /cash|rokar|petty cash/i.test(e.ledgerName))).length})
                          </button>
                          <button
                            type="button"
                            onClick={() => setModuleFilter('JOURNAL_VOUCHERS')}
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition-all ${moduleFilter === 'JOURNAL_VOUCHERS' ? 'bg-blue-700 text-white' : 'bg-blue-50 text-blue-800 hover:bg-blue-100'
                              }`}
                          >
                            Journal Vouchers ({validatedVouchers.length})
                          </button>
                        </div>
                        <CardTitle className="text-sm font-black uppercase text-slate-900">
                          Audit Validation Findings & Quarantine Ledger
                          {activeYearTab !== 'ALL' && (
                            <Badge className="ml-2 bg-orange-600 text-white font-mono text-[10px]">
                              Filtered: FY {activeYearTab}
                            </Badge>
                          )}
                        </CardTitle>
                        <CardDescription className="text-xs font-medium">
                          Every transaction is verified against balance equality, accounting periods, and duplicates.
                        </CardDescription>
                      </div>

                      <div className="flex items-center gap-2">
                        <Button
                          onClick={handleDownloadReconciliationCsv}
                          variant="outline"
                          size="sm"
                          className="h-9 px-3 rounded-xl font-bold text-xs uppercase"
                        >
                          <Download className="h-3.5 w-3.5 mr-1.5" />
                          Export Audit CSV
                        </Button>
                      </div>
                    </CardHeader>
                    <CardContent className="p-0">
                      <div className="max-h-[380px] overflow-y-auto">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead className="bg-slate-100/70 sticky top-0 border-b text-[10px] font-black uppercase tracking-wider text-slate-600">
                            <tr>
                              <th className="p-3 pl-5">Vch Number</th>
                              <th className="p-3">Date</th>
                              <th className="p-3">FY</th>
                              <th className="p-3">Type</th>
                              <th className="p-3">Validation Status</th>
                              <th className="p-3">Finding / Message</th>
                              <th className="p-3 text-right pr-5">Amount (₹)</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 font-medium">
                            {validatedVouchers
                              .filter(v => {
                                const vFy = v.financialYear || getFinancialYear(v.date);
                                if (activeYearTab !== 'ALL' && vFy !== activeYearTab) return false;
                                return true;
                              })
                              .slice(0, 100)
                              .map((v, i) => (
                                <tr key={v.id || i} className="hover:bg-slate-50/80 transition-colors">
                                  <td className="p-3 pl-5 font-mono font-bold text-slate-900">{v.voucherNumber}</td>
                                  <td className="p-3 font-mono text-[11px] text-slate-600">{v.date}</td>
                                  <td className="p-3 font-mono text-[10px] text-orange-700 font-bold">
                                    {v.financialYear || getFinancialYear(v.date)}
                                  </td>
                                  <td className="p-3 font-semibold">{v.voucherType}</td>
                                  <td className="p-3">
                                    <div className="flex items-center gap-1 flex-wrap">
                                      <Badge variant="outline" className="text-[8px] font-bold px-1.5 py-0 bg-emerald-50 text-emerald-800 border-emerald-300">
                                        Day Book
                                      </Badge>
                                      {v.entries.some(e => /cash|rokar|petty cash/i.test(e.ledgerName)) && (
                                        <Badge variant="outline" className="text-[8px] font-bold px-1.5 py-0 bg-amber-50 text-amber-800 border-amber-300">
                                          Cash Book
                                        </Badge>
                                      )}
                                      <Badge variant="outline" className="text-[8px] font-bold px-1.5 py-0 bg-blue-50 text-blue-800 border-blue-300">
                                        JV
                                      </Badge>
                                    </div>
                                  </td>
                                  <td className="p-3">
                                    {v.validationStatus === 'Valid' ? (
                                      <Badge className="bg-emerald-100 text-emerald-800 border-emerald-300 font-mono text-[9px]">
                                        Valid & Ready
                                      </Badge>
                                    ) : v.validationStatus === 'Duplicate' ? (
                                      <Badge className="bg-amber-100 text-amber-800 border-amber-300 font-mono text-[9px]">
                                        Duplicate
                                      </Badge>
                                    ) : v.validationStatus === 'Period Warning' ? (
                                      <Badge className="bg-blue-100 text-blue-800 border-blue-300 font-mono text-[9px]">
                                        Period Warning
                                      </Badge>
                                    ) : (
                                      <Badge className="bg-rose-100 text-rose-800 border-rose-300 font-mono text-[9px]">
                                        {v.validationStatus}
                                      </Badge>
                                    )}
                                  </td>
                                  <td className="p-3 text-slate-600 text-[11px]">
                                    {v.validationMessage}
                                  </td>
                                  <td className="p-3 text-right pr-5 font-mono font-bold text-slate-900">
                                    ₹{v.totalDebit.toLocaleString('en-IN')}
                                  </td>
                                </tr>
                              ))}
                          </tbody>
                        </table>
                      </div>
                    </CardContent>
                  </Card>
                </>
              )}

              {/* Navigation Controls */}
              <div className="flex items-center justify-between pt-2">
                <Button
                  onClick={() => setImportStep(3)}
                  variant="outline"
                  className="h-11 px-5 rounded-2xl font-bold text-xs uppercase"
                >
                  <ArrowLeft className="h-4 w-4 mr-2" /> Back to Mapping
                </Button>

                <Button
                  onClick={handleStageBatchForCentralReview}
                  disabled={isStagingBatch || !currentUser || !currentBranchId && !currentUserProfile?.branchId || validatedVouchers.length === 0}
                  variant="outline"
                  className="h-11 px-5 rounded-2xl font-black text-xs uppercase tracking-wider border-amber-500 text-amber-800 hover:bg-amber-50"
                >
                  {isStagingBatch ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Database className="h-4 w-4 mr-2" />}
                  Stage for Central Review ({validatedVouchers.filter(v => v.isBalanced && !['Duplicate', 'Unbalanced'].includes(v.validationStatus)).length})
                </Button>
                <Button
                  onClick={handleCommitBatch}
                  disabled={
                    isPostingBatch ||
                    (rawVouchers.length === 0 ? mappedLedgers.length === 0 : validationStats.validCount === 0)
                  }
                  className="h-11 px-7 rounded-2xl font-black text-xs uppercase tracking-wider bg-orange-600 hover:bg-orange-500 text-white shadow-lg active:scale-95 transition-all"
                >
                  {isPostingBatch ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <ShieldCheck className="h-4 w-4 mr-2" />}
                  {rawVouchers.length === 0
                    ? `Authorize & Commit Master Heads to Chart of Accounts (${mappedLedgers.length} Heads)`
                    : `Authorize & Commit Batch to General Ledger (${validationStats.validCount} Vouchers across ${detectedYears.length || 1} Years)`}
                </Button>
              </div>
            </div>
          )}

          {/* -------------------------------------------------------------
              STAGE 5: COMMIT CONFIRMATION & SUCCESS SCREEN
             ------------------------------------------------------------- */}
          {importStep === 5 && postedBatchResult && (
            <div className="animate-in zoom-in-95 duration-500 max-w-2xl mx-auto py-8">
              <Card className="rounded-3xl border-emerald-300 bg-white shadow-xl overflow-hidden text-center p-8 space-y-6">
                <div className="h-20 w-20 mx-auto rounded-3xl bg-emerald-100 text-emerald-700 flex items-center justify-center shadow-inner">
                  <CheckCircle2 className="h-10 w-10" />
                </div>

                <div className="space-y-2">
                  <h2 className="text-2xl font-black uppercase text-slate-900 tracking-tight">
                    Tally Batch Successfully Committed!
                  </h2>
                  <p className="text-xs font-semibold text-slate-600 max-w-md mx-auto leading-relaxed">
                    Financial records have been atomically posted to the Institutional General Ledger, Day Book, and Chart of Accounts.
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs space-y-2 text-left">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground font-semibold">Assigned Batch ID:</span>
                    <span className="font-mono font-black text-orange-600">{postedBatchResult.batchId}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground font-semibold">
                      {rawVouchers.length === 0 ? 'Committed Master Heads:' : 'Committed Transactions:'}
                    </span>
                    <span className="font-mono font-bold text-slate-900">
                      {postedBatchResult.postedCount} {rawVouchers.length === 0 ? 'Heads' : 'Vouchers'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground font-semibold">Accounting Period:</span>
                    <span className="font-bold text-slate-900">{selectedFinancialYear}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground font-semibold">Target Institutional Unit:</span>
                    <span className="font-bold text-slate-900">{targetBranch}</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                  <Link href="/dashboard/accounts/reports" className="w-full">
                    <Button variant="outline" className="w-full h-10 rounded-xl font-bold text-xs uppercase border-slate-300">
                      View in Ledger
                    </Button>
                  </Link>
                  <Link href="/dashboard/accounts/day-book" className="w-full">
                    <Button variant="outline" className="w-full h-10 rounded-xl font-bold text-xs uppercase border-slate-300">
                      View Day Book
                    </Button>
                  </Link>
                  <Button
                    onClick={handleResetWorkflow}
                    className="w-full h-10 rounded-xl font-black text-xs uppercase bg-orange-600 hover:bg-orange-500 text-white"
                  >
                    Import Another File
                  </Button>
                </div>
              </Card>
            </div>
          )}
        </TabsContent>

        {/* =========================================================================
            TAB: STEP-BY-STEP TALLY MIGRATION GUIDE & CLEAN SLATE SETUP
           ========================================================================= */}
        <TabsContent value="guide" className="space-y-6 m-0 animate-in fade-in duration-200">
          {/* Header Banner */}
          <Card className="rounded-3xl p-6 border-orange-200 bg-gradient-to-r from-orange-500/10 via-amber-500/5 to-white shadow-sm">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Badge className="bg-orange-600 text-white font-mono text-[10px] uppercase font-bold">
                    Official Migration Handbook
                  </Badge>
                  <Badge variant="outline" className="text-orange-800 border-orange-300 font-bold text-[10px]">
                    TallyPrime & Tally.ERP 9 Compatible
                  </Badge>
                </div>
                <h2 className="text-xl font-black text-slate-900 tracking-tight">
                  Complete Step-by-Step Guide: Migrate All Tally Data to SGPC Ledger
                </h2>
                <p className="text-xs text-slate-600 max-w-2xl leading-relaxed">
                  Follow this 5-step operational playbook to export your school masters, day book, and cash transactions from Tally, clean pre-existing template accounts, map ledgers with zero manual effort, and establish an audit-compliant ledger.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  onClick={() => setActiveTab('import')}
                  className="h-10 px-5 rounded-2xl font-black text-xs uppercase bg-orange-600 hover:bg-orange-500 text-white shadow-md gap-1.5"
                >
                  <UploadCloud className="h-4 w-4" /> Go to Import Centre
                </Button>
              </div>
            </div>
          </Card>

          {/* Clean Slate Action Card */}
          <Card className="rounded-3xl p-5 border-purple-200 bg-purple-50/40 shadow-xs">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <h4 className="text-sm font-black text-purple-950 flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-purple-700" />
                  Clean Slate Option: Replace Default Template Accounts with Tally Masters
                </h4>
                <p className="text-xs text-purple-900/80 leading-relaxed max-w-3xl">
                  By default, SGPC Ledger comes with 25 general template account heads (e.g., Golak, Sundry Creditors). If you want your genuine Tally Chart of Accounts to be the sole master accounts without old template heads, you can reset the pre-existing accounts before importing. A complete backup is automatically saved to your browser.
                </p>
              </div>
              <Button
                onClick={() => setIsClearAccountsOpen(true)}
                variant="outline"
                className="h-9 px-4 rounded-xl font-bold text-xs border-purple-300 text-purple-900 hover:bg-purple-100 shrink-0 gap-1.5 shadow-xs"
              >
                <Trash2 className="h-3.5 w-3.5 text-purple-700" />
                Reset & Clear Default Accounts
              </Button>
            </div>
          </Card>

          {/* 5-Step Visual Walkthrough Grid */}
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {/* Step 1 */}
            <Card className="rounded-3xl p-5 border-slate-200 shadow-xs flex flex-col justify-between hover:shadow-md transition-shadow">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="h-8 w-8 rounded-2xl bg-orange-100 text-orange-800 font-black text-sm flex items-center justify-center font-mono">
                    1
                  </span>
                  <Badge variant="outline" className="text-[10px] font-mono">TallyPrime Step</Badge>
                </div>
                <h3 className="font-bold text-sm text-slate-900">
                  Export XML from TallyPrime
                </h3>
                <div className="text-xs text-slate-600 space-y-2 leading-relaxed">
                  <p><strong>Export XML (recommended):</strong></p>
                  <ul className="list-disc pl-4 space-y-1 text-[11px]">
                    <li>Open company in Tally &rarr; press <kbd className="bg-slate-100 px-1 rounded border">Alt + E</kbd></li>
                    <li>Select <strong>Masters</strong> &rarr; Export Format: <strong>XML (Data Interchange)</strong></li>
                    <li>Select <strong>Transactions</strong> &rarr; Period: <strong>All Financial Years</strong> &rarr; Export Format: <strong>XML</strong></li>
                  </ul>
                </div>
              </div>
            </Card>

            {/* Step 2 */}
            <Card className="rounded-3xl p-5 border-slate-200 shadow-xs flex flex-col justify-between hover:shadow-md transition-shadow">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="h-8 w-8 rounded-2xl bg-blue-100 text-blue-800 font-black text-sm flex items-center justify-center font-mono">
                    2
                  </span>
                  <Badge variant="outline" className="text-[10px] font-mono">Import Centre</Badge>
                </div>
                <h3 className="font-bold text-sm text-slate-900">
                  Upload & Multi-Year File Detection
                </h3>
                <div className="text-xs text-slate-600 space-y-2 leading-relaxed">
                  <p>Choose <strong>Import Masters</strong> for ledger accounts and opening balances, or <strong>Import Transactions</strong> for vouchers and Day Book entries.</p>
                  <ul className="list-disc pl-4 space-y-1 text-[11px]">
                    <li>The system instantly identifies your company name, tally release, and total transactions.</li>
                    <li>Multi-year transactions (e.g. 2024-25, 2025-26, 2026-27) are automatically segregated by financial year.</li>
                    <li>Supports master-only files as well as full day-book transaction archives.</li>
                  </ul>
                </div>
              </div>
            </Card>

            {/* Step 3 */}
            <Card className="rounded-3xl p-5 border-slate-200 shadow-xs flex flex-col justify-between hover:shadow-md transition-shadow">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="h-8 w-8 rounded-2xl bg-purple-100 text-purple-800 font-black text-sm flex items-center justify-center font-mono">
                    3
                  </span>
                  <Badge variant="outline" className="text-[10px] font-mono">Mapping Engine</Badge>
                </div>
                <h3 className="font-bold text-sm text-slate-900">
                  Intelligent Ledger Auto-Mapping
                </h3>
                <div className="text-xs text-slate-600 space-y-2 leading-relaxed">
                  <p>Our 6-pass mapping algorithm links Tally ledgers to Chart of Accounts heads:</p>
                  <ul className="list-disc pl-4 space-y-1 text-[11px]">
                    <li><strong>Exact (100%) & Normalized (95%):</strong> Matches cash, bank, salaries, utilities, and fee collections.</li>
                    <li><strong>1-Click Fresh Setup:</strong> Click <em>"Import Fresh: Set All Tally Ledgers as Heads"</em> to replace pre-existing template accounts with your Tally Chart of Accounts.</li>
                    <li><strong>Manual Adjustments:</strong> Select any specific account from the dropdown.</li>
                  </ul>
                </div>
              </div>
            </Card>

            {/* Step 4 */}
            <Card className="rounded-3xl p-5 border-slate-200 shadow-xs flex flex-col justify-between hover:shadow-md transition-shadow">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="h-8 w-8 rounded-2xl bg-amber-100 text-amber-800 font-black text-sm flex items-center justify-center font-mono">
                    4
                  </span>
                  <Badge variant="outline" className="text-[10px] font-mono">Zero Variance</Badge>
                </div>
                <h3 className="font-bold text-sm text-slate-900">
                  Trial Balance & Duplicate Verification
                </h3>
                <div className="text-xs text-slate-600 space-y-2 leading-relaxed">
                  <p>Before posting a single rupee, the verification engine runs rigorous financial audits:</p>
                  <ul className="list-disc pl-4 space-y-1 text-[11px]">
                    <li><strong>Debit == Credit check:</strong> Every voucher must balance to ₹0.00 variance.</li>
                    <li><strong>Duplicate Defense:</strong> Pre-existing vouchers with matching numbers and dates are quarantined to avoid double-posting.</li>
                    <li><strong>Reconciliation CSV:</strong> Download a full audit breakdown of all verified and flagged entries.</li>
                  </ul>
                </div>
              </div>
            </Card>

            {/* Step 5 */}
            <Card className="rounded-3xl p-5 border-slate-200 shadow-xs flex flex-col justify-between hover:shadow-md transition-shadow">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="h-8 w-8 rounded-2xl bg-emerald-100 text-emerald-800 font-black text-sm flex items-center justify-center font-mono">
                    5
                  </span>
                  <Badge className="bg-emerald-600 text-white font-mono text-[10px]">1-Click Commit</Badge>
                </div>
                <h3 className="font-bold text-sm text-slate-900">
                  Multi-Module Post & Audit Rollback
                </h3>
                <div className="text-xs text-slate-600 space-y-2 leading-relaxed">
                  <p>Select your target modules and finalize the batch:</p>
                  <ul className="list-disc pl-4 space-y-1 text-[11px]">
                    <li><strong>Day Book & Cash Book:</strong> Automatically populated with verified cash & bank transactions.</li>
                    <li><strong>Journal Vouchers:</strong> Standard double-entry vouchers created for audits.</li>
                    <li><strong>Chart of Accounts:</strong> Master heads and opening balances saved.</li>
                    <li><strong>1-Click Rollback:</strong> Every batch receives an immutable batch ID; rollback anytime with zero data corruption.</li>
                  </ul>
                </div>
              </div>
            </Card>
          </div>
        </TabsContent>

        {/* =========================================================================
            TAB 2: IMPORT HISTORY & SAFE AUDIT ROLLBACK
           ========================================================================= */}
        <TabsContent value="history" className="space-y-6 m-0">
          <Card className="rounded-3xl border-slate-200 shadow-sm overflow-hidden">
            <CardHeader className="p-5 pb-3 border-b bg-slate-50 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <CardTitle className="text-base font-black uppercase text-slate-900 flex items-center gap-2">
                  <History className="h-5 w-5 text-orange-600" />
                  Import Batch Ledger & Rollback Audit Trail
                </CardTitle>
                <CardDescription className="text-xs font-medium">
                  Complete historical record of all imported Tally packages with single-click surgical rollback protection.
                </CardDescription>
              </div>

              <Button
                onClick={refreshRecords}
                variant="outline"
                size="sm"
                className="h-9 px-3 rounded-xl font-bold text-xs uppercase border-slate-300"
              >
                <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                Refresh History
              </Button>
              <Button
                onClick={handleRollbackBranchImports}
                disabled={isRollingBackBranch || !(currentBranchId || currentUserProfile?.branchId)}
                variant="destructive"
                size="sm"
                className="h-9 px-3 rounded-xl font-bold text-xs uppercase"
              >
                <Trash2 className="h-3.5 w-3.5 mr-1.5" />
                Roll Back This Branch ({branchTallyBatches.filter(batch => batch.status === 'Active').length})
              </Button>
            </CardHeader>

            <CardContent className="p-0">
              {branchTallyBatches.length === 0 ? (
                <div className="py-16 text-center text-slate-400 space-y-2">
                  <History className="h-10 w-10 mx-auto opacity-30 text-orange-500" />
                  <p className="font-bold text-xs uppercase tracking-wider text-slate-500">
                    No Import Batches Recorded
                  </p>
                  <p className="text-[11px] text-slate-400 max-w-sm mx-auto">
                    When you import a Tally XML export or spreadsheet DayBook, the batch will appear here with complete rollback protection.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-slate-100/70 border-b text-[10px] font-black uppercase tracking-wider text-slate-600">
                      <tr>
                        <th className="p-3 pl-5">Batch ID</th>
                        <th className="p-3">Import Date</th>
                        <th className="p-3">Source File / Company</th>
                        <th className="p-3">Format</th>
                        <th className="p-3">Financial Year</th>
                        <th className="p-3 text-right">Posted Vouchers</th>
                        <th className="p-3 text-center">Status</th>
                        <th className="p-3 text-right pr-5">Rollback Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-medium">
                      {branchTallyBatches.map(b => (
                        <tr key={b.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="p-3 pl-5 font-mono font-bold text-orange-600">{b.id}</td>
                          <td className="p-3 font-mono text-[11px] text-slate-600">
                            {new Date(b.importedAt).toLocaleDateString()} {new Date(b.importedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </td>
                          <td className="p-3">
                            <p className="font-bold text-slate-900 truncate max-w-xs">{b.sourceFileName}</p>
                            <p className="text-[10px] text-muted-foreground">{b.sourceCompany}</p>
                          </td>
                          <td className="p-3">
                            <Badge variant="outline" className="font-mono text-[9px]">
                              {b.formatType}
                            </Badge>
                          </td>
                          <td className="p-3 font-bold text-slate-800">{b.financialYear}</td>
                          <td className="p-3 text-right font-mono font-bold text-slate-900">
                            {b.postedVouchersCount} / {b.totalVouchersCount}
                          </td>
                          <td className="p-3 text-center">
                            {b.status === 'Active' ? (
                              <Badge className="bg-emerald-100 text-emerald-800 border-emerald-300 font-mono text-[9px]">
                                Active (Posted)
                              </Badge>
                            ) : (
                              <Badge className="bg-rose-100 text-rose-800 border-rose-300 font-mono text-[9px]">
                                Rolled Back
                              </Badge>
                            )}
                          </td>
                          <td className="p-3 text-right pr-5">
                            {b.status === 'Active' ? (
                              <Button
                                onClick={() => setRollbackBatchTarget(b)}
                                variant="outline"
                                size="sm"
                                className="h-8 px-3 rounded-xl font-black text-[10px] uppercase border-rose-300 text-rose-700 hover:bg-rose-50"
                              >
                                <Trash2 className="h-3.5 w-3.5 mr-1" />
                                Rollback Batch
                              </Button>
                            ) : (
                              <span className="text-[10px] font-mono text-slate-400">
                                Reverted on {b.rolledBackAt ? new Date(b.rolledBackAt).toLocaleDateString() : 'N/A'}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* ROLLBACK CONFIRMATION MODAL */}
          <Dialog open={!!rollbackBatchTarget} onOpenChange={(open) => !open && setRollbackBatchTarget(null)}>
            <DialogContent className="sm:max-w-md rounded-3xl p-6">
              <DialogHeader>
                <DialogTitle className="text-lg font-black uppercase text-rose-950 flex items-center gap-2">
                  <AlertTriangle className="h-5 w-5 text-rose-600" />
                  Confirm Surgical Batch Rollback
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-600 leading-relaxed pt-2">
                  You are about to roll back import batch <code className="font-bold text-rose-700">{rollbackBatchTarget?.id}</code>.
                  This will safely delete only the <strong>{rollbackBatchTarget?.postedVouchersCount} vouchers</strong> generated by this specific import from the General Ledger and Day Book. Unrelated transactions and manual vouchers will remain untouched.
                </DialogDescription>
              </DialogHeader>

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs space-y-1.5 my-2">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Source File:</span>
                  <span className="font-bold text-slate-900">{rollbackBatchTarget?.sourceFileName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Original Import Date:</span>
                  <span className="font-bold text-slate-900">{rollbackBatchTarget ? new Date(rollbackBatchTarget.importedAt).toLocaleString() : ''}</span>
                </div>
              </div>

              <DialogFooter className="gap-2 sm:gap-0">
                <Button
                  onClick={() => setRollbackBatchTarget(null)}
                  variant="outline"
                  className="rounded-xl font-bold text-xs"
                >
                  Cancel
                </Button>
                <Button
                  onClick={handleExecuteRollback}
                  disabled={isRollingBack}
                  className="rounded-xl font-black text-xs uppercase bg-rose-600 hover:bg-rose-500 text-white shadow-md"
                >
                  {isRollingBack ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <Trash2 className="h-4 w-4 mr-1.5" />}
                  Confirm & Reverse Batch
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </TabsContent>

        {/* =========================================================================
            TAB 4: DOWNLOAD TEMPLATES & TALLY EXPORT GUIDE
           ========================================================================= */}
        <TabsContent value="templates" className="space-y-6 m-0">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Template 1: DayBook */}
            <Card className="rounded-3xl p-6 border-slate-200 shadow-sm space-y-4 bg-white flex flex-col justify-between">
              <div className="space-y-2">
                <div className="h-10 w-10 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">
                  <FileSpreadsheet className="h-5 w-5" />
                </div>
                <h4 className="font-black text-sm uppercase text-slate-900">
                  DayBook Excel Template
                </h4>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Standard format for Receipts, Payments, and Contras with debit/credit accounts, amounts, and cheque references.
                </p>
              </div>
              <Button
                onClick={() => downloadTallyImportTemplate('DAYBOOK')}
                variant="outline"
                className="w-full h-10 rounded-xl font-bold text-xs uppercase border-emerald-300 text-emerald-700 hover:bg-emerald-50"
              >
                <Download className="h-3.5 w-3.5 mr-2" /> Download DayBook Template
              </Button>
            </Card>

            {/* Template 2: Journal Vouchers */}
            <Card className="rounded-3xl p-6 border-slate-200 shadow-sm space-y-4 bg-white flex flex-col justify-between">
              <div className="space-y-2">
                <div className="h-10 w-10 rounded-2xl bg-blue-100 text-blue-700 flex items-center justify-center font-bold">
                  <FileCode className="h-5 w-5" />
                </div>
                <h4 className="font-black text-sm uppercase text-slate-900">
                  Journal Voucher Template
                </h4>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Multi-line adjustment entries, depreciation provisions, and inter-head institutional transfers.
                </p>
              </div>
              <Button
                onClick={() => downloadTallyImportTemplate('JOURNAL')}
                variant="outline"
                className="w-full h-10 rounded-xl font-bold text-xs uppercase border-blue-300 text-blue-700 hover:bg-blue-50"
              >
                <Download className="h-3.5 w-3.5 mr-2" /> Download JV Template
              </Button>
            </Card>

            {/* Template 3: Masters & Chart of Accounts */}
            <Card className="rounded-3xl p-6 border-slate-200 shadow-sm space-y-4 bg-white flex flex-col justify-between">
              <div className="space-y-2">
                <div className="h-10 w-10 rounded-2xl bg-orange-100 text-orange-700 flex items-center justify-center font-bold">
                  <Layers className="h-5 w-5" />
                </div>
                <h4 className="font-black text-sm uppercase text-slate-900">
                  Masters & Opening Balances
                </h4>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Bulk import of ledgers, parent groups, and opening debit/credit balances as of the financial year cut-off.
                </p>
              </div>
              <Button
                onClick={() => downloadTallyImportTemplate('MASTERS')}
                variant="outline"
                className="w-full h-10 rounded-xl font-bold text-xs uppercase border-orange-300 text-orange-700 hover:bg-orange-50"
              >
                <Download className="h-3.5 w-3.5 mr-2" /> Download Masters Template
              </Button>
            </Card>
          </div>

          {/* Step-by-Step TallyPrime Visual Export Guide */}
          <Card className="rounded-3xl border-amber-500/30 bg-amber-50/50 shadow-sm p-6 space-y-6">
            <div>
              <h3 className="text-lg font-black uppercase text-amber-950 flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-amber-700" />
                How to Export from TallyPrime (ਸਟੈੱਪ ਬਾਈ ਸਟੈੱਪ ਗਾਈਡ)
              </h3>
              <p className="text-xs text-amber-900 font-medium mt-1">
                Exporting authentic XML files from your installed Tally takes less than 2 minutes. Follow these standard steps:
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-4 rounded-2xl bg-white border border-amber-200 space-y-2">
                <div className="flex items-center gap-2 font-black text-amber-900">
                  <div className="h-6 w-6 rounded-full bg-amber-500 text-slate-950 flex items-center justify-center font-bold text-xs">1</div>
                  Exporting Transactions / Vouchers
                </div>
                <p className="text-slate-600 leading-relaxed">
                  From <strong>Gateway of Tally</strong> &rarr; <strong>Display More Reports</strong> &rarr; <strong>Day Book</strong>.
                  Press <strong>Alt + E (Export)</strong> &rarr; select <strong>Current</strong> &rarr; press <strong>C (Configure)</strong> &rarr; set <strong>Format: XML (Data Interchange)</strong> &rarr; press <strong>Ctrl + A</strong> then <strong>E (Send)</strong>.
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-white border border-amber-200 space-y-2">
                <div className="flex items-center gap-2 font-black text-amber-900">
                  <div className="h-6 w-6 rounded-full bg-amber-500 text-slate-950 flex items-center justify-center font-bold text-xs">2</div>
                  Exporting All Master Heads & Ledgers
                </div>
                <p className="text-slate-600 leading-relaxed">
                  From <strong>Gateway of Tally</strong> &rarr; <strong>Chart of Accounts</strong> &rarr; <strong>Ledgers</strong>.
                  Press <strong>Alt + E</strong> &rarr; select <strong>Masters</strong> &rarr; set <strong>Format: XML</strong> &rarr; export. Upload that XML directly into Step 1 of the Import Centre!
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-white border border-amber-200 space-y-2">
                <div className="flex items-center gap-2 font-black text-amber-900">
                  <div className="h-6 w-6 rounded-full bg-amber-500 text-slate-950 flex items-center justify-center font-bold text-xs">3</div>
                  Proprietary Backup Folder (e.g. 010000)
                </div>
                <p className="text-slate-600 leading-relaxed">
                  A ZIP containing Tally's proprietary company database cannot be imported directly here. Restore it using TallyPrime on an authorised computer, then export masters and vouchers as XML (Data Interchange) and upload those XML files. Do not rename or manually copy extracted files into the live data directory.
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-white border border-amber-200 space-y-2">
                <div className="flex items-center gap-2 font-black text-amber-900">
                  <div className="h-6 w-6 rounded-full bg-amber-500 text-slate-950 flex items-center justify-center font-bold text-xs">4</div>
                  Enabling Port 9000 for 1-Click Sync
                </div>
                <p className="text-slate-600 leading-relaxed">
                  In TallyPrime, press <strong>F1 (Help) &rarr; Settings &rarr; Connectivity</strong>.
                  Set <strong>Client/Server configuration</strong> to <em>Both</em> or <em>Server</em> and keep the generated XML ready to upload in the Tally Import tab.
                </p>
              </div>
            </div>
          </Card>
        </TabsContent>

        {/* =========================================================================
            TAB 5: EXPORT SGPC TO TALLY XML GENERATOR
           ========================================================================= */}
        <TabsContent value="export" className="space-y-6 m-0">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <Card className="rounded-3xl shadow-sm border-slate-200 md:col-span-1">
              <CardHeader className="p-5 pb-3 border-b bg-slate-50 rounded-t-3xl">
                <CardTitle className="text-sm font-black uppercase text-slate-900">
                  Export Parameters
                </CardTitle>
                <CardDescription className="text-xs font-medium">
                  Filter transactions and generate compliant Tally interchange payload.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-5 space-y-4">
                <div className="space-y-1.5">
                  <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">Transaction Scope</Label>
                  <Select value={exportScope} onValueChange={(v: any) => setExportScope(v)}>
                    <SelectTrigger className="h-10 rounded-xl font-bold text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">All Journal Vouchers & Day Book Entries</SelectItem>
                      <SelectItem value="JV">Journal Vouchers Only</SelectItem>
                      <SelectItem value="DAYBOOK">Day Book (Cash/Bank) Only</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">Export Ledger Names</Label>
                  <Select value={exportLedgerNameMode} onValueChange={(value: string) => setExportLedgerNameMode(value as ExportLedgerNameMode)}>
                    <SelectTrigger className="h-10 rounded-xl font-bold text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="original_tally">Original Tally Ledger Names</SelectItem>
                      <SelectItem value="budget_head">Approved Budget Head Names</SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-[10px] text-slate-500 leading-relaxed">
                    Transactions, dates, voucher numbers, amounts and debit/credit sides remain unchanged.
                    Only centrally approved Tally-to-Budget mappings can rename the export view.
                  </p>
                  {exportLedgerNameMode === 'budget_head' && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[10px] text-amber-900">
                      {exportMappingStatus === 'loading' ? 'Checking approved Budget and Tally mapping registry…'
                        : exportMappingStatus === 'error' ? exportMappingError
                        : exportNameProjection.conflicts.length ? `${exportNameProjection.conflicts.length} conflicting ledger name(s) must be resolved first.`
                        : `${exportNameProjection.mappedNames} approved Tally names mapped to ${exportNameProjection.approvedHeads} Budget heads. Unmapped bank/party names remain unchanged.`}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">From Date</Label>
                    <Input
                      type="date"
                      value={exportStartDate}
                      onChange={e => setExportStartDate(e.target.value)}
                      className="h-10 rounded-xl font-bold text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">To Date</Label>
                    <Input
                      type="date"
                      value={exportEndDate}
                      onChange={e => setExportEndDate(e.target.value)}
                      className="h-10 rounded-xl font-bold text-xs"
                    />
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 text-[11px] font-bold text-slate-800">
                  <p className="text-[9px] font-black uppercase tracking-widest text-slate-500">Export Summary</p>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-foreground">Journal Vouchers</span>
                    <span className="font-mono tabular-nums">{exportScope === 'DAYBOOK' ? '—' : filteredExportJVs.length}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-foreground">Day Book Entries</span>
                    <span className="font-mono tabular-nums">{exportScope === 'JV' ? '—' : filteredExportDayBook.length}</span>
                  </div>
                  <div className="flex justify-between gap-2 border-t border-slate-200 pt-2">
                    <span className="text-muted-foreground">Records in File</span>
                    <span className="font-mono tabular-nums">{exportScopeCounts.total}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-foreground">Interchange Schema</span>
                    <span className="text-emerald-700 font-mono">Tally ENVELOPE</span>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 font-mono text-[9px] leading-snug text-slate-600 break-all">
                    {exportFileName}
                  </div>
                </div>

                <Button
                  onClick={handleDownloadExportXml}
                  disabled={exportLedgerNameMode === 'budget_head' && (
                    exportMappingStatus !== 'ready' || exportNameProjection.approvedHeads === 0 ||
                    exportNameProjection.mappedNames === 0 || exportNameProjection.conflicts.length > 0 || !exportDatesShareYear
                  )}
                  className="w-full h-11 rounded-xl font-black text-xs uppercase tracking-wider bg-orange-600 hover:bg-orange-500 text-white shadow-md active:scale-95 transition-all"
                >
                  <Download className="h-4 w-4 mr-2" /> Download Tally XML
                </Button>

              </CardContent>
            </Card>

            <div className="md:col-span-2 space-y-6">
              <Card className="rounded-3xl border-slate-200 shadow-sm overflow-hidden">
                <CardHeader className="p-4 bg-slate-900 text-white flex flex-row items-center justify-between">
                  <div className="flex items-center gap-2">
                    <FileCode className="h-4 w-4 text-amber-400" />
                    <span className="truncate font-mono text-[10px] font-black sm:text-xs" title={exportFileName}>
                      {exportFileName}
                    </span>
                  </div>

                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      navigator.clipboard.writeText(exportTallyXml);
                      setIsCopied(true);
                      toast({ title: 'XML Copied', description: 'Tally payload copied to clipboard.' });
                      setTimeout(() => setIsCopied(false), 2000);
                    }}
                    className="h-8 text-xs font-bold text-slate-300 hover:text-white hover:bg-white/10"
                  >
                    {isCopied ? <CheckCircle2 className="h-3.5 w-3.5 mr-1 text-emerald-400" /> : <Copy className="h-3.5 w-3.5 mr-1" />}
                    {isCopied ? 'Copied' : 'Copy XML'}
                  </Button>
                </CardHeader>
                <CardContent className="p-0 bg-slate-950">
                  <pre className="p-4 font-mono text-[11px] text-amber-200/90 overflow-x-auto max-h-[460px] custom-scrollbar leading-relaxed">
                    {exportTallyXml}
                  </pre>
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>

        {/* =========================================================================
            TAB: SMART PUNJABI MAPPING & COA GENERATOR
           ========================================================================= */}
        <TabsContent value="coa_generator" className="space-y-6 m-0">
          <CoaGeneratorDesk />
        </TabsContent>
      </Tabs>
      {/* Reset Pre-existing Chart of Accounts Dialog */}
      <Dialog open={isClearAccountsOpen} onOpenChange={setIsClearAccountsOpen}>
        <DialogContent className="rounded-3xl max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-black flex items-center gap-2 text-rose-700">
              <Trash2 className="h-5 w-5 text-rose-600" />
              Reset Pre-existing Chart of Accounts?
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-600 pt-2 leading-relaxed">
              This will clear the 25 default SGPC template accounts so that your imported Tally ledgers become the fresh, authoritative Chart of Accounts.
              <br /><br />
              <strong className="text-slate-800">Safety Notice:</strong> A complete backup of the current accounts is automatically saved to your browser storage (<code>sgpc_accounts_heads_backup</code>) before clearing.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 pt-4">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsClearAccountsOpen(false)}
              className="rounded-xl font-bold text-xs"
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={handleClearPreExistingAccounts}
              className="rounded-xl font-bold text-xs bg-rose-600 hover:bg-rose-500"
            >
              Yes, Clear Default Accounts for Tally
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {/* Admin Unlock Dialog */}
      <Dialog open={unlockDialogOpen} onOpenChange={setUnlockDialogOpen}>
        <DialogContent className="rounded-3xl max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-black flex items-center gap-2 text-amber-600">
              <KeyRound className="h-5 w-5 text-amber-600" />
              Administrative Unlock Required
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-600 pt-2 leading-relaxed">
              This module is currently locked to prevent accidental corruption or data loss. Enter administrative passkey or authorized PIN to unlock editing and clearing capabilities.
            </DialogDescription>
          </DialogHeader>
          <div className="py-3">
            <Label className="text-xs font-bold text-slate-700">Admin Authorization Passkey</Label>
            <Input
              type="password"
              placeholder="Enter administrator PIN or password..."
              value={adminPin}
              onChange={(e) => setAdminPin(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') handleAdminUnlock(); }}
              className="mt-1.5 h-10 rounded-xl"
            />
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" size="sm" onClick={() => setUnlockDialogOpen(false)} className="rounded-xl font-bold text-xs">
              Cancel
            </Button>
            <Button size="sm" onClick={handleAdminUnlock} className="rounded-xl font-bold text-xs bg-amber-600 hover:bg-amber-500 text-white">
              Unlock Module
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
