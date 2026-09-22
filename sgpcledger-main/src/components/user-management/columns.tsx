'use client';

import type { ColumnDef } from '@tanstack/react-table';
import type { TeamMember } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { EditUserDialog } from '@/components/user-management/edit-user-dialog';
import { EditUserPasswordDialog } from '@/components/user-management/edit-user-password-dialog';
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
} from "@/components/ui/alert-dialog"
import { Trash2 } from 'lucide-react';

export const userManagementColumns = (onDelete: (memberId: string) => void): ColumnDef<TeamMember>[] => [
  {
    accessorKey: 'name',
    header: 'Full Name',
  },
  {
    accessorKey: 'email',
    header: 'Email',
  },
  {
    accessorKey: 'role',
    header: 'Designation / Title',
  },
  {
    id: 'actions',
    header: () => <div className="text-right">Actions</div>,
    cell: ({ row }) => {
        const member = row.original;
        return (
            <div className='flex items-center gap-2 justify-end'>
                <EditUserDialog member={member} />
                <EditUserPasswordDialog member={member} />
                 <AlertDialog>
                    <AlertDialogTrigger asChild>
                    <Button variant="destructive" size="icon" className="h-8 w-8 rounded-xl shadow-md active:scale-95 transition-all">
                        <Trash2 className="h-4 w-4" />
                    </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent className="rounded-3xl border-none shadow-2xl">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="text-xl font-black">Purge User Access?</AlertDialogTitle>
                        <AlertDialogDescription className="font-medium text-sm">
                        Permanently remove institutional access for "{member.name}".
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel className="rounded-2xl font-bold">Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={() => onDelete(member.id)} className="rounded-2xl font-black bg-destructive text-white border-none shadow-lg">Confirm Delete</AlertDialogAction>
                    </AlertDialogFooter>
                    </AlertDialogContent>
                </AlertDialog>
            </div>
        )
    },
  },
];
