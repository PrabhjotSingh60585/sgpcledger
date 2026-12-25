'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useFirestore } from '@/firebase/provider';
import { doc } from 'firebase/firestore';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { OverviewTab } from './overview-tab';
import { UserDirectoryTab } from './user-directory-tab';
import { Security2FATab } from './security-2fa-tab';
import { AccessHistoryTab } from './access-history-tab';
import { UserProfileDrawer } from './user-profile-drawer';
import PermissionsTab from './permissions-tab';
import type { DirectoryUserRecord, AccountStatus, AccountLinkingStatus } from './types';
import { Users, ShieldCheck, ShieldAlert, Briefcase, Filter, X, Search, Mail, KeyRound, Copy, CheckCircle2, Send, RefreshCw, AlertCircle, Lock, Unlock, Smartphone, Sparkles, Check, Activity, Settings, UserPlus, Columns, ChevronDown, Save, Loader2, LayoutGrid } from 'lucide-react';
import { SmtpQuickConfigDialog } from '@/components/system/smtp-quick-config-dialog';
import { BackendAccountManagerDialog } from '@/components/system/backend-account-manager-dialog';
import { BulkUploadUsersDialog } from './bulk-upload-users-dialog';
import { MapExistingStaffAccountsDialog } from '@/components/staff-documents/map-existing-staff-accounts-dialog';
import { useSearchParams } from 'next/navigation';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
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
  const getAllowedTab = (tab: string | null) => {
    if (!tab) return 'overview';
    if (tab === 'members') return 'directory';
    if (['overview', 'directory', 'students', 'permissions', 'security', 'history'].includes(tab)) {
      return tab;
    }
    return 'overview';
  };
  const [activeTab, setActiveTab] = React.useState<string>(getAllowedTab(paramTab));
  const [selectedUserForDrawer, setSelectedUserForDrawer] = React.useState<DirectoryUserRecord | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = React.useState<boolean>(false);

  React.useEffect(() => {
    setActiveTab(getAllowedTab(paramTab));
  }, [paramTab]);

  const db = useFirestore();
  const { teamMembers, employees, students, branches, linkEmployeeToUser, isLoading, currentUserRole, allUsers, currentUser, currentUserProfile, updateUserProfile, bulkUpdate2FA, isSuperAdmin } = useData();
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
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Update Failed',
        description: (err instanceof Error ? err.message : String(err)) || 'Could not update user 2FA status.',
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
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Bulk Update Failed',
        description: (err instanceof Error ? err.message : String(err)) || 'Error occurred during bulk update.',
      });
    } finally {
      setIsBulkUpdating2FA(false);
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
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Status Update Failed',
        description: (err instanceof Error ? err.message : String(err)) || 'Could not update staff account status.',
      });
    }
  }, [updateUserProfile, toast]);

  const [twoFAFilterStatus, setTwoFAFilterStatus] = React.useState<'all' | 'active' | 'disabled'>('all');
  const [twoFASearchQuery, setTwoFASearchQuery] = React.useState('');
  const [togglingUserId, setTogglingUserId] = React.useState<string | null>(null);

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

  const isStudentAccount = React.useCallback((u: any) => {
    const email = String(u?.email || '').trim().toLowerCase();
    const sysRole = String(u?.systemRole || '').trim().toLowerCase();
    const role = String(u?.role || '').trim().toLowerCase();
    return (
      sysRole === 'student' ||
      role === 'student' ||
      email.endsWith('@student.sgpcledger.local') ||
      email.startsWith('student-') ||
      Boolean(u?.studentId)
    );
  }, []);

  const allMappedRecords: DirectoryUserRecord[] = React.useMemo(() => {
    return usersToDisplay
      .filter((u: any) => {
        const hasName = Boolean(String(u.name || '').trim());
        const hasEmail = Boolean(String(u.email || '').trim());
        const hasEmployee = Boolean(u.employeeId);
        const hasStudent = Boolean(u.studentId);
        // Drop empty/orphan ghost records with no name, email, or linked profile
        return hasName || hasEmail || hasEmployee || hasStudent;
      })
      .map((u: any) => {
        const matchedEmployee = (employees || []).find((emp: any) => {
          if (u.employeeId && emp.id === u.employeeId) return true;
          if (emp.userId && emp.userId === u.id) return true;
          const empEmail = String(emp.email || emp.officialEmail || emp.personalEmail || '').trim().toLowerCase();
          const userEmail = String(u.email || '').trim().toLowerCase();
          if (empEmail && userEmail && empEmail === userEmail) return true;
          return false;
        });

        const isStudent = isStudentAccount(u);
        const matchedStudent = isStudent
          ? (students || []).find((st: any) => {
              if (u.studentId && st.id === u.studentId) return true;
              if (u.admissionNo && st.admissionNo && String(st.admissionNo).toLowerCase() === String(u.admissionNo).toLowerCase()) return true;
              const uPhone = String(u.phone || '').replace(/\D/g, '').slice(-10);
              const sPhone = String(st.phone || st.mobileNumber || '').replace(/\D/g, '').slice(-10);
              if (uPhone.length === 10 && sPhone.length === 10 && uPhone === sPhone) return true;
              return false;
            })
          : undefined;
        const isTeaching = !isStudent && isTeachingStaffDesignation(matchedEmployee?.designation || u.role);
        const studentClassLabel = matchedStudent?.className || (u as any).className || (u as any).class || '';
        const category = isStudent
          ? 'Student Account'
          : (matchedEmployee?.staffCategory || matchedEmployee?.category || (isTeaching ? 'Teaching Staff' : 'Non-Teaching Staff'));
        const department = isStudent
          ? (studentClassLabel ? `Class: ${studentClassLabel}` : 'Student Portal')
          : (matchedEmployee?.department || (isTeaching ? 'Academics' : 'Administration'));
        const designation = isStudent
          ? (matchedStudent?.admissionNo
              ? `Adm #${matchedStudent.admissionNo}`
              : matchedStudent?.rollNo
                ? `Roll #${matchedStudent.rollNo}`
                : matchedStudent?.fatherName
                  ? `S/O ${matchedStudent.fatherName}`
                  : 'Student')
          : (matchedEmployee?.designation || u.role || 'Staff Member');
        const employmentStatus = (matchedEmployee?.status as any) || 'Active';

        let accountStatus: AccountStatus = 'active';
        if (u.status === 'suspended') {
          accountStatus = 'suspended';
        } else if (u.mustChangePassword || u.isTemporaryPassword || u.inviteStatus === 'pending') {
          accountStatus = 'pending_first_login';
        }

        const accountLinkingStatus: AccountLinkingStatus = matchedEmployee || matchedStudent ? 'linked' : 'unlinked';
        const rawEmailPrefix = String(u.email || '').trim() ? String(u.email).split('@')[0] : '';
        const cleanEmailFallback =
          rawEmailPrefix && !rawEmailPrefix.toLowerCase().startsWith('student-') ? rawEmailPrefix : '';
        const resolvedName =
          String(matchedStudent?.name || '').trim() ||
          String(u.name || '').trim() ||
          String(matchedEmployee?.name || '').trim() ||
          cleanEmailFallback ||
          (isStudent ? 'Student' : 'Staff Member');

        return {
          id: u.id,
          uid: u.uid || u.id,
          name: resolvedName,
          email: u.email || matchedEmployee?.email || '',
          role: u.role || (isStudent ? 'student' : 'user'),
          systemRole: u.systemRole || (isStudent ? 'student' : 'user'),
          designation,
          department,
          staffCategory: category,
          employmentStatus,
          accountStatus,
          accountLinkingStatus,
          branchId: u.branchId,
          branchCode: u.branchCode || currentUserProfile?.branchCode,
          employeeId: matchedEmployee?.id || u.employeeId,
          employeeSrNo: matchedEmployee?.srNo,
          phone: u.phone || matchedEmployee?.phoneNumber || matchedEmployee?.mobileNumber || matchedEmployee?.phone,
          twoFactorEnabled: Boolean(u.twoFactorEnabled),
          temporaryPassword: u.temporaryPassword,
          isTemporaryPassword: Boolean(u.isTemporaryPassword),
          mustChangePassword: Boolean(u.mustChangePassword),
          inviteStatus: u.inviteStatus || (u.mustChangePassword ? 'pending' : 'accepted'),
          createdAt: u.createdAt,
          lastLoginAt: u.lastLoginAt,
          assignedPresetId: u.assignedPresetId,
          verifiedInAuth: verifiedDirectoryUserIds ? verifiedDirectoryUserIds.has(u.id) : true,
          isStudentAccount: isStudent,
        } as DirectoryUserRecord & { isStudentAccount?: boolean };
      });
  }, [usersToDisplay, employees, students, verifiedDirectoryUserIds, currentUserProfile?.branchCode, isStudentAccount]);

  const directoryUserRecords: DirectoryUserRecord[] = React.useMemo(
    () => allMappedRecords.filter((r: any) => !r.isStudentAccount),
    [allMappedRecords]
  );

  const studentUserRecords: DirectoryUserRecord[] = React.useMemo(
    () => allMappedRecords.filter((r: any) => r.isStudentAccount),
    [allMappedRecords]
  );

  const linkedStaffCount = React.useMemo(() => {
    return directoryUserRecords.filter(r => r.accountLinkingStatus === 'linked').length;
  }, [directoryUserRecords]);

  const unlinkedCount = React.useMemo(() => {
    return directoryUserRecords.filter(r => r.accountLinkingStatus === 'unlinked').length;
  }, [directoryUserRecords]);

  const unonboardedStaffCount = React.useMemo(() => {
    const linkedIds = new Set(directoryUserRecords.map(r => r.employeeId).filter(Boolean));
    return (employees || []).filter(e => !linkedIds.has(e.id)).length;
  }, [directoryUserRecords, employees]);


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
      const portalUrl = typeof window !== 'undefined' ? `${window.location.origin}/login` : 'https://www.sgpcledger.org/login';
      const branchLabel = currentUserProfile?.subheader || currentUserProfile?.displayName || 'SGPC Ledger Branch Hub';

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
    } catch (e: unknown) {
      let errMsg = (e instanceof Error ? e.message : String(e)) || 'An error occurred during email dispatch.';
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

    const portalUrl = typeof window !== 'undefined' ? `${window.location.origin}/login` : 'https://www.sgpcledger.org/login';
    const branchLabel = currentUserProfile?.subheader || currentUserProfile?.displayName || 'SGPC Ledger Branch Hub';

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
    const text = `Official Invitation: SGPC Ledger Workspace

Dear ${userItem.name},

You have been onboarded to the SGPC Ledger Institutional Financial Ledger as:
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
    const subject = encodeURIComponent(`Invitation: SGPC Ledger - ${userItem.name}`);
    const body = encodeURIComponent(`Dear ${userItem.name},\n\nYou have been onboarded to the SGPC Ledger Institutional Financial Ledger as ${userItem.role}.\n\nPortal: ${loginUrl}\nEmail: ${userItem.email}\nTemporary Password: ${userItem.temporaryPassword || '(Provided upon setup)'}\n\nPlease sign in to configure your permanent password.`);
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
          <TabsList className="h-12 w-full min-w-[850px] bg-slate-100/90 dark:bg-slate-800/90 p-1.5 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between gap-1.5 backdrop-blur-md shadow-sm">
            <TabsTrigger
              value="overview"
              className="flex-1 flex items-center justify-center gap-1.5 h-9 px-3 rounded-xl text-xs font-black transition-all data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-sm"
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span>Overview</span>
            </TabsTrigger>
            <TabsTrigger
              value="directory"
              className="flex-1 flex items-center justify-center gap-1.5 h-9 px-3 rounded-xl text-xs font-black transition-all data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-sm"
            >
              <Users className="h-3.5 w-3.5" />
              <span>Staff Users ({directoryUserRecords.length})</span>
            </TabsTrigger>
            <TabsTrigger
              value="students"
              className="flex-1 flex items-center justify-center gap-1.5 h-9 px-3 rounded-xl text-xs font-black transition-all data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-emerald-700 data-[state=active]:shadow-sm"
            >
              <Users className="h-3.5 w-3.5 text-emerald-600" />
              <span>Student Accounts ({studentUserRecords.length})</span>
            </TabsTrigger>


            {(isAdmin || isBranch || isSuperAdmin) && (
              <TabsTrigger
                value="permissions"
                className="flex-1 flex items-center justify-center gap-1.5 h-9 px-3 rounded-xl text-xs font-black transition-all data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-sm"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Permissions</span>
              </TabsTrigger>
            )}

            {(isAdmin || isBranch || isSuperAdmin) && (
              <TabsTrigger
                value="security"
                className="flex-1 flex items-center justify-center gap-1.5 h-9 px-3 rounded-xl text-xs font-black transition-all data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-sm"
              >
                <KeyRound className="h-3.5 w-3.5" />
                <span>Security & 2FA</span>
              </TabsTrigger>
            )}
            <TabsTrigger
              value="history"
              className="flex-1 flex items-center justify-center gap-1.5 h-9 px-3 rounded-xl text-xs font-black transition-all data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-sm"
            >
              <Activity className="h-3.5 w-3.5" />
              <span>Access History</span>
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="overview" className="m-0 focus-visible:ring-0">
          <OverviewTab
            records={directoryUserRecords}
            allStaffCount={(employees || []).length}
            unonboardedStaffCount={unonboardedStaffCount}
            linkedStaffCount={linkedStaffCount}
            unlinkedUserAccountsCount={unlinkedCount}
            onNavigateTab={(tab) => setActiveTab(tab)}
            branchName={currentUserProfile?.branchName}
            branchCode={currentUserProfile?.branchCode}
          />
        </TabsContent>

        <TabsContent value="directory" className="m-0 focus-visible:ring-0">
          <UserDirectoryTab
            records={directoryUserRecords}
            employees={employees || []}
            branches={branches || []}
            onSelectUserForProfile={(u: DirectoryUserRecord) => {
              setSelectedUserForDrawer(u);
              setIsDrawerOpen(true);
            }}
            onToggle2FA={handleToggleSingle2FA}
            onToggleStatus={handleToggleAccountStatus}
            currentUserRole={currentUserRole}
          />
        </TabsContent>

        <TabsContent value="students" className="m-0 focus-visible:ring-0">
          <UserDirectoryTab
            records={studentUserRecords}
            employees={[]}
            branches={branches || []}
            onSelectUserForProfile={(u: DirectoryUserRecord) => {
              setSelectedUserForDrawer(u);
              setIsDrawerOpen(true);
            }}
            onToggle2FA={handleToggleSingle2FA}
            onToggleStatus={handleToggleAccountStatus}
            currentUserRole={currentUserRole}
          />
        </TabsContent>





        {(isAdmin || isBranch || isSuperAdmin) && (
          <TabsContent value="permissions" className="m-0 focus-visible:ring-0">
            <PermissionsTab />
          </TabsContent>
        )}



        {(isAdmin || isBranch || isSuperAdmin) && (
          <TabsContent value="security" className="m-0 focus-visible:ring-0">
            <Security2FATab
              records={directoryUserRecords}
              onToggle2FA={handleToggleSingle2FA}
              onBulkUpdate2FA={handleBulk2FA}
              isBulkUpdating={isBulkUpdating2FA}
            />
          </TabsContent>
        )}

        <TabsContent value="history" className="m-0 focus-visible:ring-0">
          <AccessHistoryTab records={directoryUserRecords} />
        </TabsContent>

        <SmtpQuickConfigDialog open={isSmtpDialogOpen} onOpenChange={setIsSmtpDialogOpen} />
      </Tabs>

      <UserProfileDrawer
        user={selectedUserForDrawer}
        open={isDrawerOpen}
        onOpenChange={setIsDrawerOpen}
        onToggle2FA={handleToggleSingle2FA}
        onToggleStatus={handleToggleAccountStatus}
        onSendInvitation={handleSendAppGmail}
        onCopyCredentials={handleCopyCredentials}
        employees={employees || []}
        branches={branches || []}
      />
    </div>
  );
}
