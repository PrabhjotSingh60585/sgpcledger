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
} from '@/lib/report-designer/template-types';
import {
  REPORT_MODULES,
  REPORT_REGISTRY,
  getReportsByModule,
  getReportDefinition,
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
  };
}

export function ReportDesignerClient({
  branchId,
  canEdit,
  schoolIdentity,
}: ReportDesignerClientProps) {
  const { toast } = useToast();

  // Selection states
  const [selectedModule, setSelectedModule] = React.useState<ReportModuleId>('accounting');
  const [selectedReportId, setSelectedReportId] = React.useState<string>('accounting_general_ledger');
  const [activeFormatTab, setActiveFormatTab] = React.useState<'pdf' | 'excel' | 'layout' | 'signatories'>('pdf');
  const [previewMode, setPreviewMode] = React.useState<'pdf' | 'excel'>('pdf');

  // Loaded template & definition state
  const [template, setTemplate] = React.useState<ReportCustomizationTemplate | null>(null);
  const [reportDef, setReportDef] = React.useState<ReportDefinition | null>(null);
  const [isLoading, setIsLoading] = React.useState<boolean>(true);
  const [isSaving, setIsSaving] = React.useState<boolean>(false);
  const [isDirty, setIsDirty] = React.useState<boolean>(false);

  // Available reports for current module
  const availableReports = React.useMemo(() => {
    return getReportsByModule(selectedModule);
  }, [selectedModule]);

  // Load report definition & active template
  React.useEffect(() => {
    let cancelled = false;
    async function loadTemplate() {
      setIsLoading(true);
      const def = getReportDefinition(selectedReportId);
      if (!def) {
        setIsLoading(false);
        return;
      }
      setReportDef(def);

      try {
        const loaded = await getReportTemplate(selectedReportId, branchId);
        if (!cancelled) {
          // If template has default school info, inject current branch identity if available
          if (schoolIdentity?.schoolName && loaded.pdf.schoolName === 'SGPC INSTITUTIONAL NETWORK') {
            loaded.pdf.schoolName = schoolIdentity.schoolName;
          }
          if (schoolIdentity?.address && !loaded.pdf.address) {
            loaded.pdf.address = schoolIdentity.address;
          }
          if (schoolIdentity?.phone && !loaded.pdf.phone) {
            loaded.pdf.phone = schoolIdentity.phone;
          }
          if (schoolIdentity?.email && !loaded.pdf.email) {
            loaded.pdf.email = schoolIdentity.email;
          }
          if (schoolIdentity?.logoUrl) {
            loaded.pdf.logoUrl = schoolIdentity.logoUrl;
            loaded.pdf.showLogo = true;
          }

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
  }, [selectedReportId, branchId, schoolIdentity]);

  // Handle module switch
  const handleModuleChange = (mod: ReportModuleId) => {
    setSelectedModule(mod);
    const reportsInMod = getReportsByModule(mod);
    if (reportsInMod.length > 0) {
      setSelectedReportId(reportsInMod[0].id);
    }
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
    if (!selectedReportId) return;
    if (confirm('Are you sure you want to restore the factory default settings for this report? All custom column names, ordering, and styling will be reset.')) {
      setIsLoading(true);
      try {
        const resetTpl = await resetReportTemplateToDefault(selectedReportId, branchId);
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
      });
      toast({
        title: 'Sample PDF Exported 🟢',
        description: `Verified ${template.pdf.paperSize} (${template.pdf.orientation}) document generated.`,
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
      });
      toast({
        title: 'Sample Excel Exported 🟢',
        description: `Structured workbook with formulas and filters downloaded.`,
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
          const loaded = await getReportTemplate(selectedReportId, branchId);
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

  if (isLoading || !template || !reportDef) {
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
                {REPORT_MODULES.map((mod) => (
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
            <Select value={selectedReportId} onValueChange={setSelectedReportId}>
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
      <div className="grid gap-6 lg:grid-cols-[1.1fr_1.3fr]">
        {/* Left Column: Customization Controls */}
        <Card className="flex flex-col">
          <CardHeader className="border-b pb-3">
            <Tabs value={activeFormatTab} onValueChange={(v: any) => setActiveFormatTab(v)}>
              <TabsList className="grid w-full grid-cols-4">
                <TabsTrigger value="pdf" className="text-xs">
                  <FileText className="mr-1.5 h-3.5 w-3.5 text-rose-600" /> PDF Table
                </TabsTrigger>
                <TabsTrigger value="excel" className="text-xs">
                  <FileSpreadsheet className="mr-1.5 h-3.5 w-3.5 text-emerald-600" /> Excel Sheet
                </TabsTrigger>
                <TabsTrigger value="layout" className="text-xs">
                  <Settings2 className="mr-1.5 h-3.5 w-3.5 text-blue-600" /> Page & Setup
                </TabsTrigger>
                <TabsTrigger value="signatories" className="text-xs">
                  <FileCheck2 className="mr-1.5 h-3.5 w-3.5 text-indigo-600" /> Signatures
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </CardHeader>

          <CardContent className="p-4 space-y-4 flex-1 overflow-y-auto max-h-[720px]">
            {/* TAB 1: PDF Table Columns */}
            {activeFormatTab === 'pdf' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                      <Columns className="h-4 w-4 text-primary" /> Column Layout & Headers
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Reorder, rename headings, toggle visibility, and configure alignments.
                    </p>
                  </div>
                  <Badge variant="outline" className="text-xs">
                    {activeCols.length} of {template.pdf.columns.length} Visible
                  </Badge>
                </div>

                {/* Column Configuration List */}
                <div className="space-y-2 border rounded-xl p-2 bg-muted/20">
                  {template.pdf.columns.map((col, idx) => (
                    <div
                      key={col.id}
                      className={`flex flex-col gap-2 rounded-lg border p-2.5 transition-colors ${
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
                          <span className="text-xs font-medium text-foreground">{col.id}</span>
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

                      {/* Header Name & Alignment Controls */}
                      {col.visible && (
                        <div className="grid grid-cols-12 gap-2 pt-1 border-t border-dashed">
                          <div className="col-span-5 space-y-1">
                            <Label className="text-[10px] text-muted-foreground">Display Header</Label>
                            <Input
                              value={col.customHeader}
                              onChange={(e) => updateColumnProp(col.id, 'customHeader', e.target.value, 'pdf')}
                              className="h-7 text-xs"
                            />
                          </div>

                          <div className="col-span-2 space-y-1">
                            <Label className="text-[10px] text-muted-foreground">Align</Label>
                            <Select
                              value={col.align}
                              onValueChange={(val) => updateColumnProp(col.id, 'align', val, 'pdf')}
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
                            <Label className="text-[10px] text-muted-foreground">Format</Label>
                            <Select
                              value={col.numberFormat || 'standard'}
                              onValueChange={(val) => updateColumnProp(col.id, 'numberFormat', val, 'pdf')}
                            >
                              <SelectTrigger className="h-7 text-xs">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="standard">Standard</SelectItem>
                                <SelectItem value="currency_inr">₹ INR</SelectItem>
                                <SelectItem value="decimal_2">Dec (2)</SelectItem>
                                <SelectItem value="date_dmy">DD/MM/YY</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="col-span-2 space-y-1">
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
                <div className="rounded-xl border p-3 space-y-3 bg-muted/10">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Table Styling & Aggregations
                  </h4>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="pdfZebra" className="text-xs cursor-pointer">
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
                      <Label htmlFor="pdfTotals" className="text-xs cursor-pointer">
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
                      <Label className="text-xs">Body font size</Label>
                      <Input type="number" min="5" max="14" step="0.5" value={template.pdf.fontSize}
                        onChange={(e) => { setTemplate({ ...template, pdf: { ...template.pdf, fontSize: Math.max(5, Math.min(14, Number(e.target.value) || 8)) } }); setIsDirty(true); }}
                        className="h-8 text-xs" />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Minimum row height (pt)</Label>
                      <Input type="number" min="10" max="48" value={template.pdf.rowHeight}
                        onChange={(e) => { setTemplate({ ...template, pdf: { ...template.pdf, rowHeight: Math.max(10, Math.min(48, Number(e.target.value) || 16)) } }); setIsDirty(true); }}
                        className="h-8 text-xs" />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    {([
                      ['Table header background', 'tableHeaderBgColor'],
                      ['Table header text', 'tableHeaderTextColor'],
                      ['Table border', 'tableBorderColor'],
                      ['Zebra row background', 'zebraColor'],
                      ['Totals background', 'totalsBgColor'],
                      ['Totals text', 'totalsTextColor'],
                    ] as const).map(([label, key]) => (
                      <div key={key} className="space-y-1">
                        <Label className="text-xs">{label}</Label>
                        <div className="flex items-center gap-2">
                          <input type="color" value={template.pdf[key] || '#ffffff'}
                            onChange={(e) => { setTemplate({ ...template, pdf: { ...template.pdf, [key]: e.target.value } }); setIsDirty(true); }}
                            className="h-8 w-10 cursor-pointer rounded border p-0" />
                          <span className="text-xs font-mono">{template.pdf[key] || '#ffffff'}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                  {/* Header Color Picker */}
                  <div className="grid grid-cols-2 gap-3 pt-2">
                    <div className="space-y-1">
                      <Label className="text-xs">Header Color</Label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={template.pdf.headerBgColor}
                          onChange={(e) => {
                            setTemplate({
                              ...template,
                              pdf: { ...template.pdf, headerBgColor: e.target.value },
                            });
                            setIsDirty(true);
                          }}
                          className="h-8 w-10 cursor-pointer rounded border p-0"
                        />
                        <span className="text-xs font-mono">{template.pdf.headerBgColor}</span>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <Label className="text-xs">Accent Line Color</Label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={template.pdf.headerAccentColor}
                          onChange={(e) => {
                            setTemplate({
                              ...template,
                              pdf: { ...template.pdf, headerAccentColor: e.target.value },
                            });
                            setIsDirty(true);
                          }}
                          className="h-8 w-10 cursor-pointer rounded border p-0"
                        />
                        <span className="text-xs font-mono">{template.pdf.headerAccentColor}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: Excel Settings */}
            {activeFormatTab === 'excel' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                      <FileSpreadsheet className="h-4 w-4 text-emerald-600" /> Excel Sheet & Columns
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Configure Excel sheet name, freeze panes, auto-filters, formulas, and workbook info.
                    </p>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1 sm:col-span-2">
                    <Label className="text-xs">Worksheet Name</Label>
                    <Input
                      value={template.excel.sheetName}
                      onChange={(e) => {
                        setTemplate({
                          ...template,
                          excel: { ...template.excel, sheetName: e.target.value },
                        });
                        setIsDirty(true);
                      }}
                      className="h-8 text-xs"
                    />
                  </div>

                  <div className="space-y-1">
                    <Label className="text-xs">Workbook Title</Label>
                    <Input
                      value={template.excel.workbookTitle}
                      onChange={(e) => {
                        setTemplate({
                          ...template,
                          excel: { ...template.excel, workbookTitle: e.target.value },
                        });
                        setIsDirty(true);
                      }}
                      className="h-8 text-xs"
                    />
                  </div>

                  <div className="space-y-1">
                    <Label className="text-xs">Workbook Author</Label>
                    <Input
                      value={template.excel.workbookAuthor}
                      onChange={(e) => {
                        setTemplate({
                          ...template,
                          excel: { ...template.excel, workbookAuthor: e.target.value },
                        });
                        setIsDirty(true);
                      }}
                      className="h-8 text-xs"
                    />
                  </div>
                </div>

                {/* Excel Toggles */}
                <div className="rounded-xl border p-3 space-y-3 bg-muted/20">
                  <div className="flex items-center justify-between">
                    <div>
                      <Label htmlFor="xlFreeze" className="text-xs font-medium cursor-pointer">
                        Freeze Header Row
                      </Label>
                      <p className="text-[10px] text-muted-foreground">Keep header visible while scrolling</p>
                    </div>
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
                    <div>
                      <Label htmlFor="xlFilters" className="text-xs font-medium cursor-pointer">
                        Enable Auto-Filters
                      </Label>
                      <p className="text-[10px] text-muted-foreground">Enable Excel column sorting & filter dropdowns</p>
                    </div>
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
                    <div>
                      <Label htmlFor="xlTotals" className="text-xs font-medium cursor-pointer">
                        Summary / Totals Row
                      </Label>
                      <p className="text-[10px] text-muted-foreground">Calculate totals for numeric columns</p>
                    </div>
                    <Switch
                      id="xlTotals"
                      checked={template.excel.showTotalsRow}
                      onCheckedChange={(checked) => {
                        setTemplate({ ...template, excel: { ...template.excel, showTotalsRow: checked } });
                        setIsDirty(true);
                      }}
                    />
                  </div>

                  <div className="flex items-center justify-between">
                    <div>
                      <Label htmlFor="xlSummarySheet" className="text-xs font-medium cursor-pointer">
                        Include Summary Sheet
                      </Label>
                      <p className="text-[10px] text-muted-foreground">Add separate sheet with aggregations</p>
                    </div>
                    <Switch
                      id="xlSummarySheet"
                      checked={template.excel.includeSummarySheet}
                      onCheckedChange={(checked) => {
                        setTemplate({ ...template, excel: { ...template.excel, includeSummarySheet: checked } });
                        setIsDirty(true);
                      }}
                    />
                  </div>
                </div>

                {/* Excel Column List */}
                <div className="space-y-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Excel Columns
                  </h4>
                  <div className="border rounded-xl p-2 bg-muted/10 space-y-1.5">
                    {template.excel.columns.map((col, idx) => (
                      <div
                        key={col.id}
                        className="flex items-center justify-between gap-2 p-1.5 rounded-lg border bg-background text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6"
                            onClick={() => toggleColumnVisibility(col.id, 'excel')}
                          >
                            {col.visible ? (
                              <Eye className="h-3.5 w-3.5 text-emerald-600" />
                            ) : (
                              <EyeOff className="h-3.5 w-3.5 text-muted-foreground" />
                            )}
                          </Button>
                          <span className="font-mono text-muted-foreground">#{idx + 1}</span>
                          <span className="font-medium">{col.customHeader || col.id}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] text-muted-foreground">Width:</span>
                          <Input
                            type="number"
                            min="5"
                            max="80"
                            value={col.width}
                            onChange={(e) =>
                              updateColumnProp(col.id, 'width', parseInt(e.target.value) || 15, 'excel')
                            }
                            className="h-6 w-14 text-xs p-1 text-center"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: Page & Layout Setup */}
            {activeFormatTab === 'layout' && (
              <div className="space-y-4">
                <h3 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                  <Settings2 className="h-4 w-4 text-blue-600" /> PDF Page Dimensions & Orientation
                </h3>

                {isLandscapeRecommended && (
                  <div className="flex items-center gap-2 rounded-xl bg-amber-50 p-3 border border-amber-200 text-xs text-amber-900">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                    <span>
                      <strong>Recommendation:</strong> This report has {activeCols.length} visible columns. Landscape
                      orientation is recommended to prevent compressed text.
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs">Paper Size</Label>
                    <Select
                      value={template.pdf.paperSize}
                      onValueChange={(val: PaperSize) => {
                        setTemplate({ ...template, pdf: { ...template.pdf, paperSize: val } });
                        setIsDirty(true);
                      }}
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="A4">A4 (Standard 210 x 297 mm)</SelectItem>
                        <SelectItem value="A3">A3 (Large Format)</SelectItem>
                        <SelectItem value="A5">A5 (Compact)</SelectItem>
                        <SelectItem value="Letter">Letter (8.5 x 11 in)</SelectItem>
                        <SelectItem value="Legal">Legal (8.5 x 14 in)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1">
                    <Label className="text-xs">Orientation</Label>
                    <Select
                      value={template.pdf.orientation}
                      onValueChange={(val: PageOrientation) => {
                        setTemplate({ ...template, pdf: { ...template.pdf, orientation: val } });
                        setIsDirty(true);
                      }}
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="portrait">Portrait</SelectItem>
                        <SelectItem value="landscape">Landscape</SelectItem>
                        <SelectItem value="auto">Auto-Detect</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* Margins */}
                <div className="space-y-2 border rounded-xl p-3 bg-muted/15">
                  <Label className="text-xs font-semibold">Page Margins (Points / pt)</Label>
                  <div className="grid grid-cols-4 gap-2">
                    <div className="space-y-1">
                      <Label className="text-[10px] text-muted-foreground">Top</Label>
                      <Input
                        type="number"
                        min="10"
                        max="80"
                        value={template.pdf.marginTop}
                        onChange={(e) => {
                          setTemplate({
                            ...template,
                            pdf: { ...template.pdf, marginTop: parseInt(e.target.value) || 36 },
                          });
                          setIsDirty(true);
                        }}
                        className="h-7 text-xs text-center"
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
                          setTemplate({
                            ...template,
                            pdf: { ...template.pdf, marginBottom: parseInt(e.target.value) || 45 },
                          });
                          setIsDirty(true);
                        }}
                        className="h-7 text-xs text-center"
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
                          setTemplate({
                            ...template,
                            pdf: { ...template.pdf, marginLeft: parseInt(e.target.value) || 36 },
                          });
                          setIsDirty(true);
                        }}
                        className="h-7 text-xs text-center"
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
                          setTemplate({
                            ...template,
                            pdf: { ...template.pdf, marginRight: parseInt(e.target.value) || 36 },
                          });
                          setIsDirty(true);
                        }}
                        className="h-7 text-xs text-center"
                      />
                    </div>
                  </div>
                </div>

                {/* Watermark & Confidentiality */}
                <div className="space-y-2 border rounded-xl p-3 bg-muted/15">
                  <Label className="text-xs font-semibold">Document Watermark & Confidentiality</Label>
                  <div className="space-y-2">
                    <div className="space-y-1">
                      <Label className="text-[10px] text-muted-foreground">Watermark Text (Diagonal)</Label>
                      <Input
                        value={template.pdf.watermarkText || ''}
                        placeholder="e.g. OFFICIAL SGPC RECORD, AUDIT VERIFIED"
                        onChange={(e) => {
                          setTemplate({
                            ...template,
                            pdf: { ...template.pdf, watermarkText: e.target.value },
                          });
                          setIsDirty(true);
                        }}
                        className="h-8 text-xs"
                      />
                    </div>

                    <div className="space-y-1">
                      <Label className="text-[10px] text-muted-foreground">Confidentiality Statement</Label>
                      <Input
                        value={template.pdf.confidentialityNotice || ''}
                        placeholder="e.g. Confidential: For SGPC Governing Committee use only."
                        onChange={(e) => {
                          setTemplate({
                            ...template,
                            pdf: { ...template.pdf, confidentialityNotice: e.target.value },
                          });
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
                    <h3 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                      <FileCheck2 className="h-4 w-4 text-indigo-600" /> Signatories & Approvals
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Configure official signature blocks at the bottom of the certified PDF.
                    </p>
                  </div>
                  <Button variant="outline" size="sm" onClick={addSignatory} className="h-7 text-xs">
                    <Plus className="mr-1 h-3.5 w-3.5" /> Add Signatory
                  </Button>
                </div>

                <div className="space-y-2">
                  {template.pdf.signatories.map((sig, idx) => (
                    <div key={sig.id} className="rounded-xl border p-3 bg-muted/10 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-foreground">Signatory #{idx + 1}</span>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6 text-muted-foreground hover:text-destructive"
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
                          <Label className="text-[10px] text-muted-foreground">Designation / Department</Label>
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
                          <Label htmlFor={`sigline_${sig.id}`} className="text-[10px] cursor-pointer">
                            Line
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
        <Card className="flex flex-col">
          <CardHeader className="border-b pb-3 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Eye className="h-4 w-4 text-primary" /> Live Document Preview
              </CardTitle>
              <CardDescription className="text-xs">
                Realistic sample data preview mirroring the generated export.
              </CardDescription>
            </div>

            {/* Toggle Preview View */}
            <div className="flex items-center gap-1 border rounded-lg p-0.5 bg-muted">
              <Button
                variant={previewMode === 'pdf' ? 'secondary' : 'ghost'}
                size="sm"
                className="h-7 text-xs"
                onClick={() => setPreviewMode('pdf')}
              >
                <FileText className="mr-1 h-3.5 w-3.5 text-rose-600" /> PDF View
              </Button>
              <Button
                variant={previewMode === 'excel' ? 'secondary' : 'ghost'}
                size="sm"
                className="h-7 text-xs"
                onClick={() => setPreviewMode('excel')}
              >
                <FileSpreadsheet className="mr-1 h-3.5 w-3.5 text-emerald-600" /> Excel Grid
              </Button>
            </div>
          </CardHeader>

          <CardContent className="p-4 flex-1 overflow-auto max-h-[720px] bg-slate-50 dark:bg-slate-950/40">
            {previewMode === 'pdf' ? (
              /* Realistic PDF Document View */
              <div className="mx-auto max-w-2xl bg-white text-slate-900 shadow-md rounded-lg p-6 border text-xs min-h-[500px] flex flex-col justify-between">
                <div>
                  {/* PDF Header Banner */}
                  <div
                    style={{ backgroundColor: template.pdf.headerBgColor }}
                    className="p-4 rounded-t-md text-white space-y-1 relative overflow-hidden"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="font-bold text-sm tracking-wide">
                          {schoolIdentity?.schoolName || template.pdf.schoolName}
                        </h4>
                        <p className="text-[10px] opacity-80">
                          {schoolIdentity?.schoolName || template.pdf.schoolName || 'School'}
                        </p>
                      </div>
                      <div className="text-right text-[10px] opacity-90">
                        <p>Period: Session 2026-27</p>
                        <p>Certified Record</p>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-white/20 flex items-center justify-between">
                      <span className="font-semibold uppercase tracking-wider text-[11px]">
                        {template.pdf.reportTitle || reportDef.title}
                      </span>
                      <span className="text-[10px] opacity-75 font-mono">
                        {template.pdf.paperSize} • {template.pdf.orientation.toUpperCase()}
                      </span>
                    </div>

                    {/* Accent Line */}
                    <div
                      style={{ backgroundColor: template.pdf.headerAccentColor }}
                      className="absolute bottom-0 left-0 right-0 h-1"
                    />
                  </div>

                  {/* PDF Table */}
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full border-collapse border border-slate-200 text-[10px]">
                      <thead>
                        <tr style={{ backgroundColor: template.pdf.headerBgColor, color: '#ffffff' }}>
                          {activeCols.map((col) => (
                            <th
                              key={col.id}
                              style={{ textAlign: col.align }}
                              className="border border-slate-300 p-1.5 font-semibold"
                            >
                              {col.customHeader || col.id}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {reportDef.sampleData.slice(0, 5).map((row, rIdx) => (
                          <tr
                            key={rIdx}
                            style={{
                              backgroundColor:
                                template.pdf.zebraStriping && rIdx % 2 === 1
                                  ? template.pdf.zebraColor
                                  : '#ffffff',
                            }}
                          >
                            {activeCols.map((col) => (
                              <td
                                key={col.id}
                                style={{ textAlign: col.align }}
                                className="border border-slate-200 p-1.5 text-slate-700"
                              >
                                {col.numberFormat === 'currency_inr' && typeof row[col.id] === 'number'
                                  ? `₹${row[col.id].toLocaleString('en-IN')}`
                                  : String(row[col.id] ?? '')}
                              </td>
                            ))}
                          </tr>
                        ))}

                        {/* Grand Totals Preview */}
                        {template.pdf.showGrandTotals && (
                          <tr
                            style={{
                              backgroundColor: template.pdf.totalsBgColor,
                              color: template.pdf.totalsTextColor,
                            }}
                            className="font-bold border-t-2 border-slate-400"
                          >
                            {activeCols.map((col, idx) => (
                              <td
                                key={col.id}
                                style={{ textAlign: col.align }}
                                className="border border-slate-300 p-1.5"
                              >
                                {idx === 0 ? 'GRAND TOTAL' : col.numberFormat === 'currency_inr' || col.type === 'currency' ? '₹ 1,50,000.00' : ''}
                              </td>
                            ))}
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Signatories & Footer */}
                <div className="mt-8 pt-4 space-y-4">
                  {/* Signatories */}
                  {template.pdf.signatories && template.pdf.signatories.length > 0 && (
                    <div className="grid grid-cols-3 gap-4 pt-4">
                      {template.pdf.signatories.map((sig) => (
                        <div key={sig.id} className="text-center space-y-1">
                          {sig.showSignatureLine && <div className="border-b border-slate-400 w-3/4 mx-auto pb-6" />}
                          <p className="font-bold text-[10px] text-slate-800">{sig.title}</p>
                          {sig.designation && (
                            <p className="text-[9px] text-slate-500">{sig.designation}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Document Footer */}
                  <div className="border-t pt-2 flex items-center justify-between text-[9px] text-slate-400">
                    <span>
                      {template.pdf.confidentialityNotice || 'SGPC Institutional Ledger • Official Certified Record'}
                    </span>
                    <span>{template.pdf.pageNumberFormat.replace('X', '1').replace('Y', '1')}</span>
                  </div>
                </div>
              </div>
            ) : (
              /* Realistic Excel Grid View */
              <div className="border rounded-lg bg-white text-slate-900 shadow-xs overflow-hidden text-xs">
                {/* Excel Ribbon / Status */}
                <div className="bg-emerald-700 text-white p-2.5 flex items-center justify-between font-mono text-[11px]">
                  <span className="font-semibold">{template.excel.sheetName || reportDef.title}.xlsx</span>
                  <span className="text-[10px] opacity-80">
                    {template.excel.freezePanes ? 'Frozen Panes Active' : 'Normal Scroll'} |{' '}
                    {template.excel.enableFilters ? 'Filters Enabled' : 'No Filters'}
                  </span>
                </div>

                {/* Grid Table */}
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-[11px]">
                    <thead>
                      <tr className="bg-slate-100 text-slate-700 font-mono text-[10px]">
                        <th className="border p-1 w-8 text-center bg-slate-200">#</th>
                        {activeCols.map((col, cIdx) => (
                          <th key={col.id} className="border p-1 text-center font-bold">
                            {String.fromCharCode(65 + cIdx)}
                          </th>
                        ))}
                      </tr>
                      <tr style={{ backgroundColor: template.excel.headerBgColor, color: '#ffffff' }}>
                        <td className="border p-1.5 text-center font-mono text-[10px] bg-slate-200 text-slate-600">
                          1
                        </td>
                        {activeCols.map((col) => (
                          <th
                            key={col.id}
                            style={{ textAlign: col.align }}
                            className="border border-slate-600 p-1.5 font-bold whitespace-nowrap"
                          >
                            {col.customHeader || col.id} {template.excel.enableFilters && '▼'}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {reportDef.sampleData.slice(0, 5).map((row, rIdx) => (
                        <tr key={rIdx} className="hover:bg-slate-50 border-b">
                          <td className="border p-1.5 text-center font-mono text-[10px] bg-slate-100 text-slate-600">
                            {rIdx + 2}
                          </td>
                          {activeCols.map((col) => (
                            <td
                              key={col.id}
                              style={{ textAlign: col.align }}
                              className="border p-1.5 text-slate-800 whitespace-nowrap"
                            >
                              {String(row[col.id] ?? '')}
                            </td>
                          ))}
                        </tr>
                      ))}

                      {template.excel.showTotalsRow && (
                        <tr className="bg-slate-100 font-bold border-t-2 border-slate-400">
                          <td className="border p-1.5 text-center font-mono text-[10px] bg-slate-200 text-slate-600">
                            7
                          </td>
                          {activeCols.map((col, idx) => (
                            <td key={col.id} style={{ textAlign: col.align }} className="border p-1.5">
                              {idx === 0 ? 'TOTAL' : col.numberFormat === 'currency_inr' || col.type === 'currency' ? '₹ 1,50,000.00' : ''}
                            </td>
                          ))}
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Sheet Tabs Bar */}
                <div className="bg-slate-100 border-t p-1 flex items-center gap-1 text-[10px]">
                  <span className="bg-white border rounded px-2 py-0.5 font-semibold text-emerald-800 shadow-xs">
                    {template.excel.sheetName}
                  </span>
                  {template.excel.includeSummarySheet && (
                    <span className="text-slate-500 px-2 py-0.5">Summary & Totals</span>
                  )}
                  <span className="text-slate-400 px-1">+</span>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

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
