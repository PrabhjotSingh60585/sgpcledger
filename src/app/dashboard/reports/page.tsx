'use client';

import * as React from 'react';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { 
    Download, 
    FileSpreadsheet, 
    FileText, 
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
    Lock, 
    ChevronRight,
    Sparkle,
    Eye,
    Printer,
    Database,
    ExternalLink,
    FileDown,
    MoreHorizontal
} from "lucide-react";
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import { useData } from '@/context/data-context';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { REPORT_REGISTRY, getReportDefinition } from '@/lib/report-designer/report-registry';
import { ReportDefinition } from '@/lib/report-designer/template-types';
import {
  UNIFIED_REPORT_CATEGORIES,
  UnifiedReportCategory,
  CATEGORY_METADATA,
  UnifiedReportItem,
  getUnifiedReportCatalog,
} from '@/lib/reporting/unified-report-catalog';
import { getReportLinkage, getReportSourceHref } from '@/lib/reporting/report-linkage-registry';
import { canOpenProductionReport, resolveReportInstitutionScope } from '@/lib/reporting/report-permission-engine';
import { isUniversalReportId } from '@/lib/reporting/universal-report-providers';
import type { ReportSnapshot } from '@/lib/reporting/report-snapshot';

const UniversalReportViewerDialog = dynamic(() => import('./universal-report-viewer-dialog').then((module) => module.UniversalReportViewerDialog));
const ReportDesignerClient = dynamic(() => import('@/app/dashboard/school-customization/report-designer-client').then((module) => module.ReportDesignerClient));
type ReportAction = 'pdf' | 'excel' | 'print';

interface ReportCardProps {
  report: UnifiedReportItem;
  header: string;
  userId?: string;
  onOpenViewer?: (reportDef: ReportDefinition) => void;
  onDirectExport?: (reportDef: ReportDefinition, mode: 'pdf' | 'excel' | 'print') => void;
  onOpenDesigner?: (reportId: string) => void;
  canDesign?: boolean;
  canPrint?: boolean;
  lastGenerated?: string;
}

