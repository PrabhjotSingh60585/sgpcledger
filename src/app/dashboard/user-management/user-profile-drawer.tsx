'use client';

import * as React from 'react';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetFooter,
} from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import {
  Users,
  ShieldCheck,
  ShieldAlert,
  UserCheck,
  UserX,
  KeyRound,
  Mail,
  Phone,
  Building2,
  Briefcase,
  Layers,
  Link2,
  Unlink,
  CheckCircle2,
  AlertTriangle,
  Lock,
  Unlock,
  Send,
  Copy,
  Edit,
  ExternalLink,
  Calendar,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import type { DirectoryUserRecord } from './types';
import type { Employee, Branch } from '@/lib/types';
import Link from 'next/link';

interface UserProfileDrawerProps {
  user: DirectoryUserRecord | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onToggle2FA?: (memberId: string, enabled: boolean) => Promise<void> | void;
  onToggleStatus?: (memberId: string, currentStatus: string) => Promise<void> | void;
  onSendInvitation?: (userItem: any) => Promise<void> | void;
  onCopyCredentials?: (userItem: any) => void;
  onOpenEditUser?: (user: DirectoryUserRecord) => void;
  onOpenEditPassword?: (user: DirectoryUserRecord) => void;
  onOpenLinkDossier?: (user: DirectoryUserRecord) => void;
  employees: Employee[];
  branches: Branch[];
}

export function UserProfileDrawer({
  user,
  open,
  onOpenChange,
  onToggle2FA,
  onToggleStatus,
  onSendInvitation,
  onCopyCredentials,
  onOpenEditUser,
  onOpenEditPassword,
  onOpenLinkDossier,
  employees,
  branches,
}: UserProfileDrawerProps) {
  const { toast } = useToast();
  const [isUpdating2FA, setIsUpdating2FA] = React.useState(false);
  const [isUpdatingStatus, setIsUpdatingStatus] = React.useState(false);
  const [isSendingInvite, setIsSendingInvite] = React.useState(false);

  if (!user) return null;

  const isTemp = user.mustChangePassword || user.isTemporaryPassword || user.inviteStatus === 'pending';
  const isSuspended = user.accountStatus === 'suspended';
  const isLinked = user.accountLinkingStatus === 'linked';

  const linkedEmp = employees.find(
    e => e.id === user.linkedEmployeeDocId || e.id === user.employeeId || e.employeeId === user.employeeId || e.userId === user.uid
  );

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-xl overflow-y-auto p-0 flex flex-col bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">
        {/* HEADER SECTION */}
        <SheetHeader className="p-6 border-b bg-slate-50/70 dark:bg-slate-800/50 space-y-3 shrink-0">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3.5">
              <div className={cn(
                "h-14 w-14 rounded-2xl flex items-center justify-center font-black text-xl shrink-0 border shadow-xs",
                user.twoFactorEnabled
                  ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-700 dark:text-emerald-400"
                  : "bg-slate-200 dark:bg-slate-700 border-slate-300 text-slate-700 dark:text-slate-200"
              )}>
                {user.name ? user.name.charAt(0).toUpperCase() : '?'}
              </div>
              <div className="space-y-0.5">
                <SheetTitle className="text-xl font-black text-slate-900 dark:text-white uppercase tracking-tight">
                  {user.name}
                </SheetTitle>
                <SheetDescription className="text-xs font-mono text-slate-500 truncate max-w-xs">
                  {user.email || 'No email registered'}
                </SheetDescription>
              </div>
            </div>

            <div className="flex flex-col items-end gap-1.5 shrink-0">
              {isSuspended ? (
                <Badge className="bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30 text-[10px] font-black uppercase">
                  Suspended
                </Badge>
              ) : isTemp ? (
                <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30 text-[10px] font-black uppercase">
                  Pending Activation
                </Badge>
              ) : (
                <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 text-[10px] font-black uppercase">
                  Active Account
                </Badge>
              )}
              {user.twoFactorEnabled ? (
                <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 text-[9px] font-black uppercase gap-1">
                  <ShieldCheck className="h-3 w-3 text-emerald-600" /> 2FA Active
                </Badge>
              ) : (
                <Badge variant="outline" className="text-slate-500 border-slate-300 text-[9px] font-black uppercase gap-1">
                  <ShieldAlert className="h-3 w-3 text-slate-400" /> 2FA Disabled
                </Badge>
              )}
            </div>
          </div>
        </SheetHeader>

        {/* PROFILE BODY */}
        <div className="p-6 space-y-6 flex-1">
          {/* 1. EMPLOYEE DOSSIER LINKAGE CARD */}
          <div className="rounded-2xl border p-4 bg-slate-50/50 dark:bg-slate-800/40 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Link2 className="h-3.5 w-3.5 text-indigo-600" />
                HR Staff Dossier Linkage
              </span>
              {isLinked ? (
                <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 text-[9px] font-black uppercase gap-1">
                  <CheckCircle2 className="h-3 w-3 text-emerald-600" /> Linked to HR
                </Badge>
              ) : (
                <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30 text-[9px] font-black uppercase gap-1">
                  <AlertTriangle className="h-3 w-3 text-amber-600" /> Unlinked
                </Badge>
              )}
            </div>

            {isLinked && linkedEmp ? (
              <div className="grid grid-cols-2 gap-3 text-xs pt-1">
                <div>
                  <span className="text-slate-500 block text-[10px] font-bold uppercase">Staff Name in HR</span>
                  <span className="font-black text-slate-900 dark:text-white">{linkedEmp.name}</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px] font-bold uppercase">Employee ID</span>
                  <span className="font-mono font-black text-primary">{linkedEmp.employeeId || linkedEmp.id}</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px] font-bold uppercase">Staff Category</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">{user.staffCategory}</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px] font-bold uppercase">Department</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">{user.department}</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px] font-bold uppercase">Employment Status</span>
                  <Badge variant="outline" className={cn(
                    "text-[9px] font-black uppercase px-2 py-0.5",
                    user.employmentStatus === 'Active' ? 'bg-emerald-50 text-emerald-700 border-emerald-300' : 'bg-slate-100 text-slate-600'
                  )}>
                    {user.employmentStatus}
                  </Badge>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px] font-bold uppercase">Biometric ID</span>
                  <span className="font-mono text-slate-700 dark:text-slate-300">{linkedEmp.biometricId || 'N/A'}</span>
                </div>
              </div>
            ) : (
              <div className="space-y-2 pt-1 text-xs">
                <p className="text-slate-600 dark:text-slate-400 text-xs">
                  This user account is not currently linked to an official employee dossier in the HR registry.
                </p>
                {onOpenLinkDossier && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => onOpenLinkDossier(user)}
                    className="h-8 rounded-xl font-bold text-xs gap-1.5 border-indigo-300 text-indigo-700 bg-indigo-50/50 hover:bg-indigo-100"
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    <span>Map to Staff Record</span>
                  </Button>
                )}
              </div>
            )}
          </div>

          {/* 2. SECURITY ROLE VS JOB DESIGNATION */}
          <div className="rounded-2xl border p-4 bg-white dark:bg-slate-900 space-y-3">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Briefcase className="h-3.5 w-3.5 text-primary" />
              Institutional Identity & System Role
            </span>

            <div className="grid grid-cols-2 gap-3 text-xs pt-1">
              <div>
                <span className="text-slate-500 block text-[10px] font-bold uppercase">Official Designation</span>
                <span className="font-black text-slate-900 dark:text-white text-sm">{user.designation || user.role}</span>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px] font-bold uppercase">System Security Role</span>
                <Badge variant="secondary" className="font-black text-[10px] uppercase tracking-wider mt-0.5">
                  {user.systemRole}
                </Badge>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px] font-bold uppercase">Branch Assignment</span>
                <span className="font-bold text-slate-800 dark:text-slate-200">{user.branchName || user.branchId || 'Institutional Core'}</span>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px] font-bold uppercase">Branch Code</span>
                <span className="font-mono text-slate-700 dark:text-slate-300">{user.branchCode || 'N/A'}</span>
              </div>
            </div>
          </div>

          {/* 3. PERMISSION PRESET & CLEARANCE SUMMARY */}
          <div className="rounded-2xl border p-4 bg-white dark:bg-slate-900 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                Assigned Permissions & Presets
              </span>
              <Link href={`/dashboard/user-management/permissions/${user.uid}`}>
                <Button variant="ghost" size="sm" className="h-7 text-xs font-black text-primary gap-1 p-1">
                  <span>Manage Full Matrix</span>
                  <ExternalLink className="h-3 w-3" />
                </Button>
              </Link>
            </div>

            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between font-bold">
                <span className="text-slate-600 dark:text-slate-300">Preset Profile:</span>
                <span className="font-black text-slate-900 dark:text-white uppercase">{user.assignedPresetId || 'Standard Custom Clearances'}</span>
              </div>
              <div className="flex justify-between font-bold">
                <span className="text-slate-600 dark:text-slate-300">Active Granted Duties:</span>
                <span className="font-black text-primary">
                  {Object.values(user.assignedDuties || {}).filter(Boolean).length} Duties Authorized
                </span>
              </div>
            </div>
          </div>

          {/* 4. TEMPORARY CREDENTIALS / INVITATION STATUS (If applicable) */}
          {isTemp && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50/50 dark:bg-amber-950/20 p-4 space-y-3">
              <span className="text-[10px] font-black uppercase tracking-wider text-amber-800 dark:text-amber-400 flex items-center gap-1.5">
                <KeyRound className="h-3.5 w-3.5 text-amber-600" />
                Temporary Access Key Details
              </span>

              <div className="space-y-2 text-xs">
                <p className="text-amber-800 dark:text-amber-300 text-xs">
                  This user has not yet signed in to configure their permanent password.
                </p>
                {user.temporaryPassword && (
                  <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-amber-300 font-mono text-xs font-black flex items-center justify-between">
                    <span>Temp Key: {user.temporaryPassword}</span>
                    {onCopyCredentials && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => onCopyCredentials(user)}
                        className="h-6 px-2 text-[10px] font-bold gap-1"
                      >
                        <Copy className="h-3 w-3" /> Copy
                      </Button>
                    )}
                  </div>
                )}
                {onSendInvitation && (
                  <Button
                    type="button"
                    size="sm"
                    disabled={isSendingInvite}
                    onClick={async () => {
                      setIsSendingInvite(true);
                      await onSendInvitation(user);
                      setIsSendingInvite(false);
                    }}
                    className="h-9 rounded-xl font-bold text-xs gap-1.5 bg-amber-600 hover:bg-amber-700 text-white w-full shadow-xs"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>{isSendingInvite ? 'Dispatching...' : 'Resend Invitation Email via SMTP'}</span>
                  </Button>
                )}
              </div>
            </div>
          )}

          {/* 5. METADATA FOOTPRINT */}
          <div className="text-[11px] text-slate-500 space-y-1 p-2">
            <div className="flex justify-between">
              <span>Account UID:</span>
              <span className="font-mono">{user.uid}</span>
            </div>
            {user.createdAt && (
              <div className="flex justify-between">
                <span>Account Created:</span>
                <span>{user.createdAt}</span>
              </div>
            )}
            {user.invitedAt && (
              <div className="flex justify-between">
                <span>Last Invitation Attempt:</span>
                <span>{user.invitedAt}</span>
              </div>
            )}
          </div>
        </div>

        {/* DRAWER ACTION FOOTER */}
        <SheetFooter className="p-4 border-t bg-slate-50 dark:bg-slate-800/80 shrink-0 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {onOpenEditUser && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  onOpenChange(false);
                  onOpenEditUser(user);
                }}
                className="h-9 rounded-xl font-bold text-xs gap-1.5 border-slate-300"
              >
                <Edit className="h-3.5 w-3.5" />
                <span>Edit Profile</span>
              </Button>
            )}

            {onOpenEditPassword && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  onOpenChange(false);
                  onOpenEditPassword(user);
                }}
                className="h-9 rounded-xl font-bold text-xs gap-1.5 border-slate-300"
              >
                <Lock className="h-3.5 w-3.5" />
                <span>Reset Password</span>
              </Button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {onToggle2FA && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isUpdating2FA}
                onClick={async () => {
                  setIsUpdating2FA(true);
                  await onToggle2FA(user.id, !user.twoFactorEnabled);
                  setIsUpdating2FA(false);
                }}
                className={cn(
                  "h-9 rounded-xl font-black text-xs gap-1.5 border",
                  user.twoFactorEnabled
                    ? "border-amber-300 text-amber-700 hover:bg-amber-50"
                    : "border-emerald-300 text-emerald-700 hover:bg-emerald-50"
                )}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>{user.twoFactorEnabled ? 'Turn Off 2FA' : 'Enforce 2FA OTP'}</span>
              </Button>
            )}

            {onToggleStatus && (
              <Button
                type="button"
                size="sm"
                disabled={isUpdatingStatus}
                onClick={async () => {
                  setIsUpdatingStatus(true);
                  await onToggleStatus(user.id, user.accountStatus);
                  setIsUpdatingStatus(false);
                }}
                className={cn(
                  "h-9 rounded-xl font-black text-xs gap-1.5 text-white shadow-sm",
                  isSuspended ? "bg-emerald-600 hover:bg-emerald-700" : "bg-rose-600 hover:bg-rose-700"
                )}
              >
                {isSuspended ? <UserCheck className="h-3.5 w-3.5" /> : <UserX className="h-3.5 w-3.5" />}
                <span>{isSuspended ? 'Activate Account' : 'Suspend Account'}</span>
              </Button>
            )}
          </div>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
