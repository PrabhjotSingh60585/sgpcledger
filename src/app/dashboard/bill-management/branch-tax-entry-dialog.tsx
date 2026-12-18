'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
import { useForm } from 'react-hook-form';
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
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Calculator, CheckCircle2, ShieldCheck, FileSpreadsheet, KeyRound, ArrowRight } from 'lucide-react';
import type { PurchaseOrder } from '@/lib/types';
import { validateSecurityKeyMatch, formatSecurityKey } from '@/lib/purchase-security-key';
import { Badge } from '@/components/ui/badge';
import { inrMinimumPaiseFormatter as currencyFormatter } from '@/lib/indian-number-formatters';


const branchTaxSchema = z.object({
  vendorName: z.string().min(1, 'Vendor name is required.'),
  gstin: z.string().optional(),
  billNumber: z.string().min(1, 'Bill number is required.'),
  purchaseDate: z.string().min(1, 'Bill date is required.'),
  taxableValue: z.coerce.number().min(0.01, 'Taxable value must be greater than zero.'),
  cgst: z.coerce.number().min(0).default(0),
  sgst: z.coerce.number().min(0).default(0),
  igst: z.coerce.number().min(0).default(0),
  cess: z.coerce.number().min(0).default(0),
  tdsApplicable: z.boolean().default(false),
  tdsSection: z.string().optional(),
  tdsRate: z.coerce.number().min(0).max(100).default(0),
  tdsAmount: z.coerce.number().min(0).default(0),
  taxExemptionReason: z.string().optional(),
  enteredSecurityKey: z.string().min(8, '8-digit security key verification is required.'),
});

type FormValues = z.infer<typeof branchTaxSchema>;

const TDS_SECTIONS = [
  { code: '194C', label: '194C - Contractors / Works Contracts (1% / 2%)', defaultRate: 2 },
  { code: '194J', label: '194J - Fees for Professional / Technical Services (2% / 10%)', defaultRate: 10 },
  { code: '194I', label: '194I - Rent of Land / Building / Furniture (10%)', defaultRate: 10 },
  { code: '194Q', label: '194Q - Purchase of Goods exceeding ₹50 Lakhs (0.1%)', defaultRate: 0.1 },
  { code: '194H', label: '194H - Commission or Brokerage (5%)', defaultRate: 5 },
];

