'use client';

import * as React from 'react';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { 
    Download, 
    FileSpreadsheet, 
    FileText, 
    BarChart3, 
    CalendarDays, 
    CheckCircle2, 
    ClipboardList, 
    BookCheck, 
    Hourglass, 
    Landmark, 
    Wallet, 
    PiggyBank, 
    Filter, 
    Brush, 
    Coins, 
    X, 
    Users, 
    ClipboardCheck, 
    TrendingUp, 
    ShieldCheck, 
    AlertTriangle, 
    ArrowUpRight, 
    Search, 
    Send, 
    Fingerprint, 
    GraduationCap, 
    Receipt, 
    Warehouse, 
    Building2, 
    Sparkles, 
    Scale, 
    Sliders, 
    Layers, 
    BookOpen, 
    FileCheck2, 
    Lock, 
    HelpCircle 
} from "lucide-react";
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useData } from '@/context/data-context';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { REPORT_REGISTRY, getReportDefinition } from '@/lib/report-designer/report-registry';
import { ReportDefinition } from '@/lib/report-designer/template-types';
import { UniversalReportViewerDialog } from './universal-report-viewer-dialog';
import { ReportDesignerClient } from '@/app/dashboard/school-customization/report-designer-client';

// Map icon names to Lucide icons
function getIconForCategory(catId: string) {
  switch (catId) {
    case 'acc':
    case 'accounting':
      return Scale;
    case 'fee':
    case 'fee_management':
      return Receipt;
    case 'budget':
    case 'advance':
    case 'grant':
    case 'budget_management':
      return Coins;
    case 'salary':
    case 'staff':
    case 'salary_payroll':
    case 'staff_hr':
      return Wallet;
    case 'purchase':
    case 'stock':
    case 'asset':
    case 'purchase_expenses':
      return Warehouse;
    case 'bank':
    case 'banking':
      return Landmark;
    case 'acad':
    case 'academic_management':
      return BookOpen;
    case 'student':
    case 'students_admissions':
      return GraduationCap;
    case 'admin':
    case 'admin_audit':
      return Send;
    case 'sec':
      return ShieldCheck;
    case 'exec':
      return Building2;
    default:
      return FileText;
  }
}

