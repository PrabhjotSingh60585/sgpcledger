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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Users2, CheckCircle2, ShieldCheck, UserCheck, Sparkles, AlertCircle, FileCheck2, FileText } from 'lucide-react';
import type { PurchaseOrder } from '@/lib/types';
import { formatSecurityKey } from '@/lib/purchase-security-key';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { sendPurchaseOrderStatusNotificationAction } from '@/app/actions';

const assignCommitteeSchema = z.object({
  budgetHeadId: z.string().min(1, 'Please select or confirm budget head.'),
  principalOrderRef: z.string().min(3, 'Written Principal Sanction / Order Reference is mandatory.'),
  member1: z.string().min(1, 'Member 1 (Convener) is mandatory.'),
  member2: z.string().min(1, 'Member 2 (Inspector) is mandatory.'),
  member3: z.string().min(1, 'Member 3 (Accounts/Office) is mandatory.'),
  member4: z.string().optional(),
  member5: z.string().optional(),
  sanctionRemarks: z.string().optional(),
}).refine(data => {
  const chosen = [data.member1, data.member2, data.member3, data.member4, data.member5].filter(Boolean);
  const unique = new Set(chosen);
  return unique.size === chosen.length;
}, {
  message: 'All selected committee members must be distinct branch personnel.',
  path: ['member3'],
});

type FormValues = z.infer<typeof assignCommitteeSchema>;

