'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { firestore } from '@/firebase/firebase';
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
  Building2
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import 'jspdf-autotable';
import { generateSecurePdf } from '@/lib/secure-export';
import { useToast } from '@/hooks/use-toast';
import { FiscalBudget } from '@/lib/types';

export interface SgpcBudgetHeadTemplate {
  code: string;
  punjabiName: string;
  englishName: string;
  category: string;
  standardAllocation: number;
  warningThresholdPercent: number;
  hardStop: boolean;
  quarterlyPercent: [number, number, number, number]; // Q1, Q2, Q3, Q4 %
  notes: string;
}

export const SGPC_PREDEFINED_BUDGET_HEADS: SgpcBudgetHeadTemplate[] = [
  {
    code: 'SGPC-BUD-01',
    punjabiName: 'ਗੁਰੂ ਕਾ ਲੰਗਰ ਰਸਦ ਅਤੇ ਦੁੱਧ',
    englishName: 'Guru Ka Langar Provisions, Flour, Rice, Pulses & Dairy',
    category: 'Langar & Provisions',
    standardAllocation: 2500000,
    warningThresholdPercent: 85,
    hardStop: false,
    quarterlyPercent: [25, 25, 25, 25],
    notes: 'SGPC Standard Langar Seva Allocation (Uninterrupted Supply Maryada)'
  },
  {
    code: 'SGPC-BUD-02',
    punjabiName: 'ਇਮਾਰਤ ਉਸਾਰੀ, ਨਵੀਨੀਕਰਨ ਅਤੇ ਮੁਰੰਮਤ',
    englishName: 'Building Construction, Civil Works, Renovation & Maintenance',
    category: 'Infrastructure & Civil Works',
    standardAllocation: 2000000,
    warningThresholdPercent: 80,
    hardStop: true,
    quarterlyPercent: [20, 40, 30, 10],
    notes: 'Approved under SGPC Engineering Wing MB Measurement Verification'
  },
  {
    code: 'SGPC-BUD-03',
    punjabiName: 'ਸਟਾਫ਼ ਤਨਖਾਹਾਂ, ਭੱਤੇ ਤੇ ਈ.ਪੀ.ਐਫ.',
    englishName: 'Staff Salaries, Allowances, Gratuity & EPF Welfare',
    category: 'Establishment & Payroll',
    standardAllocation: 4000000,
    warningThresholdPercent: 90,
    hardStop: false,
    quarterlyPercent: [25, 25, 25, 25],
    notes: 'Permanent & Contractual Staff Remuneration as per SGPC Pay Scale'
  },
  {
    code: 'SGPC-BUD-04',
    punjabiName: 'ਧਰਮ ਪ੍ਰਚਾਰ, ਕੀਰਤਨ ਪ੍ਰੋਗਰਾਮ ਤੇ ਧਾਰਮਿਕ ਸਾਹਿਤ',
    englishName: 'Dharmic Parchar, Missionary Missions, Kirtan & Gurbani Literature',
    category: 'Dharam Parchar & Mission',
    standardAllocation: 1000000,
    warningThresholdPercent: 80,
    hardStop: true,
    quarterlyPercent: [20, 20, 30, 30],
    notes: 'Dharam Parchar Committee Annual Mission Strategy Allocation'
  },
  {
    code: 'SGPC-BUD-05',
    punjabiName: 'ਵਿਦਿਅਕ ਅਦਾਰੇ, ਸਕੂਲ ਤੇ ਵਜ਼ੀਫ਼ੇ',
    englishName: 'Educational Institutions, Schools, Colleges & Student Scholarships',
    category: 'Education & Academics',
    standardAllocation: 1500000,
    warningThresholdPercent: 80,
    hardStop: true,
    quarterlyPercent: [35, 25, 20, 20],
    notes: 'Directorate of Education SGPC Institutional Student Support'
  },
  {
    code: 'SGPC-BUD-06',
    punjabiName: 'ਮੁਫ਼ਤ ਦਵਾਈਆਂ ਤੇ ਸਿਹਤ ਸੰਭਾਲ ਸੇਵਾ',
    englishName: 'Free Medical Dispensary, Healthcare Camp & Patient Relief',
    category: 'Healthcare & Medical Seva',
    standardAllocation: 800000,
    warningThresholdPercent: 85,
    hardStop: false,
    quarterlyPercent: [25, 25, 25, 25],
    notes: 'Charitable Healthcare & Emergency Patient Medicine Stock'
  },
  {
    code: 'SGPC-BUD-07',
    punjabiName: 'ਬਿਜਲੀ, ਸੋਲਰ ਪਲਾਂਟ, ਪਾਣੀ ਤੇ ਜਨਰੇਟਰ',
    englishName: 'Electricity Bills, Solar Energy, Water Filtration & Generator Fuel',
    category: 'Utilities & Energy',
    standardAllocation: 1200000,
    warningThresholdPercent: 85,
    hardStop: false,
    quarterlyPercent: [30, 35, 20, 15],
    notes: 'Uninterrupted Power, Solar Inverter & Clean Water Supply Outlay'
  },
  {
    code: 'SGPC-BUD-08',
    punjabiName: 'ਵਾਹਨ, ਬੱਸਾਂ, ਡੀਜ਼ਲ ਤੇ ਟਰਾਂਸਪੋਰਟੇਸ਼ਨ',
    englishName: 'Vehicles, Institutional Buses, Diesel & Maintenance',
    category: 'Logistics & Fleet',
    standardAllocation: 700000,
    warningThresholdPercent: 80,
    hardStop: true,
    quarterlyPercent: [25, 25, 25, 25],
    notes: 'Log-book Mandated Transportation & Vehicle Fleet Operation'
  },
  {
    code: 'SGPC-BUD-09',
    punjabiName: 'ਸਟੇਸ਼ਨਰੀ, ਪ੍ਰਿੰਟਿੰਗ ਤੇ ਕੰਪਿਊਟਰ ਆਈ.ਟੀ.',
    englishName: 'Office Stationery, Official Registers, Printing & IT Software',
    category: 'Administration & IT',
    standardAllocation: 400000,
    warningThresholdPercent: 75,
    hardStop: true,
    quarterlyPercent: [30, 20, 25, 25],
    notes: 'Office Stationery, Ledger Link IT Hosting & Register Printing'
  },
  {
    code: 'SGPC-BUD-10',
    punjabiName: 'ਸੁਰੱਖਿਆ, ਸੀ.ਸੀ.ਟੀ.ਵੀ. ਨਿਗਰਾਨੀ ਤੇ ਅੱਗ ਬੁਝਾਊ',
    englishName: 'Security Guard Force, CCTV Surveillance & Fire Safety Equipment',
    category: 'Security & Safety',
    standardAllocation: 600000,
    warningThresholdPercent: 80,
    hardStop: false,
    quarterlyPercent: [25, 25, 25, 25],
    notes: 'Round-the-Clock Gurdwara Security & Surveillance Infrastructure'
  },
  {
    code: 'SGPC-BUD-11',
    punjabiName: 'ਗੋਲਕ ਗਿਣਤੀ ਪ੍ਰਬੰਧ, ਬੈਂਕ ਚਾਰਜਿਜ਼ ਤੇ ਬੀਮਾ',
    englishName: 'Golak Counting Equipment, Cash Transit Insurance & Bank Charges',
    category: 'Treasury & Finance',
    standardAllocation: 350000,
    warningThresholdPercent: 80,
    hardStop: false,
    quarterlyPercent: [25, 25, 25, 25],
    notes: 'Coin Sorting Machines, Transit Cash Insurance & Bank Reconciliation'
  },
  {
    code: 'SGPC-BUD-12',
    punjabiName: 'ਸਰਾਂ, ਮਹਿਮਾਨ ਨਿਵਾਜ਼ੀ ਤੇ ਬਿਸਤਰੇ ਸਫ਼ਾਈ',
    englishName: 'Sarai Accommodations, Bedding Laundry & Guest Hospitality',
    category: 'Sarai & Hospitality',
    standardAllocation: 900000,
    warningThresholdPercent: 80,
    hardStop: true,
    quarterlyPercent: [25, 30, 25, 20],
    notes: 'Pilgrim Boarding, Room Sanitation, Bedding Laundering & Upkeep'
  },
  {
    code: 'SGPC-BUD-13',
    punjabiName: 'ਇਤਿਹਾਸਕ ਗੁਰਪੁਰਬ ਸਮਾਗਮ ਤੇ ਨਗਰ ਕੀਰਤਨ',
    englishName: 'Centenary Gurpurabs, Nagar Kirtan Stage, Sound & Religious Events',
    category: 'Centenaries & Events',
    standardAllocation: 1500000,
    warningThresholdPercent: 80,
    hardStop: true,
    quarterlyPercent: [15, 20, 35, 30],
    notes: 'Annual Gurpurab Procession, Sound & Stage Lighting Sanction'
  },
  {
    code: 'SGPC-BUD-14',
    punjabiName: 'ਕੁਦਰਤੀ ਆਫ਼ਤਾਂ ਤੇ ਲੋੜਵੰਦ ਰਾਹਤ ਫੰਡ',
    englishName: 'Natural Calamity Seva, Disaster Relief & Humanitarian Welfare',
    category: 'Disaster & Welfare Relief',
    standardAllocation: 500000,
    warningThresholdPercent: 80,
    hardStop: false,
    quarterlyPercent: [25, 25, 25, 25],
    notes: 'Emergency Relief Reserve under SGPC Executive Committee Sanction'
  }
];

