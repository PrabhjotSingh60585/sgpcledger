
'use client';

import type { ColumnDef } from '@tanstack/react-table';
import type { Expense, Bill } from '@/lib/types';
import { useData } from '@/context/data-context';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { format } from 'date-fns';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import Image from 'next/image';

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
  const { currentUserRole, updateExpenseStatus } = useData();

  const handleAction = (newStatus: any) => {
    // In a real app, this would call a function in useData context
    // updateExpenseStatus(expense.id, expense.userId, newStatus);
    console.log(`Action: ${newStatus} on expense ${expense.id}`);
  };

  // Placeholder for real action buttons
  const getActions = () => {
    switch (currentUserRole as string) {
      case 'user':
        if ((expense.status as string) === 'Draft') return <Button size="sm" onClick={() => handleAction('With Storekeeper')}>Submit to Storekeeper</Button>;
        return null;
      case 'storekeeper':
        if ((expense.status as string) === 'With Storekeeper') return <Button size="sm" onClick={() => handleAction('With Accountant')}>Submit to Accountant</Button>;
        return null;
      case 'accountant':
        if ((expense.status as string) === 'With Accountant') return <Button size="sm" onClick={() => handleAction('With Branch Manager')}>Forward to Branch</Button>;
        return null;
      case 'branch':
        if ((expense.status as string) === 'With Branch Manager') return <Button size="sm" onClick={() => handleAction('With Admin')}>Submit to Admin</Button>;
        return null;
      case 'admin':
        if ((expense.status as string) === 'With Admin') return <Button size="sm" onClick={() => handleAction('Approved')}>Approve</Button>;
        return null;
      default:
        return null;
    }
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
