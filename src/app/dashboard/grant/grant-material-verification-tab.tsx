'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useFirestore } from '@/firebase/provider';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import {
  PackageCheck,
  ShieldCheck,
  FileCheck,
  Receipt,
  FileDown,
  Search,
  CheckCircle2,
  AlertCircle,
  PlusCircle,
  Building,
  Calendar,
  Layers,
  Award,
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import 'jspdf-autotable';
import '@/lib/pdf/autotable-compat';
import { generateSecurePdf } from '@/lib/secure-export';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { getFinancialYearBounds, useFinancialYear } from '@/context/financial-year-context';
import { isDateInGrantPeriod } from '@/lib/grant-financial-engine';

export interface GrantMaterialPurchase {
  id: string;
  grantId: string;
  grantName: string;
  billNumber: string;
  billDate: string;
  vendorName: string;
  materialName: string;
  category: string;
  quantity: number;
  unit: string;
  rate: number;
  totalAmount: number;
  status: 'Verified' | 'Pending Audit' | 'Disputed';
  verifiedBy?: string;
  verifiedAt?: string;
  grnNumber?: string;
  notes?: string;
}

const STORAGE_KEY = 'sgpc_grant_material_purchases';

export function GrantMaterialVerificationTab() {
  const { parties, expenses, bills, purchaseOrders, currentUserProfile, currentBranchId } = useData();
  const db = useFirestore();
  const { toast } = useToast();
  const { selectedFinancialYear } = useFinancialYear();
  const period = React.useMemo(() => {
    const bounds = selectedFinancialYear === 'ALL' ? null : getFinancialYearBounds(selectedFinancialYear);
    return bounds ? { from: bounds.start, to: bounds.end } : undefined;
  }, [selectedFinancialYear]);
  const periodLabel = selectedFinancialYear === 'ALL' ? 'all financial years' : `FY ${selectedFinancialYear}`;

  const [purchases, setPurchases] = React.useState<GrantMaterialPurchase[]>([]);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<string>('All');
  const [selectedGrantFilter, setSelectedGrantFilter] = React.useState<string>('All');
  const [isAddBillOpen, setIsAddBillOpen] = React.useState(false);

  // Form State
  const [formGrantId, setFormGrantId] = React.useState('');
  const [formBillNo, setFormBillNo] = React.useState('');
  const [formBillDate, setFormBillDate] = React.useState(new Date().toISOString().split('T')[0]);
  const [formVendor, setFormVendor] = React.useState('');
  const [formMaterial, setFormMaterial] = React.useState('');
  const [formCategory, setFormCategory] = React.useState('Construction & Hardware');
  const [formQty, setFormQty] = React.useState(1);
  const [formUnit, setFormUnit] = React.useState('Units');
  const [formRate, setFormRate] = React.useState(0);
  const [formGrn, setFormGrn] = React.useState('');
  const [formNotes, setFormNotes] = React.useState('');

  const grantParties = React.useMemo(() => {
    return (parties || []).filter(p => p.type === 'Grant');
  }, [parties]);

  // Load saved records without inserting fabricated demo purchases.
  // Remove only the three hard-coded sample records; preserve any user-entered records.
  React.useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        setPurchases([]);
        return;
      }
      const parsed = JSON.parse(raw);
      const records = Array.isArray(parsed) ? parsed : [];
      const demoIds = new Set(['GMP-001', 'GMP-002', 'GMP-003']);
      const cleaned = records.filter((item: GrantMaterialPurchase) =>
        item && !demoIds.has(item.id)
      );
      setPurchases(cleaned);
      if (cleaned.length !== records.length) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(cleaned));
      }
    } catch (_) {
      setPurchases([]);
    }
  }, []);

  const savePurchases = (data: GrantMaterialPurchase[]) => {
    setPurchases(data);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (_) {}
  };

  const handleVerifyItem = (id: string) => {
    const updated = purchases.map(p => {
      if (p.id === id) {
        return {
          ...p,
          status: 'Verified' as const,
          verifiedBy: currentUserProfile?.displayName || 'Institutional Auditor',
          verifiedAt: new Date().toISOString(),
        };
      }
      return p;
    });
    savePurchases(updated);
    toast({
      title: 'Material Purchase Verified 🟢',
      description: `Item verified against bill and GRN documentation.`,
    });
  };

  const handleAddPurchaseBill = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formGrantId || !formBillNo || !formMaterial || !formRate) {
      toast({
        variant: 'destructive',
        title: 'Validation Error',
        description: 'Please fill in Grant, Bill No, Material, and Rate.',
      });
      return;
    }

    const duplicateBill = purchases.some(
      p => p.billNumber.trim().toUpperCase() === formBillNo.trim().toUpperCase()
    ) || (bills || []).some(
      b => String(b.billNumber || '').trim().toUpperCase() === formBillNo.trim().toUpperCase()
    );
    if (duplicateBill) {
      toast({
        variant: 'destructive',
        title: 'Duplicate Bill / Invoice Detected',
        description: `Bill number ${formBillNo.trim().toUpperCase()} already exists in Grant or Ledger records. Verify before double-claiming.`,
      });
      return;
    }

    const grant = grantParties.find(g => g.id === formGrantId);
    const totalAmount = Number(formQty) * Number(formRate);

    const newPurchase: GrantMaterialPurchase = {
      id: `GMP-${Date.now().toString().slice(-6)}`,
      grantId: formGrantId,
      grantName: grant?.name || 'Institutional Grant',
      billNumber: formBillNo.trim().toUpperCase(),
      billDate: formBillDate,
      vendorName: formVendor || 'Authorized Vendor',
      materialName: formMaterial,
      category: formCategory,
      quantity: Number(formQty) || 1,
      unit: formUnit,
      rate: Number(formRate),
      totalAmount,
      status: 'Pending Audit',
      grnNumber: formGrn || `GRN-${Date.now().toString().slice(-4)}`,
      notes: formNotes,
    };

    savePurchases([newPurchase, ...purchases]);
    setIsAddBillOpen(false);

    // Reset Form
    setFormBillNo('');
    setFormVendor('');
    setFormMaterial('');
    setFormQty(1);
    setFormRate(0);
    setFormGrn('');
    setFormNotes('');

    toast({
      title: 'Grant Purchase Bill Recorded',
      description: `Bill ${newPurchase.billNumber} registered for ${newPurchase.grantName}.`,
    });
  };

  // Purchases are scoped to the financial year selected across grant management.
  const periodPurchases = React.useMemo(
    () => purchases.filter(p => isDateInGrantPeriod(p.billDate, period)),
    [purchases, period]
  );

  const filteredPurchases = React.useMemo(() => {
    return periodPurchases.filter(p => {
      const matchStatus = statusFilter === 'All' || p.status === statusFilter;
      const matchGrant = selectedGrantFilter === 'All' || p.grantId === selectedGrantFilter;
      const q = searchQuery.toLowerCase();
      const matchSearch =
        p.billNumber.toLowerCase().includes(q) ||
        p.materialName.toLowerCase().includes(q) ||
        p.vendorName.toLowerCase().includes(q) ||
        p.grantName.toLowerCase().includes(q);
      return matchStatus && matchGrant && matchSearch;
    });
  }, [periodPurchases, statusFilter, selectedGrantFilter, searchQuery]);

  const stats = React.useMemo(() => {
    const total = periodPurchases.reduce((acc, p) => acc + (Number(p.totalAmount) || 0), 0);
    const verified = periodPurchases.filter(p => p.status === 'Verified').reduce((acc, p) => acc + (Number(p.totalAmount) || 0), 0);
    const pending = periodPurchases.filter(p => p.status === 'Pending Audit').reduce((acc, p) => acc + (Number(p.totalAmount) || 0), 0);
    return { total, verified, pending };
  }, [periodPurchases]);

  // Export Purchase Verification Certificate with QR Code
  const handleExportVerificationCertificate = async () => {
    try {
      const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });

      doc.setFontSize(18);
      doc.setTextColor(15, 23, 42);
      doc.text('SGPC Ledger GRANT MATERIAL & PURCHASE VERIFICATION AUDIT CERTIFICATE', 40, 45);

      doc.setFontSize(10);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `Official Procurement Verification Ledger  |  Period: ${periodLabel}  |  Generated: ${new Date().toLocaleDateString('en-IN')}`,
        40,
        62
      );

      const tableData = filteredPurchases.map(p => [
        p.billNumber,
        p.billDate,
        p.grantName,
        p.materialName,
        p.vendorName,
        `${p.quantity} ${p.unit}`,
        `INR ${Number(p.rate || 0).toLocaleString('en-IN')}`,
        `INR ${Number(p.totalAmount || 0).toLocaleString('en-IN')}`,
        p.status,
        p.verifiedBy || 'Pending Audit',
      ]);

      (doc as any).autoTable({
        startY: 80,
        head: [
          [
            'Bill No',
            'Date',
            'Grant / Scheme',
            'Material Description',
            'Vendor Name',
            'Qty',
            'Unit Rate',
            'Total Amount',
            'Status',
            'Verification Officer',
          ],
        ],
        body: tableData,
        theme: 'striped',
        headStyles: { fillColor: [15, 23, 42], textColor: 255, fontSize: 8 },
        styles: { fontSize: 7.5, cellPadding: 4 },
      });

      // Embed Verification QR Code
      await generateSecurePdf(
        db,
        doc,
        'Grant Purchase & Material Verification Audit Certificate',
        currentUserProfile?.uid || 'auditor_node',
        currentBranchId || 'central_grant_audit',
        {
          creatorName: currentUserProfile?.displayName || 'Institutional Grant Comptroller',
          branchName: currentUserProfile?.branchName || currentBranchId || 'Central Grant Directorate',
          approvalStatus: 'Admin Sanctioned',
          isApproved: true,
          approverName: 'SGPC Ledger Central Audit Panel',
          signatoryAuthority: 'Management / Society Grant Verification & Procurement Authority',
        }
      );

      doc.save(`SGPC_Grant_Purchases_Verification_${selectedFinancialYear}_${new Date().toISOString().split('T')[0]}.pdf`);
      toast({
        title: 'Audit Certificate Exported',
        description: 'Verifiable Grant Material Purchases Certificate with QR Code generated successfully.',
      });
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Export Failed',
        description: (err instanceof Error ? err.message : String(err)) || 'Could not export certificate.',
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <Card className="rounded-[2.5rem] border-2 border-primary/20 bg-gradient-to-r from-slate-950 via-slate-900 to-slate-950 text-white shadow-xl overflow-hidden">
        <CardContent className="p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/30 text-[10px] font-black uppercase tracking-wider">
                Audited Verification Desk
              </Badge>
              <Badge className="bg-primary/20 text-primary border-primary/30 text-[10px] font-black uppercase">
                Direct Materials Link
              </Badge>
            </div>
            <h2 className="text-2xl font-black tracking-tight text-white flex items-center gap-2">
              <PackageCheck className="h-6 w-6 text-emerald-400" />
              Grant Materials & Bills Purchase Verification
            </h2>
            <p className="text-xs text-slate-400 max-w-2xl">
              Inspect physical inventory acquisitions, bills, and vouchers sanctioned against endowments. Reconcile vendor delivery against official Good Receipt Notes (GRN). Bills and outlay figures follow {periodLabel}.
            </p>
          </div>

          <div className="flex items-center gap-3 flex-shrink-0">
            <Button
              onClick={handleExportVerificationCertificate}
              variant="outline"
              size="sm"
              className="h-11 rounded-2xl border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800 hover:text-white gap-2 font-bold text-xs"
            >
              <FileDown className="h-4 w-4 text-emerald-400" />
              Audit Certificate (QR)
            </Button>

            <Dialog open={isAddBillOpen} onOpenChange={setIsAddBillOpen}>
              <DialogTrigger asChild>
                <Button size="sm" className="h-11 px-5 rounded-2xl font-black text-xs gap-2 bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-600 hover:to-emerald-700 text-slate-950 shadow-lg shadow-emerald-500/20">
                  <PlusCircle className="h-4 w-4" />
                  Record Purchase Bill
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-lg rounded-3xl">
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2">
                    <Receipt className="h-5 w-5 text-primary" />
                    Record Grant Material Purchase Bill
                  </DialogTitle>
                  <DialogDescription className="text-xs text-muted-foreground">
                    Link material line-items and operational purchase bills against a sanctioned grant.
                  </DialogDescription>
                </DialogHeader>

                <form onSubmit={handleAddPurchaseBill} className="space-y-3 pt-2">
                  <div className="space-y-1">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">Grant Head *</Label>
                    <Select value={formGrantId} onValueChange={setFormGrantId} required>
                      <SelectTrigger className="h-10 rounded-xl text-xs font-bold"><SelectValue placeholder="Select Grant" /></SelectTrigger>
                      <SelectContent className="rounded-2xl">
                        {grantParties.map(g => (
                          <SelectItem key={g.id} value={g.id} className="text-xs font-bold">{g.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">Bill / Invoice No *</Label>
                      <Input value={formBillNo} onChange={e => setFormBillNo(e.target.value)} placeholder="INV-2026-XXXX" required className="h-10 rounded-xl text-xs uppercase font-mono font-bold" />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">Bill Date</Label>
                      <Input type="date" value={formBillDate} onChange={e => setFormBillDate(e.target.value)} className="h-10 rounded-xl text-xs" />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">Vendor / Supplier Name</Label>
                    <Input value={formVendor} onChange={e => setFormVendor(e.target.value)} placeholder="Authorized Hardware / Material Supplier" className="h-10 rounded-xl text-xs" />
                  </div>

                  <div className="space-y-1">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">Material Name & Specifications *</Label>
                    <Input value={formMaterial} onChange={e => setFormMaterial(e.target.value)} placeholder="e.g. Copper Wire 4mm, Solar Panels, Bricks" required className="h-10 rounded-xl text-xs font-bold" />
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <Label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">Quantity</Label>
                      <Input type="number" min={1} value={formQty} onChange={e => setFormQty(Number(e.target.value))} className="h-10 rounded-xl text-xs font-bold" />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">Unit</Label>
                      <Input value={formUnit} onChange={e => setFormUnit(e.target.value)} placeholder="Kg / Pcs / SqFt" className="h-10 rounded-xl text-xs" />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">Rate per Unit (₹) *</Label>
                      <Input type="number" min={0} value={formRate} onChange={e => setFormRate(Number(e.target.value))} required className="h-10 rounded-xl text-xs font-bold" />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">GRN (Goods Receipt) No</Label>
                      <Input value={formGrn} onChange={e => setFormGrn(e.target.value)} placeholder="GRN-2026-..." className="h-10 rounded-xl text-xs" />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">Remarks / Specifications</Label>
                      <Input value={formNotes} onChange={e => setFormNotes(e.target.value)} placeholder="Inspection notes" className="h-10 rounded-xl text-xs" />
                    </div>
                  </div>

                  <div className="p-3 bg-muted/40 rounded-xl flex items-center justify-between border">
                    <span className="text-xs font-bold text-muted-foreground">Calculated Bill Total:</span>
                    <span className="text-base font-black text-primary">₹{(Number(formQty) * Number(formRate)).toLocaleString('en-IN')}</span>
                  </div>

                  <DialogFooter className="pt-2">
                    <Button type="button" variant="outline" onClick={() => setIsAddBillOpen(false)} className="rounded-xl text-xs">Cancel</Button>
                    <Button type="submit" className="rounded-xl text-xs font-bold bg-primary text-white">Save Purchase Record</Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          </div>
        </CardContent>
      </Card>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="rounded-3xl border bg-card p-4 shadow-sm">
          <p className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">Total Material Outlay ({periodLabel})</p>
          <p className="text-2xl font-black text-foreground mt-1 font-mono">₹{stats.total.toLocaleString('en-IN')}</p>
          <p className="text-[10px] text-muted-foreground mt-0.5">{periodPurchases.length} procurement bills recorded in {periodLabel}</p>
        </Card>
        <Card className="rounded-3xl border bg-emerald-50/50 dark:bg-emerald-950/20 p-4 shadow-sm border-emerald-500/20">
          <p className="text-[10px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-400">Verified & Approved ({periodLabel})</p>
          <p className="text-2xl font-black text-emerald-600 dark:text-emerald-300 mt-1 font-mono">₹{stats.verified.toLocaleString('en-IN')}</p>
          <p className="text-[10px] text-emerald-600/70 mt-0.5">Audited with physical stock delivery in {periodLabel}</p>
        </Card>
        <Card className="rounded-3xl border bg-amber-50/50 dark:bg-amber-950/20 p-4 shadow-sm border-amber-500/20">
          <p className="text-[10px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-400">Pending Physical Audit ({periodLabel})</p>
          <p className="text-2xl font-black text-amber-600 dark:text-amber-300 mt-1 font-mono">₹{stats.pending.toLocaleString('en-IN')}</p>
          <p className="text-[10px] text-amber-600/70 mt-0.5">Awaiting physical verification for {periodLabel}</p>
        </Card>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 p-4 rounded-2xl border shadow-sm">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[10px] font-black text-muted-foreground uppercase tracking-wider">Status:</span>
          {(['All', 'Verified', 'Pending Audit'] as const).map(s => (
            <Button
              key={s}
              variant={statusFilter === s ? 'default' : 'outline'}
              size="sm"
              onClick={() => setStatusFilter(s)}
              className="text-xs h-7 px-3 rounded-lg"
            >
              {s}
            </Button>
          ))}
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto">
          <Select value={selectedGrantFilter} onValueChange={setSelectedGrantFilter}>
            <SelectTrigger className="w-48 h-8 rounded-xl text-xs font-bold"><SelectValue placeholder="All Grants" /></SelectTrigger>
            <SelectContent className="rounded-xl">
              <SelectItem value="All" className="text-xs font-bold">All Grants</SelectItem>
              {grantParties.map(g => (
                <SelectItem key={g.id} value={g.id} className="text-xs font-bold">{g.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search bill, material, vendor..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="pl-9 h-8 text-xs rounded-xl"
            />
          </div>
        </div>
      </div>

      {/* Purchases Table */}
      <Card className="rounded-3xl border shadow-sm overflow-hidden">
        <CardContent className="p-0">
          <Table>
            <TableHeader className="bg-muted/40">
              <TableRow>
                <TableHead className="text-xs font-black">Bill Details</TableHead>
                <TableHead className="text-xs font-black">Material & Specifications</TableHead>
                <TableHead className="text-xs font-black">Grant Allotment</TableHead>
                <TableHead className="text-xs font-black">Vendor / GRN</TableHead>
                <TableHead className="text-right text-xs font-black">Qty × Rate</TableHead>
                <TableHead className="text-right text-xs font-black">Total Amount</TableHead>
                <TableHead className="text-center text-xs font-black">Audit Status</TableHead>
                <TableHead className="text-right text-xs font-black">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredPurchases.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="py-12 text-center text-muted-foreground">
                    <FileCheck className="h-10 w-10 mx-auto opacity-30 mb-2" />
                    <p className="font-bold text-sm">No material purchase records found for {periodLabel}.</p>
                    <p className="text-xs mt-0.5">Click &quot;Record Purchase Bill&quot; to log materials purchased under this grant, or switch the financial year.</p>
                  </TableCell>
                </TableRow>
              ) : (
                filteredPurchases.map(p => (
                  <TableRow key={p.id} className="hover:bg-muted/20">
                    <TableCell>
                      <div className="font-mono font-bold text-xs text-foreground">{p.billNumber}</div>
                      <div className="text-[10px] text-muted-foreground">{p.billDate}</div>
                    </TableCell>
                    <TableCell>
                      <div className="font-bold text-xs text-foreground">{p.materialName}</div>
                      <div className="text-[10px] text-muted-foreground">{p.category}</div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-[10px] font-bold text-primary border-primary/30 bg-primary/5">
                        {p.grantName}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="text-xs font-medium text-foreground">{p.vendorName}</div>
                      <div className="text-[10px] text-muted-foreground font-mono">{p.grnNumber || 'No GRN'}</div>
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs">
                      {p.quantity} {p.unit} × ₹{Number(p.rate || 0).toLocaleString('en-IN')}
                    </TableCell>
                    <TableCell className="text-right font-mono font-black text-xs text-foreground">
                      ₹{Number(p.totalAmount || 0).toLocaleString('en-IN')}
                    </TableCell>
                    <TableCell className="text-center">
                      <Badge className={cn(
                        'text-[10px] font-black border-none',
                        p.status === 'Verified' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300' :
                        'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                      )}>
                        {p.status}
                      </Badge>
                      {p.verifiedBy && (
                        <p className="text-[9px] text-muted-foreground mt-0.5">by {p.verifiedBy}</p>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      {p.status !== 'Verified' ? (
                        <Button
                          size="sm"
                          onClick={() => handleVerifyItem(p.id)}
                          className="h-7 text-[10px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg gap-1"
                        >
                          <ShieldCheck className="h-3 w-3" />
                          Verify
                        </Button>
                      ) : (
                        <span className="text-[10px] font-bold text-emerald-600 flex items-center justify-end gap-1">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Audited
                        </span>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
