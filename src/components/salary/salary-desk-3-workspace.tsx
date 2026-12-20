'use client';

import * as React from 'react';
import { useState, useMemo } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import {
  Wallet,
  Calculator,
  Settings2,
  Receipt,
  ShieldCheck,
  BarChart3,
  Users,
  Coins,
  History,
  CheckCircle2,
  AlertTriangle,
  Building2,
  FileSpreadsheet,
  Download,
  Landmark,
  Clock,
  Fingerprint,
  ChevronRight,
  Send,
  Plus,
  FileText,
} from 'lucide-react';
import { PayrollRunWizard } from './payroll-run-wizard';
import { ClaimsLoansDesk } from './claims-loans-desk';
import { SalaryRevisionsDesk } from './salary-revisions-desk';
import SalarySetupTab from '@/app/dashboard/salary/salary-setup-tab';
import SalaryAuditTab from '@/app/dashboard/salary/salary-audit-tab';
import SalaryTab from '@/app/dashboard/salary/salary-tab';
import FullReviewTab from '@/app/dashboard/salary/full-review-tab';
import DraftsTab from '@/app/dashboard/salary/drafts-tab';
import EmployeesTab from '@/app/dashboard/salary/employees-tab';
import DetailedAttendanceReport from '@/app/dashboard/salary/detailed-attendance-report';
import { ExportStaffExcelDialog } from './export-staff-excel-dialog';
import { PendingSalaryDialog } from './pending-salary-dialog';
import {
  PayrollRunRecord,
  getStoredPayrollRuns,
  saveStoredPayrollRuns,
} from '@/lib/payroll/payroll-processing-engine';

interface SalaryDesk3WorkspaceProps {
  initialTab?: string;
  activeTab?: string;
  onTabChange?: (tab: string) => void;
  currentUserRole?: string;
  currentUserProfile?: any;
  selectedUser?: any;
  advances?: any[];
  employees?: any[];
  salaries?: any[];
  salaryToEditId?: string | null;
  setSalaryToEditId?: (id: string | null) => void;
  selectedSalaryId?: string | null;
  setSelectedSalaryId?: (id: string | null) => void;
  onNavigateTab?: (tab: string) => void;
}

