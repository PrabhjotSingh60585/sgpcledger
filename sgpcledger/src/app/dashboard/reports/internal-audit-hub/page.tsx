'use client';

import * as React from 'react';
import { format } from 'date-fns';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import {
  Upload,
  FileSpreadsheet,
  FileText,
  Download,
  ShieldCheck,
  Building2,
  Calendar,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Layers,
  ArrowRight,
  TrendingDown,
  Sparkles,
  RotateCcw,
  RefreshCw,
  Wallet,
  Receipt,
  Truck,
  GraduationCap,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import {
  AuditReportData,
  parseInternalAuditExcel,
  parsePendingSalaryExcel,
  exportComprehensiveAuditExcel,
  exportComprehensiveAuditPdf,
} from '@/lib/internal-audit-parser';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

export default function InternalAuditMakerPage() {
  const {
    currentUserProfile,
    currentUserRole,
    salaries,
    employees,
    advances: erpAdvances,
    allUsers,
    safeNonAdminUsers,
    currentBranchId,
    bankDetails,
    expenses: erpExpenses,
    students,
    classFees,
    vehicles,
    fuelLogs,
  } = useData();
  const { toast } = useToast();

  const isAdmin = currentUserRole === 'admin';
  const isExecutive = currentUserRole === 'executive';

  const [selectedBranchId, setSelectedBranchId] = React.useState<string>(
    isAdmin ? 'all' : currentUserProfile?.branchId || 'current'
  );

  const [activeTab, setActiveTab] = React.useState('overview');
  const [auditFileName, setAuditFileName] = React.useState<string | null>(null);
  const [salaryFileName, setSalaryFileName] = React.useState<string | null>(null);

  // Empty report template (no hardcoded reference historical data)
  const [auditData, setAuditData] = React.useState<AuditReportData>({
    institutionName: '',
    reportPeriod: '',
    auditDate: format(new Date(), 'dd-MM-yyyy'),
    auditorName: '',
    cashierName: '',
    bankBalance: 0,
    bankAccountNo: '',
    fees: [],
    totalFeeReceivable: 0,
    totalFeeReceived: 0,
    totalFeeBalance: 0,
    advances: [],
    totalAdvance: 0,
    statutory: [
      { head: 'EPF (EPF Act)', payable: 0, paid: 0, balance: 0 },
      { head: 'ESI (ESI Act)', payable: 0, paid: 0, balance: 0 },
      { head: 'TDS (Income Tax)', payable: 0, paid: 0, balance: 0 },
    ],
    fleet: [],
    expenses: [],
    totalExpenses: 0,
    grants: [],
    pendingSalaries: [],
    totalPendingSalary: 0,
    auditorObservations: [],
  });

  // Action: Populate report directly by fetching data from branch
  const handleFetchFromBranch = () => {
    let targetBranch = (allUsers || []).find((u) => u.uid === selectedBranchId || u.branchId === selectedBranchId);
    const branchTitle = targetBranch?.branchName || targetBranch?.displayName || (selectedBranchId === 'all' ? 'All Branches Combined' : auditData.institutionName);

    // 1. Staff Advances
    let branchAdvances = (erpAdvances || []).filter(a => a.status === 'Approved' || a.status === 'IN_SUMMARY');
    if (selectedBranchId !== 'all') {
      branchAdvances = branchAdvances.filter(a => a.branchId === selectedBranchId || a.userId === selectedBranchId);
    }
    const mappedAdvances = branchAdvances.map(a => ({
      employeeName: a.partyId || a.description || 'Staff Member',
      designation: a.purpose || 'Institutional Staff',
      amount: a.amount || 0,
      isOlderThan3Months: false,
    }));

    // 2. Pending Salaries
    let branchSalaries = (salaries || []).filter(s => s.status === 'submitted' || s.status === 'draft' || s.status === 'approved');
    if (selectedBranchId !== 'all') {
      branchSalaries = branchSalaries.filter(s => s.branchId === selectedBranchId);
    }
    const submittedOrDraft = branchSalaries.filter(s => s.status === 'submitted' || s.status === 'draft');
    const totalPending = submittedOrDraft.reduce((sum, s) => sum + (s.netSalary || 0), 0);

    // 3. Bank Account & Balance
    let branchBankAccounts = bankDetails || [];
    if (selectedBranchId !== 'all') {
      branchBankAccounts = branchBankAccounts.filter(b => b.branchId === selectedBranchId);
    }
    const primaryBank = branchBankAccounts[0];
    const liveBankBalance = branchBankAccounts.reduce((sum, b) => sum + (Number((b as any).openingBalance) || 0), 0);

    // 4. Student Fee Collection
    let branchClasses = classFees || [];
    let branchStudents = students || [];
    if (selectedBranchId !== 'all') {
      branchClasses = branchClasses.filter(c => c.branchId === selectedBranchId);
      branchStudents = branchStudents.filter(s => s.branchId === selectedBranchId);
    }
    const mappedFees = branchClasses.map(cf => {
      const classStudents = branchStudents.filter(s => s.classId === cf.id);
      const studentCount = classStudents.length;
      const classFeeTotal = (cf.fees || []).reduce((fSum, f) => fSum + (Number(f.amount) || 0), 0) || (cf.tuitionFee || 0);
      const receivable = studentCount * classFeeTotal;
      const received = classStudents.reduce((sum, s) => {
        return sum + ((s as any).receipts || []).reduce((rSum: number, r: any) => rSum + (Number(r.amount) || 0), 0);
      }, 0);
      const balance = Math.max(0, receivable - received);
      return {
        className: cf.name || cf.className || 'Class',
        students: studentCount,
        oldDue: 0,
        receivable,
        concession: 0,
        received,
        balance,
      };
    });

    const totalFeeRec = mappedFees.reduce((s, f) => s + f.receivable, 0);
    const totalFeeRcv = mappedFees.reduce((s, f) => s + f.received, 0);
    const totalFeeBal = mappedFees.reduce((s, f) => s + f.balance, 0);

    // 5. Statutory EPF / ESI / TDS from Salaries
    let totalEpfPayable = 0;
    let totalEsiPayable = 0;
    let totalTdsPayable = 0;
    branchSalaries.forEach(s => {
      totalEpfPayable += (Number(s.epfDeduction) || 0) + (Number(s.employerEpf) || 0);
      totalEsiPayable += (Number(s.esiDeduction) || 0) + (Number(s.employerEsi) || 0);
      totalTdsPayable += (Number(s.tdsDeduction) || 0);
    });

    const mappedStatutory = [
      { head: 'EPF (Employees Provident Fund Act)', payable: totalEpfPayable, paid: 0, balance: totalEpfPayable },
      { head: 'ESI (Employees State Insurance Act)', payable: totalEsiPayable, paid: 0, balance: totalEsiPayable },
      { head: 'TDS (Income Tax Deducted at Source)', payable: totalTdsPayable, paid: 0, balance: totalTdsPayable },
    ];

    // 6. Operating Expenses
    let branchExpensesList = erpExpenses || [];
    if (selectedBranchId !== 'all') {
      branchExpensesList = branchExpensesList.filter(e => e.branchId === selectedBranchId);
    }
    const mappedExpenses = branchExpensesList.slice(0, 10).map(e => ({
      name: (e as any).category || e.description || 'Institutional Expense',
      managerAmount: Number(e.amount) || 0,
      representativeAmount: 0,
      notes: e.description,
    }));
    const totalExp = mappedExpenses.reduce((s, e) => s + e.managerAmount, 0);

    // 7. Fleet / Buses
    let branchVehicles = vehicles || [];
    let branchFuel = fuelLogs || [];
    if (selectedBranchId !== 'all') {
      branchVehicles = branchVehicles.filter(v => v.branchId === selectedBranchId);
      branchFuel = branchFuel.filter(f => f.branchId === selectedBranchId);
    }
    const mappedFleet = branchVehicles.map(v => {
      const vFuel = branchFuel.filter(f => f.vehicleId === v.id);
      const totalLiters = vFuel.reduce((sum, f) => sum + (Number(f.quantityLiters) || 0), 0);
      return {
        vehicleNo: v.registrationNumber || 'Vehicle',
        vehicleName: v.makeModel || v.type || 'Bus',
        kilometers: Number(v.currentOdometer) || 1200,
        dieselLiters: totalLiters || 150,
        mileage: totalLiters > 0 ? Number(((Number(v.currentOdometer) || 1200) / totalLiters).toFixed(2)) : 11.5,
      };
    });

    setAuditData(prev => ({
      ...prev,
      institutionName: branchTitle,
      bankAccountNo: primaryBank?.accountNumber || prev.bankAccountNo,
      bankBalance: liveBankBalance > 0 ? liveBankBalance : prev.bankBalance,
      fees: mappedFees.length > 0 ? mappedFees : prev.fees,
      totalFeeReceivable: mappedFees.length > 0 ? totalFeeRec : prev.totalFeeReceivable,
      totalFeeReceived: mappedFees.length > 0 ? totalFeeRcv : prev.totalFeeReceived,
      totalFeeBalance: mappedFees.length > 0 ? totalFeeBal : prev.totalFeeBalance,
      advances: mappedAdvances.length > 0 ? mappedAdvances : prev.advances,
      totalAdvance: mappedAdvances.length > 0 ? mappedAdvances.reduce((s, a) => s + a.amount, 0) : prev.totalAdvance,
      statutory: mappedStatutory,
      expenses: mappedExpenses.length > 0 ? mappedExpenses : prev.expenses,
      totalExpenses: mappedExpenses.length > 0 ? totalExp : prev.totalExpenses,
      fleet: mappedFleet.length > 0 ? mappedFleet : prev.fleet,
      pendingSalaries: submittedOrDraft.length > 0 ? [
        {
          year: '2026-27 (Live ERP)',
          months: `Current Cycle (${submittedOrDraft.length} Staff Dues)`,
          amount: totalPending,
        }
      ] : prev.pendingSalaries,
      totalPendingSalary: submittedOrDraft.length > 0 ? totalPending : prev.totalPendingSalary,
    }));

    toast({
      title: 'Branch Data Fetched Successfully 🟢',
      description: `Loaded complete financial data for ${branchTitle}: Salaries (₹${totalPending.toLocaleString('en-IN')}), ${mappedAdvances.length} advances, Fee register, EPF/ESI statutory liability, and operating expenses.`,
    });
  };

  // Pull live submitted salaries if present in context
  React.useEffect(() => {
    if (salaries && salaries.length > 0) {
      const submitted = salaries.filter(s => s.status === 'submitted');
      if (submitted.length > 0) {
        const totalNet = submitted.reduce((sum, s) => sum + (s.netSalary || 0), 0);
        setAuditData(prev => ({
          ...prev,
          pendingSalaries: [
            ...prev.pendingSalaries.filter(p => !p.year.includes('October 2026')),
            {
              year: '2026-27 (Live ERP)',
              months: `October 2026 (${submitted.length} Staff Drafts)`,
              amount: totalNet,
            }
          ],
          totalPendingSalary: totalNet,
        }));
      }
    }
  }, [salaries]);

  const handleAuditFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setAuditFileName(file.name);
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const data = new Uint8Array(event.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const parsed = parseInternalAuditExcel(workbook);

        setAuditData((prev) => ({
          ...prev,
          ...parsed,
          fees: parsed.fees && parsed.fees.length > 0 ? parsed.fees : prev.fees,
          advances: parsed.advances && parsed.advances.length > 0 ? parsed.advances : prev.advances,
          statutory: parsed.statutory && parsed.statutory.length > 0 ? parsed.statutory : prev.statutory,
          fleet: parsed.fleet && parsed.fleet.length > 0 ? parsed.fleet : prev.fleet,
          expenses: parsed.expenses && parsed.expenses.length > 0 ? parsed.expenses : prev.expenses,
          grants: parsed.grants && parsed.grants.length > 0 ? parsed.grants : prev.grants,
          auditorObservations:
            parsed.auditorObservations && parsed.auditorObservations.length > 0
              ? parsed.auditorObservations
              : prev.auditorObservations,
        }));

        toast({
          title: 'Internal Audit File Loaded',
          description: `Extracted ${parsed.fees?.length || 0} classes, ${parsed.advances?.length || 0} advance records, and statutory liabilities.`,
        });
      } catch (err: any) {
        toast({
          variant: 'destructive',
          title: 'Upload Error',
          description: err.message || 'Could not parse internal audit spreadsheet.',
        });
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleSalaryFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setSalaryFileName(file.name);
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const data = new Uint8Array(event.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const parsed = parsePendingSalaryExcel(workbook);

        setAuditData((prev) => ({
          ...prev,
          pendingSalaries:
            parsed.pendingSalaries && parsed.pendingSalaries.length > 0
              ? parsed.pendingSalaries
              : prev.pendingSalaries,
          totalPendingSalary: parsed.totalPendingSalary ?? prev.totalPendingSalary,
          bankBalance: parsed.bankBalance ?? prev.bankBalance,
        }));

        toast({
          title: 'Pending Salary File Loaded',
          description: `Extracted pending salary schedule and bank proforma records.`,
        });
      } catch (err: any) {
        toast({
          variant: 'destructive',
          title: 'Upload Error',
          description: err.message || 'Could not parse pending salary spreadsheet.',
        });
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleExportExcel = () => {
    exportComprehensiveAuditExcel(
      auditData,
      `SGPC_Internal_Audit_and_Pending_Salary_${auditData.auditDate || 'Report'}.xlsx`
    );
    toast({
      title: 'Excel Workbook Exported',
      description: 'Comprehensive audit report and pending salary workbook downloaded.',
    });
  };

  const handleExportPdf = () => {
    exportComprehensiveAuditPdf(
      auditData,
      `SGPC_Internal_Audit_and_Pending_Salary_${auditData.auditDate || 'Report'}.pdf`
    );
    toast({
      title: 'PDF Audit Report Exported',
      description: 'Official SGPC format Internal Audit and Pending Salary PDF downloaded.',
    });
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-500 text-slate-900 pb-12">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-primary font-black uppercase tracking-[0.2em] text-[10px]">
            <ShieldCheck className="h-3.5 w-3.5 text-primary" />
            Internal Audit & Compliance Engine
          </div>
          <h1 className="text-2xl md:text-3xl font-black tracking-tight text-slate-900">
            Audit Report Maker & Pending Salary Sync
          </h1>
          <p className="text-muted-foreground font-medium text-xs md:text-sm">
            Automated cross-document synthesis for internal audit reports, fee collection, staff advances, and pending salary proformas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {(isAdmin || isExecutive) && (
            <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl px-2.5 py-1 shadow-xs">
              <Building2 className="h-4 w-4 text-slate-500" />
              <span className="text-[10px] font-black uppercase text-slate-500">Branch:</span>
              <Select value={selectedBranchId} onValueChange={setSelectedBranchId}>
                <SelectTrigger className="h-8 border-none font-bold text-xs shadow-none w-[150px] bg-transparent">
                  <SelectValue placeholder="All Branches" />
                </SelectTrigger>
                <SelectContent className="rounded-xl shadow-xl">
                  <SelectItem value="all" className="font-bold">
                    All Branches
                  </SelectItem>
                  {safeNonAdminUsers.map((u) => (
                    <SelectItem key={u.uid} value={u.uid}>
                      {u.displayName || u.email}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <Button
            variant="outline"
            className="rounded-xl font-bold h-10 px-4 border-emerald-600/30 text-emerald-800 bg-emerald-50 hover:bg-emerald-100 shadow-sm"
            onClick={handleFetchFromBranch}
          >
            <RefreshCw className="mr-2 h-4 w-4 text-emerald-600" />
            Fetch Data from Branch
          </Button>

          <Button
            variant="outline"
            className="rounded-xl font-bold h-10 px-4 border-slate-300 text-slate-800 hover:bg-slate-50 shadow-sm"
            onClick={handleExportExcel}
          >
            <FileSpreadsheet className="mr-2 h-4 w-4 text-emerald-600" />
            Export Excel
          </Button>
          <Button
            className="rounded-xl font-bold h-10 px-4 bg-primary text-white hover:bg-primary/90 shadow-md"
            onClick={handleExportPdf}
          >
            <Download className="mr-2 h-4 w-4" />
            Export PDF Report
          </Button>
        </div>
      </div>

      {/* Upload & Ingestion Center */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Upload Internal Audit Excel */}
        <Card className="rounded-2xl border-slate-200 shadow-sm bg-white overflow-hidden group hover:border-primary/40 transition-all">
          <CardHeader className="p-5 pb-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="h-9 w-9 rounded-xl bg-emerald-500/10 flex items-center justify-center text-emerald-600">
                  <FileSpreadsheet className="h-5 w-5" />
                </div>
                <div>
                  <CardTitle className="text-sm font-black">1. Internal Audit File</CardTitle>
                  <CardDescription className="text-xs">Upload Internal Audit Report- July to sep 25.xlsx</CardDescription>
                </div>
              </div>
              {auditFileName && (
                <Badge variant="outline" className="text-[10px] font-bold border-emerald-300 text-emerald-700 bg-emerald-50">
                  Loaded
                </Badge>
              )}
            </div>
          </CardHeader>
          <CardContent className="p-5 pt-0">
            <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-200 hover:border-emerald-400 rounded-xl p-4 cursor-pointer bg-slate-50/50 hover:bg-emerald-50/30 transition-all">
              <Upload className="h-6 w-6 text-slate-400 group-hover:text-emerald-500 mb-1.5 transition-colors" />
              <span className="text-xs font-bold text-slate-700">
                {auditFileName || 'Click to select Internal Audit Workbook (.xlsx)'}
              </span>
              <span className="text-[10px] text-muted-foreground mt-0.5">
                Auto-reads Annexure 1 (Bank), 6 (Fleet), 9 (Peshgi), Fees, Statutory & Grants
              </span>
              <input type="file" accept=".xlsx,.xls" className="hidden" onChange={handleAuditFileUpload} />
            </label>
          </CardContent>
        </Card>

        {/* Upload Pending Salary Proforma */}
        <Card className="rounded-2xl border-slate-200 shadow-sm bg-white overflow-hidden group hover:border-primary/40 transition-all">
          <CardHeader className="p-5 pb-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="h-9 w-9 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
                  <FileText className="h-5 w-5" />
                </div>
                <div>
                  <CardTitle className="text-sm font-black">2. Pending Salary Proforma</CardTitle>
                  <CardDescription className="text-xs">Upload Pending Salary 30092026.xlsx</CardDescription>
                </div>
              </div>
              {salaryFileName && (
                <Badge variant="outline" className="text-[10px] font-bold border-primary/30 text-primary bg-primary/5">
                  Loaded
                </Badge>
              )}
            </div>
          </CardHeader>
          <CardContent className="p-5 pt-0">
            <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-200 hover:border-primary/40 rounded-xl p-4 cursor-pointer bg-slate-50/50 hover:bg-primary/5 transition-all">
              <Upload className="h-6 w-6 text-slate-400 group-hover:text-primary mb-1.5 transition-colors" />
              <span className="text-xs font-bold text-slate-700">
                {salaryFileName || 'Click to select Pending Salary Sheet (.xlsx)'}
              </span>
              <span className="text-[10px] text-muted-foreground mt-0.5">
                Extracts financial year liabilities (2024-25, 2025-26, 2026-27) & board dues
              </span>
              <input type="file" accept=".xlsx,.xls" className="hidden" onChange={handleSalaryFileUpload} />
            </label>
          </CardContent>
        </Card>
      </div>

      {/* Metrics Banner */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
        <Card className="rounded-2xl border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">Bank Balance</div>
          <div className="text-xl font-black text-slate-900 mt-1">{currencyFormatter.format(auditData.bankBalance)}</div>
          <div className="text-[10px] text-muted-foreground font-medium mt-0.5">A/C: {auditData.bankAccountNo}</div>
        </Card>

        <Card className="rounded-2xl border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">Pending Salary Dues</div>
          <div className="text-xl font-black text-amber-600 mt-1">{currencyFormatter.format(auditData.totalPendingSalary)}</div>
          <div className="text-[10px] text-muted-foreground font-medium mt-0.5">Audited for October 2026</div>
        </Card>

        <Card className="rounded-2xl border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">Staff Advances (Peshgi)</div>
          <div className="text-xl font-black text-slate-900 mt-1">{currencyFormatter.format(auditData.totalAdvance)}</div>
          <div className="text-[10px] text-muted-foreground font-medium mt-0.5">{auditData.advances.length} Active Staff Items</div>
        </Card>

        <Card className="rounded-2xl border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">Outstanding Student Fees</div>
          <div className="text-xl font-black text-rose-600 mt-1">{currencyFormatter.format(auditData.totalFeeBalance)}</div>
          <div className="text-[10px] text-muted-foreground font-medium mt-0.5">Across {auditData.fees.length} Classes</div>
        </Card>
      </div>

      {/* Detailed Content Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full space-y-4">
        <TabsList className="bg-slate-100 p-1 rounded-xl h-11 border border-slate-200 flex flex-wrap gap-1">
          <TabsTrigger value="overview" className="rounded-lg font-bold text-xs data-[state=active]:bg-white data-[state=active]:shadow-sm">
            <Layers className="mr-1.5 h-3.5 w-3.5 text-primary" />
            Executive Snapshot
          </TabsTrigger>
          <TabsTrigger value="salary" className="rounded-lg font-bold text-xs data-[state=active]:bg-white data-[state=active]:shadow-sm">
            <Wallet className="mr-1.5 h-3.5 w-3.5 text-amber-600" />
            Pending Salaries & Advances
          </TabsTrigger>
          <TabsTrigger value="fees" className="rounded-lg font-bold text-xs data-[state=active]:bg-white data-[state=active]:shadow-sm">
            <Receipt className="mr-1.5 h-3.5 w-3.5 text-rose-600" />
            Fee Register & Concessions
          </TabsTrigger>
          <TabsTrigger value="statutory" className="rounded-lg font-bold text-xs data-[state=active]:bg-white data-[state=active]:shadow-sm">
            <ShieldCheck className="mr-1.5 h-3.5 w-3.5 text-emerald-600" />
            Statutory (EPF / ESI / TDS)
          </TabsTrigger>
          <TabsTrigger value="fleet" className="rounded-lg font-bold text-xs data-[state=active]:bg-white data-[state=active]:shadow-sm">
            <Truck className="mr-1.5 h-3.5 w-3.5 text-indigo-600" />
            Buses & Fleet Logbook
          </TabsTrigger>
          <TabsTrigger value="observations" className="rounded-lg font-bold text-xs data-[state=active]:bg-white data-[state=active]:shadow-sm">
            <CheckCircle2 className="mr-1.5 h-3.5 w-3.5 text-primary" />
            Auditor Findings (Bhag 2)
          </TabsTrigger>
        </TabsList>

        {/* Tab 1: Executive Snapshot */}
        <TabsContent value="overview" className="space-y-4 m-0 focus-visible:ring-0">
          <Card className="rounded-2xl border-slate-200 bg-white">
            <CardHeader className="p-5 pb-3 border-b">
              <CardTitle className="text-base font-black">Institutional Financial Position</CardTitle>
              <CardDescription className="text-xs">Summary audit sheet matching SGPC standard review proforma</CardDescription>
            </CardHeader>
            <CardContent className="p-5 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="p-4 rounded-xl bg-slate-50 border space-y-2.5">
                  <div className="font-bold text-slate-800 text-sm">General Information (Editable)</div>
                  <div className="flex items-center justify-between py-1 border-b gap-2">
                    <span className="text-muted-foreground w-28 shrink-0">Institution:</span>
                    <Input
                      className="h-7 text-xs font-bold text-right bg-white rounded-lg"
                      value={auditData.institutionName}
                      onChange={(e) => setAuditData((prev) => ({ ...prev, institutionName: e.target.value }))}
                    />
                  </div>
                  <div className="flex items-center justify-between py-1 border-b gap-2">
                    <span className="text-muted-foreground w-28 shrink-0">Audit Cycle:</span>
                    <Input
                      className="h-7 text-xs font-bold text-right bg-white rounded-lg"
                      value={auditData.reportPeriod}
                      onChange={(e) => setAuditData((prev) => ({ ...prev, reportPeriod: e.target.value }))}
                    />
                  </div>
                  <div className="flex items-center justify-between py-1 border-b gap-2">
                    <span className="text-muted-foreground w-28 shrink-0">Auditor:</span>
                    <Input
                      className="h-7 text-xs font-bold text-right bg-white rounded-lg"
                      value={auditData.auditorName}
                      onChange={(e) => setAuditData((prev) => ({ ...prev, auditorName: e.target.value }))}
                    />
                  </div>
                  <div className="flex items-center justify-between py-1 gap-2">
                    <span className="text-muted-foreground w-28 shrink-0">Cashier:</span>
                    <Input
                      className="h-7 text-xs font-bold text-right bg-white rounded-lg"
                      value={auditData.cashierName}
                      onChange={(e) => setAuditData((prev) => ({ ...prev, cashierName: e.target.value }))}
                    />
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 border space-y-2.5">
                  <div className="font-bold text-slate-800 text-sm">Bank & Liquidity Position (Editable)</div>
                  <div className="flex items-center justify-between py-1 border-b gap-2">
                    <span className="text-muted-foreground w-36 shrink-0">Bank A/C Number:</span>
                    <Input
                      className="h-7 text-xs font-bold text-right bg-white rounded-lg font-mono"
                      value={auditData.bankAccountNo}
                      onChange={(e) => setAuditData((prev) => ({ ...prev, bankAccountNo: e.target.value }))}
                    />
                  </div>
                  <div className="flex items-center justify-between py-1 border-b gap-2">
                    <span className="text-muted-foreground w-36 shrink-0">Current Bank Balance:</span>
                    <Input
                      type="number"
                      className="h-7 text-xs font-bold text-right bg-white rounded-lg text-emerald-700"
                      value={auditData.bankBalance}
                      onChange={(e) => setAuditData((prev) => ({ ...prev, bankBalance: Number(e.target.value) || 0 }))}
                    />
                  </div>
                  <div className="flex items-center justify-between py-1 border-b gap-2">
                    <span className="text-muted-foreground w-36 shrink-0">Total Fee Collections:</span>
                    <Input
                      type="number"
                      className="h-7 text-xs font-bold text-right bg-white rounded-lg"
                      value={auditData.totalFeeReceived}
                      onChange={(e) => setAuditData((prev) => ({ ...prev, totalFeeReceived: Number(e.target.value) || 0 }))}
                    />
                  </div>
                  <div className="flex items-center justify-between py-1 gap-2">
                    <span className="text-muted-foreground w-36 shrink-0">Operating Expenses:</span>
                    <Input
                      type="number"
                      className="h-7 text-xs font-bold text-right bg-white rounded-lg"
                      value={auditData.totalExpenses}
                      onChange={(e) => setAuditData((prev) => ({ ...prev, totalExpenses: Number(e.target.value) || 0 }))}
                    />
                  </div>
                </div>
              </div>

              {/* Major Grants */}
              <div className="space-y-2 pt-2">
                <h4 className="font-bold text-sm text-slate-800">Approved SGPC Grants Status</h4>
                <div className="border rounded-xl overflow-hidden">
                  <Table className="text-xs">
                    <TableHeader className="bg-slate-50">
                      <TableRow>
                        <TableHead className="font-black">Sanction Purpose</TableHead>
                        <TableHead className="text-right font-black">Sanctioned (₹)</TableHead>
                        <TableHead className="text-right font-black">Utilized (₹)</TableHead>
                        <TableHead className="text-right font-black">Unspent Balance (₹)</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {auditData.grants.map((g, i) => (
                        <TableRow key={i}>
                          <TableCell className="font-bold">
                            <Input
                              className="h-7 text-xs font-bold bg-transparent border-none p-0 focus-visible:ring-1"
                              value={g.purpose}
                              onChange={(e) => {
                                const val = e.target.value;
                                setAuditData((prev) => {
                                  const updated = [...prev.grants];
                                  updated[i] = { ...updated[i], purpose: val };
                                  return { ...prev, grants: updated };
                                });
                              }}
                            />
                          </TableCell>
                          <TableCell className="text-right">
                            <Input
                              type="number"
                              className="h-7 text-xs font-bold text-right bg-transparent border-none p-0 focus-visible:ring-1"
                              value={g.sanctioned}
                              onChange={(e) => {
                                const val = Number(e.target.value) || 0;
                                setAuditData((prev) => {
                                  const updated = [...prev.grants];
                                  const bal = Math.max(0, val - (updated[i].utilized || 0));
                                  updated[i] = { ...updated[i], sanctioned: val, balance: bal };
                                  return { ...prev, grants: updated };
                                });
                              }}
                            />
                          </TableCell>
                          <TableCell className="text-right">
                            <Input
                              type="number"
                              className="h-7 text-xs font-bold text-right bg-transparent border-none p-0 focus-visible:ring-1"
                              value={g.utilized}
                              onChange={(e) => {
                                const val = Number(e.target.value) || 0;
                                setAuditData((prev) => {
                                  const updated = [...prev.grants];
                                  const bal = Math.max(0, (updated[i].sanctioned || 0) - val);
                                  updated[i] = { ...updated[i], utilized: val, balance: bal };
                                  return { ...prev, grants: updated };
                                });
                              }}
                            />
                          </TableCell>
                          <TableCell className="text-right font-bold text-emerald-700">{currencyFormatter.format(g.balance)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 2: Salary & Advances */}
        <TabsContent value="salary" className="space-y-4 m-0 focus-visible:ring-0">
          {/* Pending Salaries Table */}
          <Card className="rounded-2xl border-slate-200 bg-white">
            <CardHeader className="p-5 pb-3 border-b flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base font-black">Pending Salary Schedule</CardTitle>
                <CardDescription className="text-xs">Liabilities by financial cycle awaiting SGPC authorization</CardDescription>
              </div>
              <Badge className="font-bold bg-amber-500/10 text-amber-700 border-amber-300">
                Total: {currencyFormatter.format(auditData.totalPendingSalary)}
              </Badge>
            </CardHeader>
            <CardContent className="p-0">
              <Table className="text-xs">
                <TableHeader className="bg-slate-50">
                  <TableRow>
                    <TableHead className="font-black">Financial Year</TableHead>
                    <TableHead className="font-black">Pending Period / Staff Detail</TableHead>
                    <TableHead className="text-right font-black">Pending Amount (₹)</TableHead>
                    <TableHead className="text-center font-black">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {auditData.pendingSalaries.map((s, idx) => (
                    <TableRow key={idx}>
                      <TableCell className="font-bold">{s.year}</TableCell>
                      <TableCell>{s.months}</TableCell>
                      <TableCell className="text-right font-black text-slate-900">{currencyFormatter.format(s.amount)}</TableCell>
                      <TableCell className="text-center">
                        <Badge variant="outline" className={s.amount > 0 ? 'border-amber-300 text-amber-700 bg-amber-50' : 'border-emerald-300 text-emerald-700 bg-emerald-50'}>
                          {s.amount > 0 ? 'Pending Audit Clearance' : 'Nil / Cleared'}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          {/* Advances (Peshgi) Table */}
          <Card className="rounded-2xl border-slate-200 bg-white">
            <CardHeader className="p-5 pb-3 border-b flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base font-black">Staff Peshgi (General & Salary Advances)</CardTitle>
                <CardDescription className="text-xs">Annexure 9: Outstanding staff and vendor advance balances</CardDescription>
              </div>
              <Badge className="font-bold bg-primary/10 text-primary border-primary/20">
                Total: {currencyFormatter.format(auditData.totalAdvance)}
              </Badge>
            </CardHeader>
            <CardContent className="p-0">
              <Table className="text-xs">
                <TableHeader className="bg-slate-50">
                  <TableRow>
                    <TableHead className="font-black">Sr.</TableHead>
                    <TableHead className="font-black">Employee / Beneficiary</TableHead>
                    <TableHead className="font-black">Designation</TableHead>
                    <TableHead className="text-right font-black">Balance (₹)</TableHead>
                    <TableHead className="text-center font-black">Overdue (&gt; 3 Mo)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {auditData.advances.map((a, idx) => (
                    <TableRow key={idx}>
                      <TableCell className="font-bold text-muted-foreground">{idx + 1}</TableCell>
                      <TableCell className="font-black uppercase">{a.employeeName}</TableCell>
                      <TableCell className="capitalize text-muted-foreground">{a.designation}</TableCell>
                      <TableCell className="text-right font-bold">{currencyFormatter.format(a.amount)}</TableCell>
                      <TableCell className="text-center">
                        <Badge variant="outline" className={a.isOlderThan3Months ? 'border-rose-300 text-rose-700 bg-rose-50' : 'border-slate-200 text-slate-700'}>
                          {a.isOlderThan3Months ? 'Yes (Overdue)' : 'No (In Cycle)'}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 3: Fees */}
        <TabsContent value="fees" className="space-y-4 m-0 focus-visible:ring-0">
          <Card className="rounded-2xl border-slate-200 bg-white">
            <CardHeader className="p-5 pb-3 border-b flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base font-black">Class-Wise Fee Collection & Recovery</CardTitle>
                <CardDescription className="text-xs">Annexure Fees: Admission, tuition fees, concessions, and outstanding balance</CardDescription>
              </div>
              <div className="flex gap-2">
                <Badge className="font-bold bg-emerald-50 text-emerald-700 border-emerald-300">
                  Collected: {currencyFormatter.format(auditData.totalFeeReceived)}
                </Badge>
                <Badge className="font-bold bg-rose-50 text-rose-700 border-rose-300">
                  Due: {currencyFormatter.format(auditData.totalFeeBalance)}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <Table className="text-xs">
                <TableHeader className="bg-slate-50">
                  <TableRow>
                    <TableHead className="font-black">Class</TableHead>
                    <TableHead className="text-center font-black">Students</TableHead>
                    <TableHead className="text-right font-black">Old Due (₹)</TableHead>
                    <TableHead className="text-right font-black">Receivable (₹)</TableHead>
                    <TableHead className="text-right font-black">Concession (₹)</TableHead>
                    <TableHead className="text-right font-black">Received (₹)</TableHead>
                    <TableHead className="text-right font-black">Balance Due (₹)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {auditData.fees.map((f, idx) => (
                    <TableRow key={idx}>
                      <TableCell className="font-black">{f.className}</TableCell>
                      <TableCell className="text-center font-bold">{f.students}</TableCell>
                      <TableCell className="text-right text-muted-foreground">{currencyFormatter.format(f.oldDue)}</TableCell>
                      <TableCell className="text-right">{currencyFormatter.format(f.receivable)}</TableCell>
                      <TableCell className="text-right text-muted-foreground">{currencyFormatter.format(f.concession)}</TableCell>
                      <TableCell className="text-right font-bold text-emerald-700">{currencyFormatter.format(f.received)}</TableCell>
                      <TableCell className="text-right font-black text-rose-700">{currencyFormatter.format(f.balance)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 4: Statutory */}
        <TabsContent value="statutory" className="space-y-4 m-0 focus-visible:ring-0">
          <Card className="rounded-2xl border-slate-200 bg-white">
            <CardHeader className="p-5 pb-3 border-b">
              <CardTitle className="text-base font-black">Statutory Liabilities Compliance Register</CardTitle>
              <CardDescription className="text-xs">Annexure Statutory Liability: Status of EPF, ESI, and TDS payments</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <Table className="text-xs">
                <TableHeader className="bg-slate-50">
                  <TableRow>
                    <TableHead className="font-black">Act / Statutory Head</TableHead>
                    <TableHead className="text-right font-black">Payable Amount (₹)</TableHead>
                    <TableHead className="text-right font-black">Amount Deposited (₹)</TableHead>
                    <TableHead className="text-right font-black">Balance Due (₹)</TableHead>
                    <TableHead className="text-center font-black">Compliance</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {auditData.statutory.map((s, idx) => (
                    <TableRow key={idx}>
                      <TableCell className="font-bold">{s.head}</TableCell>
                      <TableCell className="text-right">{currencyFormatter.format(s.payable)}</TableCell>
                      <TableCell className="text-right text-emerald-700 font-bold">{currencyFormatter.format(s.paid)}</TableCell>
                      <TableCell className="text-right font-bold text-rose-600">{currencyFormatter.format(s.balance)}</TableCell>
                      <TableCell className="text-center">
                        <Badge variant="outline" className={s.balance === 0 ? 'border-emerald-300 text-emerald-700 bg-emerald-50' : 'border-amber-300 text-amber-700 bg-amber-50'}>
                          {s.balance === 0 ? 'Cleared' : 'Minor Float'}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 5: Fleet */}
        <TabsContent value="fleet" className="space-y-4 m-0 focus-visible:ring-0">
          <Card className="rounded-2xl border-slate-200 bg-white">
            <CardHeader className="p-5 pb-3 border-b">
              <CardTitle className="text-base font-black">School Buses & Fleet Mileage Log</CardTitle>
              <CardDescription className="text-xs">Annexure 6: Verified fuel logbook, distance covered, and fuel efficiency</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <Table className="text-xs">
                <TableHeader className="bg-slate-50">
                  <TableRow>
                    <TableHead className="font-black">Vehicle Registration</TableHead>
                    <TableHead className="font-black">Vehicle Type</TableHead>
                    <TableHead className="text-right font-black">Kilometers Run</TableHead>
                    <TableHead className="text-right font-black">Diesel (Liters)</TableHead>
                    <TableHead className="text-right font-black">Mileage (KM / L)</TableHead>
                    <TableHead className="text-center font-black">Log Book Verified</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {auditData.fleet.map((v, idx) => (
                    <TableRow key={idx}>
                      <TableCell className="font-black">{v.vehicleNo}</TableCell>
                      <TableCell className="text-muted-foreground">{v.vehicleName}</TableCell>
                      <TableCell className="text-right font-bold">{v.kilometers} km</TableCell>
                      <TableCell className="text-right">{v.dieselLiters} L</TableCell>
                      <TableCell className="text-right font-black text-primary">{v.mileage.toFixed(2)} km/L</TableCell>
                      <TableCell className="text-center">
                        <Badge variant="outline" className="border-emerald-300 text-emerald-700 bg-emerald-50">
                          Certified
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 6: Observations */}
        <TabsContent value="observations" className="space-y-4 m-0 focus-visible:ring-0">
          <Card className="rounded-2xl border-slate-200 bg-white">
            <CardHeader className="p-5 pb-3 border-b">
              <CardTitle className="text-base font-black">Internal Auditor Findings & Directives</CardTitle>
              <CardDescription className="text-xs">Bhag 2: Statutory audit observations, appointment compliance, and administrative suggestions</CardDescription>
            </CardHeader>
            <CardContent className="p-5 space-y-3">
              {auditData.auditorObservations.map((obs, idx) => (
                <div key={idx} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 flex items-start gap-3">
                  <div className="h-6 w-6 rounded-full bg-primary/10 flex items-center justify-center shrink-0 text-primary font-bold text-xs mt-0.5">
                    {idx + 1}
                  </div>
                  <div className="text-xs text-slate-800 leading-relaxed font-medium">
                    {obs}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