export function BranchTaxEntryDialog({
  po,
  trigger,
}: {
  po: PurchaseOrder;
  trigger?: React.ReactNode;
}) {
  const { parties, updatePurchaseOrder, currentUser, currentUserProfile } = useData();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const vendorParty = React.useMemo(() => {
    return (parties || []).find(p => p.id === po.purchaseDetails?.vendorId);
  }, [parties, po.purchaseDetails?.vendorId]);

  const defaultTaxable = po.purchaseDetails?.taxableValue ||
    po.items?.reduce((s, it) => s + (Number(it.estimatedAmount) || 0), 0) || 0;

  const form = useForm<FormValues>({
    resolver: zodResolver(branchTaxSchema),
    defaultValues: {
      vendorName: vendorParty?.name || po.purchaseDetails?.vendorId || '',
      gstin: po.purchaseDetails?.gstin || vendorParty?.gstin || '',
      billNumber: po.purchaseDetails?.billNumber || '',
      purchaseDate: po.purchaseDetails?.purchaseDate ? po.purchaseDetails.purchaseDate.split('T')[0] : new Date().toISOString().split('T')[0],
      taxableValue: defaultTaxable,
      cgst: po.purchaseDetails?.cgst || 0,
      sgst: po.purchaseDetails?.sgst || 0,
      igst: po.purchaseDetails?.igst || 0,
      cess: po.purchaseDetails?.cess || 0,
      tdsApplicable: po.purchaseDetails?.tdsApplicable || false,
      tdsSection: po.purchaseDetails?.tdsSection || '194C',
      tdsRate: po.purchaseDetails?.tdsRate || 0,
      tdsAmount: po.purchaseDetails?.tdsAmount || 0,
      taxExemptionReason: po.purchaseDetails?.taxExemptionReason || '',
      enteredSecurityKey: '',
    },
  });

  const taxableValue = form.watch('taxableValue') || 0;
  const cgst = form.watch('cgst') || 0;
  const sgst = form.watch('sgst') || 0;
  const igst = form.watch('igst') || 0;
  const cess = form.watch('cess') || 0;
  const tdsApplicable = form.watch('tdsApplicable');
  const tdsRate = form.watch('tdsRate') || 0;

  // Auto calculate total taxes & gross
  const totalTax = Number(cgst) + Number(sgst) + Number(igst) + Number(cess);
  const grossBillTotal = Number(taxableValue) + totalTax;

  // Auto calculate TDS amount if applicable
  React.useEffect(() => {
    if (tdsApplicable && Number(tdsRate) > 0 && Number(taxableValue) > 0) {
      const calculatedTds = Math.round((Number(taxableValue) * Number(tdsRate)) / 100);
      form.setValue('tdsAmount', calculatedTds);
    } else if (!tdsApplicable) {
      form.setValue('tdsAmount', 0);
      form.setValue('tdsRate', 0);
    }
  }, [tdsApplicable, tdsRate, taxableValue, form]);

  const tdsAmount = form.watch('tdsAmount') || 0;
  const netPayable = Math.max(0, grossBillTotal - Number(tdsAmount));

  async function onSubmit(data: FormValues) {
    // SECURITY KEY VALIDATION
    const keyValidation = validateSecurityKeyMatch(data.enteredSecurityKey, po.physicalVerificationKey);
    if (!keyValidation.valid) {
      toast({
        variant: 'destructive',
        title: 'Security Key Verification Failed',
        description: keyValidation.error,
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const branchTaxRecord = {
        vendorId: po.purchaseDetails?.vendorId || 'direct_vendor',
        vendorName: data.vendorName,
        billNumber: data.billNumber,
        purchaseDate: new Date(data.purchaseDate).toISOString(),
        taxableValue: Number(data.taxableValue),
        cgst: Number(data.cgst),
        sgst: Number(data.sgst),
        igst: Number(data.igst),
        cess: Number(data.cess),
        totalTax,
        tdsApplicable: !!data.tdsApplicable,
        tdsSection: data.tdsSection,
        tdsRate: Number(data.tdsRate),
        tdsAmount: Number(data.tdsAmount),
        netPayableAmount: netPayable,
        taxExemptionReason: data.taxExemptionReason,
        verifiedSecurityKey: keyValidation.cleanedKey,
        enteredAt: new Date().toISOString(),
        enteredBy: currentUser?.uid || '',
        enteredByName: currentUserProfile?.name || currentUser?.email || 'Branch Accountant',
      };

      await updatePurchaseOrder(po.id, po.branchId, {
        status: 'With Store',
        branchTaxDetails: branchTaxRecord,
        purchaseDetails: {
          ...(po.purchaseDetails || { items: [] }),
          vendorId: po.purchaseDetails?.vendorId || 'direct_vendor',
          billNumber: data.billNumber,
          purchaseDate: new Date(data.purchaseDate).toISOString(),
          gstin: data.gstin,
          taxableValue: Number(data.taxableValue),
          cgst: Number(data.cgst),
          sgst: Number(data.sgst),
          igst: Number(data.igst),
          cess: Number(data.cess),
          tdsApplicable: !!data.tdsApplicable,
          tdsSection: data.tdsSection,
          tdsRate: Number(data.tdsRate),
          tdsAmount: Number(data.tdsAmount),
          totalBillAmount: grossBillTotal,
          taxExemptionReason: data.taxExemptionReason,
        },
      });

      toast({
        title: 'Branch Financial & Tax Details Recorded!',
        description: `Gross: ₹${grossBillTotal.toLocaleString('en-IN')} | TDS: ₹${tdsAmount.toLocaleString('en-IN')} | Net: ₹${netPayable.toLocaleString('en-IN')}. Forwarded to Store Keeper.`,
      });
      setOpen(false);
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Save Failed', description: (e instanceof Error ? e.message : String(e)) || 'Could not save tax details.' });
    } finally {
      setIsSubmitting(false);
    }
  }

  const expectedKey = formatSecurityKey(po.physicalVerificationKey);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger || (
          <Button size="sm" className="bg-blue-600 hover:bg-blue-700 text-white font-black text-xs rounded-xl gap-1.5 shadow-sm">
            <Calculator className="h-3.5 w-3.5" />
            <span>Fill Adat &amp; Tax (Branch)</span>
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto rounded-[2rem] border-none shadow-2xl p-0 text-slate-900">
        <DialogHeader className="p-6 bg-gradient-to-r from-blue-900 via-blue-800 to-slate-900 text-white rounded-t-[2rem]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="h-10 w-10 rounded-xl bg-white/10 flex items-center justify-center border border-white/20">
                <Calculator className="h-5 w-5 text-blue-300" />
              </div>
              <div>
                <DialogTitle className="text-xl font-black text-white">Branch Financial &amp; Tax Data Entry</DialogTitle>
                <DialogDescription className="text-xs text-blue-200">
                  Record Gross Amount, GST components, and statutory TDS compliance for PO #{po.id.slice(0, 8).toUpperCase()}.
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
            {/* Vendor & Invoice Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="vendorName"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-black uppercase text-slate-700">Vendor / Firm Name*</FormLabel>
                    <FormControl>
                      <Input {...field} className="h-10 rounded-xl border-slate-200 font-bold text-xs" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="gstin"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-black uppercase text-slate-700">Vendor GSTIN</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g. 03AAAAA0000A1Z5" {...field} className="h-10 rounded-xl border-slate-200 font-bold text-xs" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="billNumber"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-black uppercase text-slate-700">Invoice / Bill No.*</FormLabel>
                    <FormControl>
                      <Input {...field} className="h-10 rounded-xl border-slate-200 font-bold text-xs" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="purchaseDate"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-black uppercase text-slate-700">Invoice Date*</FormLabel>
                    <FormControl>
                      <Input type="date" {...field} className="h-10 rounded-xl border-slate-200 font-bold text-xs" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {/* Base Taxable Value */}
            <FormField
              control={form.control}
              name="taxableValue"
              render={({ field }) => (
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
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* GST Breakdown Grid */}
            <div className="border border-slate-200 p-4 rounded-2xl bg-white space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <span className="text-xs font-black uppercase text-slate-800">GST Components Breakdown (₹)</span>
                <span className="text-xs font-black text-blue-700 font-mono">
                  Total Tax: {currencyFormatter.format(totalTax)}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <FormField
                  control={form.control}
                  name="cgst"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-[10px] font-black uppercase text-slate-500">CGST Amount</FormLabel>
                      <FormControl>
                        <Input type="number" step="0.01" {...field} className="h-9 rounded-xl border-slate-200 font-mono text-xs font-bold" />
                      </FormControl>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="sgst"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-[10px] font-black uppercase text-slate-500">SGST Amount</FormLabel>
                      <FormControl>
                        <Input type="number" step="0.01" {...field} className="h-9 rounded-xl border-slate-200 font-mono text-xs font-bold" />
                      </FormControl>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="igst"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-[10px] font-black uppercase text-slate-500">IGST Amount</FormLabel>
                      <FormControl>
                        <Input type="number" step="0.01" {...field} className="h-9 rounded-xl border-slate-200 font-mono text-xs font-bold" />
                      </FormControl>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="cess"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-[10px] font-black uppercase text-slate-500">Cess Amount</FormLabel>
                      <FormControl>
                        <Input type="number" step="0.01" {...field} className="h-9 rounded-xl border-slate-200 font-mono text-xs font-bold" />
                      </FormControl>
                    </FormItem>
                  )}
                />
              </div>
            </div>

            {/* Statutory TDS Compliance Section */}
            <div className="border border-blue-200 p-4 rounded-2xl bg-blue-50/50 space-y-4">
              <div className="flex items-center justify-between">
                <FormField
                  control={form.control}
                  name="tdsApplicable"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-center space-x-2 space-y-0">
                      <FormControl>
                        <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                      </FormControl>
                      <FormLabel className="text-xs font-black uppercase text-blue-950 cursor-pointer">
                        Statutory TDS Deduction Applicable
                      </FormLabel>
                    </FormItem>
                  )}
                />
                {tdsApplicable && (
                  <Badge variant="secondary" className="bg-blue-100 text-blue-800 font-bold text-[10px]">
                    TDS Active
                  </Badge>
                )}
              </div>

              {tdsApplicable ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                  <FormField
                    control={form.control}
                    name="tdsSection"
                    render={({ field }) => (
                      <FormItem className="sm:col-span-2">
                        <FormLabel className="text-[10px] font-black uppercase text-blue-900">Income Tax TDS Section</FormLabel>
                        <Select
                          onValueChange={(val) => {
                            field.onChange(val);
                            const matched = TDS_SECTIONS.find(s => s.code === val);
                            if (matched) form.setValue('tdsRate', matched.defaultRate);
                          }}
                          value={field.value}
                        >
                          <FormControl>
                            <SelectTrigger className="h-9 rounded-xl border-blue-200 font-bold text-xs bg-white">
                              <SelectValue placeholder="Select TDS section" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {TDS_SECTIONS.map(s => (
                              <SelectItem key={s.code} value={s.code} className="text-xs">
                                {s.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="tdsRate"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-[10px] font-black uppercase text-blue-900">TDS Rate (%)</FormLabel>
                        <FormControl>
                          <Input type="number" step="0.1" {...field} className="h-9 rounded-xl border-blue-200 font-mono text-xs font-bold bg-white" />
                        </FormControl>
                      </FormItem>
                    )}
                  />

                  <div className="sm:col-span-3 p-3 bg-white rounded-xl border border-blue-200 flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700">TDS Deducted Amount:</span>
                    <span className="text-sm font-black font-mono text-red-600">
                      (-) {currencyFormatter.format(tdsAmount)}
                    </span>
                  </div>
                </div>
              ) : (
                <FormField
                  control={form.control}
                  name="taxExemptionReason"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-[10px] font-bold text-slate-500 uppercase">
                        Reason for Non-Deduction of TDS (If aggregate below threshold)
                      </FormLabel>
                      <FormControl>
                        <Input placeholder="e.g. Total payments to vendor within statutory threshold limit" {...field} className="h-9 rounded-xl border-slate-200 text-xs bg-white" />
                      </FormControl>
                    </FormItem>
                  )}
                />
              )}
            </div>

            {/* Mathematical Summary Card */}
            <div className="bg-slate-900 text-white p-4 rounded-2xl space-y-2">
              <div className="flex justify-between text-xs text-slate-400">
                <span>Taxable Base Value:</span>
                <span className="font-mono text-white">{currencyFormatter.format(Number(taxableValue))}</span>
              </div>
              <div className="flex justify-between text-xs text-slate-400">
                <span>Total GST Accrual:</span>
                <span className="font-mono text-blue-300">+{currencyFormatter.format(totalTax)}</span>
              </div>
              <div className="flex justify-between text-xs font-bold text-slate-300 pt-1 border-t border-slate-800">
                <span>Gross Bill Amount:</span>
                <span className="font-mono text-white font-bold">{currencyFormatter.format(grossBillTotal)}</span>
              </div>
              <div className="flex justify-between text-xs text-red-400">
                <span>Statutory TDS Withheld:</span>
                <span className="font-mono">-{currencyFormatter.format(Number(tdsAmount))}</span>
              </div>
              <div className="flex justify-between text-sm font-black text-emerald-400 pt-2 border-t border-slate-700">
                <span>NET PAYABLE TO VENDOR:</span>
                <span className="font-mono text-base">{currencyFormatter.format(netPayable)}</span>
              </div>
            </div>

            {/* MANDATORY 8-Digit Key Input */}
            <FormField
              control={form.control}
              name="enteredSecurityKey"
              render={({ field }) => (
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
              )}
            />

            <DialogFooter className="gap-2 pt-2 border-t border-slate-100">
              <Button type="button" variant="outline" onClick={() => setOpen(false)} className="rounded-xl font-bold">
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isSubmitting}
                className="bg-blue-600 hover:bg-blue-700 text-white font-black rounded-xl shadow-md gap-1.5"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>Verify &amp; Forward to Store</span>
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

