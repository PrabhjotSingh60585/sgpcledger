'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { firestore } from '@/firebase/firebase';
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
import { SEED_SGPC_BUDGET, SEED_BUDGET_REGISTRY, SEED_INSTRUCTION_REGISTRY } from './seed-sgpc-budget';
import { cn } from '@/lib/utils';
import { BudgetBuilderGrid } from './budget-builder-grid';
import { BudgetReportView } from './budget-report-view';
import { BudgetMasterHeadDirectory } from './budget-master-head-directory';
import { SgpcOfficialBudgetSchedule2026 } from './sgpc-official-budget-schedule-2026';
import { InstitutionalBudgetControlCentre } from '@/components/budgets/institutional-budget-control-centre';
import { FinanceDataIntegrationBanner } from '@/components/budgets/finance-data-integration-banner';
import { OfficialBudgetProformaPreparation } from '@/components/budgets/official-budget-proforma-preparation';
import { ApprovedBudgetRegisterView } from '@/components/budgets/approved-budget-register-view';
import { BudgetWorkflowStepper } from '@/components/budgets/budget-workflow-stepper';
import { fetchFinanceDataSnapshot, applyFinanceActualsToBudget, type FinanceDataSnapshot } from '@/lib/budget-finance-integration';
import {
  SgpcBudgetHeadTemplate,
  SGPC_PREDEFINED_BUDGET_HEADS,
  defaultHeads as initialDefaultHeads
} from './budget-heads-data';
import { buildIntegratedFinancialLedger } from '@/lib/financial-integration';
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

  // Navigation
  const [activeTab, setActiveTab] = React.useState<string>('06_approved_register');
  const [twoFactorPassedForBudget, setTwoFactorPassedForBudget] = React.useState(false);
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
  const [budgets, setBudgets] = React.useState<BudgetDocument[]>([SEED_SGPC_BUDGET]);
  const [selectedBudgetId, setSelectedBudgetId] = React.useState<string>(SEED_SGPC_BUDGET.budgetId);
  const [registryEntries, setRegistryEntries] = React.useState<BudgetRegistryEntry[]>([SEED_BUDGET_REGISTRY]);
  const [instructionEntries, setInstructionEntries] = React.useState<InstructionRegistryEntry[]>([SEED_INSTRUCTION_REGISTRY]);
  const [isLoading, setIsLoading] = React.useState<boolean>(false);
  const [isSaving, setIsSaving] = React.useState<boolean>(false);
  const [expandedBudgetHeads, setExpandedBudgetHeads] = React.useState<Record<string, boolean>>({});
  const [showAllBudgetDetails, setShowAllBudgetDetails] = React.useState<boolean>(false);

  const toggleBudgetHeadDetails = (headId: string) => {
    setExpandedBudgetHeads(prev => ({ ...prev, [headId]: !prev[headId] }));
  };

  // Dialog State: Create New Budget
  const [isCreateOpen, setIsCreateOpen] = React.useState<boolean>(false);
  const [newInstitutionName, setNewInstitutionName] = React.useState<string>('Baba Ajapal Singh Khalsa Public School, Nabha');
  const [newFinancialYear, setNewFinancialYear] = React.useState<string>('2027-2028');
  const [newBudgetName, setNewBudgetName] = React.useState<string>('School Budget 2027–28');
  const [newBudgetHead, setNewBudgetHead] = React.useState<string>('Baba Ajapal Singh Khalsa Public School, Nabha');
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
  const [importApprovedBy, setImportApprovedBy] = React.useState<string>('Secretary Education / Finance Wing, SGPC');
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

  // Load budgets & registries on mount
  React.useEffect(() => {
    setIsLoading(true);
    fetchAllBudgets()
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
    return budgets.find(b => b.budgetId === selectedBudgetId || b.id === selectedBudgetId) || budgets[0] || SEED_SGPC_BUDGET;
  }, [budgets, selectedBudgetId]);

  const activeBudget = React.useMemo(() => {
    return calculateBudgetActualsFromLedger(activeBudgetRaw, budgetUtilizationTransactions || allTransactions || []);
  }, [activeBudgetRaw, budgetUtilizationTransactions, allTransactions]);
  const canManageBudgetLocks = currentUserRole === 'admin' &&
    currentUserProfile?.twoFactorEnabled === true &&
    twoFactorPassedForBudget &&
    Boolean(currentBranchId && [activeBudget.branchId, activeBudget.institutionId].includes(currentBranchId));

  // Handle active budget update in state
  const handleUpdateActiveBudget = (updated: BudgetDocument) => {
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
    } catch (e: any) {
      toast({ title: 'Submission Failed', description: e.message, variant: 'destructive' });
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
        description: 'Forwarded for final sanction to Secretary, Directorate of Education, SGPC.',
      });
    }
  };

  const handleSecretarySanction = () => {
    setIsApproveOpen(true);
  };

  // Save changes to persistence
  const handleSaveBudget = async () => {
    try {
      setIsSaving(true);
      await saveBudgetDocument(activeBudget);
      toast({
        title: 'Budget Saved Successfully',
        description: `Changes to ${activeBudget.budgetName} saved to cloud & local database.`
      });
    } catch (err: any) {
      toast({ title: 'Save Failed', description: err.message, variant: 'destructive' });
    } finally {
      setIsSaving(false);
    }
  };

  // Open Edit All Details Dialog
  const handleOpenEditDetails = () => {
    setEditInstitutionName(activeBudget.institutionName || 'Baba Ajapal Singh Khalsa Public School, Nabha');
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
    } catch (err: any) {
      toast({ title: 'Save Failed', description: err.message, variant: 'destructive' });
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
        'Submitted directly to Central Admin / SGPC Directorate for audit and sanction.'
      );

      if (updated) {
        handleUpdateActiveBudget(updated);
        toast({
          title: 'Budget Submitted to Admin 🏛️',
          description: `${updated.budgetName} (${updated.financialYear}) has been successfully submitted to Admin / Directorate for review and sanction.`,
        });
      }
    } catch (err: any) {
      toast({ title: 'Submission Failed', description: err.message, variant: 'destructive' });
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
        description: `Initialized ${newBudgetName} (${budgetId}) with official 77 SGPC heads.`
      });
    } catch (err: any) {
      toast({ title: 'Error Creating Budget', description: err.message, variant: 'destructive' });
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
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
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
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    }
  };

  // Workflow: Execute Approval & Registration
  const handleExecuteApproval = async () => {
    try {
      setIsApproving(true);
      const approverName = currentUserProfile?.name || currentUser?.displayName || 'Secretary, Directorate of Education, SGPC';

      const updated = await updateBudgetStatus(activeBudget.id, 'APPROVED', approverName, approvalRemarks);
      if (updated) {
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
          description: `Registered as ${registry.budgetId} in the Budget Registry with Instruction Directive ${registry.instructionId}.`
        });
      }
    } catch (err: any) {
      toast({ title: 'Approval Failed', description: err.message, variant: 'destructive' });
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
      setActiveTab('04_budget_builder');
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
        importedBudget.approvedBy = importApprovedBy || 'Secretary Education, SGPC';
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
          importApprovedBy || 'Secretary Education, SGPC',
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
    } catch (err: any) {
      toast({ title: 'Import Failed', description: err.message, variant: 'destructive' });
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div className="w-full space-y-4">
      {/* Top Main Navigation Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-gradient-to-r from-brand-900 via-brand-800 to-slate-900 text-white p-6 rounded-2xl shadow-lg border border-brand-700/50">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-serif font-bold text-amber-300">ੴ ਵਾਹਿਗੁਰੂ ਜੀ ਕੀ ਫਤਹਿ॥</span>
            <span className="text-xs text-brand-300">•</span>
            <span className="text-xs uppercase tracking-wider text-brand-200">Directorate of Education SGPC</span>
          </div>
          <h1 className="text-2xl font-black tracking-tight text-white flex items-center gap-3">
            {isPunjabi ? 'ਬਜਟ ਅਲਾਟਮੈਂਟ ਅਤੇ ਰਜਿਸਟਰ' : 'Budget Allocation & Registry'}
          </h1>
          <p className="text-xs text-brand-200 mt-1 max-w-2xl">
            {isPunjabi
              ? 'ਸ਼੍ਰੋਮਣੀ ਗੁਰਦੁਆਰਾ ਪ੍ਰਬੰਧਕ ਕਮੇਟੀ ਦੀਆਂ ੭੭ ਮੱਦਾਂ ਅਨੁਸਾਰ ਬਜਟ ਤਿਆਰੀ, ਪ੍ਰਵਾਨਗੀ ਅਤੇ ਅਧਿਕਾਰਤ ਰਿਪੋਰਟਿੰਗ ਸਿਸਟਮ।'
              : 'Prepare, approve, register, and monitor institutional budgets using the official 77 SGPC heads. Dynamically updates quarterly actuals from accounting vouchers.'}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <RaiseAuditObjectionButton
            preset={{
              module: 'Budget & Grants',
              observation: 'Budget allocation variance or overrun observed in institutional budget schedule.',
            }}
          />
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
            {isPunjabi ? 'ਪ੍ਰਵਾਨਿਤ ਬਜਟ ਅੱਪਲੋਡ ਕਰੋ (FY)' : 'Upload Approved Budget'}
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
            {isPunjabi ? 'ਐਕਸਲ ਇੰਪੋਰਟ (ਡਰਾਫਟ)' : 'Import Excel Draft'}
          </Button>

          <Button
            size="sm"
            onClick={() => setIsCreateOpen(true)}
            className="text-xs h-9 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold gap-1.5 shadow-md"
          >
            <Plus className="w-4 h-4" />
            {isPunjabi ? 'ਨਵਾਂ ਬਜਟ ਬਣਾਓ' : 'Create New Budget'}
          </Button>
        </div>
      </div>

      {/* Active Budget Selector & Workflow Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="space-y-1">
            <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">
              {isPunjabi ? 'ਚਾਲੂ ਵਰਕਿੰਗ ਬਜਟ' : 'Active Working Budget'}
            </div>
            <Select value={selectedBudgetId} onValueChange={setSelectedBudgetId}>
              <SelectTrigger className="w-[320px] sm:w-[380px] h-9 text-xs font-semibold">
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
          </div>

          <div className="flex flex-col justify-end pt-5">
            <div className="flex items-center gap-2">
              <Badge
                className={`text-xs px-2.5 py-0.5 ${
                  activeBudget.status === 'APPROVED' || activeBudget.status === 'ACTIVE'
                    ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                    : activeBudget.status === 'SUBMITTED' || activeBudget.status === 'UNDER REVIEW'
                    ? 'bg-amber-100 text-amber-800 border-amber-300'
                    : activeBudget.status === 'SUPERSEDED'
                    ? 'bg-slate-100 text-slate-700 border-slate-300'
                    : 'bg-blue-100 text-blue-800 border-blue-300'
                }`}
              >
                {activeBudget.status} (v{activeBudget.version})
              </Badge>
              <span className="text-xs font-mono text-muted-foreground">ID: {activeBudget.budgetId}</span>
            </div>
          </div>
        </div>

        {/* Workflow Actions */}
        <div className="flex items-center gap-2 flex-wrap pt-2 lg:pt-0">
          <Button
            size="sm"
            variant="outline"
            onClick={handleOpenEditDetails}
            className="text-xs h-8 border-slate-300 hover:bg-slate-100 text-slate-800 dark:text-slate-200 dark:border-slate-700 dark:hover:bg-slate-800 gap-1.5 font-bold shadow-sm"
          >
            <Edit3 className="w-3.5 h-3.5 text-blue-600" />
            {isPunjabi ? 'ਵੇਰਵੇ ਸੋਧੋ' : 'Edit Proforma Details'}
          </Button>

          {activeBudget.status === 'DRAFT' && (
            <>
              <Button
                size="sm"
                onClick={handleSaveBudget}
                disabled={isSaving}
                className="text-xs h-8 bg-slate-800 hover:bg-slate-900 text-white font-bold gap-1 shadow-sm"
              >
                <Save className="w-3.5 h-3.5" />
                {isSaving ? (isPunjabi ? 'ਸੁਰੱਖਿਅਤ ਹੋ ਰਿਹਾ ਹੈ...' : 'Saving...') : (isPunjabi ? 'ਡਰਾਫਟ ਸੇਵ ਕਰੋ' : 'Save Draft')}
              </Button>
              <Button
                size="sm"
                onClick={handleSaveAndSubmitToAdmin}
                disabled={isSaving}
                className="text-xs h-8 bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5 font-bold shadow-sm"
              >
                <Send className="w-3.5 h-3.5" />
                {isPunjabi ? 'ਐਡਮਿਨ ਨੂੰ ਜਮ੍ਹਾ ਕਰੋ' : 'Save & Submit to Admin'}
              </Button>
            </>
          )}

          {activeBudget.status === 'SUBMITTED' && (
            <>
              <Button
                size="sm"
                variant="outline"
                onClick={handlePutUnderReview}
                className="text-xs h-8 text-amber-700 border-amber-300"
              >
                {isPunjabi ? 'ਜਾਂਚ ਅਧੀਨ ਰੱਖੋ' : 'Put Under Review'}
              </Button>
              <Button
                size="sm"
                onClick={() => setIsApproveOpen(true)}
                className="text-xs h-8 bg-emerald-600 hover:bg-emerald-700 text-white gap-1"
              >
                <ShieldCheck className="w-4 h-4" />
                {isPunjabi ? 'ਪ੍ਰਵਾਨ ਕਰੋ ਤੇ ਰਜਿਸਟਰ ਕਰੋ' : 'Approve & Register'}
              </Button>
            </>
          )}

          {/* Direct Approval Action for Admin, Super Admin, Executive or Oversight */}
          {(currentUserRole === 'admin' || currentUserRole === 'superadmin' || currentUserRole === 'executive' || (currentUserProfile as any)?.role === 'admin') && activeBudget.status !== 'APPROVED' && activeBudget.status !== 'ACTIVE' && (
            <Button
              size="sm"
              onClick={() => setIsApproveOpen(true)}
              className="text-xs h-8 bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5 font-bold shadow-sm"
            >
              <ShieldCheck className="w-4 h-4" />
              {isPunjabi ? 'ਬਜਟ ਪ੍ਰਵਾਨ ਕਰੋ (ਐਡਮਿਨ)' : 'Approve Budget'}
            </Button>
          )}

          {(activeBudget.status === 'APPROVED' || activeBudget.status === 'ACTIVE') && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => handleCreateRevision(activeBudget.budgetId, 'Annual operational review & mid-term re-allocation.')}
              className="text-xs h-8 text-purple-700 border-purple-300 hover:bg-purple-50 gap-1.5"
            >
              <GitBranch className="w-3.5 h-3.5" />
              {isPunjabi ? `ਸੋਧ ਤਿਆਰ ਕਰੋ (v${activeBudget.version + 1})` : `Create Revision (v${activeBudget.version + 1})`}
            </Button>
          )}

          <Button
            size="sm"
            variant="outline"
            className="text-xs h-8 gap-1"
            onClick={() => setActiveTab('report')}
          >
            <Printer className="w-3.5 h-3.5" />
            {isPunjabi ? 'ਅਧਿਕਾਰਤ ਰਿਪੋਰਟ' : 'Official Report'}
          </Button>
        </div>
      </div>

      {/* 1. INTERACTIVE 6-STAGE BUDGET WORKFLOW STEPPER */}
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

      {/* 2. REORGANIZED MAIN TABS NAVIGATION */}
      <Tabs value={activeTab === 'builder' ? '04_budget_builder' : activeTab === 'report' || activeTab === 'approved_budget' || activeTab === '06_approved_register' || activeTab === '01_report_export' ? '01_approved_budget' : activeTab === 'actuals' ? '02_budget_vs_actual' : activeTab === 'tally_control' ? '07_tally_control' : activeTab === 'official_2026' ? '05_official_proforma' : activeTab === 'master_heads' ? '03_budget_customisation' : activeTab} onValueChange={setActiveTab} className="w-full space-y-4">
        <div className="w-full overflow-x-auto no-scrollbar py-1">
          <TabsList className="h-13 w-full bg-slate-100/90 dark:bg-slate-800/90 p-1.5 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between gap-1.5 backdrop-blur-md shadow-sm min-w-max">
            {/* Slide 01: Approved Budget (Renamed & Consolidated with Report & Export) */}
            <TabsTrigger value="01_approved_budget" className="flex-1 min-w-[185px] h-10 md:h-11 px-3 rounded-xl text-xs font-black data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-md flex items-center justify-center gap-2 shrink-0">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>{isPunjabi ? '੦੧. ਪ੍ਰਵਾਨਿਤ ਬਜਟ' : '01. Approved Budget'}</span>
            </TabsTrigger>

            {/* Slide 02: Budget vs Actual and Tally ledger overview */}
            <TabsTrigger value="02_budget_vs_actual" className="flex-1 min-w-[160px] h-10 md:h-11 px-3 rounded-xl text-xs font-black data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-md flex items-center justify-center gap-2 shrink-0">
              <TrendingUp className="w-4 h-4 text-blue-600" />
              <span>{isPunjabi ? '੦੨. ਅਸਲ ਬਨਾਮ ਬਜਟ' : '02. Budget vs Actual'}</span>
            </TabsTrigger>

            {/* Slide 03: Budget Customisation */}
            <TabsTrigger value="03_budget_customisation" className="flex-1 min-w-[175px] h-10 md:h-11 px-3 rounded-xl text-xs font-black data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-md flex items-center justify-center gap-2 shrink-0">
              <Sliders className="w-4 h-4 text-amber-600" />
              <span>{isPunjabi ? '੦੩. ਬਜਟ ਕਸਟਮਾਈਜ਼ੇਸ਼ਨ' : '03. Budget Customisation'}</span>
            </TabsTrigger>

            {/* Slide 04: Budget Builder */}
            <TabsTrigger value="04_budget_builder" className="flex-1 min-w-[155px] h-10 md:h-11 px-3 rounded-xl text-xs font-black data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-md flex items-center justify-center gap-2 shrink-0">
              <Layers className="w-4 h-4 text-brand-600" />
              <span>{isPunjabi ? '੦੪. ਬਜਟ ਬਿਲਡਰ' : '04. Budget Builder'}</span>
            </TabsTrigger>

            {/* Slide 05: Official Budget Proforma */}
            <TabsTrigger value="05_official_proforma" className="flex-1 min-w-[185px] h-10 md:h-11 px-3 rounded-xl text-xs font-black data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-md flex items-center justify-center gap-2 shrink-0">
              <FileSpreadsheet className="w-4 h-4 text-teal-600" />
              <span>{isPunjabi ? '੦੫. ਅਧਿਕਾਰਤ ਪ੍ਰੋਫਾਰਮਾ' : '05. Official Budget Proforma'}</span>
            </TabsTrigger>
          </TabsList>
        </div>

        {/* SLIDE 01: APPROVED BUDGET (CONSOLIDATING REGISTER, SANCTIONS & REPORT/EXPORT) */}
        <TabsContent value="01_approved_budget" className="space-y-4">
          <Tabs defaultValue="report" className="w-full space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-3">
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-emerald-600" />
                  {isPunjabi ? 'ਪ੍ਰਵਾਨਿਤ ਬਜਟ ਅਤੇ ਅਧਿਕਾਰਤ ਰਿਪੋਰਟਾਂ' : 'Approved Budget & Sanctioned Reports'}
                </h3>
                <p className="text-xs text-slate-500">
                  {isPunjabi
                    ? 'ਅਧਿਕਾਰਤ ਤੌਰ ਤੇ ਪ੍ਰਵਾਨਿਤ ਬਜਟ ਮੱਦਾਂ, ਪ੍ਰਵਾਨਗੀ ਰਜਿਸਟਰ, ਅਤੇ ਨਿਰਯਾਤ ਰਿਪੋਰਟਾਂ'
                    : 'Official sanctioned institutional budget allocations, approval register, and printable PDF/Excel reports.'}
                </p>
              </div>

              <TabsList className="bg-slate-100 dark:bg-slate-800 p-1 rounded-xl self-start sm:self-auto">
                <TabsTrigger value="report" className="text-xs font-black px-3.5 py-1.5 gap-2">
                  <Printer className="w-3.5 h-3.5 text-purple-600" />
                  <span>{isPunjabi ? 'ਪ੍ਰਵਾਨਿਤ ਬਜਟ ਰਿਪੋਰਟ' : 'Approved Statement & Export'}</span>
                </TabsTrigger>
                <TabsTrigger value="register" className="text-xs font-black px-3.5 py-1.5 gap-2">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{isPunjabi ? 'ਪ੍ਰਵਾਨਗੀ ਰਜਿਸਟਰ' : 'Sanction Register'}</span>
                </TabsTrigger>
              </TabsList>
            </div>

            <TabsContent value="report" className="space-y-4 mt-0">
              <BudgetReportView budget={activeBudget} />
            </TabsContent>

            <TabsContent value="register" className="space-y-4 mt-0">
              {['admin', 'superadmin'].includes(String(currentUserRole).toLowerCase()) && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 space-y-3">
                  <p className="text-sm font-bold text-amber-950">Administrator: Review approved budget replacement</p>
                  <p className="text-xs text-amber-900">Enter the budget document ID from a pending request and your six-digit Google Authenticator passkey. The requester cannot approve their own request.</p>
                  <Input placeholder="Budget document ID" value={replacementBudgetId} onChange={event => setReplacementBudgetId(event.target.value)} />
                  <Input type="password" inputMode="numeric" maxLength={6} placeholder="6-digit administrator passkey" value={replacementPasskey} onChange={event => setReplacementPasskey(event.target.value.replace(/\D/g, ''))} />
                  <div className="flex gap-2">
                    <Button disabled={replacementBusy || !replacementBudgetId || replacementPasskey.length !== 6} onClick={() => reviewReplacement('approve')}>Approve replacement</Button>
                    <Button variant="outline" disabled={replacementBusy || !replacementBudgetId || replacementPasskey.length !== 6} onClick={() => reviewReplacement('reject')}>Reject request</Button>
                  </div>
                </div>
              )}
              {issuedReplacementCode && (
                <div className="rounded-lg border border-amber-400 p-3 space-y-2">
                  <p className="text-sm font-bold">One-time budget replacement permission (expires in 6 hours)</p>
                  <p className="text-xs">For budget document: {replacementBudgetId}. Share only with the original requester. Never share your authenticator code.</p>
                  <code className="break-all select-all font-mono">{issuedReplacementCode}</code>
                  <Button variant="outline" size="sm" onClick={() => setIssuedReplacementCode('')}>Hide code</Button>
                </div>
              )}
              <div className="rounded-xl border p-4 space-y-2">
                <p className="text-sm font-bold">Redeem one-time replacement permission</p>
                <p className="text-xs">Only the original requester can redeem the code for this specific budget. Other slides and records cannot use it.</p>
                <Input placeholder="Approved budget document ID" value={redeemBudgetId} onChange={event => setRedeemBudgetId(event.target.value)} />
                <Input placeholder="One-time 32-character permission code" value={redeemCode} onChange={event => setRedeemCode(event.target.value.toUpperCase())} />
                <Button disabled={replacementBusy || !redeemBudgetId || !/^[A-F0-9]{32}$/.test(redeemCode)} onClick={redeemReplacement}>Redeem permission for this budget only</Button>
              </div>
              <ApprovedBudgetRegisterView
                budgets={budgets}
                registryEntries={registryEntries}
                selectedBudgetId={selectedBudgetId}
                onSelectBudget={setSelectedBudgetId}
                onNavigateToReport={() => {}}
                onNavigateToActuals={() => setActiveTab('02_budget_vs_actual')}
                canVoidBudget={Boolean(currentUser)}
                onVoidBudget={handleVoidApprovedBudget}
              />
            </TabsContent>
          </Tabs>
        </TabsContent>

        {/* SLIDE 02: BUDGET VS ACTUAL */}
        <TabsContent value="02_budget_vs_actual" className="space-y-4">
          {/* Executive Budget vs Actual Overview & Ledger with Percentage Bar and Slide-to-Open Details */}
          <Card className="border-slate-200 dark:border-slate-800">
            <CardHeader className="border-b bg-slate-50/50 dark:bg-slate-900/50 pb-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <CardTitle className="text-base flex items-center gap-2">
                    <BookOpen className="h-4 w-4 text-indigo-600" />
                    {isPunjabi ? 'ਬਜਟ ਅਲਾਟਮੈਂਟ ਵੇਰਵਾ ਲੇਜ਼ਰ ਅਤੇ ਪ੍ਰਤੀਸ਼ਤ ਵਰਤੋਂ' : 'Budget Allocation Details & Utilization Overview'}
                  </CardTitle>
                  <CardDescription>
                    {isPunjabi
                      ? 'ਹਰ ਮੱਦ ਲਈ ਮਨਜ਼ੂਰਸ਼ੁਦਾ ਰਕਮ, ਖਰਚ ਪ੍ਰਤੀਸ਼ਤਤਾ ਬਾਰ ਅਤੇ ਵਿਸਤ੍ਰਿਤ ਲੈਣ-ਦੇਣ ਵੇਖਣ ਲਈ ਸਲਾਈਡ ਕਰੋ।'
                      : 'Executive overview with percentage utilization bar per budget head. Slide each head to inspect vendor-wise posted expenses.'}
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setShowAllBudgetDetails(prev => !prev)}
                    className="gap-2 text-xs font-bold"
                  >
                    <LayoutList className="h-3.5 w-3.5" />
                    {showAllBudgetDetails
                      ? (isPunjabi ? 'ਸਿਰਫ਼ ਓਵਰਵਿਊ ਵਿਖਾਓ' : 'Show Overview Only')
                      : (isPunjabi ? 'ਸਾਰੇ ਵੇਰਵੇ ਖੋਲ੍ਹੋ' : 'Expand All Details')}
                  </Button>
                </div>
              </div>

              {/* Total Aggregate Utilization Bar */}
              {(() => {
                const totalApproved = activeBudget.heads.reduce((sum, h) => sum + Number(h.approvedAmount || 0), 0);
                const totalSpent = (allTransactions || [])
                  .filter(tx => tx.type === 'expenditure')
                  .reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
                const totalBalance = totalApproved - totalSpent;
                const totalPercent = totalApproved > 0 ? Math.min(Math.round((totalSpent / totalApproved) * 100), 999) : 0;
                const money = (value: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value || 0);

                return (
                  <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                      <div className="flex items-center gap-2">
                        <span className="text-muted-foreground uppercase tracking-wider text-[11px] font-black">{isPunjabi ? 'ਕੁੱਲ ਬਜਟ ਵਰਤੋਂ' : 'Overall Budget Utilization'}:</span>
                        <Badge className={cn("text-xs font-black", totalPercent > 100 ? "bg-rose-500 text-white" : totalPercent > 80 ? "bg-amber-500 text-white" : "bg-emerald-600 text-white")}>
                          {totalPercent}% {isPunjabi ? 'ਵਰਤਿਆ ਗਿਆ' : 'Utilized'}
                        </Badge>
                      </div>
                      <div className="flex flex-wrap gap-4 text-xs font-medium">
                        <span>Total Approved: <b className="text-slate-900 dark:text-slate-100">{money(totalApproved)}</b></span>
                        <span>Total Spent: <b className="text-indigo-600 dark:text-indigo-400">{money(totalSpent)}</b></span>
                        <span>Remaining: <b className={totalBalance < 0 ? "text-rose-600 font-bold" : "text-emerald-700 font-bold"}>{money(totalBalance)}</b></span>
                      </div>
                    </div>
                    <Progress
                      value={Math.min(totalPercent, 100)}
                      className={cn(
                        "h-2.5 bg-slate-200/80 dark:bg-slate-800",
                        totalPercent > 100 ? "[&>div]:bg-rose-500" : totalPercent > 80 ? "[&>div]:bg-amber-500" : "[&>div]:bg-emerald-600"
                      )}
                    />
                  </div>
                );
              })()}
            </CardHeader>
            <CardContent className="space-y-4 pt-4">
              {activeBudget.heads.filter(head => (head.approvedAmount || 0) > 0 || (head.actualQ1 || 0) + (head.actualQ2 || 0) + (head.actualQ3 || 0) + (head.actualQ4 || 0) > 0).map(head => {
                const headTransactions = (allTransactions || [])
                  .filter(tx => {
                    if (tx.type !== 'expenditure') return false;
                    const directId = String(tx.budgetHeadId || '').trim().toLowerCase();
                    const directName = String(tx.budgetHeadName || '').trim().toLowerCase();
                    return directId === String(head.headId || '').toLowerCase()
                      || directId === String(head.headCode || '').toLowerCase()
                      || directName === String(head.englishName || '').toLowerCase()
                      || directName === String(head.punjabiName || '').toLowerCase();
                  })
                  .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')) || String(a.id).localeCompare(String(b.id)));
                
                const approved = Number(head.approvedAmount || 0);
                const spent = headTransactions.reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
                const balance = approved - spent;
                const percent = approved > 0 ? Math.min(Math.round((spent / approved) * 100), 999) : (spent > 0 ? 100 : 0);
                const money = (value: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value || 0);
                const isExpanded = showAllBudgetDetails || Boolean(expandedBudgetHeads[head.headId]);
                let runningTotal = 0;

                return (
                  <div key={head.headId} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xs">
                    {/* Overview Header Strip with Percentage Bar and Slide Toggle */}
                    <div className="p-4 bg-slate-50/70 dark:bg-slate-900/70 border-b border-slate-100 dark:border-slate-800 space-y-3">
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-black px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                              {head.headCode}
                            </span>
                            <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                              {head.englishName}
                            </h4>
                          </div>
                          <p className="text-xs text-muted-foreground mt-0.5">{head.punjabiName}</p>
                        </div>

                        <div className="flex flex-wrap items-center gap-3">
                          <div className="flex items-center gap-2 text-xs">
                            <Badge variant="outline" className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 font-semibold">
                              Approved: <b className="ml-1 text-slate-900 dark:text-slate-100">{money(approved)}</b>
                            </Badge>
                            <Badge variant="outline" className="bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border-indigo-200 font-semibold">
                              Spent: <b className="ml-1">{money(spent)}</b>
                            </Badge>
                            <Badge variant="outline" className={cn("font-semibold", balance < 0 ? "bg-rose-50 text-rose-700 border-rose-200" : "bg-emerald-50 text-emerald-700 border-emerald-200")}>
                              Balance: <b className="ml-1">{money(balance)}</b>
                            </Badge>
                            <Badge className={cn("text-xs font-black", percent > 100 ? "bg-rose-500 text-white" : percent > 80 ? "bg-amber-500 text-white" : "bg-emerald-600 text-white")}>
                              {percent}% {isPunjabi ? 'ਵਰਤੋਂ' : 'Utilized'}
                            </Badge>
                          </div>

                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => toggleBudgetHeadDetails(head.headId)}
                            className="gap-1.5 h-8 px-2.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            {isExpanded ? (
                              <>
                                <ChevronUp className="h-3.5 w-3.5 text-slate-500" />
                                {isPunjabi ? 'ਵੇਰਵਾ ਬੰਦ ਕਰੋ' : 'Hide Details'}
                              </>
                            ) : (
                              <>
                                <ChevronDown className="h-3.5 w-3.5 text-indigo-600" />
                                {isPunjabi ? 'ਵੇਰਵਾ ਖੋਲ੍ਹੋ (Slide)' : 'Slide to Open Details'}
                                <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] bg-indigo-100 text-indigo-700 font-black">
                                  {headTransactions.length}
                                </span>
                              </>
                            )}
                          </Button>
                        </div>
                      </div>

                      {/* Percentage Bar */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px] font-semibold text-muted-foreground">
                          <span>{isPunjabi ? 'ਖਰਚ ਪ੍ਰਤੀਸ਼ਤ' : 'Utilization Progress'}:</span>
                          <span className={percent > 100 ? "text-rose-600 font-bold" : percent > 80 ? "text-amber-600 font-bold" : "text-emerald-700 font-bold"}>
                            {percent}% of approved budget
                          </span>
                        </div>
                        <Progress
                          value={Math.min(percent, 100)}
                          className={cn(
                            "h-2 bg-slate-200/70 dark:bg-slate-800",
                            percent > 100 ? "[&>div]:bg-rose-500" : percent > 80 ? "[&>div]:bg-amber-500" : "[&>div]:bg-emerald-600"
                          )}
                        />
                      </div>
                    </div>

                    {/* Collapsible Details Table: Only shown when isExpanded is true */}
                    {isExpanded && (
                      <div className="overflow-x-auto animate-in fade-in-50 slide-in-from-top-2 duration-200">
                        <Table>
                          <TableHeader><TableRow>
                            <TableHead className="whitespace-nowrap">Date / Voucher</TableHead>
                            <TableHead className="min-w-[190px]">Vendor / Payee</TableHead>
                            <TableHead className="min-w-[220px]">Particulars</TableHead>
                            <TableHead className="text-right whitespace-nowrap">Expense</TableHead>
                            <TableHead className="text-right whitespace-nowrap">Running Total</TableHead>
                            <TableHead className="text-right whitespace-nowrap">Remaining Balance</TableHead>
                          </TableRow></TableHeader>
                          <TableBody>
                            {headTransactions.length === 0 ? (
                              <TableRow><TableCell colSpan={6} className="py-6 text-center text-xs text-muted-foreground">No mapped posted expenses for this budget head.</TableCell></TableRow>
                            ) : headTransactions.map(tx => {
                              runningTotal += Number(tx.amount || 0);
                              const raw = tx.rawEntity || {};
                              const vendor = raw.vendorName || raw.supplierName || raw.partyName || raw.vendor || raw.supplier || raw.party?.name || raw.payeeName || raw.beneficiaryName || tx.creditAccount || tx.debitAccount || 'Not recorded';
                              return <TableRow key={tx.id}>
                                <TableCell className="whitespace-nowrap text-xs">{tx.date || '—'}<div className="text-[10px] text-muted-foreground">{tx.voucherNumber || tx.referenceNo || tx.id}</div></TableCell>
                                <TableCell className="text-xs font-semibold">{String(vendor)}</TableCell>
                                <TableCell className="text-xs"><div>{tx.particulars || tx.narration || '—'}</div>{tx.accountingSource && <div className="text-[10px] text-muted-foreground">{tx.accountingSource} · {tx.voucherType || tx.source}</div>}</TableCell>
                                <TableCell className="text-right text-xs tabular-nums">{money(Number(tx.amount || 0))}</TableCell>
                                <TableCell className="text-right text-xs font-semibold tabular-nums">{money(runningTotal)}</TableCell>
                                <TableCell className={`text-right text-xs font-semibold tabular-nums ${approved - runningTotal < 0 ? 'text-rose-600' : 'text-emerald-700'}`}>{money(approved - runningTotal)}</TableCell>
                              </TableRow>;
                            })}
                          </TableBody>
                        </Table>
                      </div>
                    )}
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </TabsContent>

        {/* SLIDE 03: BUDGET CUSTOMISATION */}
        <TabsContent value="03_budget_customisation" className="space-y-4">
          <BudgetMasterHeadDirectory />
        </TabsContent>

        {/* SLIDE 05: BUDGET BUILDER (WITH FINANCE DATA INTEGRATION) */}
        <TabsContent value="04_budget_builder" className="space-y-4">
          <FinanceDataIntegrationBanner
            snapshot={financeSnapshot}
            onRefresh={handleRefreshFinanceSnapshot}
            onApplyActualsToBudget={handleApplyFinanceActuals}
            isRefreshing={financeRefreshing}
          />
          {!twoFactorPassedForBudget && currentUserProfile?.twoFactorEnabled && currentUserRole === 'admin' && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 mb-3">
              Budget row and column locking is disabled until this login has completed 2FA. Sign out and complete the configured OTP challenge, then reopen Budget Allocation.
            </div>
          )}
          {currentUserRole === 'admin' && !currentUserProfile?.twoFactorEnabled && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 mb-3">
              Enable 2FA for this account before using budget lock controls.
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
        </TabsContent>

        {/* SLIDE 06: OFFICIAL BUDGET PROFORMA */}
        <TabsContent value="05_official_proforma" className="space-y-4">
          <OfficialBudgetProformaPreparation
            budget={activeBudget}
            snapshot={financeSnapshot}
            onUpdateBudget={handleUpdateActiveBudget}
            onSave={handleSaveBudget}
            isSaving={isSaving}
          />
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
              Initialize a new SGPC budget draft with all official Income, P/L Support, and Expense heads.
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
                placeholder="e.g. Annual recurring and capital budget prepared in accordance with SGPC Directorate instructions..."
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
              Sanction <strong>{activeBudget.budgetName}</strong> ({activeBudget.financialYear}) under official SGPC authority.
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
                placeholder={`SGPC/BUD/${activeBudget.financialYear}/0042`}
                value={approvalInstructionNo}
                onChange={e => setApprovalInstructionNo(e.target.value)}
                className="text-xs"
              />
              <p className="text-[10px] text-muted-foreground">Resolution number passed by SGPC Finance Wing.</p>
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
                : 'Attach an existing SGPC budget report in Excel or CSV format as a working draft.'}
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
                      placeholder="e.g. Secretary Education, SGPC"
                      className="h-7 text-xs bg-white dark:bg-slate-950"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px] font-semibold text-emerald-900 dark:text-emerald-300">Sanction / Instruction Order No. (Optional)</Label>
                    <Input
                      value={importInstructionNo}
                      onChange={e => setImportInstructionNo(e.target.value)}
                      placeholder="e.g. SGPC/FIN/SANCTION/2026/041"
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
                  placeholder="e.g. Directorate of Education SGPC / Branch Nabha"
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
                placeholder="Institutional budget proforma prepared under SGPC rules and accounts regulations..."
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
