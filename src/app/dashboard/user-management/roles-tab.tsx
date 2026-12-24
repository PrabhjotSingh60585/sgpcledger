'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Briefcase,
  ShieldCheck,
  ShieldAlert,
  PlusCircle,
  Trash2,
  Edit,
  Database,
  Users,
  Lock,
  Loader2,
  CheckCircle2,
  Layers,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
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
import type { DirectoryUserRecord } from './types';
import { cn } from '@/lib/utils';

// Core system-level security roles that cannot be deleted or renamed
const SYSTEM_CORE_ROLES = [
  {
    roleKey: 'superadmin',
    name: 'Developer (Root Authority)',
    description: 'Complete unrestricted root system governance, source-level control, and database maintenance.',
    level: 'Tier 0 — Root',
    isSystemProtected: true,
  },
  {
    roleKey: 'admin',
    name: 'Auditor / Central Admin',
    description: 'Central Directorate oversight, multi-branch audit approvals, and budget sanctioning.',
    level: 'Tier 1 — Directorate',
    isSystemProtected: true,
  },
  {
    roleKey: 'head_office',
    name: 'Head Office Executive',
    description: 'Apex administrative coordination, central communications, and inter-branch governance.',
    level: 'Tier 1 — Executive',
    isSystemProtected: true,
  },
  {
    roleKey: 'principal',
    name: 'Principal / College Dean',
    description: 'Institutional academic leadership, staff verification, and branch operational direction.',
    level: 'Tier 2 — Institutional',
    isSystemProtected: true,
  },
  {
    roleKey: 'branch',
    name: 'Branch Desk Manager',
    description: 'Local campus financial management, voucher processing, fee receipts, and staff payroll.',
    level: 'Tier 2 — Campus Hub',
    isSystemProtected: true,
  },
  {
    roleKey: 'user',
    name: 'Staff Member / Faculty',
    description: 'Standard staff clearance. Duties are delegated explicitly by the branch manager.',
    level: 'Tier 3 — Faculty & Staff',
    isSystemProtected: true,
  },
];

interface RolesTabProps {
  records: DirectoryUserRecord[];
}

