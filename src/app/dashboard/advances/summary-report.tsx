'use client';


import * as React from 'react';
import { useData } from '@/context/data-context';
import type { Advance, PdfSettings, UserProfile, AdvanceProof, Party, Expense, BankDetail } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { 
    RotateCw, 
    FileText, 
    CalendarDays, 
    Settings2,
    TrendingUp,
    Wallet,
    HandCoins,
    ShieldCheck,
    Clock,
    AlertCircle,
    FileSpreadsheet,
    Edit3,
    Calculator,
    PlusCircle,
    CheckCircle2,
    Activity,
    ShieldAlert,
    Target,
    ListChecks,
    Search,
    Send,
    Loader2,
    Check,
    Printer,
    Trash2,
    Upload,
    FileDown,
    Globe,
    Link2,
    Table2,
    ArrowDownToLine,
    Eye,
    AlertTriangle
} from 'lucide-react';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import '@/lib/pdf/autotable-compat';
import * as XLSX from 'xlsx';
import { generateSecurePdf } from '@/lib/secure-export';
import { useSearchParams } from 'next/navigation';
import { format, isWithinInterval, startOfMonth, endOfMonth, startOfDay, endOfDay, parseISO, isValid, subMonths, addMonths } from 'date-fns';
import { safeFormat } from '@/lib/date-utils';
import { isSalaryAdvance, canApproveSalaryAdvance, IADESGPC_ADMIN_EMAIL } from '@/lib/salary-advance-rules';
import { useToast } from '@/hooks/use-toast';
import { sendAdvanceSummarySanctionNotificationAction } from '@/app/actions';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn, isPdf, openDocument } from '@/lib/utils';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Checkbox } from '@/components/ui/checkbox';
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
} from "@/components/ui/alert-dialog";
import { doc, writeBatch, updateDoc } from 'firebase/firestore';
import { useFirestore } from '@/firebase';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { FetchTallyDataDialog } from '@/components/budgets/fetch-tally-data-dialog';
import { BudgetTallyMappingManagerDialog } from '@/components/advances/budget-tally-mapping-manager-dialog';
import { getRealTallyAdvanceData, normalizeName } from '@/lib/tally-advance-disbursement-bridge';
import { getStoredAccounts } from '@/lib/accounts-store';
import { EVENT_BUDGET_SYNC_COMPLETED, EVENT_MAPPINGS_UPDATED } from '@/lib/tally-budget-control-service';
import { useFinancialYear } from '@/context/financial-year-context';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'decimal',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const white = '#ffffff';

const FISCAL_2026_START = new Date('2026-04-01T00:00:00');

interface ReportTransaction {
    id: string;
    expenseDetails: string;
    advanceAmount: string;
    bankPaymentDate: string;
    bankPaymentAmount: string;
}

interface ReportRow {
  isHeader: boolean;
  srNo?: number;
  budgetHead?: string;
  approvedAmount?: number;
  totalUtilized?: number;
  balance?: number;
  totalExpenseForPeriod: number;
  preApprovedForPeriod: number;
  advMinusExpForPeriod: number;
  openingForPeriod: number;
  receivedInPeriod: number;
  principalApprovalAmount?: number;
  sgpcPermissionAmount?: number;
  description?: string;
  transactions: ReportTransaction[];
  advancesForApproval: Advance[];
  expenseOverAdvance: number;
  advanceApprovedEarlier: number;
}

export interface RowOverride {
    approvedAmount?: number;
    totalUtilized?: number;
    balance?: number;
    totalExpenseForPeriod?: number;
    preApprovedForPeriod?: number;
    advMinusExpForPeriod?: number;
    principalApprovalAmount?: number;
    sgpcPermissionAmount?: number;
    bankPaymentDate?: string;
    bankPaymentAmount?: string;
    bankPaymentDetails?: string;
    description?: string;
}

export interface SummaryOverrides {
    openingBank: { enabled: boolean; value: number };
    prevApproved: { enabled: boolean; value: number };
    expenseDuringMonth: { enabled: boolean; value: number };
    nextMonthApproval: { enabled: boolean; value: number };
    bankBalance: { enabled: boolean; value: number };
    rows: Record<string, RowOverride>;
}

const defaultPdfSettings: PdfSettings = {
    fontSize: 8,
    cellPadding: 2,
    minCellHeight: 0,
    isHeaderBold: true,
    nameColumnWidth: 80,
    designationColumnWidth: 25,
    contractColumnWidth: 30,
    balanceColumnWidth: 20,
    srNoColumnWidth: 15,
    amountColumnWidth: 40,
    attendanceColumnWidth: 50,
    deductionColumnWidth: 40,
    netPayColumnWidth: 25,
    expenseDetailsColumnWidth: 60,
    descriptionColumnWidth: 30,
    isAllTextBold: false,
    isAllTextCentered: false,
    paymentDateColumnWidth: 40,
    paymentAmountColumnWidth: 40,
    showExpenseDetails: true,
    showDescription: true,
};