const ReportCard = ({
  report,
  header,
  userId,
  onOpenViewer,
  onDirectExport,
  onOpenDesigner,
  canDesign,
  canPrint,
  lastGenerated,
}: ReportCardProps) => {
  let reportHref = report.href || '#';
  if (report.href && report.href !== '#') {
    const separator = report.href.includes('?') ? '&' : '?';
    reportHref = `${report.href}${separator}header=${encodeURIComponent(header)}`;
    if (userId) {
      reportHref += `&userId=${encodeURIComponent(userId)}`;
    }
  }

  const sourceHref = report.sourceHref || getReportSourceHref(report.registryId || report.id) || report.href;
  const linkage = report.registryId ? getReportLinkage(report.registryId) : undefined;

  const ActionButton = ({
    label,
    icon: Icon,
    href,
    onClick,
    disabled = false,
  }: {
    label: string;
    icon: React.ElementType;
    href?: string;
    onClick?: () => void;
    disabled?: boolean;
  }) => {
    const className = `h-8 gap-1.5 rounded-md px-2 text-[10px] font-bold uppercase tracking-wide ${
      disabled ? 'text-muted-foreground/50' : 'text-muted-foreground hover:bg-muted hover:text-foreground'
    }`;

    if (href && !disabled) {
      return <Button variant="ghost" size="sm" className={className} asChild><Link href={href}><Icon className="h-3.5 w-3.5" />{label}</Link></Button>;
    }
    return <Button variant="ghost" size="sm" className={className} onClick={onClick} disabled={disabled}><Icon className="h-3.5 w-3.5" />{label}</Button>;
  };

  const openViewer = report.registryId && onOpenViewer && isUniversalReportId(report.registryId)
    ? () => {
        const definition = getReportDefinition(report.registryId!);
        if (definition) onOpenViewer(definition);
      }
    : undefined;

  const isDedicatedReportRoute = Boolean(report.href && report.href.startsWith('/dashboard/reports/'));

  const directAction = (mode: 'pdf' | 'excel' | 'print') =>
    openViewer && report.registryId && onDirectExport
      ? () => {
          const definition = getReportDefinition(report.registryId!);
          if (definition) onDirectExport(definition, mode);
        }
      : openViewer;

  return (
    <Card
      tabIndex={0}
      onKeyDown={(event) => {
        if (event.key !== 'Enter') return;
        if ((event.target as HTMLElement).closest('a, button, input, select, textarea')) return;
        event.preventDefault();
        if (openViewer) openViewer();
        else if (isDedicatedReportRoute) event.currentTarget.querySelector<HTMLAnchorElement>('a[data-report-open]')?.click();
      }}
      onDoubleClick={(event) => {
        if ((event.target as HTMLElement).closest('a, button')) return;
        if (openViewer) openViewer();
        else if (isDedicatedReportRoute) event.currentTarget.querySelector<HTMLAnchorElement>('a[data-report-open]')?.click();
      }}
      className="group rounded-lg border-slate-200/80 bg-card shadow-none transition-colors hover:border-primary/40 hover:bg-muted/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 dark:border-slate-800"
    >
      <CardContent className="grid gap-3 p-3 sm:grid-cols-[minmax(0,1.6fr)_minmax(150px,.8fr)_minmax(170px,.8fr)_auto] sm:items-center">
        <div className="flex min-w-0 items-start gap-3">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-primary/15 bg-primary/5 text-primary">
            <report.icon className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle className="truncate text-sm font-bold tracking-tight">{report.title}</CardTitle>
              {report.badge && <Badge variant="outline" className="h-5 px-1.5 text-[9px] font-bold uppercase">{report.badge}</Badge>}
            </div>
            <CardDescription className="mt-1 line-clamp-1 text-xs">{report.description}</CardDescription>
          </div>
        </div>

        <div className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
          <Database className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          <span className="truncate">{linkage?.title && report.registryId ? getReportDefinition(report.registryId)?.moduleName || report.category : report.category}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="h-6 px-2 text-[10px] font-medium">
            {openViewer ? 'Available' : isDedicatedReportRoute ? 'Dedicated report' : 'Module report'}
          </Badge>
          <span className="text-[10px] text-muted-foreground">{lastGenerated ? <time dateTime={lastGenerated}>{new Date(lastGenerated).toLocaleString()}</time> : 'No generation recorded'}</span>
        </div>

        <div className="flex items-center justify-start gap-0.5 sm:justify-end">
          {openViewer ? (
            <>
              <ActionButton label="Open" icon={Eye} onClick={openViewer} />
              <ActionButton label="PDF" icon={FileDown} onClick={directAction('pdf')} />
              <ActionButton label="Excel" icon={FileSpreadsheet} onClick={directAction('excel')} />
              {canPrint && <ActionButton label="Print" icon={Printer} onClick={directAction('print')} />}
            </>
          ) : report.href ? (
            <Button variant="ghost" size="sm" asChild><Link href={reportHref} data-report-open><Eye className="mr-1.5 h-3.5 w-3.5" />Open</Link></Button>
          ) : (
            <ActionButton label="Open" icon={Eye} disabled />
          )}
          {canDesign && report.registryId && onOpenDesigner && (
            <Button variant="ghost" size="icon" className="h-8 w-8 text-primary hover:bg-primary/10" title="Customize template" onClick={() => onOpenDesigner(report.registryId!)}>
              <Sliders className="h-3.5 w-3.5" />
            </Button>
          )}
          {sourceHref && <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground" title="Open source module" asChild>
            <Link href={sourceHref} aria-label={`Open source module for ${report.title}`}><ExternalLink className="h-3.5 w-3.5" /></Link>
          </Button>}
        </div>
      </CardContent>
    </Card>
  );
};

