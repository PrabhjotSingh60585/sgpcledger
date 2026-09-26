'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { firestore } from '@/firebase/firebase';
import { collection, doc, setDoc, getDocs, writeBatch, deleteDoc, query, where } from 'firebase/firestore';
import { v4 as uuidv4 } from 'uuid';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { format } from 'date-fns';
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
  Flame,
  ArrowUpRight,
  TrendingDown,
  Sparkles,
  Loader2,
  Building2,
  RefreshCw,
  Trash2,
  CheckSquare,
  Square,
  Filter,
  Check,
  ArrowRightLeft,
  GraduationCap,
  Landmark,
  Layers,
  HelpCircle,
  FolderSync
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import 'jspdf-autotable';
import { generateSecurePdf } from '@/lib/secure-export';
import { useToast } from '@/hooks/use-toast';
import { FiscalBudget, Branch } from '@/lib/types';
import {
  SgpcBudgetHeadTemplate,
  SGPC_PREDEFINED_BUDGET_HEADS,
  defaultHeads as initialDefaultHeads,
  STANDARD_TIERS,
  STANDARD_CATEGORIES
} from './budget-heads-data';

// Re-export for compatibility
export type { SgpcBudgetHeadTemplate };
export { SGPC_PREDEFINED_BUDGET_HEADS };
export const defaultHeads = initialDefaultHeads;

