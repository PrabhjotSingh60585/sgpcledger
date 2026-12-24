'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import type { Bill, Expense } from '@/lib/types';
import { format } from 'date-fns';
import {
  Download,
  Filter,
  FileText,
  PackageCheck,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Paperclip,
  Layers,
  Search,
  ExternalLink,
  Archive,
  RefreshCw,
  Eye,
  Loader2
} from 'lucide-react';
import { generateSingleBillDossierPdf } from '@/lib/pdf/bill-dossier-pdf';
import JSZip from 'jszip';

function safeFormatDate(raw: any, fmt: string = 'dd/MM/yyyy', fallback: string = 'N/A'): string {
  if (!raw) return fallback;
  try {
    const d = new Date(raw);
    if (isNaN(d.getTime())) return String(raw);
    return format(d, fmt);
  } catch {
    return String(raw);
  }
}

export function PurchaseBillReportsHub() {
  const { bills = [], expenses = [], branches = [], currentUserProfile } = useData();
  const { toast } = useToast();

  // Filter States
  const [dateFrom, setDateFrom] = React.useState('');
  const [dateTo, setDateTo] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<'ALL' | 'Passed' | 'Unpassed' | 'Pending'>('ALL');
  const [storeStatusFilter, setStoreStatusFilter] = React.useState<'ALL' | 'not_received' | 'partially_received' | 'fully_received'>('ALL');
  const [docCompletenessFilter, setDocCompletenessFilter] = React.useState<'ALL' | 'has_documents' | 'missing_documents'>('ALL');
  const [selectedBranchId, setSelectedBranchId] = React.useState('ALL');
  const [searchQuery, setSearchQuery] = React.useState('');

  // Multi-Selection State for Bulk Downloads
  const [selectedBillIds, setSelectedBillIds] = React.useState<string[]>([]);
  const [isExportingZip, setIsExportingZip] = React.useState(false);

  // Bill Inspection Modal
  const [inspectingBill, setInspectingBill] = React.useState<Bill | null>(null);

  // Computed Filtered List
  const filteredBills = React.useMemo(() => {
    return (bills || []).filter((bill: Bill) => {
      // Date filtering
      if (dateFrom && bill.billDate && bill.billDate < dateFrom) return false;
      if (dateTo && bill.billDate && bill.billDate > dateTo) return false;

      // Status filtering
      if (statusFilter === 'Passed' && bill.status !== 'Passed') return false;
      if (statusFilter === 'Unpassed' && bill.status === 'Passed') return false;
      if (statusFilter === 'Pending' && bill.status !== 'Pending') return false;

      // Store GRN Status
      if (storeStatusFilter !== 'ALL') {
        const currentStoreStatus = bill.storeReceiptStatus || 'not_received';
        if (currentStoreStatus !== storeStatusFilter) return false;
      }

      // Document Completeness
      const docsCount = (bill.supportingDocuments || []).length + (bill.url ? 1 : 0);
      if (docCompletenessFilter === 'has_documents' && docsCount < 2) return false;
      if (docCompletenessFilter === 'missing_documents' && docsCount >= 2) return false;

      // Branch filter
      if (selectedBranchId !== 'ALL' && bill.branchId !== selectedBranchId) return false;

      // Search Query (Bill Number, Vendor Name, Description)
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const num = (bill.billNumber || '').toLowerCase();
        const v = (bill.vendorName || '').toLowerCase();
        const d = (bill.description || '').toLowerCase();
        if (!num.includes(q) && !v.includes(q) && !d.includes(q)) return false;
      }

      return true;
    }).sort((a, b) => new Date(b.uploadDate || 0).getTime() - new Date(a.uploadDate || 0).getTime());
  }, [bills, dateFrom, dateTo, statusFilter, storeStatusFilter, docCompletenessFilter, selectedBranchId, searchQuery]);

  // Statistics
  const stats = React.useMemo(() => {
    const total = bills.length;
    const passed = bills.filter(b => b.status === 'Passed').length;
    const unpassed = bills.filter(b => b.status !== 'Passed').length;
    const totalPassedAmount = bills
      .filter(b => b.status === 'Passed')
      .reduce((sum, b) => sum + Number(b.totalAmount || b.amount || 0), 0);
    const totalUnpassedAmount = bills
      .filter(b => b.status !== 'Passed')
      .reduce((sum, b) => sum + Number(b.totalAmount || b.amount || 0), 0);

    return { total, passed, unpassed, totalPassedAmount, totalUnpassedAmount };
  }, [bills]);

  // Handle single dossier download
  const handleDownloadDossier = async (bill: Bill) => {
    try {
      const branchObj = (branches || []).find((b: any) => b.id === bill.branchId);
      const branchName = branchObj?.name || currentUserProfile?.branchName || 'SGPC Ledger Central Accounts';
      const doc = await generateSingleBillDossierPdf(bill, branchName);
      doc.save(`Bill_Dossier_${bill.billNumber || bill.id.slice(0, 8)}.pdf`);
      toast({
        title: 'Dossier Downloaded',
        description: `Exported complete audit dossier for Bill #${bill.billNumber || bill.id.slice(0, 8)}.`,
      });
    } catch (e: unknown) {
      console.error(e);
      toast({
        variant: 'destructive',
        title: 'Export Failed',
        description: 'Could not generate bill dossier PDF.',
      });
    }
  };

  // Bulk ZIP Download for all selected bills
  const handleBulkZipDownload = async () => {
    if (selectedBillIds.length === 0) {
      toast({
        variant: 'destructive',
        title: 'No Bills Selected',
        description: 'Please check at least one bill to download dossier archive.',
      });
      return;
    }

    try {
      setIsExportingZip(true);
      const zip = new JSZip();
      const selectedBills = (bills || []).filter(b => selectedBillIds.includes(b.id));

      for (let i = 0; i < selectedBills.length; i++) {
        const b = selectedBills[i];
        const branchObj = (branches || []).find((br: any) => br.id === b.branchId);
        const branchName = branchObj?.name || 'SGPC Ledger Branch';
        const doc = await generateSingleBillDossierPdf(b, branchName);
        const pdfBlob = doc.output('blob');
        const filename = `Bill_${b.billNumber || b.id.slice(0, 8)}_${b.vendorName || 'Vendor'}.pdf`.replace(/[^a-zA-Z0-9_.-]/g, '_');
        zip.file(filename, pdfBlob);
      }

      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const url = window.URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `SGPC_Purchase_Bills_Bundle_${format(new Date(), 'yyyy-MM-dd')}.zip`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      a.remove();

      toast({
        title: 'Zip Archive Exported',
        description: `Successfully bundled ${selectedBills.length} purchase bill dossiers into ZIP.`,
      });
    } catch (err: unknown) {
      console.error(err);
      toast({
        variant: 'destructive',
        title: 'Zip Export Failed',
        description: (err instanceof Error ? err.message : String(err)) || 'Failed generating ZIP archive.',
      });
    } finally {
      setIsExportingZip(false);
    }
  };

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedBillIds(filteredBills.map(b => b.id));
    } else {
      setSelectedBillIds([]);
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI TILES BANNER */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="rounded-3xl border-slate-200/80 shadow-sm bg-white dark:bg-slate-900">
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-black uppercase text-muted-foreground flex items-center justify-between">
              Total Recorded Bills
              <Layers className="h-4 w-4 text-primary" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-black tabular-nums">{stats.total}</div>
            <p className="text-[10px] text-muted-foreground font-semibold mt-1">Direct &amp; PO Invoices</p>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-emerald-200/60 shadow-sm bg-emerald-50/40 dark:bg-emerald-950/20">
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-black uppercase text-emerald-800 dark:text-emerald-300 flex items-center justify-between">
              Passed Bills
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-black tabular-nums text-emerald-700 dark:text-emerald-400">{stats.passed}</div>
            <p className="text-[10px] text-emerald-800/80 dark:text-emerald-400/80 font-bold mt-1">
              ₹{stats.totalPassedAmount.toLocaleString('en-IN')} Approved Outflow
            </p>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-amber-200/60 shadow-sm bg-amber-50/40 dark:bg-amber-950/20">
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-black uppercase text-amber-800 dark:text-amber-300 flex items-center justify-between">
              Unpassed Bills
              <Clock className="h-4 w-4 text-amber-600" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-black tabular-nums text-amber-700 dark:text-amber-400">{stats.unpassed}</div>
            <p className="text-[10px] text-amber-800/80 dark:text-amber-400/80 font-bold mt-1">
              ₹{stats.totalUnpassedAmount.toLocaleString('en-IN')} Pending Sanction
            </p>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-blue-200/60 shadow-sm bg-blue-50/40 dark:bg-blue-950/20">
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-black uppercase text-blue-800 dark:text-blue-300 flex items-center justify-between">
              Store GRN Completed
              <PackageCheck className="h-4 w-4 text-blue-600" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-black tabular-nums text-blue-700 dark:text-blue-400">
              {bills.filter(b => b.storeReceiptStatus === 'fully_received').length}
            </div>
            <p className="text-[10px] text-blue-800/80 dark:text-blue-400/80 font-bold mt-1">Physical Inventory Verified</p>
          </CardContent>
        </Card>
      </div>

      {/* FILTER & SEARCH TOOLBAR */}
      <Card className="rounded-3xl border-slate-200/80 shadow-sm">
        <CardContent className="p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex-1 min-w-[200px] relative">
              <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-3" />
              <Input
                placeholder="Search Bill #, Vendor, or Description..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 h-10 rounded-2xl text-xs"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="h-10 rounded-2xl text-xs w-36"
                title="From Bill Date"
              />
              <span className="text-xs text-muted-foreground font-bold">to</span>
              <Input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="h-10 rounded-2xl text-xs w-36"
                title="To Bill Date"
              />
            </div>

            <Select value={statusFilter} onValueChange={(val: any) => setStatusFilter(val)}>
              <SelectTrigger className="w-36 h-10 rounded-2xl text-xs">
                <SelectValue placeholder="Bill Status" />
              </SelectTrigger>
              <SelectContent className="rounded-2xl">
                <SelectItem value="ALL">All Statuses</SelectItem>
                <SelectItem value="Passed">Passed Only</SelectItem>
                <SelectItem value="Unpassed">Unpassed Only</SelectItem>
                <SelectItem value="Pending">Pending Only</SelectItem>
              </SelectContent>
            </Select>

            <Select value={storeStatusFilter} onValueChange={(val: any) => setStoreStatusFilter(val)}>
              <SelectTrigger className="w-40 h-10 rounded-2xl text-xs">
                <SelectValue placeholder="Store GRN" />
              </SelectTrigger>
              <SelectContent className="rounded-2xl">
                <SelectItem value="ALL">All Store Status</SelectItem>
                <SelectItem value="not_received">No Store Receipt</SelectItem>
                <SelectItem value="partially_received">Partial Receipt</SelectItem>
                <SelectItem value="fully_received">Fully Received</SelectItem>
              </SelectContent>
            </Select>

            <Select value={docCompletenessFilter} onValueChange={(val: any) => setDocCompletenessFilter(val)}>
              <SelectTrigger className="w-44 h-10 rounded-2xl text-xs">
                <SelectValue placeholder="Completeness" />
              </SelectTrigger>
              <SelectContent className="rounded-2xl">
                <SelectItem value="ALL">All Completeness</SelectItem>
                <SelectItem value="has_documents">Complete (≥2 Files)</SelectItem>
                <SelectItem value="missing_documents">Missing Docs (&lt;2)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Action Row for Bulk Downloads */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t">
            <div className="flex items-center gap-2">
              <Checkbox
                checked={selectedBillIds.length === filteredBills.length && filteredBills.length > 0}
                onCheckedChange={handleSelectAll}
                id="select-all-bills"
              />
              <label htmlFor="select-all-bills" className="text-xs font-bold text-muted-foreground cursor-pointer">
                Select All ({filteredBills.length} Bills)
              </label>
              {selectedBillIds.length > 0 && (
                <Badge className="bg-primary/10 text-primary border-primary/20 text-[10px] font-black">
                  {selectedBillIds.length} Selected
                </Badge>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setDateFrom('');
                  setDateTo('');
                  setStatusFilter('ALL');
                  setStoreStatusFilter('ALL');
                  setDocCompletenessFilter('ALL');
                  setSearchQuery('');
                  setSelectedBillIds([]);
                }}
                className="rounded-xl text-xs font-bold gap-1"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Reset Filters
              </Button>

              <Button
                size="sm"
                onClick={handleBulkZipDownload}
                disabled={selectedBillIds.length === 0 || isExportingZip}
                className="rounded-xl text-xs font-bold bg-orange-600 hover:bg-orange-700 text-white gap-1.5 shadow-md"
              >
                {isExportingZip ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Archive className="h-3.5 w-3.5" />
                )}
                Download Selected Bills ZIP ({selectedBillIds.length})
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* BILLS TABLE */}
      <Card className="rounded-3xl border-slate-200/80 shadow-sm overflow-hidden">
        <CardContent className="p-0">
          <Table>
            <TableHeader className="bg-slate-50 dark:bg-slate-800/60">
              <TableRow>
                <TableHead className="w-10 pl-4"></TableHead>
                <TableHead className="text-[10px] font-black uppercase tracking-wider">Bill Reference</TableHead>
                <TableHead className="text-[10px] font-black uppercase tracking-wider">Vendor / Description</TableHead>
                <TableHead className="text-[10px] font-black uppercase tracking-wider">Date</TableHead>
                <TableHead className="text-[10px] font-black uppercase tracking-wider">Store Status</TableHead>
                <TableHead className="text-[10px] font-black uppercase tracking-wider">Documents</TableHead>
                <TableHead className="text-[10px] font-black uppercase tracking-wider">Financial Status</TableHead>
                <TableHead className="text-right text-[10px] font-black uppercase tracking-wider">Amount</TableHead>
                <TableHead className="text-right pr-4 text-[10px] font-black uppercase tracking-wider">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredBills.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="text-center py-12 text-muted-foreground text-xs font-medium">
                    No purchase bills match the selected filter criteria.
                  </TableCell>
                </TableRow>
              ) : (
                filteredBills.map((bill: Bill) => {
                  const isChecked = selectedBillIds.includes(bill.id);
                  const docsCount = (bill.supportingDocuments || []).length + (bill.url ? 1 : 0);
                  const grnCount = (bill.storeReceipts || []).length;

                  return (
                    <TableRow key={bill.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition-colors">
                      <TableCell className="pl-4">
                        <Checkbox
                          checked={isChecked}
                          onCheckedChange={(checked) => {
                            if (checked) setSelectedBillIds(prev => [...prev, bill.id]);
                            else setSelectedBillIds(prev => prev.filter(id => id !== bill.id));
                          }}
                        />
                      </TableCell>
                      <TableCell>
                        <div className="font-mono text-xs font-bold text-slate-800 dark:text-slate-200">
                          {bill.billNumber || `BILL-${bill.id.slice(0, 8).toUpperCase()}`}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="text-xs font-bold text-slate-900 dark:text-slate-100">{bill.vendorName || 'Vendor'}</div>
                        <div className="text-[10px] text-muted-foreground line-clamp-1">{bill.description || 'General store/purchase entry'}</div>
                      </TableCell>
                      <TableCell className="text-xs font-medium text-muted-foreground">
                        {safeFormatDate(bill.billDate, 'dd/MM/yyyy')}
                      </TableCell>
                      <TableCell>
                        {bill.storeReceiptStatus === 'fully_received' ? (
                          <Badge className="bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-300 text-[10px] font-black">
                            <CheckCircle2 className="h-3 w-3 mr-1" /> Received ({grnCount})
                          </Badge>
                        ) : bill.storeReceiptStatus === 'partially_received' ? (
                          <Badge className="bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-300 text-[10px] font-black">
                            Partial ({grnCount})
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-[10px] text-muted-foreground">
                            Not Received
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary" className="text-[10px] font-bold gap-1">
                          <Paperclip className="h-3 w-3" /> {docsCount} File(s)
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {bill.status === 'Passed' ? (
                          <Badge className="bg-emerald-600 text-white text-[10px] font-bold">Passed</Badge>
                        ) : bill.status === 'Rejected' ? (
                          <Badge className="bg-rose-600 text-white text-[10px] font-bold">Rejected</Badge>
                        ) : (
                          <Badge className="bg-amber-500 text-white text-[10px] font-bold">Pending Review</Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-right font-mono font-bold text-xs">
                        ₹{Number(bill.totalAmount || bill.amount || 0).toLocaleString('en-IN')}
                      </TableCell>
                      <TableCell className="text-right pr-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setInspectingBill(bill)}
                            title="Inspect Bill Dossier"
                            className="h-8 w-8 rounded-xl text-primary hover:bg-primary/10"
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleDownloadDossier(bill)}
                            title="Download Complete Dossier PDF"
                            className="h-8 rounded-xl text-xs font-bold gap-1 text-orange-700 border-orange-200 hover:bg-orange-50"
                          >
                            <Download className="h-3.5 w-3.5" /> Dossier
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* INSPECTION MODAL */}
      {inspectingBill && (
        <Dialog open={Boolean(inspectingBill)} onOpenChange={(open) => !open && setInspectingBill(null)}>
          <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto rounded-3xl p-6 sm:p-8">
            <DialogHeader>
              <DialogTitle className="text-lg font-black flex items-center gap-2">
                <FileText className="h-5 w-5 text-orange-600" />
                Purchase Bill Dossier: #{inspectingBill.billNumber || inspectingBill.id.slice(0, 8)}
              </DialogTitle>
              <DialogDescription className="text-xs">
                Complete audit verification record, store receipts, and attached original files.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 pt-2">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 dark:bg-slate-900 p-3 rounded-2xl border text-xs">
                <div>
                  <span className="text-[10px] uppercase text-muted-foreground block font-bold">Vendor</span>
                  <span className="font-bold">{inspectingBill.vendorName || 'N/A'}</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-muted-foreground block font-bold">Amount</span>
                  <span className="font-bold font-mono">₹{Number(inspectingBill.totalAmount || inspectingBill.amount || 0).toLocaleString('en-IN')}</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-muted-foreground block font-bold">Date</span>
                  <span className="font-medium">{inspectingBill.billDate || 'N/A'}</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-muted-foreground block font-bold">Audit Status</span>
                  <Badge variant={inspectingBill.status === 'Passed' ? 'default' : 'secondary'} className="text-[10px] mt-0.5">
                    {inspectingBill.status}
                  </Badge>
                </div>
              </div>

              {/* Store Receipts Breakdown */}
              {inspectingBill.storeReceipts && inspectingBill.storeReceipts.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-black uppercase text-muted-foreground flex items-center gap-1.5">
                    <PackageCheck className="h-4 w-4 text-emerald-600" /> Physical Store Receipts (GRNs)
                  </h4>
                  <div className="space-y-2">
                    {inspectingBill.storeReceipts.map((sr, idx) => (
                      <div key={idx} className="p-3 bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200/80 rounded-2xl text-xs space-y-1.5">
                        <div className="flex items-center justify-between font-bold text-amber-900 dark:text-amber-200">
                          <span>GRN: {sr.grnNumber}</span>
                          <span>Folio: {sr.stockRegisterFolio || 'N/A'}</span>
                        </div>
                        <div className="text-[11px] text-muted-foreground">Location: {sr.storeLocation || 'Main Store'} | Received: {sr.receivedAt}</div>
                        {sr.items && sr.items.length > 0 && (
                          <div className="pt-1 border-t space-y-1">
                            {sr.items.map((it, i) => (
                              <div key={i} className="flex justify-between text-[11px]">
                                <span>{it.name}</span>
                                <span className="font-mono font-bold">{it.receivedQuantity} {it.unit || 'Nos'}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Attached Supporting Documents */}
              <div className="space-y-2">
                <h4 className="text-xs font-black uppercase text-muted-foreground flex items-center gap-1.5">
                  <Paperclip className="h-4 w-4 text-primary" /> Attached Supporting Documents
                </h4>
                <div className="space-y-2">
                  {inspectingBill.url && (
                    <div className="flex items-center justify-between p-2.5 bg-slate-50 dark:bg-slate-800 rounded-xl border text-xs">
                      <div>
                        <Badge className="bg-orange-500/10 text-orange-700 border-orange-200 text-[9px] uppercase font-bold mr-2">
                          Original Invoice
                        </Badge>
                        <span className="font-semibold">Invoice Document</span>
                      </div>
                      <a href={inspectingBill.url} target="_blank" rel="noreferrer" className="text-primary font-bold text-xs flex items-center gap-1 hover:underline">
                        View File <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  )}

                  {(inspectingBill.supportingDocuments || []).map((doc, idx) => (
                    <div key={idx} className="flex items-center justify-between p-2.5 bg-slate-50 dark:bg-slate-800 rounded-xl border text-xs">
                      <div>
                        <Badge variant="outline" className="text-[9px] uppercase font-bold mr-2">
                          {doc.type.replace('_', ' ')}
                        </Badge>
                        <span className="font-semibold">{doc.fileName || doc.label}</span>
                      </div>
                      <a href={doc.url} target="_blank" rel="noreferrer" className="text-primary font-bold text-xs flex items-center gap-1 hover:underline">
                        View File <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="pt-4 border-t flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setInspectingBill(null)} className="rounded-xl">
                Close
              </Button>
              <Button
                size="sm"
                onClick={() => handleDownloadDossier(inspectingBill)}
                className="rounded-xl font-bold bg-orange-600 hover:bg-orange-700 text-white gap-1.5 shadow-md"
              >
                <Download className="h-3.5 w-3.5" /> Download Full Dossier PDF
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