export default function ReportsPage() {
  const contextData = useData();
  const {
    currentUser,
    currentUserRole,
    currentUserProfile,
    currentBranchId,
    allUsers,
    selectedUserIdForAdmin,
    safeNonAdminUsers,
    setSelectedUserIdForAdmin,
  } = contextData;

  const isSuperAdmin = currentUserRole === 'admin' || currentUserRole === 'superadmin';
  const isExecutive = currentUserRole === 'executive' || currentUserProfile?.role === 'executive';
  const isAuditor = (currentUserRole as string) === 'auditor' || (currentUserProfile?.role as string) === 'auditor';
  const isHeadOffice = (currentUserRole as string) === 'head_office' || currentUserProfile?.role === 'head_office';
  const isDirectorate = currentUserProfile?.role === 'secretary_education' || currentUserProfile?.role === 'assistant_director';
  const isCentralAdmin = isSuperAdmin || isExecutive || isAuditor || isHeadOffice || isDirectorate;

  const searchParams = useSearchParams();
  const requestedCategory = searchParams.get('category');
  const requestedReportId = searchParams.get('reportId');
  const requestedMode = searchParams.get('mode');

  // Category State
  const [selectedCategory, setSelectedCategory] = React.useState<UnifiedReportCategory>(
    requestedCategory && UNIFIED_REPORT_CATEGORIES.includes(requestedCategory as any)
      ? (requestedCategory as UnifiedReportCategory)
      : 'All Reports'
  );

  React.useEffect(() => {
    if (requestedCategory && UNIFIED_REPORT_CATEGORIES.includes(requestedCategory as any)) {
      setSelectedCategory(requestedCategory as UnifiedReportCategory);
    }
  }, [requestedCategory]);

  const [searchQuery, setSearchQuery] = React.useState<string>('');
  const profileFy = currentUserProfile?.defaultFinancialYear || (currentUserProfile as any)?.financialYear || '2026-2027';
  const [selectedFinancialYear, setSelectedFinancialYear] = React.useState<string>(profileFy);

  React.useEffect(() => {
    setSelectedFinancialYear(profileFy);
  }, [profileFy]);
  
  // View mode: catalog (default) vs designer studio
  const [viewMode, setViewMode] = React.useState<'catalog' | 'designer'>('catalog');
  const [designerReportId, setDesignerReportId] = React.useState<string | undefined>(undefined);

  // Universal Dialog Viewer State
  const [viewerReport, setViewerReport] = React.useState<ReportDefinition | null>(null);
  const [viewerAction, setViewerAction] = React.useState<ReportAction>();
  const [generatedAt, setGeneratedAt] = React.useState<Record<string, string>>({});
  const onGenerated = React.useCallback((snapshot: ReportSnapshot) => {
    const key = `${snapshot.reportId}/${snapshot.filters.branchId ?? ''}`;
    setGeneratedAt((previous) => ({ ...previous, [key]: snapshot.generatedAt }));
  }, []);

  // Generate catalog once
  const allReportsCatalog = React.useMemo(() => {
    return getUnifiedReportCatalog();
  }, []);
  const permittedReports = React.useMemo(() => allReportsCatalog.filter((report) =>
    canOpenProductionReport(report, contextData),
  ), [allReportsCatalog, contextData]);
  const permittedTemplateIds = React.useMemo(() => permittedReports.flatMap((report) =>
    report.registryId ? [report.registryId] : [],
  ), [permittedReports]);

  // Filter reports according to Role, Category, and Search Query
  const filteredReports = React.useMemo(() => {
    return permittedReports.filter((report) => {
      if (selectedCategory !== 'All Reports' && report.category !== selectedCategory) {
        return false;
      }

      // 3. Search Query Filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesTitle = report.title.toLowerCase().includes(q);
        const matchesDesc = report.description.toLowerCase().includes(q);
        const matchesPunjabi = report.punjabiTitle ? report.punjabiTitle.toLowerCase().includes(q) : false;
        const matchesCategory = report.category.toLowerCase().includes(q);
        const matchesBadge = report.badge ? report.badge.toLowerCase().includes(q) : false;
        if (!matchesTitle && !matchesDesc && !matchesPunjabi && !matchesCategory && !matchesBadge) {
          return false;
        }
      }

      return true;
    });
  }, [permittedReports, selectedCategory, searchQuery]);

  // Compute category count map for sidebar badges
  const categoryCountMap = React.useMemo(() => {
    const map: Record<string, number> = { 'All Reports': permittedReports.length };
    for (const report of permittedReports) map[report.category] = (map[report.category] ?? 0) + 1;
    return map;
  }, [permittedReports]);

  const selectedUser = React.useMemo(() => {
    if (isSuperAdmin && selectedUserIdForAdmin) {
      return allUsers.find((u) => u.uid === selectedUserIdForAdmin);
    }
    return null;
  }, [isSuperAdmin, selectedUserIdForAdmin, allUsers]);

  // Admin branch selection stores a user UID for backwards compatibility; the
  // report pipeline must receive the user's verified institutional branch ID.
  const selectedAdminBranchId = selectedUser?.branchId || selectedUser?.branchCode;
  const effectiveBranchId = selectedAdminBranchId || currentBranchId || currentUserProfile?.branchId || currentUserProfile?.branchCode || '';

  const reportHeader = selectedUser
    ? `${selectedUser.displayName || selectedUser.email}'s Report`
    : currentUser?.displayName || 'SGPC Directorate Report';

  const handleOpenViewer = (reportDef: ReportDefinition) => {
    if (!canOpenProductionReport({ id: reportDef.id }, contextData)) return;
    setViewerAction(undefined);
    setViewerReport(reportDef);
  };

  const handleDirectExport = (reportDef: ReportDefinition, mode: ReportAction) => {
    if (!canOpenProductionReport({ id: reportDef.id }, contextData, mode === 'print' ? 'print' : 'read')) return;
    setViewerAction(mode);
    setViewerReport(reportDef);
  };

  const handleOpenDesigner = (reportId: string) => {
    if (!permittedTemplateIds.includes(reportId)) return;
    setDesignerReportId(reportId);
    setViewMode('designer');
  };

  const deepLinkReport = permittedReports.find((report) => report.id === requestedReportId || report.registryId === requestedReportId);
  React.useEffect(() => {
    if (!requestedReportId || !deepLinkReport) return;
    const match = deepLinkReport;
    if (requestedMode === 'designer' && (isSuperAdmin || isExecutive) && match.registryId) {
      setDesignerReportId(match.registryId);
      setViewMode('designer');
    } else if (match.registryId && (isUniversalReportId(match.registryId) || !match.href)) {
      const def = getReportDefinition(match.registryId);
      if (def) {
        setViewerAction(undefined);
        setViewerReport(def);
      }
    } else {
      setSearchQuery(match.title);
    }
  }, [requestedReportId, requestedMode, deepLinkReport, isSuperAdmin, isExecutive]);
  const activeScope = resolveReportInstitutionScope(contextData);

  return (
    <div className="space-y-6 animate-in fade-in duration-500 pb-16">
      {/* ===================================================================== */}
      {/* TOP HEADER & CONTROLS */}
      {/* ===================================================================== */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200/80 dark:border-slate-800 pb-6">
        <div>
          <h1 className="text-3xl font-black tracking-tight text-foreground">
            Report Centre
          </h1>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          {/* Financial Year Selector */}
          <div className="flex items-center gap-1.5 bg-white/80 dark:bg-slate-900/80 px-3 py-1.5 rounded-2xl border shadow-sm">
            <Label className="text-[10px] font-black uppercase text-muted-foreground">Session</Label>
            <Select value={selectedFinancialYear} onValueChange={setSelectedFinancialYear}>
              <SelectTrigger className="h-8 border-none bg-transparent font-bold text-xs w-28 focus:ring-0">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                <SelectItem value="2026-2027" className="font-bold">2026-2027</SelectItem>
                <SelectItem value="2025-2026" className="font-bold">2025-2026</SelectItem>
                <SelectItem value="2024-2025" className="font-bold">2024-2025</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Central Admin Branch Selector */}
          {isCentralAdmin && (
            <div className="flex items-center gap-2 bg-white/80 dark:bg-slate-900/80 p-1.5 rounded-2xl border shadow-sm">
              <Building2 className="h-3.5 w-3.5 text-primary ml-1" />
              <Select
                value={selectedUserIdForAdmin || 'all-users'}
                onValueChange={(val) => setSelectedUserIdForAdmin(val === 'all-users' ? null : val)}
              >
                <SelectTrigger className="border-none bg-transparent font-bold text-xs h-8 min-w-[180px] focus:ring-0">
                  <SelectValue placeholder="Consolidated View (All Branches)" />
                </SelectTrigger>
                <SelectContent className="rounded-xl shadow-2xl">
                  <SelectItem value="all-users" className="font-bold text-primary italic">
                    Consolidated View (All Branches)
                  </SelectItem>
                  {safeNonAdminUsers.map((user) => (
                    <SelectItem key={user.uid} value={user.uid} className="font-bold text-xs">
                      {user.displayName || user.email}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {selectedUserIdForAdmin && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 rounded-lg"
                  onClick={() => setSelectedUserIdForAdmin(null)}
                  title="Reset to Consolidated"
                >
                  <X className="h-3 w-3" />
                </Button>
              )}
            </div>
          )}

          {/* Designer Mode Switcher */}
          {(isSuperAdmin || isExecutive) && permittedTemplateIds.length > 0 && (
            <Button
              variant={viewMode === 'designer' ? 'default' : 'outline'}
              size="sm"
              className="h-10 rounded-2xl font-bold text-xs gap-2 shadow-sm"
              onClick={() => setViewMode(viewMode === 'designer' ? 'catalog' : 'designer')}
            >
              <Sliders className="h-3.5 w-3.5" />
              <span>{viewMode === 'designer' ? 'Back to Catalog' : 'Report Designer Studio'}</span>
            </Button>
          )}
        </div>
      </div>

      {/* ===================================================================== */}
      {/* CONDITIONAL VIEW: REPORT DESIGNER STUDIO */}
      {/* ===================================================================== */}
      {viewMode === 'designer' ? (
        <div className="border rounded-[2.5rem] p-6 bg-card shadow-sm space-y-4 animate-in slide-in-from-top-2 duration-300">
          <div className="flex items-center justify-between border-b pb-4">
            <div>
              <div className="flex items-center gap-2 text-primary font-black uppercase tracking-wider text-[10px]">
                <Sliders className="h-3.5 w-3.5" />
                Interactive Layout Studio & Saved Templates
              </div>
              <h2 className="text-2xl font-black text-foreground">
                SGPC Custom Report Designer
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Customize column layouts, page dimensions, logo placements, and authorized signature blocks across institutional reports.
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="rounded-xl font-bold text-xs"
              onClick={() => setViewMode('catalog')}
            >
              Back to Catalog
            </Button>
          </div>

          <div className="pt-2">
            <ReportDesignerClient
              branchId={effectiveBranchId}
              canEdit={isCentralAdmin}
              initialReportId={designerReportId}
              allowedReportIds={permittedTemplateIds}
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
      ) : (
        /* =================================================================== */
        /* MAIN UNIFIED REPORT CENTER: VERTICAL SIDEBAR + REPORTS GRID */
        /* =================================================================== */
        <div className="flex flex-col lg:flex-row gap-5 items-start">
          {/* ================================================================= */}
          {/* LEFT: VERTICAL CATEGORY SIDEBAR (12 MANDATORY REPORT DOMAINS) */}
          {/* ================================================================= */}
          <aside className="w-full lg:w-64 shrink-0 bg-card p-2 rounded-lg border border-slate-200/80 dark:border-slate-800 shadow-none sticky top-6 max-h-[calc(100vh-4rem)] overflow-y-auto">
            <div className="px-2.5 py-2 border-b border-slate-200/60 dark:border-slate-800/60 mb-1">
              <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                Report Domains (12)
              </span>
            </div>

            <nav className="space-y-1" aria-label="Report Categories">
              {UNIFIED_REPORT_CATEGORIES.map((catName) => {
                const meta = CATEGORY_METADATA[catName] || CATEGORY_METADATA['All Reports'];
                const IconComponent = meta.icon;
                const isSelected = selectedCategory === catName;
                const count = categoryCountMap[catName] || 0;

                return (
                  <button
                    key={catName}
                    onClick={() => setSelectedCategory(catName)}
                    className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl text-left transition-all duration-200 ${
                      isSelected
                        ? 'bg-primary text-primary-foreground font-black shadow-sm'
                        : 'hover:bg-slate-100 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300 font-bold text-xs'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0 pr-2">
                      <IconComponent className={`h-4 w-4 shrink-0 ${isSelected ? 'text-primary-foreground' : 'text-primary'}`} />
                      <div className="min-w-0">
                      <span className={`block truncate ${isSelected ? 'text-xs font-black' : 'text-xs'}`}>
                          {catName}
                        </span>
                        <span className={`block truncate text-[10px] opacity-75 ${isSelected ? 'text-primary-foreground' : 'text-muted-foreground'}`}>
                          {meta.punjabi}
                        </span>
                      </div>
                    </div>

                    <Badge
                      variant={isSelected ? 'secondary' : 'outline'}
                      className={`h-5 px-1.5 text-[10px] font-black shrink-0 ${
                        isSelected
                          ? 'bg-primary-foreground/20 text-primary-foreground border-none'
                          : 'border-slate-300 dark:border-slate-700 text-muted-foreground'
                      }`}
                    >
                      {count}
                    </Badge>
                  </button>
                );
              })}
            </nav>
          </aside>

          {/* ================================================================= */}
          {/* RIGHT: MAIN CONTENT AREA WITH SEARCH & REPORT CARDS */}
          {/* ================================================================= */}
          <main className="flex-1 min-w-0 space-y-6">
            {/* Search Bar & Category Banner */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-card p-3 rounded-lg border border-slate-200/80 dark:border-slate-800 shadow-none">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-black tracking-tight text-foreground uppercase">
                    {selectedCategory}
                  </h2>
                  <Badge variant="outline" className="text-[10px] font-black h-5 px-2 border-primary/20 text-primary">
                    {filteredReports.length} {filteredReports.length === 1 ? 'Report' : 'Reports'}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">
                  {CATEGORY_METADATA[selectedCategory]?.description}
                </p>
              </div>

              {/* Search Input */}
              <div className="relative w-full sm:w-80 shrink-0">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  placeholder="Search by title, keyword, or Punjabi..."
                  className="pl-9 pr-8 h-9 rounded-md bg-muted/60 border border-border font-bold text-xs"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="hidden sm:grid grid-cols-[minmax(0,1.6fr)_minmax(150px,.8fr)_minmax(170px,.8fr)_auto] gap-3 px-3 text-[10px] font-black uppercase tracking-wider text-muted-foreground">
              <span>Report</span><span>Source module</span><span>Availability / last generated</span><span className="text-right">Actions</span>
            </div>

            {filteredReports.length > 0 ? (
              <div className="space-y-2">
                {filteredReports.map((report) => (
                  <ReportCard
                    key={report.id}
                    report={report}
                    header={reportHeader}
                    userId={selectedUserIdForAdmin || undefined}
                    onOpenViewer={handleOpenViewer}
                    onDirectExport={handleDirectExport}
                    onOpenDesigner={handleOpenDesigner}
                    canDesign={isSuperAdmin || isExecutive}
                    canPrint={canOpenProductionReport(report, contextData, 'print')}
                    lastGenerated={generatedAt[`${report.registryId || report.id}/${activeScope.branchId ?? ''}`]}
                  />
                ))}
              </div>
            ) : (
              <div className="text-center py-20 border-2 border-dashed rounded-[2.5rem] space-y-3 bg-muted/10">
                <FileText className="h-12 w-12 text-muted-foreground/40 mx-auto" />
                <div className="space-y-1">
                  <h4 className="text-sm font-black uppercase text-foreground">
                    No Matching Reports Found
                  </h4>
                  <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                    No reports match &quot;{searchQuery}&quot; in {selectedCategory}. Try adjusting your search query or select another category from the sidebar.
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-xl font-bold text-xs"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedCategory('All Reports');
                  }}
                >
                  Reset Filters
                </Button>
              </div>
            )}
          </main>
        </div>
      )}

      {/* ===================================================================== */}
      {/* UNIVERSAL REPORT VIEWER MODAL (For Registry Reports) */}
      {/* ===================================================================== */}
      {viewerReport && (
        <UniversalReportViewerDialog
          key={`${viewerReport.id}/${viewerAction ?? 'open'}`}
          report={viewerReport}
          isOpen
          financialYear={selectedFinancialYear}
          requestedAction={viewerAction}
          onClose={() => {
            setViewerReport(null);
          }}
          onOpenDesigner={isSuperAdmin || isExecutive ? handleOpenDesigner : undefined}
          onGenerated={onGenerated}
        />
      )}
    </div>
  );
}
