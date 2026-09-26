'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Loader2, PlusCircle, Trash2, Edit, Database } from 'lucide-react';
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
} from "@/components/ui/alert-dialog";

export default function RoleManagementTab() {
  const { roles, addRole, updateRole, deleteRole, isLoading, seedDefaultRoles } = useData();
  const { toast } = useToast();
  const [newRoleName, setNewRoleName] = React.useState('');
  const [newRoleDesc, setNewRoleDesc] = React.useState('');
  const [editingRoleId, setEditingRoleId] = React.useState<string | null>(null);
  const [editingRoleName, setEditingRoleName] = React.useState('');
  const [editingRoleDesc, setEditingRoleDesc] = React.useState('');
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [isSeeding, setIsSeeding] = React.useState(false);

  const handleAddRole = async () => {
    if (!newRoleName.trim()) {
      toast({ variant: 'destructive', title: 'Error', description: 'Designation name cannot be empty.' });
      return;
    }
    setIsSubmitting(true);
    try {
      await addRole({ name: newRoleName.trim(), description: newRoleDesc.trim() });
      toast({ title: 'Success', description: `Designation "${newRoleName.trim()}" has been created.` });
      setNewRoleName('');
      setNewRoleDesc('');
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Error', description: error.message });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdateRole = async (roleId: string) => {
    if (!editingRoleName.trim()) {
      toast({ variant: 'destructive', title: 'Error', description: 'Designation name cannot be empty.' });
      return;
    }
    setIsSubmitting(true);
    try {
      await updateRole(roleId, { name: editingRoleName.trim(), description: editingRoleDesc.trim() });
      toast({ title: 'Success', description: 'Designation has been updated.' });
      setEditingRoleId(null);
      setEditingRoleName('');
      setEditingRoleDesc('');
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Error', description: error.message });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSeedRoles = async () => {
    setIsSeeding(true);
    try {
        await seedDefaultRoles();
        toast({ title: "Dictionary Updated", description: "Standard institutional designations have been recorded." });
    } catch (e: any) {
        toast({ variant: 'destructive', title: "Seeding Failed", description: e.message });
    } finally {
        setIsSeeding(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 4-ROLE INSTITUTIONAL HIERARCHY CARD */}
      <Card className="rounded-[2rem] border border-amber-200/80 bg-gradient-to-br from-amber-50/50 via-white to-orange-50/30 shadow-md overflow-hidden">
        <CardHeader className="py-5 px-6 border-b border-amber-100">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-lg font-black uppercase tracking-tight text-slate-900 flex items-center gap-2">
                <span>Four Institutional Authority Roles</span>
              </CardTitle>
              <CardDescription className="text-xs font-semibold text-slate-600">
                Official role hierarchy and delegated responsibilities across SGPC LedgerLink ERP.
              </CardDescription>
            </div>
            <div className="h-9 px-3 rounded-xl bg-amber-500/10 border border-amber-300 text-amber-900 text-xs font-black uppercase flex items-center gap-1.5">
              <span>Standard Governance</span>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Super Admin */}
            <div className="p-4 rounded-2xl border border-amber-300/80 bg-amber-50/80 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase text-amber-900 tracking-wider">Tier 1</span>
                <span className="px-2 py-0.5 rounded-lg bg-amber-600 text-white text-[9px] font-black uppercase">Root</span>
              </div>
              <h4 className="text-sm font-black text-slate-900">Super Admin</h4>
              <p className="text-[11px] font-bold text-amber-800">
                Creates & manages Admin accounts
              </p>
              <div className="pt-2 border-t border-amber-200 text-[10px] font-mono text-slate-700 font-semibold truncate" title="prabhjotsinghmusic@gmail.com">
                prabhjotsinghmusic@gmail.com
              </div>
            </div>

            {/* Admin */}
            <div className="p-4 rounded-2xl border border-blue-200 bg-blue-50/60 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase text-blue-900 tracking-wider">Tier 2</span>
                <span className="px-2 py-0.5 rounded-lg bg-blue-600 text-white text-[9px] font-black uppercase">Central</span>
              </div>
              <h4 className="text-sm font-black text-slate-900">Admin</h4>
              <p className="text-[11px] font-bold text-blue-800">
                Creates & manages Branch desks
              </p>
              <div className="pt-2 border-t border-blue-200 text-[10px] font-mono text-slate-700 font-semibold truncate" title="iadesgpc@gmail.com">
                iadesgpc@gmail.com
              </div>
            </div>

            {/* Branch */}
            <div className="p-4 rounded-2xl border border-emerald-200 bg-emerald-50/60 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase text-emerald-900 tracking-wider">Tier 3</span>
                <span className="px-2 py-0.5 rounded-lg bg-emerald-600 text-white text-[9px] font-black uppercase">Branch Desk</span>
              </div>
              <h4 className="text-sm font-black text-slate-900">Branch</h4>
              <p className="text-[11px] font-bold text-emerald-800">
                Creates & manages Staff under branch
              </p>
              <div className="pt-2 border-t border-emerald-200 text-[10px] font-mono text-slate-700 font-semibold truncate" title="babaajapalsingh@gmail.com">
                babaajapalsingh@gmail.com
              </div>
            </div>

            {/* Staff */}
            <div className="p-4 rounded-2xl border border-purple-200 bg-purple-50/60 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase text-purple-900 tracking-wider">Tier 4</span>
                <span className="px-2 py-0.5 rounded-lg bg-purple-600 text-white text-[9px] font-black uppercase">Operational</span>
              </div>
              <h4 className="text-sm font-black text-slate-900">Staff</h4>
              <p className="text-[11px] font-bold text-purple-800">
                Works under the assigned Branch
              </p>
              <div className="pt-2 border-t border-purple-200 text-[10px] font-mono text-slate-700 font-semibold truncate">
                Branch-assigned members
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="rounded-[2rem] border-none shadow-xl">
        <CardHeader className="py-6 border-b flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
              <CardTitle className="text-xl font-black uppercase tracking-tight text-slate-900">Staff Designations</CardTitle>
              <CardDescription className="font-medium">Define the official designations available for assignment to your branch team.</CardDescription>
          </div>
          <Button 
              variant="outline" 
              size="sm" 
              className="rounded-xl font-black text-[10px] uppercase border-primary/20 text-primary hover:bg-primary/5 h-11 px-6 shadow-sm gap-2"
              onClick={handleSeedRoles}
              disabled={isSeeding}
          >
              {isSeeding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Database className="h-4 w-4" />}
              Seed Institutional Standards
          </Button>
        </CardHeader>
        <CardContent className="space-y-8 p-8 text-slate-900">
        <div className="flex w-full flex-col lg:flex-row items-end gap-6 bg-muted/20 p-6 rounded-3xl border-2 border-dashed text-slate-900">
          <div className="grid flex-1 gap-1.5">
            <Label htmlFor="new-role-name" className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">New Designation Title</Label>
            <Input
              id="new-role-name"
              value={newRoleName}
              onChange={(e) => setNewRoleName(e.target.value)}
              placeholder="e.g., Accountant"
              disabled={isSubmitting}
              className="h-11 rounded-2xl bg-white border-none shadow-sm font-bold text-slate-900"
            />
          </div>
          <div className="grid flex-1 gap-1.5">
            <Label htmlFor="new-role-desc" className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Contextual Description</Label>
            <Input
              id="new-role-desc"
              value={newRoleDesc}
              onChange={(e) => setNewRoleDesc(e.target.value)}
              placeholder="e.g., Responsible for financial audit"
              disabled={isSubmitting}
              className="h-11 rounded-2xl bg-white border-none shadow-sm font-medium text-slate-900"
            />
          </div>
          <Button onClick={handleAddRole} disabled={isSubmitting} className="rounded-2xl h-11 px-8 font-black uppercase text-xs tracking-widest shadow-lg bg-primary text-white">
            {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <PlusCircle className="mr-2 h-4 w-4" />}
            Record Designation
          </Button>
        </div>

        <div className="space-y-3">
          <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground ml-1 mb-4">Institutional Dictionary</h4>
          {isLoading ? (
            <div className="p-12 text-center animate-pulse text-muted-foreground italic font-medium">Syncing designations...</div>
          ) : (roles || []).length > 0 ? (
            <div className="space-y-2">
              {(roles || []).map((role) => (
                <div key={role.id} className="flex items-center justify-between rounded-2xl border bg-white p-4 group hover:border-primary/30 transition-all shadow-sm">
                  {editingRoleId === role.id ? (
                    <div className="flex flex-1 items-center gap-4 animate-in fade-in slide-in-from-left-2 text-slate-900">
                      <Input
                        value={editingRoleName}
                        onChange={(e) => setEditingRoleName(e.target.value)}
                        className="h-10 rounded-xl bg-muted/50 border-none font-black text-slate-900"
                        disabled={isSubmitting}
                      />
                       <Input
                        value={editingRoleDesc}
                        onChange={(e) => setEditingRoleDesc(e.target.value)}
                        className="h-10 rounded-xl bg-muted/50 border-none font-medium text-slate-900"
                        disabled={isSubmitting}
                      />
                      <div className="flex gap-2">
                        <Button size="sm" onClick={() => handleUpdateRole(role.id)} disabled={isSubmitting} className="rounded-xl h-10 font-bold px-6 bg-primary text-white">
                            {isSubmitting ? 'Syncing...' : 'Commit'}
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setEditingRoleId(null)} className="rounded-xl h-10">Cancel</Button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center gap-4">
                        <div className="h-10 w-10 rounded-xl bg-primary/5 flex items-center justify-center text-primary font-black text-xs shadow-inner">
                            {role.name.charAt(0)}
                        </div>
                        <div>
                            <p className="font-black text-sm uppercase tracking-tight text-slate-700">{role.name}</p>
                            <p className="text-[10px] font-medium text-muted-foreground italic line-clamp-1">{role.description || 'No specialized description provided.'}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-9 w-9 rounded-xl hover:bg-primary/5 text-primary"
                          onClick={() => {
                            setEditingRoleId(role.id);
                            setEditingRoleName(role.name);
                            setEditingRoleDesc(role.description);
                          }}
                        >
                          <Edit className="h-4 w-4" />
                        </Button>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-9 w-9 rounded-xl text-destructive hover:bg-destructive/5">
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent className="rounded-3xl border-none shadow-2xl text-slate-900">
                            <AlertDialogHeader>
                              <AlertDialogTitle className="text-xl font-black">Decommission Designation?</AlertDialogTitle>
                              <AlertDialogDescription className="font-medium text-sm">
                                This will remove "{role.name}" from the active selection. Staff currently assigned this designation will retain it until manually updated.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel className="rounded-2xl font-bold">Cancel</AlertDialogCancel>
                              <AlertDialogAction onClick={() => deleteRole(role.id)} className="rounded-2xl font-black bg-destructive text-white border-none shadow-lg">Confirm Delete</AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="p-16 text-center text-muted-foreground border-2 border-dashed rounded-3xl bg-muted/5 italic">
                No custom designations identified. Start by recording a new head above or seeding standards.
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  </div>
  );
}
