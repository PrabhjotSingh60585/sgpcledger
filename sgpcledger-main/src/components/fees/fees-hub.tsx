'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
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
    QrCode
} from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { StudentFeeLedger } from './student-fee-ledger';
import { AddStudentDialog } from './add-student-dialog';
import { ImportStudentsDialog } from '@/components/fees/import-students-dialog';
import { AddClassDialog } from './add-class-dialog';
import { FeeStructureDialog } from './fee-structure-dialog';
import ManageDiscountsTab from './manage-discounts-tab';
import { ReportsHub } from './reports-hub';
import { EditStudentDialog } from './edit-student-dialog';
import { StationeryCollectionHub } from './stationery-hub';
import { OnlinePaymentPortal } from './online-payment-portal';
import { StudentPaymentQrDialog } from './student-payment-qr-dialog';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'decimal',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

export function FeesHub() {
    const { students, studentReceipts, classFees, feeStructures, currentUserRole } = useData();
    const [activeTab, setActiveTab] = React.useState('dashboard');
    const [selectedStudentId, setSelectedStudentId] = React.useState<string | null>(null);
    const [searchQuery, setSearchQuery] = React.useState('');

    // admin & superadmin = audit/read-only view
    // branch & user (staff) = full operational controls
    const isAdmin = currentUserRole === 'admin' || currentUserRole === 'superadmin' || (currentUserRole as string) === 'super-admin';

    const selectedStudent = React.useMemo(() => 
        students?.find(s => s.id === selectedStudentId) || null, 
    [students, selectedStudentId]);

    const stats = React.useMemo(() => {
        const receipts = studentReceipts || [];
        const totalCollected = receipts.reduce((sum, r) => sum + r.amount, 0);
        const todayCollected = receipts.filter(r => new Date(r.transactionDate).toDateString() === new Date().toDateString()).reduce((sum, r) => sum + r.amount, 0);
        return {
            totalStudents: students?.length || 0,
            totalCollected,
            todayCollected,
            activeStructures: feeStructures?.length || 0
        };
    }, [students, studentReceipts, feeStructures]);

    const filteredStudents = React.useMemo(() => {
        let list = [...(students || [])];
        if (searchQuery) {
            const q = searchQuery.toLowerCase();
            list = list.filter(s => 
                s.name.toLowerCase().includes(q) || 
                s.admissionNo.toLowerCase().includes(q) ||
                (s.phoneNumber && s.phoneNumber.includes(q))
            );
        }
        return list.sort((a,b) => a.name.localeCompare(b.name));
    }, [students, searchQuery]);

    if (selectedStudentId) {
        return <StudentFeeLedger student={selectedStudent} onBack={() => setSelectedStudentId(null)} />;
    }

    if (activeTab === 'stationery') {
        return <StationeryCollectionHub onBack={() => setActiveTab('dashboard')} />;
    }

    return (
        <div className="space-y-10 animate-in fade-in duration-500 max-w-[1600px] mx-auto text-slate-900">
            <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-8">
                <div className="space-y-1">
                    <div className="flex items-center gap-2 text-orange-600 font-black uppercase tracking-[0.2em] text-[10px]">
                        <Landmark className="h-3 w-3" />
                        Financial Registry
                    </div>
                    <h1 className="text-4xl font-black tracking-tighter md:text-5xl lg:text-6xl text-slate-900 dark:text-slate-50">
                        Fees & Collections
                    </h1>
                    <p className="text-muted-foreground font-medium text-lg">Centralized recovery tracking and high-precision student ledger audit.</p>
                </div>
                
                <div className="flex flex-wrap items-center gap-4 bg-white dark:bg-slate-900 p-4 rounded-[2.5rem] border shadow-xl">
                    <div className="relative w-full lg:w-80">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <Input 
                            placeholder="Find by name or ID..." 
                            className="pl-10 h-12 rounded-2xl bg-muted/50 border-none font-bold shadow-inner"
                            value={searchQuery}
                            onChange={e => setSearchQuery(e.target.value)}
                        />
                    </div>
                    {!isAdmin && (
                        <div className='flex gap-3'>
                            <ImportStudentsDialog />
                            <AddStudentDialog />
                        </div>
                    )}
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                <Card className="rounded-[2.5rem] border-none shadow-xl bg-orange-500 text-white overflow-hidden group">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-[10px] font-black uppercase tracking-widest text-white/60">Total Collected (Cycle)</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-3xl font-black tracking-tighter tabular-nums">{currencyFormatter.format(stats.totalCollected)}</div>
                        <p className="text-[10px] font-bold text-white/40 mt-1 uppercase">Net realization to date</p>
                    </CardContent>
                </Card>
                <Card className="rounded-[2.5rem] border-none shadow-xl bg-slate-900 text-white overflow-hidden group">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-[10px] font-black uppercase tracking-widest text-white/40">Student Registry</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-3xl font-black tracking-tighter">{stats.totalStudents} Heads</div>
                        <p className="text-[10px] font-bold text-white/40 mt-1 uppercase">Active enrollments in HUB</p>
                    </CardContent>
                </Card>
                <Card className="rounded-[2.5rem] border-none shadow-xl bg-white dark:bg-slate-900 overflow-hidden group">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-[10px] font-black uppercase tracking-widest text-orange-600 flex items-center gap-2"><Activity className="h-3 w-3" /> Today's Ingress</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-3xl font-black tracking-tighter text-slate-900 dark:text-white tabular-nums">{currencyFormatter.format(stats.todayCollected)}</div>
                        <p className="text-[10px] font-bold text-muted-foreground mt-1 uppercase">Daily branch settlement</p>
                    </CardContent>
                </Card>
                <Card className="rounded-[2.5rem] border-none shadow-xl bg-white dark:bg-slate-900 overflow-hidden group">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Config Logic</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-3xl font-black tracking-tighter text-slate-900 dark:text-white">{stats.activeStructures} Units</div>
                        <p className="text-[10px] font-bold text-muted-foreground mt-1 uppercase">Active fee structures</p>
                    </CardContent>
                </Card>
            </div>

            <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full space-y-10">
                <div className="relative">
                    <div className="absolute top-1/2 left-0 w-full h-px bg-muted -translate-y-1/2 -z-10" />
                    <TabsList className="bg-transparent h-auto w-full flex flex-wrap justify-between gap-4 p-0">
                        {[
                            { id: 'dashboard', label: 'Recovery Matrix', icon: LayoutGrid },
                            { id: 'ledger', label: 'Student Ledger', icon: Calculator },
                            { id: 'online_payments', label: 'Online Gateway', icon: Smartphone },
                            { id: 'stationery', label: 'Stationery Hub', icon: LibraryBig },
                            { id: 'master', label: 'Structure Master', icon: Settings2 },
                            { id: 'concessions', label: 'Waiver Rules', icon: IndianRupee },
                            { id: 'audit', label: 'Audit Reports', icon: ShieldCheck },
                        ].map(tab => (
                            <TabsTrigger 
                                key={tab.id} value={tab.id}
                                className="flex-1 min-w-[140px] flex flex-col items-center gap-2 bg-white dark:bg-slate-900 border-2 p-4 rounded-2xl transition-all duration-300 shadow-sm data-[state=active]:border-orange-500 data-[state=active]:bg-orange-50 data-[state=active]:shadow-lg data-[state=active]:-translate-y-1.5 hover:border-orange-500/10 hover:bg-orange-50/50 hover:shadow-md hover:-translate-y-1"
                            >
                                <div className={cn(
                                    "h-10 w-10 rounded-xl flex items-center justify-center transition-all duration-300",
                                    activeTab === tab.id ? "bg-orange-500 text-white scale-110 shadow-lg" : "bg-muted text-muted-foreground group-hover:bg-orange-500/20"
                                )}>
                                    <tab.icon className="h-5 w-5" />
                                </div>
                                <span className="text-xs font-black uppercase tracking-tight">{tab.label}</span>
                            </TabsTrigger>
                        ))}
                    </TabsList>
                </div>

                <div className="pt-2">
                    <TabsContent value="dashboard" className="m-0 focus-visible:ring-0">
                        <Card className="rounded-[3rem] border-none shadow-2xl overflow-hidden bg-white/50 backdrop-blur-sm text-slate-900">
                            <CardHeader className="bg-muted/30 border-b py-8 px-10 flex flex-row items-center justify-between text-slate-900">
                                <div>
                                    <CardTitle className="text-xl font-black">Institutional Student Matrix</CardTitle>
                                    <CardDescription className="text-sm font-medium">Click on a student to access the forensic fee ledger or update their profile.</CardDescription>
                                </div>
                                {!isAdmin && <AddClassDialog />}
                            </CardHeader>
                            <CardContent className="p-0 text-slate-900">
                                <Table>
                                    <TableHeader className="bg-muted/50 border-none">
                                        <TableRow className="border-none text-slate-900">
                                            <TableHead className="pl-10 text-[10px] font-black uppercase tracking-widest py-4">ID / Adm No.</TableHead>
                                            <TableHead className="text-[10px] font-black uppercase tracking-widest">Student Identity</TableHead>
                                            <TableHead className="text-[10px] font-black uppercase tracking-widest">Class Context</TableHead>
                                            <TableHead className="text-[10px] font-black uppercase tracking-widest text-center">Type</TableHead>
                                            <TableHead className="text-[10px] font-black uppercase tracking-widest">Contact</TableHead>
                                            <TableHead className="text-right pr-10 text-[10px] font-black uppercase tracking-widest">Action</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {filteredStudents.length > 0 ? (
                                            filteredStudents.map(student => (
                                                <TableRow 
                                                    key={student.id} 
                                                    className="border-muted/50 hover:bg-orange-50/20 transition-all cursor-pointer group text-slate-900"
                                                    onClick={() => setSelectedStudentId(student.id)}
                                                >
                                                    <TableCell className="pl-10 py-6 font-mono text-[11px] font-black text-orange-600">{student.admissionNo}</TableCell>
                                                    <TableCell>
                                                        <div className="font-black text-sm uppercase tracking-tight text-slate-700 group-hover:text-orange-600">{student.name}</div>
                                                        <div className="text-[10px] font-bold text-muted-foreground uppercase opacity-60">S/O {student.fatherName}</div>
                                                    </TableCell>
                                                    <TableCell>
                                                        <Badge variant="outline" className="font-black text-[9px] uppercase border-primary/10 bg-white">
                                                            {classFees?.find(cf => cf.id === student.classId)?.name || 'N/A'} - {student.section}
                                                        </Badge>
                                                    </TableCell>
                                                    <TableCell className="text-center">
                                                        <Badge variant={student.studentType === 'New' ? 'default' : 'secondary'} className="text-[9px] font-black uppercase h-5">
                                                            {student.studentType}
                                                        </Badge>
                                                    </TableCell>
                                                    <TableCell className="text-slate-900">
                                                        <div className="text-xs font-bold">{student.phoneNumber}</div>
                                                        {student.privateVanMobile && (
                                                            <div className="text-[9px] font-black uppercase text-blue-600">VAN: {student.privateVanMobile}</div>
                                                        )}
                                                    </TableCell>
                                                    <TableCell className="text-right pr-10">
                                                        <div className="flex items-center justify-end gap-2" onClick={e => e.stopPropagation()}>
                                                            <StudentPaymentQrDialog student={student} />
                                                            <EditStudentDialog student={student} />
                                                            <Button variant="ghost" size="icon" className="h-8 w-8 rounded-xl hover:bg-primary/5 text-primary"><ChevronRight className="h-4 w-4" /></Button>
                                                        </div>
                                                    </TableCell>
                                                </TableRow>
                                            ))
                                        ) : (
                                            <TableRow><TableCell colSpan={6} className="h-96 text-center text-muted-foreground italic">No students identified in this registry.</TableCell></TableRow>
                                        )}
                                    </TableBody>
                                </Table>
                            </CardContent>
                        </Card>
                    </TabsContent>

                    <TabsContent value="ledger" className="m-0 focus-visible:ring-0">
                        <Card className="rounded-[3rem] border-none shadow-2xl p-20 text-center text-muted-foreground italic bg-muted/10 border-2 border-dashed">
                            <Calculator className="h-16 w-16 mx-auto opacity-10 mb-6" />
                            <p className="text-xl font-black tracking-tight uppercase">Registry Selection Required</p>
                            <p className="text-sm">Please select a student from the matrix above to initialize the forensic ledger.</p>
                        </Card>
                    </TabsContent>

                    <TabsContent value="online_payments" className="m-0 focus-visible:ring-0">
                        <OnlinePaymentPortal />
                    </TabsContent>

                    <TabsContent value="master" className="m-0 focus-visible:ring-0">
                        <Card className="rounded-[3rem] border-none shadow-xl bg-white overflow-hidden text-slate-900">
                            <CardHeader className="bg-muted/30 border-b py-8 px-10 flex flex-row items-center justify-between">
                                <div><CardTitle className="text-xl font-black">Fee Logic Repository</CardTitle><CardDescription className="font-medium text-slate-900">Standardized templates for monthly billing logic.</CardDescription></div>
                                <FeeStructureDialog />
                            </CardHeader>
                            <CardContent className="p-0">
                                <Table>
                                    <TableHeader className="bg-muted/50">
                                        <TableRow className="border-none text-slate-900"><TableHead className="pl-10 py-4 text-[10px] font-black uppercase">Category</TableHead><TableHead className="text-[10px] font-black uppercase">Grade Scope</TableHead><TableHead className="text-[10px] font-black uppercase">Admission Mode</TableHead><TableHead className="text-right pr-10 text-[10px] font-black uppercase">Action</TableHead></TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {feeStructures.length > 0 ? feeStructures.map(fs => (
                                            <TableRow key={fs.id} className="border-muted/50 hover:bg-orange-50/20 transition-all text-slate-900">
                                                <TableCell className="pl-10 py-5 font-black text-sm uppercase text-slate-700">{fs.studentCategory}</TableCell>
                                                <TableCell><Badge variant="outline" className="font-black text-[9px] uppercase">{classFees.find(c => c.id === fs.classId)?.name || 'N/A'} - {fs.section}</Badge></TableCell>
                                                <TableCell className="font-bold text-xs">{fs.admissionType}</TableCell>
                                                <TableCell className="text-right pr-10"><Button variant="ghost" size="sm" className="h-8 rounded-xl font-bold uppercase text-[10px]">Edit Template</Button></TableCell>
                                            </TableRow>
                                        )) : <TableRow><TableCell colSpan={4} className="h-64 text-center text-muted-foreground">No fee structures defined.</TableCell></TableRow>}
                                    </TableBody>
                                </Table>
                            </CardContent>
                        </Card>
                    </TabsContent>

                    <TabsContent value="concessions" className="m-0 focus-visible:ring-0">
                        <ManageDiscountsTab />
                    </TabsContent>

                    <TabsContent value="audit" className="m-0 focus-visible:ring-0">
                        <ReportsHub />
                    </TabsContent>
                </div>
            </Tabs>
        </div>
    );
}