export default function ReportsMasterPage() {
  const {
    currentUser,
    currentUserRole,
    currentUserProfile,
    allUsers,
    selectedUserIdForAdmin,
    safeNonAdminUsers,
    setSelectedUserIdForAdmin,
    currentBranchId,
    isSuperAdmin,
    isExecutive,
    isHeadOffice,
  } = useData();

  const searchParams = useSearchParams();
  const initialCategory = searchParams.get('category');
  const initialTab = searchParams.get('tab') || 'overview';

  const [activeTab, setActiveTab] = React.useState<string>(initialTab);
  const [searchQuery, setSearchQuery] = React.useState<string>('');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = React.useState<string>('all');
  const [selectedReportForViewer, setSelectedReportForViewer] = React.useState<ReportDefinition | null>(null);
  const [isViewerOpen, setIsViewerOpen] = React.useState<boolean>(false);
  const [designerReportId, setDesignerReportId] = React.useState<string>('accounting_general_ledger');

  const isAdmin = currentUserRole === 'admin' || isSuperAdmin || isExecutive || isHeadOffice;
  const isCentralAdmin = isSuperAdmin || isExecutive || isHeadOffice;

  // Active branch context
  const effectiveBranchId = selectedUserIdForAdmin || currentBranchId || currentUserProfile?.branchId || 'global';

  // Group reports by category prefix & module
  const categorizedReports = React.useMemo(() => {
    const list = REPORT_REGISTRY || [];
    return {
      all: list,
      financial: list.filter((r) =>
        r.id.startsWith('acc_') ||
        r.id.startsWith('fee_') ||
        r.id.startsWith('budget_') ||
        r.id.startsWith('advance_') ||
        r.id.startsWith('grant_') ||
        r.id.startsWith('purchase_') ||
        r.id.startsWith('stock_') ||
        r.id.startsWith('asset_') ||
        r.id.startsWith('vendor_') ||
        r.id.startsWith('bank_') ||
        r.id.startsWith('salary_') ||
        ['accounting', 'fee_management', 'budget_management', 'purchase_expenses', 'banking', 'salary_payroll'].includes(r.moduleId)
      ),
      academic: list.filter((r) =>
        r.id.startsWith('acad_') ||
        r.id.startsWith('student_') ||
        r.id.startsWith('staff_') ||
        ['academic_management', 'students_admissions', 'staff_hr'].includes(r.moduleId)
      ),
      auditExecutive: list.filter((r) =>
        r.id.startsWith('admin_') ||
        r.id.startsWith('sec_') ||
        r.id.startsWith('exec_') ||
        r.moduleId === 'admin_audit'
      ),
      multiBranch: list.filter((r) => r.id.startsWith('exec_')),
    };
  }, []);

  // Filtered reports based on active tab and search query
  const displayedReports = React.useMemo(() => {
    let baseList = categorizedReports.all;
    if (activeTab === 'financial') baseList = categorizedReports.financial;
    else if (activeTab === 'academic') baseList = categorizedReports.academic;
    else if (activeTab === 'executive') baseList = categorizedReports.auditExecutive;

    return baseList.filter((r) => {
      // Category chip filter
      if (selectedCategoryFilter !== 'all') {
        const catMatch = r.id.startsWith(selectedCategoryFilter) || r.moduleId === selectedCategoryFilter;
        if (!catMatch) return false;
      }

      // Role check for multi-branch executive reports
      if (r.id.startsWith('exec_') && !isCentralAdmin) {
        return false;
      }

      // Search query
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase().trim();
      return (
        r.title.toLowerCase().includes(q) ||
        (r.punjabiTitle && r.punjabiTitle.toLowerCase().includes(q)) ||
        r.description.toLowerCase().includes(q) ||
        r.moduleName.toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q)
      );
    });
  }, [activeTab, categorizedReports, selectedCategoryFilter, searchQuery, isCentralAdmin]);

  const handleOpenReportViewer = (report: ReportDefinition) => {
    setSelectedReportForViewer(report);
    setIsViewerOpen(true);
  };

  const handleOpenInDesigner = (reportId: string) => {
    setDesignerReportId(reportId);
    setActiveTab('designer');
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-500 max-w-[1680px] mx-auto text-slate-900 dark:text-slate-100 pb-20 px-2 sm:px-4">
      {/* Universal Report Viewer Dialog */}
      <UniversalReportViewerDialog
        report={selectedReportForViewer}
        isOpen={isViewerOpen}
        onClose={() => setIsViewerOpen(false)}
        onOpenDesigner={handleOpenInDesigner}
      />

      {/* Top Header */}
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6 border-b border-slate-200/80 dark:border-slate-800 pb-6">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-primary font-black uppercase tracking-[0.25em] text-[10px]">
            <ClipboardCheck className="h-4 w-4" />
            SGPC LEDGER · INSTITUTIONAL REPORTING DESK
          </div>
          <h1 className="text-3xl md:text-5xl font-black tracking-tight text-foreground flex items-center gap-3">
            Reports Centre
            <Badge variant="outline" className="text-xs font-black px-2.5 py-0.5 rounded-full border-primary/30 text-primary">
              178 Reports
            </Badge>
          </h1>
          <p className="text-muted-foreground font-medium text-xs md:text-sm max-w-3xl leading-relaxed">
            Central institutional reporting authority for SGPC Directorate of Education. Live ERP synchronization, standard and custom PDF/Excel outputs, double-entry audit trails, and multi-branch performance analytics.
          </p>
        </div>

        {/* Global Controls & Branch Focus */}
        <div className="flex flex-wrap items-center gap-3">
          {isAdmin && (
            <div className="flex items-center gap-2 bg-white/80 dark:bg-slate-900/80 p-2 px-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm backdrop-blur-md">
              <Building2 className="h-4 w-4 text-primary" />
              <div className="grid gap-0.5">
                <span className="text-[9px] font-black uppercase tracking-wider text-muted-foreground">Branch Context</span>
                <Select
                  value={selectedUserIdForAdmin || 'all-users'}
                  onValueChange={(val) => setSelectedUserIdForAdmin(val === 'all-users' ? null : val)}
                >
                  <SelectTrigger className="w-[200px] border-none bg-slate-100/80 dark:bg-slate-800/80 rounded-xl font-bold h-8 text-xs text-foreground">
                    <SelectValue placeholder="All Branches" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl shadow-2xl border-primary/10">
                    <SelectItem value="all-users" className="font-bold text-primary">Consolidated (All Branches)</SelectItem>
                    {safeNonAdminUsers.map((user) => (
                      <SelectItem key={user.uid} value={user.uid}>
                        {user.displayName || user.email}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {selectedUserIdForAdmin && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 rounded-lg"
                  onClick={() => setSelectedUserIdForAdmin(null)}
                >
                  <X className="h-3 w-3" />
                </Button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Strict 5-Tab Navigation Interface */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full space-y-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b pb-4">
          <TabsList className="bg-slate-100/90 dark:bg-slate-800/90 p-1.5 rounded-2xl h-auto flex flex-wrap gap-1 border border-slate-200 dark:border-slate-700">
            <TabsTrigger
              value="overview"
              className="rounded-xl font-black text-xs px-4 py-2.5 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground gap-2 transition-all"
            >
              <BarChart3 className="h-4 w-4" />
              1. Reports Dashboard
            </TabsTrigger>
            <TabsTrigger
              value="financial"
              className="rounded-xl font-black text-xs px-4 py-2.5 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground gap-2 transition-all"
            >
              <Scale className="h-4 w-4" />
              2. Financial Reports
              <Badge variant="secondary" className="ml-1 text-[10px] h-4 px-1.5 py-0 font-bold">62</Badge>
            </TabsTrigger>
            <TabsTrigger
              value="academic"
              className="rounded-xl font-black text-xs px-4 py-2.5 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground gap-2 transition-all"
            >
              <GraduationCap className="h-4 w-4" />
              3. Academic & Institutional
              <Badge variant="secondary" className="ml-1 text-[10px] h-4 px-1.5 py-0 font-bold">36</Badge>
            </TabsTrigger>
            <TabsTrigger
              value="executive"
              className="rounded-xl font-black text-xs px-4 py-2.5 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground gap-2 transition-all"
            >
              <ShieldCheck className="h-4 w-4" />
              4. Audit & Executive
              <Badge variant="secondary" className="ml-1 text-[10px] h-4 px-1.5 py-0 font-bold">24</Badge>
            </TabsTrigger>
            <TabsTrigger
              value="designer"
              className="rounded-xl font-black text-xs px-4 py-2.5 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground gap-2 transition-all"
            >
              <Sliders className="h-4 w-4" />
              5. Report Designer & Saved
            </TabsTrigger>
          </TabsList>

          {/* Search Box on tabs 1-4 */}
          {activeTab !== 'designer' && (
            <div className="relative w-full md:w-80">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder="Search all 178 reports..."
                className="pl-9 h-10 rounded-xl bg-slate-100/80 dark:bg-slate-800/80 border-none font-bold text-xs"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* ================================================================= */}
        {/* TAB 1: REPORTS DASHBOARD */}
        {/* ================================================================= */}
        <TabsContent value="overview" className="space-y-8 focus:outline-none">
          {/* Quick Stats Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-4">
            <Card className="rounded-2xl border-primary/20 bg-primary/5 p-4 space-y-1">
              <span className="text-[10px] font-black uppercase text-muted-foreground tracking-wider">Total Reports</span>
              <div className="text-2xl font-black text-primary">178 Available</div>
              <span className="text-[10px] text-muted-foreground font-medium">100% ERP Data Ready</span>
            </Card>

            <Card className="rounded-2xl border-emerald-500/20 bg-emerald-500/5 p-4 space-y-1">
              <span className="text-[10px] font-black uppercase text-muted-foreground tracking-wider">Financial Suite</span>
              <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400">62 Reports</div>
              <span className="text-[10px] text-muted-foreground font-medium">Tally, Fees, Budget, Bank</span>
            </Card>

            <Card className="rounded-2xl border-blue-500/20 bg-blue-500/5 p-4 space-y-1">
              <span className="text-[10px] font-black uppercase text-muted-foreground tracking-wider">Academics & HR</span>
              <div className="text-2xl font-black text-blue-600 dark:text-blue-400">36 Reports</div>
              <span className="text-[10px] text-muted-foreground font-medium">Exams, Students, Staff</span>
            </Card>

            <Card className="rounded-2xl border-amber-500/20 bg-amber-500/5 p-4 space-y-1">
              <span className="text-[10px] font-black uppercase text-muted-foreground tracking-wider">Audit & Security</span>
              <div className="text-2xl font-black text-amber-600 dark:text-amber-400">24 Reports</div>
              <span className="text-[10px] text-muted-foreground font-medium">Compliance, 2FA, Multi-Br</span>
            </Card>

            <Card className="rounded-2xl border-purple-500/20 bg-purple-500/5 p-4 space-y-1 col-span-2 sm:col-span-1">
              <span className="text-[10px] font-black uppercase text-muted-foreground tracking-wider">Report Designer</span>
              <div className="text-2xl font-black text-purple-600 dark:text-purple-400">Active</div>
              <span className="text-[10px] text-muted-foreground font-medium">Custom PDF & Excel</span>
            </Card>
          </div>

          {/* Quick Category Filter Pills */}
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant={selectedCategoryFilter === 'all' ? 'default' : 'outline'}
              size="sm"
              className="rounded-xl text-xs font-bold h-8"
              onClick={() => setSelectedCategoryFilter('all')}
            >
              All Categories ({REPORT_REGISTRY.length})
            </Button>
            <Button
              variant={selectedCategoryFilter === 'acc_' ? 'default' : 'outline'}
              size="sm"
              className="rounded-xl text-xs font-bold h-8"
              onClick={() => setSelectedCategoryFilter('acc_')}
            >
              Accounting & Tally
            </Button>
            <Button
              variant={selectedCategoryFilter === 'fee_' ? 'default' : 'outline'}
              size="sm"
              className="rounded-xl text-xs font-bold h-8"
              onClick={() => setSelectedCategoryFilter('fee_')}
            >
              Fee & Revenue
            </Button>
            <Button
              variant={selectedCategoryFilter === 'budget_' ? 'default' : 'outline'}
              size="sm"
              className="rounded-xl text-xs font-bold h-8"
              onClick={() => setSelectedCategoryFilter('budget_')}
            >
              Budget & Grants
            </Button>
            <Button
              variant={selectedCategoryFilter === 'salary_' ? 'default' : 'outline'}
              size="sm"
              className="rounded-xl text-xs font-bold h-8"
              onClick={() => setSelectedCategoryFilter('salary_')}
            >
              Salary & Attendance
            </Button>
            <Button
              variant={selectedCategoryFilter === 'acad_' ? 'default' : 'outline'}
              size="sm"
              className="rounded-xl text-xs font-bold h-8"
              onClick={() => setSelectedCategoryFilter('acad_')}
            >
              Academics & Exams
            </Button>
            <Button
              variant={selectedCategoryFilter === 'student_' ? 'default' : 'outline'}
              size="sm"
              className="rounded-xl text-xs font-bold h-8"
              onClick={() => setSelectedCategoryFilter('student_')}
            >
              Students & Admissions
            </Button>
            <Button
              variant={selectedCategoryFilter === 'bank_' ? 'default' : 'outline'}
              size="sm"
              className="rounded-xl text-xs font-bold h-8"
              onClick={() => setSelectedCategoryFilter('bank_')}
            >
              Banking & BRS
            </Button>
            <Button
              variant={selectedCategoryFilter === 'sec_' ? 'default' : 'outline'}
              size="sm"
              className="rounded-xl text-xs font-bold h-8"
              onClick={() => setSelectedCategoryFilter('sec_')}
            >
              Security & Approvals
            </Button>
          </div>

          {/* Grid of Report Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {displayedReports.map((report) => {
              const IconComp = getIconForCategory(report.id.slice(0, 4));
              const isWide = (report.fields || []).length > 6;

              return (
                <Card
                  key={report.id}
                  className="group hover:shadow-xl transition-all duration-300 rounded-3xl border-primary/10 hover:border-primary/30 overflow-hidden bg-white/70 dark:bg-slate-900/70 backdrop-blur-md border-2 flex flex-col justify-between"
                >
                  <CardHeader className="pb-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="h-10 w-10 rounded-2xl bg-primary/10 text-primary flex items-center justify-center group-hover:bg-primary group-hover:text-white group-hover:scale-105 transition-all shadow-sm">
                        <IconComp className="h-5 w-5" />
                      </div>
                      <div className="flex items-center gap-1">
                        <Badge variant="outline" className="text-[9px] font-black uppercase px-2 h-5 border-primary/20 text-primary bg-primary/5">
                          {report.moduleName || 'ERP'}
                        </Badge>
                        <Badge variant="secondary" className="text-[9px] font-black uppercase px-2 h-5">
                          {isWide ? 'LANDSCAPE' : 'PORTRAIT'}
                        </Badge>
                      </div>
                    </div>

                    <div>
                      <CardTitle className="text-sm font-black tracking-tight group-hover:text-primary transition-colors leading-snug line-clamp-1">
                        {report.title}
                      </CardTitle>
                      {report.punjabiTitle && (
                        <span className="text-[11px] font-semibold text-muted-foreground font-gurmukhi line-clamp-1">
                          {report.punjabiTitle}
                        </span>
                      )}
                    </div>

                    <CardDescription className="text-xs font-medium leading-relaxed line-clamp-2 h-9 text-muted-foreground">
                      {report.description}
                    </CardDescription>
                  </CardHeader>

                  <CardContent className="pt-2 flex items-center gap-2">
                    <Button
                      variant="default"
                      size="sm"
                      className="flex-1 h-9 rounded-xl font-bold text-xs justify-between group-hover:bg-primary transition-all"
                      onClick={() => handleOpenReportViewer(report)}
                    >
                      <span>View Live Report</span>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="outline"
                      size="icon"
                      className="h-9 w-9 rounded-xl border-primary/20 hover:bg-primary/10 shrink-0"
                      title="Open in Report Designer"
                      onClick={() => handleOpenInDesigner(report.id)}
                    >
                      <Sliders className="h-3.5 w-3.5 text-primary" />
                    </Button>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          {displayedReports.length === 0 && (
            <div className="text-center py-20 border-2 border-dashed rounded-3xl space-y-3 bg-muted/10">
              <FileText className="h-12 w-12 text-muted-foreground/30 mx-auto" />
              <div className="space-y-1">
                <h4 className="text-sm font-black uppercase">No Matching Reports Found</h4>
                <p className="text-xs text-muted-foreground">Try adjusting your search query or reset the category filter.</p>
              </div>
              <Button
                variant="outline"
                size="sm"
                className="rounded-xl font-bold text-xs"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategoryFilter('all');
                }}
              >
                Reset Filters
              </Button>
            </div>
          )}
        </TabsContent>

        {/* ================================================================= */}
        {/* TAB 2: FINANCIAL REPORTS */}
        {/* ================================================================= */}
        <TabsContent value="financial" className="space-y-8 focus:outline-none">
          <div className="flex items-center justify-between border-b pb-3">
            <div>
              <h2 className="text-lg font-black tracking-tight text-foreground uppercase">
                Financial Reports Suite
              </h2>
              <p className="text-xs text-muted-foreground">
                Accounting, Tally ERP Integration, Fee Collections, Budgets, Purchases, Bank Reconciliation, and Payroll.
              </p>
            </div>
            <Badge variant="outline" className="text-xs font-black border-emerald-500/30 text-emerald-600 dark:text-emerald-400">
              {displayedReports.length} Reports
            </Badge>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {displayedReports.map((report) => {
              const IconComp = getIconForCategory(report.id.slice(0, 4));
              return (
                <Card
                  key={report.id}
                  className="group hover:shadow-xl transition-all duration-300 rounded-3xl border-emerald-500/10 hover:border-emerald-500/30 overflow-hidden bg-white/70 dark:bg-slate-900/70 backdrop-blur-md border-2 flex flex-col justify-between"
                >
                  <CardHeader className="pb-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="h-10 w-10 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center group-hover:bg-emerald-600 group-hover:text-white group-hover:scale-105 transition-all shadow-sm">
                        <IconComp className="h-5 w-5" />
                      </div>
                      <Badge variant="outline" className="text-[9px] font-black uppercase px-2 h-5 border-emerald-500/20 text-emerald-600 dark:text-emerald-400">
                        {report.moduleName || 'Financial'}
                      </Badge>
                    </div>

                    <div>
                      <CardTitle className="text-sm font-black tracking-tight group-hover:text-emerald-600 transition-colors leading-snug line-clamp-1">
                        {report.title}
                      </CardTitle>
                      {report.punjabiTitle && (
                        <span className="text-[11px] font-semibold text-muted-foreground font-gurmukhi line-clamp-1">
                          {report.punjabiTitle}
                        </span>
                      )}
                    </div>

                    <CardDescription className="text-xs font-medium leading-relaxed line-clamp-2 h-9 text-muted-foreground">
                      {report.description}
                    </CardDescription>
                  </CardHeader>

                  <CardContent className="pt-2 flex items-center gap-2">
                    <Button
                      variant="default"
                      size="sm"
                      className="flex-1 h-9 rounded-xl font-bold text-xs justify-between bg-emerald-600 hover:bg-emerald-700 text-white"
                      onClick={() => handleOpenReportViewer(report)}
                    >
                      <span>Generate Report</span>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="outline"
                      size="icon"
                      className="h-9 w-9 rounded-xl border-emerald-500/20 hover:bg-emerald-500/10 shrink-0"
                      title="Open in Designer"
                      onClick={() => handleOpenInDesigner(report.id)}
                    >
                      <Sliders className="h-3.5 w-3.5 text-emerald-600" />
                    </Button>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </TabsContent>

        {/* ================================================================= */}
        {/* TAB 3: ACADEMIC & INSTITUTIONAL REPORTS */}
        {/* ================================================================= */}
        <TabsContent value="academic" className="space-y-8 focus:outline-none">
          <div className="flex items-center justify-between border-b pb-3">
            <div>
              <h2 className="text-lg font-black tracking-tight text-foreground uppercase">
                Academic & Institutional Suite
              </h2>
              <p className="text-xs text-muted-foreground">
                Syllabus progress, Exam results, Learning gaps, Student admissions, TC clearance, and Staff dossiers.
              </p>
            </div>
            <Badge variant="outline" className="text-xs font-black border-blue-500/30 text-blue-600 dark:text-blue-400">
              {displayedReports.length} Reports
            </Badge>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {displayedReports.map((report) => {
              const IconComp = getIconForCategory(report.id.slice(0, 4));
              return (
                <Card
                  key={report.id}
                  className="group hover:shadow-xl transition-all duration-300 rounded-3xl border-blue-500/10 hover:border-blue-500/30 overflow-hidden bg-white/70 dark:bg-slate-900/70 backdrop-blur-md border-2 flex flex-col justify-between"
                >
                  <CardHeader className="pb-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="h-10 w-10 rounded-2xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center group-hover:bg-blue-600 group-hover:text-white group-hover:scale-105 transition-all shadow-sm">
                        <IconComp className="h-5 w-5" />
                      </div>
                      <Badge variant="outline" className="text-[9px] font-black uppercase px-2 h-5 border-blue-500/20 text-blue-600 dark:text-blue-400">
                        {report.moduleName || 'Academic'}
                      </Badge>
                    </div>

                    <div>
                      <CardTitle className="text-sm font-black tracking-tight group-hover:text-blue-600 transition-colors leading-snug line-clamp-1">
                        {report.title}
                      </CardTitle>
                      {report.punjabiTitle && (
                        <span className="text-[11px] font-semibold text-muted-foreground font-gurmukhi line-clamp-1">
                          {report.punjabiTitle}
                        </span>
                      )}
                    </div>

                    <CardDescription className="text-xs font-medium leading-relaxed line-clamp-2 h-9 text-muted-foreground">
                      {report.description}
                    </CardDescription>
                  </CardHeader>

                  <CardContent className="pt-2 flex items-center gap-2">
                    <Button
                      variant="default"
                      size="sm"
                      className="flex-1 h-9 rounded-xl font-bold text-xs justify-between bg-blue-600 hover:bg-blue-700 text-white"
                      onClick={() => handleOpenReportViewer(report)}
                    >
                      <span>Generate Report</span>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="outline"
                      size="icon"
                      className="h-9 w-9 rounded-xl border-blue-500/20 hover:bg-blue-500/10 shrink-0"
                      title="Open in Designer"
                      onClick={() => handleOpenInDesigner(report.id)}
                    >
                      <Sliders className="h-3.5 w-3.5 text-blue-600" />
                    </Button>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </TabsContent>

        {/* ================================================================= */}
        {/* TAB 4: AUDIT & EXECUTIVE REPORTS */}
        {/* ================================================================= */}
        <TabsContent value="executive" className="space-y-8 focus:outline-none">
          <div className="flex items-center justify-between border-b pb-3">
            <div>
              <h2 className="text-lg font-black tracking-tight text-foreground uppercase">
                Audit, Governance & Executive Suite
              </h2>
              <p className="text-xs text-muted-foreground">
                Inward/Outward Dak Diary, Duty Rosters, Passkey/2FA Audit, Sequential Approval Bottlenecks, and Directorate Multi-Branch Analytics.
              </p>
            </div>
            <Badge variant="outline" className="text-xs font-black border-amber-500/30 text-amber-600 dark:text-amber-400">
              {displayedReports.length} Reports
            </Badge>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {displayedReports.map((report) => {
              const IconComp = getIconForCategory(report.id.slice(0, 4));
              const isExecReport = report.id.startsWith('exec_');

              return (
                <Card
                  key={report.id}
                  className="group hover:shadow-xl transition-all duration-300 rounded-3xl border-amber-500/10 hover:border-amber-500/30 overflow-hidden bg-white/70 dark:bg-slate-900/70 backdrop-blur-md border-2 flex flex-col justify-between"
                >
                  <CardHeader className="pb-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="h-10 w-10 rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center group-hover:bg-amber-600 group-hover:text-white group-hover:scale-105 transition-all shadow-sm">
                        <IconComp className="h-5 w-5" />
                      </div>
                      <div className="flex items-center gap-1">
                        {isExecReport && (
                          <Badge variant="outline" className="text-[9px] font-black uppercase px-2 h-5 border-amber-500/40 text-amber-700 dark:text-amber-300 bg-amber-500/10">
                            DIRECTORATE
                          </Badge>
                        )}
                        <Badge variant="outline" className="text-[9px] font-black uppercase px-2 h-5 border-amber-500/20 text-amber-600 dark:text-amber-400">
                          {report.moduleName || 'Governance'}
                        </Badge>
                      </div>
                    </div>

                    <div>
                      <CardTitle className="text-sm font-black tracking-tight group-hover:text-amber-600 transition-colors leading-snug line-clamp-1">
                        {report.title}
                      </CardTitle>
                      {report.punjabiTitle && (
                        <span className="text-[11px] font-semibold text-muted-foreground font-gurmukhi line-clamp-1">
                          {report.punjabiTitle}
                        </span>
                      )}
                    </div>

                    <CardDescription className="text-xs font-medium leading-relaxed line-clamp-2 h-9 text-muted-foreground">
                      {report.description}
                    </CardDescription>
                  </CardHeader>

                  <CardContent className="pt-2 flex items-center gap-2">
                    <Button
                      variant="default"
                      size="sm"
                      className="flex-1 h-9 rounded-xl font-bold text-xs justify-between bg-amber-600 hover:bg-amber-700 text-white"
                      onClick={() => handleOpenReportViewer(report)}
                    >
                      <span>Generate Audit Report</span>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="outline"
                      size="icon"
                      className="h-9 w-9 rounded-xl border-amber-500/20 hover:bg-amber-500/10 shrink-0"
                      title="Open in Designer"
                      onClick={() => handleOpenInDesigner(report.id)}
                    >
                      <Sliders className="h-3.5 w-3.5 text-amber-600" />
                    </Button>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </TabsContent>

        {/* ================================================================= */}
        {/* TAB 5: REPORT DESIGNER & SAVED REPORTS */}
        {/* ================================================================= */}
        <TabsContent value="designer" className="space-y-6 focus:outline-none">
          <div className="border rounded-3xl p-6 bg-card shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b pb-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-primary font-black uppercase tracking-wider text-[10px]">
                  <Sliders className="h-3.5 w-3.5" />
                  INTERACTIVE REPORT DESIGNER & PRESET STUDIO
                </div>
                <h2 className="text-2xl font-black tracking-tight text-foreground">
                  Official SGPC Report Layout Studio
                </h2>
                <p className="text-xs text-muted-foreground max-w-3xl">
                  Customize columns, widths, headers, logo positions, paper sizes, and authorized signature blocks across all 178 institutional reports. Changes are saved as permanent branch presets.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-xl font-bold text-xs gap-1.5"
                  onClick={() => setActiveTab('overview')}
                >
                  Back to Dashboard
                </Button>
              </div>
            </div>

            {/* Embedded Designer Client */}
            <div className="pt-2">
              <ReportDesignerClient
                branchId={effectiveBranchId}
                canEdit={isAdmin}
                initialReportId={designerReportId}
                schoolIdentity={{
                  schoolName: currentUserProfile?.branchName || 'Shiromani Gurdwara Parbandhak Committee',
                  schoolCode: currentUserProfile?.branchCode || 'SGPC-DIR',
                  address: 'Directorate of Education, Sri Amritsar, Punjab',
                  phone: '+91 183 2553956',
                  email: 'education@sgpc.org',
                }}
              />
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
