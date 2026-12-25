'use client';

import * as React from 'react';
import Link from 'next/link';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
  SheetFooter,
} from '@/components/ui/sheet';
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from '@/components/ui/dialog';
import { 
  ShieldCheck, 
  Search, 
  Users, 
  ChevronRight, 
  Save, 
  LayoutGrid, 
  Wallet, 
  Receipt, 
  Package, 
  Loader2, 
  Mail, 
  Briefcase, 
  FileText,
  Sparkles,
  Sliders,
  Scale,
  CalendarDays,
  GraduationCap,
  Truck,
  ClipboardList,
  GitPullRequest,
  RotateCcw,
  History,
  Lock,
  Unlock,
  Building,
  CheckCircle2,
  AlertTriangle,
  Eye,
  FileEdit,
  PlusCircle,
  HelpCircle
} from 'lucide-react';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { UserProfile, GranularPermissionMap, ReadWriteEditPermissions } from '@/lib/types';
import { CENTRAL_SLIDE_REGISTRY } from '@/lib/central-permission-registry';
import { PermissionResolver } from '@/lib/permission-resolver';
import {
  PREDEFINED_PERMISSION_PRESETS,
  DUTY_CATEGORIES,
  STAFF_SLIDE_FEATURES,
  getPresetById,
  detectMatchingPreset,
  getDutySummary,
  deriveSlideBatchFromDuties,
  DUTY_TO_FEATURE_MAP,
  isTeachingStaff,
} from '@/lib/permission-presets';
import {
  GRANULAR_SYSTEM_MODULES,
  getDefaultBranchBoundary,
  enforceBoundaryConstraints,
  createDefaultGranularPermissions,
  type GranularModuleDefinition
} from '@/lib/granular-permissions';

/**
 * Least-privilege defaults for staff signup-code accounts with no saved granular
 * permission map. Existing explicit permissions are never overwritten.
 */
function createStaffSelfServiceDefaults(isTeacher: boolean): GranularPermissionMap {
  const permissions = createDefaultGranularPermissions(false);
  const enable = (
    moduleId: string,
    subModuleId: string,
    actions: Partial<ReadWriteEditPermissions & { submit: boolean; approve: boolean; print: boolean }>
  ) => {
    const current = permissions[moduleId]?.[subModuleId];
    if (current) permissions[moduleId][subModuleId] = { ...current, ...actions };
  };

  // Staff can view their own payslips only; no payroll editing or salary configuration.
  enable('salary', 'reports', { read: true, print: true });
  // Staff can submit and view leave requests and view their leave balance/register.
  enable('leaves', 'applications', { read: true, write: true, submit: true, print: true });
  enable('leaves', 'register', { read: true, print: true });
  // Self-service profile requests only; no HR credential verification or administration.
  enable('hr', 'self_service', { read: true, write: true, edit: true, submit: true });

  // Teaching staff receive academic workspace access; non-teaching staff do not.
  if (isTeacher) {
    (permissions.academics ? Object.keys(permissions.academics) : []).forEach((subModuleId) => {
      enable('academics', subModuleId, { read: true, write: true, edit: true, submit: true, print: true });
    });
  }
  return permissions;
}

const ICON_MAP: Record<string, React.ElementType> = {
  LayoutGrid,
  Wallet,
  Receipt,
  ShieldCheck,
  Package,
  Mail,
  Users,
  Scale,
  CalendarDays,
  GraduationCap,
  Truck,
  ClipboardList,
  GitPullRequest,
};

/**
 * Dialog for Admin to set the maximum Read/Write/Edit permission boundaries for a specific Branch.
 */
