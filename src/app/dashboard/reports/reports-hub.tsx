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
    Users
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { format, isSameDay, startOfMonth, endOfMonth, eachDayOfInterval, isValid, isWithinInterval, subDays, startOfDay, endOfDay, differenceInCalendarMonths, parseISO } from 'date-fns';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { useFirestore } from '@/firebase/provider';
import { generateSecurePdf } from '@/lib/secure-export';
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
    icon: React.ElementType;
    category: 'financial' | 'student' | 'analytical' | 'special';
}

const reportDefs: ReportDefinition[] = [
    // Financial Reports
    { id: 'cash-report', category: 'financial', title: 'CASH REPORT', description: 'Daily cash collections log by receipt number.', icon: Banknote },
    { id: 'online-payment', category: 'financial', title: 'ONLINE PAYMENT', description: 'UPI / Card / Netbanking transactions.', icon: Globe },
    { id: 'cheque-report', category: 'financial', title: 'CHEQUE REPORT', description: 'Cheque inventory and clearing status.', icon: FileCheck },
    { id: 'daily-collection', category: 'financial', title: 'DAILY COLLECTION', description: 'Mode-wise daily realizations.', icon: Calculator },
    { id: 'monthly-collection', category: 'financial', title: 'MONTHLY COLLECTION', description: 'Total fee collection month wise.', icon: CalendarClock },
    { id: 'payment-mode-summary', category: 'financial', title: 'PAYMENT MODE SUMMARY', description: 'Collection distribution by mode.', icon: PieChart },
    { id: 'ca-taxation', category: 'financial', title: 'CA TAXATION REPORT', description: 'Consolidated statement for audit.', icon: LayoutGrid },
    
    // Student Reports
    { id: 'fee-register', category: 'student', title: 'FEE REGISTER', description: 'Complete registry of student dues.', icon: Calculator },
    { id: 'paid-unpaid', category: 'student', title: 'PAID / UNPAID', description: 'Settlement status comparison.', icon: Globe },
    { id: 'fee-due-report', category: 'student', title: 'FEE DUE REPORT', description: 'Individual outstanding balances.', icon: FileWarning },
    { id: 'student-ledger', category: 'student', title: 'STUDENT LEDGER', description: 'Full history of a single student.', icon: BookUser },
    { id: 'discount-register', category: 'student', title: 'DISCOUNT REGISTER', description: 'Log of scholarships and concessions.', icon: TicketPercent },
    { id: 'late-fee-report', category: 'student', title: 'LATE FEE REPORT', description: 'Penalty collection analytics.', icon: IndianRupee },
    { id: 'top-defaulters', category: 'student', title: 'TOP DEFAULTERS', description: 'Students with highest dues.', icon: ShieldAlert },
    
    // Analytical Reports
    { id: 'class-wise-collection', category: 'analytical', title: 'CLASS-WISE COLLECTION', description: 'Recovery goals by grade.', icon: PieChart },
    { id: 'head-wise-collection', category: 'analytical', title: 'HEAD-WISE COLLECTION', description: 'Revenue split by fee heads.', icon: Layers },
    { id: 'head-performance', category: 'analytical', title: 'HEAD PERFORMANCE', description: 'Highest revenue generating heads.', icon: TrendingUp },
    { id: 'yearly-summary', category: 'analytical', title: 'YEARLY FEE SUMMARY', description: 'Annual financial performance.', icon: BarChart3 },
    { id: 'fee-activity', category: 'analytical', title: 'FEE ACTIVITY', description: 'Recent ledger movements.', icon: CalendarClock },
    { id: 'master-dashboard', category: 'analytical', title: 'MASTER DASHBOARD', description: 'Executive summary with charts.', icon: LayoutGrid },
    
    // Special Reports
    { id: 'cheque-status', category: 'special', title: 'CHEQUE STATUS', description: 'Bounce and clearing audit.', icon: FileCheck },
    { id: 'transport-collection', category: 'special', title: 'TRANSPORT COLLECTION', description: 'Vehicle-wise revenue audit.', icon: Bus },
    { id: 'transport-due', category: 'special', title: 'TRANSPORT DUE', description: 'Pending transport payments.', icon: FileWarning },
    { id: 'community-religion', category: 'special', title: 'COMMUNITY & RELIGION', description: 'Demographic financial audit.', icon: BarChart3 },
    { id: 'reverse-fee', category: 'special', title: 'REVERSE FEE REPORT', description: 'Refunds or reversed entries.', icon: RotateCcw },
];

