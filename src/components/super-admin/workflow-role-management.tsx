'use client';

import * as React from 'react';
import { useState, useMemo, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { useFirestore } from '@/firebase/provider';
import { useData } from '@/context/data-context';
import {
  CANONICAL_ROLES,
  WORKFLOW_ACTIONS,
  APPROVAL_PATHS,
  WORKFLOW_STAGES,
  APP_FUNCTIONS_CATALOG,
  AppCanonicalRole,
  WorkflowActionId,
  ApprovalPathType,
  WorkflowStageId,
  FunctionWorkflowRule,
  WorkflowRoleMatrix,
  WorkflowAuditEntry,
  getDefaultRuleForFunction,
  getDefaultWorkflowRoleMatrix,
  getLocalWorkflowRoleMatrix,
  saveLocalWorkflowRoleMatrix,
  fetchRemoteWorkflowRoleMatrix,
  persistWorkflowRoleMatrix,
  getLocalWorkflowAuditLogs,
  recordWorkflowAuditEntry,
  resolveApprovalFlags,
} from '@/lib/workflow-role-matrix';
import {
  ShieldCheck,
  Users,
  CheckCircle2,
  XCircle,
  RotateCcw,
  Save,
  Search,
  Filter,
  CheckSquare,
  Square,
  ArrowRight,
  GitBranch,
  Layers,
  Sparkles,
  RefreshCw,
  AlertTriangle,
  History,
  FileSpreadsheet,
  Printer,
  FileCheck2,
  Lock,
  ArrowUpRight,
  ChevronRight,
  ChevronDown,
  Building2,
  DollarSign,
  Briefcase,
  HelpCircle,
  Database,
  Sliders,
  Send,
  Workflow,
} from 'lucide-react';

export function WorkflowRoleManagement() {
  const { toast } = useToast();
  const db = useFirestore();
  const { currentUserProfile, allUsers, isSuperAdmin, executeSecureAction } = useData();

  const [matrix, setMatrix] = useState<WorkflowRoleMatrix>(getDefaultWorkflowRoleMatrix());
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  // Function selection state: 'all' or specific set of IDs
  const [selectedFunctionIds, setSelectedFunctionIds] = useState<string[]>(['student_management']);
  const [isAllSelected, setIsAllSelected] = useState<boolean>(false);

  // Filters
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Active sub-tab: 'matrix' | 'approval_path' | 'stages' | 'pipeline_flow' | 'audit_trail'
  const [activeSubTab, setActiveSubTab] = useState<string>('matrix');

  // Audit Log State
  const [auditLogs, setAuditLogs] = useState<WorkflowAuditEntry[]>([]);
  const [auditFilterFunction, setAuditFilterFunction] = useState<string>('all');
  const [auditSearch, setAuditSearch] = useState<string>('');

  // Load existing matrix on mount
  useEffect(() => {
    // Guard against setState after unmount (React 19 strict-mode double-effect).
    let cancelled = false;
    async function loadData() {
      setIsLoading(true);
      try {
        const remote = await fetchRemoteWorkflowRoleMatrix(db);
        if (!cancelled) setMatrix(remote);
      } catch (err) {
        console.warn('Could not load remote matrix:', err);
        if (!cancelled) setMatrix(getLocalWorkflowRoleMatrix());
      } finally {
        if (!cancelled) setIsLoading(false);
      }
      if (!cancelled) setAuditLogs(getLocalWorkflowAuditLogs());
    }
    loadData();
    return () => { cancelled = true; };
  }, [db]);

  // Filtered function list — lowercases search once (was 3× toLowerCase per function per keystroke).
  const filteredFunctions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return APP_FUNCTIONS_CATALOG.filter((f) => {
      if (categoryFilter !== 'all' && f.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        f.name.toLowerCase().includes(q) ||
        f.punjabiName.toLowerCase().includes(q) ||
        f.id.toLowerCase().includes(q)
      );
    });
  }, [categoryFilter, searchQuery]);

  // Effective functions currently selected for editing
  const effectiveTargetFunctionIds = useMemo(() => {
    if (isAllSelected) {
      return APP_FUNCTIONS_CATALOG.map((f) => f.id);
    }
    return selectedFunctionIds;
  }, [isAllSelected, selectedFunctionIds]);

  // Handle toggling select-all
  const handleToggleSelectAll = (checked: boolean) => {
    setIsAllSelected(checked);
    if (checked) {
      setSelectedFunctionIds(APP_FUNCTIONS_CATALOG.map((f) => f.id));
    } else {
      setSelectedFunctionIds([APP_FUNCTIONS_CATALOG[0].id]);
    }
  };

  // Toggle single function selection
  const handleToggleFunctionSelection = (funcId: string) => {
    if (isAllSelected) {
      setIsAllSelected(false);
      setSelectedFunctionIds([funcId]);
      return;
    }

    if (selectedFunctionIds.includes(funcId)) {
      if (selectedFunctionIds.length > 1) {
        setSelectedFunctionIds(selectedFunctionIds.filter((id) => id !== funcId));
      } else {
        toast({ title: 'At least one function must remain selected' });
      }
    } else {
      const next = [...selectedFunctionIds, funcId];
      setSelectedFunctionIds(next);
      if (next.length === APP_FUNCTIONS_CATALOG.length) {
        setIsAllSelected(true);
      }
    }
  };

  // Select all functions in current category filter
  const handleSelectCurrentCategory = () => {
    const ids = filteredFunctions.map((f) => f.id);
    setSelectedFunctionIds(ids);
    setIsAllSelected(ids.length === APP_FUNCTIONS_CATALOG.length);
    toast({
      title: 'Batch Selected',
      description: `Selected ${ids.length} functions in category "${categoryFilter}".`,
    });
  };

  // Reference rule for inspection (based on first selected function)
  const primarySelectedFunctionId = effectiveTargetFunctionIds[0] || 'student_management';
  const activeRule = useMemo(() => {
    return matrix.rules[primarySelectedFunctionId] || getDefaultRuleForFunction(primarySelectedFunctionId);
  }, [matrix, primarySelectedFunctionId]);

  // Check if a role is permitted for an action across selected functions
  const isRolePermitted = (actionId: WorkflowActionId, roleId: AppCanonicalRole): boolean => {
    if (effectiveTargetFunctionIds.length === 0) return false;
    // Check if enabled on the active rule
    const rule = matrix.rules[primarySelectedFunctionId];
    return rule?.permissions?.[actionId]?.includes(roleId) ?? false;
  };

  // Toggle permission for a role and action across ALL selected functions
  // OPTIMIZED: single timestamp + single actor lookup, functional setState (no stale matrix),
  // guard: `approve` keeps ≥1 approver; `finalize`/`reopen` stay Super-Admin-gated.
  const handleToggleActionRole = (actionId: WorkflowActionId, roleId: AppCanonicalRole) => {
    const now = new Date().toISOString();
    const actor = currentUserProfile?.email || 'super-admin';
    setMatrix((prev) => {
      const updatedRules = { ...prev.rules };

      effectiveTargetFunctionIds.forEach((funcId) => {
        const rule = updatedRules[funcId] || getDefaultRuleForFunction(funcId);
        const currentRoles = rule.permissions[actionId] || [];
        const isPresent = currentRoles.includes(roleId);

        let nextRoles: AppCanonicalRole[];
        if (isPresent) {
          nextRoles = currentRoles.filter((r) => r !== roleId);
          // Guard: `approve` must keep ≥1 approver; `finalize`/`reopen` stay Super-Admin gated.
          if (actionId === 'approve' && nextRoles.length === 0) return;
          if ((actionId === 'finalize' || actionId === 'reopen') && !nextRoles.includes('super-admin')) return;
        } else {
          nextRoles = [...currentRoles, roleId];
        }

        updatedRules[funcId] = {
          ...rule,
          permissions: {
            ...rule.permissions,
            [actionId]: nextRoles,
          },
          updatedAt: now,
          updatedBy: actor,
        };
      });

      return {
        ...prev,
        rules: updatedRules,
      };
    });
    setHasUnsavedChanges(true);
  };

  // Batch permission shortcuts — single timestamp, cached resets (avoids 28× rebuild on 'reset').
  const handleBatchSetPermissions = (preset: 'all' | 'admin_only' | 'reset') => {
    const now = new Date().toISOString();
    const actor = currentUserProfile?.email || 'super-admin';
    const resetCache = new Map<string, FunctionWorkflowRule['permissions']>();
    setMatrix((prev) => {
      const updatedRules = { ...prev.rules };

      effectiveTargetFunctionIds.forEach((funcId) => {
        const rule = updatedRules[funcId] || getDefaultRuleForFunction(funcId);
        const nextPermissions = { ...rule.permissions };

        WORKFLOW_ACTIONS.forEach((act) => {
          if (preset === 'all') {
            nextPermissions[act.id] = ['super-admin', 'admin', 'branch', 'staff'];
          } else if (preset === 'admin_only') {
            nextPermissions[act.id] = ['super-admin', 'admin'];
          } else if (preset === 'reset') {
            let cached = resetCache.get(funcId);
            if (!cached) {
              cached = getDefaultRuleForFunction(funcId).permissions;
              resetCache.set(funcId, cached);
            }
            nextPermissions[act.id] = cached[act.id];
          }
        });

        updatedRules[funcId] = {
          ...rule,
          permissions: nextPermissions,
          updatedAt: now,
          updatedBy: actor,
        };
      });

      return {
        ...prev,
        rules: updatedRules,
      };
    });
    setHasUnsavedChanges(true);
    toast({
      title: 'Batch Permissions Applied',
      description: `Updated permissions for ${effectiveTargetFunctionIds.length} function(s). Remember to save changes.`,
    });
  };

  // Set approval path for all selected functions — single flag resolve + timestamp.
  const handleSetApprovalPath = (pathId: ApprovalPathType) => {
    const flags = resolveApprovalFlags(pathId);
    const now = new Date().toISOString();
    const actor = currentUserProfile?.email || 'super-admin';
    setMatrix((prev) => {
      const updatedRules = { ...prev.rules };

      effectiveTargetFunctionIds.forEach((funcId) => {
        const rule = updatedRules[funcId] || getDefaultRuleForFunction(funcId);
        updatedRules[funcId] = {
          ...rule,
          approvalPath: pathId,
          requireAdminApproval: flags.requireAdminApproval,
          requireSuperAdminFinalization: flags.requireSuperAdminFinalization,
          updatedAt: now,
          updatedBy: actor,
        };
      });

      return {
        ...prev,
        rules: updatedRules,
      };
    });
    setHasUnsavedChanges(true);
    toast({
      title: 'Approval Path Configured',
      description: `Applied "${APPROVAL_PATHS.find((p) => p.id === pathId)?.label}" to ${effectiveTargetFunctionIds.length} function(s).`,
    });
  };

  // Toggle stage for selected functions — single timestamp.
  const handleToggleStage = (stageId: WorkflowStageId) => {
    const now = new Date().toISOString();
    const actor = currentUserProfile?.email || 'super-admin';
    setMatrix((prev) => {
      const updatedRules = { ...prev.rules };

      effectiveTargetFunctionIds.forEach((funcId) => {
        const rule = updatedRules[funcId] || getDefaultRuleForFunction(funcId);
        const currentStages = rule.enabledStages || [];
        const isPresent = currentStages.includes(stageId);

        let nextStages: WorkflowStageId[];
        if (isPresent) {
          if (currentStages.length <= 2) return; // Keep at least 2 stages
          nextStages = currentStages.filter((s) => s !== stageId);
        } else {
          nextStages = [...currentStages, stageId];
        }

        updatedRules[funcId] = {
          ...rule,
          enabledStages: nextStages,
          updatedAt: now,
          updatedBy: actor,
        };
      });

      return {
        ...prev,
        rules: updatedRules,
      };
    });
    setHasUnsavedChanges(true);
  };

  // Toggle auto propagate to connected modules — single timestamp.
  const handleToggleAutoPropagate = (val: boolean) => {
    const now = new Date().toISOString();
    const actor = currentUserProfile?.email || 'super-admin';
    setMatrix((prev) => {
      const updatedRules = { ...prev.rules };

      effectiveTargetFunctionIds.forEach((funcId) => {
        const rule = updatedRules[funcId] || getDefaultRuleForFunction(funcId);
        updatedRules[funcId] = {
          ...rule,
          autoPropagateToConnectedModules: val,
          updatedAt: now,
          updatedBy: actor,
        };
      });

      return {
        ...prev,
        rules: updatedRules,
      };
    });
    setHasUnsavedChanges(true);
  };

  // Save changes to Firestore & local storage — debounced via isSaving + matrixRef (no stale closure),
  // routes through 2FA gate.
  const matrixRef = React.useRef(matrix);
  matrixRef.current = matrix;
  const handleSaveMatrix = async () => {
    if (isSaving) return; // debounce concurrent clicks
    setIsSaving(true);
    try {
      await executeSecureAction(
        'superAdminPolicyChange',
        {
          title: 'Enforce Central Workflow Matrix',
          description: `Apply workflow permissions & approval paths across ${effectiveTargetFunctionIds.length} institutional function(s).`,
        },
        async () => {
          const saved = await persistWorkflowRoleMatrix(db, matrixRef.current, currentUserProfile);

          // Record audit entry
          recordWorkflowAuditEntry({
            userId: currentUserProfile?.uid || 'super-admin',
            userEmail: currentUserProfile?.email || 'admin@sgpcledger.org',
            userName: currentUserProfile?.displayName || 'Super Administrator',
            userRole: 'super-admin',
            functionId: isAllSelected ? 'all' : selectedFunctionIds.join(','),
            functionName: isAllSelected ? 'All App Functions' : `${selectedFunctionIds.length} Selected Functions`,
            recordId: 'workflow_role_matrix',
            recordTitle: 'Central Workflow & Role Governance Update',
            action: 'bulk_update',
            newStatus: 'Active',
            changesMade: `Configured workflow permissions and approval paths for ${effectiveTargetFunctionIds.length} functions.`,
          });

          setMatrix(saved);
          setAuditLogs(getLocalWorkflowAuditLogs());
          setHasUnsavedChanges(false);

          toast({
            title: 'Workflow Governance Saved 🛡️',
            description: `Successfully applied centralized workflow and role matrix across ${effectiveTargetFunctionIds.length} institutional functions.`,
          });
        }
      );
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Save Failed',
        description: (err instanceof Error ? err.message : String(err)) || 'Error occurred while saving workflow matrix.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  // Stats for 4 canonical roles — OPTIMIZED: single pass over users (was 4× filter).
  const canonicalRoleCounts = useMemo(() => {
    let superAdmin = 0;
    let admin = 0;
    let branch = 0;
    let staff = 0;
    for (const u of allUsers || []) {
      const email = (u.email || '').toLowerCase().trim();
      const role = u.role;
      const isSuperAdminUser =
        email === 'prabhjotsinghmsuic@gmail.com' ||
        email === 'prabhjotsinghmusis@gmail.com' ||
        email === 'prabhjotsinghmusic@gmail.com' ||
        email === 'prabhjotsinghmusic2@gmail.com' ||
        role === 'superadmin' ||
        role === 'super-admin';

      if (isSuperAdminUser) {
        superAdmin++;
      } else if (role === 'admin' || email === 'iadesgpc@gmail.com') {
        admin++;
      } else if (role === 'branch' || email === 'babaajapalsingh@gmail.com' || email === 'babaajapalsingh@gamil.com') {
        branch++;
      } else if (role === 'user' || (role as string) === 'staff') {
        staff++;
      }
    }

    return {
      superAdmin: superAdmin || 1,
      admin: admin || 1,
      branch: branch || 1,
      staff,
    };
  }, [allUsers]);

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* TOP HEADER */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white p-6 md:p-8 rounded-[2.5rem] shadow-2xl relative overflow-hidden border border-indigo-800/40">
        <div className="absolute top-0 right-0 w-96 h-96 bg-purple-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 space-y-2">
          <div className="flex items-center gap-2">
            <Badge className="bg-purple-600/30 text-purple-300 border border-purple-400/40 text-[10px] font-black uppercase tracking-widest px-3 py-1">
              Super Admin Settings Plane
            </Badge>
            <Badge className="bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 text-[10px] font-black uppercase tracking-wider">
              Single Source of Truth
            </Badge>
          </div>
          <h1 className="text-2xl md:text-4xl font-black uppercase tracking-tight flex items-center gap-3">
            <Workflow className="h-8 w-8 text-purple-400" />
            Workflow & Role Management
          </h1>
          <p className="text-slate-300 text-xs md:text-sm font-medium max-w-2xl leading-relaxed">
            Configure permissions, approval sequences, and automatic data flow across the entire institutional ERP. Control individual functions or bulk-configure <strong>ALL FUNCTIONS</strong> at once.
          </p>
        </div>

        <div className="relative z-10 flex flex-wrap items-center gap-3">
          <Button
            onClick={handleSaveMatrix}
            disabled={isSaving}
            className={`h-12 px-6 rounded-2xl font-black text-xs flex items-center gap-2 shadow-xl transition-all ${
              hasUnsavedChanges
                ? 'bg-amber-500 hover:bg-amber-600 text-slate-950 ring-4 ring-amber-400/30 animate-pulse'
                : 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white'
            }`}
          >
            <Save className="h-4 w-4" />
            <span>{isSaving ? 'Applying Matrix...' : hasUnsavedChanges ? 'Save & Enforce Matrix *' : 'Enforce Changes'}</span>
          </Button>

          <Button
            variant="outline"
            onClick={() => handleBatchSetPermissions('reset')}
            className="h-12 px-4 rounded-2xl border-white/20 bg-white/10 hover:bg-white/20 text-white font-bold text-xs flex items-center gap-2"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Reset Defaults</span>
          </Button>
        </div>
      </div>

      {/* 4 CANONICAL ROLES HIERARCHY BAR */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {CANONICAL_ROLES.map((r) => {
          let count = 0;
          let emailLabel = '';
          if (r.id === 'super-admin') {
            count = canonicalRoleCounts.superAdmin;
            emailLabel = 'prabhjotsinghmusis@gmail.com';
          } else if (r.id === 'admin') {
            count = canonicalRoleCounts.admin;
            emailLabel = 'iadesgpc@gmail.com';
          } else if (r.id === 'branch') {
            count = canonicalRoleCounts.branch;
            emailLabel = 'babaajapalsingh@gmail.com';
          } else if (r.id === 'staff') {
            count = canonicalRoleCounts.staff;
            emailLabel = 'Assigned to Branch';
          }

          return (
            <Card key={r.id} className="rounded-3xl border shadow-sm p-4 hover:shadow-md transition-all">
              <div className="flex items-center justify-between">
                <Badge className={`${r.badgeColor} text-[10px] font-black uppercase px-2.5 py-0.5`}>
                  {r.label}
                </Badge>
                <span className="text-xl font-black text-slate-800 dark:text-slate-200">{count} Active</span>
              </div>
              <div className="mt-2.5">
                <div className="text-xs font-bold text-slate-900 dark:text-slate-100">{r.punjabi}</div>
                <div className="text-[11px] font-mono text-muted-foreground truncate mt-0.5" title={emailLabel}>
                  {emailLabel}
                </div>
                <p className="text-[10px] text-muted-foreground font-medium mt-1 leading-snug">
                  {r.description}
                </p>
              </div>
            </Card>
          );
        })}
      </div>

      {/* MAIN TWO-COLUMN WORKSPACE: LEFT (FUNCTION SELECTOR) & RIGHT (WORKFLOW CONFIG) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* LEFT COLUMN: FUNCTION SELECTION & BULK CONTROLS (4 COLS) */}
        <div className="lg:col-span-4 space-y-4">
          <Card className="rounded-[2rem] border shadow-md overflow-hidden text-slate-900 dark:text-slate-100">
            <CardHeader className="bg-slate-50 dark:bg-slate-900/60 border-b p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sliders className="h-4 w-4 text-purple-600" />
                  <CardTitle className="text-base font-black uppercase tracking-tight">
                    Function Selection
                  </CardTitle>
                </div>
                <Badge className="bg-purple-100 dark:bg-purple-950 text-purple-800 dark:text-purple-300 text-[10px] font-bold">
                  {APP_FUNCTIONS_CATALOG.length} Functions
                </Badge>
              </div>

              {/* BULK SELECT ALL SWITCH */}
              <div
                onClick={() => handleToggleSelectAll(!isAllSelected)}
                className={`p-3 rounded-2xl border transition-all cursor-pointer flex items-center justify-between ${
                  isAllSelected
                    ? 'bg-purple-50 dark:bg-purple-950/40 border-purple-300 dark:border-purple-800 shadow-sm'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <div
                    className={`h-5 w-5 rounded-md flex items-center justify-center border ${
                      isAllSelected
                        ? 'bg-purple-600 border-purple-600 text-white'
                        : 'border-slate-400 bg-white'
                    }`}
                  >
                    {isAllSelected && <CheckCircle2 className="h-4 w-4" />}
                  </div>
                  <div>
                    <div className="text-xs font-black uppercase text-slate-900 dark:text-slate-100">
                      Select All Functions
                    </div>
                    <div className="text-[10px] text-muted-foreground font-medium">
                      Apply workflow rules globally in bulk
                    </div>
                  </div>
                </div>
                <Badge
                  className={`text-[9px] font-black uppercase ${
                    isAllSelected ? 'bg-purple-600 text-white' : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {isAllSelected ? 'Global Mode' : 'Bulk Off'}
                </Badge>
              </div>

              {/* SEARCH & CATEGORY FILTER */}
              <div className="space-y-2">
                <div className="relative">
                  <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search functions (e.g. Fees, Salary)..."
                    className="h-9 pl-8 rounded-xl text-xs bg-white dark:bg-slate-900 font-medium"
                  />
                </div>

                <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                  <SelectTrigger className="h-8 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 border">
                    <SelectValue placeholder="All Categories" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl text-xs">
                    <SelectItem value="all" className="font-bold">All Categories</SelectItem>
                    <SelectItem value="Academics & Students">Academics & Students</SelectItem>
                    <SelectItem value="Finance & Accounts">Finance & Accounts</SelectItem>
                    <SelectItem value="Salary & Staff">Salary & Staff</SelectItem>
                    <SelectItem value="Procurement & Assets">Procurement & Assets</SelectItem>
                    <SelectItem value="Operations & Administration">Operations & Administration</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardHeader>

            <CardContent className="p-3 max-h-[540px] overflow-y-auto space-y-1.5">
              {filteredFunctions.map((func) => {
                const isSelected = isAllSelected || selectedFunctionIds.includes(func.id);
                const rule = matrix.rules[func.id];
                const pathObj = APPROVAL_PATHS.find((p) => p.id === rule?.approvalPath);

                return (
                  <div
                    key={func.id}
                    onClick={() => handleToggleFunctionSelection(func.id)}
                    className={`p-3 rounded-2xl border transition-all cursor-pointer flex items-center justify-between text-left ${
                      isSelected
                        ? 'bg-purple-50/70 dark:bg-purple-950/30 border-purple-400 dark:border-purple-700 shadow-sm'
                        : 'bg-white dark:bg-slate-900/40 border-slate-200/80 dark:border-slate-800 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`h-4 w-4 rounded shrink-0 flex items-center justify-center border ${
                          isSelected
                            ? 'bg-purple-600 border-purple-600 text-white'
                            : 'border-slate-400 bg-white'
                        }`}
                      >
                        {isSelected && <CheckCircle2 className="h-3 w-3" />}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-black truncate text-slate-900 dark:text-slate-100">
                          {func.name}
                        </div>
                        <div className="text-[10px] text-muted-foreground font-semibold truncate">
                          {func.punjabiName}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col items-end shrink-0 ml-2">
                      <Badge variant="outline" className="text-[9px] font-bold py-0 h-4 border-slate-300">
                        {func.category.split(' ')[0]}
                      </Badge>
                      {pathObj && (
                        <span className="text-[9px] font-bold text-purple-700 dark:text-purple-300 mt-0.5">
                          {pathObj.sequence.length} Steps
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </CardContent>

            <CardFooter className="bg-slate-50 dark:bg-slate-900/60 border-t p-3 flex items-center justify-between text-[11px] font-bold">
              <span className="text-muted-foreground">
                Selected: <strong className="text-purple-600">{effectiveTargetFunctionIds.length}</strong> of {APP_FUNCTIONS_CATALOG.length}
              </span>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleSelectCurrentCategory}
                className="h-7 text-[10px] font-black text-purple-700 hover:text-purple-800 hover:bg-purple-100/50"
              >
                Select Filtered ({filteredFunctions.length})
              </Button>
            </CardFooter>
          </Card>
        </div>

        {/* RIGHT COLUMN: WORKFLOW CONFIGURATION DESK (8 COLS) */}
        <div className="lg:col-span-8 space-y-6">
          {/* SELECTION STATUS BANNER */}
          <div className="bg-purple-50 dark:bg-purple-950/40 border border-purple-300 dark:border-purple-800 rounded-3xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-2xl bg-purple-600 text-white flex items-center justify-center font-black text-sm shadow-md shrink-0">
                ⚙️
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm md:text-base font-black text-slate-900 dark:text-slate-100">
                    {isAllSelected
                      ? 'ALL APP FUNCTIONS SELECTED (Global Enforcement Mode)'
                      : effectiveTargetFunctionIds.length === 1
                      ? `${APP_FUNCTIONS_CATALOG.find((f) => f.id === primarySelectedFunctionId)?.name} (${APP_FUNCTIONS_CATALOG.find((f) => f.id === primarySelectedFunctionId)?.punjabiName})`
                      : `${effectiveTargetFunctionIds.length} Functions Selected for Bulk Configuration`}
                  </h3>
                  <Badge className="bg-purple-600 text-white text-[9px] font-black uppercase">
                    {isAllSelected ? 'Global Matrix' : `${effectiveTargetFunctionIds.length} Active`}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground font-medium mt-0.5">
                  Changes made here will simultaneously apply to all {effectiveTargetFunctionIds.length} selected function(s).
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 self-end sm:self-center shrink-0">
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleBatchSetPermissions('all')}
                className="h-8 text-[10px] font-black rounded-xl border-purple-300 hover:bg-purple-100/50 text-purple-900"
              >
                All Roles Full
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleBatchSetPermissions('admin_only')}
                className="h-8 text-[10px] font-black rounded-xl border-slate-300 text-slate-700"
              >
                Admins Only
              </Button>
            </div>
          </div>

          {/* SUB-TABS NAVIGATION */}
          <Tabs value={activeSubTab} onValueChange={setActiveSubTab} className="space-y-6">
            <TabsList className="bg-slate-100 dark:bg-slate-900 p-1.5 rounded-2xl border flex flex-wrap gap-1 h-auto">
              <TabsTrigger value="matrix" className="rounded-xl text-xs font-black py-2 px-3 flex items-center gap-1.5">
                <CheckSquare className="h-3.5 w-3.5" />
                <span>Workflow Actions Matrix</span>
              </TabsTrigger>
              <TabsTrigger value="approval_path" className="rounded-xl text-xs font-black py-2 px-3 flex items-center gap-1.5">
                <GitBranch className="h-3.5 w-3.5" />
                <span>Approval Sequence</span>
              </TabsTrigger>
              <TabsTrigger value="stages" className="rounded-xl text-xs font-black py-2 px-3 flex items-center gap-1.5">
                <Layers className="h-3.5 w-3.5" />
                <span>Status System Stages</span>
              </TabsTrigger>
              <TabsTrigger value="pipeline_flow" className="rounded-xl text-xs font-black py-2 px-3 flex items-center gap-1.5">
                <Workflow className="h-3.5 w-3.5" />
                <span>Connected Pipeline Flow</span>
              </TabsTrigger>
              <TabsTrigger value="audit_trail" className="rounded-xl text-xs font-black py-2 px-3 flex items-center gap-1.5">
                <History className="h-3.5 w-3.5" />
                <span>Audit Trail History</span>
              </TabsTrigger>
            </TabsList>

            {/* TAB 1: WORKFLOW ACTIONS MATRIX */}
            <TabsContent value="matrix" className="space-y-4">
              <Card className="rounded-[2rem] border shadow-md p-6">
                <div className="border-b pb-4 mb-4 flex items-center justify-between">
                  <div>
                    <h3 className="text-base font-black uppercase text-slate-900 dark:text-slate-100">
                      Who Can Do What
                    </h3>
                    <p className="text-xs text-muted-foreground font-medium">
                      Configure granular action clearance across the 4 canonical roles for all {effectiveTargetFunctionIds.length} selected function(s).
                    </p>
                  </div>
                  <Badge variant="outline" className="border-purple-300 text-purple-700 bg-purple-50 text-[10px] font-bold">
                    Super Admin bypasses all checks
                  </Badge>
                </div>

                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/40">
                        <TableHead className="font-black text-xs uppercase text-slate-900 w-[220px]">
                          Workflow Action
                        </TableHead>
                        {CANONICAL_ROLES.map((r) => (
                          <TableHead key={r.id} className="text-center font-black text-xs uppercase text-slate-900">
                            {r.label}
                          </TableHead>
                        ))}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {WORKFLOW_ACTIONS.map((act) => (
                        <TableRow key={act.id} className="hover:bg-purple-50/20">
                          <TableCell className="py-3">
                            <div className="font-bold text-xs text-slate-900 dark:text-slate-100">
                              {act.label}
                            </div>
                            <div className="text-[10px] text-muted-foreground leading-tight">
                              {act.description}
                            </div>
                          </TableCell>

                          {CANONICAL_ROLES.map((role) => {
                            const isAllowed = isRolePermitted(act.id, role.id);
                            return (
                              <TableCell key={role.id} className="text-center py-3">
                                <Button
                                  type="button"
                                  variant={isAllowed ? 'default' : 'outline'}
                                  size="sm"
                                  onClick={() => handleToggleActionRole(act.id, role.id)}
                                  className={`h-8 px-3 rounded-xl font-black text-[11px] transition-all ${
                                    isAllowed
                                      ? `${role.badgeColor} shadow-sm`
                                      : 'border-slate-300 text-slate-400 hover:text-slate-700 hover:border-slate-400 bg-white'
                                  }`}
                                >
                                  {isAllowed ? 'Allowed ✓' : 'Blocked'}
                                </Button>
                              </TableCell>
                            );
                          })}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </Card>
            </TabsContent>

            {/* TAB 2: APPROVAL WORKFLOW SEQUENCE */}
            <TabsContent value="approval_path" className="space-y-4">
              <Card className="rounded-[2rem] border shadow-md p-6 space-y-6">
                <div>
                  <h3 className="text-base font-black uppercase text-slate-900 dark:text-slate-100">
                    Approval Sequence & Ownership
                  </h3>
                  <p className="text-xs text-muted-foreground font-medium">
                    Select the approval path to be followed before records are sanctioned and posted to accounts.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {APPROVAL_PATHS.map((path) => {
                    const isSelected = activeRule.approvalPath === path.id;

                    return (
                      <div
                        key={path.id}
                        onClick={() => handleSetApprovalPath(path.id)}
                        className={`p-4 rounded-3xl border-2 transition-all cursor-pointer flex flex-col justify-between space-y-3 ${
                          isSelected
                            ? 'border-purple-600 bg-purple-50/50 dark:bg-purple-950/40 shadow-md ring-2 ring-purple-400/20'
                            : 'border-slate-200 hover:border-purple-300 bg-white dark:bg-slate-900'
                        }`}
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-black text-slate-900 dark:text-slate-100">
                              {path.label}
                            </span>
                            {path.isHighControl && (
                              <Badge className="bg-rose-600 text-white text-[9px] font-black uppercase">
                                High Control
                              </Badge>
                            )}
                          </div>
                          <div className="text-[11px] font-bold text-purple-700 dark:text-purple-300">
                            {path.punjabi}
                          </div>
                          <p className="text-[11px] text-muted-foreground leading-relaxed">
                            {path.description}
                          </p>
                        </div>

                        {/* Sequence Breadcrumb */}
                        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t">
                          {path.sequence.map((step, idx) => (
                            <React.Fragment key={idx}>
                              <Badge
                                variant={idx === path.sequence.length - 1 ? 'default' : 'secondary'}
                                className={`text-[10px] font-black ${
                                  idx === path.sequence.length - 1
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-slate-200 text-slate-800'
                                }`}
                              >
                                {step}
                              </Badge>
                              {idx < path.sequence.length - 1 && (
                                <ArrowRight className="h-3 w-3 text-muted-foreground" />
                              )}
                            </React.Fragment>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* APPROVAL OWNERSHIP GUIDELINES */}
                <div className="bg-slate-50 dark:bg-slate-900/60 rounded-2xl p-4 border space-y-3 text-xs">
                  <h4 className="font-black text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-emerald-600" />
                    Approval Ownership Rules Enforced by System
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-muted-foreground leading-relaxed">
                    <div>
                      <strong className="text-slate-900 dark:text-slate-100">Staff:</strong> Staff works only within their assigned Branch; submitted work directly feeds into Branch Review.
                    </div>
                    <div>
                      <strong className="text-slate-900 dark:text-slate-100">Branch:</strong> Branch manages local Staff and reviews their submissions before escalating to Admin.
                    </div>
                    <div>
                      <strong className="text-slate-900 dark:text-slate-100">Admin:</strong> Admin manages branch-level data and approves outlays according to configured workflow.
                    </div>
                    <div>
                      <strong className="text-slate-900 dark:text-slate-100">Super Admin:</strong> Full visibility, global rule governance, final approval where required, and non-erasable audit inspection.
                    </div>
                  </div>
                </div>
              </Card>
            </TabsContent>

            {/* TAB 3: STATUS SYSTEM STAGES */}
            <TabsContent value="stages" className="space-y-4">
              <Card className="rounded-[2rem] border shadow-md p-6 space-y-6">
                <div>
                  <h3 className="text-base font-black uppercase text-slate-900 dark:text-slate-100">
                    Status Pipeline Lifecycle
                  </h3>
                  <p className="text-xs text-muted-foreground font-medium">
                    Every workflow-enabled record follows an audited lifecycle. Enable or disable stages for the selected function(s).
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                  {WORKFLOW_STAGES.map((stg) => {
                    const isEnabled = activeRule.enabledStages?.includes(stg.id);

                    return (
                      <div
                        key={stg.id}
                        onClick={() => handleToggleStage(stg.id)}
                        className={`p-4 rounded-2xl border-2 transition-all cursor-pointer flex flex-col justify-between ${
                          isEnabled
                            ? 'border-purple-500 bg-purple-50/40 dark:bg-purple-950/20'
                            : 'border-slate-200 bg-slate-50/50 opacity-60'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <Badge className={`${stg.color} text-[10px] font-black uppercase px-2 py-0.5`}>
                            {stg.label}
                          </Badge>
                          <Switch checked={isEnabled} />
                        </div>
                        <div className="text-[10px] text-muted-foreground font-bold mt-3">
                          {isEnabled ? 'Stage Active in Pipeline' : 'Stage Bypassed'}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* REJECTION & CORRECTION FLOW NOTICE */}
                <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 rounded-2xl p-4 text-xs space-y-2">
                  <div className="font-black text-amber-900 dark:text-amber-200 flex items-center gap-2">
                    <RotateCcw className="h-4 w-4 text-amber-600" />
                    Strict Rejection & Correction Guarantee
                  </div>
                  <p className="text-amber-800 dark:text-amber-300 leading-relaxed font-medium">
                    If any reviewer rejects or returns a record: <strong>Rejected → Stated Reason → Returned to Creator → Edit → Resubmit</strong>. The original record remains traceable, and no user can silently overwrite an approved transaction.
                  </p>
                </div>
              </Card>
            </TabsContent>

            {/* TAB 4: CONNECTED WORKFLOW PIPELINE VISUALIZER */}
            <TabsContent value="pipeline_flow" className="space-y-4">
              <Card className="rounded-[2rem] border shadow-md p-6 space-y-6">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-base font-black uppercase text-slate-900 dark:text-slate-100">
                      Automatic Connected Workflow Engine
                    </h3>
                    <p className="text-xs text-muted-foreground font-medium">
                      Core Rule: <strong>Enter once, seamlessly flow everywhere.</strong>
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Label className="text-xs font-bold">Auto-Carry Data:</Label>
                    <Switch
                      checked={activeRule.autoPropagateToConnectedModules !== false}
                      onCheckedChange={handleToggleAutoPropagate}
                    />
                  </div>
                </div>

                {/* THREE INTEGRATED CORE EXAMPLES */}
                <div className="space-y-4">
                  {/* EXAMPLE 1: PURCHASE */}
                  <div className="p-4 rounded-2xl border bg-slate-50 dark:bg-slate-900/40 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="text-xs font-black uppercase text-slate-900 dark:text-slate-100 flex items-center gap-2">
                        <Briefcase className="h-4 w-4 text-blue-600" />
                        Example 1 — Purchase Outlay Flow
                      </div>
                      <Badge className="bg-blue-100 text-blue-800 text-[9px] font-bold">Zero Re-Entry</Badge>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold pt-1">
                      <span className="bg-white dark:bg-slate-800 px-2 py-1 rounded-lg border">Purchase Created</span>
                      <ArrowRight className="h-3 w-3 text-muted-foreground" />
                      <span className="bg-white dark:bg-slate-800 px-2 py-1 rounded-lg border">Purchase Order (PO)</span>
                      <ArrowRight className="h-3 w-3 text-muted-foreground" />
                      <span className="bg-white dark:bg-slate-800 px-2 py-1 rounded-lg border">Approval</span>
                      <ArrowRight className="h-3 w-3 text-muted-foreground" />
                      <span className="bg-white dark:bg-slate-800 px-2 py-1 rounded-lg border text-blue-700">Expense</span>
                      <ArrowRight className="h-3 w-3 text-muted-foreground" />
                      <span className="bg-white dark:bg-slate-800 px-2 py-1 rounded-lg border text-amber-700">Budget Actual</span>
                      <ArrowRight className="h-3 w-3 text-muted-foreground" />
                      <span className="bg-white dark:bg-slate-800 px-2 py-1 rounded-lg border text-purple-700">Income & Expenditure</span>
                      <ArrowRight className="h-3 w-3 text-muted-foreground" />
                      <span className="bg-emerald-600 text-white px-2 py-1 rounded-lg shadow-sm">Accounting & Reports</span>
                    </div>
                  </div>

                  {/* EXAMPLE 2: FEE */}
                  <div className="p-4 rounded-2xl border bg-slate-50 dark:bg-slate-900/40 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="text-xs font-black uppercase text-slate-900 dark:text-slate-100 flex items-center gap-2">
                        <DollarSign className="h-4 w-4 text-emerald-600" />
                        Example 2 — Student Fee Collection Flow
                      </div>
                      <Badge className="bg-emerald-100 text-emerald-800 text-[9px] font-bold">Live Income Stream</Badge>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold pt-1">
                      <span className="bg-white dark:bg-slate-800 px-2 py-1 rounded-lg border">Fee Generated</span>
                      <ArrowRight className="h-3 w-3 text-muted-foreground" />
                      <span className="bg-white dark:bg-slate-800 px-2 py-1 rounded-lg border">Fee Collection</span>
                      <ArrowRight className="h-3 w-3 text-muted-foreground" />
                      <span className="bg-white dark:bg-slate-800 px-2 py-1 rounded-lg border">Receipt</span>
                      <ArrowRight className="h-3 w-3 text-muted-foreground" />
                      <span className="bg-white dark:bg-slate-800 px-2 py-1 rounded-lg border text-emerald-700">Income</span>
                      <ArrowRight className="h-3 w-3 text-muted-foreground" />
                      <span className="bg-white dark:bg-slate-800 px-2 py-1 rounded-lg border text-amber-700">Budget Actual</span>
                      <ArrowRight className="h-3 w-3 text-muted-foreground" />
                      <span className="bg-white dark:bg-slate-800 px-2 py-1 rounded-lg border text-purple-700">Income & Expenditure</span>
                      <ArrowRight className="h-3 w-3 text-muted-foreground" />
                      <span className="bg-emerald-600 text-white px-2 py-1 rounded-lg shadow-sm">Accounting & Reports</span>
                    </div>
                  </div>

                  {/* EXAMPLE 3: SALARY */}
                  <div className="p-4 rounded-2xl border bg-slate-50 dark:bg-slate-900/40 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="text-xs font-black uppercase text-slate-900 dark:text-slate-100 flex items-center gap-2">
                        <FileSpreadsheet className="h-4 w-4 text-purple-600" />
                        Example 3 — Google Sheet Salary Integration Flow
                      </div>
                      <Badge className="bg-purple-100 text-purple-800 text-[9px] font-bold">Calculation Source</Badge>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold pt-1">
                      <span className="bg-white dark:bg-slate-800 px-2 py-1 rounded-lg border">Google Sheet</span>
                      <ArrowRight className="h-3 w-3 text-muted-foreground" />
                      <span className="bg-white dark:bg-slate-800 px-2 py-1 rounded-lg border text-purple-700">Salary Sync</span>
                      <ArrowRight className="h-3 w-3 text-muted-foreground" />
                      <span className="bg-white dark:bg-slate-800 px-2 py-1 rounded-lg border">Salary Calculation</span>
                      <ArrowRight className="h-3 w-3 text-muted-foreground" />
                      <span className="bg-white dark:bg-slate-800 px-2 py-1 rounded-lg border text-blue-700">Salary Approval</span>
                      <ArrowRight className="h-3 w-3 text-muted-foreground" />
                      <span className="bg-white dark:bg-slate-800 px-2 py-1 rounded-lg border text-rose-700">Salary Expense</span>
                      <ArrowRight className="h-3 w-3 text-muted-foreground" />
                      <span className="bg-white dark:bg-slate-800 px-2 py-1 rounded-lg border text-amber-700">Budget Actual (SGPC-SCH-01)</span>
                      <ArrowRight className="h-3 w-3 text-muted-foreground" />
                      <span className="bg-emerald-600 text-white px-2 py-1 rounded-lg shadow-sm">Income & Expenditure, In-App Excel & Reports</span>
                    </div>
                  </div>
                </div>
              </Card>
            </TabsContent>

            {/* TAB 5: AUDIT TRAIL HISTORY */}
            <TabsContent value="audit_trail" className="space-y-4">
              <Card className="rounded-[2rem] border shadow-md p-6 space-y-4">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div>
                    <h3 className="text-base font-black uppercase text-slate-900 dark:text-slate-100">
                      Central Workflow Audit Trail
                    </h3>
                    <p className="text-xs text-muted-foreground font-medium">
                      Tamper-evident record of who did what, when, previous status, new status, and justification.
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setAuditLogs(getLocalWorkflowAuditLogs())}
                      className="h-9 rounded-xl text-xs font-bold"
                    >
                      <RefreshCw className="h-3.5 w-3.5 mr-1" />
                      Refresh Log
                    </Button>
                  </div>
                </div>

                {/* SEARCH & FILTERS */}
                <div className="flex flex-wrap items-center gap-3">
                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      value={auditSearch}
                      onChange={(e) => setAuditSearch(e.target.value)}
                      placeholder="Search audit records, user, or reason..."
                      className="h-9 pl-8 rounded-xl text-xs font-medium"
                    />
                  </div>

                  <Select value={auditFilterFunction} onValueChange={setAuditFilterFunction}>
                    <SelectTrigger className="h-9 w-[180px] rounded-xl text-xs font-bold">
                      <SelectValue placeholder="All Functions" />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl text-xs">
                      <SelectItem value="all">All Functions</SelectItem>
                      {APP_FUNCTIONS_CATALOG.map((f) => (
                        <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* AUDIT LOG TABLE */}
                <div className="overflow-x-auto rounded-2xl border">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/40">
                        <TableHead className="text-xs font-black">Timestamp</TableHead>
                        <TableHead className="text-xs font-black">User & Role</TableHead>
                        <TableHead className="text-xs font-black">Function & Record</TableHead>
                        <TableHead className="text-xs font-black">Action</TableHead>
                        <TableHead className="text-xs font-black">Status Transition</TableHead>
                        <TableHead className="text-xs font-black">Reason / Details</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {auditLogs.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={6} className="text-center py-8 text-xs text-muted-foreground">
                            No workflow audit actions recorded yet. Actions will populate here automatically as users create, submit, review, and approve work.
                          </TableCell>
                        </TableRow>
                      ) : (
                        auditLogs
                          .filter((l) => {
                            const matchesFunc = auditFilterFunction === 'all' || l.functionId === auditFilterFunction;
                            const matchesText =
                              !auditSearch ||
                              l.userEmail.toLowerCase().includes(auditSearch.toLowerCase()) ||
                              l.recordTitle.toLowerCase().includes(auditSearch.toLowerCase()) ||
                              (l.reason || '').toLowerCase().includes(auditSearch.toLowerCase());
                            return matchesFunc && matchesText;
                          })
                          .map((log) => (
                            <TableRow key={log.id} className="text-xs hover:bg-slate-50/50">
                              <TableCell className="font-mono text-[11px] whitespace-nowrap text-muted-foreground">
                                {new Date(log.timestamp).toLocaleString()}
                              </TableCell>
                              <TableCell>
                                <div className="font-bold text-slate-900 dark:text-slate-100">{log.userName || log.userEmail}</div>
                                <Badge className="text-[9px] font-black uppercase mt-0.5 px-1.5 py-0 bg-slate-800 text-white">
                                  {log.userRole}
                                </Badge>
                              </TableCell>
                              <TableCell>
                                <div className="font-bold">{log.functionName}</div>
                                <div className="text-[10px] text-muted-foreground font-mono truncate max-w-[150px]">{log.recordTitle}</div>
                              </TableCell>
                              <TableCell>
                                <Badge variant="outline" className="text-[10px] font-black uppercase">
                                  {log.action}
                                </Badge>
                              </TableCell>
                              <TableCell>
                                <div className="flex items-center gap-1 font-bold text-[11px]">
                                  <span className="text-slate-500">{log.previousStatus || '—'}</span>
                                  <ArrowRight className="h-3 w-3 text-muted-foreground" />
                                  <span className="text-emerald-700">{log.newStatus || 'Active'}</span>
                                </div>
                              </TableCell>
                              <TableCell className="max-w-[220px]">
                                <div className="text-slate-700 dark:text-slate-300 text-[11px] truncate" title={log.reason || log.changesMade || 'N/A'}>
                                  {log.reason || log.changesMade || 'Standard workflow clearance'}
                                </div>
                              </TableCell>
                            </TableRow>
                          ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              </Card>
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </div>
  );
}