export function AssignCommitteeDialog({
  po,
  trigger,
}: {
  po: PurchaseOrder;
  trigger?: React.ReactNode;
}) {
  const { parties, updatePurchaseOrder, teamMembers, allUsers, branches, currentUser, currentUserProfile, getUserName } = useData();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const budgetHeads = React.useMemo(() => {
    return (parties || []).filter(p => p.type === 'Budget Head' || p.type === 'Grant' || p.nature === 'Expense');
  }, [parties]);

  // Pre-filter branch staff / team members
  const availableMembers = React.useMemo(() => {
    return (teamMembers || []).filter(m => m.name || m.email);
  }, [teamMembers]);

  // Auto-pick first 3 distinct members as default committee if available
  const defaultMember1 = po.committeeDetails?.members?.[0]?.userId || po.assignedToUserIds?.[0] || availableMembers[0]?.id || '';
  const defaultMember2 = po.committeeDetails?.members?.[1]?.userId || po.assignedToUserIds?.[1] || availableMembers[1]?.id || '';
  const defaultMember3 = po.committeeDetails?.members?.[2]?.userId || po.assignedToUserIds?.[2] || availableMembers[2]?.id || '';
  const defaultMember4 = po.committeeDetails?.members?.[3]?.userId || po.assignedToUserIds?.[3] || '';
  const defaultMember5 = po.committeeDetails?.members?.[4]?.userId || po.assignedToUserIds?.[4] || '';

  const form = useForm<FormValues>({
    resolver: zodResolver(assignCommitteeSchema),
    defaultValues: {
      budgetHeadId: po.budgetHeadId || (budgetHeads[0]?.id || ''),
      principalOrderRef: (po.committeeDetails as any)?.principalOrderRef || '',
      member1: defaultMember1,
      member2: defaultMember2,
      member3: defaultMember3,
      member4: defaultMember4,
      member5: defaultMember5,
      sanctionRemarks: po.committeeDetails?.sanctionRemarks || '',
    },
  });

  React.useEffect(() => {
    if (open) {
      form.reset({
        budgetHeadId: po.budgetHeadId || (budgetHeads[0]?.id || ''),
        principalOrderRef: (po.committeeDetails as any)?.principalOrderRef || '',
        member1: po.committeeDetails?.members?.[0]?.userId || po.assignedToUserIds?.[0] || availableMembers[0]?.id || '',
        member2: po.committeeDetails?.members?.[1]?.userId || po.assignedToUserIds?.[1] || availableMembers[1]?.id || '',
        member3: po.committeeDetails?.members?.[2]?.userId || po.assignedToUserIds?.[2] || availableMembers[2]?.id || '',
        member4: po.committeeDetails?.members?.[3]?.userId || po.assignedToUserIds?.[3] || '',
        member5: po.committeeDetails?.members?.[4]?.userId || po.assignedToUserIds?.[4] || '',
        sanctionRemarks: po.committeeDetails?.sanctionRemarks || `Sanctioned per Principal's written order. Purchase committee appointed to procure items with Security Key [${po.physicalVerificationKey || ''}].`,
      });
    }
  }, [open, po, form, availableMembers, budgetHeads]);

  const handleApplyPreset = () => {
    if (availableMembers.length >= 3) {
      form.setValue('member1', availableMembers[0].id);
      form.setValue('member2', availableMembers[1].id);
      form.setValue('member3', availableMembers[2].id);
      toast({
        title: 'Predefined Committee Selected',
        description: `Selected ${availableMembers[0].name}, ${availableMembers[1].name}, and ${availableMembers[2].name}.`,
      });
    } else {
      toast({
        variant: 'destructive',
        title: 'Insufficient Branch Staff',
        description: 'At least 3 branch staff members are required to form the purchase committee.',
      });
    }
  };

  async function onSubmit(data: FormValues) {
    setIsSubmitting(true);
    try {
      const assignedIds = [data.member1, data.member2, data.member3, data.member4, data.member5].filter(Boolean) as string[];
      
      const committeeMembers = assignedIds.map((userId, idx) => {
        const name = availableMembers.find(m => m.id === userId)?.name || getUserName(userId);
        let role = 'Committee Member';
        let designation = 'Faculty / Staff Member';
        if (idx === 0) { role = 'Convener / Senior Staff'; designation = 'Senior Faculty / Convener'; }
        else if (idx === 1) { role = 'Inspection Member'; designation = 'Faculty / Staff Member'; }
        else if (idx === 2) { role = 'Accounts & Tax Member'; designation = 'Accounts / Office Member'; }
        else { role = `Associate Member (${idx + 1})`; designation = 'Technical / Subject Specialist'; }
        return { userId, name, role, designation };
      });

      const recipients = committeeMembers
        .map(member => {
          const profile = allUsers.find(user => user.uid === member.userId || user.id === member.userId);
          const teamMember = availableMembers.find(candidate => candidate.id === member.userId);
          return profile?.email || teamMember?.email || '';
        })
        .filter(email => email.includes('@') && email.includes('.'));

      if (
        recipients.length !== committeeMembers.length ||
        new Set(recipients.map(email => email.trim().toLowerCase())).size !== committeeMembers.length
      ) {
        toast({
          variant: 'destructive',
          title: 'Committee email required',
          description: 'Each assigned committee member must have a valid, unique email address before the assignment can be saved.',
        });
        return;
      }

      await updatePurchaseOrder(po.id, po.branchId, {
        budgetHeadId: data.budgetHeadId,
        assignedToUserIds: assignedIds,
        status: 'With Purchase Committee',
        committeeDetails: {
          assignedAt: new Date().toISOString(),
          assignedBy: currentUser?.uid || '',
          assignedByName: currentUserProfile?.name || currentUser?.email || 'Branch Principal',
          principalOrderRef: data.principalOrderRef,
          members: committeeMembers,
          sanctionRemarks: data.sanctionRemarks || '',
        } as any,
      });

      const branchName = branches.find(branch => branch.id === po.branchId)?.name || po.branchId;
      let notification: Awaited<ReturnType<typeof sendPurchaseOrderStatusNotificationAction>>;
      try {
        notification = await sendPurchaseOrderStatusNotificationAction({
          recipientEmails: recipients,
          poNumber: `PO-${po.id.slice(0, 8).toUpperCase()}`,
          purpose: po.purpose,
          totalAmount: po.items.reduce((sum, item) => sum + (Number(item.estimatedAmount) || 0), 0),
          status: 'Approved by Branch — committee action required',
          recordType: 'Purchase Order',
          branchName,
          actorName: currentUserProfile?.name || currentUser?.email || 'Branch approval authority',
          remarks: 'You have been appointed to the purchase committee. Sign in to review the approved requisition and proceed with procurement.',
        });
      } catch (error) {
        console.error('[Purchase committee email notification]:', error);
        toast({
          variant: 'destructive',
          title: 'Committee appointed; email delivery failed',
          description: error instanceof Error ? `The assignment was saved, but notification failed: ${error.message}` : 'The assignment was saved, but the committee notification failed.',
        });
        setOpen(false);
        return;
      }
      if (!notification.success || notification.sentCount !== recipients.length) {
        console.error('[Purchase committee email notification]:', notification.errors);
        toast({
          variant: 'destructive',
          title: 'Committee appointed; email delivery incomplete',
          description: `The order was assigned, but only ${notification.sentCount} of ${recipients.length} committee emails were sent. Check the email configuration and re-save the committee assignment to retry.`,
        });
      } else {
        toast({
          title: 'Purchase Committee Appointed',
          description: 'Branch-approved order assigned. All three committee members were emailed.',
        });
      }
      setOpen(false);
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Assignment Failed', description: (e instanceof Error ? e.message : String(e)) || 'Could not appoint committee.' });
    } finally {
      setIsSubmitting(false);
    }
  }

  const keyDisplay = formatSecurityKey(po.physicalVerificationKey);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger || (
          <Button size="sm" className="bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs rounded-xl gap-1.5 shadow-sm">
            <Users2 className="h-3.5 w-3.5" />
            <span>Approve &amp; Appoint Committee</span>
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto rounded-[2rem] border-none shadow-2xl p-0 text-slate-900">
        <DialogHeader className="p-6 bg-gradient-to-r from-indigo-900 via-indigo-800 to-slate-900 text-white rounded-t-[2rem]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="h-10 w-10 rounded-xl bg-white/10 flex items-center justify-center border border-white/20">
                <Users2 className="h-5 w-5 text-indigo-300" />
              </div>
              <div>
                <DialogTitle className="text-xl font-black text-white">Branch Approval &amp; 3-Member Committee</DialogTitle>
                <DialogDescription className="text-xs text-indigo-200">
                  Approve PO #{po.id.slice(0, 8).toUpperCase()} and appoint 3 predefined committee members.
                </DialogDescription>
              </div>
            </div>
            <div className="text-right">
              <span className="text-[10px] font-black uppercase tracking-wider text-amber-300">Security Key</span>
              <p className="font-mono font-black text-sm text-white">{keyDisplay}</p>
            </div>
          </div>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="p-6 space-y-5">
            {/* Quick 1-Click Predefined Button */}
            <div className="flex items-center justify-between bg-indigo-50 dark:bg-slate-800/80 p-3.5 rounded-2xl border border-indigo-100">
              <div className="space-y-0.5">
                <div className="flex items-center gap-1.5 text-xs font-black text-indigo-950">
                  <Sparkles className="h-4 w-4 text-indigo-600" />
                  Predefined 3-Member Branch Committee
                </div>
                <p className="text-[11px] text-slate-600 font-medium">
                  Auto-fill senior staff as Convener, Inspector, and Accounts member.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleApplyPreset}
                className="rounded-xl border-indigo-300 text-indigo-700 hover:bg-indigo-100 font-bold text-xs"
              >
                Auto-Select 3 Members
              </Button>
            </div>

            {/* Written Principal Order Reference */}
            <FormField
              control={form.control}
              name="principalOrderRef"
              render={({ field }) => (
                <FormItem className="bg-amber-50/60 dark:bg-amber-950/20 p-4 rounded-2xl border border-amber-200">
                  <div className="flex items-center justify-between pb-1">
                    <FormLabel className="text-xs font-black uppercase text-amber-950 dark:text-amber-300 flex items-center gap-1.5">
                      <FileCheck2 className="h-4 w-4 text-amber-700" />
                      Written Principal Sanction Order No. / Reference*
                    </FormLabel>
                    <Badge variant="outline" className="border-amber-300 text-amber-800 text-[9px] font-bold">Mandatory Written Authority</Badge>
                  </div>
                  <FormControl>
                    <Input
                      {...field}
                      placeholder="e.g. PRI/SANC/2026/84 or Office Order No. 129/SGPC Ledger"
                      className="h-10 rounded-xl bg-white border-amber-200 font-mono font-bold text-xs"
                    />
                  </FormControl>
                  <FormDescription className="text-[10px] text-amber-800 font-medium">
                    Institutional Rule: A purchase committee can only be constituted with the formal written order/sanction of the Branch Principal.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Budget Head confirmation */}
            <FormField
              control={form.control}
              name="budgetHeadId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs font-black uppercase text-slate-700">Budget Allocation Head</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger className="h-10 rounded-xl border-slate-200 font-bold text-xs bg-slate-50">
                        <SelectValue placeholder="Select budget allotment head" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {budgetHeads.map(b => (
                        <SelectItem key={b.id} value={b.id} className="text-xs font-bold">
                          {b.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Exactly 3 Member Selectors */}
            <div className="space-y-3 border border-slate-200 p-4 rounded-2xl bg-white shadow-sm">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <span className="text-xs font-black uppercase text-slate-800">
                  Predefined 3 Committee Members (Mandatory)
                </span>
                <Badge variant="secondary" className="text-[10px] font-black bg-indigo-100 text-indigo-800">
                  Exactly 3 Members Required
                </Badge>
              </div>

              {/* Member 1 */}
              <FormField
                control={form.control}
                name="member1"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-[11px] font-bold text-slate-600 flex items-center gap-1.5">
                      <UserCheck className="h-3.5 w-3.5 text-indigo-600" />
                      1. Committee Convener (Senior Staff / HOD)
                    </FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger className="h-10 rounded-xl border-slate-200 text-xs font-bold">
                          <SelectValue placeholder="Select Convener" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {availableMembers.map(m => (
                          <SelectItem key={m.id} value={m.id} className="text-xs">
                            {m.name || m.email} {m.employeeId ? `(${m.employeeId})` : ''}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {/* Member 2 */}
              <FormField
                control={form.control}
                name="member2"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-[11px] font-bold text-slate-600 flex items-center gap-1.5">
                      <UserCheck className="h-3.5 w-3.5 text-indigo-600" />
                      2. Inspection Member (Faculty / Department Member)
                    </FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger className="h-10 rounded-xl border-slate-200 text-xs font-bold">
                          <SelectValue placeholder="Select Inspector" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {availableMembers.map(m => (
                          <SelectItem key={m.id} value={m.id} className="text-xs">
                            {m.name || m.email} {m.employeeId ? `(${m.employeeId})` : ''}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {/* Member 3 */}
              <FormField
                control={form.control}
                name="member3"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-[11px] font-bold text-slate-600 flex items-center gap-1.5">
                      <UserCheck className="h-3.5 w-3.5 text-indigo-600" />
                      3. Accounts &amp; Tax Member (Accountant / Clerk)
                    </FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger className="h-10 rounded-xl border-slate-200 text-xs font-bold">
                          <SelectValue placeholder="Select Accounts Member" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {availableMembers.map(m => (
                          <SelectItem key={m.id} value={m.id} className="text-xs">
                            {m.name || m.email} {m.employeeId ? `(${m.employeeId})` : ''}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {/* Optional Additional Members */}
              <div className="pt-2 border-t border-slate-100 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                    Additional Committee Members (Optional)
                  </span>
                  <Badge variant="outline" className="text-[9px] font-semibold text-slate-500">
                    Up to 5 Members Allowed
                  </Badge>
                </div>

                {/* Member 4 */}
                <FormField
                  control={form.control}
                  name="member4"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-[11px] font-medium text-slate-600 flex items-center gap-1.5">
                        <UserCheck className="h-3.5 w-3.5 text-indigo-400" />
                        4. Associate Member / Subject Specialist (Optional)
                      </FormLabel>
                      <Select onValueChange={field.onChange} value={field.value || 'none'}>
                        <FormControl>
                          <SelectTrigger className="h-10 rounded-xl border-slate-200 text-xs font-medium">
                            <SelectValue placeholder="Select 4th Member (Optional)" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="none" className="text-xs text-muted-foreground italic">
                            None (3 Members Only)
                          </SelectItem>
                          {availableMembers.map(m => (
                            <SelectItem key={m.id} value={m.id} className="text-xs">
                              {m.name || m.email} {m.employeeId ? `(${m.employeeId})` : ''}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                {/* Member 5 */}
                <FormField
                  control={form.control}
                  name="member5"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-[11px] font-medium text-slate-600 flex items-center gap-1.5">
                        <UserCheck className="h-3.5 w-3.5 text-indigo-400" />
                        5. Associate Member / Independent Observer (Optional)
                      </FormLabel>
                      <Select onValueChange={field.onChange} value={field.value || 'none'}>
                        <FormControl>
                          <SelectTrigger className="h-10 rounded-xl border-slate-200 text-xs font-medium">
                            <SelectValue placeholder="Select 5th Member (Optional)" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="none" className="text-xs text-muted-foreground italic">
                            None
                          </SelectItem>
                          {availableMembers.map(m => (
                            <SelectItem key={m.id} value={m.id} className="text-xs">
                              {m.name || m.email} {m.employeeId ? `(${m.employeeId})` : ''}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </div>

            {/* Sanction Remarks */}
            <FormField
              control={form.control}
              name="sanctionRemarks"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs font-black uppercase text-slate-700">Branch Sanction Resolution Remarks</FormLabel>
                  <FormControl>
                    <Textarea
                      {...field}
                      placeholder="Add formal branch sanction resolution or purchase instructions..."
                      className="rounded-xl border-slate-200 text-xs font-medium min-h-[70px]"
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
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-black rounded-xl shadow-md gap-1.5"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>Authorize PO &amp; Send to Committee</span>
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
