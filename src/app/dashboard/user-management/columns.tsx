'use client';

import type { ColumnDef } from '@tanstack/react-table';
import Link from 'next/link';
import type { Branch, Employee, TeamMember } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { EditUserDialog } from '@/components/user-management/edit-user-dialog';
import { EditUserPasswordDialog } from '@/components/user-management/edit-user-password-dialog';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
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
import { Trash2, KeyRound, CheckCircle2, FileText, ShieldCheck, ShieldAlert, Link2, Search, UserX, UserCheck, Lock } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { EmployeeDocumentsDialog } from '@/components/staff-documents/employee-documents-dialog';
import { BranchBoundariesDialog } from '@/app/dashboard/user-management/permissions-tab';
import { useToast } from '@/hooks/use-toast';
import * as React from 'react';

function StaffDossierLinkDialog({
  member,
  employees,
  branches,
  currentUserRole,
  currentUserBranchId,
  onLink,
}: {
  member: TeamMember & {
    systemRole?: string;
    linkedEmployeeDocId?: string;
    employeeId?: string;
    branchCode?: string;
    verificationStatus?: string;
    verificationRemarks?: string;
  };
  employees: Employee[];
  branches: Branch[];
  currentUserRole?: string;
  currentUserBranchId?: string;
  onLink: (employeeId: string, userId: string) => Promise<void>;
}) {
  const [open, setOpen] = React.useState(false);
  const [search, setSearch] = React.useState('');
  const [isSaving, setIsSaving] = React.useState(false);
  const { toast } = useToast();

  const canonicalBranchId = React.useCallback(
    (branchId?: string) => {
      if (!branchId) return '';
      return branches.find((branch) => branch.id === branchId || branch.branchId === branchId)?.id || branchId;
    },
    [branches]
  );

  const linkedEmployeeId = member.linkedEmployeeDocId || member.employeeId || '';
  const linkedEmployee = employees.find((employee) => employee.id === linkedEmployeeId) ||
    employees.find((employee) => employee.employeeId === linkedEmployeeId);
  const targetBranchIds = new Set(
    [member.branchId, member.branchCode, currentUserRole === 'branch' ? currentUserBranchId : undefined]
      .filter((value): value is string => Boolean(value))
      .map(canonicalBranchId)
  );
  const query = search.trim().toLowerCase();

  // Branch users are strictly restricted to their own branch.
  // Admins can view and map across branches, with target branch floating first.
  const isBranchScoped = currentUserRole === 'branch' && targetBranchIds.size > 0;

  const candidates = employees
    .filter((employee) => {
      if (isBranchScoped) {
        const empBranchIds = [employee.branchId, (employee as Employee & { branchCode?: string }).branchCode]
          .filter((value): value is string => Boolean(value))
          .map(canonicalBranchId);
        const matchesBranch = empBranchIds.some((bId) => targetBranchIds.has(bId));
        if (!matchesBranch) return false;
      }
      if (!query) return true;
      return [
        employee.employeeId,
        employee.biometricId,
        employee.srNo,
        employee.id,
        employee.userId,
        employee.name,
        employee.designation,
      ].some((value) => String(value || '').toLowerCase().includes(query));
    })
    .sort((a, b) => {
      const aBranchIds = [a.branchId, (a as Employee & { branchCode?: string }).branchCode]
        .filter((value): value is string => Boolean(value))
        .map(canonicalBranchId);
      const bBranchIds = [b.branchId, (b as Employee & { branchCode?: string }).branchCode]
        .filter((value): value is string => Boolean(value))
        .map(canonicalBranchId);
      const aInBranch = targetBranchIds.size
        ? aBranchIds.some((branchId) => targetBranchIds.has(branchId))
        : true;
      const bInBranch = targetBranchIds.size
        ? bBranchIds.some((branchId) => targetBranchIds.has(branchId))
        : true;
      if (aInBranch !== bInBranch) return aInBranch ? -1 : 1;
      return a.name.localeCompare(b.name);
    });

  const getStaffId = (employee: Employee) =>
    employee.employeeId || (employee.srNo ? `#${employee.srNo}` : employee.biometricId || employee.id);

  const handleLink = async (employee: Employee) => {
    // Validate branch security
    if (currentUserRole === 'branch' && targetBranchIds.size > 0) {
      const empBranchIds = [employee.branchId, (employee as Employee & { branchCode?: string }).branchCode]
        .filter((value): value is string => Boolean(value))
        .map(canonicalBranchId);
      const matchesBranch = empBranchIds.some((bId) => targetBranchIds.has(bId));
      if (!matchesBranch) {
        toast({
          variant: 'destructive',
          title: 'Branch Restriction',
          description: 'You cannot link a staff member from another branch to this account.',
        });
        return;
      }
    }

    setIsSaving(true);
    try {
      await onLink(employee.id, member.id);
      toast({
        title: 'Staff Dossier Linked & Synchronized',
        description: `${employee.name} (${getStaffId(employee)}) is mapped to ${member.name}. Staff ID access synchronized.`,
      });
      setOpen(false);
      setSearch('');
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Could not link staff dossier',
        description: error instanceof Error ? error.message : 'The account-to-dossier link could not be saved.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const isPendingVerification = !linkedEmployee && (member.verificationStatus === 'pending_verification' || !linkedEmployeeId);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          variant={linkedEmployee ? 'outline' : 'secondary'}
          size="sm"
          className={`h-8 rounded-lg gap-1.5 text-[10px] font-bold ${
            isPendingVerification
              ? 'border-amber-500/50 text-amber-700 dark:text-amber-400 bg-amber-50/50 dark:bg-amber-950/20'
              : ''
          }`}
        >
          <Link2 className="h-3.5 w-3.5 shrink-0" />
          {linkedEmployee ? (
            <span className="truncate">Staff ID: {getStaffId(linkedEmployee)}</span>
          ) : isPendingVerification ? (
            <span className="truncate text-amber-700 dark:text-amber-400">Needs Verification ⚠️</span>
          ) : (
            'Match Staff ID'
          )}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-xl rounded-2xl">
        <DialogHeader>
          <DialogTitle>Link account to staff dossier</DialogTitle>
          <DialogDescription>
            {isBranchScoped
              ? 'Search and link staff dossiers in your branch by Staff ID, Biometric ID, or name. Cross-branch linking is prohibited.'
              : 'Search all staff records by Staff ID, Biometric ID, Serial Number, or Name. Maps account identity directly to Staff Dossier.'}
          </DialogDescription>
        </DialogHeader>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            autoFocus
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Enter Staff ID or staff name"
            className="pl-9"
          />
        </div>
        <div className="max-h-72 space-y-2 overflow-y-auto">
          {candidates.length ? (
            candidates.map((employee) => {
              const branch = branches.find(
                (candidate) =>
                  candidate.id === employee.branchId || candidate.branchId === employee.branchId
              );
              const isCurrent = employee.id === linkedEmployeeId;
              const isLinkedElsewhere = Boolean(employee.userId) && employee.userId !== member.id;
              return (
                <Button
                  key={employee.id}
                  type="button"
                  variant={isCurrent ? 'default' : 'outline'}
                  disabled={isSaving || isCurrent}
                  onClick={() => void handleLink(employee)}
                  className="h-auto w-full justify-between gap-3 whitespace-normal p-3 text-left"
                  title={`Map this account to ${employee.name} (${getStaffId(employee)}) for staff-ID data access`}
                >
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-bold">
                      {employee.name}
                      {isCurrent ? ' · (currently mapped)' : ''}
                    </span>
                    <span className="block truncate text-[10px] text-muted-foreground">
                      Staff ID: {getStaffId(employee)} · {employee.designation}
                    </span>
                    <span className="block truncate text-[9px] text-muted-foreground">
                      {(branch as any)?.name || branch?.branchId || employee.branchId || 'No branch'}
                      {isLinkedElsewhere ? ` · already mapped (reassign on select)` : ''}
                    </span>
                  </span>
                  <span className="shrink-0 text-[9px] font-bold text-muted-foreground">
                    {isCurrent
                      ? 'Mapped ✓'
                      : isLinkedElsewhere
                      ? `Reassign`
                      : `Map →`}
                  </span>
                </Button>
              );
            })
          ) : (
            <p className="rounded-lg border border-dashed p-4 text-center text-xs text-muted-foreground">
              {isBranchScoped
                ? 'No staff dossiers found for your branch matching this search.'
                : 'No staff dossiers match this search. Try a different staff ID or name.'}
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export const userManagementColumns = (
  onDelete: (memberId: string, email?: string) => void,
  onToggle2FA?: (memberId: string, enabled: boolean) => void,
  employees: Employee[] = [],
  branches: Branch[] = [],
  onLinkEmployeeToUser?: (employeeId: string, userId: string) => Promise<void>,
  currentUserRole?: string,
  currentUserBranchId?: string,
  onToggleStatus?: (memberId: string, currentStatus: string) => Promise<void>
): ColumnDef<TeamMember>[] => [
  {
    accessorKey: 'name',
    header: 'Staff Identity',
    cell: ({ row }) => {
      const member = row.original;
      const isTemp = member.mustChangePassword || member.isTemporaryPassword;
      return (
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-black text-xs uppercase tracking-tight text-foreground">{member.name}</span>
            {isTemp && (
              <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30 text-[8px] uppercase font-black px-1.5 py-0">
                <KeyRound className="h-2.5 w-2.5 mr-0.5" /> Temp Key
              </Badge>
            )}
            <Link href={`/dashboard/user-management/permissions/${member.id}`}>
              <Button
                variant="outline"
                size="sm"
                className="h-6 px-2 rounded-lg text-[10px] font-black tracking-wider uppercase border-primary/30 text-primary hover:bg-primary/10 gap-1 shadow-xs"
                title={`Manage full-screen permissions for ${member.name}`}
              >
                <ShieldCheck className="h-3 w-3 text-primary" />
                <span>Manage Permissions</span>
              </Button>
            </Link>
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
    id: 'staffCategory',
    header: 'Faculty / Staff Category',
    cell: ({ row }) => {
      const cat = row.original.staffCategory || 'General Staff';
      const norm = cat.toLowerCase();

      let badgeClasses = 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200 border-slate-300 dark:border-slate-700';
      if (norm.includes('teach') || norm.includes('faculty') || norm.includes('academic')) {
        badgeClasses = 'bg-sky-50 text-sky-800 dark:bg-sky-950/70 dark:text-sky-300 border-sky-300 dark:border-sky-800';
      } else if (norm.includes('account') || norm.includes('cashier') || norm.includes('finance') || norm.includes('bursar')) {
        badgeClasses = 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800';
      } else if (norm.includes('admin') || norm.includes('clerk') || norm.includes('office') || norm.includes('secretary')) {
        badgeClasses = 'bg-purple-50 text-purple-800 dark:bg-purple-950/70 dark:text-purple-300 border-purple-300 dark:border-purple-800';
      } else if (norm.includes('store') || norm.includes('inventory') || norm.includes('purchase')) {
        badgeClasses = 'bg-amber-50 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300 border-amber-300 dark:border-amber-800';
      } else if (norm.includes('fleet') || norm.includes('transport') || norm.includes('driver')) {
        badgeClasses = 'bg-teal-50 text-teal-800 dark:bg-teal-950/70 dark:text-teal-300 border-teal-300 dark:border-teal-800';
      }

      return (
        <Badge variant="outline" className={`font-black text-[9px] uppercase tracking-wider px-2 py-0.5 border ${badgeClasses}`}>
          {cat}
        </Badge>
      );
    },
  },
  {
    id: 'status',
    header: 'Account Status',
    cell: ({ row }) => {
      const member = row.original;
      if (member.status === 'suspended') {
        return (
          <div className="flex items-center gap-1.5 text-rose-600 dark:text-rose-400 font-black text-[10px] uppercase">
            <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-rose-500" />
            <span>Disabled / Suspended</span>
          </div>
        );
      }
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
    id: 'staffDossier',
    header: 'Staff ID / Dossier',
    cell: ({ row }) => {
      const member = row.original as TeamMember & {
        systemRole?: string;
        employeeId?: string;
        linkedEmployeeDocId?: string;
        branchCode?: string;
      };
      if (member.systemRole !== 'user' || !onLinkEmployeeToUser) {
        return <span className="text-xs text-muted-foreground">—</span>;
      }
      return (
        <StaffDossierLinkDialog
          member={member}
          employees={employees}
          branches={branches}
          currentUserRole={currentUserRole}
          currentUserBranchId={currentUserBranchId}
          onLink={onLinkEmployeeToUser}
        />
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

      const isBranchRow = (member as any).systemRole === 'branch' || member.role === 'branch';

      return (
        <div className="flex items-center gap-2 justify-end">
          {isBranchRow ? (
            <BranchBoundariesDialog
              branchId={member.branchId || member.id}
              branchName={member.name || member.email}
              trigger={
                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8 rounded-xl shadow-sm border-amber-500/40 text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/40"
                  title="Configure Admin Permission Boundaries (Ceiling)"
                >
                  <Lock className="h-4 w-4 text-amber-600" />
                </Button>
              }
            />
          ) : (
            <Link href={`/dashboard/user-management/permissions/${member.id}`}>
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8 rounded-xl shadow-sm hover:border-primary hover:text-primary text-primary/80"
                title="Open Full-Screen Permission Management"
              >
                <ShieldCheck className="h-4 w-4" />
              </Button>
            </Link>
          )}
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
          {onToggleStatus && (
            <Button
              variant="outline"
              size="icon"
              onClick={() => onToggleStatus(member.id, member.status || 'active')}
              className={`h-8 w-8 rounded-xl shadow-sm transition-all ${
                member.status === 'suspended'
                  ? 'border-emerald-500/50 text-emerald-600 hover:bg-emerald-50 hover:text-emerald-700 dark:hover:bg-emerald-950/40'
                  : 'border-amber-500/50 text-amber-600 hover:bg-amber-50 hover:text-amber-700 dark:hover:bg-amber-950/40'
              }`}
              title={member.status === 'suspended' ? 'Activate / Enable Account' : 'Disable / Suspend Account'}
            >
              {member.status === 'suspended' ? (
                <UserCheck className="h-4 w-4" />
              ) : (
                <UserX className="h-4 w-4" />
              )}
            </Button>
          )}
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
