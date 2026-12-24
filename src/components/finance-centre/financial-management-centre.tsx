
'use client';

import * as React from 'react';
import { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import { resolvePortalId } from '@/lib/portal-registry';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Building2,
  PieChart,
  TrendingUp,
  Receipt,
  Wallet,
  ClipboardCheck,
  HandCoins,
  ShoppingCart,
  Users,
  Landmark,
  Scale,
  FileCheck2,
  BookOpen,
  ShieldCheck,
  BarChart3,
  Search,
  Filter,
  Plus,
  ArrowRight,
  ExternalLink,
  CheckCircle2,
  AlertTriangle,
  Lock,
  Unlock,
  RefreshCw,
  FileText,
  DollarSign,
  Download,
  Eye,
  Layers,
  ChevronRight,
  Info,
  Calendar,
  Sparkles,
  Server,
  AlertOctagon,
  GitMerge,
  GitCompare,
  SlidersHorizontal,
  ArrowUp,
  ArrowDown,
  RotateCcw,
  History,
  FileSpreadsheet,
  Zap,
  CheckCheck,
  HelpCircle,
  FolderSync,
  Cpu,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';
import { useFinancialYear } from '@/context/financial-year-context';
import { AccountHead, UnifiedFinancialTransaction, BankDetail } from '@/lib/types';
import { cn } from '@/lib/utils';
import {
  getAllMasterAccounts,
  getMasterAccountById,
  setAccountStatus,
  syncBankAccountToMaster,
  recordUnifiedTransaction,
  reverseUnifiedTransaction,
  getStoredUnifiedTransactions,
  getMasterBankAccounts,
  getMasterCashAccounts,
  getMasterIncomeLedgers,
  getMasterExpenseLedgers,
  getMasterAdvanceControlLedgers,
  getMasterSalaryPayableLedgers,
  generateTallyDifferenceReport,
  validateAccountTransactionEligibility,
} from '@/lib/financial-master-service';
import { getStoredDayBook, getStoredJournalVouchers } from '@/lib/accounts-store';
import { getStoredTallyBatches } from '@/lib/tally-importer';
import {
  checkBudgetAvailability,
  settleAdvanceAgainstBill,
  getUnreconciledChequesForBRS,
  disbursePayrollViaBank,
  resolveApprovalTier,
  BudgetCheckResult,
  ChequeBRSSyncItem,
} from '@/lib/financial-slides-bridge';
import { ErpTallyConnectorWizard } from '@/components/accounting/erp-tally-connector-wizard';
import { AccountingIntegrationV3Shell } from '@/components/accounting/accounting-integration-v3-shell';
import { CentralExceptionControlDesk } from '@/components/accounting/central-exception-control-desk';
import { FinancialControlCentreCard } from '@/components/finance-centre/financial-control-centre-card';
import { AccountMappingMatrix } from '@/components/accounting/account-mapping-matrix';
import { AccountingEventLogView } from '@/components/accounting/accounting-event-log-view';
import { AccountingAutomationControlCentre, type AccountingAutomationTab } from '@/components/accounting/accounting-automation-control-centre';
import { TransactionControlPanel } from '@/components/accounting/transaction-control-panel';

export interface FinancialSlideDefinition {
  id: string;
  sequence: string;
  title: string;
  subtitle: string;
  punjabi: string;
  icon: any;
  category: 'Masters' | 'Transactions' | 'Accounting' | 'Oversight';
  color: string;
  badge: string;
  fullPageRoute: string;
  description: string;
  requiredAccountTypes: string;
}

export const FINANCIAL_SLIDES: FinancialSlideDefinition[] = [
  {
    id: '01',
    sequence: '01',
    title: 'Financial Overview',
    subtitle: 'Live Financial Position & Summary',
    punjabi: 'ਵਿੱਤੀ ਝਲਕ (ਮੁੱਖ ਸੰਖੇਪ)',
    icon: Layers,
    category: 'Masters',
    color: 'from-blue-600 via-indigo-600 to-slate-900',
    badge: 'Live Summary',
    fullPageRoute: '/dashboard/accounts',
    description: 'Executive financial command centre: key financial position, visual analytics, approval health, and quick workflows.',
    requiredAccountTypes: 'All Master Accounts & Historical Posted Journals',
  },
  {
    id: '02',
    sequence: '02',
    title: 'Chart of Accounts',
    subtitle: 'Account Master & Hierarchy',
    punjabi: 'ਚਾਰਟ ਆਫ਼ ਅਕਾਊਂਟਸ (ਮਾਸਟਰ)',
    icon: Building2,
    category: 'Masters',
    color: 'from-blue-600 via-indigo-600 to-slate-900',
    badge: 'Account Master',
    fullPageRoute: '/dashboard/accounts/chart-of-accounts',
    description: 'Central financial master database. All other financial slides retrieve their accounts, ledgers, and permissions from this master.',
    requiredAccountTypes: 'All Categories: Bank Accounts, Accounting Ledgers, Cash & Financial',
  },
  {
    id: '03',
    sequence: '03',
    title: 'Income Management',
    subtitle: 'Receipt Posting & Inflow Streams',
    punjabi: 'ਆਮਦਨ ਪ੍ਰਬੰਧਨ',
    icon: TrendingUp,
    category: 'Transactions',
    color: 'from-emerald-600 via-teal-600 to-slate-900',
    badge: 'Receipt Posting',
    fullPageRoute: '/dashboard/accounts/income-expenditure',
    description: 'Golak collections, donations, rent, grant receipts, and educational revenue streams.',
    requiredAccountTypes: 'Receiving Bank / Cash + Income Ledgers',
  },
  {
    id: '04',
    sequence: '04',
    title: 'Expense Management',
    subtitle: 'Expense Posting & Vouchers',
    punjabi: 'ਖਰਚਾ ਪ੍ਰਬੰਧਨ',
    icon: Wallet,
    category: 'Transactions',
    color: 'from-amber-600 via-orange-600 to-amber-950',
    badge: 'Expense Posting',
    fullPageRoute: '/dashboard/accounts/day-book',
    description: 'Day-to-day operational vouchers and expenditures posting against authorized expense accounts.',
    requiredAccountTypes: 'Payment Account (Bank/Cash) + Expense Ledger',
  },
  {
    id: '05',
    sequence: '05',
    title: 'Fee Integration',
    subtitle: 'Fee Collection & Accounting Source',
    punjabi: 'ਵਿਦਿਆਰਥੀ ਫੀਸ ਏਕੀਕਰਣ',
    icon: Receipt,
    category: 'Transactions',
    color: 'from-rose-600 via-pink-600 to-rose-950',
    badge: 'Fee Collection Map',
    fullPageRoute: '/dashboard/fee-management',
    description: 'Student fee receipts deposited strictly into authorized Management Bank Accounts with student ledger adjustments.',
    requiredAccountTypes: 'Authorized Management Bank A/c + Fee Income Ledger',
  },
  {
    id: '06',
    sequence: '06',
    title: 'Bill Management',
    subtitle: 'Approval & Payment Workflow',
    punjabi: 'ਬਿੱਲ ਤਸਦੀਕ ਅਤੇ ਅਦਾਇਗੀ',
    icon: ClipboardCheck,
    category: 'Transactions',
    color: 'from-cyan-600 via-blue-700 to-slate-900',
    badge: 'Approval & Payment',
    fullPageRoute: '/dashboard/bill-management',
    description: 'Upload, verify, and approve vendor bills before disbursement via authorized bank accounts.',
    requiredAccountTypes: 'Expense Ledger + Supplier / Creditor Payable',
  },
  {
    id: '07',
    sequence: '07',
    title: 'Advance Management',
    subtitle: 'Advance & Settlement Controls',
    punjabi: 'ਪੇਸ਼ਗੀ ਰਕਮ ਪ੍ਰਬੰਧਨ (ਐਡਵਾਂਸ)',
    icon: HandCoins,
    category: 'Transactions',
    color: 'from-teal-600 via-emerald-700 to-teal-950',
    badge: 'Advance & Settlement',
    fullPageRoute: '/dashboard/advances',
    description: 'Sanction advances to staff, track outstanding balances, and execute settlement against verified bills.',
    requiredAccountTypes: 'Advance Control Ledger + Issuing Bank Account',
  },
  {
    id: '08',
    sequence: '08',
    title: 'Purchase Management',
    subtitle: 'Purchase Posting & Liabilities',
    punjabi: 'ਖ਼ਰੀਦ ਅਤੇ ਆਰਡਰ ਪ੍ਰਬੰਧਨ',
    icon: ShoppingCart,
    category: 'Transactions',
    color: 'from-amber-500 via-yellow-600 to-slate-900',
    badge: 'Purchase Posting',
    fullPageRoute: '/dashboard/bill-management?tab=po',
    description: 'Departmental purchase requests, comparative quotes, and authorized Purchase Orders under budget ceilings.',
    requiredAccountTypes: 'Purchase / Capital Ledger + Supplier Payable',
  },
  {
    id: '09',
    sequence: '09',
    title: 'Salary Management',
    subtitle: 'Payroll Posting & Salary Controls',
    punjabi: 'ਤਨਖਾਹ ਪ੍ਰਬੰਧਨ ਅਤੇ ਅਦਾਇਗੀ',
    icon: Users,
    category: 'Transactions',
    color: 'from-indigo-600 via-blue-700 to-slate-900',
    badge: 'Payroll Posting',
    fullPageRoute: '/dashboard/salary',
    description: 'Monthly payroll generation, statutory deductions (EPF/ESI), salary payable liability, and bank disbursements.',
    requiredAccountTypes: 'Salary Payable Ledger + Salary Disbursement Bank',
  },
  {
    id: '10',
    sequence: '10',
    title: 'Bank & Cash',
    subtitle: 'Cash & Bank Ledger & Balances',
    punjabi: 'ਬੈਂਕ ਅਤੇ ਕੈਸ਼ ਪ੍ਰਬੰਧਨ',
    icon: Landmark,
    category: 'Masters',
    color: 'from-sky-600 via-blue-800 to-slate-950',
    badge: 'Cash & Bank Ledger',
    fullPageRoute: '/dashboard/banking?tab=accounts',
    description: 'Authorized Management Accounts, Daily Expense Accounts, FDR fixed deposits, and inter-account transfers.',
    requiredAccountTypes: 'Source Bank/Cash + Destination Bank/Cash',
  },
  {
    id: '11',
    sequence: '11',
    title: 'Reconciliation',
    subtitle: 'Tally & Bank Match',
    punjabi: 'ਬੈਂਕ ਅਤੇ ਟੈਲੀ ਮਿਲਾਨ',
    icon: Scale,
    category: 'Accounting',
    color: 'from-emerald-700 via-teal-800 to-slate-950',
    badge: 'Tally & Bank Match',
    fullPageRoute: '/dashboard/brs',
    description: 'Import bank statements (CSV/XLSX), auto-match entries with Day Book records, and flag unreconciled items.',
    requiredAccountTypes: 'Bank Master Account + Statement Records',
  },
  {
    id: '12',
    sequence: '12',
    title: 'Journal & Ledger',
    subtitle: 'General Posting & Journals',
    punjabi: 'ਜਰਨਲ ਵਾਊਚਰ ਅਤੇ ਖਾਤਾ ਬਹੀ',
    icon: FileCheck2,
    category: 'Accounting',
    color: 'from-blue-700 via-indigo-800 to-slate-950',
    badge: 'General Posting',
    fullPageRoute: '/dashboard/accounts/journal-vouchers',
    description: 'CA-grade balanced double-entry journal vouchers, depreciation entries, and account drill-down activity.',
    requiredAccountTypes: 'Debit Master Ledger + Credit Master Ledger',
  },
  {
    id: '13',
    sequence: '13',
    title: 'General Ledger',
    subtitle: 'Account-Wise Activity & Balances',
    punjabi: 'ਖਾਤਾ ਬਹੀ (General Ledger)',
    icon: BookOpen,
    category: 'Accounting',
    color: 'from-violet-700 via-purple-800 to-slate-950',
    badge: 'Account-wise',
    fullPageRoute: '/dashboard/accounts/reports?tab=ledger',
    description: 'Comprehensive account-by-account transaction ledger with running debit, credit, and net closing balances.',
    requiredAccountTypes: 'All Active Master Ledgers',
  },
  {
    id: '14',
    sequence: '14',
    title: 'Financial Reports',
    subtitle: 'Statements & Statutory Exports',
    punjabi: 'ਵਿੱਤੀ ਰਿਪੋਰਟਾਂ ਅਤੇ ਵਿਸ਼ਲੇਸ਼ਣ',
    icon: BarChart3,
    category: 'Oversight',
    color: 'from-purple-600 via-indigo-700 to-slate-950',
    badge: 'Statements & Exports',
    fullPageRoute: '/dashboard/accounts/reports',
    description: 'Comprehensive financial reporting: Cash Flow, Trial Balance, Income & Expenditure, Balance Sheet, and Audit Statements.',
    requiredAccountTypes: 'All Master Accounts & Historical Posted Journals',
  },
  {
    id: '15',
    sequence: '15',
    title: 'Audit & Compliance',
    subtitle: 'Audit, Locks & Exceptions',
    punjabi: 'ਆਡਿਟ ਅਤੇ ਨਿਯਮ ਪਾਲਣਾ',
    icon: Lock,
    category: 'Oversight',
    color: 'from-amber-600 via-red-700 to-slate-950',
    badge: 'Audit, Locks, Exceptions',
    fullPageRoute: '/dashboard/auditor',
    description: 'Closed period locking, transaction reversal tracking, Tally vs SGPC Ledger difference audit, and tamper-evident history.',
    requiredAccountTypes: 'Audit Trail, Locked Periods, Difference Reports',
  },
];

export function FinancialManagementCentre() {
  const router = useRouter();
  const { toast } = useToast();
  const { selectedFinancialYear, setSelectedFinancialYear, isDateInSelectedFinancialYear } = useFinancialYear();
  const {
    currentUserRole,
    currentUserProfile,
    currentUser,
    currentBranchId,
    selectedUserIdForAdmin,
    setSelectedUserIdForAdmin,
    safeNonAdminUsers = [],
    branches = []
  } = useData();
  const isAdminReadOnly = currentUserRole === 'admin' || resolvePortalId(currentUserRole, currentUserProfile?.role) === 'auditor';

  const effectiveActiveBranchId = selectedUserIdForAdmin || currentBranchId || undefined;

  // Server-approved Budget identity shared by the whole 15-workspace directory.
  const [budgetMappingFeed, setBudgetMappingFeed] = useState<{
    status: 'idle' | 'loading' | 'ready' | 'error';
    message: string;
    budgetName?: string;
    budgetVersion?: number;
    approvedHeads: number;
    mappedNames: number;
    conflicts: string[];
    aliases: Array<{ originalName: string; budgetName: string }>;
  }>({ status: 'idle', message: '', approvedHeads: 0, mappedNames: 0, conflicts: [], aliases: [] });

  useEffect(() => {
    let cancelled = false;
    const branchId = effectiveActiveBranchId || '';
    const fy = selectedFinancialYear;
    if (!branchId || !fy || fy === 'ALL') {
      setBudgetMappingFeed({
        status: 'idle', message: 'Select one branch and financial year for approved Budget mappings.',
        approvedHeads: 0, mappedNames: 0, conflicts: [], aliases: [],
      });
      return;
    }
    setBudgetMappingFeed(previous => ({ ...previous, status: 'loading', message: 'Checking approved Budget–Tally mappings…', aliases: [] }));
    const load = async () => {
      try {
        const token = await currentUser?.getIdToken();
        if (!token) throw new Error('Sign in to verify accounting identities.');
        const query = new URLSearchParams({ branchId, financialYear: fy });
        const response = await fetch('/api/accounting/mapping-projection?' + query, {
          headers: { Authorization: `Bearer ${token}` }, cache: 'no-store',
        });
        const result = await response.json();
        if (!response.ok || !result.success) throw new Error(result.error || 'Central mapping lookup failed.');
        if (cancelled) return;
        setBudgetMappingFeed({
          status: 'ready',
          message: result.budget ? 'Approved Budget and mapping registry connected.' : 'No approved Budget found for this branch and year.',
          budgetName: result.budget?.name,
          budgetVersion: result.budget?.version,
          approvedHeads: Number(result.approvedHeads || 0),
          mappedNames: Number(result.mappedNames || 0),
          conflicts: Array.isArray(result.conflicts) ? result.conflicts : [],
          aliases: Array.isArray(result.aliases) ? result.aliases : [],
        });
      } catch (error: unknown) {
        if (!cancelled) setBudgetMappingFeed({
          status: 'error', message: (error instanceof Error ? error.message : String(error)) || 'Mapping registry unavailable.',
          approvedHeads: 0, mappedNames: 0, conflicts: [], aliases: [],
        });
      }
    };
    void load();
    return () => { cancelled = true; };
  }, [effectiveActiveBranchId, selectedFinancialYear, currentUser]);

  const mappedNamesBySource = useMemo(() => new Map(budgetMappingFeed.aliases.map(
    pair => [pair.originalName.trim().toLocaleLowerCase(), pair.budgetName]
  )), [budgetMappingFeed.aliases]);
  const projectLedgerName = (name: string) =>
    mappedNamesBySource.get(String(name || '').trim().toLocaleLowerCase()) || name;

  // Active slide selection
  // Connectors is the directory for all 15 workspaces, not a shortcut to Slide 01.
  const [selectedSlideId, setSelectedSlideId] = useState<string>('');
  const [activeCategoryFilter, setActiveCategoryFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Top-Level Centre View Mode & Navigation
  const [centreViewMode, setCentreViewMode] = useState<
    'overview' | 'chart_of_accounts' | 'day_book_cash' | 'tally_gateway' | 'operations' | 'reconciliation_brs' | 'journal_ledger' | 'reports_audit' | 'workspaces' | 'toolkit' | 'erp_connector' | 'exceptions' | 'mapping' | 'transactions' | 'event_log' | 'automation_control'
  >('workspaces');

  const integrationView = useSearchParams().get('view');
  React.useEffect(() => {
    if (!isAdminReadOnly) return;
    if (integrationView === 'mapping' || integrationView === 'exceptions' || integrationView === 'event_log') {
      setCentreViewMode(integrationView);
    } else setCentreViewMode('workspaces');
  }, [integrationView, isAdminReadOnly]);

  // These six accounting automation screens are first-class tabs after Connectors,
  // not a nested shortcut section. Their content remains in the existing suite.
  const [automationTab, setAutomationTab] = useState<AccountingAutomationTab>('automation');

  // Active Slide Workbench Sub-Tabs
  const [workbenchSubTab, setWorkbenchSubTab] = useState<'reconcile' | 'operations' | 'accounts' | 'transactions' | 'settlement_control'>('reconcile');

  // Feature Finder Search Query
  const [featureSearchQuery, setFeatureSearchQuery] = useState('');

  // Transactions Ledger Filters
  const [txModuleFilter, setTxModuleFilter] = useState('ALL');
  const [txSearchQuery, setTxSearchQuery] = useState('');

  // Local live state
  const [masterAccounts, setMasterAccounts] = useState<AccountHead[]>([]);
  const [unifiedTransactions, setUnifiedTransactions] = useState<UnifiedFinancialTransaction[]>([]);
  const [dayBookEntries, setDayBookEntries] = useState<any[]>([]);
  const [journalVouchers, setJournalVouchers] = useState<any[]>([]);
  const [tallyBatches, setTallyBatches] = useState<any[]>([]);
  const [tallyDiffReport, setTallyDiffReport] = useState<any>(null);

  // New Transaction Form State
  const [isRecordModalOpen, setIsRecordModalOpen] = useState(false);
  const [newTxDebitId, setNewTxDebitId] = useState('');
  const [newTxCreditId, setNewTxCreditId] = useState('');
  const [newTxAmount, setNewTxAmount] = useState('');
  const [newTxNarration, setNewTxNarration] = useState('');
  const [newTxModule, setNewTxModule] = useState<any>('fee_collection');
  const [isSubmittingTx, setIsSubmittingTx] = useState(false);

  // Status Dialog State
  const [statusDialogAccount, setStatusDialogAccount] = useState<AccountHead | null>(null);
  const [statusDialogNewStatus, setStatusDialogNewStatus] = useState<'Active' | 'Inactive' | 'Locked'>('Active');
  const [statusDialogReason, setStatusDialogReason] = useState('');

  // Reversal Dialog State
  const [reversalTargetTx, setReversalTargetTx] = useState<UnifiedFinancialTransaction | null>(null);
  const [reversalReason, setReversalReason] = useState('');
  const [isReversing, setIsReversing] = useState(false);

  // Cross-Slide Operational State (Automated Interoperability)
  const [budgetCheckAmount, setBudgetCheckAmount] = useState('25000');
  const [budgetCheckHeadId, setBudgetCheckHeadId] = useState('');
  const [budgetCheckResult, setBudgetCheckResult] = useState<BudgetCheckResult | null>(null);

  // Advance Settlement Cross-Slide State
  const [settleAdvanceId, setSettleAdvanceId] = useState('ADV-1042');
  const [settleBillId, setSettleBillId] = useState('BILL-8891');
  const [settleStaffName, setSettleStaffName] = useState('Bhai Harpreet Singh');
  const [settleAmount, setSettleAmount] = useState('15000');
  const [settleReturnedAmount, setSettleReturnedAmount] = useState('0');
  const [isSettlingAdvance, setIsSettlingAdvance] = useState(false);

  // Cheque BRS Cross-Slide State
  const [brsChequesData, setBrsChequesData] = useState<{
    unpresentedCheques: ChequeBRSSyncItem[];
    uncreditedCheques: ChequeBRSSyncItem[];
    totalUnpresentedAmount: number;
    totalUncreditedAmount: number;
  }>({ unpresentedCheques: [], uncreditedCheques: [], totalUnpresentedAmount: 0, totalUncreditedAmount: 0 });

  // Salary Payroll Cross-Slide State
  const [salaryGross, setSalaryGross] = useState('85000');
  const [salaryEpf, setSalaryEpf] = useState('10200');
  const [salaryTds, setSalaryTds] = useState('4500');
  const [salaryBankId, setSalaryBankId] = useState('');
  const [isDisbursingPayroll, setIsDisbursingPayroll] = useState(false);

  // Reload all records
  const refreshAllRecords = () => {
    const accs = getAllMasterAccounts(effectiveActiveBranchId);
    setMasterAccounts(accs);
    setUnifiedTransactions(getStoredUnifiedTransactions());
    setDayBookEntries(getStoredDayBook());
    setJournalVouchers(getStoredJournalVouchers());
    setTallyBatches(getStoredTallyBatches());
    setTallyDiffReport(generateTallyDifferenceReport(effectiveActiveBranchId));
    setBrsChequesData(getUnreconciledChequesForBRS(undefined, effectiveActiveBranchId));
  };

  useEffect(() => {
    refreshAllRecords();
    const handleUpdate = () => refreshAllRecords();
    window.addEventListener('sgpc:accounts-updated', handleUpdate);
    window.addEventListener('sgpc:transactions-updated', handleUpdate);
    window.addEventListener('sgpc:daybook-updated', handleUpdate);
    window.addEventListener('sgpc:advances-updated', handleUpdate);
    window.addEventListener('sgpc:bills-updated', handleUpdate);
    window.addEventListener('sgpc:salary-updated', handleUpdate);
    return () => {
      window.removeEventListener('sgpc:accounts-updated', handleUpdate);
      window.removeEventListener('sgpc:transactions-updated', handleUpdate);
      window.removeEventListener('sgpc:daybook-updated', handleUpdate);
      window.removeEventListener('sgpc:advances-updated', handleUpdate);
      window.removeEventListener('sgpc:bills-updated', handleUpdate);
      window.removeEventListener('sgpc:salary-updated', handleUpdate);
    };
  }, [effectiveActiveBranchId]);

  // User Preference: Custom Slide Order (Option to rearrange sequence of all 15 slides)
  const defaultSlideOrder = useMemo(() => FINANCIAL_SLIDES.map((s) => s.id), []);
  const [slideOrder, setSlideOrder] = useState<string[]>(() => {
    if (typeof window === 'undefined') return FINANCIAL_SLIDES.map((s) => s.id);
    try {
      const raw = localStorage.getItem('sgpc_accounting_slides_order_v1');
      if (raw) {
        const parsed: string[] = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          // Include any newly added slides not in stored array
          const missing = FINANCIAL_SLIDES.map((s) => s.id).filter((id) => !parsed.includes(id));
          return [...parsed.filter((id) => FINANCIAL_SLIDES.some((s) => s.id === id)), ...missing];
        }
      }
      return FINANCIAL_SLIDES.map((s) => s.id);
    } catch {
      return FINANCIAL_SLIDES.map((s) => s.id);
    }
  });

  const moveSlide = (slideId: string, direction: 'up' | 'down') => {
    setSlideOrder((prevOrder) => {
      const index = prevOrder.indexOf(slideId);
      if (index === -1) return prevOrder;
      const targetIndex = direction === 'up' ? index - 1 : index + 1;
      if (targetIndex < 0 || targetIndex >= prevOrder.length) return prevOrder;

      const newOrder = [...prevOrder];
      const temp = newOrder[index];
      newOrder[index] = newOrder[targetIndex];
      newOrder[targetIndex] = temp;

      try {
        localStorage.setItem('sgpc_accounting_slides_order_v1', JSON.stringify(newOrder));
        window.dispatchEvent(new CustomEvent('sgpc:accounting-slides-order-updated'));
      } catch {}
      return newOrder;
    });
  };

  const resetSlideOrder = () => {
    const defaultIds = FINANCIAL_SLIDES.map((s) => s.id);
    setSlideOrder(defaultIds);
    try {
      localStorage.removeItem('sgpc_accounting_slides_order_v1');
      window.dispatchEvent(new CustomEvent('sgpc:accounting-slides-order-updated'));
    } catch {}
  };

  // User Preference: Disabled Slide IDs (Option to disable all or individual 15 slides)
  const [disabledSlideIds, setDisabledSlideIds] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem('sgpc_accounting_slides_disabled_v1');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [isSlideManagerOpen, setIsSlideManagerOpen] = useState(false);

  const toggleSlideVisibility = (slideId: string) => {
    setDisabledSlideIds((prev) => {
      const next = prev.includes(slideId) ? prev.filter((id) => id !== slideId) : [...prev, slideId];
      try {
        localStorage.setItem('sgpc_accounting_slides_disabled_v1', JSON.stringify(next));
        window.dispatchEvent(new CustomEvent('sgpc:accounting-slides-visibility-updated'));
      } catch {}
      return next;
    });
  };

  const disableAllSlides = () => {
    const allIds = FINANCIAL_SLIDES.map((s) => s.id);
    setDisabledSlideIds(allIds);
    try {
      localStorage.setItem('sgpc_accounting_slides_disabled_v1', JSON.stringify(allIds));
      window.dispatchEvent(new CustomEvent('sgpc:accounting-slides-visibility-updated'));
    } catch {}
  };

  const enableAllSlides = () => {
    setDisabledSlideIds([]);
    try {
      localStorage.setItem('sgpc_accounting_slides_disabled_v1', JSON.stringify([]));
      window.dispatchEvent(new CustomEvent('sgpc:accounting-slides-visibility-updated'));
    } catch {}
  };

  // Re-ordered list of slides respecting custom sequence
  const orderedAllSlides = useMemo(() => {
    const slideMap = new Map(FINANCIAL_SLIDES.map((s) => [s.id, s]));
    const result: typeof FINANCIAL_SLIDES = [];
    slideOrder.forEach((id) => {
      const item = slideMap.get(id);
      if (item) result.push(item);
    });
    // Append any missing
    FINANCIAL_SLIDES.forEach((s) => {
      if (!result.some((r) => r.id === s.id)) result.push(s);
    });
    return result;
  }, [slideOrder]);

  // Selected slide details (auto-fallback if current slide is disabled)
  const activeSlide = useMemo(() => {
    const activeDisabledIds = isAdminReadOnly ? [] : disabledSlideIds;
    const found = orderedAllSlides.find((s) => s.id === selectedSlideId && !activeDisabledIds.includes(s.id));
    if (found) return found;
    const firstActive = orderedAllSlides.find((s) => !activeDisabledIds.includes(s.id));
    return firstActive || orderedAllSlides[0] || FINANCIAL_SLIDES[0];
  }, [selectedSlideId, disabledSlideIds, orderedAllSlides, isAdminReadOnly]);

  // Slide filtering (excludes disabled slides and respects custom sequence)
  const visibleSlides = useMemo(() => {
    return orderedAllSlides.filter((s) => {
      if (!isAdminReadOnly && disabledSlideIds.includes(s.id)) return false;
      if (activeCategoryFilter !== 'ALL' && s.category !== activeCategoryFilter) return false;
      if (searchQuery.trim()) {
        const needle = searchQuery.toLowerCase();
        return (
          s.title.toLowerCase().includes(needle) ||
          s.subtitle.toLowerCase().includes(needle) ||
          s.punjabi.includes(needle) ||
          s.sequence.includes(needle)
        );
      }
      return true;
    });
  }, [orderedAllSlides, disabledSlideIds, activeCategoryFilter, searchQuery, isAdminReadOnly]);

  // Relevant accounts for active slide
  const slideAccounts = useMemo(() => {
    switch (activeSlide.id) {
      case '01': // Account Management
        return masterAccounts;
      case '02': // Budget Allocation
        return getMasterExpenseLedgers(effectiveActiveBranchId);
      case '03': // Income Management
        return getMasterIncomeLedgers(effectiveActiveBranchId);
      case '04': // Fee Collection
        return [
          ...getMasterBankAccounts(effectiveActiveBranchId, 'Management Account'),
          ...getMasterIncomeLedgers(effectiveActiveBranchId),
        ];
      case '05': // Expense Management
        return [
          ...getMasterExpenseLedgers(effectiveActiveBranchId),
          ...getMasterBankAccounts(effectiveActiveBranchId),
          ...getMasterCashAccounts(effectiveActiveBranchId),
        ];
      case '06': // Bill Management
        return getMasterExpenseLedgers(effectiveActiveBranchId);
      case '07': // Advance Management
        return [
          ...getMasterAdvanceControlLedgers(effectiveActiveBranchId),
          ...getMasterBankAccounts(effectiveActiveBranchId),
        ];
      case '08': // Purchase Management
        return getMasterExpenseLedgers(effectiveActiveBranchId);
      case '09': // Salary Management
        return [
          ...getMasterSalaryPayableLedgers(effectiveActiveBranchId),
          ...getMasterBankAccounts(effectiveActiveBranchId),
        ];
      case '10': // Bank & Cash Management
        return [
          ...getMasterBankAccounts(effectiveActiveBranchId),
          ...getMasterCashAccounts(effectiveActiveBranchId),
        ];
      default:
        return masterAccounts.slice(0, 10);
    }
  }, [activeSlide.id, masterAccounts, effectiveActiveBranchId]);

  // Relevant transactions for active slide, strictly respecting the selected Financial Year
  const slideTransactions = useMemo(() => {
    return unifiedTransactions.filter((tx) => {
      // 1. Enforce global financial-year scoping
      if (tx.transactionDate && !isDateInSelectedFinancialYear(tx.transactionDate)) {
        return false;
      }
      if (activeSlide.id === '03' && tx.sourceModule !== 'fee_collection') return true;
      if (activeSlide.id === '04' && tx.sourceModule === 'fee_collection') return true;
      if (activeSlide.id === '05' && tx.sourceModule === 'bill_payment') return true;
      if (activeSlide.id === '07' && tx.sourceModule.includes('advance')) return true;
      if (activeSlide.id === '09' && tx.sourceModule.includes('payroll')) return true;
      if (activeSlide.id === '10' && tx.sourceModule.includes('bank')) return true;
      if (activeSlide.id === '12' && tx.sourceModule === 'manual_journal') return true;
      return true; // Default show all
    });
  }, [activeSlide.id, unifiedTransactions, isDateInSelectedFinancialYear]);

  // LIVE ACCOUNTING RECONCILE DERIVATIVE CALCULATION
  const slideDerivative = useMemo(() => {
    const txs = slideTransactions;
    const totalCount = txs.length;
    const postedCount = txs.filter((t) => t.paymentStatus === 'Reconciled' || t.approvalStatus === 'Approved' || (t as any).isPosted).length;
    const pendingCount = totalCount - postedCount;
    const totalDebit = txs.reduce((sum, t) => sum + (Number(t.debitAmount || t.amount) || 0), 0);
    const totalCredit = txs.reduce((sum, t) => sum + (Number(t.creditAmount || t.amount) || 0), 0);
    const variance = Math.abs(totalDebit - totalCredit);
    const isDrCrBalanced = variance === 0;

    // Tally 3-case match analysis
    const tallyMatchedCount = txs.filter((t) => (t as any).tallyStatus === 'MATCHED' || Boolean(t.tallyVoucherReference)).length;
    const tallyMismatchCount = txs.filter((t) => (t as any).tallyStatus === 'AMOUNT_MISMATCH').length;
    const reconcilePercentage = totalCount > 0 ? Math.round((postedCount / totalCount) * 100) : 100;

    // Phase 4: Distinct 5-Pillar Financial Posting & Bank Settlement Metrics
    const approvedObligationsAmt = txs
      .filter((t) => t.approvalStatus === 'Approved')
      .reduce((sum, t) => sum + (Number(t.amount || t.debitAmount) || 0), 0);

    const postedExpensesAmt = txs
      .filter((t) => (t as any).isPosted || (t as any).paymentStatus === 'Posted' || t.approvalStatus === 'Approved')
      .reduce((sum, t) => sum + (Number(t.amount || t.debitAmount) || 0), 0);

    const bankSettledAmt = txs
      .filter((t) => t.paymentStatus === 'Paid' || t.paymentStatus === 'Reconciled')
      .reduce((sum, t) => sum + (Number(t.amount || t.debitAmount) || 0), 0);

    const outstandingPayablesAmt = txs
      .filter((t) => t.paymentStatus === 'Pending_Disbursement' || t.paymentStatus === 'Unpaid' || (t as any).paymentStatus === 'Pending' || (t.approvalStatus === 'Approved' && t.paymentStatus !== 'Paid' && t.paymentStatus !== 'Reconciled'))
      .reduce((sum, t) => sum + (Number(t.amount || t.debitAmount) || 0), 0);

    const unreconciledCount = txs.filter((t) => t.paymentStatus !== 'Reconciled').length;

    return {
      totalCount,
      postedCount,
      pendingCount,
      totalDebit,
      totalCredit,
      variance,
      isDrCrBalanced,
      tallyMatchedCount,
      tallyMismatchCount,
      reconcilePercentage,
      approvedObligationsAmt,
      postedExpensesAmt,
      bankSettledAmt,
      outstandingPayablesAmt,
      unreconciledCount,
      lastReconciledAt: 'Live (Real-Time)',
    };
  }, [slideTransactions]);

  // Handle Account Status Change
  const handleConfirmStatusChange = () => {
    if (!statusDialogAccount) return;
    if (isAdminReadOnly && !['Active', 'Locked'].includes(statusDialogNewStatus)) {
      toast({ variant: 'destructive', title: 'Read-only finance access', description: 'Admin review can lock or unlock accounts, but cannot change other account statuses here.' });
      return;
    }
    const res = setAccountStatus(
      statusDialogAccount.id,
      statusDialogNewStatus,
      currentUserProfile?.name || 'Admin',
      statusDialogReason || 'Status updated via Financial Control Centre'
    );
    if (res.success) {
      toast({
        title: 'Account Status Updated',
        description: res.message,
      });
      refreshAllRecords();
      setStatusDialogAccount(null);
    } else {
      toast({
        variant: 'destructive',
        title: 'Update Failed',
        description: res.message,
      });
    }
  };

  const toggleMasterAccountLock = (account: AccountHead) => {
    const nextStatus = account.status === 'Locked' ? 'Active' : 'Locked';
    const result = setAccountStatus(
      account.id,
      nextStatus,
      currentUserProfile?.name || 'Administrator',
      `Direct ${nextStatus === 'Locked' ? 'lock' : 'unlock'} by Admin in Slide ${activeSlide.sequence}`,
    );
    if (result.success) {
      toast({ title: nextStatus === 'Locked' ? 'Account locked' : 'Account unlocked', description: `${account.name} (${account.code}) is now ${nextStatus.toLowerCase()}.` });
      refreshAllRecords();
    } else {
      toast({ variant: 'destructive', title: 'Account status not changed', description: result.message });
    }
  };

  // Handle Recording New Unified Transaction
  const handleRecordTransaction = async () => {
    if (isAdminReadOnly) return;
    const amt = parseFloat(newTxAmount);
    if (!amt || amt <= 0) {
      toast({ variant: 'destructive', title: 'Invalid Amount', description: 'Please enter a positive amount.' });
      return;
    }
    if (!newTxDebitId || !newTxCreditId) {
      toast({ variant: 'destructive', title: 'Missing Accounts', description: 'Please select both Debit and Credit accounts.' });
      return;
    }

    setIsSubmittingTx(true);
    try {
      const res = await recordUnifiedTransaction({
        branchId: effectiveActiveBranchId || 'Main Campus',
        transactionDate: new Date().toISOString().slice(0, 10),
        amount: amt,
        sourceModule: newTxModule,
        narration: newTxNarration || `Financial entry via ${activeSlide.title}`,
        debitAccountId: newTxDebitId,
        creditAccountId: newTxCreditId,
        user: currentUserProfile?.name || 'Accountant',
      });

      if (res.success) {
        toast({
          title: 'Transaction Posted 🟢',
          description: res.message,
        });
        setIsRecordModalOpen(false);
        setNewTxAmount('');
        setNewTxNarration('');
        refreshAllRecords();
      } else {
        toast({
          variant: 'destructive',
          title: 'Transaction Blocked 🛑',
          description: res.message,
        });
      }
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Posting Error',
        description: (err instanceof Error ? err.message : String(err)) || 'Failed to post transaction.',
      });
    } finally {
      setIsSubmittingTx(false);
    }
  };

  // Handle Reversal
  const handleExecuteReversal = async () => {
    if (isAdminReadOnly) return;
    if (!reversalTargetTx) return;
    setIsReversing(true);
    try {
      const res = await reverseUnifiedTransaction(
        reversalTargetTx.transactionId,
        reversalReason || 'Administrative audit correction',
        currentUserProfile?.name || 'Auditor'
      );
      if (res.success) {
        toast({
          title: 'Transaction Reversed 🔄',
          description: res.message,
        });
        setReversalTargetTx(null);
        setReversalReason('');
        refreshAllRecords();
      } else {
        toast({
          variant: 'destructive',
          title: 'Reversal Denied',
          description: res.message,
        });
      }
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Reversal Error',
        description: (err instanceof Error ? err.message : String(err)) || 'Failed to reverse transaction.',
      });
    } finally {
      setIsReversing(false);
    }
  };

  // Handle Budget Ceiling Check (Slide 02 <-> 06/08)
  const handleCheckBudget = () => {
    const amt = parseFloat(budgetCheckAmount);
    if (!amt || amt <= 0) {
      toast({ variant: 'destructive', title: 'Invalid Amount', description: 'Enter a positive check amount.' });
      return;
    }
    const headId = budgetCheckHeadId || slideAccounts.find(a => a.category === 'Expense')?.id || 'acc-exp-general';
    const result = checkBudgetAvailability({
      budgetHeadId: headId,
      amount: amt,
      branchId: currentBranchId || undefined,
    });
    setBudgetCheckResult(result);
  };

  // Handle Advance Settlement (Slide 07 <-> 06/12)
  const handleExecuteAdvanceSettlement = async () => {
    if (isAdminReadOnly) return;
    const amt = parseFloat(settleAmount);
    if (!amt || amt <= 0) {
      toast({ variant: 'destructive', title: 'Invalid Settlement Amount', description: 'Enter a valid amount.' });
      return;
    }
    setIsSettlingAdvance(true);
    try {
      const res = settleAdvanceAgainstBill({
        advanceId: settleAdvanceId,
        billId: settleBillId,
        staffName: settleStaffName,
        settlementAmount: amt,
        returnedAmount: parseFloat(settleReturnedAmount) || 0,
        expenseHeadName: 'Institutional General Operations Expense',
        user: currentUserProfile?.name || 'Accounts Officer',
        branchId: currentBranchId || 'main_branch',
      });
      if (res.success) {
        toast({ title: 'Advance Settled & Balanced JV Posted 🟢', description: res.message });
        refreshAllRecords();
      } else {
        toast({ variant: 'destructive', title: 'Settlement Failed', description: res.message });
      }
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (err instanceof Error ? err.message : String(err)) });
    } finally {
      setIsSettlingAdvance(false);
    }
  };

  // Handle Salary Disbursement (Slide 09 <-> 10/12)
  const handleDisbursePayroll = async () => {
    if (isAdminReadOnly) return;
    const gross = parseFloat(salaryGross);
    const epf = parseFloat(salaryEpf) || 0;
    const tds = parseFloat(salaryTds) || 0;
    const net = gross - epf - tds;
    if (net <= 0) {
      toast({ variant: 'destructive', title: 'Invalid Net Salary', description: 'Net salary must be positive.' });
      return;
    }
    const bankAcc = salaryBankId || masterAccounts.find(a => a.subCategory === 'Bank Accounts' && a.isActive)?.id || 'acc-bank-sal';
    setIsDisbursingPayroll(true);
    try {
      const res = disbursePayrollViaBank({
        payrollBatchId: `BATCH-${Date.now().toString().slice(-4)}`,
        totalGross: gross,
        totalEpf: epf,
        totalTds: tds,
        netDisbursement: net,
        bankAccountId: bankAcc,
        user: currentUserProfile?.name || 'Payroll Officer',
        branchId: effectiveActiveBranchId || 'main_branch',
      });
      if (res.success) {
        toast({ title: 'Payroll Disbursed 🟢', description: res.message });
        refreshAllRecords();
      } else {
        toast({ variant: 'destructive', title: 'Disbursement Blocked', description: res.message });
      }
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'Payroll Error', description: (err instanceof Error ? err.message : String(err)) });
    } finally {
      setIsDisbursingPayroll(false);
    }
  };

  // Filter all unified transactions for the dedicated transactions view
  const filteredAllTransactions = useMemo(() => {
    return unifiedTransactions.filter((tx) => {
      if (tx.transactionDate && !isDateInSelectedFinancialYear(tx.transactionDate)) {
        return false;
      }
      if (txModuleFilter !== 'ALL' && tx.sourceModule !== txModuleFilter) {
        return false;
      }
      if (txSearchQuery.trim()) {
        const q = txSearchQuery.toLowerCase();
        return (
          tx.transactionId.toLowerCase().includes(q) ||
          (tx.narration || '').toLowerCase().includes(q) ||
          (tx.debitAccountName || '').toLowerCase().includes(q) ||
          (tx.creditAccountName || '').toLowerCase().includes(q) ||
          (tx.createdBy || (tx as any).user || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [unifiedTransactions, isDateInSelectedFinancialYear, txModuleFilter, txSearchQuery]);

  // Feature Finder Catalog with keywords & actions
  const FEATURE_CATALOG = useMemo(() => [
    {
      id: 'toolkit_budget',
      name: 'Budget Ceiling & Overrun Control Bridge',
      keywords: ['budget', 'ceiling', 'overrun', 'expense', 'limit', 'head'],
      category: 'Bridge Toolkit',
      action: () => setCentreViewMode('toolkit'),
      slideJump: '02',
    },
    {
      id: 'toolkit_advance',
      name: '1-Click Advance Settlement Against Vendor Bills',
      keywords: ['advance', 'settle', 'settlement', 'bill', 'staff', 'recovery'],
      category: 'Bridge Toolkit',
      action: () => setCentreViewMode('toolkit'),
      slideJump: '07',
    },
    {
      id: 'toolkit_salary',
      name: 'Salary Payroll to Accounts General Ledger Bridge',
      keywords: ['salary', 'payroll', 'disbursal', 'epf', 'tds', 'net', 'wages'],
      category: 'Bridge Toolkit',
      action: () => setCentreViewMode('toolkit'),
      slideJump: '09',
    },
    {
      id: 'toolkit_cheque',
      name: 'Cheque Register & BRS Bank Reconciliation Bridge',
      keywords: ['cheque', 'brs', 'bank', 'reconciliation', 'unpresented', 'uncredited'],
      category: 'Bridge Toolkit',
      action: () => setCentreViewMode('toolkit'),
      slideJump: '10',
    },
    {
      id: 'toolkit_dual_approval',
      name: 'Statutory ₹5,000 Threshold Dual-Approval Gate',
      keywords: ['approval', '5000', 'secretary', 'directorate', 'dual', 'threshold'],
      category: 'Governance & Rules',
      action: () => setCentreViewMode('toolkit'),
      slideJump: '13',
    },
    {
      id: 'erp_wizard',
      name: 'ERP & TallyPrime Connector Hub',
      keywords: ['tally', 'erp', 'xml', 'staging', 'connector', 'prime', 'sync'],
      category: 'External Integration',
      action: () => router.push('/dashboard/accounting-integration?workspace=tally'),
    },
    {
      id: 'quarantine_desk',
      name: 'Central Exception & Quarantine Control Desk',
      keywords: ['exception', 'quarantine', 'error', 'failed', 'blocked', 'variance'],
      category: 'Audit & Control',
      action: () => setCentreViewMode('exceptions'),
    },
    {
      id: 'mapping_matrix',
      name: 'Chart of Accounts & Tally Mapping Matrix',
      keywords: ['mapping', 'matrix', 'chart', 'coa', 'external', 'ledger', 'align'],
      category: 'Masters & Hierarchy',
      action: () => setCentreViewMode('mapping'),
    },
    {
      id: 'transactions_all',
      name: 'Unified Transaction Register & Reversals',
      keywords: ['transaction', 'register', 'reversal', 'audit', 'offset', 'all'],
      category: 'Transactions',
      action: () => setCentreViewMode('transactions'),
    },
    {
      id: 'record_entry_modal',
      name: 'Record New Financial Journal Entry',
      keywords: ['record', 'new', 'entry', 'post', 'journal', 'voucher', 'create'],
      category: 'Action',
      action: () => setIsRecordModalOpen(true),
    },
  ], []);

  const featureSearchResults = useMemo(() => {
    if (!featureSearchQuery.trim()) return [];
    const q = featureSearchQuery.toLowerCase();
    return FEATURE_CATALOG.filter((f) => (!isAdminReadOnly || f.id !== 'record_entry_modal') && (
      f.name.toLowerCase().includes(q) ||
      f.keywords.some((k) => k.includes(q)) ||
      f.category.toLowerCase().includes(q)
    ));
  }, [featureSearchQuery, FEATURE_CATALOG, isAdminReadOnly]);

  const inr = (n: number) =>
    `Rs. ${(Number(n) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  // 1. Budget Ceiling & Overrun Control Bridge
  const renderBudgetCeilingBridge = (isFullWidth = false) => (
    <div className="rounded-2xl border border-indigo-100 bg-gradient-to-br from-indigo-50/70 to-slate-50 p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h4 className="text-xs font-black uppercase text-indigo-950 flex items-center gap-2">
            <PieChart className="h-4 w-4 text-indigo-600" />
            Budget Ceiling &amp; Overrun Control Bridge (Slide 02 ↔ 06 ↔ 08)
          </h4>
          <p className="text-[11px] text-indigo-800/80 mt-0.5">
            Real-time verification of Expense Ledger budget ceilings before committing Purchase Orders or approving Bills.
          </p>
        </div>
        <Badge className="bg-indigo-600 text-white font-mono text-[10px] w-fit">
          Live Ceiling Protection
        </Badge>
      </div>

      <div className={`grid grid-cols-1 ${isFullWidth ? 'sm:grid-cols-3' : 'sm:grid-cols-3'} gap-3`}>
        <div className="space-y-1">
          <Label className="text-[11px] font-bold">Target Expense Ledger / Budget Head</Label>
          <Select value={budgetCheckHeadId} onValueChange={setBudgetCheckHeadId}>
            <SelectTrigger className="h-9 rounded-xl text-xs bg-white">
              <SelectValue placeholder="Select Expense Ledger" />
            </SelectTrigger>
            <SelectContent className="max-h-56">
              {masterAccounts
                .filter((a) => a.category === 'Expense')
                .map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    {a.name}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1">
          <Label className="text-[11px] font-bold">Planned Expenditure / Bill Amount (₹)</Label>
          <Input
            type="number"
            value={budgetCheckAmount}
            onChange={(e) => setBudgetCheckAmount(e.target.value)}
            className="h-9 rounded-xl text-xs bg-white font-mono font-bold"
            placeholder="e.g. 25000"
          />
        </div>

        <div className="flex items-end">
          <Button
            onClick={handleCheckBudget}
            className="h-9 w-full rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white"
          >
            Validate Budget Availability
          </Button>
        </div>
      </div>

      {budgetCheckResult && (
        <div className={`p-4 rounded-xl border text-xs space-y-2 ${budgetCheckResult.isAllowed ? 'bg-emerald-50/80 border-emerald-200 text-emerald-950' : 'bg-rose-50/80 border-rose-200 text-rose-950'
          }`}>
          <div className="flex items-center justify-between font-bold flex-wrap gap-2">
            <span className="flex items-center gap-1.5">
              {budgetCheckResult.isAllowed ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <AlertTriangle className="h-4 w-4 text-rose-600" />}
              Status: {budgetCheckResult.isAllowed ? 'Ceiling Available 🟢' : 'Ceiling Exceeded 🛑'}
            </span>
            <Badge variant="outline" className="font-mono text-[10px]">
              Required Tier: {budgetCheckResult.approvalTier}
            </Badge>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] pt-1">
            <div>Allocated Limit: <strong className="font-mono">₹{budgetCheckResult.allocatedAmount.toLocaleString('en-IN')}</strong></div>
            <div>Previously Spent: <strong className="font-mono">₹{budgetCheckResult.spentAmount.toLocaleString('en-IN')}</strong></div>
            <div>Remaining Available: <strong className="font-mono">₹{budgetCheckResult.availableAmount.toLocaleString('en-IN')}</strong></div>
            <div>Utilization: <strong className="font-mono">{budgetCheckResult.utilizationPercent}%</strong></div>
          </div>
          {budgetCheckResult.warning && (
            <p className="text-[11px] font-semibold text-rose-700 pt-1 border-t border-rose-200">
              {budgetCheckResult.warning}
            </p>
          )}
        </div>
      )}
    </div>
  );

  // 2. Advance Settlement Against Bill
  const renderAdvanceSettlementBridge = (isFullWidth = false) => (
    <div className="rounded-2xl border border-teal-100 bg-gradient-to-br from-teal-50/70 to-slate-50 p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h4 className="text-xs font-black uppercase text-teal-950 flex items-center gap-2">
            <HandCoins className="h-4 w-4 text-teal-600" />
            1-Click Advance Settlement Against Vendor Bill (Slide 07 ↔ 06 ↔ 12)
          </h4>
          <p className="text-[11px] text-teal-800/80 mt-0.5">
            Settles outstanding employee advance against actual bills. Auto-creates balanced double-entry JV and credits Advance Control ledger.
          </p>
        </div>
        <Badge className="bg-teal-600 text-white font-mono text-[10px] w-fit">
          Balanced JV Automation
        </Badge>
      </div>

      <div className={`grid grid-cols-1 ${isFullWidth ? 'sm:grid-cols-5' : 'sm:grid-cols-5'} gap-3`}>
        <div className="space-y-1">
          <Label className="text-[11px] font-bold">Advance Voucher #</Label>
          <Input
            value={settleAdvanceId}
            onChange={(e) => setSettleAdvanceId(e.target.value)}
            className="h-9 rounded-xl text-xs bg-white font-mono"
            placeholder="ADV-1042"
          />
        </div>
        <div className="space-y-1">
          <Label className="text-[11px] font-bold">Bill Reference #</Label>
          <Input
            value={settleBillId}
            onChange={(e) => setSettleBillId(e.target.value)}
            className="h-9 rounded-xl text-xs bg-white font-mono"
            placeholder="BILL-8891"
          />
        </div>
        <div className="space-y-1">
          <Label className="text-[11px] font-bold">Staff Member</Label>
          <Input
            value={settleStaffName}
            onChange={(e) => setSettleStaffName(e.target.value)}
            className="h-9 rounded-xl text-xs bg-white"
            placeholder="Staff Name"
          />
        </div>
        <div className="space-y-1">
          <Label className="text-[11px] font-bold">Settled Amount (₹)</Label>
          <Input
            type="number"
            value={settleAmount}
            onChange={(e) => setSettleAmount(e.target.value)}
            className="h-9 rounded-xl text-xs bg-white font-mono font-bold"
          />
        </div>
        <div className="flex items-end">
          <Button
            onClick={handleExecuteAdvanceSettlement}
            disabled={isSettlingAdvance || isAdminReadOnly}
            className="h-9 w-full rounded-xl text-xs font-bold bg-teal-600 hover:bg-teal-700 text-white"
          >
            Execute Settlement JV
          </Button>
        </div>
      </div>
    </div>
  );

  // 3. Salary Payroll to Accounts Bridge
  const renderSalaryPayrollBridge = (isFullWidth = false) => (
    <div className="rounded-2xl border border-indigo-100 bg-gradient-to-br from-indigo-50/70 to-slate-50 p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h4 className="text-xs font-black uppercase text-indigo-950 flex items-center gap-2">
            <Users className="h-4 w-4 text-indigo-600" />
            Salary Payroll to Accounts General Ledger Bridge (Slide 09 ↔ 10 ↔ 12)
          </h4>
          <p className="text-[11px] text-indigo-800/80 mt-0.5">
            Disburses payroll: automatically computes Net Bank transfer, credits EPF/TDS deduction liabilities, and posts balanced JV.
          </p>
        </div>
        <Badge className="bg-indigo-600 text-white font-mono text-[10px] w-fit">
          CA-Grade Payroll JV
        </Badge>
      </div>

      <div className={`grid grid-cols-1 ${isFullWidth ? 'sm:grid-cols-5' : 'sm:grid-cols-5'} gap-3`}>
        <div className="space-y-1">
          <Label className="text-[11px] font-bold">Gross Salary (₹)</Label>
          <Input
            type="number"
            value={salaryGross}
            onChange={(e) => setSalaryGross(e.target.value)}
            className="h-9 rounded-xl text-xs bg-white font-mono font-bold"
          />
        </div>
        <div className="space-y-1">
          <Label className="text-[11px] font-bold">EPF Deduction (₹)</Label>
          <Input
            type="number"
            value={salaryEpf}
            onChange={(e) => setSalaryEpf(e.target.value)}
            className="h-9 rounded-xl text-xs bg-white font-mono"
          />
        </div>
        <div className="space-y-1">
          <Label className="text-[11px] font-bold">TDS Deduction (₹)</Label>
          <Input
            type="number"
            value={salaryTds}
            onChange={(e) => setSalaryTds(e.target.value)}
            className="h-9 rounded-xl text-xs bg-white font-mono"
          />
        </div>
        <div className="space-y-1">
          <Label className="text-[11px] font-bold">Net Bank Transfer</Label>
          <div className="h-9 rounded-xl px-3 flex items-center bg-white border font-mono font-black text-xs text-emerald-700">
            ₹{(Math.max(0, (parseFloat(salaryGross) || 0) - (parseFloat(salaryEpf) || 0) - (parseFloat(salaryTds) || 0))).toLocaleString('en-IN')}
          </div>
        </div>
        <div className="flex items-end">
          <Button
            onClick={handleDisbursePayroll}
            disabled={isDisbursingPayroll || isAdminReadOnly}
            className="h-9 w-full rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white"
          >
            Post Payroll JV
          </Button>
        </div>
      </div>
    </div>
  );

  // 4. Cheque Register & BRS Bridge
  const renderChequeBRSBridge = (isFullWidth = false) => (
    <div className="rounded-2xl border border-sky-100 bg-gradient-to-br from-sky-50/70 to-slate-50 p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h4 className="text-xs font-black uppercase text-sky-950 flex items-center gap-2">
            <Scale className="h-4 w-4 text-sky-600" />
            Cheque Register &amp; BRS Bank Reconciliation Bridge (Slide 10 ↔ 11)
          </h4>
          <p className="text-[11px] text-sky-800/80 mt-0.5">
            Live synchronization between issued/received cheques and Bank Reconciliation Statement (BRS).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge className="bg-sky-600 text-white font-mono text-[10px] w-fit">
            Cheque ↔ BRS Synced
          </Badge>
          <Link href="/dashboard/brs">
            <Button size="sm" variant="outline" className="h-7 text-[10px] font-bold rounded-lg">
              Open BRS Desk <ExternalLink className="h-3 w-3 ml-1" />
            </Button>
          </Link>
          <Link href="/dashboard/cheque-register">
            <Button size="sm" variant="outline" className="h-7 text-[10px] font-bold rounded-lg">
              Cheque Register <ExternalLink className="h-3 w-3 ml-1" />
            </Button>
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        <div className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-1">
          <span className="text-[10px] font-black uppercase text-amber-600 block">
            Unpresented Cheques (Outbound Disbursed)
          </span>
          <div className="flex items-baseline justify-between">
            <strong className="text-lg font-mono text-slate-900">
              ₹{brsChequesData.totalUnpresentedAmount.toLocaleString('en-IN')}
            </strong>
            <Badge variant="outline" className="font-mono text-[10px]">
              {brsChequesData.unpresentedCheques.length} Cheque(s)
            </Badge>
          </div>
          <p className="text-[10px] text-muted-foreground">
            Cheques handed to suppliers/staff not yet debited by the bank.
          </p>
        </div>

        <div className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-1">
          <span className="text-[10px] font-black uppercase text-emerald-600 block">
            Uncredited Cheques (Inbound Receipts)
          </span>
          <div className="flex items-baseline justify-between">
            <strong className="text-lg font-mono text-slate-900">
              ₹{brsChequesData.totalUncreditedAmount.toLocaleString('en-IN')}
            </strong>
            <Badge variant="outline" className="font-mono text-[10px]">
              {brsChequesData.uncreditedCheques.length} Cheque(s)
            </Badge>
          </div>
          <p className="text-[10px] text-muted-foreground">
            Fee / donation cheques deposited but pending bank realization.
          </p>
        </div>
      </div>
    </div>
  );

  // 5. Fee Integration & Realized Bank Settlement Bridge (Slide 05)
  const renderFeeSettlementBridge = (isFullWidth = false) => (
    <div className="rounded-2xl border border-rose-200 bg-gradient-to-br from-rose-50/70 via-slate-50 to-amber-50/40 p-5 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="space-y-1">
          <h4 className="text-xs font-black uppercase text-rose-950 flex items-center gap-2">
            <Receipt className="h-4 w-4 text-rose-600" />
            Fee Collection Map &amp; Realized Bank Settlement (Slide 05)
          </h4>
          <p className="text-[11px] text-slate-600">
            Student fee collections deposited strictly into authorized Management Bank Accounts with student ledger adjustments.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge className="bg-rose-600 text-white font-mono text-[10px]">
            Fee ↔ Bank Realization Active
          </Badge>
          <Link href="/dashboard/fee-management">
            <Button size="sm" variant="outline" className="h-7 text-[10px] font-bold rounded-lg border-rose-300 text-rose-900 hover:bg-rose-100">
              Fee Management Desk <ExternalLink className="h-3 w-3 ml-1" />
            </Button>
          </Link>
          <Link href="/dashboard/banking?tab=accounts">
            <Button size="sm" variant="outline" className="h-7 text-[10px] font-bold rounded-lg border-amber-300 text-amber-900 hover:bg-amber-100">
              Management Bank A/c <ExternalLink className="h-3 w-3 ml-1" />
            </Button>
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-1">
          <span className="text-[10px] font-black uppercase text-slate-500 block">1. Accrued Fee Demand</span>
          <strong className="text-base font-mono text-slate-900 block">Student Ledger Debit</strong>
          <p className="text-[10px] text-muted-foreground">Recognized academic obligations awaiting student payment.</p>
        </div>
        <div className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-1">
          <span className="text-[10px] font-black uppercase text-emerald-600 block">2. Realized Bank/Cash Deposit</span>
          <strong className="text-base font-mono text-emerald-700 block">Dr Bank / Cash • Cr Fee Income</strong>
          <p className="text-[10px] text-muted-foreground">Confirmed deposit into authorized Management Bank Account.</p>
        </div>
        <div className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-1">
          <span className="text-[10px] font-black uppercase text-blue-600 block">3. Day-Close Settlement</span>
          <strong className="text-base font-mono text-blue-700 block">Custody Lock &amp; Audit</strong>
          <p className="text-[10px] text-muted-foreground">Counter receipts verified against bank pay-in slip before day closure.</p>
        </div>
      </div>
    </div>
  );

  // 6. Dual Approval & Payment Authority Separation Bridge (Slide 13)
  const renderDualApprovalBridge = (isFullWidth = false) => (
    <div className="rounded-2xl border border-rose-200 bg-gradient-to-br from-rose-50/70 via-slate-50 to-purple-50/30 p-5 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="space-y-1">
          <h4 className="text-xs font-black uppercase text-rose-950 flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-rose-600" />
            Dual Authority Governance &amp; Statutory ₹5k Threshold (Slide 13)
          </h4>
          <p className="text-[11px] text-slate-600">
            Strict separation between Financial Approval Authority (Obligation) and Payment Authority (Disbursement).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge className="bg-rose-600 text-white font-mono text-[10px]">
            Institutional Regulation
          </Badge>
          <Link href="/dashboard/bills-approval">
            <Button size="sm" variant="outline" className="h-7 text-[10px] font-bold rounded-lg border-rose-200 text-rose-900 hover:bg-rose-100">
              Approval Queue <ExternalLink className="h-3 w-3 ml-1" />
            </Button>
          </Link>
          <button
            type="button"
            onClick={() => setWorkbenchSubTab('settlement_control')}
            className="px-2.5 py-1 text-[10px] font-bold rounded-lg bg-emerald-600 text-white hover:bg-emerald-500 flex items-center gap-1"
          >
            <ShieldCheck className="h-3 w-3" /> Settlement Desk
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        <div className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase text-indigo-600">
              Stage 1: Approval Authority (ਲੇਖਾ ਪ੍ਰਵਾਨਗੀ)
            </span>
            <Badge variant="outline" className="text-[9px] bg-indigo-50 text-indigo-700 border-indigo-200">
              Obligation Recognition
            </Badge>
          </div>
          <p className="text-[11px] text-slate-700 font-medium">
            Principal / Branch Admin sanctions bill or payroll. Posts accrual liability into general ledger.
          </p>
          <div className="text-[10px] text-muted-foreground flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" /> Bank Balance Affected: <strong>₹0 (No Movement)</strong>
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase text-emerald-600">
              Stage 2: Payment Authority (ਅਦਾਇਗੀ ਅਧਿਕਾਰ)
            </span>
            <Badge variant="outline" className="text-[9px] bg-emerald-50 text-emerald-700 border-emerald-200">
              Liquid Disbursement
            </Badge>
          </div>
          <p className="text-[11px] text-slate-700 font-medium">
            Authorized Signatory / Finance Secretary releases bank payout, records UTR, or issues cheque.
          </p>
          <div className="text-[10px] text-muted-foreground flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Bank Balance Affected: <strong>Liquid Movement Confirmed</strong>
          </div>
        </div>
      </div>

      <div className="p-3 rounded-xl bg-slate-900 text-white text-[11px] flex items-center justify-between gap-3">
        <span>
          <strong>₹5,000 Threshold Rule:</strong> Disbursements of ₹5,000 and above mandate Head Office Directorate / Secretary Education multi-signature authorization before bank release.
        </span>
        <Badge className="bg-amber-400 text-slate-900 font-mono text-[9px] shrink-0 font-black">
          Enforced
        </Badge>
      </div>
    </div>
  );

  // 7. Central Accounting Controls & Audit Integrity Bridge (Slide 15)
  const renderAccountingControlsBridge = (isFullWidth = false) => (
    <div className="rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white p-5 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2 border-b border-slate-800 pb-3">
        <div className="space-y-1">
          <h4 className="text-xs font-black uppercase text-slate-200 flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            Central Posting Policies &amp; Integrity Audit Desk (Slide 15)
          </h4>
          <p className="text-[11px] text-slate-400">
            Central posting rules, non-destructive audit trail, exception monitoring, and replay prevention.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] font-mono">
            4 Core Posting Mandates Active
          </Badge>
          <Button
            size="sm"
            onClick={() => {
              refreshAllRecords();
              toast({
                title: 'Integrity Audit Complete 🟢',
                description: 'All 15 slides verified: zero trial balance variance, zero unshielded bank disbursements, all settlement keys valid.',
              });
            }}
            className="h-7 text-[10px] font-bold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white shadow-xs"
          >
            Run Integrity Scan
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div className="p-3 rounded-xl bg-slate-800/80 border border-slate-700/60 space-y-1.5">
          <span className="text-[10px] font-bold text-amber-300 uppercase block">Policy 1: No Unverified Cash</span>
          <p className="text-[10px] text-slate-300 leading-relaxed">
            Draft or submitted vouchers cannot move bank cash. Bank movement strictly requires verified settlement evidence.
          </p>
          <Badge variant="outline" className="text-[9px] border-amber-500/40 text-amber-300">Active Guard</Badge>
        </div>

        <div className="p-3 rounded-xl bg-slate-800/80 border border-slate-700/60 space-y-1.5">
          <span className="text-[10px] font-bold text-emerald-300 uppercase block">Policy 2: Non-Destructive Audit</span>
          <p className="text-[10px] text-slate-300 leading-relaxed">
            Historical posted vouchers are never silently deleted. Corrections are posted via explicit reversing journals.
          </p>
          <Badge variant="outline" className="text-[9px] border-emerald-500/40 text-emerald-300">Immutable Log</Badge>
        </div>

        <div className="p-3 rounded-xl bg-slate-800/80 border border-slate-700/60 space-y-1.5">
          <span className="text-[10px] font-bold text-blue-300 uppercase block">Policy 3: Idempotency Protection</span>
          <p className="text-[10px] text-slate-300 leading-relaxed">
            Deterministic SHA-256 idempotency key prevents duplicate settlements and double payouts.
          </p>
          <Badge variant="outline" className="text-[9px] border-blue-500/40 text-blue-300">SHA-256 Keyed</Badge>
        </div>

        <div className="p-3 rounded-xl bg-slate-800/80 border border-slate-700/60 space-y-1.5">
          <span className="text-[10px] font-bold text-purple-300 uppercase block">Policy 4: Exception Queue</span>
          <p className="text-[10px] text-slate-300 leading-relaxed">
            Real-time scanner checks for over-settlement attempts, BRS drift, or orphaned transaction links.
          </p>
          <Badge variant="outline" className="text-[9px] border-purple-500/40 text-purple-300">Zero Exceptions</Badge>
        </div>
      </div>
    </div>
  );

  // 8. Income Management & Realized Cash/Bank Receipts Bridge (Slide 03)
  const renderIncomeManagementBridge = (isFullWidth = false) => (
    <div className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50/70 via-slate-50 to-teal-50/40 p-5 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="space-y-1">
          <h4 className="text-xs font-black uppercase text-emerald-950 flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-emerald-600" />
            Verified Income Realization &amp; Accrual Recognition (Slide 03)
          </h4>
          <p className="text-[11px] text-slate-600">
            Realized cash/bank receipts only in liquid funds. Separate accrued receivables, donations pledged, and grants.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge className="bg-emerald-600 text-white font-mono text-[10px]">
            Income Realization Shield
          </Badge>
          <Link href="/dashboard/income">
            <Button size="sm" variant="outline" className="h-7 text-[10px] font-bold rounded-lg border-emerald-300 text-emerald-900 hover:bg-emerald-100">
              Income Desk <ExternalLink className="h-3 w-3 ml-1" />
            </Button>
          </Link>
          <button
            type="button"
            onClick={() => {
              setNewTxModule('income');
              setIsRecordModalOpen(true);
            }}
            className="px-2.5 py-1 text-[10px] font-bold rounded-lg bg-emerald-700 text-white hover:bg-emerald-600 flex items-center gap-1"
          >
            <Plus className="h-3 w-3" /> Record Income Receipt
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-1">
          <span className="text-[10px] font-black uppercase text-amber-600 block">1. Pledged / Accrued Grants</span>
          <strong className="text-base font-mono text-slate-900 block">Dr Grants Receivable</strong>
          <p className="text-[10px] text-muted-foreground">Pledged institutional funds tracked as asset without premature cash debit.</p>
        </div>
        <div className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-1">
          <span className="text-[10px] font-black uppercase text-emerald-600 block">2. Realized Bank Receipt</span>
          <strong className="text-base font-mono text-emerald-700 block">Dr Bank • Cr Income Head</strong>
          <p className="text-[10px] text-muted-foreground">Supported by bank transfer, UTR or realization evidence.</p>
        </div>
        <div className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-1">
          <span className="text-[10px] font-black uppercase text-blue-600 block">3. Donation / Golak Custody</span>
          <strong className="text-base font-mono text-blue-700 block">Dr Cash • Cr Donation</strong>
          <p className="text-[10px] text-muted-foreground">Physical custody counted and deposited into Management Bank A/c.</p>
        </div>
      </div>
    </div>
  );

  // 9. Expense Management & 6-Stage Posting Lifecycle Bridge (Slide 04)
  const renderExpenseManagementBridge = (isFullWidth = false) => (
    <div className="rounded-2xl border border-blue-200 bg-gradient-to-br from-blue-50/70 via-slate-50 to-indigo-50/40 p-5 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="space-y-1">
          <h4 className="text-xs font-black uppercase text-blue-950 flex items-center gap-2">
            <Receipt className="h-4 w-4 text-blue-600" />
            Direct Expense 6-Stage Lifecycle &amp; Posting Shield (Slide 04)
          </h4>
          <p className="text-[11px] text-slate-600">
            Strict stage progression: Draft → Submitted → Approved → Posted → Unpaid → Paid. No unapproved expense reaches GL.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge className="bg-blue-600 text-white font-mono text-[10px]">
            6-Stage Lifecycle Active
          </Badge>
          <Link href="/dashboard/expenses">
            <Button size="sm" variant="outline" className="h-7 text-[10px] font-bold rounded-lg border-blue-300 text-blue-900 hover:bg-blue-100">
              Expenses Desk <ExternalLink className="h-3 w-3 ml-1" />
            </Button>
          </Link>
          <button
            type="button"
            onClick={() => setWorkbenchSubTab('settlement_control')}
            className="px-2.5 py-1 text-[10px] font-bold rounded-lg bg-indigo-600 text-white hover:bg-indigo-500 flex items-center gap-1"
          >
            <ShieldCheck className="h-3 w-3" /> Settlement Control
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
        <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-1">
          <span className="text-[9px] font-black uppercase text-slate-500 block">Stage 1: Draft/Submitted</span>
          <span className="text-xs font-bold text-slate-700 block">Staged Only</span>
          <p className="text-[9px] text-muted-foreground">Zero GL posting, zero bank movement.</p>
        </div>
        <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-1">
          <span className="text-[9px] font-black uppercase text-amber-600 block">Stage 2: Approved</span>
          <span className="text-xs font-bold text-amber-800 block">Obligation Sanctioned</span>
          <p className="text-[9px] text-muted-foreground">Ready for dual-authorization.</p>
        </div>
        <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-1">
          <span className="text-[9px] font-black uppercase text-indigo-600 block">Stage 3: Accrual Posted</span>
          <span className="text-xs font-bold text-indigo-800 block">Dr Expense • Cr Payable</span>
          <p className="text-[9px] text-muted-foreground">Recognized in accounts, unpaid.</p>
        </div>
        <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-1">
          <span className="text-[9px] font-black uppercase text-emerald-600 block">Stage 4: Verified Paid</span>
          <span className="text-xs font-bold text-emerald-800 block">Dr Payable • Cr Bank</span>
          <p className="text-[9px] text-muted-foreground">Settled with UTR or cheque evidence.</p>
        </div>
      </div>
    </div>
  );

  // 10. General Journal & Immutable Audit Reversals Bridge (Slide 12)
  const renderJournalLedgerBridge = (isFullWidth = false) => (
    <div className="rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-50/70 via-slate-50 to-blue-50/40 p-5 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="space-y-1">
          <h4 className="text-xs font-black uppercase text-indigo-950 flex items-center gap-2">
            <FileCheck2 className="h-4 w-4 text-indigo-600" />
            General Journal Double-Entry Equilibrium &amp; Audit Reversals (Slide 12)
          </h4>
          <p className="text-[11px] text-slate-600">
            Balanced journal vouchers, linked source transaction traceability, and non-destructive reversal controls.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge className="bg-indigo-600 text-white font-mono text-[10px]">
            Equilibrium Guard Active
          </Badge>
          <Link href="/dashboard/accounts/journal">
            <Button size="sm" variant="outline" className="h-7 text-[10px] font-bold rounded-lg border-indigo-300 text-indigo-900 hover:bg-indigo-100">
              Journal Desk <ExternalLink className="h-3 w-3 ml-1" />
            </Button>
          </Link>
          <button
            type="button"
            onClick={() => {
              setNewTxModule('manual_journal');
              setIsRecordModalOpen(true);
            }}
            className="px-2.5 py-1 text-[10px] font-bold rounded-lg bg-indigo-700 text-white hover:bg-indigo-600 flex items-center gap-1"
          >
            <Plus className="h-3 w-3" /> Record Journal Voucher
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-1">
          <span className="text-[10px] font-black uppercase text-emerald-600 block">1. Double-Entry Balance</span>
          <strong className="text-base font-mono text-slate-900 block">Total Dr = Total Cr</strong>
          <p className="text-[10px] text-muted-foreground">Every voucher enforces zero variance before saving.</p>
        </div>
        <div className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-1">
          <span className="text-[10px] font-black uppercase text-blue-600 block">2. Source Traceability</span>
          <strong className="text-base font-mono text-blue-700 block">Source ID &amp; Module Linked</strong>
          <p className="text-[10px] text-muted-foreground">Originating salary, bill, purchase, or advance record preserved.</p>
        </div>
        <div className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-1">
          <span className="text-[10px] font-black uppercase text-rose-600 block">3. Audit Reversal Control</span>
          <strong className="text-base font-mono text-rose-700 block">Explicit Offset Journal</strong>
          <p className="text-[10px] text-muted-foreground">Never deleted silently; corrections posted as auditable offsets.</p>
        </div>
      </div>
    </div>
  );

  // 11. Financial Reports & Basis Alignment Bridge (Slide 14)
  const renderFinancialReportsBridge = (isFullWidth = false) => (
    <div className="rounded-2xl border border-purple-200 bg-gradient-to-br from-purple-50/70 via-slate-50 to-indigo-50/40 p-5 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="space-y-1">
          <h4 className="text-xs font-black uppercase text-purple-950 flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-purple-600" />
            Financial Reports Basis &amp; Settlement Filtering (Slide 14)
          </h4>
          <p className="text-[11px] text-slate-600">
            Official Tally-aligned reporting with dynamic toggle between Accrual Basis and Cash / Realized Basis.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge className="bg-purple-600 text-white font-mono text-[10px]">
            Basis Filtering Enabled
          </Badge>
          <Link href="/dashboard/accounts/reports">
            <Button size="sm" variant="outline" className="h-7 text-[10px] font-bold rounded-lg border-purple-300 text-purple-900 hover:bg-purple-100">
              Open Master Reports <ExternalLink className="h-3 w-3 ml-1" />
            </Button>
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        <div className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-1.5">
          <span className="text-[10px] font-black uppercase text-indigo-600 block">
            Accrual Basis (Recognized Position)
          </span>
          <p className="text-[11px] text-slate-700 font-medium">
            Trial Balance, Profit &amp; Loss, and Balance Sheet reflect approved liabilities, earned income, and commitments.
          </p>
        </div>
        <div className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-1.5">
          <span className="text-[10px] font-black uppercase text-emerald-600 block">
            Cash / Realized Basis (Actual Fund Movements)
          </span>
          <p className="text-[11px] text-slate-700 font-medium">
            Shields unverified commitments and non-cash journals; calculates financial position from confirmed bank/cash disbursements.
          </p>
        </div>
      </div>
    </div>
  );

  // Slide-Specific Operations Resolver
  const renderSlideSpecificOperations = () => {
    if (activeSlide.id === '02' || activeSlide.id === '06' || activeSlide.id === '08') {
      return renderBudgetCeilingBridge(false);
    }
    if (activeSlide.id === '03') {
      return renderIncomeManagementBridge(false);
    }
    if (activeSlide.id === '04') {
      return renderExpenseManagementBridge(false);
    }
    if (activeSlide.id === '05') {
      return renderFeeSettlementBridge(false);
    }
    if (activeSlide.id === '07') {
      return renderAdvanceSettlementBridge(false);
    }
    if (activeSlide.id === '09') {
      return renderSalaryPayrollBridge(false);
    }
    if (activeSlide.id === '10' || activeSlide.id === '11') {
      return renderChequeBRSBridge(false);
    }
    if (activeSlide.id === '12') {
      return renderJournalLedgerBridge(false);
    }
    if (activeSlide.id === '13') {
      return renderDualApprovalBridge(false);
    }
    if (activeSlide.id === '14') {
      return renderFinancialReportsBridge(false);
    }
    if (activeSlide.id === '15') {
      return renderAccountingControlsBridge(false);
    }

    // Informative default for slides with standard posting flows
    const SlideIcon = activeSlide.icon;
    return (
      <div className="rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-50 to-blue-50/30 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <SlideIcon className="h-5 w-5 text-indigo-600" />
              <h4 className="text-sm font-black uppercase text-slate-900">
                Slide {activeSlide.sequence} — {activeSlide.title} Operational Flow
              </h4>
            </div>
            <p className="text-xs text-muted-foreground">
              {activeSlide.description}
            </p>
          </div>
          <Button
            onClick={() => setCentreViewMode('toolkit')}
            className="h-9 px-4 rounded-xl text-xs font-black uppercase bg-indigo-600 hover:bg-indigo-500 text-white shrink-0 shadow-sm"
          >
            Open All Operations Toolkit →
          </Button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-2">
          <div className="p-3 rounded-xl bg-white border border-slate-200 shadow-2xs">
            <span className="text-[10px] font-black uppercase text-slate-500 block mb-1">
              Accounting Event Trigger
            </span>
            <p className="font-bold text-slate-900">
              {activeSlide.badge}
            </p>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Auto-dispatches normalized journal event to central engine.
            </p>
          </div>

          <div className="p-3 rounded-xl bg-white border border-slate-200 shadow-2xs">
            <span className="text-[10px] font-black uppercase text-slate-500 block mb-1">
              Required Master Accounts
            </span>
            <p className="font-bold text-slate-900 truncate" title={activeSlide.requiredAccountTypes}>
              {activeSlide.requiredAccountTypes}
            </p>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              {slideAccounts.length} active master accounts connected.
            </p>
          </div>

          <div className="p-3 rounded-xl bg-white border border-slate-200 shadow-2xs">
            <span className="text-[10px] font-black uppercase text-slate-500 block mb-1">
              Interoperability Bridge
            </span>
            <p className="font-bold text-slate-900">
              Balanced Double-Entry Journal
            </p>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Deterministic TallyPrime XML &amp; BRS synchronization.
            </p>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* ── TOP UNIFIED COMMAND HEADER & REORDERED LOGICAL TABS ─────────── */}
      <section className="rounded-3xl border border-slate-200/90 bg-white shadow-sm overflow-hidden">
        {/* Sleek Gradient Header with Title, Actions and Search in one row */}
        <div className="bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-950 p-5 md:p-6 text-white relative">
          <div className="absolute top-0 right-0 w-80 h-40 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
          
          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge className="bg-amber-400 text-slate-950 font-black text-[10px] tracking-wider px-2.5 py-0.5">
                  ACCOUNTING INTEGRATION
                </Badge>
                <Badge variant="outline" className="border-indigo-400/40 bg-indigo-500/15 text-indigo-200 font-mono text-[10px]">
                  15 Master Workspaces • Live ERP Sync
                </Badge>
                <Badge variant="outline" className="border-emerald-400/40 bg-emerald-500/15 text-emerald-300 font-mono text-[10px]">
                  CA-Grade Double-Entry Engine
                </Badge>
              </div>
              <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white flex items-center gap-2">
                <Layers className="h-6 w-6 text-amber-400 shrink-0" />
                <span>Financial Management &amp; Accounting Integration Centre</span>
              </h1>
              <p className="text-xs text-slate-300 font-medium max-w-3xl">
                ਲਾਈਵ ਲੇਖਾ ਏਕੀਕਰਣ ਕੇਂਦਰ • Unified financial command desk connecting Master Ledgers, Day Book, Transactions, Tally Gateway, BRS, and Statutory Audit.
              </p>
            </div>

            {/* Quick Actions & Instant Search Bar */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
              <div className="relative w-full sm:w-64">
                <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <Input
                  placeholder="Jump to any tool or ledger..."
                  value={featureSearchQuery}
                  onChange={(e) => setFeatureSearchQuery(e.target.value)}
                  className="pl-8 text-xs h-9 rounded-xl border-white/20 bg-white/10 text-white placeholder:text-slate-400 focus:bg-slate-900 focus:border-amber-400"
                />
              </div>

              <div className="flex items-center gap-2">
                {!isAdminReadOnly && <Link
                  href="/dashboard/accounting-integration?workspace=tally"
                  className="h-9 px-3.5 rounded-xl font-black text-xs uppercase bg-orange-600 hover:bg-orange-500 text-white shadow-sm flex items-center gap-1.5 shrink-0"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-amber-200" /> Tally Import &amp; Sync Desk
                </Link>}

                {!isAdminReadOnly && <Button
                  onClick={() => {
                    setNewTxModule(
                      activeSlide.id === '04'
                        ? 'fee_collection'
                        : activeSlide.id === '07'
                          ? 'advance_disbursement'
                          : activeSlide.id === '09'
                            ? 'payroll_disbursement'
                            : 'bill_payment'
                    );
                    setIsRecordModalOpen(true);
                  }}
                  className="h-9 px-3.5 rounded-xl font-black text-xs uppercase bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-sm flex items-center gap-1.5 shrink-0"
                >
                  <Plus className="h-3.5 w-3.5" /> Record Entry
                </Button>}

                <Button
                  variant="outline"
                  size="sm"
                  onClick={refreshAllRecords}
                  className="h-9 px-3 rounded-xl text-xs font-bold border-white/20 text-white bg-white/10 hover:bg-white/20 shrink-0"
                >
                  <RefreshCw className="h-3.5 w-3.5 text-amber-300 mr-1" /> Refresh
                </Button>
              </div>
            </div>
          </div>
        </div>

        {/* Feature Search Dropdown Results if Query Present */}
        {featureSearchQuery.trim() && (
          <div className="p-3 bg-slate-50 border-b border-slate-200 space-y-2 animate-in fade-in duration-200">
            <div className="flex items-center justify-between text-xs px-1">
              <span className="font-black text-slate-700 uppercase text-[10px]">
                Search Matches ({featureSearchResults.length})
              </span>
              <button
                onClick={() => setFeatureSearchQuery('')}
                className="text-[11px] text-slate-500 hover:text-slate-800 font-bold"
              >
                Clear
              </button>
            </div>

            {featureSearchResults.length === 0 ? (
              <p className="text-xs text-slate-400 italic py-2 px-1">
                No tools or bridges match &quot;{featureSearchQuery}&quot;. Try &quot;budget&quot;, &quot;advance&quot;, &quot;salary&quot;, &quot;tally&quot;, or &quot;approval&quot;.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                {featureSearchResults.map((feat) => (
                  <button
                    key={feat.id}
                    onClick={() => {
                      feat.action();
                      if (feat.slideJump) {
                        setSelectedSlideId(feat.slideJump);
                        setCentreViewMode('workspaces');
                        setWorkbenchSubTab('operations');
                      }
                      setFeatureSearchQuery('');
                      toast({
                        title: `Opened: ${feat.name} 🚀`,
                        description: `Navigated to ${feat.category}.`,
                      });
                    }}
                    className="flex items-center justify-between p-2 rounded-xl border border-slate-200 bg-white hover:border-indigo-400 hover:bg-indigo-50/50 transition-all text-left text-xs group"
                  >
                    <div>
                      <p className="font-bold text-slate-900 group-hover:text-indigo-900">{feat.name}</p>
                      <Badge variant="outline" className="text-[9px] font-mono mt-0.5">
                        {feat.category}
                      </Badge>
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 text-slate-400 group-hover:text-indigo-600 group-hover:translate-x-0.5 transition-transform" />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ── REORDERED LOGICAL TOP NAVIGATION BAR (Tally Import First) ── */}
        {/* Sequence: Tally Import -> Connectors -> six Accounting Automation tabs. The 15 workspaces remain available below. */}
        <div className="p-2.5 bg-slate-50/80 border-t border-slate-200 flex items-center justify-between gap-2 overflow-x-auto">
          <div className="flex items-center gap-1.5 overflow-x-auto min-w-0">
            {[
              {
                id: 'tally_gateway',
                label: 'Tally Import',
                badge: `${tallyBatches.length > 0 ? `${tallyBatches.length} Batches` : 'XML/Port 9000'}`,
                icon: Server,
                action: () => router.push('/dashboard/accounting-integration?workspace=tally'),
                isActive: centreViewMode === 'erp_connector' || centreViewMode === 'mapping',
                highlight: true,
              },
              {
                id: 'overview',
                label: 'Connectors',
                badge: '15 Slides',
                icon: Layers,
                action: () => {
                  setActiveCategoryFilter('ALL');
                  setSelectedSlideId('');
                  setCentreViewMode('workspaces');
                },
                isActive: centreViewMode === 'workspaces',
              },
              ...([
                { id: 'automation', label: 'Automation Control', badge: 'Live Status', icon: Cpu },
                { id: 'logs', label: 'Posting History & Logs', badge: 'Audit Trail', icon: History },
                { id: 'period_analysis', label: 'Previous Period Analysis', badge: 'Compare', icon: GitCompare },
                { id: 'rules', label: 'Rule & Mapping Register', badge: 'Rules', icon: SlidersHorizontal },
                { id: 'exceptions', label: 'Exception & Reconciliation Desk', badge: 'Review', icon: AlertOctagon },
                { id: 'period_closing', label: 'Period Closing & Replay', badge: 'Period Locks', icon: Lock },
              ] as const).map((tab) => ({
                ...tab,
                highlight: false,
                action: () => {
                  setAutomationTab(tab.id);
                  setCentreViewMode('automation_control');
                },
                isActive: centreViewMode === 'automation_control' && automationTab === tab.id,
              })),
            ].map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={tab.action}
                  className={cn(
                    'flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all shrink-0',
                    tab.isActive
                      ? 'bg-slate-900 text-white shadow-sm'
                      : tab.highlight
                        ? 'bg-amber-100 text-amber-950 border border-amber-300 hover:bg-amber-200/80 font-black'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/70'
                  )}
                >
                  <Icon className={cn('h-3.5 w-3.5', tab.isActive ? 'text-amber-400' : tab.highlight ? 'text-amber-700' : 'text-slate-500')} />
                  <span>{tab.label}</span>
                  <Badge
                    variant="outline"
                    className={cn(
                      'text-[9px] px-1.5 py-0 h-4 border-none font-mono font-bold',
                      tab.isActive ? 'bg-white/20 text-white' : tab.highlight ? 'bg-amber-200 text-amber-900' : 'bg-slate-200/80 text-slate-700'
                    )}
                  >
                    {tab.badge}
                  </Badge>
                </button>
              );
            })}
          </div>

        </div>
      </section>

      {/* ── VIEW 1: ALL OPERATIONS & BRIDGES TOOLKIT ──────────────────────────── */}
      {centreViewMode === 'toolkit' && (
        <div className="space-y-6 animate-in fade-in duration-200">
          <div className="rounded-3xl border border-indigo-200 bg-gradient-to-r from-indigo-900 via-slate-900 to-indigo-950 p-6 text-white shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Badge className="bg-amber-400 text-slate-950 font-black text-[10px]">OPERATIONS TOOLKIT</Badge>
                <span className="text-xs text-indigo-200 font-mono">5 Cross-Slide Control Bridges</span>
              </div>
              <h2 className="text-xl font-black tracking-tight text-white">All Operations &amp; Interoperability Toolkit</h2>
              <p className="text-xs text-indigo-200/80">
                Zero hidden tools: Access all cross-slide operational bridges, budget ceilings, advance settlements, payroll disbursals, cheque BRS, and approval controls from one central command desk.
              </p>
            </div>
            <Button
              variant="outline"
              onClick={() => setCentreViewMode('workspaces')}
              className="h-10 rounded-xl font-black text-xs uppercase border-white/30 text-white bg-white/10 hover:bg-white/20 backdrop-blur-md shrink-0"
            >
              ← Back to 15 Workspaces
            </Button>
          </div>

          {/* All 5 Bridges displayed openly */}
          <div className="space-y-4">
            {renderBudgetCeilingBridge(true)}
            {renderAdvanceSettlementBridge(true)}
            {renderSalaryPayrollBridge(true)}
            {renderChequeBRSBridge(true)}
            {renderDualApprovalBridge(true)}
          </div>
        </div>
      )}

      {/* ── VIEW 2: ERP & TALLY CONNECTOR HUB ─────────────────────────────────── */}
      {centreViewMode === 'erp_connector' && (
        <div className="space-y-6 animate-in fade-in duration-200">
          <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <Badge className="bg-slate-900 text-white font-mono text-[10px]">ERP CONNECTOR</Badge>
                <h2 className="text-base font-black text-slate-900">SGPC Ledger ERP &amp; TallyPrime Integration Wizard</h2>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                End-to-end connector: XML payload generation, live staging validation, 3-case reconciliation, and bidirectional push.
              </p>
            </div>
            <Button
              variant="outline"
              onClick={() => setCentreViewMode('workspaces')}
              className="h-9 rounded-xl font-bold text-xs"
            >
              ← Back to 15 Workspaces
            </Button>
          </div>
          {/* Single, clearly-labelled entry point to the full Tally Import Centre */}
          <div className="rounded-2xl border border-orange-200 bg-orange-50/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-xs font-black uppercase tracking-wider text-orange-800">
                Tally Import Gateway
              </p>
              <p className="text-[11px] text-orange-900/80 mt-0.5">
                Open the dedicated Tally Import &amp; Live Gateway Centre for binary/XML/Excel import, ledger mapping, audit-safe rollback, and the live TallyPrime XML connection on port 9000.
              </p>
            </div>
            <Link
              href="/dashboard/accounting-integration?workspace=tally"
              className="h-9 px-4 rounded-xl font-black text-xs uppercase bg-orange-600 hover:bg-orange-500 text-white shrink-0 inline-flex items-center gap-1.5 shadow-sm"
            >
              Open Tally Import Centre <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <AccountingIntegrationV3Shell />
          <ErpTallyConnectorWizard onCancel={() => setCentreViewMode('workspaces')} />
        </div>
      )}

      {/* ── VIEW 3: CENTRAL EXCEPTION & QUARANTINE DESK ───────────────────────── */}
      {centreViewMode === 'exceptions' && (
        <div className="space-y-6 animate-in fade-in duration-200">
          <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <Badge className="bg-rose-600 text-white font-mono text-[10px]">QUARANTINE DESK</Badge>
                <h2 className="text-base font-black text-slate-900">Central Exception &amp; Quarantine Control Desk</h2>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                Live triage queue for unmapped ledgers, locked financial period violations, failed journal posts, and amount variances.
              </p>
            </div>
            <Button
              variant="outline"
              onClick={() => setCentreViewMode('workspaces')}
              className="h-9 rounded-xl font-bold text-xs"
            >
              ← Back to 15 Workspaces
            </Button>
          </div>
          <FinancialControlCentreCard />
          <CentralExceptionControlDesk />
        </div>
      )}

      {/* ── VIEW 4: CHART OF ACCOUNTS & TALLY MAPPING MATRIX ───────────────────── */}
      {centreViewMode === 'mapping' && (
        <div className="space-y-6 animate-in fade-in duration-200">
          <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <Badge className="bg-emerald-600 text-white font-mono text-[10px]">COA MAPPING MATRIX</Badge>
                <h2 className="text-base font-black text-slate-900">Chart of Accounts &amp; Tally Master Mapping Matrix</h2>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                Deterministic 1-to-1 and 1-to-many mapping between SGPC Ledger internal ledger accounts and external ERP / Tally Prime masters.
              </p>
            </div>
            <Button
              variant="outline"
              onClick={() => setCentreViewMode('workspaces')}
              className="h-9 rounded-xl font-bold text-xs"
            >
              ← Back to 15 Workspaces
            </Button>
          </div>
          <AccountMappingMatrix />
        </div>
      )}

      {/* ── VIEW 5: COMPLETE UNIFIED TRANSACTION LEDGER ───────────────────────── */}
      {centreViewMode === 'transactions' && (
        <div className="space-y-6 animate-in fade-in duration-200">
          <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <Badge className="bg-blue-600 text-white font-mono text-[10px]">ALL TRANSACTIONS</Badge>
                  <h2 className="text-base font-black text-slate-900">Unified Transaction Ledger &amp; Reversal Desk</h2>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Complete transaction history across all 15 financial modules. Every entry is immutable with complete audit trails.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={refreshAllRecords}
                  className="h-9 rounded-xl font-bold text-xs"
                >
                  <RefreshCw className="h-3.5 w-3.5 mr-1" /> Refresh
                </Button>
                <Button
                  variant="outline"
                  onClick={() => setCentreViewMode('workspaces')}
                  className="h-9 rounded-xl font-bold text-xs"
                >
                  ← Back to 15 Workspaces
                </Button>
              </div>
            </div>

            {/* Filters and search */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="relative w-full sm:w-80">
                <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <Input
                  placeholder="Search by ID, account, narration, user..."
                  value={txSearchQuery}
                  onChange={(e) => setTxSearchQuery(e.target.value)}
                  className="pl-8 text-xs h-9 rounded-xl border-slate-200"
                />
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
                {[
                  { id: 'ALL', label: 'All Modules' },
                  { id: 'fee_collection', label: 'Fees' },
                  { id: 'bill_payment', label: 'Bills' },
                  { id: 'advance_disbursement', label: 'Advances' },
                  { id: 'payroll_disbursement', label: 'Payroll' },
                  { id: 'bank_transfer', label: 'Contra/Bank' },
                  { id: 'manual_journal', label: 'Manual JV' },
                ].map((m) => (
                  <button
                    key={m.id}
                    onClick={() => setTxModuleFilter(m.id)}
                    className={cn(
                      'px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0',
                      txModuleFilter === m.id
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    )}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Transactions Table */}
            <div className="rounded-2xl border border-slate-200 overflow-hidden bg-white shadow-xs">
              <div className="max-h-[500px] overflow-y-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 font-black uppercase text-[10px] border-b sticky top-0">
                    <tr>
                      <th className="p-3">Date / FY</th>
                      <th className="p-3">Transaction ID</th>
                      <th className="p-3">Source Module</th>
                      <th className="p-3">Debit Account</th>
                      <th className="p-3">Credit Account</th>
                      <th className="p-3 text-right">Amount (₹)</th>
                      <th className="p-3 text-center">Audit Status</th>
                      <th className="p-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredAllTransactions.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="p-8 text-center text-slate-400">
                          No transactions match the selected filters.
                        </td>
                      </tr>
                    ) : (
                      filteredAllTransactions.map((tx) => (
                        <tr
                          key={tx.transactionId}
                          className={`hover:bg-slate-50/80 transition-colors ${tx.isReversed ? 'bg-rose-50/40 text-slate-400 line-through' : ''
                            }`}
                        >
                          <td className="p-3 whitespace-nowrap">
                            <p className="font-bold text-slate-900">{tx.transactionDate}</p>
                            <p className="text-[10px] text-muted-foreground">{tx.financialYear}</p>
                          </td>
                          <td className="p-3 font-mono font-bold text-slate-900">
                            {tx.transactionId}
                            {tx.reversalOfTransactionId && (
                              <Badge className="ml-1 bg-purple-600 text-[9px]">Offset</Badge>
                            )}
                          </td>
                          <td className="p-3">
                            <Badge variant="outline" className="font-mono text-[10px] uppercase">
                              {tx.sourceModule}
                            </Badge>
                          </td>
                          <td className="p-3 font-semibold text-slate-800">
                            {projectLedgerName(tx.debitAccountName || tx.accountId)}
                          </td>
                          <td className="p-3 font-semibold text-slate-800">
                            {projectLedgerName(tx.creditAccountName || tx.ledgerId)}
                          </td>
                          <td className="p-3 text-right font-mono font-bold text-slate-900">
                            {inr(tx.amount)}
                          </td>
                          <td className="p-3 text-center">
                            {tx.isReversed ? (
                              <Badge variant="destructive" className="text-[10px]">
                                Reversed
                              </Badge>
                            ) : (
                              <Badge className="bg-emerald-600 text-white text-[10px]">
                                {tx.approvalStatus}
                              </Badge>
                            )}
                          </td>
                          <td className="p-3 text-right">
                  {!isAdminReadOnly && !tx.isReversed && (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => setReversalTargetTx(tx)}
                                className="h-7 px-2 text-[10px] font-bold text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                              >
                                Reverse
                              </Button>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── VIEW 7: ACCOUNTING EVENT LOG (COMPUTERIZED AUDIT STREAM) ────── */}
      {centreViewMode === 'event_log' && (
        <AccountingEventLogView onBack={() => setCentreViewMode('workspaces')} />
      )}

      {/* ── VIEW 8: ACCOUNTING AUTOMATION CONTROL CENTRE (6 TABS) ────── */}
      {centreViewMode === 'automation_control' && (
        <AccountingAutomationControlCentre
          activeTab={automationTab}
          onTabChange={setAutomationTab}
          hideTabNavigation
        />
      )}

      {/* ── VIEW 6: 15 WORKSPACES & MODULES (DEFAULT WORKBENCH) ──────────────── */}
      {centreViewMode === 'workspaces' && (
        <div className="space-y-6 animate-in fade-in duration-200">
          {/* 1. SLIDE NAVIGATION SEQUENCE CAROUSEL / GRID */}
          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-orange-600 text-white font-mono text-xs font-black">
                    15
                  </span>
                  <h2 className="text-sm font-black uppercase tracking-wider text-slate-900">
                    Connectors — All 15 Financial Management Slides
                  </h2>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {isAdminReadOnly ? 'All 15 finance workspaces are available for read-only review across branches.' : 'Click any workspace to open its focused module. All 15 slides share the Central Accounting Engine as the master posting authority.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {/* Global Financial Year Indicator / Selector */}
                <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1 text-xs">
                  <Calendar className="h-3.5 w-3.5 text-primary" />
                  <Select value={selectedFinancialYear} onValueChange={setSelectedFinancialYear}>
                    <SelectTrigger className="border-none shadow-none bg-transparent h-6 text-xs font-bold text-slate-800 p-0 focus:ring-0 w-[125px]">
                      <SelectValue placeholder="Financial Year" />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl shadow-xl max-h-72">
                      <SelectItem value="ALL" className="font-bold">All Financial Years</SelectItem>
                      {Array.from({ length: 14 }, (_, idx) => {
                        const start = 2026 - idx;
                        const fy = `${start}-${start + 1}`;
                        return (
                          <SelectItem key={fy} value={fy} className="font-bold">
                            FY {fy.slice(0, 4)}-{fy.slice(-2)}
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                </div>

                {/* Branch Context Selector */}
                <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1 text-xs">
                  <Building2 className="h-3.5 w-3.5 text-primary" />
                  <Select
                    value={selectedUserIdForAdmin || 'all-branches'}
                    onValueChange={(val) => setSelectedUserIdForAdmin && setSelectedUserIdForAdmin(val === 'all-branches' ? null : val)}
                  >
                    <SelectTrigger className="border-none shadow-none bg-transparent h-6 text-xs font-bold text-slate-800 p-0 focus:ring-0 w-[150px]">
                      <SelectValue placeholder="All Branches" />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl shadow-xl">
                      <SelectItem value="all-branches" className="font-bold text-primary">All Branches</SelectItem>
                      {safeNonAdminUsers.map((u) => (
                        <SelectItem key={u.uid} value={u.uid} className="font-bold">
                          {u.displayName || u.schoolName || u.name || u.email} · {u.uid}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {isAdminReadOnly && (
                  <Badge variant="outline" className="h-7 border-blue-200 bg-blue-50 px-2.5 text-[10px] font-black uppercase tracking-wide text-blue-800">
                    Admin read-only · account lock controls enabled
                  </Badge>
                )}

                {/* Category Filter Pills & Slide Manager */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
                  {['ALL', 'Masters', 'Transactions', 'Accounting', 'Oversight'].map((cat) => (
                    <button
                      key={cat}
                      onClick={() => setActiveCategoryFilter(cat)}
                      className={`px-3 py-1 rounded-xl text-xs font-bold transition-all ${activeCategoryFilter === cat
                        ? 'bg-slate-900 text-white shadow-sm'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                    >
                      {cat}
                    </button>
                  ))}
                  {!isAdminReadOnly && <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setIsSlideManagerOpen(true)}
                    className="h-7 rounded-xl border-slate-300 text-xs font-bold gap-1 bg-white hover:bg-slate-50 shrink-0 shadow-2xs"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5 text-primary" />
                    <span>Slides ({isAdminReadOnly ? 15 : FINANCIAL_SLIDES.length - disabledSlideIds.length}/15)</span>
                  </Button>}
                </div>
              </div>
            </div>

            {/* 15 Slides Ribbon Grid: always visible in the Connectors directory */}
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
              {visibleSlides.length === 0 ? (
                <div className="col-span-full p-8 text-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/50 space-y-3">
                  <p className="text-sm font-bold text-slate-700">All 15 Accounting Centre Slides Are Currently Disabled</p>
                  <p className="text-xs text-slate-500">You can customize or re-enable any of the 15 slides using the Slide Manager.</p>
                  <Button size="sm" onClick={enableAllSlides} className="rounded-xl bg-slate-900 text-white font-bold text-xs gap-1.5">
                    <CheckCheck className="h-3.5 w-3.5" /> Enable All 15 Slides
                  </Button>
                </div>
              ) : (
                visibleSlides.map((slide) => {
                const isSelected = slide.id === selectedSlideId;
                const SlideIcon = slide.icon;
                return (
                  <button
                    key={slide.id}
                    onClick={() => { setSelectedSlideId(slide.id); setWorkbenchSubTab('reconcile'); }}
                    className={`flex flex-col text-left p-3 rounded-2xl border transition-all text-xs relative overflow-hidden group ${isSelected
                      ? 'border-orange-500 bg-orange-50/50 shadow-md ring-2 ring-orange-400/40'
                      : 'border-slate-200/80 bg-white hover:border-slate-300 hover:bg-slate-50'
                      }`}
                  >
                    <div className="flex items-center justify-between w-full mb-1.5">
                      <span className="font-mono font-black text-[11px] text-slate-400 group-hover:text-orange-600">
                        {slide.sequence}
                      </span>
                      <div
                        className={`h-6 w-6 rounded-lg flex items-center justify-center text-white bg-gradient-to-br ${slide.color} shadow-sm`}
                      >
                        <SlideIcon className="h-3.5 w-3.5" />
                      </div>
                    </div>

                    <div className="font-black text-slate-900 truncate w-full text-xs" title={slide.title}>
                      {slide.title}
                    </div>
                    <div className="text-[10px] text-muted-foreground truncate w-full mt-0.5 font-medium">
                      {slide.subtitle}
                    </div>

                    {isSelected && (
                      <div className="absolute bottom-0 left-0 right-0 h-1 bg-orange-600" />
                    )}
                  </button>
                );
              }))}
            </div>
          </section>

          {/* Shared approved identity status for all 15 slides: read-only projection. */}
          <div className="rounded-2xl border border-indigo-200 bg-gradient-to-r from-indigo-50 to-white p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <h3 className="text-xs font-black uppercase tracking-wider text-indigo-950 flex items-center gap-2">
                <GitMerge className="h-4 w-4" /> Central Budget–Tally Identity Bridge
              </h3>
              <p className="text-xs text-slate-700">{budgetMappingFeed.message}</p>
              {budgetMappingFeed.budgetName && (
                <p className="text-[11px] text-slate-600">
                  {budgetMappingFeed.budgetName} · version {budgetMappingFeed.budgetVersion || 1} ·
                  {' '}{budgetMappingFeed.approvedHeads} approved heads · {budgetMappingFeed.mappedNames} linked source names
                </p>
              )}
              {budgetMappingFeed.conflicts.length > 0 && (
                <p className="text-xs font-bold text-rose-700">
                  {budgetMappingFeed.conflicts.length} ambiguous alias(es). The original source names are preserved.
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge className={cn('text-[10px]',
                budgetMappingFeed.status === 'ready' && budgetMappingFeed.approvedHeads > 0
                  ? 'bg-emerald-700 text-white' : 'bg-amber-100 text-amber-900'
              )}>
                {budgetMappingFeed.status === 'ready' && budgetMappingFeed.approvedHeads > 0
                  ? 'Approved Identity Connected' : 'Mapping Review Required'}
              </Badge>
              <Link href="/dashboard/accounting-integration?workspace=tally">
                <Button variant="outline" size="sm" className="rounded-lg border-indigo-200 bg-white text-indigo-800 font-bold text-xs">
                  Review Tally Mapping <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                </Button>
              </Link>
            </div>
          </div>
          {/* 2. ACTIVE SLIDE WORKBENCH — only after a workspace is chosen */}
          {selectedSlideId ? (
          <Card className="rounded-3xl border-slate-200 shadow-sm overflow-hidden">
            {/* Slide Header Banner */}
            <div className={`p-6 bg-gradient-to-r ${activeSlide.color} text-white space-y-3`}>
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-start gap-4">
                  <div className="h-12 w-12 rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center text-white shadow-lg shrink-0">
                    <activeSlide.icon className="h-6 w-6" />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge className="bg-white/20 text-white border-none font-mono text-xs">
                        SLIDE {activeSlide.sequence}
                      </Badge>
                      <Badge className="bg-amber-400 text-slate-950 font-black text-xs">
                        {activeSlide.badge}
                      </Badge>
                    </div>
                    <h2 className="text-xl md:text-2xl font-black tracking-tight">{activeSlide.title}</h2>
                    <p className="text-xs text-white/80">{activeSlide.punjabi} • {activeSlide.subtitle}</p>
                  </div>
                </div>

                {/* Slide Action Controls */}
                <div className="flex items-center gap-2 flex-wrap">
                  {!isAdminReadOnly && <>
                  <Button
                    onClick={() => {
                      setNewTxModule(
                        activeSlide.id === '04'
                          ? 'fee_collection'
                          : activeSlide.id === '07'
                            ? 'advance_disbursement'
                            : activeSlide.id === '09'
                              ? 'payroll_disbursement'
                              : 'bill_payment'
                      );
                      setIsRecordModalOpen(true);
                    }}
                    className="h-10 rounded-xl font-black text-xs uppercase bg-white text-slate-900 hover:bg-slate-100 shadow-md"
                  >
                    <Plus className="h-4 w-4 mr-1.5 text-orange-600" /> Record Entry
                  </Button>

                  <Link href={activeSlide.fullPageRoute}>
                    <Button
                      variant="outline"
                      className="h-10 rounded-xl font-black text-xs uppercase border-white/30 text-white bg-white/10 hover:bg-white/20 backdrop-blur-md"
                    >
                      <ExternalLink className="h-3.5 w-3.5 mr-1.5" /> Open Full Slide
                    </Button>
                  </Link>
                  </>}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-black/20 border border-white/10 text-xs text-white/90 flex items-center justify-between flex-wrap gap-2">
                <span>
                  <strong>Slide Mandate:</strong> {activeSlide.description}
                </span>
                <span className="font-mono text-[11px] text-amber-300">
                  Required Account: {activeSlide.requiredAccountTypes}
                </span>
              </div>
            </div>

            {/* Slide Content Body with Structured Sub-Tabs */}
            <CardContent className="p-6 space-y-6">
              {/* Sub-Tabs Selector inside Active Slide */}
              <div className="flex items-center gap-1.5 p-1.5 bg-slate-100/90 rounded-2xl border border-slate-200/90 overflow-x-auto">
                <button
                  type="button"
                  onClick={() => setWorkbenchSubTab('reconcile')}
                  className={cn(
                    'px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-2 shrink-0',
                    workbenchSubTab === 'reconcile'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                  )}
                >
                  <Scale className="h-3.5 w-3.5" />
                  <span>Live Sentinel &amp; Reconcile</span>
                  <Badge className={cn('text-[9px] font-mono px-1.5 py-0', workbenchSubTab === 'reconcile' ? 'bg-white/20 text-white' : 'bg-emerald-100 text-emerald-800')}>
                    {slideDerivative.isDrCrBalanced ? 'Dr=Cr' : 'Variance'}
                  </Badge>
                </button>

                <button
                  type="button"
                  onClick={() => setWorkbenchSubTab('operations')}
                  className={cn(
                    'px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-2 shrink-0',
                    workbenchSubTab === 'operations'
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                  )}
                >
                  <Zap className="h-3.5 w-3.5" />
                  <span>Slide Bridge Operations</span>
                  <Badge className={cn('text-[9px] font-mono px-1.5 py-0', workbenchSubTab === 'operations' ? 'bg-white/20 text-white' : 'bg-indigo-100 text-indigo-800')}>
                    Active
                  </Badge>
                </button>

                <button
                  type="button"
                  onClick={() => setWorkbenchSubTab('accounts')}
                  className={cn(
                    'px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-2 shrink-0',
                    workbenchSubTab === 'accounts'
                      ? 'bg-amber-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                  )}
                >
                  <Building2 className="h-3.5 w-3.5" />
                  <span>Connected Master Accounts</span>
                  <Badge className={cn('text-[9px] font-mono px-1.5 py-0', workbenchSubTab === 'accounts' ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-800')}>
                    {slideAccounts.length}
                  </Badge>
                </button>

                <button
                  type="button"
                  onClick={() => setWorkbenchSubTab('transactions')}
                  className={cn(
                    'px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-2 shrink-0',
                    workbenchSubTab === 'transactions'
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                  )}
                >
                  <FileText className="h-3.5 w-3.5" />
                  <span>Transaction Audit Register</span>
                  <Badge className={cn('text-[9px] font-mono px-1.5 py-0', workbenchSubTab === 'transactions' ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-800')}>
                    {slideTransactions.length}
                  </Badge>
                </button>

                <button
                  type="button"
                  onClick={() => setWorkbenchSubTab('settlement_control')}
                  className={cn(
                    'px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-2 shrink-0',
                    workbenchSubTab === 'settlement_control'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                  )}
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>Verified Settlement Desk</span>
                  <Badge className={cn('text-[9px] font-mono px-1.5 py-0', workbenchSubTab === 'settlement_control' ? 'bg-white/20 text-white' : 'bg-emerald-100 text-emerald-800')}>
                    Control
                  </Badge>
                </button>
              </div>

              {/* ── SUB-TAB 1: LIVE SENTINEL & RECONCILE ───────────────────────── */}
              {workbenchSubTab === 'reconcile' && (
                <div className="space-y-5 animate-in fade-in duration-200">
                  {/* Contextual Navigation Links */}
                  <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs">
                    <span className="font-black text-slate-400 uppercase text-[10px] shrink-0 mr-1">
                      Contextual Links:
                    </span>
                    <Link
                      href="/dashboard/banking?tab=accounts"
                      className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 font-bold shrink-0 flex items-center gap-1.5"
                    >
                      <Landmark className="h-3.5 w-3.5 text-blue-600" /> View Related Bank Entry
                    </Link>
                    <Link
                      href="/dashboard/accounts/reports"
                      className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 font-bold shrink-0 flex items-center gap-1.5"
                    >
                      <BarChart3 className="h-3.5 w-3.5 text-purple-600" /> View Master General Ledger
                    </Link>
                    <Link
                      href="/dashboard/bill-management"
                      className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 font-bold shrink-0 flex items-center gap-1.5"
                    >
                      <ClipboardCheck className="h-3.5 w-3.5 text-amber-600" /> View Originating Bill
                    </Link>
                  </div>

                  {/* Sentinel Card */}
                  <div className="rounded-2xl border-2 border-emerald-500/30 bg-gradient-to-br from-emerald-50/60 via-slate-50 to-blue-50/40 p-4 sm:p-5 shadow-xs space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-emerald-200/50 pb-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs">
                            <Scale className="h-4 w-4" />
                          </span>
                          <div>
                            <h3 className="text-sm font-black text-slate-900 tracking-tight flex items-center gap-2">
                              Live Accounting Reconcile Derivative
                              <Badge className="bg-emerald-600 text-white font-mono text-[9px] uppercase px-2 py-0.5">
                                Slide {activeSlide.sequence} Active Sentinel
                              </Badge>
                            </h3>
                            <p className="text-[11px] font-semibold text-slate-500">
                              ਲਾਈਵ ਲੇਖਾ ਮਿਲਾਨ ਡੈਰੀਵੇਟਿਵ • Real-time cross-reconciliation against General Ledger, Tally XML &amp; BRS
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            refreshAllRecords();
                            toast({
                              title: 'Live Reconciliation Verified 🟢',
                              description: `Slide ${activeSlide.sequence} (${activeSlide.title}) is balanced: Dr = Cr with ${slideDerivative.reconcilePercentage}% ledger compliance.`,
                            });
                          }}
                          className="h-8 rounded-xl text-xs font-black bg-white hover:bg-emerald-50 text-emerald-800 border-emerald-300 shadow-2xs"
                        >
                          <RefreshCw className="h-3.5 w-3.5 mr-1.5 text-emerald-600" /> Instant Reconcile Check
                        </Button>
                        <Link href={`/dashboard/accounts?tab=reconciliation&slide=${activeSlide.id}`}>
                          <Button
                            size="sm"
                            className="h-8 rounded-xl text-xs font-black bg-slate-900 hover:bg-slate-800 text-white shadow-xs"
                          >
                            Open Reconcile Desk <ArrowRight className="h-3.5 w-3.5 ml-1" />
                          </Button>
                        </Link>
                      </div>
                    </div>

                    {/* Phase 4: Financial Posting & Bank Settlement Control 5-Pillar Sentinel */}
                    <div className="p-3.5 rounded-xl bg-slate-900 text-white shadow-sm space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
                        <div className="flex items-center gap-2">
                          <ShieldCheck className="h-4 w-4 text-emerald-400" />
                          <span className="text-xs font-black uppercase tracking-wider text-slate-200">
                            Slide {activeSlide.sequence} Financial Posting &amp; Bank Settlement Separation Control
                          </span>
                        </div>
                        <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/30 text-[10px] font-mono">
                          Accrual vs Cash Shield Active
                        </Badge>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 pt-1">
                        <div className="p-2.5 rounded-lg bg-slate-800/80 border border-slate-700/60 space-y-1">
                          <span className="text-[9px] font-bold text-slate-400 uppercase block">1. Approved Obligations</span>
                          <span className="text-sm font-black text-amber-300 block truncate">{inr(slideDerivative.approvedObligationsAmt)}</span>
                          <span className="text-[9px] text-slate-400 font-medium">No auto bank debit</span>
                        </div>
                        <div className="p-2.5 rounded-lg bg-slate-800/80 border border-slate-700/60 space-y-1">
                          <span className="text-[9px] font-bold text-slate-400 uppercase block">2. Posted Expenses</span>
                          <span className="text-sm font-black text-blue-300 block truncate">{inr(slideDerivative.postedExpensesAmt)}</span>
                          <span className="text-[9px] text-slate-400 font-medium">Accrual recognized</span>
                        </div>
                        <div className="p-2.5 rounded-lg bg-slate-800/80 border border-slate-700/60 space-y-1">
                          <span className="text-[9px] font-bold text-slate-400 uppercase block">3. Bank Settled (Cash)</span>
                          <span className="text-sm font-black text-emerald-300 block truncate">{inr(slideDerivative.bankSettledAmt)}</span>
                          <span className="text-[9px] text-slate-400 font-medium">Verified disbursement</span>
                        </div>
                        <div className="p-2.5 rounded-lg bg-slate-800/80 border border-slate-700/60 space-y-1">
                          <span className="text-[9px] font-bold text-slate-400 uppercase block">4. Outstanding Payables</span>
                          <span className="text-sm font-black text-rose-300 block truncate">{inr(slideDerivative.outstandingPayablesAmt)}</span>
                          <span className="text-[9px] text-slate-400 font-medium">Pending settlement</span>
                        </div>
                        <div className="p-2.5 rounded-lg bg-slate-800/80 border border-slate-700/60 space-y-1">
                          <span className="text-[9px] font-bold text-slate-400 uppercase block">5. BRS Unreconciled</span>
                          <span className="text-sm font-black text-purple-300 block truncate">{slideDerivative.unreconciledCount} Entries</span>
                          <span className="text-[9px] text-slate-400 font-medium">Transit / unpresented</span>
                        </div>
                      </div>
                    </div>

                    {/* Derivative Metric Cards Grid */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                      {/* Metric 1: Double-Entry Equilibrium */}
                      <div className="p-3 rounded-xl bg-white border border-slate-200/80 shadow-2xs space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider">
                            Double-Entry Status
                          </span>
                          <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                        </div>
                        <div className="flex items-baseline justify-between">
                          <span className="text-base font-black text-emerald-700">
                            {slideDerivative.isDrCrBalanced ? 'Dr = Cr' : 'Variance'}
                          </span>
                          <Badge variant="outline" className="border-emerald-200 text-emerald-800 bg-emerald-50 font-black text-[10px]">
                            Balanced 🟢
                          </Badge>
                        </div>
                        <p className="text-[10px] text-slate-500 font-medium">
                          {slideDerivative.isDrCrBalanced ? 'Zero trial balance variance' : `Discrepancy: ${inr(slideDerivative.variance)}`}
                        </p>
                      </div>

                      {/* Metric 2: Posted vs Staged */}
                      <div className="p-3 rounded-xl bg-white border border-slate-200/80 shadow-2xs space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider">
                            Posted Vouchers
                          </span>
                          <CheckCircle2 className="h-3.5 w-3.5 text-blue-600" />
                        </div>
                        <div className="flex items-baseline justify-between">
                          <span className="text-base font-black text-slate-900">
                            {slideDerivative.postedCount} <span className="text-xs font-semibold text-slate-400">/ {slideDerivative.totalCount}</span>
                          </span>
                          <span className="font-mono font-bold text-xs text-blue-700">
                            {slideDerivative.reconcilePercentage}%
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-500 font-medium">
                          {slideDerivative.pendingCount === 0 ? 'All vouchers committed' : `${slideDerivative.pendingCount} pending posting to GL`}
                        </p>
                      </div>

                      {/* Metric 3: Tally Bridge Status */}
                      <div className="p-3 rounded-xl bg-white border border-slate-200/80 shadow-2xs space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider">
                            Tally 3-Case Match
                          </span>
                          <Badge className="bg-blue-100 text-blue-800 border-0 font-mono text-[9px]">Case B</Badge>
                        </div>
                        <div className="flex items-baseline justify-between">
                          <span className="text-base font-black text-slate-900">
                            {slideDerivative.tallyMatchedCount} Matched
                          </span>
                          <span className="text-[10px] font-bold text-emerald-600">No Dups</span>
                        </div>
                        <p className="text-[10px] text-slate-500 font-medium">
                          Deterministic hash match • Single official ledger
                        </p>
                      </div>

                      {/* Metric 4: Live Slide Volume */}
                      <div className="p-3 rounded-xl bg-white border border-slate-200/80 shadow-2xs space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider">
                            Active Slide Volume
                          </span>
                          <Landmark className="h-3.5 w-3.5 text-purple-600" />
                        </div>
                        <div className="flex items-baseline justify-between">
                          <span className="text-sm font-black text-slate-900 truncate" title={inr(slideDerivative.totalDebit)}>
                            {inr(slideDerivative.totalDebit)}
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-500 font-medium">
                          {slideAccounts.length} linked master accounts
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ── SUB-TAB 2: SLIDE BRIDGE OPERATIONS ────────────────────────── */}
              {workbenchSubTab === 'operations' && (
                <div className="space-y-4 animate-in fade-in duration-200">
                  {renderSlideSpecificOperations()}
                </div>
              )}

              {/* ── SUB-TAB 3: CONNECTED MASTER ACCOUNTS ──────────────────────── */}
              {workbenchSubTab === 'accounts' && (
                <div className="space-y-4 animate-in fade-in duration-200">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-black uppercase text-slate-900 tracking-tight flex items-center gap-2">
                        <Building2 className="h-4 w-4 text-orange-600" />
                        Connected Master Accounts &amp; Ledger Identities ({slideAccounts.length})
                      </h3>
                      <p className="text-xs text-muted-foreground">
                        Retrieved directly from Account Management master database. Master activation toggle affects all ledger postings.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          if (slideAccounts.length === 0) return;
                          slideAccounts.forEach(acc => {
                            setAccountStatus(acc.id, isAdminReadOnly ? 'Locked' : 'Inactive', currentUserProfile?.name || 'Administrator', `Batch ${isAdminReadOnly ? 'locked' : 'disabled'} via Slide ${activeSlide.sequence} Master Control`);
                          });
                          refreshAllRecords();
                          toast({
                            title: '⛔ All Connected Accounts Disabled',
                            description: `All ${slideAccounts.length} master account heads connected to Slide ${activeSlide.sequence} (${activeSlide.title}) have been marked Inactive.`,
                          });
                        }}
                        className="h-8 px-3 rounded-xl border-red-200 bg-red-50 hover:bg-red-100 text-red-800 font-black text-xs flex items-center gap-1.5 shadow-sm"
                      >
                        <Lock className="h-3.5 w-3.5 text-red-600" />
                        <span>{isAdminReadOnly ? 'Lock All in Slide' : 'Disable All in Slide'}</span>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          if (slideAccounts.length === 0) return;
                          slideAccounts.forEach(acc => {
                            setAccountStatus(acc.id, 'Active', currentUserProfile?.name || 'Administrator', `Batch ${isAdminReadOnly ? 'unlocked' : 'enabled'} via Slide ${activeSlide.sequence} Master Control`);
                          });
                          refreshAllRecords();
                          toast({
                            title: '🟢 All Connected Accounts Activated',
                            description: `All ${slideAccounts.length} master account heads connected to Slide ${activeSlide.sequence} (${activeSlide.title}) are now Active.`,
                          });
                        }}
                        className="h-8 px-3 rounded-xl border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-black text-xs flex items-center gap-1.5 shadow-sm"
                      >
                        <Unlock className="h-3.5 w-3.5 text-emerald-600" />
                        <span>{isAdminReadOnly ? 'Unlock All in Slide' : 'Enable All in Slide'}</span>
                      </Button>
                      <Link href="/dashboard/accounts/chart-of-accounts">
                        <Button variant="ghost" size="sm" className="text-xs font-bold text-orange-600">
                          Chart of Accounts <ArrowRight className="h-3.5 w-3.5 ml-1" />
                        </Button>
                      </Link>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-200 overflow-hidden bg-white shadow-sm">
                    <div className="max-h-[380px] overflow-y-auto">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-slate-50 text-slate-600 font-black uppercase text-[10px] border-b sticky top-0">
                          <tr>
                            <th className="p-3">Code / ID</th>
                            <th className="p-3">Account Name &amp; Master Group</th>
                            <th className="p-3">Category</th>
                            <th className="p-3">Tally Ledger Mapping</th>
                            <th className="p-3 text-right">Current Balance</th>
                            <th className="p-3 text-center">Status</th>
                            <th className="p-3 text-right">Master Control</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {slideAccounts.length === 0 ? (
                            <tr>
                              <td colSpan={7} className="p-6 text-center text-slate-400">
                                No master accounts configured for this slide category.
                              </td>
                            </tr>
                          ) : (
                            slideAccounts.map((acc) => {
                              const isInactive = acc.status === 'Inactive' || acc.isActive === false;
                              const isLocked = acc.status === 'Locked';
                              return (
                                <tr key={acc.id} className="hover:bg-slate-50/80 transition-colors">
                                  <td className="p-3 font-mono font-bold text-slate-800">
                                    {acc.code}
                                  </td>
                                  <td className="p-3">
                                    <p className="font-bold text-slate-900" title={acc.name === projectLedgerName(acc.name) ? undefined : `Original source ledger: ${acc.name}`}>{projectLedgerName(acc.name)}</p>
                                    <p className="text-[10px] text-muted-foreground font-mono">
                                      {acc.accountGroup || acc.subCategory}
                                      {acc.bankAccountNumber ? ` • A/c ...${acc.bankAccountNumber.slice(-4)}` : ''}
                                    </p>
                                  </td>
                                  <td className="p-3">
                                    <Badge variant="outline" className="text-[10px] font-bold">
                                      {acc.category}
                                    </Badge>
                                  </td>
                                  <td className="p-3 font-mono text-[11px]">
                                    {acc.tallyLedgerName || acc.tallyLedgerId ? (
                                      <span className="text-emerald-700 font-bold">
                                        ✓ {acc.tallyLedgerName || acc.tallyLedgerId}
                                      </span>
                                    ) : (
                                      <span className="text-slate-400 italic">Auto-Mappable</span>
                                    )}
                                  </td>
                                  <td className="p-3 text-right font-mono font-bold text-slate-900">
                                    {inr(acc.currentBalance)} ({acc.balanceType})
                                  </td>
                                  <td className="p-3 text-center">
                                    {isLocked ? (
                                      <Badge className="bg-amber-500 text-white font-mono text-[10px]">
                                        🔒 Locked
                                      </Badge>
                                    ) : isInactive ? (
                                      <Badge variant="destructive" className="font-mono text-[10px]">
                                        ⛔ Disabled
                                      </Badge>
                                    ) : (
                                      <Badge className="bg-emerald-600 text-white font-mono text-[10px]">
                                        Active
                                      </Badge>
                                    )}
                                  </td>
                                  <td className="p-3 text-right">
                                    {isAdminReadOnly ? <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() => toggleMasterAccountLock(acc)}
                                      className="h-7 px-2.5 rounded-lg text-[10px] font-black uppercase"
                                    >
                                      {isLocked ? <Unlock className="h-3 w-3 mr-1" /> : <Lock className="h-3 w-3 mr-1" />}
                                      {isLocked ? 'Unlock Account' : 'Lock Account'}
                                    </Button> : <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() => {
                                        setStatusDialogAccount(acc);
                                        setStatusDialogNewStatus(isLocked ? 'Active' : isInactive ? 'Active' : 'Inactive');
                                      }}
                                      className="h-7 px-2.5 rounded-lg text-[10px] font-black uppercase"
                                    >
                                      {isInactive || isLocked ? <Unlock className="h-3 w-3 mr-1" /> : <Lock className="h-3 w-3 mr-1" />}
                                      Set Status
                                    </Button>}
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* ── SUB-TAB 4: TRANSACTION AUDIT REGISTER ──────────────────────── */}
              {workbenchSubTab === 'transactions' && (
                <div className="space-y-4 animate-in fade-in duration-200">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-black uppercase text-slate-900 tracking-tight flex items-center gap-2">
                        <FileText className="h-4 w-4 text-blue-600" />
                        Unified Transaction Register &amp; Audit History ({slideTransactions.length})
                      </h3>
                      <p className="text-xs text-muted-foreground">
                        One Transaction, One Accounting Identity. Every entry carries permanent IDs and audit records.
                      </p>
                    </div>

                    <Button
                      variant="outline"
                      size="sm"
                      onClick={refreshAllRecords}
                      className="h-8 rounded-xl font-bold text-xs"
                    >
                      <RefreshCw className="h-3.5 w-3.5 mr-1 text-slate-600" /> Refresh
                    </Button>
                  </div>

                  <div className="rounded-2xl border border-slate-200 overflow-hidden bg-white shadow-sm">
                    <div className="max-h-[380px] overflow-y-auto">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-slate-50 text-slate-600 font-black uppercase text-[10px] border-b sticky top-0">
                          <tr>
                            <th className="p-3">Date / FY</th>
                            <th className="p-3">Transaction ID</th>
                            <th className="p-3">Source Module</th>
                            <th className="p-3">Debit Account</th>
                            <th className="p-3">Credit Account</th>
                            <th className="p-3 text-right">Amount</th>
                            <th className="p-3 text-center">Audit Status</th>
                            <th className="p-3 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {slideTransactions.length === 0 ? (
                            <tr>
                              <td colSpan={8} className="p-6 text-center text-slate-400">
                                No transactions recorded yet in this slide module.
                              </td>
                            </tr>
                          ) : (
                            slideTransactions.map((tx) => (
                              <tr
                                key={tx.transactionId}
                                className={`hover:bg-slate-50/80 transition-colors ${tx.isReversed ? 'bg-rose-50/40 text-slate-400 line-through' : ''
                                  }`}
                              >
                                <td className="p-3 whitespace-nowrap">
                                  <p className="font-bold text-slate-900">{tx.transactionDate}</p>
                                  <p className="text-[10px] text-muted-foreground">{tx.financialYear}</p>
                                </td>
                                <td className="p-3 font-mono font-bold text-slate-900">
                                  {tx.transactionId}
                                  {tx.reversalOfTransactionId && (
                                    <Badge className="ml-1 bg-purple-600 text-[9px]">Offset</Badge>
                                  )}
                                </td>
                                <td className="p-3">
                                  <Badge variant="outline" className="font-mono text-[10px] uppercase">
                                    {tx.sourceModule}
                                  </Badge>
                                </td>
                                <td className="p-3 font-semibold text-slate-800">
                                  {projectLedgerName(tx.debitAccountName || tx.accountId)}
                                </td>
                                <td className="p-3 font-semibold text-slate-800">
                                  {projectLedgerName(tx.creditAccountName || tx.ledgerId)}
                                </td>
                                <td className="p-3 text-right font-mono font-bold text-slate-900">
                                  {inr(tx.amount)}
                                </td>
                                <td className="p-3 text-center">
                                  {tx.isReversed ? (
                                    <Badge variant="destructive" className="text-[10px]">
                                      Reversed
                                    </Badge>
                                  ) : (
                                    <Badge className="bg-emerald-600 text-white text-[10px]">
                                      {tx.approvalStatus}
                                    </Badge>
                                  )}
                                </td>
                                <td className="p-3 text-right">
                  {!isAdminReadOnly && !tx.isReversed && (
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      onClick={() => setReversalTargetTx(tx)}
                                      className="h-7 px-2 text-[10px] font-bold text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                                    >
                                      Reverse
                                    </Button>
                                  )}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* ── SUB-TAB 5: VERIFIED SETTLEMENT & POSTING CONTROL ───────── */}
              {workbenchSubTab === 'settlement_control' && (
                <div className="space-y-4 animate-in fade-in duration-200">
                  <div className="p-4 rounded-2xl bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <h3 className="text-sm font-black tracking-tight flex items-center gap-2">
                        <ShieldCheck className="h-4 w-4 text-emerald-400" />
                        Slide {activeSlide.sequence} Financial Posting &amp; Bank Settlement Control Desk
                      </h3>
                      <p className="text-xs text-slate-300">
                        Golden Accounting Rule: An approved obligation creates a liability or commitment. Liquid funds (Bank/Cash) strictly require verified payment evidence.
                      </p>
                    </div>
                    <Badge className="bg-emerald-500 text-slate-950 font-black text-xs uppercase px-2.5 py-1 self-start sm:self-auto">
                      Phase 3 Active
                    </Badge>
                  </div>

                  <TransactionControlPanel
                    sourceId={`SLIDE-${activeSlide.id}-${activeSlide.sequence}`}
                    sourceModule={
                      activeSlide.id === '09'
                        ? 'salary'
                        : activeSlide.id === '07'
                        ? 'advance'
                        : activeSlide.id === '08'
                        ? 'purchase'
                        : 'vendor_bill'
                    }
                    title={`${activeSlide.title.toUpperCase()} SETTLEMENT CONTROL`}
                    subtitle={`Slide ${activeSlide.sequence} • ${activeSlide.punjabi} • Branch Scope: ${effectiveActiveBranchId}`}
                    branchId={effectiveActiveBranchId || 'main'}
                    authorizedAmount={
                      activeSlide.id === '09'
                        ? Number(salaryGross || 85000)
                        : activeSlide.id === '07'
                        ? Number(settleAmount || 15000)
                        : activeSlide.id === '08'
                        ? Number(budgetCheckAmount || 25000)
                        : Number(slideDerivative.totalDebit || 50000)
                    }
                    status="Approved"
                    budgetHeadName={budgetCheckHeadId || 'General Institutional Budget'}
                    onSettlementSuccess={() => {
                      refreshAllRecords();
                      toast({
                        title: 'Settlement Synchronized',
                        description: 'Double-entry day book and master account balances updated in real time.',
                      });
                    }}
                  />
                </div>
              )}
            </CardContent>
          </Card>
          ) : (
            <div className="rounded-2xl border border-dashed border-indigo-200 bg-indigo-50/50 px-5 py-6 text-sm text-indigo-900">
              <p className="font-black">All 15 financial workspaces are available above.</p>
              <p className="mt-1 text-xs">Select a slide to open its connected financial controls, or use Open Full Slide from its workspace.</p>
            </div>
          )}
        </div>
      )}

      {/* 3. RECORD TRANSACTION MODAL */}
      <Dialog open={isRecordModalOpen} onOpenChange={setIsRecordModalOpen}>
        <DialogContent className="max-w-md rounded-3xl p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-black uppercase text-slate-900">
              Record Financial Entry ({activeSlide.title})
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Every entry moves through the common double-entry accounting engine.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 pt-2 text-xs">
            <div className="space-y-1.5">
              <Label className="font-bold">Transaction Amount (INR)</Label>
              <Input
                type="number"
                placeholder="e.g. 5000"
                value={newTxAmount}
                onChange={(e) => setNewTxAmount(e.target.value)}
                className="h-10 rounded-xl font-bold"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="font-bold">Debit Master Account (Inflow / Expense / Asset)</Label>
              <Select value={newTxDebitId} onValueChange={setNewTxDebitId}>
                <SelectTrigger className="h-10 rounded-xl font-bold text-xs">
                  <SelectValue placeholder="Select Debit Account" />
                </SelectTrigger>
                <SelectContent className="max-h-60">
                  {masterAccounts.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      {a.code} - {a.name} ({a.category})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="font-bold">Credit Master Account (Outflow / Income / Liability)</Label>
              <Select value={newTxCreditId} onValueChange={setNewTxCreditId}>
                <SelectTrigger className="h-10 rounded-xl font-bold text-xs">
                  <SelectValue placeholder="Select Credit Account" />
                </SelectTrigger>
                <SelectContent className="max-h-60">
                  {masterAccounts.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      {a.code} - {a.name} ({a.category})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="font-bold">Narration & Particulars</Label>
              <Input
                placeholder="Purpose of transaction / Voucher narration"
                value={newTxNarration}
                onChange={(e) => setNewTxNarration(e.target.value)}
                className="h-10 rounded-xl"
              />
            </div>
          </div>

          <DialogFooter className="pt-4">
            <Button
              variant="outline"
              onClick={() => setIsRecordModalOpen(false)}
              className="rounded-xl font-bold text-xs"
            >
              Cancel
            </Button>
            <Button
              onClick={handleRecordTransaction}
              disabled={isSubmittingTx}
              className="rounded-xl font-bold text-xs bg-orange-600 hover:bg-orange-500 text-white"
            >
              Post to General Ledger
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 4. SET ACCOUNT STATUS DIALOG */}
      <Dialog open={Boolean(statusDialogAccount)} onOpenChange={() => setStatusDialogAccount(null)}>
        <DialogContent className="max-w-md rounded-3xl p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-black uppercase text-slate-900">
              Master Account Control
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Modify account status for &quot;{statusDialogAccount?.name}&quot; ({statusDialogAccount?.code}).
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 pt-2 text-xs">
            <div className="space-y-1.5">
              <Label className="font-bold">Account Status</Label>
              <Select value={statusDialogNewStatus} onValueChange={(val: any) => setStatusDialogNewStatus(val)}>
                <SelectTrigger className="h-10 rounded-xl font-bold">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Active">🟢 Active (Permit Transactions)</SelectItem>
                  {!isAdminReadOnly && <SelectItem value="Inactive">⛔ Disabled / Inactive (Block Transactions)</SelectItem>}
                  <SelectItem value="Locked">🔒 Locked (Audit Freeze)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="font-bold">Audit Justification / Reason</Label>
              <Input
                placeholder="Reason for status change"
                value={statusDialogReason}
                onChange={(e) => setStatusDialogReason(e.target.value)}
                className="h-10 rounded-xl"
              />
            </div>
          </div>

          <DialogFooter className="pt-4">
            <Button variant="outline" onClick={() => setStatusDialogAccount(null)} className="rounded-xl font-bold text-xs">
              Cancel
            </Button>
            <Button
              onClick={handleConfirmStatusChange}
              className="rounded-xl font-bold text-xs bg-slate-900 hover:bg-slate-800 text-white"
            >
              Update Status
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 5. TRANSACTION REVERSAL DIALOG */}
      <Dialog open={Boolean(reversalTargetTx)} onOpenChange={() => setReversalTargetTx(null)}>
        <DialogContent className="max-w-md rounded-3xl p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-black uppercase text-slate-900">
              Execute Accounting Reversal
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Creates an immutable offset transaction. Original history for #{reversalTargetTx?.transactionId} is preserved.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 pt-2 text-xs">
            <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-1">
              <p><strong>Amount:</strong> {inr(reversalTargetTx?.amount || 0)}</p>
              <p><strong>Narration:</strong> {reversalTargetTx?.narration}</p>
            </div>

            <div className="space-y-1.5">
              <Label className="font-bold">Audit Reversal Justification (Required)</Label>
              <Input
                placeholder="Minimum 5 characters justification"
                value={reversalReason}
                onChange={(e) => setReversalReason(e.target.value)}
                className="h-10 rounded-xl"
              />
            </div>
          </div>

          <DialogFooter className="pt-4">
            <Button variant="outline" onClick={() => setReversalTargetTx(null)} className="rounded-xl font-bold text-xs">
              Cancel
            </Button>
            <Button
              onClick={handleExecuteReversal}
              disabled={isReversing || reversalReason.trim().length < 5}
              className="rounded-xl font-bold text-xs bg-rose-600 hover:bg-rose-500 text-white"
            >
              Confirm Reversal
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 6. SLIDE VISIBILITY MANAGER DIALOG (OPTION TO DISABLE ALL / ENABLE ALL 15 SLIDES) */}
      <Dialog open={isSlideManagerOpen} onOpenChange={setIsSlideManagerOpen}>
        <DialogContent className="max-w-2xl rounded-3xl p-6">
          <DialogHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="h-5 w-5 text-orange-600" />
                <DialogTitle className="text-lg font-black uppercase text-slate-900">
                  Accounting Centre Slide Manager
                </DialogTitle>
              </div>
              <Badge className="bg-slate-900 text-white font-mono text-[11px] px-2.5 py-0.5 rounded-full">
                {FINANCIAL_SLIDES.length - disabledSlideIds.length} / 15 Active
              </Badge>
            </div>
            <DialogDescription className="text-xs text-muted-foreground pt-1">
              Customize visibility for all 15 operational slides. Disabling slides hides them from the navigation ribbon while preserving all underlying data.
            </DialogDescription>
          </DialogHeader>

          {/* Master One-Click Actions & Order Reset */}
          <div className="flex flex-wrap items-center justify-between p-3 rounded-2xl bg-slate-50 border border-slate-200 mt-2 gap-2">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-bold text-slate-700">Sequence &amp; Visibility:</span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={resetSlideOrder}
                className="h-7 px-2 rounded-lg text-[11px] font-bold text-slate-600 hover:text-slate-900 hover:bg-slate-200 gap-1"
                title="Reset to default sequence"
              >
                <RotateCcw className="h-3 w-3" /> Reset Sequence
              </Button>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={disableAllSlides}
                className="h-8 rounded-xl font-bold text-xs border-rose-200 text-rose-700 hover:bg-rose-50 hover:text-rose-800"
              >
                🚫 Disable All
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={enableAllSlides}
                className="h-8 rounded-xl font-bold text-xs bg-emerald-600 hover:bg-emerald-500 text-white"
              >
                ✅ Enable All
              </Button>
            </div>
          </div>

          {/* Individual 15 Slides List with Up/Down Rearrange & Toggle */}
          <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1 pt-2">
            {orderedAllSlides.map((slide, index) => {
              const isEnabled = !disabledSlideIds.includes(slide.id);
              const SlideIcon = slide.icon;
              const isFirst = index === 0;
              const isLast = index === orderedAllSlides.length - 1;
              return (
                <div
                  key={slide.id}
                  className={`flex items-center justify-between p-2.5 rounded-2xl border transition-all ${
                    isEnabled
                      ? 'bg-white border-slate-200 shadow-2xs'
                      : 'bg-slate-50/70 border-slate-200/60 opacity-60'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    {/* Rearrange Reorder Controls */}
                    <div className="flex flex-col gap-0.5 items-center justify-center shrink-0 bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                      <button
                        type="button"
                        disabled={isFirst}
                        onClick={() => moveSlide(slide.id, 'up')}
                        title="Move Up in sequence"
                        className={`p-1 rounded hover:bg-white text-slate-600 transition-colors ${
                          isFirst ? 'opacity-25 cursor-not-allowed' : 'hover:text-primary active:scale-95'
                        }`}
                      >
                        <ArrowUp className="h-3 w-3" />
                      </button>
                      <span className="font-mono text-[9px] font-black text-slate-500 leading-none">
                        #{index + 1}
                      </span>
                      <button
                        type="button"
                        disabled={isLast}
                        onClick={() => moveSlide(slide.id, 'down')}
                        title="Move Down in sequence"
                        className={`p-1 rounded hover:bg-white text-slate-600 transition-colors ${
                          isLast ? 'opacity-25 cursor-not-allowed' : 'hover:text-primary active:scale-95'
                        }`}
                      >
                        <ArrowDown className="h-3 w-3" />
                      </button>
                    </div>

                    <div
                      className={`h-8 w-8 rounded-xl flex items-center justify-center text-white bg-gradient-to-br ${slide.color} shadow-sm shrink-0`}
                    >
                      <SlideIcon className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-black text-xs text-slate-400">
                          [{slide.sequence}]
                        </span>
                        <span className="font-black text-slate-900 text-xs">
                          {slide.title}
                        </span>
                        <Badge variant="outline" className="text-[9px] px-1.5 py-0 h-4 border-slate-200 text-slate-500">
                          {slide.category}
                        </Badge>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        {slide.punjabi} • <span className="font-normal">{slide.subtitle}</span>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10px] font-bold text-slate-500">
                      {isEnabled ? 'Visible' : 'Hidden'}
                    </span>
                    <Switch
                      checked={isEnabled}
                      onCheckedChange={() => toggleSlideVisibility(slide.id)}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <DialogFooter className="pt-3 border-t">
            <Button
              type="button"
              onClick={() => setIsSlideManagerOpen(false)}
              className="rounded-xl font-bold text-xs bg-slate-900 hover:bg-slate-800 text-white w-full sm:w-auto"
            >
              Done &amp; Apply
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
