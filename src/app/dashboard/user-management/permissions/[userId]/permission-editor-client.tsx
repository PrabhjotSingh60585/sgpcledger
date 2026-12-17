'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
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
import {
  ShieldCheck,
  ShieldAlert,
  ArrowLeft,
  Save,
  RotateCcw,
  Sliders,
  CheckCircle2,
  AlertTriangle,
  Building,
  Users,
  IdCard,
  Briefcase,
  Lock,
  Unlock,
  Wallet,
  Receipt,
  Package,
  Mail,
  GraduationCap,
  Truck,
  Sparkles,
  HelpCircle,
  Eye,
  Edit,
  PlusCircle,
  Check,
  ChevronDown,
  Info,
  Loader2,
  FileCheck2,
} from 'lucide-react';
import type { GranularPermissionMap, ReadWriteEditPermissions, UserProfile, Employee } from '@/lib/types';
import {
  GRANULAR_SYSTEM_MODULES,
  getDefaultBranchBoundary,
  enforceBoundaryConstraints,
  createDefaultGranularPermissions,
  PERMISSION_INHERITANCE_RULES,
  PERMISSION_CONFLICT_RULES,
} from '@/lib/granular-permissions';
import {
  PREDEFINED_PERMISSION_PRESETS,
  getPresetById,
  detectMatchingPreset,
  deriveSlideBatchFromDuties,
  isTeachingStaff,
} from '@/lib/permission-presets';

const ICON_MAP: Record<string, React.ElementType> = {
  Wallet,
  Receipt,
  ShieldCheck,
  Package,
  Mail,
  Users,
  GraduationCap,
  Truck,
};

