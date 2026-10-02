
'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import type { Salary, Employee, EmployeeGroup } from '@/lib/types';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Input } from '@/components/ui/input';
import { format } from 'date-fns';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { SalaryTable, GroupEvidenceHub, getAuditStatus } from './full-review-tab';
import { ShieldCheck, CheckCircle2, Search, ChevronRight, RefreshCw, Send, Undo, Trash2, AlertTriangle } from 'lucide-react';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuCheckboxItem, DropdownMenuLabel, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { ScrollArea } from '@/components/ui/scroll-area';
import { cn } from '@/lib/utils';

import { sendSalaryRejectionNotificationAction, sendPayrollBatchDisbursalNotificationAction } from '@/app/actions';

export default function ApprovalsTab({ navigateToTab, onRowClick, selectedRowId }: { navigateToTab: (tab: string) => void; onRowClick?: (id: string) => void; selectedRowId?: string | null; }) {
  const { salaries, employees, allUsers, deleteSalary, updateSalaryStatus, employeeGroups, currentUserRole, currentUser, currentUserProfile, executeSecureAction, salaryStructures } = useData();
  const { toast } = useToast();
  const [searchQuery, setSearchQuery] = React.useState('');
  const [selectedEmployeeIds, setSelectedEmployeeIds] = React.useState<string[]>([]);
  const [matchFilter, setMatchFilter] = React.useState<'all' | 'matched' | 'mismatched'>('all');
  
  const today = new Date();
  const prevMonthDate = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  const [startMonth, setStartMonth] = React.useState<number>(prevMonthDate.getMonth() + 1);
  const [endMonth, setEndMonth] = React.useState<number>(today.getMonth() + 1); 
  const [year, setYear] = React.useState<number>(today.getFullYear());
  const [groupFilter, setGroupFilter] = React.useState('all');

  const isAdmin = currentUserRole === 'admin';
  const isBranch = currentUserRole === 'branch';

  const getEmployee = (employeeId: string) => (employees || []).find(e => e.id === employeeId);

  const sortedGroups = React.useMemo(() => [...(employeeGroups || [])].sort((a,b) => (Number(a.srNo) || 999) - (Number(b.srNo) || 999)), [employeeGroups]);

  const branchSalariesBase = React.useMemo(() => (salaries || []).sort((a, b) => (Number(getEmployee(a.employeeId)?.srNo) || 9999) - (Number(getEmployee(b.employeeId)?.srNo) || 9999)), [salaries, employees]);

  const checkMismatch = React.useCallback((salary: Salary) => {
    const emp = getEmployee(salary.employeeId);
    const prevMonth = salary.month === 1 ? 12 : salary.month - 1;
    const prevYear = salary.month === 1 ? salary.year - 1 : salary.year;
    const prevSal = (salaries || []).find(s => s.employeeId === salary.employeeId && s.month === prevMonth && s.year === prevYear && s.status === 'approved');
    const auditState = getAuditStatus(salary, prevSal, emp, salaryStructures);
    const isNetDiff = prevSal ? Math.round(Number(salary.netSalary) || 0) !== Math.round(Number(prevSal.netSalary) || 0) : false;
    return auditState.status === 'UNMATCHED' || auditState.status === 'SUSPECTED' || isNetDiff;
  }, [salaries, getEmployee, salaryStructures]);

  const matchCounts = React.useMemo(() => {
    let matched = 0;
    let mismatched = 0;
    for (const s of branchSalariesBase) {
      if (checkMismatch(s)) mismatched++;
      else matched++;
    }
    return { all: branchSalariesBase.length, matched, mismatched };
  }, [branchSalariesBase, checkMismatch]);

  const filteredSalaries = React.useMemo(() => {
    let results = branchSalariesBase;
    if (currentUserRole !== 'admin') {
      results = results.filter(s => (currentUserProfile?.branchId && s.branchId === currentUserProfile.branchId) || s.createdBy === currentUser?.uid);
    }
    
    results = results.filter(s => {
      const salaryDate = new Date(s.year, s.month - 1);
      const rangeStart = new Date(year, startMonth - 1);
      const rangeEnd = new Date(year, endMonth - 1);
      return salaryDate >= rangeStart && salaryDate <= rangeEnd;
    });

    if (groupFilter !== 'all') {
      let filteredEmps = employees || [];
      if (groupFilter === 'unassigned') filteredEmps = filteredEmps.filter(e => !e.groupId);
      else filteredEmps = filteredEmps.filter(e => e.groupId === groupFilter);
      const ids = new Set(filteredEmps.map(e => e.id));
      results = results.filter(salary => ids.has(salary.employeeId));
    }

    if (selectedEmployeeIds.length > 0) {
      results = results.filter(s => selectedEmployeeIds.includes(s.employeeId));
    }

    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      results = results.filter(salary => { const emp = getEmployee(salary.employeeId); return emp?.name.toLowerCase().includes(q) || emp?.srNo?.toString().includes(q); });
    }

    if (matchFilter === 'matched') {
      results = results.filter(s => !checkMismatch(s));
    } else if (matchFilter === 'mismatched') {
      results = results.filter(s => checkMismatch(s));
    }

    return results;
  }, [branchSalariesBase, searchQuery, employees, groupFilter, startMonth, endMonth, year, selectedEmployeeIds, currentUser, currentUserRole, matchFilter, checkMismatch]);
  
  const submittedSalaries = React.useMemo(() => filteredSalaries.filter(s => s.status === 'submitted'), [filteredSalaries]);
  const approvedSalaries = React.useMemo(() => filteredSalaries.filter(s => s.status === 'approved'), [filteredSalaries]);

  const handleAction = async (salaryId: string, action: string, reason?: string) => {
    try {
      if (action === 'retract') {
        await updateSalaryStatus(salaryId, 'draft');
        toast({ title: 'Retracted to Drafts' });
      } else if (action === 'delete') {
        await deleteSalary(salaryId);
        toast({ title: 'Salary Record Deleted' });
      } else if (action === 'approve') {
        if (!isAdmin) throw new Error("Administrative clearance required to authorize salary.");
        const sal = (salaries || []).find(s => s.id === salaryId);
        const emp = sal ? getEmployee(sal.employeeId) : null;
        await executeSecureAction(
          'payrollSalaryDisbursal',
          {
            title: 'Salary Authorization Security Check',
            description: `Authorizing salary release for ${emp?.name || 'employee'} (${sal?.month || ''}/${sal?.year || ''}).`,
          },
          async () => {
            await updateSalaryStatus(salaryId, 'approved');
            const targetEmail = emp?.officialEmail || emp?.personalEmail || emp?.email;
            sendPayrollBatchDisbursalNotificationAction({
              monthName: format(new Date(2000, (sal?.month || 1) - 1, 1), 'MMMM'),
              year: sal?.year || new Date().getFullYear(),
              totalStaff: 1,
              totalNetSalary: Number(sal?.netSalary) || 0,
              sanctionedBy: (currentUserProfile as any)?.displayName || currentUser?.displayName || 'Administrator',
              branchName: currentUserProfile?.branchId || 'Central Administrative Branch',
              recipientEmail: targetEmail || 'babaajapalsingh@gmail.com',
            }).catch(err => console.warn('[Payroll Disbursal Email Notice]:', err));
            toast({ title: 'Salary Approved', description: 'Salary record has been officially authorized.' });
          }
        );
      } else if (action === 'reject') {
        const sal = (salaries || []).find(s => s.id === salaryId);
        const emp = sal ? (employees || []).find(e => e.id === sal.employeeId) : null;
        await updateSalaryStatus(salaryId, 'draft');

        const linkedUser = allUsers?.find(u => 
          (emp?.id && u.employeeId === emp.id) || 
          ((emp as any)?.userId && u.uid === (emp as any)?.userId) || 
          (emp?.name && u.name?.trim().toLowerCase() === emp.name?.trim().toLowerCase())
        );
        const targetEmail = emp?.officialEmail || emp?.personalEmail || emp?.email || linkedUser?.email;
        if (targetEmail && sal && emp) {
          try {
            await sendSalaryRejectionNotificationAction({
              employeeName: emp.name,
              employeeCode: String(emp.srNo || 'N/A'),
              recipientEmail: targetEmail,
              month: sal.month,
              year: sal.year,
              netSalary: Number(sal.netSalary) || 0,
              reason: reason || 'Discrepancy identified during payroll audit. Sent back to drafts for correction.',
              reviewerName: currentUserProfile?.displayName || currentUser?.displayName || 'Institutional Audit Desk',
              branchName: currentUserProfile?.branchId || 'Institutional Branch',
            });
          } catch (mailErr) {
            console.warn('Salary rejection email notice:', mailErr);
          }
        }
        toast({
          variant: 'destructive',
          title: 'Salary Draft Rejected',
          description: `Sent back to drafts${targetEmail ? ` & rejection email sent to ${emp?.name}` : ''}.`,
        });
      }
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Error', description: e.message });
    }
  };
  
  const selectedGroup = React.useMemo(() => (employeeGroups || []).find(g => g.id === groupFilter), [employeeGroups, groupFilter]);

  // CRITICAL: Ensure 'approve', 'reject', and 'hold' are strictly for 'admin' role. Branch is a submitter, not approver.
  const approvalActions = isAdmin 
    ? ['preview', 'approve', 'reject', 'hold'] 
    : (isBranch ? ['preview', 'retract'] : ['retract']);

  return (
    <div className="space-y-10 text-slate-900">
        <Card className="rounded-[2.5rem] border-none shadow-xl overflow-hidden text-slate-900">
        <CardHeader className="bg-primary/5 border-b py-8 px-10 text-slate-900">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6 text-slate-900">
                <div>
                  <CardTitle className="text-2xl font-black tracking-tight text-slate-900">Salary Authorization & Audit Queue</CardTitle>
                  <p className="text-xs text-muted-foreground font-medium mt-1">Review submitted salary batches with one-click Matched vs Mismatch audit validation.</p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                    {/* Matched vs Mismatched Toggle */}
                    <div className="flex items-center gap-1 p-1 bg-white/80 dark:bg-slate-800/80 rounded-2xl border shadow-sm">
                      <button
                        type="button"
                        onClick={() => setMatchFilter('all')}
                        className={cn(
                          "px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all",
                          matchFilter === 'all'
                            ? "bg-slate-900 text-white shadow-sm"
                            : "text-slate-600 hover:text-slate-900 dark:text-slate-400"
                        )}
                      >
                        All ({matchCounts.all})
                      </button>
                      <button
                        type="button"
                        onClick={() => setMatchFilter('matched')}
                        className={cn(
                          "px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all flex items-center gap-1",
                          matchFilter === 'matched'
                            ? "bg-emerald-600 text-white shadow-sm"
                            : "text-emerald-700 hover:text-emerald-900 dark:text-emerald-400"
                        )}
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        Matched ({matchCounts.matched})
                      </button>
                      <button
                        type="button"
                        onClick={() => setMatchFilter('mismatched')}
                        className={cn(
                          "px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all flex items-center gap-1",
                          matchFilter === 'mismatched'
                            ? "bg-rose-600 text-white shadow-sm"
                            : "text-rose-700 hover:text-rose-900 dark:text-rose-400"
                        )}
                      >
                        <AlertTriangle className="h-3 w-3" />
                        Mismatched ({matchCounts.mismatched})
                      </button>
                    </div>

                    {selectedGroup && <GroupEvidenceHub group={selectedGroup} />}
                </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-6 pt-8 text-slate-900">
                <div className="grid gap-2 lg:col-span-2 text-slate-900">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Period Range</Label>
                    <div className="flex gap-2 text-slate-900">
                        <Select value={String(startMonth)} onValueChange={v => setStartMonth(Number(v))}>
                            <SelectTrigger className="h-11 rounded-2xl bg-white border-none shadow-inner font-bold flex-1 text-slate-900"><SelectValue /></SelectTrigger>
                            <SelectContent className="rounded-2xl shadow-2xl text-slate-900">
                                {Array.from({length:12}, (_,i)=>i+1).map(m=>(<SelectItem key={m} value={String(m)} className="font-bold">{format(new Date(2000,m-1,1), 'MMMM')}</SelectItem>))}
                            </SelectContent>
                        </Select>
                        <Select value={String(endMonth)} onValueChange={v => setEndMonth(Number(v))}>
                            <SelectTrigger className="h-11 rounded-2xl bg-white border-none shadow-inner font-bold flex-1 text-slate-900"><SelectValue /></SelectTrigger>
                            <SelectContent className="rounded-2xl shadow-2xl text-slate-900">
                                {Array.from({length:12}, (_,i)=>i+1).map(m=>(<SelectItem key={m} value={String(m)} className="font-bold" disabled={m < startMonth}>{format(new Date(2000,m-1,1), 'MMMM')}</SelectItem>))}
                            </SelectContent>
                        </Select>
                        <Select value={String(year)} onValueChange={v => setYear(Number(v))}>
                            <SelectTrigger className="h-11 rounded-2xl bg-white border-none shadow-inner font-bold w-24 text-slate-900"><SelectValue /></SelectTrigger>
                            <SelectContent className="rounded-2xl shadow-2xl text-slate-900">{[2024, 2025, 2026].map(y=><SelectItem key={y} value={String(y)} className="font-bold">{y}</SelectItem>)}</SelectContent>
                        </Select>
                    </div>
                </div>
                <div className="grid gap-2 text-slate-900">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Staff Precision</Label>
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="outline" className="h-11 rounded-2xl bg-white border-none font-bold shadow-inner justify-between px-4 text-slate-900">
                                {selectedEmployeeIds.length === 0 ? "All Staff" : `${selectedEmployeeIds.length} Selected`}
                                <ChevronRight className="h-4 w-4 opacity-50 ml-2" />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent className="w-72 rounded-2xl shadow-2xl text-slate-900" align="start">
                            <DropdownMenuLabel className="text-[10px] font-black uppercase">Institutional Registry</DropdownMenuLabel>
                            <div className="p-2 flex gap-1">
                                <Button variant="ghost" size="sm" className="flex-1 text-[9px] font-black uppercase h-7" onClick={() => setSelectedEmployeeIds(employees.map(e => e.id))}>Select All</Button>
                                <Button variant="ghost" size="sm" className="flex-1 text-[9px] font-black uppercase h-7" onClick={() => setSelectedEmployeeIds([])}>Clear</Button>
                            </div>
                            <DropdownMenuSeparator />
                            <ScrollArea className="h-64 text-slate-900">
                                {employees.map(e => (
                                    <DropdownMenuCheckboxItem 
                                        key={e.id} 
                                        checked={selectedEmployeeIds.includes(e.id)} 
                                        onCheckedChange={checked => checked ? setSelectedEmployeeIds(p => [...p, e.id]) : setSelectedEmployeeIds(p => p.filter(id => id !== e.id))}
                                        className="font-bold text-xs text-slate-900"
                                    >
                                        {e.srNo}. {e.name}
                                    </DropdownMenuCheckboxItem>
                                ))}
                            </ScrollArea>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
                <div className="grid gap-2 text-slate-900">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Department</Label>
                    <Select onValueChange={setGroupFilter} value={groupFilter}>
                        <SelectTrigger className="h-11 rounded-2xl bg-white border-none shadow-inner font-bold text-slate-900"><SelectValue placeholder="All" /></SelectTrigger>
                        <SelectContent className="rounded-2xl shadow-2xl text-slate-900">
                            <SelectItem value="all" className="font-bold">Institutional (All)</SelectItem>
                            {sortedGroups.map(g => (<SelectItem key={g.id} value={g.id} className="font-bold">{g.name}</SelectItem>))}
                        </SelectContent>
                    </Select>
                </div>
                <div className="grid gap-2 text-slate-900">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Search</Label>
                    <div className="relative text-slate-900">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <Input placeholder="Search..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="h-11 pl-10 rounded-2xl bg-white border-none shadow-inner font-bold text-slate-900" />
                    </div>
                </div>
            </div>
        </CardHeader>
        <CardContent className="p-0 text-slate-900">
            <Accordion type="multiple" defaultValue={['pending-approval']} className="w-full text-slate-900">
                <AccordionItem value="pending-approval" className="border-none text-slate-900">
                    <AccordionTrigger className="px-8 py-6 hover:bg-muted/10 transition-all border-b text-slate-900"><div className='flex items-center gap-3'><div className="h-10 w-10 rounded-xl bg-amber-100 flex items-center justify-center text-amber-700 shadow-inner"><RefreshCw className="h-5 w-5" /></div><div className="text-left"><h3 className='text-xl font-black tracking-tight text-slate-900'>Queue: Pending Audit</h3></div><Badge variant="secondary" className="ml-4 bg-amber-500 text-white font-black h-6">{submittedSalaries.length}</Badge></div></AccordionTrigger>
                    <AccordionContent className="p-8 text-slate-900"><SalaryTable salaries={submittedSalaries} allSalaries={salaries} getEmployee={getEmployee} onAction={handleAction as any} actions={approvalActions} showCreatedBy={false} onRowClick={onRowClick} selectedRowId={selectedRowId} /></AccordionContent>
                </AccordionItem>
                <AccordionItem value="approved" className="border-none text-slate-900">
                    <AccordionTrigger className="px-8 py-6 hover:bg-muted/10 transition-all border-b text-slate-900"><div className='flex items-center gap-3'><div className="h-10 w-10 rounded-xl bg-green-100 flex items-center justify-center text-green-700 shadow-inner"><CheckCircle2 className="h-5 w-5" /></div><div className="text-left"><h3 className='text-xl font-black tracking-tight text-slate-900'>Disbursement Ledger</h3></div><Badge className="ml-4 bg-green-600 text-white font-black h-6">{approvedSalaries.length}</Badge></div></AccordionTrigger>
                    <AccordionContent className="p-8 text-slate-900"><SalaryTable salaries={approvedSalaries} allSalaries={salaries} getEmployee={getEmployee} onAction={() => {}} actions={['preview'] as any} showCreatedBy={false} onRowClick={onRowClick} selectedRowId={selectedRowId} /></AccordionContent>
                </AccordionItem>
            </Accordion>
        </CardContent>
        </Card>
    </div>
  );
}
