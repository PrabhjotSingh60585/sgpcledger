'use client';

import { TallyPeriodMovementView } from '@/components/advances/tally-period-movement-view';
import { TallyDisbursementAuditView } from '@/components/advances/tally-disbursement-audit-view';
import { RecordAdvanceDisbursementDialog } from '@/components/advances/record-advance-disbursement-dialog';

import * as React from 'react';
import { useUser } from '@/firebase';
import { AdvancesTable } from '@/components/advances/advances-table';
import { userAdvanceLedgerColumns, adminLedgerColumns, adminAdvanceRequestColumns } from './columns';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import type { Advance, UserProfile } from '@/lib/types';
import { useData } from '@/context/data-context';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Filter, HandCoins, Search, ArrowRight, Send, Trash2, Edit, ChevronRight, X, LayoutGrid, Calendar, PlusCircle, Wallet, CalendarDays, FileDown } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { AddAdvanceRequestDialog } from '@/components/advances/add-advance-request-dialog';
import { GoogleSheetAdvanceSyncDialog } from '@/components/advances/google-sheet-advance-sync-dialog';
import { hasPermission } from '@/lib/permission-presets';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import MonthlySummaryReport from './summary-report';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { format, subMonths, isWithinInterval, startOfMonth, endOfMonth, startOfDay, endOfDay } from 'date-fns';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

