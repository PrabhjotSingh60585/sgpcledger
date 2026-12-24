'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
import { useForm, useFieldArray, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  FormDescription,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Upload,
  ScanLine,
  CheckCircle,
  FileCheck,
  Loader2,
  X,
  Building2,
  Calendar,
  Receipt,
  KeyRound,
  AlertTriangle,
} from 'lucide-react';
import Image from 'next/image';
import type { PurchaseOrder } from '@/lib/types';
import { formatSecurityKey, validateSecurityKeyMatch } from '@/lib/purchase-security-key';
import {
  buildDocumentFingerprint,
  evaluateDocumentGate,
  type FieldConfidence,
} from '@/lib/nextgen/document-gate';
import { inrMinimumPaiseFormatter as currencyFormatterShort } from '@/lib/indian-number-formatters';

export interface OcrBillFormExtract {
  vendorName: string | null;
  gstin: string | null;
  billNumber: string | null;
  billDate: string | null;
  taxableValue: number | null;
  currency: string;
  gstPercent: number | null;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  cessAmount: number;
  totalAmount: number | null;
  tdsApplicable: boolean;
  tdsSection: string | null;
  tdsRate: number | null;
  tdsAmount: number | null;
  suggestedBudgetHead: string | null;
  rawNumbers: string[];
  systemNote: string | null;
  fieldConfidence?: Record<string, FieldConfidence>;
  documentFingerprint?: string;
}

const TDS_SECTIONS = [
  { code: '194C', label: '194C - Contractors / Works Contracts', defaultRate: 2 },
  { code: '194J', label: '194J - Fees for Professional / Technical Services', defaultRate: 10 },
  { code: '194I', label: '194I - Rent of Land / Building / Furniture', defaultRate: 10 },
  { code: '194Q', label: '194Q - Purchase of Goods exceeding ₹50 Lakhs', defaultRate: 0.1 },
  { code: '194H', label: '194H - Commission or Brokerage', defaultRate: 5 },
];


export interface OcrFieldConfidence {
  vendorName: 'high' | 'medium' | 'low';
  gstin: 'high' | 'medium' | 'low';
  billNumber: 'high' | 'medium' | 'low';
  billDate: 'high' | 'medium' | 'low';
  taxableValue: 'high' | 'medium' | 'low';
  gstPercent: 'high' | 'medium' | 'low';
  cgstAmount: 'high' | 'medium' | 'low';
  sgstAmount: 'high' | 'medium' | 'low';
  igstAmount: 'high' | 'medium' | 'low';
  cessAmount: 'high' | 'medium' | 'low';
  totalAmount: 'high' | 'medium' | 'low';
  tdsSection: 'high' | 'medium' | 'low';
  tdsRate: 'high' | 'medium' | 'low';
  tdsAmount: 'high' | 'medium' | 'low';
  suggestedBudgetHead: 'high' | 'medium' | 'low';
}

type OcrFormValues = {
  vendorName: string;
  gstin: string;
  billNumber: string;
  purchaseDate: string;
  taxableValue: string;
  gstPercent: string;
  cgstAmount: string;
  sgstAmount: string;
  igstAmount: string;
  cessAmount: string;
  totalAmount: string;
  tdsSection: string;
  tdsRate: string;
  tdsAmount: string;
  tdsApplicable: boolean;
  taxExemptionReason: string;
  budgetHeadId: string;
  notes: string;
  enteredSecurityKey: string;
};

const ocrFormSchema = z.object({
  vendorName: z.string().min(1, 'Vendor name is required.'),
  gstin: z.string().optional(),
  billNumber: z.string().min(1, 'Bill number is required.'),
  purchaseDate: z.string().min(1, 'Bill date is required.'),
  taxableValue: z.coerce.number().min(0.01, 'Taxable value is required.'),
  gstPercent: z.coerce.number().min(0).max(100).default(0),
  cgstAmount: z.coerce.number().min(0).default(0),
  sgstAmount: z.coerce.number().min(0).default(0),
  igstAmount: z.coerce.number().min(0).default(0),
  cessAmount: z.coerce.number().min(0).default(0),
  totalAmount: z.coerce.number().min(0.01, 'Total amount is required.'),
  tdsSection: z.string().optional(),
  tdsRate: z.coerce.number().min(0).max(100).default(0),
  tdsAmount: z.coerce.number().min(0).default(0),
  tdsApplicable: z.boolean().default(false),
  taxExemptionReason: z.string().optional(),
  budgetHeadId: z.string().min(1, 'Please select a budget head.'),
  notes: z.string().min(1, 'Review notes are required.'),
  enteredSecurityKey: z.string().min(8, '8-digit security key is required.'),
});

interface OcrBillFormDialogProps {
  po: PurchaseOrder;
  trigger?: React.ReactNode;
}

interface ExtractState {
  status: 'idle' | 'uploading' | 'reading' | 'done' | 'failed';
  result: OcrBillFormExtract | null;
  previewUrl: string | null;
  error: string | null;
}

function confidenceLabel(c: 'high' | 'medium' | 'low'): string {
  return c === 'high' ? 'High' : c === 'medium' ? 'Medium' : 'Low';
}

function confidenceBadgeVariant(c: 'high' | 'medium' | 'low'): 'default' | 'secondary' | 'outline' {
  return c === 'high' ? 'default' : c === 'medium' ? 'secondary' : 'outline';
}

