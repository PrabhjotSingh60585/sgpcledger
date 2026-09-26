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
} from '@/components/ui/alert-dialog';
import { Trash2, KeyRound, CheckCircle2, FileText, ShieldCheck, ShieldAlert } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { EmployeeDocumentsDialog } from '@/components/staff-documents/employee-documents-dialog';
import type { Employee } from '@/lib/types';

export const userManagementColumns = (
  onDelete: (memberId: string, email?: string) => void,
  onToggle2FA?: (memberId: string, enabled: boolean) => void
): ColumnDef<TeamMember>[] => [
  {
    accessorKey: 'name',
    header: 'Staff Identity',
    cell: ({ row }) => {
      const member = row.original;
      const isTemp = member.mustChangePassword || member.isTemporaryPassword;
      return (
        <div className="flex flex-col">
          <div className="flex items-center gap-2">
            <span className="font-black text-xs uppercase tracking-tight text-foreground">{member.name}</span>
            {isTemp && (
              <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30 text-[8px] uppercase font-black px-1.5 py-0">
                <KeyRound className="h-2.5 w-2.5 mr-0.5" /> Temp Key
              </Badge>
            )}
          </div>
          <span className="text-[10px] text-muted-foreground font-mono truncate">{member.email}</span>
        </div>
      );
    },
  },
  {
    accessorKey: 'role',
    header: 'Designation / Duty',
    cell: ({ row }) => (
      <Badge variant="secondary" className="font-black text-[9px] uppercase tracking-wider px-2.5 py-1">
        {row.original.role}
      </Badge>
    ),
  },
  {
    id: 'status',
    header: 'Account Status',
    cell: ({ row }) => {
      const member = row.original;
      const isTemp = member.mustChangePassword || member.isTemporaryPassword;
      return isTemp ? (
        <div className="flex items-center gap-1.5 text-amber-700 dark:text-amber-400 font-black text-[10px] uppercase">
          <KeyRound className="h-3.5 w-3.5 shrink-0 animate-pulse text-amber-500" />
          <span>Pending First Login</span>
        </div>
      ) : (
        <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-black text-[10px] uppercase">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
          <span>Permanent Active</span>
        </div>
      );
    },
  },
  {
    id: 'twoFactor',
    header: '2FA OTP',
    cell: ({ row }) => {
      const member = row.original as any;
      const is2fa = Boolean(member.twoFactorEnabled);
      return (
        <div className="flex items-center gap-2">
          {is2fa ? (
            <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 text-[9px] font-black uppercase px-2 py-0.5 gap-1 shadow-none">
              <ShieldCheck className="h-3 w-3 text-emerald-600 dark:text-emerald-400" /> Active
            </Badge>
          ) : (
            <Badge variant="outline" className="text-slate-500 dark:text-slate-400 border-slate-300 dark:border-slate-700 text-[9px] font-black uppercase px-2 py-0.5 gap-1 shadow-none">
              <ShieldAlert className="h-3 w-3 text-slate-400" /> Disabled
            </Badge>
          )}
          {onToggle2FA && (
            <Switch
              checked={is2fa}
              onCheckedChange={(checked) => onToggle2FA(member.id, checked)}
              className="scale-75 origin-left data-[state=checked]:bg-emerald-500"
              title={is2fa ? 'Click to disable 2FA OTP for this user' : 'Click to enable 2FA OTP for this user'}
            />
          )}
        </div>
      );
    },
  },
  {
    id: 'actions',
    header: () => <div className="text-right">Actions</div>,
    cell: ({ row }) => {
      const member = row.original;
      const pseudoEmployee: Employee = {
        id: member.id,
        name: member.name,
        designation: member.role || 'Staff',
        contractType: 'Regular',
        amount: 0,
        calculationSource: 'Basic Salary',
        status: 'Active',
        createdBy: member.createdBy || '',
        branchId: member.branchId || '',
        title: 'Mr.',
      };

      const isSuperAdminAccount =
        (member as any).systemRole === 'superadmin' ||
        member.id === 'prabhjotsinghmusic-superadmin' ||
        member.email === 'prabhjotsinghmsuic@gmail.com' ||
        member.email === 'prabhjotsinghmusic@gmail.com' ||
        member.email === 'prabhjotsinghmusis@gmail.com' ||
        member.email === 'prabhjotsinghmusic2@gmail.com';

      if (isSuperAdminAccount) {
        return (
          <div className="flex items-center gap-2 justify-end">
            <Badge className="bg-amber-500 text-slate-950 text-[10px] font-black uppercase px-2.5 py-1 border-none shadow-sm">
              Protected Root Authority
            </Badge>
          </div>
        );
      }

      return (
        <div className="flex items-center gap-2 justify-end">
          <EmployeeDocumentsDialog
            employee={pseudoEmployee}
            trigger={
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8 rounded-xl shadow-sm hover:border-primary hover:text-primary"
                title="View Credential Dossier"
              >
                <FileText className="h-4 w-4 text-primary" />
              </Button>
            }
          />
          <EditUserDialog member={member} />
          <EditUserPasswordDialog member={member} />
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                variant="destructive"
                size="icon"
                className="h-8 w-8 rounded-xl shadow-md active:scale-95 transition-all"
                title="Archive Account"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent className="rounded-3xl border-none shadow-2xl">
              <AlertDialogHeader>
                <AlertDialogTitle className="text-xl font-black">Archive Staff User?</AlertDialogTitle>
                <AlertDialogDescription className="font-medium text-sm">
                  This will permanently remove access for <b>{member.name}</b>. All assigned duties and audit history will remain in the logs.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel className="rounded-2xl font-bold">Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() => onDelete(member.id, member.email)}
                  className="rounded-2xl font-black bg-destructive text-white border-none shadow-lg"
                >
                  Confirm Delete
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      );
    },
  },
];
