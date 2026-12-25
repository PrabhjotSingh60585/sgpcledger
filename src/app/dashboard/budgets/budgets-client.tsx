'use client';

import * as React from 'react';
import { useSearchParams } from 'next/navigation';
import { useData } from '@/context/data-context';
import { AdminBudgetControlPanel } from '@/components/budgets/admin-budget-control-panel';
import { firestore } from '@/firebase/firebase';
import {
  loadBudgetPeriodLocks,
  isBudgetPeriodLocked,
  lockBudgetPeriod,
  unlockBudgetPeriodWithSecurityKey,
  type BudgetPeriodLockEntry,
} from '@/lib/budget-period-lock';
import { collection, doc, setDoc, getDocs, writeBatch, deleteDoc } from 'firebase/firestore';
import { v4 as uuidv4 } from 'uuid';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  PieChart,
  TrendingUp,
  AlertTriangle,
  CheckCircle2,
  Plus,
  FileDown,
  Search,
  ShieldAlert,
  Sliders,
  Calendar,
  CalendarRange,
  Sparkles,
  Loader2,
  Building2,
  RefreshCw,
  Trash2,
  Check,
  GraduationCap,
  Layers,
  FolderSync,
  FileSpreadsheet,
  Printer,
  ShieldCheck,
  GitBranch,
  BookOpen,
  ArrowRight,
  Clock,
  ExternalLink,
  Upload,
  Edit3,
  Send,
  Save,
  ChevronDown,
  ChevronUp,
  LayoutList,
  BarChart3,
  FlaskConical,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { RaiseAuditObjectionButton } from '@/components/audit/audit-objection-dialog';
import {
  BudgetDocument,
  BudgetHeadRow,
  BudgetRegistryEntry,
  InstructionRegistryEntry,
  BudgetStatus,
  BudgetType
} from '@/types/budget-builder';
import {
  fetchAllBudgets,
  saveBudgetDocument,
  deleteBudgetDocument,
  updateBudgetStatus,
  registerApprovedBudget,
  createBudgetRevision,
  getLocalRegistry,
  getLocalInstructions,
  calculateBudgetActualsFromLedger,
  parseBudgetFromExcelFile,
  exportBudgetToExcelFile,
  generateBudgetSummaryPdf
} from '@/lib/budget-storage';
import { generateDefaultBudgetHeadRows } from './budget-master-heads';
import { createBlankBranchBudgetDocument } from '@/lib/budget-storage';
import { cn } from '@/lib/utils';
import { useDesktopCommandHandlers } from '@/lib/desktop-command-engine';
import { BudgetBuilderGrid } from './budget-builder-grid';
import { BudgetReportView } from './budget-report-view';
import { BudgetMasterHeadDirectory } from './budget-master-head-directory';
import { SgpcOfficialBudgetSchedule2026 } from './sgpc-official-budget-schedule-2026';
import { SgpcOfficialBudgetGrid } from '@/components/budgets/sgpc-official-budget-grid';
import { InstitutionalBudgetControlCentre } from '@/components/budgets/institutional-budget-control-centre';
import { FinanceDataIntegrationBanner } from '@/components/budgets/finance-data-integration-banner';
import { OfficialBudgetProformaPreparation } from '@/components/budgets/official-budget-proforma-preparation';
import { ApprovedBudgetRegisterView } from '@/components/budgets/approved-budget-register-view';
import { BudgetWorkflowStepper } from '@/components/budgets/budget-workflow-stepper';
import { BudgetOverviewDashboard } from '@/components/budgets/budget-overview-dashboard';
import { BudgetUtilisationDrawer } from '@/components/budgets/budget-utilisation-drawer';
import { BudgetRevisionsPanel } from '@/components/budgets/budget-revisions-panel';
import { SimulationLab } from '@/components/budgets/simulation-lab';
import {
  computeBudgetControlSummary,
  getBudgetRevisionRequests,
  saveBudgetRevisionRequest,
  approveOrRejectRevisionRequest,
  applyApprovedRevisionToBudget,
  canRoleSanctionBudgetRevision,
} from '@/lib/budget-analytics';
import { fetchFinanceDataSnapshot, applyFinanceActualsToBudget, type FinanceDataSnapshot } from '@/lib/budget-finance-integration';
import {
  SgpcBudgetHeadTemplate,
  SGPC_PREDEFINED_BUDGET_HEADS,
  defaultHeads as initialDefaultHeads
} from './budget-heads-data';
import { buildIntegratedFinancialLedger } from '@/lib/financial-integration';
import { buildBudgetChartAccounts } from '@/lib/budget-chart-generation';
import { useTallyErpMappings } from '@/hooks/use-tally-erp-mappings';
import { getStoredDayBook } from '@/lib/accounts-store';
import { useLanguage } from '@/context/language-context';
import { useFinancialYear, getSupportedFinancialYears } from '@/context/financial-year-context';

export type { SgpcBudgetHeadTemplate };
export { SGPC_PREDEFINED_BUDGET_HEADS };
export const defaultHeads = initialDefaultHeads;

