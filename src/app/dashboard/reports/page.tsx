'use client';

import { resolvePortalId } from '@/lib/portal-registry';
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
import { getReportLinkage } from '@/lib/reporting/report-linkage-registry';
import { generateUniversalReportData } from '@/lib/reporting/universal-report-data-adapter';
import { useReportContext } from '@/lib/reporting/report-context';
import { useToast } from '@/hooks/use-toast';

interface ReportCardProps {
  report: UnifiedReportItem;
  header: string;
  userId?: string;
  onOpenViewer?: (reportDef: ReportDefinition) => void;
  onDirectExport?: (reportDef: ReportDefinition, mode: 'pdf' | 'excel' | 'print') => void;
  onOpenDesigner?: (reportId: string) => void;
  canDesign?: boolean;
}

const ReportCard = ({
  report,
  header,
  userId,
  onOpenViewer,
  onDirectExport,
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
  const canPreview = Boolean(report.registryId || report.href);
  const linkage = report.registryId ? getReportLinkage(report.registryId) : undefined;
  const isVerified = report.isExisting || linkage?.status === 'active';
  const verificationLabel = isVerified ? 'Verified source' : 'Verification required';
  const verificationTone = isVerified
    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
    : 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300';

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

  const openViewer = report.registryId && onOpenViewer
    ? () => {
        const definition = getReportDefinition(report.registryId!);
        if (definition) onOpenViewer(definition);
      }
    : undefined;

  const directAction = (mode: 'pdf' | 'excel' | 'print') =>
    report.registryId && onDirectExport
      ? () => {
          const definition = getReportDefinition(report.registryId!);
          if (definition) onDirectExport(definition, mode);
        }
      : openViewer;

  return (
    <Card className="group rounded-lg border-slate-200/80 bg-card shadow-none transition-colors hover:border-primary/40 hover:bg-muted/20 dark:border-slate-800">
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
          <span className="truncate">{linkage ? `${linkage.sourceRoute} · ${linkage.sourceTab}` : report.category}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className={`h-6 gap-1 px-2 text-[10px] font-bold ${verificationTone}`}>
            {isVerified ? <CheckCircle2 className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}
            {verificationLabel}
          </Badge>
          <span className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{report.format}</span>
        </div>

        <div className="flex items-center justify-start gap-0.5 sm:justify-end">
          <ActionButton label="Preview" icon={Eye} href={!report.registryId && report.href ? reportHref : undefined} onClick={openViewer} disabled={!canPreview} />
          <ActionButton label="PDF" icon={FileDown} href={!report.registryId && report.href ? reportHref : undefined} onClick={directAction('pdf')} disabled={!report.registryId && !report.href} />
          <ActionButton label="Excel" icon={FileSpreadsheet} href={!report.registryId && report.href ? reportHref : undefined} onClick={directAction('excel')} disabled={Boolean(report.registryId ? !onDirectExport : !report.href || !report.format.toLowerCase().includes('excel'))} />
          <ActionButton label="Print" icon={Printer} href={!report.registryId && report.href ? reportHref : undefined} onClick={directAction('print')} disabled={!report.registryId && !report.href} />
          {canDesign && report.registryId && onOpenDesigner && (
            <Button variant="ghost" size="icon" className="h-8 w-8 text-primary hover:bg-primary/10" title="Customize template" onClick={() => onOpenDesigner(report.registryId!)}>
              <Sliders className="h-3.5 w-3.5" />
            </Button>
          )}
          <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground" title="Open source slide" disabled={isLinkDisabled} asChild={!isLinkDisabled}>
            {isLinkDisabled ? <MoreHorizontal className="h-3.5 w-3.5" /> : <Link href={linkage?.sourceRoute ? `${linkage.sourceRoute}?tab=${encodeURIComponent(linkage.sourceTab)}` : reportHref} aria-label={`Open source slide for ${report.title}`}><ExternalLink className="h-3.5 w-3.5" /></Link>}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
};

export default function ReportsPage() {
  const contextData = useData();
  const { exportPdf, exportExcel, branchIdentity } = useReportContext();
  const { toast } = useToast();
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
  const excludeAcademicReports = resolvePortalId(currentUserRole, currentUserProfile?.role) === 'auditor';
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
    return getUnifiedReportCatalog().filter(report => !excludeAcademicReports || report.category !== 'Academics & Teaching');
  }, [excludeAcademicReports]);

  // Filter reports according to Role, Category, and Search Query
  const filteredReports = React.useMemo(() => {
    return allReportsCatalog.filter((report) => {
      const linkage = report.registryId ? getReportLinkage(report.registryId) : undefined;
      if (linkage?.status === 'disabled' || linkage?.status === 'deprecated') return false;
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
        map[cat] = allReportsCatalog.filter(r => {
          const linkage = r.registryId ? getReportLinkage(r.registryId) : undefined;
          return linkage?.status !== 'disabled' && linkage?.status !== 'deprecated' && (!r.adminOnly || isCentralAdmin);
        }).length;
      } else {
        map[cat] = allReportsCatalog.filter(r => {
          const linkage = r.registryId ? getReportLinkage(r.registryId) : undefined;
          return r.category === cat && linkage?.status !== 'disabled' && linkage?.status !== 'deprecated' && (!r.adminOnly || isCentralAdmin);
        }).length;
      }
    }
    return map;
  }, [allReportsCatalog, isCentralAdmin]);

  const selectedUser = React.useMemo(() => {
    if (isCentralAdmin && selectedUserIdForAdmin) {
      return allUsers.find((u) => u.uid === selectedUserIdForAdmin || u.id === selectedUserIdForAdmin);
    }
    return null;
  }, [isCentralAdmin, selectedUserIdForAdmin, allUsers]);

  // Admin branch selection stores a user UID for backwards compatibility; the
  // report pipeline must receive the user's verified institutional branch ID.
  // Central roles with no selection read All Authorized institutions; they must
  // never silently fall back to the login profile's branch.
  const selectedAdminBranchId = selectedUser?.branchId || selectedUser?.branchCode;
  const effectiveBranchId = isCentralAdmin
    ? (selectedUserIdForAdmin ? (selectedAdminBranchId || '__UNRESOLVED__') : '')
    : (currentBranchId || currentUserProfile?.branchId || currentUserProfile?.branchCode || '');

  const reportHeader = branchIdentity.name;

  const handleOpenViewer = (reportDef: ReportDefinition) => {
    setViewerReport(reportDef);
    setIsViewerOpen(true);
  };

  const handleDirectExport = async (reportDef: ReportDefinition, mode: 'pdf' | 'excel' | 'print') => {
    try {
      const reportData = generateUniversalReportData(reportDef.id, contextData, {
        branchId: effectiveBranchId || undefined,
        financialYear: selectedFinancialYear,
      });
      if (reportData.state === 'source-unavailable' || reportData.state === 'not-implemented') {
        toast({
          variant: 'destructive',
          title: 'Official export blocked',
          description: 'A verified source dataset is not connected for this report. No placeholder figures were exported.',
        });
        return;
      }
      if (!reportData.rows.length) {
        toast({
          title: 'No Records in Current Filter',
          description: 'Opening report viewer so you can adjust branch or financial year filters.',
        });
        handleOpenViewer(reportDef);
        return;
      }
      const payload = {
        filename: `${reportDef.id}_${selectedFinancialYear}`,
        metadata: {
          title: reportDef.title,
          subtitle: reportDef.description,
          branchName: reportHeader,
          branchAddress: branchIdentity.address,
          branchCode: branchIdentity.code,
          branchPhone: branchIdentity.phone,
          branchEmail: branchIdentity.email,
          sessionOrPeriod: selectedFinancialYear,
          reportTemplateId: reportDef.id,
          category: reportDef.category,
        },
        tableData: {
          columns: reportData.columns.map((c) => ({
            id: c.id,
            header: c.header,
            type: c.type,
            align: c.align,
            width: c.width,
          })),
          rows: reportData.rows,
          totalsRow: reportData.totals,
        },
      };
      if (mode === 'excel') {
        await exportExcel(payload);
        toast({ title: 'Excel Exported', description: `${reportDef.title} downloaded as .xlsx` });
      } else if (mode === 'pdf') {
        await exportPdf(payload);
        toast({ title: 'PDF Exported', description: `${reportDef.title} downloaded as .pdf` });
      } else {
        await exportPdf(payload);
        if (typeof window !== 'undefined') window.print();
      }
    } catch (err: unknown) {
      toast({
        title: 'Export Failed',
        description: (err instanceof Error ? err.message : String(err)) || 'Unable to export report directly.',
        variant: 'destructive',
      });
    }
  };

  const handleOpenDesigner = (reportId: string) => {
    setDesignerReportId(reportId);
    setViewMode('designer');
  };

  React.useEffect(() => {
    if (!requestedReportId) return;
    const match = allReportsCatalog.find(r => {
      const linkage = r.registryId ? getReportLinkage(r.registryId) : undefined;
      return (r.id === requestedReportId || r.registryId === requestedReportId) && (!r.adminOnly || isCentralAdmin) && linkage?.status !== 'disabled' && linkage?.status !== 'deprecated';
    });
    if (!match) return;
    if (requestedMode === 'designer' && (isSuperAdmin || isExecutive) && match.registryId) {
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
    <div className="space-y-6 animate-in fade-in duration-500 pb-16">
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
            Report Center
          </h1>
          <p className="text-xs text-muted-foreground font-medium mt-1">
            Verified institutional reporting workspace for audit, financial, academic, and administrative records.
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

          {/* Report Templates Library Link */}
          <Link href="/dashboard/school-customization">
            <Button
              variant="outline"
              size="sm"
              className="h-10 rounded-2xl font-bold text-xs gap-2 shadow-sm"
            >
              <Brush className="h-3.5 w-3.5 text-primary" />
              <span>Report Templates</span>
            </Button>
          </Link>

          {/* Designer Mode Switcher */}
          {(isSuperAdmin || isExecutive) && (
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
              {UNIFIED_REPORT_CATEGORIES.filter(cat => !excludeAcademicReports || cat !== 'Academics & Teaching').map((catName) => {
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
              <span>Report / description</span><span>Module / source</span><span>Verification / formats</span><span className="text-right">Actions</span>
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
          initialFinancialYear={searchParams.get('fy') || undefined}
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