function BookUser(props: any) {
    return (
      <svg
        {...props}
        xmlns="http://www.w3.org/2000/svg"
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" />
        <circle cx="12" cy="8" r="2" />
        <path d="M15 13a3 3 0 1 0-6 0" />
      </svg>
    );
}

function TicketPercent(props: any) {
    return (
      <svg
        {...props}
        xmlns="http://www.w3.org/2000/svg"
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect width="20" height="14" x="2" y="5" rx="2" />
        <path d="M12 5v14" />
        <path d="M2 12h20" />
        <path d="m15 9-6 6" />
        <circle cx="9" cy="9" r=".5" fill="currentColor" />
        <circle cx="15" cy="15" r=".5" fill="currentColor" />
      </svg>
    );
}

export function ReportsHub() {
    const { studentReceipts, students, classFees, feeStructures, allUsers, currentUser, currentBranchId, currentUserProfile } = useData();
    const db = useFirestore();
    const [selectedReportId, setSelectedReportId] = React.useState<string | null>(null);
    
    // ERP Filters - Defaults to 'all' where possible
    const [startDate, setStartDate] = React.useState(format(startOfMonth(new Date()), 'yyyy-MM-dd'));
    const [endDate, setEndDate] = React.useState(format(new Date(), 'yyyy-MM-dd'));
    const [classFilter, setClassFilter] = React.useState('all');
    const [modeFilter, setModeFilter] = React.useState('all');

    const selectedReport = React.useMemo(() => 
        reportDefs.find(r => r.id === selectedReportId), 
    [selectedReportId]);

    const getUserName = (uid: string) => allUsers.find(u => u.uid === uid)?.displayName || 'System';

    const reportData = React.useMemo(() => {
        if (!selectedReportId) return [];

        let receipts = [...(studentReceipts || [])];
        let reportStudents = [...(students || [])];

        // Apply Time Filtering
        const start = startOfDay(parseISO(startDate));
        const end = endOfDay(parseISO(endDate));
        receipts = receipts.filter(r => isWithinInterval(new Date(r.transactionDate), { start, end }));

        // Apply Scope Filtering
        if (classFilter !== 'all') {
            const cf = classFees.find(c => c.name === classFilter);
            if (cf) reportStudents = reportStudents.filter(s => s.classId === cf.id);
            receipts = receipts.filter(r => reportStudents.some(s => s.id === r.studentId));
        }
        if (modeFilter !== 'all') receipts = receipts.filter(r => r.mode === modeFilter);

        switch(selectedReportId) {
            // FINANCIAL
            case 'cash-report':
                return receipts.filter(r => r.mode === 'Cash').map(r => ({
                    Date: format(new Date(r.transactionDate), 'dd/MM/yyyy'), 'Receipt No': r.receiptNo,
                    'Student Name': students.find(s => s.id === r.studentId)?.name || 'Unknown',
                    'Amount': r.amount, 'Collected By': getUserName(r.branchId)
                }));
            case 'online-payment':
                return receipts.filter(r => ['UPI', 'Card', 'NEFT', 'Netbanking'].includes(r.mode)).map(r => ({
                    Date: format(new Date(r.transactionDate), 'dd/MM/yyyy'), 'Receipt No': r.receiptNo,
                    'Student Name': students.find(s => s.id === r.studentId)?.name || 'Unknown',
                    'Mode': r.mode, 'Reference': r.referenceNo || 'N/A', 'Amount': r.amount
                }));
            case 'cheque-report':
                return receipts.filter(r => r.mode === 'Cheque').map(r => ({
                    Date: format(new Date(r.transactionDate), 'dd/MM/yyyy'), 'Receipt No': r.receiptNo,
                    'Student Name': students.find(s => s.id === r.studentId)?.name || 'Unknown',
                    'Cheque No': r.chequeNo || 'N/A', 'Bank': r.bankName || 'N/A', 'Status': r.chequeStatus || 'Received', 'Amount': r.amount
                }));
            case 'daily-collection':
                const dailyMap = new Map();
                receipts.forEach(r => {
                    const d = format(new Date(r.transactionDate), 'yyyy-MM-dd');
                    const current = dailyMap.get(d) || { Date: d, Cash: 0, Online: 0, Cheque: 0, Total: 0 };
                    if (r.mode === 'Cash') current.Cash += r.amount;
                    else if (r.mode === 'Cheque') current.Cheque += r.amount;
                    else current.Online += r.amount;
                    current.Total += r.amount;
                    dailyMap.set(d, current);
                });
                return Array.from(dailyMap.values()).sort((a,b) => b.Date.localeCompare(a.Date));
            case 'monthly-collection':
                const monthMap = new Map();
                receipts.forEach(r => {
                    const m = format(new Date(r.transactionDate), 'MMM yyyy');
                    const current = monthMap.get(m) || { Month: m, Collections: 0, Count: 0 };
                    current.Collections += r.amount; current.Count += 1;
                    monthMap.set(m, current);
                });
                return Array.from(monthMap.values());
            case 'payment-mode-summary':
                const modeMap = new Map();
                receipts.forEach(r => {
                    const current = modeMap.get(r.mode) || { Mode: r.mode, TotalAmount: 0, TransactionCount: 0 };
                    current.TotalAmount += r.amount; current.TransactionCount += 1;
                    modeMap.set(r.mode, current);
                });
                return Array.from(modeMap.values());
            case 'ca-taxation':
                return receipts.map(r => ({
                    'Date': format(new Date(r.transactionDate), 'dd/MM/yyyy'), 'Receipt': r.receiptNo,
                    'Student': students.find(s => s.id === r.studentId)?.name || 'Unknown',
                    'Mode': r.mode, 'Gross Amount': r.amount, 'GST (Exempt)': 0, 'Net Amount': r.amount
                }));

            // STUDENT
            case 'fee-register':
                return reportStudents.map(s => {
                    const structure = feeStructures.find(fs => fs.classId === s.classId && fs.section === s.section);
                    const totalAssigned = structure?.heads.reduce((sum, h) => sum + Object.values(h.monthlyAmounts).reduce((acc, a) => acc + (Number(a) || 0), 0), 0) || 0;
                    const totalPaid = (studentReceipts || []).filter(r => r.studentId === s.id).reduce((sum, r) => sum + r.amount, 0);
                    return { 'Student Name': s.name, 'Class': `${classFees.find(cf => cf.id === s.classId)?.name || 'N/A'} - ${s.section}`, 'Fee Assigned': totalAssigned, 'Paid': totalPaid, 'Balance': totalAssigned - totalPaid };
                });
            case 'fee-due-report':
            case 'top-defaulters':
                const defaulters = reportStudents.map(s => {
                    const structure = feeStructures.find(fs => fs.classId === s.classId && fs.section === s.section);
                    const totalAssigned = structure?.heads.reduce((sum, h) => sum + Object.values(h.monthlyAmounts).reduce((acc, a) => acc + (Number(a) || 0), 0), 0) || 0;
                    const totalPaid = (studentReceipts || []).filter(r => r.studentId === s.id).reduce((sum, r) => sum + r.amount, 0);
                    return { 'Student Name': s.name, 'Phone': s.contactNumber || 'N/A', 'Class': `${classFees.find(cf => cf.id === s.classId)?.name || 'N/A'} - ${s.section}`, 'Balance Due': totalAssigned - totalPaid };
                }).filter(d => d['Balance Due'] > 0);
                return selectedReportId === 'top-defaulters' ? defaulters.sort((a,b) => b['Balance Due'] - a['Balance Due']).slice(0, 50) : defaulters;
            
            // ANALYTICAL & SPECIAL
            case 'class-wise-collection':
                const classMap = new Map();
                receipts.forEach(r => {
                    const student = students.find(s => s.id === r.studentId);
                    const className = classFees.find(cf => cf.id === student?.classId)?.name || 'Unknown';
                    classMap.set(className, (classMap.get(className) || 0) + r.amount);
                });
                return Array.from(classMap.entries()).map(([Class, Amount]) => ({ Class, Amount }));
            case 'yearly-summary':
                const yearMap = new Map();
                receipts.forEach(r => {
                    const y = format(new Date(r.transactionDate), 'yyyy');
                    yearMap.set(y, (yearMap.get(y) || 0) + r.amount);
                });
                return Array.from(yearMap.entries()).map(([Year, TotalRevenue]) => ({ Year, TotalRevenue }));
            case 'fee-activity':
                return receipts.sort((a,b) => new Date(b.transactionDate).getTime() - new Date(a.transactionDate).getTime()).slice(0, 100).map(r => ({
                    Date: format(new Date(r.transactionDate), 'dd/MM/yyyy HH:mm'), 'Receipt': r.receiptNo, 'Mode': r.mode, 'Amount': r.amount
                }));

            // FALLBACK
            default:
                return receipts.map(r => ({
                    Date: format(new Date(r.transactionDate), 'dd/MM/yyyy'),
                    'Receipt No': r.receiptNo,
                    'Student': students.find(s => s.id === r.studentId)?.name || 'Unknown',
                    'Amount': r.amount,
                    'Mode': r.mode
                }));
        }
    }, [selectedReportId, studentReceipts, students, classFees, feeStructures, startDate, endDate, modeFilter, classFilter, getUserName]);

    const handleExport = async (format: 'pdf' | 'excel') => {
        if (!selectedReport || reportData.length === 0) return;
        if (format === 'excel') {
            const ws = XLSX.utils.json_to_sheet(reportData);
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, "AuditData");
            XLSX.writeFile(wb, `${selectedReport.title}_${startDate}_to_${endDate}.xlsx`);
        } else {
            const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
            doc.text(`${selectedReport.title}`, 40, 40);
            doc.setFontSize(10);
            doc.text(`Period: ${startDate} to ${endDate}`, 40, 55);
            (doc as any).autoTable({ 
                head: [Object.keys(reportData[0]).map(k => k.toUpperCase())], 
                body: reportData.map(r => Object.values(r as any)),
                startY: 70, theme: 'grid', styles: { fontSize: 8 }
            });
            await generateSecurePdf(
                db,
                doc,
                `SGPC Institutional Report - ${selectedReport.title}`,
                currentUser?.uid || 'system',
                currentBranchId || 'central',
                {
                    creatorName: currentUserProfile?.displayName || currentUser?.displayName || 'Auditor',
                    creatorEmail: currentUser?.email || '',
                    branchName: currentUserProfile?.branchName || 'SGPC Central Accounts',
                    institutionName: (currentUserProfile?.displayName || 'S.G.P.C. INSTITUTION').toUpperCase(),
                    approvalStatus: 'Approved'
                }
            );
            doc.save(`${selectedReport.title}.pdf`);
        }
    };

    if (selectedReportId && selectedReport) {
        return (
            <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500 max-w-[1600px] mx-auto">
                <div className="flex items-center justify-between">
                    <div className="space-y-1">
                        <div className="flex items-center gap-2 text-[10px] font-black uppercase text-muted-foreground tracking-widest">
                            <span className="cursor-pointer hover:text-primary" onClick={() => setSelectedReportId(null)}>HUB</span> 
                            <ChevronRight className="h-2.5 w-2.5" /> 
                            <span className="text-primary">{selectedReport.title}</span>
                        </div>
                        <h2 className="text-2xl font-black tracking-tight">{selectedReport.title}</h2>
                    </div>
                    <Button variant="ghost" onClick={() => setSelectedReportId(null)} className="rounded-full h-10 w-10 p-0 hover:bg-slate-100">
                        <X className="h-5 w-5" />
                    </Button>
                </div>

                <Card className="rounded-3xl border border-white/20 shadow-2xl bg-white/70 dark:bg-slate-900/60 backdrop-blur-3xl overflow-hidden">
                    <CardHeader className="bg-white/40 dark:bg-slate-950/40 backdrop-blur-md border-b border-white/20 py-6">
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 items-end">
                            <div className="space-y-2">
                                <Label className="text-[10px] font-black uppercase text-muted-foreground">Start Date</Label>
                                <Input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} className="h-10 rounded-xl bg-muted/50 border-none shadow-inner" />
                            </div>
                            <div className="space-y-2">
                                <Label className="text-[10px] font-black uppercase text-muted-foreground">End Date</Label>
                                <Input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} className="h-10 rounded-xl bg-muted/50 border-none shadow-inner" />
                            </div>
                            <div className="space-y-2">
                                <Label className="text-[10px] font-black uppercase text-muted-foreground">Class</Label>
                                <Select value={classFilter} onValueChange={setClassFilter}>
                                    <SelectTrigger className="h-10 rounded-xl bg-muted/50 border-none"><SelectValue /></SelectTrigger>
                                    <SelectContent className="rounded-xl">
                                        <SelectItem value="all">All Grades</SelectItem>
                                        {classFees.map(cf => <SelectItem key={cf.id} value={cf.name}>{cf.name}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="space-y-2">
                                <Label className="text-[10px] font-black uppercase text-muted-foreground">Payment Mode</Label>
                                <Select value={modeFilter} onValueChange={setModeFilter}>
                                    <SelectTrigger className="h-10 rounded-xl bg-muted/50 border-none"><SelectValue /></SelectTrigger>
                                    <SelectContent className="rounded-xl">
                                        <SelectItem value="all">All Modes</SelectItem>
                                        <SelectItem value="Cash">Cash</SelectItem>
                                        <SelectItem value="UPI">UPI / GPay</SelectItem>
                                        <SelectItem value="Cheque">Cheque</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="flex gap-2 lg:col-span-2">
                                <Button variant="outline" className="h-10 rounded-xl font-bold flex-1" onClick={() => handleExport('pdf')}><FileText className="h-4 w-4 mr-2" /> PDF</Button>
                                <Button variant="outline" className="h-10 rounded-xl font-bold flex-1" onClick={() => handleExport('excel')}><FileSpreadsheet className="h-4 w-4 mr-2" /> Excel</Button>
                            </div>
                        </div>
                    </CardHeader>
                    <CardContent className="p-0 bg-white/30 dark:bg-slate-950/30">
                        <div className="overflow-x-auto">
                            <Table>
                                <TableHeader className="bg-white/50 dark:bg-slate-900/80 backdrop-blur-md shadow-sm">
                                    <TableRow className="border-none">
                                        {reportData.length > 0 ? Object.keys(reportData[0]).map(key => (
                                            <TableHead key={key} className="text-[10px] font-black uppercase tracking-widest py-4 text-primary">{key}</TableHead>
                                        )) : <TableHead>No Data Identified</TableHead>}
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {reportData.length > 0 ? reportData.map((row: any, i) => (
                                        <TableRow key={i} className="border-b border-white/20 dark:border-slate-800/50 hover:bg-white/60 dark:hover:bg-slate-800/50 transition-all">
                                            {Object.values(row).map((val: any, j) => (
                                                <TableCell key={j} className="font-bold text-xs text-slate-700 dark:text-slate-300">
                                                    {typeof val === 'number' ? currencyFormatter.format(val) : String(val)}
                                                </TableCell>
                                            ))}
                                        </TableRow>
                                    )) : (
                                        <TableRow><TableCell colSpan={10} className="h-64 text-center text-muted-foreground italic">No audit records identified for this scope.</TableCell></TableRow>
                                    )}
                                </TableBody>
                                {reportData.length > 0 && (
                                    <TableFooter className="bg-primary/90 backdrop-blur-xl text-primary-foreground shadow-lg border-t-0">
                                        <TableRow className="border-none hover:bg-primary/90">
                                            <TableCell className="py-6 font-black uppercase text-[10px] tracking-widest text-primary-foreground/70">Portfolio Aggregates</TableCell>
                                            {Object.keys(reportData[0]).slice(1).map((_, i) => (
                                                <TableCell key={i} className="text-right font-black text-sm">
                                                    {i === Object.keys(reportData[0]).length - 2 ? 
                                                        currencyFormatter.format(reportData.reduce((s, r) => s + (Number(Object.values(r as any)[i+1]) || 0), 0))
                                                        : ''
                                                    }
                                                </TableCell>
                                            ))}
                                        </TableRow>
                                    </TableFooter>
                                )}
                            </Table>
                        </div>
                    </CardContent>
                </Card>
            </div>
        );
    }

    return (
        <div className="space-y-10 animate-in fade-in duration-500 max-w-[1600px] mx-auto">
            <Tabs defaultValue="financial" className="w-full space-y-10">
                <div className="flex justify-center border-b">
                    <TabsList className="bg-transparent h-auto p-0 gap-10">
                        {[
                            { id: 'financial', label: 'Financial Audit', icon: Wallet },
                            { id: 'student', label: 'Student Logs', icon: Users },
                            { id: 'analytical', label: 'Performance', icon: BarChart3 },
                            { id: 'special', label: 'Special Reports', icon: ShieldAlert },
                        ].map(tab => (
                            <TabsTrigger 
                                key={tab.id} value={tab.id}
                                className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent px-2 pb-2 font-black uppercase text-[10px] tracking-widest flex items-center gap-2"
                            >
                                <tab.icon className="h-3.5 w-3.5" />
                                {tab.label}
                            </TabsTrigger>
                        ))}
                    </TabsList>
                </div>

                {['financial', 'student', 'analytical', 'special'].map(cat => (
                    <TabsContent key={cat} value={cat} className="m-0 focus-visible:ring-0">
                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
                            {reportDefs.filter(r => r.category === cat).map((report) => (
                                <Card 
                                    key={report.id} 
                                    className="group cursor-pointer rounded-[1.5rem] border border-white/20 transition-all duration-300 hover:shadow-2xl hover:-translate-y-2 bg-white/40 dark:bg-slate-900/40 backdrop-blur-xl hover:bg-white/60 dark:hover:bg-slate-900/60 hover:border-primary/50 overflow-hidden"
                                    onClick={() => setSelectedReportId(report.id)}
                                >
                                    <CardContent className="p-6 flex flex-col items-center justify-center space-y-3 text-center h-full">
                                        <div className="h-14 w-14 rounded-2xl bg-white/50 dark:bg-slate-800/50 shadow-inner flex items-center justify-center text-primary transition-all duration-500 group-hover:bg-primary group-hover:text-white group-hover:shadow-primary/50 group-hover:shadow-xl group-hover:scale-110">
                                            <report.icon className="h-7 w-7" />
                                        </div>
                                        <div className="space-y-1">
                                            <h3 className="text-[10px] font-black uppercase tracking-widest text-slate-800 dark:text-slate-200 group-hover:text-primary transition-colors">
                                                {report.title}
                                            </h3>
                                            <p className="text-[9px] text-muted-foreground font-medium uppercase tracking-tighter line-clamp-2 px-1 leading-tight">
                                                {report.description}
                                            </p>
                                        </div>
                                    </CardContent>
                                </Card>
                            ))}
                        </div>
                    </TabsContent>
                ))}
            </Tabs>
        </div>
    );
}
