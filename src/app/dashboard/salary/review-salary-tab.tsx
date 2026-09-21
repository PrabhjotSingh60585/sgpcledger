

'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import type { Salary, UserProfile, Employee } from '@/lib/types';
import { sendSalaryRejectionNotificationAction } from '@/app/actions';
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
import { Trash2, Send, Undo, Edit, PauseCircle, Check, X, AlertCircle, Filter, ArrowRight, Lock } from 'lucide-react';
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
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { SalaryPreviewDialog } from '@/components/salary/salary-preview-dialog';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { EditSalaryDialog } from '@/components/salary/edit-salary-dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';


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
    showCreatedBy,
    getUserName,
    isEditOnly,
}: { 
    salaries: Salary[], 
    allSalaries: Salary[],
    getEmployee: (id: string) => Employee | undefined,
    onAction: (salaryId: string, action: 'submit' | 'delete' | 'retract' | 'hold' | 'approve' | 'reject' | 'review' | 'lock' | 'edit', reason?: string) => void,
    actions: ('edit' | 'submit' | 'delete' | 'retract' | 'hold' | 'approve' | 'reject' | 'preview' | 'review' | 'lock')[],
    showCreatedBy?: boolean;
    getUserName?: (id: string) => string;
    isEditOnly?: boolean;
}) => (
    <Table>
        <TableHeader>
        <TableRow>
            {showCreatedBy && <TableHead>Created By</TableHead>}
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
            salaries.map((salary, index) => {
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
                {showCreatedBy && <TableCell>{getUserName ? getUserName(salary.createdBy) : ''}</TableCell>}
                <TableCell>{index + 1}</TableCell>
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
                        salary.status === 'pending' ? 'destructive' : 'default'
                    }>{salary.status === 'submitted' ? 'Pending Approval' : salary.status}</Badge>
                    {salary.isLocked && <Badge variant="destructive" className='ml-2'>Locked</Badge>}
                </TableCell>
                {actions.length > 0 && (
                  <TableCell className="flex justify-end gap-2">
                    {isEditOnly && <EditSalaryDialog salary={salary} />}
                    {actions.includes('preview') && employee && <SalaryPreviewDialog salary={salary} employee={employee} />}
                    {actions.includes('edit') && !isEditOnly && <EditSalaryDialog salary={salary} />}
                    {actions.includes('edit') && salary.status === 'draft' && <Button variant="outline" size="sm" onClick={() => onAction(salary.id, 'edit')}><Edit className="mr-2 h-4 w-4" /> Edit</Button>}
                    {actions.includes('approve') && (
                        <Button variant="outline" size="sm" onClick={() => onAction(salary.id, 'approve')}>
                           <Check className="mr-2 h-4 w-4" /> Approve
                        </Button>
                    )}
                     {actions.includes('review') && (
                        <Button variant="outline" size="sm" onClick={() => onAction(salary.id, 'review')}>
                            <ArrowRight className="mr-2 h-4 w-4" /> Move to Approvals
                        </Button>
                    )}
                    {actions.includes('reject') && (
                        <Button variant="destructive" size="sm" onClick={() => onAction(salary.id, 'reject')}>
                           <X className="mr-2 h-4 w-4" /> Reject
                        </Button>
                    )}
                    {actions.includes('submit') && (
                      <Button variant="outline" size="sm" onClick={() => onAction(salary.id, 'submit')}>
                        <Send className="mr-2 h-4 w-4" />
                        Submit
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
                     {actions.includes('lock') && !salary.isLocked && (
                        <AlertDialog>
                            <AlertDialogTrigger asChild>
                                <Button variant="outline" size="sm"><Lock className="mr-2 h-4 w-4" /> Lock</Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                                <AlertDialogHeader>
                                    <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                                    <AlertDialogDescription>
                                        Locking this salary will prevent it from being deleted by an admin. This action cannot be undone.
                                    </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                                    <AlertDialogAction onClick={() => onAction(salary.id, 'lock')}>Confirm Lock</AlertDialogAction>
                                </AlertDialogFooter>
                            </AlertDialogContent>
                        </AlertDialog>
                    )}
                    {actions.includes('delete') && (
                      <AlertDialog>
                          <AlertDialogTrigger asChild>
                          <Button variant="destructive" size="icon" className="h-9 w-9" disabled={salary.isLocked}>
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
            <TableCell colSpan={showCreatedBy ? 7 : 6} className="h-24 text-center">
                No salaries in this category.
            </TableCell>
            </TableRow>
        )}
        </TableBody>
    </Table>
);


export default function ReviewSalaryTab({ selectedUser, isEditOnly, navigateToTab, onEdit }: { selectedUser: UserProfile | null; isEditOnly?: boolean; navigateToTab?: (tab: string) => void; onEdit?: (salaryId: string) => void; }) {
  const { salaries, employees, currentUser, currentUserProfile, allUsers, deleteSalary, updateSalaryStatus, currentUserRole, getEntityName, getUserName, employeeGroups, deleteAllApprovedSalariesForAllUsers, updateAllDraftsToReview, deleteAllDraftSalaries, lockSalary } = useData();
  const { toast } = useToast();
  const isAdmin = currentUserRole === 'admin';
  const isFinalApprover = (currentUserProfile?.role as string) === 'final-approver';
  const [groupFilter, setGroupFilter] = React.useState('all');

  const getEmployee = (employeeId: string) => {
    return employees.find(e => e.id === employeeId);
  };
  
  const userSalaries = React.useMemo(() => {
    let records = salaries || [];
    // Filter by selected user if admin has chosen one
    if (isAdmin) {
        if (selectedUser) {
            records = records.filter(s => s.createdBy === selectedUser.uid);
        }
    } else {
        // Non-admin view (includes final-approver)
        records = (salaries || []).filter(s => s.createdBy === currentUser?.uid);
    }
    
    // Filter by group if a group is selected
    if (groupFilter !== 'all') {
        if (groupFilter === 'unassigned') {
            const assignedEmployeeIds = employees.filter(e => e.groupId).map(e => e.id);
            records = records.filter(s => !assignedEmployeeIds.includes(s.employeeId));
        } else {
            const employeeIdsInGroup = employees.filter(e => e.groupId === groupFilter).map(e => e.id);
            records = records.filter(s => employeeIdsInGroup.includes(s.employeeId));
        }
    }

    // Sort by employee serial number
    return records.sort((a,b) => {
        const empA = getEmployee(a.employeeId);
        const empB = getEmployee(b.employeeId);
        return (empA?.srNo || 9999) - (empB?.srNo || 9999);
    });
    
  }, [salaries, currentUser, isAdmin, selectedUser, groupFilter, employees]);


  const draftSalaries = React.useMemo(() => userSalaries.filter(s => s.status === 'draft' || s.status === 'review'), [userSalaries]);
  const submittedSalaries = React.useMemo(() => userSalaries.filter(s => s.status === 'submitted'), [userSalaries]);
  const approvedSalaries = React.useMemo(() => userSalaries.filter(s => s.status === 'approved'), [userSalaries]);
  const pendingSalaries = React.useMemo(() => userSalaries.filter(s => s.status === 'pending'), [userSalaries]);

  const handleAction = (salaryId: string, action: 'submit' | 'delete' | 'retract' | 'hold' | 'approve' | 'reject' | 'review' | 'lock' | 'edit', reason?: string) => {
      if (action === 'edit' && onEdit) {
        onEdit(salaryId);
      } else if (action === 'review') {
          updateSalaryStatus(salaryId, 'review');
          toast({ title: 'Moved for Review', description: 'Salary record has been moved to the Approvals tab.' });
      } else if (action === 'submit') {
          updateSalaryStatus(salaryId, 'submitted');
          toast({ title: 'Submitted', description: 'Salary record has been submitted for approval.' });
      } else if (action === 'delete') {
          deleteSalary(salaryId);
          toast({ title: 'Deleted', description: 'Salary record has been deleted.' });
      } else if (action === 'retract') {
          updateSalaryStatus(salaryId, 'draft');
          toast({ title: 'Retracted', description: 'Salary record has been moved back to drafts.' });
      } else if (action === 'hold') {
          if (reason) {
              const salary = salaries.find(s => s.id === salaryId);
              if (salary) {
                  updateSalaryStatus(salaryId, 'pending', { pendingReason: reason, cl: 0, ml: 0, lwp: salary.totalDays });
                  toast({ title: 'On Hold', description: 'Salary has been put on hold and attendance zeroed out.' });
              }
          }
      } else if (action === 'approve') {
          updateSalaryStatus(salaryId, 'approved');
          toast({ title: 'Approved', description: 'Salary has been approved.' });
      } else if (action === 'reject') {
          const sal = (salaries || []).find(s => s.id === salaryId);
          const emp = sal ? (employees || []).find(e => e.id === sal.employeeId) : null;
          updateSalaryStatus(salaryId, 'draft');

          const linkedUser = allUsers?.find(u => 
            (emp?.id && u.employeeId === emp.id) || 
            ((emp as any)?.userId && u.uid === (emp as any)?.userId) || 
            (emp?.name && u.name?.trim().toLowerCase() === emp.name?.trim().toLowerCase())
          );
          const targetEmail = emp?.officialEmail || emp?.personalEmail || emp?.email || linkedUser?.email;
          if (targetEmail && sal && emp) {
            sendSalaryRejectionNotificationAction({
              employeeName: emp.name,
              employeeCode: String(emp.srNo || 'N/A'),
              recipientEmail: targetEmail,
              month: sal.month,
              year: sal.year,
              netSalary: Number(sal.netSalary) || 0,
              reason: reason || 'Audit discrepancy identified. Sent back to drafts for correction.',
              reviewerName: currentUserProfile?.displayName || currentUser?.displayName || 'Institutional Audit Desk',
              branchName: currentUserProfile?.branchId || 'Institutional Branch',
            }).catch(console.warn);
          }
          toast({ variant: 'destructive', title: 'Rejected', description: `Salary sent back to drafts${targetEmail ? ` & email alert sent to ${emp?.name}` : ''}.` });
      } else if (action === 'lock') {
          lockSalary(salaryId);
          toast({ title: 'Locked', description: 'Salary record has been locked.' });
      }
  };
  
  if (isAdmin) {
    const actionsForApproved: ("delete" | "submit" | "review" | "preview" | "approve" | "reject" | "edit" | "hold" | "retract" | "lock")[] = currentUser?.uid === '8zH7VYp5CzOTFTowKJiwcPf9f023' ? ['preview', 'delete'] : ['preview'];
    return (
        <Card>
            <CardHeader>
                <div className='flex flex-col sm:flex-row sm:items-center sm:justify-between'>
                    <div>
                        <CardTitle>Salary Records Status</CardTitle>
                        <CardDescription>
                        Review salary records submitted by all users across all statuses.
                        </CardDescription>
                    </div>
                     <div className="flex items-center gap-2 mt-4 sm:mt-0">
                        <Filter className="h-4 w-4 text-muted-foreground" />
                        <label className="text-sm font-medium">Filter by Group</label>
                        <Select onValueChange={setGroupFilter} value={groupFilter}>
                            <SelectTrigger className="w-48">
                                <SelectValue placeholder="Select Group" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">All Groups</SelectItem>
                                {employeeGroups.map(g => (
                                    <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                </div>
            </CardHeader>
            <CardContent>
                <Accordion type="multiple" defaultValue={['pending-approval']} className="w-full">
                    <AccordionItem value="pending-approval">
                        <AccordionTrigger>
                            <div className='flex items-center gap-2'>
                                <h3 className='text-lg font-semibold'>Pending Approval</h3>
                                <Badge variant="secondary">{submittedSalaries.length}</Badge>
                            </div>
                        </AccordionTrigger>
                        <AccordionContent>
                           <SalaryTable 
                                salaries={submittedSalaries} 
                                allSalaries={salaries}
                                getEmployee={getEmployee} 
                                onAction={handleAction} 
                                actions={['preview', 'approve', 'reject', 'edit', 'retract']} 
                                showCreatedBy={true}
                                getUserName={getUserName}
                            />
                        </AccordionContent>
                    </AccordionItem>
                    <AccordionItem value="approved">
                        <div className="flex items-center">
                            <AccordionTrigger className="flex-1">
                                <div className='flex items-center gap-2'>
                                    <h3 className='text-lg font-semibold'>Approved</h3>
                                    <Badge variant="default">{approvedSalaries.length}</Badge>
                                </div>
                            </AccordionTrigger>
                            {approvedSalaries.length > 0 && currentUser?.uid === '8zH7VYp5CzOTFTowKJiwcPf9f023' && (
                                <AlertDialog>
                                    <AlertDialogTrigger asChild>
                                        <Button variant="destructive" size="sm" className="mr-4" onClick={(e) => e.stopPropagation()}>
                                            <Trash2 className="mr-2 h-4 w-4" /> Delete All
                                        </Button>
                                    </AlertDialogTrigger>
                                    <AlertDialogContent>
                                        <AlertDialogHeader>
                                            <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
                                            <AlertDialogDescription>
                                                This will permanently delete all {approvedSalaries.length} approved salary records from all users that are not locked. This action cannot be undone.
                                            </AlertDialogDescription>
                                        </AlertDialogHeader>
                                        <AlertDialogFooter>
                                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                                            <AlertDialogAction onClick={deleteAllApprovedSalariesForAllUsers}>Delete All Unlocked</AlertDialogAction>
                                        </AlertDialogFooter>
                                    </AlertDialogContent>
                                </AlertDialog>
                            )}
                        </div>
                        <AccordionContent>
                           <SalaryTable 
                                salaries={approvedSalaries} 
                                allSalaries={salaries}
                                getEmployee={getEmployee} 
                                onAction={handleAction} 
                                actions={actionsForApproved}
                                showCreatedBy={true}
                                getUserName={getUserName}
                            />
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
                           <SalaryTable 
                                salaries={pendingSalaries} 
                                allSalaries={salaries}
                                getEmployee={getEmployee} 
                                onAction={handleAction} 
                                actions={['retract', 'delete']} 
                                showCreatedBy={true}
                                getUserName={getUserName}
                            />
                        </AccordionContent>
                    </AccordionItem>
                     <AccordionItem value="drafts">
                        <AccordionTrigger>
                            <div className='flex items-center gap-2'>
                                <h3 className='text-lg font-semibold'>User Drafts</h3>
                                <Badge variant="outline">{draftSalaries.length}</Badge>
                            </div>
                        </AccordionTrigger>
                        <AccordionContent>
                           <SalaryTable 
                                salaries={draftSalaries} 
                                allSalaries={salaries}
                                getEmployee={getEmployee} 
                                onAction={handleAction} 
                                actions={['preview', 'delete']} 
                                showCreatedBy={true}
                                getUserName={getUserName}
                            />
                        </AccordionContent>
                    </AccordionItem>
                </Accordion>
            </CardContent>
        </Card>
    );
  }

  // Final Approver or Normal User
  const actionsForDrafts: ("delete" | "submit" | "review" | "preview" | "approve" | "reject" | "edit" | "hold" | "retract" | "lock")[] = (isFinalApprover && isEditOnly) ? ['edit', 'delete', 'review'] : ['edit', 'review', 'delete'];

  return (
    <Card>
      <CardHeader>
          <div className='flex flex-col sm:flex-row sm:items-center sm:justify-between'>
              <div>
                  <CardTitle>Draft Salaries</CardTitle>
                  <CardDescription>
                    {isEditOnly ? "Make corrections to salary drafts. When you are ready, proceed to Approvals." : "Review salary drafts, track pending approvals, and view approved records."}
                  </CardDescription>
              </div>
              <div className="flex items-center gap-2 mt-4 sm:mt-0">
                  {isEditOnly && navigateToTab && (
                    <Button onClick={() => navigateToTab('final-submit')}>
                        Proceed to Final Submit <ArrowRight className="ml-2 h-4 w-4" />
                    </Button>
                  )}
                  <Filter className="h-4 w-4 text-muted-foreground" />
                  <label className="text-sm font-medium">Filter by Group</label>
                  <Select onValueChange={setGroupFilter} value={groupFilter}>
                      <SelectTrigger className="w-48">
                          <SelectValue placeholder="Select Group" />
                      </SelectTrigger>
                      <SelectContent>
                          <SelectItem value="all">All Groups</SelectItem>
                          <SelectItem value="unassigned">Unassigned</SelectItem>
                          {employeeGroups.map(g => (
                              <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>
                          ))}
                      </SelectContent>
                  </Select>
              </div>
          </div>
      </CardHeader>
      <CardContent>
        <Accordion type="multiple" defaultValue={['drafts']} className="w-full">
            <AccordionItem value="drafts">
                <div className="flex items-center">
                    <AccordionTrigger className="flex-1">
                        <div className='flex items-center gap-2'>
                            <h3 className='text-lg font-semibold'>Drafts & Items for Review</h3>
                            <Badge variant="outline">{draftSalaries.length}</Badge>
                        </div>
                    </AccordionTrigger>
                    {draftSalaries.length > 0 && (
                        <div className='flex items-center gap-2 mr-4'>
                            <Button size="sm" variant="outline" onClick={updateAllDraftsToReview}>
                                <Send className='mr-2 h-4 w-4' /> Move All to Approvals
                            </Button>
                             <AlertDialog>
                                <AlertDialogTrigger asChild>
                                    <Button variant="destructive" size="sm">
                                        <Trash2 className="mr-2 h-4 w-4" /> Delete All Drafts
                                    </Button>
                                </AlertDialogTrigger>
                                <AlertDialogContent>
                                    <AlertDialogHeader>
                                        <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
                                        <AlertDialogDescription>
                                            This will permanently delete all {draftSalaries.length} draft salary records. Records needing review will not be deleted.
                                        </AlertDialogDescription>
                                    </AlertDialogHeader>
                                    <AlertDialogFooter>
                                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                                        <AlertDialogAction onClick={() => deleteAllDraftSalaries(currentUser!.uid)}>Delete All Drafts</AlertDialogAction>
                                    </AlertDialogFooter>
                                </AlertDialogContent>
                            </AlertDialog>
                        </div>
                    )}
                </div>
                <AccordionContent>
                    <p className='text-sm text-muted-foreground mb-4'>{isEditOnly ? "These are salary records you can edit." : "Salaries you have created but not yet submitted. You can edit, move for approval, or delete these."}</p>
                    <SalaryTable salaries={draftSalaries} allSalaries={salaries} getEmployee={getEmployee} onAction={handleAction} actions={actionsForDrafts} showCreatedBy={false} isEditOnly={isEditOnly}/>
                </AccordionContent>
            </AccordionItem>
        </Accordion>
      </CardContent>
    </Card>
  );
}
