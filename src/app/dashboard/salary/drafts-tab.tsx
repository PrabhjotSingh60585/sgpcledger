'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import type { Salary, UserProfile, Employee, AdvanceProof } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Trash2, Send, ArrowRight, Upload, Camera, FileText, CheckCircle2, Search, FileSearch, ChevronRight, RefreshCw, Landmark, FileSpreadsheet, Zap, Download } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { exportSalariesToExcel, exportSalariesToPdf } from '@/lib/salary-export-helpers';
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
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { SalaryTable, GroupEvidenceHub } from './full-review-tab';
import { format } from 'date-fns';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuCheckboxItem, DropdownMenuLabel, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { ScrollArea } from '@/components/ui/scroll-area';
import { ImportSalaryDialog } from '@/components/salary/import-salary-dialog';
import { DraftSalaryOverrideDialog } from '@/components/salary/draft-salary-override-dialog';
import { StatutoryPaymentDialog } from '@/components/salary/statutory-payment-dialog';
import { AttendanceSpreadsheetDialog } from '@/components/salary/attendance-spreadsheet-dialog';

import { dispatchSalaryStatusUpdateEmailAction } from '@/app/actions';

export default function DraftsTab({ onEdit, onRowClick, selectedRowId }: { onEdit?: (salaryId: string) => void; onRowClick?: (id: string) => void; selectedRowId?: string | null; }) {
  const { salaries, employees, currentUser, deleteSalary, updateSalaryStatus, currentUserRole, employeeGroups, deleteAllDraftSalaries, submitAllDraftsForApproval, currentUserProfile, getUserName, updateAllDraftsToReview, allUsers } = useData();
  const { toast } = useToast();
  const [groupFilter, setGroupFilter] = React.useState('all');
  const [searchQuery, setSearchQuery] = React.useState('');
  const [selectedEmployeeIds, setSelectedEmployeeIds] = React.useState<string[]>([]);
  const [overrideSalaryId, setOverrideSalaryId] = React.useState<string | null>(null);
  const [statutoryDialogOpen, setStatutoryDialogOpen] = React.useState(false);
  const [spreadsheetOpen, setSpreadsheetOpen] = React.useState(false);
  const isAdmin = currentUserRole === 'admin';

  const today = new Date();
  const prevMonthDate = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  const [startMonth, setStartMonth] = React.useState<number>(prevMonthDate.getMonth() + 1);
  const [endMonth, setEndMonth] = React.useState<number>(today.getMonth() + 1); 
  const [year, setYear] = React.useState<number>(today.getFullYear());

  const getEmployee = (employeeId: string) => {
    return (employees || []).find(e => e.id === employeeId);
  };
  
  const userSalaries = React.useMemo(() => {
    let records = (salaries || []).filter(s => {
        const salaryDate = new Date(s.year, s.month - 1);
        const rangeStart = new Date(year, startMonth - 1);
        const rangeEnd = new Date(year, endMonth - 1);
        const isCorrectPeriod = salaryDate >= rangeStart && salaryDate <= rangeEnd;
        const isDraft = s.status === 'draft' || s.status === 'review';
        return isCorrectPeriod && isDraft;
    });

    const isBabaAjapal = (currentUser?.email?.toLowerCase() === 'babaajapalsingh@gmail.com') || (currentUserProfile?.email?.toLowerCase() === 'babaajapalsingh@gmail.com');
    if (currentUserRole !== 'admin' || isBabaAjapal) {
      records = records.filter(s => 
        (currentUserProfile?.branchId && s.branchId === currentUserProfile.branchId) ||
        s.createdBy === currentUser?.uid ||
        (isBabaAjapal && (s.branchId === 'babaajapalsingh@gmail.com' || s.createdBy === currentUser?.uid))
      );
    }
    
    if (groupFilter !== 'all') {
        const groupEmployeeIds = (employees || [])
          .filter(e => groupFilter === 'unassigned' ? !e.groupId : e.groupId === groupFilter)
          .map(e => e.id);
        records = records.filter(s => groupEmployeeIds.includes(s.employeeId));
    }

    if (selectedEmployeeIds.length > 0) {
        records = records.filter(s => selectedEmployeeIds.includes(s.employeeId));
    }

    if (searchQuery) {
        const q = searchQuery.toLowerCase();
        records = records.filter(s => {
            const emp = getEmployee(s.employeeId);
            return emp?.name.toLowerCase().includes(q) || emp?.srNo?.toString().includes(q);
        });
    }

    return records.sort((a,b) => (getEmployee(a.employeeId)?.srNo || 9999) - (getEmployee(b.employeeId)?.srNo || 9999));
  }, [salaries, groupFilter, employees, searchQuery, startMonth, endMonth, year, selectedEmployeeIds, currentUserRole, currentUser, currentUserProfile]);

  const handleExportExcel = () => {
    if (!userSalaries.length) {
      toast({ variant: 'destructive', title: 'No Records', description: 'No draft salary records to export.' });
      return;
    }
    const periodText = `${format(new Date(year, startMonth - 1, 1), 'MMMM yyyy')}${startMonth !== endMonth ? ` - ${format(new Date(year, endMonth - 1, 1), 'MMMM yyyy')}` : ''}`;
    exportSalariesToExcel(userSalaries, employees, employeeGroups, {
      title: 'Draft Salary Register',
      filename: `Draft_Salaries_${year}_M${startMonth}_to_M${endMonth}`,
      periodText,
      branchName: currentUserProfile?.branchName || currentUserProfile?.displayName || 'Branch Desk',
      statusType: 'Draft',
    });
    toast({ title: 'Excel Exported', description: 'Draft salary spreadsheet downloaded successfully.' });
  };

  const handleExportPdf = () => {
    if (!userSalaries.length) {
      toast({ variant: 'destructive', title: 'No Records', description: 'No draft salary records to export.' });
      return;
    }
    const periodText = `${format(new Date(year, startMonth - 1, 1), 'MMMM yyyy')}${startMonth !== endMonth ? ` - ${format(new Date(year, endMonth - 1, 1), 'MMMM yyyy')}` : ''}`;
    exportSalariesToPdf(userSalaries, employees, employeeGroups, {
      title: 'Preliminary Salary Bill (Draft Estimate)',
      filename: `Draft_Salaries_${year}_M${startMonth}_to_M${endMonth}`,
      periodText,
      branchName: currentUserProfile?.branchName || currentUserProfile?.displayName || 'Branch Desk',
      statusType: 'Draft',
    });
    toast({ title: 'PDF Exported', description: 'Draft salary PDF bill downloaded successfully.' });
  };

  const handleAction = async (salaryId: string, action: string, reason?: string) => {
    try {
        if (action === 'override') {
            setOverrideSalaryId(salaryId);
            return;
        } else if (action === 'edit' && onEdit) {
            onEdit(salaryId);
        } else if (action === 'submit') {
            await updateSalaryStatus(salaryId, 'submitted');
            toast({ title: 'Submitted', description: 'Salary has been sent for audit.' });
        } else if (action === 'delete') {
            await deleteSalary(salaryId);
            toast({ title: 'Success', description: 'Salary record deleted.'});
        }
    } catch (e: any) {
        toast({ variant: 'destructive', title: 'Error', description: e.message || 'Action failed.' });
    }
  };
  
  const selectedGroup = React.useMemo(() => employeeGroups.find(g => g.id === groupFilter), [employeeGroups, groupFilter]);

  const actions = ['override', 'edit', 'submit', 'delete'];

  const salaryToOverride = React.useMemo(() => {
    if (!overrideSalaryId) return null;
    return (salaries || []).find(s => s.id === overrideSalaryId) || null;
  }, [overrideSalaryId, salaries]);

  const employeeToOverride = React.useMemo(() => {
    if (!salaryToOverride) return null;
    return (employees || []).find(e => e.id === salaryToOverride.employeeId) || null;
  }, [salaryToOverride, employees]);

  const handleSubmitAllForApproval = async () => {
    try {
      if (!userSalaries.length) return;
      await submitAllDraftsForApproval();
      toast({ title: 'Submitted to Admin', description: 'All draft salaries have been submitted to administrator for approval.' });
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Error', description: e.message || 'Submission failed.' });
    }
  };

  const handleMoveAllToAudit = async () => {
    try {
      if (!userSalaries.length) return;
      const month = userSalaries[0].month;
      const year = userSalaries[0].year;
      const totalRecords = userSalaries.length;
      const totalNetSalary = userSalaries.reduce((sum, s) => sum + (s.netSalary || 0), 0);

      await updateAllDraftsToReview();
      toast({ title: 'Submitted', description: 'All drafts sent for audit.' });

      const branchManager = allUsers.find(u => u.role === 'branch' && u.branchId === currentUserProfile?.branchId);
      if (branchManager?.email) {
        dispatchSalaryStatusUpdateEmailAction({
          recipientEmail: branchManager.email,
          month,
          year,
          totalRecords,
          totalNetSalary,
          branchName: currentUserProfile?.branchName,
          statusText: 'Submitted for Audit Review',
          actionRequired: 'Please review and authorize the salary batch from the Salary Desk.',
          senderName: currentUserProfile?.displayName || 'HR Officer',
          recipientName: branchManager.displayName || 'Branch Manager',
        }).catch(err => console.error("Email dispatch failed:", err));
      }
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Error', description: e.message || 'Action failed.' });
    }
  };

  return (
    <Card className="rounded-[2.5rem] border-none shadow-xl overflow-hidden text-slate-900">
      <CardHeader className="bg-primary/5 border-b py-8 text-slate-900">
          <div className='flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6 text-slate-900'>
              <div>
                  <CardTitle className="text-2xl font-black tracking-tight text-slate-900">Draft Workspace</CardTitle>
                  <CardDescription className="font-medium text-sm text-slate-600">
                    Finalize branch payroll logs before institutional submission.
                  </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setStatutoryDialogOpen(true)}
                  className="h-10 rounded-2xl font-black text-xs gap-1.5 bg-gradient-to-r from-purple-700 via-indigo-700 to-slate-900 hover:from-purple-800 hover:to-indigo-800 text-white shadow-md active:scale-95 transition-all"
                >
                  <Landmark className="h-4 w-4 text-amber-300" />
                  Pay ESI, EPF & TDS
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleExportExcel}
                  disabled={userSalaries.length === 0}
                  className="h-10 rounded-2xl font-bold text-xs gap-1.5 border-emerald-600/30 text-emerald-800 bg-white hover:bg-emerald-50 shadow-xs active:scale-95 transition-all"
                >
                  <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                  Excel (.xlsx)
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleExportPdf}
                  disabled={userSalaries.length === 0}
                  className="h-10 rounded-2xl font-bold text-xs gap-1.5 border-rose-600/30 text-rose-800 bg-white hover:bg-rose-50 shadow-xs active:scale-95 transition-all"
                >
                  <FileText className="h-4 w-4 text-rose-600" />
                  PDF Bill
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setSpreadsheetOpen(true)}
                  className="h-10 rounded-2xl font-bold text-xs gap-1.5 border-emerald-300 text-emerald-800 bg-emerald-50 hover:bg-emerald-100 shadow-xs active:scale-95 transition-all"
                >
                  <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                  Formula Spreadsheet
                </Button>
                {selectedGroup && <GroupEvidenceHub group={selectedGroup} />}
                <ImportSalaryDialog
                  onImportSuccess={(importedMonth, importedYear) => {
                    setStartMonth(importedMonth);
                    setEndMonth(importedMonth);
                    setYear(importedYear);
                  }}
                />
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
                            <SelectContent className="rounded-2xl shadow-2xl text-slate-900">{[2024, 2025, 2026].map(y=><SelectItem key={y} value={String(y)}>{y}</SelectItem>)}</SelectContent>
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
                <div className="grid gap-2 text-slate-900"><Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Department</Label><Select onValueChange={setGroupFilter} value={groupFilter}><SelectTrigger className="h-11 rounded-2xl bg-white border-none shadow-inner font-bold text-slate-900"><SelectValue placeholder="Select Group" /></SelectTrigger><SelectContent className="rounded-2xl shadow-2xl text-slate-900"><SelectItem value="all" className="font-bold">Institutional (All)</SelectItem>{employeeGroups.sort((a,b)=>(a.srNo||999)-(b.srNo||999)).map(g => (<SelectItem key={g.id} value={g.id} className="font-bold">{g.name}</SelectItem>))}</SelectContent></Select></div>
                <div className="grid gap-2 text-slate-900"><Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Precision Search</Label><div className="relative text-slate-900"><Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" /><Input placeholder="Find by name..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="h-11 pl-10 rounded-2xl bg-white border-none shadow-inner font-bold text-slate-900" /></div></div>
           </div>
      </CardHeader>
      <CardContent className="p-0">
        <Accordion type="multiple" defaultValue={['drafts']} className="w-full text-slate-900">
            <AccordionItem value="drafts" className="border-none text-slate-900">
                <div className="flex items-center group text-slate-900">
                    <AccordionTrigger className="flex-1 px-8 py-6 hover:bg-muted/10 transition-all border-b text-slate-900">
                        <div className='flex items-center gap-3 text-slate-900'>
                            <div className="h-10 w-10 rounded-xl bg-slate-900 text-white flex items-center justify-center shadow-lg"><FileText className="h-5 w-5" /></div>
                            <div className="text-left"><h3 className='text-xl font-black tracking-tight text-slate-900'>Active Drafts & Review Items</h3><p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Unsubmitted logs for sorting and validation</p></div>
                            <Badge variant="outline" className="ml-4 font-black h-6 border-slate-200 text-slate-900">{userSalaries.length}</Badge>
                        </div>
                    </AccordionTrigger>
                    {userSalaries.length > 0 && (
                        <div className='flex items-center gap-2 mr-8 text-slate-900'>
                            <Button size="sm" variant="outline" onClick={handleExportExcel} className="h-10 rounded-2xl font-black text-[10px] uppercase gap-1.5 border-emerald-300 text-emerald-800 hover:bg-emerald-50">
                                <FileSpreadsheet className='h-3.5 w-3.5 text-emerald-600' /> Excel
                            </Button>
                            <Button size="sm" variant="outline" onClick={handleExportPdf} className="h-10 rounded-2xl font-black text-[10px] uppercase gap-1.5 border-rose-300 text-rose-800 hover:bg-rose-50">
                                <FileText className='h-3.5 w-3.5 text-rose-600' /> PDF
                            </Button>
                            <Button size="sm" variant="outline" onClick={handleMoveAllToAudit} className="h-10 rounded-2xl font-black text-[10px] uppercase gap-2 border-primary/20 text-primary hover:bg-primary/5">
                                <Send className='h-3.5 w-3.5' /> Move All to Audit
                            </Button>
                            <Button size="sm" onClick={handleSubmitAllForApproval} className="h-10 rounded-2xl font-black text-[10px] uppercase gap-2 bg-primary text-white shadow-md hover:bg-primary/90">
                                <Send className='h-3.5 w-3.5' /> Submit All to Admin
                            </Button>
                             <AlertDialog>
                                <AlertDialogTrigger asChild><Button variant="ghost" size="icon" className="h-10 w-10 rounded-full text-destructive hover:bg-destructive/10"><Trash2 className="h-5 w-5" /></Button></AlertDialogTrigger>
                                <AlertDialogContent className="rounded-3xl border-none shadow-2xl text-slate-900">
                                    <AlertDialogHeader>
                                        <AlertDialogTitle className="text-xl font-black">Destroy All Drafts?</AlertDialogTitle>
                                        <AlertDialogDescription className="font-medium text-sm">Permanently delete every local draft record.</AlertDialogDescription>
                                    </AlertDialogHeader>
                                    <AlertDialogFooter>
                                        <AlertDialogCancel className="rounded-2xl font-bold h-12">Cancel</AlertDialogCancel>
                                        <AlertDialogAction onClick={() => deleteAllDraftSalaries(currentUserProfile?.branchId || currentUser!.uid)} className="rounded-2xl font-black bg-destructive text-white h-12 px-8 shadow-lg">Confirm Destruction</AlertDialogAction>
                                    </AlertDialogFooter>
                                </AlertDialogContent>
                            </AlertDialog>
                        </div>
                    )}
                </div>
                <AccordionContent className="p-8 text-slate-900">
                    <SalaryTable 
                        salaries={userSalaries} 
                        allSalaries={salaries} 
                        getEmployee={getEmployee} 
                        onAction={handleAction as any}
                        actions={actions as any}
                        showCreatedBy={false} 
                        getUserName={getUserName}
                        onRowClick={onRowClick}
                        selectedRowId={selectedRowId}
                    />
                </AccordionContent>
            </AccordionItem>
        </Accordion>
      </CardContent>

      <DraftSalaryOverrideDialog
        open={overrideSalaryId !== null}
        onOpenChange={(isOpen) => {
          if (!isOpen) setOverrideSalaryId(null);
        }}
        salary={salaryToOverride}
        employee={employeeToOverride}
      />

      <StatutoryPaymentDialog
        open={statutoryDialogOpen}
        onOpenChange={setStatutoryDialogOpen}
        salaries={userSalaries}
        month={startMonth}
        year={year}
      />

      {spreadsheetOpen && (
        <AttendanceSpreadsheetDialog
          initialMonth={startMonth}
          initialYear={year}
          open={spreadsheetOpen}
          onOpenChange={setSpreadsheetOpen}
        />
      )}
    </Card>
  );
}
