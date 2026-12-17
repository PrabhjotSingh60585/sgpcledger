'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
import { sendPaymentConfirmationNotificationAction } from '@/app/actions';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Wallet, CreditCard, Send } from 'lucide-react';
import { PurchaseOrder } from '@/lib/types';
import { executeVerifiedSettlement } from '@/lib/financial-settlement-service';
import { resolveCanonicalPayableAmount, validatePoSettlementInput } from '@/lib/bill-management-controls';

const paymentFormSchema = z.object({
  paidAt: z.string().min(1, 'Payment date is required.'),
  mode: z.enum(['Cash', 'Bank', 'Cheque']),
  bankAccountId: z.string().optional(),
  transactionRef: z.string().min(1, 'Ref, Check No, or Narration is required.'),
  sourceBank: z.string().optional(),
}).refine(data => {
    if (data.mode === 'Bank' || data.mode === 'Cheque') return !!data.bankAccountId;
    return true;
}, {
    message: "Bank account is required for bank/cheque payments.",
    path: ["bankAccountId"],
});

type FormValues = z.infer<typeof paymentFormSchema>;

export function RecordPaymentDialog({ po }: { po: PurchaseOrder }) {
  const { updatePurchaseOrder, addExpense, updateExpense, expenses, addCheque, bankDetails, parties, currentUser, currentUserProfile, allUsers, employees, getUserName } = useData();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);

  const form = useForm<FormValues>({
    resolver: zodResolver(paymentFormSchema),
    defaultValues: {
      paidAt: new Date().toISOString().split('T')[0],
      mode: 'Bank',
      transactionRef: '',
      sourceBank: '',
    },
  });

  async function onSubmit(data: FormValues) {
    try {
      // 1. Canonical payable amount (prefers tax/net payable over raw qty*rate)
      const totalAmount = resolveCanonicalPayableAmount(po);
      const check = validatePoSettlementInput({
        branchId: po.branchId,
        mode: data.mode,
        bankAccountId: data.bankAccountId,
        transactionRef: data.transactionRef,
        payableAmount: totalAmount,
      });
      if (!check.ok) {
        toast({
          variant: 'destructive',
          title: 'Payment Validation Blocked',
          description: check.error || 'Verify branch, bank account, and payable invoice amount.',
        });
        return;
      }

      // 2. For Cheque mode: record cheque as Issued (awaiting clearance). Never mark cheque_cleared or Paid prematurely.
      if (data.mode === 'Cheque') {
        const bank = bankDetails?.find((b: any) => b.id === data.bankAccountId);
        const bankName = data.sourceBank || bank?.bankName || 'Institutional Bank';
        await addCheque({
          type: 'Outbound',
          chequeNo: data.transactionRef,
          date: new Date(data.paidAt).toISOString(),
          amount: totalAmount,
          partyId: po.budgetHeadId || '',
          bankName,
          status: 'Issued',
          description: `Disbursement for Purchase Order: ${po.purpose || 'Vendor Payment'} (PO: ${po.id.slice(0, 8).toUpperCase()}) (Issued - Awaiting Bank Clearance)`,
        } as any);

        await updatePurchaseOrder(po.id, po.branchId, {
          paymentDetails: {
            paidBy: currentUser?.uid || '',
            paidAt: new Date(data.paidAt).toISOString(),
            mode: data.mode as any,
            transactionRef: data.transactionRef,
            bankAccountId: data.bankAccountId,
          },
        });

        toast({
          title: 'Cheque Issued (Awaiting Bank Clearance)',
          description: `Cheque #${data.transactionRef} recorded as Issued. PO will only settle to Paid once bank clearance is verified.`,
        });
        setOpen(false);
        return;
      }

      // 3. For Bank / Cash modes: Execute verified accounting settlement FIRST; abort if settlement fails!
      const settlement = await executeVerifiedSettlement({
        sourceId: po.id,
        sourceModule: 'purchase',
        branchId: po.branchId,
        authorizedAmount: totalAmount,
        settledAmount: totalAmount,
        paymentMode: data.mode === 'Cash' ? 'CASH' : 'BANK',
        bankAccountId: data.mode === 'Cash' ? 'cash-on-hand' : String(data.bankAccountId),
        paymentReference: data.transactionRef,
        evidenceType: data.mode === 'Cash' ? 'cash_custody' : 'utr_confirmed',
        evidenceRef: data.transactionRef,
        transactionDate: data.paidAt,
        narration: `Verified PO Disbursement: ${po.purpose || 'Vendor Payment'} (PO: ${po.id.slice(0, 8).toUpperCase()})`,
        actorUid: currentUser?.uid || '',
        actorName: currentUserProfile?.name || 'Authorized Finance Officer',
      });

      if (!settlement?.success) {
        throw new Error(settlement?.error || 'Verified accounting settlement failed. Purchase Order remains unpaid.');
      }

      // 4. Only AFTER verified settlement succeeds: book/update expense and mark PO Paid
      const existingExpense = (expenses || []).find(e => e.poId === po.id);
      const budgetHead = parties.find(p => p.id === po.budgetHeadId);
      const billDocs = po.documents.filter(d => d.type === 'Vendor Bill');
      const billIdsForExpense = billDocs.map(d => ({
        dataUrl: d.url,
        fileType: 'image/jpeg',
        fileName: d.fileName,
        status: 'Passed' as const,
      }));

      if (existingExpense) {
        await updateExpense(existingExpense.id, existingExpense.userId, {
          paymentMode: data.mode,
          billStatus: 'Passed Bill',
          bankAccountId: data.mode !== 'Cash' ? data.bankAccountId : null,
          transactionRef: data.transactionRef,
          sourceBank: data.sourceBank,
        } as any);
      } else {
        await addExpense({
          poId: po.id,
          partyId: po.budgetHeadId || '',
          date: new Date(data.paidAt).toISOString(),
          amount: totalAmount,
          description: `Payment for PO: ${po.purpose} (Ref: ${data.transactionRef})`,
          billIds: billIdsForExpense as any,
          paymentMode: data.mode,
          billStatus: 'Passed Bill',
          bankAccountId: data.mode !== 'Cash' ? data.bankAccountId : null,
          autoAdjust: true,
          transactionRef: data.transactionRef,
          sourceBank: data.sourceBank,
        } as any, budgetHead || null);
      }

      await updatePurchaseOrder(po.id, po.branchId, {
        status: 'Paid',
        paymentDetails: {
          paidBy: currentUser?.uid || '',
          paidAt: new Date(data.paidAt).toISOString(),
          mode: data.mode as any,
          transactionRef: data.transactionRef,
          bankAccountId: data.bankAccountId,
        },
      });

      // Dispatch Payment Confirmation Email
      try {
        const initiatorProfile = (allUsers || []).find(u => u.uid === po.createdBy);
        const initiatorEmployee = (employees || []).find(e => e.id === po.createdBy);
        const recipientEmail = initiatorProfile?.email || initiatorEmployee?.officialEmail || initiatorEmployee?.personalEmail || initiatorEmployee?.email;
        
        if (recipientEmail) {
          const recipientName = getUserName(po.createdBy);
          
          await sendPaymentConfirmationNotificationAction({
            recipientEmail,
            recipientName,
            poNumber: po.id.slice(0, 8).toUpperCase(),
            amount: totalAmount,
            paymentMode: data.mode,
            transactionRef: data.transactionRef,
            paymentDate: data.paidAt,
            branchName: currentUserProfile?.branchName,
            senderGmailAccessToken: currentUserProfile?.gmailAccessToken,
            portalUrl: typeof window !== 'undefined' ? `${window.location.origin}/dashboard/bill-management` : undefined,
          });
        }
      } catch (emailErr) {
        console.warn('Failed to send payment confirmation email', emailErr);
      }

      toast({ title: 'Success', description: 'Payment recorded, ledger updated, and cheque logged if applicable. Initiator notified.' });
      setOpen(false);
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (e instanceof Error ? e.message : String(e)) });
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="rounded-xl font-bold h-9 bg-green-600 hover:bg-green-700 shadow-md">
            <Wallet className="mr-2 h-4 w-4" /> Record Payment
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md rounded-[2rem] border-none shadow-2xl">
        <DialogHeader>
          <DialogTitle className="text-xl font-black">Finalize Procurement Payment</DialogTitle>
          <div className="rounded-xl border border-primary/20 bg-primary/5 p-3">
            <p className="text-[10px] font-bold uppercase tracking-wider text-primary">Permanent physical audit key</p>
            <p className="font-mono text-xl font-black tracking-[0.2em]">{po.physicalVerificationKey || 'Legacy request – no key'}</p>
            <p className="text-xs text-muted-foreground">Payment proceeds through the existing approval process. The original bill is checked separately after payment.</p>
          </div>
          <DialogDescription className="font-medium">Confirm the fund release details for PO: {po.purpose}</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 pt-4">
            <FormField control={form.control} name="paidAt" render={({ field }) => (<FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Payment Date</FormLabel><FormControl><Input type="date" {...field} className="h-11 rounded-2xl bg-muted/50 border-none font-bold" /></FormControl><FormMessage /></FormItem>)} />
            <FormField control={form.control} name="mode" render={({ field }) => (
                <FormItem>
                    <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Payment Mode</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl><SelectTrigger className="h-11 rounded-2xl bg-muted/50 border-none font-bold shadow-inner"><SelectValue /></SelectTrigger></FormControl>
                        <SelectContent className="rounded-2xl shadow-2xl">
                            <SelectItem value="Bank" className="font-bold">Bank Transfer (NEFT/RTGS)</SelectItem>
                            <SelectItem value="Cheque" className="font-bold">Institutional Cheque</SelectItem>
                            <SelectItem value="Cash" className="font-bold">Petty Cash</SelectItem>
                        </SelectContent>
                    </Select>
                    <FormMessage />
                </FormItem>
            )} />
            
            {form.watch('mode') !== 'Cash' && (
                <FormField control={form.control} name="bankAccountId" render={({ field }) => (
                    <FormItem>
                        <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Source Bank Account</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value}>
                            <FormControl><SelectTrigger className="h-11 rounded-2xl bg-muted/50 border-none font-bold shadow-inner"><SelectValue placeholder="Select account" /></SelectTrigger></FormControl>
                            <SelectContent className="rounded-2xl shadow-2xl">{(bankDetails || []).map(b => <SelectItem key={b.id} value={b.id} className="font-bold">{b.bankName} - {b.accountNumber}</SelectItem>)}</SelectContent>
                        </Select>
                        <FormMessage />
                    </FormItem>
                )} />
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField control={form.control} name="transactionRef" render={({ field }) => (
                    <FormItem>
                        <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Ref No. / Cheque No.</FormLabel>
                        <FormControl><Input {...field} placeholder="e.g. 123456" className="h-11 rounded-2xl bg-muted/50 border-none font-black shadow-inner" /></FormControl>
                        <FormMessage />
                    </FormItem>
                )} />
                <FormField control={form.control} name="sourceBank" render={({ field }) => (
                    <FormItem>
                        <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Issuing Bank Name</FormLabel>
                        <FormControl><Input {...field} placeholder="e.g. SBI Nabha" className="h-11 rounded-2xl bg-muted/50 border-none font-bold shadow-inner" /></FormControl>
                        <FormMessage />
                    </FormItem>
                )} />
            </div>
            
            <DialogFooter className="pt-6">
              <Button type="button" variant="ghost" className="rounded-xl font-bold" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" className="rounded-xl font-black px-8 shadow-lg bg-green-600 text-white">Execute Payment</Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