export function BudgetsClient() {
  const { isPunjabi, t } = useLanguage();
  const { selectedFinancialYear, setSelectedFinancialYear } = useFinancialYear();
  const supportedYears = React.useMemo(() => getSupportedFinancialYears({ includeAll: false, pastYears: 8, futureYears: 3 }), []);
  const {
    fiscalBudgets,
    parties,
    advances,
    expenses,
    bills,
    purchaseOrders,
    studentReceipts,
    donations,
    golakCounts,
    salaries,
    employees,
    currentUser,
    currentUserProfile,
    currentUserRole,
    currentBranchId,
    branches,
    allUsers,
  } = useData();

  const { toast } = useToast();
  const tallyErpMappings = useTallyErpMappings();

  const searchParams = useSearchParams();
  // Consolidated 7-Tab Navigation (defaulting to Overview, supporting URL deep links)
  const [activeTab, setActiveTab] = React.useState<string>('overview');
  const [prepSubTab, setPrepSubTab] = React.useState<string>('builder');
  const [previewMode, setPreviewMode] = React.useState<'official' | 'legacy'>('official');
  const [twoFactorPassedForBudget, setTwoFactorPassedForBudget] = React.useState(false);

  React.useEffect(() => {
    const tabParam = searchParams?.get('tab');
    if (tabParam) {
      if (tabParam === 'sgpc_grid' || tabParam === 'official_grid') {
        setActiveTab('preparation');
        setPrepSubTab('sgpc_grid');
      } else {
        setActiveTab(tabParam);
      }
    }
  }, [searchParams]);

  useDesktopCommandHandlers({
    op6: () => setActiveTab('preparation'),
    op7: () => setActiveTab('utilisation'),
    op8: () => setActiveTab('preview'),
    op9: () => setActiveTab('audit'),
  }, []);
  const [tallyDayBookEntries, setTallyDayBookEntries] = React.useState<ReturnType<typeof getStoredDayBook>>([]);

  React.useEffect(() => {
    const refreshTallyDayBook = () => setTallyDayBookEntries(getStoredDayBook());
    refreshTallyDayBook();
    window.addEventListener('sgpc:daybook-updated', refreshTallyDayBook);
    window.addEventListener('storage', refreshTallyDayBook);
    return () => {
      window.removeEventListener('sgpc:daybook-updated', refreshTallyDayBook);
      window.removeEventListener('storage', refreshTallyDayBook);
    };
  }, []);

  React.useEffect(() => {
    const email = (currentUserProfile?.email || currentUser?.email || '').toLowerCase().trim();
    if (typeof window !== 'undefined' && email && currentUserProfile?.twoFactorEnabled) {
      setTwoFactorPassedForBudget(window.sessionStorage.getItem('sgpc_2fa_passed_' + email) === 'true');
    } else {
      setTwoFactorPassedForBudget(false);
    }
  }, [currentUserProfile?.email, currentUserProfile?.twoFactorEnabled, currentUser?.email]);

  // Budget Documents & Registries
  const [budgets, setBudgets] = React.useState<BudgetDocument[]>([]);
  const [selectedBudgetId, setSelectedBudgetId] = React.useState<string>('');
  const [registryEntries, setRegistryEntries] = React.useState<BudgetRegistryEntry[]>([]);
  const [instructionEntries, setInstructionEntries] = React.useState<InstructionRegistryEntry[]>([]);
  const [isLoading, setIsLoading] = React.useState<boolean>(false);
  const [isSaving, setIsSaving] = React.useState<boolean>(false);
  const [expandedBudgetHeads, setExpandedBudgetHeads] = React.useState<Record<string, boolean>>({});
  const [showAllBudgetDetails, setShowAllBudgetDetails] = React.useState<boolean>(false);

  const toggleBudgetHeadDetails = (headId: string) => {
    setExpandedBudgetHeads(prev => ({ ...prev, [headId]: !prev[headId] }));
  };

  // Dialog State: Create New Budget
  const [isCreateOpen, setIsCreateOpen] = React.useState<boolean>(false);
  const [newInstitutionName, setNewInstitutionName] = React.useState<string>('');
  const [newFinancialYear, setNewFinancialYear] = React.useState<string>('2027-2028');
  const [newBudgetName, setNewBudgetName] = React.useState<string>('School Budget 2027–28');
  const [newBudgetHead, setNewBudgetHead] = React.useState<string>('');
  const [newBudgetType, setNewBudgetType] = React.useState<BudgetType>('Annual Budget');
  const [newPreparationDate, setNewPreparationDate] = React.useState<string>(new Date().toISOString().split('T')[0]);
  const [newEffectiveFY, setNewEffectiveFY] = React.useState<string>('2027-2028');
  const [newDescription, setNewDescription] = React.useState<string>('');
  const [newPreparedBy, setNewPreparedBy] = React.useState<string>('Accounts & Audit Section');
  const [newRemarks, setNewRemarks] = React.useState<string>('');

  // Dialog State: Excel Import
  const [isImportOpen, setIsImportOpen] = React.useState<boolean>(false);
  const [importFile, setImportFile] = React.useState<File | null>(null);
  const [isImporting, setIsImporting] = React.useState<boolean>(false);
  const [importTargetFY, setImportTargetFY] = React.useState<string>(selectedFinancialYear !== 'ALL' ? selectedFinancialYear : '2026-2027');
  const [importAsApproved, setImportAsApproved] = React.useState<boolean>(true);
  const [importApprovedBy, setImportApprovedBy] = React.useState<string>('Secretary Education / Finance Wing, SGPC Ledger');
  const [importInstructionNo, setImportInstructionNo] = React.useState<string>('');

  // Dialog State: Approval & Registration
  const [isApproveOpen, setIsApproveOpen] = React.useState<boolean>(false);
  const [approvalInstructionNo, setApprovalInstructionNo] = React.useState<string>('');
  const [approvalRemarks, setApprovalRemarks] = React.useState<string>('');
  const [isApproving, setIsApproving] = React.useState<boolean>(false);

  // Dialog State: Edit All Budget Details Proforma
  const [isEditDetailsOpen, setIsEditDetailsOpen] = React.useState<boolean>(false);
  const [editInstitutionName, setEditInstitutionName] = React.useState<string>('');
  const [editFinancialYear, setEditFinancialYear] = React.useState<string>('');
  const [editBudgetName, setEditBudgetName] = React.useState<string>('');
  const [editBudgetHead, setEditBudgetHead] = React.useState<string>('');
  const [editBudgetType, setEditBudgetType] = React.useState<BudgetType>('Annual Budget');
  const [editPreparationDate, setEditPreparationDate] = React.useState<string>('');
  const [editEffectiveFY, setEditEffectiveFY] = React.useState<string>('');
  const [editDescription, setEditDescription] = React.useState<string>('');
  const [editPreparedBy, setEditPreparedBy] = React.useState<string>('');
  const [editRemarks, setEditRemarks] = React.useState<string>('');
  const [isSavingDetails, setIsSavingDetails] = React.useState<boolean>(false);

  // Load budgets & registries on mount (branch-scoped unless Central Oversight role)
  React.useEffect(() => {
    setIsLoading(true);
    const branchScope = isCentralRole ? undefined : (currentBranchId || currentUserProfile?.branchId || currentUser?.uid || undefined);
    fetchAllBudgets(branchScope)
      .then(list => {
        if (list && list.length > 0) {
          setBudgets(list);
          if (!list.some(b => b.budgetId === selectedBudgetId)) {
            setSelectedBudgetId(list[0].budgetId);
          }
        }
      })
      .finally(() => setIsLoading(false));

    setRegistryEntries(getLocalRegistry());
    setInstructionEntries(getLocalInstructions());
  }, []);

  // Update default preparedBy from authenticated user profile
  React.useEffect(() => {
    if (currentUserProfile?.name || currentUser?.displayName) {
      setNewPreparedBy(currentUserProfile?.name || currentUser?.displayName || 'Accounts & Audit Section');
    }
  }, [currentUserProfile, currentUser]);

  // Integrated non-duplicated financial ledger for transaction actuals
  // Approved salaries utilize the budget; actual disbursement posts the journal voucher.
  const { allTransactions, budgetUtilizationTransactions } = React.useMemo(() => {
    return buildIntegratedFinancialLedger({
      studentReceipts,
      donations,
      golakCounts,
      purchaseOrders,
      expenses,
      bills,
      advances,
      salaries,
      employees,
      fiscalBudgets,
      parties,
      dayBookEntries: tallyDayBookEntries,
      tallyErpMappings,
      branchId: currentBranchId || undefined,
    });
  }, [
    studentReceipts,
    donations,
    golakCounts,
    purchaseOrders,
    expenses,
    bills,
    advances,
    salaries,
    employees,
    fiscalBudgets,
    parties,
    tallyDayBookEntries,
    tallyErpMappings,
    currentBranchId,
  ]);

  // Currently Active Selected Budget with real-time actuals injected
  const activeBudgetRaw = React.useMemo(() => {
    return budgets.find(b => b.budgetId === selectedBudgetId || b.id === selectedBudgetId) || budgets[0] || createBlankBranchBudgetDocument({ branchId: currentBranchId || undefined });
  }, [budgets, selectedBudgetId, currentBranchId]);

  const activeBudget = React.useMemo(() => {
    return calculateBudgetActualsFromLedger(activeBudgetRaw, budgetUtilizationTransactions || allTransactions || []);
  }, [activeBudgetRaw, budgetUtilizationTransactions, allTransactions]);

  const budgetSummary = React.useMemo(() => {
    return computeBudgetControlSummary({
      budget: activeBudget,
      transactions: budgetUtilizationTransactions || allTransactions || [],
      bills: bills || [],
      purchaseOrders: purchaseOrders || [],
      advances: advances || [],
    });
  }, [activeBudget, budgetUtilizationTransactions, allTransactions, bills, purchaseOrders, advances]);

  const [revisionRequests, setRevisionRequests] = React.useState(() => getBudgetRevisionRequests(selectedBudgetId));
  React.useEffect(() => {
    setRevisionRequests(getBudgetRevisionRequests(activeBudget?.budgetId || ''));
  }, [activeBudget?.budgetId]);

  const isCentralRole = ['admin', 'auditor', 'superadmin', 'executive', 'secretary_education'].includes(
    String(currentUserRole || '').toLowerCase()
  );
  const canSanctionBudget = canRoleSanctionBudgetRevision(currentUserRole);

  const handleCreateRevisionRequest = (req: import('@/types/budget-builder').BudgetRevisionRequest) => {
    saveBudgetRevisionRequest(req);
    setRevisionRequests(getBudgetRevisionRequests(activeBudget?.budgetId || ''));
  };

  const handleReviewRevisionRequest = async (requestId: string, decision: 'APPROVED' | 'REJECTED', remarks: string) => {
    try {
      const reviewerName = currentUserProfile?.name || currentUser?.displayName || 'Sanctioning Authority';
      const { approvedRequest } = approveOrRejectRevisionRequest({
        requestId,
        decision,
        reviewerName,
        reviewerRole: currentUserRole,
        remarks,
      });
      setRevisionRequests(getBudgetRevisionRequests(activeBudget?.budgetId || ''));
      if (approvedRequest && activeBudget) {
        const nextBudget = applyApprovedRevisionToBudget(activeBudget, approvedRequest);
        await saveBudgetDocument(nextBudget);
        handleUpdateActiveBudget(nextBudget);
        toast({
          title: 'Revision Sanctioned & Applied',
          description: `${approvedRequest.requestType} updated allocation for ${approvedRequest.targetHeadCode}.`,
        });
      } else {
        toast({ title: 'Revision Request Rejected', description: 'The original sanctioned ceiling remains unchanged.' });
      }
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Sanction Error', description: (e instanceof Error ? e.message : String(e)) || 'Action blocked.' });
    }
  };

  const canManageBudgetLocks = currentUserRole === 'admin' &&
    currentUserProfile?.twoFactorEnabled === true &&
    twoFactorPassedForBudget &&
    Boolean(currentBranchId && [activeBudget.branchId, activeBudget.institutionId].includes(currentBranchId));

  // Admin Year/Month Budget Lock & Security Key state
  const [periodLocks, setPeriodLocks] = React.useState<Record<string, BudgetPeriodLockEntry>>(() =>
    loadBudgetPeriodLocks()
  );
  const [lockMonth, setLockMonth] = React.useState<string>('ALL');
  const [securityKeyInput, setSecurityKeyInput] = React.useState<string>('');

  // Handle active budget update in state
  const handleUpdateActiveBudget = (updated: BudgetDocument) => {
    const branchKey = currentBranchId || updated.branchId || 'DEFAULT';
    if (isBudgetPeriodLocked(periodLocks, branchKey, updated.financialYear, lockMonth)) {
      toast({
        variant: 'destructive',
        title: 'Budget Period Locked by Admin',
        description: `FY ${updated.financialYear} (${lockMonth === 'ALL' ? 'Full Year' : `Month ${lockMonth}`}) is locked. Enter the Security Key to unlock.`,
      });
      return;
    }
    setBudgets(prev => prev.map(b => (b.id === updated.id ? updated : b)));
  };

  // Finance Data Integration Snapshot & Handlers
  const [financeRefreshing, setFinanceRefreshing] = React.useState<boolean>(false);
  const [financeSnapshot, setFinanceSnapshot] = React.useState<FinanceDataSnapshot>(() =>
    fetchFinanceDataSnapshot({
      financialYear: activeBudgetRaw.financialYear,
      institutionName: activeBudgetRaw.institutionName,
      branchId: currentBranchId || undefined,
      studentReceipts,
      salaries,
      employees,
      bills,
      expenses,
      advances,
      purchaseOrders,
    })
  );

  const handleRefreshFinanceSnapshot = React.useCallback(() => {
    setFinanceRefreshing(true);
    try {
      const snap = fetchFinanceDataSnapshot({
        financialYear: activeBudget.financialYear,
        institutionName: activeBudget.institutionName,
        branchId: currentBranchId || undefined,
        studentReceipts,
        salaries,
        employees,
        bills,
        expenses,
        advances,
        purchaseOrders,
      });
      setFinanceSnapshot(snap);
      toast({
        title: 'Finance Data Refreshed',
        description: `Verified actuals updated as of ${new Date(snap.fetchDate).toLocaleTimeString('en-IN')}.`,
      });
    } finally {
      setFinanceRefreshing(false);
    }
  }, [activeBudget.financialYear, activeBudget.institutionName, advances, bills, currentBranchId, employees, expenses, purchaseOrders, salaries, studentReceipts, toast]);

  const handleApplyFinanceActuals = React.useCallback(() => {
    const updated = applyFinanceActualsToBudget(activeBudget, financeSnapshot);
    handleUpdateActiveBudget(updated);
    toast({
      title: 'Previous Year Actuals Applied',
      description: `Baseline actual expenditure from FY ${financeSnapshot.sourceFinancialYear} mapped to budget heads.`,
    });
  }, [activeBudget, financeSnapshot, toast]);

  // Workflow Handlers
  const handleSubmitForApproval = async () => {
    try {
      setIsSaving(true);
      const submitter = currentUserProfile?.name || currentUser?.displayName || 'Branch Accountant';
      const allRowIds = activeBudget.heads.map(h => h.headId);
      const updatedDoc: BudgetDocument = {
        ...activeBudget,
        status: 'SUBMITTED',
        submittedAt: new Date().toISOString(),
        submittedBy: submitter,
        lockedRows: allRowIds,
        updatedAt: new Date().toISOString(),
      };
      await saveBudgetDocument(updatedDoc);
      handleUpdateActiveBudget(updatedDoc);
      toast({
        title: 'Budget Proposal Submitted for Approval 🏛️',
        description: 'Budget locked and forwarded through the multi-tier approval chain.',
      });
    } catch (e: unknown) {
      toast({ title: 'Submission Failed', description: (e instanceof Error ? e.message : String(e)), variant: 'destructive' });
    } finally {
      setIsSaving(false);
    }
  };

  const handlePrincipalEndorse = async () => {
    const endorser = currentUserProfile?.name || currentUser?.displayName || 'Principal';
    const updated = await updateBudgetStatus(activeBudget.id, 'UNDER REVIEW', endorser, 'Endorsed by Principal; forwarded to Internal Auditor.');
    if (updated) {
      handleUpdateActiveBudget(updated);
      toast({
        title: 'Principal Endorsement Recorded',
        description: `${activeBudget.budgetName} forwarded to Internal Auditor.`,
      });
    }
  };

  const handleAuditorVerify = async () => {
    const auditor = currentUserProfile?.name || currentUser?.displayName || 'Internal Auditor';
    const updated = await updateBudgetStatus(activeBudget.id, 'UNDER REVIEW', auditor, 'Verified by Internal Audit Wing. Recommended for Secretary Education sanction.');
    if (updated) {
      handleUpdateActiveBudget(updated);
      toast({
        title: 'Audit Certification Complete',
        description: 'Forwarded for final sanction to Secretary, Directorate of Education, SGPC Ledger.',
      });
    }
  };

  const handleSecretarySanction = () => {
    setIsApproveOpen(true);
  };

  // Save changes to persistence
  const handleSaveBudget = async (overrideBudget?: BudgetDocument) => {
    const targetBudget = overrideBudget || activeBudget;
    try {
      setIsSaving(true);
      await saveBudgetDocument(targetBudget);
      toast({
        title: 'Budget Saved Successfully',
        description: `Changes to ${targetBudget.budgetName} saved to cloud & local database.`
      });
    } catch (err: unknown) {
      toast({ title: 'Save Failed', description: (err instanceof Error ? err.message : String(err)), variant: 'destructive' });
      throw err;
    } finally {
      setIsSaving(false);
    }
  };

  // Open Edit All Details Dialog
  const handleOpenEditDetails = () => {
    setEditInstitutionName(activeBudget.institutionName || '');
    setEditFinancialYear(activeBudget.financialYear || '2027-2028');
    setEditBudgetName(activeBudget.budgetName || 'Institutional Budget');
    setEditBudgetHead(activeBudget.budgetHead || activeBudget.institutionName || '');
    setEditBudgetType(activeBudget.budgetType || 'Annual Budget');
    setEditPreparationDate(activeBudget.preparationDate || new Date().toISOString().split('T')[0]);
    setEditEffectiveFY(activeBudget.effectiveFinancialYear || activeBudget.financialYear || '2027-2028');
    setEditDescription(activeBudget.description || '');
    setEditPreparedBy(activeBudget.preparedBy || currentUserProfile?.name || currentUser?.displayName || 'Accounts Officer');
    setEditRemarks(activeBudget.remarks || '');
    setIsEditDetailsOpen(true);
  };

  // Save All Proforma Details
  const handleSaveAllDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setIsSavingDetails(true);
      const updatedBudget: BudgetDocument = {
        ...activeBudget,
        institutionName: editInstitutionName.trim(),
        financialYear: editFinancialYear.trim(),
        budgetName: editBudgetName.trim(),
        budgetHead: editBudgetHead.trim(),
        budgetType: editBudgetType,
        preparationDate: editPreparationDate,
        effectiveFinancialYear: editEffectiveFY.trim(),
        description: editDescription.trim(),
        preparedBy: editPreparedBy.trim(),
        remarks: editRemarks.trim(),
        updatedAt: new Date().toISOString(),
      };

      await saveBudgetDocument(updatedBudget);
      handleUpdateActiveBudget(updatedBudget);
      setIsEditDetailsOpen(false);

      toast({
        title: 'Proforma Details Saved',
        description: `Updated institution, financial year, and header details for ${updatedBudget.budgetName}.`,
      });
    } catch (err: unknown) {
      toast({ title: 'Save Failed', description: (err instanceof Error ? err.message : String(err)), variant: 'destructive' });
    } finally {
      setIsSavingDetails(false);
    }
  };

  // Save and directly submit proforma to Admin / DG Office
  const handleSaveAndSubmitToAdmin = async () => {
    try {
      setIsSaving(true);
      const submitterName = currentUserProfile?.name || currentUser?.displayName || 'Branch Accounts Officer';
      // First persist any draft figures
      await saveBudgetDocument({
        ...activeBudget,
        status: 'SUBMITTED',
        submittedAt: new Date().toISOString(),
        submittedBy: submitterName,
      });

      const updated = await updateBudgetStatus(
        activeBudget.id,
        'SUBMITTED',
        submitterName,
        'Submitted directly to Central Admin / Central Directorate for audit and sanction.'
      );

      if (updated) {
        handleUpdateActiveBudget(updated);
        toast({
          title: 'Budget Submitted to Admin 🏛️',
          description: `${updated.budgetName} (${updated.financialYear}) has been successfully submitted to Admin / Directorate for review and sanction.`,
        });
      }
    } catch (err: unknown) {
      toast({ title: 'Submission Failed', description: (err instanceof Error ? err.message : String(err)), variant: 'destructive' });
    } finally {
      setIsSaving(false);
    }
  };

  // Create New Budget
  const handleCreateNewBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBudgetName || !newBudgetHead || !newFinancialYear) {
      toast({ title: 'Validation Error', description: 'Please fill in required fields.', variant: 'destructive' });
      return;
    }

    try {
      const budgetSeq = Math.floor(1000 + Math.random() * 9000);
      const budgetId = `BUD-${newFinancialYear.slice(0, 4)}-${budgetSeq}`;
      const docId = `doc_${budgetId.toLowerCase().replace(/[^a-z0-9]/g, '_')}`;

      const initialHeads: BudgetHeadRow[] = generateDefaultBudgetHeadRows();

      const newBudgetDoc: BudgetDocument = {
        id: docId,
        budgetId,
        institutionId: currentBranchId || 'inst_branch_01',
        institutionName: newInstitutionName,
        branchId: currentBranchId || 'inst_branch_01',
        financialYear: newFinancialYear,
        budgetName: newBudgetName,
        budgetHead: newBudgetHead,
        budgetType: newBudgetType,
        preparationDate: newPreparationDate,
        effectiveFinancialYear: newEffectiveFY,
        description: newDescription,
        preparedBy: newPreparedBy,
        remarks: newRemarks,
        status: 'DRAFT',
        version: 1,
        historicalYearHeaders: ['2023-24', '2024-25', '2025-26'],
        heads: initialHeads,
        proposedTotal: 0,
        approvedTotal: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      await saveBudgetDocument(newBudgetDoc);
      setBudgets(prev => [newBudgetDoc, ...prev]);
      setSelectedBudgetId(newBudgetDoc.budgetId);
      setIsCreateOpen(false);

      toast({
        title: 'New Budget Created',
        description: `Initialized ${newBudgetName} (${budgetId}) with official 77 SGPC Ledger heads.`
      });
    } catch (err: unknown) {
      toast({ title: 'Error Creating Budget', description: (err instanceof Error ? err.message : String(err)), variant: 'destructive' });
    }
  };

  // Workflow: Submit for Review
  const handleSubmitForReview = async () => {
    try {
      const updated = await updateBudgetStatus(
        activeBudget.id,
        'SUBMITTED',
        currentUserProfile?.name || currentUser?.displayName || 'Creator'
      );
      if (updated) {
        handleUpdateActiveBudget(updated);
        toast({ title: 'Budget Submitted', description: `${updated.budgetName} submitted for management review.` });
      }
    } catch (err: unknown) {
      toast({ title: 'Error', description: (err instanceof Error ? err.message : String(err)), variant: 'destructive' });
    }
  };

  // Workflow: Put Under Review
  const handlePutUnderReview = async () => {
    try {
      const updated = await updateBudgetStatus(
        activeBudget.id,
        'UNDER REVIEW',
        currentUserProfile?.name || currentUser?.displayName || 'Reviewer'
      );
      if (updated) {
        handleUpdateActiveBudget(updated);
        toast({ title: 'Under Review', description: `${updated.budgetName} is now under committee review.` });
      }
    } catch (err: unknown) {
      toast({ title: 'Error', description: (err instanceof Error ? err.message : String(err)), variant: 'destructive' });
    }
  };

  // Workflow: Execute Approval & Registration (Enforces SGPC financial authority boundary)
  const handleExecuteApproval = async () => {
    if (!canSanctionBudget) {
      toast({
        variant: 'destructive',
        title: 'Sanction Authority Blocked',
        description: `Role "${currentUserRole || 'unknown'}" cannot exercise operational financial sanction. Developer/Branch roles must escalate to Secretary Education / Admin.`,
      });
      return;
    }
    try {
      setIsApproving(true);
      const approverName = currentUserProfile?.name || currentUser?.displayName || 'Secretary, Directorate of Education, SGPC Ledger';

      const updated = await updateBudgetStatus(activeBudget.id, 'APPROVED', approverName, approvalRemarks);
      if (updated) {
        let chartSyncMessage = '';
        const chartBranchId = currentBranchId || updated.branchId || updated.institutionId;
        try {
          if (!currentUser || !chartBranchId) throw new Error('Sign in to an authorised institution before generating chart accounts.');
          const token = await currentUser.getIdToken();
          const chartAccounts = buildBudgetChartAccounts(updated, chartBranchId);
          let created = 0;
          let updatedCount = 0;
          let skipped = 0;
          for (let offset = 0; offset < chartAccounts.length; offset += 200) {
            const chunk = chartAccounts.slice(offset, offset + 200);
            const response = await fetch('/api/accounting/chart-of-accounts', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
              body: JSON.stringify({ action: 'batch_upsert', branchId: chartBranchId, accounts: chunk }),
            });
            const result = await response.json().catch(() => ({}));
            if (!response.ok || !result.success) throw new Error(result.error || 'Chart account update was rejected.');
            created += result.created?.length || 0;
            updatedCount += result.updated?.length || 0;
            skipped += result.skipped?.length || 0;
          }
          chartSyncMessage = ` Chart heads: ${created} created, ${updatedCount} updated${skipped ? `, ${skipped} require review` : ''}. No vouchers were created.`;
        } catch (chartError) {
          chartSyncMessage = ` Budget approval succeeded, but chart generation needs retry: ${chartError instanceof Error ? chartError.message : 'account sync failed'}. No vouchers were created.`;
        }
        const { registry, instruction } = await registerApprovedBudget(
          updated,
          approverName,
          approvalInstructionNo
        );

        handleUpdateActiveBudget(updated);
        setRegistryEntries(getLocalRegistry());
        if (instruction) setInstructionEntries(getLocalInstructions());

        setIsApproveOpen(false);
        toast({
          title: 'Budget Approved & Registered! 🏛️',
          description: `Registered as ${registry.budgetId} in the Budget Registry with Instruction Directive ${registry.instructionId}.${chartSyncMessage}`
        });
      }
    } catch (err: unknown) {
      toast({ title: 'Approval Failed', description: (err instanceof Error ? err.message : String(err)), variant: 'destructive' });
    } finally {
      setIsApproving(false);
    }
  };

  // Workflow: Create Budget Revision
  const handleCreateRevision = async (targetBudgetId: string, remarks: string) => {
    const revised = await createBudgetRevision(
      targetBudgetId,
      currentUserProfile?.name || currentUser?.displayName || 'Auditor',
      remarks
    );
    if (revised) {
      setBudgets(prev => [revised, ...prev]);
      setSelectedBudgetId(revised.budgetId);
      setActiveTab('preparation');
      setPrepSubTab('builder');
      setRegistryEntries(getLocalRegistry());
    }
  };

  // Workflow: Close Budget
  const handleCloseBudget = async (targetBudgetId: string) => {
    const updated = await updateBudgetStatus(targetBudgetId, 'CLOSED', currentUserProfile?.name || 'Administrator');
    if (updated) {
      handleUpdateActiveBudget(updated);
      setRegistryEntries(getLocalRegistry());
      toast({ title: 'Budget Closed', description: `${updated.budgetName} marked as closed.` });
    }
  };

  // Replacement requests are stored and approved on the server, not by editing
  // the budget document directly in the browser.
  const [replacementPasskey, setReplacementPasskey] = React.useState('');
  const [replacementBudgetId, setReplacementBudgetId] = React.useState('');
  const [replacementBusy, setReplacementBusy] = React.useState(false);
  const [issuedReplacementCode, setIssuedReplacementCode] = React.useState('');
  const [redeemBudgetId, setRedeemBudgetId] = React.useState('');
  const [redeemCode, setRedeemCode] = React.useState('');
  const callReplacementApproval = async (action: 'request' | 'approve' | 'reject' | 'redeem', budgetId: string, reason?: string) => {
    const token = await currentUser?.getIdToken(true);
    if (!token) throw new Error('Please sign in again.');
    const response = await fetch('/api/budgets/replacement-approval', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ action, budgetId, reason, passkey: action === 'redeem' ? redeemCode : replacementPasskey }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Replacement approval failed.');
    return result;
  };
  const handleVoidApprovedBudget = async (budget: BudgetDocument, reason: string) => {
    try {
      await callReplacementApproval('request', budget.id, reason);
      toast({ title: 'Permission requested', description: 'The approved budget remains locked until an administrator approves with an authenticator passkey.' });
    } catch (error) {
      toast({ variant: 'destructive', title: 'Request failed', description: error instanceof Error ? error.message : 'Unable to request permission.' });
      throw error;
    }
  };
  const reviewReplacement = async (action: 'approve' | 'reject') => {
    if (!replacementBudgetId) return;
    setReplacementBusy(true);
    try {
      const result = await callReplacementApproval(action, replacementBudgetId);
      setIssuedReplacementCode(result.oneTimePasskey || '');
      setReplacementPasskey('');
      const list = await fetchAllBudgets();
      setBudgets(list);
      toast({ title: action === 'approve' ? 'Replacement authorized' : 'Request rejected', description: action === 'approve' ? 'One-time permission generated. Give the code securely to the original requester; it expires in six hours.' : 'The original approved budget remains active.' });
    } catch (error) {
      toast({ variant: 'destructive', title: 'Approval failed', description: error instanceof Error ? error.message : 'Please retry.' });
    } finally { setReplacementBusy(false); }
  };

  const redeemReplacement = async () => {
    setReplacementBusy(true);
    try {
      await callReplacementApproval('redeem', redeemBudgetId);
      setRedeemCode('');
      const list = await fetchAllBudgets();
      setBudgets(list);
      toast({ title: 'Permission consumed', description: 'Only the selected approved budget was archived. This permission cannot be reused.' });
    } catch (error) {
      toast({ variant: 'destructive', title: 'Permission denied', description: error instanceof Error ? error.message : 'Invalid or expired code.' });
    } finally { setReplacementBusy(false); }
  };

  // Handle Excel Import
  const handleExecuteExcelImport = async () => {
    if (!importFile) {
      toast({ title: 'No File Selected', description: 'Choose an Excel (.xlsx, .xls) or CSV (.csv) budget file.', variant: 'destructive' });
      return;
    }

    try {
      setIsImporting(true);
      const targetFY = importTargetFY || selectedFinancialYear !== 'ALL' ? selectedFinancialYear : '2026-2027';
      const buffer = await importFile.arrayBuffer();
      const importedBudget = parseBudgetFromExcelFile(buffer, {
        institutionId: currentBranchId || 'inst_nabha_01',
        institutionName: newInstitutionName || 'Baba Ajapal Singh Khalsa Public School, Nabha',
        budgetName: importAsApproved
          ? `Approved Budget ${targetFY.replace('-', '–')}`
          : (newBudgetName || `School Budget ${targetFY.replace('-', '–')} (Imported)`),
        budgetHead: newBudgetHead || 'Baba Ajapal Singh Khalsa Public School, Nabha',
        financialYear: targetFY,
        budgetType: 'Annual Budget',
        preparedBy: currentUserProfile?.name || 'Accounts Wing'
      });

      if (importAsApproved) {
        importedBudget.status = 'APPROVED';
        importedBudget.approvedBy = importApprovedBy || 'Secretary Education, SGPC Ledger';
        importedBudget.approvedAt = new Date().toISOString();
        importedBudget.registeredAt = new Date().toISOString();
        if (importInstructionNo.trim()) {
          importedBudget.instructionId = importInstructionNo.trim();
        }

        // Ensure every head has approvedAmount populated
        importedBudget.heads = importedBudget.heads.map(h => ({
          ...h,
          approvedAmount: h.approvedAmount || h.proposedAmount || ((Number(h.q1) || 0) + (Number(h.q2) || 0) + (Number(h.q3) || 0) + (Number(h.q4) || 0)) || 0
        }));

        await saveBudgetDocument(importedBudget);
        await registerApprovedBudget(
          importedBudget,
          importApprovedBy || 'Secretary Education, SGPC Ledger',
          importInstructionNo.trim() || undefined
        );

        // Sync global app-wide financial year to the newly uploaded approved budget's financial year
        setSelectedFinancialYear(targetFY);

        setBudgets(prev => [importedBudget, ...prev.filter(b => b.budgetId !== importedBudget.budgetId)]);
        setSelectedBudgetId(importedBudget.budgetId);
        setRegistryEntries(getLocalRegistry());
        setInstructionEntries(getLocalInstructions());
        setIsImportOpen(false);
        setImportFile(null);

        toast({
          title: 'Approved Budget Uploaded & Activated ✨',
          description: `Approved budget for FY ${targetFY} has been uploaded, registered, and is now active across the entire application.`
        });
      } else {
        await saveBudgetDocument(importedBudget);
        setBudgets(prev => [importedBudget, ...prev]);
        setSelectedBudgetId(importedBudget.budgetId);
        setIsImportOpen(false);
        setImportFile(null);

        toast({
          title: 'Budget Imported Successfully',
          description: `Imported ${importedBudget.heads.length} account heads for FY ${targetFY} as a draft for review.`
        });
      }
    } catch (err: unknown) {
      toast({ title: 'Import Failed', description: (err instanceof Error ? err.message : String(err)), variant: 'destructive' });
    } finally {
      setIsImporting(false);
    }
  };

  const normalizedActiveTab = (() => {
    if (activeTab === 'overview' || activeTab === 'dashboard') return 'overview';
    if (['preparation', 'builder', '04_budget_builder', 'master_heads', '03_budget_customisation', 'official_2026', '05_official_proforma'].includes(activeTab)) return 'preparation';
    if (['preview', 'report', '01_report_export'].includes(activeTab)) return 'preview';
    if (['approved', 'approved_budget', '01_approved_budget', '06_approved_register'].includes(activeTab)) return 'approved';
    if (['utilisation', 'utilization', 'actuals', '02_budget_vs_actual'].includes(activeTab)) return 'utilisation';
    if (['revisions', 'supplementary'].includes(activeTab)) return 'revisions';
    if (['audit', 'tally_control', '07_tally_control'].includes(activeTab)) return 'audit';
    return 'overview';
  })();

  return (
    <div className="w-full space-y-5">
      {/* Budget Management 3.0 Executive Header */}
      <div className="relative overflow-hidden flex flex-col xl:flex-row xl:items-center justify-between gap-4 bg-gradient-to-br from-slate-950 via-brand-900 to-indigo-950 text-white p-6 rounded-3xl shadow-xl border border-indigo-500/25">
        <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-amber-500/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-16 left-1/3 h-56 w-56 rounded-full bg-emerald-500/15 blur-3xl" />
        <div className="relative z-10 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-serif font-bold text-amber-300">ੴ ਵਾਹਿਗੁਰੂ ਜੀ ਕੀ ਫਤਹਿ॥</span>
            <span className="text-xs text-slate-400">•</span>
            <span className="text-xs uppercase tracking-wider text-indigo-200 font-bold">Institutional Financial Control Centre</span>
            <Badge className="bg-amber-500/20 text-amber-200 border-amber-400/30 text-[10px] font-black font-mono">
              FY {activeBudget.financialYear}
            </Badge>
            <Badge className="bg-emerald-500/20 text-emerald-200 border-emerald-400/30 text-[10px] font-black">
              {activeBudget.status} · v{activeBudget.version}
            </Badge>
          </div>
          <h1 className="text-2xl md:text-3xl font-black tracking-tight text-white">
            {isPunjabi ? 'ਬਜਟ ਪ੍ਰਬੰਧਨ ੩.੦ — ਵਿੱਤੀ ਨਿਯੰਤਰਣ ਕੇਂਦਰ' : 'Budget Management'}
          </h1>
          <p className="text-xs text-slate-300 max-w-2xl">
            {isPunjabi
              ? 'ਤਿਆਰੀ, ਇਤਿਹਾਸਕ ਟੈਲੀ ਮਿਲਾਨ, ਅਧਿਕਾਰਤ ਪੀ.ਡੀ.ਐਫ਼ ਪ੍ਰੀਵਿਊ, ਪ੍ਰਵਾਨਗੀ ਰਜਿਸਟਰ, ਅਸਲ ਵਰਤੋਂ, ਅਤੇ ਪੂਰਕ ਬਜਟ ਨਿਯੰਤਰਣ।'
              : 'Complete institutional budget lifecycle: preparation, authoritative PDF preview, immutable sanction register, commitment control, supplementary revisions, and audit oversight.'}
          </p>
        </div>

        <div className="relative z-10 flex items-center gap-2 flex-wrap">
          <RaiseAuditObjectionButton
            preset={{
              module: 'Budget & Grants',
              observation: 'Budget allocation variance or overrun observed in institutional budget schedule.',
            }}
          />
          <Button
            size="sm"
            onClick={() => {
              setActiveTab('preparation');
              setPrepSubTab('sgpc_grid');
            }}
            variant="outline"
            className="text-xs h-9 bg-[#0056a3] hover:bg-[#004482] text-white border-blue-400 font-bold gap-1.5 shadow-sm"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            {isPunjabi ? 'ਅਧਿਕਾਰਤ SGPC ਗ੍ਰਿੱਡ (77)' : 'SGPC Official Grid'}
          </Button>

          <Button
            size="sm"
            onClick={() => {
              setImportAsApproved(true);
              setIsImportOpen(true);
            }}
            variant="outline"
            className="text-xs h-9 bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-500 font-bold gap-1.5 shadow-sm"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            {isPunjabi ? 'ਪ੍ਰਵਾਨਿਤ ਬਜਟ ਅੱਪਲੋਡ ਕਰੋ' : 'Upload Approved'}
          </Button>

          <Button
            size="sm"
            onClick={() => {
              setImportAsApproved(false);
              setIsImportOpen(true);
            }}
            variant="outline"
            className="text-xs h-9 bg-white/10 hover:bg-white/20 text-white border-white/20 gap-1.5"
          >
            <Upload className="w-3.5 h-3.5" />
            {isPunjabi ? 'ਐਕਸਲ ਇੰਪੋਰਟ' : 'Import Excel'}
          </Button>

          <Button
            size="sm"
            onClick={() => setIsCreateOpen(true)}
            className="text-xs h-9 bg-amber-500 hover:bg-amber-600 text-slate-950 font-black gap-1.5 shadow-md"
          >
            <Plus className="w-4 h-4" />
            {isPunjabi ? 'ਨਵਾਂ ਬਜਟ' : 'New Budget'}
          </Button>
        </div>
      </div>

      {/* Active Working Budget Selector & Quick Lifecycle Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="flex items-center gap-3 flex-wrap">
          <Select value={selectedBudgetId} onValueChange={setSelectedBudgetId}>
            <SelectTrigger className="w-[300px] sm:w-[360px] h-9 text-xs font-bold rounded-xl">
              <SelectValue placeholder={isPunjabi ? 'ਬਜਟ ਚੁਣੋ...' : 'Select working budget...'} />
            </SelectTrigger>
            <SelectContent>
              {budgets.map(b => (
                <SelectItem key={b.budgetId} value={b.budgetId} className="text-xs">
                  <div className="flex items-center justify-between gap-3 w-full">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {b.budgetName} ({b.financialYear})
                    </span>
                    <Badge variant="outline" className="font-mono text-[9px]">
                      {b.status} • v{b.version}
                    </Badge>
                  </div>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <span className="text-xs font-mono text-muted-foreground">ID: {activeBudget.budgetId}</span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Button size="sm" variant="outline" onClick={handleOpenEditDetails} className="text-xs h-8 gap-1.5 font-bold rounded-xl">
            <Edit3 className="w-3.5 h-3.5 text-blue-600" />
            {isPunjabi ? 'ਵੇਰਵੇ ਸੋਧੋ' : 'Proforma Details'}
          </Button>

          {activeBudget.status === 'DRAFT' && (
            <>
              <Button size="sm" onClick={() => handleSaveBudget()} disabled={isSaving} className="text-xs h-8 bg-slate-800 hover:bg-slate-900 text-white font-bold gap-1 rounded-xl">
                <Save className="w-3.5 h-3.5" />
                {isSaving ? 'Saving...' : 'Save Draft'}
              </Button>
              <Button size="sm" onClick={handleSaveAndSubmitToAdmin} disabled={isSaving} className="text-xs h-8 bg-emerald-600 hover:bg-emerald-700 text-white gap-1 font-bold rounded-xl">
                <Send className="w-3.5 h-3.5" />
                Submit
              </Button>
            </>
          )}

          {canSanctionBudget && activeBudget.status !== 'APPROVED' && activeBudget.status !== 'ACTIVE' && activeBudget.status !== 'CLOSED' && (
            <Button size="sm" onClick={() => setIsApproveOpen(true)} className="text-xs h-8 bg-emerald-600 hover:bg-emerald-700 text-white gap-1 font-bold rounded-xl">
              <ShieldCheck className="w-3.5 h-3.5" />
              Sanction Budget
            </Button>
          )}

          {(activeBudget.status === 'APPROVED' || activeBudget.status === 'ACTIVE') && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => handleCreateRevision(activeBudget.budgetId, 'Annual operational review & mid-term re-allocation.')}
              className="text-xs h-8 text-purple-700 border-purple-300 hover:bg-purple-50 gap-1.5 rounded-xl font-bold"
            >
              <GitBranch className="w-3.5 h-3.5" />
              New Revision (v{activeBudget.version + 1})
            </Button>
          )}

          <Button size="sm" variant="outline" className="text-xs h-8 gap-1 rounded-xl font-bold" onClick={() => setActiveTab('preview')}>
            <Printer className="w-3.5 h-3.5 text-amber-600" />
            PDF Preview
          </Button>
        </div>
      </div>

      {/* 7 CONSOLIDATED BUDGET MANAGEMENT 3.0 TABS */}
      <Tabs value={normalizedActiveTab} onValueChange={setActiveTab} className="w-full space-y-5">
        <TabsList className="h-auto w-full bg-white/95 dark:bg-slate-900/90 p-1.5 rounded-2xl border border-slate-200/90 dark:border-slate-700/80 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-1.5 shadow-sm">
          <TabsTrigger value="overview" className="h-10 px-2.5 rounded-xl text-xs font-extrabold text-slate-600 hover:text-slate-900 data-[state=active]:bg-gradient-to-r data-[state=active]:from-indigo-600 data-[state=active]:to-blue-600 data-[state=active]:text-white data-[state=active]:shadow-md flex items-center justify-center gap-1.5">
            <BarChart3 className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{isPunjabi ? 'ਮੁੱਖ ਝਲਕ' : 'Overview'}</span>
          </TabsTrigger>
          <TabsTrigger value="preparation" className="h-10 px-2.5 rounded-xl text-xs font-extrabold text-slate-600 hover:text-slate-900 data-[state=active]:bg-gradient-to-r data-[state=active]:from-violet-600 data-[state=active]:to-indigo-600 data-[state=active]:text-white data-[state=active]:shadow-md flex items-center justify-center gap-1.5">
            <Layers className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{isPunjabi ? 'ਬਜਟ ਤਿਆਰੀ' : 'Preparation'}</span>
          </TabsTrigger>
          <TabsTrigger value="preview" className="h-10 px-2.5 rounded-xl text-xs font-extrabold text-slate-600 hover:text-slate-900 data-[state=active]:bg-gradient-to-r data-[state=active]:from-amber-600 data-[state=active]:to-orange-600 data-[state=active]:text-white data-[state=active]:shadow-md flex items-center justify-center gap-1.5">
            <Printer className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{isPunjabi ? 'ਅਧਿਕਾਰਤ ਪ੍ਰੀਵਿਊ' : 'Preview'}</span>
          </TabsTrigger>
          <TabsTrigger value="approved" className="h-10 px-2.5 rounded-xl text-xs font-extrabold text-slate-600 hover:text-slate-900 data-[state=active]:bg-gradient-to-r data-[state=active]:from-emerald-600 data-[state=active]:to-teal-600 data-[state=active]:text-white data-[state=active]:shadow-md flex items-center justify-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{isPunjabi ? 'ਪ੍ਰਵਾਨਿਤ ਬਜਟ' : 'Approved'}</span>
          </TabsTrigger>
          <TabsTrigger value="utilisation" className="h-10 px-2.5 rounded-xl text-xs font-extrabold text-slate-600 hover:text-slate-900 data-[state=active]:bg-gradient-to-r data-[state=active]:from-blue-600 data-[state=active]:to-cyan-600 data-[state=active]:text-white data-[state=active]:shadow-md flex items-center justify-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{isPunjabi ? 'ਬਜਟ ਵਰਤੋਂ' : 'Utilisation'}</span>
          </TabsTrigger>
          <TabsTrigger value="revisions" className="h-10 px-2.5 rounded-xl text-xs font-extrabold text-slate-600 hover:text-slate-900 data-[state=active]:bg-gradient-to-r data-[state=active]:from-purple-600 data-[state=active]:to-fuchsia-600 data-[state=active]:text-white data-[state=active]:shadow-md flex items-center justify-center gap-1.5">
            <GitBranch className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{isPunjabi ? 'ਸੋਧਾਂ / ਪੂਰਕ' : 'Revisions'}</span>
          </TabsTrigger>
          <TabsTrigger value="audit" className="h-10 px-2.5 rounded-xl text-xs font-extrabold text-slate-600 hover:text-slate-900 data-[state=active]:bg-gradient-to-r data-[state=active]:from-slate-800 data-[state=active]:to-slate-950 data-[state=active]:text-white data-[state=active]:shadow-md flex items-center justify-center gap-1.5">
            <Sliders className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{isPunjabi ? 'ਆਡਿਟ ਤੇ ਕੰਟਰੋਲ' : 'Audit & Controls'}</span>
          </TabsTrigger>
          <TabsTrigger value="simulation" className="h-10 px-2.5 rounded-xl text-xs font-extrabold text-slate-600 hover:text-slate-900 data-[state=active]:bg-gradient-to-r data-[state=active]:from-cyan-600 data-[state=active]:to-blue-600 data-[state=active]:text-white data-[state=active]:shadow-md flex items-center justify-center gap-1.5">
            <FlaskConical className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{isPunjabi ? 'ਸਿਮੂਲੇਸ਼ਨ ਲੈਬ' : 'Simulation Lab'}</span>
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: OVERVIEW */}
        <TabsContent value="overview" className="m-0 space-y-6">
          {isCentralRole && (
            <AdminBudgetControlPanel
              allBudgets={budgets}
              branches={Array.from(
                new Map(
                  budgets
                    .filter((b) => Boolean(b.branchId || b.institutionId))
                    .map((b) => [String(b.branchId || b.institutionId), String(b.institutionName || b.branchId || b.institutionId)])
                ).entries()
              ).map(([branchId, branchName]) => ({ branchId, branchName }))}
              financialYear={activeBudget?.financialYear || (() => { const n = new Date(); const y = n.getMonth() >= 3 ? n.getFullYear() : n.getFullYear() - 1; return `${y}-${String((y + 1) % 100).padStart(2, '0')}`; })()}
              onNavigateTab={setActiveTab}
              currentUserId={currentUser?.uid || ''}
            />
          )}
          <BudgetOverviewDashboard
            activeBudget={activeBudget}
            allBudgets={budgets}
            summary={budgetSummary}
            revisionRequests={revisionRequests}
            isCentralRole={isCentralRole}
            onNavigateTab={setActiveTab}
            onSelectBudget={setSelectedBudgetId}
          />
        </TabsContent>

        {/* TAB 2: BUDGET PREPARATION (Builder + Official Proforma + Historical Tally Sync + Master Heads) */}
        <TabsContent value="preparation" className="m-0 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-100/80 dark:bg-slate-800/80 p-2 rounded-2xl border border-slate-200">
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'sgpc_grid', label: 'SGPC Official Grid (CreateGrid · 77)' },
                { id: 'builder', label: 'Spreadsheet Budget Builder' },
                { id: 'proforma', label: 'Official SGPC Ledger Proforma (Schedules A–D)' },
                { id: 'finance_sync', label: 'Historical Data & Tally Snapshot' },
                { id: 'master_heads', label: 'Master Head Directory (77 Heads)' },
              ].map(sub => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setPrepSubTab(sub.id)}
                  className={cn(
                    'px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all',
                    prepSubTab === sub.id
                      ? 'bg-white text-indigo-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  )}
                >
                  {sub.label}
                </button>
              ))}
            </div>
          </div>

          {prepSubTab === 'sgpc_grid' && (
            <SgpcOfficialBudgetGrid
              budget={activeBudget}
              onUpdateBudget={handleUpdateActiveBudget}
              onSaveBudget={(latestBudget) => handleSaveBudget(latestBudget)}
              isSaving={isSaving}
              canUnlockReadOnly={isCentralRole || currentUserRole === 'admin'}
            />
          )}

          {prepSubTab === 'builder' && (
            <div className="space-y-4">
              {/* Admin Year/Month Lock & Security Key Unlock Bar */}
              {(() => {
                const branchKey = currentBranchId || activeBudget.branchId || 'DEFAULT';
                const periodLocked = isBudgetPeriodLocked(
                  periodLocks,
                  branchKey,
                  activeBudget.financialYear,
                  lockMonth
                );
                return (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={periodLocked ? 'destructive' : 'outline'}>
                        {periodLocked ? 'Locked by Admin' : 'Unlocked'}
                      </Badge>
                      <span className="font-semibold text-slate-700">
                        FY {activeBudget.financialYear}
                      </span>
                      <select
                        value={lockMonth}
                        onChange={(e) => setLockMonth(e.target.value)}
                        className="h-7 rounded-md border bg-white px-2 text-xs"
                      >
                        <option value="ALL">Full Year (All Months)</option>
                        <option value="04">April (04)</option>
                        <option value="05">May (05)</option>
                        <option value="06">June (06)</option>
                        <option value="07">July (07)</option>
                        <option value="08">August (08)</option>
                        <option value="09">September (09)</option>
                        <option value="10">October (10)</option>
                        <option value="11">November (11)</option>
                        <option value="12">December (12)</option>
                        <option value="01">January (01)</option>
                        <option value="02">February (02)</option>
                        <option value="03">March (03)</option>
                      </select>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {currentUserRole === 'admin' && !periodLocked && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs font-bold border-rose-300 text-rose-700"
                          onClick={() => {
                            const next = lockBudgetPeriod(periodLocks, {
                              branchId: branchKey,
                              financialYear: activeBudget.financialYear,
                              month: lockMonth,
                              adminName: currentUserProfile?.name || 'Admin',
                            });
                            setPeriodLocks(next);
                            toast({
                              title: 'Budget Period Locked',
                              description: `Branch editing blocked for FY ${activeBudget.financialYear} (${lockMonth}).`,
                            });
                          }}
                        >
                          Lock Year / Month
                        </Button>
                      )}
                      {periodLocked && (
                        <>
                          <Input
                            type="password"
                            value={securityKeyInput}
                            onChange={(e) => setSecurityKeyInput(e.target.value)}
                            placeholder="Security Key to unlock"
                            className="h-7 w-44 text-xs bg-white"
                          />
                          <Button
                            size="sm"
                            className="h-7 text-xs font-bold"
                            onClick={async () => {
                              const res = await unlockBudgetPeriodWithSecurityKey(periodLocks, {
                                branchId: branchKey,
                                financialYear: activeBudget.financialYear,
                                month: lockMonth,
                                securityKey: securityKeyInput,
                                actorName: currentUserProfile?.name || currentUserRole || 'User',
                                db: firestore,
                              });
                              if (!res.success) {
                                toast({
                                  variant: 'destructive',
                                  title: 'Unlock Denied',
                                  description: res.error,
                                });
                                return;
                              }
                              setPeriodLocks(res.locks);
                              setSecurityKeyInput('');
                              toast({
                                title: 'Budget Period Unlocked',
                                description: 'Security key verified.',
                              });
                            }}
                          >
                            Unlock with Key
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })()}
              {!twoFactorPassedForBudget && currentUserProfile?.twoFactorEnabled && currentUserRole === 'admin' && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                  Budget row and column locking is disabled until this login has completed 2FA.
                </div>
              )}
              <BudgetBuilderGrid
                budget={activeBudget}
                onUpdateBudget={handleUpdateActiveBudget}
                onSave={handleSaveBudget}
                onSendToAdmin={handleSaveAndSubmitToAdmin}
                onFetchActuals={handleApplyFinanceActuals}
                isSaving={isSaving}
                canManageLocks={canManageBudgetLocks}
                lockAdminId={currentUser?.uid}
              />
            </div>
          )}

          {prepSubTab === 'proforma' && (
            <div className="space-y-6">
              <OfficialBudgetProformaPreparation
                budget={activeBudget}
                snapshot={financeSnapshot}
                onUpdateBudget={handleUpdateActiveBudget}
                onSave={handleSaveBudget}
                isSaving={isSaving}
                profile={currentUserProfile}
              />
              <SgpcOfficialBudgetSchedule2026 />
            </div>
          )}

          {prepSubTab === 'finance_sync' && (
            <FinanceDataIntegrationBanner
              snapshot={financeSnapshot}
              onRefresh={handleRefreshFinanceSnapshot}
              onApplyActualsToBudget={handleApplyFinanceActuals}
              isRefreshing={financeRefreshing}
            />
          )}

          {prepSubTab === 'master_heads' && <BudgetMasterHeadDirectory />}
        </TabsContent>

        {/* TAB 3: AUTHORITATIVE BUDGET PREVIEW (UNIFIED WITH PREPARATION REPORTS) */}
        <TabsContent value="preview" className="m-0 space-y-4">
          <div className="print:hidden flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2.5 shadow-sm">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setPreviewMode('official')}
                className={cn(
                  'px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all',
                  previewMode === 'official'
                    ? 'bg-[#0056a3] text-white shadow-sm'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
                )}
              >
                Official SGPC Reports (Full · Summary · Group)
              </button>
              <button
                type="button"
                onClick={() => setPreviewMode('legacy')}
                className={cn(
                  'px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all',
                  previewMode === 'legacy'
                    ? 'bg-amber-600 text-white shadow-sm'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
                )}
              >
                Classic Budget Report View
              </button>
            </div>
            <span className="text-[11px] font-medium text-slate-500">
              Synced live with Preparation → SGPC Official Grid
            </span>
          </div>

          {previewMode === 'official' ? (
            <SgpcOfficialBudgetGrid
              budget={activeBudget}
              onUpdateBudget={handleUpdateActiveBudget}
              onSaveBudget={(latestBudget) => handleSaveBudget(latestBudget)}
              isSaving={isSaving}
              canUnlockReadOnly={isCentralRole || currentUserRole === 'admin'}
              initialView="print_full"
              isPreviewTab
              onEditInPreparation={() => {
                setActiveTab('preparation');
                setPrepSubTab('sgpc_grid');
              }}
            />
          ) : (
            <BudgetReportView budget={activeBudget} />
          )}
        </TabsContent>

        {/* TAB 4: APPROVED BUDGET REGISTER */}
        <TabsContent value="approved" className="m-0 space-y-4">
          <ApprovedBudgetRegisterView
            budgets={budgets}
            registryEntries={registryEntries}
            selectedBudgetId={selectedBudgetId}
            onSelectBudget={setSelectedBudgetId}
            onNavigateToReport={() => setActiveTab('preview')}
            onNavigateToActuals={() => setActiveTab('utilisation')}
            canVoidBudget={Boolean(currentUser)}
            canCloseYear={canSanctionBudget}
            onVoidBudget={handleVoidApprovedBudget}
            onCloseFinancialYear={async (b) => { await handleCloseBudget(b.id); }}
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {['admin', 'superadmin'].includes(String(currentUserRole).toLowerCase()) && (
              <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 space-y-3">
                <p className="text-sm font-bold text-amber-950">Administrator: Review Approved Budget Replacement</p>
                <p className="text-xs text-amber-900">Enter the budget document ID from a pending request and your six-digit Google Authenticator passkey. The requester cannot approve their own request.</p>
                <Input placeholder="Budget document ID" value={replacementBudgetId} onChange={event => setReplacementBudgetId(event.target.value)} className="bg-white text-xs h-9" />
                <Input type="password" inputMode="numeric" maxLength={6} placeholder="6-digit administrator passkey" value={replacementPasskey} onChange={event => setReplacementPasskey(event.target.value.replace(/\D/g, ''))} className="bg-white text-xs h-9" />
                <div className="flex gap-2">
                  <Button size="sm" disabled={replacementBusy || !replacementBudgetId || replacementPasskey.length !== 6} onClick={() => reviewReplacement('approve')}>Approve replacement</Button>
                  <Button size="sm" variant="outline" disabled={replacementBusy || !replacementBudgetId || replacementPasskey.length !== 6} onClick={() => reviewReplacement('reject')}>Reject request</Button>
                </div>
                {issuedReplacementCode && (
                  <div className="rounded-lg border border-amber-400 bg-white p-3 space-y-1.5 text-xs">
                    <p className="font-bold">One-time replacement code (expires in 6 hours)</p>
                    <code className="break-all select-all font-mono">{issuedReplacementCode}</code>
                    <Button variant="outline" size="sm" onClick={() => setIssuedReplacementCode('')}>Hide code</Button>
                  </div>
                )}
              </div>
            )}
            <div className="rounded-2xl border bg-white p-4 space-y-2.5">
              <p className="text-sm font-bold text-slate-900">Redeem One-Time Replacement Permission</p>
              <p className="text-xs text-slate-500">Only the original requester can redeem the code for this specific approved budget.</p>
              <Input placeholder="Approved budget document ID" value={redeemBudgetId} onChange={event => setRedeemBudgetId(event.target.value)} className="text-xs h-9" />
              <Input placeholder="One-time 32-character permission code" value={redeemCode} onChange={event => setRedeemCode(event.target.value.toUpperCase())} className="text-xs h-9 font-mono" />
              <Button size="sm" disabled={replacementBusy || !redeemBudgetId || !/^[A-F0-9]{32}$/.test(redeemCode)} onClick={redeemReplacement}>Redeem Permission</Button>
            </div>
          </div>
        </TabsContent>

        {/* TAB 5: REAL-TIME BUDGET UTILISATION & COMMITMENT CONTROL */}
        <TabsContent value="utilisation" className="m-0">
          <BudgetUtilisationDrawer summary={budgetSummary} />
        </TabsContent>

        {/* TAB 6: SUPPLEMENTARY & REAPPROPRIATION REVISIONS */}
        <TabsContent value="revisions" className="m-0">
          <BudgetRevisionsPanel
            budget={activeBudget}
            summary={budgetSummary}
            requests={revisionRequests}
            currentUserName={currentUserProfile?.name || currentUser?.displayName || 'User'}
            currentUserRole={currentUserRole}
            onCreateRequest={handleCreateRevisionRequest}
            onReviewRequest={handleReviewRevisionRequest}
          />
        </TabsContent>

        {/* TAB 7: AUDIT, APPROVAL CHAIN & TALLY CONTROLS */}
        <TabsContent value="audit" className="m-0 space-y-6">
          <BudgetWorkflowStepper
            budget={activeBudget}
            currentUserRole={currentUserRole}
            onRefreshFinanceData={handleRefreshFinanceSnapshot}
            onSubmitForApproval={handleSubmitForApproval}
            onPrincipalEndorse={handlePrincipalEndorse}
            onAuditorVerify={handleAuditorVerify}
            onSecretarySanction={handleSecretarySanction}
            onCreateRevision={() => handleCreateRevision(activeBudget.budgetId, 'Annual operational review & mid-term re-allocation.')}
            isSubmitting={isSaving}
          />
          <InstitutionalBudgetControlCentre
            budget={activeBudget}
            branchId={currentBranchId || undefined}
          />
        </TabsContent>

        <TabsContent value="simulation" className="m-0">
          <SimulationLab budget={activeBudget} />
        </TabsContent>

      </Tabs>

      {/* CREATE NEW BUDGET DIALOG */}
      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold flex items-center gap-2">
              <Plus className="w-5 h-5 text-brand-600" />
              Create New Institutional Budget
            </DialogTitle>
            <DialogDescription className="text-xs">
              Initialize a new SGPC Ledger budget draft with all official Income, P/L Support, and Expense heads.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateNewBudget} className="space-y-4 py-2 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Institution / Branch *</Label>
                <Input
                  required
                  placeholder="e.g. Baba Ajapal Singh Khalsa Public School, Nabha"
                  value={newInstitutionName}
                  onChange={e => {
                    setNewInstitutionName(e.target.value);
                    setNewBudgetHead(e.target.value);
                  }}
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Financial Year *</Label>
                <Select value={newFinancialYear} onValueChange={setNewFinancialYear}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="2026-2027">2026–2027</SelectItem>
                    <SelectItem value="2027-2028">2027–2028</SelectItem>
                    <SelectItem value="2028-2029">2028–2029</SelectItem>
                    <SelectItem value="2029-2030">2029–2030</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Budget Name *</Label>
                <Input
                  required
                  placeholder="e.g. School Budget 2027–28"
                  value={newBudgetName}
                  onChange={e => setNewBudgetName(e.target.value)}
                />
                <p className="text-[10px] text-muted-foreground">Appears on the official summary header.</p>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Budget Head / Title *</Label>
                <Input
                  required
                  placeholder="e.g. Baba Ajapal Singh Khalsa Public School, Nabha"
                  value={newBudgetHead}
                  onChange={e => setNewBudgetHead(e.target.value)}
                />
                <p className="text-[10px] text-muted-foreground">Entity or branch responsible for execution.</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Budget Type</Label>
                <Select value={newBudgetType} onValueChange={val => setNewBudgetType(val as BudgetType)}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Annual Budget">Annual Budget</SelectItem>
                    <SelectItem value="Revised Budget">Revised Budget</SelectItem>
                    <SelectItem value="Supplementary Budget">Supplementary Budget</SelectItem>
                    <SelectItem value="Special Budget">Special Budget</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Preparation Date</Label>
                <Input
                  type="date"
                  value={newPreparationDate}
                  onChange={e => setNewPreparationDate(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Prepared By</Label>
                <Input
                  value={newPreparedBy}
                  onChange={e => setNewPreparedBy(e.target.value)}
                  placeholder="Accounts Officer"
                  className="h-9 text-xs"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Description / Circular Reference</Label>
              <Textarea
                placeholder="e.g. Annual recurring and capital budget prepared in accordance with Central Directorate instructions..."
                value={newDescription}
                onChange={e => setNewDescription(e.target.value)}
                className="text-xs min-h-[60px]"
              />
            </div>

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setIsCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" className="bg-brand-600 hover:bg-brand-700 text-white">
                Initialize Budget Grid
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* APPROVE & REGISTER DIALOG */}
      <Dialog open={isApproveOpen} onOpenChange={setIsApproveOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-emerald-600" />
              Approve Budget & Register into Registry
            </DialogTitle>
            <DialogDescription className="text-xs">
              Sanction <strong>{activeBudget.budgetName}</strong> ({activeBudget.financialYear}) under official SGPC Ledger authority.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2 text-xs">
            <div className="p-3 bg-emerald-50 dark:bg-emerald-950/30 rounded-lg border border-emerald-200 dark:border-emerald-900/50 space-y-1">
              <div className="font-semibold text-emerald-900 dark:text-emerald-300">
                Automatic Budget Registry Provisioning
              </div>
              <p className="text-[11px] text-emerald-800 dark:text-emerald-400">
                Approving this budget will automatically create a <strong>Budget Registry</strong> entry with Budget ID{' '}
                <strong>{activeBudget.budgetId}</strong> and link it to the Instruction Registry.
              </p>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Official Instruction / Sanction Directive No.</Label>
              <Input
                placeholder={`SGPC Ledger/BUD/${activeBudget.financialYear}/0042`}
                value={approvalInstructionNo}
                onChange={e => setApprovalInstructionNo(e.target.value)}
                className="text-xs"
              />
              <p className="text-[10px] text-muted-foreground">Resolution number passed by SGPC Ledger Finance Wing.</p>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Approval Remarks / Directive Conditions</Label>
              <Textarea
                placeholder="e.g. Sanctioned subject to quarterly expenditure compliance and internal audit verification..."
                value={approvalRemarks}
                onChange={e => setApprovalRemarks(e.target.value)}
                className="text-xs min-h-[70px]"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setIsApproveOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={handleExecuteApproval}
              disabled={isApproving}
              className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
            >
              {isApproving ? 'Registering...' : 'Confirm Approval & Register'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* IMPORT EXCEL DIALOG */}
      <Dialog open={isImportOpen} onOpenChange={setIsImportOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <Upload className="w-5 h-5 text-emerald-600" />
              {importAsApproved ? 'Upload Approved Budget by FY' : 'Import Budget Draft File'}
            </DialogTitle>
            <DialogDescription className="text-xs">
              {importAsApproved
                ? 'Upload the official sanctioned budget for any financial year. This approved budget will become active and be used across the app.'
                : 'Attach an existing SGPC Ledger budget report in Excel or CSV format as a working draft.'}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2 text-xs">
            {/* Target Financial Year Selector */}
            <div className="space-y-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3">
              <Label className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <CalendarRange className="w-4 h-4 text-brand-600" />
                Select Financial Year (ਵਿੱਤੀ ਵਰ੍ਹਾ) *
              </Label>
              <Select value={importTargetFY} onValueChange={setImportTargetFY}>
                <SelectTrigger className="h-8 text-xs bg-white dark:bg-slate-950">
                  <SelectValue placeholder="Choose Financial Year..." />
                </SelectTrigger>
                <SelectContent>
                  {supportedYears.map(fy => (
                    <SelectItem key={fy} value={fy} className="text-xs font-semibold">
                      FY {fy.replace('-', '–')}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-[11px] text-muted-foreground">
                All uploaded account heads and allocations will map to this specific financial year.
              </p>
            </div>

            {/* Mode: Mark as Approved vs Draft */}
            <div className="space-y-2 rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/60 dark:bg-emerald-950/20 p-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-bold text-xs text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    Activate as Approved Budget Across App
                  </div>
                  <p className="text-[11px] text-emerald-700/80 dark:text-emerald-400">
                    Registers this budget as officially sanctioned for FY {importTargetFY.replace('-', '–')}
                  </p>
                </div>
                <input
                  type="checkbox"
                  id="importAsApprovedCheck"
                  checked={importAsApproved}
                  onChange={e => setImportAsApproved(e.target.checked)}
                  className="h-4 w-4 rounded text-emerald-600 focus:ring-emerald-500 border-emerald-300 cursor-pointer"
                />
              </div>

              {importAsApproved && (
                <div className="pt-2 space-y-2 border-t border-emerald-200/60 dark:border-emerald-800/40 mt-2">
                  <div className="space-y-1">
                    <Label className="text-[11px] font-semibold text-emerald-900 dark:text-emerald-300">Sanctioning Authority</Label>
                    <Input
                      value={importApprovedBy}
                      onChange={e => setImportApprovedBy(e.target.value)}
                      placeholder="e.g. Secretary Education, SGPC Ledger"
                      className="h-7 text-xs bg-white dark:bg-slate-950"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px] font-semibold text-emerald-900 dark:text-emerald-300">Sanction / Instruction Order No. (Optional)</Label>
                    <Input
                      value={importInstructionNo}
                      onChange={e => setImportInstructionNo(e.target.value)}
                      placeholder="e.g. SGPC Ledger/FIN/SANCTION/2026/041"
                      className="h-7 text-xs bg-white dark:bg-slate-950"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Select Budget File (.xlsx, .xls, .csv)</Label>
              <Input
                type="file"
                accept=".xlsx, .xls, .csv"
                onChange={e => {
                  if (e.target.files && e.target.files[0]) {
                    setImportFile(e.target.files[0]);
                  }
                }}
                className="text-xs file:text-xs file:bg-slate-100 file:border-0 file:rounded-md file:mr-2"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setIsImportOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={handleExecuteExcelImport}
              disabled={isImporting || !importFile}
              className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5 font-bold"
            >
              {isImporting ? 'Processing File...' : importAsApproved ? 'Upload & Activate Approved Budget' : 'Import as Draft'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* EDIT ALL PROFORMA DETAILS DIALOG */}
      <Dialog open={isEditDetailsOpen} onOpenChange={setIsEditDetailsOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-lg font-black flex items-center gap-2 text-slate-900 dark:text-slate-100">
              <Edit3 className="w-5 h-5 text-blue-600" />
              {isPunjabi ? 'ਬਜਟ ਪ੍ਰੋਫਾਰਮਾ ਦੇ ਸਮੁੱਚੇ ਵੇਰਵੇ ਸੋਧੋ' : 'Edit All Budget Proforma Details'}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              {isPunjabi
                ? 'ਇੱਥੇ ਸੰਸਥਾ ਦਾ ਨਾਮ, ਵਿੱਤੀ ਵਰ੍ਹਾ, ਮੁੱਖ ਮੱਦ, ਬਜਟ ਕਿਸਮ, ਨੋਟਸ ਅਤੇ ਐਡਮਿਨ ਲਈ ਟਿੱਪਣੀਆਂ ਸੋਧੋ।'
                : 'Modify institutional title, fiscal year, sanction head, budget category, preparer notes, and submission remarks.'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveAllDetails} className="space-y-4 py-2 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  {isPunjabi ? 'ਸੰਸਥਾ / ਸ਼ਾਖਾ ਦਾ ਨਾਮ *' : 'Institution / Branch Name *'}
                </Label>
                <Input
                  required
                  placeholder="e.g. Baba Ajapal Singh Khalsa Public School, Nabha"
                  value={editInstitutionName}
                  onChange={e => setEditInstitutionName(e.target.value)}
                  className="text-xs font-medium"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  {isPunjabi ? 'ਵਿੱਤੀ ਵਰ੍ਹਾ (Financial Year) *' : 'Financial Year *'}
                </Label>
                <Select value={editFinancialYear} onValueChange={setEditFinancialYear}>
                  <SelectTrigger className="h-9 text-xs font-medium">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Array.from({ length: 14 }, (_, idx) => {
                      const start = 2028 - idx;
                      const fy = `${start}-${start + 1}`;
                      return (
                        <SelectItem key={fy} value={fy}>
                          {fy.replace('-', '–')}
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  {isPunjabi ? 'ਬਜਟ ਫਾਈਲ ਦਾ ਨਾਮ *' : 'Budget Document Name *'}
                </Label>
                <Input
                  required
                  placeholder="e.g. Annual School Budget 2027-28"
                  value={editBudgetName}
                  onChange={e => setEditBudgetName(e.target.value)}
                  className="text-xs font-medium"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  {isPunjabi ? 'ਬਜਟ ਮੁੱਖ ਮੱਦ / ਸ਼ਾਖਾ *' : 'Budget Head / Executing Entity *'}
                </Label>
                <Input
                  required
                  placeholder="e.g. Directorate of Education SGPC Ledger / Branch Nabha"
                  value={editBudgetHead}
                  onChange={e => setEditBudgetHead(e.target.value)}
                  className="text-xs font-medium"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  {isPunjabi ? 'ਬਜਟ ਕਿਸਮ' : 'Budget Type'}
                </Label>
                <Select value={editBudgetType} onValueChange={val => setEditBudgetType(val as BudgetType)}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Annual Budget">Annual Budget</SelectItem>
                    <SelectItem value="Revised Budget">Revised Budget</SelectItem>
                    <SelectItem value="Supplementary Budget">Supplementary Budget</SelectItem>
                    <SelectItem value="Special Budget">Special Budget</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  {isPunjabi ? 'ਤਿਆਰੀ ਦੀ ਮਿਤੀ' : 'Preparation Date'}
                </Label>
                <Input
                  type="date"
                  value={editPreparationDate}
                  onChange={e => setEditPreparationDate(e.target.value)}
                  className="h-9 text-xs font-mono"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  {isPunjabi ? 'ਤਿਆਰ ਕਰਤਾ ਅਧਿਕਾਰੀ' : 'Prepared By Officer'}
                </Label>
                <Input
                  value={editPreparedBy}
                  onChange={e => setEditPreparedBy(e.target.value)}
                  placeholder="Accounts Officer"
                  className="h-9 text-xs font-medium"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                {isPunjabi ? 'ਪ੍ਰੋਫਾਰਮਾ ਵਿਸਥਾਰ / ਪ੍ਰਵਾਨਗੀ ਹਵਾਲਾ' : 'Description & Administrative Sanction Reference'}
              </Label>
              <Textarea
                placeholder="Institutional budget proforma prepared under SGPC Ledger rules and accounts regulations..."
                value={editDescription}
                onChange={e => setEditDescription(e.target.value)}
                className="text-xs min-h-[60px]"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                {isPunjabi ? 'ਐਡਮਿਨ / ਡਾਇਰੈਕਟਰ ਦਫ਼ਤਰ ਲਈ ਵਿਸ਼ੇਸ਼ ਟਿੱਪਣੀਆਂ' : 'Remarks / Submission Notes for Admin'}
              </Label>
              <Textarea
                placeholder="Provide special notes or compliance points for Admin / Management review..."
                value={editRemarks}
                onChange={e => setEditRemarks(e.target.value)}
                className="text-xs min-h-[60px]"
              />
            </div>

            <DialogFooter className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setIsEditDetailsOpen(false)}>
                {isPunjabi ? 'ਰੱਦ ਕਰੋ' : 'Cancel'}
              </Button>
              <div className="flex items-center gap-2">
                <Button
                  type="submit"
                  size="sm"
                  disabled={isSavingDetails}
                  className="bg-slate-900 hover:bg-slate-800 text-white font-bold gap-1.5"
                >
                  <Save className="w-3.5 h-3.5" />
                  {isSavingDetails ? (isPunjabi ? 'ਸੇਵ ਹੋ ਰਿਹਾ ਹੈ...' : 'Saving...') : (isPunjabi ? 'ਸਾਰੇ ਵੇਰਵੇ ਸੇਵ ਕਰੋ' : 'Save Details')}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={isSavingDetails}
                  onClick={async () => {
                    await handleSaveAllDetails({ preventDefault: () => {} } as any);
                    await handleSaveAndSubmitToAdmin();
                  }}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold gap-1.5 shadow-sm"
                >
                  <Send className="w-3.5 h-3.5" />
                  {isPunjabi ? 'ਸੇਵ ਕਰੋ ਤੇ ਐਡਮਿਨ ਨੂੰ ਭੇਜੋ' : 'Save & Submit to Admin'}
                </Button>
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