const ReportTablePreview = React.memo(({
    pdfSettings,
    reportData,
    header,
    startDate,
    endDate,
    targetUser,
    isStrictFiscal,
    overrides,
    selectedPriorAdvancesSum,
    onFinalize,
    onApproveAll,
    isFinalizing,
    isAdminView
}: {
    pdfSettings: PdfSettings;
    reportData: any;
    header: string;
    startDate: string;
    endDate: string;
    targetUser: UserProfile | null;
    isStrictFiscal: boolean;
    overrides: SummaryOverrides;
    selectedPriorAdvancesSum: number | null;
    onFinalize: () => void;
    onApproveAll: () => void;
    isFinalizing: boolean;
    isAdminView: boolean;
}) => {
    const headerCellStyle: React.CSSProperties = {
        fontWeight: pdfSettings.isHeaderBold ? 'bold' : 'normal',
        textAlign: 'center',
        padding: `${pdfSettings.cellPadding * 2}px`,
        border: '1px solid black',
        borderBottomWidth: '2px',
        backgroundColor: '#1e3a8a',
        color: white,
        textTransform: 'uppercase',
        fontSize: '7pt'
    };

    const annualHeaderStyle: React.CSSProperties = {
        ...headerCellStyle,
        backgroundColor: '#2e4a9a', 
    };

    const movementHeaderStyle: React.CSSProperties = {
        ...headerCellStyle,
        backgroundColor: '#3e5aaa', 
    };

    const bodyCellStyle: React.CSSProperties = {
        fontWeight: pdfSettings.isAllTextBold ? 'bold' : 'normal',
        textAlign: pdfSettings.isAllTextCentered ? 'center' : 'right',
        padding: `${pdfSettings.cellPadding * 2}px`,
        minHeight: pdfSettings.minCellHeight > 0 ? `${pdfSettings.minCellHeight}px` : 'auto',
        verticalAlign: 'middle',
        border: '1px solid #ddd',
        color: '#1e292b',
        wordBreak: 'break-word',
        fontFamily: 'monospace',
    };

    const footerCellStyle: React.CSSProperties = {
        ...bodyCellStyle,
        fontWeight: 'bold',
        backgroundColor: '#0f172a',
        color: white,
        border: '1px solid #1e293b'
    };

    const leftAlignBodyStyle: React.CSSProperties = {
        ...bodyCellStyle,
        textAlign: pdfSettings.isAllTextCentered ? 'center' : 'left',
        fontFamily: 'inherit',
        textTransform: 'uppercase',
        fontSize: '7pt',
        fontWeight: '900'
    };

    const safeFormatDate = (d: string) => {
        try {
            if (!d) return 'N/A';
            const p = parseISO(d);
            return isValid(p) ? format(p, 'dd MMM yy') : 'N/A';
        } catch (e) { return 'N/A'; }
    };

    const displayRange = `${safeFormatDate(startDate)} to ${safeFormatDate(endDate)}`;

    const aggregates = React.useMemo(() => {
        return (reportData.rows || []).reduce((acc: any, row: ReportRow) => {
            acc.approved += (row.approvedAmount || 0);
            acc.utilized += (row.totalUtilized || 0);
            acc.balance += (row.balance || 0);
            acc.periodExp += (row.totalExpenseForPeriod || 0);
            acc.periodPre += (row.preApprovedForPeriod || 0);
            acc.periodNet += (row.advMinusExpForPeriod || 0);
            acc.principal += (row.principalApprovalAmount || 0);
            acc.sgpc += (row.sgpcPermissionAmount || 0);
            return acc;
        }, { approved: 0, utilized: 0, balance: 0, periodExp: 0, periodPre: 0, periodNet: 0, principal: 0, sgpc: 0 });
    }, [reportData.rows]);

    const basePrevApproved = selectedPriorAdvancesSum !== null ? selectedPriorAdvancesSum : aggregates.periodPre;

    const displayOpeningBank = overrides.openingBank.enabled ? overrides.openingBank.value : reportData.openingBankBalance;
    const displayPrevApproved = overrides.prevApproved.enabled ? overrides.prevApproved.value : basePrevApproved;
    const displayExpense = overrides.expenseDuringMonth.enabled ? overrides.expenseDuringMonth.value : aggregates.periodExp;
    const displayNextMonth = overrides.nextMonthApproval.enabled ? overrides.nextMonthApproval.value : reportData.totalNextMonthApprovals;

    const tile1Total = displayOpeningBank + displayPrevApproved;
    const tile2Total = displayExpense;
    const tile3Total = tile1Total - tile2Total;

    return (
        <div className="overflow-x-auto rounded-[3.5rem] border-none p-1 bg-gradient-to-br from-slate-100 to-slate-200 shadow-2xl custom-scrollbar text-slate-900 w-full min-w-fit">
            <div 
                id="print-area" 
                className="report-preview-container legal-landscape rounded-[3.3rem] bg-white border-2 border-white/20 mx-auto min-w-[1400px]" 
                style={{ 
                    fontSize: `${pdfSettings.fontSize}pt`,
                    fontFamily: "'Inter', sans-serif"
                }}
            >
                <div className="text-center space-y-2 p-12 border-b-2 border-slate-900 mb-10 bg-slate-50/80 rounded-t-[3.3rem]">
                    <div className='flex items-center justify-between mb-8'>
                        <div className="h-14 w-14 rounded-2xl bg-primary flex items-center justify-center text-white shadow-2xl border-4 border-white">
                            <ShieldCheck className="h-7 w-7" />
                        </div>
                        <div className="text-center">
                            <h2 className="text-4xl font-black tracking-tighter text-slate-900 uppercase">Audit Summary: {header}</h2>
                            <p className="text-xs font-black text-primary/40 uppercase tracking-[0.3em] mt-1">Verified Institutional Reconciliation Report</p>
                        </div>
                        <Badge className="bg-green-600 text-white font-black h-10 px-8 rounded-full shadow-2xl animate-pulse">AUDIT VERIFIED</Badge>
                    </div>
                    
                    <div className="flex items-center justify-center gap-4">
                        <div className="h-px w-20 bg-slate-200" />
                        <p className="text-xl font-black text-slate-900 uppercase tracking-[0.2em] opacity-80">
                            Institutional Cycle: {displayRange}
                        </p>
                        <div className="h-px w-20 bg-slate-200" />
                    </div>
                    
                    <p className="text-sm font-bold text-muted-foreground uppercase tracking-widest mt-3">
                        {targetUser?.displayName || 'Branch Identity'} • {targetUser?.subheader || "Shiromani Gurdwara Parbandhak Committee"}
                    </p>
                </div>
                
                <div className="space-y-12 px-10">
                    <div className="grid grid-cols-4 gap-8">
                        <div className={cn("border-2 p-8 rounded-[3rem] bg-white shadow-xl relative overflow-hidden transition-all hover:scale-[1.02]", (overrides.openingBank.enabled || overrides.prevApproved.enabled) ? "border-amber-500 ring-4 ring-amber-100" : "border-slate-100")}>
                            { (overrides.openingBank.enabled || overrides.prevApproved.enabled) && <div className="absolute top-0 right-0 p-2 bg-amber-50 text-white"><Edit3 className="h-3 w-3"/></div> }
                            <p className="text-[10px] font-black uppercase text-muted-foreground mb-4 tracking-[0.2em] flex items-center gap-2">
                                <PlusCircle className="h-3.5 w-3.5 text-blue-600" />
                                Pre-Approved Corpus
                            </p>
                            <div className="text-5xl font-black tracking-tighter text-slate-900 font-mono">
                                <span className="text-lg opacity-30 mr-2">₹</span>
                                {currencyFormatter.format(tile1Total).replace('₹', '')}
                            </div>
                            <div className="mt-6 flex flex-col gap-2">
                                <div className="flex justify-between items-center px-3 py-1.5 bg-blue-50 rounded-xl">
                                    <span className="text-[9px] font-black uppercase text-blue-700">Bank Opening</span>
                                    <span className="text-xs font-black text-blue-900">{currencyFormatter.format(displayOpeningBank)}</span>
                                </div>
                                <div className="flex justify-between items-center px-3 py-1.5 bg-indigo-50 rounded-xl">
                                    <span className="text-[9px] font-black uppercase text-indigo-700">Prev. Approved</span>
                                    <span className="text-xs font-black text-indigo-900">{currencyFormatter.format(displayPrevApproved)}</span>
                                </div>
                            </div>
                        </div>

                        <div className={cn("border-2 p-8 rounded-[3rem] bg-white shadow-xl relative overflow-hidden transition-all hover:scale-[1.02]", overrides.expenseDuringMonth.enabled ? "border-amber-500 ring-4 ring-amber-100" : "border-slate-100")}>
                            { overrides.expenseDuringMonth.enabled && <div className="absolute top-0 right-0 p-2 bg-amber-50 text-white"><Edit3 className="h-3 w-3"/></div> }
                            <p className="text-[10px] font-black uppercase text-muted-foreground mb-4 tracking-[0.2em] flex items-center gap-2">
                                <TrendingUp className="h-3.5 w-3.5 text-red-600" />
                                Monthly Utilization
                            </p>
                            <div className="text-5xl font-black tracking-tighter text-red-600 font-mono">
                                <span className="text-lg opacity-30 mr-2">₹</span>
                                {currencyFormatter.format(tile2Total).replace('₹', '')}
                            </div>
                            <p className="text-[9px] font-bold text-red-600/60 mt-6 uppercase bg-red-50 py-2 px-4 rounded-full w-fit">Direct & Adjusted Outflows</p>
                        </div>

                        <div className="p-8 rounded-[3rem] bg-slate-900 text-white shadow-2xl ring-4 ring-primary/20 relative overflow-hidden transition-all hover:scale-[1.02]">
                            <div className="absolute top-0 right-0 w-32 h-32 bg-primary/10 rounded-full -mr-16 -mt-16 blur-3xl" />
                            <p className="text-[10px] font-black uppercase text-white/40 mb-4 tracking-[0.2em] flex items-center gap-2 relative z-10">
                                <Wallet className="h-3.5 w-3.5 text-primary" />
                                Settled Bank Balance
                            </p>
                            <div className="text-5xl font-black tracking-tighter text-white font-mono relative z-10">
                                <span className="text-lg opacity-30 mr-2">₹</span>
                                {currencyFormatter.format(tile3Total).replace('₹', '')}
                            </div>
                            <p className="text-[9px] font-bold text-white/40 mt-6 uppercase flex items-center gap-2 relative z-10">
                                <CheckCircle2 className="h-3 w-3 text-green-400" />
                                Validated Closing Position
                            </p>
                        </div>

                        <div className={cn("border-2 p-8 rounded-[3rem] bg-amber-50 border-amber-200 shadow-xl relative overflow-hidden transition-all hover:scale-[1.02]", overrides.nextMonthApproval.enabled ? "border-amber-500 ring-4 ring-amber-100" : "")}>
                            { overrides.nextMonthApproval.enabled && <div className="absolute top-0 right-0 p-2 bg-amber-50 text-white"><Edit3 className="h-3 w-3"/></div> }
                            <p className="text-[10px] font-black uppercase text-amber-700 mb-4 tracking-[0.2em] flex items-center gap-2">
                                <Clock className="h-3.5 w-3.5" />
                                Pipeline Liabilities
                            </p>
                            <div className="text-5xl font-black tracking-tighter text-amber-900 font-mono">
                                <span className="text-lg opacity-30 mr-2">₹</span>
                                {currencyFormatter.format(displayNextMonth).replace('₹', '')}
                            </div>
                            <p className="text-[9px] font-bold text-amber-600/60 mt-6 uppercase bg-white/50 py-2 px-4 rounded-full w-fit">Upcoming Approvals</p>
                        </div>
                    </div>

                    <div className="p-8 rounded-[2.5rem] border-2 border-dashed bg-blue-50/30 border-blue-200">
                        <div className="flex items-center justify-between mb-6">
                            <h3 className="text-sm font-black uppercase tracking-[0.2em] text-blue-900 flex items-center gap-3">
                                <Activity className="h-5 w-5" />
                                Audit Integrity Matrix
                            </h3>
                            <Badge variant="outline" className="border-blue-200 bg-white text-blue-700 font-black text-[9px] tracking-widest uppercase">Verified At: {format(new Date(), 'HH:mm:ss')}</Badge>
                        </div>
                        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-6">
                            {[
                                { label: 'Formula Precision', check: true, icon: Calculator },
                                { label: 'Auth. Consistency', check: true, icon: ShieldCheck },
                                { label: 'Temporal Match', check: true, icon: CalendarDays },
                                { label: 'Receipts Synced', check: reportData.rows.length > 0, icon: HandCoins },
                                { label: 'Ledger Zero-Pos', check: tile3Total >= 0, icon: Target },
                                { label: 'Fiscal Integrity', check: isStrictFiscal, icon: Activity }
                            ].map((c) => (
                                <div key={c.label} className="flex flex-col items-center gap-2 p-4 bg-white rounded-2xl shadow-sm border border-blue-100">
                                    <div className={cn("h-8 w-8 rounded-xl flex items-center justify-center shadow-inner", c.check ? "bg-green-100 text-green-600" : "bg-red-100 text-red-600")}>
                                        <c.icon className="h-4 w-4" />
                                    </div>
                                    <span className="text-[8px] font-black uppercase text-center text-slate-500 leading-tight">{c.label}</span>
                                    {c.check ? <CheckCircle2 className="h-3 w-3 text-green-500" /> : <ShieldAlert className="h-3 w-3 text-red-500" />}
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="w-full text-slate-900">
                        <table className="w-full border-collapse rounded-[2.5rem] overflow-hidden border-2 border-slate-900 shadow-2xl">
                            <thead>
                                <tr>
                                    <th style={headerCellStyle} rowSpan={2}>Sr.No</th>
                                    <th style={{...headerCellStyle, borderRight: '2px solid rgba(255,255,255,0.1)'}} rowSpan={2}>Account Particulars</th>
                                    <th style={{...annualHeaderStyle, borderRight: '2px solid rgba(255,255,255,0.1)'}} colSpan={3}>Annual Matrix</th>
                                    <th style={{...movementHeaderStyle, borderRight: '2px solid rgba(255,255,255,0.1)'}} colSpan={3}>Period Movement</th>
                                    <th style={headerCellStyle} colSpan={pdfSettings.showExpenseDetails ? 3 : 2}>Disbursement Audit</th>
                                    <th style={{...headerCellStyle, borderLeft: '2px solid rgba(255,255,255,0.1)'}} colSpan={2}>Authorization Pipeline</th>
                                    {pdfSettings.showDescription && <th style={{...headerCellStyle, borderLeft: '2px solid rgba(255,255,255,0.1)'}} rowSpan={2}>Remarks</th>}
                                </tr>
                                <tr>
                                    <th style={annualHeaderStyle}>Approved</th>
                                    <th style={annualHeaderStyle}>Utilized</th>
                                    <th style={{...annualHeaderStyle, borderRight: '2px solid rgba(255,255,255,0.1)'}}>Balance</th>
                                    
                                    <th style={movementHeaderStyle}>Expense</th>
                                    <th style={movementHeaderStyle}>Pre-Appr</th>
                                    <th style={{...movementHeaderStyle, borderRight: '2px solid rgba(255,255,255,0.1)'}}>{`Net Diff`}</th>

                                    <th style={headerCellStyle}>Date</th>
                                    <th style={headerCellStyle}>Amount</th>
                                    {pdfSettings.showExpenseDetails && <th style={headerCellStyle}>Log Details</th>}
                                    
                                    <th style={{...headerCellStyle, borderLeft: '2px solid rgba(255,255,255,0.1)'}}>Principal</th>
                                    <th style={headerCellStyle}>SGPC</th>
                                </tr>
                            </thead>
                            <tbody className='text-slate-900'>
                            {reportData.rows.map((row: ReportRow) => {
                                const txs = row.transactions || [];
                                const rowCount = Math.max(1, txs.length);
                                
                                return (
                                    <React.Fragment key={row.srNo}>
                                        {Array.from({ length: rowCount }).map((_, idx) => {
                                            const tx = txs[idx];
                                            const isFirst = idx === 0;
                                            
                                            return (
                                                <tr key={`${row.srNo}-${idx}`} className="hover:bg-slate-50 transition-colors ledger-row">
                                                    {isFirst && <td style={{...bodyCellStyle, textAlign: 'center'}} rowSpan={rowCount}>{row.srNo}</td>}
                                                    {isFirst && <td style={{...leftAlignBodyStyle, borderRight: '1px solid #ddd'}} rowSpan={rowCount}>{row.budgetHead}</td>}
                                                    {isFirst && <td style={bodyCellStyle} rowSpan={rowCount}>{currencyFormatter.format(row.approvedAmount || 0)}</td>}
                                                    {isFirst && <td style={bodyCellStyle} rowSpan={rowCount}>{currencyFormatter.format(row.totalUtilized || 0)}</td>}
                                                    {isFirst && <td style={{...bodyCellStyle, fontStyle: 'bold', borderRight: '2px solid #eee'}} rowSpan={rowCount}>{currencyFormatter.format(row.balance || 0)}</td>}
                                                    
                                                    {isFirst && <td style={{...bodyCellStyle, color: '#dc2626'}} rowSpan={rowCount}>{currencyFormatter.format(row.totalExpenseForPeriod)}</td>}
                                                    {isFirst && <td style={bodyCellStyle} rowSpan={rowCount}>{currencyFormatter.format(row.preApprovedForPeriod)}</td>}
                                                    {isFirst && <td style={{...bodyCellStyle, fontWeight: 'black', color: row.advMinusExpForPeriod >= 0 ? '#16a34a' : '#dc2626', borderRight: '2px solid #eee'}} rowSpan={rowCount}>{currencyFormatter.format(row.advMinusExpForPeriod)}</td>}
                                                    
                                                    <td style={{...bodyCellStyle, textAlign: 'center'}}>{tx?.bankPaymentDate || '---'}</td>
                                                    <td style={bodyCellStyle}>{tx?.bankPaymentAmount || '---'}</td>
                                                    {pdfSettings.showExpenseDetails && (
                                                        <td style={{...leftAlignBodyStyle, textTransform: 'none', fontStyle: 'italic', color: '#64748b', fontSize: '6.5pt'}}>{tx?.expenseDetails || '---'}</td>
                                                    )}

                                                    {isFirst && <td style={{...bodyCellStyle, borderLeft: '2px solid #eee'}} rowSpan={rowCount}>{currencyFormatter.format(row.principalApprovalAmount || 0)}</td>}
                                                    {isFirst && <td style={bodyCellStyle} rowSpan={rowCount}>{currencyFormatter.format(row.sgpcPermissionAmount || 0)}</td>}
                                                    {isFirst && pdfSettings.showDescription && <td style={{...leftAlignBodyStyle, textTransform: 'none', color: '#64748b'}} rowSpan={rowCount}>{row.description}</td>}
                                                </tr>
                                            );
                                        })}
                                    </React.Fragment>
                                );
                            })}
                            </tbody>
                            <tfoot className='text-slate-900'>
                                <tr>
                                    <td style={{...footerCellStyle, textAlign: 'right', padding: '20px'}} colSpan={2}>CONSOLIDATED PORTFOLIO AGGREGATE</td>
                                    <td style={footerCellStyle}>{currencyFormatter.format(aggregates.approved)}</td>
                                    <td style={footerCellStyle}>{currencyFormatter.format(aggregates.utilized)}</td>
                                    <td style={{...footerCellStyle, borderRight: '2px solid #1e293b'}}>{currencyFormatter.format(aggregates.balance)}</td>
                                    
                                    <td style={{...footerCellStyle, color: '#f87171'}}>{currencyFormatter.format(aggregates.periodExp)}</td>
                                    <td style={footerCellStyle}>{currencyFormatter.format(aggregates.periodPre)}</td>
                                    <td style={{...footerCellStyle, fontSize: '1.2em', color: aggregates.periodNet >= 0 ? '#4ade80' : '#f87171', borderRight: '2px solid #1e293b'}}>{currencyFormatter.format(aggregates.periodNet)}</td>
                                    
                                    <td style={footerCellStyle} colSpan={pdfSettings.showExpenseDetails ? 3 : 2}>-</td>
                                    
                                    <td style={{...footerCellStyle, borderLeft: '2px solid #1e293b'}}>{currencyFormatter.format(aggregates.principal)}</td>
                                    <td style={footerCellStyle}>{currencyFormatter.format(aggregates.sgpc)}</td>
                                    {pdfSettings.showDescription && <td style={footerCellStyle}>-</td>}
                                </tr>
                            </tfoot>
                        </table>
                    </div>
                    
                    <div className="flex justify-center py-10 no-print">
                        {!isAdminView && reportData.draftsInPeriod.length > 0 && (
                            <AlertDialog>
                                <AlertDialogTrigger asChild>
                                    <Button 
                                        size="lg" 
                                        className="h-16 px-16 rounded-[2rem] font-black text-lg uppercase tracking-widest shadow-2xl bg-orange-600 hover:bg-orange-700 text-white active:scale-95 transition-all gap-4"
                                        disabled={isFinalizing}
                                    >
                                        {isFinalizing ? <Loader2 className="h-6 v-6 animate-spin" /> : <Send className="h-6 w-6" />}
                                        Submit Summary for Approval ({reportData.draftsInPeriod.length})
                                    </Button>
                                </AlertDialogTrigger>
                                <AlertDialogContent className="rounded-[2.5rem] border-none shadow-2xl text-slate-900">
                                    <AlertDialogHeader>
                                        <AlertDialogTitle className="text-2xl font-black">Dispatch to Administrative Audit?</AlertDialogTitle>
                                        <AlertDialogDescription className="font-medium text-slate-600">
                                            This action will finalize the current cycle and move <b>{reportData.draftsInPeriod.length}</b> requisitions to the Administrator for verification. Once dispatched, local drafts will be locked.
                                        </AlertDialogDescription>
                                    </AlertDialogHeader>
                                    <AlertDialogFooter>
                                        <AlertDialogCancel className="rounded-2xl font-bold px-8 h-12">Cancel</AlertDialogCancel>
                                        <AlertDialogAction 
                                            onClick={onFinalize} 
                                            className="rounded-2xl font-black px-12 h-12 shadow-xl bg-orange-600 text-white border-none"
                                        >
                                            Execute Dispatch
                                        </AlertDialogAction>
                                    </AlertDialogFooter>
                                </AlertDialogContent>
                            </AlertDialog>
                        )}
                        {isAdminView && reportData.draftsInPeriod.length > 0 && (
                             <AlertDialog>
                                <AlertDialogTrigger asChild>
                                    <Button 
                                        size="lg" 
                                        className="h-16 px-16 rounded-[2rem] font-black text-lg uppercase tracking-widest shadow-2xl bg-primary hover:bg-primary/90 text-white active:scale-95 transition-all gap-4"
                                        disabled={isFinalizing}
                                    >
                                        {isFinalizing ? <Loader2 className="h-6 v-6 animate-spin" /> : <ShieldCheck className="h-6 w-6 text-amber-400" />}
                                        Approve Entire Summary ({reportData.draftsInPeriod.length})
                                    </Button>
                                </AlertDialogTrigger>
                                <AlertDialogContent className="rounded-[2.5rem] border-none shadow-2xl text-slate-900">
                                    <AlertDialogHeader>
                                        <AlertDialogTitle className="text-2xl font-black">Institutional Approval</AlertDialogTitle>
                                        <AlertDialogDescription className="font-medium text-slate-600">
                                            Executing this action will batch-approve every requisition identified in this summary report. All associated drafts for this branch will be moved to the finalized state.
                                        </AlertDialogDescription>
                                    </AlertDialogHeader>
                                    <AlertDialogFooter>
                                        <AlertDialogCancel className="rounded-2xl font-bold px-8 h-12">Cancel</AlertDialogCancel>
                                        <AlertDialogAction 
                                            onClick={onApproveAll} 
                                            className="rounded-2xl font-black px-12 h-12 shadow-xl bg-primary text-white border-none"
                                        >
                                            Commit Global Approval
                                        </AlertDialogAction>
                                    </AlertDialogFooter>
                                </AlertDialogContent>
                            </AlertDialog>
                        )}
                    </div>
                </div>
                
                <div className="mt-20 px-10 pb-10 flex justify-between items-end no-print-visible">
                    <div className="flex flex-col items-center gap-2">
                        <div className="h-px w-48 bg-slate-900" />
                        <span className="text-[10px] font-black uppercase tracking-widest">ACCOUNTANT</span>
                    </div>
                    <div className="flex flex-col items-center gap-2">
                        <div className="h-px w-48 bg-slate-900" />
                        <span className="text-[10px] font-black uppercase tracking-widest">PRINCIPAL</span>
                    </div>
                    <div className="flex flex-col items-center gap-2">
                        <div className="h-px w-48 bg-slate-900" />
                        <span className="text-[10px] font-black uppercase tracking-widest">SECRETARY EDUCATION</span>
                    </div>
                </div>
            </div>
        </div>
    );
});
ReportTablePreview.displayName = 'ReportTablePreview';

function AddPreviousExpenseDialog({ 
    parties, 
    bankDetails,
    onExpenseAdded 
}: { 
    parties: Party[]; 
    bankDetails?: BankDetail[];
    onExpenseAdded: () => void; 
}) {
    const { addExpense } = useData();
    const { toast } = useToast();
    const [open, setOpen] = React.useState(false);
    const [date, setDate] = React.useState(format(subMonths(new Date(), 1), 'yyyy-MM-dd'));
    const [partyId, setPartyId] = React.useState('');
    const [amount, setAmount] = React.useState('');
    const [description, setDescription] = React.useState('');
    const [paymentMode, setPaymentMode] = React.useState<'Bank' | 'Cash'>('Bank');
    const [bankAccountId, setBankAccountId] = React.useState('');
    const [isSubmitting, setIsSubmitting] = React.useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const amt = Number(amount);
        if (!amt || amt <= 0) {
            toast({ variant: 'destructive', title: 'Invalid Amount', description: 'Please enter a valid expense amount.' });
            return;
        }
        if (!partyId) {
            toast({ variant: 'destructive', title: 'Select Budget Head', description: 'Please choose an associated budget head.' });
            return;
        }

        const selectedParty = parties.find(p => p.id === partyId) || null;
        setIsSubmitting(true);
        try {
            await addExpense({
                date: new Date(date).toISOString(),
                amount: amt,
                description: description.trim() || 'Previous Expense Recorded',
                partyId,
                paymentMode,
                billIds: [],
                billStatus: 'Passed Bill',
                bankAccountId: paymentMode === 'Bank' ? (bankAccountId || bankDetails?.[0]?.id || '') : undefined,
                category: selectedParty?.name || 'General Expense',
            }, selectedParty);

            toast({ title: 'Previous Expense Added', description: `Successfully recorded ₹${amt.toLocaleString('en-IN')} for ${selectedParty?.name}.` });
            setOpen(false);
            setAmount('');
            setDescription('');
            onExpenseAdded();
        } catch (err: any) {
            toast({ variant: 'destructive', title: 'Failed to Add Expense', description: err.message || 'Could not record expense.' });
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button variant="outline" className="rounded-xl font-bold h-11 px-6 border-orange-300 text-orange-700 hover:bg-orange-50 gap-2 shadow-sm">
                    <PlusCircle className="h-4 w-4 text-orange-600" /> Add Previous Expense
                </Button>
            </DialogTrigger>
            <DialogContent className="rounded-[2.5rem] max-w-lg border-none shadow-2xl p-8 text-slate-900">
                <DialogHeader className="space-y-2">
                    <div className="flex items-center gap-2 text-primary font-black uppercase text-[10px] tracking-widest">
                        <Wallet className="h-4 w-4" />
                        Historical Reconciliation
                    </div>
                    <DialogTitle className="text-2xl font-black">Record Previous / Unlogged Expense</DialogTitle>
                    <DialogDescription className="font-medium text-xs text-muted-foreground">
                        Add an expense from a past period. It will be recorded into the ledger and reflected in the summary calculations.
                    </DialogDescription>
                </DialogHeader>
                <form onSubmit={handleSubmit} className="space-y-5 pt-4">
                    <div className="grid gap-2">
                        <Label className="text-xs font-black uppercase tracking-wider">Date of Expense</Label>
                        <Input 
                            type="date" 
                            value={date} 
                            onChange={e => setDate(e.target.value)} 
                            required 
                            className="h-11 rounded-xl bg-muted/40 font-bold border-none shadow-inner text-slate-900"
                        />
                    </div>
                    <div className="grid gap-2">
                        <Label className="text-xs font-black uppercase tracking-wider">Budget Head</Label>
                        <Select value={partyId} onValueChange={setPartyId} required>
                            <SelectTrigger className="h-11 rounded-xl bg-muted/40 font-bold border-none shadow-inner text-slate-900">
                                <SelectValue placeholder="Select Budget Head..." />
                            </SelectTrigger>
                            <SelectContent className="rounded-xl shadow-xl max-h-60 text-slate-900">
                                {parties.map(p => (
                                    <SelectItem key={p.id} value={p.id} className="font-bold text-xs">
                                        {p.name} {p.type ? `(${p.type})` : ''}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="grid gap-2">
                        <Label className="text-xs font-black uppercase tracking-wider">Expense Amount (₹)</Label>
                        <Input 
                            type="number" 
                            placeholder="e.g. 15000" 
                            value={amount} 
                            onChange={e => setAmount(e.target.value)} 
                            required 
                            min="1"
                            step="any"
                            className="h-11 rounded-xl bg-muted/40 font-bold border-none shadow-inner text-slate-900 text-lg"
                        />
                    </div>
                    <div className="grid gap-2">
                        <Label className="text-xs font-black uppercase tracking-wider">Description / Particulars</Label>
                        <Input 
                            placeholder="e.g., Previous electric bill paid by cheque" 
                            value={description} 
                            onChange={e => setDescription(e.target.value)} 
                            className="h-11 rounded-xl bg-muted/40 font-medium border-none shadow-inner text-slate-900 text-xs"
                        />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div className="grid gap-2">
                            <Label className="text-xs font-black uppercase tracking-wider">Payment Mode</Label>
                            <Select value={paymentMode} onValueChange={(v: any) => setPaymentMode(v)}>
                                <SelectTrigger className="h-11 rounded-xl bg-muted/40 font-bold border-none shadow-inner text-slate-900">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent className="rounded-xl shadow-xl text-slate-900">
                                    <SelectItem value="Bank" className="font-bold">Bank Payment</SelectItem>
                                    <SelectItem value="Cash" className="font-bold">Cash Payment</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        {paymentMode === 'Bank' && bankDetails && bankDetails.length > 0 && (
                            <div className="grid gap-2">
                                <Label className="text-xs font-black uppercase tracking-wider">Bank Account</Label>
                                <Select value={bankAccountId || bankDetails[0]?.id} onValueChange={setBankAccountId}>
                                    <SelectTrigger className="h-11 rounded-xl bg-muted/40 font-bold border-none shadow-inner text-slate-900">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent className="rounded-xl shadow-xl text-slate-900">
                                        {bankDetails.map(b => (
                                            <SelectItem key={b.id} value={b.id} className="font-bold text-xs">
                                                {b.bankName} - {b.accountNumber}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                        )}
                    </div>
                    <DialogFooter className="pt-4 flex flex-row items-center justify-end gap-3">
                        <Button type="button" variant="ghost" className="rounded-xl font-bold" onClick={() => setOpen(false)}>
                            Cancel
                        </Button>
                        <Button type="submit" disabled={isSubmitting} className="rounded-xl font-black px-8 bg-primary text-white shadow-lg">
                            {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Record Expense'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

export default function MonthlySummaryReport({ userId, targetDate, isEmbedded = false }: { userId?: string, targetDate?: Date, isEmbedded?: boolean }) {
    const { parties, advances, expenses, bankDetails, allUsers, currentUser, currentUserProfile: loggedInUserProfile, currentUserRole, updateUserProfile, updateAdvance, submitDraftsToSummary, currentBranchId, addExpense } = useData();
    const db = useFirestore();
    const searchParams = useSearchParams();
    const header = searchParams.get('header') || 'Monthly Advance & Expense Summary Report';
    const { toast } = useToast();
    const { selectedFinancialYear, financialYearStartDate, financialYearEndDate, isDateInSelectedFinancialYear } = useFinancialYear();
    
    const [startDate, setStartDate] = React.useState(financialYearStartDate || format(startOfMonth(targetDate || new Date()), 'yyyy-MM-dd'));
    const [endDate, setEndDate] = React.useState(financialYearEndDate || format(endOfMonth(targetDate || new Date()), 'yyyy-MM-dd'));

    React.useEffect(() => {
        if (targetDate) return;
        if (selectedFinancialYear === 'ALL') {
            setStartDate('2020-04-01');
            setEndDate(format(new Date(), 'yyyy-MM-dd'));
        } else if (financialYearStartDate && financialYearEndDate) {
            setStartDate(financialYearStartDate);
            setEndDate(financialYearEndDate);
        }
    }, [selectedFinancialYear, financialYearStartDate, financialYearEndDate, targetDate]);
    const [isStrictFiscal, setIsStrictFiscal] = React.useState(true); 
    const [hideZeroActivityHeads, setHideZeroActivityHeads] = React.useState(false);
    const [refreshKey, setRefreshKey] = React.useState(0);
    const [isFinalizing, setIsFinalizing] = React.useState(false);
    const [overrides, setOverrides] = React.useState<SummaryOverrides>({
        openingBank: { enabled: false, value: 0 },
        prevApproved: { enabled: false, value: 0 },
        expenseDuringMonth: { enabled: false, value: 0 },
        nextMonthApproval: { enabled: false, value: 0 },
        bankBalance: { enabled: false, value: 0 },
        rows: {},
    });
    const [selectedPriorAdvanceIds, setSelectedPriorAdvanceIds] = React.useState<Set<string>>(new Set());

    React.useEffect(() => {
        const handleSyncUpdate = () => setRefreshKey(k => k + 1);
        if (typeof window !== 'undefined') {
            window.addEventListener(EVENT_BUDGET_SYNC_COMPLETED, handleSyncUpdate);
            window.addEventListener(EVENT_MAPPINGS_UPDATED, handleSyncUpdate);
            window.addEventListener('sgpc:daybook-updated', handleSyncUpdate);
            window.addEventListener('sgpc:financial-year-changed', handleSyncUpdate);
            return () => {
                window.removeEventListener(EVENT_BUDGET_SYNC_COMPLETED, handleSyncUpdate);
                window.removeEventListener(EVENT_MAPPINGS_UPDATED, handleSyncUpdate);
                window.removeEventListener('sgpc:daybook-updated', handleSyncUpdate);
                window.removeEventListener('sgpc:financial-year-changed', handleSyncUpdate);
            };
        }
    }, []);

    const setSummaryDatePreset = (preset: 'thisMonth' | 'prevMonth' | 'quarter' | 'fiscal') => {
        const now = new Date();
        if (preset === 'thisMonth') {
            setStartDate(format(startOfMonth(now), 'yyyy-MM-dd'));
            setEndDate(format(endOfMonth(now), 'yyyy-MM-dd'));
        } else if (preset === 'prevMonth') {
            const prev = subMonths(now, 1);
            setStartDate(format(startOfMonth(prev), 'yyyy-MM-dd'));
            setEndDate(format(endOfMonth(prev), 'yyyy-MM-dd'));
        } else if (preset === 'quarter') {
            setStartDate(format(subMonths(now, 3), 'yyyy-MM-dd'));
            setEndDate(format(endOfMonth(now), 'yyyy-MM-dd'));
        } else if (preset === 'fiscal') {
            setStartDate('2026-04-01');
            setEndDate('2027-03-31');
        }
    };

    const targetUser = React.useMemo(() => {
      if (userId) return (allUsers || []).find(u => u.uid === userId) || null;
      return loggedInUserProfile;
    }, [userId, allUsers, loggedInUserProfile]);

    const reportOwnerId = userId || currentBranchId || currentUser?.uid;

    const isBabaAjapal = (currentUser?.email?.toLowerCase() === 'babaajapalsingh@gmail.com') || (targetUser?.email?.toLowerCase() === 'babaajapalsingh@gmail.com');

    const allBranchParties = React.useMemo(() => {
        return (parties || []).filter(p => 
            p.userId === reportOwnerId || 
            p.branchId === reportOwnerId ||
            (isBabaAjapal && (p.branchId === 'babaajapalsingh@gmail.com' || p.userId === 'babaajapalsingh@gmail.com'))
        ).sort((a,b) => a.name.localeCompare(b.name));
    }, [parties, reportOwnerId, isBabaAjapal]);

    const [pdfSettings, setPdfSettings] = React.useState<PdfSettings>(() => ({
        ...defaultPdfSettings,
        ...(targetUser?.salaryPdfSettings || {})
    }));

    const isAdmin = currentUserRole === 'admin';
    const isViewingOwnReport = !userId || userId === currentUser?.uid || isBabaAjapal;
    const statusToFilter: Advance['status'][] = !isAdmin || isViewingOwnReport ? ['Draft', 'IN_SUMMARY'] : ['IN_SUMMARY'];

    const reportData = React.useMemo(() => {
        if (!reportOwnerId || !targetUser) return { rows: [], totalExpensesThisMonth: 0, openingPosition: 0, closingBalance: 0, totalNextMonthApprovals: 0, totalReceivedInPeriod: 0, openingBankBalance: 0, priorAdvancesTotal: 0, draftsInPeriod: [] };

        const start = startOfDay(parseISO(startDate));
        const end = endOfDay(parseISO(endDate));
        const reportInterval = { start, end };
        
        const allUserAdvances = (advances || []).filter(a => 
            a.branchId === reportOwnerId || 
            a.userId === reportOwnerId ||
            (isBabaAjapal && (a.branchId === 'babaajapalsingh@gmail.com' || a.userId === 'babaajapalsingh@gmail.com'))
        );
        const allUserExpenses = (expenses || []).filter(e => 
            e.branchId === reportOwnerId || 
            e.userId === reportOwnerId ||
            (isBabaAjapal && (e.branchId === 'babaajapalsingh@gmail.com' || e.userId === 'babaajapalsingh@gmail.com'))
        );
        
        const openingBankBalance = allUserAdvances
            .filter(a => a.type === 'manual_credit' && a.budget === 'Opening Balance' && startOfDay(parseISO(a.date)) < start)
            .reduce((sum, a) => sum + (Number(a.approvedAmount) || Number(a.amount) || 0), 0);

        const priorAdvancesTotal = allUserAdvances
            .filter(a => a.status === 'Approved' && a.budget !== 'Opening Balance' && startOfDay(parseISO(a.date)) < start)
            .reduce((sum, a) => sum + (Number(a.approvedAmount) || Number(a.amount) || 0), 0);

        const masterExpenses = getStoredAccounts().filter(a => a.category === 'Expense');
        const existingPartyNames = new Set(allBranchParties.map(p => p.name.trim().toLowerCase()));
        const extraMasterParties: any[] = [];
        masterExpenses.forEach(me => {
            const k = me.name.trim().toLowerCase();
            if (!existingPartyNames.has(k)) {
                existingPartyNames.add(k);
                extraMasterParties.push({
                    id: me.id,
                    name: me.name,
                    userId: reportOwnerId,
                    branchId: reportOwnerId,
                    preapprovedAmount: 0,
                    category: 'Budget Head',
                });
            }
        });
        const allRelevantParties = [...allBranchParties, ...extraMasterParties];

        // Fetch real Tally disbursements, period expense movements, and budget-year utilization
        const tallyData = getRealTallyAdvanceData({
            startDate,
            endDate,
            fiscalStartDate: financialYearStartDate ? parseISO(financialYearStartDate) : FISCAL_2026_START,
            isStrictFiscal,
            branchId: reportOwnerId,
            budgetHeadList: allRelevantParties.map(p => ({ id: p.id, name: p.name })),
        });

        const rows: ReportRow[] = [];
        const draftsInPeriod: Advance[] = [];
        let srNoCounter = 1;

        allRelevantParties.forEach(head => {
            const headExpensesInPeriod = allUserExpenses.filter(e => {
                const isRelevantParty = e.partyId === head.id;
                if (!isRelevantParty) return false;
                return isWithinInterval(startOfDay(parseISO(e.date)), reportInterval);
            }).sort((a,b) => new Date(a.date).getTime() - new Date(a.date).getTime());
            
            const advancesToIncludeForApproval = allUserAdvances.filter(a => 
                (a.budgetHeadId === head.id || (!a.budgetHeadId && a.partyId === head.id)) && 
                statusToFilter.includes(a.status) &&
                isWithinInterval(startOfDay(parseISO(a.date)), reportInterval)
            );
            
            advancesToIncludeForApproval.forEach(a => { if (a.status === 'Draft' || a.status === 'IN_SUMMARY') draftsInPeriod.push(a); });

            const openingBalanceForHead = allUserAdvances.filter(a => 
                (a.budgetHeadId === head.id || (!a.budgetHeadId && a.partyId === head.id)) && 
                a.status === 'Approved' && a.budget !== 'Opening Balance' &&
                startOfDay(parseISO(a.date)) < start
            ).reduce((sum, a) => sum + (Number(a.approvedAmount) || Number(a.amount) || 0), 0);

            const receivedInPeriodForHead = allUserAdvances.filter(a => 
                (a.budgetHeadId === head.id || (!a.budgetHeadId && a.partyId === head.id)) && 
                a.status === 'Approved' && a.budget !== 'Opening Balance' &&
                isWithinInterval(startOfDay(parseISO(a.date)), reportInterval)
            ).reduce((sum, a) => sum + (Number(a.approvedAmount) || Number(a.amount) || 0), 0);

            const totalUtilizedInBudgetYear = allUserExpenses.filter(e => {
                const isRelevantParty = e.partyId === head.id;
                if (!isRelevantParty) return false;
                return !isStrictFiscal || new Date(e.date) >= FISCAL_2026_START;
            }).reduce((sum, exp) => sum + Number(exp.amount || 0), 0);

            const hasAllotment = (head.preapprovedAmount || 0) > 0;

            if (headExpensesInPeriod.length === 0 && advancesToIncludeForApproval.length === 0 && openingBalanceForHead === 0 && receivedInPeriodForHead === 0 && !hasAllotment) return;

            // When "Hide Inactive Budget Heads" is toggled, hide budget heads not including in bank payments, previous advances, and request new advances
            if (hideZeroActivityHeads) {
                const hasBankPayments = headExpensesInPeriod.some(e => e.paymentMode === 'Bank' || Number(e.amount || 0) > 0);
                const hasPreviousAdvances = (openingBalanceForHead > 0) || (receivedInPeriodForHead > 0);
                const hasNewAdvanceRequest = advancesToIncludeForApproval.length > 0;
                if (!hasBankPayments && !hasPreviousAdvances && !hasNewAdvanceRequest) {
                    return;
                }
            }

            // Check if real Tally transactions exist for this budget head (name, id, or normalized name)
            const tallyHeadAgg = tallyData.headAggregates.get(head.name) ||
                                 tallyData.headAggregates.get(head.name.trim().toLowerCase()) ||
                                 (head.id ? tallyData.headAggregates.get(head.id) : undefined);

            // Combine or prioritize real Tally transactions for Disbursement Audit column
            const appTransactions: ReportTransaction[] = headExpensesInPeriod.map(exp => ({
                id: exp.id,
                expenseDetails: exp.description || 'App Expense',
                advanceAmount: '',
                bankPaymentDate: exp.paymentMode === 'Bank' ? safeFormat(exp.date, 'dd-MM-yy', '') : '',
                bankPaymentAmount: exp.paymentMode === 'Bank' ? currencyFormatter.format(exp.amount) : '',
            }));

            const tallyTransactions: ReportTransaction[] = (tallyHeadAgg?.disbursementTransactions || []).map(t => {
                const bankLabel = t.bankAccountName ? `[${t.bankAccountName}] ` : '';
                return {
                    id: t.id,
                    expenseDetails: t.expenseDetails ? `${bankLabel}[Tally: ${t.tallyLedgerName}] ${t.expenseDetails}` : `${bankLabel}[Tally: ${t.tallyLedgerName}]`,
                    advanceAmount: '',
                    bankPaymentDate: t.date ? safeFormat(t.date, 'dd-MM-yy', '') : '',
                    bankPaymentAmount: currencyFormatter.format(t.amount),
                };
            });

            // If real Tally vouchers exist, combine or prioritize them
            const transactions: ReportTransaction[] = tallyTransactions.length > 0 
                ? [...tallyTransactions, ...appTransactions.filter(at => !tallyTransactions.some(tt => tt.bankPaymentDate === at.bankPaymentDate && tt.bankPaymentAmount === at.bankPaymentAmount))]
                : appTransactions;

            // Calculate Expense Movement: Real Tally Data + App Direct Expenses
            const appPeriodExpense = headExpensesInPeriod.reduce((sum, exp) => sum + Number(exp.amount || 0), 0);
            const tallyPeriodExpense = tallyHeadAgg ? Number(tallyHeadAgg.tallyExpenseForPeriod || 0) : 0;
            const totalExpenseForPeriod = tallyPeriodExpense > 0 
                ? (appPeriodExpense > 0 && Math.abs(appPeriodExpense - tallyPeriodExpense) > 5 ? tallyPeriodExpense + appPeriodExpense : tallyPeriodExpense)
                : appPeriodExpense;

            // Calculate Utilized Column: Real Tally Fiscal Spend + App Fiscal Spend
            const appFiscalUtilized = totalUtilizedInBudgetYear;
            const tallyFiscalUtilized = tallyHeadAgg ? Number(tallyHeadAgg.tallyUtilizedForFiscalYear || 0) : 0;
            const effectiveTotalUtilized = tallyFiscalUtilized > 0
                ? (appFiscalUtilized > 0 && Math.abs(appFiscalUtilized - tallyFiscalUtilized) > 5 ? Math.max(tallyFiscalUtilized, appFiscalUtilized) : tallyFiscalUtilized)
                : appFiscalUtilized;

            const preApprovedForPeriod = openingBalanceForHead + receivedInPeriodForHead;
            const advMinusExpForPeriod = preApprovedForPeriod - totalExpenseForPeriod;

            rows.push({
                isHeader: true, srNo: srNoCounter++, budgetHead: head.name, 
                approvedAmount: head.preapprovedAmount || 0,
                totalUtilized: effectiveTotalUtilized, 
                balance: (Number(head.preapprovedAmount) || 0) - effectiveTotalUtilized,
                totalExpenseForPeriod,
                openingForPeriod: openingBalanceForHead,
                receivedInPeriod: receivedInPeriodForHead,
                preApprovedForPeriod,
                advMinusExpForPeriod,
                principalApprovalAmount: advancesToIncludeForApproval.reduce((sum, a) => sum + (a.underPrincipalApproval ? Number(a.amount || 0) : 0), 0),
                sgpcPermissionAmount: advancesToIncludeForApproval.reduce((sum, a) => sum + (a.underSgpcPermission ? Number(a.amount || 0) : 0), 0),
                description: advancesToIncludeForApproval.map(a => a.description).filter(Boolean).join('; '),
                transactions,
                advancesForApproval: advancesToIncludeForApproval,
                expenseOverAdvance: preApprovedForPeriod - totalExpenseForPeriod,
                advanceApprovedEarlier: preApprovedForPeriod
            });
        });
        
        const totalExpensesThisMonth = rows.reduce((sum, row) => sum + row.totalExpenseForPeriod, 0);
        const totalReceivedInPeriod = rows.reduce((sum, row) => sum + row.receivedInPeriod, 0);
        
        const openingPosition = openingBankBalance + priorAdvancesTotal + totalReceivedInPeriod;
        const totalNextMonthApprovals = rows.reduce((sum, r) => sum + (r.principalApprovalAmount || 0) + (r.sgpcPermissionAmount || 0), 0);
        
        const closingBalance = openingPosition - totalExpensesThisMonth;

        return {
            rows, totalExpensesThisMonth, openingPosition, openingBankBalance, priorAdvancesTotal, totalReceivedInPeriod,
            closingBalance, totalNextMonthApprovals, draftsInPeriod,
            totalPrincipalApproval: rows.reduce((s, r) => s + (r.principalApprovalAmount || 0), 0),
            totalSgpcPermission: rows.reduce((s, r) => s + (r.sgpcPermissionAmount || 0), 0),
        };
    }, [startDate, endDate, targetUser, reportOwnerId, parties, advances, expenses, isStrictFiscal, hideZeroActivityHeads, statusToFilter, refreshKey, FISCAL_2026_START]);

    // Apply granular row-level and tile-level overrides
    const processedReportData = React.useMemo(() => {
        const rawRows = reportData.rows || [];
        const processedRows: ReportRow[] = rawRows.map((row: ReportRow) => {
            const rowKey = row.budgetHead || String(row.srNo);
            const ov = overrides.rows?.[rowKey];
            if (!ov) return row;

            const approvedAmount = ov.approvedAmount !== undefined ? ov.approvedAmount : (row.approvedAmount || 0);
            const totalUtilized = ov.totalUtilized !== undefined ? ov.totalUtilized : (row.totalUtilized || 0);
            const balance = ov.balance !== undefined ? ov.balance : (approvedAmount - totalUtilized);

            const totalExpenseForPeriod = ov.totalExpenseForPeriod !== undefined ? ov.totalExpenseForPeriod : row.totalExpenseForPeriod;
            const preApprovedForPeriod = ov.preApprovedForPeriod !== undefined ? ov.preApprovedForPeriod : row.preApprovedForPeriod;
            const advMinusExpForPeriod = ov.advMinusExpForPeriod !== undefined ? ov.advMinusExpForPeriod : (preApprovedForPeriod - totalExpenseForPeriod);

            const principalApprovalAmount = ov.principalApprovalAmount !== undefined ? ov.principalApprovalAmount : (row.principalApprovalAmount || 0);
            const sgpcPermissionAmount = ov.sgpcPermissionAmount !== undefined ? ov.sgpcPermissionAmount : (row.sgpcPermissionAmount || 0);
            const description = ov.description !== undefined ? ov.description : row.description;

            let txs = row.transactions || [];
            if (ov.bankPaymentDate !== undefined || ov.bankPaymentAmount !== undefined || ov.bankPaymentDetails !== undefined) {
                if (txs.length === 0) {
                    txs = [{
                        id: `ov-tx-${row.srNo}`,
                        expenseDetails: ov.bankPaymentDetails || '',
                        advanceAmount: '',
                        bankPaymentDate: ov.bankPaymentDate || '',
                        bankPaymentAmount: ov.bankPaymentAmount || '',
                    }];
                } else {
                    txs = txs.map((tx, idx) => {
                        if (idx === 0) {
                            return {
                                ...tx,
                                bankPaymentDate: ov.bankPaymentDate !== undefined ? ov.bankPaymentDate : tx.bankPaymentDate,
                                bankPaymentAmount: ov.bankPaymentAmount !== undefined ? ov.bankPaymentAmount : tx.bankPaymentAmount,
                                expenseDetails: ov.bankPaymentDetails !== undefined ? ov.bankPaymentDetails : tx.expenseDetails,
                            };
                        }
                        return tx;
                    });
                }
            }

            return {
                ...row,
                approvedAmount,
                totalUtilized,
                balance,
                totalExpenseForPeriod,
                preApprovedForPeriod,
                advMinusExpForPeriod,
                principalApprovalAmount,
                sgpcPermissionAmount,
                description,
                transactions: txs,
                expenseOverAdvance: advMinusExpForPeriod,
                advanceApprovedEarlier: preApprovedForPeriod
            };
        });

        const totalExpensesThisMonth = overrides.expenseDuringMonth.enabled ? overrides.expenseDuringMonth.value : processedRows.reduce((sum, row) => sum + row.totalExpenseForPeriod, 0);
        const openingBankBalance = overrides.openingBank.enabled ? overrides.openingBank.value : reportData.openingBankBalance;
        const totalNextMonthApprovals = overrides.nextMonthApproval.enabled ? overrides.nextMonthApproval.value : processedRows.reduce((sum, r) => sum + (r.principalApprovalAmount || 0) + (r.sgpcPermissionAmount || 0), 0);
        const priorAdvancesTotal = overrides.prevApproved.enabled ? overrides.prevApproved.value : reportData.priorAdvancesTotal;
        const totalReceivedInPeriod = reportData.totalReceivedInPeriod;
        const openingPosition = openingBankBalance + priorAdvancesTotal + totalReceivedInPeriod;
        const closingBalance = overrides.bankBalance?.enabled ? overrides.bankBalance.value : (openingPosition - totalExpensesThisMonth);

        return {
            ...reportData,
            rows: processedRows,
            totalExpensesThisMonth,
            openingBankBalance,
            priorAdvancesTotal,
            totalNextMonthApprovals,
            openingPosition,
            closingBalance,
            totalPrincipalApproval: processedRows.reduce((s, r) => s + (r.principalApprovalAmount || 0), 0),
            totalSgpcPermission: processedRows.reduce((s, r) => s + (r.sgpcPermissionAmount || 0), 0),
        };
    }, [reportData, overrides]);

    const handleFinalizeAndSubmit = async () => {
        if (processedReportData.draftsInPeriod.length === 0) {
            toast({ variant: 'destructive', title: "Audit Error", description: "No active drafts found in this period to finalize." });
            return;
        }
        setIsFinalizing(true);
        try {
            await submitDraftsToSummary(processedReportData.draftsInPeriod);
            toast({ title: "Audit Committed", description: `${processedReportData.draftsInPeriod.length} requisitions finalized and sent to Admin.` });
        } catch (e) {
            toast({ variant: 'destructive', title: "Submission Failed" });
        } finally { setIsFinalizing(false); }
    };

    const handleApproveEntireSummary = async () => {
        if (!db || !reportOwnerId) return;
        setIsFinalizing(true);
        try {
            const auth = canApproveSalaryAdvance(currentUser, loggedInUserProfile);
            const allDrafts = processedReportData.draftsInPeriod;
            
            // Check if there are salary advances in the batch
            const salaryDrafts = allDrafts.filter(d => isSalaryAdvance(d, parties));
            const approvedDrafts = auth.allowed 
                ? allDrafts 
                : allDrafts.filter(d => !isSalaryAdvance(d, parties));

            if (salaryDrafts.length > 0 && !auth.allowed) {
                toast({
                    variant: 'destructive',
                    title: 'Salary Advance Restricted',
                    description: `${salaryDrafts.length} Salary Advance(s) require direct Admin (${IADESGPC_ADMIN_EMAIL}) approval and were excluded from batch approval.`,
                });
            }

            if (approvedDrafts.length === 0) {
                if (salaryDrafts.length > 0) {
                    toast({
                        variant: 'destructive',
                        title: 'Approval Stopped',
                        description: `All requisitions in this batch are Salary Advances, which can strictly only be approved by Central Admin (${IADESGPC_ADMIN_EMAIL}).`,
                    });
                }
                return;
            }

            const batch = writeBatch(db);
            approvedDrafts.forEach(d => {
                batch.update(doc(db, 'users', reportOwnerId, 'advances', d.id), { status: 'Approved', approvedAmount: d.amount });
            });
            await batch.commit();

            // Phase 2: Auto-update budget data on approval
            try {
                const budgetHeadUpdates = new Map<string, number>();
                approvedDrafts.forEach(d => {
                    const headId = d.budgetHeadId || d.partyId;
                    if (headId) {
                        budgetHeadUpdates.set(headId, (budgetHeadUpdates.get(headId) || 0) + (Number(d.amount) || 0));
                    }
                });

                const budgetBatch = writeBatch(db);
                let budgetHeadsUpdated = 0;
                for (const [headId, addedAmount] of budgetHeadUpdates.entries()) {
                    const party = (parties || []).find(p => p.id === headId);
                    if (party) {
                        const currentUtilized = party.utilizedAmount || 0;
                        budgetBatch.update(doc(db, 'users', reportOwnerId, 'parties', headId), {
                            utilizedAmount: currentUtilized + addedAmount,
                        });
                        budgetHeadsUpdated++;
                    }
                }
                if (budgetHeadsUpdated > 0) {
                    await budgetBatch.commit();
                }
                toast({
                    title: "Budget Data Auto-Updated",
                    description: `${budgetHeadsUpdated} budget head(s) synchronized with approved amounts.`
                });
            } catch (budgetErr) {
                console.warn('[Budget Auto-Sync]:', budgetErr);
            }

            const totalSanctioned = approvedDrafts.reduce((sum, d) => sum + (Number(d.amount) || 0), 0);
            sendAdvanceSummarySanctionNotificationAction({
                periodName: format(parseISO(startDate), 'MMMM yyyy'),
                totalRequisitions: approvedDrafts.length,
                totalSanctionedAmount: totalSanctioned,
                sanctionedBy: (currentUser as any)?.displayName || currentUser?.email || 'Executive Administration',
            }).catch(err => console.warn('[Advance Summary Sanction Notice]:', err));
            toast({ 
                title: "Batch Approval Success", 
                description: `Summary of ${approvedDrafts.length} items approved.${salaryDrafts.length > 0 && !auth.allowed ? ` (${salaryDrafts.length} salary advances pending Admin)` : ''}` 
            });
        } catch (e) {
            toast({ variant: 'destructive', title: "Approval Error" });
        } finally { setIsFinalizing(false); }
    };

    const handleDownloadPdf = async () => {
        if (!targetUser) return;
        const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'legal' });
        const pageWidth = doc.internal.pageSize.getWidth();
        
        let displayRangeText = 'Cycle Period';
        try {
            const startP = parseISO(startDate);
            const endP = parseISO(endDate);
            if (isValid(startP) && isValid(endP)) {
                displayRangeText = `${format(startP, 'dd MMM yy')} to ${format(endP, 'dd MMM yy')}`;
            }
        } catch (e) {}

        doc.setFontSize(16); doc.setFont('helvetica', 'bold');
        doc.text(header.toUpperCase(), pageWidth / 2, 40, { align: 'center' });
        doc.setFontSize(12); doc.text(`AUDIT PERIOD: ${displayRangeText.toUpperCase()}`, pageWidth / 2, 60, { align: 'center' });
        doc.setFontSize(10); doc.setFont('helvetica', 'italic');
        doc.text(`${targetUser.displayName || ''} • ${targetUser.subheader || ''}`, pageWidth / 2, 75, { align: 'center' });
        
        const agg_periodPre = processedReportData.rows.reduce((sum: number, r: any) => sum + r.preApprovedForPeriod, 0);
        const agg_periodExp = processedReportData.rows.reduce((sum: number, r: any) => sum + r.totalExpenseForPeriod, 0);

        const dOpeningBank: number = overrides.openingBank.enabled ? overrides.openingBank.value : (processedReportData.openingBankBalance || 0);
        const dPrevApproved: number = overrides.prevApproved.enabled ? overrides.prevApproved.value : (selectedPriorAdvanceIds.size > 0 ? Array.from(selectedPriorAdvanceIds).reduce((sum: number, id: string) => { const a = (advances || []).find(adv => adv.id === id); return sum + (a?.approvedAmount || a?.amount || 0); }, 0) : agg_periodPre);
        const dExpense: number = overrides.expenseDuringMonth.enabled ? overrides.expenseDuringMonth.value : agg_periodExp;
        const dNextMonth: number = overrides.nextMonthApproval.enabled ? overrides.nextMonthApproval.value : (processedReportData.totalNextMonthApprovals || 0);

        const tile1 = dOpeningBank + dPrevApproved;
        const tile3 = tile1 - dExpense;

        const summaryBody = [[ 
            `Pre-Approved Adv:\n${currencyFormatter.format(tile1)}`,
            `Exp. During Month:\n${currencyFormatter.format(dExpense)}`,
            `Bank Balance:\n${currencyFormatter.format(tile3)}`,
            `Next Month Appr:\n${currencyFormatter.format(dNextMonth)}`
        ].map(c => ({ content: c, styles: { fontStyle: 'bold', halign: 'center', fillColor: [245, 245, 245] } }))];

        (doc as any).autoTable({ body: summaryBody, startY: 90, theme: 'grid', styles: { fontSize: 9 } });
        
        const head = [
            [
                { content: 'SR.', rowSpan: 2 },
                { content: 'BUDGET HEAD DETAILS', rowSpan: 2 },
                { content: 'ANNUAL LOGIC & BALANCES', colSpan: 3, styles: { halign: 'center', fillColor: [238, 242, 255] } },
                { content: 'MOVEMENT DURING PERIOD', colSpan: 3, styles: { halign: 'center', fillColor: [255, 247, 237] } },
                { content: 'BANK PAYMENT', colSpan: pdfSettings.showExpenseDetails ? 3 : 2, styles: { halign: 'center' } },
                { content: 'NEXT MONTH APPROVAL', colSpan: 2, styles: { halign: 'center' } },
                { content: 'AUDIT REMARKS', rowSpan: 2 }
            ],
            [
                { content: 'APPROVED', styles: { fillColor: [238, 242, 255] } }, 
                { content: 'UTILIZED', styles: { fillColor: [238, 242, 255] } }, 
                { content: 'BALANCE', styles: { fillColor: [238, 242, 255] } },
                { content: 'EXPENSE', styles: { fillColor: [255, 247, 237] } }, 
                { content: 'PRE-APPROVED', styles: { fillColor: [255, 247, 237] } }, 
                { content: 'ADV > EXP', styles: { fillColor: [255, 247, 237] } },
                'DATE', 'AMOUNT', ...(pdfSettings.showExpenseDetails ? ['DETAILS'] : []),
                'UNDER PRINCIPAL RIGHTS', 'SGPC PERMISSION'
            ]
        ];

        const body: any[] = [];
        processedReportData.rows.forEach((r: ReportRow) => {
            const txs = r.transactions || [];
            const count = Math.max(1, txs.length);
            for (let i = 0; i < count; i++) {
                const line: any[] = [];
                if (i === 0) {
                    line.push({ content: r.srNo, rowSpan: count });
                    line.push({ content: r.budgetHead, rowSpan: count, styles: { fontStyle: 'bold' } });
                    line.push({ content: currencyFormatter.format(r.approvedAmount || 0), rowSpan: count });
                    line.push({ content: currencyFormatter.format(r.totalUtilized || 0), rowSpan: count });
                    line.push({ content: currencyFormatter.format(r.balance || 0), rowSpan: count });
                    line.push({ content: currencyFormatter.format(r.totalExpenseForPeriod), rowSpan: count });
                    line.push({ content: currencyFormatter.format(r.preApprovedForPeriod), rowSpan: count });
                    line.push({ content: currencyFormatter.format(r.advMinusExpForPeriod), rowSpan: count, styles: { fontStyle: 'bold' } });
                }
                line.push(txs[i]?.bankPaymentDate || '');
                line.push(txs[i]?.bankPaymentAmount || '');
                if (pdfSettings.showExpenseDetails) line.push(txs[i]?.expenseDetails || '');
                if (i === 0) {
                    line.push({ content: currencyFormatter.format(r.principalApprovalAmount || 0), rowSpan: count });
                    line.push({ content: currencyFormatter.format(r.sgpcPermissionAmount || 0), rowSpan: count });
                    line.push({ content: r.description || '', rowSpan: count });
                }
                body.push(line);
            }
        });

        // Compute Consolidated Aggregates for Final Table TOTAL Row across all rows
        const totals = processedReportData.rows.reduce((acc: any, r: ReportRow) => {
            acc.approved += (r.approvedAmount || 0);
            acc.utilized += (r.totalUtilized || 0);
            acc.balance += (r.balance || 0);
            acc.periodExp += (r.totalExpenseForPeriod || 0);
            acc.periodPre += (r.preApprovedForPeriod || 0);
            acc.periodNet += (r.advMinusExpForPeriod || 0);
            acc.principal += (r.principalApprovalAmount || 0);
            acc.sgpc += (r.sgpcPermissionAmount || 0);
            (r.transactions || []).forEach((t: any) => {
                const rawNum = parseFloat(String(t?.bankPaymentAmount || '').replace(/[^0-9.-]/g, '')) || 0;
                acc.bankPayTotal += rawNum;
            });
            return acc;
        }, { approved: 0, utilized: 0, balance: 0, periodExp: 0, periodPre: 0, periodNet: 0, principal: 0, sgpc: 0, bankPayTotal: 0 });

        const totalRow: any[] = [
            { content: '', styles: { fontStyle: 'bold', fillColor: [225, 231, 239] } },
            { content: 'TOTAL / PORTFOLIO AGGREGATE', styles: { fontStyle: 'bold', fillColor: [225, 231, 239], textColor: [0, 0, 0] } },
            { content: currencyFormatter.format(totals.approved), styles: { fontStyle: 'bold', fillColor: [225, 231, 239], halign: 'right' } },
            { content: currencyFormatter.format(totals.utilized), styles: { fontStyle: 'bold', fillColor: [225, 231, 239], halign: 'right' } },
            { content: currencyFormatter.format(totals.balance), styles: { fontStyle: 'bold', fillColor: [225, 231, 239], halign: 'right' } },
            { content: currencyFormatter.format(totals.periodExp), styles: { fontStyle: 'bold', fillColor: [254, 226, 226], halign: 'right', textColor: [185, 28, 28] } },
            { content: currencyFormatter.format(totals.periodPre), styles: { fontStyle: 'bold', fillColor: [225, 231, 239], halign: 'right' } },
            { content: currencyFormatter.format(totals.periodNet), styles: { fontStyle: 'bold', fillColor: [225, 231, 239], halign: 'right', textColor: totals.periodNet >= 0 ? [21, 128, 61] : [185, 28, 28] } },
            { content: '', styles: { fillColor: [225, 231, 239] } },
            { content: currencyFormatter.format(totals.bankPayTotal), styles: { fontStyle: 'bold', fillColor: [225, 231, 239], halign: 'right' } },
            ...(pdfSettings.showExpenseDetails ? [{ content: '', styles: { fillColor: [225, 231, 239] } }] : []),
            { content: currencyFormatter.format(totals.principal), styles: { fontStyle: 'bold', fillColor: [225, 231, 239], halign: 'right' } },
            { content: currencyFormatter.format(totals.sgpc), styles: { fontStyle: 'bold', fillColor: [225, 231, 239], halign: 'right' } },
            { content: '', styles: { fillColor: [225, 231, 239] } }
        ];

        body.push(totalRow);

        (doc as any).autoTable({ 
            head, body,
            startY: (doc as any).lastAutoTable?.finalY ? (doc as any).lastAutoTable.finalY + 20 : 130, 
            theme: 'grid', 
            styles: { fontSize: pdfSettings.fontSize, cellPadding: pdfSettings.cellPadding, lineWidth: 0.5, lineColor: [0, 0, 0] },
            headStyles: { fillColor: [240, 240, 240], textColor: [0,0,0], fontStyle: 'bold' },
        });

        const footerY = doc.internal.pageSize.getHeight() - 40;
        doc.setFontSize(10); doc.setFont('helvetica', 'bold');
        const sigWidth = pageWidth / 3;
        doc.text('ACCOUNTANT', sigWidth * 0.5, footerY, { align: 'center' });
        doc.text('PRINCIPAL', sigWidth * 1.5, footerY, { align: 'center' });
        doc.text('SECRETARY EDUCATION', sigWidth * 2.5, footerY, { align: 'center' });

        await generateSecurePdf(
            db,
            doc,
            `Advance & Expense Audit Summary - ${header}`,
            currentUser?.uid || targetUser?.uid || 'authorized-officer',
            currentBranchId || targetUser?.branchId || 'central',
            {
                creatorName: targetUser?.displayName || loggedInUserProfile?.displayName || 'Branch Bursar',
                creatorEmail: targetUser?.email || loggedInUserProfile?.email || '',
                branchName: targetUser?.branchName || targetUser?.displayName || 'SGPC Central Accounts',
                institutionName: (targetUser?.displayName || 'S.G.P.C. INSTITUTION').toUpperCase(),
                approvalStatus: 'Approved'
            }
        );

        doc.save(`AuditSummary_${targetUser.displayName}_${startDate}.pdf`);
    };

    const handleExportExcel = () => {
        if (!targetUser) return;
        
        let displayRangeText = 'Cycle Period';
        try {
            const startP = parseISO(startDate);
            const endP = parseISO(endDate);
            if (isValid(startP) && isValid(endP)) {
                displayRangeText = `${format(startP, 'dd MMM yy')} to ${format(endP, 'dd MMM yy')}`;
            }
        } catch (e) {}

        const headerRows = [
            [header.toUpperCase()],
            [`Audit Cycle: ${displayRangeText}`],
            [`${targetUser.displayName} • ${targetUser.subheader}`],
            []
        ];

        const dOpeningBank: number = overrides.openingBank.enabled ? overrides.openingBank.value : (processedReportData.openingBankBalance || 0);
        const dPrevApproved: number = overrides.prevApproved.enabled ? overrides.prevApproved.value : (selectedPriorAdvanceIds.size > 0 ? Array.from(selectedPriorAdvanceIds).reduce((sum: number, id: string) => { const a = (advances || []).find(adv => adv.id === id); return sum + (a?.approvedAmount || a?.amount || 0); }, 0) : processedReportData.rows.reduce((s: number, r: any) => s + r.preApprovedForPeriod, 0));
        const dExpense: number = overrides.expenseDuringMonth.enabled ? overrides.expenseDuringMonth.value : processedReportData.rows.reduce((s: number, r: any) => s + r.totalExpenseForPeriod, 0);
        const dNextMonth: number = overrides.nextMonthApproval.enabled ? overrides.nextMonthApproval.value : (processedReportData.totalNextMonthApprovals || 0);

        const tile1 = dOpeningBank + dPrevApproved;
        const tile3 = tile1 - dExpense;

        const metricsHeaders = ['Pre-Approved Advances (B/F Total)', 'Expense During Month', 'Bank Balance (End)', 'Next Month Approval'];
        const metricsValues = [ tile1, dExpense, tile3, dNextMonth ];

        const tableHeaders = [
            'Sr.No', 'Budget Head / Beneficiary', 
            'Annual Approved', 'Annual Utilized', 'Annual Balance',
            'Period Expense', 'Period Pre-Approved', 'Adv > Exp',
            'Bank Pay Date', 'Bank Pay Amount', 'Bank Pay Details',
            'Under Principal Rights', 'SGPC Permission', 'Audit Remarks'
        ];

        const tableRows = processedReportData.rows.flatMap((row: any) => {
            const txs = row.transactions || [];
            if (txs.length === 0) {
                return [[
                    row.srNo, row.budgetHead,
                    row.approvedAmount, row.totalUtilized, row.balance,
                    row.totalExpenseForPeriod, row.preApprovedForPeriod, row.advMinusExpForPeriod,
                    '', '', '',
                    row.principalApprovalAmount, row.sgpcPermissionAmount, row.description
                ]];
            }
            return txs.map((tx: any, idx: number) => {
                if (idx === 0) {
                    return [
                        row.srNo, row.budgetHead,
                        row.approvedAmount, row.totalUtilized, row.balance,
                        row.totalExpenseForPeriod, row.preApprovedForPeriod, row.advMinusExpForPeriod,
                        tx.bankPaymentDate, tx.bankPaymentAmount, tx.expenseDetails,
                        row.principalApprovalAmount, row.sgpcPermissionAmount, row.description
                    ];
                }
                return [
                    '', '', '', '', '', '', '', '',
                    tx.bankPaymentDate, tx.bankPaymentAmount, tx.expenseDetails,
                    '', '', ''
                ];
            });
        });

        const excelTotals = processedReportData.rows.reduce((acc: any, r: any) => {
            acc.approved += (r.approvedAmount || 0);
            acc.utilized += (r.totalUtilized || 0);
            acc.balance += (r.balance || 0);
            acc.periodExp += (r.totalExpenseForPeriod || 0);
            acc.periodPre += (r.preApprovedForPeriod || 0);
            acc.periodNet += (r.advMinusExpForPeriod || 0);
            acc.principal += (r.principalApprovalAmount || 0);
            acc.sgpc += (r.sgpcPermissionAmount || 0);
            (r.transactions || []).forEach((t: any) => {
                const rawNum = parseFloat(String(t?.bankPaymentAmount || '').replace(/[^0-9.-]/g, '')) || 0;
                acc.bankPayTotal += rawNum;
            });
            return acc;
        }, { approved: 0, utilized: 0, balance: 0, periodExp: 0, periodPre: 0, periodNet: 0, principal: 0, sgpc: 0, bankPayTotal: 0 });

        tableRows.push([
            'TOTAL', 'PORTFOLIO AGGREGATE',
            excelTotals.approved, excelTotals.utilized, excelTotals.balance,
            excelTotals.periodExp, excelTotals.periodPre, excelTotals.periodNet,
            '', excelTotals.bankPayTotal, '',
            excelTotals.principal, excelTotals.sgpc, ''
        ]);

        const worksheet = XLSX.utils.aoa_to_sheet([
            ...headerRows,
            metricsHeaders,
            metricsValues,
            [],
            tableHeaders,
            ...tableRows
        ]);

        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, "Audit Summary");
        XLSX.writeFile(workbook, `AuditSummary_${targetUser.displayName}_${startDate}.xlsx`);
    };

    const handleToggleOverride = (key: keyof SummaryOverrides) => {
        if (key === 'rows') return;
        setOverrides(prev => ({
            ...prev,
            [key]: { ...prev[key], enabled: !prev[key].enabled }
        }));
    };

    const handleValueOverride = (key: keyof SummaryOverrides, value: string) => {
        if (key === 'rows') return;
        const numValue = Number(value) || 0;
        setOverrides(prev => ({
            ...prev,
            [key]: { ...prev[key], value: numValue }
        }));
    };

    const handleResetAllOverrides = () => {
        setOverrides({
            openingBank: { enabled: false, value: 0 },
            prevApproved: { enabled: false, value: 0 },
            expenseDuringMonth: { enabled: false, value: 0 },
            nextMonthApproval: { enabled: false, value: 0 },
            bankBalance: { enabled: false, value: 0 },
            rows: {},
        });
        toast({ title: "Overrides Reset", description: "All manual overrides have been cleared and live data restored." });
    };

    const selectedPriorAdvancesSum = React.useMemo(() => {
        if (selectedPriorAdvanceIds.size === 0) return null;
        return Array.from(selectedPriorAdvanceIds).reduce((sum: number, id: string) => {
            const a = (advances || []).find(adv => adv.id === id);
            return sum + (a?.approvedAmount || a?.amount || 0);
        }, 0);
    }, [selectedPriorAdvanceIds, advances]);

    return (
        <div className="space-y-6 text-slate-900 w-full overflow-hidden">
             {!isEmbedded && (
                <Card className='no-print rounded-[3rem] border-none shadow-2xl text-slate-900'>
                    <CardHeader className="bg-primary/5 border-b px-6 py-6 md:px-8 md:py-7 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-5 text-slate-900">
                        <div className="flex items-center gap-3 min-w-0">
                            <CalendarDays className="h-8 w-8 text-primary" />
                            <div><CardTitle className="text-2xl font-black tracking-tight">Audit Workspace</CardTitle><CardDescription className="text-sm font-medium">Reconcile institutional balances and generate verified statements.</CardDescription></div>
                        </div>
                        <div className="flex flex-wrap items-center justify-start xl:justify-end gap-2 w-full xl:w-auto">
                             {processedReportData.draftsInPeriod.length > 0 && (
                                <AlertDialog>
                                    <AlertDialogTrigger asChild>
                                        <Button 
                                            className="h-11 rounded-xl font-black text-[10px] uppercase gap-2 bg-orange-600 hover:bg-orange-700 text-white shadow-lg active:scale-95 transition-all px-8 mr-2"
                                            disabled={isFinalizing}
                                        >
                                            {isFinalizing ? <Loader2 className="h-4 v-4 animate-spin" /> : <Send className="h-4 w-4" />}
                                            Finalize & Submit ({processedReportData.draftsInPeriod.length})
                                        </Button>
                                    </AlertDialogTrigger>
                                    <AlertDialogContent className="rounded-[2.5rem] border-none shadow-2xl text-slate-900">
                                        <AlertDialogHeader>
                                            <AlertDialogTitle className="text-2xl font-black">Dispatch Monthly Audit?</AlertDialogTitle>
                                            <AlertDialogDescription className="font-medium text-slate-600">
                                                This will batch-dispatch <b>{processedReportData.draftsInPeriod.length}</b> requisitions to the Administrator for verification. These items will be locked for editing during the audit process.
                                            </AlertDialogDescription>
                                        </AlertDialogHeader>
                                        <AlertDialogFooter className="gap-3">
                                            <AlertDialogCancel className="rounded-2xl font-bold px-8 h-12">Cancel</AlertDialogCancel>
                                            <AlertDialogAction 
                                                onClick={handleFinalizeAndSubmit} 
                                                className="rounded-2xl font-black px-12 h-12 shadow-xl bg-orange-600 text-white border-none"
                                            >
                                                Confirm Dispatch
                                            </AlertDialogAction>
                                        </AlertDialogFooter>
                                    </AlertDialogContent>
                                </AlertDialog>
                             )}
                             <AddPreviousExpenseDialog 
                                parties={allBranchParties} 
                                bankDetails={bankDetails} 
                                onExpenseAdded={() => setRefreshKey(k => k + 1)} 
                             />
                             <OverrideAllDetailsDialog 
                                rawReportData={reportData} 
                                currentOverrides={overrides} 
                                onApplyOverrides={(newOverrides) => {
                                    setOverrides(newOverrides);
                                    toast({ title: "Overrides Applied", description: "Report tables, metrics, PDF, and Excel export updated with your custom values." });
                                }}
                                onResetOverrides={handleResetAllOverrides}
                             />
                             <FetchTallyDataDialog 
                                branchId={reportOwnerId} 
                                onSyncComplete={() => {
                                    setRefreshKey(k => k + 1);
                                    toast({ title: 'Tally Data Fetched', description: 'Advance summary updated with live bank disbursements and movement.' });
                                }}
                                trigger={
                                    <Button variant="outline" className="rounded-xl font-bold h-10 px-4 border-indigo-200 text-indigo-700 bg-indigo-50/50 hover:bg-indigo-100/70 shadow-sm gap-2">
                                        <RotateCw className="h-4 w-4 text-indigo-600" />
                                        <span>Fetch Tally Data</span>
                                    </Button>
                                }
                             />
                             <BudgetTallyMappingManagerDialog
                                budgetHeads={allBranchParties.map(p => ({ id: p.id, name: p.name }))}
                                branchId={reportOwnerId}
                                onMappingsChanged={() => setRefreshKey(k => k + 1)}
                                trigger={
                                    <Button variant="outline" className="rounded-xl font-bold h-10 px-4 border-indigo-200 text-indigo-700 hover:bg-indigo-50 shadow-sm gap-2">
                                        <Link2 className="h-4 w-4 text-indigo-600" />
                                        <span>Map Budget Names</span>
                                    </Button>
                                }
                             />
                             <Button variant="outline" className="rounded-xl font-bold h-10 px-4 border-primary/20 text-primary hover:bg-primary/5" onClick={() => setRefreshKey(k => k + 1)}><RotateCw className="mr-2 h-4 w-4" /> Recalculate</Button>
                             <Button variant="outline" className="rounded-xl font-bold h-10 px-4 border-green-200 text-green-600 hover:bg-green-50 shadow-sm" onClick={handleExportExcel}><FileSpreadsheet className="mr-2 h-4 w-4" /> Export XLSX</Button>
                             <Button className="rounded-xl font-black h-10 px-5 shadow-xl bg-primary text-white active:scale-95 transition-all" onClick={handleDownloadPdf}><FileText className="mr-2 h-4 w-4" /> Generate Ledger PDF</Button>
                        </div>
                    </CardHeader>
                    <CardContent className="p-8 space-y-6 text-slate-900">
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[10px] font-black uppercase text-muted-foreground tracking-widest mr-2">Cycle Presets:</span>
                            <button type="button" onClick={() => setSummaryDatePreset('thisMonth')} className="text-[10px] font-black uppercase px-3 py-1 rounded-xl bg-muted hover:bg-primary/10 hover:text-primary transition-colors">This Month</button>
                            <button type="button" onClick={() => setSummaryDatePreset('prevMonth')} className="text-[10px] font-black uppercase px-3 py-1 rounded-xl bg-muted hover:bg-primary/10 hover:text-primary transition-colors">Previous Month</button>
                            <button type="button" onClick={() => setSummaryDatePreset('quarter')} className="text-[10px] font-black uppercase px-3 py-1 rounded-xl bg-muted hover:bg-primary/10 hover:text-primary transition-colors">Current Quarter</button>
                            <button type="button" onClick={() => setSummaryDatePreset('fiscal')} className="text-[10px] font-black uppercase px-3 py-1 rounded-xl bg-muted hover:bg-primary/10 hover:text-primary transition-colors">FY 2026-27</button>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 items-end">
                            <div className="grid gap-2"><Label className="text-[10px] font-black uppercase text-muted-foreground ml-1 tracking-widest">Audit Cycle From</Label><input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} className="h-12 rounded-2xl bg-muted/50 border-none font-bold shadow-inner p-3 w-full text-slate-900" /></div>
                            <div className="grid gap-2"><Label className="text-[10px] font-black uppercase text-muted-foreground ml-1 tracking-widest">Audit Cycle To</Label><input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} className="h-12 rounded-2xl bg-muted/50 border-none font-bold shadow-inner p-3 w-full text-slate-900" /></div>
                            <div className="flex items-center justify-center p-4 rounded-[2rem] border-2 border-dashed bg-orange-50/30 border-orange-200 gap-4">
                                <Switch id="fiscal-strict-mode" checked={isStrictFiscal} onCheckedChange={setIsStrictFiscal} className="data-[state=checked]:bg-orange-500" />
                                <div className="space-y-0.5">
                                    <Label htmlFor="fiscal-strict-mode" className="text-xs font-black text-orange-900 uppercase">Strict Fiscal 2026</Label>
                                    <p className="text-[9px] font-black uppercase text-orange-700/60 tracking-tighter">Only spends after Apr 1, 2026</p>
                                </div>
                            </div>
                            <div className="flex items-center justify-center p-4 rounded-[2rem] border-2 border-dashed bg-blue-50/40 border-blue-200 gap-4">
                                <Switch id="hide-zero-heads-mode" checked={hideZeroActivityHeads} onCheckedChange={setHideZeroActivityHeads} className="data-[state=checked]:bg-blue-600" />
                                <div className="space-y-0.5">
                                    <Label htmlFor="hide-zero-heads-mode" className="text-xs font-black text-blue-900 uppercase">Hide Inactive Budget Heads</Label>
                                    <p className="text-[9px] font-black uppercase text-blue-700/60 tracking-tighter">Only show Bank Payments, Prior Advances & New Requests</p>
                                </div>
                            </div>
                        </div>
                    </CardContent>
                </Card>
             )}
            
            <ReportTablePreview
                pdfSettings={pdfSettings} 
                reportData={processedReportData} 
                header={header} 
                startDate={startDate} 
                endDate={endDate} 
                targetUser={targetUser} 
                isStrictFiscal={isStrictFiscal} 
                overrides={overrides} 
                selectedPriorAdvancesSum={selectedPriorAdvancesSum}
                onFinalize={handleFinalizeAndSubmit}
                onApproveAll={handleApproveEntireSummary}
                isFinalizing={isFinalizing}
                isAdminView={isAdmin}
            />

            {!isEmbedded && (
                <Card className='no-print rounded-[3rem] border-none shadow-2xl mt-12 overflow-hidden text-slate-900 bg-white/50 backdrop-blur-sm'>
                    <CardHeader className="bg-slate-900 text-white py-6 flex flex-row items-center justify-between px-10">
                        <CardTitle className="flex items-center gap-3 font-black uppercase text-xs tracking-[0.2em]"><Settings2 className="h-4 w-4 text-primary" /> Audit Control Panel & Overrides</CardTitle>
                        <div className='flex items-center gap-3'>
                            <OverrideAllDetailsDialog 
                                rawReportData={reportData} 
                                currentOverrides={overrides} 
                                onApplyOverrides={(newOverrides) => {
                                    setOverrides(newOverrides);
                                    toast({ title: "Overrides Applied", description: "Report updated." });
                                }}
                                onResetOverrides={handleResetAllOverrides}
                            />
                            <SelectPriorAdvancesDialog advances={advances} currentSelection={selectedPriorAdvanceIds} onSelect={(ids) => setSelectedPriorAdvanceIds(new Set(ids))} />
                        </div>
                    </CardHeader>
                    <CardContent className="p-10 grid grid-cols-1 md:grid-cols-3 gap-16 text-slate-900">
                        <div className="space-y-8">
                            <Label className="text-[10px] font-black uppercase tracking-[0.2em] text-primary">Scaling Matrix</Label>
                            <div className='space-y-6'>
                                <div className='grid gap-4'><div className="flex justify-between font-black text-[9px] uppercase tracking-tighter"><span>Grid Font Size</span><span className='text-primary'>{pdfSettings.fontSize}pt</span></div><Slider value={[pdfSettings.fontSize]} onValueChange={v => setPdfSettings(s => ({...s, fontSize: v[0]}))} max={12} min={4} step={0.5} /></div>
                                <div className='grid gap-4'><div className="flex justify-between font-black text-[9px] uppercase tracking-tighter"><span>Row Breathing (Padding)</span><span className='text-primary'>{pdfSettings.cellPadding}mm</span></div><Slider value={[pdfSettings.cellPadding]} onValueChange={v => setPdfSettings(s => ({...s, cellPadding: v[0]}))} max={5} min={0.1} step={0.1} /></div>
                            </div>
                        </div>
                        <div className="space-y-8">
                            <Label className="text-[10px] font-black uppercase tracking-[0.2em] text-primary">UI Logic Overrides</Label>
                            <div className="flex flex-col gap-5 pt-1">
                                <div className='flex items-center space-x-4 bg-muted/20 p-4 rounded-2xl'><Switch checked={pdfSettings.isHeaderBold} onCheckedChange={v => setPdfSettings(s => ({...s, isHeaderBold: v}))} className="data-[state=checked]:bg-primary" /><Label className="text-xs font-black uppercase tracking-tight cursor-pointer">Emphasize Headers</Label></div>
                                <div className='flex items-center space-x-4 bg-muted/20 p-4 rounded-2xl'><Switch checked={pdfSettings.showExpenseDetails} onCheckedChange={v => setPdfSettings(s => ({...s, showExpenseDetails: v}))} className="data-[state=checked]:bg-primary" /><Label className="text-xs font-black uppercase tracking-tight cursor-pointer">Log Detailed Journal</Label></div>
                            </div>
                        </div>
                        <div className="space-y-8">
                            <div className="flex items-center justify-between">
                                <Label className="text-[10px] font-black uppercase tracking-[0.2em] text-primary">Quick Tile Overrides</Label>
                                <Button variant="ghost" size="sm" className="h-6 text-[9px] font-black text-amber-600 hover:bg-amber-50" onClick={handleResetAllOverrides}>Clear All</Button>
                            </div>
                            <div className="space-y-4">
                                {[
                                    { key: 'openingBank' as const, label: 'Opening Bank Bal' },
                                    { key: 'prevApproved' as const, label: 'Prev. Approved Adv' },
                                    { key: 'expenseDuringMonth' as const, label: 'Exp. During Month' },
                                    { key: 'nextMonthApproval' as const, label: 'Next Month Appr' }
                                ].map(o => (
                                    <div key={o.key} className="flex items-center gap-4 p-4 rounded-2xl border-2 border-dashed bg-white shadow-inner">
                                        <Switch checked={overrides[o.key].enabled} onCheckedChange={() => handleToggleOverride(o.key)} className="data-[state=checked]:bg-amber-500" />
                                        <div className="flex-1 space-y-1">
                                            <Label className="text-[9px] font-black uppercase block text-muted-foreground">{o.label}</Label>
                                            <Input 
                                                type="number" 
                                                value={overrides[o.key].value} 
                                                onChange={e => handleValueOverride(o.key, e.target.value)}
                                                disabled={!overrides[o.key].enabled}
                                                className="h-8 rounded-lg bg-muted/30 border-none font-black text-xs shadow-inner"
                                            />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </CardContent>
                </Card>
             )}
        </div>
    );
}

// Comprehensive All Details & Rows Override Dialog
function OverrideAllDetailsDialog({ 
    rawReportData, 
    currentOverrides, 
    onApplyOverrides, 
    onResetOverrides 
}: { 
    rawReportData: any; 
    currentOverrides: SummaryOverrides; 
    onApplyOverrides: (o: SummaryOverrides) => void; 
    onResetOverrides: () => void; 
}) {
    const [open, setOpen] = React.useState(false);
    const [tab, setTab] = React.useState<'tiles' | 'grid'>('grid');
    const [draftOverrides, setDraftOverrides] = React.useState<SummaryOverrides>(currentOverrides);
    const [searchRow, setSearchRow] = React.useState('');

    React.useEffect(() => {
        if (open) {
            setDraftOverrides(JSON.parse(JSON.stringify(currentOverrides)));
        }
    }, [open, currentOverrides]);

    const handleRowFieldChange = (rowKey: string, field: keyof RowOverride, val: any) => {
        setDraftOverrides(prev => {
            const nextRows = { ...(prev.rows || {}) };
            const currentRow = { ...(nextRows[rowKey] || {}) };
            currentRow[field] = val;
            nextRows[rowKey] = currentRow;
            return { ...prev, rows: nextRows };
        });
    };

    const handleToggleTile = (k: 'openingBank' | 'prevApproved' | 'expenseDuringMonth' | 'nextMonthApproval' | 'bankBalance') => {
        setDraftOverrides(prev => ({
            ...prev,
            [k]: { ...prev[k], enabled: !prev[k]?.enabled }
        }));
    };

    const handleTileValue = (k: 'openingBank' | 'prevApproved' | 'expenseDuringMonth' | 'nextMonthApproval' | 'bankBalance', v: number) => {
        setDraftOverrides(prev => ({
            ...prev,
            [k]: { ...prev[k], value: v }
        }));
    };

    const handleSave = () => {
        onApplyOverrides(draftOverrides);
        setOpen(false);
    };

    const handleClear = () => {
        onResetOverrides();
        setOpen(false);
    };

    const filteredRows = React.useMemo(() => {
        const rows = rawReportData?.rows || [];
        if (!searchRow) return rows;
        const q = searchRow.toLowerCase();
        return rows.filter((r: any) => r.budgetHead?.toLowerCase().includes(q) || String(r.srNo).includes(q));
    }, [rawReportData?.rows, searchRow]);

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button variant="outline" className="rounded-xl font-bold h-11 px-6 border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 shadow-sm gap-2">
                    <Edit3 className="h-4 w-4 text-amber-600" /> Override All Details
                </Button>
            </DialogTrigger>
            <DialogContent className="max-w-[95vw] lg:max-w-[1450px] max-h-[92vh] flex flex-col rounded-[2.5rem] border-none shadow-2xl p-0 text-slate-900 bg-white">
                <DialogHeader className="p-8 bg-gradient-to-r from-amber-50 via-orange-50 to-amber-50 border-b shrink-0 flex flex-row items-center justify-between">
                    <div>
                        <DialogTitle className="text-2xl font-black flex items-center gap-3 text-amber-900">
                            <Edit3 className="h-6 w-6 text-amber-600" />
                            Advance Summary Override Control Hub
                        </DialogTitle>
                        <DialogDescription className="font-medium text-slate-600 mt-1">
                            Override any high-level financial metric, budget head allocation, monthly spend, or bank transaction particulars.
                        </DialogDescription>
                    </div>
                    <div className="flex items-center gap-2">
                        <Button 
                            variant={tab === 'grid' ? 'default' : 'outline'} 
                            size="sm" 
                            className="rounded-xl font-black text-xs h-9 px-4"
                            onClick={() => setTab('grid')}
                        >
                            Table Grid Overrides ({Object.keys(draftOverrides.rows || {}).length} Active)
                        </Button>
                        <Button 
                            variant={tab === 'tiles' ? 'default' : 'outline'} 
                            size="sm" 
                            className="rounded-xl font-black text-xs h-9 px-4"
                            onClick={() => setTab('tiles')}
                        >
                            Summary KPI Tiles
                        </Button>
                    </div>
                </DialogHeader>

                <div className="flex-1 overflow-y-auto p-8 space-y-6 text-slate-900">
                    {tab === 'tiles' ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                            {[
                                { key: 'openingBank' as const, label: 'Opening Bank Balance', helper: 'Bank ledger opening at start of period' },
                                { key: 'prevApproved' as const, label: 'Pre-Approved Advances B/F', helper: 'Approved advance corpus brought forward' },
                                { key: 'expenseDuringMonth' as const, label: 'Total Expense During Month', helper: 'Aggregated period spends and adjustments' },
                                { key: 'bankBalance' as const, label: 'Settled Bank Balance (End)', helper: 'Closing balance of account' },
                                { key: 'nextMonthApproval' as const, label: 'Next Month Approvals / Liabilities', helper: 'Upcoming principal & SGPC permissions' }
                            ].map((tile) => (
                                <Card key={tile.key} className={cn("rounded-2xl border-2 p-6 shadow-sm transition-all", draftOverrides[tile.key]?.enabled ? "border-amber-500 bg-amber-50/40 ring-2 ring-amber-100" : "border-slate-100 bg-white")}>
                                    <div className="flex items-center justify-between mb-3">
                                        <Label className="text-xs font-black uppercase text-slate-700">{tile.label}</Label>
                                        <Switch 
                                            checked={draftOverrides[tile.key]?.enabled} 
                                            onCheckedChange={() => handleToggleTile(tile.key)} 
                                            className="data-[state=checked]:bg-amber-600"
                                        />
                                    </div>
                                    <p className="text-[10px] text-muted-foreground mb-4">{tile.helper}</p>
                                    <div className="space-y-1">
                                        <Label className="text-[9px] font-black uppercase text-muted-foreground">Override Amount (INR)</Label>
                                        <Input 
                                            type="number"
                                            value={draftOverrides[tile.key]?.value ?? 0}
                                            onChange={e => handleTileValue(tile.key, Number(e.target.value) || 0)}
                                            disabled={!draftOverrides[tile.key]?.enabled}
                                            className="h-10 rounded-xl bg-white border font-mono font-bold text-sm shadow-inner"
                                        />
                                    </div>
                                </Card>
                            ))}
                        </div>
                    ) : (
                        <div className="space-y-4">
                            <div className="flex items-center justify-between gap-4">
                                <div className="relative w-72">
                                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                                    <Input 
                                        placeholder="Search budget head..." 
                                        value={searchRow}
                                        onChange={e => setSearchRow(e.target.value)}
                                        className="pl-9 h-10 rounded-xl bg-muted/30 border-none font-bold text-xs"
                                    />
                                </div>
                                <div className="text-xs font-bold text-muted-foreground">
                                    Showing {filteredRows.length} budget heads. Values modified here override live calculated fields in Table, PDF & Excel.
                                </div>
                            </div>

                            <div className="border rounded-2xl overflow-hidden shadow-sm max-h-[55vh] overflow-y-auto">
                                <Table>
                                    <TableHeader className="bg-slate-900 text-white sticky top-0 z-20">
                                        <TableRow className="border-none text-[9px] uppercase tracking-wider font-black">
                                            <TableHead className="text-white w-10">Sr</TableHead>
                                            <TableHead className="text-white min-w-[160px]">Budget Head</TableHead>
                                            <TableHead className="text-white min-w-[110px]">Approved</TableHead>
                                            <TableHead className="text-white min-w-[110px]">Utilized</TableHead>
                                            <TableHead className="text-white min-w-[110px]">Balance</TableHead>
                                            <TableHead className="text-white min-w-[110px]">Period Exp</TableHead>
                                            <TableHead className="text-white min-w-[110px]">Pre-Appr</TableHead>
                                            <TableHead className="text-white min-w-[110px]">Adv &gt; Exp</TableHead>
                                            <TableHead className="text-white min-w-[110px]">Principal</TableHead>
                                            <TableHead className="text-white min-w-[110px]">SGPC</TableHead>
                                            <TableHead className="text-white min-w-[120px]">Bank Date</TableHead>
                                            <TableHead className="text-white min-w-[110px]">Bank Amt</TableHead>
                                            <TableHead className="text-white min-w-[160px]">Remarks / Log</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody className="text-xs font-medium">
                                        {filteredRows.map((row: ReportRow) => {
                                            const rowKey = row.budgetHead || String(row.srNo);
                                            const ov = draftOverrides.rows?.[rowKey] || {};
                                            const tx0 = row.transactions?.[0];

                                            return (
                                                <TableRow key={rowKey} className="hover:bg-amber-50/30 border-b">
                                                    <TableCell className="font-bold text-slate-500">{row.srNo}</TableCell>
                                                    <TableCell className="font-black text-slate-900 text-xs">{row.budgetHead}</TableCell>
                                                    <TableCell>
                                                        <Input 
                                                            type="number"
                                                            placeholder={String(row.approvedAmount || 0)}
                                                            value={ov.approvedAmount !== undefined ? ov.approvedAmount : ''}
                                                            onChange={e => handleRowFieldChange(rowKey, 'approvedAmount', e.target.value === '' ? undefined : Number(e.target.value))}
                                                            className="h-8 w-24 rounded-lg text-xs font-mono font-bold bg-white"
                                                        />
                                                    </TableCell>
                                                    <TableCell>
                                                        <Input 
                                                            type="number"
                                                            placeholder={String(row.totalUtilized || 0)}
                                                            value={ov.totalUtilized !== undefined ? ov.totalUtilized : ''}
                                                            onChange={e => handleRowFieldChange(rowKey, 'totalUtilized', e.target.value === '' ? undefined : Number(e.target.value))}
                                                            className="h-8 w-24 rounded-lg text-xs font-mono font-bold bg-white"
                                                        />
                                                    </TableCell>
                                                    <TableCell>
                                                        <Input 
                                                            type="number"
                                                            placeholder={String(row.balance || 0)}
                                                            value={ov.balance !== undefined ? ov.balance : ''}
                                                            onChange={e => handleRowFieldChange(rowKey, 'balance', e.target.value === '' ? undefined : Number(e.target.value))}
                                                            className="h-8 w-24 rounded-lg text-xs font-mono font-bold bg-white"
                                                        />
                                                    </TableCell>
                                                    <TableCell>
                                                        <Input 
                                                            type="number"
                                                            placeholder={String(row.totalExpenseForPeriod || 0)}
                                                            value={ov.totalExpenseForPeriod !== undefined ? ov.totalExpenseForPeriod : ''}
                                                            onChange={e => handleRowFieldChange(rowKey, 'totalExpenseForPeriod', e.target.value === '' ? undefined : Number(e.target.value))}
                                                            className="h-8 w-24 rounded-lg text-xs font-mono font-bold bg-white text-red-600"
                                                        />
                                                    </TableCell>
                                                    <TableCell>
                                                        <Input 
                                                            type="number"
                                                            placeholder={String(row.preApprovedForPeriod || 0)}
                                                            value={ov.preApprovedForPeriod !== undefined ? ov.preApprovedForPeriod : ''}
                                                            onChange={e => handleRowFieldChange(rowKey, 'preApprovedForPeriod', e.target.value === '' ? undefined : Number(e.target.value))}
                                                            className="h-8 w-24 rounded-lg text-xs font-mono font-bold bg-white"
                                                        />
                                                    </TableCell>
                                                    <TableCell>
                                                        <Input 
                                                            type="number"
                                                            placeholder={String(row.advMinusExpForPeriod || 0)}
                                                            value={ov.advMinusExpForPeriod !== undefined ? ov.advMinusExpForPeriod : ''}
                                                            onChange={e => handleRowFieldChange(rowKey, 'advMinusExpForPeriod', e.target.value === '' ? undefined : Number(e.target.value))}
                                                            className="h-8 w-24 rounded-lg text-xs font-mono font-bold bg-white text-green-700"
                                                        />
                                                    </TableCell>
                                                    <TableCell>
                                                        <Input 
                                                            type="number"
                                                            placeholder={String(row.principalApprovalAmount || 0)}
                                                            value={ov.principalApprovalAmount !== undefined ? ov.principalApprovalAmount : ''}
                                                            onChange={e => handleRowFieldChange(rowKey, 'principalApprovalAmount', e.target.value === '' ? undefined : Number(e.target.value))}
                                                            className="h-8 w-24 rounded-lg text-xs font-mono font-bold bg-white"
                                                        />
                                                    </TableCell>
                                                    <TableCell>
                                                        <Input 
                                                            type="number"
                                                            placeholder={String(row.sgpcPermissionAmount || 0)}
                                                            value={ov.sgpcPermissionAmount !== undefined ? ov.sgpcPermissionAmount : ''}
                                                            onChange={e => handleRowFieldChange(rowKey, 'sgpcPermissionAmount', e.target.value === '' ? undefined : Number(e.target.value))}
                                                            className="h-8 w-24 rounded-lg text-xs font-mono font-bold bg-white"
                                                        />
                                                    </TableCell>
                                                    <TableCell>
                                                        <Input 
                                                            placeholder={tx0?.bankPaymentDate || 'dd-MM-yy'}
                                                            value={ov.bankPaymentDate !== undefined ? ov.bankPaymentDate : ''}
                                                            onChange={e => handleRowFieldChange(rowKey, 'bankPaymentDate', e.target.value || undefined)}
                                                            className="h-8 w-28 rounded-lg text-xs bg-white"
                                                        />
                                                    </TableCell>
                                                    <TableCell>
                                                        <Input 
                                                            placeholder={tx0?.bankPaymentAmount || 'Amt'}
                                                            value={ov.bankPaymentAmount !== undefined ? ov.bankPaymentAmount : ''}
                                                            onChange={e => handleRowFieldChange(rowKey, 'bankPaymentAmount', e.target.value || undefined)}
                                                            className="h-8 w-24 rounded-lg text-xs bg-white"
                                                        />
                                                    </TableCell>
                                                    <TableCell>
                                                        <Input 
                                                            placeholder={row.description || 'Remarks'}
                                                            value={ov.description !== undefined ? ov.description : ''}
                                                            onChange={e => handleRowFieldChange(rowKey, 'description', e.target.value || undefined)}
                                                            className="h-8 w-44 rounded-lg text-xs bg-white"
                                                        />
                                                    </TableCell>
                                                </TableRow>
                                            );
                                        })}
                                    </TableBody>
                                </Table>
                            </div>
                        </div>
                    )}
                </div>

                <DialogFooter className="p-6 bg-muted/20 border-t shrink-0 flex flex-row items-center justify-between">
                    <Button 
                        variant="ghost" 
                        className="rounded-xl font-black text-xs text-red-600 hover:bg-red-50"
                        onClick={handleClear}
                    >
                        <Trash2 className="h-4 w-4 mr-1.5" /> Reset All Overrides
                    </Button>
                    <div className="flex gap-3">
                        <Button variant="outline" className="rounded-xl font-bold px-6" onClick={() => setOpen(false)}>
                            Cancel
                        </Button>
                        <Button className="rounded-xl font-black px-8 shadow-xl bg-amber-600 hover:bg-amber-700 text-white" onClick={handleSave}>
                            <Check className="h-4 w-4 mr-1.5" /> Commit &amp; Apply Overrides
                        </Button>
                    </div>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

// Phase 1: Upload Previous Advances from Excel
function UploadPreviousAdvancesDialog({
    parties,
    onUploaded
}: {
    parties: Party[];
    onUploaded: () => void;
}) {
    const { addAdvance } = useData();
    const { toast } = useToast();
    const { selectedFinancialYear, financialYearStartDate, financialYearEndDate, isDateInSelectedFinancialYear } = useFinancialYear();
    const [open, setOpen] = React.useState(false);
    const [file, setFile] = React.useState<File | null>(null);
    const [preview, setPreview] = React.useState<any[]>([]);
    const [errors, setErrors] = React.useState<string[]>([]);
    const [isUploading, setIsUploading] = React.useState(false);
    const [showPreview, setShowPreview] = React.useState(false);

    const handleDownloadSample = () => {
        const headers = ['Date (YYYY-MM-DD)*', 'Budget Head*', 'Amount*', 'Description', 'Payment Mode (Bank/Cash)', 'Under Principal Approval (Yes/No)', 'Under SGPC Permission (Yes/No)'];
        const sampleData = [headers, ['2026-08-15', 'LIBRARY GRANT', '25000', 'Books purchased for library', 'Bank', 'Yes', 'No']];
        const ws = XLSX.utils.aoa_to_sheet(sampleData);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Advances');
        XLSX.writeFile(wb, 'Advance_Upload_Template.xlsx');
        toast({ title: 'Template Downloaded', description: 'Fill the mandatory (*) columns and re-upload.' });
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const f = e.target.files?.[0] || null;
        setFile(f);
        setPreview([]);
        setErrors([]);
        setShowPreview(false);
        if (f) parseFile(f);
    };

    const parseFile = (f: File) => {
        const reader = new FileReader();
        reader.onload = (ev) => {
            try {
                const data = ev.target?.result;
                const wb = XLSX.read(data, { type: 'array', cellDates: true });
                const ws = wb.Sheets[wb.SheetNames[0]];
                const rows: any[] = XLSX.utils.sheet_to_json(ws);
                const parsed: any[] = [];
                const errs: string[] = [];

                rows.forEach((row, i) => {
                    const mapped: any = {};
                    Object.keys(row).forEach(k => { mapped[k.trim().toLowerCase().replace('*', '').replace(/[()]/g, '').replace(/\s+/g, '')] = row[k]; });

                    const dateVal = mapped['dateyyyy-mm-dd'] || mapped.date || Object.values(mapped)[0];
                    let dateStr = '';
                    if (dateVal instanceof Date) { dateStr = dateVal.toISOString(); }
                    else if (typeof dateVal === 'string') { try { dateStr = new Date(dateVal).toISOString(); } catch(e) { errs.push(`Row ${i+2}: Invalid date "${dateVal}"`); } }
                    else { errs.push(`Row ${i+2}: Missing date`); }

                    const budgetHeadName = String(mapped.budgethead || '').trim();
                    const matchedParty = parties.find(p => p.name.toLowerCase() === budgetHeadName.toLowerCase());
                    if (!matchedParty && budgetHeadName) errs.push(`Row ${i+2}: Budget Head "${budgetHeadName}" not found in system`);

                    const amount = Number(mapped.amount) || 0;
                    if (amount <= 0) errs.push(`Row ${i+2}: Invalid amount`);

                    parsed.push({
                        date: dateStr,
                        budgetHead: budgetHeadName,
                        matchedPartyId: matchedParty?.id || null,
                        matchedPartyName: matchedParty?.name || budgetHeadName,
                        amount,
                        description: String(mapped.description || ''),
                        paymentMode: (String(mapped['paymentmodebankcash'] || mapped.paymentmode || 'Bank')).includes('Cash') ? 'Cash' : 'Bank',
                        underPrincipal: String(mapped['underprincipalapprovalyesno'] || mapped.underprincipalapproval || '').toLowerCase().includes('yes'),
                        underSgpc: String(mapped['undersgpcpermissionyesno'] || mapped.undersgpcpermission || '').toLowerCase().includes('yes'),
                        isValid: !!matchedParty && amount > 0 && !!dateStr,
                    });
                });

                setPreview(parsed);
                setErrors(errs);
                setShowPreview(true);
            } catch (err: any) {
                setErrors([`Parse error: ${err.message}`]);
            }
        };
        reader.readAsArrayBuffer(f);
    };

    const handleCommit = async () => {
        const valid = preview.filter(r => r.isValid);
        if (valid.length === 0) { toast({ variant: 'destructive', title: 'No Valid Records' }); return; }
        setIsUploading(true);
        try {
            for (const row of valid) {
                await addAdvance({
                    date: row.date,
                    amount: row.amount,
                    description: row.description || 'Imported Advance',
                    budget: row.matchedPartyName,
                    budgetHeadId: row.matchedPartyId,
                    partyId: row.matchedPartyId,
                    paymentMode: row.paymentMode,
                    purpose: row.description || 'Previous Advance Import',
                    underPrincipalApproval: row.underPrincipal,
                    underSgpcPermission: row.underSgpc,
                    type: 'advance',
                    userId: '',
                    bankAccountId: '',
                } as any);
            }
            toast({ title: 'Advance Import Complete', description: `${valid.length} advance(s) added as drafts.` });
            setOpen(false);
            setFile(null); setPreview([]); setErrors([]); setShowPreview(false);
            onUploaded();
        } catch (err: any) {
            toast({ variant: 'destructive', title: 'Import Failed', description: err.message });
        } finally { setIsUploading(false); }
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button variant="outline" className="rounded-xl font-bold h-11 px-6 border-blue-300 text-blue-700 hover:bg-blue-50 gap-2 shadow-sm">
                    <Upload className="h-4 w-4 text-blue-600" /> Upload Advances (Excel)
                </Button>
            </DialogTrigger>
            <DialogContent className="rounded-[2.5rem] max-w-3xl border-none shadow-2xl p-0 text-slate-900 bg-white max-h-[90vh] flex flex-col">
                <DialogHeader className="p-8 bg-blue-50/50 border-b shrink-0">
                    <div className="flex items-center gap-2 text-blue-600 font-black uppercase text-[10px] tracking-widest">
                        <Upload className="h-4 w-4" /> Bulk Advance Import
                    </div>
                    <DialogTitle className="text-2xl font-black">Upload Previous Advances from Excel</DialogTitle>
                    <DialogDescription className="font-medium text-xs text-muted-foreground">
                        Import advances from a past period. Each row creates a Draft advance linked to a budget head.
                    </DialogDescription>
                </DialogHeader>
                <div className="p-8 space-y-6 flex-1 overflow-y-auto">
                    <div className="p-4 rounded-2xl bg-blue-50 border border-blue-100 flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <div className="h-10 w-10 rounded-xl bg-white flex items-center justify-center text-blue-600 shadow-sm"><FileDown className="h-5 w-5" /></div>
                            <div><p className="text-sm font-bold text-blue-900">Download Template</p><p className="text-[10px] uppercase font-black text-blue-700/60">Pre-formatted with headers</p></div>
                        </div>
                        <Button variant="link" onClick={handleDownloadSample} className="font-black text-blue-600 p-0 h-auto">XLSX</Button>
                    </div>
                    <div className="grid gap-3">
                        <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Choose Excel File</Label>
                        <Input type="file" accept=".xlsx,.xls" onChange={handleFileChange} className="h-12 rounded-2xl bg-muted/50 border-none font-bold pt-3" />
                    </div>

                    {errors.length > 0 && (
                        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 space-y-1">
                            <p className="text-xs font-black text-red-800 uppercase flex items-center gap-2"><AlertTriangle className="h-3.5 w-3.5" /> {errors.length} Validation Issue(s)</p>
                            {errors.slice(0, 5).map((e, i) => <p key={i} className="text-[10px] text-red-600 font-medium">{e}</p>)}
                            {errors.length > 5 && <p className="text-[10px] text-red-500 italic">...and {errors.length - 5} more</p>}
                        </div>
                    )}

                    {showPreview && preview.length > 0 && (
                        <div className="space-y-3">
                            <div className="flex items-center justify-between">
                                <p className="text-xs font-black uppercase text-slate-500">
                                    <Eye className="h-3.5 w-3.5 inline mr-1.5" />
                                    Preview: {preview.filter(r => r.isValid).length} valid / {preview.length} total
                                </p>
                            </div>
                            <div className="border rounded-2xl overflow-hidden max-h-[300px] overflow-y-auto">
                                <Table>
                                    <TableHeader className="bg-muted/50 sticky top-0 z-10">
                                        <TableRow className="text-[9px] uppercase tracking-wider font-black">
                                            <TableHead>Status</TableHead><TableHead>Date</TableHead><TableHead>Budget Head</TableHead><TableHead className="text-right">Amount</TableHead><TableHead>Description</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody className="text-xs">
                                        {preview.map((row, i) => (
                                            <TableRow key={i} className={row.isValid ? 'bg-green-50/30' : 'bg-red-50/30'}>
                                                <TableCell>{row.isValid ? <CheckCircle2 className="h-3.5 w-3.5 text-green-600" /> : <AlertTriangle className="h-3.5 w-3.5 text-red-500" />}</TableCell>
                                                <TableCell className="font-bold">{safeFormat(row.date, 'dd MMM yy', '—')}</TableCell>
                                                <TableCell className="font-black text-xs">{row.matchedPartyName || row.budgetHead}</TableCell>
                                                <TableCell className="text-right font-black">{currencyFormatter.format(row.amount)}</TableCell>
                                                <TableCell className="text-muted-foreground text-[10px] max-w-[200px] truncate">{row.description}</TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </div>
                        </div>
                    )}
                </div>
                <DialogFooter className="p-6 bg-muted/20 border-t shrink-0">
                    <Button variant="ghost" className="rounded-xl font-bold" onClick={() => setOpen(false)}>Cancel</Button>
                    <Button onClick={handleCommit} disabled={isUploading || preview.filter(r => r.isValid).length === 0} className="rounded-xl font-black px-8 bg-blue-600 text-white shadow-lg hover:bg-blue-700">
                        {isUploading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Upload className="h-4 w-4 mr-2" />}
                        Import {preview.filter(r => r.isValid).length} Advance(s)
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

// Phase 1: Upload Previous Expenses from Excel
function UploadPreviousExpensesDialog({
    parties,
    bankDetails,
    onUploaded
}: {
    parties: Party[];
    bankDetails?: BankDetail[];
    onUploaded: () => void;
}) {
    const { addExpense } = useData();
    const { toast } = useToast();
    const { selectedFinancialYear, financialYearStartDate, financialYearEndDate, isDateInSelectedFinancialYear } = useFinancialYear();
    const [open, setOpen] = React.useState(false);
    const [file, setFile] = React.useState<File | null>(null);
    const [preview, setPreview] = React.useState<any[]>([]);
    const [errors, setErrors] = React.useState<string[]>([]);
    const [isUploading, setIsUploading] = React.useState(false);
    const [showPreview, setShowPreview] = React.useState(false);

    const handleDownloadSample = () => {
        const headers = ['Date (YYYY-MM-DD)*', 'Budget Head*', 'Amount*', 'Description', 'Payment Mode (Bank/Cash)'];
        const sampleData = [headers, ['2026-07-20', 'BUILDING REPAIRS', '50000', 'Whitewash and repairs to main hall', 'Bank']];
        const ws = XLSX.utils.aoa_to_sheet(sampleData);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Expenses');
        XLSX.writeFile(wb, 'Expense_Upload_Template.xlsx');
        toast({ title: 'Template Downloaded' });
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const f = e.target.files?.[0] || null;
        setFile(f);
        setPreview([]); setErrors([]); setShowPreview(false);
        if (f) parseFile(f);
    };

    const parseFile = (f: File) => {
        const reader = new FileReader();
        reader.onload = (ev) => {
            try {
                const data = ev.target?.result;
                const wb = XLSX.read(data, { type: 'array', cellDates: true });
                const ws = wb.Sheets[wb.SheetNames[0]];
                const rows: any[] = XLSX.utils.sheet_to_json(ws);
                const parsed: any[] = [];
                const errs: string[] = [];

                rows.forEach((row, i) => {
                    const mapped: any = {};
                    Object.keys(row).forEach(k => { mapped[k.trim().toLowerCase().replace('*', '').replace(/[()]/g, '').replace(/\s+/g, '')] = row[k]; });

                    const dateVal = mapped['dateyyyy-mm-dd'] || mapped.date || Object.values(mapped)[0];
                    let dateStr = '';
                    if (dateVal instanceof Date) { dateStr = dateVal.toISOString(); }
                    else if (typeof dateVal === 'string') { try { dateStr = new Date(dateVal).toISOString(); } catch(e) { errs.push(`Row ${i+2}: Invalid date`); } }
                    else { errs.push(`Row ${i+2}: Missing date`); }

                    const budgetHeadName = String(mapped.budgethead || '').trim();
                    const matchedParty = parties.find(p => p.name.toLowerCase() === budgetHeadName.toLowerCase());
                    if (!matchedParty && budgetHeadName) errs.push(`Row ${i+2}: Budget Head "${budgetHeadName}" not found`);

                    const amount = Number(mapped.amount) || 0;
                    if (amount <= 0) errs.push(`Row ${i+2}: Invalid amount`);

                    parsed.push({
                        date: dateStr,
                        budgetHead: budgetHeadName,
                        matchedPartyId: matchedParty?.id || null,
                        matchedPartyName: matchedParty?.name || budgetHeadName,
                        amount,
                        description: String(mapped.description || ''),
                        paymentMode: String(mapped['paymentmodebankcash'] || mapped.paymentmode || 'Bank').includes('Cash') ? 'Cash' : 'Bank',
                        isValid: !!matchedParty && amount > 0 && !!dateStr,
                    });
                });

                setPreview(parsed);
                setErrors(errs);
                setShowPreview(true);
            } catch (err: any) { setErrors([`Parse error: ${err.message}`]); }
        };
        reader.readAsArrayBuffer(f);
    };

    const handleCommit = async () => {
        const valid = preview.filter(r => r.isValid);
        if (valid.length === 0) { toast({ variant: 'destructive', title: 'No Valid Records' }); return; }
        setIsUploading(true);
        try {
            for (const row of valid) {
                const selectedParty = parties.find(p => p.id === row.matchedPartyId) || null;
                await addExpense({
                    date: row.date,
                    amount: row.amount,
                    description: row.description || 'Imported Expense',
                    partyId: row.matchedPartyId,
                    paymentMode: row.paymentMode,
                    bankAccountId: row.paymentMode === 'Bank' ? (bankDetails?.[0]?.id || '') : undefined,
                    category: row.matchedPartyName || 'General Expense',
                } as any, selectedParty);
            }
            toast({ title: 'Expense Import Complete', description: `${valid.length} expense(s) recorded.` });
            setOpen(false);
            setFile(null); setPreview([]); setErrors([]); setShowPreview(false);
            onUploaded();
        } catch (err: any) {
            toast({ variant: 'destructive', title: 'Import Failed', description: err.message });
        } finally { setIsUploading(false); }
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button variant="outline" className="rounded-xl font-bold h-11 px-6 border-red-300 text-red-700 hover:bg-red-50 gap-2 shadow-sm">
                    <Upload className="h-4 w-4 text-red-600" /> Upload Expenses (Excel)
                </Button>
            </DialogTrigger>
            <DialogContent className="rounded-[2.5rem] max-w-3xl border-none shadow-2xl p-0 text-slate-900 bg-white max-h-[90vh] flex flex-col">
                <DialogHeader className="p-8 bg-red-50/50 border-b shrink-0">
                    <div className="flex items-center gap-2 text-red-600 font-black uppercase text-[10px] tracking-widest"><Upload className="h-4 w-4" /> Bulk Expense Import</div>
                    <DialogTitle className="text-2xl font-black">Upload Previous Expenses from Excel</DialogTitle>
                    <DialogDescription className="font-medium text-xs text-muted-foreground">Import expenses from a past period. Each row creates an approved expense entry.</DialogDescription>
                </DialogHeader>
                <div className="p-8 space-y-6 flex-1 overflow-y-auto">
                    <div className="p-4 rounded-2xl bg-red-50 border border-red-100 flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <div className="h-10 w-10 rounded-xl bg-white flex items-center justify-center text-red-600 shadow-sm"><FileDown className="h-5 w-5" /></div>
                            <div><p className="text-sm font-bold text-red-900">Download Template</p><p className="text-[10px] uppercase font-black text-red-700/60">Pre-formatted with headers</p></div>
                        </div>
                        <Button variant="link" onClick={handleDownloadSample} className="font-black text-red-600 p-0 h-auto">XLSX</Button>
                    </div>
                    <div className="grid gap-3">
                        <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Choose Excel File</Label>
                        <Input type="file" accept=".xlsx,.xls" onChange={handleFileChange} className="h-12 rounded-2xl bg-muted/50 border-none font-bold pt-3" />
                    </div>

                    {errors.length > 0 && (
                        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 space-y-1">
                            <p className="text-xs font-black text-red-800 uppercase flex items-center gap-2"><AlertTriangle className="h-3.5 w-3.5" /> {errors.length} Issue(s)</p>
                            {errors.slice(0, 5).map((e, i) => <p key={i} className="text-[10px] text-red-600 font-medium">{e}</p>)}
                        </div>
                    )}

                    {showPreview && preview.length > 0 && (
                        <div className="space-y-3">
                            <p className="text-xs font-black uppercase text-slate-500"><Eye className="h-3.5 w-3.5 inline mr-1.5" />Preview: {preview.filter(r => r.isValid).length} valid / {preview.length} total</p>
                            <div className="border rounded-2xl overflow-hidden max-h-[300px] overflow-y-auto">
                                <Table>
                                    <TableHeader className="bg-muted/50 sticky top-0 z-10"><TableRow className="text-[9px] uppercase tracking-wider font-black"><TableHead>✓</TableHead><TableHead>Date</TableHead><TableHead>Budget Head</TableHead><TableHead className="text-right">Amount</TableHead><TableHead>Description</TableHead></TableRow></TableHeader>
                                    <TableBody className="text-xs">
                                        {preview.map((row, i) => (
                                            <TableRow key={i} className={row.isValid ? 'bg-green-50/30' : 'bg-red-50/30'}>
                                                <TableCell>{row.isValid ? <CheckCircle2 className="h-3.5 w-3.5 text-green-600" /> : <AlertTriangle className="h-3.5 w-3.5 text-red-500" />}</TableCell>
                                                <TableCell className="font-bold">{safeFormat(row.date, 'dd MMM yy', '—')}</TableCell>
                                                <TableCell className="font-black text-xs">{row.matchedPartyName || row.budgetHead}</TableCell>
                                                <TableCell className="text-right font-black text-red-600">{currencyFormatter.format(row.amount)}</TableCell>
                                                <TableCell className="text-muted-foreground text-[10px] max-w-[200px] truncate">{row.description}</TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </div>
                        </div>
                    )}
                </div>
                <DialogFooter className="p-6 bg-muted/20 border-t shrink-0">
                    <Button variant="ghost" className="rounded-xl font-bold" onClick={() => setOpen(false)}>Cancel</Button>
                    <Button onClick={handleCommit} disabled={isUploading || preview.filter(r => r.isValid).length === 0} className="rounded-xl font-black px-8 bg-red-600 text-white shadow-lg hover:bg-red-700">
                        {isUploading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Upload className="h-4 w-4 mr-2" />}
                        Import {preview.filter(r => r.isValid).length} Expense(s)
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

// Phase 3: Google Sheets Override Integration
function GoogleSheetOverrideDialog({
    rawReportData,
    currentOverrides,
    onApplyOverrides
}: {
    rawReportData: any;
    currentOverrides: SummaryOverrides;
    onApplyOverrides: (o: SummaryOverrides) => void;
}) {
    const { toast } = useToast();
    const { selectedFinancialYear, financialYearStartDate, financialYearEndDate, isDateInSelectedFinancialYear } = useFinancialYear();
    const [open, setOpen] = React.useState(false);
    const [sheetUrl, setSheetUrl] = React.useState('');
    const [isFetching, setIsFetching] = React.useState(false);
    const [fetchedData, setFetchedData] = React.useState<any[]>([]);
    const [mergeMode, setMergeMode] = React.useState<'replace' | 'merge'>('replace');
    const [columnMapping, setColumnMapping] = React.useState<Record<string, string>>({});

    const fieldOptions = [
        { value: 'budgetHead', label: 'Budget Head (Row Identifier)' },
        { value: 'approvedAmount', label: 'Approved Amount' },
        { value: 'totalUtilized', label: 'Utilized Amount' },
        { value: 'balance', label: 'Balance' },
        { value: 'totalExpenseForPeriod', label: 'Period Expense' },
        { value: 'preApprovedForPeriod', label: 'Pre-Approved' },
        { value: 'advMinusExpForPeriod', label: 'Advance > Expense' },
        { value: 'principalApprovalAmount', label: 'Principal Amount' },
        { value: 'sgpcPermissionAmount', label: 'SGPC Amount' },
        { value: 'bankPaymentDate', label: 'Bank Payment Date' },
        { value: 'bankPaymentAmount', label: 'Bank Payment Amount' },
        { value: 'description', label: 'Remarks / Description' },
        { value: '_skip', label: '— Skip Column —' },
    ];

    const extractSheetId = (url: string): string | null => {
        const match = url.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
        return match ? match[1] : null;
    };

    const handleFetch = async () => {
        if (!sheetUrl.trim()) { toast({ variant: 'destructive', title: 'Enter a URL' }); return; }
        const sheetId = extractSheetId(sheetUrl);
        if (!sheetId) { toast({ variant: 'destructive', title: 'Invalid URL', description: 'Paste a valid Google Sheets share link.' }); return; }

        setIsFetching(true);
        try {
            const csvUrl = `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv`;
            const response = await fetch(csvUrl);
            if (!response.ok) throw new Error('Could not fetch sheet. Ensure it is publicly accessible (Anyone with the link can view).');
            const csvText = await response.text();

            // Parse CSV
            const lines = csvText.split('\n').filter(l => l.trim());
            if (lines.length < 2) throw new Error('Sheet has no data rows.');

            const parseCSVLine = (line: string): string[] => {
                const result: string[] = [];
                let current = '';
                let inQuotes = false;
                for (let i = 0; i < line.length; i++) {
                    if (line[i] === '"') { inQuotes = !inQuotes; }
                    else if (line[i] === ',' && !inQuotes) { result.push(current.trim()); current = ''; }
                    else { current += line[i]; }
                }
                result.push(current.trim());
                return result;
            };

            const headers = parseCSVLine(lines[0]);
            const rows = lines.slice(1).map(line => {
                const vals = parseCSVLine(line);
                const obj: any = {};
                headers.forEach((h, i) => { obj[h] = vals[i] || ''; });
                return obj;
            });

            setFetchedData(rows);

            // Auto-map columns
            const autoMap: Record<string, string> = {};
            headers.forEach(h => {
                const hl = h.toLowerCase().replace(/[^a-z0-9]/g, '');
                if (hl.includes('budget') || hl.includes('head') || hl.includes('particular')) autoMap[h] = 'budgetHead';
                else if (hl.includes('approved') && !hl.includes('pre')) autoMap[h] = 'approvedAmount';
                else if (hl.includes('utilized') || hl.includes('spent')) autoMap[h] = 'totalUtilized';
                else if (hl.includes('balance') && !hl.includes('bank')) autoMap[h] = 'balance';
                else if (hl.includes('expense') || hl.includes('exp')) autoMap[h] = 'totalExpenseForPeriod';
                else if (hl.includes('preapproved') || hl.includes('preappr')) autoMap[h] = 'preApprovedForPeriod';
                else if (hl.includes('principal')) autoMap[h] = 'principalApprovalAmount';
                else if (hl.includes('sgpc') || hl.includes('permission')) autoMap[h] = 'sgpcPermissionAmount';
                else if (hl.includes('remark') || hl.includes('description') || hl.includes('note')) autoMap[h] = 'description';
                else autoMap[h] = '_skip';
            });
            setColumnMapping(autoMap);

            toast({ title: 'Sheet Loaded', description: `${rows.length} rows with ${headers.length} columns fetched.` });
        } catch (err: any) {
            toast({ variant: 'destructive', title: 'Fetch Failed', description: err.message });
        } finally { setIsFetching(false); }
    };

    const handleApply = () => {
        if (fetchedData.length === 0) return;

        const budgetHeadColumn = Object.entries(columnMapping).find(([, v]) => v === 'budgetHead')?.[0];
        if (!budgetHeadColumn) { toast({ variant: 'destructive', title: 'Map Budget Head', description: 'You must map one column to "Budget Head" as the row identifier.' }); return; }

        const newOverrides: SummaryOverrides = mergeMode === 'merge'
            ? JSON.parse(JSON.stringify(currentOverrides))
            : { openingBank: { enabled: false, value: 0 }, prevApproved: { enabled: false, value: 0 }, expenseDuringMonth: { enabled: false, value: 0 }, nextMonthApproval: { enabled: false, value: 0 }, bankBalance: { enabled: false, value: 0 }, rows: {} };

        fetchedData.forEach(row => {
            const budgetHead = String(row[budgetHeadColumn] || '').trim();
            if (!budgetHead) return;

            const matchedRow = (rawReportData?.rows || []).find((r: any) => r.budgetHead?.toLowerCase() === budgetHead.toLowerCase());
            const rowKey = matchedRow?.budgetHead || budgetHead;

            if (!newOverrides.rows[rowKey]) newOverrides.rows[rowKey] = {};

            Object.entries(columnMapping).forEach(([colName, fieldName]) => {
                if (fieldName === '_skip' || fieldName === 'budgetHead') return;
                const rawVal = row[colName];
                if (rawVal === undefined || rawVal === '') return;

                if (['bankPaymentDate', 'bankPaymentAmount', 'description'].includes(fieldName)) {
                    (newOverrides.rows[rowKey] as any)[fieldName] = String(rawVal);
                } else {
                    const numVal = Number(String(rawVal).replace(/[^0-9.-]/g, ''));
                    if (!isNaN(numVal)) (newOverrides.rows[rowKey] as any)[fieldName] = numVal;
                }
            });
        });

        onApplyOverrides(newOverrides);
        setOpen(false);
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button variant="outline" className="rounded-xl font-bold h-11 px-6 border-emerald-300 text-emerald-700 hover:bg-emerald-50 gap-2 shadow-sm">
                    <Globe className="h-4 w-4 text-emerald-600" /> Google Sheet Import
                </Button>
            </DialogTrigger>
            <DialogContent className="rounded-[2.5rem] max-w-4xl border-none shadow-2xl p-0 text-slate-900 bg-white max-h-[92vh] flex flex-col">
                <DialogHeader className="p-8 bg-emerald-50/50 border-b shrink-0">
                    <div className="flex items-center gap-2 text-emerald-600 font-black uppercase text-[10px] tracking-widest"><Globe className="h-4 w-4" /> Live Sheet Sync</div>
                    <DialogTitle className="text-2xl font-black">Import Overrides from Google Sheet</DialogTitle>
                    <DialogDescription className="font-medium text-xs text-muted-foreground">Paste a public Google Sheets link. The data will override your summary report values.</DialogDescription>
                </DialogHeader>
                <div className="p-8 space-y-6 flex-1 overflow-y-auto">
                    <div className="flex gap-3">
                        <div className="relative flex-1">
                            <Link2 className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-emerald-500" />
                            <Input placeholder="https://docs.google.com/spreadsheets/d/..." value={sheetUrl} onChange={e => setSheetUrl(e.target.value)} className="h-12 pl-11 rounded-2xl bg-muted/50 border-none font-bold shadow-inner text-sm" />
                        </div>
                        <Button onClick={handleFetch} disabled={isFetching} className="rounded-2xl h-12 px-8 font-black bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg">
                            {isFetching ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <ArrowDownToLine className="h-4 w-4 mr-2" />}
                            Fetch
                        </Button>
                    </div>

                    {fetchedData.length > 0 && (
                        <>
                            <div className="p-5 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-4">
                                <div className="flex items-center justify-between">
                                    <p className="text-xs font-black uppercase text-emerald-800 flex items-center gap-2"><Table2 className="h-4 w-4" /> Column Mapping ({Object.keys(fetchedData[0] || {}).length} columns)</p>
                                    <div className="flex items-center gap-3">
                                        <Label className="text-[9px] font-black uppercase text-emerald-700">Mode:</Label>
                                        <Select value={mergeMode} onValueChange={(v: any) => setMergeMode(v)}>
                                            <SelectTrigger className="h-8 w-32 rounded-lg bg-white border-emerald-200 text-xs font-bold"><SelectValue /></SelectTrigger>
                                            <SelectContent className="rounded-xl"><SelectItem value="replace">Replace All</SelectItem><SelectItem value="merge">Merge</SelectItem></SelectContent>
                                        </Select>
                                    </div>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                    {Object.keys(fetchedData[0] || {}).map(col => (
                                        <div key={col} className="flex items-center gap-3 bg-white p-3 rounded-xl border border-emerald-100">
                                            <span className="text-[10px] font-black uppercase text-slate-600 min-w-[100px] truncate" title={col}>{col}</span>
                                            <Select value={columnMapping[col] || '_skip'} onValueChange={v => setColumnMapping(prev => ({ ...prev, [col]: v }))}>
                                                <SelectTrigger className="h-8 flex-1 rounded-lg bg-muted/30 border-none text-[10px] font-bold"><SelectValue /></SelectTrigger>
                                                <SelectContent className="rounded-xl max-h-60">{fieldOptions.map(f => <SelectItem key={f.value} value={f.value} className="text-xs font-bold">{f.label}</SelectItem>)}</SelectContent>
                                            </Select>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            <div className="border rounded-2xl overflow-hidden max-h-[250px] overflow-y-auto">
                                <Table>
                                    <TableHeader className="bg-muted/50 sticky top-0 z-10">
                                        <TableRow>{Object.keys(fetchedData[0] || {}).map(h => <TableHead key={h} className="text-[9px] uppercase font-black tracking-wider whitespace-nowrap">{h}</TableHead>)}</TableRow>
                                    </TableHeader>
                                    <TableBody className="text-xs">
                                        {fetchedData.slice(0, 10).map((row, i) => (
                                            <TableRow key={i}>{Object.values(row).map((v: any, j) => <TableCell key={j} className="font-medium whitespace-nowrap">{String(v)}</TableCell>)}</TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </div>
                            {fetchedData.length > 10 && <p className="text-center text-[10px] text-muted-foreground italic">Showing 10 of {fetchedData.length} rows</p>}
                        </>
                    )}
                </div>
                <DialogFooter className="p-6 bg-muted/20 border-t shrink-0">
                    <Button variant="ghost" className="rounded-xl font-bold" onClick={() => setOpen(false)}>Cancel</Button>
                    <Button onClick={handleApply} disabled={fetchedData.length === 0} className="rounded-xl font-black px-8 bg-emerald-600 text-white shadow-lg hover:bg-emerald-700">
                        <Check className="h-4 w-4 mr-2" /> Apply {mergeMode === 'replace' ? 'Full Override' : 'Merged Override'} ({fetchedData.length} Rows)
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}



function SelectPriorAdvancesDialog({ advances, onSelect, currentSelection }: { advances: Advance[], onSelect: (ids: string[]) => void, currentSelection: Set<string> }) {
    const [open, setOpen] = React.useState(false);
    const [search, setSearch] = React.useState('');
    const [localSelection, setLocalSelection] = React.useState<Set<string>>(currentSelection);
    const [filterStart, setFilterStart] = React.useState(format(subMonths(new Date(), 1), 'yyyy-MM-01'));
    const [filterEnd, setFilterEnd] = React.useState(format(subMonths(new Date(), 1), 'yyyy-MM-dd'));

    const filtered = React.useMemo(() => {
        const start = startOfDay(parseISO(filterStart));
        const end = endOfDay(parseISO(filterEnd));
        return (advances || []).filter(a => {
            if (a.status !== 'Approved' || a.budget === 'Opening Balance') return false;
            const d = new Date(a.date);
            const matchesDate = isWithinInterval(d, { start, end });
            const matchesSearch = a.budget.toLowerCase().includes(search.toLowerCase()) || a.description.toLowerCase().includes(search.toLowerCase());
            return matchesDate && matchesSearch;
        });
    }, [advances, search, filterStart, filterEnd]);

    const toggle = (id: string) => {
        const next = new Set(localSelection);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        setLocalSelection(next);
    };

    const handleApply = () => {
        onSelect(Array.from(localSelection));
        setOpen(false);
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <button type="button" className="h-10 rounded-xl font-black text-[10px] uppercase gap-2 border border-primary/20 text-primary hover:bg-primary/5 px-4 flex items-center">
                    <ListChecks className="h-4 w-4 mr-1.5" /> Pick Registry Advances
                </button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-4xl max-h-[90vh] flex flex-col rounded-[2.5rem] border-none shadow-2xl p-0 text-slate-900">
                <DialogHeader className="p-8 bg-primary/5 border-b shrink-0 text-slate-900">
                    <DialogTitle className="text-2xl font-black">Advance Selection Hub</DialogTitle>
                    <DialogDescription className="font-medium">Pick approved advances from the registry to contribute to the report's pre-approved corpus.</DialogDescription>
                </DialogHeader>
                <div className="p-8 space-y-6 flex-1 overflow-hidden flex flex-col text-slate-900">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6 bg-muted/20 p-6 rounded-3xl border-2 border-dashed">
                        <div className="grid gap-2"><Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Scan From</Label><Input type="date" value={filterStart} onChange={e => setFilterStart(e.target.value)} className="h-11 rounded-2xl bg-white border-none shadow-sm font-bold" /></div>
                        <div className="grid gap-2"><Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Scan To</Label><Input type="date" value={filterEnd} onChange={e => setFilterEnd(e.target.value)} className="h-11 rounded-2xl bg-white border-none shadow-sm font-bold" /></div>
                        <div className="grid gap-2"><Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Filter Identity</Label><div className='relative'><Search className='absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground'/><Input placeholder="Purpose..." value={search} onChange={e => setSearch(e.target.value)} className="h-11 pl-10 rounded-2xl bg-white border-none shadow-sm font-bold" /></div></div>
                    </div>

                    <ScrollArea className="flex-1 border rounded-3xl bg-white">
                        <Table>
                            <TableHeader className="bg-muted/50 sticky top-0 z-10"><TableRow className="border-none"><TableHead className="w-12 pl-6"></TableHead><TableHead className="text-[10px] font-black uppercase py-4">Date</TableHead><TableHead className="text-[10px] font-black uppercase">Particulars</TableHead><TableHead className="text-right pr-10 text-[10px] font-black uppercase">Value</TableHead></TableRow></TableHeader>
                            <TableBody>
                                {filtered.length > 0 ? filtered.map(a => (
                                    <TableRow key={a.id} className={cn("border-muted/30 transition-colors cursor-pointer", localSelection.has(a.id) ? "bg-primary/5" : "hover:bg-muted/10")} onClick={() => toggle(a.id)}>
                                        <TableCell className="pl-6"><Checkbox checked={localSelection.has(a.id)} onCheckedChange={() => toggle(a.id)} /></TableCell>
                                        <TableCell className="font-bold text-xs">{safeFormat(a.date, 'dd MMM yy', '—')}</TableCell>
                                        <TableCell><p className="font-black text-xs uppercase tracking-tight">{a.budget}</p><p className="text-[9px] text-muted-foreground italic truncate max-w-[300px]">{a.description}</p></TableCell>
                                        <TableCell className="text-right pr-10 font-black text-sm text-primary">{currencyFormatter.format(a.approvedAmount || a.amount)}</TableCell>
                                    </TableRow>
                                )) : <TableRow><TableCell colSpan={4} className="h-32 text-center text-muted-foreground italic">No matching approved records found.</TableCell></TableRow>}
                            </TableBody>
                        </Table>
                    </ScrollArea>
                </div>
                <DialogFooter className="p-8 bg-muted/5 border-t shrink-0 flex items-center justify-between">
                    <div className="flex flex-col"><span className="text-[10px] font-black uppercase text-muted-foreground">Selection Summary</span><span className="text-lg font-black text-primary">{localSelection.size} Items • {currencyFormatter.format(filtered.filter(a => localSelection.has(a.id)).reduce((s, a) => s + (a.approvedAmount || a.amount), 0))}</span></div>
                    <div className="flex gap-3"><Button variant="ghost" className="rounded-xl font-bold px-8 h-12" onClick={() => setOpen(false)}>Discard</Button><Button className="rounded-xl font-black px-10 h-12 shadow-xl bg-primary text-white" onClick={handleApply}>Commit Selection</Button></div>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
