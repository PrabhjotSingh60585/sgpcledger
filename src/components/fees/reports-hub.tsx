'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
import { useFinancialYear, getSupportedFinancialYears } from '@/context/financial-year-context';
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
    BookUser,
    UserCheck,
    Target,
    QrCode,
    Printer,
    Upload,
    Sparkles,
    ChevronLeft,
    RefreshCw,
    ExternalLink,
    Clock,
    FileUp,
    SlidersHorizontal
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
  generateLiveDatabaseReport, 
  parseUploadedSpreadsheet,
  exportReportToExcel, 
  exportReportToPdf 
} from '@/lib/fee-reports-dataset';
import Image from 'next/image';
import { computeFeeColumnTotals, deriveFeeReportStats } from '@/lib/fee-report-totals';
import { resolveAuthenticatedBranchName } from '@/lib/reporting/report-formatters';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

export function ReportsHub({ onOpenStudent }: { onOpenStudent?: (studentId: string) => void } = {}) {
    const { toast } = useToast();
    const { students, studentReceipts, classFees, feeStructures, feeDiscounts, currentUserProfile, currentBranchId, branches } = useData();
    const { selectedFinancialYear, setSelectedFinancialYear } = useFinancialYear();

    // Active Selection State
    const [selectedReportId, setSelectedReportId] = React.useState<FeeReportCategory>('classwise-summary');
    const [dataSource, setDataSource] = React.useState<'archive' | 'live' | 'uploaded'>('live');
    
    // Branch & Session Details (Sync automatically with global selectedFinancialYear)
    // The name printed on exports is the signed-in user's own branch, resolved from the
    // profile and the branch registry so a raw branch ID or an empty line is never printed.
    const defaultBranch = React.useMemo(
        () => resolveAuthenticatedBranchName(
            currentUserProfile,
            branches as any[] | undefined,
            currentBranchId || currentUserProfile?.branchId || null
        ).name,
        [currentUserProfile, branches, currentBranchId]
    );
    const [branchName, setBranchName] = React.useState<string>(defaultBranch);
    const branchEditedRef = React.useRef(false);
    React.useEffect(() => {
        // Keep following the profile until the user deliberately overrides the name.
        if (!branchEditedRef.current && defaultBranch && defaultBranch !== branchName) {
            setBranchName(defaultBranch);
        }
    }, [defaultBranch, branchName]);

    // Format selectedFinancialYear (e.g., '2026-2027') for fee reporting
    const effectiveSession = React.useMemo(() => {
        if (!selectedFinancialYear || selectedFinancialYear === 'ALL') return 'ALL';
        const match = /^(\d{4})-(\d{4})$/.exec(selectedFinancialYear);
        if (match) return `${match[1]}-${match[2]}`;
        const shortMatch = /^(\d{4})-(\d{2})$/.exec(selectedFinancialYear);
        if (shortMatch) return `${shortMatch[1]}-20${shortMatch[2]}`;
        return selectedFinancialYear;
    }, [selectedFinancialYear]);

    const [selectedSession, setSelectedSession] = React.useState<string>(effectiveSession);
    React.useEffect(() => {
        if (effectiveSession) setSelectedSession(effectiveSession);
    }, [effectiveSession]);
    
    // QR Code State
    const [qrCodeDataUrl, setQrCodeDataUrl] = React.useState<string>('');
    const [isQrModalOpen, setIsQrModalOpen] = React.useState<boolean>(false);
    const [downloadingPdfReportId, setDownloadingPdfReportId] = React.useState<FeeReportCategory | null>(null);
    const [downloadingExcelReportId, setDownloadingExcelReportId] = React.useState<FeeReportCategory | null>(null);
    
    // Uploaded Custom File State
    const [uploadedReportData, setUploadedReportData] = React.useState<FeeReportData | null>(null);
    const [isUploading, setIsUploading] = React.useState<boolean>(false);
    const fileInputRef = React.useRef<HTMLInputElement>(null);

    // Filter Controls
    const [searchQuery, setSearchQuery] = React.useState<string>('');
    const [classFilter, setClassFilter] = React.useState<string>('all');
    const [sectionFilter, setSectionFilter] = React.useState<string>('all');
    const [startDate, setStartDate] = React.useState<string>('');
    const [endDate, setEndDate] = React.useState<string>('');
    const [monthFilter, setMonthFilter] = React.useState<string>('all');
    const [yearFilter, setYearFilter] = React.useState<string>('all');
    const [modeFilter, setModeFilter] = React.useState<string>('all');
    const [statusFilter, setStatusFilter] = React.useState<string>('all');
    const [feeHeadFilter, setFeeHeadFilter] = React.useState<string>('all');
    const [minAmount, setMinAmount] = React.useState<string>('');
    const [maxAmount, setMaxAmount] = React.useState<string>('');
    // Column-wise granular filter state
    const [selectedColumnFilter, setSelectedColumnFilter] = React.useState<string>('all');
    const [columnSearchQuery, setColumnSearchQuery] = React.useState<string>('');
    const [routeFilter, setRouteFilter] = React.useState<string>('all');
    const [concessionFilter, setConcessionFilter] = React.useState<string>('all');
    const [pdfSettings, setPdfSettings] = React.useState<{
        paperSize: 'A4' | 'A3' | 'A5' | 'Letter' | 'Legal';
        orientation: 'auto' | 'portrait' | 'landscape';
        fontSize: number; marginLeft: number; marginRight: number;
        showHeader: boolean; showFooter: boolean; zebraStriping: boolean; headerBgColor: string;
    }>(() => {
        const defaults = { paperSize: 'A4', orientation: 'auto', fontSize: 8, marginLeft: 40, marginRight: 40, showHeader: true, showFooter: true, zebraStriping: true, headerBgColor: '#0f172a' };
        if (typeof window === 'undefined') return defaults;
        try { return { ...defaults, ...JSON.parse(localStorage.getItem('fee-report-pdf-settings') || '{}') }; } catch { return defaults; }
    });
    const [pdfSettingsOpen, setPdfSettingsOpen] = React.useState(false);
    React.useEffect(() => { localStorage.setItem('fee-report-pdf-settings', JSON.stringify(pdfSettings)); }, [pdfSettings]);

    // Pagination
    const [currentPage, setCurrentPage] = React.useState<number>(1);
    const [pageSize, setPageSize] = React.useState<number>(25);

    // Generate active report dataset based on dataSource and reportId
    const baseReportData: FeeReportData = React.useMemo(() => {
        // Branch display metadata must not block live records from the Fee Hub.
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
                selectedSession,
                feeDiscounts || []
            );
        }
        return generateLiveDatabaseReport(selectedReportId, students || [], studentReceipts || [], classFees || [], feeStructures || [], branchName, selectedSession, feeDiscounts || []);
    }, [selectedReportId, dataSource, uploadedReportData, students, studentReceipts, classFees, feeStructures, branchName, selectedSession]);

    // Live QR Code Generation
    React.useEffect(() => {
        const verifyPayload = `https://sgpc-ledger.web.app/verify?type=FEE_AUDIT&branch=${encodeURIComponent(branchName)}&report=${encodeURIComponent(baseReportData.title)}&demand=${baseReportData.stats.totalDemand}&collected=${baseReportData.stats.totalCollected}&date=${baseReportData.generatedDate}`;
        generateQrDataUrl(verifyPayload, 200).then(url => {
            setQrCodeDataUrl(url);
        });
    }, [branchName, baseReportData]);

    // Helper: extract and parse date from row
    const parseRowDate = React.useCallback((row: (string | number)[]): Date | null => {
        for (const cell of row) {
            if (typeof cell === 'string') {
                const s = cell.trim();
                // Match DD/MM/YYYY or DD-MM-YYYY
                const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
                if (dmy) {
                    const d = new Date(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1]));
                    if (!isNaN(d.getTime())) return d;
                }
                // Match YYYY-MM-DD
                const ymd = s.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/);
                if (ymd) {
                    const d = new Date(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3]));
                    if (!isNaN(d.getTime())) return d;
                }
            }
        }
        return null;
    }, []);

    // Apply Client-Side Filters (Search, Class, Section, Date Range, Month, Year, Mode, Status)
    const filteredRows = React.useMemo(() => {
        let rows = [...baseReportData.rows];

        // 1. Text Search Filter (Matches across all cells)
        if (searchQuery.trim()) {
            const q = searchQuery.toLowerCase().trim();
            rows = rows.filter(r => r.some(cell => String(cell || '').toLowerCase().includes(q)));
        }

        // 2. Class Filter
        if (classFilter !== 'all') {
            const q = classFilter.toLowerCase();
            rows = rows.filter(r => r.some(cell => String(cell || '').toLowerCase().includes(q)));
        }

        // 3. Section Filter
        if (sectionFilter !== 'all') {
            const sec = sectionFilter.toLowerCase().trim();
            rows = rows.filter(r => {
                return r.some(cell => {
                    const c = String(cell || '').toLowerCase().trim();
                    if (c === sec) return true;
                    // matches "Class 10 A" or "10th - A" or "10-A"
                    if (c.includes(` ${sec}`) || c.includes(`-${sec}`) || c.endsWith(sec)) return true;
                    return false;
                });
            });
        }

        // 4. Date Range Filters (From Start Date to End Date)
        if (startDate || endDate) {
            const startTimestamp = startDate ? new Date(startDate).setHours(0, 0, 0, 0) : null;
            const endTimestamp = endDate ? new Date(endDate).setHours(23, 59, 59, 999) : null;

            rows = rows.filter(r => {
                const rowDate = parseRowDate(r);
                if (!rowDate) return true; // keep aggregate summary rows if no individual date
                const t = rowDate.getTime();
                if (startTimestamp && t < startTimestamp) return false;
                if (endTimestamp && t > endTimestamp) return false;
                return true;
            });
        }

        // 5. Month Filter (e.g. April, May, ..., March)
        if (monthFilter !== 'all') {
            const monthLower = monthFilter.toLowerCase();
            const monthNames = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
            const targetMonthIdx = monthNames.indexOf(monthLower);

            rows = rows.filter(r => {
                const rowDate = parseRowDate(r);
                if (rowDate && targetMonthIdx !== -1) {
                    if (rowDate.getMonth() === targetMonthIdx) return true;
                }
                // Check if any cell explicitly text-matches the month name
                return r.some(cell => String(cell || '').toLowerCase().includes(monthLower));
            });
        }

        // 6. Academic Year / Year Filter
        if (yearFilter !== 'all') {
            rows = rows.filter(r => {
                const rowDate = parseRowDate(r);
                if (rowDate && String(rowDate.getFullYear()) === yearFilter) return true;
                return r.some(cell => String(cell || '').includes(yearFilter));
            });
        }

        // 7. Payment Mode Filter
        if (modeFilter !== 'all') {
            const q = modeFilter.toLowerCase();
            rows = rows.filter(r => r.some(cell => String(cell || '').toLowerCase().includes(q)));
        }

        // 8. Payment Status Filter
        if (statusFilter !== 'all') {
            const q = statusFilter.toLowerCase();
            rows = rows.filter(r => r.some(cell => String(cell || '').toLowerCase() === q));
        }

        if (feeHeadFilter !== 'all') {
            const headColumn = baseReportData.headers.findIndex((header) => /fee.?head|particular|component|category/i.test(header));
            if (headColumn >= 0) rows = rows.filter((row) => String(row[headColumn] || '').toLowerCase() === feeHeadFilter.toLowerCase());
        }

        // 9. Bus Route Filter
        if (routeFilter !== 'all') {
            const q = routeFilter.toLowerCase();
            const routeCol = baseReportData.headers.findIndex(h => /route|bus|van/i.test(h));
            if (routeCol >= 0) {
                rows = rows.filter(r => String(r[routeCol] || '').toLowerCase().includes(q));
            } else {
                rows = rows.filter(r => r.some(cell => String(cell || '').toLowerCase().includes(q)));
            }
        }

        // 10. Concession / Policy Discount Filter
        if (concessionFilter !== 'all') {
            const q = concessionFilter.toLowerCase();
            const concCol = baseReportData.headers.findIndex(h => /concession|discount|policy/i.test(h));
            if (concCol >= 0) {
                rows = rows.filter(r => String(r[concCol] || '').toLowerCase().includes(q));
            } else {
                rows = rows.filter(r => r.some(cell => String(cell || '').toLowerCase().includes(q)));
            }
        }

        // 11. Column-Wise Filter (Specific Column + Value/Search)
        if (selectedColumnFilter !== 'all' && columnSearchQuery.trim()) {
            const colIdx = Number(selectedColumnFilter);
            if (!Number.isNaN(colIdx) && colIdx >= 0 && colIdx < baseReportData.headers.length) {
                const targetVal = columnSearchQuery.toLowerCase().trim();
                rows = rows.filter(r => String(r[colIdx] ?? '').toLowerCase().includes(targetVal));
            }
        }

        const amountColumn = baseReportData.headers.findIndex((header) => /amount|collected|paid|demand|due|balance/i.test(header));
        if (amountColumn >= 0 && (minAmount || maxAmount)) rows = rows.filter((row) => {
            const amount = Number(String(row[amountColumn] ?? '').replace(/[^0-9.-]/g, ''));
            return Number.isFinite(amount) && (!minAmount || amount >= Number(minAmount)) && (!maxAmount || amount <= Number(maxAmount));
        });
        return rows;
    }, [baseReportData.rows, baseReportData.headers, searchQuery, classFilter, sectionFilter, startDate, endDate, monthFilter, yearFilter, modeFilter, statusFilter, feeHeadFilter, routeFilter, concessionFilter, selectedColumnFilter, columnSearchQuery, minAmount, maxAmount, parseRowDate]);

    // Totals are derived from the rows on screen, so the footer and the KPI
    // ribbon always agree with the filtered table.
    const filteredTotals = React.useMemo(
        () => computeFeeColumnTotals(baseReportData.headers, filteredRows),
        [baseReportData.headers, filteredRows]
    );

    const effectiveStats = React.useMemo(() => {
        const hasActiveFilters = Boolean(searchQuery || classFilter !== 'all' || sectionFilter !== 'all' || startDate || endDate || monthFilter !== 'all' || yearFilter !== 'all' || modeFilter !== 'all' || statusFilter !== 'all' || feeHeadFilter !== 'all' || routeFilter !== 'all' || concessionFilter !== 'all' || (selectedColumnFilter !== 'all' && columnSearchQuery.trim()) || minAmount || maxAmount);
        if (!hasActiveFilters) return baseReportData.stats;

        const derived = deriveFeeReportStats(baseReportData.headers, filteredTotals);
        const largestMoneyColumn = filteredTotals.columnTotals.reduce((max, value) => Math.max(max, value), 0);
        const totalDemand = derived.totalDemand ?? largestMoneyColumn;
        const totalCollected = derived.totalCollected ?? largestMoneyColumn;
        const totalOutstanding = derived.totalOutstanding ?? 0;
        const recoveryRate = totalDemand > 0 ? Math.round(Math.min(100, (totalCollected / totalDemand) * 100)) : 0;

        return {
            totalStudents: filteredRows.length,
            totalDemand,
            totalCollected,
            totalOutstanding,
            recoveryRate,
        };
    }, [filteredRows, filteredTotals, baseReportData.headers, baseReportData.stats, searchQuery, classFilter, sectionFilter, startDate, endDate, monthFilter, yearFilter, modeFilter, statusFilter, feeHeadFilter, routeFilter, concessionFilter, selectedColumnFilter, columnSearchQuery, minAmount, maxAmount]);

    // Active Filters Count for UI Badge
    const activeFiltersCount = React.useMemo(() => {
        let count = 0;
        if (searchQuery.trim()) count++;
        if (classFilter !== 'all') count++;
        if (sectionFilter !== 'all') count++;
        if (startDate) count++;
        if (endDate) count++;
        if (monthFilter !== 'all') count++;
        if (yearFilter !== 'all') count++;
        if (modeFilter !== 'all') count++;
        if (statusFilter !== 'all') count++;
        if (feeHeadFilter !== 'all') count++;
        if (routeFilter !== 'all') count++;
        if (concessionFilter !== 'all') count++;
        if (selectedColumnFilter !== 'all' && columnSearchQuery.trim()) count++;
        if (minAmount) count++;
        if (maxAmount) count++;
        return count;
    }, [searchQuery, classFilter, sectionFilter, startDate, endDate, monthFilter, yearFilter, modeFilter, statusFilter, feeHeadFilter, routeFilter, concessionFilter, selectedColumnFilter, columnSearchQuery, minAmount, maxAmount]);

    // Quick Date Presets Helper
    const applyDatePreset = (preset: 'today' | 'this_month' | 'this_year' | 'clear') => {
        const now = new Date();
        if (preset === 'clear') {
            setStartDate('');
            setEndDate('');
            return;
        }
        if (preset === 'today') {
            const todayStr = now.toISOString().split('T')[0];
            setStartDate(todayStr);
            setEndDate(todayStr);
            return;
        }
        if (preset === 'this_month') {
            const y = now.getFullYear();
            const m = String(now.getMonth() + 1).padStart(2, '0');
            const lastDay = new Date(y, now.getMonth() + 1, 0).getDate();
            setStartDate(`${y}-${m}-01`);
            setEndDate(`${y}-${m}-${lastDay}`);
            return;
        }
        if (preset === 'this_year') {
            const y = now.getFullYear();
            setStartDate(`${y}-01-01`);
            setEndDate(`${y}-12-31`);
            return;
        }
    };

    // Pagination slice
    const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
    const paginatedRows = React.useMemo(() => {
        const start = (currentPage - 1) * pageSize;
        return filteredRows.slice(start, start + pageSize);
    }, [filteredRows, currentPage, pageSize]);

    // Reset pagination on filter change
    React.useEffect(() => {
        setCurrentPage(1);
    }, [searchQuery, classFilter, sectionFilter, startDate, endDate, monthFilter, yearFilter, modeFilter, statusFilter, feeHeadFilter, routeFilter, concessionFilter, selectedColumnFilter, columnSearchQuery, minAmount, maxAmount, selectedReportId, dataSource]);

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
            rows: filteredRows,
            stats: effectiveStats,
        };
        exportReportToExcel(activeData, branchName, selectedSession);
    };

    const handleDownloadPdf = async () => {
        const activeData: FeeReportData = {
            ...baseReportData,
            rows: filteredRows,
            stats: effectiveStats,
        };
        await exportReportToPdf(activeData, branchName, selectedSession, undefined, currentBranchId || currentUserProfile?.branchId || 'global', pdfSettings);
    };

    const handleQuickPdfDownload = async (reportId: FeeReportCategory) => {
        setDownloadingPdfReportId(reportId);
        try {
            const reportSession = selectedSession;
            const reportData = generateLiveDatabaseReport(
                reportId,
                students || [],
                studentReceipts || [],
                classFees || [],
                feeStructures || [],
                branchName,
                reportSession,
                feeDiscounts || []
            );
            await exportReportToPdf(
                reportData,
                branchName,
                reportSession,
                undefined,
                currentBranchId || currentUserProfile?.branchId || 'global',
                pdfSettings
            );
        } catch (error) {
            console.error('Fee report PDF download failed:', error);
        } finally {
            setDownloadingPdfReportId(null);
        }
    };

    const handleQuickExcelDownload = async (reportId: FeeReportCategory) => {
        setDownloadingExcelReportId(reportId);
        try {
            const reportSession = selectedSession;
            const reportData = generateLiveDatabaseReport(
                reportId,
                students || [],
                studentReceipts || [],
                classFees || [],
                feeStructures || [],
                branchName,
                reportSession,
                feeDiscounts || []
            );
            exportReportToExcel(reportData, branchName, reportSession);
            toast({
                title: 'Excel Export Ready',
                description: `Exported ${reportData.title} to Excel (.xlsx) format.`,
            });
        } catch (error: any) {
            console.error('Fee report Excel download failed:', error);
            toast({
                variant: 'destructive',
                title: 'Excel Export Failed',
                description: error?.message || 'Could not export fee report to Excel.',
            });
        } finally {
            setDownloadingExcelReportId(null);
        }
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

    // Available unique sections from current dataset and students
    const availableFeeHeads = React.useMemo(() => {
        const index = baseReportData.headers.findIndex((header) => /fee.?head|particular|component|category/i.test(header));
        if (index < 0) return [] as string[];
        return Array.from(new Set(baseReportData.rows.map((row) => String(row[index] || '').trim()).filter(Boolean))).sort();
    }, [baseReportData.headers, baseReportData.rows]);

    const availableSections = React.useMemo(() => {
        const set = new Set<string>();
        (students || []).forEach(s => {
            if (s.section?.trim()) set.add(s.section.trim());
        });
        (classFees || []).forEach(cf => {
            if (cf.section?.trim()) set.add(cf.section.trim());
        });
        baseReportData.rows.forEach(r => {
            const secCell = String(r[1] || '').trim();
            if (secCell && secCell.length <= 4 && secCell !== '—' && secCell !== '-') {
                set.add(secCell);
            }
        });
        return Array.from(set).sort();
    }, [students, classFees, baseReportData.rows]);

    // Available Bus Routes
    const availableRoutes = React.useMemo(() => {
        const set = new Set<string>();
        (students || []).forEach(s => {
            const r = (s as any).busRoute || (s as any).transportRouteName;
            if (r && typeof r === 'string' && r.trim()) set.add(r.trim());
        });
        const routeIdx = baseReportData.headers.findIndex(h => /route|bus|van/i.test(h));
        if (routeIdx >= 0) {
            baseReportData.rows.forEach(r => {
                const val = String(r[routeIdx] || '').trim();
                if (val && val !== '—' && val !== '-' && val.length < 30) set.add(val);
            });
        }
        return Array.from(set).sort();
    }, [students, baseReportData.headers, baseReportData.rows]);

    // Available Policy Concessions
    const availableConcessions = React.useMemo(() => {
        const set = new Set<string>();
        (students || []).forEach(s => {
            if (s.discountName?.trim()) set.add(s.discountName.trim());
        });
        (feeDiscounts || []).forEach(fd => {
            if (fd.name?.trim()) set.add(fd.name.trim());
        });
        const concIdx = baseReportData.headers.findIndex(h => /concession|discount|policy/i.test(h));
        if (concIdx >= 0) {
            baseReportData.rows.forEach(r => {
                const val = String(r[concIdx] || '').trim();
                if (val && val !== '—' && val !== '-' && val.length < 40 && !val.match(/^\d+$/)) set.add(val);
            });
        }
        return Array.from(set).sort();
    }, [students, feeDiscounts, baseReportData.headers, baseReportData.rows]);

    return (
        <div className="reports-hub space-y-6 animate-in fade-in duration-500 max-w-[1700px] mx-auto text-slate-900 pb-16 motion-reduce:animate-none">
            
            {/* Report export & PDF formatting — kept alongside the reports */}
            <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:flex-row lg:items-center lg:justify-between dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
                        <SlidersHorizontal className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                        <p className="text-sm font-black text-slate-900 dark:text-white">Report export &amp; PDF formatting</p>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-medium text-slate-500">
                            <Input
                                value={branchName}
                                onChange={(e) => {
                                    branchEditedRef.current = true;
                                    setBranchName(e.target.value);
                                }}
                                className="h-7 w-auto max-w-[240px] rounded-none border-none bg-transparent p-0 text-[11px] font-black uppercase tracking-wide text-slate-700 shadow-none focus-visible:ring-0 focus-visible:border-b focus-visible:border-amber-400 dark:text-slate-200"
                                title="Branch name comes from your profile — click to override it for this export"
                                placeholder="Branch name"
                            />
                            <span>• Session {selectedSession}</span>
                            <span>• Generated {baseReportData.generatedDate}</span>
                        </div>
                    </div>
                </div>

                <div className="flex flex-col gap-3 lg:items-end">
                    {/* QR verification seal + export actions */}
                    <div className="flex flex-wrap items-center gap-3">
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
                            <Dialog open={pdfSettingsOpen} onOpenChange={setPdfSettingsOpen}>
                                <DialogTrigger asChild><Button variant="outline" className="h-9 gap-2 rounded-xl border-amber-300 text-xs font-bold"><SlidersHorizontal className="h-4 w-4" /> PDF formatting & live preview</Button></DialogTrigger>
                                <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
                                    <DialogHeader><DialogTitle>Advanced PDF formatting</DialogTitle><DialogDescription>Shared across fee report tabs and saved on this device. The preview updates with each setting.</DialogDescription></DialogHeader>
                                    <div className="grid gap-5 md:grid-cols-2">
                                        <div className="grid content-start gap-3">
                                            <Label>Paper size</Label><Select value={pdfSettings.paperSize} onValueChange={(value) => setPdfSettings((current) => ({ ...current, paperSize: value as typeof current.paperSize }))}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{['A4','A3','A5','Letter','Legal'].map((size) => <SelectItem key={size} value={size}>{size}</SelectItem>)}</SelectContent></Select>
                                            <Label>Orientation</Label><Select value={pdfSettings.orientation} onValueChange={(value) => setPdfSettings((current) => ({ ...current, orientation: value as typeof current.orientation }))}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="auto">Automatic</SelectItem><SelectItem value="portrait">Portrait</SelectItem><SelectItem value="landscape">Landscape</SelectItem></SelectContent></Select>
                                            <Label>Table font size: {pdfSettings.fontSize} pt</Label><Input type="range" min="6" max="14" value={pdfSettings.fontSize} onChange={(event) => setPdfSettings((current) => ({ ...current, fontSize: Number(event.target.value) }))} />
                                            <Label>Margins: {pdfSettings.marginLeft} pt</Label><Input type="range" min="16" max="72" value={pdfSettings.marginLeft} onChange={(event) => setPdfSettings((current) => ({ ...current, marginLeft: Number(event.target.value), marginRight: Number(event.target.value) }))} />
                                            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={pdfSettings.showHeader} onChange={(event) => setPdfSettings((current) => ({ ...current, showHeader: event.target.checked }))} /> Include report header</label>
                                            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={pdfSettings.showFooter} onChange={(event) => setPdfSettings((current) => ({ ...current, showFooter: event.target.checked }))} /> Include footer and page numbers</label>
                                            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={pdfSettings.zebraStriping} onChange={(event) => setPdfSettings((current) => ({ ...current, zebraStriping: event.target.checked }))} /> Alternate row shading</label>
                                            <Label>Header color</Label><Input type="color" value={pdfSettings.headerBgColor} onChange={(event) => setPdfSettings((current) => ({ ...current, headerBgColor: event.target.value }))} className="h-10 p-1" />
                                        </div>
                                        <div className="rounded-xl border bg-slate-100 p-4">
                                            <p className="mb-2 text-xs font-bold text-slate-500">LIVE PREVIEW · {pdfSettings.paperSize} · {pdfSettings.orientation}</p>
                                            <div className="mx-auto min-h-64 rounded bg-white p-4 shadow" style={{ maxWidth: pdfSettings.orientation === 'landscape' ? 420 : 290, fontSize: `${pdfSettings.fontSize}px` }}>
                                                {pdfSettings.showHeader && <div style={{ background: pdfSettings.headerBgColor }} className="mb-3 rounded p-3 text-white"><strong>{branchName || 'Institution Name'}</strong><div>{baseReportData.title}</div><small>Session {selectedSession}</small></div>}
                                                <strong>Fee report preview</strong>
                                                <div className="grid grid-cols-4 border-b p-1 font-bold">{baseReportData.headers.slice(0, 4).map((header) => <span key={header} className="truncate">{header}</span>)}</div>
                                                {baseReportData.rows.slice(0, 3).map((row, index) => <div key={index} className="grid grid-cols-4 border-b p-1" style={{ background: index % 2 === 1 && pdfSettings.zebraStriping ? '#f1f5f9' : 'white' }}>{row.slice(0, 4).map((cell, cellIndex) => <span key={cellIndex} className="truncate">{String(cell)}</span>)}</div>)}
                                                {pdfSettings.showFooter && <div className="mt-4 border-t pt-2 text-right text-slate-500">Page 1 · Generated report</div>}
                                            </div>
                                        </div>
                                    </div>
                                </DialogContent>
                            </Dialog>

                            <div className="flex gap-2">
                                <Button 
                                    variant="outline" 
                                    onClick={handlePrint}
                                    className="flex-1 h-9 rounded-xl font-bold text-xs border-slate-200 bg-white text-slate-700 hover:bg-slate-50 gap-1.5 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                                >
                                    <Printer className="h-3.5 w-3.5" /> Print
                                </Button>
                                
                                <Button
                                    variant="outline"
                                    onClick={() => fileInputRef.current?.click()}
                                    className="flex-1 h-9 rounded-xl font-bold text-xs border-slate-200 bg-white text-slate-700 hover:bg-slate-50 gap-1.5 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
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

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-indigo-200 bg-indigo-50/70 px-4 py-3 dark:border-indigo-900 dark:bg-indigo-950/30">
                <div>
                    <p className="text-sm font-black text-slate-900 dark:text-white">Live Fee Datasheet</p>
                    <p className="text-xs text-slate-600 dark:text-slate-300">Open the current branch and session records with live filters and totals.</p>
                </div>
                <button
                    type="button"
                    onClick={() => document.getElementById('fee-live-datasheet')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                    className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 text-xs font-black text-white shadow-sm transition-colors hover:bg-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2"
                >
                    <FileSpreadsheet className="h-4 w-4" /> View Live Datasheet
                </button>
            </div>

            {/* Data Source Selector & Academic Session Controls */}
            <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
                {/* Data Source Tabs */}
                <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 p-1.5 rounded-2xl overflow-x-auto">
<button
                        onClick={() => setDataSource('live')}
                        className={cn(
                            "px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-2 shrink-0",
                            dataSource === 'live' 
                                ? "bg-white dark:bg-slate-900 text-blue-600 shadow-sm" 
                                : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                        )}
                    >
                        <Sparkles className="h-3.5 w-3.5" /> Live Fee Management data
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
                        <SelectContent className="rounded-xl shadow-2xl max-h-72">
                            {Array.from({ length: 14 }, (_, idx) => {
                                const start = 2026 - idx;
                                const fy = `${start}-${start + 1}`;
                                const tag = idx === 0 ? ' (Active)' : idx === 1 ? ' (Audit)' : ' (Historical)';
                                return (
                                    <SelectItem key={fy} value={fy} className="font-bold">
                                        {fy.replace('-', ' - ')}{tag}
                                    </SelectItem>
                                );
                            })}
                        </SelectContent>
                    </Select>
                </div>
            </div>

            {/* Financial Performance KPI Highlights Ribbon */}
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-4 reports-kpi-grid">
                <Card className="rounded-3xl border-slate-200/80 bg-transparent border-0 border-l-4 border-blue-500 rounded-none p-4 shadow-none">
                    <div className="flex items-center justify-between text-slate-500 mb-2">
                        <span className="text-[10px] font-black uppercase tracking-wider">Filtered Records</span>
                        <Users className="h-4 w-4 text-blue-600" />
                    </div>
                    <div className="text-2xl font-black tracking-tight text-slate-900">
                        {effectiveStats.totalStudents.toLocaleString('en-IN')}
                    </div>
                    <p className="text-[10px] font-bold text-slate-500 mt-1">Matching Roster Size</p>
                </Card>

                <Card className="rounded-3xl border-slate-200/80 bg-transparent border-0 border-l-4 border-amber-500 rounded-none p-4 shadow-none">
                    <div className="flex items-center justify-between text-slate-500 mb-2">
                        <span className="text-[10px] font-black uppercase tracking-wider">Expected Demand</span>
                        <Target className="h-4 w-4 text-amber-600" />
                    </div>
                    <div className="text-2xl font-black tracking-tight text-slate-900">
                        {currencyFormatter.format(effectiveStats.totalDemand)}
                    </div>
                    <p className="text-[10px] font-bold text-slate-500 mt-1">Gross Assessment</p>
                </Card>

                <Card className="rounded-3xl border-slate-200/80 bg-transparent border-0 border-l-4 border-emerald-500 rounded-none p-4 shadow-none">
                    <div className="flex items-center justify-between text-slate-500 mb-2">
                        <span className="text-[10px] font-black uppercase tracking-wider">Realized Collection</span>
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    </div>
                    <div className="text-2xl font-black tracking-tight text-emerald-600">
                        {currencyFormatter.format(effectiveStats.totalCollected)}
                    </div>
                    <p className="text-[10px] font-bold text-emerald-700 mt-1">Realized into Treasury</p>
                </Card>

                <Card className="rounded-3xl border-slate-200/80 bg-transparent border-0 border-l-4 border-rose-500 rounded-none p-4 shadow-none">
                    <div className="flex items-center justify-between text-slate-500 mb-2">
                        <span className="text-[10px] font-black uppercase tracking-wider">Outstanding Dues</span>
                        <AlertCircle className="h-4 w-4 text-rose-600" />
                    </div>
                    <div className="text-2xl font-black tracking-tight text-rose-600">
                        {currencyFormatter.format(effectiveStats.totalOutstanding)}
                    </div>
                    <p className="text-[10px] font-bold text-rose-700 mt-1">Pending Recovery</p>
                </Card>

                <Card className="rounded-3xl border-slate-200/80 bg-transparent border-0 border-l-4 border-violet-500 rounded-none p-4 shadow-none col-span-2 md:col-span-4 lg:col-span-1">
                    <div className="flex items-center justify-between text-slate-500 mb-2">
                        <span className="text-[10px] font-black uppercase tracking-wider">Recovery Rate</span>
                        <BarChart3 className="h-4 w-4 text-purple-600" />
                    </div>
                    <div className="text-2xl font-black tracking-tight text-purple-700">
                        {effectiveStats.recoveryRate}%
                    </div>
                    <div className="w-full bg-slate-100 rounded-full h-2 mt-2 overflow-hidden">
                        <div 
                            className="bg-purple-600 h-2 rounded-full transition-all duration-700" 
                            style={{ width: `${Math.min(100, effectiveStats.recoveryRate)}%` }}
                        />
                    </div>
                </Card>
            </div>

            {/* Interactive Live Fee Datasheet — prioritized above the report catalogue */}
            <Card id="fee-live-datasheet" className="scroll-mt-24 rounded-xl border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-md overflow-hidden">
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

                    {/* Comprehensive Fee Report Filter Toolbar */}
                    <div className="flex flex-col gap-3 w-full lg:w-auto">
                        {/* Primary Filter Row */}
                        <div className="flex flex-wrap items-center gap-2">
                            {/* Search Input */}
                            <div className="relative w-full sm:w-56">
                                <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                <Input
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    placeholder="Search name, adm no, ref..."
                                    className="h-9 pl-9 pr-3 rounded-xl text-xs bg-white dark:bg-slate-800 border-slate-200"
                                />
                            </div>

                            {/* Class Filter */}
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

                            {/* Section Filter */}
                            <Select value={sectionFilter} onValueChange={setSectionFilter}>
                                <SelectTrigger className="w-28 h-9 rounded-xl text-xs font-bold bg-white dark:bg-slate-800 border-slate-200">
                                    <SelectValue placeholder="All Sections" />
                                </SelectTrigger>
                                <SelectContent className="rounded-xl shadow-xl">
                                    <SelectItem value="all" className="font-bold">All Sections</SelectItem>
                                    {availableSections.map(sec => (
                                        <SelectItem key={sec} value={sec}>Sec {sec}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>

                            {/* Month Filter */}
                            <Select value={monthFilter} onValueChange={setMonthFilter}>
                                <SelectTrigger className="w-32 h-9 rounded-xl text-xs font-bold bg-white dark:bg-slate-800 border-slate-200">
                                    <SelectValue placeholder="All Months" />
                                </SelectTrigger>
                                <SelectContent className="rounded-xl shadow-xl">
                                    <SelectItem value="all" className="font-bold">All Months</SelectItem>
                                    {['April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December', 'January', 'February', 'March'].map(m => (
                                        <SelectItem key={m} value={m}>{m}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>

                            {/* Global Financial Year / Session Sync Selector */}
                            <Select
                                value={selectedSession}
                                onValueChange={(val) => {
                                    setSelectedSession(val);
                                    if (val === 'ALL') {
                                        setSelectedFinancialYear('ALL');
                                    } else {
                                        setSelectedFinancialYear(val);
                                    }
                                }}
                            >
                                <SelectTrigger className="w-36 h-9 rounded-xl text-xs font-black bg-amber-50 dark:bg-amber-950/40 border-amber-300 text-amber-900 dark:text-amber-200 shadow-2xs">
                                    <SelectValue placeholder="Financial Year" />
                                </SelectTrigger>
                                <SelectContent className="rounded-xl shadow-xl">
                                    <SelectItem value="ALL" className="font-bold">✨ All Financial Years</SelectItem>
                                    {getSupportedFinancialYears({ includeAll: false, pastYears: 8, futureYears: 2 }).map((fy) => (
                                        <SelectItem key={fy} value={fy} className="font-bold">
                                            FY {fy}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>

                            {/* Year / Session Filter */}
                            <Select value={yearFilter} onValueChange={setYearFilter}>
                                <SelectTrigger className="w-28 h-9 rounded-xl text-xs font-bold bg-white dark:bg-slate-800 border-slate-200">
                                    <SelectValue placeholder="Year" />
                                </SelectTrigger>
                                <SelectContent className="rounded-xl shadow-xl">
                                    <SelectItem value="all" className="font-bold">All Years</SelectItem>
                                    <SelectItem value="2027" className="font-bold">2027</SelectItem>
                                    <SelectItem value="2026" className="font-bold">2026</SelectItem>
                                    <SelectItem value="2025" className="font-bold">2025</SelectItem>
                                    <SelectItem value="2024" className="font-bold">2024</SelectItem>
                                </SelectContent>
                            </Select>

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

                            {/* Status Filter */}
                            <Select value={statusFilter} onValueChange={setStatusFilter}>
                                <SelectTrigger className="w-28 h-9 rounded-xl text-xs font-bold bg-white dark:bg-slate-800 border-slate-200">
                                    <SelectValue placeholder="Status" />
                                </SelectTrigger>
                                <SelectContent className="rounded-xl shadow-xl">
                                    <SelectItem value="all" className="font-bold">All Status</SelectItem>
                                    <SelectItem value="PAID" className="font-bold text-emerald-600">PAID</SelectItem>
                                    <SelectItem value="PARTIAL" className="font-bold text-amber-600">PARTIAL</SelectItem>
                                    <SelectItem value="UNPAID" className="font-bold text-rose-600">UNPAID</SelectItem>
                                </SelectContent>
                            </Select>

                            {/* Unpaid / Defaulter Quick Delve Action */}
                            <Button
                                type="button"
                                variant={statusFilter === 'UNPAID' ? 'default' : 'outline'}
                                onClick={() => {
                                    if (statusFilter === 'UNPAID') {
                                        setStatusFilter('all');
                                    } else {
                                        setSelectedReportId('paid-unpaid');
                                        setStatusFilter('UNPAID');
                                        toast({
                                            title: 'Unpaid Fee Audit Active',
                                            description: 'Delving into students with pending fee dues balance for notice submission.',
                                        });
                                    }
                                }}
                                className={cn(
                                    "h-9 px-3 rounded-xl text-xs font-black uppercase tracking-wider transition-all gap-1.5",
                                    statusFilter === 'UNPAID'
                                        ? "bg-rose-600 text-white hover:bg-rose-700 shadow-sm"
                                        : "border-rose-300 text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300"
                                )}
                                title="Filter only unpaid students and submit unpaid fee dues report"
                            >
                                <FileWarning className="h-3.5 w-3.5 shrink-0" />
                                <span>{statusFilter === 'UNPAID' ? 'Viewing Unpaid' : 'Delve Unpaid'}</span>
                            </Button>

                            {availableFeeHeads.length > 0 && (
                                <Select value={feeHeadFilter} onValueChange={setFeeHeadFilter}>
                                    <SelectTrigger className="w-36 h-9 rounded-xl text-xs font-bold bg-white dark:bg-slate-800 border-slate-200">
                                        <SelectValue placeholder="All Fee Heads" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">All Fee Heads</SelectItem>
                                        {availableFeeHeads.map((head) => (
                                            <SelectItem key={head} value={head}>{head}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            )}

                            {/* Bus Route Filter */}
                            {availableRoutes.length > 0 && (
                                <Select value={routeFilter} onValueChange={setRouteFilter}>
                                    <SelectTrigger className="w-32 h-9 rounded-xl text-xs font-bold bg-white dark:bg-slate-800 border-slate-200">
                                        <SelectValue placeholder="All Routes" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">All Routes / Vans</SelectItem>
                                        {availableRoutes.map((rt) => (
                                            <SelectItem key={rt} value={rt}>{rt}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            )}

                            {/* Policy Concession Filter */}
                            {availableConcessions.length > 0 && (
                                <Select value={concessionFilter} onValueChange={setConcessionFilter}>
                                    <SelectTrigger className="w-36 h-9 rounded-xl text-xs font-bold bg-white dark:bg-slate-800 border-slate-200">
                                        <SelectValue placeholder="All Concessions" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">All Concessions</SelectItem>
                                        {availableConcessions.map((cnc) => (
                                            <SelectItem key={cnc} value={cnc}>{cnc}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            )}

                            {/* Column-Wise Specific Filter */}
                            <div className="flex items-center gap-1 bg-amber-50/60 dark:bg-slate-800/80 p-1 rounded-xl border border-amber-200/60 dark:border-slate-700">
                                <Select value={selectedColumnFilter} onValueChange={setSelectedColumnFilter}>
                                    <SelectTrigger className="w-36 h-8 rounded-lg text-[11px] font-bold bg-white dark:bg-slate-900 border-amber-200">
                                        <SelectValue placeholder="Filter by Column..." />
                                    </SelectTrigger>
                                    <SelectContent className="max-h-60">
                                        <SelectItem value="all">Any Column</SelectItem>
                                        {baseReportData.headers.map((h, idx) => (
                                            <SelectItem key={idx} value={String(idx)}>{h}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                {selectedColumnFilter !== 'all' && (
                                    <Input
                                        value={columnSearchQuery}
                                        onChange={(e) => setColumnSearchQuery(e.target.value)}
                                        placeholder={`Search in ${baseReportData.headers[Number(selectedColumnFilter)] || 'column'}...`}
                                        className="h-8 w-36 text-[11px] bg-white dark:bg-slate-900 border-amber-200"
                                    />
                                )}
                            </div>

                            <Input aria-label="Minimum amount" type="number" min="0" value={minAmount} onChange={(event) => setMinAmount(event.target.value)} placeholder="Min ₹" className="h-9 w-20 rounded-xl text-xs bg-white dark:bg-slate-800" />
                            <Input aria-label="Maximum amount" type="number" min="0" value={maxAmount} onChange={(event) => setMaxAmount(event.target.value)} placeholder="Max ₹" className="h-9 w-20 rounded-xl text-xs bg-white dark:bg-slate-800" />

                            {/* Reset Filters Button */}
                            {activeFiltersCount > 0 && (
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => {
                                        setSearchQuery('');
                                        setClassFilter('all');
                                        setSectionFilter('all');
                                        setStartDate('');
                                        setEndDate('');
                                        setMonthFilter('all');
                                        setYearFilter('all');
                                        setModeFilter('all');
                                        setStatusFilter('all');
                                        setFeeHeadFilter('all');
                                        setRouteFilter('all');
                                        setConcessionFilter('all');
                                        setSelectedColumnFilter('all');
                                        setColumnSearchQuery('');
                                        setMinAmount('');
                                        setMaxAmount('');
                                    }}
                                    className="h-9 px-3 rounded-xl border-amber-300 text-amber-900 bg-amber-50 hover:bg-amber-100 font-bold text-xs gap-1.5"
                                    title="Reset all filters"
                                >
                                    <RotateCcw className="h-3.5 w-3.5" />
                                    <span>Reset ({activeFiltersCount})</span>
                                </Button>
                            )}
                        </div>

                        {/* Secondary Date Range & Presets Sub-toolbar */}
                        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100 dark:border-slate-800 text-xs">
                            <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1">
                                <Calendar className="h-3 w-3 text-amber-500" /> Date Range:
                            </span>
                            <div className="flex items-center gap-1.5">
                                <Input
                                    type="date"
                                    value={startDate}
                                    onChange={(e) => setStartDate(e.target.value)}
                                    className="h-8 w-32 rounded-lg text-[11px] bg-slate-50 border-slate-200 py-0"
                                    title="Filter from start date"
                                />
                                <span className="text-slate-400 text-xs">to</span>
                                <Input
                                    type="date"
                                    value={endDate}
                                    onChange={(e) => setEndDate(e.target.value)}
                                    className="h-8 w-32 rounded-lg text-[11px] bg-slate-50 border-slate-200 py-0"
                                    title="Filter to end date"
                                />
                            </div>

                            {/* Quick Presets */}
                            <div className="flex items-center gap-1">
                                <button
                                    type="button"
                                    onClick={() => applyDatePreset('today')}
                                    className="px-2 py-1 rounded-md text-[10px] font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
                                >
                                    Today
                                </button>
                                <button
                                    type="button"
                                    onClick={() => applyDatePreset('this_month')}
                                    className="px-2 py-1 rounded-md text-[10px] font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
                                >
                                    This Month
                                </button>
                                <button
                                    type="button"
                                    onClick={() => applyDatePreset('this_year')}
                                    className="px-2 py-1 rounded-md text-[10px] font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
                                >
                                    This Year
                                </button>
                                {(startDate || endDate) && (
                                    <button
                                        type="button"
                                        onClick={() => applyDatePreset('clear')}
                                        className="px-2 py-1 rounded-md text-[10px] font-bold text-rose-600 hover:bg-rose-50 transition-colors"
                                    >
                                        Clear Dates
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                </CardHeader>

                {/* Report header printed above the table */}
                <div className="border-b border-slate-200 bg-white px-4 py-4 dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                        <div className="space-y-1">
                            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">Official Fee Report</p>
                            <h2 className="text-lg font-black text-slate-900 dark:text-white">{branchName || 'Institution Name'}</h2>
                            <p className="text-sm font-bold text-slate-700 dark:text-slate-200">{baseReportData.title}</p>
                            <p className="text-xs text-slate-500">
                                Session {selectedSession} · {baseReportData.sourceType.toUpperCase()} data · Generated {baseReportData.generatedDate}
                            </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                            <Badge variant="outline" className="border-slate-300">Records: {filteredRows.length}</Badge>
                            <Badge className="bg-slate-900 text-white">Total collection: {currencyFormatter.format(effectiveStats.totalCollected)}</Badge>
                            {activeFiltersCount > 0 && (
                                <Badge variant="outline" className="border-amber-300 text-amber-800">Filters: {activeFiltersCount}</Badge>
                            )}
                        </div>
                    </div>
                </div>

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
                                            const header = String(baseReportData.headers[cIdx] || '');
                                            const isMoneyColumn = /amount|collected|paid|demand|due|balance|outstanding|fee/i.test(header);
                                            const admissionIndex = baseReportData.headers.findIndex(h => /admission\s*(no|number|id)/i.test(h));
                                            const nameIndex = baseReportData.headers.findIndex(h => /student\s*name|^name$/i.test(h));
                                            const admission = admissionIndex >= 0 ? String(row[admissionIndex] ?? '').trim() : '';
                                            const name = nameIndex >= 0 ? String(row[nameIndex] ?? '').trim() : '';
                                            const matchingStudents = dataSource === 'live' ? (students || []).filter(student =>
                                                admission ? String(student.admissionNo || '').trim() === admission : name && student.name.trim().toLowerCase() === name.toLowerCase()
                                            ) : [];
                                            const targetStudentId = matchingStudents.length === 1 ? matchingStudents[0].id : null;
                                            const isNum = typeof cell === 'number' || (/^\d+(\.\d+)?$/.test(cellStr) && cellStr.length > 2 && Number(cellStr) > 50);
                                            const isStatus = ['PAID', 'UNPAID', 'PARTIAL', 'CLEARED', 'PENDING', 'REVERSED'].includes(cellStr.toUpperCase());

                                            return (
                                                <TableCell key={cIdx} className="text-xs font-medium py-3.5 whitespace-nowrap">
                                                    {isMoneyColumn && targetStudentId && onOpenStudent ? (
                                                        <button type="button" className="font-mono font-bold text-orange-700 underline underline-offset-2 hover:text-orange-900" title="Open student fee dashboard" onClick={() => onOpenStudent(targetStudentId)}>
                                                            {typeof cell === 'number' ? Number(cell).toLocaleString('en-IN') : cellStr || '—'}
                                                        </button>
                                                    ) : isStatus ? (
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

                        {/* Summary Footer: a total under every money column, for the rows shown */}
                        {filteredRows.length > 0 && (
                            <TableFooter className="bg-slate-900 text-white font-black text-xs">
                                <TableRow className="border-none hover:bg-slate-900">
                                    {baseReportData.headers.map((header, index) => (
                                        <TableCell
                                            key={index}
                                            className={cn(
                                                "py-4 whitespace-nowrap",
                                                index === 0 ? "uppercase tracking-wider text-amber-400" : "text-right font-mono"
                                            )}
                                        >
                                            {index === 0
                                                ? `TOTAL · ${filteredRows.length} row${filteredRows.length === 1 ? '' : 's'}`
                                                : filteredTotals.additive[index] && filteredTotals.columnTotals[index] !== 0
                                                    ? currencyFormatter.format(filteredTotals.columnTotals[index])
                                                    : ''}
                                        </TableCell>
                                    ))}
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

            {/* Simple report card catalogue with a direct PDF action on every report */}
            <section className="space-y-4" aria-labelledby="fee-report-catalog-title">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                        <h3 id="fee-report-catalog-title" className="text-lg font-black tracking-tight text-slate-900 dark:text-white">Choose a Fee Report</h3>
                        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Each report has its own card. Open it to view records, or download a QR-enabled PDF directly.</p>
                    </div>
                    <Badge variant="outline" className="w-fit border-slate-300 text-xs">{FEE_REPORT_DEFINITIONS.length} reports available</Badge>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {FEE_REPORT_DEFINITIONS.map((def) => {
                        const isSelected = selectedReportId === def.id && dataSource !== 'uploaded';
                        const isOfficialSgpc = def.id.startsWith('sgpc-');
                        const isDownloading = downloadingPdfReportId === def.id;
                        const isDownloadingExcel = downloadingExcelReportId === def.id;
                        return (
                            <Card key={def.id} className={cn(
                                "group overflow-hidden rounded-2xl border bg-white shadow-sm transition-all dark:bg-slate-900",
                                isSelected ? "border-indigo-500 ring-2 ring-indigo-500/20" : "border-slate-200 hover:border-indigo-300 hover:shadow-md dark:border-slate-800"
                            )}>
                                <CardHeader className="pb-3">
                                    <div className="mb-2 flex items-center justify-between gap-2">
                                        <Badge variant="outline" className={cn("max-w-[75%] truncate text-[10px]", def.accentColor)}>{def.badge}</Badge>
                                        {isSelected && <Badge className="bg-indigo-600 text-white">Selected</Badge>}
                                    </div>
                                    <CardTitle className="text-base leading-snug">{def.title}</CardTitle>
                                    <CardDescription className="line-clamp-2 min-h-10 text-xs">{def.description}</CardDescription>
                                </CardHeader>
                                <CardContent className="space-y-3 pt-0">
                                    <div className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                        <FileText className="h-4 w-4 shrink-0" />
                                        <span className="min-w-0 flex-1 truncate">{def.sourceFile}</span>
                                        <span className={cn("shrink-0 font-semibold", isOfficialSgpc ? "text-emerald-700 dark:text-emerald-300" : "text-slate-500")}>{isOfficialSgpc ? "Official" : "Report"}</span>
                                    </div>
                                    <div className="grid grid-cols-3 gap-1.5">
                                        <Button
                                            type="button"
                                            variant={isSelected ? "default" : "outline"}
                                            className="h-9 min-w-0 px-2 gap-1 text-[11px] font-bold"
                                            onClick={() => {
                                                setSelectedReportId(def.id);
                                                if (dataSource === 'uploaded') setDataSource('live');
                                            }}
                                        >
                                            <LayoutGrid className="h-3.5 w-3.5 shrink-0" />
                                            <span className="truncate">{isSelected ? "Viewing" : "Open"}</span>
                                        </Button>
                                        <Button
                                            type="button"
                                            variant="outline"
                                            disabled={isDownloadingExcel}
                                            className="h-9 min-w-0 px-2 gap-1 text-[11px] font-bold border-emerald-300 text-emerald-800 hover:bg-emerald-50 dark:border-emerald-700 dark:text-emerald-300 dark:hover:bg-emerald-950"
                                            onClick={() => handleQuickExcelDownload(def.id)}
                                            title="Export Report Data as Excel (.xlsx)"
                                        >
                                            {isDownloadingExcel ? <RefreshCw className="h-3.5 w-3.5 shrink-0 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5 shrink-0 text-emerald-600" />}
                                            <span className="truncate">Excel</span>
                                        </Button>
                                        <Button
                                            type="button"
                                            disabled={isDownloading}
                                            className="h-9 min-w-0 px-2 gap-1 bg-amber-500 text-[11px] font-black text-slate-950 hover:bg-amber-400"
                                            onClick={() => handleQuickPdfDownload(def.id)}
                                            title="Download QR-Enabled Official PDF"
                                        >
                                            {isDownloading ? <RefreshCw className="h-3.5 w-3.5 shrink-0 animate-spin" /> : <Download className="h-3.5 w-3.5 shrink-0" />}
                                            <span className="truncate">{isDownloading ? "..." : "PDF"}</span>
                                        </Button>
                                    </div>
                                    <p className="flex items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400">
                                        <QrCode className="h-3.5 w-3.5" />
                                        PDF includes verification QR and applicable school report formatting.
                                    </p>
                                </CardContent>
                            </Card>
                        );
                    })}
                </div>
            </section>

        </div>
    );
}
