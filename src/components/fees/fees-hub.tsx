'use client';

import * as React from 'react';
import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import { useData } from '@/context/data-context';
import { AdminFeeAuditTabs, type AdminFeeAuditSavedView } from '@/components/fees/admin-fee-audit-tabs';
import { useDesktopCommandHandlers } from '@/lib/desktop-command-engine';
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
    Coins,
    Lock,
    Unlock,
} from 'lucide-react';
import { format } from 'date-fns';
import * as XLSX from 'xlsx';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { StudentFeeLedger } from './student-fee-ledger';
import { resolveStudentFeePosition, isRealizedFeeReceipt } from '@/lib/fee-calculation';
import { AddStudentDialog } from './add-student-dialog';
import { AddClassDialog } from './add-class-dialog';
import { EditClassDialog } from './edit-class-dialog';
import { FeeStructureDialog } from './fee-structure-dialog';
import { EditStudentDialog } from './edit-student-dialog';
import { StudentPaymentQrDialog } from './student-payment-qr-dialog';

const feeTabLoading = () => (
  <p role="status" className="rounded-lg border border-dashed bg-muted/30 px-4 py-8 text-center text-sm text-muted-foreground">
    Loading fee module…
  </p>
);
const ImportStudentsDialog = dynamic(
  () => import('@/components/fees/import-students-dialog').then((m) => m.ImportStudentsDialog),
  { ssr: false }
);
const ManageDiscountsTab = dynamic(() => import('./manage-discounts-tab'), { loading: feeTabLoading });
const ReportsHub = dynamic(() => import('./reports-hub').then((m) => m.ReportsHub), { loading: feeTabLoading });
const FeeAnalyticsDashboard = dynamic(
  () => import('./fee-analytics-dashboard').then((m) => m.FeeAnalyticsDashboard),
  { loading: feeTabLoading }
);
const OnlinePaymentPortal = dynamic(
  () => import('./online-payment-portal').then((m) => m.OnlinePaymentPortal),
  { loading: feeTabLoading }
);
const ReceiptDesigner = dynamic(
  () => import('./receipt-designer').then((m) => m.ReceiptDesigner),
  { loading: feeTabLoading }
);
const BulkOperationsDialog = dynamic(
  () => import('./bulk-operations-dialog').then((m) => m.BulkOperationsDialog),
  { ssr: false }
);
const ImportFeeCollectionDialog = dynamic(
  () => import('./import-fee-collection-dialog').then((m) => m.ImportFeeCollectionDialog),
  { ssr: false }
);
const FineConfigurationTab = dynamic(() => import('./fine-configuration-tab'), { loading: feeTabLoading });
const DefaultersDemandNoticesTab = dynamic(
  () => import('./defaulters-demand-notices-tab').then((m) => m.DefaultersDemandNoticesTab),
  { loading: feeTabLoading }
);
const DailyCounterSettlementTab = dynamic(
  () => import('./daily-counter-settlement-tab').then((m) => m.DailyCounterSettlementTab),
  { loading: feeTabLoading }
);
const CashInHandDesk = dynamic(
  () => import('./cash-in-hand-desk').then((m) => m.CashInHandDesk),
  { loading: feeTabLoading }
);
import { useFinancialYear } from '@/context/financial-year-context';
import { useToast } from '@/hooks/use-toast';
import { inrWholeFormatter as currencyFormatter } from '@/lib/indian-number-formatters';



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
    const searchParams = useSearchParams();
    const db = useFirestore();
    const { students, studentReceipts, classFees, feeStructures, feeDiscounts, currentUserRole, currentUserProfile, currentUser, allUsers, branches, selectedUserIdForAdmin, currentBranchId, employees, updateFeeStructure } = useData();
    const { toast } = useToast();
    const [activeTab, setActiveTab] = React.useState('fee_dashboard');
    const [configTab, setConfigTab] = React.useState('fee_structures');
    const [admissionsTab, setAdmissionsTab] = React.useState<'matrix' | 'admission' | 'bulk-admission'>('matrix');
    const [isChecklistDismissed, setIsChecklistDismissed] = React.useState(false);
    const [selectedStudentId, setSelectedStudentId] = React.useState<string | null>(null);
    const [searchQuery, setSearchQuery] = React.useState('');
    const [selectedClassId, setSelectedClassId] = React.useState<string>('all');
    const [selectedStudentType, setSelectedStudentType] = React.useState<string>('all');
    const [pendingOnlineCount, setPendingOnlineCount] = React.useState<number>(0);
    const [activeAction, setActiveAction] = React.useState<FeeActionTab>('collect');
    const [openAction, setOpenAction] = React.useState<FeeWorkflowAction | null>(null);
    const [feeStudentPage, setFeeStudentPage] = React.useState(0);
    const [paymentSyncError, setPaymentSyncError] = React.useState<string | null>(null);
    const [paymentSyncRetry, setPaymentSyncRetry] = React.useState(0);
    const [feeStudentSearch, setFeeStudentSearch] = React.useState('');
    const [feeClassFilter, setFeeClassFilter] = React.useState('all');
    const [feeBalanceFilter, setFeeBalanceFilter] = React.useState('all');
    const [isCounterClosedToday, setIsCounterClosedToday] = React.useState(false);
    const [adminSavedView, setAdminSavedView] = React.useState<AdminFeeAuditSavedView>('all');
    const [settlementSubTab, setSettlementSubTab] = React.useState<'daily_settlement' | 'cash_in_hand'>('daily_settlement');
    const openCashInHand = React.useCallback(() => {
        setActiveTab('settlement');
        setSettlementSubTab('cash_in_hand');
    }, []);
    const openFeeCounter = React.useCallback(() => setActiveTab('collect'), []);
    const openDailySettlement = React.useCallback(() => {
        setActiveTab('settlement');
        setSettlementSubTab('daily_settlement');
    }, []);
    React.useEffect(() => {
        // Same-route entry point for staff using /dashboard/fee-management?tab=...
        // Do not change the shared outer tab structure or require another route.
        const tab = searchParams.get('tab');
        if (tab === 'cash_in_hand') openCashInHand();
        else if (tab === 'settlement') openDailySettlement();
        else if (tab === 'collect') openFeeCounter();
        else if (tab === 'structures' || tab === 'discounts') {
            setConfigTab(tab === 'structures' ? 'fee_structures' : 'adjustments');
            setActiveTab('setup');
        } else if (tab === 'dues') setActiveTab('defaulters');
        else if (tab === 'bank-reconciliation') setActiveTab('verification');
        else if (tab && ['fee_dashboard', 'setup', 'verification', 'defaulters', 'reports'].includes(tab)) {
            setActiveTab(tab);
        }
    }, [searchParams, openCashInHand, openDailySettlement, openFeeCounter]);

    useDesktopCommandHandlers({
        new: () => setActiveTab('collect'),
        op6: () => setActiveTab('settlement'),
        op7: () => setActiveTab('defaulters'),
        op8: () => setActiveTab('setup'),
        op9: () => setActiveTab('verification'),
    }, []);

    const toggleFeeStructureLock = async (structure: NonNullable<typeof feeStructures>[number]) => {
        try {
            await updateFeeStructure(structure.id, { isLocked: !structure.isLocked });
            toast({
                title: structure.isLocked ? 'Template unlocked' : 'Template locked',
                description: structure.isLocked ? 'The fee structure can now be edited or deleted.' : 'The fee structure is protected from edits and deletion.',
            });
        } catch (error) {
            toast({ variant: 'destructive', title: 'Lock change failed', description: error instanceof Error ? error.message : 'Could not update the template lock.' });
        }
    };

    // The fee counter and pending-payment listener follow the selected Admin
    // institution, never the signed-in central user's profile branch.
    const isCentralRole = ['admin', 'superadmin', 'super-admin', 'executive', 'head_office'].includes(String(currentUserRole || '').toLowerCase());
    const selectedAdminUser = React.useMemo(() => {
        if (!selectedUserIdForAdmin) return null;
        return (allUsers || []).find((account: any) =>
            account.uid === selectedUserIdForAdmin || account.id === selectedUserIdForAdmin
        ) || null;
    }, [allUsers, selectedUserIdForAdmin]);
    const selectedAdminBranch = React.useMemo(() => {
        if (!selectedUserIdForAdmin) return null;
        const raw = selectedAdminUser?.branchId || selectedAdminUser?.branchCode || selectedAdminUser?.uid || selectedUserIdForAdmin;
        const clean = String(raw || '').trim();
        if (!clean || clean.includes('@')) return null;
        const branch = (branches || []).find((candidate: any) =>
            candidate.id === clean || candidate.branchId === clean || candidate.branchCode === clean
        ) as any;
        return branch?.branchId || branch?.id || clean;
    }, [selectedUserIdForAdmin, selectedAdminUser, branches]);
    const branchId = isCentralRole
        ? (selectedUserIdForAdmin ? selectedAdminBranch : null)
        : (currentUserProfile?.branchId || currentUserProfile?.uid || null);
    const { selectedFinancialYear, isDateInSelectedFinancialYear } = useFinancialYear();

    // Check if daily fee counter is closed
    React.useEffect(() => {
        if (typeof window === 'undefined') return;
        const checkClosed = () => {
            try {
                const todayStr = format(new Date(), 'yyyy-MM-dd');
                if (!branchId) {
                    setIsCounterClosedToday(false);
                    return;
                }
                const key = 'sgpc_fee_counter_closed_' + branchId + '_' + todayStr;
                setIsCounterClosedToday(!!localStorage.getItem(key));
            } catch {
                setIsCounterClosedToday(false);
            }
        };

        checkClosed();
        const handler = () => checkClosed();
        window.addEventListener('storage', handler);
        window.addEventListener('sgpc:counter-settlement-updated', handler);
        return () => {
            window.removeEventListener('storage', handler);
            window.removeEventListener('sgpc:counter-settlement-updated', handler);
        };
    }, [branchId]);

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
                setPaymentSyncError(null);
            }, error => setPaymentSyncError(error.message || 'Payment synchronization failed.'));
            return () => unsubscribe();
        } catch (error) {
            setPaymentSyncError(error instanceof Error ? error.message : 'Payment synchronization failed.');
        }
    }, [db, branchId, paymentSyncRetry]);

    const selectedStudent = React.useMemo(() => 
        students?.find(s => s.id === selectedStudentId) || null, 
    [students, selectedStudentId]);

    const receipts = React.useMemo(
        () => (studentReceipts || []).filter(isRealizedFeeReceipt).filter(r => isDateInSelectedFinancialYear(r.transactionDate)),
        [studentReceipts, isDateInSelectedFinancialYear]
    );

    const stats = React.useMemo(() => {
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
            totalStudents: (students || []).filter((s) => !['inactive', 'withdrawn', 'left', 'tc'].includes(String((s as any).status || 'active').toLowerCase())).length,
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
    }, [students, receipts, feeStructures, classFees]);

    const adminAuditMetrics = React.useMemo(() => {
        if (!isAdmin) return { demand: 0, outstanding: 0, concessions: 0, inactiveWithDues: 0 };
        const now = new Date();
        const elapsed = now.getMonth() >= 3 ? now.getMonth() - 2 : now.getMonth() + 10;
        let demand = 0;
        let outstanding = 0;
        let concessions = 0;
        let inactiveWithDues = 0;
        for (const s of students || []) {
            const p = resolveStudentFeePosition({ student: s, studentReceipts: receipts, classFees, feeStructures, feeDiscounts, monthsElapsed: elapsed });
            demand += p.demand;
            outstanding += p.outstanding;
            concessions += p.concession || 0;
            const st = String((s as any).status || 'active').toLowerCase();
            if (['inactive', 'withdrawn', 'left', 'tc'].includes(st) && p.outstanding > 0) {
                inactiveWithDues += 1;
            }
        }
        return { demand, outstanding, concessions, inactiveWithDues };
    }, [isAdmin, students, receipts, classFees, feeStructures, feeDiscounts]);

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
        return (students || []).filter(student => {
            if (!isAdmin && !isBranch && staffInChargeClassIds.size > 0 && !staffInChargeClassIds.has(student.classId)) return false;
            if (feeClassFilter !== 'all' && student.classId !== feeClassFilter) return false;
            if (queryText && ![student.name, student.admissionNo, student.fatherName, student.phoneNumber]
                .some(value => String(value || '').toLowerCase().includes(queryText))) return false;
            if (feeBalanceFilter !== 'all') {
                const p = resolveStudentFeePosition({ student, studentReceipts: receipts, classFees, feeStructures, feeDiscounts, monthsElapsed: 12 });
                if (feeBalanceFilter === 'due' && p.outstanding <= 0) return false;
                if (feeBalanceFilter === 'paid' && p.outstanding > 0) return false;
                if (feeBalanceFilter === 'unpaid' && p.paid > 0) return false;
            }
            return true;
        }).sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
    }, [students, feeStudentSearch, feeClassFilter, feeBalanceFilter, receipts, classFees, feeStructures, feeDiscounts, isAdmin, isBranch, staffInChargeClassIds]);

    React.useEffect(() => { setFeeStudentPage(0); }, [feeStudentSearch, feeClassFilter, feeBalanceFilter]);
    const currentFeeStudentPage = Math.min(feeStudentPage, Math.max(0, Math.ceil(feeStudentResults.length / 50) - 1));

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
        // Pending payment counts do not establish gateway readiness.
        const hasReceipts = Boolean(studentReceipts && studentReceipts.length > 0);

        return [
            {
                id: 'classes',
                title: 'Classes & Sections Configured',
                description: hasClasses ? `${classFees?.length} classes and sections configured.` : 'Define class sections in Class Management slide.',
                done: hasClasses,
                actionLabel: hasClasses ? 'Fee Structures' : 'View Classes',
                targetTab: 'setup',
                targetSubtab: 'fee_structures'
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
                targetTab: 'setup',
                targetSubtab: 'allocation'
            },
            {
                id: 'gateway',
                title: 'Online Payment Channels',
                description: 'Gateway readiness is unverified. Review configuration and test connectivity; cash collection does not require a gateway.',
                done: false,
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

    // Backward compatibility: redirect any legacy or programmatic calls to 'allocation' into setup sub-tab
    React.useEffect(() => {
        if (activeTab === 'allocation') {
            setActiveTab('setup');
            setConfigTab('allocation');
        }
    }, [activeTab]);

    const feeTopTabs = [
        { id: 'fee_dashboard', label: 'Fee Dashboard', icon: LayoutGrid, count: null },
        { id: 'setup', label: 'Setup', icon: Settings2, count: null },
        { id: 'collect', label: 'Collect Fee', icon: IndianRupee, count: null },
        { id: 'verification', label: 'Payment Verification', icon: CheckCircle2, count: pendingOnlineCount > 0 ? pendingOnlineCount : null },
        { id: 'settlement', label: 'Counter Settlement', icon: Coins, count: null },
        { id: 'defaulters', label: 'Defaulters & Demand Notices', icon: AlertTriangle, count: null },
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
            {isAdmin && (
                <AdminFeeAuditTabs
                    activeTab={activeTab}
                    onSelectTab={setActiveTab}
                    activeStudentCount={stats.totalStudents}
                    inactiveOutstandingCount={adminAuditMetrics.inactiveWithDues}
                    netAccruedDemand={adminAuditMetrics.demand}
                    realizedCollection={stats.totalCollected}
                    totalOutstanding={adminAuditMetrics.outstanding}
                    approvedConcessions={adminAuditMetrics.concessions}
                    pendingUtrCount={pendingOnlineCount}
                    unclosedCountersCount={isCounterClosedToday ? 0 : 1}
                    selectedBranchLabel={selectedUserIdForAdmin || branchId || 'All Authorized Branches'}
                    selectedSession={(() => { const n = new Date(); const y = n.getMonth() >= 3 ? n.getFullYear() : n.getFullYear() - 1; return `${y}-${y + 1}`; })()}
                    isCompleteCoverage={!paymentSyncError}
                    savedView={adminSavedView}
                    onSavedViewChange={setAdminSavedView}
                />
            )}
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
                    {/* Counter Closed Banner */}
                    {isCounterClosedToday && (
                      <div className="flex items-center gap-3 p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800">
                        <Lock className="h-5 w-5 text-amber-600 shrink-0" />
                        <div>
                          <p className="font-black text-sm">Counter Settlement Closed - Receipts Locked</p>
                          <p className="text-xs text-amber-700 mt-0.5">All receipts for today&apos;s settlement are now locked. You cannot delete or modify receipts without admin permission. Contact your administrator if you need to delete a receipt with an explanation.</p>
                        </div>
                      </div>
                    )}
                    {/* Top Header */}
                    <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6 bg-gradient-to-r from-slate-900 via-[#0f2744] to-slate-900 text-white p-8 rounded-3xl shadow-xl relative overflow-hidden">
                        <div className="absolute top-0 right-0 w-96 h-96 bg-orange-500/10 rounded-full blur-3xl pointer-events-none" />
                        <div className="space-y-2 relative z-10">
                            <div className="flex items-center gap-2 text-orange-400 font-black uppercase tracking-[0.2em] text-[11px]">
                                <Landmark className="h-4 w-4" />
                                SGPC Ledger Institutional Financial Registry
                            </div>
                            <h1 className="text-3xl md:text-4xl font-black tracking-tight text-white">
                                Fees & Collections Bureau
                            </h1>
                            <p className="text-slate-300 text-sm max-w-2xl font-medium">
                                Centralized fee recovery tracking, Razorpay & UPI digital gateway reconciliation, and automated student ledgers.
                            </p>
                        </div>
                    </div>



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
                                    <CardTitle className="text-sm font-black text-slate-900">Fee Management Guided Workflow & Readiness Checklist</CardTitle>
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

            {/* Advanced analytics: class-ordered charts */}
            <FeeAnalyticsDashboard />

            {/* Operational snapshot: collection is shown only in the canonical analytics above. */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Card className="rounded-2xl"><CardContent className="p-4"><p className="text-xs text-slate-500">Today&apos;s receipts</p><p className="text-xl font-bold tabular-nums">{currencyFormatter.format(stats.todayCollected)}</p></CardContent></Card>
                <Card className="rounded-2xl"><CardContent className="p-4"><p className="text-xs text-slate-500">This month&apos;s receipts</p><p className="text-xl font-bold tabular-nums">{currencyFormatter.format(stats.thisMonthCollected)}</p></CardContent></Card>
                <Card className="rounded-2xl"><CardContent className="p-4"><p className="text-xs text-slate-500">Pending online verification</p><p className="text-xl font-bold tabular-nums">{paymentSyncError ? 'Unavailable' : pendingOnlineCount}</p>{paymentSyncError && <div role="alert"><p className="text-sm text-red-700">Payment synchronization failed: {paymentSyncError}</p><Button variant="outline" onClick={() => setPaymentSyncRetry(value => value + 1)}>Retry</Button></div>}</CardContent></Card>
            </div>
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
                                <TabsTrigger value="fee_structures" className="px-5 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider data-[state=active]:bg-orange-500 data-[state=active]:text-white">
                                    1. Fee Structures & Heads
                                </TabsTrigger>
                                <TabsTrigger value="allocation" className="px-5 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider data-[state=active]:bg-orange-500 data-[state=active]:text-white">
                                    2. Fee Allocation & Ingestion
                                </TabsTrigger>
                                <TabsTrigger value="online_gateway" className="px-5 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider data-[state=active]:bg-orange-500 data-[state=active]:text-white">
                                    3. Online Payment Gateway
                                    {pendingOnlineCount > 0 && <span className="ml-2 bg-white text-orange-600 px-1.5 py-0.5 rounded-md">{pendingOnlineCount}</span>}
                                </TabsTrigger>
                                <TabsTrigger value="receipt_designer" className="px-5 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider data-[state=active]:bg-orange-500 data-[state=active]:text-white">
                                    4. Receipt Designer
                                </TabsTrigger>
                                <TabsTrigger value="fine_configuration" className="px-5 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider data-[state=active]:bg-orange-500 data-[state=active]:text-white">
                                    5. Fine Configuration
                                </TabsTrigger>
                                <TabsTrigger value="adjustments" className="px-5 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider data-[state=active]:bg-orange-500 data-[state=active]:text-white">
                                    6. Waivers & Adjustments
                                </TabsTrigger>
                            </TabsList>
                        </div>

                        {/* 1. Fee Structures */}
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
                                                        <div className="flex items-center justify-end gap-2">
                                                            {fs.isLocked && <Badge variant="outline" className="gap-1 border-amber-300 bg-amber-50 text-[9px] font-black uppercase text-amber-800"><Lock className="h-3 w-3" /> Locked</Badge>}
                                                            <FeeStructureDialog
                                                                structure={fs}
                                                                trigger={<Button variant="ghost" size="sm" disabled={fs.isLocked} className="h-8 rounded-xl font-bold uppercase text-[10px] text-orange-600 hover:bg-orange-50">Edit Template</Button>}
                                                            />
                                                            <Button type="button" variant="outline" size="sm" onClick={() => void toggleFeeStructureLock(fs)} className="h-8 rounded-xl font-bold text-[10px]" aria-label={fs.isLocked ? 'Unlock fee template' : 'Lock fee template'}>
                                                                {fs.isLocked ? <Unlock className="mr-1 h-3.5 w-3.5" /> : <Lock className="mr-1 h-3.5 w-3.5" />}
                                                                {fs.isLocked ? 'Unlock' : 'Lock'}
                                                            </Button>
                                                        </div>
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

                        {/* 2. Fee Allocation & Bulk Ingestion */}
                        <TabsContent value="allocation" className="m-0 focus-visible:ring-0 space-y-6 animate-in fade-in duration-300">
                            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200/80 pb-4">
                                <div>
                                    <div className="flex items-center gap-2 text-violet-600 font-black uppercase tracking-wider text-[11px] mb-1">
                                        <Layers className="h-4 w-4" /> Setup Sub-Module: Fee Assignment & Bulk Allocation
                                    </div>
                                    <h2 className="text-xl font-black tracking-tight text-slate-900">Fee Assignment & Ingestion Hub</h2>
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

                        {/* 3. Online Gateway Configuration */}
                        <TabsContent value="online_gateway" className="m-0 focus-visible:ring-0">
                            <OnlinePaymentPortal view="setup" onNavigateToVerification={() => setActiveTab('verification')} />
                        </TabsContent>
                        
                        {/* 4. Receipt Designer */}
                        <TabsContent value="receipt_designer" className="m-0 focus-visible:ring-0">
                            <ReceiptDesigner />
                        </TabsContent>

                        {/* 5. Fine policy configuration */}
                        <TabsContent value="fine_configuration" className="m-0 focus-visible:ring-0">
                            <FineConfigurationTab />
                        </TabsContent>

                        {/* 6. Waivers & Adjustments */}
                        <TabsContent value="adjustments" className="m-0 focus-visible:ring-0 space-y-4">
                            <ManageDiscountsTab />
                        </TabsContent>
                    </Tabs>
                </TabsContent>

                {/* STAGE 3: DAILY FEE COLLECTION */}
                <TabsContent value="collect" className="m-0 focus-visible:ring-0 space-y-6 animate-in fade-in duration-500">
                    {isCounterClosedToday && (
                        <div className="rounded-2xl border-2 border-rose-300 bg-rose-50 p-4 shadow-sm flex items-start sm:items-center justify-between gap-3 text-rose-950">
                            <div className="flex items-center gap-3">
                                <div className="h-10 w-10 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                                    <Lock className="h-5 w-5" />
                                </div>
                                <div>
                                    <h4 className="text-xs font-black uppercase tracking-wider text-rose-900">
                                        Fee Counter Closed for Today
                                    </h4>
                                    <p className="text-xs text-rose-700 mt-0.5 font-medium">
                                        Daily counter settlement has been completed and posted. Receipt generation is locked. To record additional collections, re-open the counter in Counter Settlement.
                                    </p>
                                </div>
                            </div>
                            <Button
                                size="sm"
                                onClick={() => setActiveTab('settlement')}
                                className="shrink-0 bg-rose-700 hover:bg-rose-800 text-white font-black text-xs uppercase tracking-wider rounded-xl h-9"
                            >
                                Open Counter Settlement
                            </Button>
                        </div>
                    )}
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

                        <div className="mt-4 flex flex-wrap gap-3">
                            <Select value={feeClassFilter} onValueChange={setFeeClassFilter}>
                                <SelectTrigger className="w-52"><SelectValue placeholder="All classes" /></SelectTrigger>
                                <SelectContent><SelectItem value="all">All classes</SelectItem>{(classFees || []).map(cf => <SelectItem key={cf.id} value={cf.id}>{cf.name}{cf.section ? ' - ' + cf.section : ''}</SelectItem>)}</SelectContent>
                            </Select>
                            <Select value={feeBalanceFilter} onValueChange={setFeeBalanceFilter}>
                                <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
                                <SelectContent><SelectItem value="all">All balances</SelectItem><SelectItem value="due">Balance due</SelectItem><SelectItem value="paid">Fully paid</SelectItem><SelectItem value="unpaid">No payment</SelectItem></SelectContent>
                            </Select>
                            <span className="self-center text-xs text-slate-500">Page {currentFeeStudentPage + 1} of {Math.max(1, Math.ceil(feeStudentResults.length / 50))} · {feeStudentResults.length} students</span>
                        </div>
                        <div className="flex gap-2 mt-3"><Button variant="outline" disabled={currentFeeStudentPage === 0} onClick={() => setFeeStudentPage(currentFeeStudentPage - 1)}>Previous</Button><Button variant="outline" disabled={(currentFeeStudentPage + 1) * 50 >= feeStudentResults.length} onClick={() => setFeeStudentPage(currentFeeStudentPage + 1)}>Next</Button></div>
                        <div className="mt-6 divide-y divide-slate-100 rounded-2xl border border-slate-100 overflow-hidden shadow-xs">
                            {feeStudentResults.length > 0 ? feeStudentResults.slice(currentFeeStudentPage * 50, (currentFeeStudentPage + 1) * 50).map(student => {
                                const className = classFees?.find(classFee => classFee.id === student.classId)?.name;
                                const position = resolveStudentFeePosition({ student, studentReceipts: receipts, classFees, feeStructures, feeDiscounts, monthsElapsed: 12 });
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
                                        <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs tabular-nums">
                                            <span>Demand <strong className="block text-slate-900">{currencyFormatter.format(position.demand)}</strong></span>
                                            <span>Paid <strong className="block text-emerald-700">{currencyFormatter.format(position.paid)}</strong></span>
                                            <span>Balance <strong className="block text-rose-700">{currencyFormatter.format(position.outstanding)}</strong></span>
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
                    <OnlinePaymentPortal view="verification" onNavigateToSetup={() => { setActiveTab('setup'); setConfigTab('online_gateway'); }} />
                </TabsContent>

                {/* STAGE: DEFAULTERS & DEMAND NOTICES */}
                <TabsContent value="defaulters" className="m-0 focus-visible:ring-0 space-y-6 animate-in fade-in duration-500">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200/80 pb-4">
                        <div>
                            <div className="flex items-center gap-2 text-rose-600 font-black uppercase tracking-wider text-[11px] mb-1">
                                <AlertTriangle className="h-4 w-4" /> Recovery Bureau: Defaulters & Statutory Notices
                            </div>
                            <h2 className="text-2xl font-black tracking-tight text-slate-900">Overdue Fee Recovery & Demand Notice Desk</h2>
                            <p className="text-xs text-slate-500 mt-1 max-w-2xl">
                                Track student dues aging, export recovery registers, and print official SGPC Ledger demand notices with QR payment gateways.
                            </p>
                        </div>
                    </div>
                    <DefaultersDemandNoticesTab />
                </TabsContent>

                {/* STAGE: DAILY COUNTER SETTLEMENT */}
                <TabsContent value="settlement" className="m-0 focus-visible:ring-0 space-y-6 animate-in fade-in duration-500">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200/80 pb-4">
                        <div>
                            <div className="flex items-center gap-2 text-emerald-600 font-black uppercase tracking-wider text-[11px] mb-1">
                                <Coins className="h-4 w-4" /> Cashier Audit: Day-End Closing & Handover
                            </div>
                            <h2 className="text-2xl font-black tracking-tight text-slate-900">Daily Cash Counter & Digital Settlement Reconciliation</h2>
                            <p className="text-xs text-slate-500 mt-1 max-w-2xl">
                                Reconcile physical drawer currency denominations against system cash, UPI, and bank receipts with variance analysis.
                            </p>
                        </div>
                    </div>
                    <Tabs value={settlementSubTab} onValueChange={(tab) => setSettlementSubTab(tab as 'daily_settlement' | 'cash_in_hand')} className="w-full space-y-5">
                      <TabsList className="flex h-auto w-fit max-w-full flex-wrap gap-2 rounded-2xl bg-slate-100 p-1.5">
                        <TabsTrigger value="daily_settlement" className="rounded-xl px-4 py-2 text-xs font-black data-[state=active]:bg-white">Daily Counter Settlement</TabsTrigger>
                        <TabsTrigger value="cash_in_hand" className="rounded-xl px-4 py-2 text-xs font-black data-[state=active]:bg-indigo-700 data-[state=active]:text-white">Cash in Hand Desk</TabsTrigger>
                      </TabsList>
                      <TabsContent value="daily_settlement" className="m-0"><DailyCounterSettlementTab onOpenCashInHand={openCashInHand} /></TabsContent>
                      <TabsContent value="cash_in_hand" className="m-0"><CashInHandDesk onOpenFeeCounter={openFeeCounter} onOpenSettlement={openDailySettlement} /></TabsContent>
                    </Tabs>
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
                                Daily collection summaries, mode-wise breakdowns, defaulter lists, student fee ledgers, and collection analysis.
                            </p>
                        </div>
                    </div>

                    <ReportsHub onOpenStudent={studentId => { setSelectedStudentId(studentId); }} />
                </TabsContent>

            </Tabs>
        </div>
    );
}
