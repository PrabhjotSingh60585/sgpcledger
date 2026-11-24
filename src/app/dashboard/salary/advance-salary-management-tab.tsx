'use client';

import * as React from 'react';
import AttendanceAndSalaryReviewTab from './attendance-and-salary-review-tab';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
import { format } from 'date-fns';
import { 
  ShieldCheck, 
  ShieldAlert, 
  Check, 
  X, 
  HandCoins, 
  PlusCircle, 
  Lock, 
  AlertCircle,
  Clock,
  UserCheck
} from 'lucide-react';
import { isSalaryAdvance, canApproveSalaryAdvance, IADESGPC_ADMIN_EMAIL } from '@/lib/salary-advance-rules';
import { AddAdvanceRequestDialog } from '@/components/advances/add-advance-request-dialog';
import type { Advance } from '@/lib/types';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

export default function AdvanceSalaryManagementTab() {
  const { advances, parties, currentUser, currentUserProfile, updateAdvance, deleteAdvance, allUsers, currentBranchId } = useData();
  const { toast } = useToast();

  const auth = React.useMemo(() => {
    return canApproveSalaryAdvance(currentUser, currentUserProfile);
  }, [currentUser, currentUserProfile]);

  // Find budget head matching Salary or Staff
  const salaryBudgetHead = React.useMemo(() => {
    return parties?.find(p => 
      p.name.toLowerCase().includes('salary') || 
      p.name.toLowerCase().includes('staff advance') ||
      p.name.toLowerCase().includes('staff')
    );
  }, [parties]);

  // Filter all salary advance requests
  const salaryAdvances = React.useMemo(() => {
    if (!advances) return [];
    return advances
      .filter(a => isSalaryAdvance(a, parties))
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [advances, parties]);

  const pendingSalaryAdvances = React.useMemo(() => {
    return salaryAdvances.filter(a => ['draft', 'in_summary', 'pending', 'submitted'].includes(String(a.status || '').toLowerCase()));
  }, [salaryAdvances]);

  const approvedSalaryAdvances = React.useMemo(() => {
    return salaryAdvances.filter(a => ['approved', 'disbursed'].includes(String(a.status || '').toLowerCase()));
  }, [salaryAdvances]);

  const handleApprove = async (advance: Advance) => {
    if (!auth.allowed) {
      toast({
        variant: 'destructive',
        title: 'Authorization Required',
        description: `Salary advances can only be approved by Central Admin (${IADESGPC_ADMIN_EMAIL}).`,
      });
      return;
    }

    try {
      await updateAdvance(advance.id, advance.userId, { 
        status: 'Approved', 
        approvedAmount: advance.amount 
      });
      toast({
        title: 'Salary Advance Sanctioned',
        description: `Advance of ${currencyFormatter.format(advance.amount)} has been approved by Central Admin (${IADESGPC_ADMIN_EMAIL}).`,
      });
    } catch (e: any) {
      toast({
        variant: 'destructive',
        title: 'Approval Failed',
        description: e.message || 'Could not approve advance.',
      });
    }
  };

  const handleReject = async (advance: Advance) => {
    try {
      await deleteAdvance(advance.id, advance.userId);
      toast({
        variant: 'destructive',
        title: 'Advance Rejected',
        description: 'Salary advance requisition has been rejected and deleted.',
      });
    } catch (e) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Could not reject advance.',
      });
    }
  };

  const getUserDisplayName = (userId: string) => {
    const u = allUsers?.find(user => user.uid === userId);
    return u?.displayName || u?.email || userId;
  };

  return (
    <div className="space-y-8">
      {/* 1. Policy & Authorization Status Banner */}
      <Card className="rounded-[2.5rem] border-2 border-indigo-200/60 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white shadow-2xl overflow-hidden relative">
        <div className="absolute top-0 right-0 w-80 h-80 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />
        <CardHeader className="p-8 md:p-10 pb-6 relative z-10">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-2xl bg-indigo-500/20 text-indigo-400 flex items-center justify-center border border-indigo-500/30">
                  <HandCoins className="h-5 w-5" />
                </div>
                <Badge className="bg-indigo-500/20 text-indigo-200 border-indigo-400/30 uppercase text-[10px] font-black tracking-widest px-3 py-1">
                  Financial Governance Protocol
                </Badge>
              </div>
              <CardTitle className="text-2xl md:text-3xl font-black tracking-tight text-white">
                Staff Salary Advance Authorization Desk
              </CardTitle>
              <CardDescription className="text-slate-300 text-xs md:text-sm max-w-3xl leading-relaxed">
                Under SGPC Institutional Financial Rules, all staff and employee salary advances are subject to strict administrative audit. 
                <span className="font-bold text-amber-300 ml-1">
                  Salary advances can strictly only be sanctioned and approved by Central Admin ({IADESGPC_ADMIN_EMAIL}).
                </span>
              </CardDescription>
            </div>

            <div className="shrink-0 flex flex-col items-start md:items-end gap-3">
              {auth.allowed ? (
                <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 shadow-inner">
                  <ShieldCheck className="h-5 w-5 text-emerald-400" />
                  <div className="text-left">
                    <p className="text-[10px] uppercase font-black tracking-wider text-emerald-200">Authorized Officer</p>
                    <p className="text-xs font-bold text-emerald-300">Central Admin ({IADESGPC_ADMIN_EMAIL})</p>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-200 shadow-inner">
                  <ShieldAlert className="h-5 w-5 text-amber-400" />
                  <div className="text-left">
                    <p className="text-[10px] uppercase font-black tracking-wider text-amber-300">Approval Authority</p>
                    <p className="text-xs font-bold text-amber-200">Restricted to Admin ({IADESGPC_ADMIN_EMAIL})</p>
                  </div>
                </div>
              )}

              <AddAdvanceRequestDialog 
                preselectedBudgetHeadId={salaryBudgetHead?.id}
                trigger={
                  <Button className="rounded-xl font-bold gap-2 shadow-lg bg-indigo-600 hover:bg-indigo-500 text-white h-11 px-5">
                    <PlusCircle className="h-4 w-4" /> Request Salary Advance
                  </Button>
                }
              />
            </div>
          </div>
        </CardHeader>
      </Card>

      {/* 2. Pending Requisitions Queue */}
      <Card className="rounded-[2.5rem] border shadow-xl bg-white dark:bg-slate-900 overflow-hidden">
        <CardHeader className="p-6 md:p-8 pb-4 border-b border-slate-100 dark:border-slate-800 flex flex-row items-center justify-between">
          <div>
            <div className="flex items-center gap-3">
              <Clock className="h-5 w-5 text-amber-500" />
              <CardTitle className="text-xl font-black tracking-tight text-slate-900 dark:text-white">
                Pending Salary Advance Requisitions ({pendingSalaryAdvances.length})
              </CardTitle>
            </div>
            <CardDescription className="text-xs mt-1">
              Active requisitions awaiting sanction by Central Admin ({IADESGPC_ADMIN_EMAIL}).
            </CardDescription>
          </div>
          <Badge variant="outline" className="text-xs font-black px-3 py-1">
            Total Pending: {currencyFormatter.format(pendingSalaryAdvances.reduce((sum, a) => sum + (Number(a.amount) || 0), 0))}
          </Badge>
        </CardHeader>
        <CardContent className="p-0">
          {pendingSalaryAdvances.length === 0 ? (
            <div className="p-12 text-center text-muted-foreground">
              <HandCoins className="h-10 w-10 mx-auto mb-3 opacity-30 text-amber-500" />
              <p className="text-base font-bold text-slate-700 dark:text-slate-300">No Pending Salary Advances</p>
              <p className="text-xs text-muted-foreground mt-1">All employee advance requisitions have been processed and sanctioned.</p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40 text-[11px] font-black uppercase tracking-wider">
                  <TableHead className="py-3 px-6">Requester / Employee</TableHead>
                  <TableHead className="py-3 px-6">Date</TableHead>
                  <TableHead className="py-3 px-6">Budget Head / Purpose</TableHead>
                  <TableHead className="py-3 px-6 text-right">Amount</TableHead>
                  <TableHead className="py-3 px-6 text-center">Status</TableHead>
                  <TableHead className="py-3 px-6 text-right">Administrative Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pendingSalaryAdvances.map((adv) => (
                  <TableRow key={adv.id} className="hover:bg-muted/30">
                    <TableCell className="py-4 px-6">
                      <div className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <UserCheck className="h-4 w-4 text-indigo-500" />
                        <span>{getUserDisplayName(adv.userId)}</span>
                      </div>
                      <p className="text-[10px] text-muted-foreground">Req ID: {adv.requestId || adv.id.substring(0, 8)}</p>
                    </TableCell>
                    <TableCell className="py-4 px-6 text-xs text-muted-foreground font-medium">
                      {format(new Date(adv.date), 'dd/MM/yyyy')}
                    </TableCell>
                    <TableCell className="py-4 px-6">
                      <p className="font-bold text-xs text-slate-900 dark:text-slate-100">{adv.budget}</p>
                      <p className="text-[11px] text-muted-foreground">{adv.description}</p>
                    </TableCell>
                    <TableCell className="py-4 px-6 text-right font-black text-slate-900 dark:text-white font-mono text-base">
                      {currencyFormatter.format(adv.amount)}
                    </TableCell>
                    <TableCell className="py-4 px-6 text-center">
                      <Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-800 text-[10px] font-black uppercase px-2.5 py-1">
                        Pending Admin Sanction
                      </Badge>
                    </TableCell>
                    <TableCell className="py-4 px-6 text-right">
                      {auth.allowed ? (
                        <div className="flex items-center justify-end gap-2">
                          <Button 
                            size="sm" 
                            className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold h-9 px-4 rounded-xl shadow-sm gap-1.5"
                            onClick={() => handleApprove(adv)}
                          >
                            <Check className="h-3.5 w-3.5" /> Sanction
                          </Button>
                          <Button 
                            variant="destructive" 
                            size="sm" 
                            className="font-bold h-9 px-3 rounded-xl gap-1.5"
                            onClick={() => handleReject(adv)}
                          >
                            <X className="h-3.5 w-3.5" /> Reject
                          </Button>
                        </div>
                      ) : (
                        <div className="flex items-center justify-end gap-1.5 text-xs text-amber-700 font-bold bg-amber-50/80 px-3 py-1.5 rounded-xl border border-amber-200/80 w-fit ml-auto">
                          <Lock className="h-3.5 w-3.5 text-amber-600" />
                          <span>Requires Admin ({IADESGPC_ADMIN_EMAIL})</span>
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* 3. Sanctioned & Approved Advances Archive */}
      {approvedSalaryAdvances.length > 0 && (
        <Card className="rounded-[2.5rem] border shadow-md bg-white dark:bg-slate-900 overflow-hidden">
          <CardHeader className="p-6 md:p-8 pb-4 border-b border-slate-100 dark:border-slate-800 flex flex-row items-center justify-between">
            <div>
              <div className="flex items-center gap-3">
                <ShieldCheck className="h-5 w-5 text-emerald-500" />
                <CardTitle className="text-lg font-black tracking-tight text-slate-900 dark:text-white">
                  Sanctioned Salary Advances ({approvedSalaryAdvances.length})
                </CardTitle>
              </div>
              <CardDescription className="text-xs mt-0.5">
                Staff advances successfully approved by Central Admin ({IADESGPC_ADMIN_EMAIL}).
              </CardDescription>
            </div>
            <Badge className="bg-emerald-100 text-emerald-800 border-none font-black text-xs px-3 py-1">
              Sanctioned Total: {currencyFormatter.format(approvedSalaryAdvances.reduce((sum, a) => sum + (Number(a.approvedAmount || a.amount) || 0), 0))}
            </Badge>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/30 text-[10px] font-black uppercase tracking-wider">
                  <TableHead className="py-2.5 px-6">Requester</TableHead>
                  <TableHead className="py-2.5 px-6">Date</TableHead>
                  <TableHead className="py-2.5 px-6">Budget / Purpose</TableHead>
                  <TableHead className="py-2.5 px-6 text-right">Sanctioned Amount</TableHead>
                  <TableHead className="py-2.5 px-6 text-right">Recovered / Adjusted</TableHead>
                  <TableHead className="py-2.5 px-6 text-right">Running Balance</TableHead>
                  <TableHead className="py-2.5 px-6 text-center">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {approvedSalaryAdvances.map((adv) => {
                  const balance = (adv.approvedAmount || adv.amount) - (adv.adjustedAmount || 0);
                  return (
                    <TableRow key={adv.id} className="hover:bg-muted/20">
                      <TableCell className="py-3 px-6 font-bold text-xs text-slate-900 dark:text-white">
                        {getUserDisplayName(adv.userId)}
                      </TableCell>
                      <TableCell className="py-3 px-6 text-xs text-muted-foreground font-medium">
                        {format(new Date(adv.date), 'dd/MM/yyyy')}
                      </TableCell>
                      <TableCell className="py-3 px-6 text-xs">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">{adv.budget}</span>
                        {adv.description && <span className="text-muted-foreground block text-[10px]">{adv.description}</span>}
                      </TableCell>
                      <TableCell className="py-3 px-6 text-right font-bold text-xs font-mono">
                        {currencyFormatter.format(adv.approvedAmount || adv.amount)}
                      </TableCell>
                      <TableCell className="py-3 px-6 text-right font-bold text-xs font-mono text-muted-foreground">
                        {currencyFormatter.format(adv.adjustedAmount || 0)}
                      </TableCell>
                      <TableCell className="py-3 px-6 text-right font-black text-xs font-mono text-amber-600">
                        {currencyFormatter.format(balance)}
                      </TableCell>
                      <TableCell className="py-3 px-6 text-center">
                        <Badge className="bg-emerald-500 text-white text-[9px] font-black uppercase px-2 py-0.5 border-none">
                          Sanctioned by Admin
                        </Badge>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {/* 4. Multi-Month Reports */}
      <Card className="rounded-[2.5rem] border shadow-xl bg-white dark:bg-slate-900 overflow-hidden">
        <Accordion type="multiple" defaultValue={['reports']} className="w-full">
          <AccordionItem value="reports" className="border-none">
            <AccordionTrigger className="px-8 py-6 hover:no-underline">
              <div className="text-left">
                <h3 className="text-lg font-black tracking-tight text-slate-900 dark:text-white">
                  Multi-Month Salary & Attendance Analytical Reports
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Cross-month payroll reconciliation and institutional salary registers.
                </p>
              </div>
            </AccordionTrigger>
            <AccordionContent className="px-8 pb-8 pt-2">
              <AttendanceAndSalaryReviewTab />
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </Card>
    </div>
  );
}
