'use client';

import * as React from 'react';
import {
  ReportModuleId,
  ReportDefinition,
  ReportCustomizationTemplate,
  CustomColumnConfig,
  TemplatePresetCategory,
  PaperSize,
  PageOrientation,
  PdfSignatoryConfig,
  ReportAlignment,
} from '@/lib/report-designer/template-types';
import {
  REPORT_MODULES,
  REPORT_REGISTRY,
  createDefaultTemplateForReport,
} from '@/lib/report-designer/report-registry';
import {
  getReportTemplate,
  saveReportTemplate,
  resetReportTemplateToDefault,
  applyPresetToTemplate,
  exportTemplatesBundle,
  importTemplatesBundle,
} from '@/lib/report-designer/template-store';
import { downloadCustomExcelFile } from '@/lib/report-designer/custom-excel-generator';
import { downloadCustomPdfFile } from '@/lib/report-designer/custom-pdf-generator';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import {
  FileText,
  FileSpreadsheet,
  Download,
  Save,
  RotateCcw,
  Sliders,
  Eye,
  EyeOff,
  MoveUp,
  MoveDown,
  Layers,
  Sparkles,
  Settings2,
  FileCheck2,
  CheckCircle2,
  AlertTriangle,
  Upload,
  Share2,
  Plus,
  Trash2,
  Palette,
  Columns,
  Maximize2,
  Minimize2,
  ZoomIn,
  ZoomOut,
  Building2,
  RefreshCw,
} from 'lucide-react';

interface ReportDesignerClientProps {
  branchId: string;
  canEdit: boolean;
  schoolIdentity?: {
    schoolName?: string;
    schoolCode?: string;
    address?: string;
    phone?: string;
    email?: string;
    logoUrl?: string;
    footerText?: string;
    theme?: string;
    headerBgColor?: string;
    headerAccentColor?: string;
  };
  initialReportId?: string;
  allowedReportIds?: readonly string[];
}

