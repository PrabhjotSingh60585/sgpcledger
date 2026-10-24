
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
      await updateExpenseStatus(expense.id, expense.userId, newStatus);
      await notifyBillStatus(newStatus, remarks);
    } catch (error) {
      console.error('[Bill Approval Workflow]:', error);
    }
  };

  const getActions = () => {
    if (role === 'user' && expense.status === 'Draft') {
      return <Button size="sm" onClick={() => void handleAction('With Accountant')}>Submit to Auditor</Button>;
    }
    if (['accountant', 'admin', 'executive'].includes(role) && expense.status === 'With Accountant') {
      return <div className="flex justify-end gap-2">
        <Button size="sm" onClick={() => void handleAction('With Branch Manager')}>Forward to Branch</Button>
        <Button size="sm" variant="destructive" onClick={() => void handleAction('Rejected', 'Returned / rejected during auditor review.')}>Reject</Button>
      </div>;
    }
    if (role === 'branch' && expense.status === 'With Branch Manager') {
      return <div className="flex justify-end gap-2">
        <Button size="sm" onClick={() => void handleAction('Approved')}>Approve</Button>
        <Button size="sm" variant="destructive" onClick={() => void handleAction('Rejected', 'Rejected by Branch approval authority.')}>Reject</Button>
      </div>;
    }
    if (role === 'admin' && expense.status === 'Approved') {
      return <Badge variant="outline">Approved</Badge>;
    }
    return null;
  };

  return <div className="text-right">{getActions()}</div>;
};


export const getBillApprovalColumns = (): ColumnDef<Expense>[] => [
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
