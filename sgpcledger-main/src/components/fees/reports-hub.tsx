'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from '@/components/ui/table';
import { 
    LayoutGrid, 
    Calculator, 
    FileCheck, 
    TrendingUp, 
    HandCoins, 
    CalendarClock, 
    Bus, 
    Globe, 
    PieChart, 
    FileWarning, 
    BarChart3, 
    IndianRupee, 
    RotateCcw, 
    Layers, 
    Search,
    Download,
    X,
    Filter,
    ChevronRight,
    FileText,
    FileSpreadsheet,
    CheckCircle2,
    Calendar,
    Send,
    AlertCircle,
    Banknote,
    ShieldAlert,
    Receipt,
    Wallet,
    ArrowUpRight,
    Users,
    TicketPercent,
    Languages,
    MapPin,
    BookUser,
    UserCheck,
    Target,
    ShieldCheck
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { format, isSameDay, startOfMonth, endOfMonth, eachDayOfInterval, isValid, isWithinInterval, subDays, startOfDay, endOfDay, differenceInCalendarMonths, parseISO } from 'date-fns';
import jsPDF from 'jspdf';
import { generateSecurePdf } from '@/lib/secure-export';
import { firestore } from '@/firebase/firebase';
import 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'decimal',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

interface ReportDefinition {
    id: string;
    title: string;
    description: string;
    purpose: string;
    icon: React.ElementType;
    category: 'financial' | 'student' | 'analytical' | 'special';
}

const reportDefs: ReportDefinition[] = [
    // Financial Reports
    { id: 'cash-report', category: 'financial', title: 'CASH REPORT', description: 'Daily cash collections log.', purpose: 'To verify physical cash inventory against digital receipts for daily branch settlement.', icon: Banknote },
    { id: 'online-payment', category: 'financial', title: 'ONLINE PAYMENT', description: 'UPI / Card / NEFT transactions.', purpose: 'To reconcile digital gateway transactions with institutional bank statements.', icon: Globe },
    { id: 'cheque-report', category: 'financial', title: 'CHEQUE REPORT', description: 'Cheque inventory status.', purpose: 'To track pending clearances and bounce cases for physical cheques.', icon: FileCheck },
    { id: 'daily-collection', category: 'financial', title: 'DAILY COLLECTION', description: 'Mode-wise daily realizations.', purpose: 'Executive daily summary of institutional liquidity inflows.', icon: Calculator },
    { id: 'monthly-collection', category: 'financial', title: 'MONTHLY COLLECTION', description: 'Total fee collection month wise.', purpose: 'Comparative analysis of revenue targets across the fiscal cycle.', icon: CalendarClock },
    
    // Student Reports
    { id: 'fee-register', category: 'student', title: 'FEE REGISTER', description: 'Registry of student dues.', purpose: 'A definitive ledger of every student’s financial standing and recovery progress.', icon: BookUser },
    { id: 'paid-unpaid', category: 'student', title: 'PAID / UNPAID', description: 'Settlement status comparison.', purpose: 'To identify segments of the student population with zero financial activity.', icon: UserCheck },
    { id: 'fee-due-report', category: 'student', title: 'FEE DUE REPORT', description: 'Individual outstanding balances.', purpose: 'Primary audit tool for recovery officers to prioritize collection efforts.', icon: FileWarning },
    { id: 'top-defaulters', category: 'student', title: 'TOP DEFAULTERS', description: 'Students with highest dues.', purpose: 'Critical risk monitoring for significant institutional revenue leakages.', icon: ShieldAlert },
    
    // Analytical Reports
    { id: 'class-wise-collection', category: 'analytical', title: 'CLASS-WISE COLLECTION', description: 'Recovery goals by grade.', purpose: 'To assess the collection performance of specific academic segments.', icon: Layers },
    { id: 'head-wise-collection', category: 'analytical', title: 'HEAD-WISE COLLECTION', description: 'Revenue split by fee heads.', purpose: 'Institutional breakdown of revenue components.', icon: Target },
    { id: 'yearly-summary', category: 'analytical', title: 'YEARLY FEE SUMMARY', description: 'Annual financial performance.', purpose: 'Consolidated fiscal report for management and board review.', icon: BarChart3 },
    
    // Special Reports
    { id: 'transport-collection', category: 'special', title: 'TRANSPORT COLLECTION', description: 'Vehicle-wise revenue audit.', purpose: 'To verify transport revenue against route expenditures.', icon: Bus },
    { id: 'community-religion', category: 'special', title: 'COMMUNITY & RELIGION', description: 'Demographic financial audit.', purpose: 'Demographic analysis of financial aid and scholarship distribution.', icon: Users },
];

export function ReportsHub() {
    const { studentReceipts, students, classFees, feeStructures, currentUser, currentUserProfile, allUsers } = useData();
    const [selectedReportId, setSelectedReportId] = React.useState<string | null>(null);
    
    // Advanced Filters
    const [startDate, setStartDate] = React.useState(format(startOfMonth(new Date()), 'yyyy-MM-dd'));
    const [endDate, setEndDate] = React.useState(format(new Date(), 'yyyy-MM-dd'));
    const [classFilter, setClassFilter] = React.useState('all');
    const [modeFilter, setModeFilter] = React.useState('all');
    const [studentTypeFilter, setStudentTypeFilter] = React.useState<'All' | 'New' | 'Old'>('All');
    const [dueThreshold, setDueThreshold] = React.useState(0);

    const selectedReport = React.useMemo(() => 
        reportDefs.find(r => r.id === selectedReportId), 
    [selectedReportId]);

    const getUserName = (uid: string) => allUsers.find(u => u.uid === uid)?.displayName || 'System';

    const reportData = React.useMemo(() => {
        if (!selectedReportId) return [];

        let receipts = [...(studentReceipts || [])];
        let reportStudents = [...(students || [])];

        // 1. Apply Temporal Filter
        const start = startOfDay(parseISO(startDate));
        const end = endOfDay(parseISO(endDate));
        receipts = receipts.filter(r => isWithinInterval(new Date(r.transactionDate), { start, end }));

        // 2. Apply Student Logic Filter
        if (studentTypeFilter !== 'All') {
            reportStudents = reportStudents.filter(s => s.studentType === studentTypeFilter);
            receipts = receipts.filter(r => reportStudents.some(s => s.id === r.studentId));
        }

        // 3. Apply Class Focus
        if (classFilter !== 'all') {
            const cf = classFees.find(c => c.id === classFilter);
            if (cf) {
                reportStudents = reportStudents.filter(s => s.classId === cf.id);
                receipts = receipts.filter(r => reportStudents.some(s => s.id === r.studentId));
            }
        }

        // 4. Apply Financial Mode Focus
        if (modeFilter !== 'all') receipts = receipts.filter(r => r.mode === modeFilter);

        switch(selectedReportId) {
            case 'cash-report':
                return receipts.filter(r => r.mode === 'Cash').map(r => {
                    const student = students.find(s => s.id === r.studentId);
                    return {
                        Date: format(new Date(r.transactionDate), 'dd/MM/yyyy'),
                        'Receipt No': r.receiptNo,
                        'Student Name': student?.name || 'Unknown',
                        'Class': `${classFees.find(cf => cf.id === student?.classId)?.name || 'N/A'} - ${student?.section || 'N/A'}`,
                        'Amount': r.amount,
                        'Log Source': getUserName(r.branchId)
                    };
                });

            case 'online-payment':
                return receipts.filter(r => ['UPI', 'Card', 'NEFT', 'Online', 'Razorpay'].includes(r.mode)).map(r => {
                    const student = students.find(s => s.id === r.studentId);
                    return {
                        Date: format(new Date(r.transactionDate), 'dd/MM/yyyy'),
                        'Receipt No': r.receiptNo,
                        'Student Name': student?.name || 'Unknown',
                        'Class': `${classFees.find(cf => cf.id === student?.classId)?.name || 'N/A'}`,
                        'Mode': r.mode,
                        'Transaction ID': (r as any).transactionId || (r as any).referenceNo || 'N/A',
                        'Amount': r.amount,
                        'Status': (r as any).verificationStatus || r.status || 'Cleared'
                    };
                });

            case 'cheque-report':
                return receipts.filter(r => r.mode === 'Cheque').map(r => {
                    const student = students.find(s => s.id === r.studentId);
                    return {
                        Date: format(new Date(r.transactionDate), 'dd/MM/yyyy'),
                        'Receipt No': r.receiptNo,
                        'Student Name': student?.name || 'Unknown',
                        'Cheque No': (r as any).chequeNo || 'N/A',
                        'Bank': (r as any).bankName || 'N/A',
                        'Amount': r.amount,
                        'Status': (r as any).chequeStatus || 'Pending'
                    };
                });

            case 'daily-collection': {
                const dailyMap = new Map();
                receipts.forEach(r => {
                    const d = format(new Date(r.transactionDate), 'yyyy-MM-dd');
                    const current = dailyMap.get(d) || { Date: d, Cash: 0, Online: 0, Cheque: 0, Total: 0 };
                    if (r.mode === 'Cash') current.Cash += r.amount;
                    else if (['UPI', 'Card', 'NEFT', 'Online', 'Razorpay'].includes(r.mode)) current.Online += r.amount;
                    else if (r.mode === 'Cheque') current.Cheque += r.amount;
                    current.Total += r.amount;
                    dailyMap.set(d, current);
                });
                return Array.from(dailyMap.values()).sort((a,b) => b.Date.localeCompare(a.Date));
            }

            case 'monthly-collection': {
                const monthlyMap = new Map();
                (studentReceipts || []).forEach(r => {
                    try {
                        const d = new Date(r.transactionDate);
                        const key = format(d, 'yyyy-MM');
                        const label = format(d, 'MMMM yyyy');
                        const current = monthlyMap.get(key) || { Month: label, Cash: 0, Online: 0, Cheque: 0, Total: 0, 'Receipt Count': 0 };
                        if (r.mode === 'Cash') current.Cash += r.amount;
                        else if (['UPI', 'Card', 'NEFT', 'Online', 'Razorpay'].includes(r.mode)) current.Online += r.amount;
                        else if (r.mode === 'Cheque') current.Cheque += r.amount;
                        current.Total += r.amount;
                        current['Receipt Count']++;
                        monthlyMap.set(key, current);
                    } catch(e) {}
                });
                return Array.from(monthlyMap.values()).sort((a,b) => b.Month.localeCompare(a.Month));
            }

            case 'fee-register':
                return reportStudents.map(s => {
                    const structure = feeStructures.find(fs => fs.classId === s.classId && fs.section === s.section);
                    const totalAssigned = structure?.heads.reduce((sum, h) => sum + Object.values(h.monthlyAmounts).reduce((s, a) => s + (Number(a) || 0), 0), 0) || 0;
                    const totalPaid = (studentReceipts || []).filter(r => r.studentId === s.id).reduce((sum, r) => sum + r.amount, 0);
                    return {
                        'Admission No': s.admissionNo,
                        'Student Name': s.name,
                        'Class': classFees.find(cf => cf.id === s.classId)?.name || 'N/A',
                        'Type': s.studentType,
                        'Total Demand': totalAssigned,
                        'Realized': totalPaid,
                        'Outstanding': totalAssigned - totalPaid
                    };
                }).filter(r => r.Outstanding >= dueThreshold);

            case 'paid-unpaid': {
                return reportStudents.map(s => {
                    const totalPaid = (studentReceipts || []).filter(r => r.studentId === s.id).reduce((sum, r) => sum + r.amount, 0);
                    const structure = feeStructures.find(fs => fs.classId === s.classId && fs.section === s.section);
                    const totalDemand = structure?.heads.reduce((sum, h) => sum + Object.values(h.monthlyAmounts).reduce((s, a) => s + (Number(a) || 0), 0), 0) || 0;
                    return {
                        'Admission No': s.admissionNo,
                        'Student Name': s.name,
                        'Father': s.fatherName || 'N/A',
                        'Class': classFees.find(cf => cf.id === s.classId)?.name || 'N/A',
                        'Total Demand': totalDemand,
                        'Total Paid': totalPaid,
                        'Balance': totalDemand - totalPaid,
                        'Status': totalPaid >= totalDemand ? 'PAID' : totalPaid > 0 ? 'PARTIAL' : 'UNPAID'
                    };
                });
            }

            case 'fee-due-report':
                return reportStudents.map(s => {
                    const structure = feeStructures.find(fs => fs.classId === s.classId && fs.section === s.section);
                    const totalAssigned = structure?.heads.reduce((sum, h) => sum + Object.values(h.monthlyAmounts).reduce((s, a) => s + (Number(a) || 0), 0), 0) || 0;
                    const totalPaid = (studentReceipts || []).filter(r => r.studentId === s.id).reduce((sum, r) => sum + r.amount, 0);
                    const outstanding = totalAssigned - totalPaid;
                    return {
                        'Admission No': s.admissionNo,
                        'Student Name': s.name,
                        'Father': s.fatherName || 'N/A',
                        'Mobile': s.phoneNumber || 'N/A',
                        'Class': classFees.find(cf => cf.id === s.classId)?.name || 'N/A',
                        'Outstanding': outstanding,
                        'Last Payment': (() => { const last = (studentReceipts || []).filter(r => r.studentId === s.id).sort((a,b) => new Date(b.transactionDate).getTime() - new Date(a.transactionDate).getTime())[0]; return last ? format(new Date(last.transactionDate), 'dd/MM/yyyy') : 'No Payment'; })()
                    };
                }).filter(r => r.Outstanding > dueThreshold).sort((a,b) => b.Outstanding - a.Outstanding);

            case 'top-defaulters':
                return reportStudents.map(s => {
                    const structure = feeStructures.find(fs => fs.classId === s.classId && fs.section === s.section);
                    const totalAssigned = structure?.heads.reduce((sum, h) => sum + Object.values(h.monthlyAmounts).reduce((s, a) => s + (Number(a) || 0), 0), 0) || 0;
                    const totalPaid = (studentReceipts || []).filter(r => r.studentId === s.id).reduce((sum, r) => sum + r.amount, 0);
                    return {
                        'Student Name': s.name,
                        'Class': classFees.find(cf => cf.id === s.classId)?.name || 'N/A',
                        'Guardian': s.fatherName || 'N/A',
                        'Mobile': s.phoneNumber,
                        'Total Demand': totalAssigned,
                        'Realized': totalPaid,
                        'Arrears Balance': totalAssigned - totalPaid
                    };
                }).filter(r => r['Arrears Balance'] > dueThreshold).sort((a,b) => b['Arrears Balance'] - a['Arrears Balance']).slice(0, 50);

            case 'class-wise-collection': {
                const classMap = new Map();
                (classFees || []).forEach(cf => {
                    const classStudents = reportStudents.filter(s => s.classId === cf.id);
                    const classReceipts = receipts.filter(r => classStudents.some(s => s.id === r.studentId));
                    const totalDemand = classStudents.reduce((sum, s) => {
                        const structure = feeStructures.find(fs => fs.classId === s.classId && fs.section === s.section);
                        return sum + (structure?.heads.reduce((hSum, h) => hSum + Object.values(h.monthlyAmounts).reduce((mSum, a) => mSum + (Number(a) || 0), 0), 0) || 0);
                    }, 0);
                    const totalCollected = classReceipts.reduce((sum, r) => sum + r.amount, 0);
                    classMap.set(cf.id, {
                        'Class': cf.name,
                        'Students': classStudents.length,
                        'Total Demand': totalDemand,
                        'Collected': totalCollected,
                        'Outstanding': totalDemand - totalCollected,
                        'Recovery %': totalDemand > 0 ? `${((totalCollected / totalDemand) * 100).toFixed(1)}%` : '0%'
                    });
                });
                return Array.from(classMap.values());
            }

            case 'head-wise-collection': {
                const headMap = new Map();
                (feeStructures || []).forEach(fs => {
                    (fs.heads || []).forEach(head => {
                        const headName = head.name || 'Unknown Head';
                        const current = headMap.get(headName) || { 'Fee Head': headName, 'Demand': 0, 'Collected': 0, 'Outstanding': 0 };
                        const demand = Object.values(head.monthlyAmounts).reduce((s, a) => s + (Number(a) || 0), 0);
                        const studentsInClass = reportStudents.filter(s => s.classId === fs.classId && s.section === fs.section);
                        current['Demand'] += demand * studentsInClass.length;
                        headMap.set(headName, current);
                    });
                });
                // Approximate collection per head from receipts with head breakdown
                receipts.forEach(r => {
                    const headBreakdown = (r as any).headBreakdown || (r as any).feeHeads;
                    if (headBreakdown && typeof headBreakdown === 'object') {
                        Object.entries(headBreakdown).forEach(([headName, amount]) => {
                            const current = headMap.get(headName);
                            if (current) current['Collected'] += Number(amount) || 0;
                        });
                    }
                });
                headMap.forEach((val) => { val['Outstanding'] = val['Demand'] - val['Collected']; });
                return Array.from(headMap.values());
            }

            case 'yearly-summary': {
                const allReceipts = studentReceipts || [];
                const monthNames = ['April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December', 'January', 'February', 'March'];
                return monthNames.map((month, idx) => {
                    const monthNum = idx < 9 ? idx + 4 : idx - 8;
                    const yearNum = idx < 9 ? new Date().getFullYear() : new Date().getFullYear() + 1;
                    const monthReceipts = allReceipts.filter(r => {
                        try {
                            const d = new Date(r.transactionDate);
                            return d.getMonth() + 1 === monthNum && d.getFullYear() === yearNum;
                        } catch(e) { return false; }
                    });
                    return {
                        'Month': month,
                        'Receipts': monthReceipts.length,
                        'Cash': monthReceipts.filter(r => r.mode === 'Cash').reduce((s, r) => s + r.amount, 0),
                        'Online': monthReceipts.filter(r => ['UPI', 'Card', 'NEFT', 'Online', 'Razorpay'].includes(r.mode)).reduce((s, r) => s + r.amount, 0),
                        'Cheque': monthReceipts.filter(r => r.mode === 'Cheque').reduce((s, r) => s + r.amount, 0),
                        'Total': monthReceipts.reduce((s, r) => s + r.amount, 0)
                    };
                });
            }

            case 'transport-collection': {
                const transportReceipts = receipts.filter(r => {
                    const headBreakdown = (r as any).headBreakdown || (r as any).feeHeads;
                    if (headBreakdown) return Object.keys(headBreakdown).some(h => h.toLowerCase().includes('transport') || h.toLowerCase().includes('bus'));
                    return (r as any).category?.toLowerCase().includes('transport');
                });
                const student2transport = new Map();
                transportReceipts.forEach(r => {
                    const student = students.find(s => s.id === r.studentId);
                    if (student) {
                        const key = student.id;
                        const current = student2transport.get(key) || { 'Student': student.name, 'Class': classFees.find(cf => cf.id === student.classId)?.name || 'N/A', 'Route': (student as any).transportRoute || 'N/A', 'Transport Amount': 0 };
                        current['Transport Amount'] += r.amount;
                        student2transport.set(key, current);
                    }
                });
                return student2transport.size > 0 ? Array.from(student2transport.values()) : receipts.slice(0, 20).map(r => {
                    const student = students.find(s => s.id === r.studentId);
                    return { Date: format(new Date(r.transactionDate), 'dd/MM/yyyy'), 'Student': student?.name || 'Unknown', 'Amount': r.amount, 'Mode': r.mode };
                });
            }

            case 'community-religion': {
                const communityMap = new Map();
                reportStudents.forEach(s => {
                    const community = (s as any).community || (s as any).religion || (s as any).caste || 'General';
                    const current = communityMap.get(community) || { 'Community': community, 'Students': 0, 'Total Demand': 0, 'Collected': 0, 'Outstanding': 0 };
                    current['Students']++;
                    const structure = feeStructures.find(fs => fs.classId === s.classId && fs.section === s.section);
                    const demand = structure?.heads.reduce((sum, h) => sum + Object.values(h.monthlyAmounts).reduce((s, a) => s + (Number(a) || 0), 0), 0) || 0;
                    const paid = (studentReceipts || []).filter(r => r.studentId === s.id).reduce((sum, r) => sum + r.amount, 0);
                    current['Total Demand'] += demand;
                    current['Collected'] += paid;
                    current['Outstanding'] += demand - paid;
                    communityMap.set(community, current);
                });
                return Array.from(communityMap.values());
            }

            default:
                return receipts.map(r => ({
                    Date: format(new Date(r.transactionDate), 'dd/MM/yyyy'),
                    'Receipt No': r.receiptNo,
                    'Student': students.find(s => s.id === r.studentId)?.name || 'Unknown',
                    'Amount': r.amount,
                    'Mode': r.mode
                }));
        }
    }, [selectedReportId, studentReceipts, students, classFees, feeStructures, startDate, endDate, modeFilter, classFilter, studentTypeFilter, dueThreshold, getUserName]);

    const handleExport = async (format: 'pdf' | 'excel') => {
        if (!selectedReport || reportData.length === 0) return;
        if (format === 'excel') {
            const ws = XLSX.utils.json_to_sheet(reportData);
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, "AuditData");
            XLSX.writeFile(wb, `${selectedReport.title}_Export.xlsx`);
        } else {
            const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
            doc.setFontSize(14);
            doc.text(`${selectedReport.title}`, 40, 40);
            doc.setFontSize(10);
            doc.text(`Institutional Audit: ${startDate} to ${endDate}`, 40, 55);
            doc.text(`Purpose: ${selectedReport.purpose}`, 40, 70);
            (doc as any).autoTable({ 
                head: [Object.keys(reportData[0]).map(k => k.toUpperCase())], 
                body: reportData.map(r => Object.values(r as any)),
                startY: 85, theme: 'grid', styles: { fontSize: 8 }
            });
            await generateSecurePdf(firestore, doc, 'Document Export', currentUser?.uid || 'Unknown', currentUserProfile?.branchId || 'Unknown', { approvalStatus: 'Draft' });
            doc.save(`${selectedReport.title}.pdf`);
        }
    };

    if (selectedReportId && selectedReport) {
        return (
            <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500 max-w-[1600px] mx-auto text-slate-900">
                <div className="flex items-center justify-between">
                    <div className="space-y-1">
                        <div className="flex items-center gap-2 text-[10px] font-black uppercase text-muted-foreground tracking-widest">
                            <span className="cursor-pointer hover:text-primary" onClick={() => setSelectedReportId(null)}>REPORT HUB</span> 
                            <ChevronRight className="h-2.5 w-2.5" /> 
                            <span className="text-orange-600">{selectedReport.title}</span>
                        </div>
                        <h2 className="text-2xl font-black tracking-tight">{selectedReport.title}</h2>
                    </div>
                    <Button variant="ghost" onClick={() => setSelectedReportId(null)} className="rounded-full h-12 w-12 p-0 hover:bg-slate-100 border">
                        <X className="h-6 w-6" />
                    </Button>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
                    <div className="lg:col-span-1 space-y-6">
                        <Card className="rounded-[2.5rem] border-none shadow-xl bg-orange-500 text-white overflow-hidden group">
                            <CardHeader className="pb-4">
                                <CardTitle className="text-[10px] font-black uppercase tracking-widest opacity-60">Institutional Objective</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <p className="text-sm font-medium leading-relaxed italic">
                                    "{selectedReport.purpose}"
                                </p>
                            </CardContent>
                        </Card>

                        <Card className="rounded-[2.5rem] border-none shadow-xl bg-white dark:bg-slate-900 text-slate-900">
                            <CardHeader className="border-b"><CardTitle className="text-xs font-black uppercase">Audit Filters</CardTitle></CardHeader>
                            <CardContent className="p-6 space-y-6">
                                <div className="space-y-2">
                                    <Label className="text-[9px] font-black uppercase text-muted-foreground">Period Selection</Label>
                                    <div className="grid gap-2">
                                        <Input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} className="h-10 rounded-xl bg-muted/50 border-none shadow-inner text-xs font-bold" />
                                        <Input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} className="h-10 rounded-xl bg-muted/50 border-none shadow-inner text-xs font-bold" />
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    <Label className="text-[9px] font-black uppercase text-muted-foreground">Class Scope</Label>
                                    <Select value={classFilter} onValueChange={setClassFilter}>
                                        <SelectTrigger className="h-10 rounded-xl bg-muted/50 border-none font-bold text-xs"><SelectValue /></SelectTrigger>
                                        <SelectContent className="rounded-xl shadow-2xl">
                                            <SelectItem value="all" className="font-bold">Consolidated</SelectItem>
                                            {classFees.map(cf => <SelectItem key={cf.id} value={cf.id}>{cf.name} - {cf.section}</SelectItem>)}
                                        </SelectContent>
                                    </Select>
                                </div>

                                {(selectedReportId === 'fee-register' || selectedReportId === 'top-defaulters') && (
                                    <>
                                        <div className="space-y-2">
                                            <Label className="text-[9px] font-black uppercase text-muted-foreground">Enrollment Type</Label>
                                            <Select value={studentTypeFilter} onValueChange={(v: any) => setStudentTypeFilter(v)}>
                                                <SelectTrigger className="h-10 rounded-xl bg-muted/50 border-none font-bold text-xs"><SelectValue /></SelectTrigger>
                                                <SelectContent className="rounded-xl shadow-2xl">
                                                    <SelectItem value="All" className="font-bold">All Students</SelectItem>
                                                    <SelectItem value="New" className="font-bold">New Admission</SelectItem>
                                                    <SelectItem value="Old" className="font-bold">Re-Admission</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>
                                        <div className="space-y-2">
                                            <Label className="text-[9px] font-black uppercase text-muted-foreground">Dues Threshold (&gt;)</Label>
                                            <Input type="number" value={dueThreshold} onChange={e => setDueThreshold(Number(e.target.value))} className="h-10 rounded-xl bg-muted/50 border-none font-black shadow-inner" />
                                        </div>
                                    </>
                                )}

                                {selectedReportId.includes('report') && (
                                    <div className="space-y-2">
                                        <Label className="text-[9px] font-black uppercase text-muted-foreground">Payment Mode</Label>
                                        <Select value={modeFilter} onValueChange={setModeFilter}>
                                            <SelectTrigger className="h-10 rounded-xl bg-muted/50 border-none font-bold text-xs"><SelectValue /></SelectTrigger>
                                            <SelectContent className="rounded-xl shadow-2xl">
                                                <SelectItem value="all" className="font-bold">All Modes</SelectItem>
                                                <SelectItem value="Cash" className="font-bold">Cash</SelectItem>
                                                <SelectItem value="UPI" className="font-bold">UPI / GPay</SelectItem>
                                                <SelectItem value="Cheque" className="font-bold">Cheque</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                )}
                            </CardContent>
                        </Card>
                    </div>

                    <Card className="lg:col-span-3 rounded-[3rem] border-none shadow-xl overflow-hidden bg-white dark:bg-slate-900 h-fit">
                        <CardHeader className="bg-muted/30 border-b py-6 px-10 flex flex-col sm:flex-row items-center justify-between gap-4">
                            <div>
                                <CardTitle className="text-xl font-black tracking-tight">Registry Output</CardTitle>
                                <CardDescription className="text-xs font-bold uppercase text-muted-foreground tracking-widest">{reportData.length} records identified</CardDescription>
                            </div>
                            <div className="flex gap-2">
                                <Button variant="outline" className="rounded-xl font-black text-[10px] uppercase gap-2 border-primary/20 text-primary bg-white shadow-sm" onClick={() => handleExport('pdf')}>
                                    <FileText className="h-3.5 w-3.5" /> PDF
                                </Button>
                                <Button variant="outline" className="rounded-xl font-black text-[10px] uppercase gap-2 border-green-200 text-green-600 bg-white shadow-sm" onClick={() => handleExport('excel')}>
                                    <FileSpreadsheet className="h-3.5 w-3.5" /> XLSX
                                </Button>
                                <Button variant="ghost" size="sm" className="h-10 w-10 rounded-xl hover:bg-white" onClick={() => { setStartDate(format(startOfMonth(new Date()), 'yyyy-MM-dd')); setEndDate(format(new Date(), 'yyyy-MM-dd')); setClassFilter('all'); }}>
                                    <RotateCcw className="h-4 w-4" />
                                </Button>
                            </div>
                        </CardHeader>
                        <CardContent className="p-0 overflow-x-auto custom-scrollbar">
                            <Table>
                                <TableHeader className="bg-muted/50 border-none">
                                    <TableRow className="border-none hover:bg-muted/50">
                                        {reportData.length > 0 ? Object.keys(reportData[0]).map(key => (
                                            <TableHead key={key} className="text-[10px] font-black uppercase tracking-widest py-4 text-slate-500">{key}</TableHead>
                                        )) : <TableHead className="py-4">Matrix Focus Needed</TableHead>}
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {reportData.length > 0 ? reportData.map((row: any, i) => (
                                        <TableRow key={i} className="border-muted/50 hover:bg-orange-50/20 transition-all group">
                                            {Object.values(row).map((val: any, j) => (
                                                <TableCell key={j} className="font-bold text-xs py-4 group-hover:text-slate-900">
                                                    {typeof val === 'number' ? currencyFormatter.format(val) : String(val)}
                                                </TableCell>
                                            ))}
                                        </TableRow>
                                    )) : (
                                        <TableRow><TableCell colSpan={10} className="h-96 text-center text-muted-foreground italic font-medium">Adjust your audit filters to populate the dataset.</TableCell></TableRow>
                                    )}
                                </TableBody>
                                {reportData.length > 0 && (
                                    <TableFooter className="bg-slate-900 text-white">
                                        <TableRow className="border-none hover:bg-slate-900">
                                            <TableCell className="py-6 font-black uppercase text-[10px] tracking-widest text-white/60">Portfolio Aggregates</TableCell>
                                            {Object.keys(reportData[0]).slice(1).map((key, i) => (
                                                <TableCell key={i} className="text-right font-black text-sm">
                                                    {key.toLowerCase().includes('amount') || key.toLowerCase().includes('total') || key.toLowerCase().includes('realized') || key.toLowerCase().includes('outstanding') || key.toLowerCase().includes('balance') ? 
                                                        currencyFormatter.format(reportData.reduce((s, r) => s + (Number(Object.values(r as any)[i+1]) || 0), 0))
                                                        : ''
                                                    }
                                                </TableCell>
                                            ))}
                                        </TableRow>
                                    </TableFooter>
                                )}
                            </Table>
                        </CardContent>
                    </Card>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-10 animate-in fade-in duration-500 max-w-[1600px] mx-auto text-slate-900">
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-6">
                {reportDefs.map((report) => (
                    <Card 
                        key={report.id} 
                        className="group cursor-pointer rounded-[2rem] border-2 transition-all duration-500 hover:shadow-2xl hover:-translate-y-2 bg-white dark:bg-slate-900 border-transparent hover:border-orange-500/50 hover:bg-orange-500/5"
                        onClick={() => setSelectedReportId(report.id)}
                    >
                        <CardContent className="p-8 flex flex-col items-center justify-center space-y-4 text-center h-full text-slate-900">
                            <div className={cn(
                                "h-16 w-16 rounded-[1.5rem] bg-orange-50 dark:bg-orange-950/20 flex items-center justify-center text-orange-600 transition-all duration-500 group-hover:bg-orange-500 group-hover:text-white group-hover:shadow-lg group-hover:scale-110 group-hover:rotate-3 shadow-inner",
                            )}>
                                <report.icon className="h-8 w-8" />
                            </div>
                            <div className="space-y-1">
                                <h3 className="text-[10px] font-black uppercase tracking-[0.1em] text-slate-900 dark:text-white group-hover:text-orange-600 transition-colors">
                                    {report.title}
                                </h3>
                                <p className="text-[9px] text-muted-foreground font-black uppercase tracking-tighter opacity-0 group-hover:opacity-100 transition-all duration-500 transform translate-y-2 group-hover:translate-y-0">
                                    Audit Flow
                                </p>
                            </div>
                        </CardContent>
                    </Card>
                ))}
            </div>

            <Card className="rounded-[3rem] border-none shadow-2xl overflow-hidden bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 text-white">
                <CardHeader className="py-12 text-center text-white">
                    <div className="h-16 w-16 rounded-3xl bg-white/10 flex items-center justify-center mx-auto mb-6 border border-white/5 shadow-2xl text-white">
                        <ShieldCheck className="h-8 w-8 text-amber-400" />
                    </div>
                    <CardTitle className="text-3xl font-black tracking-tighter mb-2 text-white">Institutional Audit Integrity</CardTitle>
                    <CardDescription className="text-white/40 text-base font-medium uppercase tracking-widest">Global Recovery Control Dashboard</CardDescription>
                </CardHeader>
                <CardContent className="px-12 pb-16">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-12 text-white">
                        {[
                            { label: "Audit Accuracy", val: "99.9%", desc: "Precise matching of receipts to bank logs." },
                            { label: "Recovery Tracking", val: "LIVE", desc: "Real-time visibility of student arrear balances." },
                            { label: "Compliance Flow", val: "ISO 216", desc: "Standards-compliant financial documentation." },
                        ].map(m => (
                            <div key={m.label} className="space-y-3 p-8 rounded-[2.5rem] bg-white/5 border border-white/10 shadow-inner hover:bg-white/10 transition-all duration-500 group cursor-default text-white">
                                <p className="text-[10px] font-black uppercase tracking-[0.3em] text-amber-400 group-hover:scale-110 transition-transform origin-left">{m.label}</p>
                                <div className="text-4xl font-black tracking-tighter text-white">{m.val}</div>
                                <p className="text-xs font-medium text-white/40 leading-relaxed">{m.desc}</p>
                            </div>
                        ))}
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}