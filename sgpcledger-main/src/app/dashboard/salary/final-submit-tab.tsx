

'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import type { Salary, UserProfile, Employee } from '@/lib/types';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Trash2, Send, PauseCircle, Undo, AlertCircle } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { SalaryPreviewDialog } from '@/components/salary/salary-preview-dialog';
import { Tooltip, TooltipProvider, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';


const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'decimal',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

function HoldSalaryDialog({ salary, onConfirm }: { salary: Salary, onConfirm: (reason: string) => void }) {
    const [reason, setReason] = React.useState('');
    const [open, setOpen] = React.useState(false);

    const handleConfirm = () => {
        onConfirm(reason);
        setOpen(false);
        setReason('');
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button variant="outline" size="sm">
                    <PauseCircle className="mr-2 h-4 w-4" />
                    Hold
                </Button>
            </DialogTrigger>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Hold Salary</DialogTitle>
                    <DialogDescription>
                        Place this salary on hold. It will be moved to the "On Hold" section and attendance will be zeroed out.
                    </DialogDescription>
                </DialogHeader>
                <div className="grid gap-4 py-4">
                    <div className="grid gap-2">
                        <Label htmlFor="hold-reason">Reason for Holding</Label>
                        <Textarea
                            id="hold-reason"
                            value={reason}
                            onChange={(e) => setReason(e.target.value)}
                            placeholder="e.g., Awaiting SGPC permission for this employee."
                        />
                    </div>
                </div>
                <DialogFooter>
                    <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
                    <Button onClick={handleConfirm} disabled={!reason}>Confirm Hold</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

const SalaryTable = ({ 
    salaries, 
    allSalaries,
    getEmployee, 
    onAction,
    actions,
}: { 
    salaries: Salary[], 
    allSalaries: Salary[],
    getEmployee: (id: string) => Employee | undefined,
    onAction: (salaryId: string, action: 'submit' | 'delete' | 'retract' | 'hold', reason?: string) => void,
    actions: ('submit' | 'delete' | 'retract' | 'hold' | 'preview')[],
}) => (
    <Table>
        <TableHeader>
            <TableRow>
                <TableHead>Sr. No.</TableHead>
                <TableHead>Employee</TableHead>
                <TableHead>Month/Year</TableHead>
                <TableHead className='text-right'>Net Salary</TableHead>
                <TableHead>Status</TableHead>
                {actions.length > 0 && <TableHead className="text-right">Actions</TableHead>}
            </TableRow>
        </TableHeader>
        <TableBody>
            {salaries.length > 0 ? (
                salaries.map(salary => {
                    const employee = getEmployee(salary.employeeId);
                     const prevMonth = salary.month === 1 ? 12 : salary.month - 1;
                    const prevYear = salary.month === 1 ? salary.year - 1 : salary.year;
                    const previousSalary = allSalaries.find(s => 
                        s.employeeId === salary.employeeId && 
                        s.month === prevMonth && 
                        s.year === prevYear &&
                        s.status === 'approved'
                    );

                    const netSalary = salary.netSalary || 0;
                    const prevNetSalary = previousSalary?.netSalary || 0;
                    const difference = netSalary - prevNetSalary;
                    const percentageChange = prevNetSalary > 0 ? (difference / prevNetSalary) * 100 : 0;
                    
                    return (
                        <TableRow key={salary.id}>
                            <TableCell>{employee?.srNo}</TableCell>
                            <TableCell>
                                <p>{employee?.name || 'Unknown'}</p>
                                {salary.status === 'pending' && salary.pendingReason && (
                                    <p className='text-xs text-muted-foreground'>Reason: {salary.pendingReason}</p>
                                )}
                            </TableCell>
                            <TableCell>{salary.month}/{salary.year}</TableCell>
                            <TableCell className='text-right font-semibold'>
                                {salary.status === 'pending' && salary.pendingReason ? (
                                    <span className="text-destructive text-xs italic font-normal">{salary.pendingReason}</span>
                                ) : (
                                     <div className="flex items-center justify-end gap-2">
                                        {currencyFormatter.format(netSalary)}
                                        {previousSalary && difference !== 0 && (
                                            <TooltipProvider>
                                                <Tooltip>
                                                    <TooltipTrigger>
                                                        <AlertCircle className="h-4 w-4 text-amber-500" />
                                                    </TooltipTrigger>
                                                    <TooltipContent>
                                                        <p>Previous: {currencyFormatter.format(prevNetSalary)}</p>
                                                        <p>Change: {currencyFormatter.format(difference)} ({percentageChange.toFixed(1)}%)</p>
                                                    </TooltipContent>
                                                </Tooltip>
                                            </TooltipProvider>
                                        )}
                                    </div>
                                )}
                            </TableCell>
                            <TableCell>
                                <Badge variant={
                                    salary.status === 'draft' || salary.status === 'review' ? 'outline' :
                                    salary.status === 'submitted' ? 'secondary' :
                                    salary.status === 'approved' ? 'default' : 
                                    salary.status === 'pending' ? 'destructive' : 'destructive'
                                }>{salary.status === 'submitted' ? 'Pending Approval' : salary.status}</Badge>
                            </TableCell>
                            {actions.length > 0 && (
                                <TableCell className="flex justify-end gap-2">
                                     {actions.includes('preview') && employee && <SalaryPreviewDialog salary={salary} employee={employee} />}
                                    {actions.includes('submit') && (
                                        <Button variant="outline" size="sm" onClick={() => onAction(salary.id, 'submit')}>
                                            <Send className="mr-2 h-4 w-4" />
                                            Submit for Approval
                                        </Button>
                                    )}
                                     {actions.includes('hold') && (
                                       <HoldSalaryDialog salary={salary} onConfirm={(reason) => onAction(salary.id, 'hold', reason)} />
                                    )}
                                    {actions.includes('retract') && (
                                        <Button variant="outline" size="sm" onClick={() => onAction(salary.id, 'retract')}>
                                            <Undo className="mr-2 h-4 w-4" />
                                            To Drafts
                                        </Button>
                                    )}
                                    {actions.includes('delete') && (
                                        <AlertDialog>
                                            <AlertDialogTrigger asChild>
                                            <Button variant="destructive" size="icon" className="h-9 w-9">
                                                <Trash2 className="h-4 w-4" />
                                            </Button>
                                            </AlertDialogTrigger>
                                            <AlertDialogContent>
                                                <AlertDialogHeader>
                                                    <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                                                    <AlertDialogDescription>
                                                    This will permanently delete this salary record. This action cannot be undone.
                                                    </AlertDialogDescription>
                                                </AlertDialogHeader>
                                                <AlertDialogFooter>
                                                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                                                    <AlertDialogAction onClick={() => onAction(salary.id, 'delete')}>Delete</AlertDialogAction>
                                                </AlertDialogFooter>
                                            </AlertDialogContent>
                                        </AlertDialog>
                                    )}
                                </TableCell>
                            )}
                        </TableRow>
                    )
                })
            ) : (
                <TableRow>
                    <TableCell colSpan={6} className="h-24 text-center">
                        No salaries in this category.
                    </TableCell>
                </TableRow>
            )}
        </TableBody>
    </Table>
);


export default function FinalSubmitTab({ navigateToTab }: { navigateToTab: (tab: string) => void; }) {
  const { salaries, employees, currentUser, currentUserProfile, currentUserRole, deleteSalary, updateSalaryStatus } = useData();
  const { toast } = useToast();

  const userSalaries = React.useMemo(() => {
    let relevantSalaries = salaries || [];
    const isBabaAjapalUser = (currentUser?.email?.toLowerCase() === 'babaajapalsingh@gmail.com') || (currentUserProfile?.email?.toLowerCase() === 'babaajapalsingh@gmail.com');
    if (currentUserRole !== 'admin' || isBabaAjapalUser) {
        relevantSalaries = relevantSalaries.filter(s => 
            s.createdBy === currentUser?.uid || 
            s.branchId === currentUserProfile?.branchId || 
            s.branchId === 'babaajapalsingh@gmail.com' ||
            (isBabaAjapalUser && (s.branchId === 'babaajapalsingh@gmail.com' || s.createdBy === currentUser?.uid))
        );
    }
    return relevantSalaries.sort((a, b) => (employees.find(e => e.id === a.employeeId)?.srNo || 9999) - (employees.find(e => e.id === b.employeeId)?.srNo || 9999));
  }, [salaries, currentUser, currentUserRole, currentUserProfile, employees]);
  
  const draftSalaries = React.useMemo(() => userSalaries.filter(s => s.status === 'draft'), [userSalaries]);
  const reviewSalaries = React.useMemo(() => userSalaries.filter(s => s.status === 'review'), [userSalaries]);
  const submittedSalaries = React.useMemo(() => userSalaries.filter(s => s.status === 'submitted'), [userSalaries]);
  const approvedSalaries = React.useMemo(() => userSalaries.filter(s => s.status === 'approved'), [userSalaries]);
  const pendingSalaries = React.useMemo(() => userSalaries.filter(s => s.status === 'pending'), [userSalaries]);
  
  const getEmployee = (employeeId: string) => {
    return employees.find(e => e.id === employeeId);
  };
  
  const handleAction = (salaryId: string, action: 'submit' | 'delete' | 'retract' | 'hold', reason?: string) => {
      if (action === 'submit') {
          updateSalaryStatus(salaryId, 'submitted');
          toast({ title: 'Submitted', description: 'Salary record has been submitted for approval.' });
      } else if (action === 'delete') {
          deleteSalary(salaryId);
          toast({ title: 'Deleted', description: 'Salary record has been deleted.' });
      } else if (action === 'retract') {
        updateSalaryStatus(salaryId, 'draft');
        toast({ title: 'Retracted', description: 'Salary record has been moved back to drafts for editing.' });
      } else if (action === 'hold') {
          const salary = salaries.find(s => s.id === salaryId);
          if (salary && reason) {
              updateSalaryStatus(salaryId, 'pending', { pendingReason: reason });
              toast({ title: 'On Hold', description: 'Salary has been put on hold.' });
          }
      }
  };
  
  const isFinalApprover = (currentUserProfile?.role as string) === 'final-approver';

  if (isFinalApprover) {
    // Simplified view for final approver
     return (
        <Card>
            <CardHeader>
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <CardTitle>Approvals</CardTitle>
                        <CardDescription>
                        Review and approve salaries. You can also place them on hold or reject them.
                        </CardDescription>
                    </div>
                </div>
            </CardHeader>
            <CardContent>
                <Accordion type="multiple" defaultValue={['ready-to-submit']} className="w-full">
                    <AccordionItem value="ready-to-submit">
                        <AccordionTrigger>
                            <div className='flex items-center gap-2'>
                                <h3 className='text-lg font-semibold'>Ready for Approval</h3>
                                <Badge variant="secondary">{reviewSalaries.length}</Badge>
                            </div>
                        </AccordionTrigger>
                        <AccordionContent>
                            <SalaryTable salaries={reviewSalaries} allSalaries={salaries} getEmployee={getEmployee} onAction={handleAction} actions={['submit', 'hold', 'delete', 'retract']} />
                        </AccordionContent>
                    </AccordionItem>
                </Accordion>
            </CardContent>
        </Card>
     )
  }

  // Full view for regular users
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between">
            <div>
                <CardTitle>Approvals and Status</CardTitle>
                <CardDescription>
                  Submit records for approval or review the status of past submissions.
                </CardDescription>
            </div>
        </div>
      </CardHeader>
      <CardContent>
         <Accordion type="multiple" defaultValue={['ready-to-submit']} className="w-full">
            <AccordionItem value="ready-to-submit">
                <AccordionTrigger>
                    <div className='flex items-center gap-2'>
                        <h3 className='text-lg font-semibold'>Ready for Approval</h3>
                        <Badge variant="secondary">{reviewSalaries.length}</Badge>
                    </div>
                </AccordionTrigger>
                <AccordionContent>
                    <SalaryTable salaries={reviewSalaries} allSalaries={salaries} getEmployee={getEmployee} onAction={handleAction} actions={['submit', 'hold', 'delete', 'retract']} />
                </AccordionContent>
            </AccordionItem>
            <AccordionItem value="drafts">
                <AccordionTrigger>
                    <div className='flex items-center gap-2'>
                        <h3 className='text-lg font-semibold'>Drafts</h3>
                        <Badge variant="outline">{draftSalaries.length}</Badge>
                    </div>
                </AccordionTrigger>
                <AccordionContent>
                    <SalaryTable salaries={draftSalaries} allSalaries={salaries} getEmployee={getEmployee} onAction={handleAction} actions={['submit', 'delete']} />
                </AccordionContent>
            </AccordionItem>
            <AccordionItem value="pending-approval">
                <AccordionTrigger>
                     <div className='flex items-center gap-2'>
                        <h3 className='text-lg font-semibold'>Pending Approval</h3>
                        <Badge variant="secondary">{submittedSalaries.length}</Badge>
                    </div>
                </AccordionTrigger>
                <AccordionContent>
                    <p className='text-sm text-muted-foreground mb-4'>Salaries you have submitted and are waiting for an admin to approve. You can retract them back to drafts if needed.</p>
                    <SalaryTable salaries={submittedSalaries} allSalaries={salaries} getEmployee={getEmployee} onAction={handleAction} actions={['retract', 'hold']} />
                </AccordionContent>
            </AccordionItem>
            <AccordionItem value="on-hold">
                <AccordionTrigger>
                     <div className='flex items-center gap-2'>
                        <h3 className='text-lg font-semibold'>On Hold</h3>
                        <Badge variant="destructive">{pendingSalaries.length}</Badge>
                    </div>
                </AccordionTrigger>
                <AccordionContent>
                    <p className='text-sm text-muted-foreground mb-4'>Salaries that are manually on hold. You can move them back to drafts or delete them.</p>
                    <SalaryTable salaries={pendingSalaries} allSalaries={salaries} getEmployee={getEmployee} onAction={handleAction} actions={['retract', 'delete']} />
                </AccordionContent>
            </AccordionItem>
             <AccordionItem value="approved">
                <AccordionTrigger>
                     <div className='flex items-center gap-2'>
                        <h3 className='text-lg font-semibold'>Approved Salaries</h3>
                        <Badge>{approvedSalaries.length}</Badge>
                    </div>
                </AccordionTrigger>
                <AccordionContent>
                    <p className='text-sm text-muted-foreground mb-4'>These salaries have been approved by an administrator and are final. No further actions can be taken.</p>
                    <SalaryTable salaries={approvedSalaries} allSalaries={salaries} getEmployee={getEmployee} onAction={handleAction} actions={['preview']} />
                </AccordionContent>
            </AccordionItem>
        </Accordion>
      </CardContent>
    </Card>
  );
}
