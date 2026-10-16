'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/hooks/use-toast';
import {
  FileSpreadsheet,
  FileText,
  Download,
  Building2,
  Calendar,
  Layers,
  ArrowRight,
  Sparkles,
  RefreshCw,
  Wallet,
  Users,
  AlertCircle,
  CheckCircle2,
  Filter,
  Plus,
  Trash2,
  Send,
  ExternalLink,
} from 'lucide-react';
import { format } from 'date-fns';
import {
  generatePendingSalaryProformaExcel,
  generatePendingSalaryProformaPdf,
  type PendingSalaryEntry,
} from '@/lib/internal-audit-parser';

export default function PendingSalariesPage() {
  const {
    employees,
    salaries,
    allUsers,
    safeNonAdminUsers,
    currentUserProfile,
    currentUserRole,
    selectedUserIdForAdmin,
    setSelectedUserIdForAdmin,
    bankDetails,
    expenses: erpExpenses,
    students,
    classFees,
  } = useData();
  const { toast } = useToast();

  const isAdmin = currentUserRole === 'admin';
  const isExecutive = currentUserRole === 'executive';

  // Branch Selection:
  // "all" = All Branches, or specific branchId
  const [selectedBranchId, setSelectedBranchId] = React.useState<string>(
    isAdmin ? 'all' : currentUserProfile?.branchId || 'current'
  );

  // Institution Header
  const activeBranch = (allUsers || []).find((u) => u.uid === selectedBranchId || u.branchId === selectedBranchId);
  const defaultInstName =
    activeBranch?.branchName ||
    activeBranch?.displayName ||
    currentUserProfile?.branchName ||
    'Baba Ajapal Singh Khalsa Public School, Nabha';

  const [institutionName, setInstitutionName] = React.useState(defaultInstName);
  const [asOfDate, setAsOfDate] = React.useState(format(new Date(), 'dd-MM-yyyy'));
  const [pendingMonthsStr, setPendingMonthsStr] = React.useState('August, September 2026');
  const [financialYear, setFinancialYear] = React.useState('2025-26');
  const [monthsCount, setMonthsCount] = React.useState(2);

  // Bank & Treasury Inputs
  const [bankBalance, setBankBalance] = React.useState(5624195);
  const [govFunds, setGovFunds] = React.useState(0);
  const [urgentExpenses, setUrgentExpenses] = React.useState(0);
  const [feeCollected, setFeeCollected] = React.useState(2723000);
  const [feeUsedMonths, setFeeUsedMonths] = React.useState('April, May, June 2026');
  const [sgpcGrant, setSgpcGrant] = React.useState(0);
  const [sgpcUsedMonths, setSgpcUsedMonths] = React.useState('July 2026');
  const [budgetDeficit, setBudgetDeficit] = React.useState(0);

  // Search & Status filters for Staff Roster
  const [searchQuery, setSearchQuery] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<'all' | 'submitted' | 'active'>('all');

  // Auto-fetch data from Branch if data is zero or when requested
  const handleAutoFetchFromBranch = React.useCallback(() => {
    // 1. Bank balance
    let totalBank = 0;
    const branchBanks = (bankDetails || []).filter(b => selectedBranchId === 'all' || b.branchId === selectedBranchId);
    if (branchBanks.length > 0) {
      totalBank = branchBanks.reduce((sum, b) => sum + (Number((b as any).openingBalance) || 0), 0);
      if (totalBank > 0) setBankBalance(totalBank);
    }

    // 2. Student fee collection
    let branchStudents = students || [];
    if (selectedBranchId !== 'all') {
      branchStudents = branchStudents.filter(s => s.branchId === selectedBranchId);
    }
    const totalFeesReceived = branchStudents.reduce((sum, s) => {
      const receipts = (s as any).receipts || [];
      return sum + receipts.reduce((rSum: number, r: any) => rSum + (Number(r.amount) || 0), 0);
    }, 0);
    if (totalFeesReceived > 0) {
      setFeeCollected(totalFeesReceived);
    }

    // 3. Urgent / operating dues
    let branchExp = erpExpenses || [];
    if (selectedBranchId !== 'all') {
      branchExp = branchExp.filter(e => e.branchId === selectedBranchId);
    }
    const totalExpAmount = branchExp.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
    if (totalExpAmount > 0) {
      setUrgentExpenses(totalExpAmount);
    }

    toast({
      title: 'Branch Data Synced 🟢',
      description: `Auto-populated treasury balances and fee revenues directly from live branch records.`,
    });
  }, [bankDetails, students, erpExpenses, selectedBranchId, toast]);

  // Reactively update institution name when branch is changed & auto-sync if zero
  React.useEffect(() => {
    if (selectedBranchId !== 'all') {
      const b = (allUsers || []).find((u) => u.uid === selectedBranchId || u.branchId === selectedBranchId);
      if (b?.branchName || b?.displayName) {
        setInstitutionName(b.branchName || b.displayName || defaultInstName);
      }
    } else {
      setInstitutionName('All Branches - SGPC Directorate of Education');
    }
  }, [selectedBranchId, allUsers, defaultInstName]);

  // Compute staff pending entries based on chosen branch, employees, and salaries
  const computedEntries: PendingSalaryEntry[] = React.useMemo(() => {
    let targetStaff = (employees || []).filter((e) => e.status !== 'Inactive');

    // Filter by branch if specific branch selected
    if (selectedBranchId !== 'all') {
      targetStaff = targetStaff.filter(
        (e) => e.branchId === selectedBranchId || e.userId === selectedBranchId
      );
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      targetStaff = targetStaff.filter(
        (e) =>
          (e.name && e.name.toLowerCase().includes(q)) ||
          (e.designation && e.designation.toLowerCase().includes(q)) ||
          (e.srNo && String(e.srNo).includes(q))
      );
    }

    const list: PendingSalaryEntry[] = [];

    targetStaff.forEach((emp, idx) => {
      // Find latest approved or submitted salary to gauge monthly net pay
      const empSalaries = (salaries || []).filter((s) => s.employeeId === emp.id);
      const submitted = empSalaries.find((s) => s.status === 'submitted');
      const approved = empSalaries.find((s) => s.status === 'approved');
      const latestSal = submitted || approved || empSalaries[0];

      if (statusFilter === 'submitted' && !submitted) {
        return;
      }

      const monthlyNet = latestSal
        ? Number(latestSal.netSalary) || 0
        : Number(emp.amount) || 0;
      const totalDue = monthlyNet * monthsCount;

      list.push({
        srNo: emp.srNo || idx + 1,
        name: emp.name || 'Unnamed Employee',
        designation: emp.designation || 'Staff Member',
        bankAccount: emp.accountNumber || 'N/A',
        financialYear,
        pendingMonths: pendingMonthsStr,
        monthlyNetSalary: monthlyNet,
        monthsCount,
        totalPendingAmount: totalDue,
        remarks: submitted ? 'Submitted by Branch Desk' : 'Pending Directorate Disbursement',
      });
    });

    return list.sort((a, b) => a.srNo - b.srNo);
  }, [employees, salaries, selectedBranchId, searchQuery, statusFilter, financialYear, pendingMonthsStr, monthsCount]);

  const totalPendingAmount = computedEntries.reduce((s, e) => s + e.totalPendingAmount, 0);
  const netSurplus = Math.max(0, bankBalance - govFunds - urgentExpenses);

  const handleExportExcel = () => {
    try {
      generatePendingSalaryProformaExcel(
        {
          institutionName,
          asOfDate,
          totalBankBalance: bankBalance,
          governmentFundBalance: govFunds,
          urgentCollegeExpenses: urgentExpenses,
          netAvailableBankBalance: netSurplus,
          feeReceivedAprToOct: feeCollected,
          feeUsedMonths,
          helpReceivedFromSgpc: sgpcGrant,
          helpUsedMonths: sgpcUsedMonths,
          budgetDeficit2026_27: budgetDeficit,
          entries: computedEntries,
        },
        `SGPC_Pending_Salary_Proforma_${asOfDate.replace(/-/g, '_')}.xlsx`
      );
      toast({
        title: 'Excel Exported',
        description: `Exported ${computedEntries.length} pending salary records in official SGPC Proforma format.`,
      });
    } catch (e: any) {
      toast({
        variant: 'destructive',
        title: 'Export Failed',
        description: e.message || 'Failed to export excel.',
      });
    }
  };

  const handleExportPdf = () => {
    try {
      generatePendingSalaryProformaPdf(
        {
          institutionName,
          asOfDate,
          totalBankBalance: bankBalance,
          governmentFundBalance: govFunds,
          urgentCollegeExpenses: urgentExpenses,
          netAvailableBankBalance: netSurplus,
          feeReceivedAprToOct: feeCollected,
          helpReceivedFromSgpc: sgpcGrant,
          entries: computedEntries,
        },
        `SGPC_Pending_Salary_Proforma_${asOfDate.replace(/-/g, '_')}.pdf`
      );
      toast({
        title: 'PDF Exported',
        description: 'Official SGPC Pending Salary Proforma downloaded successfully.',
      });
    } catch (e: any) {
      toast({
        variant: 'destructive',
        title: 'Export Failed',
        description: e.message || 'Failed to generate PDF.',
      });
    }
  };

  return (
    <div className="w-full space-y-6 animate-in fade-in duration-500 text-slate-900 pb-16">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-primary font-black uppercase tracking-[0.2em] text-[10px]">
            <FileSpreadsheet className="h-3.5 w-3.5 text-primary" />
            SGPC Directorate Proforma Slide
          </div>
          <h1 className="text-2xl md:text-3xl font-black tracking-tight text-slate-900">
            Pending Salaries &amp; Arrears Schedule
          </h1>
          <p className="text-muted-foreground font-medium text-xs md:text-sm">
            Dedicated slide to generate, review, and export authentic Directorate Pending Salary statements directly from live branch payroll rosters without manual uploads.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Branch Selector (Allows fetching data across branches or individual branch) */}
          {(isAdmin || isExecutive) && (
            <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl px-2 py-1 shadow-xs">
              <Building2 className="h-4 w-4 text-slate-500" />
              <span className="text-[10px] font-black uppercase text-slate-500">Fetch Branch:</span>
              <Select value={selectedBranchId} onValueChange={setSelectedBranchId}>
                <SelectTrigger className="h-8 border-none font-bold text-xs shadow-none w-[160px] bg-transparent">
                  <SelectValue placeholder="All Branches" />
                </SelectTrigger>
                <SelectContent className="rounded-xl shadow-xl">
                  <SelectItem value="all" className="font-bold">
                    All Branches Combined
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
            onClick={handleAutoFetchFromBranch}
            className="rounded-xl font-bold h-10 px-3.5 border-primary/30 text-primary bg-primary/5 hover:bg-primary/10 shadow-xs"
          >
            <RefreshCw className="mr-2 h-4 w-4 text-primary" />
            Auto-Fetch from Branch
          </Button>

          <Button
            variant="outline"
            onClick={handleExportExcel}
            className="rounded-xl font-bold h-10 px-4 border-emerald-600/30 text-emerald-800 bg-emerald-50 hover:bg-emerald-100 shadow-sm"
          >
            <FileSpreadsheet className="mr-2 h-4 w-4 text-emerald-600" />
            Export Excel (.xlsx)
          </Button>

          <Button
            onClick={handleExportPdf}
            className="rounded-xl font-bold h-10 px-4 bg-primary text-white hover:bg-primary/90 shadow-md"
          >
            <FileText className="mr-2 h-4 w-4" />
            Download PDF Report
          </Button>
        </div>
      </div>

      {/* Proforma Configuration & Financial Position */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Form Parameters */}
        <Card className="lg:col-span-2 rounded-[2rem] border-slate-200 shadow-sm bg-white overflow-hidden">
          <CardHeader className="bg-slate-50 border-b p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Badge className="bg-primary/10 text-primary border-primary/20 uppercase text-[9px] font-black tracking-widest px-2.5 py-0.5">
                  Proforma Parameters
                </Badge>
                <span className="text-slate-400 text-xs">•</span>
                <span className="text-xs font-bold text-slate-700">Financial Year {financialYear}</span>
              </div>
              <span className="text-xs text-slate-500 font-medium">Cut-off: {asOfDate}</span>
            </div>
            <CardTitle className="text-lg font-black tracking-tight text-slate-900 mt-1">
              Institutional Arrears Proforma Configuration
            </CardTitle>
          </CardHeader>

          <CardContent className="p-6 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-[10px] font-black uppercase text-slate-500">Institution / Branch Title</Label>
                <Input
                  value={institutionName}
                  onChange={(e) => setInstitutionName(e.target.value)}
                  className="h-10 rounded-xl font-bold text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-[10px] font-black uppercase text-slate-500">Proforma Cut-off Date</Label>
                <Input
                  value={asOfDate}
                  onChange={(e) => setAsOfDate(e.target.value)}
                  className="h-10 rounded-xl font-bold text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-[10px] font-black uppercase text-slate-500">Pending Months Label</Label>
                <Input
                  value={pendingMonthsStr}
                  onChange={(e) => setPendingMonthsStr(e.target.value)}
                  placeholder="e.g. August, September 2026"
                  className="h-10 rounded-xl font-bold text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-[10px] font-black uppercase text-slate-500">Months Multiplier (Arrears Multiplier)</Label>
                <Input
                  type="number"
                  min={1}
                  max={24}
                  value={monthsCount}
                  onChange={(e) => setMonthsCount(Number(e.target.value) || 1)}
                  className="h-10 rounded-xl font-bold text-xs"
                />
              </div>
            </div>

            <div className="pt-2 border-t grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="space-y-1">
                <Label className="text-[9px] font-black uppercase text-slate-500">Total Bank Balance (₹)</Label>
                <Input
                  type="number"
                  value={bankBalance}
                  onChange={(e) => setBankBalance(Number(e.target.value) || 0)}
                  className="h-8 rounded-lg text-xs font-bold"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[9px] font-black uppercase text-slate-500">Govt. Fund (Restricted)</Label>
                <Input
                  type="number"
                  value={govFunds}
                  onChange={(e) => setGovFunds(Number(e.target.value) || 0)}
                  className="h-8 rounded-lg text-xs font-bold"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[9px] font-black uppercase text-slate-500">Committed College Dues</Label>
                <Input
                  type="number"
                  value={urgentExpenses}
                  onChange={(e) => setUrgentExpenses(Number(e.target.value) || 0)}
                  className="h-8 rounded-lg text-xs font-bold"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[9px] font-black uppercase text-slate-500">Student Fee Realized</Label>
                <Input
                  type="number"
                  value={feeCollected}
                  onChange={(e) => setFeeCollected(Number(e.target.value) || 0)}
                  className="h-8 rounded-lg text-xs font-bold"
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Right 1 Col: Summary Cards */}
        <div className="space-y-4">
          <Card className="rounded-[2rem] border-none shadow-md bg-gradient-to-br from-slate-900 via-rose-950 to-slate-900 text-white p-6">
            <div className="text-[10px] font-black uppercase tracking-widest text-rose-300 mb-1">
              Grand Total Pending Salaries
            </div>
            <div className="text-3xl font-black tracking-tight text-white">
              ₹{Math.round(totalPendingAmount).toLocaleString('en-IN')}
            </div>
            <div className="text-xs text-rose-200/80 font-medium mt-1">
              For {computedEntries.length} staff members across {monthsCount} month(s) ({pendingMonthsStr})
            </div>

            <div className="mt-4 pt-4 border-t border-white/10 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-white/60">Net Available Bank Balance:</span>
                <span className="font-bold">₹{Math.round(netSurplus).toLocaleString('en-IN')}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/60">Unfunded Arrears Deficit:</span>
                <span className="font-bold text-amber-300">
                  ₹{Math.round(Math.max(0, totalPendingAmount - netSurplus)).toLocaleString('en-IN')}
                </span>
              </div>
            </div>
          </Card>

          <Card className="rounded-[2rem] border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center gap-2 text-xs font-black uppercase text-slate-700 tracking-wider mb-2">
              <Sparkles className="h-4 w-4 text-emerald-600" />
              Direct Live Sync Features
            </div>
            <ul className="text-xs space-y-1.5 text-slate-600 font-medium list-disc list-inside">
              <li>Automatically pulls staff records from active employee register.</li>
              <li>Prorates net monthly salary based on last submitted or approved payroll.</li>
              <li>Seamlessly switches between branches or generates an all-branch consolidated proforma.</li>
            </ul>
          </Card>
        </div>
      </div>

      {/* Staff-wise Pending Arrears Table */}
      <Card className="rounded-[2.5rem] border-slate-200 shadow-sm bg-white overflow-hidden">
        <CardHeader className="p-6 pb-3 border-b bg-slate-50">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <CardTitle className="text-lg font-black text-slate-900">
                Staff-Wise Pending Salary Arrears Schedule ({computedEntries.length} Records)
              </CardTitle>
              <CardDescription className="text-xs">
                Official statement table included in the generated Excel workbook and signed PDF dossier.
              </CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Input
                placeholder="Search staff name or designation..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-9 w-60 rounded-xl text-xs bg-white"
              />

              <Select value={statusFilter} onValueChange={(v: any) => setStatusFilter(v)}>
                <SelectTrigger className="h-9 w-36 rounded-xl font-bold text-xs bg-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  <SelectItem value="all">All Active Staff</SelectItem>
                  <SelectItem value="submitted">Submitted Only</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          <Table>
            <TableHeader className="bg-slate-100/70">
              <TableRow>
                <TableHead className="w-12 text-center font-bold text-xs">Sr.</TableHead>
                <TableHead className="font-bold text-xs">Staff Name</TableHead>
                <TableHead className="font-bold text-xs">Designation</TableHead>
                <TableHead className="font-bold text-xs">Bank Account</TableHead>
                <TableHead className="font-bold text-xs">Pending Months</TableHead>
                <TableHead className="text-right font-bold text-xs">Monthly Net (₹)</TableHead>
                <TableHead className="text-right font-bold text-xs">Total Pending Due (₹)</TableHead>
                <TableHead className="font-bold text-xs">Status / Remarks</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {computedEntries.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="h-32 text-center text-slate-400 font-bold">
                    No matching staff records found for the selected branch or filter.
                  </TableCell>
                </TableRow>
              ) : (
                computedEntries.map((e, idx) => (
                  <TableRow key={idx} className="hover:bg-slate-50/70 font-medium">
                    <TableCell className="text-center font-bold text-slate-500 text-xs">
                      {e.srNo}
                    </TableCell>
                    <TableCell className="font-black text-slate-900 text-xs">
                      {e.name}
                    </TableCell>
                    <TableCell className="text-slate-600 text-xs">
                      {e.designation}
                    </TableCell>
                    <TableCell className="font-mono text-[11px] text-slate-500">
                      {e.bankAccount || 'N/A'}
                    </TableCell>
                    <TableCell className="text-slate-700 text-xs">
                      {e.pendingMonths}
                    </TableCell>
                    <TableCell className="text-right font-mono font-bold text-slate-800 text-xs">
                      {Math.round(e.monthlyNetSalary).toLocaleString('en-IN')}
                    </TableCell>
                    <TableCell className="text-right font-mono font-black text-rose-600 text-xs">
                      {Math.round(e.totalPendingAmount).toLocaleString('en-IN')}
                    </TableCell>
                    <TableCell className="text-xs">
                      <Badge variant="outline" className="text-[10px] border-amber-300 text-amber-800 bg-amber-50">
                        {e.remarks}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
            {computedEntries.length > 0 && (
              <TableFooter className="bg-slate-100/90 font-black">
                <TableRow>
                  <TableCell colSpan={5} className="text-xs uppercase tracking-wider text-slate-800">
                    Grand Total Pending Liabilities ({computedEntries.length} Staff Members)
                  </TableCell>
                  <TableCell className="text-right text-xs font-mono">
                    ₹{Math.round(computedEntries.reduce((s, e) => s + e.monthlyNetSalary, 0)).toLocaleString('en-IN')}
                  </TableCell>
                  <TableCell className="text-right text-sm font-mono text-rose-600">
                    ₹{Math.round(totalPendingAmount).toLocaleString('en-IN')}
                  </TableCell>
                  <TableCell></TableCell>
                </TableRow>
              </TableFooter>
            )}
          </Table>
        </CardContent>

        <CardFooter className="p-4 bg-slate-50 border-t flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-muted-foreground">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            <span>Ready for immediate export to SGPC Directorate in Excel (.xlsx) and printable sign-off PDF format.</span>
          </div>
          <div className="flex items-center gap-2">
            <Button asChild variant="ghost" size="sm" className="h-8 font-bold text-xs text-primary">
              <a href="/dashboard/reports/internal-audit-hub">
                Switch to Internal Audit Hub <ExternalLink className="ml-1 h-3.5 w-3.5" />
              </a>
            </Button>
          </div>
        </CardFooter>
      </Card>
    </div>
  );
}
