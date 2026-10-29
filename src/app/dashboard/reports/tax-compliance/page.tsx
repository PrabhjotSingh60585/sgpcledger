'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Receipt,
  FileSpreadsheet,
  FileText,
  Filter,
  Search,
  Building2,
  Calendar,
  Download,
  AlertCircle,
  CheckCircle2,
  ShieldCheck,
  Calculator,
  Printer,
} from 'lucide-react';
import { format } from 'date-fns';
import { useToast } from '@/hooks/use-toast';
import * as XLSX from 'xlsx';
import { resolveAuthenticatedBranchName, useReportContext } from '@/lib/reporting';
import { exportLiveReportWithDesigner } from '@/lib/report-designer/live-report-export';
import type { UniversalReportPayload, ReportColumn, ReportKpi } from '@/lib/reporting';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

export default function TaxComplianceReportsPage() {
  const { purchaseOrders, parties, branches, currentUserProfile, currentUserRole, currentBranchId } = useData();
  const { toast } = useToast();
  const { exportPdf, exportExcel } = useReportContext();

  const [activeTab, setActiveTab] = React.useState('purchase-register');
  const [vendorFilter, setVendorFilter] = React.useState('all');
  const [branchFilter, setBranchFilter] = React.useState('all');
  const [searchQuery, setSearchQuery] = React.useState('');
  const [sectionFilter, setSectionFilter] = React.useState('all');

  // Filter purchase orders with purchaseDetails
  const purchases = React.useMemo(() => {
    return (purchaseOrders || []).filter((po) => po.purchaseDetails);
  }, [purchaseOrders]);

  const vendors = React.useMemo(() => {
    return (parties || []).filter((p) => p.type === 'Vendor' || (p.type as string) === 'Both');
  }, [parties]);

  const filteredPurchases = React.useMemo(() => {
    return purchases.filter((po) => {
      const pd = po.purchaseDetails;
      if (!pd) return false;

      if (vendorFilter !== 'all' && pd.vendorId !== vendorFilter) return false;
      if (branchFilter !== 'all' && po.branchId !== branchFilter) return false;

      if (sectionFilter !== 'all') {
        if (sectionFilter === 'none' && pd.tdsSection && pd.tdsSection !== 'none') return false;
        if (sectionFilter !== 'none' && pd.tdsSection !== sectionFilter) return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const vendor = vendors.find((v) => v.id === pd.vendorId);
        const billNo = (pd.billNumber || '').toLowerCase();
        const vendorName = (vendor?.name || '').toLowerCase();
        const gstin = (pd.gstin || vendor?.gstin || '').toLowerCase();
        if (!billNo.includes(q) && !vendorName.includes(q) && !gstin.includes(q)) return false;
      }

      return true;
    });
  }, [purchases, vendorFilter, branchFilter, sectionFilter, searchQuery, vendors]);

  // Aggregate calculations
  const totals = React.useMemo(() => {
    let taxable = 0;
    let cgst = 0;
    let sgst = 0;
    let igst = 0;
    let cess = 0;
    let tds = 0;
    let gross = 0;

    filteredPurchases.forEach((po) => {
      const pd = po.purchaseDetails;
      if (!pd) return;
      taxable += Number(pd.taxableValue) || 0;
      cgst += Number(pd.cgst) || 0;
      sgst += Number(pd.sgst) || 0;
      igst += Number(pd.igst) || 0;
      cess += Number(pd.cess) || 0;
      tds += Number(pd.tdsAmount) || 0;
      gross += Number(pd.totalBillAmount) || (Number(pd.taxableValue) || 0) + (Number(pd.cgst) || 0) + (Number(pd.sgst) || 0) + (Number(pd.igst) || 0) + (Number(pd.cess) || 0);
    });

    const totalGst = cgst + sgst + igst + cess;
    return { taxable, cgst, sgst, igst, cess, totalGst, tds, gross, count: filteredPurchases.length };
  }, [filteredPurchases]);

  const resolvedBranch = React.useMemo(() => {
    return resolveAuthenticatedBranchName(
      currentUserProfile,
      branches,
      branchFilter !== 'all' ? branchFilter : currentBranchId
    );
  }, [currentUserProfile, branches, branchFilter, currentBranchId]);

  const resolvedBranchName = resolvedBranch.name;

  // Export to Excel using Universal Standard
  const handleExportExcel = () => {
    if (filteredPurchases.length === 0) {
      toast({ variant: 'destructive', title: 'Export Failed', description: 'No records to export.' });
      return;
    }

    const columns: ReportColumn[] = [
      { id: 'date', header: 'Bill Date', align: 'center', type: 'date' },
      { id: 'invoiceNo', header: 'Invoice No.', align: 'center' },
      { id: 'vendorName', header: 'Vendor Name', align: 'left' },
      { id: 'gstin', header: 'Vendor GSTIN', align: 'center' },
      { id: 'taxable', header: 'Taxable Value (INR)', align: 'right', type: 'currency' },
      { id: 'cgst', header: 'CGST (INR)', align: 'right', type: 'currency' },
      { id: 'sgst', header: 'SGST (INR)', align: 'right', type: 'currency' },
      { id: 'igst', header: 'IGST (INR)', align: 'right', type: 'currency' },
      { id: 'cess', header: 'Cess (INR)', align: 'right', type: 'currency' },
      { id: 'totalGst', header: 'Total GST (INR)', align: 'right', type: 'currency' },
      { id: 'tdsSection', header: 'TDS Section', align: 'center' },
      { id: 'tdsRate', header: 'TDS Rate (%)', align: 'center' },
      { id: 'tdsAmount', header: 'TDS Amount (INR)', align: 'right', type: 'currency' },
      { id: 'gross', header: 'Gross Total (INR)', align: 'right', type: 'currency' },
      { id: 'status', header: 'Status', align: 'center' },
    ];

    const rows = filteredPurchases.map((po) => {
      const pd = po.purchaseDetails!;
      const vendor = vendors.find((v) => v.id === pd.vendorId);
      const cgst = Number(pd.cgst) || 0;
      const sgst = Number(pd.sgst) || 0;
      const igst = Number(pd.igst) || 0;
      const cess = Number(pd.cess) || 0;
      const totGst = cgst + sgst + igst + cess;
      return [
        pd.purchaseDate ? format(new Date(pd.purchaseDate), 'yyyy-MM-dd') : '',
        pd.billNumber || '',
        vendor?.name || 'Unknown',
        pd.gstin || vendor?.gstin || 'Unregistered',
        Number(pd.taxableValue) || 0,
        cgst,
        sgst,
        igst,
        cess,
        totGst,
        pd.tdsSection || 'N/A',
        `${Number(pd.tdsRate) || 0}%`,
        Number(pd.tdsAmount) || 0,
        Number(pd.totalBillAmount) || 0,
        po.status,
      ];
    });

    const totalsRow = [
      'GRAND TOTAL',
      '',
      '',
      '',
      totals.taxable,
      totals.cgst,
      totals.sgst,
      totals.igst,
      totals.cess,
      totals.totalGst,
      '',
      '',
      totals.tds,
      totals.gross,
      `${totals.count} Invoices`,
    ];

    const kpis: ReportKpi[] = [
      { label: 'Taxable Value', value: totals.taxable, color: 'blue', rawNumber: totals.taxable },
      { label: 'Total Input GST', value: totals.totalGst, color: 'amber', rawNumber: totals.totalGst },
      { label: 'TDS Deductions', value: totals.tds, color: 'rose', rawNumber: totals.tds },
      { label: 'Gross Invoice Total', value: totals.gross, color: 'emerald', rawNumber: totals.gross },
    ];

    const payload: UniversalReportPayload = {
      metadata: {
        title: 'STATUTORY GST, TDS & TAX COMPLIANCE REGISTER',
        subtitle: `Verified Invoice Tax Breakdown & Audit Register | ${totals.count} Invoices`,
        category: 'Taxation & Statutory Compliance',
        branchName: resolvedBranchName,
        generatedDate: new Date().toLocaleDateString('en-IN'),
        includeQrCode: true,
        qrPayload: `https://sgpc-ledger.web.app/verify?type=TAX_AUDIT&branch=${encodeURIComponent(resolvedBranchName)}&taxable=${totals.taxable}&gst=${totals.totalGst}&tds=${totals.tds}`,
        kpis,
        signatories: [
          { title: 'Tax Accountant / Bursar', designation: 'Taxation Directorate' },
          { title: 'Auditor / Superintendent', designation: 'Statutory Audit Section' },
          { title: 'Principal / Director', designation: 'Head of Institution' },
        ],
      },
      tableData: {
        columns,
        rows,
        totalsRow,
      },
      filename: `SGPC_Tax_Compliance_Register_${format(new Date(), 'yyyyMMdd')}`,
      orientation: 'landscape',
    };

    await exportExcel(payload);
    toast({ title: 'Export Successful', description: 'Tax & Compliance Register downloaded in standard Excel.' });
  };

  // Export to PDF using Universal Standard
  const handleExportPdf = async () => {
    if (filteredPurchases.length === 0) {
      toast({ variant: 'destructive', title: 'Export Failed', description: 'No records to export.' });
      return;
    }

    try {
      const columns: ReportColumn[] = [
        { id: 'date', header: 'Date', align: 'center', type: 'date', width: 16 },
        { id: 'invoiceNo', header: 'Invoice No.', align: 'center', width: 18 },
        { id: 'vendorName', header: 'Vendor Name', align: 'left', width: 32 },
        { id: 'gstin', header: 'GSTIN', align: 'center', width: 22 },
        { id: 'taxable', header: 'Taxable Val', align: 'right', type: 'currency', width: 20 },
        { id: 'totalGst', header: 'Total GST', align: 'right', type: 'currency', width: 18 },
        { id: 'tdsSection', header: 'TDS Sec', align: 'center', width: 14 },
        { id: 'tdsAmount', header: 'TDS (INR)', align: 'right', type: 'currency', width: 16 },
        { id: 'gross', header: 'Gross Amount', align: 'right', type: 'currency', width: 20 },
        { id: 'status', header: 'Status', align: 'center', width: 14 },
      ];

      const rows = filteredPurchases.map((po) => {
        const pd = po.purchaseDetails!;
        const vendor = vendors.find((v) => v.id === pd.vendorId);
        const cgst = Number(pd.cgst) || 0;
        const sgst = Number(pd.sgst) || 0;
        const igst = Number(pd.igst) || 0;
        const cess = Number(pd.cess) || 0;
        const totGst = cgst + sgst + igst + cess;
        return [
          pd.purchaseDate ? format(new Date(pd.purchaseDate), 'dd-MM-yy') : '',
          pd.billNumber || '',
          vendor?.name || 'Unknown',
          pd.gstin || vendor?.gstin || 'Unregistered',
          Number(pd.taxableValue) || 0,
          totGst,
          pd.tdsSection || 'N/A',
          Number(pd.tdsAmount) || 0,
          Number(pd.totalBillAmount) || 0,
          po.status,
        ];
      });

      const totalsRow = [
        'TOTAL',
        '',
        '',
        '',
        totals.taxable,
        totals.totalGst,
        '',
        totals.tds,
        totals.gross,
        `${totals.count} Invoices`,
      ];

      const kpis: ReportKpi[] = [
        { label: 'Taxable Value', value: totals.taxable, color: 'blue', rawNumber: totals.taxable },
        { label: 'Total Input GST', value: totals.totalGst, color: 'amber', rawNumber: totals.totalGst },
        { label: 'TDS Deductions', value: totals.tds, color: 'rose', rawNumber: totals.tds },
        { label: 'Gross Invoice Total', value: totals.gross, color: 'emerald', rawNumber: totals.gross },
      ];

      const payload: UniversalReportPayload = {
        metadata: {
          title: 'STATUTORY GST, TDS & TAX COMPLIANCE REGISTER',
          subtitle: `Verified Invoice Tax Breakdown & Audit Register | ${totals.count} Invoices`,
          category: 'Taxation & Statutory Compliance',
          branchName: resolvedBranchName,
          generatedDate: new Date().toLocaleDateString('en-IN'),
          includeQrCode: true,
          qrPayload: `https://sgpc-ledger.web.app/verify?type=TAX_AUDIT&branch=${encodeURIComponent(resolvedBranchName)}&taxable=${totals.taxable}&gst=${totals.totalGst}&tds=${totals.tds}`,
          kpis,
          signatories: [
            { title: 'Tax Accountant / Bursar', designation: 'Taxation Directorate' },
            { title: 'Auditor / Superintendent', designation: 'Statutory Audit Section' },
            { title: 'Principal / Director', designation: 'Head of Institution' },
          ],
        },
        tableData: {
          columns,
          rows,
          totalsRow,
        },
        filename: `SGPC_Tax_Compliance_Register_${format(new Date(), 'yyyyMMdd')}`,
        orientation: 'landscape',
      };

      await exportPdf(payload);
      toast({ title: 'Export Successful', description: 'Tax & Compliance Register downloaded in official PDF.' });
    } catch (err: any) {
      toast({ title: 'Export Failed', description: err.message, variant: 'destructive' });
    }
  };

  const exportTaxWithDesigner = async (exportFormat: 'pdf' | 'excel') => {
    try {
      const rows = filteredPurchases.map((po) => {
        const pd = po.purchaseDetails!;
        const vendor = vendors.find((v) => v.id === pd.vendorId);
        const cgst = Number(pd.cgst) || 0;
        const sgst = Number(pd.sgst) || 0;
        const igst = Number(pd.igst) || 0;
        const cess = Number(pd.cess) || 0;
        return {
          date: pd.purchaseDate ? format(new Date(pd.purchaseDate), 'yyyy-MM-dd') : '',
          invoiceNo: pd.billNumber || '',
          vendorName: vendor?.name || 'Unknown',
          gstin: pd.gstin || vendor?.gstin || 'Unregistered',
          taxable: Number(pd.taxableValue) || 0,
          cgst, sgst, igst, cess, totalGst: cgst + sgst + igst + cess,
          tdsSection: pd.tdsSection || 'N/A',
          tdsRate: Number(pd.tdsRate) || 0,
          tdsAmount: Number(pd.tdsAmount) || 0,
          gross: Number(pd.totalBillAmount) || 0,
          status: po.status || '',
        };
      });
      await exportLiveReportWithDesigner({
        reportId: 'tax_compliance_register',
        title: 'GST, TDS & Tax Compliance Register',
        moduleId: 'admin_audit',
        rows,
        format: exportFormat,
        branchId: currentBranchId || 'global',
        branchName: resolvedBranchName,
        filename: 'tax-compliance-register',
      });
      toast({ title: 'Customized export ready', description: 'Live tax records exported using the saved Report Designer template.' });
    } catch (error) {
      toast({ variant: 'destructive', title: 'Export failed', description: error instanceof Error ? error.message : 'Could not export the customized report.' });
    }
  };

  return (
    <div className="space-y-6 p-4 sm:p-6 lg:p-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black uppercase tracking-tight text-slate-900 flex items-center gap-2">
            <Calculator className="h-6 w-6 text-amber-600" /> GST, TDS &amp; Tax Compliance Reports
          </h1>
          <p className="text-xs text-muted-foreground font-medium mt-1">
            Statutory tax registers, invoice GST breakdowns, TDS deduction summaries, and reconciliation ledger
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button onClick={() => void exportTaxWithDesigner('excel')} variant="outline" className="rounded-2xl border-emerald-300 text-emerald-800 font-black text-xs h-11 px-4">Designer Excel</Button>
          <Button onClick={() => void exportTaxWithDesigner('pdf')} variant="outline" className="rounded-2xl border-rose-300 text-rose-800 font-black text-xs h-11 px-4">Designer PDF</Button>

          <Button
            onClick={handleExportExcel}
            className="rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs gap-2 h-11 px-5 shadow-md"
          >
            <FileSpreadsheet className="h-4 w-4" /> Export Excel (.xlsx)
          </Button>
          <Button
            onClick={handleExportPdf}
            className="rounded-2xl bg-rose-600 hover:bg-rose-700 text-white font-black text-xs gap-2 h-11 px-5 shadow-md"
          >
            <Download className="h-4 w-4" /> Export PDF (.pdf)
          </Button>
          <Button
            variant="outline"
            onClick={() => window.print()}
            className="rounded-2xl border-slate-300 hover:bg-slate-100 font-black text-xs gap-2 h-11 px-4 shadow-sm"
          >
            <Printer className="h-4 w-4" /> Print
          </Button>
        </div>
      </div>

      {/* Aggregate KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="rounded-3xl border border-slate-200 shadow-sm bg-white p-5">
          <p className="text-[10px] font-black uppercase text-slate-500 tracking-wider">Total Taxable Value</p>
          <h3 className="text-xl font-black text-slate-900 mt-1">{currencyFormatter.format(totals.taxable)}</h3>
          <p className="text-[10px] text-muted-foreground mt-1">{totals.count} Verified Invoices</p>
        </Card>

        <Card className="rounded-3xl border border-slate-200 shadow-sm bg-white p-5">
          <p className="text-[10px] font-black uppercase text-amber-700 tracking-wider">Total Input GST (ITC)</p>
          <h3 className="text-xl font-black text-amber-600 mt-1">{currencyFormatter.format(totals.totalGst)}</h3>
          <p className="text-[10px] text-slate-500 mt-1">
            CGST: {currencyFormatter.format(totals.cgst)} | SGST: {currencyFormatter.format(totals.sgst)}
          </p>
        </Card>

        <Card className="rounded-3xl border border-slate-200 shadow-sm bg-white p-5">
          <p className="text-[10px] font-black uppercase text-rose-700 tracking-wider">TDS Deductions Payable</p>
          <h3 className="text-xl font-black text-rose-600 mt-1">{currencyFormatter.format(totals.tds)}</h3>
          <p className="text-[10px] text-slate-500 mt-1">Sections 194C, 194J, 194I, 194Q</p>
        </Card>

        <Card className="rounded-3xl border border-slate-200 shadow-sm bg-white p-5">
          <p className="text-[10px] font-black uppercase text-emerald-700 tracking-wider">Gross Invoice Total</p>
          <h3 className="text-xl font-black text-emerald-700 mt-1">{currencyFormatter.format(totals.gross)}</h3>
          <p className="text-[10px] text-slate-500 mt-1">Cumulative Vendor Payables</p>
        </Card>
      </div>

      {/* Filter Toolbar */}
      <Card className="rounded-3xl border border-slate-200 shadow-sm bg-white p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
          <div className="space-y-1">
            <Label className="text-[10px] font-black uppercase text-slate-500">Search Invoices</Label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <Input
                placeholder="Invoice, vendor, GSTIN..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-9 pl-9 rounded-xl bg-slate-50 text-xs font-bold"
              />
            </div>
          </div>

          <div className="space-y-1">
            <Label className="text-[10px] font-black uppercase text-slate-500">Filter Vendor</Label>
            <Select value={vendorFilter} onValueChange={setVendorFilter}>
              <SelectTrigger className="h-9 rounded-xl bg-slate-50 text-xs font-bold">
                <SelectValue placeholder="All Vendors" />
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                <SelectItem value="all">All Vendors</SelectItem>
                {vendors.map((v) => (
                  <SelectItem key={v.id} value={v.id} className="text-xs font-bold">
                    {v.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <Label className="text-[10px] font-black uppercase text-slate-500">TDS Section</Label>
            <Select value={sectionFilter} onValueChange={setSectionFilter}>
              <SelectTrigger className="h-9 rounded-xl bg-slate-50 text-xs font-bold">
                <SelectValue placeholder="All Sections" />
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                <SelectItem value="all">All Sections</SelectItem>
                <SelectItem value="194C">194C (Contractor)</SelectItem>
                <SelectItem value="194J">194J (Professional)</SelectItem>
                <SelectItem value="194I">194I (Rent)</SelectItem>
                <SelectItem value="194Q">194Q (Goods)</SelectItem>
                <SelectItem value="none">Exempt / Nil</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <Label className="text-[10px] font-black uppercase text-slate-500">Branch Institution</Label>
            <Select value={branchFilter} onValueChange={setBranchFilter}>
              <SelectTrigger className="h-9 rounded-xl bg-slate-50 text-xs font-bold">
                <SelectValue placeholder="All Branches" />
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                <SelectItem value="all">All Institutional Units</SelectItem>
                {(branches || []).map((b) => (
                  <SelectItem key={b.id} value={b.id} className="text-xs font-bold">
                    {b.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </Card>

      {/* Tabs for Reports */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="bg-slate-100 p-1 rounded-2xl">
          <TabsTrigger value="purchase-register" className="rounded-xl font-bold text-xs">
            Purchase Tax Register
          </TabsTrigger>
          <TabsTrigger value="gst-summary" className="rounded-xl font-bold text-xs">
            GST ITC Summary
          </TabsTrigger>
          <TabsTrigger value="tds-register" className="rounded-xl font-bold text-xs">
            TDS Deduction Register
          </TabsTrigger>
        </TabsList>

        {/* Tab 1: Purchase Tax Register */}
        <TabsContent value="purchase-register">
          <Card className="rounded-3xl border border-slate-200 shadow-sm overflow-hidden bg-white">
            <Table>
              <TableHeader className="bg-slate-50">
                <TableRow>
                  <TableHead className="text-[10px] font-black uppercase">Invoice Date</TableHead>
                  <TableHead className="text-[10px] font-black uppercase">Bill No.</TableHead>
                  <TableHead className="text-[10px] font-black uppercase">Vendor &amp; GSTIN</TableHead>
                  <TableHead className="text-[10px] font-black uppercase text-right">Taxable (₹)</TableHead>
                  <TableHead className="text-[10px] font-black uppercase text-right">CGST / SGST</TableHead>
                  <TableHead className="text-[10px] font-black uppercase text-right">IGST</TableHead>
                  <TableHead className="text-[10px] font-black uppercase text-right">TDS (₹)</TableHead>
                  <TableHead className="text-[10px] font-black uppercase text-right">Total (₹)</TableHead>
                  <TableHead className="text-[10px] font-black uppercase text-center">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredPurchases.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={9} className="h-48 text-center text-muted-foreground text-xs font-medium">
                      No purchase entries with tax details found.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredPurchases.map((po) => {
                    const pd = po.purchaseDetails!;
                    const vendor = vendors.find((v) => v.id === pd.vendorId);
                    return (
                      <TableRow key={po.id} className="hover:bg-slate-50 transition-colors">
                        <TableCell className="font-bold text-xs">
                          {pd.purchaseDate ? format(new Date(pd.purchaseDate), 'dd MMM yyyy') : '-'}
                        </TableCell>
                        <TableCell className="font-mono font-bold text-xs text-indigo-700">
                          {pd.billNumber}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col">
                            <span className="font-bold text-xs text-slate-900">{vendor?.name || 'Unknown'}</span>
                            <span className="font-mono text-[10px] text-slate-500">
                              {pd.gstin || vendor?.gstin || 'Unregistered'}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="text-right font-bold text-xs">
                          {currencyFormatter.format(Number(pd.taxableValue) || 0)}
                        </TableCell>
                        <TableCell className="text-right text-xs">
                          {currencyFormatter.format((Number(pd.cgst) || 0) + (Number(pd.sgst) || 0))}
                        </TableCell>
                        <TableCell className="text-right text-xs">
                          {currencyFormatter.format(Number(pd.igst) || 0)}
                        </TableCell>
                        <TableCell className="text-right font-bold text-xs text-rose-600">
                          {Number(pd.tdsAmount) > 0 ? currencyFormatter.format(Number(pd.tdsAmount)) : '-'}
                        </TableCell>
                        <TableCell className="text-right font-black text-xs text-emerald-700">
                          {currencyFormatter.format(Number(pd.totalBillAmount) || 0)}
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge variant="outline" className="text-[9px] font-bold">
                            {po.status}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </Card>
        </TabsContent>

        {/* Tab 2: GST Summary */}
        <TabsContent value="gst-summary">
          <Card className="rounded-3xl border border-slate-200 shadow-sm overflow-hidden bg-white p-6">
            <h3 className="text-sm font-black uppercase tracking-wider text-slate-800 mb-4">
              Input Tax Credit (ITC) Component Summary
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                <span className="text-[10px] font-black uppercase text-slate-500">CGST Input Credit</span>
                <p className="text-xl font-black text-slate-900 mt-1">{currencyFormatter.format(totals.cgst)}</p>
              </div>
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                <span className="text-[10px] font-black uppercase text-slate-500">SGST Input Credit</span>
                <p className="text-xl font-black text-slate-900 mt-1">{currencyFormatter.format(totals.sgst)}</p>
              </div>
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                <span className="text-[10px] font-black uppercase text-slate-500">IGST Input Credit</span>
                <p className="text-xl font-black text-slate-900 mt-1">{currencyFormatter.format(totals.igst)}</p>
              </div>
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                <span className="text-[10px] font-black uppercase text-slate-500">Applicable Cess</span>
                <p className="text-xl font-black text-slate-900 mt-1">{currencyFormatter.format(totals.cess)}</p>
              </div>
            </div>
          </Card>
        </TabsContent>

        {/* Tab 3: TDS Register */}
        <TabsContent value="tds-register">
          <Card className="rounded-3xl border border-slate-200 shadow-sm overflow-hidden bg-white">
            <Table>
              <TableHeader className="bg-slate-50">
                <TableRow>
                  <TableHead className="text-[10px] font-black uppercase">Vendor</TableHead>
                  <TableHead className="text-[10px] font-black uppercase">Invoice Ref</TableHead>
                  <TableHead className="text-[10px] font-black uppercase">TDS Section</TableHead>
                  <TableHead className="text-[10px] font-black uppercase text-right">Taxable Base</TableHead>
                  <TableHead className="text-[10px] font-black uppercase text-center">Rate (%)</TableHead>
                  <TableHead className="text-[10px] font-black uppercase text-right">TDS Deducted</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredPurchases.filter((po) => Number(po.purchaseDetails?.tdsAmount) > 0).length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="h-32 text-center text-muted-foreground text-xs font-medium">
                      No TDS deductions recorded for the selected filter.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredPurchases
                    .filter((po) => Number(po.purchaseDetails?.tdsAmount) > 0)
                    .map((po) => {
                      const pd = po.purchaseDetails!;
                      const vendor = vendors.find((v) => v.id === pd.vendorId);
                    


  return (
                        <TableRow key={po.id}>
                          <TableCell className="font-bold text-xs">{vendor?.name || 'Vendor'}</TableCell>
                          <TableCell className="font-mono text-xs">{pd.billNumber}</TableCell>
                          <TableCell><Badge className="bg-rose-100 text-rose-800 font-bold border-none">{pd.tdsSection || '194C'}</Badge></TableCell>
                          <TableCell className="text-right font-bold text-xs">{currencyFormatter.format(Number(pd.taxableValue) || 0)}</TableCell>
                          <TableCell className="text-center font-bold text-xs">{pd.tdsRate || 0}%</TableCell>
                          <TableCell className="text-right font-black text-xs text-rose-600">{currencyFormatter.format(Number(pd.tdsAmount) || 0)}</TableCell>
                        </TableRow>
                      );
                    })
                )}
              </TableBody>
            </Table>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
