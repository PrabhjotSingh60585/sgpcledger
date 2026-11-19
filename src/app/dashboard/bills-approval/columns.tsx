
'use client';

import type { ColumnDef } from '@tanstack/react-table';
import type { Expense, Bill } from '@/lib/types';
import { useData } from '@/context/data-context';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { format } from 'date-fns';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import Image from 'next/image';
import { sendPurchaseOrderStatusNotificationAction } from '@/app/actions';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'decimal',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const UserNameCell = ({ userId }: { userId: string }) => {
    const { getUserName } = useData();
    return <>{getUserName(userId)}</>;
};

const BranchCell = ({ branchId }: { branchId: string }) => {
  const { branches = [], getUserName } = useData();
  const branch = branches.find((item: any) => item.id === branchId || item.branchId === branchId);
  return <div className="min-w-36"><div className="font-semibold">{branch?.name || branch?.branchName || getUserName(branchId) || 'Branch'}</div><div className="font-mono text-[10px] text-muted-foreground">{branchId || 'No branch ID'}</div></div>;
};

const AttachmentsCell = ({ expense }: { expense: Expense }) => {
  const { bills } = useData();
  const expenseBills = (bills || []).filter(b => expense.billIds.includes(b.id));

  if (expenseBills.length === 0) {
    return <Badge variant="secondary">No Attachments</Badge>;
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm">{expenseBills.length} attachment(s)</Button>
      </PopoverTrigger>
      <PopoverContent className="w-80">
        <div className="grid gap-4">
          <div className="space-y-2">
            <h4 className="font-medium leading-none">Attachments</h4>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {expenseBills.map(bill => (
              <div key={bill.id} className="relative group">
                <a href={bill.url} target="_blank" rel="noopener noreferrer">
                  <Image src={bill.url} alt={bill.fileType} width={80} height={80} className="rounded-md object-cover w-full aspect-square" />
                  <div className="absolute bottom-0 left-0 right-0 bg-black/50 text-white text-xs text-center p-1 rounded-b-md">
                    {bill.fileType}
                  </div>
                </a>
              </div>
            ))}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
};


const ActionsCell = ({ expense }: { expense: Expense }) => {
  const { currentUserRole, currentUser, currentUserProfile, allUsers, branches, updateExpenseStatus } = useData();
  const role = String(currentUserRole || '').toLowerCase();
  const billNumber = expense.billNo || `BILL-${expense.id.slice(0, 8).toUpperCase()}`;
  const branchName = (branches || []).find((branch: any) => branch.id === expense.branchId)?.name || expense.branchId || 'Branch';

  const notifyBillStatus = async (status: string, remarks?: string) => {
    const profiles = (allUsers || []) as any[];
    const creator = profiles.find((profile) => profile.uid === expense.createdBy || profile.id === expense.createdBy || profile.uid === expense.userId);
    const branchRecipients = profiles.filter((profile) =>
      String(profile.role || '').toLowerCase() === 'branch' &&
      (profile.branchId === expense.branchId || profile.branchCode === expense.branchId)
    );
    const auditorRecipients = profiles.filter((profile) =>
      ['admin', 'auditor', 'executive', 'superadmin', 'accountant'].includes(String(profile.role || '').toLowerCase())
    );
    const recipients = [creator, ...branchRecipients, ...auditorRecipients]
      .map((profile) => profile?.email || profile?.officialEmail)
      .filter((email): email is string => typeof email === 'string' && email.includes('@'));
    try {
      const result = await sendPurchaseOrderStatusNotificationAction({
        recipientEmails: recipients,
        poNumber: billNumber,
        purpose: expense.description || 'Bill / expense approval',
        totalAmount: expense.amount || 0,
        status,
        recordType: 'Bill / Expense',
        branchName,
        actorName: currentUserProfile?.name || currentUser?.email || 'SGPC Ledger user',
        remarks,
      });
      if (!result.success) console.warn('[Bill Status Notification]:', result.errors);
    } catch (error) {
      console.warn('[Bill Status Notification]:', error);
    }
  };

  const handleAction = async (newStatus: Expense['status'], remarks?: string) => {
    try {
      await updateExpenseStatus(expense.id, expense.userId, newStatus, remarks);
      if (newStatus === 'Approved') {
        try {
          const token = await currentUser?.getIdToken();
          if (!token) throw new Error('Sign in again to create the vendor bill accounting entry.');
          const response = await fetch('/api/accounting/vendor-bill', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify({ expenseId: expense.id, branchId: expense.branchId }),
          });
          const result = await response.json();
          if (!response.ok || !result.success) throw new Error(result.error || 'Vendor bill accounting could not be completed.');
          const item = result.results?.[0];
          if (item?.status === 'posted' || item?.status === 'already_posted') {
            // Bill recognition records expense and payable only. Payment is a separate bank settlement.
            console.info('[Vendor bill accounting] Expense recognized; no bank payment was recorded.');
          } else if (item?.status === 'awaiting_mapping') {
            console.warn('[Vendor bill accounting] Awaiting account mapping:', item.reason);
          } else {
            console.warn('[Vendor bill accounting] Approved bill awaiting accounting review:', item?.reason || item?.status);
          }
        } catch (accountingError) {
          console.error('[Vendor bill accounting sync]', accountingError);
        }
      }
      await notifyBillStatus(newStatus, remarks);
    } catch (error) {
      console.error('[Bill Approval Workflow]:', error);
    }
  };

  const amount = Number(expense.amount) || 0;
  const isHighValue = amount >= 5000;
  const isPrincipal = role === 'principal' || currentUserProfile?.role === 'principal';
  const isAuditorOrAdmin = ['admin', 'auditor', 'accountant'].includes(role) || ['admin', 'auditor'].includes(String(currentUserProfile?.role || ''));
  const isExecutiveRole = ['executive', 'secretary_education', 'assistant_director'].includes(role) || ['executive', 'secretary_education', 'assistant_director'].includes(String(currentUserProfile?.role || ''));

  const getActions = () => {
    if (expense.status === 'Approved') {
      return <Badge variant="default" className="bg-emerald-600 font-bold">Approved</Badge>;
    }
    if (expense.status === 'Rejected') {
      return <Badge variant="destructive" className="font-bold">Rejected</Badge>;
    }

    // Stage 1: Branch/Staff submission to Principal
    if ((role === 'user' || role === 'branch' || role === 'branch_manager' || role === 'staff') && (expense.status === 'Draft' || !expense.status)) {
      return <Button size="sm" onClick={() => void handleAction('Pending', 'Submitted for Principal verification.')}>Submit to Principal</Button>;
    }

    // Stage 2: Principal review -> forward to Auditor
    if (isPrincipal && (expense.status === 'Pending' || expense.status === 'Draft' || expense.status === 'With Principal')) {
      return (
        <div className="flex justify-end gap-2">
          <Button size="sm" className="bg-violet-600 hover:bg-violet-700 font-bold" onClick={() => void handleAction('With Accountant', 'Principal verified and forwarded to Auditor.')}>Forward to Auditor</Button>
          <Button size="sm" variant="outline" onClick={() => void handleAction('Draft', 'Returned to Branch by Principal.')}>Return</Button>
          <Button size="sm" variant="destructive" onClick={() => void handleAction('Rejected', 'Rejected by Principal.')}>Reject</Button>
        </div>
      );
    }

    // Stage 3: Auditor review
    if (isAuditorOrAdmin && (expense.status === 'With Accountant' || expense.status === 'With Auditor' || expense.status === 'Pending')) {
      if (isHighValue) {
        return (
          <div className="flex justify-end gap-2">
            <Button size="sm" className="bg-amber-600 hover:bg-amber-700 font-bold" onClick={() => void handleAction('With Secretary', 'Auditor verified bill ≥ ₹5,000. Forwarded to Secretary Education.')}>Forward to Sec. Education (&gt; ₹5k)</Button>
            <Button size="sm" variant="outline" onClick={() => void handleAction('Draft', 'Returned to Principal/Branch by Auditor.')}>Return</Button>
            <Button size="sm" variant="destructive" onClick={() => void handleAction('Rejected', 'Rejected during Auditor review.')}>Reject</Button>
          </div>
        );
      }
      return (
        <div className="flex justify-end gap-2">
          <Button size="sm" className="bg-emerald-600 hover:bg-emerald-700 font-bold" onClick={() => void handleAction('Approved', 'Auditor approved bill below ₹5,000. Secretary Education skipped.')}>Approve (&lt; ₹5k)</Button>
          <Button size="sm" variant="outline" onClick={() => void handleAction('Draft', 'Returned by Auditor.')}>Return</Button>
          <Button size="sm" variant="destructive" onClick={() => void handleAction('Rejected', 'Rejected during Auditor review.')}>Reject</Button>
        </div>
      );
    }

    // Stage 4: Secretary Education final sanction for bills > ₹5,000
    if (isExecutiveRole && (expense.status === 'With Secretary' || (isHighValue && expense.status === 'With Accountant'))) {
      return (
        <div className="flex justify-end gap-2">
          <Button size="sm" className="bg-emerald-600 hover:bg-emerald-700 font-bold" onClick={() => void handleAction('Approved', 'Final sanction granted by Secretary Education.')}>Sanction & Approve</Button>
          <Button size="sm" variant="outline" onClick={() => void handleAction('With Accountant', 'Returned to Auditor for re-verification.')}>Return</Button>
          <Button size="sm" variant="destructive" onClick={() => void handleAction('Rejected', 'Rejected by Secretary Education.')}>Reject</Button>
        </div>
      );
    }

    return <span className="text-xs text-muted-foreground italic">Awaiting assigned officer</span>;
  };

  return <div className="text-right">{getActions()}</div>;
};