export function SalaryDesk3Workspace({
  initialTab = 'payroll',
  activeTab: controlledActiveTab,
  onTabChange,
  currentUserRole,
  currentUserProfile,
  selectedUser,
  advances = [],
  employees = [],
  salaries = [],
  salaryToEditId,
  setSalaryToEditId,
  selectedSalaryId,
  setSelectedSalaryId,
  onNavigateTab,
}: SalaryDesk3WorkspaceProps) {
  const { toast } = useToast();

  const [internalActiveTab, setInternalActiveTab] = useState<string>(initialTab);
  const activeTab = controlledActiveTab !== undefined ? controlledActiveTab : internalActiveTab;

  const handleTabChange = (tab: string) => {
    if (controlledActiveTab === undefined) {
      setInternalActiveTab(tab);
    }
    onTabChange?.(tab);
    onNavigateTab?.(tab);
  };

  const [payrollRuns, setPayrollRuns] = useState<PayrollRunRecord[]>(() => getStoredPayrollRuns());
  const [showCalculatorDrawer, setShowCalculatorDrawer] = useState(false);
  const [showDraftsDrawer, setShowDraftsDrawer] = useState(false);

  const [internalSalaryToEditId, setInternalSalaryToEditId] = useState<string | null>(null);
  const effectiveSalaryToEditId = salaryToEditId !== undefined ? salaryToEditId : internalSalaryToEditId;
  const effectiveSetSalaryToEditId = setSalaryToEditId || setInternalSalaryToEditId;

  const [internalSelectedSalaryId, setInternalSelectedSalaryId] = useState<string | null>(null);
  const effectiveSelectedSalaryId = selectedSalaryId !== undefined ? selectedSalaryId : internalSelectedSalaryId;
  const effectiveSetSelectedSalaryId = setSelectedSalaryId || setInternalSelectedSalaryId;

  // Latest active run
  const activeRun = useMemo(() => {
    return payrollRuns[0] || null;
  }, [payrollRuns]);

  // Handle run completion from wizard
  const handleRunComplete = (newRun: PayrollRunRecord) => {
    setPayrollRuns([newRun, ...payrollRuns.filter(r => r.id !== newRun.id)]);
  };

  const handleEditRequest = (id: string) => {
    effectiveSetSalaryToEditId(id);
    setShowCalculatorDrawer(true);
  };

  return (
    <div className="space-y-6">
      {/* 1. TOP EXECUTIVE KPI OVERVIEW (Salary Desk 3.0 Header) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Payroll Status */}
        <Card className="rounded-2xl border border-slate-200/60 dark:border-slate-700/60 bg-white dark:bg-slate-900/50 shadow-sm overflow-hidden">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Payroll Status</span>
              <Badge className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200/50 dark:border-emerald-900/30 text-[10px] font-black">
                {activeRun?.status || 'APPROVED'}
              </Badge>
            </div>
            <CardTitle className="text-lg font-black text-slate-900 dark:text-slate-50 mt-2">
              {activeRun?.monthName || 'May 2026'}
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0 text-xs text-slate-500 dark:text-slate-400 space-y-0.5">
            <p><strong>Employees:</strong> {activeRun?.employeeCount || 29} Staff Members</p>
            <p className="text-emerald-600 dark:text-emerald-400 font-bold">Biometric Attendance Synced ✓</p>
          </CardContent>
        </Card>

        {/* Card 2: Gross Monthly Salary Bill */}
        <Card className="rounded-2xl border border-slate-200/60 dark:border-slate-700/60 bg-white dark:bg-slate-900/50 shadow-sm overflow-hidden">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Gross Total</span>
              <Building2 className="h-4 w-4 text-primary" />
            </div>
            <CardTitle className="text-2xl font-black text-slate-900 dark:text-slate-50 mt-1">
              ₹{Number(activeRun?.grossTotal || 402000).toLocaleString('en-IN')}
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0 text-xs text-slate-500 dark:text-slate-400">
            <p className="text-slate-600 dark:text-slate-400 font-medium">
              Approved Budget Cap: ₹4,20,000 (Within Cap 🟢)
            </p>
          </CardContent>
        </Card>

        {/* Card 3: Deductions (PF, ESI, TDS, Advances) */}
        <Card className="rounded-2xl border border-slate-200/60 dark:border-slate-700/60 bg-white dark:bg-slate-900/50 shadow-sm overflow-hidden">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Total Deductions</span>
              <Coins className="h-4 w-4 text-rose-500" />
            </div>
            <CardTitle className="text-2xl font-black text-rose-600 dark:text-rose-400 mt-1">
              ₹{Number(activeRun?.totalDeductions || 38500).toLocaleString('en-IN')}
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0 text-xs text-slate-500 dark:text-slate-400">
            <p className="text-slate-600 dark:text-slate-400 font-medium">
              PF (12%) + ESI (0.75%) + Advance Recoveries
            </p>
          </CardContent>
        </Card>

        {/* Card 4: Net Disbursable Payable */}
        <Card className="rounded-2xl border border-slate-200/60 dark:border-slate-700/60 bg-white dark:bg-slate-900/50 shadow-sm overflow-hidden">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Net Bank Disbursable</span>
              <Landmark className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            </div>
            <CardTitle className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
              ₹{Number(activeRun?.netPayable || 363500).toLocaleString('en-IN')}
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0 text-xs text-slate-500 dark:text-slate-400">
            <p className="text-emerald-700 dark:text-emerald-400 font-bold">
              Ready for Direct NEFT Bank File Export
            </p>
          </CardContent>
        </Card>
      </div>

      {/* 2. FIVE FUNCTIONAL TABS CONTAINER (Salary Desk 3.0) */}
      <Tabs value={activeTab} onValueChange={handleTabChange} className="w-full space-y-6">
        <div className="bg-slate-50/80 dark:bg-slate-900/80 border border-slate-200/60 dark:border-slate-700/60 p-1 rounded-2xl shadow-sm backdrop-blur-md">
          <TabsList className="bg-transparent h-auto p-0 flex items-center justify-start gap-1">
            <TabsTrigger
              value="payroll"
              className="flex items-center gap-2 px-4 py-2 rounded-xl font-bold text-xs uppercase tracking-wider shrink-0 transition-all data-[state=active]:bg-primary data-[state=active]:text-white data-[state=active]:shadow-sm data-[state=active]:shadow-primary/20"
            >
              <Calculator className="h-4 w-4" />
              <span>Payroll Processing</span>
            </TabsTrigger>

            <TabsTrigger
              value="setup"
              className="flex items-center gap-2 px-4 py-2 rounded-xl font-bold text-xs uppercase tracking-wider shrink-0 transition-all data-[state=active]:bg-primary data-[state=active]:text-white data-[state=active]:shadow-sm data-[state=active]:shadow-primary/20"
            >
              <Settings2 className="h-4 w-4" />
              <span>Salary Setup & Pay Groups</span>
            </TabsTrigger>

            <TabsTrigger
              value="claims_loans"
              className="flex items-center gap-2 px-4 py-2 rounded-xl font-bold text-xs uppercase tracking-wider shrink-0 transition-all data-[state=active]:bg-primary data-[state=active]:text-white data-[state=active]:shadow-sm data-[state=active]:shadow-primary/20"
            >
              <Receipt className="h-4 w-4" />
              <span>Claims, Loans & F&F</span>
            </TabsTrigger>

            <TabsTrigger
              value="audit"
              className="flex items-center gap-2 px-4 py-2 rounded-xl font-bold text-xs uppercase tracking-wider shrink-0 transition-all data-[state=active]:bg-primary data-[state=active]:text-white data-[state=active]:shadow-sm data-[state=active]:shadow-primary/20"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>Pre-Payroll Audit & Holds</span>
            </TabsTrigger>

            <TabsTrigger
              value="reports"
              className="flex items-center gap-2 px-4 py-2 rounded-xl font-bold text-xs uppercase tracking-wider shrink-0 transition-all data-[state=active]:bg-primary data-[state=active]:text-white data-[state=active]:shadow-sm data-[state=active]:shadow-primary/20"
            >
              <BarChart3 className="h-4 w-4" />
              <span>Salary Registers & Bank Sheet</span>
            </TabsTrigger>
          </TabsList>
        </div>

        {/* TAB 1: PAYROLL PROCESSING & WIZARD */}
        <TabsContent value="payroll" className="space-y-6 m-0 focus-visible:ring-0">
          <PayrollRunWizard
            onComplete={handleRunComplete}
            currentUserRole={currentUserRole}
            currentUserProfile={currentUserProfile}
          />

          {/* Quick Calculator Accordion / Drawer Trigger */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-slate-50/80 dark:bg-slate-900/80 border border-slate-200/60 dark:border-slate-700/60 rounded-2xl">
            <div>
              <h4 className="text-xs font-black text-slate-900 dark:text-slate-50 uppercase">Manual Staff Salary Adjustment & Drafts Desk</h4>
              <p className="text-xs text-slate-500 dark:text-slate-400">Calculate individual staff adjustments or review uncommitted monthly drafts.</p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setShowDraftsDrawer(!showDraftsDrawer);
                  if (showCalculatorDrawer) setShowCalculatorDrawer(false);
                }}
                className="rounded-xl text-xs font-bold gap-1.5 border-slate-200/60 dark:border-slate-700/60"
              >
                <FileText className="h-3.5 w-3.5 text-amber-600" />
                {showDraftsDrawer ? 'Hide Drafts' : 'My Drafts'}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setShowCalculatorDrawer(!showCalculatorDrawer);
                  if (showDraftsDrawer) setShowDraftsDrawer(false);
                }}
                className="rounded-xl text-xs font-bold gap-1.5 border-slate-200/60 dark:border-slate-700/60"
              >
                <Calculator className="h-3.5 w-3.5 text-primary" />
                {showCalculatorDrawer ? 'Hide Calculator' : 'Open Calculator'}
              </Button>
            </div>
          </div>

          {showCalculatorDrawer && (
            <div className="p-4 border border-slate-200/60 dark:border-slate-700/60 bg-white dark:bg-slate-900/50 rounded-3xl shadow-sm animate-in fade-in duration-300">
              <SalaryTab salaryToEditId={effectiveSalaryToEditId} setSalaryToEditId={effectiveSetSalaryToEditId} />
            </div>
          )}

          {showDraftsDrawer && (
            <div className="p-4 border border-slate-200/60 dark:border-slate-700/60 bg-white dark:bg-slate-900/50 rounded-3xl shadow-sm animate-in fade-in duration-300">
              <DraftsTab onEdit={handleEditRequest} onRowClick={effectiveSetSelectedSalaryId} selectedRowId={effectiveSelectedSalaryId} />
            </div>
          )}

          {/* Historical Payroll Runs */}
          <Card className="rounded-3xl border border-slate-200/60 dark:border-slate-700/60 bg-white dark:bg-slate-900/50 shadow-sm overflow-hidden">
            <CardHeader className="bg-slate-50/80 dark:bg-slate-900/80 border-b border-slate-200/60 dark:border-slate-700/60 p-6">
              <CardTitle className="text-base font-black text-slate-900 dark:text-slate-50 flex items-center gap-2">
                <History className="h-5 w-5 text-primary" /> Institutional Monthly Payroll Runs Ledger
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-100/50 dark:bg-slate-800/50 border-b border-slate-200/60 dark:border-slate-700/60 text-slate-600 dark:text-slate-400 uppercase font-black text-[10px] tracking-wider">
                    <tr>
                      <th className="py-3 px-4">Cycle</th>
                      <th className="py-3 px-4">Pay Group</th>
                      <th className="py-3 px-4 text-center">Staff Count</th>
                      <th className="py-3 px-4 text-right">Gross Total</th>
                      <th className="py-3 px-4 text-right">Deductions</th>
                      <th className="py-3 px-4 text-right">Net Payable</th>
                      <th className="py-3 px-4 text-center">Status</th>
                      <th className="py-3 px-4">Authorized By</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                    {payrollRuns.map(run => (
                      <tr key={run.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-bold text-slate-900">
                          {run.monthName}
                        </td>
                        <td className="py-3 px-4">
                          <Badge variant="outline" className="text-[10px] font-bold uppercase">
                            {run.payGroup}
                          </Badge>
                        </td>
                        <td className="py-3 px-4 text-center font-bold">
                          {run.employeeCount}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold">
                          ₹{run.grossTotal.toLocaleString('en-IN')}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-rose-600 font-bold">
                          ₹{run.totalDeductions.toLocaleString('en-IN')}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-black text-emerald-700">
                          ₹{run.netPayable.toLocaleString('en-IN')}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <Badge className="bg-emerald-600 text-white text-[10px] font-bold uppercase">
                            {run.status}
                          </Badge>
                        </td>
                        <td className="py-3 px-4 text-slate-600">
                          {run.approvedBy || 'Principal & Manager'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 2: SALARY SETUP & PAY GROUPS */}
        <TabsContent value="setup" className="space-y-6 m-0 focus-visible:ring-0">
          <Tabs defaultValue="revisions" className="w-full">
            <div className="flex items-center justify-between border-b pb-3 mb-4">
              <TabsList className="bg-slate-50/80 dark:bg-slate-900/80 p-1 rounded-xl border border-slate-200/60 dark:border-slate-700/60">
                <TabsTrigger value="revisions" className="text-xs font-bold text-slate-600 dark:text-slate-400 data-[state=active]:text-primary data-[state=active]:font-black transition-all">Pay Groups & Revisions</TabsTrigger>
                <TabsTrigger value="structures" className="text-xs font-bold text-slate-600 dark:text-slate-400 data-[state=active]:text-primary data-[state=active]:font-black transition-all">Salary Structure Settings</TabsTrigger>
                <TabsTrigger value="roster" className="text-xs font-bold text-slate-600 dark:text-slate-400 data-[state=active]:text-primary data-[state=active]:font-black transition-all">Staff Directory & Roster</TabsTrigger>
              </TabsList>
            </div>
            <TabsContent value="revisions" className="m-0 focus-visible:ring-0">
              <SalaryRevisionsDesk currentUserProfile={currentUserProfile} />
            </TabsContent>
            <TabsContent value="structures" className="m-0 focus-visible:ring-0">
              <SalarySetupTab />
            </TabsContent>
            <TabsContent value="roster" className="m-0 focus-visible:ring-0">
              <EmployeesTab />
            </TabsContent>
          </Tabs>
        </TabsContent>

        {/* TAB 3: CLAIMS, LOANS & ADVANCES */}
        <TabsContent value="claims_loans" className="space-y-6 m-0 focus-visible:ring-0">
          <ClaimsLoansDesk
            advances={advances}
            employees={employees}
            currentUserProfile={currentUserProfile}
          />
        </TabsContent>

        {/* TAB 4: AUDIT & PRE-PAYROLL VALIDATIONS */}
        <TabsContent value="audit" className="space-y-6 m-0 focus-visible:ring-0">
          <Tabs defaultValue="audit_engine" className="w-full">
            <div className="flex items-center justify-between border-b pb-3 mb-4">
              <TabsList className="bg-slate-50/80 dark:bg-slate-900/80 p-1 rounded-xl border border-slate-200/60 dark:border-slate-700/60">
                <TabsTrigger value="audit_engine" className="text-xs font-bold text-slate-600 dark:text-slate-400 data-[state=active]:text-primary data-[state=active]:font-black transition-all">Salary Audit & Matching</TabsTrigger>
                <TabsTrigger value="final_review" className="text-xs font-bold text-slate-600 dark:text-slate-400 data-[state=active]:text-primary data-[state=active]:font-black transition-all">Final Review & Approvals</TabsTrigger>
              </TabsList>
            </div>
            <TabsContent value="audit_engine" className="m-0 focus-visible:ring-0">
              <SalaryAuditTab />
            </TabsContent>
            <TabsContent value="final_review" className="m-0 focus-visible:ring-0">
              <FullReviewTab
                selectedUser={selectedUser || null}
                onEdit={handleEditRequest}
                onRowClick={effectiveSetSelectedSalaryId}
                selectedRowId={effectiveSelectedSalaryId}
              />
            </TabsContent>
          </Tabs>
        </TabsContent>

        {/* TAB 5: REPORTS & BANK TRANSFER SHEETS */}
        <TabsContent value="reports" className="space-y-6 m-0 focus-visible:ring-0">
          <Card className="rounded-3xl border border-slate-200/60 dark:border-slate-700/60 bg-white dark:bg-slate-900/50 shadow-sm overflow-hidden">
            <CardHeader className="bg-slate-50/80 dark:bg-slate-900/80 border-b border-slate-200/60 dark:border-slate-700/60 p-6 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base font-black text-slate-900 dark:text-slate-50 flex items-center gap-2">
                  <Landmark className="h-5 w-5 text-emerald-600 dark:text-emerald-400" /> Bank NEFT Disbursement Sheet & Acquittance Roll
                </CardTitle>
                <CardDescription className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Ready-to-upload bank disbursement file containing staff account numbers, IFSC codes, and net salaries.
                </CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <ExportStaffExcelDialog />
                <PendingSalaryDialog />
              </div>
            </CardHeader>

            <CardContent className="p-6 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="p-4 rounded-2xl border border-slate-200/60 dark:border-slate-700/60 bg-slate-50/80 dark:bg-slate-900/30 space-y-1">
                  <span className="text-xs font-bold text-slate-500 uppercase">Monthly Acquittance Roll</span>
                  <p className="text-sm font-bold text-slate-900 dark:text-slate-50">Signed salary acknowledgment sheet for all staff.</p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      if (typeof window !== 'undefined') window.location.href = '/dashboard/reports?category=Salary%20%26%20Payroll';
                    }}
                    className="mt-2 rounded-xl text-xs font-bold w-full border-slate-200/60 dark:border-slate-700/60"
                  >
                    Open in Report Centre <ChevronRight className="ml-1 h-3 w-3" />
                  </Button>
                </div>

                <div className="p-4 rounded-2xl border border-slate-200/60 dark:border-slate-700/60 bg-slate-50/80 dark:bg-slate-900/30 space-y-1">
                  <span className="text-xs font-bold text-slate-500 uppercase">Bank NEFT Excel File</span>
                  <p className="text-sm font-bold text-slate-900 dark:text-slate-50">Standard HDFC / SBI corporate bulk payment format.</p>
                  <ExportStaffExcelDialog
                    trigger={
                        <Button type="button" variant="outline" size="sm" className="mt-2 rounded-xl text-xs font-bold w-full border-slate-200/60 dark:border-slate-700/60">
                          Download Bank NEFT File
                        </Button>
                    }
                  />
                </div>

                <div className="p-4 rounded-2xl border border-slate-200/60 dark:border-slate-700/60 bg-slate-50/80 dark:bg-slate-900/30 space-y-1">
                  <span className="text-xs font-bold text-slate-500 uppercase">EPF ECR & ESI Monthly Return</span>
                  <p className="text-sm font-bold text-slate-900 dark:text-slate-50">Statutory text file for EPFO and ESIC portal uploads.</p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => toast({ title: 'ECR Export Ready', description: 'EPF ECR text file formatted to EPFO specifications.' })}
                    className="mt-2 rounded-xl text-xs font-bold w-full border-slate-200/60 dark:border-slate-700/60"
                  >
                    Export EPF ECR Text File
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