export function AdvancesClient() {
    const { 
        advances: allAdvances, 
        expenses: allExpenses, 
        currentUser, 
        currentUserProfile, 
        currentUserRole, 
        safeNonAdminUsers, 
        selectedUserIdForAdmin, 
        setSelectedUserIdForAdmin, 
        getEntityName, 
        isLoading, 
        submitDraftsToSummary, 
        deleteAdvance, 
        parties, 
        currentBranchId 
    } = useData();

    const isBabaAjapal = (currentUser?.email?.toLowerCase() === 'babaajapalsingh@gmail.com') || (currentUserProfile?.email?.toLowerCase() === 'babaajapalsingh@gmail.com');
    const effectiveRole = currentUserRole || currentUserProfile?.role || 'user';
    const isAdmin = effectiveRole === 'admin';
    const isBranch = effectiveRole === 'branch';
    const canManageAdvances = hasPermission('canManageAdvances', effectiveRole, currentUserProfile?.assignedDuties);

    const [viewMode, setViewMode] = React.useState<'branch' | 'admin'>(isBabaAjapal ? 'branch' : (isAdmin ? 'admin' : 'branch'));

    // Reactively sync viewMode once role resolves from context (handles late hydration)
    React.useEffect(() => {
        if (isAdmin && !isBabaAjapal) setViewMode('admin');
    }, [isAdmin, isBabaAjapal]);
    const [globalFilter, setGlobalFilter] = React.useState('');
    const [adminActiveTab, setAdminActiveTab] = React.useState('summary');
    const [userLedgerTab, setUserLedgerTab] = React.useState('request');
    const { toast } = useToast();
    
    const [startDate, setStartDate] = React.useState<string>(format(startOfMonth(new Date()), 'yyyy-MM-dd'));
    const [endDate, setEndDate] = React.useState<string>(format(new Date(), 'yyyy-MM-dd'));
    const [summaryTargetDate, setSummaryTargetDate] = React.useState<Date | undefined>(undefined);

    const setDatePreset = (preset: 'thisMonth' | 'prevMonth' | 'quarter' | 'fiscal') => {
        const now = new Date();
        if (preset === 'thisMonth') {
            setStartDate(format(startOfMonth(now), 'yyyy-MM-dd'));
            setEndDate(format(now, 'yyyy-MM-dd'));
        } else if (preset === 'prevMonth') {
            const prev = subMonths(now, 1);
            setStartDate(format(startOfMonth(prev), 'yyyy-MM-dd'));
            setEndDate(format(endOfMonth(prev), 'yyyy-MM-dd'));
        } else if (preset === 'quarter') {
            setStartDate(format(subMonths(now, 3), 'yyyy-MM-dd'));
            setEndDate(format(now, 'yyyy-MM-dd'));
        } else if (preset === 'fiscal') {
            setStartDate('2026-04-01');
            setEndDate('2027-03-31');
        }
    };

    const advances = allAdvances || [];
    const expenses = allExpenses || [];
    const manualAdvancesLoading = isLoading || !allAdvances;
    
    const budgetHeadsAndGrants = React.useMemo(() => {
        if (!parties) return [];
        return parties.filter(p => (p.type === 'Budget Head' || p.type === 'Grant'));
    }, [parties]);

    const pendingAdminAdvances = React.useMemo(() => {
        return (advances || []).filter(a => a.status === 'IN_SUMMARY').sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    }, [advances]);

    // Immutable, downloadable archive of approved advance summaries grouped by owner and approval month.
    const approvedSummaryGroups = React.useMemo(() => {
        const groups = new Map<string, { key: string; userId: string; period: string; items: Advance[] }>();
        (advances || []).filter(a => a.status === 'Approved').forEach(a => {
            const rawDate = a.approvedAt || a.date;
            const parsed = new Date(rawDate);
            if (Number.isNaN(parsed.getTime())) return;
            const period = format(parsed, 'yyyy-MM');
            const key = `${a.userId}__${period}`;
            const existing = groups.get(key) || { key, userId: a.userId, period, items: [] };
            existing.items.push(a);
            groups.set(key, existing);
        });
        return Array.from(groups.values()).map(group => ({
            ...group,
            items: group.items.sort((a, b) => new Date(a.approvedAt || a.date).getTime() - new Date(b.approvedAt || b.date).getTime()),
            total: group.items.reduce((sum, a) => sum + (Number(a.approvedAmount ?? a.amount) || 0), 0),
        })).sort((a, b) => b.period.localeCompare(a.period) || getEntityName(a.userId).localeCompare(getEntityName(b.userId)));
    }, [advances, getEntityName]);

    const downloadApprovedAdvanceSummaryPdf = (group: { userId: string; period: string; items: Advance[]; total: number }) => {
        const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'legal' });
        const title = `APPROVED ADVANCE SUMMARY — ${getEntityName(group.userId)}`;
        const monthLabel = format(new Date(`${group.period}-01T12:00:00`), 'MMMM yyyy');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(16);
        doc.text(title, doc.internal.pageSize.getWidth() / 2, 36, { align: 'center' });
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(10);
        doc.text(`Approval period: ${monthLabel}  |  Records: ${group.items.length}  |  Total approved: INR ${group.total.toLocaleString('en-IN')}`, 36, 58);
        doc.text('Read-only archive generated from approved records. Amounts and adjustment fields are reproduced as recorded; this export does not edit or recalculate deductions.', 36, 74);
        (doc as any).autoTable({
            startY: 90,
            theme: 'grid',
            head: [['S.No', 'Request / Reference', 'Request Date', 'Budget Head', 'Purpose / Description', 'Requested (INR)', 'Approved (INR)', 'Adjusted / Recovered (INR)', 'Remaining (INR)', 'Approval Date', 'Approved By', 'Remarks']],
            body: group.items.map((a, index) => {
                const approved = Number(a.approvedAmount ?? a.amount) || 0;
                const adjusted = Number(a.adjustedAmount) || 0;
                return [
                    index + 1,
                    a.requestId || a.id,
                    a.date || '',
                    a.budget || '',
                    a.purpose || a.description || '',
                    (Number(a.amount) || 0).toLocaleString('en-IN'),
                    approved.toLocaleString('en-IN'),
                    adjusted.toLocaleString('en-IN'),
                    (approved - adjusted).toLocaleString('en-IN'),
                    a.approvedAt ? format(new Date(a.approvedAt), 'dd MMM yyyy') : '',
                    a.approvedBy || '',
                    a.remarks || '',
                ];
            }),
            styles: { fontSize: 7, cellPadding: 4, overflow: 'linebreak' },
            headStyles: { fillColor: [30, 58, 138], textColor: 255 },
            didDrawPage: () => {
                const page = (doc as any).internal.getNumberOfPages();
                doc.setFontSize(8);
                doc.text(`Page ${page} • SGPC Ledger • Read-only approved summary`, doc.internal.pageSize.getWidth() - 36, doc.internal.pageSize.getHeight() - 18, { align: 'right' });
            },
        });
        doc.save(`approved-advance-summary-${group.userId}-${group.period}.pdf`);
    };

    const handleDeleteDraft = async (advance: Advance) => {
        try {
            await deleteAdvance(advance.id, advance.userId);
            toast({ title: 'Success', description: 'Draft advance has been deleted.' });
        } catch (error) {
            toast({ variant: 'destructive', title: 'Error', description: 'Could not delete draft.' });
        }
    }
    
     const realCarryForwardBalance = React.useMemo(() => {
        const userAdvances = (allAdvances || []);
        const userExpenses = (allExpenses || []);
        
        const totalAdvanceInflow = userAdvances
            .filter(a => a.status === 'Approved' && a.bankAccountId)
            .reduce((sum, a) => sum + (a.approvedAmount || a.amount || 0), 0);
            
        const totalExpenseOutflow = userExpenses
            .filter(e => e.status === 'Approved' && e.bankAccountId)
            .reduce((sum, e) => sum + e.amount, 0);

        return totalAdvanceInflow - totalExpenseOutflow;
    }, [allAdvances, allExpenses]);
    
    const userDraftAdvances = React.useMemo(() => {
        if (!currentUser) return [];
        const targetBranch = currentBranchId || currentUserProfile?.branchId || (isBabaAjapal ? 'babaajapalsingh@gmail.com' : currentUser.uid);
        const myEmpId = currentUserProfile?.employeeId || currentUserProfile?.linkedEmployeeDocId;
        let drafts = advances.filter(a => a.status === 'Draft' && (
            a.userId === currentUser.uid ||
            (myEmpId && ((a as any).employeeId === myEmpId || a.userId === myEmpId)) ||
            a.branchId === targetBranch ||
            a.branchId === 'babaajapalsingh@gmail.com' ||
            (isBabaAjapal && (a.branchId === 'babaajapalsingh@gmail.com' || a.userId === currentUser.uid))
        ));
        return drafts.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    }, [advances, currentUser, currentBranchId, currentUserProfile, isBabaAjapal]);

    const awaitingApprovalAdvances = React.useMemo(() => {
        if (!currentUser) return [];
        const targetBranch = currentBranchId || currentUserProfile?.branchId || (isBabaAjapal ? 'babaajapalsingh@gmail.com' : currentUser.uid);
        const myEmpId = currentUserProfile?.employeeId || currentUserProfile?.linkedEmployeeDocId;
        const pendingStatuses: Advance['status'][] = ['IN_SUMMARY', 'Pending'];
        let pending = advances.filter(a => pendingStatuses.includes(a.status) && (
            a.userId === currentUser.uid ||
            (myEmpId && ((a as any).employeeId === myEmpId || a.userId === myEmpId)) ||
            a.branchId === targetBranch ||
            a.branchId === 'babaajapalsingh@gmail.com' ||
            (isBabaAjapal && (a.branchId === 'babaajapalsingh@gmail.com' || a.userId === currentUser.uid))
        ));
        return pending.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    }, [advances, currentUser, currentBranchId, currentUserProfile, isBabaAjapal]);

    const userDraftsTotal = React.useMemo(() => {
        return userDraftAdvances.reduce((acc, item) => {
            acc.amount += item.amount;
            return acc;
        }, { amount: 0 });
    }, [userDraftAdvances]);

    const displayedLedgerItems = React.useMemo(() => {
        if (!advances) return [];
        let items = (advances || []).filter(a => a.status === 'Approved');
        if (viewMode === 'branch') {
            const targetBranch = currentBranchId || currentUserProfile?.branchId || (isBabaAjapal ? 'babaajapalsingh@gmail.com' : currentUser?.uid);
            const myEmpId = currentUserProfile?.employeeId || currentUserProfile?.linkedEmployeeDocId;
            items = items.filter(a => 
                a.userId === currentUser?.uid || 
                (myEmpId && ((a as any).employeeId === myEmpId || a.userId === myEmpId)) ||
                a.branchId === targetBranch ||
                a.branchId === 'babaajapalsingh@gmail.com'
            );
        }
        
        if (startDate && endDate) {
            const start = startOfDay(new Date(startDate));
            const end = endOfDay(new Date(endDate));
            items = items.filter(a => {
                const d = new Date(a.date);
                return isWithinInterval(d, { start, end });
            });
        }

        return items.sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    }, [advances, viewMode, currentUser, currentBranchId, currentUserProfile, isBabaAjapal, startDate, endDate]);

    const approvedTotals = React.useMemo(() => {
        const approved = displayedLedgerItems.reduce((acc, item) => {
            acc.amount += item.approvedAmount || item.amount;
            acc.adjusted += item.adjustedAmount || 0;
            acc.balance += (item.approvedAmount || item.amount) - (item.adjustedAmount || 0);
            return acc;
        }, { amount: 0, adjusted: 0, balance: 0 });
        
        return approved;
    }, [displayedLedgerItems]);

    const handleViewInSummary = (advance: Advance) => {
        setSummaryTargetDate(new Date(advance.date));
        setUserLedgerTab('summary');
    };

    const handleViewAllInSummary = () => {
        if (!userDraftAdvances.length) {
            toast({ variant: 'destructive', title: 'No drafts', description: 'There are no drafts to view in a summary.' });
            return;
        }
        setSummaryTargetDate(new Date(userDraftAdvances[0].date));
        setUserLedgerTab('summary');
    };

    const usersWithAdvanceActivity = React.useMemo(() => {
        if (!isAdmin || !advances) return [];

        const userPeriodMap = new Map<string, { periods: Set<string>; latestAdvance: Date }>();
        const relevantUserAdvances = advances.filter(a => a.status === 'IN_SUMMARY');

        for (const advance of relevantUserAdvances) {
            const period = format(new Date(advance.date), 'yyyy-MM');
            const advanceDate = new Date(advance.date);
            const existingEntry = userPeriodMap.get(advance.userId);

            if (!existingEntry) {
                userPeriodMap.set(advance.userId, { periods: new Set([period]), latestAdvance: advanceDate });
            } else {
                existingEntry.periods.add(period);
                if (advanceDate > existingEntry.latestAdvance) {
                    existingEntry.latestAdvance = advanceDate;
                }
            }
        }
        
        return Array.from(userPeriodMap.entries())
            .map(([userId, { periods, latestAdvance }]) => ({ userId, periods, latestAdvance }))
            .sort((a, b) => b.latestAdvance.getTime() - a.latestAdvance.getTime());

    }, [advances, isAdmin]);
    
    const totalSummaries = React.useMemo(() => {
        if (!isAdmin) return 0;
        return usersWithAdvanceActivity.length;
    }, [usersWithAdvanceActivity, isAdmin]);

    return (
        <div className="space-y-8 animate-in fade-in duration-500 h-full overflow-y-auto custom-scrollbar">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-6">
                <div className="space-y-1 text-slate-900">
                    <div className="flex items-center gap-2 text-primary font-black uppercase tracking-[0.2em] text-[10px]">
                        <HandCoins className="h-3 w-3" />
                        Treasury Management
                    </div>
                     <h1 className="text-4xl font-black tracking-tighter md:text-5xl">
                        {viewMode === 'admin' ? 'Treasury Review' : 'Advance Center'}
                    </h1>
                    <p className="text-muted-foreground text-lg font-medium">
                        {viewMode === 'admin' ? 'Review branch requests and audit multi-month summaries.' : 'Manage your cash advance drafts and monthly reports.'}
                    </p>
                </div>
                 <div className="shrink-0 flex flex-wrap items-center gap-3">
                    {isAdmin && (
                        <div className="flex bg-muted/60 p-1 rounded-2xl border shadow-inner">
                            <Button 
                                size="sm" 
                                variant={viewMode === 'branch' ? 'default' : 'ghost'} 
                                onClick={() => setViewMode('branch')} 
                                className={cn("rounded-xl font-black text-xs px-4 h-9 shadow-none", viewMode === 'branch' && "shadow-md bg-primary text-white")}
                            >
                                Branch Operations Desk
                            </Button>
                            <Button 
                                size="sm" 
                                variant={viewMode === 'admin' ? 'default' : 'ghost'} 
                                onClick={() => setViewMode('admin')} 
                                className={cn("rounded-xl font-black text-xs px-4 h-9 shadow-none", viewMode === 'admin' && "shadow-md bg-primary text-white")}
                            >
                                Institutional Audit Desk
                            </Button>
                        </div>
                    )}
                    {isAdmin && viewMode === 'admin' && (
                        <div className="flex items-center gap-2 bg-white dark:bg-slate-900 p-1.5 rounded-2xl border shadow-sm group">
                            <div className="flex items-center gap-2 px-2">
                                <Filter className="h-4 w-4 text-muted-foreground group-hover:text-primary transition-colors" />
                                <span className="text-[10px] font-black uppercase text-muted-foreground">Branch:</span>
                            </div>
                            <Select
                                value={selectedUserIdForAdmin || 'all-users'}
                                onValueChange={(val) => setSelectedUserIdForAdmin(val === 'all-users' ? null : val)}
                            >
                                <SelectTrigger id="user-filter" className="w-[200px] border-none shadow-none h-9 bg-transparent font-bold">
                                    <SelectValue placeholder="All Branches" />
                                </SelectTrigger>
                                <SelectContent className="rounded-xl shadow-2xl border-primary/10">
                                    <SelectItem value="all-users" className="font-bold">All Branches</SelectItem>
                                    {safeNonAdminUsers.map(user => (
                                        <SelectItem key={user.uid} value={user.uid}>{user.displayName || user.email}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            {selectedUserIdForAdmin && (
                                <Button variant="ghost" size="icon" className="h-8 w-8 rounded-xl" onClick={() => setSelectedUserIdForAdmin(null)}>
                                    <X className="h-4 w-4 text-destructive" />
                                </Button>
                            )}
                        </div>
                    )}
                    {canManageAdvances && (
                        <div className="flex items-center gap-2">
                            <GoogleSheetAdvanceSyncDialog />
                            <RecordAdvanceDisbursementDialog trigger={<Button size="lg" className="rounded-2xl shadow-lg font-bold gap-2 bg-emerald-700 hover:bg-emerald-600 text-white"><Wallet className="h-4 w-4" /> Disburse Advance (Tally)</Button>} />
                            <AddAdvanceRequestDialog trigger={<Button size="lg" className="rounded-2xl shadow-lg font-bold gap-2"><PlusCircle className="h-4 w-4" /> Request Advance</Button>} />
                        </div>
                    )}
                </div>
            </div>
             
             <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
                <div className="flex flex-wrap items-center gap-4 bg-white dark:bg-slate-900 p-4 rounded-[2rem] border shadow-xl text-slate-900">
                    <div className="grid gap-1.5 px-2">
                        <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest ml-1">Search Database</Label>
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                            <Input
                                placeholder="Find requests..."
                                value={globalFilter}
                                onChange={(e) => setGlobalFilter(e.target.value)}
                                className="pl-9 h-10 bg-muted/50 border shadow-inner rounded-xl text-xs font-bold w-48"
                            />
                        </div>
                    </div>
                    <div className="grid gap-1.5 px-2 border-l">
                        <div className="flex items-center justify-between gap-4">
                            <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest ml-1">Audit window</Label>
                            <div className="flex items-center gap-1">
                                <button type="button" onClick={() => setDatePreset('thisMonth')} className="text-[9px] font-black uppercase px-2 py-0.5 rounded-lg bg-muted hover:bg-primary/10 hover:text-primary transition-colors">This Month</button>
                                <button type="button" onClick={() => setDatePreset('prevMonth')} className="text-[9px] font-black uppercase px-2 py-0.5 rounded-lg bg-muted hover:bg-primary/10 hover:text-primary transition-colors">Last Month</button>
                                <button type="button" onClick={() => setDatePreset('quarter')} className="text-[9px] font-black uppercase px-2 py-0.5 rounded-lg bg-muted hover:bg-primary/10 hover:text-primary transition-colors">Quarter</button>
                                <button type="button" onClick={() => setDatePreset('fiscal')} className="text-[9px] font-black uppercase px-2 py-0.5 rounded-lg bg-muted hover:bg-primary/10 hover:text-primary transition-colors">FY 26-27</button>
                            </div>
                        </div>
                        <div className="flex items-center gap-2">
                            <CalendarDays className="h-4 w-4 text-primary" />
                            <Input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} className="w-32 border-none bg-muted/50 rounded-xl h-10 text-xs font-bold shadow-inner" />
                            <span className="text-muted-foreground text-[10px] font-black">TO</span>
                            <Input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} className="w-32 border-none bg-muted/50 rounded-xl h-10 text-xs font-bold shadow-inner" />
                        </div>
                    </div>
                </div>
                 
                 <div className="flex gap-4">
                    <Card className="bg-primary/5 border-primary/10 shadow-sm rounded-2xl min-w-[200px]">
                        <CardHeader className="p-4 pb-1">
                            <CardTitle className="text-[10px] font-black uppercase tracking-widest text-primary/70">Vault Balance</CardTitle>
                        </CardHeader>
                        <CardContent className="p-4 pt-0">
                            <div className="text-2xl font-black tracking-tighter text-slate-900">{currencyFormatter.format(realCarryForwardBalance)}</div>
                            <p className="text-[10px] text-muted-foreground mt-1 font-bold">Total Inflow - All Debits</p>
                        </CardContent>
                    </Card>
                 </div>
             </div>
            
            {viewMode === 'admin' ? (
                <Tabs value={adminActiveTab} onValueChange={setAdminActiveTab} className="w-full space-y-4">
                    <div className="w-full overflow-x-auto no-scrollbar py-1">
                        <TabsList className="h-13 w-full bg-slate-100/90 dark:bg-slate-800/90 p-1.5 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between gap-1.5 backdrop-blur-md shadow-sm">
                            <TabsTrigger value="summary" className="flex-1 min-w-[140px] h-10 md:h-11 px-4 rounded-xl text-xs md:text-sm font-black data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-md flex items-center justify-center gap-2 shrink-0 sm:shrink">
                                Monthly Summaries
                                <Badge variant="secondary" className="ml-2 bg-primary/10 text-primary border-none text-[10px] font-black">{totalSummaries}</Badge>
                            </TabsTrigger>
                            <TabsTrigger value="approved-pdfs" className="flex-1 min-w-[180px] h-10 md:h-11 px-4 rounded-xl text-xs md:text-sm font-black data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-md flex items-center justify-center gap-2 shrink-0 sm:shrink">
                                Approved Summary PDFs
                                <Badge variant="secondary" className="ml-2 bg-emerald-100 text-emerald-800 border-none text-[10px] font-black">{approvedSummaryGroups.length}</Badge>
                            </TabsTrigger>
                            <TabsTrigger value="requests" className="flex-1 min-w-[140px] h-10 md:h-11 px-4 rounded-xl text-xs md:text-sm font-black data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-md flex items-center justify-center gap-2 shrink-0 sm:shrink">
                                Individual Requests
                                <Badge variant="secondary" className="ml-2 bg-primary/10 text-primary border-none text-[10px] font-black">{pendingAdminAdvances.length}</Badge>
                            </TabsTrigger>
                            <TabsTrigger value="ledger" className="flex-1 min-w-[140px] h-10 md:h-11 px-4 rounded-xl text-xs md:text-sm font-black data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-md flex items-center justify-center gap-2 shrink-0 sm:shrink">
                                Audit Ledger
                            </TabsTrigger>
                            <TabsTrigger value="period-movement" className="flex-1 min-w-[170px] h-10 md:h-11 px-4 rounded-xl text-xs md:text-sm font-black data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-md flex items-center justify-center gap-2 shrink-0 sm:shrink">
                                📊 Period Movement (Tally)
                            </TabsTrigger>
                            <TabsTrigger value="disbursement-audit" className="flex-1 min-w-[160px] h-10 md:h-11 px-4 rounded-xl text-xs md:text-sm font-black data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-md flex items-center justify-center gap-2 shrink-0 sm:shrink">
                                🔍 Disbursement Audit
                            </TabsTrigger>
                        </TabsList>
                    </div>

                    <TabsContent value="summary" className="m-0 focus-visible:ring-0">
                        {isLoading ? (
                            <div className='p-12 text-center text-muted-foreground font-medium italic animate-pulse'>Fetching multi-month summaries...</div>
                        ) : usersWithAdvanceActivity.length > 0 ? (
                            <div className="grid grid-cols-1 gap-6">
                                {usersWithAdvanceActivity.map(({ userId, periods }) => (
                                    <Card key={userId} className="border-none shadow-none bg-transparent">
                                        <CardHeader className="px-0">
                                            <CardTitle className="text-lg font-bold flex items-center gap-2">
                                                <div className="h-2 w-2 rounded-full bg-primary" />
                                                {getEntityName(userId)}
                                            </CardTitle>
                                        </CardHeader>
                                        <div className="grid gap-4">
                                            {Array.from(periods).sort().reverse().map(period => (
                                                <MonthlySummaryReport key={`${userId}-${period}`} userId={userId} targetDate={new Date(`${period}-02`)} isEmbedded={true} />
                                            ))}
                                        </div>
                                    </Card>
                                ))}
                            </div>
                        ) : (
                            <div className="p-20 text-center text-muted-foreground border-2 border-dashed rounded-3xl">
                                <LayoutGrid className="h-12 w-12 mx-auto opacity-10 mb-4" />
                                <p className="text-xl font-bold">Queue Empty</p>
                                <p className="text-sm">All branch summaries have been reviewed.</p>
                            </div>
                        )}
                    </TabsContent>

                    <TabsContent value="approved-pdfs" className="m-0 focus-visible:ring-0">
                        <Card className="border-emerald-200 dark:border-emerald-900 shadow-sm">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2"><FileDown className="h-5 w-5 text-emerald-600" /> Approved Advance Summary Archive</CardTitle>
                                <CardDescription>Download current or historical approved summaries as read-only PDFs. The report reproduces recorded amounts and adjustment/recovery values without editing deductions.</CardDescription>
                            </CardHeader>
                            <CardContent>
                                {approvedSummaryGroups.length ? (
                                    <div className="space-y-3">
                                        {approvedSummaryGroups.map(group => (
                                            <div key={group.key} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border p-4 bg-background">
                                                <div className="space-y-1">
                                                    <div className="font-bold">{getEntityName(group.userId)}</div>
                                                    <div className="text-sm text-muted-foreground">{format(new Date(`${group.period}-01T12:00:00`), 'MMMM yyyy')} · {group.items.length} approved record(s)</div>
                                                    <div className="text-sm font-black text-emerald-700">Approved total: {currencyFormatter.format(group.total)}</div>
                                                </div>
                                                <Button onClick={() => downloadApprovedAdvanceSummaryPdf(group)} className="gap-2 shrink-0">
                                                    <FileDown className="h-4 w-4" /> Download PDF
                                                </Button>
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <div className="py-12 text-center text-muted-foreground">No approved advance records are available for PDF export yet.</div>
                                )}
                            </CardContent>
                        </Card>
                    </TabsContent>

                    <TabsContent value="requests" className="m-0 focus-visible:ring-0">
                        <Card className="rounded-3xl shadow-xl overflow-hidden border-none">
                            <CardContent className="p-0">
                                <AdvancesTable 
                                    columns={adminAdvanceRequestColumns} 
                                    data={pendingAdminAdvances} 
                                    isLoading={manualAdvancesLoading}
                                    globalFilter={globalFilter}
                                />
                            </CardContent>
                        </Card>
                    </TabsContent>

                    <TabsContent value="ledger" className="m-0 focus-visible:ring-0 space-y-6">
                        <Card className="rounded-3xl shadow-xl overflow-hidden border-none bg-white">
                            <AdvancesTable 
                                columns={adminLedgerColumns} 
                                data={displayedLedgerItems} 
                                isLoading={manualAdvancesLoading} 
                                globalFilter={globalFilter}
                                footer={(
                                    <TableRow className="font-bold text-base bg-muted/50 border-t-2 text-slate-900">
                                        <TableCell colSpan={3} className="text-right">Period Total</TableCell>
                                        <TableCell className='text-right'>{currencyFormatter.format(approvedTotals.amount)}</TableCell>
                                        <TableCell className='text-right'>{currencyFormatter.format(approvedTotals.adjusted)}</TableCell>
                                        <TableCell className='text-right'>{currencyFormatter.format(approvedTotals.balance)}</TableCell>
                                        <TableCell colSpan={1}></TableCell>
                                    </TableRow>
                                )}
                            />
                        </Card>
                    </TabsContent>

                    <TabsContent value="period-movement" className="m-0 focus-visible:ring-0">
                        <TallyPeriodMovementView />
                    </TabsContent>

                    <TabsContent value="disbursement-audit" className="m-0 focus-visible:ring-0">
                        <TallyDisbursementAuditView />
                    </TabsContent>
                </Tabs>
            ) : (
                <Card className="border-none shadow-none bg-transparent">
                    <Tabs value={userLedgerTab} onValueChange={userLedgerTab => setUserLedgerTab(userLedgerTab)} className="w-full space-y-4">
                        <div className="w-full overflow-x-auto no-scrollbar py-1">
                            <TabsList className="h-13 w-full bg-slate-100/90 dark:bg-slate-800/90 p-1.5 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between gap-1.5 backdrop-blur-md shadow-sm">
                                <TabsTrigger value="request" className="flex-1 min-w-[110px] h-10 md:h-11 px-4 rounded-xl text-xs md:text-sm font-black data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-md flex items-center justify-center shrink-0 sm:shrink">New Entry</TabsTrigger>
                                <TabsTrigger value="drafts" className="flex-1 min-w-[110px] h-10 md:h-11 px-4 rounded-xl text-xs md:text-sm font-black data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-md flex items-center justify-center shrink-0 sm:shrink">
                                    Drafts <Badge variant="secondary" className="ml-2 bg-primary/10 text-primary border-none text-[10px] font-black">{userDraftAdvances.length}</Badge>
                                </TabsTrigger>
                                <TabsTrigger value="summary" className="flex-1 min-w-[130px] h-10 md:h-11 px-4 rounded-xl text-xs md:text-sm font-black data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-md flex items-center justify-center shrink-0 sm:shrink">Summary Report</TabsTrigger>
                                <TabsTrigger value="pending" className="flex-1 min-w-[140px] h-10 md:h-11 px-4 rounded-xl text-xs md:text-sm font-black data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-md flex items-center justify-center shrink-0 sm:shrink">
                                    Awaiting Approval <Badge variant="destructive" className="ml-2 text-[10px] font-black">{awaitingApprovalAdvances.length}</Badge>
                                </TabsTrigger>
                                <TabsTrigger value="approved" className="flex-1 min-w-[110px] h-10 md:h-11 px-4 rounded-xl text-xs md:text-sm font-black data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-md flex items-center justify-center shrink-0 sm:shrink">Approved</TabsTrigger>
                            </TabsList>
                        </div>

                        <TabsContent value="request" className="m-0 focus-visible:ring-0 space-y-8">
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                                <AddAdvanceRequestDialog trigger={
                                    <Card className="p-8 text-center border-2 border-dashed rounded-[2rem] hover:bg-primary/5 transition-all cursor-pointer group flex flex-col items-center justify-center min-h-[220px]">
                                        <div className="h-14 w-14 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mb-4 group-hover:scale-110 transition-transform shadow-sm">
                                            <PlusCircle className="h-7 w-7" />
                                        </div>
                                        <p className="text-xl font-black tracking-tight text-slate-900">Custom Request</p>
                                        <p className="text-muted-foreground text-xs font-medium mt-2 max-w-[200px]">Initiate a generic advance for multiple heads or reasons.</p>
                                    </Card>
                                }/>

                                {budgetHeadsAndGrants.map(head => {
                                    const balance = (head.preapprovedAmount || 0) - (head.utilizedAmount || 0);
                                    return (
                                        <Card key={head.id} className="rounded-[2rem] border shadow-sm hover:shadow-md transition-all group overflow-hidden bg-white dark:bg-slate-900">
                                            <div className="p-1 bg-primary/5 group-hover:bg-primary/10 transition-colors" />
                                            <CardHeader className="pb-2">
                                                <div className="flex justify-between items-start">
                                                    <Badge variant="outline" className="text-[9px] uppercase font-black tracking-widest bg-muted/50 border-none px-2 h-5">
                                                        {head.type}
                                                    </Badge>
                                                    <Wallet className="h-5 w-5 text-muted-foreground/30 group-hover:text-primary/40 transition-colors" />
                                                </div>
                                                <CardTitle className="text-lg font-black tracking-tight leading-tight mt-3 text-slate-900">
                                                    {head.name}
                                                </CardTitle>
                                            </CardHeader>
                                            <CardContent className="pt-2">
                                                <div className="flex flex-col gap-1">
                                                    <span className="text-[10px] font-black uppercase text-muted-foreground tracking-widest">Available Budget</span>
                                                    <div className={cn(
                                                        "text-2xl font-black tracking-tighter",
                                                        balance >= 0 ? "text-slate-900 dark:text-slate-100" : "text-destructive"
                                                    )}>
                                                        {currencyFormatter.format(balance)}
                                                    </div>
                                                </div>
                                            </CardContent>
                                            <CardFooter className="pt-2 border-t bg-muted/5">
                                                <AddAdvanceRequestDialog 
                                                    preselectedBudgetHeadId={head.id}
                                                    trigger={
                                                        <Button className="w-full rounded-xl font-bold shadow-sm h-10 group-hover:shadow-lg transition-all">
                                                            Request Advance
                                                        </Button>
                                                    }
                                                />
                                            </CardFooter>
                                        </Card>
                                    );
                                })}
                            </div>

                            {budgetHeadsAndGrants.length === 0 && !isLoading && (
                                <div className="p-20 text-center border-2 border-dashed rounded-3xl bg-muted/5">
                                    <LayoutGrid className="h-12 w-12 mx-auto opacity-10 mb-4" />
                                    <p className="text-2xl font-black tracking-tight text-slate-900">No Active Budget Heads</p>
                                    <p className="text-muted-foreground font-medium mt-1">Please define your budget heads in the 'My Budget' section to enable quick requests.</p>
                                </div>
                            )}
                        </TabsContent>

                        <TabsContent value="drafts" className="m-0 focus-visible:ring-0 space-y-6">
                            <div className="flex justify-end">
                                <Button size="lg" onClick={handleViewAllInSummary} disabled={userDraftAdvances.length === 0} className="rounded-2xl font-bold shadow-md">
                                    <Send className="mr-2 h-4 w-4" /> View All in Summary
                                </Button>
                            </div>
                            <Card className="rounded-3xl shadow-xl overflow-hidden border-none bg-white">
                                <AdvancesTable
                                    columns={userAdvanceLedgerColumns({ handleDelete: handleDeleteDraft, onViewInSummary: handleViewInSummary })}
                                    data={userDraftAdvances}
                                    isLoading={manualAdvancesLoading}
                                    globalFilter={globalFilter}
                                    footer={(
                                        <TableRow className="font-bold text-base bg-muted/50 text-slate-900">
                                            <TableCell colSpan={2} className="text-right">Total Draft Value</TableCell>
                                            <TableCell>{currencyFormatter.format(userDraftsTotal.amount)}</TableCell>
                                            <TableCell colSpan={4}></TableCell>
                                        </TableRow>
                                    )}
                                />
                            </Card>
                        </TabsContent>

                        <TabsContent value="summary" className="m-0 focus-visible:ring-0">
                            <MonthlySummaryReport targetDate={summaryTargetDate} />
                        </TabsContent>

                        <TabsContent value="pending" className="m-0 focus-visible:ring-0">
                            <Card className="rounded-3xl shadow-xl overflow-hidden border-none bg-white">
                                <AdvancesTable
                                    columns={userAdvanceLedgerColumns({ handleDelete: () => {}, onViewInSummary: () => {} })}
                                    data={awaitingApprovalAdvances}
                                    isLoading={manualAdvancesLoading}
                                    globalFilter={globalFilter}
                                />
                            </Card>
                        </TabsContent>

                        <TabsContent value="approved" className="m-0 focus-visible:ring-0">
                            <Card className="rounded-3xl shadow-xl overflow-hidden border-none bg-white">
                                <AdvancesTable 
                                    columns={userAdvanceLedgerColumns({ handleDelete: handleDeleteDraft, onViewInSummary: () => {} })} 
                                    data={displayedLedgerItems} 
                                    isLoading={manualAdvancesLoading} 
                                    globalFilter={globalFilter}
                                    footer={(
                                        <TableRow className="font-bold text-base bg-muted/50 border-t-2 text-slate-900">
                                            <TableCell colSpan={2} className="text-right">Period Total</TableCell>
                                            <TableCell>{currencyFormatter.format(approvedTotals.amount)}</TableCell>
                                            <TableCell>{currencyFormatter.format(approvedTotals.adjusted)}</TableCell>
                                            <TableCell className='text-primary'>{currencyFormatter.format(approvedTotals.balance)}</TableCell>
                                            <TableCell colSpan={2}></TableCell>
                                        </TableRow>
                                    )}
                                />
                            </Card>
                        </TabsContent>
                    </Tabs>
                </Card>
            )}
        </div>
    )
}