export function BranchBoundariesDialog({
  branchId,
  branchName,
  trigger,
}: {
  branchId: string;
  branchName: string;
  trigger?: React.ReactNode;
}) {
  const { branchPermissionBoundaries, saveBranchPermissionBoundaries } = useData();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [isSaving, setIsSaving] = React.useState(false);

  const initialBoundaries = React.useMemo(() => {
    return branchPermissionBoundaries[branchId] ||
      branchPermissionBoundaries[branchId.toLowerCase()] ||
      Object.entries(branchPermissionBoundaries).find(([key]) => key.toLowerCase() === branchId.toLowerCase())?.[1] ||
      getDefaultBranchBoundary();
  }, [branchPermissionBoundaries, branchId]);

  const [boundaries, setBoundaries] = React.useState<GranularPermissionMap>(initialBoundaries);

  React.useEffect(() => {
    if (open) {
      setBoundaries(branchPermissionBoundaries[branchId] ||
        branchPermissionBoundaries[branchId.toLowerCase()] ||
        Object.entries(branchPermissionBoundaries).find(([key]) => key.toLowerCase() === branchId.toLowerCase())?.[1] ||
        getDefaultBranchBoundary());
    }
  }, [branchPermissionBoundaries, branchId, open]);

  const handleToggle = (
    moduleId: string,
    subModuleId: string,
    action: 'read' | 'write' | 'edit' | 'submit' | 'approve' | 'print',
    checked: boolean
  ) => {
    setBoundaries((prev) => {
      const next = { ...prev };
      const mod = { ...(next[moduleId] || {}) };
      const curSub = mod[subModuleId] || { read: true, write: true, edit: true, submit: true, approve: true, print: true };

      mod[subModuleId] = {
        ...curSub,
        [action]: checked,
      };
      // If read is disabled, all dependent actions must also be disabled
      if (action === 'read' && !checked) {
        mod[subModuleId].write = false;
        mod[subModuleId].edit = false;
        mod[subModuleId].submit = false;
        mod[subModuleId].approve = false;
        mod[subModuleId].print = false;
      }
      // If write is disabled, submit must also be disabled
      if (action === 'write' && !checked) {
        mod[subModuleId].submit = false;
      }
      next[moduleId] = mod;
      return next;
    });
  };

  const handleToggleAllActionForModule = (
    moduleId: string,
    action: 'read' | 'write' | 'edit' | 'submit' | 'approve' | 'print',
    enabled: boolean
  ) => {
    setBoundaries((prev) => {
      const next = { ...prev };
      const modDef = GRANULAR_SYSTEM_MODULES.find((m) => m.id === moduleId);
      if (!modDef) return prev;

      const mod = { ...(next[moduleId] || {}) };
      modDef.subModules.forEach((sub) => {
        const cur = mod[sub.id] || { read: true, write: true, edit: true, submit: true, approve: true, print: true };
        mod[sub.id] = {
          ...cur,
          [action]: enabled,
        };
        if (action === 'read' && !enabled) {
          mod[sub.id].write = false;
          mod[sub.id].edit = false;
          mod[sub.id].submit = false;
          mod[sub.id].approve = false;
          mod[sub.id].print = false;
        }
        if (action === 'write' && !enabled) {
          mod[sub.id].submit = false;
        }
      });
      next[moduleId] = mod;
      return next;
    });
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await saveBranchPermissionBoundaries(branchId, boundaries);
      toast({
        title: 'Branch Boundaries Updated 🟢',
        description: `Admin permission boundaries saved for branch: ${branchName}. The branch can only assign permissions within this ceiling.`,
      });
      setOpen(false);
    } catch (e) {
      toast({
        variant: 'destructive',
        title: 'Error Saving Boundaries',
        description: e instanceof Error ? e.message : 'Could not persist boundaries.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger || (
          <Button size="sm" variant="outline" className="h-8 gap-1.5 text-xs font-bold border-amber-500/40 text-amber-700 hover:bg-amber-50">
            <Lock className="h-3.5 w-3.5 text-amber-600" />
            <span>Admin Branch Ceiling</span>
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-w-4xl max-h-[90vh] flex flex-col p-0 rounded-[2.5rem] border-none shadow-2xl bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">
        <DialogHeader className="p-8 pb-4 border-b bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-transparent">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-amber-500 rounded-xl text-white shadow-md">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle className="text-xl font-black">
                Admin Branch Boundary: {branchName}
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                Define the maximum Read, Write, Edit, Submit, Approve, and Print permissions this Branch can use or assign to its staff.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <ScrollArea className="flex-1 p-8 pt-4">
          <div className="space-y-6">
            <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-3">
              <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">Hierarchy Enforcement:</span> If you revoke Write or Edit for any module here, the Branch is immediately blocked and cannot grant that ability to any of its staff members.
              </div>
            </div>

            <div className="space-y-6">
              {GRANULAR_SYSTEM_MODULES.map((mod) => {
                const modBound = boundaries[mod.id] || {};
                const IconComponent = ICON_MAP[mod.iconName] || LayoutGrid;

                return (
                  <Card key={mod.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
                    <div className="bg-slate-50 dark:bg-slate-800/60 p-4 border-b flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <IconComponent className="h-4 w-4 text-primary" />
                        <div>
                          <h4 className="text-sm font-black text-slate-800 dark:text-slate-200">{mod.label}</h4>
                          <p className="text-[11px] text-muted-foreground">{mod.description}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 text-xs">
                        <span className="text-[10px] uppercase font-black text-muted-foreground">All Submodules:</span>
                        {(['read', 'write', 'edit', 'submit', 'approve', 'print'] as const).map((action) => (
                          <Button
                            key={action}
                            size="sm"
                            variant="ghost"
                            className="h-7 text-[10px] font-bold px-2 hover:bg-slate-200"
                            onClick={() => handleToggleAllActionForModule(mod.id, action, true)}
                          >
                            + {action.charAt(0).toUpperCase() + action.slice(1)} All
                          </Button>
                        ))}
                      </div>
                    </div>

                    <div className="p-4 divide-y divide-slate-100 dark:divide-slate-800">
                      {mod.subModules.map((sub) => {
                        const cur = modBound[sub.id] || { read: true, write: true, edit: true, submit: true, approve: true, print: true };

                        return (
                          <div key={sub.id} className="py-2.5 first:pt-0 last:pb-0 flex flex-col gap-2">
                            <div>
                              <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">{sub.label}</span>
                              <span className="text-[10px] text-muted-foreground">{sub.description}</span>
                            </div>

                            <div className="flex flex-wrap items-center gap-4 bg-slate-50 dark:bg-slate-800/40 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700">
                              {([
                                { action: 'read', label: 'Read', color: 'text-blue-700 dark:text-blue-400' },
                                { action: 'write', label: 'Write', color: 'text-emerald-700 dark:text-emerald-400' },
                                { action: 'edit', label: 'Edit', color: 'text-amber-700 dark:text-amber-400' },
                                { action: 'submit', label: 'Submit', color: 'text-violet-700 dark:text-violet-400' },
                                { action: 'approve', label: 'Approve', color: 'text-rose-700 dark:text-rose-400' },
                                { action: 'print', label: 'Print', color: 'text-cyan-700 dark:text-cyan-400' },
                              ] as { action: 'read' | 'write' | 'edit' | 'submit' | 'approve' | 'print'; label: string; color: string }[]).map(({ action, label, color }) => (
                                <label key={action} className="flex items-center gap-1.5 text-xs font-bold cursor-pointer">
                                  <Checkbox
                                    checked={Boolean((cur as any)[action])}
                                    disabled={action !== 'read' && !cur.read}
                                    onCheckedChange={(c) => handleToggle(mod.id, sub.id, action, Boolean(c))}
                                  />
                                  <span className={`text-[11px] ${color}`}>{label}</span>
                                </label>
                              ))}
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
        </ScrollArea>

        <DialogFooter className="p-6 border-t bg-slate-50 dark:bg-slate-900/80 flex items-center justify-between">
          <Button variant="ghost" onClick={() => setOpen(false)} disabled={isSaving}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={isSaving} className="font-bold bg-amber-600 hover:bg-amber-700 text-white gap-2 shadow-lg">
            {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Save Branch Ceiling
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Upgraded UserPermissionsSheet supporting Granular Read / Write / Edit controls + Admin boundary enforcement.
 */
export function UserPermissionsSheet({
  user,
  isTeamMemberRecord,
  trigger,
}: {
  user: UserProfile;
  isTeamMemberRecord: boolean;
  trigger?: React.ReactNode;
}) {
  const {
    saveUserDutyPermissions,
    currentUserRole,
    currentUserProfile,
    userPermissionOverrides,
    branchPermissionBoundaries,
  } = useData();
  const { toast } = useToast();

  const [activeTab, setActiveTab] = React.useState<'granular' | 'duties' | 'slides'>('granular');
  const [showAdditionalPermissions, setShowAdditionalPermissions] = React.useState(false);
  const [localDuties, setLocalDuties] = React.useState<Record<string, boolean>>(user.assignedDuties || {});
  const [localPresetId, setLocalPresetId] = React.useState<string>(user.assignedPresetId || '');
  const [localSlideOverrides, setLocalSlideOverrides] = React.useState<Record<string, boolean>>({});
  const [localGranular, setLocalGranular] = React.useState<GranularPermissionMap>(() => {
    const teacher = isTeachingStaff(user.designation || user.role);
    return user.granularPermissions || createStaffSelfServiceDefaults(teacher);
  });

  const [isSaving, setIsSaving] = React.useState(false);
  const [open, setOpen] = React.useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = React.useState(false);
  const [slideSearchQuery, setSlideSearchQuery] = React.useState('');
  const [slideCategoryFilter, setSlideCategoryFilter] = React.useState('ALL');

  // Determine branch boundary ceiling for this user's branch
  const branchBoundary = React.useMemo(() => {
    const candidates = [
      user.branchId,
      user.branchCode,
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
  }, [branchPermissionBoundaries, user.branchId, user.branchCode, currentUserProfile]);

  // Is target user a teaching staff member?
  const targetPortalRole = String(user.role || '').trim().toLowerCase().replace(/[\\s-]+/g, '_');
  // Keep the permission editor scoped to the target account's portal workflow.
  const allowedGranularModuleIds = React.useMemo(() => {
    if (['secretary_education', 'executive', 'assistant_director'].includes(targetPortalRole)) {
      return ['finance', 'procurement', 'communications', 'hr', 'inventory', 'fleet', 'salary', 'leaves', 'fees', 'academics'];
    }
    if (['head_office', 'admin', 'administrator'].includes(targetPortalRole)) {
      return ['salary', 'leaves', 'finance', 'fees', 'procurement', 'inventory', 'communications', 'hr', 'fleet', 'academics'];
    }
    if (['branch', 'branch_manager', 'branch_head', 'branch_admin'].includes(targetPortalRole)) {
      return ['salary', 'leaves', 'finance', 'fees', 'procurement', 'inventory', 'communications', 'hr', 'fleet', 'academics'];
    }
    if (targetPortalRole === 'principal') {
      return ['academics', 'fees', 'hr', 'leaves', 'communications', 'salary', 'fleet'];
    }
    if (targetPortalRole === 'student') {
      return ['fees', 'academics'];
    }
    // Staff accounts only receive staff-facing operational and academic modules.
    return ['academics', 'leaves', 'hr', 'salary', 'communications'];
  }, [targetPortalRole]);

  const isStudentPortal = String(user.role || '').toLowerCase() === 'student' || Boolean((user as any).studentId);
  const isTeacher = React.useMemo(() => {
    return isStudentPortal || isTeachingStaff(user.designation || user.role);
  }, [isStudentPortal, user.designation, user.role]);

  // Sync state when sheet opens
  React.useEffect(() => {
    if (!open) return;
    if (isStudentPortal) setActiveTab('granular');
    setShowAdditionalPermissions(false);
    setLocalDuties(user.assignedDuties || {});
    setLocalPresetId(user.assignedPresetId || '');
    const userOverrides = userPermissionOverrides[user.uid] || {};
    setLocalSlideOverrides(userOverrides);

    const teacher = isTeachingStaff(user.designation || user.role);
    const baseGranular = user.granularPermissions || createStaffSelfServiceDefaults(teacher);
    setLocalGranular(enforceBoundaryConstraints(baseGranular, branchBoundary));
  }, [user, userPermissionOverrides, branchBoundary, open, isStudentPortal]);

  const allowedDutyCategoryIds = React.useMemo(() => {
    if (['secretary_education', 'executive', 'assistant_director'].includes(targetPortalRole)) {
      return ['core', 'salary', 'leaves', 'finance', 'fees', 'bills', 'inventory', 'communications', 'hr', 'fleet', 'workflows', 'surveys'];
    }
    if (['head_office', 'admin', 'administrator', 'branch', 'branch_manager', 'branch_head', 'branch_admin'].includes(targetPortalRole)) {
      return ['core', 'salary', 'leaves', 'finance', 'fees', 'bills', 'inventory', 'communications', 'hr', 'fleet', 'academics', 'workflows', 'surveys'];
    }
    if (targetPortalRole === 'principal') {
      return ['core', 'salary', 'leaves', 'fees', 'communications', 'hr', 'fleet', 'academics', 'workflows'];
    }
    if (targetPortalRole === 'student') return ['fees', 'academics'];
    return ['core', 'leaves', 'hr', 'salary', 'communications', 'academics'];
  }, [targetPortalRole]);

  const summary = React.useMemo(() => getDutySummary(localDuties), [localDuties]);
  const matchedPreset = React.useMemo(() => {
    if (localPresetId) {
      const p = getPresetById(localPresetId);
      if (p) return p;
    }
    return detectMatchingPreset(localDuties);
  }, [localPresetId, localDuties]);

  // Preset Selection
  const handlePresetSelect = (presetId: string) => {
    setLocalPresetId(presetId);
    if (presetId === 'custom_group') {
      setShowAdditionalPermissions(true);
      setLocalDuties({});
      setLocalSlideOverrides({});
      setLocalGranular(createDefaultGranularPermissions(false));
      toast({ title: 'Custom Permission Group', description: 'Choose only the duties and slides this group needs. Use Select All where full access is intended.' });
      return;
    }
    setShowAdditionalPermissions(false);
    const preset = getPresetById(presetId);
    if (preset) {
      const nextDuties = { ...preset.duties };
      setLocalDuties(nextDuties);
      const derivedSlides = deriveSlideBatchFromDuties(nextDuties);
      setLocalSlideOverrides((prev) => ({ ...prev, ...derivedSlides }));

      // Only grant granular modules represented by enabled duties in this preset.
      // This keeps unrelated modules out of the default selection; "Show additional permissions"
      // lets an authorized administrator expand the editor when needed.
      const enabledFeatureIds = new Set(
        DUTY_CATEGORIES
          .filter((category) => category.featureId && category.items.some((item) => nextDuties[item.id] === true))
          .map((category) => category.featureId as string)
      );
      const hasAcademicDuties = DUTY_CATEGORIES
        .filter((category) => category.id === 'academics')
        .some((category) => category.items.some((item) => nextDuties[item.id] === true));

      setLocalGranular(() => {
        const next: GranularPermissionMap = {};
        GRANULAR_SYSTEM_MODULES.forEach((mod) => {
          const isEnabled = mod.isAcademic
            ? isTeacher && hasAcademicDuties
            : enabledFeatureIds.has(mod.featureId);
          next[mod.id] = {};
          mod.subModules.forEach((sub) => {
            next[mod.id][sub.id] = {
              read: isEnabled && Boolean(sub.defaultRWE.read),
              write: isEnabled && Boolean(sub.defaultRWE.write),
              edit: isEnabled && Boolean(sub.defaultRWE.edit),
              submit: isEnabled && Boolean(sub.defaultRWE.submit),
              approve: isEnabled && Boolean(sub.defaultRWE.approve),
              print: isEnabled && Boolean(sub.defaultRWE.print),
            };
          });
        });
        return enforceBoundaryConstraints(next, branchBoundary);
      });

      toast({
        title: 'Template Applied',
        description: `Applied ${preset.name} template. Review Read/Write/Edit settings and click Save.`,
      });
    }
  };

  // Toggle granular R/W/E
  const handleToggleGranular = (
    moduleId: string,
    subModuleId: string,
    action: 'read' | 'write' | 'edit' | 'submit' | 'approve' | 'print',
    checked: boolean
  ) => {
    // Check if Admin branch ceiling allows this action
    const bound = branchBoundary?.[moduleId]?.[subModuleId] || { read: true, write: true, edit: true, submit: true, approve: true, print: true };
    if (checked && !bound[action]) {
      toast({
        variant: 'destructive',
        title: 'Action Prohibited by Admin',
        description: `Admin has restricted ${action.toUpperCase()} permission for this submodule. The branch cannot grant what Admin has revoked.`,
      });
      return;
    }

    setLocalGranular((prev) => {
      const next = { ...prev };
      const mod = { ...(next[moduleId] || {}) };
      const curSub = mod[subModuleId] || { read: false, write: false, edit: false, submit: false, approve: false, print: false };

      mod[subModuleId] = {
        ...curSub,
        [action]: checked,
      };

      // Read is required for all other actions; Submit also requires Write.
      if (action === 'read' && !checked) {
        mod[subModuleId].write = false;
        mod[subModuleId].edit = false;
        mod[subModuleId].submit = false;
        mod[subModuleId].approve = false;
        mod[subModuleId].print = false;
      }
      if (action === 'write' && !checked) mod[subModuleId].submit = false;

      next[moduleId] = mod;
      return next;
    });
  };

  // Quick module-level toggles
  const handleToggleAllModuleAction = (
    moduleId: string,
    action: 'read' | 'write' | 'edit' | 'submit' | 'approve' | 'print',
    enable: boolean
  ) => {
    setLocalGranular((prev) => {
      const next = { ...prev };
      const modDef = GRANULAR_SYSTEM_MODULES.find((m) => m.id === moduleId);
      if (!modDef) return prev;

      const mod = { ...(next[moduleId] || {}) };
      modDef.subModules.forEach((sub) => {
        const bound = branchBoundary?.[moduleId]?.[sub.id] || { read: true, write: true, edit: true, submit: true, approve: true, print: true };
        const cur = mod[sub.id] || { read: false, write: false, edit: false, submit: false, approve: false, print: false };
        const prerequisitesMet = action === 'read' || action === 'write'
          ? true
          : action === 'submit'
            ? cur.read && cur.write
            : cur.read;
        const allowed = enable ? Boolean(bound[action] && prerequisitesMet) : false;

        mod[sub.id] = {
          ...cur,
          [action]: allowed,
        };
        if (action === 'read' && !enable) {
          mod[sub.id].write = false;
          mod[sub.id].edit = false;
          mod[sub.id].submit = false;
          mod[sub.id].approve = false;
          mod[sub.id].print = false;
        }
        if (action === 'write' && !enable) mod[sub.id].submit = false;
      });
      next[moduleId] = mod;
      return next;
    });
  };

  // Reset to default safe permissions
  const handleResetToDefault = () => {
    setLocalDuties({});
    setLocalPresetId('');
    setLocalGranular(createDefaultGranularPermissions(false));
    setLocalSlideOverrides({});
    setConfirmResetOpen(false);
    toast({
      title: 'Permissions Cleared',
      description: 'Reset all permissions to zero. Click Save to persist.',
    });
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const derivedSlides = deriveSlideBatchFromDuties(localDuties);
      const combinedSlideUpdates = {
        ...derivedSlides,
        ...localSlideOverrides,
      };

      // Strict enforcement of Admin boundary before submission
      const sanitizedGranular = enforceBoundaryConstraints(localGranular, branchBoundary);

      // If user is non-teaching staff, strip any accidental academic permissions
      if (!isTeacher && sanitizedGranular.academics) {
        Object.keys(sanitizedGranular.academics).forEach((k) => {
          sanitizedGranular.academics[k] = { read: false, write: false, edit: false, submit: false, approve: false, print: false };
        });
      }

      await saveUserDutyPermissions({
        userId: user.uid,
        branchId: user.branchId || currentUserProfile?.branchId || currentUserProfile?.branchCode || null,
        assignedDuties: localDuties,
        assignedPresetId: localPresetId || null,
        slideUpdates: combinedSlideUpdates,
        granularPermissions: sanitizedGranular,
      });

      toast({
        title: 'Permissions Saved Successfully 🟢',
        description: `Granular Read, Write & Edit access saved permanently for ${user.displayName || user.email}.`,
      });
      setOpen(false);
    } catch (e) {
      toast({
        variant: 'destructive',
        title: 'Error Saving Permissions',
        description: e instanceof Error ? e.message : 'Failed to save permissions.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        {trigger ? (
          trigger
        ) : (
          <Button variant="ghost" className="w-full justify-between hover:bg-primary/5 group h-16 rounded-2xl px-4">
            <div className="flex items-center gap-3">
              <div className="h-11 w-11 rounded-xl bg-primary/10 flex items-center justify-center text-primary font-black text-sm shadow-inner">
                {(user.displayName || user.email || '?').charAt(0).toUpperCase()}
              </div>
              <div className="text-left">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-black uppercase tracking-tight text-slate-900">{user.displayName || user.email}</p>
                  {matchedPreset && (
                    <Badge variant="outline" className="text-[9px] font-bold border-primary/30 text-primary py-0 px-2 h-5">
                      {matchedPreset.name}
                    </Badge>
                  )}
                  {isTeacher && (
                    <Badge className="text-[9px] font-bold bg-sky-100 text-sky-800 border-sky-300 py-0 px-1.5 h-4">
                      Academic Faculty
                    </Badge>
                  )}
                </div>
                <p className="text-[10px] text-muted-foreground uppercase font-black tracking-widest">
                  {isStudentPortal ? 'Student Portal Account' : (user.designation || 'Staff Member')} • Read/Write/Edit Matrix Active
                </p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:translate-x-1 transition-transform opacity-30" />
          </Button>
        )}
      </SheetTrigger>
      <SheetContent className="w-full sm:max-w-4xl lg:max-w-5xl flex flex-col p-0 text-slate-900 border-none shadow-2xl rounded-l-[3rem]">
        <SheetHeader className="p-8 pb-4 border-b bg-gradient-to-br from-primary/10 via-amber-500/5 to-transparent text-slate-900">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="h-12 w-12 rounded-2xl bg-primary/20 text-primary flex items-center justify-center font-black shadow-inner">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <div>
                <SheetTitle className="text-xl font-black uppercase tracking-tight">
                  {user.displayName || user.email}
                </SheetTitle>
                <SheetDescription className="text-xs font-semibold text-muted-foreground">
                  {isStudentPortal ? 'Student Portal' : (user.designation || 'Staff')} • Branch: {user.branchId || 'Self'}
                </SheetDescription>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <AlertDialog open={confirmResetOpen} onOpenChange={setConfirmResetOpen}>
                <AlertDialogTrigger asChild>
                  <Button variant="outline" size="sm" className="h-8 gap-1 text-xs font-bold text-destructive hover:bg-destructive/10 border-destructive/30">
                    <RotateCcw className="h-3 w-3" />
                    <span>Reset</span>
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent className="rounded-3xl border-none shadow-2xl">
                  <AlertDialogHeader>
                    <AlertDialogTitle className="font-black text-lg">Confirm Permission Revocation</AlertDialogTitle>
                    <AlertDialogDescription className="text-xs">
                      Are you sure you want to remove all permissions and duty assignments for {user.displayName || user.email}? This staff member will immediately lose access to all protected modules.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel className="rounded-xl font-bold">Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={handleResetToDefault} className="rounded-xl font-bold bg-destructive text-white hover:bg-destructive/90">
                      Revoke All Access
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          </div>

          {!isStudentPortal && <div className="pt-4 flex items-center justify-between gap-3">
            <div className="w-full">
              <Label className="text-[10px] uppercase font-black tracking-wider text-muted-foreground block mb-1">
                Quick Apply Preset
              </Label>
              <Select value={localPresetId} onValueChange={handlePresetSelect}>
                <SelectTrigger className="h-9 rounded-xl text-xs font-bold bg-white/70">
                  <SelectValue placeholder="Select an operational template..." />
                </SelectTrigger>
                <SelectContent className="rounded-2xl shadow-xl max-h-72">
                  <SelectItem value="custom_group" className="text-xs py-2">
                    <span className="font-black block">Custom Permission Group</span>
                    <span className="text-[10px] text-muted-foreground block">Choose any duties and slides manually</span>
                  </SelectItem>
                  {PREDEFINED_PERMISSION_PRESETS.map((p) => (
                    <SelectItem key={p.id} value={p.id} className="text-xs py-2">
                      <span className="font-black block">{p.name}</span>
                      <span className="text-[10px] text-muted-foreground block">{p.tagline}</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>}

          {isStudentPortal ? (
            <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs font-semibold text-blue-900">
              Student Portal Access — Branch may configure the student&apos;s available academic and dashboard modules. Parent passcodes are issued separately in Students Management.
            </div>
          ) : (
            <Tabs value={activeTab} onValueChange={(v: any) => setActiveTab(v)} className="pt-4">
              <TabsList className="grid grid-cols-3 rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
                <TabsTrigger value="granular" className="rounded-lg text-xs font-black gap-1.5 data-[state=checked]:bg-white data-[state=checked]:shadow-sm">
                  <Sliders className="h-3.5 w-3.5 text-primary" />
                  <span>Read / Write / Edit Matrix</span>
                </TabsTrigger>
                <TabsTrigger value="duties" className="rounded-lg text-xs font-black gap-1.5 data-[state=checked]:bg-white data-[state=checked]:shadow-sm">
                  <ClipboardList className="h-3.5 w-3.5 text-primary" />
                  <span>Operational Duties ({summary.activeCount})</span>
                </TabsTrigger>
                <TabsTrigger value="slides" className="rounded-lg text-xs font-black gap-1.5 data-[state=checked]:bg-white data-[state=checked]:shadow-sm">
                  <LayoutGrid className="h-3.5 w-3.5 text-primary" />
                  <span>Slide Access & Actions</span>
                </TabsTrigger>
              </TabsList>
            </Tabs>
          )}
        </SheetHeader>

        <ScrollArea className="flex-1 p-6">
          {isStudentPortal ? (
            <div className="space-y-5">
              <Card className="rounded-2xl border-blue-200 bg-blue-50/70 shadow-sm">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-black text-blue-950">Student Information</CardTitle>
                  <CardDescription className="text-xs text-blue-800">Confirm the student account before assigning portal access.</CardDescription>
                </CardHeader>
                <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div><span className="text-muted-foreground">Student name</span><p className="font-bold">{user.displayName || user.name || 'Not available'}</p></div>
                  <div><span className="text-muted-foreground">Identity (Adm / Roll)</span><p className="font-bold">{(user as any).admissionNo || ((user as any).rollNo ? `Roll #${(user as any).rollNo}` : '') || ((user as any).fatherName ? `S/O ${(user as any).fatherName}` : (user as any).phone ? `•••${String((user as any).phone).slice(-4)}` : 'Not assigned')}</p></div>
                  <div><span className="text-muted-foreground">Class</span><p className="font-bold">{(user as any).className || (user as any).class || 'Not available'}</p></div>
                  <div><span className="text-muted-foreground">Branch</span><p className="font-bold">{user.branchId || user.branchCode || 'Not available'}</p></div>
                </CardContent>
              </Card>
              {([
                { id: 'academics', label: 'Academic Criteria', description: 'Student access to academic criteria, learning content and academic information.', icon: GraduationCap },
                { id: 'fees', label: 'Fees Hub', description: 'Student/parent access to fee information, dues and fee receipts.', icon: Receipt },
              ] as const).map((item) => {
                const IconComponent = item.icon;
                const subModules = GRANULAR_SYSTEM_MODULES.find((m) => m.id === item.id)?.subModules || [];
                const permissions = subModules.map((sub) => localGranular[item.id]?.[sub.id] || { read: false, write: false, edit: false, submit: false, print: false });
                const actions = [
                  { id: 'read', label: 'Read', color: 'text-blue-700' },
                  { id: 'write', label: 'Write', color: 'text-emerald-700' },
                  { id: 'edit', label: 'Edit', color: 'text-amber-700' },
                  { id: 'submit', label: 'Submit', color: 'text-violet-700' },
                  { id: 'print', label: 'Print', color: 'text-cyan-700' },
                ] as const;
                return (
                  <Card key={item.id} className="rounded-2xl border-slate-200 shadow-sm overflow-hidden">
                    <CardHeader className="bg-slate-50 border-b py-4">
                      <div className="flex items-center gap-3">
                        <div className="rounded-xl bg-primary/10 p-2 text-primary"><IconComponent className="h-5 w-5" /></div>
                        <div><CardTitle className="text-sm font-black">{item.label}</CardTitle><CardDescription className="text-xs">{item.description}</CardDescription></div>
                      </div>
                    </CardHeader>
                    <CardContent className="p-4 flex flex-wrap gap-4">
                      {actions.map(({ id: action, label, color }) => {
                        const checked = permissions.length > 0 && permissions.every((p) => Boolean((p as any)[action]));
                        const disabled = action !== 'read' && !permissions.some((p) => p.read);
                        return (
                          <label key={action} className={`flex items-center gap-2 text-xs font-bold ${disabled ? 'opacity-40' : 'cursor-pointer'}`}>
                            <Checkbox checked={checked} disabled={disabled || isSaving} onCheckedChange={(value) => {
                              const enabled = Boolean(value);
                              setLocalGranular((prev) => {
                                const next = { ...prev, [item.id]: { ...(prev[item.id] || {}) } };
                                subModules.forEach((sub) => {
                                  const current = next[item.id][sub.id] || { read: false, write: false, edit: false, submit: false, approve: false, print: false };
                                  const updated = { ...current, [action]: enabled };
                                  if (action === 'read' && !enabled) {
                                    updated.write = false; updated.edit = false; updated.submit = false; updated.print = false;
                                  }
                                  if (action === 'write' && !enabled) updated.submit = false;
                                  next[item.id][sub.id] = updated;
                                });
                                return enforceBoundaryConstraints(next, branchBoundary);
                              });
                            }} />
                            <span className={color}>{label}</span>
                          </label>
                        );
                      })}
                    </CardContent>
                  </Card>
                );
              })}
              <p className="text-[11px] text-muted-foreground">Only Academic Criteria and Fees Hub are configurable for student accounts. Print and Submit access are controlled independently and saved with the student permission record.</p>
            </div>
          ) : activeTab === 'granular' ? (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-slate-50 p-4">
                <div>
                  <p className="text-xs font-black">Selected Module Permissions</p>
                  <p className="text-[10px] text-muted-foreground">
                    {showAdditionalPermissions
                      ? 'Showing all modules allowed for this portal. Unselected modules remain disabled until you enable specific actions.'
                      : 'Showing only modules enabled by the selected preset. Turn on additional permissions to view other available modules.'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Label htmlFor={`show-additional-granular-${user.uid}`} className="text-xs font-bold">Show additional permissions</Label>
                  <Switch
                    id={`show-additional-granular-${user.uid}`}
                    checked={showAdditionalPermissions}
                    onCheckedChange={setShowAdditionalPermissions}
                    disabled={isSaving}
                  />
                </div>
              </div>
              <div className="p-3 bg-muted/40 rounded-2xl flex items-center justify-between text-xs font-bold text-slate-700">
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="border-blue-300 text-blue-700 bg-blue-50">Read = View Only</Badge>
                  <Badge variant="outline" className="border-emerald-300 text-emerald-700 bg-emerald-50">Write = Create</Badge>
                  <Badge variant="outline" className="border-amber-300 text-amber-700 bg-amber-50">Edit = Update</Badge>
                  <Badge variant="outline" className="border-violet-300 text-violet-700 bg-violet-50">Submit = Send</Badge>
                  <Badge variant="outline" className="border-cyan-300 text-cyan-700 bg-cyan-50">Print = Export</Badge>
                </div>
                {!isTeacher && (
                  <span className="text-[10px] text-muted-foreground italic">
                    * Academic modules hidden for non-teaching staff
                  </span>
                )}
              </div>

              <div className="space-y-4">
                {GRANULAR_SYSTEM_MODULES.filter((mod) => allowedGranularModuleIds.includes(mod.id)).map((mod) => {
                  // Academic modules are hidden from non-teaching staff
                  if (mod.isAcademic && !isTeacher) {
                    return null;
                  }

                  const modPerms = localGranular[mod.id] || {};
                  const modBound = branchBoundary?.[mod.id] || {};
                  const IconComponent = ICON_MAP[mod.iconName] || LayoutGrid;

                  return (
                    <Card key={mod.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
                      <div className="bg-slate-50 dark:bg-slate-800/60 p-3.5 border-b flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <IconComponent className="h-4 w-4 text-primary" />
                          <div>
                            <div className="flex items-center gap-2">
                              <h4 className="text-xs font-black text-slate-900">{mod.label}</h4>
                              {mod.isAcademic && (
                                <Badge className="text-[8px] h-4 bg-sky-500 text-white font-bold py-0">Academic</Badge>
                              )}
                            </div>
                            <p className="text-[10px] text-muted-foreground">{mod.description}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 text-[10px]">
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-6 px-1.5 font-bold hover:bg-slate-200"
                            onClick={() => handleToggleAllModuleAction(mod.id, 'read', true)}
                          >
                            + Read
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-6 px-1.5 font-bold hover:bg-slate-200"
                            onClick={() => handleToggleAllModuleAction(mod.id, 'write', true)}
                          >
                            + Write
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-6 px-1.5 font-bold hover:bg-slate-200"
                            onClick={() => handleToggleAllModuleAction(mod.id, 'edit', true)}
                          >
                            + Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-6 px-1.5 font-bold hover:bg-slate-200"
                            onClick={() => handleToggleAllModuleAction(mod.id, 'submit', true)}
                          >
                            + Submit
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-6 px-1.5 font-bold hover:bg-slate-200"
                            onClick={() => handleToggleAllModuleAction(mod.id, 'print', true)}
                          >
                            + Print
                          </Button>
                        </div>
                      </div>

                      <div className="p-3 divide-y divide-slate-100">
                        {mod.subModules.map((sub) => {
                          const cur = modPerms[sub.id] || { read: false, write: false, edit: false, submit: false, approve: false, print: false };
                          const bound = modBound[sub.id] || { read: true, write: true, edit: true, submit: true, approve: true, print: true };

                          return (
                            <div key={sub.id} className="py-2.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <div className="max-w-xs">
                                <span className="text-xs font-bold text-slate-800 block">{sub.label}</span>
                                <span className="text-[10px] text-muted-foreground leading-tight">{sub.description}</span>
                              </div>

                              <div className="flex items-center gap-3.5 shrink-0 bg-slate-50 px-2.5 py-1 rounded-xl border border-slate-200">
                                {/* READ */}
                                <label className={`flex items-center gap-1 text-[11px] font-bold cursor-pointer ${!bound.read ? 'opacity-40 line-through' : ''}`}>
                                  <Checkbox
                                    checked={cur.read}
                                    disabled={!bound.read || isSaving}
                                    onCheckedChange={(c) => handleToggleGranular(mod.id, sub.id, 'read', Boolean(c))}
                                  />
                                  <span className="text-blue-700">Read</span>
                                </label>

                                {/* WRITE */}
                                <label className={`flex items-center gap-1 text-[11px] font-bold cursor-pointer ${(!bound.write || !cur.read) ? 'opacity-40' : ''}`}>
                                  <Checkbox
                                    checked={cur.write}
                                    disabled={!bound.write || !cur.read || isSaving}
                                    onCheckedChange={(c) => handleToggleGranular(mod.id, sub.id, 'write', Boolean(c))}
                                  />
                                  <span className="text-emerald-700">Write</span>
                                </label>

                                {/* EDIT */}
                                <label className={`flex items-center gap-1 text-[11px] font-bold cursor-pointer ${(!bound.edit || !cur.read) ? 'opacity-40' : ''}`}>
                                  <Checkbox
                                    checked={cur.edit}
                                    disabled={!bound.edit || !cur.read || isSaving}
                                    onCheckedChange={(c) => handleToggleGranular(mod.id, sub.id, 'edit', Boolean(c))}
                                  />
                                  <span className="text-amber-700">Edit</span>
                                </label>
                                <label className={`flex items-center gap-1 text-[11px] font-bold cursor-pointer ${(!bound.submit || !cur.read || !cur.write) ? 'opacity-40' : ''}`}>
                                  <Checkbox
                                    checked={Boolean(cur.submit)}
                                    disabled={!bound.submit || !cur.read || !cur.write || isSaving}
                                    onCheckedChange={(c) => handleToggleGranular(mod.id, sub.id, 'submit', Boolean(c))}
                                  />
                                  <span className="text-violet-700">Submit</span>
                                </label>
                                <label className={`flex items-center gap-1 text-[11px] font-bold cursor-pointer ${(!bound.print || !cur.read) ? 'opacity-40' : ''}`}>
                                  <Checkbox
                                    checked={Boolean(cur.print)}
                                    disabled={!bound.print || !cur.read || isSaving}
                                    onCheckedChange={(c) => handleToggleGranular(mod.id, sub.id, 'print', Boolean(c))}
                                  />
                                  <span className="text-cyan-700">Print</span>
                                </label>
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
          ) : activeTab === 'slides' ? (
            <div className="space-y-5">
              <Card className="rounded-2xl border-violet-200 bg-violet-50/60 shadow-sm">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-black text-violet-950">Staff Slide Access & 6-Action Permission Matrix</CardTitle>
                  <CardDescription className="text-xs text-violet-900/80">
                    Control Read, Write, Edit, Submit to Branch, and Print/Export independently for every genuine sidebar slide. Head Office Admin boundaries remain enforced as the non-bypassable ceiling.
                  </CardDescription>
                </CardHeader>
                <CardContent className="pt-0 space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative flex-1 min-w-[200px]">
                      <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                      <Input
                        placeholder="Search slides or sub-features..."
                        value={slideSearchQuery}
                        onChange={(e) => setSlideSearchQuery(e.target.value)}
                        className="pl-9 h-9 text-xs rounded-xl bg-white"
                      />
                    </div>
                    <div className="flex flex-wrap gap-1 text-[11px]">
                      {['ALL', 'FINANCE', 'HR', 'CAMPUS', 'COMMUNICATION', 'ACADEMICS', 'REPORTS'].map((cat) => (
                        <Button
                          key={cat}
                          type="button"
                          variant={slideCategoryFilter === cat ? 'default' : 'outline'}
                          size="sm"
                          onClick={() => setSlideCategoryFilter(cat)}
                          className="h-8 text-[10px] font-bold rounded-lg px-2.5"
                        >
                          {cat}
                        </Button>
                      ))}
                    </div>
                  </div>
                </CardContent>
              </Card>

              {!isStudentPortal && (
                <div className="space-y-3">
                  {CENTRAL_SLIDE_REGISTRY.filter((slide) => {
                    if (slideCategoryFilter !== 'ALL' && slide.category !== slideCategoryFilter) return false;
                    if (!slideSearchQuery.trim()) return true;
                    const q = slideSearchQuery.toLowerCase();
                    return (
                      slide.label.toLowerCase().includes(q) ||
                      slide.id.toLowerCase().includes(q) ||
                      slide.features.some((f) => f.label.toLowerCase().includes(q) || f.id.toLowerCase().includes(q))
                    );
                  }).map((slide) => {
                    const derived = deriveSlideBatchFromDuties(localDuties);
                    const isSlideEnabled = Object.prototype.hasOwnProperty.call(localSlideOverrides, slide.id)
                      ? localSlideOverrides[slide.id] === true
                      : derived[slide.id] === true;

                    return (
                      <Card key={slide.id} className="rounded-2xl border-slate-200 shadow-sm overflow-hidden bg-white">
                        <div className="p-3.5 bg-slate-50/80 border-b flex flex-wrap items-center justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <Badge variant="outline" className="text-[9px] font-black uppercase tracking-wider bg-slate-100">{slide.category}</Badge>
                              <p className="text-xs font-black text-slate-900">{slide.label}</p>
                              <span className="text-[10px] font-mono text-muted-foreground">({slide.id})</span>
                            </div>
                            <p className="text-[11px] text-muted-foreground line-clamp-1 mt-0.5">{slide.description}</p>
                          </div>
                          <div className="flex items-center gap-2">
                            <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 bg-white px-2.5 py-1 rounded-lg border">
                              <Switch
                                checked={isSlideEnabled}
                                disabled={isSaving}
                                onCheckedChange={(enabled) => {
                                  setLocalSlideOverrides((prev) => ({ ...prev, [slide.id]: enabled }));
                                }}
                              />
                              <span>Slide Master Read</span>
                            </label>
                          </div>
                        </div>

                        <div className="p-3 space-y-2 bg-white">
                          <p className="text-[10px] font-black text-slate-500 uppercase tracking-wider">Features & Capabilities</p>
                          <div className="space-y-1.5">
                            {slide.features.map((feat) => {
                              const submitKey = `${slide.id}_${feat.id}__submit`;
                              const printKey = `${slide.id}_${feat.id}__print`;

                              const hasSubmit = Object.prototype.hasOwnProperty.call(localSlideOverrides, submitKey)
                                ? localSlideOverrides[submitKey] === true
                                : localSlideOverrides[`${slide.id}__submit`] === true;

                              const hasPrint = Object.prototype.hasOwnProperty.call(localSlideOverrides, printKey)
                                ? localSlideOverrides[printKey] === true
                                : localSlideOverrides[`${slide.id}__print`] === true;

                              return (
                                <div key={feat.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 p-2 bg-slate-50/40 hover:bg-slate-50">
                                  <div className="min-w-0 flex-1">
                                    <p className="text-xs font-bold text-slate-800">{feat.label}</p>
                                    <p className="text-[10px] text-muted-foreground line-clamp-1">{feat.description}</p>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-2">
                                    {feat.supportsSubmit && (
                                      <label className="flex items-center gap-1 text-[10px] font-bold text-violet-700 bg-violet-50/80 px-2 py-0.5 rounded-md border border-violet-200/60">
                                        <Switch
                                          checked={hasSubmit}
                                          disabled={isSaving || !isSlideEnabled}
                                          onCheckedChange={(enabled) => {
                                            setLocalSlideOverrides((prev) => ({
                                              ...prev,
                                              [submitKey]: enabled,
                                              [`${slide.id}__submit`]: enabled || prev[`${slide.id}__submit`],
                                            }));
                                          }}
                                        />
                                        Submit to Branch
                                      </label>
                                    )}
                                    {feat.supportsPrint && (
                                      <label className="flex items-center gap-1 text-[10px] font-bold text-cyan-700 bg-cyan-50/80 px-2 py-0.5 rounded-md border border-cyan-200/60">
                                        <Switch
                                          checked={hasPrint}
                                          disabled={isSaving || !isSlideEnabled}
                                          onCheckedChange={(enabled) => {
                                            setLocalSlideOverrides((prev) => ({
                                              ...prev,
                                              [printKey]: enabled,
                                              [`${slide.id}__print`]: enabled || prev[`${slide.id}__print`],
                                            }));
                                          }}
                                        />
                                        Print / Export
                                      </label>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </Card>
                    );
                  })}

                  <div className="flex flex-wrap gap-2 pt-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="text-xs font-bold"
                      onClick={() => {
                        const allOn: Record<string, boolean> = {};
                        CENTRAL_SLIDE_REGISTRY.forEach((s) => {
                          allOn[s.id] = true;
                          allOn[`${s.id}__submit`] = true;
                          allOn[`${s.id}__print`] = true;
                        });
                        setLocalSlideOverrides((prev) => ({ ...prev, ...allOn }));
                      }}
                      disabled={isSaving}
                    >
                      Enable All Slides & Actions
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="text-xs font-bold"
                      onClick={() => {
                        const allOff: Record<string, boolean> = {};
                        CENTRAL_SLIDE_REGISTRY.forEach((s) => {
                          allOff[s.id] = false;
                          allOff[`${s.id}__submit`] = false;
                          allOff[`${s.id}__print`] = false;
                        });
                        setLocalSlideOverrides((prev) => ({ ...prev, ...allOff }));
                      }}
                      disabled={isSaving}
                    >
                      Disable All Slides & Actions
                    </Button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-slate-50 p-4">
                <div>
                  <p className="text-xs font-black">Permission Group Contents</p>
                  <p className="text-[10px] text-muted-foreground">Predefined groups show enabled permissions only. Turn on additional permissions to extend the group.</p>
                </div>
                <div className="flex items-center gap-2">
                  <Label htmlFor={`show-additional-${user.uid}`} className="text-xs font-bold">Show additional permissions</Label>
                  <Switch id={`show-additional-${user.uid}`} checked={showAdditionalPermissions} onCheckedChange={setShowAdditionalPermissions} disabled={isSaving} />
                </div>
              </div>
              {DUTY_CATEGORIES.filter((category) => allowedDutyCategoryIds.includes(category.id)).map((category) => {
                if (category.id === 'academics' && !isTeacher) return null;
                const visibleItems = category.items.filter((item) => showAdditionalPermissions || localDuties[item.id] === true);
                if (visibleItems.length === 0) return null;
                const catActiveCount = category.items.filter((item) => localDuties[item.id] === true).length;
                const IconComponent = ICON_MAP[category.iconName] || LayoutGrid;
                return (
                  <div key={category.id} className="rounded-2xl border p-4 space-y-3 bg-white/60">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <IconComponent className="h-4 w-4 text-primary" />
                        <span className="font-black text-xs uppercase tracking-wider">{category.label}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant="secondary" className="text-[9px] font-bold">{catActiveCount} enabled</Badge>
                        {showAdditionalPermissions && (
                          <Button type="button" size="sm" variant="outline" className="h-7 text-[10px] font-bold" onClick={() => {
                            const next = { ...localDuties };
                            category.items.forEach((item) => { next[item.id] = true; });
                            setLocalDuties(next);
                          }}>Select All</Button>
                        )}
                      </div>
                    </div>
                    <div className="grid gap-2 pt-1">
                      {visibleItems.map((item) => (
                        <div key={item.id} className="flex items-center justify-between p-2 rounded-xl hover:bg-muted/40 transition-colors">
                          <div className="pr-4">
                            <Label htmlFor={`duty-${user.uid}-${item.id}`} className="text-xs font-bold cursor-pointer block">{item.label}</Label>
                            {item.description && <p className="text-[10px] text-muted-foreground">{item.description}</p>}
                          </div>
                          <Switch id={`duty-${user.uid}-${item.id}`} checked={localDuties[item.id] === true} onCheckedChange={(checked) => {
                            setLocalDuties((prev) => ({ ...prev, [item.id]: checked }));
                          }} disabled={isSaving} className="data-[state=checked]:bg-primary" />
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}


            </div>
          )}
        </ScrollArea>

        <SheetFooter className="p-6 border-t bg-muted/5 flex items-center justify-between gap-3">
          <Button variant="ghost" onClick={() => setOpen(false)} disabled={isSaving}>
            Cancel
          </Button>
          <Button
            className="flex-1 h-12 text-xs font-black uppercase tracking-widest shadow-xl bg-primary text-white"
            onClick={handleSave}
            disabled={isSaving}
          >
            {isSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
            Save Permissions Permanently
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

/**
 * Main upgraded PermissionsTab for User Management.
 */
export default function PermissionsTab() {
  const {
    allUsers,
    teamMembers,
    branches,
    currentUser,
    isLoading,
    currentUserRole,
    currentUserProfile,
    isSuperAdmin,
    branchPermissionBoundaries,
  } = useData();

  const [search, setSearch] = React.useState('');
  const [selectedBranchFilter, setSelectedBranchFilter] = React.useState('all');
  const [selectedPortalFilter, setSelectedPortalFilter] = React.useState('all');
  const normalizePortalRole = (role?: string) =>
    String(role || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  const normalizedCurrentRole = normalizePortalRole(currentUserProfile?.role || currentUserRole);
  const isAdminController = ['admin', 'administrator'].includes(normalizedCurrentRole);
  const isDeveloperController = Boolean(isSuperAdmin) ||
    ['superadmin', 'super_admin', 'developer'].includes(normalizedCurrentRole);
  const isBranchController = ['branch', 'branch_manager', 'branch_head', 'branch_admin', 'principal'].includes(normalizedCurrentRole);
  const portalForRole = (role?: string) => {
    const normalized = normalizePortalRole(role);
    if (['executive', 'secretary_education'].includes(normalized)) return 'secretary_education';
    if (normalized === 'assistant_director') return 'assistant_director';
    if (normalized === 'head_office') return 'head_office';
    if (['branch', 'branch_manager', 'branch_head', 'branch_admin'].includes(normalized)) return 'branch';
    if (normalized === 'principal') return 'principal';
    if (normalized === 'student') return 'student';
    if (['user', 'staff', 'teacher', 'accountant'].includes(normalized)) return 'staff';
    return 'other';
  };
  const branchFilterOptions = React.useMemo(() => {
    const options: Array<{ id: string; branchId?: string; branchCode?: string; contactEmail?: string; branchName: string; aliases: string[] }> = [];
    const add = (record: any, preferredId?: string) => {
      const aliases = [preferredId, record?.uid, record?.id, record?.branchId, record?.branchUid, record?.branchCode, record?.email, record?.contactEmail]
        .filter(Boolean).map((value) => String(value).trim());
      if (!aliases.length) return;
      const existing = options.find((item) => aliases.some((alias) => item.aliases.some((known) => known.toLowerCase() === alias.toLowerCase())));
      if (existing) {
        existing.aliases = Array.from(new Set([...existing.aliases, ...aliases]));
        existing.branchId = record.branchId || existing.branchId;
        existing.branchCode = record.branchCode || existing.branchCode;
        existing.contactEmail = record.contactEmail || record.email || existing.contactEmail;
        existing.branchName = record.branchName || record.name || record.displayName || existing.branchName;
        if (preferredId) existing.id = preferredId;
      } else {
        options.push({
          id: preferredId || record.uid || record.id || record.branchId || record.email,
          branchId: record.branchId,
          branchCode: record.branchCode,
          contactEmail: record.contactEmail || record.email,
          branchName: record.branchName || record.name || record.displayName || record.email || record.contactEmail || aliases[0],
          aliases,
        });
      }
    };
    (branches || []).forEach((branch: any) => add(branch));
    (allUsers || []).filter((account: any) =>
      ['branch', 'branch_manager', 'branch_head', 'branch_admin'].includes(normalizePortalRole(account.role || (account as any).systemRole))
    ).forEach((account: any) => add(account, account.uid || account.id));
    return options.sort((a, b) => a.branchName.localeCompare(b.branchName));
  }, [branches, allUsers]);

  const portalFilterOptions = isDeveloperController
    ? [
        { value: 'all', label: 'All Portals (Root Authority)' },
        { value: 'secretary_education', label: 'Secretary Education' },
        { value: 'assistant_director', label: 'Assistant Director' },
        { value: 'head_office', label: 'Head Office' },
        { value: 'branch', label: 'Branch' },
        { value: 'principal', label: 'Principal' },
        { value: 'staff', label: 'Staff' },
        { value: 'student', label: 'Student' },
      ]
    : isAdminController
      ? [
          { value: 'all', label: 'All Permitted Portals' },
          { value: 'head_office', label: 'Head Office' },
          { value: 'branch', label: 'Branch' },
          { value: 'principal', label: 'Principal' },
          { value: 'staff', label: 'Staff' },
        ]
      : [
          { value: 'all', label: 'All Branch Portals' },
          { value: 'staff', label: 'Staff' },
          { value: 'student', label: 'Student' },
        ];

  const filteredUsers = React.useMemo(() => {
    if (!allUsers || !currentUser) return [];
    const usersById = new Map(allUsers.map((user) => [user.uid, user]));
    const teamMemberOnlyIds = new Set<string>();

    if (isBranchController || isDeveloperController || isAdminController) {
      (teamMembers || []).forEach((member) => {
        const existing = usersById.get(member.id);
        if (existing) {
          usersById.set(member.id, {
            ...existing,
            branchId: member.branchId || existing.branchId,
            branchCode: member.branchCode || existing.branchCode,
            createdBy: member.createdBy || existing.createdBy,
            granularPermissions: member.granularPermissions || existing.granularPermissions,
          });
          return;
        }
        teamMemberOnlyIds.add(member.id);
        usersById.set(member.id, {
          uid: member.id,
          displayName: member.name,
          email: member.email,
          role: 'user',
          designation: member.role,
          branchId: member.branchId,
          branchCode: member.branchCode,
          createdBy: member.createdBy,
          assignedDuties: member.assignedDuties,
          assignedPresetId: member.assignedPresetId,
          status: member.status,
          granularPermissions: member.granularPermissions,
        });
      });
    }

    let list = Array.from(usersById.values()).filter(
      (u) =>
        u.uid !== currentUser.uid &&
        (u.role as string) !== 'superadmin' &&
        (u.role as string) !== 'super-admin' &&
        u.email?.toLowerCase() !== 'prabhjotsinghmusic@gmail.com' &&
        u.uid !== 'prabhjotsinghmusic-superadmin'
    );

    // Portal governance authority hierarchy:
    // Root Developer/Super Admin has supreme authority over ALL portal accounts.
    // Admin controls Head Office, Branch, Principal, and Staff.
    // Branch controls Staff and Student accounts under their branch.
    if (isDeveloperController) {
      // Super Admin (Root Authority) has visibility and configuration over ALL portals and users
    } else if (isAdminController) {
      list = list.filter((u) =>
        ['head_office', 'branch', 'branch_manager', 'branch_head', 'principal', 'user', 'staff', 'teacher', 'accountant'].includes(normalizePortalRole(u.role))
      );
    } else if (isBranchController) {
      list = list.filter((u) => ['user', 'staff', 'teacher', 'accountant', 'student'].includes(normalizePortalRole(u.role)));
    }

    // The visible portal filter is always limited to the controller's allowed hierarchy.
    if (selectedPortalFilter !== 'all') {
      list = list.filter((u) => portalForRole(u.role) === selectedPortalFilter);
    }

    // Branch role strictly controls ONLY its own branch users!
    if (isBranchController) {
      const branchValues = new Set<string>();
      [
        currentUserProfile?.branchId,
        currentUserProfile?.branchCode,
        currentUserProfile?.email,
        currentUser?.email,
        currentUser.uid,
      ]
        .filter(Boolean)
        .forEach((value) => {
          const normalized = String(value).trim();
          if (!normalized) return;
          branchValues.add(normalized);
          branchValues.add(normalized.toLowerCase());
          branchValues.add(normalized.toUpperCase());
        });

      const matchesBranchContext = (candidate?: string) => {
        const value = String(candidate || '').trim();
        if (!value) return false;
        return (
          branchValues.has(value) ||
          branchValues.has(value.toLowerCase()) ||
          branchValues.has(value.toUpperCase())
        );
      };

      const branchCode = currentUserProfile?.branchCode?.trim().toUpperCase();
      list = list.filter(
        (u) =>
          ['user', 'staff', 'student'].includes(String(u.role || '').toLowerCase()) &&
          (teamMemberOnlyIds.has(u.uid) ||
            matchesBranchContext(u.branchId) ||
            matchesBranchContext(u.branchCode) ||
            matchesBranchContext(u.createdBy) ||
            (Boolean(branchCode) &&
              String(u.branchCode || '').trim().toUpperCase() === branchCode) ||
            String(u.branchId || '').trim().toLowerCase() ===
              String(currentUserProfile?.email || '').trim().toLowerCase() ||
            String(u.branchId || '').trim().toLowerCase() ===
              String(currentUser?.email || '').trim().toLowerCase())
      );
    } else if (isAdminController && selectedBranchFilter !== 'all') {
      const selectedBranch = branchFilterOptions.find((branch) =>
        [branch.id, ...branch.aliases].some((value) =>
          String(value || '').trim().toLowerCase() === selectedBranchFilter.trim().toLowerCase()
        )
      );
      const branchIdentifiers = new Set(
        [selectedBranchFilter, selectedBranch?.id, ...(selectedBranch?.aliases || [])]
          .filter(Boolean)
          .map((value) => String(value).trim().toLowerCase())
      );
      list = list.filter((u) =>
        [u.branchId, u.branchCode, u.uid, u.email]
          .filter(Boolean)
          .some((value) => branchIdentifiers.has(String(value).trim().toLowerCase()))
      );
    }

    if (search) {
      const q = search.toLowerCase();
      list = list.filter(
        (u) =>
          (u.displayName || '').toLowerCase().includes(q) ||
          (u.email || '').toLowerCase().includes(q) ||
          (u.designation || '').toLowerCase().includes(q) ||
          u.uid.toLowerCase().includes(q)
      );
    }

    return list.sort((a, b) => (a.displayName || '').localeCompare(b.displayName || ''));
  }, [
    allUsers,
    teamMembers,
    currentUser,
    search,
    currentUserRole,
    currentUserProfile,
    isAdminController,
    isDeveloperController,
    isBranchController,
    selectedBranchFilter,
    selectedPortalFilter,
    branchFilterOptions,
  ]);

  if (isLoading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-10 w-10 animate-spin text-primary opacity-20" />
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-in fade-in duration-500 text-slate-900">
      <Card className="rounded-[3rem] border-none shadow-xl overflow-hidden bg-white/70 backdrop-blur-sm text-slate-900">
        <CardHeader className="bg-primary/5 pb-8 border-b px-10 pt-10 text-slate-900">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="p-3 bg-primary rounded-[1.25rem] text-white shadow-lg">
                <ShieldCheck className="h-7 w-7" />
              </div>
              <div>
                <CardTitle className="text-2xl font-black uppercase tracking-tight">
                  Portal Access & Security Permissions
                </CardTitle>
                <CardDescription className="font-medium text-slate-600">
                  Portal-specific access control follows the authority chain: Developer → Secretary Education / Assistant Director; Admin → Head Office / Branch / Principal; Branch → Staff / Students.
                </CardDescription>
              </div>
            </div>

            {/* Dedicated Branch Boundary Manager Header Action */}
            {isAdminController && (
              <div className="flex items-center gap-2">
                <Select value={selectedBranchFilter} onValueChange={setSelectedBranchFilter}>
                  <SelectTrigger className="h-10 w-48 rounded-xl font-bold text-xs bg-white shadow-sm border-primary/20">
                    <SelectValue placeholder="Select Branch Hub..." />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl shadow-xl">
                    <SelectItem value="all">All Branches</SelectItem>
                    {branchFilterOptions.map((b) => (
                      <SelectItem key={b.id} value={b.id}>
                        {b.branchName || b.branchId || b.contactEmail || b.id}{b.contactEmail ? ` · ${b.contactEmail}` : ''}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                {selectedBranchFilter !== 'all' && (
                  <BranchBoundariesDialog
                    branchId={selectedBranchFilter}
                    branchName={
                      branchFilterOptions.find((b) => (b.id === selectedBranchFilter || b.aliases.some((alias) => alias.toLowerCase() === selectedBranchFilter.toLowerCase())))?.branchName ||
                      selectedBranchFilter
                    }
                  />
                )}
              </div>
            )}
          </div>

          {isDeveloperController && (
            <div className="mt-6 rounded-3xl border border-violet-200 bg-violet-50/70 p-5 dark:border-violet-800 dark:bg-violet-950/20">
              <div className="flex items-start gap-3">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-violet-700 dark:text-violet-300" />
                <div>
                  <h3 className="text-sm font-black uppercase tracking-wide text-violet-950 dark:text-violet-100">Developer Portal Governance</h3>
                  <p className="mt-1 text-xs leading-relaxed text-violet-900/80 dark:text-violet-200/80">This portal can manage Secretary Education and Assistant Director access only. Admin controls Head Office, Branch and Principal; Branch controls its own Staff and Student portal workflows.</p>
                </div>
              </div>
            </div>
          )}

          {/* Admin Branch Governance Management Panel */}
          {isAdminController && (
            <div className="mt-6 p-6 rounded-3xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-800/60 shadow-sm">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-amber-200/60 dark:border-amber-800/40">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-amber-500 rounded-xl text-white shadow-md">
                    <Building className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-black tracking-tight text-amber-950 dark:text-amber-100 uppercase">
                      Branch Permission Governance & Boundaries
                    </h3>
                    <p className="text-xs text-amber-800/80 dark:text-amber-300 font-medium">
                      Admin defines the maximum permissions each Branch can use or delegate. Developer-level portal control is separate from this operational workflow.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Badge className="bg-amber-500 text-slate-950 font-black text-[10px] uppercase px-2.5 py-1">
                    Strict Admin Boundary Control
                  </Badge>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-4">
                {branchFilterOptions.map((b) => {
                  const bId = b.id;
                  const bName = b.branchName || b.branchId || b.contactEmail || b.id;
                  const bound = branchPermissionBoundaries[bId];
                  const isConfigured = Boolean(bound && Object.keys(bound).length > 0);

                  return (
                    <div
                      key={bId}
                      className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm flex items-center justify-between gap-3 hover:border-amber-500/40 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-black truncate text-slate-900 dark:text-slate-100">{bName}</span>
                          {isConfigured ? (
                            <Badge variant="outline" className="text-[9px] font-bold border-emerald-500 text-emerald-600 dark:text-emerald-400 py-0 px-1.5 h-4 shrink-0">
                              Ceiling Set
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-[9px] font-bold border-amber-500 text-amber-600 dark:text-amber-400 py-0 px-1.5 h-4 shrink-0">
                              Default (Full)
                            </Badge>
                          )}
                        </div>
                        <p className="text-[10px] text-muted-foreground font-mono truncate mt-0.5">
                          Code: {b.branchCode || bId}{b.contactEmail ? ` · ${b.contactEmail}` : ''}
                        </p>
                      </div>

                      <BranchBoundariesDialog
                        branchId={bId}
                        branchName={bName}
                        trigger={
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8 rounded-xl font-black text-[11px] gap-1.5 border-amber-500/40 text-amber-700 hover:bg-amber-50 dark:hover:bg-amber-950/40 shrink-0"
                          >
                            <Lock className="h-3.5 w-3.5 text-amber-600" />
                            <span>Edit Ceiling</span>
                          </Button>
                        }
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </CardHeader>

        <CardContent className="p-10 text-slate-900">
          <div className="mb-8 grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr)_240px]">
            <div className="relative">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
              <Input
                placeholder="Search personnel by name, email, or designation..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-12 h-14 rounded-3xl bg-muted/30 border-none font-bold text-base shadow-inner focus-visible:ring-primary/20 text-slate-900"
              />
            </div>
            <div className="space-y-1">
              <Label className="ml-1 text-[10px] font-black uppercase tracking-widest text-muted-foreground">Filter by Portal</Label>
              <Select value={selectedPortalFilter} onValueChange={setSelectedPortalFilter}>
                <SelectTrigger className="h-14 rounded-2xl bg-white font-bold text-sm shadow-sm border-primary/20">
                  <SelectValue placeholder="Select portal" />
                </SelectTrigger>
                <SelectContent className="rounded-xl shadow-xl">
                  {portalFilterOptions.map((option) => (
                    <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid gap-3">
            {filteredUsers.length === 0 ? (
              <div className="p-12 text-center text-muted-foreground font-bold text-sm bg-muted/10 rounded-3xl">
                No personnel found matching search criteria.
              </div>
            ) : (
              filteredUsers.map((user) => (
                <div key={user.uid} className="border-b last:border-0 p-3 hover:bg-muted/30 rounded-2xl transition-colors flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="h-11 w-11 rounded-xl bg-primary/10 flex items-center justify-center text-primary font-black text-sm shadow-inner shrink-0">
                      {(user.displayName || user.email || '?').charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-black uppercase tracking-tight text-slate-900 dark:text-slate-100">
                          {user.displayName || user.email}
                        </span>
                        {user.designation && (
                          <Badge variant="outline" className="text-[9px] font-bold border-primary/30 text-primary py-0 px-2 h-5">
                            {user.designation}
                          </Badge>
                        )}
                      </div>
                      <p className="text-[10px] text-muted-foreground font-mono truncate">
                        {user.email} • ID: {user.employeeId || user.uid}
                      </p>
                    </div>
                  </div>

                  <Link href={`/dashboard/user-management/permissions/${user.uid}`}>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-9 px-4 rounded-xl font-black text-xs uppercase tracking-wider border-primary/40 text-primary hover:bg-primary/10 gap-1.5 shadow-sm"
                    >
                      <ShieldCheck className="h-4 w-4" />
                      <span>Manage Permissions</span>
                      <ChevronRight className="h-3.5 w-3.5 ml-1 opacity-70" />
                    </Button>
                  </Link>
                </div>
              ))
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