export const getBillApprovalColumns = (): ColumnDef<Expense>[] => [
  {
    accessorKey: 'branchId',
    header: 'Branch / ID',
    cell: ({ row }) => <BranchCell branchId={row.original.branchId} />,
  },
  {
    accessorKey: 'description',
    header: 'Description',
  },
  {
    accessorKey: 'amount',
    header: 'Amount',
    cell: ({ row }) => currencyFormatter.format(row.original.amount),
  },
  {
    accessorKey: 'createdBy',
    header: 'Created By',
    cell: ({ row }) => <UserNameCell userId={row.original.createdBy} />,
  },
  {
    accessorKey: 'date',
    header: 'Date',
    cell: ({ row }) => format(new Date(row.original.date), 'dd/MM/yyyy'),
  },
  {
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) => {
      const status = row.original.status;
      let variant: "default" | "secondary" | "destructive" | "outline" = "secondary";
      if (status === 'Approved') variant = 'default';
      if (status.startsWith('With')) variant = 'outline';
      if (status === 'Rejected') variant = 'destructive';
      return <Badge variant={variant}>{status}</Badge>;
    },
  },
  {
      id: 'attachments',
      header: 'Attachments',
      cell: ({ row }) => <AttachmentsCell expense={row.original} />,
  },
  {
    id: 'actions',
    header: () => <div className="text-right">Actions</div>,
    cell: ({ row }) => <ActionsCell expense={row.original} />,
  }
];
