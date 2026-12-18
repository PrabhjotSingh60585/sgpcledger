'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Textarea } from '@/components/ui/textarea';
import { ShieldCheck, CheckSquare, XCircle } from 'lucide-react';
import { PurchaseOrder } from '@/lib/types';
import { sendPOFinalExecutiveSanctionNotificationAction } from '@/app/actions';
import { approveRepairBillAndIssueInward } from '@/lib/asset-repair-challan';
import { requiresFullExecutiveApproval, resolveThresholdEvaluationAmount } from '@/lib/bill-management-controls';

const approvalFormSchema = z.object({
  remarks: z.string().optional(),
});

type FormValues = z.infer<typeof approvalFormSchema>;

export function FinalApprovalDialog({ po }: { po: PurchaseOrder }) {
  const { updatePurchaseOrder, currentUser, currentUserProfile, currentUserRole, isSuperAdmin, executeSecureAction, addAssetMaintenanceLog } = useData();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);

  const form = useForm<FormValues>({
    resolver: zodResolver(approvalFormSchema),
    defaultValues: { remarks: '' },
  });

  const total = resolveThresholdEvaluationAmount(po);
  const isExecutiveUser = currentUserRole === 'executive' || currentUserProfile?.role === 'executive' || isSuperAdmin;
  const exceedsExecutiveThreshold = requiresFullExecutiveApproval(total);

  const handleAction = async (status: 'Approved' | 'Rejected by Branch') => {
    try {
      if (status === 'Approved') {
        if (exceedsExecutiveThreshold && !isExecutiveUser) {
          toast({
            variant: 'destructive',
            title: 'Executive Approval Mandatory',
            description: `Purchase Orders of ₹5,000 or above (Evaluated Total: ₹${total.toLocaleString('en-IN')}) strictly require authorization by the Executive Secretariat.`,
          });
          return;
        }

        await executeSecureAction(
          'procurementPOApproval',
          {
            title: 'Final Purchase Order Authorization',
            description: `Authorizing payment and procurement execution for PO #${po.id.slice(0, 8)} (${po.purpose}, Total: ₹${total.toLocaleString('en-IN')}).`,
          },
          async () => {
            await updatePurchaseOrder(po.id, po.branchId, {
              status,
              approvalDetails: {
                approvedBy: currentUser?.uid || '',
                approvedAt: new Date().toISOString(),
                remarks: form.getValues('remarks') || '',
              },
            });
            // A repair order carries its outward challan: approving the repair bill
            // closes the loop by issuing the inward challan and logging the asset back.
            if (po.repairChallanId) {
              try {
                const inward = approveRepairBillAndIssueInward(po.repairChallanId, {
                  billNumber: po.purchaseDetails?.billNumber || po.branchTaxDetails?.billNumber,
                  billAmount: Number(po.purchaseDetails?.totalBillAmount || total),
                });
                if (inward) {
                  await addAssetMaintenanceLog(inward.assetId, {
                    date: inward.inwardDate || new Date().toISOString().slice(0, 10),
                    type: 'Repair',
                    cost: Number(inward.billAmount || 0),
                    performedBy: inward.vendorName || 'Repair vendor',
                    notes: `Repair bill approved. Inward challan ${inward.inwardChallanNumber} issued against outward challan ${inward.outwardChallanNumber}${inward.billNumber ? ` (bill ${inward.billNumber})` : ''}.`,
                    invoiceNumber: inward.billNumber,
                    repairStatus: 'Inward Completed',
                    outwardDate: inward.outwardDate,
                    inwardDate: inward.inwardDate,
                    gatePassNo: inward.gatePassNumber,
                  } as any);
                }
              } catch (challanErr) {
                console.warn('[Repair Challan] Could not issue the inward challan:', challanErr);
              }
            }
            sendPOFinalExecutiveSanctionNotificationAction({
              poNumber: `PO-${po.id.slice(0, 8).toUpperCase()}`,
              vendorName: po.purpose || 'Institutional Vendor',
              totalAmount: total,
              presidentSecretaryName: (currentUser as any)?.displayName || currentUser?.email || 'General Secretary / President',
              branchName: 'Central Secretariat',
            }).catch(err => console.warn('[PO Executive Sanction Notice]:', err));
            toast({ title: 'Success', description: 'Purchase Order approved.' });
            setOpen(false);
          }
        );
        return;
      }

      await updatePurchaseOrder(po.id, po.branchId, {
        status,
        approvalDetails: {
          approvedBy: currentUser?.uid || '',
          approvedAt: new Date().toISOString(),
          remarks: form.getValues('remarks') || '',
        },
      });
      toast({ title: 'Success', description: 'Purchase Order rejected.' });
      setOpen(false);
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (e instanceof Error ? e.message : String(e)) });
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button><ShieldCheck className="mr-2 h-4 w-4" /> Final Approval</Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <DialogTitle>Authorize Purchase Order</DialogTitle>
            {exceedsExecutiveThreshold && (
              <Badge className="bg-amber-600 text-white text-[10px] font-black uppercase">
                &gt; ₹5,000 Executive Approval Required
              </Badge>
            )}
          </div>
          <div className="rounded-xl border border-primary/20 bg-primary/5 p-3">
            <p className="text-[10px] font-bold uppercase tracking-wider text-primary">Permanent physical audit key</p>
            <p className="font-mono text-xl font-black tracking-[0.2em]">{po.physicalVerificationKey || 'Legacy request – no key'}</p>
            <p className="text-xs text-muted-foreground">Write this same key on every page of the original bill and supporting papers. Physical audit is post-payment and does not delay this online approval.</p>
          </div>
          <DialogDescription>
            {exceedsExecutiveThreshold
              ? `Total PO value is ₹${total.toLocaleString('en-IN')}, which exceeds ₹5,000 and requires Executive Secretariat authorization.`
              : `Total PO value is ₹${total.toLocaleString('en-IN')}. Follows standard branch/administrative workflow.`}
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form className="space-y-4">
            <FormField control={form.control} name="remarks" render={({ field }) => (
              <FormItem>
                <FormLabel>Management Remarks (Optional)</FormLabel>
                <FormControl><Textarea {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
            <DialogFooter className="flex-col sm:flex-row gap-2">
              <Button type="button" variant="destructive" onClick={() => handleAction('Rejected by Branch')}><XCircle className="mr-2 h-4 w-4" /> Reject</Button>
              <Button type="button" onClick={() => handleAction('Approved')}><CheckSquare className="mr-2 h-4 w-4" /> Approve for Payment</Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