export function OcrBillFormDialog({ po, trigger }: OcrBillFormDialogProps) {
  const { parties, purchaseOrders = [], updatePurchaseOrder, currentUser, currentUserProfile, fiscalBudgets = [], addParty } = useData();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [extract, setExtract] = React.useState<ExtractState>({ status: 'idle', result: null, previewUrl: null, error: null });
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [isCreatingVendor, setIsCreatingVendor] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  // Existing registered vendors (strictly type Vendor, distinct from Budget Heads)
  const vendorParty = React.useMemo(() => {
    return (parties || []).find(p => p.id === po.purchaseDetails?.vendorId && (p.type === 'Vendor' || !p.type));
  }, [parties, po.purchaseDetails?.vendorId]);

  // Approved Budget Heads strictly distinguished from Vendors
  const approvedBudgetHeads = React.useMemo(() => {
    const heads = (parties || []).filter(p => p.type === 'Budget Head' || p.type === 'Grant');
    return heads.map(h => {
      const budget = (fiscalBudgets || []).find(fb => fb.budgetHeadId === h.id || fb.budgetHeadName?.toLowerCase() === h.name.toLowerCase());
      return {
        ...h,
        allocatedAmount: budget?.allocatedAmount || 0,
        fiscalYear: budget?.fiscalYear || '',
        budgetStatus: budget?.status || 'Approved',
      };
    });
  }, [parties, fiscalBudgets]);

  const defaultDate = po.purchaseDetails?.purchaseDate
    ? po.purchaseDetails.purchaseDate.split('T')[0]
    : new Date().toISOString().split('T')[0];

  const form = useForm<OcrFormValues>({
    resolver: zodResolver(ocrFormSchema) as unknown as Resolver<OcrFormValues>,
    defaultValues: {
      vendorName: vendorParty?.name || po.purchaseDetails?.vendorId || '',
      gstin: po.purchaseDetails?.gstin || vendorParty?.gstin || '',
      billNumber: po.purchaseDetails?.billNumber || '',
      purchaseDate: defaultDate,
      taxableValue: String(po.purchaseDetails?.taxableValue || po.items?.reduce((s, it) => s + (Number(it.estimatedAmount) || 0), 0) || 0),
      gstPercent: String(0),
      cgstAmount: String(0),
      sgstAmount: String(0),
      igstAmount: String(0),
      cessAmount: String(0),
      totalAmount: String(po.purchaseDetails?.totalBillAmount || po.items?.reduce((s, it) => s + (Number(it.estimatedAmount) || 0), 0) || 0),
      tdsSection: po.purchaseDetails?.tdsSection || '194C',
      tdsRate: String(po.purchaseDetails?.tdsRate || 0),
      tdsAmount: String(po.purchaseDetails?.tdsAmount || 0),
      tdsApplicable: po.purchaseDetails?.tdsApplicable || false,
      taxExemptionReason: po.purchaseDetails?.taxExemptionReason || '',
      budgetHeadId: po.budgetHeadId || '',
      notes: '',
      enteredSecurityKey: '',
    },
  });

  const watched = form.watch();
  const taxableValue = Number(watched.taxableValue) || 0;
  const gstPercent = Number(watched.gstPercent) || 0;
  const cgst = Number(watched.cgstAmount) || 0;
  const sgst = Number(watched.sgstAmount) || 0;
  const igst = Number(watched.igstAmount) || 0;
  const cess = Number(watched.cessAmount) || 0;
  const totalAmount = Number(watched.totalAmount) || 0;
  const tdsApplicable = watched.tdsApplicable;
  const tdsSection = watched.tdsSection;
  const tdsRate = Number(watched.tdsRate) || 0;
  const tdsAmount = Number(watched.tdsAmount) || 0;

  const totalTax = cgst + sgst + igst + cess;
  const grossBillTotal = taxableValue + totalTax;
  const netPayable = Math.max(0, grossBillTotal - tdsAmount);

  const runOcr = async (file: File) => {
    if (!currentUser) throw new Error('Please sign in again before reading the bill form.');
    setExtract(prev => ({ ...prev, status: 'uploading', error: null }));
    try {
      const token = await currentUser.getIdToken();
      setExtract(prev => ({ ...prev, status: 'reading', error: null }));
      const formData = new FormData();
      formData.append('image', file);
      const response = await fetch('/api/bill-ocr/extract', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Bill form reading failed.');
      const preview = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Could not read file.'));
        reader.onerror = () => reject(new Error('Could not read file.'));
        reader.readAsDataURL(file);
      });
      setExtract({
        status: 'done',
        result: data as OcrBillFormExtract,
        previewUrl: preview,
        error: null,
      });
      if (data.systemNote) {
        toast({ variant: 'destructive', title: 'Reading completed with warnings', description: data.systemNote });
      } else {
        toast({ title: 'Bill form read', description: 'Review the extracted fields before saving.' });
      }
    } catch (error: unknown) {
      setExtract(prev => ({ ...prev, status: 'failed', error: (error instanceof Error ? error.message : String(error)) || 'Could not read the bill form.' }));
      toast({ variant: 'destructive', title: 'OCR failed', description: (error instanceof Error ? error.message : String(error)) || 'Could not read the bill form.' });
    }
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files || files.length === 0) return;
    void runOcr(files[0]);
    if (event.target) event.target.value = '';
  };

  const handlePrinterScan = async (): Promise<void> => {
    const scanDocument = (window as any).sgpcApi?.scanDocument;
    if (typeof scanDocument !== 'function') {
      toast({ variant: 'destructive', title: 'Desktop Scanner Required', description: 'Use the Windows SGPC Ledger desktop app to scan from a connected printer/scanner.' });
      return;
    }
    setExtract(prev => ({ ...prev, status: 'uploading', error: null }));
    try {
      const result = await scanDocument();
      if (!result?.success || !result.dataUrl) throw new Error(result?.error || 'Scanner did not return a document.');
      const file = result.file as File || await (await fetch(result.dataUrl)).blob();
      const token = await currentUser?.getIdToken();
      if (!token) throw new Error('Please sign in again before scanning a bill form.');
      setExtract(prev => ({ ...prev, status: 'reading', error: null }));
      const formData = new FormData();
      formData.append('image', file, 'bill-form.jpg');
      const response = await fetch('/api/bill-ocr/extract', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Bill form reading failed.');
      setExtract({
        status: 'done',
        result: data as OcrBillFormExtract,
        previewUrl: result.dataUrl,
        error: null,
      });
      if (data.systemNote) {
        toast({ variant: 'destructive', title: 'Reading completed with warnings', description: data.systemNote });
      } else {
        toast({ title: 'Bill form read', description: 'Review the extracted fields before saving.' });
      }
    } catch (error: unknown) {
      setExtract(prev => ({ ...prev, status: 'failed', error: (error instanceof Error ? error.message : String(error)) || 'Could not scan the bill form.' }));
      toast({ variant: 'destructive', title: 'Scan failed', description: (error instanceof Error ? error.message : String(error)) || 'Could not scan the bill form.' });
    }
  };

  const applyExtract = (result: OcrBillFormExtract) => {
    const date = result.billDate || defaultDate;
    const gstPercentValue = result.gstPercent || 0;
    const cgstDerived = result.cgstAmount || (gstPercentValue > 0 && result.taxableValue ? Math.round((result.taxableValue * gstPercentValue) / 100 / 2 * 100) / 100 : 0);
    const sgstDerived = result.sgstAmount || (gstPercentValue > 0 && result.taxableValue ? Math.round((result.taxableValue * gstPercentValue) / 100 / 2 * 100) / 100 : 0);
    const igstDerived = result.igstAmount || 0;
    const totalDerived = result.totalAmount || (result.taxableValue ? result.taxableValue + cgstDerived + sgstDerived + igstDerived + result.cessAmount : 0);

    // Auto-match budget head from approved fiscal budgets / budget heads
    let matchedBudgetHeadId = form.getValues('budgetHeadId');
    if (result.suggestedBudgetHead) {
      const normalise = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, '');
      const normSuggested = normalise(result.suggestedBudgetHead);
      const foundHead = approvedBudgetHeads.find(bh =>
        normalise(bh.name).includes(normSuggested) || normSuggested.includes(normalise(bh.name))
      );
      if (foundHead) {
        matchedBudgetHeadId = foundHead.id;
      }
    }

    form.reset({
      vendorName: result.vendorName || form.getValues('vendorName'),
      gstin: result.gstin || form.getValues('gstin'),
      billNumber: result.billNumber || form.getValues('billNumber'),
      purchaseDate: date,
      taxableValue: String(result.taxableValue || form.getValues('taxableValue')),
      gstPercent: String(gstPercentValue),
      cgstAmount: String(cgstDerived),
      sgstAmount: String(sgstDerived),
      igstAmount: String(igstDerived),
      cessAmount: String(result.cessAmount || 0),
      totalAmount: String(totalDerived),
      tdsSection: result.tdsSection || form.getValues('tdsSection'),
      tdsRate: String(result.tdsRate || form.getValues('tdsRate')),
      tdsAmount: String(result.tdsAmount ?? form.getValues('tdsAmount')),
      tdsApplicable: result.tdsApplicable,
      taxExemptionReason: form.getValues('taxExemptionReason'),
      budgetHeadId: matchedBudgetHeadId,
      notes: form.getValues('notes'),
      enteredSecurityKey: form.getValues('enteredSecurityKey'),
    });

    if (result.tdsApplicable && result.tdsRate && Number(result.tdsRate) > 0) {
      const calculatedTds = Math.round((Number(result.taxableValue || 0) * Number(result.tdsRate)) / 100);
      form.setValue('tdsAmount', String(calculatedTds));
      form.setValue('tdsRate', String(result.tdsRate));
    } else if (!result.tdsApplicable) {
      form.setValue('tdsAmount', '0');
      form.setValue('tdsRate', '0');
    }
  };

  React.useEffect(() => {
    if (extract.status === 'done' && extract.result) {
      applyExtract(extract.result);
    }
  }, [extract.status, extract.result, form]);

  React.useEffect(() => {
    if (watched.gstPercent && Number(watched.gstPercent) > 0 && Number(watched.taxableValue) > 0 && watched.cgstAmount === '0' && watched.sgstAmount === '0') {
      const half = Math.round((Number(watched.taxableValue) * Number(watched.gstPercent)) / 100 / 2 * 100) / 100;
      form.setValue('cgstAmount', String(half));
      form.setValue('sgstAmount', String(half));
    }
  }, [watched.gstPercent, watched.taxableValue, form]);

  React.useEffect(() => {
    if (tdsApplicable && tdsRate > 0 && taxableValue > 0) {
      const calculatedTds = Math.round((taxableValue * tdsRate) / 100);
      if (Math.abs(calculatedTds - tdsAmount) > 0.01) {
        form.setValue('tdsAmount', String(calculatedTds));
      }
    } else if (!tdsApplicable) {
      form.setValue('tdsAmount', '0');
      form.setValue('tdsRate', '0');
    }
  }, [tdsApplicable, tdsRate, taxableValue, form]);

  async function onSubmit(data: OcrFormValues) {
    const keyValidation = validateSecurityKeyMatch(data.enteredSecurityKey, po.physicalVerificationKey);
    if (!keyValidation.valid) {
      toast({ variant: 'destructive', title: 'Security Key Verification Failed', description: keyValidation.error });
      return;
    }
    if (gate?.status === 'blocked') {
      toast({
        variant: 'destructive',
        title: 'Bill needs attention',
        description: gate.issues.find((issue) => issue.severity === 'block')?.message || 'Fix the blocked fields first.',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      // 1. Check or auto-create Vendor ID in directory if vendor does not exist yet
      let finalVendorId = po.purchaseDetails?.vendorId;
      if (data.vendorName && (!finalVendorId || finalVendorId === 'direct_vendor' || finalVendorId === '')) {
        const existingParty = (parties || []).find(
          p => p.name.trim().toLowerCase() === data.vendorName.trim().toLowerCase() && (p.type === 'Vendor' || !p.type)
        );
        if (existingParty) {
          finalVendorId = existingParty.id;
        } else if (currentUser?.uid) {
          // Auto-create permanent vendor in institutional directory
          setIsCreatingVendor(true);
          finalVendorId = await addParty({
            name: data.vendorName.trim(),
            type: 'Vendor',
            gstin: data.gstin?.trim() || undefined,
            openingBalance: 0,
            status: 'Active',
          } as any, currentUser.uid);
          toast({
            title: '✨ Vendor Registered',
            description: `Auto-created vendor "${data.vendorName}" in the institutional Vendor Directory.`,
          });
        }
      }

      const branchTaxRecord = {
        vendorId: finalVendorId || 'direct_vendor',
        vendorName: data.vendorName,
        billNumber: data.billNumber,
        purchaseDate: new Date(data.purchaseDate).toISOString(),
        taxableValue: Number(data.taxableValue),
        cgst: Number(data.cgstAmount),
        sgst: Number(data.sgstAmount),
        igst: Number(data.igstAmount),
        cess: Number(data.cessAmount),
        totalTax,
        tdsApplicable: !!data.tdsApplicable,
        tdsSection: data.tdsSection,
        tdsRate: Number(data.tdsRate),
        tdsAmount: Number(data.tdsAmount),
        netPayableAmount: netPayable,
        taxExemptionReason: data.taxExemptionReason,
        verifiedSecurityKey: keyValidation.cleanedKey,
        documentFingerprint: gate?.fingerprint || extract.result?.documentFingerprint || '',
        enteredAt: new Date().toISOString(),
        enteredBy: currentUser?.uid || '',
        enteredByName: currentUserProfile?.name || currentUser?.email || 'Branch Accountant',
      };

      await updatePurchaseOrder(po.id, po.branchId, {
        status: 'With Store',
        budgetHeadId: data.budgetHeadId || po.budgetHeadId,
        branchTaxDetails: branchTaxRecord,
        purchaseDetails: {
          ...(po.purchaseDetails || { items: [] }),
          vendorId: finalVendorId || 'direct_vendor',
          billNumber: data.billNumber,
          purchaseDate: new Date(data.purchaseDate).toISOString(),
          gstin: data.gstin,
          taxableValue: Number(data.taxableValue),
          cgst: Number(data.cgstAmount),
          sgst: Number(data.sgstAmount),
          igst: Number(data.igstAmount),
          cess: Number(data.cessAmount),
          tdsApplicable: !!data.tdsApplicable,
          tdsSection: data.tdsSection,
          tdsRate: Number(data.tdsRate),
          tdsAmount: Number(data.tdsAmount),
          totalBillAmount: grossBillTotal,
          taxExemptionReason: data.taxExemptionReason,
        },
      });

      toast({
        title: 'Bill Form OCR Saved',
        description: `Vendor: ${data.vendorName} | GST: ${gstPercent}% | Gross: ${currencyFormatterShort.format(grossBillTotal)} | TDS: ${currencyFormatterShort.format(tdsAmount)} | Net: ${currencyFormatterShort.format(netPayable)}. Forwarded to Store Keeper.`,
      });
      setOpen(false);
      setExtract({ status: 'idle', result: null, previewUrl: null, error: null });
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Save Failed', description: (e instanceof Error ? e.message : String(e)) || 'Could not save bill form details.' });
    } finally {
      setIsSubmitting(false);
    }
  }

  const confidence: OcrFieldConfidence = React.useMemo(() => {
    const served = extract.result?.fieldConfidence;
    const pick = (field: keyof OcrFieldConfidence, fallback: FieldConfidence): FieldConfidence =>
      served?.[field] || fallback;
    return {
      vendorName: pick('vendorName', 'medium'),
      gstin: pick('gstin', 'medium'),
      billNumber: pick('billNumber', 'medium'),
      billDate: pick('billDate', 'medium'),
      taxableValue: pick('taxableValue', extract.result?.taxableValue != null ? 'high' : 'low'),
      gstPercent: pick('gstPercent', extract.result?.gstPercent != null ? 'medium' : 'low'),
      cgstAmount: pick('cgstAmount', 'medium'),
      sgstAmount: pick('sgstAmount', 'medium'),
      igstAmount: pick('igstAmount', 'medium'),
      cessAmount: pick('cessAmount', 'low'),
      totalAmount: pick('totalAmount', extract.result?.totalAmount != null ? 'high' : 'low'),
      tdsSection: pick('tdsSection', 'low'),
      tdsRate: pick('tdsRate', 'low'),
      tdsAmount: pick('tdsAmount', 'low'),
      suggestedBudgetHead: pick('suggestedBudgetHead', 'low'),
    };
  }, [extract.result]);

  const existingBillFingerprints = React.useMemo(
    () =>
      (purchaseOrders || [])
        .filter((other) => other.id !== po.id && other.purchaseDetails?.billNumber)
        .map((other) =>
          buildDocumentFingerprint({
            billNumber: other.purchaseDetails?.billNumber,
            billDate: other.purchaseDetails?.purchaseDate,
            totalAmount: other.purchaseDetails?.totalBillAmount ?? null,
          })
        ),
    [purchaseOrders, po.id]
  );

  const gate = React.useMemo(() => {
    if (!extract.result) return null;
    return evaluateDocumentGate(
      { ...extract.result, confidence: { ...confidence } },
      { existingFingerprints: existingBillFingerprints }
    );
  }, [extract.result, confidence, existingBillFingerprints]);

  const expectedKey = formatSecurityKey(po.physicalVerificationKey);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger || (
          <Button size="sm" className="bg-emerald-700 hover:bg-emerald-800 text-white font-black text-xs rounded-xl gap-1.5 shadow-sm">
            <ScanLine className="h-3.5 w-3.5" />
            <span>Read Bill Form (OCR)</span>
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto rounded-[2rem] border-none shadow-2xl p-0 text-slate-900">
        <DialogHeader className="p-6 bg-gradient-to-r from-emerald-900 via-emerald-800 to-slate-900 text-white rounded-t-[2rem]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="h-10 w-10 rounded-xl bg-white/10 flex items-center justify-center border border-white/20">
                <ScanLine className="h-5 w-5 text-emerald-300" />
              </div>
              <div>
                <DialogTitle className="text-xl font-black text-white">Bill Form OCR &amp; Tax Entry</DialogTitle>
                <DialogDescription className="text-xs text-emerald-200">
                  Read vendor, GST, TDS and totals from the scanned bill form, then select the budget head and save.
                </DialogDescription>
              </div>
            </div>
            <div className="text-right">
              <span className="text-[10px] font-black uppercase tracking-wider text-amber-300">Security Key</span>
              <p className="font-mono font-black text-sm text-white">{expectedKey}</p>
            </div>
          </div>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="p-6 space-y-5">

            {/* Source image */}
            <div className="border border-slate-200 p-4 rounded-2xl bg-slate-50/80 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black uppercase text-slate-800">Source Bill Form Image</span>
                {extract.previewUrl && (
                  <Badge variant="secondary" className="gap-1.5 text-[10px]">
                    <FileCheck className="h-3 w-3" /> Read
                  </Badge>
                )}
              </div>

              {extract.previewUrl ? (
                <div className="relative w-full aspect-video rounded-xl overflow-hidden border border-slate-200 bg-black">
                  <Image src={extract.previewUrl} alt="Bill form" fill className="object-contain" />
                </div>
              ) : (
                <div className="flex items-center justify-center h-28 border-2 border-dashed border-slate-300 rounded-xl bg-white/50 text-slate-500 text-xs font-bold">
                  No image read yet
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-9 rounded-xl font-bold bg-white gap-1.5"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={extract.status === 'reading'}
                >
                  {extract.status === 'reading' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                  Upload Image
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-9 rounded-xl font-bold bg-white gap-1.5"
                  onClick={handlePrinterScan}
                  disabled={extract.status === 'reading'}
                >
                  {extract.status === 'reading' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ScanLine className="h-3.5 w-3.5" />}
                  Scan from Printer
                </Button>
                {extract.status !== 'idle' && extract.status !== 'done' && (
                  <Badge variant="outline" className="gap-1.5 text-[10px]">
                    <Loader2 className="h-3 w-3 animate-spin" /> {extract.status === 'reading' ? 'Reading bill form…' : extract.status === 'uploading' ? 'Preparing image…' : 'Failed'}
                  </Badge>
                )}
                {extract.error && (
                  <p className="text-xs text-destructive font-bold ml-1">{extract.error}</p>
                )}
              </div>
            </div>

            {extract.status === 'done' && extract.result ? (
              <div className="bg-indigo-50/60 border border-indigo-200 p-4 rounded-2xl space-y-3">
                <div className="flex items-center gap-2 text-xs font-black uppercase text-indigo-900">
                  <CheckCircle className="h-4 w-4 text-indigo-600" /> Extracted Fields
                </div>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="flex justify-between bg-white rounded-xl px-3 py-2 border border-slate-100">
                    <span className="text-slate-500 font-medium">Vendor</span>
                    <span className="font-bold text-slate-900 truncate max-w-[140px]">{extract.result.vendorName || <span className="text-slate-400 italic">—</span>}</span>
                  </div>
                  <div className="flex justify-between bg-white rounded-xl px-3 py-2 border border-slate-100">
                    <span className="text-slate-500 font-medium">GSTIN</span>
                    <span className="font-mono font-bold text-slate-900 truncate max-w-[120px]">{extract.result.gstin || <span className="text-slate-400 italic">—</span>}</span>
                  </div>
                  <div className="flex justify-between bg-white rounded-xl px-3 py-2 border border-slate-100">
                    <span className="text-slate-500 font-medium">Bill No.</span>
                    <span className="font-bold text-slate-900 truncate max-w-[120px]">{extract.result.billNumber || <span className="text-slate-400 italic">—</span>}</span>
                  </div>
                  <div className="flex justify-between bg-white rounded-xl px-3 py-2 border border-slate-100">
                    <span className="text-slate-500 font-medium">Bill Date</span>
                    <span className="font-bold text-slate-900">{extract.result.billDate || <span className="text-slate-400 italic">—</span>}</span>
                  </div>
                </div>
                {extract.result.suggestedBudgetHead && (
                  <div className="flex items-center gap-2 text-xs text-indigo-900 bg-white rounded-xl px-3 py-2 border border-indigo-100">
                    <Badge variant="outline" className="text-[9px] border-indigo-300 text-indigo-800">Suggested</Badge>
                    <span className="font-bold">Budget head: {extract.result.suggestedBudgetHead}</span>
                  </div>
                )}
              </div>
            ) : null}

            {/* Vendor & Invoice Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField control={form.control} name="vendorName" render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs font-black uppercase text-slate-700 flex items-center gap-1.5">
                    <Building2 className="h-3 w-3 text-slate-500" /> Vendor / Firm Name*
                  </FormLabel>
                  <FormControl>
                    <Input {...field} className="h-10 rounded-xl border-slate-200 font-bold text-xs" readOnly={extract.status === 'done' && extract.result?.vendorName != null} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />

              <FormField control={form.control} name="gstin" render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs font-black uppercase text-slate-700">Vendor GSTIN</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g. 03AAAAA0000A1Z5" {...field} className="h-10 rounded-xl border-slate-200 font-bold text-xs" readOnly={extract.status === 'done' && extract.result?.gstin != null} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField control={form.control} name="billNumber" render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs font-black uppercase text-slate-700 flex items-center gap-1.5">
                    <Receipt className="h-3 w-3 text-slate-500" /> Invoice / Bill No.*
                  </FormLabel>
                  <FormControl>
                    <Input {...field} className="h-10 rounded-xl border-slate-200 font-bold text-xs" readOnly={extract.status === 'done' && extract.result?.billNumber != null} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />

              <FormField control={form.control} name="purchaseDate" render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs font-black uppercase text-slate-700 flex items-center gap-1.5">
                    <Calendar className="h-3 w-3 text-slate-500" /> Invoice Date*
                  </FormLabel>
                  <FormControl>
                    <Input type="date" {...field} className="h-10 rounded-xl border-slate-200 font-bold text-xs" readOnly={extract.status === 'done' && extract.result?.billDate != null} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />
            </div>

            {/* Review gate: duplicate, missing or unsure fields */}
            {gate && gate.status !== 'ready' && (
              <div
                className={`rounded-2xl border p-3 text-[11px] ${
                  gate.status === 'blocked'
                    ? 'border-rose-200 bg-rose-50 text-rose-900'
                    : 'border-amber-200 bg-amber-50 text-amber-900'
                }`}
              >
                <div className="mb-1 flex items-center gap-1.5 font-bold">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  {gate.status === 'blocked' ? 'This bill cannot be saved yet' : 'Check these before saving'}
                </div>
                <ul className="space-y-0.5">
                  {gate.issues.map((issue) => (
                    <li key={`${issue.code}-${issue.field || ''}`}>• {issue.message}</li>
                  ))}
                </ul>
                <div className="mt-1 font-mono text-[10px] opacity-70">scan {gate.fingerprint}</div>
              </div>
            )}

            {/* Auto-read confidence strip */}
            {extract.status === 'done' && extract.result && (
              <div className="grid grid-cols-2 gap-3 text-[10px]">
                {[
                  { label: 'Vendor', value: confidence.vendorName, field: extract.result.vendorName },
                  { label: 'GSTIN', value: confidence.gstin, field: extract.result.gstin },
                  { label: 'Bill No.', value: confidence.billNumber, field: extract.result.billNumber },
                  { label: 'Bill Date', value: confidence.billDate, field: extract.result.billDate },
                  { label: 'Taxable Value', value: confidence.taxableValue, field: extract.result.taxableValue },
                  { label: 'GST %', value: confidence.gstPercent, field: extract.result.gstPercent },
                  { label: 'CGST', value: confidence.cgstAmount, field: extract.result.cgstAmount },
                  { label: 'SGST', value: confidence.sgstAmount, field: extract.result.sgstAmount },
                  { label: 'IGST', value: confidence.igstAmount, field: extract.result.igstAmount },
                  { label: 'Total Amount', value: confidence.totalAmount, field: extract.result.totalAmount },
                  { label: 'Budget Head', value: confidence.suggestedBudgetHead, field: extract.result.suggestedBudgetHead },
                ].map(({ label, value, field }) => (
                  <div key={label} className="flex justify-between bg-white rounded-xl px-3 py-1.5 border border-slate-100">
                    <span className="text-slate-500 font-medium">{label}</span>
                    <span className="flex items-center gap-1 font-bold">
                      {field ? (
                        <>
                          <span className="truncate max-w-[120px]">{String(field)}</span>
                          <Badge variant={confidenceBadgeVariant(value)} className="text-[8px] h-4 px-1">{confidenceLabel(value)}</Badge>
                        </>
                      ) : (
                        <span className="text-slate-400 italic">not read</span>
                      )}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {/* Base Taxable Value */}
            <FormField control={form.control} name="taxableValue" render={({ field }) => (
              <FormItem className="bg-slate-50 p-4 rounded-2xl border border-slate-200">
                <FormLabel className="text-xs font-black uppercase text-slate-900">
                  Base Taxable Value (Goods / Services Amount without GST)*
                </FormLabel>
                <FormControl>
                  <Input
                    type="number"
                    step="0.01"
                    {...field}
                    className="h-11 rounded-xl bg-white border-slate-300 font-mono font-black text-base text-slate-900"
                    readOnly={extract.status === 'done' && extract.result?.taxableValue != null}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )} />

            {/* GST breakdown */}
            <div className="border border-slate-200 p-4 rounded-2xl bg-white space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <span className="text-xs font-black uppercase text-slate-800">GST Components Breakdown (₹)</span>
                <span className="text-xs font-black text-blue-700 font-mono">
                  Total Tax: {currencyFormatterShort.format(totalTax)}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { name: 'gstPercent' as const, label: 'GST %', step: '1', readOnly: extract.status === 'done' && extract.result?.gstPercent != null },
                  { name: 'cgstAmount' as const, label: 'CGST Amount', step: '0.01', readOnly: extract.status === 'done' && extract.result?.cgstAmount != null },
                  { name: 'sgstAmount' as const, label: 'SGST Amount', step: '0.01', readOnly: extract.status === 'done' && extract.result?.sgstAmount != null },
                  { name: 'igstAmount' as const, label: 'IGST Amount', step: '0.01', readOnly: extract.status === 'done' && extract.result?.igstAmount != null },
                ].map(({ name, label, step, readOnly }) => (
                  <FormField key={name} control={form.control} name={name} render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-[10px] font-black uppercase text-slate-500">{label}</FormLabel>
                      <FormControl>
                        <Input type="number" step={step} {...field} className="h-9 rounded-xl border-slate-200 font-mono text-xs font-bold" readOnly={readOnly} />
                      </FormControl>
                    </FormItem>
                  )} />
                ))}
                <FormField control={form.control} name="cessAmount" render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-[10px] font-black uppercase text-slate-500">Cess Amount</FormLabel>
                    <FormControl>
                      <Input type="number" step="0.01" {...field} className="h-9 rounded-xl border-slate-200 font-mono text-xs font-bold" />
                    </FormControl>
                  </FormItem>
                )} />
              </div>
              <FormDescription className="text-[10px] text-slate-500">
                If GST % is entered, CGST and SGST are auto-filled at half the rate.
              </FormDescription>
            </div>

            {/* Total + TDS */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField control={form.control} name="totalAmount" render={({ field }) => (
                <FormItem className="bg-slate-100 p-4 rounded-2xl border border-slate-200">
                  <FormLabel className="text-xs font-black uppercase text-slate-900 flex items-center gap-1.5">
                    <Receipt className="h-3 w-3 text-slate-500" /> Grand Total Amount*
                  </FormLabel>
                  <FormControl>
                    <Input type="number" step="0.01" {...field} className="h-11 rounded-xl bg-white border-slate-300 font-mono font-black text-base text-slate-900" readOnly={extract.status === 'done' && extract.result?.totalAmount != null} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />

              <FormField control={form.control} name="budgetHeadId" render={({ field }) => (
                <FormItem>
                  <div className="flex items-center justify-between">
                    <FormLabel className="text-xs font-black uppercase text-slate-700">Approved Budget Head*</FormLabel>
                    <span className="text-[10px] text-slate-400 font-bold">Distinct from Vendor</span>
                  </div>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger className="h-10 rounded-xl bg-white border-slate-200 font-bold text-xs">
                        <SelectValue placeholder="Select an approved budget head" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {approvedBudgetHeads.map(b => (
                        <SelectItem key={b.id} value={b.id}>
                          <div className="flex items-center justify-between w-full gap-3">
                            <span className="font-bold">{b.name}</span>
                            {b.allocatedAmount > 0 && (
                              <span className="text-[10px] font-mono text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded">
                                Limit: {currencyFormatterShort.format(b.allocatedAmount)}
                              </span>
                            )}
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                  {extract.result?.suggestedBudgetHead && (
                    <FormDescription className="text-[10px] text-indigo-700 font-bold mt-1">
                      ⚡ Suggested from OCR reading: {extract.result.suggestedBudgetHead}
                    </FormDescription>
                  )}
                </FormItem>
              )} />
            </div>

            {/* Statutory TDS */}
            <div className="border border-blue-200 p-4 rounded-2xl bg-blue-50/50 space-y-4">
              <div className="flex items-center justify-between">
                <FormField control={form.control} name="tdsApplicable" render={({ field }) => (
                  <FormItem className="flex flex-row items-center space-x-2 space-y-0">
                    <FormControl>
                      <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                    </FormControl>
                    <FormLabel className="text-xs font-black uppercase text-blue-950 cursor-pointer">
                      Statutory TDS Deduction Applicable
                    </FormLabel>
                  </FormItem>
                )} />
                {tdsApplicable && (
                  <Badge variant="secondary" className="bg-blue-100 text-blue-800 font-bold text-[10px]">
                    TDS Active
                  </Badge>
                )}
              </div>

              {tdsApplicable ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                  <FormField control={form.control} name="tdsSection" render={({ field }) => (
                    <FormItem className="sm:col-span-2">
                      <FormLabel className="text-[10px] font-black uppercase text-blue-900">Income Tax TDS Section</FormLabel>
                      <Select onValueChange={(val) => {
                        field.onChange(val);
                        const matched = TDS_SECTIONS.find(s => s.code === val);
                        if (matched) form.setValue('tdsRate', String(matched.defaultRate));
                      }} value={field.value}>
                        <FormControl>
                          <SelectTrigger className="h-9 rounded-xl border-blue-200 font-bold text-xs bg-white">
                            <SelectValue placeholder="Select TDS section" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {TDS_SECTIONS.map(s => (
                            <SelectItem key={s.code} value={s.code} className="text-xs">{s.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FormItem>
                  )} />

                  <FormField control={form.control} name="tdsRate" render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-[10px] font-black uppercase text-blue-900">TDS Rate (%)</FormLabel>
                      <FormControl>
                        <Input type="number" step="0.1" {...field} className="h-9 rounded-xl border-blue-200 font-mono text-xs font-bold bg-white" readOnly={extract.status === 'done' && extract.result?.tdsRate != null} />
                      </FormControl>
                    </FormItem>
                  )} />

                  <div className="sm:col-span-3 p-3 bg-white rounded-xl border border-blue-200 flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700">TDS Deducted Amount:</span>
                    <span className="text-sm font-black font-mono text-red-600">
                      (-) {currencyFormatterShort.format(tdsAmount)}
                    </span>
                  </div>
                </div>
              ) : (
                <FormField control={form.control} name="taxExemptionReason" render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-[10px] font-bold text-slate-500 uppercase">
                      Reason for Non-Deduction of TDS (If aggregate below threshold)
                    </FormLabel>
                    <FormControl>
                      <Input placeholder="e.g. Total payments to vendor within statutory threshold limit" {...field} className="h-9 rounded-xl border-slate-200 text-xs bg-white" />
                    </FormControl>
                  </FormItem>
                )} />
              )}
            </div>

            {/* Mathematical Summary Card */}
            <div className="bg-slate-900 text-white p-4 rounded-2xl space-y-2">
              <div className="flex justify-between text-xs text-slate-400">
                <span>Taxable Base Value:</span>
                <span className="font-mono text-white">{currencyFormatterShort.format(taxableValue)}</span>
              </div>
              <div className="flex justify-between text-xs text-slate-400">
                <span>Total GST Accrual:</span>
                <span className="font-mono text-emerald-300">+{currencyFormatterShort.format(totalTax)}</span>
              </div>
              <div className="flex justify-between text-xs font-bold text-slate-300 pt-1 border-t border-slate-800">
                <span>Gross Bill Amount:</span>
                <span className="font-mono text-white font-bold">{currencyFormatterShort.format(grossBillTotal)}</span>
              </div>
              <div className="flex justify-between text-xs text-red-400">
                <span>Statutory TDS Withheld:</span>
                <span className="font-mono">-{currencyFormatterShort.format(tdsAmount)}</span>
              </div>
              <div className="flex justify-between text-sm font-black text-emerald-400 pt-2 border-t border-slate-700">
                <span>NET PAYABLE TO VENDOR:</span>
                <span className="font-mono text-base">{currencyFormatterShort.format(netPayable)}</span>
              </div>
            </div>

            {/* Notes */}
            <FormField control={form.control} name="notes" render={({ field }) => (
              <FormItem>
                <FormLabel className="text-xs font-black uppercase text-slate-700">Branch Review Notes</FormLabel>
                <FormControl>
                  <Textarea placeholder="Confirm vendor identity, amounts, and GST/TDS treatment…" className="min-h-[80px] rounded-2xl bg-muted/50 border-none resize-none p-4 font-medium" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )} />

            {/* MANDATORY 8-Digit Key Input */}
            <FormField control={form.control} name="enteredSecurityKey" render={({ field }) => (
              <FormItem className="bg-amber-500/10 p-4 rounded-2xl border border-amber-300">
                                  <FormLabel className="text-xs font-black uppercase text-amber-900 flex items-center gap-1.5">
                  <KeyRound className="h-4 w-4 text-amber-700" />
                  Confirm 8-Digit Security Key Written on Voucher*
                </FormLabel>
                <FormControl>
                  <Input
                    {...field}
                    placeholder={`Enter the 8 digits stamped on voucher (e.g. ${po.physicalVerificationKey || '12345678'})`}
                    maxLength={8}
                    className="h-11 rounded-xl bg-white border-amber-300 font-mono font-black text-sm tracking-widest text-amber-900"
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )} />

            <DialogFooter className="gap-2 pt-2 border-t border-slate-100">
              <Button type="button" variant="outline" onClick={() => setOpen(false)} className="rounded-xl font-bold">
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isSubmitting || gate?.status === 'blocked'}
                className="bg-emerald-700 hover:bg-emerald-800 text-white font-black rounded-xl shadow-md gap-1.5"
              >
                <CheckCircle className="h-4 w-4" />
                <span>Verify &amp; Forward to Store</span>
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

