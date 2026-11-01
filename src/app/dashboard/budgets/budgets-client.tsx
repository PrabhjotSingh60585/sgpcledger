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
  Sparkles,
  Loader2,
  Building2,
  RefreshCw,
  Trash2,
  Check,
  GraduationCap,
  Landmark,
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
  Save
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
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
import { BudgetBuilderGrid } from './budget-builder-grid';
import { BudgetActualsTracker } from './budget-actuals-tracker';
import { BudgetReportView } from './budget-report-view';
import { BudgetMasterHeadDirectory } from './budget-master-head-directory';
import { SgpcOfficialBudgetSchedule2026 } from './sgpc-official-budget-schedule-2026';
import { InstitutionalBudgetControlCentre } from '@/components/budgets/institutional-budget-control-centre';
import {
  SgpcBudgetHeadTemplate,
  SGPC_PREDEFINED_BUDGET_HEADS,
  defaultHeads as initialDefaultHeads
} from './budget-heads-data';
import { buildIntegratedFinancialLedger } from '@/lib/financial-integration';
import { getStoredDayBook } from '@/lib/accounts-store';
import { useLanguage } from '@/context/language-context';

export type { SgpcBudgetHeadTemplate };
export { SGPC_PREDEFINED_BUDGET_HEADS };
export const defaultHeads = initialDefaultHeads;

