'use client';

import * as React from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import SalaryTab from './salary-tab';
import EmployeesTab from './employees-tab';
import SalarySetupTab from './salary-setup-tab';
import ManageTab from './manage-tab';
import { useData } from '@/context/data-context';
import FullReviewTab from './full-review-tab';
import DetailedAttendanceReport from './detailed-attendance-report';
import ApplyTab from './apply-tab';
import SalaryAuditTab from './salary-audit-tab';
import { UserProfile, Salary } from '@/lib/types';
import { hasPermission } from '@/lib/permission-presets';
import { useDesktopCommandHandlers } from '@/lib/desktop-command-engine';
import DraftsTab from './drafts-tab';
import IndividualAttendanceTab from './individual-attendance-tab';
import { InteractiveSalaryGlanceSheet } from '@/components/salary/interactive-salary-glance-sheet';
import { ImportSalaryDialog } from '@/components/salary/import-salary-dialog';
import { ExportStaffExcelDialog } from '@/components/salary/export-staff-excel-dialog';
import { AttendanceSpreadsheetDialog } from '@/components/salary/attendance-spreadsheet-dialog';
import { PayrollRunWizard } from '@/components/salary/payroll-run-wizard';
import { SalaryRevisionsDesk } from '@/components/salary/salary-revisions-desk';
import { ClaimsLoansDesk } from '@/components/salary/claims-loans-desk';
import { SalaryDisbursementDesk } from '@/components/salary/salary-disbursement-desk';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import Link from 'next/link';
import {
  Filter,
  X,
  FileText,
  FileSpreadsheet,
  ExternalLink,
  Wallet,
  Users,
  LayoutDashboard,
  Clock,
  Settings2,
  BarChart3,
  ClipboardCheck,
  AlertCircle,
  RefreshCw,
  Loader2,
  Lock,
  Calculator,
  ShieldCheck,
  Send,
  Fingerprint,
  PanelRightClose,
  SlidersHorizontal,
  ChevronRight,
  History,
  Sparkles,
  TrendingUp,
  Coins,
  Landmark,
} from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';

