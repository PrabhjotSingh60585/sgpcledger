'use client';

import * as React from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import SalaryTab from './salary-tab';
import EmployeesTab from './employees-tab';
import ManageTab from './manage-tab';
import { useData } from '@/context/data-context';
import FullReviewTab from './full-review-tab';
import ApplyTab from './apply-tab';
import AttendanceTab from './attendance-tab';
import ArrearsTab from './arrears-tab';
import AdvanceSalaryManagementTab from './advance-salary-management-tab';
import { UserProfile, Salary } from '@/lib/types';
import ApprovalsTab from './approvals-tab';
import DraftsTab from './drafts-tab';
import FinalSubmitTab from './final-submit-tab';
import { ImportSalaryDialog } from '@/components/salary/import-salary-dialog';
import Link from 'next/link';
import { Filter, X, FileText, ExternalLink, Banknote, Users, LayoutDashboard, Clock, Settings2, BarChart3, ClipboardCheck, AlertCircle, RefreshCw, Loader2, Lock, Calculator, ShieldCheck, Send, FileSpreadsheet } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import Image from 'next/image';
import { isPdf, openDocument } from '@/lib/utils';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';

export const dynamic = 'force-dynamic';

export default function SalaryManagementPage() {
  const { currentUserRole, allUsers, selectedUserIdForAdmin, setSelectedUserIdForAdmin, safeNonAdminUsers, currentUserProfile, salaries, getEntityName, getUserName, isLoading, currentUser } = useData();
  const isAdmin = currentUserRole === 'admin';
  const isBranch = currentUserRole === 'branch';
  const [activeTab, setActiveTab] = React.useState('employees');
  const [selectedSalaryId, setSelectedSalaryId] = React.useState<string | null>(null);
  
  const [salaryToEditId, setSalaryToEditId] = React.useState<string | null>(null);

  const handleEditRequest = (id: string) => {
    setSalaryToEditId(id);
    setActiveTab('process');
  };

  const selectedUser = React.useMemo(() => {
    if (isAdmin && selectedUserIdForAdmin) {
      return allUsers.find(u => u.uid === selectedUserIdForAdmin) || null;
    }
    return null;
  }, [isAdmin, selectedUserIdForAdmin, allUsers]);

  const isBabaAjapalUser = (currentUser?.email?.toLowerCase() === 'babaajapalsingh@gmail.com') || (currentUserProfile?.email?.toLowerCase() === 'babaajapalsingh@gmail.com');

  const tabs = React.useMemo(() => {
    const can = (perm: string) => !currentUserProfile?.assignedDuties || currentUserProfile?.assignedDuties[perm] !== false;

    // Only central administrators have access to Authorization Desk
    if (isAdmin) {
      return [
        { value: 'employees', label: 'Staff Data', icon: Users },
        { value: 'config', label: 'Logic Config', icon: Settings2 },
        { value: 'process', label: 'Calculator', icon: Calculator },
        { value: 'apply', label: 'Bulk Update', icon: LayoutDashboard },
        { value: 'attendance', label: 'Attendance', icon: Clock },
        { value: 'drafts', label: 'My Drafts', icon: FileText },
        { value: 'final-submit', label: 'Final Submit', icon: Send },
        { value: 'approvals', label: 'Authorization Desk', icon: ShieldCheck },
        { value: 'arrears', label: 'Arrears Ledger', icon: Banknote },
        { value: 'adv-reports', label: 'Analytics & Adv.', icon: BarChart3 },
        { value: 'review', label: 'Review Hub', icon: ClipboardCheck },
      ];
    } else if (isBranch || isBabaAjapalUser) {
      return [
        { value: 'employees', label: 'Staff Data', icon: Users },
        { value: 'config', label: 'Logic Config', icon: Settings2 },
        { value: 'process', label: 'Calculator', icon: Calculator },
        { value: 'apply', label: 'Bulk Update', icon: LayoutDashboard },
        { value: 'attendance', label: 'Attendance', icon: Clock },
        { value: 'drafts', label: 'My Drafts', icon: FileText },
        { value: 'final-submit', label: 'Final Submit', icon: Send },
        { value: 'approvals', label: 'Status Tracking', icon: ClipboardCheck },
        { value: 'arrears', label: 'Arrears Ledger', icon: Banknote },
        { value: 'adv-reports', label: 'Analytics & Reports', icon: BarChart3 },
        { value: 'review', label: 'Review Hub', icon: ClipboardCheck },
      ];
    } else {
      return [
        (can('canManageEmployees') || can('canManageSalary') || can('canManageAttendance')) && { value: 'employees', label: 'Staff Data', icon: Users },
        can('canManageSalaryConfig') && { value: 'config', label: 'Logic Config', icon: Settings2 },
        can('canProcessSalary') && { value: 'process', label: 'Calculator', icon: Calculator },
        can('canApplyBulkSettings') && { value: 'apply', label: 'Bulk Update', icon: LayoutDashboard },
        can('canManageAttendance') && { value: 'attendance', label: 'Attendance', icon: Clock },
        can('canManageSalaryDrafts') && { value: 'drafts', label: 'My Drafts', icon: FileText },
        { value: 'final-submit', label: 'Final Submit', icon: Send },
        can('canAccessSalaryReports') && { value: 'adv-reports', label: 'Reports', icon: BarChart3 },
        can('canManageSalaryApprovals') && { value: 'approvals', label: 'Status Tracking', icon: ClipboardCheck },
        { value: 'arrears', label: 'Arrears Ledger', icon: Banknote },
        { value: 'review', label: 'Review Hub', icon: ClipboardCheck },
      ].filter(Boolean) as { value: string; label: string; icon: any }[];
    }
  }, [isAdmin, isBranch, isBabaAjapalUser, currentUserProfile]);

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
        if (e.altKey && !isNaN(Number(e.key))) {
            const index = Number(e.key) - 1;
            if (tabs[index]) {
                e.preventDefault();
                setActiveTab(tabs[index].value);
            }
        }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [tabs]);

  if (isLoading) {
    return (
        <div className="flex h-[60svh] w-full items-center justify-center">
            <div className="flex flex-col items-center gap-4 text-slate-900">
                <Loader2 className="h-10 w-10 animate-spin text-primary opacity-20" />
                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground animate-pulse">Initializing Data Stream...</p>
            </div>
        </div>
    );
  }

  return (
    <div className="space-y-6 md:space-y-10 animate-in fade-in duration-500 max-w-[1600px] mx-auto text-slate-900">
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-6">
        <div className="space-y-1">
            <div className="flex items-center gap-2 text-primary font-black uppercase tracking-[0.2em] text-[8px] md:text-[10px]">
                <Banknote className="h-3 w-3" />
                Payroll Control Center
            </div>
            <h1 className="text-3xl font-black tracking-tighter md:text-5xl lg:text-6xl text-slate-900 dark:text-slate-50">
            {isAdmin ? 'Salary Audit' : 'Salary Desk'}
            </h1>
            <p className="text-muted-foreground font-medium text-base md:text-lg">
                Precision payroll management and institutional audit controls.
            </p>
        </div>
        
        <div className="flex flex-wrap items-center gap-3">
            <ImportSalaryDialog
                onImportSuccess={() => {
                    setActiveTab('drafts');
                }}
            />
            <Link href="/dashboard/salary/salary-bill">
                <Button variant="outline" className="h-10 md:h-11 rounded-2xl border-emerald-300/60 bg-emerald-50/60 hover:bg-emerald-100/80 text-emerald-900 dark:text-emerald-300 font-bold text-xs flex items-center gap-2 shadow-sm">
                    <FileSpreadsheet className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    <span>Salary Bill (PDF / Excel)</span>
                </Button>
            </Link>
            {isAdmin && (
                <div className="flex items-center gap-2 bg-white dark:bg-slate-900 p-1.5 rounded-2xl border shadow-sm group">
                    <div className="flex items-center gap-2 px-2">
                        <Filter className="h-3 md:h-4 w-3 md:w-4 text-muted-foreground group-hover:text-primary transition-colors" />
                        <span className="text-[8px] md:text-[10px] font-black uppercase text-muted-foreground">Scope:</span>
                    </div>
                    <Select
                        value={selectedUserIdForAdmin || 'all-users'}
                        onValueChange={(val) => setSelectedUserIdForAdmin(val === 'all-users' ? null : val)}
                    >
                        <SelectTrigger id="user-filter" className="w-[150px] md:w-[200px] border-none shadow-none h-8 md:h-9 bg-transparent font-bold text-xs md:text-sm text-slate-900">
                            <SelectValue placeholder="All Branches" />
                        </SelectTrigger>
                        <SelectContent className="rounded-xl shadow-2xl border-primary/10">
                            <SelectItem value="all-users" className="font-bold">Global View</SelectItem>
                            {safeNonAdminUsers.map(user => (
                                <SelectItem key={user.uid} value={user.uid}>
                                    {user.displayName || user.email}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    {selectedUserIdForAdmin && (
                        <Button variant="ghost" size="icon" className="h-7 md:h-8 w-7 md:w-8 rounded-xl" onClick={() => setSelectedUserIdForAdmin(null)}>
                            <X className="h-3 md:h-4 w-3 md:w-4" />
                        </Button>
                    )}
                </div>
            )}
        </div>
      </div>

      <Alert variant="default" className="border-orange-500/20 bg-orange-50/50 rounded-xl md:rounded-2xl text-slate-900 shadow-sm p-3 md:p-4">
          <AlertCircle className="h-3.5 md:h-4 w-3.5 md:w-4 text-orange-600" />
          <AlertTitle className="text-[10px] md:text-xs font-black uppercase tracking-widest text-orange-700">Institutional Notice</AlertTitle>
          <AlertDescription className="text-xs md:text-sm font-medium">
              Calculations for direct pay staff assume full proration against monthly working days.
          </AlertDescription>
      </Alert>

      <Tabs value={activeTab} onValueChange={(val) => { setActiveTab(val); setSelectedSalaryId(null); }} className="space-y-6 md:space-y-10">
        <div className="relative">
            <div className="absolute top-1/2 left-0 w-full h-px bg-muted -translate-y-1/2 -z-10" />
            <TabsList className="bg-transparent h-auto w-full flex flex-wrap justify-center md:justify-between gap-2 md:gap-4 p-0">
                {tabs.map((tab, idx) => (
                    <TabsTrigger 
                        key={tab.value} 
                        value={tab.value}
                        className={cn(
                            "flex-1 min-w-[100px] md:min-w-[140px] flex flex-col items-center gap-1.5 md:gap-2 bg-white dark:bg-slate-900 border-2 p-2.5 md:p-4 rounded-xl md:rounded-2xl transition-all duration-300 shadow-sm",
                            "data-[state=active]:border-primary data-[state=active]:bg-primary/5 data-[state=active]:shadow-lg data-[state=active]:-translate-y-1 md:data-[state=active]:-translate-y-1.5",
                            "hover:border-primary hover:bg-primary/10 hover:shadow-md hover:-translate-y-0.5 md:hover:-translate-y-1"
                        )}
                    >
                        <div className={cn(
                            "h-8 w-8 md:h-10 md:w-10 rounded-lg md:rounded-xl flex items-center justify-center transition-all duration-300",
                            activeTab === tab.value ? "bg-primary text-white scale-105 md:scale-110 shadow-lg" : "bg-muted text-muted-foreground group-hover:bg-primary/20"
                        )}>
                            {tab.icon && <tab.icon className="h-4 w-4 md:h-5 md:w-5" />}
                        </div>
                        <div className="flex flex-col items-center">
                            <span className="text-[9px] md:text-xs font-black uppercase tracking-tight">{tab.label}</span>
                            <span className="hidden md:inline text-[8px] font-black opacity-30 mt-0.5">Alt + {idx + 1}</span>
                        </div>
                    </TabsTrigger>
                ))}
            </TabsList>
        </div>

        <div className="pt-2">
            <TabsContent value="config" className="m-0 focus-visible:ring-0">
                <ManageTab />
            </TabsContent>
            <TabsContent value="employees" className="m-0 focus-visible:ring-0">
                <EmployeesTab />
            </TabsContent>
            <TabsContent value="apply" className="m-0 focus-visible:ring-0">
                <ApplyTab />
            </TabsContent>
            <TabsContent value="process" className="m-0 focus-visible:ring-0">
                <SalaryTab salaryToEditId={salaryToEditId} setSalaryToEditId={setSalaryToEditId} />
            </TabsContent>
            <TabsContent value="drafts" className="m-0 focus-visible:ring-0">
                <DraftsTab onEdit={handleEditRequest} onRowClick={setSelectedSalaryId} selectedRowId={selectedSalaryId} />
            </TabsContent>
            <TabsContent value="attendance" className="m-0 focus-visible:ring-0">
                <AttendanceTab />
            </TabsContent>
            <TabsContent value="final-submit" className="m-0 focus-visible:ring-0">
                <FinalSubmitTab navigateToTab={setActiveTab} />
            </TabsContent>
            <TabsContent value="approvals" className="m-0 focus-visible:ring-0">
                <ApprovalsTab navigateToTab={setActiveTab} onRowClick={setSelectedSalaryId} selectedRowId={selectedSalaryId}/>
            </TabsContent>
            <TabsContent value="review" className="m-0 focus-visible:ring-0">
                <FullReviewTab selectedUser={selectedUser} onEdit={handleEditRequest} onRowClick={setSelectedSalaryId} selectedRowId={selectedSalaryId}/>
            </TabsContent>
            <TabsContent value="adv-reports" className="m-0 focus-visible:ring-0">
                <AdvanceSalaryManagementTab />
            </TabsContent>
            <TabsContent value="arrears" className="m-0 focus-visible:ring-0">
                <ArrearsTab />
            </TabsContent>
        </div>
      </Tabs>
    </div>
  );
}
