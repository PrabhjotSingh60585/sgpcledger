'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { SalaryDesk3Workspace } from '@/components/salary/salary-desk-3-workspace';
import { ImportSalaryDialog } from '@/components/salary/import-salary-dialog';
import { ExportStaffExcelDialog } from '@/components/salary/export-staff-excel-dialog';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';
import { Wallet, History, Filter, X, AlertCircle, Loader2 } from 'lucide-react';
import { useSearchParams, useRouter } from 'next/navigation';

export const dynamic = 'force-dynamic';

function mapTabToWorkspace(tab: string | null | undefined): string {
  if (!tab) return 'payroll';
  const t = tab.toLowerCase().trim();
  if (['process', 'drafts', 'employees', 'attendance', 'attendance-spreadsheet', 'calculator', 'payroll'].includes(t)) {
    return 'payroll';
  }
  if (['setup', 'config', 'apply', 'structure', 'increments', 'revisions', 'roster'].includes(t)) {
    return 'setup';
  }
  if (['claims', 'loans', 'settlements', 'advances', 'claims_loans', 'fnf'].includes(t)) {
    return 'claims_loans';
  }
  if (['audit', 'review', 'approvals', 'exceptions', 'validation'].includes(t)) {
    return 'audit';
  }
  if (['reports', 'bank', 'neft', 'acquittance', 'returns'].includes(t)) {
    return 'reports';
  }
  return 'payroll';
}

export default function SalaryManagementPage() {
  const {
    currentUserRole,
    allUsers,
    selectedUserIdForAdmin,
    setSelectedUserIdForAdmin,
    safeNonAdminUsers,
    currentUserProfile,
    salaries,
    isLoading,
  } = useData();

  const searchParams = useSearchParams();
  const router = useRouter();
  const isAdmin = currentUserRole === 'admin';
  const isExecutive = currentUserRole === 'executive';
  const canScopeBranch = isAdmin || isExecutive;

  const initialTabFromUrl = searchParams?.get('tab');
  const [activeTab, setActiveTab] = React.useState<string>(() => mapTabToWorkspace(initialTabFromUrl));
  const [selectedSalaryId, setSelectedSalaryId] = React.useState<string | null>(null);
  const [salaryToEditId, setSalaryToEditId] = React.useState<string | null>(null);

  // Sync active tab if URL query changes
  React.useEffect(() => {
    const tabParam = searchParams?.get('tab');
    if (tabParam) {
      if (tabParam === 'gmail_integration') {
        router.replace('/dashboard/communication?tab=email_integration');
      } else if (tabParam === 'pending-salary' || tabParam === 'pending_salary' || tabParam === 'pending') {
        router.replace('/dashboard/reports/pending-salaries');
      } else {
        setActiveTab(mapTabToWorkspace(tabParam));
      }
    }
  }, [router, searchParams]);

  const handleTabChange = (newTab: string) => {
    setActiveTab(newTab);
    router.replace(`/dashboard/salary?tab=${newTab}`, { scroll: false });
  };

  const selectedUser = React.useMemo(() => {
    if (canScopeBranch && selectedUserIdForAdmin) {
      return allUsers.find((u: any) => u.uid === selectedUserIdForAdmin) || null;
    }
    return null;
  }, [canScopeBranch, selectedUserIdForAdmin, allUsers]);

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
            SGPC Salary Desk 3.0 · Enterprise Payroll Control
          </div>
          <h1 className="text-2xl font-black tracking-tight md:text-3xl text-slate-900 dark:text-slate-50">
            {isAdmin ? 'Salary Audit & Payroll' : 'Salary Desk (ਤਨਖਾਹ ਡੈਸਕ)'}
          </h1>
          <p className="text-muted-foreground font-medium text-xs md:text-sm">
            Automated monthly payroll runs, salary revision logs, claims & loan recoveries, and audit compliance.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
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
              setActiveTab('payroll');
            }}
          />
          <ImportSalaryDialog
            onImportSuccess={() => {
              setActiveTab('payroll');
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
          Biometric attendance punches and approved leaves automatically synchronize into the monthly payroll calculation engine.
        </AlertDescription>
      </Alert>

      {/* Salary Desk 3.0 Master Workspace */}
      <SalaryDesk3Workspace
        activeTab={activeTab}
        onTabChange={handleTabChange}
        currentUserRole={currentUserRole}
        currentUserProfile={currentUserProfile}
        selectedUser={selectedUser}
        employees={safeNonAdminUsers}
        salaries={salaries}
        salaryToEditId={salaryToEditId}
        setSalaryToEditId={setSalaryToEditId}
        selectedSalaryId={selectedSalaryId}
        setSelectedSalaryId={setSelectedSalaryId}
      />
    </div>
  );
}
