'use client';

import * as React from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  FileText,
  FileSpreadsheet,
  Download,
  Filter,
  Search,
  ExternalLink,
  Sliders,
  CheckCircle2,
  AlertCircle,
  Building2,
  Calendar,
  Layers,
  Sparkles,
} from 'lucide-react';
import Link from 'next/link';
import { ReportDefinition } from '@/lib/report-designer/template-types';
import { generateUniversalReportData, ReportFilterCriteria } from '@/lib/reporting/universal-report-data-adapter';
import { useReportContext } from '@/lib/reporting/report-context';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';

interface UniversalReportViewerDialogProps {
  report: ReportDefinition | null;
  isOpen: boolean;
  onClose: () => void;
  onOpenDesigner?: (reportId: string) => void;
}

export function UniversalReportViewerDialog({
  report,
  isOpen,
  onClose,
  onOpenDesigner,
}: UniversalReportViewerDialogProps) {
  const contextData = useData();
  const { exportPdf, exportExcel } = useReportContext();
  const { toast } = useToast();

  const defaultProfileFy = contextData.currentUserProfile?.defaultFinancialYear || (contextData.currentUserProfile as any)?.financialYear || '2026-2027';
  const [selectedBranch, setSelectedBranch] = React.useState<string>('all-users');
  const [selectedFy, setSelectedFy] = React.useState<string>(defaultProfileFy);
  const [statusFilter, setStatusFilter] = React.useState<string>('all');
  const [tableSearch, setTableSearch] = React.useState<string>('');
  const [isExporting, setIsExporting] = React.useState<boolean>(false);

  React.useEffect(() => {
    const profFy = contextData.currentUserProfile?.defaultFinancialYear || (contextData.currentUserProfile as any)?.financialYear;
    if (profFy && profFy !== selectedFy) {
      setSelectedFy(profFy);
    }
  }, [contextData.currentUserProfile]);

  // Reset filters when opening a new report
  React.useEffect(() => {
    if (report) {
      setTableSearch('');
      setStatusFilter('all');
    }
  }, [report?.id]);

  const filterCriteria: ReportFilterCriteria = React.useMemo(() => ({
    branchId: selectedBranch === 'all-users' ? undefined : selectedBranch,
    financialYear: selectedFy,
    status: statusFilter === 'all' ? undefined : statusFilter,
  }), [selectedBranch, selectedFy, statusFilter]);

  const reportData = React.useMemo(() => {
    if (!report) return null;
    return generateUniversalReportData(report.id, contextData, filterCriteria);
  }, [report, contextData, filterCriteria]);

  const filteredRows = React.useMemo(() => {
    if (!reportData?.rows) return [];
    if (!tableSearch.trim()) return reportData.rows;
    const q = tableSearch.toLowerCase().trim();
    return reportData.rows.filter((row) =>
      Object.values(row).some((val) =>
        String(val ?? '').toLowerCase().includes(q)
      )
    );
  }, [reportData?.rows, tableSearch]);

  const handleExportPdf = async () => {
    if (!report || !reportData) return;
    setIsExporting(true);
    try {
      await exportPdf({
        filename: `${report.id}_${selectedFy}`,
        metadata: {
          title: report.title,
          reportTemplateId: report.id,
          sessionOrPeriod: selectedFy,
        },
        tableData: {
          columns: reportData.columns.map((c) => ({
            id: c.id,
            header: c.header,
            type: c.type,
            align: c.align,
          })),
          rows: filteredRows,
          totalsRow: reportData.totals,
        },
        orientation: (report.fields || []).length > 6 ? 'landscape' : 'portrait',
      });
      toast({
        title: 'PDF Export Ready',
        description: `${report.title} downloaded successfully.`,
      });
    } catch (err) {
      console.error('PDF export failed:', err);
      toast({
        title: 'Export Error',
        description: 'Failed to generate PDF document. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportExcel = () => {
    if (!report || !reportData) return;
    try {
      exportExcel({
        filename: `${report.id}_${selectedFy}`,
        metadata: {
          title: report.title,
          reportTemplateId: report.id,
          sessionOrPeriod: selectedFy,
        },
        tableData: {
          columns: reportData.columns.map((c) => ({
            id: c.id,
            header: c.header,
            type: c.type,
            align: c.align,
          })),
          rows: filteredRows,
          totalsRow: reportData.totals,
        },
      });
      toast({
        title: 'Excel Export Ready',
        description: `${report.title} exported with formulas and formatting.`,
      });
    } catch (err) {
      console.error('Excel export failed:', err);
      toast({
        title: 'Export Error',
        description: 'Failed to generate Excel workbook.',
        variant: 'destructive',
      });
    }
  };

  if (!report || !reportData) return null;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-6xl max-h-[92vh] flex flex-col p-0 gap-0 rounded-3xl overflow-hidden border-primary/20 bg-background/95 backdrop-blur-xl">
        {/* Header */}
        <div className="p-6 border-b bg-muted/20 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="text-[10px] uppercase font-black tracking-wider text-primary border-primary/30">
                  {report.moduleName || 'ERP Module'}
                </Badge>
                {report.punjabiTitle && (
                  <span className="text-xs font-semibold text-muted-foreground font-gurmukhi">
                    {report.punjabiTitle}
                  </span>
                )}
              </div>
              <DialogTitle className="text-xl sm:text-2xl font-black tracking-tight text-foreground">
                {report.title}
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground line-clamp-2 max-w-3xl">
                {report.description}
              </DialogDescription>
            </div>

            <div className="flex items-center gap-2 self-end sm:self-auto">
              {onOpenDesigner && (
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-xl font-bold text-xs gap-1.5 border-primary/20 hover:bg-primary/10"
                  onClick={() => {
                    onClose();
                    onOpenDesigner(report.id);
                  }}
                >
                  <Sliders className="h-3.5 w-3.5 text-primary" />
                  Designer
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                className="rounded-xl font-bold text-xs gap-1.5 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/20"
                onClick={handleExportExcel}
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                Excel
              </Button>
              <Button
                variant="default"
                size="sm"
                className="rounded-xl font-bold text-xs gap-1.5 shadow-md"
                onClick={handleExportPdf}
                disabled={isExporting}
              >
                <FileText className="h-3.5 w-3.5" />
                {isExporting ? 'Generating...' : 'PDF'}
              </Button>
            </div>
          </div>

          {/* Filter Bar */}
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <div className="flex items-center gap-2">
              <Building2 className="h-3.5 w-3.5 text-muted-foreground" />
              <Select value={selectedBranch} onValueChange={setSelectedBranch}>
                <SelectTrigger className="w-[180px] h-8 text-xs font-semibold rounded-lg bg-background border-muted">
                  <SelectValue placeholder="Branch" />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  <SelectItem value="all-users" className="font-bold text-primary">All Branches</SelectItem>
                  {contextData.branches?.map((b) => (
                    <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center gap-2">
              <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
              <Select value={selectedFy} onValueChange={setSelectedFy}>
                <SelectTrigger className="w-[130px] h-8 text-xs font-semibold rounded-lg bg-background border-muted">
                  <SelectValue placeholder="FY" />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  <SelectItem value="2025-2026">2025-26</SelectItem>
                  <SelectItem value="2024-2025">2024-25</SelectItem>
                  <SelectItem value="2023-2024">2023-24</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder="Search rows in table..."
                className="h-8 pl-8 text-xs font-medium rounded-lg bg-background border-muted"
                value={tableSearch}
                onChange={(e) => setTableSearch(e.target.value)}
              />
            </div>

            <Badge variant="secondary" className="h-8 px-2.5 rounded-lg text-[11px] font-bold">
              {filteredRows.length} Records
            </Badge>
          </div>
        </div>

        {/* Interactive Data Table */}
        <div className="flex-1 overflow-auto p-4 max-h-[55vh]">
          {filteredRows.length === 0 ? (
            <div className="text-center py-16 space-y-3 bg-muted/10 rounded-2xl border border-dashed">
              <FileText className="h-10 w-10 text-muted-foreground/30 mx-auto" />
              <div className="space-y-1">
                <p className="text-sm font-bold text-foreground">No Records Matching Filter</p>
                <p className="text-xs text-muted-foreground">
                  Try adjusting the branch filter or clearing the search term.
                </p>
              </div>
            </div>
          ) : (
            <div className="border rounded-2xl overflow-hidden shadow-sm bg-card">
              <Table>
                <TableHeader className="bg-muted/50 sticky top-0 z-10">
                  <TableRow>
                    {reportData.columns.map((col) => (
                      <TableHead
                        key={col.id}
                        className={`text-[11px] font-black uppercase tracking-wider text-muted-foreground h-9 px-3 ${
                          col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left'
                        }`}
                      >
                        {col.header}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredRows.map((row, idx) => (
                    <TableRow key={idx} className="hover:bg-muted/30 transition-colors text-xs font-medium">
                      {reportData.columns.map((col) => {
                        const val = row[col.id];
                        const isCurrency = col.type === 'currency' || col.id.includes('amount') || col.id.includes('salary') || col.id.includes('demand') || col.id.includes('collected');
                        const isBadge = (col.type as string) === 'badge' || col.id.includes('status') || col.id.includes('grade');

                        return (
                          <TableCell
                            key={col.id}
                            className={`py-2 px-3 ${
                              col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left'
                            }`}
                          >
                            {isBadge && val ? (
                              <Badge
                                variant={String(val).toLowerCase().includes('fail') || String(val).toLowerCase().includes('risk') ? 'destructive' : 'secondary'}
                                className="text-[10px] font-bold uppercase px-2 h-5"
                              >
                                {String(val)}
                              </Badge>
                            ) : isCurrency && typeof val === 'number' ? (
                              <span className="font-semibold text-foreground">
                                ₹{val.toLocaleString('en-IN')}
                              </span>
                            ) : (
                              <span className="text-foreground/90">{val ?? '-'}</span>
                            )}
                          </TableCell>
                        );
                      })}
                    </TableRow>
                  ))}
                  {/* Totals Row */}
                  {reportData.totals && (
                    <TableRow className="bg-primary/5 font-black text-xs border-t-2 border-primary/20">
                      {reportData.columns.map((col, cIdx) => {
                        const totalVal = reportData.totals?.[col.id];
                        return (
                          <TableCell
                            key={col.id}
                            className={`py-2.5 px-3 font-bold text-foreground ${
                              col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left'
                            }`}
                          >
                            {cIdx === 0 ? (
                              <span className="text-primary font-black uppercase tracking-wider text-[11px]">
                                Grand Total
                              </span>
                            ) : typeof totalVal === 'number' ? (
                              <span className="text-primary font-bold">
                                ₹{totalVal.toLocaleString('en-IN')}
                              </span>
                            ) : (
                              totalVal ?? ''
                            )}
                          </TableCell>
                        );
                      })}
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </div>

        {/* Footer Notes & Drill-Down Links */}
        <div className="p-4 border-t bg-muted/10 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
            <span>Official ERP Verified Report — SGPC Institutional Framework</span>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] font-medium">Quick Navigation:</span>
            <Button variant="link" size="sm" className="h-6 px-1.5 text-xs text-primary font-bold" asChild>
              <Link href="/dashboard/accounts">General Ledger</Link>
            </Button>
            <span>•</span>
            <Button variant="link" size="sm" className="h-6 px-1.5 text-xs text-primary font-bold" asChild>
              <Link href="/dashboard/student/fee-structure">Fee Structure</Link>
            </Button>
            <span>•</span>
            <Button variant="link" size="sm" className="h-6 px-1.5 text-xs text-primary font-bold" asChild>
              <Link href="/dashboard/salary">Salary Desk</Link>
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