export function RolesTab({ records }: RolesTabProps) {
  const { roles = [], addRole, updateRole, deleteRole, seedDefaultRoles } = useData();
  const { toast } = useToast();

  const [newRoleName, setNewRoleName] = React.useState('');
  const [newRoleDesc, setNewRoleDesc] = React.useState('');
  const [editingRoleId, setEditingRoleId] = React.useState<string | null>(null);
  const [editingRoleName, setEditingRoleName] = React.useState('');
  const [editingRoleDesc, setEditingRoleDesc] = React.useState('');
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [isSeeding, setIsSeeding] = React.useState(false);

  // Compute live user counts per system role
  const systemRoleCounts = React.useMemo(() => {
    const counts: Record<string, number> = {};
    records.forEach(r => {
      const key = r.systemRole;
      counts[key] = (counts[key] || 0) + 1;
    });
    return counts;
  }, [records]);

  // Compute live user counts per staff designation
  const designationCounts = React.useMemo(() => {
    const counts: Record<string, number> = {};
    records.forEach(r => {
      const desig = (r.designation || r.role || '').toLowerCase().trim();
      if (desig) counts[desig] = (counts[desig] || 0) + 1;
    });
    return counts;
  }, [records]);

  const handleAddRole = async () => {
    if (!newRoleName.trim()) {
      toast({ variant: 'destructive', title: 'Name Required', description: 'Designation title cannot be empty.' });
      return;
    }
    setIsSubmitting(true);
    try {
      await addRole({ name: newRoleName.trim(), description: newRoleDesc.trim() });
      toast({ title: 'Designation Added', description: `Added "${newRoleName.trim()}" to staff dictionary.` });
      setNewRoleName('');
      setNewRoleDesc('');
    } catch (error: unknown) {
      toast({ variant: 'destructive', title: 'Could Not Add', description: (error instanceof Error ? error.message : String(error)) });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdateRole = async (roleId: string) => {
    if (!editingRoleName.trim()) {
      toast({ variant: 'destructive', title: 'Name Required', description: 'Designation title cannot be empty.' });
      return;
    }
    setIsSubmitting(true);
    try {
      await updateRole(roleId, { name: editingRoleName.trim(), description: editingRoleDesc.trim() });
      toast({ title: 'Designation Updated', description: 'Official designation record saved.' });
      setEditingRoleId(null);
      setEditingRoleName('');
      setEditingRoleDesc('');
    } catch (error: unknown) {
      toast({ variant: 'destructive', title: 'Could Not Update', description: (error instanceof Error ? error.message : String(error)) });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSeedRoles = async () => {
    setIsSeeding(true);
    try {
      await seedDefaultRoles();
      toast({ title: 'Standards Seeded', description: 'Standard institutional designations recorded successfully.' });
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Seeding Failed', description: (e instanceof Error ? e.message : String(e)) });
    } finally {
      setIsSeeding(false);
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in-50 duration-300">
      {/* 1. SYSTEM SECURITY ROLES SECTION */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="space-y-1">
            <h3 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-primary" />
              System Security Roles (Access Tier Hierarchy)
            </h3>
            <p className="text-xs text-slate-500 font-medium">
              System security roles determine high-level application access boundaries and cannot be modified at the branch level.
            </p>
          </div>
          <Badge className="bg-primary/10 text-primary border border-primary/20 text-[10px] font-black uppercase">
            Protected Architecture
          </Badge>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {SYSTEM_CORE_ROLES.map((role) => {
            const count = systemRoleCounts[role.roleKey] || 0;
            return (
              <Card key={role.roleKey} className="rounded-3xl border shadow-xs bg-white dark:bg-slate-900 overflow-hidden">
                <CardHeader className="p-5 pb-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <Badge variant="outline" className="text-[9px] font-black uppercase tracking-wider text-slate-500">
                      {role.level}
                    </Badge>
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300">
                      <Users className="h-3.5 w-3.5 text-primary" />
                      <span>{count} Accounts</span>
                    </div>
                  </div>
                  <CardTitle className="text-base font-black text-slate-900 dark:text-white">
                    {role.name}
                  </CardTitle>
                  <CardDescription className="text-xs font-medium text-slate-500 leading-snug">
                    {role.description}
                  </CardDescription>
                </CardHeader>
                <div className="px-5 py-2.5 bg-slate-50/80 dark:bg-slate-800/40 border-t flex items-center justify-between text-[11px] text-slate-500 font-bold">
                  <span className="font-mono">Role ID: {role.roleKey}</span>
                  <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                    <Lock className="h-3 w-3" /> System Guarded
                  </span>
                </div>
              </Card>
            );
          })}
        </div>
      </div>

      {/* 2. STAFF JOB DESIGNATIONS DICTIONARY */}
      <Card className="rounded-3xl border shadow-xs bg-white dark:bg-slate-900">
        <CardHeader className="p-6 border-b flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Badge className="bg-indigo-500/15 text-indigo-700 dark:text-indigo-400 border border-indigo-500/30 text-[10px] font-black uppercase">
                Staff Dictionary
              </Badge>
              <span className="text-xs font-bold text-slate-500">
                {roles.length} Official Branch Designations
              </span>
            </div>
            <CardTitle className="text-xl font-black text-slate-900 dark:text-white">
              Official Branch Staff Job Designations
            </CardTitle>
            <CardDescription className="text-xs text-slate-500 font-medium">
              Define the official institutional designations assigned to faculty, administrators, clerks, accountants, and supporting staff.
            </CardDescription>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={handleSeedRoles}
            disabled={isSeeding}
            className="h-10 rounded-2xl font-bold text-xs gap-2 border-primary/30 text-primary hover:bg-primary/5"
          >
            {isSeeding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Database className="h-4 w-4" />}
            <span>Seed Standard SGPC Ledger Designations</span>
          </Button>
        </CardHeader>

        <CardContent className="p-6 space-y-6">
          {/* ADD NEW DESIGNATION FORM */}
          <div className="p-4 rounded-2xl border border-slate-200/80 bg-slate-50/50 dark:bg-slate-800/40 space-y-3">
            <h4 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-2">
              <PlusCircle className="h-4 w-4 text-primary" />
              Add New Official Designation
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label className="text-[11px] font-bold text-slate-600">Designation Title</Label>
                <Input
                  placeholder="e.g. Senior Lecturer, Office Superintendent..."
                  value={newRoleName}
                  onChange={(e) => setNewRoleName(e.target.value)}
                  className="h-9 rounded-xl text-xs bg-white dark:bg-slate-900"
                />
              </div>
              <div className="space-y-1 md:col-span-2">
                <Label className="text-[11px] font-bold text-slate-600">Department / Description</Label>
                <div className="flex items-center gap-2">
                  <Input
                    placeholder="e.g. Senior academic faculty for higher secondary wing..."
                    value={newRoleDesc}
                    onChange={(e) => setNewRoleDesc(e.target.value)}
                    className="h-9 rounded-xl text-xs bg-white dark:bg-slate-900 flex-1"
                  />
                  <Button
                    type="button"
                    size="sm"
                    disabled={isSubmitting || !newRoleName.trim()}
                    onClick={handleAddRole}
                    className="h-9 rounded-xl font-bold text-xs gap-1.5 shrink-0 bg-primary text-white"
                  >
                    {isSubmitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <PlusCircle className="h-3.5 w-3.5" />}
                    <span>Add</span>
                  </Button>
                </div>
              </div>
            </div>
          </div>

          {/* DESIGNATIONS CARDS GRID */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {roles.map((r) => {
              const isEditing = editingRoleId === r.id;
              const assignedCount = designationCounts[r.name.toLowerCase().trim()] || 0;

              return (
                <div
                  key={r.id}
                  className="p-4 rounded-2xl border border-slate-200/80 bg-white dark:bg-slate-900 hover:shadow-xs transition-all space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-0.5 min-w-0">
                      {isEditing ? (
                        <Input
                          value={editingRoleName}
                          onChange={(e) => setEditingRoleName(e.target.value)}
                          className="h-8 text-xs font-black uppercase mb-1"
                        />
                      ) : (
                        <h4 className="text-xs font-black text-slate-900 dark:text-white uppercase truncate">
                          {r.name}
                        </h4>
                      )}
                      {isEditing ? (
                        <Input
                          value={editingRoleDesc}
                          onChange={(e) => setEditingRoleDesc(e.target.value)}
                          placeholder="Description..."
                          className="h-7 text-[11px]"
                        />
                      ) : (
                        <p className="text-[11px] text-slate-500 font-medium truncate">
                          {r.description || 'Standard institutional designation'}
                        </p>
                      )}
                    </div>

                    <Badge variant="outline" className="text-[9px] font-bold uppercase tracking-wider shrink-0 bg-slate-50">
                      {assignedCount} Staff
                    </Badge>
                  </div>

                  <div className="pt-2 border-t flex items-center justify-between text-xs">
                    {isEditing ? (
                      <div className="flex items-center gap-1.5 w-full justify-end">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => setEditingRoleId(null)}
                          className="h-7 text-xs font-bold px-2 rounded-lg"
                        >
                          Cancel
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          disabled={isSubmitting}
                          onClick={() => handleUpdateRole(r.id)}
                          className="h-7 text-xs font-black px-3 rounded-lg bg-primary text-white"
                        >
                          Save
                        </Button>
                      </div>
                    ) : (
                      <>
                        <span className="text-[10px] text-slate-400 font-mono">ID: {r.id.slice(0, 8)}...</span>
                        <div className="flex items-center gap-1">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setEditingRoleId(r.id);
                              setEditingRoleName(r.name);
                              setEditingRoleDesc(r.description || '');
                            }}
                            className="h-7 w-7 p-0 rounded-lg text-slate-600 hover:text-slate-900"
                            title="Edit designation"
                          >
                            <Edit className="h-3.5 w-3.5" />
                          </Button>

                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                className="h-7 w-7 p-0 rounded-lg text-slate-400 hover:text-rose-600"
                                title="Delete designation"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent className="rounded-3xl">
                              <AlertDialogHeader>
                                <AlertDialogTitle className="text-lg font-black">Remove Designation?</AlertDialogTitle>
                                <AlertDialogDescription className="text-xs">
                                  Are you sure you want to delete &quot;{r.name}&quot; from the staff dictionary? This does not delete assigned employees.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel className="rounded-xl text-xs font-bold">Cancel</AlertDialogCancel>
                                <AlertDialogAction
                                  onClick={async () => {
                                    try {
                                      await deleteRole(r.id);
                                      toast({ title: 'Designation Removed', description: `Deleted "${r.name}".` });
                                    } catch (err: unknown) {
                                      toast({ variant: 'destructive', title: 'Could Not Delete', description: (err instanceof Error ? err.message : String(err)) });
                                    }
                                  }}
                                  className="rounded-xl text-xs font-black bg-rose-600 hover:bg-rose-700 text-white"
                                >
                                  Delete
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
