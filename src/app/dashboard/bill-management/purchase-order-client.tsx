'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { CreatePurchaseOrderDialog } from './create-po-dialog';
import { PhysicalVerificationRegister } from './physical-verification-register';
import { getPurchaseOrderColumns } from './po-columns';
import { PartiesTable } from '@/components/parties/parties-table';
import { format } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { 
    Users, 
    User, 
    FileText, 
    ExternalLink, 
    ClipboardList, 
    Send, 
    Users2, 
    PackageCheck, 
    FileSearch, 
    ShieldCheck, 
    Wallet, 
    History, 
    X,
    PlusCircle,
    CheckCircle2,
    Search,
    Fingerprint,
    Timer,
    Database,
    Boxes,
    Zap,
    Download,
    FileCheck2,
    Printer
} from 'lucide-react';
import { printCustomOfficialLetter } from '@/lib/print-letter-service';
import Image from 'next/image';
import type { PurchaseOrder } from '@/lib/types';
import { isPdf, openDocument } from '@/lib/utils';
import { generatePurchaseDossierPdf } from '@/lib/purchase-dossier-pdf';
import { formatSecurityKey } from '@/lib/purchase-security-key';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Table, TableBody, TableCell, TableRow } from '@/components/ui/table';
import { OrderFlowNetworkWarning } from '@/components/network/offline-guard';
import { hasPermission } from '@/lib/permission-presets';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
});

interface WorkflowStep {
    id: string;
    label: string;
    description: string;
    icon: React.ElementType;
}

const steps: WorkflowStep[] = [
    { id: 'purchase-order', label: 'Requisition', description: 'Create PO from budget', icon: ClipboardList },
    { id: 'purchase-status', label: 'Tracking Hub', description: 'Track your requests', icon: Send },
    { id: 'purchase-committee', label: 'Committee', description: 'Verify & Record Bill', icon: Users2 },
    { id: 'store', label: 'Store Receipt', description: 'Receive physical goods', icon: PackageCheck },
    { id: 'bill-review', label: 'Audit Hub', description: 'Audit verification', icon: FileSearch },
    { id: 'approval', label: 'Management', description: 'Final authorization', icon: ShieldCheck },
    { id: 'payment', label: 'Disbursement', description: 'Release funds', icon: Wallet },
    { id: 'paid-history', label: 'Archive', description: 'Full audit log', icon: History },
];

