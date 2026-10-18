
'use client';

import type { ColumnDef } from '@tanstack/react-table';
import type { PurchasePermission } from '@/lib/types';
import { useData } from '@/context/data-context';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { format } from 'date-fns';
import { Edit, Trash2 } from 'lucide-react';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { EditPurchasePermissionDialog } from './edit-purchase-permission-dialog';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
    style: 'decimal',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });

export const getPermissionsColumns = ({ onDelete }: { onDelete: (permissionId: string) => void }): ColumnDef<PurchasePermission>[] => {
  const GrantNameCell = ({ grantId }: { grantId: string }) => {
    const { getEntityName } = useData();
    return <>{getEntityName(grantId)}</>;
  };
  GrantNameCell.displayName = 'GrantNameCell';
  
  const ActionsCell = ({ row }: { row: { original: PurchasePermission } }) => {
    const permission = row.original;
    return (
      <div className="text-right flex items-center justify-end gap-2">
        <EditPurchasePermissionDialog permission={permission} />
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="destructive" size="icon"><Trash2 className="h-4 w-4" /></Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader><AlertDialogTitle>Are you sure?</AlertDialogTitle><AlertDialogDescription>This will permanently delete this purchase permission.</AlertDialogDescription></AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={() => onDelete(permission.id)}>Delete</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    );
  };
  ActionsCell.displayName = 'ActionsCell';
  
  return [
    {
      accessorKey: 'permissionDate',
      header: 'Date',
      cell: ({ row }) => format(new Date(row.original.permissionDate), 'dd/MM/yyyy'),
    },
    {
      accessorKey: 'grantId',
      header: 'Grant',
      cell: ({ row }) => <GrantNameCell grantId={row.original.grantId} />,
    },
    {
      accessorKey: 'purpose',
      header: 'Purpose / Requester',
      cell: ({ row }) => (
        <div>
          <div className="font-semibold text-xs text-foreground max-w-[200px] truncate">{row.original.purpose || 'Institutional Requisition'}</div>
          <div className="text-[10px] text-muted-foreground">{row.original.requestedByName || 'Branch Staff'}</div>
        </div>
      ),
    },
    {
      accessorKey: 'totalAmount',
      header: () => <div className="text-right">Total Amount</div>,
      cell: ({ row }) => <div className="text-right font-mono font-bold">{currencyFormatter.format(row.original.totalAmount)}</div>,
    },
    {
      accessorKey: 'utilizedAmount',
      header: () => <div className="text-right">Utilized</div>,
      cell: ({ row }) => <div className="text-right font-mono text-muted-foreground">{currencyFormatter.format(row.original.utilizedAmount)}</div>,
    },
    {
      id: 'balance',
      header: () => <div className="text-right">Unspent Balance</div>,
      cell: ({ row }) => {
        const balance = row.original.totalAmount - row.original.utilizedAmount;
        return <div className="text-right font-mono font-bold text-emerald-600">{currencyFormatter.format(balance)}</div>;
      },
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ row }) => {
        const st = row.original.status;
        const color = st === 'Approved' ? 'bg-emerald-100 text-emerald-800' :
          st === 'Pending' ? 'bg-amber-100 text-amber-800' :
          st === 'Utilized' ? 'bg-blue-100 text-blue-800' : 'bg-rose-100 text-rose-800';
        return <Badge className={color}>{st}</Badge>;
      },
    },
    {
      id: 'actions',
      header: () => <div className="text-right">Actions</div>,
      cell: ActionsCell,
    },
  ];
};
