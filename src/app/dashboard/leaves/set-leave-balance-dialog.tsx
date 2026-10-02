'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useFirestore } from '@/firebase/provider';
import { doc, writeBatch } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Sliders, Loader2, Save, Sparkles, Users, CheckCircle2, AlertCircle, RefreshCw, ShieldCheck } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Employee } from '@/lib/types';

interface SetLeaveBalanceDialogProps {
  initialEmployeeId?: string;
  triggerButton?: React.ReactNode;
}

export function SetLeaveBalanceDialog({ initialEmployeeId, triggerButton }: SetLeaveBalanceDialogProps) {
  const { employees, updateEmployee, employeeGroups, currentUserRole } = useData();
  const db = useFirestore();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [activeTab, setActiveTab] = React.useState<'single' | 'bulk'>('single');

  // Single Staff State
  const [selectedEmpId, setSelectedEmpId] = React.useState(initialEmployeeId || '');
  const [allowedCL, setAllowedCL] = React.useState<number>(12);
  const [allowedML, setAllowedML] = React.useState<number>(10);
  const [allowedOtherLeaves, setAllowedOtherLeaves] = React.useState<number>(0);
  const [allowedLeavesPerMonth, setAllowedLeavesPerMonth] = React.useState<number>(1);
  const [carriedForwardLeaves, setCarriedForwardLeaves] = React.useState<number>(0);
  const [leaveBalanceYear, setLeaveBalanceYear] = React.useState<number>(new Date().getFullYear());
  const [leaveNotes, setLeaveNotes] = React.useState<string>('');

  // Bulk Mode State
  const [bulkTarget, setBulkTarget] = React.useState<'all' | string>('all');
  const [bulkCL, setBulkCL] = React.useState<number>(12);
  const [bulkML, setBulkML] = React.useState<number>(10);
  const [bulkMonthlyLimit, setBulkMonthlyLimit] = React.useState<number>(1);
  const [bulkYear, setBulkYear] = React.useState<number>(new Date().getFullYear());

  const selectedEmployee = React.useMemo(() => {
    return employees.find(e => e.id === selectedEmpId);
  }, [employees, selectedEmpId]);

  // Load selected employee's current quota
  React.useEffect(() => {
    if (selectedEmployee) {
      setAllowedCL(selectedEmployee.allowedCL ?? 12);
      setAllowedML(selectedEmployee.allowedML ?? 10);
      setAllowedOtherLeaves(selectedEmployee.allowedOtherLeaves ?? 0);
      setAllowedLeavesPerMonth(selectedEmployee.allowedLeavesPerMonth ?? 1);
      setCarriedForwardLeaves(selectedEmployee.carriedForwardLeaves ?? 0);
      setLeaveBalanceYear(selectedEmployee.leaveBalanceYear ?? new Date().getFullYear());
      setLeaveNotes(selectedEmployee.leaveNotes ?? '');
    } else if (employees.length > 0 && !selectedEmpId) {
      setSelectedEmpId(employees[0].id);
    }
  }, [selectedEmployee, employees, selectedEmpId]);

  const handleSaveSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmpId) {
      toast({ variant: 'destructive', title: 'Selection Missing', description: 'Please select an employee.' });
      return;
    }

    setIsSubmitting(true);
    try {
      const clQuota = Number(allowedCL) || 0;
      const mlQuota = Number(allowedML) || 0;
      const carried = Number(carriedForwardLeaves) || 0;
      const usedCl = selectedEmployee?.usedCL ?? 0;
      const usedMl = selectedEmployee?.usedML ?? 0;
      const remCl = Math.max(0, (clQuota + carried) - usedCl);
      const remMl = Math.max(0, mlQuota - usedMl);

      await updateEmployee(selectedEmpId, {
        allowedCL: clQuota,
        allowedML: mlQuota,
        allowedOtherLeaves: Number(allowedOtherLeaves) || 0,
        allowedLeavesPerMonth: Number(allowedLeavesPerMonth) || 0,
        carriedForwardLeaves: carried,
        remainingCL: remCl,
        remainingML: remMl,
        leaveBalanceYear: Number(leaveBalanceYear) || new Date().getFullYear(),
        leaveNotes: (leaveNotes || '').trim(),
      });

      toast({
        title: 'Leave Balances Updated! 🟢',
        description: `Successfully configured leave quotas (CL: ${clQuota}, ML: ${mlQuota}) for ${selectedEmployee?.name || 'Staff'}.`,
      });
      setOpen(false);
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Update Failed', description: err.message });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveBulk = async () => {
    setIsSubmitting(true);
    try {
      const targetEmployees = bulkTarget === 'all'
        ? employees
        : employees.filter(e => e.groupId === bulkTarget);

      if (targetEmployees.length === 0) {
        toast({ variant: 'destructive', title: 'No Staff Found', description: 'No staff members match the selected filter.' });
        return;
      }

      const clQuota = Number(bulkCL) || 12;
      const mlQuota = Number(bulkML) || 10;
      const monthlyLimit = Number(bulkMonthlyLimit) || 1;
      const quotaYear = Number(bulkYear) || new Date().getFullYear();

      if (db) {
        // Chunk into batches of 400 (Firestore limit is 500)
        const CHUNK_SIZE = 400;
        for (let i = 0; i < targetEmployees.length; i += CHUNK_SIZE) {
          const chunk = targetEmployees.slice(i, i + CHUNK_SIZE);
          const batch = writeBatch(db);

          for (const emp of chunk) {
            const carried = emp.carriedForwardLeaves ?? 0;
            const usedCl = emp.usedCL ?? 0;
            const usedMl = emp.usedML ?? 0;
            const remCl = Math.max(0, (clQuota + carried) - usedCl);
            const remMl = Math.max(0, mlQuota - usedMl);

            const ref = doc(db, 'employees', emp.id);
            batch.update(ref, {
              allowedCL: clQuota,
              allowedML: mlQuota,
              allowedLeavesPerMonth: monthlyLimit,
              leaveBalanceYear: quotaYear,
              remainingCL: remCl,
              remainingML: remMl,
              updatedAt: new Date().toISOString(),
            });
          }

          await batch.commit();
        }
      } else {
        // Fallback if db instance is loading
        for (const emp of targetEmployees) {
          const carried = emp.carriedForwardLeaves ?? 0;
          const usedCl = emp.usedCL ?? 0;
          const usedMl = emp.usedML ?? 0;
          await updateEmployee(emp.id, {
            allowedCL: clQuota,
            allowedML: mlQuota,
            allowedLeavesPerMonth: monthlyLimit,
            leaveBalanceYear: quotaYear,
            remainingCL: Math.max(0, (clQuota + carried) - usedCl),
            remainingML: Math.max(0, mlQuota - usedMl),
          });
        }
      }

      toast({
        title: 'Bulk Quotas Applied Successfully! 🟢',
        description: `Updated leave quotas (CL: ${clQuota}, ML: ${mlQuota}) for ${targetEmployees.length} staff members.`,
      });
      setOpen(false);
    } catch (err: any) {
      console.error('[Bulk Leave Update Error]:', err);
      toast({ variant: 'destructive', title: 'Bulk Update Failed', description: err.message || 'Error executing batch update.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const totalEffectiveCL = (Number(allowedCL) || 0) + (Number(carriedForwardLeaves) || 0);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {triggerButton || (
          <Button
            variant="outline"
            className="rounded-2xl font-black text-xs h-11 px-5 border-indigo-200 text-indigo-700 bg-indigo-50/60 hover:bg-indigo-100 shadow-sm gap-2"
          >
            <Sliders className="h-4 w-4 text-indigo-600" />
            Set Staff Leave Balances
          </Button>
        )}
      </DialogTrigger>

      <DialogContent className="max-w-2xl rounded-[2.5rem] border-none shadow-2xl p-0 overflow-hidden bg-white text-slate-900">
        <DialogHeader className="bg-gradient-to-r from-[#0b2545] via-[#081d37] to-[#0b2545] text-white p-6 md:p-8">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-2xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-400">
                <Sliders className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle className="text-xl font-black text-white uppercase tracking-tight">
                  Leave Quotas &amp; Balance Configuration
                </DialogTitle>
                <DialogDescription className="text-xs font-semibold text-slate-300">
                  Configure annual leave allowances, carried-forward balances, and monthly limits
                </DialogDescription>
              </div>
            </div>
            <Badge className="bg-amber-500 text-slate-950 font-black text-[9px] uppercase px-2.5 py-1 rounded-full border-none">
              HR Authority
            </Badge>
          </div>
        </DialogHeader>

        <div className="p-6 md:p-8 space-y-6">
          <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as any)} className="w-full">
            <TabsList className="grid grid-cols-2 p-1.5 h-12 bg-slate-100 dark:bg-slate-800 rounded-2xl">
              <TabsTrigger value="single" className="rounded-xl font-black text-xs uppercase tracking-wider data-[state=active]:bg-white data-[state=active]:shadow">
                Individual Staff Member
              </TabsTrigger>
              <TabsTrigger value="bulk" className="rounded-xl font-black text-xs uppercase tracking-wider data-[state=active]:bg-white data-[state=active]:shadow">
                Bulk Department Setup
              </TabsTrigger>
            </TabsList>

            {/* TAB 1: Individual Staff Configuration */}
            <TabsContent value="single" className="pt-4 space-y-5">
              <form onSubmit={handleSaveSingle} className="space-y-5">
                {/* Employee Selector */}
                <div className="space-y-1.5">
                  <Label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground ml-1">
                    Select Staff Member*
                  </Label>
                  <Select value={selectedEmpId} onValueChange={setSelectedEmpId}>
                    <SelectTrigger className="h-12 rounded-2xl bg-muted/40 border-slate-200 font-bold text-xs">
                      <SelectValue placeholder="Select Staff Member..." />
                    </SelectTrigger>
                    <SelectContent className="rounded-2xl max-h-64 shadow-2xl">
                      {employees.map((e) => (
                        <SelectItem key={e.id} value={e.id} className="font-bold text-xs">
                          {e.name} ({e.designation} • ID: {e.biometricId || e.id.slice(0, 6)})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Quota Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="p-4 rounded-2xl bg-green-50/70 border border-green-200/80 space-y-1.5">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-green-800">
                      Annual Casual Leave (CL)
                    </Label>
                    <Input
                      type="number"
                      min={0}
                      max={60}
                      value={allowedCL}
                      onChange={(e) => setAllowedCL(Number(e.target.value))}
                      className="h-10 rounded-xl bg-white border-green-300 font-mono font-black text-sm text-green-950"
                    />
                    <span className="text-[9px] text-green-700 font-bold block">Standard Institutional: 12 days</span>
                  </div>

                  <div className="p-4 rounded-2xl bg-blue-50/70 border border-blue-200/80 space-y-1.5">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-blue-800">
                      Annual Medical Leave (ML)
                    </Label>
                    <Input
                      type="number"
                      min={0}
                      max={60}
                      value={allowedML}
                      onChange={(e) => setAllowedML(Number(e.target.value))}
                      className="h-10 rounded-xl bg-white border-blue-300 font-mono font-black text-sm text-blue-950"
                    />
                    <span className="text-[9px] text-blue-700 font-bold block">Standard Institutional: 10 days</span>
                  </div>

                  <div className="p-4 rounded-2xl bg-purple-50/70 border border-purple-200/80 space-y-1.5">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-purple-800">
                      Carried Forward / Opening
                    </Label>
                    <Input
                      type="number"
                      min={0}
                      max={40}
                      value={carriedForwardLeaves}
                      onChange={(e) => setCarriedForwardLeaves(Number(e.target.value))}
                      className="h-10 rounded-xl bg-white border-purple-300 font-mono font-black text-sm text-purple-950"
                    />
                    <span className="text-[9px] text-purple-700 font-bold block">From Previous Academic Session</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground ml-1">
                      Monthly Allowed Paid Leaves (Threshold for Payroll LWP)
                    </Label>
                    <Input
                      type="number"
                      min={0}
                      max={10}
                      value={allowedLeavesPerMonth}
                      onChange={(e) => setAllowedLeavesPerMonth(Number(e.target.value))}
                      className="h-11 rounded-2xl bg-muted/40 border-slate-200 font-bold text-xs"
                    />
                    <p className="text-[9px] text-muted-foreground">Absences exceeding this monthly limit will trigger automatic Loss of Pay (LWP).</p>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground ml-1">
                      Effective Accounting Year
                    </Label>
                    <Input
                      type="number"
                      min={2020}
                      max={2035}
                      value={leaveBalanceYear}
                      onChange={(e) => setLeaveBalanceYear(Number(e.target.value))}
                      className="h-11 rounded-2xl bg-muted/40 border-slate-200 font-bold text-xs"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground ml-1">
                    Administrative Remarks / Sanction Reference
                  </Label>
                  <Textarea
                    placeholder="e.g. Approved as per Syndicate Resolution #14 / 2026 session"
                    value={leaveNotes}
                    onChange={(e) => setLeaveNotes(e.target.value)}
                    className="min-h-[70px] rounded-2xl bg-muted/40 border-slate-200 text-xs font-medium resize-none"
                  />
                </div>

                {/* Total Summary Banner */}
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                  <div className="space-y-0.5">
                    <p className="text-xs font-black uppercase text-slate-800">Total Effective Paid Casual Leaves (CL)</p>
                    <p className="text-[10px] text-muted-foreground">Base Allowance ({allowedCL}) + Carried Forward ({carriedForwardLeaves})</p>
                  </div>
                  <div className="text-2xl font-black font-mono text-primary">
                    {totalEffectiveCL} Days
                  </div>
                </div>

                <DialogFooter className="pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setOpen(false)}
                    className="rounded-2xl font-bold h-11 px-5"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={isSubmitting}
                    className="h-11 px-8 rounded-2xl font-black uppercase tracking-wider text-xs shadow-lg bg-[#0b2545] hover:bg-[#0b2545]/90 text-white gap-2"
                  >
                    {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                    Save Leave Balance
                  </Button>
                </DialogFooter>
              </form>
            </TabsContent>

            {/* TAB 2: Bulk Setup */}
            <TabsContent value="bulk" className="pt-4 space-y-5">
              <div className="p-4 rounded-2xl bg-blue-50/60 border border-blue-200 space-y-2">
                <div className="flex items-center gap-2 text-xs font-black uppercase text-blue-900">
                  <Users className="h-4 w-4 text-blue-700" />
                  Institutional Standard Quota Application
                </div>
                <p className="text-xs text-blue-800/80 leading-relaxed">
                  Quickly set uniform annual leave allowances across an entire department or for all active employees in 1-click.
                </p>
              </div>

              <div className="space-y-4">
                <div className="space-y-1.5">
                  <Label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground ml-1">
                    Target Department / Group*
                  </Label>
                  <Select value={bulkTarget} onValueChange={setBulkTarget}>
                    <SelectTrigger className="h-12 rounded-2xl bg-muted/40 border-slate-200 font-bold text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-2xl shadow-2xl">
                      <SelectItem value="all" className="font-bold text-xs">All Staff Members ({employees.length} employees)</SelectItem>
                      {employeeGroups.map((g) => (
                        <SelectItem key={g.id} value={g.id} className="font-bold text-xs">
                          {g.name} ({employees.filter(e => e.groupId === g.id).length} staff)
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground ml-1">
                      Standard Annual CL
                    </Label>
                    <Input
                      type="number"
                      value={bulkCL}
                      onChange={(e) => setBulkCL(Number(e.target.value))}
                      className="h-11 rounded-2xl bg-muted/40 border-slate-200 font-bold text-xs"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground ml-1">
                      Standard Annual ML
                    </Label>
                    <Input
                      type="number"
                      value={bulkML}
                      onChange={(e) => setBulkML(Number(e.target.value))}
                      className="h-11 rounded-2xl bg-muted/40 border-slate-200 font-bold text-xs"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground ml-1">
                      Monthly Limit (LWP threshold)
                    </Label>
                    <Input
                      type="number"
                      value={bulkMonthlyLimit}
                      onChange={(e) => setBulkMonthlyLimit(Number(e.target.value))}
                      className="h-11 rounded-2xl bg-muted/40 border-slate-200 font-bold text-xs"
                    />
                  </div>
                </div>
              </div>

              <DialogFooter className="pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setOpen(false)}
                  className="rounded-2xl font-bold h-11 px-5"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  onClick={handleSaveBulk}
                  disabled={isSubmitting}
                  className="h-11 px-8 rounded-2xl font-black uppercase tracking-wider text-xs shadow-lg bg-blue-700 hover:bg-blue-800 text-white gap-2"
                >
                  {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                  Apply Standard Quotas
                </Button>
              </DialogFooter>
            </TabsContent>
          </Tabs>
        </div>
      </DialogContent>
    </Dialog>
  );
}
