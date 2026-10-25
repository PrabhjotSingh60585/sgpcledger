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
    CalendarClock, 
    Bus, 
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
    AlertCircle,
    Wallet,
    ShieldAlert,
    Receipt,
    Users,
    TicketPercent,
    MapPin,
    BookUser,
    UserCheck,
    Target,
    ShieldCheck,
    QrCode,
    Printer,
    Upload,
    Sparkles,
    ChevronLeft,
    Building2,
    RefreshCw,
    ExternalLink,
    Clock,
    FileUp
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { generateQrDataUrl } from '@/lib/qr-code';
import { 
  FEE_REPORT_DEFINITIONS, 
  FeeReportCategory, 
  FeeReportData, 
  getArchiveReportData, 
  generateLiveDatabaseReport, 
  parseUploadedSpreadsheet,
  exportReportToExcel, 
  exportReportToPdf 
} from '@/lib/fee-reports-dataset';
import Image from 'next/image';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

export function ReportsHub() {
    const { students, studentReceipts, classFees, feeStructures, currentUserProfile } = useData();

    // Active Selection State
    const [selectedReportId, setSelectedReportId] = React.useState<FeeReportCategory>('sgpc-comparative-2025-26');
    const [dataSource, setDataSource] = React.useState<'archive' | 'live' | 'uploaded'>('live');
    
    // Branch & Session Details
    const defaultBranch = currentUserProfile?.branchName || '';
    const [branchName, setBranchName] = React.useState<string>(defaultBranch);
    React.useEffect(() => {
        if (currentUserProfile?.branchName && !branchName) setBranchName(currentUserProfile.branchName);
    }, [currentUserProfile?.branchName, branchName]);
    const [selectedSession, setSelectedSession] = React.useState<string>('2026-2027');
    
    // QR Code State
    const [qrCodeDataUrl, setQrCodeDataUrl] = React.useState<string>('');
    const [isQrModalOpen, setIsQrModalOpen] = React.useState<boolean>(false);
    
    // Uploaded Custom File State
    const [uploadedReportData, setUploadedReportData] = React.useState<FeeReportData | null>(null);
    const [isUploading, setIsUploading] = React.useState<boolean>(false);
    const fileInputRef = React.useRef<HTMLInputElement>(null);

    // Filter Controls
    const [searchQuery, setSearchQuery] = React.useState<string>('');
    const [classFilter, setClassFilter] = React.useState<string>('all');
    const [modeFilter, setModeFilter] = React.useState<string>('all');
    const [statusFilter, setStatusFilter] = React.useState<string>('all');

    // Pagination
    const [currentPage, setCurrentPage] = React.useState<number>(1);
    const [pageSize, setPageSize] = React.useState<number>(25);

    // Generate active report dataset based on dataSource and reportId
    const baseReportData: FeeReportData = React.useMemo(() => {
        if (dataSource === 'live' && !branchName.trim()) {
            return {
                reportId: selectedReportId,
                title: FEE_REPORT_DEFINITIONS.find(item => item.id === selectedReportId)?.title || 'Fee Report',
                branchName: '',
                branchAddress: 'Branch details are not available in the current user profile.',
                session: selectedSession,
                generatedDate: new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
                sourceType: 'live', headers: [], rows: [],
                stats: { totalStudents: 0, totalDemand: 0, totalCollected: 0, totalOutstanding: 0, recoveryRate: 0 },
            };
        }
        if (dataSource === 'uploaded' && uploadedReportData) {
            return uploadedReportData;
        }
        if (dataSource === 'live') {
            return generateLiveDatabaseReport(
                selectedReportId,
                students || [],
                studentReceipts || [],
                classFees || [],
                feeStructures || [],
                branchName,
                selectedSession
            );
        }
        return getArchiveReportData(selectedReportId, branchName, selectedSession);
    }, [selectedReportId, dataSource, uploadedReportData, students, studentReceipts, classFees, feeStructures, branchName, selectedSession]);

    // Live QR Code Generation
    React.useEffect(() => {
        const verifyPayload = `https://sgpc-ledger.web.app/verify?type=FEE_AUDIT&branch=${encodeURIComponent(branchName)}&report=${encodeURIComponent(baseReportData.title)}&demand=${baseReportData.stats.totalDemand}&collected=${baseReportData.stats.totalCollected}&date=${baseReportData.generatedDate}`;
        generateQrDataUrl(verifyPayload, 200).then(url => {
            setQrCodeDataUrl(url);
        });
    }, [branchName, baseReportData]);

    // Apply Client-Side Filters (Search, Class, Mode, Status)
    const filteredRows = React.useMemo(() => {
        let rows = [...baseReportData.rows];

        if (searchQuery.trim()) {
            const q = searchQuery.toLowerCase().trim();
            rows = rows.filter(r => r.some(cell => String(cell || '').toLowerCase().includes(q)));
        }

        if (classFilter !== 'all') {
            const q = classFilter.toLowerCase();
            rows = rows.filter(r => r.some(cell => String(cell || '').toLowerCase().includes(q)));
        }

        if (modeFilter !== 'all') {
            const q = modeFilter.toLowerCase();
            rows = rows.filter(r => r.some(cell => String(cell || '').toLowerCase().includes(q)));
        }

        if (statusFilter !== 'all') {
            const q = statusFilter.toLowerCase();
            rows = rows.filter(r => r.some(cell => String(cell || '').toLowerCase() === q));
        }

        return rows;
    }, [baseReportData.rows, searchQuery, classFilter, modeFilter, statusFilter]);

    // Pagination slice
    const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
    const paginatedRows = React.useMemo(() => {
        const start = (currentPage - 1) * pageSize;
        return filteredRows.slice(start, start + pageSize);
    }, [filteredRows, currentPage, pageSize]);

    // Reset pagination on filter change
    React.useEffect(() => {
        setCurrentPage(1);
    }, [searchQuery, classFilter, modeFilter, statusFilter, selectedReportId, dataSource]);

    // File Upload Handler
    const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;
        setIsUploading(true);
        try {
            const parsed = await parseUploadedSpreadsheet(file, branchName);
            setUploadedReportData(parsed);
            setDataSource('uploaded');
        } catch (err) {
            console.error('File parsing failed:', err);
        } finally {
            setIsUploading(false);
            if (event.target) event.target.value = '';
        }
    };

    // Exports
    const handleDownloadExcel = () => {
        const activeData: FeeReportData = {
            ...baseReportData,
            rows: filteredRows
        };
        exportReportToExcel(activeData, branchName, selectedSession);
    };

    const handleDownloadPdf = async () => {
        const activeData: FeeReportData = {
            ...baseReportData,
            rows: filteredRows
        };
        await exportReportToPdf(activeData, branchName, selectedSession, qrCodeDataUrl);
    };

    const handlePrint = () => {
        window.print();
    };

    // Available unique classes from current dataset
    const availableClasses = React.useMemo(() => {
        const set = new Set<string>();
        (classFees || []).forEach(cf => set.add(cf.name));
        baseReportData.rows.forEach(r => {
            const text = String(r[0] || r[1] || r[5] || '');
            if (text.includes('Grade') || text.includes('LKG') || text.includes('UKG') || text.includes('Nursery')) {
                set.add(text.split('&')[0].split('-')[0].trim());
            }
        });
        return Array.from(set).filter(Boolean);
    }, [classFees, baseReportData.rows]);

    return (
        <div className="reports-hub space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-500 max-w-[1700px] mx-auto text-slate-900 pb-16 motion-reduce:animate-none">
            
            {/* Top Institutional Header Banner with QR Code */}
            <div className="relative overflow-hidden rounded-[2.5rem] bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 text-white p-6 sm:p-8 lg:p-10 shadow-2xl border border-slate-800">
                <div className="absolute top-0 right-0 w-96 h-96 bg-amber-500/10 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />
                <div className="absolute bottom-0 left-1/3 w-80 h-80 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />

                <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                    {/* Left: Titles & Branch Selector */}
                    <div className="space-y-3 max-w-3xl">
                        <div className="flex flex-wrap items-center gap-2 text-xs font-black tracking-widest text-amber-400 uppercase">
                            <span className="flex items-center gap-1.5 bg-amber-500/10 px-3 py-1 rounded-full border border-amber-500/20">
                                <Building2 className="h-3.5 w-3.5" />
                                SGPC Directorate of Education
                            </span>
                            <span className="text-slate-500">•</span>
                            <span className="text-slate-300">Live Fee Intelligence & Reporting</span>
                        </div>

                        <div>
                            <div className="flex items-center gap-3">
                                <Input
                                    value={branchName}
                                    onChange={(e) => setBranchName(e.target.value)}
                                    className="text-2xl sm:text-3xl lg:text-4xl font-black text-white bg-transparent border-none p-0 h-auto focus-visible:ring-0 focus-visible:border-b focus-visible:border-amber-400 placeholder:text-slate-600 rounded-none tracking-tight max-w-2xl"
                                    title="Click to edit school / branch name"
                                    placeholder="Branch name from your profile"
                                />
                            </div>
                            <p className="text-slate-400 text-xs sm:text-sm mt-1.5 flex items-center gap-2">
                                <MapPin className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                                {baseReportData.branchAddress}
                            </p>
                        </div>

                        {/* Quick Stats Pills */}
                        <div className="flex flex-wrap items-center gap-3 pt-2">
                            <Badge className="bg-slate-800/80 text-slate-200 border-slate-700 font-bold px-3 py-1 rounded-xl text-xs gap-1.5">
                                <Calendar className="h-3.5 w-3.5 text-amber-400" />
                                Session: {selectedSession}
                            </Badge>
                            <Badge className="bg-slate-800/80 text-slate-200 border-slate-700 font-bold px-3 py-1 rounded-xl text-xs gap-1.5">
                                <Clock className="h-3.5 w-3.5 text-emerald-400" />
                                Report generated: {baseReportData.generatedDate}
                            </Badge>
                            <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/30 font-bold px-3 py-1 rounded-xl text-xs gap-1.5">
                                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                                Live data source
                            </Badge>
                        </div>
                    </div>

                    {/* Right: QR Code & Fast Action Buttons */}
                    <div className="flex flex-wrap sm:flex-nowrap items-center gap-4 bg-slate-900/80 p-4 rounded-3xl border border-slate-800 shadow-xl backdrop-blur-md">
                        {/* Interactive QR Code Widget */}
                        <Dialog open={isQrModalOpen} onOpenChange={setIsQrModalOpen}>
                            <DialogTrigger asChild>
                                <div className="cursor-pointer group relative flex flex-col items-center bg-white p-2.5 rounded-2xl shadow-lg hover:scale-105 transition-transform shrink-0">
                                    {qrCodeDataUrl ? (
                                        <Image 
                                            src={qrCodeDataUrl} 
                                            alt="Document Verification QR Code" 
                                            width={80} 
                                            height={80} 
                                            className="rounded-lg"
                                            unoptimized
                                        />
                                    ) : (
                                        <div className="w-20 h-20 bg-slate-100 flex items-center justify-center rounded-lg text-slate-400">
                                            <QrCode className="w-10 h-10 animate-pulse" />
                                        </div>
                                    )}
                                    <span className="text-[9px] font-black tracking-tighter text-slate-900 uppercase mt-1 flex items-center gap-1 group-hover:text-amber-600 transition-colors">
                                        <QrCode className="h-2.5 w-2.5" /> Scan Verify
                                    </span>
                                </div>
                            </DialogTrigger>
                            <DialogContent className="rounded-3xl border-slate-800 bg-slate-950 text-white max-w-md p-6">
                                <DialogHeader>
                                    <DialogTitle className="text-xl font-black text-amber-400 flex items-center gap-2">
                                        <QrCode className="h-5 w-5" /> Official Fee Audit Verification Seal
                                    </DialogTitle>
                                    <DialogDescription className="text-slate-400 text-xs">
                                        Scan to review this report’s branch, session and total values. This QR encodes report details; it is not a digital signature.
                                    </DialogDescription>
                                </DialogHeader>
                                <div className="flex flex-col items-center justify-center p-6 bg-white rounded-3xl my-4 text-slate-900">
                                    {qrCodeDataUrl && (
                                        <Image 
                                            src={qrCodeDataUrl} 
                                            alt="Verification QR" 
                                            width={220} 
                                            height={220} 
                                            unoptimized 
                                        />
                                    )}
                                    <div className="mt-3 text-center">
                                        <p className="text-xs font-black uppercase text-slate-900">{branchName}</p>
                                        <p className="text-[10px] font-bold text-slate-500">{baseReportData.title}</p>
                                        <p className="text-[10px] font-bold text-emerald-600 mt-1">Realized: {currencyFormatter.format(baseReportData.stats.totalCollected)} | Recovery: {baseReportData.stats.recoveryRate}%</p>
                                    </div>
                                </div>
                                <div className="space-y-2 text-xs text-slate-300 bg-slate-900/60 p-4 rounded-2xl border border-slate-800">
                                    <div className="flex justify-between">
                                        <span className="text-slate-500">Security Certificate:</span>
                                        <span className="font-mono text-amber-400 text-[11px]">SGPC-AUDIT-ISO-216</span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span className="text-slate-500">Verification Hash:</span>
                                        <span className="font-mono text-emerald-400 text-[11px] truncate max-w-[200px]">Report details encoded</span>
                                    </div>
                                </div>
                            </DialogContent>
                        </Dialog>

                        {/* Action Buttons */}
                        <div className="flex flex-col gap-2 w-full sm:w-auto">
                            <Button 
                                onClick={handleDownloadExcel}
                                className="h-10 px-4 rounded-xl font-black text-xs uppercase tracking-wider bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-950/40 gap-2 active:scale-95 transition-all"
                            >
                                <FileSpreadsheet className="h-4 w-4" /> Download Excel (.xlsx)
                            </Button>

                            <Button 
                                onClick={handleDownloadPdf}
                                className="h-10 px-4 rounded-xl font-black text-xs uppercase tracking-wider bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-lg shadow-amber-950/40 gap-2 active:scale-95 transition-all"
                            >
                                <FileText className="h-4 w-4" /> Download PDF (With QR)
                            </Button>

                            <div className="flex gap-2">
                                <Button 
                                    variant="outline" 
                                    onClick={handlePrint}
                                    className="flex-1 h-9 rounded-xl font-bold text-xs border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700 gap-1.5"
                                >
                                    <Printer className="h-3.5 w-3.5" /> Print
                                </Button>
                                
                                <Button
                                    variant="outline"
                                    onClick={() => fileInputRef.current?.click()}
                                    className="flex-1 h-9 rounded-xl font-bold text-xs border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700 gap-1.5"
                                >
                                    <Upload className="h-3.5 w-3.5" /> Upload XLS
                                </Button>
                                <input 
                                    ref={fileInputRef} 
                                    type="file" 
                                    accept=".xlsx,.xls" 
                                    onChange={handleFileUpload} 
                                    className="hidden" 
                                />
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Data Source Selector & Academic Session Controls */}
            <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
                {/* Data Source Tabs */}
                <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 p-1.5 rounded-2xl overflow-x-auto">
                    <button
                        onClick={() => setDataSource('archive')}
                        className={cn(
                            "px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-2 shrink-0",
                            dataSource === 'archive' 
                                ? "bg-white dark:bg-slate-900 text-amber-600 shadow-sm" 
                                : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                        )}
                    >
                        <Building2 className="h-3.5 w-3.5" /> Official session archives
                    </button>

                    <button
                        onClick={() => setDataSource('live')}
                        className={cn(
                            "px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-2 shrink-0",
                            dataSource === 'live' 
                                ? "bg-white dark:bg-slate-900 text-blue-600 shadow-sm" 
                                : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                        )}
                    >
                        <Sparkles className="h-3.5 w-3.5" /> Live Fee Hub data
                    </button>

                    <button
                        onClick={() => {
                            if (uploadedReportData) setDataSource('uploaded');
                            else fileInputRef.current?.click();
                        }}
                        className={cn(
                            "px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-2 shrink-0",
                            dataSource === 'uploaded' 
                                ? "bg-white dark:bg-slate-900 text-emerald-600 shadow-sm" 
                                : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                        )}
                    >
                        <FileUp className="h-3.5 w-3.5" /> 
                        {uploadedReportData ? `Uploaded: ${uploadedReportData.title.slice(0, 20)}...` : 'Upload Custom File'}
                    </button>
                </div>

                {/* Session Selector */}
                <div className="flex items-center gap-3">
                    <Label className="text-xs font-black uppercase tracking-wider text-slate-500 whitespace-nowrap">Session:</Label>
                    <Select value={selectedSession} onValueChange={setSelectedSession}>
                        <SelectTrigger className="w-36 h-10 rounded-xl font-black text-xs bg-slate-50 dark:bg-slate-800 border-slate-200">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="rounded-xl shadow-2xl">
                            <SelectItem value="2026-2027" className="font-bold">2026 - 2027 (Active)</SelectItem>
                            <SelectItem value="2025-2026" className="font-bold">2025 - 2026 (Audit)</SelectItem>
                            <SelectItem value="2024-2025" className="font-bold">2024 - 2025 (Historical)</SelectItem>
                        </SelectContent>
                    </Select>
                </div>
            </div>

            {/* Financial Performance KPI Highlights Ribbon */}
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-4 reports-kpi-grid">
                <Card className="rounded-3xl border-slate-200/80 bg-transparent border-0 border-l-4 border-blue-500 rounded-none p-4 shadow-none">
                    <div className="flex items-center justify-between text-slate-500 mb-2">
                        <span className="text-[10px] font-black uppercase tracking-wider">Total Enrolled</span>
                        <Users className="h-4 w-4 text-blue-600" />
                    </div>
                    <div className="text-2xl font-black tracking-tight text-slate-900">
                        {baseReportData.stats.totalStudents.toLocaleString('en-IN')}
                    </div>
                    <p className="text-[10px] font-bold text-slate-500 mt-1">Active Roster Size</p>
                </Card>

                <Card className="rounded-3xl border-slate-200/80 bg-transparent border-0 border-l-4 border-amber-500 rounded-none p-4 shadow-none">
                    <div className="flex items-center justify-between text-slate-500 mb-2">
                        <span className="text-[10px] font-black uppercase tracking-wider">Expected Demand</span>
                        <Target className="h-4 w-4 text-amber-600" />
                    </div>
                    <div className="text-2xl font-black tracking-tight text-slate-900">
                        {currencyFormatter.format(baseReportData.stats.totalDemand)}
                    </div>
                    <p className="text-[10px] font-bold text-slate-500 mt-1">Gross Assessment</p>
                </Card>

                <Card className="rounded-3xl border-slate-200/80 bg-transparent border-0 border-l-4 border-emerald-500 rounded-none p-4 shadow-none">
                    <div className="flex items-center justify-between text-slate-500 mb-2">
                        <span className="text-[10px] font-black uppercase tracking-wider">Realized Collection</span>
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    </div>
                    <div className="text-2xl font-black tracking-tight text-emerald-600">
                        {currencyFormatter.format(baseReportData.stats.totalCollected)}
                    </div>
                    <p className="text-[10px] font-bold text-emerald-700 mt-1">Realized into Treasury</p>
                </Card>

                <Card className="rounded-3xl border-slate-200/80 bg-transparent border-0 border-l-4 border-rose-500 rounded-none p-4 shadow-none">
                    <div className="flex items-center justify-between text-slate-500 mb-2">
                        <span className="text-[10px] font-black uppercase tracking-wider">Outstanding Dues</span>
                        <AlertCircle className="h-4 w-4 text-rose-600" />
                    </div>
                    <div className="text-2xl font-black tracking-tight text-rose-600">
                        {currencyFormatter.format(baseReportData.stats.totalOutstanding)}
                    </div>
                    <p className="text-[10px] font-bold text-rose-700 mt-1">Pending Recovery</p>
                </Card>

                <Card className="rounded-3xl border-slate-200/80 bg-transparent border-0 border-l-4 border-violet-500 rounded-none p-4 shadow-none col-span-2 md:col-span-4 lg:col-span-1">
                    <div className="flex items-center justify-between text-slate-500 mb-2">
                        <span className="text-[10px] font-black uppercase tracking-wider">Recovery Rate</span>
                        <BarChart3 className="h-4 w-4 text-purple-600" />
                    </div>
                    <div className="text-2xl font-black tracking-tight text-purple-700">
                        {baseReportData.stats.recoveryRate}%
                    </div>
                    <div className="w-full bg-slate-100 rounded-full h-2 mt-2 overflow-hidden">
                        <div 
                            className="bg-purple-600 h-2 rounded-full transition-all duration-700" 
                            style={{ width: `${Math.min(100, baseReportData.stats.recoveryRate)}%` }}
                        />
                    </div>
                </Card>
            </div>

            {/* Report Catalog Selection Tabs (9 Core ERP Reports) */}
            <div className="space-y-4">
                <div className="flex items-center justify-between">
                    <div>
                        <h3 className="text-lg font-black tracking-tight text-slate-900">Institutional Fee Reports Catalog</h3>
                        <p className="text-xs text-slate-500 font-medium">Reports are calculated from the selected source. Live reports use records currently available in Fee Hub.</p>
                    </div>
                    <Badge variant="outline" className="font-mono text-[10px] text-slate-500 border-slate-300">
                        {FEE_REPORT_DEFINITIONS.length} Report formats
                    </Badge>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-11 gap-2.5">
                    {FEE_REPORT_DEFINITIONS.map((def) => {
                        const isSelected = selectedReportId === def.id && dataSource !== 'uploaded';
                        const isOfficialSgpc = def.id.startsWith('sgpc-');

                        return (
                            <button
                                key={def.id}
                                onClick={() => {
                                    setSelectedReportId(def.id);
                                    if (def.id === 'sgpc-comparative-2025-26') {
                                        setSelectedSession('2025-2026');
                                    } else if (def.id === 'sgpc-session-2024-25') {
                                        setSelectedSession('2024-2025');
                                    }
                                    if (dataSource === 'uploaded') setDataSource('archive');
                                }}
                                className={cn(
                                    "report-format-item p-3 rounded-xl border text-left transition-all duration-300 flex flex-col justify-between h-28 relative overflow-hidden group hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 motion-reduce:transform-none",
                                    isSelected 
                                        ? "bg-slate-900 text-white border-slate-900 shadow-lg scale-[1.03] ring-2 ring-amber-400/50" 
                                        : isOfficialSgpc
                                        ? "bg-gradient-to-br from-emerald-50/70 to-white dark:bg-slate-900 border-emerald-300 dark:border-emerald-800 text-slate-800 hover:border-emerald-500 hover:shadow-sm"
                                        : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-800 hover:border-amber-400 hover:shadow-xs"
                                )}
                            >
                                <div>
                                    <span className={cn(
                                        "text-[8.5px] font-black uppercase tracking-wider block mb-1 truncate",
                                        isSelected 
                                            ? "text-amber-400" 
                                            : isOfficialSgpc
                                            ? "text-emerald-700 font-extrabold"
                                            : "text-slate-400"
                                    )}>
                                        {def.badge}
                                    </span>
                                    <h4 className={cn(
                                        "text-xs font-black leading-snug line-clamp-2",
                                        isSelected ? "text-white" : isOfficialSgpc ? "text-emerald-950 dark:text-emerald-300 group-hover:text-emerald-600" : "text-slate-900 group-hover:text-amber-600"
                                    )}>
                                        {def.shortTitle}
                                    </h4>
                                </div>
                                <span className={cn(
                                    "text-[8.5px] font-mono truncate block opacity-75",
                                    isSelected ? "text-slate-300" : isOfficialSgpc ? "text-emerald-700/80 font-bold" : "text-slate-500"
                                )}>
                                    {def.sourceFile}
                                </span>
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* Interactive Data Table Card */}
            <Card className="rounded-[2.5rem] border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl overflow-hidden">
                <CardHeader className="p-6 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div>
                        <div className="flex items-center gap-2">
                            <Badge className="bg-amber-100 text-amber-800 font-black text-[9px] uppercase px-2 py-0.5 border-none">
                                {baseReportData.sourceType.toUpperCase()} DATASET
                            </Badge>
                            <span className="text-xs text-slate-400 font-mono">Total {filteredRows.length} records</span>
                        </div>
                        <CardTitle className="text-xl font-black text-slate-900 mt-1">{baseReportData.title}</CardTitle>
                        <CardDescription className="text-xs text-slate-500">{baseReportData.branchName} • Session {selectedSession}</CardDescription>
                    </div>

                    {/* Filter Controls Bar */}
                    <div className="flex flex-wrap items-center gap-2.5">
                        {/* Search Input */}
                        <div className="relative w-48 sm:w-60">
                            <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                            <Input
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="Search records..."
                                className="h-9 pl-9 pr-3 rounded-xl text-xs bg-white dark:bg-slate-800 border-slate-200"
                            />
                        </div>

                        {/* Class Filter */}
                        {availableClasses.length > 0 && (
                            <Select value={classFilter} onValueChange={setClassFilter}>
                                <SelectTrigger className="w-32 h-9 rounded-xl text-xs font-bold bg-white dark:bg-slate-800 border-slate-200">
                                    <SelectValue placeholder="All Classes" />
                                </SelectTrigger>
                                <SelectContent className="rounded-xl shadow-xl">
                                    <SelectItem value="all" className="font-bold">All Classes</SelectItem>
                                    {availableClasses.map(cls => (
                                        <SelectItem key={cls} value={cls}>{cls}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        )}

                        {/* Payment Mode Filter */}
                        <Select value={modeFilter} onValueChange={setModeFilter}>
                            <SelectTrigger className="w-28 h-9 rounded-xl text-xs font-bold bg-white dark:bg-slate-800 border-slate-200">
                                <SelectValue placeholder="All Modes" />
                            </SelectTrigger>
                            <SelectContent className="rounded-xl shadow-xl">
                                <SelectItem value="all" className="font-bold">All Modes</SelectItem>
                                <SelectItem value="Cash" className="font-bold">Cash</SelectItem>
                                <SelectItem value="UPI" className="font-bold">UPI / Online</SelectItem>
                                <SelectItem value="Cheque" className="font-bold">Cheque</SelectItem>
                                <SelectItem value="NEFT" className="font-bold">NEFT / Bank</SelectItem>
                            </SelectContent>
                        </Select>

                        {/* Reset Filters */}
                        {(searchQuery || classFilter !== 'all' || modeFilter !== 'all') && (
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                    setSearchQuery('');
                                    setClassFilter('all');
                                    setModeFilter('all');
                                    setStatusFilter('all');
                                }}
                                className="h-9 w-9 p-0 rounded-xl hover:bg-slate-100"
                                title="Reset filters"
                            >
                                <RotateCcw className="h-3.5 w-3.5 text-slate-500" />
                            </Button>
                        )}
                    </div>
                </CardHeader>

                {/* Table Content */}
                <CardContent className="p-0 overflow-x-auto">
                    <Table>
                        <TableHeader className="bg-slate-100/80 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700">
                            <TableRow className="border-none">
                                {baseReportData.headers.map((head, idx) => (
                                    <TableHead key={idx} className="text-[10px] font-black uppercase tracking-wider text-slate-600 dark:text-slate-300 py-3.5 whitespace-nowrap">
                                        {head}
                                    </TableHead>
                                ))}
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {paginatedRows.length > 0 ? (
                                paginatedRows.map((row, rIdx) => (
                                    <TableRow key={rIdx} className="hover:bg-amber-50/30 dark:hover:bg-slate-800/50 border-b border-slate-100 dark:border-slate-800 transition-colors">
                                        {row.map((cell, cIdx) => {
                                            const cellStr = String(cell ?? '').trim();
                                            const isNum = typeof cell === 'number' || (/^\d+(\.\d+)?$/.test(cellStr) && cellStr.length > 2 && Number(cellStr) > 50);
                                            const isStatus = ['PAID', 'UNPAID', 'PARTIAL', 'CLEARED', 'PENDING', 'REVERSED'].includes(cellStr.toUpperCase());

                                            return (
                                                <TableCell key={cIdx} className="text-xs font-medium py-3.5 whitespace-nowrap">
                                                    {isStatus ? (
                                                        <Badge className={cn(
                                                            "font-black text-[9px] uppercase px-2 py-0.5 border-none",
                                                            cellStr.toUpperCase() === 'PAID' || cellStr.toUpperCase() === 'CLEARED'
                                                                ? "bg-emerald-100 text-emerald-800"
                                                                : cellStr.toUpperCase() === 'PARTIAL'
                                                                ? "bg-amber-100 text-amber-800"
                                                                : "bg-rose-100 text-rose-800"
                                                        )}>
                                                            {cellStr}
                                                        </Badge>
                                                    ) : isNum ? (
                                                        <span className="font-mono font-bold text-slate-900 dark:text-white">
                                                            {Number(cell).toLocaleString('en-IN')}
                                                        </span>
                                                    ) : (
                                                        <span>{cellStr || '—'}</span>
                                                    )}
                                                </TableCell>
                                            );
                                        })}
                                    </TableRow>
                                ))
                            ) : (
                                <TableRow>
                                    <TableCell colSpan={baseReportData.headers.length || 6} className="h-64 text-center text-slate-400 font-medium italic">
                                        No matching records found. Try adjusting the search query or class filter.
                                    </TableCell>
                                </TableRow>
                            )}
                        </TableBody>

                        {/* Summary Footer */}
                        {filteredRows.length > 0 && (
                            <TableFooter className="bg-slate-900 text-white font-black text-xs">
                                <TableRow className="border-none hover:bg-slate-900">
                                    <TableCell className="py-4 uppercase tracking-wider text-amber-400">Total Filtered Realization</TableCell>
                                    <TableCell colSpan={Math.max(1, baseReportData.headers.length - 1)} className="text-right py-4 text-white">
                                        Total Records: {filteredRows.length} | Realized Sum: {currencyFormatter.format(baseReportData.stats.totalCollected)}
                                    </TableCell>
                                </TableRow>
                            </TableFooter>
                        )}
                    </Table>
                </CardContent>

                {/* Pagination Controls */}
                <CardFooter className="p-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 bg-slate-50/30">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                        <span>Showing</span>
                        <Select value={String(pageSize)} onValueChange={(val) => setPageSize(Number(val))}>
                            <SelectTrigger className="w-16 h-8 text-xs font-bold rounded-lg bg-white border-slate-200">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent className="rounded-xl shadow-lg">
                                <SelectItem value="15">15</SelectItem>
                                <SelectItem value="25">25</SelectItem>
                                <SelectItem value="50">50</SelectItem>
                                <SelectItem value="100">100</SelectItem>
                            </SelectContent>
                        </Select>
                        <span>of {filteredRows.length} rows (Page {currentPage} of {totalPages})</span>
                    </div>

                    <div className="flex items-center gap-1.5">
                        <Button
                            variant="outline"
                            size="sm"
                            disabled={currentPage <= 1}
                            onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                            className="h-8 w-8 p-0 rounded-lg text-slate-600"
                        >
                            <ChevronLeft className="h-4 w-4" />
                        </Button>

                        {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                            const pNum = i + 1;
                            return (
                                <Button
                                    key={pNum}
                                    variant={currentPage === pNum ? 'default' : 'outline'}
                                    size="sm"
                                    onClick={() => setCurrentPage(pNum)}
                                    className={cn(
                                        "h-8 w-8 p-0 rounded-lg text-xs font-black",
                                        currentPage === pNum ? "bg-slate-900 text-white" : "text-slate-600"
                                    )}
                                >
                                    {pNum}
                                </Button>
                            );
                        })}

                        <Button
                            variant="outline"
                            size="sm"
                            disabled={currentPage >= totalPages}
                            onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                            className="h-8 w-8 p-0 rounded-lg text-slate-600"
                        >
                            <ChevronRight className="h-4 w-4" />
                        </Button>
                    </div>
                </CardFooter>
            </Card>

            {/* Institutional Sign-off Block for Print & Verification */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-4 text-center">
                <div className="p-4 rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 bg-white/50">
                    <div className="h-10 border-b border-slate-300 dark:border-slate-700 mx-8 mb-2" />
                    <p className="text-xs font-black text-slate-900">Bursar / Fee Counter Cashier</p>
                    <p className="text-[10px] text-slate-500">Prepared & Reconciled</p>
                </div>
                <div className="p-4 rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 bg-white/50">
                    <div className="h-10 border-b border-slate-300 dark:border-slate-700 mx-8 mb-2" />
                    <p className="text-xs font-black text-slate-900">Office Superintendent</p>
                    <p className="text-[10px] text-slate-500">Audit & Arrears Verified</p>
                </div>
                <div className="p-4 rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 bg-white/50">
                    <div className="h-10 border-b border-slate-300 dark:border-slate-700 mx-8 mb-2" />
                    <p className="text-xs font-black text-slate-900">Principal / Director</p>
                    <p className="text-[10px] text-slate-500">Executive Seal & Approval</p>
                </div>
            </div>

        </div>
    );
}