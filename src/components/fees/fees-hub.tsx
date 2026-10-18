'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useFirestore } from '@/firebase/provider';
import { collection, query, where, getDocs, onSnapshot } from 'firebase/firestore';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { 
    Users, 
    Landmark, 
    Calculator, 
    FileText, 
    Settings2, 
    TrendingUp, 
    ArrowUpRight, 
    CheckCircle2, 
    Search,
    IndianRupee,
    UserPlus,
    LayoutGrid,
    Target,
    Activity,
    CreditCard,
    LibraryBig,
    ShieldCheck,
    ChevronRight,
    Smartphone,
    QrCode,
    Sparkles,
    Filter,
    GraduationCap,
    Clock,
    PhoneCall,
    BookOpen,
    Layers,
    FileSpreadsheet,
    Upload,
    ArrowRight,
    FileDown,
    Printer,
    Download,
    BarChart3,
    TrendingDown,
    ArrowDownRight,
    RefreshCw,
    AlertCircle,
    UserCheck,
    TicketPercent,
    ChevronDown,
    ChevronUp,
    AlertTriangle,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { StudentFeeLedger } from './student-fee-ledger';
import { AddStudentDialog } from './add-student-dialog';
import { ImportStudentsDialog } from '@/components/fees/import-students-dialog';
import { AddClassDialog } from './add-class-dialog';
import { EditClassDialog } from './edit-class-dialog';
import { FeeStructureDialog } from './fee-structure-dialog';
import ManageDiscountsTab from './manage-discounts-tab';
import { ReportsHub } from './reports-hub';
import { EditStudentDialog } from './edit-student-dialog';
import { OnlinePaymentPortal } from './online-payment-portal';
import { StudentPaymentQrDialog } from './student-payment-qr-dialog';
import { ReceiptDesigner } from './receipt-designer';
import { BulkOperationsDialog } from './bulk-operations-dialog';
import { ImportFeeCollectionDialog } from './import-fee-collection-dialog';
import { AIReportGenerator } from './ai-report-generator';


const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

type FeeActionTab = 'collect' | 'allocation' | 'collection-import' | 'bulk-admission' | 'admission';
type FeeWorkflowAction = Exclude<FeeActionTab, 'collect'>;

const feeActionTabs: {
    id: FeeActionTab;
    label: string;
    description: string;
    launchLabel: string;
    icon: typeof IndianRupee;
    accent: string;
    iconColor: string;
}[] = [
    {
        id: 'collect',
        label: 'Collect Fee',
        description: 'Find a student and open their fee ledger.',
        launchLabel: 'Search student ledger',
        icon: IndianRupee,
        accent: 'data-[state=active]:border-orange-400',
        iconColor: 'text-orange-400',
    },
    {
        id: 'allocation',
        label: 'Bulk Allocation Hub',
        description: 'Assign fee structures, concessions, or transport to selected students.',
        launchLabel: 'Open Bulk Allocation Hub',
        icon: Layers,
        accent: 'data-[state=active]:border-violet-400',
        iconColor: 'text-violet-300',
    },
    {
        id: 'collection-import',
        label: 'Upload Fee Collection (Excel)',
        description: 'Import historical or already-received fee collections from a spreadsheet.',
        launchLabel: 'Upload Fee Collection',
        icon: FileSpreadsheet,
        accent: 'data-[state=active]:border-emerald-400',
        iconColor: 'text-emerald-300',
    },
    {
        id: 'bulk-admission',
        label: 'Bulk Admission',
        description: 'Add a student roster by uploading the admission workbook.',
        launchLabel: 'Open Bulk Admission',
        icon: Upload,
        accent: 'data-[state=active]:border-amber-400',
        iconColor: 'text-amber-300',
    },
    {
        id: 'admission',
        label: 'New Admission',
        description: 'Create a single student record using the admission registry.',
        launchLabel: 'Start New Admission',
        icon: UserPlus,
        accent: 'data-[state=active]:border-sky-400',
        iconColor: 'text-sky-300',
    },
];

export function FeesHub() {
    const db = useFirestore();
    const { students, studentReceipts, classFees, feeStructures, currentUserRole, currentUserProfile, currentUser, allUsers, employees } = useData();
    const [activeTab, setActiveTab] = React.useState('fee_dashboard');
    const [configTab, setConfigTab] = React.useState('classes');
    const [admissionsTab, setAdmissionsTab] = React.useState<'matrix' | 'admission' | 'bulk-admission'>('matrix');
    const [reportsTab, setReportsTab] = React.useState<'reports' | 'ai'>('reports');
    const [isChecklistDismissed, setIsChecklistDismissed] = React.useState(false);
    const [selectedStudentId, setSelectedStudentId] = React.useState<string | null>(null);
    const [searchQuery, setSearchQuery] = React.useState('');
    const [selectedClassId, setSelectedClassId] = React.useState<string>('all');
    const [selectedStudentType, setSelectedStudentType] = React.useState<string>('all');
    const [pendingOnlineCount, setPendingOnlineCount] = React.useState<number>(0);
    const [activeAction, setActiveAction] = React.useState<FeeActionTab>('collect');
    const [openAction, setOpenAction] = React.useState<FeeWorkflowAction | null>(null);
    const [feeStudentSearch, setFeeStudentSearch] = React.useState('');

    const branchId = currentUserProfile?.branchId || currentUserProfile?.uid;

    // admin & superadmin = audit/read-only view
    // branch & user (staff) = operational controls
    const isAdmin = currentUserRole === 'admin' || (currentUserRole as string) === 'superadmin' || (currentUserRole as string) === 'super-admin';
    const isBranch = currentUserRole === 'branch';

    // Staff user UID and linked employee identifiers
    const userUid = currentUser?.uid;
    const targetEmpId = currentUserProfile?.linkedEmployeeDocId || currentUserProfile?.employeeId;

    // Classes where current user is mapped as In-Charge
    const staffInChargeClasses = React.useMemo(() => {
        if (!classFees || !userUid) return [];
        return classFees.filter(cf => {
            const inChargeList = cf.inChargeStaffIds || [];
            return inChargeList.includes(userUid) || (targetEmpId && inChargeList.includes(targetEmpId));
        });
    }, [classFees, userUid, targetEmpId]);

    const staffInChargeClassIds = React.useMemo(() => {
        return new Set(staffInChargeClasses.map(c => c.id));
    }, [staffInChargeClasses]);

    // Real-time pending online payments count
    React.useEffect(() => {
        if (!db || !branchId) return;
        try {
            const q = query(
                collection(db, 'online_fee_payments'),
                where('branchId', '==', branchId),
                where('status', '==', 'pending')
            );
            const unsubscribe = onSnapshot(q, (snapshot) => {
                setPendingOnlineCount(snapshot.size);
            }, () => {});
            return () => unsubscribe();
        } catch (_) {}
    }, [db, branchId]);

    const selectedStudent = React.useMemo(() => 
        students?.find(s => s.id === selectedStudentId) || null, 
    [students, selectedStudentId]);

    const stats = React.useMemo(() => {
        const receipts = studentReceipts || [];
        const totalCollected = receipts.reduce((sum, r) => sum + r.amount, 0);
        const todayStr = new Date().toDateString();
        const todayCollected = receipts
            .filter(r => new Date(r.transactionDate).toDateString() === todayStr)
            .reduce((sum, r) => sum + r.amount, 0);

        // Current Month stats
        const currentMonth = new Date().getMonth();
        const currentYear = new Date().getFullYear();
        const thisMonthCollected = receipts
            .filter(r => {
                const d = new Date(r.transactionDate);
                return d.getMonth() === currentMonth && d.getFullYear() === currentYear;
            })
            .reduce((sum, r) => sum + r.amount, 0);

        const cashCollected = receipts.filter(r => r.mode === 'Cash').reduce((sum, r) => sum + r.amount, 0);
        const onlineCollected = receipts.filter(r => ['UPI', 'Online', 'Card', 'Razorpay'].includes(r.mode)).reduce((sum, r) => sum + r.amount, 0);
        const bankCollected = receipts.filter(r => ['Bank', 'Cheque', 'NEFT'].includes(r.mode)).reduce((sum, r) => sum + r.amount, 0);

        const regularStudents = (students || []).filter(s => s.studentType !== 'New').length;
        const newStudents = (students || []).filter(s => s.studentType === 'New').length;
        const transportStudents = (students || []).filter(s => s.transportEnrolled).length;

        // Class breakdown of collections
        const classBreakdown = (classFees || []).map(cf => {
            const classStudents = (students || []).filter(s => s.classId === cf.id);
            const classStudentIds = new Set(classStudents.map(s => s.id));
            const classReceipts = receipts.filter(r => classStudentIds.has(r.studentId));
            const classTotal = classReceipts.reduce((sum, r) => sum + r.amount, 0);
            return {
                id: cf.id,
                name: cf.name,
                section: cf.section,
                studentCount: classStudents.length,
                collected: classTotal,
                receiptCount: classReceipts.length,
            };
        }).sort((a, b) => b.collected - a.collected);

        // Recent 6 transactions for feed
        const recentReceipts = [...receipts]
            .sort((a, b) => new Date(b.transactionDate).getTime() - new Date(a.transactionDate).getTime())
            .slice(0, 6);

        return {
            totalStudents: students?.length || 0,
            regularStudents,
            newStudents,
            transportStudents,
            totalCollected,
            todayCollected,
            thisMonthCollected,
            cashCollected,
            onlineCollected,
            bankCollected,
            classBreakdown,
            recentReceipts,
            receiptsCount: receipts.length,
            activeStructures: feeStructures?.length || 0
        };
    }, [students, studentReceipts, feeStructures, classFees]);

    const filteredStudents = React.useMemo(() => {
        let list = [...(students || [])];

        // If user is a staff member with assigned in-charge classes, default scope to their classes
        if (!isAdmin && !isBranch && staffInChargeClassIds.size > 0 && selectedClassId === 'all') {
            list = list.filter(s => staffInChargeClassIds.has(s.classId));
        }

        if (selectedClassId !== 'all') {
            list = list.filter(s => s.classId === selectedClassId);
        }

        if (selectedStudentType !== 'all') {
            list = list.filter(s => s.studentType === selectedStudentType);
        }

        if (searchQuery.trim()) {
            const q = searchQuery.toLowerCase().trim();
            list = list.filter(s => 
                s.name.toLowerCase().includes(q) || 
                s.admissionNo.toLowerCase().includes(q) ||
                (s.fatherName && s.fatherName.toLowerCase().includes(q)) ||
                (s.phoneNumber && s.phoneNumber.includes(q))
            );
        }
        return list.sort((a,b) => a.name.localeCompare(b.name));
    }, [students, searchQuery, selectedClassId, selectedStudentType, isAdmin, isBranch, staffInChargeClassIds]);

    const feeStudentResults = React.useMemo(() => {
        const queryText = feeStudentSearch.trim().toLowerCase();
        return [...(students || [])]
            .filter(student => {
                if (!queryText) return true;
                return [
                    student.name,
                    student.admissionNo,
                    student.fatherName,
                    student.phoneNumber,
                ].some(value => String(value || '').toLowerCase().includes(queryText));
            })
            .sort((a, b) => a.name.localeCompare(b.name))
            .slice(0, 8);
    }, [students, feeStudentSearch]);

    const handleActionTabChange = (value: string) => {
        setActiveAction(value as FeeActionTab);
    };

    const launchWorkflow = (action: FeeWorkflowAction) => {
        setActiveAction(action);
        setOpenAction(action);
    };

    const handleExportRoster = React.useCallback(() => {
        if (!filteredStudents.length) return;
        const exportData = filteredStudents.map(student => {
            const className = classFees?.find(cf => cf.id === student.classId)?.name || 'N/A';
            return {
                'Admission No': student.admissionNo || '',
                'Student Name': student.name || '',
                'Father Name': student.fatherName || '',
                'Class': className,
                'Section': student.section || 'A',
                'Admission Type': student.studentType || 'Regular',
                'Phone': student.phoneNumber || '',
                'Van Contact': student.privateVanMobile || '',
            };
        });

        const ws = XLSX.utils.json_to_sheet(exportData);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Student Roster');
        XLSX.writeFile(wb, `Student_Roster_${new Date().toISOString().split('T')[0]}.xlsx`);
    }, [filteredStudents, classFees]);

    // Real-data based Setup Checklist for Fee Hub
    const setupChecklistItems = React.useMemo(() => {
        const hasClasses = Boolean(classFees && classFees.length > 0);
        const hasStructures = Boolean(feeStructures && feeStructures.length > 0);
        const hasMappedStudents = Boolean(students && students.some(s => s.feeStructureId || s.classId));
        const hasOnlineGateway = Boolean(pendingOnlineCount >= 0); // Gateway configured/listening
        const hasReceipts = Boolean(studentReceipts && studentReceipts.length > 0);

        return [
            {
                id: 'classes',
                title: 'Classes & Sections Configured',
                description: hasClasses ? `${classFees?.length} classes and sections configured.` : 'Define class sections and assign in-charge staff.',
                done: hasClasses,
                actionLabel: hasClasses ? 'Manage Classes' : 'Configure Classes',
                targetTab: 'setup',
                targetSubtab: 'classes'
            },
            {
                id: 'structures',
                title: 'Fee Structures Created',
                description: hasStructures ? `${feeStructures?.length} standard fee structures established.` : 'Create billing templates and fee categories.',
                done: hasStructures,
                actionLabel: hasStructures ? 'View Structures' : 'Create Structure',
                targetTab: 'setup',
                targetSubtab: 'fee_structures'
            },
            {
                id: 'mapping',
                title: 'Students Assigned & Mapped',
                description: hasMappedStudents ? 'Students enrolled and linked to fee structures.' : 'Assign students to class fee structures in bulk.',
                done: hasMappedStudents,
                actionLabel: 'Fee Allocation Hub',
                targetTab: 'allocation',
                targetSubtab: null
            },
            {
                id: 'gateway',
                title: 'Online Payment Channels',
                description: 'COUPI sovereign zero-fee UPI and Razorpay instant gateway.',
                done: true,
                actionLabel: 'Verify Gateway',
                targetTab: 'verification',
                targetSubtab: null
            },
            {
                id: 'receipts',
                title: 'Receipt Design & First Collection',
                description: hasReceipts ? `${studentReceipts?.length} receipts issued and posted to ledgers.` : 'Customise receipt layout or start recording collections.',
                done: hasReceipts,
                actionLabel: hasReceipts ? 'Collect Fee' : 'Designer / Collect',
                targetTab: hasReceipts ? 'collect' : 'setup',
                targetSubtab: hasReceipts ? null : 'receipt_designer'
            }
        ];
    }, [classFees, feeStructures, students, pendingOnlineCount, studentReceipts]);

    const completedSetupCount = setupChecklistItems.filter(item => item.done).length;

    const feeTopTabs = [
        { id: 'fee_dashboard', label: 'Fee Dashboard', icon: LayoutGrid, count: null },
        { id: 'setup', label: 'Setup', icon: Settings2, count: null },
        { id: 'allocation', label: 'Fee Allocation', icon: Layers, count: null },
        { id: 'collect', label: 'Collect Fee', icon: IndianRupee, count: null },
        { id: 'admissions', label: 'Admissions', icon: UserPlus, count: null },
        { id: 'verification', label: 'Payment Verification', icon: CheckCircle2, count: pendingOnlineCount > 0 ? pendingOnlineCount : null },
        { id: 'adjustments', label: 'Adjustments', icon: TicketPercent, count: null },
        { id: 'reports', label: 'Reports', icon: ShieldCheck, count: null },
    ];

    if (selectedStudentId) {
        return (
            <StudentFeeLedger
                student={selectedStudent}
                onBack={() => {
                    setSelectedStudentId(null);
                }}
            />
        );
    }

    return (
        <div className="space-y-8 animate-in fade-in duration-500 max-w-[1600px] mx-auto text-slate-900 pb-16">
            {/* Top Navigation Tabs */}
            <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full space-y-6">
                <div className="bg-white border border-slate-200/80 p-2 rounded-3xl shadow-sm overflow-x-auto sticky top-4 z-50">
                    <TabsList className="bg-transparent h-auto min-w-full w-max flex justify-start gap-1 p-0">
                        {feeTopTabs.map(tab => (
                            <TabsTrigger 
                                key={tab.id} 
                                value={tab.id}
                                className="flex items-center gap-2 px-4 py-2.5 rounded-2xl font-black text-xs uppercase tracking-wider text-slate-600 transition-all data-[state=active]:bg-orange-500 data-[state=active]:text-white data-[state=active]:shadow-lg hover:text-slate-900 shrink-0"
                            >
                                <tab.icon className="h-4 w-4" />
                                <span>{tab.label}</span>
                                {tab.count !== null && (
                                    <span className={cn(
                                        "ml-1 px-2 py-0.5 rounded-full text-[10px] font-black",
                                        tab.id === 'ai_assistant' ? "bg-gradient-to-r from-amber-300 to-orange-400 text-slate-950 font-black tracking-wide" : "bg-amber-400 text-slate-950"
                                    )}>
                                        {tab.count}
                                    </span>
                                )}
                            </TabsTrigger>
                        ))}
                    </TabsList>
                </div>

                {/* Dialog Workflows */}
                <BulkOperationsDialog
                    hideTrigger
                    open={openAction === 'allocation'}
                    onOpenChange={isOpen => setOpenAction(isOpen ? 'allocation' : null)}
                />
                <ImportFeeCollectionDialog
                    hideTrigger
                    open={openAction === 'collection-import'}
                    onOpenChange={isOpen => setOpenAction(isOpen ? 'collection-import' : null)}
                />
                <ImportStudentsDialog
                    hideTrigger
                    open={openAction === 'bulk-admission'}
                    onOpenChange={isOpen => setOpenAction(isOpen ? 'bulk-admission' : null)}
                />
                <AddStudentDialog
                    hideTrigger
                    open={openAction === 'admission'}
                    onOpenChange={isOpen => setOpenAction(isOpen ? 'admission' : null)}
                />

                <TabsContent value="fee_dashboard" className="m-0 focus-visible:ring-0 space-y-8 animate-in fade-in zoom-in-95 duration-500">
                    {/* Top Header */}
                    <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6 bg-gradient-to-r from-slate-900 via-[#0f2744] to-slate-900 text-white p-8 rounded-3xl shadow-xl relative overflow-hidden">
                        <div className="absolute top-0 right-0 w-96 h-96 bg-orange-500/10 rounded-full blur-3xl pointer-events-none" />
                        <div className="space-y-2 relative z-10">
                            <div className="flex items-center gap-2 text-orange-400 font-black uppercase tracking-[0.2em] text-[11px]">
                                <Landmark className="h-4 w-4" />
                                SGPC Institutional Financial Registry
                            </div>
                            <h1 className="text-3xl md:text-4xl font-black tracking-tight text-white">
                                Fees & Collections Bureau
                            </h1>
                            <p className="text-slate-300 text-sm max-w-2xl font-medium">
                                Centralized fee recovery tracking, Razorpay & UPI digital gateway reconciliation, and automated student ledgers.
                            </p>
                        </div>
                    </div>

                    {!isAdmin && (
                        <section className="overflow-hidden rounded-3xl border border-slate-800 bg-slate-950 shadow-xl" aria-label="Fee operations">
                            <Tabs value={activeAction} onValueChange={handleActionTabChange} className="w-full">
                                <div className="border-b border-white/10 px-3 pt-3 sm:px-5 sm:pt-4">
                                    <p className="px-2 pb-3 text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">
                                        Fee operations
                                    </p>
                                    <div className="overflow-x-auto">
                                        <TabsList aria-label="Fee actions" className="h-auto min-w-full w-max justify-start gap-1 rounded-none bg-transparent p-0">
                                            {feeActionTabs.map(action => (
                                                <TabsTrigger
                                                    key={action.id}
                                                    value={action.id}
                                                    className={cn(
                                                        'h-auto min-h-12 shrink-0 gap-2 rounded-t-xl rounded-b-none border-b-2 border-transparent px-3 py-3 text-left text-xs font-extrabold text-slate-300 transition-colors hover:bg-white/5 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 data-[state=active]:bg-white/[0.08] data-[state=active]:text-white sm:px-4',
                                                        action.accent
                                                    )}
                                                >
                                                    <action.icon className={cn('h-4 w-4 shrink-0', action.iconColor)} aria-hidden="true" />
                                                    <span>{action.label}</span>
                                                </TabsTrigger>
                                            ))}
                                        </TabsList>
                                    </div>
                                </div>

                                <TabsContent value="collect" className="m-0 p-4 focus-visible:ring-0 sm:p-5">
                                    <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
                                        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                                            <div>
                                                <h2 className="text-lg font-black tracking-tight text-slate-900">Find a student</h2>
                                                <p className="mt-1 text-sm text-slate-500">Search by student name, admission number, parent name, or phone.</p>
                                            </div>
                                            <div className="relative w-full sm:max-w-md">
                                                <label htmlFor="fee-student-search" className="sr-only">Search students for fee collection</label>
                                                <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                                                <Input
                                                    id="fee-student-search"
                                                    value={feeStudentSearch}
                                                    onChange={event => setFeeStudentSearch(event.target.value)}
                                                    placeholder="Name, admission no., parent, phone…"
                                                    className="h-11 rounded-xl border-slate-200 bg-slate-50 pl-10 text-sm focus-visible:ring-orange-500"
                                                />
                                            </div>
                                        </div>

                                        <div className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-100">
                                            {feeStudentResults.length > 0 ? feeStudentResults.map(student => {
                                                const className = classFees?.find(classFee => classFee.id === student.classId)?.name;
                                                return (
                                                    <button
                                                        key={student.id}
                                                        type="button"
                                                        onClick={() => setSelectedStudentId(student.id)}
                                                        aria-label={`Open fee ledger for ${student.name}`}
                                                        className="group flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors first:rounded-t-xl last:rounded-b-xl hover:bg-orange-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-orange-500"
                                                    >
                                                        <span className="min-w-0">
                                                            <span className="block truncate text-sm font-bold text-slate-900">{student.name}</span>
                                                            <span className="mt-1 flex flex-wrap gap-x-3 text-xs text-slate-500">
                                                                <span>Adm. {student.admissionNo || '—'}</span>
                                                                {className && <span>{className}{student.section ? ` · ${student.section}` : ''}</span>}
                                                                {student.fatherName && <span>Parent: {student.fatherName}</span>}
                                                            </span>
                                                        </span>
                                                        <span className="flex shrink-0 items-center gap-2 text-xs font-extrabold text-orange-700">
                                                            Open ledger
                                                            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                                                        </span>
                                                    </button>
                                                );
                                            }) : (
                                                <div className="px-4 py-8 text-center" role="status">
                                                    <p className="text-sm font-bold text-slate-700">
                                                        {feeStudentSearch.trim() ? 'No students match that search.' : 'No student records are available.'}
                                                    </p>
                                                    <p className="mt-1 text-xs text-slate-500">
                                                        {feeStudentSearch.trim() ? 'Check the spelling or try an admission number or phone.' : 'Add or import students before collecting fees.'}
                                                    </p>
                                                </div>
                                            )}
                                        </div>
                                        <p className="mt-3 text-right text-[11px] font-semibold text-slate-400">
                                            {feeStudentResults.length}{feeStudentResults.length === 8 ? '+' : ''} students shown
                                        </p>
                                    </div>
                                </TabsContent>

                                {feeActionTabs.filter(action => action.id !== 'collect').map(action => (
                                    <TabsContent key={action.id} value={action.id} className="m-0 p-4 focus-visible:ring-0 sm:p-5">
                                        <div className="flex flex-col gap-5 rounded-2xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
                                            <div className="flex min-w-0 items-start gap-4">
                                                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-slate-900">
                                                    <action.icon className={cn('h-5 w-5', action.iconColor)} aria-hidden="true" />
                                                </div>
                                                <div>
                                                    <h2 className="text-lg font-black tracking-tight text-slate-900">{action.label}</h2>
                                                    <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-500">{action.description}</p>
                                                    <p className="mt-3 text-xs font-semibold text-slate-400">
                                                        {openAction === action.id
                                                            ? 'The existing workflow is open. Close it to return to this action.'
                                                            : 'This action opens the established workflow with its existing validation and feedback.'}
                                                    </p>
                                                </div>
                                            </div>
                                            <Button
                                                type="button"
                                                onClick={() => launchWorkflow(action.id as FeeWorkflowAction)}
                                                className="h-11 shrink-0 gap-2 rounded-xl bg-slate-900 px-5 font-extrabold text-white hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-slate-500"
                                            >
                                                {action.launchLabel}
                                                <ArrowRight className="h-4 w-4" aria-hidden="true" />
                                            </Button>
                                        </div>
                                    </TabsContent>
                                ))}
                            </Tabs>

                        </section>
                    )}

            {/* Guided First-Time Setup Checklist (Real-time Database-backed) */}
            {!isChecklistDismissed && (
                <Card className="rounded-3xl border border-amber-200/80 bg-gradient-to-r from-amber-50/60 via-orange-50/40 to-white shadow-sm overflow-hidden">
                    <CardHeader className="py-4 px-6 border-b border-amber-200/50 bg-amber-100/30 flex flex-row items-center justify-between">
                        <div className="flex items-center gap-3">
                            <div className="h-9 w-9 rounded-xl bg-amber-500 text-white flex items-center justify-center font-black shadow-sm">
                                <CheckCircle2 className="h-5 w-5" />
                            </div>
                            <div>
                                <div className="flex items-center gap-2">
                                    <CardTitle className="text-sm font-black text-slate-900">Fee Hub Guided Workflow & Readiness Checklist</CardTitle>
                                    <Badge variant="outline" className="text-[10px] font-black border-amber-300 bg-amber-50 text-amber-800">
                                        {completedSetupCount} of {setupChecklistItems.length} Stages Ready
                                    </Badge>
                                </div>
                                <CardDescription className="text-xs text-slate-600 mt-0.5">
                                    Step-by-step setup sequence for school accountants and administrators before and during fee collection.
                                </CardDescription>
                            </div>
                        </div>
                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setIsChecklistDismissed(true)}
                            className="text-xs font-bold text-slate-500 hover:text-slate-800 hover:bg-amber-100/50 rounded-xl"
                        >
                            Dismiss
                        </Button>
                    </CardHeader>
                    <CardContent className="p-5">
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
                            {setupChecklistItems.map((item, idx) => (
                                <div
                                    key={item.id}
                                    className={cn(
                                        "p-3.5 rounded-2xl border transition-all flex flex-col justify-between",
                                        item.done 
                                            ? "border-emerald-200 bg-white/90 shadow-xs" 
                                            : "border-amber-200 bg-white shadow-xs"
                                    )}
                                >
                                    <div>
                                        <div className="flex items-center justify-between mb-2">
                                            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Step {idx + 1}</span>
                                            {item.done ? (
                                                <Badge className="bg-emerald-100 text-emerald-800 border-none text-[9px] font-black uppercase px-2 py-0.5 gap-1">
                                                    <CheckCircle2 className="h-3 w-3 text-emerald-600" /> Complete
                                                </Badge>
                                            ) : (
                                                <Badge className="bg-amber-100 text-amber-800 border-none text-[9px] font-black uppercase px-2 py-0.5">
                                                    Action Required
                                                </Badge>
                                            )}
                                        </div>
                                        <h4 className="text-xs font-black text-slate-900 leading-snug">{item.title}</h4>
                                        <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">{item.description}</p>
                                    </div>
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() => {
                                            setActiveTab(item.targetTab);
                                            if (item.targetSubtab) setConfigTab(item.targetSubtab);
                                        }}
                                        className="mt-3 w-full h-8 rounded-xl text-[10px] font-black uppercase tracking-wider border-slate-200 hover:bg-slate-50 text-slate-700"
                                    >
                                        {item.actionLabel} <ArrowRight className="h-3 w-3 ml-1" />
                                    </Button>
                                </div>
                            ))}
                        </div>
                    </CardContent>
                </Card>
            )}

            {/* Financial Metrics Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {/* 1. Total Collections */}
                <Card className="relative overflow-hidden rounded-3xl border-slate-200/80 bg-gradient-to-br from-white via-orange-50/20 to-white shadow-sm hover:shadow-md transition-all">
                    <div className="absolute top-0 right-0 h-24 w-24 translate-x-6 -translate-y-6 rounded-full bg-orange-400/10 blur-xl pointer-events-none" />
                    <CardHeader className="pb-2 pt-5 px-6">
                        <div className="flex items-center justify-between">
                            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Total Collections</span>
                            <div className="h-9 w-9 rounded-xl bg-orange-500 text-white flex items-center justify-center shadow-sm shadow-orange-200">
                                <IndianRupee className="h-4 w-4" />
                            </div>
                        </div>
                    </CardHeader>
                    <CardContent className="px-6 pb-5">
                        <div className="text-2xl lg:text-3xl font-black tracking-tight text-slate-900 tabular-nums">
                            {currencyFormatter.format(stats.totalCollected)}
                        </div>
                        <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-100 text-xs font-bold">
                            <span className="text-slate-500 font-medium">This Month:</span>
                            <span className="text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md font-black">{currencyFormatter.format(stats.thisMonthCollected)}</span>
                        </div>
                    </CardContent>
                </Card>

                {/* 2. Student Registry */}
                <Card className="relative overflow-hidden rounded-3xl border-slate-200/80 bg-gradient-to-br from-white via-blue-50/20 to-white shadow-sm hover:shadow-md transition-all">
                    <div className="absolute top-0 right-0 h-24 w-24 translate-x-6 -translate-y-6 rounded-full bg-blue-400/10 blur-xl pointer-events-none" />
                    <CardHeader className="pb-2 pt-5 px-6">
                        <div className="flex items-center justify-between">
                            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Active Students</span>
                            <div className="h-9 w-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-sm shadow-blue-200">
                                <Users className="h-4 w-4" />
                            </div>
                        </div>
                    </CardHeader>
                    <CardContent className="px-6 pb-5">
                        <div className="text-2xl lg:text-3xl font-black tracking-tight text-slate-900">
                            {stats.totalStudents} <span className="text-base font-bold text-slate-400">Enrolled</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-2 pt-2 border-t border-slate-100">
                            <Badge variant="outline" className="text-[9px] font-bold border-slate-200 text-slate-600 bg-slate-50">
                                {stats.regularStudents} Regular
                            </Badge>
                            <Badge variant="outline" className="text-[9px] font-bold border-orange-200 text-orange-700 bg-orange-50">
                                {stats.newStudents} New
                            </Badge>
                            <Badge variant="outline" className="text-[9px] font-bold border-indigo-200 text-indigo-700 bg-indigo-50">
                                {stats.transportStudents} Transport
                            </Badge>
                        </div>
                    </CardContent>
                </Card>

                {/* 3. Today's Ingress */}
                <Card className="relative overflow-hidden rounded-3xl border-slate-200/80 bg-gradient-to-br from-white via-emerald-50/20 to-white shadow-sm hover:shadow-md transition-all">
                    <div className="absolute top-0 right-0 h-24 w-24 translate-x-6 -translate-y-6 rounded-full bg-emerald-400/10 blur-xl pointer-events-none" />
                    <CardHeader className="pb-2 pt-5 px-6">
                        <div className="flex items-center justify-between">
                            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Today's Ingress</span>
                            <div className="h-9 w-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-sm shadow-emerald-200">
                                <Activity className="h-4 w-4" />
                            </div>
                        </div>
                    </CardHeader>
                    <CardContent className="px-6 pb-5">
                        <div className="text-2xl lg:text-3xl font-black tracking-tight text-slate-900 tabular-nums">
                            {currencyFormatter.format(stats.todayCollected)}
                        </div>
                        <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-100 text-xs">
                            <span className="text-slate-500 font-medium">Daily Counter Volume</span>
                            <span className="font-bold text-emerald-700">Live Realization</span>
                        </div>
                    </CardContent>
                </Card>

                {/* 4. Online Gateways */}
                <Card className="relative overflow-hidden rounded-3xl border-slate-200/80 bg-gradient-to-br from-white via-purple-50/20 to-white shadow-sm hover:shadow-md transition-all">
                    <div className="absolute top-0 right-0 h-24 w-24 translate-x-6 -translate-y-6 rounded-full bg-purple-400/10 blur-xl pointer-events-none" />
                    <CardHeader className="pb-2 pt-5 px-6">
                        <div className="flex items-center justify-between">
                            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Online Gateway</span>
                            <div className="h-9 w-9 rounded-xl bg-purple-600 text-white flex items-center justify-center shadow-sm shadow-purple-200">
                                <Sparkles className="h-4 w-4" />
                            </div>
                        </div>
                    </CardHeader>
                    <CardContent className="px-6 pb-5">
                        <div className="flex items-center gap-2">
                            <span className="text-2xl font-black text-slate-900">Razorpay</span>
                            <Badge className="bg-emerald-100 text-emerald-800 text-[9px] font-black uppercase border-none">Active</Badge>
                        </div>
                        <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between">
                            <span className="text-xs text-slate-500 font-medium">Pending Approvals:</span>
                            {pendingOnlineCount > 0 ? (
                                <Badge className="bg-amber-500 text-slate-950 font-black text-[10px] px-2 py-0.5 rounded-lg animate-pulse">
                                    {pendingOnlineCount} Review
                                </Badge>
                            ) : (
                                <span className="text-xs font-bold text-emerald-600">All cleared ✓</span>
                            )}
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Quick Analytics & Insights Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Real-time Mode Share Card */}
                <Card className="rounded-3xl border-slate-200/80 bg-white shadow-sm overflow-hidden lg:col-span-1">
                    <CardHeader className="pb-3 border-b border-slate-100 bg-slate-50/50">
                        <div className="flex items-center justify-between">
                            <div>
                                <CardTitle className="text-sm font-black text-slate-900">Realization Channels</CardTitle>
                                <CardDescription className="text-xs text-slate-500">Breakdown by payment mode</CardDescription>
                            </div>
                            <BarChart3 className="h-4 w-4 text-orange-500" />
                        </div>
                    </CardHeader>
                    <CardContent className="p-6 space-y-4">
                        <div className="space-y-3">
                            <div>
                                <div className="flex justify-between text-xs font-bold mb-1">
                                    <span className="text-slate-600 flex items-center gap-1.5">
                                        <span className="h-2 w-2 rounded-full bg-emerald-500"></span> Cash Desk
                                    </span>
                                    <span className="text-slate-900 font-black">{currencyFormatter.format(stats.cashCollected)}</span>
                                </div>
                                <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                                    <div 
                                        className="bg-emerald-500 h-2 rounded-full transition-all duration-500" 
                                        style={{ width: `${stats.totalCollected > 0 ? Math.round((stats.cashCollected / stats.totalCollected) * 100) : 0}%` }}
                                    />
                                </div>
                            </div>

                            <div>
                                <div className="flex justify-between text-xs font-bold mb-1">
                                    <span className="text-slate-600 flex items-center gap-1.5">
                                        <span className="h-2 w-2 rounded-full bg-violet-500"></span> UPI & Online
                                    </span>
                                    <span className="text-slate-900 font-black">{currencyFormatter.format(stats.onlineCollected)}</span>
                                </div>
                                <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                                    <div 
                                        className="bg-violet-500 h-2 rounded-full transition-all duration-500" 
                                        style={{ width: `${stats.totalCollected > 0 ? Math.round((stats.onlineCollected / stats.totalCollected) * 100) : 0}%` }}
                                    />
                                </div>
                            </div>

                            <div>
                                <div className="flex justify-between text-xs font-bold mb-1">
                                    <span className="text-slate-600 flex items-center gap-1.5">
                                        <span className="h-2 w-2 rounded-full bg-blue-500"></span> Bank & Cheques
                                    </span>
                                    <span className="text-slate-900 font-black">{currencyFormatter.format(stats.bankCollected)}</span>
                                </div>
                                <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                                    <div 
                                        className="bg-blue-500 h-2 rounded-full transition-all duration-500" 
                                        style={{ width: `${stats.totalCollected > 0 ? Math.round((stats.bankCollected / stats.totalCollected) * 100) : 0}%` }}
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                            <span>Total Receipts Logged</span>
                            <span className="font-mono font-black text-slate-800">{stats.receiptsCount} entries</span>
                        </div>
                    </CardContent>
                </Card>

                {/* Recent Receipts Ingress Stream */}
                <Card className="rounded-3xl border-slate-200/80 bg-white shadow-sm overflow-hidden lg:col-span-2">
                    <CardHeader className="pb-3 border-b border-slate-100 bg-slate-50/50 flex flex-row items-center justify-between">
                        <div>
                            <CardTitle className="text-sm font-black text-slate-900">Recent Transactions Feed</CardTitle>
                            <CardDescription className="text-xs text-slate-500">Latest receipts generated across the counter</CardDescription>
                        </div>
                        <Button 
                            variant="ghost" 
                            size="sm" 
                            onClick={() => setActiveTab('audit')} 
                            className="text-xs font-bold text-orange-600 hover:bg-orange-50 gap-1 h-8 px-2"
                        >
                            View All Reports <ArrowRight className="h-3.5 w-3.5" />
                        </Button>
                    </CardHeader>
                    <CardContent className="p-0">
                        {stats.recentReceipts.length > 0 ? (
                            <div className="divide-y divide-slate-100">
                                {stats.recentReceipts.map((r: any) => {
                                    const student = students?.find(s => s.id === r.studentId);
                                    const className = classFees?.find(cf => cf.id === student?.classId)?.name;
                                    return (
                                        <div key={r.id || r.receiptNo} className="p-4 flex items-center justify-between hover:bg-slate-50/60 transition-colors">
                                            <div className="flex items-center gap-3">
                                                <div className="h-9 w-9 rounded-xl bg-orange-100/60 border border-orange-200/50 flex items-center justify-center text-orange-600 font-black text-xs">
                                                    ₹
                                                </div>
                                                <div>
                                                    <div className="flex items-center gap-2">
                                                        <span className="font-black text-xs text-slate-900">{student?.name || 'Student'}</span>
                                                        <Badge variant="outline" className="text-[9px] font-bold py-0 h-4 border-slate-200 bg-slate-50">
                                                            {r.receiptNo}
                                                        </Badge>
                                                    </div>
                                                    <div className="text-[10px] text-slate-400 mt-0.5">
                                                        {className ? `${className} • ` : ''}{r.mode} • {new Date(r.transactionDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="text-right">
                                                <div className="font-black text-sm text-slate-900">
                                                    {currencyFormatter.format(r.amount)}
                                                </div>
                                                <span className="text-[9px] font-black uppercase tracking-wider text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-md">
                                                    Realized
                                                </span>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        ) : (
                            <div className="p-8 text-center text-slate-400 text-xs">
                                No receipts recorded yet in this cycle.
                            </div>
                        )}
                    </CardContent>
                </Card>
            </div>

            {/* Class-wise Realization Matrix & Coverage */}
            {stats.classBreakdown.length > 0 && (
                <Card className="rounded-3xl border-slate-200/80 bg-white shadow-sm overflow-hidden">
                    <CardHeader className="pb-3 border-b border-slate-100 bg-slate-50/50 flex flex-row items-center justify-between">
                        <div>
                            <CardTitle className="text-sm font-black text-slate-900">Class-wise Realization Matrix</CardTitle>
                            <CardDescription className="text-xs text-slate-500">Student count and collection volume per class</CardDescription>
                        </div>
                        <Badge variant="outline" className="border-orange-200 bg-orange-50 text-orange-700 font-black text-[10px]">
                            {stats.classBreakdown.length} Classes Active
                        </Badge>
                    </CardHeader>
                    <CardContent className="p-6">
                        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                            {stats.classBreakdown.map(cb => {
                                const percentage = stats.totalCollected > 0 
                                    ? Math.round((cb.collected / stats.totalCollected) * 100) 
                                    : 0;
                                return (
                                    <div 
                                        key={cb.id} 
                                        className="rounded-2xl border border-slate-100 bg-slate-50/60 p-4 hover:border-orange-200 hover:bg-orange-50/30 transition-all flex flex-col justify-between"
                                    >
                                        <div>
                                            <div className="flex items-center justify-between mb-2">
                                                <span className="font-black text-sm text-slate-900">{cb.name}</span>
                                                <Badge variant="secondary" className="bg-white border border-slate-200 text-slate-600 font-bold text-[10px]">
                                                    {cb.studentCount} Students
                                                </Badge>
                                            </div>
                                            <div className="flex items-baseline justify-between mt-3 mb-1.5">
                                                <span className="text-[11px] text-slate-500 font-medium">Realized</span>
                                                <span className="font-black text-sm text-slate-900 tabular-nums">
                                                    {currencyFormatter.format(cb.collected)}
                                                </span>
                                            </div>
                                            <div className="w-full bg-slate-200/70 rounded-full h-1.5 overflow-hidden">
                                                <div 
                                                    className="bg-orange-500 h-1.5 rounded-full transition-all duration-500" 
                                                    style={{ width: `${Math.min(percentage, 100)}%` }}
                                                />
                                            </div>
                                        </div>
                                        <div className="mt-3 pt-2 border-t border-slate-200/60 flex items-center justify-between text-[10px] text-slate-400">
                                            <span>Share of total volume</span>
                                            <span className="font-bold text-slate-700">{percentage}%</span>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </CardContent>
                </Card>
            )}
            </TabsContent>

                {/* TAB: COLLECT FEE */}
                {/* STAGE 1: SETUP & CONFIGURATION */}
                <TabsContent value="setup" className="m-0 focus-visible:ring-0 animate-in fade-in duration-500 space-y-6">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200/80 pb-4">
                        <div>
                            <div className="flex items-center gap-2 text-orange-600 font-black uppercase tracking-wider text-[11px] mb-1">
                                <Settings2 className="h-4 w-4" /> Stage 1: Setup & Configuration
                            </div>
                            <h2 className="text-2xl font-black tracking-tight text-slate-900">Institutional Setup & Fee Architecture</h2>
                            <p className="text-xs text-slate-500 mt-1 max-w-2xl">
                                Configure classes, academic sections, billing fee structures, payment channels, and receipt branding before fee collection begins.
                            </p>
                        </div>
                    </div>

                    <Tabs value={configTab} onValueChange={setConfigTab} className="w-full space-y-6">
                        <div className="bg-white border border-slate-200/80 p-1.5 rounded-2xl shadow-sm inline-flex">
                            <TabsList className="bg-transparent h-auto p-0 flex flex-wrap gap-2">
                                <TabsTrigger value="classes" className="px-5 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider data-[state=active]:bg-orange-500 data-[state=active]:text-white">
                                    1. Classes & Sections
                                </TabsTrigger>
                                <TabsTrigger value="fee_structures" className="px-5 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider data-[state=active]:bg-orange-500 data-[state=active]:text-white">
                                    2. Fee Structures
                                </TabsTrigger>
                                <TabsTrigger value="online_gateway" className="px-5 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider data-[state=active]:bg-orange-500 data-[state=active]:text-white">
                                    3. Online Payment Gateway
                                    {pendingOnlineCount > 0 && <span className="ml-2 bg-white text-orange-600 px-1.5 py-0.5 rounded-md">{pendingOnlineCount}</span>}
                                </TabsTrigger>
                                <TabsTrigger value="receipt_designer" className="px-5 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider data-[state=active]:bg-orange-500 data-[state=active]:text-white">
                                    4. Receipt Designer
                                </TabsTrigger>
                            </TabsList>
                        </div>
                        
                        {/* 1. Classes & Sections */}
                        <TabsContent value="classes" className="m-0 focus-visible:ring-0">
                            <Card className="rounded-3xl border-slate-200/80 bg-white shadow-sm overflow-hidden">
                                <CardHeader className="bg-slate-50 border-b border-slate-100 py-4 px-6 flex flex-row items-center justify-between">
                                    <div>
                                        <CardTitle className="text-base font-black text-slate-900">Class & Section Management</CardTitle>
                                        <CardDescription className="text-xs text-slate-500">Configure the academic classes, sections, and their assigned fee structures.</CardDescription>
                                    </div>
                                    <AddClassDialog />
                                </CardHeader>
                                <CardContent className="p-0">
                                    <Table>
                                        <TableHeader className="bg-slate-50 border-b border-slate-100">
                                            <TableRow className="border-none">
                                                <TableHead className="pl-6 py-3.5 text-[10px] font-black uppercase text-slate-500">Class Name</TableHead>
                                                <TableHead className="text-[10px] font-black uppercase text-slate-500">Section</TableHead>
                                                <TableHead className="text-[10px] font-black uppercase text-slate-500">Class In-Charge (Staff)</TableHead>
                                                <TableHead className="text-[10px] font-black uppercase text-slate-500">Fee Structure / Logic</TableHead>
                                                <TableHead className="text-right pr-6 text-[10px] font-black uppercase text-slate-500">Actions</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {classFees && classFees.length > 0 ? classFees.map(cf => {
                                                const structure = feeStructures?.find(fs => fs.id === cf.feeStructureId);
                                                const inChargeId = cf.inChargeStaffIds?.[0];
                                                const inChargeStaff = inChargeId ? (
                                                    (allUsers || []).find(u => u.uid === inChargeId) ||
                                                    (employees || []).find(e => e.id === inChargeId || e.userId === inChargeId)
                                                ) : null;
                                                const inChargeName = inChargeStaff ? (
                                                    (inChargeStaff as any).displayName || inChargeStaff.name || (inChargeStaff as any).email
                                                ) : null;

                                                return (
                                                    <TableRow key={cf.id} className="group hover:bg-slate-50/50 transition-colors">
                                                        <TableCell className="pl-6 font-bold text-sm text-slate-900">{cf.className || cf.name}</TableCell>
                                                        <TableCell>
                                                            <Badge variant="outline" className="font-black text-xs text-slate-600 bg-slate-100 border-slate-200">
                                                                {cf.section}
                                                            </Badge>
                                                        </TableCell>
                                                        <TableCell>
                                                            {inChargeName ? (
                                                                <Badge className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20 font-bold text-xs gap-1.5 px-2.5 py-1">
                                                                    <UserCheck className="h-3 w-3 text-emerald-600" />
                                                                    <span>{inChargeName}</span>
                                                                </Badge>
                                                            ) : (
                                                                <span className="text-xs text-slate-400 italic">No In-Charge</span>
                                                            )}
                                                        </TableCell>
                                                        <TableCell>
                                                            {structure ? (
                                                                <span className="text-xs font-bold text-orange-600 bg-orange-50 px-2 py-1 rounded-md">
                                                                    {structure.name}
                                                                </span>
                                                            ) : (
                                                                <span className="text-xs text-slate-400 italic">None Assigned</span>
                                                            )}
                                                        </TableCell>
                                                        <TableCell className="text-right pr-6">
                                                            <EditClassDialog classItem={cf} />
                                                        </TableCell>
                                                    </TableRow>
                                                );
                                            }) : (
                                                <TableRow>
                                                    <TableCell colSpan={5} className="text-center py-12">
                                                        <GraduationCap className="h-8 w-8 mx-auto text-slate-300 mb-3" />
                                                        <p className="text-sm font-bold text-slate-500">No Classes Configured</p>
                                                        <p className="text-xs text-slate-400 mt-1">Click "Add Class" to register a new grade or section.</p>
                                                    </TableCell>
                                                </TableRow>
                                            )}
                                        </TableBody>
                                    </Table>
                                </CardContent>
                            </Card>
                        </TabsContent>

                        {/* 2. Fee Structures */}
                        <TabsContent value="fee_structures" className="m-0 focus-visible:ring-0">
                            <Card className="rounded-3xl border-slate-200/80 bg-white shadow-sm overflow-hidden">
                                <CardHeader className="bg-slate-50 border-b border-slate-100 py-4 px-6 flex flex-row items-center justify-between">
                                    <div>
                                        <CardTitle className="text-base font-black text-slate-900">Fee Logic Repository</CardTitle>
                                        <CardDescription className="text-xs text-slate-500">Standardized templates for monthly billing logic and fee heads.</CardDescription>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <BulkOperationsDialog initialTab="structure" />
                                        <FeeStructureDialog />
                                    </div>
                                </CardHeader>
                                <CardContent className="p-0">
                                    <Table>
                                        <TableHeader className="bg-slate-50 border-b border-slate-100">
                                            <TableRow className="border-none">
                                                <TableHead className="pl-6 py-3.5 text-[10px] font-black uppercase text-slate-500">Category</TableHead>
                                                <TableHead className="text-[10px] font-black uppercase text-slate-500">Grade Scope</TableHead>
                                                <TableHead className="text-[10px] font-black uppercase text-slate-500">Admission Mode</TableHead>
                                                <TableHead className="text-right pr-6 text-[10px] font-black uppercase text-slate-500">Action</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {feeStructures && feeStructures.length > 0 ? feeStructures.map(fs => (
                                                <TableRow key={fs.id} className="border-b border-slate-100 hover:bg-orange-50/20 transition-colors">
                                                    <TableCell className="pl-6 py-4 font-black text-xs uppercase text-slate-800">{fs.studentCategory}</TableCell>
                                                    <TableCell>
                                                        <Badge variant="outline" className="font-bold text-[10px] border-slate-200 bg-slate-50">
                                                            {classFees.find(c => c.id === fs.classId)?.name || 'N/A'} - {fs.section}
                                                        </Badge>
                                                    </TableCell>
                                                    <TableCell className="font-bold text-xs text-slate-600">{fs.admissionType}</TableCell>
                                                    <TableCell className="text-right pr-6">
                                                        <Button variant="ghost" size="sm" className="h-8 rounded-xl font-bold uppercase text-[10px] text-orange-600 hover:bg-orange-50">
                                                            Edit Template
                                                        </Button>
                                                    </TableCell>
                                                </TableRow>
                                            )) : (
                                                <TableRow>
                                                    <TableCell colSpan={4} className="h-48 text-center text-slate-400 text-xs">
                                                        No fee structures defined yet.
                                                    </TableCell>
                                                </TableRow>
                                            )}
                                        </TableBody>
                                    </Table>
                                </CardContent>
                            </Card>
                        </TabsContent>

                        {/* 3. Online Gateway Configuration */}
                        <TabsContent value="online_gateway" className="m-0 focus-visible:ring-0">
                            <OnlinePaymentPortal />
                        </TabsContent>
                        
                        {/* 4. Receipt Designer */}
                        <TabsContent value="receipt_designer" className="m-0 focus-visible:ring-0">
                            <ReceiptDesigner />
                        </TabsContent>
                    </Tabs>
                </TabsContent>

                {/* STAGE 2: FEE ASSIGNMENT & OPENING BALANCES */}
                <TabsContent value="allocation" className="m-0 focus-visible:ring-0 space-y-6 animate-in fade-in duration-500">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200/80 pb-4">
                        <div>
                            <div className="flex items-center gap-2 text-violet-600 font-black uppercase tracking-wider text-[11px] mb-1">
                                <Layers className="h-4 w-4" /> Stage 2: Fee Assignment & Bulk Allocation
                            </div>
                            <h2 className="text-2xl font-black tracking-tight text-slate-900">Fee Assignment & Ingestion Hub</h2>
                            <p className="text-xs text-slate-500 mt-1 max-w-2xl">
                                Assign standardized fee structures to students, import past collections, and prepare student ledgers prior to daily counter collection.
                            </p>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {/* Bulk Fee & Concession Allocation Card */}
                        <Card className="rounded-3xl border-slate-200/80 bg-white shadow-sm p-6 sm:p-8 flex flex-col justify-between">
                            <div>
                                <div className="flex items-start gap-4">
                                    <div className="h-14 w-14 rounded-2xl bg-violet-600 flex items-center justify-center text-white shrink-0 shadow-lg shadow-violet-200">
                                        <Layers className="h-7 w-7" />
                                    </div>
                                    <div>
                                        <span className="text-[10px] font-black uppercase tracking-wider text-violet-600 bg-violet-50 px-2.5 py-1 rounded-md">Automated Bulk Allocation</span>
                                        <h3 className="text-xl font-black tracking-tight text-slate-900 mt-2">Bulk Fee & Concession Allocation Hub</h3>
                                        <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                                            Assign standardized fee structures, apply automatic scholarships/concessions, and configure transport fee schedules across entire classes or grades in one click.
                                        </p>
                                    </div>
                                </div>
                            </div>
                            <Button
                                onClick={() => setOpenAction('allocation')}
                                className="mt-6 h-12 rounded-2xl bg-violet-600 hover:bg-violet-700 font-black text-xs uppercase tracking-wider text-white px-6 shadow-md shadow-violet-200 w-full sm:w-auto self-start"
                            >
                                Launch Allocation Wizard <ArrowRight className="h-4 w-4 ml-2" />
                            </Button>
                        </Card>

                        {/* Upload Fee Collections Excel Card */}
                        <Card className="rounded-3xl border-slate-200/80 bg-white shadow-sm p-6 sm:p-8 flex flex-col justify-between">
                            <div>
                                <div className="flex items-start gap-4">
                                    <div className="h-14 w-14 rounded-2xl bg-emerald-600 flex items-center justify-center text-white shrink-0 shadow-lg shadow-emerald-200">
                                        <FileSpreadsheet className="h-7 w-7" />
                                    </div>
                                    <div>
                                        <span className="text-[10px] font-black uppercase tracking-wider text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-md">Excel / CSV Batch Ingestion</span>
                                        <h3 className="text-xl font-black tracking-tight text-slate-900 mt-2">Upload Fee Collections from Spreadsheet</h3>
                                        <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                                            Bulk ingest offline fee transactions, previous bank statements, or opening balances directly into student ledgers without manual receipt entry.
                                        </p>
                                    </div>
                                </div>
                            </div>
                            <Button
                                onClick={() => setOpenAction('collection-import')}
                                className="mt-6 h-12 rounded-2xl bg-emerald-600 hover:bg-emerald-700 font-black text-xs uppercase tracking-wider text-white px-6 shadow-md shadow-emerald-200 w-full sm:w-auto self-start"
                            >
                                Upload Collection File <ArrowRight className="h-4 w-4 ml-2" />
                            </Button>
                        </Card>
                    </div>
                </TabsContent>

                {/* STAGE 3: DAILY FEE COLLECTION */}
                <TabsContent value="collect" className="m-0 focus-visible:ring-0 space-y-6 animate-in fade-in duration-500">
                    <Card className="rounded-3xl border-slate-200/80 bg-white shadow-sm overflow-hidden p-6 sm:p-8">
                        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-slate-100 pb-5">
                            <div>
                                <div className="flex items-center gap-2 text-orange-600 font-black uppercase tracking-wider text-[11px] mb-1">
                                    <IndianRupee className="h-4 w-4" /> Stage 3: Daily Fee Collection Desk
                                </div>
                                <h2 className="text-2xl font-black tracking-tight text-slate-900">Student Fee Collection Desk</h2>
                                <p className="mt-1 text-xs text-slate-500 max-w-2xl">
                                    Fast student lookup by admission number, student name, guardian, or phone number. Opens full fee ledger to record cash, online, or bank receipts.
                                </p>
                            </div>
                            <div className="relative w-full sm:max-w-md">
                                <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                                <Input
                                    value={feeStudentSearch}
                                    onChange={event => setFeeStudentSearch(event.target.value)}
                                    placeholder="Search student by name, admission no, parent, phone…"
                                    className="h-12 rounded-xl border-slate-200 bg-slate-50 pl-10 text-sm focus-visible:ring-orange-500 font-medium"
                                />
                            </div>
                        </div>

                        <div className="mt-6 divide-y divide-slate-100 rounded-2xl border border-slate-100 overflow-hidden shadow-xs">
                            {feeStudentResults.length > 0 ? feeStudentResults.map(student => {
                                const className = classFees?.find(classFee => classFee.id === student.classId)?.name;
                                return (
                                    <button
                                        key={student.id}
                                        type="button"
                                        onClick={() => setSelectedStudentId(student.id)}
                                        className="group flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition-colors hover:bg-orange-50/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
                                    >
                                        <div className="min-w-0">
                                            <span className="block truncate text-sm font-black text-slate-900 group-hover:text-orange-600 transition-colors">{student.name}</span>
                                            <div className="mt-1 flex flex-wrap gap-x-3 text-xs text-slate-500">
                                                <span className="font-mono font-bold text-orange-600">Adm. {student.admissionNo || '—'}</span>
                                                {className && <span>{className}{student.section ? ` · ${student.section}` : ''}</span>}
                                                {student.fatherName && <span>Parent: {student.fatherName}</span>}
                                                {student.phoneNumber && <span>Phone: {student.phoneNumber}</span>}
                                            </div>
                                        </div>
                                        <span className="flex shrink-0 items-center gap-2 text-xs font-black text-orange-600 bg-orange-50 px-3.5 py-2 rounded-xl border border-orange-200/60 group-hover:bg-orange-600 group-hover:text-white transition-all">
                                            Open Ledger & Collect
                                            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                                        </span>
                                    </button>
                                );
                            }) : (
                                <div className="px-4 py-12 text-center">
                                    <Users className="h-8 w-8 mx-auto text-slate-300 mb-2" />
                                    <p className="text-sm font-bold text-slate-700">
                                        {feeStudentSearch.trim() ? 'No students match that search query.' : 'No student records found.'}
                                    </p>
                                    <p className="mt-1 text-xs text-slate-500">
                                        {feeStudentSearch.trim() ? 'Check the spelling or try searching by admission number or phone.' : 'Add or import students in Admissions to start collecting fees.'}
                                    </p>
                                </div>
                            )}
                        </div>
                    </Card>
                </TabsContent>

                {/* STAGE 4: ADMISSIONS & STUDENT FEE SETUP */}
                <TabsContent value="admissions" className="m-0 focus-visible:ring-0 space-y-6 animate-in fade-in duration-500">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200/80 pb-4">
                        <div>
                            <div className="flex items-center gap-2 text-sky-600 font-black uppercase tracking-wider text-[11px] mb-1">
                                <UserPlus className="h-4 w-4" /> Stage 4: Admissions & Student Fee Setup
                            </div>
                            <h2 className="text-2xl font-black tracking-tight text-slate-900">Student Enrollment & Registry Matrix</h2>
                            <p className="text-xs text-slate-500 mt-1 max-w-2xl">
                                Enroll new candidates individually or in bulk via Excel, verify student classes, and review the active institutional roster.
                            </p>
                        </div>
                        <div className="flex items-center gap-2">
                            <Button
                                onClick={() => setOpenAction('admission')}
                                className="h-10 rounded-xl bg-sky-600 hover:bg-sky-700 font-black text-xs uppercase tracking-wider text-white px-4"
                            >
                                <UserPlus className="h-4 w-4 mr-1.5" /> New Admission
                            </Button>
                            <Button
                                onClick={() => setOpenAction('bulk-admission')}
                                variant="outline"
                                className="h-10 rounded-xl border-slate-200 font-black text-xs uppercase tracking-wider text-slate-700 px-4"
                            >
                                <Upload className="h-4 w-4 mr-1.5 text-amber-600" /> Bulk Upload
                            </Button>
                        </div>
                    </div>

                    <Tabs value={admissionsTab} onValueChange={(val) => setAdmissionsTab(val as any)} className="w-full space-y-6">
                        <div className="bg-white border border-slate-200/80 p-1.5 rounded-2xl shadow-sm inline-flex">
                            <TabsList className="bg-transparent h-auto p-0 flex gap-2">
                                <TabsTrigger value="matrix" className="px-5 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider data-[state=active]:bg-sky-600 data-[state=active]:text-white">
                                    Student Matrix Roster
                                </TabsTrigger>
                                <TabsTrigger value="admission" className="px-5 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider data-[state=active]:bg-sky-600 data-[state=active]:text-white">
                                    Single Admission
                                </TabsTrigger>
                                <TabsTrigger value="bulk-admission" className="px-5 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider data-[state=active]:bg-sky-600 data-[state=active]:text-white">
                                    Bulk Upload (Excel)
                                </TabsTrigger>
                            </TabsList>
                        </div>

                        {/* Subtab 1: Student Matrix Roster Table */}
                        <TabsContent value="matrix" className="m-0 focus-visible:ring-0 space-y-5">
                            {/* Filters & Search Toolbar */}
                            <Card className="rounded-3xl border-slate-200/80 bg-white shadow-sm p-4">
                                <div className="flex flex-col md:flex-row items-center justify-between gap-4">
                                    <div className="relative w-full md:w-96">
                                        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                                        <Input 
                                            placeholder="Search student by name, admission no, father..." 
                                            className="pl-10 h-11 rounded-xl bg-slate-50 border-slate-200 text-xs font-medium text-slate-900 focus:border-orange-500"
                                            value={searchQuery}
                                            onChange={e => setSearchQuery(e.target.value)}
                                        />
                                    </div>

                                    <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
                                        {/* Class Filter */}
                                        <div className="flex items-center gap-2">
                                            <GraduationCap className="h-4 w-4 text-slate-400" />
                                            <Select value={selectedClassId} onValueChange={setSelectedClassId}>
                                                <SelectTrigger className="h-11 rounded-xl bg-slate-50 border-slate-200 text-xs font-bold text-slate-700 min-w-[150px]">
                                                    <SelectValue placeholder="All Classes" />
                                                </SelectTrigger>
                                                <SelectContent className="rounded-xl">
                                                    <SelectItem value="all">All Classes</SelectItem>
                                                    {(classFees || []).map(cf => (
                                                        <SelectItem key={cf.id} value={cf.id} className="font-medium text-xs">
                                                            {cf.name}
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </div>

                                        {/* Admission Type Filter */}
                                        <Select value={selectedStudentType} onValueChange={setSelectedStudentType}>
                                            <SelectTrigger className="h-11 rounded-xl bg-slate-50 border-slate-200 text-xs font-bold text-slate-700 min-w-[130px]">
                                                <SelectValue placeholder="All Types" />
                                            </SelectTrigger>
                                            <SelectContent className="rounded-xl">
                                                <SelectItem value="all">All Enrollees</SelectItem>
                                                <SelectItem value="Regular">Regular</SelectItem>
                                                <SelectItem value="New">New Admission</SelectItem>
                                            </SelectContent>
                                        </Select>

                                        <BulkOperationsDialog />
                                        <ImportFeeCollectionDialog />
                                        <AddClassDialog />
                                    </div>
                                </div>
                            </Card>

                            {/* Students Table */}
                            <Card className="rounded-3xl border-slate-200/80 bg-white shadow-sm overflow-hidden">
                                <CardHeader className="bg-slate-50/80 border-b border-slate-100 py-4 px-6 flex flex-row items-center justify-between">
                                    <div>
                                        <CardTitle className="text-base font-black text-slate-900">Institutional Student Roster</CardTitle>
                                        <CardDescription className="text-xs text-slate-500">
                                            Showing {filteredStudents.length} of {students?.length || 0} registered students
                                        </CardDescription>
                                    </div>
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={handleExportRoster}
                                        disabled={filteredStudents.length === 0}
                                        className="h-9 rounded-xl font-bold text-xs uppercase gap-2 border-slate-200 text-slate-700 hover:bg-slate-100"
                                    >
                                        <Download className="h-3.5 w-3.5 text-orange-600" /> Export Excel
                                    </Button>
                                </CardHeader>

                                <CardContent className="p-0">
                                    <Table>
                                        <TableHeader className="bg-slate-50 border-b border-slate-100">
                                            <TableRow className="border-none text-slate-500">
                                                <TableHead className="pl-6 text-[10px] font-black uppercase tracking-wider py-3.5">Adm No</TableHead>
                                                <TableHead className="text-[10px] font-black uppercase tracking-wider">Student Profile</TableHead>
                                                <TableHead className="text-[10px] font-black uppercase tracking-wider">Class Context</TableHead>
                                                <TableHead className="text-[10px] font-black uppercase tracking-wider text-center">Admission</TableHead>
                                                <TableHead className="text-[10px] font-black uppercase tracking-wider">Guardian Phone</TableHead>
                                                <TableHead className="text-right pr-6 text-[10px] font-black uppercase tracking-wider">Actions</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {filteredStudents.length > 0 ? (
                                                filteredStudents.map(student => {
                                                    const studentClassName = classFees?.find(cf => cf.id === student.classId)?.name || 'N/A';
                                                    const initials = student.name
                                                        .split(' ')
                                                        .map(n => n[0])
                                                        .slice(0, 2)
                                                        .join('')
                                                        .toUpperCase();

                                                    return (
                                                        <TableRow 
                                                            key={student.id} 
                                                            className="border-b border-slate-100 hover:bg-orange-50/30 transition-colors cursor-pointer group text-slate-900"
                                                            onClick={() => setSelectedStudentId(student.id)}
                                                        >
                                                            <TableCell className="pl-6 py-4 font-mono text-xs font-black text-orange-600">
                                                                {student.admissionNo}
                                                            </TableCell>
                                                            <TableCell>
                                                                <div className="flex items-center gap-3">
                                                                    <div className="h-9 w-9 rounded-xl bg-slate-100 border border-slate-200/80 flex items-center justify-center font-black text-xs text-slate-700 shrink-0 group-hover:bg-orange-500 group-hover:text-white transition-colors">
                                                                        {initials}
                                                                    </div>
                                                                    <div>
                                                                        <div className="font-black text-xs uppercase tracking-tight text-slate-800 group-hover:text-orange-600 transition-colors">
                                                                            {student.name}
                                                                        </div>
                                                                        <div className="text-[10px] text-slate-500 uppercase">
                                                                            S/O {student.fatherName || 'Guardian'}
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            </TableCell>
                                                            <TableCell>
                                                                <Badge variant="outline" className="font-bold text-[10px] border-slate-200 bg-slate-50 text-slate-700">
                                                                    {studentClassName} - {student.section || 'A'}
                                                                </Badge>
                                                            </TableCell>
                                                            <TableCell className="text-center">
                                                                <Badge 
                                                                    variant={student.studentType === 'New' ? 'default' : 'secondary'} 
                                                                    className={student.studentType === 'New' ? "text-[9px] font-black uppercase bg-orange-500 text-white" : "text-[9px] font-black uppercase bg-slate-100 text-slate-700"}
                                                                >
                                                                    {student.studentType || 'Regular'}
                                                                </Badge>
                                                            </TableCell>
                                                            <TableCell>
                                                                <div className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                                                                    <PhoneCall className="h-3 w-3 text-slate-400" />
                                                                    {student.phoneNumber || '—'}
                                                                </div>
                                                                {student.privateVanMobile && (
                                                                    <div className="text-[9px] font-black uppercase text-blue-600 mt-0.5">
                                                                        VAN: {student.privateVanMobile}
                                                                    </div>
                                                                )}
                                                            </TableCell>
                                                            <TableCell className="text-right pr-6" onClick={e => e.stopPropagation()}>
                                                                <div className="flex items-center justify-end gap-2">
                                                                    <StudentPaymentQrDialog student={student} />
                                                                    <Button
                                                                        size="sm"
                                                                        onClick={() => setSelectedStudentId(student.id)}
                                                                        className="h-8 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-black text-[10px] uppercase tracking-wider px-3 gap-1"
                                                                    >
                                                                        <Calculator className="h-3 w-3" /> Ledger
                                                                    </Button>
                                                                    <EditStudentDialog student={student} />
                                                                </div>
                                                            </TableCell>
                                                        </TableRow>
                                                    );
                                                })
                                            ) : (
                                                <TableRow>
                                                    <TableCell colSpan={6} className="h-64 text-center text-slate-400 text-xs">
                                                        No students matched the selected filters.
                                                    </TableCell>
                                                </TableRow>
                                            )}
                                        </TableBody>
                                    </Table>
                                </CardContent>
                            </Card>
                        </TabsContent>

                        {/* Subtab 2: Single Admission */}
                        <TabsContent value="admission" className="m-0 focus-visible:ring-0 space-y-6">
                            <Card className="rounded-3xl border-slate-200/80 bg-white shadow-sm p-6 sm:p-8">
                                <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
                                    <div className="flex items-start gap-4">
                                        <div className="h-14 w-14 rounded-2xl bg-sky-600 flex items-center justify-center text-white shrink-0 shadow-lg shadow-sky-200">
                                            <UserPlus className="h-7 w-7" />
                                        </div>
                                        <div>
                                            <span className="text-[10px] font-black uppercase tracking-wider text-sky-600 bg-sky-50 px-2.5 py-1 rounded-md">Individual Enrollment</span>
                                            <h3 className="text-2xl font-black tracking-tight text-slate-900 mt-2">New Student Admission Registry</h3>
                                            <p className="text-sm text-slate-500 max-w-2xl mt-1">Register a new student with admission number, class assignment, parent details, van transport requirements, and initial fee category.</p>
                                        </div>
                                    </div>
                                    <Button
                                        onClick={() => setOpenAction('admission')}
                                        className="h-12 rounded-2xl bg-sky-600 hover:bg-sky-700 font-black text-xs uppercase tracking-wider text-white px-6 shadow-md shadow-sky-200"
                                    >
                                        Register New Student <ArrowRight className="h-4 w-4 ml-2" />
                                    </Button>
                                </div>
                            </Card>
                        </TabsContent>

                        {/* Subtab 3: Bulk Admission */}
                        <TabsContent value="bulk-admission" className="m-0 focus-visible:ring-0 space-y-6">
                            <Card className="rounded-3xl border-slate-200/80 bg-white shadow-sm p-6 sm:p-8">
                                <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
                                    <div className="flex items-start gap-4">
                                        <div className="h-14 w-14 rounded-2xl bg-amber-500 flex items-center justify-center text-white shrink-0 shadow-lg shadow-amber-200">
                                            <Upload className="h-7 w-7" />
                                        </div>
                                        <div>
                                            <span className="text-[10px] font-black uppercase tracking-wider text-amber-600 bg-amber-50 px-2.5 py-1 rounded-md">Batch Enrollment</span>
                                            <h3 className="text-2xl font-black tracking-tight text-slate-900 mt-2">Bulk Student Admission by Excel</h3>
                                            <p className="text-sm text-slate-500 max-w-2xl mt-1">Import hundreds of student records, assign sections, roll numbers, and parent contacts in bulk using official Excel templates.</p>
                                        </div>
                                    </div>
                                    <Button
                                        onClick={() => setOpenAction('bulk-admission')}
                                        className="h-12 rounded-2xl bg-amber-500 hover:bg-amber-600 font-black text-xs uppercase tracking-wider text-white px-6 shadow-md shadow-amber-200"
                                    >
                                        Upload Admission Workbook <ArrowRight className="h-4 w-4 ml-2" />
                                    </Button>
                                </div>
                            </Card>
                        </TabsContent>
                    </Tabs>
                </TabsContent>

                {/* STAGE 5: PAYMENT VERIFICATION & RECONCILIATION */}
                <TabsContent value="verification" className="m-0 focus-visible:ring-0 space-y-6 animate-in fade-in duration-500">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200/80 pb-4">
                        <div>
                            <div className="flex items-center gap-2 text-emerald-600 font-black uppercase tracking-wider text-[11px] mb-1">
                                <CheckCircle2 className="h-4 w-4" /> Stage 5: Payment Verification & Gateway Reconciliation
                            </div>
                            <h2 className="text-2xl font-black tracking-tight text-slate-900">Digital Gateway Transactions & Reconciliation</h2>
                            <p className="text-xs text-slate-500 mt-1 max-w-2xl">
                                Verify Razorpay, UPI QR, and COUPI settlements. Review pending transactions and reconcile with the institutional bank account.
                            </p>
                        </div>
                    </div>
                    <OnlinePaymentPortal />
                </TabsContent>

                {/* STAGE 6: WAIVERS, ADJUSTMENTS & CONCESSIONS */}
                <TabsContent value="adjustments" className="m-0 focus-visible:ring-0 space-y-6 animate-in fade-in duration-500">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200/80 pb-4">
                        <div>
                            <div className="flex items-center gap-2 text-orange-600 font-black uppercase tracking-wider text-[11px] mb-1">
                                <TicketPercent className="h-4 w-4" /> Stage 6: Waivers, Adjustments & Concessions
                            </div>
                            <h2 className="text-2xl font-black tracking-tight text-slate-900">Scholarships, Fee Waivers & Special Concessions</h2>
                            <p className="text-xs text-slate-500 mt-1 max-w-2xl">
                                Configure category-based discounts, staff wards waivers, sibling concessions, and special institutional scholarship rules with audit logs.
                            </p>
                        </div>
                    </div>
                    <ManageDiscountsTab />
                </TabsContent>

                {/* STAGE 7: REPORTS & AUDIT */}
                <TabsContent value="reports" className="m-0 focus-visible:ring-0 space-y-6 animate-in fade-in duration-500">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200/80 pb-4">
                        <div>
                            <div className="flex items-center gap-2 text-indigo-600 font-black uppercase tracking-wider text-[11px] mb-1">
                                <ShieldCheck className="h-4 w-4" /> Stage 7: Reports, Ledgers & Financial Audit
                            </div>
                            <h2 className="text-2xl font-black tracking-tight text-slate-900">Fee Audit & Intelligence Bureau</h2>
                            <p className="text-xs text-slate-500 mt-1 max-w-2xl">
                                Daily collection summaries, mode-wise breakdowns, defaulter lists, student fee ledgers, and AI-powered fee intelligence reports.
                            </p>
                        </div>
                    </div>

                    <Tabs value={reportsTab} onValueChange={(val) => setReportsTab(val as any)} className="w-full space-y-6">
                        <div className="bg-white border border-slate-200/80 p-1.5 rounded-2xl shadow-sm inline-flex">
                            <TabsList className="bg-transparent h-auto p-0 flex gap-2">
                                <TabsTrigger value="reports" className="px-5 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider data-[state=active]:bg-indigo-600 data-[state=active]:text-white">
                                    Comprehensive Fee Reports
                                </TabsTrigger>
                                <TabsTrigger value="ai" className="px-5 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider data-[state=active]:bg-indigo-600 data-[state=active]:text-white flex items-center gap-1.5">
                                    <Sparkles className="h-3.5 w-3.5 text-amber-400" /> AI Fee Intelligence
                                </TabsTrigger>
                            </TabsList>
                        </div>

                        <TabsContent value="reports" className="m-0 focus-visible:ring-0">
                            <ReportsHub />
                        </TabsContent>

                        <TabsContent value="ai" className="m-0 focus-visible:ring-0">
                            <AIReportGenerator />
                        </TabsContent>
                    </Tabs>
                </TabsContent>
            </Tabs>
        </div>
    );
}
