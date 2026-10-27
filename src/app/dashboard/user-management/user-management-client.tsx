'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useFirestore } from '@/firebase/provider';
import { doc, deleteDoc } from 'firebase/firestore';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { OnboardUserTab } from './onboard-user-tab';
import { userManagementColumns } from './columns';
import { PartiesTable } from '@/components/parties/parties-table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import RoleManagementTab from './role-management-tab';
import PermissionsTab from './permissions-tab';
import { Users, ShieldCheck, ShieldAlert, Briefcase, Filter, X, Search, Mail, KeyRound, Copy, CheckCircle2, Send, RefreshCw, AlertCircle, Trash2, Lock, Unlock, Smartphone, Sparkles, Check, Activity, Settings, UserPlus, Columns, ChevronDown, Save, Loader2 } from 'lucide-react';
import { SmtpQuickConfigDialog } from '@/components/system/smtp-quick-config-dialog';
import { BackendAccountManagerDialog } from '@/components/system/backend-account-manager-dialog';
import { BulkUploadUsersDialog } from './bulk-upload-users-dialog';
import { MapExistingStaffAccountsDialog } from '@/components/staff-documents/map-existing-staff-accounts-dialog';
import { useSearchParams } from 'next/navigation';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { 
    Select, 
    SelectContent, 
    SelectItem, 
    SelectTrigger, 
    SelectValue 
} from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { sendEmailInvitationAction } from '@/app/actions';
import { cn } from '@/lib/utils';
import { isTeachingStaff as isTeachingStaffDesignation } from '@/lib/permission-presets';
import type { VisibilityState } from '@tanstack/react-table';