export function PermissionEditorClient({ userId }: { userId: string }) {
  const router = useRouter();
  const { toast } = useToast();
  const {
    allUsers,
    teamMembers,
    employees,
    branches,
    currentUserRole,
    currentUserProfile,
    currentUser,
    userPermissionOverrides,
    branchPermissionBoundaries,
    saveUserDutyPermissions,
    isLoading,
  } = useData();

  // 1. Locate the staff user across directory & teamMembers
  const targetUser = React.useMemo(() => {
    const fromUsers = (allUsers || []).find((u) => u.uid === userId || (u as any).id === userId);
    if (fromUsers) return fromUsers;
    const fromTeam = (teamMembers || []).find((m) => m.id === userId);
    if (fromTeam) {
      return {
        uid: fromTeam.id,
        id: fromTeam.id,
        displayName: fromTeam.name,
        name: fromTeam.name,
        email: fromTeam.email,
        role: (fromTeam.systemRole as any) || (fromTeam.role === 'admin' ? 'admin' : 'user'),
        designation: fromTeam.role,
        branchId: fromTeam.branchId,
        branchCode: fromTeam.branchCode,
        createdBy: fromTeam.createdBy,
        assignedDuties: fromTeam.assignedDuties,
        assignedPresetId: fromTeam.assignedPresetId,
        granularPermissions: fromTeam.granularPermissions,
        employeeId: fromTeam.employeeId,
        linkedEmployeeDocId: fromTeam.linkedEmployeeDocId,
        status: fromTeam.status,
      } as UserProfile;
    }
    // Also look up if userId matches an employee doc ID or biometric ID
    const matchingEmp = (employees || []).find(
      (e) => e.userId === userId || e.id === userId || e.employeeId === userId || e.biometricId === userId
    );
    if (matchingEmp && matchingEmp.userId) {
      const linkedUser = (allUsers || []).find((u) => u.uid === matchingEmp.userId);
      if (linkedUser) return linkedUser;
    }
    return null;
  }, [allUsers, teamMembers, employees, userId]);

  // 2. Locate corresponding Employee record (for Staff ID & Designation)
  const linkedEmployee = React.useMemo<Employee | undefined>(() => {
    if (!targetUser) return undefined;
    const empDocId = (targetUser as any).linkedEmployeeDocId || targetUser.employeeId;
    return (
      (employees || []).find((e) => e.userId === targetUser.uid || e.id === empDocId || e.employeeId === empDocId) ||
      (employees || []).find((e) => e.name.toLowerCase() === (targetUser.displayName || targetUser.name || '').toLowerCase())
    );
  }, [employees, targetUser]);

  // Branch Name resolution
  const userBranchId = targetUser?.branchId || linkedEmployee?.branchId || currentUserProfile?.branchId || '';
  const branchRecord = React.useMemo(() => {
    return (branches || []).find((b) => b.id === userBranchId || b.branchId === userBranchId);
  }, [branches, userBranchId]);
  const branchDisplay = branchRecord?.branchName || branchRecord?.name || userBranchId || 'Assigned Branch Hub';

  // Staff ID resolution
  const staffIdDisplay =
    linkedEmployee?.employeeId ||
    linkedEmployee?.staffId ||
    (linkedEmployee?.srNo ? `#${linkedEmployee.srNo}` : linkedEmployee?.biometricId) ||
    targetUser?.employeeId ||
    'Pending Mapping';

  // Role check & boundaries
  const branchBoundary = React.useMemo(() => {
    const candidates = [
      userBranchId,
      branchRecord?.id,
      branchRecord?.branchId,
      branchRecord?.branchCode,
      targetUser?.branchCode,
      linkedEmployee?.branchCode,
      currentUserProfile?.branchId,
      currentUserProfile?.branchCode,
      currentUserProfile?.email,
    ].filter(Boolean) as string[];

    for (const cand of candidates) {
      if (branchPermissionBoundaries[cand]) {
        return branchPermissionBoundaries[cand];
      }
    }
    return getDefaultBranchBoundary();
  }, [branchPermissionBoundaries, userBranchId, branchRecord, targetUser, linkedEmployee, currentUserProfile]);

  const isTeacher = React.useMemo(() => {
    return isTeachingStaff(targetUser?.designation || linkedEmployee?.designation || targetUser?.role);
  }, [targetUser, linkedEmployee]);

  // Local state for editing
  const [localDuties, setLocalDuties] = React.useState<Record<string, boolean>>({});
  const [localPresetId, setLocalPresetId] = React.useState<string>('');
  const [localSlideOverrides, setLocalSlideOverrides] = React.useState<Record<string, boolean>>({});
  const [localGranular, setLocalGranular] = React.useState<GranularPermissionMap>({});
  const [savedSnapshot, setSavedSnapshot] = React.useState<string>('');
  const [isSaving, setIsSaving] = React.useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = React.useState(false);

  // Initialize permission state from user record
  React.useEffect(() => {
    if (!targetUser) return;
    const userOverrides = userPermissionOverrides[targetUser.uid] || {};
    const baseGranular = targetUser.granularPermissions || createDefaultGranularPermissions(false);
    const sanitized = enforceBoundaryConstraints(baseGranular, branchBoundary);

    const initialDuties = targetUser.assignedDuties || {};
    const initialPreset = targetUser.assignedPresetId || '';

    setLocalDuties(initialDuties);
    setLocalPresetId(initialPreset);
    setLocalSlideOverrides(userOverrides);
    setLocalGranular(sanitized);

    const snap = JSON.stringify({
      duties: initialDuties,
      preset: initialPreset,
      slides: userOverrides,
      granular: sanitized,
    });
    setSavedSnapshot(snap);
  }, [targetUser, branchBoundary, userPermissionOverrides]);

  // Calculate dirty state
  const hasUnsavedChanges = React.useMemo(() => {
    if (!savedSnapshot) return false;
    const currentSnap = JSON.stringify({
      duties: localDuties,
      preset: localPresetId,
      slides: localSlideOverrides,
      granular: localGranular,
    });
    return currentSnap !== savedSnapshot;
  }, [localDuties, localPresetId, localSlideOverrides, localGranular, savedSnapshot]);

  // Security check: Branch managers can only view staff in their own branch
  const isBranchRestricted = React.useMemo(() => {
    if (currentUserRole !== 'branch') return false;
    const myBranch = currentUserProfile?.branchId || currentUser?.email || '';
    if (!myBranch) return false;
    const targetBranch = targetUser?.branchId || linkedEmployee?.branchId || '';
    return targetBranch && targetBranch.toLowerCase() !== myBranch.toLowerCase();
  }, [currentUserRole, currentUserProfile, currentUser, targetUser, linkedEmployee]);

  // Super Admin account check
  const isProtectedSuperAdmin = React.useMemo(() => {
    if (!targetUser) return false;
    const email = (targetUser.email || '').toLowerCase().trim();
    return (
      (targetUser.role as string) === 'superadmin' ||
      (targetUser.role as string) === 'super-admin' ||
      targetUser.uid === 'prabhjotsinghmusic-superadmin' ||
      email === 'prabhjotsinghmsuic@gmail.com' ||
      email === 'prabhjotsinghmusic@gmail.com' ||
      email === 'prabhjotsinghmusic2@gmail.com'
    );
  }, [targetUser]);

  // Handle Preset selection
  const handlePresetSelect = (presetId: string) => {
    setLocalPresetId(presetId);
    const preset = getPresetById(presetId);
    if (!preset) return;

    const nextDuties = { ...preset.duties };
    setLocalDuties(nextDuties);
    const derivedSlides = deriveSlideBatchFromDuties(nextDuties);
    setLocalSlideOverrides((prev) => ({ ...prev, ...derivedSlides }));

    // Auto configure granular module permissions matching template
    setLocalGranular((prev) => {
      const next: GranularPermissionMap = { ...prev };
      GRANULAR_SYSTEM_MODULES.forEach((mod) => {
        next[mod.id] = next[mod.id] || {};
        const isEnabled = mod.isAcademic ? isTeacher : true;
        const slideActive = derivedSlides[mod.featureId] ?? false;

        mod.subModules.forEach((sub) => {
          next[mod.id][sub.id] = {
            read: slideActive && isEnabled,
            write: slideActive && isEnabled && sub.defaultRWE.write,
            edit: slideActive && isEnabled && sub.defaultRWE.edit,
            submit: slideActive && isEnabled && (sub.defaultRWE as any).submit,
            approve: slideActive && isEnabled && (sub.defaultRWE as any).approve,
            print: slideActive && isEnabled && (sub.defaultRWE as any).print,
          };
        });
      });
      return enforceBoundaryConstraints(next, branchBoundary);
    });

    toast({
      title: 'Template Applied ⚡',
      description: `Applied ${preset.name} baseline. Slide access and branch-scoped permissions configured.`,
    });
  };

  /**
   * 1. Slide / Module Access toggle
   * Rules:
   * - Enabling Module Access automatically turns ON Read Access for all submodules.
   * - Disabling Module Access revokes Read, Write, and Edit access for all submodules in this module.
   */
  const handleToggleModuleAccess = (moduleId: string, featureId: string, enabled: boolean) => {
    const modDef = GRANULAR_SYSTEM_MODULES.find((m) => m.id === moduleId);
    if (!modDef) return;

    // 1. Update slide visibility
    setLocalSlideOverrides((prev) => ({
      ...prev,
      [featureId]: enabled,
    }));

    // 2. Apply automatic Read or Revocation
    setLocalGranular((prev) => {
      const next = { ...prev };
      const mod = { ...(next[moduleId] || {}) };

      modDef.subModules.forEach((sub) => {
        const bound = branchBoundary?.[moduleId]?.[sub.id] || { read: true, write: true, edit: true };
        const cur = mod[sub.id] || { read: false, write: false, edit: false };

        if (enabled) {
          // Rule: Enabling module automatically enables Read Access (scoped to assigned branch)
          mod[sub.id] = {
            read: Boolean(bound.read),
            write: cur.write && bound.write, // maintain previous write only if ceiling permits
            edit: cur.edit && bound.edit,   // maintain previous edit only if ceiling permits
            submit: cur.submit && (bound as any).submit,
            approve: cur.approve && (bound as any).approve,
            print: cur.print && (bound as any).print,
          };
        } else {
          // Rule: Disabling module access revokes associated permissions
          mod[sub.id] = {
            read: false,
            write: false,
            edit: false,
            submit: false,
            approve: false,
            print: false,
          };
        }
      });

      next[moduleId] = mod;
      return next;
    });
  };

  /**
   * 2. Read Access toggle
   * Rule:
   * - If Read Access is disabled, Write and Edit are automatically disabled.
   * - Enabling Read Access NEVER auto-enables Write or Edit.
   */
  const handleToggleRead = (moduleId: string, subModuleId: string, enabled: boolean) => {
    const bound = branchBoundary?.[moduleId]?.[subModuleId] || { read: true, write: true, edit: true, submit: true, approve: true, print: true };
    if (enabled && !bound.read) {
      toast({
        variant: 'destructive',
        title: 'Action Blocked by Admin',
        description: 'Admin has revoked Read permission for this module on the branch ceiling.',
      });
      return;
    }

    setLocalGranular((prev) => {
      const next = { ...prev };
      const mod = { ...(next[moduleId] || {}) };
      const cur = mod[subModuleId] || { read: false, write: false, edit: false, submit: false, approve: false, print: false };

      mod[subModuleId] = {
        ...cur,
        read: enabled,
        // Rule: Disabling read must turn off all dependent actions
        write: enabled ? cur.write : false,
        edit: enabled ? cur.edit : false,
        submit: enabled ? cur.submit : false,
        approve: enabled ? cur.approve : false,
        print: enabled ? cur.print : false,
      };

      next[moduleId] = mod;
      return next;
    });
  };

  /**
   * 3. Write Access toggle (Independent)
   * Rule:
   * - Independent control to create records. Requires Read Access to be ON.
   * - Never auto-granted when Read is turned on.
   */
  const handleToggleWrite = (moduleId: string, subModuleId: string, enabled: boolean) => {
    const bound = branchBoundary?.[moduleId]?.[subModuleId] || { read: true, write: true, edit: true, submit: true, approve: true, print: true };
    if (enabled && !bound.write) {
      toast({
        variant: 'destructive',
        title: 'Action Blocked by Admin',
        description: 'Admin has revoked Write permission for this branch. The branch cannot grant this right.',
      });
      return;
    }

    setLocalGranular((prev) => {
      const next = { ...prev };
      const mod = { ...(next[moduleId] || {}) };
      const cur = mod[subModuleId] || { read: false, write: false, edit: false, submit: false, approve: false, print: false };

      if (enabled && !cur.read) {
        toast({
          variant: 'destructive',
          title: 'Read Access Required',
          description: 'A staff member must have Read Access before Write Access can be granted.',
        });
        return prev;
      }

      mod[subModuleId] = {
        ...cur,
        write: enabled,
        // Disabling write also disables submit
        submit: enabled ? cur.submit : false,
      };

      next[moduleId] = mod;
      return next;
    });
  };

  /**
   * 4. Edit Access toggle (Independent)
   */
  const handleToggleEdit = (moduleId: string, subModuleId: string, enabled: boolean) => {
    const bound = branchBoundary?.[moduleId]?.[subModuleId] || { read: true, write: true, edit: true, submit: true, approve: true, print: true };
    if (enabled && !bound.edit) {
      toast({
        variant: 'destructive',
        title: 'Action Blocked by Admin',
        description: 'Admin has revoked Edit permission for this branch. The branch cannot grant this right.',
      });
      return;
    }

    setLocalGranular((prev) => {
      const next = { ...prev };
      const mod = { ...(next[moduleId] || {}) };
      const cur = mod[subModuleId] || { read: false, write: false, edit: false, submit: false, approve: false, print: false };

      if (enabled && !cur.read) {
        toast({
          variant: 'destructive',
          title: 'Read Access Required',
          description: 'A staff member must have Read Access before Edit Access can be granted.',
        });
        return prev;
      }

      mod[subModuleId] = {
        ...cur,
        edit: enabled,
      };

      next[moduleId] = mod;
      return next;
    });
  };

  /**
   * 5. Submit Access toggle
   * Requires both Read and Write to be ON.
   */
  const handleToggleSubmit = (moduleId: string, subModuleId: string, enabled: boolean) => {
    const bound = branchBoundary?.[moduleId]?.[subModuleId] || { read: true, write: true, edit: true, submit: true, approve: true, print: true };
    if (enabled && !(bound.submit ?? true)) {
      toast({ variant: 'destructive', title: 'Action Blocked by Admin', description: 'Admin has not granted Submit permission for this branch.' });
      return;
    }
    setLocalGranular((prev) => {
      const next = { ...prev };
      const mod = { ...(next[moduleId] || {}) };
      const cur = mod[subModuleId] || { read: false, write: false, edit: false, submit: false, approve: false, print: false };
      if (enabled && (!cur.read || !cur.write)) {
        toast({ variant: 'destructive', title: 'Read + Write Required', description: 'Submit requires both Read and Write access.' });
        return prev;
      }
      mod[subModuleId] = { ...cur, submit: enabled };
      next[moduleId] = mod;
      return next;
    });
  };

  /**
   * 6. Approve Access toggle
   * Requires Read to be ON.
   */
  const handleToggleApprove = (moduleId: string, subModuleId: string, enabled: boolean) => {
    const bound = branchBoundary?.[moduleId]?.[subModuleId] || { read: true, write: true, edit: true, submit: true, approve: true, print: true };
    if (enabled && !(bound.approve ?? true)) {
      toast({ variant: 'destructive', title: 'Action Blocked by Admin', description: 'Admin has not granted Approve permission for this branch.' });
      return;
    }
    setLocalGranular((prev) => {
      const next = { ...prev };
      const mod = { ...(next[moduleId] || {}) };
      const cur = mod[subModuleId] || { read: false, write: false, edit: false, submit: false, approve: false, print: false };
      if (enabled && !cur.read) {
        toast({ variant: 'destructive', title: 'Read Access Required', description: 'Approve requires Read access.' });
        return prev;
      }
      mod[subModuleId] = { ...cur, approve: enabled };
      next[moduleId] = mod;
      return next;
    });
  };

  /**
   * 7. Print Access toggle
   * Requires Read to be ON.
   */
  const handleTogglePrint = (moduleId: string, subModuleId: string, enabled: boolean) => {
    const bound = branchBoundary?.[moduleId]?.[subModuleId] || { read: true, write: true, edit: true, submit: true, approve: true, print: true };
    if (enabled && !(bound.print ?? true)) {
      toast({ variant: 'destructive', title: 'Action Blocked by Admin', description: 'Admin has not granted Print permission for this branch.' });
      return;
    }
    setLocalGranular((prev) => {
      const next = { ...prev };
      const mod = { ...(next[moduleId] || {}) };
      const cur = mod[subModuleId] || { read: false, write: false, edit: false, submit: false, approve: false, print: false };
      if (enabled && !cur.read) {
        toast({ variant: 'destructive', title: 'Read Access Required', description: 'Print requires Read access.' });
        return prev;
      }
      mod[subModuleId] = { ...cur, print: enabled };
      next[moduleId] = mod;
      return next;
    });
  };

  // Reset all permissions to zero
  const handleResetToZero = () => {
    setLocalDuties({});
    setLocalPresetId('');
    setLocalSlideOverrides({});
    setLocalGranular(createDefaultGranularPermissions(false));
    setConfirmResetOpen(false);
    toast({
      title: 'Permissions Cleared',
      description: 'All permissions revoked locally. Click "Save Permissions" to commit.',
    });
  };

  // Cancel changes and revert to saved snapshot
  const handleCancelChanges = () => {
    if (!savedSnapshot) {
      router.back();
      return;
    }
    const parsed = JSON.parse(savedSnapshot);
    setLocalDuties(parsed.duties || {});
    setLocalPresetId(parsed.preset || '');
    setLocalSlideOverrides(parsed.slides || {});
    setLocalGranular(parsed.granular || {});
    toast({
      title: 'Changes Discarded',
      description: 'Reverted back to the last saved permissions.',
    });
  };

  // Save permissions to server & Firestore
  const handleSavePermissions = async () => {
    if (!targetUser) return;
    setIsSaving(true);
    try {
      const derivedSlides = deriveSlideBatchFromDuties(localDuties);
      const combinedSlideUpdates = {
        ...derivedSlides,
        ...localSlideOverrides,
      };

      // 1. Strict boundary clamping
      const sanitizedGranular = enforceBoundaryConstraints(localGranular, branchBoundary);

      // 2. Strict Academic Protection: non-teaching staff cannot hold academic permissions
      if (!isTeacher && sanitizedGranular.academics) {
        Object.keys(sanitizedGranular.academics).forEach((k) => {
          sanitizedGranular.academics[k] = { read: false, write: false, edit: false, submit: false, approve: false, print: false };
        });
      }

      await saveUserDutyPermissions({
        userId: targetUser.uid,
        branchId: targetUser.branchId || currentUserProfile?.branchId || currentUserProfile?.branchCode || null,
        assignedDuties: localDuties,
        assignedPresetId: localPresetId || null,
        slideUpdates: combinedSlideUpdates,
        granularPermissions: sanitizedGranular,
      });

      // Update snapshot
      const newSnap = JSON.stringify({
        duties: localDuties,
        preset: localPresetId,
        slides: combinedSlideUpdates,
        granular: sanitizedGranular,
      });
      setSavedSnapshot(newSnap);

      toast({
        title: 'Permissions Synchronized 🟢',
        description: `Full-screen permissions successfully saved for ${targetUser.displayName || targetUser.email}. Applied across sidebar, database queries, and API security.`,
      });
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Error Saving Permissions',
        description: (err instanceof Error ? err.message : String(err)) || 'Could not synchronize permissions with backend.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  // Return to previous staff list without losing state
  const handleBack = () => {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      router.back();
    } else {
      router.push('/dashboard/user-management?tab=members');
    }
  };

  if (isLoading) {
    return (
      <div className="flex h-96 flex-col items-center justify-center gap-3">
        <Loader2 className="h-10 w-10 animate-spin text-primary" />
        <p className="text-xs font-black uppercase tracking-wider text-muted-foreground">
          Loading Staff Security Profile...
        </p>
      </div>
    );
  }

  if (isBranchRestricted) {
    return (
      <Card className="rounded-[2.5rem] border-none shadow-2xl p-10 max-w-2xl mx-auto my-12 text-center">
        <ShieldAlert className="h-14 w-14 text-destructive mx-auto mb-4" />
        <CardTitle className="text-2xl font-black mb-2">Cross-Branch Clearance Prohibited</CardTitle>
        <CardDescription className="text-sm font-medium mb-6">
          Security Policy: Branch administrators may configure permissions only for personnel belonging to their authorized branch.
        </CardDescription>
        <Button onClick={handleBack} className="rounded-xl font-bold px-6">
          <ArrowLeft className="h-4 w-4 mr-2" />
          Return to Staff Roster
        </Button>
      </Card>
    );
  }

  if (isProtectedSuperAdmin) {
    return (
      <Card className="rounded-[2.5rem] border-none shadow-2xl p-10 max-w-2xl mx-auto my-12 text-center">
        <ShieldCheck className="h-14 w-14 text-amber-500 mx-auto mb-4" />
        <CardTitle className="text-2xl font-black mb-2">Protected Root Authority</CardTitle>
        <CardDescription className="text-sm font-medium mb-6">
          This account is registered as a protected Super Administrator. System-wide permissions are globally enabled by definition and cannot be restricted.
        </CardDescription>
        <Button onClick={handleBack} className="rounded-xl font-bold px-6">
          <ArrowLeft className="h-4 w-4 mr-2" />
          Return to Staff Roster
        </Button>
      </Card>
    );
  }

  if (!targetUser) {
    return (
      <Card className="rounded-[2.5rem] border-none shadow-2xl p-10 max-w-2xl mx-auto my-12 text-center">
        <AlertTriangle className="h-14 w-14 text-amber-500 mx-auto mb-4" />
        <CardTitle className="text-2xl font-black mb-2">Staff Record Not Found</CardTitle>
        <CardDescription className="text-sm font-medium mb-6">
          No personnel account could be located for ID: <code className="font-mono">{userId}</code>.
        </CardDescription>
        <Button onClick={handleBack} className="rounded-xl font-bold px-6">
          <ArrowLeft className="h-4 w-4 mr-2" />
          Return to Staff Roster
        </Button>
      </Card>
    );
  }

  return (
    <div className="w-full space-y-6 pb-20 animate-in fade-in duration-300 text-slate-900 dark:text-slate-100">
      {/* 1. Header Toolbar with Staff Identity & Action Bar */}
      <div className="sticky top-0 z-30 bg-background/95 backdrop-blur-md border-b pb-4 pt-2 -mx-4 px-4 sm:-mx-6 sm:px-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleBack}
              className="h-10 px-3 rounded-xl font-black text-xs gap-1.5 border-slate-300 dark:border-slate-700 shadow-sm hover:bg-muted"
              title="Return to Staff Roster (preserves filters, search, and pagination)"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Back to Staff Roster</span>
            </Button>
            <div className="h-6 w-px bg-border hidden sm:block" />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-black tracking-tight text-foreground">
                  Staff Permission Management
                </h1>
                {hasUnsavedChanges ? (
                  <Badge className="bg-amber-500 text-slate-950 font-black text-[9px] uppercase px-2 py-0.5 border-none shadow-sm animate-pulse">
                    ● Unsaved Changes
                  </Badge>
                ) : (
                  <Badge className="bg-emerald-600 text-white font-black text-[9px] uppercase px-2 py-0.5 border-none shadow-sm">
                    ✓ All Saved
                  </Badge>
                )}
              </div>
              <p className="text-xs text-muted-foreground font-medium">
                Full-Screen Permission Bench: Configure Slide, Read, Write, and Edit rights scoped to assigned branch data.
              </p>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2.5 shrink-0">
            <AlertDialog open={confirmResetOpen} onOpenChange={setConfirmResetOpen}>
              <AlertDialogTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-10 rounded-xl font-bold text-xs text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/20 border-rose-200 dark:border-rose-900 shadow-sm"
                  title="Revoke all permissions to zero"
                >
                  <RotateCcw className="h-3.5 w-3.5 mr-1.5" />
                  <span>Revoke All</span>
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent className="rounded-3xl border-none shadow-2xl">
                <AlertDialogHeader>
                  <AlertDialogTitle className="font-black text-lg">Confirm Total Revocation</AlertDialogTitle>
                  <AlertDialogDescription className="text-xs leading-relaxed">
                    Are you sure you want to revoke all module, read, write, and edit permissions for{' '}
                    <b>{targetUser.displayName || targetUser.name}</b>? This staff member will immediately lose access to all protected modules.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel className="rounded-xl font-bold">Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={handleResetToZero} className="rounded-xl font-bold bg-destructive text-white hover:bg-destructive/90">
                    Revoke All Access
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleCancelChanges}
              disabled={!hasUnsavedChanges || isSaving}
              className="h-10 rounded-xl font-bold text-xs border-slate-300 dark:border-slate-700 shadow-sm"
            >
              Cancel
            </Button>

            <Button
              type="button"
              size="sm"
              onClick={handleSavePermissions}
              disabled={isSaving || !hasUnsavedChanges}
              className="h-10 px-5 rounded-xl font-black text-xs uppercase tracking-wider bg-primary hover:bg-primary/90 text-white shadow-lg gap-2"
            >
              {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              <span>Save Permissions</span>
            </Button>
          </div>
        </div>

        {/* 2. Staff Identity Banner Card */}
        <div className="mt-4 p-4 rounded-2xl bg-white dark:bg-slate-900 border shadow-sm grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 items-center">
          <div>
            <span className="text-[10px] font-black uppercase text-muted-foreground tracking-wider block">Staff Member</span>
            <span className="text-sm font-black text-foreground truncate block" title={targetUser.displayName || targetUser.name || ''}>
              {targetUser.displayName || targetUser.name || 'Unnamed Staff'}
            </span>
            <span className="text-[10px] text-muted-foreground font-mono truncate block">{targetUser.email}</span>
          </div>

          <div>
            <span className="text-[10px] font-black uppercase text-muted-foreground tracking-wider block">Staff ID</span>
            <div className="flex items-center gap-1.5 mt-0.5">
              <IdCard className="h-3.5 w-3.5 text-primary shrink-0" />
              <span className="text-xs font-black text-primary font-mono">{staffIdDisplay}</span>
            </div>
          </div>

          <div>
            <span className="text-[10px] font-black uppercase text-muted-foreground tracking-wider block">Designation</span>
            <div className="flex items-center gap-1.5 mt-0.5">
              <Briefcase className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
              <span className="text-xs font-bold text-foreground truncate">
                {targetUser.designation || linkedEmployee?.designation || 'Staff'}
              </span>
            </div>
          </div>

          <div>
            <span className="text-[10px] font-black uppercase text-muted-foreground tracking-wider block">Assigned Branch</span>
            <div className="flex items-center gap-1.5 mt-0.5">
              <Building className="h-3.5 w-3.5 text-amber-600 shrink-0" />
              <span className="text-xs font-bold text-foreground truncate" title={branchDisplay}>
                {branchDisplay}
              </span>
            </div>
          </div>

          <div>
            <span className="text-[10px] font-black uppercase text-muted-foreground tracking-wider block">System Role</span>
            <Badge variant="secondary" className="mt-0.5 text-[9px] font-black uppercase tracking-wider">
              {targetUser.role || 'Staff'}
            </Badge>
          </div>

          <div>
            <span className="text-[10px] font-black uppercase text-muted-foreground tracking-wider block">Staff / Faculty Category</span>
            {(() => {
              const cat = linkedEmployee?.staffCategory || targetUser.staffCategory || linkedEmployee?.facultyType || (isTeacher ? 'Academic Faculty' : (linkedEmployee?.groupName || 'General Staff'));
              const norm = String(cat).toLowerCase();
              let badgeStyle = 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200 border-slate-300';
              if (norm.includes('teach') || norm.includes('academic') || norm.includes('faculty')) {
                badgeStyle = 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300 border-sky-300';
              } else if (norm.includes('account') || norm.includes('finance') || norm.includes('cashier')) {
                badgeStyle = 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-300';
              } else if (norm.includes('admin') || norm.includes('clerk') || norm.includes('office')) {
                badgeStyle = 'bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300 border-purple-300';
              } else if (norm.includes('store') || norm.includes('inventory')) {
                badgeStyle = 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border-amber-300';
              }
              return (
                <Badge className={`mt-0.5 text-[9px] font-bold border ${badgeStyle}`}>
                  {cat}
                </Badge>
              );
            })()}
          </div>
        </div>
      </div>

      {/* 3. Preset Quick Selector & Conflict Rule Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Preset Selector Card */}
        <Card className="rounded-2xl border shadow-sm p-4 bg-gradient-to-br from-primary/5 via-white dark:via-slate-900 to-transparent">
          <div className="flex items-center gap-2 mb-2">
            <Sparkles className="h-4 w-4 text-primary" />
            <h3 className="text-xs font-black uppercase tracking-wider text-foreground">Operational Template Preset</h3>
          </div>
          <p className="text-[11px] text-muted-foreground mb-3 leading-relaxed">
            Apply a pre-configured duty template matching the staff member&apos;s institutional appointment.
          </p>
          <Select value={localPresetId} onValueChange={handlePresetSelect}>
            <SelectTrigger className="h-9 rounded-xl text-xs font-bold bg-white dark:bg-slate-800 shadow-sm">
              <SelectValue placeholder="Choose an operational preset..." />
            </SelectTrigger>
            <SelectContent className="rounded-2xl shadow-xl max-h-72">
              {PREDEFINED_PERMISSION_PRESETS.map((p) => (
                <SelectItem key={p.id} value={p.id} className="text-xs py-2">
                  <span className="font-black block">{p.name}</span>
                  <span className="text-[10px] text-muted-foreground block">{p.tagline}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Card>

        {/* Permission Inheritance Card */}
        <Card className="rounded-2xl border shadow-sm p-4 bg-white dark:bg-slate-900">
          <div className="flex items-center gap-2 mb-2">
            <Building className="h-4 w-4 text-amber-600" />
            <h3 className="text-xs font-black uppercase tracking-wider text-foreground">Permission Inheritance</h3>
          </div>
          <div className="space-y-1.5 text-[11px] text-slate-700 dark:text-slate-300">
            <div className="flex items-start gap-1.5">
              <span className="font-black text-amber-600">1.</span>
              <span><b>Admin Ceiling:</b> Grants the maximum R/W/E boundaries for this branch ({branchDisplay}).</span>
            </div>
            <div className="flex items-start gap-1.5">
              <span className="font-black text-amber-600">2.</span>
              <span><b>Branch Assignment:</b> All access is strictly scoped to records under this branch.</span>
            </div>
            <div className="flex items-start gap-1.5">
              <span className="font-black text-amber-600">3.</span>
              <span><b>Staff Rights:</b> Inherited permissions can never exceed the Admin branch boundary ceiling.</span>
            </div>
          </div>
        </Card>

        {/* Permission Conflict Rules Card */}
        <Card className="rounded-2xl border shadow-sm p-4 bg-white dark:bg-slate-900">
          <div className="flex items-center gap-2 mb-2">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            <h3 className="text-xs font-black uppercase tracking-wider text-foreground">Conflict Resolution Rules</h3>
          </div>
          <div className="space-y-1.5 text-[11px] text-slate-700 dark:text-slate-300">
            <div className="flex items-start gap-1.5">
              <span className="font-black text-emerald-600">•</span>
              <span><b>Auto Read:</b> Enabling Module Access automatically enables Read Access for assigned branch data.</span>
            </div>
            <div className="flex items-start gap-1.5">
              <span className="font-black text-emerald-600">•</span>
              <span><b>Write & Edit Independent:</b> Creating (Write) and Updating (Edit) remain strictly independent.</span>
            </div>
            <div className="flex items-start gap-1.5">
              <span className="font-black text-emerald-600">•</span>
              <span><b>Revocation:</b> Disabling Module Access revokes all associated Read, Write, and Edit permissions.</span>
            </div>
          </div>
        </Card>
      </div>

      {/* 4. Full-Screen Module Permissions Table */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-black tracking-tight text-foreground">
              Module & Sidebar Access Matrix
            </h2>
            <p className="text-xs text-muted-foreground">
              Configure Slide/Sidebar visibility, automatic branch-scoped Read Access, and independent Write/Edit permissions.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs font-bold text-muted-foreground">
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-blue-500" /> Read = Branch Data</span>
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-emerald-500" /> Write = Create</span>
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-amber-500" /> Edit = Modify</span>
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-violet-500" /> Submit = Send to Branch</span>
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-cyan-500" /> Print = Export / PDF</span>
          </div>
        </div>

        <div className="space-y-4">
          {GRANULAR_SYSTEM_MODULES.map((mod) => {
            // Non-teaching barrier: Hide academic modules for non-teaching personnel
            if (mod.isAcademic && !isTeacher) {
              return null;
            }

            const modPerms = localGranular[mod.id] || {};
            const modBound = branchBoundary?.[mod.id] || {};
            const IconComponent = ICON_MAP[mod.iconName] || Wallet;
            const isModuleSlideActive = Boolean(localSlideOverrides[mod.featureId]);

            // Calculate module stats
            const subCount = mod.subModules.length;
            const readCount = mod.subModules.filter((sub) => modPerms[sub.id]?.read).length;
            const writeCount = mod.subModules.filter((sub) => modPerms[sub.id]?.write).length;
            const editCount = mod.subModules.filter((sub) => modPerms[sub.id]?.edit).length;
            const submitCount = mod.subModules.filter((sub) => modPerms[sub.id]?.submit).length;
            const printCount = mod.subModules.filter((sub) => modPerms[sub.id]?.print).length;

            return (
              <Card
                key={mod.id}
                className={`rounded-2xl border transition-all overflow-hidden ${
                  isModuleSlideActive
                    ? 'border-primary/40 shadow-md bg-white dark:bg-slate-900'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 opacity-90'
                }`}
              >
                {/* Module Master Header */}
                <div className="p-4 sm:p-5 border-b bg-gradient-to-r from-muted/40 via-transparent to-transparent flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <div
                      className={`p-2.5 rounded-xl shadow-sm ${
                        isModuleSlideActive
                          ? 'bg-primary text-white'
                          : 'bg-muted text-muted-foreground'
                      }`}
                    >
                      <IconComponent className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm sm:text-base font-black text-foreground">{mod.label}</h3>
                        {mod.isAcademic && (
                          <Badge className="text-[8px] bg-sky-500 text-white font-bold py-0">Teaching Only</Badge>
                        )}
                        <Badge
                          variant="outline"
                          className="text-[9px] font-bold border-slate-300 dark:border-slate-700"
                        >
                          {readCount}/{subCount} Read · {writeCount} Write · {editCount} Edit · {submitCount} Submit · {printCount} Print
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5">{mod.description}</p>
                    </div>
                  </div>

                  {/* Slide / Module Master Switch */}
                  <div className="flex items-center gap-4 shrink-0 bg-white dark:bg-slate-800 p-2.5 rounded-xl border shadow-sm">
                    <div className="text-right">
                      <Label
                        htmlFor={`module-switch-${mod.id}`}
                        className="text-xs font-black text-foreground block cursor-pointer"
                      >
                        Slide / Module Access
                      </Label>
                      <span className="text-[10px] text-muted-foreground block">
                        {isModuleSlideActive ? 'Visible in sidebar & active' : 'Hidden from sidebar'}
                      </span>
                    </div>
                    <Switch
                      id={`module-switch-${mod.id}`}
                      checked={isModuleSlideActive}
                      onCheckedChange={(checked) =>
                        handleToggleModuleAccess(mod.id, mod.featureId, checked)
                      }
                      className="data-[state=checked]:bg-primary"
                    />
                  </div>
                </div>

                {/* Submodule Table / Granular Controls */}
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {mod.subModules.map((sub) => {
                    const cur = modPerms[sub.id] || { read: false, write: false, edit: false };
                    const bound = modBound[sub.id] || { read: true, write: true, edit: true };

                    return (
                      <div
                        key={sub.id}
                        className="p-4 sm:px-6 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-muted/20 transition-colors"
                      >
                        {/* Submodule Label & Description */}
                        <div className="max-w-xl">
                          <div className="flex items-center gap-2">
                            <span className="text-xs sm:text-sm font-bold text-foreground">
                              {sub.label}
                            </span>
                            {!bound.write && (
                              <Badge className="text-[8px] bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-300 py-0">
                                Admin Write Restricted
                              </Badge>
                            )}
                          </div>
                          <p className="text-[11px] text-muted-foreground leading-relaxed mt-0.5">
                            {sub.description}
                          </p>
                        </div>

                        {/* Sequential 3 Granular Controls: Read, Write, Edit */}
                        <div className="flex items-center gap-2.5 sm:gap-4 shrink-0 flex-wrap">
                          {/* 1. Read Access (Auto-enabled when module active) */}
                          <div
                            className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border transition-all ${
                              cur.read
                                ? 'bg-blue-50 dark:bg-blue-950/30 border-blue-200 dark:border-blue-900 text-blue-900 dark:text-blue-200'
                                : 'bg-muted/40 border-slate-200 dark:border-slate-800 text-muted-foreground'
                            } ${!bound.read ? 'opacity-40' : ''}`}
                          >
                            <Switch
                              id={`read-${mod.id}-${sub.id}`}
                              checked={cur.read}
                              disabled={!bound.read || !isModuleSlideActive || isSaving}
                              onCheckedChange={(checked) =>
                                handleToggleRead(mod.id, sub.id, checked)
                              }
                              className="data-[state=checked]:bg-blue-600 scale-90"
                            />
                            <Label
                              htmlFor={`read-${mod.id}-${sub.id}`}
                              className="text-xs font-bold cursor-pointer select-none"
                            >
                              <span className="block text-[11px]">Read Access</span>
                              <span className="block text-[9px] font-normal text-muted-foreground">
                                {cur.read ? 'Branch Scoped' : 'Disabled'}
                              </span>
                            </Label>
                          </div>

                          {/* 2. Write Access (Independent) */}
                          <div
                            className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border transition-all ${
                              cur.write
                                ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200'
                                : 'bg-muted/40 border-slate-200 dark:border-slate-800 text-muted-foreground'
                            } ${(!bound.write || !cur.read) ? 'opacity-40' : ''}`}
                          >
                            <Switch
                              id={`write-${mod.id}-${sub.id}`}
                              checked={cur.write}
                              disabled={!bound.write || !cur.read || !isModuleSlideActive || isSaving}
                              onCheckedChange={(checked) =>
                                handleToggleWrite(mod.id, sub.id, checked)
                              }
                              className="data-[state=checked]:bg-emerald-600 scale-90"
                            />
                            <Label
                              htmlFor={`write-${mod.id}-${sub.id}`}
                              className="text-xs font-bold cursor-pointer select-none"
                            >
                              <span className="block text-[11px]">Write Access</span>
                              <span className="block text-[9px] font-normal text-muted-foreground">
                                {cur.write ? 'Create Records' : 'No Creation'}
                              </span>
                            </Label>
                          </div>

                          {/* 3. Edit Access (Independent) */}
                          <div
                            className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border transition-all ${
                              cur.edit
                                ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900 text-amber-900 dark:text-amber-200'
                                : 'bg-muted/40 border-slate-200 dark:border-slate-800 text-muted-foreground'
                            } ${(!bound.edit || !cur.read) ? 'opacity-40' : ''}`}
                          >
                            <Switch
                              id={`edit-${mod.id}-${sub.id}`}
                              checked={cur.edit}
                              disabled={!bound.edit || !cur.read || !isModuleSlideActive || isSaving}
                              onCheckedChange={(checked) =>
                                handleToggleEdit(mod.id, sub.id, checked)
                              }
                              className="data-[state=checked]:bg-amber-600 scale-90"
                            />
                            <Label
                              htmlFor={`edit-${mod.id}-${sub.id}`}
                              className="text-xs font-bold cursor-pointer select-none"
                            >
                              <span className="block text-[11px]">Edit Access</span>
                              <span className="block text-[9px] font-normal text-muted-foreground">
                                {cur.edit ? 'Modify Records' : 'No Modification'}
                              </span>
                            </Label>
                          </div>

                          {/* 4. Submit Access (Send to Branch) */}
                          <div
                            className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border transition-all ${
                              cur.submit
                                ? 'bg-violet-50 dark:bg-violet-950/30 border-violet-200 dark:border-violet-900 text-violet-900 dark:text-violet-200'
                                : 'bg-muted/40 border-slate-200 dark:border-slate-800 text-muted-foreground'
                            } ${(!bound.submit || !cur.read || !cur.write) ? 'opacity-40' : ''}`}
                          >
                            <Switch
                              id={`submit-${mod.id}-${sub.id}`}
                              checked={Boolean(cur.submit)}
                              disabled={!bound.submit || !cur.read || !cur.write || !isModuleSlideActive || isSaving}
                              onCheckedChange={(checked) =>
                                handleToggleSubmit(mod.id, sub.id, checked)
                              }
                              className="data-[state=checked]:bg-violet-600 scale-90"
                            />
                            <Label
                              htmlFor={`submit-${mod.id}-${sub.id}`}
                              className="text-xs font-bold cursor-pointer select-none"
                            >
                              <span className="block text-[11px]">Submit Access</span>
                              <span className="block text-[9px] font-normal text-muted-foreground">
                                {cur.submit ? 'Branch Review' : 'No Submit'}
                              </span>
                            </Label>
                          </div>

                          {/* 5. Print & Export Access */}
                          <div
                            className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border transition-all ${
                              cur.print
                                ? 'bg-cyan-50 dark:bg-cyan-950/30 border-cyan-200 dark:border-cyan-900 text-cyan-900 dark:text-cyan-200'
                                : 'bg-muted/40 border-slate-200 dark:border-slate-800 text-muted-foreground'
                            } ${(!bound.print || !cur.read) ? 'opacity-40' : ''}`}
                          >
                            <Switch
                              id={`print-${mod.id}-${sub.id}`}
                              checked={Boolean(cur.print)}
                              disabled={!bound.print || !cur.read || !isModuleSlideActive || isSaving}
                              onCheckedChange={(checked) =>
                                handleTogglePrint(mod.id, sub.id, checked)
                              }
                              className="data-[state=checked]:bg-cyan-600 scale-90"
                            />
                            <Label
                              htmlFor={`print-${mod.id}-${sub.id}`}
                              className="text-xs font-bold cursor-pointer select-none"
                            >
                              <span className="block text-[11px]">Print Access</span>
                              <span className="block text-[9px] font-normal text-muted-foreground">
                                {cur.print ? 'Export / PDF' : 'No Export'}
                              </span>
                            </Label>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Card>
            );
          })}
        </div>
      </div>

      {/* 5. Sticky Bottom Action Bar */}
      <div className="fixed bottom-0 left-0 right-0 z-30 p-4 bg-background/95 backdrop-blur-md border-t shadow-2xl flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleBack}
            className="font-bold text-xs"
          >
            <ArrowLeft className="h-4 w-4 mr-1.5" />
            Back to Staff Roster
          </Button>
          <span className="text-xs text-muted-foreground hidden sm:inline">
            Configuring permissions for <b>{targetUser.displayName || targetUser.name}</b> ({branchDisplay})
          </span>
        </div>

        <div className="flex items-center gap-2">
          {hasUnsavedChanges && (
            <span className="text-xs font-black text-amber-600 dark:text-amber-400 mr-2 flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-amber-500 animate-ping" />
              Unsaved changes pending
            </span>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleCancelChanges}
            disabled={!hasUnsavedChanges || isSaving}
            className="rounded-xl font-bold text-xs"
          >
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handleSavePermissions}
            disabled={isSaving || !hasUnsavedChanges}
            className="rounded-xl font-black text-xs uppercase tracking-wider bg-primary hover:bg-primary/90 text-white shadow-lg px-6 gap-2"
          >
            {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Save Permissions
          </Button>
        </div>
      </div>
    </div>
  );
}