export function BudgetsClient() {
  const { isPunjabi, t } = useLanguage();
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

  // Navigation
  const [activeTab, setActiveTab] = React.useState<string>('builder');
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
  const { allTransactions } = React.useMemo(() => {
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
      branchId: currentBranchId,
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
    currentBranchId,
  ]);

  // Currently Active Selected Budget with real-time actuals injected
  const activeBudgetRaw = React.useMemo(() => {
    return budgets.find(b => b.budgetId === selectedBudgetId || b.id === selectedBudgetId) || budgets[0] || SEED_SGPC_BUDGET;
  }, [budgets, selectedBudgetId]);

  const activeBudget = React.useMemo(() => {
    return calculateBudgetActualsFromLedger(activeBudgetRaw, allTransactions || []);
  }, [activeBudgetRaw, allTransactions]);
  const canManageBudgetLocks = currentUserRole === 'admin' &&
    currentUserProfile?.twoFactorEnabled === true &&
    twoFactorPassedForBudget &&
    Boolean(currentBranchId && [activeBudget.branchId, activeBudget.institutionId].includes(currentBranchId));

  // Handle active budget update in state
  const handleUpdateActiveBudget = (updated: BudgetDocument) => {
    setBudgets(prev => prev.map(b => (b.id === updated.id ? updated : b)));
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
      setActiveTab('builder');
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

  // Handle Excel Import
  const handleExecuteExcelImport = async () => {
    if (!importFile) {
      toast({ title: 'No File Selected', description: 'Please choose an Excel (.xlsx) file.', variant: 'destructive' });
      return;
    }

    try {
      setIsImporting(true);
      const buffer = await importFile.arrayBuffer();
      const importedBudget = parseBudgetFromExcelFile(buffer, {
        institutionId: currentBranchId || 'inst_nabha_01',
        institutionName: newInstitutionName || 'Baba Ajapal Singh Khalsa Public School, Nabha',
        budgetName: newBudgetName || 'School Budget (Imported)',
        budgetHead: newBudgetHead || 'Baba Ajapal Singh Khalsa Public School, Nabha',
        financialYear: newFinancialYear || '2026-2027',
        budgetType: 'Annual Budget',
        preparedBy: currentUserProfile?.name || 'Accounts Wing'
      });

      await saveBudgetDocument(importedBudget);
      setBudgets(prev => [importedBudget, ...prev]);
      setSelectedBudgetId(importedBudget.budgetId);
      setIsImportOpen(false);
      setImportFile(null);

      toast({
        title: 'Budget Imported Successfully',
        description: `Imported ${importedBudget.heads.length} account heads and quarterly figures from Excel.`
      });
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
          <Button
            size="sm"
            onClick={() => setIsImportOpen(true)}
            variant="outline"
            className="text-xs h-9 bg-white/10 hover:bg-white/20 text-white border-white/20 gap-1.5"
          >
            <Upload className="w-3.5 h-3.5" />
            {isPunjabi ? 'ਐਕਸਲ ਇੰਪੋਰਟ' : 'Import Excel'}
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

          {activeBudget.status === 'UNDER REVIEW' && (
            <Button
              size="sm"
              onClick={() => setIsApproveOpen(true)}
              className="text-xs h-8 bg-emerald-600 hover:bg-emerald-700 text-white gap-1"
            >
              <ShieldCheck className="w-4 h-4" />
              {isPunjabi ? 'ਪ੍ਰਵਾਨ ਕਰੋ ਤੇ ਰਜਿਸਟਰ ਕਰੋ' : 'Approve & Register'}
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

      {/* Main Tabs Navigation */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full space-y-4">
        <div className="w-full overflow-x-auto no-scrollbar py-1">
          <TabsList className="h-13 w-full bg-slate-100/90 dark:bg-slate-800/90 p-1.5 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between gap-1.5 backdrop-blur-md shadow-sm">
            <TabsTrigger value="builder" className="flex-1 min-w-[130px] h-10 md:h-11 px-4 rounded-xl text-xs md:text-sm font-black data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-md flex items-center justify-center gap-2.5 shrink-0 sm:shrink">
              <Layers className="w-4 h-4 md:w-5 md:h-5 text-brand-600" />
              <span>{isPunjabi ? '੧. ਬਜਟ ਬਿਲਡਰ' : '1. Budget Builder'}</span>
            </TabsTrigger>
            <TabsTrigger value="approved_budget" className="flex-1 min-w-[150px] h-10 md:h-11 px-4 rounded-xl text-xs md:text-sm font-black data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-md flex items-center justify-center gap-2.5 shrink-0 sm:shrink">
              <ShieldCheck className="w-4 h-4 md:w-5 md:h-5 text-emerald-600" />
              <span>{isPunjabi ? 'ਪ੍ਰਵਾਨਿਤ ਬਜਟ' : 'Approved Budget'}</span>
            </TabsTrigger>
            <TabsTrigger value="actuals" className="flex-1 min-w-[130px] h-10 md:h-11 px-4 rounded-xl text-xs md:text-sm font-black data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-md flex items-center justify-center gap-2.5 shrink-0 sm:shrink">
              <TrendingUp className="w-4 h-4 md:w-5 md:h-5 text-blue-600" />
              <span>{isPunjabi ? '੨. ਅਸਲ ਬਨਾਮ ਬਜਟ' : '2. Actual vs Budget'}</span>
            </TabsTrigger>
            <TabsTrigger value="report" className="flex-1 min-w-[130px] h-10 md:h-11 px-4 rounded-xl text-xs md:text-sm font-black data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-md flex items-center justify-center gap-2.5 shrink-0 sm:shrink">
              <Printer className="w-4 h-4 md:w-5 md:h-5 text-purple-600" />
              <span>{isPunjabi ? '੩. ਰਿਪੋਰਟ ਤੇ ਨਿਰਯਾਤ' : '3. Report & Export'}</span>
            </TabsTrigger>
            <TabsTrigger value="official_2026" className="flex-1 min-w-[140px] h-10 md:h-11 px-4 rounded-xl text-xs md:text-sm font-black data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-md flex items-center justify-center gap-2.5 shrink-0 sm:shrink">
              <FileSpreadsheet className="w-4 h-4 md:w-5 md:h-5 text-teal-600" />
              <span>{isPunjabi ? '੪. ਅਧਿਕਾਰਤ ਨਮੂਨਾ ੨੦੨੬-੨੭' : '4. Official Proforma 2026-27'}</span>
            </TabsTrigger>
                        <TabsTrigger value="tally_control" className="flex-1 min-w-[150px] h-10 md:h-11 px-4 rounded-xl text-xs md:text-sm font-black data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-md flex items-center justify-center gap-2.5 shrink-0 sm:shrink">
              <Landmark className="w-4 h-4 md:w-5 md:h-5 text-emerald-600" />
              <span>{isPunjabi ? 'ਟੈਲੀ ਕੰਟਰੋਲ ਕੇਂਦਰ' : 'Tally Control Centre'}</span>
            </TabsTrigger>
            <TabsTrigger value="master_heads" className="flex-1 min-w-[130px] h-10 md:h-11 px-4 rounded-xl text-xs md:text-sm font-black data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-md flex items-center justify-center gap-2.5 shrink-0 sm:shrink">
              <BookOpen className="w-4 h-4 md:w-5 md:h-5 text-amber-600" />
              <span>{isPunjabi ? '੫. ਖਾਤਾ ਮੱਦਾਂ (੭੭)' : '5. Master Heads (77)'}</span>
            </TabsTrigger>
          </TabsList>
        </div>

        {/* Tab 1: Builder Grid */}
        <TabsContent value="builder">
          {!twoFactorPassedForBudget && currentUserProfile?.twoFactorEnabled && currentUserRole === 'admin' && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">Budget row and column locking is disabled until this login has completed 2FA. Sign out and complete the configured OTP challenge, then reopen Budget Allocation.</div>
          )}
          {currentUserRole === 'admin' && !currentUserProfile?.twoFactorEnabled && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">Enable 2FA for this account before using budget lock controls.</div>
          )}
          <BudgetBuilderGrid
            budget={activeBudget}
            onUpdateBudget={handleUpdateActiveBudget}
            onSave={handleSaveBudget}
            isSaving={isSaving}
            canManageLocks={canManageBudgetLocks}
            lockAdminId={currentUser?.uid}
          />
        </TabsContent>

        <TabsContent value="approved_budget">
          <Card className="border-emerald-200 dark:border-emerald-900">
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-emerald-600" /> Approved Budget Register</CardTitle>
              <CardDescription>Browse current and historical approved budget versions. Download the official PDF or Excel copy. To revise figures, create a revision or import an Excel workbook as a separate draft; approved records remain read-only.</CardDescription>
            </CardHeader>
            <CardContent>
              {budgets.filter(b => ['APPROVED', 'REGISTERED', 'ACTIVE', 'SUPERSEDED', 'CLOSED'].includes(b.status)).length ? (
                <div className="space-y-3">
                  {budgets.filter(b => ['APPROVED', 'REGISTERED', 'ACTIVE', 'SUPERSEDED', 'CLOSED'].includes(b.status))
                    .sort((a, b) => (b.approvedAt || b.updatedAt || '').localeCompare(a.approvedAt || a.updatedAt || ''))
                    .map(budget => (
                      <div key={budget.id} className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-2xl border p-4">
                        <div className="min-w-0">
                          <div className="font-bold">{budget.budgetName}</div>
                          <div className="text-xs text-muted-foreground">{budget.institutionName} · FY {budget.financialYear} · {budget.budgetId} · v{budget.version}</div>
                          <div className="mt-1 flex flex-wrap gap-2">
                            <Badge variant="outline">{budget.status}</Badge>
                            <Badge variant="secondary">Approved total: ₹{Number(budget.approvedTotal || 0).toLocaleString('en-IN')}</Badge>
                            {budget.approvedAt && <span className="text-xs text-muted-foreground">Approved {new Date(budget.approvedAt).toLocaleDateString('en-IN')}</span>}
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-2 shrink-0">
                          <Button size="sm" variant="outline" onClick={() => {
                            const bytes = exportBudgetToExcelFile(budget);
                            const blob = new Blob([new Uint8Array(bytes)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
                            const url = URL.createObjectURL(blob);
                            const anchor = document.createElement('a');
                            anchor.href = url;
                            anchor.download = `${budget.budgetId}-approved-budget.xlsx`;
                            anchor.click();
                            URL.revokeObjectURL(url);
                          }}><FileSpreadsheet className="mr-1.5 h-4 w-4" /> Excel</Button>
                          <Button size="sm" onClick={() => generateBudgetSummaryPdf(budget).save(`${budget.budgetId}-approved-budget.pdf`)}><FileDown className="mr-1.5 h-4 w-4" /> PDF</Button>
                          <Button size="sm" variant="outline" onClick={() => { setSelectedBudgetId(budget.budgetId); setActiveTab('report'); }}><Printer className="mr-1.5 h-4 w-4" /> View report</Button>
                        </div>
                      </div>
                    ))}
                </div>
              ) : (
                <div className="py-12 text-center text-muted-foreground">No approved budget versions found yet.</div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 3: Actuals Real-time Tracking */}
        <TabsContent value="actuals">
          <BudgetActualsTracker budget={activeBudget} />
        </TabsContent>

        {/* Tab 4: Official SGPC Report View */}
        <TabsContent value="report">
          <BudgetReportView budget={activeBudget} />
        </TabsContent>

        {/* Tab 5: Official SGPC 2026-27 Multi-Schedule Reference Proformas */}
        <TabsContent value="official_2026">
          <SgpcOfficialBudgetSchedule2026 />
        </TabsContent>

        <TabsContent value="tally_control">
          <InstitutionalBudgetControlCentre budget={activeBudget} />
        </TabsContent>

        {/* Tab 6: Account Head Master */}
        <TabsContent value="master_heads">
          <BudgetMasterHeadDirectory />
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
              Import Budget from Excel
            </DialogTitle>
            <DialogDescription className="text-xs">
              Upload existing Budget Report Excel file (e.g. `Budget_Report_2025.xlsx`) to auto-populate the builder grid.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2 text-xs">
            <div className="p-3 bg-slate-50 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1">
              <div className="font-semibold text-slate-800 dark:text-slate-200">Format Compatibility</div>
              <p className="text-[11px] text-muted-foreground">
                Automatically detects Income, P/L Support, and 61 Expense heads along with historical years, Q1-Q4, approved totals, and proposed demands.
              </p>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Select Excel File (.xlsx)</Label>
              <Input
                type="file"
                accept=".xlsx, .xls"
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
              className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
            >
              {isImporting ? 'Parsing Excel...' : 'Import & Build Grid'}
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
                    <SelectItem value="2025-2026">2025–2026</SelectItem>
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