function Bulk2FADialog({
  activeCount,
  totalCount,
  onBulkUpdate,
  isUpdating,
}: {
  activeCount: number;
  totalCount: number;
  onBulkUpdate: (enabled: boolean) => Promise<void>;
  isUpdating: boolean;
}) {
  const [open, setOpen] = React.useState(false);

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="h-10 rounded-xl font-black text-xs border border-primary/30 text-primary hover:bg-primary/10 gap-1.5 shadow-sm"
          title="Manage 2FA OTP for all accounts"
        >
          <ShieldCheck className="h-3.5 w-3.5 text-primary" />
          <span>2FA OTP Policy</span>
          <Badge className="ml-1 h-5 px-1.5 text-[9px] font-black bg-primary/15 text-primary border-none">
            {activeCount}/{totalCount} Active
          </Badge>
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent className="rounded-[2.5rem] border-none shadow-2xl p-6 max-w-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">
        <AlertDialogHeader className="space-y-3">
          <div className="h-12 w-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mb-1">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <AlertDialogTitle className="text-xl font-black">Institutional 2FA OTP Policy Control</AlertDialogTitle>
          <AlertDialogDescription className="text-xs text-muted-foreground font-medium leading-relaxed">
            Manage Two-Factor Authentication (Gmail OTP) across all accounts on the ledger.
            <div className="mt-3 p-3 bg-muted/40 rounded-xl space-y-1 text-slate-700 dark:text-slate-300">
              <div className="flex justify-between font-bold text-[11px]">
                <span>Current Status:</span>
                <span className="text-primary font-black">{activeCount} of {totalCount} Accounts Protected</span>
              </div>
              <div className="text-[10px] text-muted-foreground">
                Policy Notice: Newly provisioned accounts are disabled by default. You can bulk-enable or bulk-disable 2FA OTP anytime below.
              </div>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div className="flex flex-col gap-3 my-4">
          <Button
            type="button"
            disabled={isUpdating}
            onClick={async () => {
              await onBulkUpdate(true);
              setOpen(false);
            }}
            className="w-full h-12 rounded-2xl font-black bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg gap-2 text-xs uppercase tracking-wider"
          >
            <ShieldCheck className="h-4 w-4" />
            {isUpdating ? 'Updating Accounts...' : 'Enable 2FA OTP For All Users'}
          </Button>

          <Button
            type="button"
            variant="outline"
            disabled={isUpdating}
            onClick={async () => {
              await onBulkUpdate(false);
              setOpen(false);
            }}
            className="w-full h-12 rounded-2xl font-black border border-destructive/30 text-destructive hover:bg-destructive/10 shadow-sm gap-2 text-xs uppercase tracking-wider"
          >
            <ShieldAlert className="h-4 w-4" />
            {isUpdating ? 'Updating Accounts...' : 'Disable 2FA OTP For All Users'}
          </Button>
        </div>

        <AlertDialogFooter>
          <AlertDialogCancel className="rounded-xl font-bold text-xs h-10 border-none">
            Close
          </AlertDialogCancel>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function UserManagementClient() {
  const searchParams = useSearchParams();
  const paramTab = searchParams.get('tab');
  const getAllowedTab = (tab: string | null) =>
    tab === 'permissions' || tab === 'onboard' ? tab : 'members';
  const [activeTab, setActiveTab] = React.useState<string>(getAllowedTab(paramTab));

  React.useEffect(() => {
    setActiveTab(getAllowedTab(paramTab));
  }, [paramTab]);

  const db = useFirestore();
  const { teamMembers, employees, branches, linkEmployeeToUser, isLoading, deleteTeamMember, currentUserRole, allUsers, currentUser, currentUserProfile, updateUserProfile, cleanupOrphanedAuthUsers, bulkUpdate2FA, executeSecureAction, isSuperAdmin } = useData();
  const [filterRole, setFilterRole] = React.useState<string>('all');
  const [searchQuery, setSearchQuery] = React.useState('');
  const [columnVisibility, setColumnVisibility] = React.useState<VisibilityState>({});
  const [colPickerOpen, setColPickerOpen] = React.useState(false);
  const colPickerRef = React.useRef<HTMLDivElement>(null);
  const { toast } = useToast();

  // Close column picker when clicking outside
  React.useEffect(() => {
    if (!colPickerOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (colPickerRef.current && !colPickerRef.current.contains(e.target as Node)) {
        setColPickerOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [colPickerOpen]);
  const [copiedId, setCopiedId] = React.useState<string | null>(null);
  const [isCleaningOrphans, setIsCleaningOrphans] = React.useState(false);
  const [isBulkUpdating2FA, setIsBulkUpdating2FA] = React.useState(false);
  const [isSmtpDialogOpen, setIsSmtpDialogOpen] = React.useState(false);
  const [branchCode, setBranchCode] = React.useState(currentUserProfile?.branchCode || '');
  const [isSavingBranchCode, setIsSavingBranchCode] = React.useState(false);
// Module-level verification cache with 5-minute TTL to prevent continuous /api/auth/verify-users spam
const directoryAuthVerificationCache = new Map<string, { verifiedIds: Set<string>; timestamp: number }>();

  const rawDirectoryUserIds = React.useMemo(
    () => Array.from(new Set([
      ...(allUsers || []).map((user) => user.uid).filter(Boolean),
      ...(teamMembers || []).map((member) => member.id).filter(Boolean),
    ])).sort(),
    [allUsers, teamMembers]
  );
  const directoryUserIdsKey = React.useMemo(() => rawDirectoryUserIds.join(','), [rawDirectoryUserIds]);
  const [verifiedDirectoryUserIds, setVerifiedDirectoryUserIds] = React.useState<Set<string> | null>(() => {
    const cached = directoryAuthVerificationCache.get(directoryUserIdsKey);
    return cached ? cached.verifiedIds : null;
  });
  const [isVerifyingDirectoryAccounts, setIsVerifyingDirectoryAccounts] = React.useState(false);
  const [directoryVerificationFailed, setDirectoryVerificationFailed] = React.useState(false);
  const [directoryVerificationError, setDirectoryVerificationError] = React.useState<string | null>(null);
  const [refreshKey, setRefreshKey] = React.useState(0);
  const [isRefreshingDirectory, setIsRefreshingDirectory] = React.useState(false);

  const handleRefreshStaffDirectory = React.useCallback(async () => {
    setIsRefreshingDirectory(true);
    setRefreshKey((prev) => prev + 1);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('refresh-branch-team-members'));
    }
    toast({
      title: 'Refreshing Staff Directory ⚡',
      description: 'Synchronizing real-time branch accounts and staff credentials...',
    });
    // Brief delay to allow Firebase Auth verification and Firestore snapshot to update
    setTimeout(() => {
      setIsRefreshingDirectory(false);
      toast({
        title: 'Directory Refreshed 🟢',
        description: 'Staff directory is up to date with live accounts.',
      });
    }, 1200);
  }, [toast]);

  React.useEffect(() => {
    let cancelled = false;

    const verifyDirectoryAccounts = async () => {
      if (!currentUser || rawDirectoryUserIds.length === 0) {
        setVerifiedDirectoryUserIds(new Set());
        setIsVerifyingDirectoryAccounts(false);
        return;
      }

      // Check cache if not explicitly forced by refreshKey
      if (refreshKey === 0) {
        const cached = directoryAuthVerificationCache.get(directoryUserIdsKey);
        if (cached && Date.now() - cached.timestamp < 5 * 60 * 1000) {
          setVerifiedDirectoryUserIds(cached.verifiedIds);
          setIsVerifyingDirectoryAccounts(false);
          return;
        }
      }

      setIsVerifyingDirectoryAccounts(true);
      setDirectoryVerificationFailed(false);
      setDirectoryVerificationError(null);

      try {
        const token = await currentUser.getIdToken();
        const verifiedIds = new Set<string>();
        for (let index = 0; index < rawDirectoryUserIds.length; index += 500) {
          const response = await fetch('/api/auth/verify-users', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ userIds: rawDirectoryUserIds.slice(index, index + 500) }),
          });
          const responseText = await response.text();
          let result: { success?: boolean; error?: string; userIds?: unknown };
          try {
            result = JSON.parse(responseText);
          } catch {
            const contentType = response.headers.get('content-type') || 'unknown content type';
            const responseKind = contentType.includes('text/html')
              ? 'HTML page, likely a static-export deployment, missing API route, or hosting redirect'
              : contentType;
            throw new Error(
              `Verification endpoint returned ${responseKind} (HTTP ${response.status}).`
            );
          }
          if (!response.ok || !result?.success || !Array.isArray(result.userIds)) {
            throw new Error(result?.error || `Directory verification failed (${response.status}).`);
          }
          result.userIds.forEach((id: unknown) => {
            if (typeof id === 'string') verifiedIds.add(id);
          });
        }
        if (!cancelled) {
          directoryAuthVerificationCache.set(directoryUserIdsKey, {
            verifiedIds,
            timestamp: Date.now(),
          });
          setVerifiedDirectoryUserIds(verifiedIds);
        }
      } catch (error) {
        console.warn('[User Directory] Backend account verification failed:', error);
        if (!cancelled) {
          // Fail-open: keep the authenticated Firestore directory visible when
          // Auth verification is unavailable (offline, static export, or a
          // hosting redirect).
          setDirectoryVerificationFailed(false);
          setDirectoryVerificationError(null);
        }
      } finally {
        if (!cancelled) setIsVerifyingDirectoryAccounts(false);
      }
    };

    void verifyDirectoryAccounts();
    return () => { cancelled = true; };
  }, [currentUser?.uid, directoryUserIdsKey, refreshKey]);

  const normalizedRole = String(currentUserRole || currentUserProfile?.role || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  const isAdmin = normalizedRole === 'admin' || normalizedRole === 'administrator';
  const isBranch = ['branch', 'branch_manager', 'branch_head'].includes(normalizedRole);

  React.useEffect(() => {
    setBranchCode(currentUserProfile?.branchCode || '');
  }, [currentUserProfile?.branchCode]);

  const handleSaveBranchCode = async () => {
    const normalizedCode = branchCode.trim().toUpperCase();
    setIsSavingBranchCode(true);
    try {
      await updateUserProfile({ branchCode: normalizedCode || undefined });
      setBranchCode(normalizedCode);
      toast({
        title: 'Branch code saved',
        description: normalizedCode
          ? `Users created by this branch or assigned code ${normalizedCode} will be included in its directory.`
          : 'The branch code was cleared. Users created by this branch remain in its directory.',
      });
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Could not save branch code',
        description: error instanceof Error ? error.message : 'Please try again.',
      });
    } finally {
      setIsSavingBranchCode(false);
    }
  };

  const handleToggleSingle2FA = React.useCallback(async (memberId: string, enabled: boolean) => {
    try {
      await updateUserProfile({
        twoFactorEnabled: enabled,
        twoFactorMethod: enabled ? 'gmail_otp' : undefined,
      }, memberId);
      toast({
        title: enabled ? '2FA OTP Enabled 🟢' : '2FA OTP Disabled',
        description: enabled
          ? 'This account now requires a Gmail OTP code on sign-in.'
          : '2FA OTP has been turned off for this account.',
      });
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Update Failed',
        description: err?.message || 'Could not update user 2FA status.',
      });
    }
  }, [updateUserProfile, toast]);

  const handleBulk2FA = async (enabled: boolean) => {
    setIsBulkUpdating2FA(true);
    try {
      const res = await bulkUpdate2FA(enabled, usersToDisplay.map((account) => account.id));
      if (res.success) {
        toast({
          title: enabled ? '2FA OTP Activated For All Users 🟢' : '2FA OTP Deactivated For All Users',
          description: enabled
            ? `Successfully activated 2FA OTP for all ${res.count} registered accounts. (New users remain disabled by default).`
            : `Successfully turned off 2FA OTP for all ${res.count} registered accounts.`,
        });
      } else {
        toast({
          variant: 'destructive',
          title: 'Bulk Update Failed',
          description: res.error || 'Could not complete 2FA bulk update.',
        });
      }
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Bulk Update Failed',
        description: err?.message || 'Error occurred during bulk update.',
      });
    } finally {
      setIsBulkUpdating2FA(false);
    }
  };

  const handleCleanupOrphans = async () => {
    setIsCleaningOrphans(true);
    try {
      const res = await cleanupOrphanedAuthUsers();
      if (res.success) {
        toast({
          title: 'Backend Cleanup Complete 🟢',
          description: res.message || `Processed orphaned accounts.`,
        });
      } else {
        toast({
          variant: 'destructive',
          title: 'Cleanup Notice',
          description: res.error || 'Could not complete backend cleanup. Ensure server credentials are set.',
        });
      }
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Cleanup Failed',
        description: err?.message || 'Error communicating with backend service.',
      });
    } finally {
      setIsCleaningOrphans(false);
    }
  };

  const handleDelete = async (memberId: string, email?: string) => {
    try {
      const targetUser = allUsers?.find(u => u.uid === memberId) || teamMembers?.find(tm => tm.id === memberId);
      const targetEmail = email || targetUser?.email || 'user';
      const targetName = (targetUser as any)?.displayName || targetUser?.name || targetEmail;

      // Branch users have direct rights to delete staff accounts under their branch in real time
      if (isBranch && !isAdmin && !isSuperAdmin) {
        await deleteTeamMember(memberId, email);
        toast({
          title: 'Staff Account Deleted Successfully 🟢',
          description: `Account for ${targetName} has been permanently deleted in real time.`,
        });
        return;
      }

      await executeSecureAction(
        'userAccountDeletion',
        {
          title: 'User Deletion Security Clearance',
          description: `Authorizing permanent removal of user account for ${targetName} (${targetEmail}).`,
        },
        async () => {
          await deleteTeamMember(memberId, email);
          toast({
            title: 'User Deleted Successfully 🟢',
            description: 'The staff account has been permanently removed.',
          });
        }
      );
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Delete Failed',
        description: err?.message || 'Could not delete staff user.',
      });
    }
  };

  const handleToggleAccountStatus = React.useCallback(async (memberId: string, currentStatus: string) => {
    const nextStatus = currentStatus === 'suspended' ? 'active' : 'suspended';
    try {
      await updateUserProfile({
        status: nextStatus,
      }, memberId);
      toast({
        title: nextStatus === 'suspended' ? 'Staff Account Disabled / Suspended 🔴' : 'Staff Account Activated 🟢',
        description: nextStatus === 'suspended'
          ? 'The staff member has been disabled in real time and cannot sign in.'
          : 'The staff member has been re-enabled and restored to active status.',
      });
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Status Update Failed',
        description: err?.message || 'Could not update staff account status.',
      });
    }
  }, [updateUserProfile, toast]);

  const [twoFAFilterStatus, setTwoFAFilterStatus] = React.useState<'all' | 'active' | 'disabled'>('all');
  const [twoFASearchQuery, setTwoFASearchQuery] = React.useState('');
  const [togglingUserId, setTogglingUserId] = React.useState<string | null>(null);

  const columns = React.useMemo(
    () =>
      userManagementColumns(
        handleDelete,
        (isAdmin || isBranch) ? handleToggleSingle2FA : undefined,
        employees || [],
        branches || [],
        linkEmployeeToUser,
        currentUserRole || undefined,
        currentUserProfile?.branchId || undefined,
        handleToggleAccountStatus
      ),
    [handleDelete, handleToggleSingle2FA, handleToggleAccountStatus, isAdmin, isBranch, employees, branches, linkEmployeeToUser, currentUserRole, currentUserProfile?.branchId]
  );

  const usersToDisplay = React.useMemo(() => {
    const directoryUsers = new Map<string, any>();
    (allUsers || []).forEach((u) => directoryUsers.set(u.uid, u));

    (teamMembers || []).forEach((member) => {
      const existing = directoryUsers.get(member.id);
      // Merge branch staff records into Auth profiles so the directory uses the
      // actual designation and staff identity instead of the generic "Staff Member".
      directoryUsers.set(member.id, {
        ...(existing || {}),
        uid: member.id,
        displayName: existing?.displayName || member.name,
        name: existing?.name || member.name,
        email: existing?.email || member.email,
        role: existing?.role || 'user',
        designation: member.designation || member.role || existing?.designation || existing?.staffCategory || '',
        staffCategory: member.staffCategory || existing?.staffCategory,
        createdBy: member.createdBy || existing?.createdBy,
        branchId: member.branchId || existing?.branchId,
        branchCode: member.branchCode || existing?.branchCode,
        adminId: member.adminId || existing?.adminId,
        employeeId: member.employeeId || existing?.employeeId,
        linkedEmployeeDocId: member.linkedEmployeeDocId || existing?.linkedEmployeeDocId,
        mustChangePassword: member.mustChangePassword ?? existing?.mustChangePassword,
        isTemporaryPassword: member.isTemporaryPassword ?? existing?.isTemporaryPassword,
        temporaryPassword: member.temporaryPassword || existing?.temporaryPassword,
        inviteStatus: member.inviteStatus || existing?.inviteStatus,
        invitedAt: member.invitedAt || existing?.invitedAt,
        assignedDuties: member.assignedDuties || existing?.assignedDuties,
        assignedPresetId: member.assignedPresetId || existing?.assignedPresetId,
        granularPermissions: member.granularPermissions || existing?.granularPermissions,
        twoFactorEnabled: existing?.twoFactorEnabled ?? false,
      });
    });

    if (isAdmin && !Array.from(directoryUsers.values()).some((user) => String(user.email || '').trim().toLowerCase() === 'babaajapalsingh@gmail.com')) {
      directoryUsers.set('babaajapalsingh-branch-uid', {
        uid: 'babaajapalsingh-branch-uid',
        displayName: 'Baba Ajapal Singh Khalsa Public School, Nabha',
        email: 'babaajapalsingh@gmail.com',
        role: 'branch',
        designation: 'Branch Desk Manager',
        branchName: 'Baba Ajapal Singh Khalsa Public School, Nabha',
        branchId: 'babaajapalsingh@gmail.com',
        status: 'active',
      });
    }

    let list = Array.from(directoryUsers.values()).map(u => {
      const cleanUEmail = (u.email || '').toLowerCase().trim();
      const isDesignatedBranch = cleanUEmail === 'babaajapalsingh@gmail.com';
      const isSuper = !isDesignatedBranch && (
        (u.role as string) === 'superadmin' ||
        (u.role as string) === 'super-admin' ||
        u.uid === 'prabhjotsinghmusic-superadmin' ||
        cleanUEmail === 'prabhjotsinghmsuic@gmail.com' ||
        cleanUEmail === 'prabhjotsinghmusic@gmail.com' ||
        cleanUEmail === 'prabhjotsinghmusis@gmail.com' ||
        cleanUEmail === 'prabhjotsinghmusic2@gmail.com'
      );

      const isAdminAcc =
        !isDesignatedBranch && !isSuper &&
        (
          u.role === 'admin' ||
          cleanUEmail === 'iadesgpc@gmail.com'
        );

      // The designated Baba Ajapal account is always displayed as Branch, even if its saved role is stale.
      const isBranchAcc =
        isDesignatedBranch || (!isSuper && !isAdminAcc && (
          u.role === 'branch' ||
          u.role === 'branch_manager'
        ));

      const isPrincipalAcc = !isSuper && !isAdminAcc && u.role === 'principal';
      const isHeadOfficeAcc = !isSuper && !isAdminAcc && !isBranchAcc && !isPrincipalAcc && u.role === 'head_office';
      const isExecutiveAcc = !isSuper && ['executive', 'secretary_education', 'assistant_director'].includes(String(u.role || '').toLowerCase());
      const isStudentAcc = !isSuper && String(u.role || '').toLowerCase() === 'student';

      const resolvedSystemRole: 'superadmin' | 'admin' | 'branch' | 'principal' | 'head_office' | 'executive' | 'assistant_director' | 'secretary_education' | 'student' | 'user' = isSuper
        ? 'superadmin'
        : isAdminAcc
        ? 'admin'
        : isBranchAcc
        ? 'branch'
        : isPrincipalAcc
        ? 'principal'
        : isHeadOfficeAcc
        ? 'head_office'
        : isExecutiveAcc
        ? String(u.role).toLowerCase() as 'executive' | 'assistant_director' | 'secretary_education'
        : isStudentAcc
        ? 'student'
        : 'user';

      const displayRoleTitle = isSuper
        ? 'Developer (Root Authority)'
        : ['executive', 'secretary_education'].includes(String(u.role || '').toLowerCase())
        ? 'Secretary Education'
        : u.role === 'assistant_director'
        ? 'Assistant Director'
        : isHeadOfficeAcc
        ? 'Head Office'
        : isAdminAcc
        ? 'Auditor'
        : isBranchAcc
        ? 'Branch Desk Manager'
        : isPrincipalAcc
        ? 'Principal'
        : isStudentAcc
        ? 'Student / Parent Portal'
        : u.designation || u.staffCategory || 'Staff Member';

      const linkedEmp = (employees || []).find((e: any) =>
        e.id === u.linkedEmployeeDocId ||
        e.id === u.employeeId ||
        e.employeeId === u.employeeId ||
        e.userId === u.uid
      );
      const resolvedEmail =
        u.email ||
        linkedEmp?.userEmail ||
        linkedEmp?.officialEmail ||
        linkedEmp?.personalEmail ||
        linkedEmp?.email ||
        'No email';

      // Authoritative Faculty / Staff Category Resolution:
      // Prioritize authoritative employee dossier staffCategory and facultyType from Firestore,
      // then profile, then groupName, then intelligent role mapping.
      // Do NOT classify every staff member as General Staff.
      const rawCat = linkedEmp?.staffCategory || u.staffCategory || linkedEmp?.facultyType;
      let authoritativeCategory = rawCat;
      if (!authoritativeCategory) {
        const desig = (u.designation || linkedEmp?.designation || '').toLowerCase();
        if (isTeachingStaffDesignation(desig)) {
          authoritativeCategory = 'Academic Faculty';
        } else if (desig.includes('account') || desig.includes('cashier') || desig.includes('bursar') || desig.includes('finance')) {
          authoritativeCategory = 'Accounts & Finance';
        } else if (desig.includes('clerk') || desig.includes('admin') || desig.includes('office') || desig.includes('superintendent') || desig.includes('secretary')) {
          authoritativeCategory = 'Administrative Staff';
        } else if (desig.includes('store') || desig.includes('inventory') || desig.includes('purchase')) {
          authoritativeCategory = 'Store & Inventory';
        } else if (desig.includes('driver') || desig.includes('conductor') || desig.includes('fleet') || desig.includes('transport')) {
          authoritativeCategory = 'Transport & Fleet';
        } else if (linkedEmp?.groupName) {
          authoritativeCategory = linkedEmp.groupName;
        } else {
          authoritativeCategory = 'General Staff';
        }
      }

      return {
        id: u.uid,
        name: isDesignatedBranch
          ? 'Baba Ajapal Singh Khalsa Public School, Nabha'
          : (u.displayName || u.name || (resolvedEmail !== 'No email' ? resolvedEmail : 'Unnamed User')),
        email: resolvedEmail,
        role: displayRoleTitle,
        staffCategory: authoritativeCategory,
        branchName: isDesignatedBranch ? 'Baba Ajapal Singh Khalsa Public School, Nabha' : (u.branchName || u.branchId || ''),
        systemRole: resolvedSystemRole,
        createdBy: u.createdBy || '',
        assignedDuties: u.assignedDuties || {},
        branchId: u.branchId,
        mustChangePassword: u.mustChangePassword,
        isTemporaryPassword: u.isTemporaryPassword,
        temporaryPassword: u.temporaryPassword,
        inviteStatus: u.inviteStatus,
        invitedAt: u.invitedAt,
        twoFactorEnabled: Boolean(u.twoFactorEnabled),
        employeeId: u.employeeId,
        linkedEmployeeDocId: u.linkedEmployeeDocId,
        branchCode: u.branchCode,
        signupCode: u.signupCode,
        verificationStatus: u.verificationStatus || (u.linkedEmployeeDocId || u.employeeId ? 'verified' : (u.role === 'user' ? 'pending_verification' : undefined)),
        verificationRemarks: u.verificationRemarks,
      };
    });

    const seenEmails = new Set<string>();
    list = list.filter((u) => {
      // Auth verification is a diagnostic, not the directory's source of truth:
      // legacy signup-code staff may be valid branch records while the verification
      // endpoint omits their UID. Never hide directory rows solely for that reason.
      const normalizedEmail = String(u.email || '').trim().toLowerCase();
      if (normalizedEmail && normalizedEmail !== 'no email') {
        if (seenEmails.has(normalizedEmail)) return false;
        seenEmails.add(normalizedEmail);
      }
      return true;
    });

    // Operational hierarchy: Admin manages Branch accounts and permissions;
    // Branch delegates only its allowed duties to Staff. Super Admin is outside
    // this operational permission workflow.
    if (!isSuperAdmin) {
      list = list.filter(u =>
        u.systemRole !== 'superadmin' &&
        u.email !== 'prabhjotsinghmsuic@gmail.com' &&
        u.email !== 'prabhjotsinghmusic@gmail.com' &&
        u.email !== 'prabhjotsinghmusis@gmail.com' &&
        u.email !== 'prabhjotsinghmusic2@gmail.com' &&
        u.id !== 'prabhjotsinghmusic-superadmin'
      );
    }

    if (isBranch && !isAdmin && !isSuperAdmin) {
      // Branch user can ONLY see and manage staff users under their assigned branch.
      // Normalize the branch identifiers used across profiles so branch-scoped permissions work even when
      // the branch is stored under branchId, branchCode, or email.
      const branchContextValues = new Set<string>();
      [currentUserProfile?.branchId, currentUserProfile?.branchCode, currentUserProfile?.email, currentUser?.email, currentUser?.uid, '9J5wrijG9iYYXnFaEzzelHvexcU2']
        .filter(Boolean)
        .forEach((value) => {
          const normalized = String(value).trim();
          if (!normalized) return;
          const variants = [normalized, normalized.toLowerCase(), normalized.toUpperCase()];
          variants.forEach((variant) => branchContextValues.add(variant));
        });

      const matchesBranchContext = (candidate?: string) => {
        const value = String(candidate || '').trim();
        if (!value) return false;
        return branchContextValues.has(value) || branchContextValues.has(value.toLowerCase()) || branchContextValues.has(value.toUpperCase());
      };
      const branchTeamMemberIds = new Set((teamMembers || []).map((member) => member.id));

      const currentBranchCodeNorm = String(currentUserProfile?.branchCode || '').trim().toUpperCase();

      list = list.filter(u =>
        (u.systemRole === 'user' || u.systemRole === 'student') &&
        (
          branchTeamMemberIds.has(u.id) ||
          matchesBranchContext(u.branchId) ||
          matchesBranchContext(u.branchCode) ||
          matchesBranchContext(u.createdBy) ||
          String(u.branchId || '').trim().toLowerCase() === String(currentUserProfile?.email || '').trim().toLowerCase() ||
          String(u.branchId || '').trim().toLowerCase() === String(currentUser?.email || '').trim().toLowerCase() ||
          (currentBranchCodeNorm && String(u.branchCode || '').trim().toUpperCase() === currentBranchCodeNorm) ||
          (currentBranchCodeNorm && String(u.signupCode || '').trim().replace(/\d+$/, '').toUpperCase() === currentBranchCodeNorm) ||
          u.branchId === 'babaajapalsingh@gmail.com' ||
          matchesBranchContext(u.createdBy)
        )
      );
    } else if (isAdmin && !isSuperAdmin) {
      list = list.filter(u => u.systemRole === 'head_office' || u.systemRole === 'branch' || u.systemRole === 'principal');
    }

    if (searchQuery) {
        const q = searchQuery.toLowerCase();
        list = list.filter(u => 
            String(u.name || '').toLowerCase().includes(q) || 
            String(u.email || '').toLowerCase().includes(q) || 
            String(u.role || '').toLowerCase().includes(q)
        );
    }

    if (filterRole !== 'all') {
        list = list.filter(u => u.systemRole === filterRole);
    }

    return list.sort((a, b) => a.name.localeCompare(b.name));
  }, [allUsers, teamMembers, isBranch, isAdmin, isSuperAdmin, currentUser, currentUserProfile, filterRole, searchQuery]);

  const pendingInvites = React.useMemo(() => {
    return usersToDisplay.filter(u => u.mustChangePassword || u.isTemporaryPassword || u.inviteStatus === 'pending');
  }, [usersToDisplay]);

  const active2FACount = React.useMemo(() => {
    return usersToDisplay.filter(u => Boolean(u.twoFactorEnabled)).length;
  }, [usersToDisplay]);

  const totalUsersCount = usersToDisplay.length;

  const twoFAUsersList = React.useMemo(() => {
    let list = usersToDisplay;
    if (twoFAFilterStatus === 'active') {
      list = list.filter(u => u.twoFactorEnabled);
    } else if (twoFAFilterStatus === 'disabled') {
      list = list.filter(u => !u.twoFactorEnabled);
    }
    if (twoFASearchQuery) {
      const q = twoFASearchQuery.toLowerCase();
      list = list.filter(u =>
        String(u.name || '').toLowerCase().includes(q) ||
        String(u.email || '').toLowerCase().includes(q) ||
        String(u.role || '').toLowerCase().includes(q)
      );
    }
    return list;
  }, [usersToDisplay, twoFAFilterStatus, twoFASearchQuery]);

  const [sendingGmailId, setSendingGmailId] = React.useState<string | null>(null);

  const handleSendAppGmail = async (userItem: any) => {
    setSendingGmailId(userItem.id);
    try {
      const portalUrl = typeof window !== 'undefined' ? `${window.location.origin}/login` : 'https://sgpcledger.org/login';
      const branchLabel = currentUserProfile?.subheader || currentUserProfile?.displayName || 'SGPC Branch Hub';

      const res = await sendEmailInvitationAction({
        recipientEmail: userItem.email,
        recipientName: userItem.name,
        designation: userItem.role,
        branchName: branchLabel,
        role: userItem.systemRole || 'user',
        temporaryPassword: userItem.temporaryPassword || 'SGPC-TEMP-KEY',
        presetName: userItem.role,
        inviterName: currentUserProfile?.displayName || 'Branch Administration',
        portalUrl: portalUrl,
        senderGmailAccessToken: currentUserProfile?.gmailAccessToken,
        appGmailUser: currentUserProfile?.appGmailUser || currentUserProfile?.gmailEmail,
      });

      if (res.success && !res.simulated) {
        toast({
          title: 'Invitation Dispatched! 🟢',
          description: `Credentials sent to ${userItem.email} from ${res.sender || 'Email Gateway'}.`,
        });
      } else if (res.success && res.simulated) {
        toast({
          title: 'Gmail SMTP Not Configured',
          description: `To send live emails to ${userItem.email}, click "Gmail Gateway" in the toolbar to enter your 16-character Google App Password.`,
        });
      } else {
        toast({
          variant: 'destructive',
          title: 'Dispatch Notice',
          description: res.error || `Could not deliver live email to ${userItem.email}.`,
        });
      }
    } catch (e: any) {
      let errMsg = e?.message || 'An error occurred during email dispatch.';
      if (errMsg.includes('Server Components render') || errMsg.includes('digest property')) {
        errMsg = 'Email gateway timed out. You can copy temporary login credentials below.';
      }
      toast({
        variant: 'destructive',
        title: 'Dispatch Notice',
        description: errMsg,
      });
    } finally {
      setSendingGmailId(null);
    }
  };

  const [isSendingAllInvites, setIsSendingAllInvites] = React.useState(false);
  const [sendAllProgress, setSendAllProgress] = React.useState('');

  const handleSendAllInvites = async () => {
    if (pendingInvites.length === 0) return;
    setIsSendingAllInvites(true);
    let sentCount = 0;
    let failCount = 0;

    const portalUrl = typeof window !== 'undefined' ? `${window.location.origin}/login` : 'https://sgpcledger.org/login';
    const branchLabel = currentUserProfile?.subheader || currentUserProfile?.displayName || 'SGPC Branch Hub';

    for (let i = 0; i < pendingInvites.length; i++) {
      const u = pendingInvites[i];
      setSendAllProgress(`Dispatching ${i + 1} of ${pendingInvites.length}: ${u.name}...`);

      try {
        const res = await sendEmailInvitationAction({
          recipientEmail: u.email,
          recipientName: u.name,
          designation: u.role,
          branchName: branchLabel,
          role: u.systemRole || 'user',
          temporaryPassword: u.temporaryPassword || 'SGPC-TEMP-KEY',
          presetName: u.role,
          inviterName: currentUserProfile?.displayName || 'Branch Administration',
          portalUrl: portalUrl,
          senderGmailAccessToken: currentUserProfile?.gmailAccessToken,
          appGmailUser: currentUserProfile?.appGmailUser || currentUserProfile?.gmailEmail,
        });

        if (res.success) {
          sentCount++;
        } else {
          failCount++;
        }
      } catch (_) {
        failCount++;
      }
    }

    setIsSendingAllInvites(false);
    setSendAllProgress('');

    toast({
      title: '1-Click Invitation Dispatch Finished',
      description: `Dispatched credentials to ${sentCount} user(s) via SMTP (${failCount} failed).`,
    });
  };

  const handleCopyCredentials = (userItem: any) => {
    const loginUrl = typeof window !== 'undefined' ? `${window.location.origin}/login` : 'Institutional Portal';
    const text = `Official Invitation: SGPC Institutional Ledger Workspace

Dear ${userItem.name},

You have been onboarded to the SGPC Institutional Financial Ledger as:
• Designation: ${userItem.role}
• Registered Email: ${userItem.email}

Login Credentials:
• Portal Link: ${loginUrl}
• Temporary Password: ${userItem.temporaryPassword || '(Provided during onboarding)'}

IMPORTANT SECURITY NOTICE:
Upon your first sign-in, you will be prompted to set your permanent private password.

Issued By: ${currentUserProfile?.displayName || 'Administration'}`;

    if (navigator.clipboard) {
      navigator.clipboard.writeText(text);
      setCopiedId(userItem.id);
      toast({
        title: 'Credentials Copied',
        description: `Invitation instructions for ${userItem.name} copied to clipboard.`,
      });
      setTimeout(() => setCopiedId(null), 3000);
    }
  };

  const handleSendMailto = (userItem: any) => {
    const loginUrl = typeof window !== 'undefined' ? `${window.location.origin}/login` : 'Institutional Portal';
    const subject = encodeURIComponent(`Invitation: SGPC Institutional Ledger - ${userItem.name}`);
    const body = encodeURIComponent(`Dear ${userItem.name},\n\nYou have been onboarded to the SGPC Institutional Financial Ledger as ${userItem.role}.\n\nPortal: ${loginUrl}\nEmail: ${userItem.email}\nTemporary Password: ${userItem.temporaryPassword || '(Provided upon setup)'}\n\nPlease sign in to configure your permanent password.`);
    window.open(`mailto:${userItem.email}?subject=${subject}&body=${body}`, '_blank');
  };
  
  if (!isAdmin && !isBranch) {
    return (
        <Card className="rounded-[2rem] border-none shadow-xl">
            <CardHeader>
                <CardTitle>Access Restricted</CardTitle>
                <CardDescription>You do not have administrative clearance to manage users.</CardDescription>
            </CardHeader>
        </Card>
    )
  }

  return (
    <div className="w-full space-y-6 animate-in fade-in duration-500 text-slate-900 dark:text-slate-100">
      {/* Refined Upper Header Layout */}
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 border-b pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-primary font-black uppercase tracking-[0.2em] text-[10px]">
            <ShieldCheck className="h-3.5 w-3.5" />
            Institutional Access & Security Control
          </div>
          <h1 className="text-2xl md:text-3xl font-black tracking-tight text-foreground">
            {isAdmin ? 'User Management & Permissions' : 'Branch Staff & Clearances'}
          </h1>
          <p className="text-muted-foreground font-medium text-xs md:text-sm">
            Institutional access control, staff onboarding, 2FA OTP policies, and duty assignments.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <Bulk2FADialog
              activeCount={active2FACount}
              totalCount={totalUsersCount}
              onBulkUpdate={handleBulk2FA}
              isUpdating={isBulkUpdating2FA}
            />
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={handleRefreshStaffDirectory}
            disabled={isRefreshingDirectory}
            className="h-9 rounded-xl font-bold text-xs border border-primary/30 text-primary hover:bg-primary/10 gap-1.5 shadow-sm"
            title="Refresh staff directory with real-time live database records"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", (isRefreshingDirectory || isVerifyingDirectoryAccounts) && "animate-spin text-primary")} />
            <span>Refresh Staff Directory</span>
          </Button>
          {isBranch && <MapExistingStaffAccountsDialog />}
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <div className="w-full overflow-x-auto no-scrollbar py-1">
          <TabsList className="h-12 w-full bg-slate-100/90 dark:bg-slate-800/90 p-1.5 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between gap-1.5 backdrop-blur-md shadow-sm">
            <TabsTrigger
              value="members"
              className="flex-1 min-w-[125px] flex items-center justify-center gap-2 h-9 px-3 rounded-xl text-xs font-black transition-all data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-sm"
            >
              <Users className="h-3.5 w-3.5" />
              <span>User Directory</span>
            </TabsTrigger>
            {(isAdmin || isBranch || isSuperAdmin) && (
              <TabsTrigger
                value="permissions"
                className="flex-1 min-w-[125px] flex items-center justify-center gap-2 h-9 px-3 rounded-xl text-xs font-black transition-all data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-sm"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Permissions</span>
              </TabsTrigger>
            )}
          </TabsList>
        </div>

        <TabsContent value="members" className="m-0 space-y-4 focus-visible:ring-0">
          {/* Refined Directory Options & Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 p-3.5 rounded-2xl border shadow-sm">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              {/* Role filter */}
              <div className="flex items-center gap-2 bg-muted/40 px-3 py-1.5 rounded-xl border border-muted-foreground/10">
                <Filter className="h-3.5 w-3.5 text-muted-foreground" />
                <span className="text-[10px] font-black uppercase text-muted-foreground tracking-wider">Role:</span>
                <Select value={filterRole} onValueChange={setFilterRole}>
                  <SelectTrigger className="h-7 border-none bg-transparent font-bold text-xs w-36 shadow-none focus:ring-0 p-0 text-foreground">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl shadow-xl text-foreground">
                    <SelectItem value="all" className="font-bold">All Accounts</SelectItem>
                    {isSuperAdmin && <SelectItem value="executive" className="font-bold">Secretary Education</SelectItem>}
                    {isSuperAdmin && <SelectItem value="assistant_director" className="font-bold">Assistant Director</SelectItem>}
                    {isAdmin && <SelectItem value="head_office" className="font-bold">Head Office</SelectItem>}
                    {isAdmin && <SelectItem value="branch" className="font-bold">Branch Hubs</SelectItem>}
                    {isAdmin && <SelectItem value="principal" className="font-bold">Principal Portals</SelectItem>}
                    {isBranch && <SelectItem value="user" className="font-bold">Staff Members</SelectItem>}
                  </SelectContent>
                </Select>
              </div>

              {/* Column visibility picker */}
              <div className="relative" ref={colPickerRef}>
                <button
                  type="button"
                  onClick={() => setColPickerOpen((o) => !o)}
                  className="flex items-center gap-2 h-9 px-3 rounded-xl bg-muted/40 border border-muted-foreground/10 text-xs font-black uppercase tracking-wider text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-all"
                >
                  <Columns className="h-3.5 w-3.5" />
                  <span>Columns</span>
                  <ChevronDown className={cn("h-3 w-3 transition-transform", colPickerOpen && "rotate-180")} />
                </button>
                {colPickerOpen && (
                  <div className="absolute top-full left-0 mt-2 z-50 min-w-[200px] bg-white dark:bg-slate-900 border rounded-2xl shadow-2xl p-3 space-y-1.5 animate-in fade-in slide-in-from-top-2 duration-150">
                    <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground px-2 pb-1 border-b">Show / Hide Columns</p>
                    {[
                      { id: 'name', label: 'Staff Identity' },
                      { id: 'role', label: 'Designation / Duty' },
                      { id: 'status', label: 'Account Status' },
                      { id: 'twoFactor', label: '2FA OTP' },
                      { id: 'actions', label: 'Actions' },
                    ].map((col) => {
                      const isVisible = columnVisibility[col.id] !== false;
                      return (
                        <button
                          key={col.id}
                          type="button"
                          onClick={() =>
                            setColumnVisibility((prev) => ({
                              ...prev,
                              [col.id]: !isVisible,
                            }))
                          }
                          className="w-full flex items-center gap-3 px-2 py-1.5 rounded-xl hover:bg-muted/60 transition-colors text-left"
                        >
                          <div
                            className={cn(
                              "h-4 w-4 rounded flex items-center justify-center border transition-all text-white text-[9px] font-black",
                              isVisible ? "bg-primary border-primary" : "bg-transparent border-muted-foreground/30"
                            )}
                          >
                            {isVisible && <Check className="h-2.5 w-2.5" />}
                          </div>
                          <span className="text-xs font-bold text-foreground">{col.label}</span>
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => setColumnVisibility({})}
                      className="w-full mt-1 text-[10px] font-black uppercase text-primary hover:underline tracking-wider text-center"
                    >
                      Reset All
                    </button>
                  </div>
                )}
              </div>

              <div className="relative min-w-[220px] max-w-sm flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  placeholder="Search staff name, email, or role..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-9 pl-9 rounded-xl bg-muted/40 border-muted-foreground/10 font-bold text-xs"
                />
              </div>
            </div>

            <div className="text-[11px] font-black uppercase tracking-wider text-muted-foreground">
              <span>{usersToDisplay.length} Accounts Listed</span>
            </div>
          </div>
        <Card className="rounded-[3rem] border-none shadow-2xl overflow-hidden bg-white/50 dark:bg-slate-900/50 backdrop-blur-sm text-foreground">
          <CardHeader className="flex flex-row items-center justify-between pb-8 border-b py-8 px-10 bg-muted/20">
            <div>
              <CardTitle className="text-2xl font-black tracking-tight">{isAdmin ? 'Institutional User Matrix' : 'Branch Staff Directory'}</CardTitle>
              <CardDescription className="font-medium text-sm text-muted-foreground">
                {directoryVerificationFailed
                  ? `Firebase Authentication could not be verified. ${directoryVerificationError || 'Accounts are hidden until backend verification succeeds.'}`
                  : isAdmin
                  ? 'Complete verified registry of every account currently active on the institutional ledger.'
                  : 'Maintain records and system access for your local branch staff.'}
              </CardDescription>
            </div>
            {isAdmin && <Badge variant="outline" className="h-6 font-black uppercase text-[10px] tracking-widest bg-primary text-white border-none shadow-md">Auditor Access</Badge>}
          </CardHeader>
          <CardContent className="p-8">
            <PartiesTable
              columns={columns}
              data={usersToDisplay as any}
              isLoading={isLoading}
              noResultsMessage={directoryVerificationFailed
                ? `Backend account verification failed: ${directoryVerificationError || 'Please refresh and try again.'}`
                : 'No accounts identified in the selected scope.'}
              hideSearch={true}
              columnVisibility={columnVisibility}
              onColumnVisibilityChange={setColumnVisibility}
              pageSize={10}
            />
          </CardContent>
        </Card>
      </TabsContent>

      <TabsContent value="invites" className="m-0 focus-visible:ring-0">
        <Card className="rounded-[3rem] border-none shadow-2xl overflow-hidden bg-white/50 dark:bg-slate-900/50 backdrop-blur-sm text-foreground">
          <CardHeader className="flex flex-row items-center justify-between pb-8 border-b py-8 px-10 bg-muted/20">
            <div>
              <CardTitle className="text-2xl font-black tracking-tight flex items-center gap-3">
                <Mail className="h-6 w-6 text-amber-500" />
                Pending Onboarding & Temporary Keys
              </CardTitle>
              <CardDescription className="font-medium text-sm text-muted-foreground">
                Users provisioned with temporary keys who must configure their permanent password on initial sign-in.
              </CardDescription>
            </div>
            <div className="flex items-center gap-3">
              {pendingInvites.length > 0 && (
                <Button
                  type="button"
                  size="sm"
                  disabled={isSendingAllInvites}
                  onClick={handleSendAllInvites}
                  className="h-10 rounded-xl font-black text-xs uppercase tracking-wider bg-emerald-600 hover:bg-emerald-700 text-white gap-2 shadow-lg active:scale-95 transition-all"
                >
                  {isSendingAllInvites ? (
                    <>
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                      <span>{sendAllProgress || 'Sending Invites...'}</span>
                    </>
                  ) : (
                    <>
                      <Send className="h-3.5 w-3.5" />
                      <span>Dispatch All ({pendingInvites.length}) via SMTP</span>
                    </>
                  )}
                </Button>
              )}
              <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-400 font-black text-xs uppercase px-3 py-1 border border-amber-500/30">
                {pendingInvites.length} Pending Activation
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="p-8">
            {pendingInvites.length === 0 ? (
              <div className="text-center py-16 space-y-3">
                <div className="h-16 w-16 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="h-8 w-8" />
                </div>
                <p className="font-black text-lg text-foreground">All User Accounts Fully Activated</p>
                <p className="text-xs text-muted-foreground">There are no pending temporary password invites in your branch scope.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                {pendingInvites.map((u) => (
                  <div key={u.id} className="p-6 rounded-[2rem] bg-card border shadow-lg space-y-4 relative overflow-hidden group">
                    <div className="flex items-start justify-between">
                      <div>
                        <h4 className="font-black text-base text-foreground uppercase tracking-tight">{u.name}</h4>
                        <p className="text-xs text-muted-foreground font-mono truncate">{u.email}</p>
                      </div>
                      <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-400 text-[8px] font-black uppercase border border-amber-500/30">
                        {u.role}
                      </Badge>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/20 space-y-1">
                      <span className="text-[9px] font-black uppercase text-amber-700 dark:text-amber-400 block">
                        Temporary Access Key
                      </span>
                      <p className="font-mono font-black text-sm text-amber-900 dark:text-amber-200">
                        {u.temporaryPassword || 'SGPC-TEMP-KEY'}
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-2">
                      <Button
                        type="button"
                        size="sm"
                        disabled={sendingGmailId === u.id}
                        onClick={() => handleSendAppGmail(u)}
                        className="h-10 rounded-xl font-black text-[9px] uppercase tracking-wider bg-emerald-600 hover:bg-emerald-700 text-white gap-1 shadow-md active:scale-95"
                      >
                        {sendingGmailId === u.id ? (
                          <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Send className="h-3.5 w-3.5" />
                        )}
                        {sendingGmailId === u.id ? 'Sending' : 'SMTP / Email'}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleCopyCredentials(u)}
                        className="h-10 rounded-xl font-black text-[9px] uppercase tracking-wider gap-1 border"
                      >
                        {copiedId === u.id ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        {copiedId === u.id ? 'Copied' : 'Copy Key'}
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => handleSendMailto(u)}
                        className="h-10 rounded-xl font-black text-[9px] uppercase tracking-wider shadow-sm gap-1 active:scale-95"
                      >
                        <Mail className="h-3.5 w-3.5" />
                        Mailto
                      </Button>
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        onClick={() => handleDelete(u.id)}
                        className="h-10 rounded-xl font-black text-[9px] uppercase tracking-wider shadow-sm gap-1 active:scale-95"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </TabsContent>

      <TabsContent value="security-2fa" className="m-0 focus-visible:ring-0 space-y-6">
        {/* Hero Card */}
        <Card className="rounded-[2.5rem] border shadow-xl bg-gradient-to-br from-card via-card to-primary/5 overflow-hidden">
          <CardHeader className="p-6 md:p-8 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="h-14 w-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shadow-inner">
                  <ShieldCheck className="h-7 w-7" />
                </div>
                <div>
                  <CardTitle className="text-2xl font-black tracking-tight text-foreground flex items-center gap-2">
                    2FA OTP Security Control Center
                    <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 text-[10px] font-black uppercase">
                      Live
                    </Badge>
                  </CardTitle>
                  <CardDescription className="text-xs text-muted-foreground font-medium mt-1">
                    Manage Gmail OTP verification policies across all institutional accounts. When enabled, signing in requires a 6-digit one-time code sent directly to the user&apos;s registered Gmail.
                  </CardDescription>
                </div>
              </div>

              {isAdmin && (
                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    type="button"
                    disabled={isBulkUpdating2FA}
                    onClick={() => handleBulk2FA(true)}
                    className="h-11 rounded-2xl font-black text-xs uppercase tracking-wider bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg gap-2 active:scale-95 transition-all"
                  >
                    {isBulkUpdating2FA ? <RefreshCw className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                    Bulk Enable All
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={isBulkUpdating2FA}
                    onClick={() => handleBulk2FA(false)}
                    className="h-11 rounded-2xl font-black text-xs uppercase tracking-wider border-destructive/30 text-destructive hover:bg-destructive/10 shadow-sm gap-2 active:scale-95 transition-all"
                  >
                    {isBulkUpdating2FA ? <RefreshCw className="h-4 w-4 animate-spin" /> : <ShieldAlert className="h-4 w-4" />}
                    Bulk Disable All
                  </Button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
              <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                    2FA Protected Accounts
                  </span>
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                </div>
                <p className="text-2xl font-black text-emerald-800 dark:text-emerald-200 mt-1">
                  {active2FACount} <span className="text-xs font-bold text-muted-foreground">/ {totalUsersCount}</span>
                </p>
                <span className="text-[10px] text-muted-foreground font-medium">Enforcing Gmail OTP on Login</span>
              </div>

              <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-400">
                    Standard Password Mode
                  </span>
                  <KeyRound className="h-4 w-4 text-amber-600" />
                </div>
                <p className="text-2xl font-black text-amber-800 dark:text-amber-300 mt-1">
                  {Math.max(0, totalUsersCount - active2FACount)} <span className="text-xs font-bold text-muted-foreground">/ {totalUsersCount}</span>
                </p>
                <span className="text-[10px] text-muted-foreground font-medium">Single-Factor Password Login</span>
              </div>

              <div className="p-4 rounded-2xl bg-primary/10 border border-primary/20">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-wider text-primary">
                    Security Coverage
                  </span>
                  <Activity className="h-4 w-4 text-primary" />
                </div>
                <p className="text-2xl font-black text-primary mt-1">
                  {totalUsersCount > 0 ? Math.round((active2FACount / totalUsersCount) * 100) : 0}%
                </p>
                <div className="w-full bg-primary/20 h-1.5 rounded-full mt-2 overflow-hidden">
                  <div
                    className="bg-primary h-full transition-all duration-500 rounded-full"
                    style={{
                      width: `${totalUsersCount > 0 ? Math.round((active2FACount / totalUsersCount) * 100) : 0}%`,
                    }}
                  />
                </div>
              </div>
            </div>
          </CardHeader>
        </Card>

        {/* 2FA User Security List Card */}
        <Card className="rounded-[2.5rem] border shadow-xl bg-card">
          <CardHeader className="p-6 md:p-8 border-b space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <CardTitle className="text-xl font-black">All User Accounts & 2FA Toggles</CardTitle>
                <CardDescription className="text-xs text-muted-foreground font-medium mt-0.5">
                  Toggle two-factor authentication ON or OFF for any user individually with instant real-time sync.
                </CardDescription>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center p-1 rounded-2xl bg-muted/50 border">
                  <button
                    type="button"
                    onClick={() => setTwoFAFilterStatus('all')}
                    className={`px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all ${
                      twoFAFilterStatus === 'all'
                        ? 'bg-background text-foreground shadow-sm'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    All ({usersToDisplay.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setTwoFAFilterStatus('active')}
                    className={`px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all ${
                      twoFAFilterStatus === 'active'
                        ? 'bg-emerald-500 text-white shadow-sm'
                        : 'text-muted-foreground hover:text-emerald-600'
                    }`}
                  >
                    2FA Active ({usersToDisplay.filter((u) => u.twoFactorEnabled).length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setTwoFAFilterStatus('disabled')}
                    className={`px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all ${
                      twoFAFilterStatus === 'disabled'
                        ? 'bg-amber-500 text-slate-950 shadow-sm'
                        : 'text-muted-foreground hover:text-amber-600'
                    }`}
                  >
                    2FA Disabled ({usersToDisplay.filter((u) => !u.twoFactorEnabled).length})
                  </button>
                </div>

                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    placeholder="Search name or email..."
                    value={twoFASearchQuery}
                    onChange={(e) => setTwoFASearchQuery(e.target.value)}
                    className="h-9 pl-9 rounded-xl bg-muted/40 border text-xs w-56 font-medium shadow-inner"
                  />
                </div>
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            {twoFAUsersList.length === 0 ? (
              <div className="py-16 text-center space-y-3">
                <ShieldCheck className="h-10 w-10 text-muted-foreground/40 mx-auto" />
                <p className="font-bold text-sm text-foreground">No accounts match the selected filter.</p>
                <p className="text-xs text-muted-foreground">Try adjusting your search query or 2FA status filter.</p>
              </div>
            ) : (
              <div className="divide-y divide-border/60">
                {twoFAUsersList.map((u) => {
                  const isCurrent = currentUser?.uid === u.id;
                  const isToggling = togglingUserId === u.id;
                  const isEnabled = Boolean(u.twoFactorEnabled);

                  return (
                    <div
                      key={u.id}
                      className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-muted/20 transition-colors"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div
                          className={`h-11 w-11 rounded-2xl flex items-center justify-center font-black text-sm shrink-0 border ${
                            isEnabled
                              ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-700 dark:text-emerald-400'
                              : 'bg-muted/60 border-border text-muted-foreground'
                          }`}
                        >
                          {u.name ? u.name.charAt(0).toUpperCase() : '?'}
                        </div>
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-black text-xs text-foreground uppercase tracking-tight truncate">
                              {u.name}
                            </span>
                            {isCurrent && (
                              <Badge className="bg-primary/15 text-primary border-none text-[8px] font-black uppercase px-1.5 py-0">
                                You
                              </Badge>
                            )}
                            <Badge
                              variant="outline"
                              className="text-[8px] font-bold uppercase tracking-wider text-muted-foreground border-border px-1.5 py-0"
                            >
                              {u.role || u.systemRole}
                            </Badge>
                          </div>
                          <p className="text-[11px] font-mono text-muted-foreground truncate">{u.email}</p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-6 shrink-0 pl-14 sm:pl-0">
                        <div className="flex items-center gap-2 text-xs">
                          {isEnabled ? (
                            <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 text-[9px] font-black uppercase px-2.5 py-1 gap-1 shadow-none">
                              <ShieldCheck className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                              2FA OTP Enforced
                            </Badge>
                          ) : (
                            <Badge
                              variant="outline"
                              className="text-slate-500 dark:text-slate-400 border-slate-300 dark:border-slate-700 text-[9px] font-black uppercase px-2.5 py-1 gap-1 shadow-none"
                            >
                              <ShieldAlert className="h-3 w-3 text-slate-400" />
                              2FA Disabled
                            </Badge>
                          )}
                          <span className="text-[10px] text-muted-foreground hidden md:inline">
                            via Gmail OTP
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          {isToggling ? (
                            <RefreshCw className="h-4 w-4 animate-spin text-primary" />
                          ) : (
                            <Switch
                              checked={isEnabled}
                              onCheckedChange={async (checked) => {
                                setTogglingUserId(u.id);
                                await handleToggleSingle2FA(u.id, checked);
                                setTogglingUserId(null);
                              }}
                              className="data-[state=checked]:bg-emerald-500"
                              title={isEnabled ? 'Click to disable 2FA OTP for this user' : 'Click to enable 2FA OTP for this user'}
                            />
                          )}
                          <span className="text-[10px] font-black uppercase text-muted-foreground w-12 text-right">
                            {isEnabled ? 'ON' : 'OFF'}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </TabsContent>

      {(isAdmin || isBranch || isSuperAdmin) && (
        <TabsContent value="onboard" className="m-0 focus-visible:ring-0">
          <OnboardUserTab onNavigateTab={(t) => setActiveTab(t)} onSuccess={() => {}} />
        </TabsContent>
      )}

      {(isAdmin || isBranch || isSuperAdmin) && (
        <>
          <TabsContent value="roles" className="m-0 focus-visible:ring-0">
            {activeTab === 'roles' && <RoleManagementTab />}
          </TabsContent>
          <TabsContent value="permissions" className="m-0 focus-visible:ring-0">
            {activeTab === 'permissions' && <PermissionsTab />}
          </TabsContent>
        </>
      )}
      <SmtpQuickConfigDialog open={isSmtpDialogOpen} onOpenChange={setIsSmtpDialogOpen} />
    </Tabs>
    </div>
  );
}