export function PurchaseOrderClient() {
    const { purchaseOrders, isLoading, advances, currentUser, currentUserProfile, teamMembers, allUsers, currentUserRole, getUserName, getEntityName, parties } = useData();
    const [selectedPOId, setSelectedPOId] = React.useState<string | null>(null);
    const [selectedCommitteeMemberId, setSelectedCommitteeMemberId] = React.useState<string | null>(null);
    const [activeWorkflowTab, setActiveWorkflowTab] = React.useState('purchase-order');
    const [searchQuery, setSearchQuery] = React.useState('');
    const { toast } = useToast();

    const poColumns = React.useMemo(() => getPurchaseOrderColumns(), []);
    
    const isAdmin = currentUserRole === 'admin';
    const isBranch = currentUserRole === 'branch';
    const can = (perm: string) => hasPermission(perm, currentUserRole, currentUserProfile?.assignedDuties);

    const canCreatePurchaseOrders = can('canCreatePurchaseOrders');
    const canAccessPurchaseStatus = can('canAccessPurchaseStatus') || canCreatePurchaseOrders;
    const canAccessPurchaseCommittee = can('canAccessPurchaseCommittee');
    const canAccessStoreReceipt = can('canAccessStoreReceipt');
    const canAccessBillReview = can('canAccessBillReview');
    const canApprovePurchaseOrders = can('canApprovePurchaseOrders');
    const canRecordPayments = can('canRecordPayments');

    const selectedPO = React.useMemo(() => 
        (purchaseOrders || []).find(po => po.id === selectedPOId), 
    [purchaseOrders, selectedPOId]);

    const filteredPOs = React.useMemo(() => {
        let list = purchaseOrders || [];
        if (searchQuery) {
            const q = searchQuery.toLowerCase();
            list = list.filter(po => 
                po.purpose.toLowerCase().includes(q) || 
                getUserName(po.branchId).toLowerCase().includes(q) ||
                (po.budgetHeadId && getEntityName(po.budgetHeadId).toLowerCase().includes(q))
            );
        }
        return list;
    }, [purchaseOrders, searchQuery, getUserName, getEntityName]);

    const myCreatedPOs = React.useMemo(() => filteredPOs.filter(po => po.createdBy === currentUser?.uid), [filteredPOs, currentUser]);
    const draftPOs = React.useMemo(() => myCreatedPOs.filter(po => po.status === 'Draft'), [myCreatedPOs]);
    const submittedPOs = React.useMemo(() => myCreatedPOs.filter(po => po.status === 'Submitted'), [myCreatedPOs]);
    const approvedByBranchPOs = React.useMemo(() => myCreatedPOs.filter(po => po.status === 'Approved by Branch'), [myCreatedPOs]);
    
    const withPurchaseCommitteePOs = React.useMemo(() => {
        return filteredPOs.filter(po => {
            if (po.status !== 'With Purchase Committee' && po.status !== 'Pending Branch Tax Entry') return false;
            if (currentUserRole === 'admin' || currentUserRole === 'branch') return true;
            return po.assignedToUserIds?.includes(currentUser?.uid || '');
        });
    }, [filteredPOs, currentUserRole, currentUser]);

    const displayedCommitteePOs = React.useMemo(() => {
        if (!selectedCommitteeMemberId) return withPurchaseCommitteePOs;
        return withPurchaseCommitteePOs.filter(po => 
            po.assignedToUserIds?.includes(selectedCommitteeMemberId) || 
            (po.committeeDetails?.members || []).some(m => m.userId === selectedCommitteeMemberId)
        );
    }, [withPurchaseCommitteePOs, selectedCommitteeMemberId]);

    const committeeOrdersWithBillsCount = React.useMemo(() => {
        return withPurchaseCommitteePOs.filter(po => 
            (po.documents || []).some(d => d.type === 'Invoice' || d.type === 'Bill' || d.type === 'Cash Memo')
        ).length;
    }, [withPurchaseCommitteePOs]);

    const withStorePOs = React.useMemo(() => filteredPOs.filter(po => po.status === 'With Store'), [filteredPOs]);
    const pendingBillReviewPOs = React.useMemo(() => filteredPOs.filter(po => po.status === 'Pending Bill Review' || po.status === 'Pending Final Branch Verification' || po.status === 'Pending Branch Tax Entry'), [filteredPOs]);
    const awaitingFinalApprovalPOs = React.useMemo(() => filteredPOs.filter(po => po.status === 'Awaiting Final Approval'), [filteredPOs]);
    const approvedPOs = React.useMemo(() => filteredPOs.filter(po => po.status === 'Approved'), [filteredPOs]);
    const paidPOs = React.useMemo(() => filteredPOs.filter(po => po.status === 'Paid'), [filteredPOs]);

    const committeeMembers = React.useMemo(() => {
        return (teamMembers || []).filter(m => m.assignedDuties?.['canAccessPurchaseCommittee'] !== false);
    }, [teamMembers]);

    const userFinanceItems = React.useMemo(() => {
        if (!advances || !currentUser || !parties) return [];
        const myEmpId = currentUserProfile?.employeeId || currentUserProfile?.linkedEmployeeDocId;
        return advances
            .filter(a => {
                const isUser = a.userId === currentUser.uid || (myEmpId && ((a as any).employeeId === myEmpId || a.userId === myEmpId));
                const isApproved = a.status === 'Approved';
                const head = parties.find(p => p.id === a.budgetHeadId);
                const isActive = head ? (head.isActive !== false) : true;
                return isUser && isApproved && isActive;
            })
            .map(a => {
                const head = parties.find(p => p.id === a.budgetHeadId);
                const budgetName = head?.name || a.budget || (a.type === 'manual_credit' ? 'Opening Balance' : 'General Advance Fund');
                return {
                    id: a.budgetHeadId || a.id,
                    advanceId: a.id,
                    date: a.date,
                    budgetName,
                    description: a.type === 'manual_credit' && a.budget === 'Opening Balance' ? (a.description || 'Opening Balance') : `${budgetName}: ${a.description || 'Allotment'}`,
                    amount: a.amount,
                    type: a.type === 'manual_credit' && a.budget === 'Opening Balance' ? 'Opening Balance' : 'Advance'
                };
            })
            .sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    }, [advances, currentUser, parties]);

    const handleRowClick = (po: PurchaseOrder) => {
        setSelectedPOId(po.id === selectedPOId ? null : po.id);
    };

    const filteredSteps = steps.filter(step => {
        if (step.id === 'purchase-status' && !canAccessPurchaseStatus) return false;
        if (step.id === 'purchase-committee' && !canAccessPurchaseCommittee) return false;
        if (step.id === 'store' && !canAccessStoreReceipt) return false;
        if (step.id === 'bill-review' && !canAccessBillReview) return false;
        if (step.id === 'approval' && !canApprovePurchaseOrders) return false;
        if (step.id === 'payment' && !canRecordPayments) return false;
        return true;
    });

    React.useEffect(() => {
        if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('tab') === 'payment') {
            setActiveWorkflowTab('payment');
        }
    }, []);

    React.useEffect(() => {
        if (filteredSteps.length > 0 && !filteredSteps.some(s => s.id === activeWorkflowTab)) {
            setActiveWorkflowTab(filteredSteps[0].id);
        }
    }, [filteredSteps, activeWorkflowTab]);

    const stepCounts = React.useMemo(() => {
        return {
            'purchase-order': userFinanceItems.length,
            'purchase-status': myCreatedPOs.filter(p => p.status !== 'Paid').length,
            'purchase-committee': withPurchaseCommitteePOs.length,
            'store': withStorePOs.length,
            'bill-review': pendingBillReviewPOs.length,
            'approval': awaitingFinalApprovalPOs.length,
            'payment': approvedPOs.length,
            'paid-history': paidPOs.length,
        } as Record<string, number>;
    }, [userFinanceItems, myCreatedPOs, withPurchaseCommitteePOs, withStorePOs, pendingBillReviewPOs, awaitingFinalApprovalPOs, approvedPOs, paidPOs]);

    // Purchase dashboard roll-up: one place to see the whole procurement pipeline.
    const poValue = (po: PurchaseOrder) =>
        (po.purchaseDetails?.items.reduce((s, i) => s + (i.quantity * i.rate), 0) || po.items.reduce((s, i) => s + i.estimatedAmount, 0));

    const dashboardMetrics = React.useMemo(() => {
        const pos = purchaseOrders || [];
        const active = pos.filter(po => !['Paid', 'Closed', 'Rejected by Branch', 'Rejected by Admin'].includes(po.status));
        return {
            activeCount: active.length,
            openValue: active.reduce((sum, po) => sum + (poValue(po) || 0), 0),
            awaitingAction: withPurchaseCommitteePOs.length + withStorePOs.length + pendingBillReviewPOs.length + awaitingFinalApprovalPOs.length,
            releasedCount: paidPOs.length,
            releasedValue: paidPOs.reduce((sum, po) => sum + (poValue(po) || 0), 0),
        };
    }, [purchaseOrders, withPurchaseCommitteePOs, withStorePOs, pendingBillReviewPOs, awaitingFinalApprovalPOs, paidPOs]);

    return (
        <div className="space-y-6 text-slate-900 animate-in fade-in duration-500">
            <OrderFlowNetworkWarning />
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 no-print bg-white/70 dark:bg-slate-900/70 p-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm backdrop-blur-md">
                <div className="relative w-full sm:w-96">
                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input 
                        placeholder="Search requisition, branch, or head..." 
                        value={searchQuery}
                        onChange={e => setSearchQuery(e.target.value)}
                        className="pl-9 h-10 rounded-xl bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-sm focus-visible:ring-primary/20"
                    />
                </div>
                {!isAdmin && canCreatePurchaseOrders && (
                    <CreatePurchaseOrderDialog trigger={
                        <Button className="w-full sm:w-auto h-10 px-5 rounded-xl font-bold shadow-md active:scale-95 transition-all bg-primary hover:bg-primary/90 text-white">
                            <PlusCircle className="mr-2 h-4 w-4" /> New Requisition
                        </Button>
                    } />
                )}
            </div>

            {/* ── PURCHASE DASHBOARD & HUB ───────────────────────────────── */}
            <section className="rounded-3xl border border-slate-200 bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 p-5 text-white shadow-lg">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div>
                        <div className="flex flex-wrap items-center gap-2">
                            <Badge className="bg-amber-400 text-slate-950 font-black text-[10px] tracking-wider">
                                PURCHASE HUB
                            </Badge>
                            <span className="text-[11px] font-mono text-slate-300">
                                {filteredSteps.length} workflow stages
                            </span>
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                    printCustomOfficialLetter({
                                        title: 'SGPC Institutional Procurement & Official Letter Desk',
                                        subtitle: 'Central Procurement Sanction Order & Dispatch Memo',
                                        branchName: currentUserProfile?.branchId || 'Directorate of Education & Finance',
                                        budgetHead: 'General Institutional Fund / Sanctioned Budget',
                                        content: 'Official procurement letter issued under the authority of SGPC Central Directorate. This official correspondence certifies budgetary concurrence, compliance with financial rules, and authorized vendor fulfillment.'
                                    });
                                }}
                                className="h-6 rounded-lg bg-white/10 hover:bg-white/20 text-white border-white/20 text-[10px] font-black gap-1 px-2.5 transition-all shadow-sm"
                            >
                                <Printer className="h-3 w-3 text-amber-300" />
                                <span>Official Letter Desk</span>
                            </Button>
                        </div>
                        <h2 className="text-lg font-black uppercase tracking-tight mt-1.5">
                            Purchase &amp; Procurement Dashboard
                        </h2>
                        <p className="text-[11px] text-slate-300 mt-0.5 max-w-2xl">
                            Requisition to disbursement in one place. Live counts for every stage are shown below; pick a stage to work on it.
                        </p>
                    </div>
                    <div className="text-left sm:text-right shrink-0">
                        <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                            Open Commitment
                        </p>
                        <p className="text-2xl font-black font-mono text-amber-300">
                            {currencyFormatter.format(dashboardMetrics.openValue)}
                        </p>
                        <p className="text-[10px] font-bold text-slate-400 mt-0.5">
                            {currencyFormatter.format(dashboardMetrics.releasedValue)} released
                        </p>
                    </div>
                </div>

                <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                    {[
                        { label: 'Active Requisitions', value: dashboardMetrics.activeCount, tone: 'text-white' },
                        { label: 'Awaiting Action', value: dashboardMetrics.awaitingAction, tone: 'text-amber-300' },
                        { label: 'With Committee', value: withPurchaseCommitteePOs.length, tone: 'text-white' },
                        { label: 'Store Pending', value: withStorePOs.length, tone: 'text-white' },
                        { label: 'Ready to Pay', value: approvedPOs.length, tone: 'text-emerald-300' },
                        { label: 'Released', value: dashboardMetrics.releasedCount, tone: 'text-emerald-300' },
                    ].map((card) => (
                        <div key={card.label} className="rounded-2xl bg-white/10 border border-white/10 p-3">
                            <p className="text-[9px] font-black uppercase tracking-widest text-slate-300 leading-tight">
                                {card.label}
                            </p>
                            <p className={cn('text-xl font-black font-mono mt-1', card.tone)}>{card.value}</p>
                        </div>
                    ))}
                </div>
            </section>

            <Tabs value={activeWorkflowTab} onValueChange={(val) => { setActiveWorkflowTab(val); setSelectedPOId(null); }} className="space-y-6">
                <div className="w-full">
                    <TabsList className="h-auto w-full bg-slate-100/90 dark:bg-slate-800/90 p-1.5 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 items-stretch gap-1.5 backdrop-blur-md shadow-sm">
                        {filteredSteps.map((step, idx) => {
                            const count = stepCounts[step.id] || 0;
                            return (
                                <TabsTrigger 
                                    key={step.id} 
                                    value={step.id}
                                    className={cn(
                                        "flex flex-col items-center justify-center gap-1 py-2 px-2 min-w-0 rounded-xl transition-all duration-200 text-[11px] font-bold text-slate-600 dark:text-slate-300",
                                        "data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-sm data-[state=active]:border data-[state=active]:border-slate-200/80 dark:data-[state=active]:border-slate-700",
                                        "hover:text-slate-900 dark:hover:text-white"
                                    )}
                                >
                                    <step.icon className="h-4 w-4 shrink-0" />
                                    <span className="truncate max-w-full">{step.label}</span>
                                    {count > 0 && (
                                        <Badge variant="secondary" className={cn(
                                            "h-5 min-w-[20px] px-1.5 rounded-full text-[10px] font-black shrink-0",
                                            activeWorkflowTab === step.id ? "bg-primary/10 text-primary" : "bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300"
                                        )}>
                                            {count}
                                        </Badge>
                                    )}
                                </TabsTrigger>
                            );
                        })}
                    </TabsList>
                </div>

                <div className="pt-2">
                    <TabsContent value="purchase-order" className="m-0 focus-visible:ring-0">
                        <Card className="border border-white/40 shadow-[0_8px_30px_rgb(0,0,0,0.12)] bg-white/70 backdrop-blur-2xl dark:bg-slate-900/70 rounded-[3rem] overflow-hidden">
                            <CardHeader className="bg-gradient-to-r from-primary/5 via-primary/10 to-transparent border-b border-white/20 py-10 px-10">
                                <div className="flex justify-between items-center">
                                    <div>
                                        <CardTitle className="text-2xl font-black uppercase tracking-tight text-slate-900">Procurement Requisition</CardTitle>
                                        <CardDescription className="font-medium text-base text-slate-600">Initiate a formal demand against your authorized branch budget heads.</CardDescription>
                                    </div>
                                    {!isAdmin && canCreatePurchaseOrders && <CreatePurchaseOrderDialog />}
                                </div>
                            </CardHeader>
                            <CardContent className="p-10">
                                <div className="space-y-8">
                                    <h3 className="text-xs font-black uppercase tracking-[0.3em] text-primary/40 flex items-center gap-3">
                                        <Wallet className="h-4 w-4" />
                                        Verified Allotments for Purchase
                                    </h3>
                                    <div className="grid gap-6">
                                        {userFinanceItems.length > 0 ? (
                                            userFinanceItems.map(item => (
                                                <div key={item.id} className="flex items-center justify-between p-6 rounded-[2rem] border border-white/40 bg-white/60 backdrop-blur-lg hover:border-primary/40 transition-all duration-300 group shadow-sm hover:shadow-xl hover:-translate-y-1 text-slate-900">
                                                    <div className="flex items-center gap-6">
                                                        <div className="h-16 w-16 rounded-[1.5rem] bg-muted/50 flex items-center justify-center text-muted-foreground group-hover:bg-primary/10 group-hover:text-primary group-hover:rotate-3 transition-all shadow-inner">
                                                            <Database className="h-8 w-8" />
                                                        </div>
                                                        <div className='space-y-1'>
                                                            <p className="font-black text-base uppercase tracking-tight text-slate-800">{item.description}</p>
                                                            <p className="text-[10px] text-muted-foreground uppercase font-black tracking-widest flex items-center gap-2">
                                                                <CheckCircle2 className='h-3 w-3 text-green-500' />
                                                                {item.type} • Authorized on {format(new Date(item.date), 'dd MMM yyyy')}
                                                            </p>
                                                        </div>
                                                    </div>
                                                    <div className="flex items-center gap-12 text-right">
                                                        <div>
                                                            <p className="text-[10px] text-muted-foreground uppercase font-black tracking-widest mb-1 opacity-50">Current Capacity</p>
                                                            <p className="font-black text-2xl tracking-tighter text-primary font-mono">{currencyFormatter.format(item.amount)}</p>
                                                        </div>
                                                        {!isAdmin && canCreatePurchaseOrders && (
                                                            <CreatePurchaseOrderDialog 
                                                                trigger={<Button variant="outline" size="lg" className="rounded-2xl font-black uppercase text-[10px] tracking-widest border-primary/20 text-primary hover:bg-primary/5 h-12 px-8 shadow-sm">Initialize PO</Button>} 
                                                                preselectedBudgetHeadId={item.id} 
                                                                preselectedBudgetName={item.budgetName}
                                                            />
                                                        )}
                                                    </div>
                                                </div>
                                            ))
                                        ) : (
                                            <div className="p-32 text-center text-muted-foreground border-4 border-dashed rounded-[4rem] bg-muted/5">
                                                <div className='h-20 w-20 rounded-[2.5rem] bg-muted flex items-center justify-center mx-auto mb-6 shadow-inner'>
                                                    <Zap className="h-10 w-10 text-muted-foreground/20" />
                                                </div>
                                                <p className="font-black text-2xl uppercase tracking-tighter text-slate-400">Registry Empty</p>
                                                <p className="text-sm font-medium mt-2">No active advance allotments or fund openings found for this branch.</p>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </CardContent>
                        </Card>
                    </TabsContent>

                    <TabsContent value="purchase-status" className="m-0 focus-visible:ring-0">
                        <Card className="rounded-[3.5rem] border-none shadow-2xl overflow-hidden bg-white dark:bg-slate-900">
                            <CardHeader className="flex flex-row items-center justify-between border-b py-10 px-10 bg-muted/30">
                                <div className='text-slate-900'>
                                    <CardTitle className="text-2xl font-black uppercase tracking-tight">Status Journal</CardTitle>
                                    <CardDescription className="font-medium text-base text-slate-600">Track requisition cycles from internal draft to final disbursement.</CardDescription>
                                </div>
                                {!isAdmin && canCreatePurchaseOrders && <CreatePurchaseOrderDialog />}
                            </CardHeader>
                            <CardContent className="p-0">
                                <PartiesTable columns={poColumns} data={myCreatedPOs} isLoading={isLoading} noResultsMessage="No active requisitions identified." onRowClick={handleRowClick} selectedRowId={selectedPOId || undefined} hideSearch={true} />
                            </CardContent>
                        </Card>
                    </TabsContent>

                    <TabsContent value="purchase-committee" className="m-0 focus-visible:ring-0 space-y-10">
                        <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
                            <Card className="lg:col-span-1 rounded-[2.5rem] bg-indigo-600 text-white border-none shadow-xl relative overflow-hidden group">
                                <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:scale-110 transition-transform"><Users2 className="h-20 w-20" /></div>
                                <CardHeader className="pb-4 border-b border-white/10">
                                    <div className="flex items-center justify-between">
                                        <CardTitle className="text-sm font-black uppercase tracking-[0.2em] text-white/80">Authorized Committee</CardTitle>
                                        <Badge className="bg-white/20 text-white font-mono text-[10px]">{committeeMembers.length} Members</Badge>
                                    </div>
                                    <p className="text-[10px] text-white/60 font-medium pt-1">
                                        Appointed strictly under written Principal Sanction Order. Click any member to filter their orders &amp; bills.
                                    </p>
                                    {selectedCommitteeMemberId && (
                                        <Button
                                            size="sm"
                                            variant="secondary"
                                            onClick={() => setSelectedCommitteeMemberId(null)}
                                            className="mt-2 h-7 rounded-xl text-[10px] font-black bg-white text-indigo-700 hover:bg-white/90 w-full"
                                        >
                                            Show All Committee Orders
                                        </Button>
                                    )}
                                </CardHeader>
                                <CardContent className="pt-4">
                                    <div className="flex flex-col gap-2 max-h-[380px] overflow-y-auto pr-1">
                                        {committeeMembers.length > 0 ? (
                                            committeeMembers.map((m, idx) => {
                                                const isSelected = selectedCommitteeMemberId === m.id;
                                                const assignedOrdersCount = withPurchaseCommitteePOs.filter(po => 
                                                    po.assignedToUserIds?.includes(m.id) || 
                                                    (po.committeeDetails?.members || []).some(mem => mem.userId === m.id)
                                                ).length;

                                                return (
                                                    <button
                                                        key={m.id}
                                                        type="button"
                                                        onClick={() => setSelectedCommitteeMemberId(isSelected ? null : m.id)}
                                                        className={cn(
                                                            "w-full text-left flex items-center justify-between gap-3 p-3 rounded-2xl border transition-all cursor-pointer",
                                                            isSelected 
                                                                ? "bg-white text-indigo-950 border-white shadow-lg scale-[1.02]" 
                                                                : "bg-white/10 border-white/15 text-white hover:bg-white/15 shadow-inner"
                                                        )}
                                                    >
                                                        <div className="flex items-center gap-2.5 min-w-0">
                                                            <div className={cn(
                                                                "h-8 w-8 rounded-xl flex items-center justify-center font-black text-xs shrink-0",
                                                                isSelected ? "bg-indigo-600 text-white" : "bg-white text-indigo-600"
                                                            )}>
                                                                {idx + 1}
                                                            </div>
                                                            <div className="min-w-0">
                                                                <p className="text-[11px] font-black uppercase tracking-tight truncate">{m.name}</p>
                                                                <p className={cn("text-[9px] font-medium", isSelected ? "text-indigo-700" : "text-white/60")}>
                                                                    {idx === 0 ? 'Convener' : idx === 1 ? 'Inspector' : idx === 2 ? 'Accounts Member' : 'Associate Staff'}
                                                                </p>
                                                            </div>
                                                        </div>
                                                        <Badge variant="outline" className={cn(
                                                            "text-[9px] font-black font-mono shrink-0",
                                                            isSelected ? "border-indigo-300 text-indigo-800" : "border-white/30 text-white"
                                                        )}>
                                                            {assignedOrdersCount} POs
                                                        </Badge>
                                                    </button>
                                                );
                                            })
                                        ) : (
                                            <span className="text-[10px] font-black uppercase text-white/40 italic">No members assigned to this hub.</span>
                                        )}
                                    </div>
                                </CardContent>
                            </Card>
                            <Card className="lg:col-span-3 rounded-[3rem] border-none shadow-2xl overflow-hidden bg-white">
                                <CardHeader className="border-b py-8 px-10 bg-muted/30 text-slate-900">
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                        <div>
                                            <CardTitle className="text-xl font-black">Committee Verification Bench</CardTitle>
                                            <CardDescription className="font-medium">
                                                Record and verify actual vendor bills against authorized requisitions.
                                                {selectedCommitteeMemberId && (
                                                    <span className="text-indigo-700 font-bold ml-1">
                                                        Filtered for: {committeeMembers.find(m => m.id === selectedCommitteeMemberId)?.name || 'Selected Member'}
                                                    </span>
                                                )}
                                            </CardDescription>
                                        </div>
                                        <div className="flex items-center gap-2 flex-wrap">
                                            {selectedCommitteeMemberId && (
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    onClick={() => setSelectedCommitteeMemberId(null)}
                                                    className="h-8 rounded-xl text-xs font-bold border-indigo-200 text-indigo-700"
                                                >
                                                    Clear Filter
                                                </Button>
                                            )}
                                            <Badge variant="outline" className="text-xs font-bold font-mono bg-indigo-50 text-indigo-900 border-indigo-200">
                                                {displayedCommitteePOs.length} Active Orders
                                            </Badge>
                                            <Badge variant="outline" className="text-xs font-bold font-mono bg-emerald-50 text-emerald-800 border-emerald-200">
                                                {committeeOrdersWithBillsCount} Bills Attached
                                            </Badge>
                                        </div>
                                    </div>
                                </CardHeader>
                                <CardContent className="p-0">
                                    <PartiesTable columns={poColumns} data={displayedCommitteePOs} isLoading={isLoading} noResultsMessage="Queue empty: No orders awaiting verification." onRowClick={handleRowClick} selectedRowId={selectedPOId || undefined} hideSearch={true} />
                                </CardContent>
                            </Card>
                        </div>
                    </TabsContent>

                    <TabsContent value="store" className="m-0 focus-visible:ring-0">
                        <Card className="rounded-[3.5rem] border-none shadow-2xl overflow-hidden bg-white">
                            <CardHeader className="border-b py-10 px-10 bg-indigo-50 text-slate-900">
                                <div className='flex items-center gap-4'>
                                    <div className='h-12 w-12 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-lg'><PackageCheck className='h-6 w-6'/></div>
                                    <div>
                                        <CardTitle className="text-2xl font-black">Store Confirmation (GRN)</CardTitle>
                                        <CardDescription className="font-medium text-slate-600">Audit physical arrival of procurement items.</CardDescription>
                                    </div>
                                </div>
                            </CardHeader>
                            <CardContent className="p-0">
                                <PartiesTable columns={poColumns} data={withStorePOs} isLoading={isLoading} noResultsMessage="No physical items pending store receipt." onRowClick={handleRowClick} selectedRowId={selectedPOId || undefined} hideSearch={true} />
                            </CardContent>
                        </Card>
                    </TabsContent>

                    <TabsContent value="bill-review" className="m-0 focus-visible:ring-0">
                        <Card className="rounded-[3.5rem] border-none shadow-2xl overflow-hidden bg-white">
                            <CardHeader className="border-b py-10 px-10 bg-slate-900 text-white">
                                <div className='flex items-center gap-4'>
                                    <div className='h-12 w-12 rounded-2xl bg-white/10 text-white flex items-center justify-center border border-white/10 shadow-inner'><FileSearch className='h-6 w-6'/></div>
                                    <div>
                                        <CardTitle className="text-2xl font-black">Forensic Bill Review</CardTitle>
                                        <CardDescription className="font-medium text-white/40">Verify physical bills and signature specimens.</CardDescription>
                                    </div>
                                </div>
                            </CardHeader>
                            <CardContent className="p-0">
                                <PartiesTable columns={poColumns} data={pendingBillReviewPOs} isLoading={isLoading} noResultsMessage="Registry clear: No bills pending audit review." onRowClick={handleRowClick} selectedRowId={selectedPOId || undefined} hideSearch={true} />
                            </CardContent>
                        </Card>
                    </TabsContent>

                    <TabsContent value="approval" className="m-0 focus-visible:ring-0">
                        <Card className="rounded-[3.5rem] border-none shadow-2xl overflow-hidden bg-white">
                            <CardHeader className="border-b py-10 px-10 bg-primary text-white">
                                <div className='flex items-center gap-4'>
                                    <div className='h-12 w-12 rounded-2xl bg-white/10 text-white flex items-center justify-center shadow-inner'><ShieldCheck className='h-6 w-6'/></div>
                                    <div>
                                        <CardTitle className="text-2xl font-black">Institutional Authorization</CardTitle>
                                        <CardDescription className="font-medium text-white/60">Final executive sign-off for audited release.</CardDescription>
                                    </div>
                                </div>
                            </CardHeader>
                            <CardContent className="p-0">
                                <PartiesTable columns={poColumns} data={awaitingFinalApprovalPOs} isLoading={isLoading} noResultsMessage="Authorization queue clear." onRowClick={handleRowClick} selectedRowId={selectedPOId || undefined} hideSearch={true} />
                            </CardContent>
                        </Card>
                    </TabsContent>

                    <TabsContent value="payment" className="m-0 focus-visible:ring-0">
                        <Card className="rounded-[3.5rem] border-none shadow-2xl overflow-hidden bg-white">
                            <CardHeader className="border-b py-10 px-10 bg-green-600 text-white">
                                <div className='flex items-center gap-4'>
                                    <div className='h-12 w-12 rounded-2xl bg-white/20 text-white flex items-center justify-center shadow-lg'><Wallet className='h-6 w-6'/></div>
                                    <div>
                                        <CardTitle className="text-2xl font-black">Payment Disbursement</CardTitle>
                                        <CardDescription className="font-medium text-white/80">Issue and log payment details for audited requisitions.</CardDescription>
                                    </div>
                                </div>
                            </CardHeader>
                            <CardContent className="p-0">
                                <PartiesTable columns={poColumns} data={approvedPOs} isLoading={isLoading} noResultsMessage="No authorized payments pending execution." onRowClick={handleRowClick} selectedRowId={selectedPOId || undefined} hideSearch={true} />
                            </CardContent>
                        </Card>
                    </TabsContent>

                    <TabsContent value="paid-history" className="m-0 focus-visible:ring-0 space-y-6">
                        <PhysicalVerificationRegister purchaseOrders={paidPOs} />
                        <Card className="rounded-[3.5rem] border-none shadow-2xl overflow-hidden bg-white/50 backdrop-blur-sm">
                            <CardHeader className="border-b py-10 px-10 bg-muted/40">
                                <div className='flex items-center gap-4 text-slate-900'>
                                    <div className='h-12 w-12 rounded-2xl bg-slate-200 text-slate-600 flex items-center justify-center shadow-inner'><History className='h-6 w-6'/></div>
                                    <div>
                                        <CardTitle className="text-2xl font-black">Registry Archive</CardTitle>
                                        <CardDescription className="font-medium text-slate-500">Permanent trail of settled institutional procurements.</CardDescription>
                                    </div>
                                </div>
                            </CardHeader>
                            <CardContent className="p-0">
                                <PartiesTable columns={poColumns} data={paidPOs} isLoading={isLoading} noResultsMessage="Archive empty: No completed transactions found." onRowClick={handleRowClick} selectedRowId={selectedPOId || undefined} hideSearch={true} />
                            </CardContent>
                        </Card>
                    </TabsContent>
                </div>
            </Tabs>

            {selectedPO && (
                <div className="pt-4 animate-in fade-in slide-in-from-bottom-6 duration-700">
                    <Card className="shadow-2xl border-primary/30 rounded-[4rem] overflow-hidden glass-card">
                        <CardHeader className="bg-primary/5 border-b py-12 px-12">
                            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-8">
                                <div className="flex items-start gap-8">
                                    <div className="h-20 w-20 rounded-[2rem] bg-primary text-white flex items-center justify-center shadow-2xl border-8 border-white shrink-0">
                                        <Fingerprint className="h-10 w-10" />
                                    </div>
                                    <div className='text-slate-900 space-y-2'>
                                        <CardTitle className="text-3xl font-black tracking-tighter uppercase">{selectedPO.purpose}</CardTitle>
                                        <div className="flex flex-wrap items-center gap-4">
                                            <Badge className="bg-primary h-7 px-4 font-black uppercase text-[10px] tracking-widest border-none shadow-lg">{selectedPO.status}</Badge>
                                            <Separator orientation='vertical' className='h-4 opacity-20' />
                                            <div className='flex items-center gap-2 text-[10px] font-black uppercase text-muted-foreground tracking-widest'>
                                                <Timer className='h-3.5 w-3.5' /> Logged: {format(new Date(selectedPO.createdAt), 'PPP p')}
                                            </div>
                                            <Separator orientation='vertical' className='h-4 opacity-20' />
                                            <div className='flex items-center gap-2 text-[10px] font-black uppercase text-primary tracking-widest'>
                                                <User className='h-3.5 w-3.5' /> Creator: {getUserName(selectedPO.createdBy)}
                                            </div>
                                            <Separator orientation='vertical' className='h-4 opacity-20' />
                                            <div className='flex items-center gap-2 text-[10px] font-black uppercase text-amber-800 dark:text-amber-300 bg-amber-500/10 px-3 py-1 rounded-xl border border-amber-500/30 tracking-widest font-mono'>
                                                <Fingerprint className='h-3.5 w-3.5' /> Security Key: {selectedPO.physicalVerificationKey || 'Legacy (No Key)'}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                                <div className="flex items-center gap-3">
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={async () => {
                                            try {
                                                const { dataUrl } = await generatePurchaseDossierPdf(selectedPO, {
                                                    branchName: currentUserProfile?.branchName,
                                                    budgetHeadName: selectedPO.budgetHeadId ? getEntityName(selectedPO.budgetHeadId) : undefined,
                                                });
                                                openDocument(dataUrl);
                                            } catch (err: any) {
                                                toast({ variant: 'destructive', title: 'PDF Error', description: err.message });
                                            }
                                        }}
                                        className="h-12 px-4 rounded-2xl font-bold text-xs border-purple-300 text-purple-700 hover:bg-purple-50 gap-2 shadow-sm"
                                    >
                                        <FileCheck2 className="h-4 w-4" />
                                        <span>Single Serial PDF Dossier</span>
                                    </Button>
                                    <Button variant="ghost" size="icon" onClick={() => { setSelectedPOId(null); }} className="rounded-[1.5rem] hover:bg-red-50 hover:text-red-600 h-14 w-14 border shadow-sm">
                                        <X className="h-6 w-6" />
                                    </Button>
                                </div>
                            </div>
                        </CardHeader>
                        <CardContent className="p-12 space-y-12">
                            <div className="grid grid-cols-1 xl:grid-cols-3 gap-12">
                                <div className="xl:col-span-2 space-y-8">
                                    <div className="flex items-center gap-4 mb-2">
                                        <div className="h-1 w-12 bg-primary rounded-full" />
                                        <h3 className="text-xs font-black uppercase tracking-[0.4em] text-slate-400">Documentary Evidence</h3>
                                    </div>
                                    {(selectedPO.documents || []).length > 0 ? (
                                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-8">
                                            {selectedPO.documents.map((doc) => {
                                                const pdf = isPdf(doc.url, doc.fileName, doc.type);
                                                return (
                                                    <div key={doc.id} className="group relative">
                                                        <Card className="overflow-hidden border-2 border-primary/5 shadow-md rounded-[2rem] transition-all duration-500 hover:ring-4 hover:ring-primary/20 hover:shadow-2xl bg-white">
                                                            <div className="aspect-[4/3] relative bg-muted/20">
                                                                {pdf ? (
                                                                    <div className="w-full h-full flex flex-col items-center justify-center p-6">
                                                                        <FileText className="h-16 w-16 text-primary/30" />
                                                                        <span className="text-[10px] mt-3 font-black uppercase text-primary/60 tracking-widest">Audit PDF</span>
                                                                    </div>
                                                                ) : (
                                                                    <Image src={doc.url} alt={doc.fileName} fill className="object-cover group-hover:scale-110 transition-transform duration-700" />
                                                                )}
                                                                <div className="absolute inset-0 bg-slate-900/60 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-all duration-500 backdrop-blur-sm">
                                                                    <Button size="icon" variant="secondary" className="h-14 w-14 rounded-full shadow-2xl scale-75 group-hover:scale-100 transition-transform" onClick={() => openDocument(doc.url)}>
                                                                        <ExternalLink className="h-6 w-6 text-primary" />
                                                                    </Button>
                                                                </div>
                                                            </div>
                                                            <div className="p-5 border-t bg-slate-50/50">
                                                                <Badge variant="outline" className="text-[9px] font-black uppercase tracking-widest text-primary border-primary/20 bg-white mb-2">{doc.type}</Badge>
                                                                <p className="text-[10px] truncate text-slate-600 font-bold mb-3">{doc.fileName}</p>
                                                                <div className="flex items-center gap-2 pt-3 border-t border-dashed opacity-60">
                                                                    <div className="h-5 w-5 rounded-full bg-primary/10 flex items-center justify-center text-primary"><User className="h-3 w-3" /></div>
                                                                    <span className="text-[8px] font-black uppercase tracking-widest truncate">{getUserName(doc.uploadedBy)}</span>
                                                                </div>
                                                            </div>
                                                        </Card>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    ) : (
                                        <div className="text-center py-32 text-muted-foreground bg-muted/5 rounded-[4rem] border-4 border-dashed border-muted/20">
                                            <FileText className="h-20 w-20 mx-auto opacity-10 mb-6" />
                                            <p className="font-black text-xl uppercase tracking-tighter">Evidence Hub Empty</p>
                                            <p className="text-sm font-medium mt-2 max-w-sm mx-auto">Digital copies of physical requisitions and vendor bills will appear here.</p>
                                        </div>
                                    )}
                                </div>

                                <div className="space-y-8">
                                    <div className="flex items-center gap-4 mb-2">
                                        <div className="h-1 w-12 bg-indigo-600 rounded-full" />
                                        <h3 className="text-xs font-black uppercase tracking-[0.4em] text-slate-400">Inventory Sync</h3>
                                    </div>
                                    <Card className="rounded-[3rem] border-none shadow-2xl overflow-hidden bg-white">
                                        <CardHeader className="bg-indigo-50/50 border-b py-6 px-8">
                                            <CardTitle className="text-sm font-black uppercase tracking-widest text-indigo-700 flex items-center gap-2">
                                                <Boxes className="h-4 w-4" />
                                                Procured Items
                                            </CardTitle>
                                        </CardHeader>
                                        <CardContent className="p-0">
                                            <Table>
                                                <TableBody>
                                                    {(selectedPO.purchaseDetails?.items || selectedPO.items).map((item: any, i) => (
                                                        <TableRow key={i} className="border-muted/50 hover:bg-indigo-50/20 transition-colors">
                                                            <TableCell className="pl-8 py-5">
                                                                <p className="font-black text-xs uppercase tracking-tight text-slate-700">{item.name}</p>
                                                                <p className="text-[9px] font-bold text-muted-foreground uppercase">Qty: {item.quantity}</p>
                                                            </TableCell>
                                                            <TableCell className="text-right pr-8">
                                                                <p className="font-black text-sm text-indigo-600">
                                                                    {item.rate ? currencyFormatter.format(item.rate * item.quantity) : currencyFormatter.format(item.estimatedAmount || 0)}
                                                                </p>
                                                            </TableCell>
                                                        </TableRow>
                                                    ))}
                                                </TableBody>
                                            </Table>
                                        </CardContent>
                                        <CardFooter className="bg-indigo-600 p-8 text-white flex items-center justify-between">
                                            <span className="text-[10px] font-black uppercase tracking-widest opacity-60">Aggregate Cycle Value</span>
                                            <span className="text-2xl font-black tracking-tighter">
                                                {currencyFormatter.format(
                                                    (selectedPO.purchaseDetails?.items || []).reduce((s, i) => s + (i.quantity * i.rate), 0) || 
                                                    selectedPO.items.reduce((s, i) => s + (i.estimatedAmount || 0), 0)
                                                )}
                                            </span>
                                        </CardFooter>
                                    </Card>
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                </div>
            )}
        </div>
    );
}