export function ReportDesignerClient({
  branchId,
  canEdit,
  schoolIdentity,
  initialReportId,
  allowedReportIds,
}: ReportDesignerClientProps) {
  const { toast } = useToast();

  // Selection states
  const [selectedReportId, setSelectedReportId] = React.useState<string>(initialReportId || 'accounting_general_ledger');
  const [activeFormatTab, setActiveFormatTab] = React.useState<'branding' | 'pdf' | 'excel' | 'layout' | 'signatories'>('branding');
  const [previewMode, setPreviewMode] = React.useState<'pdf' | 'excel'>('pdf');
  const [isFullScreenPreview, setIsFullScreenPreview] = React.useState<boolean>(false);
  const [previewZoom, setPreviewZoom] = React.useState<number>(100);

  React.useEffect(() => {
    if (initialReportId) {
      setSelectedReportId(initialReportId);
    }
  }, [initialReportId]);

  // Loaded template & definition state
  const [template, setTemplate] = React.useState<ReportCustomizationTemplate | null>(null);
  const [reportDef, setReportDef] = React.useState<ReportDefinition | null>(null);
  const [isLoading, setIsLoading] = React.useState<boolean>(true);
  const [isSaving, setIsSaving] = React.useState<boolean>(false);
  const [isDirty, setIsDirty] = React.useState<boolean>(false);

  const selectableReports = React.useMemo(() => allowedReportIds
    ? REPORT_REGISTRY.filter((definition) => allowedReportIds.includes(definition.id))
    : REPORT_REGISTRY, [allowedReportIds]);
  const selectedDefinition = selectableReports.find((definition) => definition.id === selectedReportId) ?? selectableReports[0];
  const selectedModule = selectedDefinition?.moduleId;
  const availableReports = selectableReports.filter((definition) => definition.moduleId === selectedModule);

  // Load report definition & active template
  React.useEffect(() => {
    let cancelled = false;
    async function loadTemplate() {
      setIsLoading(true);
      const def = selectedDefinition;
      if (!def) {
        setTemplate(null);
        setReportDef(null);
        setIsLoading(false);
        return;
      }
      setReportDef(def);

      try {
        const loaded = await getReportTemplate(def.id, branchId);
        if (!cancelled) {
          // Sync school identity from settings whenever available
          if (schoolIdentity?.schoolName) {
            loaded.pdf.schoolName = schoolIdentity.schoolName;
          }
          if (schoolIdentity?.address) {
            loaded.pdf.address = schoolIdentity.address;
          }
          if (schoolIdentity?.phone) {
            loaded.pdf.phone = schoolIdentity.phone;
          }
          if (schoolIdentity?.email) {
            loaded.pdf.email = schoolIdentity.email;
          }
          loaded.pdf.logoUrl = schoolIdentity?.logoUrl || '';
          if (schoolIdentity?.logoUrl) loaded.pdf.showLogo = true;

          setTemplate(loaded);
          setIsDirty(false);
        }
      } catch (err) {
        console.error('Failed to load report template:', err);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    loadTemplate();
    return () => {
      cancelled = true;
    };
  }, [selectedDefinition, branchId, schoolIdentity]);

  // Sync latest school settings into current report template
  const handleSyncSchoolSettings = () => {
    if (!template) return;
    const sName = schoolIdentity?.schoolName || template.pdf.schoolName || 'SGPC Institutional School';
    const sAddr = schoolIdentity?.address || template.pdf.address || '';
    const sPhone = schoolIdentity?.phone || template.pdf.phone || '';
    const sEmail = schoolIdentity?.email || template.pdf.email || '';
    const sLogo = schoolIdentity?.logoUrl || '';

    setTemplate({
      ...template,
      pdf: {
        ...template.pdf,
        schoolName: sName,
        address: sAddr,
        phone: sPhone,
        email: sEmail,
        logoUrl: sLogo,
        showLogo: Boolean(sLogo || template.pdf.showLogo),
      },
    });
    setIsDirty(true);
    toast({
      title: 'School Settings Synced 🟢',
      description: `Loaded "${sName}" identity, contact details, and logo into report header.`,
    });
  };

  // Handle module switch
  const handleModuleChange = (mod: ReportModuleId) => {
    const first = selectableReports.find((definition) => definition.moduleId === mod);
    if (first) setSelectedReportId(first.id);
  };

  // Reordering columns
  const moveColumn = (index: number, direction: 'up' | 'down', format: 'pdf' | 'excel') => {
    if (!template) return;
    const targetCols = format === 'pdf' ? [...template.pdf.columns] : [...template.excel.columns];
    const targetIndex = direction === 'up' ? index - 1 : index + 1;

    if (targetIndex < 0 || targetIndex >= targetCols.length) return;

    const temp = targetCols[index];
    targetCols[index] = targetCols[targetIndex];
    targetCols[targetIndex] = temp;

    // Re-assign order indices
    targetCols.forEach((col, idx) => {
      col.order = idx;
    });

    if (format === 'pdf') {
      setTemplate({
        ...template,
        pdf: { ...template.pdf, columns: targetCols },
      });
    } else {
      setTemplate({
        ...template,
        excel: { ...template.excel, columns: targetCols },
      });
    }
    setIsDirty(true);
  };

  // Toggle column visibility
  const toggleColumnVisibility = (colId: string, format: 'pdf' | 'excel') => {
    if (!template) return;
    if (format === 'pdf') {
      const updated = template.pdf.columns.map((c) =>
        c.id === colId ? { ...c, visible: !c.visible } : c
      );
      setTemplate({ ...template, pdf: { ...template.pdf, columns: updated } });
    } else {
      const updated = template.excel.columns.map((c) =>
        c.id === colId ? { ...c, visible: !c.visible } : c
      );
      setTemplate({ ...template, excel: { ...template.excel, columns: updated } });
    }
    setIsDirty(true);
  };

  // Update column properties
  const updateColumnProp = (
    colId: string,
    field: keyof CustomColumnConfig,
    value: any,
    format: 'pdf' | 'excel'
  ) => {
    if (!template) return;
    if (format === 'pdf') {
      const updated = template.pdf.columns.map((c) =>
        c.id === colId ? { ...c, [field]: value } : c
      );
      setTemplate({ ...template, pdf: { ...template.pdf, columns: updated } });
    } else {
      const updated = template.excel.columns.map((c) =>
        c.id === colId ? { ...c, [field]: value } : c
      );
      setTemplate({ ...template, excel: { ...template.excel, columns: updated } });
    }
    setIsDirty(true);
  };

  // Apply quick preset
  const handleApplyPreset = (preset: TemplatePresetCategory) => {
    if (!template) return;
    const updated = applyPresetToTemplate(template, preset);
    setTemplate(updated);
    setIsDirty(true);
    toast({
      title: `${preset} Applied`,
      description: `Report layout has been styled with ${preset} specifications.`,
    });
  };

  // Save template
  const handleSaveTemplate = async () => {
    if (!template || !canEdit) return;
    setIsSaving(true);
    try {
      const saved = await saveReportTemplate(template, branchId);
      setTemplate(saved);
      setIsDirty(false);
      toast({
        title: 'Template Saved Successfully 🟢',
        description: `Customized settings for ${template.name} are active for this school.`,
      });
    } catch (err: any) {
      toast({
        title: 'Failed to Save Template',
        description: err.message || 'Database rejected template update.',
        variant: 'destructive',
      });
    } finally {
      setIsSaving(false);
    }
  };

  // Reset to factory defaults
  const handleResetToDefault = async () => {
    if (!selectedDefinition) return;
    if (confirm('Are you sure you want to restore the factory default settings for this report? All custom column names, ordering, and styling will be reset.')) {
      setIsLoading(true);
      try {
        const resetTpl = await resetReportTemplateToDefault(selectedDefinition.id, branchId);
        setTemplate(resetTpl);
        setIsDirty(false);
        toast({
          title: 'Reset to Factory Defaults',
          description: 'Original report layout has been restored.',
        });
      } catch (err: any) {
        toast({
          title: 'Reset Failed',
          description: err.message,
          variant: 'destructive',
        });
      } finally {
        setIsLoading(false);
      }
    }
  };

  // Test Export: Download Sample PDF
  const handleTestPdfExport = async () => {
    if (!template || !reportDef) return;
    try {
      toast({
        title: 'Generating Test PDF...',
        description: 'Rendering customized PDF with representative institutional data.',
      });
      await downloadCustomPdfFile(template, reportDef, reportDef.sampleData, {
        schoolName: schoolIdentity?.schoolName || template.pdf.schoolName,
        branchName: schoolIdentity?.schoolName || template.pdf.schoolName,
        filename: `${reportDef.id}_sample`,
        sample: true,
      });
      toast({
        title: 'Sample PDF download started',
        description: `${template.pdf.paperSize} (${template.pdf.orientation}) with sample data.`,
      });
    } catch (err: any) {
      toast({
        title: 'PDF Generation Error',
        description: err.message || 'Failed to render sample PDF.',
        variant: 'destructive',
      });
    }
  };

  // Test Export: Download Sample Excel
  const handleTestExcelExport = () => {
    if (!template || !reportDef) return;
    try {
      downloadCustomExcelFile(template, reportDef, reportDef.sampleData, {
        schoolName: schoolIdentity?.schoolName || template.pdf.schoolName,
        branchName: schoolIdentity?.schoolName || template.pdf.schoolName,
        filename: `${reportDef.id}_sample`,
        sample: true,
      });
      toast({
        title: 'Sample workbook download started',
      });
    } catch (err: any) {
      toast({
        title: 'Excel Generation Error',
        description: err.message || 'Failed to generate workbook.',
        variant: 'destructive',
      });
    }
  };

  // Export all templates JSON bundle
  const handleExportBundle = () => {
    try {
      const jsonStr = exportTemplatesBundle(branchId);
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `SGPC_Report_Templates_${branchId || 'School'}_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast({
        title: 'Templates Exported',
        description: 'Saved complete template configuration bundle JSON.',
      });
    } catch (err: any) {
      toast({
        title: 'Export Failed',
        description: err.message,
        variant: 'destructive',
      });
    }
  };

  // Import templates JSON bundle
  const handleImportBundle = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const content = event.target?.result as string;
        const res = await importTemplatesBundle(content, branchId);
        if (res.importedCount > 0) {
          toast({
            title: 'Templates Imported 🟢',
            description: `Successfully restored ${res.importedCount} customized report configurations.`,
          });
          // Reload current
          if (!selectedDefinition) return;
          const loaded = await getReportTemplate(selectedDefinition.id, branchId);
          setTemplate(loaded);
        } else {
          toast({
            title: 'No Templates Imported',
            description: res.errors.join(', ') || 'File did not contain valid templates.',
            variant: 'destructive',
          });
        }
      } catch (err: any) {
        toast({
          title: 'Import Error',
          description: err.message,
          variant: 'destructive',
        });
      }
    };
    reader.readAsText(file);
  };

  // Signatory Helpers
  const addSignatory = () => {
    if (!template) return;
    const newSig: PdfSignatoryConfig = {
      id: `sig_${Date.now()}`,
      title: 'Authorized Official',
      designation: 'SGPC Institution',
      showSignatureLine: true,
    };
    setTemplate({
      ...template,
      pdf: {
        ...template.pdf,
        signatories: [...template.pdf.signatories, newSig],
      },
    });
    setIsDirty(true);
  };

  const removeSignatory = (id: string) => {
    if (!template) return;
    setTemplate({
      ...template,
      pdf: {
        ...template.pdf,
        signatories: template.pdf.signatories.filter((s) => s.id !== id),
      },
    });
    setIsDirty(true);
  };

  const updateSignatory = (id: string, field: keyof PdfSignatoryConfig, val: any) => {
    if (!template) return;
    setTemplate({
      ...template,
      pdf: {
        ...template.pdf,
        signatories: template.pdf.signatories.map((s) => (s.id === id ? { ...s, [field]: val } : s)),
      },
    });
    setIsDirty(true);
  };

  if (!selectedDefinition) return <p className="py-8 text-center text-sm text-muted-foreground">No available templates.</p>;

  if (isLoading || !template || reportDef?.id !== selectedDefinition.id) {
    return (
      <div className="flex h-64 items-center justify-center rounded-2xl border border-dashed p-8 text-center text-muted-foreground">
        <div className="space-y-3">
          <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          <p className="text-sm font-medium">Loading Report Customization Centre...</p>
        </div>
      </div>
    );
  }

  // Active columns for preview
  const currentFormatCols = activeFormatTab === 'excel' ? template.excel.columns : template.pdf.columns;
  const activeCols = [...currentFormatCols].filter((c) => c.visible).sort((a, b) => a.order - b.order);

  // Auto-landscape recommendation check
  const isLandscapeRecommended = activeCols.length > 6;

  // Render realistic live document preview (shared between inline card and full-screen view)
  const renderDocumentPreview = (isFull: boolean = false) => {
    if (!template || !reportDef) return null;

    // Calculate actual sample totals for numeric/currency columns
    const sampleTotals: Record<string, number> = {};
    if (reportDef && reportDef.sampleData) {
      reportDef.sampleData.forEach((row) => {
        activeCols.forEach((col) => {
          if (col.type === 'currency' || col.numberFormat === 'currency_inr') {
            const num = typeof row[col.id] === 'number' ? row[col.id] : parseFloat(String(row[col.id])) || 0;
            sampleTotals[col.id] = (sampleTotals[col.id] || 0) + num;
          }
        });
      });
    }

    const totalWeight = activeCols.reduce((sum, c) => sum + (c.width || 10), 0) || 1;
    const isLandscape = template.pdf.orientation === 'landscape';

    if (previewMode === 'excel') {
      return (
        <div className={`border rounded-xl bg-white text-slate-900 shadow-md overflow-hidden text-xs ${isFull ? 'w-full max-w-6xl' : 'w-full'}`}>
          {/* Excel Ribbon */}
          <div
            style={{ backgroundColor: template.excel.headerBgColor || '#047857' }}
            className="text-white p-3 flex flex-wrap items-center justify-between font-mono text-[11px] gap-2 shadow-sm"
          >
            <span className="font-bold flex items-center gap-1.5">
              <FileSpreadsheet className="h-4 w-4" /> {template.excel.sheetName || reportDef.title}.xlsx
            </span>
            <span className="text-[10px] opacity-90 bg-black/20 px-2 py-0.5 rounded">
              {template.excel.freezePanes ? 'Frozen Panes Active' : 'Normal Scroll'} •{' '}
              {template.excel.enableFilters ? 'AutoFilters Active' : 'No Filters'}
            </span>
          </div>

          {/* Grid Table */}
          <div className="overflow-x-auto max-h-[680px]">
            <table className="w-full border-collapse text-[11px]">
              <thead>
                <tr className="bg-slate-100 text-slate-700 font-mono text-[10px]">
                  <th className="border border-slate-300 p-1 w-10 text-center bg-slate-200">#</th>
                  {activeCols.map((col, cIdx) => (
                    <th key={col.id} className="border border-slate-300 p-1 text-center font-bold text-slate-600">
                      {String.fromCharCode(65 + (cIdx % 26))}
                    </th>
                  ))}
                </tr>
                <tr style={{ backgroundColor: template.excel.headerBgColor || '#047857', color: template.excel.headerTextColor || '#ffffff' }}>
                  <td className="border border-slate-400 p-2 text-center font-mono text-[10px] bg-slate-200 text-slate-700 font-bold">
                    1
                  </td>
                  {activeCols.map((col) => (
                    <th
                      key={col.id}
                      style={{
                        textAlign: (col.align === 'justified' ? 'justify' : col.align) || 'left',
                        width: `${((col.width || 10) / totalWeight) * 100}%`,
                      }}
                      className="border border-slate-400/60 p-2 font-bold whitespace-nowrap"
                    >
                      {(col.customHeader || col.id).replace(/₹/g, 'Rs.')} {template.excel.enableFilters && '▼'}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {reportDef.sampleData.slice(0, isFull ? 12 : 6).map((row, rIdx) => (
                  <tr
                    key={rIdx}
                    style={{
                      backgroundColor: template.excel.zebraStripe && rIdx % 2 === 1 ? '#f8fafc' : '#ffffff',
                    }}
                    className="hover:bg-blue-50/50 border-b transition-colors"
                  >
                    <td className="border border-slate-200 p-1.5 text-center font-mono text-[10px] bg-slate-100 text-slate-600">
                      {rIdx + 2}
                    </td>
                    {activeCols.map((col) => (
                      <td
                        key={col.id}
                        style={{ textAlign: (col.align === 'justified' ? 'justify' : col.align) || 'left' }}
                        className="border border-slate-200 p-2 text-slate-800 whitespace-nowrap font-medium"
                      >
                        {(col.numberFormat === 'currency_inr' || col.type === 'currency') && typeof row[col.id] === 'number'
                          ? `₹${row[col.id].toLocaleString('en-IN')}`
                          : String(row[col.id] ?? '')}
                      </td>
                    ))}
                  </tr>
                ))}

                {template.excel.showTotalsRow && (
                  <tr className="bg-slate-100 font-bold border-t-2 border-slate-400">
                    <td className="border border-slate-300 p-2 text-center font-mono text-[10px] bg-slate-200 text-slate-700 font-bold">
                      {reportDef.sampleData.slice(0, isFull ? 12 : 6).length + 2}
                    </td>
                    {activeCols.map((col, idx) => (
                      <td key={col.id} style={{ textAlign: (col.align === 'justified' ? 'justify' : col.align) || 'left' }} className="border border-slate-300 p-2 font-bold text-slate-900">
                        {idx === 0
                          ? 'TOTAL'
                          : (col.numberFormat === 'currency_inr' || col.type === 'currency') && sampleTotals[col.id] !== undefined
                          ? 'Rs. ' + sampleTotals[col.id].toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                          : ''}
                      </td>
                    ))}
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Excel Sheet Bar */}
          <div className="bg-slate-100 border-t p-1.5 flex items-center gap-1.5 text-[10px]">
            <span className="bg-white border rounded px-2.5 py-0.5 font-bold text-emerald-800 shadow-xs">
              {template.excel.sheetName}
            </span>
            {template.excel.includeSummarySheet && (
              <span className="text-slate-600 px-2.5 py-0.5 font-medium">Summary & Totals</span>
            )}
          </div>
        </div>
      );
    }

    // Realistic PDF Document View
    return (
      <div
        style={{
          paddingTop: `${Math.max(16, template.pdf.marginTop || 36)}px`,
          paddingBottom: `${Math.max(16, template.pdf.marginBottom || 45)}px`,
          paddingLeft: `${Math.max(16, template.pdf.marginLeft || 36)}px`,
          paddingRight: `${Math.max(16, template.pdf.marginRight || 36)}px`,
        }}
        className={`mx-auto bg-white text-slate-900 shadow-xl rounded-xl border relative flex flex-col justify-between overflow-hidden transition-all duration-200 ${
          isLandscape
            ? isFull
              ? 'w-full max-w-5xl min-h-[580px]'
              : 'w-full max-w-3xl min-h-[520px]'
            : isFull
            ? 'w-full max-w-3xl min-h-[700px]'
            : 'w-full max-w-2xl min-h-[560px]'
        }`}
      >
        {/* Diagonally Rotated Watermark */}
        {template.pdf.watermarkText && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-0 overflow-hidden">
            <span className="transform -rotate-30 text-3xl sm:text-5xl md:text-6xl font-black uppercase tracking-widest text-slate-900/[0.07] border-4 border-dashed border-slate-900/[0.07] p-6 rounded-3xl select-none text-center">
              {template.pdf.watermarkText}
            </span>
          </div>
        )}

        <div className="relative z-10 space-y-4">
          {/* School Header Banner */}
          {template.pdf.showHeader !== false && (
            <div
              style={{
                backgroundColor: template.pdf.headerBgColor || '#1e3a8a',
                color: template.pdf.headerTextColor || '#ffffff',
                textAlign: template.pdf.headerAlignment || 'left',
              }}
              className="p-4 rounded-lg space-y-2 relative overflow-hidden shadow-sm"
            >
              <div className="flex items-center justify-between gap-4">
                {/* Logo + School Identity */}
                <div className="flex items-center gap-3">
                  {template.pdf.showLogo && schoolIdentity?.logoUrl && (
                    <div className="shrink-0 bg-white/10 p-1 rounded-lg backdrop-blur-xs">
                      <img
                        src={schoolIdentity.logoUrl}
                        alt="School Logo"
                        className="object-contain rounded"
                        style={{
                          width: `${template.pdf.logoWidth || 48}px`,
                          height: `${template.pdf.logoWidth || 48}px`,
                        }}
                        onError={(e) => {
                          (e.target as HTMLElement).style.display = 'none';
                        }}
                      />
                    </div>
                  )}
                  <div>
                    <h4 className="font-black text-base sm:text-lg tracking-wide leading-tight">
                      {template.pdf.schoolName || schoolIdentity?.schoolName || 'SGPC INSTITUTIONAL NETWORK'}
                    </h4>
                    {(template.pdf.address || schoolIdentity?.address) && (
                      <p className="text-[10px] opacity-85 leading-tight mt-0.5">
                        {template.pdf.address || schoolIdentity?.address}
                      </p>
                    )}
                    <div className="flex flex-wrap gap-x-3 text-[9px] opacity-80 mt-1 font-mono">
                      {(template.pdf.phone || schoolIdentity?.phone) && (
                        <span>Tel: {template.pdf.phone || schoolIdentity?.phone}</span>
                      )}
                      {(template.pdf.email || schoolIdentity?.email) && (
                        <span>Email: {template.pdf.email || schoolIdentity?.email}</span>
                      )}
                      {schoolIdentity?.schoolCode && (
                        <span>Branch: {schoolIdentity.schoolCode}</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Header Meta Badge */}
                <div className="text-right shrink-0 space-y-0.5 text-[10px] opacity-90 hidden sm:block">
                  <span className="inline-block bg-white/20 px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider">
                    {template.pdf.paperSize} • {template.pdf.orientation.toUpperCase()}
                  </span>
                  <p className="font-mono text-[9px]">Session 2026-27</p>
                  <p className="text-[9px] opacity-75">Certified Official Record</p>
                </div>
              </div>

              {/* Title & Subtitle Bar */}
              <div className="pt-2 border-t border-white/20 flex flex-wrap items-center justify-between gap-2">
                <span className="font-black uppercase tracking-wider text-xs">
                  {template.pdf.reportTitle || reportDef.title}
                </span>
                {template.pdf.reportSubtitle && (
                  <span className="text-[10px] opacity-85 italic font-medium">
                    {template.pdf.reportSubtitle}
                  </span>
                )}
              </div>

              {/* Accent Line */}
              {template.pdf.showDividerLine !== false && (
                <div
                  style={{ backgroundColor: template.pdf.headerAccentColor || '#f59e0b' }}
                  className="absolute bottom-0 left-0 right-0 h-1"
                />
              )}
            </div>
          )}

          {/* Table */}
          <div className="overflow-x-auto">
            <table
              style={{
                fontSize: `${template.pdf.fontSize || 9}pt`,
                borderColor: template.pdf.tableBorderColor || '#cbd5e1',
                borderWidth: `${template.pdf.tableBorderWidth || 1}px`,
              }}
              className="w-full border-collapse border text-left"
            >
              <thead>
                <tr
                  style={{
                    backgroundColor: template.pdf.tableHeaderBgColor || template.pdf.headerBgColor || '#1e3a8a',
                    color: template.pdf.tableHeaderTextColor || '#ffffff',
                  }}
                >
                  {activeCols.map((col) => (
                    <th
                      key={col.id}
                      style={{
                        textAlign: (col.align === 'justified' ? 'justify' : col.align) || 'left',
                        width: `${((col.width || 10) / totalWeight) * 100}%`,
                        minWidth: col.type === 'currency' || col.numberFormat === 'currency_inr' ? '88px' : '60px',
                        borderColor: template.pdf.tableBorderColor || '#cbd5e1',
                      }}
                      className="border p-2 font-bold tracking-tight whitespace-nowrap"
                    >
                      {col.customHeader || col.id}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {reportDef.sampleData.slice(0, isFull ? 8 : 5).map((row, rIdx) => (
                  <tr
                    key={rIdx}
                    style={{
                      backgroundColor:
                        template.pdf.zebraStriping && rIdx % 2 === 1
                          ? template.pdf.zebraColor || '#f8fafc'
                          : '#ffffff',
                    }}
                    className="hover:bg-blue-50/30 transition-colors"
                  >
                    {activeCols.map((col) => (
                      <td
                        key={col.id}
                        style={{
                          textAlign: (col.align === 'justified' ? 'justify' : col.align) || 'left',
                          padding: `${Math.max(3, ((template.pdf.rowHeight || 16) - (template.pdf.fontSize || 9)) / 2)}px 8px`,
                          borderColor: template.pdf.tableBorderColor || '#e2e8f0',
                        }}
                        className={`border text-slate-800 ${col.type === 'currency' || col.numberFormat === 'currency_inr' ? 'whitespace-nowrap font-mono' : ''}`}
                      >
                        {(col.numberFormat === 'currency_inr' || col.type === 'currency') && typeof row[col.id] === 'number'
                          ? `₹ ${row[col.id].toLocaleString('en-IN')}`
                          : (col.numberFormat === 'currency_inr' || col.type === 'currency') && typeof row[col.id] === 'string' && /^-?\d+(\.\d+)?$/.test(row[col.id].trim())
                          ? `₹ ${parseFloat(row[col.id]).toLocaleString('en-IN')}`
                          : String(row[col.id] ?? '')}
                      </td>
                    ))}
                  </tr>
                ))}

                {/* Grand Totals */}
                {template.pdf.showGrandTotals && (
                  <tr
                    style={{
                      backgroundColor: template.pdf.totalsBgColor || '#f1f5f9',
                      color: template.pdf.totalsTextColor || '#0f172a',
                    }}
                    className="font-bold border-t-2 border-slate-400"
                  >
                    {activeCols.map((col, idx) => (
                      <td
                        key={col.id}
                        style={{
                          textAlign: (col.align === 'justified' ? 'justify' : col.align) || 'left',
                          padding: '6px 8px',
                          borderColor: template.pdf.tableBorderColor || '#cbd5e1',
                        }}
                        className="border font-black text-slate-950"
                      >
                        {idx === 0
                          ? 'GRAND TOTAL'
                          : (col.numberFormat === 'currency_inr' || col.type === 'currency') && sampleTotals[col.id] !== undefined
                          ? `₹ ${sampleTotals[col.id].toLocaleString('en-IN')}`
                          : col.numberFormat === 'currency_inr' || col.type === 'currency'
                          ? '₹ 0'
                          : ''}
                      </td>
                    ))}
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Footer & Signatories */}
        <div className="relative z-10 mt-6 pt-4 space-y-4">
          {/* Signatories */}
          {template.pdf.signatories && template.pdf.signatories.length > 0 && (
            <div
              className={`grid gap-4 pt-3 ${
                template.pdf.signatories.length === 1
                  ? 'grid-cols-1 max-w-xs mx-auto'
                  : template.pdf.signatories.length === 2
                  ? 'grid-cols-2'
                  : template.pdf.signatories.length === 4
                  ? 'grid-cols-4'
                  : 'grid-cols-3'
              }`}
            >
              {template.pdf.signatories.map((sig) => (
                <div key={sig.id} className="text-center space-y-1">
                  {sig.showSignatureLine && <div className="border-b-2 border-slate-400 w-3/4 mx-auto pb-6" />}
                  <p className="font-bold text-[11px] text-slate-900">{sig.title}</p>
                  {sig.name && <p className="text-[10px] text-slate-700 font-medium">{sig.name}</p>}
                  {sig.designation && <p className="text-[9px] text-slate-500">{sig.designation}</p>}
                </div>
              ))}
            </div>
          )}

          {/* Document Footer Notice */}
          <div className="border-t pt-2 flex flex-wrap items-center justify-between text-[10px] text-slate-500 gap-2 font-mono">
            <span>
              {template.pdf.confidentialityNotice || 'SGPC Institutional Ledger • Official Certified Record'}
            </span>
            <span>{template.pdf.pageNumberFormat.replace('X', '1').replace('Y', '1')}</span>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Header Card */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border bg-card p-5 shadow-sm md:flex-row md:items-center">
        <div>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="bg-primary/5 text-primary">
              Multi-Module Report Engine
            </Badge>
            {isDirty && (
              <Badge variant="secondary" className="bg-amber-100 text-amber-900 border-amber-300">
                Unsaved Customizations
              </Badge>
            )}
            <Badge variant="outline" className="text-xs">
              Revision v{template.version}
            </Badge>
          </div>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-foreground">
            Report Designer & Export Settings
          </h2>
          <p className="text-sm text-muted-foreground">
            Customize column order, headings, widths, PDF typography, headers, footers, signatories and Excel formulas.
          </p>
        </div>

        {/* Global Action Toolbar */}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleTestPdfExport}
            className="border-rose-200 text-rose-700 hover:bg-rose-50 hover:text-rose-800"
          >
            <Download className="mr-1.5 h-4 w-4" />
            Test PDF
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleTestExcelExport}
            className="border-emerald-200 text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800"
          >
            <FileSpreadsheet className="mr-1.5 h-4 w-4" />
            Test Excel
          </Button>

          <Button
            size="sm"
            onClick={handleSaveTemplate}
            disabled={!canEdit || isSaving}
            className="bg-primary text-primary-foreground"
          >
            <Save className="mr-1.5 h-4 w-4" />
            {isSaving ? 'Saving...' : 'Save Template'}
          </Button>

          <Button
            variant="ghost"
            size="sm"
            onClick={handleResetToDefault}
            title="Reset to factory defaults"
            className="text-muted-foreground hover:text-destructive"
          >
            <RotateCcw className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Module and Report Selector Row */}
      <div className="grid gap-4 md:grid-cols-2">
        {/* Module Picker */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              1. Application Module
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Select value={selectedModule} onValueChange={(val) => handleModuleChange(val as ReportModuleId)}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Choose Module" />
              </SelectTrigger>
              <SelectContent>
                {REPORT_MODULES.filter((mod) => selectableReports.some((definition) => definition.moduleId === mod.id)).map((mod) => (
                  <SelectItem key={mod.id} value={mod.id}>
                    <div className="flex items-center justify-between w-full">
                      <span className="font-medium">{mod.name}</span>
                      <span className="ml-2 text-xs text-muted-foreground font-gurmukhi">{mod.punjabi}</span>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </CardContent>
        </Card>

        {/* Report Picker */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              2. Specific Report to Customize
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Select value={selectedDefinition.id} onValueChange={setSelectedReportId}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Choose Report" />
              </SelectTrigger>
              <SelectContent>
                {availableReports.map((rep: ReportDefinition) => (
                  <SelectItem key={rep.id} value={rep.id}>
                    <div className="flex items-center justify-between w-full">
                      <span className="font-medium">{rep.title}</span>
                      <span className="ml-2 text-xs text-muted-foreground">({rep.category})</span>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </CardContent>
        </Card>
      </div>

      {/* Active Report Banner & Quick Presets */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-muted/30 px-4 py-3">
        <div className="flex items-center gap-2">
          <Badge className="bg-slate-800 text-white">{reportDef.category}</Badge>
          <span className="font-semibold text-foreground">{reportDef.title}</span>
          {reportDef.punjabiTitle && (
            <span className="text-xs text-muted-foreground font-gurmukhi">({reportDef.punjabiTitle})</span>
          )}
        </div>

        {/* Preset Buttons */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-medium text-muted-foreground flex items-center mr-1">
            <Sparkles className="mr-1 h-3.5 w-3.5 text-amber-500" /> Apply Preset:
          </span>
          {(['Standard School Report', 'Financial Statement', 'Audit Report', 'Fee Collection Report', 'Official Letterhead'] as TemplatePresetCategory[]).map(
            (preset) => (
              <Button
                key={preset}
                variant="outline"
                size="sm"
                className="h-7 text-xs"
                onClick={() => handleApplyPreset(preset)}
              >
                {preset}
              </Button>
            )
          )}
        </div>
      </div>

      {/* Main Designer Grid: Controls (Left) vs Live Preview (Right) */}
      <div className="grid gap-6 xl:grid-cols-[1fr_1.35fr] items-start">
        {/* Left Column: Customization Controls */}
        <Card className="flex flex-col shadow-sm">
          <CardHeader className="border-b pb-3">
            <Tabs value={activeFormatTab} onValueChange={(v: any) => setActiveFormatTab(v)}>
              <TabsList className="grid w-full grid-cols-5">
                <TabsTrigger value="branding" className="text-xs font-bold">
                  <Building2 className="mr-1.5 h-3.5 w-3.5 text-amber-600" /> Header
                </TabsTrigger>
                <TabsTrigger value="pdf" className="text-xs font-bold">
                  <Columns className="mr-1.5 h-3.5 w-3.5 text-rose-600" /> Columns
                </TabsTrigger>
                <TabsTrigger value="excel" className="text-xs font-bold">
                  <FileSpreadsheet className="mr-1.5 h-3.5 w-3.5 text-emerald-600" /> Excel
                </TabsTrigger>
                <TabsTrigger value="layout" className="text-xs font-bold">
                  <Settings2 className="mr-1.5 h-3.5 w-3.5 text-blue-600" /> Setup
                </TabsTrigger>
                <TabsTrigger value="signatories" className="text-xs font-bold">
                  <FileCheck2 className="mr-1.5 h-3.5 w-3.5 text-indigo-600" /> Signatures
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </CardHeader>

          <CardContent className="p-4 space-y-4 flex-1 overflow-y-auto max-h-[760px]">
            {/* TAB 0: SCHOOL HEADER & BRANDING */}
            {activeFormatTab === 'branding' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between bg-amber-50/70 border border-amber-200 p-3 rounded-2xl">
                  <div>
                    <h4 className="text-xs font-black text-amber-950 flex items-center gap-1.5">
                      <Building2 className="h-4 w-4 text-amber-700" /> School Header & Identity
                    </h4>
                    <p className="text-[11px] text-amber-800 font-medium mt-0.5">
                      Automatically linked to your school customization settings.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleSyncSchoolSettings}
                    className="h-8 text-xs font-bold gap-1.5 bg-white hover:bg-amber-100 border-amber-300 text-amber-900 shadow-xs rounded-xl"
                  >
                    <RefreshCw className="h-3 w-3" /> Sync from Settings
                  </Button>
                </div>

                <div className="space-y-3">
                  <div className="space-y-1">
                    <Label className="text-xs font-bold">School Name (Header Display)</Label>
                    <Input
                      value={template.pdf.schoolName || ''}
                      placeholder="e.g. BABA AJAPAL SINGH KHALSA PUBLIC SCHOOL"
                      onChange={(e) => {
                        setTemplate({ ...template, pdf: { ...template.pdf, schoolName: e.target.value } });
                        setIsDirty(true);
                      }}
                      className="h-8 text-xs font-semibold"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label className="text-xs font-bold">Report Main Title</Label>
                      <Input
                        value={template.pdf.reportTitle || reportDef.title}
                        onChange={(e) => {
                          setTemplate({ ...template, pdf: { ...template.pdf, reportTitle: e.target.value } });
                          setIsDirty(true);
                        }}
                        className="h-8 text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs font-bold">Subtitle / Section</Label>
                      <Input
                        value={template.pdf.reportSubtitle || ''}
                        placeholder="e.g. Official Accounting Statement"
                        onChange={(e) => {
                          setTemplate({ ...template, pdf: { ...template.pdf, reportSubtitle: e.target.value } });
                          setIsDirty(true);
                        }}
                        className="h-8 text-xs"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <Label className="text-xs font-bold">School Address</Label>
                    <Input
                      value={template.pdf.address || ''}
                      placeholder="Campus Address, City, Punjab"
                      onChange={(e) => {
                        setTemplate({ ...template, pdf: { ...template.pdf, address: e.target.value } });
                        setIsDirty(true);
                      }}
                      className="h-8 text-xs"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label className="text-xs font-bold">Contact Phone</Label>
                      <Input
                        value={template.pdf.phone || ''}
                        placeholder="+91 98765 43210"
                        onChange={(e) => {
                          setTemplate({ ...template, pdf: { ...template.pdf, phone: e.target.value } });
                          setIsDirty(true);
                        }}
                        className="h-8 text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs font-bold">Contact Email</Label>
                      <Input
                        value={template.pdf.email || ''}
                        placeholder="school@sgpc.org"
                        onChange={(e) => {
                          setTemplate({ ...template, pdf: { ...template.pdf, email: e.target.value } });
                          setIsDirty(true);
                        }}
                        className="h-8 text-xs"
                      />
                    </div>
                  </div>

                  {/* Header Colors */}
                  <div className="rounded-2xl border p-3.5 space-y-3 bg-muted/10">
                    <h5 className="text-[11px] font-black uppercase tracking-wider text-muted-foreground">
                      Header Colors & Accent Line
                    </h5>
                    <div className="grid grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <Label className="text-[10px] text-muted-foreground">Background Color</Label>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={template.pdf.headerBgColor || '#1e3a8a'}
                            onChange={(e) => {
                              setTemplate({ ...template, pdf: { ...template.pdf, headerBgColor: e.target.value } });
                              setIsDirty(true);
                            }}
                            className="h-8 w-10 cursor-pointer rounded-lg border p-0"
                          />
                          <span className="text-[11px] font-mono">{template.pdf.headerBgColor || '#1e3a8a'}</span>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <Label className="text-[10px] text-muted-foreground">Accent Line Color</Label>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={template.pdf.headerAccentColor || '#f59e0b'}
                            onChange={(e) => {
                              setTemplate({ ...template, pdf: { ...template.pdf, headerAccentColor: e.target.value } });
                              setIsDirty(true);
                            }}
                            className="h-8 w-10 cursor-pointer rounded-lg border p-0"
                          />
                          <span className="text-[11px] font-mono">{template.pdf.headerAccentColor || '#f59e0b'}</span>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <Label className="text-[10px] text-muted-foreground">Header Text Color</Label>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={template.pdf.headerTextColor || '#ffffff'}
                            onChange={(e) => {
                              setTemplate({ ...template, pdf: { ...template.pdf, headerTextColor: e.target.value } });
                              setIsDirty(true);
                            }}
                            className="h-8 w-10 cursor-pointer rounded-lg border p-0"
                          />
                          <span className="text-[11px] font-mono">{template.pdf.headerTextColor || '#ffffff'}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Logo Options */}
                  <div className="rounded-2xl border p-3.5 space-y-3 bg-muted/10">
                    <div className="flex items-center justify-between">
                      <div>
                        <Label htmlFor="hdrShowLogo" className="text-xs font-bold cursor-pointer">
                          Include School Logo
                        </Label>
                        <p className="text-[10px] text-muted-foreground">
                          Renders official school crest or badge in document header.
                        </p>
                      </div>
                      <Switch
                        id="hdrShowLogo"
                        checked={template.pdf.showLogo}
                        onCheckedChange={(checked) => {
                          setTemplate({ ...template, pdf: { ...template.pdf, showLogo: checked } });
                          setIsDirty(true);
                        }}
                      />
                    </div>

                    {template.pdf.showLogo && (
                      <div className="grid grid-cols-3 gap-3 pt-1">
                        <div className="col-span-2 space-y-1">
                          <Label className="text-[10px] text-muted-foreground">Logo URL</Label>
                          <Input
                            value={schoolIdentity?.logoUrl || ''}
                            placeholder="No logo set in school profile"
                            readOnly
                            className="h-7 bg-muted text-xs"
                          />
                          <p className="text-[10px] text-muted-foreground">Fetched from the branch school profile settings.</p>
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[10px] text-muted-foreground">Width (px)</Label>
                          <Input
                            type="number"
                            min="24"
                            max="96"
                            value={template.pdf.logoWidth || 48}
                            onChange={(e) => {
                              setTemplate({ ...template, pdf: { ...template.pdf, logoWidth: Number(e.target.value) || 48 } });
                              setIsDirty(true);
                            }}
                            className="h-7 text-xs text-center"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 1: PDF Table Columns */}
            {activeFormatTab === 'pdf' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-4 rounded-xl border border-amber-200 bg-amber-50/60 p-3 dark:border-amber-900 dark:bg-amber-950/20">
                  <div className="space-y-0.5">
                    <Label htmlFor="hideZeroBalance" className="text-xs font-bold">Hide zero-balance rows in financial reports</Label>
                    <p className="text-[11px] text-muted-foreground">When enabled, PDF and Excel exports omit rows whose balance-type columns are all zero. This setting is saved with this report template.</p>
                  </div>
                  <Switch
                    id="hideZeroBalance"
                    checked={Boolean(template.hideZeroBalance)}
                    onCheckedChange={(checked) => {
                      setTemplate({ ...template, hideZeroBalance: checked });
                      setIsDirty(true);
                    }}
                  />
                </div>
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-foreground flex items-center gap-1.5">
                      <Columns className="h-4 w-4 text-primary" /> Column Layout & Headers
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Reorder, rename headings, toggle visibility, and configure alignments.
                    </p>
                  </div>
                  <Badge variant="outline" className="text-xs font-bold">
                    {activeCols.length} of {template.pdf.columns.length} Visible
                  </Badge>
                </div>

                {/* Column Configuration List */}
                <div className="space-y-2 border rounded-2xl p-2.5 bg-muted/20">
                  {template.pdf.columns.map((col, idx) => (
                    <div
                      key={col.id}
                      className={`flex flex-col gap-2 rounded-xl border p-2.5 transition-colors ${
                        col.visible ? 'bg-background shadow-xs' : 'bg-muted/40 opacity-60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            onClick={() => toggleColumnVisibility(col.id, 'pdf')}
                            title={col.visible ? 'Hide column' : 'Show column'}
                          >
                            {col.visible ? (
                              <Eye className="h-4 w-4 text-emerald-600" />
                            ) : (
                              <EyeOff className="h-4 w-4 text-muted-foreground" />
                            )}
                          </Button>
                          <span className="text-xs font-mono text-muted-foreground">#{idx + 1}</span>
                          <span className="text-xs font-bold text-foreground">{col.id}</span>
                        </div>

                        {/* Reorder Buttons */}
                        <div className="flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6"
                            disabled={idx === 0}
                            onClick={() => moveColumn(idx, 'up', 'pdf')}
                          >
                            <MoveUp className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6"
                            disabled={idx === template.pdf.columns.length - 1}
                            onClick={() => moveColumn(idx, 'down', 'pdf')}
                          >
                            <MoveDown className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>

                      {col.visible && (
                        <div className="grid grid-cols-12 gap-2 pt-1 border-t">
                          <div className="col-span-6 space-y-1">
                            <Label className="text-[10px] text-muted-foreground">Custom header label</Label>
                            <Input
                              value={col.customHeader || ''}
                              onChange={(e) => updateColumnProp(col.id, 'customHeader', e.target.value, 'pdf')}
                              className="h-7 text-xs"
                            />
                          </div>
                          <div className="col-span-3 space-y-1">
                            <Label className="text-[10px] text-muted-foreground">Align</Label>
                            <Select
                              value={col.align}
                              onValueChange={(val: ReportAlignment) => updateColumnProp(col.id, 'align', val, 'pdf')}
                            >
                              <SelectTrigger className="h-7 text-xs">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="left">Left</SelectItem>
                                <SelectItem value="center">Center</SelectItem>
                                <SelectItem value="right">Right</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="col-span-3 space-y-1">
                            <Label className="text-[10px] text-muted-foreground">Width weight</Label>
                            <Input
                              type="number"
                              min="1"
                              max="100"
                              value={col.width}
                              onChange={(e) => updateColumnProp(col.id, 'width', Math.max(1, Math.min(100, Number(e.target.value) || 1)), 'pdf')}
                              className="h-7 text-xs"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {/* PDF Table Style Controls */}
                <div className="rounded-2xl border p-3.5 space-y-3 bg-muted/10">
                  <h4 className="text-xs font-black uppercase tracking-wider text-muted-foreground">
                    Table Styling & Typography
                  </h4>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="pdfZebra" className="text-xs cursor-pointer font-bold">
                        Zebra Striping
                      </Label>
                      <Switch
                        id="pdfZebra"
                        checked={template.pdf.zebraStriping}
                        onCheckedChange={(checked) => {
                          setTemplate({ ...template, pdf: { ...template.pdf, zebraStriping: checked } });
                          setIsDirty(true);
                        }}
                      />
                    </div>

                    <div className="flex items-center justify-between">
                      <Label htmlFor="pdfTotals" className="text-xs cursor-pointer font-bold">
                        Grand Totals Row
                      </Label>
                      <Switch
                        id="pdfTotals"
                        checked={template.pdf.showGrandTotals}
                        onCheckedChange={(checked) => {
                          setTemplate({ ...template, pdf: { ...template.pdf, showGrandTotals: checked } });
                          setIsDirty(true);
                        }}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label className="text-xs font-bold">Body font size (pt)</Label>
                      <Input
                        type="number"
                        min="5"
                        max="16"
                        step="0.5"
                        value={template.pdf.fontSize}
                        onChange={(e) => {
                          setTemplate({ ...template, pdf: { ...template.pdf, fontSize: Math.max(5, Math.min(16, Number(e.target.value) || 8)) } });
                          setIsDirty(true);
                        }}
                        className="h-8 text-xs font-bold"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs font-bold">Minimum row height (pt)</Label>
                      <Input
                        type="number"
                        min="10"
                        max="48"
                        value={template.pdf.rowHeight}
                        onChange={(e) => {
                          setTemplate({ ...template, pdf: { ...template.pdf, rowHeight: Math.max(10, Math.min(48, Number(e.target.value) || 16)) } });
                          setIsDirty(true);
                        }}
                        className="h-8 text-xs font-bold"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-1">
                    {([
                      ['Table header background', 'tableHeaderBgColor'],
                      ['Table header text', 'tableHeaderTextColor'],
                      ['Table border', 'tableBorderColor'],
                      ['Zebra row background', 'zebraColor'],
                      ['Totals background', 'totalsBgColor'],
                      ['Totals text', 'totalsTextColor'],
                    ] as const).map(([label, key]) => (
                      <div key={key} className="space-y-1">
                        <Label className="text-[10px] text-muted-foreground">{label}</Label>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={template.pdf[key] || '#ffffff'}
                            onChange={(e) => {
                              setTemplate({ ...template, pdf: { ...template.pdf, [key]: e.target.value } });
                              setIsDirty(true);
                            }}
                            className="h-8 w-10 cursor-pointer rounded-lg border p-0"
                          />
                          <span className="text-xs font-mono">{template.pdf[key] || '#ffffff'}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: Excel Settings */}
            {activeFormatTab === 'excel' && (
              <div className="space-y-4">
                <div className="space-y-1">
                  <Label className="text-xs font-bold">Excel Worksheet Name</Label>
                  <Input
                    value={template.excel.sheetName || reportDef.title}
                    onChange={(e) => {
                      setTemplate({ ...template, excel: { ...template.excel, sheetName: e.target.value } });
                      setIsDirty(true);
                    }}
                    className="h-8 text-xs font-semibold"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs font-bold">Header Background Color</Label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={template.excel.headerBgColor || '#047857'}
                        onChange={(e) => {
                          setTemplate({ ...template, excel: { ...template.excel, headerBgColor: e.target.value } });
                          setIsDirty(true);
                        }}
                        className="h-8 w-10 cursor-pointer rounded-lg border p-0"
                      />
                      <span className="text-xs font-mono">{template.excel.headerBgColor || '#047857'}</span>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <Label className="text-xs font-bold">Header Text Color</Label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={template.excel.headerTextColor || '#ffffff'}
                        onChange={(e) => {
                          setTemplate({ ...template, excel: { ...template.excel, headerTextColor: e.target.value } });
                          setIsDirty(true);
                        }}
                        className="h-8 w-10 cursor-pointer rounded-lg border p-0"
                      />
                      <span className="text-xs font-mono">{template.excel.headerTextColor || '#ffffff'}</span>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border p-3.5 space-y-3 bg-muted/10">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="xlFreeze" className="text-xs font-bold cursor-pointer">
                      Freeze Header Panes
                    </Label>
                    <Switch
                      id="xlFreeze"
                      checked={template.excel.freezePanes}
                      onCheckedChange={(checked) => {
                        setTemplate({ ...template, excel: { ...template.excel, freezePanes: checked } });
                        setIsDirty(true);
                      }}
                    />
                  </div>

                  <div className="flex items-center justify-between">
                    <Label htmlFor="xlFilters" className="text-xs font-bold cursor-pointer">
                      Enable AutoFilters on Columns
                    </Label>
                    <Switch
                      id="xlFilters"
                      checked={template.excel.enableFilters}
                      onCheckedChange={(checked) => {
                        setTemplate({ ...template, excel: { ...template.excel, enableFilters: checked } });
                        setIsDirty(true);
                      }}
                    />
                  </div>

                  <div className="flex items-center justify-between">
                    <Label htmlFor="xlTotals" className="text-xs font-bold cursor-pointer">
                      Show Totals Summary Row
                    </Label>
                    <Switch
                      id="xlTotals"
                      checked={template.excel.showTotalsRow}
                      onCheckedChange={(checked) => {
                        setTemplate({ ...template, excel: { ...template.excel, showTotalsRow: checked } });
                        setIsDirty(true);
                      }}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: Page & Layout Setup */}
            {activeFormatTab === 'layout' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs font-bold">Paper Size</Label>
                    <Select
                      value={template.pdf.paperSize}
                      onValueChange={(val: PaperSize) => {
                        setTemplate({ ...template, pdf: { ...template.pdf, paperSize: val } });
                        setIsDirty(true);
                      }}
                    >
                      <SelectTrigger className="h-8 text-xs font-semibold">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="A4">A4 (Standard 210 x 297 mm)</SelectItem>
                        <SelectItem value="A3">A3 (Large Ledger Format)</SelectItem>
                        <SelectItem value="A5">A5 (Compact)</SelectItem>
                        <SelectItem value="Letter">Letter (8.5 x 11 in)</SelectItem>
                        <SelectItem value="Legal">Legal (8.5 x 14 in)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1">
                    <Label className="text-xs font-bold">Orientation</Label>
                    <Select
                      value={template.pdf.orientation}
                      onValueChange={(val: PageOrientation) => {
                        setTemplate({ ...template, pdf: { ...template.pdf, orientation: val } });
                        setIsDirty(true);
                      }}
                    >
                      <SelectTrigger className="h-8 text-xs font-semibold">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="portrait">Portrait (Vertical)</SelectItem>
                        <SelectItem value="landscape">Landscape (Horizontal)</SelectItem>
                        <SelectItem value="auto">Auto-Detect by Columns</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* Margins */}
                <div className="space-y-2 border rounded-2xl p-3 bg-muted/15">
                  <Label className="text-xs font-bold">Page Margins (Points / pt)</Label>
                  <div className="grid grid-cols-4 gap-2">
                    <div className="space-y-1">
                      <Label className="text-[10px] text-muted-foreground">Top</Label>
                      <Input
                        type="number"
                        min="10"
                        max="80"
                        value={template.pdf.marginTop}
                        onChange={(e) => {
                          setTemplate({ ...template, pdf: { ...template.pdf, marginTop: parseInt(e.target.value) || 36 } });
                          setIsDirty(true);
                        }}
                        className="h-7 text-xs text-center font-bold"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[10px] text-muted-foreground">Bottom</Label>
                      <Input
                        type="number"
                        min="10"
                        max="80"
                        value={template.pdf.marginBottom}
                        onChange={(e) => {
                          setTemplate({ ...template, pdf: { ...template.pdf, marginBottom: parseInt(e.target.value) || 45 } });
                          setIsDirty(true);
                        }}
                        className="h-7 text-xs text-center font-bold"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[10px] text-muted-foreground">Left</Label>
                      <Input
                        type="number"
                        min="10"
                        max="80"
                        value={template.pdf.marginLeft}
                        onChange={(e) => {
                          setTemplate({ ...template, pdf: { ...template.pdf, marginLeft: parseInt(e.target.value) || 36 } });
                          setIsDirty(true);
                        }}
                        className="h-7 text-xs text-center font-bold"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[10px] text-muted-foreground">Right</Label>
                      <Input
                        type="number"
                        min="10"
                        max="80"
                        value={template.pdf.marginRight}
                        onChange={(e) => {
                          setTemplate({ ...template, pdf: { ...template.pdf, marginRight: parseInt(e.target.value) || 36 } });
                          setIsDirty(true);
                        }}
                        className="h-7 text-xs text-center font-bold"
                      />
                    </div>
                  </div>
                </div>

                {/* Watermark & Confidentiality */}
                <div className="space-y-2 border rounded-2xl p-3 bg-muted/15">
                  <Label className="text-xs font-bold">Document Watermark & Confidentiality</Label>
                  <div className="space-y-2">
                    <div className="space-y-1">
                      <Label className="text-[10px] text-muted-foreground">Watermark Text (Diagonal Translucent)</Label>
                      <Input
                        value={template.pdf.watermarkText || ''}
                        placeholder="e.g. OFFICIAL SGPC RECORD, AUDIT VERIFIED"
                        onChange={(e) => {
                          setTemplate({ ...template, pdf: { ...template.pdf, watermarkText: e.target.value } });
                          setIsDirty(true);
                        }}
                        className="h-8 text-xs font-semibold"
                      />
                    </div>

                    <div className="space-y-1">
                      <Label className="text-[10px] text-muted-foreground">Confidentiality Statement</Label>
                      <Input
                        value={template.pdf.confidentialityNotice || ''}
                        placeholder="e.g. Confidential: For SGPC Governing Committee use only."
                        onChange={(e) => {
                          setTemplate({ ...template, pdf: { ...template.pdf, confidentialityNotice: e.target.value } });
                          setIsDirty(true);
                        }}
                        className="h-8 text-xs"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 4: Signatories & Verification Blocks */}
            {activeFormatTab === 'signatories' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-foreground flex items-center gap-1.5">
                      <FileCheck2 className="h-4 w-4 text-indigo-600" /> Signatories & Approvals
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Configure official signature blocks at the bottom of the certified PDF.
                    </p>
                  </div>
                  <Button variant="outline" size="sm" onClick={addSignatory} className="h-7 text-xs font-bold rounded-xl">
                    <Plus className="mr-1 h-3.5 w-3.5" /> Add Signer
                  </Button>
                </div>

                <div className="space-y-2">
                  {template.pdf.signatories.map((sig) => (
                    <div key={sig.id} className="border rounded-2xl p-3 space-y-2 bg-muted/20">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black text-slate-800">{sig.title}</span>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6 text-destructive"
                          onClick={() => removeSignatory(sig.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div className="space-y-1">
                          <Label className="text-[10px] text-muted-foreground">Title / Role</Label>
                          <Input
                            value={sig.title}
                            onChange={(e) => updateSignatory(sig.id, 'title', e.target.value)}
                            className="h-7 text-xs"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[10px] text-muted-foreground">Designation</Label>
                          <Input
                            value={sig.designation || ''}
                            onChange={(e) => updateSignatory(sig.id, 'designation', e.target.value)}
                            className="h-7 text-xs"
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-1">
                        <div className="space-y-1 flex-1 mr-2">
                          <Label className="text-[10px] text-muted-foreground">Official Name (Optional)</Label>
                          <Input
                            value={sig.name || ''}
                            placeholder="Name of signing authority"
                            onChange={(e) => updateSignatory(sig.id, 'name', e.target.value)}
                            className="h-7 text-xs"
                          />
                        </div>
                        <div className="flex items-center gap-1.5 pt-3">
                          <Switch
                            id={`sigline_${sig.id}`}
                            checked={sig.showSignatureLine}
                            onCheckedChange={(checked) => updateSignatory(sig.id, 'showSignatureLine', checked)}
                          />
                          <Label htmlFor={`sigline_${sig.id}`} className="text-[10px] cursor-pointer font-bold">
                            Signature Line
                          </Label>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Right Column: Live Realistic Preview */}
        <Card className="flex flex-col shadow-sm">
          <CardHeader className="border-b pb-3 flex flex-row flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-sm font-bold flex items-center gap-2">
                <Eye className="h-4 w-4 text-primary" /> Live Document Preview
              </CardTitle>
              <CardDescription className="text-xs">
                Real-time preview responding dynamically to all styles, headers & columns.
              </CardDescription>
            </div>

            {/* Action buttons on Preview Card */}
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                className="h-8 gap-1.5 font-bold text-xs border-primary/40 text-primary hover:bg-primary/10 shadow-xs rounded-xl"
                onClick={() => setIsFullScreenPreview(true)}
                title="Expand live preview to full screen"
              >
                <Maximize2 className="h-3.5 w-3.5" /> Full Screen
              </Button>

              {/* Toggle Preview View */}
              <div className="flex items-center gap-1 border rounded-xl p-0.5 bg-muted">
                <Button
                  variant={previewMode === 'pdf' ? 'secondary' : 'ghost'}
                  size="sm"
                  className="h-7 text-xs font-bold"
                  onClick={() => setPreviewMode('pdf')}
                >
                  <FileText className="mr-1 h-3.5 w-3.5 text-rose-600" /> PDF View
                </Button>
                <Button
                  variant={previewMode === 'excel' ? 'secondary' : 'ghost'}
                  size="sm"
                  className="h-7 text-xs font-bold"
                  onClick={() => setPreviewMode('excel')}
                >
                  <FileSpreadsheet className="mr-1 h-3.5 w-3.5 text-emerald-600" /> Excel Grid
                </Button>
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-4 flex-1 overflow-auto max-h-[760px] bg-slate-100/70 dark:bg-slate-950/40 flex justify-center items-start">
            {renderDocumentPreview(false)}
          </CardContent>
        </Card>
      </div>

      {/* Full-Screen Live Preview Modal */}
      {isFullScreenPreview && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex flex-col p-4 md:p-6 animate-in fade-in duration-200">
          {/* Full-Screen Header Toolbar */}
          <div className="flex flex-wrap items-center justify-between bg-slate-900 border border-slate-800 text-white rounded-2xl px-5 py-3 shadow-2xl mb-4 shrink-0 gap-3">
            <div className="flex items-center gap-3">
              <Eye className="h-5 w-5 text-primary" />
              <div>
                <h3 className="font-black text-sm tracking-wide">
                  Full-Screen Live Document Preview: {template.pdf.reportTitle || reportDef.title}
                </h3>
                <p className="text-[11px] text-slate-400">
                  {template.pdf.schoolName || schoolIdentity?.schoolName || 'SGPC School'} • {template.pdf.paperSize} ({template.pdf.orientation.toUpperCase()})
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              {/* Zoom Controls */}
              <div className="flex items-center gap-1 bg-slate-800 rounded-xl p-1 border border-slate-700">
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 text-slate-300 hover:text-white"
                  onClick={() => setPreviewZoom((z) => Math.max(60, z - 15))}
                  title="Zoom Out"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </Button>
                <span className="text-xs font-mono px-2 text-slate-200 font-bold min-w-[50px] text-center">
                  {previewZoom}%
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 text-slate-300 hover:text-white"
                  onClick={() => setPreviewZoom((z) => Math.min(175, z + 15))}
                  title="Zoom In"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 text-[11px] px-2 text-slate-400 hover:text-white"
                  onClick={() => setPreviewZoom(100)}
                >
                  100%
                </Button>
              </div>

              {/* View Mode Toggle */}
              <div className="flex items-center gap-1 bg-slate-800 rounded-xl p-1 border border-slate-700">
                <Button
                  variant={previewMode === 'pdf' ? 'secondary' : 'ghost'}
                  size="sm"
                  className="h-7 text-xs font-bold"
                  onClick={() => setPreviewMode('pdf')}
                >
                  <FileText className="mr-1 h-3.5 w-3.5 text-rose-400" /> PDF
                </Button>
                <Button
                  variant={previewMode === 'excel' ? 'secondary' : 'ghost'}
                  size="sm"
                  className="h-7 text-xs font-bold"
                  onClick={() => setPreviewMode('excel')}
                >
                  <FileSpreadsheet className="mr-1 h-3.5 w-3.5 text-emerald-400" /> Excel
                </Button>
              </div>

              {/* Exit Fullscreen Button */}
              <Button
                variant="destructive"
                size="sm"
                className="h-8 gap-1.5 rounded-xl font-bold text-xs shadow-md"
                onClick={() => setIsFullScreenPreview(false)}
              >
                <Minimize2 className="h-3.5 w-3.5" /> Exit Full Screen
              </Button>
            </div>
          </div>

          {/* Full-Screen Scrollable Document Canvas */}
          <div className="flex-1 overflow-auto rounded-2xl bg-slate-900/60 border border-slate-800 p-6 flex justify-center items-start">
            <div
              style={{
                transform: `scale(${previewZoom / 100})`,
                transformOrigin: 'top center',
                transition: 'transform 0.15s ease-out',
              }}
              className="w-full flex justify-center"
            >
              {renderDocumentPreview(true)}
            </div>
          </div>
        </div>
      )}

      {/* Backup & Data Migration Card */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Share2 className="h-4 w-4 text-primary" /> Template Backup, Import & Cross-School Migration
          </CardTitle>
          <CardDescription className="text-xs">
            Export all customized report templates as a JSON configuration bundle, or import templates from another branch.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          <Button variant="outline" size="sm" onClick={handleExportBundle}>
            <Download className="mr-1.5 h-4 w-4" /> Export All Templates (JSON)
          </Button>

          <label className="cursor-pointer">
            <input type="file" accept=".json" onChange={handleImportBundle} className="hidden" />
            <span className="inline-flex items-center justify-center rounded-md text-xs font-medium border border-input bg-background hover:bg-accent hover:text-accent-foreground h-8 px-3">
              <Upload className="mr-1.5 h-4 w-4" /> Import Templates (JSON)
            </span>
          </label>
        </CardContent>
      </Card>
    </div>
  );
}
