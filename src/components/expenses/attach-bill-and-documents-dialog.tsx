'use client';

import * as React from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';
import type { Expense, Bill, StoreReceiptRecord, BillSupportingDocument } from '@/lib/types';
import { Upload, FileText, PackageCheck, Plus, Trash2, CheckCircle2, Paperclip, Camera, Loader2 } from 'lucide-react';
import Image from 'next/image';
import { uploadPurchaseDocument } from '@/lib/purchase-document-storage';

interface AttachBillAndDocumentsDialogProps {
  expense: Expense;
  trigger?: React.ReactNode;
  onSuccess?: () => void;
}

export function AttachBillAndDocumentsDialog({
  expense,
  trigger,
  onSuccess,
}: AttachBillAndDocumentsDialogProps) {
  const { attachBillToExpense, updateBillSupportingDocuments, addStoreReceiptToBill, bills = [], parties = [], currentUser, currentUserProfile, currentBranchId } = useData();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  // Existing linked bill if any
  const existingBill: Bill | undefined = React.useMemo(() => {
    return (bills || []).find((b: Bill) => expense.billIds?.includes(b.id) || b.expenseId === expense.id);
  }, [bills, expense]);

  // Invoice form state
  const [billNumber, setBillNumber] = React.useState(existingBill?.billNumber || expense.billNo || '');
  const [billDate, setBillDate] = React.useState(existingBill?.billDate || expense.date || new Date().toISOString().split('T')[0]);
  const [vendorName, setVendorName] = React.useState(existingBill?.vendorName || '');
  const [totalAmount, setTotalAmount] = React.useState(existingBill?.totalAmount || expense.amount || 0);

  // File Upload states
  const [primaryInvoiceFile, setPrimaryInvoiceFile] = React.useState<{ dataUrl: string; fileType: string; fileName: string } | null>(null);
  const invoiceFileInputRef = React.useRef<HTMLInputElement | null>(null);

  // Store Receipt entries
  const [enableStoreReceipt, setEnableStoreReceipt] = React.useState(false);
  const [grnNumber, setGrnNumber] = React.useState(`GRN-${Date.now().toString().slice(-6)}`);
  const [receivedDate, setReceivedDate] = React.useState(new Date().toISOString().split('T')[0]);
  const [stockFolio, setStockFolio] = React.useState('');
  const [storeLocation, setStoreLocation] = React.useState('Central Store');
  const [receiptNotes, setReceiptNotes] = React.useState('Articles received in sound condition');
  const [receiptItems, setReceiptItems] = React.useState<Array<{ name: string; receivedQuantity: number; unit: string; rate: number }>>([
    { name: expense.description || 'Goods / Store Items', receivedQuantity: 1, unit: 'Nos', rate: expense.amount || 0 }
  ]);

  // Additional Supporting Documents
  const [supportingDocs, setSupportingDocs] = React.useState<Array<{
    type: 'delivery_challan' | 'purchase_order' | 'quotation' | 'inspection_note' | 'other';
    label: string;
    dataUrl: string;
    fileType: string;
    fileName: string;
  }>>([]);

  const supportDocFileInputRef = React.useRef<HTMLInputElement | null>(null);
  const [selectedDocType, setSelectedDocType] = React.useState<'delivery_challan' | 'purchase_order' | 'quotation' | 'inspection_note' | 'other'>('delivery_challan');

  // Sync vendor name from party if blank
  React.useEffect(() => {
    if (!vendorName && expense.partyId) {
      const p = (parties || []).find((x: any) => x.id === expense.partyId);
      if (p) setVendorName(p.name);
    }
  }, [expense.partyId, parties, vendorName]);

  const readEvidenceFile = (file: File) => new Promise<{ dataUrl: string; fileType: string; fileName: string }>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve({ dataUrl: reader.result, fileType: file.type || 'application/pdf', fileName: file.name });
      else reject(new Error(`Could not read ${file.name}.`));
    };
    reader.onerror = () => reject(new Error(`Could not read ${file.name}.`));
    reader.readAsDataURL(file);
  });

  const handleInvoiceUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['application/pdf', 'image/jpeg', 'image/png'].includes(file.type)) {
      toast({ variant: 'destructive', title: 'Unsupported file', description: 'Upload a PDF, JPG, or PNG invoice.' });
      return;
    }
    try { setPrimaryInvoiceFile(await readEvidenceFile(file)); }
    catch (error: unknown) { toast({ variant: 'destructive', title: 'File could not be read', description: (error instanceof Error ? error.message : String(error)) }); }
  };

  const handleSupportingDocUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    const allowed = files.filter(file => ['application/pdf', 'image/jpeg', 'image/png'].includes(file.type));
    if (allowed.length !== files.length) toast({ variant: 'destructive', title: 'Some files were skipped', description: 'Only PDF, JPG, and PNG evidence files are supported.' });
    try {
      const readFiles = await Promise.all(allowed.map(readEvidenceFile));
      setSupportingDocs(prev => [...prev, ...readFiles.map(file => ({
        ...file,
        type: selectedDocType,
        label: selectedDocType.replace('_', ' ').toUpperCase(),
      }))]);
    } catch (error: unknown) {
      toast({ variant: 'destructive', title: 'File could not be read', description: (error instanceof Error ? error.message : String(error)) });
    }
  };

  const handleAddItem = () => {
    setReceiptItems(prev => [...prev, { name: '', receivedQuantity: 1, unit: 'Nos', rate: 0 }]);
  };

  const handleRemoveItem = (index: number) => {
    setReceiptItems(prev => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async () => {
    try {
      setIsSubmitting(true);

      // Validate invoice existence
      const branchId = currentBranchId && currentBranchId !== 'ALL' ? currentBranchId : currentUserProfile?.branchId || currentUser?.uid;
      if ((primaryInvoiceFile || supportingDocs.length) && (!currentUser?.uid || !branchId)) throw new Error('A signed-in user and branch are required to upload evidence.');
      const invoiceUrl = primaryInvoiceFile
        ? await uploadPurchaseDocument(primaryInvoiceFile.dataUrl, primaryInvoiceFile.fileType, branchId!, currentUser!.uid)
        : existingBill?.url;
      const invoiceType = primaryInvoiceFile?.fileType || existingBill?.fileType || 'image/jpeg';
      const invoiceName = primaryInvoiceFile?.fileName || 'Invoice.pdf';

      if (!invoiceUrl) {
        toast({
          variant: 'destructive',
          title: 'Invoice Required',
          description: 'Please upload the original supplier invoice/bill image or PDF.',
        });
        setIsSubmitting(false);
        return;
      }

      let storeReceipt: StoreReceiptRecord | undefined = undefined;
      if (enableStoreReceipt) {
        storeReceipt = {
          id: `sr-${Date.now()}`,
          grnNumber,
          receivedAt: receivedDate,
          stockRegisterFolio: stockFolio,
          storeLocation,
          conditionNotes: receiptNotes,
          items: receiptItems.map(item => ({
            name: item.name || 'Store Item',
            receivedQuantity: Number(item.receivedQuantity || 0),
            unit: item.unit || 'Nos',
            rate: Number(item.rate || 0),
            amount: Number(item.receivedQuantity || 0) * Number(item.rate || 0),
          })),
        };
      }

      // Convert supporting documents
      const docsPayload: BillSupportingDocument[] = await Promise.all(supportingDocs.map(async (doc, idx) => ({
        id: `doc-${Date.now()}-${idx}`,
        type: doc.type,
        label: doc.label,
        url: await uploadPurchaseDocument(doc.dataUrl, doc.fileType, branchId!, currentUser!.uid),
        fileType: doc.fileType,
        fileName: doc.fileName,
        uploadedBy: 'user',
        uploadedAt: new Date().toISOString(),
      })));
      if (existingBill && primaryInvoiceFile && invoiceUrl) {
        docsPayload.unshift({
          id: `invoice-${Date.now()}`,
          type: 'invoice',
          label: 'Replacement invoice',
          url: invoiceUrl,
          fileType: invoiceType,
          fileName: primaryInvoiceFile.fileName,
          uploadedBy: currentUser!.uid,
          uploadedAt: new Date().toISOString(),
        });
      }

      if (existingBill) {
        // Append additional supporting documents or store receipts to existing bill
        for (const d of docsPayload) {
          await updateBillSupportingDocuments(existingBill.id, d);
        }
        if (storeReceipt) {
          await addStoreReceiptToBill(existingBill.id, storeReceipt);
        }
        toast({
          title: 'Bill Dossier Updated',
          description: 'Supporting documents & inventory records added to existing bill.',
        });
      } else {
        // Create new central bill record attached to expense
        await attachBillToExpense({
          expenseId: expense.id,
          billNumber,
          billDate,
          vendorName,
          totalAmount: Number(totalAmount || expense.amount),
          url: invoiceUrl,
          fileType: invoiceType,
          fileName: invoiceName,
          storeReceipt,
          supportingDocuments: docsPayload,
        });
        toast({
          title: 'Bill Dossier Created',
          description: 'Supplier invoice and supporting records attached to expense.',
        });
      }

      setOpen(false);
      onSuccess?.();
    } catch (err: unknown) {
      console.error(err);
      toast({
        variant: 'destructive',
        title: 'Upload Failed',
        description: (err instanceof Error ? err.message : String(err)) || 'Could not save bill dossier.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger || (
          <Button variant="outline" size="sm" className="rounded-xl text-xs font-bold gap-1.5 border-orange-200 text-orange-700 hover:bg-orange-50">
            <Paperclip className="h-3.5 w-3.5" />
            {existingBill ? 'Bill Dossier & Files' : 'Upload Bill & GRN'}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto rounded-3xl p-6 sm:p-8">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-orange-100 text-orange-600">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle className="text-xl font-black">
                Purchase Bill &amp; Supporting Documents Dossier
              </DialogTitle>
              <DialogDescription className="text-xs font-medium">
                Link supplier invoices, delivery challans, and store receipts to Expense #{expense.id.slice(0, 8)}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <Tabs defaultValue="invoice" className="space-y-6 pt-2">
          <TabsList className="grid grid-cols-3 bg-muted/60 p-1 rounded-2xl">
            <TabsTrigger value="invoice" className="rounded-xl font-bold text-xs gap-1.5">
              <FileText className="h-3.5 w-3.5" /> 1. Supplier Bill
            </TabsTrigger>
            <TabsTrigger value="store_grn" className="rounded-xl font-bold text-xs gap-1.5">
              <PackageCheck className="h-3.5 w-3.5" /> 2. Store Receipt (GRN)
            </TabsTrigger>
            <TabsTrigger value="documents" className="rounded-xl font-bold text-xs gap-1.5">
              <Paperclip className="h-3.5 w-3.5" /> 3. Supporting Vault
            </TabsTrigger>
          </TabsList>

          {/* TAB 1: SUPPLIER INVOICE */}
          <TabsContent value="invoice" className="space-y-4 m-0">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-black uppercase text-muted-foreground">Supplier / Vendor Name</Label>
                <Input
                  value={vendorName}
                  onChange={(e) => setVendorName(e.target.value)}
                  placeholder="e.g. M/S Khalsa Book Depot"
                  className="rounded-xl"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-black uppercase text-muted-foreground">Bill / Invoice Number</Label>
                <Input
                  value={billNumber}
                  onChange={(e) => setBillNumber(e.target.value)}
                  placeholder="e.g. INV-2026-904"
                  className="rounded-xl font-mono font-bold"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-black uppercase text-muted-foreground">Bill Date</Label>
                <Input
                  type="date"
                  value={billDate}
                  onChange={(e) => setBillDate(e.target.value)}
                  className="rounded-xl"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-black uppercase text-muted-foreground">Bill Amount (₹)</Label>
                <Input
                  type="number"
                  value={totalAmount}
                  onChange={(e) => setTotalAmount(Number(e.target.value))}
                  className="rounded-xl font-bold font-mono"
                />
              </div>
            </div>

            {/* Invoice File Upload Card */}
            <div className="p-4 rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 text-center space-y-3">
              {primaryInvoiceFile ? (
                <div className="flex items-center justify-between p-3 bg-white dark:bg-slate-800 rounded-xl shadow-sm border">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                    <div className="text-left">
                      <p className="text-xs font-bold text-slate-800 dark:text-slate-100">{primaryInvoiceFile.fileName}</p>
                      <p className="text-[10px] text-muted-foreground uppercase">{primaryInvoiceFile.fileType}</p>
                    </div>
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => setPrimaryInvoiceFile(null)} className="h-8 text-destructive hover:bg-destructive/10">
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ) : existingBill?.url ? (
                <div className="flex items-center justify-between p-3 bg-white dark:bg-slate-800 rounded-xl shadow-sm border">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                    <div className="text-left">
                      <p className="text-xs font-bold text-slate-800 dark:text-slate-100">Existing Uploaded Invoice</p>
                      <a href={existingBill.url} target="_blank" rel="noreferrer" className="text-[10px] text-primary hover:underline">
                        View Attached Bill File
                      </a>
                    </div>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => invoiceFileInputRef.current?.click()} className="text-xs">
                    Replace
                  </Button>
                </div>
              ) : (
                <>
                  <Upload className="h-8 w-8 text-muted-foreground mx-auto opacity-50" />
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-300">Upload Original Supplier Bill / Invoice</p>
                  <p className="text-[10px] text-muted-foreground">Supported formats: JPG, PNG, or PDF. A multi-page PDF can contain the full invoice.</p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => invoiceFileInputRef.current?.click()}
                    className="rounded-xl font-bold text-xs gap-1"
                  >
                    <Upload className="h-3.5 w-3.5" /> Choose Invoice File
                  </Button>
                </>
              )}
              <input
                ref={invoiceFileInputRef}
                type="file"
                accept="image/jpeg,image/png,application/pdf"
                className="hidden"
                onChange={handleInvoiceUpload}
              />
            </div>
          </TabsContent>

          {/* TAB 2: STORE RECEIPT / GRN */}
          <TabsContent value="store_grn" className="space-y-4 m-0">
            <div className="flex items-center justify-between p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200">
              <div>
                <p className="text-xs font-black text-amber-900 dark:text-amber-200">Attach Store Receipt / Goods Received Note (GRN)</p>
                <p className="text-[10px] text-amber-700 dark:text-amber-400">Record verification of items received by storekeeper</p>
              </div>
              <Button
                type="button"
                size="sm"
                variant={enableStoreReceipt ? 'default' : 'outline'}
                onClick={() => setEnableStoreReceipt(!enableStoreReceipt)}
                className="rounded-xl text-xs font-bold"
              >
                {enableStoreReceipt ? 'Receipt Enabled' : 'Enable Receipt'}
              </Button>
            </div>

            {enableStoreReceipt && (
              <div className="space-y-4 pt-2">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">GRN / Slip #</Label>
                    <Input value={grnNumber} onChange={(e) => setGrnNumber(e.target.value)} className="rounded-xl h-9 text-xs" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">Stock Register Folio</Label>
                    <Input value={stockFolio} onChange={(e) => setStockFolio(e.target.value)} placeholder="e.g. Page 42" className="rounded-xl h-9 text-xs" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">Store Location</Label>
                    <Input value={storeLocation} onChange={(e) => setStoreLocation(e.target.value)} className="rounded-xl h-9 text-xs" />
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-black uppercase text-muted-foreground">Received Items Breakdown</Label>
                    <Button type="button" variant="ghost" size="sm" onClick={handleAddItem} className="h-7 text-xs font-bold gap-1 text-primary">
                      <Plus className="h-3.5 w-3.5" /> Add Item
                    </Button>
                  </div>
                  {receiptItems.map((item, index) => (
                    <div key={index} className="grid grid-cols-12 gap-2 items-center bg-slate-50 dark:bg-slate-900 p-2 rounded-xl border">
                      <Input
                        placeholder="Item Description"
                        value={item.name}
                        onChange={(e) => {
                          const val = e.target.value;
                          setReceiptItems(prev => prev.map((it, i) => i === index ? { ...it, name: val } : it));
                        }}
                        className="col-span-5 h-8 text-xs rounded-lg"
                      />
                      <Input
                        type="number"
                        placeholder="Qty"
                        value={item.receivedQuantity}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setReceiptItems(prev => prev.map((it, i) => i === index ? { ...it, receivedQuantity: val } : it));
                        }}
                        className="col-span-2 h-8 text-xs rounded-lg font-mono font-bold"
                      />
                      <Input
                        placeholder="Unit"
                        value={item.unit}
                        onChange={(e) => {
                          const val = e.target.value;
                          setReceiptItems(prev => prev.map((it, i) => i === index ? { ...it, unit: val } : it));
                        }}
                        className="col-span-2 h-8 text-xs rounded-lg"
                      />
                      <Input
                        type="number"
                        placeholder="Rate"
                        value={item.rate}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setReceiptItems(prev => prev.map((it, i) => i === index ? { ...it, rate: val } : it));
                        }}
                        className="col-span-2 h-8 text-xs rounded-lg font-mono"
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => handleRemoveItem(index)}
                        disabled={receiptItems.length === 1}
                        className="col-span-1 h-8 w-8 text-destructive"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ))}
                </div>

                <div className="space-y-1">
                  <Label className="text-[10px] font-black uppercase text-muted-foreground">Store Condition / Inspection Notes</Label>
                  <Textarea
                    value={receiptNotes}
                    onChange={(e) => setReceiptNotes(e.target.value)}
                    rows={2}
                    className="rounded-xl text-xs"
                  />
                </div>
              </div>
            )}
          </TabsContent>

          {/* TAB 3: SUPPORTING VAULT (CHALLANS, QUOTATIONS, PO) */}
          <TabsContent value="documents" className="space-y-4 m-0">
            <div className="p-3 bg-muted/40 rounded-2xl flex flex-wrap gap-3 items-center justify-between">
              <div className="flex items-center gap-2">
                <Select value={selectedDocType} onValueChange={(val: any) => setSelectedDocType(val)}>
                  <SelectTrigger className="w-48 h-9 text-xs rounded-xl">
                    <SelectValue placeholder="Document Type" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl">
                    <SelectItem value="delivery_challan">Delivery Challan</SelectItem>
                    <SelectItem value="purchase_order">Sanction / PO Slip</SelectItem>
                    <SelectItem value="quotation">Supplier Quotation</SelectItem>
                    <SelectItem value="inspection_note">Inspection Note</SelectItem>
                    <SelectItem value="other">Other Supporting File</SelectItem>
                  </SelectContent>
                </Select>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => supportDocFileInputRef.current?.click()}
                  className="rounded-xl h-9 text-xs font-bold gap-1"
                >
                  <Plus className="h-3.5 w-3.5" /> Attach Pages / Files
                </Button>
              </div>
              <input
                ref={supportDocFileInputRef}
                type="file"
                accept="image/jpeg,image/png,application/pdf"
                multiple
                className="hidden"
                onChange={handleSupportingDocUpload}
              />
            </div>

            {/* List of Attached Supporting Documents */}
            <div className="space-y-2">
              {supportingDocs.length === 0 && (!existingBill?.supportingDocuments || existingBill.supportingDocuments.length === 0) ? (
                <div className="p-6 text-center text-xs text-muted-foreground border rounded-2xl">
                  No additional supporting documents attached. Add Delivery Challans, Quotations, or Approval Slips here.
                </div>
              ) : (
                <div className="space-y-2">
                  {/* Previously uploaded supporting docs */}
                  {existingBill?.supportingDocuments?.map((doc: any, i: number) => (
                    <div key={`existing-${i}`} className="flex items-center justify-between p-2.5 bg-slate-50 dark:bg-slate-800 rounded-xl border text-xs">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="text-[10px] uppercase font-bold">{doc.type}</Badge>
                        <span className="font-semibold">{doc.fileName || doc.label}</span>
                      </div>
                      <a href={doc.url} target="_blank" rel="noreferrer" className="text-primary hover:underline font-bold text-xs">
                        View
                      </a>
                    </div>
                  ))}

                  {/* New pending docs */}
                  {supportingDocs.map((doc, idx) => (
                    <div key={`new-${idx}`} className="flex items-center justify-between p-2.5 bg-emerald-50 dark:bg-emerald-950/30 rounded-xl border border-emerald-200 text-xs">
                      <div className="flex items-center gap-2">
                        <Badge className="bg-emerald-600 text-white text-[10px] uppercase">{doc.type.replace('_', ' ')}</Badge>
                        <span className="font-semibold">{doc.fileName}</span>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => setSupportingDocs(prev => prev.filter((_, i) => i !== idx))}
                        className="h-7 w-7 text-destructive"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </TabsContent>
        </Tabs>

        <DialogFooter className="pt-4 border-t flex flex-col sm:flex-row gap-2">
          <Button variant="ghost" onClick={() => setOpen(false)} disabled={isSubmitting} className="rounded-xl">
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={isSubmitting} className="rounded-xl font-bold bg-orange-600 hover:bg-orange-700 text-white gap-2">
            {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
            Save &amp; Consolidate Dossier
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