export function BudgetsClient() {
  const {
    fiscalBudgets,
    addFiscalBudget,
    updateFiscalBudget,
    deleteFiscalBudget,
    advances,
    expenses,
    currentUser,
    currentUserProfile,
    currentBranchId,
    branches,
    allUsers,
  } = useData();

  const db = firestore;
  const { toast } = useToast();

  const [activeTab, setActiveTab] = React.useState('dashboard');
  const [selectedFiscalYear, setSelectedFiscalYear] = React.useState('2026-2027');
  const [searchQuery, setSearchQuery] = React.useState('');
  const [isSeeding, setIsSeeding] = React.useState(false);

  // Custom Predefined Budget Heads (Option to Add More)
  const [customHeads, setCustomHeads] = React.useState<SgpcBudgetHeadTemplate[]>([]);
  const [directoryFilter, setDirectoryFilter] = React.useState<string>('all');
  const [directorySearch, setDirectorySearch] = React.useState<string>('');

  // Load custom predefined heads from localStorage and Firestore
  React.useEffect(() => {
    try {
      const stored = localStorage.getItem('sgpc_custom_predefined_heads');
      if (stored) {
        setCustomHeads(JSON.parse(stored));
      }
    } catch (err) {
      console.warn('Could not read custom predefined budget heads from storage', err);
    }

    if (db) {
      getDocs(collection(db, 'predefined_budget_heads'))
        .then((snapshot) => {
          if (!snapshot.empty) {
            const list: SgpcBudgetHeadTemplate[] = [];
            snapshot.forEach(docSnap => {
              const data = docSnap.data() as SgpcBudgetHeadTemplate;
              if (data && data.code) {
                list.push({ ...data, isCustom: true });
              }
            });
            if (list.length > 0) {
              setCustomHeads(prev => {
                const map = new Map<string, SgpcBudgetHeadTemplate>();
                prev.forEach(h => map.set(h.code, h));
                list.forEach(h => map.set(h.code, h));
                const merged = Array.from(map.values());
                try {
                  localStorage.setItem('sgpc_custom_predefined_heads', JSON.stringify(merged));
                } catch {}
                return merged;
              });
            }
          }
        })
        .catch(() => {});
    }
  }, [db]);

  // Combined Predefined Budget Heads
  const allPredefinedHeads = React.useMemo(() => {
    const map = new Map<string, SgpcBudgetHeadTemplate>();
    SGPC_PREDEFINED_BUDGET_HEADS.forEach(h => map.set(h.code, h));
    customHeads.forEach(h => map.set(h.code, h));
    return Array.from(map.values());
  }, [customHeads]);

  const dynamicDefaultHeads = React.useMemo(() => {
    return allPredefinedHeads.map(h => `${h.punjabiName} (${h.englishName})`);
  }, [allPredefinedHeads]);

  // Dialog State: Sanction Budget Head
  const [isAddBudgetOpen, setIsAddBudgetOpen] = React.useState(false);
  const [selectedPresetCode, setSelectedPresetCode] = React.useState<string>('');
  const [headName, setHeadName] = React.useState('');
  const [allocatedAmount, setAllocatedAmount] = React.useState<number>(500000);
  const [thresholdPercent, setThresholdPercent] = React.useState<number>(80);
  const [hardStop, setHardStop] = React.useState(false);
  const [q1Limit, setQ1Limit] = React.useState<number>(125000);
  const [q2Limit, setQ2Limit] = React.useState<number>(125000);
  const [q3Limit, setQ3Limit] = React.useState<number>(125000);
  const [q4Limit, setQ4Limit] = React.useState<number>(125000);
  const [budgetNotes, setBudgetNotes] = React.useState('');

  // Dialog State: Add Custom Predefined Head (Option to Add More)
  const [isAddPredefinedOpen, setIsAddPredefinedOpen] = React.useState(false);
  const [newHeadCode, setNewHeadCode] = React.useState('');
  const [newHeadPunjabi, setNewHeadPunjabi] = React.useState('');
  const [newHeadEnglish, setNewHeadEnglish] = React.useState('');
  const [newHeadCategory, setNewHeadCategory] = React.useState('Other Custom Category');
  const [newHeadTier, setNewHeadTier] = React.useState<'Educational Institution' | 'Gurdwara & Shrine' | 'Healthcare / Hospital' | 'Custom'>('Educational Institution');
  const [newHeadType, setNewHeadType] = React.useState<'expense' | 'income'>('expense');
  const [newHeadAllocation, setNewHeadAllocation] = React.useState<number>(500000);
  const [newHeadThreshold, setNewHeadThreshold] = React.useState<number>(80);
  const [newHeadHardStop, setNewHeadHardStop] = React.useState<boolean>(true);
  const [newHeadQ1, setNewHeadQ1] = React.useState<number>(25);
  const [newHeadQ2, setNewHeadQ2] = React.useState<number>(25);
  const [newHeadQ3, setNewHeadQ3] = React.useState<number>(25);
  const [newHeadQ4, setNewHeadQ4] = React.useState<number>(25);
  const [newHeadNotes, setNewHeadNotes] = React.useState('');

  // Dialog State: Auto-Sync unto Branch Budgets
  const [isAutoSyncOpen, setIsAutoSyncOpen] = React.useState(false);
  const [syncTargetBranchId, setSyncTargetBranchId] = React.useState<string>('ALL_BRANCHES');
  const [syncFiscalYear, setSyncFiscalYear] = React.useState<string>(selectedFiscalYear);
  const [syncFilterTier, setSyncFilterTier] = React.useState<string>('all');
  const [selectedSyncCodes, setSelectedSyncCodes] = React.useState<Set<string>>(new Set());
  const [syncOverwriteMode, setSyncOverwriteMode] = React.useState<'skip_existing' | 'overwrite_existing'>('skip_existing');
  const [isSyncing, setIsSyncing] = React.useState(false);

  // Available branches list for sync target
  const availableBranches = React.useMemo(() => {
    const list: { id: string; name: string; type?: string }[] = [];
    const seen = new Set<string>();

    if (branches && branches.length > 0) {
      branches.forEach(b => {
        const id = b.id || b.branchId;
        if (id && !seen.has(id)) {
          seen.add(id);
          list.push({ id, name: b.branchName || id, type: b.branchType || 'Branch' });
        }
      });
    }

    if (allUsers && allUsers.length > 0) {
      allUsers
        .filter(u => u.role === 'branch')
        .forEach(u => {
          const id = u.uid || u.branchId;
          if (id && !seen.has(id)) {
            seen.add(id);
            list.push({
              id,
              name: u.displayName || u.branchName || u.name || u.email || 'Branch Office',
              type: 'Branch Profile'
            });
          }
        });
    }

    if (currentBranchId && !seen.has(currentBranchId)) {
      list.push({
        id: currentBranchId,
        name: currentUserProfile?.branchName || 'Current Active Branch',
        type: 'Active'
      });
    }

    return list;
  }, [branches, allUsers, currentBranchId, currentUserProfile]);

  // Initialise selected sync codes with all educational & institutional heads
  React.useEffect(() => {
    if (isAutoSyncOpen && selectedSyncCodes.size === 0) {
      const allCodes = new Set(allPredefinedHeads.map(h => h.code));
      setSelectedSyncCodes(allCodes);
    }
  }, [isAutoSyncOpen, allPredefinedHeads]);

  const applyPresetHead = (template: SgpcBudgetHeadTemplate) => {
    setSelectedPresetCode(template.code);
    setHeadName(`${template.punjabiName} (${template.englishName})`);
    setAllocatedAmount(template.standardAllocation);
    setThresholdPercent(template.warningThresholdPercent);
    setHardStop(template.hardStop);
    const q1 = Math.round(template.standardAllocation * (template.quarterlyPercent[0] / 100));
    const q2 = Math.round(template.standardAllocation * (template.quarterlyPercent[1] / 100));
    const q3 = Math.round(template.standardAllocation * (template.quarterlyPercent[2] / 100));
    const q4 = Math.round(template.standardAllocation * (template.quarterlyPercent[3] / 100));
    setQ1Limit(q1);
    setQ2Limit(q2);
    setQ3Limit(q3);
    setQ4Limit(q4);
    setBudgetNotes(`[${template.code}] ${template.notes} - Category: ${template.category}`);
  };

  // Handle Create Custom Predefined Head
  const handleCreateCustomPredefinedHead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHeadPunjabi || !newHeadEnglish || !newHeadAllocation) {
      toast({
        title: 'Validation Error',
        description: 'Please provide both Punjabi and English titles along with standard allocation amount.',
        variant: 'destructive'
      });
      return;
    }

    const totalQuarter = Number(newHeadQ1) + Number(newHeadQ2) + Number(newHeadQ3) + Number(newHeadQ4);
    if (totalQuarter !== 100) {
      toast({
        title: 'Invalid Quarterly Phasing',
        description: `Quarterly limits must sum exactly to 100% (currently ${totalQuarter}%).`,
        variant: 'destructive'
      });
      return;
    }

    const generatedCode = newHeadCode.trim() || `SGPC-CUST-${Math.floor(100 + Math.random() * 900)}`;

    const newTemplate: SgpcBudgetHeadTemplate = {
      code: generatedCode,
      punjabiName: newHeadPunjabi.trim(),
      englishName: newHeadEnglish.trim(),
      category: newHeadCategory,
      standardAllocation: Number(newHeadAllocation),
      warningThresholdPercent: Number(newHeadThreshold) || 80,
      hardStop: newHeadHardStop,
      quarterlyPercent: [Number(newHeadQ1), Number(newHeadQ2), Number(newHeadQ3), Number(newHeadQ4)],
      notes: newHeadNotes.trim() || 'Custom SGPC Institutional Budget Norm Sanction',
      tier: newHeadTier,
      headType: newHeadType,
      isCustom: true
    };

    const updated = [...customHeads.filter(h => h.code !== generatedCode), newTemplate];
    setCustomHeads(updated);
    try {
      localStorage.setItem('sgpc_custom_predefined_heads', JSON.stringify(updated));
    } catch {}

    if (db) {
      try {
        await setDoc(doc(db, 'predefined_budget_heads', generatedCode), newTemplate);
      } catch (err) {
        console.warn('Firestore predefined save notice:', err);
      }
    }

    toast({
      title: 'Predefined Budget Head Added! 📜',
      description: `Added "${newHeadPunjabi}" [${generatedCode}] to standard SGPC directory.`
    });

    setIsAddPredefinedOpen(false);
    setNewHeadCode('');
    setNewHeadPunjabi('');
    setNewHeadEnglish('');
    setNewHeadAllocation(500000);
    setNewHeadNotes('');
  };

  // Handle Delete Custom Predefined Head
  const handleDeleteCustomHead = async (code: string) => {
    const updated = customHeads.filter(h => h.code !== code);
    setCustomHeads(updated);
    try {
      localStorage.setItem('sgpc_custom_predefined_heads', JSON.stringify(updated));
    } catch {}

    if (db) {
      try {
        await deleteDoc(doc(db, 'predefined_budget_heads', code));
      } catch {}
    }

    toast({
      title: 'Predefined Head Removed',
      description: `Deleted custom head [${code}] from template registry.`
    });
  };

  // Seed All Heads into Current Branch for Selected FY
  const handleSeedAllSgpcHeads = async () => {
    setIsSeeding(true);
    try {
      const existingHeadNames = (fiscalBudgets || [])
        .filter(b => b.fiscalYear === selectedFiscalYear)
        .map(b => b.budgetHeadName.toLowerCase());

      let createdCount = 0;
      for (const t of allPredefinedHeads) {
        const fullTitle = `${t.punjabiName} (${t.englishName})`;
        const isAlreadyAdded = existingHeadNames.some(name =>
          name.includes(t.punjabiName.toLowerCase()) ||
          name.includes(t.englishName.toLowerCase().slice(0, 15))
        );

        if (!isAlreadyAdded) {
          const q1 = Math.round(t.standardAllocation * (t.quarterlyPercent[0] / 100));
          const q2 = Math.round(t.standardAllocation * (t.quarterlyPercent[1] / 100));
          const q3 = Math.round(t.standardAllocation * (t.quarterlyPercent[2] / 100));
          const q4 = Math.round(t.standardAllocation * (t.quarterlyPercent[3] / 100));

          await addFiscalBudget({
            fiscalYear: selectedFiscalYear,
            budgetHeadId: t.code,
            budgetHeadName: fullTitle,
            allocatedAmount: t.standardAllocation,
            warningThresholdPercent: t.warningThresholdPercent,
            hardStop: t.hardStop,
            quarterlyLimits: { q1, q2, q3, q4 },
            notes: `[${t.code}] ${t.notes} - Category: ${t.category} (${t.tier || 'SGPC Norm'})`,
          });
          createdCount++;
        }
      }

      toast({
        title: 'SGPC Standard Budgets Seeded! 🏛️',
        description: `Successfully provisioned ${createdCount} predefined SGPC budget heads (from Budget Summary PDF & Report) with standard allocations and quarterly phasing for FY ${selectedFiscalYear}.`
      });
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Provisioning Failed',
        description: err.message || 'Could not seed SGPC budget heads.'
      });
    } finally {
      setIsSeeding(false);
    }
  };

  // Execute Auto-Sync unto Branch Budgets
  const handleExecuteAutoSync = async () => {
    if (!db) {
      toast({ title: 'Database Offline', description: 'Firestore instance not connected.', variant: 'destructive' });
      return;
    }

    if (selectedSyncCodes.size === 0) {
      toast({ title: 'No Heads Selected', description: 'Please select at least one budget head to sync.', variant: 'destructive' });
      return;
    }

    setIsSyncing(true);
    try {
      // 1. Determine target branches
      let targetBranchIds: { id: string; name: string }[] = [];
      if (syncTargetBranchId === 'ALL_BRANCHES') {
        if (availableBranches.length > 0) {
          targetBranchIds = availableBranches.map(b => ({ id: b.id, name: b.name }));
        } else if (currentBranchId) {
          targetBranchIds = [{ id: currentBranchId, name: 'Current Branch' }];
        } else {
          targetBranchIds = [{ id: 'main', name: 'SGPC Central Accounts' }];
        }
      } else {
        const found = availableBranches.find(b => b.id === syncTargetBranchId);
        targetBranchIds = [{ id: syncTargetBranchId, name: found ? found.name : syncTargetBranchId }];
      }

      // 2. Filter selected predefined heads
      const headsToSync = allPredefinedHeads.filter(h => selectedSyncCodes.has(h.code));

      let totalSyncedCount = 0;
      let branchUpdatedCount = 0;

      // 3. For each branch, perform batch write
      for (const branch of targetBranchIds) {
        // Query existing budgets for branch & fiscal year
        const q = query(
          collection(db, 'fiscal_budgets'),
          where('branchId', '==', branch.id),
          where('fiscalYear', '==', syncFiscalYear)
        );
        const existingSnap = await getDocs(q);
        const existingByHeadId = new Map<string, string>(); // code or title -> docId

        existingSnap.forEach(d => {
          const data = d.data() as FiscalBudget;
          if (data.budgetHeadId) existingByHeadId.set(data.budgetHeadId.toLowerCase(), d.id);
          if (data.budgetHeadName) existingByHeadId.set(data.budgetHeadName.toLowerCase(), d.id);
        });

        const batch = writeBatch(db);
        let batchItemCount = 0;

        for (const t of headsToSync) {
          const fullTitle = `${t.punjabiName} (${t.englishName})`;
          const existingDocId = existingByHeadId.get(t.code.toLowerCase()) || existingByHeadId.get(fullTitle.toLowerCase());

          if (existingDocId && syncOverwriteMode === 'skip_existing') {
            continue; // Skip existing
          }

          const targetDocId = existingDocId || uuidv4();
          const targetRef = doc(db, 'fiscal_budgets', targetDocId);

          const q1 = Math.round(t.standardAllocation * (t.quarterlyPercent[0] / 100));
          const q2 = Math.round(t.standardAllocation * (t.quarterlyPercent[1] / 100));
          const q3 = Math.round(t.standardAllocation * (t.quarterlyPercent[2] / 100));
          const q4 = Math.round(t.standardAllocation * (t.quarterlyPercent[3] / 100));

          batch.set(targetRef, {
            id: targetDocId,
            branchId: branch.id,
            fiscalYear: syncFiscalYear,
            budgetHeadId: t.code,
            budgetHeadName: fullTitle,
            allocatedAmount: t.standardAllocation,
            warningThresholdPercent: t.warningThresholdPercent,
            hardStop: t.hardStop,
            quarterlyLimits: { q1, q2, q3, q4 },
            notes: `[Auto-Synced from Central Directorate] ${t.notes} - Category: ${t.category} (${t.tier || 'SGPC Norm'})`,
            updatedAt: new Date().toISOString(),
            updatedBy: currentUser?.uid || 'central-audit'
          }, { merge: true });

          batchItemCount++;
          totalSyncedCount++;
        }

        if (batchItemCount > 0) {
          await batch.commit();
          branchUpdatedCount++;
        }
      }

      toast({
        title: 'Auto-Sync Completed Successfully! 🚀',
        description: `Provisioned & synced ${totalSyncedCount} budget head allocations across ${branchUpdatedCount} branch(es) for FY ${syncFiscalYear}.`
      });

      setIsAutoSyncOpen(false);
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Auto-Sync Failed',
        description: err.message || 'An error occurred during branch budget synchronization.'
      });
    } finally {
      setIsSyncing(false);
    }
  };

  // Calculate actual expenditure for each budget head
  const budgetAnalytics = React.useMemo(() => {
    const list = (fiscalBudgets || []).filter(b => b.fiscalYear === selectedFiscalYear);

    return list.map(budget => {
      const matchingAdvances = (advances || []).filter(a =>
        (a.budgetHeadId && a.budgetHeadId === budget.id) ||
        (a.budget && a.budget.toLowerCase().includes(budget.budgetHeadName.toLowerCase().slice(0, 8)))
      );
      const advancesSum = matchingAdvances.reduce((sum, a) => sum + (Number(a.amount) || 0), 0);

      const matchingExpenses = (expenses || []).filter(e =>
        (e.description && e.description.toLowerCase().includes(budget.budgetHeadName.toLowerCase().slice(0, 8)))
      );
      const expensesSum = matchingExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

      const totalUtilized = advancesSum + expensesSum;
      const effectiveCap = budget.revisedAmount || budget.allocatedAmount;
      const remainingBalance = effectiveCap - totalUtilized;
      const percentageUsed = effectiveCap > 0 ? Math.round((totalUtilized / effectiveCap) * 100) : 0;
      const isOverThreshold = percentageUsed >= budget.warningThresholdPercent;
      const isOverBudget = percentageUsed > 100;

      return {
        ...budget,
        totalUtilized,
        effectiveCap,
        remainingBalance,
        percentageUsed,
        isOverThreshold,
        isOverBudget
      };
    });
  }, [fiscalBudgets, selectedFiscalYear, advances, expenses]);

  // Overall Statistics
  const totalAllocated = budgetAnalytics.reduce((sum, b) => sum + b.effectiveCap, 0);
  const totalUtilizedAll = budgetAnalytics.reduce((sum, b) => sum + b.totalUtilized, 0);
  const totalRemainingAll = totalAllocated - totalUtilizedAll;
  const overallBurnRate = totalAllocated > 0 ? Math.round((totalUtilizedAll / totalAllocated) * 100) : 0;
  const highRiskCount = budgetAnalytics.filter(b => b.isOverThreshold).length;

  // Filtered
  const filteredAnalytics = React.useMemo(() => {
    return budgetAnalytics.filter(b =>
      b.budgetHeadName.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [budgetAnalytics, searchQuery]);

  // Filtered Directory Predefined Heads
  const filteredDirectoryHeads = React.useMemo(() => {
    return allPredefinedHeads.filter(head => {
      const matchesSearch =
        directorySearch === '' ||
        head.code.toLowerCase().includes(directorySearch.toLowerCase()) ||
        head.punjabiName.toLowerCase().includes(directorySearch.toLowerCase()) ||
        head.englishName.toLowerCase().includes(directorySearch.toLowerCase()) ||
        head.category.toLowerCase().includes(directorySearch.toLowerCase());

      if (!matchesSearch) return false;

      if (directoryFilter === 'all') return true;
      if (directoryFilter === 'educational') return head.tier === 'Educational Institution';
      if (directoryFilter === 'gurdwara') return head.tier === 'Gurdwara & Shrine';
      if (directoryFilter === 'custom') return head.isCustom === true;
      if (directoryFilter === 'expense') return head.headType !== 'income';
      if (directoryFilter === 'income') return head.headType === 'income';

      return true;
    });
  }, [allPredefinedHeads, directoryFilter, directorySearch]);

  // Filtered Heads for Sync Modal
  const syncModalFilteredHeads = React.useMemo(() => {
    return allPredefinedHeads.filter(head => {
      if (syncFilterTier === 'all') return true;
      if (syncFilterTier === 'educational') return head.tier === 'Educational Institution';
      if (syncFilterTier === 'gurdwara') return head.tier === 'Gurdwara & Shrine';
      if (syncFilterTier === 'custom') return head.isCustom === true;
      if (syncFilterTier === 'expense') return head.headType !== 'income';
      if (syncFilterTier === 'income') return head.headType === 'income';
      return true;
    });
  }, [allPredefinedHeads, syncFilterTier]);

  // Selected Sync Heads Outlay Calculation
  const selectedSyncOutlay = React.useMemo(() => {
    return allPredefinedHeads
      .filter(h => selectedSyncCodes.has(h.code))
      .reduce((sum, h) => sum + h.standardAllocation, 0);
  }, [allPredefinedHeads, selectedSyncCodes]);

  // Handle Add Fiscal Budget
  const handleAddBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!headName || !allocatedAmount) {
      toast({ title: 'Validation Error', description: 'Budget head and allocated amount are required.', variant: 'destructive' });
      return;
    }

    try {
      await addFiscalBudget({
        fiscalYear: selectedFiscalYear,
        budgetHeadId: headName,
        budgetHeadName: headName,
        allocatedAmount: Number(allocatedAmount),
        warningThresholdPercent: Number(thresholdPercent) || 80,
        hardStop,
        quarterlyLimits: {
          q1: Number(q1Limit),
          q2: Number(q2Limit),
          q3: Number(q3Limit),
          q4: Number(q4Limit)
        },
        notes: budgetNotes || undefined
      });

      toast({ title: 'Budget Head Allocated', description: `Sanctioned ₹${allocatedAmount.toLocaleString()} for ${headName}.` });
      setIsAddBudgetOpen(false);
      setHeadName('');
      setSelectedPresetCode('');
      setBudgetNotes('');
      setAllocatedAmount(500000);
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    }
  };

  // Download Secure Variance Audit Report
  const handleDownloadVarianceReport = async () => {
    try {
      const doc = new jsPDF();

      doc.setFontSize(18);
      doc.setTextColor(30, 41, 59);
      doc.text('SGPC FISCAL BUDGET VS. ACTUALS AUDIT', 105, 25, { align: 'center' });

      doc.setFontSize(10);
      doc.setTextColor(100, 116, 139);
      doc.text(`Official Variance Statement • Fiscal Year ${selectedFiscalYear} • Anti-Counterfeit Stamped`, 105, 32, { align: 'center' });

      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.5);
      doc.line(20, 38, 190, 38);

      const summaryTable = [
        ['Fiscal Year Period', selectedFiscalYear],
        ['Total Sanctioned Outlay', `INR ${Number(totalAllocated || 0).toLocaleString()}`],
        ['Total Actual Expenditure & Advances', `INR ${Number(totalUtilizedAll || 0).toLocaleString()}`],
        ['Net Remaining Treasury Balance', `INR ${Number(totalRemainingAll || 0).toLocaleString()}`],
        ['Institutional Burn Rate', `${overallBurnRate}%`],
        ['Heads in Critical Threshold (>80%)', `${highRiskCount} heads`]
      ];

      (doc as any).autoTable({
        startY: 45,
        head: [['Financial Dimension', 'Audit Valuation']],
        body: summaryTable,
        theme: 'striped',
        headStyles: { fillColor: [30, 58, 138], textColor: 255 },
        styles: { fontSize: 9, cellPadding: 4 }
      });

      const headsTable = budgetAnalytics.map(b => [
        b.budgetHeadName,
        `INR ${Number(b.effectiveCap || 0).toLocaleString()}`,
        `INR ${Number(b.totalUtilized || 0).toLocaleString()}`,
        `INR ${Number(b.remainingBalance || 0).toLocaleString()}`,
        `${b.percentageUsed}%`,
        b.isOverBudget ? 'OVERRUN' : b.isOverThreshold ? 'WARNING' : 'HEALTHY'
      ]);

      (doc as any).autoTable({
        startY: (doc as any).lastAutoTable.finalY + 10,
        head: [['Department / Budget Head', 'Sanctioned', 'Expended', 'Balance', 'Burn %', 'Variance Status']],
        body: headsTable,
        theme: 'grid',
        headStyles: { fillColor: [51, 65, 85], textColor: 255 },
        styles: { fontSize: 8, cellPadding: 3 }
      });

      await generateSecurePdf(
        db,
        doc,
        `Fiscal Budget Audit Report - ${selectedFiscalYear}`,
        currentUser?.uid || 'system',
        currentBranchId || 'main',
        {
          creatorName: currentUserProfile?.displayName || currentUserProfile?.name || 'Budget Officer',
          creatorEmail: currentUserProfile?.email || currentUser?.email || undefined,
          creatorRole: currentUserProfile?.role || 'Admin',
          branchName: currentUserProfile?.branchName || currentBranchId || 'SGPC Central Accounts',
          approvalStatus: 'Admin Sanctioned',
          isApproved: true,
          approverName: currentUserProfile?.displayName || 'Finance Secretary',
          signatoryAuthority: 'SGPC Institutional Budget & Finance Directorate',
        }
      );

      doc.save(`SGPC_Budget_Audit_${selectedFiscalYear}.pdf`);
      toast({ title: 'Report Generated', description: 'Verifiable Budget Variance PDF downloaded.' });
    } catch (err: any) {
      toast({ title: 'Export Failed', description: err.message, variant: 'destructive' });
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-3xl font-bold tracking-tight text-brand-900 dark:text-brand-100">
              Institutional Budget & Variance Control
            </h2>
            <Badge variant="outline" className="bg-purple-50 text-purple-700 border-purple-200">
              Financial Control
            </Badge>
          </div>
          <p className="text-muted-foreground mt-1 text-sm sm:text-base">
            Establish fiscal budget allocations, auto-sync standard SGPC norms across branches, and prevent expenditure overruns.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Select value={selectedFiscalYear} onValueChange={setSelectedFiscalYear}>
            <SelectTrigger className="w-36 h-8 text-xs font-semibold">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="2025-2026">FY 2025-2026</SelectItem>
              <SelectItem value="2026-2027">FY 2026-2027</SelectItem>
              <SelectItem value="2027-2028">FY 2027-2028</SelectItem>
            </SelectContent>
          </Select>

          <Button variant="outline" className="gap-2 text-xs" onClick={handleDownloadVarianceReport}>
            <FileDown className="w-4 h-4" /> Variance Audit Slip
          </Button>

          {/* Auto-Sync unto Branch Budgets Button */}
          <Button
            variant="outline"
            className="gap-2 text-xs border-blue-300 bg-blue-50 hover:bg-blue-100 text-blue-900 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800 shadow-sm"
            onClick={() => {
              setSyncFiscalYear(selectedFiscalYear);
              setIsAutoSyncOpen(true);
            }}
          >
            <FolderSync className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            Auto-Sync to Branch Budgets
          </Button>

          {/* Quick Seed SGPC Norms to Current Branch */}
          <Button
            variant="outline"
            className="gap-2 text-xs border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800"
            onClick={handleSeedAllSgpcHeads}
            disabled={isSeeding}
          >
            {isSeeding ? <Loader2 className="w-4 h-4 animate-spin text-amber-600" /> : <Sparkles className="w-4 h-4 text-amber-600" />}
            {isSeeding ? 'Seeding SGPC Heads...' : `Auto-Seed SGPC Norms (${allPredefinedHeads.length} Heads)`}
          </Button>

          {/* Sanction Budget Head Dialog */}
          <Dialog open={isAddBudgetOpen} onOpenChange={setIsAddBudgetOpen}>
            <DialogTrigger asChild>
              <Button className="gap-2 bg-brand-600 hover:bg-brand-700 text-white text-xs">
                <Plus className="w-4 h-4" /> Sanction Budget Head
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Sanction Institutional Budget Head</DialogTitle>
                <DialogDescription>
                  Allocate fiscal cap and setup automated overrun warnings for FY {selectedFiscalYear}.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleAddBudget} className="space-y-4">
                <div className="space-y-1.5 p-3 rounded-lg border border-amber-200 bg-amber-50/70 dark:bg-amber-950/20 dark:border-amber-900/50">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-semibold text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                      Predefined SGPC Standard Budget Head
                    </Label>
                    <Badge variant="outline" className="text-[10px] bg-white/80 dark:bg-slate-900 border-amber-300 text-amber-800 dark:text-amber-300">
                      {allPredefinedHeads.length} Heads Available
                    </Badge>
                  </div>
                  <Select
                    value={selectedPresetCode}
                    onValueChange={(val) => {
                      const template = allPredefinedHeads.find(h => h.code === val);
                      if (template) {
                        applyPresetHead(template);
                      }
                    }}
                  >
                    <SelectTrigger className="h-9 text-xs bg-white dark:bg-slate-900 border-amber-200 dark:border-amber-800">
                      <SelectValue placeholder="Choose standard SGPC head (School, Langar, Bus Fleet, IT...)" />
                    </SelectTrigger>
                    <SelectContent className="max-h-72">
                      {allPredefinedHeads.map((head) => (
                        <SelectItem key={head.code} value={head.code} className="text-xs py-2">
                          <div className="flex flex-col text-left">
                            <span className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                              {head.tier === 'Educational Institution' ? (
                                <GraduationCap className="w-3.5 h-3.5 text-blue-600 inline" />
                              ) : head.tier === 'Gurdwara & Shrine' ? (
                                <Landmark className="w-3.5 h-3.5 text-amber-600 inline" />
                              ) : (
                                <Sparkles className="w-3.5 h-3.5 text-purple-600 inline" />
                              )}
                              {head.code}: {head.punjabiName}
                            </span>
                            <span className="text-[11px] text-muted-foreground">
                              {head.englishName} • Norm Outlay: ₹{(head.standardAllocation / 100000).toFixed(2)}L ({head.category})
                            </span>
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-[11px] text-amber-800 dark:text-amber-400">
                    Selecting an SGPC head auto-fills official Punjabi/English title, standard cap, warning threshold, hard stop rule, and Q1-Q4 phased limits.
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="headName">Budget Head / Department *</Label>
                  <Input
                    id="headName"
                    list="default-heads"
                    placeholder="e.g. Langar Rasad, School Transport, Teaching Salaries..."
                    value={headName}
                    onChange={(e) => setHeadName(e.target.value)}
                    required
                  />
                  <datalist id="default-heads">
                    {dynamicDefaultHeads.map((h, i) => (
                      <option key={i} value={h} />
                    ))}
                  </datalist>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="allocAmt">Allocated Fiscal Amount (₹) *</Label>
                    <Input
                      id="allocAmt"
                      type="number"
                      min={1000}
                      value={allocatedAmount}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setAllocatedAmount(val);
                        const quarter = Math.round(val / 4);
                        setQ1Limit(quarter);
                        setQ2Limit(quarter);
                        setQ3Limit(quarter);
                        setQ4Limit(quarter);
                      }}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="thresh">Warning Threshold (%)</Label>
                    <Input
                      id="thresh"
                      type="number"
                      min={50}
                      max={100}
                      value={thresholdPercent}
                      onChange={(e) => setThresholdPercent(Number(e.target.value))}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-900 rounded-lg border">
                  <div>
                    <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Enforce Hard Stop Cap
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      Automatically block new advance vouchers if budget reaches 100%
                    </div>
                  </div>
                  <Switch checked={hardStop} onCheckedChange={setHardStop} />
                </div>

                <div className="space-y-2">
                  <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Quarterly Expenditure Phasing (₹)
                  </Label>
                  <div className="grid grid-cols-4 gap-2">
                    <div>
                      <span className="text-[10px] text-muted-foreground">Q1 (Apr-Jun)</span>
                      <Input type="number" className="h-8 text-xs" value={q1Limit} onChange={(e) => setQ1Limit(Number(e.target.value))} />
                    </div>
                    <div>
                      <span className="text-[10px] text-muted-foreground">Q2 (Jul-Sep)</span>
                      <Input type="number" className="h-8 text-xs" value={q2Limit} onChange={(e) => setQ2Limit(Number(e.target.value))} />
                    </div>
                    <div>
                      <span className="text-[10px] text-muted-foreground">Q3 (Oct-Dec)</span>
                      <Input type="number" className="h-8 text-xs" value={q3Limit} onChange={(e) => setQ3Limit(Number(e.target.value))} />
                    </div>
                    <div>
                      <span className="text-[10px] text-muted-foreground">Q4 (Jan-Mar)</span>
                      <Input type="number" className="h-8 text-xs" value={q4Limit} onChange={(e) => setQ4Limit(Number(e.target.value))} />
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="notes">Notes / Resolution Reference</Label>
                  <Input
                    id="notes"
                    placeholder="Executive Committee Resolution #..."
                    value={budgetNotes}
                    onChange={(e) => setBudgetNotes(e.target.value)}
                  />
                </div>

                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setIsAddBudgetOpen(false)}>Cancel</Button>
                  <Button type="submit">Sanction Allocation</Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-brand-100 dark:border-brand-800 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Sanctioned Outlay</CardTitle>
            <PieChart className="w-5 h-5 text-brand-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">₹{totalAllocated.toLocaleString()}</div>
            <p className="text-xs text-muted-foreground mt-1">Total approved institutional budget</p>
          </CardContent>
        </Card>

        <Card className="border-brand-100 dark:border-brand-800 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Expended</CardTitle>
            <TrendingUp className="w-5 h-5 text-amber-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-amber-600">₹{totalUtilizedAll.toLocaleString()}</div>
            <p className="text-xs text-muted-foreground mt-1">{overallBurnRate}% overall treasury burn</p>
          </CardContent>
        </Card>

        <Card className="border-brand-100 dark:border-brand-800 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Treasury Balance</CardTitle>
            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-emerald-600">₹{totalRemainingAll.toLocaleString()}</div>
            <p className="text-xs text-muted-foreground mt-1">Available unallocated reserves</p>
          </CardContent>
        </Card>

        <Card className="border-brand-100 dark:border-brand-800 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Risk Thresholds</CardTitle>
            <ShieldAlert className="w-5 h-5 text-rose-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-rose-600">{highRiskCount} Heads</div>
            <p className="text-xs text-muted-foreground mt-1">Exceeding warning limit (&gt;80%)</p>
          </CardContent>
        </Card>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="bg-brand-50/60 dark:bg-brand-900/20 p-1 border border-brand-100/50">
          <TabsTrigger value="dashboard" className="gap-2">
            <PieChart className="w-4 h-4" /> Budget Head Utilization
          </TabsTrigger>
          <TabsTrigger value="table" className="gap-2">
            <Calendar className="w-4 h-4" /> Variance Table & Quarters
          </TabsTrigger>
          <TabsTrigger value="sgpc-norms" className="gap-2">
            <Sparkles className="w-4 h-4 text-amber-600" /> SGPC Standard Norms Directory ({allPredefinedHeads.length} Heads)
          </TabsTrigger>
        </TabsList>

        {/* Tab 1: Utilization Progress Bars */}
        <TabsContent value="dashboard" className="space-y-4">
          <div className="flex items-center justify-between bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search budget head..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 h-8 text-xs"
              />
            </div>
            <div className="text-xs text-muted-foreground hidden sm:block">
              Showing {filteredAnalytics.length} budget heads for {selectedFiscalYear}
            </div>
          </div>

          {filteredAnalytics.length === 0 ? (
            <Card className="border-dashed">
              <CardContent className="py-12 text-center text-muted-foreground">
                <PieChart className="w-12 h-12 mx-auto mb-3 opacity-20" />
                <p>No budget heads sanctioned for {selectedFiscalYear} yet.</p>
                <div className="flex items-center justify-center gap-3 mt-4 flex-wrap">
                  <Button
                    onClick={handleSeedAllSgpcHeads}
                    disabled={isSeeding}
                    className="gap-2 bg-amber-600 hover:bg-amber-700 text-white text-xs"
                  >
                    {isSeeding ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                    Auto-Seed SGPC Norms ({allPredefinedHeads.length} Heads)
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => {
                      setSyncFiscalYear(selectedFiscalYear);
                      setIsAutoSyncOpen(true);
                    }}
                    className="gap-2 text-xs border-blue-300 text-blue-900 dark:text-blue-300"
                  >
                    <FolderSync className="w-4 h-4 text-blue-600" />
                    Auto-Sync to Branch Budgets
                  </Button>
                  <Button variant="outline" onClick={() => setIsAddBudgetOpen(true)} className="text-xs">
                    Sanction Custom Head
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredAnalytics.map(b => {
                const progressColor = b.isOverBudget
                  ? 'bg-rose-600'
                  : b.isOverThreshold
                  ? 'bg-amber-500'
                  : 'bg-emerald-600';

                return (
                  <Card key={b.id} className="border border-slate-200 dark:border-slate-800 hover:shadow-md transition-all">
                    <CardHeader className="pb-2">
                      <div className="flex items-start justify-between">
                        <div>
                          <CardTitle className="text-base font-bold text-brand-900 dark:text-brand-100">
                            {b.budgetHeadName}
                          </CardTitle>
                          <CardDescription className="text-xs mt-0.5">
                            FY {b.fiscalYear} • Cap: ₹{b.effectiveCap.toLocaleString()}
                          </CardDescription>
                        </div>
                        <Badge
                          className={`${
                            b.isOverBudget
                              ? 'bg-rose-100 text-rose-800 border-rose-300'
                              : b.isOverThreshold
                              ? 'bg-amber-100 text-amber-800 border-amber-300'
                              : 'bg-emerald-100 text-emerald-800 border-emerald-300'
                          }`}
                        >
                          {b.percentageUsed}% Used
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-3 pt-1">
                      <div>
                        <div className="flex items-center justify-between text-xs mb-1.5 font-medium">
                          <span className="text-muted-foreground">Expended: ₹{b.totalUtilized.toLocaleString()}</span>
                          <span className={b.remainingBalance < 0 ? 'text-rose-600 font-bold' : 'text-emerald-700'}>
                            {b.remainingBalance < 0 ? `Deficit: ₹${Math.abs(b.remainingBalance).toLocaleString()}` : `Balance: ₹${b.remainingBalance.toLocaleString()}`}
                          </span>
                        </div>
                        <div className="w-full bg-slate-100 dark:bg-slate-800 h-2.5 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${progressColor}`}
                            style={{ width: `${Math.min(100, b.percentageUsed)}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-[11px] pt-2 border-t text-muted-foreground">
                        <span className="flex items-center gap-1">
                          {b.hardStop ? (
                            <span className="text-rose-600 font-semibold flex items-center gap-0.5">
                              <ShieldAlert className="w-3 h-3" /> Hard Stop Enabled
                            </span>
                          ) : (
                            <span>Soft Cap (Alert only)</span>
                          )}
                        </span>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-[10px] h-6 text-brand-700 hover:text-brand-800"
                          onClick={() => {
                            const newCap = prompt('Enter revised budget amount (₹):', String(b.effectiveCap));
                            if (newCap && !isNaN(Number(newCap))) {
                              updateFiscalBudget(b.id, { revisedAmount: Number(newCap) });
                              toast({ title: 'Budget Revised', description: `Updated cap to ₹${Number(newCap).toLocaleString()}` });
                            }
                          }}
                        >
                          Revise Cap
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* Tab 2: Full Variance Table */}
        <TabsContent value="table" className="space-y-4">
          <Card className="border-brand-100/60 dark:border-brand-800/60 shadow-md">
            <CardHeader className="bg-gradient-to-r from-brand-50/50 to-transparent dark:from-brand-900/20">
              <CardTitle>Detailed Variance Register</CardTitle>
              <CardDescription>Line-by-line financial audit comparing sanctioned grants against actual outlays.</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader className="bg-brand-50/30 dark:bg-brand-900/10">
                  <TableRow>
                    <TableHead>Budget Head</TableHead>
                    <TableHead className="text-right">Sanctioned</TableHead>
                    <TableHead className="text-right">Expended</TableHead>
                    <TableHead className="text-right">Remaining</TableHead>
                    <TableHead className="text-center">Burn %</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredAnalytics.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center py-12 text-muted-foreground">
                        No budget records found.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredAnalytics.map(b => (
                      <TableRow key={b.id}>
                        <TableCell className="font-semibold text-xs text-brand-950 dark:text-brand-100">
                          {b.budgetHeadName}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs">
                          ₹{b.effectiveCap.toLocaleString()}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs text-amber-700 dark:text-amber-400 font-semibold">
                          ₹{b.totalUtilized.toLocaleString()}
                        </TableCell>
                        <TableCell className={`text-right font-mono text-xs font-semibold ${b.remainingBalance < 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                          ₹{b.remainingBalance.toLocaleString()}
                        </TableCell>
                        <TableCell className="text-center font-mono text-xs font-bold">
                          {b.percentageUsed}%
                        </TableCell>
                        <TableCell>
                          <Badge
                            className={`text-[10px] ${
                              b.isOverBudget
                                ? 'bg-rose-100 text-rose-800'
                                : b.isOverThreshold
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {b.isOverBudget ? 'OVERRUN' : b.isOverThreshold ? 'THRESHOLD RISK' : 'ON TRACK'}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 3: SGPC Standard Norms Directory (with Add More & Auto-Sync) */}
        <TabsContent value="sgpc-norms" className="space-y-4">
          {/* Header Banner */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-gradient-to-r from-amber-50 via-orange-50 to-amber-100/60 dark:from-amber-950/40 dark:via-orange-950/30 dark:to-amber-900/30 p-5 rounded-2xl border border-amber-200/80 dark:border-amber-900/50 shadow-sm">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <Badge className="bg-amber-600 hover:bg-amber-700 text-white font-mono text-[10px]">
                  SGPC DIRECTORY
                </Badge>
                <Badge variant="outline" className="border-amber-300 text-amber-800 dark:text-amber-300 text-[10px]">
                  {allPredefinedHeads.length} Heads Registered
                </Badge>
              </div>
              <h3 className="text-lg font-bold text-amber-950 dark:text-amber-100 flex items-center gap-2">
                <Building2 className="w-5 h-5 text-amber-700" />
                SGPC Institutional Predefined Budget Heads & Accounting Norms
              </h3>
              <p className="text-xs text-amber-800/80 dark:text-amber-300/80 mt-1 max-w-3xl leading-relaxed">
                Official chart of accounts parsed from SGPC Budget Summary PDF & Report. Covers School Faculty Salaries, Bus Transport Fleet, IT & Smart Classrooms, CBSE Board Affiliation, Statutory Reserves, and Langar Seva norms.
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap shrink-0">
              <Button
                onClick={() => setIsAddPredefinedOpen(true)}
                className="gap-1.5 bg-brand-700 hover:bg-brand-800 text-white text-xs shadow-sm"
              >
                <Plus className="w-4 h-4" /> Add Predefined Head
              </Button>

              <Button
                onClick={() => {
                  setSyncFiscalYear(selectedFiscalYear);
                  setIsAutoSyncOpen(true);
                }}
                className="gap-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs shadow-sm"
              >
                <FolderSync className="w-4 h-4" /> Auto-Sync to Branch
              </Button>

              <Button
                onClick={handleSeedAllSgpcHeads}
                disabled={isSeeding}
                variant="outline"
                className="gap-1.5 border-amber-400 bg-white hover:bg-amber-50 text-amber-900 dark:bg-slate-900 dark:text-amber-300 text-xs shadow-sm"
              >
                {isSeeding ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4 text-amber-600" />}
                {isSeeding ? 'Seeding...' : `Seed All to FY ${selectedFiscalYear}`}
              </Button>
            </div>
          </div>

          {/* Filtering & Search Bar */}
          <div className="flex flex-col md:flex-row items-center justify-between gap-3 bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-1.5 flex-wrap w-full md:w-auto">
              <Button
                size="sm"
                variant={directoryFilter === 'all' ? 'default' : 'outline'}
                className="text-xs h-7 px-2.5"
                onClick={() => setDirectoryFilter('all')}
              >
                All Heads ({allPredefinedHeads.length})
              </Button>
              <Button
                size="sm"
                variant={directoryFilter === 'educational' ? 'default' : 'outline'}
                className="text-xs h-7 px-2.5 gap-1"
                onClick={() => setDirectoryFilter('educational')}
              >
                <GraduationCap className="w-3.5 h-3.5" /> Educational (32)
              </Button>
              <Button
                size="sm"
                variant={directoryFilter === 'gurdwara' ? 'default' : 'outline'}
                className="text-xs h-7 px-2.5 gap-1"
                onClick={() => setDirectoryFilter('gurdwara')}
              >
                <Landmark className="w-3.5 h-3.5" /> Gurdwara (14)
              </Button>
              <Button
                size="sm"
                variant={directoryFilter === 'expense' ? 'default' : 'outline'}
                className="text-xs h-7 px-2.5"
                onClick={() => setDirectoryFilter('expense')}
              >
                Expenses
              </Button>
              <Button
                size="sm"
                variant={directoryFilter === 'income' ? 'default' : 'outline'}
                className="text-xs h-7 px-2.5"
                onClick={() => setDirectoryFilter('income')}
              >
                Income
              </Button>
              {customHeads.length > 0 && (
                <Button
                  size="sm"
                  variant={directoryFilter === 'custom' ? 'default' : 'outline'}
                  className="text-xs h-7 px-2.5"
                  onClick={() => setDirectoryFilter('custom')}
                >
                  Custom ({customHeads.length})
                </Button>
              )}
            </div>

            <div className="relative w-full md:w-64">
              <Search className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Filter by Punjabi/English title or code..."
                value={directorySearch}
                onChange={(e) => setDirectorySearch(e.target.value)}
                className="pl-8 h-7 text-xs"
              />
            </div>
          </div>

          {/* Directory Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredDirectoryHeads.map((head) => {
              const alreadySanctioned = (fiscalBudgets || []).some(
                b => b.fiscalYear === selectedFiscalYear && (
                  b.budgetHeadName.toLowerCase().includes(head.punjabiName.toLowerCase()) ||
                  b.budgetHeadName.toLowerCase().includes(head.englishName.toLowerCase().slice(0, 15))
                )
              );

              return (
                <Card
                  key={head.code}
                  className={`border transition-all hover:shadow-md ${
                    head.tier === 'Educational Institution'
                      ? 'border-blue-200 dark:border-blue-900/60 hover:border-blue-400'
                      : head.tier === 'Gurdwara & Shrine'
                      ? 'border-amber-200 dark:border-amber-900/60 hover:border-amber-400'
                      : 'border-purple-200 dark:border-purple-900/60 hover:border-purple-400'
                  }`}
                >
                  <CardHeader className="pb-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <Badge variant="outline" className="text-[10px] font-mono border-slate-300">
                            {head.code}
                          </Badge>
                          <Badge
                            className={`text-[9px] h-4 px-1.5 ${
                              head.tier === 'Educational Institution'
                                ? 'bg-blue-100 text-blue-800 border-blue-200'
                                : head.tier === 'Gurdwara & Shrine'
                                ? 'bg-amber-100 text-amber-800 border-amber-200'
                                : 'bg-purple-100 text-purple-800 border-purple-200'
                            }`}
                          >
                            {head.tier || 'SGPC'}
                          </Badge>
                          {head.headType === 'income' ? (
                            <Badge className="bg-emerald-100 text-emerald-800 text-[9px] h-4 px-1.5">
                              Revenue Head
                            </Badge>
                          ) : head.hardStop ? (
                            <Badge variant="destructive" className="text-[9px] h-4 px-1.5">
                              Hard-Stop Cap
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-[9px] h-4 px-1.5 text-emerald-700 border-emerald-300">
                              Soft Cap
                            </Badge>
                          )}
                          {head.isCustom && (
                            <Badge className="bg-pink-100 text-pink-800 text-[9px] h-4 px-1.5">
                              Custom Head
                            </Badge>
                          )}
                        </div>
                        <CardTitle className="text-base font-bold text-slate-900 dark:text-slate-100 leading-snug">
                          {head.punjabiName}
                        </CardTitle>
                        <CardDescription className="text-xs text-muted-foreground line-clamp-2">
                          {head.englishName}
                        </CardDescription>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-sm font-bold text-brand-700 dark:text-brand-300 font-mono">
                          ₹{head.standardAllocation.toLocaleString()}
                        </div>
                        <div className="text-[10px] text-muted-foreground">Standard Norm</div>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3 pt-1 text-xs">
                    <div className="bg-slate-50 dark:bg-slate-900/60 p-2.5 rounded-lg border border-slate-100 dark:border-slate-800 space-y-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-muted-foreground">Category:</span>
                        <span className="font-semibold text-slate-800 dark:text-slate-200">{head.category}</span>
                      </div>
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-muted-foreground">Warning Limit:</span>
                        <span className="font-semibold text-slate-800 dark:text-slate-200">{head.warningThresholdPercent}%</span>
                      </div>
                      <div className="text-[11px] text-muted-foreground pt-1 border-t">
                        <span className="font-medium text-slate-700 dark:text-slate-300">Phasing:</span>{' '}
                        Q1 ({head.quarterlyPercent[0]}%) • Q2 ({head.quarterlyPercent[1]}%) • Q3 ({head.quarterlyPercent[2]}%) • Q4 ({head.quarterlyPercent[3]}%)
                      </div>
                      <div className="text-[10px] text-slate-600 dark:text-slate-400 italic pt-0.5 line-clamp-2">
                        {head.notes}
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      {alreadySanctioned ? (
                        <div className="flex items-center gap-1.5 text-[11px] text-emerald-600 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Sanctioned for {selectedFiscalYear}
                        </div>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-xs h-7 gap-1 border-brand-300 text-brand-900 hover:bg-brand-50 dark:text-brand-200"
                          onClick={() => {
                            applyPresetHead(head);
                            setIsAddBudgetOpen(true);
                          }}
                        >
                          <Plus className="w-3.5 h-3.5" /> Sanction Head
                        </Button>
                      )}

                      {head.isCustom && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-rose-600 hover:text-rose-700 hover:bg-rose-50 h-7 px-2"
                          onClick={() => handleDeleteCustomHead(head.code)}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </TabsContent>
      </Tabs>

      {/* ======================================================== */}
      {/* DIALOG: ADD MORE PREDEFINED BUDGET HEADS                  */}
      {/* ======================================================== */}
      <Dialog open={isAddPredefinedOpen} onOpenChange={setIsAddPredefinedOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Plus className="w-5 h-5 text-brand-600" />
              Add Predefined Budget Head Template
            </DialogTitle>
            <DialogDescription>
              Create a reusable SGPC standard budget head template. It will be available for quick seeding and branch auto-sync.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateCustomPredefinedHead} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="custCode">Head Code (Optional)</Label>
                <Input
                  id="custCode"
                  placeholder="e.g. SGPC-SCH-27"
                  value={newHeadCode}
                  onChange={(e) => setNewHeadCode(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="custTier">Operational Tier *</Label>
                <Select
                  value={newHeadTier}
                  onValueChange={(val: any) => setNewHeadTier(val)}
                >
                  <SelectTrigger id="custTier">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Educational Institution">Educational Institution (School/College)</SelectItem>
                    <SelectItem value="Gurdwara & Shrine">Gurdwara & Shrine Management</SelectItem>
                    <SelectItem value="Healthcare / Hospital">Healthcare / Medical Dispensary</SelectItem>
                    <SelectItem value="Custom">Custom Administrative Unit</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="custType">Head Classification *</Label>
                <Select
                  value={newHeadType}
                  onValueChange={(val: any) => setNewHeadType(val)}
                >
                  <SelectTrigger id="custType">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="expense">Expenditure Head</SelectItem>
                    <SelectItem value="income">Revenue / Receipts Head</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="custPunjabi">ਨਾਮ ਖਾਤਾ (Punjabi Official Title) *</Label>
              <Input
                id="custPunjabi"
                placeholder="e.g. ਸਮਾਰਟ ਸਾਇੰਸ ਲੈਬ ਸਮਾਨ ਜਾਂ ਵਿਸ਼ੇਸ਼ ਵਜ਼ੀਫ਼ਾ ਫੰਡ"
                value={newHeadPunjabi}
                onChange={(e) => setNewHeadPunjabi(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="custEnglish">English Standard Title *</Label>
              <Input
                id="custEnglish"
                placeholder="e.g. Science Laboratory Modernization & Robotics Kit"
                value={newHeadEnglish}
                onChange={(e) => setNewHeadEnglish(e.target.value)}
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="custCategory">Accounting Category *</Label>
                <Select
                  value={newHeadCategory}
                  onValueChange={setNewHeadCategory}
                >
                  <SelectTrigger id="custCategory">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="max-h-56">
                    {STANDARD_CATEGORIES.map(cat => (
                      <SelectItem key={cat} value={cat}>{cat}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="custAlloc">Standard Outlay Allocation (₹) *</Label>
                <Input
                  id="custAlloc"
                  type="number"
                  min={1000}
                  step={1000}
                  value={newHeadAllocation}
                  onChange={(e) => setNewHeadAllocation(Number(e.target.value))}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 items-center p-3 rounded-lg border bg-slate-50 dark:bg-slate-900">
              <div className="space-y-1">
                <Label htmlFor="custThresh">Warning Threshold (%)</Label>
                <Input
                  id="custThresh"
                  type="number"
                  min={50}
                  max={100}
                  value={newHeadThreshold}
                  onChange={(e) => setNewHeadThreshold(Number(e.target.value))}
                />
              </div>

              <div className="flex items-center justify-between pt-4">
                <div>
                  <div className="text-xs font-semibold">Enforce Hard Stop</div>
                  <div className="text-[10px] text-muted-foreground">Block vouchers at 100%</div>
                </div>
                <Switch checked={newHeadHardStop} onCheckedChange={setNewHeadHardStop} />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Quarterly Disbursement Phasing (%)
                </Label>
                <span className={`text-xs font-semibold ${Number(newHeadQ1) + Number(newHeadQ2) + Number(newHeadQ3) + Number(newHeadQ4) === 100 ? 'text-emerald-600' : 'text-rose-600'}`}>
                  Sum: {Number(newHeadQ1) + Number(newHeadQ2) + Number(newHeadQ3) + Number(newHeadQ4)}% / 100%
                </span>
              </div>
              <div className="grid grid-cols-4 gap-2">
                <div>
                  <span className="text-[10px] text-muted-foreground">Q1 (%)</span>
                  <Input type="number" min={0} max={100} className="h-8 text-xs" value={newHeadQ1} onChange={(e) => setNewHeadQ1(Number(e.target.value))} />
                </div>
                <div>
                  <span className="text-[10px] text-muted-foreground">Q2 (%)</span>
                  <Input type="number" min={0} max={100} className="h-8 text-xs" value={newHeadQ2} onChange={(e) => setNewHeadQ2(Number(e.target.value))} />
                </div>
                <div>
                  <span className="text-[10px] text-muted-foreground">Q3 (%)</span>
                  <Input type="number" min={0} max={100} className="h-8 text-xs" value={newHeadQ3} onChange={(e) => setNewHeadQ3(Number(e.target.value))} />
                </div>
                <div>
                  <span className="text-[10px] text-muted-foreground">Q4 (%)</span>
                  <Input type="number" min={0} max={100} className="h-8 text-xs" value={newHeadQ4} onChange={(e) => setNewHeadQ4(Number(e.target.value))} />
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="custNotes">Audit Guidelines / Regulatory Directives</Label>
              <Input
                id="custNotes"
                placeholder="e.g. Resolution under SGPC Education Trust directive #..."
                value={newHeadNotes}
                onChange={(e) => setNewHeadNotes(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsAddPredefinedOpen(false)}>Cancel</Button>
              <Button type="submit" className="bg-brand-600 hover:bg-brand-700 text-white">Save Predefined Head</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ======================================================== */}
      {/* DIALOG: AUTO-SYNC UNTO BRANCH BUDGETS                    */}
      {/* ======================================================== */}
      <Dialog open={isAutoSyncOpen} onOpenChange={setIsAutoSyncOpen}>
        <DialogContent className="max-w-3xl max-h-[92vh] overflow-y-auto">
          <DialogHeader>
            <div className="flex items-center gap-2">
              <div className="p-2 bg-blue-100 dark:bg-blue-950/60 rounded-xl text-blue-700 dark:text-blue-300">
                <FolderSync className="w-5 h-5" />
              </div>
              <div>
                <DialogTitle>Auto-Sync Predefined Budgets to Branch Accounts</DialogTitle>
                <DialogDescription>
                  Broadcast official SGPC sanctioned budget allocations from the central directory directly into branch fiscal budgets.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="space-y-5 py-2">
            {/* Target Branch and Fiscal Year Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold flex items-center gap-1.5">
                  <Building2 className="w-4 h-4 text-blue-600" />
                  Target SGPC Branch *
                </Label>
                <Select value={syncTargetBranchId} onValueChange={setSyncTargetBranchId}>
                  <SelectTrigger className="text-xs h-9 bg-white dark:bg-slate-950">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="max-h-60">
                    <SelectItem value="ALL_BRANCHES" className="font-semibold text-blue-700 dark:text-blue-300">
                      🌐 All Registered SGPC Branches (Broadcast Sync)
                    </SelectItem>
                    {availableBranches.map(b => (
                      <SelectItem key={b.id} value={b.id} className="text-xs">
                        {b.name} ({b.type})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-[10px] text-muted-foreground">
                  {syncTargetBranchId === 'ALL_BRANCHES'
                    ? `Syncs to all ${availableBranches.length > 0 ? availableBranches.length : 1} branch profiles in LedgerLink.`
                    : 'Syncs exclusively to the selected branch profile.'}
                </p>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-amber-600" />
                  Target Fiscal Year *
                </Label>
                <Select value={syncFiscalYear} onValueChange={setSyncFiscalYear}>
                  <SelectTrigger className="text-xs h-9 bg-white dark:bg-slate-950">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="2025-2026">FY 2025-2026</SelectItem>
                    <SelectItem value="2026-2027">FY 2026-2027 (Official)</SelectItem>
                    <SelectItem value="2027-2028">FY 2027-2028</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-[10px] text-muted-foreground">
                  Creates or updates fiscal budget lines specifically for this financial period.
                </p>
              </div>
            </div>

            {/* Overwrite Conflict Handling */}
            <div className="flex items-center justify-between p-3 rounded-lg border bg-blue-50/50 dark:bg-blue-950/20 border-blue-200 dark:border-blue-900/60 text-xs">
              <div>
                <span className="font-semibold text-blue-950 dark:text-blue-200">Conflict / Overwrite Policy:</span>
                <span className="text-muted-foreground ml-1.5">
                  {syncOverwriteMode === 'skip_existing'
                    ? 'Safe Mode (Skips heads already sanctioned in the branch to preserve custom revisions)'
                    : 'Force Sync (Updates existing head allocations to match standard SGPC norms)'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  type="button"
                  variant={syncOverwriteMode === 'skip_existing' ? 'default' : 'outline'}
                  className="h-7 text-[10px]"
                  onClick={() => setSyncOverwriteMode('skip_existing')}
                >
                  Skip Existing
                </Button>
                <Button
                  size="sm"
                  type="button"
                  variant={syncOverwriteMode === 'overwrite_existing' ? 'default' : 'outline'}
                  className="h-7 text-[10px]"
                  onClick={() => setSyncOverwriteMode('overwrite_existing')}
                >
                  Overwrite
                </Button>
              </div>
            </div>

            {/* Predefined Heads Selection Table */}
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <Label className="text-xs font-semibold">Select Budget Heads to Auto-Sync</Label>
                  <div className="text-[11px] text-muted-foreground">
                    Selected: <strong className="text-brand-900 dark:text-brand-100">{selectedSyncCodes.size}</strong> heads • Total Outlay: <strong className="text-emerald-700">₹{selectedSyncOutlay.toLocaleString()}</strong>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs"
                    onClick={() => {
                      const all = new Set(allPredefinedHeads.map(h => h.code));
                      setSelectedSyncCodes(all);
                    }}
                  >
                    Select All ({allPredefinedHeads.length})
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs"
                    onClick={() => {
                      const edu = new Set(allPredefinedHeads.filter(h => h.tier === 'Educational Institution').map(h => h.code));
                      setSelectedSyncCodes(edu);
                    }}
                  >
                    Educational Only (32)
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 text-xs text-muted-foreground"
                    onClick={() => setSelectedSyncCodes(new Set())}
                  >
                    Clear All
                  </Button>
                </div>
              </div>

              {/* Tier Filters for list */}
              <div className="flex items-center gap-1.5 flex-wrap">
                <Button
                  size="sm"
                  variant={syncFilterTier === 'all' ? 'secondary' : 'ghost'}
                  className="h-6 text-[10px] px-2"
                  onClick={() => setSyncFilterTier('all')}
                >
                  All ({allPredefinedHeads.length})
                </Button>
                <Button
                  size="sm"
                  variant={syncFilterTier === 'educational' ? 'secondary' : 'ghost'}
                  className="h-6 text-[10px] px-2"
                  onClick={() => setSyncFilterTier('educational')}
                >
                  Educational (32)
                </Button>
                <Button
                  size="sm"
                  variant={syncFilterTier === 'gurdwara' ? 'secondary' : 'ghost'}
                  className="h-6 text-[10px] px-2"
                  onClick={() => setSyncFilterTier('gurdwara')}
                >
                  Gurdwara (14)
                </Button>
                <Button
                  size="sm"
                  variant={syncFilterTier === 'expense' ? 'secondary' : 'ghost'}
                  className="h-6 text-[10px] px-2"
                  onClick={() => setSyncFilterTier('expense')}
                >
                  Expenses
                </Button>
                <Button
                  size="sm"
                  variant={syncFilterTier === 'income' ? 'secondary' : 'ghost'}
                  className="h-6 text-[10px] px-2"
                  onClick={() => setSyncFilterTier('income')}
                >
                  Income
                </Button>
              </div>

              {/* Scrollable list of selectable heads */}
              <div className="max-h-72 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
                {syncModalFilteredHeads.map(head => {
                  const isChecked = selectedSyncCodes.has(head.code);

                  return (
                    <div
                      key={head.code}
                      onClick={() => {
                        setSelectedSyncCodes(prev => {
                          const next = new Set(prev);
                          if (next.has(head.code)) {
                            next.delete(head.code);
                          } else {
                            next.add(head.code);
                          }
                          return next;
                        });
                      }}
                      className={`flex items-center justify-between p-2.5 px-3 cursor-pointer text-xs transition-colors hover:bg-slate-50 dark:hover:bg-slate-900 ${
                        isChecked ? 'bg-blue-50/40 dark:bg-blue-950/20' : ''
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <div className={`w-4 h-4 rounded flex items-center justify-center border transition-colors ${
                          isChecked ? 'bg-brand-600 border-brand-600 text-white' : 'border-slate-300 dark:border-slate-700'
                        }`}>
                          {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                        </div>
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                            <span className="font-mono text-[11px] text-muted-foreground">[{head.code}]</span>
                            {head.punjabiName}
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            {head.englishName} • {head.category}
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="font-mono font-bold text-slate-800 dark:text-slate-200">
                          ₹{head.standardAllocation.toLocaleString()}
                        </div>
                        <Badge variant="outline" className="text-[9px] h-4 px-1 border-slate-300">
                          {head.tier}
                        </Badge>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="outline" onClick={() => setIsAutoSyncOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleExecuteAutoSync}
              disabled={isSyncing || selectedSyncCodes.size === 0}
              className="gap-2 bg-blue-600 hover:bg-blue-700 text-white"
            >
              {isSyncing ? <Loader2 className="w-4 h-4 animate-spin" /> : <FolderSync className="w-4 h-4" />}
              {isSyncing
                ? 'Syncing unto Branch Budgets...'
                : `Execute Sync (${selectedSyncCodes.size} Heads to ${syncTargetBranchId === 'ALL_BRANCHES' ? 'All Branches' : 'Selected Branch'})`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
