'use client';

import * as React from 'react';
import { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import * as XLSX from 'xlsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { useFinancialYear } from '@/context/financial-year-context';
import { useData } from '@/context/data-context';
import { getStoredAccounts } from '@/lib/accounts-store';
import { getLocalBudgets } from '@/lib/budget-storage';
import { SGPC_OFFICIAL_ACCOUNT_HEADS } from '@/app/dashboard/budgets/budget-master-heads';
import {
  GitMerge,
  Layers,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ArrowRight,
  Sparkles,
  RefreshCw,
  Shield,
  Download,
  Upload,
  Trash2,
  Search,
  FileSpreadsheet,
  Check,
} from 'lucide-react';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectSeparator, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  TallyAccountMapping,
  getDisplayName,
  getStoredTallyAccountMappings,
  getDefaultTallyAccountMappings,
  saveTallyAccountMappings,
  approveTallyAccountMapping,
  rejectTallyAccountMapping,
  batchMatchTallyLedgers,
} from '@/lib/tally-account-identity-service';

// ─────────────────────────────────────────────────────────────────────────────
// Props
// ─────────────────────────────────────────────────────────────────────────────
interface TallyAccountIdentityCentreProps {
  importedLedgers?: Array<{ name: string; group?: string }>;
  onMappingComplete?: (mappings: TallyAccountMapping[]) => void;
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────
function ConfidencePill({ value }: { value: number }) {
  const pct = Math.round(value * 100);
  const color =
    pct >= 90
      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
      : pct >= 60
        ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
        : 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300';
  return (
    <span className={`text-[9px] font-black px-2 py-0.5 rounded-full uppercase ${color}`}>
      {pct}%
    </span>
  );
}

function StatusBadge({ status }: { status: TallyAccountMapping['status'] | 'proposed_new' }) {
  const map: Record<string, { label: string; cls: string }> = {
    auto_approved: { label: 'Active (1:1 Mapped)', cls: 'bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300' },
    approved: { label: 'Active (Mapped)', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' },
    pending_review: { label: 'Pending Review', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300' },
    rejected: { label: 'Rejected', cls: 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300' },
    proposed_new: { label: 'New Account', cls: 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300' },
  };
  const cfg = map[status] ?? { label: status, cls: 'bg-slate-100 text-slate-700' };
  return (
    <span className={`text-[9px] font-black px-2 py-0.5 rounded-full uppercase ${cfg.cls}`}>
      {cfg.label}
    </span>
  );
}

type TabKey = 'basic_mapping' | 'approval_matrix' | 'reconciliation';

// ─────────────────────────────────────────────────────────────────────────────
// Main Component
// ─────────────────────────────────────────────────────────────────────────────
export function TallyAccountIdentityCentre({
  importedLedgers = [],
  onMappingComplete,
}: TallyAccountIdentityCentreProps) {
  const { toast } = useToast();
  const { selectedFinancialYear } = useFinancialYear();
  const { branches = [], parties = [], bankDetails = [], fixedAssets = [], fiscalBudgets = [] } = useData();

  const [activeTab, setActiveTab] = useState<TabKey>('basic_mapping');
  const [mappings, setMappings] = useState<TallyAccountMapping[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [isAutoMapping, setIsAutoMapping] = useState(false);
  const [isImportingFile, setIsImportingFile] = useState(false);
  const [reconcFilter, setReconcFilter] = useState<'all' | 'matched' | 'unmatched'>('all');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const erpAccounts = useMemo(() => {
    const list: Array<{
      id: string;
      code: string;
      name: string;
      punjabiName?: string;
      category: 'Asset' | 'Liability' | 'Income' | 'Expense' | 'Equity';
      subCategory: string;
      groupSection?: 'BUDGET_HEADS' | 'BANK_ACCOUNTS' | 'BENEFICIARIES' | 'FIXED_ASSETS' | 'GENERAL_LEDGERS';
      currentBalance: number;
      openingBalance: number;
      balanceType: 'Dr' | 'Cr';
      isActive: boolean;
      createdAt: string;
      updatedAt: string;
    }> = [];

    // 1. SGPC Approved Budget Heads (from Budget Management) & Official Master Catalog Heads
    const localBudgets = getLocalBudgets();
    const approvedHeadCodeSet = new Set<string>();
    const approvedHeadNameSet = new Set<string>();

    // 1a. Prioritize Authentic Approved Budget Heads from Budget Management (active/approved budget)
    localBudgets.forEach(doc => {
      const isApprovedOrActive = ['APPROVED', 'REGISTERED', 'ACTIVE'].includes(String(doc.status || '').toUpperCase());
      if (doc.heads && doc.heads.length > 0) {
        doc.heads.forEach(h => {
          const hName = h.englishName || h.punjabiName;
          const approvedAmt = Number(h.approvedAmount || h.proposedAmount || 0);
          if (hName && (isApprovedOrActive || approvedAmt > 0)) {
            if (h.headCode) approvedHeadCodeSet.add(h.headCode.toUpperCase());
            approvedHeadNameSet.add(hName.toLowerCase());
            list.push({
              id: `acc-${h.headId}`,
              code: h.headCode || 'BUDGET',
              name: hName,
              punjabiName: h.punjabiName,
              category: h.category === 'income' ? 'Income' : 'Expense',
              subCategory: `Budget Management (${doc.financialYear || selectedFinancialYear || 'Approved'})`,
              groupSection: 'BUDGET_HEADS',
              currentBalance: approvedAmt,
              openingBalance: Number(h.openingAmount || 0),
              balanceType: h.category === 'income' ? 'Cr' : 'Dr',
              isActive: true,
              createdAt: doc.preparationDate || '2026-04-01T00:00:00.000Z',
              updatedAt: doc.preparationDate || '2026-04-01T00:00:00.000Z',
            });
          }
        });
      }
    });

    // 1b. Additional Fiscal Budgets from Context
    (fiscalBudgets || []).forEach((b: any) => {
      const bHead = b.headName || b.name || b.budgetHead;
      if (bHead && !list.some(existing => existing.name.toLowerCase() === bHead.toLowerCase())) {
        if (b.headCode) approvedHeadCodeSet.add(b.headCode.toUpperCase());
        approvedHeadNameSet.add(bHead.toLowerCase());
        list.push({
          id: b.id || `budget-${b.headCode || Math.random().toString(36).slice(2, 6)}`,
          code: b.headCode || b.code || 'BUDGET',
          name: `${bHead} [Session ${b.financialYear || selectedFinancialYear || 'Approved'}]`,
          punjabiName: b.punjabiName,
          category: b.category === 'Income' ? 'Income' : 'Expense',
          subCategory: 'Approved Session Budget Head',
          groupSection: 'BUDGET_HEADS',
          currentBalance: Number(b.approvedBudget || b.allocatedAmount || 0),
          openingBalance: 0,
          balanceType: b.category === 'Income' ? 'Cr' : 'Dr',
          isActive: b.status ? b.status.toLowerCase() === 'approved' : true,
          createdAt: b.createdAt || '2026-04-01T00:00:00.000Z',
          updatedAt: b.updatedAt || '2026-04-01T00:00:00.000Z',
        });
      }
    });

    // 1c. All Other Standard SGPC Master Account Heads (Available for manual mapping override)
    SGPC_OFFICIAL_ACCOUNT_HEADS.forEach(h => {
      const alreadyInApproved = (h.headCode && approvedHeadCodeSet.has(h.headCode.toUpperCase())) ||
        approvedHeadNameSet.has(h.englishName.toLowerCase());
      if (!alreadyInApproved) {
        list.push({
          id: `acc-${h.headId}`,
          code: h.headCode,
          name: h.englishName,
          punjabiName: h.punjabiName,
          category: h.category === 'income' ? 'Income' : 'Expense',
          subCategory: h.subCategory || (h.category === 'income' ? 'Institutional Revenue' : 'Operating Expense'),
          groupSection: 'BUDGET_HEADS',
          currentBalance: 0,
          openingBalance: 0,
          balanceType: h.category === 'income' ? 'Cr' : 'Dr',
          isActive: true,
          createdAt: '2026-04-01T00:00:00.000Z',
          updatedAt: '2026-04-01T00:00:00.000Z',
        });
      }
    });

    // 2. Real Institutional Bank Accounts (from DataContext and localStorage)
    bankDetails.forEach((b: any) => {
      const bName = b.bankName ? `${b.bankName} (${b.accountNumber?.slice(-4) || 'A/c'})` : b.name;
      if (bName && !list.some(existing => existing.name.toLowerCase() === bName.toLowerCase())) {
        list.push({
          id: b.id || `bank-${b.accountNumber || Math.random().toString(36).slice(2, 6)}`,
          code: b.ifscCode || 'BANK',
          name: bName,
          category: 'Asset',
          subCategory: 'Bank Accounts',
          groupSection: 'BANK_ACCOUNTS',
          currentBalance: Number(b.balance || 0),
          openingBalance: Number(b.openingBalance || 0),
          balanceType: 'Dr',
          isActive: true,
          createdAt: '2026-04-01T00:00:00.000Z',
          updatedAt: '2026-04-01T00:00:00.000Z',
        });
      }
    });

    if (typeof window !== 'undefined') {
      try {
        const banksRaw = localStorage.getItem('sgpc_bank_accounts_v1') || localStorage.getItem('sgpc_bank_details');
        if (banksRaw) {
          const banks = JSON.parse(banksRaw);
          if (Array.isArray(banks)) {
            banks.forEach((b: any) => {
              const bName = b.bankName ? `${b.bankName} (${b.accountNumber?.slice(-4) || 'A/c'})` : b.name;
              if (bName && !list.some(existing => existing.name.toLowerCase() === bName.toLowerCase())) {
                list.push({
                  id: b.id || `bank-${b.accountNumber || Math.random().toString(36).slice(2, 6)}`,
                  code: b.ifscCode || 'BANK',
                  name: bName,
                  category: 'Asset',
                  subCategory: 'Bank Accounts',
                  groupSection: 'BANK_ACCOUNTS',
                  currentBalance: Number(b.balance || 0),
                  openingBalance: Number(b.openingBalance || 0),
                  balanceType: 'Dr',
                  isActive: true,
                  createdAt: '2026-04-01T00:00:00.000Z',
                  updatedAt: '2026-04-01T00:00:00.000Z',
                });
              }
            });
          }
        }
      } catch (e) {
        // fallback
      }
    }

    // 3. Beneficiaries, Vendors, Contractors & Grants
    parties.forEach((p: any) => {
      const pName = p.name ? `${p.name} (${p.type || 'Beneficiary'})` : '';
      if (pName && !list.some(existing => existing.name.toLowerCase() === p.name.toLowerCase())) {
        list.push({
          id: p.id || `party-${Math.random().toString(36).slice(2, 6)}`,
          code: p.gstin || p.pan || 'BENEFICIARY',
          name: pName,
          category: p.nature === 'Income' ? 'Income' : 'Liability',
          subCategory: p.type === 'Grant' ? 'Grants & Special Projects' : 'Advance Beneficiaries & Parties',
          groupSection: 'BENEFICIARIES',
          currentBalance: Number(p.utilizedAmount || p.preapprovedAmount || 0),
          openingBalance: 0,
          balanceType: 'Cr',
          isActive: p.isActive !== false,
          createdAt: '2026-04-01T00:00:00.000Z',
          updatedAt: '2026-04-01T00:00:00.000Z',
        });
      }
    });

    // 4. Fixed Assets & Capital Infrastructure
    fixedAssets.forEach((fa: any) => {
      const aName = fa.assetName || fa.name;
      if (aName && !list.some(existing => existing.name.toLowerCase() === aName.toLowerCase())) {
        list.push({
          id: fa.id || `asset-${Math.random().toString(36).slice(2, 6)}`,
          code: fa.assetCode || 'FA',
          name: `${aName} (Fixed Asset)`,
          category: 'Asset',
          subCategory: 'Fixed Assets & Campus Infrastructure',
          groupSection: 'FIXED_ASSETS',
          currentBalance: Number(fa.purchaseCost || fa.currentValue || 0),
          openingBalance: Number(fa.purchaseCost || 0),
          balanceType: 'Dr',
          isActive: true,
          createdAt: '2026-04-01T00:00:00.000Z',
          updatedAt: '2026-04-01T00:00:00.000Z',
        });
      }
    });

    // 5. Stored General Ledger accounts
    const stored = getStoredAccounts();
    stored.forEach(a => {
      if (!list.some(existing => existing.id === a.id || existing.name.toLowerCase() === a.name.toLowerCase())) {
        list.push({
          ...a,
          groupSection: 'GENERAL_LEDGERS',
          updatedAt: (a as any).updatedAt || a.createdAt || '2026-04-01T00:00:00.000Z',
        });
      }
    });

    return list;
  }, [bankDetails, parties, fixedAssets]);

  // Sync with imported ledgers from Step 1 automatically so user NEVER needs to upload twice
  const syncedRef = useRef<string>('');

  useEffect(() => {
    if (importedLedgers && importedLedgers.length > 0) {
      const signature = importedLedgers.map(l => l.name).join('|');
      if (syncedRef.current === signature) return;
      syncedRef.current = signature;

      // Resolve through the shared identity engine so approved budget heads and
      // saved aliases decide the mapping — never a name invented here.
      const synced = batchMatchTallyLedgers(
        importedLedgers,
        erpAccounts,
        branches[0]?.id ?? 'main',
        selectedFinancialYear || 'ALL'
      );

      saveTallyAccountMappings(synced);
      setMappings(synced);
      onMappingComplete?.(synced);
    } else {
      const stored = getStoredTallyAccountMappings();
      setMappings(stored);
    }
  }, [importedLedgers, erpAccounts, branches, selectedFinancialYear, onMappingComplete]);

  // ── Search & Filter ────────────────────────────────────────────────────────
  const filteredMappings = useMemo(() => {
    return mappings.filter((m) => {
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch = !q ||
        m.tallyLedgerName.toLowerCase().includes(q) ||
        (m.tallyGroup && m.tallyGroup.toLowerCase().includes(q)) ||
        (m.erpAccountName && m.erpAccountName.toLowerCase().includes(q)) ||
        (m.erpBudgetHeadName && m.erpBudgetHeadName.toLowerCase().includes(q));

      const statusOk = statusFilter === 'all' || m.status === statusFilter;
      return matchesSearch && statusOk;
    });
  }, [mappings, searchQuery, statusFilter]);

  const pendingMappings = useMemo(
    () => mappings.filter((m) => m.status === 'pending_review' || m.matchType === 'proposed_new'),
    [mappings]
  );

  // ── Import Basic Mapping File (Excel / CSV / XML) ──────────────────────────
  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsImportingFile(true);
    try {
      const fileName = file.name.toLowerCase();
      const imported: Array<{ tallyLedger: string; erpHead?: string; group?: string }> = [];

      if (fileName.endsWith('.xml')) {
        const text = await file.text();
        const ledgerBlocks = text.match(/<LEDGER[\s\S]*?<\/LEDGER>/gi) || [];

        if (ledgerBlocks.length > 0) {
          for (const block of ledgerBlocks) {
            const nameMatch = block.match(/NAME="([^"]+)"/i) || block.match(/<NAME>([^<]+)<\/NAME>/i);
            const parentMatch = block.match(/<PARENT>([^<]+)<\/PARENT>/i);
            if (nameMatch && nameMatch[1]) {
              const name = nameMatch[1].trim();
              if (name) {
                imported.push({
                  tallyLedger: name,
                  erpHead: name,
                  group: parentMatch ? parentMatch[1].trim() : 'General Ledger',
                });
              }
            }
          }
        } else {
          // Fallback: match any <NAME> tags
          const names = Array.from(text.matchAll(/<NAME>([^<]+)<\/NAME>/gi)).map(m => m[1].trim());
          const uniqueNames = [...new Set(names)].filter(Boolean);
          for (const name of uniqueNames) {
            imported.push({ tallyLedger: name, erpHead: name, group: 'General Ledger' });
          }
        }
      } else {
        // Excel (.xlsx, .xls) or CSV
        const arrayBuffer = await file.arrayBuffer();
        const workbook = XLSX.read(arrayBuffer, { type: 'array' });
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];
        const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet);

        for (const row of rows) {
          const keys = Object.keys(row);
          if (keys.length === 0) continue;

          const tallyKey = keys.find(k => /tally.*ledger|ledger.*name|^ledger$|^account$/i.test(k)) || keys[0];
          const erpKey = keys.find(k => /erp.*account|budget.*head|mapped.*head|^head$|^sgpc|mapped/i.test(k)) || (keys.length > 1 ? keys[1] : undefined);
          const groupKey = keys.find(k => /group|parent|category|nature/i.test(k));

          const rawLedger = String(row[tallyKey] || '').trim();
          if (!rawLedger) continue;

          const rawErpHead = erpKey ? String(row[erpKey] || '').trim() : rawLedger;
          const rawGroup = groupKey ? String(row[groupKey] || '').trim() : 'General Ledger';

          imported.push({
            tallyLedger: rawLedger,
            erpHead: rawErpHead || rawLedger,
            group: rawGroup,
          });
        }
      }

      if (imported.length === 0) {
        throw new Error('No valid ledger records found in the selected file.');
      }

      const existing = getStoredTallyAccountMappings();
      const existingMap = new Map(existing.map(m => [m.tallyLedgerName.toLowerCase(), m]));

      const now = new Date().toISOString();

      for (const item of imported) {
        const key = item.tallyLedger.toLowerCase();
        const existingEntry = existingMap.get(key);
        const mappedHeadName = item.erpHead || item.tallyLedger;
        const matchedAccount = erpAccounts.find(a => a.name.toLowerCase() === mappedHeadName.toLowerCase());

        const newMapping: TallyAccountMapping = {
          id: existingEntry?.id || `tally-map-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          tallyLedgerName: item.tallyLedger,
          tallyGroup: item.group || existingEntry?.tallyGroup || 'General Ledger',
          erpAccountId: matchedAccount?.id || existingEntry?.erpAccountId || `acc-${item.tallyLedger.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
          erpAccountName: mappedHeadName,
          erpAccountCode: matchedAccount?.code || existingEntry?.erpAccountCode || '',
          erpBudgetHeadName: mappedHeadName,
          confidence: 1.0,
          matchType: 'manual',
          status: 'approved',
          branchId: branches[0]?.id ?? 'main',
          financialYear: selectedFinancialYear || 'ALL',
          createdAt: existingEntry?.createdAt || now,
          updatedAt: now,
        };

        existingMap.set(key, newMapping);
      }

      const updatedMappings = Array.from(existingMap.values());
      saveTallyAccountMappings(updatedMappings);
      setMappings(updatedMappings);
      onMappingComplete?.(updatedMappings);

      toast({
        title: '✨ Basic Mapping Imported Successfully',
        description: `Imported ${imported.length} ledger mapping(s) from ${file.name}. All ledgers are actively mapped 1:1.`,
      });
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Import Failed',
        description: (err instanceof Error ? err.message : String(err)) || 'Could not parse basic mapping file.',
      });
    } finally {
      setIsImportingFile(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // ── Download Basic Mapping Template ───────────────────────────────────────
  const handleDownloadTemplate = () => {
    const templateData = [
      {
        'Tally Ledger Name': 'Electricity Expenses',
        'Mapped Institutional Budget Head': 'Electricity Charges',
        'Tally Group': 'Indirect Expenses',
      },
      {
        'Tally Ledger Name': 'Staff Salaries',
        'Mapped Institutional Budget Head': 'Staff Salaries',
        'Tally Group': 'Indirect Expenses',
      },
      {
        'Tally Ledger Name': 'Punjab National Bank A/c 1092',
        'Mapped Institutional Budget Head': 'PNB Bank Account',
        'Tally Group': 'Bank Accounts',
      },
      {
        'Tally Ledger Name': 'Cash',
        'Mapped Institutional Budget Head': 'Cash in Hand',
        'Tally Group': 'Cash-in-Hand',
      },
      {
        'Tally Ledger Name': 'Student Fee Collection',
        'Mapped Institutional Budget Head': 'Tuition Fee Income',
        'Tally Group': 'Direct Income',
      },
      {
        'Tally Ledger Name': 'Building Maintenance',
        'Mapped Institutional Budget Head': 'Campus Repairs & Maintenance',
        'Tally Group': 'Indirect Expenses',
      },
    ];

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(templateData);
    XLSX.utils.book_append_sheet(wb, ws, 'Basic Ledger Mapping');
    XLSX.writeFile(wb, 'SGPC_Tally_Basic_Mapping_Template.xlsx');

    toast({
      title: 'Template Downloaded',
      description: 'SGPC_Tally_Basic_Mapping_Template.xlsx is ready for editing.',
    });
  };

  // ── Apply Basic 1:1 Auto-Map ──────────────────────────────────────────────
  const handleApplyBasic1to1 = useCallback(() => {
    const sourceLedgers = importedLedgers.length > 0
      ? importedLedgers
      : mappings.map(m => ({ name: m.tallyLedgerName, group: m.tallyGroup }));

    // Fallback: If no ledgers loaded yet, automatically seed from institutional Chart of Accounts
    if (sourceLedgers.length === 0) {
      const defaultSeeds = getDefaultTallyAccountMappings(branches[0]?.id ?? 'main', selectedFinancialYear || 'ALL');
      saveTallyAccountMappings(defaultSeeds);
      setMappings(defaultSeeds);
      onMappingComplete?.(defaultSeeds);
      toast({
        title: 'Basic 1:1 Mapping Applied',
        description: `Auto-mapped ${defaultSeeds.length} standard SGPC Ledger Chart of Accounts heads directly 1:1.`,
      });
      return;
    }

    const now = new Date().toISOString();
    const updated: TallyAccountMapping[] = sourceLedgers.map(l => {
      const matchedAccount = erpAccounts.find(a => a.name.toLowerCase() === l.name.toLowerCase());
      return {
        id: `tally-map-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        tallyLedgerName: l.name,
        tallyGroup: l.group || 'General Ledger',
        erpAccountId: matchedAccount?.id || `acc-${l.name.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
        erpAccountName: l.name,
        erpAccountCode: matchedAccount?.code || '',
        erpBudgetHeadName: l.name,
        confidence: 1.0,
        matchType: 'exact',
        status: 'approved',
        branchId: branches[0]?.id ?? 'main',
        financialYear: selectedFinancialYear || 'ALL',
        createdAt: now,
        updatedAt: now,
      };
    });

    saveTallyAccountMappings(updated);
    setMappings(updated);
    onMappingComplete?.(updated);
    toast({
      title: 'Basic 1:1 Mapping Applied',
      description: `Mapped ${updated.length} Tally ledger(s) directly 1:1 to SGPC Ledger Chart of Accounts. All accounts confirmed.`,
    });
  }, [importedLedgers, mappings, erpAccounts, branches, selectedFinancialYear, toast, onMappingComplete]);

  // ── Clear All Stored / Mock Mappings ───────────────────────────────────────
  const handleClearAllMappings = () => {
    saveTallyAccountMappings([]);
    setMappings([]);
    onMappingComplete?.([]);
    toast({
      title: 'Mappings Cleared',
      description: 'All sample and stored ledger mappings have been removed. You have a fresh slate.',
    });
  };

  // ── Delete Single Row ─────────────────────────────────────────────────────
  const handleDeleteRow = (id: string) => {
    const updated = mappings.filter(m => m.id !== id);
    saveTallyAccountMappings(updated);
    setMappings(updated);
    onMappingComplete?.(updated);
    toast({
      title: 'Mapping Removed',
      description: 'The selected ledger mapping has been deleted.',
    });
  };

  // ── Update Mapping for a row ──────────────────────────────────────────────
  const handleUpdateMapping = (id: string, newHeadName: string) => {
    const account = erpAccounts.find(a => a.id === newHeadName || a.name === newHeadName);
    const updated = mappings.map(m => {
      if (m.id !== id) return m;
      return {
        ...m,
        erpAccountId: account?.id || `acc-${newHeadName.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
        erpAccountName: account?.name || newHeadName,
        erpAccountCode: account?.code || '',
        erpBudgetHeadName: account?.name || newHeadName,
        status: 'approved' as const,
        matchType: 'manual' as const,
        updatedAt: new Date().toISOString(),
      };
    });
    saveTallyAccountMappings(updated);
    setMappings(updated);
    onMappingComplete?.(updated);
    toast({ title: 'Mapping Updated', description: `Mapped to ${account?.name || newHeadName}.` });
  };

  // ── Approve All Exact (for approval matrix) ────────────────────────────────
  const handleApproveAllExact = useCallback(() => {
    const updated = mappings.map((m) =>
      m.status === 'pending_review'
        ? { ...m, status: 'approved' as const, approvedBy: 'admin', approvedAt: new Date().toISOString(), updatedAt: new Date().toISOString() }
        : m
    );
    saveTallyAccountMappings(updated);
    setMappings(updated);
    toast({ title: 'Batch Approved', description: 'All pending ledger mappings approved.' });
  }, [mappings, toast]);

  // ── Tab items ─────────────────────────────────────────────────────────────
  const tabs: { key: TabKey; label: string; icon: React.ReactNode; count?: number }[] = [
    { key: 'basic_mapping', label: 'Basic Ledger Mapping', icon: <GitMerge className="h-3.5 w-3.5" />, count: mappings.length },
    { key: 'approval_matrix', label: 'Approval Matrix (Advanced)', icon: <AlertTriangle className="h-3.5 w-3.5" />, count: pendingMappings.length },
    { key: 'reconciliation', label: 'Reconciliation Status', icon: <Shield className="h-3.5 w-3.5" /> },
  ];

  return (
    <Card className="rounded-[2.5rem] border shadow-2xl overflow-hidden bg-white dark:bg-slate-900">
      {/* Hidden File Input for Basic Mapping Import */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleImportFile}
        accept=".xlsx,.xls,.csv,.xml"
        className="hidden"
      />

      {/* ── Header ── */}
      <CardHeader className="bg-slate-50 dark:bg-slate-950/50 border-b p-6 sm:p-7">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <div className="p-2.5 rounded-2xl bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300">
                <GitMerge className="h-6 w-6" />
              </div>
              <div>
                <CardTitle className="text-xl font-black text-slate-900 dark:text-slate-100">
                  Basic Ledger Mapping &amp; Chart of Accounts Linker
                </CardTitle>
                <CardDescription className="text-xs text-slate-600 dark:text-slate-400">
                  Direct 1:1 Tally Ledger mapping to SGPC Budget Heads. Import your mapping directly from Excel, CSV, or Tally XML without approval bottlenecks.
                </CardDescription>
              </div>
            </div>
          </div>

          {/* Top Action Bar */}
          <div className="flex items-center gap-2 flex-wrap">
            <Button
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              disabled={isImportingFile}
              className="rounded-xl font-black text-xs bg-orange-600 hover:bg-orange-700 text-white gap-1.5 shadow-sm h-9 px-3.5"
            >
              <Upload className="h-3.5 w-3.5" />
              Import Basic Mapping (Excel/CSV/XML)
            </Button>

            <Button
              size="sm"
              variant="outline"
              onClick={handleApplyBasic1to1}
              className="rounded-xl font-bold text-xs border-slate-300 hover:bg-slate-100 text-slate-800 dark:text-slate-200 gap-1.5 h-9 px-3.5"
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-500" />
              Auto-Map 1:1 All
            </Button>

            <Button
              size="sm"
              variant="outline"
              onClick={handleDownloadTemplate}
              className="rounded-xl font-bold text-xs border-slate-300 hover:bg-slate-100 text-slate-700 dark:text-slate-300 gap-1.5 h-9 px-3"
            >
              <Download className="h-3.5 w-3.5 text-emerald-600" />
              Download Template
            </Button>

            {mappings.length > 0 && (
              <Button
                size="sm"
                variant="ghost"
                onClick={handleClearAllMappings}
                className="rounded-xl font-bold text-xs text-rose-600 hover:bg-rose-50 hover:text-rose-700 gap-1 h-9 px-2.5"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear All
              </Button>
            )}
          </div>
        </div>

        {/* Summary Stat Badges */}
        <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
          <Badge variant="outline" className="border-emerald-300 text-emerald-700 bg-emerald-50 dark:bg-emerald-950 font-bold px-3 py-1">
            <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" /> {mappings.length} Total Ledgers Mapped
          </Badge>
          <Badge variant="outline" className="border-indigo-300 text-indigo-700 bg-indigo-50 dark:bg-indigo-950 font-bold px-3 py-1">
            <Check className="mr-1.5 h-3.5 w-3.5" /> Direct 1:1 Mapping Mode
          </Badge>
          {pendingMappings.length > 0 && (
            <Badge variant="outline" className="border-amber-300 text-amber-700 bg-amber-50 dark:bg-amber-950 font-bold px-3 py-1">
              <AlertTriangle className="mr-1.5 h-3.5 w-3.5" /> {pendingMappings.length} Pending Review
            </Badge>
          )}
        </div>

        {/* Tab Switcher */}
        <div className="mt-5 flex gap-1 border-b border-slate-200 dark:border-slate-700">
          {tabs.map((t) => (
            <button
              key={t.key}
              onClick={() => setActiveTab(t.key)}
              className={`flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold rounded-t-xl transition-colors border-b-2 ${activeTab === t.key
                ? 'border-orange-600 text-orange-600 bg-orange-50/50 dark:bg-orange-950/20'
                : 'border-transparent text-muted-foreground hover:text-foreground hover:bg-muted/50'
                }`}
            >
              {t.icon}
              {t.label}
              {t.count !== undefined && (
                <span className="ml-1 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-full px-1.5 py-0.5 text-[9px] font-black">
                  {t.count}
                </span>
              )}
            </button>
          ))}
        </div>
      </CardHeader>

      <CardContent className="p-0">
        {/* ══════════════════════════════════════════════════════════════════
            TAB 1: BASIC LEDGER MAPPING (Standard & Simple)
        ══════════════════════════════════════════════════════════════════ */}
        {activeTab === 'basic_mapping' && (
          <div className="space-y-0">
            {/* Search & Filter Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-3.5 border-b bg-slate-50/60 dark:bg-slate-900/40">
              <div className="relative flex-1 min-w-[240px] max-w-md">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search Tally Ledger or Mapped Head..."
                  className="pl-9 h-9 text-xs rounded-xl border-slate-200 bg-white dark:bg-slate-900"
                />
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-500">
                  Showing {filteredMappings.length} of {mappings.length} Ledgers
                </span>
              </div>
            </div>

            {filteredMappings.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 px-6 gap-3 text-center">
                <div className="h-16 w-16 rounded-3xl bg-orange-50 dark:bg-orange-950/50 flex items-center justify-center text-orange-600 mb-2 shadow-inner">
                  <FileSpreadsheet className="h-8 w-8" />
                </div>
                <h4 className="text-base font-black text-slate-900 dark:text-slate-100">
                  {mappings.length === 0 ? 'No Ledger Mappings Configured Yet' : 'No Mappings Matched Search'}
                </h4>
                <p className="text-xs text-slate-500 max-w-md leading-relaxed">
                  {mappings.length === 0
                    ? 'Import your Tally ledger mapping directly using an Excel (.xlsx, .csv) or Tally XML export file, or download our template.'
                    : 'Try clearing your search query to see all configured ledger mappings.'}
                </p>
                {mappings.length === 0 && (
                  <div className="flex items-center gap-2 mt-3">
                    <Button
                      onClick={() => fileInputRef.current?.click()}
                      className="rounded-xl font-black text-xs bg-orange-600 hover:bg-orange-700 text-white gap-1.5 h-9 px-4"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      Import Basic Mapping File
                    </Button>
                    <Button
                      variant="outline"
                      onClick={handleDownloadTemplate}
                      className="rounded-xl font-bold text-xs gap-1.5 h-9 px-4"
                    >
                      <Download className="h-3.5 w-3.5 text-emerald-600" />
                      Download Excel Template
                    </Button>
                  </div>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-100/70 dark:bg-slate-800/60 border-b text-[10px] uppercase font-black tracking-wider text-slate-600 dark:text-slate-400">
                      <th className="p-3.5 pl-6 w-12">#</th>
                      <th className="p-3.5">Tally Ledger Name</th>
                      <th className="p-3.5">Tally Group</th>
                      <th className="p-3.5 text-center w-8"></th>
                      <th className="p-3.5">Mapped Institutional Budget Head / Account</th>
                      <th className="p-3.5">Status</th>
                      <th className="p-3.5 pr-6 text-right w-28">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredMappings.map((m, idx) => (
                      <tr key={m.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition-colors">
                        <td className="p-3.5 pl-6 font-mono text-slate-400 font-bold">{idx + 1}</td>
                        <td className="p-3.5 font-bold text-slate-900 dark:text-slate-100">
                          {m.tallyLedgerName}
                        </td>
                        <td className="p-3.5">
                          <Badge variant="outline" className="text-[10px] font-medium border-slate-200 text-slate-600 bg-slate-50">
                            {m.tallyGroup || 'General Ledger'}
                          </Badge>
                        </td>
                        <td className="p-3.5 text-center text-slate-400">
                          <ArrowRight className="h-3.5 w-3.5 inline text-orange-500" />
                        </td>
                        <td className="p-3.5">
                          {(() => {
                            const matchedAcc = erpAccounts.find(
                              (a) =>
                                a.id === m.erpAccountId ||
                                (a.code && m.erpAccountCode && a.code.toLowerCase() === m.erpAccountCode.toLowerCase()) ||
                                a.name.toLowerCase() === (m.erpAccountName || '').toLowerCase() ||
                                a.name.toLowerCase() === m.tallyLedgerName.toLowerCase() ||
                                (a.id.replace(/^acc-/, '') === m.erpAccountId?.replace(/^acc-/, ''))
                            );
                            const currentValue = matchedAcc ? matchedAcc.id : m.tallyLedgerName;
                            const displayLabel = matchedAcc
                              ? `${matchedAcc.name}${matchedAcc.code ? ` (${matchedAcc.code})` : ''}`
                              : (m.erpAccountName || m.tallyLedgerName);

                            // Calculate top probable SGPC budget head suggestions based on Tally ledger name & group
                            const budgetHeads = erpAccounts.filter(a => a.groupSection === 'BUDGET_HEADS');
                            const normalizeWord = (w: string) =>
                              w.toLowerCase()
                                .replace(/(ing|tion|ed|ers?|s)$/, '')
                                .trim();

                            const cleanLedgerWords = m.tallyLedgerName
                              .toLowerCase()
                              .replace(/\b(a\/c|ac|account|exp|expenses|fund|charges|ledger|dr|cr)\b/g, ' ')
                              .replace(/[^a-z0-9]/g, ' ')
                              .split(/\s+/)
                              .filter(w => w.length >= 2)
                              .map(normalizeWord);

                            const groupWords = (m.tallyGroup || '')
                              .toLowerCase()
                              .replace(/\b(indirect|direct|expenses|incomes|account|primary)\b/g, ' ')
                              .replace(/[^a-z0-9]/g, ' ')
                              .split(/\s+/)
                              .filter(w => w.length >= 2)
                              .map(normalizeWord);

                            // Synonyms dictionary for accounting ledger words
                            const SYNONYMS: Record<string, string[]> = {
                              build: ['construct', 'civil', 'renovat', 'hostel', 'mainten', 'repair', 'structur'],
                              construct: ['build', 'civil', 'renovat', 'hostel', 'repair'],
                              civil: ['build', 'construct', 'renovat', 'repair'],
                              salari: ['staff', 'pay', 'allow', 'remuner', 'epf', 'welfar'],
                              staff: ['salari', 'pay', 'allow', 'remuner'],
                              power: ['electr', 'solar', 'energi', 'util', 'generat'],
                              electr: ['power', 'solar', 'energi', 'util', 'generat'],
                              diesel: ['generat', 'fuel', 'vehicl', 'bu'],
                              stationeri: ['print', 'regist', 'paper', 'comput'],
                              print: ['stationeri', 'regist', 'literatur'],
                              fee: ['tuit', 'admiss', 'annual', 'student'],
                              langar: ['provis', 'flour', 'dairi', 'ration', 'milk'],
                              comput: ['it', 'softwar', 'digit', 'system'],
                            };

                            const scoredBudgetHeads = budgetHeads.map(head => {
                              const headNameNorm = head.name.toLowerCase();
                              const headCodeNorm = (head.code || '').toLowerCase();
                              const headCombined = `${headNameNorm} ${headCodeNorm}`;
                              let score = 0;

                              // Exact phrase match
                              const rawLedgerLower = m.tallyLedgerName.toLowerCase().replace(/\b(a\/c|ac)\b/g, '').trim();
                              if (rawLedgerLower.length >= 3 && (headNameNorm.includes(rawLedgerLower) || rawLedgerLower.includes(headNameNorm))) {
                                score += 100;
                              }

                              for (const word of cleanLedgerWords) {
                                if (word.length < 2) continue;
                                if (headCombined.includes(word)) {
                                  score += 35;
                                } else {
                                  if (headCombined.split(/\s+/).some(hw => hw.startsWith(word) || word.startsWith(hw))) {
                                    score += 20;
                                  }
                                }
                                const syns = SYNONYMS[word] || [];
                                for (const syn of syns) {
                                  if (headCombined.includes(syn)) {
                                    score += 25;
                                  }
                                }
                              }

                              for (const gWord of groupWords) {
                                if (gWord.length >= 2 && headCombined.includes(gWord)) {
                                  score += 10;
                                }
                              }

                              // Priority bonus for heads approved in Budget Management
                              if (head.subCategory?.includes('Budget Management') || head.currentBalance > 0) {
                                score += 15;
                              }

                              return { head, score };
                            });

                            // Top 5 probable suggested heads (sorted descending)
                            const topMatches = scoredBudgetHeads
                              .filter(item => item.score > 0)
                              .sort((a, b) => b.score - a.score)
                              .slice(0, 5)
                              .map(item => item.head);

                            // Always guarantee top 5 suggestions
                            const probableHeads = [...topMatches];
                            if (probableHeads.length < 5) {
                              for (const h of budgetHeads) {
                                if (!probableHeads.some(p => p.id === h.id)) {
                                  probableHeads.push(h);
                                  if (probableHeads.length >= 5) break;
                                }
                              }
                            }

                            // Approved heads from Budget Management (excluding top 5 suggestions)
                            const approvedBudgetHeads = budgetHeads.filter(
                              h => (h.subCategory?.includes('Budget Management') || h.currentBalance > 0) &&
                                !probableHeads.some(p => p.id === h.id)
                            );

                            // Other standard master heads (excluding top 5 and approved)
                            const otherMasterHeads = budgetHeads.filter(
                              h => !probableHeads.some(p => p.id === h.id) &&
                                !approvedBudgetHeads.some(a => a.id === h.id)
                            );

                            return (
                              <Select
                                value={currentValue}
                                onValueChange={(val) => handleUpdateMapping(m.id, val)}
                              >
                                <SelectTrigger className="h-8 w-full max-w-sm text-xs font-bold rounded-xl border-slate-300 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 shadow-2xs">
                                  <SelectValue placeholder={displayLabel || "Select SGPC Ledger Head"}>
                                    {displayLabel}
                                  </SelectValue>
                                </SelectTrigger>
                                <SelectContent className="max-h-72">
                                  <SelectItem value={m.tallyLedgerName} className="text-xs font-black text-orange-600 bg-orange-50/50 mb-1">
                                    Direct 1:1 Auto-Sync: {m.tallyLedgerName}
                                  </SelectItem>

                                  {/* Section 0: Top 5 Probable Suggested Heads */}
                                  {probableHeads.length > 0 && (
                                    <SelectGroup>
                                      <SelectLabel className="text-[10px] font-black uppercase text-amber-700 tracking-wider bg-amber-50/80 dark:bg-amber-950/40 py-1 px-2 rounded-md my-1 flex items-center gap-1.5 border border-amber-200/60 dark:border-amber-800/60">
                                        ✨ Probable Approved Budget Heads (Top {probableHeads.length} Matches)
                                      </SelectLabel>
                                      {probableHeads.map(acc => (
                                        <SelectItem key={`sugg-${acc.id}`} value={acc.id} className="text-xs font-bold text-amber-950 dark:text-amber-100 bg-amber-50/30">
                                          ⭐ {acc.name} {acc.code ? `(${acc.code})` : ''}
                                        </SelectItem>
                                      ))}
                                    </SelectGroup>
                                  )}

                                  {/* Section 1: Approved Budget Heads from Budget Management */}
                                  {approvedBudgetHeads.length > 0 && (
                                    <SelectGroup>
                                      <SelectLabel className="text-[10px] font-black uppercase text-emerald-700 tracking-wider bg-emerald-50/70 py-1 px-2 rounded-md my-1">
                                        🏛️ Approved Budget Heads (from Budget Management)
                                      </SelectLabel>
                                      {approvedBudgetHeads.map(acc => (
                                        <SelectItem key={acc.id} value={acc.id} className="text-xs font-medium text-emerald-950 dark:text-emerald-100">
                                          {acc.name} {acc.code ? `(${acc.code})` : ''}
                                        </SelectItem>
                                      ))}
                                    </SelectGroup>
                                  )}

                                  {/* Section 2: Other Master Budget Heads (Select to Override) */}
                                  {otherMasterHeads.length > 0 && (
                                    <SelectGroup>
                                      <SelectLabel className="text-[10px] font-black uppercase text-blue-700 tracking-wider bg-blue-50/70 py-1 px-2 rounded-md my-1">
                                        📋 Other Master Budget Heads (Select to Override)
                                      </SelectLabel>
                                      {otherMasterHeads.map(acc => (
                                        <SelectItem key={acc.id} value={acc.id} className="text-xs font-medium">
                                          {acc.name} {acc.code ? `(${acc.code})` : ''}
                                        </SelectItem>
                                      ))}
                                    </SelectGroup>
                                  )}

                                  {/* Section 3: Real Institutional Bank Accounts */}
                                  <SelectGroup>
                                    <SelectLabel className="text-[10px] font-black uppercase text-teal-700 tracking-wider bg-teal-50/70 py-1 px-2 rounded-md my-1">
                                      🏦 Institutional Bank &amp; Cash Accounts
                                    </SelectLabel>
                                    {erpAccounts.filter(a => a.groupSection === 'BANK_ACCOUNTS').map(acc => (
                                      <SelectItem key={acc.id} value={acc.id} className="text-xs font-medium">
                                        {acc.name} {acc.code ? `(${acc.code})` : ''}
                                      </SelectItem>
                                    ))}
                                  </SelectGroup>

                                  {/* Section 4: Beneficiaries, Vendors, Grants & Parties */}
                                  <SelectGroup>
                                    <SelectLabel className="text-[10px] font-black uppercase text-purple-700 tracking-wider bg-purple-50/70 py-1 px-2 rounded-md my-1">
                                      🤝 Beneficiaries, Parties &amp; Grants
                                    </SelectLabel>
                                    {erpAccounts.filter(a => a.groupSection === 'BENEFICIARIES').map(acc => (
                                      <SelectItem key={acc.id} value={acc.id} className="text-xs font-medium">
                                        {acc.name}
                                      </SelectItem>
                                    ))}
                                  </SelectGroup>

                                  {/* Section 4: Fixed Assets & Infrastructure */}
                                  <SelectGroup>
                                    <SelectLabel className="text-[10px] font-black uppercase text-amber-700 tracking-wider bg-amber-50/70 py-1 px-2 rounded-md my-1">
                                      🏢 Fixed Assets &amp; Infrastructure
                                    </SelectLabel>
                                    {erpAccounts.filter(a => a.groupSection === 'FIXED_ASSETS').map(acc => (
                                      <SelectItem key={acc.id} value={acc.id} className="text-xs font-medium">
                                        {acc.name}
                                      </SelectItem>
                                    ))}
                                  </SelectGroup>

                                  {/* Section 5: General Ledger Heads */}
                                  {erpAccounts.some(a => a.groupSection === 'GENERAL_LEDGERS') && (
                                    <SelectGroup>
                                      <SelectLabel className="text-[10px] font-black uppercase text-slate-700 tracking-wider bg-slate-100 py-1 px-2 rounded-md my-1">
                                        📁 General Ledger Heads
                                      </SelectLabel>
                                      {erpAccounts.filter(a => a.groupSection === 'GENERAL_LEDGERS').map(acc => (
                                        <SelectItem key={acc.id} value={acc.id} className="text-xs font-medium">
                                          {acc.name} {acc.code ? `(${acc.code})` : ''}
                                        </SelectItem>
                                      ))}
                                    </SelectGroup>
                                  )}
                                </SelectContent>
                              </Select>
                            );
                          })()}
                        </td>
                        <td className="p-3.5">
                          <span className="inline-flex items-center gap-1 text-[9px] font-black px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 uppercase">
                            <CheckCircle2 className="h-3 w-3" /> Active (Mapped)
                          </span>
                        </td>
                        <td className="p-3.5 pr-6 text-right">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleDeleteRow(m.id)}
                            className="h-7 w-7 p-0 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg"
                            title="Remove mapping"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════
            TAB 2: APPROVAL MATRIX (Advanced Mode)
        ══════════════════════════════════════════════════════════════════ */}
        {activeTab === 'approval_matrix' && (
          <div className="p-6 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b">
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {pendingMappings.length} Ledger(s) in Pending Review
                </p>
                <p className="text-xs text-slate-500">
                  Optionally review confidence scores and match classifications.
                </p>
              </div>
              {pendingMappings.length > 0 && (
                <Button
                  size="sm"
                  className="rounded-xl font-bold text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
                  onClick={handleApproveAllExact}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Approve All Pending
                </Button>
              )}
            </div>

            {pendingMappings.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 gap-3 text-muted-foreground">
                <CheckCircle2 className="h-10 w-10 text-emerald-500" />
                <p className="text-sm font-bold text-slate-800 dark:text-slate-200">All Ledgers Confirmed &amp; Approved</p>
                <p className="text-xs text-slate-500">No ledgers require approval. All mappings are active in basic 1:1 mode.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {pendingMappings.map((m) => (
                  <Card key={m.id} className="rounded-2xl border border-amber-200 bg-amber-50/30 p-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <StatusBadge status={m.status} />
                          <ConfidencePill value={m.confidence} />
                        </div>
                        <p className="text-sm font-black text-slate-900">
                          {m.tallyLedgerName} <ArrowRight className="inline h-3.5 w-3.5 text-slate-400 mx-1" />
                          <span className="text-orange-600">{m.erpAccountName || m.tallyLedgerName}</span>
                        </p>
                        {m.tallyGroup && (
                          <p className="text-[10px] text-slate-500 mt-0.5">Tally Group: {m.tallyGroup}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          onClick={() => {
                            approveTallyAccountMapping(m.id, 'admin');
                            setMappings(getStoredTallyAccountMappings());
                            toast({ title: 'Approved', description: `${m.tallyLedgerName} approved.` });
                          }}
                          className="h-8 rounded-xl font-bold text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                        >
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            rejectTallyAccountMapping(m.id);
                            setMappings(getStoredTallyAccountMappings());
                          }}
                          className="h-8 rounded-xl font-bold text-xs text-rose-600 hover:bg-rose-50"
                        >
                          Reject
                        </Button>
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════
            TAB 3: RECONCILIATION STATUS
        ══════════════════════════════════════════════════════════════════ */}
        {activeTab === 'reconciliation' && (
          <div className="p-6 space-y-6">
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              <Card className="rounded-2xl border shadow-sm p-4 bg-emerald-50/50 border-emerald-200">
                <span className="text-[10px] font-black uppercase text-emerald-800">Total Active Mappings</span>
                <p className="text-2xl font-black text-emerald-950 mt-1">{mappings.length}</p>
              </Card>
              <Card className="rounded-2xl border shadow-sm p-4 bg-orange-50/50 border-orange-200">
                <span className="text-[10px] font-black uppercase text-orange-800">Financial Year</span>
                <p className="text-xl font-black text-orange-950 mt-1">{selectedFinancialYear || 'ALL'}</p>
              </Card>
              <Card className="rounded-2xl border shadow-sm p-4 bg-slate-50/80 border-slate-200">
                <span className="text-[10px] font-black uppercase text-slate-600">Mapping Architecture</span>
                <p className="text-sm font-black text-slate-800 mt-1">Direct 1:1 SGPC Ledger Sync</p>
              </Card>
            </div>
          </div>
        )}
      </CardContent>

      {/* ── Footer ── */}
      <CardFooter className="bg-slate-50 dark:bg-slate-950/50 border-t px-6 py-3.5 flex flex-col sm:flex-row items-center justify-between gap-2">
        <p className="text-[11px] text-slate-500 font-medium">
          Financial Year: <strong className="text-slate-800 dark:text-slate-200">{selectedFinancialYear || 'ALL'}</strong>
        </p>
        <p className="text-[11px] text-slate-500 font-medium">
          {mappings.length} basic ledger mapping(s) configured · Direct 1:1 Import Active
        </p>
      </CardFooter>
    </Card>
  );
}
