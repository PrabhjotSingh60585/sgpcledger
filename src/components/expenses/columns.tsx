'use client';

import type { ColumnDef } from '@tanstack/react-table';
import type { PurchaseOrder } from '@/lib/types';
import { useData } from '@/context/data-context';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { format } from 'date-fns';

const UserNameCell = ({ userId }: { userId: string }) => {
    const { getUserName } = useData();
    return <>{getUserName(userId)}</>;
};

export const getPurchaseOrderColumns = (
  onViewDetails: (po: PurchaseOrder) => void
): ColumnDef<PurchaseOrder>[] => [
  {
    accessorKey: 'createdAt',
    header: 'Date',
    cell: ({ row }) => format(new Date(row.original.createdAt), 'dd/MM/yyyy'),
  },
  {
    accessorKey: 'purpose',
    header: 'Purpose',
  },
  {
    id: 'items',
    header: 'Items',
    cell: ({ row }) => `${row.original.items.length} item(s)`,
  },
  {
    accessorKey: 'createdBy',
    header: 'Created By',
    cell: ({ row }) => <UserNameCell userId={row.original.createdBy} />,
  },
  {
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) => {
      const status = row.original.status;
      let variant: "default" | "secondary" | "destructive" | "outline" = "secondary";
      if (status === 'Approved') variant = 'default';
      if (status.startsWith('With')) variant = 'outline';
      if (status.startsWith('Rejected')) variant = 'destructive';
      return <Badge variant={variant}>{status}</Badge>;
    },
  },
  {
    id: 'actions',
    header: () => <div className="text-right">Actions</div>,
    cell: ({ row }) => (
      <div className="text-right">
        <Button variant="outline" size="sm" onClick={() => onViewDetails(row.original)}>
          View Details
        </Button>
      </div>
    ),
  },
];