export const defaultHeads = SGPC_PREDEFINED_BUDGET_HEADS.map(
  h => `${h.punjabiName} (${h.englishName})`
);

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
  } = useData();

  const db = firestore;
  const { toast } = useToast();

  const [activeTab, setActiveTab] = React.useState('dashboard');
  const [selectedFiscalYear, setSelectedFiscalYear] = React.useState('2026-2027');
  const [searchQuery, setSearchQuery] = React.useState('');
  const [isSeeding, setIsSeeding] = React.useState(false);

  // Dialog State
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

  const handleSeedAllSgpcHeads = async () => {
    setIsSeeding(true);
    try {
      const existingHeadNames = (fiscalBudgets || [])
        .filter(b => b.fiscalYear === selectedFiscalYear)
        .map(b => b.budgetHeadName.toLowerCase());

      let createdCount = 0;
      for (const t of SGPC_PREDEFINED_BUDGET_HEADS) {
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
            notes: `[${t.code}] ${t.notes} - Category: ${t.category}`,
          });
          createdCount++;
        }
      }

      toast({
        title: 'SGPC Standard Budgets Seeded! 🏛️',
        description: `Successfully provisioned ${createdCount} predefined SGPC budget heads with standard allocations and quarterly phasing for FY ${selectedFiscalYear}.`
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

  // Calculate actual expenditure for each budget head
  const budgetAnalytics = React.useMemo(() => {
    const list = (fiscalBudgets || []).filter(b => b.fiscalYear === selectedFiscalYear);

    return list.map(budget => {
      // Sum utilized amount from advances and expenses matching this head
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

      // Stamp with QR code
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
            Establish fiscal budget allocations, monitor real-time department burn rates, and prevent expenditure overruns.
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

          <Button
            variant="outline"
            className="gap-2 text-xs border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800"
            onClick={handleSeedAllSgpcHeads}
            disabled={isSeeding}
          >
            {isSeeding ? <Loader2 className="w-4 h-4 animate-spin text-amber-600" /> : <Sparkles className="w-4 h-4 text-amber-600" />}
            {isSeeding ? 'Seeding SGPC Heads...' : 'Auto-Seed SGPC Norms (14 Heads)'}
          </Button>

          <Dialog open={isAddBudgetOpen} onOpenChange={setIsAddBudgetOpen}>
            <DialogTrigger asChild>
              <Button className="gap-2 bg-brand-600 hover:bg-brand-700 text-white text-xs">
                <Plus className="w-4 h-4" /> Sanction Budget Head
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-xl">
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
                      SGPC Standard Norms
                    </Badge>
                  </div>
                  <Select
                    value={selectedPresetCode}
                    onValueChange={(val) => {
                      const template = SGPC_PREDEFINED_BUDGET_HEADS.find(h => h.code === val);
                      if (template) {
                        applyPresetHead(template);
                      }
                    }}
                  >
                    <SelectTrigger className="h-9 text-xs bg-white dark:bg-slate-900 border-amber-200 dark:border-amber-800">
                      <SelectValue placeholder="Choose standard SGPC institutional head (Langar, Kar Seva, Dharam Parchar...)" />
                    </SelectTrigger>
                    <SelectContent className="max-h-72">
                      {SGPC_PREDEFINED_BUDGET_HEADS.map((head) => (
                        <SelectItem key={head.code} value={head.code} className="text-xs py-2">
                          <div className="flex flex-col text-left">
                            <span className="font-semibold text-slate-900 dark:text-slate-100">
                              {head.code}: {head.punjabiName}
                            </span>
                            <span className="text-[11px] text-muted-foreground">
                              {head.englishName} • Standard Outlay: ₹{(head.standardAllocation / 100000).toFixed(1)}L ({head.category})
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
                    placeholder="e.g. Langar Rasad, Building Seva..."
                    value={headName}
                    onChange={(e) => setHeadName(e.target.value)}
                    required
                  />
                  <datalist id="default-heads">
                    {defaultHeads.map((h, i) => (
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
            <Sparkles className="w-4 h-4 text-amber-600" /> SGPC Standard Norms Directory (14 Heads)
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
                <div className="flex items-center justify-center gap-3 mt-4">
                  <Button
                    onClick={handleSeedAllSgpcHeads}
                    disabled={isSeeding}
                    className="gap-2 bg-amber-600 hover:bg-amber-700 text-white text-xs"
                  >
                    {isSeeding ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                    Auto-Seed SGPC Norms (14 Heads)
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

        {/* Tab 3: SGPC Standard Norms Directory */}
        <TabsContent value="sgpc-norms" className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-gradient-to-r from-amber-50 to-orange-50 dark:from-amber-950/30 dark:to-orange-950/20 p-4 rounded-xl border border-amber-200/80 dark:border-amber-900/50">
            <div>
              <h3 className="text-base font-bold text-amber-950 dark:text-amber-100 flex items-center gap-2">
                <Building2 className="w-5 h-5 text-amber-700" />
                SGPC Institutional Predefined Budget Heads & Accounting Norms
              </h3>
              <p className="text-xs text-amber-800/80 dark:text-amber-300/80 mt-1 max-w-2xl">
                Standard institutional chart of accounts standardized by SGPC audit directives. Includes statutory reserve heads, Kar Seva capital provisions, Langar allocations, and quarterly disbursement formulas.
              </p>
            </div>
            <Button
              onClick={handleSeedAllSgpcHeads}
              disabled={isSeeding}
              className="gap-2 bg-amber-600 hover:bg-amber-700 text-white text-xs shrink-0 shadow-sm"
            >
              {isSeeding ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              {isSeeding ? 'Seeding Heads...' : `Seed All 14 Heads to FY ${selectedFiscalYear}`}
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {SGPC_PREDEFINED_BUDGET_HEADS.map((head) => {
              const alreadySanctioned = (fiscalBudgets || []).some(
                b => b.fiscalYear === selectedFiscalYear && (
                  b.budgetHeadName.toLowerCase().includes(head.punjabiName.toLowerCase()) ||
                  b.budgetHeadName.toLowerCase().includes(head.englishName.toLowerCase().slice(0, 15))
                )
              );

              return (
                <Card key={head.code} className="border border-slate-200 dark:border-slate-800 hover:border-amber-300 dark:hover:border-amber-700 transition-all">
                  <CardHeader className="pb-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <Badge variant="outline" className="text-[10px] font-mono border-amber-300 text-amber-800 dark:text-amber-300">
                            {head.code}
                          </Badge>
                          <Badge variant="secondary" className="text-[10px]">
                            {head.category}
                          </Badge>
                          {head.hardStop ? (
                            <Badge variant="destructive" className="text-[9px] h-4 px-1.5">
                              Hard-Stop Cap
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-[9px] h-4 px-1.5 text-emerald-700 border-emerald-300">
                              Soft Cap
                            </Badge>
                          )}
                        </div>
                        <CardTitle className="text-base font-bold text-slate-900 dark:text-slate-100">
                          {head.punjabiName}
                        </CardTitle>
                        <CardDescription className="text-xs text-muted-foreground mt-0.5">
                          {head.englishName}
                        </CardDescription>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-sm font-bold text-amber-700 dark:text-amber-400">
                          ₹{head.standardAllocation.toLocaleString()}
                        </div>
                        <div className="text-[10px] text-muted-foreground">Standard Norm</div>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3 pt-1 text-xs">
                    <div className="bg-slate-50 dark:bg-slate-900/60 p-2.5 rounded-lg border border-slate-100 dark:border-slate-800 space-y-2">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-muted-foreground">Warning Threshold:</span>
                        <span className="font-semibold text-slate-800 dark:text-slate-200">{head.warningThresholdPercent}%</span>
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        <span className="font-medium text-slate-700 dark:text-slate-300">Quarterly Limits:</span>{' '}
                        Q1 ({head.quarterlyPercent[0]}% - ₹{Math.round(head.standardAllocation * (head.quarterlyPercent[0] / 100)).toLocaleString()}) •{' '}
                        Q2 ({head.quarterlyPercent[1]}% - ₹{Math.round(head.standardAllocation * (head.quarterlyPercent[1] / 100)).toLocaleString()}) •{' '}
                        Q3 ({head.quarterlyPercent[2]}% - ₹{Math.round(head.standardAllocation * (head.quarterlyPercent[2] / 100)).toLocaleString()}) •{' '}
                        Q4 ({head.quarterlyPercent[3]}% - ₹{Math.round(head.standardAllocation * (head.quarterlyPercent[3] / 100)).toLocaleString()})
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-400 italic">
                        Guideline: {head.notes}
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      {alreadySanctioned ? (
                        <div className="flex items-center gap-1.5 text-[11px] text-emerald-600 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Already Sanctioned for FY {selectedFiscalYear}
                        </div>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-xs h-7 gap-1 border-amber-300 text-amber-900 hover:bg-amber-50 dark:text-amber-300 dark:hover:bg-amber-950/40"
                          onClick={() => {
                            applyPresetHead(head);
                            setIsAddBudgetOpen(true);
                          }}
                        >
                          <Plus className="w-3.5 h-3.5" /> Sanction This Head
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
    </div>
  );
}