import { useSearchParams, useRouter } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default function SalaryManagementPage() {
  const {
    currentUserRole,
    allUsers,
    selectedUserIdForAdmin,
    setSelectedUserIdForAdmin,
    safeNonAdminUsers,
    currentUserProfile,
    salaries,
    getEntityName,
    getUserName,
    isLoading,
    currentUser,
  } = useData();
  const searchParams = useSearchParams();
  const router = useRouter();
  const isSuperAdmin = currentUserRole === 'superadmin';
  const isAuditor = currentUserRole === 'admin' || (currentUserProfile?.role as any) === 'auditor';
  const isExecutive = currentUserRole === 'executive' || currentUserProfile?.role === 'secretary_education' || currentUserProfile?.role === 'assistant_director';
  const isCentralOversight = isSuperAdmin || isAuditor || isExecutive || currentUserProfile?.role === 'head_office' || (currentUser?.email?.toLowerCase() || '').includes('iadesgpc') || (currentUser?.email?.toLowerCase() || '').includes('prabhjotsingh');
  const isAdmin = isCentralOversight;
  const canScopeBranch = isCentralOversight;
  const isBranch = currentUserRole === 'branch';

  const initialTabFromUrl = searchParams?.get('tab');
  const [activeTab, setActiveTab] = React.useState(
    (['setup', 'config', 'apply'].includes(initialTabFromUrl || '')
      ? 'setup'
      : initialTabFromUrl === 'revisions' || initialTabFromUrl === 'claims_loans'
        ? 'revisions_claims'
        : initialTabFromUrl === 'wizard'
          ? 'setup'
          : initialTabFromUrl === 'attendance-spreadsheet'
            ? 'attendance'
            : initialTabFromUrl) || 'setup'
  );
  const [attendanceView, setAttendanceView] = React.useState<'matrix' | 'sheet'>(
    initialTabFromUrl === 'attendance-spreadsheet' ? 'sheet' : 'matrix'
  );
  const [selectedSalaryId, setSelectedSalaryId] = React.useState<string | null>(null);
  const [salaryToEditId, setSalaryToEditId] = React.useState<string | null>(null);
  const [isWizardModalOpen, setIsWizardModalOpen] = React.useState(
    initialTabFromUrl === 'wizard'
  );

  // Sync active tab if URL query changes
  React.useEffect(() => {
    const tabParam = searchParams?.get('tab');
    if (tabParam) {
      if (tabParam === 'gmail_integration') {
        router.replace('/dashboard/communication?tab=email_integration');
      } else if (tabParam === 'pending-salary' || tabParam === 'pending_salary' || tabParam === 'pending') {
        router.replace('/dashboard/reports/pending-salaries');
      } else if (tabParam === 'wizard') {
        setIsWizardModalOpen(true);
        setActiveTab('setup');
      } else if (tabParam === 'attendance-spreadsheet') {
        // Keep older spreadsheet bookmarks working after consolidating the views.
        setAttendanceView('sheet');
        setActiveTab('attendance');
      } else if (tabParam === 'attendance') {
        setAttendanceView('matrix');
        setActiveTab('attendance');
      } else if (['setup', 'config', 'apply'].includes(tabParam)) {
        setActiveTab('setup');
      } else if (tabParam === 'payroll') {
        setActiveTab('process');
      } else if (tabParam === 'split') {
        setActiveTab('disbursement');
      } else {
        setActiveTab(tabParam === 'revisions' || tabParam === 'claims_loans' ? 'revisions_claims' : tabParam);
      }
    }
  }, [router, searchParams]);

  useDesktopCommandHandlers({
    new: () => setActiveTab('setup'),
    op6: () => setActiveTab('process'),
    op7: () => setActiveTab('disbursement'),
    op8: () => setActiveTab('attendance'),
    op9: () => setActiveTab('audit'),
  }, []);

  // Reactively set default tab once role resolves from context (handles late hydration)
  React.useEffect(() => {
    if (!searchParams?.get('tab')) {
      setActiveTab((prev: string) => (prev === 'employees' || prev === 'approvals' || prev === 'wizard' ? 'setup' : prev));
    }
  }, [isAdmin, isExecutive, searchParams]);

  const handleEditRequest = (id: string) => {
    setSalaryToEditId(id);
    setActiveTab('process');
  };

  const selectedUser = React.useMemo(() => {
    if (canScopeBranch && selectedUserIdForAdmin) {
      return allUsers.find((u: any) => u.uid === selectedUserIdForAdmin) || null;
    }
    return null;
  }, [canScopeBranch, selectedUserIdForAdmin, allUsers]);

  const isBabaAjapalUser =
    currentUser?.email?.toLowerCase() === 'babaajapalsingh@gmail.com' ||
    currentUserProfile?.email?.toLowerCase() === 'babaajapalsingh@gmail.com';

  const tabs = React.useMemo(() => {
    const can = (perm: string) => hasPermission(perm, currentUserRole, currentUserProfile?.assignedDuties);

    // Logical payroll lifecycle sequence:
    // 1. Setup & Configuration (Salary Structures, Shifts, Groups, Master Setup)
    // 2. Staff Data (Employee directory, bank accounts, designations)
    // 3. Attendance (Biometric logs, daily attendance register)
    // 4. Calculator (Monthly payroll calculation, earnings, deductions)
    // 5. My Drafts (Saved batch drafts pending review)
    // 6. Salary Audit (Historical payroll audit & analysis)
    // 7. Final Review & Approvals (Audit checks, principal & auditor approvals)
    // 8. Salary Disbursement (Bank evidence matching, UTRs, verified payment posting)
    // 9. Revisions & Claims (Arrears, loan recovery, claims)
    if (isAdmin) {
      return [
        { value: 'setup', label: 'Salary Setup', icon: Settings2 },
        { value: 'employees', label: 'Staff Data', icon: Users },
        { value: 'attendance', label: 'Attendance', icon: Clock },
        { value: 'process', label: 'Calculator', icon: Calculator },
        { value: 'drafts', label: 'My Drafts', icon: FileText },
        { value: 'interactive_sheet', label: 'Interactive Sheet', icon: FileSpreadsheet },
        { value: 'audit', label: 'Salary Audit', icon: BarChart3 },
        { value: 'review', label: 'Final Review', icon: ClipboardCheck },
        { value: 'disbursement', label: 'Salary Disbursement', icon: Landmark },
        { value: 'revisions_claims', label: 'Revisions & Claims', icon: TrendingUp },
      ];
    } else if (isBranch || isBabaAjapalUser) {
      return [
        { value: 'setup', label: 'Salary Setup', icon: Settings2 },
        { value: 'employees', label: 'Staff Data', icon: Users },
        { value: 'attendance', label: 'Attendance', icon: Clock },
        { value: 'process', label: 'Calculator', icon: Calculator },
        { value: 'drafts', label: 'My Drafts', icon: FileText },
        { value: 'interactive_sheet', label: 'Interactive Sheet', icon: FileSpreadsheet },
        { value: 'audit', label: 'Salary Audit', icon: BarChart3 },
        { value: 'review', label: 'Final Review', icon: ClipboardCheck },
        { value: 'disbursement', label: 'Salary Disbursement', icon: Landmark },
        { value: 'revisions_claims', label: 'Revisions & Claims', icon: TrendingUp },
      ];
    } else {
      return [
        { value: 'setup', label: 'Salary Setup', icon: Settings2 },
        can('canManageSalaryEmployees') && { value: 'employees', label: 'Staff Data', icon: Users },
        { value: 'attendance', label: 'Attendance', icon: Clock },
        can('canCalculateSalary') && { value: 'process', label: 'Calculator', icon: Calculator },
        can('canManageSalaryDrafts') && { value: 'drafts', label: 'My Drafts', icon: FileText },
        { value: 'interactive_sheet', label: 'Interactive Sheet', icon: FileSpreadsheet },
        can('canAccessSalaryReports') && { value: 'audit', label: 'Salary Audit', icon: BarChart3 },
        can('canManageSalaryApprovals') && { value: 'review', label: 'Final Review', icon: ClipboardCheck },
        { value: 'disbursement', label: 'Salary Disbursement', icon: Landmark },
        { value: 'revisions_claims', label: 'Revisions & Claims', icon: TrendingUp },
      ].filter(Boolean) as { value: string; label: string; icon: any }[];
    }
  }, [isAdmin, isBranch, isBabaAjapalUser, currentUserRole, currentUserProfile]);

  if (isLoading) {
    return (
      <div className="flex h-[60svh] w-full items-center justify-center">
        <div className="flex flex-col items-center gap-4 text-slate-900">
          <Loader2 className="h-10 w-10 animate-spin text-primary opacity-20" />
          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground animate-pulse">
            Initializing Salary Desk...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full space-y-4 animate-in fade-in duration-500 text-slate-900">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 border-b pb-4">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 text-primary font-black uppercase tracking-[0.2em] text-[8px] md:text-[10px]">
            <Wallet className="h-3 w-3" />
            SGPC Salary Desk · Institutional Payroll Platform
          </div>
          <h1 className="text-2xl font-black tracking-tight md:text-3xl text-slate-900 dark:text-slate-50">
            {isAdmin ? 'Salary Audit & Payroll' : 'Salary Desk (ਤਨਖਾਹ ਡੈਸਕ)'}
          </h1>
          <p className="text-muted-foreground font-medium text-xs md:text-sm">
            Manage institutional staff salaries, attendance deductions, allowances, and authorized disbursements.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="default"
            className="h-9 rounded-xl font-black text-xs gap-1.5 bg-gradient-to-r from-purple-700 to-indigo-700 text-white shadow-md hover:from-purple-800 hover:to-indigo-800 transition-all active:scale-95"
            onClick={() => setIsWizardModalOpen(true)}
          >
            <Sparkles className="h-3.5 w-3.5 text-amber-300" />
            <span>Payroll Run Wizard</span>
          </Button>

          <ImportSalaryDialog
            defaultMode="historical"
            trigger={
              <Button
                variant="outline"
                className="h-9 rounded-xl font-black text-xs gap-1.5 border-amber-600/40 text-amber-800 bg-amber-50/70 hover:bg-amber-100 shadow-sm transition-all active:scale-95 group"
              >
                <History className="h-4 w-4 text-amber-600 group-hover:scale-110 transition-transform" />
                <span>Import Previous Records</span>
              </Button>
            }
            onImportSuccess={() => {
              setActiveTab('process');
            }}
          />
          <ImportSalaryDialog
            onImportSuccess={() => {
              setActiveTab('process');
            }}
          />
          <ExportStaffExcelDialog />
          {canScopeBranch && (
            <div className="flex items-center gap-2 bg-white dark:bg-slate-900 p-1 rounded-xl border shadow-sm group">
              <div className="flex items-center gap-1 px-1.5">
                <Filter className="h-3 w-3 text-muted-foreground group-hover:text-primary transition-colors" />
                <span className="text-[8px] font-black uppercase text-muted-foreground">Scope:</span>
              </div>
              <Select
                value={selectedUserIdForAdmin || 'all-users'}
                onValueChange={(val: string) => setSelectedUserIdForAdmin(val === 'all-users' ? null : val)}
              >
                <SelectTrigger id="user-filter" className="w-[140px] border-none shadow-none h-7 bg-transparent font-bold text-xs text-slate-900">
                  <SelectValue placeholder="All Branches" />
                </SelectTrigger>
                <SelectContent className="rounded-xl shadow-2xl border-primary/10">
                  <SelectItem value="all-users" className="font-bold">Global View</SelectItem>
                  {safeNonAdminUsers.map((user: any) => (
                    <SelectItem key={user.uid} value={user.uid}>
                      {user.displayName || user.email} · {user.uid}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {selectedUserIdForAdmin && (
                <Button variant="ghost" size="icon" className="h-6 w-6 rounded-lg" onClick={() => setSelectedUserIdForAdmin(null)}>
                  <X className="h-3 w-3" />
                </Button>
              )}
            </div>
          )}
        </div>
      </div>

      <Alert variant="default" className="border-emerald-500/20 bg-emerald-50/50 rounded-xl text-slate-900 shadow-sm p-2.5">
        <AlertCircle className="h-3.5 w-3.5 text-emerald-600" />
        <AlertTitle className="text-[10px] font-black uppercase tracking-widest text-emerald-700">Institutional Notice</AlertTitle>
        <AlertDescription className="text-xs font-medium">
          Biometric attendance punches and approved leaves automatically synchronize into the monthly salary calculation engine.
        </AlertDescription>
      </Alert>

      {/* Guided Payroll Run Wizard Modal Overlay */}
      <Dialog open={isWizardModalOpen} onOpenChange={setIsWizardModalOpen}>
        <DialogContent className="max-w-4xl max-h-[92vh] overflow-y-auto rounded-3xl p-6 sm:p-8">
          <DialogHeader>
            <DialogTitle className="text-xl font-black flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-purple-600" />
              Payroll Run Automation Wizard
            </DialogTitle>
            <DialogDescription className="text-xs">
              Guided end-to-end processing: Attendance verification, Pre-payroll validation, Calculations, Audit approval, and Double-entry GL posting.
            </DialogDescription>
          </DialogHeader>
          <div className="pt-2">
            <PayrollRunWizard
              currentUserRole={currentUserRole}
              currentUserProfile={currentUserProfile}
              onComplete={() => {
                setIsWizardModalOpen(false);
                setActiveTab('review');
              }}
            />
          </div>
        </DialogContent>
      </Dialog>

      <Tabs value={activeTab} onValueChange={(val: string) => { setActiveTab(val); setSelectedSalaryId(null); }} className="w-full space-y-4">
        <div className="w-full overflow-x-auto no-scrollbar py-1">
          <TabsList aria-label="Salary Desk workspaces" className="h-13 w-max min-w-full justify-start flex-nowrap bg-slate-100/90 dark:bg-slate-800/90 p-1.5 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 flex items-center gap-1.5 backdrop-blur-md shadow-sm">
            {tabs.map((tab: any) => {
              const TabIcon = tab.icon;
              return (
                <TabsTrigger
                  key={tab.value}
                  value={tab.value}
                  className={cn(
                    "min-w-[125px] flex-none flex items-center justify-center gap-2.5 h-10 md:h-11 px-4 rounded-xl text-xs md:text-sm font-black transition-all",
                    "data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-md"
                  )}
                >
                  <div className={cn(
                    "h-7 w-7 rounded-lg flex items-center justify-center transition-all",
                    activeTab === tab.value ? "bg-primary text-white" : "bg-slate-200/70 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                  )}>
                    {TabIcon && <TabIcon className="h-4 w-4 md:h-4.5 md:w-4.5" />}
                  </div>
                  <span>{tab.label}</span>
                </TabsTrigger>
              );
            })}
          </TabsList>
        </div>

        <div className="pt-2">
          <TabsContent value="employees" className="m-0 focus-visible:ring-0">
            <EmployeesTab />
          </TabsContent>
          <TabsContent value="attendance" className="m-0 focus-visible:ring-0">
            <Tabs value={attendanceView} onValueChange={(view: string) => setAttendanceView(view as 'matrix' | 'sheet')} className="space-y-4">
              <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-gradient-to-r from-slate-50 via-white to-indigo-50/70 p-3 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-4 dark:border-slate-700 dark:from-slate-900 dark:via-slate-900 dark:to-indigo-950/30">
                <div className="space-y-1">
                  <h2 className="text-base font-black tracking-tight text-slate-900 dark:text-slate-50">Monthly Staff Attendance</h2>
                  <p className="text-xs text-slate-600 dark:text-slate-300">Review the attendance matrix or edit the interactive sheet before sending verified attendance to the salary calculator.</p>
                </div>
                <TabsList aria-label="Salary Desk attendance views" className="grid h-auto w-full grid-cols-2 gap-1 rounded-xl border bg-slate-100 p-1 sm:w-auto dark:bg-slate-800">
                  <TabsTrigger value="matrix" className="gap-2 rounded-lg px-3 py-2 text-xs font-bold data-[state=active]:bg-white data-[state=active]:shadow-sm dark:data-[state=active]:bg-slate-950">
                    <LayoutDashboard className="h-4 w-4" /> Attendance Matrix Grid
                  </TabsTrigger>
                  <TabsTrigger value="sheet" className="gap-2 rounded-lg px-3 py-2 text-xs font-bold data-[state=active]:bg-white data-[state=active]:shadow-sm dark:data-[state=active]:bg-slate-950">
                    <Users className="h-4 w-4" /> Individual Attendance
                  </TabsTrigger>
                </TabsList>
              </div>
              <TabsContent value="matrix" className="m-0 focus-visible:ring-0">
                <DetailedAttendanceReport />
              </TabsContent>
              <TabsContent value="sheet" className="m-0 focus-visible:ring-0">
                <IndividualAttendanceTab />
              </TabsContent>
            </Tabs>
          </TabsContent>
          <TabsContent value="process" className="m-0 focus-visible:ring-0">
            <SalaryTab salaryToEditId={salaryToEditId} setSalaryToEditId={setSalaryToEditId} />
          </TabsContent>
          <TabsContent value="drafts" className="m-0 focus-visible:ring-0">
            <DraftsTab onEdit={handleEditRequest} onRowClick={setSelectedSalaryId} selectedRowId={selectedSalaryId} />
          </TabsContent>
          <TabsContent value="interactive_sheet" className="m-0 focus-visible:ring-0">
            <InteractiveSalaryGlanceSheet />
          </TabsContent>
          <TabsContent value="review" className="m-0 focus-visible:ring-0">
            <FullReviewTab selectedUser={selectedUser} onEdit={handleEditRequest} onRowClick={setSelectedSalaryId} selectedRowId={selectedSalaryId} />
          </TabsContent>
          <TabsContent value="disbursement" className="m-0 focus-visible:ring-0">
            <SalaryDisbursementDesk />
          </TabsContent>
          <TabsContent value="approvals" className="m-0 focus-visible:ring-0">
            <FullReviewTab selectedUser={selectedUser} onEdit={handleEditRequest} onRowClick={setSelectedSalaryId} selectedRowId={selectedSalaryId} />
          </TabsContent>
          <TabsContent value="audit" className="m-0 focus-visible:ring-0">
            <SalaryAuditTab />
          </TabsContent>

          {/* Salary Setup is the authoritative first tab */}
          <TabsContent value="setup" className="m-0 focus-visible:ring-0">
            <SalarySetupTab />
          </TabsContent>
          <TabsContent value="revisions_claims" className="m-0 focus-visible:ring-0">
            <Tabs defaultValue="revisions" className="space-y-4">
              <TabsList className="rounded-xl">
                <TabsTrigger value="revisions">Salary Revisions & Arrears</TabsTrigger>
                <TabsTrigger value="claims">Claims, Loans & Final Settlement</TabsTrigger>
              </TabsList>
              <TabsContent value="revisions"><SalaryRevisionsDesk currentUserProfile={currentUserProfile} /></TabsContent>
              <TabsContent value="claims"><ClaimsLoansDesk currentUserProfile={currentUserProfile} /></TabsContent>
            </Tabs>
          </TabsContent>
        </div>
      </Tabs>
    </div>
  );
}
