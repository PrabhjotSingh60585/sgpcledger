'use client';


import * as React from 'react';
import { useUser } from '@/firebase';
import { AdvancesTable } from '@/components/advances/advances-table';
import { AdvanceSummaryDualSignatoryPanel } from '@/components/budgets/advance-summary-dual-signatory-panel';
import { userAdvanceLedgerColumns, adminLedgerColumns, adminAdvanceRequestColumns } from './columns';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import type { Advance, UserProfile } from '@/lib/types';
import { useData } from '@/context/data-context';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Filter, HandCoins, Search, ArrowRight, Send, Trash2, Edit, ChevronRight, X, LayoutGrid, Calendar, PlusCircle, Wallet, CalendarDays, FileDown, FileSpreadsheet, Lock, Unlock, ChevronDown, ChevronUp, AlertCircle, CheckCircle2, ShieldAlert, Clock, FileText, Layers, ShieldCheck } from 'lucide-react';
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
import '@/lib/pdf/autotable-compat';
import * as XLSX from 'xlsx';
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
import { format, subMonths, isWithinInterval, startOfMonth, endOfMonth, startOfDay, endOfDay } from 'date-fns';
import { safeFormat, parseSafeDate } from '@/lib/date-utils';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { RaiseAuditObjectionButton } from '@/components/audit/audit-objection-dialog';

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
        updateAdvance,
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
        return (advances || []).filter(a => a.status === 'IN_SUMMARY' || a.status === 'Pending').sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    }, [advances]);

    // Immutable, downloadable archive of approved advance summaries grouped by owner and approval month.
    const approvedSummaryGroups = React.useMemo(() => {
        const groups = new Map<string, { key: string; userId: string; period: string; items: Advance[] }>();
        (advances || []).filter(a =>
            ['Approved', 'Disbursed', 'Settled'].includes(a.status) &&
            a.type !== 'manual_credit' &&
            !(a as any).isManualCredit &&
            a.budget !== 'Opening Balance' &&
            a.description !== 'Bank Opening Balance' &&
            !(a.purpose && /opening balance/i.test(a.purpose)) &&
            !(a as any).isDeleted &&
            !(a as any).deleted
        ).forEach(a => {
            const rawDate = a.approvedAt || a.date;
            const parsed = parseSafeDate(rawDate);
            if (!parsed) return;
            const period = safeFormat(parsed, 'yyyy-MM', '');
            if (!period) return;
            const key = `${a.userId}__${period}`;
            const existing = groups.get(key) || { key, userId: a.userId, period, items: [] };
            existing.items.push(a);
            groups.set(key, existing);
        });
        return Array.from(groups.values()).map(group => ({
            ...group,
            items: group.items.sort((a, b) => {
                const da = parseSafeDate(a.approvedAt || a.date)?.getTime() || 0;
                const db = parseSafeDate(b.approvedAt || b.date)?.getTime() || 0;
                return da - db;
            }),
            total: group.items.reduce((sum, a) => sum + (Number(a.approvedAmount ?? a.amount) || 0), 0),
        })).sort((a, b) => b.period.localeCompare(a.period) || getEntityName(a.userId).localeCompare(getEntityName(b.userId)));
    }, [advances, getEntityName]);

    const downloadApprovedAdvanceSummaryPdf = (group: { userId: string; period: string; items: Advance[]; total: number }) => {
        const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'legal' });
        const title = `APPROVED ADVANCE SUMMARY — ${getEntityName(group.userId)}`;
        const monthLabel = safeFormat(`${group.period}-01T12:00:00`, 'MMMM yyyy', group.period);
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
                    a.approvedAt ? safeFormat(a.approvedAt, 'dd MMM yyyy', '') : '',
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

    const downloadApprovedAdvanceSummaryExcel = (group: { userId: string; period: string; items: Advance[]; total: number }) => {
        const monthLabel = safeFormat(`${group.period}-01T12:00:00`, 'MMMM yyyy', group.period);
        const entity = getEntityName(group.userId);
        const headers = [
            'S.No', 'Request / Reference ID', 'Request Date', 'Budget Head',
            'Purpose / Description', 'Requested (INR)', 'Approved (INR)', 'Adjusted (INR)',
            'Remaining (INR)', 'Approval Date', 'Approved By', 'Lock Status', 'Remarks'
        ];
        const rows = group.items.map((a, index) => {
            const approved = Number(a.approvedAmount ?? a.amount) || 0;
            const adjusted = Number(a.adjustedAmount) || 0;
            return [
                index + 1,
                a.requestId || a.id,
                a.date || '',
                a.budget || '',
                a.purpose || a.description || '',
                Number(a.amount) || 0,
                approved,
                adjusted,
                approved - adjusted,
                a.approvedAt ? safeFormat(a.approvedAt, 'yyyy-MM-dd', '') : '',
                a.approvedBy || '',
                a.isLocked ? 'Locked' : 'Unlocked',
                a.remarks || '',
            ];
        });

        const ws = XLSX.utils.aoa_to_sheet([
            [`APPROVED ADVANCE SUMMARY — ${entity}`],
            [`Approval Period: ${monthLabel} | Total Records: ${group.items.length} | Total Approved: INR ${group.total.toLocaleString('en-IN')}`],
            [],
            headers,
            ...rows,
        ]);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Approved Advances');
        XLSX.writeFile(wb, `approved-advance-summary-${group.userId}-${group.period}.xlsx`);
        toast({ title: 'Excel Exported', description: `Exported approved advances summary for ${monthLabel}.` });
    };

    const handleLockAdvanceGroup = async (group: { items: Advance[]; period: string }, isLocked: boolean) => {
        try {
            for (const item of group.items) {
                await updateAdvance(item.id, item.userId, { isLocked });
            }
            toast({
                title: isLocked ? 'Summary Locked' : 'Summary Unlocked',
                description: `${group.items.length} advance record(s) for ${group.period} have been ${isLocked ? 'locked' : 'unlocked'}.`
            });
        } catch (err: any) {
            toast({ variant: 'destructive', title: 'Lock Error', description: err.message || 'Failed to update lock status.' });
        }
    };

    const handleDeleteAdvanceGroup = async (group: { items: Advance[]; period: string }) => {
        try {
            for (const item of group.items) {
                await deleteAdvance(item.id, item.userId);
            }
            if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('sgpc:advances-updated'));
                window.dispatchEvent(new CustomEvent('sgpc:daybook-updated'));
                window.dispatchEvent(new CustomEvent('sgpc:accounts-updated'));
            }
            toast({
                title: 'Summary Deleted',
                description: `Successfully deleted ${group.items.length} approved advance record(s) for ${group.period}.`
            });
        } catch (err: any) {
            toast({ variant: 'destructive', title: 'Delete Error', description: err.message || 'Failed to delete summary records.' });
        }
    };

    const handleLockAllAdvances = async (groups: { items: Advance[] }[], isLocked: boolean) => {
        const allItems = groups.flatMap(g => g.items);
        if (!allItems.length) return;
        try {
            for (const item of allItems) {
                await updateAdvance(item.id, item.userId, { isLocked });
            }
            toast({
                title: isLocked ? 'All Advances Locked' : 'All Advances Unlocked',
                description: `${allItems.length} advance record(s) have been ${isLocked ? 'locked' : 'unlocked'}.`
            });
        } catch (err: any) {
            toast({ variant: 'destructive', title: 'Bulk Lock Error', description: err.message || 'Failed to update lock status.' });
        }
    };

    const handleDeleteAllAdvances = async (groups: { items: Advance[] }[]) => {
        const allItems = groups.flatMap(g => g.items);
        if (!allItems.length) return;
        try {
            for (const item of allItems) {
                await deleteAdvance(item.id, item.userId);
            }
            if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('sgpc:advances-updated'));
                window.dispatchEvent(new CustomEvent('sgpc:daybook-updated'));
                window.dispatchEvent(new CustomEvent('sgpc:accounts-updated'));
            }
            toast({
                title: 'All Advances Deleted',
                description: `Successfully deleted ${allItems.length} approved advance record(s).`
            });
        } catch (err: any) {
            toast({ variant: 'destructive', title: 'Bulk Delete Error', description: err.message || 'Failed to delete all advance records.' });
        }
    };

    const [expandedSummaryKeys, setExpandedSummaryKeys] = React.useState<Record<string, boolean>>({});
    const toggleSummaryExpand = (key: string) => {
        setExpandedSummaryKeys(prev => ({ ...prev, [key]: !prev[key] }));
    };

    const branchApprovedSummaryGroups = React.useMemo(() => {
        const targetBranch = currentBranchId || currentUserProfile?.branchId || (isBabaAjapal ? 'babaajapalsingh@gmail.com' : currentUser?.uid);
        const myEmpId = currentUserProfile?.employeeId || currentUserProfile?.linkedEmployeeDocId;
        return approvedSummaryGroups.map(group => ({
            ...group,
            items: group.items.filter(a => 
                a.userId === currentUser?.uid || 
                (myEmpId && ((a as any).employeeId === myEmpId || a.userId === myEmpId)) ||
                a.branchId === targetBranch ||
                a.branchId === 'babaajapalsingh@gmail.com'
            ),
        })).filter(g => g.items.length > 0).map(g => ({
            ...g,
            total: g.items.reduce((sum, a) => sum + (Number(a.approvedAmount ?? a.amount) || 0), 0),
        }));
    }, [approvedSummaryGroups, currentBranchId, currentUserProfile, currentUser, isBabaAjapal]);

    const renderPreviousApprovedSummaryContent = (groups: typeof approvedSummaryGroups, titlePrefix: string) => {
        const totalRecords = groups.reduce((acc, g) => acc + g.items.length, 0);
        const totalApprovedAmount = groups.reduce((acc, g) => acc + g.total, 0);
        const totalAdjustedAmount = groups.reduce((acc, g) => acc + g.items.reduce((s, a) => s + (Number(a.adjustedAmount) || 0), 0), 0);
        const totalBalanceAmount = totalApprovedAmount - totalAdjustedAmount;

        return (
            <div className="space-y-6">
                {/* Executive KPI Summary Strip */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
                    <Card className="rounded-2xl border-slate-200 bg-gradient-to-br from-slate-50 to-white shadow-xs p-4">
                        <span className="text-[10px] font-black uppercase text-slate-500 tracking-wider">Approved Cycles</span>
                        <h4 className="text-2xl font-black text-slate-900 mt-1">{groups.length} Months</h4>
                        <p className="text-[10px] text-slate-500 font-semibold">{totalRecords} Total Advances</p>
                    </Card>
                    <Card className="rounded-2xl border-emerald-200 bg-gradient-to-br from-emerald-50/60 to-white shadow-xs p-4">
                        <span className="text-[10px] font-black uppercase text-emerald-700 tracking-wider">Sanctioned Amount</span>
                        <h4 className="text-2xl font-black text-emerald-950 font-mono mt-1">{currencyFormatter.format(totalApprovedAmount)}</h4>
                        <p className="text-[10px] text-emerald-700 font-semibold">Authorized Disbursements</p>
                    </Card>
                    <Card className="rounded-2xl border-blue-200 bg-gradient-to-br from-blue-50/60 to-white shadow-xs p-4">
                        <span className="text-[10px] font-black uppercase text-blue-700 tracking-wider">Adjusted / Recovered</span>
                        <h4 className="text-2xl font-black text-blue-950 font-mono mt-1">{currencyFormatter.format(totalAdjustedAmount)}</h4>
                        <p className="text-[10px] text-blue-700 font-semibold">Expense Settlement Vouchers</p>
                    </Card>
                    <Card className="rounded-2xl border-amber-200 bg-gradient-to-br from-amber-50/60 to-white shadow-xs p-4">
                        <span className="text-[10px] font-black uppercase text-amber-700 tracking-wider">Outstanding Balance</span>
                        <h4 className="text-2xl font-black text-amber-950 font-mono mt-1">{currencyFormatter.format(totalBalanceAmount)}</h4>
                        <p className="text-[10px] text-amber-700 font-semibold">Pending Full Recovery</p>
                    </Card>
                </div>

                {/* Bulk Action Controls */}
                <Card className="rounded-3xl border-slate-200 shadow-sm overflow-hidden bg-white">
                    <CardHeader className="p-4 md:p-5 border-b flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                        <div>
                            <CardTitle className="text-base font-black flex items-center gap-2">
                                <FileSpreadsheet className="h-5 w-5 text-emerald-600" /> {titlePrefix}
                            </CardTitle>
                            <CardDescription className="text-xs">
                                Official PDF and Excel summary exports with bulk and individual lock and deletion controls.
                            </CardDescription>
                        </div>
                        {groups.length > 0 && (
                            <div className="flex flex-wrap items-center gap-2">
                                <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => handleLockAllAdvances(groups, true)}
                                    className="h-8 rounded-xl font-bold text-xs gap-1.5 border-amber-300 text-amber-800 bg-amber-50 hover:bg-amber-100"
                                >
                                    <Lock className="h-3.5 w-3.5 text-amber-600" /> Lock All ({totalRecords})
                                </Button>
                                <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => handleLockAllAdvances(groups, false)}
                                    className="h-8 rounded-xl font-bold text-xs gap-1.5 border-emerald-300 text-emerald-800 bg-emerald-50 hover:bg-emerald-100"
                                >
                                    <Unlock className="h-3.5 w-3.5 text-emerald-600" /> Unlock All
                                </Button>
                                <AlertDialog>
                                    <AlertDialogTrigger asChild>
                                        <Button
                                            size="sm"
                                            variant="destructive"
                                            className="h-8 rounded-xl font-bold text-xs gap-1.5 bg-rose-600 hover:bg-rose-700 text-white"
                                        >
                                            <Trash2 className="h-3.5 w-3.5" /> Delete All Summaries
                                        </Button>
                                    </AlertDialogTrigger>
                                    <AlertDialogContent className="rounded-3xl border-none shadow-2xl text-slate-900">
                                        <AlertDialogHeader>
                                            <AlertDialogTitle className="text-xl font-black text-rose-700 flex items-center gap-2">
                                                <Trash2 className="h-5 w-5" /> Delete All {totalRecords} Approved Advances?
                                            </AlertDialogTitle>
                                            <AlertDialogDescription className="font-medium text-sm text-slate-600 space-y-2">
                                                <p>This will permanently delete all {totalRecords} approved advance records across {groups.length} cycle(s), even if locked.</p>
                                                <p className="font-bold text-rose-800">Branch & Admin Override: Linked recovery schedules will be cleared and an audit archive maintained.</p>
                                            </AlertDialogDescription>
                                        </AlertDialogHeader>
                                        <AlertDialogFooter>
                                            <AlertDialogCancel className="rounded-2xl font-bold">Cancel</AlertDialogCancel>
                                            <AlertDialogAction
                                                onClick={() => handleDeleteAllAdvances(groups)}
                                                className="rounded-2xl font-black bg-rose-600 hover:bg-rose-700 text-white"
                                            >
                                                Confirm Delete All
                                            </AlertDialogAction>
                                        </AlertDialogFooter>
                                    </AlertDialogContent>
                                </AlertDialog>
                            </div>
                        )}
                    </CardHeader>
                    <CardContent className="p-4 md:p-6 space-y-4">
                        {groups.length === 0 ? (
                            <div className="py-16 text-center text-muted-foreground border-2 border-dashed rounded-2xl">
                                <FileSpreadsheet className="h-10 w-10 mx-auto opacity-20 mb-2" />
                                <p className="font-bold text-sm">No Approved Advance Summaries Found</p>
                                <p className="text-xs text-slate-500 mt-1">Once advances are approved in monthly cycles, their summaries with PDF and Excel downloads will be archived here.</p>
                            </div>
                        ) : (
                            <div className="space-y-4">
                                {groups.map(group => {
                                    const isExpanded = expandedSummaryKeys[group.key] ?? false;
                                    const groupAdjusted = group.items.reduce((sum, a) => sum + (Number(a.adjustedAmount) || 0), 0);
                                    const groupBalance = group.total - groupAdjusted;
                                    const allLocked = group.items.every(a => a.isLocked);

                                    return (
                                        <Card key={group.key} className="rounded-2xl border border-slate-200 overflow-hidden shadow-xs hover:shadow-md transition-shadow">
                                            <div className="p-4 bg-slate-50/70 border-b flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                                                <div className="space-y-1">
                                                    <div className="flex items-center gap-2 flex-wrap">
                                                        <h4 className="text-base font-black text-slate-900">{getEntityName(group.userId)}</h4>
                                                        <Badge variant="outline" className="font-black text-xs bg-white text-slate-800">
                                                            {safeFormat(`${group.period}-01T12:00:00`, 'MMMM yyyy', group.period)}
                                                        </Badge>
                                                        {allLocked ? (
                                                            <Badge className="bg-amber-100 text-amber-800 border-amber-300 font-bold text-[10px] gap-1">
                                                                <Lock className="h-3 w-3" /> Locked
                                                            </Badge>
                                                        ) : (
                                                            <Badge variant="outline" className="text-slate-600 font-bold text-[10px] gap-1">
                                                                <Unlock className="h-3 w-3" /> Unlocked
                                                            </Badge>
                                                        )}
                                                    </div>
                                                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                                                        <span>Records: <strong>{group.items.length}</strong></span>
                                                        <span>•</span>
                                                        <span>Approved: <strong className="text-emerald-700 font-mono">{currencyFormatter.format(group.total)}</strong></span>
                                                        <span>•</span>
                                                        <span>Adjusted: <strong className="text-blue-700 font-mono">{currencyFormatter.format(groupAdjusted)}</strong></span>
                                                        <span>•</span>
                                                        <span>Remaining: <strong className="text-amber-700 font-mono">{currencyFormatter.format(groupBalance)}</strong></span>
                                                    </div>
                                                </div>

                                                <div className="flex flex-wrap items-center gap-2 shrink-0">
                                                    <Button
                                                        size="sm"
                                                        onClick={() => downloadApprovedAdvanceSummaryPdf(group)}
                                                        className="h-8 rounded-xl font-bold text-xs gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs"
                                                    >
                                                        <FileDown className="h-3.5 w-3.5" /> PDF
                                                    </Button>
                                                    <Button
                                                        size="sm"
                                                        variant="outline"
                                                        onClick={() => downloadApprovedAdvanceSummaryExcel(group)}
                                                        className="h-8 rounded-xl font-bold text-xs gap-1.5 border-emerald-300 text-emerald-800 bg-emerald-50 hover:bg-emerald-100 shadow-xs"
                                                    >
                                                        <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" /> Excel
                                                    </Button>
                                                    <Button
                                                        size="sm"
                                                        variant="outline"
                                                        onClick={() => handleLockAdvanceGroup(group, !allLocked)}
                                                        className="h-8 rounded-xl font-bold text-xs gap-1.5 border-amber-300 text-amber-800 bg-amber-50 hover:bg-amber-100"
                                                    >
                                                        {allLocked ? <Unlock className="h-3.5 w-3.5 text-amber-600" /> : <Lock className="h-3.5 w-3.5 text-amber-600" />}
                                                        {allLocked ? 'Unlock' : 'Lock'}
                                                    </Button>
                                                    <AlertDialog>
                                                        <AlertDialogTrigger asChild>
                                                            <Button
                                                                size="sm"
                                                                variant="destructive"
                                                                className="h-8 rounded-xl font-bold text-xs gap-1.5 bg-rose-600 hover:bg-rose-700 text-white shadow-xs"
                                                            >
                                                                <Trash2 className="h-3.5 w-3.5" /> Delete
                                                            </Button>
                                                        </AlertDialogTrigger>
                                                        <AlertDialogContent className="rounded-3xl border-none shadow-2xl text-slate-900">
                                                            <AlertDialogHeader>
                                                                <AlertDialogTitle className="text-xl font-black text-rose-700 flex items-center gap-2">
                                                                    <Trash2 className="h-5 w-5" /> Delete Summary ({group.period})?
                                                                </AlertDialogTitle>
                                                                <AlertDialogDescription className="font-medium text-sm text-slate-600">
                                                                    This will permanently delete all {group.items.length} approved advance records in this monthly summary ({currencyFormatter.format(group.total)}), even if locked.
                                                                </AlertDialogDescription>
                                                            </AlertDialogHeader>
                                                            <AlertDialogFooter>
                                                                <AlertDialogCancel className="rounded-2xl font-bold">Cancel</AlertDialogCancel>
                                                                <AlertDialogAction
                                                                    onClick={() => handleDeleteAdvanceGroup(group)}
                                                                    className="rounded-2xl font-black bg-rose-600 hover:bg-rose-700 text-white"
                                                                >
                                                                    Confirm Delete Summary
                                                                </AlertDialogAction>
                                                            </AlertDialogFooter>
                                                        </AlertDialogContent>
                                                    </AlertDialog>
                                                    <Button
                                                        size="sm"
                                                        variant="ghost"
                                                        onClick={() => toggleSummaryExpand(group.key)}
                                                        className="h-8 px-2.5 rounded-xl text-xs font-bold text-slate-600 hover:text-slate-900"
                                                    >
                                                        {isExpanded ? <ChevronUp className="h-4 w-4 mr-1" /> : <ChevronDown className="h-4 w-4 mr-1" />}
                                                        {isExpanded ? 'Hide' : 'View'} ({group.items.length})
                                                    </Button>
                                                </div>
                                            </div>

                                            {/* Expandable Individual Records Table */}
                                            {isExpanded && (
                                                <div className="overflow-x-auto border-t bg-white">
                                                    <Table>
                                                        <TableHeader className="bg-slate-50">
                                                            <TableRow>
                                                                <TableHead className="w-12 text-center text-[10px] font-black uppercase">S.No</TableHead>
                                                                <TableHead className="text-[10px] font-black uppercase">Date</TableHead>
                                                                <TableHead className="text-[10px] font-black uppercase">Ref ID</TableHead>
                                                                <TableHead className="text-[10px] font-black uppercase">Budget Head</TableHead>
                                                                <TableHead className="text-[10px] font-black uppercase">Purpose / Beneficiary</TableHead>
                                                                <TableHead className="text-right text-[10px] font-black uppercase">Requested</TableHead>
                                                                <TableHead className="text-right text-[10px] font-black uppercase">Approved</TableHead>
                                                                <TableHead className="text-right text-[10px] font-black uppercase">Adjusted</TableHead>
                                                                <TableHead className="text-right text-[10px] font-black uppercase">Remaining</TableHead>
                                                                <TableHead className="text-center text-[10px] font-black uppercase">Status</TableHead>
                                                                <TableHead className="text-right text-[10px] font-black uppercase pr-4">Actions</TableHead>
                                                            </TableRow>
                                                        </TableHeader>
                                                        <TableBody>
                                                            {group.items.map((a, idx) => {
                                                                const approvedAmt = Number(a.approvedAmount ?? a.amount) || 0;
                                                                const adjustedAmt = Number(a.adjustedAmount) || 0;
                                                                const remainingAmt = approvedAmt - adjustedAmt;

                                                                return (
                                                                    <TableRow key={a.id} className="text-xs hover:bg-slate-50/70">
                                                                        <TableCell className="text-center font-bold text-slate-500">{idx + 1}</TableCell>
                                                                        <TableCell className="font-semibold text-slate-700 whitespace-nowrap">{a.date || ''}</TableCell>
                                                                        <TableCell className="font-mono text-[11px] text-slate-600">{a.requestId || a.id.slice(-8)}</TableCell>
                                                                        <TableCell className="font-bold text-slate-900">{a.budget || 'General Head'}</TableCell>
                                                                        <TableCell className="max-w-[180px] truncate" title={a.purpose || a.description || ''}>{a.purpose || a.description || '—'}</TableCell>
                                                                        <TableCell className="text-right font-mono text-slate-600">{currencyFormatter.format(Number(a.amount) || 0)}</TableCell>
                                                                        <TableCell className="text-right font-mono font-bold text-emerald-700">{currencyFormatter.format(approvedAmt)}</TableCell>
                                                                        <TableCell className="text-right font-mono text-blue-700">{currencyFormatter.format(adjustedAmt)}</TableCell>
                                                                        <TableCell className="text-right font-mono font-bold text-amber-700">{currencyFormatter.format(remainingAmt)}</TableCell>
                                                                        <TableCell className="text-center">
                                                                            {a.isLocked ? (
                                                                                <Badge className="bg-amber-100 text-amber-800 border-amber-300 font-bold text-[9px] px-1.5 py-0.5 gap-0.5">
                                                                                    <Lock className="h-2.5 w-2.5" /> Locked
                                                                                </Badge>
                                                                            ) : (
                                                                                <Badge variant="outline" className="text-slate-600 font-bold text-[9px] px-1.5 py-0.5 gap-0.5">
                                                                                    <Unlock className="h-2.5 w-2.5" /> Open
                                                                                </Badge>
                                                                            )}
                                                                        </TableCell>
                                                                        <TableCell className="text-right pr-4">
                                                                            <div className="flex items-center justify-end gap-1">
                                                                                <Button
                                                                                    size="icon"
                                                                                    variant="ghost"
                                                                                    onClick={async () => {
                                                                                        await updateAdvance(a.id, a.userId, { isLocked: !a.isLocked });
                                                                                        toast({ title: a.isLocked ? 'Advance Unlocked' : 'Advance Locked' });
                                                                                    }}
                                                                                    className="h-7 w-7 text-amber-700 hover:bg-amber-50 rounded-lg"
                                                                                    title={a.isLocked ? 'Unlock Advance' : 'Lock Advance'}
                                                                                >
                                                                                    {a.isLocked ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                                                                                </Button>
                                                                                <AlertDialog>
                                                                                    <AlertDialogTrigger asChild>
                                                                                        <Button
                                                                                            size="icon"
                                                                                            variant="ghost"
                                                                                            className="h-7 w-7 text-destructive hover:bg-rose-50 rounded-lg"
                                                                                            title="Delete Advance"
                                                                                        >
                                                                                            <Trash2 className="h-3.5 w-3.5" />
                                                                                        </Button>
                                                                                    </AlertDialogTrigger>
                                                                                    <AlertDialogContent className="rounded-3xl border-none shadow-2xl text-slate-900">
                                                                                        <AlertDialogHeader>
                                                                                            <AlertDialogTitle className="text-xl font-black text-rose-700">Delete Approved Advance?</AlertDialogTitle>
                                                                                            <AlertDialogDescription className="font-medium text-sm text-slate-600">
                                                                                                This advance record ({currencyFormatter.format(approvedAmt)}) will be permanently deleted, even if locked.
                                                                                            </AlertDialogDescription>
                                                                                        </AlertDialogHeader>
                                                                                        <AlertDialogFooter>
                                                                                            <AlertDialogCancel className="rounded-2xl font-bold">Cancel</AlertDialogCancel>
                                                                                            <AlertDialogAction
                                                                                                onClick={async () => {
                                                                                                    await deleteAdvance(a.id, a.userId);
                                                                                                    toast({ title: 'Advance Deleted' });
                                                                                                }}
                                                                                                className="rounded-2xl font-black bg-rose-600 hover:bg-rose-700 text-white"
                                                                                            >
                                                                                                Delete
                                                                                            </AlertDialogAction>
                                                                                        </AlertDialogFooter>
                                                                                    </AlertDialogContent>
                                                                                </AlertDialog>
                                                                            </div>
                                                                        </TableCell>
                                                                    </TableRow>
                                                                );
                                                            })}
                                                        </TableBody>
                                                    </Table>
                                                </div>
                                            )}
                                        </Card>
                                    );
                                })}
                            </div>
                        )}
                    </CardContent>
                </Card>
            </div>
        );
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
        const targetDate = parseSafeDate(userDraftAdvances[0]?.date) || new Date();
        setSummaryTargetDate(targetDate);
        setUserLedgerTab('summary');
    };

    const usersWithAdvanceActivity = React.useMemo(() => {
        if (!isAdmin || !advances) return [];

        const userPeriodMap = new Map<string, { periods: Set<string>; latestAdvance: Date }>();
        const relevantUserAdvances = advances.filter(a => a.status === 'IN_SUMMARY');

        for (const advance of relevantUserAdvances) {
            const parsed = parseSafeDate(advance.date);
            if (!parsed) continue;
            const period = safeFormat(parsed, 'yyyy-MM', '');
            if (!period) continue;
            const advanceDate = parsed;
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
        <div className="space-y-6 animate-in fade-in duration-500 h-full overflow-y-auto custom-scrollbar pb-8">
            {/* Executive Treasury Hero */}
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 p-6 md:p-8 text-white shadow-2xl border border-emerald-500/20">
                <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-emerald-500/15 blur-3xl" />
                <div className="pointer-events-none absolute -bottom-20 left-1/3 h-64 w-64 rounded-full bg-indigo-500/15 blur-3xl" />
                <div className="relative z-10 flex flex-col xl:flex-row xl:items-center justify-between gap-6">
                    <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center gap-2.5">
                            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/20 ring-1 ring-emerald-400/30 text-emerald-300">
                                <HandCoins className="h-4 w-4" />
                            </span>
                            <span className="text-[11px] font-black uppercase tracking-[0.22em] text-emerald-300">
                                Treasury Management
                            </span>
                            <Badge className="bg-emerald-500/20 text-emerald-200 border-emerald-400/30 text-[10px] font-black uppercase">
                                {viewMode === 'admin' ? 'Central Audit Mode' : 'Branch Desk'}
                            </Badge>
                        </div>
                        <h1 className="text-3xl font-black tracking-tight md:text-4xl text-white">
                            {viewMode === 'admin' ? 'Treasury Review' : 'Advance Center'}
                        </h1>
                        <p className="text-slate-300 text-sm md:text-base font-medium max-w-2xl">
                            {viewMode === 'admin'
                                ? 'Review branch requests and audit multi-month summaries.'
                                : 'Manage your cash advance drafts and monthly reports.'}
                        </p>
                    </div>

                    <div className="shrink-0 flex flex-wrap items-center gap-2.5">
                        <RaiseAuditObjectionButton
                            preset={{
                                module: 'Advances & Recovery',
                                observation: 'Overdue advance settlement or unadjusted treasury balance observed in Advance Center.',
                            }}
                        />
                        {isAdmin && (
                            <div className="flex bg-white/10 p-1 rounded-2xl border border-white/15 backdrop-blur-sm">
                                <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => setViewMode('branch')}
                                    className={cn(
                                        "rounded-xl font-black text-xs px-4 h-9 text-slate-200 hover:text-white hover:bg-white/10",
                                        viewMode === 'branch' && "shadow-md bg-emerald-600 text-white hover:bg-emerald-500"
                                    )}
                                >
                                    Branch Operations Desk
                                </Button>
                                <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => setViewMode('admin')}
                                    className={cn(
                                        "rounded-xl font-black text-xs px-4 h-9 text-slate-200 hover:text-white hover:bg-white/10",
                                        viewMode === 'admin' && "shadow-md bg-indigo-600 text-white hover:bg-indigo-500"
                                    )}
                                >
                                    Institutional Audit Desk
                                </Button>
                            </div>
                        )}
                        {isAdmin && viewMode === 'admin' && (
                            <div className="flex items-center gap-2 bg-white/10 p-1.5 rounded-2xl border border-white/15 text-white">
                                <div className="flex items-center gap-1.5 px-2">
                                    <Filter className="h-3.5 w-3.5 text-emerald-300" />
                                    <span className="text-[10px] font-black uppercase text-slate-300">Branch:</span>
                                </div>
                                <Select
                                    value={selectedUserIdForAdmin || 'all-users'}
                                    onValueChange={(val) => setSelectedUserIdForAdmin(val === 'all-users' ? null : val)}
                                >
                                    <SelectTrigger id="user-filter" className="w-[190px] border-none shadow-none h-8 bg-transparent font-bold text-white text-xs">
                                        <SelectValue placeholder="All Branches" />
                                    </SelectTrigger>
                                    <SelectContent className="rounded-xl shadow-2xl border-primary/10">
                                        <SelectItem value="all-users" className="font-bold">All Branches</SelectItem>
                                        {safeNonAdminUsers.map(user => (
                                            <SelectItem key={user.uid} value={user.uid}>{user.displayName || user.email} · {user.uid}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                {selectedUserIdForAdmin && (
                                    <Button variant="ghost" size="icon" className="h-7 w-7 rounded-xl hover:bg-white/10" onClick={() => setSelectedUserIdForAdmin(null)}>
                                        <X className="h-3.5 w-3.5 text-rose-300" />
                                    </Button>
                                )}
                            </div>
                        )}
                        {canManageAdvances && (
                            <div className="flex items-center gap-2">
                                <GoogleSheetAdvanceSyncDialog />
                                <AddAdvanceRequestDialog
                                    trigger={
                                        <Button size="default" className="rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white shadow-lg shadow-emerald-950/50 border border-white/15 font-black text-xs h-10 px-4 gap-2">
                                            <PlusCircle className="h-4 w-4" /> Request Advance
                                        </Button>
                                    }
                                />
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Quick KPI Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <Card className="rounded-2xl border-slate-200/90 border-t-4 border-t-emerald-500 shadow-xs hover:shadow-md transition-all">
                    <CardContent className="p-4 flex items-center justify-between">
                        <div>
                            <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Vault Balance</p>
                            <div className="text-2xl font-black tracking-tight text-slate-900 mt-1">{currencyFormatter.format(realCarryForwardBalance)}</div>
                            <p className="text-[11px] text-emerald-700 font-semibold mt-0.5">Total Inflow - All Debits</p>
                        </div>
                        <div className="h-11 w-11 rounded-2xl bg-emerald-50 ring-1 ring-emerald-100 flex items-center justify-center text-emerald-600">
                            <Wallet className="h-5 w-5" />
                        </div>
                    </CardContent>
                </Card>

                <Card className="rounded-2xl border-slate-200/90 border-t-4 border-t-indigo-500 shadow-xs hover:shadow-md transition-all">
                    <CardContent className="p-4 flex items-center justify-between">
                        <div>
                            <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">
                                {viewMode === 'admin' ? 'Monthly Summaries' : 'Draft Entries'}
                            </p>
                            <div className="text-2xl font-black tracking-tight text-slate-900 mt-1">
                                {viewMode === 'admin' ? totalSummaries : userDraftAdvances.length}
                            </div>
                            <p className="text-[11px] text-indigo-700 font-semibold mt-0.5">
                                {viewMode === 'admin' ? 'Pending consolidated batches' : currencyFormatter.format(userDraftsTotal.amount)}
                            </p>
                        </div>
                        <div className="h-11 w-11 rounded-2xl bg-indigo-50 ring-1 ring-indigo-100 flex items-center justify-center text-indigo-600">
                            <FileText className="h-5 w-5" />
                        </div>
                    </CardContent>
                </Card>

                <Card className="rounded-2xl border-slate-200/90 border-t-4 border-t-amber-500 shadow-xs hover:shadow-md transition-all">
                    <CardContent className="p-4 flex items-center justify-between">
                        <div>
                            <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Awaiting Approval</p>
                            <div className="text-2xl font-black tracking-tight text-slate-900 mt-1">
                                {viewMode === 'admin' ? pendingAdminAdvances.length : awaitingApprovalAdvances.length}
                            </div>
                            <p className="text-[11px] text-amber-700 font-semibold mt-0.5">
                                {viewMode === 'admin' ? 'Individual branch requests' : 'Submitted to treasury'}
                            </p>
                        </div>
                        <div className="h-11 w-11 rounded-2xl bg-amber-50 ring-1 ring-amber-100 flex items-center justify-center text-amber-600">
                            <Clock className="h-5 w-5" />
                        </div>
                    </CardContent>
                </Card>

                <Card className="rounded-2xl border-slate-200/90 border-t-4 border-t-teal-500 shadow-xs hover:shadow-md transition-all">
                    <CardContent className="p-4 flex items-center justify-between">
                        <div>
                            <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Approved (Window)</p>
                            <div className="text-2xl font-black tracking-tight text-slate-900 mt-1">
                                {currencyFormatter.format(approvedTotals.amount)}
                            </div>
                            <p className="text-[11px] text-teal-700 font-semibold mt-0.5">
                                Balance: {currencyFormatter.format(approvedTotals.balance)}
                            </p>
                        </div>
                        <div className="h-11 w-11 rounded-2xl bg-teal-50 ring-1 ring-teal-100 flex items-center justify-center text-teal-600">
                            <CheckCircle2 className="h-5 w-5" />
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Search & Audit Window Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/90 shadow-sm text-slate-900">
                <div className="grid gap-1.5 min-w-[220px] flex-1 max-w-sm">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest ml-1">Search Database</Label>
                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <Input
                            placeholder="Find requests, purpose, ID..."
                            value={globalFilter}
                            onChange={(e) => setGlobalFilter(e.target.value)}
                            className="pl-9 h-10 bg-slate-50 border-slate-200 rounded-xl text-xs font-bold"
                        />
                    </div>
                </div>
                <div className="grid gap-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest ml-1">Audit Window</Label>
                        <div className="flex items-center gap-1">
                            <button type="button" onClick={() => setDatePreset('thisMonth')} className="text-[10px] font-black uppercase px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 transition-colors">This Month</button>
                            <button type="button" onClick={() => setDatePreset('prevMonth')} className="text-[10px] font-black uppercase px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 transition-colors">Last Month</button>
                            <button type="button" onClick={() => setDatePreset('quarter')} className="text-[10px] font-black uppercase px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 transition-colors">Quarter</button>
                            <button type="button" onClick={() => setDatePreset('fiscal')} className="text-[10px] font-black uppercase px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 transition-colors">FY 26-27</button>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <CalendarDays className="h-4 w-4 text-emerald-600 shrink-0" />
                        <Input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} className="w-36 border-slate-200 bg-slate-50 rounded-xl h-10 text-xs font-bold" />
                        <span className="text-muted-foreground text-[10px] font-black">TO</span>
                        <Input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} className="w-36 border-slate-200 bg-slate-50 rounded-xl h-10 text-xs font-bold" />
                    </div>
                </div>
            </div>
            
            {viewMode === 'admin' ? (
                <Tabs value={adminActiveTab} onValueChange={setAdminActiveTab} className="w-full space-y-5">
                    <div className="w-full overflow-x-auto no-scrollbar py-1">
                        <TabsList className="h-auto w-full bg-white/95 dark:bg-slate-900/90 p-1.5 rounded-2xl border border-slate-200/90 dark:border-slate-700/80 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-1.5 backdrop-blur-md shadow-sm">
                            <TabsTrigger value="summary" className="h-10 px-3 rounded-xl text-xs font-extrabold text-slate-600 hover:text-slate-900 data-[state=active]:bg-gradient-to-r data-[state=active]:from-indigo-600 data-[state=active]:to-blue-600 data-[state=active]:text-white data-[state=active]:shadow-md flex items-center justify-center gap-1.5 transition-all">
                                <Layers className="h-3.5 w-3.5 shrink-0" />
                                <span className="truncate">Monthly Summaries</span>
                                <Badge variant="secondary" className="ml-1 bg-indigo-100 text-indigo-800 border-none text-[10px] font-black">{totalSummaries}</Badge>
                            </TabsTrigger>
                            <TabsTrigger value="approved-summary" className="h-10 px-3 rounded-xl text-xs font-extrabold text-slate-600 hover:text-slate-900 data-[state=active]:bg-gradient-to-r data-[state=active]:from-emerald-600 data-[state=active]:to-teal-600 data-[state=active]:text-white data-[state=active]:shadow-md flex items-center justify-center gap-1.5 transition-all">
                                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                                <span className="truncate">Previous Approved</span>
                                <Badge variant="secondary" className="ml-1 bg-emerald-100 text-emerald-800 border-none text-[10px] font-black">{approvedSummaryGroups.length}</Badge>
                            </TabsTrigger>
                            <TabsTrigger value="requests" className="h-10 px-3 rounded-xl text-xs font-extrabold text-slate-600 hover:text-slate-900 data-[state=active]:bg-gradient-to-r data-[state=active]:from-amber-600 data-[state=active]:to-orange-600 data-[state=active]:text-white data-[state=active]:shadow-md flex items-center justify-center gap-1.5 transition-all">
                                <Clock className="h-3.5 w-3.5 shrink-0" />
                                <span className="truncate">Individual Requests</span>
                                <Badge variant="secondary" className="ml-1 bg-amber-100 text-amber-800 border-none text-[10px] font-black">{pendingAdminAdvances.length}</Badge>
                            </TabsTrigger>
                            <TabsTrigger value="dual-signatory" className="h-10 px-3 rounded-xl text-xs font-extrabold text-emerald-700 hover:text-emerald-900 data-[state=active]:bg-gradient-to-r data-[state=active]:from-teal-600 data-[state=active]:to-emerald-600 data-[state=active]:text-white data-[state=active]:shadow-md flex items-center justify-center gap-1.5 transition-all">
                                <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                                <span className="truncate">Dual-Signatory Funding</span>
                            </TabsTrigger>
                            <TabsTrigger value="ledger" className="h-10 px-3 rounded-xl text-xs font-extrabold text-slate-600 hover:text-slate-900 data-[state=active]:bg-gradient-to-r data-[state=active]:from-slate-800 data-[state=active]:to-slate-950 data-[state=active]:text-white data-[state=active]:shadow-md flex items-center justify-center gap-1.5 transition-all">
                                <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" />
                                <span className="truncate">Audit Ledger</span>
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

                    <TabsContent value="approved-summary" className="m-0 focus-visible:ring-0">
                        {renderPreviousApprovedSummaryContent(approvedSummaryGroups, 'Institutional Approved Advance Summary Archive')}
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

                    <TabsContent value="dual-signatory" className="m-0 focus-visible:ring-0 space-y-6">
                        <AdvanceSummaryDualSignatoryPanel />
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


                </Tabs>
            ) : (
                <Card className="border-none shadow-none bg-transparent">
                    <Tabs value={userLedgerTab} onValueChange={userLedgerTab => setUserLedgerTab(userLedgerTab)} className="w-full space-y-5">
                        <div className="w-full overflow-x-auto no-scrollbar py-1">
                            <TabsList className="h-auto w-full bg-white/95 dark:bg-slate-900/90 p-1.5 rounded-2xl border border-slate-200/90 dark:border-slate-700/80 grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-1.5 backdrop-blur-md shadow-sm">
                                <TabsTrigger value="request" className="h-10 px-3 rounded-xl text-xs font-extrabold text-slate-600 hover:text-slate-900 data-[state=active]:bg-gradient-to-r data-[state=active]:from-emerald-600 data-[state=active]:to-teal-600 data-[state=active]:text-white data-[state=active]:shadow-md flex items-center justify-center gap-1.5 transition-all">
                                    <PlusCircle className="h-3.5 w-3.5 shrink-0" />
                                    <span className="truncate">New Entry</span>
                                </TabsTrigger>
                                <TabsTrigger value="drafts" className="h-10 px-3 rounded-xl text-xs font-extrabold text-slate-600 hover:text-slate-900 data-[state=active]:bg-gradient-to-r data-[state=active]:from-indigo-600 data-[state=active]:to-blue-600 data-[state=active]:text-white data-[state=active]:shadow-md flex items-center justify-center gap-1.5 transition-all">
                                    <FileText className="h-3.5 w-3.5 shrink-0" />
                                    <span className="truncate">Drafts</span>
                                    <Badge variant="secondary" className="ml-1 bg-indigo-100 text-indigo-800 border-none text-[10px] font-black">{userDraftAdvances.length}</Badge>
                                </TabsTrigger>
                                <TabsTrigger value="summary" className="h-10 px-3 rounded-xl text-xs font-extrabold text-slate-600 hover:text-slate-900 data-[state=active]:bg-gradient-to-r data-[state=active]:from-violet-600 data-[state=active]:to-purple-600 data-[state=active]:text-white data-[state=active]:shadow-md flex items-center justify-center gap-1.5 transition-all">
                                    <Layers className="h-3.5 w-3.5 shrink-0" />
                                    <span className="truncate">Summary Report</span>
                                </TabsTrigger>
                                <TabsTrigger value="pending" className="h-10 px-3 rounded-xl text-xs font-extrabold text-slate-600 hover:text-slate-900 data-[state=active]:bg-gradient-to-r data-[state=active]:from-amber-600 data-[state=active]:to-orange-600 data-[state=active]:text-white data-[state=active]:shadow-md flex items-center justify-center gap-1.5 transition-all">
                                    <Clock className="h-3.5 w-3.5 shrink-0" />
                                    <span className="truncate">Awaiting Approval</span>
                                    <Badge variant="destructive" className="ml-1 text-[10px] font-black">{awaitingApprovalAdvances.length}</Badge>
                                </TabsTrigger>
                                <TabsTrigger value="approved" className="h-10 px-3 rounded-xl text-xs font-extrabold text-slate-600 hover:text-slate-900 data-[state=active]:bg-gradient-to-r data-[state=active]:from-teal-600 data-[state=active]:to-emerald-600 data-[state=active]:text-white data-[state=active]:shadow-md flex items-center justify-center gap-1.5 transition-all">
                                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                                    <span className="truncate">Approved</span>
                                </TabsTrigger>
                                <TabsTrigger value="approved-summary" className="h-10 px-3 rounded-xl text-xs font-extrabold text-slate-600 hover:text-slate-900 data-[state=active]:bg-gradient-to-r data-[state=active]:from-slate-800 data-[state=active]:to-slate-950 data-[state=active]:text-white data-[state=active]:shadow-md flex items-center justify-center gap-1.5 transition-all">
                                    <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" />
                                    <span className="truncate">Previous Approved</span>
                                    <Badge variant="secondary" className="ml-1 bg-emerald-100 text-emerald-800 border-none text-[10px] font-black">{branchApprovedSummaryGroups.length}</Badge>
                                </TabsTrigger>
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

                        <TabsContent value="approved-summary" className="m-0 focus-visible:ring-0">
                            {renderPreviousApprovedSummaryContent(branchApprovedSummaryGroups, 'Branch Approved Advance Summaries')}
                        </TabsContent>
                    </Tabs>
                </Card>
            )}
        </div>
    )
}
