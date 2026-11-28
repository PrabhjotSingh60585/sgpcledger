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
    Sparkle
} from "lucide-react";
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useData } from '@/context/data-context';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { REPORT_REGISTRY, getReportDefinition } from '@/lib/report-designer/report-registry';
import { ReportDefinition } from '@/lib/report-designer/template-types';
import { UniversalReportViewerDialog } from './universal-report-viewer-dialog';
import { ReportDesignerClient } from '@/app/dashboard/school-customization/report-designer-client';
import {
  UNIFIED_REPORT_CATEGORIES,
  UnifiedReportCategory,
  CATEGORY_METADATA,
  UnifiedReportItem,
  getUnifiedReportCatalog,
} from '@/lib/reporting/unified-report-catalog';

/**
 * EXACT REPORT CARD COMPONENT (Preserved from baseline design)
 */
interface ReportCardProps {
  report: UnifiedReportItem;
  header: string;
  userId?: string;
  onOpenViewer?: (reportDef: ReportDefinition) => void;
  onOpenDesigner?: (reportId: string) => void;
  canDesign?: boolean;
}

const ReportCard = ({
  report,
  header,
  userId,
  onOpenViewer,
  onOpenDesigner,
  canDesign,
}: ReportCardProps) => {
  let reportHref = report.href || '#';
  if (report.href && report.href !== '#') {
    const separator = report.href.includes('?') ? '&' : '?';
    reportHref = `${report.href}${separator}header=${encodeURIComponent(header)}`;
    if (userId) {
      reportHref += `&userId=${encodeURIComponent(userId)}`;
    }
  }

  const isLinkDisabled = !report.href && !report.registryId;

  return (
    <Card className="group hover:shadow-2xl transition-all duration-300 rounded-[2.5rem] border-primary/10 hover:border-primary/30 overflow-hidden bg-white/70 dark:bg-slate-900/70 backdrop-blur-md border-2 flex flex-col justify-between">
      <CardHeader className="pb-4 space-y-3">
        <div className="flex items-center justify-between mb-2">
          <div className="h-12 w-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center group-hover:bg-primary group-hover:text-white group-hover:scale-105 transition-all duration-300 shadow-sm shrink-0">
            <report.icon className="h-6 w-6" />
          </div>
          <div className="flex items-center gap-1.5 flex-wrap justify-end">
            {report.isExisting && (
              <Badge variant="outline" className="text-[9px] font-black uppercase px-2 h-5 border-emerald-500/30 text-emerald-600 bg-emerald-50 dark:bg-emerald-950/30">
                Preserved
              </Badge>
            )}
            {report.badge && (
              <Badge variant="outline" className="text-[9px] font-black uppercase px-2 h-5 border-primary/20 text-primary bg-primary/5">
                {report.badge}
              </Badge>
            )}
            <Badge variant="secondary" className="text-[10px] font-black uppercase px-2.5 h-5 bg-muted/60 border-none">
              {report.format}
            </Badge>
          </div>
        </div>

        <div>
          <CardTitle className="text-base font-black tracking-tight group-hover:text-primary transition-colors uppercase leading-snug">
            {report.title}
          </CardTitle>
          {report.punjabiTitle && (
            <span className="text-[11px] font-semibold text-muted-foreground block mt-0.5 line-clamp-1">
              {report.punjabiTitle}
            </span>
          )}
        </div>

        <CardDescription className="text-xs font-medium leading-relaxed line-clamp-3 h-12 text-muted-foreground">
          {report.description}
        </CardDescription>
      </CardHeader>

      <CardContent className="pt-2 flex items-center gap-2">
        {report.href ? (
          <Button
            variant="ghost"
            className="w-full h-11 rounded-2xl font-black text-[10px] uppercase justify-between group-hover:bg-primary/10 border-2 border-dashed border-primary/20 transition-all text-primary"
            asChild={!isLinkDisabled}
            disabled={isLinkDisabled}
          >
            {isLinkDisabled ? (
              <span>Audit Log Empty</span>
            ) : (
              <Link href={reportHref} className="flex w-full items-center justify-between px-2">
                <span>Initialize Report Output</span>
                <ArrowUpRight className="h-4 w-4" />
              </Link>
            )}
          </Button>
        ) : (
          <div className="flex items-center gap-2 w-full">
            <Button
              variant="ghost"
              className="flex-1 h-11 rounded-2xl font-black text-[10px] uppercase justify-between group-hover:bg-primary/10 border-2 border-dashed border-primary/20 transition-all text-primary"
              onClick={() => {
                if (report.registryId && onOpenViewer) {
                  const def = getReportDefinition(report.registryId);
                  if (def) onOpenViewer(def);
                }
              }}
            >
              <span>Initialize Report Output</span>
              <ArrowUpRight className="h-4 w-4" />
            </Button>

            {canDesign && report.registryId && onOpenDesigner && (
              <Button
                variant="outline"
                size="icon"
                className="h-11 w-11 rounded-2xl border-primary/20 hover:bg-primary/10 shrink-0"
                title="Customize in Designer"
                onClick={() => onOpenDesigner(report.registryId!)}
              >
                <Sliders className="h-4 w-4 text-primary" />
              </Button>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default function ReportsPage() {
  const {
    currentUser,
    currentUserRole,
    currentUserProfile,
    currentBranchId,
    allUsers,
    selectedUserIdForAdmin,
    safeNonAdminUsers,
    setSelectedUserIdForAdmin,
  } = useData();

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
    const profFy = currentUserProfile?.defaultFinancialYear || (currentUserProfile as any)?.financialYear;
    if (profFy && profFy !== selectedFinancialYear) {
      setSelectedFinancialYear(profFy);
    }
  }, [currentUserProfile, selectedFinancialYear]);
  
  // View mode: catalog (default) vs designer studio
  const [viewMode, setViewMode] = React.useState<'catalog' | 'designer'>('catalog');
  const [designerReportId, setDesignerReportId] = React.useState<string | undefined>(undefined);

  // Universal Dialog Viewer State
  const [viewerReport, setViewerReport] = React.useState<ReportDefinition | null>(null);
  const [isViewerOpen, setIsViewerOpen] = React.useState<boolean>(false);

  // Generate catalog once
  const allReportsCatalog = React.useMemo(() => {
    return getUnifiedReportCatalog();
  }, []);

  // Filter reports according to Role, Category, and Search Query
  const filteredReports = React.useMemo(() => {
    return allReportsCatalog.filter((report) => {
      // 1. Role Protection: Multi-Branch Executive reports restricted to central leadership
      if (report.adminOnly && !isCentralAdmin) {
        return false;
      }

      // 2. Category Filter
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
  }, [allReportsCatalog, selectedCategory, searchQuery, isCentralAdmin]);

  // Compute category count map for sidebar badges
  const categoryCountMap = React.useMemo(() => {
    const map: Record<string, number> = {};
    for (const cat of UNIFIED_REPORT_CATEGORIES) {
      if (cat === 'All Reports') {
        map[cat] = allReportsCatalog.filter(r => !r.adminOnly || isCentralAdmin).length;
      } else {
        map[cat] = allReportsCatalog.filter(r => r.category === cat && (!r.adminOnly || isCentralAdmin)).length;
      }
    }
    return map;
  }, [allReportsCatalog, isCentralAdmin]);

  const selectedUser = React.useMemo(() => {
    if (isSuperAdmin && selectedUserIdForAdmin) {
      return allUsers.find((u) => u.uid === selectedUserIdForAdmin);
    }
    return null;
  }, [isSuperAdmin, selectedUserIdForAdmin, allUsers]);

  const effectiveBranchId = selectedUserIdForAdmin || currentBranchId || currentUserProfile?.branchId || '';

  const reportHeader = selectedUser
    ? `${selectedUser.displayName || selectedUser.email}'s Report`
    : currentUser?.displayName || 'SGPC Directorate Report';

  const handleOpenViewer = (reportDef: ReportDefinition) => {
    setViewerReport(reportDef);
    setIsViewerOpen(true);
  };

  const handleOpenDesigner = (reportId: string) => {
    setDesignerReportId(reportId);
    setViewMode('designer');
  };

  React.useEffect(() => {
    if (!requestedReportId) return;
    const match = allReportsCatalog.find(
      (r) =>
        (r.id === requestedReportId || r.registryId === requestedReportId) &&
        (!r.adminOnly || isCentralAdmin)
    );
    if (!match) return;
    if (requestedMode === 'designer' && isCentralAdmin && match.registryId) {
      setDesignerReportId(match.registryId);
      setViewMode('designer');
    } else if (match.registryId) {
      const def = getReportDefinition(match.registryId);
      if (def) {
        setViewerReport(def);
        setIsViewerOpen(true);
      }
    } else {
      setSearchQuery(match.title);
    }
  }, [requestedReportId, requestedMode, allReportsCatalog, isCentralAdmin]);

  return (
    <div className="space-y-8 animate-in fade-in duration-500 pb-16">
      {/* ===================================================================== */}
      {/* TOP HEADER & CONTROLS */}
      {/* ===================================================================== */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200/80 dark:border-slate-800 pb-6">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-[10px] font-black tracking-widest uppercase text-primary">
              SGPC Directorate Centralized Reporting System
            </span>
          </div>
          <h1 className="text-3xl font-black tracking-tight text-foreground">
            Unified Report Center
          </h1>
          <p className="text-xs text-muted-foreground font-medium mt-1">
            Official institutional registry for audit, financial, academic, and administrative reports across all 50 SGPC institutions.
          </p>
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
          {isCentralAdmin && (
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
        <div className="flex flex-col lg:flex-row gap-8 items-start">
          {/* ================================================================= */}
          {/* LEFT: VERTICAL CATEGORY SIDEBAR (12 MANDATORY REPORT DOMAINS) */}
          {/* ================================================================= */}
          <aside className="w-full lg:w-72 shrink-0 bg-white/70 dark:bg-slate-900/70 p-4 rounded-[2rem] border border-slate-200/80 dark:border-slate-800 shadow-sm backdrop-blur-md sticky top-6 max-h-[calc(100vh-4rem)] overflow-y-auto">
            <div className="px-3 py-2 border-b border-slate-200/60 dark:border-slate-800/60 mb-2">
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
                        ? 'bg-primary text-primary-foreground font-black shadow-md scale-[1.02]'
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
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white/80 dark:bg-slate-900/80 p-4 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-sm backdrop-blur-md">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-black tracking-tight text-foreground uppercase">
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
                  className="pl-9 pr-8 h-10 rounded-2xl bg-slate-100/80 dark:bg-slate-800/80 border-none font-bold text-xs"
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

            {/* Reports Cards Grid (Using Exact Baseline Design) */}
            {filteredReports.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
                {filteredReports.map((report) => (
                  <ReportCard
                    key={report.id}
                    report={report}
                    header={reportHeader}
                    userId={selectedUserIdForAdmin || undefined}
                    onOpenViewer={handleOpenViewer}
                    onOpenDesigner={handleOpenDesigner}
                    canDesign={isCentralAdmin}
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
      {isViewerOpen && (
        <UniversalReportViewerDialog
          report={viewerReport}
          isOpen={isViewerOpen}
          onClose={() => {
            setIsViewerOpen(false);
            setViewerReport(null);
          }}
          onOpenDesigner={handleOpenDesigner}
        />
      )}
    </div>
  );
}
